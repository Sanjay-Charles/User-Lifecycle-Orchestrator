import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { History, KeyRound, Shield, UserCheck } from 'lucide-react';
import { extractApiError, rolesApi, usersApi } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useAsyncData } from '../hooks/useAsyncData';
import StatusBadge from '../components/StatusBadge';
import { ErrorBanner, LoadingSpinner, SuccessBanner } from '../components/StateFeedback';

export default function UserProfilePage() {
  const { id } = useParams();
  const { user: currentUser, hasPermission } = useAuth();
  const isOwnProfile = !id || Number(id) === Number(currentUser?.id);
  const canReadDirectory = hasPermission('user.read');

  const { data, loading, error, reload } = useAsyncData(async () => {
    if (!id) {
      return { user: currentUser, history: null, rolesList: [] };
    }
    const [uRes, hRes, rRes] = await Promise.all([
      usersApi.getById(id),
      usersApi.history(id),
      hasPermission('role.assign') ? rolesApi.list({ limit: 50 }) : Promise.resolve({ data: [] })
    ]);
    return { user: uRes.user, history: hRes, rolesList: rRes.data || [] };
  }, [id, currentUser?.id]);

  const targetUser = data?.user;
  const [editForm, setEditForm] = useState({ fullName: '', department: '', designation: '' });
  const [newStatus, setNewStatus] = useState('Active');
  const [statusReason, setStatusReason] = useState('');
  const [assignRoleId, setAssignRoleId] = useState('');
  const [historyTab, setHistoryTab] = useState('lifecycle');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  useEffect(() => {
    if (targetUser) {
      setEditForm({
        fullName: targetUser.fullName || '',
        department: targetUser.department || '',
        designation: targetUser.designation || ''
      });
      setNewStatus(targetUser.status || 'Active');
    }
  }, [targetUser]);

  if (loading) return <LoadingSpinner label="Loading user profile..." />;
  if (error) return <ErrorBanner message={error} onRetry={reload} />;
  if (!targetUser) return null;

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setActionError('');
    setActionSuccess('');
    try {
      await usersApi.update(targetUser.id, editForm);
      setActionSuccess('Profile details updated.');
      reload();
    } catch (err) {
      setActionError(extractApiError(err));
    }
  };

  const handleStatusChange = async (e) => {
    e.preventDefault();
    setActionError('');
    setActionSuccess('');
    try {
      await usersApi.updateStatus(targetUser.id, {
        status: newStatus,
        reason: statusReason || undefined
      });
      setActionSuccess(`Account status updated to ${newStatus}.`);
      setStatusReason('');
      reload();
    } catch (err) {
      setActionError(extractApiError(err));
    }
  };

  const handleAssignRole = async (e) => {
    e.preventDefault();
    if (!assignRoleId) return;
    setActionError('');
    setActionSuccess('');
    try {
      await usersApi.assignRole(targetUser.id, { roleId: Number(assignRoleId) });
      setActionSuccess('Role assigned. Effective permissions updated immediately.');
      setAssignRoleId('');
      reload();
    } catch (err) {
      setActionError(extractApiError(err));
    }
  };

  const handleRemoveRole = async (roleId) => {
    setActionError('');
    setActionSuccess('');
    try {
      await usersApi.removeRole(targetUser.id, roleId);
      setActionSuccess('Role revoked.');
      reload();
    } catch (err) {
      setActionError(extractApiError(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-blue-600/20 border border-blue-500/30 p-3 text-blue-400">
            <UserCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">{targetUser.fullName}</h1>
            <p className="text-sm text-slate-400">
              {targetUser.email} · {targetUser.department} · {targetUser.designation}
            </p>
          </div>
        </div>
        <StatusBadge value={targetUser.status} />
      </div>

      <ErrorBanner message={actionError} />
      <SuccessBanner message={actionSuccess} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Roles & Effective Permissions */}
        <div className="rounded-xl border border-slate-800 bg-navy-900 p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Shield className="h-4 w-4 text-blue-400" />
            <h2>Assigned Roles &amp; Effective Permissions</h2>
          </div>

          <div className="flex flex-wrap gap-2">
            {targetUser.roles?.length ? (
              targetUser.roles.map((r) => (
                <span
                  key={r.id}
                  className="inline-flex items-center gap-2 rounded-lg border border-blue-500/30 bg-blue-500/15 px-3 py-1 text-xs font-medium text-blue-200"
                >
                  {r.name}
                  {!isOwnProfile && hasPermission('role.assign') && (
                    <button
                      type="button"
                      onClick={() => handleRemoveRole(r.id)}
                      className="text-blue-300 hover:text-rose-300"
                      title="Revoke role"
                    >
                      ×
                    </button>
                  )}
                </span>
              ))
            ) : (
              <span className="text-xs text-slate-500">No roles assigned</span>
            )}
          </div>

          {!isOwnProfile && hasPermission('role.assign') && id && (
            <form onSubmit={handleAssignRole} className="flex gap-2 pt-2">
              <select
                value={assignRoleId}
                onChange={(e) => setAssignRoleId(e.target.value)}
                className="flex-1 rounded-lg border border-slate-700 bg-navy-950 px-3 py-1.5 text-xs text-white"
              >
                <option value="">Select role to add...</option>
                {data.rolesList.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.roleName}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Assign
              </button>
            </form>
          )}

          <div className="pt-2 border-t border-slate-800">
            <p className="text-xs font-medium text-slate-400 mb-2 flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5" />
              Effective Permissions ({targetUser.permissions?.length || 0})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {targetUser.permissions?.length ? (
                targetUser.permissions.map((perm) => (
                  <span
                    key={perm}
                    className="rounded border border-slate-700 bg-navy-950 px-2 py-0.5 text-[11px] font-mono text-slate-300"
                  >
                    {perm}
                  </span>
                ))
              ) : (
                <span className="text-xs text-slate-500">No effective permissions</span>
              )}
            </div>
          </div>
        </div>

        {/* Admin Actions when viewing via /users/:id */}
        {id && canReadDirectory && (
          <div className="space-y-4">
            {hasPermission('user.update') && (
              <form
                onSubmit={handleUpdateProfile}
                className="rounded-xl border border-slate-800 bg-navy-900 p-5 space-y-3"
              >
                <h2 className="text-sm font-semibold text-white">Update Account Details</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={editForm.fullName}
                    onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                    placeholder="Full Name"
                    className="rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={editForm.department}
                    onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                    placeholder="Department"
                    className="rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={editForm.designation}
                    onChange={(e) => setEditForm({ ...editForm, designation: e.target.value })}
                    placeholder="Designation"
                    className="rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-xs text-white"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-600"
                >
                  Save Details
                </button>
              </form>
            )}

            {!isOwnProfile && hasPermission('user.update') && (
              <form
                onSubmit={handleStatusChange}
                className="rounded-xl border border-slate-800 bg-navy-900 p-5 space-y-3"
              >
                <h2 className="text-sm font-semibold text-white">Account Status Control</h2>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-xs text-white"
                  >
                    <option value="Active">Active</option>
                    <option value="Pending">Pending</option>
                    <option value="Inactive">Inactive</option>
                    <option value="Deactivated">Deactivated</option>
                    <option value="Locked">Locked</option>
                  </select>
                  <input
                    type="text"
                    value={statusReason}
                    onChange={(e) => setStatusReason(e.target.value)}
                    placeholder="Reason for status change..."
                    className="flex-1 rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500"
                  >
                    Apply Status
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>

      {/* History */}
      {data?.history && (
        <div className="rounded-xl border border-slate-800 bg-navy-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <History className="h-4 w-4 text-blue-400" />
              <h2>Identity History</h2>
            </div>
            <div className="flex gap-2">
              {[
                { id: 'lifecycle', label: `Lifecycle (${data.history.lifecycleEvents?.length || 0})` },
                { id: 'roles', label: `Role Changes (${data.history.roleHistory?.length || 0})` },
                { id: 'logins', label: `Logins (${data.history.loginEvents?.length || 0})` }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setHistoryTab(t.id)}
                  className={`rounded-lg px-3 py-1 text-xs font-medium border ${
                    historyTab === t.id
                      ? 'border-blue-500/40 bg-blue-600/20 text-blue-200'
                      : 'border-slate-700 bg-navy-950 text-slate-400 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            {historyTab === 'lifecycle' && (
              <table className="w-full text-left text-xs">
                <thead className="bg-navy-950/60 text-slate-400 uppercase">
                  <tr>
                    <th className="px-3 py-2">Timestamp (UTC)</th>
                    <th className="px-3 py-2">Event</th>
                    <th className="px-3 py-2">Performed By</th>
                    <th className="px-3 py-2">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {data.history.lifecycleEvents.map((ev) => (
                    <tr key={ev.id}>
                      <td className="px-3 py-2 text-slate-400 whitespace-nowrap">
                        {new Date(ev.created_at).toISOString().replace('T', ' ').slice(0, 19)}
                      </td>
                      <td className="px-3 py-2 font-mono text-blue-300">{ev.event_type}</td>
                      <td className="px-3 py-2 text-slate-300">{ev.performed_by_email || 'System'}</td>
                      <td className="px-3 py-2 text-slate-400 font-mono">
                        {typeof ev.details === 'string' ? ev.details : JSON.stringify(ev.details)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {historyTab === 'roles' && (
              <table className="w-full text-left text-xs">
                <thead className="bg-navy-950/60 text-slate-400 uppercase">
                  <tr>
                    <th className="px-3 py-2">Changed At (UTC)</th>
                    <th className="px-3 py-2">Old Role</th>
                    <th className="px-3 py-2">New Role</th>
                    <th className="px-3 py-2">Changed By</th>
                    <th className="px-3 py-2">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {data.history.roleHistory.map((rh) => (
                    <tr key={rh.id}>
                      <td className="px-3 py-2 text-slate-400 whitespace-nowrap">
                        {new Date(rh.changed_at).toISOString().replace('T', ' ').slice(0, 19)}
                      </td>
                      <td className="px-3 py-2 text-slate-300">{rh.old_role_name || '—'}</td>
                      <td className="px-3 py-2 text-blue-300">{rh.new_role_name || 'Revoked'}</td>
                      <td className="px-3 py-2 text-slate-300">{rh.changed_by_email || 'System'}</td>
                      <td className="px-3 py-2 text-slate-400">{rh.reason || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {historyTab === 'logins' && (
              <table className="w-full text-left text-xs">
                <thead className="bg-navy-950/60 text-slate-400 uppercase">
                  <tr>
                    <th className="px-3 py-2">Timestamp (UTC)</th>
                    <th className="px-3 py-2">Event Type</th>
                    <th className="px-3 py-2">IP Address</th>
                    <th className="px-3 py-2">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {data.history.loginEvents.map((le) => (
                    <tr key={le.id}>
                      <td className="px-3 py-2 text-slate-400 whitespace-nowrap">
                        {new Date(le.created_at).toISOString().replace('T', ' ').slice(0, 19)}
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-200">{le.event_type}</td>
                      <td className="px-3 py-2 font-mono text-slate-300">{le.ip_address}</td>
                      <td className="px-3 py-2">
                        <StatusBadge value={le.success ? 'SUCCESS' : 'FAILED'} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
