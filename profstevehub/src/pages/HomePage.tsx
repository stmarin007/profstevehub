import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store';
import { formatDate, formatTime, isToday, daysUntil } from '../lib';
import { Calendar, Bell, Clock, AlertTriangle, RefreshCw, ExternalLink } from 'lucide-react';
import AttendanceCard, { ATTENDANCE_COURSE_IDS } from '../components/AttendanceCard';
import LiveQuestionCard, { LIVE_Q_COURSE_IDS } from '../components/LiveQuestionCard';
import PizzaCard from '../components/PizzaCard';

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

const typeColors: Record<string, string> = {
  class:          'bg-blue-500/20 text-blue-300 border-blue-500/30',
  lab:            'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
  assignment:     'bg-amber-500/20 text-amber-300 border-amber-500/30',
  assessment:     'bg-red-500/20 text-red-300 border-red-500/30',
  'office-hours': 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  milestone:      'bg-purple-500/20 text-purple-300 border-purple-500/30',
};

interface ScheduleItem {
  // Fields returned by student/schedule and instructor/schedule
  id?: string;
  itemId?: string;       // legacy instructor endpoint field
  type: string;          // 'event' | 'assignment' | 'quiz' | 'class' etc
  title: string;
  date?: string;         // student endpoint: primary date field
  startsAt?: string;     // instructor/legacy endpoint
  dueAt?: string;        // instructor/legacy endpoint
  endDate?: string;
  description?: string;
  categoryName?: string;
  sectionId?: string;
  estimatedMinutes?: number;
  submitted?: boolean;   // for quiz items — hide Launch if already submitted
  submittedAt?: string;  // ISO date when submitted
  availableFrom?: string; // for quiz items — when the quiz opens (used for Today check)
}

interface Announcement {
  id: string;
  sectionId: string;
  title: string;
  body: string;
  importance: string;
  publishAt: string;
}

