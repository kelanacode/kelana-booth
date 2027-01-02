import React, { useState } from 'react';
import { KelanaMark } from '../../components/brand/KelanaLogo';
import { signInAdmin } from '../../lib/adminAuth';

interface AdminLoginScreenProps {
  onAuthenticated?: () => void;
}

export const AdminLoginScreen: React.FC<AdminLoginScreenProps> = ({ onAuthenticated }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await signInAdmin(email.trim(), password);
      onAuthenticated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-pbx-ui-bg px-4 text-pbx-ui-ink">
      <div className="w-full max-w-[400px]">
        <div className="mb-8 flex flex-col items-center gap-3">
          <div className="grid h-16 w-16 place-items-center rounded-2xl bg-white p-1.5 shadow-[0_0_36px_rgba(255,255,255,0.2)]">
            <KelanaMark className="h-full w-full" />
          </div>
          <div className="flex flex-col items-center text-center">
            <h1 className="text-sm font-semibold uppercase tracking-[0.2em] text-pbx-ui-ink-soft">Booth Admin</h1>
            <p className="mt-1 text-sm text-pbx-ui-ink-muted">Sign in to manage sessions and frames</p>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-pbx-ui-line bg-pbx-ui-panel p-6 shadow-[0_24px_60px_rgba(38,50,61,0.16)]"
        >
          {error && (
            <div className="mb-4 rounded-lg border border-pbx-ui-danger/40 bg-pbx-ui-danger/10 px-4 py-3 text-sm text-pbx-ui-danger">
              {error}
            </div>
          )}

          <label className="mb-1.5 block text-sm font-medium text-pbx-ui-ink-soft" htmlFor="admin-email">
            Email
          </label>
          <input
            id="admin-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="mb-5 w-full rounded-xl border border-pbx-ui-line bg-pbx-ui-fill px-4 py-2.5 text-sm text-pbx-ui-ink placeholder:text-pbx-ui-ink-muted focus:border-pbx-ui-brand/60 focus:outline-none"
          />

          <div className="mb-1.5 flex items-center justify-between">
            <label className="block text-sm font-medium text-pbx-ui-ink-soft" htmlFor="admin-password">
              Password
            </label>
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="text-xs text-pbx-ui-ink-muted transition hover:text-pbx-ui-ink-soft"
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
          <input
            id="admin-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="mb-6 w-full rounded-xl border border-pbx-ui-line bg-pbx-ui-fill px-4 py-2.5 text-sm text-pbx-ui-ink placeholder:text-pbx-ui-ink-muted focus:border-pbx-ui-brand/60 focus:outline-none"
          />

          <button
            type="submit"
            disabled={busy || !email.trim() || !password}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-pbx-ui-hi py-2.5 text-sm font-bold text-pbx-ui-hi-fg transition hover:bg-pbx-ui-hi-strong disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-pbx-ui-bg border-t-transparent" />}
            Sign in
          </button>
        </form>
      </div>
    </div>
  );
};