const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync,existsSync} = require('node:fs');
const {join} = require('node:path');
const {createHash} = require('node:crypto');

const read = file => readFileSync(join(__dirname, '..', file));
const page = read('product/features/index.html').toString();
const home = read('product/index.html').toString();
const ids = [...page.matchAll(/data-key="([\w-]+)" href="#f-\1"/g)].map(m=>m[1]);

test('each feature has its own video, poster and details in a single player', () => {
  assert.ok(ids.length >= 20);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal((page.match(/<video\b/g)||[]).length, 1);
  assert.match(page, /<video [^>]*muted playsinline/);
  const hashes = new Set();
  for(const id of ids) {
    assert.ok(page.includes('data-copy="'+id+'"'), id);
    const base = 'assets/counter/features/'+id;
    const movie = read(base+'.mp4');
    assert.equal(movie.toString('ascii',4,8),'ftyp',id);
    assert.equal(read(base+'.webp').toString('ascii',8,12),'WEBP',id);
    hashes.add(createHash('sha256').update(movie).digest('hex'));
  }
  assert.equal(hashes.size, ids.length);
});

test('category links and register previews open individual demos', () => {
  assert.match(home, /href="\/features\/"[^>]*>Features</);
  assert.doesNotMatch(home, /id="aisle"|class="aisle-track"/);
  const groups = [...page.matchAll(/data-group="[\w-]+" href="#f-([\w-]+)"/g)];
  const links = [...home.matchAll(/href="\/features\/#f-([\w-]+)"/g)];
  assert.ok(groups.length>=5 && links.length>=4);
  for(const [,id] of [...groups,...links])assert.ok(ids.includes(id),id);
});

test('the label demos identify custom artwork and equipment variations', () => {
  for(const key of ['shelf-label','nutrition','sign']){
    const note = page.match(new RegExp('data-copy="'+key+'" data-note="([^"]+)"'))[1];
    assert.match(note,/Printer model may vary/);
    if(key!=='shelf-label')assert.match(note,/Design preview/);
  }
});

const pages = ['','book/','dual-pricing/','features/','websites/','store-signage/','signup/','support/','partnerships/']
  .map(name => 'product/'+name+'index.html');
