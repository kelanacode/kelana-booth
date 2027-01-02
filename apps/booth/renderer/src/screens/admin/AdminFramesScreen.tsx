import React, { useCallback, useEffect, useState } from 'react';
import { FrameConfig } from '@photo-booth/types';
import { FrameCanvas } from '../../components/FrameCanvas';
import { deleteFrameTemplate, listAdminFrameTemplates, setFrameTemplateEnabled, type AdminFrameConfig } from '../../lib/frames';
import { resolveFrameTemplate } from '../../utils/frameConfig';
import { navigateToAdmin } from '../../lib/navigation';
import { printBlankFrame } from '../../lib/blankFramePrint';
import { ConfirmModal } from '../../components/admin/Modal';
import { SkeletonCard } from '../../components/admin/Skeleton';
import { RefreshIcon } from '../../components/admin/StatusBadge';
import { IconPencil, IconPlus, IconPrinter, IconSearch, IconStar, IconTrash } from '../../components/admin/AdminIcons';
import { EventFramesModal } from '../../components/admin/EventFramesModal';
import { PageHeader } from '../../components/admin/PageHeader';
import { Snackbar, SnackbarVariant } from '../../components/admin/Snackbar';
import { DefaultStarButton } from '../../components/admin/DefaultStarButton';
import { refreshBoothSettings, saveBoothSettings, useGlobalBoothSettings } from '../../lib/boothSettings';

