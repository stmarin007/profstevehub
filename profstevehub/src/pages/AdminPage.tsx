import { useState } from 'react';
import { ShieldCheck, Activity, Plus, RefreshCw, Trash2, Upload } from 'lucide-react';
import { cn } from '../lib';
import { useAuthStore } from '../store';
import ScheduleEditor from '../components/admin/ScheduleEditor';
import PointsManager from '../components/admin/PointsManager';
import AnnouncementEditor from '../components/admin/AnnouncementEditor';

type Tab = 'overview' | 'codes' | 'students' | 'schedule' | 'extra-points' | 'announcements' | 'content' | 'audit';
const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'codes', label: 'Enrollment Codes' },
  { id: 'students', label: 'Students' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'extra-points', label: 'Extra Points' },
  { id: 'announcements', label: 'Announcements' },
  { id: 'content', label: 'Content' },
  { id: 'audit', label: 'Audit Log' },
];

const MOCK_CODES = [
  { code: 'CYBR-4310-••••', status: 'active', expires: 'Sep 1, 2026', redeemedBy: 'psh-cy1-017' },
  { code: 'CYBR-F26B-••••', status: 'active', expires: 'Sep 1, 2026', redeemedBy: null },
  { code: 'CYBR-F26C-••••', status: 'active', expires: 'Sep 1, 2026', redeemedBy: null },
  { code: 'CYBR-F26D-••••', status: 'revoked', expires: 'Sep 1, 2026', redeemedBy: null },
  { code: 'CYBR-F26E-••••', status: 'expired', expires: 'Aug 1, 2026', redeemedBy: null },
];

const MOCK_STUDENTS = [
  { username: 'psh-cy1-017', status: 'active', enrolled: 'Aug 18, 2026', lastLogin: '1 hour ago' },
  { username: 'psh-cy1-003', status: 'active', enrolled: 'Aug 19, 2026', lastLogin: '3 hours ago' },
  { username: 'psh-cy1-021', status: 'active', enrolled: 'Aug 20, 2026', lastLogin: 'Yesterday' },
  { username: 'psh-cy1-009', status: 'disabled', enrolled: 'Aug 18, 2026', lastLogin: '5 days ago' },
  { username: 'psh-cy1-014', status: 'active', enrolled: 'Aug 21, 2026', lastLogin: 'Just now' },
];

const MOCK_AUDIT = [
  { id: 'ev1', action: 'Code generated', detail: '5 enrollment codes created for CYBR 4310 Fall 2026', by: 'psh-inst-001', time: '2 hours ago' },
  { id: 'ev2', action: 'Student enrolled', detail: 'psh-cy1-021 activated enrollment code', by: 'system', time: '4 hours ago' },
  { id: 'ev3', action: 'Announcement posted', detail: 'Quiz 1 rescheduled — warning importance', by: 'psh-inst-001', time: 'Yesterday' },
  { id: 'ev4', action: 'Code revoked', detail: 'CYBR-F26D-•••• revoked manually', by: 'psh-inst-001', time: 'Yesterday' },
  { id: 'ev5', action: 'Student disabled', detail: 'psh-cy1-009 account suspended', by: 'psh-inst-001', time: '3 days ago' },
];


const MOCK_CONTENT = [
  { name: 'Module_2_Slides.pdf', type: 'pdf', size: '2.4 MB', uploaded: '2 days ago' },
  { name: 'Lab_2.1_Instructions.pdf', type: 'pdf', size: '1.1 MB', uploaded: '3 days ago' },
  { name: 'Assignment_1_Template.docx', type: 'docx', size: '45 KB', uploaded: '5 days ago' },
];

function StatCard({ label, value, sub, color }: { label: string; value: string | number; sub?: string; color: string }) {
  return (
    <div className="rounded-xl bg-slate-800 border border-slate-700 p-4">
      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{label}</p>
      <p className={"text-3xl font-bold mt-1 " + color}>{value}</p>
      {sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}
    </div>
  );
}

