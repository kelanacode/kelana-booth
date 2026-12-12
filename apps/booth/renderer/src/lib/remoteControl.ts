import { useEffect, useRef } from 'react';
import { useSessionStore } from '../store/sessionStore';

/**
 * Phone remote, renderer side. The Electron main process serves a page on the
 * local network (see electron/remote); this file tells it which buttons the
 * booth is showing right now and runs the one the phone presses.
 *
 * Buttons come from two places, so the phone always matches the screen:
 *  - DOM: any element carrying `data-remote="<id>"` while it is on screen
 *    (`data-remote-label`, `data-remote-kind`, `data-remote-group` optional).
 *    Pressing it is a normal `.click()`, so it behaves exactly like a tap.
 *  - Code: `useRemoteAction` for things that are not a button (tap-anywhere).
 */

export type RemoteKind = 'primary' | 'secondary' | 'danger' | 'list';

interface RemoteAction {
  id: string;
  label: string;
  kind: RemoteKind;
  disabled: boolean;
}

interface Registered {
  id: string;
  label: string;
  kind: RemoteKind;
  run: () => void;
}

const registry = new Map<string, Registered>();
const registryListeners = new Set<() => void>();
const notifyRegistry = () => registryListeners.forEach((listener) => listener());

/** Offers one remote button for as long as the calling screen is mounted (and `enabled`). */
export const useRemoteAction = (
  id: string,
  label: string,
  run: () => void,
  options: { kind?: RemoteKind; enabled?: boolean } = {},
) => {
  const { kind = 'primary', enabled = true } = options;
  const runRef = useRef(run);
  runRef.current = run;

  useEffect(() => {
    if (!enabled) return;
    const entry: Registered = { id, label, kind, run: () => runRef.current() };
    registry.set(id, entry);
    notifyRegistry();
    return () => {
      if (registry.get(id) === entry) registry.delete(id);
      notifyRegistry();
    };
  }, [id, label, kind, enabled]);
};

const KIND_ORDER: Record<RemoteKind, number> = { primary: 0, secondary: 1, danger: 2, list: 3 };

const isVisible = (el: HTMLElement) => el.isConnected && el.getClientRects().length > 0;

const labelOf = (el: HTMLElement) =>
  (el.dataset.remoteLabel || el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim();

const readKind = (value: string | undefined): RemoteKind =>
  value === 'primary' || value === 'danger' || value === 'list' ? value : 'secondary';

const collect = (): RemoteAction[] => {
  const seen = new Set<string>();
  const found: RemoteAction[] = [];
  const add = (action: RemoteAction) => {
    if (!action.id || !action.label || seen.has(action.id)) return;
    seen.add(action.id);
    found.push(action);
  };

  document.querySelectorAll<HTMLElement>('[data-remote]').forEach((el) => {
    if (!isVisible(el)) return;
    add({
      id: el.dataset.remote ?? '',
      label: labelOf(el),
      kind: readKind(el.dataset.remoteKind),
      disabled: (el as HTMLButtonElement).disabled === true || el.getAttribute('aria-disabled') === 'true',
    });
  });
  registry.forEach((entry) => add({ id: entry.id, label: entry.label, kind: entry.kind, disabled: false }));

  // Stable sort: big actions first, then the small ones, then long lists.
  return found.map((action, index) => ({ action, index })).sort(
    (a, b) => KIND_ORDER[a.action.kind] - KIND_ORDER[b.action.kind] || a.index - b.index,
  ).map((item) => item.action);
};

const run = (id: string) => {
  const el = Array.from(document.querySelectorAll<HTMLElement>('[data-remote]')).find(
    (node) => node.dataset.remote === id && isVisible(node),
  );
  if (el) {
    el.click();
    return;
  }
  registry.get(id)?.run();
};

const onAdminPage = () => /admin/.test(`${window.location.pathname}${window.location.hash}`);

/** Starts the bridge once. Safe to call anywhere that is always mounted. */
export const useRemoteBridge = () => {
  useEffect(() => {
    const api = window.electronAPI?.remote;
    if (!api) return; // plain browser: there is no remote server to talk to

    let last = '';
    let timer = 0;
    const publish = () => {
      timer = 0;
      const state = onAdminPage()
        ? { screen: 'ADMIN', actions: [] as RemoteAction[] }
        : { screen: useSessionStore.getState().currentScreen, actions: collect() };
      const json = JSON.stringify(state);
      if (json === last) return;
      last = json;
      api.publish(state);
    };
    // Coalesce bursts of DOM changes (screen transitions touch a lot at once).
    const schedule = () => {
      if (!timer) timer = window.setTimeout(publish, 100);
    };

    const observer = new MutationObserver(schedule);
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['disabled', 'aria-disabled', 'data-remote', 'data-remote-label', 'hidden'],
    });
    registryListeners.add(schedule);
    const unsubscribeStore = useSessionStore.subscribe(schedule);
    const offCommand = api.onCommand(run);
    // The phone asked for a fresh report (it saw no buttons, or reconnected).
    const offResync = api.onResync(() => {
      last = '';
      publish();
    });
    // Screens finish drawing (animations, lazy lists) without always touching an
    // observed attribute, so also look every second. Only changes are sent.
    const poll = window.setInterval(publish, 1000);
    // Safety net: resend the same report now and then.
    const interval = window.setInterval(() => {
      last = '';
      publish();
    }, 20000);
    publish();

    return () => {
      observer.disconnect();
      registryListeners.delete(schedule);
      unsubscribeStore();
      offCommand();
      offResync();
      window.clearInterval(poll);
      window.clearInterval(interval);
      if (timer) window.clearTimeout(timer);
    };
  }, []);
};
