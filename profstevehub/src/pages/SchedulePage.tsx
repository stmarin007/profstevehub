import { useEffect, useState } from 'react';
import { Calendar, Clock, ClipboardList, FileQuestion, RefreshCw } from 'lucide-react';
import { useAuthStore } from '../store';
import InstructorCourseTabs from '../components/InstructorCourseTabs';

interface ScheduleItem {
  id: string;
  type: 'event' | 'assignment' | 'quiz';
  title: string;
  date: string;
  endDate?: string | null;
  description?: string;
  categoryName?: string;
}

function typeConfig(type: string) {
  if (type === 'event')      return { icon: Calendar,       color: 'text-blue-400',   bg: 'bg-blue-500/10 border-blue-500/30',   label: 'Event'      };
  if (type === 'assignment') return { icon: ClipboardList,  color: 'text-amber-400',  bg: 'bg-amber-500/10 border-amber-500/30', label: 'Assignment' };
  if (type === 'quiz')       return { icon: FileQuestion,   color: 'text-violet-400', bg: 'bg-violet-500/10 border-violet-500/30', label: 'Quiz'     };
  return                            { icon: Calendar,       color: 'text-slate-400',  bg: 'bg-slate-800 border-slate-700',        label: type         };
}

function fmt(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { weekday:'short', month:'short', day:'numeric', hour:'2-digit', minute:'2-digit' });
}

function groupByWeek(items: ScheduleItem[]): { label: string; items: ScheduleItem[] }[] {
  const map = new Map<string, ScheduleItem[]>();
  for (const it of items) {
    const d = new Date(it.date);
    const start = new Date(d); start.setDate(d.getDate() - d.getDay());
    const key = start.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(it);
  }
  return Array.from(map.entries()).map(([label, items]) => ({ label, items }));
}

export default function SchedulePage() {
  const { user, activeSection, instructorView } = useAuthStore();
  const isInstructor = user?.role === 'instructor';

  const courseId = isInstructor
    ? (instructorView === 'all' ? 'sec-cy1-f26' : instructorView)
    : (activeSection?.sectionId ?? '');

  const [items, setItems]   = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]   = useState('');

  async function load(cId: string) {
    if (!cId) { setLoading(false); return; }
    setLoading(true); setError('');
    try {
      const r = await fetch(`/api/student/schedule?courseId=${cId}`);
      if (r.ok) { const d = await r.json(); setItems(d.items ?? []); }
      else setError('Failed to load schedule.');
    } catch { setError('Network error.'); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(courseId); }, [courseId]);

  const weeks = groupByWeek(items);
  const now = new Date().toISOString();
  const upcoming = items.filter(i => i.date >= now);
  const past     = items.filter(i => i.date < now);

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-3xl">
      {isInstructor && <InstructorCourseTabs />}

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Calendar className="w-6 h-6 text-blue-400" />
          <div>
            <h1 className="text-2xl font-bold text-slate-100">Schedule</h1>
            <p className="text-slate-400 text-sm">{items.length} items · {upcoming.length} upcoming, {past.length} past</p>
          </div>
        </div>
        <button onClick={() => load(courseId)} className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <RefreshCw className="w-6 h-6 animate-spin text-blue-400 mr-2" />
          <span className="text-slate-400">Loading schedule…</span>
        </div>
      ) : error ? (
        <div className="bg-slate-800 border border-red-800/30 rounded-2xl p-8 text-center">
          <p className="text-red-400">{error}</p>
        </div>
      ) : items.length === 0 ? (
        <div className="bg-slate-800 border border-slate-700 rounded-2xl p-12 text-center space-y-3">
          <Calendar className="w-10 h-10 text-slate-600 mx-auto" />
          <p className="text-slate-400 font-medium">No schedule items yet</p>
          <p className="text-slate-600 text-sm">Events, assignment due dates, and quiz windows will appear here.</p>
        </div>
      ) : (
        <div className="space-y-8">
          {weeks.map(({ label, items: weekItems }) => (
            <div key={label}>
              <div className="flex items-center gap-3 mb-3">
                <div className="h-px flex-1 bg-slate-700" />
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Week of {label}</span>
                <div className="h-px flex-1 bg-slate-700" />
              </div>
              <div className="space-y-2">
                {weekItems.map(it => {
                  const cfg = typeConfig(it.type);
                  const Icon = cfg.icon;
                  const isPast = it.date < now;
                  return (
                    <div key={it.id} className={`flex items-start gap-3 p-3.5 rounded-xl border ${cfg.bg} ${isPast ? 'opacity-50' : ''}`}>
                      <div className={`mt-0.5 flex-shrink-0 w-7 h-7 rounded-lg flex items-center justify-center ${cfg.bg}`}>
                        <Icon className={`w-3.5 h-3.5 ${cfg.color}`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className={`font-semibold text-sm text-slate-100 ${isPast ? 'line-through text-slate-500' : ''}`}>{it.title}</p>
                          <span className={`text-xs px-1.5 py-0.5 rounded border ${cfg.bg} ${cfg.color} font-medium`}>{cfg.label}</span>
                          {it.categoryName && <span className="text-xs text-slate-500">{it.categoryName}</span>}
                        </div>
                        <div className="flex items-center gap-1 mt-1">
                          <Clock className="w-3 h-3 text-slate-500" />
                          <span className="text-xs text-slate-400">{fmt(it.date)}</span>
                          {it.endDate && <><span className="text-slate-600 text-xs">→</span><span className="text-xs text-slate-400">{fmt(it.endDate)}</span></>}
                        </div>
                        {it.description && <p className="text-xs text-slate-500 mt-1 line-clamp-1">{it.description}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
