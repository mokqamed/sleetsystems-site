import {showScene} from './scenes.js';
// Each business leads with its own film. Keep all 12 demos reachable.
const businesses = {
  all: {
    title:'small businesses.', watch:'Watch checkout', film:'checkout',
    name:'Checkout', description:'Scan a toy car into a grocery cart', first:[]
  },
  cafe: {
    title:'cafés.', scene:['Your café in','their wallet.'], action:'Wallet pass', watch:'Watch an order', film:'modifiers',
    name:'Café orders', description:'Choose a latte size and milk, then add it to the order',
    first:['wallet','modifiers','kitchen-tickets','clock']
  },
  grocery: {
    title:'grocery stores.', scene:['Dual pricing','on every shelf.'], action:'Print a label', watch:'Watch it print', film:'shelf-label',
    name:'Shelf labels', description:'Scan sparkling water, print both prices and place the label on the shelf',
    first:['checkout','shelf-label','counting','invoices']
  },
  restaurant: {
    title:'restaurants.', scene:['Placing an','order here...'], action:'Place an order', watch:'Watch the kitchen', film:'kitchen-display',
    name:'Kitchen display', description:'Follow an order on the kitchen display',
    first:['kitchen-display','kitchen-tickets','modifiers','reports']
  },
  convenience: {
    title:'convenience stores.', scene:['Your ads at','your checkout.'], action:'Try display ads', watch:'Watch display ads', film:'lemon',
    name:'Checkout ads', description:'See a sparkling water promotion on the customer display',
    first:['lemon','checkout','counting','shelf-label']
  }
};

