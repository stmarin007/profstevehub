import { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2, X, Check, AlertTriangle, RefreshCw } from 'lucide-react';
import { formatDateTime, cn } from '../../lib';

const SECTION_OPTIONS = [
  { sectionId: 'sec-cy1-f26', label: 'CYBR 4310' },
  { sectionId: 'sec-ns1-f26', label: 'ITSY 2301' },
];

const TYPES = ['class', 'lab', 'assignment', 'assessment', 'office-hours', 'milestone', 'announcement'] as const;
type ItemType = typeof TYPES[number];

const TYPE_COLORS: Record<string, string> = {
  class:          'bg-blue-500/20 text-blue-300 border-blue-500/30',
  lab:            'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
  assignment:     'bg-amber-500/20 text-amber-300 border-amber-500/30',
  assessment:     'bg-red-500/20 text-red-300 border-red-500/30',
  'office-hours': 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  milestone:      'bg-purple-500/20 text-purple-300 border-purple-500/30',
  announcement:   'bg-slate-500/20 text-slate-300 border-slate-500/30',
};

interface ApiScheduleItem {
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

interface FormState {
  type: ItemType;
  title: string;
  startsAt: string;
  dueAt: string;
  description: string;
  estimatedMinutes: string;
  changeStatus: string;
}

function emptyForm(): FormState {
  return { type: 'class', title: '', startsAt: new Date().toISOString().slice(0, 16), dueAt: '', description: '', estimatedMinutes: '', changeStatus: '' };
}

function toInputDate(iso?: string) {
  if (!iso) return '';
  return new Date(iso).toISOString().slice(0, 16);
}

interface ScheduleFormProps {
  initial?: Partial<FormState>;
  onSave: (data: FormState) => void;
  onCancel: () => void;
  saveLabel?: string;
  saving?: boolean;
}

function ScheduleForm({ initial, onSave, onCancel, saveLabel = 'Add Item', saving }: ScheduleFormProps) {
  const [form, setForm] = useState<FormState>({ ...emptyForm(), ...initial });
  const set = (k: keyof FormState, v: string) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div className="bg-slate-900 rounded-xl border border-slate-700 p-5 space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Type *</label>
          <select value={form.type} onChange={(e) => set('type', e.target.value)}
            className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-blue-500">
            {TYPES.map((t) => <option key={t} value={t}>{t.replace('-', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Change Flag</label>
          <select value={form.changeStatus} onChange={(e) => set('changeStatus', e.target.value)}
            className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-blue-500">
            <option value="">None</option>
            <option value="updated">🔁 Updated</option>
            <option value="important">❗ Important</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Title *</label>
          <input type="text" value={form.title} onChange={(e) => set('title', e.target.value)}
            placeholder="e.g. Module 4 — Exploitation Techniques"
            className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-blue-500" />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Date & Time *</label>
          <input type="datetime-local" value={form.startsAt} onChange={(e) => set('startsAt', e.target.value)}
            className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-blue-500" />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Due Date <span className="text-slate-600">(optional)</span></label>
          <input type="datetime-local" value={form.dueAt} onChange={(e) => set('dueAt', e.target.value)}
            className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-blue-500" />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Duration <span className="text-slate-600">(minutes)</span></label>
          <input type="number" min={0} value={form.estimatedMinutes} onChange={(e) => set('estimatedMinutes', e.target.value)}
            placeholder="90"
            className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-blue-500" />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Description <span className="text-slate-600">(optional)</span></label>
          <textarea rows={2} value={form.description} onChange={(e) => set('description', e.target.value)}
            placeholder="Additional context for students…"
            className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-blue-500 resize-none" />
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-1">
        <button onClick={onCancel} className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm transition-colors">
          <X className="w-4 h-4" /> Cancel
        </button>
        <button onClick={() => onSave(form)} disabled={saving || !form.title.trim()}
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors">
          <Check className="w-4 h-4" /> {saving ? 'Saving…' : saveLabel}
        </button>
      </div>
    </div>
  );
}

export default function ScheduleEditor() {
  const [course, setCourse] = useState(SECTION_OPTIONS[0].sectionId);

  const [items, setItems]         = useState<ApiScheduleItem[]>([]);
  const [loading, setLoading]     = useState(true);
  const [adding, setAdding]       = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteId, setDeleteId]   = useState<string | null>(null);
  const [saving, setSaving]       = useState(false);

  const sectionId = course;

  async function load() {
    setLoading(true);
    try {
      const r = await fetch(`/api/instructor/schedule?courseId=${sectionId}`);
      if (r.ok) setItems(await r.json());
    } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [sectionId]);

  async function handleAdd(form: FormState) {
    setSaving(true);
    try {
      const r = await fetch('/api/instructor/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId:         sectionId,
          type:             form.type,
          title:            form.title.trim(),
          startsAt:         new Date(form.startsAt).toISOString(),
          dueAt:            form.dueAt ? new Date(form.dueAt).toISOString() : undefined,
          description:      form.description || undefined,
          estimatedMinutes: form.estimatedMinutes ? Number(form.estimatedMinutes) : undefined,
          changeStatus:     form.changeStatus || undefined,
        }),
      });
      if (r.ok) {
        const created: ApiScheduleItem = await r.json();
        setItems((prev) => [...prev, created].sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()));
        setAdding(false);
      }
    } finally { setSaving(false); }
  }

  async function handleEdit(itemId: string, form: FormState) {
    setSaving(true);
    try {
      const r = await fetch('/api/instructor/schedule', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId:         sectionId,
          itemId,
          type:             form.type,
          title:            form.title.trim(),
          startsAt:         new Date(form.startsAt).toISOString(),
          dueAt:            form.dueAt ? new Date(form.dueAt).toISOString() : '',
          description:      form.description || '',
          estimatedMinutes: form.estimatedMinutes ? Number(form.estimatedMinutes) : null,
          changeStatus:     form.changeStatus || '',
        }),
      });
      if (r.ok) {
        setItems((prev) => prev.map((i) => i.itemId === itemId
          ? { ...i, type: form.type, title: form.title.trim(), startsAt: new Date(form.startsAt).toISOString(), dueAt: form.dueAt ? new Date(form.dueAt).toISOString() : undefined, description: form.description || undefined, estimatedMinutes: form.estimatedMinutes ? Number(form.estimatedMinutes) : undefined, changeStatus: form.changeStatus || undefined }
          : i
        ).sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()));
        setEditingId(null);
      }
    } finally { setSaving(false); }
  }

  async function handleDelete(item: ApiScheduleItem) {
    try {
      await fetch('/api/instructor/schedule', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: item.sectionId, itemId: item.itemId }),
      });
      setItems((prev) => prev.filter((i) => i.itemId !== item.itemId));
    } finally { setDeleteId(null); }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center bg-slate-800 border border-slate-700 rounded-xl p-1 gap-1 w-fit mb-2">
        <button
          onClick={() => setCourse('sec-cy1-f26')}
          className={`text-xs px-3 py-1.5 rounded-lg transition-colors ${
            course === 'sec-cy1-f26'
              ? 'bg-purple-600 text-white font-medium'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700'
          }`}>
          CYBR 4310
        </button>
        <button
          onClick={() => setCourse('sec-ns1-f26')}
          className={`text-xs px-3 py-1.5 rounded-lg transition-colors ${
            course === 'sec-ns1-f26'
              ? 'bg-purple-600 text-white font-medium'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700'
          }`}>
          ITSY 2301
        </button>
      </div>
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-slate-100">Schedule Editor</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {items.length} items · {SECTION_OPTIONS.find((s) => s.sectionId === sectionId)?.label ?? sectionId} · Changes publish instantly
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={load} className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-700 rounded-lg transition-colors">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {!adding && (
            <button onClick={() => { setAdding(true); setEditingId(null); }}
              className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors">
              <Plus className="w-4 h-4" /> Add Item
            </button>
          )}
        </div>
      </div>

      {adding && (
        <ScheduleForm
          onSave={handleAdd}
          onCancel={() => setAdding(false)}
          saveLabel="Add to Schedule"
          saving={saving}
        />
      )}

      <div className="space-y-2">
        {loading ? (
          <div className="flex items-center justify-center py-8 text-slate-500">
            <RefreshCw className="w-4 h-4 animate-spin mr-2" /> Loading…
          </div>
        ) : items.length === 0 ? (
          <p className="text-center text-slate-500 text-sm py-8">No schedule items yet. Click "Add Item" to create one.</p>
        ) : items.map((item) => (
          <div key={item.itemId}>
            {editingId === item.itemId ? (
              <ScheduleForm
                initial={{ type: item.type as ItemType, title: item.title, startsAt: toInputDate(item.startsAt), dueAt: toInputDate(item.dueAt), description: item.description ?? '', estimatedMinutes: item.estimatedMinutes?.toString() ?? '', changeStatus: item.changeStatus ?? '' }}
                onSave={(form) => handleEdit(item.itemId, form)}
                onCancel={() => setEditingId(null)}
                saveLabel="Save Changes"
                saving={saving}
              />
            ) : (
              <div className={cn('flex items-start gap-3 p-3.5 bg-slate-900 rounded-xl border transition-colors',
                deleteId === item.itemId ? 'border-red-500/50 bg-red-500/5' : 'border-slate-700 hover:border-slate-600')}>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-0.5">
                    <span className={`text-xs font-medium px-1.5 py-0.5 rounded-full border ${TYPE_COLORS[item.type] ?? ''}`}>{item.type}</span>
                    {item.changeStatus === 'updated' && <span className="text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded-full">UPDATED</span>}
                    {item.changeStatus === 'important' && <span className="text-xs font-bold bg-red-500/20 text-red-300 border border-red-500/30 px-1.5 py-0.5 rounded-full">❗ IMPORTANT</span>}
                  </div>
                  <p className="text-sm font-medium text-slate-100 truncate">{item.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {formatDateTime(item.startsAt)}
                    {item.dueAt ? ` · Due ${formatDateTime(item.dueAt)}` : ''}
                    {item.estimatedMinutes ? ` · ${item.estimatedMinutes} min` : ''}
                  </p>
                  {item.description && <p className="text-xs text-slate-500 mt-1 line-clamp-1">{item.description}</p>}
                </div>

                {deleteId === item.itemId ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <p className="text-xs text-red-400 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> Delete?</p>
                    <button onClick={() => handleDelete(item)} className="text-xs bg-red-600 hover:bg-red-500 text-white px-2 py-1 rounded-lg transition-colors">Yes</button>
                    <button onClick={() => setDeleteId(null)} className="text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 px-2 py-1 rounded-lg transition-colors">No</button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => { setEditingId(item.itemId); setAdding(false); }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-blue-400 hover:bg-blue-500/10 transition-colors" title="Edit">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button onClick={() => setDeleteId(item.itemId)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors" title="Delete">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