export default function HomePage() {
  const { user, activeSection, instructorView } = useAuthStore();
  const navigate = useNavigate();
  const isInstructor = user?.role === 'instructor';
  // For students use activeSection; for instructors use instructorView
  const sectionId = isInstructor ? instructorView : (activeSection?.sectionId ?? '');

  const COURSE_NAMES: Record<string, string> = {
    'sec-cy1-f26': 'CYBR 4310 — Penetration Testing',
    'sec-ns1-f26': 'ITSY 2301 — Firewalls and Network Security',
    'sec-os1-f26': 'ITSY 1371 — OSINT and Introductory Security Analysis',
  };
  const ALL_COURSE_IDS = ['sec-cy1-f26', 'sec-ns1-f26', 'sec-os1-f26'];

  // Navigate student to the correct page when they click Launch on a home card
  function launchItem(item: ScheduleItem) {
    const type = item.type?.toLowerCase();
    const itemId = item.id ?? item.itemId ?? '';
    if (type === 'quiz') {
      navigate(itemId ? `/quizzes?quizId=${itemId}` : '/quizzes');
    } else if (type === 'assignment' || type === 'lab') {
      navigate('/assignments');
    } else if (type === 'event' || type === 'class' || type === 'office-hours') {
      navigate('/schedule');
    } else {
      navigate('/assignments');
    }
  }

  const [scheduleItems, setScheduleItems] = useState<ScheduleItem[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loadingSched, setLoadingSched]   = useState(true);
  const [loadingAnn, setLoadingAnn]       = useState(true);
  const [onlineStudents, setOnlineStudents] = useState<{email:string;firstName:string;lastName:string}[]>([]);

  async function loadOnlineStudents() {
    if (!isInstructor) return;
    try {
      const ids = instructorView === 'all' ? ALL_COURSE_IDS : (instructorView ? [instructorView] : []);
      if (ids.length === 0) return;
      const responses = await Promise.all(ids.map(cid =>
        fetch(`/api/instructor/online-students?courseId=${cid}`).then(r => r.ok ? r.json() : { students: [] })
      ));
      const seen = new Set<string>();
      const merged: {email:string;firstName:string;lastName:string}[] = [];
      for (const d of responses) {
        for (const s of (d.students ?? [])) {
          if (!seen.has(s.email)) { seen.add(s.email); merged.push(s); }
        }
      }
      setOnlineStudents(merged);
    } catch {}
  }

  async function loadSchedule() {
    setLoadingSched(true);
    try {
      if (isInstructor) {
        // For instructors: aggregate schedule events + assignments + quizzes per course
        const ids = instructorView === 'all' ? ALL_COURSE_IDS : [instructorView];
        const results = await Promise.all(ids.map(async (id) => {
          const [schedR, assignR, quizR] = await Promise.all([
            fetch(`/api/instructor/schedule?courseId=${id}`),
            fetch(`/api/instructor/assignments?courseId=${id}`),
            fetch(`/api/instructor/quizzes?courseId=${id}`),
          ]);

          // Calendar events (startsAt / dueAt fields)
          const schedItems: ScheduleItem[] = schedR.ok
            ? (await schedR.json() as any[]).map((e: any) => ({
                id: e.itemId, itemId: e.itemId, sectionId: e.sectionId ?? id,
                type: e.type, title: e.title, date: e.startsAt, dueAt: e.dueAt,
              }))
            : [];

          // Assignments (dueDate field)
          const assignData = assignR.ok ? await assignR.json() : {};
          const assignItems: ScheduleItem[] = (assignData.assignments ?? []).map((a: any) => ({
            id: a.id, type: a.type ?? 'assignment', title: a.title,
            date: a.dueDate, sectionId: id,
          }));

          // Quizzes (availableTo = close/due date)
          const quizData = quizR.ok ? await quizR.json() : {};
          const quizItems: ScheduleItem[] = (quizData.quizzes ?? []).map((q: any) => ({
            id: q.quizId, type: 'quiz', title: q.title,
            date: q.availableTo, sectionId: id,
            submitted: q.submitted ?? false,
            submittedAt: q.submittedAt ?? null,
          }));

          return [...schedItems, ...assignItems, ...quizItems];
        }));
        setScheduleItems(results.flat());
      } else {
        const [schedR, quizR] = await Promise.all([
          fetch(`/api/student/schedule${sectionId ? `?courseId=${sectionId}` : ''}`),
          fetch(`/api/student/quizzes${sectionId ? `?courseId=${sectionId}` : ''}`),
        ]);

        let schedItems: ScheduleItem[] = [];
        if (schedR.ok) {
          const data = await schedR.json();
          const raw: ScheduleItem[] = Array.isArray(data) ? data : (data.items ?? []);
          // Exclude any quiz-type entries — quizzes are fetched separately with submission status
          schedItems = raw.filter((s: ScheduleItem) => s.type !== 'quiz');
        }

        let quizItems: ScheduleItem[] = [];
        if (quizR.ok) {
          const quizData = await quizR.json();
          quizItems = (quizData.quizzes ?? [])
            .map((q: any) => ({
              id: q.quizId, type: 'quiz', title: q.title,
              date: q.availableTo, sectionId: q.courseId,
              availableFrom: q.availableFrom,
              submitted: q.submitted ?? false,
              submittedAt: q.submittedAt ?? null,
            }))
            .sort((a: ScheduleItem, b: ScheduleItem) => {
              // Natural sort: extract the number from "Quiz 1", "Quiz 2" etc.
              const aNum = parseInt(a.title.match(/\d+/)?.[0] ?? '0', 10);
              const bNum = parseInt(b.title.match(/\d+/)?.[0] ?? '0', 10);
              if (aNum !== bNum) return aNum - bNum;
              return a.title.localeCompare(b.title);
            });
        }

        setScheduleItems([...schedItems, ...quizItems]);
      }
    } finally { setLoadingSched(false); }
  }

  async function loadAnnouncements() {
    setLoadingAnn(true);
    try {
      if (isInstructor) {
        const ids = instructorView === 'all' ? ALL_COURSE_IDS : [instructorView];
        const results = await Promise.all(ids.map(async (id) => {
          const r = await fetch(`/api/instructor/announcements?courseId=${id}`);
          if (!r.ok) return [];
          const data = await r.json();
          return Array.isArray(data) ? data : (data.announcements ?? []);
        }));
        setAnnouncements(results.flat());
      } else {
        const url = sectionId ? `/api/student/announcements?courseId=${sectionId}` : '/api/student/announcements';
        const r = await fetch(url);
        if (r.ok) {
          const data = await r.json();
          setAnnouncements(Array.isArray(data) ? data : (data.announcements ?? []));
        }
      }
    } finally { setLoadingAnn(false); }
  }

  useEffect(() => {
    loadSchedule();
    loadAnnouncements();
  }, [sectionId]);

  useEffect(() => {
    if (!isInstructor) return;
    loadOnlineStudents();
    const id = setInterval(loadOnlineStudents, 15000);
    return () => clearInterval(id);
  }, [isInstructor, instructorView]);

  // Helper: get the primary date from an item regardless of API shape
  const itemDate = (s: ScheduleItem) => s.date ?? s.startsAt ?? '';
  const itemDue  = (s: ScheduleItem) => s.date ?? s.dueAt ?? '';

  const todayItems = scheduleItems.filter((s) =>
    isToday(itemDate(s)) ||
    // Also show quizzes that OPEN today even if they close later
    (s.type === 'quiz' && !!s.availableFrom && isToday(s.availableFrom))
  );
  const dueSoon    = scheduleItems.filter((s) => {
    const d = itemDue(s);
    return !!d && daysUntil(d) >= 0 && daysUntil(d) <= 7;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">
            {greeting()}, <span className="text-cyan-400">{user?.firstName} {user?.lastName}</span>
          </h1>
          <div className="flex items-center gap-2 mt-1">
            {isInstructor ? (
              instructorView === 'all' ? (
                <span className="text-slate-400 text-sm">All Courses</span>
              ) : (
                <span className="text-slate-400 text-sm">{COURSE_NAMES[instructorView] ?? instructorView}</span>
              )
            ) : (
              <>
                <span className="text-xs bg-blue-600/20 text-blue-300 border border-blue-500/30 px-2 py-0.5 rounded-full font-medium">
                  {activeSection?.courseCode}
                </span>
                <span className="text-slate-400 text-sm">{activeSection?.title} — {activeSection?.term}</span>
              </>
            )}
          </div>
        </div>
        <button onClick={() => { loadSchedule(); loadAnnouncements(); }}
          className="p-2 text-slate-400 hover:text-slate-200 hover:bg-slate-700 rounded-lg transition-colors">
          <RefreshCw className={`w-4 h-4 ${(loadingSched || loadingAnn) ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* End-of-course pizza RSVP — students; renders nothing unless the instructor opened it */}
      {!isInstructor && sectionId && <PizzaCard courseId={sectionId} />}

      {/* Live participation question — students, all courses except ITSY 2301 */}
      {!isInstructor && LIVE_Q_COURSE_IDS.includes(sectionId) && <LiveQuestionCard courseId={sectionId} />}

      {/* Attendance check-in — students in attendance-enabled courses only (ITSY 1371) */}
      {!isInstructor && ATTENDANCE_COURSE_IDS.includes(sectionId) && <AttendanceCard courseId={sectionId} />}

      {/* Online Now banner — instructor only */}
      {isInstructor && (
        <div className="bg-slate-800 border border-slate-700 rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse inline-block" />
              Online Now ({onlineStudents.length})
            </h3>
            <button onClick={loadOnlineStudents} className="text-xs text-slate-500 hover:text-slate-300 transition-colors">Refresh</button>
          </div>
          {onlineStudents.length === 0 ? (
            <p className="text-slate-500 text-xs italic">No students currently active (last 90s)</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {onlineStudents.map(s => (
                <div key={s.email} className="flex items-center gap-1.5 px-2.5 py-1 bg-emerald-900/20 border border-emerald-700/30 rounded-xl text-xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-slate-200">{s.firstName} {s.lastName}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Today */}
        <div className="bg-slate-800 rounded-2xl border border-slate-700 p-5">
          <div className="flex items-center gap-2 mb-4">
            <Calendar className="w-4 h-4 text-slate-400" />
            <h3 className="font-semibold text-slate-100">Today</h3>
            <span className="ml-auto text-xs text-slate-500">
              {new Date().toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}
            </span>
          </div>
          {loadingSched ? (
            <p className="text-slate-500 text-sm text-center py-4 flex items-center justify-center gap-2">
              <RefreshCw className="w-3 h-3 animate-spin" /> Loading…
            </p>
          ) : todayItems.length === 0 ? (
            <p className="text-slate-500 text-sm text-center py-4">Nothing scheduled for today</p>
          ) : (
            <div className="space-y-2">
              {todayItems.map((item) => {
                const dateStr = itemDate(item);
                return (
                  <div key={item.id ?? item.itemId} className="flex items-center gap-3 p-3 bg-slate-900 rounded-xl">
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full border shrink-0 ${typeColors[item.type] || 'bg-slate-700/50 text-slate-300 border-slate-600'}`}>
                      {item.type}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-100 truncate">{item.title}</p>
                      <p className="text-xs text-slate-400">{dateStr ? formatTime(dateStr) : ''}{item.estimatedMinutes ? ` · ${item.estimatedMinutes}min` : ''}</p>
                    </div>
                    {!isInstructor && (
                      item.submitted ? (
                        <span className="shrink-0 text-xs text-emerald-400 font-medium text-right leading-tight">
                          ✓ Submitted<br />
                          <span className="text-slate-500 font-normal">{item.submittedAt ? formatTime(item.submittedAt) : ''}</span>
                        </span>
                      ) : (
                        <button onClick={() => launchItem(item)}
                          className="shrink-0 flex items-center gap-1 text-xs font-semibold text-blue-400 hover:text-blue-300 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 px-2.5 py-1 rounded-lg transition-colors">
                          <ExternalLink className="w-3 h-3" />
                          Launch
                        </button>
                      )
                    )}

                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Due Soon */}
        <div className="bg-slate-800 rounded-2xl border border-slate-700 p-5">
          <div className="flex items-center gap-2 mb-4">
            <Clock className="w-4 h-4 text-slate-400" />
            <h3 className="font-semibold text-slate-100">Due Soon</h3>
          </div>
          {loadingSched ? (
            <p className="text-slate-500 text-sm text-center py-4 flex items-center justify-center gap-2">
              <RefreshCw className="w-3 h-3 animate-spin" /> Loading…
            </p>
          ) : dueSoon.length === 0 ? (
            <p className="text-slate-500 text-sm text-center py-4">Nothing due in the next 7 days</p>
          ) : (
            <div className="space-y-2">
              {dueSoon.map((item) => {
                const d = itemDue(item);
                const days = daysUntil(d);
                return (
                  <div key={item.id ?? item.itemId} className="flex items-center gap-3 p-3 bg-slate-900 rounded-xl">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-100 truncate">{item.title}</p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className={`text-xs px-1.5 py-0.5 rounded-full border ${typeColors[item.type] || 'bg-slate-700/50 text-slate-300 border-slate-600'}`}>{item.type}</span>
                        <p className="text-xs text-slate-400">Due {formatDate(d)}</p>
                      </div>
                    </div>
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full shrink-0 ${days <= 1 ? 'bg-red-500/20 text-red-300' : days <= 3 ? 'bg-amber-500/20 text-amber-300' : 'bg-slate-700 text-slate-300'}`}>
                      {days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `${days}d`}
                    </span>
                    {!isInstructor && (
                      item.submitted ? (
                        <span className="shrink-0 text-xs text-emerald-400 font-medium text-right leading-tight">
                          ✓ Submitted<br />
                          <span className="text-slate-500 font-normal">{item.submittedAt ? formatTime(item.submittedAt) : ''}</span>
                        </span>
                      ) : (
                        <button onClick={() => launchItem(item)}
                          className="shrink-0 flex items-center gap-1 text-xs font-semibold text-blue-400 hover:text-blue-300 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 px-2.5 py-1 rounded-lg transition-colors">
                          <ExternalLink className="w-3 h-3" />
                          Launch
                        </button>
                      )
                    )}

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
        {loadingAnn ? (
          <p className="text-slate-500 text-sm text-center py-4 flex items-center justify-center gap-2">
            <RefreshCw className="w-3 h-3 animate-spin" /> Loading…
          </p>
        ) : announcements.length === 0 ? (
          <p className="text-slate-500 text-sm text-center py-4">No announcements yet.</p>
        ) : (
          <div className="space-y-3">
            {announcements.map((a) => (
              <div key={a.id} className={`p-4 rounded-xl border ${
                a.importance === 'warning'  ? 'bg-amber-500/10 border-amber-500/30' :
                a.importance === 'critical' ? 'bg-red-500/10 border-red-500/30' :
                'bg-slate-900 border-slate-700'
              }`}>
                <div className="flex items-start gap-2">
                  {a.importance !== 'info' && (
                    <AlertTriangle className={`w-4 h-4 mt-0.5 shrink-0 ${a.importance === 'warning' ? 'text-amber-400' : 'text-red-400'}`} />
                  )}
                  <div>
                    <p className="text-sm font-semibold text-slate-100">{a.title}</p>
                    <p className="text-sm text-slate-400 mt-0.5">{a.body}</p>
                    <p className="text-xs text-slate-500 mt-1.5">{formatDate(a.publishAt)}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
