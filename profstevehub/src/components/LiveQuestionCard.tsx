import { useCallback, useEffect, useState } from 'react';
import { Hand, Send, Loader2, PartyPopper, Hourglass } from 'lucide-react';
import { POINT_CATEGORIES } from '../mock-data';

/** Courses with live participation questions (keep in sync with api/src/functions/live-questions.ts). */
export const LIVE_Q_COURSE_IDS = ['sec-cy1-f26', 'sec-os1-f26', 'sec-test-f26']; // NOT ITSY 2301

interface LiveQ {
  questionId: string; label: string; category: string; points: number; mode: 'hand' | 'typed';
  status: 'open' | 'closed'; spotsLeft: number;
  myResponse: { status: 'pending' | 'approved' | 'declined'; answer: string; position: number; respondedAt: string } | null;
}

const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][((n % 100) - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th'}`;

/** Student card — respond to a live participation question for extra points. */
export default function LiveQuestionCard({ courseId }: { courseId: string }) {
  const [q, setQ] = useState<LiveQ | null>(null);
  const [answer, setAnswer] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/student/live-question?courseId=${courseId}`);
      if (r.ok) { const d = await r.json(); setQ(d.enabled ? d.question : null); }
    } catch { /* transient */ }
  }, [courseId]);

  useEffect(() => {
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, [load]);

  async function respond() {
    if (!q || sending) return;
    if (q.mode === 'typed' && !answer.trim()) return;
    setSending(true); setError('');
    try {
      const r = await fetch('/api/student/live-question/respond', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId, questionId: q.questionId, answer }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setError(d.error ?? 'Could not send your response.');
      else setAnswer('');
      await load();
    } finally { setSending(false); }
  }

  if (!q) return null;
  const cat = POINT_CATEGORIES[q.category as keyof typeof POINT_CATEGORIES];
  const mine = q.myResponse;

  // ── Result: approved ───────────────────────────────────────────────────────
  if (mine?.status === 'approved') {
    return (
      <div className="relative overflow-hidden rounded-2xl border border-emerald-500/40 bg-gradient-to-br from-emerald-900/40 via-slate-800 to-slate-800 p-5">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center animate-bounce">
            <PartyPopper className="w-6 h-6 text-emerald-300" />
          </div>
          <div>
            <p className="text-2xl font-black text-emerald-300">+{q.points} pts awarded! 🎉</p>
            <p className="text-sm text-slate-400">{cat?.emoji} {q.label} — great job!</p>
          </div>
        </div>
      </div>
    );
  }

  // ── Result: declined ───────────────────────────────────────────────────────
  if (mine?.status === 'declined') {
    return (
      <div className="rounded-2xl border border-slate-700 bg-slate-800 p-5 flex items-center gap-4">
        <span className="text-3xl">💪</span>
        <div>
          <p className="font-semibold text-slate-100">Not this time — keep trying!</p>
          <p className="text-sm text-slate-400">{q.label} · more chances to earn points are coming.</p>
        </div>
      </div>
    );
  }

  // ── Responded, waiting for the instructor ─────────────────────────────────
  if (mine) {
    if (q.status === 'closed') return null; // question closed without a decision
    return (
      <div className="rounded-2xl border border-indigo-500/40 bg-gradient-to-br from-indigo-900/30 via-slate-800 to-slate-800 p-5 flex items-center gap-4">
        <div className="w-12 h-12 rounded-full bg-indigo-500/15 border border-indigo-500/40 flex items-center justify-center">
          <Hourglass className="w-5 h-5 text-indigo-300 animate-pulse" />
        </div>
        <div className="min-w-0">
          <p className="font-semibold text-slate-100">
            {q.mode === 'hand' ? `You're in — ${ordinal(mine.position)} in line` : 'Answer sent!'}
          </p>
          <p className="text-sm text-slate-400 truncate">
            {q.mode === 'hand' ? 'Wait for Prof. Steve to call on you.' : `"${mine.answer}"`} · waiting for review
          </p>
        </div>
      </div>
    );
  }

  if (q.status !== 'open') return null;

  // ── Open question, not yet responded ──────────────────────────────────────
  return (
    <div className="relative overflow-hidden rounded-2xl border border-amber-500/40 bg-gradient-to-br from-amber-900/30 via-slate-800 to-slate-800 p-5 shadow-lg shadow-amber-500/10">
      <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />
      <div className="relative space-y-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-400" />
          </span>
          <span className="text-xs font-semibold uppercase tracking-widest text-amber-300">Participation question · extra points</span>
          <span className="ml-auto text-xs font-black text-amber-300 bg-amber-500/15 border border-amber-500/30 px-2.5 py-1 rounded-full">+{q.points} pts</span>
        </div>
        <div>
          <h3 className="text-lg font-bold text-slate-100">{cat?.emoji ?? '🙋'} {q.label}</h3>
          <p className="text-sm text-slate-400">
            {q.mode === 'hand' ? 'Know the answer? Tap respond and wait to be called on.' : 'Type your answer below and submit it.'}
            {q.spotsLeft > 0 && ` · ${q.spotsLeft} spot${q.spotsLeft === 1 ? '' : 's'} left`}
          </p>
        </div>

        {q.mode === 'typed' ? (
          <form onSubmit={e => { e.preventDefault(); respond(); }} className="flex flex-col sm:flex-row gap-2">
            <input value={answer} onChange={e => setAnswer(e.target.value)} maxLength={500} placeholder="Your answer…"
              className="flex-1 bg-slate-900/80 border border-slate-600 focus:border-amber-400 focus:ring-2 focus:ring-amber-500/30 rounded-xl px-4 py-3 text-slate-100 placeholder:text-slate-600 outline-none transition" />
            <button type="submit" disabled={!answer.trim() || sending}
              className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold text-sm transition-colors">
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Submit
            </button>
          </form>
        ) : (
          <button onClick={respond} disabled={sending}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-bold transition-colors">
            {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Hand className="w-5 h-5" />} 🙋 Respond
          </button>
        )}
        {error && <p className="text-sm text-red-300">{error}</p>}
      </div>
    </div>
  );
}
