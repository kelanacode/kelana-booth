/**
 * Emails about POS pre-orders, in the look of the POS itself: navy top with the
 * logo, a white card with the priced items, gold voucher tickets.
 *
 * Same rules as emailTemplate.ts: table layout, inline styles, no web fonts, no
 * SVG or data: images, and every colour set explicitly.
 */
import { escapeHtml } from './emailTemplate';

const BLUE = '#2E4C66';
const CREAM = '#F7F0E4';
const GOLD = '#CFAD63';
const GOLD_DARK = '#8A6E30';
const GOLD_INK = '#2A2413';
const INK = '#2A2C24';
const MUTED = '#66614F';
const LINE = '#E3D8C4';
const WHITE = '#FFFFFF';
const SANS = "'Plus Jakarta Sans','Segoe UI',Helvetica,Arial,sans-serif";
const TABLE = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';

/** An item with its price. An add-on comes right below its session. */
export interface EmailItem {
  text: string;
  price: string;
  addon: boolean;
}
interface Base {
  subject: string;
  event: string;
  /** Day and time of arrival, ready to show. */
  when: string;
  items: EmailItem[];
  total: string;
  orderCode: string;
  link: string;
  logoUrl: string;
}
type Row = [label: string, value: string];

const font = (size: number, color: string, weight = 400) => `font-family:${SANS};font-size:${size}px;line-height:1.4;color:${color};font-weight:${weight};`;

const itemRow = (item: EmailItem, first: boolean) =>
  item.addon
    ? `<tr><td style="padding:0 0 12px 0;"><table ${TABLE}><tr><td style="border-left:3px solid ${GOLD};padding:0 0 0 12px;${font(14, INK)}">${escapeHtml(item.text)}</td></tr></table></td><td align="right" valign="top" style="padding:0 0 12px 12px;white-space:nowrap;${font(14, INK, 600)}">${escapeHtml(item.price)}</td></tr>`
    : `<tr><td style="padding:12px 0;${first ? '' : `border-top:1px solid ${LINE};`}${font(16, INK, 600)}">${escapeHtml(item.text)}</td><td align="right" valign="top" style="padding:12px 0 12px 12px;white-space:nowrap;${first ? '' : `border-top:1px solid ${LINE};`}${font(16, INK, 800)}">${escapeHtml(item.price)}</td></tr>`;

const factRow = ([label, value]: Row) =>
  `<tr><td valign="top" style="padding:10px 0;border-top:1px solid ${LINE};white-space:nowrap;${font(15, MUTED)}">${escapeHtml(label)}</td><td align="right" style="padding:10px 0 10px 16px;border-top:1px solid ${LINE};${font(15, INK, 800)}">${escapeHtml(value)}</td></tr>`;

const section = (content: string, padding = '0 20px 16px 20px') => `<tr><td style="padding:${padding};background:${CREAM};">${content}</td></tr>`;

const orderCard = (input: Base, totalLabel: string) =>
  section(`<table ${TABLE} width="100%" style="background:${WHITE};border-radius:16px;border-collapse:separate;"><tr><td style="padding:8px 20px 6px 20px;">
      <table ${TABLE} width="100%">${input.items.map((item, i) => itemRow(item, i === 0)).join('')}</table>
      <table ${TABLE} width="100%"><tr><td style="padding:14px 0;border-top:2px solid ${BLUE};${font(16, INK, 800)}">${totalLabel}</td><td align="right" style="padding:14px 0 14px 12px;border-top:2px solid ${BLUE};white-space:nowrap;${font(26, BLUE, 800)}">${escapeHtml(input.total)}</td></tr></table>
    </td></tr></table>`);

const factsBlock = (rows: Row[]) => section(`<table ${TABLE} width="100%">${rows.map(factRow).join('')}</table>`, '0 20px 12px 20px');

const button = (label: string, link: string) =>
  section(
    `<table ${TABLE} width="100%"><tr><td align="center" bgcolor="${BLUE}" style="background:${BLUE};border-radius:14px;"><a href="${escapeHtml(link)}" style="display:block;padding:17px 20px;text-decoration:none;border-radius:14px;${font(17, WHITE, 800)}">${escapeHtml(label)}</a></td></tr></table>`,
  );

const paragraph = (html: string) => section(`<div style="${font(16, INK)}line-height:1.5;">${html}</div>`, '22px 20px 16px 20px');

