import { useState, useEffect, useCallback, useMemo } from 'react';
import { ShieldCheck, Plus, RefreshCw, Upload, Copy, Check, KeyRound, Users, Trash2 } from 'lucide-react';
import { cn } from '../lib';
import { useAuthStore } from '../store';
import ScheduleEditor from '../components/admin/ScheduleEditor';
import PointsManager from '../components/admin/PointsManager';
import AnnouncementEditor from '../components/admin/AnnouncementEditor';

type Tab = 'overview' | 'codes' | 'students' | 'schedule' | 'extra-points' | 'announcements' | 'content' | 'audit' | 'grades' | 'quizzes';
const TABS: { id: Tab; label: string }[] = [
  { id: 'overview',      label: 'Overview' },
  { id: 'codes',         label: 'Enrollment Codes' },
  { id: 'students',      label: 'Students' },
  { id: 'schedule',      label: 'Schedule' },
  { id: 'extra-points',  label: 'Extra Points' },
  { id: 'announcements', label: 'Announcements' },
  { id: 'content',       label: 'Content' },
  { id: 'grades',        label: 'Grades' },
  { id: 'quizzes',       label: 'Quizzes' },
];

const COURSES = [
  { id: 'sec-cy1-f26', label: 'CYBR 4310 — Penetration Testing' },
  { id: 'sec-ns1-f26', label: 'ITSY 2301 — Firewalls and Network Security' },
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

// ── Enrollment Codes Tab ─────────────────────────────────────────────────────
function CodesTab() {
  const [codes, setCodes]           = useState<Code[]>([]);
  const [students, setStudents]     = useState<Student[]>([]);
  const [loading, setLoading]       = useState(true);
  const [generating, setGenerating] = useState<string | null>(null);
  const [copied, setCopied]         = useState<string | null>(null);
  const [filter, setFilter]         = useState('all');
  const [showPicker, setShowPicker] = useState(false);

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

        <div className="flex items-center gap-2 relative">
          <button onClick={load} className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {/* Generate dropdown */}
          <div className="relative">
            <button
              onClick={() => setShowPicker((v) => !v)}
              disabled={generating !== null}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white transition-colors"
            >
              {generating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Generate New Code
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

      {loading ? (
        <div className="flex items-center justify-center py-12 text-slate-500">
          <RefreshCw className="w-5 h-5 animate-spin mr-2" /> Loading…
        </div>
      ) : grouped.length === 0 ? (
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
                    {s.courses.map((c) => (
                      <span key={c.courseId}
                        className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-slate-700 text-slate-300 border border-slate-600">
                        {c.courseName?.split('—')[0]?.trim() ?? c.courseId}
                        <span className="text-slate-500">· {new Date(c.enrolledAt).toLocaleDateString()}</span>
                      </span>
                    ))}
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
    </div>
  );
}

// ── Overview Tab ─────────────────────────────────────────────────────────────
function OverviewTab() {
  const [stats, setStats] = useState({ enrolled: 0, activeCodes: 0 });

  useEffect(() => {
    Promise.all([
      fetch('/api/instructor/students').then(r => r.ok ? r.json() : []),
      fetch('/api/instructor/codes').then(r => r.ok ? r.json() : []),
    ]).then(([students, codes]: [Student[], Code[]]) => {
      const activeCodes = codes.filter(c => !c.used && new Date(c.expiresAt) > new Date()).length;
      setStats({ enrolled: students.length, activeCodes });
    }).catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <StatCard label="Enrolled" value={stats.enrolled} sub="students total" color="text-blue-400" />
        <StatCard label="Active Codes" value={stats.activeCodes} sub="not yet redeemed" color="text-amber-400" />
        <StatCard label="Courses" value={2} sub="CYBR 4310 · ITSY 2301" color="text-cyan-400" />
      </div>
      <div className="rounded-xl bg-slate-800 border border-slate-700 p-6 text-center text-slate-500 text-sm">
        Use the tabs above to manage enrollment codes, view students, post announcements, and award extra points.
      </div>
    </div>
  );
}

// ── Main AdminPage ────────────────────────────────────────────────────────────
export default function AdminPage() {
  const { user } = useAuthStore();
  const [activeTab, setActiveTab] = useState<Tab>('overview');

  if (user?.role !== 'instructor') {
    return (
      <div className="p-8 text-center">
        <ShieldCheck className="w-12 h-12 text-red-400 mx-auto mb-4" />
        <p className="text-slate-400">Access denied. Instructor role required.</p>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-5xl">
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
      {activeTab === 'content'       && (
        <div className="rounded-xl border-2 border-dashed border-slate-700 p-12 flex flex-col items-center gap-3">
          <Upload className="w-8 h-8 text-slate-500" />
          <p className="text-slate-400 font-medium text-sm">File upload coming soon</p>
          <p className="text-slate-600 text-xs">PDF, DOCX, PPTX — max 50 MB</p>
        </div>
      )}
    </div>
  );
}
