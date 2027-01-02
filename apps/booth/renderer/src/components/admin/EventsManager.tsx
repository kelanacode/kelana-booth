import React, { useEffect, useState } from 'react';
import {
  BoothEvent,
  BoothEventInput,
  createEvent,
  deleteEvent,
  setEventActive,
  setQueueEnabled,
  updateEvent,
} from '../../lib/events';
import { GALLERY_URL } from '../../config';
import { generateQrDataUrl } from '../../utils/qr';
import { Modal, ConfirmModal } from './Modal';
import { EventFramesModal } from './EventFramesModal';
import { IconPencil, IconPlus, IconTrash } from './AdminIcons';

interface EventsManagerProps {
  open: boolean;
  events: BoothEvent[];
  /** Session count per event id, shown next to each event. */
  counts: Map<string, number>;
  onClose: () => void;
  /** Called after any write so the parent reloads events (and sessions). */
  onChanged: () => Promise<void> | void;
}

const EMPTY_DRAFT: BoothEventInput = { name: '', starts_on: '', ends_on: '', notes: '' };

const inputClass =
  'w-full rounded-lg border border-pbx-ui-line bg-pbx-ui-raised px-3 py-2 text-sm text-pbx-ui-ink placeholder:text-pbx-ui-ink-muted focus:border-pbx-ui-brand/60 focus:outline-none [color-scheme:light]';

