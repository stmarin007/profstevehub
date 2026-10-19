import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FileQuestion, CheckCircle, XCircle, ChevronRight, ChevronDown, ChevronUp,
  RefreshCw, Send, X, Users, Clock,
} from 'lucide-react';
import { useAuthStore } from '../store';

// ── Types ─────────────────────────────────────────────────────────────────────
type QuizStatus = 'upcoming' | 'open' | 'closed' | 'submitted';

interface QuizQuestion {
  id: string;
  text: string;
  imageUrl?: string;
  type: 'multiple_choice' | 'true_false' | 'text_input';
  options?: string[];
  isMultiCorrect?: boolean;
  points: number;
  correctAnswer?: string | number | number[];
  explanation?: string;
}

interface Quiz {
  id: string;
  title: string;
  description?: string;
  courseName: string;
  courseId: string;
  status: QuizStatus;
  availableFrom: string;
  availableTo: string;
  totalPoints: number;
  questions: QuizQuestion[];
  submission?: { score: number; maxScore: number; submittedAt: string; pendingGrade?: boolean };
  timeLimitMinutes?: number | null;
}

interface SubmitResult {
  score: number;
  maxScore: number;
  answers: { questionId: string; correct: boolean; selected: string | number | number[] | null; correctAnswer: string | number | number[]; correctAnswerText?: string; explanation?: string; pendingManualGrade?: boolean }[];
}

