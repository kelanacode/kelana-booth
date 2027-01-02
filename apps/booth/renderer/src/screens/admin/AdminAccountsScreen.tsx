import React, { useCallback, useEffect, useState } from 'react';
import { IconPlus } from '../../components/admin/AdminIcons';
import { ConfirmModal, Modal } from '../../components/admin/Modal';
import { PageHeader } from '../../components/admin/PageHeader';
import { Snackbar, SnackbarVariant } from '../../components/admin/Snackbar';
import { createStaff, listStaff, setStaffActive, setStaffPassword, StaffAccount, StaffRole } from '../../lib/staff';

const INPUT =
  'mt-1.5 h-11 w-full rounded-xl border border-pbx-ui-line-strong bg-pbx-ui-raised px-3 text-sm text-pbx-ui-ink focus:border-pbx-ui-hi';
const LABEL = 'block text-sm font-medium text-pbx-ui-ink';
const PRIMARY =
  'inline-flex h-11 items-center gap-2 rounded-xl bg-pbx-ui-hi px-4 text-sm font-semibold text-pbx-ui-hi-fg transition hover:bg-pbx-ui-hi-strong disabled:opacity-50';
const QUIET = 'h-11 rounded-xl px-3 text-sm font-semibold transition disabled:opacity-40';
const EMPTY = { name: '', email: '', password: '', role: 'cashier' as StaffRole };

const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'That did not work. Try again.');

