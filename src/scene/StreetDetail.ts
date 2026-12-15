import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Additional visible trim only. Existing obstacles and positions are unchanged.
export function streetDetail(kind:'bench'|'stoneSeat'|'shelter'|'triton'|'piazza') {
  const parts:T.BufferGeometry[]=[];
  const brass=0xeaa74a, green=0x125651, timber=0xbb6f3a, pale=0xffebbe, iron=0x223342;
  function add(b:T.BufferGeometry, color:number,x:number,y:number,z:number) {
    const geo=b.index?b.toNonIndexed():b;
    geo.translate(x,y,z);
    const rgb=new T.Color(color);
    const data=new T.BufferAttribute(new Float32Array(geo.attributes.position.count*3),3);
    for(let i=0;i<data.count;i++) data.setXYZ(i,rgb.r,rgb.g,rgb.b);
    geo.setAttribute('color',data);
    parts.push(geo);
  }
  function box(c:number,x:number,y:number,z:number,w:number,h:number,d:number) {
    add(new T.BoxGeometry(w,h,d),c,x,y,z);
  }
  function rim(c:number,y:number,r:number,t:number,n:number) {
    add(new T.TorusGeometry(r,t,6,n).rotateX(-Math.PI/2),c,0,y,0);
  }
  if(kind==='bench'||kind==='stoneSeat'){
    const stone=kind==='stoneSeat', width=stone?3.12:2.76, y=stone ? .65:.61;
    for(let i=-2;i<=2;i++) box(i%2?timber:0x9b4b28,0,y+.021,i*.145,width,.042,.134);
    for(const k of [-1,1]){
      box(green,k*1.1,.38,0,.13,.105,.74);
      box(brass,k*1.1,.122,0,.31,.05,.69);
      if(!stone){
        box(green,k*1.1,.776,-.244,.086,.516,.052);
        box(green,k*1.28,.713,.015,.069,.235,.067);
        box(green,k*1.28,.821,0,.078,.062,.61);
        box(brass,k*1.28,.82,.312,.08,.063,.029);
      }
    }
    if(!stone) for(let j=0;j<3;j++) box(timber,0,.703+j*.126,-.25,2.77,.111,.024);
  } else if(kind==='shelter'){
    box(iron,0,2.97,0,10.96,.14,3.54);
    for(let j=-10;j<=10;j++) box(green,j*.52,3.34,0,.036,.055,3.59);
    for(const k of [-1,1]){
      box(brass,0,3.04,k*1.801,10.98,.058,.018);
      box(green,k*4.6,.33,0,.34,.66,.36);
      box(brass,k*4.6,.65,0,.346,.083,.365);
      box(green,k*4.6,2.68,0,.22,.46,2.63);
      box(iron,k*3.59,1.72,0,1.65,1.67,.11);
      box(pale,k*3.59,1.72,.071,1.51,1.52,.04);
      box(green,k*3.59,2.3,.102,1.43,.284,.03);
      for(let j=0;j<5;j++){
        box(j%2?brass:green,k*3.59-.546,2-j*.218,.102,.22,.117,.027);
        box(iron,k*3.59+.19,2-j*.218,.102,.91-j*.073,.04,.027);
      }
    }
  } else if(kind==='triton'){
    rim(pale,.51,5.199,.068,64);
    rim(green,1.008,5.189,.081,64);
    rim(brass,1.11,5.19,.031,64);
    rim(pale,1.28,4.92,.057,64);
    for(let j=0;j<48;j++){
      const a=j*Math.PI/24;
      add(new T.OctahedronGeometry(.114),brass,5.2*Math.sin(a),.77,5.2*Math.cos(a));
    }
  } else {
    for(const [y,r,c] of [[.22,3.44,pale],[.74,3.26,green],[.825,3.24,brass],[.925,2.91,pale],[1.08,.87,brass],[3.62,.59,green],[3.755,.59,brass]]){
      add(new T.CylinderGeometry(r,r,.078,8),c,0,y,0);
    }
    add(new T.CylinderGeometry(2.58,2.58,.025,8),0x38b5bb,0,.982,0);
    for(let i=0;i<3;i++)rim(0x9be2d7,1,1.12+i*.48,.016,32);
  }
  const mesh=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,roughness:.65}));
  mesh.name=kind;
  mesh.receiveShadow=true;
  return mesh;
}
