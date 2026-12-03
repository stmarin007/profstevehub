import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Download, Lock, Play, RefreshCw, RotateCcw, Save, Trash2, Undo2 } from 'lucide-react';
import { ALL_SECTIONS } from '../mock-data';
import { ARCHIVED_COURSE_IDS } from '../components/InstructorCourseTabs';
import { useAuthStore } from '../store';
import { dietaryLabel, PIZZA_DISCLAIMER } from '../lib/pizza';

/**
 * Admin → 🍕 Pizza Party (ADDITIVE). One end-of-course celebration per course.
 * Draft → Open (students get the pop-up + Home card) → Closed. Separate from grades.
 */
const COURSES = ALL_SECTIONS.filter(s => !ARCHIVED_COURSE_IDS.includes(s.sectionId));
const REMIND_DAYS = 14;

interface Person { email: string; firstName: string; lastName: string; answer: 'yes' | 'no' | null; dietary: string[]; note: string; answeredAt: string; }
interface Data {
  enabled: boolean;
  event: null | { startsAtLocal: string; startsLabel: string; closesAtLocal: string; closesLabel: string; closesDefault: boolean; note: string; status: 'draft' | 'open' | 'closed'; accepting: boolean; updatedAt: string };
  counts?: { yes: number; no: number; none: number; total: number };
  dietarySummary?: Record<string, number>;
  people?: Person[];
}

async function post(url: string, body: object) {
  const r = await fetch(url, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? `Request failed (${r.status})`);
  return d;
}

