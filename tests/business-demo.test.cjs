const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const demo=import('../tools/business-catalog.js');
const checkout=import('../tools/checkout.js');

test('Every store has an editable sale with the same cash and card totals on both displays',async()=>{
  const {catalogs,sampleCart}=await demo;
  const {totals,cashierAction}=await checkout;
  const expected={all:[1797,1851],cafe:[1300,1340],restaurant:[1815,1870],grocery:[947,975],convenience:[1047,1078]};
  assert.deepEqual(Object.keys(catalogs).sort(),Object.keys(expected).sort());
  for(const [business,layout] of Object.entries(catalogs)){
    let cart=sampleCart(layout);
    const {catalog}=layout;
    assert.deepEqual(totals(cart),{count:3,cash:expected[business][0],card:expected[business][1]},business);
    assert.ok(catalog.length<=6);
    assert.equal(new Set(catalog.map(item=>item.code)).size,catalog.length);
    for(const [i,item] of catalog.entries()){
      const next=cashierAction(100+220*(i%3),510+220*Math.floor(i/3),cart,catalog);
      const previous=totals(cart);
      assert.deepEqual(totals(next),{cash:previous.cash+item.cash,card:previous.card+item.card,count:previous.count+1});
      cart=next;
    }
    assert.equal(cart.length,catalog.length);
    assert.deepEqual(cashierAction(1852,96,cart,catalog),[]);
  }
});

test('Food service uses Cash, Card and Split. Only the toy gets a No EBT badge.',async()=>{
  const {catalogs}=await demo;
  for(const [key,{ebt,catalog}] of Object.entries(catalogs)){
    const service=key==='restaurant'||key==='cafe';
    assert.equal(ebt===false,service);
    assert.deepEqual(catalog.filter(p=>p.ebtEligible===false).map(p=>p.name),service?[]:['Toy Car']);
  }
});

test('The business menu, WebGL fallback and catalog keys match',async()=>{
  const {catalogs}=await demo;
  const read=f=>fs.readFileSync(path.join(__dirname,'..',f));
  const html=read('product/index.html').toString();
  const keys=[...html.matchAll(/<button type="button" data-business="([a-z]+)"/g)].map(match=>match[1]);
  assert.deepEqual(keys.sort(),Object.keys(catalogs).sort());
  for(const key of keys){
    const suffix=key==='all'?'':'-'+key;
    assert.equal(read('assets/store/turntable'+suffix+'.webp').toString('ascii',8,12),'WEBP');
    for(const {photo} of catalogs[key].catalog){
      if(typeof photo==='number')assert.ok(photo>=0&&photo<9);
      if(typeof photo==='string')assert.ok(read('assets/demo-'+photo+'.webp').length);
    }
  }
  assert.ok(read('assets/store/products.webp').length);
});
