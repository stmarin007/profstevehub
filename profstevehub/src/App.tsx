import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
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

function ProtectedRoute({ children, requireInstructor = false }: { children: React.ReactNode; requireInstructor?: boolean }) {
  const { isAuthenticated, user } = useAuthStore();
  if (!isAuthenticated) return <Navigate to="/" replace />;
  if (requireInstructor && user?.role !== 'instructor') return <Navigate to="/home" replace />;
  return <Layout>{children}</Layout>;
}

export default function App() {
  const { isAuthenticated } = useAuthStore();

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={isAuthenticated ? <Navigate to="/home" replace /> : <LoginPage />} />
        <Route path="/home" element={<ProtectedRoute><HomePage /></ProtectedRoute>} />
        <Route path="/schedule" element={<ProtectedRoute><SchedulePage /></ProtectedRoute>} />
        <Route path="/learn" element={<ProtectedRoute><LearnPage /></ProtectedRoute>} />
        <Route path="/labs" element={<ProtectedRoute><LabsPage /></ProtectedRoute>} />
        <Route path="/assignments" element={<ProtectedRoute><AssignmentsPage /></ProtectedRoute>} />
        <Route path="/resources"     element={<ProtectedRoute><ResourcesPage /></ProtectedRoute>} />
        <Route path="/extra-points"  element={<ProtectedRoute><ExtraPointsPage /></ProtectedRoute>} />
        <Route path="/calendar"      element={<ProtectedRoute><CalendarPage /></ProtectedRoute>} />
        <Route path="/help"          element={<ProtectedRoute><HelpPage /></ProtectedRoute>} />
        <Route path="/admin" element={<ProtectedRoute requireInstructor><AdminPage /></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
