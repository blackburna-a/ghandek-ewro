import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

interface CantileveredBay {
  length: number;
  postOffsets: number[];
  slope: number;
}

// Additional visible trim only. Existing obstacles and positions are unchanged.
export function streetDetail(kind:'bench'|'stoneSeat'|'shelter'|'triton'|'piazza', bay?: CantileveredBay) {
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
    // Local X follows the bay and +Z faces passengers. The roof pitches
    // independently of the vertical columns and timetable boards.
    const length = bay?.length ?? 11;
    const depth = bay ? 3.4 : 3.6;
    const posts = bay?.postOffsets ?? [-4.6, 4.6];
    const postZ = bay ? -0.4 : 0;
    const roofY = bay ? 3.25 : 3.15;
    const roofZ = bay ? 0.9 : 0;
    const halfThickness = bay ? 0.09 : 0.175;
    function roofBox(color:number,x:number,y:number,z:number,w:number,h:number,d:number) {
      const geo = new T.BoxGeometry(w,h,d);
      geo.translate(x,y,z).rotateX(bay?.slope ?? 0);
      add(geo,color,0,roofY,roofZ);
    }
    const ribs = Math.round(length / 0.52);
    for(let i=0;i<ribs;i++) {
      const x = ((i+0.5)/ribs-0.5)*length;
      roofBox(green,x,halfThickness+0.015,0,0.036,0.055,depth-0.01);
    }
    for(const side of [-1,1]) {
      roofBox(brass,0,-0.05,side*depth/2,length-0.02,0.058,0.018);
      if (bay) roofBox(iron,0,-halfThickness-0.043,side*(depth/2-0.09),length-0.04,0.09,0.14);
    }
    for(const x of posts) {
      box(green,x,0.33,postZ,0.34,0.66,0.36);
      box(brass,x,0.65,postZ,0.346,0.083,0.365);
      if (bay) {
        roofBox(green,x,-0.18,0,0.22,0.2,3.18);
        roofBox(iron,x,-0.24,0.38,0.13,0.15,2.26);
      } else {
        box(green,x,2.68,0,0.22,0.46,2.63);
      }
    }
    if (!bay) box(iron,0,2.97,0,10.96,0.14,3.54);
    for(const side of [-1,1]) {
      const postX = posts[side < 0 ? 0 : posts.length - 1];
      const x = postX - side * 1.01;
      for (const y of [1.1, 2.34]) box(iron, postX - side * 0.13, y, postZ, 0.2, 0.074, 0.08);
      box(iron,x,1.72,postZ,1.65,1.67,0.11);
      box(pale,x,1.72,postZ+0.071,1.51,1.52,0.04);
      box(green,x,2.3,postZ+0.102,1.43,0.284,0.03);
      for(let j=0;j<5;j++) {
        box(j%2?brass:green,x-0.546,2-j*0.218,postZ+0.102,0.22,0.117,0.027);
        box(iron,x+0.19,2-j*0.218,postZ+0.102,0.91-j*0.073,0.04,0.027);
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
