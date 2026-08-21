import { useState, useEffect, type ReactNode } from 'react';
import Sidebar from './Sidebar';
import SearchModal from './SearchModal';
import AdminFAB from './AdminFAB';
import InstructorCourseTabs from './InstructorCourseTabs';

export default function Layout({ children }: { children: ReactNode }) {
  const [searchOpen, setSearchOpen] = useState(false);

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  return (
    <div className="min-h-screen bg-slate-950">
      {/* Preview banner */}
      <div className="fixed top-0 left-0 right-0 h-6 bg-amber-500 text-amber-950 text-xs font-semibold text-center flex items-center justify-center z-50">
        ⚡ PREVIEW MODE — Data is simulated
      </div>

      <Sidebar onSearchOpen={() => setSearchOpen(true)} />
      <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      <AdminFAB />

      {/* Main content */}
      <main className="md:ml-16 pt-6 pb-20 md:pb-0 min-h-screen">
        <div className="max-w-5xl mx-auto px-4 py-6">
          {/* Instructor course filter tabs — shown on every page for instructors */}
          <InstructorCourseTabs />
          {children}
        </div>
      </main>
    </div>
  );
}
