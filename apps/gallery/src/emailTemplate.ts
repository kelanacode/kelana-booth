/**
 * "Your turn is near" email, styled after Kelana's Instagram posts: yellow
 * band, navy headline, cream background, coral accents, chunky navy borders.
 *
 * Email clients are picky: table layout, inline styles, no web fonts, no
 * SVG/data images (the banner is a PNG served by the Worker), and every
 * colour set explicitly so dark mode does not invert it into mush.
 */

const YELLOW = '#EACA62';
const NAVY = '#2A4D7D';
const CREAM = '#F0ECDF';
const SAND = '#EEE4C2';
const CORAL = '#D9735E';
const INK = '#2B3A4F';

const SANS = "'Trebuchet MS','Segoe UI',Helvetica,Arial,sans-serif";

export interface NearTurnEmailInput {
  number: number;
  /** Guests still in front of this one (0 = next in line). */
  ahead: number;
  /** Link that reopens this guest's ticket. */
  link: string;
  /** Absolute URL of the header banner PNG. */
  headerUrl: string;
}

const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

export function nearTurnCopy(ahead: number): { subject: (n: number) => string; kicker: string; headline: string; pill: string; body: string } {
  if (ahead <= 0) {
    return {
      subject: (n) => `Kamu berikutnya! Nomor ${n} · Kelana Photobooth`,
      kicker: 'pov: giliranmu tiba...',
      headline: 'KAMU BERIKUTNYA!',
      pill: 'Ke booth sekarang ya',
      body: 'Giliranmu sudah di depan mata. Yuk langsung menuju booth supaya nomormu tidak terlewat.',
    };
  }
  return {
    subject: (n) => `Giliranmu sebentar lagi! Nomor ${n} · Kelana Photobooth`,
    kicker: 'pov: giliranmu sebentar lagi...',
    headline: 'SIAP-SIAP GAYA!',
    pill: `Tinggal ${ahead} antrian di depanmu`,
    body: 'Mulai merapat ke booth ya. Foto langsung dicetak di tempat, nggak pakai nunggu lama.',
  };
}

export function renderNearTurnEmail(input: NearTurnEmailInput): { html: string; text: string } {
  const copy = nearTurnCopy(input.ahead);
  const link = escapeHtml(input.link);
  const header = escapeHtml(input.headerUrl);

  const html = `<!doctype html>
<html lang="id"><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<meta name="color-scheme" content="light only"/>
<meta name="supported-color-schemes" content="light only"/>
<title>${escapeHtml(copy.subject(input.number))}</title>
</head>
<body style="margin:0;padding:0;background:${YELLOW};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${YELLOW};">Nomor ${input.number} · ${escapeHtml(copy.pill)}. ${escapeHtml(copy.body)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${YELLOW};">
<tr><td align="center" style="padding:0;">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:${CREAM};">
    <tr><td style="padding:0;line-height:0;font-size:0;background:${YELLOW};">
      <img src="${header}" width="600" alt="Kelana Photobooth" style="display:block;width:100%;max-width:600px;height:auto;border:0;"/>
    </td></tr>

    <tr><td style="padding:34px 28px 8px 28px;background:${CREAM};">
      <div style="font-family:${SANS};font-style:italic;font-size:16px;color:${CORAL};margin:0 0 6px 0;">${escapeHtml(copy.kicker)}</div>
      <div style="font-family:${SANS};font-weight:900;font-size:36px;line-height:1.05;color:${NAVY};letter-spacing:-0.5px;margin:0;">${escapeHtml(copy.headline)}</div>
    </td></tr>

    <tr><td align="center" style="padding:22px 28px 6px 28px;background:${CREAM};">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:300px;">
        <tr><td align="center" style="background:#FFFFFF;border:4px solid ${NAVY};border-radius:22px;padding:18px 12px 20px 12px;">
          <div style="font-family:${SANS};font-size:13px;letter-spacing:3px;color:${NAVY};text-transform:uppercase;font-weight:700;">Nomor antrianmu</div>
          <div style="font-family:${SANS};font-weight:900;font-size:84px;line-height:1;color:${NAVY};margin-top:6px;">${input.number}</div>
        </td></tr>
        <tr><td style="height:7px;line-height:7px;font-size:0;background:${CORAL};border-radius:0 0 18px 18px;">&nbsp;</td></tr>
      </table>
    </td></tr>

    <tr><td align="center" style="padding:20px 28px 4px 28px;background:${CREAM};">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
        <td align="center" style="background:${YELLOW};border:3px solid ${NAVY};border-radius:999px;padding:9px 20px;font-family:${SANS};font-weight:800;font-size:16px;color:${NAVY};">${escapeHtml(copy.pill)}</td>
      </tr></table>
    </td></tr>

    <tr><td style="padding:20px 36px 6px 36px;background:${CREAM};font-family:${SANS};font-size:16px;line-height:1.55;color:${INK};text-align:center;">
      ${escapeHtml(copy.body)}
    </td></tr>

    <tr><td align="center" style="padding:20px 28px 34px 28px;background:${CREAM};">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
        <td align="center" bgcolor="${NAVY}" style="background:${NAVY};border-radius:14px;">
          <a href="${link}" style="display:inline-block;padding:15px 30px;font-family:${SANS};font-weight:800;font-size:16px;color:${YELLOW};text-decoration:none;border-radius:14px;">Lihat posisi antrianku &rarr;</a>
        </td>
      </tr></table>
      <div style="font-family:${SANS};font-size:12px;color:#7A7461;margin-top:14px;">Email ini dikirim sekali untuk nomor antrian ini.</div>
    </td></tr>

    <tr><td style="background:${YELLOW};padding:16px 22px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td align="left" style="font-family:${SANS};font-weight:800;font-size:14px;color:${NAVY};">@kelanacirebon_</td>
        <td align="right" style="font-family:${SANS};font-weight:800;font-size:14px;color:${NAVY};">WA 0852-8756-0280</td>
      </tr></table>
    </td></tr>
  </table>
</td></tr>
</table>
</body></html>`;

  const text = [
    `KELANA PHOTOBOOTH`,
    ``,
    copy.headline,
    `Nomor antrianmu: ${input.number}`,
    copy.pill + '.',
    copy.body,
    ``,
    `Lihat posisi antrianmu: ${input.link}`,
    ``,
    `@kelanacirebon_ · WA 0852-8756-0280`,
  ].join('\n');

  return { html, text };
}

