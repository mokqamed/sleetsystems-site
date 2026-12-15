import * as THREE from 'three';

import {products} from './checkout.js';

const tau = 2 * Math.PI;
const ivory = '#fff3d5';

function artwork(index, back = false) {
  // Label layout units correspond to the printed wrap, not the projected cylinder.
  const w = [640, 1340, 1880][index];
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * 1.15);
  canvas.height = 1150;
  const g = canvas.getContext('2d');
  g.scale(canvas.width / w, 1.15);
  g.translate(w / 2, 0);
  g.lineCap='round';
  function fill(cl,x,y,width,height) {
    g.fillStyle=cl;g.fillRect(x,y,width,height);
  }
  function oval(cl,x,y,rx,ry,theta=0) {
    g.beginPath();g.ellipse(x,y,rx,ry,theta,0,tau);g.fillStyle=cl;g.fill();
  }
  function line(cl,width,points) {
    g.strokeStyle=cl;g.lineWidth=width;g.beginPath();
    points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke();
  }
  function path(cl,d) { g.fillStyle=cl;g.fill(new Path2D(d)); }
  function type(label,y,size,cl,width,font='bold',face='Arial, sans-serif',spacing=0) {
    g.save();g.font=font+' '+size+'px '+face;
    g.textAlign='center';g.fillStyle=cl;
    if ('letterSpacing' in g)g.letterSpacing=spacing+'px';
    const scale=Math.min(width/g.measureText(label).width,1.15);
    g.scale(scale,1);g.fillText(label,0,y);g.restore();
  }
  function star(x,y,r,cl) {
    g.save();g.translate(x,y);g.scale(r,r);
    path(cl,'M 0 -1 Q .09 -.12 .85 0 Q .09 .12 0 1 Q -.09 .12 -.85 0 Q -.09 -.12 0 -1');g.restore();
  }
  // UPC-A, rendered from the sample item's digits. Stored at the back of each pack.
  function barcode(x,y,s) {
    const codes=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
    const digits=products[index].code;
    let bars='101';
    for(let i=0;i<12;i++){
      if(i===6)bars+='01010';
      const bits=codes[digits[i]];
      bars+=i<6?bits:bits.replace(/[01]/g,n=>n==='0'?'1':'0');
    }
    g.save();g.translate(x,y);g.scale(s,s);fill('#fffdf3',-115,0,230,121);
    for(let i=0;i<95;i++)if(bars[i]==='1')fill('#142326',i*2-95,10,2,76);
    type(digits,109,18,'#111',200,'normal','monospace',3);g.restore();
  }
  if(index===0){
    const glaze=g.createLinearGradient(0,100,0,950);
    glaze.addColorStop(0,'#ffb22a');glaze.addColorStop(.53,'#ffd76d');glaze.addColorStop(1,'#ef8b2a');
    fill(glaze,-320,0,640,1000);
    fill('#dc7526',-320,0,640,21);
    const ink='#652913';
    if(!back){
      oval('#d74519',0,195,48,48);
      for(let i=0;i<6;i++)oval(ivory,Math.sin(i*tau/6)*18,195+Math.cos(i*tau/6)*18,6,12,-i*tau/6);
      oval(ivory,0,195,6,6);
      type('GOLDEN OAT',299,28,ink,430,'bold','Arial',6);
      type('Granola',449,167,ink,552,'bold','Georgia, serif',-9);
      type('HONEY   &   ALMOND',511,24,ink,445,'bold','Arial',3.5);
      oval('#fff2c4',55,752,172,172);
      path('#ff9e29','M-320 646 Q-95 671 204 875 L320 920 V1000 H-320Z');
      path('#df5421','M320 637 Q80 710 -162 817 L-320 883 V1000 H320Z');
      path('#a5351e','M-320 752 Q-175 726 320 899 V1000 H-320Z');
      path('#692714','M-320 913 Q-61 832 320 850 V1000 H-320Z');
      for(const [x,y,a] of [[-304,923,.31],[-236,913,.59],[300,933,-.57],[329,923,-.34]]){
        g.save();g.translate(x,y);g.rotate(a);
        line('#ffecb3',6,[[0,0],[0,-290]]);
        for(let j=0;j<5;j++)for(let k of [-1,1])oval('#ffecb3',k*18,-166-j*29,10,27,-k*.75);
        oval('#ffecb3',0,-311,10,25);g.restore();
      }
      type('NET WT 12 OZ   •   340 g',941,20,ivory,350,'bold','Arial',2);
    } else {
      type('Golden oats',351,68,ink,500,'bold','Georgia, serif');
      type('ALMOND   /   HONEY',411,26,ink,424,'bold','Arial',4);
      line(ink,2,[[-220,465],[220,465]]);
      type('Baked in small batches',535,32,ink,450,'italic','Georgia, serif');
      barcode(0,678,1.25);
    }
  }
  if(index===1){
    const sea=g.createLinearGradient(0,0,0,980);
    sea.addColorStop(0,'#7ccaf4');sea.addColorStop(.5,'#b9e7f9');sea.addColorStop(.99,'#70cdec');
    fill(sea,-w/2,0,w,1000);
    const ink='#063780';
    for(const [x,y,r] of [[-193,190,18],[118,179,14],[174,207,23],[-134,535,16],[154,489,10],[0,140,28]]){
      star(x,y,r,ivory);
    }
    type('SPARKLING',288,43,ink,417,'bold','Arial',4);
    type('Water',444,177,ink,436,'bold italic','Georgia, serif',-7);
    type('SICILIAN LEMON',506,24,ink,364,'bold','Arial',3);
    for(let v=0;v<6;v++){
      const y=706+37*v;
      const colors=['#50bad7','#1aa1d7','#057ec3','#0859ae','#164796','#0a3886'];
      g.beginPath();g.moveTo(-w/2,1000);
      for(let x=-w/2;x<=w/2;x+=2)g.lineTo(x,y+25*Math.sin(x*tau*4/w+v*.6));
      g.lineTo(w/2,1000);g.closePath();g.fillStyle=colors[v];g.fill();
    }
    g.save();g.translate(1,698);g.rotate(-.41);
    oval('#e5a000',0,5,112,82);oval('#ffd529',-3,-5,112,82);
    oval('#ffda33',105,0,18,13);oval('#fff28a',-34,-55,29,7,-.2);
    path('#19724f','M67 -54 Q77 -156 206 -119 Q130 -32 67 -54');
    line('#99c478',2,[[68,-54],[170,-110]]);g.restore();
    type('12 FL OZ   /   355 mL',942,18,ivory,308,'bold','Arial',1.8);
    barcode(-464,578,.95);
  }
  if(index===2){
    const foil='#d9ac61', base='#073d36';
    fill(base,-w/2,0,w,1000);
    for(let y of [53,67,933,947])fill(foil,-w/2,y,w,3);
    for(let k of [-1,1]){
      g.save();g.scale(k,1);
      for(let i=0;i<4;i++){
        g.save();g.translate(362+i*85,880-i*209);g.rotate(-1.8+i*.28);
        line('#cfb682',3,[[0,0],[3,-273]]);
        for(let j=0;j<5;j++){
          for(let d of [-1,1]){
            const x=41*d,y=-33-j*40;
            oval(j%2?'#41805f':'#36674c',x,y,58,17,.57*d);
            line('#a6ab70',1.5,[[0,y-24],[x*2.1,y+4]]);
          }
        }g.restore();
      }
      g.restore();
    }
    type('SINGLE ORIGIN',193,24,foil,400,'bold','Arial',5);
    oval(foil,0,302,68,68);
    path(base,'M-90 335 L-14 256 L26 292 L48 268 L90 340 V380 H-90 Z');
    line(foil,3,[[-164,345],[164,345]]);
    type('Coffee',557,207,ivory,580,'bold','Georgia, serif',-10);
    type('GROUND   /   MEDIUM ROAST',633,24,foil,502,'bold','Arial',2.5);
    for(let x of [-35,35]){
      oval('#d45838',x,761,29,34,x/113);
      oval('#fc9867',x-6,748,5,10,x/113);
      oval('#8dba7d',x*1.65,715,46,14,-x*.008);
    }
    type('NET WT 10 OZ   •   283 g',863,21,ivory,410,'bold','Arial',2);
    barcode(-649,711,1.04);
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
  return texture;
}

