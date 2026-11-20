// The public pages must not mention texting while texting is off (owner, 2026-11-20:
// "come down until ready"). When texting is ready, restore the texting pages from git history
// and change this test with them.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const PAGES = ['index.html', 'terms/index.html', 'product/index.html', ...['book', 'features', 'partnerships', 'signup', 'support', 'websites', 'store-signage'].map(p => `product/${p}/index.html`)];
// The Privacy Policy still describes texting data (consent records may exist), so it is only
// checked for links to the taken-down texting pages.
const LINK_ONLY = ['privacy/index.html'];
const TAKEN_DOWN = ['sms-disclosure', 'sms-signup', 'sms-consent-form'];
// Texting wording only: a bare "text" (as in "easy-to-read text") is fine.
const TEXTING = /\btexts\b|\btext(ed|ing)\b|\btext[- ]messag|\b(a|by|via) text\b|\bSMS\b|\bMMS\b|message and data rates|\breply stop\b/i;
const TEXTING_LINK = /href\s*=\s*["'][^"']*\/sms-/i;
const decode = s => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d));

function jsonStrings(value, out) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach(v => jsonStrings(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach(v => jsonStrings(v, out));
  return out;
}

// What a visitor or a search engine reads: text between tags, the readable attributes, and the
// JSON-LD values (not its keys, and not CSS or script code, where "text-align" is not texting).
function readableText(html) {
  const words = [];
  for (const [, body] of html.matchAll(/<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) jsonStrings(JSON.parse(body), words);
  const markup = html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  for (const m of markup.matchAll(/\s(alt|title|aria-label|content|placeholder|value)\s*=\s*("([^"]*)"|'([^']*)')/gi)) words.push(m[3] ?? m[4]);
  words.push(markup.replace(/<[^>]+>/g, ' '));
  return decode(words.join('\n'));
}

for (const name of PAGES) {
  test(`${name} does not mention texting`, () => {
    const html = fs.readFileSync(path.join(root, name), 'utf8');
    const found = readableText(html).split('\n').filter(line => TEXTING.test(line)).map(line => line.trim().slice(0, 120));
    assert.deepEqual(found, [], name);
    assert.doesNotMatch(html, TEXTING_LINK, `${name} links a texting page`);
  });
}

for (const name of LINK_ONLY) {
  test(`${name} does not link a texting page`, () => {
    assert.doesNotMatch(fs.readFileSync(path.join(root, name), 'utf8'), TEXTING_LINK, name);
  });
}

test('the texting pages stay down until texting is ready', () => {
  for (const dir of TAKEN_DOWN) assert.equal(fs.existsSync(path.join(root, dir)), false, dir);
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8'), /\/sms-/, 'sitemap.xml');
});

test('the check catches the wording it is meant to catch', () => {
  for (const html of [
    '<p>Text-message receipts</p>', '<p>We send texts</p>', '<a href="/x">SMS disclosure</a>',
    '<meta name="description" content="Texting for stores" />',
    '<script type="application/ld+json">{"text":"Message and data rates may apply"}</script>',
    '<script id="faq" type="application/ld+json">{"text":"SMS receipts"}</script>',
    "<meta name='description' content='SMS receipts'>", '<p>S&#77;S receipts</p>', '<p>Send them a text</p>',
  ]) assert.match(readableText(html), TEXTING, html);
  for (const html of ['<style>p{text-align:center}</style><script>el.textContent="x"</script><p>Email receipts</p>', '<p>Large, easy-to-read text on your display</p>'])
    assert.doesNotMatch(readableText(html), TEXTING, html);
  for (const link of ["<a href='/sms-disclosure'>x</a>", '<a href="https://sleetsystems.com/sms-signup">x</a>']) assert.match(link, TEXTING_LINK, link);
  assert.doesNotMatch('<a href="/terms">Terms</a>', TEXTING_LINK);
});
