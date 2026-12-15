const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {join}=require('node:path');
const read=p=>fs.readFileSync(join(__dirname,'..',p),'utf8');
const pages=['index.html','sms-disclosure/index.html','terms/index.html','privacy/index.html',
  ...['','signup/','book/','dual-pricing/','features/','partnerships/','store-signage/','support/','websites/'].map(slug=>'product/'+slug+'index.html')];
test('each marketing page uses one privacy control and has no unconditional analytics or ad loaders',()=>{
  for(const name of pages){
    const html=read(name);
    assert.doesNotMatch(html,/googletagmanager\.com|_vercel\/insights|gtag\(|dataLayer/,name);
    assert.equal(html.match(/src="\/assets\/store\/choices.js"/g)?.length,1,name);
    assert.equal(html.match(/data-cookie-choices/g)?.length,1,name);
  }
});
test('display ads use the same two original promos in Features and Payments',()=>{
  const live=pages.map(read).join('\n')+['motion','convenience-demo','business'].map(k=>read('assets/store/'+k+'.js')).join('\n');
  assert.doesNotMatch(live,/red[- ]?bull|peroni|customer-red|scenes\/summer\.webp/i);
  for (const key of ['lemon','lunch']){
    assert.ok(live.includes('data-ad="'+key+'"'));
    assert.ok(live.includes('data-key="'+key+'"'));
    for(const dir of ['store/payments','counter/features'])for(const ext of ['mp4','webp']){
      assert.ok(fs.statSync(join(__dirname,'../assets',dir,key+'.'+ext)).size>1000);
    }
  }
});