export default function AdminPizza() {
  const { instructorView } = useAuthStore();
  const [course, setCourse] = useState<string>(COURSES.some(c => c.sectionId === instructorView) ? instructorView : (COURSES[0]?.sectionId ?? ''));
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [closesAt, setClosesAt] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [reminders, setReminders] = useState<{ id: string; code: string; end: string }[]>([]);

  const load = useCallback(async () => {
    if (!course) return;
    setLoading(true);
    try {
      const r = await fetch(`/api/instructor/pizza?courseId=${encodeURIComponent(course)}`, { credentials: 'include' });
      const d: Data = await r.json();
      setData(d);
      setStartsAt(d.event?.startsAtLocal ?? ''); setClosesAt(d.event?.closesAtLocal ?? ''); setNote(d.event?.note ?? '');
    } catch { setData(null); }
    finally { setLoading(false); }
  }, [course]);
  useEffect(() => { setError(''); setMsg(''); load(); }, [load]);

  // Live refresh while open
  useEffect(() => {
    if (data?.event?.status !== 'open') return;
    const id = setInterval(load, 15000);
    return () => clearInterval(id);
  }, [data?.event?.status, load]);

  // Reminder: courses ending within 14 days that have no pizza party yet (never turns anything on)
  useEffect(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const soon = COURSES.filter(c => {
      const end = new Date(`${c.endDate}T00:00:00`);
      const days = (end.getTime() - today.getTime()) / 86400000;
      return days >= 0 && days <= REMIND_DAYS;
    });
    Promise.all(soon.map(async c => {
      try {
        const r = await fetch(`/api/instructor/pizza?courseId=${c.sectionId}`, { credentials: 'include' });
        const d = await r.json();
        return d.enabled && !d.event ? { id: c.sectionId, code: c.courseCode, end: new Date(`${c.endDate}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) } : null;
      } catch { return null; }
    })).then(list => setReminders(list.filter(Boolean) as any));
  }, [data?.event]);

  async function run(fn: () => Promise<unknown>, okMsg: string) {
    setBusy(true); setError(''); setMsg('');
    try { await fn(); setMsg(okMsg); await load(); }
    catch (e: any) { setError(e?.message ?? 'Something went wrong.'); }
    finally { setBusy(false); }
  }

  const ev = data?.event ?? null;
  const people = data?.people ?? [];
  const yes = people.filter(p => p.answer === 'yes');
  const notAnswered = people.filter(p => !p.answer);
  const courseCode = COURSES.find(c => c.sectionId === course)?.courseCode ?? course;

  const summaryText = useMemo(() => {
    if (!ev || !data?.counts) return '';
    const diet = Object.entries(data.dietarySummary ?? {}).map(([k, n]) => `${dietaryLabel(k)} ${n}`).join(', ') || 'none reported';
    const notes = yes.filter(p => p.note).map(p => `- ${p.firstName} ${p.lastName}: ${p.note}`).join('\n');
    return `${courseCode} pizza party — ${ev.startsLabel}${ev.note ? ` (${ev.note})` : ''}\nYes: ${data.counts.yes} · No: ${data.counts.no} · Not answered: ${data.counts.none} (of ${data.counts.total})\nDietary: ${diet}${notes ? `\nNotes:\n${notes}` : ''}`;
  }, [ev, data, yes, courseCode]);

  function exportCsv() {
    const rows = [['Last Name', 'First Name', 'Email', 'Answer', 'Dietary', 'Note', 'Answered At'],
      ...people.map(p => [p.lastName, p.firstName, p.email, p.answer ?? 'not answered', p.dietary.map(dietaryLabel).join('; '), p.note, p.answeredAt ? new Date(p.answeredAt).toLocaleString() : ''])];
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `${courseCode.replace(/\s+/g, '')}-pizza-rsvp.csv`; a.click();
    URL.revokeObjectURL(a.href);
  }

  const statusBadge = !ev ? null : ev.status === 'draft'
    ? <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-slate-700 text-slate-300 border border-slate-600">Draft — students can't see it</span>
    : ev.accepting
      ? <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/40">● Open — collecting RSVPs</span>
      : <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/40">Closed — RSVPs locked</span>;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-100">🍕 Pizza Party</h2>
        <p className="text-sm text-slate-400">End-of-course celebration RSVP. Students see nothing until you open it. Not connected to grades.</p>
      </div>

      {reminders.length > 0 && (
        <div className="rounded-2xl border border-orange-400/40 bg-orange-500/10 p-4 space-y-2">
          {reminders.map(r => (
            <div key={r.id} className="flex items-center gap-3 flex-wrap text-sm">
              <span className="text-orange-200">🍕 <strong>{r.code}</strong> ends {r.end}. Set up the pizza party?</span>
              <button onClick={() => setCourse(r.id)} className="px-3 py-1 rounded-lg bg-orange-500 hover:bg-orange-400 text-white text-xs font-semibold">Set it up</button>
            </div>
          ))}
        </div>
      )}

      <div className="flex gap-1 bg-slate-800 border border-slate-700 rounded-xl p-1 w-fit flex-wrap">
        {COURSES.map(c => (
          <button key={c.sectionId} onClick={() => setCourse(c.sectionId)} disabled={busy}
            className={`text-xs px-3 py-1.5 rounded-lg font-semibold transition-colors ${course === c.sectionId ? 'bg-orange-500 text-white' : 'text-slate-400 hover:text-slate-100'}`}>
            {c.courseCode}
          </button>
        ))}
      </div>

      {error && <div className="text-sm text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-2.5">{error}</div>}
      {msg && <div className="text-sm text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-2.5">{msg}</div>}

      {loading && !data ? <p className="text-sm text-slate-500 flex items-center gap-2"><RefreshCw className="w-4 h-4 animate-spin" />Loading…</p> : (
        <>
          {/* Setup */}
          <div className="rounded-2xl border border-slate-700 bg-slate-800 p-5 space-y-4">
            <div className="flex items-center gap-3 flex-wrap">
              <p className="font-semibold text-slate-100 flex-1">{ev ? 'Party details' : `Set up the pizza party for ${courseCode}`}</p>
              {statusBadge}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className="text-xs text-slate-400">Date &amp; time (Central) *
                <input type="datetime-local" value={startsAt} onChange={e => setStartsAt(e.target.value)}
                  className="mt-1 w-full bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-100 [color-scheme:dark]" />
              </label>
              <label className="text-xs text-slate-400">RSVPs close (optional)
                <input type="datetime-local" value={closesAt} onChange={e => setClosesAt(e.target.value)}
                  className="mt-1 w-full bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-100 [color-scheme:dark]" />
                <span className="block mt-1 text-[11px] text-slate-500">Leave empty → 1 hour before the party.</span>
              </label>
              <label className="text-xs text-slate-400">Where / note (optional)
                <input value={note} onChange={e => setNote(e.target.value)} maxLength={200} placeholder="e.g. IT306, during the last class"
                  className="mt-1 w-full bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-100" />
              </label>
            </div>
            {ev && <p className="text-xs text-slate-400">Students see: <strong className="text-slate-200">{ev.startsLabel}</strong>{ev.note ? ` · ${ev.note}` : ''} · RSVP by {ev.closesLabel}{ev.closesDefault ? ' (default)' : ''}</p>}
            <div className="flex flex-wrap gap-2">
              <button onClick={() => run(() => post('/api/instructor/pizza/save', { courseId: course, startsAtLocal: startsAt, closesAtLocal: closesAt, note }), ev ? 'Details updated.' : 'Saved as a draft. Open it when you\u2019re ready.')}
                disabled={busy || !startsAt} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-white text-sm font-semibold">
                <Save className="w-4 h-4" />{ev ? 'Save changes' : 'Save draft'}
              </button>
              {ev && ev.status !== 'open' && (
                <button onClick={() => run(() => post('/api/instructor/pizza/status', { courseId: course, status: 'open' }), 'Open! Students will see the pizza pop-up the next time they open the app.')}
                  disabled={busy} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-white text-sm font-bold">
                  <Play className="w-4 h-4" />{ev.status === 'closed' ? 'Reopen RSVPs' : 'Open — send the pop-up'}
                </button>
              )}
              {ev && ev.status === 'open' && (
                <button onClick={() => run(() => post('/api/instructor/pizza/status', { courseId: course, status: 'closed' }), 'RSVPs closed. The list is kept.')}
                  disabled={busy} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-sm font-semibold">
                  <Lock className="w-4 h-4" />Close RSVPs
                </button>
              )}
              {ev && ev.status !== 'draft' && (
                <button onClick={() => run(() => post('/api/instructor/pizza/status', { courseId: course, status: 'draft' }), 'Back to draft — hidden from students.')}
                  disabled={busy} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm"><Undo2 className="w-4 h-4" />Hide (draft)</button>
              )}
              {ev && (
                <button onClick={() => { if (confirm(`Delete the ${courseCode} pizza party and ALL answers? This cannot be undone.`)) run(() => post('/api/instructor/pizza/reset', { courseId: course }), 'Pizza party removed.'); }}
                  disabled={busy} className="ml-auto flex items-center gap-2 px-3 py-2 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 text-sm"><Trash2 className="w-4 h-4" />Delete</button>
              )}
            </div>
            <p className="text-[11px] text-slate-500 border-t border-slate-700/60 pt-3">Disclaimer shown to students: “{PIZZA_DISCLAIMER}”</p>
          </div>

          {/* Headcount */}
          {ev && data?.counts && (
            <div className="rounded-2xl border border-slate-700 bg-slate-800 overflow-hidden">
              <div className="flex items-center gap-3 flex-wrap px-5 py-4 border-b border-slate-700">
                <p className="font-semibold text-slate-100 flex-1">Headcount</p>
                <button onClick={() => { navigator.clipboard.writeText(summaryText); setMsg('Headcount copied.'); }} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 text-xs font-semibold"><Copy className="w-3.5 h-3.5" />Copy headcount</button>
                <button onClick={exportCsv} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 text-xs font-semibold"><Download className="w-3.5 h-3.5" />Export CSV</button>
                <button onClick={load} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-700" title="Refresh"><RotateCcw className="w-4 h-4" /></button>
              </div>
              <div className="p-5 space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-xl bg-orange-500/10 border border-orange-500/30 p-3 text-center"><p className="text-3xl font-black text-orange-300">{data.counts.yes}</p><p className="text-xs text-slate-400">🍕 Yes</p></div>
                  <div className="rounded-xl bg-slate-900/60 border border-slate-700 p-3 text-center"><p className="text-3xl font-black text-slate-200">{data.counts.no}</p><p className="text-xs text-slate-400">No</p></div>
                  <div className="rounded-xl bg-slate-900/60 border border-slate-700 p-3 text-center"><p className="text-3xl font-black text-slate-400">{data.counts.none}</p><p className="text-xs text-slate-400">Not answered (of {data.counts.total})</p></div>
                </div>
                <div className="text-sm text-slate-300">
                  <strong className="text-slate-100">Dietary:</strong>{' '}
                  {Object.keys(data.dietarySummary ?? {}).length === 0 ? <span className="text-slate-500">none reported</span>
                    : Object.entries(data.dietarySummary ?? {}).map(([k, n]) => <span key={k} className="inline-block mr-2 mb-1 px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-xs">{dietaryLabel(k)} · {n}</span>)}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-xs text-slate-400"><tr><th className="text-left py-2">Student</th><th className="text-left py-2">Answer</th><th className="text-left py-2">Dietary</th><th className="text-left py-2">Note</th></tr></thead>
                    <tbody className="divide-y divide-slate-700/60">
                      {[...yes, ...people.filter(p => p.answer === 'no'), ...notAnswered].map(p => (
                        <tr key={p.email}>
                          <td className="py-2 text-slate-100">{p.lastName}, {p.firstName}</td>
                          <td className="py-2">{p.answer === 'yes' ? <span className="text-orange-300 font-semibold">🍕 Yes</span> : p.answer === 'no' ? <span className="text-slate-300">No</span> : <span className="text-slate-500 italic">Not answered</span>}</td>
                          <td className="py-2 text-xs text-slate-300">{p.dietary.map(dietaryLabel).join(', ') || '—'}</td>
                          <td className="py-2 text-xs text-slate-400">{p.note || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
