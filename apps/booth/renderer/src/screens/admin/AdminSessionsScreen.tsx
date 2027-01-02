import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  SessionFileState,
  SessionPrintStatus,
  SessionRecord,
  SessionUploadStatus,
  deleteSessions,
  deleteUploadedBlobs,
  getUploadedBlob,
  isManualSession,
  listSessions,
  sessionFileUrl,
  sessionPreviewFileUrl,
  patchSessionMeta,
  sessionPrintCopies,
  sessionPrintedCopies,
  updateSessionRecord,
} from '../../lib/sessions';
import { registerGallerySession, SessionUploadFile, uploadSessionFiles, deleteGallerySession } from '../../utils/sessionUpload';
import { generateQrDataUrl } from '../../utils/qr';
import { APP_URL, GALLERY_URL } from '../../config';
import { dropPendingUploads } from '../../lib/uploadJob';
import { trackPrintToken } from '../../lib/organize';
import { downloadBlob } from '../../lib/voucherCard';
import { BoothOutputSettings, savedPrinterSettings, useBoothConfig } from '../../store/boothConfigStore';
import { ConfirmModal } from '../../components/admin/Modal';
import { PrintSessionModal } from '../../components/admin/PrintSessionModal';
import { ManualSessionModal } from '../../components/admin/ManualSessionModal';
import { redoablePhotoNames, redoSessionFrame } from '../../lib/manualSession';
import { SkeletonCard } from '../../components/admin/Skeleton';
import { LazyThumb } from '../../components/admin/LazyThumb';
import { useNearViewport } from '../../hooks/useNearViewport';
import { EventsManager } from '../../components/admin/EventsManager';
import { EventBackupModal } from '../../components/admin/EventBackup';
import { PlannedSessions } from '../../components/admin/PlannedSessions';
import { assignSessionsToEvent, BoothEvent, listEvents, soleActiveEvent } from '../../lib/events';
import {
  formatTimestamp,
  OrganizePendingBadge,
  PrintBadge,
  SocialConsentBadge,
  RefreshIcon,
  UploadBadge,
} from '../../components/admin/StatusBadge';
import {
  IconDownload,
  IconEye,
  IconGif,
  IconImage,
  IconPencil,
  IconPlus,
  IconPrinter,
  IconQr,
  IconSearch,
  IconTrash,
  IconUpload,
} from '../../components/admin/AdminIcons';

type DatePreset = 'all' | 'today' | '7d' | '30d' | 'custom';
type StatusFilter = 'all' | SessionUploadStatus | SessionPrintStatus;
/** 'all', 'none' (unassigned) or an event id. */
type EventFilter = 'all' | 'none' | string;

/**
 * Worker gallery URL for a token. This is what every admin QR/link points at —
 * timed sessions store the /organize/:token page as download_url so the QR on
 * the booth routes the customer to arranging, but by the time the admin opens a
 * session the finished outputs live on the gallery page.
 */
/** Prints made so far / prints chosen for the session (counted when each print job finishes). */
/** Replaces the print status on sessions the operator made by hand (nothing is printed for them). */
const ManualBadge: React.FC = () => (
  <span className="inline-flex items-center rounded-full border border-pbx-ui-line bg-pbx-ui-fill px-2.5 py-1 text-xs font-medium text-pbx-ui-ink-soft">
    Manual
  </span>
);

