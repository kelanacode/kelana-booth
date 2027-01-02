import React, { useState } from 'react';
import { KelanaLogo } from '../../components/brand/KelanaLogo';
import { lastRefusal, signInAdmin } from '../../lib/adminAuth';

interface AdminLoginScreenProps {
  onAuthenticated?: () => void;
}

export const AdminLoginScreen: React.FC<AdminLoginScreenProps> = ({ onAuthenticated }) => {
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(lastRefusal);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await signInAdmin(login.trim(), password);
      onAuthenticated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setBusy(false);
    }
  };

  const field =
    'h-14 w-full rounded-xl border border-pbx-ui-line-strong bg-pbx-ui-raised px-4 text-base text-pbx-ui-ink placeholder:text-pbx-ui-ink-muted focus:border-pbx-ui-hi';

  return (
    <div className="flex min-h-screen bg-pbx-ui-raised text-pbx-ui-ink min-[900px]:p-3">
      <main className="flex flex-1 flex-col">
        <img
          src={`${import.meta.env.BASE_URL}brand/login-booth.svg`}
          alt=""
          className="h-[26vh] max-h-60 w-full object-cover object-[50%_36%] min-[900px]:hidden"
        />
        <div className="mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center px-6 py-8">
          <div className="flex items-center gap-2.5">
            <KelanaLogo className="h-9 w-auto" />
            <span className="text-base font-bold text-pbx-ui-hi">Booth Admin</span>
          </div>
          <h1 className="mt-8 text-[34px] font-extrabold leading-[1.15] tracking-tight text-pbx-ui-hi min-[900px]:mt-14 min-[900px]:text-[44px]">
            Hello,
            <br />
            welcome back
          </h1>
          <p className="mt-3 text-base text-pbx-ui-ink-soft">Sign in to manage sessions, frames, and events.</p>

          <form onSubmit={handleSubmit} className="mt-8 min-[900px]:mt-10">
            <label className="sr-only" htmlFor="admin-login">
              Username or email
            </label>
            <input
              id="admin-login"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={login}
              onChange={(e) => setLogin(e.target.value)}
              placeholder="Username or email"
              className={field}
            />
            <div className="relative mt-3">
              <label className="sr-only" htmlFor="admin-password">
                Password
              </label>
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className={`${field} pr-20`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-1 right-1 rounded-lg px-4 text-sm font-semibold text-pbx-ui-hi transition hover:bg-pbx-ui-fill"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            {error && (
              <p role="alert" className="mt-3 rounded-xl bg-pbx-ui-danger/10 px-4 py-3 text-sm text-pbx-ui-danger">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={busy || !login.trim() || !password}
              className="mt-7 flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-pbx-ui-hi px-10 text-base font-bold text-pbx-ui-hi-fg transition hover:bg-pbx-ui-hi-strong disabled:cursor-not-allowed disabled:opacity-60 min-[900px]:w-auto"
            >
              {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-pbx-ui-hi-fg border-t-transparent" />}
              Sign in
            </button>
          </form>
          <p className="mt-10 text-sm text-pbx-ui-ink-muted">
            Forgot your password or need an account? Ask a Kelana admin.
          </p>
        </div>
      </main>
      <img
        src={`${import.meta.env.BASE_URL}brand/login-booth.svg`}
        alt=""
        className="sticky top-3 hidden h-[calc(100vh-24px)] w-[48%] rounded-2xl object-cover min-[900px]:block"
      />
    </div>
  );
};
