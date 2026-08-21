import { MOCK_MODULES } from '../mock-data';
import { useAuthStore } from '../store';
import { useScheduleStore, useAnnouncementStore } from '../stores';
import { formatDate, formatTime, isToday, daysUntil } from '../lib';
import { BookOpen, Calendar, ChevronRight, Bell, Clock, AlertTriangle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

const typeColors: Record<string, string> = {
  class: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
  lab: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
  assignment: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  assessment: 'bg-red-500/20 text-red-300 border-red-500/30',
  'office-hours': 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  milestone: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
};

export default function HomePage() {
  const { user, activeSection } = useAuthStore();
  const navigate = useNavigate();
  const sectionId = activeSection?.sectionId ?? '';
  const { items: allSchedule } = useScheduleStore();
  const { items: allAnnouncements } = useAnnouncementStore();
  // Scope everything to the active course
  const scheduleItems = allSchedule.filter((s) => s.sectionId === sectionId);
  const announcements = allAnnouncements.filter((a) => a.sectionId === sectionId);
  const todayItems = scheduleItems.filter((s) => isToday(s.startsAt));
  const dueSoon = scheduleItems.filter((s) => s.dueAt && daysUntil(s.dueAt) >= 0 && daysUntil(s.dueAt) <= 7);
  const sectionModules = MOCK_MODULES.filter((m) => m.sectionId === sectionId);
  const currentModule = sectionModules.find((m) => m.completed > 0 && m.completed < m.lessonCount);
  const progress = currentModule ? Math.round((currentModule.completed / currentModule.lessonCount) * 100) : 0;


  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-100">{greeting()}, <span className="font-mono text-cyan-400">{user?.username}</span></h1>
        <div className="flex items-center gap-2 mt-1">
          <span className="text-xs bg-blue-600/20 text-blue-300 border border-blue-500/30 px-2 py-0.5 rounded-full font-medium">{activeSection?.courseCode}</span>
          <span className="text-slate-400 text-sm">{activeSection?.title} — {activeSection?.term}</span>
        </div>
      </div>

      {/* Continue Learning */}
      {currentModule && (
        <div className="bg-gradient-to-br from-blue-600/20 to-slate-800 rounded-2xl border border-blue-500/30 p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <p className="text-xs text-blue-300 font-semibold uppercase tracking-wider mb-1">Continue Learning</p>
              <h2 className="text-lg font-bold text-slate-100 mb-1">Module {currentModule.number}: {currentModule.title}</h2>
              <p className="text-sm text-slate-400 mb-3">{currentModule.completed} of {currentModule.lessonCount} lessons complete</p>
              <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden mb-3">
                <div className="h-full bg-blue-500 rounded-full transition-all" style={{ width: `${progress}%` }} />
              </div>
              <button onClick={() => navigate('/learn')} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors">
                Continue <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <div className="hidden sm:flex bg-blue-600/20 rounded-xl p-3">
              <BookOpen className="w-8 h-8 text-blue-400" />
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Today */}
        <div className="bg-slate-800 rounded-2xl border border-slate-700 p-5">
          <div className="flex items-center gap-2 mb-4">
            <Calendar className="w-4 h-4 text-slate-400" />
            <h3 className="font-semibold text-slate-100">Today</h3>
            <span className="ml-auto text-xs text-slate-500">{new Date().toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}</span>
          </div>
          {todayItems.length === 0 ? (
            <p className="text-slate-500 text-sm text-center py-4">Nothing scheduled for today</p>
          ) : (
            <div className="space-y-2">
              {todayItems.map((item) => (
                <div key={item.itemId} className="flex items-center gap-3 p-3 bg-slate-900 rounded-xl">
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full border ${typeColors[item.type] || 'bg-slate-700 text-slate-300'}`}>
                    {item.type}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-100 truncate">{item.title}</p>
                    <p className="text-xs text-slate-400">{formatTime(item.startsAt)}{item.estimatedMinutes ? ` · ${item.estimatedMinutes}min` : ''}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Due Soon */}
        <div className="bg-slate-800 rounded-2xl border border-slate-700 p-5">
          <div className="flex items-center gap-2 mb-4">
            <Clock className="w-4 h-4 text-slate-400" />
            <h3 className="font-semibold text-slate-100">Due Soon</h3>
          </div>
          {dueSoon.length === 0 ? (
            <p className="text-slate-500 text-sm text-center py-4">Nothing due in the next 7 days</p>
          ) : (
            <div className="space-y-2">
              {dueSoon.map((item) => {
                const days = daysUntil(item.dueAt!);
                return (
                  <div key={item.itemId} className="flex items-center gap-3 p-3 bg-slate-900 rounded-xl">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-100 truncate">{item.title}</p>
                      <p className="text-xs text-slate-400">Due {formatDate(item.dueAt!)}</p>
                    </div>
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${days <= 1 ? 'bg-red-500/20 text-red-300' : days <= 3 ? 'bg-amber-500/20 text-amber-300' : 'bg-slate-700 text-slate-300'}`}>
                      {days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `${days}d`}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Announcements */}
      <div className="bg-slate-800 rounded-2xl border border-slate-700 p-5">
        <div className="flex items-center gap-2 mb-4">
          <Bell className="w-4 h-4 text-slate-400" />
          <h3 className="font-semibold text-slate-100">Announcements</h3>
        </div>
        <div className="space-y-3">
          {announcements.map((a) => (
            <div key={a.id} className={`p-4 rounded-xl border ${a.importance === 'warning' ? 'bg-amber-500/10 border-amber-500/30' : a.importance === 'critical' ? 'bg-red-500/10 border-red-500/30' : 'bg-slate-900 border-slate-700'}`}>
              <div className="flex items-start gap-2">
                {a.importance !== 'info' && <AlertTriangle className={`w-4 h-4 mt-0.5 shrink-0 ${a.importance === 'warning' ? 'text-amber-400' : 'text-red-400'}`} />}
                <div>
                  <p className="text-sm font-semibold text-slate-100">{a.title}</p>
                  <p className="text-sm text-slate-400 mt-0.5">{a.body}</p>
                  <p className="text-xs text-slate-500 mt-1.5">{formatDate(a.publishAt)}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
