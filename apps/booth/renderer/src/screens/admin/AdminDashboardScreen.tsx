import React, { useCallback, useEffect, useState } from 'react';
import { SessionRecord, listSessions } from '../../lib/sessions';
import { RefreshIcon, UploadBadge, PrintBadge, formatTimestamp } from '../../components/admin/StatusBadge';
import { SkeletonTable } from '../../components/admin/Skeleton';
import { AdminNavArea } from '../../components/admin/AdminLayout';
import { BoothSettingsCard } from '../../components/admin/BoothSettingsCard';

interface AdminDashboardScreenProps {
  onNavigate: (area: AdminNavArea) => void;
}

const StatCard: React.FC<{ label: string; value: number; accent: string; pulse?: boolean }> = ({
  label,
  value,
  accent,
  pulse,
}) => (
  <div className="relative overflow-hidden rounded-xl border border-pbx-ui-line bg-pbx-ui-raised p-5">
    <span className={`absolute inset-x-0 top-0 h-1 ${accent}`} />
    <p className="text-sm text-pbx-ui-ink-muted">{label}</p>
    <p className={`mt-2 text-3xl font-bold tabular-nums ${pulse ? 'animate-pulse' : 'text-white'}`}>{value}</p>
  </div>
);

export const AdminDashboardScreen: React.FC<AdminDashboardScreenProps> = ({ onNavigate }) => {
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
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

  const synced = sessions.filter((s) => s.upload_status === 'success').length;
  const failedUploads = sessions.filter((s) => s.upload_status === 'error').length;
  const failedPrints = sessions.filter((s) => s.print_status === 'error').length;
  const recent = sessions.slice(0, 7);

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-pbx-ui-ink">Dashboard</h1>
          <p className="mt-0.5 text-sm text-pbx-ui-ink-muted">Session and booth health at a glance</p>
        </div>
        <RefreshIcon onClick={() => { setRefreshing(true); load(true); }} spinning={refreshing} />
      </header>

      {error && (
        <div className="rounded-lg border border-pbx-ui-danger/40 bg-pbx-ui-danger/10 px-4 py-3 text-sm text-pbx-ui-danger">
          {error}
        </div>
      )}

      <BoothSettingsCard />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total sessions" value={sessions.length} accent="bg-pbx-ui-secondary" />
        <StatCard label="Synced" value={synced} accent="bg-pbx-ui-hi" />
        <StatCard label="Upload failed" value={failedUploads} accent="bg-pbx-ui-danger" />
        <StatCard label="Print failed" value={failedPrints} accent={failedPrints > 0 ? 'bg-pbx-ui-danger' : 'bg-pbx-ui-fill-strong'} />
      </div>

      <section className="rounded-2xl border border-pbx-ui-line bg-pbx-ui-raised">
        <div className="flex items-center justify-between border-b border-pbx-ui-line px-5 py-4">
          <h2 className="font-semibold text-pbx-ui-ink">Recent sessions</h2>
          <button
            onClick={() => onNavigate('sesi')}
            className="text-sm font-medium text-pbx-ui-hi transition hover:text-pbx-ui-hi-strong"
          >
            View all →
          </button>
        </div>
        {loading ? (
          <div className="p-5">
            <SkeletonTable rows={5} />
          </div>
        ) : recent.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-pbx-ui-ink-muted">
            No sessions yet. Finish a booth round and it will show up here.
          </p>
        ) : (
          <ul className="divide-y divide-pbx-ui-line">
            {recent.map((session) => (
              <li key={session.token} className="flex items-center gap-3 px-5 py-3.5">
                <span
                  className="min-w-0 flex-1 truncate font-mono text-xs text-pbx-ui-ink"
                  title={session.token}
                >
                  {session.token}
                </span>
                <p className="hidden shrink-0 text-sm text-pbx-ui-ink-muted sm:block">
                  {formatTimestamp(session.created_at)}
                </p>
                <span className="ml-auto flex shrink-0 items-center gap-2">
                  <UploadBadge status={session.upload_status} />
                  <PrintBadge status={session.print_status} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};