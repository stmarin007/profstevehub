import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { DIETARY_OPTIONS, sendPizzaAnswer, type PizzaRsvp } from '../lib/pizza';

/** Yes / No + dietary step. Shared by the celebration pop-up and the Home card. */
export default function PizzaRsvpForm({ courseId, initial, onDone, compact = false }: {
  courseId: string; initial?: PizzaRsvp | null; onDone: (answer: 'yes' | 'no') => void; compact?: boolean;
}) {
  const [step, setStep] = useState<'ask' | 'diet'>(initial?.answer === 'yes' ? 'diet' : 'ask');
  const [dietary, setDietary] = useState<string[]>(initial?.dietary ?? []);
  const [note, setNote] = useState(initial?.note ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function toggle(id: string) {
    setDietary(cur => {
      if (id === 'none') return cur.includes('none') ? [] : ['none'];
      const next = cur.filter(x => x !== 'none');
      return next.includes(id) ? next.filter(x => x !== id) : [...next, id];
    });
  }
  async function save(answer: 'yes' | 'no') {
    setSaving(true); setError('');
    try { await sendPizzaAnswer(courseId, answer, answer === 'yes' ? dietary : [], answer === 'yes' ? note : ''); onDone(answer); }
    catch (e: any) { setError(e?.message ?? 'Could not save your answer.'); }
    finally { setSaving(false); }
  }

  if (step === 'ask') {
    return (
      <div className="space-y-2">
        <div className={`flex ${compact ? 'flex-row' : 'flex-col sm:flex-row'} gap-2`}>
          <button onClick={() => setStep('diet')} disabled={saving}
            className="flex-1 px-5 py-3 rounded-xl bg-orange-500 hover:bg-orange-400 text-white font-bold text-sm shadow-lg shadow-orange-500/20 transition-colors">
            🍕 Yes, count me in!
          </button>
          <button onClick={() => save('no')} disabled={saving}
            className="flex-1 px-5 py-3 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-100 font-semibold text-sm transition-colors">
            {saving ? <Loader2 className="w-4 h-4 animate-spin inline" /> : 'No thanks'}
          </button>
        </div>
        {error && <p className="text-xs text-red-300">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold text-slate-100">Any dietary needs? <span className="font-normal text-slate-400">Tap any that apply.</span></p>
      <div className="flex flex-wrap gap-2">
        {DIETARY_OPTIONS.map(o => {
          const on = dietary.includes(o.id);
          return (
            <button key={o.id} type="button" onClick={() => toggle(o.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${on ? 'bg-orange-500/20 border-orange-400 text-orange-200' : 'bg-slate-800 border-slate-600 text-slate-300 hover:border-slate-400'}`}>
              {on ? '✓ ' : ''}{o.label}
            </button>
          );
        })}
      </div>
      <input value={note} onChange={e => setNote(e.target.value.slice(0, 150))} maxLength={150}
        placeholder={dietary.includes('other') ? 'Tell us what to avoid (required for "Other")' : 'Anything else we should know? (optional)'}
        className="w-full bg-slate-900 border border-slate-600 focus:border-orange-400 rounded-lg px-3 py-2 text-sm text-slate-100 outline-none" />
      <div className="flex gap-2">
        <button onClick={() => save('yes')} disabled={saving || (dietary.includes('other') && !note.trim())}
          className="flex-1 px-5 py-3 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-40 text-white font-bold text-sm transition-colors">
          {saving ? <Loader2 className="w-4 h-4 animate-spin inline" /> : 'Save — I\u2019m in! 🍕'}
        </button>
        <button onClick={() => setStep('ask')} disabled={saving} className="px-4 py-3 rounded-xl bg-slate-800 text-slate-300 text-sm">Back</button>
      </div>
      {error && <p className="text-xs text-red-300">{error}</p>}
    </div>
  );
}
