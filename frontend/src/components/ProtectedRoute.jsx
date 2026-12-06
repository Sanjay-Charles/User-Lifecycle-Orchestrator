import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { LoadingSpinner } from './StateFeedback';

export default function ProtectedRoute({
  children,
  permission,
  anyPermission,
  allowPasswordChangePending = false
}) {
  const { user, loading, hasPermission, hasAnyPermission } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-navy-950 flex items-center justify-center">
        <LoadingSpinner label="Verifying active session..." />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (user.mustChangePassword && !allowPasswordChangePending) {
    return <Navigate to="/change-password" replace />;
  }

  if (permission && !hasPermission(permission)) {
    return (
      <div className="rounded-xl border border-red-900/60 bg-red-950/30 p-6 text-red-200">
        <h2 className="text-lg font-semibold">Access Restricted (403)</h2>
        <p className="mt-1 text-sm text-red-300/80">
          Your current role does not hold the required <code className="text-red-200">{permission}</code> permission.
        </p>
      </div>
    );
  }

  if (anyPermission && !hasAnyPermission(anyPermission)) {
    return (
      <div className="rounded-xl border border-red-900/60 bg-red-950/30 p-6 text-red-200">
        <h2 className="text-lg font-semibold">Access Restricted (403)</h2>
        <p className="mt-1 text-sm text-red-300/80">
          You do not hold any of the permissions required to view this resource.
        </p>
      </div>
    );
  }

  return children;
}
