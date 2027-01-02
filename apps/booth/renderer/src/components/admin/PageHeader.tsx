import React from 'react';

/** Title row shared by every admin screen. Put the screen's main action last in `actions`. */
export const PageHeader: React.FC<{
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}> = ({ title, description, actions }) => (
  <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 md:mb-6">
    <div className="min-w-0 flex-1 basis-64">
      <h1 className="text-[1.75rem] font-extrabold leading-tight tracking-tight text-pbx-ui-hi">{title}</h1>
      {description && <div className="mt-1 max-w-[65ch] text-sm text-pbx-ui-ink-muted">{description}</div>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </header>
);
