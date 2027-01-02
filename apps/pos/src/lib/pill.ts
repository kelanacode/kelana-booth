/**
 * Slides the highlight of a menu from the button that was active to the one
 * that is now. The active button holds a `.pill` element filling it. Returns
 * that button, to pass back in as `previous` next time.
 */
export const slidePill = (box: HTMLElement | null, previous: Element | null): Element | null => {
  const pill = box?.querySelector<HTMLElement>('.pill');
  const button = pill?.parentElement ?? null;
  if (!pill || !button || !previous?.isConnected || previous === button) return button;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return button;
  const from = previous.getBoundingClientRect();
  const to = button.getBoundingClientRect();
  if (!from.width || !to.width) return button;
  const spot = (r: DOMRect) => ({
    left: `${r.left - to.left}px`,
    top: `${r.top - to.top}px`,
    width: `${r.width}px`,
    height: `${r.height}px`,
  });
  pill.animate([spot(from), spot(to)], { duration: 260, easing: 'cubic-bezier(.3,.9,.3,1)' });
  return button;
};
