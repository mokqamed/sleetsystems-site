const {test}=require('node:test');
const assert=require('node:assert/strict');
const {eligible,visit,schedule}=require('../lib/visits.mjs');
const {quote,choices,amount}=require('../assets/counter/pricing.mjs');
const fs=require('node:fs');

test('Volume boundaries and optional printer never imply a partial payment for placement',()=>{
  for(const [entry,first] of [['0','purchase'],['$19,999.99','purchase'],['20000','review'],['30,000','review'],['39999.99','review'],['40000','placement']]){
    const n=amount(entry);
    assert.equal(choices(n)[0],first);
    for(const printer of [true,false]){
      assert.equal(quote(n,'purchase',printer).price,printer?989:899);
      if(first==='review')assert.equal(quote(n,first,printer).price,null);
      if(first==='placement')assert.equal(quote(n,first,printer).price,printer?90:0);
    }
  }
  for(const bad of ['','-2','1.999','12,34','1e10'])assert.equal(amount(bad),null);
  assert.equal(quote(1999999,'placement',false),null);
  assert.equal(quote(4000000,'placement','false'),null);
});

test('Service area includes the 50-mile edge plus all five boroughs',()=>{
  const origin={x:-73.883664997168,y:40.960204594221};
  const point=miles=>({...origin,y:origin.y+miles/3958.7613*180/Math.PI});
  assert(eligible(origin,'36119'));
  assert(eligible(point(49.999),'36119'));
  assert(!eligible(point(50.001),'36119'));
  for(const code of ['36005','36047','36061','36081','36085'])assert(eligible(point(65),code));
  assert(!eligible({x:-73.9},'36061'));
});

test('Eastern dates are independent of viewer time zone and DST',()=>{
  for(const date of ['2027-03-13T11:00Z','2027-11-06T10:00Z','2026-12-12T11:00Z']){
    const window=schedule(new Date(date));
    assert(window.length>=24);
    for(const day of window){
      const dow=new Date(day.key+'T12:00:00Z').getUTCDay();
      assert.notEqual(dow,0);
      assert.equal(day.slots.length,12);
      assert.equal(day.slots[0].hour,7);
      assert.equal(day.slots.at(-1).hour,18);
      assert.deepEqual(day.slots.filter(t=>t.busy).map(t=>t.hour),[1,3].includes(dow)?[10,11,12]:[]);
    }
  }
  assert.equal(schedule(new Date('2026-12-15T16:45Z'))[0].slots[0].hour,12);
  assert.equal(schedule(new Date('2026-12-15T23:01Z'))[0].key,'2026-12-16');
});
const clock=()=>new Date('2026-12-12T18:00Z');
const location=async()=>({address:'218 ROBERTS AVE, YONKERS, NY, 10703',eligible:true});
const form={action:'book',monthlyCardVolumeRange:'30to40',address:'218 Roberts Avenue, Yonkers, NY 10703',matched:'218 ROBERTS AVE, YONKERS, NY, 10703',
 business:'Demo',person:'Store Owner',phone:'914-555-0100',email:'test@example.com',slot:'2026-12-14T13:00'};
