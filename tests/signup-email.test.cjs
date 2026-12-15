const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {sendSignupCode} = require('../lib/signup-email.mjs');

const email = 'shop@example.com';
const code = '001927';
const config = {apiKey: 'fake-key', requestId: 'unit-test-delivery'};

async function capture(sender = sendSignupCode, requestId = config.requestId) {
  const calls = [];
  await sender(email, code, {...config, requestId, fetchImpl: async (url, init) => {
    calls.push({url, ...init, body: JSON.parse(init.body)});
    return {ok:true};
  }});
  assert.equal(calls.length, 1);
  return calls[0];
}

test('verification email is one private, time-bounded message with copyable text and inline branding', async () => {
  const {url, method, body, headers, redirect, signal} = await capture();
  assert.equal(url, 'https://api.resend.com/emails');
  assert.equal(method, 'POST');
  assert.equal(redirect, 'error');
  assert.ok(signal instanceof AbortSignal);
  assert.equal(headers.Authorization, 'Bearer fake-key');
  assert.equal(headers['Content-Type'], 'application/json');
  assert.equal(body.from, 'Sleet Systems Website <noreply@sleetsystems.com>');
  assert.deepEqual(body.to, [email]);
  assert.ok(!body.cc && !body.bcc);
  assert.ok(!body.subject.includes(code));
  assert.match(body.subject, /SleetPOS/);
  for (const part of [body.text, body.html]) {
    assert.equal(part.split(code).length, 2);
    assert.match(part, /10 minutes/);
    assert.match(part, /ignore this email/);
    assert.doesNotMatch(part, /https?:|@import|shop@example|fake-key|unit-test-delivery/i);
  }
  assert.match(body.html, />001927<\/p>/);
  assert.match(body.text, /\n001927\n/);
  assert.match(body.html, /src="cid:sleet-mark"/);
  assert.match(body.html, /Powered by Sleet Systems/);
  assert.equal(body.attachments.length, 1);
  assert.equal(body.attachments[0].content_id, 'sleet-mark');
  assert.deepEqual(Buffer.from(body.attachments[0].content, 'base64'), readFileSync('assets/sleet-mark.png'));
});

test('missing static assets leave a readable verification message with no broken image', async () => {
  // A data URL module has no relative file base, simulating a missing bundle asset.
  const source = readFileSync('lib/signup-email.mjs', 'base64');
  const fallback = await import('data:text/javascript;base64,' + source);
  const {body} = await capture(fallback.sendSignupCode);
  assert.ok(!body.attachments);
  assert.doesNotMatch(body.html, /<img|cid:/);
  assert.ok(body.html.includes(code) && body.html.includes('SleetPOS'));
});

test('the same delivery uses the same idempotency key and a resend gets another', async () => {
  const key = async id => (await capture(sendSignupCode, id)).headers['Idempotency-Key'];
  const first = await key(config.requestId);
  assert.ok(first && !first.includes(config.requestId));
  assert.equal(first, await key(config.requestId));
  assert.notEqual(first, await key('new-delivery'));
});

test('provider errors and timeouts never expose the address, code or token', async () => {
  for (const fetchImpl of [
    async () => ({ok:false, status:429}),
    async () => { throw Error(email + code + config.apiKey); },
    async () => { throw new DOMException(code, 'TimeoutError'); },
  ]) {
    await assert.rejects(sendSignupCode(email, code, {...config, fetchImpl}), {
      message: 'Verification email unavailable',
    });
  }
});

test('refuses invalid codes, multiple recipients and missing configuration before delivery', async () => {
  let count = 0;
  const fetchImpl = async () => { count++; return {ok:true}; };
  for (const [to, value, options] of [
    [email, '12345'], [email, '12345x'], [email, 123456],
    [email + ',extra@example.com', code], [email + '\r\nBcc: extra@example.com', code],
    [email, code, {apiKey:''}], [email, code, {requestId:''}],
  ]) {
    await assert.rejects(sendSignupCode(to, value, {...config, ...options, fetchImpl}), /Verification email unavailable/);
  }
  assert.equal(count, 0);
});
