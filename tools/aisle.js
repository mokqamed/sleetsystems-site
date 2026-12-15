import {lightStage} from './aisle-studio.js';
import {aisleScroll} from './aisle-scroll.js';
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {createProduct} from './aisle-products.js';

import {products, money, scan, totals, cashierAction} from './checkout.js';
import {createLabelScenes,formats} from './label-scenes.js';
import {createScreens} from './teststore.js';
import {scanStage, blend, checkoutPose, PRINT, LEAVE_SHELF, ENTER, READ, FRONT, TURN, MID_TURN, REAR} from './scan-stage.js';

const clamp=t=>Math.max(0,Math.min(1,t));
const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);
const ease=(a,b,t)=>smooth(clamp((t-a)/(b-a)));
const PI=Math.PI;
function art(w,h,painter){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const g=c.getContext('2d');
  painter(g,(str,x,y,sz,weight=600,color='#111d27',align='left')=>{
    g.fillStyle=color;g.textAlign=align;g.font=weight+' '+sz+'px Manrope,Arial,sans-serif';
    g.fillText(str,x,y);
  });
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=6;
  return map;
}
function code(g,upc,x,y,w,h){
  const L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
  const bits='101'+[...upc.slice(0,6)].map(n=>L[n]).join('')+'01010'+[...upc.slice(6)].map(n=>[...L[n]].map(v=>1-v).join('')).join('')+'101';
  g.fillStyle='#111';
  for(let i=0;i<bits.length;i++)if(bits[i]==='1')g.fillRect(Math.round(x+w*i/95),y,Math.round(x+w*(i+1)/95)-Math.round(x+w*i/95),h);
}
function labelMap(p){
  return art(1080,600,(g,text)=>{
    g.fillStyle='#fffef9';g.fillRect(0,0,1080,600);
    text(p.name,50,115,p.name.length>11?61:80,800,'#101010');
    text(p.pack,53,201,48,550,'#151515');
    code(g,p.code,54,306,480,152);
    text(p.code,290,520,48,600,'#131313','center');
    text('CASH',1018,96,43,700,'#222','right');
    text(money(p.cash),1024,239,136,800,'#0b0b0b','right');
    text('CARD',1018,385,43,700,'#222','right');
    text(money(p.card),1024,529,136,800,'#0b0b0b','right');
  });
}
function group(parent){const g=new T.Group();parent.add(g);return g}
function solid(parent,geom,mat,x=0,y=0,z=0){
  const o=new T.Mesh(geom,mat);parent.add(o);o.position.set(x,y,z);return o;
}
function paint(color,metalness=.07,roughness=.42){return new T.MeshStandardMaterial({color,metalness,roughness})}
function box(p,w,h,d,x,y,z,m,r=.55){
  return solid(p,r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),m,x,y,z);
}
const fades=new Map();
function groundShadow(p,w,h,x,y,z,a=.45,soft=15,round=78){
  const key=soft+'-'+round;
  if(!fades.has(key))fades.set(key,art(384,384,g=>{
    g.filter='blur('+soft+'px)';g.beginPath();g.roundRect(72,72,240,240,round);
    g.fillStyle='#0d1723';g.fill();
  }));
  const o=solid(p,new T.PlaneGeometry(w*1.6,h*1.6),new T.MeshBasicMaterial({map:fades.get(key),transparent:true,depthWrite:false,opacity:a}),x,y,z);
  o.rotation.x=-PI/2;return o;
}
// A stack of parallel rulings approximates a sheet of thermal stock. Arc
// length stays constant as the liner folds back and the printed face separates.
function ribbon(parent,w,h,n,m,rounded=0){
  const geo=new T.BufferGeometry(),v=new Float32Array(6*(n+1)),uv=[],faces=[];
  for(let i=0;i<=n;i++){
    const j=i*2;uv.push(0,1-i/n,1,1-i/n);
    if(i<n)faces.push(j,j+2,j+1,j+2,j+3,j+1);
  }
  geo.setAttribute('position',new T.BufferAttribute(v,3).setUsage(T.DynamicDrawUsage));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(faces);m.side=T.DoubleSide;
  const o=solid(parent,geo,m);o.frustumCulled=false;
  o.bend=fn=>{
    for(let i=0;i<=n;i++){
      const t=i/n,[y,z]=fn(t);
      const d=Math.max(0,rounded-Math.min(t,1-t)*h);
      const hw=w/2-rounded+Math.sqrt(Math.max(0,rounded*rounded-d*d));
      v.set([-hw,y,z,hw,y,z],i*6);
    }
    geo.attributes.position.needsUpdate=true;geo.computeVertexNormals();
  };
  return o;
}
function shelfModel(stage,labels){
  const shelf=group(stage), enamel=paint(0xf1f3f4,.28,.35),metal=paint(0xb4bcc0,.6,.29),slate=paint(0x25313c,.4,.48);
  box(shelf,1550,6,246,0,-3,-124,enamel,1.8);
  box(shelf,1548,42,21,0,-21,-14,enamel,1.4);
  box(shelf,1550,35.5,2,0,-21.7,-2.2,slate);
  box(shelf,1550,3,6,0,-3,-.8,metal,1.15);
  box(shelf,1550,2,4,0,-40.6,-.8,metal,.8);
  for(const x of [-330,-196,-66,66,196,330]){
    const stud=solid(shelf,new T.CylinderGeometry(1.77,1.77,1,24),metal,x,-21.8,-.95);
    stud.rotation.x=PI/2;
    box(shelf,2.4,.37,.15,x,-21.8,-.4,slate,0).rotation.z=.4;
  }
  const slots=labels.map((m,i)=>{
    const x=(i-1)*129;
    box(shelf,68.4,34.6,1,x,-21.8,-1,paint(0xd3d9dc,.3,.35),.35);
    const tag=ribbon(shelf,57.15,31.75,40,m,1.15);
    tag.position.set(x,-21.8,-.24);
    tag.bend(t=>[(.5-t)*31.75,0]);
    return tag;
  });
  return {shelf,slots};
}