function surface(color,metalness=.1,roughness=.47,map=null) {
  return new THREE.MeshStandardMaterial({color,metalness,roughness,map});
}
function add(group, geo, material, name) {
  const obj=new THREE.Mesh(geo,material);obj.name=name;group.add(obj);return obj;
}
function turn(group, coords, material, name, wrap) {
  // Start the seam on the back so that the wrap's centre points at the visitor.
  const geo=new THREE.LatheGeometry(coords.map(([r,y])=>new THREE.Vector2(r,y)),88,-Math.PI);
  if(wrap){
    const [base,height]=wrap;
    const {position,uv}=geo.attributes;
    for(let i=0;i<position.count;i++)uv.setY(i,(position.getY(i)-base)/height);
  }
  return add(group,geo,material,name);
}
function ring(group,r,y,t,mat,name) {
  const obj=add(group,new THREE.TorusGeometry(r,t,12,84),mat,name);
  obj.rotation.x=-Math.PI/2;obj.position.y=y;return obj;
}

function can(group) {
  const print=surface(0xffffff,.26,.31,artwork(1));
  const aluminium=surface('#dedfe0',.84,.25);
  const contrast=surface('#7c8087',.68,.39);
  turn(group,[[23.6,3],[24.5,4.4],[27.8,6.75],[29,8.4],[29.8,10.2],[30,12.2],[30,136.8],[29.8,139.6],[29.3,141.5],[26.6,147],[26.1,149],[26,152.3]],print,'Citrus print',[3,149.3]);
  turn(group,[[0,4.2],[18,2.8],[22.2,.4],[22.8,0],[23.8,0],[24.45,.64],[24.55,1.55],[24.25,3],[24.6,4.5]],aluminium,'Foot');
  ring(group,24,1.2,.74,aluminium,'Foot hem');
  turn(group,[[25.8,151],[26.4,151.75],[26.9,152.9],[26.9,154],[26.45,154.65],[25.85,155],[24.9,155],[24.15,154.2],[23.95,151.2],[23,150.8],[21.6,150.8],[20.95,151.6],[20.45,152.2],[0,152.2]],aluminium,'Rolled lip');
  ring(group,25.25,154.8,.32,aluminium,'Lip highlight');
  ring(group,22.15,150.92,.35,contrast,'Lid channel');
  const score=ring(group,9.2,152.16,.21,contrast,'Scored panel');score.scale.x=1.31;score.scale.y=.93;score.position.z=9.6;
  const tabMat=surface('#eeeef0',.74,.34);
  const tab=ring(group,5.6,153.04,1.5,tabMat,'Ring pull');
  tab.scale.set(1.05,1.45,.45);tab.position.z=-6.62;
  const end=add(group,new THREE.CylinderGeometry(5.55,5.7,.94,40),tabMat,'Ring pull end');
  end.position.set(0,153.1,3.6);end.scale.z=.78;
  const rivet=add(group,new THREE.CylinderGeometry(1.83,2,.47,24),aluminium,'Rivet');
  rivet.position.set(0,153.8,0);
}

