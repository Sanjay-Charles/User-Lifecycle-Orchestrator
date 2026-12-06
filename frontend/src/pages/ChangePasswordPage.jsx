import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import { authApi, extractApiError, tokenStorage } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { ErrorBanner, SuccessBanner } from '../components/StateFeedback';

export default function ChangePasswordPage() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authApi.changePassword({ currentPassword, newPassword });
      setSuccess(res.message || 'Password updated. All prior sessions revoked.');
      tokenStorage.clear();
      await refreshUser();
      setTimeout(() => navigate('/login', { replace: true }), 1200);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto rounded-xl border border-slate-800 bg-navy-900 p-6 shadow-lg">
      <div className="flex items-center gap-3">
        <div className="rounded-lg bg-blue-500/15 border border-blue-500/30 p-2.5 text-blue-400">
          <KeyRound className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-lg font-bold text-white">
            {user?.mustChangePassword ? 'Password Change Required' : 'Change Password'}
          </h1>
          <p className="text-xs text-slate-400">
            Changing your password immediately revokes all active sessions.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <ErrorBanner message={error} />
        <SuccessBanner message={success} />

        <div>
          <label className="block text-xs font-medium text-slate-300">Current Password</label>
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-navy-950 px-3.5 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300">
            New Password (min 12 chars, upper, lower, digit, symbol)
          </label>
          <input
            type="password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-navy-950 px-3.5 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300">Confirm New Password</label>
          <input
            type="password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-navy-950 px-3.5 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
        >
          {submitting ? 'Updating Password...' : 'Update Password'}
        </button>
      </form>
    </div>
  );
}
