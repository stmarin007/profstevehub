import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Shield, Eye, EyeOff, LogIn, Key, BookOpen,
  MapPin, Clock, Calendar, ChevronRight, Users, Zap,
} from 'lucide-react';
import { useAuthStore } from '../store';
import { DEMO_PERSONAS } from '../mock-data';
import type { CourseSection, User } from '../mock-data';
import { cn } from '../lib';

const FORMAT_BADGE: Record<string, { label: string; cls: string }> = {
  'face-to-face': { label: 'In-Person', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  'hybrid':       { label: 'Hybrid',    cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  'online':       { label: 'Online',    cls: 'bg-blue-500/20 text-blue-300 border-blue-500/30' },
};

// Metadata for each demo persona card
const PERSONA_META: Record<string, {
  tag: string;
  tagColor: string;
  avatar: string;
  avatarBg: string;
  description: string;
  courses: string[];
  pointsSummary: string;
}> = {
  'psh-inst-001': {
    tag: 'Instructor',
    tagColor: 'bg-blue-600/30 text-blue-300 border-blue-500/40',
    avatar: 'SM',
    avatarBg: 'bg-blue-600',
    description: 'See all courses, rosters, and analytics. Toggle between course-specific or combined views.',
    courses: ['CYBR 4310', 'ITSY 2301'],
    pointsSummary: 'Full admin access',
  },
  'psh-cy1-017': {
    tag: 'Student — Both Courses',
    tagColor: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
    avatar: 'AR',
    avatarBg: 'bg-purple-600',
    description: 'Enrolled in both courses. See the course selector flow, then switch between course dashboards.',
    courses: ['CYBR 4310', 'ITSY 2301'],
    pointsSummary: 'CYBR: 38 pts · ITSY: 22 pts',
  },
  'psh-cy1-001': {
    tag: 'Student — CYBR 4310',
    tagColor: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
    avatar: 'JL',
    avatarBg: 'bg-blue-700',
    description: 'Top performer in Penetration Testing. Demonstrates the Elite Defender milestone badge (100 pts).',
    courses: ['CYBR 4310'],
    pointsSummary: '🏆 100 pts — Elite Defender!',
  },
  'psh-ns1-005': {
    tag: 'Student — ITSY 2301',
    tagColor: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
    avatar: 'RT',
    avatarBg: 'bg-cyan-700',
    description: 'Strong progress in Firewalls & Network Security. Approaching the Sharp Hacker milestone.',
    courses: ['ITSY 2301'],
    pointsSummary: '💻 72 pts — Sharp Hacker',
  },
  'psh-cy1-009': {
    tag: 'New Student — Both Courses',
    tagColor: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
    avatar: 'MC',
    avatarBg: 'bg-slate-600',
    description: 'Just enrolled. Shows the fresh onboarding experience with 0 extra points and no activity yet.',
    courses: ['CYBR 4310', 'ITSY 2301'],
    pointsSummary: '🌱 Just getting started',
  },
};

function PersonaCard({ user, onSelect }: { user: User; onSelect: () => void }) {
  const meta = PERSONA_META[user.username];
  if (!meta) return null;
  const isInstructor = user.role === 'instructor';

  return (
    <button
      onClick={onSelect}
      className={cn(
        'group w-full text-left rounded-2xl border p-5 transition-all duration-200',
        'hover:scale-[1.02] hover:shadow-xl active:scale-[0.99]',
        isInstructor
          ? 'bg-blue-600/5 border-blue-500/20 hover:border-blue-500/40 hover:shadow-blue-500/10'
          : 'bg-slate-800/60 border-slate-700 hover:border-slate-500 hover:shadow-slate-500/10',
      )}
    >
      <div className="flex items-start gap-4">
        {/* Avatar */}
        <div className={cn(
          'shrink-0 w-11 h-11 rounded-xl flex items-center justify-center text-white font-black text-sm',
          meta.avatarBg,
        )}>
          {meta.avatar}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2 mb-1">
            <div>
              <p className="font-bold text-slate-100 leading-tight">
                {user.firstName} {user.lastName}
              </p>
              <p className="text-[11px] font-mono text-slate-500 mt-0.5">{user.username}</p>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-400 shrink-0 mt-0.5 transition-colors" />
          </div>

          {/* Tag + courses */}
          <div className="flex flex-wrap items-center gap-1.5 mb-2">
            <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full border', meta.tagColor)}>
              {meta.tag}
            </span>
            {meta.courses.map(c => (
              <span key={c} className="text-[10px] text-slate-500 bg-slate-800 border border-slate-700 px-1.5 py-0.5 rounded-full">
                {c}
              </span>
            ))}
          </div>

          <p className="text-xs text-slate-400 leading-snug mb-2">{meta.description}</p>

          {/* Points summary */}
          <p className={cn(
            'text-[11px] font-semibold',
            isInstructor ? 'text-blue-400' : 'text-slate-400',
          )}>
            {meta.pointsSummary}
          </p>
        </div>
      </div>
    </button>
  );
}

function CoursePicker() {
  const { availableSections, pickSection } = useAuthStore();
  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 pt-10">
      <div className="fixed top-0 left-0 right-0 h-6 bg-amber-500 text-amber-950 text-xs font-semibold text-center flex items-center justify-center z-50">
        ⚡ DEMO MODE — Data is simulated
      </div>
      <div className="w-full max-w-lg">
        <div className="flex items-center gap-3 mb-8 justify-center">
          <div className="bg-blue-600 p-2.5 rounded-xl"><Shield className="w-7 h-7 text-white" /></div>
          <div>
            <h1 className="text-2xl font-bold text-slate-100">Select Your Course</h1>
            <p className="text-xs text-slate-400">You are enrolled in multiple courses this term.</p>
          </div>
        </div>
        <div className="space-y-3">
          {availableSections.map((section: CourseSection) => {
            const badge = FORMAT_BADGE[section.format];
            return (
              <button key={section.sectionId} onClick={() => pickSection(section)}
                className="w-full text-left bg-slate-800 hover:bg-slate-700/80 border border-slate-700 hover:border-blue-500/50 rounded-2xl p-5 transition-all group">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-bold text-blue-400 bg-blue-500/20 border border-blue-500/30 px-2 py-0.5 rounded-full">{section.courseCode}</span>
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full border ${badge.cls}`}>{badge.label}</span>
                    </div>
                    <h3 className="font-bold text-slate-100 text-lg group-hover:text-blue-300 transition-colors">{section.title}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">CRN {section.crn} · {section.term} · {section.weeks} weeks</p>
                  </div>
                  <BookOpen className="w-6 h-6 text-slate-500 group-hover:text-blue-400 transition-colors shrink-0 mt-1" />
                </div>
                <div className="flex flex-wrap gap-3 text-xs text-slate-400">
                  <span className="flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" />{section.meetingDays}</span>
                  <span className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" />{section.meetingTime}</span>
                  <span className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" />{section.location.split('—')[0].trim()}</span>
                </div>
              </button>
            );
          })}
        </div>
        <p className="text-center text-xs text-slate-600 mt-6">You can switch courses from the sidebar at any time.</p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  const [tab, setTab] = useState<'demo' | 'signin' | 'activate'>('demo');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [showPass, setShowPass] = useState(false);
  const { login, loginAs, needsCoursePick } = useAuthStore();
  const navigate = useNavigate();

  if (needsCoursePick) return <CoursePicker />;

  const handleLogin = (asInstructor = false) => { login(asInstructor); navigate('/home'); };
  const handleLoginAs = (user: User) => { loginAs(user); navigate(user.role === 'instructor' ? '/home' : '/select-course'); };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4">
      {/* Demo Banner */}
      <div className="fixed top-0 left-0 right-0 bg-amber-500 text-amber-950 text-xs font-semibold text-center py-1 z-50">
        ⚡ DEMO MODE — All data is simulated. Select any persona below to explore the platform.
      </div>

      <div className="w-full max-w-2xl mt-8">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="bg-blue-600 p-2.5 rounded-xl shadow-lg shadow-blue-500/20">
              <Shield className="w-7 h-7 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-100 leading-tight">ProfSteve Hub</h1>
              <p className="text-xs text-slate-400 tracking-widest uppercase">Cybersecurity Learning Platform</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 mt-2 bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-semibold px-3 py-1 rounded-full">
            <Zap className="w-3 h-3" /> Demo Environment
          </div>
        </div>

        {/* Card */}
        <div className="bg-slate-800 rounded-2xl border border-slate-700 overflow-hidden shadow-2xl">
          {/* Tabs */}
          <div className="flex border-b border-slate-700">
            {([
              { key: 'demo',     label: '🎭 Demo Personas',          icon: Users },
              { key: 'signin',   label: 'Sign In',                    icon: LogIn },
              { key: 'activate', label: 'Activate Code',              icon: Key },
            ] as const).map(({ key, label }) => (
              <button key={key} onClick={() => setTab(key)}
                className={cn(
                  'flex-1 py-3 text-xs font-semibold transition-colors',
                  tab === key
                    ? 'text-blue-400 border-b-2 border-blue-500 bg-slate-800'
                    : 'text-slate-500 hover:text-slate-300 bg-slate-900',
                )}>
                {label}
              </button>
            ))}
          </div>

          <div className="p-6">
            {/* ── Demo Personas Tab ── */}
            {tab === 'demo' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-500 text-center mb-4">
                  Click any persona to instantly explore that perspective of the platform.
                </p>
                {(DEMO_PERSONAS as readonly User[]).map((user) => (
                  <PersonaCard key={user.userId} user={user} onSelect={() => handleLoginAs(user)} />
                ))}
                <p className="text-[11px] text-slate-600 text-center pt-2">
                  Each student persona has unique course enrollments, extra points, and module progress.
                </p>
              </div>
            )}

            {/* ── Sign In Tab ── */}
            {tab === 'signin' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Username</label>
                  <input type="text" value={username} onChange={(e) => setUsername(e.target.value)}
                    placeholder="psh-cy1-###"
                    className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3.5 py-2.5 text-slate-100 placeholder-slate-500 font-mono text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/30" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Password</label>
                  <div className="relative">
                    <input type={showPass ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3.5 py-2.5 pr-10 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/30" />
                    <button onClick={() => setShowPass(!showPass)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200">
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button onClick={() => handleLogin(false)}
                  className="w-full bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-lg py-2.5 flex items-center justify-center gap-2 transition-colors">
                  <LogIn className="w-4 h-4" /> Sign In
                </button>
                <p className="text-center text-xs text-slate-500">
                  Need access? <span className="text-blue-400 cursor-pointer hover:underline">Contact Prof. Steve</span>
                </p>
                <button onClick={() => handleLogin(true)}
                  className="w-full bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs font-medium rounded-lg py-2 transition-colors">
                  🛡️ Quick: Instructor Login
                </button>
              </div>
            )}

            {/* ── Activate Tab ── */}
            {tab === 'activate' && (
              <div className="space-y-4">
                <div className="bg-blue-500/10 border border-blue-500/30 rounded-xl p-3 text-xs text-blue-300">
                  <p className="font-semibold mb-1">First time here?</p>
                  <p className="text-slate-400">Enter the enrollment code provided by Prof. Steve, then fill in your name to create your account. Your username will be assigned automatically.</p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">First Name</label>
                    <input type="text" value={firstName} onChange={(e) => setFirstName(e.target.value)}
                      placeholder="Alex"
                      className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3.5 py-2.5 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-blue-500" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">Last Name</label>
                    <input type="text" value={lastName} onChange={(e) => setLastName(e.target.value)}
                      placeholder="Rivera"
                      className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3.5 py-2.5 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-blue-500" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Enrollment Code</label>
                  <input type="text" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="XXXX-XXXX-XXXX"
                    className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3.5 py-2.5 text-slate-100 placeholder-slate-500 font-mono text-sm tracking-widest focus:outline-none focus:border-blue-500" />
                  <p className="mt-1.5 text-xs text-slate-500">Enter the code from the email/handout provided by your instructor. Each code is tied to a specific course section.</p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Create Password</label>
                  <input type="password" placeholder="Min. 8 characters"
                    className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3.5 py-2.5 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-blue-500" />
                </div>
                <button onClick={() => handleLogin(false)}
                  disabled={!firstName.trim() || !lastName.trim() || !code.trim()}
                  className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold rounded-lg py-2.5 flex items-center justify-center gap-2 transition-colors">
                  <Key className="w-4 h-4" /> Activate & Create Account
                </button>
              </div>
            )}
          </div>
        </div>

        <p className="text-center text-xs text-slate-600 mt-6">
          profstevehub.com · Cybersecurity Learning Platform · Collin College
        </p>
      </div>
    </div>
  );
}