const PrintCountBadge: React.FC<{ session: SessionRecord }> = ({ session }) => {
  const chosen = sessionPrintCopies(session);
  const printed = sessionPrintedCopies(session);
  if (chosen === null && printed === 0) return null;
  const done = chosen !== null && printed >= chosen;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[0.7rem] font-bold ${
        done ? 'border-pbx-ui-hi/30 bg-pbx-ui-hi/10 text-pbx-ui-hi' : 'border-white/15 bg-white/5 text-white/70'
      }`}
      title={`Printed ${printed}${chosen !== null ? ` of ${chosen}` : ''} cop${printed === 1 ? 'y' : 'ies'}`}
    >
      {chosen !== null ? `${printed}/${chosen}` : printed} printed
    </span>
  );
};

const galleryUrl = (token: string): string => (GALLERY_URL ? `${GALLERY_URL}/p/${token}` : '');

/**
 * Flow 2 (timed) session whose guest has not finished the organize page yet:
 * no framed output and no print request. Until then the admin can open the
 * organize page for the guest; once it is done, only the gallery is offered.
 */
const isOrganizePending = (session: SessionRecord): boolean =>
  session.flow_mode === 'timed' &&
  session.print_status !== 'ready_to_print' &&
  session.print_status !== 'queued' &&
  !session.files.some((file) => file.name === 'framed.png' && file.uploaded);

const organizeUrl = (session: SessionRecord): string =>
  session.download_url.includes('/organize/')
    ? session.download_url
    : APP_URL
      ? `${APP_URL}/organize/${session.token}`
      : '';

/** Where the admin's link / QR for a session points (organize while pending). */
const sessionLink = (session: SessionRecord): { url: string; pending: boolean } => {
  const pending = isOrganizePending(session) && Boolean(organizeUrl(session));
  return { url: pending ? organizeUrl(session) : galleryUrl(session.token), pending };
};

interface ResultLinkProps {
  src: string | null;
  /** Smaller image to show; the link still opens `src`. */
  preview?: string | null;
  label: string;
  icon: React.ReactNode;
  fit?: 'cover' | 'contain';
}

/**
 * The outputs the booth produces AFTER the customer arranges (see
 * printListener.handleRequest): framed.png is always generated, the two GIFs
 * only when their toggles are on. These belong to the session record so the
 * results modal can show them, but the booth's patch can be missed (offline
 * snapshot, killed renderer, race) even though the gallery holds the files.
 */
const GENERATED_OUTPUTS: Array<[name: string, toggle: keyof BoothOutputSettings]> = [
  ['framed.png', 'framed'],
  ['result.gif', 'gif'],
  ['result-live.gif', 'framedLive'],
];

/**
 * Whether a session's record is missing an output the booth makes. Outputs
 * switched off in setup never arrive, so they must not count as missing (the
 * admin window shares the booth's setup). Timed sessions always get framed.png.
 */
const needsGallerySync = (row: SessionRecord): boolean => {
  const { outputs } = useBoothConfig.getState();
  return GENERATED_OUTPUTS.some(
    ([name, toggle]) =>
      (outputs[toggle] || (name === 'framed.png' && row.flow_mode === 'timed')) &&
      !row.files.some((file) => file.name === name && file.uploaded),
  );
};

/** When this window last asked the gallery about each session. */
const galleryCheckedAt = new Map<string, number>();
/** Checks still waiting or running, so a refresh never asks twice at once. */
const galleryChecking = new Set<string>();
/** Few at a time: on a slow connection they share it with the previews. */
const GALLERY_CHECKS_AT_ONCE = 4;
const MINUTE = 60_000;

/**
 * How often an incomplete session is re-checked, by age. The list holds every
 * session ever and each check is a Worker request, so one that stays incomplete
 * (a guest who never arranged, a failed upload) must not cost a request every
 * refresh forever. Recent ones are checked every refresh while outputs are still
 * landing; older ones once per window.
 */
const gallerySyncEvery = (age: number): number =>
  age < 30 * MINUTE ? 0 : age < 12 * 60 * MINUTE ? 10 * MINUTE : Infinity;

/** Merge the gallery's file list into a session record's files by name. */
const mergeGalleryFiles = (
  row: SessionRecord,
  galleryFiles: Array<{ name?: unknown; size?: unknown; url?: unknown }>,
): SessionFileState[] => {
  const next: SessionFileState[] = row.files.slice();
  for (const file of galleryFiles) {
    const name = String(file.name ?? '');
    if (!name || /[.]json$/i.test(name)) continue;
    const url = String(file.url ?? '') || sessionFileUrl(row.token, name) || '';
    const index = next.findIndex((entry) => entry.name === name);
    if (index >= 0) {
      const existing = next[index];
      if (!existing.uploaded) {
        next[index] = {
          ...existing,
          uploaded: true,
          size: existing.size ?? (typeof file.size === 'number' ? file.size : undefined),
          url: url || existing.url,
        };
      } else if (!existing.url && url) {
        next[index] = { ...existing, url };
      }
    } else {
      next.push({ name, uploaded: true, size: typeof file.size === 'number' ? file.size : undefined, url });
    }
  }
  return next;
};

/**
 * Safety net: the gallery is the source of truth for whether files actually
 * uploaded. Sessions left stuck on "uploading" (e.g. the booth was killed or
 * its renderer lost the final patch) get healed here from the gallery's own
 * record, and any session whose generated outputs (framed.png + GIFs) were
 * never recorded gets them merged back in — so the dashboard always shows
 * reality, raw photos and produced outputs alike.
 *
 * Runs behind the list, which is already on screen: each healed session is
 * handed to `onSynced` as soon as its own check is done.
 */
const reconcileFromGallery = async (
  rows: SessionRecord[],
  onSynced: (token: string, patch: Partial<SessionRecord>) => void,
): Promise<void> => {
  if (!GALLERY_URL) {
    return;
  }
  const now = Date.now();
  const candidates = rows.filter((row) => {
    const age = now - new Date(row.created_at).getTime();
    const incomplete = needsGallerySync(row) || (row.upload_status === 'uploading' && age > 60_000);
    if (!incomplete || galleryChecking.has(row.token)) return false;
    const checkedAt = galleryCheckedAt.get(row.token);
    return checkedAt === undefined || now - checkedAt >= gallerySyncEvery(age);
  });
  for (const row of candidates) galleryChecking.add(row.token);

  const check = async (row: SessionRecord) => {
    try {
      const response = await fetch(`${GALLERY_URL}/api/sessions/${encodeURIComponent(row.token)}`);
      galleryCheckedAt.set(row.token, Date.now());
      if (!response.ok) {
        return;
      }
      const body = (await response.json()) as { files?: Array<{ name?: unknown; size?: unknown; url?: unknown }> };
      const merged = mergeGalleryFiles(row, body.files ?? []);
      const changed = merged.length !== row.files.length;
      const staleUploading =
        row.upload_status === 'uploading' && row.created_at && now - new Date(row.created_at).getTime() > 60_000;
      if (!changed && !staleUploading) {
        return;
      }
      const patch: Pick<SessionRecord, 'files'> & Partial<Pick<SessionRecord, 'upload_status' | 'print_status'>> = { files: merged };
      if (staleUploading) {
        patch.upload_status = 'success';
        patch.print_status = 'success';
      }
      updateSessionRecord(row.token, patch);
      onSynced(row.token, patch);
    } catch {
      // Gallery unreachable — leave the row untouched; next refresh retries.
      galleryCheckedAt.delete(row.token);
    } finally {
      galleryChecking.delete(row.token);
    }
  };

  const queue = candidates.slice();
  const worker = async () => {
    for (let row = queue.shift(); row; row = queue.shift()) await check(row);
  };
  await Promise.all(Array.from({ length: Math.min(GALLERY_CHECKS_AT_ONCE, queue.length) }, worker));
};

/** Small image of the best available preview: the framed result, else the first photo. */
const sessionPreviewUrl = (session: SessionRecord): string | null => {
  const framed = session.files.find((file) => file.name === 'framed.png' && file.uploaded);
  const photo = session.files
    // Booth photos are photo-NN, those of a manual session foto-NN (which may also be a video).
    .filter((file) => /^(photo|foto)-.*\.(jpe?g|png|webp|gif)$/i.test(file.name) && file.uploaded)
    .sort((a, b) => a.name.localeCompare(b.name))[0];
  const file = framed ?? photo;
  return file ? sessionPreviewFileUrl(session.token, file.name) : null;
};

/** `toggle` picks or drops one session, `range` picks everything from the last picked one to this one. */
type SelectMode = 'toggle' | 'range';

/**
 * Ctrl (Cmd on a Mac) or Shift + click anywhere on a card or row selects it, like
 * files in a folder. Buttons, links and the checkbox keep their own click.
 */
const selectClickProps = (onSelect: (mode: SelectMode) => void) => ({
  onMouseDown: (event: React.MouseEvent) => {
    // Shift + click would otherwise mark the text in between.
    if (event.shiftKey) event.preventDefault();
  },
  onClick: (event: React.MouseEvent) => {
    if (!event.shiftKey && !event.ctrlKey && !event.metaKey) return;
    if ((event.target as Element).closest('a, button, input')) return;
    // Keeps the checkbox's label from toggling it a second time.
    event.preventDefault();
    onSelect(event.shiftKey ? 'range' : 'toggle');
  },
});

interface SessionCardProps {
  session: SessionRecord;
  event: BoothEvent | null;
  selected: boolean;
  uploadBusy: boolean;
  onSelect: (mode: SelectMode) => void;
  onOpen: () => void;
  onReupload: () => void;
  /** Opens the print confirmation; absent when the session cannot be printed here. */
  onPrint?: () => void;
  /** Redo the frame with this session's own photos; absent when it has none. */
  onChangeFrame?: () => void;
}

type SessionsView = 'gallery' | 'list';
const SESSIONS_VIEW_KEY = 'pb-admin-sessions-view';

const readSessionsView = (): SessionsView => {
  try {
    return localStorage.getItem(SESSIONS_VIEW_KEY) === 'list' ? 'list' : 'gallery';
  } catch {
    return 'gallery';
  }
};

/** Compact table row for the list view: same data and actions as the card. */
const SessionRow: React.FC<SessionCardProps> = ({
  session,
  event,
  selected,
  uploadBusy,
  onSelect,
  onOpen,
  onReupload,
  onPrint,
  onChangeFrame,
}) => {
  const preview = sessionPreviewUrl(session);
  const isFramed = session.files.some((file) => file.name === 'framed.png' && file.uploaded);
  const photoCount = session.files.filter((file) => file.name.startsWith('photo-')).length;
  const link = sessionLink(session);
  return (
    <tr
      {...selectClickProps(onSelect)}
      className={`border-b border-pbx-ui-line transition last:border-0 ${
        selected ? 'bg-pbx-ui-hi/10' : 'hover:bg-white/[0.03]'
      }`}
    >
      <td className="w-10 px-3 py-2">
        <input
          type="checkbox"
          checked={selected}
          onChange={(event) => onSelect((event.nativeEvent as MouseEvent).shiftKey ? 'range' : 'toggle')}
          className="h-4 w-4 accent-pbx-ui-hi"
          aria-label={`Select ${session.token}`}
        />
      </td>
      <td className="w-16 py-2">
        <button
          onClick={onOpen}
          title="View results"
          className="block h-14 w-11 overflow-hidden rounded-md bg-pbx-ui-fill ring-1 ring-pbx-ui-line transition hover:ring-pbx-ui-hi/60"
        >
          {preview ? (
            <LazyThumb
              src={preview}
              alt=""
              className={isFramed ? 'object-contain p-0.5' : 'object-cover'}
              iconClassName="h-5 w-5"
            />
          ) : (
            <span className="grid h-full place-items-center text-pbx-ui-ink-muted">
              <IconImage className="h-5 w-5" />
            </span>
          )}
        </button>
      </td>
      <td className="px-3 py-2">
        <p className="truncate text-sm font-semibold text-pbx-ui-ink" title={event?.name ?? 'Unassigned'}>
          {event ? event.name : <span className="text-pbx-ui-ink-muted">Unassigned</span>}
        </p>
        <p className="truncate font-mono text-xs text-pbx-ui-ink-muted" title={session.token}>
          {session.token.slice(0, 8)}
        </p>
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-xs text-pbx-ui-ink-soft">{formatTimestamp(session.created_at)}</td>
      <td className="whitespace-nowrap px-3 py-2 text-xs text-pbx-ui-ink-soft">
        {photoCount} photo{photoCount === 1 ? '' : 's'}
      </td>
      <td className="px-3 py-2">
        <div className="flex flex-wrap gap-1.5">
          <UploadBadge status={session.upload_status} />
          {isManualSession(session) ? <ManualBadge /> : link.pending ? <OrganizePendingBadge /> : <PrintBadge status={session.print_status} />}
          <PrintCountBadge session={session} />
          <SocialConsentBadge consent={session.social_consent} />
        </div>
      </td>
      <td className="px-3 py-2">
        <div className="flex items-center justify-end gap-1.5">
          {session.upload_status === 'error' && (
            <button
              onClick={onReupload}
              disabled={uploadBusy}
              title="Re-upload failed files"
              className="grid h-8 w-8 place-items-center rounded-full bg-pbx-ui-fill text-pbx-ui-ink transition hover:bg-pbx-ui-fill-strong disabled:opacity-60"
            >
              {uploadBusy ? (
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-pbx-ui-line-strong border-t-white" />
              ) : (
                <IconUpload className="h-4 w-4" />
              )}
            </button>
          )}
          {link.url && (
            <a
              href={link.url}
              target="_blank"
              rel="noreferrer"
              title={link.pending ? 'Organize frame' : 'Open gallery'}
              className={`grid h-8 w-8 place-items-center rounded-full transition ${
                link.pending ? 'bg-pbx-ui-secondary text-white hover:brightness-110' : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              {link.pending ? <IconPencil className="h-4 w-4" /> : <IconQr className="h-4 w-4" />}
            </a>
          )}
          {onChangeFrame && (
            <button
              onClick={onChangeFrame}
              title="Ubah frame"
              aria-label="Ubah frame sesi"
              className="grid h-8 w-8 place-items-center rounded-full bg-pbx-ui-fill text-pbx-ui-ink transition hover:bg-pbx-ui-fill-strong"
            >
              <IconImage className="h-4 w-4" />
            </button>
          )}
          {onPrint && (
            <button
              onClick={onPrint}
              title="Print"
              aria-label="Print session"
              className="grid h-8 w-8 place-items-center rounded-full bg-pbx-ui-fill text-pbx-ui-ink transition hover:bg-pbx-ui-fill-strong"
            >
              <IconPrinter className="h-4 w-4" />
            </button>
          )}
          <button
            onClick={onOpen}
            title="View results"
            className="grid h-8 w-8 place-items-center rounded-full bg-pbx-ui-hi text-pbx-ui-hi-fg transition hover:bg-pbx-ui-hi-strong"
          >
            <IconEye className="h-4 w-4" />
          </button>
        </div>
      </td>
    </tr>
  );
};