export interface ResultEmailInput {
  /** The guest's gallery page (/p/:token). */
  link: string;
  /** Absolute URL of the header banner PNG. */
  headerUrl: string;
}

export const RESULT_EMAIL_SUBJECT = 'Fotomu sudah siap! · Kelana Photobooth';

/** "Your photos are ready" email with the guest's gallery link. Same look as the queue email. */
export function renderResultEmail(input: ResultEmailInput): { html: string; text: string } {
  const link = escapeHtml(input.link);
  const header = escapeHtml(input.headerUrl);
  const body =
    'Terima kasih sudah mampir ke Kelana Photobooth! Semua foto, live photo &amp; GIF kamu bisa dilihat dan diunduh lewat tombol di bawah.';

  const html = `<!doctype html>
<html lang="id"><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<meta name="color-scheme" content="light only"/>
<meta name="supported-color-schemes" content="light only"/>
<title>${escapeHtml(RESULT_EMAIL_SUBJECT)}</title>
</head>
<body style="margin:0;padding:0;background:${YELLOW};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${YELLOW};">Foto, live photo &amp; GIF kamu sudah bisa diunduh.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${YELLOW};">
<tr><td align="center" style="padding:0;">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:${CREAM};">
    <tr><td style="padding:0;line-height:0;font-size:0;background:${YELLOW};">
      <img src="${header}" width="600" alt="Kelana Photobooth" style="display:block;width:100%;max-width:600px;height:auto;border:0;"/>
    </td></tr>

    <tr><td style="padding:34px 28px 8px 28px;background:${CREAM};">
      <div style="font-family:${SANS};font-style:italic;font-size:16px;color:${CORAL};margin:0 0 6px 0;">pov: fotomu udah jadi...</div>
      <div style="font-family:${SANS};font-weight:900;font-size:36px;line-height:1.05;color:${NAVY};letter-spacing:-0.5px;margin:0;">FOTOMU SUDAH SIAP!</div>
    </td></tr>

    <tr><td style="padding:20px 36px 6px 36px;background:${CREAM};font-family:${SANS};font-size:16px;line-height:1.55;color:${INK};text-align:center;">
      ${body}
    </td></tr>

    <tr><td align="center" style="padding:22px 28px 10px 28px;background:${CREAM};">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
        <td align="center" bgcolor="${NAVY}" style="background:${NAVY};border-radius:14px;">
          <a href="${link}" style="display:inline-block;padding:15px 30px;font-family:${SANS};font-weight:800;font-size:16px;color:${YELLOW};text-decoration:none;border-radius:14px;">Lihat &amp; unduh fotoku &rarr;</a>
        </td>
      </tr></table>
    </td></tr>

    <tr><td align="center" style="padding:6px 28px 4px 28px;background:${CREAM};">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:460px;"><tr>
        <td align="center" style="background:${SAND};border-radius:12px;padding:10px 14px;font-family:${SANS};font-size:13px;line-height:1.4;color:${NAVY};word-break:break-all;">
          <a href="${link}" style="color:${NAVY};text-decoration:underline;">${link}</a>
        </td>
      </tr></table>
    </td></tr>

    <tr><td align="center" style="padding:14px 28px 34px 28px;background:${CREAM};">
      <div style="font-family:${SANS};font-size:12px;line-height:1.5;color:#7A7461;">Link ini khusus untuk sesimu. Bagikan hanya ke orang yang kamu mau.<br/>Jangan lupa simpan fotonya ke HP ya.</div>
    </td></tr>

    <tr><td style="background:${YELLOW};padding:16px 22px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td align="left" style="font-family:${SANS};font-weight:800;font-size:14px;color:${NAVY};">@kelanacirebon_</td>
        <td align="right" style="font-family:${SANS};font-weight:800;font-size:14px;color:${NAVY};">WA 0852-8756-0280</td>
      </tr></table>
    </td></tr>
  </table>
</td></tr>
</table>
</body></html>`;

  const text = [
    `KELANA PHOTOBOOTH`,
    ``,
    `FOTOMU SUDAH SIAP!`,
    `Terima kasih sudah mampir ke Kelana Photobooth! Semua foto, live photo & GIF kamu bisa dilihat dan diunduh di:`,
    input.link,
    ``,
    `Link ini khusus untuk sesimu. Jangan lupa simpan fotonya ke HP ya.`,
    ``,
    `@kelanacirebon_ · WA 0852-8756-0280`,
  ].join('\n');

  return { html, text };
}

