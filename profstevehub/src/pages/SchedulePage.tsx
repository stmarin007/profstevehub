import { useState, useMemo, useEffect } from 'react';
import { Calendar, Clock, AlertTriangle, Zap, RefreshCw } from 'lucide-react';
import { useAuthStore } from '../store';
import { isToday, formatDate, formatTime, formatDateTime } from '../lib';
import { cn } from '../lib';

type Tab = 'today' | 'week' | 'month' | 'upcoming';
const TABS: { id: Tab; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
  { id: 'upcoming', label: 'All Upcoming' },
];

const TYPE_CONFIG: Record<string, { label: string; color: string }> = {
  class:          { label: 'Class',        color: 'bg-blue-500/20 text-blue-400 border border-blue-500/30' },
  lab:            { label: 'Lab',          color: 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30' },
  assignment:     { label: 'Assignment',   color: 'bg-amber-500/20 text-amber-400 border border-amber-500/30' },
  assessment:     { label: 'Assessment',   color: 'bg-red-500/20 text-red-400 border border-red-500/30' },
  'office-hours': { label: 'Office Hours', color: 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' },
  milestone:      { label: 'Milestone',    color: 'bg-purple-500/20 text-purple-400 border border-purple-500/30' },
  announcement:   { label: 'Announcement', color: 'bg-slate-500/20 text-slate-400 border border-slate-700' },
};

interface ScheduleItem {
  itemId: string;
  sectionId: string;
  type: string;
  title: string;
  startsAt: string;
  dueAt?: string;
  description?: string;
  estimatedMinutes?: number;
  changeStatus?: string;
}

function filterItems(tab: Tab, items: ScheduleItem[]): ScheduleItem[] {
  const now = new Date();
  const startOfDay = new Date(now); startOfDay.setHours(0, 0, 0, 0);
  const endOfToday = new Date(now); endOfToday.setHours(23, 59, 59, 999);
  const endOfWeek  = new Date(now); endOfWeek.setDate(endOfWeek.getDate() + 7);
  const endOfMonth = new Date(now); endOfMonth.setDate(endOfMonth.getDate() + 30);
  return items.filter((item) => {
    const d = new Date(item.startsAt);
    if (tab === 'today')    return d >= startOfDay && d <= endOfToday;
    if (tab === 'week')     return d >= startOfDay && d <= endOfWeek;
    if (tab === 'month')    return d >= startOfDay && d <= endOfMonth;
    return d >= startOfDay;
  }).sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
}

function groupByDate(items: ScheduleItem[]): Map<string, ScheduleItem[]> {
  const map = new Map<string, ScheduleItem[]>();
  items.forEach((item) => {
    const key = formatDate(item.startsAt);
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(item);
  });
  return map;
}

function ScheduleCard({ item }: { item: ScheduleItem }) {
  const cfg = TYPE_CONFIG[item.type] || { label: item.type, color: 'bg-slate-700 text-slate-400' };
  return (
    <div className="rounded-xl bg-slate-800 border border-slate-700 p-4 flex gap-4">
      <div className="shrink-0 w-16 text-right">
        <p className="text-sm font-mono text-slate-300">{formatTime(item.startsAt)}</p>
        {item.estimatedMinutes && (
          <p className="text-xs text-slate-600 mt-0.5 flex items-center gap-0.5 justify-end">
            <Clock className="w-3 h-3" />{item.estimatedMinutes}m
          </p>
        )}
      </div>
      <div className="w-px bg-slate-700 self-stretch" />
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2 mb-1">
          <span className={'text-xs font-medium px-2 py-0.5 rounded-full ' + cfg.color}>{cfg.label}</span>
          {item.changeStatus === 'updated' && (
            <span className="text-xs bg-amber-500/20 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded-full font-medium flex items-center gap-1">
              <Zap className="w-3 h-3" /> UPDATED
            </span>
          )}
          {item.changeStatus === 'important' && (
            <span className="text-xs bg-red-500/20 text-red-400 border border-red-500/30 px-2 py-0.5 rounded-full font-medium flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" /> IMPORTANT
            </span>
          )}
        </div>
        <h3 className="text-slate-100 font-semibold text-sm leading-snug">{item.title}</h3>
        {item.description && <p className="text-slate-400 text-xs mt-1 leading-relaxed">{item.description}</p>}
        {item.dueAt && (
          <p className="text-xs text-slate-500 mt-1.5">Due: <span className="text-slate-400">{formatDateTime(item.dueAt)}</span></p>
        )}
      </div>
    </div>
  );
}

export default function SchedulePage() {
  const { user, activeSection } = useAuthStore();
  const isInstructor = user?.role === 'instructor';
  const sectionId = activeSection?.sectionId ?? '';

  const [allItems, setAllItems] = useState<ScheduleItem[]>([]);
  const [loading, setLoading]   = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>('week');

  async function load() {
    setLoading(true);
    try {
      const url = isInstructor
        ? `/api/instructor/schedule${sectionId ? `?courseId=${sectionId}` : ''}`
        : '/api/student/schedule';
      const r = await fetch(url);
      if (r.ok) setAllItems(await r.json());
    } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [sectionId]);

  const sectionItems = isInstructor && sectionId
    ? allItems.filter((i) => i.sectionId === sectionId)
    : allItems;

  const items  = useMemo(() => filterItems(activeTab, sectionItems), [activeTab, sectionItems]);
  const grouped = useMemo(() => groupByDate(items), [items]);

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-3xl">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Calendar className="w-6 h-6 text-blue-400" />
          <div>
            <h1 className="text-2xl font-bold text-slate-100">Schedule</h1>
            <p className="text-slate-400 text-sm">Upcoming classes, labs, and deadlines</p>
          </div>
        </div>
        <button onClick={load} className="p-2 text-slate-400 hover:text-slate-200 hover:bg-slate-700 rounded-lg transition-colors">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="flex gap-1 bg-slate-800 border border-slate-700 rounded-xl p-1">
        {TABS.map((tab) => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)}
            className={cn('flex-1 text-sm font-medium px-3 py-2 rounded-lg transition-colors',
              activeTab === tab.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-700')}>
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16 text-slate-500">
          <RefreshCw className="w-5 h-5 animate-spin mr-2" /> Loading schedule…
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl bg-slate-800 border border-slate-700 p-12 flex flex-col items-center gap-3 text-center">
          <Calendar className="w-8 h-8 text-slate-600" />
          <p className="text-slate-400 font-medium">No items for this period</p>
          <p className="text-slate-500 text-sm">Check another tab or come back later.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {Array.from(grouped.entries()).map(([date, dayItems]) => (
            <div key={date}>
              <div className="flex items-center gap-3 mb-3">
                <div className={cn('text-xs font-bold px-2.5 py-1 rounded-lg',
                  dayItems.some((i) => isToday(i.startsAt)) ? 'bg-blue-600 text-white' : 'bg-slate-700 text-slate-300')}>
                  {dayItems.some((i) => isToday(i.startsAt)) ? 'TODAY' : date}
                </div>
                <div className="h-px flex-1 bg-slate-700" />
              </div>
              <div className="space-y-2">
                {dayItems.map((item) => <ScheduleCard key={item.itemId} item={item} />)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
