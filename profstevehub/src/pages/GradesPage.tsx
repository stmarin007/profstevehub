import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GraduationCap, RefreshCw, TrendingUp, BarChart3, Users, BookOpen, ExternalLink, CheckCircle2, Clock3 } from 'lucide-react';
import { useAuthStore } from '../store';
import { ALL_SECTIONS } from '../mock-data';

// ── Fallback rubric colors for RubricCard ─────────────────────────────────────
const RUBRIC_COLORS = ['bg-sky-500','bg-violet-500','bg-emerald-500','bg-amber-500','bg-rose-500','bg-cyan-500'];

const DEFAULT_RUBRICS: Record<string, { name: string; categories: { id: string; name: string; weight: number }[] }> = {
  'sec-cy1-f26': {
    name: 'CYBR 4310 — Penetration Testing',
    categories: [
      { id: 'cat-cy-1', name: 'Quizzes',                   weight: 14 },
      { id: 'cat-cy-2', name: 'Labs',                      weight: 26 },
      { id: 'cat-cy-3', name: 'Scenario Assignments',      weight: 10 },
      { id: 'cat-cy-4', name: 'Discussions',               weight: 10 },
      { id: 'cat-cy-5', name: 'Final Project / Final Exam',weight: 40 },
    ],
  },
  'sec-ns1-f26': {
    name: 'ITSY 2301 — Firewalls and Network Security',
    categories: [
      { id: 'cat-ns-1', name: 'Discussion Questions',       weight: 10 },
      { id: 'cat-ns-2', name: 'Labs',                       weight: 15 },
      { id: 'cat-ns-3', name: 'Quiz',                       weight: 25 },
      { id: 'cat-ns-4', name: 'Assignments — Mid Term',    weight: 14 },
      { id: 'cat-ns-5', name: 'Final Exam — Final Project', weight: 36 },
    ],
  },
  'sec-os1-f26': {
    name: 'ITSY 1371 — OSINT and Introductory Security Analysis',
    categories: [
      { id: 'cat-os-1', name: 'Attendance',                         weight: 10 },
      { id: 'cat-os-2', name: 'In-Class Assignments/Participation', weight: 20 },
      { id: 'cat-os-3', name: 'In-Class Quizzes',                   weight: 10 },
      { id: 'cat-os-4', name: 'Applied Analysis Assignments',       weight: 16 },
      { id: 'cat-os-5', name: 'Discussions',                        weight: 10 },
      { id: 'cat-os-6', name: 'Final Project',                      weight: 34 },
    ],
  },
  'sec-test-f26': {
    name: 'TEST 101 — Sandbox / Testing',
    categories: [
      { id: 'cat-t-1', name: 'Assignments', weight: 50 },
      { id: 'cat-t-2', name: 'Quizzes',     weight: 50 },
    ],
  },
};

const COURSES = ALL_SECTIONS.map(s => ({ id: s.sectionId, label: s.courseCode }));

