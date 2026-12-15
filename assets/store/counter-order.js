// TestStore's own 1920 × 1080 sale layout. The same painter is used for the
// WebGL register. Native buttons provide keyboard access to the painted keys.
import {cashier, catalogs, productPhotos, adjust, money, scan, totals} from './order-screen.js';

const sizes=['Small','Medium','Large','XL'],milks=['Whole milk','Oat milk','Almond milk','Coconut milk'];
const sizeExtra=[0,50,100,150],milkExtra=[0,50,50,75];
export const lattePrice=(size,milk,base=450)=>base+sizeExtra[size]+milkExtra[milk];
const tick='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m5 12 5 5 9-10"/></svg>';
const cartIcon='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M2 2h3l3 14h12l2-10H6m4 14h.1M19 20h.1"/></svg>';
const expandIcon='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 10V4h6m4 0h6v6M4 14v6h6m4 0h6v-6"/></svg>';
const productSource='/assets/store/scenes/';
const files=new Map();
function image(url){
  if(!files.has(url)){
    const img=new Image();
    img.src=url;
    files.set(url,img.decode().then(()=>img).catch(()=>{files.delete(url);return null}));
  }
  return files.get(url);
}
const photo=productPhotos([]);
async function pictures(layout){
  const [source,images]=await Promise.all([image('/assets/current_register_cafe.webp'),
    Promise.all(layout.catalog.map(item=>item.code==='012345678912'?image(productSource+'water.webp'):photo(item))),
    document.fonts.load('400 18px TestStore'),document.fonts.load('700 20px TestStore')]);
  return {source,photos:new Map(layout.catalog.map((item,i)=>[item,images[i]]))};
}

export function serviceItem(item,size,milk){
  const cash=lattePrice(size,milk,item.cash);
  return {...item,original:item,code:item.code+'-'+size+'-'+milk,size,milk,cash,card:Math.round(cash*1.03),
    options:sizes[size]+', '+milks[milk].toLowerCase(),
    shortName:(item.code==='iced'?'Iced':'Latte')+' · '+(size===3?'XL':sizes[size][0])+' · '+milks[milk].split(' ')[0]};
}

function options(group,title,values,prices){
  return '<section><h4>'+title+' <small>Required</small></h4><p>Choose one</p>'+
    '<div class="modifier '+group+'" role="group" aria-label="'+title+'">'+
    values.map((name,i)=>'<button type="button" aria-pressed="false" data-choice="'+i+'"><span>'+name+'</span><small>+ '+money(prices[i])+'</small>'+tick+'</button>').join('')+'</div></section>';
}
function modifierPanel(){
  return '<section class="configure" role="group" aria-label="Drink options" hidden>'+
    '<div class="drink-sheet"><header><b>Latte</b><p></p></header>'+options('sizes','Size',sizes,sizeExtra)+options('milks','Milk',milks,milkExtra)+
    '<footer><div>Total<output></output></div><button type="button" class="cancel-drink">× Cancel</button>'+
    '<button type="button" class="latte-add" disabled>'+cartIcon+' Add to Cart</button></footer></div></section>';
}

function key(label,x,y,w,h,action){
  const button=document.createElement('button');
  button.type='button';
  button.setAttribute('aria-label',label);
  button.style.left=x/19.2+'%';button.style.top=y/10.8+'%';
  button.style.width=w/19.2+'%';button.style.height=h/10.8+'%';
  button.onclick=action;
  return button;
}

// The tabletop shot is the first frame of the WebGL turn. Replace it with
// the moving hardware only once the GPU has a frame, even on slow phones.
function spin(prop,stage,reduced,finish){
  if(reduced.matches){finish();return ()=>{}}
  const canvas=document.createElement('canvas');
  const w=Math.max(512,Math.min(1152,Math.round(prop.offsetWidth*devicePixelRatio)));
  canvas.width=w;canvas.height=Math.round(w*7/8);canvas.className='service-turn';
  let rig,frame,start;
  try{rig=stage.orderSpin?.(canvas)}catch{}
  const release=()=>{cancelAnimationFrame(frame);rig?.finish();rig=null};
  if(!rig){
    const turn=prop.animate([{transform:'perspective(960px) rotateY(0)'},{transform:'perspective(960px) rotateY(-90deg)'}],
      {duration:265,fill:'forwards',easing:'ease-in'});
    turn.onfinish=finish;
    return ()=>{turn.onfinish=null;turn.cancel()};
  }
  prop.append(canvas);
  function draw(now){
    start??=now;
    const t=Math.min(1,(now-start)/470);
    try{rig.render(t*t*(1.57-.57*t))}catch{release();finish();return}
    // Match the thin edge of the kitchen display at the end of the turn.
    if(t>.86)canvas.style.transform='scaleX('+Math.max(.04,(1-t)/.14)+')';
    prop.classList.add('spinning');
    if(t<1&&!reduced.matches)frame=requestAnimationFrame(draw);
    else{release();finish()}
  }
  frame=requestAnimationFrame(draw);
  return release;
}

