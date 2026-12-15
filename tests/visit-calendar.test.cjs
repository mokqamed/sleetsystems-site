const {test}=require('node:test');
const assert=require('node:assert/strict');
const {availableDates,monthDays}=require('../assets/counter/visit-calendar.mjs');
const {formatPhone}=require('../assets/counter/contact-inputs.mjs');
const {schedule}=require('../lib/visits.mjs');

test('Visit months include leap days and roll over at New Year without moving Eastern dates',()=>{
  assert.equal(monthDays('2028-02').at(-1),'2028-02-29');
  assert.equal(monthDays('2027-02').length,28);
  assert.equal(monthDays('2026-12')[0],'2026-12-01');
  const result=availableDates(schedule(new Date('2026-12-14T00:15:00Z')));
  assert.deepEqual(result.months,['2026-12','2027-01']);
  assert.equal(result.selected,'2026-12-14');
  assert(!result.open.has('2026-12-20'));
  assert.deepEqual(result.open.get(result.selected).slots.filter(t=>t.busy).map(t=>t.hour),[10,11,12]);
});

test('Calendar keeps a chosen day on refresh only if at least one visit is still open',()=>{
  const days=schedule(new Date('2026-12-14T09:00:00Z'));
  const target=days[1];
  assert.equal(availableDates(days,target.key).selected,target.key);
  for(const slot of target.slots)slot.busy=true;
  const refreshed=availableDates(days,target.key);
  assert.equal(refreshed.selected,days[0].key);
  assert(!refreshed.open.has(target.key));
  assert.equal(availableDates([target]).selected,undefined);
  assert.equal(availableDates([]).keys.length,0);
});

test('US phone formatting handles partial input, paste and contact autofill without truncation',()=>{
  for(const [raw,expected] of [
    ['',''],['9','(9'],['914','(914) '],['91455','(914) 55'],['9145550','(914) 555-0'],
    ['9145550123','(914) 555-0123'],['+1 (914) 555-0123','(914) 555-0123'],
    ['19145550123','(914) 555-0123'],['914.555.0123','(914) 555-0123'],
    ['91455501234','91455501234'],['9145550123 x5','9145550123 x5']
  ]) assert.equal(formatPhone(raw),expected);
});
