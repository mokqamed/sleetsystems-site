// These are local previews. Nothing is sent to a store or printed on hardware.
import {cafePass} from './cafe-pass.js';
import {orderScreen} from './counter-order.js';
import {grocery} from './grocery-demo.js';
import {convenience} from './convenience-demo.js';
export {lattePrice} from './counter-order.js';
export {items} from './grocery-demo.js';

const tick='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m5 12 5 5 9-10"/></svg>';
const waiting=[
  [40,384,[['Cheeseburger','Cheddar','No onion'],['Fries','Extra crispy']]],
  [41,111,[['Chicken wrap','Grilled','Sauce on side'],['Lemonade']]],
];
function kitchen(root,reduced,ticket,newOrder){
  const tickets=[...waiting,[42,0,ticket]];
  root.innerHTML='<div class="prop kitchen"><div class="kds"><div class="kds-top"><b>TestStore</b><time></time></div>'+
    '<div class="queue"></div><div class="kds-bottom"><button type="button" class="history">Past orders</button>'+
    '<span role="status"></span><button type="button" class="undo" hidden>Undo</button></div></div></div>'+
    '<div class="scene-foot kitchen-foot"><span></span><button type="button" class="scene-pill">New order</button></div>';
  const queue=root.querySelector('.queue'),undo=root.querySelector('.undo');
  const history=root.querySelector('.history'),status=root.querySelector('[role=status]');
  const caption=root.querySelector('.scene-foot span');
  root.querySelector('.kitchen-foot button').onclick=newOrder;
  const completed=[],ages=new Map();
  let start=Date.now();
  let past=false;
  function updateTimers(){
    const elapsed=Math.floor((Date.now()-start)/1000);
    root.querySelector('.kds-top time').textContent=new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
    for(const clock of queue.querySelectorAll('[data-age]')){
      const age=Number(clock.dataset.age)+(past?0:elapsed);
      clock.textContent=[Math.floor(age/60),age%60].map(s=>String(s).padStart(2,'0')).join(':');
      clock.dataset.late=age>=600?'red':age>=300?'amber':'';
    }
  }
  function draw(){
    const queueItems=past?completed:tickets.filter(t=>!completed.includes(t));
    queue.replaceChildren();
    for(const t of queueItems){
      const [n,seconds,order]=t;
      const card=document.createElement('button');
      card.type='button';card.className='order';
      if(order.length>4)card.classList.add('many');
      card.setAttribute('aria-label',(past?'Restore':'Complete')+' order '+n+' — '+order.map(line=>line.join(', ')).join(', '));
      const age=past?ages.get(n):seconds;
      card.innerHTML='<span class="number">#'+n+' <time data-age="'+age+'"></time></span>'+
        order.map(([item,...details])=>'<span class="dish">'+(order===ticket?'':'1× ')+item+'</span>'+details.map(d=>'<small'+(d.startsWith('No ')?' class="omit"':'')+'>'+d+'</small>').join('')).join('');
      card.onclick=()=>{
        if(past)completed.splice(completed.indexOf(t),1);
        else{ages.set(n,seconds+Math.floor((Date.now()-start)/1000));completed.push(t);}
        status.textContent='#'+n+(past?' restored':' complete');
        if(!completed.length)past=false;
        draw();
        (queue.querySelector('button')||undo).focus({preventScroll:true});
      };
      queue.append(card);
    }
    if(!queueItems.length)queue.innerHTML='<div class="empty-kitchen">'+tick+'<b>All orders complete</b><button type="button">Start over</button></div>';
    const reset=queue.querySelector('.empty-kitchen button');
    if(reset)reset.onclick=()=>{completed.length=0;start=Date.now();status.textContent='';draw();queue.querySelector('button').focus({preventScroll:true})};
    undo.hidden=past||!completed.length;
    history.disabled=!completed.length;
    history.textContent=past?'Open orders':'Past orders';
    caption.textContent=past?'Tap a ticket to restore it':queueItems.length?'Tap a ticket to complete it':'';
    updateTimers();
  }
  history.onclick=()=>{past=!past;status.textContent='';draw()};
  undo.onclick=()=>{
    const [n]=completed.pop();
    status.textContent='#'+n+' restored';
    draw();if(undo.hidden)queue.querySelector('button').focus({preventScroll:true});
  };
  draw();
  if(!reduced.matches)queue.lastChild.animate([{opacity:0,transform:'translateY(20%)'},{opacity:1,transform:'none'}],{duration:290,delay:180,fill:'backwards',easing:'ease-out'});
  const id=setInterval(updateTimers,1000);
  return ()=>clearInterval(id);
}


export function showScene(root,store,reduced,setTitle){
  root.dataset.scene=store;
  if(store==='grocery')return grocery(root,reduced);
  if(store==='convenience')return convenience(root,reduced);
  if(store==='cafe')return cafePass(root,reduced,setTitle);

  let dispose;
  function counter(manual=false){
    dispose?.();
    root.replaceChildren();
    if(manual)setTitle(['Placing an','order here...']);
    dispose=orderScreen(root,reduced,{manual,deliver(ticket){
      dispose?.();
      root.replaceChildren();
      setTitle(['Goes straight','to the kitchen.']);
      dispose=kitchen(root,reduced,ticket,()=>counter(true));
    }});
  }
  counter();
  return ()=>dispose?.();
}