export function createAisle(register,RoomEnvironment,model,scanner,refresh){
  const root=document.querySelector('#aisle');
  const canvas=root.querySelector('canvas'),timeline=root.querySelector('input');
  const toggle=root.querySelector('[data-play]');
  const picks=[...root.querySelectorAll('[data-pick]')];
  const starts=[...document.querySelectorAll('[data-start]')];
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(22,1,.004,6);
  const studio=new RoomEnvironment(),pmrem=new T.PMREMGenerator(renderer);
  scene.environment=pmrem.fromScene(studio,.055).texture;
  scene.environmentIntensity=.47;
  studio.dispose();pmrem.dispose();
  for(const [x,y,z,power,color] of [[-4,6,4,1.52,0xfff9f2],[4,2,4,.74,0xf2f9ff],[1,3,-4,1.36,0xe5efff],[-2,-1,4,.31,0xe6edff]]){
    const light=new T.DirectionalLight(color,power);
    light.position.set(x,y,z);scene.add(light);
  }
  const world=group(scene);world.scale.setScalar(.001);
  let pose,flight,studioPose;
  function aim(...targetPose){
    pose=targetPose;
    if(flight){
      const u=flight.progress;
      pose=blend(flight.from,targetPose,u);
      // Pull clear of the display edges when coming back from the customer side.
      const arc=Math.sin(PI*u)*Math.min(1,Math.abs(flight.from[3]-targetPose[3])/PI);
      pose[5]+=240*arc;pose[6]+=180*arc;
    }
    const [x,y,z,yaw,pitch,w,h]=pose;
    const d=.001*Math.max(h,w/camera.aspect)/(2*Math.tan(camera.fov*PI/360));
    const target=new T.Vector3(x,y,z).multiplyScalar(.001);
    camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
    camera.position.multiplyScalar(d).add(target);camera.lookAt(target);
    studioPose?.(pose);
  }
  const items=products.map((_,i)=>createProduct(i));
  renderer.setSize(400,426,false);
  camera.aspect=400/426;camera.updateProjectionMatrix();
  const photos=items.map((item,i)=>{
    world.add(item);
    aim(0,[88,77,74][i],0,.11,.105,0,209);
    renderer.render(scene,camera);
    const p=document.createElement('canvas');p.width=400;p.height=426;
    p.getContext('2d').drawImage(canvas,0,0);
    world.remove(item);
    return p;
  });
  const labels=products.map(p=>new T.MeshStandardMaterial({map:labelMap(p),roughness:.87,side:T.DoubleSide}));
  const {shelf,slots}=shelfModel(world,labels);
  const positions=[-129,0,129],angles=[.085,.03,-.13],shadows=[];
  items.forEach((item,i)=>{
    shelf.add(item);item.position.set(positions[i],0,-66);item.rotation.y=angles[i];
    const w=[96,58,92][i],h=[55,58,92][i];
    shadows.push(groundShadow(shelf,w,h,positions[i],.43,-66,.59,7,110));
    groundShadow(shelf,w*1.24,h*1.85,positions[i]+6,.25,-83,.33,24,102);
    // The remaining stock is set back far enough for the front row to lift out.
    const stock=item.clone();stock.position.z=-166;
    stock.rotation.y=angles[i]-.08;shelf.add(stock);
    groundShadow(shelf,w,h,positions[i],.24,-166,.59,10,116);
  });
  const printer=group(world);
  model.scale.multiplyScalar(1000);
  model.traverse(o=>{
    if(!o.material)return;
    if(o.material.name==='Silk-screen'){
      o.material.side=T.DoubleSide;
    }
    if(o.material.name==='Dark pearl lid')o.material.roughness=.43;
    if(o.material.name==='Gloss feed ramp')o.material.roughness=.28;
  });
  printer.add(model);
  groundShadow(printer,115,162,0,-72.3,-67,.68,8,28);
  groundShadow(printer,162,200,6,-72.6,-74,.34,33,53);
  const inspectStock=group(printer);
  const flat=ribbon(inspectStock,60,44,42,paint(0xe9dabc,.01,.72));
  const sample=ribbon(inspectStock,57.15,31.75,64,labels[0],1.15);
  flat.bend(v=>[-.05-6*v*v,45*v-2]);
  sample.bend(v=>[.19-6*((9+31.28*v)/45)**2,7+v*31.28]);
  inspectStock.rotation.x=.457;
  let spin=false,orbit=-.68,tilt=.268,drag=null;
  const spinner=root.querySelector('[data-spinner]');
  const print=root.querySelector('[data-print]');
  const liner=ribbon(printer,60,90,128,paint(0xdebd78,.01,.73));
  const tag=ribbon(world,57.15,31.75,108,labels[0],1.15);

  let source;
  register.traverse(o=>{if(o.material?.name==='Register display')source=o.material.emissiveMap.image});
  const screens=createScreens(register,products,photos,refresh);
  const sampleCart=products.reduce((cart,p)=>scan(cart,p.code,products),[]);
  screens(sampleCart);
  const checkout=group(world),device=register.clone(true);
  device.scale.multiplyScalar(1000);checkout.add(device);
  groundShadow(checkout,219,140,0,.2,25,.57,6,10);
  groundShadow(checkout,268,171,16,0,15,.23,33,17);
  const drawScanner=scanStage(checkout,scanner,items,groundShadow);
  let till;
  device.traverse(part=>{if(part.material?.name==='Register display')till=part});
  const printScene=createLabelScenes({world,printer,checkout,till,source,photos,labels,items,shelf,shadows,
    slots,positions,angles,ribbon,shadow:groundShadow,aim,drawScanner});
  if(new URLSearchParams(location.search).has('studio')||root.hasAttribute('data-studio')){
    studioPose=lightStage(scene,camera,renderer,world,shelf,printer,checkout);
    root.classList.add('studio');
  }
  const formatButtons=[...root.querySelectorAll('[data-format]')];
  const stockSize=root.querySelector('[data-size]');
  const qualifier=root.querySelector('.aisle-qualifier small');
  let format=null, printScale=1;
  const faces=[...root.querySelectorAll('[data-face]')];
  const clear=root.querySelector('[data-clear]');
  const output=root.querySelector('output');
  const zoom=root.querySelector('[data-cart-zoom]');
  let zoomed=false;
  function cartZoom(on){
    zoomed=on;
    root.classList.toggle('cart-zoom',on);
    zoom.setAttribute('aria-pressed',String(on));
    zoom.title=on?'Show full screen':'Zoom in on the cart';
    zoom.setAttribute('aria-label',zoom.title);
  }
  const queue=[];
  let selected=0,clock=0,playing=false,seen=false,visible=false,raf=0,previous=0;
  let begin=0,end=REAR;
  const track=aisleScroll(root,reduce,p=>{
    if(spin)return;
    if(zoomed)cartZoom(false);
    resetPlayback();
    update(begin+p*(end-begin),false);
  });
  function chapter(from=0,to=REAR){
    timeline.min=begin=from;
    timeline.max=end=to;
    track.range(end-begin);
    stop=end;
  }
  let stop=end, quick=false, previousCart=[], nextCart, shownCart, atTill=false;
  // A timestamp selects one of two immutable sale snapshots. Redrawing a frame
  // or scrubbing back across the barcode cannot add a second copy.
  function choose(i,base=[]){
    selected=i;tag.material=sample.material=labels[i];
    previousCart=base;
    const p=products[i];
    nextCart=scan(base,p.code,products);
    if(!atTill){
      picks.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===selected)));
      output.textContent=p.name+', '+money(p.cash)+' cash, '+money(p.card)+' card.';
    }
  }
  function syncCart(t){
    const active=!spin&&t>=ENTER;
    const cart=t<READ?previousCart:nextCart;
    screens(!spin&&t>=LEAVE_SHELF?cart:sampleCart);
    if(active!==atTill||shownCart!==cart){
      root.classList.toggle('is-checkout',active);
      atTill=active;
      shownCart=cart;
      picks.forEach((button,i)=>{
        const name=products[i].name;
        const qty=cart.find(line=>line.item===products[i])?.qty||0;
        button.querySelector('b').textContent=active&&qty?qty:'';
        if(active)button.removeAttribute('aria-pressed');
        else button.setAttribute('aria-pressed',String(i===selected));
        button.setAttribute('aria-label',active?'Scan '+name:name);
        button.title=active?'Scan '+name:name;
      });
      if(active){
        const sum=totals(cart);
        clear.disabled=!sum.count;
        output.textContent=cart.length?cart.map(line=>line.qty+' × '+line.item.name).join(', ')+
          '. Cash '+money(sum.cash)+'. Card '+money(sum.card)+'.':'Cart empty';
      }
    }
    if(active){
      const face=t<READ-.16?-1:t<MID_TURN?0:1;
      zoom.disabled=face===1&&!cart.length;
      if(zoomed&&zoom.disabled)cartZoom(false);
      faces.forEach((button,i)=>{
        const val=String(i===face);
        if(button.getAttribute('aria-pressed')!==val)button.setAttribute('aria-pressed',val);
      });
    }
  }
  choose(0);
  // The liner rolls down around the peel edge while the top layer feeds forward.
  function backing(s){
    if(s<=12)return [0,s];
    const a=Math.min(2.56,(s-12)/8),tail=Math.max(0,s-12-8*a);
    return [8*(Math.cos(a)-1)-Math.sin(a)*tail,12+8*Math.sin(a)+Math.cos(a)*tail];
  }
  function draw(time){
    if(format){
      tag.visible=inspectStock.visible=liner.visible=false;
      printScene.draw(time,format,selected,printScale);
      renderer.render(scene,camera);
      return;
    }
    syncCart(time);
    // Keep the peel's own timing intact while the camera travels between stations.
    const toPrinter=ease(2.65,PRINT,time);
    const toCounter=ease(LEAVE_SHELF,ENTER,time);
    const picking=time<PRINT,printing=time>=2.65&&time<PRINT+4.55;
    const applying=time>=PRINT+3.66&&time<ENTER;
    const t=time<2.65?time:Math.min(10.65,2.65+Math.max(0,time-PRINT));
    const x=positions[selected];
    inspectStock.visible=spin;
    root.classList.toggle('is-printing',spin||printing);
    root.classList.toggle('is-spinning',spin);
    if(spin){
      shelf.visible=checkout.visible=tag.visible=liner.visible=false;
      printer.visible=true;
      printer.position.set(0,0,0);
      aim(0,0,-58,orbit,tilt,310,238);
      renderer.render(scene,camera);
      return;
    }
    liner.visible=true;
    shelf.visible=picking||applying;
    printer.visible=time>=2.65&&time<PRINT+5.05;
    tag.visible=time>=PRINT&&time<ENTER;
    checkout.visible=time>=LEAVE_SHELF;
    canvas.classList.toggle('selectable',picking);
    if(shelf.visible){
      const lift=picking?ease(1.51,2.63,t):0;
      items.forEach((item,i)=>{
        const a=selected===i?lift:0;
        item.visible=time<LEAVE_SHELF||i!==selected;
        item.position.set(positions[i],25*a,-66+53*a);
        item.rotation.y=angles[i]+a*.29;
        item.rotation.z=a*.055;
        shadows[i].material.opacity=.59*(1-a)*(i===selected?1-ease(LEAVE_SHELF,LEAVE_SHELF+.4,time):1);
        slots[i].visible=picking||i!==selected;
      });
      if(picking){
        const pan=ease(0,2.64,t);
        const shelfView=[x*.43*lift,68+26*lift,-47+27*lift,.19-.28*pan,.119-.07*pan,452-134*lift,274-57*lift];
        // Track down the front edge of the shelf to the printer beneath it.
        shelf.position.set(0,193*toPrinter+210*ease(3.68,PRINT,time),-55*toPrinter);
        printer.position.set(0,-193*(1-toPrinter)-160*(1-ease(2.65,3.12,time)),55*(1-toPrinter));
        if(printer.visible){
          liner.rotation.x=.31;
          liner.bend(v=>backing(lerp(-19,3,v)));
        }
        aim(...blend(shelfView,[0,1,-63,-.71,.25,296,229],toPrinter));
      }
    }
    if(tag.visible){
      tag.position.set(0,0,0);
      const push=ease(2.82,4.95,t),lead=lerp(-3,48,ease(3.44,5.68,t));
      const lift=ease(5.49,6.69,t),turn=ease(5.72,6.99,t),land=ease(6.72,7.97,t);
      const press=ease(7.63,8.67,t),out=ease(9.07,10.65,t);
      const gap=(1-land)*8;
      if(printer.visible){
        printer.position.set(-253*turn*turn-450*ease(6.65,7.62,t),-76*turn,-122*turn);
        liner.rotation.x=.31;
        liner.bend(v=>backing(lerp(-19,lead+6,v)));
      }
      if(applying)shelf.position.set(-x+296*(1-land)**2,21.8-154*(1-ease(6.68,7.55,t))-297*(1-ease(6.31,7.10,t)),-247*(1-land));
      const len=31.75, sample=len/108;
      let y=.21+lerp(0,15.875,lift),z=lerp(lead-len,gap+31.75*(1-turn)*.2-.24,lift);
      // Each strip rotates about the previous strip. The face does not stretch during the peel.
      tag.bend(v=>{
        if(v){
          const s=lead-len+len*v-sample*.5;
          const free=Math.max(0,s-12);
          const curl=-Math.min(.67,.021*free);
          const flying=.43*Math.sin((v-.5)*PI)*Math.sin(lift*PI);
          const angle=lerp(curl,PI/2,lift)+flying-1.11*land*Math.max(0,v-press);
          y-=sample*Math.sin(angle);z+=sample*Math.cos(angle);
        }
        return [y,z];
      });
      tag.rotation.x=.31*(1-lift);
      tag.rotation.z=.205*Math.sin(turn*PI)-.13*Math.sin(land*PI);
      tag.rotation.y=.36*Math.sin(turn*PI)+.25*Math.sin(land*PI);
      if(t<6.69){
        const peelView=ease(4.13,5.54,t)*(1-ease(5.68,6.69,t));
        const w=lerp(296,102,push),h=lerp(229,72,push)+6*push*(1-lift);
        aim(0,lerp(1,-1.5,push)+6.5*lift,-63+84*push-12*lift,-.71+.48*push+.56*lift-.37*peelView,
          .25+.39*push-.52*lift-.09*peelView,w,h);
      }else{
        aim(-x*.19*out,5*(1-land)+91*out,9*(1-land)-40*out,.33-.48*land-.1*out,
          .12-.1*land+.085*out,102+214*out,72+198*out);
      }
    }
    if(checkout.visible){
      // Follow the same package from its shelf position to the counter.
      const distance=1090;
      const travel=1-toCounter;
      checkout.position.set(distance*travel,0,40*travel);
      if(applying){
        const shift=-distance*toCounter-780*ease(ENTER-1.1,ENTER,time);
        shelf.position.x+=shift;tag.position.x=shift;
        shelf.position.z-=40*toCounter;tag.position.z=-40*toCounter;
      }
      drawScanner(time,selected,angles[selected],distance);
      // Portrait frames have room to include the totals below all three rows.
      const comparison=camera.aspect<1.02
        ?[97,246,-59,PI,.349,149,199]:[97,293,-42,PI,.349,151,91];
      const closeup=begin===FRONT
        ?blend(checkoutPose(time),comparison,ease(REAR,REAR+1.7,time))
        :checkoutPose(time);
      if(zoomed&&time===FRONT)aim(95,231,53,0,.524,140,190);
      else if(zoomed&&time===REAR)aim(97,246,-59,PI,.349,143,190);
      else if(time<ENTER){
        const shelfEnd=[-x*.19,91,-40,-.25,.105,316,270];
        const follow=blend(shelfEnd,closeup,toCounter);
        follow[1]+=47*Math.sin(PI*toCounter);
        follow[2]+=170*Math.sin(PI*toCounter);
        aim(...follow);
      }else aim(...closeup);
    }
    renderer.render(scene,camera);
  }


  function sync(){
    timeline.value=clock;
    const p=(clock-begin)/(end-begin)*100;
    track.reflect(p/100);
    timeline.style.setProperty('--progress',p+'%');
    const printingStage=format==='shelf'?
      (clock<2.5?'Scanning '+products[selected].name:clock<6.7?'Shelf labels on the register':clock<10.75?'Printing the shelf label':'Placing the label on the shelf'):
      format==='nutrition'?'Printing a sample nutrition label':'Printing a dual-price sign';
    timeline.setAttribute('aria-valuetext',format?printingStage:clock<2.65?'Choose an item':clock<PRINT+4.04?'Printing the label':clock<LEAVE_SHELF?'Placing the label':clock<READ?'Scanning '+products[selected].name:clock<MID_TURN?'Cashier display':'Customer display');
    toggle.setAttribute('aria-label',playing?'Pause':clock>=end?'Replay':'Play');
    toggle.dataset.state=playing?'pause':clock>=end?'replay':'play';
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(Math.max(1.5,devicePixelRatio),2,2048/Math.max(w,h)));
    renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    draw(clock);
  }
  function tick(now){
    raf=0;
    if(!playing||!visible||document.hidden)return;
    const dt=previous?Math.min(.065,(now-previous)/1000):0;
    if(flight){
      flight.elapsed+=dt;
      flight.progress=ease(0,flight.duration,flight.elapsed);
      if(flight.progress>=1)flight=null;
    }else clock=Math.min(stop,clock+dt*(quick?1.55:1));
    previous=now;
    if(!flight&&clock===stop){
      if(queue.length){rescan(queue.shift());return}
      playing=false;
      quick=false;stop=end;
    }
    sync();draw(clock);
    if(playing)raf=requestAnimationFrame(tick);
  }
  function update(t,play){
    seen=true;clock=t;playing=play;previous=0;
    if(raf)cancelAnimationFrame(raf);
    raf=0;sync();draw(clock);
    if(play&&visible)raf=requestAnimationFrame(tick);
  }
  function resetPlayback(){
    stop=end;quick=false;queue.length=0;flight=null;
  }
  function glideTo(t,play){
    if(!reduce.matches&&pose){
      const turning=Math.abs(pose[3]-checkoutPose(t)[3])>1.4;
      flight={from:pose,elapsed:0,progress:0,duration:turning?1.25:.78};
    }
    if(!play&&flight)stop=t;
    update(t,play||!!flight);
  }
  function leaveFormats(){
    chapter();
    if(!format)return;
    format=null;printScene.release();
    root.classList.remove('show-formats');
    qualifier.textContent='Printer model may vary.';
    resetPlayback();
  }
  function printExample(kind,index=formats[kind].item,scale=1){
    const spec=formats[kind];
    resetPlayback();cartZoom(false);spin=false;
    root.classList.remove('is-spinning','is-checkout');
    root.classList.add('is-printing','show-formats');
    format=kind;printScale=scale;
    atTill=false;shownCart=undefined;
    screens(sampleCart);
    choose(index);
    formatButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.format===kind)));
    const custom=kind!=='shelf';
    const sizes=custom?[1,kind==='sign' ? .75 : 2/3]:[1];
    stockSize.replaceChildren(...sizes.map(k=>{
      const option=document.createElement('option');
      option.value=String(k);
      option.textContent=Number((spec.width*k).toFixed(2))+' × '+Number((spec.height*k).toFixed(2))+' in';
      return option;
    }));
    stockSize.disabled=!custom;
    stockSize.value=String(scale);
    qualifier.textContent=(custom?'Design preview · ':'')+'Printer model may vary.';
    chapter(0,spec.duration);
    update(reduce.matches?spec.still:0,!reduce.matches);
  }
  function showBasket(){
    leaveFormats();cartZoom(false);spin=false;
    resetPlayback();choose(0);
    previousCart=nextCart=sampleCart;
    chapter(FRONT,REAR+3.8);
    update(reduce.matches?REAR:FRONT,!reduce.matches);
  }
  function checkoutStart(){
    leaveFormats();cartZoom(false);spin=false;
    resetPlayback();choose(selected);
    chapter(ENTER);
    update(reduce.matches?FRONT:ENTER,!reduce.matches);
  }
  formatButtons.forEach(b=>b.onclick=()=>printExample(b.dataset.format));
  stockSize.onchange=()=>printExample(format,selected,Number(stockSize.value));
  root.querySelector('[data-label-mode]').onclick=()=>printExample('shelf');
  root.querySelector('[data-checkout-mode]').onclick=checkoutStart;
  root.querySelector('[data-basket]').onclick=showBasket;
  function rescan(i){
    if(begin===FRONT)chapter(ENTER);
    cartZoom(false);
    choose(i,shownCart);
    if(reduce.matches){update(FRONT,false);return}
    quick=true;
    stop=FRONT;
    glideTo(ENTER,true);
  }
  function pick(i){
    if(atTill){
      if(playing&&clock<FRONT){
        // Finish the current pan before going back to scan the next product.
        queue.push(i);stop=FRONT;return;
      }
      rescan(i);return;
    }
    choose(i);
    if(spin){draw(clock);return}
    update(reduce.matches?PRINT+6.16:1.46,!reduce.matches);
  }
  function edit(cart){
    if(begin===FRONT)chapter(ENTER);
    resetPlayback();
    previousCart=nextCart=cart;
    update(clock<MID_TURN?FRONT:REAR,false);
  }
  clear.onclick=()=>edit([]);
  zoom.onclick=()=>{
    resetPlayback();cartZoom(!zoomed);
    update(clock<MID_TURN?FRONT:REAR,false);
    track.reveal();
  };
  faces.forEach((b,i)=>b.onclick=()=>{
    resetPlayback();
    glideTo(i?REAR:FRONT,false);
  });
  picks.forEach((b,i)=>b.onclick=()=>pick(i));
  toggle.onclick=()=>{
    cartZoom(false);
    if(clock>=end&&!flight){
      resetPlayback();
      if(!format&&begin!==FRONT)choose(selected);
      update(begin,true);
    }
    else update(clock,!playing);
  };
  timeline.oninput=()=>{cartZoom(false);resetPlayback();update(Number(timeline.value),false)};
  const ray=new T.Raycaster();
  function showPrinter(){
    leaveFormats();cartZoom(false);resetPlayback();choose(selected);spin=true;
    track.range(0);
    orbit=-.68;tilt=.268;
    update(PRINT,false);
  }
  spinner.onclick=()=>{showPrinter();canvas.focus({preventScroll:true})};
  print.onclick=()=>{
    printExample('shelf',selected);toggle.focus({preventScroll:true});
  };
  canvas.onpointerdown=e=>{
    if(!spin||e.button!==0||drag)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,a:orbit,p:tilt};
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    orbit=drag.a-5*(e.clientX-drag.x)/canvas.clientWidth;
    tilt=T.MathUtils.clamp(drag.p+2.6*(e.clientY-drag.y)/canvas.clientHeight,.025,1.24);
    draw(clock);
  };
  canvas.onlostpointercapture=()=>{drag=null};
  canvas.onkeydown=e=>{
    if(!spin)return;
    if(e.key==='ArrowLeft')orbit-=.23;
    else if(e.key==='ArrowRight')orbit+=.23;
    else if(e.key==='ArrowUp')tilt=Math.min(1.24,tilt+.14);
    else if(e.key==='ArrowDown')tilt=Math.max(.025,tilt-.14);
    else if(e.key==='Home'){orbit=-.68;tilt=.268}
    else if(e.key==='Enter'){print.click()}
    else return;
    e.preventDefault();draw(clock);
  };
  canvas.onclick=e=>{
    if(spin)return;
    if(format){toggle.click();return}
    if(atTill&&clock>=READ&&clock<TURN+.55){
      const b=canvas.getBoundingClientRect();
      ray.setFromCamera(new T.Vector2(2*(e.clientX-b.left)/b.width-1,1-2*(e.clientY-b.top)/b.height),camera);
      const hit=ray.intersectObject(till,false)[0];
      if(hit){
        const cart=cashierAction(1920*hit.uv.x,1080*hit.uv.y,shownCart,products);
        if(cart){edit(cart);return}
      }
    }
    if(clock<2.65){
      const b=canvas.getBoundingClientRect();
      ray.setFromCamera(new T.Vector2(2*(e.clientX-b.left)/b.width-1,1-2*(e.clientY-b.top)/b.height),camera);
      const hits=ray.intersectObjects(items,true);
      if(hits.length){
        let item=hits[0].object;
        while(item.parent!==shelf)item=item.parent;
        pick(items.indexOf(item));return;
      }
    }
    toggle.click();
  };
  starts.forEach(b=>b.onclick=()=>{
    const key=b.dataset.start;
    if(formats[key])printExample(key);
    else if(key==='customer')showBasket();
    else if(Number(key)===ENTER)checkoutStart();
    else{
      leaveFormats();spin=false;cartZoom(false);resetPlayback();choose(selected);
      update(0,false);
    }
    track.reveal();
    (spin?canvas:root).focus({preventScroll:true});
  });
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting&&entry.intersectionRatio>=.34;
    if(visible)update(clock,seen?playing:!track.active&&!reduce.matches);
  },{threshold:[0,.34]}).observe(canvas);
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden&&visible)update(clock,playing);
  });
  reduce.addEventListener('change',()=>{
    if(reduce.matches){
      resetPlayback();
      update(clock,false);
    }
  });
  new ResizeObserver(resize).observe(canvas);
  root.classList.add('loaded');
  track.range(end-begin);
  const scenes={
    '#checkout':checkoutStart, '#customer':showBasket, '#printer':showPrinter,
    '#shelf-label':()=>printExample('shelf'), '#nutrition':()=>printExample('nutrition'),
    '#sign':()=>printExample('sign')
  };
  function openScene(){
    const scene=scenes[location.hash];
    if(!scene)return;
    scene();
    track.reveal();
  }
  window.addEventListener('hashchange',openScene);
  openScene();
  resize();sync();
  starts.forEach(b=>b.disabled=false);

  // The rotating register and the close-up share both textures and hit targets.
  return uv=>{
    const cart=cashierAction(uv.x*1920,uv.y*1080,atTill?shownCart:sampleCart,products);
    if(!cart)return false;
    leaveFormats();spin=false;cartZoom(false);resetPlayback();
    previousCart=nextCart=cart;
    update(FRONT,false);
    return true;
  };
}