test('Server rechecks the address, date, time, contact and volume before writing',async()=>{
  const db={reserve:()=>assert.fail('invalid booking')};
  for(const slot of ['2026-12-12T13:00','2026-12-13T09:00','2026-12-14T10:00','2026-12-16T12:00','2026-12-15T19:00','2026-12-14T13:30','2027-03-24T13:00']){
    assert.equal((await visit({...form,slot},db,location,clock)).status,409);
  }
  for(const extra of [{person:' '},{phone:'bad'},{email:'x'},{offer:{cents:1,choice:'placement',printer:false}}]){
    assert.equal((await visit({...form,...extra},db,location,clock)).status,400);
  }
  assert.equal((await visit(form,db,async()=>null,clock)).status,422);
  assert.equal((await visit(form,db,async()=>({eligible:false}),clock)).body.eligible,false);
  assert.equal((await visit({...form,matched:'other'},db,location,clock)).status,409);
});
test('a standalone booking needs a range and the only source of exact volume is a validated offer',async()=>{
  const rows=[];
  const db={reserve:request=>{rows.push(request);return true}};
  for(const value of [undefined,null,{},'toString','40', ['40plus']]){
    const result=await visit({...form,monthlyCardVolumeRange:value},db,location,clock);
    assert.equal(result.status,400);
  }
  assert.equal(rows.length,0);
  await visit({...form,monthlyCardVolumeCents:10},db,location,clock);
  assert.equal(rows[0].monthlyCardVolumeRange,'30to40');
  assert.equal(rows[0].monthlyCardVolumeCents,undefined);
  await visit({...form,offer:{cents:4100000,choice:'placement',printer:false}},db,location,clock);
  assert.equal(rows[1].offer.cents,4100000);
  assert.equal(rows[1].monthlyCardVolumeRange,undefined);
});
test('carrying an offer into booking requires the same store and contact',()=>{
  const {sameQuoteContact}=require('../assets/counter/pricing.mjs');
  assert.equal(sameQuoteContact(form,{...form,business:' DEMO ',phone:'+1 (914) 555-0100'}),true);
  for(const key of ['person','phone','business','email'])assert.equal(sameQuoteContact(form,{...form,[key]:'different'}),false);
  assert.equal(sameQuoteContact(null,form),false);
});
test('Competing stores cannot both take a time. Availability excludes contact info.',async()=>{
  const rows=new Map();
  const db={taken:()=>new Set(rows.keys()),reserve:r=>{if(rows.has(r.slot))return false;rows.set(r.slot,r);return true}};
  const results=await Promise.all([1,2].map(()=>visit(form,db,location,clock)));
  assert.deepEqual(results.map(r=>r.status).sort(),[201,409]);
  const {body}=await visit({...form,action:'check'},db,location,clock);
  assert(body.days.flatMap(d=>d.slots).find(t=>t.id===form.slot).busy);
  assert(!JSON.stringify(body).includes(form.email));
});
test('Model includes both SleetPOS screens and a freestanding base',()=>{
  const data=fs.readFileSync('assets/counter/register.glb');
  assert.equal(data.toString('ascii',0,4),'glTF');
  const doc=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)));
  assert.deepEqual(doc.images.map(x=>x.name).sort(),['current_customer_cart','current_register_cafe']);
  for(const part of ['Plinth','Column shell','Lower cable door','Operator hinge','Customer hinge','Power switch']){
    assert(doc.nodes.some(n=>n.name===part && Number.isInteger(n.mesh)),part);
  }
  for(const side of ['Cashier','Customer']){
    const children=doc.nodes.find(n=>n.name===side).children.map(i=>doc.nodes[i]);
    for(const part of ['Bezel','Display frame','Rear shell','Mounting plate']){
      assert(children.some(n=>n.name.split('.')[0]===part && Number.isInteger(n.mesh)),side+' '+part);
    }
  }
  assert.equal(doc.nodes.filter(n=>n.name.startsWith('USB shell')).length,2);
  assert(!doc.images.some(i=>i.uri));
});

test('Customer LCD maps the active 736 rows and leaves the cashier UVs unchanged',()=>{
  const glb=fs.readFileSync('assets/counter/register.glb');
  const end=20+glb.readUInt32LE(12);
  const doc=JSON.parse(glb.toString('utf8',20,end));
  for(const [name,bottom] of [['Customer display',734/768],['Register display',1]]){
    const part=doc.nodes.find(n=>n.name===name);
    const attr=doc.meshes[part.mesh].primitives[0].attributes.TEXCOORD_0;
    const acc=doc.accessors[attr],view=doc.bufferViews[acc.bufferView];
    assert.equal(acc.componentType,5126);
    const off=end+8+(view.byteOffset||0)+(acc.byteOffset||0);
    const v=Array.from({length:acc.count},(_,i)=>glb.readFloatLE(off+(view.byteStride||8)*i+4));
    assert(Math.abs(Math.min(...v))<1e-6,name+' top');
    assert(Math.abs(Math.max(...v)-bottom)<1e-6,name+' bottom');
  }
});
