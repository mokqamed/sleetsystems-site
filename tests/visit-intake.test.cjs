const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {saveVisitRequest,RequestLimit}=require('../lib/visit-intake.mjs');
const {visit}=require('../lib/visits.mjs');

const base={
  business:'Test Market',person:'Test Owner',email:'owner@example.com',phone:'9145550100',
  created:'2026-12-14T17:00:00.000Z',monthlyCardVolumeCents:2500000,
};
const booking={...base,slot:'2026-12-15T14:00',address:'123 Main Street'};
function fixture(){
  const rows=new Map(), sent=[];
  const db={
    collection:name=>({doc:id=>({
      id,path:name+'/'+id,update:async fields=>Object.assign(rows.get(name+'/'+id),fields)
    })}),
    async runTransaction(run){
      const get=ref=>({ref,exists:rows.has(ref.path),data:()=>rows.get(ref.path)});
      const pending=[];
      const result=await run({
        get,getAll:(...refs)=>refs.map(get),
        set:(ref,data)=>pending.push([ref.path,data]),
        create(ref,data){assert(!rows.has(ref.path));pending.push([ref.path,data])}
      });
      for(const [key,value] of pending)rows.set(key,value);
      return result;
    }
  };
  const send=async(kind,record,audience,opts)=>sent.push({kind,audience,id:opts.requestId});
  const options={db,requestId:randomUUID(),network:'192.0.2.51',secret:'x'.repeat(64),send,now:100};
  return {rows,sent,options};
}

test('A retry ignores timestamp and optional tracking changes but cannot claim another booking',async()=>{
  const {rows,sent,options}=fixture();
  assert.deepEqual(await saveVisitRequest('booking',booking,options),{merchantNotified:true});
  const retry={...booking,created:'2026-12-14T17:00:30.000Z',salesInterest:{source:'direct'}};
  assert.deepEqual(await saveVisitRequest('booking',retry,options),{merchantNotified:true});
  assert.equal(await saveVisitRequest('booking',{...booking,email:'other@example.com'},options),false);
  assert.equal(await saveVisitRequest('booking',booking,{...options,requestId:randomUUID()}),false);
  assert.equal(sent.length,2);
  const saved=rows.get('salesVisits/'+booking.slot);
  assert(saved.salesNotified && saved.merchantNotified);
  assert.equal(saved.email,base.email);
  assert(!JSON.stringify(saved).includes(options.requestId));
});

test('Only committed requests send, and a single delivery failure never cancels a saved request',async t=>{
  t.mock.method(console,'warn',()=>{});
  const {rows,sent,options}=fixture();
  const down={runTransaction:async()=>{throw Error('offline')},collection:options.db.collection};
  await assert.rejects(saveVisitRequest('pricing',base,{...options,db:down}),/offline/);
  assert.equal(sent.length,0);
  for(const role of ['merchant','sales']){
    const cfg={...options,requestId:randomUUID(),send:async(...args)=>{
      assert([...rows.keys()].some(name=>name.startsWith('salesPricingRequests/')));
      await options.send(...args);
      if(args[2]===role)throw Error('mail offline');
    }};
    for(let i=0;i<2;i++)assert.deepEqual(await saveVisitRequest('pricing',base,cfg),{merchantNotified:role!=='merchant'});
    const saved=rows.get('salesPricingRequests/'+sent.at(-1).id);
    assert.equal(saved.salesNotified,role!=='sales');
    assert.equal(saved.merchantNotified,role!=='merchant');
  }
  assert.equal(sent.length,4);
});

test('Mailbox and network counters expire independently of cleanup and contain no raw identifiers',async()=>{
  const {rows,sent,options}=fixture();
  const submit=(email,extra)=>saveVisitRequest('pricing',{...base,email},{...options,requestId:randomUUID(),...extra});
  for(let i=0;i<5;i++)await submit(base.email);
  await assert.rejects(submit(base.email.toUpperCase()),RequestLimit);
  for(let i=5;i<30;i++)await submit(i+'@example.com');
  await assert.rejects(submit('next@example.com'),RequestLimit);
  assert.equal(sent.length,60);
  for(const [key,data] of rows)if(key.startsWith('visitRequestLimits/')){
    assert.match(key,/^visitRequestLimits\/[0-9a-f]{64}$/);
    assert.deepEqual(Object.keys(data).sort(),['count','expiresAt','until']);
    assert.equal(data.expiresAt.getTime(),data.until);
  }
  await submit(base.email,{now:options.now+3600000});
  assert.equal(sent.length,62);
});

test('Pricing and booking reject malformed or multiple recipients before any lookup or save',async()=>{
  for(const email of ['a,b@example.com','a<b>@example.com','a;cc@example.com','a..b@example.com','a\nb@example.com']){
    for(const action of ['pricing','book']){
      const result=await visit({...base,action,email,address:booking.address,volume:'10000'}, {},()=>assert.fail('Unexpected lookup'));
      assert.equal(result.status,400);
    }
  }
});
