import { useState } from 'react';
import { Plus, Pencil, Trash2, X, Check, AlertTriangle, GripVertical } from 'lucide-react';
import { useScheduleStore } from '../../stores';
import { useAuthStore } from '../../store';
import type { ScheduleItem } from '../../mock-data';
import { formatDateTime, cn } from '../../lib';

const TYPES: ScheduleItem['type'][] = [
  'class', 'lab', 'assignment', 'assessment', 'office-hours', 'milestone', 'announcement',
];

const TYPE_COLORS: Record<string, string> = {
  class:          'bg-blue-500/20 text-blue-300 border-blue-500/30',
  lab:            'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
  assignment:     'bg-amber-500/20 text-amber-300 border-amber-500/30',
  assessment:     'bg-red-500/20 text-red-300 border-red-500/30',
  'office-hours': 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  milestone:      'bg-purple-500/20 text-purple-300 border-purple-500/30',
  announcement:   'bg-slate-500/20 text-slate-300 border-slate-500/30',
};

const emptyForm = (): Partial<ScheduleItem> => ({
  type: 'class',
  title: '',
  startsAt: new Date().toISOString().slice(0, 16),
  dueAt: '',
  description: '',
  estimatedMinutes: undefined,
  changeStatus: undefined,
});

function toInputDate(iso?: string) {
  if (!iso) return '';
  return new Date(iso).toISOString().slice(0, 16);
}

function toIso(input: string) {
  if (!input) return undefined;
  return new Date(input).toISOString();
}

interface FormProps {
  initial?: Partial<ScheduleItem>;
  onSave: (data: Omit<ScheduleItem, 'itemId' | 'sectionId'>) => void;
  onCancel: () => void;
  saveLabel?: string;
}

