import { useState, useEffect } from 'react';
import { Plus, Trash2, Megaphone, RefreshCw, Clock } from 'lucide-react';
import { formatDate } from '../../lib';

const SECTION_OPTIONS = [
  { sectionId: 'sec-cy1-f26', label: 'CYBR 4310' },
  { sectionId: 'sec-ns1-f26', label: 'ITSY 2301' },
];

const IMPORTANCE_OPTS = [
  { value: 'info',     label: '💬 Info',     color: 'text-blue-300' },
  { value: 'warning',  label: '⚠️ Warning',  color: 'text-amber-300' },
  { value: 'critical', label: '🚨 Critical', color: 'text-red-300' },
];

interface ApiAnnouncement {
  id: string;
  sectionId: string;
  title: string;
  body: string;
  importance: string;
  publishAt: string;
}

function nowLocal() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AnnouncementEditor() {
  const [filterSection, setFilterSection] = useState('all');
  const [announcements, setAnnouncements] = useState<ApiAnnouncement[]>([]);
  const [loading, setLoading]       = useState(true);
  const [adding, setAdding]         = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deleteId, setDeleteId]     = useState<string | null>(null);
  const [deleting, setDeleting]     = useState<string | null>(null);

  const defaultCourse = filterSection !== 'all' ? filterSection : SECTION_OPTIONS[0].sectionId;

  const [form, setForm] = useState({
    courseId:   defaultCourse,
    title:      '',
    body:       '',
    importance: 'info',
    publishAt:  nowLocal(),
  });

  async function load() {
    setLoading(true);
    try {
      const r = await fetch('/api/instructor/announcements');
      if (r.ok) setAnnouncements(await r.json());
    } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function handleAdd() {
    if (!form.title.trim() || !form.body.trim()) return;
    setSubmitting(true);
    try {
      const r = await fetch('/api/instructor/announcements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId:   form.courseId,
          title:      form.title.trim(),
          body:       form.body.trim(),
          importance: form.importance,
          publishAt:  new Date(form.publishAt).toISOString(),
        }),
      });
      if (r.ok) {
        const created: ApiAnnouncement = await r.json();
        setAnnouncements((prev) => [created, ...prev]);
        setForm({ courseId: defaultCourse, title: '', body: '', importance: 'info', publishAt: nowLocal() });
        setAdding(false);
      }
    } finally { setSubmitting(false); }
  }

  async function handleDelete(ann: ApiAnnouncement) {
    setDeleting(ann.id);
    try {
      await fetch('/api/instructor/announcements', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: ann.sectionId, announcementId: ann.id }),
      });
      setAnnouncements((prev) => prev.filter((a) => a.id !== ann.id));
    } finally {
      setDeleting(null);
      setDeleteId(null);
    }
  }

  // Filter by inner tabs
  const displayed = filterSection === 'all'
    ? announcements
    : announcements.filter((a) => a.sectionId === filterSection);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-4">
          <div>
            <h3 className="font-semibold text-slate-100">Announcements</h3>
            <p className="text-xs text-slate-400 mt-0.5">{displayed.length} active · Shown on student Home page</p>
          </div>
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
        </div>
        <div className="flex items-center gap-2">
          <button onClick={load} className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-700 rounded-lg transition-colors">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {!adding && (
            <button onClick={() => setAdding(true)}
              className="flex items-center gap-2 bg-purple-600 hover:bg-purple-500 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors">
              <Plus className="w-4 h-4" /> New Announcement
            </button>
          )}
        </div>
      </div>

      {/* Add form */}
      {adding && (
        <div className="bg-slate-900 rounded-xl border border-purple-500/30 p-5 space-y-4">
          <p className="text-sm font-semibold text-purple-400 flex items-center gap-2">
            <Megaphone className="w-4 h-4" /> New Announcement
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Course</label>
              <select value={form.courseId} onChange={(e) => setForm((f) => ({ ...f, courseId: e.target.value }))}
                className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-purple-500">
                {SECTION_OPTIONS.map((s) => <option key={s.sectionId} value={s.sectionId}>{s.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Importance</label>
              <select value={form.importance} onChange={(e) => setForm((f) => ({ ...f, importance: e.target.value }))}
                className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-purple-500">
                {IMPORTANCE_OPTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Publish Date/Time</label>
              <div className="flex gap-2">
                <input type="datetime-local" value={form.publishAt}
                  onChange={(e) => setForm((f) => ({ ...f, publishAt: e.target.value }))}
                  className="flex-1 bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-purple-500" />
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, publishAt: nowLocal() }))}
                  title="Set to now"
                  className="flex items-center gap-1 px-3 py-2 bg-slate-700 hover:bg-slate-600 border border-slate-600 text-slate-300 hover:text-white rounded-lg text-xs font-medium transition-colors shrink-0">
                  <Clock className="w-3.5 h-3.5" />
                  Now
                </button>
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Title</label>
              <input type="text" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="e.g. Lab environment update — please read"
                className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-purple-500" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Message</label>
              <textarea rows={3} value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
                placeholder="Full announcement text…"
                className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-purple-500 resize-none" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button onClick={() => setAdding(false)}
              className="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm">Cancel</button>
            <button onClick={handleAdd} disabled={submitting || !form.title.trim() || !form.body.trim()}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white text-sm font-semibold">
              <Megaphone className="w-4 h-4" /> {submitting ? 'Publishing…' : 'Publish'}
            </button>
          </div>
        </div>
      )}

      {/* List */}
      <div className="space-y-2">
        {loading ? (
          <div className="flex items-center justify-center py-8 text-slate-500">
            <RefreshCw className="w-4 h-4 animate-spin mr-2" /> Loading…
          </div>
        ) : displayed.length === 0 ? (
          <p className="text-center text-slate-500 text-sm py-8">No announcements yet.</p>
        ) : displayed.map((ann) => {
          const imp = IMPORTANCE_OPTS.find((o) => o.value === ann.importance);
          const section = SECTION_OPTIONS.find((s) => s.sectionId === ann.sectionId);
          const isPending = new Date(ann.publishAt) > new Date();
          return (
            <div key={ann.id} className={`flex items-start gap-3 p-3.5 rounded-xl border ${
              deleteId === ann.id ? 'border-red-500/40 bg-red-500/5' : 'bg-slate-900 border-slate-700'
            }`}>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                  <span className={`text-xs font-bold ${imp?.color ?? 'text-slate-400'}`}>{imp?.label ?? ann.importance}</span>
                  <span className="text-xs text-slate-600">{section?.label ?? ann.sectionId}</span>
                  <span className="text-xs text-slate-500">{formatDate(ann.publishAt)}</span>
                  {isPending && (
                    <span className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded-full">
                      Scheduled
                    </span>
                  )}
                </div>
                <p className="text-sm font-medium text-slate-100">{ann.title}</p>
                <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">{ann.body}</p>
              </div>
              {deleteId === ann.id ? (
                <div className="flex items-center gap-1 shrink-0">
                  <button onClick={() => handleDelete(ann)} disabled={deleting === ann.id}
                    className="text-xs bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white px-2 py-1 rounded-lg">
                    {deleting === ann.id ? '…' : 'Delete'}
                  </button>
                  <button onClick={() => setDeleteId(null)}
                    className="text-xs bg-slate-700 text-slate-200 px-2 py-1 rounded-lg">No</button>
                </div>
              ) : (
                <button onClick={() => setDeleteId(ann.id)}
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
