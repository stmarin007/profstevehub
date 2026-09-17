import { NavLink, useNavigate } from 'react-router-dom';
import {
  House, Calendar, BookOpen, FlaskConical,
  ClipboardList, FolderOpen, HelpCircle, ShieldCheck,
  LogOut, Menu, X, Shield, Star, Search, CalendarDays,
  ChevronRight, GraduationCap, FileQuestion, Server, Briefcase,
} from 'lucide-react';
import { useState, useEffect } from 'react';
import { useAuthStore } from '../store';
import { cn } from '../lib';

const NAV_ITEMS = [
  { to: '/home',         icon: House,           label: 'Home' },
  { to: '/calendar',     icon: CalendarDays,    label: 'Calendar' },
  { to: '/schedule',     icon: Calendar,        label: 'Schedule' },
  { to: '/learn',        icon: BookOpen,        label: 'Learn' },
  { to: '/labs',         icon: FlaskConical,    label: 'Labs' },
  { to: '/pods',         icon: Server,          label: 'Lab Pods' },
  { to: '/assignments',  icon: ClipboardList,   label: 'Assignments' },
  { to: '/resources',    icon: FolderOpen,      label: 'Resources' },
  { to: '/extra-points', icon: Star,            label: 'Extra Points' },
  { to: '/grades',       icon: GraduationCap,   label: 'Grades' },
  { to: '/quizzes',      icon: FileQuestion,    label: 'Quizzes' },
  { to: '/help',         icon: HelpCircle,      label: 'Help' },
];

