import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useAuthStore } from '../store';

export default function ChangePasswordPage() {
  const { user } = useAuthStore();
  const navigate = useNavigate();

  const [current, setCurrent]   = useState('');
  const [next, setNext]         = useState('');
  const [confirm, setConfirm]   = useState('');
  const [showCur, setShowCur]   = useState(false);
  const [showNew, setShowNew]   = useState(false);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');
  const [success, setSuccess]   = useState(false);

  const isMustChange = user?.mustChangePassword === true;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (next.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (next !== confirm) {
      setError('New passwords do not match.');
      return;
    }
    if (next === current) {
      setError('New password must be different from the current one.');
      return;
    }

    setLoading(true);
    try {
      const r = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      const data = await r.json().catch(() => ({}));

      if (r.ok) {
        // Update the store so mustChangePassword is cleared client-side
        useAuthStore.setState((s) => ({
          user: s.user ? { ...s.user, mustChangePassword: false } : s.user,
        }));
        setSuccess(true);
        // Small delay so the user sees the success state, then redirect
        setTimeout(() => navigate('/home', { replace: true }), 1800);
      } else {
        setError(data.error ?? 'Failed to change password. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        {/* Logo / header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-blue-600/20 border border-blue-500/30 mb-4">
            <KeyRound className="w-7 h-7 text-blue-400" />
          </div>
          <h1 className="text-2xl font-bold text-slate-100">
            {isMustChange ? 'Set Your New Password' : 'Change Password'}
          </h1>
          <p className="text-slate-400 text-sm mt-2">
            {isMustChange
              ? 'Your password was reset by your instructor. Please create a new password to continue.'
              : 'Update your account password below.'}
          </p>
        </div>

        <div className="bg-slate-900 border border-slate-700 rounded-2xl p-8 shadow-xl">
          {success ? (
            <div className="text-center py-4">
              <ShieldCheck className="w-12 h-12 text-emerald-400 mx-auto mb-3" />
              <p className="text-emerald-400 font-semibold text-lg">Password updated!</p>
              <p className="text-slate-400 text-sm mt-1">Redirecting you…</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Current password */}
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1.5">
                  {isMustChange ? 'Temporary Password' : 'Current Password'}
                </label>
                <div className="relative">
                  <input
                    type={showCur ? 'text' : 'password'}
                    value={current}
                    onChange={(e) => setCurrent(e.target.value)}
                    required
                    autoComplete="current-password"
                    placeholder={isMustChange ? 'Enter the temp password from your instructor' : 'Enter current password'}
                    className="w-full bg-slate-800 border border-slate-600 rounded-xl px-4 py-3 pr-11 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
                  />
                  <button type="button" tabIndex={-1}
                    onClick={() => setShowCur((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300">
                    {showCur ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* New password */}
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1.5">New Password</label>
                <div className="relative">
                  <input
                    type={showNew ? 'text' : 'password'}
                    value={next}
                    onChange={(e) => setNext(e.target.value)}
                    required
                    autoComplete="new-password"
                    placeholder="At least 8 characters"
                    className="w-full bg-slate-800 border border-slate-600 rounded-xl px-4 py-3 pr-11 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
                  />
                  <button type="button" tabIndex={-1}
                    onClick={() => setShowNew((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300">
                    {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {/* Strength hint */}
                {next.length > 0 && (
                  <p className={`text-xs mt-1.5 ${next.length >= 8 ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {next.length >= 8 ? '✓ Strong enough' : `${8 - next.length} more character${8 - next.length !== 1 ? 's' : ''} needed`}
                  </p>
                )}
              </div>

              {/* Confirm */}
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1.5">Confirm New Password</label>
                <input
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  required
                  autoComplete="new-password"
                  placeholder="Repeat new password"
                  className={`w-full bg-slate-800 border rounded-xl px-4 py-3 text-slate-100 placeholder-slate-500 focus:outline-none transition-colors ${
                    confirm.length > 0 && confirm !== next
                      ? 'border-red-500 focus:border-red-400'
                      : confirm.length > 0 && confirm === next
                      ? 'border-emerald-500 focus:border-emerald-400'
                      : 'border-slate-600 focus:border-blue-500'
                  }`}
                />
                {confirm.length > 0 && confirm !== next && (
                  <p className="text-xs text-red-400 mt-1.5">Passwords do not match</p>
                )}
              </div>

              {/* Error */}
              {error && (
                <div className="bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3 text-sm text-red-400">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || next.length < 8 || next !== confirm}
                className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-xl transition-colors mt-2"
              >
                {loading ? 'Updating…' : 'Update Password'}
              </button>

              {/* Allow voluntary change to skip (not when forced) */}
              {!isMustChange && (
                <button type="button" onClick={() => navigate(-1)}
                  className="w-full text-center text-sm text-slate-500 hover:text-slate-300 transition-colors pt-1">
                  Cancel
                </button>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