function statusBadge(s: string) {
  const m: Record<string, string> = {
    active: 'bg-emerald-500/20 text-emerald-400',
    revoked: 'bg-red-500/20 text-red-400',
    expired: 'bg-slate-600/20 text-slate-500',
    disabled: 'bg-red-500/20 text-red-400',
  };
  return m[s] || 'bg-slate-700 text-slate-400';
}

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
          <p className="text-slate-400 text-sm">Instructor controls for CYBR 4310</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-800 border border-slate-700 rounded-xl p-1 flex-wrap">
        {TABS.map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)}
            className={cn('text-sm font-medium px-3 py-2 rounded-lg transition-colors',
              activeTab === tab.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-700')}>
            {tab.label}
          </button>
        ))}
      </div>

      {/* Overview */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard label="Enrolled" value={28} sub="students" color="text-blue-400" />
            <StatCard label="Pending Codes" value={3} sub="not redeemed" color="text-amber-400" />
            <StatCard label="Upcoming" value={2} sub="classes this week" color="text-cyan-400" />
            <StatCard label="Active Announcements" value={1} color="text-emerald-400" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-3">Recent Activity</h2>
            <div className="space-y-2">
              {MOCK_AUDIT.map(ev => (
                <div key={ev.id} className="rounded-xl bg-slate-800 border border-slate-700 p-4 flex items-start gap-3">
                  <Activity className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-slate-100 text-sm font-medium">{ev.action}</p>
                    <p className="text-slate-400 text-xs">{ev.detail}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-mono text-slate-500">{ev.by}</p>
                    <p className="text-xs text-slate-600">{ev.time}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Enrollment Codes */}
      {activeTab === 'codes' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors">
              <Plus className="w-4 h-4" />Generate New Codes
            </button>
          </div>
          <div className="rounded-xl bg-slate-800 border border-slate-700 overflow-hidden">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-slate-700">
                {['Code', 'Status', 'Expires', 'Redeemed By', 'Actions'].map(h => (
                  <th key={h} className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-4 py-3">{h}</th>
                ))}
              </tr></thead>
              <tbody className="divide-y divide-slate-700/50">
                {MOCK_CODES.map((c, i) => (
                  <tr key={i} className="hover:bg-slate-700/30">
                    <td className="px-4 py-3 font-mono text-cyan-400 text-xs">{c.code}</td>
                    <td className="px-4 py-3"><span className={"text-xs px-2 py-0.5 rounded-full font-medium " + statusBadge(c.status)}>{c.status}</span></td>
                    <td className="px-4 py-3 text-slate-400 text-xs">{c.expires}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-400">{c.redeemedBy || <span className="text-slate-600">—</span>}</td>
                    <td className="px-4 py-3">
                      <button className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1">
                        <Trash2 className="w-3 h-3" />Revoke
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Students */}
      {activeTab === 'students' && (
        <div className="rounded-xl bg-slate-800 border border-slate-700 overflow-hidden">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-slate-700">
              {['Username', 'Status', 'Enrolled', 'Last Login', 'Actions'].map(h => (
                <th key={h} className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-4 py-3">{h}</th>
              ))}
            </tr></thead>
            <tbody className="divide-y divide-slate-700/50">
              {MOCK_STUDENTS.map((s, i) => (
                <tr key={i} className="hover:bg-slate-700/30">
                  <td className="px-4 py-3 font-mono text-cyan-400 text-xs">{s.username}</td>
                  <td className="px-4 py-3"><span className={"text-xs px-2 py-0.5 rounded-full font-medium " + statusBadge(s.status)}>{s.status}</span></td>
                  <td className="px-4 py-3 text-slate-400 text-xs">{s.enrolled}</td>
                  <td className="px-4 py-3 text-slate-400 text-xs">{s.lastLogin}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <button className="text-xs text-amber-400 hover:text-amber-300 flex items-center gap-1"><RefreshCw className="w-3 h-3" />Reset</button>
                      <button className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1"><Trash2 className="w-3 h-3" />Disable</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Schedule */}
      {activeTab === 'schedule' && (
        <ScheduleEditor />
      )}

      {/* Extra Points */}
      {activeTab === 'extra-points' && (
        <PointsManager />
      )}

      {/* Announcements */}
      {activeTab === 'announcements' && (
        <AnnouncementEditor />
      )}

      {/* Content */}
      {activeTab === 'content' && (
        <div className="space-y-4">
          <div className="rounded-xl border-2 border-dashed border-slate-700 hover:border-slate-500 p-8 flex flex-col items-center gap-3 transition-colors cursor-pointer">
            <Upload className="w-8 h-8 text-slate-500" />
            <p className="text-slate-400 font-medium text-sm">Drop files here or click to upload</p>
            <p className="text-slate-600 text-xs">PDF, DOCX, PPTX — max 50 MB</p>
          </div>
          <div className="rounded-xl bg-slate-800 border border-slate-700 overflow-hidden">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-slate-700">
                {['File', 'Type', 'Size', 'Uploaded', 'Actions'].map(h => (
                  <th key={h} className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-4 py-3">{h}</th>
                ))}
              </tr></thead>
              <tbody className="divide-y divide-slate-700/50">
                {MOCK_CONTENT.map((f, i) => (
                  <tr key={i} className="hover:bg-slate-700/30">
                    <td className="px-4 py-3 text-slate-200 text-sm font-medium">{f.name}</td>
                    <td className="px-4 py-3"><span className="text-xs bg-slate-700 text-slate-400 px-2 py-0.5 rounded">{f.type}</span></td>
                    <td className="px-4 py-3 text-slate-400 text-xs">{f.size}</td>
                    <td className="px-4 py-3 text-slate-400 text-xs">{f.uploaded}</td>
                    <td className="px-4 py-3">
                      <button className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1"><Trash2 className="w-3 h-3" />Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Audit Log */}
      {activeTab === 'audit' && (
        <div className="rounded-xl bg-slate-800 border border-slate-700 overflow-hidden">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-slate-700">
              {['Action', 'Detail', 'By', 'Time'].map(h => (
                <th key={h} className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-4 py-3">{h}</th>
              ))}
            </tr></thead>
            <tbody className="divide-y divide-slate-700/50">
              {MOCK_AUDIT.map(ev => (
                <tr key={ev.id} className="hover:bg-slate-700/30">
                  <td className="px-4 py-3 text-slate-200 text-sm font-medium whitespace-nowrap">{ev.action}</td>
                  <td className="px-4 py-3 text-slate-400 text-xs">{ev.detail}</td>
                  <td className="px-4 py-3 font-mono text-xs text-cyan-400">{ev.by}</td>
                  <td className="px-4 py-3 text-slate-500 text-xs whitespace-nowrap">{ev.time}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