const detailRow = (label: string, value: string) =>
  `<tr><td style="padding:7px 0;white-space:nowrap;font-family:${SANS};font-size:15px;color:#7A7461;">${label}</td><td align="right" style="padding:7px 0 7px 16px;font-family:${SANS};font-size:15px;font-weight:800;color:${NAVY};">${escapeHtml(value).replace(/\n(\+[^\n]*)/g, '<br/><span style="font-weight:600;font-size:14px;">$1</span>').replace(/\n/g, '<br/>')}</td></tr>`;

/** Same words as the POS. */
const voucherTitle = (index: number, count: number) => (count > 1 ? `Voucher sesi ke-${index + 1}` : 'Voucher sesi foto');

export interface VoucherEmailInput {
  subject: string;
  name: string;
  event: string;
  /** Day and time of arrival, ready to show. */
  when: string;
  items: string;
  total: string;
  orderCode: string;
  /** Voucher codes with the content id of their QR picture. */
  vouchers: { code: string; cid: string; extra: number }[];
  /** The guest's order page. */
  link: string;
  headerUrl: string;
}

/** "Your pre-order is paid" email with the booth vouchers. Same look as the other emails. */
export function renderVoucherEmail(input: VoucherEmailInput): { html: string; text: string } {
  const link = escapeHtml(input.link);
  const header = escapeHtml(input.headerUrl);
  const tickets = input.vouchers
    .map(
      (v, i) => `
    <tr><td align="center" style="padding:10px 28px;background:${CREAM};">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:340px;background:${SAND};border-radius:16px;"><tr><td align="center" style="padding:18px;">
        <div style="font-family:${SANS};font-weight:800;font-size:15px;color:${NAVY};padding-bottom:12px;">${voucherTitle(i, input.vouchers.length)}${v.extra ? `<br/><span style="font-weight:600;font-size:14px;">Termasuk ${v.extra} cetak ekstra</span>` : ''}</div>
        <img src="cid:${v.cid}" width="220" height="220" alt="QR voucher ${escapeHtml(v.code)}" style="display:block;width:220px;height:220px;border:0;background:#FFFFFF;"/>
        <div style="font-family:${SANS};font-size:13px;color:${NAVY};padding-top:12px;">Kode voucher</div>
        <div style="font-family:${SANS};font-weight:900;font-size:26px;letter-spacing:1px;color:${NAVY};">${escapeHtml(v.code)}</div>
      </td></tr></table>
    </td></tr>`,
    )
    .join('');

  const html = `<!doctype html>
<html lang="id"><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<meta name="color-scheme" content="light only"/>
<meta name="supported-color-schemes" content="light only"/>
<title>${escapeHtml(input.subject)}</title>
</head>
<body style="margin:0;padding:0;background:${YELLOW};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${YELLOW};">Scan vouchernya di booth untuk mulai foto.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${YELLOW};">
<tr><td align="center" style="padding:0;">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:${CREAM};">
    <tr><td style="padding:0;line-height:0;font-size:0;background:${YELLOW};">
      <img src="${header}" width="600" alt="Kelana Photobooth" style="display:block;width:100%;max-width:600px;height:auto;border:0;"/>
    </td></tr>

    <tr><td style="padding:34px 28px 8px 28px;background:${CREAM};">
      <div style="font-family:${SANS};font-weight:900;font-size:36px;line-height:1.05;color:${NAVY};letter-spacing:-0.5px;margin:0;">PESANANMU LUNAS!</div>
    </td></tr>
    <tr><td style="padding:14px 28px 6px 28px;background:${CREAM};font-family:${SANS};font-size:16px;line-height:1.55;color:${INK};">
      Halo ${escapeHtml(input.name)}, ini voucher fotomu. Tiap voucher dipakai sekali, scan di booth untuk mulai. Hanya berlaku di <b>${escapeHtml(input.event)}</b>.
    </td></tr>
    <tr><td style="padding:10px 28px 12px 28px;background:${CREAM};">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${detailRow('Event', input.event)}${detailRow('Datang', input.when)}${detailRow('Pesanan', input.items)}${detailRow('Total', input.total)}${detailRow('Nomor pesanan', input.orderCode)}</table>
    </td></tr>${tickets}
    <tr><td align="center" style="padding:16px 28px 34px 28px;background:${CREAM};font-family:${SANS};font-size:14px;line-height:1.5;color:${INK};">
      QR tidak muncul? <a href="${link}" style="color:${NAVY};font-weight:800;">Buka halaman pesananmu</a>.<br/>Jangan bagikan voucher ini ke orang lain.
    </td></tr>

    <tr><td style="background:${YELLOW};padding:16px 22px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td align="left" style="font-family:${SANS};font-weight:800;font-size:14px;color:${NAVY};">@kelanacirebon_</td>
        <td align="right" style="font-family:${SANS};font-weight:800;font-size:14px;color:${NAVY};">WA 0852-8756-0280</td>
      </tr></table>
    </td></tr>
  </table>
</td></tr>
</table>
</body></html>`;

  const text = [
    `KELANA PHOTOBOOTH`,
    ``,
    `Halo ${input.name}, pesananmu sudah lunas.`,
    `Event: ${input.event}`,
    `Datang: ${input.when}`,
    `Pesanan: ${input.items.replace(/\n/g, '\n  ')}`,
    `Total: ${input.total}`,
    `Nomor pesanan: ${input.orderCode}`,
    ``,
    `Voucher (tiap kode dipakai sekali, hanya di ${input.event}):`,
    ...input.vouchers.map((v, i) => `${voucherTitle(i, input.vouchers.length)}: ${v.code}${v.extra ? ` (termasuk ${v.extra} cetak ekstra)` : ''}`),
    ``,
    `Lihat QR-nya: ${input.link}`,
    ``,
    `@kelanacirebon_ · WA 0852-8756-0280`,
  ].join('\n');

  return { html, text };
}

