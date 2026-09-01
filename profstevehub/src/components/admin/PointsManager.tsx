import { useState, useEffect } from 'react';
import { Plus, Trash2, User, RefreshCw } from 'lucide-react';
import { POINT_CATEGORIES, type PointEvent } from '../../mock-data';
import { formatDate } from '../../lib';

const SECTION_OPTIONS = [
  { sectionId: 'sec-cy1-f26', label: 'CYBR 4310' },
  { sectionId: 'sec-ns1-f26', label: 'ITSY 2301' },
];

interface ApiEvent {
  id: string;
  sectionId: string;
  studentUsername: string;
  category: string;
  label: string;
  points: number;
  note?: string | null;
  awardedAt: string;
}

interface RealStudent {
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  courseId: string;
}

const CATEGORIES = Object.keys(POINT_CATEGORIES) as PointEvent['category'][];

export default function PointsManager() {
  // ── Events — pure local state from API, no Zustand ─────────────────────────
  const [events, setEvents]     = useState<ApiEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);

  async function loadEvents() {
    setLoadingEvents(true);
    try {
      const r = await fetch('/api/instructor/points');
      if (r.ok) setEvents(await r.json());
    } finally { setLoadingEvents(false); }
  }

  useEffect(() => { loadEvents(); }, []);

  // ── Students ────────────────────────────────────────────────────────────────
  const [allStudents, setAllStudents] = useState<RealStudent[]>([]);
  useEffect(() => {
    fetch('/api/instructor/students')
      .then((r) => r.ok ? r.json() : [])
      .then(setAllStudents)
      .catch(() => {});
  }, []);

  // ── UI state ─────────────────────────────────────────────────────────────────
  const [adding, setAdding]           = useState(false);
  const [deleteId, setDeleteId]       = useState<string | null>(null);
  const [deleting, setDeleting]       = useState<string | null>(null);
  const [submitting, setSubmitting]   = useState(false);
  const [filterSection, setFilterSection] = useState('all');

  const [selectedSection, setSelectedSection] = useState(SECTION_OPTIONS[0].sectionId);
  const [selectedStudent, setSelectedStudent] = useState('');
  const [awardAll, setAwardAll]       = useState(false);
  const [form, setForm] = useState({
    category: 'participation' as PointEvent['category'],
    label: '', points: 3, note: '',
  });

  const studentsInSection = allStudents.filter((s) => s.courseId === selectedSection);

  // ── Filtered display ─────────────────────────────────────────────────────────
  const displayEvents = filterSection === 'all'
    ? events
    : events.filter((e) => e.sectionId === filterSection);

  const total = displayEvents.reduce((s, e) => s + e.points, 0);

  // ── Award ────────────────────────────────────────────────────────────────────
  const handleAward = async () => {
    if (!form.label.trim() || form.points < 1) return;
    const targets = awardAll
      ? studentsInSection.map((s) => s.username)
      : selectedStudent ? [selectedStudent] : [];
    if (targets.length === 0) return;

    setSubmitting(true);
    try {
      const r = await fetch('/api/instructor/points', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: selectedSection,
          studentUsernames: targets,
          category: form.category,
          label: form.label.trim(),
          points: form.points,
          note: form.note || undefined,
        }),
      });
      if (r.ok) {
        const created: ApiEvent[] = await r.json();
        setEvents((prev) => [...created, ...prev]);
        setForm({ category: 'participation', label: '', points: 3, note: '' });
        setSelectedStudent('');
        setAwardAll(false);
        setAdding(false);
      }
    } finally { setSubmitting(false); }
  };

  // ── Delete ────────────────────────────────────────────────────────────────────
  const handleDelete = async (event: ApiEvent) => {
    setDeleting(event.id);
    try {
      const r = await fetch('/api/instructor/delete-point', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: event.sectionId, eventId: event.id }),
      });
      if (r.ok) {
        setEvents((prev) => prev.filter((e) => e.id !== event.id));
      } else {
        const err = await r.json().catch(() => ({ error: 'Unknown error' }));
        alert(`Failed to delete: ${err.error ?? 'Unknown error'}`);
      }
    } finally {
      setDeleting(null);
      setDeleteId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h3 className="font-semibold text-slate-100">Extra Points Manager</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {displayEvents.length} events · Total: <span className="text-amber-400 font-bold">{total} pts</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          {/* Filter by course */}
          <div className="flex items-center bg-slate-800 border border-slate-700 rounded-xl p-1 gap-1">
            <button
              onClick={() => setFilterSection('all')}
              className={`text-xs px-3 py-1.5 rounded-lg transition-colors ${
                filterSection === 'all'
                  ? 'bg-purple-600 text-white font-medium'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700'
              }`}>
              All Courses
            </button>
            <button
              onClick={() => setFilterSection('sec-cy1-f26')}
              className={`text-xs px-3 py-1.5 rounded-lg transition-colors ${
                filterSection === 'sec-cy1-f26'
                  ? 'bg-purple-600 text-white font-medium'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700'
              }`}>
              CYBR 4310
            </button>
            <button
              onClick={() => setFilterSection('sec-ns1-f26')}
              className={`text-xs px-3 py-1.5 rounded-lg transition-colors ${
                filterSection === 'sec-ns1-f26'
                  ? 'bg-purple-600 text-white font-medium'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700'
              }`}>
              ITSY 2301
            </button>
          </div>

          <button onClick={loadEvents} className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-700 rounded-lg transition-colors">
            <RefreshCw className={`w-4 h-4 ${loadingEvents ? 'animate-spin' : ''}`} />
          </button>

          {!adding && (
            <button
              onClick={() => setAdding(true)}
              className="flex items-center gap-2 bg-amber-600 hover:bg-amber-500 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors"
            >
              <Plus className="w-4 h-4" /> Award Points
            </button>
          )}
        </div>
      </div>

      {/* Award form */}
      {adding && (
        <div className="bg-slate-900 rounded-xl border border-amber-500/30 p-5 space-y-4">
          <p className="text-sm font-semibold text-amber-400 flex items-center gap-2">
            <Plus className="w-4 h-4" /> Award New Points
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Course selector */}
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Course</label>
              <select
                value={selectedSection}
                onChange={(e) => { setSelectedSection(e.target.value); setSelectedStudent(''); setAwardAll(false); }}
                className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-amber-500"
              >
                {SECTION_OPTIONS.map((s) => (
                  <option key={s.sectionId} value={s.sectionId}>{s.label}</option>
                ))}
              </select>
            </div>

            {/* Student selector */}
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Student</label>
              <div className="space-y-2">
                <select
                  value={awardAll ? '__all__' : selectedStudent}
                  onChange={(e) => {
                    if (e.target.value === '__all__') { setAwardAll(true); setSelectedStudent(''); }
                    else { setAwardAll(false); setSelectedStudent(e.target.value); }
                  }}
                  className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-amber-500"
                >
                  <option value="">— Select student —</option>
                  <option value="__all__">🏆 Award ALL students in course</option>
                  {studentsInSection.map((s) => (
                    <option key={s.username} value={s.username}>
                      {s.username} — {s.firstName} {s.lastName}
                    </option>
                  ))}
                </select>
                {awardAll && (
                  <p className="text-xs text-amber-400 flex items-center gap-1.5">
                    <User className="w-3 h-3" /> Points will be awarded to all {studentsInSection.length} active students
                  </p>
                )}
              </div>
            </div>

            {/* Category */}
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as PointEvent['category'] }))}
                className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-amber-500"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{POINT_CATEGORIES[c].emoji} {POINT_CATEGORIES[c].label}</option>
                ))}
              </select>
            </div>

            {/* Points */}
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Points</label>
              <input
                type="number" min={1} max={50}
                value={form.points}
                onChange={(e) => setForm((f) => ({ ...f, points: Number(e.target.value) }))}
                className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-amber-500"
              />
            </div>

            {/* Label */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Description / Label</label>
              <input
                type="text" placeholder="e.g. Kahoot winner, great class participation..."
                value={form.label}
                onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-amber-500"
              />
            </div>

            {/* Note */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Note (optional)</label>
              <input
                type="text" placeholder="Optional internal note..."
                value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button onClick={() => { setAdding(false); setSelectedStudent(''); setAwardAll(false); }}
              className="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm transition-colors">
              Cancel
            </button>
            <button
              onClick={handleAward}
              disabled={submitting || !form.label.trim() || form.points < 1 || (!selectedStudent && !awardAll)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              {submitting ? 'Saving…' : `Award ${form.points} pts ${awardAll ? `to all (${studentsInSection.length})` : selectedStudent || ''}`}
            </button>
          </div>
        </div>
      )}

      {/* Events list */}
      <div className="space-y-2">
        {loadingEvents ? (
          <div className="flex items-center justify-center py-10 text-slate-500">
            <RefreshCw className="w-4 h-4 animate-spin mr-2" /> Loading…
          </div>
        ) : displayEvents.length === 0 ? (
          <p className="text-center text-slate-500 text-sm py-8">No point events yet.</p>
        ) : displayEvents.map((event) => {
          const cat = POINT_CATEGORIES[event.category as keyof typeof POINT_CATEGORIES];
          const section = SECTION_OPTIONS.find((s) => s.sectionId === event.sectionId);
          const isDeleting = deleting === event.id;
          return (
            <div
              key={event.id}
              className={`flex items-center gap-3 p-3 rounded-xl border ${
                deleteId === event.id ? 'border-red-500/40 bg-red-500/5' : 'bg-slate-900 border-slate-700'
              }`}
            >
              <span className="text-lg shrink-0">{cat?.emoji ?? '⭐'}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-sm font-medium text-slate-100 truncate">{event.label}</p>
                  <span className="text-xs font-mono text-slate-500 shrink-0">{event.studentUsername}</span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  {cat?.label ?? event.category} · {section?.label ?? event.sectionId} · {formatDate(event.awardedAt)}
                  {event.note ? ` · ${event.note}` : ''}
                </p>
              </div>
              <span className="text-sm font-black text-amber-400 shrink-0">+{event.points}</span>
              {deleteId === event.id ? (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => handleDelete(event)}
                    disabled={isDeleting}
                    className="text-xs bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white px-2 py-1 rounded-lg transition-colors"
                  >
                    {isDeleting ? '…' : 'Yes, delete'}
                  </button>
                  <button onClick={() => setDeleteId(null)}
                    className="text-xs bg-slate-700 text-slate-200 px-2 py-1 rounded-lg">
                    No
                  </button>
                </div>
              ) : (
                <button onClick={() => setDeleteId(event.id)}
                  className="p-1.5 text-slate-600 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors shrink-0">
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