export default function Sidebar({ onSearchOpen }: { onSearchOpen?: () => void }) {
  const { user, activeSection, availableSections, returnToCoursePicker, logout } = useAuthStore();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const isInstructor = user?.role === 'instructor';
  const courseId = activeSection?.sectionId ?? '';

  // ── Final Project nav visibility ───────────────────────────────────────────
  const [finalProjectActive, setFinalProjectActive] = useState(false);
  useEffect(() => {
    if (!courseId) { setFinalProjectActive(false); return; }
    if (isInstructor) { setFinalProjectActive(true); return; }
    fetch(`/api/student/final-project?courseId=${courseId}`, { credentials: 'include' })
      .then(r => r.ok ? r.json() : { active: false })
      .then(d => setFinalProjectActive(d.active === true))
      .catch(() => setFinalProjectActive(false));
  }, [courseId, isInstructor]);

  const navItems = [
    ...NAV_ITEMS.slice(0, 6), // Home → Lab Pods
    ...(finalProjectActive ? [{ to: '/final-project', icon: Briefcase, label: 'Final Project' }] : []),
    ...NAV_ITEMS.slice(6),    // Assignments → Help
    ...(isInstructor ? [{ to: '/admin', icon: ShieldCheck, label: 'Admin' }] : []),
  ];

  const handleLogout = () => { logout(); navigate('/'); };

  const handleCourseSwitchClick = () => {
    if (!isInstructor && availableSections.length > 1) {
      returnToCoursePicker();
      navigate('/select-course');
    }
  };

  const isCYBR = activeSection?.courseCode === 'CYBR 4310';

  const closeDrawer = () => setMobileOpen(false);

  return (
    <>
      {/* ════════════════════════════════════════════════════════
          DESKTOP SIDEBAR — unchanged, hidden on mobile
          ════════════════════════════════════════════════════════ */}
      <aside
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
        className={cn(
          'hidden md:flex flex-col fixed left-0 top-0 bottom-0 bg-slate-900 border-r border-slate-800 z-40 transition-all duration-200 overflow-hidden',
          expanded ? 'w-60' : 'w-16'
        )}
      >
        {/* Logo area */}
        <div className="flex items-center gap-3 px-3.5 py-4 border-b border-slate-800 min-h-[64px]">
          <div className="shrink-0 bg-blue-600 p-1.5 rounded-lg">
            <Shield className="w-5 h-5 text-white" />
          </div>

          {expanded && (
            <div className="overflow-hidden flex-1 min-w-0">
              <p className="text-slate-100 font-bold text-sm leading-tight whitespace-nowrap">ProfSteve Hub</p>

              {!isInstructor && activeSection && (
                <button
                  onClick={handleCourseSwitchClick}
                  disabled={availableSections.length <= 1}
                  className={cn(
                    'flex flex-col mt-0.5 max-w-full text-left group',
                    availableSections.length > 1 ? 'cursor-pointer hover:text-slate-100' : 'cursor-default',
                  )}
                  title={availableSections.length > 1 ? 'Click to switch course' : undefined}
                >
                  <div className="flex items-center gap-1 min-w-0">
                    <span className={cn('text-xs font-bold shrink-0 transition-colors', isCYBR ? 'text-blue-400' : 'text-cyan-400')}>
                      {activeSection.courseCode}
                    </span>
                    {availableSections.length > 1 && (
                      <ChevronRight className="w-3 h-3 text-slate-600 group-hover:text-slate-400 shrink-0 transition-colors" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 truncate leading-tight">{activeSection.title}</p>
                </button>
              )}

              {isInstructor && (
                <p className="text-slate-500 text-xs mt-0.5">All Courses</p>
              )}
            </div>
          )}
        </div>

        {/* Search button */}
        <button
          onClick={onSearchOpen}
          className="flex items-center gap-3 mx-2 mt-2 px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:border-slate-600 hover:bg-slate-700/50 transition-colors group"
        >
          <Search className="w-4 h-4 text-slate-400 group-hover:text-slate-200 shrink-0" />
          {expanded && (
            <div className="flex-1 flex items-center justify-between min-w-0">
              <span className="text-xs text-slate-500 group-hover:text-slate-300">Search…</span>
              <kbd className="text-[10px] text-slate-600 bg-slate-900 border border-slate-700 px-1 rounded">⌘K</kbd>
            </div>
          )}
        </button>

        {/* Nav */}
        <nav className="flex-1 py-3 space-y-0.5 px-2">
          {navItems.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 px-2.5 py-2.5 rounded-lg transition-colors group',
                  isActive ? 'bg-blue-600/20 text-blue-400' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className={cn('w-5 h-5 shrink-0', isActive ? 'text-blue-400' : '')} />
                  {expanded && <span className="text-sm font-medium whitespace-nowrap">{label}</span>}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* User + Logout */}
        <div className="border-t border-slate-800 p-2">
          {expanded && (
            <div className="px-2.5 py-1.5 mb-1">
              <p className="text-xs text-slate-500">Signed in as</p>
              <p className="text-xs font-mono text-cyan-400 truncate">{user?.username}</p>
            </div>
          )}
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 w-full px-2.5 py-2.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
          >
            <LogOut className="w-5 h-5 shrink-0" />
            {expanded && <span className="text-sm font-medium">Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* ════════════════════════════════════════════════════════
          MOBILE TOP HEADER BAR — hidden on desktop
          ════════════════════════════════════════════════════════ */}
      <header className="md:hidden fixed top-0 left-0 right-0 z-40 bg-slate-900 border-b border-slate-800 h-14 flex items-center px-4 gap-3">
        {/* Logo + Brand — tappable, goes to Home */}
        <NavLink to="/home" className="flex items-center gap-2.5 flex-1 min-w-0">
          <div className="bg-blue-600 p-1.5 rounded-lg">
            <Shield className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-100 leading-tight">ProfSteve Hub</p>
            {activeSection && (
              <p className={cn('text-xs font-semibold leading-tight', isCYBR ? 'text-blue-400' : 'text-cyan-400')}>
                {activeSection.courseCode}
              </p>
            )}
          </div>
        </NavLink>

        {/* Search icon */}
        <button
          onClick={onSearchOpen}
          className="p-2 text-slate-400 hover:text-slate-100 transition-colors"
        >
          <Search className="w-5 h-5" />
        </button>

        {/* Hamburger */}
        <button
          onClick={() => setMobileOpen(true)}
          className="p-2 text-slate-400 hover:text-slate-100 transition-colors"
          aria-label="Open menu"
        >
          <Menu className="w-6 h-6" />
        </button>
      </header>

      {/* ════════════════════════════════════════════════════════
          MOBILE SLIDE-OUT DRAWER — hidden on desktop
          ════════════════════════════════════════════════════════ */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={closeDrawer}
          />

          {/* Drawer panel */}
          <div className="relative w-72 max-w-[85vw] bg-slate-900 flex flex-col h-full border-r border-slate-800 animate-slide-in-left">
            {/* Drawer header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="bg-blue-600 p-1.5 rounded-lg">
                  <Shield className="w-4 h-4 text-white" />
                </div>
                <p className="text-sm font-bold text-slate-100">ProfSteve Hub</p>
              </div>
              <button
                onClick={closeDrawer}
                className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* User info */}
            <div className="px-4 py-3 border-b border-slate-800">
              <p className="text-xs text-slate-500 mb-0.5">Signed in as</p>
              <p className="text-sm font-mono text-cyan-400">{user?.username}</p>
              {activeSection && (
                <div className="mt-1.5">
                  <p className={cn('text-xs font-bold', isCYBR ? 'text-blue-400' : 'text-cyan-400')}>
                    {activeSection.courseCode}
                  </p>
                  <p className="text-xs text-slate-500 leading-tight">{activeSection.title}</p>
                </div>
              )}
              {/* Switch course button for multi-enrolled students */}
              {!isInstructor && availableSections.length > 1 && (
                <button
                  onClick={() => { closeDrawer(); handleCourseSwitchClick(); }}
                  className="mt-2 flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300"
                >
                  <ChevronRight className="w-3.5 h-3.5" /> Switch course
                </button>
              )}
            </div>

            {/* Nav items */}
            <nav className="flex-1 py-2 px-2 space-y-0.5 overflow-y-auto">
              {navItems.map(({ to, icon: Icon, label }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={closeDrawer}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors',
                      isActive
                        ? 'bg-blue-600/20 text-blue-400'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-slate-100'
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon className={cn('w-5 h-5 shrink-0', isActive ? 'text-blue-400' : 'text-slate-400')} />
                      <span className="font-medium text-sm">{label}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </nav>

            {/* Sign out */}
            <div className="border-t border-slate-800 p-2">
              <button
                onClick={handleLogout}
                className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-red-400 hover:bg-red-500/10 transition-colors"
              >
                <LogOut className="w-5 h-5" />
                <span className="font-medium text-sm">Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
