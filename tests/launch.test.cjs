const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = name => fs.readFileSync(name, 'utf8');

test('merchants who skip optional questions still see the required volume range on both contact forms', () => {
  const {rangeLabel} = require('../lib/volume.mjs');
  for (const [page, id] of [['signup','signupForm'],['book','contact']]) {
    const form = read('product/'+page+'/index.html').split('<form id="'+id+'"')[1].split('</form>')[0];
    const selector = form.match(/<select[^>]*name="monthlyCardVolumeRange"[^>]*required[^>]*>([\s\S]*?)<\/select>/);
    assert.ok(selector, page);
    const ranges = [...selector[1].matchAll(/<option value="([^"]+)">([^<]+)<\/option>/g)];
    assert.equal(ranges.length,4);
    assert.equal(new Set(ranges.map(match=>match[1])).size,4);
    for (const [, code,label] of ranges) assert.equal(rangeLabel(code), label);
  }
});

test('forms that can submit named contact fields never fall back to GET', () => {
  for(const [page, ids] of Object.entries({signup:['signupForm'],book:['contact','address-form'],partnerships:['partnerForm']})){
    for(const id of ids){
      const tag=read('product/'+page+'/index.html').match(new RegExp('<form id="'+id+'"[^>]*>'))[0];
      assert.match(tag,/method="post"/i);
    }
  }
});
test('the product link works on both domains and public information pages serve their own font', () => {
  assert.match(read('product/index.html'),/id="showcase"/);
  for(const slug of ['','sms-consent-form/','privacy/','terms/','sms-disclosure/']){
    const html=read(slug+'index.html');
    assert.doesNotMatch(html,/fonts\.(googleapis|gstatic)\.com/);
    if(['terms/','privacy/','sms-disclosure/'].includes(slug))assert.ok(html.includes('href="https://www.sleetpos.com/#showcase"'));
  }
});

test('the company and product offers separate the optional label printer from the five included items', () => {
  const {quote} = require('../assets/counter/pricing.mjs');
  const price = quote(1000000, 'purchase', true).price - quote(1000000, 'purchase', false).price;
  const company = read('index.html').split('class="service service-pos"')[1].split('</article>')[0];
  const product = read('product/index.html');
  const included = product.match(/<ul class="included"[^>]*>([\s\S]*?)<\/ul>/)[1];
  const items = Array.from(included.matchAll(/<li>([^<]+)<\/li>/g), item => item[1].toLowerCase());
  const setup = company.match(/class="detail-lead">([^<]+)<\/p>/)[1].toLowerCase();
  assert.equal(items.length, 5);
  for (const item of items) assert.ok(setup.includes(item), item);
  assert.doesNotMatch(setup + included, /label printer/i);
  assert.ok(company.replace(/<[^>]+>/g, '').includes('Add a label printer for $' + price));
  assert.ok(product.includes('Add a label printer <strong>+$' + price));
  assert.ok(product.includes('A label printer is $' + price + ' extra.'));
  assert.ok(product.includes('Optional label printer +$' + price));
});

test('monthly software fee offers require card processing and accurate volume together', () => {
  const product = read('product/index.html');
  const terms = 'No monthly POS software fees as long as you process cards with us and your reported volume is accurate. Processing fees and offer terms apply.';
  for (const html of [read('index.html'), product, read('product/book/index.html')]) {
    assert.ok(html.replace(/<[^>]+>/g, '').includes(terms));
  }
  const plan = product.split('Standard POS software plan</th>')[1].split('</td>')[0];
  assert.match(plan, /process cards with us and report accurate volume/);
  assert.match(plan, /subscription/);
});
