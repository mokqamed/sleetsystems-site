const test = require('node:test');
const assert = require('node:assert/strict');
const {signupVerifier, signupEmail} = require('../lib/signup-verification.mjs');
const email = 'first+store@example.com';
const network = '192.0.2.4';
const secret = 'test-only-server-secret-at-least-32-bytes';

// Serialized reads and writes exercise the same transactional contract as Firestore.
// Mutating a returned snapshot must not change the store before commit.
function fixture() {
  let clock = Date.parse('2026-12-14T13:00Z'), queue = Promise.resolve();
  const docs = new Map(), outbox = [];
  const db = {
    collection(name) { assert.equal(name,'signupVerifications'); return {doc:id=>id}; },
    runTransaction(work) {
      const run = queue.then(async()=>{
        const changes = new Map();
        const get = ref => ({data:()=>structuredClone(docs.get(ref))});
        const result = await work({get,getAll:(...refs)=>refs.map(get),set:(ref,row)=>changes.set(ref,structuredClone(row))});
        changes.forEach((row,ref)=>docs.set(ref,row));
        return result;
      });
      queue = run.catch(()=>{});
      return run;
    }
  };
  const create = (deliver=async(to,code,id)=>outbox.push({to,code,id}))=>signupVerifier({db,secret,deliver,now:()=>clock});
  return {db,docs,create,outbox,advance:ms=>clock+=ms,now:()=>clock,...create()};
}
function wrong(code){return code==='000000'?'111111':'000000'}

test('normalize a single recipient and refuse malformed addresses', ()=>{
  assert.equal(signupEmail('  FIRST+store@Example.COM  '), email);
  for(const value of [null,[],{},'test@example','bad..alias@example.com','a@example.com,b@example.com','foo\nb@example.com','a'.repeat(70)+'@example.com']){
    assert.equal(signupEmail(value),null);
  }
  assert.throws(()=>signupVerifier({db:fixture().db,secret:'short'}));
});
test('an email code grants only one signup for the same email, even with simultaneous requests',async()=>{
  const f=fixture();
  const {challengeId}=await f.send(email,network);
  const [{code,to}]=f.outbox;
  assert.equal(to,email);
  assert.match(code,/^\d{6}$/);
  const store=JSON.stringify([...f.docs]);
  for (const value of [code,email,network,challengeId,secret]) assert(!store.includes('"'+value+'"'));
  assert.equal((await f.verify('other@example.com',challengeId,code)).status,410);
  assert.equal((await f.verify(email,'f'.repeat(64),code)).status,410);
  const results=await Promise.all([f.verify(email,challengeId,code),f.verify(email,challengeId,code)]);
  assert.deepEqual(results.map(r=>r.status),[200,410]);
  const {verificationToken:token}=results[0];
  assert(token && !JSON.stringify([...f.docs]).includes(token));
  for(const bad of ['','x',undefined,{},'c'.repeat(64),challengeId])assert.equal(await f.consume(email,bad),null);
  assert.equal(await f.consume('other@example.com',token),null);
  assert.deepEqual(await Promise.all([f.consume(email,token),f.consume(email,token)]),[f.now(),null]);
});
test('expiration is enforced even when physical cleanup is delayed', async()=>{
  const f=fixture();
  const first=await f.send(email,network);
  f.advance(600000);
  assert.equal((await f.verify(email,first.challengeId,f.outbox[0].code)).status,410);
  const next=await f.send(email,network);
  const grant=await f.verify(email,next.challengeId,f.outbox[1].code);
  f.advance(1800000);
  assert.equal(await f.consume(email,grant.verificationToken),null);
});
test('five failed guesses retire the challenge and a new challenge replaces the old one',async()=>{
  const f=fixture();
  const first=await f.send(email,network);
  const {code}=f.outbox[0];
  for(let i=1;i<=5;i++)assert.equal((await f.verify(email,first.challengeId,wrong(code))).status,i===5?410:400);
  assert.equal((await f.verify(email,first.challengeId,code)).status,410);
  f.advance(60000);
  const second=await f.send(email,network);
  f.advance(60000);
  const third=await f.send(email,network);
  assert.notEqual(f.outbox[1].id,f.outbox[2].id);
  assert.equal((await f.verify(email,second.challengeId,f.outbox[1].code)).status,410);
  assert.equal((await f.verify(email,third.challengeId,f.outbox[2].code)).status,200);
});
test('an interrupted resend cannot activate an undelivered code or erase a valid one',async()=>{
  const f=fixture();
  const {challengeId}=await f.send(email,network);
  f.advance(60000);
  const broken=f.create(async()=>{throw Error('delivery interrupted')});
  await assert.rejects(broken.send(email,network));
  assert.equal((await f.send(email,network)).status,429);
  assert.equal((await f.verify(email,challengeId,f.outbox[0].code)).status,200);
});
test('send limits survive concurrent requests, new sessions and a new delivery address',async()=>{
  const f=fixture();
  const sent=await Promise.all([f.send(email,network),f.create().send(email,network)]);
  assert.deepEqual(sent.map(s=>s.status),[200,429]);
  assert.equal(sent[1].retryAfter,60);
  for(let i=1;i<5;i++){f.advance(60000);assert.equal((await f.send(email,network)).status,200)}
  f.advance(60000);
  assert.equal((await f.send(email,'192.0.2.5')).status,429);
  for(let i=0;i<55;i++)assert.equal((await f.send(i+'@example.com',network)).status,200);
  assert.equal((await f.send('blocked@example.com',network)).status,429);
  assert.equal(f.outbox.length,60);
  f.advance(3600000);
  assert.equal((await f.send(email,network)).status,200);
});
