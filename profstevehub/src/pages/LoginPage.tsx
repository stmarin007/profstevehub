import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, Eye, EyeOff, LogIn, Key, BookOpen, MapPin, Clock, Calendar, Loader2, AlertCircle } from 'lucide-react';
import { useAuthStore } from '../store';
import type { CourseSection } from '../mock-data';

const FORMAT_BADGE: Record<string, { label: string; cls: string }> = {
  'face-to-face': { label: 'In-Person',  cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  'hybrid':       { label: 'Hybrid',     cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  'online':       { label: 'Online',     cls: 'bg-blue-500/20 text-blue-300 border-blue-500/30' },
};

function CoursePicker() {
  const { availableSections, pickSection } = useAuthStore();
  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 pt-10">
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
              <button
                key={section.sectionId}
                onClick={() => pickSection(section)}
                className="w-full text-left bg-slate-800 hover:bg-slate-700/80 border border-slate-700 hover:border-blue-500/50 rounded-2xl p-5 transition-all group"
              >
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
  const [tab, setTab] = useState<'signin' | 'activate'>('signin');

  // Sign In
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  // Activate
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName]   = useState('');
  const [username, setUsername]   = useState('');
  const [actEmail, setActEmail]   = useState('');
  const [code, setCode]           = useState('');
  const [actPass, setActPass]     = useState('');
  const [showActPass, setShowActPass] = useState(false);
  const [tosAgreed, setTosAgreed] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');

  const { loginWithCredentials, activateWithCode, login, needsCoursePick } = useAuthStore();
  const navigate = useNavigate();

  if (needsCoursePick) return <CoursePicker />;

  // Dev-only quick access
  const handleDevLogin = (asInstructor = false) => { login(asInstructor); navigate('/home'); };

  const handleSignIn = async () => {
    setError(''); setLoading(true);
    try {
      await loginWithCredentials(email.trim(), password);
      navigate('/home');
    } catch (e: any) {
      setError(e.message ?? 'Login failed');
    } finally { setLoading(false); }
  };

  const handleActivate = async () => {
    setError(''); setLoading(true);
    try {
      const result = await activateWithCode({
        code: code.trim(),
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        username: username.trim(),
        email: actEmail.trim(),
        password: actPass,
      });
      // Persist TOS acceptance (fire-and-forget)
      fetch('/api/student/accept-tos', { method: 'POST' }).catch(() => {});
      if (result.isReturningStudent) {
        setError(''); // will navigate via needsCoursePick
      }
      navigate('/select-course');
    } catch (e: any) {
      setError(e.message ?? 'Activation failed');
    } finally { setLoading(false); }
  };

  const activateReady = firstName && lastName && username && actEmail && code && actPass.length >= 8 && tosAgreed;

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="bg-blue-600 p-2.5 rounded-xl">
              <Shield className="w-7 h-7 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-100 leading-tight">ProfSteve Hub</h1>
              <p className="text-xs text-slate-400 tracking-widest uppercase">Cybersecurity Learning Platform</p>
            </div>
          </div>
        </div>

        {/* Card */}
        <div className="bg-slate-800 rounded-2xl border border-slate-700 overflow-hidden shadow-2xl">
          {/* Tabs */}
          <div className="flex border-b border-slate-700">
            {(['signin', 'activate'] as const).map((t) => (
              <button
                key={t}
                onClick={() => { setTab(t); setError(''); }}
                className={`flex-1 py-3.5 text-sm font-medium transition-colors ${
                  tab === t
                    ? 'text-blue-400 border-b-2 border-blue-500 bg-slate-800'
                    : 'text-slate-400 hover:text-slate-200 bg-slate-900'
                }`}
              >
                {t === 'signin' ? 'Sign In' : 'Activate Enrollment Code'}
              </button>
            ))}
          </div>

          <div className="p-6 space-y-4">
            {/* Error banner */}
            {error && (
              <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-xs text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {tab === 'signin' ? (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Email or Username</label>
                  <input type="text" value={email} onChange={(e) => setEmail(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSignIn()}
                    autoComplete="username"
                    placeholder="you@example.com or yourusername"
                    className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3.5 py-2.5 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/30" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Password</label>
                  <div className="relative">
                    <input type={showPass ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSignIn()}
                      placeholder="••••••••"
                      className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3.5 py-2.5 pr-10 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/30" />
                    <button onClick={() => setShowPass(!showPass)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200">
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button onClick={handleSignIn} disabled={loading || !email || !password}
                  className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold rounded-lg py-2.5 flex items-center justify-center gap-2 transition-colors">
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                  {loading ? 'Signing in…' : 'Sign In'}
                </button>
                <p className="text-center text-xs text-slate-500">
                  Need access? <span className="text-blue-400 cursor-pointer hover:underline">Contact Prof. Steve</span>
                  {' · '}
                  <span
                    className="text-slate-400 hover:text-slate-200 cursor-pointer hover:underline"
                    onClick={() => alert('Contact your instructor to reset your password. They can generate a temporary password from the Admin Panel → Students tab.')}
                  >
                    Forgot password?
                  </span>
                </p>
              </>
            ) : (
              <>
                <div className="bg-blue-500/10 border border-blue-500/30 rounded-xl p-3 text-xs text-blue-300">
                  <p className="font-semibold mb-1">First time here?</p>
                  <p className="text-slate-400">Enter the enrollment code provided by Prof. Steve and fill in your details to create your account.</p>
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
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Username</label>
                  <input type="text" value={username} onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
                    placeholder="alex_rivera (letters, numbers, _)"
                    className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3.5 py-2.5 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-blue-500" />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Email</label>
                  <input type="email" value={actEmail} onChange={(e) => setActEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3.5 py-2.5 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-blue-500" />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Enrollment Code</label>
                  <input type="text" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="CYBR-XXXX-XXXX"
                    className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3.5 py-2.5 text-slate-100 placeholder-slate-500 font-mono text-sm tracking-widest focus:outline-none focus:border-blue-500" />
                  <p className="mt-1 text-xs text-slate-500">Provided by your instructor. Each code is single-use and expires in 7 days.</p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Create Password</label>
                  <div className="relative">
                    <input type={showActPass ? 'text' : 'password'} value={actPass} onChange={(e) => setActPass(e.target.value)}
                      placeholder="Min. 8 characters"
                      className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3.5 py-2.5 pr-10 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-blue-500" />
                    <button onClick={() => setShowActPass(!showActPass)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200">
                      {showActPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* TOS Agreement — required before account creation */}
                <label className="flex items-start gap-3 cursor-pointer group">
                  <div
                    onClick={() => setTosAgreed(v => !v)}
                    className={`mt-0.5 w-4 h-4 flex-shrink-0 rounded border-2 flex items-center justify-center transition-colors cursor-pointer
                      ${tosAgreed ? 'bg-blue-500 border-blue-500' : 'border-slate-500 group-hover:border-blue-400'}`}>
                    {tosAgreed && <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>}
                  </div>
                  <span className="text-xs text-slate-400 leading-relaxed">
                    I agree to the{' '}
                    <a href="/terms" target="_blank" rel="noopener noreferrer"
                      className="text-blue-400 hover:text-blue-300 underline underline-offset-2 transition-colors">
                      Terms of Use
                    </a>
                    . I understand this platform is an independent supplemental tool and does not replace Canvas or official college systems.
                  </span>
                </label>

                <button onClick={handleActivate} disabled={loading || !activateReady}
                  className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold rounded-lg py-2.5 flex items-center justify-center gap-2 transition-colors">
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Key className="w-4 h-4" />}
                  {loading ? 'Creating account…' : 'Activate & Create Account'}
                </button>
              </>
            )}

            {/* Preview helpers — dev only, hidden in production builds */}
            {import.meta.env.DEV && (
              <div className="border border-amber-500/30 bg-amber-500/5 rounded-xl p-4 mt-2">
                <p className="text-xs text-amber-400 font-semibold mb-3 text-center">⚡ Preview Quick Access</p>
                <div className="flex gap-2">
                  <button onClick={() => handleDevLogin(false)}
                    className="flex-1 bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-medium rounded-lg py-2 transition-colors">
                    👤 Student View
                  </button>
                  <button onClick={() => handleDevLogin(true)}
                    className="flex-1 bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-medium rounded-lg py-2 transition-colors">
                    🛡️ Instructor View
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <p className="text-center text-xs text-slate-600 mt-6">
          profstevehub.com &bull; Cybersecurity Learning Platform
        </p>
      </div>
    </div>
  );
}
