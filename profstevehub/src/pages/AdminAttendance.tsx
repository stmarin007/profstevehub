import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ClipboardCheck, Download, Lock, Play, RefreshCw, RotateCcw, Trash2, Users, Check, X, StickyNote, AlertTriangle,
} from 'lucide-react';
import { cn } from '../lib';

/**
 * Admin → Attendance (ITSY 1371 only).
 * Open a session → write the code on the whiteboard → watch the live roster → close it.
 * Below: full report (click any cell to edit status + add a note) + CSV export + wipe.
 * The attendance % feeds the "Attendance" rubric category automatically.
 */

const COURSE_ID = 'sec-os1-f26';
const COURSE_LABEL = 'ITSY 1371 — OSINT and Introductory Security Analysis';

type Status = 'present' | 'absent' | 'excused';
interface Session { sessionId: string; date: string; label: string; code: string; status: 'open' | 'closed'; openedAt: string; closedAt: string | null; }
interface Student { email: string; firstName: string; lastName: string; username: string; summary: { present: number; absent: number; excused: number; counted: number; pct: number | null }; }
interface Rec { status: Status; checkedInAt: string | null; source: string; note: string; }
interface Report { enabled: boolean; today: { date: string; label: string }; sessions: Session[]; students: Student[]; records: Record<string, Record<string, Rec>>; }

const fmtTime = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
const pctColor = (p: number | null) =>
  p === null ? 'text-slate-500' : p >= 90 ? 'text-emerald-400' : p >= 75 ? 'text-blue-400' : p >= 60 ? 'text-amber-400' : 'text-red-400';

async function post(url: string, body: object) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) {
    const d = await r.json().catch(() => ({}));
    throw new Error(d.error ?? `Request failed (${r.status})`);
  }
  return r.json().catch(() => ({}));
}

