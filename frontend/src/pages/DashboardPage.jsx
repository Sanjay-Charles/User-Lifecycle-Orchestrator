import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Clock,
  ShieldAlert,
  UserCheck,
  UserMinus,
  UserPlus,
  Users
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { dashboardApi } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useAsyncData } from '../hooks/useAsyncData';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StateFeedback';

const SEVERITY_COLORS = {
  Low: '#38bdf8',
  Medium: '#fbbf24',
  High: '#fb923c',
  Critical: '#ef4444'
};

const STATUS_COLORS = {
  Active: '#10b981',
  Pending: '#f59e0b',
  Inactive: '#64748b',
  Deactivated: '#f43f5e',
  Locked: '#ef4444'
};

export default function DashboardPage() {
  const { user, hasPermission } = useAuth();
  const { data, loading, error, reload } = useAsyncData(async () => {
    const [stats, activity] = await Promise.all([
      dashboardApi.stats(),
      dashboardApi.recentActivity({ limit: 12 })
    ]);
    return { stats, activity };
  }, []);

  if (loading) return <LoadingSpinner label="Loading live IAM telemetry from MySQL..." />;
  if (error) return <ErrorBanner message={error} onRetry={reload} />;

  const stats = data?.stats;
  const activity = data?.activity;

  const quickActions = [
    { label: 'Onboard Employee', to: '/lifecycle/onboard', perm: 'lifecycle.onboard', icon: UserPlus },
    { label: 'Modify Role', to: '/lifecycle/modify-role', perm: 'lifecycle.modify', icon: Activity },
    { label: 'Offboard User', to: '/lifecycle/offboard', perm: 'lifecycle.offboard', icon: UserMinus },
    { label: 'Triage Alerts', to: '/security/alerts', perm: 'alert.view', icon: AlertTriangle }
  ].filter((a) => hasPermission(a.perm));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Security &amp; Lifecycle Dashboard</h1>
          <p className="text-sm text-slate-400">
            Live database metrics updated {stats?.generatedAt ? new Date(stats.generatedAt).toUTCString() : ''}
          </p>
        </div>

        {quickActions.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {quickActions.map((action) => {
              const Icon = action.icon;
              return (
                <Link
                  key={action.to}
                  to={action.to}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/30 bg-blue-600/15 px-3 py-2 text-xs font-semibold text-blue-300 hover:bg-blue-600/25"
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{action.label}</span>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* KPI Grid */}
      {stats?.users ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Total Users"
            value={stats.users.total}
            subtitle={`${stats.users.active} Active · ${stats.users.pending} Pending`}
            icon={Users}
            accent="blue"
          />
          <StatCard
            title="Inactive / Deactivated"
            value={stats.users.inactive + stats.users.deactivated}
            subtitle={`${stats.users.recentlyOffboarded} offboarded (30d) · ${stats.users.locked} locked`}
            icon={UserMinus}
            accent="slate"
          />
          <StatCard
            title="Security Alerts"
            value={stats.alerts ? stats.alerts.total : '—'}
            subtitle={
              stats.alerts
                ? `${stats.alerts.highCriticalActive} active High/Critical`
                : 'Requires alert.view'
            }
            icon={ShieldAlert}
            accent="red"
          />
          <StatCard
            title="Security & Lifecycle (24h / 30d)"
            value={
              stats.security?.recentLoginFailures24h !== undefined
                ? `${stats.security.recentLoginFailures24h} failures`
                : `${stats.security?.recentLifecycleEvents30d ?? 0} events`
            }
            subtitle={`${stats.security?.recentLifecycleEvents30d ?? 0} lifecycle events (30d)`}
            icon={Clock}
            accent="amber"
          />
        </div>
      ) : (
        <div className="rounded-xl border border-slate-800 bg-navy-900 p-6">
          <div className="flex items-center gap-3">
            <UserCheck className="h-6 w-6 text-blue-400" />
            <div>
              <h2 className="text-base font-semibold text-white">Personal Access Summary</h2>
              <p className="text-xs text-slate-400">
                You are signed in as {user?.email}. Organization-wide metrics require directory or security permissions.
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {user?.permissions?.map((perm) => (
              <span
                key={perm}
                className="rounded-md border border-slate-700 bg-navy-950 px-2.5 py-1 text-xs font-mono text-slate-300"
              >
                {perm}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Charts */}
      {(stats?.charts?.usersByStatus?.length > 0 || stats?.charts?.alertsBySeverity?.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {stats.charts.usersByStatus.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-navy-900 p-5">
              <h2 className="text-sm font-semibold text-white mb-4">Users by Account Status</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.charts.usersByStatus}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="status" stroke="#94a3b8" fontSize={12} />
                    <YAxis stroke="#94a3b8" fontSize={12} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0b1120', borderColor: '#334155', color: '#f1f5f9' }}
                    />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                      {stats.charts.usersByStatus.map((entry) => (
                        <Cell
                          key={entry.status}
                          fill={STATUS_COLORS[entry.status] || '#3b82f6'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {stats.charts.alertsBySeverity.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-navy-900 p-5">
              <h2 className="text-sm font-semibold text-white mb-4">Security Alerts by Severity</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={stats.charts.alertsBySeverity}
                      dataKey="count"
                      nameKey="severity"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={88}
                      paddingAngle={3}
                    >
                      {stats.charts.alertsBySeverity.map((entry) => (
                        <Cell
                          key={entry.severity}
                          fill={SEVERITY_COLORS[entry.severity] || '#3b82f6'}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0b1120', borderColor: '#334155', color: '#f1f5f9' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex flex-wrap justify-center gap-4 text-xs text-slate-300">
                {stats.charts.alertsBySeverity.map((s) => (
                  <span key={s.severity} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: SEVERITY_COLORS[s.severity] }}
                    />
                    {s.severity}: <strong>{s.count}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Recent Activity Table */}
      <div className="rounded-xl border border-slate-800 bg-navy-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Recent Audit &amp; Activity Trail</h2>
          {hasPermission('audit.view') && (
            <Link to="/audit-logs" className="text-xs text-blue-400 hover:underline">
              View full audit log
            </Link>
          )}
        </div>

        {!activity?.auditActivity?.length ? (
          <div className="p-6">
            <EmptyState
              title="No recent activity recorded yet"
              description="Database audit events will appear here as actions occur."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-navy-950/60 text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Timestamp (UTC)</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {activity.auditActivity.map((row) => (
                  <tr key={row.id} className="hover:bg-navy-800/40">
                    <td className="px-4 py-3 whitespace-nowrap text-slate-400">
                      {new Date(row.created_at).toISOString().replace('T', ' ').slice(0, 19)}
                    </td>
                    <td className="px-4 py-3 font-mono text-blue-300">{row.action}</td>
                    <td className="px-4 py-3 text-slate-300">{row.actor_email || 'System'}</td>
                    <td className="px-4 py-3 text-slate-300">{row.description}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={row.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent Lifecycle & Security Alerts Summary */}
      {(activity?.lifecycleActivity?.length > 0 || activity?.recentAlerts?.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {activity.lifecycleActivity?.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-navy-900 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-800">
                <h2 className="text-sm font-semibold text-white">Recent Lifecycle Events</h2>
              </div>
              <div className="divide-y divide-slate-800/80">
                {activity.lifecycleActivity.slice(0, 6).map((ev) => (
                  <div key={ev.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-mono text-blue-300">{ev.event_type}</p>
                      <p className="text-slate-400">
                        {ev.user_email || `User #${ev.user_id}`} · by {ev.performed_by_email || 'System'}
                      </p>
                    </div>
                    <span className="text-slate-500 whitespace-nowrap">
                      {new Date(ev.created_at).toISOString().slice(0, 10)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activity.recentAlerts?.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-navy-900 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">Latest Security Alerts</h2>
                <Link to="/security/alerts" className="text-xs text-blue-400 hover:underline">
                  Manage alerts
                </Link>
              </div>
              <div className="divide-y divide-slate-800/80">
                {activity.recentAlerts.slice(0, 6).map((al) => (
                  <div key={al.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-mono text-slate-200 truncate">{al.alert_type}</p>
                      <p className="text-slate-400 truncate">{al.user_email || al.source_ip || 'System'}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusBadge value={al.severity} />
                      <StatusBadge value={al.status} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
