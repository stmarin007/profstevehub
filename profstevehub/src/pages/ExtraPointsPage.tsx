import { useEffect, useMemo, useState } from 'react';
import { POINT_CATEGORIES } from '../mock-data';
import { useAuthStore } from '../store';
import { formatDate } from '../lib';
import { Star, TrendingUp, Zap, RefreshCw } from 'lucide-react';

// ── Confetti / Celebration ────────────────────────────────────────────────────
const CONFETTI_COLORS = [
  '#f59e0b','#ef4444','#3b82f6','#10b981',
  '#8b5cf6','#ec4899','#14b8a6','#f97316','#facc15','#a3e635',
];
const STAR_COLORS  = ['#fbbf24','#f59e0b','#ffffff','#fde68a','#34d399','#60a5fa','#c4b5fd'];
const CYBR_EMOJIS  = ['🔒','🛡️','💻','🔑','⚡','🎯','🏆','🚀','🔐','💡','🌐','👾'];

const WRAPPER: React.CSSProperties = {
  position: 'fixed', inset: 0, overflow: 'hidden',
  pointerEvents: 'none', zIndex: 9999,
};

function Confetti({ show }: { show: boolean }) {
  // Re-randomises every time the component mounts (i.e. each new award)
  const type = useMemo(() => Math.floor(Math.random() * 3), []);

  const confettiPcs = useMemo(() => Array.from({ length: 120 }, (_, i) => ({
    id: i, x: Math.random() * 100, delay: Math.random() * 1.4,
    dur: 2.5 + Math.random() * 2.5,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    w: Math.round(6 + Math.random() * 8), h: Math.round(6 + Math.random() * 8),
    br: Math.random() > 0.5 ? '50%' : '3px',
  })), []);

  const starPcs = useMemo(() => Array.from({ length: 65 }, (_, i) => ({
    id: i, x: Math.random() * 100, y: Math.random() * 90,
    delay: Math.random() * 2, dur: 1.6 + Math.random() * 2,
    color: STAR_COLORS[i % STAR_COLORS.length],
    size: Math.round(14 + Math.random() * 22),
  })), []);

  const emojiPcs = useMemo(() => Array.from({ length: 45 }, (_, i) => ({
    id: i, x: 4 + Math.random() * 88, delay: Math.random() * 2.2,
    dur: 3 + Math.random() * 2.5,
    emoji: CYBR_EMOJIS[i % CYBR_EMOJIS.length],
    size: Math.round(22 + Math.random() * 26),
  })), []);

  if (!show) return null;

  // ── Type 1: gold stars twinkle across the whole screen ──────────────────────
  if (type === 1) return (
    <div style={WRAPPER}>
      {starPcs.map((p) => (
        <div key={p.id} style={{
          position: 'absolute', left: `${p.x}%`, top: `${p.y}%`,
          fontSize: `${p.size}px`, lineHeight: 1, color: p.color,
          animation: `star-twinkle ${p.dur}s ${p.delay}s ease-in-out forwards`,
        }}>★</div>
      ))}
    </div>
  );

  // ── Type 2: cybersecurity emojis float up from the bottom ────────────────────
  if (type === 2) return (
    <div style={WRAPPER}>
      {emojiPcs.map((p) => (
        <div key={p.id} style={{
          position: 'absolute', left: `${p.x}%`, bottom: '-48px',
          fontSize: `${p.size}px`, lineHeight: 1,
          animation: `emoji-rise ${p.dur}s ${p.delay}s ease-out forwards`,
        }}>{p.emoji}</div>
      ))}
    </div>
  );

  // ── Type 0 (default): classic confetti rain from the top ─────────────────────
  return (
    <div style={WRAPPER}>
      {confettiPcs.map((p) => (
        <div key={p.id} style={{
          position: 'absolute', left: `${p.x}%`, top: '-14px',
          width: `${p.w}px`, height: `${p.h}px`,
          backgroundColor: p.color, borderRadius: p.br,
          animation: `confetti-fall ${p.dur}s ${p.delay}s linear forwards`,
        }} />
      ))}
    </div>
  );
}