export type OrderEmailInput = Omit<VoucherEmailInput, 'vouchers' | 'name'> & {
  /** Until when the time is held, ready to show. */
  holdUntil: string;
};

interface Notice {
  headline: string;
  preheader: string;
  /** Plain text; *stars* make a part bold. */
  intro: string;
  rows: [label: string, value: string][];
  button: string;
  foot: string[];
}

/** One message, the order's details and one button. */
function renderNotice(input: Pick<OrderEmailInput, 'subject' | 'link' | 'headerUrl'>, notice: Notice): { html: string; text: string } {
  const link = escapeHtml(input.link);
  const header = escapeHtml(input.headerUrl);

  const html = `<!doctype html>
<html lang="id"><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<meta name="color-scheme" content="light only"/>
<meta name="supported-color-schemes" content="light only"/>
<title>${escapeHtml(input.subject)}</title>
</head>
<body style="margin:0;padding:0;background:${YELLOW};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${YELLOW};">${escapeHtml(notice.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${YELLOW};">
<tr><td align="center" style="padding:0;">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:${CREAM};">
    <tr><td style="padding:0;line-height:0;font-size:0;background:${YELLOW};">
      <img src="${header}" width="600" alt="Kelana Photobooth" style="display:block;width:100%;max-width:600px;height:auto;border:0;"/>
    </td></tr>

    <tr><td style="padding:34px 28px 8px 28px;background:${CREAM};">
      <div style="font-family:${SANS};font-weight:900;font-size:36px;line-height:1.05;color:${NAVY};letter-spacing:-0.5px;margin:0;">${escapeHtml(notice.headline.toUpperCase())}</div>
    </td></tr>
    <tr><td style="padding:14px 28px 6px 28px;background:${CREAM};font-family:${SANS};font-size:16px;line-height:1.55;color:${INK};">
      ${escapeHtml(notice.intro).replace(/\*([^*]+)\*/g, '<b>$1</b>')}
    </td></tr>
    <tr><td style="padding:10px 28px 12px 28px;background:${CREAM};">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${notice.rows.map(([label, value]) => detailRow(label, value)).join('')}</table>
    </td></tr>
    <tr><td align="center" style="padding:16px 28px 12px 28px;background:${CREAM};">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
        <td align="center" bgcolor="${NAVY}" style="background:${NAVY};border-radius:14px;">
          <a href="${link}" style="display:inline-block;padding:15px 30px;font-family:${SANS};font-weight:800;font-size:16px;color:${YELLOW};text-decoration:none;border-radius:14px;">${escapeHtml(notice.button)}</a>
        </td>
      </tr></table>
    </td></tr>
    <tr><td align="center" style="padding:6px 28px 34px 28px;background:${CREAM};font-family:${SANS};font-size:14px;line-height:1.5;color:${INK};">
      ${notice.foot.map(escapeHtml).join('<br/>')}
    </td></tr>

    <tr><td style="background:${YELLOW};padding:16px 22px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td align="left" style="font-family:${SANS};font-weight:800;font-size:14px;color:${NAVY};">@kelanacirebon_</td>
        <td align="right" style="font-family:${SANS};font-weight:800;font-size:14px;color:${NAVY};">WA 0852-8756-0280</td>
      </tr></table>
    </td></tr>
  </table>
</td></tr>
</table>
</body></html>`;

  const text = [
    `KELANA PHOTOBOOTH`,
    ``,
    notice.headline,
    notice.intro.replace(/\*/g, ''),
    ``,
    ...notice.rows.map(([label, value]) => `${label}: ${value}`),
    ``,
    `${notice.button}: ${input.link}`,
    ``,
    ...notice.foot,
    ``,
    `@kelanacirebon_ · WA 0852-8756-0280`,
  ].join('\n');

  return { html, text };
}

