import { useCallback, useEffect, useState } from 'react';
import { Hand, Keyboard, Play, Lock, Check, X, RotateCcw, Zap, ChevronDown, ChevronUp, Minus, Plus } from 'lucide-react';
import { POINT_CATEGORIES } from '../../mock-data';
import { useAuthStore } from '../../store';
import { cn } from '../../lib';

/**
 * Admin → Extra Points → Live Participation Question (ADDITIVE).
 * Every course except ITSY 2301. Approved responses become normal PointEvents.
 * The manual "Award Points" flow below this panel is unchanged.
 */

const COURSES = [
  { id: 'sec-cy1-f26', label: 'CYBR 4310' },
  { id: 'sec-os1-f26', label: 'ITSY 1371' },
  { id: 'sec-test-f26', label: 'TEST 101' },
];
const CATS = ['participation', 'question', 'bonus', 'challenge'] as const; // Kahoot stays manual
const PRESETS: { label: string; category: typeof CATS[number]; points: number }[] = [
  { label: 'Participation · 3 pts', category: 'participation', points: 3 },
  { label: 'Great Answer · 5 pts',  category: 'question',      points: 5 },
  { label: 'Challenge · 5 pts',     category: 'challenge',     points: 5 },
];
const SETTINGS_KEY = 'psh-live-question-settings';

interface Resp { email: string; username: string; firstName: string; lastName: string; answer: string; respondedAt: string; status: 'pending' | 'approved' | 'declined'; }
interface OpenQ { questionId: string; label: string; category: string; points: number; mode: 'hand' | 'typed'; maxWinners: number; approvedCount: number; createdAt: string; responses: Resp[]; }
interface HistQ { questionId: string; label: string; category: string; points: number; mode: string; maxWinners: number; approvedCount: number; createdAt: string; winners: string[]; }

const fmtTime = (iso: string) => (iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' }) : '');
const fmtDate = (iso: string) => (iso ? new Date(iso).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');

async function post(url: string, body: object) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? `Request failed (${r.status})`);
  return d;
}

