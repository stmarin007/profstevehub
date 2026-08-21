import { useState, useMemo } from 'react';
import { CalendarDays, MapPin, Clock, BookOpen, FlaskConical, Pencil, X, Check, ChevronDown, ChevronUp, Wifi, Users } from 'lucide-react';
import { useAuthStore } from '../store';
import { cn } from '../lib';

// ── Types ─────────────────────────────────────────────────────────────────
type Format = 'in-person' | 'virtual' | 'hybrid';

interface Session {
  id: string;
  sessionNumber: number;
  weekNumber: number;
  date: Date;
  startTime: string;
  endTime: string;
  format: Format;
  location: string;
  chapters: number[];
  chapterTitles: string[];
  topics: string[];
  lab: string;
  prerequisites: string;
  notes: string;
  isFinals: boolean;
}

// ── Course data ────────────────────────────────────────────────────────────
const CYBR_CHAPTERS = [
  'Introduction to Penetration Testing',
  'Planning & Scoping',
  'Passive Reconnaissance',
  'Active Reconnaissance',
  'Vulnerability Scanning',
  'Credential Attacks',
  'Web Application Attacks',
  'Network Attacks',
  'Wireless Attacks',
  'Application & Cloud Attacks',
  'Post-Exploitation & Lateral Movement',
  'Specialized Systems',
  'Scripting & Code Analysis',
  'Reporting & Communication',
  'Capstone Project',
];

const ITSY_CHAPTERS = [
  'Introduction to Network Security',
  'Firewalls',
  'Packet Filtering',
  'Network Address Translation (NAT)',
  'Proxy Servers',
  'Bastion Hosts & Screened Subnets',
  'Virtual Private Networks (VPNs)',
  'Encryption & Authentication',
  'Intrusion Detection Systems (IDS)',
  'Public Key Infrastructure (PKI)',
  'Network Monitoring & Analysis',
  'Incident Response',
  'Security Policies & Procedures',
  'Emerging Threats & Trends',
];

const CYBR_TOPICS: string[][] = [
  ['What is pen testing?', 'Methodologies overview', 'Legal & ethical foundations'],
  ['Engagement scoping', 'Rules of engagement', 'Threat modeling basics'],
  ['OSINT techniques', 'Maltego & Recon-ng', 'Passive footprinting'],
  ['Active scanning with Nmap', 'Service enumeration', 'Banner grabbing'],
  ['Vulnerability scanners (Nessus, OpenVAS)', 'CVE & CVSS scoring', 'False positive analysis'],
  ['Password attacks', 'Hash cracking with Hashcat/John', 'Credential stuffing'],
  ['OWASP Top 10', 'SQL injection & XSS', 'Burp Suite basics'],
  ['Man-in-the-middle attacks', 'Packet sniffing', 'ARP poisoning'],
  ['WPA2 cracking', 'Evil twin attacks', 'Wireless scanning tools'],
  ['API vulnerabilities', 'Cloud misconfigurations', 'Container security'],
  ['Pivoting & tunneling', 'Persistence mechanisms', 'Lateral movement with Metasploit'],
  ['IoT & OT security', 'SCADA vulnerabilities', 'Mobile attack surface'],
  ['Bash & Python scripting', 'Custom exploit development', 'Code review basics'],
  ['Pentest report writing', 'Executive vs technical summaries', 'Remediation recommendations'],
  ['Capstone review', 'Final project presentations', 'Course wrap-up'],
];

