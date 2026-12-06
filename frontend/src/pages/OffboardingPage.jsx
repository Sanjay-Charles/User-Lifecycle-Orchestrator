import { useState } from 'react';
import { ShieldOff, UserMinus } from 'lucide-react';
import { extractApiError, lifecycleApi, usersApi } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useAsyncData } from '../hooks/useAsyncData';
import StatusBadge from '../components/StatusBadge';
import { ErrorBanner, LoadingSpinner, SuccessBanner } from '../components/StateFeedback';

export default function OffboardingPage() {
  const { user: currentUser } = useAuth();
  const { data, loading, error, reload } = useAsyncData(
    () => usersApi.list({ limit: 100 }),
    []
  );

  const [selectedId, setSelectedId] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState('');
  const [offboardSummary, setOffboardSummary] = useState(null);

  const candidates = (data?.data || []).filter(
    (u) => u.status !== 'Deactivated' && Number(u.id) !== Number(currentUser?.id)
  );
  const selectedUser = candidates.find((u) => String(u.id) === String(selectedId));

  const handleOffboard = async (e) => {
    e.preventDefault();
    if (!selectedUser) return;
    setActionError('');
    setOffboardSummary(null);
    setSubmitting(true);
    try {
      const res = await lifecycleApi.offboard({
        userId: selectedUser.id,
        reason
      });
      setOffboardSummary(res);
      setSelectedId('');
      setReason('');
      reload();
    } catch (err) {
      setActionError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading active accounts..." />;
  if (error) return <ErrorBanner message={error} onRetry={reload} />;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Employee Offboarding</h1>
        <p className="text-sm text-slate-400">
          Deactivates account, revokes all roles and permissions, terminates active server-side sessions immediately, and records offboarding reason.
        </p>
      </div>

      <ErrorBanner message={actionError} />
      {offboardSummary && (
        <SuccessBanner
          message={`Offboarded ${offboardSummary.email}: revoked ${offboardSummary.revokedRoles?.length || 0} role(s) and ${offboardSummary.sessionsRevoked} active session(s).`}
          onDismiss={() => setOffboardSummary(null)}
        />
      )}

      <form
        onSubmit={handleOffboard}
        className="rounded-xl border border-slate-800 bg-navy-900 p-6 space-y-5"
      >
        <div>
          <label className="block text-xs font-medium text-slate-300">Select User to Offboard</label>
          <select
            required
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
          >
            <option value="">Choose user...</option>
            {candidates.map((u) => (
              <option key={u.id} value={u.id}>
                {u.fullName} ({u.email}) — {u.status}
              </option>
            ))}
          </select>
        </div>

        {selectedUser && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-950/20 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-rose-200">
                <ShieldOff className="h-4 w-4" />
                <span>Access to be Revoked</span>
              </div>
              <StatusBadge value={selectedUser.status} />
            </div>

            <div>
              <p className="text-xs text-slate-400">Roles:</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {selectedUser.roles?.length ? (
                  selectedUser.roles.map((r) => (
                    <span
                      key={r.id}
                      className="rounded bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 text-xs text-rose-200"
                    >
                      {r.name}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-slate-500">None</span>
                )}
              </div>
            </div>

            <div>
              <p className="text-xs text-slate-400">
                Effective Permissions ({selectedUser.permissions?.length || 0}):
              </p>
              <div className="mt-1 flex flex-wrap gap-1">
                {selectedUser.permissions?.map((p) => (
                  <span
                    key={p}
                    className="rounded bg-navy-950 border border-slate-800 px-2 py-0.5 text-[11px] font-mono text-slate-300"
                  >
                    {p}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-300">Offboarding Reason</label>
          <textarea
            required
            minLength={3}
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Voluntary resignation, contract completion, or security termination"
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || !selectedUser || !reason}
          className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-40"
        >
          <UserMinus className="h-4 w-4" />
          <span>{submitting ? 'Offboarding...' : 'Confirm Offboarding & Revoke Sessions'}</span>
        </button>
      </form>
    </div>
  );
}
