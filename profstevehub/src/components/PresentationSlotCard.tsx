/**
 * PresentationSlotCard.tsx — Final Project presentation slot booking (student view).
 * Self-contained & additive: fetches its own data and renders nothing when the
 * course has no presentation schedule configured.
 */
import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, AlertCircle, Lock, RefreshCw, Users } from 'lucide-react';

interface Slot { slotId: string; label: string; endLabel: string; day?: string; taken: boolean; mine: boolean; }
interface SlotsData {
  enabled: boolean;
  dateLabel?: string;
  durationMinutes?: number;
  group?: { groupId: string; name: string } | null;
  mySlot?: { slotId: string; label: string; endLabel: string; day?: string; claimedByName: string; claimedAt: string; assignedByInstructor: boolean } | null;
  slots?: Slot[];
}

export default function PresentationSlotCard({ courseId }: { courseId: string }) {
  const [data, setData] = useState<SlotsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!courseId) { setLoading(false); return; }
    setLoading(true);
    try {
      const r = await fetch(`/api/student/final-project/slots?courseId=${courseId}`, { credentials: 'include' });
      setData(r.ok ? await r.json() : { enabled: false });
    } catch {
      setData({ enabled: false });
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => { load(); }, [load]);

  async function confirm() {
    if (!selected) return;
    setSaving(true); setError('');
    try {
      const r = await fetch('/api/student/final-project/slots/claim', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId, slotId: selected }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setError(d.error ?? 'Could not reserve this slot.');
      setSelected(null);
      await load();
    } finally {
      setSaving(false);
    }
  }

  if (loading && !data) {
    return (
      <div className="rounded-2xl bg-slate-800/60 border border-slate-700/40 p-5 flex items-center gap-2 text-sm text-slate-400">
        <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" /> Loading presentation schedule…
      </div>
    );
  }
  if (!data?.enabled) return null;

  const slots = data.slots ?? [];
  const available = slots.filter(s => !s.taken).length;
  const selectedSlot = slots.find(s => s.slotId === selected);

  return (
    <section
      className="rounded-2xl bg-gradient-to-br from-indigo-600/15 to-slate-800/60 border border-indigo-500/30 p-5 space-y-4"
      aria-labelledby="presentation-slot-heading"
    >
      {/* Header */}
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg bg-indigo-500/20 flex items-center justify-center shrink-0">
          <CalendarClock className="w-5 h-5 text-indigo-300" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 id="presentation-slot-heading" className="text-sm font-semibold text-slate-100">Final Presentation Slot</h2>
          <p className="text-xs text-slate-400 mt-0.5">{data.dateLabel} · {data.durationMinutes} minutes per group</p>
        </div>
        <button
          onClick={load}
          className="p-2 -m-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700/40 transition-colors"
          aria-label="Refresh presentation schedule"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300" role="alert">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* State 1: no group yet */}
      {!data.group && (
        <div className="flex items-start gap-2 p-3 rounded-lg bg-slate-900/50 border border-slate-700/50 text-xs text-slate-400">
          <Users className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>Once your professor assigns your group, your Final Project lead can reserve a presentation slot here.</span>
        </div>
      )}

      {/* State 2: group already has a slot */}
      {data.group && data.mySlot && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2" role="status">
          <div className="flex items-center gap-2 text-emerald-300 text-xs font-semibold uppercase tracking-wide">
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Slot reserved
          </div>
          {data.mySlot.day && <p className="text-sm font-semibold text-emerald-200">{data.mySlot.day}</p>}
          <p className="text-2xl font-bold text-slate-100 font-mono">
            {data.mySlot.label} <span className="text-slate-500 text-lg">–</span> {data.mySlot.endLabel}
          </p>
          <p className="text-xs text-slate-300">
            <strong className="text-slate-100">{data.group.name}</strong>
            {data.mySlot.assignedByInstructor
              ? ' · Assigned by your instructor'
              : ` · Reserved by ${data.mySlot.claimedByName}`}
          </p>
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <Lock className="w-3 h-3" aria-hidden="true" /> Slots are locked once reserved. Contact Prof. Steve if you need a change.
          </p>
        </div>
      )}

      {/* State 3: group needs to pick */}
      {data.group && !data.mySlot && (
        <>
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-200 leading-relaxed">
            Only your group's <strong>Final Project lead</strong> should pick a slot. The slot applies to the
            entire group (<strong>{data.group.name}</strong>) and <strong>cannot be changed</strong> once reserved.
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Choose a time</span>
            <span className="text-slate-500">{available} of {slots.length} available</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" role="radiogroup" aria-label="Available presentation slots">
            {slots.map(s => {
              const isSel = selected === s.slotId;
              return (
                <button
                  key={s.slotId}
                  role="radio"
                  aria-checked={isSel}
                  disabled={s.taken || saving}
                  onClick={() => { setSelected(s.slotId); setError(''); }}
                  className={`min-h-[56px] rounded-xl border px-3 py-2 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                    s.taken
                      ? 'border-slate-700/40 bg-slate-900/30 opacity-50 cursor-not-allowed'
                      : isSel
                        ? 'border-indigo-400 bg-indigo-500/20'
                        : 'border-slate-600/60 bg-slate-900/40 hover:border-indigo-400/60 hover:bg-slate-800'
                  }`}
                >
                  {s.day && <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">{s.day}</span>}
                  <span className={`block text-sm font-semibold font-mono ${s.taken ? 'text-slate-500 line-through' : 'text-slate-100'}`}>
                    {s.label}
                  </span>
                  <span className={`block text-[11px] ${s.taken ? 'text-slate-600' : isSel ? 'text-indigo-300' : 'text-slate-400'}`}>
                    {s.taken ? 'Reserved' : `until ${s.endLabel}`}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedSlot && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl bg-slate-900/60 border border-indigo-500/30">
              <p className="text-sm text-slate-200 flex-1">
                Reserve <strong className="font-mono">{selectedSlot.day ? `${selectedSlot.day} · ` : ''}{selectedSlot.label} – {selectedSlot.endLabel}</strong> for{' '}
                <strong>{data.group.name}</strong>?
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setSelected(null)}
                  disabled={saving}
                  className="flex-1 sm:flex-none px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm font-medium transition-colors min-h-[40px]"
                >
                  Cancel
                </button>
                <button
                  onClick={confirm}
                  disabled={saving}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors min-h-[40px]"
                >
                  {saving ? <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" /> : <CheckCircle2 className="w-4 h-4" aria-hidden="true" />}
                  Confirm Slot
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
