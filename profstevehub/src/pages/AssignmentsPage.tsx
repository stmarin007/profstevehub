import { useState } from 'react';
import { ClipboardList, ExternalLink, ChevronDown, ChevronUp, Lock, Info } from 'lucide-react';
import { cn } from '../lib';

interface Assignment {
  id: string;
  number: number;
  title: string;
  status: 'not-submitted' | 'not-started' | 'locked';
  daysUntilDue: number | null;
  description: string;
  points: number;
}

const ASSIGNMENTS: Assignment[] = [
  {
    id: 'a1',
    number: 1,
    title: 'Scope & Rules of Engagement',
    status: 'not-submitted',
    daysUntilDue: 4,
    description: 'Draft a professional Rules of Engagement document for a simulated penetration testing engagement. Your document must include authorization scope, testing boundaries, communication protocols, and emergency contact procedures.',
    points: 100,
  },
  {
    id: 'a2',
    number: 2,
    title: 'Reconnaissance Report',
    status: 'not-started',
    daysUntilDue: 12,
    description: 'Perform passive OSINT reconnaissance on the designated target domain using tools covered in Module 2. Document all discovered assets, infrastructure details, and potential attack vectors in a structured report.',
    points: 150,
  },
  {
    id: 'a3',
    number: 3,
    title: 'Vulnerability Assessment',
    status: 'locked',
    daysUntilDue: null,
    description: 'Conduct a full vulnerability assessment of the provided lab environment using industry-standard tools and methodologies. This assignment will be published after Module 3 is complete.',
    points: 200,
  },
];

const STATUS_CONFIG = {
  'not-submitted': { label: 'Not Submitted', color: 'bg-amber-500/20 text-amber-400 border border-amber-500/30' },
  'not-started': { label: 'Not Started', color: 'bg-slate-600/20 text-slate-400 border border-slate-700' },
  locked: { label: 'Locked', color: 'bg-slate-700/30 text-slate-500 border border-slate-700' },
};

function dueDateColor(days: number | null): string {
  if (days === null) return 'text-slate-500';
  if (days <= 2) return 'text-red-400';
  if (days <= 5) return 'text-amber-400';
  return 'text-emerald-400';
}

function AssignmentCard({ assignment }: { assignment: Assignment }) {
  const [expanded, setExpanded] = useState(false);
  const statusCfg = STATUS_CONFIG[assignment.status];
  const isLocked = assignment.status === 'locked';

  return (
    <div className={cn('rounded-xl bg-slate-800 border border-slate-700 overflow-hidden', isLocked && 'opacity-70')}>
      <div className="p-5">
        <div className="flex items-start gap-4">
          <div className={cn('shrink-0 w-9 h-9 rounded-lg flex items-center justify-center text-sm font-bold',
            isLocked ? 'bg-slate-700 text-slate-500' : 'bg-blue-600/20 text-blue-400')}>
            {isLocked ? <Lock className="w-4 h-4" /> : assignment.number}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className={"text-xs font-medium px-2 py-0.5 rounded-full " + statusCfg.color}>{statusCfg.label}</span>
              {assignment.daysUntilDue !== null && (
                <span className={"text-xs font-semibold " + dueDateColor(assignment.daysUntilDue)}>
                  {assignment.daysUntilDue === 0 ? 'Due today' :
                   assignment.daysUntilDue === 1 ? 'Due tomorrow' :
                   "Due in " + assignment.daysUntilDue + " days"}
                </span>
              )}
            </div>
            <h3 className="text-slate-100 font-semibold text-base leading-snug">Assignment #{assignment.number}: {assignment.title}</h3>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-xs text-slate-500">{assignment.points} points</span>
            </div>
          </div>
        </div>

        {expanded && (
          <div className="mt-4 pl-13">
            <p className="text-slate-300 text-sm leading-relaxed">{assignment.description}</p>
          </div>
        )}

        <div className="flex items-center gap-3 mt-4">
          <button disabled={isLocked}
            className={cn('flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-colors',
              isLocked ? 'bg-slate-700 text-slate-500 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-500 text-white')}>
            <ExternalLink className="w-4 h-4" />Submit on Canvas
          </button>
          <button onClick={() => setExpanded(!expanded)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-slate-700 hover:bg-slate-600 text-slate-300 transition-colors">
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            {expanded ? 'Hide Details' : 'View Details'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AssignmentsPage() {
  return (
    <div className="p-4 md:p-6 space-y-6 max-w-3xl">
      <div className="flex items-center gap-3">
        <ClipboardList className="w-6 h-6 text-amber-400" />
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Assignments</h1>
          <p className="text-slate-400 text-sm">Course deliverables and submission status</p>
        </div>
      </div>

      <div className="rounded-xl bg-slate-800/50 border border-slate-700 p-4 flex items-start gap-3">
        <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
        <p className="text-slate-400 text-sm">
          Official submissions are handled through <span className="text-blue-400 font-medium">Canvas</span>. Deadlines shown here reflect the course schedule.
        </p>
      </div>

      <div className="space-y-4">
        {ASSIGNMENTS.map(a => <AssignmentCard key={a.id} assignment={a} />)}
      </div>
    </div>
  );
}