/** Gallery / list switch (two icon buttons). */
const ViewToggle: React.FC<{ view: SessionsView; onChange: (view: SessionsView) => void }> = ({ view, onChange }) => (
  <div className="inline-flex rounded-full border border-pbx-ui-line bg-pbx-ui-fill p-0.5" role="group" aria-label="Sessions view">
    {(
      [
        {
          id: 'gallery',
          label: 'Gallery view',
          icon: (
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden="true">
              <rect x="3" y="3" width="7.5" height="7.5" rx="1.5" stroke="currentColor" strokeWidth="2" />
              <rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" stroke="currentColor" strokeWidth="2" />
              <rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" stroke="currentColor" strokeWidth="2" />
              <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" stroke="currentColor" strokeWidth="2" />
            </svg>
          ),
        },
        {
          id: 'list',
          label: 'List view',
          icon: (
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden="true">
              <path d="M9 6h12M9 12h12M9 18h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <rect x="3" y="4.5" width="3" height="3" rx="0.8" fill="currentColor" />
              <rect x="3" y="10.5" width="3" height="3" rx="0.8" fill="currentColor" />
              <rect x="3" y="16.5" width="3" height="3" rx="0.8" fill="currentColor" />
            </svg>
          ),
        },
      ] as const
    ).map((option) => (
      <button
        key={option.id}
        onClick={() => onChange(option.id)}
        title={option.label}
        aria-label={option.label}
        aria-pressed={view === option.id}
        className={`grid h-8 w-9 place-items-center rounded-full transition ${
          view === option.id ? 'bg-pbx-ui-hi text-pbx-ui-hi-fg' : 'text-white/60 hover:bg-white/10 hover:text-white'
        }`}
      >
        {option.icon}
      </button>
    ))}
  </div>
);

/** Grid card mirroring the Frames screen: framed result + session info. */
const SessionCard: React.FC<SessionCardProps> = ({
  session,
  event,
  selected,
  uploadBusy,
  onSelect,
  onOpen,
  onReupload,
  onPrint,
  onChangeFrame,
}) => {
  const preview = sessionPreviewUrl(session);
  const isFramed = session.files.some((file) => file.name === 'framed.png' && file.uploaded);
  const photoCount = session.files.filter((file) => file.name.startsWith('photo-')).length;
  const link = sessionLink(session);
  return (
    <div
      {...selectClickProps(onSelect)}
      className={`group relative overflow-hidden rounded-xl border bg-pbx-ui-raised shadow-sm transition ${
        selected ? 'border-pbx-ui-hi ring-2 ring-pbx-ui-hi/40' : 'border-white/10 hover:border-pbx-ui-brand/40'
      }`}
    >
      <div className="relative aspect-[3/4] bg-pbx-ui-fill">
        {preview ? (
          <LazyThumb
            src={preview}
            alt={`Session ${session.token}`}
            className={isFramed ? 'object-contain p-2' : 'object-cover'}
          />
        ) : (
          <div className="grid h-full place-items-center text-pbx-ui-ink-muted">
            <IconImage className="h-10 w-10" />
          </div>
        )}

        <div className="absolute inset-0 z-10 flex items-center justify-center gap-3 bg-black/55 opacity-100 transition md:opacity-0 md:group-hover:opacity-100">
          <button
            onClick={onOpen}
            title="View results"
            className="grid h-10 w-10 place-items-center rounded-full bg-pbx-ui-hi text-pbx-ui-hi-fg transition hover:bg-pbx-ui-hi-strong"
          >
            <IconEye />
          </button>
          {link.url && (
            <a
              href={link.url}
              target="_blank"
              rel="noreferrer"
              title={link.pending ? 'Organize frame' : 'Open gallery'}
              className={`grid h-10 w-10 place-items-center rounded-full backdrop-blur transition ${
                link.pending ? 'bg-pbx-ui-secondary text-white hover:brightness-110' : 'bg-white/15 text-white hover:bg-white/30'
              }`}
            >
              {link.pending ? <IconPencil className="h-5 w-5" /> : <IconQr className="h-5 w-5" />}
            </a>
          )}
          {onChangeFrame && (
            <button
              onClick={onChangeFrame}
              title="Ubah frame"
              aria-label="Ubah frame sesi"
              className="grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/30"
            >
              <IconImage className="h-5 w-5" />
            </button>
          )}
          {onPrint && (
            <button
              onClick={onPrint}
              title="Print"
              aria-label="Print session"
              className="grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/30"
            >
              <IconPrinter className="h-5 w-5" />
            </button>
          )}
          {session.upload_status === 'error' && (
            <button
              onClick={onReupload}
              disabled={uploadBusy}
              title="Re-upload failed files"
              className="grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/30 disabled:opacity-60"
            >
              {uploadBusy ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-pbx-ui-line-strong border-t-white" />
              ) : (
                <IconUpload className="h-5 w-5" />
              )}
            </button>
          )}
        </div>

        {/* Above the hover overlay so selecting never needs a hover first. */}
        <label className="absolute left-2 top-2 z-20 grid h-8 w-8 cursor-pointer place-items-center rounded-full bg-black/55 backdrop-blur">
          <input
            type="checkbox"
            checked={selected}
            onChange={(event) => onSelect((event.nativeEvent as MouseEvent).shiftKey ? 'range' : 'toggle')}
            className="h-4 w-4 accent-pbx-ui-hi"
            aria-label={`Select ${session.token}`}
          />
        </label>
      </div>

      <div className="space-y-2 px-3 py-3">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-sm font-semibold text-pbx-ui-ink" title={event?.name ?? 'Unassigned'}>
            {event ? event.name : <span className="text-pbx-ui-ink-muted">Unassigned</span>}
          </p>
          <span className="shrink-0 text-xs text-pbx-ui-ink-muted">
            {photoCount} photo{photoCount === 1 ? '' : 's'}
          </span>
        </div>
        <p className="truncate text-xs text-pbx-ui-ink-muted" title={session.token}>
          {formatTimestamp(session.created_at)} · <span className="font-mono">{session.token.slice(0, 8)}</span>
        </p>
        <div className="flex flex-wrap gap-1.5">
          <UploadBadge status={session.upload_status} />
          {isManualSession(session) ? <ManualBadge /> : link.pending ? <OrganizePendingBadge /> : <PrintBadge status={session.print_status} />}
          <PrintCountBadge session={session} />
          <SocialConsentBadge consent={session.social_consent} />
        </div>
      </div>
    </div>
  );
};

