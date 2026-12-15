const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');

// Run both actual modules in one isolated page. Appending a script only records
// its URL. No network, advertising library, form endpoint or real storage.
const preference = 'sleet_choices_v1';
const history = 'sleet.interest.v1';
const insights = '/_vercel/insights/script.js';
async function page({gpc = false, previous, blocked = false} = {}) {
  const cookies = new Map(), storage = new Map(), scripts = [], nodes = new Map();
  if (previous) cookies.set(preference, previous);
  const events = {};
  const listen = (name, fn) => { events[name] = fn; };
  function node(id) {
    if (!nodes.has(id)) nodes.set(id, {
      querySelector: node,
      setAttribute(key, value) { this[key] = value; },
      showModal() { this.open = true; },
      close() { this.open = false; }
    });
    return nodes.get(id);
  }
  const document = {
    createElement: tag => tag === 'script' ? {} : node(tag),
    querySelector: node, querySelectorAll: () => [], addEventListener: listen,
    body: {append() {}}, head: {append: script => scripts.push(script.src)},
    get cookie() {
      if (blocked) throw Error('Cookies unavailable');
      return [...cookies].map(([name, value]) => name + '=' + value).join('; ');
    },
    set cookie(line) {
      if (blocked) throw Error('Cookies unavailable');
      const [name, value] = line.split(';')[0].split('=');
      if (/max-age=0/i.test(line)) cookies.delete(name);
      else cookies.set(name, value);
    }
  };
  const location = new URL('https://www.sleetpos.com/features/?utm_source=instagram&utm_medium=paid_social&email=demo@example.com#f-wallet');
  let reloads = 0;
  location.reload = () => { reloads++; };
  const window = {addEventListener: listen};
  const context = vm.createContext({
    window, document, location, URL, URLSearchParams, navigator: {globalPrivacyControl:gpc},
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key)
    }
  });
  const moduleFor = file => new vm.SourceTextModule(
    readFileSync(join(__dirname, '../assets/store', file), 'utf8'), {context}
  );
  const interest = moduleFor('interest.mjs'), choices = moduleFor('choices.js');
  await choices.link(name => { assert.equal(name, './interest.mjs'); return interest; });
  await choices.evaluate();
  return {
    cookies, storage, scripts, window, node, events, reloads: () => reloads,
    click: selector => node(selector).onclick(),
    payload: () => structuredClone(interest.namespace.interestForSubmission()),
    conversions: () => (window.dataLayer || []).filter(e => e[0] === 'event' && e[1] === 'conversion')
  };
}

test('initial load and decline attach no activity and start no optional scripts', async () => {
  const p = await page();
  assert.equal(p.node('aside').hidden, false);
  assert.deepEqual(p.payload(), {});
  assert.deepEqual(p.scripts, []);
  p.click('[data-action=no]');
  p.events.hashchange();
  p.window.SleetPrivacy.signupComplete();
  assert.equal(p.cookies.get(preference), '00');
  assert.equal(p.storage.has(history), false);
  assert.deepEqual(p.scripts, []);
  assert.deepEqual(p.payload(), {});
  assert.equal(p.conversions().length, 0);
});

test('analytics alone attaches an allowlisted summary and stops on withdrawal', async () => {
  const p = await page();
  p.click('[data-action=options]');
  p.node('#cookie-analytics').checked = true;
  p.click('#cookie-save');
  assert.equal(p.cookies.get(preference), '10');
  assert.deepEqual(p.scripts, [insights]);
  assert.deepEqual(p.payload(), {salesInterest:{
    consent:true, source:'instagram', medium:'paid', visits:1, engagements:0,
    pages:['features'], features:['wallet'], interactions:[]
  }});
  const beforeSend = p.window.vaq.find(([name]) => name === 'beforeSend')[1];
  assert.equal(beforeSend({url:'raw'}).url, 'https://www.sleetpos.com/features/');
  p.click('[data-cookie-choices]');
  p.click('#cookie-no');
  assert.equal(p.storage.has(history), false);
  assert.equal(beforeSend({url:'raw'}), null);
  assert.deepEqual(p.payload(), {});
});

test('ads alone measure signup, then revoke without attaching browsing history', async () => {
  const p = await page({previous:'01'});
  assert.equal(p.scripts.length, 1);
  assert.match(p.scripts[0], /^https:\/\/www\.googletagmanager\.com\/gtag\/js\?/);
  assert.deepEqual(p.payload(), {});
  p.window.SleetPrivacy.signupComplete();
  assert.equal(p.conversions().length, 1);
  p.cookies.set('_gcl_aw', 'fictional');
  p.click('[data-cookie-choices]');
  p.click('#cookie-no');
  assert.equal(p.cookies.has('_gcl_aw'), false);
  assert.equal(p.reloads(), 1);
  p.window.SleetPrivacy.signupComplete();
  assert.equal(p.conversions().length, 1);
});

test('allow all still clears history on signup and respects another tab declining', async () => {
  const p = await page();
  p.click('[data-action=yes]');
  assert.equal(p.cookies.get(preference), '11');
  assert.equal(p.scripts.length, 2);
  assert.ok(p.payload().salesInterest);
  p.window.SleetPrivacy.signupComplete();
  assert.deepEqual(p.payload(), {});
  p.events.hashchange();
  assert.ok(p.storage.has(history));
  p.cookies.set(preference,'00');
  p.events.storage({key:'sleet.choice-sync',newValue:'00'});
  assert.equal(p.storage.has(history), false);
  assert.deepEqual(p.payload(), {});
  assert.equal(p.reloads(), 1);
});

test('Global Privacy Control overrides previous ad consent and disables ad selection', async () => {
  const p = await page({gpc:true,previous:'11'});
  p.click('[data-cookie-choices]');
  assert.equal(p.node('#cookie-ads').disabled, true);
  assert.equal(p.node('#cookie-ads').checked, false);
  p.click('#cookie-save');
  assert.equal(p.cookies.get(preference), '10');
  assert.deepEqual(p.scripts, [insights]);
  p.window.SleetPrivacy.signupComplete();
  assert.equal(p.conversions().length, 0);
});

test('unavailable cookie storage never enables optional scripts or attachments', async () => {
  const p = await page({blocked:true});
  p.click('[data-action=yes]');
  assert.deepEqual(p.payload(), {});
  assert.deepEqual(p.scripts, []);
  assert.equal(p.storage.has(history), false);
});
