const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {sendVisitEmail} = require('../lib/visit-email.mjs');
const {plans, quote, choices} = require('../assets/counter/pricing.mjs');

const config = {apiKey:'fake-key', requestId:'private-doc-id'};
const contact = {
  business:'Market <script> & Sons', person:'Jamie "J" Doe', email:'shop@example.org',
  phone:'(212) 555-0100', salesInterest:{note:'private browsing data'},
};
const booking = {
  ...contact, address:'15 MAIN ST, YONKERS, NY, 10701', enteredAddress:'untrusted address',
  slot:'2026-12-15T18:00', timeZone:'America/New_York', monthlyCardVolumeRange:'20to30',
};
function pricing(cents) {
  return {...contact, monthlyCardVolumeCents:cents, offers:choices(cents).map(name => quote(cents, name, false))};
}

async function capture(kind, record, audience, requestId = config.requestId) {
  const calls = [];
  await sendVisitEmail(kind, record, audience, {...config, requestId, fetchImpl:async (url, init) => {
    calls.push({url, ...init, body:JSON.parse(init.body)});
    return {ok:true};
  }});
  assert.equal(calls.length, 1);
  return calls[0];
}

test('each Resend delivery has one recipient, the inline website mark and a retry key scoped to kind, audience and document', async () => {
  const keys = new Set();
  for (const [kind, record] of [['booking', booking], ['pricing', pricing(1234500)]]) {
    for (const audience of ['merchant', 'sales']) {
      const {url, method, signal, headers, redirect, body} = await capture(kind, record, audience);
      assert.equal(url, 'https://api.resend.com/emails');
      assert.equal(method, 'POST');
      assert.equal(redirect, 'error');
      assert.ok(signal instanceof AbortSignal);
      assert.equal(headers.Authorization, 'Bearer fake-key');
      assert.equal(headers['Content-Type'], 'application/json');
      const key = headers['Idempotency-Key'];
      assert.ok(key && !key.includes(config.requestId));
      assert.equal(key, (await capture(kind, record, audience)).headers['Idempotency-Key']);
      assert.notEqual(key, (await capture(kind, record, audience, 'other-doc')).headers['Idempotency-Key']);
      keys.add(key);
      assert.deepEqual(body.to, [audience === 'sales' ? 'sales@sleetsystems.com' : contact.email]);
      assert.equal(body.from, 'Sleet Systems Website <noreply@sleetsystems.com>');
      assert.ok(!body.cc && !body.bcc && !body.reply_to);
      assert.match(body.subject, /SleetPOS/);
      assert.doesNotMatch(body.subject, /MAIN|Market|Jamie|shop@|555/);
      assert.match(body.html, /Powered by Sleet Systems/);
      assert.match(body.html, /src="cid:sleet-mark"/);
      assert.equal(body.attachments.length, audience==='sales'?1:kind==='booking'?2:3);
      assert.equal(body.attachments[0].content_id, 'sleet-mark');
      assert.deepEqual(Buffer.from(body.attachments[0].content, 'base64'), readFileSync('assets/sleet-mark.png'));
      for (const part of [body.text, body.html]) {
        const content = kind==='pricing' && audience==='merchant' ? part.replace('https://www.sleetpos.com/book/','') : part;
        assert.doesNotMatch(content, /https?:|@import|private browsing|private-doc-id|fake-key|untrusted address/i);
        if (audience === 'merchant') assert.doesNotMatch(part, /Jamie|Market|shop@|555-0100|12,345|29,999/);
        else {
          for (const field of ['Market', 'Jamie', contact.email, contact.phone, 'Estimated monthly card volume']) assert.ok(part.includes(field));
        }
      }
      if (audience === 'sales') {
        assert.match(body.html, /Market &lt;script&gt; &amp; Sons/);
        assert.doesNotMatch(body.html, /<script>/);
      }
    }
  }
  assert.equal(keys.size, 4);
});

