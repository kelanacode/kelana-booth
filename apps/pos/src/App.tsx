import { useCallback, useEffect, useState } from 'react';
import { loadCatalog, loadMe, messageOf, productsFor, supabase, type Catalog, type Sale, type Staff } from './lib/data';
import { useSplashUntil } from './lib/splash';
import { EventSelect, Pill, usePill } from './ui';
import { LoginScreen } from './screens/LoginScreen';
import { PaidScreen } from './screens/PaidScreen';
import { PreorderScreen } from './screens/PreorderScreen';
import { ProductsScreen } from './screens/ProductsScreen';
import { DrawerScreen } from './screens/DrawerScreen';
import { ScanScreen } from './screens/ScanScreen';
import { SellScreen } from './screens/SellScreen';
import { SettingsScreen } from './screens/SettingsScreen';

type Tab = 'kasir' | 'scan' | 'po' | 'laci' | 'produk' | 'akun';
const EVENT_KEY = 'kelana-pos.event';
// The email to admins opens one pre-order: /?event=<id>&po=<id>. Read once, and
// kept until after signing in.
const params = new URLSearchParams(window.location.search);
const linked = { event: params.get('event'), order: params.get('po') };
if (linked.order) window.history.replaceState(null, '', '/');

export const App = () => {
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setUserId(data.session?.user.id ?? null));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUserId(session?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  // Signed in, the workspace takes the splash away once it has loaded.
  useSplashUntil(userId === null);
  if (userId === undefined) return <div className="splash" />;
  return userId ? <Workspace key={userId} userId={userId} /> : <LoginScreen />;
};

const Workspace = ({ userId }: { userId: string }) => {
  const [me, setMe] = useState<Staff | null | undefined>(undefined);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>(linked.order ? 'po' : 'kasir');
  const [eventId, setEventId] = useState(() => linked.event ?? localStorage.getItem(EVENT_KEY));
  const [paid, setPaid] = useState<Sale | null>(null);
  const menu = usePill<HTMLElement>();

  const refresh = useCallback(async () => {
    try {
      const [staff, next] = await Promise.all([loadMe(userId), loadCatalog()]);
      setMe(staff);
      setCatalog(next);
      setError('');
    } catch (e) {
      setError(messageOf(e));
    }
  }, [userId]);

  // Prices and events are changed on other devices too.
  useEffect(() => {
    void refresh();
    const onVisible = () => document.visibilityState === 'visible' && void refresh();
    const timer = setInterval(onVisible, 60_000);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  useSplashUntil(me === null || Boolean(me && catalog) || Boolean(error));

  const active = catalog?.events.filter((e) => e.is_active) ?? [];
  const known = catalog?.events.find((e) => e.id === eventId);
  // With one event running there is nothing to choose.
  const event = known ?? (active.length === 1 ? active[0] : undefined);
  const chooseEvent = (id: string) => {
    localStorage.setItem(EVENT_KEY, id);
    setEventId(id);
    setPaid(null);
  };

  if (me === null) {
    return (
      <div className="splash">
        <div className="card narrow">
          <h1>Belum punya akses</h1>
          <p>Akun ini belum didaftarkan sebagai kasir, atau sudah dinonaktifkan. Minta admin Kelana untuk mengaktifkannya.</p>
          <button className="btn primary" onClick={() => void supabase.auth.signOut()}>Keluar</button>
        </div>
      </div>
    );
  }
  if (!me || !catalog) {
    return (
      <div className="splash">
        {error ? (
          <div className="card narrow">
            <h1>Belum bisa dibuka</h1>
            <p>{error}</p>
            <button className="btn primary" onClick={() => void refresh()}>Coba lagi</button>
          </div>
        ) : (
          <p role="status">Membuka kasir…</p>
        )}
      </div>
    );
  }

  const admin = me.role === 'admin';
  const tabs: [Tab, string][] = [['kasir', 'Kasir'], ['scan', 'Scan'], ['po', 'PO'], ['laci', 'Laci'], ...(admin ? ([['produk', 'Produk']] as [Tab, string][]) : []), ['akun', 'Akun']];
  const running = tab === 'kasir' || tab === 'scan';
  const choices = running && !admin ? active : catalog.events;
  const select = <EventSelect events={choices} value={event && choices.includes(event) ? event.id : ''} onChange={chooseEvent} mark={running} />;

  return (
    <div className="app">
      <header className="top">
        <picture><source media="(min-width: 900px)" srcSet="/kelana-logo.svg" /><img className="logo" src="/kelana-mark.svg" alt="Kelana" /></picture>
        <nav ref={menu} className="pill-nav" aria-label="Menu utama">
          {tabs.map(([id, label]) => (
            <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>{tab === id && <Pill />}{label}</button>
          ))}
        </nav>
        <div className="top-right wide-only">
          <span>{me.name}</span>
          {(running || tab === 'laci' || tab === 'po') && select}
        </div>
      </header>
      {error && <p className="offline" role="status">{error}</p>}
      {/* Kept mounted so an order in progress survives a look at another tab. */}
      <div className="view" hidden={tab !== 'kasir'}>
        {paid ? (
          tab === 'kasir' && <PaidScreen sale={paid} eventName={catalog.events.find((e) => e.id === paid.event_id)?.name ?? ''} onNew={() => setPaid(null)} />
        ) : (
          <SellScreen
            catalog={catalog}
            event={event?.is_active ? event : undefined}
            stopped={admin && event && !event.is_active ? event : undefined}
            eventSelect={select}
            admin={admin}
            onPaid={setPaid}
            onRefresh={refresh}
            onOpenProducts={() => setTab('produk')}
          />
        )}
      </div>
      {tab === 'scan' && <ScanScreen event={event && choices.includes(event) ? event : undefined} eventSelect={select} choices={choices} admin={admin} onEvent={chooseEvent} />}
      {tab === 'po' && <PreorderScreen key={event?.id} event={event} openOrder={event?.id === linked.event ? linked.order : null} eventSelect={select} admin={admin} paymentReady={Boolean(catalog.qris && catalog.whatsapp)} hasSessions={productsFor(catalog, event?.id ?? null).some((p) => p.category === 'sesi' && p.is_active)} onOpen={setTab} />}
      {tab === 'laci' && <DrawerScreen event={event} eventSelect={select} admin={admin} />}
      {tab === 'produk' && admin && <ProductsScreen catalog={catalog} eventId={event?.id} onChanged={refresh} />}
      {tab === 'akun' && <SettingsScreen me={me} qris={catalog.qris} whatsapp={catalog.whatsapp} onChanged={refresh} />}
    </div>
  );
};

export default App;
