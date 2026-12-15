import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { createAisle } from './aisle.js';
import { createProduct } from './aisle-products.js';
import { catalogs,productPhotos,sampleCart } from './business-catalog.js';
import { products,checkoutItems,cashierAction } from './checkout.js';
import { createScreens } from './teststore.js';

const stage = document.querySelector('#turntable');
const canvas = stage.querySelector('canvas');
const modal = document.querySelector('#inspect');
const home = stage.parentElement;
const text = stage.querySelector('.detail');
const controls = stage.querySelectorAll('[data-perspective]');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const studioView=stage.hasAttribute("data-studio");
const showroom=stage.hasAttribute('data-feature-turntable');
// A turntable on the fixed marble surface has just one axis. The inspection
// dialog has a neutral background, so the camera can move freely there.
const onCounter=()=>showroom && !modal.open;
const tau = Math.PI*2;
const clamp = THREE.MathUtils.clamp;

// Orbit the camera around the actual register. Distances in metres.
const views = {
  counter: [.627, .099, .173, 1.05, 'Hold and drag to rotate'],
  cashier: [0, .112, .173, 1.053, 'Ring up items and see the cash and card totals.'],
  side: [1.576, .084, .173, 1.035, 'Two displays share one counter stand.'],
  hinge: [1.604, .115, .227, 2.17, 'Display mounts and hinges'],
  ports: [1.484, .046, .158, 3.05, 'USB ports and power switch'],
  base: [2.43, .056, .072, 1.76, 'Rear cable opening'],
  customer: [Math.PI, .097, .17, 1.038, 'Customers can check each item and both prices.']
};
if(studioView){
  views.counter[4]='Hold and drag to rotate';
  views.cashier[4]='Cashier display';
  views.customer[4]='Customer display';
  views.side[4]='Side profile';
}
function fallback(){
  const palette=stage.querySelector('.palette');
  if(palette)palette.hidden=true;
  canvas.hidden=true;
  const poster=stage.querySelector('.poster');
  if(showroom&&stage.dataset.business&&stage.dataset.business!=='all'){
    poster.src='/assets/store/turntable-'+stage.dataset.business+'.webp';
  }
  poster.hidden=false;
  stage.querySelector('.views').hidden=true;
  stage.querySelector('.inspect').hidden=true;
  stage.querySelector('.turn-hint').hidden=true;
  text.textContent='SleetPOS dual-screen register';
}
async function start(){
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'low-power'});
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(17,1,.038,6);
  const loader=new GLTFLoader();
  // The public site permits same-origin images only. Use the original WebPs
  // in place of blob URLs while retaining a self-contained file for download.
  if(location.protocol!=='file:')loader.register(parser=>{
    for(const image of parser.json.images){
      if(['current_register_cafe','current_customer_cart'].includes(image.name)){
        delete image.bufferView;
        image.uri='../'+image.name+'.webp';
        image.mimeType='image/webp';
      }
    }
    return {name:'SleetScreens'};
  });
  const aisle=document.querySelector('#aisle');
  const printerAsset=aisle?new GLTFLoader().loadAsync('/assets/counter/label-printer.glb'):null;
  const scannerAsset=aisle?new GLTFLoader().loadAsync('/assets/counter/scanner.glb'):null;
  const {scene: register}=await loader.loadAsync('/assets/counter/register.glb');
  scene.add(register);
  const studio=new RoomEnvironment();
  const pmrem=new THREE.PMREMGenerator(renderer);
  scene.environment=pmrem.fromScene(studio,.04).texture;
  scene.environmentIntensity=showroom ? .42 : .53;
  studio.dispose(); pmrem.dispose();
  const champagne = {
    'Graphite satin':[.46,.408,.358,.48,.4],
    'Removable panels':[.525,.462,.405,.43,.39],
    'Frame rail':[.53,.48,.425,.56,.31],
    'Bright cut':[.75,.68,.60,.72,.24],
    'Inlaid strip':[.46,.448,.43,.79,.16],
  };
  const metals=new Map();
  const screens=new Set();
  register.traverse(part=>{
    if (!part.isMesh) return;
    const m=part.material;
    if (m.emissiveMap) {
      screens.add(m);
      m.emissiveMap.anisotropy=Math.min(12,renderer.capabilities.getMaxAnisotropy());
      m.envMapIntensity=.04;
    }
    if(m.name==='Glass') {m.envMapIntensity=.07;m.roughness=.23}
    if(m.emissiveMap || m.name==='Glass'){
      // The long diagonal reflection shifts across the glass when turned.
      m.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
          vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
          float face=sign(inverseTransformDirection(normal,viewMatrix).z);
          float u=face*ray.x+1.9*ray.y;
          float lightWindow=smoothstep(.675,.68,u)*(1.-smoothstep(.91,1.16,u));
          float sheen=pow(1.0-max(0.,dot(normal,normalize(vViewPosition))),3.);
          float edgeLight=smoothstep(1.39,1.62,u)*(1.-smoothstep(1.62,1.87,u));
          outgoingLight+=(.22+.78*sheen)*vec3(.91,.96,1.)*(.001+lightWindow*(.018+.105*smoothstep(.675,.955,u))+.041*edgeLight+.055*sheen);
          #include <opaque_fragment>
        `);
      };
    }
    if(champagne[m.name]){
      if(!metals.has(m))metals.set(m,[...m.color.toArray(),m.metalness,m.roughness]);
      // World-space ambient occlusion around the stand and under the hinges.
      // Fine scattering on the casting leaves the cut lip and inlay polished.
      m.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec3 surface;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          surface=(modelMatrix*vec4(position,1.)).xyz;
        `);
        shader.fragmentShader='varying vec3 surface;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
          vec3 p=surface;

          float proximity=length(max(abs(p.xz-vec2(0.,-.021))-vec2(.077,.017),0.));
          float base=mix(.16,.95,smoothstep(0.,.046,proximity));
          float pillar=(.58+.48*smoothstep(.015,.061,p.y))*(1.-.54*smoothstep(.063,.183,p.y));
          float nearStand=(1.-smoothstep(.018,.036,abs(p.z)))*(1.-smoothstep(.079,.086,abs(p.x)));
          float mount=(1.-smoothstep(.02,.13,abs(p.x)))*smoothstep(.115,.208,p.y);
          float inside=1.-smoothstep(.021,.102,abs(p.z));
          float shadow=mix(1.-.58*inside*mount,pillar,nearStand*(1.-smoothstep(.184,.211,p.y)));
          float facing=dot(normal,normalize(vViewPosition));
          float rim=1.-max(0.,facing);
          float edge=smoothstep(.16,.99,rim);
          float grain=fract(52.982*fract(dot(floor(p*7500.),vec3(.06711056,.00583715,.02931039))));
          float finish=mix(.954,1.046,grain);
          float shade=mix(base,shadow,smoothstep(.0161,.0167,p.y));

          vec3 R=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
          float glow=.10*pow(max(0.,dot(R,normalize(vec3(1.,.12,-.42)))),8.);
          glow+=.09*pow(max(0.,dot(R,normalize(vec3(.35,.18,-1.)))),15.);
          glow+=.040*pow(max(0.,dot(R,normalize(vec3(-.15,.31,1.)))),12.);
          float backPlate=smoothstep(.012,.039,abs(p.z))*smoothstep(.12,.16,p.y);
          float mountShade=1.-.54*backPlate*(1.-smoothstep(.035,.145,abs(p.x)))*(1.-smoothstep(.0,.095,abs(p.y-.214)));
          float baseStrip=(1.-smoothstep(.008,.0085,abs(p.z-.0675)))*step(.01594,p.y)*(1.-step(.0161,p.y));
          float stripLight=.135*smoothstep(.072,.074,abs(p.x+.4*(R.x-.58)));
          outgoingLight=(outgoingLight*finish+glow*(.31+.69*diffuseColor.r))*shade*mountShade+vec3(.012,.014,.016)*edge*edge;
          outgoingLight=mix(outgoingLight,outgoingLight*.45+stripLight,baseStrip);
          #include <opaque_fragment>
        `);
      };
    }
  });
  function finish(color){
    for(const [m,original] of metals){
      const settings=color==='champagne'?champagne[m.name]:original;
      m.color.fromArray(settings);m.metalness=settings[3];m.roughness=settings[4];
    }
    stage.querySelectorAll('[data-finish]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.finish===color)));
    schedule();
  }
  stage.querySelectorAll('[data-finish]').forEach(b=>b.onclick=()=>finish(b.dataset.finish));
  const display=stage.querySelector('[data-display]');
  if(display)display.onclick=()=>{
    const off=display.getAttribute('aria-pressed')==='true';
    display.textContent=off?'Screens off':'Screens on';
    display.setAttribute('aria-pressed',String(!off));
    for(const m of screens)m.emissiveIntensity=off?0:.88;
    schedule();
  };
  for(const [x,y,z,power,color] of [[4,2.5,4,1.22,0xfffbf6],[-5,6,1,1.72,0xffffff],[1,3,-4,1.62,0xe2ecfa],[-2,-1,4,.36,0xeaf2ff]]){
    const light=new THREE.DirectionalLight(color,power);
    light.position.set(x,y,z);scene.add(light);
  }

  // Two soft shadows on the counter plane. The smaller one hugs the rectangular foot.
  function shadow(w,h,fade,opacity,offset,y,z=-offset){
    const surface=document.createElement('canvas');
    surface.width=surface.height=512;
    const ctx=surface.getContext('2d');
    ctx.filter='blur('+fade+'px)';
    ctx.fillStyle='#0b1a2a';
    ctx.beginPath();ctx.roundRect(128,128,256,256,20);ctx.fill();
    const material=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(surface),transparent:true,opacity,depthWrite:false});
    const plane=new THREE.Mesh(new THREE.PlaneGeometry(w*2,h*2),material);
    plane.rotation.x=-Math.PI/2; plane.position.set(offset,y,z);
    scene.add(plane);
  }
  shadow(.219,.14,7,.58,0,.0002,.0255);
  shadow(.266,.165,37,.24,.017,0,.016);
  if(showroom){
    // A broad leftward shadow from the window at the right of the counter.
    shadow(.319,.154,34,.29,-.041,.00001,-.002);
    shadow(.29,.146,21,.22,-.037,.00006,.012);
  }
  const counterPose=angle=>[angle,views.counter[1],views.counter[2],views.counter[3]];
  let [yaw,pitch,center,zoom]=views.counter;
  let intro=!studioView&&!reduce.matches && (!showroom || window.scrollY < window.innerHeight * .5);
  // Render the first frame while the brand draws. Start the swivel only
  // when the counter is coming into view, even on a warm cache.
  let covered=intro && showroom && document.documentElement.matches('.arriving:not(.landing)');
  if(covered)document.addEventListener('sleet:reveal',()=>{
    covered=false;
    if(window.scrollY>=window.innerHeight*.5)intro=false;
    schedule();
  },{once:true});
  let startTime,showSelection=false;
  const poster=stage.querySelector('.poster');
  let target=[yaw,pitch,center,zoom];
  let pointer=null, frame=0, last=0, width=0, height=0;
  const draw=t=>{
    frame=0;
    if(!width||!height)return;
    const f=reduce.matches||pointer?1:1-Math.exp(-clamp(t-last,1,64)/126);
    last=t;
    const delta=target.map((n,i)=>n-[yaw,pitch,center,zoom][i]);
    const moving=delta.some(v=>Math.abs(v)>.0002);
    [yaw,pitch,center,zoom]=target.map((n,i)=>moving?n-(1-f)*delta[i]:n);
    // A single arc around the stand. Leave the pitch and counter contact fixed.
    if(intro && !covered){
      startTime??=t;
      const elapsed=t-startTime;
      if(showSelection){
        // Angle the newly stocked screen toward the visitor, then settle back.
        yaw=target[0]-.29*Math.sin(Math.PI*Math.min(elapsed/1480,1))**2;
        intro=elapsed<1480;
      }else if(showroom){
        // Let the first frame settle, show the second display, then ease home.
        const sweep=THREE.MathUtils.smootherstep(elapsed,180,1210);
        const settle=THREE.MathUtils.smootherstep(elapsed,1280,2520);
        yaw=target[0]+THREE.MathUtils.degToRad(32)*(sweep-settle);
        intro=elapsed<2520;
      }else{
        const progress=Math.min(elapsed/1550,1);
        yaw=target[0]+.16*Math.sin(progress*Math.PI)**2;
        intro=progress<1;
      }
      if(reduce.matches){intro=false;yaw=target[0]}
    }
    const radius=Math.max(.452,.512/camera.aspect)/(2*Math.tan(8.5*Math.PI/180)*zoom);
    camera.position.set(radius*Math.sin(yaw)*Math.cos(pitch),center+radius*Math.sin(pitch),radius*Math.cos(yaw)*Math.cos(pitch));
    camera.lookAt(0,center,0);
    renderer.render(scene,camera);
    if(!poster.hidden)poster.hidden=true;
    if((intro && !covered) || (moving && f<1))schedule();
  };
  function schedule(){if(!frame){if(!last)last=performance.now()-16;frame=requestAnimationFrame(draw)}}
  const size=()=>{
    width=canvas.clientWidth; height=canvas.clientHeight;
    if(!width||!height)return;
    renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio,1.5),2,2048/Math.max(width,height)));
    renderer.setSize(width,height,false);
    camera.aspect=width/height; camera.updateProjectionMatrix();schedule();
  };
  function label(key){
    controls.forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.perspective===key)));
    stage.querySelector('.turn-hint').style.display=key && key!=='counter'?'none':'';
    text.textContent=views[key||'counter'][4];
  }
  // A user interaction takes over from the angle actually on screen.
  function takeOver(){
    if(!intro)return;
    intro=false;
    target=[yaw,pitch,center,zoom];
  }
  function go(key){
    intro=false;
    const [angle,p,c,z]=views[key];
    const near=angle+tau*Math.round((yaw-angle)/tau);
    target=onCounter()?counterPose(near):[near,p,c,z]; label(key);schedule();
  }
  controls.forEach(btn=>btn.addEventListener('click',()=>go(btn.dataset.perspective)));
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||pointer)return;
    intro=false;
    canvas.setPointerCapture(e.pointerId);
    pointer={id:e.pointerId,x:e.clientX,y:e.clientY,angle:yaw,tilt:pitch};
    target=[yaw,pitch,center,zoom]; canvas.classList.add('held');
  });
  canvas.addEventListener('pointermove',e=>{
    if(!pointer||pointer.id!==e.pointerId)return;
    const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
    if(Math.abs(dx)+Math.abs(dy)<3&&!pointer.moved)return;
    pointer.moved=true;
    const angle=pointer.angle-dx*5/width;
    if(onCounter()){
      if(Math.abs(dx)<3&&!pointer.labelled)return;
      target=counterPose(angle);
    }else{
      const z=modal.open||studioView?target[3]:1;
      target=[angle,clamp(pointer.tilt+dy*2/height,.03,1.08),studioView?center:z>1.25?.215:.173,z];
    }
    if(!pointer.labelled){label('');pointer.labelled=true}schedule();
  });
  // A tap on a display faces it toward the visitor. The stand opens the side view.
  let cashierTap;
  const ray=new THREE.Raycaster();
  canvas.addEventListener('pointerup',e=>{
    if(!pointer||pointer.id!==e.pointerId||pointer.moved)return;
    const b=canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(2*(e.clientX-b.left)/b.width-1,1-2*(e.clientY-b.top)/b.height),camera);
    const hit=ray.intersectObject(register,true)[0];
    if(!hit)return;
    if(hit.object.material.name==='Register display' && cashierTap?.(hit.uv))return;
    const key=hit.object.parent.name;
    const view=key==='Cashier'?'cashier':key==='Customer'?'customer':'side';
    go(stage.querySelector('[data-perspective='+view+']').getAttribute('aria-pressed')==='true'?'counter':view);
  });
  canvas.addEventListener('lostpointercapture',()=>{pointer=null;canvas.classList.remove('held')});
  canvas.addEventListener('keydown',e=>{
    const step={ArrowLeft:[-.24,0],ArrowRight:[.24,0],ArrowUp:[0,.12],ArrowDown:[0,-.12]}[e.key];
    if(e.key==='Home'){e.preventDefault();go('counter');return}
    if(!step||(onCounter()&&step[1]))return;
    takeOver();e.preventDefault();label('');
    const angle=target[0]+step[0];
    target=onCounter()?counterPose(angle):[angle,clamp(target[1]+step[1],.03,1.08),target[2],target[3]];
    schedule();
  });
  stage.querySelector('.inspect').onclick=()=>{
    if(modal.open){modal.close();return}
    takeOver();
    modal.append(stage);modal.showModal();size();
    stage.querySelector('.inspect').setAttribute('aria-label','Close expanded view');
    canvas.focus({preventScroll:true});
  };
  modal.addEventListener('close',()=>{
    // Preserve the side the visitor was looking at. Restore the fixed
    // camera before the first inline frame, even after zooming or tilting.
    if(showroom){
      intro=false;
      pointer=null;
      canvas.classList.remove('held');
      target=counterPose(yaw);
      [yaw,pitch,center,zoom]=target;
      label('');
    }else if(!studioView&&target[3]>1.2)go('counter');
    home.append(stage);size();
    const btn=stage.querySelector('.inspect');btn.setAttribute('aria-label','Expand register');btn.focus({preventScroll:true});
  });
  stage.querySelectorAll('[data-zoom]').forEach(btn=>btn.onclick=()=>{
    target[3]=clamp(target[3]+Number(btn.dataset.zoom),1,studioView?3.5:1.85);
    if(!studioView)target[2]=.173+Math.min(1,(target[3]-1)*2)*.064;
    schedule();
  });
  if(!aisle&&showroom){
    // Keep the register interactive without loading the aisle, scanner or printer.
    await Promise.all([document.fonts.load('400 18px TestStore'),document.fonts.load('700 28px TestStore')]);
    register.visible=false;
    const lens=new THREE.PerspectiveCamera(22,400/426,.004,6);
    renderer.setSize(400,426,false);
    const photos=products.map((item,i)=>{
      const pack=createProduct(i);
      pack.scale.setScalar(.001);scene.add(pack);
      const centre=new THREE.Vector3(0,[.088,.077,.074][i],0);
      lens.position.set(.059,.056,.531).add(centre);
      lens.lookAt(centre);
      renderer.render(scene,lens);
      const image=document.createElement('canvas');
      image.width=400;image.height=426;image.getContext('2d').drawImage(canvas,0,0);
      scene.remove(pack);
      pack.traverse(mesh=>{
        mesh.geometry?.dispose();
        mesh.material?.map?.dispose();
        mesh.material?.dispose();
      });
      return image;
    });
    register.visible=true;
    const toyPhoto=new Image();
    toyPhoto.src='/assets/store/toy-car.webp';
    await toyPhoto.decode().then(()=>photos.push(toyPhoto),()=>{});
    const photo=productPhotos(checkoutItems.map((item,i)=>[item,photos[i]]));
    const screens=createScreens(register,checkoutItems,photos,schedule);
    // This can be selected while the model is loading. Only the latest choice
    // may paint. Keep edits in this tab when switching back to an earlier sale.
    const sales=new Map();
    let revision=0;
    // The order-entry preview and both sides of the 3D register share a sale.
    // Resolve item photos against this bundle's own catalog object identities.
    const localSale=(key,catalog)=>{
      const order=stage.previewOrders?.[key];
      return order?.map(({item,qty})=>{
        const original=catalog.find(p=>p.code===(item.original?.code||item.code));
        return {item:item.original?{...item,original}:original,qty};
      });
    };
    async function changeBusiness(){
      const version=++revision;
      const key=stage.dataset.business||'all';
      const layout=catalogs[key];
      const images=await Promise.all(layout.catalog.map(photo));
      if(version!==revision)return;
      const catalog=layout.catalog;
      let cart=localSale(key,catalog)||sales.get(key)||sampleCart(layout);
      const photos=new Map(catalog.map((item,i)=>[item,images[i]]));
      screens(cart,{...layout,photos});
      cashierTap=uv=>{
        const edited=cashierAction(uv.x*1920,uv.y*1080,cart,catalog);
        if(!edited)return false;
        cart=edited;sales.set(key,cart);
        if(stage.previewOrders?.[key])stage.previewOrders[key]=cart;
        screens(cart);return true;
      };
      if(stage.dataset.display&&!intro&&!pointer&&!reduce.matches&&onCounter()&&
          stage.querySelector('[data-perspective=counter][aria-pressed=true]')){
        startTime=undefined;
        showSelection=intro=true;
      }
      stage.dataset.display=key;
    }
    await changeBusiness();
    stage.addEventListener('businesschange',changeBusiness);
    stage.addEventListener('previeworder',changeBusiness);

    // Render the handoff on the real register, sharing its lighting, contact
    // shadows and last order. Match the front-facing product render at frame 0.
    stage.orderSpin=output=>{
      if(canvas.hidden||renderer.getContext().isContextLost())return;
      const lens=new THREE.PerspectiveCamera(17,8/7,.038,6);
      const g=output.getContext('2d');
      const radius=.452/(2*Math.tan(8.5*Math.PI/180)*1.17);
      const oldSize=renderer.getSize(new THREE.Vector2());
      const oldRatio=renderer.getPixelRatio();
      renderer.setPixelRatio(1);
      renderer.setSize(output.width,output.height,false);
      return {
        render(t){
          const yaw=1.5*Math.PI*t;
          const pitch=.25-.15*Math.sin(Math.PI*t);
          const r=radius*(1+.13*Math.sin(Math.PI*t));
          lens.position.set(r*Math.sin(yaw)*Math.cos(pitch),.165+r*Math.sin(pitch),r*Math.cos(yaw)*Math.cos(pitch));
          lens.lookAt(0,.165,0);
          renderer.render(scene,lens);
          g.clearRect(0,0,output.width,output.height);
          g.drawImage(canvas,0,0,output.width,output.height);
        },
        finish(){
          renderer.setPixelRatio(oldRatio);
          renderer.setSize(oldSize.x,oldSize.y,false);
          size();
        }
      };
    };
    if(stage.dataset.display!==stage.dataset.business && stage.dataset.business)await changeBusiness();
  }
  if(aisle){
    const [printer,scanner]=await Promise.all([printerAsset,scannerAsset,
      document.fonts.load('400 18px TestStore'),document.fonts.load('700 28px TestStore'),document.fonts.ready]);
    cashierTap=createAisle(register,RoomEnvironment,printer.scene,scanner.scene,schedule);
  }
  new ResizeObserver(size).observe(canvas);
  label('counter');size();

  if(studioView)finish('champagne');
  stage.classList.add('ready');
  canvas.addEventListener('webglcontextlost',fallback);

}
start().catch(fallback);