const ITSY_TOPICS: string[][] = [
  ['CIA triad', 'Threat landscape overview', 'Security frameworks'],
  ['Firewall types & architectures', 'Stateful vs stateless inspection', 'Firewall rule design'],
  ['Packet filtering rules', 'ACLs', 'Filtering at OSI layers'],
  ['NAT fundamentals', 'PAT vs NAT', 'NAT traversal challenges'],
  ['Forward vs reverse proxies', 'Web proxy configurations', 'Content filtering'],
  ['DMZ architecture', 'Bastion host hardening', 'Screened subnet design'],
  ['VPN protocols (IPSec, SSL/TLS)', 'Site-to-site vs remote access', 'Split tunneling'],
  ['Symmetric & asymmetric encryption', 'Digital certificates', 'Authentication protocols'],
  ['IDS vs IPS', 'Signature vs anomaly detection', 'Alert tuning'],
  ['PKI components', 'Certificate lifecycle', 'CA trust chains'],
  ['Network traffic analysis', 'SIEM basics', 'Log management'],
  ['Incident response lifecycle', 'Containment strategies', 'Evidence handling'],
  ['Security policy development', 'Risk management', 'Compliance frameworks'],
  ['Zero Trust architecture', 'AI in cybersecurity', 'Emerging threat vectors'],
];

const CYBR_LABS = [
  'Lab 1 — Kali Linux environment setup',
  'Lab 2 — Scope document & ROE exercise',
  'Lab 3 — Passive OSINT with Maltego',
  'Lab 4 — Nmap deep dive & enumeration',
  'Lab 5 — Vulnerability scanning with Nessus',
  'Lab 6 — Password cracking with Hashcat',
  'Lab 7 — Web app testing with Burp Suite',
  'Lab 8 — Network sniffing with Wireshark',
  'Lab 9 — Wireless capture & WPA2 cracking',
  'Lab 10 — Cloud misconfig hunting',
  'Lab 11 — Metasploit & post-exploitation',
  'Lab 12 — IoT vulnerability analysis',
  'Lab 13 — Custom Python exploit script',
  'Lab 14 — Draft pentest report review',
  'No lab — Capstone presentations',
];

const ITSY_LABS = [
  'Lab 1 — Security posture assessment',
  'Lab 2 — Firewall rule configuration',
  'Lab 3 — ACL implementation exercise',
  'Lab 4 — NAT lab in GNS3/Packet Tracer',
  'Lab 5 — Squid proxy setup',
  'Lab 6 — DMZ design exercise',
  'Lab 7 — OpenVPN site-to-site setup',
  'Lab 8 — Certificate authority lab',
  'Lab 9 — Snort IDS configuration',
  'Lab 10 — PKI certificate signing',
  'Lab 11 — Wireshark traffic analysis',
  'Lab 12 — IR tabletop exercise',
  'Lab 13 — Security policy drafting',
  'Lab 14 — Threat modeling exercise',
];

// ── Session generators ─────────────────────────────────────────────────────
function generateCYBR(): Session[] {
  // Saturdays Aug 29 – Dec 12, 2026
  const start = new Date(2026, 7, 29); // Aug 29
  const sessions: Session[] = [];
  for (let i = 0; i < 15; i++) {
    const date = new Date(start);
    date.setDate(start.getDate() + i * 7);
    const chapIdx = i; // one chapter per week
    sessions.push({
      id: `cy-${i + 1}`,
      sessionNumber: i + 1,
      weekNumber: i + 1,
      date,
      startTime: '1:00 PM',
      endTime: '5:50 PM',
      format: 'in-person',
      location: 'Collin College — Room TBD',
      chapters: [chapIdx + 1],
      chapterTitles: [CYBR_CHAPTERS[chapIdx]],
      topics: CYBR_TOPICS[chapIdx] || [],
      lab: CYBR_LABS[chapIdx] || '',
      prerequisites: i === 0 ? 'Install Kali Linux before first class' : `Read Chapter ${chapIdx + 1} before class`,
      notes: '',
      isFinals: i === 14,
    });
  }
  // Week 16 — capstone + final
  const finalDate = new Date(2026, 11, 12); // Dec 12
  sessions.push({
    id: 'cy-16',
    sessionNumber: 16,
    weekNumber: 16,
    date: finalDate,
    startTime: '1:00 PM',
    endTime: '5:50 PM',
    format: 'in-person',
    location: 'Collin College — Room TBD',
    chapters: [15],
    chapterTitles: ['Capstone Project — Final Presentations'],
    topics: ['Final project presentations', 'Peer review', 'Course wrap-up & Q&A'],
    lab: 'No lab — Capstone presentations',
    prerequisites: 'Submit final report before class',
    notes: '🎓 Finals week',
    isFinals: true,
  });
  return sessions;
}

