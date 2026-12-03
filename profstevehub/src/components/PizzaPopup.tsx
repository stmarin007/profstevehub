import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { useAuthStore } from '../store';
import { loadPizza, PIZZA_DISCLAIMER, type PizzaState } from '../lib/pizza';
import PizzaRsvpForm from './PizzaRsvpForm';

/**
 * End-of-course celebration pop-up (students only). Appears only when the instructor has OPENED
 * the pizza RSVP for the student's active course; at most once, plus once more on a later day if
 * still unanswered (decided by the server). Never blocks the app — ✕, Esc and "Decide later" close it.
 */
export default function PizzaPopup() {
  const { user, activeSection } = useAuthStore();
  const courseId = activeSection?.sectionId ?? '';
  const [state, setState] = useState<PizzaState | null>(null);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<'yes' | 'no' | null>(null);

  useEffect(() => {
    setOpen(false); setDone(null); setState(null);
    if (!user || user.role === 'instructor' || !courseId) return;
    let alive = true;
    loadPizza(courseId).then(s => {
      if (!alive || !s.event || !s.showPopup) return;
      setState(s); setOpen(true);
      fetch('/api/student/pizza/popup-seen', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ courseId }) }).catch(() => {});
    }).catch(() => {});
    return () => { alive = false; };
  }, [user, courseId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const confetti = useMemo(() => Array.from({ length: 36 }, (_, i) => ({
    left: Math.random() * 100, delay: Math.random() * 0.6, dur: 1.8 + Math.random() * 1.4,
    color: ['#fb923c', '#facc15', '#f87171', '#4ade80', '#38bdf8', '#c084fc'][i % 6], rot: Math.random() * 360,
  })), [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open || !state?.event) return null;
  const ev = state.event;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Who wants pizza?" onClick={() => setOpen(false)}>
      <style>{`@keyframes psh-confetti{0%{transform:translateY(-10vh) rotate(0)}100%{transform:translateY(110vh) rotate(720deg)}}
        @media (prefers-reduced-motion: reduce){.psh-confetti{display:none}}`}</style>
      <div className="pointer-events-none fixed inset-0 overflow-hidden psh-confetti" aria-hidden="true">
        {confetti.map((c, i) => (
          <span key={i} style={{ position: 'absolute', top: 0, left: `${c.left}%`, width: 8, height: 14, background: c.color, borderRadius: 2,
            transform: `rotate(${c.rot}deg)`, animation: `psh-confetti ${c.dur}s ease-in ${c.delay}s 1 forwards` }} />
        ))}
      </div>

      <div className="relative w-full max-w-md rounded-3xl border border-orange-400/40 bg-gradient-to-br from-orange-950/80 via-slate-900 to-slate-900 p-6 shadow-2xl shadow-orange-500/20" onClick={e => e.stopPropagation()}>
        <button onClick={() => setOpen(false)} className="absolute top-3 right-3 p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10" aria-label="Close"><X className="w-4 h-4" /></button>

        {done ? (
          <div className="text-center space-y-3 py-4">
            <div className="text-6xl">{done === 'yes' ? '🎉' : '👍'}</div>
            <p className="text-xl font-bold text-white">{done === 'yes' ? 'You\u2019re on the pizza list!' : 'No worries, thanks for letting us know!'}</p>
            {done === 'yes' && <p className="text-sm text-slate-300">See you {ev.startsLabel}{ev.note ? ` · ${ev.note}` : ''}.</p>}
            <p className="text-xs text-slate-500">You can change your answer from your Home page.</p>
            <button onClick={() => setOpen(false)} className="mt-2 px-6 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-sm font-semibold">Close</button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="text-center space-y-1">
              <div className="text-6xl animate-bounce" aria-hidden="true">🍕</div>
              <p className="text-xs font-bold uppercase tracking-widest text-orange-300">{activeSection?.courseCode} · end-of-course celebration</p>
              <h2 className="text-2xl font-black text-white">Class is almost over — let&apos;s celebrate!</h2>
              <p className="text-base text-slate-200">Who wants pizza?</p>
            </div>
            <div className="rounded-xl bg-slate-900/70 border border-slate-700 px-4 py-3 text-sm text-slate-200 space-y-1">
              <p>📅 <strong>{ev.startsLabel}</strong></p>
              {ev.note && <p>📍 {ev.note}</p>}
              <p className="text-xs text-slate-400">RSVP by {ev.closesLabel}</p>
            </div>
            <PizzaRsvpForm courseId={courseId} onDone={a => setDone(a)} />
            <button onClick={() => setOpen(false)} className="w-full text-xs text-slate-400 hover:text-slate-200 underline-offset-2 hover:underline">Decide later</button>
            <p className="text-[11px] leading-relaxed text-slate-400 border-t border-slate-700/60 pt-3">{PIZZA_DISCLAIMER}</p>
          </div>
        )}
      </div>
    </div>
  );
}
