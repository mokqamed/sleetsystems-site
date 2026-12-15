import * as T from 'three';
import {shelfScreen} from './shelf-screen.js';
import {drawLabel} from './label-art.js';
import {products} from './checkout.js';
import {ENTER,blend} from './scan-stage.js';

const mix=T.MathUtils.lerp, pi=Math.PI;
const ease=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
const up=new T.Vector3(0,1,0);
const outlet=new T.Vector3(279,72.5,128);
const yaw=-.30;
const wide=[-33,159,102,-.09,.167,944,502];
const lens=[-304,114,141,-.06,.077,308,251];
const scanLog=[-79,278,28,-.025,.524,198,102];
const labelPreview=[45,275,30,.035,.524,235,127];
const printerView=[279,72,68,-.72,.276,308,239];
const local=(y,z,x=0)=>new T.Vector3(x,y,z).applyAxisAngle(up,yaw).add(outlet);
const view=(p,a,b,w,h)=>[p.x,p.y,p.z,a,b,w,h];

export const formats={
  shelf:{item:1,width:2.25,height:1.25,duration:16.6,still:14.15},
  nutrition:{item:0,width:3,height:6,duration:10.4,still:8.55},
  sign:{item:2,width:3,height:2,duration:8.8,still:7.15}
};

export function createLabelScenes({world,printer,checkout,till,source,photos,labels,items,shelf,
                                   shadows,slots,positions,angles,ribbon,shadow,aim,drawScanner}){
  const native=till.material;
  const labelDisplay=native.clone();
  labelDisplay.onBeforeCompile=native.onBeforeCompile;
  const panel=document.createElement('canvas');
  panel.width=1920;panel.height=1080;
  const surface=new T.CanvasTexture(panel);
  surface.colorSpace=T.SRGBColorSpace;surface.flipY=false;
  surface.anisotropy=8;surface.minFilter=T.LinearMipmapNearestFilter;
  labelDisplay.emissiveMap=surface;
  let lastState;
  const layer=new T.Group();
  world.add(layer);
  const paper=new T.Group();
  layer.add(paper);
  const linen=new T.MeshStandardMaterial({color:0xd2b67e,roughness:.82,side:T.DoubleSide});
  const backing=ribbon(paper,60,86,120,linen);
  const stocks=new Map();
  const product=new T.Group();
  layer.add(product);
  const samples=items.map(o=>{
    const copy=o.clone(true);
    copy.position.set(0,0,0);copy.rotation.set(0,0,0);copy.visible=true;
    return copy;
  });
  product.add(...samples);
  shadow(product,94,65,0,.24,0,.5,8,107);
  shadow(product,132,109,8,0,-6,.22,27,110);
  const floatShadow=shadow(layer,78,14,0,.2,0,.22,28,118);
  const target=new T.Vector3(1350,78,-100);
  const isolated=new T.Vector3();

  // Both output and backing follow a strip parameterized by its physical length.
  function stock(kind,index,scale){
    const key=kind+index+'-'+scale;
    if(stocks.has(key))return stocks.get(key);
    const format=formats[kind];
    const width=format.width*scale,height=format.height*scale;
    const w=25.4*width,h=25.4*height;
    let ink=labels[index].clone();
    ink.color.setHex(0xe1e1df);
    if(kind!=='shelf'){
      const c=document.createElement('canvas');
      c.width=Math.round(width*203);c.height=Math.round(height*203);
      drawLabel(c.getContext('2d'),kind,products[index]);
      const map=new T.CanvasTexture(c);
      map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
      ink.map=map;
    }
    const sheet=ribbon(paper,w,h,180,ink,1.55);
    const liner=kind==='shelf'?backing:ribbon(paper,w+2.6,h+3,180,linen,.4);
    const entry={key,w,h,sheet,liner,art:ink.map.image,width,height};
    stocks.set(key,entry);
    return entry;
  }
  const prepare=(kind,index,scale)=>{
    layer.visible=true;
    checkout.visible=printer.visible=true;
    checkout.position.set(0,0,0);
    printer.position.copy(outlet);
    printer.rotation.y=yaw;
    shelf.visible=false;
    const active=stock(kind,index,scale);
    for(const pair of stocks.values())pair.sheet.visible=pair.liner.visible=false;
    active.sheet.visible=active.liner.visible=true;
    product.visible=floatShadow.visible=kind!=='shelf';
    samples.forEach((o,i)=>o.visible=i===index);
    return active;
  };
  function release(){
    layer.visible=false;
    printer.rotation.y=0;
    till.material=native;
  }
  release();

  function scanAndPlace(time,index,media){
    // Give the scan confirmation and label preview their own moment.
    const t=time-Math.min(1.4,Math.max(0,time-5.26));
    const {sheet,liner,h,art,width,height}=media;
    const state=t<4.1?'ready':t<4.9?'scanned':'printed';
    till.material=labelDisplay;
    if(lastState!==index+state){
      shelfScreen(panel.getContext('2d'),source,products[index],photos[index],state,{art,width,height});
      surface.needsUpdate=true;
      lastState=index+state;
    }
    drawScanner(ENTER+Math.max(0,t-.75),index,angles[index],1090);
    const travel=ease(9.35,12.12,t),press=ease(11.97,12.65,t);
    const free=ease(9.07,10.08,t);
    const tilt=ease(9.28,10.64,t);
    const lead=mix(-2,h+10,ease(7.19,9.25,t));
    const tip=lead+5;
    // The backing rolls down the front as the printed face lifts clear.
    paper.position.copy(outlet);
    paper.rotation.set(0,yaw,0,'YXZ');
    liner.rotation.x=.31;
    liner.bend(v=>{
      const s=mix(-9,tip,v);
      if(s<=13)return [0,s];
      const a=Math.min(2.28,(s-13)/8),end=Math.max(0,s-13-8*a);
      return [8*(Math.cos(a)-1)-Math.sin(a)*end,13+8*Math.sin(a)+Math.cos(a)*end];
    });
    const arc=Math.sin(pi*travel);
    const start=lead-h;
    const top=local(.30-Math.sin(.31)*start,Math.cos(.31)*start);
    top.y+=free*26+arc*33;
    top.z+=free*42+arc*170;
    // Land the top edge first, then roll the lower edge flat against the rail.
    top.lerp(new T.Vector3(target.x,target.y+h/2,target.z-.24),travel);
    top.z+=19*Math.sin(pi*travel);
    sheet.position.copy(isolated.copy(top).sub(outlet).applyAxisAngle(up,-yaw));
    sheet.rotation.set(.31*(1-tilt),-yaw*tilt+.29*arc,.126*arc,'YXZ');
    let y=0,z=0;
    sheet.bend(v=>{
      if(v){
        const u=v-.5/180;
        const curl=-.016*Math.max(0,lead-h+u*h-12)*(1-free);
        const wave=.42*Math.sin((u-.5)*pi)*Math.sin(tilt*pi);
        const bend=tilt*pi/2+curl+wave-.91*travel*Math.max(0,u-press);
        y-=h/180*Math.sin(bend);z+=h/180*Math.cos(bend);
      }
      return [y,Math.max(-4-start,z)];
    });
    // Enter the shelf from the open end, with the destination slot still bare.
    if(t>=8.85){
      shelf.visible=true;
      shelf.position.set(target.x-positions[index]+240*(1-travel),target.y+21.8,target.z);
      items.forEach((item,i)=>{
        item.visible=true;item.position.set(positions[i],0,-66);
        item.rotation.set(0,angles[i],0);shadows[i].material.opacity=.59;
        slots[i].visible=i!==index;
      });
    }

    let camera=blend(wide,lens,ease(.56,2.11,t));
    camera=blend(camera,scanLog,ease(2.38,4.07,t));
    camera=blend(camera,labelPreview,ease(5.13,6.49,time));
    // Ease back past the bottom right of the POS before closing in on the slot.
    const pan=ease(5.26,7.17,t),wideArc=Math.sin(pi*pan);
    camera=blend(camera,printerView,pan);
    camera[5]+=239*wideArc;camera[6]+=146*wideArc;
    const feedView=view(local(-5,22),-.53,.79,108,77);
    camera=blend(camera,feedView,ease(7.15,8.96,t));
    if(t>=9.05){
      const follow=ease(9.05,9.91,t);
      const centre=top.clone().add(new T.Vector3(0,-h*.5*tilt,15*(1-tilt)));
      const flying=view(centre,-.53+.69*tilt-.21*travel,.79-.67*tilt-.06*travel,
                        108+84*arc,77+59*arc);
      camera=blend(camera,flying,follow);
    }
    const out=ease(12.95,14.95,t);
    camera=blend(camera,view(target.clone().add(new T.Vector3(-positions[index]*.66,89,-49)),
                          -.18,.11,448,271),out);
    aim(...camera);
    return state;
  }

  function large(t,kind,index,media){
    till.material=native;
    // The register stays beside the printer. Custom lockups are concept artwork,
    // independent of the production Android size picker.
    drawScanner(ENTER+5,index,angles[index],1090);
    const {w,h,sheet,liner}=media;
    const tall=kind==='nutrition';
    const feedEnd=tall?4.45:3.24;
    const feed=ease(1.33,feedEnd,t);
    const peel=ease(feedEnd+.15,feedEnd+1.39,t);
    const lift=ease(feedEnd+.31,feedEnd+2.22,t);
    const align=ease(feedEnd+.56,feedEnd+2.58,t);
    const finish=ease(feedEnd+2.64,feedEnd+4.03,t);
    const reach=feed*(h+6);
    const angle=.25+lift*(pi/2-.25);
    const centerX=729, finalY=tall?100:85;
    const top=local(.15,0);
    top.y+=lift*(finalY+h/2-outlet.y)+15*Math.sin(pi*lift);
    top.z+=peel*76+lift*35;
    top.x=mix(top.x,centerX,align);
    paper.position.copy(top);
    paper.rotation.set(angle,mix(yaw,.04,align),-.09*Math.sin(pi*align),'YXZ');
    // Hide the unprinted part inside the slot. Texture coordinates stay fixed on
    // the moving paper, so glyphs emerge line by line without scaling.
    const curve=(v,back)=>{
      const s=Math.max(-5,reach-h+h*v+(back?(v-.5)*2.8:0));
      const length=Math.max(0,s);
      const k=(.29*(1-lift)+.035*lift)/h;
      const y=(Math.cos(k*length)-1)/k;
      const z=Math.min(s,0)+Math.sin(k*length)/k;
      return [y+(back?-.46:0),z];
    };
    sheet.position.set(0,0,0);sheet.rotation.set(0,0,0);
    sheet.bend(v=>curve(v,false));
    liner.rotation.set(0,0,0);liner.bend(v=>curve(v,true));
    product.position.set(centerX-125,0,126);
    product.rotation.y=.23;
    floatShadow.position.set(top.x,.3,top.z+4);
    floatShadow.material.opacity=.26*align;
    floatShadow.scale.x=w/78;
    const start=[182,144,96,-.17,.215,861,463];
    let camera=blend(start,printerView,ease(.04,1.65,t));
    const seen=local(-reach*.18,reach*.5);
    camera=blend(camera,view(seen,-.51,.74,164,tall?135+77*feed:126),ease(1.41,feedEnd-.3,t));
    const centre=new T.Vector3(top.x,top.y-.5*h*Math.sin(angle),top.z+.5*h*Math.cos(angle));
    const macro=view(centre,-.51+.55*lift,.74-.68*lift,133,tall?h+26:94);
    camera=blend(camera,macro,ease(feedEnd,feedEnd+1.35,t));
    const end=view(new T.Vector3(centerX-67,tall?95:82,184),.035,.102,280,tall?222:199);
    camera=blend(camera,end,finish);
    aim(...camera);
  }
  return {
    release,
    draw(t,kind,index,scale){
      const media=prepare(kind,index,scale);
      if(kind==='shelf')return scanAndPlace(t,index,media);
      large(t,kind,index,media);
    }
  };
}
