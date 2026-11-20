// sleetpos.com pages must not mention texting while texting is off (owner, 2026-11-20).
// The legal pages (privacy, terms, sms-*) are on sleetsystems.com and are left to the owner.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const PAGES = ['product/index.html', ...['book', 'features', 'partnerships', 'signup', 'support', 'websites', 'store-signage'].map(p => `product/${p}/index.html`)];
const TEXTING = /\btext(s|ed|ing)?\b|\btext[- ]messag|\bSMS\b|message and data rates|\breply stop\b/i;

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
  for (const [, body] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) jsonStrings(JSON.parse(body), words);
  const markup = html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  for (const [, , value] of markup.matchAll(/\s(alt|title|aria-label|content|placeholder|value)="([^"]*)"/g)) words.push(value);
  words.push(markup.replace(/<[^>]+>/g, ' '));
  return words.join('\n');
}

for (const name of PAGES) {
  test(`${name} does not mention texting`, () => {
    const html = fs.readFileSync(path.join(root, name), 'utf8');
    const found = readableText(html).split('\n').filter(line => TEXTING.test(line)).map(line => line.trim().slice(0, 120));
    assert.deepEqual(found, [], name);
    assert.doesNotMatch(html, /href="\/sms-/, `${name} links a texting page`);
  });
}

test('the check catches the wording it is meant to catch', () => {
  for (const html of [
    '<p>Text-message receipts</p>', '<p>We send texts</p>', '<a href="/x">SMS disclosure</a>',
    '<meta name="description" content="Texting for stores" />',
    '<script type="application/ld+json">{"text":"Message and data rates may apply"}</script>',
  ]) assert.match(readableText(html), TEXTING, html);
  assert.doesNotMatch(readableText('<style>p{text-align:center}</style><script>el.textContent="x"</script><p>Email receipts</p>'), TEXTING);
});