function generateITSY(): Session[] {
  // Tue+Thu Aug 25 – Oct 15, 2026
  // hybrid pattern by week: 1=in-person, 2=in-person, 3=virtual, 4=in-person, 5=virtual, 6=in-person, 7=virtual, 8=in-person
  const weekFormats: Format[] = ['in-person', 'in-person', 'virtual', 'in-person', 'virtual', 'in-person', 'virtual', 'in-person'];
  const sessions: Session[] = [];
  let sessionNum = 0;
  let chapIdx = 0;
  for (let week = 0; week < 8; week++) {
    const fmt = weekFormats[week];
    const loc = fmt === 'virtual' ? 'Microsoft Teams' : 'Collin College — Room TBD';
    // Tuesday
    const tue = new Date(2026, 7, 25); // Aug 25 = Tuesday
    tue.setDate(tue.getDate() + week * 7);
    // Thursday
    const thu = new Date(tue);
    thu.setDate(tue.getDate() + 2);

    [tue, thu].forEach((date, dayIdx) => {
      if (chapIdx >= ITSY_CHAPTERS.length) return;
      sessionNum++;
      sessions.push({
        id: `ns-${sessionNum}`,
        sessionNumber: sessionNum,
        weekNumber: week + 1,
        date,
        startTime: '6:00 PM',
        endTime: '8:50 PM',
        format: fmt,
        location: loc,
        chapters: [chapIdx + 1],
        chapterTitles: [ITSY_CHAPTERS[chapIdx]],
        topics: ITSY_TOPICS[chapIdx] || [],
        lab: ITSY_LABS[chapIdx] || '',
        prerequisites: chapIdx === 0 ? 'Review networking fundamentals before class' : `Read Chapter ${chapIdx + 1} before class`,
        notes: week === 7 ? '🎓 Finals week' : '',
        isFinals: week === 7 && dayIdx === 1,
      });
      chapIdx++;
    });
  }
  return sessions;
}

// ── UI helpers ─────────────────────────────────────────────────────────────
const FORMAT_CONFIG: Record<Format, { label: string; cls: string; icon: React.ReactNode }> = {
  'in-person': {
    label: 'In-Person',
    cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    icon: <Users className="w-3 h-3" />,
  },
  'virtual': {
    label: 'Virtual (Teams)',
    cls: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
    icon: <Wifi className="w-3 h-3" />,
  },
  'hybrid': {
    label: 'Hybrid',
    cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    icon: <Users className="w-3 h-3" />,
  },
};

function fmtDate(d: Date) {
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
}

function isUpcoming(d: Date) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const sessionDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return sessionDay >= today;
}

function isPast(d: Date) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const sessionDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return sessionDay < today;
}

// ── Session Card ───────────────────────────────────────────────────────────
interface CardProps {
  session: Session;
  isNext: boolean;
  isInstructor: boolean;
  onEdit: (s: Session) => void;
}