function coffee(group) {
  const gold=surface('#dfbd79',.73,.32);
  const label=surface(0xffffff,.09,.49,artwork(2));
  const cap=surface('#153c36',.36,.38);
  const shade=surface('#14241d',.19,.48);
  turn(group,[[0,.66],[43.5,.66],[44.5,1.9],[44.55,2.6],[44.55,136],[44.1,139],[0,140]],label,'Coffee wrap',[0,138]);
  ring(group,44.7,1.34,1.34,gold,'Rolled base');
  ring(group,44.6,3.34,.23,gold,'Base trim');
  ring(group,44.5,134.5,.68,shade,'Cap shadow');
  turn(group,[[44,135.4],[45.1,135.4],[45.8,136.1],[45.94,136.7],[45.94,145.85],[45.74,146.8],[45.23,147.52],[44.2,148],[41.2,148],[40.6,147.55],[40,147],[0,147]],cap,'Lacquered lid');
  ring(group,45.7,136.55,.55,gold,'Lower trim');
  ring(group,45.78,145.8,.38,gold,'Upper trim');
  ring(group,38,147,.33,gold,'Cap border');
  ring(group,36.6,147,.15,gold,'Stamped border');
  for(let i=0;i<4;i++)ring(group,45.86,139+i*1.68,.118,cap,'Lid ridges');
}