/** framed.png is the print sheet (stored as JPEG); name it by capture time + token. */
const framedFileName = (session: SessionRecord, blob: Blob): string => {
  const d = new Date(session.created_at);
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = Number.isNaN(d.getTime())
    ? 'unknown'
    : `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
  const ext = blob.type === 'image/png' ? 'png' : 'jpg';
  return `framed-${stamp}-${session.token.slice(0, 8)}.${ext}`;
};

/** A session's framed sheet: the booth's local copy first, else the gallery. */
const loadFramedBlob = async (session: SessionRecord): Promise<Blob | null> => {
  const local = await getUploadedBlob(session.token, 'framed.png');
  if (local) return local;
  const url = sessionFileUrl(session.token, 'framed.png');
  if (!url) return null;
  try {
    const response = await fetch(url);
    return response.ok ? await response.blob() : null;
  } catch {
    return null;
  }
};

/** Sessions put on screen at first, and added each time the end of the list comes near. */
const SESSIONS_BATCH = 24;

/**
 * End of the rendered part of the list: asks for the next batch once it comes
 * near the screen. Key it by the count so each batch gets a fresh one.
 */
const ListEnd: React.FC<{ onNear: () => void; children: React.ReactNode }> = ({ onNear, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const near = useNearViewport(ref, 300);
  useEffect(() => {
    if (near) onNear();
    // Only when it comes near; onNear is new on every render.
  }, [near]);
  return (
    <div ref={ref} className="py-6 text-center text-xs text-pbx-ui-ink-muted">
      {children}
    </div>
  );
};

export const AdminSessionsScreen: React.FC = () => {
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** Bulk framed download progress, e.g. "3 / 12"; null when idle. */
  const [downloadProgress, setDownloadProgress] = useState<string | null>(null);
  const [printTarget, setPrintTarget] = useState<SessionRecord | null>(null);
  const [printBusy, setPrintBusy] = useState(false);
  const [printCopies, setPrintCopies] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [resultsToken, setResultsToken] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [resultsQr, setResultsQr] = useState<string | null>(null);
  const [resultsQrFull, setResultsQrFull] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [uploadFilter, setUploadFilter] = useState<StatusFilter>('all');
  const [printFilter, setPrintFilter] = useState<StatusFilter>('all');
  const [events, setEvents] = useState<BoothEvent[]>([]);
  const [eventFilter, setEventFilter] = useState<EventFilter>('all');
  const [eventsOpen, setEventsOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [moveBusy, setMoveBusy] = useState(false);
  const [view, setView] = useState<SessionsView>(readSessionsView);
  const changeView = (next: SessionsView) => {
    setView(next);
    try {
      localStorage.setItem(SESSIONS_VIEW_KEY, next);
    } catch {
      // Private mode: the choice just isn't remembered.
    }
  };

  /** Number of the latest refresh, and whether it is still running. */
  const refreshSeq = useRef(0);
  const refreshRunning = useRef(false);

  const refresh = useCallback(async (silent = false) => {
    const seq = ++refreshSeq.current;
    refreshRunning.current = true;
    if (!silent) setLoading(true);
    try {
      const [rows, eventRows] = await Promise.all([
        listSessions(),
        // Events are optional context: a failure here must not hide sessions.
        listEvents().catch(() => null),
      ]);
      // A newer refresh started meanwhile: its answer is the one to show.
      if (seq !== refreshSeq.current) return;
      if (eventRows) setEvents(eventRows);
      setSessions(rows);
      setError(null);
      // Not awaited: the list must not wait for one gallery request per session.
      void reconcileFromGallery(rows, (token, patch) =>
        setSessions((all) => all.map((row) => (row.token === token ? { ...row, ...patch } : row))),
      );
    } catch (err) {
      if (seq === refreshSeq.current) setError(err instanceof Error ? err.message : 'Failed to load sessions');
    } finally {
      if (seq === refreshSeq.current) {
        refreshRunning.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(() => {
      // On a slow connection let the running one finish instead of piling up.
      if (!refreshRunning.current) refresh(true);
    }, 30000);
    return () => clearInterval(timer);
  }, [refresh]);

  const eventsById = useMemo(() => new Map(events.map((event) => [event.id, event])), [events]);
  const eventCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const session of sessions) {
      if (session.event_id) counts.set(session.event_id, (counts.get(session.event_id) ?? 0) + 1);
    }
    return counts;
  }, [sessions]);
  const activeEvents = events.filter((event) => event.is_active);
  const activeEvent = soleActiveEvent(events);

  const filteredSessions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const now = new Date();
    let from: Date | null = null;
    let to: Date | null = null;

    if (datePreset === 'today') {
      from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    } else if (datePreset === '7d') {
      from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else if (datePreset === '30d') {
      from = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    } else if (datePreset === 'custom') {
      if (customFrom) from = new Date(`${customFrom}T00:00:00`);
      if (customTo) to = new Date(`${customTo}T23:59:59.999`);
    }

    return sessions.filter((session) => {
      if (eventFilter === 'none' && session.event_id) return false;
      if (eventFilter !== 'all' && eventFilter !== 'none' && session.event_id !== eventFilter) return false;
      if (query) {
        const eventName = session.event_id ? eventsById.get(session.event_id)?.name ?? '' : '';
        if (!session.token.toLowerCase().includes(query) && !eventName.toLowerCase().includes(query)) return false;
      }
      if (uploadFilter !== 'all' && session.upload_status !== uploadFilter) return false;
      if (printFilter !== 'all' && session.print_status !== printFilter) return false;
      const created = new Date(session.created_at).getTime();
      if (from && created < from.getTime()) return false;
      if (to && created > to.getTime()) return false;
      return true;
    });
  }, [sessions, searchQuery, datePreset, customFrom, customTo, uploadFilter, printFilter, eventFilter, eventsById]);

  // Lazy list: only the first batch is rendered, more as the end comes near.
  // Filters, counts and "select all" still work on every matching session.
  const [shownCount, setShownCount] = useState(SESSIONS_BATCH);
  const shownSessions = filteredSessions.slice(0, shownCount);
  const hasMore = shownCount < filteredSessions.length;
  useEffect(() => {
    setShownCount(SESSIONS_BATCH);
  }, [searchQuery, datePreset, customFrom, customTo, uploadFilter, printFilter, eventFilter, view]);

  const allVisibleSelected = filteredSessions.length > 0 && filteredSessions.every((s) => selected.has(s.token));

  /**
   * Where a Shift range starts, and what was selected before it: another Shift
   * click redraws the range from the same start instead of adding to it.
   */
  const rangeStart = useRef<{ token: string; base: Set<string> } | null>(null);
  const clearSelection = () => {
    rangeStart.current = null;
    setSelected(new Set());
  };

  const toggleAll = () => {
    rangeStart.current = null;
    setSelected(allVisibleSelected ? new Set() : new Set(filteredSessions.map((s) => s.token)));
  };

  const selectSession = (token: string, mode: SelectMode) => {
    const start = rangeStart.current;
    if (mode === 'range') {
      const from = start ? filteredSessions.findIndex((s) => s.token === start.token) : -1;
      const to = filteredSessions.findIndex((s) => s.token === token);
      if (start && from >= 0 && to >= 0) {
        const range = filteredSessions.slice(Math.min(from, to), Math.max(from, to) + 1);
        setSelected(new Set([...start.base, ...range.map((s) => s.token)]));
        return;
      }
    }
    const next = new Set(selected);
    // Shift with nothing to start from just picks this one.
    if (mode === 'toggle' && next.has(token)) next.delete(token);
    else next.add(token);
    rangeStart.current = { token, base: next };
    setSelected(next);
  };
  const hiddenSelected = selected.size - filteredSessions.filter((s) => selected.has(s.token)).length;

  const handleReupload = async (session: SessionRecord) => {
    setBusy(`upload:${session.token}`);
    try {
      const failed = session.files.filter((file) => !file.uploaded && file.name);
      const uploads: SessionUploadFile[] = [];
      for (const file of failed) {
        const blob = await getUploadedBlob(session.token, file.name);
        if (blob) uploads.push({ blob, name: file.name });
      }
      if (uploads.length === 0) {
        setError('No cached files to re-upload for this session were found on this device.');
        setBusy(null);
        return;
      }
      if (!GALLERY_URL) {
        setError('Gallery is not configured (VITE_GALLERY_URL), cannot re-upload.');
        setBusy(null);
        return;
      }
      await registerGallerySession(GALLERY_URL, session.token);
      const results = await uploadSessionFiles(uploads, GALLERY_URL, session.token);
      const merged = session.files.map((file) => {
        const result = results.find((r) => r.name === file.name);
        if (!result) return file;
        return {
          ...file,
          uploaded: result.ok,
          url: result.ok ? sessionFileUrl(session.token, file.name) ?? undefined : file.url,
        };
      });
      updateSessionRecord(session.token, {
        files: merged,
        download_url: session.download_url,
        upload_status: results.some((r) => !r.ok) ? 'error' : 'success',
      });
      await refresh(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Re-upload failed');
    } finally {
      setBusy(null);
    }
  };

  const handleMove = async (eventId: string | null) => {
    setMoveBusy(true);
    try {
      await assignSessionsToEvent(Array.from(selected), eventId);
      const target = eventId ? eventsById.get(eventId)?.name ?? 'the event' : 'Unassigned';
      setNotice(`Moved ${selected.size} session${selected.size === 1 ? '' : 's'} to ${target}.`);
      clearSelection();
      await refresh(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Moving sessions failed');
    } finally {
      setMoveBusy(false);
    }
  };

  /** Printing needs the desktop app (the hosted /admin has no printer) and a framed sheet. */
  const canPrint = typeof window.electronAPI?.printer?.enqueue === 'function';
  const printHandler = (session: SessionRecord) =>
    canPrint && session.files.some((file) => file.name === 'framed.png')
      ? () => {
          // A manual print is its own run: always starts at 1, never from earlier prints.
          setPrintCopies(1);
          setPrintTarget(session);
        }
      : undefined;

  /** Ubah frame: the session's own photos go through the booth's frame / arrange / effects screens again. */
  const changeFrameHandler = (session: SessionRecord) =>
    redoablePhotoNames(session).length > 0
      ? () => {
          setNotice('Memuat foto sesi…');
          setError(null);
          redoSessionFrame(session)
            .then(() => setNotice(null))
            .catch((err) => {
              setNotice(null);
              setError(err instanceof Error ? err.message : 'Gagal membuka sesi.');
            });
        }
      : undefined;

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  /**
   * Manual print: queues the session and starts it straight away, whatever the
   * booth's print mode. The queue reuses a job already waiting or printing for
   * this session, so a double confirm never prints it twice; a finished,
   * failed or canceled session is queued again (a reprint). The booth window
   * lays the sheet out when the job runs, with the latest Frame top.
   */
  const handlePrint = async () => {
    const session = printTarget;
    const api = window.electronAPI?.printer;
    if (!session || !api) return;
    const printer = savedPrinterSettings();
    if (!printer.queueName) {
      setError('No printer queue is set. Choose one in Booth Setup → Printer first.');
      return;
    }
    setPrintBusy(true);
    setError(null);
    try {
      const startedAt = Date.now();
      const job = await api.enqueue({
        token: session.token,
        fileName: 'framed.png',
        queueName: printer.queueName,
        copies: printCopies,
        paperSize: printer.paperSize,
        mediaType: printer.mediaType,
        quality: printer.quality,
        colorMode: printer.colorMode,
      });
      const label = session.token.slice(0, 8);
      if (job.state === 'pending') {
        // A job already waiting for this session keeps its old count: apply the chosen one.
        const waitingBefore = job.createdAt < startedAt - 1000;
        if (job.copies !== printCopies) await api.setCopies(job.id, printCopies);
        // Add these prints to the session's print total (a job that was already
        // waiting only changes by the difference).
        const added = waitingBefore ? printCopies - (job.copies ?? 1) : printCopies;
        if (added !== 0) {
          const meta = await patchSessionMeta(session.token, (current) => {
            const known = Number(current.print_copies);
            const base = Number.isInteger(known) && known >= 1 ? known : sessionPrintedCopies({ meta: current });
            return { ...current, print_copies: Math.max(1, base + added) };
          }).catch(() => null);
          if (meta) setSessions((all) => all.map((entry) => (entry.token === session.token ? { ...entry, meta } : entry)));
        }
        await api.startBatch([job.id]);
        setNotice(`Session ${label} sent to the printer.`);
      } else {
        setNotice(`Session ${label} is already printing.`);
      }
      setPrintTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Printing failed');
    } finally {
      setPrintBusy(false);
    }
  };

  /**
   * Downloads the framed sheet of every selected session: one file for a single
   * session, a ZIP for several. Sessions without a framed sheet yet (e.g. a
   * timed session nobody arranged) are skipped and reported.
   */
  const handleDownloadFramed = async () => {
    const targets = sessions.filter((session) => selected.has(session.token));
    if (targets.length === 0) return;
    setError(null);
    setDownloadProgress(`0 / ${targets.length}`);
    try {
      const files: { name: string; blob: Blob }[] = [];
      let done = 0;
      // A few at a time: fast on the booth's local cache, gentle on the gallery.
      const queue = targets.slice();
      const worker = async () => {
        for (let session = queue.shift(); session; session = queue.shift()) {
          const blob = await loadFramedBlob(session);
          if (blob) files.push({ name: framedFileName(session, blob), blob });
          done += 1;
          setDownloadProgress(`${done} / ${targets.length}`);
        }
      };
      await Promise.all(Array.from({ length: Math.min(4, targets.length) }, worker));

      const skipped = targets.length - files.length;
      if (files.length === 0) {
        setError(`None of the ${targets.length} selected session${targets.length === 1 ? ' has' : 's have'} a framed photo yet.`);
        return;
      }
      if (files.length === 1) {
        downloadBlob(files[0].blob, files[0].name);
      } else {
        const { zipSync } = await import('fflate');
        const entries: Record<string, Uint8Array> = {};
        for (const file of files) entries[file.name] = new Uint8Array(await file.blob.arrayBuffer());
        // JPEG/PNG are already compressed: store them as-is.
        const zipped = zipSync(entries, { level: 0 });
        const day = new Date().toISOString().slice(0, 10);
        downloadBlob(new Blob([zipped], { type: 'application/zip' }), `framed-${files.length}-sessions-${day}.zip`);
      }
      setNotice(
        `Downloaded ${files.length} framed photo${files.length === 1 ? '' : 's'}` +
          (skipped > 0 ? `; ${skipped} session${skipped === 1 ? ' has' : 's have'} no framed photo yet.` : '.'),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed');
    } finally {
      setDownloadProgress(null);
    }
  };

  const handleDelete = async () => {
    setDeleteBusy(true);
    const tokens = Array.from(selected);
    try {
      // Purge the objects first; if any gallery delete fails, bail before
      // removing rows so nothing is orphaned (DB row without storage).
      const galleryUrl = GALLERY_URL;
      if (galleryUrl) {
        const results = await Promise.all(
          tokens.map((token) =>
            deleteGallerySession(galleryUrl, token).then(
              () => null,
              (error) => error,
            ),
          ),
        );
        const failures = results.filter((result): result is Error => result instanceof Error);
        if (failures.length > 0) {
          throw new Error(`Gallery storage delete failed for ${failures.length} session(s): ${failures[0].message}`);
        }
      }
      await deleteSessions(tokens);
      dropPendingUploads(tokens);
      await deleteUploadedBlobs(tokens);
      setNotice(`Deleted ${tokens.length} session${tokens.length === 1 ? '' : 's'}.`);
      clearSelection();
      setDeleteOpen(false);
      await refresh(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setDeleteBusy(false);
    }
  };

  const resultsSession = useMemo(() => sessions.find((s) => s.token === resultsToken) ?? null, [sessions, resultsToken]);
  const resultsLink = resultsSession ? sessionLink(resultsSession) : { url: '', pending: false };

  // Showing a guest their organize link again: the print listener stops
  // watching sessions after a while, so start watching this one afresh.
  const resultsPending = resultsLink.pending;
  useEffect(() => {
    if (resultsToken && resultsPending) trackPrintToken(resultsToken);
  }, [resultsToken, resultsPending]);

  useEffect(() => {
    if (!resultsToken) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (resultsQrFull) {
          setResultsQrFull(false);
        } else {
          setResultsToken(null);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [resultsToken, resultsQrFull]);

  useEffect(() => {
    const url = resultsSession ? sessionLink(resultsSession).url : '';
    if (!url) {
      setResultsQr(null);
      return;
    }
    let cancelled = false;
    generateQrDataUrl(url, 220)
      .then((qr) => {
        if (!cancelled) setResultsQr(qr);
      })
      .catch(() => {
        if (!cancelled) setResultsQr(null);
      });
    return () => {
      cancelled = true;
    };
  }, [resultsSession]);

  // Larger QR for the enlarged view / download.
  const [fullQr, setFullQr] = useState<string | null>(null);
  useEffect(() => {
    const url = resultsSession && resultsQrFull ? sessionLink(resultsSession).url : '';
    if (!resultsQrFull || !url) {
      setFullQr(null);
      return;
    }
    let cancelled = false;
    generateQrDataUrl(url, 512)
      .then((qr) => {
        if (!cancelled) setFullQr(qr);
      })
      .catch(() => {
        if (!cancelled) setFullQr(null);
      });
    return () => {
      cancelled = true;
    };
  }, [resultsQrFull, resultsSession]);

  // When the results modal opens, reconcile the row against the gallery
  // immediately so framed/live/gif outputs the booth recorded late are visible
  // without waiting for the next background sync (30s).
  useEffect(() => {
    if (!resultsSession || !GALLERY_URL) return;
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(`${GALLERY_URL}/api/sessions/${encodeURIComponent(resultsSession.token)}`);
        if (!response.ok) return;
        const body = (await response.json()) as { files?: Array<{ name?: unknown; size?: unknown; url?: unknown }> };
        if (cancelled) return;
        const merged = mergeGalleryFiles(resultsSession, body.files ?? []);
        if (merged.length === resultsSession.files.length) return;
        updateSessionRecord(resultsSession.token, { files: merged });
        setSessions((prev) => prev.map((row) => (row.token === resultsSession.token ? { ...row, files: merged } : row)));
      } catch {
        // Gallery unreachable — the background sync will retry later.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [resultsSession]);

  // Download a data URL (QR image) as a file.
  const downloadDataUrl = (dataUrl: string, filename: string) => {
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const photoFiles = useMemo(
    () =>
      resultsSession?.files.filter((file) => file.name.startsWith('photo-')).sort((a, b) => a.name.localeCompare(b.name)) ??
      [],
    [resultsSession],
  );
  const framedFile = resultsSession?.files.find((file) => file.name === 'framed.png');
  const liveFile = resultsSession?.files.find((file) => file.name === 'result-live.gif');
  const gifFile = resultsSession?.files.find((file) => file.name === 'result.gif');

  const resultUrl = (file: SessionFileState | undefined): string | null =>
    file ? sessionFileUrl(resultsSession!.token, file.name) : null;

  const ResultLink: React.FC<ResultLinkProps> = ({ src, preview, label, icon, fit = 'cover' }) =>
    src ? (
      <a
        href={src}
        target="_blank"
        rel="noreferrer"
        className="group relative block overflow-hidden rounded-xl border border-pbx-ui-line bg-pbx-ui-raised"
      >
        <img
          src={preview ?? src}
          alt={label}
          loading="lazy"
          decoding="async"
          className={`w-full ${fit === 'contain' ? 'aspect-square bg-black/30 p-2 object-contain' : 'aspect-square object-cover'} transition group-hover:scale-105`}
        />
        <span className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-black/70 px-2 py-1.5 text-xs text-white/90">
          {icon}
          {label}
        </span>
      </a>
    ) : null;

  return (
    <div >
      <header className="flex flex-wrap items-center justify-between gap-3 p-3 ">
        <div>
          <h1 className="text-2xl font-bold text-pbx-ui-ink">Sessions</h1>
          <p className="mt-0.5 text-sm text-pbx-ui-ink-muted">
            {filteredSessions.length} of {sessions.length} record{sessions.length === 1 ? '' : 's'}
            {' · '}
            {activeEvents.length > 1 ? (
              <>
                {activeEvents.length} active events:{' '}
                <span className="font-semibold text-pbx-ui-hi">{activeEvents.map((event) => event.name).join(', ')}</span>
              </>
            ) : activeEvent ? (
              <>
                filing new sessions under <span className="font-semibold text-pbx-ui-hi">{activeEvent.name}</span>
              </>
            ) : (
              'no active event, new sessions are unassigned'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => setManualOpen(true)}
            className="inline-flex items-center gap-2 rounded-full bg-pbx-ui-hi px-4 py-2 text-sm font-bold text-pbx-ui-hi-fg transition hover:bg-pbx-ui-hi-strong"
          >
            <IconPlus className="h-4 w-4" />
            Sesi manual
          </button>
          <button
            onClick={() => setEventsOpen(true)}
            className="inline-flex items-center gap-2 rounded-full border border-pbx-ui-line bg-pbx-ui-fill px-4 py-2 text-sm font-medium text-pbx-ui-ink transition hover:bg-pbx-ui-fill"
          >
            Events
          </button>
          <button
            onClick={() => setBackupOpen(true)}
            className="inline-flex items-center gap-2 rounded-full border border-pbx-ui-line bg-pbx-ui-fill px-4 py-2 text-sm font-medium text-pbx-ui-ink transition hover:bg-pbx-ui-fill"
            title="Save every session of an event to this computer"
          >
            <IconDownload className="h-4 w-4" />
            Backup event
          </button>
          <RefreshIcon onClick={() => { setRefreshing(true); refresh(true); }} spinning={refreshing} />
        </div>
      </header>
      <PlannedSessions />

      {/* Sticky: the actions can be used from anywhere in the list. */}
      {(error || notice) && (
        <div className="sticky top-0 z-30 mb-3 space-y-2">
          {error && (
            <div className="rounded-lg bg-pbx-ui-panel shadow-sm" role="alert">
              <div className="rounded-lg border border-pbx-ui-danger/40 bg-pbx-ui-danger/10 px-4 py-3 text-sm text-pbx-ui-danger">
                {error}
              </div>
            </div>
          )}
          {notice && (
            <div className="rounded-lg bg-pbx-ui-panel shadow-sm" role="status">
              <div className="rounded-lg border border-pbx-ui-ok/40 bg-pbx-ui-ok/10 px-4 py-3 text-sm text-pbx-ui-ok">
                {notice}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="mb-3 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Filter by event">
        {(
          [
            { id: 'all', label: 'All events', count: sessions.length },
            ...events.map((event) => ({
              id: event.id,
              label: event.name,
              count: eventCounts.get(event.id) ?? 0,
              active: event.is_active,
            })),
            {
              id: 'none',
              label: 'Unassigned',
              count: sessions.filter((session) => !session.event_id).length,
            },
          ] as Array<{ id: EventFilter; label: string; count: number; active?: boolean }>
        ).map((chip) => (
          <button
            key={chip.id}
            role="tab"
            aria-selected={eventFilter === chip.id}
            onClick={() => {
              setEventFilter(chip.id);
              clearSelection();
            }}
            className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm transition ${
              eventFilter === chip.id
                ? 'border-pbx-ui-hi/60 bg-pbx-ui-hi/15 font-semibold text-pbx-ui-hi'
                : 'border-white/10 bg-white/5 text-white/70 hover:bg-white/10 hover:text-white'
            }`}
          >
            {chip.active && <span className="h-2 w-2 rounded-full bg-pbx-ui-hi" aria-label="Active event" />}
            <span className="max-w-[14rem] truncate">{chip.label}</span>
            <span className="text-xs opacity-60">{chip.count}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-pbx-ui-line bg-pbx-ui-raised p-3 mb-3">
        <div className="flex min-w-[220px] flex-1 items-center gap-2">
          <IconSearch className="h-4 w-4 shrink-0 text-pbx-ui-ink-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by session id or event…"
            className="w-full bg-transparent text-sm text-pbx-ui-ink placeholder:text-pbx-ui-ink-muted focus:outline-none"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="shrink-0 rounded-full px-2 py-0.5 text-xs text-pbx-ui-ink-muted transition hover:bg-pbx-ui-fill hover:text-pbx-ui-ink"
              aria-label="Clear search"
            >
              &#10005;
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-pbx-ui-ink-muted">
            Date
            <select
              value={datePreset}
              onChange={(e) => setDatePreset(e.target.value as DatePreset)}
              className="rounded-lg border border-pbx-ui-line bg-pbx-ui-panel px-2.5 py-1.5 text-sm text-pbx-ui-ink focus:outline-none"
            >
              <option value="all">All time</option>
              <option value="today">Today</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="custom">Custom…</option>
            </select>
          </label>

          {datePreset === 'custom' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="rounded-lg border border-pbx-ui-line bg-pbx-ui-panel px-2 py-1.5 text-sm text-pbx-ui-ink focus:outline-none [color-scheme:light]"
                aria-label="From date"
              />
              <span className="text-xs text-pbx-ui-ink-muted">to</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="rounded-lg border border-pbx-ui-line bg-pbx-ui-panel px-2 py-1.5 text-sm text-pbx-ui-ink focus:outline-none [color-scheme:light]"
                aria-label="To date"
              />
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-pbx-ui-ink-muted">
            Upload
            <select
              value={uploadFilter}
              onChange={(e) => setUploadFilter(e.target.value as StatusFilter)}
              className="rounded-lg border border-pbx-ui-line bg-pbx-ui-panel px-2.5 py-1.5 text-sm text-pbx-ui-ink focus:outline-none"
            >
              <option value="all">All</option>
              <option value="uploading">Uploading</option>
              <option value="success">Success</option>
              <option value="error">Error</option>
            </select>
          </label>

          <label className="flex items-center gap-2 text-xs text-pbx-ui-ink-muted">
            Print
            <select
              value={printFilter}
              onChange={(e) => setPrintFilter(e.target.value as StatusFilter)}
              className="rounded-lg border border-pbx-ui-line bg-pbx-ui-panel px-2.5 py-1.5 text-sm text-pbx-ui-ink focus:outline-none"
            >
              <option value="all">All</option>
              <option value="printing">Printing</option>
              <option value="ready_to_print">Ready to print</option>
              <option value="success">Success</option>
              <option value="error">Error</option>
            </select>
          </label>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <SkeletonCard key={index} />
          ))}
        </div>
      ) : sessions.length === 0 ? (
        <div className="rounded-2xl border border-pbx-ui-line bg-pbx-ui-raised px-8 py-16 text-center">
          <p className="text-lg font-semibold text-pbx-ui-ink">No sessions yet</p>
          <p className="mt-1 text-sm text-pbx-ui-ink-muted">Finished booth rounds will appear here once a session is saved.</p>
        </div>
      ) : filteredSessions.length === 0 ? (
        <div className="rounded-2xl border border-pbx-ui-line bg-pbx-ui-raised px-8 py-12 text-center">
          <p className="text-sm text-pbx-ui-ink-muted">No sessions match the current filters.</p>
        </div>
      ) : (
        <>
          <div className="mb-3 flex items-center gap-2 px-1 text-xs text-pbx-ui-ink-muted">
            <input
              type="checkbox"
              checked={allVisibleSelected}
              onChange={toggleAll}
              className="h-4 w-4 accent-pbx-ui-hi"
              id="sessions-select-all"
            />
            <label htmlFor="sessions-select-all">Select all {filteredSessions.length} session{filteredSessions.length === 1 ? '' : 's'}</label>
            <span className="hidden text-pbx-ui-ink-muted md:inline">· Shift + click for a range, Ctrl + click to pick one by one</span>
            <div className="ml-auto">
              <ViewToggle view={view} onChange={changeView} />
            </div>
          </div>
          {view === 'gallery' ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {shownSessions.map((session) => (
                <SessionCard
                  key={session.token}
                  session={session}
                  event={session.event_id ? eventsById.get(session.event_id) ?? null : null}
                  selected={selected.has(session.token)}
                  uploadBusy={busy === `upload:${session.token}`}
                  onSelect={(mode) => selectSession(session.token, mode)}
                  onOpen={() => setResultsToken(session.token)}
                  onReupload={() => handleReupload(session)}
                  onPrint={printHandler(session)}
                  onChangeFrame={changeFrameHandler(session)}
                />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-pbx-ui-line bg-pbx-ui-raised">
              <table className="w-full min-w-[720px] text-left">
                <thead className="border-b border-pbx-ui-line text-xs uppercase tracking-wider text-pbx-ui-ink-muted">
                  <tr>
                    <th className="w-10 px-3 py-2.5" />
                    <th className="w-16 py-2.5">Result</th>
                    <th className="px-3 py-2.5">Event / session</th>
                    <th className="px-3 py-2.5">Created</th>
                    <th className="px-3 py-2.5">Photos</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {shownSessions.map((session) => (
                    <SessionRow
                      key={session.token}
                      session={session}
                      event={session.event_id ? eventsById.get(session.event_id) ?? null : null}
                      selected={selected.has(session.token)}
                      uploadBusy={busy === `upload:${session.token}`}
                      onSelect={(mode) => selectSession(session.token, mode)}
                      onOpen={() => setResultsToken(session.token)}
                      onReupload={() => handleReupload(session)}
                      onPrint={printHandler(session)}
                      onChangeFrame={changeFrameHandler(session)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {hasMore && (
            <ListEnd key={shownCount} onNear={() => setShownCount(shownCount + SESSIONS_BATCH)}>
              Showing {shownSessions.length} of {filteredSessions.length}, scroll for more…
            </ListEnd>
          )}
        </>
      )}

      {/* Actions for the selection, floating over the list (above the phone's bottom menu). */}
      {selected.size > 0 && (
        <div className="pointer-events-none sticky -bottom-8 z-20 mt-4 flex justify-center md:bottom-0">
          <div
            role="toolbar"
            aria-label="Selected sessions"
            className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2 rounded-3xl border border-pbx-ui-line bg-pbx-ui-panel p-2 shadow-[0_12px_40px_rgba(38,50,61,0.16)]"
          >
            <button
              onClick={clearSelection}
              title="Clear selection"
              aria-label="Clear selection"
              className="grid h-9 w-9 place-items-center rounded-full text-pbx-ui-ink-soft transition hover:bg-pbx-ui-fill hover:text-pbx-ui-ink"
            >
              &#10005;
            </button>
            <span className="pr-2 text-sm font-semibold text-pbx-ui-ink" aria-live="polite">
              {selected.size} selected
              {hiddenSelected > 0 && (
                <span className="font-normal text-pbx-ui-warn"> ({hiddenSelected} hidden by filters)</span>
              )}
            </span>
            <select
              value=""
              disabled={moveBusy}
              onChange={(e) => {
                const value = e.target.value;
                if (value) void handleMove(value === 'none' ? null : value);
              }}
              className="max-w-[12rem] rounded-full border border-pbx-ui-line bg-pbx-ui-raised px-3 py-2 text-sm text-pbx-ui-ink focus:outline-none disabled:opacity-50"
              aria-label="Move selected sessions to event"
            >
              <option value="">{moveBusy ? 'Moving…' : 'Move to…'}</option>
              {events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.name}
                </option>
              ))}
              <option value="none">Unassigned</option>
            </select>
            <button
              onClick={() => void handleDownloadFramed()}
              disabled={downloadProgress !== null}
              className="inline-flex items-center gap-2 rounded-full border border-pbx-ui-line bg-pbx-ui-fill px-4 py-2 text-sm font-medium text-pbx-ui-ink transition hover:bg-pbx-ui-fill disabled:opacity-60"
              title="Download the framed photo of each selected session (ZIP for more than one)"
            >
              <IconDownload className="h-4 w-4" />
              {downloadProgress ? `${downloadProgress}…` : 'Download'}
            </button>
            <button
              onClick={() => setDeleteOpen(true)}
              className="inline-flex items-center gap-2 rounded-full border border-pbx-ui-danger/40 bg-pbx-ui-danger/10 px-4 py-2 text-sm font-semibold text-pbx-ui-danger transition hover:bg-pbx-ui-danger/20"
            >
              <IconTrash className="h-4 w-4" />
              Delete
            </button>
          </div>
        </div>
      )}

      <ManualSessionModal
        open={manualOpen}
        events={events}
        defaultEventId={activeEvent?.id ?? null}
        onClose={() => setManualOpen(false)}
        onCreated={() => refresh(true)}
      />

      <EventBackupModal
        open={backupOpen}
        events={events}
        sessions={sessions}
        initial={eventFilter !== 'all' ? eventFilter : activeEvents[0]?.id ?? events[0]?.id ?? 'none'}
        onClose={() => setBackupOpen(false)}
      />

      <EventsManager
        open={eventsOpen}
        events={events}
        counts={eventCounts}
        onClose={() => setEventsOpen(false)}
        onChanged={() => refresh(true)}
      />

      <ConfirmModal
        open={deleteOpen}
        title={`Delete ${selected.size} session${selected.size === 1 ? '' : 's'}?`}
        message="This removes the sessions and their photos from the gallery for good. The guests' gallery links and QR codes stop working."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        danger
        busy={deleteBusy}
        onConfirm={handleDelete}
        onCancel={() => setDeleteOpen(false)}
      />

      <PrintSessionModal
        session={printTarget}
        eventName={printTarget?.event_id ? eventsById.get(printTarget.event_id)?.name : undefined}
        busy={printBusy}
        copies={printCopies}
        onCopiesChange={setPrintCopies}
        onConfirm={() => void handlePrint()}
        onCancel={() => setPrintTarget(null)}
      />

      {resultsSession && (
        <div
          className="fixed inset-0 z-[200] flex flex-col"
          style={{
            background: 'rgb(var(--pbx-ui-bg-rgb)/0.96)',
            animation: 'pb-modal-fade 0.25s ease-out both',
          }}
          onMouseDown={() => setResultsToken(null)}
        >
          <header
            className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-pbx-ui-line bg-pbx-ui-panel/80 px-5 py-4 backdrop-blur"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex min-w-0 items-center gap-4">
              {resultsQr ? (
                <button
                  onClick={() => setResultsQrFull(true)}
                  title="Enlarge QR code"
                  className="shrink-0 rounded-lg bg-white p-0.5 transition-transform hover:scale-105"
                >
                  <img src={resultsQr} alt="Gallery QR" className="h-14 w-14" />
                </button>
              ) : (
                <div className="grid h-14 w-14 shrink-0 place-items-center rounded-lg border border-pbx-ui-line text-pbx-ui-ink-muted">
                  <IconQr className="h-7 w-7" />
                </div>
              )}
              <div className="min-w-0">
                <h3 className="text-lg font-bold text-pbx-ui-ink">Session results</h3>
                <p className="truncate font-mono text-xs text-pbx-ui-ink-soft">{resultsSession.token}</p>
                <p className="text-xs text-pbx-ui-ink-muted">
                  {formatTimestamp(resultsSession.created_at)}
                  {resultsSession.event_id && eventsById.get(resultsSession.event_id) && (
                    <> · {eventsById.get(resultsSession.event_id)!.name}</>
                  )}
                </p>
              </div>
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-3">
              {resultsLink.url && (
                <a
                  href={resultsLink.url}
                  target="_blank"
                  rel="noreferrer"
                  className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-medium transition ${
                    resultsLink.pending
                      ? 'border-pbx-ui-secondary bg-pbx-ui-secondary text-white hover:brightness-110'
                      : 'border-white/10 bg-white/5 text-pbx-ui-hi hover:bg-white/10'
                  }`}
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  {resultsLink.pending ? <IconPencil className="h-3.5 w-3.5" /> : <IconQr className="h-3.5 w-3.5" />}
                  {resultsLink.pending ? 'Organize frame' : 'Open gallery'}
                </a>
              )}
              <button
                onClick={() => setResultsToken(null)}
                className="grid h-9 w-9 place-items-center rounded-full bg-pbx-ui-brand text-pbx-ui-brand-fg shadow-[0_4px_12px_rgba(38,50,61,0.16)] transition-transform hover:scale-110 active:scale-95"
                aria-label="Close"
              >
                &#10005;
              </button>
            </div>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto" onMouseDown={(e) => e.stopPropagation()}>
            <div
              className="mx-auto w-full max-w-6xl space-y-8 p-5 sm:p-8"
              style={{ animation: 'pb-modal-zoom 0.35s cubic-bezier(0.2, 0.9, 0.3, 1.2) both' }}
            >
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
                <div className="space-y-8 lg:col-span-1">
                  <div>
                    <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-pbx-ui-ink-soft">
                      <IconImage className="h-4 w-4 text-pbx-ui-brand" />
                      Framed photo
                    </h4>
                    <ResultLink
                      src={framedFile && framedFile.uploaded ? resultUrl(framedFile) : null}
                      preview={sessionPreviewFileUrl(resultsSession.token, 'framed.png')}
                      label="Framed"
                      icon={<IconImage className="h-3.5 w-3.5" />}
                      fit="contain"
                    />
                  </div>

                  <div>
                    <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-pbx-ui-ink-soft">
                      <IconGif className="h-4 w-4 text-pbx-ui-secondary" />
                      Framed live photo
                    </h4>
                    <ResultLink
                      src={liveFile && liveFile.uploaded ? resultUrl(liveFile) : null}
                      label="Live"
                      icon={<IconGif className="h-3.5 w-3.5" />}
                      fit="contain"
                    />
                  </div>

                  <div>
                    <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-pbx-ui-ink-soft">
                      <IconGif className="h-4 w-4 text-pbx-ui-brand" />
                      Animated GIF
                    </h4>
                    <ResultLink
                      src={gifFile && gifFile.uploaded ? resultUrl(gifFile) : null}
                      label="GIF"
                      icon={<IconGif className="h-3.5 w-3.5" />}
                      fit="contain"
                    />
                  </div>
                </div>

                <div className="lg:col-span-2">
                  <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-pbx-ui-ink-soft">
                    <IconImage className="h-4 w-4 text-pbx-ui-hi" />
                    Photos ({photoFiles.length})
                  </h4>
                  {photoFiles.length === 0 ? (
                    <p className="rounded-xl border border-pbx-ui-line bg-pbx-ui-raised px-4 py-8 text-center text-sm text-pbx-ui-ink-muted">
                      No individual photos recorded.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                      {photoFiles.map((file) => (
                        <ResultLink
                          key={file.name}
                          src={file.uploaded ? resultUrl(file) : null}
                          preview={sessionPreviewFileUrl(resultsSession.token, file.name)}
                          label={file.name.replace('photo-', '').replace('.jpg', '')}
                          icon={<IconImage className="h-3.5 w-3.5" />}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {resultsLink.pending && (
                <p className="rounded-lg border border-pbx-ui-secondary/40 bg-pbx-ui-secondary/10 px-4 py-3 text-sm text-pbx-line">
                  The guest has not finished organizing this frame yet. Use <b>Organize frame</b> to arrange it for them;
                  once it is sent, the session shows the gallery.
                </p>
              )}

              {resultsSession.files.length === 0 && (
                <p className="rounded-lg border border-pbx-ui-warn/30 bg-pbx-ui-warn/10 px-4 py-3 text-sm text-pbx-ui-warn">
                  This session has no uploaded files on record — try Re-upload.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Enlarged QR — view and download */}
      {resultsQrFull && (
        <div
          className="fixed inset-0 z-[210] flex items-center justify-center bg-pbx-ui-panel/95 p-4"
          style={{ animation: 'pb-modal-fade 0.25s ease-out both' }}
          onClick={() => setResultsQrFull(false)}
        >
          <div
            className="flex w-full max-w-sm flex-col items-center gap-4 rounded-[18px] border-[4px] border-pbx-ui-brand bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-center text-[0.9rem] font-black uppercase tracking-[0.14em] text-pbx-ink">
              {resultsLink.pending ? 'Scan untuk atur bingkai' : 'Scan untuk unduh'}
            </h2>
            {fullQr ? (
              <img src={fullQr} alt="Large QR code" className="h-72 w-72 rounded-[12px]" />
            ) : (
              <div className="flex h-72 w-72 items-center justify-center animate-pulse rounded-[12px] bg-gray-200">
                <span className="animate-spin text-xl">⏳</span>
              </div>
            )}
            {resultsLink.url && (
              <p className="max-w-full break-all text-center text-[0.6rem] font-bold text-pbx-ink">
                {resultsLink.url}
              </p>
            )}
            <div className="flex w-full flex-wrap items-center justify-center gap-2">
              <button
                onClick={() => fullQr && downloadDataUrl(fullQr, resultsLink.pending ? 'organize-qr.png' : 'gallery-qr.png')}
                disabled={!fullQr}
                className="rounded-full bg-pbx-ui-brand px-5 py-2 text-[0.7rem] font-black uppercase tracking-[0.14em] text-pbx-ui-brand-fg shadow-[0_3px_0_rgba(0,0,0,0.15)] transition-transform hover:-translate-y-0.5 disabled:opacity-60"
              >
                Download QR
              </button>
              <button
                onClick={() => setResultsQrFull(false)}
                className="rounded-full bg-pbx-ink px-5 py-2 text-[0.7rem] font-black uppercase tracking-[0.14em] text-white shadow-[0_3px_0_rgba(0,0,0,0.15)]"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};