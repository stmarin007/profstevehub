import { POINT_CATEGORIES } from '../mock-data';
import { usePointsStore } from '../stores';
import { useAuthStore } from '../store';
import { formatDate } from '../lib';
import { Star, TrendingUp, Zap } from 'lucide-react';

// Real milestone tiers — actual course policy, not sample data
const MILESTONES = [
  { threshold: 10,  label: 'Rookie Defender',  icon: '🛡️',  bonus: false },
  { threshold: 25,  label: 'Cyber Analyst',     icon: '🔍',  bonus: false },
  { threshold: 50,  label: 'Threat Hunter',     icon: '🎯',  bonus: false },
  { threshold: 75,  label: 'Red Team Operator', icon: '💀',  bonus: false },
  { threshold: 100, label: 'Elite Defender',    icon: '🏆',  bonus: true  },
];

export default function ExtraPointsPage() {
  const { user, activeSection } = useAuthStore();
  const { events: allEvents } = usePointsStore();
  const isInstructor = user?.role === 'instructor';
  const events = allEvents.filter((e) =>
    e.sectionId === (activeSection?.sectionId ?? '') &&
    (isInstructor || e.studentUsername === (user?.username ?? ''))
  );
  const total = events.reduce((sum, e) => sum + e.points, 0);
  const nextMilestone = MILESTONES.find((m) => total < m.threshold);
  const progressToNext = nextMilestone
    ? Math.min(100, Math.round((total / nextMilestone.threshold) * 100))
    : 100;
  const categorySums = events.reduce<Record<string, number>>((acc, e) => {
    acc[e.category] = (acc[e.category] || 0) + e.points;
    return acc;
  }, {});


  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
          <Star className="w-6 h-6 text-amber-400 fill-amber-400" />
          Extra Points
        </h1>
        <p className="text-slate-400 text-sm mt-1">
          Earned through participation, Kahoot!, great answers, and challenges. Every point counts!
        </p>
      </div>

      {/* Big score card */}
      <div className="relative overflow-hidden bg-gradient-to-br from-amber-500/20 via-slate-800 to-purple-600/20 rounded-2xl border border-amber-500/30 p-6 text-center">
        {/* Decorative background dots */}
        <div className="absolute inset-0 opacity-5 pointer-events-none"
          style={{ backgroundImage: 'radial-gradient(circle, #f59e0b 1px, transparent 1px)', backgroundSize: '24px 24px' }} />
        <p className="text-sm font-semibold text-amber-400 uppercase tracking-widest mb-1">Total Points Earned</p>
        <div className="text-7xl font-black text-transparent bg-clip-text bg-gradient-to-b from-amber-300 to-amber-500 my-3 leading-none">
          {total}
        </div>
        <p className="text-slate-400 text-sm">pts</p>

        {/* Next milestone progress */}
        {nextMilestone && (
          <div className="mt-5 max-w-xs mx-auto">
            <div className="flex justify-between text-xs text-slate-400 mb-1.5">
              <span>Next: <span className="text-slate-200 font-medium">{nextMilestone.icon} {nextMilestone.label}</span></span>
              <span className="text-slate-300 font-medium">{total}/{nextMilestone.threshold} pts</span>
            </div>
            <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 transition-all duration-700"
                style={{ width: `${progressToNext}%` }}
              />
            </div>
            <p className="text-xs text-slate-500 mt-1.5">
              {nextMilestone.threshold - total} more points to unlock <span className="text-amber-400">{nextMilestone.label}</span>
            </p>
          </div>
        )}
      </div>

      {/* Breakdown + Milestones row */}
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
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-slate-500 to-blue-400 transition-all"
                      style={{ width: `${pct}%` }}
                    />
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
              const isElite = m.bonus;
              return (
                <div
                  key={m.threshold}
                  className={`flex items-center gap-3 p-3 rounded-xl border transition-all ${
                    isElite
                      ? 'bg-gradient-to-r from-amber-500/15 to-yellow-500/10 border-amber-400/50 ring-1 ring-amber-400/20'
                      : unlocked
                      ? 'bg-amber-500/10 border-amber-500/30'
                      : 'bg-slate-900 border-slate-700 opacity-50'
                  }`}
                >
                  <span className="text-xl w-7 text-center">{m.icon}</span>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className={`text-sm font-semibold ${unlocked ? 'text-slate-100' : 'text-slate-400'}`}>{m.label}</p>
                      {isElite && (
                        <span className="text-xs font-bold text-yellow-300 bg-yellow-500/20 px-2 py-0.5 rounded-full border border-yellow-400/40">
                          +5% Final Grade
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">{m.threshold} pts{isElite ? ' — highest achievement' : ''}</p>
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

      {/* Activity feed */}
      <div className="bg-slate-800 rounded-2xl border border-slate-700 p-5">
        <h3 className="font-semibold text-slate-100 mb-4">Points History</h3>
        <div className="space-y-2">
          {events.map((event) => {
            const cat = POINT_CATEGORIES[event.category];
            return (
              <div key={event.id} className="flex items-center gap-3 p-3 bg-slate-900 rounded-xl hover:bg-slate-900/80 transition-colors">
                <span className="text-xl w-8 text-center shrink-0">{cat.emoji}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-100 truncate">{event.label}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className={`text-xs font-medium px-1.5 py-0.5 rounded-full border ${cat.color}`}>
                      {cat.label}
                    </span>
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
      </div>

      {/* Disclaimer */}
      <div className="rounded-2xl border border-slate-600 bg-slate-800/50 p-6">
        <div className="flex items-start gap-3 mb-4">
          <div className="shrink-0 mt-0.5 bg-slate-700 rounded-lg p-1.5">
            <svg className="w-4 h-4 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <div>
            <h4 className="text-sm font-semibold text-slate-100 mb-0.5">Extra Points — Policy & Grading Notice</h4>
            <p className="text-xs text-slate-400">Please read and understand the following before participating</p>
          </div>
        </div>

        <div className="space-y-3 text-sm text-slate-300 leading-relaxed">
          <div className="flex gap-2.5">
            <span className="text-slate-500 mt-0.5 shrink-0">•</span>
            <p>
              <span className="font-semibold text-slate-100">Extra points are voluntary.</span>{' '}
              Participation in any extra-point activity — including Kahoot! games, in-class questions, challenges, or bonus tasks — is entirely optional and will never place a student at a disadvantage for not participating.
            </p>
          </div>
          <div className="flex gap-2.5">
            <span className="text-slate-500 mt-0.5 shrink-0">•</span>
            <p>
              <span className="font-semibold text-slate-100">Points do not replace required work.</span>{' '}
              Earning extra points does not exempt any student from completing official assignments, attending classes, submitting lab work, or taking exams. All course requirements remain mandatory regardless of points accumulated.
            </p>
          </div>
          <div className="flex gap-2.5">
            <span className="text-slate-500 mt-0.5 shrink-0">•</span>
            <p>
              <span className="font-semibold text-slate-100">Points cannot substitute for missing or failing work.</span>{' '}
              Extra points will not be applied to cover missing assignments, unsubmitted deliverables, late penalties, or low exam scores. They exist independently of the official grading record.
            </p>
          </div>
          <div className="flex gap-2.5">
            <span className="text-slate-500 mt-0.5 shrink-0">•</span>
            <p>
              <span className="font-semibold text-slate-100">Points do not map 1-to-1 with grade percentages.</span>{' '}
              One extra point does not equal one percentage point in your final grade. At the end of the course, the total points earned across the class will be reviewed holistically, and an appropriate, proportionate percentage adjustment may be reflected in final grading at the instructor's discretion.
            </p>
          </div>
          <div className="flex gap-2.5">
            <span className="text-slate-500 mt-0.5 shrink-0">•</span>
            <p>
              <span className="font-semibold text-slate-100">Extra points recognize excellence and effort.</span>{' '}
              These points are awarded as a reward for engagement, curiosity, and outstanding contributions to the learning environment — not as a grading mechanism. Students who earn zero extra points are in no way penalized or disadvantaged in their final grade.
            </p>
          </div>
          <div className="flex gap-2.5">
            <span className="text-slate-500 mt-0.5 shrink-0">•</span>
            <p>
              <span className="font-semibold text-slate-100">Elite Defender exception.</span>{' '}
              Any student who reaches the <span className="font-semibold text-yellow-300">🏆 Elite Defender</span> milestone (100 points) by the final class of the semester will be awarded a guaranteed <span className="font-semibold text-yellow-300">+5 percentage points</span> added directly to their final course grade. This is the only milestone that carries a fixed, guaranteed grade benefit.
            </p>
          </div>
        </div>

        {/* Elite Defender highlight box */}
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

        <div className="mt-5 pt-4 border-t border-slate-700 flex items-center gap-2">
          <div className="w-1.5 h-1.5 rounded-full bg-blue-400 shrink-0" />
          <p className="text-xs text-slate-400">
            This policy is set by <span className="text-slate-300 font-medium">Prof. Steve</span> and applies to all course sections. Questions? Use the{' '}
            <span className="text-blue-400 cursor-pointer hover:underline">Help</span> page to send a private message.
          </p>
        </div>
      </div>
    </div>
  );
}
