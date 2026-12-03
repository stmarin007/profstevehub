import { useCallback, useEffect, useState } from 'react';
import { loadPizza, dietaryLabel, PIZZA_DISCLAIMER, PIZZA_UPDATED_EVENT, type PizzaState } from '../lib/pizza';
import PizzaRsvpForm from './PizzaRsvpForm';

/** Home page pizza card (students only). Renders nothing unless the instructor opened (or closed) the RSVP. */
export default function PizzaCard({ courseId }: { courseId: string }) {
  const [s, setS] = useState<PizzaState | null>(null);
  const [editing, setEditing] = useState(false);

  const load = useCallback(() => { loadPizza(courseId).then(setS).catch(() => {}); }, [courseId]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    window.addEventListener(PIZZA_UPDATED_EVENT, load);
    return () => window.removeEventListener(PIZZA_UPDATED_EVENT, load);
  }, [load]);

  if (!s?.event) return null;
  const ev = s.event, r = s.rsvp;

  return (
    <div className="rounded-2xl border border-orange-400/30 bg-gradient-to-br from-orange-950/40 via-slate-800 to-slate-800 p-5 space-y-3">
      <div className="flex items-start gap-3">
        <span className="text-3xl" aria-hidden="true">🍕</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-bold text-slate-100">
              {!r ? 'Who wants pizza?' : r.answer === 'yes' ? 'You\u2019re on the pizza list 🎉' : 'No worries, thanks for letting us know!'}
            </p>
            {s.updatedSinceAnswer && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">Updated</span>}
          </div>
          <p className="text-sm text-slate-300">📅 {ev.startsLabel}{ev.note ? ` · 📍 ${ev.note}` : ''}</p>
          {r?.answer === 'yes' && (r.dietary.length > 0 || r.note) && (
            <p className="text-xs text-slate-400 mt-0.5">Dietary: {r.dietary.map(dietaryLabel).join(', ') || '—'}{r.note ? ` · “${r.note}”` : ''}</p>
          )}
          <p className="text-xs text-slate-500 mt-0.5">{ev.accepting ? `RSVP by ${ev.closesLabel}` : 'RSVPs are closed'}</p>
        </div>
      </div>

      {ev.accepting && (!r || editing) && (
        <PizzaRsvpForm courseId={courseId} initial={r} compact onDone={() => { setEditing(false); load(); }} />
      )}
      {ev.accepting && r && !editing && (
        <button onClick={() => setEditing(true)} className="text-xs font-semibold text-orange-300 hover:text-orange-200">Change answer</button>
      )}
      <p className="text-[11px] leading-relaxed text-slate-500">{PIZZA_DISCLAIMER}</p>
    </div>
  );
}
