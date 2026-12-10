import { useState, useEffect, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import SearchModal from './SearchModal';
import AdminFAB from './AdminFAB';
import InstructorCourseTabs from './InstructorCourseTabs';
import PizzaPopup from './PizzaPopup';
import DroppedBanner from './DroppedBanner';

export default function Layout({ children }: { children: ReactNode }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const { pathname } = useLocation();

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
      <Sidebar onSearchOpen={() => setSearchOpen(true)} />
      <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      <AdminFAB />
      {/* End-of-course pizza pop-up — students only, renders nothing unless the instructor opened it */}
      <PizzaPopup />

      {/* Main content — pt-14 on mobile offsets the fixed top header */}
      <main className="md:ml-16 pt-14 md:pt-0 min-h-screen">
        <div className="w-full px-3 md:px-6 py-4 md:py-6">
          {/* Hide VIEWING bar on /admin — each section has its own inner course tabs */}
          {pathname !== '/admin' && <InstructorCourseTabs />}
          {/* Students marked dropped in the active course see a read-only notice */}
          <DroppedBanner />
          {children}
        </div>
      </main>
    </div>
  );
}
