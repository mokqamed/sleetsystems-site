const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

// Execute the real handler with in-memory Firebase and email adapters. No credentials,
// real accounts, network requests, or sales emails are used by these tests.
async function signupApi(options = {}) {
  const effects = { users: [], lookups: [], codes: [], records: [], emails: [], rolledBack: [], errors: [] };
  const documents = new Map();
  const db = {
    collection(name) {
      return { doc: uid => ({
        path: name + '/' + uid,
        async set(record) {
          if (options.writeFails) throw Error('Database unavailable');
          effects.records.push({ name, uid, record });
        },
      }) };
    },
    async runTransaction(apply) {
      const writes = new Map();
      const get = async ref => ({ data: () => structuredClone(documents.get(ref.path)) });
      const result = await apply({
        get,
        getAll: (...refs) => Promise.all(refs.map(get)),
        set(ref, data) { writes.set(ref.path, structuredClone(data)); },
      });
      for (const [key, data] of writes) documents.set(key, data);
      return result;
    },
  };
  const context = vm.createContext({
    AbortSignal,
    console: { error: (...parts) => effects.errors.push(parts) },
    process: { env: {
      NODE_ENV: 'production',
      SIGNUP_VERIFICATION_SECRET: 'local-test-key-never-used-in-production',
      RESEND_API_KEY: 'test-only',
    } },
    fetch: async (_url, request) => {
      effects.emails.push(JSON.parse(request.body));
      return { ok: true };
    },
  });
  const mocks = {
    '../lib/signup-verification.mjs': require('../lib/signup-verification.mjs'),
    '../lib/signup-email.mjs': {
      async sendSignupCode(email, code) {
        if (options.sendFails) throw Error('Mail delivery failed');
        effects.codes.push({ email, code });
      },
    },
    '../lib/volume.mjs': require('../lib/volume.mjs'),
    '../assets/store/interest.mjs': require('../assets/store/interest.mjs'),
    'firebase-admin/app': {
      getApps: () => [{}], cert: x => x, initializeApp: () => {},
    },
    'firebase-admin/auth': {
      getAuth: () => ({
        async getUserByEmail(email) {
          effects.lookups.push(email);
          if (options.existing) return { uid: 'already-registered' };
          throw Object.assign(Error('Not found'), { code: 'auth/user-not-found' });
        },
        createUser: async user => { effects.users.push(user); return { uid: 'test-uid' }; },
        deleteUser: async uid => {
          if(options.rollbackFails) throw Error('Rollback failed');
          effects.rolledBack.push(uid);
        },
      }),
    },
    'firebase-admin/firestore': { getFirestore: () => db },
  };
  const source = new vm.SourceTextModule(readFileSync(join(__dirname, '../api/signup.js'), 'utf8'), { context });
  await source.link(name => {
    const values = mocks[name];
    assert.ok(values, `Unexpected import: ${name}`);
    return new vm.SyntheticModule(Object.keys(values), function () {
      for (const [key, value] of Object.entries(values)) this.setExport(key, value);
    }, { context });
  });
  await source.evaluate();
  async function post(body, overrides = {}) {
    const headers = { origin: 'https://www.sleetpos.com', 'content-type': 'application/json', ...overrides };
    const response = {
      headers: {},
      setHeader(key, value) { this.headers[key.toLowerCase()] = value; },
      status(code) { this.code = code; return this; },
      json(value) { this.body = value; return this; },
    };
    await source.namespace.default({ method: 'POST', body, headers }, response);
    assert.match(response.headers['cache-control'], /no-store/);
    return response;
  }
  async function challenge(email) {
    const sent = await post({ action: 'send-code', email });
    assert.equal(sent.code, 200);
    assert.equal(sent.body.code, undefined);
    assert.equal(sent.body.verificationToken, undefined);
    assert.equal(effects.codes.length, 1);
    const { code } = effects.codes[0];
    assert.match(code, /^\d{6}$/);
    return { action: 'verify-code', email, challengeId: sent.body.challengeId, code };
  }
  async function verify(email) {
    const verified = await post(await challenge(email));
    assert.equal(verified.code, 200);
    assert.ok(verified.body.verificationToken);
    return verified.body.verificationToken;
  }
  return { post, challenge, verify, effects };
}

async function runSignup(body, options = {}) {
  const { post, verify, effects } = await signupApi(options);
  const verificationToken = await verify(body.email);
  const response = await post({ ...body, verificationToken });
  return { effects, response };
}

const agreement = { accepted: true, version: '2026-12-15' };
const base = { name: 'Test Owner', store: 'Test Store', email: 'test@example.com', password: 'local-test-only', phone: '5555550100', monthlyCardVolumeRange: '20to30', agreement };

function noSignup(effects) {
  assert.equal(effects.users.length + effects.records.length + effects.emails.length + effects.rolledBack.length, 0);
}

