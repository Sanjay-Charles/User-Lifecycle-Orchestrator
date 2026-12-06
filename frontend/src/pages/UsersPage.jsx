import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, UserPlus } from 'lucide-react';
import { usersApi } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useAsyncData } from '../hooks/useAsyncData';
import StatusBadge from '../components/StatusBadge';
import Pagination from '../components/Pagination';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StateFeedback';

export default function UsersPage() {
  const { hasPermission } = useAuth();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const { data, loading, error, reload } = useAsyncData(
    () =>
      usersApi.list({
        page,
        limit: 15,
        search: search || undefined,
        status: statusFilter || undefined
      }),
    [page, search, statusFilter]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">User Management</h1>
          <p className="text-sm text-slate-400">
            Directory of organizational identities, status, roles, and effective access.
          </p>
        </div>
        {hasPermission('user.create') && (
          <Link
            to="/users/new"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
          >
            <UserPlus className="h-4 w-4" />
            <span>Add User</span>
          </Link>
        )}
      </div>

      {/* Filters */}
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
            placeholder="Search by name, email, or designation..."
            className="w-full rounded-lg border border-slate-700 bg-navy-950 pl-9 pr-3 py-2 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Pending">Pending</option>
          <option value="Inactive">Inactive</option>
          <option value="Deactivated">Deactivated</option>
          <option value="Locked">Locked</option>
        </select>
      </div>

      <ErrorBanner message={error} onRetry={reload} />

      <div className="rounded-xl border border-slate-800 bg-navy-900 overflow-hidden">
        {loading ? (
          <LoadingSpinner label="Loading user directory..." />
        ) : !data?.data?.length ? (
          <div className="p-6">
            <EmptyState title="No users matched" description="Adjust filters or create a new user account." />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-navy-950/60 text-xs uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Roles</th>
                    <th className="px-4 py-3">Permissions</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {data.data.map((u) => (
                    <tr key={u.id} className="hover:bg-navy-800/40">
                      <td className="px-4 py-3">
                        <p className="font-medium text-white">{u.fullName}</p>
                        <p className="text-xs text-slate-400">{u.email}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-300">
                        <p>{u.department}</p>
                        <p className="text-slate-500">{u.designation}</p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {u.roles?.length ? (
                            u.roles.map((r) => (
                              <span
                                key={r.id}
                                className="rounded bg-blue-500/15 border border-blue-500/30 px-2 py-0.5 text-xs text-blue-300"
                              >
                                {r.name}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-slate-500">None</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-400">
                        {u.permissions?.length || 0} effective
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge value={u.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          to={`/users/${u.id}`}
                          className="rounded-md border border-slate-700 bg-navy-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-navy-700"
                        >
                          Manage
                        </Link>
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
