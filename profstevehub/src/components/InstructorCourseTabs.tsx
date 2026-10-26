import { useAuthStore } from '../store';
import { cn } from '../lib';
import { MOCK_SECTION, MOCK_SECTION_NS, MOCK_SECTION_OS, MOCK_SECTION_TEST } from '../mock-data';
import { LayoutGrid, Lock } from 'lucide-react';

/** Ended courses — read-only on the server (keep in sync with api/src/lib/archive.ts). */
export const ARCHIVED_COURSE_IDS = ['sec-ns1-f26'];

const SECTIONS = [MOCK_SECTION, MOCK_SECTION_NS, MOCK_SECTION_OS, MOCK_SECTION_TEST];

/**
 * Shown at the top of every page for instructors.
 * Lets them toggle between viewing a specific course or all courses combined.
 */
export default function InstructorCourseTabs() {
  const { user, instructorView, setInstructorView } = useAuthStore();
  if (user?.role !== 'instructor') return null;

  return (
    <div className="flex items-center gap-2 mb-6 pb-4 border-b border-slate-800 flex-wrap">
      <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider mr-1">Viewing:</span>

      {/* All Courses */}
      <button
        onClick={() => setInstructorView('all')}
        className={cn(
          'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all',
          instructorView === 'all'
            ? 'bg-slate-700 border-slate-500 text-slate-100'
            : 'bg-slate-800/50 border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-600',
        )}
      >
        <LayoutGrid className="w-3.5 h-3.5" />
        All Courses
      </button>

      {/* Per-course buttons */}
      {SECTIONS.map((s) => {
        const isCYBR = s.courseCode === 'CYBR 4310';
        const isTest = s.sectionId === 'sec-test-f26';
        const isActive = instructorView === s.sectionId;
        return (
          <button
            key={s.sectionId}
            onClick={() => setInstructorView(s.sectionId)}
            className={cn(
              'px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all',
              isActive && isCYBR  && 'bg-blue-600 border-blue-500 text-white shadow-sm shadow-blue-500/20',
              isActive && !isCYBR && !isTest && 'bg-cyan-700 border-cyan-600 text-white shadow-sm shadow-cyan-500/20',
              isActive && isTest  && 'bg-amber-600 border-amber-500 text-white shadow-sm shadow-amber-500/20',
              !isActive && 'bg-slate-800/50 border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-600',
            )}
          >
            {ARCHIVED_COURSE_IDS.includes(s.sectionId) && <Lock className="inline w-3 h-3 mr-1 -mt-0.5" aria-label="Archived" />}
            {s.courseCode}
            <span className="hidden sm:inline ml-1.5 font-normal opacity-70">— {s.title}</span>
          </button>
        );
      })}
      {ARCHIVED_COURSE_IDS.includes(instructorView) && (
        <span className="w-full sm:w-auto sm:ml-auto flex items-center gap-1.5 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-1.5">
          <Lock className="w-3.5 h-3.5" /> Archived — read only. Viewing, exports and deletions still work; changes are blocked.
        </span>
      )}
    </div>
  );
}
