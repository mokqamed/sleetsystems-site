const {test}=require('node:test');
const assert=require('node:assert/strict');
const cafe=import('../assets/store/cafe-pass.js');
const till=import('../assets/store/order-screen.js');
const counter=import('../assets/store/counter-order.js');

test('Daybreak starts with a croissant and a small latte, matching its existing wallet movie',async()=>{
  const {cafeExample,cafeReward}=await cafe;
  const cart=cafeExample();
  assert.equal(cart[0].item.code,'croissant');
  assert.equal(cart[1].item.options,'Small, whole milk');
  assert.deepEqual(cafeReward(cart),{count:2,initial:74,amount:800,earned:8,balance:82});
});
test('The same customized sale awards the same points when replayed or viewed on either wallet',async()=>{
  const {cafeExample,cafeReward}=await cafe;
  const {serviceItem}=await counter;
  const cart=cafeExample();
  cart[1].item=serviceItem(cart[1].item.original,2,1);
  const previous=structuredClone(cart);
  assert.deepEqual(cafeReward(cart),{count:2,initial:74,amount:950,earned:9,balance:83});
  assert.deepEqual(cafeReward(cart,'Card'),{count:2,initial:74,amount:979,earned:9,balance:83});
  assert.equal(cafeReward(cart).balance,83);
  assert.deepEqual(cart,previous);
});
test('Quantity, removals and an empty sale update the example without accumulating points',async()=>{
  const {cafeExample,cafeReward}=await cafe;
  const {adjust}=await till;
  const cart=cafeExample();
  const two=adjust(cart,'croissant',1);
  assert.deepEqual(cafeReward(two),{count:3,initial:74,amount:1150,earned:11,balance:85});
  assert.equal(cafeReward(adjust(two,'croissant',-2)).earned,4);
  assert.deepEqual(cafeReward([]),{count:0,initial:74,amount:0,earned:0,balance:74});
});
test('The rewards estimate uses the base subtotal even where card pricing crosses the next dollar',async()=>{
  const {cafeReward}=await cafe;
  const {catalogs}=await till;
  const muffin=catalogs.cafe.catalog.find(p=>p.code==='muffin');
  const cart=[{item:muffin,qty:5}];
  assert.equal(cafeReward(cart).amount,1875);
  assert.deepEqual(cafeReward(cart,'Card'),{count:5,initial:74,amount:1930,earned:18,balance:92});
});
