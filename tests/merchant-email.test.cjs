const {test}=require('node:test');
const assert=require('node:assert/strict');
const {sendVisitEmail}=require('../lib/visit-email.mjs');

const example={
  business:'Juniper & Fig',person:'Renée Lee',email:'owner@example.com',phone:'(914) 555-0149',
  monthlyCardVolumeCents:4200000,address:'350 5TH AVE, NEW YORK, NY, 10118',
  slot:'2026-12-16T14:00',enteredAddress:'Never include this string',salesInterest:{note:'Never include this string'},
};
async function capture(kind,changes={}){
  let message;
  await sendVisitEmail(kind,{...example,...changes},'merchant',{
    requestId:'preview',apiKey:'offline',fetchImpl:async (url,{body})=>{
      assert.equal(url,'https://api.resend.com/emails');
      assert.equal(message,undefined);
      message=JSON.parse(body);
      return {ok:true};
    }
  });
  assert.deepEqual(message.to,[example.email]);
  const {html,text,subject}=message;
  assert.doesNotMatch(subject,/Juniper|Renée|5TH|555|42,?000/);
  assert.doesNotMatch(html+text,/owner@example|555-0149|Never include|42,?000|<script|<iframe/i);
  return message;
}

test('pricing speaks to the store and links directly to booking without transmitting form details',async()=>{
  const {text,html}=await capture('pricing');
  assert.match(html,/Picture this at Juniper &amp; Fig\./);
  assert.match(text,/Picture this at Juniper & Fig\./);
  for(const part of [html,text]){
    assert.match(part,/Renée, your setup includes/);
    assert.doesNotMatch(part,/Renée Lee|350 5TH/);
  }
  assert.deepEqual([...html.matchAll(/href="([^"]+)"/g)].map(m=>m[1]),
    ['https://www.sleetpos.com/book/','tel:+19149242638']);
  assert.match(text,/https:\/\/www\.sleetpos\.com\/book\/\n/);
});

test('every visit confirms the time and asks the owner to prepare questions',async()=>{
  for(const printer of [true,false,undefined]){
    const {text,html}=await capture('booking',{offer:printer===undefined?undefined:{cents:4200000,choice:'placement',printer}});
    for(const part of [text,html]){
      assert.match(part,/See you Wednesday, Renée!/);
      assert.match(part,/December 16, 2026/);
      assert.match(part,/2:00 PM/);
      assert.match(part,/New York time/);
      assert(part.includes('Please have any questions ready for your SleetPOS rep.'));
      assert.doesNotMatch(part,/shelf label|rewards pass|earn points|printer|store-rewards/i);
      assert.doesNotMatch(part,/placement|\$\d|upfront|https?:/i);
      assert(part.includes(example.address));
    }
    assert(html.includes('Juniper &amp; Fig'));
    assert(text.includes('Juniper & Fig'));
    assert.match(html,/href="tel:\+19149242638"/);
  }
});

test('invalid or overlong public fields yield neutral copy and cannot inject content',async()=>{
  for(const [person,business] of [
    ['Jamie <a>','Contact us at example.com'],['https://example.com','bit.ly/123'],
    ['A'.repeat(20),'Q'.repeat(43)],['NAME\nbcc','Store 9145559999'],['Ann "Mae" Lee','someone@example.com'],
    ['Ada@example.org','<img src="https://example.com">'],['',''],
  ]){
    for(const kind of ['booking','pricing']){
      const {html,text}=await capture(kind,{person,business});
      assert.doesNotMatch(html+text,/Jamie|example\.com|bit\.ly|AAAA|QQQQ|bcc|9145559999|Mae|@example/);
      assert(text.includes(kind==='booking'?'See you Wednesday.':'Meet your new checkout.'));
    }
  }
});

