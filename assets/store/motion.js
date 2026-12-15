// If both films are visible, honor the visitor's selection. A second
// observer callback must never interrupt the video they just requested.
export function paymentDemos(){
  const id=key=>document.getElementById(key);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const clips=[];
  let priority=null;
  function reconcile(){
    const blocked=document.hidden||document.querySelector('dialog[open]');
    const selected=priority?.visible ? priority : clips.find(c=>c.visible);
    for(const clip of clips){
      if(blocked||clip!==selected)clip.pause();
      else clip.resume();
    }
  }
  function clip(video,subject,threshold){
    const control=document.querySelector('.transport[aria-controls="'+video.id+'"]');
    let hold=false,cycle=0;
    function reflect(){
      const action=video.ended?'Replay':video.paused?'Play':'Pause';
      control.dataset.mode=action.toLowerCase();
      control.setAttribute('aria-label',action+' '+subject);
    }
    function play(){
      const attempt=++cycle;
      hold=false;
      if(video.error)video.load();
      if(video.ended)video.currentTime=0;
      video.play().catch(()=>{
        if(attempt===cycle){hold=true;reflect()}
      });
    }
    const entry={
      visible:false,
      pause(){cycle++;video.pause()},
      resume(){if(!video.ended&&video.paused&&!hold&&!reduced.matches)play()},
      observe(ratio){
        this.visible=!video.hidden&&ratio>=(this.visible ? .12 : threshold);
        if(!this.visible&&priority===this)priority=null;
        if(!ratio&&video.ended&&!hold)video.currentTime=0;
      }
    };
    clips.push(entry);
    function toggle(){
      priority=entry;
      entry.visible=true;
      if(video.paused||video.ended){
        for(const other of clips)if(other!==entry)other.pause();
        play();
      }else{hold=true;entry.pause()}
    }
    control.onclick=toggle;
    for(const name of ['play','pause','ended','error','emptied'])video.addEventListener(name,reflect);
    if('IntersectionObserver' in window){
      const observer=new IntersectionObserver(entries=>{
        entry.observe(entries[entries.length-1].intersectionRatio);
        reconcile();
      },{threshold:[0,.12,threshold]});
      observer.observe(video);
    }
    reflect();
    return key=>{
      hold=false;entry.pause();
      control.hidden=video.hidden=!key;
      if(key){
        video.setAttribute('aria-label',subject);
        video.poster='/assets/store/payments/'+key+'.webp';
        video.src='/assets/store/payments/'+key+'.mp4';
        video.load();
        video.onclick=toggle;
        const box=video.getBoundingClientRect();
        const seen=Math.max(0,Math.min(box.bottom,innerHeight)-Math.max(box.top,0));
        entry.observe(seen/(box.height||1));
        priority=entry;
      }else entry.observe(0);
      reconcile();
    };
  }
  // A short landscape viewport can show less than half the film below the tabs.
  const showClip=clip(id('pay-film'),'payment demo',.32);
  clip(id('shelf-film'),'shelf label demo',.32);
  document.addEventListener('visibilitychange',reconcile);
  window.addEventListener('pagehide',()=>clips.forEach(c=>c.pause()));
  window.addEventListener('pageshow',reconcile);
  reduced.addEventListener('change',()=>{
    if(reduced.matches)clips.forEach(c=>c.pause());
    else reconcile();
  });
  const dialogs=new MutationObserver(reconcile);
  for(const el of document.querySelectorAll('dialog'))dialogs.observe(el,{attributes:true,attributeFilter:['open']});

  const tabs=Array.from(document.querySelectorAll('.pay-tabs button'));
  const toggleDisplay=id('swap-display');
  const samples=Array.from(document.querySelectorAll('[data-ad]'));
  const message=id('ad-message');
  let lastAd='lemon';
  const titles={
    'lemon':'A sparkling water video playing on the customer display between sales.',
    lunch:'A deli lunch special playing on the customer display between sales.',
    ads:'Daybreak Café greets customers with Happy Holidays, then shows a pumpkin spice latte beside the cart.',
    customer:'The customer display lists the items in the cart and both prices.',
    pricing:'The cart shows cash and card prices side by side.',
    wallet:'Grove Market and Daybreak Café rewards passes in Apple Wallet and Google Wallet.'
  };
  function present(key){
    document.querySelector('.pay-stage img').hidden=!!key;
    showClip(key);
    if(key)id('pay-film').setAttribute('aria-label',titles[key]);
    message.firstElementChild.hidden=key==='ads';
    message.lastElementChild.hidden=key!=='ads';
    for(const sample of samples){
      const active=sample.dataset.ad===key;
      if(active)lastAd=key;
      sample.setAttribute('aria-pressed',String(active));
    }
    toggleDisplay.dataset.film=key==='customer'?lastAd:'customer';
    toggleDisplay.textContent=key==='customer'?'See display ads':'See the cart';
  }
  for(const sample of samples)sample.onclick=()=>present(sample.dataset.ad);
  toggleDisplay.onclick=()=>present(toggleDisplay.dataset.film);
  function select(button){
    if(button.getAttribute('aria-selected')==='true')return;
    for(const tab of tabs){
      const selected=button===tab;
      tab.setAttribute('aria-selected',String(selected));
      tab.tabIndex=selected?0:-1;
      id(tab.getAttribute('aria-controls')).hidden=!selected;
    }
    present(button.dataset.film);
  }
  function openPayment(){
    const key=location.hash;
    if(key==='#wallet-passes'||key==='#customer-promotions'){
      const selected=id('tab-display').getAttribute('aria-selected')==='true';
      if(key==='#customer-promotions'&&selected)present('lemon');
      select(id(key==='#wallet-passes'?'tab-wallet':'tab-display'));
      id('processing').scrollIntoView({block:'start'});
    }
  }
  window.addEventListener('hashchange',openPayment);
  openPayment();
  tabs.forEach((tab,index)=>{
    tab.onclick=()=>select(tab);
    tab.onkeydown=event=>{
      const next={ArrowLeft:(index+tabs.length-1)%tabs.length,ArrowRight:(index+1)%tabs.length,Home:0,End:tabs.length-1}[event.key];
      if(next===undefined)return;
      event.preventDefault();
      tabs[next].focus();
      select(tabs[next]);
    };
  });
}