// ── Milestone tiers ───────────────────────────────────────────────────────────
const MILESTONES = [
  { threshold: 10,  label: 'Rookie Defender',  icon: '🛡️', bonus: false },
  { threshold: 25,  label: 'Cyber Analyst',     icon: '🔍', bonus: false },
  { threshold: 50,  label: 'Threat Hunter',     icon: '🎯', bonus: false },
  { threshold: 75,  label: 'Red Team Operator', icon: '💀', bonus: false },
  { threshold: 100, label: 'Elite Defender',    icon: '🏆', bonus: true  },
];

interface PointEvent {
  id: string;
  sectionId: string;
  studentUsername: string;
  category: string;
  label: string;
  points: number;
  note?: string | null;
  awardedAt: string;
}

export default function ExtraPointsPage() {
  const { user, activeSection, instructorView } = useAuthStore();
  const isInstructor = user?.role === 'instructor';

  const [events, setEvents]         = useState<PointEvent[]>([]);
  const [loading, setLoading]       = useState(true);
  const [showConfetti, setConfetti] = useState(false);

  async function loadPoints() {
    setLoading(true);
    try {
      const url = isInstructor
        // instructorView is 'all' or a specific courseId — pass it when filtering to a single course
        ? `/api/instructor/points${instructorView !== 'all' ? `?courseId=${instructorView}` : ''}`
        : '/api/student/points';
      const r = await fetch(url);
      if (r.ok) setEvents(await r.json());
    } finally { setLoading(false); }
  }

  // Reload whenever the VIEWING tab changes (instructor) or course changes (student)
  useEffect(() => { loadPoints(); }, [isInstructor ? instructorView : activeSection?.sectionId]);

  // Filter instructor events client-side too (in case API returns all and we want to scope)
  const scopedEvents = isInstructor && instructorView !== 'all'
    ? events.filter((e) => e.sectionId === instructorView)
    : events;

  // For student: all events (already scoped by API)
  const displayEvents = isInstructor ? scopedEvents : events;

  const total = displayEvents.reduce((sum, e) => sum + e.points, 0);
  const nextMilestone = MILESTONES.find((m) => total < m.threshold);
  const progressToNext = nextMilestone
    ? Math.min(100, Math.round((total / nextMilestone.threshold) * 100))
    : 100;
  const categorySums = displayEvents.reduce<Record<string, number>>((acc, e) => {
    acc[e.category] = (acc[e.category] || 0) + e.points;
    return acc;
  }, {});

  // Confetti: fire for students when total > last seen total
  useEffect(() => {
    if (loading || isInstructor || total === 0) return;
    const key = `psh-pts-seen-${user?.username ?? ''}-${activeSection?.sectionId ?? ''}`;
    const lastSeen = Number(localStorage.getItem(key) ?? 0);
    if (total > lastSeen) {
      localStorage.setItem(key, String(total));
      setConfetti(true);
      const t = setTimeout(() => setConfetti(false), 4200);
      return () => clearTimeout(t);
    }
  }, [loading, total]);

  return (
    <>
      <Confetti show={showConfetti} />
      <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
            <Star className="w-6 h-6 text-amber-400 fill-amber-400" />
            Extra Points
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            Earned through participation, Kahoot!, great answers, and challenges. Every point counts!
          </p>
        </div>
        <button onClick={loadPoints} className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Big score card + By Category + Milestones — student view only */}
      {!isInstructor && (
        <>
      {/* Big score card */}
      <div className="relative overflow-hidden bg-gradient-to-br from-amber-500/20 via-slate-800 to-purple-600/20 rounded-2xl border border-amber-500/30 p-6 text-center">
        <div className="absolute inset-0 opacity-5 pointer-events-none"
          style={{ backgroundImage: 'radial-gradient(circle, #f59e0b 1px, transparent 1px)', backgroundSize: '24px 24px' }} />
        <p className="text-sm font-semibold text-amber-400 uppercase tracking-widest mb-1">Total Points Earned</p>
        <div className="text-7xl font-black text-transparent bg-clip-text bg-gradient-to-b from-amber-300 to-amber-500 my-3 leading-none">
          {loading ? '—' : total}
        </div>
        <p className="text-slate-400 text-sm">pts</p>

        {nextMilestone && !loading && (
          <div className="mt-5 max-w-xs mx-auto">
            <div className="flex justify-between text-xs text-slate-400 mb-1.5">
              <span>Next: <span className="text-slate-200 font-medium">{nextMilestone.icon} {nextMilestone.label}</span></span>
              <span className="text-slate-300 font-medium">{total}/{nextMilestone.threshold} pts</span>
            </div>
            <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
              <div className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 transition-all duration-700"
                style={{ width: `${progressToNext}%` }} />
            </div>
            <p className="text-xs text-slate-500 mt-1.5">
              {nextMilestone.threshold - total} more points to unlock <span className="text-amber-400">{nextMilestone.label}</span>
            </p>
          </div>
        )}
      </div>

      {/* Breakdown + Milestones */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Category breakdown */}
        <div className="bg-slate-800 rounded-2xl border border-slate-700 p-5">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="w-4 h-4 text-slate-400" />
            <h3 className="font-semibold text-slate-100">By Category</h3>
          </div>
          <div className="space-y-3">
            {Object.entries(POINT_CATEGORIES).map(([key, cat]) => {
              const pts = categorySums[key] || 0;
              const pct = total > 0 ? Math.round((pts / total) * 100) : 0;
              return (
                <div key={key}>
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span className="text-base">{cat.emoji}</span>
                      <span className="text-sm text-slate-300">{cat.label}</span>
                    </div>
                    <span className="text-sm font-bold text-slate-100">{pts} <span className="text-slate-500 font-normal text-xs">pts</span></span>
                  </div>
                  <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
                    <div className="h-full rounded-full bg-gradient-to-r from-slate-500 to-blue-400 transition-all"
                      style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Milestones */}
        <div className="bg-slate-800 rounded-2xl border border-slate-700 p-5">
          <div className="flex items-center gap-2 mb-4">
            <Zap className="w-4 h-4 text-slate-400" />
            <h3 className="font-semibold text-slate-100">Milestones</h3>
          </div>
          <div className="space-y-2">
            {MILESTONES.map((m) => {
              const unlocked = total >= m.threshold;
              return (
                <div key={m.threshold} className={`flex items-center gap-3 p-3 rounded-xl border transition-all ${
                  m.bonus
                    ? 'bg-gradient-to-r from-amber-500/15 to-yellow-500/10 border-amber-400/50 ring-1 ring-amber-400/20'
                    : unlocked ? 'bg-amber-500/10 border-amber-500/30'
                    : 'bg-slate-900 border-slate-700 opacity-50'
                }`}>
                  <span className="text-xl w-7 text-center">{m.icon}</span>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className={`text-sm font-semibold ${unlocked ? 'text-slate-100' : 'text-slate-400'}`}>{m.label}</p>
                      {m.bonus && (
                        <span className="text-xs font-bold text-yellow-300 bg-yellow-500/20 px-2 py-0.5 rounded-full border border-yellow-400/40">
                          +5% Final Grade
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">{m.threshold} pts{m.bonus ? ' — highest achievement' : ''}</p>
                  </div>
                  {unlocked && (
                    <span className="text-xs font-bold text-amber-400 bg-amber-500/20 px-2 py-0.5 rounded-full border border-amber-500/30 shrink-0">
                      ✓ Unlocked
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
        </>
      )}

      {/* ── Instructor: Student Breakdown ─────────────────────────────── */}
      {isInstructor && (
        <div className="bg-slate-800 rounded-2xl border border-slate-700 p-5">
          <div className="flex items-center gap-2 mb-4">
            <Zap className="w-4 h-4 text-amber-400" />
            <h3 className="font-semibold text-slate-100">Student Breakdown</h3>
            <span className="ml-auto text-xs text-slate-500">
              {Object.keys(displayEvents.reduce<Record<string,boolean>>((a,e)=>{a[e.studentUsername]=true;return a;},{})).length} students
            </span>
          </div>
          {displayEvents.length === 0 ? (
            <p className="text-slate-500 text-sm text-center py-6">No points awarded yet.</p>
          ) : (() => {
            // Group events by student
            const byStudent = displayEvents.reduce<Record<string, { username: string; total: number; events: typeof displayEvents }>>((acc, e) => {
              if (!acc[e.studentUsername]) acc[e.studentUsername] = { username: e.studentUsername, total: 0, events: [] };
              acc[e.studentUsername].total += e.points;
              acc[e.studentUsername].events.push(e);
              return acc;
            }, {});
            const ranked = Object.values(byStudent).sort((a, b) => b.total - a.total);
            const medals = ['🥇', '🥈', '🥉'];
            return (
              <div className="space-y-3">
                {ranked.map((s, i) => {
                  // Per-category summary: { category → { pts, awards[] } }
                  const catMap = s.events.reduce<Record<string, { pts: number; awards: { label: string; awardedAt: string }[] }>>((acc, e) => {
                    if (!acc[e.category]) acc[e.category] = { pts: 0, awards: [] };
                    acc[e.category].pts += e.points;
                    acc[e.category].awards.push({ label: e.label, awardedAt: e.awardedAt });
                    return acc;
                  }, {});
                  const catEntries = Object.entries(catMap).sort((a, b) => b[1].pts - a[1].pts);
                  const bgClass = i === 0 ? 'bg-amber-500/10 border-amber-500/25'
                    : i === 1 ? 'bg-slate-700/50 border-slate-600/50'
                    : i === 2 ? 'bg-orange-500/8 border-orange-500/20'
                    : 'bg-slate-900/80 border-slate-700/50';
                  return (
                    <div key={s.username} className={`rounded-xl border p-4 ${bgClass}`}>
                      {/* Student header row */}
                      <div className="flex items-center gap-3 mb-3">
                        <span className="text-lg w-7 text-center shrink-0">{medals[i] ?? `${i + 1}.`}</span>
                        <p className="text-sm font-bold text-slate-100 font-mono flex-1">{s.username}</p>
                        <div className="text-right">
                          <span className="text-lg font-black text-amber-400">{s.total}</span>
                          <span className="text-xs text-slate-500 ml-1">pts</span>
                        </div>
                      </div>
                      {/* Per-category breakdown */}
                      <div className="ml-10 space-y-1.5">
                        {catEntries.map(([cat, info]) => {
                          const catMeta = POINT_CATEGORIES[cat as keyof typeof POINT_CATEGORIES];
                          return (
                            <div key={cat}>
                              <div className="flex items-center gap-2">
                                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${catMeta?.color ?? 'bg-slate-700 text-slate-400 border-slate-600'}`}>
                                  {catMeta?.emoji ?? '⭐'} {catMeta?.label ?? cat}
                                </span>
                                <span className="text-xs text-slate-400">{info.pts} pts · {info.awards.length} award{info.awards.length !== 1 ? 's' : ''}</span>
                              </div>
                              <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1 pl-1">
                                {info.awards.map((award, li) => (
                                  <span key={li} className="text-xs text-slate-500">
                                    <span className="italic">"{award.label}"</span>
                                    <span className="text-slate-600 ml-1">{formatDate(award.awardedAt)}</span>
                                  </span>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}

      {/* Points History */}
      <div className="bg-slate-800 rounded-2xl border border-slate-700 p-5">
        <h3 className="font-semibold text-slate-100 mb-4">Points History</h3>
        {loading ? (
          <div className="flex items-center justify-center py-8 text-slate-500">
            <RefreshCw className="w-4 h-4 animate-spin mr-2" /> Loading…
          </div>
        ) : displayEvents.length === 0 ? (
          <p className="text-slate-500 text-sm text-center py-8">No points awarded yet. Participate in class to earn points!</p>
        ) : (
          <div className="space-y-2">
            {displayEvents.map((event) => {
              const cat = POINT_CATEGORIES[event.category as keyof typeof POINT_CATEGORIES];
              return (
                <div key={event.id} className="flex items-center gap-3 p-3 bg-slate-900 rounded-xl hover:bg-slate-900/80 transition-colors">
                  <span className="text-xl w-8 text-center shrink-0">{cat?.emoji ?? '⭐'}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-100 truncate">{event.label}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className={`text-xs font-medium px-1.5 py-0.5 rounded-full border ${cat?.color ?? 'bg-slate-700 text-slate-400'}`}>
                        {cat?.label ?? event.category}
                      </span>
                      {isInstructor && (
                        <span className="text-xs text-slate-500 font-mono">{event.studentUsername}</span>
                      )}
                      {event.note && (
                        <span className="text-xs text-slate-400 italic truncate">{event.note}</span>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-black text-amber-400">+{event.points}</p>
                    <p className="text-xs text-slate-500">{formatDate(event.awardedAt)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Policy disclaimer */}
      <div className="rounded-2xl border border-slate-600 bg-slate-800/50 p-6">
        <div className="flex items-start gap-3 mb-4">
          <div className="shrink-0 mt-0.5 bg-slate-700 rounded-lg p-1.5">
            <svg className="w-4 h-4 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <div>
            <h4 className="text-sm font-semibold text-slate-100 mb-0.5">Extra Points — Policy &amp; Grading Notice</h4>
            <p className="text-xs text-slate-400">Please read and understand the following before participating</p>
          </div>
        </div>
        <div className="space-y-3 text-sm text-slate-300 leading-relaxed">
          {[
            ['Extra points are voluntary.', 'Participation in any extra-point activity — including Kahoot! games, in-class questions, challenges, or bonus tasks — is entirely optional and will never place a student at a disadvantage for not participating.'],
            ['Points do not replace required work.', 'Earning extra points does not exempt any student from completing official assignments, attending classes, submitting lab work, or taking exams. All course requirements remain mandatory regardless of points accumulated.'],
            ['Points cannot substitute for missing or failing work.', 'Extra points will not be applied to cover missing assignments, unsubmitted deliverables, late penalties, or low exam scores. They exist independently of the official grading record.'],
            ['Points do not map 1-to-1 with grade percentages.', 'One extra point does not equal one percentage point in your final grade. At the end of the course, the total points earned across the class will be reviewed holistically, and an appropriate, proportionate percentage adjustment may be reflected in final grading at the instructor\'s discretion.'],
            ['Extra points recognize excellence and effort.', 'These points are awarded as a reward for engagement, curiosity, and outstanding contributions to the learning environment — not as a grading mechanism.'],
            ['Elite Defender exception.', 'Any student who reaches the 🏆 Elite Defender milestone (100 points) by the final class of the semester will be awarded a guaranteed +5 percentage points added directly to their final course grade.'],
          ].map(([title, body]) => (
            <div key={title} className="flex gap-2.5">
              <span className="text-slate-500 mt-0.5 shrink-0">•</span>
              <p><span className="font-semibold text-slate-100">{title}</span>{' '}{body}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 p-4 rounded-xl border border-yellow-400/40 bg-gradient-to-r from-yellow-500/10 to-amber-500/5 flex items-start gap-3">
          <span className="text-2xl shrink-0">🏆</span>
          <div>
            <p className="text-sm font-bold text-yellow-300 mb-0.5">Elite Defender Reward</p>
            <p className="text-sm text-slate-300 leading-relaxed">
              Reach <span className="font-semibold text-yellow-200">100 extra points</span> by the last day of the semester and earn a guaranteed{' '}
              <span className="font-bold text-yellow-200">+5% added to your final course grade</span> — no conditions, no weighting, applied directly.
            </p>
          </div>
        </div>
      </div>
    </div>
    </>
  );
}