test('the booking button accompanies the pricing heading before the hardware and costs',async()=>{
  for (const monthlyCardVolumeCents of [1500000,2500000,4000000]){
    const {html,text}=await capture('pricing',{monthlyCardVolumeCents});
    assert.match(html,/<td class="offer-title"[^>]*>\s*<h1[^>]*>Picture this at Juniper &amp; Fig\.<\/h1><\/td>\s*<td class="book-cell"[^>]*align="right"/);
    assert.equal(html.match(/class="book"/g).length,1);
    assert(html.indexOf('class="book"')<html.indexOf('class="intro"'));
    assert(text.indexOf('Book a visit')<text.indexOf('cash drawer'));
  }
});

test('pricing features only the full-width register at every tier',async()=>{
  for (const monthlyCardVolumeCents of [1500000,2500000,3550000,4200000]){
    const {html,attachments}=await capture('pricing',{monthlyCardVolumeCents});
    assert.deepEqual(attachments.map(a=>a.content_id),['sleet-mark','register-spin','register-still']);
    assert.match(html,/<img src="cid:register-spin"[^>]*width="600"/);
    assert.doesNotMatch(html,/store-rewards|class="rewards"/);
  }
});

test('the same visit reminder and call button appear with or without a printer',async()=>{
  const visit=await capture('booking');
  assert.deepEqual(visit.attachments.map(a=>a.content_id),['sleet-mark','store-visit']);
  for(const printer of [true,false]){
    const quoted=await capture('booking',{offer:{choice:'placement',printer,cents:4200000}});
    assert.deepEqual(quoted,visit);
  }
  for(const content of [visit.html,visit.text]){
    assert(content.indexOf('Before your visit')>content.indexOf(example.address));
    assert(content.indexOf('Need a different time?')>content.indexOf('Before your visit'));
    assert(content.includes('Call 914-924-2638'));
  }
});

test('non-Latin store names stay in live text and use the same storefront image',async()=>{
  const a=await capture('booking',{business:'太阳茶店'});
  const b=await capture('booking',{business:''});
  assert(a.html.includes('太阳茶店')&&a.text.includes('太阳茶店'));
  assert.deepEqual(a.attachments,b.attachments);
});

test('mobile emails keep a rounded white card, visible margins and pill buttons',async()=>{
  for(const kind of ['pricing','booking']){
    const {html}=await capture(kind);
    assert.match(html,/class="sheet"[^>]*border-radius:22px;[^>]*border-collapse:separate/);
    assert.match(html,/class="mast"[^>]*border-radius:22px 22px 0 0/);
    assert.match(html,/class="content"[^>]*border-radius:0 0 22px 22px/);
    assert.match(html,/<a class="(?:book|call)"[^>]*border-radius:[2-9]\dpx/);
    assert.doesNotMatch(html,/\.sheet\s*\{[^}]*border-radius:\s*0\s*!|\.outer\s*\{[^}]*padding:\s*0\s*!/);
    if(kind==='booking')assert.match(html,/class="ticket"[^>]*border-radius:18px/);
  }
});

test('artwork is local, complete and compact, with a still version of the register for reduced motion',async()=>{
  for(const kind of ['booking','pricing']){
    const {attachments,html}=await capture(kind);
    const sources=[...html.matchAll(/<img\b[^>]*src="([^"]+)"/gi)].map(match=>match[1]);
    assert.deepEqual(sources,attachments.map(image=>'cid:'+image.content_id));
    assert(!attachments.some(image=>image.path));
    assert(Buffer.byteLength(html)<20000);
    const bytes=attachments.reduce((sum,image)=>sum+Buffer.from(image.content,'base64').length,0);
    assert(bytes<1250000);
    if(kind==='pricing'){
      assert.match(html,/prefers-reduced-motion:reduce/);
      assert.match(html,/class="scene motion"/);
      assert.match(html,/class="still"/);
      const animation=Buffer.from(attachments[1].content,'base64');
      assert.equal(animation.toString('ascii',0,3),'GIF');
      assert(!animation.includes('NETSCAPE2.0'),'Do not loop indefinitely');
      assert.equal(Buffer.from(attachments[2].content,'base64').readUInt16BE(),0xffd8);
    }else{
      assert.match(html,/cid:store-visit/);
      assert.equal(Buffer.from(attachments[1].content,'base64').readUInt16BE(),0xffd8);
    }
  }
});
