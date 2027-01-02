import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  SessionRecord,
  getUploadedBlob,
  listSessions,
  sessionPreviewFileUrl,
  patchSessionMeta,
  sessionPrintCopies,
} from '../../lib/sessions';
import { useBoothConfig } from '../../store/boothConfigStore';
import { Modal } from '../../components/admin/Modal';
import { SkeletonTable } from '../../components/admin/Skeleton';
import { formatTimestamp, shortToken } from '../../components/admin/StatusBadge';
import { IconPrinter, IconRefresh, IconTrash, IconX } from '../../components/admin/AdminIcons';
import {
  IElectronAPIPrintJob,
  IElectronAPIPrintJobState,
  IElectronAPIPrintQueueSnapshot,
  IElectronAPIPrinterStatusResult,
} from '../../global';

const STATE_STYLES: Record<IElectronAPIPrintJobState, string> = {
  pending: 'border-pbx-ui-secondary/40 bg-pbx-ui-secondary/10 text-pbx-line',
  submitted: 'border-pbx-ui-warn/30 bg-pbx-ui-warn/10 text-pbx-ui-warn',
  processing: 'border-pbx-ui-hi/30 bg-pbx-ui-hi/10 text-pbx-ui-hi',
  completed: 'border-pbx-ui-hi/30 bg-pbx-ui-hi/10 text-pbx-ui-hi',
  failed: 'border-pbx-ui-danger/30 bg-pbx-ui-danger/10 text-pbx-ui-danger',
  canceled: 'border-pbx-ui-line bg-pbx-ui-fill text-pbx-ui-ink-soft',
};

const STATE_LABELS: Record<IElectronAPIPrintJobState, string> = {
  pending: 'Queued',
  submitted: 'Sending',
  processing: 'Printing',
  completed: 'Printed',
  failed: 'Failed',
  canceled: 'Canceled',
};

/** Reasons that mean the operator must physically attend to the printer. */
const ATTENTION_REASONS = [
  'media-empty',
  'media-needed',
  'media-jam',
  'marker-supply-empty',
  'marker-supply-low',
  'cover-open',
  'offline',
  'paused',
];

const hasElectronPrinter = () => typeof window.electronAPI?.printer?.queue === 'function';

