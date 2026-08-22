import { NavLink, useNavigate } from 'react-router-dom';
import {
  House, Calendar, BookOpen, FlaskConical,
  ClipboardList, FolderOpen, HelpCircle, ShieldCheck,
  LogOut, Menu, X, Shield, Star, Search, CalendarDays,
  ChevronRight,
} from 'lucide-react';
import { useState } from 'react';
import { useAuthStore } from '../store';
import { cn } from '../lib';

const NAV_ITEMS = [
  { to: '/home',         icon: House,         label: 'Home' },
  { to: '/calendar',     icon: CalendarDays,  label: 'Calendar' },
  { to: '/schedule',     icon: Calendar,      label: 'Schedule' },
  { to: '/learn',        icon: BookOpen,      label: 'Learn' },
  { to: '/labs',         icon: FlaskConical,  label: 'Labs' },
  { to: '/assignments',  icon: ClipboardList, label: 'Assignments' },
  { to: '/resources',    icon: FolderOpen,    label: 'Resources' },
  { to: '/extra-points', icon: Star,          label: 'Extra Points' },
  { to: '/help',         icon: HelpCircle,    label: 'Help' },
];

export default function Sidebar({ onSearchOpen }: { onSearchOpen?: () => void }) {
  const { user, activeSection, availableSections, returnToCoursePicker, logout } = useAuthStore();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const isInstructor = user?.role === 'instructor';

  const navItems = [
    ...NAV_ITEMS,
    ...(isInstructor ? [{ to: '/admin', icon: ShieldCheck, label: 'Admin' }] : []),
  ];

  const handleLogout = () => { logout(); navigate('/'); };

  // Student: click active course name → go back to course selector
  const handleCourseSwitchClick = () => {
    if (!isInstructor && availableSections.length > 1) {
      returnToCoursePicker();
      navigate('/select-course');
    }
  };

  const isCYBR = activeSection?.courseCode === 'CYBR 4310';

  return (
    <>
      {/* ── Desktop Sidebar ── */}
      <aside
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
        className={cn(
          'hidden md:flex flex-col fixed left-0 top-6 bottom-0 bg-slate-900 border-r border-slate-800 z-40 transition-all duration-200 overflow-hidden',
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

              {/* Student: show active course — clickable if multiple courses */}
              {!isInstructor && activeSection && (
                <button
                  onClick={handleCourseSwitchClick}
                  disabled={availableSections.length <= 1}
                  className={cn(
                    'flex flex-col mt-0.5 max-w-full text-left group',
                    availableSections.length > 1
                      ? 'cursor-pointer hover:text-slate-100'
                      : 'cursor-default',
                  )}
                  title={availableSections.length > 1 ? 'Click to switch course' : undefined}
                >
                  <div className="flex items-center gap-1 min-w-0">
                    <span className={cn(
                      'text-xs font-bold shrink-0 transition-colors',
                      isCYBR ? 'text-blue-400' : 'text-cyan-400',
                    )}>
                      {activeSection.courseCode}
                    </span>
                    {availableSections.length > 1 && (
                      <ChevronRight className="w-3 h-3 text-slate-600 group-hover:text-slate-400 shrink-0 transition-colors" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 truncate leading-tight">
                    {activeSection.title}
                  </p>
                </button>
              )}

              {/* Instructor: no course selector — tabs are shown per-page */}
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
                  isActive
                    ? 'bg-blue-600/20 text-blue-400'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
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

      {/* ── Mobile Bottom Nav ── */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-slate-900 border-t border-slate-800 z-40 flex safe-bottom">
        {(isInstructor
          ? [
              { to: '/home',         icon: House,       label: 'Home' },
              { to: '/schedule',     icon: Calendar,    label: 'Schedule' },
              { to: '/extra-points', icon: Star,        label: 'Points' },
              { to: '/admin',        icon: ShieldCheck, label: 'Admin' },
            ]
          : [
              { to: '/home',         icon: House,        label: 'Home' },
              { to: '/schedule',     icon: Calendar,     label: 'Schedule' },
              { to: '/extra-points', icon: Star,         label: 'Points' },
              { to: '/calendar',     icon: CalendarDays, label: 'Calendar' },
            ]
        ).map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                'flex-1 flex flex-col items-center gap-0.5 py-2 transition-colors',
                isActive ? 'text-blue-400' : 'text-slate-500'
              )
            }
          >
            <Icon className="w-5 h-5" />
            <span className="text-[10px] font-medium">{label}</span>
          </NavLink>
        ))}
        <button
          onClick={() => setMobileOpen(true)}
          className="flex-1 flex flex-col items-center gap-0.5 py-2 text-slate-500"
        >
          <Menu className="w-5 h-5" />
          <span className="text-[10px] font-medium">More</span>
        </button>
      </nav>

      {/* Mobile More Drawer */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <div className="relative bg-slate-900 rounded-t-2xl border-t border-slate-700 p-4 space-y-1">
            <div className="flex justify-between items-center mb-3">
              <div>
                <p className="text-xs text-slate-500">Signed in as</p>
                <p className="text-xs font-mono text-cyan-400">{user?.username}</p>
                {!isInstructor && activeSection && (
                  <div className="mt-0.5">
                    <p className={cn('text-xs font-bold', isCYBR ? 'text-blue-400' : 'text-cyan-400')}>
                      {activeSection.courseCode}
                    </p>
                    <p className="text-[11px] text-slate-500 leading-tight">{activeSection.title}</p>
                  </div>
                )}
              </div>
              <button onClick={() => setMobileOpen(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            {/* Mobile course switch button */}
            {!isInstructor && availableSections.length > 1 && (
              <button
                onClick={() => { setMobileOpen(false); handleCourseSwitchClick(); }}
                className="flex items-center gap-3 w-full px-3 py-3 rounded-xl text-slate-300 hover:bg-slate-800 border border-slate-700 mb-2"
              >
                <Shield className="w-5 h-5 text-blue-400" />
                <span className="font-medium">Switch Course</span>
                <ChevronRight className="w-4 h-4 ml-auto text-slate-500" />
              </button>
            )}

            {navItems.slice(5).map(({ to, icon: Icon, label }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  cn('flex items-center gap-3 px-3 py-3 rounded-xl', isActive ? 'bg-blue-600/20 text-blue-400' : 'text-slate-300 hover:bg-slate-800')
                }
              >
                <Icon className="w-5 h-5" />
                <span className="font-medium">{label}</span>
              </NavLink>
            ))}
            <button
              onClick={handleLogout}
              className="flex items-center gap-3 w-full px-3 py-3 rounded-xl text-red-400 hover:bg-red-500/10"
            >
              <LogOut className="w-5 h-5" />
              <span className="font-medium">Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}