const page = (input: Base, head: { title: string; subtitle: string; preheader: string }, body: string, foot: string) => `<!doctype html>
<html lang="id"><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<meta name="color-scheme" content="light only"/>
<meta name="supported-color-schemes" content="light only"/>
<title>${escapeHtml(input.subject)}</title>
</head>
<body style="margin:0;padding:0;background:${CREAM};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${CREAM};">${escapeHtml(head.preheader)}</div>
<table ${TABLE} width="100%" style="background:${CREAM};">
<tr><td align="center" style="padding:0;">
  <table ${TABLE} width="520" style="width:100%;max-width:520px;background:${CREAM};">
    <tr><td bgcolor="${BLUE}" style="padding:24px 20px 22px 20px;background:${BLUE};">
      <img src="${escapeHtml(input.logoUrl)}" width="150" height="47" alt="Kelana" style="display:block;width:150px;height:47px;border:0;${font(22, WHITE, 800)}"/>
      <div style="padding-top:16px;${font(28, WHITE, 800)}line-height:1.2;">${escapeHtml(head.title)}</div>
      <div style="padding-top:6px;${font(16, '#D5E1EB')}">${escapeHtml(head.subtitle)}</div>
    </td></tr>
    ${body}
    <tr><td align="center" style="padding:4px 20px 26px 20px;background:${CREAM};${font(14, MUTED)}line-height:1.5;">${foot}</td></tr>
    <tr><td style="padding:16px 20px 26px 20px;background:${CREAM};border-top:1px solid ${LINE};">
      <table ${TABLE} width="100%"><tr>
        <td align="left" style="${font(14, BLUE, 800)}">@kelanacirebon_</td>
        <td align="right" style="${font(14, BLUE, 800)}">WA 0852-8756-0280</td>
      </tr></table>
    </td></tr>
  </table>
</td></tr>
</table>
</body></html>`;

const plain = (...parts: (string | string[])[]) => ['KELANA PHOTOBOOTH', '', ...parts.flat(), '', '@kelanacirebon_ · WA 0852-8756-0280'].join('\n');
const plainOrder = (input: Base, totalLabel: string) => [...input.items.map((i) => `${i.addon ? '  + ' : ''}${i.text}: ${i.price}`), `${totalLabel}: ${input.total}`];
const plainFacts = (rows: Row[]) => rows.map(([label, value]) => `${label}: ${value}`);
const facts = (input: Base): Row[] => [['Event', input.event], ['Datang', input.when], ['Nomor pesanan', input.orderCode]];

/** Same words as the POS. */
const voucherTitle = (index: number, count: number) => (count > 1 ? `Voucher sesi ke-${index + 1}` : 'Voucher sesi foto');

export interface EmailVoucher {
  code: string;
  /** Content id of the attached QR picture. */
  cid: string;
  extra: number;
}

const ticket = (v: EmailVoucher, title: string) =>
  section(`<table ${TABLE} align="center" width="100%" style="max-width:360px;margin:0 auto;background:${GOLD};border-radius:20px;border-collapse:separate;">
      <tr><td style="padding:18px 22px 14px 22px;"><table ${TABLE} width="100%"><tr><td style="${font(16, GOLD_INK, 800)}">${title}</td>${v.extra ? `<td align="right" style="${font(16, GOLD_INK, 800)}">+${v.extra} cetak ekstra</td>` : ''}</tr></table></td></tr>
      <tr><td align="center" style="padding:0 22px;"><table ${TABLE} width="100%" style="background:${WHITE};border-radius:14px;border-collapse:separate;"><tr><td align="center" style="padding:14px;"><img src="cid:${v.cid}" width="240" height="240" alt="QR voucher ${escapeHtml(v.code)}" style="display:block;width:100%;max-width:240px;height:auto;border:0;"/></td></tr></table></td></tr>
      <tr><td align="center" style="padding:14px 22px 16px 22px;"><div style="${font(13, GOLD_INK, 600)}">Kode voucher</div><div style="${font(32, GOLD_INK, 800)}line-height:1.2;letter-spacing:1px;white-space:nowrap;">${escapeHtml(v.code)}</div></td></tr>
      <tr><td align="center" style="padding:13px 12px 16px 12px;border-top:3px dashed ${GOLD_DARK};${font(15, GOLD_INK)}">Scan QR ini di kamera booth untuk mulai</td></tr>
    </table>`);