function ScheduleForm({ initial = emptyForm(), onSave, onCancel, saveLabel = 'Add Item' }: FormProps) {
  const [form, setForm] = useState({ ...emptyForm(), ...initial });
  const set = (k: string, v: unknown) => setForm((f) => ({ ...f, [k]: v }));

  const handleSubmit = () => {
    if (!form.title?.trim() || !form.startsAt) return;
    onSave({
      type: form.type as ScheduleItem['type'],
      title: form.title.trim(),
      startsAt: toIso(form.startsAt as string)!,
      dueAt: toIso(form.dueAt as string),
      description: form.description || undefined,
      estimatedMinutes: form.estimatedMinutes ? Number(form.estimatedMinutes) : undefined,
      changeStatus: form.changeStatus as ScheduleItem['changeStatus'] || undefined,
    });
  };

  return (
    <div className="bg-slate-900 rounded-xl border border-slate-700 p-5 space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Type */}
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Type *</label>
          <select
            value={form.type}
            onChange={(e) => set('type', e.target.value)}
            className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-blue-500"
          >
            {TYPES.map((t) => (
              <option key={t} value={t}>{t.replace('-', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}</option>
            ))}
          </select>
        </div>

        {/* Change status */}
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Change Flag</label>
          <select
            value={form.changeStatus ?? ''}
            onChange={(e) => set('changeStatus', e.target.value || undefined)}
            className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-blue-500"
          >
            <option value="">None</option>
            <option value="updated">🔁 Updated</option>
            <option value="important">❗ Important</option>
          </select>
        </div>

        {/* Title */}
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Title *</label>
          <input
            type="text"
            value={form.title ?? ''}
            onChange={(e) => set('title', e.target.value)}
            placeholder="e.g. Module 4 — Exploitation Techniques"
            className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-blue-500"
          />
        </div>

        {/* Start date/time */}
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Date & Time *</label>
          <input
            type="datetime-local"
            value={typeof form.startsAt === 'string' && form.startsAt.length > 10 ? form.startsAt.slice(0, 16) : toInputDate(form.startsAt as string)}
            onChange={(e) => set('startsAt', e.target.value)}
            className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-blue-500"
          />
        </div>

        {/* Due date */}
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Due Date <span className="text-slate-600">(optional)</span></label>
          <input
            type="datetime-local"
            value={form.dueAt ? (form.dueAt as string).slice(0, 16) : ''}
            onChange={(e) => set('dueAt', e.target.value)}
            className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-blue-500"
          />
        </div>

        {/* Estimated minutes */}
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Estimated Duration <span className="text-slate-600">(minutes)</span></label>
          <input
            type="number"
            min={0}
            value={form.estimatedMinutes ?? ''}
            onChange={(e) => set('estimatedMinutes', e.target.value)}
            placeholder="90"
            className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-blue-500"
          />
        </div>

        {/* Description */}
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Description <span className="text-slate-600">(optional)</span></label>
          <textarea
            rows={2}
            value={form.description ?? ''}
            onChange={(e) => set('description', e.target.value)}
            placeholder="Additional context for students…"
            className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-blue-500 resize-none"
          />
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-1">
        <button onClick={onCancel} className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm transition-colors">
          <X className="w-4 h-4" /> Cancel
        </button>
        <button
          onClick={handleSubmit}
          disabled={!form.title?.trim()}
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors"
        >
          <Check className="w-4 h-4" /> {saveLabel}
        </button>
      </div>
    </div>
  );
}

export default function ScheduleEditor() {
  const { activeSection } = useAuthStore();
  const { items: allItems, add, update, remove } = useScheduleStore();
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const sectionId = activeSection?.sectionId ?? '';
  // Only show items for the active course section
  const items = allItems.filter((i) => i.sectionId === sectionId);
  const sorted = [...items].sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-slate-100">Schedule Editor</h3>
          <p className="text-xs text-slate-400 mt-0.5">{items.length} items · Changes publish instantly to students</p>
        </div>
        {!adding && (
          <button
            onClick={() => setAdding(true)}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" /> Add Item
          </button>
        )}
      </div>

      {/* Add form */}
      {adding && (
        <ScheduleForm
          onSave={(data) => { add({ ...data, sectionId }); setAdding(false); }}
          onCancel={() => setAdding(false)}
          saveLabel="Add to Schedule"
        />
      )}


      {/* Items list */}
      <div className="space-y-2">
        {sorted.map((item) => (
          <div key={item.itemId}>
            {editingId === item.itemId ? (
              <ScheduleForm
                initial={{ ...item, startsAt: toInputDate(item.startsAt), dueAt: toInputDate(item.dueAt) }}
                onSave={(data) => { update(item.itemId, data); setEditingId(null); }}
                onCancel={() => setEditingId(null)}
                saveLabel="Save Changes"
              />
            ) : (
              <div className={cn(
                'flex items-start gap-3 p-3.5 bg-slate-900 rounded-xl border transition-colors',
                deleteId === item.itemId ? 'border-red-500/50 bg-red-500/5' : 'border-slate-700 hover:border-slate-600'
              )}>
                <GripVertical className="w-4 h-4 text-slate-600 mt-0.5 shrink-0 cursor-grab" />

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-0.5">
                    <span className={`text-xs font-medium px-1.5 py-0.5 rounded-full border ${TYPE_COLORS[item.type]}`}>
                      {item.type}
                    </span>
                    {item.changeStatus === 'updated' && (
                      <span className="text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded-full">UPDATED</span>
                    )}
                    {item.changeStatus === 'important' && (
                      <span className="text-xs font-bold bg-red-500/20 text-red-300 border border-red-500/30 px-1.5 py-0.5 rounded-full">❗ IMPORTANT</span>
                    )}
                  </div>
                  <p className="text-sm font-medium text-slate-100 truncate">{item.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {formatDateTime(item.startsAt)}
                    {item.dueAt ? ` · Due ${formatDateTime(item.dueAt)}` : ''}
                    {item.estimatedMinutes ? ` · ${item.estimatedMinutes} min` : ''}
                  </p>
                  {item.description && (
                    <p className="text-xs text-slate-500 mt-1 line-clamp-1">{item.description}</p>
                  )}
                </div>

                {deleteId === item.itemId ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <p className="text-xs text-red-400 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> Delete?</p>
                    <button onClick={() => { remove(item.itemId); setDeleteId(null); }} className="text-xs bg-red-600 hover:bg-red-500 text-white px-2 py-1 rounded-lg transition-colors">Yes</button>
                    <button onClick={() => setDeleteId(null)} className="text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 px-2 py-1 rounded-lg transition-colors">No</button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => { setEditingId(item.itemId); setAdding(false); }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-blue-400 hover:bg-blue-500/10 transition-colors"
                      title="Edit"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeleteId(item.itemId)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                      title="Delete"
                    >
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
