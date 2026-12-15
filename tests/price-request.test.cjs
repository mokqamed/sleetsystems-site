const {test}=require('node:test');
const assert=require('node:assert/strict');
const {visit}=require('../lib/visits.mjs');

const clock=()=>new Date('2026-12-12T17:00:00.000Z');
const request={
  action:'pricing',business:'Test Store',person:'Sample Merchant',
  phone:'(914) 555-0100',email:'store@example.com',volume:'$23,000'
};
const price=(body,savePricing)=>visit(body,{savePricing},()=>assert.fail('Pricing should not invoke address lookup.'),clock);

test('Pricing needs complete contact details and a valid card volume before storing or quoting',async()=>{
  for(const invalid of [
    {business:'   '},{business:'x'.repeat(101)},{person:null},{person:'A\nB'},
    {phone:'(914)555-01'},{email:'a@b@c.net'},{email:'sample@invalid'},
    {volume:''},{volume:-1},{volume:'-1'},{volume:'2,05'},{volume:'1e6'},
    {volume:'25.123'},{volume:'not available'},{volume:['500']},{volume:undefined}
  ]){
    const result=await price({...request,...invalid},()=>assert.fail('Invalid request saved'));
    assert.equal(result.status,400,JSON.stringify(invalid));
    assert.deepEqual(Object.keys(result.body),['error']);
  }
});

test('Pricing saves normalized contacts and server-calculated options, without echoing personal details',async()=>{
  for(const [volume,cents,options] of [
    ['0',0,[['purchase',899]]],
    ['$19,999.99',1999999,[['purchase',899]]],
    ['20000',2000000,[['review',null],['purchase',899]]],
    ['39999.99',3999999,[['review',null],['purchase',899]]],
    ['40,000',4000000,[['placement',0],['purchase',899]]]
  ]){
    const offers=options.map(([choice,price])=>({cents,choice,printer:false,price}));
    const records=[];
    const result=await price({...request,business:'  Test Store  ',volume,offers:[],choice:'placement',price:1,slot:'bogus'},
      async r=>records.push(r));
    assert.deepEqual(records,[{
      business:request.business,person:request.person,phone:request.phone,email:request.email,
      created:clock().toISOString(),monthlyCardVolumeCents:cents,offers
    }]);
    assert.deepEqual(result,{status:201,body:{offers}});
  }
});

test('A failed lead write cannot produce an offer',async()=>{
  await assert.rejects(price(request,async()=>{throw new Error('Storage unavailable')}),/Storage unavailable/);
});
