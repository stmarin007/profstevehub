import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store';
import Layout from './components/Layout';
import LiveMessageBanner from './components/LiveMessageBanner';
import LoginPage from './pages/LoginPage';
import CourseSelectorPage from './pages/CourseSelectorPage';
import ChangePasswordPage from './pages/ChangePasswordPage';
import HomePage from './pages/HomePage';
import SchedulePage from './pages/SchedulePage';
import LearnPage from './pages/LearnPage';
import LabsPage from './pages/LabsPage';
import LabGuidePage from './pages/LabGuidePage';
import AssignmentsPage from './pages/AssignmentsPage';
import ResourcesPage from './pages/ResourcesPage';
import HelpPage from './pages/HelpPage';
import AdminPage from './pages/AdminPage';
import ExtraPointsPage from './pages/ExtraPointsPage';
import CalendarPage from './pages/CalendarPage';
import GradesPage from './pages/GradesPage';
import QuizzesPage from './pages/QuizzesPage';
import PodsPage from './pages/PodsPage';
import FinalProjectPage from './pages/FinalProjectPage';
import CodesPage from './pages/instructor/CodesPage';
import TermsOfUsePage from './pages/TermsOfUsePage';

import React from 'react';

/** Catches any thrown JS errors and shows them visibly instead of a blank page */
class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (this.state.error) {
      const err = this.state.error as Error;
      return (
        <div className="min-h-screen bg-slate-950 flex items-center justify-center p-8">
          <div className="bg-red-900/30 border border-red-700 rounded-2xl p-6 max-w-xl w-full space-y-3">
            <p className="text-red-300 font-bold text-sm">⚠ App Error (share this with your instructor)</p>
            <pre className="text-red-200 text-xs whitespace-pre-wrap break-all">{err.message}</pre>
            <pre className="text-slate-400 text-xs whitespace-pre-wrap break-all">{err.stack?.slice(0, 400)}</pre>
            <button onClick={() => window.location.href = '/'} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-xl text-sm">
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * Guards authenticated routes.
 */
function ProtectedRoute({ children, requireInstructor = false }: { children: React.ReactNode; requireInstructor?: boolean }) {
  const { isAuthenticated, needsCoursePick, user } = useAuthStore();

  if (!isAuthenticated) return <Navigate to="/" replace />;
  if (user?.mustChangePassword) return <Navigate to="/change-password" replace />;
  if (needsCoursePick) return <Navigate to="/select-course" replace />;
  if (requireInstructor && user?.role !== 'instructor') return <Navigate to="/home" replace />;

  return <Layout>{children}</Layout>;
}

export default function App() {
  const { isAuthenticated, needsCoursePick, isLoading, restoreSession, user } = useAuthStore();

  // Restore session from HttpOnly cookie on app load
  useEffect(() => { restoreSession(); }, [restoreSession]);

  // Show nothing while checking session
  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <ErrorBoundary>
    <BrowserRouter>
      {/* Live message banner — students only */}
      {isAuthenticated && user?.role === 'student' && <LiveMessageBanner />}

      <Routes>
        {/* Public */}
        <Route
          path="/"
          element={
            !isAuthenticated ? <LoginPage /> :
            user?.mustChangePassword ? <Navigate to="/change-password" replace /> :
            needsCoursePick ? <Navigate to="/select-course" replace /> :
            <Navigate to="/home" replace />
          }
        />

        {/* Terms of Use — public, opens in any context */}
        <Route path="/terms" element={<TermsOfUsePage />} />

        {/* Course selector */}
        <Route
          path="/select-course"
          element={
            !isAuthenticated ? <Navigate to="/" replace /> :
            user?.mustChangePassword ? <Navigate to="/change-password" replace /> :
            <CourseSelectorPage />
          }
        />

        {/* Password change — required when mustChangePassword is true */}
        <Route
          path="/change-password"
          element={
            !isAuthenticated ? <Navigate to="/" replace /> :
            <ChangePasswordPage />
          }
        />

        {/* Protected app routes */}
        <Route path="/home"         element={<ProtectedRoute><HomePage /></ProtectedRoute>} />
        <Route path="/schedule"     element={<ProtectedRoute><SchedulePage /></ProtectedRoute>} />
        <Route path="/learn"        element={<ProtectedRoute><LearnPage /></ProtectedRoute>} />
        <Route path="/labs"         element={<ProtectedRoute><LabsPage /></ProtectedRoute>} />
        <Route path="/labs/guide/:guideId" element={<ProtectedRoute><LabGuidePage /></ProtectedRoute>} />
        <Route path="/assignments"  element={<ProtectedRoute><AssignmentsPage /></ProtectedRoute>} />
        <Route path="/resources"    element={<ProtectedRoute><ResourcesPage /></ProtectedRoute>} />
        <Route path="/extra-points" element={<ProtectedRoute><ExtraPointsPage /></ProtectedRoute>} />
        <Route path="/calendar"     element={<ProtectedRoute><CalendarPage /></ProtectedRoute>} />
        <Route path="/grades"       element={<ProtectedRoute><GradesPage /></ProtectedRoute>} />
        <Route path="/quizzes"      element={<ProtectedRoute><QuizzesPage /></ProtectedRoute>} />
        <Route path="/pods"          element={<ProtectedRoute><PodsPage /></ProtectedRoute>} />
        <Route path="/final-project" element={<ProtectedRoute><FinalProjectPage /></ProtectedRoute>} />
        <Route path="/help"         element={<ProtectedRoute><HelpPage /></ProtectedRoute>} />
        <Route path="/admin"        element={<ProtectedRoute requireInstructor><AdminPage /></ProtectedRoute>} />
        <Route path="/codes"        element={<ProtectedRoute requireInstructor><CodesPage /></ProtectedRoute>} />

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
    </ErrorBoundary>
  );
}


