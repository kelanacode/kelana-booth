import React from 'react';
import { SessionPrintStatus, SessionUploadStatus } from '../../lib/sessions';
import { IconCheck, IconPrinter, IconRefresh, IconUpload } from './AdminIcons';

const LIME = 'text-pbx-ui-ok';
const ROSE = 'rounded-md bg-pbx-ui-danger px-2 py-1 text-white';
const AMBER = 'text-pbx-ui-warn';
const VIOLET = 'text-pbx-ui-hi';

/** Guest's answer to "may Kelana post these photos on social media" (nothing when not asked). */
export const SocialConsentBadge: React.FC<{ consent: boolean | null }> = ({ consent }) =>
  consent === null ? null : (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold ${consent ? 'text-pbx-ui-ok' : 'text-pbx-ui-danger'}`}
      title={consent ? 'Guest allowed posting on Kelana social media' : 'Guest did not allow posting on social media'}
    >
      Medsos: {consent ? 'Ya' : 'Tidak'}
    </span>
  );

/** Flow 2: the guest has not finished arranging the frame yet. */
export const OrganizePendingBadge: React.FC = () => (
  <span className={`inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold ${VIOLET}`}>
    <span className="relative flex h-2 w-2">
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-pbx-ui-hi opacity-60" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-pbx-ui-hi" />
    </span>
    Awaiting organize
  </span>
);

export const UploadBadge: React.FC<{ status: SessionUploadStatus }> = ({ status }) => {
  if (status === 'success') {
    return (
      <span className={`inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold ${LIME}`}>
        <IconCheck className="h-3.5 w-3.5" />
        Synced
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span className={`inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold ${ROSE}`}>
        <IconUpload className="h-3.5 w-3.5" />
        Upload failed
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold ${AMBER}`}>
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-pbx-ui-warn opacity-60" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-pbx-ui-warn" />
      </span>
      Uploading
    </span>
  );
};

export const PrintBadge: React.FC<{ status: SessionPrintStatus }> = ({ status }) => {
  if (status === 'success') {
    return (
      <span className={`inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold ${LIME}`}>
        <IconCheck className="h-3.5 w-3.5" />
        Printed
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span className={`inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold ${ROSE}`}>
        <IconPrinter className="h-3.5 w-3.5" />
        Print failed
      </span>
    );
  }
  if (status === 'ready_to_print') {
    return (
      <span className={`inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold ${VIOLET}`}>
        <IconPrinter className="h-3.5 w-3.5" />
        Ready to print
      </span>
    );
  }
  if (status === 'queued') {
    return (
      <span className={`inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold ${VIOLET}`}>
        <IconPrinter className="h-3.5 w-3.5" />
        Queued
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold ${AMBER}`}>
      <IconPrinter className="h-3.5 w-3.5 animate-pulse" />
      Printing
    </span>
  );
};

export const RefreshIcon: React.FC<{ onClick: () => void; spinning?: boolean }> = ({ onClick, spinning }) => (
  <button
    onClick={onClick}
    aria-label="Refresh"
    className="inline-flex h-11 items-center gap-2 rounded-xl border border-pbx-ui-line-strong bg-pbx-ui-raised px-4 text-sm font-semibold text-pbx-ui-hi transition hover:bg-pbx-ui-fill"
  >
    <span className={spinning ? 'animate-spin' : ''}>
      <IconRefresh className="h-4 w-4" />
    </span>
    <span className="hidden sm:inline">Refresh</span>
  </button>
);

export const shortToken = (token: string): string =>
  token.length > 9 ? `${token.slice(0, 4)}…${token.slice(-4)}` : token;

export const formatTimestamp = (iso: string): string => {
  try {
    return new Date(iso).toLocaleString(undefined, {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
};