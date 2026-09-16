import { create } from 'zustand';
import type { CourseSection } from './mock-data';
import { MOCK_USER, MOCK_INSTRUCTOR, ALL_SECTIONS } from './mock-data';

export type InstructorView = 'all' | string;

export interface AuthUser {
  email: string;
  userId: string;
  username: string;
  firstName: string;
  lastName: string;
  role: 'student' | 'instructor';
  mustChangePassword?: boolean;
}

interface AuthState {
  user: AuthUser | null;
  activeSection: CourseSection | null;
  availableSections: CourseSection[];
  isAuthenticated: boolean;
  needsCoursePick: boolean;
  instructorView: InstructorView;
  isLoading: boolean; // true while restoring session on app load

  restoreSession: () => Promise<void>;
  loginWithCredentials: (email: string, password: string) => Promise<void>;
  activateWithCode: (data: {
    code: string; firstName: string; lastName: string;
    username: string; email: string; password: string;
  }) => Promise<{ isReturningStudent: boolean; enrolledCourse: { courseId: string; courseName: string } }>;
  pickSection: (section: CourseSection) => void;
  returnToCoursePicker: () => void;
  setInstructorView: (v: InstructorView) => void;
  addCourseWithCode: (code: string) => Promise<{ courseName: string }>;
  logout: () => Promise<void>;

  // Dev-only quick access (hidden in production by import.meta.env.DEV)
  login: (asInstructor?: boolean) => void;
}

function sectionsForStudent(courseIds: string[]): CourseSection[] {
  return ALL_SECTIONS.filter((s) => courseIds.includes(s.sectionId));
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  activeSection: null,
  availableSections: [],
  isAuthenticated: false,
  needsCoursePick: false,
  instructorView: 'all',
  isLoading: true,

  /** Called once on app mount — restores session from HttpOnly cookie */
  restoreSession: async () => {
    try {
      const res = await fetch('/api/auth/me');
      if (!res.ok) { set({ isLoading: false }); return; }
      const user: AuthUser = await res.json();

      if (user.role === 'instructor') {
        set({
          user,
          activeSection: null,
          availableSections: ALL_SECTIONS,
          isAuthenticated: true,
          needsCoursePick: false,
          instructorView: 'all',
          isLoading: false,
        });
      } else {
        // Fetch enrolled courses
        const coursesRes = await fetch('/api/student/courses');
        const courseList: { courseId: string }[] = coursesRes.ok ? await coursesRes.json() : [];
        const enrolled = sectionsForStudent(courseList.map((c) => c.courseId));
        set({
          user,
          activeSection: null,
          availableSections: enrolled,
          isAuthenticated: true,
          needsCoursePick: true,
          instructorView: 'all',
          isLoading: false,
        });
      }
    } catch {
      set({ isLoading: false });
    }
  },

  loginWithCredentials: async (email, password) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error ?? 'Login failed');
    }
    const user: AuthUser = await res.json();

    if (user.role === 'instructor') {
      set({
        user,
        activeSection: null,
        availableSections: ALL_SECTIONS,
        isAuthenticated: true,
        needsCoursePick: false,
        instructorView: 'all',
      });
    } else {
      const coursesRes = await fetch('/api/student/courses');
      const courseList: { courseId: string }[] = coursesRes.ok ? await coursesRes.json() : [];
      const enrolled = sectionsForStudent(courseList.map((c) => c.courseId));
      set({
        user,
        activeSection: null,
        availableSections: enrolled,
        isAuthenticated: true,
        needsCoursePick: true,
        instructorView: 'all',
      });
    }
  },

  activateWithCode: async (data) => {
    const res = await fetch('/api/auth/activate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error ?? 'Activation failed');
    }
    const result = await res.json();
    const user: AuthUser = {
      email: result.email,
      userId: result.userId,
      username: result.username,
      firstName: result.firstName,
      lastName: result.lastName,
      role: result.role,
    };
    const enrolled = sectionsForStudent([result.enrolledCourse.courseId]);
    set({
      user,
      activeSection: null,
      availableSections: enrolled,
      isAuthenticated: true,
      needsCoursePick: true,
      instructorView: 'all',
    });
    return { isReturningStudent: result.isReturningStudent, enrolledCourse: result.enrolledCourse };
  },

  pickSection: (section) => set({ activeSection: section, needsCoursePick: false }),
  returnToCoursePicker: () => set({ activeSection: null, needsCoursePick: true }),
  setInstructorView: (v) => set({ instructorView: v }),

  addCourseWithCode: async (code) => {
    const res = await fetch('/api/student/add-course', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error ?? 'Failed to activate code');
    }
    const { courseId, courseName } = await res.json() as { courseId: string; courseName: string };
    // Map to CourseSection and append to available sections
    const newSection = ALL_SECTIONS.find(s => s.sectionId === courseId);
    if (newSection) {
      set(state => ({
        availableSections: state.availableSections.some(s => s.sectionId === courseId)
          ? state.availableSections
          : [...state.availableSections, newSection],
        needsCoursePick: true,
      }));
    }
    return { courseName };
  },

  logout: async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    set({
      user: null,
      activeSection: null,
      availableSections: [],
      isAuthenticated: false,
      needsCoursePick: false,
      instructorView: 'all',
    });
  },

  // Dev-only quick login (stripped from production builds by Vite)
  login: (asInstructor = false) => {
    if (asInstructor) {
      set({
        user: { email: 'smarin@collin.edu', userId: MOCK_INSTRUCTOR.userId, username: MOCK_INSTRUCTOR.username, firstName: 'Steve', lastName: 'Marin', role: 'instructor' },
        activeSection: null, availableSections: ALL_SECTIONS,
        isAuthenticated: true, needsCoursePick: false, instructorView: 'all', isLoading: false,
      });
    } else {
      const enrolled = ALL_SECTIONS.filter((s) => MOCK_USER.enrolledSections.includes(s.sectionId));
      set({
        user: { email: 'alex.rivera@student.collin.edu', userId: MOCK_USER.userId, username: MOCK_USER.username, firstName: MOCK_USER.firstName, lastName: MOCK_USER.lastName, role: 'student' },
        activeSection: null, availableSections: enrolled,
        isAuthenticated: true, needsCoursePick: true, instructorView: 'all', isLoading: false,
      });
    }
  },
}));

// ── Pods store — tracks hasPods flag per sectionId ─────────────────────────
interface PodsState {
  hasPodsBySectionId: Record<string, boolean>;
  setHasPods: (sectionId: string, hasPods: boolean) => void;
}

export const usePodsStore = create<PodsState>((set) => ({
  hasPodsBySectionId: {},
  setHasPods: (sectionId, hasPods) =>
    set((s) => ({ hasPodsBySectionId: { ...s.hasPodsBySectionId, [sectionId]: hasPods } })),
}));
