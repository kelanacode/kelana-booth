import React, { useState } from 'react';
import {
  MAX_COPIES,
  addPlannedSession,
  removePlannedSession,
  updatePlannedCopies,
  usePlannedSessions,
} from '../../lib/plannedSessions';
import { useQueueState } from '../../lib/queue';
import { useBoothConfig } from '../../store/boothConfigStore';
import { IconPlus, IconTrash } from './AdminIcons';

const Counter: React.FC<{ value: number; onChange: (next: number) => void; label: string }> = ({ value, onChange, label }) => (
  <div className="inline-flex items-center overflow-hidden rounded-full border border-white/15 bg-white/5">
    <button
      type="button"
      onClick={() => onChange(value - 1)}
      disabled={value <= 1}
      aria-label={`Fewer prints for ${label}`}
      className="h-8 w-8 text-base font-bold text-white/80 transition hover:bg-white/10 disabled:opacity-30"
    >
      −
    </button>
    <span className="w-8 text-center text-sm font-black tabular-nums text-white">{value}</span>
    <button
      type="button"
      onClick={() => onChange(value + 1)}
      disabled={value >= MAX_COPIES}
      aria-label={`More prints for ${label}`}
      className="h-8 w-8 text-base font-bold text-white/80 transition hover:bg-white/10 disabled:opacity-30"
    >
      +
    </button>
  </div>
);

/**
 * Admin → Sessions: add sessions ahead of time with their print count, for a
 * queue number or a walk-in. The booth uses the entry when that session starts.
 */
export const PlannedSessions: React.FC = () => {
  const planned = usePlannedSessions();
  const [queue] = useQueueState();
  const defaultCopies = useBoothConfig((state) => state.printer.copies);
  const [adding, setAdding] = useState(false);
  const [number, setNumber] = useState('');
  const [copies, setCopies] = useState(defaultCopies || 1);

  const head = queue.enabled ? queue.head : null;
  const parsedNumber = number.trim() === '' ? null : Number(number);
  const invalid = parsedNumber !== null && (!Number.isInteger(parsedNumber) || parsedNumber < 1);
  const duplicate = planned.some((entry) => entry.queueNumber === parsedNumber && parsedNumber !== null);

  const submit = () => {
    if (invalid || duplicate) return;
    addPlannedSession(parsedNumber, copies);
    setNumber('');
    setAdding(false);
  };

  return (
    <section className="mx-3 mb-4 rounded-2xl border border-white/10 bg-pbx-ui-raised p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-white">Upcoming sessions</h2>
          <p className="mt-0.5 text-xs text-white/50">
            Set prints before a guest starts. Default without an entry: {defaultCopies} (Setup → Printer).
            {head ? ` Now serving #${head.number}.` : ''}
          </p>
        </div>
        {!adding && (
          <button
            onClick={() => {
              setCopies(defaultCopies || 1);
              setNumber(head ? String(head.number) : '');
              setAdding(true);
            }}
            className="inline-flex items-center gap-2 rounded-full bg-pbx-ui-hi px-4 py-2 text-sm font-bold text-pbx-ui-hi-fg transition hover:bg-pbx-ui-hi-strong"
          >
            <IconPlus className="h-4 w-4" />
            New session
          </button>
        )}
      </div>

      {adding && (
        <div className="mt-3 flex flex-wrap items-end gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
          <label className="flex flex-col gap-1 text-xs text-white/60">
            Queue number
            <input
              type="number"
              min={1}
              value={number}
              onChange={(event) => setNumber(event.target.value)}
              placeholder="walk-in"
              className="h-9 w-28 rounded-lg border border-white/15 bg-pbx-ui-raised px-3 text-sm text-white placeholder:text-white/35 focus:outline-none"
            />
          </label>
          <div className="flex flex-col gap-1 text-xs text-white/60">
            Prints
            <Counter value={copies} onChange={setCopies} label="new session" />
          </div>
          <button
            onClick={submit}
            disabled={invalid || duplicate}
            className="h-9 rounded-full bg-pbx-ui-hi px-4 text-sm font-bold text-pbx-ui-hi-fg disabled:opacity-40"
          >
            Add
          </button>
          <button
            onClick={() => setAdding(false)}
            className="h-9 rounded-full border border-white/15 px-4 text-sm text-white/75 hover:bg-white/10"
          >
            Cancel
          </button>
          {(invalid || duplicate) && (
            <p className="w-full text-xs text-[#ff8aa8]">
              {invalid ? 'Use a whole queue number, or leave it empty for a walk-in.' : `#${parsedNumber} is already added.`}
            </p>
          )}
        </div>
      )}

      {planned.length > 0 && (
        <ul className="mt-3 divide-y divide-white/5">
          {planned.map((entry) => (
            <li key={entry.id} className="flex items-center justify-between gap-3 py-2">
              <span className="text-sm font-semibold text-white">
                {entry.queueNumber !== null ? `Queue #${entry.queueNumber}` : 'Walk-in'}
                {head && entry.queueNumber === head.number && (
                  <span className="ml-2 rounded-full bg-pbx-ui-hi/20 px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-wide text-pbx-ui-hi">
                    serving
                  </span>
                )}
              </span>
              <span className="flex items-center gap-3">
                <Counter
                  value={entry.copies}
                  onChange={(next) => updatePlannedCopies(entry.id, next)}
                  label={entry.queueNumber !== null ? `queue ${entry.queueNumber}` : 'walk-in'}
                />
                <button
                  onClick={() => removePlannedSession(entry.id)}
                  aria-label="Remove"
                  className="grid h-8 w-8 place-items-center rounded-full text-[#ff8aa8] transition hover:bg-[#ff5e87]/15"
                >
                  <IconTrash className="h-4 w-4" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
