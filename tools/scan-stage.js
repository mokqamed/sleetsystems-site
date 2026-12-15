// Times on the full story timeline (seconds).
export const PRINT=4.15, LEAVE_SHELF=12.15, ENTER=14.15;
export const READ=17.56, FRONT=19.55, TURN=20.95, REAR=25.8;
export const MID_TURN=TURN+1.715;
const counter=[-107,156,102,-.04,.162,710,466];
const reader=[-304,116,141,-.06,.077,308,269];
const sale=[91,277,26,-.08,.524,157,84];
const cashier=[0,235,53,0,.524,381,232];
function ease(a,b,t){
  const u=Math.max(0,Math.min(1,(t-a)/(b-a)));
  return u*u*(3-2*u);
}
const mix=(a,b,t)=>(1-t)*a+t*b;

export function blend(a,b,t){
  return a.map((v,i)=>mix(v,b[i],t));
}

// A continuous move in 3D. Lead with the pan, then tighten the framing as
// the sale panel comes into view. The same poses run in reverse on scrub.
export function checkoutPose(time){
  const t=time-ENTER;
  const approach=ease(.16,1.33,t);
  const pan=ease(1.64,3.58,t);
  const push=ease(2.11,3.65,t);
  const pull=ease(4.30,FRONT-ENTER,t);
  const from=blend(counter,reader,approach);
  const track=blend(from,sale,pan);
  for(const axis of [2,5,6])track[axis]=mix(from[axis],sale[axis],push);
  const pose=blend(track,cashier,pull);
  const side=ease(TURN,TURN+3.43,time);
  const arc=Math.sin(Math.PI*side);
  pose[1]+=11*side-63*arc;
  pose[2]-=112*side;
  pose[3]+=Math.PI*side;
  pose[4]-=.175*side+.24*arc;
  pose[5]+=265*arc;
  pose[6]+=237*arc;
  return pose;
}

export function scanStage(parent, scanner, items, shadow) {
  scanner.scale.multiplyScalar(1000);
  scanner.rotation.y=.91;
  const sx=-382, sz=134;
  scanner.position.set(sx,0,sz);
  parent.add(scanner);
  shadow(parent,88,88,sx,.3,sz,.7,6,118);
  shadow(parent,125,116,sx+5,0,sz-9,.28,27,118);
  let leds;
  scanner.traverse(o=>{
    if(o.material?.name==='Scan LEDs')leds=o.material;
  });

  // The stripe is on the actual packaging, following its curvature and folds.
  // Model units are mm, world coordinates in the shader are metres.
  const light={value:0};
  const packs=items.map((item,i)=>{
    const pack=item.clone(true);
    parent.add(pack);
    pack.traverse(mesh=>{
      if(!mesh.isMesh||!mesh.material.map)return;
      mesh.material=mesh.material.clone();
      mesh.material.onBeforeCompile=shader=>{
        shader.uniforms.scanPulse=light;
        shader.vertexShader='varying vec3 locationMM;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nlocationMM=(modelMatrix*vec4(transformed,1.)).xyz*1000.;');
        shader.fragmentShader='varying vec3 locationMM;uniform float scanPulse;\n'+shader.fragmentShader.replace('#include <opaque_fragment>', `
          float d=abs(locationMM.y-100.);
          float reach=1.-smoothstep(19.,37.,abs(locationMM.z-152.));
          float strength=reach*scanPulse;
          outgoingLight=mix(outgoingLight,vec3(1.,.016,.005),strength*.75*exp(-d*.26));
          outgoingLight+=strength*vec3(1.,.026,.008)*(.29*exp(-d*.09)+2.*(1.-smoothstep(.3,1.,d)));
          #include <opaque_fragment>`);
      };
    });
    const size=[98,60,92][i];
    const contact=shadow(parent,size,i===2?90:59,0,.28,0,.5,8,111);
    const soft=shadow(parent,size*1.4,105,0,0,0,.2,26,112);
    return {pack,contact,soft};
  });

  // Keep the item in the scene as the camera leaves it. During the
  // handoff from the shelf its clone starts at the exact shelf transform.
  return (time,index,sourceAngle,travel)=>{
    const t=time-ENTER;
    const lift=ease(.21,1.41,t)-ease(1.8,2.82,t);
    const approach=ease(.16,1.33,t);
    const flash=ease(1.29,1.50,t)-ease(1.66,1.90,t);
    light.value=flash;
    if(leds)leds.emissiveIntensity=.24+flash*6;
    packs.forEach(({pack,contact,soft},i)=>{
      pack.visible=contact.visible=soft.visible=i===index;
    });
    const {pack,contact,soft}=packs[index];
    const carry=ease(LEAVE_SHELF,ENTER,time);
    const rise=ease(LEAVE_SHELF,LEAVE_SHELF+.82,time);
    const land=ease(ENTER-.64,ENTER,time);
    const offset=ease(.24,2.90,t);
    // The item passes in front of the window, clears it, then continues
    // beyond the left of the counter while the camera follows the sale.
    const y=21.8*(1-land)+49*(rise-land)+lift*(100-[46,59.5,33][index]);
    const x=mix(-travel,sx+138,carry)+30*offset-630*ease(2.72,4.4,t);
    const z=mix(-106,274,rise)-138*approach-199*ease(1.78,2.92,t);
    pack.position.set(x,y,z);
    const wrap=[0,.966,.972][index];
    pack.rotation.y=mix(sourceAngle,.12,carry)+(2.34-wrap)*approach+(.91+wrap)*ease(1.78,2.93,t);
    contact.position.set(x,.28,z);
    contact.rotation.y=pack.rotation.y;
    contact.material.opacity=.52*(1-lift)*land;
    soft.position.set(x+6,0,z-8);
    soft.material.opacity=(.25-.16*lift)*carry;
  };
}