// ── Status badge ──────────────────────────────────────────────────────────────
function StatusBadge({ status }: { status: QuizStatus }) {
  const map: Record<QuizStatus, { label: string; cls: string; dot?: boolean }> = {
    upcoming:  { label: 'Upcoming',  cls: 'bg-slate-700 text-slate-400 border-slate-600' },
    open:      { label: 'Open',      cls: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40', dot: true },
    closed:    { label: 'Closed',    cls: 'bg-slate-600/30 text-slate-500 border-slate-600/50' },
    submitted: { label: 'Submitted', cls: 'bg-blue-500/20 text-blue-400 border-blue-500/40' },
  };
  const { label, cls, dot } = map[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${cls}`}>
      {dot && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />}
      {label}
    </span>
  );
}

// ── Countdown timer ───────────────────────────────────────────────────────────
function Countdown({ to }: { to: string }) {
  const [display, setDisplay] = useState('');

  useEffect(() => {
    function update() {
      const diff = new Date(to).getTime() - Date.now();
      if (diff <= 0) { setDisplay('Closing…'); return; }
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      if (d > 0) setDisplay(`${d}d ${String(h).padStart(2,'0')}h ${String(m).padStart(2,'0')}m ${String(s).padStart(2,'0')}s`);
      else        setDisplay(`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`);
    }
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [to]);

  return <span className="font-mono text-xs text-amber-400">{display}</span>;
}

// ── Quiz Modal ─────────────────────────────────────────────────────────────────
function QuizModal({ quiz, onClose }: { quiz: Quiz; onClose: () => void }) {
  const [current, setCurrent]   = useState(0);
  const [answers, setAnswers]   = useState<Record<string, string | number | number[]>>({});
  const [submitting, setSubmit] = useState(false);
  const [result, setResult]     = useState<SubmitResult | null>(null);
  const [confirm, setConfirm]   = useState(false);

  // ── Per-quiz countdown timer ─────────────────────────────────────────────
  const limitSec = quiz.timeLimitMinutes ? quiz.timeLimitMinutes * 60 : null;
  const [timeLeft, setTimeLeft] = useState<number | null>(limitSec);
  const [timeUp, setTimeUp]     = useState(false);

  useEffect(() => {
    if (timeLeft === null || result || timeUp) return;
    if (timeLeft <= 0) { setTimeUp(true); return; }
    const id = setTimeout(() => setTimeLeft(t => t !== null ? Math.max(0, t - 1) : null), 1000);
    return () => clearTimeout(id);
  }, [timeLeft, result, timeUp]);

  // Auto-submit when time runs out
  useEffect(() => {
    if (timeUp && !result && !submitting) submitQuiz();
  }, [timeUp]); // eslint-disable-line react-hooks/exhaustive-deps

  // Shuffle questions once when modal opens — answers are keyed by questionId so backend is unaffected
  const [shuffledQuestions] = useState(() => {
    const arr = [...quiz.questions];
    // Use crypto.getRandomValues for strong randomness
    for (let i = arr.length - 1; i > 0; i--) {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      const j = buf[0] % (i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  });

  const q     = shuffledQuestions[current];
  const total = shuffledQuestions.length;
  const progress = ((current + 1) / total) * 100;

  async function submitQuiz() {
    setSubmit(true);
    setConfirm(false);
    try {
      const apiAnswers: Record<string, string | number[]> = {};
      for (const [qId, val] of Object.entries(answers)) {
        if (Array.isArray(val)) {
          apiAnswers[qId] = val;
        } else {
          apiAnswers[qId] = String(val);
        }
      }
      const r = await fetch('/api/student/submit-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quizId: quiz.id, courseId: quiz.courseId, answers: apiAnswers }),
      });
      if (r.ok) {
        const data = await r.json() as {
          score: number; maxScore: number;
          results: Record<string, { correct: boolean; correctAnswer: string | number | number[]; correctAnswerText?: string; explanation?: string; type: string; pendingManualGrade?: boolean }>;
        };
        const transformed: SubmitResult = {
          score: data.score,
          maxScore: data.maxScore,
          answers: Object.entries(data.results).map(([questionId, res]) => ({
            questionId,
            correct: res.correct,
            selected: answers[questionId] ?? null,
            correctAnswer: res.correctAnswer,
            correctAnswerText: res.correctAnswerText ?? '',
            explanation: res.explanation,
            pendingManualGrade: res.pendingManualGrade ?? false,
          })),
        };
        setResult(transformed);
      } else {
        const errData = await r.json().catch(() => ({}));
        if (r.status === 409) {
          alert('This quiz has already been submitted. No retakes are allowed.');
        } else {
          alert(`Submission error: ${(errData as any).error ?? r.statusText}`);
        }
      }
    } catch (e) {
      console.error('Submit failed:', e);
      alert('A network error occurred. Please check your connection and try again.');
    } finally {
      setSubmit(false);
    }
  }

  function setAnswer(qId: string, val: string | number | number[]) {
    setAnswers((prev) => ({ ...prev, [qId]: val }));
  }

  // Count properly answered questions (exclude empty multi-correct arrays)
  const answeredCount = shuffledQuestions.filter(qst => {
    const ans = answers[qst.id];
    if (ans === undefined) return false;
    if (Array.isArray(ans)) return ans.length > 0;
    return String(ans).trim() !== '';
  }).length;

  const isLast = current === total - 1;

  // Timer display helper
  function fmtTime(sec: number) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) return `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
    return `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  }

  // Safety guard — submitted quizzes have questions: [] (API strips them)
  if (!q && !result) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-950 flex items-center justify-center p-4">
        <div className="bg-slate-900 border border-slate-700 rounded-2xl p-8 text-center space-y-4 max-w-sm w-full">
          <p className="text-2xl">✅</p>
          <p className="text-slate-200 font-semibold">Already Submitted</p>
          <p className="text-slate-400 text-sm">You have already submitted this quiz. Go to the Quizzes page to view your results.</p>
          <button onClick={onClose} className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold transition-colors">Close</button>
        </div>
      </div>
    );
  }

  // Results screen
  if (result) {
    const pct = Math.round((result.score / result.maxScore) * 100);
    return (
      <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col overflow-y-auto">
        <div className="max-w-2xl mx-auto w-full p-6 space-y-6">
          {/* Score hero */}
          <div className="text-center py-8">
            <div className="w-24 h-24 rounded-full bg-slate-800 border-4 border-blue-500 flex items-center justify-center mx-auto mb-4">
              <span className="text-3xl font-black text-blue-400">{pct}%</span>
            </div>
            <h2 className="text-2xl font-bold text-slate-100">{quiz.title}</h2>
            <p className="text-slate-400 mt-1">
              Score: <span className="text-slate-100 font-semibold">{result.score}/{result.maxScore}</span> points
            </p>
          </div>

          {/* Per-question breakdown */}
          <div className="space-y-3">
            {shuffledQuestions.map((qs, i) => {
              const ans = result.answers.find((a) => a.questionId === qs.id);
              const correct = ans?.correct ?? false;
              const isPending = ans?.pendingManualGrade ?? false;
              const isText = qs.type === 'text_input';

              // Resolve numeric indices → human-readable text for MC/TF/multi-correct
              function resolveVal(val: any): string {
                if (val === null || val === undefined) return '(none)';
                if (qs.type === 'true_false') {
                  if (val === 0 || val === '0') return 'True';
                  if (val === 1 || val === '1') return 'False';
                  return String(val);
                }
                if (Array.isArray(val)) {
                  return val.map((idx: number) => (qs.options ?? [])[idx] ?? `Option ${idx}`).join(', ');
                }
                if (typeof val === 'number' && (qs.options ?? []).length > 0) {
                  return (qs.options ?? [])[val] ?? `Option ${val}`;
                }
                return String(val);
              }

              const borderClass = isPending
                ? 'border-amber-500/40 bg-amber-500/10'
                : correct
                ? 'border-emerald-500/40 bg-emerald-500/10'
                : 'border-red-500/40 bg-red-500/10';

              return (
                <div key={qs.id} className={`rounded-xl border p-4 ${borderClass}`}>
                  <div className="flex items-start gap-3">
                    {isPending
                      ? <Clock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                      : correct
                      ? <CheckCircle className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                      : <XCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />}
                    <div className="flex-1">
                      <p className="text-slate-100 text-sm font-medium mb-1">Q{i + 1}: {qs.text}</p>

                      {/* Student answer — only shown for wrong or pending */}
                      {(!correct || isPending) && ans && (
                        <p className="text-xs text-red-300 mt-0.5">
                          Your answer: <span className="font-medium">{resolveVal(ans.selected)}</span>
                        </p>
                      )}

                      {/* Correct answer or pending notice */}
                      {isText && isPending ? (
                        <p className="text-xs text-amber-300 mt-0.5">⏳ Pending manual review by instructor</p>
                      ) : (
                        <p className={`text-xs mt-0.5 ${correct ? 'text-slate-100' : 'text-emerald-300'}`}>
                          Correct: <span className="font-medium">{ans?.correctAnswerText || resolveVal(ans?.correctAnswer)}</span>
                        </p>
                      )}

                      {qs.explanation && (
                        <p className="text-xs text-slate-400 mt-1 italic">{qs.explanation}</p>
                      )}
                    </div>
                    <span className={`text-xs shrink-0 font-semibold whitespace-nowrap ${isPending ? 'text-amber-400' : correct ? 'text-emerald-400' : 'text-slate-400'}`}>
                      {correct ? `${qs.points}/${qs.points}` : `${qs.points}`}pt
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            onClick={onClose}
            className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col">
      {/* Top bar */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-900 shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-700 transition-colors">
            <X className="w-5 h-5" />
          </button>
          <div>
            <p className="text-slate-100 font-semibold text-sm">{quiz.title}</p>
            <p className="text-slate-500 text-xs">Question {current + 1} of {total}</p>
          </div>
        </div>
        <div className="text-right">
          {timeLeft !== null ? (
            <>
              <span className={`font-mono text-sm font-bold ${timeLeft <= 300 ? 'text-red-400 animate-pulse' : 'text-amber-400'}`}>
                {timeUp ? "Time's up!" : fmtTime(timeLeft)}
              </span>
              <p className="text-xs text-slate-500">time remaining</p>
            </>
          ) : (
            <>
              <Countdown to={quiz.availableTo} />
              <p className="text-xs text-slate-500">until close</p>
            </>
          )}
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-1 bg-slate-800 shrink-0">
        <div
          className="h-full bg-blue-500 transition-all duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Question */}
      <div className="flex-1 overflow-y-auto p-4 md:p-8 w-full">
        <div className="space-y-5">
          <div>
            <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider mb-2">
              {q.points} point{q.points !== 1 ? 's' : ''}
            </p>
            <p className="text-slate-100 text-lg font-medium whitespace-pre-wrap leading-relaxed">{q.text}</p>
          </div>

          {q.imageUrl && (
            <img
              src={q.imageUrl}
              alt="Question image"
              className="max-h-48 object-contain rounded-xl border border-slate-700 bg-slate-800"
            />
          )}

          {q.type === 'multiple_choice' && q.options && (
            <div className="space-y-2">
              {q.isMultiCorrect && (
                <p className="text-xs text-blue-400 font-medium">Select all that apply</p>
              )}
              {q.options.map((opt, idx) => {
                const selectedArr = Array.isArray(answers[q.id]) ? answers[q.id] as number[] : [];
                const selected = q.isMultiCorrect ? selectedArr.includes(idx) : answers[q.id] === idx;
                return (
                  <button
                    key={idx}
                    onClick={() => {
                      if (q.isMultiCorrect) {
                        const curr = Array.isArray(answers[q.id]) ? answers[q.id] as number[] : [];
                        const next = curr.includes(idx) ? curr.filter(i => i !== idx) : [...curr, idx];
                        setAnswer(q.id, next);
                      } else {
                        setAnswer(q.id, idx);
                      }
                    }}
                    className={`w-full text-left px-4 py-3.5 rounded-xl border transition-all text-sm font-medium ${
                      selected
                        ? 'bg-blue-600/20 border-blue-500 text-blue-300 ring-1 ring-blue-500/40'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-slate-500 hover:bg-slate-700/60'
                    }`}
                  >
                    <span className={`inline-flex items-center justify-center w-6 h-6 rounded-${q.isMultiCorrect ? 'md' : 'full'} text-xs font-bold mr-3 border ${
                      selected ? 'bg-blue-500 border-blue-400 text-white' : 'bg-slate-700 border-slate-600 text-slate-400'
                    }`}>
                      {q.isMultiCorrect ? (selected ? '✓' : '') : String.fromCharCode(65 + idx)}
                    </span>
                    {opt}
                  </button>
                );
              })}
            </div>
          )}

          {q.type === 'true_false' && (
            <div className="space-y-2">
              {['True', 'False'].map((opt, idx) => {
                const selected = answers[q.id] === idx;
                return (
                  <button
                    key={idx}
                    onClick={() => setAnswer(q.id, idx)}
                    className={`w-full text-left px-4 py-3.5 rounded-xl border transition-all text-sm font-medium ${
                      selected
                        ? 'bg-blue-600/20 border-blue-500 text-blue-300 ring-1 ring-blue-500/40'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-slate-500 hover:bg-slate-700/60'
                    }`}
                  >
                    <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold mr-3 border ${
                      selected ? 'bg-blue-500 border-blue-400 text-white' : 'bg-slate-700 border-slate-600 text-slate-400'
                    }`}>
                      {opt[0]}
                    </span>
                    {opt}
                  </button>
                );
              })}
            </div>
          )}

          {q.type === 'text_input' && (
            <textarea
              value={(answers[q.id] as string) ?? ''}
              onChange={(e) => setAnswer(q.id, e.target.value)}
              placeholder="Type your answer here…"
              rows={4}
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-slate-100 text-sm placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/30 resize-none"
            />
          )}
        </div>
      </div>

      {/* Bottom buttons */}
      <div className="shrink-0 border-t border-slate-800 bg-slate-900 px-4 py-4 flex items-center justify-between gap-3 w-full">
        <button
          onClick={() => setCurrent((c) => Math.max(0, c - 1))}
          disabled={current === 0}
          className="px-5 py-2.5 rounded-xl border border-slate-700 text-slate-400 hover:text-slate-100 hover:border-slate-500 disabled:opacity-30 disabled:cursor-not-allowed transition-colors text-sm font-medium"
        >
          Back
        </button>

        {!isLast ? (
          <button
            onClick={() => setCurrent((c) => Math.min(total - 1, c + 1))}
            className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold transition-colors text-sm"
          >
            Next <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            onClick={() => setConfirm(true)}
            disabled={submitting}
            className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-semibold transition-colors text-sm"
          >
            {submitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Submit Quiz
          </button>
        )}
      </div>

      {/* Confirm dialog */}
      {confirm && (
        <div className="fixed inset-0 z-60 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 max-w-sm w-full space-y-4">
            <h3 className="text-slate-100 font-bold text-lg">Submit Quiz?</h3>
            <p className="text-slate-400 text-sm">
              You have answered {answeredCount} of {total} questions.
              This cannot be undone.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setConfirm(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-700 text-slate-400 hover:text-slate-100 transition-colors text-sm font-medium"
              >
                Go Back
              </button>
              <button
                onClick={submitQuiz}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition-colors text-sm"
              >
                Confirm Submit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Quiz Card ──────────────────────────────────────────────────────────────────
function QuizCard({ quiz, onOpen }: { quiz: Quiz; onOpen: () => void }) {
  const from = new Date(quiz.availableFrom).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const to   = new Date(quiz.availableTo).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="bg-slate-800 border border-slate-700 rounded-2xl p-5 flex flex-col gap-4 hover:border-slate-600 transition-colors">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-slate-100 font-semibold text-sm">{quiz.title}</p>
          <p className="text-slate-500 text-xs mt-0.5">{quiz.courseName}</p>
        </div>
        <StatusBadge status={quiz.status} />
      </div>

      <div className="text-xs text-slate-500 space-y-1">
        <p>Opens: <span className="text-slate-400">{from}</span></p>
        <p>Closes: <span className="text-slate-400">{to}</span></p>
        {quiz.status === 'submitted' && quiz.submission
          ? <p>Score: <span className="text-slate-300 font-semibold">{quiz.submission.score}<span className="text-slate-500 font-normal">/{quiz.submission.maxScore}</span></span></p>
          : <p>Points: <span className="text-slate-300 font-semibold">{quiz.totalPoints}</span></p>}
      </div>

      {quiz.status === 'open' && (
        <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2 flex items-center justify-between">
          <span className="text-xs text-amber-400 font-medium">Closes in:</span>
          <Countdown to={quiz.availableTo} />
        </div>
      )}

      {quiz.status === 'submitted' && quiz.submission && (
        <SubmittedQuizReport quiz={quiz} />
      )}

      {quiz.status === 'open' && (
        <button
          onClick={onOpen}
          className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2"
        >
          Start Quiz <ChevronRight className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

// ── Submitted Quiz Report ─────────────────────────────────────────────────────
/** Converts a raw numeric answer (index) back to human-readable option text */
function resolveAnswer(r: any, val: any): string {
  if (val === null || val === undefined) return '—';
  const opts: string[] = r.options ?? [];
  const type = (r.type ?? '').replace(/-/g, '_');

  if (type === 'true_false') {
    const idx = parseInt(String(val), 10);
    return !isNaN(idx) ? (['True', 'False'][idx] ?? String(val)) : String(val);
  }

  if ((type === 'multiple_choice' || type === 'single_choice') && opts.length > 0) {
    if (Array.isArray(val)) {
      const labels = val.map(i => opts[Number(i)] ?? `Option ${i}`);
      return labels.join(', ');
    }
    const idx = parseInt(String(val), 10);
    return !isNaN(idx) ? (opts[idx] ?? String(val)) : String(val);
  }

  if (Array.isArray(val)) return val.join(', ');
  return String(val);
}

function SubmittedQuizReport({ quiz }: { quiz: Quiz }) {
  const sub = quiz.submission!;
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading]   = useState(false);
  const [report, setReport]     = useState<any>(null);

  async function loadReport() {
    if (report) return;
    setLoading(true);
    try {
      const r = await fetch(`/api/student/quiz-result?quizId=${quiz.id}`);
      if (r.ok) setReport(await r.json());
    } catch { /* ignore */ } finally { setLoading(false); }
  }

  function toggle() {
    if (!expanded) loadReport();
    setExpanded(e => !e);
  }

  const isPending = sub.pendingGrade ?? false;
  const pct = Math.round((sub.score / sub.maxScore) * 100);

  return (
    <div className="space-y-2">
      {/* Score row */}
      <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl px-3 py-2 flex items-center justify-between">
        <span className="text-xs text-blue-400 font-medium flex items-center gap-1.5">
          Score
          {isPending && <span className="text-xs text-amber-400 font-normal">(partial — pending review)</span>}
        </span>
        <span className="text-blue-300 font-bold text-sm">
          {sub.score}/{sub.maxScore}
          <span className="text-blue-500 font-normal text-xs ml-1">({pct}%)</span>
        </span>
      </div>

      {/* View Report button */}
      <button
        onClick={toggle}
        className="w-full text-xs text-slate-400 hover:text-slate-200 flex items-center justify-center gap-1.5 py-1.5 rounded-lg hover:bg-slate-700/30 transition-colors"
      >
        📋 {expanded ? 'Hide Report' : 'View Report'}
      </button>

      {/* Report panel */}
      {expanded && (
        <div className="bg-slate-900/60 border border-slate-700/50 rounded-xl p-3 space-y-2">
          {loading && <p className="text-xs text-slate-500 text-center">Loading…</p>}
          {!loading && isPending && (
            <div className="text-center space-y-1 py-2">
              <p className="text-amber-400 text-sm">⏳ Awaiting Instructor Review</p>
              <p className="text-slate-400 text-xs">Your text answers are being reviewed. Full results will appear once grading is complete.</p>
            </div>
          )}
          {!loading && report && !report.pendingGrade && (
            <div className="space-y-2">
              {Object.entries(report.results as Record<string, any>).map(([qId, r]: [string, any]) => (
                <div key={qId} className={`rounded-lg p-2.5 border text-xs ${r.correct ? 'bg-emerald-900/20 border-emerald-700/40' : 'bg-red-900/20 border-red-700/40'}`}>
                  <div className="flex items-start gap-2">
                    <span className={`text-base mt-0.5 shrink-0 ${r.correct ? 'text-emerald-400' : 'text-red-400'}`}>{r.correct ? '✓' : '✗'}</span>
                    <div className="flex-1 space-y-1 min-w-0">
                      <p className="text-slate-200 font-medium leading-snug">{r.questionText}</p>
                      <p className="text-slate-400">
                        Your answer: <span className={`font-medium ${r.correct ? 'text-emerald-300' : 'text-red-300'}`}>{resolveAnswer(r, r.studentAnswer)}</span>
                      </p>
                      {!r.correct && (
                        <p className="text-slate-400">
                          Correct answer: <span className="font-medium text-emerald-300">{resolveAnswer(r, r.correctAnswer)}</span>
                        </p>
                      )}
                      {r.explanation && <p className="text-slate-500 italic">{r.explanation}</p>}
                    </div>
                    <span className="text-slate-500 shrink-0">{r.pointsEarned}/{r.pointsMax}pt</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Instructor quiz tracker ───────────────────────────────────────────────────
interface InstructorQuiz {
  quizId: string; courseId: string; title: string; description: string;
  availableFrom: string; availableTo: string;
  published: boolean; createdAt: string;
  submissionCount: number; enrolledCount: number;
}
interface QuizStudentSub {
  email: string; firstName: string; lastName: string;
  submitted: boolean; score: number | null; maxScore: number | null; submittedAt: string | null;
  pendingGrade?: boolean;
  results?: Record<string, any>;
}

function formatDate(iso: string) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function InstructorQuizRow({ quiz, courseId }: { quiz: InstructorQuiz; courseId: string }) {
  const [expanded, setExpanded]   = useState(false);
  const [subs, setSubs]           = useState<QuizStudentSub[]>([]);
  const [loading, setLoading]     = useState(false);
  const [reviewing, setReviewing] = useState<string | null>(null); // email

  async function loadSubs() {
    if (subs.length > 0) { setExpanded(!expanded); return; }
    setExpanded(true); setLoading(true);
    try {
      const r = await fetch(`/api/instructor/quiz-submissions?quizId=${quiz.quizId}&courseId=${courseId}`);
      if (r.ok) { const d = await r.json(); setSubs(d.submissions ?? []); }
    } finally { setLoading(false); }
  }

  function toggle() {
    if (!expanded && subs.length === 0) loadSubs();
    else setExpanded(!expanded);
  }

  async function gradeAnswer(email: string, questionId: string, correct: boolean) {
    const r = await fetch('/api/instructor/grade-answer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quizId: quiz.quizId, email, questionId, correct }),
    });
    if (r.ok) {
      const data = await r.json();
      setSubs(prev => prev.map(s => {
        if (s.email !== email) return s;
        const updatedResults = { ...(s.results ?? {}) };
        if (updatedResults[questionId]) {
          updatedResults[questionId] = {
            ...updatedResults[questionId],
            correct, pendingManualGrade: false, manuallyGraded: true,
            pointsEarned: correct ? updatedResults[questionId].pointsMax : 0,
          };
        }
        return { ...s, score: data.score, pendingGrade: data.pendingGrade, results: updatedResults };
      }));
    }
  }

  const submittedSubs   = subs.filter(s => s.submitted);
  const pendingSubs     = submittedSubs.filter(s => s.pendingGrade);
  const submittedCount  = submittedSubs.length;
  const avgScore = submittedSubs.filter(s => s.maxScore).length > 0
    ? Math.round(submittedSubs.reduce((acc, s) => acc + (s.score! / s.maxScore!) * 100, 0) / submittedSubs.filter(s => s.maxScore).length)
    : null;

  const nowMs = Date.now();
  const fromMs = quiz.availableFrom ? new Date(quiz.availableFrom).getTime() : -Infinity;
  const toMs   = quiz.availableTo   ? new Date(quiz.availableTo).getTime()   : Infinity;
  const isOpen = fromMs <= nowMs && nowMs <= toMs;
  const isPast = !!quiz.availableTo && nowMs > toMs;

  return (
    <div className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden">
      <div className="px-5 py-4 flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <p className="text-slate-100 font-semibold text-sm">{quiz.title}</p>
            <span className={`text-xs px-2 py-0.5 rounded-full border ${quiz.published ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' : 'bg-slate-600/20 text-slate-500 border-slate-700'}`}>
              {quiz.published ? 'Published' : 'Draft'}
            </span>
            <span className={`text-xs px-2 py-0.5 rounded-full border ${isOpen ? 'bg-blue-500/20 text-blue-400 border-blue-500/40' : isPast ? 'bg-slate-600/20 text-slate-500 border-slate-600' : 'bg-amber-500/20 text-amber-400 border-amber-500/40'}`}>
              {isOpen ? 'Open' : isPast ? 'Closed' : 'Upcoming'}
            </span>
            {pendingSubs.length > 0 && (
              <span className="text-xs px-2 py-0.5 rounded-full border bg-amber-500/20 text-amber-400 border-amber-500/40">
                ⚠️ {pendingSubs.length} need{pendingSubs.length === 1 ? 's' : ''} grading
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            {quiz.availableFrom && <span className="flex items-center gap-1"><Clock className="w-3 h-3" />Open {formatDate(quiz.availableFrom)}</span>}
            {quiz.availableTo   && <span className="flex items-center gap-1"><Clock className="w-3 h-3" />Close {formatDate(quiz.availableTo)}</span>}
            {subs.length > 0 && (
              <span className="text-slate-400">
                <span className="text-emerald-400 font-semibold">{submittedCount}</span>/{subs.length} submitted
                {avgScore !== null && <span className="text-blue-400 ml-2">avg {avgScore}%</span>}
              </span>
            )}
          </div>
        </div>
        <button onClick={toggle}
          className="shrink-0 flex items-center gap-2 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg text-xs font-medium transition-colors">
          <Users className="w-3.5 h-3.5" />
          {expanded ? 'Hide' : 'View Submissions'}
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {expanded && (
        <div className="border-t border-slate-700/60">
          {loading ? (
            <div className="py-6 text-center"><RefreshCw className="w-4 h-4 animate-spin text-blue-400 mx-auto" /></div>
          ) : subs.length === 0 ? (
            <div className="py-6 text-center text-slate-600 text-sm italic">No students enrolled yet</div>
          ) : (
            <div className="divide-y divide-slate-700/20">
              {subs.map(s => {
                // Helper: resolve numeric answer index → text label
                function resolveInstructorAnswer(r: any, val: any): string {
                  if (val === null || val === undefined) return '(blank)';
                  const opts: string[] = r.options ?? [];
                  if (r.type === 'true_false') {
                    if (val === 0 || val === '0') return 'True';
                    if (val === 1 || val === '1') return 'False';
                    return String(val);
                  }
                  if (r.type === 'multiple_choice' || r.type === 'single_choice') {
                    if (Array.isArray(val)) return val.map((i: number) => opts[i] ?? `Option ${i}`).join(', ');
                    const idx = Number(val);
                    return isNaN(idx) ? String(val) : (opts[idx] ?? `Option ${idx}`);
                  }
                  if (Array.isArray(val)) return val.map((i: number) => opts[i] ?? `Option ${i}`).join(', ');
                  return String(val);
                }

                return (
                  <div key={s.email}>
                    {/* Main student row */}
                    <div className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm hover:bg-slate-700/10">
                      <div className="flex-1 min-w-0">
                        <p className="text-slate-100 font-medium">{s.firstName} {s.lastName}</p>
                        <p className="text-slate-500 text-xs font-mono">{s.email}</p>
                      </div>
                      {s.submitted ? (
                        <>
                          <span className="text-xs px-2 py-0.5 rounded-full border bg-emerald-500/20 text-emerald-400 border-emerald-500/40">Submitted</span>
                          {s.maxScore ? (
                            <span className="font-semibold text-blue-400 text-sm">
                              {s.score}/{s.maxScore} <span className="text-slate-500 text-xs font-normal">({Math.round((s.score! / s.maxScore) * 100)}%)</span>
                            </span>
                          ) : null}
                          <span className="text-xs text-slate-500">{s.submittedAt ? formatDate(s.submittedAt) : ''}</span>
                          {/* Answers button — always shown for submitted students */}
                          <button
                            onClick={() => setReviewing(reviewing === s.email ? null : s.email)}
                            className={`text-xs px-2.5 py-1 rounded-lg border font-semibold transition-colors ${
                              s.pendingGrade
                                ? 'bg-amber-500/20 text-amber-400 border-amber-500/30 hover:bg-amber-500/30'
                                : 'bg-slate-700 text-slate-400 border-slate-600 hover:bg-slate-600'
                            }`}
                          >
                            {s.pendingGrade ? '⚠️ Review' : '📋 Answers'}
                          </button>
                        </>
                      ) : (
                        <span className="text-slate-600 text-xs italic">Not submitted</span>
                      )}
                    </div>

                    {/* Full answers panel */}
                    {reviewing === s.email && s.submitted && (
                      <div className="bg-slate-900/60 border-t border-slate-700/40 px-4 pb-3 pt-2 space-y-2">
                        <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider mb-1">All Answers</p>
                        {Object.keys(s.results ?? {}).length === 0 && (
                          <p className="text-slate-600 text-xs italic">No submission data available (old submission format).</p>
                        )}
                        {Object.entries(s.results ?? {}).map(([qId, r]: [string, any]) => {
                          const isText = r.type === 'text_input' || r.type === 'text-input';
                          const studentAns = resolveInstructorAnswer(r, r.studentAnswer);
                          const correctAns = isText ? String(r.correctAnswer ?? '') : resolveInstructorAnswer(r, r.correctAnswer);
                          return (
                            <div key={qId} className={`rounded-lg p-3 text-xs border space-y-1 ${
                              r.pendingManualGrade
                                ? 'border-amber-500/30 bg-amber-900/10'
                                : r.correct
                                ? 'border-emerald-700/30 bg-emerald-900/10'
                                : 'border-red-700/30 bg-red-900/10'
                            }`}>
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-slate-300 font-medium flex-1">{r.questionText}</p>
                                <span className="shrink-0 text-slate-500">{r.pointsEarned ?? '?'}/{r.pointsMax}pt</span>
                              </div>
                              <p className="text-slate-400">
                                Student: <span className={`font-mono ${r.correct ? 'text-emerald-300' : r.pendingManualGrade ? 'text-amber-300' : 'text-red-300'}`}>{studentAns}</span>
                              </p>
                              {!r.correct && !r.pendingManualGrade && (
                                <p className="text-slate-500">Expected: <span className="font-mono text-emerald-400">{correctAns}</span></p>
                              )}
                              {isText && r.pendingManualGrade ? (
                                <div className="flex gap-2 pt-1">
                                  <button
                                    onClick={() => gradeAnswer(s.email, qId, true)}
                                    className="flex-1 py-1.5 rounded-lg bg-emerald-600/30 text-emerald-400 hover:bg-emerald-600/50 border border-emerald-600/40 font-semibold transition-colors"
                                  >✓ Mark Correct</button>
                                  <button
                                    onClick={() => gradeAnswer(s.email, qId, false)}
                                    className="flex-1 py-1.5 rounded-lg bg-red-900/30 text-red-400 hover:bg-red-900/50 border border-red-700/40 font-semibold transition-colors"
                                  >✗ Mark Incorrect</button>
                                </div>
                              ) : (
                                <p className="text-slate-600 pt-0.5">
                                  {r.pendingManualGrade ? '⚠️ Awaiting manual grade' : r.correct ? '✓ Correct' : '✗ Incorrect'}
                                  {r.manuallyGraded ? ' (manually graded)' : ''}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface InstructorCourseQuizBlock {
  courseId: string; courseName: string; quizzes: InstructorQuiz[];
}

const QUIZ_COURSES = [
  { id: 'sec-cy1-f26', name: 'CYBR 4310 — Penetration Testing' },
  { id: 'sec-ns1-f26', name: 'ITSY 2301 — Firewalls and Network Security' },
  { id: 'sec-os1-f26', name: 'ITSY 1300 — OSINT and Introductory Security Analysis' },
];

function InstructorQuizzesView() {
  const { instructorView } = useAuthStore();
  const [blocks, setBlocks] = useState<InstructorCourseQuizBlock[]>([]);
  const [loading, setLoading] = useState(true);

  const courseIds = instructorView === 'all'
    ? ['sec-cy1-f26', 'sec-ns1-f26', 'sec-os1-f26']
    : [instructorView];

  async function load(ids: string[]) {
    setLoading(true);
    try {
      const results = await Promise.all(ids.map(async (cId) => {
        const r = await fetch(`/api/instructor/quizzes?courseId=${cId}`);
        const quizzes = r.ok ? ((await r.json()).quizzes ?? []) : [];
        return { courseId: cId, courseName: QUIZ_COURSES.find(c => c.id === cId)?.name ?? cId, quizzes };
      }));
      setBlocks(results);
    } finally { setLoading(false); }
  }

  useEffect(() => { load(courseIds); }, [instructorView]);

  const subtitle = instructorView === 'all'
    ? 'All Courses — submission tracker'
    : `${QUIZ_COURSES.find(c => c.id === instructorView)?.name ?? ''} — submission tracker`;

  const totalQuizzes = blocks.reduce((s, b) => s + b.quizzes.length, 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <FileQuestion className="w-6 h-6 text-blue-400" />
          <div>
            <h1 className="text-2xl font-bold text-slate-100">Quizzes & Exams</h1>
            <p className="text-slate-400 text-sm">{subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => load(courseIds)} className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <a href="/admin" className="flex items-center gap-2 px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-medium transition-colors">
            Manage in Admin →
          </a>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <RefreshCw className="w-6 h-6 animate-spin text-blue-400 mr-2" />
          <span className="text-slate-400">Loading quizzes…</span>
        </div>
      ) : totalQuizzes === 0 ? (
        <div className="bg-slate-800 border border-slate-700 rounded-2xl p-12 text-center space-y-3">
          <FileQuestion className="w-10 h-10 text-slate-600 mx-auto" />
          <p className="text-slate-400 font-medium">No quizzes yet for {subtitle.split(' —')[0]}</p>
          <a href="/admin" className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition-colors">
            Create quizzes in Admin →
          </a>
        </div>
      ) : (
        <div className="space-y-8">
          {blocks.map(block => (
            <div key={block.courseId}>
              {instructorView === 'all' && (
                <div className="flex items-center gap-3 mb-4">
                  <div className="h-px flex-1 bg-slate-700" />
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-widest px-2">{block.courseName}</span>
                  <div className="h-px flex-1 bg-slate-700" />
                </div>
              )}
              {block.quizzes.length === 0 ? (
                <p className="text-slate-600 text-sm italic pl-2">No quizzes yet for this course</p>
              ) : (
                <div className="space-y-3">
                  {block.quizzes.map(q => (
                    <InstructorQuizRow key={q.quizId} quiz={q} courseId={block.courseId} />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function QuizzesPage() {
  const { user } = useAuthStore();

  // Instructors get the submission tracker; students get the quiz-taking view
  if (user?.role === 'instructor') return <InstructorQuizzesView />;

  return <StudentQuizzesView />;
}

function StudentQuizzesView() {
  const { activeSection } = useAuthStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [active, setActive]   = useState<Quiz | null>(null);

  const COURSE_NAMES: Record<string, string> = {
    'sec-cy1-f26':   'CYBR 4310 — Penetration Testing',
    'sec-ns1-f26':   'ITSY 2301 — Firewalls and Network Security',
    'sec-os1-f26':   'ITSY 1300 — OSINT and Introductory Security Analysis',
    'sec-test-f26':  'TEST 101 — Test Class',
  };

  async function load() {
    setLoading(true);
    try {
      const courseId = activeSection?.sectionId ?? '';
      const r = await fetch(`/api/student/quizzes${courseId ? `?courseId=${courseId}` : ''}`);
      if (r.ok) {
        const data = await r.json() as {
          quizzes: {
            quizId: string; courseId: string; title: string; description?: string;
            availableFrom: string; availableTo: string; timeLimitMinutes?: number;
            questions: { id: string; type: string; text: string; imageUrl?: string; options?: string[]; isMultiCorrect?: boolean; points: number; explanation?: string }[];
            submitted: boolean; score?: number; maxScore?: number; submittedAt?: string; isOpen: boolean;
          }[]
        };
        const transformed: Quiz[] = (data.quizzes ?? []).map(q => {
          let status: QuizStatus = 'upcoming';
          if (q.submitted) status = 'submitted';
          else if (q.isOpen) status = 'open';
          else if (q.availableTo && Date.now() > new Date(q.availableTo).getTime()) status = 'closed';
          const questions: QuizQuestion[] = (q.questions ?? []).map(qst => ({
            ...qst,
            type: (qst.type === 'multiple_choice' || qst.type === 'multiple-choice')
              ? 'multiple_choice'
              : qst.type === 'true_false'
                ? 'true_false'
                : 'text_input',
            isMultiCorrect: qst.isMultiCorrect ?? false,
          } as QuizQuestion));
          return {
            id: q.quizId,
            courseId: q.courseId,
            courseName: COURSE_NAMES[q.courseId] ?? q.courseId,
            title: q.title,
            description: q.description,
            availableFrom: q.availableFrom,
            availableTo: q.availableTo,
            timeLimitMinutes: (q as any).timeLimitMinutes ?? null,
            status,
            totalPoints: questions.reduce((s, qst) => s + (qst.points ?? 0), 0),
            questions,
            submission: q.submitted ? { score: q.score ?? 0, maxScore: q.maxScore ?? 0, submittedAt: q.submittedAt ?? '', pendingGrade: (q as any).pendingGrade ?? false } : undefined,
          };
        });
        setQuizzes(transformed);

        // Deeplink: if ?quizId= param is present, auto-open that quiz (only if it's open)
        const deepQuizId = searchParams.get('quizId');
        if (deepQuizId) {
          const target = transformed.find(q => q.id === deepQuizId);
          if (target && target.status === 'open') {
            setActive(target);
          }
          // Always clean the URL regardless of status
          setSearchParams({}, { replace: true });
        }
      }
    } catch (e) {
      console.error('Failed to load quizzes:', e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [activeSection?.sectionId]);

  const groups: { label: string; items: Quiz[] }[] = [
    { label: 'Open Now',   items: quizzes.filter((q) => q.status === 'open') },
    { label: 'Upcoming',   items: quizzes.filter((q) => q.status === 'upcoming') },
    { label: 'Submitted',  items: quizzes.filter((q) => q.status === 'submitted') },
    { label: 'Closed',     items: quizzes.filter((q) => q.status === 'closed') },
  ].filter((g) => g.items.length > 0);

  return (
    <>
      {active && <QuizModal quiz={active} onClose={() => { setActive(null); load(); }} />}

      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
              <FileQuestion className="w-6 h-6 text-blue-400" />
              Quizzes &amp; Exams
            </h1>
            <p className="text-slate-400 text-sm mt-1">Click an open quiz to begin. Submitted quizzes show your score.</p>
          </div>
          <button
            onClick={load}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <RefreshCw className="w-6 h-6 animate-spin text-blue-400 mr-2" />
            <span className="text-slate-400">Loading quizzes…</span>
          </div>
        ) : quizzes.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center space-y-4">
            <div className="w-20 h-20 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center">
              <FileQuestion className="w-10 h-10 text-slate-600" />
            </div>
            <div>
              <p className="text-slate-300 font-semibold text-lg">No quizzes yet</p>
              <p className="text-slate-500 text-sm mt-1">Your instructor hasn't published any quizzes for this course.</p>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            {groups.map((group) => (
              <div key={group.label}>
                <h2 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">{group.label}</h2>
                <div className="grid grid-cols-1 gap-4">
                  {group.items.map((quiz) => (
                    <QuizCard key={quiz.id} quiz={quiz} onOpen={() => setActive(quiz)} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
