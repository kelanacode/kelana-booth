import React, { useEffect, useState } from 'react';
import {
  refreshBoothSettings,
  saveBoothSettings,
  useGlobalBoothSettings,
  type BoothSettingsPatch as Patch,
  type GlobalBoothSettings,
} from '../../lib/boothSettings';

interface Choice<T extends string> {
  value: T;
  label: string;
  hint: string;
}

const ACCESS: Choice<GlobalBoothSettings['accessMode']>[] = [
  { value: 'open', label: 'Open', hint: 'Anyone can start a session' },
  { value: 'voucher', label: 'Voucher', hint: 'Scan or type a voucher to start' },
];

const PRINT: Choice<GlobalBoothSettings['printMode']>[] = [
  { value: 'manual', label: 'Manual', hint: 'Release prints from Print Queue' },
  { value: 'auto', label: 'Automatic', hint: 'Print as soon as the photo is ready' },
];

const CONSENT: Choice<'off' | 'on'>[] = [
  { value: 'off', label: 'Off', hint: 'Do not ask guests' },
  { value: 'on', label: 'On', hint: 'Ask "boleh diupload ke medsos Kelana?" at the end' },
];

const FRAME_PICK: Choice<'pick' | 'auto'>[] = [
  { value: 'pick', label: 'Guest picks', hint: 'The starred default opens pre-selected' },
  { value: 'auto', label: 'Auto-select', hint: 'Skip frame selection, use the starred default' },
];

const GIF_FRAME_PICK: Choice<'pick' | 'auto'>[] = [
  { value: 'pick', label: 'Guest picks', hint: 'The starred default starts selected' },
  { value: 'auto', label: 'Auto-select', hint: 'Hide the GIF frame choice, use the starred default' },
];

const Segmented = <T extends string>({
  title,
  choices,
  value,
  disabled,
  onChange,
  note,
}: {
  title: string;
  choices: Choice<T>[];
  value: T | undefined;
  disabled: boolean;
  onChange: (value: T) => void;
  /** Small line under the choices (e.g. what the choice depends on). */
  note?: React.ReactNode;
}) => (
  <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-pbx-ui-line py-3">
    <div className="min-w-0 flex-1 basis-56">
      <p className="text-sm font-bold text-pbx-ui-ink">{title}</p>
      <p className="text-sm text-pbx-ui-ink-muted">{choices.find((choice) => choice.value === value)?.hint ?? '…'}</p>
      {note && <p className="text-xs text-pbx-ui-ink-muted">{note}</p>}
    </div>
    <div role="group" aria-label={title} className="flex w-full gap-1 rounded-xl bg-pbx-ui-fill p-1 sm:w-auto">
      {choices.map((choice) => {
        const active = choice.value === value;
        return (
          <button
            key={choice.value}
            onClick={() => !active && onChange(choice.value)}
            disabled={disabled}
            aria-pressed={active}
            title={choice.hint}
            className={`h-10 flex-1 whitespace-nowrap rounded-lg px-4 text-sm font-semibold transition disabled:opacity-60 sm:w-32 sm:flex-none ${
              active ? 'bg-pbx-ui-hi text-pbx-ui-hi-fg' : 'text-pbx-ui-ink-soft hover:bg-pbx-ui-fill-strong hover:text-pbx-ui-ink'
            }`}
          >
            {choice.label}
          </button>
        );
      })}
    </div>
  </div>
);

/** Under the frame / GIF frame switch: which default it uses, or that none is starred. */
const defaultNote = (defaultId: string | null | undefined, auto: boolean, where: string) =>
  defaultId ? (
    `Default is starred in ${where}.`
  ) : (
    <span className={auto ? 'text-pbx-ui-warn' : undefined}>
      No default starred in {where} yet{auto ? ': guests keep picking until you star one.' : '.'}
    </span>
  );

/** Admin dashboard: the global switches every booth follows live. */
export const BoothSettingsCard: React.FC<{ onSaved?: (message: string) => void }> = ({ onSaved }) => {
  const settings = useGlobalBoothSettings((state) => state.settings);
  const status = useGlobalBoothSettings((state) => state.status);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void refreshBoothSettings();
  }, []);

  const save = async (patch: Patch, message: string) => {
    setBusy(true);
    setError(null);
    try {
      await saveBoothSettings(patch);
      onSaved?.(message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl bg-pbx-ui-raised px-6 pb-3 pt-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-pbx-ui-ink">Booth settings</h2>
          <p className="text-sm text-pbx-ui-ink-muted">Changes reach every booth right away</p>
        </div>
        {status === 'offline' && <span className="text-xs text-pbx-ui-warn">Could not reach the database</span>}
      </div>
      <div>
        <Segmented
          title="Access"
          choices={ACCESS}
          value={settings?.accessMode}
          disabled={busy || !settings}
          onChange={(accessMode) =>
            void save({ accessMode }, accessMode === 'voucher' ? 'Booths now need a voucher' : 'Booths are open to everyone')
          }
        />
        <Segmented
          title="Print"
          choices={PRINT}
          value={settings?.printMode}
          disabled={busy || !settings}
          onChange={(printMode) =>
            void save({ printMode }, printMode === 'auto' ? 'Booths print automatically' : 'Prints wait in Print Queue')
          }
        />
        <Segmented
          title="Social media consent"
          choices={CONSENT}
          value={settings ? (settings.socialConsent ? 'on' : 'off') : undefined}
          disabled={busy || !settings}
          onChange={(value) =>
            void save(
              { socialConsent: value === 'on' },
              value === 'on' ? 'Guests are asked for social media consent' : 'Social media consent question is off',
            )
          }
        />
        <Segmented
          title="Frame"
          choices={FRAME_PICK}
          value={settings ? (settings.autoSelectFrame ? 'auto' : 'pick') : undefined}
          disabled={busy || !settings}
          note={settings && defaultNote(settings.defaultFrameId, settings.autoSelectFrame, 'Frames')}
          onChange={(value) =>
            void save(
              { autoSelectFrame: value === 'auto' },
              value === 'auto' ? 'Booths use the default frame' : 'Guests pick their frame',
            )
          }
        />
        <Segmented
          title="GIF frame"
          choices={GIF_FRAME_PICK}
          value={settings ? (settings.autoSelectGifFrame ? 'auto' : 'pick') : undefined}
          disabled={busy || !settings}
          note={settings && defaultNote(settings.defaultGifFrameId, settings.autoSelectGifFrame, 'GIF Frames')}
          onChange={(value) =>
            void save(
              { autoSelectGifFrame: value === 'auto' },
              value === 'auto' ? 'Booths use the default GIF frame' : 'Guests pick their GIF frame',
            )
          }
        />
      </div>
      {error && <p className="mt-3 text-sm text-pbx-ui-danger">{error}</p>}
    </section>
  );
};

export default BoothSettingsCard;
