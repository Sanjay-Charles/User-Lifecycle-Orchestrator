import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import DashboardLayout from './layouts/DashboardLayout';
import ProtectedRoute from './components/ProtectedRoute';

import LoginPage from './pages/LoginPage';
import ChangePasswordPage from './pages/ChangePasswordPage';
import DashboardPage from './pages/DashboardPage';
import UsersPage from './pages/UsersPage';
import AddUserPage from './pages/AddUserPage';
import UserProfilePage from './pages/UserProfilePage';
import RolesPage from './pages/RolesPage';
import PermissionsPage from './pages/PermissionsPage';
import OnboardingPage from './pages/OnboardingPage';
import RoleModificationPage from './pages/RoleModificationPage';
import OffboardingPage from './pages/OffboardingPage';
import SecurityMonitoringPage from './pages/SecurityMonitoringPage';
import SecurityAlertsPage from './pages/SecurityAlertsPage';
import AuditLogsPage from './pages/AuditLogsPage';
import ReportsPage from './pages/ReportsPage';

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route
          path="/change-password"
          element={
            <ProtectedRoute allowPasswordChangePending>
              <div className="min-h-screen bg-navy-950 p-6 flex items-center justify-center">
                <div className="w-full max-w-lg">
                  <ChangePasswordPage />
                </div>
              </div>
            </ProtectedRoute>
          }
        />

        <Route
          element={
            <ProtectedRoute>
              <DashboardLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/profile" element={<UserProfilePage />} />

          <Route
            path="/users"
            element={
              <ProtectedRoute permission="user.read">
                <UsersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/users/new"
            element={
              <ProtectedRoute permission="user.create">
                <AddUserPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/users/:id"
            element={
              <ProtectedRoute permission="user.read">
                <UserProfilePage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/roles"
            element={
              <ProtectedRoute anyPermission={['role.manage', 'role.assign', 'user.read']}>
                <RolesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/permissions"
            element={
              <ProtectedRoute anyPermission={['permission.manage', 'role.manage']}>
                <PermissionsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/lifecycle/onboard"
            element={
              <ProtectedRoute permission="lifecycle.onboard">
                <OnboardingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lifecycle/modify-role"
            element={
              <ProtectedRoute permission="lifecycle.modify">
                <RoleModificationPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lifecycle/offboard"
            element={
              <ProtectedRoute permission="lifecycle.offboard">
                <OffboardingPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/security/monitoring"
            element={
              <ProtectedRoute permission="alert.view">
                <SecurityMonitoringPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/security/alerts"
            element={
              <ProtectedRoute permission="alert.view">
                <SecurityAlertsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/audit-logs"
            element={
              <ProtectedRoute permission="audit.view">
                <AuditLogsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports"
            element={
              <ProtectedRoute permission="report.view">
                <ReportsPage />
              </ProtectedRoute>
            }
          />
        </Route>

        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AuthProvider>
  );
}
