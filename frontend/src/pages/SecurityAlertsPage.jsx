import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { extractApiError, securityApi } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useAsyncData } from '../hooks/useAsyncData';
import StatusBadge from '../components/StatusBadge';
import Pagination from '../components/Pagination';
import { EmptyState, ErrorBanner, LoadingSpinner, SuccessBanner } from '../components/StateFeedback';

export default function SecurityAlertsPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('alert.manage');

  const [page, setPage] = useState(1);
  const [severity, setSeverity] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [alertType, setAlertType] = useState('');

  const [activeAlertId, setActiveAlertId] = useState(null);
  const [nextStatus, setNextStatus] = useState('Investigating');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const { data, loading, error, reload } = useAsyncData(
    () =>
      securityApi.listAlerts({
        page,
        limit: 15,
        severity: severity || undefined,
        status: statusFilter || undefined,
        alertType: alertType || undefined
      }),
    [page, severity, statusFilter, alertType]
  );

  const openTriage = (alert) => {
    setActiveAlertId(alert.id);
    setNextStatus(alert.status === 'Open' ? 'Investigating' : alert.status);
    setNotes(alert.investigation_notes || '');
    setActionError('');
  };

  const handleSaveTriage = async (e) => {
    e.preventDefault();
    setActionError('');
    setActionSuccess('');
    setSaving(true);
    try {
      await securityApi.updateAlert(activeAlertId, {
        status: nextStatus,
        investigationNotes: notes
      });
      setActionSuccess(`Alert #${activeAlertId} updated to '${nextStatus}'.`);
      setActiveAlertId(null);
      reload();
    } catch (err) {
      setActionError(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Security Alerts</h1>
        <p className="text-sm text-slate-400">
          Investigate and resolve rule-triggered alerts with full investigation note history.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 rounded-xl border border-slate-800 bg-navy-900 p-4">
        <select
          value={severity}
          onChange={(e) => {
            setPage(1);
            setSeverity(e.target.value);
          }}
          className="rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
        >
          <option value="">All Severities</option>
          <option value="Critical">Critical</option>
          <option value="High">High</option>
          <option value="Medium">Medium</option>
          <option value="Low">Low</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
        >
          <option value="">All Statuses</option>
          <option value="Open">Open</option>
          <option value="Investigating">Investigating</option>
          <option value="Resolved">Resolved</option>
        </select>

        <input
          type="text"
          value={alertType}
          onChange={(e) => {
            setPage(1);
            setAlertType(e.target.value);
          }}
          placeholder="Filter by alert type (e.g. BRUTE_FORCE_LOCKOUT)"
          className="flex-1 min-w-[220px] rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white placeholder-slate-500"
        />
      </div>

      <ErrorBanner message={actionError || error} onRetry={reload} />
      <SuccessBanner message={actionSuccess} onDismiss={() => setActionSuccess('')} />

      {loading ? (
        <LoadingSpinner label="Loading security alerts..." />
      ) : !data?.data?.length ? (
        <EmptyState
          title="No security alerts found"
          description="No alerts match the current filter criteria."
        />
      ) : (
        <div className="space-y-4">
          {data.data.map((alert) => (
            <div
              key={alert.id}
              className="rounded-xl border border-slate-800 bg-navy-900 p-5 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 text-orange-400 shrink-0" />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-white">
                        #{alert.id} · {alert.alert_type}
                      </span>
                      <StatusBadge value={alert.severity} />
                      <StatusBadge value={alert.status} />
                    </div>
                    <p className="mt-1 text-sm text-slate-300">{alert.description}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      User: <strong>{alert.user_email || 'Unknown'}</strong> · Source IP:{' '}
                      <code className="text-slate-300">{alert.source_ip || '—'}</code> · Created:{' '}
                      {new Date(alert.created_at).toISOString().replace('T', ' ').slice(0, 19)} UTC
                    </p>
                  </div>
                </div>

                {canManage && (
                  <button
                    type="button"
                    onClick={() => openTriage(alert)}
                    className="rounded-lg border border-blue-500/40 bg-blue-600/15 px-3 py-1.5 text-xs font-semibold text-blue-300 hover:bg-blue-600/25"
                  >
                    Triage / Update
                  </button>
                )}
              </div>

              {alert.investigation_notes && (
                <div className="rounded-lg border border-slate-800 bg-navy-950 p-3 text-xs text-slate-300">
                  <span className="font-semibold text-slate-400">Investigation Notes: </span>
                  {alert.investigation_notes}
                </div>
              )}

              {activeAlertId === alert.id && (
                <form
                  onSubmit={handleSaveTriage}
                  className="rounded-lg border border-blue-500/30 bg-navy-950 p-4 space-y-3"
                >
                  <div className="flex flex-wrap gap-3 items-center">
                    <label className="text-xs font-medium text-slate-300">New Status:</label>
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value)}
                      className="rounded-lg border border-slate-700 bg-navy-900 px-3 py-1.5 text-xs text-white"
                    >
                      <option value="Open">Open</option>
                      <option value="Investigating">Investigating</option>
                      <option value="Resolved">Resolved</option>
                    </select>
                  </div>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Add analyst investigation findings..."
                    className="w-full rounded-lg border border-slate-700 bg-navy-900 px-3 py-2 text-xs text-white"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
                    >
                      {saving ? 'Saving...' : 'Save Triage'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveAlertId(null)}
                      className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {alert.history?.length > 0 && (
                <div className="pt-2 border-t border-slate-800/80 text-[11px] text-slate-400 space-y-1">
                  {alert.history.slice(0, 3).map((h) => (
                    <div key={h.id}>
                      {new Date(h.created_at).toISOString().replace('T', ' ').slice(0, 19)} UTC ·{' '}
                      {h.changed_by_email || 'System'}: {h.old_status || 'NEW'} →{' '}
                      <strong className="text-slate-200">{h.new_status}</strong>
                      {h.note ? ` (${h.note})` : ''}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
          <div className="rounded-xl border border-slate-800 bg-navy-900">
            <Pagination pagination={data.pagination} onPageChange={setPage} />
          </div>
        </div>
      )}
    </div>
  );
}
