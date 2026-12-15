const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,existsSync}=require('node:fs');
const {resolve}=require('node:path');
const source=f=>readFileSync(resolve(__dirname,'..',f),'utf8');
const home=source('product/index.html');
const player=source('product/features/index.html');

test('Inside SleetPOS connects all feature groups to separate demos',()=>{
  const demos=home.split('id="demo-rail">')[1].split('<div class="more-products">')[0];
  const slides=demos.split('<div class="reel"').slice(1);
  const keys=new Set();
  for(const slide of slides){
    const tiles=[...slide.matchAll(/href="\/features\/#f-([\w-]+)" class="chapter /g)];
    assert.equal(tiles.length,4);
    for(const [,id] of tiles){
      assert(!keys.has(id),id);
      keys.add(id);
      assert.ok(player.includes('data-key="'+id+'"'),id);
    }
  }
  assert.equal(keys.size,12);
  for(const group of player.split('data-choices="').slice(1)){
    const ids=[...group.matchAll(/data-key="([\w-]+)"/g)].map(m=>m[1]);
    assert.ok(ids.some(id=>keys.has(id)),group.split('"')[0]);
  }
  assert.equal((home.match(/aria-controls="demo-rail"/g)||[]).length,2);
});
test('Prev and next use the same player and retain the two wallet phone views',()=>{
  const s=player;
  assert.equal((s.match(/<video\b/g)||[]).length,1);
  assert.equal((s.match(/data-step="-1"/g)||[]).length,1);
  assert.equal((s.match(/data-step="1"/g)||[]).length,1);
  assert.doesNotMatch(s,/<video[^>]*\bloop\b/);
  const ids=[...s.matchAll(/data-(?:key|phone)="([\w-]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,28);
  for(const id of ids){
    for(const ext of ['webp','mp4'])assert(existsSync(resolve(__dirname,'..','assets/counter/features',id+'.'+ext)),id);
  }
});

test('Old review links preserve the requested demo and use the current gallery',()=>{
  const route=source('assets/counter/creative-review.html');
  assert.ok(route.includes("location.replace('/features/' + location.search + location.hash)"));
  assert.doesNotMatch(route,/data-key=/);
});
