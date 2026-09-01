import { useEffect, useState } from 'react';
import { GraduationCap, RefreshCw, TrendingUp, BarChart3 } from 'lucide-react';
import { useAuthStore } from '../store';

// ── Fallback rubrics (shown even before any grades are entered) ─────────────
const DEFAULT_RUBRICS: Record<string, { name: string; categories: { id: string; name: string; weight: number; color: string }[] }> = {
  'sec-cy1-f26': {
    name: 'CYBR 4310 — Penetration Testing',
    categories: [
      { id: 'cy-quizzes',    name: 'Quizzes',                   weight: 14, color: 'bg-sky-500' },
      { id: 'cy-labs',       name: 'Labs',                      weight: 26, color: 'bg-violet-500' },
      { id: 'cy-scenarios',  name: 'Scenario Assignments',      weight: 10, color: 'bg-emerald-500' },
      { id: 'cy-discussions',name: 'Discussions',               weight: 10, color: 'bg-amber-500' },
      { id: 'cy-final',      name: 'Final Project / Final Exam',weight: 40, color: 'bg-rose-500' },
    ],
  },
  'sec-ns1-f26': {
    name: 'ITSY 2301 — Firewalls and Network Security',
    categories: [
      { id: 'ns-discussions',name: 'Discussion Questions',       weight: 10, color: 'bg-sky-500' },
      { id: 'ns-labs',       name: 'Labs',                      weight: 15, color: 'bg-violet-500' },
      { id: 'ns-quiz',       name: 'Quiz',                      weight: 25, color: 'bg-emerald-500' },
      { id: 'ns-midterm',    name: 'Assignments — Mid Term',    weight: 14, color: 'bg-amber-500' },
      { id: 'ns-final',      name: 'Final Exam — Final Project',weight: 36, color: 'bg-rose-500' },
    ],
  },
};

// ── Types ─────────────────────────────────────────────────────────────────────
interface RubricCategory {
  id: string;
  name: string;
  weight: number;
  earnedPoints: number;
  maxPoints: number;
}

