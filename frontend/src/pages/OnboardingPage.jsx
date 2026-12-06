import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { extractApiError, lifecycleApi, rolesApi } from '../services/api';
import { useAsyncData } from '../hooks/useAsyncData';
import { ErrorBanner, LoadingSpinner, SuccessBanner } from '../components/StateFeedback';

export default function OnboardingPage() {
  const { data: rolesData, loading, error } = useAsyncData(
    () => rolesApi.list({ limit: 50 }),
    []
  );

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    temporaryPassword: '',
    department: '',
    designation: '',
    roleId: '',
    initialStatus: 'Pending'
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [result, setResult] = useState(null);

  // Filter out Super Admin / Administrator from onboarding selector (backend also enforces this)
  const approvedRoles =
    rolesData?.data?.filter(
      (r) => r.roleName !== 'Super Admin' && r.roleName !== 'Administrator'
    ) || [];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    setResult(null);
    setSubmitting(true);
    try {
      const res = await lifecycleApi.onboard({
        ...form,
        roleId: Number(form.roleId)
      });
      setResult(res.user);
      setForm({
        fullName: '',
        email: '',
        temporaryPassword: '',
        department: '',
        designation: '',
        roleId: '',
        initialStatus: 'Pending'
      });
    } catch (err) {
      setSubmitError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading onboarding configuration..." />;
  if (error) return <ErrorBanner message={error} />;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Employee Onboarding</h1>
        <p className="text-sm text-slate-400">
          Transactional onboarding: creates identity, assigns approved non-admin role, enforces first-login password change, and records audit + lifecycle events.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-800 bg-navy-900 p-6 space-y-4"
      >
        <ErrorBanner message={submitError} />
        {result && (
          <SuccessBanner
            message={`Onboarded ${result.email} with status '${result.status}' and role '${result.roles?.[0]?.name || ''}'.`}
            onDismiss={() => setResult(null)}
          />
        )}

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
            <label className="block text-xs font-medium text-slate-300">Corporate Email</label>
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
            <label className="block text-xs font-medium text-slate-300">Approved Role</label>
            <select
              required
              value={form.roleId}
              onChange={(e) => setForm({ ...form, roleId: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
            >
              <option value="">Select role...</option>
              {approvedRoles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.roleName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Initial Status</label>
            <select
              value={form.initialStatus}
              onChange={(e) => setForm({ ...form, initialStatus: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
            >
              <option value="Pending">Pending (requires approval before login)</option>
              <option value="Active">Active (can sign in immediately)</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300">
            Temporary Password (must satisfy complexity policy)
          </label>
          <input
            type="password"
            required
            value={form.temporaryPassword}
            onChange={(e) => setForm({ ...form, temporaryPassword: e.target.value })}
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
        >
          <UserPlus className="h-4 w-4" />
          <span>{submitting ? 'Executing Onboarding...' : 'Execute Onboarding'}</span>
        </button>
      </form>
    </div>
  );
}
