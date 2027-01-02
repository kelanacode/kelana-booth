import React from 'react';
import { IconStar } from './AdminIcons';

/**
 * Stars a frame (or GIF frame) as the booth default; tapping the starred one
 * clears it. What the booth does with the default is the Frame / GIF frame
 * switch in Booth settings (pre-select or auto-select).
 */
export const DefaultStarButton: React.FC<{
  isDefault: boolean;
  disabled?: boolean;
  name: string;
  onClick: () => void;
  /** Round icon-only button, for rows of icon buttons. */
  compact?: boolean;
}> = ({ isDefault, disabled, name, onClick, compact = false }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-pressed={isDefault}
    title={isDefault ? 'Default: click to clear' : 'Make default'}
    aria-label={isDefault ? `Clear ${name} as default` : `Make ${name} the default`}
    className={`shrink-0 rounded-full transition disabled:opacity-30 ${
      compact
        ? 'grid h-8 w-8 place-items-center'
        : 'inline-flex h-9 items-center gap-1.5 px-2.5 text-xs font-semibold'
    } ${
      isDefault
        ? 'bg-pbx-ui-accent/35 text-pbx-ui-ink hover:bg-pbx-ui-accent/50'
        : 'text-pbx-ui-ink-muted hover:bg-pbx-ui-fill hover:text-pbx-ui-ink'
    }`}
  >
    <IconStar className={`h-4 w-4 ${isDefault ? 'fill-current' : ''}`} />
    {!compact && 'Default'}
  </button>
);

export default DefaultStarButton;
