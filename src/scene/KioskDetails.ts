import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Bake the trim and stocked counter into one mesh per kiosk.
export function kioskDetails(w: number, d: number, paint: string, cream: string, title: string) {
  const parts: T.BufferGeometry[] = [];
  const brass = '#efb554', ink = '#172d35', wood = '#834326', face = d / 2;
  const tickets = /TALLINJA|TAL-LINJA/i.test(title);
  const drinks = /KINNIE|KAŻIN/i.test(title);
  function add(shape: T.BufferGeometry, color: string, x: number, y: number, z: number) {
    const geo = shape.toNonIndexed().translate(x,y,z);
    const tint = new T.Color(color);
    const rgb = new T.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3);
    for (let i=0; i<rgb.count; i++) rgb.setXYZ(i,tint.r,tint.g,tint.b);
    geo.setAttribute('color', rgb);
    parts.push(geo);
  }
  function box(c:string,x:number,y:number,z:number,a:number,b:number,h:number) {
    add(new T.BoxGeometry(a,b,h), c,x,y,z);
  }
  // Painted panelling, brass skirting, ribbed metal roof and striped valance.
  const panels = Math.round(w / .26);
  for (let n=0; n<panels; n++) box(paint, ((n+.5)/panels-.5)*w,.58,face,w/panels-.016,.84,.065);
  box(ink,0,.084,0,w+.074,.166,d+.094);
  box(brass,0,.182,0,w+.08,.042,d+.099);
  box(wood,0,1.055,face+.15,w*.89,.13,.61);
  box(brass,0,1.119,face+.448,w*.88,.04,.034);
  box(brass,0,3.151,0,w+.38,.055,d+.38);
  for(let n=-5;n<=5;n++) box(paint,n*w/11,3.365,0,.055,.05,d+.29);
  for(let n=0;n<16;n++){
    const step=(w+.5)/16;
    const x=(n-7.5)*step;
    const c=n%2 ? cream : paint;
    box(c,x,2.721,face+1.245,step,.167,.08);
    add(new T.CylinderGeometry(step/2,step/2,.078,12).rotateX(Math.PI/2).scale(1,.48,1),c,x,2.649,face+1.245);
  }
  for(const k of [-1,1]){
    box(paint,k*(w/2-.224),2.08,face+.021,.32,1.97,.052);
    box(brass,k*(w/2-.224),1.99,face+.058,.065,1.62,.038);
    box(paint,k*(w/2+.012),1.58,0,.048,2.77,d*.84);
    for(let n=-3;n<=3;n++) box(ink,k*(w/2+.053),1.58,n*d*.109,.038,2.78,.036);
    box(cream,k*(w/2+.064),1.58,0,.043,.125,d*.82);
    box(brass,0,3.62+k*.351,face+.066,w*.86,.043,.16);
    box(ink,k*w*.43,3.62,face+.056,.062,.75,.16);
    box(ink,k*w*.345,2.87,face,.042,.38,.04);
    add(new T.CylinderGeometry(.062,.156,.141,10),brass,k*w*.345,2.706,face);
    add(new T.SphereGeometry(.094,8,6),'#fff4b7',k*w*.345,2.614,face);
  }
  // Shelves along the inside back wall, clear of the animated cashier.
  const rear=-.42*d+.33;
  for(let j=0;j<2;j++){
    const y=1.42+j*.56;
    box(wood,0,y,rear,w-.88,.07,.37);
    for(let i=0;i<10;i++){
      const x=(i-4.5)*(w-1.11)/10;
      const c=[paint,'#ffe5a2','#cf4724','#31918a'][i%4];
      box(c,x,y+.215,rear,.16,.354,.17);
      box(cream,x,y+.225,rear+.087,.14,.08,.019);
    }
  }
  if(tickets){
    for(const k of [-1,1]){
      const x=k*(w*.5-.893);
      box(ink,x,1.77,face,.737,1.12,.1);
      box(cream,x,1.77,face+.056,.68,1.057,.022);
      box(paint,x,2.18,face+.073,.64,.18,.021);
      for(let j=0;j<5;j++){
        box(j%2?paint:brass,x-.221,1.989-j*.14,face+.08,.139,.072,.036);
        box(ink,x+.08,1.989-j*.14,face+.08,.336,.039,.036);
      }
    }
  } else {
    box(ink,-w*.239,1.216,face+.17,w*.297,.064,.412);
    for(let i=0;i<4;i++){
      const x=-w*.239+(i-1.5)*w*.068;
      if(drinks){
        add(new T.CylinderGeometry(.092,.092,.325,12),'#532710',x,1.41,face+.17);
        add(new T.CylinderGeometry(.096,.096,.16,12),'#f68c16',x,1.41,face+.17);
        add(new T.CylinderGeometry(.038,.088,.14,10),'#57281c',x,1.633,face+.17);
        box(brass,x,1.72,face+.17,.088,.05,.088);
      } else {
        add(new T.SphereGeometry(1,8,6).scale(.108,.077,.177),'#eda23a',x,1.316,face+.17);
        box(cream,x,1.385,face+.17,.026,.014,.206);
      }
    }
  }
  const till=w*.19;
  box(ink,till,1.229,face+.171,.455,.101,.39);
  box(ink,till,1.404,face+.172,.37,.274,.087);
  box('#6ac1a5',till,1.427,face+.224,.305,.133,.026);
  const mesh = new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,roughness:.71}));
  mesh.name='Kiosk details';
  mesh.receiveShadow=true;
  return mesh;
}
