const {test}=require('node:test');
const assert=require('node:assert/strict');
const scenes=import('../assets/store/scenes.js');
const checkout=import('../tools/checkout.js');
const catalogs=import('../tools/business-catalog.js');

test('All 16 latte combinations carry from the picker into both 3D prices',async()=>{
  const {lattePrice}=await scenes;
  const {cafeSale,catalogs:stores}=await catalogs;
  const {totals,scan}=await checkout;
  const sizes=['Small','Medium','Large','XL'];
  const milks=['Whole','Oat','Almond','Coconut'];
  for(const [i,size] of sizes.entries())for(const [j,milk] of milks.entries()){
    const amount=lattePrice(i,j);
    assert.equal(amount,450+50*i+[0,50,50,75][j]);
    const sale=cafeSale({amount,size,milk});
    assert.ok(sale[1].item.options.includes(size)&&sale[1].item.options.includes(milk.toLowerCase()));
    assert.deepEqual(totals(sale),{count:2,cash:350+amount,card:361+Math.round(amount*1.03)});
    const next=scan(sale,'latte',stores.cafe.catalog);
    assert.equal(next.length,3);
    assert.equal(totals(next).cash,800+amount);
  }
});
test('The grocery scene prints the exact catalog products and prices',async()=>{
  const {items}=await scenes;
  const {products}=await checkout;
  assert.equal(items.length,products.length);
  for(const [,name,pack,cash,card,code] of items){
    const product=products.find(p=>p.code===code);
    assert.deepEqual({name,pack,cash,card,code},{name:product.name,pack:product.pack,cash:product.cash,card:product.card,code:product.code});
  }
});
test('The convenience display total matches the 3D customer cart',async()=>{
  const {catalogs:stores,sampleCart}=await catalogs;
  const {totals}=await checkout;
  assert.deepEqual(totals(sampleCart(stores.convenience)),{cash:1047,card:1078,count:3});
});