export default function LiveQuestionPanel({ onAwarded }: { onAwarded?: () => void }) {
  const { instructorView } = useAuthStore();
  const saved = (() => { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}'); } catch { return {}; } })();

  const [course, setCourse] = useState<string>(COURSES.some(c => c.id === instructorView) ? instructorView : COURSES[0].id);
  const [label, setLabel] = useState('');
  const [category, setCategory] = useState<typeof CATS[number]>(CATS.includes(saved.category) ? saved.category : 'participation');
  const [points, setPoints] = useState<number>(saved.points ?? 3);
  const [mode, setMode] = useState<'hand' | 'typed'>(saved.mode === 'typed' ? 'typed' : 'hand');
  const [maxWinners, setMaxWinners] = useState<number>(saved.maxWinners ?? 1);

  const [open, setOpen] = useState<OpenQ | null>(null);
  const [history, setHistory] = useState<HistQ[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deciding, setDeciding] = useState<string | null>(null);
  const [error, setError] = useState('');

  // Follow the VIEWING bar when it points at an eligible course
  useEffect(() => { if (COURSES.some(c => c.id === instructorView)) setCourse(instructorView); }, [instructorView]);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/instructor/live-questions?courseId=${course}`);
      if (r.ok) { const d = await r.json(); setOpen(d.open ?? null); setHistory(d.history ?? []); }
    } catch { /* transient */ }
  }, [course]);

  useEffect(() => { setOpen(null); setHistory([]); load(); }, [load]);
  useEffect(() => {
    if (!open) return;
    const id = setInterval(load, 3000);
    return () => clearInterval(id);
  }, [open?.questionId, load]);

  async function launch() {
    if (!label.trim()) { setError('Add a Description / Label (e.g. "TCP/IP").'); return; }
    setBusy(true); setError('');
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ category, points, mode, maxWinners }));
      await post('/api/instructor/live-questions/launch', { courseId: course, label, category, points, mode, maxWinners });
      setLabel('');
      await load();
    } catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function decide(email: string, decision: 'approve' | 'decline' | 'reset') {
    if (!open) return;
    setDeciding(email); setError('');
    try {
      await post('/api/instructor/live-questions/decide', { courseId: course, questionId: open.questionId, email, decision });
      await load();
      onAwarded?.();
    } catch (e: any) { setError(e.message); await load(); }
    finally { setDeciding(null); }
  }

  async function close() {
    if (!open) return;
    setBusy(true);
    try { await post('/api/instructor/live-questions/close', { courseId: course, questionId: open.questionId }); await load(); }
    catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  }

  const cat = (k: string) => POINT_CATEGORIES[k as keyof typeof POINT_CATEGORIES];

  return (
    <div className="rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-900/20 via-slate-800 to-slate-800 p-5 space-y-4">
      {/* Header + course */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h3 className="font-semibold text-slate-100 flex items-center gap-2"><Zap className="w-4 h-4 text-amber-400" />Live Participation Question</h3>
          <p className="text-xs text-slate-400 mt-0.5">Ask out loud, students respond in their app, you approve. Points are awarded instantly.</p>
        </div>
        <div className="flex gap-1 bg-slate-900/60 border border-slate-700 rounded-xl p-1">
          {COURSES.map(c => (
            <button key={c.id} onClick={() => setCourse(c.id)} disabled={!!open && c.id !== course}
              className={cn('text-xs px-3 py-1.5 rounded-lg font-semibold transition-colors disabled:opacity-30',
                course === c.id ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-slate-100')}>
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="text-sm text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2">{error}</p>}

      {!open ? (
        /* ── Launch form ─────────────────────────────────────────────────── */
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {PRESETS.map(p => (
              <button key={p.label} onClick={() => { setCategory(p.category); setPoints(p.points); }}
                className={cn('text-xs px-3 py-1.5 rounded-full border transition-colors',
                  category === p.category && points === p.points ? 'bg-amber-500/20 border-amber-500/50 text-amber-200' : 'bg-slate-900/60 border-slate-700 text-slate-400 hover:text-slate-200')}>
                {cat(p.category)?.emoji} {p.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5">
              <label className="block text-xs text-slate-400 mb-1">Description / Label *</label>
              <input value={label} onChange={e => setLabel(e.target.value)} maxLength={120} placeholder='e.g. "TCP/IP", "Encryption"'
                onKeyDown={e => { if (e.key === 'Enter') launch(); }}
                className="w-full bg-slate-900 border border-slate-600 focus:border-amber-500 rounded-lg px-3 py-2 text-sm text-slate-100 outline-none" />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs text-slate-400 mb-1">Category</label>
              <select value={category} onChange={e => setCategory(e.target.value as typeof CATS[number])}
                className="w-full bg-slate-900 border border-slate-600 focus:border-amber-500 rounded-lg px-3 py-2 text-sm text-slate-100 outline-none">
                {CATS.map(c => <option key={c} value={c}>{cat(c)?.emoji} {cat(c)?.label}</option>)}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs text-slate-400 mb-1">Points each</label>
              <input type="number" min={1} max={100} value={points} onChange={e => setPoints(Math.max(1, Number(e.target.value) || 1))}
                className="w-full bg-slate-900 border border-slate-600 focus:border-amber-500 rounded-lg px-3 py-2 text-sm text-slate-100 outline-none" />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs text-slate-400 mb-1">Answers accepted</label>
              <div className="flex items-center bg-slate-900 border border-slate-600 rounded-lg">
                <button onClick={() => setMaxWinners(n => Math.max(1, n - 1))} className="p-2 text-slate-400 hover:text-slate-100"><Minus className="w-3.5 h-3.5" /></button>
                <span className="flex-1 text-center text-sm font-bold text-slate-100">{maxWinners}</span>
                <button onClick={() => setMaxWinners(n => Math.min(50, n + 1))} className="p-2 text-slate-400 hover:text-slate-100"><Plus className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex gap-1 bg-slate-900/60 border border-slate-700 rounded-xl p-1">
              <button onClick={() => setMode('hand')}
                className={cn('flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg font-semibold transition-colors', mode === 'hand' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-100')}>
                <Hand className="w-3.5 h-3.5" /> Raise hand (live answer)
              </button>
              <button onClick={() => setMode('typed')}
                className={cn('flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg font-semibold transition-colors', mode === 'typed' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-100')}>
                <Keyboard className="w-3.5 h-3.5" /> Typed answer
              </button>
            </div>
            <button onClick={launch} disabled={busy || !label.trim()}
              className="ml-auto flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-bold transition-colors">
              <Play className="w-4 h-4" /> Launch question
            </button>
          </div>
        </div>
      ) : (
        /* ── Live question ───────────────────────────────────────────────── */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-400" />
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-lg font-bold text-slate-100 truncate">{cat(open.category)?.emoji} {open.label}</p>
              <p className="text-xs text-slate-400">
                +{open.points} pts · {open.mode === 'hand' ? 'Raise hand' : 'Typed answer'} · {open.responses.length} response{open.responses.length === 1 ? '' : 's'}
              </p>
            </div>
            <div className="text-center px-4 py-2 rounded-xl bg-slate-900/60 border border-slate-700">
              <p className="text-xl font-black text-emerald-400">{open.approvedCount}<span className="text-slate-500 text-base"> / {open.maxWinners}</span></p>
              <p className="text-[10px] text-slate-500 uppercase tracking-wider">Awarded</p>
            </div>
            <button onClick={close} disabled={busy}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-100 text-sm font-semibold transition-colors">
              <Lock className="w-4 h-4" /> Close
            </button>
          </div>

          {open.responses.length === 0 ? (
            <p className="text-center text-sm text-slate-500 py-6">Waiting for responses… students see the question on their Home page.</p>
          ) : (
            <div className="space-y-2">
              {open.responses.map((r, i) => {
                const name = `${r.firstName} ${r.lastName}`.trim() || r.username;
                const full = open.approvedCount >= open.maxWinners;
                return (
                  <div key={r.email} className={cn('flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl border transition-colors',
                    r.status === 'approved' ? 'bg-emerald-500/10 border-emerald-500/40'
                      : r.status === 'declined' ? 'bg-slate-900/40 border-slate-800 opacity-60'
                      : 'bg-slate-900 border-slate-700')}>
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <span className="w-8 h-8 shrink-0 rounded-full bg-slate-800 border border-slate-600 flex items-center justify-center text-xs font-black text-slate-300">#{i + 1}</span>
                      <div className="min-w-0">
                        <p className="text-base font-semibold text-slate-100">{name}</p>
                        <p className="text-[11px] text-slate-500 font-mono">{r.username} · {fmtTime(r.respondedAt)}</p>
                        {open.mode === 'typed' && <p className="text-sm text-slate-300 mt-1 break-words">“{r.answer}”</p>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {r.status === 'pending' ? (
                        <>
                          <button onClick={() => decide(r.email, 'approve')} disabled={deciding === r.email || full}
                            title={full ? 'All points assigned' : `Award +${open.points} pts`}
                            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-sm font-bold transition-colors">
                            <Check className="w-4 h-4" /> Approve
                          </button>
                          <button onClick={() => decide(r.email, 'decline')} disabled={deciding === r.email}
                            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-700 hover:bg-red-600 disabled:opacity-40 text-slate-100 text-sm font-semibold transition-colors">
                            <X className="w-4 h-4" /> Decline
                          </button>
                        </>
                      ) : (
                        <>
                          <span className={cn('text-xs font-bold px-2.5 py-1 rounded-full border',
                            r.status === 'approved' ? 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10' : 'text-slate-400 border-slate-600')}>
                            {r.status === 'approved' ? `+${open.points} pts` : 'Declined'}
                          </span>
                          <button onClick={() => decide(r.email, 'reset')} disabled={deciding === r.email} title="Undo"
                            className="p-2 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-slate-700 transition-colors">
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* History */}
      {history.length > 0 && (
        <div className="border-t border-slate-700/60 pt-3">
          <button onClick={() => setShowHistory(s => !s)} className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200">
            {showHistory ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />} Recent questions ({history.length})
          </button>
          {showHistory && (
            <div className="mt-2 space-y-1.5">
              {history.map(h => (
                <div key={h.questionId} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs bg-slate-900/50 border border-slate-800 rounded-lg px-3 py-2">
                  <span className="text-slate-200 font-medium">{cat(h.category)?.emoji} {h.label}</span>
                  <span className="text-slate-500">{fmtDate(h.createdAt)} · +{h.points} pts · {h.approvedCount}/{h.maxWinners} awarded</span>
                  <span className="text-emerald-300 ml-auto">{h.winners.join(', ') || '—'}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
