import { useEffect, useState, useRef } from 'react';
import { ClipboardList, ChevronDown, ChevronUp, RefreshCw, Upload, FileText, Check, Clock, AlertCircle, Send, ShieldCheck } from 'lucide-react';
import { useAuthStore } from '../store';

interface Submission {
  submitted: boolean; isLate: boolean;
  textContent: string | null; fileUrl: string | null; fileName: string | null;
  submittedAt: string | null; points: number | null; maxPoints: number;
  feedback: string; status: string;
}
interface ApiAssignment {
  id: string; courseId: string; categoryId: string; categoryName: string;
  title: string; description: string; dueDate: string; maxPoints: number;
  allowTextSubmission: boolean; allowFileSubmission: boolean;
  submission: Submission | null;
}
interface CourseData { courseId: string; assignments: ApiAssignment[]; }

const CAT_COLORS = ['bg-sky-500','bg-violet-500','bg-emerald-500','bg-amber-500','bg-rose-500','bg-cyan-500'];

function statusInfo(a: ApiAssignment) {
  const s = a.submission;
  if (s?.status === 'graded')  return { label: 'Graded',        cls: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' };
  if (s?.isLate)               return { label: 'Late',          cls: 'bg-amber-500/20 text-amber-400 border-amber-500/40' };
  if (s?.submitted)            return { label: 'Submitted',     cls: 'bg-blue-500/20 text-blue-400 border-blue-500/40' };
  if (a.dueDate && new Date(a.dueDate) < new Date())
                               return { label: 'Past Due',      cls: 'bg-orange-500/20 text-orange-400 border-orange-500/40' };
  return                              { label: 'Not Submitted', cls: 'bg-slate-600/20 text-slate-500 border-slate-600/40' };
}

function dueDateColor(iso: string): string {
  if (!iso) return 'text-slate-500';
  const diff = (new Date(iso).getTime() - Date.now()) / 86400000;
  if (diff < 0)  return 'text-red-400';
  if (diff <= 3) return 'text-amber-400';
  return 'text-emerald-400';
}

function formatDate(iso: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric', hour:'2-digit', minute:'2-digit' });
}

function AssignmentCard({ a, catColor, onSubmitted }: { a: ApiAssignment; catColor: string; onSubmitted: (id: string) => void }) {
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
              {a.dueDate && (
                <span className={`text-xs font-semibold flex items-center gap-1 ${dueDateColor(a.dueDate)}`}>
                  <Clock className="w-3 h-3" />
                  {new Date(a.dueDate) < new Date()
                    ? `Due ${formatDate(a.dueDate)}`
                    : (() => {
                        const d = Math.ceil((new Date(a.dueDate).getTime() - Date.now()) / 86400000);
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

          {alreadyGraded && (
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

          {alreadySubmitted && !alreadyGraded && (
            <div className="bg-blue-900/10 border border-blue-800/20 rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-blue-400" />
                <span className="text-blue-400 text-sm font-medium">
                  Submitted{sub?.isLate ? ' (Late)' : ''} — awaiting review
                </span>
                {sub?.submittedAt && <span className="text-slate-500 text-xs">{formatDate(sub.submittedAt)}</span>}
              </div>
              {sub?.textContent && (
                <p className="text-slate-400 text-xs italic bg-slate-900/40 rounded p-2 line-clamp-3">"{sub.textContent}"</p>
              )}
              {sub?.fileUrl && (
                <a href={sub.fileUrl} target="_blank" rel="noopener noreferrer"
                  className="text-blue-400 text-xs flex items-center gap-1 hover:underline">
                  <FileText className="w-3 h-3" />{sub.fileName ?? 'View file'}
                </a>
              )}
            </div>
          )}

          {!alreadyGraded && !alreadySubmitted && (
            <div className="space-y-3">
              <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider">Your Submission</p>
              {a.allowTextSubmission && (
                <textarea value={textVal} onChange={e => setTextVal(e.target.value)}
                  rows={4} placeholder="Write your answer or response here..."
                  className="w-full bg-slate-900 border border-slate-600 text-slate-200 rounded-xl px-3 py-2.5 text-sm placeholder-slate-600 resize-y" />
              )}
              {a.allowFileSubmission && (
                <div>
                  <input type="file" ref={fileRef} className="hidden" onChange={e => setFile(e.target.files?.[0] ?? null)} />
                  <button onClick={() => fileRef.current?.click()}
                    className="flex items-center gap-2 px-3 py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg text-sm transition-colors">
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
              <button onClick={doSubmit} disabled={submitting}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition-colors disabled:opacity-60">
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

// ── Instructor redirect ───────────────────────────────────────────────────────
function InstructorAssignmentsRedirect() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <ClipboardList className="w-6 h-6 text-amber-400" />
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Assignments</h1>
          <p className="text-slate-400 text-sm">Create and manage course assignments</p>
        </div>
      </div>
      <div className="bg-slate-800 border border-blue-700/40 rounded-2xl p-8 text-center space-y-4">
        <ShieldCheck className="w-10 h-10 text-blue-400 mx-auto" />
        <div>
          <p className="text-slate-100 font-semibold text-lg">Instructor Assignment Manager</p>
          <p className="text-slate-400 text-sm mt-1">
            Create assignments, set due dates, grade student submissions, and manage all course deliverables from the Admin panel.
          </p>
        </div>
        <a href="/admin"
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-sm font-medium transition-colors">
          <ShieldCheck className="w-4 h-4" /> Go to Admin → Assignments Tab
        </a>
      </div>
    </div>
  );
}

// ── Student assignments view ──────────────────────────────────────────────────
export default function AssignmentsPage() {
  const { user } = useAuthStore();
  if (user?.role === 'instructor') return <InstructorAssignmentsRedirect />;
  return <StudentAssignmentsView />;
}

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

  // Filter by active section if one is selected
  const filteredCourses = activeSection
    ? courses.filter(c => c.courseId === activeSection.sectionId)
    : courses;

  // Flatten and group all visible assignments by category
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
