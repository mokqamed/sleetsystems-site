import * as T from 'three';
import {money, totals} from './checkout.js';

const ink = '#0c2c40', label = '#37474f', blue = '#0077b5';
function text(g, str, x, y, size, color=label, align='left', bold=false) {
  g.font = (bold ? '700 ' : '400 ') + size + 'px TestStore, sans-serif';
  g.fillStyle = color;
  g.textAlign = align;
  g.fillText(str, x, y);
}
function rect(g, color, x, y, w, h) {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
}
function tile(g, img, x, y, size, item) {
  g.save();
  g.translate(x, y);
  g.beginPath();
  g.roundRect(0, 0, size, size, item ? 14 : 10);
  g.clip();
  const bg = g.createLinearGradient(0,0,size,size);
  bg.addColorStop(0,'#fff8ed');
  bg.addColorStop(1,'#dacfbf');
  rect(g, bg, 0, 0, size, size);
  g.shadowColor='#48382855';
  g.shadowOffsetY=size*.045;
  g.shadowBlur=size*.065;
  if(img){
    if(img.width===img.height)g.drawImage(img,0,0,size,size);
    else g.drawImage(img, size*.03, 0, size*.94, size);
  }
  if (item) {
    g.shadowOffsetY = 1;
    g.shadowBlur = 4;
    g.shadowColor = '#000b';
    const shade = g.createLinearGradient(0, 0, 0, size);
    shade.addColorStop(0, '#30271c18');
    shade.addColorStop(.45, '#30271c00');
    shade.addColorStop(1, '#211c19c0');
    rect(g, shade, 0, 0, size, size);
    text(g, money(item.cash), size-9, 29, 18, 'white', 'right', true);
    text(g, item.name, 14, size-19, 18, 'white', 'left', true);
  }
  g.restore();
}

// Retain TestStore's toolbar, department keys, keypad and sale header.
// The controls must reflect the item in this sale, independently of the source image.
export function cashier(g, source, photos, cart, sum, layout) {
  g.drawImage(source,0,0,1920,1080);
  const sky = '#f0faff';
  rect(g,sky,0,0,385,42);
  rect(g,sky,1495,0,425,42);
  g.drawImage(source,1505,2,115,32,1585,2,115,32);
  text(g,'Label printer',1702,23,16,ink);
  g.drawImage(source,1708,2,23,32,1814,2,23,32);
  text(g,'Your Store · TestStore',28,23,16,ink);
  text(g,'Cashier',1840,23,16,ink);
  rect(g,blue,453,139,86,41);
  text(g,layout.department||'Grocery',496,167,18,'white','center');
  if(layout.groups){
    rect(g,sky,550,132,151,60);
    rect(g,sky,0,203,703,221);
    layout.groups.forEach((name,i)=>{
      const x=39+i%4*165,y=216+Math.floor(i/4)*104;
      g.beginPath();g.roundRect(x,y,151,91,8);g.fillStyle='#d6ecf8';g.fill();
      text(g,name,x+75,y+53,18,ink,'center');
    });
  }
  rect(g,sky,0,427,703,653);
  Array.from(photos).forEach(([item,img],i)=>tile(g,img,39+220*(i%3),435+220*Math.floor(i/3),206,item));

  rect(g,'white',1145,138,746,710);
  cart.forEach(({item,qty},i)=>{
    const y = i*109;
    g.drawImage(source,1163,159,43,88,1163,159+y,43,88);
    const tagged=item.ebtEligible===false;
    const mid=y+(tagged?192:203);
    for(const [x,color,plus] of [[1745,'#e53935',false],[1851,'#43a047',true]]){
      g.fillStyle='#e9edf0';g.beginPath();g.roundRect(x-26,mid-26,52,52,6);g.fill();
      g.strokeStyle=color;g.lineWidth=1.7;g.beginPath();
      if(plus){g.arc(x,mid,7.2,0,2*Math.PI);g.moveTo(x,mid-4.5);g.lineTo(x,mid+4.5)}
      g.moveTo(x-5,mid);g.lineTo(x+5,mid);g.stroke();
    }
    text(g,String(qty),1798,mid+7,20,label,'center');
    if(tagged)text(g,'No EBT',1798,y+238,16,'#536878','center');
    tile(g,photos.get(item.original||item),1213,172+y,63);
    text(g,item.options?item.name+' ('+item.options+')':item.name,1288,178+y,18);
    text(g,money(item.cash*qty),1288,206+y,18,'#111');
    rect(g,'#e0e0e0',1162,257+y,712,1);
  });
  rect(g,'#eee',1145,841,746,1);
  rect(g,'white',1630,847,257,112);
  text(g,'Sub: '+money(sum.cash),1878,869,18,label,'right');
  text(g,'Tax: $0.00',1878,899,18,label,'right');
  text(g,money(sum.cash),1878,946,28,ink,'right',true);
  rect(g,'white',1145,962,746,103);
  const tender=layout.ebt===false?[
    [1158,265,'Cash '+money(sum.cash),'#43a047'],
    [1430,265,'Card '+money(sum.card),'#0077b6'],
    [1702,176,'Split','#e9edf0',ink]
  ]:[
    [1158,190,'Cash '+money(sum.cash),'#43a047'],
    [1355,190,'Card '+money(sum.card),'#0077b6'],
    [1552,190,'EBT','#6d28d9'],[1749,129,'Split','#e9edf0',ink]
  ];
  for (const [x,w,caption,bg,fg='white'] of tender) {
    g.beginPath();g.roundRect(x,966,w,93,7);g.fillStyle=bg;g.fill();
    text(g,caption,x+w/2,1020,18,fg,'center');
  }
}

