import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { ShieldCheck, Plus, RefreshCw, Upload, Copy, Check, KeyRound, Users, Trash2, Pencil, X, FileText, Save, Clock, AlertCircle, Download, Layers, Zap, Paperclip, Server, Monitor, Shield } from 'lucide-react';
import { cn } from '../lib';
import { useAuthStore } from '../store';
import { ALL_COURSE_IDS } from '../mock-data';
import ScheduleEditor from '../components/admin/ScheduleEditor';
import PointsManager from '../components/admin/PointsManager';
import AnnouncementEditor from '../components/admin/AnnouncementEditor';

import AdminFinalProject from './AdminFinalProject';
import AdminAttendance from './AdminAttendance';
import AdminLabGuides from './AdminLabGuides';
import AdminPizza from './AdminPizza';
import { ARCHIVED_COURSE_IDS } from '../components/InstructorCourseTabs';

type Tab = 'overview' | 'codes' | 'students' | 'schedule' | 'extra-points' | 'announcements' | 'content' | 'audit' | 'grades' | 'quizzes' | 'assignments' | 'resources' | 'learn-cards' | 'communications' | 'lab-pods' | 'final-project' | 'attendance' | 'lab-guides' | 'pizza';
const TABS: { id: Tab; label: string }[] = [
  { id: 'overview',        label: 'Overview' },
  { id: 'codes',           label: 'Enrollment Codes' },
  { id: 'students',        label: 'Students' },
  { id: 'schedule',        label: 'Schedule' },
  { id: 'extra-points',    label: 'Extra Points' },
  { id: 'announcements',   label: 'Announcements' },
  { id: 'content',         label: 'Content' },
  { id: 'grades',          label: 'Grades' },
  { id: 'attendance',      label: 'Attendance' },
  { id: 'quizzes',         label: 'Quizzes' },
  { id: 'assignments',     label: 'Assignments' },
  { id: 'resources',       label: 'Resources' },
  { id: 'learn-cards',     label: 'Learn Cards' },
  { id: 'communications',  label: 'Communications' },
  { id: 'lab-pods',        label: 'Lab Pods' },
  { id: 'lab-guides',      label: 'Lab Guides' },
  { id: 'final-project',   label: 'Final Project' },
  { id: 'pizza',           label: '🍕 Pizza Party' },
];

const COURSES = [
  { id: 'sec-cy1-f26', label: 'CYBR 4310 — Penetration Testing' },
  { id: 'sec-ns1-f26', label: 'ITSY 2301 — Firewalls and Network Security' },
  { id: 'sec-os1-f26', label: 'ITSY 1371 — OSINT and Introductory Security Analysis' },
  { id: 'sec-test-f26', label: 'TEST 101 — Sandbox / Testing' },
];

interface Code {
  rowKey: string;
  courseId: string;
  courseName: string;
  used: boolean;
  usedBy?: string;
  expiresAt: string;
  createdAt: string;
}

interface Student {
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  mustChangePassword: boolean;
  courseId: string;
  courseName: string;
  enrolledAt: string;
  /** 'dropped' = excluded from rosters/averages, read-only for the student */
  status?: 'active' | 'dropped';
  droppedAt?: string;
  lastAttendanceDate?: string;
}

interface GroupedStudent {
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  mustChangePassword: boolean;
  courses: { courseId: string; courseName: string; enrolledAt: string }[];
}

function codeStatus(c: Code): 'active' | 'used' | 'expired' {
  if (c.used) return 'used';
  if (new Date(c.expiresAt) < new Date()) return 'expired';
  return 'active';
}

const STATUS_BADGE: Record<string, string> = {
  active:  'bg-emerald-500/20 text-emerald-400',
  used:    'bg-slate-500/20 text-slate-400',
  expired: 'bg-slate-600/20 text-slate-500',
};

function StatCard({ label, value, sub, color }: { label: string; value: string | number; sub?: string; color: string }) {
  return (
    <div className="rounded-xl bg-slate-800 border border-slate-700 p-4">
      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{label}</p>
      <p className={`text-3xl font-bold mt-1 ${color}`}>{value}</p>
      {sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}
    </div>
  );
}