export default function AdminAttendance() {
  const [data, setData] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<{ sessionId: string; email: string } | null>(null);
  const [editStatus, setEditStatus] = useState<Status>('present');
  const [editNote, setEditNote] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/instructor/attendance?courseId=${COURSE_ID}`);
      if (r.ok) setData(await r.json());
      else setError('Could not load attendance.');
    } catch { setError('Could not load attendance.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const open = data?.sessions.find(s => s.status === 'open') ?? null;

  // Live refresh while a session is open
  useEffect(() => {
    if (!open) return;
    const id = setInterval(load, 4000);
    return () => clearInterval(id);
  }, [open?.sessionId, load]);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true); setError('');
    try { await fn(); await load(); }
    catch (e: any) { setError(e?.message ?? 'Something went wrong.'); }
    finally { setBusy(false); }
  }

  const todaysClosed = useMemo(
    () => data?.sessions.filter(s => s.date === data.today.date && s.status === 'closed').slice(-1)[0] ?? null,
    [data],
  );

  function setStatus(sessionId: string, email: string, status: Status, note?: string) {
    // optimistic update
    setData(d => {
      if (!d) return d;
      const prev = d.records[sessionId]?.[email];
      const recs = { ...d.records, [sessionId]: { ...(d.records[sessionId] ?? {}), [email]: { status, checkedInAt: prev?.checkedInAt ?? null, source: 'instructor', note: note ?? prev?.note ?? '' } } };
      return { ...d, records: recs };
    });
    return post('/api/instructor/attendance/set', { courseId: COURSE_ID, sessionId, email, status, ...(note !== undefined ? { note } : {}) })
      .then(load)
      .catch(e => { setError(e.message); load(); });
  }

  function openEditor(sessionId: string, email: string, current: Status | 'pending') {
    setEditing({ sessionId, email });
    setEditStatus(current === 'pending' ? 'present' : current);
    setEditNote(data?.records[sessionId]?.[email]?.note ?? '');
  }

  async function saveEdit() {
    if (!editing) return;
    setSaving(true);
    try { await setStatus(editing.sessionId, editing.email, editStatus, editNote); setEditing(null); }
    finally { setSaving(false); }
  }

  function wipeAll() {
    const typed = window.prompt('This permanently deletes ALL attendance sessions and records for ITSY 1371, and resets the Attendance grade for every student.\n\nType WIPE to confirm.');
    if (typed !== 'WIPE') return;
    run(() => post('/api/instructor/attendance/wipe', { courseId: COURSE_ID, confirm: 'WIPE' }));
  }

  function exportCsv() {
    if (!data) return;
    const header = ['Last Name', 'First Name', 'Username', 'Email', ...data.sessions.map(s => s.label), 'Present', 'Absent', 'Excused', 'Attendance %'];
    const rows = data.students.map(st => [
      st.lastName, st.firstName, st.username, st.email,
      ...data.sessions.map(s => {
        const r = data.records[s.sessionId]?.[st.email];
        const n = r?.note ? ` (${r.note})` : '';
        if (r?.status === 'present') return `Present${n}`;
        if (r?.status === 'excused') return `Excused${n}`;
        if (r?.status === 'absent' && n) return `Absent${n}`;
        return s.status === 'open' ? '' : 'Absent';
      }),
      st.summary.present, st.summary.absent, st.summary.excused, st.summary.pct ?? '',
    ]);
    const csv = [header, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `ITSY1371-attendance-${data.today.date}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  if (loading) return <div className="flex items-center justify-center py-16 text-slate-500"><RefreshCw className="w-4 h-4 animate-spin mr-2" />Loading attendance…</div>;
  if (!data?.enabled) return <p className="text-slate-500 text-sm py-8 text-center">Attendance is not enabled.</p>;

  const students = data.students;
  const openRecs = open ? data.records[open.sessionId] ?? {} : {};
  const checkedIn = open ? students.filter(s => ['present', 'excused'].includes(openRecs[s.email]?.status)) : [];
  const notYet = open ? students.filter(s => !['present', 'excused'].includes(openRecs[s.email]?.status)) : [];
  const graded = students.filter(s => s.summary.pct !== null);
  const classAvg = graded.length ? Math.round(graded.reduce((a, s) => a + (s.summary.pct ?? 0), 0) / graded.length) : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2"><ClipboardCheck className="w-5 h-5 text-teal-400" />Attendance</h2>
          <p className="text-sm text-slate-400">{COURSE_LABEL} · counts toward the <span className="text-slate-200 font-medium">Attendance</span> grade category</p>
        </div>
        <button onClick={load} className="p-2 text-slate-400 hover:text-slate-200 hover:bg-slate-700 rounded-lg transition-colors" title="Refresh">
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {error && <div className="text-sm text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-2.5">{error}</div>}

      {/* ── Live session panel ─────────────────────────────────────────────── */}
      {open ? (
        <div className="rounded-2xl border border-teal-500/40 bg-gradient-to-br from-teal-900/30 via-slate-800 to-slate-800 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center gap-6">
            <div className="flex-1 text-center lg:text-left">
              <div className="flex items-center justify-center lg:justify-start gap-2">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-teal-400" />
                </span>
                <span className="text-xs font-semibold uppercase tracking-widest text-teal-300">Open · {open.label}</span>
              </div>
              <p className="font-mono font-black text-6xl sm:text-7xl tracking-[0.25em] text-slate-50 mt-3 select-all">{open.code}</p>
              <p className="text-sm text-slate-400 mt-2">Write this code on the whiteboard. Students enter it on their Home page.</p>
            </div>
            <div className="flex lg:flex-col items-center gap-3 justify-center">
              <div className="text-center px-6 py-3 rounded-2xl bg-slate-900/60 border border-slate-700">
                <p className="text-3xl font-black text-emerald-400">{checkedIn.length}<span className="text-slate-500 text-xl font-bold"> / {students.length}</span></p>
                <p className="text-[11px] text-slate-500 uppercase tracking-wider">Checked in</p>
              </div>
              <button
                onClick={() => run(() => post('/api/instructor/attendance/close', { courseId: COURSE_ID, sessionId: open.sessionId }))}
                disabled={busy}
                className="flex items-center gap-2 px-5 py-3 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-semibold text-sm transition-colors"
              >
                <Lock className="w-4 h-4" /> Close Attendance
              </button>
            </div>
          </div>


          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-400" /> Checked in ({checkedIn.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {checkedIn.length === 0 && <p className="text-xs text-slate-500 italic">Waiting for students…</p>}
                {checkedIn
                  .slice()
                  .sort((a, b) => (openRecs[a.email]?.checkedInAt ?? '').localeCompare(openRecs[b.email]?.checkedInAt ?? ''))
                  .map(s => {
                    const r = openRecs[s.email];
                    return (
                      <span key={s.email} className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs border bg-emerald-900/20 border-emerald-700/40 text-slate-200">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        {s.firstName} {s.lastName}
                        <span className="text-slate-500">{r?.status === 'excused' ? 'excused' : fmtTime(r?.checkedInAt ?? null)}</span>
                      </span>
                    );
                  })}
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-2">
                <Users className="w-3.5 h-3.5" /> Not yet ({notYet.length}) <span className="normal-case tracking-normal font-normal text-slate-500">· tap to mark present</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {notYet.length === 0 && <p className="text-xs text-emerald-400">Everyone is checked in 🎉</p>}
                {notYet.map(s => (
                  <button key={s.email} onClick={() => setStatus(open.sessionId, s.email, 'present')}
                    className="px-2.5 py-1 rounded-xl text-xs border bg-slate-900/60 border-slate-700 text-slate-400 hover:text-slate-100 hover:border-emerald-600 transition-colors">
                    {s.firstName} {s.lastName}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-700 bg-slate-800 p-6 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex-1">
            <p className="font-semibold text-slate-100">Ready when you are</p>
            <p className="text-sm text-slate-400">Open attendance to generate today's code ({data.today.label}). It stays open until you close it.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {todaysClosed && (
              <button onClick={() => run(() => post('/api/instructor/attendance/open', { courseId: COURSE_ID, reopenSessionId: todaysClosed.sessionId }))}
                disabled={busy}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-slate-100 text-sm font-semibold transition-colors">
                <RotateCcw className="w-4 h-4" /> Reopen today's ({todaysClosed.code})
              </button>
            )}
            <button onClick={() => run(() => post('/api/instructor/attendance/open', { courseId: COURSE_ID }))}
              disabled={busy}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-sm font-semibold transition-colors">
              <Play className="w-4 h-4" /> {todaysClosed ? 'New session' : 'Open Attendance'}
            </button>
          </div>
        </div>
      )}

      {/* ── Report ─────────────────────────────────────────────────────────── */}
      <div className="rounded-2xl border border-slate-700 bg-slate-800 overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-slate-700">
          <h3 className="font-semibold text-slate-100 flex-1">Attendance Report</h3>
          <span className="text-xs text-slate-400">{data.sessions.length} session{data.sessions.length === 1 ? '' : 's'} · class avg <span className={cn('font-bold', pctColor(classAvg))}>{classAvg === null ? '—' : `${classAvg}%`}</span></span>
          <button onClick={exportCsv} disabled={!data.sessions.length}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-slate-100 text-xs font-semibold transition-colors">
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        </div>

        {students.length === 0 ? (
          <p className="text-center text-slate-500 text-sm py-10">No students enrolled yet.</p>
        ) : data.sessions.length === 0 ? (
          <p className="text-center text-slate-500 text-sm py-10">No sessions yet — open attendance during class to start.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-slate-400 bg-slate-900/40">
                  <th className="text-left font-semibold px-4 py-2.5 sticky left-0 bg-slate-900 z-10 min-w-[180px]">Student</th>
                  <th className="font-semibold px-3 py-2.5 text-center">%</th>
                  <th className="font-semibold px-3 py-2.5 text-center whitespace-nowrap">P / A / E</th>
                  {data.sessions.map(s => (
                    <th key={s.sessionId} className="font-semibold px-2 py-2.5 text-center whitespace-nowrap group">
                      <div className="flex flex-col items-center gap-0.5">
                        <span className={s.status === 'open' ? 'text-teal-300' : ''}>{s.label}</span>
                        <button
                          onClick={() => { if (confirm(`Delete the ${s.label} session and all of its check-ins? This cannot be undone.`)) run(() => post('/api/instructor/attendance/delete-session', { courseId: COURSE_ID, sessionId: s.sessionId })); }}
                          className="opacity-0 group-hover:opacity-100 text-slate-600 hover:text-red-400 transition" title="Delete session">
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/60">
                {students.map(st => (
                  <tr key={st.email} className="hover:bg-slate-700/20">
                    <td className="px-4 py-2 sticky left-0 bg-slate-800 z-10">
                      <p className="text-slate-100 font-medium">{st.lastName}, {st.firstName}</p>
                      <p className="text-[11px] text-slate-500 font-mono">{st.username || st.email}</p>
                    </td>
                    <td className={cn('px-3 py-2 text-center font-bold', pctColor(st.summary.pct))}>{st.summary.pct === null ? '—' : `${st.summary.pct}%`}</td>
                    <td className="px-3 py-2 text-center text-xs text-slate-400 whitespace-nowrap">
                      <span className="text-emerald-400">{st.summary.present}</span> / <span className="text-red-400">{st.summary.absent}</span> / <span className="text-sky-400">{st.summary.excused}</span>
                    </td>
                    {data.sessions.map(s => {
                      const r = data.records[s.sessionId]?.[st.email];
                      const status: Status | 'pending' = r?.status === 'present' || r?.status === 'excused' ? r.status : s.status === 'open' ? 'pending' : 'absent';
                      return (
                        <td key={s.sessionId} className="px-2 py-2 text-center">
                          <button
                            onClick={() => openEditor(s.sessionId, st.email, status)}
                            title={`${status}${r?.checkedInAt ? ` · ${fmtTime(r.checkedInAt)}` : ''}${r?.source === 'instructor' ? ' · set by instructor' : ''}${r?.note ? ` · Note: ${r.note}` : ''} — click to edit`}
                            className={cn('relative w-8 h-8 rounded-lg text-xs font-bold border transition-colors inline-flex items-center justify-center hover:brightness-125',
                              status === 'present' && 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300',
                              status === 'absent' && 'bg-red-500/10 border-red-500/30 text-red-300',
                              status === 'excused' && 'bg-sky-500/15 border-sky-500/40 text-sky-300',
                              status === 'pending' && 'bg-slate-900 border-slate-700 text-slate-600')}
                          >
                            {status === 'present' ? '✓' : status === 'absent' ? '✗' : status === 'excused' ? 'E' : '•'}
                            {r?.note && <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 border-2 border-slate-800" />}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-wrap gap-4 px-5 py-3 border-t border-slate-700 text-[11px] text-slate-500">
          <span><span className="text-emerald-300 font-bold">✓</span> Present</span>
          <span><span className="text-red-300 font-bold">✗</span> Absent</span>
          <span><span className="text-sky-300 font-bold">E</span> Excused (not counted)</span>
          <span><span className="inline-block w-2 h-2 rounded-full bg-amber-400 align-middle mr-1" />Has a note</span>
          <span className="ml-auto">Click any cell to edit status or add a note</span>
        </div>
      </div>

      {/* ── Danger zone ────────────────────────────────────────────────────── */}
      <div className="rounded-2xl border border-red-500/30 bg-red-500/5 p-5 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex-1">
          <p className="font-semibold text-red-300 flex items-center gap-2"><AlertTriangle className="w-4 h-4" />Wipe attendance records</p>
          <p className="text-xs text-slate-400 mt-0.5">Deletes every attendance session and check-in for ITSY 1371 (e.g. after testing). The Attendance grade resets for all students. Cannot be undone.</p>
        </div>
        <button onClick={wipeAll} disabled={busy || data.sessions.length === 0}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors">
          <Trash2 className="w-4 h-4" /> Wipe all attendance
        </button>
      </div>

      {/* ── Edit modal ─────────────────────────────────────────────────────── */}
      {editing && (() => {
        const st = students.find(x => x.email === editing.email);
        const sess = data.sessions.find(x => x.sessionId === editing.sessionId);
        const rec = data.records[editing.sessionId]?.[editing.email];
        const opts: { id: Status; label: string; cls: string }[] = [
          { id: 'present', label: 'Present', cls: 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300' },
          { id: 'absent',  label: 'Absent',  cls: 'bg-red-500/15 border-red-500/50 text-red-300' },
          { id: 'excused', label: 'Excused', cls: 'bg-sky-500/15 border-sky-500/50 text-sky-300' },
        ];
        return (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => !saving && setEditing(null)}>
            <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-5 space-y-4 shadow-2xl" onClick={e => e.stopPropagation()}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wider text-slate-500">Edit attendance · {sess?.label}</p>
                  <h3 className="text-lg font-bold text-slate-100">{st ? `${st.firstName} ${st.lastName}` : editing.email}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {rec?.checkedInAt ? `Checked in at ${fmtTime(rec.checkedInAt)}` : 'No student check-in'}
                    {rec?.source === 'instructor' ? ' · last set by instructor' : ''}
                  </p>
                </div>
                <button onClick={() => setEditing(null)} className="p-1.5 text-slate-500 hover:text-slate-200 rounded-lg"><X className="w-4 h-4" /></button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {opts.map(o => (
                  <button key={o.id} onClick={() => setEditStatus(o.id)}
                    className={cn('py-2.5 rounded-xl border text-sm font-semibold transition-all',
                      editStatus === o.id ? o.cls : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200')}>
                    {o.label}
                  </button>
                ))}
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                  <StickyNote className="w-3.5 h-3.5" /> Note {editStatus === 'excused' && <span className="normal-case tracking-normal font-normal text-sky-300">· reason for the excused absence</span>}
                </label>
                <textarea rows={3} value={editNote} onChange={e => setEditNote(e.target.value)} maxLength={500}
                  placeholder={editStatus === 'excused' ? 'e.g. Doctor\'s note received; family emergency…' : 'Optional note (only visible to you)'}
                  className="w-full bg-slate-800 border border-slate-700 focus:border-blue-500 rounded-xl px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 outline-none resize-none" />
                <p className="text-[11px] text-slate-500 mt-1">Notes are visible to instructors only. Excused sessions don't count toward the attendance %.</p>
              </div>

              <div className="flex justify-end gap-2">
                <button onClick={() => setEditing(null)} disabled={saving} className="px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm">Cancel</button>
                <button onClick={saveEdit} disabled={saving} className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-semibold">
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
