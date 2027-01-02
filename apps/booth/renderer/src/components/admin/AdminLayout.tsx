import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { slidePill } from '../../lib/pill';
import {
  IconDashboard,
  IconFilm,
  IconLogout,
  IconMenu,
  IconPalette,
  IconPhotoBooth,
  IconPrinter,
  IconReport,
  IconSessions,
  IconTemplates,
  IconTicket,
  IconUsers,
} from './AdminIcons';
import { ConfirmModal, Modal } from './Modal';
import { KelanaLogo, KelanaMark } from '../brand/KelanaLogo';

export type AdminNavArea = 'dashboard' | 'sesi' | 'templates' | 'print-queue' | 'voucher' | 'laporan' | 'gif-frames' | 'appearance' | 'accounts';

interface NavItem {
  area: AdminNavArea;
  label: string;
  /** Short name for the phone's bottom menu. */
  short?: string;
  Icon: React.FC<{ className?: string }>;
}

const NAV_GROUPS: Array<{ title: string | null; items: NavItem[] }> = [
  { title: null, items: [{ area: 'dashboard', label: 'Dashboard', short: 'Home', Icon: IconDashboard }] },
  {
    title: 'At the event',
    items: [
      { area: 'sesi', label: 'Sessions', Icon: IconSessions },
      { area: 'print-queue', label: 'Print queue', short: 'Print', Icon: IconPrinter },
      { area: 'voucher', label: 'Vouchers', Icon: IconTicket },
      { area: 'laporan', label: 'Laporan', Icon: IconReport },
    ],
  },
  {
    title: 'Booth look',
    items: [
      { area: 'templates', label: 'Frames', Icon: IconTemplates },
      { area: 'gif-frames', label: 'GIF frames', Icon: IconFilm },
      { area: 'appearance', label: 'Appearance', Icon: IconPalette },
    ],
  },
  { title: 'Team', items: [{ area: 'accounts', label: 'Accounts', Icon: IconUsers }] },
];

/** The phone's bottom menu: the day-to-day screens, everything else under More. */
const PHONE_ITEMS = [...NAV_GROUPS[0].items, ...NAV_GROUPS[1].items.slice(0, 3)];
const PHONE_MORE = [...NAV_GROUPS[1].items.slice(3), ...NAV_GROUPS[2].items, ...NAV_GROUPS[3].items];

/** The highlight behind the active item; it slides over when another is chosen. */
const Pill = () => <i className="pill rounded-xl bg-pbx-ui-bg" aria-hidden="true" />;

const usePill = () => {
  const box = useRef<HTMLElement>(null);
  const last = useRef<Element | null>(null);
  // After every render: the menu may appear later than this hook.
  useLayoutEffect(() => {
    last.current = slidePill(box.current, last.current);
  });
  return box;
};

