import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Lock, Loader2 } from 'lucide-react';
import { cn } from '../lib';

/** Courses with the attendance feature (keep in sync with api/src/lib/attendance.ts). */
export const ATTENDANCE_COURSE_IDS = ['sec-os1-f26'];

interface HistoryItem { sessionId: string; date: string; label: string; status: 'present' | 'absent' | 'excused' | 'pending'; }
interface AttState {
  enabled: boolean;
  open: { sessionId: string; label: string; checkedIn: boolean; checkedInAt: string | null; locked: boolean } | null;
  summary: { present: number; absent: number; excused: number; counted: number; pct: number | null };
  history: HistoryItem[];
}

const DOT: Record<HistoryItem['status'], string> = {
  present: 'bg-emerald-400',
  absent:  'bg-red-400',
  excused: 'bg-sky-400',
  pending: 'bg-slate-500',
};

const fmtTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';

/** Student attendance card — check in with the code your instructor writes on the whiteboard. */
export default function AttendanceCard({ courseId }: { courseId: string }) {
  const [state, setState] = useState<AttState | null>(null);
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [justChecked, setJustChecked] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/student/attendance?courseId=${courseId}`);
      if (r.ok) setState(await r.json());
    } catch { /* ignore transient errors */ }
  }, [courseId]);

  useEffect(() => {
    load();
    const id = setInterval(load, 15000); // picks up "attendance opened" without a refresh
    return () => clearInterval(id);
  }, [load]);

  async function checkIn() {
    if (code.length < 4 || submitting) return;
    setSubmitting(true); setError('');
    try {
      const r = await fetch('/api/student/attendance/check-in', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId, code }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setError(d.error ?? 'Could not check in.'); setCode(''); inputRef.current?.focus(); }
      else { setJustChecked(true); setCode(''); }
      await load();
    } finally { setSubmitting(false); }
  }

  if (!state?.enabled) return null;
  const { open, summary, history } = state;
  const pct = summary.pct;

  // ── Open & not yet checked in ──────────────────────────────────────────────
  if (open && !open.checkedIn) {
    return (
      <div className="relative overflow-hidden rounded-2xl border border-teal-500/40 bg-gradient-to-br from-teal-900/40 via-slate-800 to-slate-800 p-5 shadow-lg shadow-teal-500/10">
        <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-teal-500/10 blur-3xl pointer-events-none" />
        <div className="relative flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-teal-400" />
              </span>
              <span className="text-xs font-semibold uppercase tracking-widest text-teal-300">Attendance is open</span>
            </div>
            <h3 className="text-lg font-bold text-slate-100 mt-1">{open.label} — mark yourself present</h3>
            <p className="text-sm text-slate-400">Enter the code written on the whiteboard.</p>
          </div>

          {open.locked ? (
            <div className="flex items-center gap-2 text-amber-300 text-sm bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-3">
              <Lock className="w-4 h-4 shrink-0" /> Too many incorrect attempts — please see your instructor.
            </div>
          ) : (
            <form onSubmit={e => { e.preventDefault(); checkIn(); }} className="flex items-center gap-2">
              <input
                ref={inputRef}
                value={code}
                onChange={e => { setError(''); setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4)); }}
                placeholder="CODE"
                autoComplete="off" autoCapitalize="characters" spellCheck={false} inputMode="text"
                aria-label="Attendance code"
                className="w-32 sm:w-36 text-center font-mono text-2xl font-bold tracking-[0.35em] uppercase bg-slate-900/80 border border-slate-600 focus:border-teal-400 focus:ring-2 focus:ring-teal-500/30 rounded-xl py-2.5 text-slate-100 placeholder:text-slate-600 placeholder:tracking-[0.2em] outline-none transition"
              />
              <button
                type="submit"
                disabled={code.length < 4 || submitting}
                className="flex items-center gap-2 px-5 py-3 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold text-sm transition-colors"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ClipboardCheck className="w-4 h-4" />}
                I'm Here
              </button>
            </form>
          )}
        </div>
        {error && <p className="relative mt-3 text-sm text-red-300">{error}</p>}
      </div>
    );
  }

  // ── Checked in (open) or summary (closed) ─────────────────────────────────
  return (
    <div className="rounded-2xl border border-slate-700 bg-slate-800 p-5">
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        {open?.checkedIn ? (
          <div className="flex items-center gap-3 flex-1">
            <div className={cn('w-11 h-11 rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center', justChecked && 'animate-bounce')}>
              <CheckCircle2 className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <p className="font-semibold text-slate-100">You're checked in for {open.label}</p>
              <p className="text-xs text-slate-400">Recorded at {fmtTime(open.checkedInAt)} · thanks for being here!</p>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3 flex-1">
            <div className="w-11 h-11 rounded-full bg-teal-500/10 border border-teal-500/30 flex items-center justify-center">
              <ClipboardCheck className="w-5 h-5 text-teal-400" />
            </div>
            <div>
              <p className="font-semibold text-slate-100">Attendance</p>
              <p className="text-xs text-slate-400">
                {summary.counted === 0
                  ? 'During class your instructor will share a code — check in here.'
                  : `${summary.present} of ${summary.counted} classes attended${summary.excused ? ` · ${summary.excused} excused` : ''}`}
              </p>
            </div>
          </div>
        )}

        {summary.counted > 0 && (
          <div className="flex items-center gap-4">
            <div className="flex flex-wrap gap-1 max-w-[220px]" aria-label="Attendance history">
              {history.slice(0, 16).reverse().map(h => (
                <span key={h.sessionId} title={`${h.label}: ${h.status}`} className={cn('w-2.5 h-2.5 rounded-full', DOT[h.status])} />
              ))}
            </div>
            <div className="text-right">
              <p className={cn('text-2xl font-black',
                pct === null ? 'text-slate-400' : pct >= 90 ? 'text-emerald-400' : pct >= 75 ? 'text-blue-400' : pct >= 60 ? 'text-amber-400' : 'text-red-400')}>
                {pct === null ? '—' : `${pct}%`}
              </p>
              <p className="text-[11px] text-slate-500 uppercase tracking-wider">Attendance</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