const JobStateBadge: React.FC<{ state: IElectronAPIPrintJobState; priority?: boolean }> = ({ state, priority }) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${STATE_STYLES[state]}`}
  >
    {state === 'processing' && (
      <span className="h-2 w-2 animate-pulse rounded-full bg-current" aria-hidden />
    )}
    {STATE_LABELS[state]}
    {priority && <span className="text-[0.65rem] uppercase tracking-wide opacity-70">priority</span>}
  </span>
);

/** Loads a session's framed.png (IndexedDB → gallery) as an object URL. */
const JobThumb: React.FC<{ token?: string; fileName: string }> = ({ token, fileName }) => {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let revoked: string | null = null;
    let cancelled = false;
    const load = async () => {
      if (!token) return;
      const blob = await getUploadedBlob(token, fileName);
      if (blob) {
        const objectUrl = URL.createObjectURL(blob);
        revoked = objectUrl;
        if (!cancelled) setUrl(objectUrl);
        return;
      }
      const remote = sessionPreviewFileUrl(token, fileName);
      if (remote && !cancelled) setUrl(remote);
    };
    void load();
    return () => {
      cancelled = true;
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [token, fileName]);

  return (
    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-pbx-ui-line bg-pbx-ui-fill">
      {url ? (
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : (
        <div className="grid h-full w-full place-items-center text-pbx-ui-ink-muted">
          <IconPrinter className="h-4 w-4" />
        </div>
      )}
    </div>
  );
};

export const PrintQueueScreen: React.FC = () => {
  const printer = useBoothConfig((state) => state.printer);
  const [snapshot, setSnapshot] = useState<IElectronAPIPrintQueueSnapshot | null>(null);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState<IElectronAPIPrinterStatusResult | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [addQuery, setAddQuery] = useState('');
  const [queueUnavailable, setQueueUnavailable] = useState(false);
  const mounted = useRef(true);

  const loadSessions = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      setSessions(await listSessions());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sessions');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadQueue = useCallback(async () => {
    if (!hasElectronPrinter()) {
      setQueueUnavailable(true);
      return;
    }
    try {
      const next = await window.electronAPI.printer.queue();
      if (mounted.current) setSnapshot(next);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void loadSessions();
    void loadQueue();
    const sessionTimer = setInterval(() => loadSessions(true), 30000);
    return () => {
      mounted.current = false;
      clearInterval(sessionTimer);
    };
  }, [loadSessions, loadQueue]);

  useEffect(() => {
    const api = window.electronAPI?.printer;
    if (!api?.onJobUpdate) {
      setQueueUnavailable(true);
      return;
    }
    return api.onJobUpdate((next) => {
      if (mounted.current) setSnapshot(next);
    });
  }, []);

  useEffect(() => {
    if (!hasElectronPrinter() || !printer.queueName) {
      setStatus(null);
      return;
    }
    let cancelled = false;
    const check = async () => {
      try {
        const next = await window.electronAPI.printer.status(printer.queueName);
        if (!cancelled) setStatus(next);
      } catch {
        if (!cancelled) setStatus(null);
      }
    };
    void check();
    const timer = setInterval(check, 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [printer.queueName]);

  const sessionsByToken = useMemo(() => {
    const map = new Map<string, SessionRecord>();
    for (const session of sessions) map.set(session.token, session);
    return map;
  }, [sessions]);

  const jobs = snapshot?.jobs ?? [];
  const pendingJobs = jobs.filter((job) => job.state === 'pending');
  const activeJob = jobs.find((job) => job.state === 'submitted' || job.state === 'processing') ?? null;
  const queuedTokens = useMemo(
    () => new Set(jobs.filter((job) => job.state !== 'canceled').map((job) => job.token).filter(Boolean)),
    [jobs],
  );

  const addCandidates = useMemo(() => {
    const query = addQuery.trim().toLowerCase();
    return sessions
      .filter((session) => !queuedTokens.has(session.token))
      .filter((session) => (query ? session.token.toLowerCase().includes(query) : true))
      .slice(0, 40);
  }, [sessions, queuedTokens, addQuery]);

  const attention = (status?.reasons ?? []).filter((reason) =>
    ATTENTION_REASONS.some((token) => reason.includes(token)),
  );

  const toggleOne = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const enqueueSession = async (session: SessionRecord) => {
    if (!hasElectronPrinter() || !printer.queueName) {
      setError('Configure a printer queue in Setup before adding sessions.');
      return;
    }
    setBusy(`add:${session.token}`);
    try {
      await window.electronAPI.printer.enqueue({
        token: session.token,
        fileName: 'framed.png',
        queueName: printer.queueName,
        copies: sessionPrintCopies(session) ?? printer.copies,
        paperSize: printer.paperSize,
        mediaType: printer.mediaType,
        quality: printer.quality,
        colorMode: printer.colorMode,
      });
      await loadQueue();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Adding the session failed');
    } finally {
      setBusy(null);
    }
  };

  const startBatch = async (ids: string[]) => {
    if (ids.length === 0) {
      setError('Select at least one queued job to print.');
      return;
    }
    setBusy('batch');
    try {
      await window.electronAPI.printer.startBatch(ids);
      setSelected(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Starting the batch failed');
    } finally {
      setBusy(null);
    }
  };

  const setJobCopies = async (id: string, copies: number) => {
    try {
      const job = await window.electronAPI.printer.setCopies(id, copies);
      // Keep the session's own data in step with what will print.
      const session = job?.token ? sessionsByToken.get(job.token) : undefined;
      if (job?.token && session) {
        const meta = await patchSessionMeta(job.token, (current) => ({ ...current, print_copies: job.copies ?? copies }));
        if (meta) setSessions((all) => all.map((entry) => (entry.token === job.token ? { ...entry, meta } : entry)));
      }
      await loadQueue();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Changing the copies failed');
    }
  };

  const retryJob = async (id: string) => {
    setBusy(`retry:${id}`);
    try {
      await window.electronAPI.printer.retry(id);
      await loadQueue();
    } finally {
      setBusy(null);
    }
  };

  const cancelJob = async (id: string) => {
    setBusy(`cancel:${id}`);
    try {
      await window.electronAPI.printer.cancel(id);
      await loadQueue();
    } finally {
      setBusy(null);
    }
  };

  const removeJob = async (id: string) => {
    setBusy(`remove:${id}`);
    try {
      await window.electronAPI.printer.remove(id);
      await loadQueue();
    } finally {
      setBusy(null);
    }
  };

  const renderStatusBanner = () => {
    if (queueUnavailable) {
      return (
        <div className="rounded-xl border border-pbx-ui-warn/30 bg-pbx-ui-warn/10 px-4 py-3 text-sm text-pbx-ui-warn">
          The print queue bridge is only available in the packaged Electron app on the booth device.
        </div>
      );
    }
    if (!printer.queueName) {
      return (
        <div className="rounded-xl border border-pbx-ui-line bg-pbx-ui-fill px-4 py-3 text-sm text-pbx-ui-ink-soft">
          No printer queue configured. Set one in Admin → Setup → Printer.
        </div>
      );
    }
    if (attention.length > 0) {
      return (
        <div className="rounded-xl border border-pbx-ui-danger/40 bg-pbx-ui-danger/10 px-4 py-3 text-sm text-pbx-ui-danger">
          <span className="font-semibold">Printer needs attention:</span> {attention.join(', ')}. Check the
          paper/ribbon before retrying.
        </div>
      );
    }
    return (
      <div className="flex items-center gap-3 rounded-xl border border-pbx-ui-line bg-pbx-ui-fill px-4 py-3 text-sm text-pbx-ui-ink-soft">
        <span className="font-semibold text-pbx-ui-ink">{printer.queueName}</span>
        <span className="rounded-full border border-pbx-ui-line px-2.5 py-0.5 text-xs uppercase tracking-wide text-pbx-ui-ink-soft">
          {status?.state ?? 'unknown'}
        </span>
        {activeJob ? <span className="text-xs text-pbx-ui-ink-muted">Printing a job…</span> : null}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-pbx-ui-ink">Print Queue</h1>
          <p className="mt-0.5 text-sm text-pbx-ui-ink-muted">
            Release prints in batches — one sheet at a time. Retries jump to the front of the queue.
          </p>
        </div>
        <button
          onClick={() => {
            void loadSessions(true);
            void loadQueue();
          }}
          className="inline-flex items-center gap-2 rounded-full border border-pbx-ui-line bg-pbx-ui-fill px-4 py-2 text-sm font-medium text-pbx-ui-ink transition hover:bg-pbx-ui-fill hover:text-pbx-ui-ink"
        >
          <IconRefresh className="h-4 w-4" />
          Refresh
        </button>
      </header>

      {renderStatusBanner()}

      {error && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-pbx-ui-danger/30 bg-pbx-ui-danger/10 px-4 py-3 text-sm text-pbx-ui-danger">
          <span>{error}</span>
          <button onClick={() => setError(null)} aria-label="Dismiss">
            <IconX className="h-4 w-4" />
          </button>
        </div>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-pbx-ui-ink-soft">
            Queue ({jobs.length})
          </h2>
          <div className="flex items-center gap-2">
            <button
              onClick={() => void startBatch([...selected])}
              disabled={busy === 'batch' || selected.size === 0}
              className="inline-flex items-center gap-2 rounded-full bg-pbx-ui-hi px-4 py-2 text-sm font-semibold text-pbx-ui-hi-fg transition hover:bg-pbx-ui-hi-strong disabled:opacity-50"
            >
              <IconPrinter className="h-4 w-4" />
              Print selected ({selected.size})
            </button>
            <button
              onClick={() => void startBatch(pendingJobs.map((job) => job.id))}
              disabled={busy === 'batch' || pendingJobs.length === 0}
              className="inline-flex items-center gap-2 rounded-full border border-pbx-ui-line bg-pbx-ui-fill px-4 py-2 text-sm font-medium text-pbx-ui-ink transition hover:bg-pbx-ui-fill disabled:opacity-50"
            >
              Print all queued
            </button>
            <button
              onClick={() => setAddOpen(true)}
              className="inline-flex items-center gap-2 rounded-full border border-pbx-ui-line bg-pbx-ui-fill px-4 py-2 text-sm font-medium text-pbx-ui-ink transition hover:bg-pbx-ui-fill hover:text-pbx-ui-ink"
            >
              Add session (reprint)
            </button>
          </div>
        </div>

        {loading && jobs.length === 0 ? (
          <SkeletonTable rows={4} />
        ) : jobs.length === 0 ? (
          <div className="rounded-2xl border border-pbx-ui-line bg-pbx-ui-raised px-8 py-12 text-center">
            <p className="text-lg font-semibold text-pbx-ui-ink">The queue is empty</p>
            <p className="mt-1 text-sm text-pbx-ui-ink-muted">
              Sessions are enqueued automatically once their frame is ready. Select queued jobs to print.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-pbx-ui-line bg-pbx-ui-raised">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-pbx-ui-line text-xs uppercase tracking-wider text-pbx-ui-ink-muted">
                  <th className="w-10 px-4 py-3" />
                  <th className="px-4 py-3">Photo</th>
                  <th className="px-4 py-3">Session</th>
                  <th className="px-4 py-3">State</th>
                  <th className="px-4 py-3">Prints</th>
                  <th className="px-4 py-3">Info</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-pbx-ui-line">
                {jobs.map((job: IElectronAPIPrintJob) => {
                  const session = job.token ? sessionsByToken.get(job.token) : undefined;
                  const selectable = job.state === 'pending';
                  return (
                    <tr key={job.id} className="transition hover:bg-pbx-ui-fill">
                      <td className="px-4 py-3">
                        {selectable && (
                          <input
                            type="checkbox"
                            checked={selected.has(job.id)}
                            onChange={() => toggleOne(job.id)}
                            className="h-4 w-4 accent-pbx-ui-hi"
                            aria-label={`Select job ${job.id}`}
                          />
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <JobThumb token={job.token} fileName={job.fileName} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-mono text-[0.8rem] text-pbx-ui-ink">
                          {job.token ? shortToken(job.token) : '—'}
                        </div>
                        <div className="mt-0.5 text-xs text-pbx-ui-ink-muted">
                          {session ? formatTimestamp(session.created_at) : 'unknown session'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <JobStateBadge state={job.state} priority={job.priority} />
                      </td>
                      <td className="px-4 py-3">
                        {job.state === 'submitted' || job.state === 'processing' || job.state === 'completed' ? (
                          <span className="font-bold text-pbx-ui-ink">{job.copies ?? 1}×</span>
                        ) : (
                          <div className="inline-flex items-center overflow-hidden rounded-full border border-pbx-ui-line bg-pbx-ui-fill">
                            <button
                              onClick={() => void setJobCopies(job.id, (job.copies ?? 1) - 1)}
                              disabled={(job.copies ?? 1) <= 1}
                              aria-label="Fewer prints"
                              className="h-8 w-8 text-base font-bold text-pbx-ui-ink transition hover:bg-pbx-ui-fill disabled:opacity-30"
                            >
                              −
                            </button>
                            <span className="w-8 text-center text-sm font-black tabular-nums text-pbx-ui-ink">
                              {job.copies ?? 1}
                            </span>
                            <button
                              onClick={() => void setJobCopies(job.id, (job.copies ?? 1) + 1)}
                              disabled={(job.copies ?? 1) >= 10}
                              aria-label="More prints"
                              className="h-8 w-8 text-base font-bold text-pbx-ui-ink transition hover:bg-pbx-ui-fill disabled:opacity-30"
                            >
                              +
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-pbx-ui-ink-muted">
                        {job.error ? (
                          <span className="text-pbx-ui-danger">{job.error}</span>
                        ) : job.cupsJobId ? (
                          <span className="font-mono">{job.cupsJobId}</span>
                        ) : job.attempts > 0 ? (
                          `attempt ${job.attempts}`
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          {(job.state === 'failed' || job.state === 'canceled') && (
                            <button
                              onClick={() => void retryJob(job.id)}
                              disabled={busy === `retry:${job.id}`}
                              className="rounded-full border border-pbx-ui-hi/40 bg-pbx-ui-hi/10 px-3 py-1 text-xs font-medium text-pbx-ui-hi transition hover:bg-pbx-ui-hi/20 disabled:opacity-50"
                            >
                              Retry
                            </button>
                          )}
                          {(job.state === 'pending' || job.state === 'submitted' || job.state === 'processing') && (
                            <button
                              onClick={() => void cancelJob(job.id)}
                              disabled={busy === `cancel:${job.id}`}
                              className="rounded-full border border-pbx-ui-line bg-pbx-ui-fill px-3 py-1 text-xs font-medium text-pbx-ui-ink-soft transition hover:bg-pbx-ui-fill disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          )}
                          {job.state !== 'submitted' && job.state !== 'processing' && (
                            <button
                              onClick={() => void removeJob(job.id)}
                              disabled={busy === `remove:${job.id}`}
                              title="Remove from queue"
                              className="rounded-full border border-pbx-ui-line bg-pbx-ui-fill p-1.5 text-pbx-ui-ink-muted transition hover:bg-pbx-ui-fill hover:text-pbx-ui-ink disabled:opacity-50"
                            >
                              <IconTrash className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal open={addOpen} title="Add a session to the print queue" onClose={() => setAddOpen(false)} width="560px">
        <input
          value={addQuery}
          onChange={(event) => setAddQuery(event.target.value)}
          placeholder="Search by session token…"
          className="w-full rounded-full border border-pbx-ui-line bg-pbx-ui-fill px-4 py-2 text-sm text-pbx-ui-ink placeholder:text-pbx-ui-ink-muted focus:border-pbx-ui-brand/60 focus:outline-none"
        />
        <div className="mt-4 max-h-[50vh] space-y-1 overflow-y-auto">
          {addCandidates.length === 0 ? (
            <p className="px-2 py-6 text-center text-sm text-pbx-ui-ink-muted">No matching sessions.</p>
          ) : (
            addCandidates.map((session) => (
              <div
                key={session.token}
                className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-pbx-ui-fill"
              >
                <div className="min-w-0">
                  <div className="truncate font-mono text-xs text-pbx-ui-ink">{session.token}</div>
                  <div className="text-[11px] text-pbx-ui-ink-muted">
                    {formatTimestamp(session.created_at)} · print: {session.print_status}
                  </div>
                </div>
                <button
                  onClick={() => void enqueueSession(session)}
                  disabled={busy === `add:${session.token}`}
                  className="shrink-0 rounded-full border border-pbx-ui-hi/40 bg-pbx-ui-hi/10 px-3 py-1 text-xs font-medium text-pbx-ui-hi transition hover:bg-pbx-ui-hi/20 disabled:opacity-50"
                >
                  Add
                </button>
              </div>
            ))
          )}
        </div>
      </Modal>
    </div>
  );
};

export default PrintQueueScreen;
