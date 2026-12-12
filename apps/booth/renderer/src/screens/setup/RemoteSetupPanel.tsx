import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { IElectronAPIRemoteInfo } from '../../global.d';

/**
 * Booth Setup -> Remote. Shows the link and QR that open the phone remote.
 * The remote runs on the local network (no internet needed): the phone and this
 * PC just have to be on the same Wi-Fi, or the PC joins the phone's hotspot.
 */
export const RemoteSetupPanel: React.FC = () => {
  const api = window.electronAPI?.remote;
  const [info, setInfo] = useState<IElectronAPIRemoteInfo | null>(null);
  const [picked, setPicked] = useState(0);
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    if (!api) return;
    let alive = true;
    const load = () =>
      api
        .info()
        .then((value) => alive && setInfo(value))
        .catch(() => undefined);
    void load();
    // The network can change while this screen is open (Wi-Fi joined, hotspot on).
    const timer = window.setInterval(load, 5000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [api]);

  const url = info?.urls[Math.min(picked, Math.max(0, (info?.urls.length ?? 1) - 1))] ?? null;

  useEffect(() => {
    if (!url) {
      setQr(null);
      return;
    }
    let alive = true;
    QRCode.toDataURL(url, { width: 320, margin: 2, errorCorrectionLevel: 'M' })
      .then((dataUrl) => alive && setQr(dataUrl))
      .catch(() => alive && setQr(null));
    return () => {
      alive = false;
    };
  }, [url]);

  if (!api) {
    return (
      <p className="text-sm font-semibold text-pbx-ink/70">
        Remote HP hanya tersedia di aplikasi booth (Electron), bukan di browser biasa.
      </p>
    );
  }

  return (
    <div className="grid gap-5">
      <div>
        <h2 className="text-lg font-black uppercase tracking-[-0.02em] text-pbx-ink">Remote HP</h2>
        <p className="mt-1 text-sm font-semibold text-pbx-ink/70">
          Scan QR ini dengan HP operator. Tombol di HP otomatis mengikuti layar booth (mulai, lanjut, pilih frame,
          ambil foto, ulang, selesai). Tidak butuh internet, tapi HP dan PC ini harus di jaringan yang sama.
        </p>
      </div>

      {!info?.running && (
        <p className="rounded-[12px] border-[3px] border-pbx-secondary bg-white p-4 text-sm font-bold text-pbx-ink">
          Server remote tidak berjalan. Port 8787–8797 mungkin dipakai program lain; tutup lalu mulai ulang aplikasi booth.
        </p>
      )}

      {info?.running && info.urls.length === 0 && (
        <p className="rounded-[12px] border-[3px] border-pbx-secondary bg-white p-4 text-sm font-bold text-pbx-ink">
          PC belum tersambung ke jaringan. Sambungkan ke Wi-Fi atau hotspot HP operator, lalu halaman ini akan
          memperbarui diri.
        </p>
      )}

      {url && (
        <div className="flex flex-col items-start gap-5 sm:flex-row">
          <div className="rounded-[14px] border-[3px] border-pbx-secondary bg-white p-3">
            {qr ? <img src={qr} alt="QR remote HP" width={240} height={240} /> : <div className="h-[240px] w-[240px]" />}
          </div>
          <div className="min-w-0 grid gap-3">
            <div>
              <div className="text-[0.7rem] font-black uppercase tracking-[0.2em] text-pbx-secondary">Tautan</div>
              <code className="mt-1 block break-all rounded-[10px] bg-white p-3 text-xs font-bold text-pbx-ink">{url}</code>
            </div>
            {info && info.urls.length > 1 && (
              <div>
                <div className="text-[0.7rem] font-black uppercase tracking-[0.2em] text-pbx-secondary">
                  PC punya {info.urls.length} alamat jaringan, pilih yang satu jaringan dengan HP
                </div>
                <div className="mt-1 flex flex-wrap gap-2">
                  {info.urls.map((item, index) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setPicked(index)}
                      className={`rounded-[10px] border-[3px] px-3 py-1.5 text-xs font-black ${
                        index === picked
                          ? 'border-pbx-accent bg-pbx-accent-tint text-pbx-accent-strong'
                          : 'border-pbx-secondary bg-pbx-paper text-pbx-ink'
                      }`}
                    >
                      {new URL(item).hostname}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <p className="text-xs font-semibold text-pbx-ink/70">
              Tautan memuat kunci akses. Jangan dibagikan ke tamu. Di iPhone, buka lewat Safari lalu
              &quot;Tambah ke Layar Utama&quot; supaya bisa dibuka satu ketukan.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default RemoteSetupPanel;
