const {test}=require('node:test');
const assert=require('node:assert/strict');
const demo=import('../tools/checkout.js');

test('The toy is a checkout item only. Each printed grocery is eligible.',async()=>{
  const {products,toy,scan,checkoutItems,totals}=await demo;
  assert.equal(products.length,3);
  assert.ok(products.every(p=>p.ebtEligible===true));
  assert.equal(toy.ebtEligible,false);
  assert.equal(new Set(checkoutItems.map(p=>p.code)).size,4);
  const groceries=products.reduce((cart,p)=>scan(cart,p.code,checkoutItems),[]);
  const mixed=scan(groceries,toy.code,checkoutItems);
  assert.deepEqual(mixed.filter(line=>!line.item.ebtEligible).map(l=>l.item.name),['Toy Car']);
  assert.deepEqual(totals(mixed),{count:4,cash:2396,card:2468});
  assert.deepEqual(totals(groceries),{count:3,cash:1797,card:1851});
});

test('The second row toy tile and barcode select the same product. Steppers and removal preserve the groceries.',async()=>{
  const {products,toy,scan,cashierAction,checkoutItems}=await demo;
  const initial=products.reduce((cart,p)=>scan(cart,p.code,checkoutItems),[]);
  const tap=(x,y,cart)=>cashierAction(x,y,cart,checkoutItems);
  const one=tap(140,750,initial);
  assert.deepEqual(one,scan(initial,toy.code,checkoutItems));
  const two=tap(1851,519,one);
  assert.equal(two[3].qty,2);
  assert.equal(two[3].item.ebtEligible,false);
  assert.deepEqual(tap(1745,519,two),one);
  assert.deepEqual(tap(1186,527,two),initial);
  for(const [x,y] of [[72,648],[256,750],[706,532],[248,451],[402,695]])assert.equal(tap(x,y,initial),undefined);
});
