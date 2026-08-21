import { useNavigate, useLocation } from 'react-router-dom';
import { Settings } from 'lucide-react';
import { useAuthStore } from '../store';

/**
 * Floating action button visible ONLY to instructors.
 * From any page, clicking it takes the instructor directly to the Admin panel.
 * Makes it fast to flip between student view and admin management without
 * navigating through the sidebar.
 */
export default function AdminFAB() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();

  if (user?.role !== 'instructor') return null;
  if (location.pathname === '/admin') return null; // already on admin

  return (
    <button
      onClick={() => navigate('/admin')}
      title="Open Admin Panel"
      className="fixed bottom-24 md:bottom-6 right-4 z-40 flex items-center gap-2 bg-blue-600 hover:bg-blue-500 active:scale-95 text-white text-xs font-bold px-3 py-2.5 rounded-full shadow-lg shadow-blue-600/30 transition-all group"
    >
      <Settings className="w-4 h-4 group-hover:rotate-45 transition-transform duration-300" />
      <span className="hidden sm:inline">Admin Panel</span>
    </button>
  );
}
