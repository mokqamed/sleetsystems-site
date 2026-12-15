const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const read = name => readFileSync(join(__dirname, '..', name));

test('the homepage reveal, header, payment card and footer use one website snowflake', () => {
  const home = read('product/index.html').toString();
  const mark = '/assets/sleet-mark.svg';
  for (const region of ['crystal', 'mast shell', 'card-art', 'site-footer']) {
    const at = home.indexOf('class="' + region + '"');
    assert.ok(at >= 0, region);
    assert.equal(home.slice(at).match(/<img[^>]+src="([^"]+)"/)?.[1], mark, region);
  }
  assert.ok(read('assets/store/counter-floor.css').toString().includes('mask:url(' + mark + ')'));
});

test('the website loader is built from the same art as the header', () => {
  const motion = 'assets/sleet-motion/';
  const manifest = JSON.parse(read(motion + 'manifest.json'));
  const hash = path => createHash('sha256').update(read(path)).digest('hex');
  assert.equal(hash('assets/sleet-mark.svg'), manifest.icon_sha256);
  for (const [name, expected] of Object.entries(manifest.files)) {
    assert.equal(hash(motion + name), expected, name);
  }
});

test('all product headers have a single name, with the full attribution in the footer and home opening', () => {
  for (const slug of ['', 'book/', 'features/', 'signup/', 'support/', 'store-signage/', 'websites/', 'dual-pricing/', 'partnerships/']) {
    const html = read('product/' + slug + 'index.html').toString();
    const header = html.split('<header')[1].split('</header>')[0];
    const footer = html.split('<footer')[1].split('</footer>')[0];
    assert.ok(html.includes('href="/assets/brand.css"'), slug);
    assert.ok(header.includes('<span class="brand-type">SleetPOS</span>'), slug);
    assert.doesNotMatch(header, /<small>/, slug);
    assert.match(footer, /<small>Powered by Sleet Systems<\/small>/, slug);
    if (!slug) assert.match(html, /class="arrival-credit"[^>]*>Powered by Sleet Systems<\/span>/);
  }
  for (const slug of ['terms', 'privacy', 'sms-disclosure']) {
    const html = read(slug + '/index.html').toString();
    assert.ok(html.includes('href="/assets/brand.css"'), slug);
    assert.ok(html.includes('href="/assets/policies.css"'), slug);
  }
});
