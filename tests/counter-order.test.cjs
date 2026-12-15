const {test}=require('node:test');
const assert=require('node:assert/strict');
const screen=import('../assets/store/order-screen.js');
const service=import('../assets/store/counter-order.js');

test('Hot and iced coffees keep distinct menu prices and selected modifiers',async()=>{
  const {catalogs}=await screen;
  const {serviceItem}=await service;
  const ids=new Set();
  for(const base of catalogs.cafe.catalog.filter(item=>['latte','iced'].includes(item.code))){
    for(const [i,size] of ['Small','Medium','Large','XL'].entries()){
      for(const [j,milk] of ['whole','oat','almond','coconut'].entries()){
        const item=serviceItem(base,i,j);
        assert.equal(item.original,base);
        assert.equal(item.cash,(base.code==='iced'?500:450)+50*i+[0,50,50,75][j]);
        assert.equal(item.card,Math.round(item.cash*1.03));
        assert.equal(item.options,size+', '+milk+' milk');
        ids.add(item.code);
      }
    }
  }
  assert.equal(ids.size,32);
});
test('Changing one customized coffee leaves the other drink and its photo alone',async()=>{
  const {catalogs,totals,adjust}=await screen;
  const {serviceItem}=await service;
  const latte=catalogs.cafe.catalog.find(item=>item.code==='latte');
  const large=serviceItem(latte,2,1),small=serviceItem(latte,0,0);
  const sale=[{item:large,qty:1},{item:small,qty:1}];
  const changed=adjust(sale,large.code,1);
  assert.deepEqual(totals(changed),{count:3,cash:1650,card:1700});
  const remaining=adjust(changed,large.code,-2);
  assert.equal(remaining.length,1);
  assert.equal(remaining[0].item.original,latte);
  assert.deepEqual(totals(remaining),{count:1,cash:450,card:464});
});
test('All shelf layouts include both prices and honor the barcode and size switches',async()=>{
  const {shelfTemplate}=await import('../assets/store/grocery-demo.js');
  for(let i=0;i<3;i++)for(const barcode of [true,false])for(const pack of [true,false]){
    const {elements,wIn,hIn}=shelfTemplate(i,barcode,pack);
    assert.equal(wIn,2.25);
    assert.equal(hIn,1.25);
    const fields=elements.map(field=>field.type);
    for(const name of ['name','cashPrice','cardPrice'])assert(fields.includes(name));
    assert.equal(fields.includes('barcode'),barcode);
    assert.equal(fields.includes('barcodeDigits'),barcode);
    assert.equal(fields.includes('packSize'),pack);
    assert.deepEqual(elements.filter(field=>field.type==='customText').map(f=>f.text),['CASH','CARD']);
    for(const {x,y,w,h} of elements)assert(x>=0&&y>=0&&x+w<=1&&y+h<=1);
  }
});
test('The browser bundle and register have the same product keys, prices and initial menu order',async()=>{
  const {catalogs}=await screen;
  const source=await import('../tools/business-catalog.js');
  assert.deepEqual(catalogs,source.catalogs);
});
