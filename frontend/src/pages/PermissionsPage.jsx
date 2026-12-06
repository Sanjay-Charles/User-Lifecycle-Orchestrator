import { useEffect, useState } from 'react';
import { KeyRound } from 'lucide-react';
import { extractApiError, rolesApi } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useAsyncData } from '../hooks/useAsyncData';
import { ErrorBanner, LoadingSpinner, SuccessBanner } from '../components/StateFeedback';

export default function PermissionsPage() {
  const { hasPermission } = useAuth();
  const canEdit = hasPermission('permission.manage');

  const { data, loading, error, reload } = useAsyncData(async () => {
    const [rolesRes, permsRes] = await Promise.all([
      rolesApi.list({ limit: 50 }),
      rolesApi.listPermissions({ limit: 100 })
    ]);
    return { roles: rolesRes.data || [], permissions: permsRes.data || [] };
  }, []);

  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [checkedIds, setCheckedIds] = useState(new Set());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState('');

  useEffect(() => {
    if (data?.roles?.length && !selectedRoleId) {
      setSelectedRoleId(String(data.roles[0].id));
    }
  }, [data, selectedRoleId]);

  useEffect(() => {
    const role = data?.roles?.find((r) => String(r.id) === String(selectedRoleId));
    if (role) {
      setCheckedIds(new Set(role.permissions.map((p) => p.id)));
    }
  }, [data, selectedRoleId]);

  const togglePerm = (permId) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(permId)) next.delete(permId);
      else next.add(permId);
      return next;
    });
  };

  const handleSave = async () => {
    setSaveError('');
    setSaveSuccess('');
    setSaving(true);
    try {
      await rolesApi.setPermissions(selectedRoleId, { permissionIds: Array.from(checkedIds) });
      setSaveSuccess('Role permissions saved. Changes apply immediately to active sessions.');
      reload();
    } catch (err) {
      setSaveError(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading permissions matrix..." />;
  if (error) return <ErrorBanner message={error} onRetry={reload} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Permission Management</h1>
        <p className="text-sm text-slate-400">
          Configure granular role-permission mappings. You cannot grant permissions you do not hold.
        </p>
      </div>

      <ErrorBanner message={saveError} />
      <SuccessBanner message={saveSuccess} />

      <div className="rounded-xl border border-slate-800 bg-navy-900 p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <KeyRound className="h-5 w-5 text-blue-400" />
            <label className="text-sm font-medium text-slate-300">Target Role:</label>
            <select
              value={selectedRoleId}
              onChange={(e) => setSelectedRoleId(e.target.value)}
              className="rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
            >
              {data?.roles?.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.roleName}
                </option>
              ))}
            </select>
          </div>

          {canEdit && (
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Role Permissions'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {data?.permissions?.map((perm) => {
            const checked = checkedIds.has(perm.id);
            return (
              <label
                key={perm.id}
                className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${
                  checked
                    ? 'border-blue-500/40 bg-blue-500/10'
                    : 'border-slate-800 bg-navy-950/60 hover:border-slate-700'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={checked}
                  onChange={() => togglePerm(perm.id)}
                  className="mt-1 rounded border-slate-600 bg-navy-950 text-blue-500"
                />
                <div>
                  <p className="text-xs font-mono font-semibold text-white">{perm.name}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">{perm.description}</p>
                </div>
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}
