import {chooseBusiness} from './business.js';
import {rewards} from './passes.js';
import {paymentDemos} from './motion.js';
const id = name => document.getElementById(name);
const pricing = new URLSearchParams(location.search).get('view') === 'pricing' ||
  ['#pricing','#faq','#upgrades'].includes(location.hash);
if (pricing) {
  id('overview-view').hidden = true;
  id('pricing-view').hidden = false;
  document.title = 'Hardware pricing | SleetPOS';
  import('../counter/offer.js');
} else {
  counterTransition();
  paymentDemos();
  featuredDemos();
  chooseBusiness();
  const launch = import('../counter/viewer.js');
  id('turn-to-customer').onclick = async () => {
    const model = id('turntable');
    model.dispatchEvent(new Event('showregister'));
    await launch.catch(() => {});
    if (!model.classList.contains('ready')) {
      location.href = '/features/#f-customer';
      return;
    }
    model.querySelector('[data-perspective=customer]').click();
    model.querySelector('canvas').focus({preventScroll:true});
    window.scrollTo({ top:0, behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth' });
  };
  const show = name => {
    const panel = id(name);
    if (!panel || panel.open) return;
    panel.showModal();
    if (name === 'examples') import('../label-showcase.js');
    const video=panel.querySelector('video');
    if(video){
      if(video.readyState)video.currentTime=0;
      video.play().catch(() => {});
    }
  };
  rewards(show, checkoutCues());
  for (const trigger of document.querySelectorAll('[data-open]')) {
    trigger.addEventListener('click', () => show(trigger.dataset.open));
  }
  for (const panel of document.querySelectorAll('dialog.paper')) {
    panel.querySelector('.dismiss').onclick = () => panel.close();
    panel.addEventListener('close', () => panel.querySelector('video')?.pause());
    panel.addEventListener('click', e => {
      const b = panel.getBoundingClientRect();
      if (e.target===panel && (e.clientX < b.left || e.clientY < b.top || e.clientX > b.right || e.clientY > b.bottom)) panel.close();
    });
  }
  function openFromLink() {
    if(['#pricing','#upgrades','#faq'].includes(location.hash)){
      location.replace('/?view=pricing');
      return;
    }
    const name = location.hash.slice(1);
    if (name === 'compare') show('compare');
    if (name === 'food-service') location.replace('/features/#f-modifiers');
  }
  window.addEventListener('hashchange', openFromLink);
  openFromLink();
}

// One scroll-driven shot, with native scrolling and in-flow anchor targets.
// The real film controls always take precedence over the decorative surface.
function counterTransition(){
  const scene=id('showcase');
  const payments=id('processing');
  const photo=payments.querySelector('.tap');
  const shot=payments.querySelector('.payment-shot');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const stacked=matchMedia('(max-width:740px)');
  let height=1,delay=0,frame=0,previous;
  const unit=n=>Math.max(0,Math.min(1,n));
  function ease(a,b,t){
    const x=unit((t-a)/(b-a));
    return x*x*(3-2*x);
  }
  function paint(){
    frame=0;
    const t=unit(window.scrollY / height);
    if(t===previous)return;
    previous=t;
    scene.style.setProperty('--recede',ease(0,.54,t));
    // Short landscape phones see the image later because the tabs sit above it.
    const phase=unit((t-delay)/(1-delay));
    const moving=t>0 && phase<.75 && !photo.hidden;
    payments.classList.toggle('card-moving',moving);
    if(!moving)return;
    const wipe=ease(stacked.matches ? .37 : .31,.64,phase);
    shot.style.setProperty('--tilt',1-ease(.12,.75,phase));
    shot.style.setProperty('--rise',ease(0,.26,phase)*(1-ease(.31,.75,phase)));
    shot.style.setProperty('--wipe',wipe);
    shot.style.setProperty('--foil',1-ease(.51,.75,phase));
  }
  function queue(){
    if(frame || reduced.matches || (previous===1 && window.scrollY>=height))return;
    frame=requestAnimationFrame(paint);
  }
  function measure(){
    previous=undefined;
    height=scene.offsetHeight || 1;
    delay=stacked.matches ? .30 * ease(.60,1.62,shot.offsetWidth / height) : 0;
    queue();
  }
  function listen(){
    if(reduced.matches){
      window.removeEventListener('scroll',queue);
      cancelAnimationFrame(frame);
      frame=0;
      payments.classList.remove('card-moving');
    }else{
      window.addEventListener('scroll',queue,{passive:true});
      measure();
    }
  }
  new ResizeObserver(measure).observe(scene);
  new MutationObserver(measure).observe(photo,{attributes:true,attributeFilter:['hidden']});
  window.addEventListener('pageshow',measure);
  reduced.addEventListener('change',listen);
  listen();
}

function featuredDemos(){
  const rail=id('demo-rail');
  const controls=document.querySelector('.reel-controls');
  const pages=Array.from(rail.children);
  const buttons=controls.querySelectorAll('button');
  const dots=controls.querySelectorAll('.reel-steps i');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const offset=page=>page.offsetLeft-pages[0].offsetLeft;
  function currentPage(){
    return pages.reduce((best,p,i)=>Math.abs(offset(p)-rail.scrollLeft)<Math.abs(offset(pages[best])-rail.scrollLeft)?i:best,0);
  }
  function reflect(){
    const index=currentPage();
    buttons[0].setAttribute('aria-disabled',String(index===0));
    buttons[1].setAttribute('aria-disabled',String(index===pages.length-1));
    dots.forEach((dot,i)=>dot.classList.toggle('active',i===index));
  }
  controls.hidden=false;
  for(const button of buttons)button.onclick=()=>{
    const next=pages[currentPage()+Number(button.dataset.reelStep)];
    if(next)rail.scrollTo({left:offset(next),behavior:reduced.matches?'instant':'smooth'});
  };
  rail.addEventListener('scroll',reflect,{passive:true});
  window.addEventListener('resize',reflect);
  window.addEventListener('pageshow',reflect);
  reflect();
}

// Each preview runs once on arrival. It never starts the movie or delays a click.
function checkoutCues(){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function cue(button, delay=0){
    if(reduced.matches || document.hidden || document.querySelector('dialog[open]'))return;
    const stage=button.closest('#rewards') || button;
    // Clear the previous scan before the wallet's new art comes in.
    if(button.classList.contains('cueing')){
      button.classList.remove('cueing');
      void getComputedStyle(button.querySelector('.cue')).animationName;
    }
    stage.style.setProperty('--cue-delay',delay+'ms');
    button.classList.add('cueing');
  }
  const observer='IntersectionObserver' in window && new IntersectionObserver(entries=>{
    for(const entry of entries){
      if(entry.intersectionRatio<.8)continue;
      observer.unobserve(entry.target);
      cue(entry.target,entry.target.id==='watch-pass' ? 850 : 480);
    }
  },{threshold:.8});
  for(const button of document.querySelectorAll('.watch')){
    if(observer)observer.observe(button);
    const clear=()=>button.classList.remove('cueing');
    const preview=()=>{if(!button.classList.contains('cueing'))cue(button)};
    button.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse')preview()});
    button.addEventListener('focus',()=>{if(button.matches(':focus-visible'))preview()});
    button.addEventListener('animationend',event=>{if(event.animationName==='roll-cue')clear()});
    reduced.addEventListener('change',clear);
    button.addEventListener('click',clear);
  }
  return cue;
}
