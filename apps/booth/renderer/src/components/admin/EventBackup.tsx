import React, { useEffect, useState } from 'react';
import { BoothEvent } from '../../lib/events';
import { SessionRecord } from '../../lib/sessions';
import { canBackupToFolder, cancelBackup, dismissBackup, startBackup, useEventBackup } from '../../lib/eventBackup';
import { Modal } from './Modal';
import { IconDownload } from './AdminIcons';

const formatBytes = (bytes: number): string =>
  bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.max(bytes > 0 ? 1 : 0, Math.round(bytes / 1e6))} MB`;

interface EventBackupModalProps {
  open: boolean;
  events: BoothEvent[];
  sessions: SessionRecord[];
  /** Preselected event id, or 'none' for the sessions without an event. */
  initial: string;
  onClose: () => void;
}

/** Choose an event and start its backup; progress shows in `EventBackupProgress`. */
export const EventBackupModal: React.FC<EventBackupModalProps> = ({ open, events, sessions, initial, onClose }) => {
  const [choice, setChoice] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const running = useEventBackup((state) => state.status === 'running');
  useEffect(() => {
    if (!open) return;
    setChoice(initial);
    setError(null);
  }, [open, initial]);

  const event = events.find((entry) => entry.id === choice) ?? null;
  const rows = sessions.filter((session) => (choice === 'none' ? !session.event_id : session.event_id === choice));
  const size = rows.reduce((sum, row) => sum + row.files.reduce((total, file) => total + (file.size ?? 0), 0), 0);
  const toFolder = canBackupToFolder();

  const start = async () => {
    setError(null);
    try {
      const started = await startBackup({ id: event?.id ?? null, name: event?.name ?? 'Unassigned' });
      if (started) onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The backup could not start');
    }
  };

  return (
    <Modal open={open} title="Backup event" onClose={onClose} width="480px">
      <label className="block text-xs text-pbx-ui-ink-muted">
        Event
        <select
          value={choice}
          onChange={(e) => setChoice(e.target.value)}
          className="mt-1 w-full rounded-lg border border-pbx-ui-line bg-pbx-ui-raised px-3 py-2 text-sm text-pbx-ui-ink focus:outline-none"
        >
          {events.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.name}
            </option>
          ))}
          <option value="none">Unassigned</option>
        </select>
      </label>
      <p className="mt-3 text-sm font-semibold text-pbx-ui-ink">
        {rows.length} session{rows.length === 1 ? '' : 's'}, about {formatBytes(size)}
      </p>
      <p className="mt-2 text-sm text-pbx-ui-ink-soft">
        Saves every framed photo, original photo and GIF in full size, one folder per session, plus a list of the
        sessions (sessions.csv) and their data.
      </p>
      <p className="mt-2 text-sm text-pbx-ui-ink-soft">
        {toFolder
          ? 'Choose where to save it, for example an external drive. If it gets interrupted, choose the same place again: only the missing files are downloaded.'
          : 'This browser saves it as ZIP files of up to 500 MB each; allow multiple downloads when asked. For a backup that can continue after an interruption, use Chrome or Edge on a computer.'}
      </p>
      {error && <p className="mt-3 rounded-lg bg-pbx-ui-danger/10 px-3 py-2 text-sm text-pbx-ui-danger">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button
          onClick={onClose}
          className="rounded-full border border-pbx-ui-line px-4 py-2 text-sm text-pbx-ui-ink-soft transition hover:bg-pbx-ui-fill"
        >
          Cancel
        </button>
        <button
          onClick={() => void start()}
          disabled={running || rows.length === 0}
          className="inline-flex items-center gap-2 rounded-full bg-pbx-ui-hi px-4 py-2 text-sm font-bold text-pbx-ui-hi-fg transition hover:bg-pbx-ui-hi-strong disabled:opacity-50"
        >
          <IconDownload className="h-4 w-4" />
          {running ? 'A backup is running…' : toFolder ? 'Choose folder…' : 'Download ZIP'}
        </button>
      </div>
    </Modal>
  );
};

/** Progress card shown on every admin page while a backup runs, and its outcome. */
export const EventBackupProgress: React.FC = () => {
  const job = useEventBackup();
  if (job.status === 'idle') return null;
  const running = job.status === 'running';
  const percent = job.sessionsTotal > 0 ? Math.round((job.sessionsDone / job.sessionsTotal) * 100) : 0;
  const title = {
    running: 'Backing up',
    done: job.missing > 0 ? 'Backup finished, some files missing' : 'Backup finished',
    canceled: 'Backup canceled',
    error: 'Backup stopped',
  }[job.status];
  return (
    <div
      role="status"
      className="fixed bottom-44 right-4 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-pbx-ui-line bg-pbx-ui-panel p-4 text-sm text-pbx-ui-ink shadow-[0_12px_40px_rgba(38,50,61,0.16)] md:bottom-24"
    >
      <p className="font-semibold">{title}</p>
      <p className="truncate text-xs text-pbx-ui-ink-muted">{job.name}</p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-pbx-ui-fill">
        <div className="h-full rounded-full bg-pbx-ui-hi transition-all" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-2 text-xs text-pbx-ui-ink-soft">
        {job.sessionsDone} / {job.sessionsTotal} sessions · {job.saved} files ({formatBytes(job.bytes)})
        {job.skipped > 0 && ` · ${job.skipped} already saved`}
      </p>
      {job.missing > 0 && (
        <p className="mt-1 text-xs text-pbx-ui-warn">
          {job.missing} file{job.missing === 1 ? '' : 's'} could not be saved{job.status === 'done' ? ', see backup-report.txt' : ''}
        </p>
      )}
      {job.error && <p className="mt-1 text-xs text-pbx-ui-danger">{job.error}</p>}
      {(job.status === 'canceled' || job.status === 'error') && canBackupToFolder() && (
        <p className="mt-1 text-xs text-pbx-ui-ink-soft">Start it again in the same folder to continue.</p>
      )}
      <button
        onClick={running ? cancelBackup : dismissBackup}
        className="mt-3 rounded-full border border-pbx-ui-line px-3 py-1 text-xs text-pbx-ui-ink-soft transition hover:bg-pbx-ui-fill"
      >
        {running ? 'Cancel' : 'Close'}
      </button>
    </div>
  );
};