interface CourseGrades {
  courseId: string;
  courseName: string;
  categories: RubricCategory[];
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function letterGrade(pct: number): { letter: string; color: string; bg: string; ring: string } {
  if (pct >= 90) return { letter: 'A', color: 'text-emerald-400', bg: 'from-emerald-500/20 to-emerald-600/10', ring: '#10b981' };
  if (pct >= 80) return { letter: 'B', color: 'text-blue-400',    bg: 'from-blue-500/20 to-blue-600/10',       ring: '#3b82f6' };
  if (pct >= 70) return { letter: 'C', color: 'text-amber-400',   bg: 'from-amber-500/20 to-amber-600/10',     ring: '#f59e0b' };
  if (pct >= 60) return { letter: 'D', color: 'text-orange-400',  bg: 'from-orange-500/20 to-orange-600/10',   ring: '#f97316' };
  return             { letter: 'F', color: 'text-red-400',      bg: 'from-red-500/20 to-red-600/10',          ring: '#ef4444' };
}

function categoryBarColor(pct: number): string {
  if (pct >= 90) return 'bg-emerald-500';
  if (pct >= 75) return 'bg-blue-500';
  if (pct >= 60) return 'bg-amber-500';
  return 'bg-red-500';
}

function computeWeightedPct(cats: RubricCategory[]): number {
  let totalWeight = 0;
  let weightedSum = 0;
  for (const c of cats) {
    if (c.maxPoints > 0) {
      totalWeight += c.weight;
      weightedSum += (c.earnedPoints / c.maxPoints) * c.weight;
    }
  }
  if (totalWeight === 0) return 0;
  return Math.round((weightedSum / totalWeight) * 100 * 10) / 10;
}

// ── Animated SVG Gauge ────────────────────────────────────────────────────────
function GaugeCircle({ pct, ring, letter, letterColor }: { pct: number; ring: string; letter: string; letterColor: string }) {
  const radius = 72;
  const circ = 2 * Math.PI * radius;
  const dash = (pct / 100) * circ;

  return (
    <div className="relative w-44 h-44 mx-auto">
      <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90">
        <circle cx="80" cy="80" r={radius} fill="none" stroke="#1e293b" strokeWidth="14" />
        <circle
          cx="80" cy="80" r={radius} fill="none"
          stroke={ring} strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circ}`}
          style={{ transition: 'stroke-dasharray 1s cubic-bezier(0.4,0,0.2,1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`text-5xl font-black ${letterColor}`}>{letter}</span>
        <span className="text-slate-300 text-lg font-bold mt-0.5">{pct}%</span>
      </div>
    </div>
  );
}

// ── Rubric Card (always visible) ───────────────────────────────────────────────
function RubricCard({ courseId, courseName }: { courseId: string; courseName: string }) {
  const rubric = DEFAULT_RUBRICS[courseId];
  const cats = rubric?.categories ?? [];
  const maxWeight = Math.max(...cats.map(c => c.weight), 1);

  return (
    <div className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-2 px-5 py-4 border-b border-slate-700">
        <BarChart3 className="w-4 h-4 text-blue-400" />
        <div>
          <h3 className="font-semibold text-slate-100 text-sm">Course Rubric</h3>
          <p className="text-slate-500 text-xs mt-0.5">{courseName}</p>
        </div>
      </div>

      {/* Category rows */}
      <div className="divide-y divide-slate-700/50">
        {cats.map((cat) => (
          <div key={cat.id} className="px-5 py-3 flex items-center gap-4">
            {/* Weight badge */}
            <div className="shrink-0 w-12 text-center">
              <span className="text-xl font-black text-slate-100">{cat.weight}</span>
              <span className="text-slate-500 text-xs font-semibold">%</span>
            </div>

            {/* Name + bar */}
            <div className="flex-1 min-w-0">
              <p className="text-slate-200 text-sm font-medium truncate">{cat.name}</p>
              <div className="mt-1.5 h-1.5 bg-slate-700 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${cat.color} transition-all duration-700`}
                  style={{ width: `${(cat.weight / maxWeight) * 100}%` }}
                />
              </div>
            </div>

