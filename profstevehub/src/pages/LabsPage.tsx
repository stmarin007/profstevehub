import { FlaskConical, AlertTriangle, ExternalLink, FileText, CheckCircle2, Clock, Lock } from 'lucide-react';

interface Lab {
  id: string;
  number: string;
  title: string;
  status: 'completed' | 'in-progress' | 'locked';
  objectives: string[];
  prerequisites: string;
  estimatedMinutes: number;
  safetyNotice?: string;
}

const LABS: Lab[] = [
  {
    id: 'lab-1-1',
    number: '1.1',
    title: 'Legal and Ethical Framework Review',
    status: 'completed',
    objectives: [
      'Identify applicable laws governing penetration testing (CFAA, ECPA)',
      'Draft a basic Rules of Engagement (RoE) document',
      'Analyze a sample engagement contract for legal red flags',
    ],
    prerequisites: 'None — introductory lab',
    estimatedMinutes: 45,
  },
  {
    id: 'lab-2-1',
    number: '2.1',
    title: 'Passive OSINT with Maltego',
    status: 'in-progress',
    objectives: [
      'Install and configure Maltego CE on Kali Linux',
      'Perform passive reconnaissance on a target domain using transforms',
      'Map discovered infrastructure and export a findings report',
    ],
    prerequisites: 'Module 1 complete, Kali Linux VM running',
    estimatedMinutes: 60,
    safetyNotice: 'Passive OSINT only. Do NOT actively probe targets. All exercises use designated lab domains.',
  },
  {
    id: 'lab-3-1',
    number: '3.1',
    title: 'Nmap Deep Dive',
    status: 'locked',
    objectives: [
      'Execute stealth, version, and OS detection scans using Nmap',
      'Interpret scan output to identify open services and potential vulnerabilities',
      'Compare scan profiles and document findings in a professional format',
    ],
    prerequisites: 'Lab 2.1 complete, Module 3 unlocked',
    estimatedMinutes: 90,
    safetyNotice: 'Active scanning within authorized lab network only. Scanning external targets without authorization is illegal.',
  },
];

const STATUS_CONFIG = {
  completed: { label: 'Completed', color: 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30', icon: CheckCircle2 },
  'in-progress': { label: 'In Progress', color: 'bg-blue-500/20 text-blue-400 border border-blue-500/30', icon: FlaskConical },
  locked: { label: 'Locked', color: 'bg-slate-600/20 text-slate-500 border border-slate-700', icon: Lock },
};

export default function LabsPage() {
  return (
    <div className="p-4 md:p-6 space-y-6 max-w-3xl">
      <div className="flex items-center gap-3">
        <FlaskConical className="w-6 h-6 text-cyan-400" />
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Labs</h1>
          <p className="text-slate-400 text-sm">Hands-on penetration testing exercises</p>
        </div>
      </div>

      <div className="rounded-xl bg-slate-800/50 border border-slate-700 p-4 flex items-start gap-3">
        <FileText className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
        <p className="text-slate-400 text-sm">
          Lab environments are provided by your course lab provider. Access through the links below or via Canvas.
          Contact Prof. Steve if you encounter access issues.
        </p>
      </div>

      <div className="space-y-4">
        {LABS.map(lab => {
          const statusCfg = STATUS_CONFIG[lab.status];
          const StatusIcon = statusCfg.icon;
          const isLocked = lab.status === 'locked';
          return (
            <div key={lab.id} className={"rounded-xl bg-slate-800 border border-slate-700 p-5 space-y-4" + (isLocked ? ' opacity-70' : '')}>
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span className="font-mono text-xs text-cyan-400 bg-cyan-500/10 border border-cyan-500/20 px-2 py-0.5 rounded">Lab {lab.number}</span>
                    <span className={"text-xs font-medium px-2 py-0.5 rounded-full flex items-center gap-1 " + statusCfg.color}>
                      <StatusIcon className="w-3 h-3" />{statusCfg.label}
                    </span>
                  </div>
                  <h2 className="text-slate-100 font-semibold text-lg leading-snug">{lab.title}</h2>
                </div>
                <div className="shrink-0 flex items-center gap-1 text-slate-500 text-xs">
                  <Clock className="w-3.5 h-3.5" />{lab.estimatedMinutes} min
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Objectives</p>
                <ul className="space-y-1.5">
                  {lab.objectives.map((obj, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-slate-300">
                      <span className="shrink-0 text-cyan-500 mt-0.5">\u2022</span>{obj}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex items-center gap-2 text-sm">
                <span className="text-slate-500 text-xs">Prerequisites:</span>
                <span className="text-slate-300 text-xs">{lab.prerequisites}</span>
              </div>

              {lab.safetyNotice && (
                <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-3 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <p className="text-amber-300 text-xs leading-relaxed">{lab.safetyNotice}</p>
                </div>
              )}

              <div className="flex items-center gap-3 pt-1">
                <button disabled={isLocked}
                  className={"flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-colors " + (isLocked ? 'bg-slate-700 text-slate-500 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-500 text-white')}>
                  {isLocked ? <Lock className="w-4 h-4" /> : <ExternalLink className="w-4 h-4" />}
                  {isLocked ? 'Locked' : 'Open Lab'}
                </button>
                <button disabled={isLocked}
                  className={"flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-colors " + (isLocked ? 'bg-slate-800 text-slate-600 cursor-not-allowed' : 'bg-slate-700 hover:bg-slate-600 text-slate-100')}>
                  <FileText className="w-4 h-4" />
                  View Instructions
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