interface AdminLayoutProps {
  active: AdminNavArea;
  userEmail: string;
  onNavigate: (area: AdminNavArea) => void;
  onLogout: () => void;
  onBackToBooth: () => void;
  children: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  active,
  userEmail,
  onNavigate,
  onLogout,
  onBackToBooth,
  children,
}) => {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('pb-admin-collapsed') === '1');
  const [moreOpen, setMoreOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);

  useEffect(() => {
    localStorage.setItem('pb-admin-collapsed', collapsed ? '1' : '0');
  }, [collapsed]);

  const sideNav = usePill();
  const phoneNav = usePill();
  const moreActive = PHONE_MORE.some((item) => item.area === active);
  const go = (area: AdminNavArea) => {
    setMoreOpen(false);
    onNavigate(area);
  };
  const sideButton = `flex w-full items-center gap-3 rounded-xl text-sm font-semibold transition-colors ${
    collapsed ? 'h-11 justify-center' : 'h-11 px-3'
  }`;
  const quiet = 'text-pbx-ui-hi-fg/80 hover:bg-white/10 hover:text-pbx-ui-hi-fg';

  return (
    <div className="kelana-shell flex h-[100dvh] w-screen flex-col overflow-hidden bg-pbx-ui-bg text-pbx-ui-ink md:flex-row">
      {/* Side menu (tablet and up) */}
      <aside
        className={`kelana-nav hidden shrink-0 flex-col overflow-y-auto overflow-x-hidden whitespace-nowrap bg-pbx-ui-hi py-4 text-pbx-ui-hi-fg transition-[width] duration-200 ease-out md:flex ${
          collapsed ? 'w-[76px] px-3' : 'w-[232px] px-3'
        }`}
      >
        <div className={`mb-5 flex items-center ${collapsed ? 'flex-col gap-3' : 'justify-between pl-2'}`}>
          <button className="flex items-center gap-3 rounded-lg" onClick={() => onNavigate('dashboard')} aria-label="Dashboard">
            {collapsed ? <KelanaMark className="kelana-logo-edge h-[30px] w-10" /> : <KelanaLogo className="kelana-logo-edge h-[34px] w-auto" />}
          </button>
          <button
            onClick={() => setCollapsed((value) => !value)}
            className={`grid h-10 w-10 place-items-center rounded-xl transition-colors ${quiet}`}
            aria-label={collapsed ? 'Expand menu' : 'Collapse menu'}
          >
            <IconMenu />
          </button>
        </div>

        <nav ref={sideNav} aria-label="Admin" className="pill-nav flex-1 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.title ?? 'home'} className="space-y-1">
              {group.title && !collapsed && <p className="px-3 pb-1 text-xs text-pbx-ui-hi-fg/70">{group.title}</p>}
              {group.items.map(({ area, label, Icon }) => (
                <button
                  key={area}
                  onClick={() => onNavigate(area)}
                  aria-current={active === area ? 'page' : undefined}
                  aria-label={collapsed ? label : undefined}
                  title={collapsed ? label : undefined}
                  className={`${sideButton} ${active === area ? 'text-pbx-ui-hi' : quiet}`}
                >
                  {active === area && <Pill />}
                  <Icon className="h-5 w-5 shrink-0" />
                  {!collapsed && <span className="truncate">{label}</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="mt-5 space-y-1">
          <button onClick={onBackToBooth} title={collapsed ? 'Back to booth' : undefined} aria-label="Back to booth" className={`${sideButton} ${quiet}`}>
            <IconPhotoBooth className="h-5 w-5 shrink-0" />
            {!collapsed && <span>Back to booth</span>}
          </button>
          <button
            onClick={() => setConfirmLogout(true)}
            title={collapsed ? `Sign out ${userEmail}` : undefined}
            aria-label="Sign out"
            className={`${sideButton} ${quiet}`}
          >
            <IconLogout className="h-5 w-5 shrink-0" />
            {!collapsed && <span>Sign out</span>}
          </button>
          {!collapsed && (
            <p className="truncate px-3 pt-1 text-xs text-pbx-ui-hi-fg/70" title={userEmail}>
              {userEmail}
            </p>
          )}
        </div>
      </aside>

      {/* A new screen starts at the top and glides in. */}
      <main key={active} className="pb-screen-in min-h-0 min-w-0 flex-1 overflow-y-auto p-4 md:p-8">{children}</main>

      {/* Bottom menu (phone) */}
      <nav ref={phoneNav} aria-label="Admin" className="pill-nav kelana-nav flex shrink-0 bg-pbx-ui-hi px-1 pb-[env(safe-area-inset-bottom)] md:hidden">
        {PHONE_ITEMS.map(({ area, label, short, Icon }) => (
          <button
            key={area}
            onClick={() => go(area)}
            aria-current={active === area ? 'page' : undefined}
            className={`my-1.5 flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl py-2 text-xs font-semibold transition-colors ${
              active === area ? 'text-pbx-ui-hi' : 'text-pbx-ui-hi-fg/80'
            }`}
          >
            {active === area && <Pill />}
            <Icon className="h-5 w-5" />
            {short ?? label}
          </button>
        ))}
        <button
          onClick={() => setMoreOpen(true)}
          aria-haspopup="dialog"
          className={`my-1.5 flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl py-2 text-xs font-semibold transition-colors ${
            moreActive ? 'text-pbx-ui-hi' : 'text-pbx-ui-hi-fg/80'
          }`}
        >
          {moreActive && <Pill />}
          <IconMenu className="h-5 w-5" />
          More
        </button>
      </nav>

      <Modal open={moreOpen} title="More" onClose={() => setMoreOpen(false)} width="440px">
        <div className="-m-2 space-y-1">
          {PHONE_MORE.map(({ area, label, Icon }) => (
            <button
              key={area}
              onClick={() => go(area)}
              aria-current={active === area ? 'page' : undefined}
              className={`flex h-12 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold ${
                active === area ? 'bg-pbx-ui-hi text-pbx-ui-hi-fg' : 'text-pbx-ui-ink hover:bg-pbx-ui-fill'
              }`}
            >
              <Icon className="h-5 w-5" />
              {label}
            </button>
          ))}
          <button onClick={onBackToBooth} className="flex h-12 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-pbx-ui-ink hover:bg-pbx-ui-fill">
            <IconPhotoBooth className="h-5 w-5" />
            Back to booth
          </button>
          <button
            onClick={() => {
              setMoreOpen(false);
              setConfirmLogout(true);
            }}
            className="flex h-12 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-pbx-ui-danger hover:bg-pbx-ui-fill"
          >
            <IconLogout className="h-5 w-5" />
            Sign out
          </button>
          <p className="truncate px-3 pt-2 text-xs text-pbx-ui-ink-muted">{userEmail}</p>
        </div>
      </Modal>

      <ConfirmModal
        open={confirmLogout}
        title="Sign out?"
        message="You'll need to sign in again to manage the booth from this device."
        confirmLabel="Sign out"
        cancelLabel="Stay"
        danger
        onConfirm={onLogout}
        onCancel={() => setConfirmLogout(false)}
      />
    </div>
  );
};
