import {readFileSync} from 'node:fs';
import {choices, labelPrinterNote, offerDetails, quote} from '../assets/counter/pricing.mjs';

const book = 'https://www.sleetpos.com/book/';
const phone = '914-924-2638';
const ink = '#0c2235';
const muted = '#475e70';
const font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const table = 'role="presentation" border="0" cellspacing="0" cellpadding="0"';
const escape = value => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  .replaceAll('"','&quot;').replaceAll("'",'&#39;');

// Never use public form input in headers, links, styles or image references.
// Allow a short display name only. Fall back to neutral copy for anything else.
export function names(record) {
  const person = typeof record.person === 'string' ? record.person.normalize('NFC').trim() : '';
  const store = typeof record.business === 'string' ? record.business.normalize('NFC').trim() : '';
  const first = person.split(' ')[0];
  return {
    name: person.length <= 64 && first.length <= 18 &&
      /^[\p{L}][\p{L}\p{M}'’ -]*$/u.test(person) ? first : '',
    store: store.length <= 42 && /\p{L}/u.test(store) && store.replace(/\D/g,'').length <= 4 &&
      /^[\p{L}0-9][\p{L}\p{M}0-9 &'’\-]*$/u.test(store) ? store : '',
  };
}

// The emails are self-contained. If an asset is unavailable, send the complete
// live text anyway. The register only moves once and rests on the first pose.
function asset(file, id) {
  try {
    return {filename:file.pathname.split('/').at(-1), content_id:id,
      content:readFileSync(file,'base64')};
  } catch { return null; }
}
const still = asset(new URL('../assets/store/register-email.jpg',import.meta.url),'register-still');
const spin = asset(new URL('../assets/store/register-email.gif',import.meta.url),'register-spin');
const storefront = asset(new URL('../assets/store/visit-email.jpg',import.meta.url),'store-visit');

function hero(booking, attachments) {
  const picture = booking ? storefront : spin || still;
  if (!picture) return '';
  attachments.push(picture);
  const alt = booking ? 'A neighborhood market with the SleetPOS location pin' : 'The dual-screen SleetPOS register on a marble counter';
  const motion = !booking && picture === spin && still;
  let image = '<img src="cid:'+picture.content_id+'" alt="'+alt+'" width="600" class="scene'+(motion?' motion':'')+'" style="display:block;width:100%;max-width:100%;height:auto;border:0">';
  if (motion) {
    attachments.push(still);
    image += '<!--[if !mso]><!--><img class="still" src="cid:register-still" alt="" width="600" style="display:none;width:100%;max-width:100%;height:auto;max-height:0;overflow:hidden;mso-hide:all;border:0"><!--<![endif]-->';
  }
  return '<tr><td style="font-size:14px;color:'+muted+';background:#e0eef5">'+image+'</td></tr>';
}

function title(content) {
  return `<h1 style="margin:0;font-family:${font};font-size:40px;font-weight:650;line-height:1.07;letter-spacing:-1.7px;color:${ink};text-wrap:balance;overflow-wrap:anywhere">${content}</h1>`;
}
function call(label) {
  return `<a href="tel:+19149242638" style="color:${ink};font-weight:600;text-decoration:underline;white-space:nowrap">${label}</a>`;
}

function pricing(record, {name,store}, {hardware,terms}) {
  const cents = record.monthlyCardVolumeCents;
  const options = choices(cents).map(choice => {
    const offer = quote(cents,choice,false);
    if (!offer) throw Error('Invalid estimate');
    const price = offer.price === null ? 'By volume' : '$' + offer.price;
    const suffix = choice === 'placement' ? ' upfront' : '';
    return {...offerDetails(offer),price,suffix};
  });
  const heading = store ? 'Picture this at ' + store + '.' : 'Meet your new checkout.';
  const introduction = name ? hardware.replace(/^The setup/,name+', your setup') : hardware;
  const question = options.length === 1 ? 'Ask if you qualify for placement with no upfront cost. Sleet owns the five-piece setup.' : 'Questions about your options?';
  const text = [heading, 'Book a visit\n'+book, introduction, ...options.map(o=>o.label+' · '+(o.headline || o.price+o.suffix)+'\n'+o.description),
    labelPrinterNote, question+' Call '+phone+'.',terms].join('\n\n');
  const columns = options.map(({label,headline,price,suffix,description},i)=>`
    <td valign="top" width="${100/options.length}%" class="plan" style="${options.length===1?'':i?'padding-left:5%;border-left:1px solid #d3e0e9':'padding-right:5%'}">
      <div style="font-size:15px;line-height:21px;font-weight:600;color:${muted}">${escape(label)}</div>
      ${headline
        ? `<div style="font-size:22px;font-weight:650;line-height:1.17;letter-spacing:-.6px;margin:5px 0 8px;color:${ink};text-wrap:balance">${escape(headline)}</div>`
        : `<div class="amount" style="font-size:36px;font-weight:650;line-height:1.22;letter-spacing:-1.4px;margin:3px 0 7px;color:${ink}">${price}${suffix?'<span style="font-size:16px;letter-spacing:-.3px">'+suffix+'</span>':''}</div>`}
      <p style="margin:0;color:${muted};font-size:15px;line-height:1.45">${escape(description)}</p>
    </td>`).join('');
  const body = `<table ${table} width="100%" style="table-layout:fixed">
      <tr>
        <td class="offer-title" valign="middle" style="padding-right:12px">${title(escape(heading))}</td>
        <td class="book-cell" width="154" align="right" valign="middle">
          <table ${table} align="right" style="border-collapse:separate;border-spacing:0"><tr><td align="center" bgcolor="${ink}" style="border-radius:36px">
            <a class="book" href="${book}" style="display:block;background:${ink};border-radius:36px;white-space:nowrap;padding:15px 21px;font-size:16px;line-height:20px;font-weight:600;text-decoration:none;color:#ffffff">Book a visit<span class="arrow"> &nbsp; &#8594;</span></a>
          </td></tr></table>
        </td>
      </tr>
    </table>
    <p class="intro" style="margin:18px 0 24px;font-size:17px;line-height:1.5;color:${muted}">${escape(introduction)}</p>
    <table ${table} width="100%" style="table-layout:fixed;border-top:1px solid #d3e0e9"><tr><td style="padding:22px 0 18px">
      <table ${table} width="100%" style="table-layout:fixed"><tr>${columns}</tr></table>
    </td></tr></table>
    <p style="margin:0;font-size:14px;line-height:21px;color:${muted}">${labelPrinterNote}</p>
    <p style="margin:22px 0 0;border-top:1px solid #d3e0e9;padding-top:20px;color:${muted};font-size:14px;line-height:22px">${question} ${call(phone)}</p>`;
  return {text, body, preheader:'Your five-piece setup and hardware pricing, all in one place.', foot:terms};
}

function visit(record,{name,store},when) {
  // The reservation is a New York wall-clock label, already validated by displayTime.
  const date = new Date(record.slot+'Z');
  const format = settings => date.toLocaleString('en-US',{...settings,timeZone:'UTC'});
  const weekday = format({weekday:'long'});
  const heading = 'See you '+weekday+(name?', '+name:'')+(name?'!':'.');
  const preparation = 'Before your visit';
  const reminder = 'Please have any questions ready for your SleetPOS rep.';
  const topics = 'We can review your checkout setup and processing fees.';
  const change = 'Need a different time?';
  const text = ['Your store visit is confirmed.',heading,when,[store,record.address].filter(Boolean).join('\n'),
    preparation, reminder+' '+topics, change+' Call '+phone+'.'].join('\n\n');
  const body = `${title(escape(heading))}
    <table ${table} width="100%" bgcolor="#edf6fb" style="border-collapse:separate;border-spacing:0;border-radius:18px;margin:24px 0">
      <tr><td class="ticket" style="padding:23px 24px;background:#edf6fb;border-radius:18px">
        <table ${table} width="100%"><tr>
          <td width="66" class="calendar" valign="top" style="padding-right:18px">
            <table ${table} width="66" bgcolor="#ffffff" style="background:#fff;border-collapse:separate;border-spacing:0;border-radius:13px;box-shadow:0 2px 5px #d1dfea">
              <tr><td bgcolor="#066e9f" align="center" style="background:#066e9f;border-radius:12px 12px 0 0;padding:4px 0;color:#fff;font-size:14px;line-height:17px;font-weight:600">${format({month:'short'})}</td></tr>
              <tr><td align="center" style="padding:4px 0 6px;background:#fff;border-radius:0 0 13px 13px;color:${ink};font-size:32px;font-weight:600;line-height:36px;letter-spacing:-1px">${date.getUTCDate()}</td></tr>
            </table>
          </td>
          <td class="visit-date" valign="middle" style="color:${ink};font-size:17px;font-weight:600;line-height:1.32;letter-spacing:-.25px">
            ${weekday}, <span style="display:inline-block">${format({month:'long',day:'numeric',year:'numeric'})}</span><br>
            <span style="display:block;font-size:15px;letter-spacing:-.15px;font-weight:400;line-height:1.45;margin-top:4px">${format({hour:'numeric',minute:'2-digit'})} <span style="white-space:nowrap">New York time</span></span>
          </td>
        </tr></table>
        <div style="border-top:1px solid #cddfe8;margin-top:18px;padding-top:16px;font-size:16px;line-height:1.5;overflow-wrap:anywhere">
          <strong style="font-size:18px;color:${ink};letter-spacing:-.3px">${escape(store||'Your store')}</strong><br>
          <span class="store-address" style="color:${muted};font-size:14px">${escape(record.address)}</span>
        </div>
      </td></tr>
    </table>
    <h2 style="margin:0 0 6px;font-size:21px;font-weight:600;line-height:1.2;letter-spacing:-.55px;color:${ink}">${preparation}</h2>
    <p style="margin:0;font-size:16px;line-height:1.5;color:${muted}">${reminder} ${topics}</p>
    <table ${table} width="100%" style="margin-top:26px;border-top:1px solid #d3e0e9">
      <tr>
        <td valign="middle" class="change" style="padding:22px 8px 0 0;font-size:16px;line-height:1.3;font-weight:550;color:${ink}">${change}</td>
        <td align="right" style="padding-top:22px">
          <table ${table} align="right" style="border-collapse:separate;border-spacing:0"><tr><td align="center">
            <a class="call" href="tel:+19149242638" style="display:block;border:1px solid #c2d1db;border-radius:26px;padding:12px 19px;white-space:nowrap;font-size:15px;line-height:19px;color:${ink};font-weight:600;text-decoration:none">Call ${phone}</a>
          </td></tr></table>
        </td>
      </tr>
    </table>`;
  return {text,body,preheader:'Your visit time, location and how to prepare.'};
}

export function merchantMessage(kind,record,context) {
  const {subject,mark}=context;
  const booking=kind==='booking';
  const display=names(record);
  const attachments=mark?[mark]:[];
  const banner=hero(booking,attachments);
  const {text,body,preheader,foot}=booking ? visit(record,display,context.when) : pricing(record,display,context);
  const html=`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<title>${subject}</title>
<style>
body,table,td,p,a{-webkit-text-size-adjust:100%}
.offer-title h1{font-size:37px!important;letter-spacing:-1.6px!important}
@media only screen and (max-width:560px){
 .offer-title h1{font-size:30px!important;letter-spacing:-1.1px!important}
 .book-cell{width:136px!important}.book{padding:13px 15px!important;font-size:15px!important}
}
@media only screen and (max-width:520px){
 .outer{padding:14px 12px!important}
 .content{padding:24px 5% 26px!important}.mast{padding:17px 5%!important}
 h1{font-size:32px!important;letter-spacing:-1.25px!important}
 .amount{font-size:30px!important}.ticket{padding:18px!important}
 .change{font-size:14px!important}.call{font-size:14px!important;line-height:20px!important;padding:11px 14px!important}
}
@media only screen and (max-width:460px){
 .offer-title h1{font-size:26px!important;letter-spacing:-1px!important}
 .book-cell{width:112px!important}.book{padding:12px 16px!important;font-size:14px!important}
 .arrow{display:none!important}.offer-title{padding-right:8px!important}
}
@media only screen and (max-width:365px){
 .outer{padding:12px 9px!important}
 .content{padding:22px 12px 24px!important}.mast{padding:16px 12px!important}
 .call{padding:11px 10px!important}
 .offer-title h1{font-size:22px!important;letter-spacing:-.8px!important}
 .book-cell{width:100px!important}.book{padding:12px 11px!important;font-size:14px!important}
}
@media only screen and (max-width:420px){
 .plan{display:block!important;width:auto!important;padding:0!important;border-left:0!important}
 .plan+.plan{border-top:1px solid #d3e0e9!important;margin-top:16px!important;padding-top:16px!important}
 .status{font-size:12px!important}
 .ticket{padding:16px 14px!important}
 .calendar{padding-right:12px!important}
}
@media (prefers-reduced-motion:reduce){
 .scene.motion{display:none!important;max-height:0!important;overflow:hidden!important}
 .still{display:block!important;max-height:none!important}
}
</style>
</head>
<body style="margin:0;padding:0;background:#edf2f5;color:${ink};font-family:${font}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${preheader}</div>
<table ${table} width="100%" bgcolor="#edf2f5"><tr><td class="outer" align="center" style="padding:24px 12px">
<!--[if mso]><table role="presentation" width="600"><tr><td><![endif]-->
<table ${table} class="sheet" width="100%" bgcolor="#ffffff" style="max-width:600px;background:#fff;border-radius:22px;border-collapse:separate;border-spacing:0;overflow:hidden;table-layout:fixed;font-family:${font};color:${ink}">
  <tr><td class="mast" style="padding:21px 7%;background:#fff;border-radius:22px 22px 0 0">
    <table ${table} width="100%"><tr>
      ${mark?'<td width="31" style="padding-right:6px"><img src="cid:sleet-mark" alt="" width="31" height="36" style="display:block;border:0"></td>':''}
      <td style="font-size:23px;line-height:22px;letter-spacing:-1.2px;font-weight:500;white-space:nowrap">SleetPOS<br><span style="display:block;font-size:9px;line-height:13px;letter-spacing:.01px">Powered by Sleet Systems</span></td>
      <td class="status" align="right" style="font-size:14px;font-weight:550;line-height:18px;color:${booking?'#136953':muted}">${booking?'&#10003; Visit confirmed':'Hardware pricing'}</td>
    </tr></table>
  </td></tr>
  ${banner}
  <tr><td class="content" style="padding:34px 7% 36px;background:#fff;border-radius:0 0 22px 22px">${body}</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
${foot?`<table ${table} width="100%" style="max-width:550px"><tr><td align="center" style="padding:18px 6% 20px;font-size:12px;line-height:1.55;color:#536979">${foot}</td></tr></table>`:''}
</td></tr></table></body></html>`;
  return {subject,text,html,...(attachments.length?{attachments}:{})};
}
