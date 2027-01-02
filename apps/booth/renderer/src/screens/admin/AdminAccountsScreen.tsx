import React, { useCallback, useEffect, useState } from 'react';
import { IconPlus } from '../../components/admin/AdminIcons';
import { ConfirmModal, Modal } from '../../components/admin/Modal';
import { PageHeader } from '../../components/admin/PageHeader';
import { Snackbar, SnackbarVariant } from '../../components/admin/Snackbar';
import { BoothEvent, listEvents } from '../../lib/events';
import { createStaff, listStaff, setStaffActive, setStaffEvents, setStaffPassword, setStaffUsername, StaffAccount, StaffRole } from '../../lib/staff';

const INPUT =
  'mt-1.5 h-11 w-full rounded-xl border border-pbx-ui-line-strong bg-pbx-ui-raised px-3 text-sm text-pbx-ui-ink focus:border-pbx-ui-hi';
const LABEL = 'block text-sm font-medium text-pbx-ui-ink';
const PRIMARY =
  'inline-flex h-11 items-center gap-2 rounded-xl bg-pbx-ui-hi px-4 text-sm font-semibold text-pbx-ui-hi-fg transition hover:bg-pbx-ui-hi-strong disabled:opacity-50';
const QUIET = 'h-11 rounded-xl px-2 sm:px-3 text-sm font-semibold transition disabled:opacity-40';
const EMPTY = { name: '', email: '', username: '', password: '', role: 'cashier' as StaffRole, eventIds: null as string[] | null };

const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'That did not work. Try again.');

/** No "@" and no spaces, so it can never be taken for an email. */
const UsernameField: React.FC<{ value: string; onChange: (value: string) => void; autoFocus?: boolean }> = ({ value, onChange, autoFocus }) => (
  <label className={LABEL}>
    Username (optional)
    <input
      autoFocus={autoFocus}
      minLength={3}
      maxLength={20}
      autoComplete="off"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      value={value}
      onChange={(e) => onChange(e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ''))}
      className={INPUT}
    />
    <span className="mt-1.5 block text-xs font-normal text-pbx-ui-ink-muted">
      Signs in with this or the email. Letters, numbers, dots, and underscores.
    </span>
  </label>
);

/** Every event, or only the ticked ones. null = every event. */
const EventPicker: React.FC<{
  events: BoothEvent[];
  value: string[] | null;
  onChange: (value: string[] | null) => void;
}> = ({ events, value, onChange }) => (
  <fieldset>
    <legend className="text-sm font-medium text-pbx-ui-ink">Events this cashier can use</legend>
    {[
      { label: 'Every event', all: true },
      { label: 'Only certain events', all: false },
    ].map(({ label, all }) => (
      <label key={label} className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm text-pbx-ui-ink">
        <input
          type="radio"
          name="event-access"
          checked={(value === null) === all}
          onChange={() => onChange(all ? null : [])}
          className="h-5 w-5 accent-pbx-ui-hi"
        />
        {label}
      </label>
    ))}
    {value !== null && (
      <div className="max-h-52 overflow-y-auto rounded-xl bg-pbx-ui-fill px-3 py-1">
        {events.length === 0 && <p className="py-2 text-sm text-pbx-ui-ink-soft">No events yet. Add one from Sessions, Events.</p>}
        {events.map((event) => (
          <label key={event.id} className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm text-pbx-ui-ink">
            <input
              type="checkbox"
              checked={value.includes(event.id)}
              onChange={(e) => onChange(e.target.checked ? [...value, event.id] : value.filter((id) => id !== event.id))}
              className="h-5 w-5 shrink-0 accent-pbx-ui-hi"
            />
            <span className="min-w-0 break-words">
              {event.name}
              {event.is_active && <span className="text-pbx-ui-ink-muted"> (active)</span>}
            </span>
          </label>
        ))}
      </div>
    )}
  </fieldset>
);

