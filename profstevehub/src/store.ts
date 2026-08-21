import { create } from 'zustand';
import type { User, CourseSection } from './mock-data';
import { MOCK_USER, MOCK_INSTRUCTOR, MOCK_SECTION, MOCK_SECTION_NS } from './mock-data';

// 'all' = instructor sees all courses; a sectionId = filtered to that course
export type InstructorView = 'all' | string;

interface AuthState {
  user: User | null;
  // Students: the course they selected from the course picker
  activeSection: CourseSection | null;
  // All sections this user is enrolled in (students) or teaching (instructor)
  availableSections: CourseSection[];
  isAuthenticated: boolean;
  // true = show the course selector landing page (students after login)
  needsCoursePick: boolean;
  // Instructor-only: which course to view, or 'all' for combined view
  instructorView: InstructorView;

  login: (asInstructor?: boolean) => void;
  // Demo: log in as any specific user (used by the demo persona selector)
  loginAs: (user: User) => void;
  // Student picks a course from the selector
  pickSection: (section: CourseSection) => void;
  // Student wants to go back to the course selector to switch
  returnToCoursePicker: () => void;
  // Instructor toggles between courses or all
  setInstructorView: (v: InstructorView) => void;
  logout: () => void;
}

const ALL = [MOCK_SECTION, MOCK_SECTION_NS];

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  activeSection: null,
  availableSections: [],
  isAuthenticated: false,
  needsCoursePick: false,
  instructorView: 'all',

  login: (asInstructor = false) => {
    if (asInstructor) {
      // Instructors always see all courses — no course picker
      set({
        user: MOCK_INSTRUCTOR,
        activeSection: null,
        availableSections: ALL,
        isAuthenticated: true,
        needsCoursePick: false,
        instructorView: 'all',
      });
    } else {
      // Students always land on the course picker first (even with 1 course)
      const enrolled = ALL.filter((s) => MOCK_USER.enrolledSections.includes(s.sectionId));
      set({
        user: MOCK_USER,
        activeSection: null,
        availableSections: enrolled,
        isAuthenticated: true,
        needsCoursePick: true,
        instructorView: 'all',
      });
    }
  },

  // Demo persona login — works for any user object
  loginAs: (user) => {
    const enrolled = ALL.filter((s) => user.enrolledSections.includes(s.sectionId));
    if (user.role === 'instructor') {
      set({ user, activeSection: null, availableSections: enrolled, isAuthenticated: true, needsCoursePick: false, instructorView: 'all' });
    } else {
      set({ user, activeSection: null, availableSections: enrolled, isAuthenticated: true, needsCoursePick: true, instructorView: 'all' });
    }
  },

  pickSection: (section) => set({ activeSection: section, needsCoursePick: false }),

  returnToCoursePicker: () => set({ activeSection: null, needsCoursePick: true }),

  setInstructorView: (v) => set({ instructorView: v }),

  logout: () => set({
    user: null,
    activeSection: null,
    availableSections: [],
    isAuthenticated: false,
    needsCoursePick: false,
    instructorView: 'all',
  }),
}));