// ── Patch Import Card ────────────────────────────────────────────────────────
function PatchImportCard({ activeTemplateKey }: { activeTemplateKey: string }) {
  const [patchJson, setPatchJson] = useState<any>(null);
  const [patchFileName, setPatchFileName] = useState('');
  const [dryRunResult, setDryRunResult] = useState<any>(null);
  const [patchError, setPatchError] = useState('');
  const [patchSuccess, setPatchSuccess] = useState('');
  const [patching, setPatching] = useState(false);
  const patchInputRef = useRef<HTMLInputElement>(null);

  async function loadPatch(file: File) {
    setPatchError(''); setDryRunResult(null); setPatchSuccess('');
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      if (!json.templateKey && !json.courseId) { setPatchError('patch JSON missing "templateKey" (or "courseId")'); return; }
      if (!Array.isArray(json.ops) || json.ops.length === 0) { setPatchError('patch JSON missing "ops" array'); return; }
      setPatchJson(json);
      setPatchFileName(file.name);
      // Auto dry-run
      const r = await fetch('/api/instructor/labs/patch?dryRun=true', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify(json),
      });
      const d = await r.json();
      if (!r.ok) { setPatchError(d.error ?? 'Dry run failed'); return; }
      setDryRunResult(d);
    } catch (e: any) {
      setPatchError('Could not parse patch JSON: ' + (e?.message ?? ''));
      setPatchJson(null);
    }
  }

  async function commitPatch() {
    if (!patchJson) return;
    setPatching(true); setPatchError(''); setPatchSuccess('');
    try {
      const r = await fetch('/api/instructor/labs/patch', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify(patchJson),
      });
      const d = await r.json();
      if (!r.ok) { setPatchError(d.error ?? 'Patch failed'); return; }
      setPatchSuccess(`✅ Patch applied — ${d.podsPatched} pod(s) updated`);
      setPatchJson(null); setPatchFileName(''); setDryRunResult(null);
    } finally { setPatching(false); }
  }

  return (
    <div className="bg-slate-800/50 border border-indigo-500/30 rounded-2xl p-5 space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-slate-200">Patch Import <span className="ml-1 text-xs font-normal text-indigo-400 bg-indigo-500/10 border border-indigo-500/30 rounded px-1.5 py-0.5">targeted update</span></h3>
        <p className="text-xs text-slate-400 leading-relaxed mt-1">
          Apply a targeted patch JSON to update specific fields (e.g. credential profiles, device settings) without a full re-import.
          Assignments, topology images, and all other production data are never touched.
        </p>
      </div>

      {patchSuccess && <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">{patchSuccess}</div>}
      {patchError && <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm">{patchError}</div>}

      <div className="flex items-center gap-3">
        <button onClick={() => patchInputRef.current?.click()}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 text-sm transition-colors">
          <Upload className="w-4 h-4" />{patchFileName || 'Select patch JSON'}
        </button>
        {patchFileName && <span className="text-xs text-indigo-400 flex items-center gap-1"><Check className="w-3 h-3" />{patchFileName}</span>}
        <input ref={patchInputRef} type="file" accept=".json,application/json" className="hidden"
          onChange={e => { const f = e.target.files?.[0]; if (f) loadPatch(f); e.target.value = ''; }} />
      </div>

      {/* Dry-run preview */}
      {dryRunResult && (
        <div className="bg-slate-900/50 border border-slate-700 rounded-xl p-4 space-y-3">
          <p className="text-xs font-semibold text-indigo-300">Dry-run preview — no changes written yet</p>
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-slate-800 rounded-lg px-3 py-2">
              <p className="text-xs text-slate-500">Template</p>
              <p className="text-xs font-mono text-slate-200 truncate">{dryRunResult.templateKey}</p>
            </div>
            <div className="bg-slate-800 rounded-lg px-3 py-2">
              <p className="text-xs text-slate-500">Pods affected</p>
              <p className="text-sm font-semibold text-slate-200">{dryRunResult.podsPatched}</p>
            </div>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-400">Operations:</p>
            {(dryRunResult.report ?? []).map((r: any, i: number) => (
              <div key={i} className="flex gap-2 text-xs">
                <span className="text-indigo-400 font-mono shrink-0">{r.op}</span>
                <span className="text-slate-400">{r.detail}</span>
              </div>
            ))}
          </div>
          <div className="flex gap-3 pt-1">
            <button onClick={() => { setPatchJson(null); setPatchFileName(''); setDryRunResult(null); }}
              className="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 text-sm transition-colors">Reset</button>
            <button onClick={commitPatch} disabled={patching}
              className="flex items-center gap-2 px-6 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium transition-colors">
              {patching ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              {patching ? 'Applying patch…' : 'Apply Patch'}
            </button>
          </div>
        </div>
      )}

      {/* Patch JSON format reference */}
      <details className="group">
        <summary className="text-xs text-slate-500 cursor-pointer hover:text-slate-300 transition-colors">Patch JSON format reference ▾</summary>
        <pre className="mt-2 text-xs text-slate-400 bg-slate-900/60 rounded-lg p-3 overflow-x-auto leading-relaxed">{`{
  "schemaVersion": "1.0.0",
  "patchKey": "my-patch-001",
  "templateKey": "${activeTemplateKey || 'itsy2310-firewalls-network-security'}",
  "description": "Add windowsServer credential profile",
  "ops": [
    {
      "type": "upsert-credential-profile",
      "profileKey": "windowsServer",
      "username": "Administrator",
      "password": "PodLab!-Reset#",
      "visibility": "authorized-pod-members"
    },
    {
      "type": "update-device-credential-profile",
      "deviceType": "windows-server",
      "toProfile": "windowsServer"
    }
  ]
}`}</pre>
        <div className="mt-2 text-xs text-slate-500 space-y-1">
          <p><span className="text-indigo-400">upsert-credential-profile</span> — add or update a named credential profile on the template</p>
          <p><span className="text-indigo-400">delete-credential-profile</span> — remove a credential profile by key</p>
          <p><span className="text-indigo-400">update-device-credential-profile</span> — update all devices of a given <code>deviceType</code> to use <code>toProfile</code></p>
          <p><span className="text-indigo-400">update-device-field</span> — set any <code>field</code> = <code>value</code> on all devices of a given <code>deviceType</code></p>
        </div>
      </details>
    </div>
  );
}

function CodesTab() {
  const [codes, setCodes]           = useState<Code[]>([]);
  const [students, setStudents]     = useState<Student[]>([]);
  const [loading, setLoading]       = useState(true);
  const [generating, setGenerating] = useState<string | null>(null);
  const [copied, setCopied]         = useState<string | null>(null);
  const [filter, setFilter]         = useState('all');
  const [showPicker, setShowPicker] = useState(false);

  // Bulk generate state
  const [showBulk, setShowBulk]         = useState(false);
  const [bulkCourse, setBulkCourse]     = useState(COURSES[0].id);
  const [bulkCount, setBulkCount]       = useState(10);
  const [bulkGenerating, setBulkGenerating] = useState(false);
  const [lastBulk, setLastBulk]         = useState<Code[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [codesRes, studentsRes] = await Promise.all([
        fetch('/api/instructor/codes'),
        fetch('/api/instructor/students'),
      ]);
      if (codesRes.ok)    setCodes(await codesRes.json());
      if (studentsRes.ok) setStudents(await studentsRes.json());
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  // email → student name lookup
  const studentByEmail = new Map(students.map(s => [s.email, s]));

  async function generate(courseId: string) {
    setGenerating(courseId);
    setShowPicker(false);
    try {
      const r = await fetch('/api/instructor/codes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId }),
      });
      if (r.ok) {
        const newCode: Code = await r.json();
        setCodes((prev) => [newCode, ...prev]);
      }
    } finally { setGenerating(null); }
  }

  async function generateBulk() {
    if (bulkCount < 1 || bulkCount > 100) return;
    setBulkGenerating(true);
    try {
      const r = await fetch('/api/instructor/codes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: bulkCourse, count: bulkCount }),
      });
      if (r.ok) {
        const data = await r.json() as { codes: Code[] };
        setLastBulk(data.codes ?? []);
        setCodes((prev) => [...(data.codes ?? []), ...prev]);
      }
    } finally { setBulkGenerating(false); }
  }

  function exportCSV(list: Code[], filename: string) {
    const header = 'Code,Course,Status,Expires,Used By\n';
    const rows = list.map((c) => {
      const status = codeStatus(c);
      const student = c.usedBy ? studentByEmail.get(c.usedBy) : null;
      const usedByName = student ? `${student.firstName} ${student.lastName}` : (c.usedBy ?? '');
      const expires = new Date(c.expiresAt).toLocaleDateString();
      const course = c.courseName.replace(/,/g, '');
      return `${c.rowKey},"${course}",${status},${expires},"${usedByName}"`;
    }).join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function copy(code: string) {
    await navigator.clipboard.writeText(code);
    setCopied(code);
    setTimeout(() => setCopied(null), 2000);
  }

  async function deleteCode(code: string) {
    if (!confirm(`Delete code ${code}? This cannot be undone.`)) return;
    const r = await fetch('/api/instructor/delete-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    if (r.ok) {
      setCodes((prev) => prev.filter((c) => c.rowKey !== code));
    } else {
      const err = await r.json().catch(() => ({ error: 'Unknown error' }));
      alert(`Failed to delete code: ${err.error ?? 'Unknown error'}`);
    }
  }

  const filtered        = filter === 'all' ? codes : codes.filter((c) => c.courseId === filter);
  const active          = codes.filter((c) => codeStatus(c) === 'active').length;
  const used            = codes.filter((c) => codeStatus(c) === 'used').length;
  const uniqueStudents  = new Set(codes.filter((c) => c.usedBy).map((c) => c.usedBy!)).size;

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        {/* Filter */}
        <div className="flex gap-2 flex-wrap">
          {[{ id: 'all', label: 'All' }, ...COURSES.map(c => ({ id: c.id, label: c.label.split('—')[0].trim() }))].map(f => (
            <button key={f.id} onClick={() => setFilter(f.id)}
              className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                filter === f.id
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
              }`}>
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={load} className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {/* Export all filtered codes as CSV */}
          {filtered.length > 0 && (
            <button
              onClick={() => exportCSV(filtered, `enrollment-codes-${filter}-${new Date().toISOString().slice(0,10)}.csv`)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium bg-emerald-700 hover:bg-emerald-600 text-white transition-colors">
              <Download className="w-4 h-4" />
              Export CSV
            </button>
          )}

          {/* Bulk generate toggle */}
          <button
            onClick={() => { setShowBulk((v) => !v); setLastBulk([]); }}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${showBulk ? 'bg-purple-700 hover:bg-purple-600 text-white' : 'bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/40 text-purple-300'}`}>
            <Layers className="w-4 h-4" />
            Bulk Generate
          </button>

          {/* Generate single code dropdown */}
          <div className="relative">
            <button
              onClick={() => setShowPicker((v) => !v)}
              disabled={generating !== null}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white transition-colors">
              {generating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              New Code
            </button>
            {showPicker && (
              <div className="absolute right-0 top-full mt-1 bg-slate-800 border border-slate-700 rounded-xl shadow-xl z-20 overflow-hidden min-w-64">
                <p className="text-xs text-slate-500 px-3 pt-3 pb-1 font-semibold uppercase tracking-wider">Select course</p>
                {COURSES.map((c) => (
                  <button key={c.id} onClick={() => generate(c.id)}
                    className="w-full text-left px-4 py-3 text-sm text-slate-200 hover:bg-slate-700 transition-colors flex items-center gap-2">
                    <KeyRound className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                    {c.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Bulk Generate Panel ─────────────────────────────── */}
      {showBulk && (
        <div className="bg-slate-900 border border-purple-500/30 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-purple-400" />
            <p className="text-sm font-semibold text-purple-300">Bulk Generate Enrollment Codes</p>
          </div>
          <div className="flex flex-wrap gap-4 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Course</label>
              <select value={bulkCourse} onChange={(e) => setBulkCourse(e.target.value)}
                className="bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-purple-500">
                {COURSES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Quantity (1–100)</label>
              <input type="number" min={1} max={100} value={bulkCount}
                onChange={(e) => setBulkCount(Math.min(100, Math.max(1, Number(e.target.value))))}
                className="w-24 bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-purple-500" />
            </div>
            <button onClick={generateBulk} disabled={bulkGenerating}
              className="flex items-center gap-2 px-5 py-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white rounded-lg text-sm font-semibold transition-colors">
              {bulkGenerating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
              {bulkGenerating ? `Generating ${bulkCount} codes…` : `Generate ${bulkCount} Codes`}
            </button>
          </div>

          {/* Generated result */}
          {lastBulk.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm text-emerald-400 font-medium">✓ {lastBulk.length} codes generated successfully</p>
                <button
                  onClick={() => exportCSV(lastBulk, `bulk-codes-${bulkCourse}-${new Date().toISOString().slice(0,10)}.csv`)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg text-xs font-semibold transition-colors">
                  <Download className="w-3.5 h-3.5" />
                  Download CSV
                </button>
              </div>
              <div className="rounded-lg border border-slate-700 overflow-hidden max-h-60 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-800 sticky top-0">
                    <tr>
                      {['Code', 'Course', 'Expires'].map(h => (
                        <th key={h} className="text-left text-slate-500 font-semibold uppercase tracking-wider px-3 py-2">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {lastBulk.map((c) => (
                      <tr key={c.rowKey} className="bg-slate-900 hover:bg-slate-800/50">
                        <td className="px-3 py-2 font-mono text-cyan-400">{c.rowKey}</td>
                        <td className="px-3 py-2 text-slate-400">{c.courseName?.split('—')[0]?.trim()}</td>
                        <td className="px-3 py-2 text-slate-500">{new Date(c.expiresAt).toLocaleDateString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-slate-800 rounded-xl border border-slate-700 p-4">
          <p className="text-xs text-slate-400 mb-1">Active Codes</p>
          <p className="text-2xl font-bold text-emerald-400">{active}</p>
        </div>
        <div className="bg-slate-800 rounded-xl border border-slate-700 p-4">
          <p className="text-xs text-slate-400 mb-1">Redeemed Codes</p>
          <p className="text-2xl font-bold text-amber-400">{used}</p>
        </div>
        <div className="bg-slate-800 rounded-xl border border-slate-700 p-4">
          <p className="text-xs text-slate-400 mb-1">Students Enrolled</p>
          <p className="text-2xl font-bold text-blue-400">{uniqueStudents}</p>
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex items-center justify-center py-12 text-slate-500">
          <RefreshCw className="w-5 h-5 animate-spin mr-2" /> Loading…
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl bg-slate-800 border border-slate-700 p-12 text-center">
          <KeyRound className="w-8 h-8 text-slate-600 mx-auto mb-3" />
          <p className="text-slate-400 text-sm">No codes yet. Click "Generate New Code" above.</p>
        </div>
      ) : (
        <div className="rounded-xl bg-slate-800 border border-slate-700 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700">
                {['Code', 'Course', 'Status', 'Expires', 'Redeemed By', 'Actions'].map(h => (
                  <th key={h} className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-4 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/50">
              {filtered.map((c) => {
                const status = codeStatus(c);
                return (
                  <tr key={c.rowKey} className="hover:bg-slate-700/30">
                    <td className="px-4 py-3 font-mono text-cyan-400 text-xs">{c.rowKey}</td>
                    <td className="px-4 py-3 text-slate-400 text-xs">{c.courseName?.split('—')[0]?.trim() ?? c.courseId}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_BADGE[status]}`}>{status}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-400 text-xs">{new Date(c.expiresAt).toLocaleDateString()}</td>
                    <td className="px-4 py-3 text-xs">
                      {c.usedBy ? (() => {
                        const s = studentByEmail.get(c.usedBy);
                        return s ? (
                          <div>
                            <p className="text-slate-200 font-medium">{s.firstName} {s.lastName}</p>
                            <p className="text-slate-500 font-mono">{c.usedBy}</p>
                          </div>
                        ) : (
                          <span className="font-mono text-slate-400">{c.usedBy}</span>
                        );
                      })() : <span className="text-slate-600">—</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {status === 'active' && (
                          <button onClick={() => copy(c.rowKey)}
                            className="text-slate-400 hover:text-slate-200 transition-colors" title="Copy code">
                            {copied === c.rowKey
                              ? <Check className="w-4 h-4 text-emerald-400" />
                              : <Copy className="w-4 h-4" />}
                          </button>
                        )}
                        <button onClick={() => deleteCode(c.rowKey)}
                          className="text-slate-600 hover:text-red-400 transition-colors" title="Delete code">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── Students Tab ─────────────────────────────────────────────────────────────
function StudentsTab() {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading]   = useState(true);
  const [filter, setFilter]     = useState('all');

  const [resetting, setResetting]   = useState<string | null>(null);
  const [tempPasswords, setTempPws] = useState<Record<string, string>>({});
  const [copied, setCopied]         = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch('/api/instructor/students');
      if (r.ok) {
        const data: Student[] = await r.json();
        setStudents(data);
        // Clear temp passwords for students who have already changed theirs
        setTempPws((prev) => {
          const next = { ...prev };
          data.forEach((s) => { if (!s.mustChangePassword) delete next[s.email]; });
          return next;
        });
      }
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Group flat enrollment rows → one entry per student
  const grouped: GroupedStudent[] = useMemo(() => {
    const map = new Map<string, GroupedStudent>();
    for (const s of students) {
      // Apply course filter
      if (filter !== 'all' && s.courseId !== filter) continue;
      if (s.status === 'dropped') continue; // listed in the "Dropped" section instead
      if (!map.has(s.email)) {
        map.set(s.email, {
          email: s.email, username: s.username,
          firstName: s.firstName, lastName: s.lastName,
          mustChangePassword: s.mustChangePassword,
          courses: [],
        });
      }
      map.get(s.email)!.courses.push({
        courseId: s.courseId, courseName: s.courseName, enrolledAt: s.enrolledAt,
      });
    }
    return Array.from(map.values()).sort((a, b) =>
      `${a.lastName}${a.firstName}`.localeCompare(`${b.lastName}${b.firstName}`)
    );
  }, [students, filter]);

  // ── Dropped / remove ────────────────────────────────────────────────────
  const droppedRows = useMemo(() => students
    .filter(s => s.status === 'dropped' && (filter === 'all' || s.courseId === filter))
    .sort((a, b) => `${a.lastName}${a.firstName}`.localeCompare(`${b.lastName}${b.firstName}`)), [students, filter]);
  const [dropFor, setDropFor] = useState<{ email: string; name: string; courseId: string; courseLabel: string } | null>(null);
  const [dropDate, setDropDate] = useState('');
  const [dropHint, setDropHint] = useState('');
  const [enrBusy, setEnrBusy] = useState(false);
  const [enrMsg, setEnrMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const isArchived = (courseId: string) => ARCHIVED_COURSE_IDS.includes(courseId);
  const courseShort = (s: { courseName?: string; courseId: string }) => s.courseName?.split('—')[0]?.trim() || s.courseId;

  async function openDrop(email: string, name: string, courseId: string, courseLabel: string) {
    setDropFor({ email, name, courseId, courseLabel }); setDropDate(''); setDropHint('Looking up the last day of attendance…'); setEnrMsg(null);
    try {
      const r = await fetch(`/api/instructor/students/last-attendance?courseId=${encodeURIComponent(courseId)}&email=${encodeURIComponent(email)}`);
      const d = await r.json().catch(() => ({}));
      if (d.date) { setDropDate(d.date); setDropHint('Filled in from Attendance (last day marked present). You can change it.'); }
      else if (d.hasAttendance) setDropHint('No "present" attendance found for this student. Enter a date or leave it blank.');
      else setDropHint('This course doesn\u2019t use attendance. Enter the last day attended if you know it, or leave it blank.');
    } catch { setDropHint('Enter the last day attended, or leave it blank.'); }
  }
  async function confirmDrop() {
    if (!dropFor) return;
    setEnrBusy(true);
    try {
      const r = await fetch('/api/instructor/students/set-status', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: dropFor.courseId, email: dropFor.email, status: 'dropped', lastAttendanceDate: dropDate }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setEnrMsg({ ok: false, text: d.error ?? 'Could not mark as dropped.' }); return; }
      setEnrMsg({ ok: true, text: `${dropFor.name} marked as dropped from ${dropFor.courseLabel}. They're now excluded from rosters, counts and averages.` });
      setDropFor(null); await load();
    } finally { setEnrBusy(false); }
  }
  async function reactivate(s: Student) {
    if (!confirm(`Reactivate ${s.firstName} ${s.lastName} in ${courseShort(s)}? They'll return to every roster and calculation.`)) return;
    setEnrBusy(true);
    try {
      const r = await fetch('/api/instructor/students/set-status', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: s.courseId, email: s.email, status: 'active' }) });
      const d = await r.json().catch(() => ({}));
      setEnrMsg(r.ok ? { ok: true, text: `${s.firstName} ${s.lastName} reactivated in ${courseShort(s)}.` } : { ok: false, text: d.error ?? 'Could not reactivate.' });
      await load();
    } finally { setEnrBusy(false); }
  }
  async function removeFromCourse(email: string, name: string, courseId: string, courseLabel: string) {
    const typed = window.prompt(`PERMANENTLY remove ${name} from ${courseLabel}?\n\nThis deletes their enrollment and ALL their data in this course (grades, submissions, quiz answers, points, attendance, lab pod, group membership, RSVPs). If they're not in any other course, their login account is deleted too. This cannot be undone.\n\nType REMOVE to confirm.`);
    if (typed !== 'REMOVE') return;
    setEnrBusy(true);
    try {
      const r = await fetch('/api/instructor/students/remove', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId, email, confirm: 'REMOVE' }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setEnrMsg({ ok: false, text: d.error ?? 'Could not remove the student.' });
      else setEnrMsg({ ok: true, text: `${name} removed from ${courseLabel}.${d.accountDeleted ? ' They had no other courses, so their login account was deleted.' : ` They remain enrolled in ${d.otherCourses} other course(s).`}` });
      await load();
    } finally { setEnrBusy(false); }
  }

  async function resetPassword(email: string) {
    setResetting(email);
    try {
      const r = await fetch('/api/instructor/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok) {
        setTempPws((prev) => ({ ...prev, [email]: data.tempPassword }));
        // Mark locally so the indicator shows immediately
        setStudents((prev) =>
          prev.map((s) => s.email === email ? { ...s, mustChangePassword: true } : s)
        );
      } else {
        alert(`Reset failed: ${data.error ?? 'Unknown error'}`);
      }
    } finally {
      setResetting(null);
    }
  }

  async function copyToClipboard(email: string, pw: string) {
    try {
      await navigator.clipboard.writeText(pw);
      setCopied(email);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      alert(`Temp password: ${pw}`);
    }
  }

  return (
    <div className="space-y-4">
      {/* Filters + refresh */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex gap-2 flex-wrap">
          {[{ id: 'all', label: 'All' }, ...COURSES.map(c => ({ id: c.id, label: c.label.split('—')[0].trim() }))].map(f => (
            <button key={f.id} onClick={() => setFilter(f.id)}
              className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                filter === f.id
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
              }`}>
              {f.label}
            </button>
          ))}
        </div>
        <button onClick={load} className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {enrMsg && (
        <div className={`text-sm rounded-xl px-4 py-2.5 border ${enrMsg.ok ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30' : 'text-red-300 bg-red-500/10 border-red-500/30'}`}>{enrMsg.text}</div>
      )}

      {/* Mark-as-dropped dialog */}
      {dropFor && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => !enrBusy && setDropFor(null)}>
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-5 space-y-4" onClick={e => e.stopPropagation()}>
            <div>
              <p className="text-xs uppercase tracking-wider text-amber-300 font-semibold">Mark as dropped · {dropFor.courseLabel}</p>
              <h3 className="text-lg font-bold text-slate-100">{dropFor.name}</h3>
            </div>
            <label className="block text-xs text-slate-400">Last day of attendance
              <input type="date" value={dropDate} onChange={e => setDropDate(e.target.value)}
                className="mt-1 w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-100 [color-scheme:dark]" />
              <span className="block mt-1 text-[11px] text-slate-500">{dropHint}</span>
            </label>
            <ul className="text-xs text-slate-400 space-y-1 list-disc pl-4">
              <li>Excluded from rosters, counts, averages, attendance, groups, lab pods and headcounts.</li>
              <li>They can still log in and <strong className="text-slate-300">view</strong> this course (read-only) but can't submit or respond.</li>
              <li>Nothing is deleted. You can reactivate them any time.</li>
            </ul>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDropFor(null)} disabled={enrBusy} className="px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm">Cancel</button>
              <button onClick={confirmDrop} disabled={enrBusy} className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-sm font-semibold">{enrBusy ? 'Saving…' : 'Mark as dropped'}</button>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-12 text-slate-500">
          <RefreshCw className="w-5 h-5 animate-spin mr-2" /> Loading…
        </div>
      ) : grouped.length === 0 && droppedRows.length === 0 ? (
        <div className="rounded-xl bg-slate-800 border border-slate-700 p-12 text-center">
          <Users className="w-8 h-8 text-slate-600 mx-auto mb-3" />
          <p className="text-slate-400 text-sm">No students enrolled yet.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {grouped.map((s) => (
            <div key={s.email} className="bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 space-y-2">

              {/* Header row: name + reset button */}
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="min-w-0">
                  <p className="text-slate-100 font-medium text-sm">{s.firstName} {s.lastName}</p>
                  <p className="text-cyan-400 font-mono text-xs">{s.username}
                    <span className="text-slate-500 font-sans ml-2">· {s.email}</span>
                  </p>

                  {/* Course pills */}
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {s.courses.map((c) => {
                      const label = c.courseName?.split('—')[0]?.trim() ?? c.courseId;
                      const name = `${s.firstName} ${s.lastName}`;
                      return (
                        <span key={c.courseId}
                          className="inline-flex items-center gap-1 text-xs pl-2 pr-1 py-0.5 rounded-full bg-slate-700 text-slate-300 border border-slate-600">
                          {label}
                          <span className="text-slate-500">· {new Date(c.enrolledAt).toLocaleDateString()}</span>
                          {!isArchived(c.courseId) && (
                            <>
                              <button onClick={() => openDrop(s.email, name, c.courseId, label)} disabled={enrBusy}
                                className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-300 hover:bg-amber-500/30" title={`Mark ${name} as dropped from ${label}`}>Dropped</button>
                              <button onClick={() => removeFromCourse(s.email, name, c.courseId, label)} disabled={enrBusy}
                                className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-red-500/15 text-red-300 hover:bg-red-500/30" title={`Remove ${name} from ${label}`}>Remove</button>
                            </>
                          )}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1 shrink-0">
                  <button
                    onClick={() => resetPassword(s.email)}
                    disabled={resetting === s.email}
                    className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-amber-600/20 border border-amber-500/30 text-amber-400 hover:bg-amber-600/30 disabled:opacity-50 transition-colors"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    {resetting === s.email ? 'Resetting…' : 'Reset Password'}
                  </button>
                  {/* Pending indicator */}
                  {s.mustChangePassword && !tempPasswords[s.email] && (
                    <span className="text-xs text-amber-500/70">⚠ Awaiting password change</span>
                  )}
                </div>
              </div>

              {/* Temp password panel — only while mustChangePassword is still true */}
              {tempPasswords[s.email] && s.mustChangePassword && (
                <div className="bg-slate-900 border border-amber-500/20 rounded-lg px-3 py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-400 mb-0.5">Temporary password — share with student:</p>
                    <p className="font-mono text-amber-300 font-bold tracking-widest text-sm">{tempPasswords[s.email]}</p>
                    <p className="text-xs text-slate-500 mt-0.5">Will disappear once the student logs in and sets a new password.</p>
                  </div>
                  <button
                    onClick={() => copyToClipboard(s.email, tempPasswords[s.email])}
                    className="flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 transition-colors shrink-0"
                  >
                    {copied === s.email ? '✓ Copied' : 'Copy'}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Dropped students — excluded from every roster and calculation */}
      {!loading && droppedRows.length > 0 && (
        <div className="rounded-xl border border-slate-700/70 bg-slate-900/40 overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-700/70 flex items-center gap-2">
            <p className="text-sm font-semibold text-slate-300">Dropped ({droppedRows.length})</p>
            <span className="text-xs text-slate-500">· excluded from rosters, counts and averages · read-only access</span>
          </div>
          <div className="divide-y divide-slate-800">
            {droppedRows.map(s => (
              <div key={`${s.email}-${s.courseId}`} className="px-4 py-2.5 flex items-center gap-3 flex-wrap opacity-80">
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-slate-300">{s.firstName} {s.lastName} <span className="text-xs text-slate-500 font-mono">· {s.username}</span></p>
                  <p className="text-xs text-slate-500">
                    {courseShort(s)} · dropped {s.droppedAt ? new Date(s.droppedAt).toLocaleDateString() : '—'}
                    {' · '}last attended {s.lastAttendanceDate ? new Date(`${s.lastAttendanceDate}T12:00:00`).toLocaleDateString() : '—'}
                  </p>
                </div>
                {!isArchived(s.courseId) && (
                  <div className="flex gap-2">
                    <button onClick={() => reactivate(s)} disabled={enrBusy} className="text-xs px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200">Reactivate</button>
                    <button onClick={() => removeFromCourse(s.email, `${s.firstName} ${s.lastName}`, s.courseId, courseShort(s))} disabled={enrBusy} className="text-xs px-3 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600/30 text-red-300">Remove</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Grades Tab ───────────────────────────────────────────────────────────────
interface RubricCat {
  id: string;
  name: string;
  weight: number;
}

interface StudentGradeRow {
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  grades: Record<string, { earned: number; max: number }>;
}

function GradesTab() {
  const [course, setCourse]           = useState<'all' | string>('all');
  const [rubric, setRubric]           = useState<RubricCat[]>([]);
  const [students, setStudents]       = useState<StudentGradeRow[]>([]);
  const [studentFilter, setStudentFilter] = useState<string>(''); // '' = all students
  const sortedStudents = [...students].sort((a, b) =>
    `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));
  const visibleStudents = studentFilter ? students.filter(s => s.email === studentFilter) : students;
  const [loading, setLoading]         = useState(true);
  const [saving, setSaving]           = useState(false);
  const [savingGrade, setSavingGrade] = useState<string | null>(null);
  const [savedMsg, setSavedMsg]       = useState('');
  const [gradesError, setGradesError] = useState('');
  const [droppedGradeRows, setDroppedGradeRows] = useState<{ email: string; firstName: string; lastName: string; droppedAt: string; lastAttendanceDate: string }[]>([]);

  async function loadAll(courseId: string) {
    setLoading(true);
    setGradesError('');
    try {
      const [rRes, gRes] = await Promise.all([
        fetch(`/api/instructor/rubric?courseId=${courseId}`),
        fetch(`/api/instructor/grades?courseId=${courseId}`),
      ]);
      if (rRes.ok) {
        const rData = await rRes.json();
        setRubric(rData.categories ?? []);
      } else {
        console.error('Rubric API error:', rRes.status);
      }
      if (gRes.ok) {
        const gData = await gRes.json();
        const rows: StudentGradeRow[] = (gData.students ?? []).map((s: any) => ({
          email: s.email,
          firstName: s.firstName,
          lastName: s.lastName,
          username: s.username,
          grades: Object.fromEntries(
            Object.entries(s.grades ?? {}).map(([catId, g]: [string, any]) => [
              catId, { earned: g.points ?? 0, max: g.maxPoints ?? 0 }
            ])
          ),
        }));
        setStudents(rows);
        setDroppedGradeRows(gData.droppedStudents ?? []);
      } else {
        const errText = await gRes.text().catch(() => '');
        setGradesError(`Grades API returned ${gRes.status}: ${errText}`);
        console.error('Grades API error:', gRes.status, errText);
      }
    } catch (e) {
      setGradesError(`Network error: ${e}`);
      console.error('Failed to load grades data:', e);
    } finally { setLoading(false); }
  }

  useEffect(() => { loadAll(course); }, [course]);

  function updateCat(id: string, field: 'name' | 'weight', value: string | number) {
    setRubric((prev) => prev.map((c) => c.id === id ? { ...c, [field]: value } : c));
  }

  function addCat() {
    setRubric((prev) => [...prev, { id: `new-${Date.now()}`, name: '', weight: 0 }]);
  }

  function removeCat(id: string) {
    setRubric((prev) => prev.filter((c) => c.id !== id));
  }

  const totalWeight = rubric.reduce((s, c) => s + Number(c.weight), 0);
  const weightOk    = Math.abs(totalWeight - 100) < 0.01;

  async function saveRubric() {
    setSaving(true);
    try {
      const r = await fetch('/api/instructor/rubric', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: course, categories: rubric }),
      });
      if (r.ok) { setSavedMsg('Rubric saved!'); setTimeout(() => setSavedMsg(''), 2500); }
      else alert('Failed to save rubric');
    } finally { setSaving(false); }
  }

  async function saveGrade(email: string, catId: string, earned: number, max: number) {
    const key = `${email}-${catId}`;
    setSavingGrade(key);
    try {
      await fetch('/api/instructor/set-grade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // API expects points/maxPoints, not earned/max
        body: JSON.stringify({ courseId: course, email, categoryId: catId, points: earned, maxPoints: max }),
      });
    } finally { setSavingGrade(null); }
  }

  function computeWeighted(row: StudentGradeRow): string {
    // Same formula as the student Grades page: divide by the FULL rubric weight,
    // so ungraded categories contribute 0 (they are not excluded from the denominator).
    const totalWeight = rubric.reduce((s, c) => s + (Number(c.weight) || 0), 0) || 100;
    let ws = 0; let anyGraded = false;
    for (const cat of rubric) {
      const g = row.grades[cat.id];
      if (g && g.max > 0) { anyGraded = true; ws += (g.earned / g.max) * cat.weight; }
    }
    if (!anyGraded) return '—';
    return (Math.round((ws / totalWeight) * 100 * 10) / 10).toFixed(1) + '%';
  }

  /** Weighted contribution of one category toward the final grade, e.g. 400/700 in a 10% category → 5.7 */
  function categoryContribution(earned: number, max: number, weight: number): string | null {
    if (!(max > 0)) return null;
    return ((earned / max) * weight).toFixed(1);
  }

  // Track local edits before saving
  const [localEdits, setLocalEdits] = useState<Record<string, { earned: number; max: number }>>({});

  function getVal(email: string, catId: string, field: 'earned' | 'max'): number {
    const key = `${email}::${catId}`;
    if (localEdits[key]) return localEdits[key][field];
    const s = students.find(s => s.email === email);
    return s?.grades[catId]?.[field] ?? 0;
  }

  function setVal(email: string, catId: string, field: 'earned' | 'max', val: number) {
    const key = `${email}::${catId}`;
    setLocalEdits(prev => {
      const existing = prev[key] ?? { earned: getVal(email, catId, 'earned'), max: getVal(email, catId, 'max') };
      return { ...prev, [key]: { ...existing, [field]: val } };
    });
  }

  async function saveCell(email: string, catId: string) {
    const key = `${email}::${catId}`;
    const earned = getVal(email, catId, 'earned');
    const max    = getVal(email, catId, 'max');
    await saveGrade(email, catId, earned, max);
    // Update local students state so weighted grade recomputes
    setStudents(prev => prev.map(s => s.email === email
      ? { ...s, grades: { ...s.grades, [catId]: { earned, max } } }
      : s
    ));
    // Clear local edit entry
    setLocalEdits(prev => { const next = { ...prev }; delete next[key]; return next; });
  }

  return (
    <div className="space-y-6">
      {/* Course selector */}
      <div className="flex gap-1 bg-slate-800 border border-slate-700 rounded-xl p-1 overflow-x-auto no-scrollbar">
        <button
          onClick={() => { setCourse('all'); setLocalEdits({}); setStudentFilter(''); }}
          className={`shrink-0 whitespace-nowrap text-sm font-medium px-3 py-2 rounded-lg transition-colors ${
            course === 'all' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-700'
          }`}
        >
          All Courses
        </button>
        {COURSES.map((c) => (
          <button
            key={c.id}
            onClick={() => { setCourse(c.id); setLocalEdits({}); setStudentFilter(''); }}
            className={`shrink-0 whitespace-nowrap text-sm font-medium px-3 py-2 rounded-lg transition-colors ${
              course === c.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-700'
            }`}
          >
            {c.label.split('—')[0].trim()}
          </button>
        ))}
      </div>

      {course === 'all' ? (
        <div className="text-center py-12 text-slate-400 text-sm">Select a specific course above to view and edit grades.</div>
      ) : loading ? (
        <div className="flex items-center justify-center py-12 text-slate-500">
          <RefreshCw className="w-5 h-5 animate-spin mr-2" /> Loading…
        </div>
      ) : (
        <>
          {/* ── Rubric Editor ── */}
          <div className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-700 flex items-center justify-between">
              <h3 className="font-semibold text-slate-100">Edit Rubric</h3>
              <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${
                weightOk
                  ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30'
                  : 'text-red-400 bg-red-500/10 border-red-500/30'
              }`}>
                Total: {totalWeight.toFixed(0)}% {weightOk ? '✓' : '⚠ must = 100'}
              </span>
            </div>
            <div className="p-5 space-y-2">
              {rubric.map((cat) => (
                <div key={cat.id} className="flex items-center gap-2 flex-wrap">
                  <input
                    value={cat.name}
                    onChange={(e) => updateCat(cat.id, 'name', e.target.value)}
                    placeholder="Category name"
                    className="flex-1 min-w-40 bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm placeholder-slate-500 focus:outline-none focus:border-blue-500"
                  />
                  <div className="flex items-center gap-1">
                    <input
                      type="number" min={0} max={100}
                      value={cat.weight}
                      onChange={(e) => updateCat(cat.id, 'weight', Number(e.target.value))}
                      className="w-20 bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-blue-500"
                    />
                    <span className="text-slate-400 text-sm">%</span>
                  </div>
                  <button onClick={() => removeCat(cat.id)} className="p-2 text-slate-600 hover:text-red-400 transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
              <button onClick={addCat} className="flex items-center gap-2 text-sm text-blue-400 hover:text-blue-300 transition-colors mt-2">
                <Plus className="w-4 h-4" /> Add Category
              </button>
            </div>
            <div className="px-5 py-3 border-t border-slate-700 flex items-center gap-3">
              <button
                onClick={saveRubric}
                disabled={saving || !weightOk}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-medium transition-colors"
              >
                {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                Save Rubric
              </button>
              {savedMsg && <span className="text-xs text-emerald-400">{savedMsg}</span>}
            </div>
          </div>

          {/* ── Gradebook ── */}
          <div className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-700 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-slate-100">Gradebook</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {students.length} student{students.length !== 1 ? 's' : ''} enrolled · Enter points earned / max per category, then press ✓
                </p>
              </div>
              <button
                onClick={() => loadAll(course)}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-slate-700 transition-colors"
                title="Refresh"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            {/* ── Student filter ── */}
            {students.length > 0 && (
              <div className="px-5 py-3 border-b border-slate-700 bg-slate-900/30 flex flex-col sm:flex-row sm:items-center gap-2">
                <label htmlFor="gradebook-student-filter" className="text-xs font-semibold text-slate-400 uppercase tracking-wider shrink-0">
                  Filter by student
                </label>
                <div className="flex gap-2 w-full sm:w-auto">
                  <select
                    id="gradebook-student-filter"
                    value={studentFilter}
                    onChange={e => setStudentFilter(e.target.value)}
                    className="flex-1 sm:w-80 bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
                  >
                    <option value="">All students ({students.length})</option>
                    {sortedStudents.map(s => (
                      <option key={s.email} value={s.email}>
                        {s.firstName} {s.lastName} — {s.email}
                      </option>
                    ))}
                  </select>
                  {studentFilter && (
                    <button
                      onClick={() => setStudentFilter('')}
                      className="px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-medium transition-colors shrink-0"
                    >
                      Show all
                    </button>
                  )}
                </div>
              </div>
            )}

            {gradesError ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-red-400 text-sm font-medium">⚠ Could not load students</p>
                <p className="text-red-400/70 text-xs font-mono break-all">{gradesError}</p>
                <button
                  onClick={() => loadAll(course)}
                  className="mt-3 px-3 py-1.5 text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-lg transition-colors"
                >
                  Retry
                </button>
              </div>
            ) : students.length === 0 ? (
              <div className="p-12 text-center">
                <Users className="w-8 h-8 text-slate-600 mx-auto mb-3" />
                <p className="text-slate-400 text-sm font-medium">No students enrolled in this course yet.</p>
                <p className="text-slate-600 text-xs mt-1">Students must use an enrollment code to join.</p>
              </div>
            ) : rubric.length === 0 ? (
              <div className="p-12 text-center">
                <p className="text-slate-400 text-sm">No rubric categories defined. Add categories above and save the rubric first.</p>
              </div>
            ) : (
              <>
                {/* ── Desktop: scrollable table ── */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm min-w-max">
                    <thead>
                      <tr className="border-b border-slate-700/60 bg-slate-900/40">
                        <th className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-5 py-3 sticky left-0 bg-slate-900/40 min-w-48">
                          Student
                        </th>
                        {rubric.map(cat => (
                          <th key={cat.id} className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-3 py-3 min-w-44 whitespace-nowrap">
                            {cat.name}
                            <span className="text-slate-600 ml-1 normal-case font-normal">({cat.weight}%)</span>
                          </th>
                        ))}
                        <th className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-4 py-3 min-w-24">
                          Grade
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-700/40">
                      {visibleStudents.map(s => {
                        const weighted = computeWeighted(s);
                        return (
                          <tr key={s.email} className="hover:bg-slate-700/20 transition-colors">
                            {/* Student name */}
                            <td className="px-5 py-3 sticky left-0 bg-slate-800 hover:bg-slate-700/20">
                              <p className="text-slate-100 font-medium text-sm">{s.firstName} {s.lastName}</p>
                              <p className="text-slate-500 text-xs font-mono truncate max-w-44">{s.email}</p>
                            </td>
                            {/* Per-category grade inputs */}
                            {rubric.map(cat => {
                              const saveKey = `${s.email}-${cat.id}`;
                              const earned = getVal(s.email, cat.id, 'earned');
                              const max    = getVal(s.email, cat.id, 'max');
                              const catPct = max > 0 ? Math.round((earned / max) * 100) : null;
                              return (
                                <td key={cat.id} className="px-3 py-3">
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="number" min={0}
                                      value={earned}
                                      onChange={e => setVal(s.email, cat.id, 'earned', Number(e.target.value))}
                                      onBlur={() => saveCell(s.email, cat.id)}
                                      className="w-16 bg-slate-700 border border-slate-600 rounded-lg px-2 py-1 text-slate-100 text-xs focus:outline-none focus:border-blue-500 text-center"
                                    />
                                    <span className="text-slate-500 text-xs">/</span>
                                    <input
                                      type="number" min={0}
                                      value={max}
                                      onChange={e => setVal(s.email, cat.id, 'max', Number(e.target.value))}
                                      onBlur={() => saveCell(s.email, cat.id)}
                                      className="w-16 bg-slate-700 border border-slate-600 rounded-lg px-2 py-1 text-slate-100 text-xs focus:outline-none focus:border-blue-500 text-center"
                                    />
                                    <button
                                      onClick={() => saveCell(s.email, cat.id)}
                                      disabled={savingGrade === saveKey}
                                      className="p-1 text-slate-500 hover:text-emerald-400 disabled:opacity-50 transition-colors"
                                      title="Save"
                                    >
                                      {savingGrade === saveKey
                                        ? <RefreshCw className="w-3 h-3 animate-spin" />
                                        : <Check className="w-3 h-3" />}
                                    </button>
                                  </div>
                                  {catPct !== null && (
                                    <div className="mt-1.5 h-1 bg-slate-700 rounded-full overflow-hidden w-28">
                                      <div
                                        className={`h-full rounded-full ${catPct >= 90 ? 'bg-emerald-500' : catPct >= 75 ? 'bg-blue-500' : catPct >= 60 ? 'bg-amber-500' : 'bg-red-500'}`}
                                        style={{ width: `${catPct}%` }}
                                      />
                                    </div>
                                  )}
                                  {catPct !== null && (
                                    <p className="mt-1 text-[11px] text-slate-500 whitespace-nowrap">
                                      <span className="font-semibold text-slate-200">{categoryContribution(earned, max, cat.weight)}%</span>
                                      {' '}of {cat.weight}% <span className="text-slate-600">· {catPct}%</span>
                                    </p>
                                  )}
                                </td>
                              );
                            })}
                            {/* Weighted grade */}
                            <td className="px-4 py-3">
                              <span className={`text-sm font-bold ${
                                weighted === '—' ? 'text-slate-500' :
                                parseFloat(weighted) >= 90 ? 'text-emerald-400' :
                                parseFloat(weighted) >= 80 ? 'text-blue-400' :
                                parseFloat(weighted) >= 70 ? 'text-amber-400' :
                                parseFloat(weighted) >= 60 ? 'text-orange-400' : 'text-red-400'
                              }`}>
                                {weighted}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* ── Mobile: stacked student cards ── */}
                <div className="md:hidden divide-y divide-slate-700/50">
                  {visibleStudents.map(s => {
                    const weighted = computeWeighted(s);
                    return (
                      <div key={s.email} className="px-4 py-4 space-y-3">
                        {/* Student header */}
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-slate-100 font-semibold text-sm">{s.firstName} {s.lastName}</p>
                            <p className="text-slate-500 text-xs font-mono">{s.email}</p>
                          </div>
                          <span className={`text-sm font-bold px-2.5 py-1 rounded-full border ${
                            weighted === '—'
                              ? 'text-slate-400 bg-slate-700 border-slate-600'
                              : parseFloat(weighted) >= 90 ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30'
                              : parseFloat(weighted) >= 80 ? 'text-blue-400 bg-blue-500/10 border-blue-500/30'
                              : parseFloat(weighted) >= 70 ? 'text-amber-400 bg-amber-500/10 border-amber-500/30'
                              : 'text-red-400 bg-red-500/10 border-red-500/30'
                          }`}>
                            {weighted === '—' ? 'No grades' : weighted}
                          </span>
                        </div>
                        {/* Categories */}
                        <div className="space-y-2">
                          {rubric.map(cat => {
                            const saveKey = `${s.email}-${cat.id}`;
                            const earned = getVal(s.email, cat.id, 'earned');
                            const max    = getVal(s.email, cat.id, 'max');
                            const catPct = max > 0 ? Math.round((earned / max) * 100) : null;
                            return (
                              <div key={cat.id} className="bg-slate-900 rounded-xl px-3 py-2.5">
                                <div className="flex items-center justify-between mb-1.5">
                                  <span className="text-xs text-slate-400 font-medium">{cat.name}</span>
                                  <span className="text-xs text-slate-600">{cat.weight}%</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <input
                                    type="number" min={0}
                                    value={earned}
                                    onChange={e => setVal(s.email, cat.id, 'earned', Number(e.target.value))}
                                    onBlur={() => saveCell(s.email, cat.id)}
                                    className="w-16 bg-slate-700 border border-slate-600 rounded-lg px-2 py-1.5 text-slate-100 text-sm focus:outline-none focus:border-blue-500 text-center"
                                  />
                                  <span className="text-slate-500 text-sm">/</span>
                                  <input
                                    type="number" min={0}
                                    value={max}
                                    onChange={e => setVal(s.email, cat.id, 'max', Number(e.target.value))}
                                    onBlur={() => saveCell(s.email, cat.id)}
                                    className="w-16 bg-slate-700 border border-slate-600 rounded-lg px-2 py-1.5 text-slate-100 text-sm focus:outline-none focus:border-blue-500 text-center"
                                  />
                                  <button
                                    onClick={() => saveCell(s.email, cat.id)}
                                    disabled={savingGrade === saveKey}
                                    className="ml-auto p-1.5 rounded-lg bg-blue-600/20 text-blue-400 hover:bg-blue-600/40 disabled:opacity-50 transition-colors"
                                    title="Save"
                                  >
                                    {savingGrade === saveKey
                                      ? <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                      : <Check className="w-3.5 h-3.5" />}
                                  </button>
                                </div>
                                {catPct !== null && (
                                  <div className="mt-2 h-1.5 bg-slate-700 rounded-full overflow-hidden">
                                    <div
                                      className={`h-full rounded-full transition-all duration-500 ${catPct >= 90 ? 'bg-emerald-500' : catPct >= 75 ? 'bg-blue-500' : catPct >= 60 ? 'bg-amber-500' : 'bg-red-500'}`}
                                      style={{ width: `${catPct}%` }}
                                    />
                                  </div>
                                )}
                                {catPct !== null && (
                                  <p className="mt-1.5 text-xs text-slate-500">
                                    <span className="font-semibold text-slate-200">{categoryContribution(earned, max, cat.weight)}%</span>
                                    {' '}of {cat.weight}% toward final <span className="text-slate-600">· {catPct}%</span>
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* Dropped students — not part of the gradebook calculations above */}
      {droppedGradeRows.length > 0 && (
        <div className="rounded-xl border border-slate-700/70 bg-slate-900/40 px-4 py-3">
          <p className="text-sm font-semibold text-slate-300">Dropped ({droppedGradeRows.length}) <span className="text-xs font-normal text-slate-500">· excluded from the class list and averages</span></p>
          <ul className="mt-2 space-y-1">
            {droppedGradeRows.map(d => (
              <li key={d.email} className="text-xs text-slate-400">
                {d.firstName} {d.lastName} · dropped {d.droppedAt ? new Date(d.droppedAt).toLocaleDateString() : '—'} · last attended {d.lastAttendanceDate ? new Date(`${d.lastAttendanceDate}T12:00:00`).toLocaleDateString() : '—'}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ── Quizzes Tab ───────────────────────────────────────────────────────────────
type QuestionType = 'multiple_choice' | 'true_false' | 'text_input';

interface QuizQuestionDraft {
  id: string;
  text: string;
  imageUrl?: string;
  type: QuestionType;
  options: string[];
  correctOptionIndex: number;
  correctOptionIndices: number[]; // for multi-correct multiple choice
  correctText: string;
  points: number;
  explanation: string;
}

interface QuizDraft {
  id?: string;
  title: string;
  description: string;
  availableFrom: string;
  availableTo: string;
  timeLimitMinutes?: number | null;
  published: boolean;
  questions: QuizQuestionDraft[];
  audienceMode: 'all' | 'selected';
  allowedStudents: string[];
}

interface QuizListItem {
  id: string;
  title: string;
  description?: string;
  published: boolean;
  availableFrom: string;
  availableTo: string;
  timeLimitMinutes?: number | null;
  questionCount: number;
  submissionCount: number;
  courseId: string;
  questions?: any[];
  audienceMode?: 'all' | 'selected';
  allowedStudents?: string[];
}

async function uploadImage(file: File): Promise<string> {
  // Step 1: Get a short-lived SAS write URL + long-lived SAS read URL from the API
  const r1 = await fetch('/api/instructor/get-upload-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ container: 'quiz-images', fileName: file.name, mimeType: file.type }),
  });
  const j1 = await r1.json();
  if (!r1.ok || !j1.uploadUrl) throw new Error(j1.error ?? 'Could not get upload URL');

  // Step 2: PUT the raw file directly to Azure Blob (same as resource uploads)
  const r2 = await fetch(j1.uploadUrl, {
    method: 'PUT',
    headers: { 'x-ms-blob-type': 'BlockBlob', 'Content-Type': file.type },
    body: file,
  });
  if (!r2.ok) throw new Error(`Blob upload failed: ${r2.status}`);

  return j1.downloadUrl as string;
}

function emptyQuestion(): QuizQuestionDraft {
  return {
    id: `q-${Date.now()}-${Math.random()}`,
    text: '',
    type: 'multiple_choice',
    options: ['', '', '', ''],
    correctOptionIndex: 0,
    correctOptionIndices: [],
    correctText: '',
    points: 1,
    explanation: '',
  };
}

function emptyDraft(): QuizDraft {
  return {
    title: '',
    description: '',
    availableFrom: '',
    availableTo: '',
    timeLimitMinutes: null,
    published: false,
    questions: [emptyQuestion()],
    audienceMode: 'all',
    allowedStudents: [],
  };
}

function QuizBuilder({ course, initial, onBack }: { course: string; initial?: QuizListItem; onBack: () => void }) {
  const [draft, setDraft] = useState<QuizDraft>(() => {
    if (!initial) return emptyDraft();
    // Pre-populate from existing quiz data
    const questions: QuizQuestionDraft[] = (initial.questions ?? []).map((q: any) => {
      const type: QuestionType = (q.type ?? 'multiple_choice').replace(/-/g, '_') as QuestionType;
      const ca = q.correctAnswer;
      return {
        id: q.id ?? `q-${Date.now()}-${Math.random()}`,
        text: q.text ?? '',
        imageUrl: q.imageUrl,
        type,
        options: q.options ?? ['', '', '', ''],
        correctOptionIndex: Array.isArray(ca) ? (ca[0] ?? 0) : (typeof ca === 'number' ? ca : 0),
        correctOptionIndices: Array.isArray(ca) ? ca : [],
        correctText: typeof ca === 'string' ? ca : '',
        points: q.points ?? 1,
        explanation: q.explanation ?? '',
      };
    });
    const qid = (initial as any).quizId ?? initial.id;
    return {
      id: qid,
      title: initial.title,
      description: initial.description ?? '',
      availableFrom: initial.availableFrom,
      availableTo: initial.availableTo,
      timeLimitMinutes: initial.timeLimitMinutes ?? null,
      published: initial.published,
      questions: questions.length > 0 ? questions : [emptyQuestion()],
      audienceMode: initial.audienceMode ?? 'all',
      allowedStudents: initial.allowedStudents ?? [],
    };
  });
  const [saving, setSaving]             = useState(false);
  const [uploading, setUploading]       = useState<string | null>(null);
  const [publishOpen, setPublishOpen]   = useState(false);
  const [pickerOpen, setPickerOpen]     = useState(false);
  const [enrolledStudents, setEnrolled] = useState<{email:string;firstName:string;lastName:string}[]>([]);
  const [pickerSel, setPickerSel]       = useState<string[]>([]);
  const [loadingEnrolled, setLoadingEnr]= useState(false);

  function setField<K extends keyof QuizDraft>(field: K, value: QuizDraft[K]) {
    setDraft((d) => ({ ...d, [field]: value }));
  }

  function updateQ(idx: number, patch: Partial<QuizQuestionDraft>) {
    setDraft((d) => {
      const qs = [...d.questions];
      qs[idx] = { ...qs[idx], ...patch };
      return { ...d, questions: qs };
    });
  }

  function addQ() {
    if (draft.questions.length >= 10) return;
    setDraft((d) => ({ ...d, questions: [...d.questions, emptyQuestion()] }));
  }

  function removeQ(idx: number) {
    setDraft((d) => ({ ...d, questions: d.questions.filter((_, i) => i !== idx) }));
  }

  async function handleImageUpload(qIdx: number, file: File) {
    const key = draft.questions[qIdx].id;
    setUploading(key);
    try {
      const url = await uploadImage(file);
      updateQ(qIdx, { imageUrl: url });
    } catch {
      alert('Image upload failed');
    } finally {
      setUploading(null);
    }
  }

  async function save(publish: boolean, audienceMode: 'all' | 'selected' = 'all', allowedStudents: string[] = []) {
    setSaving(true);
    try {
      const payload = {
        ...draft,
        quizId: draft.id,
        courseId: course,
        published: publish,
        audienceMode,
        allowedStudents,
        questions: draft.questions.map((q) => ({
          ...q,
          correctAnswer: q.type === 'text_input'
            ? q.correctText
            : q.type === 'true_false'
              ? q.correctOptionIndex
              : (q.correctOptionIndices?.length > 0 ? q.correctOptionIndices : q.correctOptionIndex),
        })),
      };
      const r = await fetch('/api/instructor/save-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (r.ok) onBack();
      else alert('Failed to save quiz');
    } finally {
      setSaving(false);
    }
  }

  async function publishForLiveNow() {
    setPublishOpen(false);
    if (!course || course === 'all') {
      alert('Please select a specific course before publishing.');
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(`/api/instructor/online-students?courseId=${course}`).then(r => r.ok ? r.json() : { students: [] });
      const emails: string[] = (response.students ?? []).map((s: any) => s.email);
      if (emails.length === 0) {
        alert('No students are online right now. Have them open the app first.');
        setSaving(false);
        return;
      }
      if (!confirm(`Publish for ${emails.length} online student${emails.length !== 1 ? 's' : ''}?`)) { setSaving(false); return; }
      await save(true, 'selected', emails);
    } finally {
      setSaving(false);
    }
  }

  async function openStudentPicker() {
    setPublishOpen(false);
    if (!course || course === 'all') {
      alert('Please select a specific course before publishing.');
      return;
    }
    setLoadingEnr(true);
    setPickerOpen(true);
    try {
      const response = await fetch(`/api/instructor/enrolled-students?courseId=${course}`).then(r => r.ok ? r.json() : { students: [] });
      const all: {email:string;firstName:string;lastName:string}[] = response.students ?? [];
      all.sort((a, b) => a.firstName.localeCompare(b.firstName));
      setEnrolled(all);
      setPickerSel(draft.allowedStudents.length > 0 ? [...draft.allowedStudents] : []);
    } finally {
      setLoadingEnr(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button onClick={onBack} className="p-2 rounded-lg border border-slate-700 text-slate-400 hover:text-slate-100 hover:border-slate-500 transition-colors">
          ← Back
        </button>
        <h3 className="font-semibold text-slate-100">Quiz Builder</h3>
      </div>

      {/* Meta fields */}
      <div className="bg-slate-800 border border-slate-700 rounded-2xl p-5 space-y-4">
        <div>
          <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Title</label>
          <input
            value={draft.title}
            onChange={(e) => setField('title', e.target.value)}
            placeholder="Quiz title"
            className="mt-1 w-full bg-slate-700 border border-slate-600 rounded-xl px-4 py-2.5 text-slate-100 text-sm placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Description <span className="text-slate-600 normal-case font-normal">(optional, markdown supported)</span></label>
          <textarea
            value={draft.description}
            onChange={(e) => setField('description', e.target.value)}
            rows={3}
            placeholder="Instructions or description…"
            className="mt-1 w-full bg-slate-700 border border-slate-600 rounded-xl px-4 py-2.5 text-slate-100 text-sm placeholder-slate-500 focus:outline-none focus:border-blue-500 resize-none"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Available From</label>
            <input
              type="datetime-local"
              value={draft.availableFrom}
              onChange={(e) => setField('availableFrom', e.target.value)}
              style={{ colorScheme: 'dark' }}
              className="mt-1 w-full bg-slate-700 border border-slate-600 rounded-xl px-4 py-2.5 text-slate-100 text-sm focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Available Until</label>
            <input
              type="datetime-local"
              value={draft.availableTo}
              onChange={(e) => setField('availableTo', e.target.value)}
              style={{ colorScheme: 'dark' }}
              className="mt-1 w-full bg-slate-700 border border-slate-600 rounded-xl px-4 py-2.5 text-slate-100 text-sm focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex-1 min-w-[160px]">
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Time Limit <span className="text-slate-600 normal-case font-normal">(minutes, optional)</span></label>
            <input
              type="number"
              min={1}
              max={360}
              placeholder="No limit"
              value={draft.timeLimitMinutes ?? ''}
              onChange={(e) => setField('timeLimitMinutes', e.target.value ? parseInt(e.target.value, 10) : null)}
              className="mt-1 w-full bg-slate-700 border border-slate-600 rounded-xl px-4 py-2.5 text-slate-100 text-sm placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>
          {/* Audience indicator — changed at save time via the publish button */}
          {draft.published && (
            <div className="mt-4 flex items-center gap-2 text-xs text-slate-400">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              {draft.audienceMode === 'selected'
                ? `Published for ${draft.allowedStudents.length} selected student${draft.allowedStudents.length !== 1 ? 's' : ''}`
                : 'Published for all students'}
            </div>
          )}
        </div>
      </div>

      {/* Questions */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="font-semibold text-slate-100 text-sm">Questions ({draft.questions.length}/10)</h4>
          <button
            onClick={addQ}
            disabled={draft.questions.length >= 10}
            className="flex items-center gap-1.5 text-sm text-blue-400 hover:text-blue-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <Plus className="w-4 h-4" /> Add Question
          </button>
        </div>

        {draft.questions.map((q, idx) => (
          <div key={q.id} className="bg-slate-800 border border-slate-700 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Q{idx + 1}</span>
              <button
                onClick={() => removeQ(idx)}
                disabled={draft.questions.length === 1}
                className="p-1.5 text-slate-600 hover:text-red-400 disabled:opacity-30 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <textarea
              value={q.text}
              onChange={(e) => updateQ(idx, { text: e.target.value })}
              placeholder="Question text…"
              rows={2}
              className="w-full bg-slate-700 border border-slate-600 rounded-xl px-4 py-2.5 text-slate-100 text-sm placeholder-slate-500 focus:outline-none focus:border-blue-500 resize-none"
            />

            {/* Image */}
            <div className="space-y-2">
              <label className="text-xs text-slate-500 font-semibold uppercase tracking-wider">Image (optional)</label>
              <div className="flex items-center gap-3 flex-wrap">
                <label className={`flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-600 text-xs text-slate-400 hover:text-slate-200 hover:border-slate-500 cursor-pointer transition-colors ${uploading === q.id ? 'opacity-50' : ''}`}>
                  <Upload className="w-3.5 h-3.5" />
                  {uploading === q.id ? 'Uploading…' : 'Upload Image'}
                  <input type="file" accept="image/*" className="hidden"
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImageUpload(idx, f); }} />
                </label>
                {q.imageUrl && (
                  <button onClick={() => updateQ(idx, { imageUrl: undefined })}
                    className="text-xs text-red-400 hover:text-red-300 transition-colors">✕ Remove</button>
                )}
              </div>
              {q.imageUrl && (
                <img src={q.imageUrl} alt="Question image preview"
                  className="mt-1 max-h-56 max-w-full rounded-xl border border-slate-600 object-contain bg-slate-900" />
              )}
            </div>

            {/* Type selector */}
            <div className="flex gap-2 flex-wrap">
              {(['multiple_choice', 'true_false', 'text_input'] as QuestionType[]).map((t) => (
                <button key={t}
                  onClick={() => {
                    const patch: Partial<QuizQuestionDraft> = { type: t };
                    if (t === 'true_false') { patch.options = ['True', 'False']; patch.correctOptionIndex = 0; patch.correctOptionIndices = []; }
                    if (t === 'multiple_choice' && q.type !== 'multiple_choice') { patch.options = ['', '', '', '']; patch.correctOptionIndex = 0; patch.correctOptionIndices = []; }
                    updateQ(idx, patch);
                  }}
                  className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                    q.type === t ? 'bg-blue-600 border-blue-500 text-white' : 'bg-slate-700 border-slate-600 text-slate-400 hover:text-slate-200'
                  }`}>
                  {t === 'multiple_choice' ? 'Multiple Choice' : t === 'true_false' ? 'True / False' : 'Text Input'}
                </button>
              ))}
            </div>

            {/* Multiple Choice options */}
            {q.type === 'multiple_choice' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs text-slate-500 font-semibold uppercase tracking-wider">
                    Options ({q.correctOptionIndices?.length > 0 ? 'check all correct' : 'select correct'})
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input type="checkbox"
                      checked={q.correctOptionIndices?.length > 0}
                      onChange={(e) => updateQ(idx, {
                        correctOptionIndices: e.target.checked ? [q.correctOptionIndex] : [],
                      })}
                      className="w-3 h-3 accent-blue-500" />
                    <span className="text-xs text-slate-400">Multiple correct</span>
                  </label>
                </div>
                {q.options.map((opt, oi) => {
                  const isMulti = q.correctOptionIndices?.length > 0;
                  return (
                    <div key={oi} className="flex items-center gap-2">
                      {isMulti ? (
                        <input type="checkbox"
                          checked={q.correctOptionIndices.includes(oi)}
                          onChange={() => {
                            const curr = q.correctOptionIndices ?? [];
                            const next = curr.includes(oi) ? curr.filter(i => i !== oi) : [...curr, oi];
                            updateQ(idx, { correctOptionIndices: next });
                          }}
                          className="accent-blue-500 shrink-0 w-4 h-4" />
                      ) : (
                        <input type="radio" name={`correct-${q.id}`}
                          checked={q.correctOptionIndex === oi}
                          onChange={() => updateQ(idx, { correctOptionIndex: oi })}
                          className="accent-blue-500 shrink-0" />
                      )}
                      <input value={opt}
                        onChange={(e) => {
                          const newOpts = [...q.options];
                          newOpts[oi] = e.target.value;
                          updateQ(idx, { options: newOpts });
                        }}
                        placeholder={`Option ${String.fromCharCode(65 + oi)}`}
                        className="flex-1 bg-slate-700 border border-slate-600 rounded-lg px-3 py-1.5 text-slate-100 text-sm placeholder-slate-500 focus:outline-none focus:border-blue-500" />
                      {q.options.length > 2 && (
                        <button
                          onClick={() => {
                            const newOpts = q.options.filter((_, i) => i !== oi);
                            const newIdx = q.correctOptionIndex >= newOpts.length ? newOpts.length - 1 : q.correctOptionIndex;
                            const newIdxs = (q.correctOptionIndices ?? []).filter(i => i !== oi).map(i => i > oi ? i - 1 : i);
                            updateQ(idx, { options: newOpts, correctOptionIndex: newIdx, correctOptionIndices: newIdxs });
                          }}
                          className="p-1 text-slate-600 hover:text-red-400 transition-colors shrink-0" title="Remove option">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
                <button onClick={() => updateQ(idx, { options: [...q.options, ''] })}
                  className="text-xs text-blue-400 hover:text-blue-300 transition-colors">
                  + Add option
                </button>
              </div>
            )}

            {/* True / False */}
            {q.type === 'true_false' && (
              <div className="space-y-2">
                <label className="text-xs text-slate-500 font-semibold uppercase tracking-wider">Select correct answer</label>
                {['True', 'False'].map((opt, oi) => (
                  <div key={oi} className="flex items-center gap-2">
                    <input type="radio" name={`tf-${q.id}`}
                      checked={q.correctOptionIndex === oi}
                      onChange={() => updateQ(idx, { correctOptionIndex: oi })}
                      className="accent-blue-500 shrink-0" />
                    <span className="flex-1 bg-slate-700/50 border border-slate-600 rounded-lg px-3 py-1.5 text-slate-200 text-sm">{opt}</span>
                  </div>
                ))}
              </div>
            )}

            {q.type === 'text_input' && (
              <div>
                <label className="text-xs text-slate-500 font-semibold uppercase tracking-wider">Correct Answer</label>
                <input
                  value={q.correctText}
                  onChange={(e) => updateQ(idx, { correctText: e.target.value })}
                  placeholder="Expected answer text"
                  className="mt-1 w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
                <p className="mt-1 text-xs text-slate-600">Tip: use <span className="text-slate-500 font-mono">|</span> to accept multiple answers — e.g. <span className="text-slate-500 font-mono">NAT | Network Address Translation</span>. Punctuation and capitalisation are ignored automatically.</p>
              </div>
            )}

            <div className="flex items-center gap-4 flex-wrap">
              <div>
                <label className="text-xs text-slate-500 font-semibold uppercase tracking-wider">Points</label>
                <input
                  type="number" min={1} value={q.points}
                  onChange={(e) => updateQ(idx, { points: Number(e.target.value) })}
                  className="mt-1 w-20 bg-slate-700 border border-slate-600 rounded-lg px-3 py-1.5 text-slate-100 text-sm focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="flex-1 min-w-48">
                <label className="text-xs text-slate-500 font-semibold uppercase tracking-wider">Explanation (optional)</label>
                <input
                  value={q.explanation}
                  onChange={(e) => updateQ(idx, { explanation: e.target.value })}
                  placeholder="Shown after submission…"
                  className="mt-1 w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-1.5 text-slate-100 text-sm placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Save buttons */}
      <div className="flex gap-3 flex-wrap items-center">
        <button
          onClick={() => save(false)}
          disabled={saving}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-600 text-slate-300 hover:text-slate-100 hover:border-slate-500 disabled:opacity-50 transition-colors text-sm font-medium"
        >
          {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : null}
          Save Draft
        </button>

        {/* Publish dropdown */}
        <div className="relative">
          <button
            onClick={() => setPublishOpen(o => !o)}
            disabled={saving}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
          >
            {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            Publish for…
            <svg className="w-3 h-3 ml-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
          </button>
          {publishOpen && (
            <div className="absolute left-0 bottom-full mb-2 w-56 bg-slate-800 border border-slate-600 rounded-xl shadow-2xl z-50 overflow-hidden">
              <button
                onClick={() => { setPublishOpen(false); save(true, 'all', []); }}
                className="w-full text-left px-4 py-3 text-sm text-slate-200 hover:bg-slate-700 transition-colors border-b border-slate-700"
              >
                <div className="font-medium">All Students</div>
                <div className="text-xs text-slate-400 mt-0.5">Everyone enrolled in this course</div>
              </button>
              <button
                onClick={publishForLiveNow}
                className="w-full text-left px-4 py-3 text-sm text-slate-200 hover:bg-slate-700 transition-colors border-b border-slate-700"
              >
                <div className="font-medium flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse inline-block" />
                  Live Right Now
                </div>
                <div className="text-xs text-slate-400 mt-0.5">Only students currently online</div>
              </button>
              <button
                onClick={openStudentPicker}
                className="w-full text-left px-4 py-3 text-sm text-slate-200 hover:bg-slate-700 transition-colors"
              >
                <div className="font-medium">Select Students</div>
                <div className="text-xs text-slate-400 mt-0.5">Pick from enrolled students</div>
              </button>
            </div>
          )}
        </div>

        <button onClick={onBack} className="px-5 py-2.5 rounded-xl text-slate-500 hover:text-slate-300 transition-colors text-sm">
          Cancel
        </button>
      </div>

      {/* Student Picker Modal */}
      {pickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-md max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between p-5 border-b border-slate-700">
              <h3 className="font-bold text-slate-100">Select Students</h3>
              <button onClick={() => setPickerOpen(false)} className="text-slate-400 hover:text-slate-100 text-xl leading-none">✕</button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {loadingEnrolled ? (
                <p className="text-slate-400 text-sm text-center py-8">Loading students…</p>
              ) : enrolledStudents.length === 0 ? (
                <p className="text-slate-500 text-sm italic text-center py-8">No enrolled students found.</p>
              ) : (
                <div className="space-y-1">
                  <label className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-slate-800 cursor-pointer mb-2">
                    <input
                      type="checkbox"
                      checked={pickerSel.length === enrolledStudents.length}
                      onChange={(e) => setPickerSel(e.target.checked ? enrolledStudents.map(s => s.email) : [])}
                      className="w-4 h-4 accent-blue-500"
                    />
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Select All</span>
                  </label>
                  {enrolledStudents.map(s => (
                    <label key={s.email} className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pickerSel.includes(s.email)}
                        onChange={(e) => setPickerSel(prev =>
                          e.target.checked ? [...prev, s.email] : prev.filter(em => em !== s.email)
                        )}
                        className="w-4 h-4 accent-blue-500"
                      />
                      <span className="text-slate-200 text-sm">{s.firstName} {s.lastName}</span>
                      <span className="text-slate-500 text-xs ml-auto">{s.email}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
            <div className="p-4 border-t border-slate-700 flex gap-3">
              <button
                onClick={() => setPickerOpen(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-600 text-slate-300 hover:text-slate-100 text-sm transition-colors"
              >
                Cancel
              </button>
              <button
                disabled={pickerSel.length === 0 || saving}
                onClick={() => { setPickerOpen(false); save(true, 'selected', pickerSel); }}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
              >
                {saving ? 'Publishing…' : `Publish for ${pickerSel.length} student${pickerSel.length !== 1 ? 's' : ''}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── QuizResultsPanel ──────────────────────────────────────────────────────────
function QuizResultsPanel({ quizId, courseId }: { quizId: string; courseId: string }) {
  const [open, setOpen]     = useState(false);
  const [loading, setLoad]  = useState(false);
  const [subs, setSubs]     = useState<any[] | null>(null);
  const [reviewing, setReviewing] = useState<string | null>(null); // email being reviewed
  const [quizMaxScore, setQuizMaxScore] = useState<number>(0);
  const [activeCanvas, setActiveCanvas] = useState<Set<string>>(new Set());
  const [canvasScores, setCanvasScores] = useState<Record<string, string>>({});
  const [savingCanvas, setSavingCanvas] = useState<string | null>(null);

  async function load() {
    if (subs !== null) return;
    setLoad(true);
    try {
      const r = await fetch(`/api/instructor/quiz-submissions?quizId=${quizId}&courseId=${courseId}`);
      if (r.ok) { const d = await r.json(); setSubs(d.submissions ?? []); setQuizMaxScore(d.quizMaxScore ?? 0); }
    } catch { /* ignore */ }
    finally { setLoad(false); }
  }

  function toggle() {
    if (!open) load();
    setOpen(o => !o);
  }

  async function gradeAnswer(email: string, questionId: string, correct: boolean) {
    const r = await fetch('/api/instructor/grade-answer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quizId, email, questionId, correct }),
    });
    if (r.ok) {
      const data = await r.json();
      // Update local subs state with the new score/pendingGrade
      setSubs(prev => prev ? prev.map(s => {
        if (s.email !== email) return s;
        const updatedResults = { ...s.results };
        if (updatedResults[questionId]) {
          updatedResults[questionId] = { ...updatedResults[questionId], correct, pendingManualGrade: false, pointsEarned: correct ? updatedResults[questionId].pointsMax : 0, manuallyGraded: true };
        }
        return { ...s, score: data.score, pendingGrade: data.pendingGrade, results: updatedResults };
      }) : prev);
    }
  }

  function handleCanvasToggle(email: string, isCanvas: boolean) {
    setActiveCanvas(prev => {
      const next = new Set(prev);
      if (isCanvas) next.add(email);
      else next.delete(email);
      return next;
    });
  }

  async function saveCanvasScore(email: string) {
    const score = Number(canvasScores[email] ?? 0);
    const snapshot = subs;
    // Optimistic update — show canvas badge immediately
    setSubs(prev => prev ? prev.map(s => s.email === email ? {
      ...s, submitted: true, submittedViaCanvas: true,
      score, maxScore: quizMaxScore, submittedAt: new Date().toISOString(), pendingGrade: false,
    } : s) : prev);
    setActiveCanvas(prev => { const n = new Set(prev); n.delete(email); return n; });
    setSavingCanvas(email);
    try {
      const r = await fetch('/api/instructor/mark-quiz-canvas', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quizId, email, score, maxScore: quizMaxScore }),
      });
      if (!r.ok) {
        setSubs(snapshot);
        const err = await r.json().catch(() => ({}));
        alert(`Failed to save (${r.status}): ${err.error ?? 'Unknown error'}`);
      }
    } catch (e: any) {
      setSubs(snapshot);
      alert('Network error: ' + (e?.message ?? String(e)));
    } finally { setSavingCanvas(null); }
  }

  const submitted = subs ? subs.filter(s => s.submitted) : [];
  const pending   = submitted.filter(s => s.pendingGrade);
  const notSubmitted = subs ? subs.filter(s => !s.submitted) : [];

  return (
    <div className="border border-slate-700/60 rounded-xl overflow-hidden">
      <button
        onClick={toggle}
        className="w-full flex items-center justify-between px-4 py-2.5 text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-700/30 transition-colors"
      >
        <span className="flex items-center gap-1.5">
          <span>📊</span>
          {subs === null ? 'View Submissions' : (
            <>
              {submitted.length} submitted{notSubmitted.length > 0 ? ` · ${notSubmitted.length} pending` : ''}
              {pending.length > 0 && <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30">⚠️ {pending.length} need grading</span>}
            </>
          )}
        </span>
        <span>{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="bg-slate-900/50 px-4 pb-3 space-y-1 max-h-96 overflow-y-auto">
          {loading && <p className="text-xs text-slate-500 py-2">Loading…</p>}
          {subs !== null && subs.length === 0 && <p className="text-xs text-slate-500 py-2">No students enrolled.</p>}
          {subs !== null && subs.length > 0 && (
            <div className="space-y-1 mt-1">
              {subs.map((s) => (
                <div key={s.email} className="border border-slate-800 rounded-lg overflow-hidden">
                  {/* Summary row */}
                  <div className="flex items-center gap-2 px-3 py-2 text-xs">
                    <span className="text-slate-300 font-medium flex-1">{s.firstName} {s.lastName}</span>
                    {s.submittedViaCanvas ? (
                      <>
                        <span className="text-xs px-1.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-400 border border-indigo-500/40">Via Canvas</span>
                        {s.score != null && <span className="text-blue-400 font-semibold">{s.score}/{s.maxScore ?? quizMaxScore}</span>}
                      </>
                    ) : s.submitted ? (
                      <>
                        <span className="text-blue-400 font-semibold">{s.score}/{s.maxScore}</span>
                        <span className={`font-semibold ${s.score / s.maxScore >= 0.7 ? 'text-emerald-400' : 'text-red-400'}`}>
                          ({Math.round((s.score / s.maxScore) * 100)}%)
                        </span>
                        <span className="text-slate-500">{new Date(s.submittedAt).toLocaleDateString()}</span>
                        {s.pendingGrade && (
                          <button
                            onClick={() => setReviewing(reviewing === s.email ? null : s.email)}
                            className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 hover:bg-amber-500/30 transition-colors"
                          >
                            ⚠️ Review
                          </button>
                        )}
                        {!s.pendingGrade && Object.values(s.results ?? {}).some((r: any) => r.type === 'text_input') && (
                          <button
                            onClick={() => setReviewing(reviewing === s.email ? null : s.email)}
                            className="px-2 py-0.5 rounded-full bg-slate-700 text-slate-400 border border-slate-600 hover:bg-slate-600 transition-colors"
                          >
                            📋 Answers
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <select
                          value={activeCanvas.has(s.email) ? 'canvas' : 'not_submitted'}
                          onChange={e => handleCanvasToggle(s.email, e.target.value === 'canvas')}
                          className="text-xs px-2 py-0.5 rounded-full border cursor-pointer focus:outline-none appearance-none bg-transparent text-slate-500 border-slate-600/40"
                        >
                          <option value="not_submitted">Not submitted</option>
                          <option value="canvas">Submitted via Canvas</option>
                        </select>
                        {activeCanvas.has(s.email) && (
                          <>
                            <input
                              type="number" min={0} max={quizMaxScore}
                              value={canvasScores[s.email] ?? ''}
                              onChange={e => setCanvasScores(prev => ({ ...prev, [s.email]: e.target.value }))}
                              className="w-14 bg-slate-900 border border-slate-600 text-slate-200 rounded-lg px-1.5 py-0.5 text-xs text-center"
                              placeholder="pts"
                            />
                            <span className="text-slate-500">/{quizMaxScore}</span>
                            <button
                              onClick={() => saveCanvasScore(s.email)}
                              disabled={savingCanvas === s.email}
                              className="p-1 bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-400 border border-emerald-600/30 rounded-lg transition-colors disabled:opacity-50"
                            >
                              {savingCanvas === s.email
                                ? <RefreshCw className="w-3 h-3 animate-spin" />
                                : <Check className="w-3 h-3" />}
                            </button>
                          </>
                        )}
                      </>
                    )}
                  </div>

                  {/* Text answer review panel */}
                  {reviewing === s.email && s.submitted && (
                    <div className="border-t border-slate-700/50 bg-slate-800/50 px-3 pb-2 space-y-2 pt-2">
                      {Object.entries(s.results ?? {})
                        .filter(([, r]: [string, any]) => r.type === 'text_input' || r.type === 'text-input')
                        .map(([qId, r]: [string, any]) => (
                          <div key={qId} className={`rounded-lg p-2 text-xs border ${r.pendingManualGrade ? 'border-amber-500/30 bg-amber-900/10' : r.correct ? 'border-emerald-700/30 bg-emerald-900/10' : 'border-red-700/30 bg-red-900/10'}`}>
                            <p className="text-slate-400 font-medium mb-1">{r.questionText}</p>
                            <p className="text-slate-300">Student: <span className="font-mono">{String(r.studentAnswer || '(blank)')}</span></p>
                            <p className="text-slate-500">Expected: <span className="font-mono text-emerald-400">{String(r.correctAnswer ?? '')}</span></p>
                            {r.pendingManualGrade && (
                              <div className="flex gap-2 mt-1.5">
                                <button
                                  onClick={() => gradeAnswer(s.email, qId, true)}
                                  className="flex-1 py-1 rounded-lg bg-emerald-600/30 text-emerald-400 hover:bg-emerald-600/50 border border-emerald-600/40 transition-colors font-semibold"
                                >✓ Mark Correct</button>
                                <button
                                  onClick={() => gradeAnswer(s.email, qId, false)}
                                  className="flex-1 py-1 rounded-lg bg-red-900/30 text-red-400 hover:bg-red-900/50 border border-red-700/40 transition-colors font-semibold"
                                >✗ Mark Incorrect</button>
                              </div>
                            )}
                            {!r.pendingManualGrade && (
                              <p className="mt-1 text-slate-500">{r.manuallyGraded ? '(manually graded)' : ''} {r.correct ? '✓ Correct' : '✗ Incorrect'} — {r.pointsEarned}/{r.pointsMax} pts</p>
                            )}
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function QuizzesTab() {
  const [course, setCourse]       = useState<'all' | string>('all');
  const [quizzes, setQuizzes]     = useState<QuizListItem[]>([]);
  const [loading, setLoading]     = useState(true);
  const [building, setBuilding]   = useState(false);
  const [editTarget, setEditTarget] = useState<QuizListItem | undefined>(undefined);
  const [cleaningQuizzes, setCleaningQuizzes] = useState(false);

  async function load(courseId: string) {
    setLoading(true);
    try {
      if (courseId === 'all') {
        const results = await Promise.all(
          ALL_COURSE_IDS.map(cid => fetch(`/api/instructor/quizzes?courseId=${cid}`).then(r => r.ok ? r.json() : { quizzes: [] }))
        );
        setQuizzes(results.flatMap(d => d.quizzes ?? []));
      } else {
        const r = await fetch(`/api/instructor/quizzes?courseId=${courseId}`);
        if (r.ok) {
          const data = await r.json();
          // API returns { quizzes: QuizListItem[] }
          setQuizzes(data.quizzes ?? []);
        }
      }
    } catch (e) {
      console.error('Failed to load quizzes:', e);
    } finally { setLoading(false); }
  }

  useEffect(() => { load(course); }, [course]);

  async function deleteQuiz(q: QuizListItem) {
    const qid = (q as any).quizId ?? q.id;
    const confirmMsg = q.submissionCount > 0
      ? `Delete "${q.title}"?\n\nThis will permanently delete the quiz and ${q.submissionCount} student submission${q.submissionCount !== 1 ? 's' : ''}.\n\nRubric grade entries are NOT affected — you can wipe those separately from the Grades tab.`
      : `Delete "${q.title}"?\n\nThis quiz has no submissions. It will be permanently deleted.`;
    if (!confirm(confirmMsg)) return;
    const r = await fetch('/api/instructor/delete-quiz', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ courseId: q.courseId, quizId: qid }),
    });
    if (r.ok) { load(course); }
    else { const d = await r.json().catch(() => ({})); alert(`Delete failed: ${d?.error ?? 'Unknown error'}`); }
  }

  if (building) {
    return (
      <QuizBuilder
        course={editTarget?.courseId ?? course}
        initial={editTarget}
        onBack={() => { setBuilding(false); setEditTarget(undefined); load(course); }}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Course selector */}
      <div className="flex gap-1 bg-slate-800 border border-slate-700 rounded-xl p-1 overflow-x-auto no-scrollbar">
        <button
          onClick={() => setCourse('all')}
          className={`shrink-0 whitespace-nowrap text-sm font-medium px-3 py-2 rounded-lg transition-colors ${
            course === 'all' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-700'
          }`}
        >
          All Courses
        </button>
        {COURSES.map((c) => (
          <button
            key={c.id}
            onClick={() => setCourse(c.id)}
            className={`shrink-0 whitespace-nowrap text-sm font-medium px-3 py-2 rounded-lg transition-colors ${
              course === c.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-700'
            }`}
          >
            {c.label.split('—')[0].trim()}
          </button>
        ))}
      </div>

      {/* Toolbar */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h3 className="font-semibold text-slate-100">Quizzes</h3>
        <div className="flex items-center gap-2">
          <button onClick={() => load(course)} className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {/* One-time cleanup: wipe CYBR4310 + TEST quiz data */}
          <button
            onClick={async () => {
              if (!confirm('This will permanently delete all quizzes and quiz submissions for CYBR 4310 and TEST 101 (keeping ITSY 2301 and ITSY 1371 intact). Continue?')) return;
              setCleaningQuizzes(true);
              try {
                const r = await fetch('/api/instructor/cleanup-quiz-data', {
                  method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ confirm: 'yes' }),
                });
                const d = await r.json();
                if (r.ok) {
                  alert(`Cleanup complete.\nQuizzes deleted: ${d.quizzesDeleted?.length ?? 0}\nSubmissions deleted: ${d.submissionsDeleted?.length ?? 0}`);
                  load(course);
                } else {
                  alert('Cleanup failed: ' + (d.error ?? 'Unknown error'));
                }
              } catch (e: any) {
                alert('Network error: ' + e.message);
              } finally {
                setCleaningQuizzes(false);
              }
            }}
            disabled={cleaningQuizzes}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-900/30 hover:bg-red-900/50 disabled:opacity-50 disabled:cursor-not-allowed text-red-400 border border-red-700/40 text-xs font-medium transition-colors"
          >
            <Trash2 className={`w-3.5 h-3.5 ${cleaningQuizzes ? 'animate-spin' : ''}`} />
            {cleaningQuizzes ? 'Cleaning…' : 'Wipe CYBR4310 & TEST quizzes'}
          </button>
          <button
            onClick={() => { setEditTarget(undefined); setBuilding(true); }}
            disabled={course === 'all'}
            title={course === 'all' ? 'Select a specific course to create a quiz' : ''}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors"
          >
            <Plus className="w-4 h-4" /> New Quiz
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12 text-slate-500">
          <RefreshCw className="w-5 h-5 animate-spin mr-2" /> Loading…
        </div>
      ) : quizzes.length === 0 ? (
        <div className="rounded-xl bg-slate-800 border border-slate-700 p-12 text-center">
          <p className="text-slate-400 text-sm">No quizzes yet. Click "New Quiz" to create one.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {quizzes.map((q) => (
            <div key={q.id} className="bg-slate-800 border border-slate-700 rounded-2xl px-5 py-4 space-y-3">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <p className="text-slate-100 font-semibold text-sm">{q.title}</p>
                  <div className="flex items-center gap-3 mt-1 text-xs text-slate-500 flex-wrap">
                    <span>{q.questionCount} question{q.questionCount !== 1 ? 's' : ''}</span>
                    <span>{q.submissionCount} submission{q.submissionCount !== 1 ? 's' : ''}</span>
                    <span>{new Date(q.availableFrom).toLocaleDateString()} → {new Date(q.availableTo).toLocaleDateString()}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${
                    q.published
                      ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                      : 'bg-slate-700 text-slate-400 border-slate-600'
                  }`}>
                    {q.published ? 'Published' : 'Draft'}
                  </span>
                  <button
                    onClick={() => { setEditTarget(q); setBuilding(true); }}
                    className="text-xs px-3 py-1.5 rounded-lg border border-slate-600 text-slate-400 hover:text-slate-100 hover:border-slate-500 transition-colors"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => deleteQuiz(q)}
                    className="text-xs px-3 py-1.5 rounded-lg border border-red-900/50 text-red-400 hover:bg-red-900/30 hover:border-red-700 transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </div>
              {/* Quiz Results — lazy-loaded when expanded */}
              <QuizResultsPanel
                quizId={(q as any).quizId ?? q.id}
                courseId={(q as any).courseId ?? ''}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Overview Tab ─────────────────────────────────────────────────────────────
// ── LabPodsTab V2 ─────────────────────────────────────────────────────────────
function LabPodsTab() {
  type SubView = 'pods' | 'assignments' | 'import' | 'audit';
  const [subView, setSubView] = useState<SubView>('pods');
  const [course, setCourse] = useState('sec-ns1-f26');

  // ── Shared data ────────────────────────────────────────────────────────────
  interface PodV2 {
    podKey: string; name: string; professorOnly: string; status: string;
    topologyStatus: string; topologyImageUrl: string; domain: string;
    studentAssignable: string; assignmentCount: number;
    devices: any[]; roleSlotKeys: string[]; maintenanceMessage: string;
  }
  interface StudentRow {
    email: string; firstName: string; lastName: string; username: string;
    assignment: {
      podKey: string; podName: string; roleKey: string; roleName: string;
      deviceKey: string; vmName: string; status: string; assignedAt: string;
    } | null;
  }
  interface TemplateInfo {
    templateKey: string; name: string; courseId: string; importedAt: string;
    roles: { key: string; name: string; responsibilities: string[] }[];
    credentialProfiles: Record<string, { username: string; password: string }>;
  }
  interface AuditEvent {
    rowKey: string; action: string; studentEmail: string; byEmail: string;
    detail: string; fromPodKey: string; toPodKey: string;
    fromRoleKey: string; toRoleKey: string; fromDeviceKey: string; toDeviceKey: string;
    Timestamp: string;
  }

  const [pods, setPods] = useState<PodV2[]>([]);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [template, setTemplate] = useState<TemplateInfo | null>(null);
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState('');

  async function loadAll() {
    setLoading(true);
    try {
      const [podsRes, studRes, tplRes] = await Promise.all([
        fetch(`/api/instructor/labs/pods-v2?courseId=${course}`, { credentials: 'include' }),
        fetch(`/api/instructor/labs/assignments-v2?courseId=${course}`, { credentials: 'include' }),
        fetch(`/api/instructor/labs/templates?courseId=${course}`, { credentials: 'include' }),
      ]);
      // Always replace state for the selected course — a course with no lab template
      // returns 404 for pods, and must NOT keep showing the previous course's pods.
      if (podsRes.ok) { const d = await podsRes.json(); setPods(d.pods ?? []); } else setPods([]);
      if (studRes.ok) { const d = await studRes.json(); setStudents(d.students ?? []); } else setStudents([]);
      if (tplRes.ok) {
        const d = await tplRes.json();
        const tpl = d.templates?.[0] ?? null;
        setTemplate(tpl);
      } else setTemplate(null);
    } finally { setLoading(false); }
  }

  async function loadAudit() {
    const r = await fetch(`/api/instructor/labs/audit?courseId=${course}`, { credentials: 'include' });
    if (r.ok) { const d = await r.json(); setAudit(d.events ?? []); }
  }

  useEffect(() => { loadAll(); }, [course]);
  useEffect(() => { if (subView === 'audit') loadAudit(); }, [subView, course]);

  // ── Assignment actions ────────────────────────────────────────────────────
  const [editEmail, setEditEmail] = useState<string | null>(null);
  const [assignForm, setAssignForm] = useState({ podKey: '', roleKey: '', deviceKey: '' });
  const [assignError, setAssignError] = useState('');

  function startAssign(s: StudentRow) {
    setEditEmail(s.email);
    setAssignError('');
    setAssignForm({
      podKey: s.assignment?.podKey ?? '',
      roleKey: s.assignment?.roleKey ?? '',
      deviceKey: s.assignment?.deviceKey ?? '',
    });
  }

  async function saveAssign(email: string) {
    if (!assignForm.podKey || !assignForm.roleKey || !assignForm.deviceKey) {
      setAssignError('Select pod, role, and VM'); return;
    }
    setSaving(email); setAssignError('');
    try {
      const r = await fetch('/api/instructor/labs/assign', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ courseId: course, studentEmail: email, ...assignForm }),
      });
      const d = await r.json();
      if (!r.ok) { setAssignError(d.error ?? 'Assignment failed'); return; }
      setEditEmail(null); await loadAll();
    } finally { setSaving(''); }
  }

  async function unassign(email: string) {
    if (!confirm(`Remove pod assignment for ${email}?`)) return;
    setSaving(email);
    try {
      await fetch('/api/instructor/labs/unassign', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ courseId: course, studentEmail: email }),
      });
      await loadAll();
    } finally { setSaving(''); }
  }

  // ── Pod status ────────────────────────────────────────────────────────────
  async function setPodStatus(templateKey: string, podKey: string, status: string) {
    await fetch('/api/instructor/labs/set-pod-status', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
      body: JSON.stringify({ templateKey, podKey, status }),
    });
    await loadAll();
  }

  // ── Topology upload ───────────────────────────────────────────────────────
  async function uploadTopology(templateKey: string, podKey: string, file: File) {
    try {
      // Read file as base64
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve((reader.result as string).split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      // Upload directly server-side — no SAS URL needed
      const r1 = await fetch('/api/instructor/upload-topology-direct', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ filename: file.name, contentType: file.type || 'image/png', data }),
      });
      const j1 = await r1.json();
      if (!r1.ok || !j1.url) { alert(j1.error ?? 'Upload failed'); return; }

      // Save URL to pod record
      await fetch('/api/instructor/labs/upload-topology', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ templateKey, podKey, imageUrl: j1.url }),
      });
      await loadAll();
    } catch (e: any) {
      alert(e?.message ?? 'Upload failed');
    }
  }

  // ── Import state ──────────────────────────────────────────────────────────
  const [importJson, setImportJson] = useState<any>(null);
  const [importFileName, setImportFileName] = useState('');
  const [importTopologyFiles, setImportTopologyFiles] = useState<File[]>([]);
  const [importPreview, setImportPreview] = useState<any>(null);
  const [importCourse, setImportCourse] = useState('sec-ns1-f26');
  const [importError, setImportError] = useState('');
  const [importing, setImporting] = useState(false);
  const [importSuccess, setImportSuccess] = useState('');
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const topoInputRef = useRef<HTMLInputElement>(null);

  async function loadJsonFile(file: File) {
    setImportError(''); setImportPreview(null); setImportSuccess('');
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      setImportJson(json);
      setImportFileName(file.name);
      // Validate via API
      const r = await fetch('/api/instructor/labs/import-validate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify(json),
      });
      const d = await r.json();
      if (!r.ok || !d.valid) { setImportError(d.error ?? 'Validation failed'); setImportJson(null); return; }
      setImportPreview(d.preview);
    } catch (e: any) {
      setImportError('Could not parse JSON: ' + (e?.message ?? ''));
      setImportJson(null);
    }
  }

  async function commitImport() {
    if (!importJson || !importPreview) return;
    setImporting(true); setImportError(''); setImportSuccess('');
    try {
      // Upload topology images first, build URL map
      const topologyUrls: Record<string, string> = {};
      for (const file of importTopologyFiles) {
        const r1 = await fetch('/api/instructor/get-upload-url', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
          body: JSON.stringify({ fileName: file.name, mimeType: file.type, container: 'pod-topology' }),
        });
        if (r1.ok) {
          const { uploadUrl, downloadUrl } = await r1.json();
          await fetch(uploadUrl, { method: 'PUT', body: file, headers: { 'x-ms-blob-type': 'BlockBlob', 'Content-Type': file.type } });
          // Map by filename so API can match to pod topology.mediaFile
          topologyUrls[file.name] = downloadUrl;
          // Also try matching without directory prefix
          const parts = file.name.split('/');
          topologyUrls[parts[parts.length - 1]] = downloadUrl;
        }
      }

      const r = await fetch('/api/instructor/labs/import-commit', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ templateJson: importJson, courseId: importCourse, topologyUrls }),
      });
      const d = await r.json();
      if (!r.ok) { setImportError(d.error ?? 'Import failed'); return; }
      setImportSuccess(`✅ ${d.podsImported} pods imported for template "${d.templateKey}"`);
      setImportJson(null); setImportFileName(''); setImportPreview(null); setImportTopologyFiles([]);
      // Reload data
      setCourse(importCourse);
      await loadAll();
    } finally { setImporting(false); }
  }

  // ── Helpers ───────────────────────────────────────────────────────────────
  const studentPods = pods.filter(p => p.professorOnly !== 'true');
  const profPods = pods.filter(p => p.professorOnly === 'true');
  const roleBadge = (roleKey: string) => {
    const ROLE_COLORS: Record<string, string> = {
      'firewall-manager': 'bg-red-500/20 text-red-300 border-red-500/40',
      'windows-server-manager': 'bg-blue-500/20 text-blue-300 border-blue-500/40',
      'dmz-server-manager': 'bg-purple-500/20 text-purple-300 border-purple-500/40',
      'user-connectivity-tester-1': 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
      'user-connectivity-tester-2': 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
    };
    return ROLE_COLORS[roleKey] ?? 'bg-slate-500/20 text-slate-300 border-slate-500/40';
  };

  return (
    <div className="space-y-5">
      {/* Course selector */}
      <div className="flex gap-1 bg-slate-800 border border-slate-700 rounded-xl p-1 overflow-x-auto">
        {COURSES.map(c => (
          <button key={c.id} onClick={() => setCourse(c.id)}
            className={`shrink-0 whitespace-nowrap text-sm font-medium px-3 py-2 rounded-lg transition-colors ${course === c.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-700'}`}>
            {c.label.split('—')[0].trim()}
          </button>
        ))}
      </div>

      {/* Sub-view tabs */}
      <div className="flex gap-1 p-1 bg-slate-800 border border-slate-700 rounded-xl w-fit">
        {(['pods', 'assignments', 'import', 'audit'] as SubView[]).map(sv => {
          const labels: Record<SubView, string> = { pods: 'Pods', assignments: 'Assignments', import: 'Import', audit: 'Audit' };
          const Icons: Record<SubView, typeof Server> = { pods: Server, assignments: Users, import: Upload, audit: FileText };
          const Icon = Icons[sv];
          return (
            <button key={sv} onClick={() => setSubView(sv)}
              className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg transition-colors ${subView === sv ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-700'}`}>
              <Icon className="w-4 h-4" />{labels[sv]}
            </button>
          );
        })}
      </div>

      {loading && (
        <div className="flex items-center justify-center py-12 text-slate-500">
          <RefreshCw className="w-5 h-5 animate-spin mr-2" />Loading…
        </div>
      )}

      {/* ── Pods View ─────────────────────────────────────────────────────── */}
      {!loading && subView === 'pods' && (
        <div className="space-y-4">
          {!template && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-4 text-sm text-amber-300">
              No lab template is associated with this course yet. Use the <button onClick={() => setSubView('import')} className="underline font-medium">Import</button> tab to load one.
            </div>
          )}
          {template && (
            <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-slate-800/50 border border-slate-700/50">
              <div>
                <p className="text-sm font-semibold text-slate-200">{template.name}</p>
                <p className="text-xs text-slate-500 mt-0.5">Template key: {template.templateKey} · Imported {new Date(template.importedAt).toLocaleDateString()}</p>
              </div>
              <span className="text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2 py-1 rounded-full">Active</span>
            </div>
          )}

          {pods.length === 0 && template && (
            <div className="rounded-xl bg-slate-800 border border-slate-700 p-12 text-center">
              <Server className="w-10 h-10 text-slate-600 mx-auto mb-3" />
              <p className="text-slate-400 text-sm">No pods found for this course.</p>
            </div>
          )}

          {studentPods.length > 0 && (
            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Student Pods ({studentPods.length})</h4>
              {studentPods.map(p => {
                const assignedCount = students.filter(s => s.assignment?.podKey === p.podKey).length;
                const totalSlots = p.roleSlotKeys?.length ?? 0;
                return (
                  <div key={p.podKey} className="bg-slate-800 border border-slate-700 rounded-2xl px-5 py-4">
                    {(() => {
                      const fw = p.devices?.find((d: any) => d.type === 'firewall');
                      const mgmt = fw?.interfaces?.find((i: any) => i.id === 'Management0/0' && i.address);
                      const mgmtIp: string = mgmt?.address ?? '';
                      const fdmUrl = mgmtIp ? `https://${mgmtIp}` : '';
                      return (
                        <>
                          <div className="flex items-start justify-between gap-3 flex-wrap">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="text-slate-100 font-semibold">{p.name}</p>
                                <span className={`text-xs px-2 py-0.5 rounded-full border ${p.status === 'active' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : p.status === 'maintenance' ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' : 'bg-slate-500/20 text-slate-400 border-slate-500/40'}`}>{p.status}</span>
                                {p.topologyStatus === 'ready' ? <span className="text-xs text-indigo-400">📷 Topology</span> : <span className="text-xs text-slate-500">No topology</span>}
                              </div>
                              <div className="text-xs text-slate-500 mt-1">{p.domain} · {assignedCount}/{totalSlots} students assigned</div>
                              {/* Student-reported cloud instance (e.g. CYBR 4310 EC2) */}
                              {(p as any).cloudInstance && ((p as any).cloudInstance.publicIp || (p as any).cloudInstance.privateIp) && (
                                <div className="mt-1 text-xs text-slate-400">☁️ EC2: public <code className="text-slate-300 font-mono">{(p as any).cloudInstance.publicIp || '—'}</code> · private <code className="text-slate-300 font-mono">{(p as any).cloudInstance.privateIp || '—'}</code></div>
                              )}
                              {/* FTDv quick-reference — professor view */}
                              {mgmtIp && (
                                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-400">
                                  <span>🔧 FTDv Mgmt: <code className="text-slate-300 font-mono">{mgmtIp}</code></span>
                                  <a href={fdmUrl} target="_blank" rel="noopener noreferrer"
                                    className="text-blue-400 hover:text-blue-300 underline"
                                    aria-label={`Open FDM for ${p.name} in a new tab`}
                                  >FDM ↗</a>
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">
                              {/* Status toggle */}
                              {p.status === 'active'
                                ? <button onClick={() => setPodStatus(template?.templateKey ?? '', p.podKey, 'inactive')} className="px-3 py-1.5 text-xs rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 transition-colors">Deactivate</button>
                                : <button onClick={() => setPodStatus(template?.templateKey ?? '', p.podKey, 'active')} className="px-3 py-1.5 text-xs rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 transition-colors">Activate</button>
                              }
                              {/* Topology upload */}
                              <label className="px-3 py-1.5 text-xs rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 transition-colors cursor-pointer flex items-center gap-1">
                                <Upload className="w-3 h-3" />{p.topologyStatus === 'ready' ? 'Replace' : 'Upload'} Topology
                                <input type="file" accept="image/png,image/jpeg" className="hidden" onChange={async e => {
                                  const file = e.target.files?.[0];
                                  if (file && template) { await uploadTopology(template.templateKey, p.podKey, file); e.target.value = ''; }
                                }} />
                              </label>
                            </div>
                          </div>
                          {/* Topology preview */}
                          {p.topologyImageUrl && (
                            <img src={p.topologyImageUrl} alt="Topology" className="mt-3 max-h-32 rounded-xl border border-slate-600 object-contain" />
                          )}
                        </>
                      );
                    })()}
                  </div>
                );
              })}
            </div>
          )}

          {profPods.length > 0 && (
            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Professor-Only Pods</h4>
              {profPods.map(p => {
                const fw = p.devices?.find((d: any) => d.type === 'firewall');
                const mgmt = fw?.interfaces?.find((i: any) => i.id === 'Management0/0' && i.address);
                const mgmtIp: string = mgmt?.address ?? '';
                const fdmUrl = mgmtIp ? `https://${mgmtIp}` : '';
                const isPod08 = p.name?.toUpperCase().includes('POD08');
                return (
                  <div key={p.podKey} className="bg-slate-800/50 border border-slate-700/40 border-dashed rounded-2xl px-5 py-4">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Shield className="w-4 h-4 text-amber-400" />
                      <p className="text-slate-300 font-medium">{p.name}</p>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/30">Prof-only</span>
                      {isPod08 && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-400 border border-orange-500/30">Professor Test Pod</span>
                      )}
                      <span className={`text-xs px-2 py-0.5 rounded-full border ${p.status === 'active' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-slate-500/20 text-slate-400 border-slate-500/40'}`}>{p.status}</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">{p.domain} · Students cannot see this pod</p>
                    {mgmtIp && (
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-400">
                        <span>🔧 FTDv Mgmt: <code className="text-slate-300 font-mono">{mgmtIp}</code></span>
                        <a href={fdmUrl} target="_blank" rel="noopener noreferrer"
                          className="text-blue-400 hover:text-blue-300 underline"
                          aria-label={`Open FDM for ${p.name} in a new tab`}
                        >FDM ↗</a>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── Assignments View ───────────────────────────────────────────────── */}
      {!loading && subView === 'assignments' && (
        <div className="space-y-4">
          {!template && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-4 text-sm text-amber-300">
              No template for this course. <button onClick={() => setSubView('import')} className="underline">Import one first.</button>
            </div>
          )}
          {students.length === 0 && !loading && (
            <div className="rounded-xl bg-slate-800 border border-slate-700 p-12 text-center">
              <Users className="w-10 h-10 text-slate-600 mx-auto mb-3" />
              <p className="text-slate-400 text-sm">No students enrolled in this course.</p>
            </div>
          )}
          {students.map(s => {
            const a = s.assignment;
            const isEditing = editEmail === s.email;
            const isSaving = saving === s.email;
            const assignablePods = studentPods;
            const editPod = pods.find(p => p.podKey === assignForm.podKey);
            const editPodDevices: any[] = editPod ? (() => {
              try { return JSON.parse((editPod as any).devicesJson ?? JSON.stringify(editPod.devices ?? '[]')); } catch { return editPod.devices ?? []; }
            })() : [];
            const assignableDevices = editPodDevices.filter((d: any) => d.assignable === true);
            // Roles already taken in this pod (excluding current student)
            const takenRoles = students
              .filter(st => st.email !== s.email && st.assignment?.podKey === assignForm.podKey && st.assignment?.roleKey)
              .map(st => st.assignment!.roleKey);
            const takenDevices = students
              .filter(st => st.email !== s.email && st.assignment?.podKey === assignForm.podKey && st.assignment?.deviceKey)
              .map(st => st.assignment!.deviceKey);
            const availableRoles = (template?.roles ?? []).filter(r =>
              editPod?.roleSlotKeys?.includes(r.key) && !takenRoles.includes(r.key)
            );

            return (
              <div key={s.email} className={`rounded-2xl border px-5 py-4 ${isEditing ? 'bg-slate-800 border-indigo-500/50' : 'bg-slate-800/50 border-slate-700/50'}`}>
                {/* Student header */}
                <div className="flex items-start justify-between gap-3 flex-wrap mb-3">
                  <div>
                    <p className="font-medium text-slate-200">{s.lastName}, {s.firstName}</p>
                    <p className="text-xs text-slate-500">{s.email}</p>
                  </div>
                  {!isEditing && (
                    <div className="flex gap-2">
                      <button onClick={() => startAssign(s)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 transition-colors">
                        <Pencil className="w-3 h-3" />{a ? 'Edit' : 'Assign'}
                      </button>
                      {a && (
                        <button onClick={() => unassign(s.email)} disabled={isSaving} className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-red-900/30 hover:bg-red-900/50 text-red-400 border border-red-700/40 transition-colors">
                          <X className="w-3 h-3" />Remove
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Current assignment summary */}
                {!isEditing && a && (
                  <div className="flex flex-wrap gap-2">
                    <span className="flex items-center gap-1.5 text-xs bg-slate-700/50 border border-slate-600/50 rounded-lg px-2 py-1">
                      <Server className="w-3 h-3 text-slate-400" />{a.podName}
                    </span>
                    <span className={`flex items-center gap-1.5 text-xs border rounded-lg px-2 py-1 ${roleBadge(a.roleKey)}`}>
                      <Shield className="w-3 h-3" />{a.roleName}
                    </span>
                    <span className="flex items-center gap-1.5 text-xs bg-slate-700/50 border border-slate-600/50 rounded-lg px-2 py-1">
                      <Monitor className="w-3 h-3 text-slate-400" />{a.vmName}
                    </span>
                    <span className={`text-xs px-2 py-1 rounded-lg border ${a.status === 'active' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-slate-500/10 text-slate-400 border-slate-600'}`}>{a.status}</span>
                  </div>
                )}
                {!isEditing && !a && (
                  <p className="text-xs text-slate-500 italic">Not assigned to a pod</p>
                )}

                {/* Edit form */}
                {isEditing && (
                  <div className="space-y-4 mt-2">
                    {assignError && <p className="text-xs text-red-400 bg-red-900/20 border border-red-500/30 rounded-lg px-3 py-2">{assignError}</p>}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {/* Pod selector */}
                      <div className="space-y-1">
                        <label className="text-xs text-slate-400 font-medium">Pod</label>
                        <select value={assignForm.podKey} onChange={e => setAssignForm(f => ({ ...f, podKey: e.target.value, roleKey: '', deviceKey: '' }))}
                          className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-xs focus:outline-none focus:border-indigo-500">
                          <option value="">— select pod —</option>
                          {assignablePods.map(p => {
                            // Occupancy by OTHER students (current student's own pod stays selectable)
                            const others = students.filter(st => st.email !== s.email && st.assignment?.podKey === p.podKey);
                            let devs: any[] = [];
                            try { devs = JSON.parse((p as any).devicesJson ?? JSON.stringify(p.devices ?? [])); } catch { devs = (p.devices as any[]) ?? []; }
                            const podDevices = devs.filter((d: any) => d.assignable === true);
                            const slotKeys: string[] = p.roleSlotKeys ?? [];
                            const takenR = new Set(others.map(o => o.assignment!.roleKey));
                            const takenD = new Set(others.map(o => o.assignment!.deviceKey));
                            const rolesFull = slotKeys.length > 0 && slotKeys.every(k => takenR.has(k));
                            const devsFull  = podDevices.length > 0 && podDevices.every((d: any) => takenD.has(d.key));
                            const full = others.length > 0 && (rolesFull || devsFull);
                            const who = others.length === 1 ? ` (${others[0].firstName} ${others[0].lastName})` : '';
                            return (
                              <option key={p.podKey} value={p.podKey} disabled={full}>
                                {p.name}{full ? ` — taken${who}` : ''}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                      {/* Role selector */}
                      <div className="space-y-1">
                        <label className="text-xs text-slate-400 font-medium">Role</label>
                        <select value={assignForm.roleKey} onChange={e => setAssignForm(f => ({ ...f, roleKey: e.target.value }))}
                          disabled={!assignForm.podKey}
                          className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-xs focus:outline-none focus:border-indigo-500 disabled:opacity-50">
                          <option value="">— select role —</option>
                          {availableRoles.map(r => <option key={r.key} value={r.key}>{r.name}</option>)}
                        </select>
                      </div>
                      {/* VM selector */}
                      <div className="space-y-1">
                        <label className="text-xs text-slate-400 font-medium">VM</label>
                        <select value={assignForm.deviceKey} onChange={e => setAssignForm(f => ({ ...f, deviceKey: e.target.value }))}
                          disabled={!assignForm.podKey}
                          className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-xs focus:outline-none focus:border-indigo-500 disabled:opacity-50">
                          <option value="">— select VM —</option>
                          {assignableDevices.map((d: any) => (
                            <option key={d.key} value={d.key} disabled={takenDevices.includes(d.key)}>
                              {d.displayName ?? d.name}{takenDevices.includes(d.key) ? ' (taken)' : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="flex gap-2 justify-end">
                      <button onClick={() => { setEditEmail(null); setAssignError(''); }} className="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs transition-colors">Cancel</button>
                      <button onClick={() => saveAssign(s.email)} disabled={isSaving}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-medium transition-colors">
                        <Check className="w-3.5 h-3.5" />{isSaving ? 'Saving…' : 'Save Assignment'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── Import View ────────────────────────────────────────────────────── */}
      {!loading && subView === 'import' && (
        <div className="space-y-5">
          <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-5 space-y-5">
            <h3 className="text-sm font-semibold text-slate-200">Import Lab Template</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Upload your lab template JSON file (e.g. <code className="text-slate-300">itsy2310-lab-template.json</code>) and the matching topology PNG files. The system validates before writing anything.
            </p>

            {importSuccess && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">{importSuccess}</div>
            )}
            {importError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm">{importError}</div>
            )}

            {/* Step 1: Upload JSON */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-400">Step 1 — Lab Template JSON *</label>
              <div className="flex items-center gap-3">
                <button onClick={() => jsonInputRef.current?.click()}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 text-sm transition-colors">
                  <FileText className="w-4 h-4" />{importFileName || 'Select JSON file'}
                </button>
                {importFileName && <span className="text-xs text-emerald-400 flex items-center gap-1"><Check className="w-3 h-3" />{importFileName}</span>}
                <input ref={jsonInputRef} type="file" accept=".json,application/json" className="hidden"
                  onChange={e => { const f = e.target.files?.[0]; if (f) loadJsonFile(f); e.target.value = ''; }} />
              </div>
            </div>

            {/* Step 2: Upload topology images */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-400">Step 2 — Topology Images (PNG, one per student pod)</label>
              <div className="flex items-center gap-3">
                <button onClick={() => topoInputRef.current?.click()}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 text-sm transition-colors">
                  <Upload className="w-4 h-4" />Select PNGs ({importTopologyFiles.length} selected)
                </button>
                <input ref={topoInputRef} type="file" accept="image/png" multiple className="hidden"
                  onChange={e => { setImportTopologyFiles(Array.from(e.target.files ?? [])); }} />
              </div>
              {importTopologyFiles.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {importTopologyFiles.map(f => (
                    <span key={f.name} className="text-xs bg-slate-700 text-slate-300 border border-slate-600 rounded-lg px-2 py-1">{f.name}</span>
                  ))}
                </div>
              )}
            </div>

            {/* Validation preview */}
            {importPreview && (
              <div className="bg-slate-900/50 border border-slate-700 rounded-xl p-4 space-y-2">
                <p className="text-xs font-semibold text-slate-300">Validation Preview ✅</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Template', value: importPreview.templateName ?? importPreview.templateKey },
                    { label: 'Total Pods', value: importPreview.podCount },
                    { label: 'Student Pods', value: importPreview.studentPodCount },
                    { label: 'Roles', value: importPreview.roleCount },
                  ].map(({ label, value }) => (
                    <div key={label} className="bg-slate-800 rounded-lg px-3 py-2">
                      <p className="text-xs text-slate-500">{label}</p>
                      <p className="text-sm font-semibold text-slate-200">{String(value)}</p>
                    </div>
                  ))}
                </div>
                {importPreview.warnings?.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {importPreview.warnings.map((w: string, i: number) => (
                      <p key={i} className="text-xs text-amber-400 flex items-center gap-1"><AlertCircle className="w-3 h-3" />{w}</p>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Step 3: Course association */}
            {importPreview && (
              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-400">Step 3 — Associate with Course</label>
                <select value={importCourse} onChange={e => setImportCourse(e.target.value)}
                  className="w-full sm:w-auto bg-slate-700 border border-slate-600 rounded-lg px-4 py-2 text-slate-100 text-sm focus:outline-none focus:border-indigo-500">
                  {COURSES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </div>
            )}

            {/* Step 4: Commit */}
            {importPreview && (
              <div className="flex gap-3">
                <button onClick={() => { setImportJson(null); setImportFileName(''); setImportPreview(null); setImportTopologyFiles([]); setImportError(''); }}
                  className="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 text-sm transition-colors">Reset</button>
                <button onClick={commitImport} disabled={importing}
                  className="flex items-center gap-2 px-6 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium transition-colors">
                  {importing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  {importing ? 'Importing…' : 'Confirm Import'}
                </button>
              </div>
            )}
          </div>

          {/* Help card */}
          <div className="bg-slate-800/30 border border-slate-700/30 rounded-xl p-4 text-xs text-slate-500 leading-relaxed space-y-1">
            <p className="font-medium text-slate-400">How importing works</p>
            <p>• Upload the template JSON — it validates immediately (no writes).</p>
            <p>• Upload topology PNGs separately — filenames are matched to pod entries in the JSON.</p>
            <p>• Select which course to link the template to, then confirm.</p>
            <p>• Re-importing the same template key performs an update (safe to repeat).</p>
            <p>• No student assignments are created — you assign students manually in the Assignments tab.</p>
          </div>

          {/* ── Patch Import ──────────────────────────────────────────────── */}
          <PatchImportCard activeTemplateKey={template?.templateKey ?? ''} />
        </div>
      )}

      {/* ── Audit View ─────────────────────────────────────────────────────── */}
      {!loading && subView === 'audit' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">Showing last 50 events for this course</p>
            <button onClick={loadAudit} className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors">
              <RefreshCw className="w-3.5 h-3.5" />Refresh
            </button>
          </div>
          {audit.length === 0 && (
            <div className="rounded-xl bg-slate-800 border border-slate-700 p-12 text-center">
              <FileText className="w-10 h-10 text-slate-600 mx-auto mb-3" />
              <p className="text-slate-400 text-sm">No audit events yet for this course.</p>
            </div>
          )}
          <div className="space-y-2">
            {audit.map((ev, i) => {
              const ACTION_COLORS: Record<string, string> = {
                assign: 'text-emerald-400', unassign: 'text-red-400',
                'change-role': 'text-blue-400', 'change-vm': 'text-cyan-400',
                move: 'text-purple-400', 'set-pod-status': 'text-amber-400',
              };
              const color = ACTION_COLORS[ev.action] ?? 'text-slate-400';
              const dateStr = ev.Timestamp ? new Date(ev.Timestamp).toLocaleString() : '—';
              return (
                <div key={i} className="flex gap-3 px-4 py-3 bg-slate-800/50 border border-slate-700/50 rounded-xl text-xs">
                  <span className={`font-semibold min-w-[100px] ${color}`}>{ev.action}</span>
                  <span className="text-slate-300 flex-1">{ev.studentEmail}</span>
                  {ev.toPodKey && <span className="text-slate-500">→ {ev.toPodKey}</span>}
                  {ev.toRoleKey && <span className="text-slate-500">role: {ev.toRoleKey}</span>}
                  {ev.toDeviceKey && <span className="text-slate-500">vm: {ev.toDeviceKey}</span>}
                  <span className="text-slate-500 shrink-0">{dateStr}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}




function OverviewTab() {
  const [stats, setStats] = useState({ enrolled: 0, activeCodes: 0 });

  useEffect(() => {
    Promise.all([
      fetch('/api/instructor/students').then(r => r.ok ? r.json() : []),
      fetch('/api/instructor/codes').then(r => r.ok ? r.json() : []),
    ]).then(([students, codes]: [Student[], Code[]]) => {
      const activeCodes = codes.filter(c => !c.used && new Date(c.expiresAt) > new Date()).length;
      setStats({ enrolled: students.filter(s => s.status !== 'dropped').length, activeCodes });
    }).catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <StatCard label="Enrolled" value={stats.enrolled} sub="students total" color="text-blue-400" />
        <StatCard label="Active Codes" value={stats.activeCodes} sub="not yet redeemed" color="text-amber-400" />
        <StatCard label="Courses" value={ALL_COURSE_IDS.length} sub={COURSES.map(c => c.label.split('—')[0].trim()).join(' · ')} color="text-cyan-400" />
      </div>
      <div className="rounded-xl bg-slate-800 border border-slate-700 p-6 text-center text-slate-500 text-sm">
        Use the tabs above to manage enrollment codes, view students, post announcements, and award extra points.
      </div>
    </div>
  );
}

// ── AssignmentsTab ────────────────────────────────────────────────────────────
interface Assignment {
  id: string; courseId: string; categoryId: string; categoryName: string;
  title: string; description: string; dueDate: string; maxPoints: number;
  allowTextSubmission: boolean; allowFileSubmission: boolean;
  published: boolean; quizId: string | null; labUrl: string | null; createdAt: string;
  instructionsFileUrl: string | null; instructionsFileName: string | null;
}
interface QuizOption { quizId: string; title: string; description: string; published: boolean; }
interface StudentSubmission {
  email: string; firstName: string; lastName: string;
  submitted: boolean; isLate: boolean;
  textContent: string | null; fileUrl: string | null; fileName: string | null;
  submittedAt: string | null; points: number | null; maxPoints: number;
  feedback: string; status: string;
  submittedViaCanvas?: boolean;
}
interface AssignRubricCat { id: string; name: string; weight: number; }

const ASSIGN_COLORS = ['bg-sky-500','bg-violet-500','bg-emerald-500','bg-amber-500','bg-rose-500','bg-cyan-500'];

function AssignmentsTab({ onGoToTab }: { onGoToTab?: (tab: Tab) => void }) {
  const [course, setCourse]               = useState<'all' | string>('all');
  const [rubric, setRubric]               = useState<AssignRubricCat[]>([]);
  const [assignments, setAssignments]     = useState<Assignment[]>([]);
  const [quizOptions, setQuizOptions]     = useState<QuizOption[]>([]);
  const [loading, setLoading]             = useState(true);
  const [showForm, setShowForm]           = useState(false);
  const [editAssignment, setEditAssignment] = useState<Assignment | null>(null);
  const [gradingAssignment, setGradingAssignment] = useState<Assignment | null>(null);
  const [submissions, setSubmissions]     = useState<StudentSubmission[]>([]);
  const [loadingSubs, setLoadingSubs]     = useState(false);
  const [localGrades, setLocalGrades]     = useState<Record<string, { points: string; feedback: string }>>({});
  const [savingGrade, setSavingGrade]     = useState<string | null>(null);
  const [savedMsg, setSavedMsg]           = useState('');
  const [markingCanvasFor, setMarkingCanvasFor] = useState<string | null>(null);

  // Form state
  const [form, setForm] = useState({
    categoryId: '', title: '', description: '', dueDate: '',
    maxPoints: 100, allowTextSubmission: true, allowFileSubmission: true,
    published: false, quizId: '' as string, labUrl: '' as string,
    instructionsFileUrl: '' as string, instructionsFileName: '' as string,
  });
  const [uploadingInstructions, setUploadingInstructions] = useState(false);

  async function uploadInstructionsFile(file: File) {
    setUploadingInstructions(true);
    try {
      const r1 = await fetch('/api/instructor/get-upload-url', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ container: 'assignment-files', fileName: file.name, mimeType: file.type }),
      });
      const j1 = await r1.json();
      if (!r1.ok || !j1.uploadUrl) throw new Error(j1.error ?? 'Could not get upload URL');
      await fetch(j1.uploadUrl, { method: 'PUT', headers: { 'x-ms-blob-type': 'BlockBlob', 'Content-Type': file.type }, body: file });
      setForm(f => ({ ...f, instructionsFileUrl: j1.readUrl, instructionsFileName: file.name }));
    } catch (e: any) {
      alert('File upload failed: ' + (e?.message ?? ''));
    } finally {
      setUploadingInstructions(false);
    }
  }

  async function loadAll(courseId: string) {
    setLoading(true);
    try {
      if (courseId === 'all') {
        const allResults: any[][] = await Promise.all(ALL_COURSE_IDS.map(cid => Promise.all([
          fetch(`/api/instructor/rubric?courseId=${cid}`).then(r => r.ok ? r.json() : { categories: [] }),
          fetch(`/api/instructor/assignments?courseId=${cid}`).then(r => r.ok ? r.json() : { assignments: [] }),
          fetch(`/api/instructor/quizzes?courseId=${cid}`).then(r => r.ok ? r.json() : { quizzes: [] }),
        ])));
        const rubrics = allResults.flatMap(res => res[0].categories ?? []);
        const uniqueRubrics = Array.from(new Map(rubrics.map((r: any) => [r.id, r])).values());
        setRubric(uniqueRubrics);
        setAssignments(allResults.flatMap(res => res[1].assignments ?? []));
        const quizzes = allResults.flatMap(res => res[2].quizzes ?? []);
        const uniqueQuizzes = Array.from(new Map(quizzes.map((q: any) => [q.quizId, q])).values());
        setQuizOptions(uniqueQuizzes);
      } else {
        const [rRes, aRes, qRes] = await Promise.all([
          fetch(`/api/instructor/rubric?courseId=${courseId}`),
          fetch(`/api/instructor/assignments?courseId=${courseId}`),
          fetch(`/api/instructor/quizzes?courseId=${courseId}`),
        ]);
        if (rRes.ok) { const d = await rRes.json(); setRubric(d.categories ?? []); }
        if (aRes.ok) { const d = await aRes.json(); setAssignments(d.assignments ?? []); }
        if (qRes.ok) { const d = await qRes.json(); setQuizOptions(d.quizzes ?? []); }
      }
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }

  useEffect(() => { loadAll(course); }, [course]);

  function isQuizCategory(cat: AssignRubricCat | undefined) {
    return cat?.name?.toLowerCase().includes('quiz') ?? false;
  }
  function isLabCategory(cat: AssignRubricCat | undefined) {
    return cat?.name?.toLowerCase().includes('lab') ?? false;
  }

  function openNew() {
    setEditAssignment(null);
    setForm({ categoryId: rubric[0]?.id ?? '', title: '', description: '', dueDate: '',
      maxPoints: 100, allowTextSubmission: true, allowFileSubmission: true,
      published: false, quizId: '', labUrl: '',
      instructionsFileUrl: '', instructionsFileName: '' });
    setShowForm(true);
  }

  function openEdit(a: Assignment) {
    setEditAssignment(a);
    setForm({ categoryId: a.categoryId, title: a.title, description: a.description,
      dueDate: a.dueDate ? a.dueDate.substring(0,16) : '',
      maxPoints: a.maxPoints, allowTextSubmission: a.allowTextSubmission,
      allowFileSubmission: a.allowFileSubmission, published: a.published,
      quizId: a.quizId ?? '', labUrl: a.labUrl ?? '',
      instructionsFileUrl: a.instructionsFileUrl ?? '', instructionsFileName: a.instructionsFileName ?? '' });
    setShowForm(true);
  }

  async function saveAssignment() {
    if (!form.categoryId) return;
    const cat = rubric.find(r => r.id === form.categoryId);
    const quizMode = isQuizCategory(cat);
    const labMode  = isLabCategory(cat);
    if (quizMode && !form.quizId) return;
    if (!quizMode && !labMode && !form.title) return;
    if (labMode && !form.labUrl) return;
    const res = await fetch('/api/instructor/save-assignment', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId: course, id: editAssignment?.id,
        categoryId: form.categoryId, categoryName: cat?.name ?? '',
        title: form.title || (labMode ? 'Lab' : 'Assignment'),
        description: form.description,
        dueDate: form.dueDate ? new Date(form.dueDate).toISOString() : '',
        maxPoints: form.maxPoints,
        allowTextSubmission: quizMode ? false : form.allowTextSubmission,
        allowFileSubmission: quizMode ? false : form.allowFileSubmission,
        published: form.published,
        quizId: quizMode ? form.quizId : null,
        labUrl: labMode ? form.labUrl : null,
        instructionsFileUrl: form.instructionsFileUrl || null,
        instructionsFileName: form.instructionsFileName || null,
      }),
    });
    if (res.ok) { setShowForm(false); loadAll(course); }
  }

  async function deleteAssignment(a: Assignment) {
    if (!confirm(`Delete "${a.title}"? This cannot be undone.`)) return;
    await fetch('/api/instructor/delete-assignment', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ courseId: course, assignmentId: a.id }),
    });
    loadAll(course);
  }

  async function openGrading(a: Assignment) {
    setGradingAssignment(a);
    setLoadingSubs(true);
    setSubmissions([]);
    setLocalGrades({});
    try {
      const res = await fetch(`/api/instructor/assignment-submissions?assignmentId=${a.id}&courseId=${course}`);
      if (res.ok) {
        const d = await res.json();
        const subs: StudentSubmission[] = d.submissions ?? [];
        setSubmissions(subs);
        const init: Record<string, { points: string; feedback: string }> = {};
        subs.forEach(s => { init[s.email] = { points: s.points != null ? String(s.points) : '', feedback: s.feedback ?? '' }; });
        setLocalGrades(init);
      }
    } finally { setLoadingSubs(false); }
  }

  async function saveGrade(email: string) {
    if (!gradingAssignment) return;
    setSavingGrade(email);
    try {
      await fetch('/api/instructor/grade-submission', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assignmentId: gradingAssignment.id, email,
          points: Number(localGrades[email]?.points ?? 0),
          maxPoints: gradingAssignment.maxPoints,
          feedback: localGrades[email]?.feedback ?? '',
        }),
      });
      setSubmissions(prev => prev.map(s => s.email === email ? { ...s, points: Number(localGrades[email]?.points ?? 0), status: 'graded' } : s));
      setSavedMsg(`Saved ${email}`);
      setTimeout(() => setSavedMsg(''), 2000);
    } finally { setSavingGrade(null); }
  }

  async function handleStatusChange(email: string, newVal: string) {
    if (!gradingAssignment || newVal === 'graded' || newVal === 'submitted' || newVal === 'late') return;
    const isCanvas = newVal === 'canvas';

    // Optimistic update — change UI immediately
    const snapshot = submissions;
    setSubmissions(prev => prev.map(s => s.email === email ? {
      ...s,
      submittedViaCanvas: isCanvas,
      submitted: isCanvas || s.submitted,
      status: isCanvas ? 'canvas' : (s.submitted ? 'submitted' : 'not_submitted'),
    } : s));

    setMarkingCanvasFor(email);
    try {
      const r = await fetch('/api/instructor/mark-canvas-submission', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignmentId: gradingAssignment.id, email, submittedViaCanvas: isCanvas }),
      });
      if (!r.ok) {
        // Revert on API error and show reason
        setSubmissions(snapshot);
        const errBody = await r.json().catch(() => ({}));
        alert(`Failed to update status (${r.status}): ${errBody.error ?? 'Unknown error'}`);
      }
    } catch (e: any) {
      // Revert on network error
      setSubmissions(snapshot);
      alert('Network error updating status: ' + (e?.message ?? String(e)));
    } finally { setMarkingCanvasFor(null); }
  }

  async function wipeGrades() {
    if (!confirm(`Delete ALL manual grade entries for ${COURSES.find(c=>c.id===course)?.label}? This cannot be undone.`)) return;
    const res = await fetch('/api/instructor/wipe-grades', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ courseId: course }),
    });
    if (res.ok) { const d = await res.json(); alert(`Deleted ${d.deleted} manual grade entries.`); }
  }

  // Group assignments by category
  const grouped = rubric.map((cat, i) => ({
    cat, color: ASSIGN_COLORS[i % ASSIGN_COLORS.length],
    items: assignments.filter(a => a.categoryId === cat.id),
  }));

  function formatDate(iso: string) {
    if (!iso) return '—';
    return new Date(iso).toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric', hour:'2-digit', minute:'2-digit' });
  }

  function subStatusBadge(s: StudentSubmission) {
    if (s.status === 'graded') return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40';
    if (s.submittedViaCanvas) return 'bg-indigo-500/20 text-indigo-400 border-indigo-500/40';
    if (s.isLate) return 'bg-amber-500/20 text-amber-400 border-amber-500/40';
    if (s.submitted) return 'bg-blue-500/20 text-blue-400 border-blue-500/40';
    return 'bg-slate-600/20 text-slate-500 border-slate-600/40';
  }

  return (
    <div className="space-y-6">
      {/* Course tabs */}
      <div className="flex gap-1 bg-slate-800 border border-slate-700 rounded-xl p-1 overflow-x-auto no-scrollbar">
        <button onClick={() => { setCourse('all'); setShowForm(false); setGradingAssignment(null); }}
          className={cn('shrink-0 whitespace-nowrap text-sm font-medium px-3 py-2 rounded-lg transition-colors',
            course === 'all' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-700')}>
          All Courses
        </button>
        {COURSES.map(c => (
          <button key={c.id} onClick={() => { setCourse(c.id); setShowForm(false); setGradingAssignment(null); }}
            className={cn('shrink-0 whitespace-nowrap text-sm font-medium px-3 py-2 rounded-lg transition-colors',
              course === c.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-700')}>
            {c.label.split('—')[0].trim()}
          </button>
        ))}
      </div>

      {/* Action bar */}
      <div className="flex items-center gap-3 flex-wrap">
        <button onClick={openNew} disabled={course === 'all'}
          title={course === 'all' ? 'Select a specific course to create an assignment' : ''}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition-colors">
          <Plus className="w-4 h-4" /> New Assignment
        </button>
        <button onClick={wipeGrades} className="flex items-center gap-2 px-3 py-2 bg-red-900/30 hover:bg-red-900/50 text-red-400 border border-red-800/40 rounded-lg text-xs font-medium transition-colors">
          <Trash2 className="w-3.5 h-3.5" /> Clear Manual Grades
        </button>
        {savedMsg && <span className="text-emerald-400 text-xs flex items-center gap-1"><Check className="w-3.5 h-3.5" />{savedMsg}</span>}
      </div>

      {/* Assignment creation/edit form */}
      {showForm && (() => {
        const selectedCat = rubric.find(r => r.id === form.categoryId);
        const quizMode = isQuizCategory(selectedCat);
        const labMode  = isLabCategory(selectedCat);
        return (
        <div className="bg-slate-800 border border-slate-700 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-100">{editAssignment ? 'Edit Assignment' : 'New Assignment'}</h3>
            <button onClick={() => setShowForm(false)} className="p-1 rounded-lg hover:bg-slate-700 text-slate-400"><X className="w-4 h-4" /></button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Category selector — always visible */}
            <div className="space-y-1 md:col-span-2">
              <label className="text-xs text-slate-400 font-medium">Category *</label>
              <select value={form.categoryId} onChange={e => setForm(f=>({...f,categoryId:e.target.value,title:'',quizId:''}))}
                className="w-full bg-slate-900 border border-slate-600 text-slate-200 rounded-lg px-3 py-2 text-sm">
                {rubric.map(r => <option key={r.id} value={r.id}>{r.name} ({r.weight}%)</option>)}
              </select>
            </div>

            {quizMode ? (
              /* ── Quiz mode ── */
              quizOptions.length === 0 ? (
                <div className="md:col-span-2 bg-violet-900/20 border border-violet-800/30 rounded-xl p-5 text-center space-y-3">
                  <p className="text-violet-300 font-semibold text-sm">No quizzes found for this course</p>
                  <p className="text-slate-400 text-xs">Create a quiz first, then come back to link it as an assignment.</p>
                  <button
                    onClick={() => { setShowForm(false); onGoToTab?.('quizzes'); }}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-500 text-white rounded-lg text-sm font-medium transition-colors">
                    Go to Quizzes tab →
                  </button>
                </div>
              ) : (
                <>
                  <div className="space-y-1 md:col-span-2">
                    <label className="text-xs text-slate-400 font-medium">Select Quiz *</label>
                    <select value={form.quizId} onChange={e => {
                      const qz = quizOptions.find(q => q.quizId === e.target.value);
                      setForm(f => ({...f, quizId: e.target.value, title: qz?.title ?? '', description: qz?.description ?? '', maxPoints: 100}));
                    }} className="w-full bg-slate-900 border border-slate-600 text-slate-200 rounded-lg px-3 py-2 text-sm">
                      <option value="">— Select a quiz —</option>
                      {quizOptions.map(q => <option key={q.quizId} value={q.quizId}>{q.title}{!q.published ? ' (draft)' : ''}</option>)}
                    </select>
                    <p className="text-xs text-slate-600 mt-1">The quiz title and description will be auto-filled. Students will see a "Take Quiz" button linking directly to it.</p>
                  </div>
                  {form.quizId && (
                    <div className="md:col-span-2 bg-violet-900/20 border border-violet-800/30 rounded-xl p-4 space-y-1">
                      <p className="text-xs text-violet-400 font-semibold uppercase tracking-wider">Linked Quiz</p>
                      <p className="text-slate-200 font-medium text-sm">{form.title}</p>
                      {form.description && <p className="text-slate-400 text-xs">{form.description.substring(0, 120)}</p>}
                    </div>
                  )}
                </>
              )
            ) : labMode ? (
              /* ── Lab mode ── */
              <>
                <div className="space-y-1 md:col-span-2">
                  <label className="text-xs text-slate-400 font-medium">Lab Title</label>
                  <input value={form.title} onChange={e => setForm(f => ({...f, title: e.target.value}))} placeholder="e.g. Lab 3 — Network Scanning"
                    className="w-full bg-slate-900 border border-slate-600 text-slate-200 rounded-lg px-3 py-2 text-sm placeholder-slate-600" />
                </div>
                <div className="space-y-1 md:col-span-2">
                  <label className="text-xs text-slate-400 font-medium">External Lab URL *</label>
                  <input type="url" value={form.labUrl} onChange={e => setForm(f => ({...f, labUrl: e.target.value}))} placeholder="https://app.hackthebox.com/..."
                    className="w-full bg-slate-900 border border-slate-600 text-slate-200 rounded-lg px-3 py-2 text-sm placeholder-slate-600" />
                  <p className="text-xs text-slate-600">Students will see a "Launch Lab →" button that opens this URL in a new tab. They can still submit notes/screenshots.</p>
                </div>
                <div className="space-y-1 md:col-span-2">
                  <label className="text-xs text-slate-400 font-medium">Instructions (optional)</label>
                  <textarea value={form.description} onChange={e => setForm(f => ({...f, description: e.target.value}))}
                    rows={3} placeholder="Lab instructions, objectives, what to submit..."
                    className="w-full bg-slate-900 border border-slate-600 text-slate-200 rounded-lg px-3 py-2 text-sm placeholder-slate-600 resize-none" />
                </div>
                {/* Instructions file upload */}
                <div className="space-y-2 md:col-span-2">
                  <label className="text-xs text-slate-400 font-medium">Instructions File <span className="text-slate-600 font-normal">(optional — PDF, diagram, screenshot, etc.)</span></label>
                  {form.instructionsFileUrl ? (
                    <div className="flex items-center gap-3 bg-slate-900 border border-emerald-700/40 rounded-lg px-3 py-2">
                      <Paperclip className="w-4 h-4 text-emerald-400 shrink-0" />
                      <a href={form.instructionsFileUrl} target="_blank" rel="noopener noreferrer" className="text-emerald-400 text-sm hover:underline truncate flex-1">{form.instructionsFileName}</a>
                      <button onClick={() => setForm(f => ({...f, instructionsFileUrl: '', instructionsFileName: ''}))} className="text-slate-500 hover:text-red-400 transition-colors text-xs">Remove</button>
                    </div>
                  ) : (
                    <label className={`flex items-center gap-3 cursor-pointer border-2 border-dashed rounded-lg px-4 py-3 transition-colors ${uploadingInstructions ? 'border-slate-600 opacity-60' : 'border-slate-600 hover:border-slate-500'}`}>
                      <Paperclip className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="text-sm text-slate-400">{uploadingInstructions ? 'Uploading…' : 'Click to attach a file'}</span>
                      <input type="file" className="hidden" disabled={uploadingInstructions}
                        accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.gif,.svg,.txt,.zip,.pptx,.xlsx"
                        onChange={e => { const f = e.target.files?.[0]; if (f) uploadInstructionsFile(f); e.target.value = ''; }} />
                    </label>
                  )}
                </div>
                <div className="flex flex-wrap gap-4 md:col-span-2">
                  {(['allowTextSubmission','allowFileSubmission'] as const).map(key => (
                    <label key={key} className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={!!form[key]} onChange={e => setForm(f => ({...f,[key]:e.target.checked}))}
                        className="w-4 h-4 rounded border-slate-600 bg-slate-900 text-blue-600" />
                      <span className="text-sm text-slate-300">{key === 'allowTextSubmission' ? 'Allow text submission' : 'Allow file upload'}</span>
                    </label>
                  ))}
                </div>
              </>
            ) : (
              /* ── Regular assignment mode ── */
              <>
                <div className="space-y-1">
                  <label className="text-xs text-slate-400 font-medium">Title *</label>
                  <input value={form.title} onChange={e=>setForm(f=>({...f,title:e.target.value}))} placeholder="Assignment title"
                    className="w-full bg-slate-900 border border-slate-600 text-slate-200 rounded-lg px-3 py-2 text-sm placeholder-slate-600" />
                </div>
                <div className="space-y-1 md:col-span-2">
                  <label className="text-xs text-slate-400 font-medium">Description</label>
                  <textarea value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))}
                    rows={3} placeholder="Assignment details and instructions..."
                    className="w-full bg-slate-900 border border-slate-600 text-slate-200 rounded-lg px-3 py-2 text-sm placeholder-slate-600 resize-none" />
                </div>
                {/* Instructions file upload */}
                <div className="space-y-2 md:col-span-2">
                  <label className="text-xs text-slate-400 font-medium">Instructions File <span className="text-slate-600 font-normal">(optional — PDF, image, diagram, etc.)</span></label>
                  {form.instructionsFileUrl ? (
                    <div className="flex items-center gap-3 bg-slate-900 border border-emerald-700/40 rounded-lg px-3 py-2">
                      <Paperclip className="w-4 h-4 text-emerald-400 shrink-0" />
                      <a href={form.instructionsFileUrl} target="_blank" rel="noopener noreferrer" className="text-emerald-400 text-sm hover:underline truncate flex-1">{form.instructionsFileName}</a>
                      <button onClick={() => setForm(f => ({...f, instructionsFileUrl: '', instructionsFileName: ''}))} className="text-slate-500 hover:text-red-400 transition-colors text-xs">Remove</button>
                    </div>
                  ) : (
                    <label className={`flex items-center gap-3 cursor-pointer border-2 border-dashed rounded-lg px-4 py-3 transition-colors ${uploadingInstructions ? 'border-slate-600 opacity-60' : 'border-slate-600 hover:border-slate-500'}`}>
                      <Paperclip className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="text-sm text-slate-400">{uploadingInstructions ? 'Uploading…' : 'Click to attach a file'}</span>
                      <input type="file" className="hidden" disabled={uploadingInstructions}
                        accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.gif,.svg,.txt,.zip,.pptx,.xlsx"
                        onChange={e => { const f = e.target.files?.[0]; if (f) uploadInstructionsFile(f); e.target.value = ''; }} />
                    </label>
                  )}
                </div>
                <div className="flex flex-wrap gap-4 md:col-span-2">
                  {(['allowTextSubmission','allowFileSubmission'] as const).map(key => (
                    <label key={key} className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={!!form[key]} onChange={e=>setForm(f=>({...f,[key]:e.target.checked}))}
                        className="w-4 h-4 rounded border-slate-600 bg-slate-900 text-blue-600" />
                      <span className="text-sm text-slate-300">{key === 'allowTextSubmission' ? 'Allow text submission' : 'Allow file upload'}</span>
                    </label>
                  ))}
                </div>
              </>
            )}

            {/* Due date + max points + published — always visible */}
            <div className="space-y-1">
              <label className="text-xs text-slate-400 font-medium">Due Date</label>
              <input type="datetime-local" value={form.dueDate} onChange={e=>setForm(f=>({...f,dueDate:e.target.value}))}
                style={{ colorScheme: 'dark' }}
                className="w-full bg-slate-900 border border-slate-600 text-slate-200 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-slate-400 font-medium">Max Points</label>
              <input type="number" min={1} value={form.maxPoints} onChange={e=>setForm(f=>({...f,maxPoints:Number(e.target.value)}))}
                className="w-full bg-slate-900 border border-slate-600 text-slate-200 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.published} onChange={e=>setForm(f=>({...f,published:e.target.checked}))}
                className="w-4 h-4 rounded border-slate-600 bg-slate-900 text-blue-600" />
              <span className="text-sm text-slate-300">Published (visible to students)</span>
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <button onClick={saveAssignment}
              disabled={quizMode ? !form.quizId : labMode ? !form.labUrl : !form.title}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg text-sm font-medium">
              <Save className="w-4 h-4" /> {editAssignment ? 'Update' : 'Create'} Assignment
            </button>
            <button onClick={() => setShowForm(false)} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg text-sm">Cancel</button>
          </div>
        </div>
        );
      })()}

      {/* Grading panel */}
      {gradingAssignment && (
        <div className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700 bg-slate-900/40">
            <div>
              <h3 className="font-semibold text-slate-100">Grading: {gradingAssignment.title}</h3>
              <p className="text-xs text-slate-500 mt-0.5">Due {formatDate(gradingAssignment.dueDate)} · {gradingAssignment.maxPoints} pts max</p>
            </div>
            <button onClick={() => setGradingAssignment(null)} className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400"><X className="w-4 h-4" /></button>
          </div>

          {loadingSubs ? (
            <div className="p-8 text-center"><RefreshCw className="w-5 h-5 animate-spin text-blue-400 mx-auto" /></div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-slate-700/60 bg-slate-900/30">
                    {['Student','Status','Submission','Points','Feedback',''].map(h=>(
                      <th key={h} className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-4 py-3">{h}</th>
                    ))}
                  </tr></thead>
                  <tbody className="divide-y divide-slate-700/30">
                    {submissions.map(s => (
                      <tr key={s.email} className="hover:bg-slate-700/10">
                        <td className="px-4 py-3 min-w-40">
                          <p className="text-slate-100 font-medium text-sm">{s.firstName} {s.lastName}</p>
                          <p className="text-slate-500 text-xs font-mono">{s.email}</p>
                        </td>
                        <td className="px-4 py-3">
                          {(() => {
                            const val = s.submittedViaCanvas ? 'canvas'
                              : s.status === 'graded' ? 'graded'
                              : s.submitted ? 'submitted'
                              : 'not_submitted';
                            const badgeCls = subStatusBadge(s);
                            return (
                              <select
                                value={val}
                                onChange={e => handleStatusChange(s.email, e.target.value)}
                                disabled={markingCanvasFor === s.email}
                                className={`text-xs px-2 py-0.5 rounded-full border cursor-pointer focus:outline-none appearance-none bg-transparent ${badgeCls}`}
                              >
                                <option value="not_submitted">Not Submitted</option>
                                <option value="canvas">Submitted via Canvas</option>
                                {s.submitted && !s.submittedViaCanvas && <option value="submitted">Submitted ✓</option>}
                                {s.status === 'graded' && <option value="graded">Graded ✓</option>}
                              </select>
                            );
                          })()}
                          {s.isLate && !s.submittedViaCanvas && <span className="ml-1 text-xs text-amber-400"><Clock className="w-3 h-3 inline" /></span>}
                        </td>
                        <td className="px-4 py-3 max-w-52">
                          {s.submittedViaCanvas && (
                            <span className="text-indigo-400 text-xs flex items-center gap-1 mb-1">
                              <Check className="w-3 h-3" /> via Canvas
                            </span>
                          )}
                          {s.textContent && <p className="text-slate-400 text-xs line-clamp-2 italic">"{s.textContent.substring(0,120)}{s.textContent.length > 120 ? '…' : ''}"</p>}
                          {s.fileUrl && <a href={s.fileUrl} target="_blank" rel="noopener noreferrer" className="text-blue-400 text-xs hover:underline flex items-center gap-1"><FileText className="w-3 h-3" />{s.fileName ?? 'File'}</a>}
                          {!s.submittedViaCanvas && !s.textContent && !s.fileUrl && <span className="text-slate-600 text-xs italic">No submission</span>}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1">
                            <input type="number" min={0} max={gradingAssignment.maxPoints}
                              value={localGrades[s.email]?.points ?? ''}
                              onChange={e => setLocalGrades(prev => ({ ...prev, [s.email]: { ...prev[s.email], points: e.target.value } }))}
                              className="w-16 bg-slate-900 border border-slate-600 text-slate-200 rounded-lg px-2 py-1 text-sm text-center" />
                            <span className="text-slate-500 text-xs">/{gradingAssignment.maxPoints}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <textarea rows={1} placeholder="Feedback..."
                            value={localGrades[s.email]?.feedback ?? ''}
                            onChange={e => setLocalGrades(prev => ({ ...prev, [s.email]: { ...prev[s.email], feedback: e.target.value } }))}
                            className="w-full min-w-32 bg-slate-900 border border-slate-600 text-slate-200 rounded-lg px-2 py-1 text-xs resize-none" />
                        </td>
                        <td className="px-4 py-3">
                          <button onClick={() => saveGrade(s.email)} disabled={savingGrade === s.email}
                            className="p-1.5 bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-400 border border-emerald-600/30 rounded-lg transition-colors">
                            {savingGrade === s.email ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile cards */}
              <div className="md:hidden divide-y divide-slate-700/30">
                {submissions.map(s => (
                  <div key={s.email} className="px-4 py-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-slate-100 font-medium text-sm">{s.firstName} {s.lastName}</p>
                        <select
                          value={s.submittedViaCanvas ? 'canvas' : s.status === 'graded' ? 'graded' : s.submitted ? 'submitted' : 'not_submitted'}
                          onChange={e => handleStatusChange(s.email, e.target.value)}
                          disabled={markingCanvasFor === s.email}
                          className={`mt-1 text-xs px-2 py-0.5 rounded-full border cursor-pointer focus:outline-none appearance-none bg-transparent ${subStatusBadge(s)}`}
                        >
                          <option value="not_submitted">Not Submitted</option>
                          <option value="canvas">Submitted via Canvas</option>
                          {s.submitted && !s.submittedViaCanvas && <option value="submitted">Submitted ✓</option>}
                          {s.status === 'graded' && <option value="graded">Graded ✓</option>}
                        </select>
                      </div>
                    </div>
                    {s.submittedViaCanvas && <span className="text-indigo-400 text-xs flex items-center gap-1"><Check className="w-3 h-3" /> via Canvas</span>}
                    {s.textContent && <p className="text-slate-400 text-xs italic bg-slate-900/40 p-2 rounded">"{s.textContent.substring(0,150)}…"</p>}
                    {s.fileUrl && <a href={s.fileUrl} target="_blank" rel="noopener noreferrer" className="text-blue-400 text-xs flex items-center gap-1"><FileText className="w-3 h-3" />{s.fileName}</a>}
                    <div className="flex gap-3 items-end">
                      <div className="flex-1">
                        <label className="text-xs text-slate-500 mb-1 block">Points / {gradingAssignment.maxPoints}</label>
                        <input type="number" min={0} max={gradingAssignment.maxPoints}
                          value={localGrades[s.email]?.points ?? ''}
                          onChange={e => setLocalGrades(prev => ({ ...prev, [s.email]: { ...prev[s.email], points: e.target.value } }))}
                          className="w-24 bg-slate-900 border border-slate-600 text-slate-200 rounded-lg px-2 py-1.5 text-sm text-center" />
                      </div>
                      <div className="flex-1">
                        <label className="text-xs text-slate-500 mb-1 block">Feedback</label>
                        <input type="text" value={localGrades[s.email]?.feedback ?? ''}
                          onChange={e => setLocalGrades(prev => ({ ...prev, [s.email]: { ...prev[s.email], feedback: e.target.value } }))}
                          className="w-full bg-slate-900 border border-slate-600 text-slate-200 rounded-lg px-2 py-1.5 text-xs" />
                      </div>
                      <button onClick={() => saveGrade(s.email)} disabled={savingGrade === s.email}
                        className="px-3 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-400 border border-emerald-600/30 rounded-lg text-xs font-medium transition-colors">
                        {savingGrade === s.email ? '…' : '✓ Save'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {submissions.length > 0 && (
                <div className="px-5 py-3 border-t border-slate-700/40 flex justify-end">
                  <button onClick={async () => { for (const s of submissions) await saveGrade(s.email); }}
                    className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-sm font-medium">
                    <Save className="w-4 h-4" /> Save All Grades
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Assignment list by category */}
      {loading ? (
        <div className="flex items-center justify-center py-12"><RefreshCw className="w-5 h-5 animate-spin text-blue-400 mr-2" /><span className="text-slate-400">Loading…</span></div>
      ) : rubric.length === 0 ? (
        <div className="bg-slate-800 border border-slate-700 rounded-2xl p-10 text-center">
          <AlertCircle className="w-8 h-8 text-amber-400 mx-auto mb-3" />
          <p className="text-slate-400 text-sm">No rubric defined for this course. Set up the rubric in the Grades tab first.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map(({ cat, color, items }) => (
            <div key={cat.id} className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden">
              <div className="flex items-center gap-3 px-5 py-3 bg-slate-900/40 border-b border-slate-700/60">
                <span className={`w-2.5 h-2.5 rounded-full ${color}`} />
                <span className="font-semibold text-slate-200 text-sm">{cat.name}</span>
                <span className="text-slate-500 text-xs">({cat.weight}%)</span>
                <span className="ml-auto text-xs px-2 py-0.5 bg-slate-700 text-slate-400 rounded-full">{items.length} assignment{items.length !== 1 ? 's' : ''}</span>
              </div>
              {items.length === 0 ? (
                <div className="px-5 py-4 text-center text-slate-600 text-xs italic">No assignments yet</div>
              ) : (
                <div className="divide-y divide-slate-700/30">
                  {items.map(a => (
                    <div key={a.id} className="px-5 py-3 flex flex-wrap items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-slate-100 font-medium text-sm truncate">{a.title}</p>
                        <p className="text-slate-500 text-xs mt-0.5">Due {formatDate(a.dueDate)} · {a.maxPoints} pts</p>
                      </div>
                      <span className={`text-xs px-2 py-0.5 rounded-full border ${a.published ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' : 'bg-slate-600/20 text-slate-500 border-slate-700'}`}>
                        {a.published ? 'Published' : 'Draft'}
                      </span>
                      <div className="flex gap-2">
                        <button onClick={() => openEdit(a)} title="Edit" className="p-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 transition-colors"><Pencil className="w-3.5 h-3.5" /></button>
                        <button onClick={() => openGrading(a)} title="Grade Students" className="p-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/40 text-blue-400 border border-blue-600/30 transition-colors"><Users className="w-3.5 h-3.5" /></button>
                        <button onClick={() => deleteAssignment(a)} title="Delete" className="p-1.5 rounded-lg bg-red-900/20 hover:bg-red-900/40 text-red-400 border border-red-800/30 transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Main AdminPage ────────────────────────────────────────────────────────────
export default function AdminPage() {
  const { user } = useAuthStore();
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [activeCourse, setActiveCourse] = useState<'all' | string>('all');

  if (user?.role !== 'instructor') {
    return (
      <div className="p-8 text-center">
        <ShieldCheck className="w-12 h-12 text-red-400 mx-auto mb-4" />
        <p className="text-slate-400">Access denied. Instructor role required.</p>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex items-center gap-3">
        <ShieldCheck className="w-6 h-6 text-blue-400" />
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Admin Panel</h1>
          <p className="text-slate-400 text-sm">Instructor controls — Prof. {user.firstName} {user.lastName}</p>
        </div>
      </div>

      {/* Tabs — horizontally scrollable on mobile */}
      <div className="flex gap-1 bg-slate-800 border border-slate-700 rounded-xl p-1 overflow-x-auto no-scrollbar">
        {TABS.map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)}
            className={cn('shrink-0 whitespace-nowrap text-sm font-medium px-3 py-2 rounded-lg transition-colors',
              activeTab === tab.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-700')}>
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview'      && <OverviewTab />}
      {activeTab === 'codes'         && <CodesTab />}
      {activeTab === 'students'      && <StudentsTab />}
      {activeTab === 'schedule'      && <ScheduleEditor />}
      {activeTab === 'extra-points'  && <PointsManager />}
      {activeTab === 'announcements' && <AnnouncementEditor />}

      {/* Course picker — shown for tabs that need a course context */}
      {['content','resources','learn-cards','communications'].includes(activeTab) && (
        <div className="flex items-center gap-3">
          <button onClick={() => setActiveCourse('all')}
            className={`px-4 py-1.5 rounded-xl text-xs font-semibold border transition-all
              ${activeCourse === 'all' ? 'bg-blue-600 border-blue-500 text-white' : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'}`}>
            All Courses
          </button>
          {COURSES.map(c => (
            <button key={c.id} onClick={() => setActiveCourse(c.id)}
              className={`px-4 py-1.5 rounded-xl text-xs font-semibold border transition-all
                ${activeCourse === c.id ? 'bg-blue-600 border-blue-500 text-white' : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'}`}>
              {c.label.split(' — ')[0]}
            </button>
          ))}
        </div>
      )}

      {activeTab === 'grades'         && <GradesTab />}
      {activeTab === 'quizzes'        && <QuizzesTab />}
      {activeTab === 'assignments'    && <AssignmentsTab onGoToTab={setActiveTab} />}
      {activeTab === 'content'        && <ResourcesAdminTab course={activeCourse} />}
      {activeTab === 'resources'      && <ResourcesAdminTab course={activeCourse} />}
      {activeTab === 'learn-cards'    && <LearnCardsAdminTab course={activeCourse} />}
      {activeTab === 'communications' && <CommunicationsTab course={activeCourse} />}
      {activeTab === 'lab-pods'       && <LabPodsTab />}
      {activeTab === 'final-project'   && <AdminFinalProject course={activeCourse} />}
      {activeTab === 'attendance'      && <AdminAttendance />}
      {activeTab === 'lab-guides'      && <AdminLabGuides />}
      {activeTab === 'pizza'           && <AdminPizza />}
    </div>
  );
}

// ── Category Picker ───────────────────────────────────────────────────────────
function CategoryPicker({ value, onChange, categories }: {
  value: string; onChange: (v: string) => void; categories: string[];
}) {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newCat, setNewCat] = useState('');

  if (creating) {
    return (
      <div className="flex gap-2">
        <input autoFocus value={newCat} onChange={e => setNewCat(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && newCat.trim()) { onChange(newCat.trim()); setCreating(false); }
            if (e.key === 'Escape') setCreating(false);
          }}
          placeholder="New category name…"
          className="flex-1 bg-slate-900 border border-blue-500 rounded-xl px-4 py-2.5 text-slate-100 text-sm focus:outline-none" />
        <button type="button" onClick={() => { if (newCat.trim()) { onChange(newCat.trim()); setCreating(false); } }}
          className="px-3 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-sm font-semibold">✓</button>
        <button type="button" onClick={() => setCreating(false)}
          className="px-3 py-2.5 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-xl text-sm">✕</button>
      </div>
    );
  }

  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between bg-slate-900 border border-slate-700 hover:border-slate-500 rounded-xl px-4 py-2.5 text-slate-100 text-sm focus:outline-none transition-colors">
        <span className={value ? 'text-slate-100' : 'text-slate-500'}>{value || 'Select or create…'}</span>
        <span className="text-slate-400 text-xs ml-2">▼</span>
      </button>
      {open && (
        <div className="absolute top-full mt-1 left-0 right-0 bg-slate-800 border border-slate-700 rounded-xl shadow-xl z-20 overflow-hidden">
          {categories.length === 0 && (
            <p className="px-4 py-3 text-xs text-slate-500 italic">No categories yet — create one below</p>
          )}
          {categories.map(cat => (
            <button key={cat} type="button" onClick={() => { onChange(cat); setOpen(false); }}
              className={`w-full text-left px-4 py-2.5 text-sm hover:bg-slate-700 transition-colors ${value === cat ? 'text-blue-400 font-semibold bg-slate-700/40' : 'text-slate-200'}`}>
              {cat}
            </button>
          ))}
          <div className="border-t border-slate-700/80">
            <button type="button" onClick={() => { setOpen(false); setCreating(true); setNewCat(''); }}
              className="w-full text-left px-4 py-2.5 text-sm text-blue-400 hover:bg-slate-700 transition-colors font-medium">
              ＋ Create new category
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Resources Admin Tab ──────────────────────────────────────────────────────
function ResourcesAdminTab({ course }: { course: string }) {
  const [resources, setResources]   = useState<any[]>([]);
  const [loading, setLoading]       = useState(true);
  const [dragOver, setDragOver]     = useState(false);
  const [uploading, setUploading]   = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadForm, setUploadForm] = useState<{ title: string; description: string; category: string; published: boolean } | null>(null);
  const [linkForm, setLinkForm]     = useState<{ resourceId?: string; title: string; description: string; type: 'link'|'text'; url: string; content: string; category: string; published: boolean } | null>(null);
  const [fileEditForm, setFileEditForm] = useState<{ resourceId: string; courseId: string; title: string; description: string; category: string; published: boolean; url: string; blobName?: string; fileName?: string; fileSize?: number } | null>(null);
  const [saving, setSaving]         = useState(false);
  const [persistedCategories, setPersistedCategories] = useState<string[]>([]);
  const fileInputRef                = useRef<HTMLInputElement>(null);

  async function load() {
    setLoading(true);
    try {
      if (course === 'all') {
        const allData = await Promise.all(
          ALL_COURSE_IDS.map(cid => fetch(`/api/instructor/resources?courseId=${cid}`).then(r => r.ok ? r.json() : { resources: [], categories: [] }))
        );
        const combined = allData.flatMap(d => d.resources ?? []);
        const unique = Array.from(new Map(combined.map(r => [r.resourceId, r])).values());
        setResources(unique);
        const mergedCats = [...new Set(allData.flatMap(d => d.categories ?? []))].sort() as string[];
        setPersistedCategories(mergedCats);
      } else {
        const r = await fetch(`/api/instructor/resources?courseId=${course}`);
        if (r.ok) { const d = await r.json(); setResources(d.resources ?? []); setPersistedCategories(d.categories ?? []); }
      }
    } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, [course]);

  // Merge API-persisted categories with categories on loaded resources (union, sorted)
  const existingCategories = useMemo(
    () => [...new Set([...persistedCategories, ...resources.map((r: any) => r.category).filter(Boolean)])].sort() as string[],
    [resources, persistedCategories]
  );

  function pickFile(file: File) {
    setUploadFile(file);
    const nameWithoutExt = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
    const lastCategory = resources[0]?.category ?? 'General';
    setUploadForm({ title: nameWithoutExt, description: '', category: lastCategory, published: true });
    setLinkForm(null);
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault(); setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) pickFile(file);
  }

  async function uploadBlob() {
    if (!uploadFile || !uploadForm || !uploadForm.title.trim() || course === 'all') return;
    setUploading(true); setUploadProgress(0);
    try {
      const urlRes = await fetch('/api/instructor/get-upload-url', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: course, fileName: uploadFile.name, mimeType: uploadFile.type }),
      });
      const urlData = await urlRes.json();
      if (!urlRes.ok) throw new Error(urlData?.error ?? `Step 1 failed (${urlRes.status})`);
      const { uploadUrl, downloadUrl, blobName } = urlData;

      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) setUploadProgress(Math.round((e.loaded / e.total) * 90));
        };
        xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Blob upload failed (${xhr.status})`)));
        xhr.onerror = () => reject(new Error('Network error during upload'));
        xhr.open('PUT', uploadUrl);
        xhr.setRequestHeader('x-ms-blob-type', 'BlockBlob');
        xhr.setRequestHeader('Content-Type', uploadFile.type || 'application/octet-stream');
        xhr.send(uploadFile);
      });
      setUploadProgress(95);

      const saveRes = await fetch('/api/instructor/save-resource', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: course, title: uploadForm.title, description: uploadForm.description,
          type: 'file', url: downloadUrl, content: null, category: uploadForm.category,
          published: uploadForm.published, blobName, fileName: uploadFile.name, fileSize: uploadFile.size,
        }),
      });
      if (!saveRes.ok) {
        const d = await saveRes.json().catch(() => ({}));
        throw new Error(d?.error ?? `Step 3 failed (${saveRes.status})`);
      }
      setUploadProgress(100);
      setTimeout(() => { setUploadFile(null); setUploadForm(null); setUploadProgress(0); load(); }, 800);
    } catch (err: any) {
      alert(`Upload failed: ${err?.message ?? 'Unknown error'}`);
    } finally { setUploading(false); }
  }

  async function saveLink() {
    if (!linkForm || !linkForm.title.trim()) return;
    setSaving(true);
    try {
      await fetch('/api/instructor/save-resource', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...linkForm, courseId: course }),
      });
      setLinkForm(null); load();
    } finally { setSaving(false); }
  }

  async function saveFileEdit() {
    if (!fileEditForm || !fileEditForm.title.trim()) return;
    setSaving(true);
    try {
      await fetch('/api/instructor/save-resource', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resourceId: fileEditForm.resourceId, courseId: fileEditForm.courseId,
          title: fileEditForm.title, description: fileEditForm.description,
          type: 'file', url: fileEditForm.url, content: null,
          category: fileEditForm.category, published: fileEditForm.published,
          blobName: fileEditForm.blobName, fileName: fileEditForm.fileName,
          fileSize: fileEditForm.fileSize,
        }),
      });
      setFileEditForm(null); load();
    } finally { setSaving(false); }
  }

  async function del(r: any) {
    if (!confirm(`Delete "${r.title}"?`)) return;
    await fetch('/api/instructor/delete-resource', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resourceId: r.resourceId, courseId: r.courseId ?? course }),
    });
    load();
  }

  function fileIcon(fileName?: string) {
    const ext = fileName?.split('.').pop()?.toLowerCase() ?? '';
    if (ext === 'pdf') return '📄';
    if (['pptx','ppt'].includes(ext)) return '📊';
    if (['docx','doc'].includes(ext)) return '📝';
    if (['xlsx','xls'].includes(ext)) return '📈';
    if (['zip','tar','gz'].includes(ext)) return '🗜️';
    if (['mp4','mov','avi'].includes(ext)) return '🎥';
    if (['png','jpg','jpeg','gif','svg'].includes(ext)) return '🖼️';
    return '📁';
  }

  function formatSize(bytes?: number) {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1073741824) return `${(bytes / 1048576).toFixed(1)} MB`;
    return `${(bytes / 1073741824).toFixed(2)} GB`;
  }

  const canUpload = course !== 'all';


  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-slate-100">Resources</h2>
        {!canUpload && <p className="text-xs text-slate-500 italic">Select a specific course to add resources</p>}
      </div>

      {/* Drag-and-Drop Upload Zone */}
      {canUpload && !linkForm && (
        <div className="space-y-4">
          {!uploadFile ? (
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer transition-all ${
                dragOver ? 'border-blue-400 bg-blue-500/10' : 'border-slate-600 hover:border-slate-400 hover:bg-slate-800/50'
              }`}
            >
              <div className="text-4xl mb-3">☁️</div>
              <p className="text-slate-200 font-semibold text-sm">Drag & drop a file here</p>
              <p className="text-slate-500 text-xs mt-1">or click to browse — PPTX, PDF, DOCX, XLSX, ZIP, MP4, and more</p>
              <input ref={fileInputRef} type="file" className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) pickFile(f); }} />
            </div>
          ) : uploadForm && (
            <div className="bg-slate-800 border border-slate-700 rounded-2xl p-5 space-y-4">
              {/* File preview row */}
              <div className="flex items-center gap-3 bg-slate-900 rounded-xl px-4 py-3">
                <span className="text-2xl">{fileIcon(uploadFile.name)}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-slate-100 text-sm font-medium truncate">{uploadFile.name}</p>
                  <p className="text-slate-500 text-xs">{formatSize(uploadFile.size)}</p>
                </div>
                <button onClick={() => { setUploadFile(null); setUploadForm(null); }} className="text-slate-500 hover:text-slate-300 transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Progress bar */}
              {uploading && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>{uploadProgress < 90 ? 'Uploading…' : uploadProgress < 100 ? 'Saving…' : '✓ Done!'}</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="w-full bg-slate-700 rounded-full h-2 overflow-hidden">
                    <div className="bg-blue-500 h-2 rounded-full transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
                  </div>
                </div>
              )}

              {/* Metadata form */}
              {!uploading && (
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Title *</label>
                    <input value={uploadForm.title}
                      onChange={(e) => setUploadForm((f) => f && ({ ...f, title: e.target.value }))}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-slate-100 text-sm focus:outline-none focus:border-blue-500" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Category</label>
                    <CategoryPicker value={uploadForm.category}
                      onChange={(v) => setUploadForm((f) => f && ({ ...f, category: v }))}
                      categories={existingCategories} />
                  </div>
                  <div className="flex items-center gap-3 pt-5">
                    <input type="checkbox" id="blob-pub" checked={uploadForm.published}
                      onChange={(e) => setUploadForm((f) => f && ({ ...f, published: e.target.checked }))}
                      className="w-4 h-4 rounded" />
                    <label htmlFor="blob-pub" className="text-sm text-slate-300">Published (visible to students)</label>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Description <span className="text-slate-600 normal-case">(optional)</span></label>
                    <input value={uploadForm.description}
                      onChange={(e) => setUploadForm((f) => f && ({ ...f, description: e.target.value }))}
                      placeholder="Short description for students"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-slate-100 text-sm focus:outline-none focus:border-blue-500" />
                  </div>
                </div>
              )}

              {!uploading && (
                <div className="flex gap-3">
                  <button onClick={uploadBlob} disabled={!uploadForm.title.trim()}
                    className="flex items-center gap-2 px-5 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl text-sm font-semibold transition-colors">
                    <Upload className="w-4 h-4" /> Upload File
                  </button>
                  <button onClick={() => { setUploadFile(null); setUploadForm(null); }}
                    className="px-5 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-xl text-sm transition-colors">Cancel</button>
                </div>
              )}
            </div>
          )}

          {!uploadFile && (
            <button onClick={() => setLinkForm({ title: '', description: '', type: 'link', url: '', content: '', category: existingCategories[0] ?? 'General', published: true })}
              className="text-xs text-slate-500 hover:text-slate-300 underline transition-colors">
              + Add a link or text resource instead
            </button>
          )}
        </div>
      )}

      {/* Link / Text form */}
      {linkForm && (
        <div className="bg-slate-800 border border-slate-600 rounded-2xl p-6 space-y-4">
          <h3 className="font-bold text-slate-100">{linkForm.resourceId ? 'Edit' : 'New'} Resource</h3>
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Title *</label>
              <input value={linkForm.title} onChange={(e) => setLinkForm((f) => f && ({ ...f, title: e.target.value }))}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-slate-100 text-sm focus:outline-none focus:border-blue-500" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Category</label>
              <CategoryPicker value={linkForm.category}
                onChange={(v) => setLinkForm((f) => f && ({ ...f, category: v }))}
                categories={existingCategories} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Type</label>
              <select value={linkForm.type} onChange={(e) => setLinkForm((f) => f && ({ ...f, type: e.target.value as any }))}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-slate-100 text-sm focus:outline-none focus:border-blue-500">
                <option value="link">Link (external URL)</option>
                <option value="text">Text (inline content)</option>
              </select>
            </div>
            <div className="flex items-center gap-3 pt-5">
              <input type="checkbox" id="res-pub" checked={linkForm.published}
                onChange={(e) => setLinkForm((f) => f && ({ ...f, published: e.target.checked }))} className="w-4 h-4 rounded" />
              <label htmlFor="res-pub" className="text-sm text-slate-300">Published (visible to students)</label>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Description</label>
              <input value={linkForm.description} onChange={(e) => setLinkForm((f) => f && ({ ...f, description: e.target.value }))}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-slate-100 text-sm focus:outline-none focus:border-blue-500" />
            </div>
            {linkForm.type === 'link' && (
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">URL</label>
                <input type="url" value={linkForm.url} onChange={(e) => setLinkForm((f) => f && ({ ...f, url: e.target.value }))}
                  placeholder="https://…" className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-slate-100 text-sm focus:outline-none focus:border-blue-500" />
              </div>
            )}
            {linkForm.type === 'text' && (
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Content</label>
                <textarea rows={6} value={linkForm.content} onChange={(e) => setLinkForm((f) => f && ({ ...f, content: e.target.value }))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-slate-100 text-sm resize-y focus:outline-none focus:border-blue-500" />
              </div>
            )}
          </div>
          <div className="flex gap-3">
            <button onClick={saveLink} disabled={saving}
              className="px-6 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 text-white rounded-xl text-sm font-medium transition-colors">{saving ? 'Saving…' : 'Save'}</button>
            <button onClick={() => setLinkForm(null)} className="px-6 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-xl text-sm transition-colors">Cancel</button>
          </div>
        </div>
      )}

      {/* Resource list */}
      {loading ? <p className="text-slate-400 text-sm">Loading…</p> : resources.length === 0 ? (
        <p className="text-slate-500 text-sm italic">No resources yet. Drag & drop a file above to get started.</p>
      ) : (
        <div className="space-y-2">
          {resources.map((r) => (
            <div key={r.resourceId} className="rounded-xl overflow-hidden border border-slate-700">
              {/* Row */}
              <div className="flex items-center gap-3 bg-slate-800 px-4 py-3">
                <span className="text-xl shrink-0">{r.type === 'file' ? fileIcon(r.fileName) : r.type === 'link' ? '🔗' : '📋'}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-slate-200 text-sm truncate">{r.title}</p>
                    {!r.published && <span className="shrink-0 text-[10px] px-1.5 py-0.5 bg-amber-900/40 text-amber-400 rounded font-medium">Draft</span>}
                  </div>
                  <p className="text-xs text-slate-500">{r.category}{r.fileName && ` · ${r.fileName}`}{r.fileSize ? ` (${formatSize(r.fileSize)})` : ''}</p>
                </div>
                {r.type !== 'text' && r.url && (
                  <a href={r.url} target="_blank" rel="noreferrer" className="text-xs px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg transition-colors">Preview</a>
                )}
                <button
                  onClick={() => {
                    const isOpen = fileEditForm?.resourceId === r.resourceId;
                    setFileEditForm(isOpen ? null : (r.type === 'file'
                      ? { resourceId: r.resourceId, courseId: r.courseId ?? course, title: r.title, description: r.description ?? '', category: r.category ?? 'General', published: r.published, url: r.url ?? '', blobName: r.blobName, fileName: r.fileName, fileSize: r.fileSize }
                      : null));
                    if (r.type !== 'file') setLinkForm(isOpen ? null : { resourceId: r.resourceId, title: r.title, description: r.description ?? '', type: r.type, url: r.url ?? '', content: r.content ?? '', category: r.category ?? 'General', published: r.published });
                  }}
                  className="text-xs px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg transition-colors">Edit</button>
                <button onClick={() => del(r)} className="text-xs px-3 py-1.5 bg-red-900/30 hover:bg-red-900/50 text-red-400 rounded-lg transition-colors">Delete</button>
              </div>

              {/* Inline file edit panel */}
              {fileEditForm?.resourceId === r.resourceId && r.type === 'file' && fileEditForm && (
                <div className="bg-slate-800/50 border-t border-slate-700 px-5 pb-5 pt-4 space-y-4">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Title</label>
                      <input value={fileEditForm.title} onChange={e => setFileEditForm(f => f && ({ ...f, title: e.target.value }))}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-slate-100 text-sm focus:outline-none focus:border-blue-500" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Category</label>
                      <CategoryPicker value={fileEditForm.category} onChange={v => setFileEditForm(f => f && ({ ...f, category: v }))} categories={existingCategories} />
                    </div>
                    <div className="flex items-center gap-3 pt-5">
                      <input type="checkbox" id={`pub-${r.resourceId}`} checked={fileEditForm.published}
                        onChange={e => setFileEditForm(f => f && ({ ...f, published: e.target.checked }))} className="w-4 h-4 rounded" />
                      <label htmlFor={`pub-${r.resourceId}`} className="text-sm text-slate-300">Published (visible to students)</label>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Description</label>
                      <input value={fileEditForm.description} onChange={e => setFileEditForm(f => f && ({ ...f, description: e.target.value }))}
                        placeholder="Short description for students"
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-slate-100 text-sm focus:outline-none focus:border-blue-500" />
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <button onClick={saveFileEdit} disabled={saving}
                      className="px-5 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl text-sm font-semibold transition-colors">{saving ? 'Saving…' : 'Save changes'}</button>
                    <button onClick={() => setFileEditForm(null)} className="px-5 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-xl text-sm transition-colors">Cancel</button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Learn Cards Admin Tab ────────────────────────────────────────────────────
function LearnCardsAdminTab({ course }: { course: string }) {
  const [cards, setCards]     = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm]       = useState<{ cardId?: string; title: string; content: string; imageUrl: string; tag: string; published: boolean } | null>(null);
  const [saving, setSaving]   = useState(false);

  async function load() {
    setLoading(true);
    try {
      if (course === 'all') {
        const allData = await Promise.all(
          ALL_COURSE_IDS.map(cid => fetch(`/api/student/cards?courseId=${cid}`).then(r => r.ok ? r.json() : { cards: [] }))
        );
        const combined = allData.flatMap(d => d.cards ?? []);
        const unique = Array.from(new Map(combined.map(c => [c.cardId, c])).values());
        setCards(unique);
      } else {
        const r = await fetch(`/api/student/cards?courseId=${course}`);
        if (r.ok) { const d = await r.json(); setCards(d.cards ?? []); }
      }
    } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, [course]);

  function openNew() { setForm({ title: '', content: '', imageUrl: '', tag: 'concept', published: false }); }
  function openEdit(c: any) { setForm({ cardId: c.cardId, title: c.title, content: c.content, imageUrl: c.imageUrl ?? '', tag: c.tag, published: c.published }); }

  async function save() {
    if (!form || !form.title.trim()) return;
    setSaving(true);
    try {
      await fetch('/api/instructor/save-learn-card', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, courseId: course }),
      });
      setForm(null); load();
    } finally { setSaving(false); }
  }

  async function del(c: any) {
    if (!confirm(`Delete "${c.title}"?`)) return;
    await fetch('/api/instructor/delete-learn-card', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cardId: c.cardId, courseId: course }),
    });
    load();
  }

  const TAG_OPTIONS = ['concept', 'command', 'tip', 'procedure', 'image'];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-slate-100">Learn Cards</h2>
        <button onClick={openNew} disabled={course === 'all'} title={course === 'all' ? 'Select a specific course' : ''} className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-sm font-medium transition-colors">
          + Add Card
        </button>
      </div>
      <p className="text-slate-400 text-sm">Quick-reference flashcards for students — commands, concepts, tips, and procedures.</p>

      {form && (
        <div className="bg-slate-800 border border-slate-600 rounded-2xl p-6 space-y-4">
          <h3 className="font-bold text-slate-100">{form.cardId ? 'Edit' : 'New'} Card</h3>
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Title *</label>
              <input value={form.title} onChange={e => setForm(f => f && ({ ...f, title: e.target.value }))} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-slate-100 text-sm focus:outline-none focus:border-blue-500" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Type</label>
              <select value={form.tag} onChange={e => setForm(f => f && ({ ...f, tag: e.target.value }))} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-slate-100 text-sm focus:outline-none focus:border-blue-500">
                {TAG_OPTIONS.map(t => <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
              </select>
            </div>
            <div className="flex items-center gap-3 pt-5">
              <input type="checkbox" id="card-pub" checked={form.published} onChange={e => setForm(f => f && ({ ...f, published: e.target.checked }))} className="w-4 h-4 rounded" />
              <label htmlFor="card-pub" className="text-sm text-slate-300">Published</label>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Image URL (optional)</label>
              <input value={form.imageUrl} onChange={e => setForm(f => f && ({ ...f, imageUrl: e.target.value }))} placeholder="https://..." className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-slate-100 text-sm focus:outline-none focus:border-blue-500" />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Content *</label>
              <textarea rows={5} value={form.content} onChange={e => setForm(f => f && ({ ...f, content: e.target.value }))} placeholder="Enter the concept, command, tip, or procedure..." className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-slate-100 text-sm font-mono resize-y focus:outline-none focus:border-blue-500" />
            </div>
          </div>
          <div className="flex gap-3">
            <button onClick={save} disabled={saving} className="px-6 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 text-white rounded-xl text-sm font-medium transition-colors">{saving ? 'Saving…' : 'Save'}</button>
            <button onClick={() => setForm(null)} className="px-6 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-xl text-sm transition-colors">Cancel</button>
          </div>
        </div>
      )}

      {loading ? <p className="text-slate-400 text-sm">Loading…</p> : cards.length === 0 ? (
        <p className="text-slate-500 text-sm italic">No cards yet. Click "Add Card" to create one.</p>
      ) : (
        <div className="space-y-2">
          {cards.map(c => (
            <div key={c.cardId} className="flex items-center gap-3 bg-slate-800 border border-slate-700 rounded-xl px-4 py-3">
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-slate-200 text-sm">{c.title}</p>
                <p className="text-xs text-slate-500">{c.tag} · {c.published ? '✅ Published' : '⬜ Draft'}</p>
              </div>
              <button onClick={() => openEdit(c)} className="text-xs px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg transition-colors">Edit</button>
              <button onClick={() => del(c)} className="text-xs px-3 py-1.5 bg-red-900/30 hover:bg-red-900/50 text-red-400 rounded-lg transition-colors">Delete</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Communications Admin Tab ─────────────────────────────────────────────────
function CommunicationsTab({ course }: { course: string }) {
  const [message, setMessage]     = useState('');
  const [type, setType]           = useState<'live' | 'page'>('live');
  const [sending, setSending]     = useState(false);
  const [sent, setSent]           = useState(false);
  const [online, setOnline]       = useState<any[]>([]);
  const [loadingOnline, setLoadingOnline] = useState(true);
  const [wiping, setWiping]       = useState(false);
  const [wipeResult, setWipeResult] = useState<string | null>(null);

  async function loadOnline() {
    setLoadingOnline(true);
    try {
      if (course === 'all') {
        const allData = await Promise.all(
          ALL_COURSE_IDS.map(cid => fetch(`/api/instructor/online-students?courseId=${cid}`).then(r => r.ok ? r.json() : { students: [] }))
        );
        const combined = allData.flatMap(d => d.students ?? []);
        const unique = Array.from(new Map(combined.map(s => [s.email, s])).values());
        setOnline(unique);
      } else {
        const r = await fetch(`/api/instructor/online-students?courseId=${course}`);
        if (r.ok) { const d = await r.json(); setOnline(d.students ?? []); }
      }
    } finally { setLoadingOnline(false); }
  }
  useEffect(() => { loadOnline(); const id = setInterval(loadOnline, 15000); return () => clearInterval(id); }, [course]);

  async function sendMessage() {
    if (!message.trim()) return;
    setSending(true);
    try {
      if (course === 'all') {
        await Promise.all(
          ALL_COURSE_IDS.map(cid => fetch('/api/instructor/send-message', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ courseId: cid, message: message.trim(), type }),
          }))
        );
      } else {
        await fetch('/api/instructor/send-message', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ courseId: course, message: message.trim(), type }),
        });
      }
      setMessage(''); setSent(true); setTimeout(() => setSent(false), 3000);
    } finally { setSending(false); }
  }

  async function wipeData() {
    if (!confirm('⚠️ This will permanently delete ALL student data (users, submissions, grades, enrollments). Instructor data is preserved. Are you sure?')) return;
    setWiping(true);
    try {
      const r = await fetch('/api/instructor/wipe-student-data', { method: 'POST' });
      const d = await r.json();
      if (d.success) {
        setWipeResult(`✅ Wiped: ${d.deleted.users} users, ${d.deleted.sessions} sessions, ${d.deleted.enrollments} enrollments, ${d.deleted.grades} grades, ${d.deleted.quizSubmissions} quiz submissions, ${d.deleted.assignmentSubmissions} assignment submissions`);
      } else { setWipeResult('❌ Error: ' + JSON.stringify(d)); }
    } catch (e: any) { setWipeResult('❌ Network error: ' + e.message); }
    finally { setWiping(false); }
  }

  return (
    <div className="space-y-8">
      {/* Online Students */}
      <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-slate-100">🟢 Online Students ({online.length})</h3>
          <button onClick={loadOnline} className="text-xs text-slate-400 hover:text-slate-200 transition-colors">Refresh</button>
        </div>
        {loadingOnline ? <p className="text-slate-500 text-sm">Loading…</p> :
          online.length === 0 ? <p className="text-slate-500 text-sm italic">No students currently online (active in last 90s)</p> :
          <div className="flex flex-wrap gap-2">
            {online.map(s => (
              <div key={s.email} className="flex items-center gap-2 px-3 py-1.5 bg-emerald-900/20 border border-emerald-700/30 rounded-xl text-sm">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-slate-200">{s.firstName} {s.lastName}</span>
              </div>
            ))}
          </div>
        }
      </div>

      {/* Send Message */}
      <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 space-y-4">
        <h3 className="font-bold text-slate-100">📢 Send Message</h3>
        <div className="flex gap-3">
          <button onClick={() => setType('live')} className={`px-4 py-2 rounded-xl text-sm font-medium border transition-colors ${type === 'live' ? 'bg-amber-600 border-amber-500 text-white' : 'bg-slate-700 border-slate-600 text-slate-400 hover:text-slate-200'}`}>
            🔴 Live Alert (expires in 5 min)
          </button>
          <button onClick={() => setType('page')} className={`px-4 py-2 rounded-xl text-sm font-medium border transition-colors ${type === 'page' ? 'bg-blue-600 border-blue-500 text-white' : 'bg-slate-700 border-slate-600 text-slate-400 hover:text-slate-200'}`}>
            📌 Page Message (persists 7 days)
          </button>
        </div>
        <p className="text-xs text-slate-500">
          {type === 'live' ? '⚡ Live alerts appear instantly as a toast notification for connected students.' : '📌 Page messages appear as a persistent banner until dismissed.'}
        </p>
        <textarea rows={3} value={message} onChange={e => setMessage(e.target.value)} placeholder="Type your message to students..." className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-slate-100 text-sm resize-y focus:outline-none focus:border-blue-500" />
        <button onClick={sendMessage} disabled={sending || !message.trim()} className="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-500 text-white rounded-xl text-sm font-medium transition-colors">
          {sending ? 'Sending…' : sent ? '✅ Sent!' : 'Send Message'}
        </button>
      </div>

      {/* Danger Zone — Data Wipe */}
      <div className="bg-red-950/20 border border-red-800/30 rounded-2xl p-6 space-y-4">
        <h3 className="font-bold text-red-400">⚠️ Danger Zone</h3>
        <p className="text-slate-400 text-sm">Wipe all student data (users, sessions, enrollments, grades, submissions). Instructor account and course content (quizzes, assignments, rubrics) are preserved. This cannot be undone.</p>
        <button onClick={wipeData} disabled={wiping} className="px-6 py-2.5 bg-red-700 hover:bg-red-600 disabled:bg-slate-700 text-white rounded-xl text-sm font-bold transition-colors">
          {wiping ? 'Wiping…' : '🗑 Wipe All Student Data'}
        </button>
        {wipeResult && <p className="text-sm text-slate-300 bg-slate-900/50 rounded-xl p-3 font-mono break-words">{wipeResult}</p>}
      </div>
    </div>
  );
}