// ── Helpers ───────────────────────────────────────────────────────────────────
function letterGrade(pct: number) {
  if (pct >= 90) return { letter: 'A', color: 'text-emerald-400', bg: 'from-emerald-900/40', ring: '#10b981', badge: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' };
  if (pct >= 80) return { letter: 'B', color: 'text-blue-400',    bg: 'from-blue-900/40',    ring: '#3b82f6', badge: 'bg-blue-500/20 text-blue-400 border-blue-500/40' };
  if (pct >= 70) return { letter: 'C', color: 'text-amber-400',   bg: 'from-amber-900/40',   ring: '#f59e0b', badge: 'bg-amber-500/20 text-amber-400 border-amber-500/40' };
  if (pct >= 60) return { letter: 'D', color: 'text-orange-400',  bg: 'from-orange-900/40',  ring: '#f97316', badge: 'bg-orange-500/20 text-orange-400 border-orange-500/40' };
  return         { letter: 'F', color: 'text-red-400',    bg: 'from-red-900/40',     ring: '#ef4444', badge: 'bg-red-500/20 text-red-400 border-red-500/40' };
}

function computeWeightedPct(grades: Record<string, { points: number; maxPoints: number }>, rubric: { id: string; weight: number }[]): number {
  // Return 0 when nothing has been graded yet (gauge stays neutral)
  const hasAny = rubric.some(cat => (grades[cat.id]?.maxPoints ?? 0) > 0);
  if (!hasAny) return 0;
  // Always divide by FULL rubric weight so ungraded categories contribute 0
  // e.g. perfect Labs (26%) alone → 26/100 = 26%, not 100%
  const totalRubricWeight = rubric.reduce((s, c) => s + c.weight, 0) || 100;
  let score = 0;
  for (const cat of rubric) {
    const g = grades[cat.id];
    if (g && g.maxPoints > 0) {
      score += (g.points / g.maxPoints) * cat.weight;
    }
    // Ungraded categories contribute 0
  }
  return Math.round((score / totalRubricWeight) * 100 * 10) / 10;
}

function barColor(pct: number) {
  if (pct >= 90) return 'bg-emerald-500';
  if (pct >= 75) return 'bg-blue-500';
  if (pct >= 60) return 'bg-amber-500';
  return 'bg-red-500';
}

// ── GaugeCircle ───────────────────────────────────────────────────────────────
function GaugeCircle({ pct, ring, letter, letterColor }: { pct: number; ring: string; letter: string; letterColor: string }) {
  const r = 52, circ = 2 * Math.PI * r;
  const dash = (pct / 100) * circ;
  return (
    <div className="relative w-36 h-36 shrink-0">
      <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
        <circle cx="60" cy="60" r={r} fill="none" stroke="#1e293b" strokeWidth="10" />
        <circle cx="60" cy="60" r={r} fill="none" stroke={ring} strokeWidth="10"
          strokeDasharray={`${dash} ${circ}`} strokeLinecap="round"
          style={{ transition: 'stroke-dasharray 1s ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`text-3xl font-black ${letterColor}`}>{letter}</span>
        <span className="text-xs text-slate-500 font-semibold mt-0.5">{pct}%</span>
      </div>
    </div>
  );
}

// ── RubricCard (always-visible rubric weights) ────────────────────────────────
function RubricCard({ courseId, courseName }: { courseId: string; courseName: string }) {
  const rubric = DEFAULT_RUBRICS[courseId];
  const cats = rubric?.categories ?? [];
  return (
    <div className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden">
      <div className="flex items-center gap-2 px-5 py-4 border-b border-slate-700">
        <BarChart3 className="w-4 h-4 text-blue-400" />
        <div>
          <h3 className="font-semibold text-slate-100 text-sm">Course Rubric</h3>
          <p className="text-slate-500 text-xs mt-0.5">{courseName}</p>
        </div>
      </div>
      <div className="divide-y divide-slate-700/50">
        {cats.map((cat, i) => (
          <div key={cat.id} className="px-5 py-3 flex items-center gap-4">
            <div className="shrink-0 w-12 text-center">
              <span className="text-xl font-black text-slate-100">{cat.weight}</span>
              <span className="text-slate-500 text-xs font-semibold">%</span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-slate-200 text-sm font-medium truncate">{cat.name}</p>
              <div className="mt-1.5 h-1.5 bg-slate-700 rounded-full overflow-hidden">
                <div className={`h-full ${RUBRIC_COLORS[i % RUBRIC_COLORS.length]} rounded-full`}
                  style={{ width: `${cat.weight}%` }} />
              </div>
            </div>
            <span className="text-slate-600 text-xs shrink-0">of final grade</span>
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-600 px-5 py-3 border-t border-slate-700/50">Final grade = weighted average of all categories above.</p>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// INSTRUCTOR GRADEBOOK VIEW
// ═══════════════════════════════════════════════════════════════════════════════
interface StudentRow {
  email: string;
  firstName: string;
  lastName: string;
  grades: Record<string, { points: number; maxPoints: number }>;
}
interface RubricCat { id: string; name: string; weight: number; }

function InstructorGradebook() {
  const [course, setCourse]       = useState(COURSES[0].id);
  const [rubric, setRubric]       = useState<RubricCat[]>([]);
  const [students, setStudents]   = useState<StudentRow[]>([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState('');
  const { instructorView } = useAuthStore();

  // Sync with the top VIEWING: bar — when instructor clicks a specific course there, reflect it here
  useEffect(() => {
    if (instructorView !== 'all') setCourse(instructorView);
  }, [instructorView]);

  async function load(courseId: string) {
    setLoading(true); setError('');
    try {
      const [rRes, gRes] = await Promise.all([
        fetch(`/api/instructor/rubric?courseId=${courseId}`),
        fetch(`/api/instructor/grades?courseId=${courseId}`),
      ]);
      if (rRes.ok) {
        const d = await rRes.json();
        setRubric(d.categories ?? DEFAULT_RUBRICS[courseId]?.categories ?? []);
      }
      if (gRes.ok) {
        const d = await gRes.json();
        setStudents((d.students ?? []).map((s: any) => ({
          email: s.email,
          firstName: s.firstName ?? s.email,
          lastName: s.lastName ?? '',
          grades: Object.fromEntries(
            Object.entries(s.grades ?? {}).map(([k, v]: [string, any]) => [k, { points: v.points ?? 0, maxPoints: v.maxPoints ?? 0 }])
          ),
        })));
      } else {
        const t = await gRes.text().catch(() => '');
        setError(`API ${gRes.status}: ${t}`);
      }
    } catch (e) { setError(`${e}`); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(course); }, [course]);

  const currentCourse = COURSES.find(c => c.id === course);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
            <GraduationCap className="w-6 h-6 text-blue-400" />
            Gradebook
          </h1>
          <p className="text-slate-400 text-sm mt-1">Read-only view of all enrolled students per course</p>
        </div>
        <button onClick={() => load(course)} className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>


      {loading ? (
        <div className="flex items-center justify-center py-20">
          <RefreshCw className="w-6 h-6 animate-spin text-blue-400 mr-2" />
          <span className="text-slate-400">Loading gradebook…</span>
        </div>
      ) : error ? (
        <div className="p-6 text-center space-y-2">
          <p className="text-red-400 text-sm">⚠ {error}</p>
          <button onClick={() => load(course)} className="px-3 py-1.5 text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-lg">Retry</button>
        </div>
      ) : students.length === 0 ? (
        <div className="bg-slate-800 border border-slate-700 rounded-2xl p-12 text-center">
          <Users className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <p className="text-slate-400 font-medium">No students enrolled in {currentCourse?.label?.split('—')[0].trim() ?? course}</p>
          <p className="text-slate-600 text-sm mt-1">Students must activate an enrollment code to appear here.</p>
        </div>
      ) : (
        <>
          {/* Stats strip */}
          <div className="flex gap-3 flex-wrap">
            {[
              { label: 'Students', value: students.length },
              { label: 'Categories', value: rubric.length },
              { label: 'Graded entries', value: students.reduce((s, st) => s + Object.values(st.grades).filter(g => g.maxPoints > 0).length, 0) },
            ].map(stat => (
              <div key={stat.label} className="flex-1 min-w-28 bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-center">
                <p className="text-2xl font-black text-slate-100">{stat.value}</p>
                <p className="text-xs text-slate-500 mt-0.5">{stat.label}</p>
              </div>
            ))}
          </div>

          {/* Desktop table */}
          <div className="hidden md:block bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-max">
                <thead>
                  <tr className="border-b border-slate-700/60 bg-slate-900/60">
                    <th className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-5 py-3 min-w-48">Student</th>
                    {rubric.map((cat, i) => (
                      <th key={cat.id} className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-4 py-3 min-w-36">
                        <span className={`inline-block w-2 h-2 rounded-full mr-1.5 ${RUBRIC_COLORS[i % RUBRIC_COLORS.length]}`} />
                        {cat.name.split(' ').slice(0, 2).join(' ')}
                        <span className="text-slate-600 ml-1 normal-case font-normal">({cat.weight}%)</span>
                      </th>
                    ))}
                    <th className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-4 py-3 min-w-28">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/40">
                  {students.map(s => {
                    const pct = computeWeightedPct(s.grades, rubric);
                    const g = letterGrade(pct);
                    const hasAny = rubric.some(cat => (s.grades[cat.id]?.maxPoints ?? 0) > 0);
                    return (
                      <tr key={s.email} className="hover:bg-slate-700/20 transition-colors">
                        <td className="px-5 py-3">
                          <p className="text-slate-100 font-semibold text-sm">{s.firstName} {s.lastName}</p>
                          <p className="text-slate-500 text-xs font-mono truncate max-w-44">{s.email}</p>
                        </td>
                        {rubric.map((cat, i) => {
                          const grade = s.grades[cat.id];
                          const pts = grade?.points ?? 0;
                          const max = grade?.maxPoints ?? 0;
                          const catPct = max > 0 ? Math.round((pts / max) * 100) : null;
                          return (
                            <td key={cat.id} className="px-4 py-3">
                              {max > 0 ? (
                                <div className="space-y-1.5">
                                  <p className="text-slate-200 text-sm font-mono">{pts}<span className="text-slate-500">/{max}</span></p>
                                  <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden w-20">
                                    <div className={`h-full rounded-full ${RUBRIC_COLORS[i % RUBRIC_COLORS.length]} opacity-80`}
                                      style={{ width: `${catPct}%`, transition: 'width 0.8s ease' }} />
                                  </div>
                                  <p className="text-xs text-slate-500">{catPct}%</p>
                                </div>
                              ) : (
                                <span className="text-xs text-slate-600 italic">—</span>
                              )}
                            </td>
                          );
                        })}
                        <td className="px-4 py-3">
                          {hasAny ? (
                            <div className="flex items-center gap-2">
                              <span className={`text-lg font-black ${g.color}`}>{pct}%</span>
                              <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${g.badge}`}>{g.letter}</span>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-600 italic">No grades</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {students.map(s => {
              const pct = computeWeightedPct(s.grades, rubric);
              const g = letterGrade(pct);
              const hasAny = rubric.some(cat => (s.grades[cat.id]?.maxPoints ?? 0) > 0);
              return (
                <div key={s.email} className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden">
                  <div className="px-4 py-3 flex items-center justify-between border-b border-slate-700/50">
                    <div>
                      <p className="text-slate-100 font-semibold text-sm">{s.firstName} {s.lastName}</p>
                      <p className="text-slate-500 text-xs font-mono">{s.email}</p>
                    </div>
                    {hasAny ? (
                      <span className={`text-sm font-bold px-2.5 py-1 rounded-full border ${g.badge}`}>{pct}% {g.letter}</span>
                    ) : (
                      <span className="text-xs text-slate-600 italic">No grades yet</span>
                    )}
                  </div>
                  <div className="divide-y divide-slate-700/30">
                    {rubric.map((cat, i) => {
                      const grade = s.grades[cat.id];
                      const pts = grade?.points ?? 0;
                      const max = grade?.maxPoints ?? 0;
                      const catPct = max > 0 ? Math.round((pts / max) * 100) : 0;
                      return (
                        <div key={cat.id} className="px-4 py-2.5">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs text-slate-400">{cat.name} <span className="text-slate-600">({cat.weight}%)</span></span>
                            <span className="text-xs font-mono text-slate-300">{max > 0 ? `${pts}/${max} · ${catPct}%` : '—'}</span>
                          </div>
                          {max > 0 && (
                            <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
                              <div className={`h-full rounded-full ${RUBRIC_COLORS[i % RUBRIC_COLORS.length]}`}
                                style={{ width: `${catPct}%` }} />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Rubric reference */}
          <RubricCard courseId={course} courseName={currentCourse?.label ?? course} />
        </>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// STUDENT GRADE VIEW
// ═══════════════════════════════════════════════════════════════════════════════
interface GradeItem {
  assignmentId: string;
  title: string;
  points: number | null;
  maxPoints: number;
  status: string;
}
interface CourseGrades {
  courseId: string;
  courseName: string;
  categories: { id: string; name: string; weight: number; earnedPoints: number; maxPoints: number; feedback?: string }[];
  assignmentGrades: Record<string, GradeItem[]>;
}

// ── GradebookSection ──────────────────────────────────────────────────────────
function GradebookSection({
  cats,
  assignmentGrades,
}: {
  cats: { id: string; name: string; weight: number; earnedPoints: number; maxPoints: number; feedback?: string }[];
  assignmentGrades: Record<string, GradeItem[]>;
}) {
  const navigate = useNavigate();

  // Always show all categories — empty ones get a placeholder
  if (cats.length === 0) return null;

  function itemPct(item: GradeItem): number | null {
    if (item.points === null || item.maxPoints === 0) return null;
    return Math.round((item.points / item.maxPoints) * 100);
  }

  function statusLabel(item: GradeItem) {
    if (item.status === 'not_submitted') return <span className="text-slate-600 text-xs italic">Not submitted</span>;
    if (item.status === 'submitted') return <span className="text-amber-400 text-xs flex items-center gap-1"><Clock3 className="w-3 h-3" />Pending grade</span>;
    if (item.status === 'excused') return <span className="text-sky-400 text-xs italic">Excused — not counted</span>;
    if (item.status === 'graded' && item.points !== null) {
      const p = itemPct(item);
      return (
        <span className="flex items-center gap-1.5">
          <span className="font-semibold text-slate-200">{item.points}<span className="text-slate-500 font-normal">/{item.maxPoints}</span></span>
          {p !== null && <span className={`text-xs font-bold ${p >= 90 ? 'text-emerald-400' : p >= 75 ? 'text-blue-400' : p >= 60 ? 'text-amber-400' : 'text-red-400'}`}>({p}%)</span>}
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
        </span>
      );
    }
    return <span className="text-slate-600 text-xs italic">—</span>;
  }

  const isQuizCat = (name: string) => /quiz(zes)?/i.test(name);

  return (
    <div className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden">
      <div className="flex items-center gap-2 px-5 py-4 border-b border-slate-700">
        <BookOpen className="w-4 h-4 text-blue-400" />
        <h3 className="font-semibold text-slate-100">Gradebook</h3>
        <span className="text-xs text-slate-500 ml-1">— all graded items</span>
      </div>
      <div className="divide-y divide-slate-700/40">
        {cats.map((cat, ci) => {
          const items = assignmentGrades[cat.id] ?? [];
          const isQuiz = isQuizCat(cat.name);
          return (
            <div key={cat.id}>
              {/* Category header */}
              <div className="px-5 py-2.5 bg-slate-900/30 flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full shrink-0 ${RUBRIC_COLORS[ci % RUBRIC_COLORS.length]}`} />
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{cat.name}</span>
                <span className="text-xs text-slate-600">({cat.weight}%)</span>
              </div>
              {/* Items or placeholder */}
              {items.length > 0 ? (
                <div className="divide-y divide-slate-700/20">
                  {items.map(item => (
                    <div
                      key={item.assignmentId}
                      className={`flex items-center gap-3 px-5 py-3 text-sm ${isQuiz && item.status === 'graded' ? 'cursor-pointer hover:bg-slate-700/20 transition-colors' : ''}`}
                      onClick={isQuiz && item.status === 'graded' ? () => navigate('/quizzes') : undefined}
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-slate-200 font-medium truncate">{item.title}</p>
                      </div>
                      <div className="shrink-0 flex items-center gap-2">
                        {statusLabel(item)}
                        {isQuiz && item.status === 'graded' && (
                          <ExternalLink className="w-3.5 h-3.5 text-slate-600" />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="px-5 py-3">
                  <span className="text-slate-600 text-xs italic">No graded items yet — your instructor will update as the semester progresses.</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function StudentGradeView() {
  const { activeSection } = useAuthStore();
  const [courses, setCourses] = useState<CourseGrades[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const r = await fetch('/api/student/grades');
      if (r.ok) {
        const data = await r.json() as { courses: { courseId: string; courseName: string; rubric: { id: string; name: string; weight: number }[]; grades: Record<string, { points: number; maxPoints: number; feedback?: string }>;  assignmentGrades: Record<string, GradeItem[]> }[] };
        const transformed: CourseGrades[] = (data.courses ?? []).map(c => ({
          courseId: c.courseId,
          courseName: c.courseName,
          categories: (c.rubric ?? DEFAULT_RUBRICS[c.courseId]?.categories ?? []).map(cat => ({
            id: cat.id, name: cat.name, weight: cat.weight,
            earnedPoints: c.grades?.[cat.id]?.points ?? 0,
            maxPoints: c.grades?.[cat.id]?.maxPoints ?? 0,
            feedback: c.grades?.[cat.id]?.feedback ?? '',
          })),
          assignmentGrades: c.assignmentGrades ?? {},
        }));
        setCourses(transformed);
      }
    } catch (e) { console.error('Failed to load grades:', e); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [activeSection?.sectionId]);

  // Determine which course to show — use activeSection if set, else first enrolled
  const activeCourseId = activeSection?.sectionId ?? courses[0]?.courseId ?? Object.keys(DEFAULT_RUBRICS)[0];
  const current = courses.find(c => c.courseId === activeCourseId) ?? courses[0];
  const cats = current?.categories ?? [];
  const hasGrades = cats.some(c => c.maxPoints > 0);
  const pct = hasGrades ? computeWeightedPct(
    Object.fromEntries(cats.map(c => [c.id, { points: c.earnedPoints, maxPoints: c.maxPoints }])),
    cats.map(c => ({ id: c.id, weight: c.weight }))
  ) : 0;
  const grade = letterGrade(pct);
  const totalEarned = cats.reduce((s, c) => s + c.earnedPoints, 0);
  const totalMax    = cats.reduce((s, c) => s + c.maxPoints, 0);

  // Max possible final grade = current weighted grade + weight of all categories with nothing graded yet
  const totalRubricWeight = cats.reduce((s, c) => s + (Number(c.weight) || 0), 0) || 100;
  const ungradedWeight = cats.filter(c => !(c.maxPoints > 0)).reduce((s, c) => s + (Number(c.weight) || 0), 0);
  const ungradedPct = Math.round((ungradedWeight / totalRubricWeight) * 100 * 10) / 10;
  const maxPossiblePct = Math.min(100, Math.round((pct + ungradedPct) * 10) / 10);
  const maxGrade = letterGrade(maxPossiblePct);
  const showMaxPossible = hasGrades && ungradedWeight > 0;

  // Fall back to default rubric cats if no API data yet
  const displayCourseId = activeCourseId;
  const displayCats = cats.length > 0 ? cats : (DEFAULT_RUBRICS[displayCourseId]?.categories ?? []).map(cat => ({
    ...cat, earnedPoints: 0, maxPoints: 0, feedback: '',
  }));
  const displayCourseName = current?.courseName ?? activeSection?.title ?? DEFAULT_RUBRICS[displayCourseId]?.name ?? 'Course';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
            <GraduationCap className="w-6 h-6 text-blue-400" />
            Grades
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            {displayCourseName} — weighted breakdown per category
          </p>
        </div>
        <button onClick={load} className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* No inner course tabs — students use the global course selector in the top bar */}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <RefreshCw className="w-6 h-6 animate-spin text-blue-400 mr-2" />
          <span className="text-slate-400">Loading grades…</span>
        </div>
      ) : (
        <>
          {/* ── Overall grade card ── */}
          <div className={`relative overflow-hidden bg-gradient-to-br ${hasGrades ? grade.bg : 'from-slate-800'} via-slate-800 rounded-2xl border border-slate-700 p-6`}>
            <div className="absolute inset-0 opacity-5 pointer-events-none"
              style={{ backgroundImage: 'radial-gradient(circle, #64748b 1px, transparent 1px)', backgroundSize: '24px 24px' }} />
            <div className="flex flex-col items-center gap-6 md:flex-row md:items-center md:justify-center md:gap-16">
              <GaugeCircle pct={pct} ring={hasGrades ? grade.ring : '#334155'} letter={hasGrades ? grade.letter : '—'} letterColor={hasGrades ? grade.color : 'text-slate-500'} />
              <div className={showMaxPossible
                ? 'grid grid-cols-2 gap-x-6 gap-y-5 md:gap-x-10 w-full md:w-auto'
                : 'flex flex-row md:flex-col gap-4 md:gap-6 w-full md:w-auto justify-around md:justify-start'}>
                <div className="text-center md:text-left">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Weighted Avg</p>
                  <p className={`text-2xl font-black mt-0.5 ${hasGrades ? grade.color : 'text-slate-500'}`}>{pct}%</p>
                </div>
                {showMaxPossible && (
                  <div className="text-center md:text-left md:pl-4 md:border-l-2 md:border-amber-500/50">
                    <p className="text-xs font-semibold text-amber-400/80 uppercase tracking-wider">Max Possible</p>
                    <p className="text-2xl font-black mt-0.5 text-amber-400">
                      {maxPossiblePct}%{' '}
                      <span className={`text-sm font-bold px-1.5 py-0.5 rounded-full border align-middle ${maxGrade.badge}`}>{maxGrade.letter}</span>
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">if 100% on the remaining {ungradedPct}%</p>
                  </div>
                )}
                <div className="text-center md:text-left">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Points Earned</p>
                  <p className="text-2xl font-black text-slate-100 mt-0.5">{totalEarned}<span className="text-slate-500 font-normal text-base">/{totalMax}</span></p>
                </div>
                <div className="text-center md:text-left">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Graded</p>
                  <p className="text-2xl font-black text-slate-100 mt-0.5">
                    {displayCats.filter(c => c.maxPoints > 0).length}<span className="text-slate-500 font-normal text-base">/{displayCats.length}</span>
                  </p>
                </div>
              </div>
            </div>
            {!hasGrades && (
              <div className="mt-4 flex items-center gap-2 px-3 py-2 rounded-lg border border-amber-500/20 bg-amber-500/5 text-amber-400/80 text-xs">
                <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                <span>No grades recorded yet — your instructor will enter grades as the semester progresses.</span>
              </div>
            )}
          </div>

          {/* ── Category progress bars (ALWAYS visible) ── */}
          <div className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden">
            <div className="flex items-center gap-2 px-5 py-4 border-b border-slate-700">
              <TrendingUp className="w-4 h-4 text-slate-400" />
              <h3 className="font-semibold text-slate-100">Grade Breakdown</h3>
            </div>

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-700/60">
                    {['Category', 'Earned / Max', 'Weight', 'Contribution', 'Grade'].map(h => (
                      <th key={h} className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-5 py-3">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/40">
                  {displayCats.map((cat, i) => {
                    const catPct = cat.maxPoints > 0 ? Math.round((cat.earnedPoints / cat.maxPoints) * 100) : 0;
                    const contrib = cat.maxPoints > 0 ? ((cat.earnedPoints / cat.maxPoints) * cat.weight).toFixed(1) : '—';
                    return (
                      <tr key={cat.id} className="hover:bg-slate-700/20 transition-colors">
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2">
                            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${RUBRIC_COLORS[i % RUBRIC_COLORS.length]}`} />
                            <div>
                              <span className="text-slate-100 font-medium">{cat.name}</span>
                              {cat.feedback && (
                                <p className="text-xs text-slate-400 italic mt-0.5 max-w-xs">{cat.feedback}</p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3 font-mono text-slate-300">{cat.earnedPoints}<span className="text-slate-500">/{cat.maxPoints}</span></td>
                        <td className="px-5 py-3"><span className="text-xs px-2 py-0.5 bg-slate-700 text-slate-300 rounded-full border border-slate-600">{cat.weight}%</span></td>
                        <td className="px-5 py-3 text-slate-300 font-mono">{contrib}{contrib !== '—' ? '%' : ''}</td>
                        <td className="px-5 py-3 w-44">
                          <div className="h-2.5 bg-slate-700 rounded-full overflow-hidden">
                            <div className={`h-full rounded-full transition-all duration-700 ${cat.maxPoints > 0 ? RUBRIC_COLORS[i % RUBRIC_COLORS.length] : 'bg-slate-600'}`}
                              style={{ width: cat.maxPoints > 0 ? `${catPct}%` : '0%' }} />
                          </div>
                          <span className="text-xs text-slate-500 mt-0.5 inline-block">{cat.maxPoints > 0 ? `${catPct}%` : 'Not yet graded'}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile: large progress bars */}
            <div className="md:hidden divide-y divide-slate-700/40">
              {displayCats.map((cat, i) => {
                const catPct = cat.maxPoints > 0 ? Math.round((cat.earnedPoints / cat.maxPoints) * 100) : 0;
                return (
                  <div key={cat.id} className="px-4 py-4">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full ${RUBRIC_COLORS[i % RUBRIC_COLORS.length]}`} />
                        <div>
                          <span className="text-slate-100 font-medium text-sm">{cat.name}</span>
                          {cat.feedback && (
                            <p className="text-xs text-slate-400 italic mt-0.5">{cat.feedback}</p>
                          )}
                        </div>
                      </div>
                      <span className="text-xs px-2 py-0.5 bg-slate-700 text-slate-300 rounded-full border border-slate-600 shrink-0">{cat.weight}%</span>
                    </div>
                    <div className="h-3 bg-slate-700 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full transition-all duration-700 ${cat.maxPoints > 0 ? RUBRIC_COLORS[i % RUBRIC_COLORS.length] : 'bg-slate-600'}`}
                        style={{ width: cat.maxPoints > 0 ? `${catPct}%` : '0%' }} />
                    </div>
                    <div className="flex justify-between mt-1.5">
                      <span className="text-xs text-slate-500">{cat.maxPoints > 0 ? `${cat.earnedPoints} / ${cat.maxPoints} pts` : 'Not yet graded'}</span>
                      {cat.maxPoints > 0 && <span className={`text-xs font-bold ${barColor(catPct).replace('bg-', 'text-')}`}>{catPct}%</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ── Detailed Gradebook ── */}
          <GradebookSection cats={displayCats} assignmentGrades={current?.assignmentGrades ?? {}} />

          {/* Rubric reference */}
          <RubricCard courseId={displayCourseId} courseName={displayCourseName} />
        </>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN PAGE — role-aware
// ═══════════════════════════════════════════════════════════════════════════════
export default function GradesPage() {
  const { user } = useAuthStore();
  if (user?.role === 'instructor') return <InstructorGradebook />;
  return <StudentGradeView />;
}
