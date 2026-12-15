const {test}=require('node:test');
const assert=require('node:assert/strict');
const {validatedInterest,interestForSubmission}=require('../assets/store/interest.mjs');
const {visit}=require('../lib/visits.mjs');

const activity={
  consent:true, pages:['home','pricing'], features:['lunch','lemon','kitchen-display'],
  interactions:['scroll','processing','inside'], visits:2, engagements:7,
  source:'google', medium:'paid'
};

test('Sales interest requires explicit linking consent and recognized activity',()=>{
  for(const value of [null,undefined,[],123,'yes',{...activity,consent:false},
    {...activity,consent:1},{...activity,consent:'true'},Object.create(activity),
    {consent:true,source:'search',visits:2},
    {consent:true,pages:['/address?email=a@b.com'],features:'checkout',interactions:[{}]}]){
    assert.equal(validatedInterest(value),null);
  }
  assert.deepEqual(validatedInterest(activity),activity);
});

test('Only allowlisted sales interest codes survive and all lists and counts are bounded',()=>{
  const value=validatedInterest({
    ...activity, pages:['Home',' home ','sample@example.com','pricing','/signup?email=sample@example.com'],
    features:['lemon','lunch','customer','kitchen-display','shelf-label','checkout','pricing','clock','wallet'],
    interactions:[null,{},['call'],'192.0.2.1','CALL','replay','call','Meet online'],
    source:'  GoOGLe  ',medium:' CPC ',visits:100000,engagements:100000,
    clientId:'visitor',ip:'192.0.2.1',device:'phone',referrer:'https://example.com',utm_campaign:'campaign'
  });
  assert.deepEqual(value,{...activity,visits:50,engagements:200,
    features:['lemon','lunch','customer','kitchen-display','shelf-label','checkout','pricing','clock'],
    interactions:['call','replay']});
  assert.deepEqual(validatedInterest(value),value);
  assert.deepEqual(validatedInterest({...activity,visits:-4,engagements:'555',source:'https://example.com',medium:{}}),
    {...activity,visits:1,engagements:0,source:'other',medium:'other'});
});

test('The browser attachment is optional and checks consent afresh for every submission',()=>{
  const original=globalThis.window;
  try{
    globalThis.window={};
    assert.deepEqual(interestForSubmission(),{});
    window.SleetPrivacy={interest:()=>({...activity,email:'sample@example.com'})};
    assert.deepEqual(interestForSubmission(),{salesInterest:activity});
    window.SleetPrivacy.interest=()=>({...activity,consent:false});
    assert.deepEqual(interestForSubmission(),{});
    window.SleetPrivacy.interest=()=>{throw Error('Preferences unavailable')};
    assert.deepEqual(interestForSubmission(),{});
  }finally{
    if(original===undefined)delete globalThis.window;
    else globalThis.window=original;
  }
});

test('Pricing and bookings store a sanitized optional summary, never echo it or require it',async()=>{
  const clock=()=>new Date('2026-12-14T09:00:00Z');
  const address='350 5th Ave, New York, NY 10118';
  const lookup=async()=>({address,eligible:true});
  const details={business:'Sample',person:'Store Owner',phone:'(914) 555-0100',email:'sample@example.com'};
  for(const raw of [undefined, {...activity,consent:false}, {...activity,email:'sample@example.com'}]){
    const rows=[];
    const db={savePricing:row=>rows.push(row),reserve:row=>{rows.push(row);return true},taken:()=>new Set()};
    const interest=raw===undefined?{}:{salesInterest:raw};
    for(const request of [
      {action:'pricing',volume:'20000'},
      {action:'book',monthlyCardVolumeRange:'under20',address,matched:address,slot:'2026-12-14T13:00'}
    ]){
      const result=await visit({...details,...request,...interest},db,lookup,clock);
      assert.equal(result.status,201);
      assert.ok(!('salesInterest' in result.body));
    }
    assert.equal((await visit({action:'check',address,...interest},db,lookup,clock)).status,200);
    assert.equal(rows.length,2);
    for(const row of rows){
      if(raw?.consent)assert.deepEqual(row.salesInterest,activity);
      else assert.ok(!('salesInterest' in row));
    }
  }
});