function logo(g, x, y, w, h) {
  const paper=g.createLinearGradient(x,y,x+w,y+h);
  paper.addColorStop(0,'#ecf6fd');
  paper.addColorStop(1,'#c8e5f7');
  rect(g,paper,x,y,w,h);
  g.save();
  g.translate(x+w/2,y+h/2);
  g.lineCap='round';
  g.lineJoin='round';
  g.lineWidth=10;
  g.strokeStyle='#123859';
  g.stroke(new Path2D('M-65 -62V-9H65V-62 M-81 -84L-64 -124H64L81 -84 M-81 -84a20.25 20.25 0 0 0 40.5 0a20.25 20.25 0 0 0 40.5 0a20.25 20.25 0 0 0 40.5 0a20.25 20.25 0 0 0 40.5 0 M-18 -9V-42H18V-9 M-40.5 -84L-33 -124 M0 -84V-124 M40.5 -84L33 -124'));
  text(g,'Your Logo Here',0,103,78,'#123859','center',true);
  g.restore();
}
function customer(g, source, cart, sum) {
  // As in the GLB, only the first 736 rows of this Android display are visible.
  rect(g,'white',0,0,1366,768);
  if (!cart.length) {
    logo(g,0,0,1366,736);
    text(g,'Welcome to Your Store',683,555,34,'#375b75','center');
    return;
  }
  logo(g,560,0,806,736);
  rect(g,'#e2e6e9',559,0,1,736);
  // TestStore's customer_display_both_prices_header and item_customer_display_line
  // share 92dp columns with a 12dp gap. The capture uses 4/3 pixels per dp.
  const column=92*4/3, gap=16, cardX=532-column/2, cashX=cardX-column-gap;
  const muted='#6b7280', dark='#0e0f12';
  text(g,'Cash',cashX,47,20,muted,'center',true);
  text(g,'Card',cardX,47,20,muted,'center',true);
  function pricePair(cash,card,x1,x2,y,size,width) {
    const left=money(cash), right=money(card);
    g.font='700 '+size+'px TestStore, sans-serif';
    const widest=Math.max(g.measureText(left).width,g.measureText(right).width);
    const fit=Math.min(size,Math.floor(size*width/widest));
    text(g,left,x1,y,fit,dark,'center',true);
    text(g,right,x2,y,fit,dark,'center',true);
  }
  cart.forEach(({item,qty},i)=>{
    const y=90+i*(cart.length>5?73:79);
    text(g,item.shortName||item.name,32,y,23,dark);
    text(g,qty+' × '+money(item.cash),32,y+32,20,muted);
    pricePair(item.cash*qty,item.card*qty,cashX,cardX,y+16,25,column);
  });
  g.drawImage(source,0,513,559,137,0,513,559,137);
  rect(g,'white',300,513,248,76);
  text(g,money(sum.cash),532,538,22,'#526675','right');
  text(g,'$0.00',532,572,22,'#526675','right');
  pricePair(sum.cash,sum.card,150,414,694,50,236);
}

export function createScreens(register, catalog, images, refresh) {
  let photos = new Map(catalog.map((item,i)=>[item,images[i]]));
  let layout={};
  const displays=[];
  register.traverse(part=>{
    if (!part.material?.emissiveMap) return;
    const m=part.material;
    const source=m.emissiveMap.image;
    const rear=m.name==='Customer display';
    const canvas=document.createElement('canvas');
    canvas.width=rear?1366:1920;
    canvas.height=rear?768:1080;
    const texture=new T.CanvasTexture(canvas);
    texture.flipY=false;
    texture.colorSpace=T.SRGBColorSpace;
    texture.anisotropy=m.emissiveMap.anisotropy;
    texture.minFilter=T.LinearMipmapNearestFilter;
    m.emissiveMap=texture;
    m.roughness=.65;
    m.envMapIntensity=.012;
    displays.push({source,rear,texture,g:canvas.getContext('2d',{alpha:false})});
  });
  let last;
  return (cart,department)=>{
    if(department){
      layout=department;
      photos=department.photos;
    }else if(last===cart)return;
    last=cart;
    const sum=totals(cart);
    for (const {source,rear,g,texture} of displays) {
      if(rear) customer(g,source,cart,sum);
      else cashier(g,source,photos,cart,sum,layout);
      texture.needsUpdate=true;
    }
    refresh();
  };
}
