import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import ProtectedRoute from './components/layout/ProtectedRoute';
import AppLayout from './components/layout/AppLayout';

import AuthPage from './pages/auth/AuthPage';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage';
import ResetPasswordPage from './pages/auth/ResetPasswordPage';
import VerifyEmailPage from './pages/auth/VerifyEmailPage';
import AdminDashboardPage from './pages/dashboard/AdminDashboardPage';
import MemberDashboardPage from './pages/dashboard/MemberDashboardPage';
import MembersPage from './pages/members/MembersPage';
import MemberDetailPage from './pages/members/MemberDetailPage';
import ProjectsPage from './pages/projects/ProjectsPage';
import ProjectDetailPage from './pages/projects/ProjectDetailPage';
import TasksPage from './pages/tasks/TasksPage';
import AttendancePage from './pages/attendance/AttendancePage';
import DailyUpdatesPage from './pages/updates/DailyUpdatesPage';
import ReportsPage from './pages/reports/ReportsPage';
import LeavePage from './pages/leave/LeavePage';
import PaymentsPage from './pages/payments/PaymentsPage';
import ResourcesPage from './pages/resources/ResourcesPage';
import DocumentsPage from './pages/documents/DocumentsPage';
import NotificationsPage from './pages/notifications/NotificationsPage';
import AuditLogsPage from './pages/audit/AuditLogsPage';
import SettingsPage from './pages/settings/SettingsPage';
import ProfilePage from './pages/profile/ProfilePage';

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/auth" replace />;
  return <Navigate to={user.role === 'member' ? '/member-dashboard' : '/dashboard'} replace />;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Toaster position="top-right" toastOptions={{ duration: 3500 }} />
          <Routes>
            {/* Public Auth Routes */}
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />

            {/* Protected App Routes */}
            <Route
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute roles={['admin', 'manager']}>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/member-dashboard" element={<MemberDashboardPage />} />
              <Route
                path="/members"
                element={
                  <ProtectedRoute roles={['admin', 'manager']}>
                    <MembersPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/members/:id" element={<MemberDetailPage />} />
              <Route path="/projects" element={<ProjectsPage />} />
              <Route path="/projects/:id" element={<ProjectDetailPage />} />
              <Route path="/tasks" element={<TasksPage />} />
              <Route path="/attendance" element={<AttendancePage />} />
              <Route path="/daily-updates" element={<DailyUpdatesPage />} />
              <Route
                path="/reports"
                element={
                  <ProtectedRoute roles={['admin', 'manager']}>
                    <ReportsPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/leave" element={<LeavePage />} />
              <Route path="/payments" element={<PaymentsPage />} />
              <Route
                path="/resources"
                element={
                  <ProtectedRoute roles={['admin', 'manager']}>
                    <ResourcesPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/documents" element={<DocumentsPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route
                path="/audit-logs"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <AuditLogsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/settings"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <SettingsPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/profile" element={<ProfilePage />} />
            </Route>

            <Route path="/" element={<HomeRedirect />} />
            <Route path="*" element={<HomeRedirect />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

