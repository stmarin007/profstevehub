import { create } from 'zustand';
import type { User, CourseSection } from './mock-data';
import { MOCK_USER, MOCK_INSTRUCTOR, MOCK_SECTION, MOCK_SECTION_NS } from './mock-data';

interface AuthState {
  user: User | null;
  // activeSection is what the student is currently viewing
  activeSection: CourseSection | null;
  // allSections the user is enrolled in (for course picker)
  availableSections: CourseSection[];
  isAuthenticated: boolean;
  // After login, if student has multiple courses they see the picker first
  needsCoursePick: boolean;

  login: (asInstructor?: boolean) => void;
  pickSection: (section: CourseSection) => void;
  logout: () => void;
}

const ALL = [MOCK_SECTION, MOCK_SECTION_NS];

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  activeSection: null,
  availableSections: [],
  isAuthenticated: false,
  needsCoursePick: false,

  login: (asInstructor = false) => {
    const user = asInstructor ? MOCK_INSTRUCTOR : MOCK_USER;
    const available = ALL.filter((s) => user.enrolledSections.includes(s.sectionId));
    // Instructors land on first course; students with multiple courses see picker
    const needsPick = !asInstructor && available.length > 1;
    set({
      user,
      availableSections: available,
      activeSection: needsPick ? null : available[0] ?? null,
      isAuthenticated: true,
      needsCoursePick: needsPick,
    });
  },

  pickSection: (section) => set({ activeSection: section, needsCoursePick: false }),

  logout: () => set({
    user: null,
    activeSection: null,
    availableSections: [],
    isAuthenticated: false,
    needsCoursePick: false,
  }),
}));