/** Logins for the booth admin and the POS. The server enforces who may change them. */
export const AdminAccountsScreen: React.FC<{ userId: string }> = ({ userId }) => {
  const [accounts, setAccounts] = useState<StaffAccount[] | null>(null);
  const [events, setEvents] = useState<BoothEvent[]>([]);
  const [assigning, setAssigning] = useState<StaffAccount | null>(null);
  const [eventIds, setEventIds] = useState<string[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [resetting, setResetting] = useState<StaffAccount | null>(null);
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [turningOff, setTurningOff] = useState<StaffAccount | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [snackbar, setSnackbar] = useState<{ message: string; variant: SnackbarVariant } | null>(null);

  const load = useCallback(async () => {
    try {
      const [staff, list] = await Promise.all([listStaff(), listEvents()]);
      setAccounts(staff);
      setEvents(list);
      setLoadError('');
    } catch (error) {
      setLoadError(messageOf(error));
    }
  }, []);
  useEffect(() => void load(), [load]);

  const closeForms = useCallback(() => {
    setAdding(false);
    setResetting(null);
    setAssigning(null);
    setForm(EMPTY);
    setPassword('');
    setUsername('');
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

  const access = (account: StaffAccount): string => {
    if (account.role === 'admin' || account.event_ids === null) return 'Every event';
    const names = events.filter((event) => account.event_ids?.includes(event.id)).map((event) => event.name);
    return names.length > 0 ? names.join(', ') : 'No event';
  };
  const isAdmin = accounts?.some((a) => a.user_id === userId && a.role === 'admin' && a.active) ?? false;
  const footer = (label: string, ready = true) => (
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
        <button type="submit" disabled={busy || !ready} className={PRIMARY}>
          {busy ? 'Saving…' : label}
        </button>
      </div>
    </>
  );

  return (
    <div>
      <PageHeader
        title="Accounts"
        description="Cashiers can only sell in the POS, at every event or only the ones you choose. Admins can also open this dashboard and change prices."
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
            <li key={account.user_id} className="flex flex-wrap items-center gap-x-1 gap-y-1 py-3 sm:gap-x-4">
              <div className={`min-w-0 basis-full sm:flex-1 sm:basis-0 ${account.active ? '' : 'opacity-60'}`}>
                <p className="truncate font-semibold text-pbx-ui-ink">
                  {account.name}
                  {account.user_id === userId && <span className="font-normal text-pbx-ui-ink-muted"> (you)</span>}
                </p>
                <p className="truncate text-sm text-pbx-ui-ink-muted">
                  {account.username && <span className="font-medium text-pbx-ui-ink-soft">{account.username}, </span>}
                  {account.email}
                </p>
                <p className="break-words text-sm text-pbx-ui-ink-soft">{access(account)}</p>
              </div>
              <span className="mr-auto text-sm font-medium text-pbx-ui-ink-soft sm:mr-0 sm:w-28">
                {account.role === 'admin' ? 'Admin' : 'Cashier'}
                {!account.active && ', off'}
              </span>
              {account.role === 'cashier' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setEventIds(account.event_ids?.filter((id) => events.some((event) => event.id === id)) ?? null);
                    setAssigning(account);
                  }}
                  aria-label={`Choose events for ${account.name}`}
                  className={`${QUIET} text-pbx-ui-hi hover:bg-pbx-ui-fill`}
                >
                  Events
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setUsername(account.username ?? '');
                  setResetting(account);
                }}
                aria-label={`Change sign-in for ${account.name}`}
                className={`${QUIET} text-pbx-ui-hi hover:bg-pbx-ui-fill`}
              >
                Sign-in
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
                className={`${QUIET} sm:w-20 ${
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
          <UsernameField value={form.username} onChange={(next) => setForm({ ...form, username: next })} />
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
          {form.role === 'cashier' && (
            <EventPicker events={events} value={form.eventIds} onChange={(next) => setForm({ ...form, eventIds: next })} />
          )}
          {footer('Add account', form.role === 'admin' || form.eventIds === null || form.eventIds.length > 0)}
        </form>
      </Modal>

      <Modal open={Boolean(assigning)} title={`Events: ${assigning?.name ?? ''}`} onClose={closeForms} width="440px">
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!assigning) return;
            void run(() => setStaffEvents(assigning.user_id, eventIds), `Events saved for ${assigning.name}`, true);
          }}
        >
          <EventPicker events={events} value={eventIds} onChange={setEventIds} />
          {footer('Save', eventIds === null || eventIds.length > 0)}
        </form>
      </Modal>

      <Modal open={Boolean(resetting)} title={`Sign-in: ${resetting?.name ?? ''}`} onClose={closeForms} width="440px">
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!resetting) return;
            void run(
              async () => {
                if (username !== (resetting.username ?? '')) await setStaffUsername(resetting.user_id, username);
                if (password) await setStaffPassword(resetting.user_id, password);
              },
              `Sign-in saved for ${resetting.name}`,
              true,
            );
          }}
        >
          <p className="break-words text-sm text-pbx-ui-ink-soft">Email: {resetting?.email}</p>
          <UsernameField autoFocus value={username} onChange={setUsername} />
          <label className={LABEL}>
            New password (leave empty to keep the current one)
            <input type="password" minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={INPUT} />
          </label>
          {footer('Save', password !== '' || username !== (resetting?.username ?? ''))}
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
