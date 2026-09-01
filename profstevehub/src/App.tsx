import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store';
import Layout from './components/Layout';
import TermsOfUseModal from './components/TermsOfUseModal';
import LiveMessageBanner from './components/LiveMessageBanner';
import LoginPage from './pages/LoginPage';
import CourseSelectorPage from './pages/CourseSelectorPage';
import ChangePasswordPage from './pages/ChangePasswordPage';
import HomePage from './pages/HomePage';
import SchedulePage from './pages/SchedulePage';
import LearnPage from './pages/LearnPage';
import LabsPage from './pages/LabsPage';
import AssignmentsPage from './pages/AssignmentsPage';
import ResourcesPage from './pages/ResourcesPage';
import HelpPage from './pages/HelpPage';
import AdminPage from './pages/AdminPage';
import ExtraPointsPage from './pages/ExtraPointsPage';
import CalendarPage from './pages/CalendarPage';
import GradesPage from './pages/GradesPage';
import QuizzesPage from './pages/QuizzesPage';
import CodesPage from './pages/instructor/CodesPage';

/**
 * Guards authenticated routes.
 * If the user must change their password they are always redirected there first.
 * Students who haven't picked a course yet are redirected to the course selector.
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
  const [tosAccepted, setTosAccepted] = useState<boolean | null>(null);

  // Restore session from HttpOnly cookie on app load
  useEffect(() => { restoreSession(); }, [restoreSession]);

  // Check TOS status when user logs in
  useEffect(() => {
    if (!isAuthenticated || !user) { setTosAccepted(null); return; }
    // Instructors don't need TOS
    if (user.role === 'instructor') { setTosAccepted(true); return; }
    // Check DB field OR localStorage fallback (localStorage survives session refresh during course pick)
    const localKey = `tos_accepted_${user.email ?? 'student'}`;
    const hasAccepted = !!(user as any).tosAcceptedAt || localStorage.getItem(localKey) === 'true';
    setTosAccepted(hasAccepted);
  }, [isAuthenticated, user]);

  // Show nothing while checking session (avoids flash of login page)
  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <BrowserRouter>
      {/* Live message banner — shown above all content for students */}
      {isAuthenticated && user?.role === 'student' && <LiveMessageBanner />}

      {/* TOS Gate — blocks navigation for students who haven't accepted */}
      {isAuthenticated && user?.role !== 'instructor' && tosAccepted === false && (
        <TermsOfUseModal onAccept={() => {
          const localKey = `tos_accepted_${(user as any)?.email ?? 'student'}`;
          localStorage.setItem(localKey, 'true');
          setTosAccepted(true);
        }} />
      )}

      <Routes>
        {/* Public: login */}
        <Route
          path="/"
          element={
            !isAuthenticated ? <LoginPage /> :
            user?.mustChangePassword ? <Navigate to="/change-password" replace /> :
            needsCoursePick ? <Navigate to="/select-course" replace /> :
            <Navigate to="/home" replace />
          }
        />

        {/* Course selector — authenticated students who haven't picked yet */}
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
        <Route path="/assignments"  element={<ProtectedRoute><AssignmentsPage /></ProtectedRoute>} />
        <Route path="/resources"    element={<ProtectedRoute><ResourcesPage /></ProtectedRoute>} />
        <Route path="/extra-points" element={<ProtectedRoute><ExtraPointsPage /></ProtectedRoute>} />
        <Route path="/calendar"     element={<ProtectedRoute><CalendarPage /></ProtectedRoute>} />
        <Route path="/grades"       element={<ProtectedRoute><GradesPage /></ProtectedRoute>} />
        <Route path="/quizzes"      element={<ProtectedRoute><QuizzesPage /></ProtectedRoute>} />
        <Route path="/help"         element={<ProtectedRoute><HelpPage /></ProtectedRoute>} />
        <Route path="/admin"        element={<ProtectedRoute requireInstructor><AdminPage /></ProtectedRoute>} />
        <Route path="/codes"        element={<ProtectedRoute requireInstructor><CodesPage /></ProtectedRoute>} />

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