/** Logins for the booth admin and the POS. The server enforces who may change them. */
export const AdminAccountsScreen: React.FC<{ userId: string }> = ({ userId }) => {
  const [accounts, setAccounts] = useState<StaffAccount[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [resetting, setResetting] = useState<StaffAccount | null>(null);
  const [password, setPassword] = useState('');
  const [turningOff, setTurningOff] = useState<StaffAccount | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [snackbar, setSnackbar] = useState<{ message: string; variant: SnackbarVariant } | null>(null);

  const load = useCallback(async () => {
    try {
      setAccounts(await listStaff());
      setLoadError('');
    } catch (error) {
      setLoadError(messageOf(error));
    }
  }, []);
  useEffect(() => void load(), [load]);

  const closeForms = useCallback(() => {
    setAdding(false);
    setResetting(null);
    setForm(EMPTY);
    setPassword('');
    setFormError('');
  }, []);

  const run = async (work: () => Promise<void>, done: string, inForm: boolean) => {
    setBusy(true);
    setFormError('');
    try {
      await work();
      closeForms();
      setSnackbar({ message: done, variant: 'success' });
      await load();
    } catch (error) {
      if (inForm) setFormError(messageOf(error));
      else setSnackbar({ message: messageOf(error), variant: 'error' });
    } finally {
      setTurningOff(null);
      setBusy(false);
    }
  };

  const isAdmin = accounts?.some((a) => a.user_id === userId && a.role === 'admin' && a.active) ?? false;
  const footer = (label: string) => (
    <>
      {formError && (
        <p role="alert" className="text-sm font-medium text-pbx-ui-danger">
          {formError}
        </p>
      )}
      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={closeForms} disabled={busy} className={`${QUIET} text-pbx-ui-ink-soft hover:bg-pbx-ui-fill`}>
          Cancel
        </button>
        <button type="submit" disabled={busy} className={PRIMARY}>
          {busy ? 'Saving…' : label}
        </button>
      </div>
    </>
  );

  return (
    <div>
      <PageHeader
        title="Accounts"
        description="Cashiers can only sell in the POS. Admins can also open this dashboard and change prices."
        actions={
          isAdmin && (
            <button type="button" onClick={() => setAdding(true)} className={PRIMARY}>
              <IconPlus className="h-4 w-4" />
              Add account
            </button>
          )
        }
      />

      {loadError ? (
        <div className="rounded-2xl bg-pbx-ui-raised p-6 text-sm text-pbx-ui-ink">
          <p role="alert">{loadError}</p>
          <button type="button" onClick={() => void load()} className={`${PRIMARY} mt-4`}>
            Try again
          </button>
        </div>
      ) : !accounts ? (
        <p className="rounded-2xl bg-pbx-ui-raised p-6 text-sm text-pbx-ui-ink-muted">Loading accounts…</p>
      ) : !isAdmin ? (
        <p className="rounded-2xl bg-pbx-ui-raised p-6 text-sm text-pbx-ui-ink">Only an admin can manage accounts.</p>
      ) : (
        <ul className="divide-y divide-pbx-ui-line rounded-2xl bg-pbx-ui-raised px-4 md:px-6">
          {accounts.map((account) => (
            <li key={account.user_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
              <div className={`min-w-0 basis-full sm:flex-1 sm:basis-0 ${account.active ? '' : 'opacity-60'}`}>
                <p className="truncate font-semibold text-pbx-ui-ink">
                  {account.name}
                  {account.user_id === userId && <span className="font-normal text-pbx-ui-ink-muted"> (you)</span>}
                </p>
                <p className="truncate text-sm text-pbx-ui-ink-muted">{account.email}</p>
              </div>
              <span className="mr-auto text-sm font-medium text-pbx-ui-ink-soft sm:mr-0 sm:w-28">
                {account.role === 'admin' ? 'Admin' : 'Cashier'}
                {!account.active && ', off'}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => setResetting(account)}
                aria-label={`Change password for ${account.name}`}
                className={`${QUIET} text-pbx-ui-hi hover:bg-pbx-ui-fill`}
              >
                Change password
              </button>
              <button
                type="button"
                disabled={busy || account.user_id === userId}
                title={account.user_id === userId ? 'You cannot turn off your own account' : undefined}
                onClick={() =>
                  account.active
                    ? setTurningOff(account)
                    : void run(() => setStaffActive(account.user_id, true), `${account.name} can sign in again`, false)
                }
                aria-label={`Turn ${account.active ? 'off' : 'on'} ${account.name}`}
                className={`${QUIET} w-20 ${
                  account.active ? 'text-pbx-ui-danger hover:bg-pbx-ui-danger/10' : 'text-pbx-ui-hi hover:bg-pbx-ui-fill'
                }`}
              >
                {account.active ? 'Turn off' : 'Turn on'}
              </button>
            </li>
          ))}
        </ul>
      )}

      <Modal open={adding} title="Add account" onClose={closeForms} width="440px">
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void run(() => createStaff(form), `Account for ${form.name.trim()} is ready`, true);
          }}
        >
          <label className={LABEL}>
            Name
            <input autoFocus required maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={INPUT} />
          </label>
          <label className={LABEL}>
            Email
            <input required type="email" autoComplete="off" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={INPUT} />
          </label>
          <label className={LABEL}>
            Password (at least 8 characters)
            <input required type="password" minLength={8} autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={INPUT} />
          </label>
          <label className={LABEL}>
            Role
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as StaffRole })} className={INPUT}>
              <option value="cashier">Cashier: POS only</option>
              <option value="admin">Admin: everything</option>
            </select>
          </label>
          {footer('Add account')}
        </form>
      </Modal>

      <Modal open={Boolean(resetting)} title={`Change password: ${resetting?.name ?? ''}`} onClose={closeForms} width="440px">
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!resetting) return;
            void run(() => setStaffPassword(resetting.user_id, password), `Password changed for ${resetting.name}`, true);
          }}
        >
          <label className={LABEL}>
            New password (at least 8 characters)
            <input autoFocus required type="password" minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={INPUT} />
          </label>
          {footer('Change password')}
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(turningOff)}
        title={`Turn off ${turningOff?.name ?? ''}?`}
        message="This account can no longer use the POS or the admin. Its past sales stay in the reports, and you can turn it on again later."
        confirmLabel="Turn off"
        danger
        busy={busy}
        onCancel={() => setTurningOff(null)}
        onConfirm={() => {
          if (turningOff) void run(() => setStaffActive(turningOff.user_id, false), `${turningOff.name} is turned off`, false);
        }}
      />
      {snackbar && <Snackbar message={snackbar.message} variant={snackbar.variant} onDone={() => setSnackbar(null)} />}
    </div>
  );
};
