import { useEffect, useState, useRef } from 'react';
import {
  ClipboardList, ChevronDown, ChevronUp, RefreshCw, Upload, FileText,
  Check, Clock, AlertCircle, Send, Users, FileQuestion, Download,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store';

// ── Shared types ──────────────────────────────────────────────────────────────
interface Submission {
  submitted: boolean; isLate: boolean;
  textContent: string | null; fileUrl: string | null; fileName: string | null;
  submittedAt: string | null; points: number | null; maxPoints: number;
  feedback: string; status: string; submittedViaCanvas?: boolean;
}
interface ApiAssignment {
  id: string; courseId: string; categoryId: string; categoryName: string;
  title: string; description: string; dueDate: string; maxPoints: number;
  allowTextSubmission: boolean; allowFileSubmission: boolean;
  quizId: string | null; labUrl: string | null;
  instructionsFileUrl: string | null; instructionsFileName: string | null;
  submission: Submission | null;
}
interface StudentSubmission {
  email: string; firstName: string; lastName: string;
  submitted: boolean; isLate: boolean;
  textContent: string | null; fileUrl: string | null; fileName: string | null;
  submittedAt: string | null; points: number | null; maxPoints: number;
  feedback: string; status: string;
}
interface CourseData { courseId: string; assignments: ApiAssignment[]; }

const CAT_COLORS = ['bg-sky-500','bg-violet-500','bg-emerald-500','bg-amber-500','bg-rose-500','bg-cyan-500'];

function formatDate(iso: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric', hour:'2-digit', minute:'2-digit' });
}
function dueDateColor(iso: string): string {
  if (!iso) return 'text-slate-500';
  const diff = (new Date(iso).getTime() - Date.now()) / 86400000;
  if (diff < 0) return 'text-red-400';
  if (diff <= 3) return 'text-amber-400';
  return 'text-emerald-400';
}
function statusInfo(a: ApiAssignment) {
  const s = a.submission;
  if (s?.status === 'graded')  return { label: 'Graded',       cls: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' };
  if (s?.isLate)               return { label: 'Late',         cls: 'bg-amber-500/20 text-amber-400 border-amber-500/40' };
  if (s?.submitted)            return { label: 'Submitted',    cls: 'bg-blue-500/20 text-blue-400 border-blue-500/40' };
  if (a.dueDate && new Date(a.dueDate) < new Date())
                               return { label: 'Past Due',     cls: 'bg-orange-500/20 text-orange-400 border-orange-500/40' };
  return                              { label: 'Not Submitted', cls: 'bg-slate-600/20 text-slate-500 border-slate-600/40' };
}

// ── Instructor submission tracker ─────────────────────────────────────────────
interface InstructorAssignment {
  id: string; courseId: string; categoryId: string; categoryName: string;
  title: string; description: string; dueDate: string; maxPoints: number;
  published: boolean; quizId: string | null; labUrl: string | null; createdAt: string;
}

function InstructorAssignmentRow({
  a, courseId, catColor,
}: { a: InstructorAssignment; courseId: string; catColor: string }) {
  const [expanded, setExpanded]   = useState(false);
  const [subs, setSubs]           = useState<StudentSubmission[]>([]);
  const [loading, setLoading]     = useState(false);

  async function load() {
    if (subs.length > 0) { setExpanded(!expanded); return; }
    setExpanded(true);
    setLoading(true);
    try {
      const r = await fetch(`/api/instructor/assignment-submissions?assignmentId=${a.id}&courseId=${courseId}`);
      if (r.ok) { const d = await r.json(); setSubs(d.submissions ?? []); }
    } finally { setLoading(false); }
  }

  function toggleExpand() {
    if (!expanded && subs.length === 0) { load(); }
    else { setExpanded(!expanded); }
  }

  const submittedCount = subs.filter(s => s.submitted).length;

  return (
    <div className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden">
      {/* Assignment header row */}
      <div className="px-5 py-4 flex flex-wrap items-center gap-3">
        <span className={`shrink-0 w-2.5 h-2.5 rounded-full ${catColor}`} />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-0.5">
            <p className="text-slate-100 font-semibold text-sm truncate">{a.title}</p>
            {a.quizId && (
              <span className="text-xs px-1.5 py-0.5 bg-violet-500/20 text-violet-400 border border-violet-500/30 rounded-full flex items-center gap-1">
                <FileQuestion className="w-2.5 h-2.5" /> Quiz
              </span>
            )}
            <span className={`text-xs px-2 py-0.5 rounded-full border ${a.published ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' : 'bg-slate-600/20 text-slate-500 border-slate-700'}`}>
              {a.published ? 'Published' : 'Draft'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            {a.dueDate && <span className={`flex items-center gap-1 ${dueDateColor(a.dueDate)}`}><Clock className="w-3 h-3" />Due {formatDate(a.dueDate)}</span>}
            <span>{a.maxPoints} pts</span>
            {subs.length > 0 && (
              <span className="text-slate-400">
                <span className="text-emerald-400 font-semibold">{submittedCount}</span>/{subs.length} submitted
              </span>
            )}
          </div>
        </div>
        <button onClick={toggleExpand}
          className="shrink-0 flex items-center gap-2 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg text-xs font-medium transition-colors">
          <Users className="w-3.5 h-3.5" />
          {expanded ? 'Hide' : 'View Submissions'}
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Submissions panel */}
      {expanded && (
        <div className="border-t border-slate-700/60">
          {loading ? (
            <div className="py-6 text-center"><RefreshCw className="w-4 h-4 animate-spin text-blue-400 mx-auto" /></div>
          ) : subs.length === 0 ? (
            <div className="py-6 text-center text-slate-600 text-sm italic">No students enrolled in this course yet</div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="bg-slate-900/30 border-b border-slate-700/40">
                    {['Student','Status','Submitted','Notes','File'].map(h => (
                      <th key={h} className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-4 py-2.5">{h}</th>
                    ))}
                  </tr></thead>
                  <tbody className="divide-y divide-slate-700/20">
                    {subs.map(s => (
                      <tr key={s.email} className="hover:bg-slate-700/10">
                        <td className="px-4 py-3 min-w-44">
                          <p className="text-slate-100 font-medium text-sm">{s.firstName} {s.lastName}</p>
                          <p className="text-slate-500 text-xs font-mono">{s.email}</p>
                        </td>
                        <td className="px-4 py-3">
                          {s.submitted ? (
                            <span className={`text-xs px-2 py-0.5 rounded-full border ${s.isLate ? 'bg-amber-500/20 text-amber-400 border-amber-500/40' : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'}`}>
                              {s.isLate ? 'Late' : 'Submitted'}
                            </span>
                          ) : (
                            <span className="text-slate-600 text-xs">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-400">
                          {s.submittedAt ? formatDate(s.submittedAt) : <span className="text-slate-700">—</span>}
                        </td>
                        <td className="px-4 py-3 max-w-56">
                          {s.textContent
                            ? <p className="text-slate-400 text-xs italic line-clamp-2">"{s.textContent.substring(0, 120)}{s.textContent.length > 120 ? '…' : ''}"</p>
                            : <span className="text-slate-700 text-xs">—</span>}
                        </td>
                        <td className="px-4 py-3">
                          {s.fileUrl
                            ? <a href={s.fileUrl} target="_blank" rel="noopener noreferrer" className="text-blue-400 text-xs flex items-center gap-1 hover:underline"><FileText className="w-3 h-3" />{s.fileName ?? 'File'}</a>
                            : <span className="text-slate-700 text-xs">—</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile cards */}
              <div className="md:hidden divide-y divide-slate-700/20">
                {subs.map(s => (
                  <div key={s.email} className="px-4 py-3 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-slate-100 text-sm font-medium">{s.firstName} {s.lastName}</p>
                        <p className="text-slate-500 text-xs font-mono">{s.email}</p>
                      </div>
                      {s.submitted
                        ? <span className={`text-xs px-2 py-0.5 rounded-full border ${s.isLate ? 'bg-amber-500/20 text-amber-400 border-amber-500/40' : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'}`}>{s.isLate ? 'Late' : 'Submitted'}</span>
                        : <span className="text-slate-600 text-xs italic">Not submitted</span>}
                    </div>
                    {s.submittedAt && <p className="text-xs text-slate-500 flex items-center gap-1"><Clock className="w-3 h-3" />{formatDate(s.submittedAt)}</p>}
                    {s.textContent && <p className="text-slate-400 text-xs italic bg-slate-900/40 rounded p-2 line-clamp-2">"{s.textContent.substring(0, 100)}…"</p>}
                    {s.fileUrl && <a href={s.fileUrl} target="_blank" rel="noopener noreferrer" className="text-blue-400 text-xs flex items-center gap-1 hover:underline"><FileText className="w-3 h-3" />{s.fileName}</a>}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}


const INSTR_COURSES = [
  { id: 'sec-cy1-f26', name: 'CYBR 4310 — Penetration Testing' },
  { id: 'sec-ns1-f26', name: 'ITSY 2301 — Firewalls and Network Security' },
  { id: 'sec-os1-f26', name: 'ITSY 1371 — OSINT and Introductory Security Analysis' },
];

interface InstructorCourseBlock {
  courseId: string; courseName: string;
  rubric: { id: string; name: string; weight: number }[];
  assignments: InstructorAssignment[];
}

function InstructorAssignmentsView() {
  const { instructorView } = useAuthStore();
  const [blocks, setBlocks] = useState<InstructorCourseBlock[]>([]);
  const [loading, setLoading] = useState(true);

  const courseIds = instructorView === 'all'
    ? ['sec-cy1-f26', 'sec-ns1-f26', 'sec-os1-f26']
    : [instructorView];

  async function load(ids: string[]) {
    setLoading(true);
    try {
      const results = await Promise.all(ids.map(async (cId) => {
        const [rRes, aRes] = await Promise.all([
          fetch(`/api/instructor/rubric?courseId=${cId}`),
          fetch(`/api/instructor/assignments?courseId=${cId}`),
        ]);
        const rubric = rRes.ok ? ((await rRes.json()).categories ?? []) : [];
        const assignments = aRes.ok ? ((await aRes.json()).assignments ?? []) : [];
        return { courseId: cId, courseName: INSTR_COURSES.find(c => c.id === cId)?.name ?? cId, rubric, assignments };
      }));
      setBlocks(results);
    } finally { setLoading(false); }
  }

  useEffect(() => { load(courseIds); }, [instructorView]);

  const subtitle = instructorView === 'all'
    ? 'All Courses — submission tracker'
    : `${INSTR_COURSES.find(c => c.id === instructorView)?.name ?? ''} — submission tracker`;

  const totalAssignments = blocks.reduce((s, b) => s + b.assignments.length, 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <ClipboardList className="w-6 h-6 text-amber-400" />
          <div>
            <h1 className="text-2xl font-bold text-slate-100">Assignments</h1>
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
          <span className="text-slate-400">Loading…</span>
        </div>
      ) : totalAssignments === 0 ? (
        <div className="bg-slate-800 border border-slate-700 rounded-2xl p-12 text-center space-y-3">
          <ClipboardList className="w-10 h-10 text-slate-600 mx-auto" />
          <p className="text-slate-400 font-medium">No assignments yet for {subtitle.split(' —')[0]}</p>
          <a href="/admin" className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition-colors">
            Create assignments in Admin →
          </a>
        </div>
      ) : (
        <div className="space-y-8">
          {blocks.map(block => (
            <div key={block.courseId}>
              {/* Course divider — only shown in 'All Courses' view */}
              {instructorView === 'all' && (
                <div className="flex items-center gap-3 mb-4">
                  <div className="h-px flex-1 bg-slate-700" />
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-widest px-2">{block.courseName}</span>
                  <div className="h-px flex-1 bg-slate-700" />
                </div>
              )}
              {block.assignments.length === 0 ? (
                <p className="text-slate-600 text-sm italic pl-2">No assignments yet for this course</p>
              ) : (
                <div className="space-y-6">
                  {block.rubric.map((cat, i) => {
                    const color = CAT_COLORS[i % CAT_COLORS.length];
                    const items = block.assignments.filter(a => a.categoryId === cat.id);
                    if (items.length === 0) return null;
                    return (
                      <div key={cat.id}>
                        <div className="flex items-center gap-2.5 mb-3">
                          <span className={`w-3 h-3 rounded-full ${color}`} />
                          <h2 className="font-bold text-slate-200 text-base">{cat.name}</h2>
                          <span className="text-slate-500 text-xs">({cat.weight}%)</span>
                          <span className="text-xs px-2 py-0.5 bg-slate-800 border border-slate-700 text-slate-500 rounded-full">
                            {items.length} assignment{items.length !== 1 ? 's' : ''}
                          </span>
                          <div className="flex-1 h-px bg-slate-700/50" />
                        </div>
                        <div className="space-y-3 pl-5 border-l-2 border-slate-700">
                          {items.map(a => (
                            <InstructorAssignmentRow key={a.id} a={a} courseId={block.courseId} catColor={color} />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Student assignment card ───────────────────────────────────────────────────
function AssignmentCard({ a, catColor, onSubmitted }: { a: ApiAssignment; catColor: string; onSubmitted: (id: string) => void }) {
  const navigate = useNavigate();
  const [expanded, setExpanded]       = useState(false);
  const [textVal, setTextVal]         = useState('');
  const [file, setFile]               = useState<File | null>(null);
  const [submitting, setSubmitting]   = useState(false);
  const [submitError, setSubmitError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const { label, cls } = statusInfo(a);
  const sub = a.submission;
  const alreadyGraded    = sub?.status === 'graded';
  const alreadySubmitted = sub?.submitted;
  const isQuiz = !!a.quizId;
  const isLab  = !!a.labUrl;
  const isPastDue = !!(a.dueDate && new Date(a.dueDate) < new Date());

  async function doSubmit() {
    if (!textVal.trim() && !file) { setSubmitError('Please enter text or select a file.'); return; }
    setSubmitting(true); setSubmitError('');
    let fileBase64: string | null = null, fileName: string | null = null, mimeType: string | null = null;
    if (file) {
      fileName = file.name; mimeType = file.type;
      fileBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = e => resolve((e.target?.result as string).split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    }
    try {
      const res = await fetch('/api/student/submit-assignment', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignmentId: a.id, courseId: a.courseId,
          textContent: textVal.trim() || null, fileBase64, fileName, mimeType }),
      });
      if (res.ok) { onSubmitted(a.id); }
      else { const d = await res.json().catch(() => ({})); setSubmitError(d.error ?? 'Submission failed'); }
    } catch (e: any) { setSubmitError(String(e)); }
    finally { setSubmitting(false); }
  }

  return (
    <div className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden">
      <div className="p-4">
        <div className="flex items-start gap-3">
          <span className={`shrink-0 w-2.5 h-2.5 rounded-full mt-2 ${catColor}`} />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className={`text-xs font-medium px-2 py-0.5 rounded-full border ${cls}`}>{label}</span>
              {isQuiz && (
                <span className="text-xs px-1.5 py-0.5 bg-violet-500/20 text-violet-400 border border-violet-500/30 rounded-full flex items-center gap-1">
                  <FileQuestion className="w-2.5 h-2.5" /> Quiz
                </span>
              )}
              {a.dueDate && (
                <span className={`text-xs font-semibold flex items-center gap-1 ${dueDateColor(a.dueDate)}`}>
                  <Clock className="w-3 h-3" />
                  {new Date(a.dueDate) < new Date()
                    ? `Due ${formatDate(a.dueDate)}`
                    : (() => {
                        const due = new Date(a.dueDate), now = new Date();
                        const d = Math.round((new Date(due.getFullYear(), due.getMonth(), due.getDate()).getTime()
                          - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000);
                        return d === 0 ? 'Due today' : d === 1 ? 'Due tomorrow' : `Due in ${d} days`;
                      })()}
                </span>
              )}
              {sub?.isLate && <span className="text-xs text-amber-400 flex items-center gap-0.5"><Clock className="w-3 h-3" /> Late</span>}
            </div>
            <h3 className="text-slate-100 font-semibold text-sm leading-snug">{a.title}</h3>
            <div className="flex items-center gap-3 mt-1">
              <span className="text-xs text-slate-500">{a.maxPoints} pts</span>
              {alreadyGraded && sub?.points != null && (
                <span className="text-xs font-bold text-emerald-400">{sub.points}/{sub.maxPoints} pts earned</span>
              )}
            </div>
          </div>
          <button onClick={() => setExpanded(!expanded)}
            className="shrink-0 p-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-400 transition-colors">
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-slate-700/60 px-4 pb-4 pt-4 space-y-4">
          {a.description && (
            <div className="bg-slate-900/40 border border-slate-700/40 rounded-xl p-4">
              <p className="text-slate-300 text-sm leading-relaxed whitespace-pre-wrap">{a.description}</p>
            </div>
          )}

          {/* Instructions file attachment */}
          {a.instructionsFileUrl && (
            <a
              href={a.instructionsFileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2.5 px-4 py-2.5 bg-slate-900/60 border border-slate-700/60 hover:border-blue-500/50 rounded-xl transition-colors group w-fit"
            >
              <FileText className="w-4 h-4 text-blue-400 shrink-0" />
              <span className="text-blue-400 text-sm group-hover:underline">{a.instructionsFileName ?? 'Instructions'}</span>
              <Download className="w-3.5 h-3.5 text-slate-500 group-hover:text-blue-400 transition-colors ml-1" />
            </a>
          )}

          {/* ── Quiz-linked assignment ── */}
          {isQuiz && (
            <div className="bg-violet-900/20 border border-violet-800/30 rounded-xl p-5 space-y-3 text-center">
              <FileQuestion className="w-8 h-8 text-violet-400 mx-auto" />
              <div>
                <p className="text-violet-300 font-semibold text-sm">This assignment is a Quiz</p>
                <p className="text-slate-400 text-xs mt-1">Complete the linked quiz to fulfill this assignment requirement.</p>
              </div>
              {alreadyGraded ? (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-lg text-sm font-medium">
                  <Check className="w-4 h-4" /> Completed — {sub!.points}/{sub!.maxPoints} pts
                </div>
              ) : alreadySubmitted ? (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-blue-500/20 text-blue-400 border border-blue-500/30 rounded-lg text-sm font-medium">
                  <Check className="w-4 h-4" /> Quiz Submitted — awaiting grade
                </div>
              ) : (
                <button
                  onClick={() => navigate(`/quizzes?quizId=${a.quizId}`)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-violet-600 hover:bg-violet-500 text-white rounded-xl text-sm font-semibold transition-colors">
                  <FileQuestion className="w-4 h-4" /> Launch Quiz →
                </button>
              )}
            </div>
          )}

          {/* ── External lab assignment ── */}
          {isLab && (
            <div className="bg-emerald-900/20 border border-emerald-800/30 rounded-xl p-5 space-y-3 text-center">
              <div className="w-10 h-10 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center mx-auto">
                <AlertCircle className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <p className="text-emerald-300 font-semibold text-sm">External Lab</p>
                <p className="text-slate-400 text-xs mt-1">This assignment requires completing a lab on an external platform. Click below to launch.</p>
              </div>
              <a href={a.labUrl!} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-sm font-semibold transition-colors">
                Launch Lab →
              </a>
              <p className="text-xs text-slate-500">After completing the lab, submit your notes or screenshot below.</p>
            </div>
          )}

          {/* ── Regular submission form ── */}
          {!isQuiz && alreadyGraded && (
            <div className="bg-emerald-900/20 border border-emerald-800/30 rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400" />
                <span className="text-emerald-400 font-semibold text-sm">Graded: {sub!.points}/{sub!.maxPoints} points</span>
              </div>
              {sub?.feedback && (
                <div>
                  <p className="text-xs text-slate-500 mb-1">Instructor feedback:</p>
                  <p className="text-slate-300 text-sm italic">"{sub.feedback}"</p>
                </div>
              )}
            </div>
          )}

          {!isQuiz && alreadySubmitted && !alreadyGraded && (
            <div className="bg-blue-900/10 border border-blue-800/20 rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-blue-400" />
                <span className="text-blue-400 text-sm font-medium">
                  {sub?.submittedViaCanvas
                    ? 'Submitted via Canvas — awaiting review'
                    : `Submitted${sub?.isLate ? ' (Late)' : ''} — awaiting review`}
                </span>
                {sub?.submittedAt && !sub?.submittedViaCanvas && <span className="text-slate-500 text-xs">{formatDate(sub.submittedAt)}</span>}
              </div>
              {sub?.textContent && <p className="text-slate-400 text-xs italic bg-slate-900/40 rounded p-2 line-clamp-3">"{sub.textContent}"</p>}
              {sub?.fileUrl && (
                <a href={sub.fileUrl} target="_blank" rel="noopener noreferrer" className="text-blue-400 text-xs flex items-center gap-1 hover:underline">
                  <FileText className="w-3 h-3" />{sub.fileName ?? 'View file'}
                </a>
              )}
            </div>
          )}

          {!isQuiz && !alreadyGraded && !alreadySubmitted && (
            <div className="space-y-3">
              <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider">Your Submission</p>
              {isPastDue && (
                <div className="flex items-start gap-2 bg-red-900/20 border border-red-800/40 rounded-xl px-3 py-2.5">
                  <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                  <p className="text-red-400 text-xs font-medium">Submission closed — this assignment is past its due date.</p>
                </div>
              )}
              {a.allowTextSubmission && (
                <textarea value={textVal} onChange={e => setTextVal(e.target.value)}
                  rows={4} placeholder="Write your answer or response here..."
                  disabled={isPastDue}
                  className={`w-full bg-slate-900 border border-slate-600 text-slate-200 rounded-xl px-3 py-2.5 text-sm placeholder-slate-600 resize-y ${isPastDue ? 'opacity-40 cursor-not-allowed' : ''}`} />
              )}
              {a.allowFileSubmission && (
                <div>
                  <input type="file" ref={fileRef} className="hidden" disabled={isPastDue} onChange={e => setFile(e.target.files?.[0] ?? null)} />
                  <button onClick={() => !isPastDue && fileRef.current?.click()} disabled={isPastDue}
                    className={`flex items-center gap-2 px-3 py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg text-sm transition-colors ${isPastDue ? 'opacity-40 cursor-not-allowed' : ''}`}>
                    <Upload className="w-4 h-4" />{file ? file.name : 'Upload File'}
                  </button>
                  {file && <p className="text-xs text-slate-500 mt-1">{(file.size / 1024).toFixed(0)} KB</p>}
                </div>
              )}
              {submitError && (
                <div className="flex items-center gap-2 text-red-400 text-xs">
                  <AlertCircle className="w-3.5 h-3.5" /> {submitError}
                </div>
              )}
              <button onClick={doSubmit} disabled={submitting || isPastDue}
                className={`flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed`}>
                {submitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                {submitting ? 'Submitting…' : 'Submit Assignment'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Student assignments view ──────────────────────────────────────────────────
function StudentAssignmentsView() {
  const { activeSection } = useAuthStore();
  const [courses, setCourses] = useState<CourseData[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch('/api/student/assignments');
      if (res.ok) {
        const data = await res.json() as { courses: CourseData[] };
        setCourses(data.courses ?? []);
      }
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [activeSection?.sectionId]);

  function handleSubmitted(courseId: string, assignmentId: string) {
    setCourses(prev => prev.map(c => c.courseId !== courseId ? c : {
      ...c,
      assignments: c.assignments.map(a => a.id !== assignmentId ? a : {
        ...a,
        submission: { submitted: true, isLate: false, textContent: null, fileUrl: null,
          fileName: null, submittedAt: new Date().toISOString(), points: null,
          maxPoints: a.maxPoints, feedback: '', status: 'submitted' },
      }),
    }));
  }

  const filteredCourses = activeSection
    ? courses.filter(c => c.courseId === activeSection.sectionId)
    : courses;

  const allAssignments = filteredCourses.flatMap(c => c.assignments);
  const grouped = (() => {
    const catMap: Map<string, { name: string; color: string; courseId: string; items: ApiAssignment[] }> = new Map();
    allAssignments.forEach(a => {
      if (!catMap.has(a.categoryId)) {
        const idx = catMap.size;
        catMap.set(a.categoryId, { name: a.categoryName, color: CAT_COLORS[idx % CAT_COLORS.length], courseId: a.courseId, items: [] });
      }
      catMap.get(a.categoryId)!.items.push(a);
    });
    return Array.from(catMap.entries()).map(([id, v]) => ({ id, ...v }));
  })();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <ClipboardList className="w-6 h-6 text-amber-400" />
          <div>
            <h1 className="text-2xl font-bold text-slate-100">Assignments</h1>
            <p className="text-slate-400 text-sm">
              {activeSection ? activeSection.title : 'All courses'} — deliverables by category
            </p>
          </div>
        </div>
        <button onClick={load} className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <RefreshCw className="w-6 h-6 animate-spin text-blue-400 mr-2" />
          <span className="text-slate-400">Loading assignments…</span>
        </div>
      ) : grouped.length === 0 ? (
        <div className="bg-slate-800 border border-slate-700 rounded-2xl p-12 text-center">
          <ClipboardList className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <p className="text-slate-400 font-medium">No assignments yet</p>
          <p className="text-slate-600 text-sm mt-1">Check back when your instructor publishes assignments.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {grouped.map(group => (
            <div key={group.id}>
              <div className="flex items-center gap-2.5 mb-3">
                <span className={`w-3 h-3 rounded-full ${group.color}`} />
                <h2 className="font-bold text-slate-200 text-base">{group.name}</h2>
                <span className="text-xs px-2 py-0.5 bg-slate-800 border border-slate-700 text-slate-500 rounded-full">
                  {group.items.length} assignment{group.items.length !== 1 ? 's' : ''}
                </span>
                <div className="flex-1 h-px bg-slate-700/50" />
              </div>
              <div className="space-y-3 pl-5 border-l-2 border-slate-700">
                {group.items.map(a => (
                  <AssignmentCard key={a.id} a={a} catColor={group.color}
                    onSubmitted={(id) => handleSubmitted(a.courseId, id)} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Page entry point ──────────────────────────────────────────────────────────
export default function AssignmentsPage() {
  const { user } = useAuthStore();
  if (user?.role === 'instructor') return <InstructorAssignmentsView />;
  return <StudentAssignmentsView />;
}
