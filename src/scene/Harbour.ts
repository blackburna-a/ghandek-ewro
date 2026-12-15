import * as T from 'three';

// Bake distance to each coastline once. The shader looks it up in island space,
// so foam stays ashore while the waves and sun stay in world space.
export function coastalLight(sea:T.MeshStandardMaterial, distance:(x:number,z:number)=>number) {
  const size=384, values=new Uint8Array(size*size);
  for(let i=0;i<values.length;i++){
    const x=(i%size+.5)*36/size-24, z=(Math.floor(i/size)+.5)*36/size-18;
    values[i]=Math.round(255*T.MathUtils.clamp((-distance(x,z)-.35)/4,0,1));
  }
  const coast=new T.DataTexture(values,size,size,T.RedFormat);
  coast.minFilter=coast.magFilter=T.LinearFilter;
  coast.needsUpdate=true;
  const noise=new Uint8Array(256*256);
  let seed=127;
  for(let i=0;i<noise.length;i++){
    seed=Math.imul(seed,1664525)+1013904223|0;
    noise[i]=seed>>>24;
  }
  const ripples=new T.DataTexture(noise,256,256,T.RedFormat);
  ripples.wrapS=ripples.wrapT=T.RepeatWrapping;
  ripples.generateMipmaps=true;
  ripples.minFilter=T.LinearMipmapLinearFilter; ripples.magFilter=T.LinearFilter;
  ripples.needsUpdate=true;
  const tide={value:new T.Vector4()};
  sea.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight -= reflectedLight.directSpecular*.965;\n#include <opaque_fragment>');
    shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>', `
      #ifdef USE_FOG
        float haze = smoothstep(52., 360., vFogDepth);
        vec3 horizon = mix(vec3(.94,.88,.77),vec3(.066,.151,.275),tide.w);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, horizon, haze);
      #endif
    `);
    Object.assign(shader.uniforms,{coast:{value:coast},ripples:{value:ripples},tide});
    shader.vertexShader='varying vec3 seaPoint;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      seaPoint=(modelMatrix*vec4(transformed,1.)).xyz;
      #include <project_vertex>`);
    shader.fragmentShader=`varying vec3 seaPoint;
      uniform sampler2D coast,ripples;
      uniform vec4 tide;
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 world=seaPoint.xz;
      vec2 local=mat2(tide.y,tide.z,-tide.z,tide.y)*world;
      float depth=texture2D(coast,(local+vec2(24.,18.))/36.).r;
      float t=tide.x;
      vec3 eye=normalize(cameraPosition-seaPoint);
      vec2 uv=world*vec2(.006,.021);
      float drift=texture2D(ripples,uv*.27+vec2(t*.00075,0.)).r;
      float wave=texture2D(ripples,uv+vec2(t*.002,drift*.008)).r;
      float chop=texture2D(ripples,uv*2.7+vec2(-.003*t,.004*t+wave*.006)).r;
      float swell=wave*.55+chop*.45;
      depth=clamp(depth+(swell-.5)*.064,0.,1.);
      vec3 deep=mix(vec3(.006,.145,.31),vec3(.002,.021,.068),tide.w);
      vec3 lagoon=mix(vec3(.028,.75,.66),vec3(.007,.178,.207),tide.w);
      vec3 water=mix(lagoon,deep,smoothstep(.03,1.,sqrt(depth)));
      float foam=(1.-smoothstep(.0,.072,depth))*(.34+.65*swell);
      foam+=smoothstep(.87,.99,sin(52.*depth-t*1.35+wave*1.7))*(1.-smoothstep(.0,.32,depth))*.36;
      float fresnel=pow(1.-clamp(eye.y,0.,1.),4.);
      diffuseColor.rgb=mix(water*(.68+.54*swell+.28*drift),vec3(.9,1.,.98),foam);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.51,.91,1.),vec3(.05,.13,.34),tide.w),fresnel);
    `).replace('#include <emissivemap_fragment>',`
      float band=exp(-pow(abs(eye.x+.24+(swell-.5)*.114)*7.,2.));
      float glitter=smoothstep(.78,.93,swell);
      vec3 sun=mix(vec3(1.,.73,.37),vec3(.39,.66,1.),tide.w);
      totalEmissiveRadiance+=sun*(band*(.075+smoothstep(.59,.81,swell)*1.58)*(.16+fresnel*2.)+glitter*.14)*mix(1.,.47,tide.w);
      totalEmissiveRadiance+=water*(.14+.09*wave);
    `);
  };
  return (time:number,angle:number,night:boolean)=>tide.value.set(time,Math.cos(angle),Math.sin(angle),Number(night));
}