test('pricing confirmations show only the applicable site options, ownership, add-on and terms', async () => {
  for (const [cents, expected] of [
    [1999999, ['purchase']], [2000000, ['review', 'purchase']],
    [2999999, ['review', 'purchase']], [3999999, ['review', 'purchase']],
    [4000000, ['placement', 'purchase']],
  ]) {
    const record = pricing(cents);
    record.offers[0].price = 123456;
    record.offers[0].description = 'unsafe message';
    const {body} = await capture('pricing', record, 'merchant');
    for (const part of [body.text, body.html]) {
      for (const [name, plan] of Object.entries(plans)) {
        const message = name === 'review' && cents >= 3000000 ? 'Unlock preferred hardware pricing.' : plan.description;
        assert.equal(part.includes(message), expected.includes(name));
      }
      assert.match(part, /\$899/);
      assert.match(part, /card terminal, barcode scanner, receipt printer and cash drawer/);
      assert.match(part, /label printer is \$90 extra/);
      assert.match(part, /No monthly POS software fees as long as you process cards with us and your reported volume is accurate\. Processing fees and offer terms apply\. Placement is subject to approval\./);
      assert.match(part, /914-924-2638/);
      assert.doesNotMatch(part, /unsafe message|123456|123,456|19,999|20,000|39,999|40,000/);
      assert.equal(part.replace(/<[^>]*>/g,'').includes('$0 upfront'), cents >= 4000000);
    }
  }
  const {body} = await capture('pricing', pricing(3000010), 'sales');
  assert.match(body.text, /\$30,000\.10/);
  assert.match(body.text, /Custom quote/);
  assert.match(body.text, /Buy & own/);
  for (const part of [body.text, body.html]) assert.match(part, /\$899/);
});

test('preferred hardware pricing is a custom purchase quote only for $30,000 to under $40,000', async () => {
  for (const [cents, preferred] of [[2999999,false], [3000000,true], [3999999,true], [4000000,false]]) {
    const record = pricing(cents);
    for (const audience of ['merchant', 'sales']) {
      const {body} = await capture('pricing', record, audience);
      for (const part of [body.text, body.html]) {
        assert.equal(part.includes('Unlock preferred hardware pricing.'), preferred);
        assert.equal(part.includes('Your processing volume may qualify you for a lower purchase price. The equipment is yours to keep.'), preferred);
        assert.equal(part.includes(plans.review.description), cents < 3000000);
        assert.equal(part.includes('Custom quote'), cents < 4000000);
        assert.equal(part.includes(plans.placement.description), cents >= 4000000);
        assert.ok(part.includes(plans.purchase.description));
        assert.match(part, /\$899/);
        assert.match(part, /label printer is \$90 extra/);
      }
    }
    if (preferred) {
      assert.deepEqual(choices(cents), ['review', 'purchase']);
      for (const printer of [false, true]) {
        const offer = quote(cents, 'review', printer);
        assert.equal(offer.price, null);
        const {body} = await capture('booking', {...booking, offer}, 'sales');
        assert.match(body.text, /Unlock preferred hardware pricing\./);
        assert.equal(body.text.includes('separate $90 label printer purchase'), printer);
      }
    }
  }
});

test('confirmed visits retain New York wall time in winter and summer, with the matched address only', async () => {
  for (const [slot, when] of [
    ['2026-12-15T18:00', 'Tuesday, December 15, 2026 at 6:00 PM New York time'],
    ['2027-07-01T07:00', 'Thursday, July 1, 2027 at 7:00 AM New York time'],
  ]) {
    for (const audience of ['sales', 'merchant']) {
      const {body} = await capture('booking', {...booking, slot}, audience);
      for (const part of [body.text, body.html]) {
        const readable=part.replace(/<br>/g,' at ').replace(/<[^>]*>/g,'').replace(/\s+/g,' ');
        assert.ok(readable.includes(when));
        assert.ok(part.includes(booking.address));
        if (audience === 'sales') assert.match(part, /\$20,000 – \$29,999/);
        else {
          assert.match(part, /confirmed/);
          assert.match(part, /914-924-2638/);
          assert.doesNotMatch(part, /volume|pricing|\$/i);
        }
      }
    }
  }
});

