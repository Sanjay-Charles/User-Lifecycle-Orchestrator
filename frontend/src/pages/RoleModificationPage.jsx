import { useState } from 'react';
import { ArrowRightLeft, MinusCircle, PlusCircle } from 'lucide-react';
import { extractApiError, lifecycleApi, rolesApi, usersApi } from '../services/api';
import { useAsyncData } from '../hooks/useAsyncData';
import { ErrorBanner, LoadingSpinner, SuccessBanner } from '../components/StateFeedback';

export default function RoleModificationPage() {
  const { data, loading, error, reload } = useAsyncData(async () => {
    const [usersRes, rolesRes] = await Promise.all([
      usersApi.list({ limit: 100 }),
      rolesApi.list({ limit: 50 })
    ]);
    return {
      users: (usersRes.data || []).filter((u) => u.status !== 'Deactivated'),
      roles: rolesRes.data || []
    };
  }, []);

  const [userId, setUserId] = useState('');
  const [newRoleId, setNewRoleId] = useState('');
  const [department, setDepartment] = useState('');
  const [designation, setDesignation] = useState('');
  const [reason, setReason] = useState('');
  const [preview, setPreview] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const handleUserChange = (selectedId) => {
    setUserId(selectedId);
    setPreview(null);
    const found = data?.users?.find((u) => String(u.id) === String(selectedId));
    if (found) {
      setDepartment(found.department || '');
      setDesignation(found.designation || '');
    }
  };

  const handlePreview = async () => {
    if (!userId || !newRoleId) return;
    setActionError('');
    setPreviewing(true);
    try {
      const res = await lifecycleApi.previewRoleChange({ userId, newRoleId });
      setPreview(res);
    } catch (err) {
      setActionError(extractApiError(err));
    } finally {
      setPreviewing(false);
    }
  };

  const handleConfirm = async (e) => {
    e.preventDefault();
    setActionError('');
    setActionSuccess('');
    setSubmitting(true);
    try {
      const res = await lifecycleApi.modifyRole({
        userId: Number(userId),
        newRoleId: Number(newRoleId),
        department: department || undefined,
        designation: designation || undefined,
        reason
      });
      setActionSuccess(
        `Updated ${res.user.email} to role '${res.user.roles?.[0]?.name || ''}'. Permissions applied immediately.`
      );
      setPreview(null);
      setReason('');
      reload();
    } catch (err) {
      setActionError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading users and roles..." />;
  if (error) return <ErrorBanner message={error} onRetry={reload} />;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Role &amp; Access Modification</h1>
        <p className="text-sm text-slate-400">
          Preview current vs proposed permissions, confirm role transition, and record role history &amp; audit trail.
        </p>
      </div>

      <ErrorBanner message={actionError} />
      <SuccessBanner message={actionSuccess} />

      <form
        onSubmit={handleConfirm}
        className="rounded-xl border border-slate-800 bg-navy-900 p-6 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-300">Select Employee</label>
            <select
              required
              value={userId}
              onChange={(e) => handleUserChange(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
            >
              <option value="">Choose user...</option>
              {data?.users?.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} ({u.email}) — {u.roles?.map((r) => r.name).join(', ') || 'No Role'}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300">Proposed Role</label>
            <select
              required
              value={newRoleId}
              onChange={(e) => {
                setNewRoleId(e.target.value);
                setPreview(null);
              }}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
            >
              <option value="">Choose new role...</option>
              {data?.roles?.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.roleName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300">Department</label>
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300">Designation</label>
            <input
              type="text"
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300">Change Reason</label>
          <input
            type="text"
            required
            minLength={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Internal promotion or team transfer"
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
          />
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={!userId || !newRoleId || previewing}
            onClick={handlePreview}
            className="rounded-lg border border-blue-500/40 bg-blue-600/15 px-4 py-2 text-sm font-semibold text-blue-300 hover:bg-blue-600/25 disabled:opacity-40"
          >
            {previewing ? 'Computing Diff...' : 'Preview Permission Changes'}
          </button>

          <button
            type="submit"
            disabled={submitting || !userId || !newRoleId || !reason}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-40"
          >
            <ArrowRightLeft className="h-4 w-4" />
            <span>{submitting ? 'Applying...' : 'Confirm Role Modification'}</span>
          </button>
        </div>
      </form>

      {preview && (
        <div className="rounded-xl border border-slate-800 bg-navy-900 p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white">
            Permission Impact Preview: {preview.user.email} → {preview.proposedRole.name}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-4">
              <p className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                <PlusCircle className="h-4 w-4" />
                Permissions Granted ({preview.diff.added.length})
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {preview.diff.added.length ? (
                  preview.diff.added.map((p) => (
                    <span
                      key={p}
                      className="rounded bg-emerald-500/15 px-2 py-0.5 text-xs font-mono text-emerald-200"
                    >
                      +{p}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-slate-400">None</span>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-rose-500/30 bg-rose-950/20 p-4">
              <p className="text-xs font-semibold text-rose-300 flex items-center gap-1.5">
                <MinusCircle className="h-4 w-4" />
                Permissions Revoked ({preview.diff.removed.length})
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {preview.diff.removed.length ? (
                  preview.diff.removed.map((p) => (
                    <span
                      key={p}
                      className="rounded bg-rose-500/15 px-2 py-0.5 text-xs font-mono text-rose-200"
                    >
                      -{p}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-slate-400">None</span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
