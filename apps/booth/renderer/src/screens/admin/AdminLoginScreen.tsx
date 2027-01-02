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
    <div className="flex min-h-screen items-center justify-center bg-pbx-ui-hi px-4 text-pbx-ui-ink">
      <div className="w-full max-w-[400px]">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-pbx-ui-raised p-7"
        >
          <KelanaMark className="h-12 w-16" />
          <h1 className="mb-5 mt-4 text-2xl font-extrabold tracking-tight text-pbx-ui-hi">Booth Admin</h1>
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
            className="mb-5 w-full h-12 rounded-xl border border-pbx-ui-line-strong bg-pbx-ui-raised px-4 text-base text-pbx-ui-ink placeholder:text-pbx-ui-ink-muted focus:border-pbx-ui-hi"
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
            className="mb-6 w-full h-12 rounded-xl border border-pbx-ui-line-strong bg-pbx-ui-raised px-4 text-base text-pbx-ui-ink placeholder:text-pbx-ui-ink-muted focus:border-pbx-ui-hi"
          />

          <button
            type="submit"
            disabled={busy || !email.trim() || !password}
            className="flex w-full items-center justify-center gap-2 h-12 rounded-xl bg-pbx-ui-hi text-base font-bold text-pbx-ui-hi-fg transition hover:bg-pbx-ui-hi-strong disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-pbx-ui-bg border-t-transparent" />}
            Sign in
          </button>
        </form>
      </div>
    </div>
  );
};