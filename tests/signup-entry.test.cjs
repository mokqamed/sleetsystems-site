const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const read = file => readFileSync(join(__dirname, '..', file), 'utf8');
const signup = read('product/signup/index.html');

test('merchants can choose signup or an independent visit from every marketing header', () => {
  for (const page of ['', 'features/', 'partnerships/', 'support/', 'dual-pricing/', 'websites/', 'store-signage/']) {
    const header = read('product/' + page + 'index.html').split('</header>')[0];
    assert.match(header, /href="\/signup\/">Sign up</, page);
    assert.match(header, /class="visit-wide" href="\/book\/"/, page);
    assert.match(header, /class="visit-mobile" href="\/book\/"/, page);
  }
  assert.match(signup.split('</header>')[0], /href="\/book\/">Book a visit</);
});

const source = read('assets/store/signup-entry.js');

test('signup asks only for email, then a one-time code before the existing business form', () => {
  const first = signup.split('id="join-email"')[1].split('</form>')[0];
  assert.equal(first.match(/<input /g).length, 1);
  assert.match(first, /type="email"[^>]*required/);
  assert.doesNotMatch(first, /<select|type="password"|name=/);
  assert.match(signup, /id="join-verify"[^>]*method="post"[^>]*hidden/);
  assert.match(signup, /id="join-code"[^>]*autocomplete="one-time-code"[^>]*inputmode="numeric"/);
  assert.match(signup, /id="existing-signup" hidden/);
  assert.match(signup, /id="s-email"[^>]*readonly/);
  assert.doesNotMatch(signup+source, /join-fill|join-review|sample code|\/_preview|sessionStorage|localStorage|location\.hostname/i);
});

test('final signup requires the current agreement with both links and a volume range', () => {
  const version = read('api/signup.js').match(/const AGREEMENT_VERSION = "([^"]+)"/)[1];
  for (const doc of ['privacy','terms']) {
    assert.ok(read(doc+'/index.html').includes('<time datetime="'+version+'">'));
  }
  const label = signup.split('for="s-agreement"')[1].split('</label>')[0];
  const box = label.match(/<input [^>]+>/)[0];
  assert.ok(box.includes('id="s-agreement"') && box.includes('value="'+version+'"'));
  assert.match(box, /type="checkbox"[^>]*required/);
  assert.doesNotMatch(box, /checked/);
  assert.match(label, /href="\/terms"/);
  assert.match(label, /href="\/privacy"/);
  assert.match(source, /if \(!agreement\.reportValidity\(\)\) return/);
  assert.match(source, /if \(!form\.elements\.monthlyCardVolumeRange\.reportValidity\(\)\) return/);
});

// Minimal browser double. Exercise the actual event handlers with no network or timers.
function ui() {
  const requests = [], replies = [], elements = new Map();
  function byId(id) {
    if (!elements.has(id)) elements.set(id, {
      hidden: ['existing-signup', 'join-verify', 'join-login'].includes(id),
      validity: {valid:true}, value:'', textContent:'', style:{},
      focus(){}, select(){}, setAttribute(){}, removeAttribute(){}, scrollIntoView(){},
      classList:{toggle(){},remove(){}},
      addEventListener(name, handler) { this[name] = handler; },
      querySelector: selector => byId(id+' '+selector),
    });
    return elements.get(id);
  }
  runInNewContext(source.replace(/^import .*?;/,'') , {
    bindPhone(){}, setTimeout(){}, clearTimeout(){}, URLSearchParams, location:{search:''},
    document:{getElementById:byId,querySelector:byId,querySelectorAll:()=>[]},
    fetch: async (url,options)=>{
      requests.push({url,method:options.method,body:JSON.parse(options.body)});
      const [status,body] = replies.shift();
      return {status,json:async()=>body};
    },
  });
  const submit = id => byId(id).submit({preventDefault(){}});
  async function send() {
    byId('join-address').value='Store@Example.com';
    replies.push([200,{ok:true,challengeId:'challenge',retryAfter:60}]);
    await submit('join-email');
  }
  async function verify(status,body) {
    const input = byId('join-code');
    input.value='012 345';
    input.input();
    replies.push([status,body]);
    await submit('join-verify');
  }
  return {byId,send,verify,requests,submit,replies};
}

test('only valid verification reaches business details, with paste, leading zero and retry support', async () => {
  const {byId,send,verify,requests}=ui();
  await send();
  assert.deepEqual(requests[0],{url:'/api/signup',method:'POST',body:{action:'send-code',email:'store@example.com'}});
  assert.equal(byId('join-resend').disabled,true);
  assert.equal(byId('existing-signup').hidden,true);
  await verify(400,{ok:false});
  assert.ok(byId('join-code-error').textContent);
  assert.equal(byId('existing-signup').hidden,true);
  await verify(200,{ok:true,verificationToken:'proof'});
  assert.deepEqual(requests[2].body,{action:'verify-code',email:'store@example.com',challengeId:'challenge',code:'012345'});
  assert.equal(byId('existing-signup').hidden,false);
  assert.equal(byId('s-email').value,'store@example.com');
  assert.equal(byId('join-code').value,'');
  byId('s-password').value='test';
  byId('s-agreement').checked=true;
  byId('s-store').value='My Shop';
  byId('s-email-change').click();
  assert.equal(byId('existing-signup').hidden,true);
  assert.equal(byId('s-password').value,'');
  assert.equal(byId('s-agreement').checked,false);
  assert.equal(byId('s-store').value,'My Shop');
});

test('change and return keeps a pending code usable during the resend delay', async () => {
  const {byId,send,submit,requests,verify}=ui();
  await send();
  byId('join-change').click();
  await submit('join-email');
  assert.equal(requests.length,1);
  assert.equal(byId('join-verify').hidden,false);
  await verify(200,{ok:true,verificationToken:'proof'});
  assert.equal(byId('existing-signup').hidden,false);
});

test('expired and existing signups, failed delivery and incomplete verification stay out of the form', async () => {
  for (const status of [410,409,503,200]) {
    const {byId,send,verify}=ui();
    await send();
    await verify(status,{ok:status===200});
    assert.equal(byId('existing-signup').hidden,true);
    assert.equal(byId('join-login').hidden,status!==409);
    assert.ok(byId('join-code-error').textContent);
  }
  for(const status of [503,429]){
    const {byId,submit,replies}=ui();
    byId('join-address').value='store@example.com';
    replies.push([status,{ok:false,retryAfter:60}]);
    await submit('join-email');
    assert.equal(byId('join-verify').hidden,true);
    assert.ok(byId('join-email-error').textContent);
  }
});
