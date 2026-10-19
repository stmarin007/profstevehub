import { useEffect, useState } from 'react';
import { Plus, Copy, Check, RefreshCw, Clock, UserCheck, AlertTriangle } from 'lucide-react';

interface Code {
  rowKey: string;
  courseId: string;
  courseName: string;
  used: boolean;
  usedBy?: string;
  expiresAt: string;
  createdAt: string;
}

const COURSES = [
  { id: 'sec-cy1-f26', label: 'CYBR 4310 — Penetration Testing' },
  { id: 'sec-ns1-f26', label: 'ITSY 2301 — Firewalls and Network Security' },
  { id: 'sec-os1-f26', label: 'ITSY 1300 — OSINT and Introductory Security Analysis' },
];

function codeStatus(code: Code): 'used' | 'expired' | 'active' {
  if (code.used) return 'used';
  if (new Date(code.expiresAt) < new Date()) return 'expired';
  return 'active';
}

function daysLeft(expiresAt: string): number {
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 86400000));
}

const STATUS_STYLES = {
  active:  'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  used:    'bg-slate-500/20 text-slate-400 border-slate-500/30',
  expired: 'bg-red-500/20 text-red-400 border-red-500/30',
};

export default function CodesPage() {
  const [codes, setCodes]         = useState<Code[]>([]);
  const [loading, setLoading]     = useState(true);
  const [generating, setGenerating] = useState<string | null>(null);
  const [copied, setCopied]       = useState<string | null>(null);
  const [filter, setFilter]       = useState<string>('all');

  async function fetchCodes() {
    setLoading(true);
    try {
      const res = await fetch('/api/instructor/codes');
      if (res.ok) setCodes(await res.json());
    } finally { setLoading(false); }
  }

  useEffect(() => { fetchCodes(); }, []);

  async function generateCode(courseId: string) {
    setGenerating(courseId);
    try {
      const res = await fetch('/api/instructor/codes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId }),
      });
      if (res.ok) {
        const newCode: Code = await res.json();
        setCodes((prev) => [newCode, ...prev]);
      }
    } finally { setGenerating(null); }
  }

  async function copyCode(code: string) {
    await navigator.clipboard.writeText(code);
    setCopied(code);
    setTimeout(() => setCopied(null), 2000);
  }

  const filtered = filter === 'all' ? codes : codes.filter((c) => c.courseId === filter);
  const active   = codes.filter((c) => codeStatus(c) === 'active').length;
  const used     = codes.filter((c) => codeStatus(c) === 'used').length;

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Enrollment Codes</h1>
          <p className="text-sm text-slate-400 mt-1">
            Generate single-use codes for students to create their accounts. Codes expire in <strong className="text-slate-300">7 days</strong>.
          </p>
        </div>
        <button onClick={fetchCodes} className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 mb-6">
        <div className="bg-slate-800 rounded-xl border border-slate-700 p-4">
          <p className="text-xs text-slate-400 mb-1">Active Codes</p>
          <p className="text-2xl font-bold text-emerald-400">{active}</p>
        </div>
        <div className="bg-slate-800 rounded-xl border border-slate-700 p-4">
          <p className="text-xs text-slate-400 mb-1">Students Enrolled</p>
          <p className="text-2xl font-bold text-blue-400">{used}</p>
        </div>
      </div>

      {/* Generate buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
        {COURSES.map((course) => (
          <button
            key={course.id}
            onClick={() => generateCode(course.id)}
            disabled={generating === course.id}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-60 disabled:cursor-not-allowed text-white font-medium rounded-xl px-4 py-3 transition-colors text-sm"
          >
            {generating === course.id
              ? <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
              : <Plus className="w-4 h-4 shrink-0" />}
            <span className="truncate">Generate Code — {course.label.split('—')[0].trim()}</span>
          </button>
        ))}
      </div>

      {/* Filter */}
      <div className="flex gap-2 mb-4 flex-wrap">
        {[{ id: 'all', label: 'All Courses' }, ...COURSES.map(c => ({ id: c.id, label: c.label.split('—')[0].trim() }))].map((f) => (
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

      {/* Codes table */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-slate-500">
          <RefreshCw className="w-5 h-5 animate-spin mr-2" /> Loading codes…
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-slate-500">
          <p className="text-sm">No codes yet. Click a button above to generate one.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((code) => {
            const status = codeStatus(code);
            const days   = daysLeft(code.expiresAt);
            return (
              <div key={code.rowKey}
                className="bg-slate-800 border border-slate-700 rounded-xl p-4 flex items-center gap-4">
                {/* Code + copy */}
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <code className="font-mono text-sm font-bold text-slate-100 tracking-widest bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-600 shrink-0">
                    {code.rowKey}
                  </code>
                  {status === 'active' && (
                    <button onClick={() => copyCode(code.rowKey)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors">
                      {copied === code.rowKey
                        ? <Check className="w-4 h-4 text-emerald-400" />
                        : <Copy className="w-4 h-4" />}
                    </button>
                  )}
                </div>

                {/* Course badge */}
                <span className="hidden sm:block text-xs text-slate-400 shrink-0">
                  {code.courseName.split('—')[0].trim()}
                </span>

                {/* Status */}
                <span className={`text-xs font-medium px-2 py-1 rounded-full border shrink-0 ${STATUS_STYLES[status]}`}>
                  {status === 'active' ? 'Active' : status === 'used' ? 'Used' : 'Expired'}
                </span>

                {/* Info */}
                <div className="text-xs text-slate-500 shrink-0 hidden md:flex items-center gap-1">
                  {status === 'active' && <><Clock className="w-3.5 h-3.5" />{days}d left</>}
                  {status === 'used'   && <><UserCheck className="w-3.5 h-3.5" />Used</>}
                  {status === 'expired' && <><AlertTriangle className="w-3.5 h-3.5" />Expired</>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