/** "Your pre-order is paid", with the booth vouchers. */
export function renderVoucherEmail(input: Base & { name: string; vouchers: EmailVoucher[]; /** The event has frames to choose from. */ pickFrame?: boolean }): { html: string; text: string } {
  const count = input.vouchers.length;
  return {
    html: page(
      input,
      { title: 'Pesananmu sudah lunas', subtitle: `Sampai ketemu ${input.when}`, preheader: 'Scan vouchernya di booth untuk mulai foto.' },
      paragraph(`Halo ${escapeHtml(input.name)}, ini voucher fotomu. Tiap voucher dipakai sekali dan hanya berlaku di <b>${escapeHtml(input.event)}</b>.`) +
        (input.pickFrame ? section(`<div style="${font(16, INK)}line-height:1.5;"><b>Pilih frame fotomu dulu, yuk.</b> Di booth kamu tinggal foto.</div>`, '0 20px 12px 20px') + button(count > 1 ? 'Pilih frame tiap sesi' : 'Pilih frame', input.link) : '') +
        input.vouchers.map((v, i) => ticket(v, voucherTitle(i, count))).join('') +
        section(`<div style="${font(18, INK, 800)}">Rincian pesanan</div>`, '10px 20px 10px 20px') +
        orderCard(input, 'Total lunas') +
        factsBlock(facts(input)),
      `QR tidak muncul? <a href="${escapeHtml(input.link)}" style="color:${BLUE};font-weight:800;">Buka halaman pesananmu</a>.<br/>Jangan bagikan voucher ini ke orang lain.`,
    ),
    text: plain(
      `Halo ${input.name}, pesananmu sudah lunas.`,
      '',
      input.pickFrame ? [`Pilih frame fotomu sebelum datang: ${input.link}`, ''] : [],
      plainOrder(input, 'Total lunas'),
      '',
      plainFacts(facts(input)),
      '',
      `Voucher (tiap kode dipakai sekali, hanya di ${input.event}):`,
      input.vouchers.map((v, i) => `${voucherTitle(i, count)}: ${v.code}${v.extra ? ` (termasuk ${v.extra} cetak ekstra)` : ''}`),
      '',
      `Lihat QR-nya: ${input.link}`,
    ),
  };
}

/**
 * "We have your order", with the link to follow it. Sent before any payment, to
 * an address nobody has checked, so it repeats nothing the sender typed.
 */
export function renderOrderEmail(input: Base & { /** Until when the time is held. */ holdUntil: string }): { html: string; text: string } {
  const foot = ['Voucher foto muncul di halaman itu dan dikirim ke email ini setelah lunas.', 'Merasa tidak memesan? Abaikan saja email ini.'];
  return {
    html: page(
      input,
      { title: 'Pesananmu sudah masuk', subtitle: `Jam foto disimpan sampai ${input.holdUntil} WIB`, preheader: 'Pantau status pesananmu lewat link ini.' },
      paragraph(`Kalau belum bayar, selesaikan sebelum jam <b>${escapeHtml(input.holdUntil)} WIB</b> supaya jamnya tidak diambil orang lain.`) +
        orderCard(input, 'Total bayar') +
        factsBlock(facts(input)) +
        button('Lihat pesananku', input.link),
      foot.join('<br/>'),
    ),
    text: plain(
      'Pesananmu sudah masuk',
      `Kalau belum bayar, selesaikan sebelum jam ${input.holdUntil} WIB supaya jamnya tidak diambil orang lain.`,
      '',
      plainOrder(input, 'Total bayar'),
      '',
      plainFacts(facts(input)),
      '',
      `Lihat pesananku: ${input.link}`,
      '',
      foot,
    ),
  };
}

/** To the admins: a guest sent proof of payment, and someone has to check the money. */
export function renderCheckEmail(input: Base & { name: string }): { html: string; text: string } {
  const rows: Row[] = [['Nama', input.name.replace(/\s+/g, ' ')], ...facts(input)];
  const foot = 'Email ini dikirim ke semua admin Kelana yang aktif.';
  return {
    html: page(
      input,
      { title: 'Ada PO yang perlu dicek', subtitle: 'Tamu sudah mengirim bukti bayar', preheader: 'Tamu sudah mengirim bukti bayar.' },
      paragraph('Pastikan uangnya benar-benar masuk di notifikasi QRIS, lalu konfirmasi di POS. Voucher tamu baru keluar setelah dikonfirmasi.') +
        orderCard(input, 'Uang yang harus masuk') +
        factsBlock(rows) +
        button('Cek di POS', input.link),
      foot,
    ),
    text: plain(
      'Ada PO yang perlu dicek',
      'Pastikan uangnya benar-benar masuk di notifikasi QRIS, lalu konfirmasi di POS. Voucher tamu baru keluar setelah dikonfirmasi.',
      '',
      plainOrder(input, 'Uang yang harus masuk'),
      '',
      plainFacts(rows),
      '',
      `Cek di POS: ${input.link}`,
      '',
      foot,
    ),
  };
}