test('direct signup cannot use missing or fabricated proof or client-supplied verification flags', async () => {
  const { post, effects } = await signupApi();
  for (const verificationToken of [undefined, null, {}, 'unverified', 'a'.repeat(64)]) {
    const denied = await post({ ...base, emailVerified: true, emailVerifiedAt: Date.now(), verificationToken });
    assert.equal(denied.code, 403);
    assert.equal(denied.body.error, 'verification-required');
  }
  noSignup(effects);
  assert.equal(effects.codes.length + effects.lookups.length, 0);
});

test('a verified mailbox creates one pending signup only on final submission, with no proof in the CRM or sales email', async () => {
  const { post, challenge, effects } = await signupApi();
  const start = Date.now();
  const request = await challenge('  Test@Example.COM ');
  assert.equal(effects.codes[0].email, base.email);
  assert.equal(effects.lookups.length, 0);
  noSignup(effects);
  const result = await post({ ...request, email: base.email });
  assert.equal(result.code, 200);
  assert.deepEqual(effects.lookups, [base.email]);
  noSignup(effects);
  const { verificationToken } = result.body;
  assert.ok(verificationToken);
  const signup = await post({ ...base, emailVerifiedAt: 1, verificationToken });
  assert.equal(signup.code, 200);
  assert.equal(effects.users.length, 1);
  assert.equal(effects.users[0].emailVerified, true);
  assert.equal(effects.users[0].email, base.email);
  assert.equal(effects.records.length, 1);
  const { name, uid, record } = effects.records[0];
  assert.equal(name, 'signupRequests');
  assert.equal(uid, 'test-uid');
  assert.equal(record.status, 'pending');
  assert.equal(record.email, base.email);
  assert.ok(record.emailVerifiedAt >= start && record.emailVerifiedAt <= Date.now());
  assert.equal(effects.emails.length, 1);
  const exported = JSON.stringify([record, effects.emails, effects.errors, signup.body]);
  assert.doesNotMatch(exported, /"code"|"challengeId"|"verificationToken"|"password"/);
  for (const secret of [verificationToken, request.challengeId, base.password]) assert.ok(!exported.includes(secret));
});

test('verification proof is bound to one mailbox and can be used only once', async () => {
  const { post, verify, effects } = await signupApi();
  const verificationToken = await verify(base.email);
  const payload = { ...base, verificationToken };
  assert.equal((await post({ ...payload, email: 'different@example.com' })).code, 403);
  assert.equal((await post({ ...payload, agreement: undefined })).code, 400);
  noSignup(effects);
  assert.equal((await post(payload)).code, 200);
  assert.equal((await post(payload)).code, 403);
  assert.equal(effects.users.length, 1);
  assert.equal(effects.records.length, 1);
  assert.equal(effects.emails.length, 1);
});

test('an existing account is reported only after a valid code and receives no signup proof', async () => {
  const { post, challenge, effects } = await signupApi({ existing: true });
  const request = await challenge(base.email);
  const wrong = request.code === '000000' ? '000001' : '000000';
  assert.equal((await post({ ...request, code: wrong })).code, 400);
  assert.equal(effects.lookups.length, 0);
  const result = await post(request);
  assert.equal(result.code, 409);
  assert.equal(result.body.verificationToken, undefined);
  assert.deepEqual(effects.lookups, [base.email]);
  noSignup(effects);
});

test('untrusted origins, non-JSON requests and unsupported actions never send a code', async () => {
  const { post, effects } = await signupApi();
  const request = { action: 'send-code', email: base.email };
  assert.equal((await post(request, { origin: 'https://example.com' })).code, 403);
  assert.equal((await post(request, { 'content-type': 'text/plain' })).code, 415);
  assert.equal((await post({ ...request, action: 'unknown' })).code, 400);
  assert.equal(effects.codes.length + effects.lookups.length, 0);
  noSignup(effects);
});

