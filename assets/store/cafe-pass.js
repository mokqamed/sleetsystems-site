// Daybreak Café is a local, simulated sale. The two phones show one member,
// one current sale and the same points. No enrollment, live codes or payments.
import {orderScreen,serviceItem} from './counter-order.js';
import {catalogs,totals,money} from './order-screen.js';

const startingBalance=74;
export function cafeExample(){
  const products=catalogs.cafe.catalog;
  const latte=products.find(item=>item.code==='latte');
  return [
    {item:products.find(item=>item.code==='croissant'),qty:1},
    {item:serviceItem(latte,0,0),qty:1}
  ];
}

export function cafeReward(cart,tender='Cash'){
  const {count,cash,card}=totals(cart);
  // The example café earns one point per whole dollar of eligible subtotal.
  // Recompute from the same starting balance on every replay and OS change.
  const earned=Math.floor(cash/100);
  return {count,amount:tender==='Card'?card:cash,earned,initial:startingBalance,balance:startingBalance+earned};
}

const platforms={apple:'Apple Wallet',google:'Google Wallet'};
const again='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11a8 8 0 1 1 2 6M4 5v6h6"/></svg>';
const check='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 10 4 4 8-9"/></svg>';
const startTitle=['Your café in','their wallet.'];
const orderTitle=['All-in-one POS for','cafés.'];

function displayPass(root,reduced,sale,platform,choose){
  root.innerHTML='<div class="prop daybreak-demo">'+
    '<img class="daybreak-portrait" alt="" draggable="false" width="1600" height="1440">'+
    '<svg class="daybreak-value" viewBox="0 0 200 180" aria-hidden="true"><g><text text-anchor="end"></text></g></svg>'+
    '<span class="pass-beam" aria-hidden="true"></span>'+
    '<div class="daybreak-award" aria-hidden="true"><b></b><span>'+check+'<span></span></span></div>'+
    '<span class="daybreak-announcement" role="status" aria-atomic="true"></span></div>'+
    '<div class="scene-foot"><div class="daybreak-controls">'+
    '<div class="scene-choices" role="group" aria-label="Daybreak Café wallet">'+
    Object.entries(platforms).map(([key,name])=>'<button type="button" data-wallet-type="'+key+'">'+name+'</button>').join('')+
    '</div><button type="button" class="pass-replay" aria-label="Replay rewards scan">'+again+'</button></div></div>';
  const view=root.querySelector('.daybreak-demo');
  const photo=view.querySelector('img'),value=view.querySelector('text');
  const award=view.querySelector('.daybreak-award b'),price=view.querySelector('.daybreak-award span span');
  const status=view.querySelector('[role=status]'),replay=root.querySelector('.pass-replay');
  const choices=Array.from(root.querySelectorAll('[data-wallet-type]'));
  const {count,initial,balance,amount,earned}=sale;
  const title=()=>platforms[platform]+' · Daybreak Café · Alex';
  const points=n=>n+(n===1?' point':' points');
  let frame,version=0;
  function show(n){
    if(value.textContent!==String(n))value.textContent=String(n);
    const label=title()+' · '+points(n);
    if(photo.alt!==label)photo.alt=label;
  }
  function stop(){
    cancelAnimationFrame(frame);
    view.classList.remove('is-scanning','is-earned');
  }
  function finish(){
    show(balance);
    view.classList.remove('is-scanning');
    view.classList.add('is-earned');
    status.textContent=count?title()+'. '+money(amount)+' sale complete. '+points(earned)+' earned. '+initial+' to '+points(balance)+'.':title()+'. '+points(initial)+'.';
  }
  function play(){
    stop();
    const run=++version;
    const moving=count&&!reduced.matches;
    show(moving?initial:balance);
    status.textContent='';
    award.textContent=count?'+'+points(earned):points(initial);
    price.textContent=count?money(amount)+' sale':'Alex';
    replay.hidden=!count||reduced.matches;
    view.classList.toggle('no-order',!count);
    if(!moving){finish();return}
    // Wait for the matching artwork before sweeping the member code. Never
    // advance the balance until the sample purchase has been completed.
    const revealed=document.documentElement.matches('.arriving:not(.landing)')
      ? new Promise(resolve=>document.addEventListener('sleet:reveal',resolve,{once:true}))
      : Promise.resolve();
    Promise.all([revealed,photo.decode().catch(()=>{})]).then(()=>{
      if(run!==version)return;
      let start;
      function animate(now){
        start??=now;
        const elapsed=now-start;
        if(elapsed>=410&&elapsed<1080)view.classList.add('is-scanning');
        if(elapsed>=1080){
          view.classList.remove('is-scanning');
          view.classList.add('is-earned');
          const progress=Math.min(1,(elapsed-1080)/700);
          show(initial+Math.round(earned*(1-(1-progress)**3)));
          if(progress===1){finish();return}
        }
        frame=requestAnimationFrame(animate);
      }
      frame=requestAnimationFrame(animate);
    });
  }
  function select(key){
    platform=key;
    choose(key);
    view.dataset.device=key;
    for(const button of choices)button.setAttribute('aria-pressed',String(button.dataset.walletType===key));
    // Coordinates are projected from the 3D pass surface in the two renders.
    value.parentNode.setAttribute('transform',key==='apple'?'translate(172.08 50.44) rotate(2.2)':'translate(171.86 58.57) rotate(2.2)');
    photo.src='/assets/store/scenes/daybreak-'+key+'.webp';
    play();
  }
  for(const button of choices)button.onclick=()=>select(button.dataset.walletType);
  replay.onclick=play;
  reduced.addEventListener('change',play);
  select(platform);
  return ()=>{
    version++;
    stop();
    reduced.removeEventListener('change',play);
  };
}

export function cafePass(root,reduced,setTitle){
  const stage=document.getElementById('turntable');
  const build=document.getElementById('cafe-order');
  const film=document.querySelector('.hero-text [data-open="checkout-film"]');
  stage.previewOrders??={};
  stage.previewOrders.cafe??=cafeExample();
  stage.dispatchEvent(new Event('previeworder'));
  let dispose;
  function wallet(tender){
    const returning=Boolean(dispose);
    dispose?.();
    build.hidden=false;
    film.hidden=true;
    if(returning)setTitle(startTitle);
    dispose=displayPass(root,reduced,cafeReward(stage.previewOrders.cafe,tender),
      stage.cafeWallet||'apple',platform=>{stage.cafeWallet=platform});
    if(returning)build.focus({preventScroll:true});
  }
  build.onclick=()=>{
    dispose();
    build.hidden=true;
    film.hidden=false;
    setTitle(orderTitle);
    dispose=orderScreen(root,reduced,{onPass:wallet});
  };
  wallet();
  return ()=>{
    dispose();
    build.onclick=null;
    build.hidden=true;
    film.hidden=false;
  };
}