function SessionCard({ session: s, isNext, isInstructor, onEdit }: CardProps) {
  const [expanded, setExpanded] = useState(isNext);
  const fmt = FORMAT_CONFIG[s.format];
  const past = isPast(s.date);

  return (
    <div className={cn(
      'rounded-2xl border transition-all',
      isNext ? 'border-blue-500/50 bg-blue-500/5 shadow-lg shadow-blue-500/10' : 'border-slate-700 bg-slate-800',
      past && 'opacity-55',
    )}>
      {/* Header row */}
      <button
        onClick={() => setExpanded((e) => !e)}
        className="w-full flex items-center gap-3 p-4 text-left"
      >
        {/* Session number bubble */}
        <div className={cn(
          'w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 border',
          isNext ? 'bg-blue-600 border-blue-500 text-white' : past ? 'bg-slate-700 border-slate-600 text-slate-400' : 'bg-slate-700 border-slate-600 text-slate-200',
        )}>
          {s.sessionNumber}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-sm font-semibold text-slate-100 truncate">
              {s.chapters.map((n, i) => `Ch. ${n}: ${s.chapterTitles[i]}`).join(' + ')}
            </p>
            {isNext && <span className="text-xs font-bold text-blue-400 bg-blue-500/20 border border-blue-500/30 px-1.5 py-0.5 rounded-full shrink-0">Next Class</span>}
            {s.isFinals && <span className="text-xs font-bold text-purple-400 bg-purple-500/20 border border-purple-500/30 px-1.5 py-0.5 rounded-full shrink-0">🎓 Finals</span>}
          </div>
          <div className="flex items-center gap-3 mt-1 flex-wrap">
            <span className="text-xs text-slate-400 flex items-center gap-1">
              <CalendarDays className="w-3 h-3" />{fmtDate(s.date)}
            </span>
            <span className="text-xs text-slate-400 flex items-center gap-1">
              <Clock className="w-3 h-3" />{s.startTime} – {s.endTime}
            </span>
            <span className={cn('text-xs font-medium flex items-center gap-1 px-1.5 py-0.5 rounded-full border', fmt.cls)}>
              {fmt.icon}{fmt.label}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isInstructor && (
            <button
              onClick={(e) => { e.stopPropagation(); onEdit(s); }}
              className="p-1.5 rounded-lg text-slate-500 hover:text-blue-400 hover:bg-blue-500/10 transition-colors"
              title="Edit session"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}
          {expanded ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
        </div>
      </button>

      {/* Expanded detail */}
      {expanded && (
        <div className="px-4 pb-4 pt-0 grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-slate-700/50">
          <div className="pt-3">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Topics Covered</p>
            <ul className="space-y-1">
              {s.topics.map((t, i) => (
                <li key={i} className="text-xs text-slate-300 flex items-start gap-1.5">
                  <span className="text-blue-500 mt-0.5 shrink-0">•</span>{t}
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-3 space-y-3">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Lab</p>
              <p className="text-xs text-slate-300 flex items-center gap-1.5">
                <FlaskConical className="w-3.5 h-3.5 text-cyan-400 shrink-0" />{s.lab}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Prerequisites</p>
              <p className="text-xs text-slate-300 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-amber-400 shrink-0" />{s.prerequisites}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Location</p>
              <p className="text-xs text-slate-300 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />{s.location}
              </p>
            </div>
            {s.notes && (
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Notes</p>
                <p className="text-xs text-amber-300">{s.notes}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Edit Modal ─────────────────────────────────────────────────────────────
interface EditModalProps {
  session: Session;
  onSave: (patch: Partial<Session>) => void;
  onCancel: () => void;
}

function EditModal({ session: s, onSave, onCancel }: EditModalProps) {
  const [chapterTitles, setChapterTitles] = useState(s.chapterTitles.join('\n'));
  const [topics, setTopics] = useState(s.topics.join('\n'));
  const [lab, setLab] = useState(s.lab);
  const [prerequisites, setPrerequisites] = useState(s.prerequisites);
  const [format, setFormat] = useState<Format>(s.format);
  const [notes, setNotes] = useState(s.notes);

  const handleSave = () => {
    onSave({
      chapterTitles: chapterTitles.split('\n').filter(Boolean),
      topics: topics.split('\n').filter(Boolean),
      lab, prerequisites, format, notes,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative bg-slate-900 border border-blue-500/30 rounded-2xl p-5 w-full max-w-lg shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <p className="font-semibold text-slate-100">Edit Session #{s.sessionNumber}</p>
          <button onClick={onCancel} className="text-slate-400 hover:text-slate-200"><X className="w-5 h-5" /></button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Chapter Title(s) <span className="text-slate-600">(one per line)</span></label>
            <textarea rows={2} value={chapterTitles} onChange={(e) => setChapterTitles(e.target.value)}
              className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-blue-500 resize-none" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Topics <span className="text-slate-600">(one per line)</span></label>
            <textarea rows={3} value={topics} onChange={(e) => setTopics(e.target.value)}
              className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-blue-500 resize-none" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Lab</label>
            <input type="text" value={lab} onChange={(e) => setLab(e.target.value)}
              className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-blue-500" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Prerequisites</label>
            <input type="text" value={prerequisites} onChange={(e) => setPrerequisites(e.target.value)}
              className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-blue-500" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Format</label>
            <select value={format} onChange={(e) => setFormat(e.target.value as Format)}
              className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-blue-500">
              <option value="in-person">In-Person</option>
              <option value="virtual">Virtual (Teams)</option>
              <option value="hybrid">Hybrid</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Notes</label>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note shown to students"
              className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-blue-500" />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onCancel} className="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm">Cancel</button>
          <button onClick={handleSave} className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold">
            <Check className="w-4 h-4" /> Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────
type CourseKey = 'cy4310' | 'itsy2301';

export default function CalendarPage() {
  const { user, activeSection } = useAuthStore();
  const isInstructor = user?.role === 'instructor';

  // Default tab: show the student's active course, or CYBR for instructor
  const defaultCourse: CourseKey = activeSection?.courseCode === 'ITSY 2301' ? 'itsy2301' : 'cy4310';
  const [activeCourse, setActiveCourse] = useState<CourseKey>(defaultCourse);

  const cybrSessions = useMemo(() => generateCYBR(), []);
  const itsySessions = useMemo(() => generateITSY(), []);

  const [cybrEdits, setCybrEdits] = useState<Record<string, Partial<Session>>>({});
  const [itysEdits, setItysEdits] = useState<Record<string, Partial<Session>>>({});

  const [editingId, setEditingId] = useState<string | null>(null);

  const rawSessions = activeCourse === 'cy4310' ? cybrSessions : itsySessions;
  const edits = activeCourse === 'cy4310' ? cybrEdits : itysEdits;
  const setEdits = activeCourse === 'cy4310' ? setCybrEdits : setItysEdits;

  const sessions: Session[] = rawSessions.map((s) => ({ ...s, ...(edits[s.id] ?? {}) }));

  // Find next upcoming session
  const nextSession = sessions.find((s) => isUpcoming(s.date));
  const pastCount = sessions.filter((s) => isPast(s.date)).length;
  const upcomingCount = sessions.filter((s) => isUpcoming(s.date)).length;
  const inPersonCount = sessions.filter((s) => s.format === 'in-person').length;
  const virtualCount = sessions.filter((s) => s.format === 'virtual').length;

  const courseInfo = activeCourse === 'cy4310'
    ? { code: 'CYBR 4310', crn: '16827', title: 'Penetration Testing', fmt: 'face-to-face' as const, days: 'Saturdays', time: '1:00 PM – 5:50 PM', start: 'Aug 29, 2026', end: 'Dec 12, 2026', weeks: 16 }
    : { code: 'ITSY 2301', crn: '16826', title: 'Firewalls and Network Security', fmt: 'hybrid' as const, days: 'Tuesdays & Thursdays', time: '6:00 PM – 8:50 PM', start: 'Aug 25, 2026', end: 'Oct 15, 2026', weeks: 8 };

  const fmtBadge = FORMAT_CONFIG[activeCourse === 'cy4310' ? 'in-person' : 'hybrid'];

  // Group sessions by week
  const byWeek: Record<number, Session[]> = {};
  sessions.forEach((s) => {
    if (!byWeek[s.weekNumber]) byWeek[s.weekNumber] = [];
    byWeek[s.weekNumber].push(s);
  });

  const editingSession = editingId ? sessions.find((s) => s.id === editingId) : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
          <CalendarDays className="w-6 h-6 text-blue-400" />
          Class Calendar
        </h1>
        <p className="text-sm text-slate-400 mt-1">Full session schedule with topics, labs, and attendance details.</p>
      </div>

      {/* Course tabs */}
      <div className="flex gap-2 flex-wrap">
        {(['cy4310', 'itsy2301'] as CourseKey[]).map((key) => {
          const label = key === 'cy4310' ? 'CYBR 4310 — Penetration Testing' : 'ITSY 2301 — Firewalls & Network Security';
          // For students, only show their enrolled courses
          if (!isInstructor && activeSection?.courseCode === 'CYBR 4310' && key === 'itsy2301') return null;
          if (!isInstructor && activeSection?.courseCode === 'ITSY 2301' && key === 'cy4310') return null;
          return (
            <button key={key} onClick={() => setActiveCourse(key)}
              className={cn('px-4 py-2 rounded-xl text-sm font-medium border transition-colors',
                activeCourse === key
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-blue-500/50'
              )}>
              {label}
            </button>
          );
        })}
      </div>

      {/* Course info banner */}
      <div className="bg-slate-800 rounded-2xl border border-slate-700 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className="text-xs font-bold text-blue-400 bg-blue-500/20 border border-blue-500/30 px-2 py-0.5 rounded-full">{courseInfo.code}</span>
              <span className={cn('text-xs font-medium flex items-center gap-1 px-1.5 py-0.5 rounded-full border', fmtBadge.cls)}>
                {fmtBadge.icon}{fmtBadge.label}
              </span>
              <span className="text-xs text-slate-500">CRN {courseInfo.crn}</span>
            </div>
            <h2 className="text-lg font-bold text-slate-100">{courseInfo.title}</h2>
            <div className="flex flex-wrap gap-4 mt-2 text-xs text-slate-400">
              <span className="flex items-center gap-1.5"><CalendarDays className="w-3.5 h-3.5" />{courseInfo.days}</span>
              <span className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" />{courseInfo.time}</span>
              <span>{courseInfo.start} – {courseInfo.end} · {courseInfo.weeks} weeks</span>
            </div>
          </div>
          {/* Legend */}
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="flex items-center gap-1 bg-emerald-500/10 text-emerald-400 px-2 py-1 rounded-lg border border-emerald-500/20">
              <Users className="w-3 h-3" /> In-Person
            </span>
            <span className="flex items-center gap-1 bg-blue-500/10 text-blue-400 px-2 py-1 rounded-lg border border-blue-500/20">
              <Wifi className="w-3 h-3" /> Virtual
            </span>
          </div>
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t border-slate-700">
          {[
            { label: 'Total Sessions', value: sessions.length },
            { label: 'Completed',      value: pastCount },
            { label: 'Remaining',      value: upcomingCount },
            { label: activeCourse === 'itsy2301' ? 'Virtual Sessions' : 'In-Person Sessions',
              value: activeCourse === 'itsy2301' ? virtualCount : inPersonCount },
          ].map((stat) => (
            <div key={stat.label} className="bg-slate-900 rounded-xl p-3 text-center">
              <p className="text-xl font-bold text-slate-100">{stat.value}</p>
              <p className="text-xs text-slate-500 mt-0.5">{stat.label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Session list */}
      <div className="space-y-6">
        {Object.entries(byWeek).map(([weekNum, weekSessions]) => (
          <div key={weekNum}>
            <div className="flex items-center gap-3 mb-3">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap">Week {weekNum}</p>
              <div className="flex-1 h-px bg-slate-700" />
            </div>
            <div className="space-y-3">
              {weekSessions.map((s) => (
                <SessionCard
                  key={s.id}
                  session={s}
                  isNext={nextSession?.id === s.id}
                  isInstructor={isInstructor}
                  onEdit={(sess) => setEditingId(sess.id)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Edit modal */}
      {editingSession && (
        <EditModal
          session={editingSession}
          onCancel={() => setEditingId(null)}
          onSave={(patch) => {
            setEdits((prev) => ({ ...prev, [editingSession.id]: { ...(prev[editingSession.id] ?? {}), ...patch } }));
            setEditingId(null);
          }}
        />
      )}
    </div>
  );
}
