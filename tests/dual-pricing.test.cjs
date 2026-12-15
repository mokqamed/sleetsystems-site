const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const read = name => readFileSync(join(__dirname, '..', name));
const text = name => read(name).toString();
const home = text('product/index.html');
const guide = text('product/dual-pricing/index.html');
const state = 'https://dos.ny.gov/credit-card-surcharge-guidance';

test('the shelf label section offers label sizes, the illustrated article and New York guidance in order', () => {
  const shelf = home.split('id="dual-price-labels"')[1].split('</section>')[0];
  assert.match(shelf, /up to \$500 per violation/);
  assert.match(shelf, /New York/);
  assert.match(shelf, /data-open="examples"[^>]*>Label sizes/);
  assert.match(shelf, /href="\/dual-pricing\/">What is dual pricing and how do I stay compliant\?/);
  assert.deepEqual([...shelf.matchAll(/(?:data-open|href)="([^"]+)"/g)].map(m=>m[1]).slice(0,3),
    ['examples','/dual-pricing/',state]);
});

test('the guide cites New York law and illustrates the same item on the shelf and at checkout', () => {
  const article = guide.split('<article')[1].split('</article>')[0];
  assert.ok(article.includes('https://www.nysenate.gov/legislation/laws/GBS/518'));
  assert.ok(article.includes(state));
  assert.match(article,/up to \$500 per violation/);
  for (const step of ['shelf-label','pricing']) assert.ok(article.includes('/features/#f-'+step));
  for (const image of ['price-tag','peel','payments/pricing']) {
    assert.ok(article.includes('src="/assets/store/'+image+'.webp"'));
  }
  assert.ok((article.match(/\$1\.99/g)||[]).length >= 2 && (article.match(/\$2\.05/g)||[]).length >= 2);
});

test('the guide is available through the merchant preview, sitemap and company links', () => {
  const canonical='https://www.sleetpos.com/dual-pricing';
  assert.ok(guide.includes('rel="canonical" href="'+canonical+'"'));
  assert.ok(text('product/sitemap.xml').includes('<loc>'+canonical+'</loc>'));
  for (const file of ['tools/preview.py','tools/visit-preview.mjs']) assert.ok(text(file).includes('dual-pricing'));
  const {redirects}=JSON.parse(text('vercel.json'));
  for (const source of ['/dual-pricing','/dual-pricing/']) {
    assert.equal(redirects.find(r=>r.source===source)?.destination,canonical);
  }
});

test('all Payments selections have dedicated 4:3 films and posters', () => {
  const payments=home.split('id="processing"')[1].split('</section>')[0];
  const keys=new Set([...payments.matchAll(/data-(?:film|ad)="([^"]+)"/g)].map(m=>m[1]));
  assert.equal(keys.size,6);
  assert.match(text('assets/store/motion.js'),/\/assets\/store\/payments\//);
  for (const key of keys) {
    const base='assets/store/payments/'+key;
    const film=read(base+'.mp4');
    // H.264 visual sample entry carries fixed-width dimensions in network byte order.
    const avc=film.indexOf('avc1',film.indexOf('stsd'));
    assert.ok(avc>0,key);
    assert.deepEqual([film.readUInt16BE(avc+28),film.readUInt16BE(avc+30)],[1600,1200],key);
    assert.equal(read(base+'.webp').toString('ascii',8,12),'WEBP',key);
  }
});
