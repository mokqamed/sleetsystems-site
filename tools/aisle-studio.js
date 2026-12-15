import * as T from 'three';

// The backdrop is rendered in the same WebGL pass as the products. Parallax
// and the soft transition onto the floor follow the lens, never a wall clock.
function cyclorama(scene){
  const motion=new T.Vector4();
  const mat=new T.ShaderMaterial({
    depthWrite:false,depthTest:false,toneMapped:false,
    uniforms:{motion:{value:motion}},
    vertexShader:`
      varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,1.,1.);}
    `,
    fragmentShader:`
      varying vec2 st;
      uniform vec4 motion;
      float bell(float x){return exp(-x*x);}
      float windowLight(float x, float width, float blur){
        return 1.-smoothstep(width-blur, width+blur,abs(x));
      }
      void main(){
        float yaw=motion.x, pitch=motion.y;
        float eye=motion.z,aspect=motion.w;
        vec2 p=vec2((st.x-.5)*clamp(aspect,.86,2.12),st.y);
        float slide=.21*sin(yaw)+.095*eye;
        float x=p.x+slide;
        float y=p.y-.54;
        float horizon=.43+1.35*(pitch-.15);
        float floorBlend=1.-smoothstep(horizon-.19,horizon+.15,st.y);
        // Broad frosted panels, a cool fill and a warmer patch of daylight.
        float stripe=x-.51*y;
        vec3 air=mix(vec3(.245,.355,.47),vec3(.56,.68,.776),.63-.57*st.y);
        air+=vec3(.29,.253,.206)*bell((x+.29)/.66)*bell((y-.03)/.81);
        air-=vec3(.182,.155,.115)*smoothstep(.02,.94,stripe);
        air+=vec3(.126,.107,.092)*windowLight(stripe+.39,.204,.115);
        air+=vec3(.051,.046,.034)*windowLight(stripe+.77,.073,.047);
        air+=vec3(.062,.067,.082)*windowLight(stripe-.625,.055,.13);
        air+=vec3(.124,.139,.162)*bell((st.y-horizon)/.24);
        float shaft=x+.67*(st.y-horizon);
        vec3 floorColor=mix(vec3(.424,.534,.636),vec3(.743,.807,.851),
          .43+.56*bell((st.y-.26)/.25));
        floorColor+=vec3(.132,.10,.072)*bell((shaft+.06)/.51);
        floorColor-=vec3(.086,.067,.046)*windowLight(shaft-.54,.13,.11);
        floorColor+=vec3(.047,.044,.032)*windowLight(shaft+.21,.245,.095);
        vec3 rgb=mix(air,floorColor,floorBlend);
        rgb-=vec3(.128,.089,.06)*smoothstep(.45,1.24,length(vec2(p.x,y*1.32)));
        float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
        gl_FragColor=vec4(rgb+grain*.009,1.);
      }`
  });
  const sweep=new T.Mesh(new T.PlaneGeometry(2,2),mat);
  sweep.frustumCulled=false;
  sweep.renderOrder=-1000;
  scene.add(sweep);
  return motion;
}

export function lightStage(scene,camera,renderer,world,shelf,printer,checkout){
  const motion=cyclorama(scene);
  // Leave the original item thumbnails and register turntable untouched.
  scene.environmentIntensity=.325;
  const lights=scene.children.filter(o=>o.isDirectionalLight);
  const setup=[
    [0xfff6ea,2.12,-4.8,5.2,3.55], // soft key
    [0xcfe6ff,.575,4,.9,3.5],     // bounce
    [0xb4ddff,2.51,2.75,2.4,-4.5], // cool edge
    [0xf1f7ff,.26,0,-.2,4]
  ];
  lights.forEach((lamp,i)=>{
    const [tint,power,x,y,z]=setup[i];
    lamp.color.setHex(tint);
    lamp.intensity=power;
    lamp.position.set(x,y,z);
  });
  const edge=new T.DirectionalLight(0x93d9ff,.86);
  scene.add(edge);
  // A shadow-only receiving surface lets the camera move under the floating
  // shelf without an opaque floor intersecting the moving parts.
  const key=lights[0];
  const receiver=new T.Mesh(new T.PlaneGeometry(8,8),
    new T.ShadowMaterial({color:0x14283b,opacity:.30,depthWrite:false}));
  if(renderer.extensions.has('EXT_color_buffer_float')){
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.VSMShadowMap;
    key.castShadow=true;
    key.shadow.mapSize.set(768,768);
    Object.assign(key.shadow.camera,{left:-1,right:1,bottom:-.68,top:.68,near:6.45,far:9.5});
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.radius=13;key.shadow.blurSamples=12;key.shadow.bias=-.001;
    world.traverse(o=>{
      if(o.isMesh&&!o.material.transparent)o.castShadow=true;
    });
    shelf.traverse(o=>o.castShadow=false);
    receiver.rotation.x=-Math.PI/2;
    receiver.receiveShadow=true;
    scene.add(receiver);
  }
  return ([x,,z,yaw,pitch])=>{
    // Soften the shadows as the camera leaves the counter for the shelf.
    receiver.visible=checkout.visible||printer.visible;
    receiver.material.opacity=.255*(1-T.MathUtils.smoothstep(x,440,1020));
    receiver.position.y=checkout.visible?-.00035:(printer.position.y-72.8)*.001;
    motion.set(yaw,pitch,x*.001+z*.0005,camera.aspect);
    edge.position.set(Math.sin(yaw-1.94)*4,1.2,Math.cos(yaw-1.94)*4);
    lights[3].position.set(Math.sin(yaw)*4,.55,Math.cos(yaw)*4);
    scene.environmentRotation.y=.22*Math.sin(yaw)+.00046*x;
  };
}