test('sales sees the selected plan and printer in a quoted booking while the merchant sees only the appointment', async () => {
  for (const [name, cents, cost] of [['purchase', 1000000, '$989'], ['placement', 4200000, '$90 upfront'], ['review', 2100000, 'By volume']]) {
    const record = {...booking, monthlyCardVolumeRange:undefined, offer:quote(cents, name, true)};
    const {body} = await capture('booking', record, 'sales');
    assert.ok(body.text.includes(plans[name].description));
    assert.ok(body.text.includes(cost));
    if (name==='placement') assert.match(body.text, /\$90 buys only the label printer, which you keep/);
    else assert.match(body.text, /separate \$90 label printer purchase/);
    assert.ok(body.text.includes('$' + (cents / 100).toLocaleString('en-US')));
    const merchant = await capture('booking', record, 'merchant');
    assert.doesNotMatch(merchant.body.text + merchant.body.html, /volume|printer|\$/i);
    const withoutPrinter = await capture('booking', {...record, offer:quote(cents, name, false)}, 'sales');
    assert.match(withoutPrinter.body.text, /Label printer\nNot selected/);
    assert.doesNotMatch(withoutPrinter.body.text, /\$90/);
  }
});

test('malformed requests do not send and provider failures only return a generic error', async () => {
  const error = {message:'Visit email unavailable'};
  let calls = 0;
  const fetchImpl = async () => { calls++; return {ok:true}; };
  for (const [kind, audience, changes, options] of [
    ['check', 'merchant'], ['booking', 'other'], ['booking', 'merchant', {address:''}],
    ['booking', 'merchant', {slot:'2026-02-31T08:00'}], ['booking', 'merchant', {slot:'bad time'}],
    ['booking', 'merchant', {email:'shop@example.org,other@example.org'}],
    ['booking', 'merchant', {email:'shop@example.org\r\nBcc: someone@example.org'}],
    ['booking', 'sales', {}, {apiKey:''}], ['booking', 'merchant', {}, {requestId:''}],
  ]) {
    await assert.rejects(sendVisitEmail(kind, {...booking, ...changes}, audience, {...config, ...options, fetchImpl}), error);
  }
  assert.equal(calls, 0);
  for (const failure of [
    async () => ({ok:false, status:429}),
    async () => { throw Error(contact.email + config.apiKey); },
    async () => { throw new DOMException(booking.address, 'TimeoutError'); },
  ]) {
    await assert.rejects(sendVisitEmail('booking', booking, 'merchant', {...config, fetchImpl:failure}), error);
  }
});

test('placement covers every supplied item and excludes hardware the merchant buys', async () => {
  const rule = 'Return all placement equipment within two weeks after service ends';
  const faq = readFileSync('product/index.html', 'utf8').split('id="faq"')[1].split('</section>')[0];
  const leaving = faq.split('What happens if I stop processing with you?</summary>')[1].split('</details>')[0];
  assert.ok(leaving.includes(rule + ' to avoid equipment fees.'));
  assert.match(leaving, /POS system, card terminal, barcode scanner, receipt printer and cash drawer/);
  assert.match(leaving, /You keep any hardware you purchased, including the optional \$90 label printer/);
  assert.doesNotMatch(faq, /return the POS system and payment terminal/i);
  assert.ok(faq.includes(plans.placement.description));
  assert.ok(plans.placement.description.includes(rule));
  for (const audience of ['merchant', 'sales']) {
    const {body} = await capture('pricing', pricing(4000000), audience);
    for (const part of [body.text, body.html]) {
      assert.ok(part.includes(rule));
      assert.match(part, /label printer is \$90 extra and yours to keep/);
    }
  }
});