const orderRows = (input: Omit<OrderEmailInput, 'holdUntil'>): Notice['rows'] => [
  ['Event', input.event],
  ['Datang', input.when],
  ['Pesanan', input.items],
  ['Total', input.total],
  ['Nomor pesanan', input.orderCode],
];

/**
 * "We have your order" email with the link to follow it. Sent before any
 * payment, to an address nobody has checked, so it repeats nothing the sender typed.
 */
export const renderOrderEmail = (input: OrderEmailInput) =>
  renderNotice(input, {
    headline: 'Pesananmu sudah masuk',
    preheader: 'Pantau status pesananmu lewat link ini.',
    intro: `Pantau status pesananmu lewat tombol di bawah. Kalau belum bayar, selesaikan sebelum jam *${input.holdUntil} WIB* supaya jamnya tidak diambil orang lain.`,
    rows: orderRows(input),
    button: 'Lihat pesananku',
    foot: ['Voucher foto muncul di halaman itu dan dikirim ke email ini setelah lunas.', 'Merasa tidak memesan? Abaikan saja email ini.'],
  });

/** To the admins: a guest sent proof of payment, and someone has to check the money. */
export const renderCheckEmail = (input: Omit<OrderEmailInput, 'holdUntil'> & { name: string }) =>
  renderNotice(input, {
    headline: 'Ada PO yang perlu dicek',
    preheader: 'Tamu sudah mengirim bukti bayar.',
    intro: 'Tamu sudah mengirim bukti bayar. Pastikan uangnya benar-benar masuk di notifikasi QRIS, lalu konfirmasi di POS. Voucher tamu baru keluar setelah dikonfirmasi.',
    rows: [['Nama', input.name.replace(/\s+/g, ' ')], ...orderRows(input)],
    button: 'Cek di POS',
    foot: ['Email ini dikirim ke semua admin Kelana yang aktif.'],
  });
