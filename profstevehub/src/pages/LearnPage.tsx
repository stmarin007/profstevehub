
import { BookOpen, CheckCircle2, Lock, ChevronRight } from 'lucide-react';
import { MOCK_MODULES, type Module } from '../mock-data';
import { useAuthStore } from '../store';
import { cn } from '../lib';


const PHASE_CONFIG: Record<Module["phase"], { label: string; color: string }> = {
  explore: { label: 'Explore', color: 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30' },
  learn: { label: 'Learn', color: 'bg-blue-500/20 text-blue-400 border border-blue-500/30' },
  practice: { label: 'Practice', color: 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30' },
  build: { label: 'Build', color: 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' },
  reflect: { label: 'Reflect', color: 'bg-purple-500/20 text-purple-400 border border-purple-500/30' },
};

type ModuleStatus = 'completed' | 'in-progress' | 'available' | 'locked';
function getStatus(m: Module): ModuleStatus {
  if (m.locked) return 'locked';
  if (m.completed === m.lessonCount) return 'completed';
  if (m.completed > 0) return 'in-progress';
  return 'available';
}

function ModuleCard({ module }: { module: Module }) {
  const status = getStatus(module);
  const phaseCfg = PHASE_CONFIG[module.phase];
  const pct = module.lessonCount > 0 ? Math.round((module.completed / module.lessonCount) * 100) : 0;
  return (
    <div className={cn('rounded-xl bg-slate-800 border p-5 transition-all',
      status === 'locked' ? 'border-slate-800 opacity-60' : 'border-slate-700 hover:border-slate-600')}>
      <div className="flex items-start gap-4">
        <div className={cn('shrink-0 w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold',
          status === 'completed' ? 'bg-emerald-600/20 text-emerald-400' :
          status === 'in-progress' ? 'bg-blue-600/20 text-blue-400' :
          status === 'locked' ? 'bg-slate-700 text-slate-500' : 'bg-slate-700 text-slate-300')}>
          {status === 'completed' ? <CheckCircle2 className="w-5 h-5" /> : module.number}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className={"text-xs font-medium px-2 py-0.5 rounded-full " + phaseCfg.color}>{phaseCfg.label}</span>
            {status === 'completed' && <span className="text-xs bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded-full font-medium">Complete</span>}
            {status === 'in-progress' && <span className="text-xs bg-blue-500/20 text-blue-400 border border-blue-500/30 px-2 py-0.5 rounded-full font-medium">In Progress</span>}
          </div>
          <h3 className="text-slate-100 font-semibold text-base leading-snug">Module {module.number}: {module.title}</h3>
          <p className="text-slate-400 text-sm mt-1 leading-relaxed">{module.description}</p>
          <div className="mt-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{module.completed}/{module.lessonCount} lessons</span>
              {!module.locked && <span>{pct}%</span>}
            </div>
            <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
              <div className={cn('h-full rounded-full transition-all', status === 'completed' ? 'bg-emerald-500' : 'bg-blue-500')} style={{ width: pct + "%" }} />
            </div>
          </div>
        </div>
        <div className="shrink-0">
          {status === 'locked' ? (
            <div className="w-9 h-9 rounded-lg bg-slate-700 flex items-center justify-center">
              <Lock className="w-4 h-4 text-slate-500" />
            </div>
          ) : (
            <button className={cn('flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
              status === 'completed' ? 'bg-slate-700 hover:bg-slate-600 text-slate-300' : 'bg-blue-600 hover:bg-blue-500 text-white')}>
              {status === 'completed' ? 'Review' : status === 'in-progress' ? 'Continue' : 'Start'}
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LearnPage() {
  const { activeSection } = useAuthStore();
  const sectionId = activeSection?.sectionId ?? '';
  const modules = MOCK_MODULES.filter((m) => m.sectionId === sectionId);
  const totalModules = modules.length;
  const startedModules = modules.filter(m => m.completed > 0).length;
  const completedModules = modules.filter(m => m.completed === m.lessonCount && !m.locked).length;
  const totalLessons = modules.reduce((sum, m) => sum + m.lessonCount, 0);

  const completedLessons = modules.reduce((sum, m) => sum + m.completed, 0);
  const overallPct = Math.round(totalLessons > 0 ? (completedLessons / totalLessons) * 100 : 0);
  const phases = Array.from(new Set(modules.map(m => m.phase)));
  return (
    <div className="p-4 md:p-6 space-y-6 max-w-3xl">
      <div>
        <div className="flex items-center gap-3 mb-1">
          <BookOpen className="w-6 h-6 text-blue-400" />
          <h1 className="text-2xl font-bold text-slate-100">Learn</h1>
        </div>
        <p className="text-slate-400 text-sm">{startedModules}/{totalModules} modules started &middot; {completedLessons}/{totalLessons} lessons complete</p>
      </div>
      <div className="rounded-xl bg-slate-800 border border-slate-700 p-4 space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-300 font-medium">Course Progress</span>
          <span className="text-slate-400">{overallPct}%</span>
        </div>
        <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
          <div className="h-full bg-blue-500 rounded-full transition-all" style={{ width: overallPct + "%" }} />
        </div>
        <div className="flex gap-4 pt-1">
          <span className="text-xs text-emerald-400">{completedModules} completed</span>
          <span className="text-xs text-blue-400">{startedModules - completedModules} in progress</span>
          <span className="text-xs text-slate-500">{totalModules - startedModules} not started</span>
        </div>
      </div>
      {phases.map(phase => {
        const phaseModules = modules.filter(m => m.phase === phase);

        const phaseCfg = PHASE_CONFIG[phase];
        return (
          <div key={phase}>
            <div className="flex items-center gap-3 mb-3">
              <span className={"text-xs font-bold px-2.5 py-1 rounded-lg " + phaseCfg.color}>{phaseCfg.label.toUpperCase()}</span>
              <div className="h-px flex-1 bg-slate-700" />
            </div>
            <div className="space-y-3">
              {phaseModules.map(module => <ModuleCard key={module.moduleId} module={module} />)}
            </div>
          </div>
        );
      })}
    </div>
  );
}