function pouch(group) {
  // A sealed laminate, bulging at the shoulder and pinched against the zipper.
  // Side creases get stronger towards the gusset and the upper seal.
  const nx=52,ny=108;
  const elevations=[0,.7,2,4,6,8,11,14];
  for(let i=0;i<ny-34;i++)elevations.push(17+i*124/(ny-35));
  elevations.push(143,145,147,149,150.2,151,151.6,152.1,153,154,154.7,155.3,156,157,158,159,160,161,162,164,167,170,172,173.5,174.5,175.5,176);
  const envelope=[[0,19],[.7,21],[4,24],[11,27],[34,29.6],[83,29],[110,26.1],[127,22.1],[141,13.2],[145,9.45],[149,3.54],[151,1.2],[152.1,1.6],[153,.91],[154.7,1.7],[156,.57],[160,.35],[176,.23]];
  function depth(y) {
    const k=Math.max(1,envelope.findIndex(([h])=>h>=y));
    const [a,v]=envelope[k-1],[b,w]=envelope[k];
    return THREE.MathUtils.lerp(v,w,(y-a)/(b-a));
  }
  const seal=[];
  for(const side of [1,-1]){
    const pos=[],uv=[],faces=[],edge=[];
    for(let j=0;j<elevations.length;j++){
      const y=elevations[j],volume=depth(y);
      const width=52-3.6*Math.sin(y/176*Math.PI)-2.9*Math.max(0,1-Math.abs(y-160)/2)-2.4*Math.pow(Math.max(0,1-y/5),2)-2.3*Math.pow(Math.max(0,(y-172)/4),2);
      for(let i=0;i<=nx;i++){
        const u=i/nx,s=u*2-1,a=Math.abs(s),x=s*width;
        const lip=.37*Math.sin(x*.18)+.14*Math.sin(x*.48);
        const k=Math.sqrt(Math.max(0,1-Math.pow(a,2.65)));
        const crimp=y>160?.055*Math.sin(x*2.33):0;
        const fold=(Math.sin(x*.45+y*.24)+.63*Math.cos(y*.47-x*.25)+Math.sin(x*1.14+y*.035))*(.22+.72*a*a)*(1.2-.86*Math.sin(Math.PI*y/176));
        const wrinkle=(Math.pow(a,3)*Math.sin(y*.29+side*1.2+x*.42)+fold)*Math.min(1,volume/3);
        const z=lip+side*(.24+crimp+(volume+wrinkle)*k);
        const h=y+Math.pow(a,4)*1.28*Math.exp(-y/4)+.13*Math.sin(s*9)*Math.pow(y/176,8);
        pos.push(x,h,z);
        uv.push(side===1?u:1-u,y/176);
        if(!j||!i||j===elevations.length-1||i===nx)edge.push([i,j,x,h,z]);
        if(i&&j){
          const d=j*(nx+1)+i,c=d-1,b=d-(nx+1),a=b-1;
          if(side>0)faces.push(a,b,c,b,d,c);else faces.push(a,c,b,b,c,d);
        }
      }
    }
    seal.push(edge);
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(faces);geo.computeVertexNormals();
    add(group,geo,surface(0xffffff,.045,.4,artwork(0,side===-1)),side===1?'Granola front':'Ingredient panel');
  }
  const seam=[],triangles=[],indexFor=new Map();
  for(let i=0;i<seal[0].length;i++){
    const [x,y]=seal[0][i];
    indexFor.set(y*(nx+1)+x,i);
    for(const group of seal)seam.push(...group[i].slice(2));
  }
  for(const [idx,val] of indexFor){
    const x=idx%(nx+1),y=Math.floor(idx/(nx+1));
    for(const j of [x<nx?idx+1:-1,y<elevations.length-1?idx+nx+1:-1]){
      if(!indexFor.has(j))continue;
      const a=2*val,b=2*indexFor.get(j);
      triangles.push(a,b,b+1,a,b+1,a+1);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(seam,3));geo.setIndex(triangles);geo.computeVertexNormals();
  const mat=surface('#dda331',.08,.44);mat.side=THREE.DoubleSide;
  add(group,geo,mat,'Gusset and seal');
}

export function createProduct(index) {
  if(!Number.isInteger(index)||index<0||index>2)throw new RangeError('Unknown product');
  const group=new THREE.Group();
  group.name=products[index].name;
  [pouch,can,coffee][index](group);
  return group;
}