export const formatEventDates = (event: Pick<BoothEvent, 'starts_on' | 'ends_on'>): string => {
  const fmt = (value: string) =>
    new Date(`${value}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  if (event.starts_on && event.ends_on && event.starts_on !== event.ends_on) {
    return `${fmt(event.starts_on)} – ${fmt(event.ends_on)}`;
  }
  if (event.starts_on) return fmt(event.starts_on);
  if (event.ends_on) return `until ${fmt(event.ends_on)}`;
  return 'No dates';
};

/**
 * Create, edit, delete and activate events. Several can be active at once;
 * each booth picks one of them in Booth Setup -> Event.
 */
export const EventsManager: React.FC<EventsManagerProps> = ({ open, events, counts, onClose, onChanged }) => {
  const [editingId, setEditingId] = useState<string | 'new' | null>(null);
  const [draft, setDraft] = useState<BoothEventInput>(EMPTY_DRAFT);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<BoothEvent | null>(null);
  const [framesOf, setFramesOf] = useState<string | null>(null);
  // Guest queue QR (one fixed link: it serves the active event whose queue is on).
  const queueUrl = GALLERY_URL ? `${GALLERY_URL}/q` : null;
  const queueLive = events.some((event) => event.is_active && event.queue_enabled);
  const [queueQr, setQueueQr] = useState<string | null>(null);
  useEffect(() => {
    if (!queueUrl || !queueLive) return;
    void generateQrDataUrl(queueUrl, 512).then(setQueueQr).catch(() => setQueueQr(null));
  }, [queueUrl, queueLive]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (event: BoothEvent | null) => {
    setError(null);
    setEditingId(event ? event.id : 'new');
    setDraft(
      event
        ? { name: event.name, starts_on: event.starts_on ?? '', ends_on: event.ends_on ?? '', notes: event.notes }
        : EMPTY_DRAFT,
    );
  };

  const save = () => {
    if (!draft.name.trim()) {
      setError('Event name is required.');
      return;
    }
    if (draft.starts_on && draft.ends_on && draft.ends_on < draft.starts_on) {
      setError('End date must be on or after the start date.');
      return;
    }
    void run(async () => {
      if (editingId === 'new') {
        const created = await createEvent(draft);
        // The first event is almost always the one being run right now.
        if (!events.some((event) => event.is_active)) await setEventActive(created.id, true);
      } else if (editingId) {
        await updateEvent(editingId, draft);
      }
      setEditingId(null);
    });
  };

  const form = (
    <div className="space-y-3 rounded-xl border border-pbx-ui-brand/30 bg-pbx-ui-fill p-4">
      <input
        className={inputClass}
        placeholder="Event name (e.g. Wedding Rina & Dimas)"
        value={draft.name}
        autoFocus
        onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
      />
      <div className="grid grid-cols-2 gap-3">
        <label className="text-xs text-pbx-ui-ink-muted">
          Start
          <input
            type="date"
            className={`${inputClass} mt-1`}
            value={draft.starts_on ?? ''}
            onChange={(e) => setDraft((d) => ({ ...d, starts_on: e.target.value }))}
          />
        </label>
        <label className="text-xs text-pbx-ui-ink-muted">
          End
          <input
            type="date"
            className={`${inputClass} mt-1`}
            value={draft.ends_on ?? ''}
            onChange={(e) => setDraft((d) => ({ ...d, ends_on: e.target.value }))}
          />
        </label>
      </div>
      <textarea
        className={`${inputClass} min-h-[64px]`}
        placeholder="Notes (venue, client, package…)"
        value={draft.notes}
        onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
      />
      <div className="flex justify-end gap-2">
        <button
          className="rounded-xl bg-pbx-ui-fill px-4 py-1.5 text-sm text-pbx-ui-ink transition hover:bg-pbx-ui-fill-strong"
          onClick={() => setEditingId(null)}
          disabled={busy}
        >
          Cancel
        </button>
        <button
          className="rounded-xl bg-pbx-ui-hi px-4 py-1.5 text-sm font-semibold text-pbx-ui-hi-fg transition hover:bg-pbx-ui-hi-strong disabled:opacity-60"
          onClick={save}
          disabled={busy}
        >
          {busy ? 'Saving…' : editingId === 'new' ? 'Create event' : 'Save'}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <Modal open={open} title="Events" onClose={onClose} width="600px">
        <p className="mb-4 text-sm text-pbx-ui-ink-muted">
          Several events can be <span className="font-semibold text-pbx-ui-hi">active</span> at once. Pick each
          booth&apos;s event in Booth Setup → Event; with one active event, booths use it automatically.
          Deleting an event keeps its sessions, without an event.
        </p>

        {error && (
          <div className="mb-3 rounded-lg border border-pbx-ui-danger/40 bg-pbx-ui-danger/10 px-3 py-2 text-sm text-pbx-ui-danger">
            {error}
          </div>
        )}

        <div className="space-y-2">
          {editingId === 'new' ? (
            form
          ) : (
            <button
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-pbx-ui-line-strong py-3 text-sm font-medium text-pbx-ui-ink-soft transition hover:border-pbx-ui-hi/60 hover:text-pbx-ui-hi"
              onClick={() => startEdit(null)}
              disabled={busy}
            >
              <IconPlus className="h-4 w-4" />
              New event
            </button>
          )}

          {events.map((event) =>
            editingId === event.id ? (
              <div key={event.id}>{form}</div>
            ) : (
              <div
                key={event.id}
                className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-4 py-3 ${
                  event.is_active ? 'border-pbx-ui-hi/50 bg-pbx-ui-hi/10' : 'border-pbx-ui-line bg-pbx-ui-raised'
                }`}
              >
                <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-semibold text-pbx-ui-ink">{event.name}</p>
                    {event.is_active && (
                      <span className="shrink-0 rounded-full bg-pbx-ui-hi px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-wider text-pbx-ui-hi-fg">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-pbx-ui-ink-muted">
                    {formatEventDates(event)} · {counts.get(event.id) ?? 0} session
                    {(counts.get(event.id) ?? 0) === 1 ? '' : 's'}
                    {event.notes ? ` · ${event.notes}` : ''}
                  </p>
                </div>
                <button
                  className="shrink-0 rounded-full border border-pbx-ui-line px-3 py-1 text-xs font-medium text-pbx-ui-ink-soft transition hover:bg-pbx-ui-fill disabled:opacity-50"
                  onClick={() => setFramesOf(event.id)}
                  disabled={busy}
                >
                  Frames
                </button>
                <button
                  className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition disabled:opacity-50 ${
                    event.queue_enabled
                      ? 'border-pbx-ui-hi/60 bg-pbx-ui-hi/15 text-pbx-ui-hi'
                      : 'border-pbx-ui-line-strong text-pbx-ui-ink-soft hover:bg-pbx-ui-fill'
                  }`}
                  onClick={() => void run(() => setQueueEnabled(event.id, !event.queue_enabled))}
                  disabled={busy}
                  title="Guest queue: guests scan a QR to take a number"
                >
                  {event.queue_enabled ? 'Queue on' : 'Queue off'}
                </button>
                <button
                  className="shrink-0 rounded-full border border-pbx-ui-line px-3 py-1 text-xs font-medium text-pbx-ui-ink-soft transition hover:bg-pbx-ui-fill disabled:opacity-50"
                  onClick={() => void run(() => setEventActive(event.id, !event.is_active))}
                  disabled={busy}
                >
                  {event.is_active ? 'Deactivate' : 'Set active'}
                </button>
                <button
                  className="shrink-0 rounded-lg p-1.5 text-pbx-ui-ink-muted transition hover:bg-pbx-ui-fill hover:text-pbx-ui-ink"
                  onClick={() => startEdit(event)}
                  disabled={busy}
                  aria-label={`Edit ${event.name}`}
                >
                  <IconPencil className="h-4 w-4" />
                </button>
                <button
                  className="shrink-0 rounded-lg p-1.5 text-pbx-ui-ink-muted transition hover:bg-pbx-ui-danger/15 hover:text-pbx-ui-danger"
                  onClick={() => setDeleting(event)}
                  disabled={busy}
                  aria-label={`Delete ${event.name}`}
                >
                  <IconTrash className="h-4 w-4" />
                </button>
              </div>
            ),
          )}

          {queueLive && queueUrl && (
            <div className="mt-4 flex items-center gap-4 rounded-xl border border-pbx-ui-hi/40 bg-pbx-ui-hi/10 p-4">
              {queueQr && <img src={queueQr} alt="Queue QR" className="h-28 w-28 shrink-0 rounded-lg bg-white p-1" />}
              <div className="min-w-0 text-sm">
                <p className="font-semibold text-pbx-ui-ink">Guest queue QR</p>
                <p className="mt-1 text-pbx-ui-ink-soft">
                  Print this and place it near the booth. Guests scan it to take a number. It serves the
                  active event whose queue is on (one at a time).
                </p>
                <p className="mt-2 break-all font-mono text-xs text-pbx-ui-hi">{queueUrl}</p>
                {queueQr && (
                  <a
                    href={queueQr}
                    download="queue-qr.png"
                    className="mt-2 inline-block rounded-full bg-pbx-ui-hi px-3 py-1 text-xs font-semibold text-pbx-ui-hi-fg"
                  >
                    Download QR
                  </a>
                )}
              </div>
            </div>
          )}

          {events.length === 0 && editingId !== 'new' && (
            <p className="py-6 text-center text-sm text-pbx-ui-ink-muted">No events yet.</p>
          )}
        </div>
      </Modal>

      <EventFramesModal open={framesOf !== null} eventId={framesOf ?? undefined} onClose={() => setFramesOf(null)} />

      <ConfirmModal
        open={Boolean(deleting)}
        title={`Delete "${deleting?.name ?? ''}"?`}
        message="Its sessions stay in the dashboard without an event. This cannot be undone."
        confirmLabel="Delete event"
        danger
        busy={busy}
        onConfirm={() =>
          deleting &&
          void run(async () => {
            await deleteEvent(deleting.id);
            setDeleting(null);
          })
        }
        onCancel={() => setDeleting(null)}
      />
    </>
  );
};

export default EventsManager;
