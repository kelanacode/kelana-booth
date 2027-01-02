import React, { useState } from 'react';
import CameraSetupPanel from './setup/CameraSetupPanel';
import PrinterSetupPanel from './setup/PrinterSetupPanel';
import FlowSetupPanel from './setup/FlowSetupPanel';
import OutputSetupPanel from './setup/OutputSetupPanel';
import AccessSetupPanel from './setup/AccessSetupPanel';
import EventSetupPanel from './setup/EventSetupPanel';
import { needsEventChoice, useBoothEvent } from '../lib/boothEvent';
import RemoteSetupPanel from './setup/RemoteSetupPanel';
import StaffStartPanel from './setup/StaffStartPanel';
import OfflineSetupPanel from './setup/OfflineSetupPanel';
import { PageHeader } from '../components/admin/PageHeader';
import { KelanaLogo, KelanaMark } from '../components/brand/KelanaLogo';
import { navigateToBooth } from '../lib/navigation';

type SetupTab = 'event' | 'camera' | 'printer' | 'flow' | 'output' | 'access' | 'remote' | 'offline';

const TABS: { id: SetupTab; label: string }[] = [
  { id: 'event', label: 'Event' },
  { id: 'camera', label: 'Camera' },
  { id: 'printer', label: 'Printer' },
  { id: 'flow', label: 'Flow' },
  { id: 'output', label: 'Output' },
  { id: 'access', label: 'Access' },
  { id: 'remote', label: 'Remote' },
  { id: 'offline', label: 'Offline' },
];

const TAB_DESCRIPTIONS: Record<SetupTab, string> = {
  event: 'Which event this booth is running.',
  camera: 'Tethered Canon camera, live view and test captures.',
  printer: 'Canon Selphy CP1000 over CUPS: queue, paper and quality.',
  flow: 'How customers capture: retake, timed session or auto sequence.',
  output: 'Which results are produced and uploaded to the gallery.',
  access: 'Who can start a session: open to everyone, or only with a voucher QR.',
  remote: 'Start sessions from the POS, or control the booth flow from a phone over the local network.',
  offline: 'Frames and GIF frames read from an event folder on this PC.',
};

export const BoothSetUpScreen: React.FC = () => {
  const [tab, setTab] = useState<SetupTab>(() => {
    const { chosenId, active } = useBoothEvent.getState();
    return needsEventChoice(chosenId, active) ? 'event' : 'camera';
  });

  return (
    <div className="flex h-[100dvh] w-screen select-none flex-col overflow-hidden bg-pbx-ui-bg text-pbx-ui-ink md:flex-row">
      <aside className="kelana-nav flex shrink-0 flex-col bg-pbx-ui-hi p-3 text-pbx-ui-hi-fg md:w-[200px] md:overflow-y-auto md:py-4">
        <div className="mb-3 flex items-center gap-3 md:mb-5 md:flex-col md:items-start md:pl-2">
          <KelanaMark className="kelana-logo-edge h-[30px] w-10 md:hidden" />
          <KelanaLogo className="kelana-logo-edge hidden h-[34px] w-auto md:block" />
          <span className="text-base font-bold">Booth Setup</span>
          <button type="button" onClick={navigateToBooth} className="ml-auto h-11 rounded-xl px-3 text-sm font-semibold hover:bg-white/10 md:hidden">
            Back to booth
          </button>
        </div>
        <nav aria-label="Booth setup" className="flex gap-1 overflow-x-auto md:flex-1 md:flex-col">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              aria-current={tab === item.id ? 'page' : undefined}
              className={`h-11 shrink-0 rounded-xl px-3 text-left text-sm font-semibold transition-colors ${
                tab === item.id ? 'bg-pbx-ui-bg text-pbx-ui-hi' : 'text-pbx-ui-hi-fg/80 hover:bg-white/10 hover:text-pbx-ui-hi-fg'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <button
          type="button"
          onClick={navigateToBooth}
          className="mt-5 hidden h-11 rounded-xl px-3 text-left text-sm font-semibold text-pbx-ui-hi-fg/80 hover:bg-white/10 hover:text-pbx-ui-hi-fg md:block"
        >
          Back to booth
        </button>
      </aside>

      <main className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 md:p-8">
        <PageHeader title={TABS.find((item) => item.id === tab)?.label ?? 'Booth Setup'} description={TAB_DESCRIPTIONS[tab]} />
        <section className="max-w-[1100px] rounded-2xl bg-pbx-paper p-4 md:p-6">
        {tab === 'event' && <EventSetupPanel />}
        {tab === 'camera' && <CameraSetupPanel />}
        {tab === 'printer' && <PrinterSetupPanel />}
        {tab === 'flow' && <FlowSetupPanel />}
        {tab === 'output' && <OutputSetupPanel />}
        {tab === 'access' && <AccessSetupPanel />}
        {tab === 'remote' && (
          <>
            <StaffStartPanel />
            <RemoteSetupPanel />
          </>
        )}
        {tab === 'offline' && <OfflineSetupPanel />}
        </section>
      </main>
    </div>
  );
};

export default BoothSetUpScreen;