export const AdminFramesScreen: React.FC = () => {
  const boothSettings = useGlobalBoothSettings((state) => state.settings);
  const defaultFrameId = boothSettings?.defaultFrameId ?? null;
  const [savingDefault, setSavingDefault] = useState(false);
  const [templates, setTemplates] = useState<AdminFrameConfig[]>([]);
  const [toggling, setToggling] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<FrameConfig | null>(null);
  const [deleting, setDeleting] = useState<FrameConfig | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [snackbar, setSnackbar] = useState<{ message: string; variant: SnackbarVariant } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [perEvent, setPerEvent] = useState(false);
  const [printingId, setPrintingId] = useState<string | null>(null);

  /** Prints the frame with no photos: only the slots, in their slot colours. */
  const printBlank = async (template: FrameConfig) => {
    setPrintingId(template.id);
    try {
      const result = await printBlankFrame(template);
      setSnackbar(
        result.ok
          ? { message: `"${template.name}" slots sent to the printer`, variant: 'success' }
          : { message: `Print failed: ${result.error}`, variant: 'error' },
      );
    } catch (err) {
      setSnackbar({ message: `Print failed: ${err instanceof Error ? err.message : 'Unknown error'}`, variant: 'error' });
    } finally {
      setPrintingId(null);
    }
  };

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      setTemplates(await listAdminFrameTemplates());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load frames');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    // The admin window does not sync booth settings; read the current default.
    void refreshBoothSettings();
  }, [refresh]);

  /** Stars a frame as the booth default, or un-stars the current one. */
  const toggleDefault = async (template: AdminFrameConfig) => {
    const next = template.id === defaultFrameId ? null : template.id;
    setSavingDefault(true);
    try {
      await saveBoothSettings({ defaultFrameId: next });
      setSnackbar({
        message: next ? `"${template.name}" is the default frame` : 'No default frame',
        variant: 'success',
      });
    } catch (err) {
      setSnackbar({ message: `Could not set default: ${err instanceof Error ? err.message : 'Unknown error'}`, variant: 'error' });
    } finally {
      setSavingDefault(false);
    }
  };
  const defaultTemplate = templates.find((t) => t.id === defaultFrameId);

  const handleDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await deleteFrameTemplate(deleting.id);
      setSnackbar({ message: `Deleted "${deleting.name}"`, variant: 'success' });
      setDeleting(null);
      await refresh(true);
      // Deleting the default clears it in the database (on delete set null).
      if (deleting.id === defaultFrameId) void refreshBoothSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
      setSnackbar({ message: `Delete failed: ${err instanceof Error ? err.message : 'Unknown error'}`, variant: 'error' });
    } finally {
      setDeleteBusy(false);
    }
  };

  const toggleShown = async (template: AdminFrameConfig, enabled: boolean) => {
    setToggling(template.id);
    // Optimistic: the card dims / lights up at once, reverted if the save fails.
    setTemplates((all) => all.map((t) => (t.id === template.id ? { ...t, enabled } : t)));
    try {
      await setFrameTemplateEnabled(template.id, enabled);
      setSnackbar({ message: `"${template.name}" ${enabled ? 'shown to guests' : 'hidden from guests'}`, variant: 'success' });
    } catch (err) {
      setTemplates((all) => all.map((t) => (t.id === template.id ? { ...t, enabled: !enabled } : t)));
      setSnackbar({ message: `Could not update: ${err instanceof Error ? err.message : 'Unknown error'}`, variant: 'error' });
    } finally {
      setToggling(null);
    }
  };

  const shownCount = templates.filter((t) => t.enabled).length;

  const placeholderPhotos = (count: number): Array<string | undefined> =>
  Array.from({ length: count }, () => undefined);

  const goEdit = (id: string | null, isNew: boolean) => {
    navigateToAdmin(
      'frame-fit',
      isNew ? 'new=1&from=templates' : `edit=${id}&from=templates`,
    );
  };

  const filteredTemplates = searchQuery.trim()
    ? templates.filter((template) => template.name.toLowerCase().includes(searchQuery.trim().toLowerCase()))
    : templates;

  return (
    <div >
      <PageHeader
        title="Frames"
        description={
          <>
          <p>
            {filteredTemplates.length} of {templates.length} frames · {shownCount} shown to guests
          </p>
          {defaultTemplate && (
            <p className={`${defaultTemplate.enabled ? '' : 'text-pbx-ui-warn'}`}>
              Default: {defaultTemplate.name} ·{' '}
              {!defaultTemplate.enabled
                ? 'hidden, so booths ignore it'
                : boothSettings?.autoSelectFrame
                  ? 'auto-selected (frame selection is skipped)'
                  : 'pre-selected on frame selection'}
            </p>
          )}
          </>
        }
        actions={
          <>
          <div className="relative w-full sm:w-[220px]">
            <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-pbx-ui-ink-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by frame name…"
              className="h-11 w-full rounded-xl border border-pbx-ui-line-strong bg-pbx-ui-raised pl-9 pr-3 text-sm text-pbx-ui-ink placeholder:text-pbx-ui-ink-muted focus:border-pbx-ui-hi"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-xl px-1.5 text-xs text-pbx-ui-ink-muted transition hover:text-pbx-ui-ink"
                aria-label="Clear search"
              >
                &#10005;
              </button>
            )}
          </div>
            <RefreshIcon onClick={() => { setRefreshing(true); refresh(true); }} spinning={refreshing} />
            <button onClick={() => setPerEvent(true)} className="inline-flex h-11 items-center rounded-xl border border-pbx-ui-line-strong bg-pbx-ui-raised px-4 text-sm font-bold text-pbx-ui-hi transition hover:bg-pbx-ui-fill">
              Per event
            </button>
            <button onClick={() => goEdit(null, true)} className="inline-flex h-11 items-center gap-2 rounded-xl bg-pbx-ui-hi px-4 text-sm font-bold text-pbx-ui-hi-fg transition hover:bg-pbx-ui-hi-strong">
              <IconPlus className="h-4 w-4" />
              New frame
            </button>
          </>
        }
      />

      {error && (
        <div className="rounded-lg border border-pbx-ui-danger/40 bg-pbx-ui-danger/10 px-4 py-3 text-sm text-pbx-ui-danger">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-4 xl:grid-cols-4 2xl:grid-cols-5">
          {Array.from({ length: 8 }).map((_, index) => (
            <SkeletonCard key={index} />
          ))}
        </div>
      ) : templates.length === 0 ? (
        <div className="rounded-2xl border border-pbx-ui-line bg-pbx-ui-raised px-8 py-16 text-center">
          <p className="text-lg font-semibold text-pbx-ui-ink">No frames yet</p>
          <p className="mt-1 text-sm text-pbx-ui-ink-muted">Create your first frame to get started.</p>
          <button
            onClick={() => goEdit(null, true)}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-pbx-ui-hi px-5 py-2 text-sm font-bold text-pbx-ui-hi-fg transition hover:bg-pbx-ui-hi-strong"
          >
            <IconPlus className="h-4 w-4" />
            New frame
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-4 xl:grid-cols-4 2xl:grid-cols-5">
          {filteredTemplates.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-pbx-ui-line bg-pbx-ui-raised px-8 py-12 text-center">
              <p className="text-sm text-pbx-ui-ink-muted">No frames match "{searchQuery}".</p>
            </div>
          ) : (
            filteredTemplates.map((template) => {
            const slotCount = template.photoSlots ?? 3;
            return (
              <div
                key={template.id}
                className="relative flex flex-col overflow-hidden rounded-2xl bg-pbx-ui-raised"
              >
                <div className="relative">
                  <button
                    onClick={() => setViewing(template)}
                    aria-label={`View ${template.name}`}
                    className="absolute inset-0 z-10"
                  />
                  <div className={`relative z-0 flex transition ${template.enabled ? '' : 'opacity-40 grayscale'}`}>
                    <FrameCanvas
                      frame={template}
                      photos={placeholderPhotos(slotCount)}
                      photoSlotCount={slotCount}
                      className="w-full border-0 shadow-none"
                    />
                  </div>
                </div>
                {!template.enabled && (
                  <span className="pointer-events-none absolute left-2 top-2 z-20 rounded-lg bg-pbx-ui-ink px-2.5 py-1 text-xs font-semibold text-pbx-ui-hi-fg">
                    Hidden
                  </span>
                )}
                {template.id === defaultFrameId && (
                  <span className="pointer-events-none absolute right-2 top-2 z-20 inline-flex items-center gap-1 rounded-lg bg-pbx-ui-accent px-2.5 py-1 text-xs font-bold text-pbx-ui-ink">
                    <IconStar className="h-3 w-3 fill-current" />
                    Default
                  </span>
                )}
                <div className="mt-auto space-y-1 px-4 pb-1 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className={`truncate text-sm font-semibold ${template.enabled ? 'text-pbx-ui-ink' : 'text-pbx-ui-ink-muted'}`}>{template.name}</p>
                    <span className="shrink-0 text-xs text-pbx-ui-ink-muted">{slotCount} slots</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-pbx-ui-ink-soft">
                      <input
                        type="checkbox"
                        checked={template.enabled}
                        disabled={toggling === template.id}
                        onChange={(event) => void toggleShown(template, event.target.checked)}
                        className="h-4 w-4 accent-pbx-ui-hi"
                        aria-label={`Show ${template.name} to guests`}
                      />
                      {template.enabled ? 'Shown' : 'Hidden'}
                    </label>
                    <DefaultStarButton
                      isDefault={template.id === defaultFrameId}
                      disabled={savingDefault || !boothSettings || (!template.enabled && template.id !== defaultFrameId)}
                      name={template.name}
                      onClick={() => void toggleDefault(template)}
                    />
                  </div>
                  <div className="-mx-2 flex items-center">
                    <button onClick={() => goEdit(template.id, false)} className="inline-flex h-11 items-center gap-2 rounded-xl px-2.5 text-sm font-bold text-pbx-ui-hi transition hover:bg-pbx-ui-fill">
                      <IconPencil className="h-4 w-4" />
                      Edit
                    </button>
                    <button
                      onClick={() => void printBlank(template)}
                      disabled={printingId !== null}
                      title="Print slots only (no photos)"
                      aria-label={`Print ${template.name} without photos`}
                      className="ml-auto grid h-11 w-11 place-items-center rounded-xl text-pbx-ui-hi transition hover:bg-pbx-ui-fill disabled:opacity-60"
                    >
                      <IconPrinter className="h-5 w-5" />
                    </button>
                    <button
                      onClick={() => setDeleting(template)}
                      title="Delete"
                      aria-label={`Delete ${template.name}`}
                      className="grid h-11 w-11 place-items-center rounded-xl text-pbx-ui-danger transition hover:bg-pbx-ui-danger/10 disabled:opacity-60"
                    >
                      <IconTrash className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              </div>
            );
            })
          )}
        </div>
      )}

      {viewing &&
        (() => {
          const resolved = resolveFrameTemplate(viewing, viewing.photoSlots ?? 3);
          const ratio = resolved.width / resolved.height;
          return (
            <div
              className="fixed inset-0 z-[200] flex items-center justify-center overflow-hidden"
              style={{
                background: 'rgb(var(--pbx-ui-bg-rgb)/.96)',
                animation: 'pb-modal-fade 0.25s ease-out both',
              }}
              onClick={() => setViewing(null)}
            >
              <div
                className="relative flex max-h-[82vh] max-w-[92vw] items-center justify-center"
                style={{ animation: 'pb-modal-zoom 0.35s cubic-bezier(0.2, 0.9, 0.3, 1.2) both' }}
                onClick={(e) => e.stopPropagation()}
              >
                <FrameCanvas
                  frame={viewing}
                  photos={placeholderPhotos(viewing.photoSlots ?? 3)}
                  photoSlotCount={viewing.photoSlots ?? 3}
                  className="rounded-[14px] border-[3px] border-pbx-ui-accent shadow-[0_12px_40px_rgba(38,50,61,0.16)]"
                  style={{
                    width: `min(${ratio * 80}vh, 92vw)`,
                    aspectRatio: `${resolved.width} / ${resolved.height}`,
                  }}
                />
              </div>

              <button
                onClick={() => setViewing(null)}
                className="absolute right-6 top-6 flex h-8 w-8 items-center justify-center rounded-full bg-pbx-ui-brand text-pbx-ui-brand-fg shadow-[0_4px_12px_rgba(38,50,61,0.16)] transition-transform hover:scale-110 active:scale-95 sm:h-9 sm:w-9"
                aria-label="Close"
              >
                &#10005;
              </button>

              <div className="absolute inset-x-0 bottom-0 flex items-center gap-4 px-6 pb-8 pt-16">
                <div className="mr-auto min-w-0">
                  <p className="truncate text-[0.82rem] font-black uppercase tracking-[0.08em] text-pbx-ui-ink sm:text-[0.9rem]">
                    {viewing.name}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-pbx-ui-ink-muted">
                    {viewing.photoSlots ?? 3} slots &middot; {viewing.id}
                  </p>
                  {viewing.previewUrl && (
                    <a
                      href={viewing.previewUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-medium text-pbx-ui-accent hover:text-pbx-ui-accent"
                      onClick={(e) => e.stopPropagation()}
                    >
                      Open preview image
                    </a>
                  )}
                </div>
                <button
                  onClick={() => void printBlank(viewing)}
                  disabled={printingId !== null}
                  className="inline-flex shrink-0 items-center gap-2 rounded-full bg-pbx-ui-fill-strong px-6 py-3 text-[0.78rem] font-black uppercase tracking-[0.1em] text-pbx-ui-ink backdrop-blur transition hover:bg-pbx-ui-fill-strong disabled:opacity-50 sm:text-[0.85rem]"
                >
                  <IconPrinter className="h-4 w-4" />
                  {printingId === viewing.id ? 'Sending…' : 'Print slots'}
                </button>
                <button
                  onClick={() => goEdit(viewing.id, false)}
                  className="inline-flex shrink-0 items-center gap-2 rounded-full bg-pbx-ui-hi px-6 py-3 text-[0.78rem] font-black uppercase tracking-[0.1em] text-pbx-ui-hi-fg shadow-[0_4px_0_rgba(0,0,0,0.25)] transition-all hover:-translate-y-0.5 active:translate-y-0 sm:text-[0.85rem]"
                >
                  <IconPencil className="h-4 w-4" />
                  Edit frame
                </button>
              </div>
            </div>
          );
        })()}

      <EventFramesModal open={perEvent} onClose={() => setPerEvent(false)} onSaved={(message) => setSnackbar({ message, variant: 'success' })} />

      <ConfirmModal
        open={deleting !== null}
        title="Delete frame?"
        message={`"${deleting?.name ?? ''}" will be removed permanently. Frames on the booth that rely on it will fall back to defaults. To only hide it from guests, untick Shown instead.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        danger
        busy={deleteBusy}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />

      {snackbar && (
        <Snackbar
          message={snackbar.message}
          variant={snackbar.variant}
          onDone={() => setSnackbar(null)}
        />
      )}
    </div>
  );
};