import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { SessionRecord, listSessions } from '../../lib/sessions';
import { sessionPreviewUrl } from './AdminSessionsScreen';
import { BoothEvent, listEvents } from '../../lib/events';
import { RefreshIcon, UploadBadge, PrintBadge, formatTimestamp } from '../../components/admin/StatusBadge';
import { SkeletonTable } from '../../components/admin/Skeleton';
import { AdminNavArea } from '../../components/admin/AdminLayout';
import { BoothSettingsCard } from '../../components/admin/BoothSettingsCard';
import { LazyThumb } from '../../components/admin/LazyThumb';
import { PageHeader } from '../../components/admin/PageHeader';
import { IconChevronRight, IconImage } from '../../components/admin/AdminIcons';

interface AdminDashboardScreenProps {
  onNavigate: (area: AdminNavArea, query?: string) => void;
}

const isToday = (iso: string): boolean => new Date(iso).toDateString() === new Date().toDateString();

/** A failure count that opens the sessions behind it. */
const ProblemRow: React.FC<{ count: number; label: string; onOpen: () => void }> = ({ count, label, onOpen }) => (
  <button
    onClick={onOpen}
    className="flex min-h-[48px] w-full items-center gap-3 rounded-xl bg-pbx-ui-accent px-4 text-left text-sm font-semibold text-pbx-ui-ink transition hover:brightness-105"
  >
    <span className="text-lg font-extrabold tabular-nums">{count}</span>
    <span className="flex-1">{label}</span>
    <IconChevronRight className="h-4 w-4" />
  </button>
);

export const AdminDashboardScreen: React.FC<AdminDashboardScreenProps> = ({ onNavigate }) => {
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [events, setEvents] = useState<BoothEvent[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    // The event list only adds names, so its failure never hides the sessions.
    listEvents().then(setEvents, () => undefined);
    try {
      setSessions(await listSessions());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sessions');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(() => load(true), 30000);
    return () => clearInterval(timer);
  }, [load]);

  const eventNames = useMemo(() => new Map((events ?? []).map((event) => [event.id, event.name])), [events]);
  const activeEvents = (events ?? []).filter((event) => event.is_active);
  const today = sessions.filter((s) => isToday(s.created_at));
  const failedUploads = sessions.filter((s) => s.upload_status === 'error').length;
  const failedPrints = sessions.filter((s) => s.print_status === 'error').length;
  const recent = sessions.slice(0, 6);
  const ready = !loading && !(error && sessions.length === 0);

  return (
    <div>
      <PageHeader
        title="Dashboard"
        actions={<RefreshIcon onClick={() => { setRefreshing(true); load(true); }} spinning={refreshing} />}
      />

      {error && (
        <div role="alert" className="mb-4 rounded-xl border border-pbx-ui-danger/40 bg-pbx-ui-danger/10 px-4 py-3 text-sm text-pbx-ui-danger">
          {error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(280px,340px)_minmax(0,1fr)]">
        <section aria-label="Today" className="flex flex-col rounded-2xl bg-pbx-ui-brand p-6 text-pbx-ui-brand-fg">
          <p className="text-sm">Sessions today</p>
          <p className="text-6xl font-extrabold leading-none tracking-tight tabular-nums">{ready ? today.length : '…'}</p>
          <p className="mt-2 text-sm text-pbx-ui-brand-fg/85">{ready ? `${sessions.length} in total` : ' '}</p>

          <div className="mt-6 border-t border-white/20 pt-4">
            <p className="text-sm">{activeEvents.length === 1 ? 'Event running' : 'Events running'}</p>
            {events === null ? (
              <p className="mt-2 text-sm">…</p>
            ) : activeEvents.length === 0 ? (
              <p className="mt-2 text-sm text-pbx-ui-brand-fg/85">None. New sessions are not filed under an event.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {activeEvents.map((event) => (
                  <li key={event.id} className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate font-bold">{event.name}</span>
                    <span className="shrink-0 text-sm tabular-nums text-pbx-ui-brand-fg/85">
                      {today.filter((s) => s.event_id === event.id).length} today
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-auto space-y-2 pt-6">
            {ready && failedUploads > 0 && (
              <ProblemRow
                count={failedUploads}
                label={failedUploads === 1 ? 'failed upload' : 'failed uploads'}
                onOpen={() => onNavigate('sesi', 'upload=error')}
              />
            )}
            {ready && failedPrints > 0 && (
              <ProblemRow
                count={failedPrints}
                label={failedPrints === 1 ? 'failed print' : 'failed prints'}
                onOpen={() => onNavigate('sesi', 'print=error')}
              />
            )}
            {ready && failedUploads + failedPrints === 0 && (
              <p className="text-sm text-pbx-ui-brand-fg/85">No failed uploads or prints.</p>
            )}
          </div>
        </section>

        <section className="min-w-0 rounded-2xl bg-pbx-ui-raised p-2 pb-3">
          <div className="flex items-center justify-between px-4 py-3">
            <h2 className="text-lg font-bold text-pbx-ui-ink">Latest sessions</h2>
            <button
              onClick={() => onNavigate('sesi')}
              className="min-h-[44px] rounded-xl px-3 text-sm font-semibold text-pbx-ui-hi transition hover:bg-pbx-ui-fill"
            >
              All sessions
            </button>
          </div>
          {loading ? (
            <div className="px-4 pb-3">
              <SkeletonTable rows={5} />
            </div>
          ) : recent.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-pbx-ui-ink-muted">
              No sessions yet. Finish a booth round and it will show up here.
            </p>
          ) : (
            <ul>
              {recent.map((session) => {
                const preview = sessionPreviewUrl(session);
                return (
                  <li key={session.token}>
                    <button
                      onClick={() => onNavigate('sesi', `open=${encodeURIComponent(session.token)}`)}
                      className="flex w-full items-center gap-4 rounded-xl px-4 py-2 text-left transition hover:bg-pbx-ui-fill"
                    >
                      <span className="block h-14 w-11 shrink-0 overflow-hidden rounded-md bg-pbx-ui-fill">
                        {preview ? (
                          <LazyThumb src={preview} alt="" className="object-cover" iconClassName="h-5 w-5" />
                        ) : (
                          <span className="grid h-full place-items-center text-pbx-ui-ink-muted">
                            <IconImage className="h-5 w-5" />
                          </span>
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-pbx-ui-ink">
                          {(session.event_id && eventNames.get(session.event_id)) || 'No event'}
                        </span>
                        <span className="block text-xs text-pbx-ui-ink-muted">{formatTimestamp(session.created_at)}</span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-4">
                        <UploadBadge status={session.upload_status} />
                        <PrintBadge status={session.print_status} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <div className="mt-4">
        <BoothSettingsCard />
      </div>
    </div>
  );
};