export function chooseBusiness(){
  const toggle=document.getElementById('change-business');
  const picker=document.getElementById('business-picker');
  const choices=Array.from(picker.querySelectorAll('[data-business]'));
  const stage=document.getElementById('turntable');
  const heading=document.getElementById('hero-title');
  const headline=heading.querySelector('span');
  const dialog=document.getElementById('checkout-film');
  const video=dialog.querySelector('video');
  const rail=document.getElementById('demo-rail');
  const chapters=Array.from(rail.querySelectorAll('.chapter'));
  const byKey=new Map(chapters.map(link=>[link.hash.slice(3),link]));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const storageKey='sleetpos-business';
  const scene=document.getElementById('business-demo');
  const mode=document.getElementById('business-mode');
  const hero=document.getElementById('showcase');
  const explore=document.querySelector('.hero-text a.button');
  const space=stage.closest('.model-space');
  const storeIcon=toggle.firstElementChild;
  const lead=document.createElement('bdi');
  const defaultTitle=heading.firstChild.textContent;
  heading.firstChild.replaceWith(lead);
  let current,dispose;

  // The selected store opens straight into its own working example. Keeping
  // the turntable mounted preserves its orientation and the sale on both sides.
  function switchView(live,initial=false){
    const business=businesses[current];
    const selected=current!=='all';
    const lines=live?business.scene:[defaultTitle,business.title];
    if(heading.contains(toggle))heading.before(toggle);
    lead.textContent=lines[0].trimEnd()+' ';
    if(selected)headline.textContent=lines[1];
    else headline.replaceChildren(toggle);
    if(live&&current==='convenience'){
      for(const line of [lead,headline]){
        const word=document.createElement('strong');
        word.textContent=line.textContent.slice(0,4);
        line.replaceChildren(word,line.textContent.slice(4));
      }
    }
    heading.dataset.business=live?'demo':current;
    hero.dataset.store=current;
    hero.classList.toggle('show-demo',live);
    mode.hidden=!selected;
    mode.textContent=live?(stage.querySelector('canvas').hidden?'See register':'3D register'):business.action;
    explore.hidden=selected;
    space.inert=live;
    scene.hidden=!live;
    if(dispose){dispose();dispose=null}
    scene.replaceChildren();
    if(live)dispose=showScene(scene,current,reduced,([start,end])=>{
      lead.textContent=start+' ';
      headline.textContent=end;
      if(!reduced.matches)heading.animate([{opacity:.12,transform:'translateY(9px)'},{opacity:1,transform:'none'}],
        {duration:300,easing:'ease-out'});
    });
    if(!initial&&!reduced.matches){
      const timing={duration:460,easing:'cubic-bezier(.18,.72,.22,1)'};
      heading.animate([{opacity:.1,transform:'translateY(12px)'},{opacity:1,transform:'none'}],timing);
      if(!live)space.animate([{opacity:0,transform:'scale(.95)'},{opacity:1,transform:'none'}],timing);
    }
  }
  new MutationObserver(()=>{
    if(!scene.hidden)mode.textContent='See register';
  }).observe(stage.querySelector('canvas'),{attributes:true,attributeFilter:['hidden']});
  mode.addEventListener('click',()=>switchView(scene.hidden));
  stage.addEventListener('showregister',()=>{if(!scene.hidden)switchView(false)});


  function select(key){
    if(current===key){
      if(key!=='all'&&scene.hidden)switchView(true);
      return;
    }
    const business=businesses[key];
    const initial=!current;
    current=key;
    for(const option of choices)option.setAttribute('aria-pressed',String(option.dataset.business===key));
    const option=choices.find(button=>button.dataset.business===key);
    toggle.querySelector('span').textContent=key==='all'?business.title:option.textContent.trim();
    toggle.setAttribute('aria-label',toggle.querySelector('span').textContent+' Choose your business');
    toggle.firstElementChild.replaceWith(key==='all'?storeIcon:option.querySelector('svg').cloneNode(true));
    switchView(key!=='all',initial);
    stage.dataset.business=key;
    const poster=stage.querySelector('.poster');
    if(!poster.hidden)poster.src=key==='all'?'/assets/store/turntable.webp':'/assets/store/turntable-'+key+'.webp';
    stage.dispatchEvent(new Event('businesschange'));
    if(initial&&key==='all')return;

    const film='/assets/counter/features/'+business.film;
    document.querySelector('.hero-text .watch-label').textContent=business.watch;
    explore.href=key==='all'?'/features/':'/features/#f-'+business.film;
    dialog.setAttribute('aria-label',business.name);
    dialog.querySelector('h2').textContent=business.name;
    video.setAttribute('aria-label',business.description);
    video.poster=film+'.webp';
    video.src=film+'.mp4';
    const first=business.first.map(key=>byKey.get(key));
    const ordered=[...first,...chapters.filter(tile=>!first.includes(tile))];
    Array.from(rail.children).forEach((page,i)=>page.replaceChildren(...ordered.slice(i*4,i*4+4)));
    rail.scrollTo({left:0,behavior:'instant'});
  }

  // A native dialog keeps focus in the list and allows Escape and outside taps.
  function position(){
    if(!picker.open)return;
    const anchor=toggle.getBoundingClientRect();
    const center=getComputedStyle(heading).textAlign==='center';
    const left=center?(innerWidth-picker.offsetWidth)/2:anchor.left;
    picker.style.left=Math.max(12,Math.min(left,innerWidth-picker.offsetWidth-12))+'px';
    picker.style.top=Math.max(12,Math.min(anchor.bottom+8,innerHeight-picker.offsetHeight-12))+'px';
  }
  toggle.addEventListener('click',()=>{
    const active=choices.find(option=>option.dataset.business===current);
    for(const option of choices)option.autofocus=option===active;
    picker.showModal();
    toggle.setAttribute('aria-expanded','true');
    position();
  });
  window.addEventListener('resize',position);
  picker.addEventListener('close',()=>{
    toggle.setAttribute('aria-expanded','false');
    toggle.focus({preventScroll:true});
  });
  picker.addEventListener('click',event=>{
    if(event.target!==picker)return;
    const r=picker.getBoundingClientRect();
    if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)picker.close();
  });
  picker.addEventListener('keydown',event=>{
    const index=choices.indexOf(document.activeElement);
    const n=choices.length;
    const move={ArrowDown:(index+1)%n,ArrowUp:(index+n-1)%n,Home:0,End:n-1};
    if(!Object.hasOwn(move,event.key))return;
    event.preventDefault();
    choices[move[event.key]].focus();
  });
  for(const option of choices)option.addEventListener('click',()=>{
    picker.close();
    select(option.dataset.business);
    try{sessionStorage.setItem(storageKey,current)}catch{}
  });
  document.querySelector('#examples .open-designer').addEventListener('click',()=>{
    document.getElementById('examples').close();
    select('grocery');
    window.scrollTo({top:0,behavior:'instant'});
    scene.dispatchEvent(new Event('designlabel'));
  });
  let saved;
  try{saved=sessionStorage.getItem(storageKey)}catch{}
  select(Object.hasOwn(businesses,saved)?saved:'all');
  toggle.hidden=false;
}
