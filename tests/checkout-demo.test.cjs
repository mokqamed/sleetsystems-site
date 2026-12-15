const {test} = require('node:test');
const assert = require('node:assert/strict');
const demo = import('../tools/checkout.js');

test('printed UPCs resolve to the same cash and card prices at checkout', async () => {
  const {products, scan, totals} = await demo;
  const upcs = ['012345678905','012345678912','012345678929'];
  assert.deepEqual(products.map(item=>item.code), upcs);
  const all = upcs.reduce((cart,code)=>scan(cart,code,products),[]);
  assert.deepEqual(totals(all), {count:3, cash:1797, card:1851});
  assert.deepEqual(totals(scan(all,'012345678912',products)), {count:4,cash:1996,card:2056});
  assert.equal(scan(all, 'missing', products), all);
});

test('repeated scans group quantities and preserve earlier timeline frames', async () => {
  const {products,scan,totals} = await demo;
  const first = scan([],products[0].code,products);
  const second = scan(first,products[0].code,products);
  assert.equal(first[0].qty,1);
  assert.equal(second.length,1);
  assert.equal(second[0].qty,2);
  assert.deepEqual(totals(second), {count:2,cash:998,card:1028});
  assert.deepEqual(scan(first,products[0].code,products),second);
});

test('the TestStore tile, plus, minus, delete and clear controls edit the same sale', async () => {
  const {products, cashierAction, totals} = await demo;
  let cart=[];
  const tap = (x,y) => { cart=cashierAction(x,y,cart,products); };
  tap(570,500);
  tap(1852,194);
  assert.deepEqual(totals(cart),{count:2,cash:2198,card:2264});
  tap(1745,194);
  tap(350,510);
  assert.equal(cart.length,2);
  tap(1182,194);
  assert.deepEqual(totals(cart),{count:1,cash:199,card:205});
  tap(1745,194);
  assert.deepEqual(cart,[]);
  tap(120,530);
  tap(1852,96);
  assert.deepEqual(totals(cart),{count:0,cash:0,card:0});
  assert.equal(cashierAction(1200,1000,cart,products),undefined);
});

test('the camera tracks continuously from the scanner to the new cart row', async () => {
  const {checkoutPose, ENTER, READ, FRONT} = await import('../tools/scan-stage.js');
  // At 24 fps no frame should skip across the register or snap to a new lens.
  const start=ENTER+1.55;
  let previous=checkoutPose(start);
  assert.ok(previous[0] < -280);
  for(let i=1; start+i/24<=FRONT; ++i) {
    const now=start+i/24;
    const p=checkoutPose(now);
    assert.ok(p.every(Number.isFinite));
    const step=p.map((n,k)=>Math.abs(n-previous[k]));
    assert.ok(Math.hypot(...step.slice(0,3))<18,'camera target jumped at '+now);
    assert.ok(step[3]<.03 && step[4]<.03,'camera angle jumped at '+now);
    assert.ok(step[5]<15 && step[6]<15,'framing jumped at '+now);
    if(now<READ)assert.ok(p[0]>=previous[0]);
    previous=p;
  }
  const [x,y]=checkoutPose(READ);
  assert.ok(x>75 && y>260,'the row should appear inside the close-up');
  assert.equal(checkoutPose(FRONT)[0],0);
});