            {/* Relative label */}
            <div className="shrink-0 text-right hidden sm:block">
              <span className="text-xs text-slate-500">of final grade</span>
            </div>
          </div>
        ))}
      </div>

      {/* Footer note */}
      <div className="px-5 py-3 bg-slate-900/40 border-t border-slate-700/50">
        <p className="text-slate-500 text-xs">
          Final grade = weighted average of all categories above.
        </p>
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function GradesPage() {
  const { activeSection } = useAuthStore();
  const [courses, setCourses]           = useState<CourseGrades[]>([]);
  const [loading, setLoading]           = useState(true);
  const [activeCourse, setActiveCourse] = useState<string>('');

  async function load() {
    setLoading(true);
    try {
      const r = await fetch('/api/student/grades');
      if (r.ok) {
        const data = await r.json() as {
          courses: {
            courseId: string;
            courseName: string;
            rubric: { id: string; name: string; weight: number; description?: string }[];
            grades: Record<string, { points: number; maxPoints: number; feedback: string; gradedAt: string }>;
          }[]
        };
        const transformed: CourseGrades[] = (data.courses ?? []).map(c => ({
          courseId: c.courseId,
          courseName: c.courseName,
          categories: (c.rubric ?? []).map(cat => ({
            id: cat.id,
            name: cat.name,
            weight: cat.weight,
            earnedPoints: c.grades?.[cat.id]?.points ?? 0,
            maxPoints: c.grades?.[cat.id]?.maxPoints ?? 0,
          })),
        }));
        setCourses(transformed);
        if (transformed.length > 0 && !activeCourse) {
          setActiveCourse(transformed[0].courseId);
        }
      }
    } catch (e) {
      console.error('Failed to load grades:', e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [activeSection?.sectionId]);

  // Resolve displayed course — fall back to first enrolled, then first default
  const current   = courses.find(c => c.courseId === activeCourse) ?? courses[0];
  const cats       = current?.categories ?? [];
  const hasGrades  = cats.some(c => c.maxPoints > 0);
  const pct        = hasGrades ? computeWeightedPct(cats) : 0;
  const grade      = letterGrade(pct);
  const totalEarned = cats.reduce((s, c) => s + c.earnedPoints, 0);
  const totalMax    = cats.reduce((s, c) => s + c.maxPoints, 0);

  // All courses to display rubrics for (enrolled courses or all defaults if none loaded)
  const courseIds = courses.length > 0
    ? courses.map(c => c.courseId)
    : Object.keys(DEFAULT_RUBRICS);

  const displayCourseId = activeCourse || courseIds[0] || '';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
            <GraduationCap className="w-6 h-6 text-blue-400" />
            Grades
          </h1>
          <p className="text-slate-400 text-sm mt-1">Your weighted grade breakdown per rubric category</p>
        </div>
        <button
          onClick={load}
          className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Course selector tabs (shown when enrolled in multiple) */}
      {courseIds.length > 1 && (
        <div className="flex gap-1 bg-slate-800 border border-slate-700 rounded-xl p-1 overflow-x-auto no-scrollbar">
          {courseIds.map((id) => {
            const label = courses.find(c => c.courseId === id)?.courseName ?? DEFAULT_RUBRICS[id]?.name ?? id;
            return (
              <button
                key={id}
                onClick={() => setActiveCourse(id)}
                className={`shrink-0 whitespace-nowrap text-sm font-medium px-3 py-2 rounded-lg transition-colors ${
                  (activeCourse || courseIds[0]) === id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-700'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <RefreshCw className="w-6 h-6 animate-spin text-blue-400 mr-2" />
          <span className="text-slate-400">Loading grades…</span>
        </div>
      ) : (
        <>
          {/* ── Grade summary — ALWAYS shown (0 when no grades yet) ── */}
          <div className={`relative overflow-hidden bg-gradient-to-br ${hasGrades ? grade.bg : 'from-slate-800'} via-slate-800 rounded-2xl border border-slate-700 p-6`}>
            <div
              className="absolute inset-0 opacity-5 pointer-events-none"
              style={{ backgroundImage: 'radial-gradient(circle, #64748b 1px, transparent 1px)', backgroundSize: '24px 24px' }}
            />
            <div className="flex flex-col items-center gap-6 md:flex-row md:items-center md:justify-center md:gap-16">
              <GaugeCircle
                pct={pct}
                ring={hasGrades ? grade.ring : '#334155'}
                letter={hasGrades ? grade.letter : '—'}
                letterColor={hasGrades ? grade.color : 'text-slate-500'}
              />
              <div className="flex flex-row md:flex-col gap-4 md:gap-6 w-full md:w-auto justify-around md:justify-start">
                <div className="text-center md:text-left">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Weighted Avg</p>
                  <p className={`text-2xl font-black mt-0.5 ${hasGrades ? grade.color : 'text-slate-500'}`}>{pct}%</p>
                </div>
                <div className="text-center md:text-left">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Points Earned</p>
                  <p className="text-2xl font-black text-slate-100 mt-0.5">
                    {totalEarned}<span className="text-slate-500 font-normal text-base">/{totalMax}</span>
                  </p>
                </div>
                <div className="text-center md:text-left">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Graded</p>
                  <p className="text-2xl font-black text-slate-100 mt-0.5">
                    {cats.filter(c => c.maxPoints > 0).length}
                    <span className="text-slate-500 font-normal text-base">/{cats.length}</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Small info notice inside card when no grades yet */}
            {!hasGrades && (
              <div className="mt-4 flex items-center gap-2 px-3 py-2 rounded-lg border border-amber-500/20 bg-amber-500/5 text-amber-400/80 text-xs">
                <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                <span>No grades recorded yet — your instructor will enter grades as the semester progresses.</span>
              </div>
            )}
          </div>

          {/* ── Grade breakdown — ALWAYS shown ── */}
          {cats.length > 0 && (
            <div className="bg-slate-800 rounded-2xl border border-slate-700 overflow-hidden">
              <div className="flex items-center gap-2 px-5 py-4 border-b border-slate-700">
                <TrendingUp className="w-4 h-4 text-slate-400" />
                <h3 className="font-semibold text-slate-100">Grade Breakdown</h3>
              </div>

              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-700/60">
                      {['Category', 'Earned / Max', 'Weight', 'Contribution', 'Progress'].map(h => (
                        <th key={h} className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-5 py-3">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/40">
                    {cats.map(cat => {
                      const catPct = cat.maxPoints > 0 ? Math.round((cat.earnedPoints / cat.maxPoints) * 100) : 0;
                      const contribution = cat.maxPoints > 0
                        ? ((cat.earnedPoints / cat.maxPoints) * cat.weight).toFixed(1)
                        : '—';
                      return (
                        <tr key={cat.id} className="hover:bg-slate-700/20 transition-colors">
                          <td className="px-5 py-3 text-slate-100 font-medium">{cat.name}</td>
                          <td className="px-5 py-3 font-mono text-slate-300">
                            {cat.earnedPoints}<span className="text-slate-500">/{cat.maxPoints}</span>
                          </td>
                          <td className="px-5 py-3">
                            <span className="text-xs px-2 py-0.5 bg-slate-700 text-slate-300 rounded-full border border-slate-600">{cat.weight}%</span>
                          </td>
                          <td className="px-5 py-3 text-slate-300 font-mono">{contribution}%</td>
                          <td className="px-5 py-3 w-40">
                            {cat.maxPoints > 0 ? (
                              <div>
                                <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                                  <div className={`h-full rounded-full transition-all duration-700 ${categoryBarColor(catPct)}`} style={{ width: `${catPct}%` }} />
                                </div>
                                <span className="text-xs text-slate-500 mt-0.5 inline-block">{catPct}%</span>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-600 italic">Not yet graded</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile card list */}
              <div className="md:hidden divide-y divide-slate-700/40">
                {cats.map(cat => {
                  const catPct = cat.maxPoints > 0 ? Math.round((cat.earnedPoints / cat.maxPoints) * 100) : 0;
                  const contribution = cat.maxPoints > 0
                    ? ((cat.earnedPoints / cat.maxPoints) * cat.weight).toFixed(1)
                    : '—';
                  return (
                    <div key={cat.id} className="px-5 py-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-100 font-medium text-sm">{cat.name}</span>
                        <span className="text-xs px-2 py-0.5 bg-slate-700 text-slate-300 rounded-full border border-slate-600">{cat.weight}%</span>
                      </div>
                      <p className="text-xs text-slate-400">
                        <span className="text-slate-200 font-mono">{cat.earnedPoints}/{cat.maxPoints}</span> pts · Contributes <span className="text-slate-200">{contribution}%</span>
                      </p>
                      {cat.maxPoints > 0 ? (
                        <div>
                          <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                            <div className={`h-full rounded-full transition-all duration-700 ${categoryBarColor(catPct)}`} style={{ width: `${catPct}%` }} />
                          </div>
                          <span className="text-xs text-slate-500">{catPct}%</span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-600 italic">Not yet graded</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── Course Rubric (ALWAYS visible) ── */}
          <RubricCard
            courseId={displayCourseId}
            courseName={
              courses.find(c => c.courseId === displayCourseId)?.courseName
              ?? DEFAULT_RUBRICS[displayCourseId]?.name
              ?? 'Course Rubric'
            }
          />
        </>
      )}
    </div>
  );
}
