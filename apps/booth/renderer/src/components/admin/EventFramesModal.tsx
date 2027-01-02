import React, { useEffect, useState } from 'react';
import { GALLERY_URL } from '../../config';
import { listEvents, soleActiveEvent, type BoothEvent } from '../../lib/events';
import { listAdminFrameTemplates, listEventFrames, saveEventFrames, type AdminFrameConfig } from '../../lib/frames';
import { Modal } from './Modal';

const BUCKET = '/storage/v1/object/public/frame-templates/';
/** The gallery serves small copies; the originals are several MB each. */
const smallPreview = (url: string) => (GALLERY_URL && url.includes(BUCKET) ? `${GALLERY_URL}/frame/${url.split(BUCKET)[1]}` : url);

interface EventFramesModalProps {
  open: boolean;
  /** Event to start on; the running one when left out. */
  eventId?: string;
  onClose: () => void;
  onSaved?: (message: string) => void;
}

/** Which frames guests see at one event. */
export const EventFramesModal: React.FC<EventFramesModalProps> = ({ open, eventId, onClose, onSaved }) => {
  const [events, setEvents] = useState<BoothEvent[]>([]);
  const [frames, setFrames] = useState<AdminFrameConfig[]>([]);
  const [saved, setSaved] = useState<Map<string, string[]>>(new Map());
  const [event, setEvent] = useState('');
  const [own, setOwn] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const show = (id: string, map: Map<string, string[]>) => {
    setEvent(id);
    setPicked(map.get(id) ?? []);
    setOwn(map.has(id));
    setError('');
  };
  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    setError('');
    Promise.all([listEvents(), listAdminFrameTemplates(), listEventFrames()])
      .then(([allEvents, allFrames, map]) => {
        if (!alive) return;
        setEvents(allEvents);
        setFrames(allFrames);
        setSaved(map);
        show(eventId ?? (soleActiveEvent(allEvents) ?? allEvents[0])?.id ?? '', map);
      })
      .catch((err) => alive && setError(err instanceof Error ? err.message : 'Could not load the frames'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [open, eventId]);

  const toggle = (id: string) => {
    setError('');
    setPicked((all) => (all.includes(id) ? all.filter((x) => x !== id) : [...all, id]));
  };
  const save = async () => {
    if (own && !picked.length) return setError('Pick at least one frame, or choose “All shown frames”.');
    setBusy(true);
    try {
      await saveEventFrames(event, own ? picked : []);
      onSaved?.(own ? `${picked.length} frame${picked.length === 1 ? '' : 's'} for "${events.find((e) => e.id === event)?.name}"` : 'This event uses all shown frames');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  };
  const mode = (value: boolean, label: string, note: string) => (
    <button
      type="button"
      aria-pressed={own === value}
      onClick={() => { setOwn(value); setError(''); }}
      className={`rounded-xl border-2 px-4 py-3 text-left transition ${own === value ? 'border-pbx-ui-hi bg-pbx-ui-hi/10' : 'border-pbx-ui-line bg-pbx-ui-raised hover:bg-pbx-ui-fill'}`}
    >
      <span className="block text-sm font-bold text-pbx-ui-ink">{label}</span>
      <span className="block text-xs text-pbx-ui-ink-muted">{note}</span>
    </button>
  );
  // What was picked before comes first, so a long list needs no searching.
  const before = saved.get(event) ?? [];
  const sorted = [...frames].sort((a, b) => Number(before.includes(b.id)) - Number(before.includes(a.id)));

  return (
    <Modal open={open} title="Frames per event" onClose={onClose} width="720px">
      {loading ? (
        <p className="py-10 text-center text-sm text-pbx-ui-ink-muted">Loading…</p>
      ) : (
        <div className="space-y-4">
          <select
            aria-label="Event"
            value={event}
            onChange={(e) => show(e.target.value, saved)}
            className="h-11 w-full rounded-xl border border-pbx-ui-line-strong bg-pbx-ui-raised px-3 text-sm font-semibold text-pbx-ui-ink"
          >
            {events.map((e) => <option key={e.id} value={e.id}>{e.name}{e.is_active ? ' (active)' : ''}</option>)}
          </select>
          <div className="grid gap-2 sm:grid-cols-2">
            {mode(false, 'All shown frames', `${frames.filter((f) => f.enabled).length} frames marked Shown`)}
            {mode(true, 'Only picked frames', picked.length ? `${picked.length} picked` : 'Hidden frames can be picked too')}
          </div>
          {own && (
            <div className="grid max-h-[46vh] grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5">
              {sorted.map((frame) => {
                const on = picked.includes(frame.id);
                return (
                  <button
                    type="button"
                    key={frame.id}
                    aria-pressed={on}
                    onClick={() => toggle(frame.id)}
                    className={`relative rounded-xl border-2 p-1.5 text-left transition ${on ? 'border-pbx-ui-hi bg-pbx-ui-hi/10' : 'border-transparent bg-pbx-ui-fill hover:bg-pbx-ui-fill-strong'}`}
                  >
                    <img
                      src={smallPreview(frame.previewUrl)}
                      onError={(e) => { if (e.currentTarget.src !== frame.previewUrl) e.currentTarget.src = frame.previewUrl; }}
                      alt=""
                      loading="lazy"
                      className="aspect-[2/3] w-full rounded-lg bg-pbx-ui-fill-strong object-contain"
                    />
                    <span className="mt-1 block truncate text-xs font-semibold text-pbx-ui-ink">{frame.name}</span>
                    {on && <span className="absolute right-2.5 top-2.5 grid h-6 w-6 place-items-center rounded-full bg-pbx-ui-hi text-xs font-bold text-pbx-ui-hi-fg">✓</span>}
                  </button>
                );
              })}
            </div>
          )}
          {error && <p role="alert" className="rounded-lg border border-pbx-ui-danger/40 bg-pbx-ui-danger/10 px-3 py-2 text-sm text-pbx-ui-danger">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="h-11 rounded-xl bg-pbx-ui-fill px-4 text-sm font-semibold text-pbx-ui-ink transition hover:bg-pbx-ui-fill-strong">Cancel</button>
            <button type="button" onClick={() => void save()} disabled={busy || !event} className="h-11 rounded-xl bg-pbx-ui-hi px-5 text-sm font-bold text-pbx-ui-hi-fg transition hover:bg-pbx-ui-hi-strong disabled:opacity-60">{busy ? 'Saving…' : 'Save'}</button>
          </div>
        </div>
      )}
    </Modal>
  );
};