test('delivery failures do not create a signup and a rapid retry includes a wait time', async () => {
  const { post, effects } = await signupApi({ sendFails: true });
  const request = { action: 'send-code', email: base.email };
  assert.equal((await post(request)).code, 503);
  const retry = await post(request);
  assert.equal(retry.code, 429);
  assert.ok(Number(retry.headers['retry-after']) > 0);
  assert.equal(effects.codes.length + effects.lookups.length, 0);
  noSignup(effects);
});
for (const answer of ['Yes', 'I have one that needs updating', 'Not sure yet', 'No']) {
  test(`website interest "${answer}" reaches the saved request and sales email`, async () => {
    const { effects, response } = await runSignup({ ...base, websiteInterest: answer });
    assert.equal(response.code, 200);
    assert.equal(effects.users.length, 1);
    assert.equal(effects.records[0].name, 'signupRequests');
    assert.equal(effects.records[0].record.websiteInterest, answer);
    assert.match(effects.emails[0].html, /Do they need a website\?/);
    assert.ok(effects.emails[0].html.includes(answer));
    assert.equal(effects.records[0].record.password, undefined);
  });
}
test('signup requires a known range before creating an account, even if the questionnaire was skipped', async () => {
  for (const value of [undefined, null, '', ['40plus'], '100000', 'constructor', 'invalid']) {
    const { effects, response } = await runSignup({ ...base, monthlyCardVolumeRange: value });
    assert.equal(response.code, 400);
    assert.equal(effects.users.length + effects.records.length + effects.emails.length, 0);
  }
  const { effects, response } = await runSignup({ ...base, phone: '9145550123999' });
  assert.equal(response.code, 400);
  assert.equal(effects.users.length, 0);
});
test('save the declared range without inventing a dollar amount', async () => {
  for (const value of ['under20', '20to30', '30to40', '40plus']) {
    const { effects, response } = await runSignup({ ...base, monthlyCardVolumeRange: value, monthlyCardVolumeCents: 1 });
    assert.equal(response.code, 200);
    assert.equal(effects.records[0].record.monthlyCardVolumeRange, value);
    assert.equal(effects.records[0].record.monthlyCardVolumeCents, undefined);
    assert.match(effects.emails[0].html, /Estimated monthly card volume/);
  }
});
test('merchants who accept the terms can skip the questionnaire', async () => {
  const { effects, response } = await runSignup(base);
  assert.equal(response.code, 200);
  assert.equal(effects.records[0].record.websiteInterest, '');
  assert.match(effects.emails[0].html, /Do they need a website\?<\/strong> — \(skipped\)/);
});
for (const answer of ['<script>alert(1)</script>', {}, ['Yes'], true, 'x'.repeat(1000)]) {
  test(`invalid website interest is rejected before account creation: ${JSON.stringify(answer).slice(0,45)}`, async () => {
    const { effects, response } = await runSignup({ ...base, websiteInterest: answer });
    assert.equal(response.code, 400);
    assert.equal(effects.users.length, 0);
    assert.equal(effects.records.length, 0);
    assert.equal(effects.emails.length, 0);
  });
}
test('the website honeypot stays separate from the real website question', async () => {
  const { effects, response } = await runSignup({ ...base, website: 'bot value', websiteInterest: 'Yes' });
  assert.equal(response.code, 200);
  assert.equal(effects.users.length, 0);
  assert.equal(effects.emails.length, 0);
});

test('missing, unchecked, malformed or stale agreements fail before creating accounts', async () => {
  for(const input of [undefined, null, {}, { ...agreement, accepted:false }, { ...agreement, accepted:'true' }, { accepted:true }, { ...agreement, version:'old' }]){
    const { effects, response } = await runSignup({ ...base, agreement:input });
    assert.equal(response.code, input?.accepted === true ? 412 : 400);
    assert.equal(effects.users.length + effects.records.length + effects.emails.length, 0);
  }
});

test('an older form must collect current agreement before the verified signup is saved', async () => {
  const { post, verify, effects } = await signupApi();
  const verificationToken = await verify(base.email);
  const old = await post({ ...base, verificationToken, agreement:{ accepted:true, version:'2026-12-13' } });
  assert.equal(old.code, 412);
  assert.equal(old.body.error, 'review current account terms');
  noSignup(effects);
  const current = await post({ ...base, verificationToken });
  assert.equal(current.code, 200);
  assert.equal(effects.users.length, 1);
  assert.equal(effects.records.length, 1);
  const saved = effects.records[0].record.agreement;
  assert.equal(saved.version, '2026-12-15');
  assert.equal(saved.method, 'signup-checkbox');
  assert.deepEqual(Object.keys(saved).sort(), ['acceptedAt','method','privacyAcknowledged','termsAccepted','version']);
});

test('server records its own time and version without accepting extra permissions', async () => {
  const start = Date.now();
  const { effects, response } = await runSignup({ ...base, agreement:{ ...agreement, acceptedAt:1, marketing:true } });
  const saved = effects.records[0].record.agreement;
  assert.equal(response.code, 200);
  assert.ok(saved.acceptedAt >= start && saved.acceptedAt <= Date.now());
  assert.equal(saved.version, agreement.version);
  assert.equal(saved.termsAccepted, true);
  assert.equal(saved.privacyAcknowledged, true);
  assert.equal(saved.marketing, undefined);
});

test('an unrecorded agreement never produces a success response or sales notification', async () => {
  for(const rollbackFails of [true, false]){
    const { effects, response } = await runSignup(base, { writeFails:true, rollbackFails });
    assert.equal(response.code, 503);
    assert.equal(response.body.ok, false);
    assert.equal(effects.records.length + effects.emails.length, 0);
    assert.deepEqual(effects.rolledBack, rollbackFails ? [] : ['test-uid']);
    assert.equal(effects.errors.length, rollbackFails ? 2 : 1);
  }
});

test('only consented product interests accompany a signup and stay out of sales email', async () => {
  const activity={pages:['features'],features:['shelf-label'],email:'private@example.com'};
  for(const consent of [true,false]){
    const {effects}=await runSignup({...base,salesInterest:{...activity,consent}});
    const saved=effects.records[0].record.salesInterest;
    if(consent){
      assert.equal(saved.features[0],'shelf-label');
      assert.equal(saved.email,undefined);
    }else assert.equal(saved,undefined);
    assert.doesNotMatch(effects.emails[0].html,/shelf-label|private@example/);
  }
});
