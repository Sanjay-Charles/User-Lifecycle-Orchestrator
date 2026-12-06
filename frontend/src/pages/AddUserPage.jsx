import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { extractApiError, rolesApi, usersApi } from '../services/api';
import { useAsyncData } from '../hooks/useAsyncData';
import { ErrorBanner, LoadingSpinner, SuccessBanner } from '../components/StateFeedback';

export default function AddUserPage() {
  const navigate = useNavigate();
  const { data: rolesData, loading: rolesLoading } = useAsyncData(
    () => rolesApi.list({ limit: 50 }),
    []
  );

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    department: '',
    designation: '',
    status: 'Active',
    roleId: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const payload = {
        fullName: form.fullName,
        email: form.email,
        password: form.password,
        department: form.department,
        designation: form.designation,
        status: form.status
      };
      if (form.roleId) {
        payload.roleId = Number(form.roleId);
      }
      const res = await usersApi.create(payload);
      setSuccess(`Created user ${res.user.email} (must change password on first login).`);
      setTimeout(() => navigate(`/users/${res.user.id}`), 1000);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (rolesLoading) return <LoadingSpinner label="Loading roles..." />;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Add User</h1>
        <p className="text-sm text-slate-400">
          Direct account provisioning with mandatory first-login password rotation.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-800 bg-navy-900 p-6 space-y-4"
      >
        <ErrorBanner message={error} />
        <SuccessBanner message={success} />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-300">Full Name</label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Work Email</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Department</label>
            <input
              type="text"
              required
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Designation</label>
            <input
              type="text"
              required
              value={form.designation}
              onChange={(e) => setForm({ ...form, designation: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Initial Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
            >
              <option value="Active">Active</option>
              <option value="Pending">Pending</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Initial Role (Optional)</label>
            <select
              value={form.roleId}
              onChange={(e) => setForm({ ...form, roleId: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
            >
              <option value="">No initial role</option>
              {rolesData?.data?.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.roleName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300">
            Temporary Password (min 12 chars, upper, lower, digit, symbol)
          </label>
          <input
            type="password"
            required
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
        >
          <UserPlus className="h-4 w-4" />
          <span>{submitting ? 'Creating...' : 'Create User'}</span>
        </button>
      </form>
    </div>
  );
}
