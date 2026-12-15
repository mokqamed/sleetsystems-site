import {validatedInterest} from './interest.mjs';

// This file runs only on the public brochure pages. No fingerprint, form input
// capture or per-person event stream. A summary travels with a submitted form.
const prod=['www.sleetpos.com','sleetpos.com','www.sleetsystems.com','sleetsystems.com'].includes(location.hostname);
const preference='sleet_choices_v1', historyKey='sleet.interest.v1';
const lifetime=90*86400, idle=30*60000;
const gpc=()=>navigator.globalPrivacyControl===true;
const empty={analytics:false,ads:false};
function cookies(){
  try{return document.cookie.split('; ')}catch{return []}
}
function saveCookie(value){
  try{document.cookie=value}catch{}
}
const setting=()=>{
  const code=cookies().find(c=>c.startsWith(preference+'='))?.split('=')[1];
  if(!/^[01]{2}$/.test(code||''))return null;
  return {analytics:code[0]==='1',ads:code[1]==='1'&&!gpc()};
};
function forget(){
  try{localStorage.removeItem(historyKey)}catch{}
}
function summary(){
  if(!setting()?.analytics)return null;
  try{
    const stored=JSON.parse(localStorage.getItem(historyKey));
    if(stored && stored.until>Date.now() && stored.until<=Date.now()+lifetime*1000){
      const clean=validatedInterest(stored.data);
      if(clean)return {data:clean,until:stored.until,last:stored.last};
    }
    forget();
  }catch{}
  return null;
}
function origin(){
  const query=new URLSearchParams(location.search);
  let source=query.get('utm_source'),medium=query.get('utm_medium');
  if(!source && query.has('gclid')){source='google';medium='paid'}
  if(!source && document.referrer){
    try{
      const host=new URL(document.referrer).hostname;
      if(host!==location.hostname){
        const provider=['google','bing','instagram','facebook','linkedin','tiktok','youtube'].find(s=>host===s+'.com'||host.endsWith('.'+s+'.com'));
        source=provider||'referral';
        medium ||= ['google','bing'].includes(provider)?'organic':provider?'social':'referral';
      }
    }catch{}
  }
  return {source:source||'direct',medium:medium||'none'};
}
const page=()=>{
  const slug=location.pathname.replace(/^\/(product\/)?/,'').replace(/\/$/,'');
  if(!slug && new URLSearchParams(location.search).get('view')==='pricing')return 'pricing';
  return slug||'home';
};
const recent=(items=[],item)=>item?[item,...items.filter(existing=>existing!==item)]:items;
function record({visit=false,feature,action}={}){
  if(!setting()?.analytics)return;
  const now=Date.now();
  const previous=summary();
  const old=previous?.data;
  const newSession=!old || now-previous.last>=idle;
  const data=validatedInterest({
    consent:true,...(old||origin()),visits:(old?.visits||0)+Number(newSession),
    pages:recent(old?.pages,page()),features:recent(old?.features,feature),
    interactions:recent(old?.interactions,action),
    engagements:(old?.engagements||0)+Number(!visit)
  });
  if(!data)return;
  try{localStorage.setItem(historyKey,JSON.stringify({data,last:now,until:previous?.until||now+lifetime*1000}))}catch{}
}
function recordPage(){
  const feature=location.hash.startsWith('#f-')?location.hash.slice(3):undefined;
  record({visit:true,feature});
}
function listen(){
  document.addEventListener('click',event=>{
    if(!event.isTrusted || !setting()?.analytics)return;
    const el=event.target.closest('a,button');
    if(!el || el.closest('#cookie-panel,#cookie-notice'))return;
    const href=el.getAttribute('href')||'';
    const name=el.getAttribute('aria-label')||'';
    const open=el.dataset.open;
    const feature=el.dataset.key||el.dataset.film||el.dataset.ad||href.match(/#f-([\w-]+)$/)?.[1];
    let action=el.dataset.business;
    if(href.startsWith('tel:'))action='call';
    else if(href.startsWith('https://cal.com/'))action='meet-online';
    else if(href.startsWith('/book'))action='book';
    else if(href.startsWith('/signup'))action='signup';
    else if(href.includes('view=pricing'))action='get-pricing';
    else if(el.matches('.inspect'))action='expand';
    else if(el.matches('.learn'))action='feature-info';
    else if(el.closest('.pass-options'))action='wallet-pass';
    else if(open)action=({'examples':'label-sizes','compare':'compare','checkout-film':'watch-checkout','pass-film':'wallet-pass'})[open];
    else if(/^replay/i.test(name))action='replay';
    else if(/^play/i.test(name))action='play';
    if(feature||action)record({action,feature});
  },true);
  let drag=null;
  document.addEventListener('pointerdown',e=>{
    if(setting()?.analytics && e.target.matches('#turntable canvas'))drag=[e.clientX,e.clientY];
  },true);
  document.addEventListener('pointerup',e=>{
    if(drag && Math.hypot(e.clientX-drag[0],e.clientY-drag[1])>12)record({action:'rotate'});
    drag=null;
  },true);
  document.addEventListener('pointercancel',()=>{drag=null},true);
  // Watching a specific feature for three seconds counts once per clip on the page.
  const watched=new Set();
  document.addEventListener('timeupdate',e=>{
    const v=e.target;
    if(!(v instanceof HTMLVideoElement)||v.currentTime<3||v.paused||document.hidden||!setting()?.analytics)return;
    const feature=v.currentSrc.match(/\/(?:features|payments)\/([\w-]+)\.mp4$/)?.[1];
    if(!feature||watched.has(feature))return;
    const rect=v.getBoundingClientRect();
    if(rect.height>0 && rect.top<innerHeight && rect.bottom>0){
      watched.add(feature);
      record({feature,action:'watch-demo'});
    }
  },true);
  if('IntersectionObserver' in window){
    const visible=new IntersectionObserver(entries=>{
      for(const hit of entries)if(hit.isIntersecting&&setting()?.analytics){
        record({action:hit.target.id==='processing'?'processing':'inside'});
        visible.unobserve(hit.target);
      }
    },{threshold:.15});
    for(const el of document.querySelectorAll('#processing,#difference'))visible.observe(el);
  }
  window.addEventListener('hashchange',recordPage);
}
function load(src){
  const tag=document.createElement('script');
  tag.src=src;tag.async=true;tag.referrerPolicy='origin';document.head.append(tag);
}
const googleId='AW-18447036836';
let insights=false,google=false;
function tag(){window.dataLayer.push(arguments)}
function enable(prefs){
  if(!prod)return;
  if(prefs.analytics && !insights){
    insights=true;
    window.vaq=window.vaq||[];
    window.va=window.va||function(){window.vaq.push([...arguments])};
    window.va('beforeSend',event=>setting()?.analytics ? {...event,url:location.origin+location.pathname} : null);
    load('/_vercel/insights/script.js');
  }
  if(prefs.ads&&!google){
    google=true;
    window.dataLayer=window.dataLayer||[];
    tag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied'});
    tag('consent','update',{ad_storage:'granted',ad_user_data:'granted'});
    tag('js',new Date());
    tag('config',googleId,{allow_ad_personalization_signals:false,allow_enhanced_conversions:false,
      page_location:location.origin+location.pathname,page_referrer:'',cookie_expires:lifetime});
    load('https://www.googletagmanager.com/gtag/js?id='+googleId);
  }
}
function withdrawAds(){
  if(google)tag('consent','update',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
  for(const pair of cookies()){
    const key=pair.split('=')[0];
    if(!/^_gcl_[a-z0-9_]+$/i.test(key))continue;
    for(const domain of ['',location.hostname,location.hostname.replace(/^www\./,'')]){
      saveCookie(key+'=;path=/;max-age=0'+(domain?';domain='+domain:''));
    }
  }
  if(google)location.reload();
}
window.SleetPrivacy=Object.freeze({
  interest:()=>summary()?.data||null,
  signupComplete(){
    try{
      if(google&&setting()?.ads)tag('event','conversion',{send_to:googleId+'/6828CLG-ifkcEKTjndxE'});
    }catch{}
    forget();
  }
});
const notice=document.createElement('aside');
notice.id='cookie-notice';
notice.setAttribute('aria-label','Cookie choices');
notice.innerHTML=`
 <p>With your permission, we’ll link site activity to requests you submit and measure ads with Google.</p>
 <div><button type="button" data-action="options">Customize</button><button type="button" data-action="no">Decline</button><button type="button" data-action="yes">Allow all</button></div>`;
const panel=document.createElement('dialog');
panel.id='cookie-panel';
panel.setAttribute('aria-labelledby','cookie-title');
panel.innerHTML=`
 <div class="cookie-heading"><h2 id="cookie-title">Cookie choices</h2><button type="button" aria-label="Close" id="cookie-close">×</button></div>
 <p>Essential storage keeps forms working and remembers your choices. Both options below are voluntary.</p>
 <label><input id="cookie-analytics" type="checkbox"><span><strong>Analytics and sales follow-up</strong>Measure page views with Vercel. Remember visits, referral source and demos in this browser for up to 90 days. Add a summary to signup, pricing or visit requests you submit.</span></label>
 <label><input id="cookie-ads" type="checkbox"><span><strong>Ad measurement</strong>Let Google Ads use cookies to measure visits and signups from ads.</span></label>
 <p id="cookie-gpc" hidden>Global Privacy Control is on. Ad measurement is off.</p>
 <p id="cookie-reload" hidden>Turning off ad measurement reloads this page. Save any work first.</p>
 <p><a href="/privacy" target="_blank" rel="noopener">Privacy Policy</a></p>
 <div class="cookie-buttons"><button type="button" id="cookie-no">Decline all</button><button type="button" id="cookie-save">Save choices</button></div>`;
document.body.append(notice,panel);
const analytics=panel.querySelector('#cookie-analytics'),ads=panel.querySelector('#cookie-ads');
function customize(){
  const prefs=setting()||empty;
  analytics.checked=prefs.analytics;ads.checked=prefs.ads;
  ads.disabled=gpc();panel.querySelector('#cookie-gpc').hidden=!gpc();
  panel.querySelector('#cookie-reload').hidden=!google;
  panel.showModal();
}
function update(prefs){
  notice.hidden=!!prefs||gpc();
  if(prefs?.analytics)recordPage();
  else forget();
  if(!prefs?.ads && google)withdrawAds();
  enable(prefs||empty);
}
function choose(allow,ad){
  const value=Number(allow)+String(Number(ad&&!gpc()));
  saveCookie(preference+'='+value+'; Max-Age='+lifetime+'; Path=/; SameSite=Lax'+(location.protocol==='https:'?'; Secure':''));
  if(panel.open)panel.close();
  if(!ad&&!google)withdrawAds();
  update(setting());
  notice.hidden=true;
  try{localStorage.setItem('sleet.choice-sync',value);localStorage.removeItem('sleet.choice-sync')}catch{}
}
notice.querySelector('[data-action=options]').onclick=customize;
notice.querySelector('[data-action=no]').onclick=panel.querySelector('#cookie-no').onclick=()=>choose(false,false);
notice.querySelector('[data-action=yes]').onclick=()=>choose(true,true);
panel.querySelector('#cookie-save').onclick=()=>choose(analytics.checked,ads.checked);
panel.querySelector('#cookie-close').onclick=()=>panel.close();
document.querySelector('[data-cookie-choices]').onclick=customize;
window.addEventListener('storage',e=>{if(e.key==='sleet.choice-sync'&&e.newValue!==null)update(setting())});
window.addEventListener('pageshow',e=>{if(e.persisted)update(setting())});
listen();
update(setting());
