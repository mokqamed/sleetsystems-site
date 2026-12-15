import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const subject = 'Verify your SleetPOS email';
const instructions = 'Enter this code to finish signing up for SleetPOS.';
const expiry = 'This code expires in 10 minutes.';
const notice = 'If you didn’t request this code, you can ignore this email.';

// Embed the website mark without a remote image request. The wordmark and
// instructions are live text even if the image is missing or disabled.
function inlineMark() {
  try {
    const content = readFileSync(new URL('../assets/sleet-mark.png', import.meta.url), 'base64');
    return {filename: 'sleet-mark.png', content_id: 'sleet-mark', content};
  } catch {
    return null;
  }
}
const mark = inlineMark();

function message(email, code) {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="format-detection" content="telephone=no">
<title>${subject}</title>
</head>
<body style="margin:0;background:#f3f6f8;color:#0c2132">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
<tr><td align="center" style="padding:24px 12px">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:480px;background:#ffffff;border-radius:20px">
  <tr><td style="padding:32px 7%;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif">
    <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
      ${mark ? '<td style="padding-right:7px"><img src="cid:sleet-mark" width="33" height="38" alt="" style="display:block"></td>' : ''}
      <td style="color:#0c2132;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;font-size:25px;line-height:26px;letter-spacing:-1px">SleetPOS<br>
        <span style="display:block;font-size:10px;line-height:13px;letter-spacing:0">Powered by Sleet Systems</span></td>
    </tr></table>
    <h1 style="margin:32px 0 10px;font-size:26px;line-height:32px;letter-spacing:-0.8px">Verify your email</h1>
    <p style="margin:0;font-size:16px;line-height:24px">${instructions}</p>
    <p dir="ltr" style="margin:22px 0 12px;padding:18px 0;background:#eaf6ff;color:#0c2132;border-radius:12px;text-align:center;font:bold 32px/40px 'Courier New',monospace;letter-spacing:5px;white-space:nowrap">${code}</p>
    <p style="margin:0;color:#506275;font-size:14px;line-height:22px">${expiry} Keep it private.</p>
    <p style="margin:28px 0 0;padding-top:18px;border-top:1px solid #dce3e8;color:#506275;font-size:14px;line-height:22px">${notice}</p>
  </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
  return {
    from: 'Sleet Systems Website <noreply@sleetsystems.com>',
    to: [email],
    subject,
    text: `${instructions}\n\n${code}\n\n${expiry} Keep it private.\n\n${notice}`,
    html,
    ...(mark && {attachments: [mark]}),
  };
}

export async function sendSignupCode(email, code, {apiKey, requestId, fetchImpl = globalThis.fetch} = {}) {
  try {
    if (typeof code !== 'string' || !/^\d{6}$/.test(code) ||
        typeof email !== 'string' || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) ||
        typeof apiKey !== 'string' || !apiKey.trim() || typeof requestId !== 'string' || !requestId.trim()) {
      throw new Error();
    }
    const key = createHash('sha256').update(requestId).digest('hex');
    const response = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + apiKey,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'signup-code/' + key,
      },
      body: JSON.stringify(message(email, code)),
      redirect: 'error',
      signal: AbortSignal.timeout(6000),
    });
    if (response.ok) return;
  } catch {
    // Never surface provider errors, recipient addresses or verification data.
  }
  throw new Error('Verification email unavailable');
}