// Cluster houses on the terrain, sharing geometry and draw calls across villages.
export function villages(parent:T.Group,height:(x:number,z:number)=>number){
  const blocks=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.92}),3000);
  const crowns=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshStandardMaterial({flatShading:true}),480);
  const windows=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),1900);
  const dummy=new T.Object3D(), color=new T.Color();
  let seed=583;
  function roll(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  for(const m of [blocks,crowns,windows]){m.count=0;m.receiveShadow=true;m.castShadow=m!==windows;parent.add(m)}
  const place=(m:T.InstancedMesh,c:number,x:number,y:number,z:number,w:number,h:number,d:number,angle=0)=>{
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.y=angle;dummy.updateMatrix();
    m.setMatrixAt(m.count,dummy.matrix);m.setColorAt(m.count++,color.setHex(c));
  };
  const stones=[0xffdfa1,0xf5c985,0xf2bc76,0xffedc0,0xffd69a];
  const roofs=[0xbd5234,0xd66c3b,0xffdea1,0xf0cd91,0xfce6ba];
  for(const [cx,cz,n,angle] of [
    [-15.4,-5.7,5,.25],[-14,-4.76,3,-.25],[-9.12,-.94,4,.43],
    [-6.4,.51,4,-.54],[-3.4,1.31,5,.33],[-2.15,-.92,5,-.33],
    [.32,-1,5,.21],[1.68,.22,6,-.26],[3.58,1.14,5,-.52],[2.28,3.34,4,.12],
    [-.95,2.58,4,.41],[-7.43,1.65,3,.18]]){
    const cs=Math.cos(angle),sn=Math.sin(angle);
    for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++){
      if(i*i+j*j>n*n || roll()<.31 || (!i&&!j))continue;
      const x=cx+.267*(i*cs+j*sn),z=cz+.267*(j*cs-i*sn),y=height(x,z);
      if(y<.15)continue;
      const w=.155+.082*roll(),h=.108+.223*roll(),d=.143+.089*roll();
      if(roll()<.19){
        place(crowns,roll()>.5?0x456a29:0x70852c,x,y+.095,z,.12,.17+roll()*.16,.12,angle);continue;
      }
      place(blocks,stones[Math.floor(roll()*5)],x,y+h*.5-.089,z,w,h+.178,d,angle);
      place(blocks,roofs[Math.floor(roll()*5)],x,y+h+.021,z,w*1.037,.044,d*1.037,angle);
      if(roll()<.37)place(blocks,0xfbecbb,x+.038,y+h+.08,z,.074,.089,.073,angle);
      for(const s of [-1,1]){
        const a=s*(d*.5+.002);
        place(windows,roll()<.36?0x2d8076:0x393e51,x+a*sn,y+h*.65,z+a*cs,w*.56,.054,.013,angle);
      }
    }
  }
  for(let i=0;i<420;i++){
    const x=roll()*25-18.5,z=roll()*13-7.5,y=height(x,z);
    if(y<.16)continue;
    let h=.069+.105*roll();
    place(crowns,roll()<.5?0x396328:0x669131,x,y+h*.5,z,h,h*(roll()>.76?2.16:1),h,roll()*3);
  }
  return (night:boolean)=>{
    windows.material.emissive.setHex(night?0xff8222:0);
    windows.material.emissiveIntensity=night?1.95:0;
  };
}


