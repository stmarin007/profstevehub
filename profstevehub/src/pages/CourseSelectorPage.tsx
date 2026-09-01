import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, ArrowRight, CalendarDays, Clock, MapPin, Users, Wifi, KeyRound, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuthStore } from '../store';
import { cn } from '../lib';
import type { CourseSection } from '../mock-data';

function CourseCard({ section, onSelect }: { section: CourseSection; onSelect: () => void }) {
  const isCYBR = section.courseCode === 'CYBR 4310';

  return (
    <button
      onClick={onSelect}
      className={cn(
        'group relative w-full text-left rounded-2xl border p-6 transition-all duration-200',
        'hover:scale-[1.02] hover:shadow-2xl active:scale-[0.99]',
        isCYBR
          ? 'bg-blue-500/5 border-blue-500/20 hover:border-blue-500/50 hover:shadow-blue-500/10'
          : 'bg-cyan-500/5 border-cyan-500/20 hover:border-cyan-500/50 hover:shadow-cyan-500/10',
      )}
    >
      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className={cn(
              'text-xs font-black px-2.5 py-1 rounded-lg border',
              isCYBR ? 'bg-blue-500/15 text-blue-300 border-blue-500/30' : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
            )}>
              {section.courseCode}
            </span>
            <span className="text-xs text-slate-500 font-mono">CRN {section.crn}</span>
          </div>
          <h3 className="text-lg font-bold text-slate-100 leading-snug">{section.title}</h3>
        </div>
        <div className={cn(
          'shrink-0 p-2.5 rounded-xl transition-colors',
          isCYBR ? 'bg-blue-500/10 group-hover:bg-blue-500/20' : 'bg-cyan-500/10 group-hover:bg-cyan-500/20',
        )}>
          <ArrowRight className={cn('w-5 h-5', isCYBR ? 'text-blue-400' : 'text-cyan-400')} />
        </div>
      </div>

      {/* Details */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <CalendarDays className="w-4 h-4 shrink-0 text-slate-500" />
          <span>{section.meetingDays}</span>
          <span className={cn(
            'text-xs px-2 py-0.5 rounded-full border ml-auto',
            section.format === 'hybrid'
              ? 'bg-amber-500/10 text-amber-300 border-amber-500/20'
              : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20',
          )}>
            {section.format === 'hybrid' ? <span className="flex items-center gap-1"><Wifi className="w-3 h-3" />Hybrid</span> : <span className="flex items-center gap-1"><Users className="w-3 h-3" />In-Person</span>}
          </span>
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <Clock className="w-4 h-4 shrink-0 text-slate-500" />
          <span>{section.meetingTime}</span>
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <MapPin className="w-4 h-4 shrink-0 text-slate-500" />
          <span>Collin College · {section.startDate} → {section.endDate}</span>
        </div>
      </div>

      {/* Bottom bar */}
      <div className={cn(
        'mt-4 pt-4 border-t flex items-center justify-between',
        isCYBR ? 'border-blue-500/15' : 'border-cyan-500/15',
      )}>
        <span className="text-xs text-slate-500">{section.weeks} weeks · {section.term}</span>
        <span className={cn(
          'text-xs font-semibold flex items-center gap-1 transition-opacity group-hover:opacity-100 opacity-0',
          isCYBR ? 'text-blue-400' : 'text-cyan-400',
        )}>
          Enter course <ArrowRight className="w-3 h-3" />
        </span>
      </div>
    </button>
  );
}

export default function CourseSelectorPage() {
  const { user, availableSections, pickSection, addCourseWithCode } = useAuthStore();
  const navigate = useNavigate();

  const [code, setCode] = useState('');
  const [tosAgreed, setTosAgreed] = useState(false);
  const [activating, setActivating] = useState(false);
  const [activateError, setActivateError] = useState('');
  const [activateSuccess, setActivateSuccess] = useState('');

  const handleSelect = (section: CourseSection) => {
    pickSection(section);
    navigate('/home');
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !tosAgreed) return;
    setActivateError('');
    setActivateSuccess('');
    setActivating(true);
    try {
      const { courseName } = await addCourseWithCode(code.trim());
      // Persist TOS acceptance to the API (fire-and-forget — don't block enrollment)
      fetch('/api/student/accept-tos', { method: 'POST' }).catch(() => {});
      setActivateSuccess(`✓ Enrolled in ${courseName.split('—')[0].trim()}! Select it below.`);
      setCode('');
      setTosAgreed(false);
    } catch (err: any) {
      setActivateError(err.message ?? 'Failed to activate code');
    } finally {
      setActivating(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col">
      <div className="flex-1 flex flex-col items-center justify-center px-4 pt-10 pb-10">
        {/* Logo */}
        <div className="flex items-center gap-3 mb-10">
          <div className="bg-blue-600 p-2.5 rounded-xl shadow-lg shadow-blue-500/20">
            <Shield className="w-7 h-7 text-white" />
          </div>
          <div>
            <p className="text-xl font-black text-slate-100">ProfSteve Hub</p>
            <p className="text-xs text-slate-500">Collin College · Cybersecurity</p>
          </div>
        </div>

        {/* Greeting */}
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-slate-100">
            Welcome back, <span className="text-cyan-400 font-mono">{user?.firstName}</span>!
          </h1>
          <p className="text-slate-400 mt-2 text-sm">
            {availableSections.length > 1
              ? 'Select a course to continue. You can switch courses anytime from the sidebar.'
              : 'Select your course to continue.'}
          </p>
        </div>

        {/* Course cards */}
        <div className={cn(
          'w-full',
          availableSections.length > 1 ? 'max-w-2xl grid grid-cols-1 md:grid-cols-2 gap-4' : 'max-w-md',
        )}>
          {availableSections.map((section) => (
            <CourseCard key={section.sectionId} section={section} onSelect={() => handleSelect(section)} />
          ))}
        </div>

        {/* Hint */}
        {availableSections.length > 1 && (
          <p className="mt-6 text-xs text-slate-600 text-center max-w-sm">
            Each course has its own schedule, points, assignments, and calendar. Switch between them using the course name in the sidebar.
          </p>
        )}

        {/* ── Activate another enrollment code ── */}
        <div className="mt-8 w-full max-w-md">
          <div className="border-t border-slate-800 pt-6">
            <p className="text-xs text-slate-500 text-center mb-4 flex items-center justify-center gap-2">
              <KeyRound className="w-3.5 h-3.5" />
              Enrolled in another course? Activate your code below.
            </p>
            <form onSubmit={handleActivate} className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={code}
                  onChange={(e) => { setCode(e.target.value.toUpperCase()); setActivateError(''); setActivateSuccess(''); }}
                  placeholder="CYBR-XXXX-XXXX or ITSY-XXXX-XXXX"
                  className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-sm font-mono text-slate-100 placeholder-slate-600 focus:outline-none focus:border-blue-500 transition-colors"
                  disabled={activating}
                />
              </div>

              {/* TOS checkbox — required before activation */}
              <label className="flex items-start gap-3 cursor-pointer group">
                <div
                  onClick={() => setTosAgreed(v => !v)}
                  className={`mt-0.5 w-4 h-4 flex-shrink-0 rounded border-2 flex items-center justify-center transition-colors cursor-pointer
                    ${tosAgreed ? 'bg-blue-500 border-blue-500' : 'border-slate-500 group-hover:border-blue-400'}`}>
                  {tosAgreed && <CheckCircle2 className="w-2.5 h-2.5 text-white" />}
                </div>
                <span className="text-xs text-slate-400 leading-relaxed">
                  I agree to the{' '}
                  <a href="/terms" target="_blank" rel="noopener noreferrer"
                    className="text-blue-400 hover:text-blue-300 underline underline-offset-2 transition-colors">
                    Terms of Use
                  </a>
                  . I understand this platform is supplemental and does not replace Canvas.
                </span>
              </label>

              <button
                type="submit"
                disabled={activating || !code.trim() || !tosAgreed}
                className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors"
              >
                {activating ? 'Activating…' : 'Activate & Enroll'}
              </button>
            </form>
            {activateError && (
              <p className="mt-2 text-xs text-red-400 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />{activateError}
              </p>
            )}
            {activateSuccess && (
              <p className="mt-2 text-xs text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />{activateSuccess}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
