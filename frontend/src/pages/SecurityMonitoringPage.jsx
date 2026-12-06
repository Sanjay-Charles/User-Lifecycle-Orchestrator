import { useState } from 'react';
import { Activity, Play } from 'lucide-react';
import { extractApiError, securityApi } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useAsyncData } from '../hooks/useAsyncData';
import Pagination from '../components/Pagination';
import { EmptyState, ErrorBanner, LoadingSpinner, SuccessBanner } from '../components/StateFeedback';

export default function SecurityMonitoringPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('alert.manage');

  const [page, setPage] = useState(1);
  const [eventType, setEventType] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState('');
  const [scanError, setScanError] = useState('');

  const { data, loading, error, reload } = useAsyncData(
    () =>
      securityApi.listEvents({
        page,
        limit: 20,
        eventType: eventType || undefined
      }),
    [page, eventType]
  );

  const handleDormantScan = async () => {
    setScanError('');
    setScanMessage('');
    setScanning(true);
    try {
      const res = await securityApi.runDormantScan();
      const s = res.summary;
      setScanMessage(
        `Dormant account scan complete: ${s.scannedCount} scanned, ${s.alertsCreated} new alert(s) created, ${s.skippedExisting} existing skipped.`
      );
      reload();
    } catch (err) {
      setScanError(extractApiError(err));
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Security Monitoring</h1>
          <p className="text-sm text-slate-400">
            Rule-based telemetry stream: failed logins, unseen IPs, 403 attempts, escalation blocks, and dormant scans.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            disabled={scanning}
            onClick={handleDormantScan}
            className="inline-flex items-center gap-2 rounded-lg border border-blue-500/40 bg-blue-600/20 px-4 py-2 text-xs font-semibold text-blue-200 hover:bg-blue-600/30 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{scanning ? 'Scanning...' : 'Run Dormant Account Scan'}</span>
          </button>
        )}
      </div>

      <ErrorBanner message={scanError || error} onRetry={reload} />
      <SuccessBanner message={scanMessage} onDismiss={() => setScanMessage('')} />

      <div className="flex flex-wrap gap-3 rounded-xl border border-slate-800 bg-navy-900 p-4">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Activity className="h-4 w-4 text-blue-400" />
          <span>Filter Event Type:</span>
        </div>
        <select
          value={eventType}
          onChange={(e) => {
            setPage(1);
            setEventType(e.target.value);
          }}
          className="rounded-lg border border-slate-700 bg-navy-950 px-3 py-1.5 text-sm text-white"
        >
          <option value="">All Security Events</option>
          <option value="ACCOUNT_LOCKED">ACCOUNT_LOCKED</option>
          <option value="REPEATED_FAILED_LOGINS">REPEATED_FAILED_LOGINS</option>
          <option value="NEW_IP_LOGIN">NEW_IP_LOGIN</option>
          <option value="DISABLED_USER_LOGIN_ATTEMPT">DISABLED_USER_LOGIN_ATTEMPT</option>
          <option value="RESTRICTED_RESOURCE_ACCESS">RESTRICTED_RESOURCE_ACCESS</option>
          <option value="UNAUTHORIZED_ADMIN_ACTION">UNAUTHORIZED_ADMIN_ACTION</option>
          <option value="PRIVILEGE_ESCALATION_ATTEMPT">PRIVILEGE_ESCALATION_ATTEMPT</option>
          <option value="DORMANT_ACCOUNT_DETECTED">DORMANT_ACCOUNT_DETECTED</option>
          <option value="DORMANT_ACCOUNT_ACTIVITY">DORMANT_ACCOUNT_ACTIVITY</option>
        </select>
      </div>

      <div className="rounded-xl border border-slate-800 bg-navy-900 overflow-hidden">
        {loading ? (
          <LoadingSpinner label="Loading security events..." />
        ) : !data?.data?.length ? (
          <div className="p-6">
            <EmptyState
              title="No security events recorded"
              description="Security telemetry events will appear here when triggered by rule evaluations."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-navy-950/60 uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Timestamp (UTC)</th>
                    <th className="px-4 py-3">Event Type</th>
                    <th className="px-4 py-3">Affected User</th>
                    <th className="px-4 py-3">Source IP</th>
                    <th className="px-4 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {data.data.map((ev) => (
                    <tr key={ev.id} className="hover:bg-navy-800/40">
                      <td className="px-4 py-3 whitespace-nowrap text-slate-400">
                        {new Date(ev.created_at).toISOString().replace('T', ' ').slice(0, 19)}
                      </td>
                      <td className="px-4 py-3 font-mono text-amber-300">{ev.event_type}</td>
                      <td className="px-4 py-3 text-slate-200">{ev.user_email || 'Unauthenticated'}</td>
                      <td className="px-4 py-3 font-mono text-slate-300">{ev.ip_address || '—'}</td>
                      <td className="px-4 py-3 font-mono text-slate-400 max-w-md truncate">
                        {typeof ev.details === 'string' ? ev.details : JSON.stringify(ev.details)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination pagination={data.pagination} onPageChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}
