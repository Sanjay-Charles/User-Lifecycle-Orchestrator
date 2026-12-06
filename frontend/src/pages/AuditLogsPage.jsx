import { useState } from 'react';
import { Lock, Search } from 'lucide-react';
import { auditApi } from '../services/api';
import { useAsyncData } from '../hooks/useAsyncData';
import StatusBadge from '../components/StatusBadge';
import Pagination from '../components/Pagination';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StateFeedback';

export default function AuditLogsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const { data, loading, error, reload } = useAsyncData(
    () =>
      auditApi.list({
        page,
        limit: 20,
        search: search || undefined,
        status: statusFilter || undefined
      }),
    [page, search, statusFilter]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Immutable Audit Logs</h1>
          <p className="text-sm text-slate-400">
            Append-only governance trail enforced by MySQL table grants and BEFORE UPDATE/DELETE triggers.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
          <Lock className="h-3.5 w-3.5" />
          <span>Append-Only WORM Enforced</span>
        </span>
      </div>

      <div className="flex flex-wrap gap-3 rounded-xl border border-slate-800 bg-navy-900 p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search action, description, actor, or target email..."
            className="w-full rounded-lg border border-slate-700 bg-navy-950 pl-9 pr-3 py-2 text-sm text-white placeholder-slate-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
        >
          <option value="">All Outcomes</option>
          <option value="SUCCESS">SUCCESS</option>
          <option value="FAILED">FAILED</option>
          <option value="DENIED">DENIED</option>
          <option value="ALERT">ALERT</option>
        </select>
      </div>

      <ErrorBanner message={error} onRetry={reload} />

      <div className="rounded-xl border border-slate-800 bg-navy-900 overflow-hidden">
        {loading ? (
          <LoadingSpinner label="Loading audit logs..." />
        ) : !data?.data?.length ? (
          <div className="p-6">
            <EmptyState title="No audit logs matched" />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-navy-950/60 uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Timestamp (UTC)</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Target</th>
                    <th className="px-4 py-3">IP</th>
                    <th className="px-4 py-3">Description</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {data.data.map((log) => (
                    <tr key={log.id} className="hover:bg-navy-800/40">
                      <td className="px-4 py-3 whitespace-nowrap text-slate-400">
                        {new Date(log.created_at).toISOString().replace('T', ' ').slice(0, 19)}
                      </td>
                      <td className="px-4 py-3 font-mono text-blue-300">{log.action}</td>
                      <td className="px-4 py-3 text-slate-200">{log.actor_email || 'System'}</td>
                      <td className="px-4 py-3 text-slate-300">{log.target_email || '—'}</td>
                      <td className="px-4 py-3 font-mono text-slate-400">{log.ip_address || '—'}</td>
                      <td className="px-4 py-3 text-slate-300">{log.description}</td>
                      <td className="px-4 py-3">
                        <StatusBadge value={log.status} />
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
