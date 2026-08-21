import { useState } from 'react';
import { Plus, Trash2, Megaphone } from 'lucide-react';
import { useAnnouncementStore } from '../../stores';
import { useAuthStore } from '../../store';
import type { Announcement } from '../../mock-data';
import { formatDate } from '../../lib';

const IMPORTANCE_OPTS: { value: Announcement['importance']; label: string; color: string }[] = [
  { value: 'info',    label: '💬 Info',    color: 'text-blue-300' },
  { value: 'warning', label: '⚠️ Warning', color: 'text-amber-300' },
  { value: 'critical',label: '🚨 Critical', color: 'text-red-300' },
];

export default function AnnouncementEditor() {
  const { activeSection } = useAuthStore();
  const { items, add, remove } = useAnnouncementStore();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState<Partial<Announcement>>({ title: '', body: '', importance: 'info', publishAt: new Date().toISOString().slice(0, 16) });
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const sectionId = activeSection?.sectionId ?? '';
  const sectionItems = items.filter((i) => i.sectionId === sectionId);

  const handleAdd = () => {
    if (!form.title?.trim() || !form.body?.trim()) return;
    add({ sectionId, title: form.title.trim(), body: form.body.trim(), importance: form.importance!, publishAt: new Date(form.publishAt!).toISOString() });
    setForm({ title: '', body: '', importance: 'info', publishAt: new Date().toISOString().slice(0, 16) });
    setAdding(false);
  };


  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-slate-100">Announcements</h3>
          <p className="text-xs text-slate-400 mt-0.5">{sectionItems.length} active · Shown on student Home page</p>
        </div>
        {!adding && (
          <button onClick={() => setAdding(true)} className="flex items-center gap-2 bg-purple-600 hover:bg-purple-500 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors">
            <Plus className="w-4 h-4" /> New Announcement
          </button>
        )}
      </div>

      {adding && (
        <div className="bg-slate-900 rounded-xl border border-purple-500/30 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Importance</label>
              <select value={form.importance} onChange={(e) => setForm((f) => ({ ...f, importance: e.target.value as Announcement['importance'] }))}
                className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-purple-500">
                {IMPORTANCE_OPTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Publish Date</label>
              <input type="datetime-local" value={(form.publishAt as string)?.slice(0, 16)}
                onChange={(e) => setForm((f) => ({ ...f, publishAt: e.target.value }))}
                className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-purple-500" />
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
            <button onClick={() => setAdding(false)} className="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm">Cancel</button>
            <button onClick={handleAdd} disabled={!form.title?.trim() || !form.body?.trim()}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white text-sm font-semibold">
              <Megaphone className="w-4 h-4" /> Publish
            </button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {sectionItems.map((ann) => (
          <div key={ann.id} className={`flex items-start gap-3 p-3.5 rounded-xl border ${deleteId === ann.id ? 'border-red-500/40 bg-red-500/5' : 'bg-slate-900 border-slate-700'}`}>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <span className={`text-xs font-bold ${IMPORTANCE_OPTS.find(o => o.value === ann.importance)?.color}`}>
                  {IMPORTANCE_OPTS.find(o => o.value === ann.importance)?.label}
                </span>
                <span className="text-xs text-slate-500">{formatDate(ann.publishAt)}</span>
              </div>
              <p className="text-sm font-medium text-slate-100">{ann.title}</p>
              <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">{ann.body}</p>
            </div>
            {deleteId === ann.id ? (
              <div className="flex items-center gap-1 shrink-0">
                <button onClick={() => { remove(ann.id); setDeleteId(null); }} className="text-xs bg-red-600 hover:bg-red-500 text-white px-2 py-1 rounded-lg">Delete</button>
                <button onClick={() => setDeleteId(null)} className="text-xs bg-slate-700 text-slate-200 px-2 py-1 rounded-lg">No</button>
              </div>
            ) : (
              <button onClick={() => setDeleteId(ann.id)} className="p-1.5 text-slate-600 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors shrink-0">
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
