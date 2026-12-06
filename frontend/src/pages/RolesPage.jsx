import { useState } from 'react';
import { Shield } from 'lucide-react';
import { extractApiError, rolesApi } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useAsyncData } from '../hooks/useAsyncData';
import { EmptyState, ErrorBanner, LoadingSpinner, SuccessBanner } from '../components/StateFeedback';

export default function RolesPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('role.manage');

  const { data, loading, error, reload } = useAsyncData(() => rolesApi.list({ limit: 50 }), []);
  const [roleName, setRoleName] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const handleCreate = async (e) => {
    e.preventDefault();
    setActionError('');
    setActionSuccess('');
    setSubmitting(true);
    try {
      await rolesApi.create({ roleName, description, permissionIds: [] });
      setActionSuccess(`Created role '${roleName}'. Configure its permissions in Permission Management.`);
      setRoleName('');
      setDescription('');
      reload();
    } catch (err) {
      setActionError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading RBAC roles..." />;
  if (error) return <ErrorBanner message={error} onRetry={reload} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Role Management</h1>
        <p className="text-sm text-slate-400">
          Inspect RBAC roles, assigned user counts, and effective role permissions.
        </p>
      </div>

      {canManage && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-slate-800 bg-navy-900 p-5 space-y-3"
        >
          <h2 className="text-sm font-semibold text-white">Create Custom Role</h2>
          <ErrorBanner message={actionError} />
          <SuccessBanner message={actionSuccess} />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={roleName}
              onChange={(e) => setRoleName(e.target.value)}
              placeholder="Role name (e.g. Compliance Auditor)"
              className="rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
            />
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Role purpose and scope"
              className="sm:col-span-2 rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {submitting ? 'Creating...' : 'Create Role'}
          </button>
        </form>
      )}

      {!data?.data?.length ? (
        <EmptyState title="No roles found" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.data.map((role) => (
            <div
              key={role.id}
              className="rounded-xl border border-slate-800 bg-navy-900 p-5 flex flex-col justify-between space-y-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Shield className="h-4 w-4 text-blue-400" />
                    <h3 className="text-base font-semibold text-white">{role.roleName}</h3>
                  </div>
                  <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs text-slate-300">
                    {role.userCount} user(s)
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-400">{role.description}</p>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-800">
                {role.permissions?.length ? (
                  role.permissions.map((p) => (
                    <span
                      key={p.id}
                      className="rounded border border-slate-700 bg-navy-950 px-2 py-0.5 text-[11px] font-mono text-slate-300"
                    >
                      {p.name}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-slate-500">No permissions assigned</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