export function orderScreen(root,reduced,{deliver,manual=false,onPass}){
  const stage=document.getElementById('turntable');
  const kitchen=!!deliver,store=kitchen?'restaurant':'cafe';
  const layout=catalogs[store],catalog=layout.catalog;
  stage.previewOrders??={};
  let cart=kitchen?[]:stage.previewOrders.cafe||scan([],'croissant',catalog);
  let closed=false,placing=false,auto=kitchen&&!manual&&!reduced.matches;
  let cancelSpin,source,photos,selected,size,milk,returnTo,editIndex;
  const timers=[];
  function after(ms,fn){timers.push(setTimeout(()=>{if(!closed)fn()},ms))}
  root.innerHTML='<div class="prop register order-machine">'+
    '<img class="equipment" draggable="false" src="'+productSource+'cashier.webp" alt="">'+
    '<div class="glass till"><canvas width="1920" height="1080" aria-label="TestStore cashier screen"></canvas>'+
    '<div class="sale-keys" role="group" aria-label="Products"></div><div class="line-keys" role="group" aria-label="Current sale"></div></div>'+
    (kitchen?'':modifierPanel())+'</div>'+
    '<button type="button" class="till-expand" aria-label="Enlarge order screen">'+expandIcon+'</button>'+
    '<div class="scene-foot order-foot"><span role="status"></span><button type="button" class="scene-pill"></button></div>';
  const prop=root.querySelector('.order-machine'),screen=prop.querySelector('.till');
  const g=screen.querySelector('canvas').getContext('2d',{alpha:false});
  const optionsBox=prop.querySelector('.configure');
  const productKeys=prop.querySelector('.sale-keys'),cartKeys=prop.querySelector('.line-keys');
  const foot=root.querySelector('.order-foot'),caption=foot.querySelector('[role=status]'),primary=foot.querySelector('button');
  const expand=root.querySelector('.till-expand');
  const dialog=document.createElement('dialog');
  dialog.className='order-zoom';
  dialog.setAttribute('aria-label','TestStore order entry');
  dialog.innerHTML='<button type="button" aria-label="Close order screen">×</button>';
  root.append(dialog);
  function restore(){
    if(!dialog.open)return;
    root.prepend(prop);
    dialog.close();
    expand.focus({preventScroll:true});
  }
  dialog.firstChild.onclick=restore;
  dialog.addEventListener('cancel',e=>{e.preventDefault();restore()});
  dialog.addEventListener('click',e=>{if(e.target===dialog)restore()});
  expand.onclick=()=>{auto=false;dialog.append(prop);dialog.showModal()};
  function stopAuto(){auto=false}
  root.addEventListener('pointerdown',stopAuto);
  root.addEventListener('keydown',stopAuto);
  const summary=()=>{
    const sum=totals(cart);
    return sum.count?'Cash '+money(sum.cash)+' · Card '+money(sum.card):'Current sale is empty';
  };
  function paint(){
    if(!source)return;
    cashier(g,source,photos,cart,totals(cart),layout);
    const lines=[];
    cart.forEach(({item,qty},i)=>{
      const y=149+i*109;
      const change=delta=>()=>{
        const restoreFocus=document.activeElement?.getAttribute('aria-label');
        cart=adjust(cart,item.code,delta);commit();
        Array.from(cartKeys.children).find(el=>el.getAttribute('aria-label')===restoreFocus)?.focus({preventScroll:true});
      };
      lines.push(key('Remove '+item.name,1154,y,58,90,change(-qty)),
        key('Decrease '+item.name,1708,y+9,75,75,change(-1)),
        key('Increase '+item.name,1814,y+9,75,75,change(1)));
      if(item.original&&!kitchen)lines.push(key('Edit '+item.name+' '+item.options,1210,y,484,94,e=>customize(item.original,e.currentTarget,i)));
    });
    lines.push(key('Clear sale',1818,59,68,72,()=>{cart=[];commit()}));
    if(cart.length)for(const [i,name] of ['Cash','Card'].entries()){
      const tender=kitchen?place:()=>{restore();onPass(name)};
      lines.push(key((kitchen?'Place order':'Preview rewards')+' with '+name,1158+i*272,966,265,93,tender));
    }
    cartKeys.replaceChildren(...lines);
    screen.querySelector('canvas').setAttribute('aria-label','TestStore. '+cart.map(({item,qty})=>qty+' × '+item.name+' '+(item.options||'')).join(', ')+'. '+summary());
  }
  function commit(){
    paint();
    stage.previewOrders[store]=cart;
    stage.dispatchEvent(new Event('previeworder'));
    primary.hidden=false;
    if(kitchen){
      primary.textContent='Place order';primary.disabled=!cart.length;
      caption.textContent=cart.length?summary():'Tap an item';
    }else{
      primary.textContent=cart.length?'Scan pass':'Wallet pass';
      caption.textContent=summary();
    }
  }
  function changeChoice(){
    for(const button of optionsBox.querySelectorAll('[data-choice]')){
      button.setAttribute('aria-pressed',String(Number(button.dataset.choice)===(button.closest('.sizes')?size:milk)));
    }
    optionsBox.querySelector('output').textContent=money(lattePrice(size??0,milk??0,selected.cash));
    optionsBox.querySelector('.latte-add').disabled=size==null||milk==null;
  }
  function customize(item,button,line){
    selected=item;returnTo=button;editIndex=line;
    size=cart[line]?.item.size;milk=cart[line]?.item.milk;
    optionsBox.querySelector('header b').textContent=item.name;
    optionsBox.querySelector('header p').textContent='Base Price: '+money(item.cash);
    optionsBox.hidden=false;
    screen.inert=true;
    prop.classList.add('choosing');
    caption.textContent='Choose a size and milk';primary.hidden=true;
    changeChoice();
    optionsBox.querySelector('button').focus({preventScroll:true});
  }
  function closeChoice(){
    optionsBox.hidden=true;
    prop.classList.remove('choosing');
    screen.inert=false;
    primary.hidden=false;caption.textContent=summary();
    (returnTo?.isConnected?returnTo:productKeys.lastChild).focus({preventScroll:true});
  }
  if(!kitchen){
    for(const option of optionsBox.querySelectorAll('[data-choice]'))option.onclick=()=>{
      if(option.closest('.sizes'))size=Number(option.dataset.choice);else milk=Number(option.dataset.choice);
      changeChoice();
    };
    optionsBox.querySelector('.cancel-drink').onclick=closeChoice;
    optionsBox.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();closeChoice()}};
    optionsBox.querySelector('.latte-add').onclick=()=>{
      const drink=serviceItem(selected,size,milk);
      const qty=cart[editIndex]?.qty||1;
      const next=cart.filter((_,i)=>i!==editIndex);
      if(next.some(l=>l.item.code===drink.code))cart=adjust(next,drink.code,qty);
      else if(next.length<6)cart=[...next,{item:drink,qty}];
      else {caption.textContent='Remove an item to add another';return}
      closeChoice();commit();
    };
  }
  function add(item,index){
    if(item.code==='latte'||item.code==='iced'){customize(item,productKeys.children[index]);return}
    if(cart.length>=6&&!cart.some(l=>l.item.code===item.code)){caption.textContent='Remove an item to add another';return}
    cart=scan(cart,item.code,catalog);
    commit();
    if(!reduced.matches)productKeys.children[index].animate([{background:'#18a8fa77',boxShadow:'inset 0 0 0 2px #0082cb'},{background:'transparent'}],{duration:340});
  }
  function place(){
    if(!cart.length||placing||closed)return;
    auto=false;placing=true;
    restore();
    prop.inert=true;primary.disabled=true;expand.hidden=true;
    const ticket=cart.map(({item,qty})=>[qty+'× '+item.name,...(item.options?[item.options]:[])]);
    cancelSpin=spin(prop,stage,reduced,()=>{if(!closed)deliver(ticket)});
  }
  primary.onclick=kitchen?place:()=>onPass();
  primary.hidden=true;caption.textContent='';
  pictures(layout).then(result=>{
    if(closed)return;
    source=result.source;photos=result.photos;
    if(!source){caption.textContent='The register image could not load.';return}
    // A round trip through the 3D viewer returns its own catalog objects.
    // Resolve by SKU so we don't append duplicate photo tiles to the grid.
    cart=cart.map(({item,qty})=>{
      const original=catalog.find(t=>t.code===(item.original?.code||item.code));
      return {item:item.original?{...item,original}:original,qty};
    });
    catalog.forEach((item,i)=>{
      const button=key(item.name+' '+money(item.cash),39+i%3*220,435+220*Math.floor(i/3),206,206,()=>add(item,i));
      button.dataset.item=item.code;
      productKeys.append(button);
    });
    commit();
    if(!kitchen){
      // Customize the sample drink in place. A tap on the menu still adds a new one.
      const i=cart.findIndex(line=>line.item.original?.code==='latte');
      const button=productKeys.querySelector('[data-item=latte]');
      customize(catalog.find(item=>item.code==='latte'),button,i<0?undefined:i);
    }
    // Pause the demonstration if the visitor opens another film or scrolls away.
    function step(i){
      if(!auto||reduced.matches)return;
      const rect=root.getBoundingClientRect();
      if(document.hidden||document.querySelector('dialog[open]')||rect.bottom<innerHeight*.4){
        after(350,()=>step(i));
        return;
      }
      if(i===3){place();return}
      add(catalog[i],i);
      after(i===2?600:365,()=>step(i+1));
    }
    if(auto)after(420,()=>step(0));
  });
  return ()=>{
    closed=true;timers.forEach(clearTimeout);cancelSpin?.();
    root.removeEventListener('pointerdown',stopAuto);
    root.removeEventListener('keydown',stopAuto);
    if(dialog.open)dialog.close();
  };
}