test('internal catalog and training material remains outside the public site', () => {
  const blocked = /store-setup|scan-setup|assisted-setup|#g-setup|data-group="setup"|assisted store setup|catalog setup|register training/i;
  for (const path of [...pages,'assets/counter/creative-review.html','assets/counter/feature-player.js']) {
    assert.doesNotMatch(read(path).toString(), blocked, path);
  }
  for (const id of ['scan-setup','assisted-setup']) {
    for (const ext of ['webp','mp4','webm']) {
      assert.equal(existsSync(join(__dirname,'..','assets/counter/features',id+'.'+ext)),false);
    }
  }
  assert.equal(existsSync(join(__dirname,'..','assets/store-setup-demo.jpg')),false);
});
test('merchant pages keep one navigation, valid page information and working assets', () => {
  for (const file of pages) {
    const text = read(file).toString();
    assert.equal((text.match(/id="main-links"/g)||[]).length,1,file);
    assert.equal((text.match(/id="main"/g)||[]).length,1,file);
    for(const [_,json] of text.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(json);
    for(const [_,path] of text.matchAll(/(?:src|href|poster)="\/(assets\/[^"?#]+)[^"]*"/g)) {
      assert.ok(existsSync(join(__dirname,'..',path)),file+' references '+path);
    }
    for(const [_,key] of text.matchAll(/href="\/features\/?#f-([\w-]+)"/g)) assert.ok(ids.includes(key),file+' > '+key);
  }
});

test('the homepage keeps inline payment demos and the automatic shelf label film distinct', () => {
  assert.doesNotMatch(home, /sample sale|id="sample-(cash|card|label)"|aisle three/i);
  assert.match(home, /<span>\$0<\/span> in monthly fees/);
  for(const key of ['pricing','customer']) assert.ok(home.includes('data-film="'+key+'"') && ids.includes(key));
  assert.match(home, /id="shelf-film" muted playsinline[^>]*src="\/assets\/store\/peel\.mp4"/);
  const movie = read('assets/store/peel.mp4');
  assert.equal(movie.toString('ascii',4,8),'ftyp');
  assert.notDeepEqual(movie,read('assets/counter/features/shelf-label.mp4'));
});

test('store details precede the volume field, offers and hardware FAQs', () => {
  assert.match(home, /id="price-contact"[\s\S]*id="price-volume"[^>]* hidden>[\s\S]*id="volume"[\s\S]*id="price-offer" hidden>/);
  assert.match(home, /id="faq" hidden/);
  for (const file of pages) {
    const html=read(file).toString();
    const menu=html.match(/<nav[^>]*id="main-links"[\s\S]*?<\/nav>/)[0];
    assert.match(menu, /id="more-links" hidden>[\s\S]*data-price-link/);
    assert.doesNotMatch(menu.split('id="more-links"')[0],/view=pricing/);
  }
  const book=read('product/book/index.html').toString();
  assert.doesNotMatch(book,/50 miles|Yonkers|five boroughs/i);
  assert.match(book,/Book a visit[\s\S]*Monday to Saturday, 7 AM to 7 PM ET/);
});

test('both branded rewards passes have separate checkout demos and full-size artwork', () => {
  assert.match(home, /id="tab-wallet"[^>]+data-film="wallet"/);
  assert.match(home, /id="pass-film"[\s\S]+?<video[^>]+preload="none"[^>]+apple-wallet\.mp4/);
  assert.match(home, /id="passes"[^>]*>[\s\S]*?Apple Wallet or Google Wallet/);
  for(const brand of ['apple','google']){
    assert.ok(ids.includes(brand+'-wallet'));
    assert.ok(home.includes('data-platform="'+brand+'"'));
    assert.ok(home.includes('/assets/store/'+brand+'-pass.webp'));
  }
  assert.doesNotMatch(home+page,/Google Play Pass|Add to (Apple|Google) Wallet/i);
  const controls=read('assets/store/passes.js').toString();
  assert.match(controls,/prefers-reduced-motion/);
  assert.doesNotMatch(controls,/https?:\/\/|fetch\(/);
});

test('phone and checkout buttons share one on-demand player and use four distinct films', () => {
  const dialog=home.match(/<dialog[^>]*id="pass-film"[\s\S]*?<\/dialog>/)[0];
  assert.equal((dialog.match(/<video\b/g)||[]).length,1);
  assert.match(dialog, /<video [^>]*controls muted playsinline preload="none"/);
  const hashes=new Set();
  for(const [id,view] of [['watch-pass','wallet'],['watch-phone','phone']]){
    const button=home.match(new RegExp('<button[^>]+id="'+id+'"[^>]*>'))[0];
    assert.ok(button.includes('aria-controls="pass-film"'));
    assert.ok(button.includes('data-pass-view="'+view+'"'));
    for(const platform of ['apple','google']){
      const base='assets/counter/features/'+platform+'-'+view;
      const movie=read(base+'.mp4');
      assert.equal(movie.toString('ascii',4,8),'ftyp',base);
      assert.equal(read(base+'.webp').toString('ascii',8,12),'WEBP',base);
      hashes.add(createHash('sha256').update(movie).digest('hex'));
    }
  }
  assert.equal(hashes.size,4);
});

test('ad choices use separate, local customer-screen films without merchant access links', () => {
  assert.match(home, /id="tab-display"[^>]+data-film="lemon"/);
  const adChoices=Array.from(home.matchAll(/data-ad="([\w-]+)"/g),m=>m[1]);
  assert.deepEqual(adChoices,['lemon','lunch','ads']);
  for(const key of adChoices)assert.ok(ids.includes(key));
  assert.match(home,/id="swap-display"[^>]+data-film="customer"/);
  assert.doesNotMatch(home+page+read('assets/store/motion.js').toString(),/firebasestorage\.googleapis|KENTCRAFTHOUSE|kent-selected\.mp4|Riverside Stationary/);
});

test('the display ad headline emphasizes ownership in Payments and Features', () => {
  const line='<strong>Your</strong> ads at <span><strong>your</strong> checkout.</span>';
  assert.ok(home.includes('<h2>'+line+'</h2>'));
  assert.ok(page.includes('<template data-heading>'+line+'</template>'));
});

test('both pass features link to their own phone view and leave the points visible during replay', () => {
  const routes=[...page.matchAll(/data-key="(apple|google)-wallet"[^>]*data-phone="\1-phone"/g)];
  assert.equal(routes.length,2);
  assert.match(page,/class="other-view" hidden/);
  assert.match(home,/id="wallet-demo"[\s\S]*?class="pass-controls" hidden[\s\S]*?aria-controls="wallet-demo" type="range"/);
});
