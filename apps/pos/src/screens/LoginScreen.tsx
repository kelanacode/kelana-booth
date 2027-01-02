import { useState, type FormEvent } from 'react';
import { messageOf, signIn } from '../lib/data';
import { Problem } from '../ui';

export const LoginScreen = () => {
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await signIn(login, password);
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };
  return (
    <div className="login">
      <main>
        <img className="login-art" src="/login-pos.svg" alt="" />
        <div className="login-body">
          <div className="login-brand"><img src="/kelana-logo.svg" alt="Kelana" width="128" height="36" />Kasir</div>
          <h1>Halo,<br />selamat datang lagi</h1>
          <p>Masuk untuk mulai jualan di event hari ini.</p>
          <form onSubmit={submit}>
            <input aria-label="Username atau email" placeholder="Username atau email" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required value={login} onChange={(e) => setLogin(e.target.value)} />
            <div className="login-password">
              <input type={shown ? 'text' : 'password'} aria-label="Password" placeholder="Password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" aria-label={shown ? 'Sembunyikan password' : 'Lihat password'} onClick={() => setShown(!shown)}>{shown ? 'Tutup' : 'Lihat'}</button>
            </div>
            <Problem>{error}</Problem>
            <button className="btn primary tall" disabled={busy}>{busy ? 'Masuk…' : 'Masuk'}</button>
          </form>
          <p className="login-help">Lupa password atau belum punya akun? Minta admin Kelana.</p>
        </div>
      </main>
      <img className="login-side" src="/login-pos.svg" alt="" />
    </div>
  );
};
