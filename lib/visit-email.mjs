import {merchantMessage} from './merchant-email.mjs';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {choices, labelPrinterNote, offerDetails, quote} from '../assets/counter/pricing.mjs';
import {contactEmail} from '../assets/counter/contact-inputs.mjs';
import {rangeLabel} from './volume.mjs';

const terms = 'No monthly POS software fees as long as you process cards with us and your reported volume is accurate. Processing fees and offer terms apply. Placement is subject to approval.';
const hardware = 'The setup includes a dual-screen POS system, card terminal, barcode scanner, receipt printer and cash drawer.';
const dollars = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD', trailingZeroDisplay:'stripIfInteger'});

function inlineMark() {
  try {
    const content = readFileSync(new URL('../assets/sleet-mark.png', import.meta.url), 'base64');
    return {filename:'sleet-mark.png', content_id:'sleet-mark', content};
  } catch {
    return null;
  }
}
const mark = inlineMark();

function displayTime(slot) {
  // The slot already holds New York wall time. Preserve the digits on any host, even across DST.
  if (typeof slot !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:00$/.test(slot)) throw new Error();
  const date = new Date(slot + 'Z');
  if (date.toISOString().slice(0, 16) !== slot) throw new Error();
  return date.toLocaleString('en-US', {dateStyle:'full', timeStyle:'short', timeZone:'UTC'}) + ' New York time';
}

function option({cents, choice, printer}) {
  // Only render prices and descriptions from the same rules used by the website.
  const offer = quote(cents, choice, printer);
  if (!offer) throw new Error();
  const {label, headline, description} = offerDetails(offer);
  const cost = offer.price === null ? 'By volume' : dollars.format(offer.price) + (choice === 'placement' ? ' upfront' : '');
  return [label, (headline || cost + '.') + ' ' + description];
}

function salesDetails(kind, record, when) {
  const booking = kind === 'booking';
  const rows = [];
  const notes = [];
  if (booking) rows.push(['When', when], ['Where', record.address]);
  const volume = booking && !record.offer ? rangeLabel(record.monthlyCardVolumeRange)
    : dollars.format((booking ? record.offer.cents : record.monthlyCardVolumeCents) / 100);
  if (!volume) throw new Error();
  rows.push(['Business', record.business], ['Contact', record.person], ['Phone', record.phone],
    ['Email', record.email], ['Estimated monthly card volume', volume]);
  if (booking && record.offer) {
    rows.push(option(record.offer));
    if (!record.offer.printer) rows.push(['Label printer', 'Not selected']);
  }
  if (!booking) {
    const cents = record.monthlyCardVolumeCents;
    for (const choice of choices(cents)) rows.push(option({cents, choice, printer:false}));
    notes.push(hardware + ' ' + labelPrinterNote, terms);
  }
  return {title:booking ? 'New store visit' : 'New pricing request', rows, notes};
}

function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function message(kind, record, audience) {
  const booking = kind === 'booking';
  if (booking && (typeof record.address !== 'string' || !record.address.trim() || /[\u0000-\u001f]/.test(record.address))) throw new Error();
  const when = booking ? displayTime(record.slot) : '';
  const from = 'Sleet Systems Website <noreply@sleetsystems.com>';
  if (audience === 'merchant') {
    const subject = 'SleetPOS · ' + (booking ? 'Your store visit is confirmed' : 'Your hardware pricing');
    return {from, to:[record.email], ...merchantMessage(kind, record, {subject, mark, terms, hardware, when})};
  }
  const {title, rows, notes} = salesDetails(kind, record, when);
  const subject = 'SleetPOS · ' + title;
  const text = [title, ...rows.map(([label, value]) => label + '\n' + value), ...notes].join('\n\n');
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${subject}</title>
</head>
<body style="margin:0;background:#f3f6f8;color:#0c2132">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
<tr><td align="center" style="padding:24px 12px">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:480px;background:#ffffff;border-radius:20px">
  <tr><td style="padding:32px 7%;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;overflow-wrap:anywhere">
    <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
      ${mark ? '<td style="padding-right:7px"><img src="cid:sleet-mark" width="33" height="38" alt="" style="display:block"></td>' : ''}
      <td style="color:#0c2132;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;font-size:25px;line-height:26px;letter-spacing:-1px">SleetPOS<br>
        <span style="display:block;font-size:10px;line-height:13px;letter-spacing:0">Powered by Sleet Systems</span></td>
    </tr></table>
    <h1 style="margin:32px 0 10px;font-size:26px;line-height:32px;letter-spacing:-0.8px">${title}</h1>
    ${rows.map(([label, value]) => `<p style="margin:16px 0 0;font-size:16px;line-height:24px;text-wrap:pretty">
      <strong style="display:block;color:#506275;font-size:14px">${escapeHtml(label)}</strong>${escapeHtml(value)}</p>`).join('')}
    ${notes.map(note => `<p style="margin:18px 0 0;color:#506275;font-size:14px;line-height:22px">${escapeHtml(note)}</p>`).join('')}
  </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
  return {
    from,
    to: ['sales@sleetsystems.com'],
    subject, text, html,
    ...(mark && {attachments:[mark]}),
  };
}

export async function sendVisitEmail(kind, record, audience, {apiKey, requestId, fetchImpl = globalThis.fetch} = {}) {
  try {
    if (!['pricing', 'booking'].includes(kind) || !['sales', 'merchant'].includes(audience) ||
        !contactEmail(record.email) ||
        typeof apiKey !== 'string' || !apiKey.trim() || typeof requestId !== 'string' || !requestId.trim()) {
      throw new Error();
    }
    const key = createHash('sha256').update(requestId).digest('hex');
    const response = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + apiKey,
        'Content-Type': 'application/json',
        'Idempotency-Key': kind + '/' + audience + '/' + key,
      },
      body: JSON.stringify(message(kind, record, audience)),
      redirect: 'error',
      signal: AbortSignal.timeout(6000),
    });
    if (response.ok) return;
  } catch {
    // Keep contact details, addresses, credentials and provider responses private.
  }
  throw new Error('Visit email unavailable');
}
