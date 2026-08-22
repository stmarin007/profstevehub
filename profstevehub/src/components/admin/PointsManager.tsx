import { useState, useEffect } from 'react';
import { Plus, Trash2, User } from 'lucide-react';
import { usePointsStore } from '../../stores';
import { POINT_CATEGORIES, type PointEvent } from '../../mock-data';
import { formatDate } from '../../lib';
import { useAuthStore } from '../../store';

const SECTION_OPTIONS = [
  { sectionId: 'sec-cy1-f26', label: 'CYBR 4310' },
  { sectionId: 'sec-ns1-f26', label: 'ITSY 2301' },
];

interface RealStudent { email: string; username: string; firstName: string; lastName: string; courseId: string; }

const CATEGORIES = Object.keys(POINT_CATEGORIES) as PointEvent['category'][];

export default function PointsManager() {
  const { events, award, remove } = usePointsStore();
  const { activeSection: _as } = useAuthStore();

  const [adding, setAdding] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [filterSection, setFilterSection] = useState('all');

  // Award form state
  const [selectedSection, setSelectedSection] = useState(SECTION_OPTIONS[0].sectionId);
  const [selectedStudent, setSelectedStudent] = useState('');
  const [awardAll, setAwardAll] = useState(false);
  const [form, setForm] = useState({
    category: 'participation' as PointEvent['category'],
    label: '', points: 3, note: '',
  });

  // Real students from API
  const [allStudents, setAllStudents] = useState<RealStudent[]>([]);
  useEffect(() => {
    fetch('/api/instructor/students')
      .then((r) => r.ok ? r.json() : [])
      .then(setAllStudents)
      .catch(() => {});
  }, []);

  const studentsInSection = allStudents.filter((s) => s.courseId === selectedSection);

  // Load events from real API
  const [submitting, setSubmitting] = useState(false);
  useEffect(() => { loadEvents(); }, []);

  async function loadEvents() {
    try {
      const r = await fetch('/api/instructor/points');
      if (r.ok) {
        const data = await r.json();
        // Shim into the store so the rest of the component still works
        // (we don't actually use store.award anymore, but keep store events up to date)
        data.forEach((e: any) => {
          if (!events.find((ev) => ev.id === e.id)) {
            award({ sectionId: e.sectionId, studentUsername: e.studentUsername, category: e.category, label: e.label, points: e.points, awardedAt: e.awardedAt, note: e.note });
          }
        });
      }
    } catch {}
  }

  // Filtered events for display
  const displayEvents = filterSection === 'all'
    ? events
    : events.filter((e) => e.sectionId === filterSection);

  const total = displayEvents.reduce((s, e) => s + e.points, 0);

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
        // Also update local store so the UI refreshes immediately
        targets.forEach((username) => {
          award({
            sectionId: selectedSection,
            studentUsername: username,
            category: form.category,
            label: form.label.trim(),
            points: form.points,
            awardedAt: new Date().toISOString(),
            note: form.note || undefined,
          });
        });
        setForm({ category: 'participation', label: '', points: 3, note: '' });
        setSelectedStudent('');
        setAwardAll(false);
        setAdding(false);
      }
    } finally { setSubmitting(false); }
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
          <select
            value={filterSection}
            onChange={(e) => setFilterSection(e.target.value)}
            className="bg-slate-800 border border-slate-600 rounded-lg px-2.5 py-1.5 text-slate-200 text-xs focus:outline-none focus:border-blue-500"
          >
            <option value="all">All Courses</option>
            {SECTION_OPTIONS.map((s) => (
              <option key={s.sectionId} value={s.sectionId}>{s.label}</option>
            ))}
          </select>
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
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Label (what students see)</label>
              <input
                type="text" value={form.label}
                onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                placeholder="e.g. Kahoot! — Module 3 Review"
                className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-amber-500"
              />
            </div>

            {/* Note */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Note <span className="text-slate-600">(optional)</span></label>
              <input
                type="text" value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                placeholder="e.g. 1st place 🏆"
                className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button onClick={() => { setAdding(false); setAwardAll(false); setSelectedStudent(''); }}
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
        {displayEvents.length === 0 && (
          <p className="text-center text-slate-500 text-sm py-8">No point events for this filter.</p>
        )}
        {displayEvents.map((event) => {
          const cat = POINT_CATEGORIES[event.category];
          const section = SECTION_OPTIONS.find((s) => s.sectionId === event.sectionId);
          return (
            <div
              key={event.id}
              className={`flex items-center gap-3 p-3 rounded-xl border ${
                deleteId === event.id ? 'border-red-500/40 bg-red-500/5' : 'bg-slate-900 border-slate-700'
              }`}
            >
              <span className="text-lg shrink-0">{cat.emoji}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-sm font-medium text-slate-100 truncate">{event.label}</p>
                  <span className="text-xs font-mono text-slate-500 shrink-0">{event.studentUsername}</span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  {cat.label} · {section?.label ?? event.sectionId} · {formatDate(event.awardedAt)}
                  {event.note ? ` · ${event.note}` : ''}
                </p>
              </div>
              <span className="text-sm font-black text-amber-400 shrink-0">+{event.points}</span>
              {deleteId === event.id ? (
                <div className="flex items-center gap-1 shrink-0">
                  <button onClick={async () => {
                    try {
                      await fetch('/api/instructor/points', {
                        method: 'DELETE',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ courseId: event.sectionId, eventId: event.id }),
                      });
                    } finally {
                      remove(event.id);
                      setDeleteId(null);
                    }
                  }}
                    className="text-xs bg-red-600 hover:bg-red-500 text-white px-2 py-1 rounded-lg transition-colors">
                    Yes, delete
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
