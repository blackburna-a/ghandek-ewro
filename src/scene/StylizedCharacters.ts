import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import type {
  BeggarType,
  ClassCustomisation,
  ClassId,
  CosmeticVisualSpec,
  EquipSlot,
  FaceStyleId,
  FacialHairId,
  HairStyleId,
  WeaponId,
} from '../types';
import { PALETTE, disposeObject3D } from '../data/artDirection';
import { DetailedModelManager } from '../assets/DetailedModelManager';
import { STUDENT_CLASSES } from '../data/config';
import { BEGGARS } from '../data/beggars';
import { createDefaultClassCustomisation, GEAR_CATALOG } from '../data/items';

export type BodySilhouette = 'male' | 'female' | 'stocky' | 'hunched';
export type CharacterAnimState = 'idle' | 'walk' | 'run' | 'attack' | 'skateboard' | 'scooter' | 'smoking' | 'downed';

interface ChestDims {
  w: number;
  d: number;
  waistW: number;
}

export interface StylizedRiggedCharacter {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  hips: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  hatSocket: THREE.Group;
  glassesSocket: THREE.Group;
  hairSocket: THREE.Group;
  mouthSocket: THREE.Group;
  leftShoulder: THREE.Group;
  leftUpperArm: THREE.Group;
  leftElbow: THREE.Group;
  leftForearm: THREE.Group;
  leftHand: THREE.Group;
  rightShoulder: THREE.Group;
  rightUpperArm: THREE.Group;
  rightElbow: THREE.Group;
  rightForearm: THREE.Group;
  rightHand: THREE.Group;
  weaponSocket: THREE.Group;
  leftHip: THREE.Group;
  leftThigh: THREE.Group;
  leftKnee: THREE.Group;
  leftShin: THREE.Group;
  leftFoot: THREE.Group;
  rightHip: THREE.Group;
  rightThigh: THREE.Group;
  rightKnee: THREE.Group;
  rightShin: THREE.Group;
  rightFoot: THREE.Group;
  skateboardGroup: THREE.Group;
  skateboardWheels: THREE.Object3D[];
  scooterGroup: THREE.Group;
  rarityAuraGroup?: THREE.Group;
  cigaretteGroup: THREE.Group;
  cigEmber: THREE.Mesh;
  flashMaterials: THREE.MeshStandardMaterial[];
  baseEmissives: number[];
  chestDims: ChestDims;
  baseHipY: number;
  silhouette: BodySilhouette;
  baseScale: number;
  ringMesh?: THREE.Mesh;
}

// ============================================================================
// SHARED GPU GEOMETRY & MATERIAL POOLS (Zero Per-Spawn Leak)
// ============================================================================

const sharedGeoCache = new Map<string, THREE.BufferGeometry>();
const sharedMatCache = new Map<string, THREE.MeshStandardMaterial>();
const sharedBasicMatCache = new Map<string, THREE.MeshBasicMaterial>();

function sharedGeo<T extends THREE.BufferGeometry>(key: string, factory: () => T): T {
  const existing = sharedGeoCache.get(key);
  if (existing) return existing as T;
  const g = factory();
  g.userData.shared = true;
  sharedGeoCache.set(key, g);
  return g;
}

function flatMat(
  color: number,
  opts: { roughness?: number; metalness?: number; emissive?: number; emissiveIntensity?: number } = {}
): THREE.MeshStandardMaterial {
  const r = opts.roughness ?? 0.78;
  const m = opts.metalness ?? 0.05;
  const e = opts.emissive ?? 0;
  const ei = opts.emissiveIntensity ?? (e ? 0.8 : 0);
  const key = `${color.toString(16)}:${r}:${m}:${e.toString(16)}:${ei}`;
  let mat = sharedMatCache.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      color,
      roughness: r,
      metalness: m,
      emissive: e,
      emissiveIntensity: ei,
      flatShading: true,
    });
    mat.userData.shared = true;
    sharedMatCache.set(key, mat);
  }
  return mat;
}

function sharedBasicMat(color: number, doubleSide = false): THREE.MeshBasicMaterial {
  const key = `basic:${color.toString(16)}:${doubleSide ? 1 : 0}`;
  let mat = sharedBasicMatCache.get(key);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({
      color,
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    });
    mat.userData.shared = true;
    sharedBasicMatCache.set(key, mat);
  }
  return mat;
}

function createFlashMat(color: number, roughness = 0.76): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0.05,
    emissive: 0x000000,
    emissiveIntensity: 1,
    flatShading: true,
  });
  m.userData.shared = false;
  return m;
}

/** Tapered faceted prism cached cleanly by exact dimensions. */
function makeTaperedPrism(
  topW: number,
  topD: number,
  botW: number,
  botD: number,
  height: number,
  mat: THREE.Material,
  sides = 6
): THREE.Mesh {
  const key = `tp:${topW.toFixed(3)}:${topD.toFixed(3)}:${botW.toFixed(3)}:${botD.toFixed(3)}:${height.toFixed(3)}:${sides}`;
  const geo = sharedGeo(key, () => {
    const g = new THREE.CylinderGeometry(0.5, 0.5, height, sides, 1, false);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = y / height + 0.5;
      const w = botW + (topW - botW) * t;
      const d = botD + (topD - botD) * t;
      pos.setX(i, pos.getX(i) * w);
      pos.setZ(i, pos.getZ(i) * d);
    }
    g.rotateY(Math.PI / sides);
    g.computeVertexNormals();
    return g;
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// ============================================================================
// FACETED HEAD, HAIR & FACIAL HAIR
// ============================================================================

function buildFacetedHead(
  head: THREE.Group,
  skinMat: THREE.Material,
  silhouette: BodySilhouette,
  faceOpts: {
    browAngle?: number;
    eyeColor?: number;
    faceStyle?: FaceStyleId;
    facialHair?: FacialHairId;
    hairColor?: number;
  } = {}
): void {
  const isFem = silhouette === 'female';
  const jawScale = isFem ? 0.86 : silhouette === 'stocky' ? 1.08 : 0.96;

  const skull = new THREE.Mesh(sharedGeo('roundedHead:' + silhouette,
    () => new RoundedBoxGeometry(.274 * jawScale, .30, .272, 2, .077)), skinMat);
  skull.position.y = .142;
  head.add(skull);
  head.scale.set(1.76, 1.54, 1.68);

  const nose = makeTaperedPrism(0.03, 0.034, 0.048, 0.048, 0.072, skinMat, 4);
  nose.rotation.x = -0.2;
  nose.position.set(0, 0.142, 0.144);
  head.add(nose);

  const earGeo = sharedGeo('ear', () => new THREE.CylinderGeometry(0.032, 0.026, 0.062, 5));
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.rotation.z = sx * 0.15;
    ear.position.set(sx * 0.142 * jawScale, 0.16, -0.01);
    head.add(ear);
  }

  const fs = faceOpts.faceStyle;
  const eyeMat = flatMat(faceOpts.eyeColor ?? 0x161920, { roughness: 0.35 });
  const eyeKey = fs === 'cool' ? 'eyeCool' : fs === 'happy' ? 'eyeHappy' : 'eye';
  const eyeGeo = sharedGeo(eyeKey, () =>
    fs === 'cool'
      ? new THREE.BoxGeometry(0.032, 0.026, 0.02)
      : fs === 'happy'
        ? new THREE.SphereGeometry(1,10,7).scale(.018,.026,.014)
        : new THREE.SphereGeometry(1,10,7).scale(.017,.023,.014)
  );
  const browMat = flatMat(faceOpts.hairColor ?? 0x2a1f18, { roughness: 0.85 });
  const browGeo = sharedGeo('brow', () => new THREE.BoxGeometry(0.052, 0.018, 0.022));

  const defaultBrow =
    fs === 'happy' ? 0.14 : fs === 'cool' ? -0.04 : fs === 'cheeky' ? -0.1 : -0.18;
  const baseBrow = faceOpts.browAngle ?? defaultBrow;

  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(sx * 0.054, fs === 'cool' ? 0.172 : 0.175, 0.138);
    head.add(eye);
    const glint = new THREE.Mesh(sharedGeo('eyeGlint', () => new THREE.SphereGeometry(.0055,6,4)), flatMat(0xfff8de));
    glint.position.copy(eye.position).add(new THREE.Vector3(-.005,.006,.011));
    head.add(glint);

    const brow = new THREE.Mesh(browGeo, browMat);
    const browY = fs === 'happy' ? 0.226 : fs === 'cheeky' && sx > 0 ? 0.23 : fs === 'cool' ? 0.208 : 0.218;
    const tilt = fs === 'cheeky' && faceOpts.browAngle === undefined ? (sx > 0 ? 0.22 : -0.18) : sx * baseBrow;
    brow.position.set(sx * 0.056, browY, 0.137);
    brow.rotation.z = tilt;
    head.add(brow);
  }

  if (fs === 'happy' || fs === 'cheeky' || fs === 'cool') {
    const mouthMat = flatMat(0x522828, { roughness: 0.7 });
    if (fs === 'happy') {
      const smile = new THREE.Mesh(sharedGeo('mouthHappy', () => new THREE.TorusGeometry(.04,.006,5,12,1.9).rotateZ(-Math.PI/2-.95)), mouthMat);
      smile.position.set(0, 0.112, 0.139);
      head.add(smile);
    } else if (fs === 'cheeky') {
      const smirk = new THREE.Mesh(sharedGeo('mouthCheeky', () => new THREE.BoxGeometry(0.058, 0.016, 0.016)), mouthMat);
      smirk.position.set(0.014, 0.074, 0.138);
      smirk.rotation.z = 0.24;
      head.add(smirk);
    } else {
      const coolLine = new THREE.Mesh(sharedGeo('mouthCool', () => new THREE.BoxGeometry(0.052, 0.012, 0.015)), mouthMat);
      coolLine.position.set(0, 0.07, 0.138);
      head.add(coolLine);
    }
  }

  const fh = faceOpts.facialHair ?? 'none';
  if (fh !== 'none') {
    const fhMat = flatMat(faceOpts.hairColor ?? 0x261d17, { roughness: 0.88 });
    if (fh === 'stubble') {
      const stub = new THREE.Mesh(sharedGeo('stubble:'+silhouette, () =>
        new RoundedBoxGeometry(.251*jawScale,.056,.254,2,.027)), fhMat);
      stub.position.set(0, .023, .017);
      head.add(stub);
    } else if (fh === 'moustache') {
      const stache = makeTaperedPrism(0.11, 0.036, 0.135, 0.04, 0.03, fhMat, 6);
      stache.position.set(0, 0.095, 0.13);
      head.add(stache);
    } else if (fh === 'full_beard') {
      const beard = new THREE.Mesh(sharedGeo('beard:'+silhouette, () =>
        new RoundedBoxGeometry(.268*jawScale,.103,.277,2,.043)), fhMat);
      beard.position.set(0, .008, .016);
      const stache = makeTaperedPrism(0.12, 0.04, 0.14, 0.045, 0.032, fhMat, 6);
      stache.position.set(0, 0.098, 0.132);
      head.add(beard, stache);
    }
  }
}

function buildLowPolyHair(
  hairSocket: THREE.Group, style: HairStyleId, color: number, covered: boolean
): void {
  // Cache the silhouette only. Never bake a player's colour into shared geometry.
  const geometry = sharedGeo('hair:' + style + ':' + covered, () => {
    const pieces: THREE.BufferGeometry[] = [];
    function lock(x: number, y: number, z: number, w: number, h: number, d: number, tilt = 0, sweep = 0) {
      const part = new THREE.SphereGeometry(1, 10, 7);
      part.scale(w,h,d).rotateZ(tilt).rotateX(sweep).translate(x,y,z);
      pieces.push(part);
    }
    const sides = [-1,1];
    // The scalp replaces the old skin-coloured crown, including under headwear.
    lock(0,.272,-.009,.162,covered ? .057 : style === 'buzz' ? .067 : .093,.165);
    lock(0,.206,-.096,.143,.11,.075);
    if (style !== 'buzz' && style !== 'mohawk') {
      for (const k of sides) lock(k*.118,.265,.074,.042,.041,.061);
    }
    if (style === 'short') {
      for (let j=-2;j<=2;j++) lock(j*.047,covered ? .275:.321,-.01,.058,covered ? .035:.065,.159-j*j*.009,-.38);
      for (const k of sides) lock(.132*k,.225,.025,.02,.057,.058);
    } else if (style === 'curly') {
      for (let j=0;j<12;j++) {
        const a=j*Math.PI/6;
        lock(.135*Math.sin(a), (covered ? .247:.303)+.009*Math.cos(3*a), .131*Math.cos(a)-.014,.051,covered ? .044:.067,.05);
      }
      if (!covered) for (let j=-1;j<=1;j++) lock(j*.082,.353,0,.076,.065,.114);
    } else if (style === 'ponytail') {
      for (const k of sides) {
        lock(.104*k,covered ? .252:.288,-.039,.056,covered ? .042:.079,.147,k*.19,.24);
        lock(.134*k,.211,.066,.016,.068,.025,k*.09);
      }
      const y=covered ? .207:.307;
      lock(0,y,-.171,.054,.053,.054);
      lock(0,y-.042,-.231,.068,.102,.069,0,.53);
      lock(.012,y-.153,-.26,.051,.095,.045,.18,-.21);
    } else if (style === 'wavy') {
      for (let j=-2;j<=2;j++) {
        const z=-.158+.031*j*j;
        lock(.076*j,.185,z,.063,.133,.066,.074*j);
        lock(.082*j,.071,z+.024,.06,.092,.065,-.13*j);
      }
      for (const k of sides) lock(.141*k,.16,.052,.044,.116,.058,k*.17);
    } else if (style === 'mohawk') {
      for (let j=-2;j<=2;j++) lock(0,covered ? .264:.355-j*j*.012,j*.067-.025,.041,covered ? .048:.105,.047,0,j*.22);
      lock(0,.164,-.17,.039,.096,.039);
    } else if (style === 'afro') {
      // Tuck curls behind the temples under a hat, keeping eyes and glasses clear.
      if (covered) lock(0, .205, -.092, .19, .103, .14);
      else lock(0, .321, -.054, .211, .197, .196);
      for (let j=0;j<10;j++) {
        const a=j*Math.PI/5;
        if (covered && Math.cos(a) > .5) continue;
        lock(.165*Math.sin(a), covered ? .206 : .308, .152*Math.cos(a)-.053, .066, covered ? .074 : .102, .069);
      }
    }
    const merged = mergeGeometries(pieces);
    for (const part of pieces) part.dispose();
    return merged;
  });
  const hair = new THREE.Mesh(geometry, flatMat(color, {roughness:.85}));
  hair.name = 'hair:' + style;
  hairSocket.add(hair);
}

// ============================================================================
// RIG ASSEMBLY (MULTI-JOINTED LOW-POLY SKELETON)
// ============================================================================

interface RigColors {
  skin: number;
  shirt: number;
  shirtAccent: number;
  pants: number;
  shoe: number;
  sole?: number;
  sleeve?: number;
  belt?: number;
  browAngle?: number;
  faceStyle?: FaceStyleId;
  facialHair?: FacialHairId;
  hairColor?: number;
}

function buildRigSkeleton(silhouette: BodySilhouette, colors: RigColors): StylizedRiggedCharacter {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMat = createFlashMat(colors.skin, 0.72);
  const shirtMat = createFlashMat(colors.shirt, 0.8);
  const accentMat = createFlashMat(colors.shirtAccent, 0.65);
  const sleeveMat = colors.sleeve !== undefined && colors.sleeve !== colors.shirt
    ? flatMat(colors.sleeve, { roughness: 0.78 })
    : shirtMat;
  const pantsMat = flatMat(colors.pants, { roughness: 0.85 });
  const shoeMat = flatMat(colors.shoe, { roughness: 0.74 });
  const soleMat = flatMat(colors.sole ?? 0xf4e9d4, { roughness: 0.65 });
  const beltMat = flatMat(colors.belt ?? 0x231b15, { roughness: 0.75 });

  const hipW = silhouette === 'stocky' ? 0.42 : silhouette === 'female' ? 0.34 : 0.36;
  const waistW = silhouette === 'stocky' ? 0.42 : silhouette === 'female' ? 0.27 : 0.33;
  const chestW = silhouette === 'stocky' ? 0.50 : silhouette === 'female' ? 0.35 : 0.43;
  const chestD = silhouette === 'stocky' ? 0.30 : silhouette === 'female' ? 0.22 : 0.24;
  const shoulderX = silhouette === 'stocky' ? 0.285 : silhouette === 'female' ? 0.205 : 0.25;
  const hipX = silhouette === 'stocky' ? 0.125 : silhouette === 'female' ? 0.095 : 0.105;
  const armThick = 1.74 * (silhouette === 'stocky' ? 0.105 : silhouette === 'female' ? 0.075 : 0.088);
  const legThick = 1.54 * (silhouette === 'stocky' ? 0.145 : silhouette === 'female' ? 0.105 : 0.12);
  const legLen = silhouette === 'hunched' ? 0.36 : 0.41;
  const baseHipY = legLen * 2 + 0.10;

  const hips = new THREE.Group();
  hips.position.y = baseHipY;
  bodyGroup.add(hips);
  hips.scale.set(1.33, 1, 1.32);

  const pelvis = new THREE.Group();
  const pelvisMesh = makeTaperedPrism(waistW, 0.22, hipW, 0.23, 0.16, pantsMat, 8);
  pelvisMesh.position.y = 0.04;
  const belt = makeTaperedPrism(waistW + 0.015, 0.23, waistW + 0.015, 0.23, 0.048, beltMat, 8);
  belt.position.y = 0.11;
  const buckle = new THREE.Mesh(
    sharedGeo('buckle', () => new THREE.BoxGeometry(0.065, 0.052, 0.03)),
    flatMat(PALETTE.EURO_GOLD, { roughness: 0.35, metalness: 0.65 })
  );
  buckle.position.set(0, 0.11, 0.12);
  pelvis.add(pelvisMesh, belt, buckle);
  hips.add(pelvis);

  const torso = new THREE.Group();
  torso.position.y = 0.13;
  const midTorsoMesh = makeTaperedPrism(waistW + 0.03, 0.21, waistW, 0.21, 0.18, shirtMat, 8);
  midTorsoMesh.position.y = 0.09;
  torso.add(midTorsoMesh);
  hips.add(torso);

  const chest = new THREE.Group();
  chest.position.y = 0.17;
  const chestMesh = makeTaperedPrism(chestW, chestD, waistW + 0.03, 0.21, 0.30, shirtMat, 8);
  chestMesh.position.y = 0.15;
  const collar = makeTaperedPrism(0.16, 0.15, 0.21, 0.18, 0.045, accentMat, 8);
  collar.position.set(0, 0.305, 0.005);
  chest.add(chestMesh, collar);
  torso.add(chest);

  const neck = new THREE.Group();
  neck.position.y = 0.31;
  const neckMesh = makeTaperedPrism(0.105, 0.105, 0.12, 0.12, 0.11, skinMat, 6);
  neckMesh.position.y = 0.045;
  neck.add(neckMesh);
  chest.add(neck);

  const head = new THREE.Group();
  head.position.y = 0.09;
  neck.add(head);
  buildFacetedHead(head, skinMat, silhouette, {
    browAngle: colors.browAngle,
    faceStyle: colors.faceStyle,
    facialHair: colors.facialHair,
    hairColor: colors.hairColor,
  });

  const hairSocket = new THREE.Group();
  const hatSocket = new THREE.Group();
  hatSocket.position.y = 0.015; // slight crown clearance
  const glassesSocket = new THREE.Group();
  const mouthSocket = new THREE.Group();
  mouthSocket.position.set(0.04, 0.075, 0.13);
  head.add(hairSocket, hatSocket, glassesSocket, mouthSocket);

  const shCapGeo = sharedGeo(`shCap:${armThick.toFixed(3)}`, () => new THREE.IcosahedronGeometry(armThick * 0.62, 0));
  const elbCapGeo = sharedGeo(`elbCap:${armThick.toFixed(3)}`, () => new THREE.IcosahedronGeometry(armThick * 0.44, 0));

  const buildArm = (sx: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx * shoulderX, 0.27, 0);
    chest.add(shoulder);

    const upperArm = new THREE.Group();
    const shCap = new THREE.Mesh(shCapGeo, sleeveMat);
    const upperMesh = makeTaperedPrism(armThick, armThick, armThick * 0.84, armThick * 0.84, 0.26, sleeveMat, 6);
    upperMesh.position.y = -0.13;
    const cuff = makeTaperedPrism(armThick*.91,armThick*.91,armThick*.9,armThick*.9,.033,accentMat,8);
    cuff.position.y = -.235;
    upperArm.add(shCap, upperMesh, cuff);
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -0.26;
    upperArm.add(elbow);

    const forearm = new THREE.Group();
    const elbCap = new THREE.Mesh(elbCapGeo, skinMat);
    const foreMesh = makeTaperedPrism(armThick * 0.82, armThick * 0.82, armThick * 0.68, armThick * 0.68, 0.24, skinMat, 6);
    foreMesh.position.y = -0.12;
    forearm.add(elbCap, foreMesh);
    elbow.add(forearm);

    const hand = new THREE.Group();
    hand.position.y = -0.24;
    const palm = makeTaperedPrism(armThick * 0.72, armThick * 0.62, armThick * 0.64, armThick * 0.54, 0.095, skinMat, 6);
    palm.position.y = -0.045;
    palm.scale.set(1.23,1.1,1.34);
    const thumb = new THREE.Mesh(sharedGeo('thumb',()=>new THREE.SphereGeometry(.027,7,5)), skinMat);
    thumb.position.set(-sx*.042,-.031,.037);
    hand.add(palm, thumb);
    forearm.add(hand);

    return { shoulder, upperArm, elbow, forearm, hand };
  };

  const armL = buildArm(-1);
  const armR = buildArm(1);
  // Subtle natural relaxed elbow bend in rest/gameplay
  armL.elbow.rotation.x = -0.22;
  armR.elbow.rotation.x = -0.26;

  const weaponSocket = new THREE.Group();
  weaponSocket.position.set(0, -0.05, 0.03);
  armR.hand.add(weaponSocket);

  const kneeCapGeo = sharedGeo(`kneeCap:${legThick.toFixed(3)}`, () => new THREE.IcosahedronGeometry(legThick * 0.44, 0));

  const buildLeg = (sx: number) => {
    const hipJoint = new THREE.Group();
    hipJoint.position.set(sx * hipX, -0.02, 0);
    hips.add(hipJoint);

    const thigh = new THREE.Group();
    const thighMesh = makeTaperedPrism(legThick * 1.12, legThick * 1.12, legThick * 0.86, legThick * 0.86, legLen, pantsMat, 6);
    thighMesh.position.y = -legLen * 0.5;
    thigh.add(thighMesh);
    hipJoint.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -legLen;
    thigh.add(knee);

    const shin = new THREE.Group();
    const kneeCap = new THREE.Mesh(kneeCapGeo, pantsMat);
    const shinMesh = makeTaperedPrism(legThick * 0.85, legThick * 0.85, legThick * 0.68, legThick * 0.68, legLen, pantsMat, 6);
    shinMesh.position.y = -legLen * 0.5;
    shin.add(kneeCap, shinMesh);
    knee.add(shin);

    const foot = new THREE.Group();
    foot.position.y = -legLen;
    const shoeUpper = makeTaperedPrism(legThick * 0.88, legThick * 1.45, legThick * 0.94, legThick * 1.65, 0.065, shoeMat, 6);
    shoeUpper.position.set(0, -0.04, 0.045);
    const sole = makeTaperedPrism(legThick * 0.96, legThick * 1.68, legThick * 0.96, legThick * 1.68, 0.032, soleMat, 6);
    sole.position.set(0, -0.084, 0.045);
    const toe = new THREE.Mesh(sharedGeo('toe:'+legThick, () =>
      new RoundedBoxGeometry(legThick*.92,.082,legThick*.86,1,.028)), shoeMat);
    toe.position.set(0,-.033,.045+legThick*.4);
    foot.add(shoeUpper, sole, toe);
    shin.add(foot);

    return { hipJoint, thigh, knee, shin, foot };
  };

  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  const skateboardGroup = new THREE.Group();
  skateboardGroup.visible = false;
  const deckMat = flatMat(0xe64833, { emissive: 0x3b0c06, roughness: 0.45 });
  const deck = makeTaperedPrism(0.36, 0.95, 0.36, 0.95, 0.048, deckMat, 6);
  deck.position.y = 0.115;
  const grip = makeTaperedPrism(0.30, 0.86, 0.30, 0.86, 0.015, flatMat(0x161a20), 6);
  grip.position.y = 0.145;
  const wheelGeo = sharedGeo('skateWheel', () => {
    const g = new THREE.CylinderGeometry(0.068, 0.068, 0.048, 8);
    g.rotateZ(Math.PI / 2);
    return g;
  });
  const wheelMat = flatMat(0x57d4ff, { emissive: 0x10556e, roughness: 0.3 });
  const skateboardWheels: THREE.Object3D[] = [];
  for (const wz of [-0.30, 0.30]) {
    for (const wx of [-0.15, 0.15]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, 0.068, wz);
      skateboardGroup.add(w);
      skateboardWheels.push(w);
    }
  }
  skateboardGroup.add(deck, grip);
  root.add(skateboardGroup);

  // Pushable E-Scooter prop (visible during 'scooter' boost state)
  const scooterGroup = new THREE.Group();
  scooterGroup.visible = false;
  const scDeck = makeTaperedPrism(0.28, 0.92, 0.28, 0.92, 0.055, flatMat(0x1b232d), 6);
  scDeck.position.set(0, 0.12, 0.02);
  const scAccentMat = flatMat(0x39ff88, { emissive: 0x16a34a, emissiveIntensity: 0.72, roughness: 0.3 });
  const scRail = makeTaperedPrism(0.31, 0.84, 0.31, 0.84, 0.025, scAccentMat, 6);
  scRail.position.set(0, 0.135, 0.02);
  const scStem = new THREE.Mesh(
    sharedGeo('scStem', () => new THREE.CylinderGeometry(0.032, 0.038, 0.94, 8)),
    scAccentMat
  );
  scStem.position.set(0, 0.56, 0.42);
  scStem.rotation.x = -0.14;
  const scBar = new THREE.Mesh(
    sharedGeo('scBar', () => new THREE.CylinderGeometry(0.026, 0.026, 0.50, 8)),
    flatMat(0x161c24)
  );
  scBar.rotation.z = Math.PI / 2;
  scBar.position.set(0, 1.00, 0.35);
  const scWheelGeo = sharedGeo('scWheel', () => {
    const g = new THREE.CylinderGeometry(0.10, 0.10, 0.06, 10);
    g.rotateZ(Math.PI / 2);
    return g;
  });
  for (const wz of [-0.36, 0.40]) {
    const sw = new THREE.Mesh(scWheelGeo, flatMat(0x15181e));
    sw.position.set(0, 0.10, wz);
    scooterGroup.add(sw);
  }
  scooterGroup.add(scDeck, scRail, scStem, scBar);
  root.add(scooterGroup);

  const cigaretteGroup = new THREE.Group();
  cigaretteGroup.visible = false;
  cigaretteGroup.rotation.set(0.18, 0.2, 0);
  const cigPaper = new THREE.Mesh(
    sharedGeo('cigPaper', () => {
      const g = new THREE.CylinderGeometry(0.018, 0.018, 0.19, 6);
      g.rotateX(Math.PI / 2);
      return g;
    }),
    flatMat(0xf7f7f5)
  );
  cigPaper.position.z = 0.095;
  const cigEmber = new THREE.Mesh(
    sharedGeo('cigEmber', () => new THREE.IcosahedronGeometry(0.026, 0)),
    flatMat(0xff5a1f, { emissive: 0xff5a1f, emissiveIntensity: 1.5 })
  );
  cigEmber.position.z = 0.195;
  cigaretteGroup.add(cigPaper, cigEmber);
  mouthSocket.add(cigaretteGroup);

  const flashMaterials = [shirtMat, skinMat, accentMat];
  const baseEmissives = flashMaterials.map((m) => m.emissive.getHex());

  return {
    root,
    bodyGroup,
    hips,
    pelvis,
    torso,
    chest,
    neck,
    head,
    hatSocket,
    glassesSocket,
    hairSocket,
    mouthSocket,
    leftShoulder: armL.shoulder,
    leftUpperArm: armL.upperArm,
    leftElbow: armL.elbow,
    leftForearm: armL.forearm,
    leftHand: armL.hand,
    rightShoulder: armR.shoulder,
    rightUpperArm: armR.upperArm,
    rightElbow: armR.elbow,
    rightForearm: armR.forearm,
    rightHand: armR.hand,
    weaponSocket,
    leftHip: legL.hipJoint,
    leftThigh: legL.thigh,
    leftKnee: legL.knee,
    leftShin: legL.shin,
    leftFoot: legL.foot,
    rightHip: legR.hipJoint,
    rightThigh: legR.thigh,
    rightKnee: legR.knee,
    rightShin: legR.shin,
    rightFoot: legR.foot,
    skateboardGroup,
    skateboardWheels,
    scooterGroup,
    cigaretteGroup,
    cigEmber,
    flashMaterials,
    baseEmissives,
    chestDims: { w: chestW, d: chestD, waistW },
    baseHipY,
    silhouette,
    baseScale: 1,
  };
}

// ============================================================================
// ZERO-CLIPPING GEAR ATTACHMENTS (DYNAMICALLY CLEARED PER SILHOUETTE)
// ============================================================================

function attachGearHat(hatSocket: THREE.Group, style: string, primary: number, accent: number): void {
  const mat1 = flatMat(primary, { roughness: 0.72 });
  const mat2 = flatMat(accent, { roughness: 0.6 });

  if (style === 'flat_cap') {
    const crown = makeTaperedPrism(0.29, 0.31, 0.31, 0.32, 0.09, mat1, 8);
    crown.position.set(0, 0.34, -0.01);
    const visor = makeTaperedPrism(0.22, 0.16, 0.25, 0.18, 0.025, mat2, 6);
    visor.position.set(0, 0.305, 0.165);
    hatSocket.add(crown, visor);
  } else if (style === 'bucket_hat') {
    const top = makeTaperedPrism(0.27, 0.27, 0.31, 0.31, 0.11, mat1, 8);
    top.position.set(0, 0.35, 0);
    const brim = makeTaperedPrism(0.32, 0.32, 0.45, 0.45, 0.04, mat2, 8);
    brim.position.set(0, 0.30, 0);
    hatSocket.add(top, brim);
  } else if (style === 'beret') {
    const puff = makeTaperedPrism(0.28, 0.30, 0.25, 0.25, 0.085, mat1, 8);
    puff.rotation.set(-0.08, 0, -0.22);
    puff.position.set(-0.03, 0.365, -0.01);
    const stem = makeTaperedPrism(0.022, 0.022, 0.022, 0.022, 0.04, mat2, 5);
    stem.position.set(-0.04, 0.415, -0.01);
    hatSocket.add(puff, stem);
  } else if (style === 'bandana') {
    const band = makeTaperedPrism(0.312, 0.318, 0.312, 0.318, 0.075, mat1, 8);
    band.position.set(0, 0.278, 0);
    const knot = new THREE.Mesh(sharedGeo('bandanaKnot', () => new THREE.IcosahedronGeometry(0.045, 0)), mat2);
    knot.position.set(0, 0.275, -0.172);
    hatSocket.add(band, knot);
  } else if (style === 'moto_helmet') {
    const shell = makeTaperedPrism(0.34, 0.37, 0.37, 0.39, 0.29, mat1, 8);
    shell.position.set(0, 0.25, 0);
    const visor = makeTaperedPrism(0.28, 0.14, 0.26, 0.13, 0.12, mat2, 6);
    visor.position.set(0, 0.20, 0.15);
    hatSocket.add(shell, visor);
  } else if (style === 'inspector_cap' || style === 'peaked_cap') {
    const crown = makeTaperedPrism(0.34, 0.35, 0.29, 0.30, 0.11, mat1, 8);
    crown.position.set(0, 0.375, 0);
    const band = makeTaperedPrism(0.295, 0.305, 0.295, 0.305, 0.055, mat2, 8);
    band.position.set(0, 0.315, 0);
    const visor = makeTaperedPrism(0.22, 0.16, 0.24, 0.18, 0.024, flatMat(0x161a20), 6);
    visor.position.set(0, 0.295, 0.17);
    hatSocket.add(crown, band, visor);
  } else if (style === 'crown') {
    const ring = makeTaperedPrism(0.31, 0.31, 0.28, 0.28, 0.07, mat1, 8);
    ring.position.set(0, 0.355, 0);
    const gemGeo = sharedGeo('crownGem', () => new THREE.OctahedronGeometry(0.022, 0));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const point = makeTaperedPrism(0.015, 0.015, 0.055, 0.04, 0.085, mat1, 4);
      point.position.set(Math.sin(a) * 0.13, 0.42, Math.cos(a) * 0.13);
      const gem = new THREE.Mesh(gemGeo, mat2);
      gem.position.set(Math.sin(a) * 0.135, 0.375, Math.cos(a) * 0.135);
      hatSocket.add(point, gem);
    }
    hatSocket.add(ring);
  } else if (style === 'hard_hat') {
    const dome = makeTaperedPrism(0.31, 0.33, 0.32, 0.34, 0.14, mat1, 8);
    dome.position.set(0, 0.35, 0);
    const ridge = makeTaperedPrism(0.06, 0.30, 0.07, 0.32, 0.04, mat2, 6);
    ridge.position.set(0, 0.42, 0);
    const brim = makeTaperedPrism(0.24, 0.15, 0.27, 0.17, 0.024, mat2, 6);
    brim.position.set(0, 0.285, 0.17);
    hatSocket.add(dome, ridge, brim);
  } else if (style === 'souwester') {
    const crown = makeTaperedPrism(0.27, 0.27, 0.32, 0.32, 0.12, mat1, 8);
    crown.position.set(0, 0.35, 0);
    const brim = makeTaperedPrism(0.34, 0.34, 0.48, 0.52, 0.038, mat2, 8);
    brim.position.set(0, 0.295, -0.02);
    hatSocket.add(crown, brim);
  } else if (style === 'headphones') {
    // True curved overhead headband arch cleared completely above skull/hair + outer earcups
    const arch = new THREE.Mesh(
      sharedGeo('hpArch', () => new THREE.TorusGeometry(0.185, 0.022, 6, 12, Math.PI)),
      mat1
    );
    arch.position.set(0, 0.22, -0.005);
    const padStrip = new THREE.Mesh(
      sharedGeo('hpTopPad', () => new THREE.TorusGeometry(0.185, 0.026, 6, 8, Math.PI * 0.42)),
      mat2
    );
    padStrip.rotation.z = Math.PI * 0.29;
    padStrip.position.set(0, 0.22, -0.005);
    hatSocket.add(arch, padStrip);
    for (const sx of [-1, 1]) {
      const cup = makeTaperedPrism(0.06, 0.12, 0.06, 0.12, 0.13, mat2, 8);
      cup.position.set(sx * 0.185, 0.165, -0.005);
      const trim = makeTaperedPrism(0.032, 0.105, 0.032, 0.105, 0.11, mat1, 8);
      trim.position.set(sx * 0.198, 0.165, -0.005);
      hatSocket.add(cup, trim);
    }
  } else if (style === 'headband') {
    const band = makeTaperedPrism(0.312, 0.318, 0.312, 0.318, 0.048, mat2, 8);
    band.position.set(0, 0.275, 0);
    hatSocket.add(band);
  } else if (style === 'straw_hat') {
    const brim = makeTaperedPrism(0.47, 0.47, 0.51, 0.51, 0.032, mat1, 8);
    brim.position.set(0, 0.315, 0);
    const crown = makeTaperedPrism(0.25, 0.25, 0.29, 0.29, 0.10, mat1, 8);
    crown.position.set(0, 0.37, 0);
    const ribbon = makeTaperedPrism(0.295, 0.295, 0.295, 0.295, 0.032, mat2, 8);
    ribbon.position.set(0, 0.34, 0);
    hatSocket.add(brim, crown, ribbon);
  } else if (style === 'beanie') {
    const dome = makeTaperedPrism(0.21, 0.21, 0.305, 0.315, 0.14, mat1, 8);
    dome.position.set(0, 0.345, -0.01);
    const cuff = makeTaperedPrism(0.32, 0.325, 0.32, 0.325, 0.06, mat2, 8);
    cuff.position.set(0, 0.28, -0.01);
    hatSocket.add(dome, cuff);
  }
}

function attachGearGlasses(glassesSocket: THREE.Group, style: string, primary: number, accent: number): void {
  const frameMat = flatMat(primary, { roughness: 0.4, metalness: 0.45 });
  const lensMat = flatMat(accent, { roughness: 0.22, metalness: 0.35 });
  const templeGeo = sharedGeo('glTemple', () => new THREE.BoxGeometry(0.01, 0.012, 0.14));

  for (const sx of [-1, 1]) {
    const temple = new THREE.Mesh(templeGeo, frameMat);
    temple.position.set(sx * 0.125, 0.18, 0.08);
    glassesSocket.add(temple);
  }

  if (style === 'round_specs') {
    const rimGeo = sharedGeo('glRoundRim', () => new THREE.TorusGeometry(0.038, 0.008, 6, 12));
    const lensGeo = sharedGeo('glRoundLens', () => {
      const g = new THREE.CylinderGeometry(0.032, 0.032, 0.01, 10);
      g.rotateX(Math.PI / 2);
      return g;
    });
    for (const sx of [-1, 1]) {
      const rim = new THREE.Mesh(rimGeo, frameMat);
      rim.position.set(sx * 0.056, 0.175, 0.152);
      const lens = new THREE.Mesh(lensGeo, lensMat);
      lens.position.set(sx * 0.056, 0.175, 0.15);
      glassesSocket.add(rim, lens);
    }
    const bridge = new THREE.Mesh(sharedGeo('glBridge', () => new THREE.BoxGeometry(0.04, 0.01, 0.01)), frameMat);
    bridge.position.set(0, 0.175, 0.152);
    glassesSocket.add(bridge);
  } else if (style === 'goggles') {
    const cupGeo = sharedGeo('glGogCup', () => {
      const g = new THREE.CylinderGeometry(0.044, 0.044, 0.035, 8);
      g.rotateX(Math.PI / 2);
      return g;
    });
    const gogLensGeo = sharedGeo('glGogLens', () => {
      const g = new THREE.CylinderGeometry(0.035, 0.035, 0.04, 8);
      g.rotateX(Math.PI / 2);
      return g;
    });
    const gogMat = flatMat(0x5ce6ff, { emissive: 0x0c4c5c });
    for (const sx of [-1, 1]) {
      const cup = new THREE.Mesh(cupGeo, frameMat);
      cup.position.set(sx * 0.056, 0.178, 0.15);
      const lens = new THREE.Mesh(gogLensGeo, gogMat);
      lens.position.set(sx * 0.056, 0.178, 0.152);
      glassesSocket.add(cup, lens);
    }
  } else {
    const scale = style === 'oversized' ? 1.22 : 1.04;
    const lensGeo = sharedGeo(`glRect:${scale}`, () => new THREE.BoxGeometry(0.066 * scale, 0.04 * scale, 0.018));
    const trimGeo = sharedGeo(`glTrim:${scale}`, () => new THREE.BoxGeometry(0.072 * scale, 0.012, 0.022));
    for (const sx of [-1, 1]) {
      const shade = new THREE.Mesh(lensGeo, lensMat);
      shade.position.set(sx * 0.056, 0.175, 0.153);
      const trim = new THREE.Mesh(trimGeo, frameMat);
      trim.position.set(sx * 0.056, 0.175 + 0.022 * scale, 0.153);
      glassesSocket.add(shade, trim);
    }
    const bridge = new THREE.Mesh(sharedGeo('glBridgeW', () => new THREE.BoxGeometry(0.046, 0.014, 0.02)), frameMat);
    bridge.position.set(0, 0.184, 0.153);
    glassesSocket.add(bridge);
  }
}

const packLabels = new Map<string, THREE.MeshBasicMaterial>();
function packLabel(brand: string): THREE.MeshBasicMaterial {
  let label = packLabels.get(brand);
  if (!label) {
    const map = new THREE.TextureLoader().load('./models/detailed/gear/' + brand + '.png');
    map.colorSpace = THREE.SRGBColorSpace;
    map.userData.shared = true;
    label = new THREE.MeshBasicMaterial({ map });
    label.userData.shared = true;
    packLabels.set(brand, label);
  }
  return label;
}

function attachGearBackpack(
  chest: THREE.Group,
  dims: ChestDims,
  style: string | undefined,
  primary: number,
  accent: number
): void {
  const strapMat = flatMat(0x1f2632, { roughness: 0.8 });
  // Fitted shoulder straps hugging top & outer front shoulders cleanly without clipping
  for (const sx of [-1, 1]) {
    const topStrap = makeTaperedPrism(0.042, 0.16, 0.042, 0.16, 0.032, strapMat, 4);
    topStrap.position.set(sx * (dims.w * 0.28), 0.305, -0.01);
    const frontStrap = makeTaperedPrism(0.04, 0.022, 0.04, 0.022, 0.26, strapMat, 4);
    frontStrap.rotation.x = -0.1;
    frontStrap.position.set(sx * (dims.w * 0.28), 0.17, dims.d * 0.5 + 0.008);
    chest.add(topStrap, frontStrap);
  }

  if (style === 'pastizz_pack') {
    const packD = 0.14;
    const zBack = -(dims.d * 0.5 + packD * 0.5 + 0.008);
    const shell = makeTaperedPrism(0.28, packD, 0.34, packD + 0.01, 0.24, flatMat(primary), 6);
    shell.position.set(0, 0.14, zBack);
    const crimp = makeTaperedPrism(0.32, 0.08, 0.38, 0.08, 0.06, flatMat(accent), 6);
    crimp.position.set(0, 0.16, zBack - packD * 0.45);
    chest.add(shell, crimp);
  } else if (style === 'kinnie_cooler' || style === 'bcrs_cooler') {
    const packD = 0.17;
    const zBack = -(dims.d * 0.5 + packD * 0.5 + 0.008);
    const box = makeTaperedPrism(0.32, packD, 0.32, packD, 0.26, flatMat(primary), 6);
    box.position.set(0, 0.13, zBack);
    const lid = makeTaperedPrism(0.34, packD + 0.02, 0.34, packD + 0.02, 0.05, flatMat(accent), 6);
    lid.position.set(0, 0.265, zBack);
    const logo = new THREE.Mesh(sharedGeo('coolerBadge', () => new THREE.PlaneGeometry(.154, .154)),
      packLabel(style === 'bcrs_cooler' ? 'bcrs' : 'kinnie'));
    logo.rotation.y = Math.PI;
    logo.position.set(0, .13, zBack - packD / 2 - .002);
    chest.add(box, lid, logo);
  } else {
    const packD = 0.14;
    const zBack = -(dims.d * 0.5 + packD * 0.5 + 0.008);
    const pack = makeTaperedPrism(0.26, packD, 0.30, packD + 0.01, 0.28, flatMat(0x233040), 6);
    pack.position.set(0, 0.14, zBack);
    const pocket = makeTaperedPrism(0.21, 0.07, 0.23, 0.08, 0.14, flatMat(accent), 6);
    pocket.position.set(0, 0.07, zBack - packD * 0.5 - 0.025);
    const kinnie = new THREE.Mesh(
      sharedGeo('packKinnie', () => new THREE.CylinderGeometry(0.032, 0.032, 0.14, 6)),
      flatMat(0xe87b24)
    );
    kinnie.position.set(0.16, 0.10, zBack);
    chest.add(pack, pocket, kinnie);
  }
}

function attachOuterSash(chest: THREE.Group, dims: ChestDims, colors: number[]): void {
  const zFront = dims.d * 0.5 + 0.016;
  const zBack = -(dims.d * 0.5 + 0.016);
  const wSpan = dims.w * 0.72;
  const len = Math.sqrt(wSpan * wSpan + 0.28 * 0.28);
  const ang = Math.atan2(wSpan, 0.28);

  colors.forEach((col, i) => {
    const mat = flatMat(col, { roughness: 0.65 });
    const bandW = colors.length > 1 ? 0.026 : 0.068;
    const shift = (i - (colors.length - 1) * 0.5) * 0.028;

    const frontStrip = makeTaperedPrism(bandW, 0.018, bandW, 0.018, len, mat, 4);
    frontStrip.rotation.z = ang;
    frontStrip.position.set(shift, 0.15, zFront);

    const backStrip = makeTaperedPrism(bandW, 0.018, bandW, 0.018, len, mat, 4);
    backStrip.rotation.z = ang;
    backStrip.position.set(shift, 0.15, zBack);

    const shoulderBridge = makeTaperedPrism(bandW, dims.d + 0.04, bandW, dims.d + 0.04, 0.022, mat, 4);
    shoulderBridge.position.set(dims.w * 0.30 + shift, 0.295, 0);

    chest.add(frontStrip, backStrip, shoulderBridge);
  });
}

function attachGearOutfitAndJewelry(
  chest: THREE.Group,
  dims: ChestDims,
  outfitSpec: CosmeticVisualSpec | undefined,
  jewelrySpec: CosmeticVisualSpec | undefined,
  accentColor: number
): void {
  const accentMat = flatMat(outfitSpec?.accentColor ?? accentColor, { roughness: 0.6 });
  const zFront = dims.d * 0.5 + 0.014;

  if (outfitSpec?.style === 'street_jacket') {
    for (const sx of [-1, 1]) {
      const lapel = makeTaperedPrism(0.065, 0.024, 0.05, 0.024, 0.28, accentMat, 4);
      lapel.position.set(sx * (dims.w * 0.22), 0.15, zFront);
      chest.add(lapel);
    }
  } else if (outfitSpec?.style === 'bomber' || outfitSpec?.style === 'super5_bomber') {
    const rib = makeTaperedPrism(dims.waistW + 0.045, dims.d + 0.02, dims.waistW + 0.03, dims.d + 0.02, 0.055, accentMat, 8);
    rib.position.y = 0.025;
    chest.add(rib);
    if (outfitSpec.style === 'super5_bomber') {
      const goldMat = flatMat(PALETTE.EURO_GOLD, { roughness: 0.32, metalness: 0.55 });
      const ballGeo = sharedGeo('s5Ball', () => new THREE.IcosahedronGeometry(0.02, 0));
      for (let i = 0; i < 5; i++) {
        const b = new THREE.Mesh(ballGeo, goldMat);
        b.position.set((i - 2) * 0.05, 0.21 - Math.abs(i - 2) * 0.016, zFront + 0.008);
        chest.add(b);
      }
    }
  } else if (outfitSpec?.style === 'sindku_suit') {
    attachOuterSash(chest, dims, [PALETTE.TERRACOTTA, PALETTE.WARM_CREAM, PALETTE.EURO_GOLD]);
  } else if (outfitSpec?.style === 'hi_vis') {
    const stripeMat = flatMat(0xd9f99d, { emissive: 0x3b6e12, emissiveIntensity: 0.45, roughness: 0.4 });
    for (const py of [0.06, 0.16]) {
      const band = makeTaperedPrism(dims.w + 0.025, dims.d + 0.025, dims.w + 0.025, dims.d + 0.025, 0.032, stripeMat, 8);
      band.position.y = py;
      chest.add(band);
    }
  }

  if (jewelrySpec?.style === 'gold_chain') {
    const goldMat = flatMat(jewelrySpec.primaryColor, { roughness: 0.3, metalness: 0.72 });
    const ring = new THREE.Mesh(sharedGeo('goldChainRing', () => new THREE.TorusGeometry(0.105, 0.015, 5, 10)), goldMat);
    ring.rotation.x = Math.PI / 2 - 0.45;
    ring.position.set(0, 0.275, dims.d * 0.24);
    const medal = new THREE.Mesh(sharedGeo('goldMedal', () => new THREE.CylinderGeometry(0.042, 0.042, 0.016, 8)), goldMat);
    medal.rotation.x = Math.PI / 2;
    medal.position.set(0, 0.175, zFront + 0.008);
    chest.add(ring, medal);
  } else if (jewelrySpec?.style === 'cross_pendant') {
    const silverMat = flatMat(jewelrySpec.primaryColor, { roughness: 0.35, metalness: 0.65 });
    const crossV = new THREE.Mesh(sharedGeo('crossV', () => new THREE.BoxGeometry(0.02, 0.09, 0.018)), silverMat);
    const crossH = new THREE.Mesh(sharedGeo('crossH', () => new THREE.BoxGeometry(0.068, 0.02, 0.018)), silverMat);
    crossV.position.set(0, 0.18, zFront + 0.008);
    crossH.position.set(0, 0.195, zFront + 0.008);
    chest.add(crossV, crossH);
  } else if (jewelrySpec?.style === 'velvet_sash') {
    attachOuterSash(chest, dims, [jewelrySpec.primaryColor]);
    const badge = new THREE.Mesh(
      sharedGeo('sashBadge', () => new THREE.OctahedronGeometry(0.038, 0)),
      flatMat(jewelrySpec.accentColor ?? PALETTE.EURO_GOLD, { metalness: 0.6 })
    );
    badge.position.set(-dims.w * 0.22, 0.08, zFront + 0.016);
    chest.add(badge);
  }
}

function attachProceduralWeapon(target: THREE.Group, classId: ClassId): void {
  if (classId === 'sports') {
    const bat = makeTaperedPrism(0.09, 0.09, 0.045, 0.045, 0.78, flatMat(0xd49448), 8);
    bat.rotation.x = Math.PI / 2 - 0.35;
    bat.position.set(0, 0, 0.30);
    target.add(bat);
  } else if (classId === 'engineering') {
    const fork = new THREE.Mesh(sharedGeo('wpSlFork', () => new THREE.CylinderGeometry(0.024, 0.024, 0.22, 6)), flatMat(0x52341c));
    fork.rotation.x = 0.2;
    fork.position.set(0, 0.06, 0.04);
    target.add(fork);
    const prongGeo = sharedGeo('wpSlProng', () => new THREE.CylinderGeometry(0.016, 0.016, 0.13, 6));
    const prongMat = flatMat(0xcfd8e3, { metalness: 0.6 });
    for (const sx of [-1, 1]) {
      const prong = new THREE.Mesh(prongGeo, prongMat);
      prong.position.set(sx * 0.045, 0.17, 0.06);
      prong.rotation.z = sx * -0.35;
      target.add(prong);
    }
  } else if (classId === 'science') {
    const flask = makeTaperedPrism(0.06, 0.06, 0.16, 0.16, 0.22, flatMat(0x3ef29b, { emissive: 0x0e6e40 }), 8);
    flask.position.set(0, -0.02, 0.08);
    target.add(flask);
  } else if (classId === 'maritime') {
    const pole = new THREE.Mesh(sharedGeo('wpPole', () => new THREE.CylinderGeometry(0.024, 0.024, 0.9, 6)), flatMat(0x8c6239));
    pole.rotation.x = Math.PI / 2 - 0.2;
    pole.position.set(0, 0.02, 0.34);
    const hook = new THREE.Mesh(
      sharedGeo('wpHook', () => new THREE.TorusGeometry(0.085, 0.022, 6, 10, Math.PI * 1.2)),
      flatMat(0xd4dde6, { metalness: 0.7 })
    );
    hook.rotation.y = Math.PI / 2;
    hook.position.set(0, 0.12, 0.75);
    target.add(pole, hook);
  } else if (classId === 'ict') {
    const phone = new THREE.Mesh(sharedGeo('wpPhone', () => new THREE.BoxGeometry(0.09, 0.025, 0.16)), flatMat(0x45d8ff, { emissive: 0x0e5b78 }));
    phone.position.set(0, 0, 0.08);
    target.add(phone);
  } else if (classId === 'art') {
    const bottle = makeTaperedPrism(0.055, 0.055, 0.08, 0.08, 0.22, flatMat(0xf27d24), 8);
    bottle.position.set(0, 0, 0.05);
    target.add(bottle);
  } else if (classId === 'business') {
    const bag = new THREE.Mesh(sharedGeo('wpBriefcase', () => new THREE.BoxGeometry(0.08, 0.22, 0.30)), flatMat(0x4a311e));
    bag.position.set(0.04, -0.10, 0.04);
    target.add(bag);
  } else if (classId === 'agriculture') {
    const shaft = new THREE.Mesh(sharedGeo('wpHoeShaft', () => new THREE.CylinderGeometry(0.026, 0.028, 0.96, 6)), flatMat(0x9a6230));
    shaft.rotation.x = Math.PI / 2 - 0.25;
    shaft.position.set(0, 0.02, 0.36);
    const blade = new THREE.Mesh(sharedGeo('wpHoeBlade', () => new THREE.BoxGeometry(0.24, 0.036, 0.14)), flatMat(0xc8d2dc, { metalness: 0.7 }));
    blade.rotation.x = 0.5;
    blade.position.set(0, 0.14, 0.80);
    target.add(shaft, blade);
  } else if (classId === 'health') {
    const kit = new THREE.Mesh(sharedGeo('wpMedkit', () => new THREE.BoxGeometry(0.10, 0.20, 0.24)), flatMat(0xf5f5f5));
    kit.position.set(0.04, -0.09, 0.04);
    const cross = new THREE.Mesh(sharedGeo('wpMedCross', () => new THREE.BoxGeometry(0.11, 0.09, 0.09)), flatMat(0xd93644));
    cross.position.set(0.04, -0.09, 0.04);
    target.add(kit, cross);
  } else if (classId === 'angler') {
    const rod = new THREE.Mesh(
      sharedGeo('wpRodShaft', () => new THREE.CylinderGeometry(0.012, 0.026, 1.05, 6)),
      flatMat(0xf2c94c)
    );
    rod.rotation.x = Math.PI / 2 - 0.35;
    rod.position.set(0, 0.05, 0.42);
    const reel = new THREE.Mesh(sharedGeo('wpRodReel', () => new THREE.CylinderGeometry(0.04, 0.04, 0.05, 8)), flatMat(0x262b35));
    reel.rotation.z = Math.PI / 2;
    reel.position.set(0, -0.04, 0.14);
    target.add(rod, reel);
  } else if (classId === 'construction') {
    const body = makeTaperedPrism(0.10, 0.10, 0.08, 0.08, 0.42, flatMat(0xe68a1e), 6);
    body.rotation.x = Math.PI / 2 - 0.35;
    body.position.set(0, 0.02, 0.22);
    const bit = makeTaperedPrism(0.04, 0.04, 0.014, 0.014, 0.36, flatMat(0xcbd5e1, { metalness: 0.7 }), 6);
    bit.rotation.x = Math.PI / 2 - 0.35;
    bit.position.set(0, -0.10, 0.56);
    const handle = new THREE.Mesh(sharedGeo('wpJackHandle', () => new THREE.BoxGeometry(0.24, 0.04, 0.04)), flatMat(0xf5d033));
    handle.position.set(0, 0.10, 0.06);
    target.add(body, bit, handle);
  }
}

// Points on the display meshes, in units of their largest dimension, relative
// to the bottom-centred origin returned by cloneNormalizedSync.
const handAnchors: Partial<Record<WeaponId, [number, number, number]>> = {
  baseball_bat: [0, 0.13, 0],
  slingshot: [0, 0.15, 0],
  brush_off: [-0.095, 0.5, 0],
  hoe: [0, 0.12, -0.112],
  coin_toss: [0, 0.17, -0.07],
  maritime_hook: [-0.132, 0.12, 0],
  noise_pulse: [-0.4, 0.16, 0],
  fishing_rod: [-0.084, 0.105, 0.016],
  jackhammer: [-0.28, 0.914, 0],
};

function attachClassWeapon(weaponSocket: THREE.Group, classId: ClassId): void {
  const dmm = DetailedModelManager.getInstance();
  const wId = STUDENT_CLASSES[classId].startingWeapon;
  if (!dmm.hasModel(wId)) {
    attachProceduralWeapon(weaponSocket, classId);
    return;
  }

  const isLong = ['baseball_bat', 'hoe', 'maritime_hook', 'fishing_rod', 'jackhammer'].includes(wId);
  const targetSize = isLong ? 0.92 : 0.34;
  const mountDetailed = (clone: THREE.Group) => {
    const anchor = handAnchors[wId];
    if (anchor) {
      // Transform the anchor with the model before aligning it to the palm.
      if (wId === 'jackhammer') clone.rotation.x = -0.45;
      else if (isLong) clone.rotation.x = Math.PI / 2 - 0.35;
      else if (wId === 'slingshot' || wId === 'coin_toss') clone.rotation.x = 0.7;
      clone.position.set(...anchor).multiplyScalar(-targetSize).applyQuaternion(clone.quaternion);
      clone.position.z -= 0.016;
    } else {
      clone.position.set(0, -0.06, 0.08);
    }
    weaponSocket.add(clone);
  };

  const immediate = dmm.cloneNormalizedSync(wId, targetSize);
  if (immediate) {
    mountDetailed(immediate);
    return;
  }

  const fallbackGroup = new THREE.Group();
  attachProceduralWeapon(fallbackGroup, classId);
  weaponSocket.add(fallbackGroup);
  dmm.whenLoaded(wId, () => {
    if (weaponSocket.userData.disposed) return;
    const swap = dmm.cloneNormalizedSync(wId, targetSize);
    if (!swap) return;
    weaponSocket.remove(fallbackGroup);
    disposeObject3D(fallbackGroup, false);
    mountDetailed(swap);
  });
}

// ============================================================================
// PUBLIC FACTORY 1: CUSTOMISABLE STUDENT (9 CLASSES)
// ============================================================================

export function createStylizedStudent(
  classId: ClassId,
  customisation?: ClassCustomisation,
  silhouette: BodySilhouette = 'male'
): StylizedRiggedCharacter {
  const cfg = STUDENT_CLASSES[classId];
  const def = createDefaultClassCustomisation(classId);
  const cust: ClassCustomisation = {
    hairStyle: customisation?.hairStyle ?? def.hairStyle,
    hairColor: customisation?.hairColor ?? def.hairColor,
    skinTone: customisation?.skinTone ?? def.skinTone,
    faceStyle: customisation?.faceStyle ?? def.faceStyle,
    facialHair: customisation?.facialHair ?? def.facialHair,
    statEquipment: customisation?.statEquipment ?? {},
    cosmeticEquipment: customisation?.cosmeticEquipment ?? {},
  };

  const resolveSlot = (slot: EquipSlot): CosmeticVisualSpec | undefined => {
    const id = cust.cosmeticEquipment?.[slot] || cust.statEquipment?.[slot];
    return id ? GEAR_CATALOG[id]?.visual : undefined;
  };
  const hatSpec = resolveSlot('hat');
  const glassesSpec = resolveSlot('glasses');
  const outfitSpec = resolveSlot('outfit');
  const backpackSpec = resolveSlot('backpack');
  const footwearSpec = resolveSlot('footwear');
  const jewelrySpec = resolveSlot('jewelry');

  const shirtColor = outfitSpec?.primaryColor ?? cfg.primaryColor;
  const accentColor = outfitSpec?.accentColor ?? cfg.accentColor;

  const char = buildRigSkeleton(silhouette, {
    skin: cust.skinTone,
    shirt: shirtColor,
    shirtAccent: accentColor,
    sleeve: outfitSpec?.style === 'super5_bomber' ? accentColor : shirtColor,
    pants: 0x283e56,
    shoe: footwearSpec?.primaryColor ?? 0x242932,
    sole: footwearSpec?.accentColor ?? 0xf4e9d4,
    facialHair: cust.facialHair,
    faceStyle: cust.faceStyle,
    hairColor: cust.hairColor,
  });

  if (silhouette === 'female') {
    const skirt = makeTaperedPrism(0.34, 0.25, 0.42, 0.30, 0.22, flatMat(0x233349), 8);
    skirt.position.y = -0.02;
    char.pelvis.add(skirt);
  }

  const badge = new THREE.Mesh(sharedGeo('idBadge', () => new THREE.BoxGeometry(0.08, 0.11, 0.018)), flatMat(0xffffff));
  badge.position.set(char.chestDims.w * 0.22, 0.14, char.chestDims.d * 0.5 + 0.012);
  char.chest.add(badge);

  const effectiveOutfitSpec =
    outfitSpec ??
    (classId === 'construction'
      ? { slot: 'outfit', style: 'hi_vis', primaryColor: cfg.primaryColor, accentColor: cfg.accentColor }
      : undefined);
  attachGearOutfitAndJewelry(char.chest, char.chestDims, effectiveOutfitSpec, jewelrySpec, accentColor);
  attachGearBackpack(
    char.chest,
    char.chestDims,
    backpackSpec?.style,
    backpackSpec?.primaryColor ?? 0x233040,
    backpackSpec?.accentColor ?? accentColor
  );

  const hasFullHat = hatSpec
    ? !['headband', 'headphones'].includes(hatSpec.style)
    : ['art', 'maritime', 'agriculture', 'angler', 'construction'].includes(classId);
  buildLowPolyHair(char.hairSocket, cust.hairStyle, cust.hairColor, hasFullHat);

  if (hatSpec) {
    attachGearHat(char.hatSocket, hatSpec.style, hatSpec.primaryColor, hatSpec.accentColor ?? accentColor);
  } else {
    if (classId === 'ict') attachGearHat(char.hatSocket, 'headphones', cfg.primaryColor, cfg.accentColor);
    else if (classId === 'art') attachGearHat(char.hatSocket, 'beret', cfg.accentColor, cfg.primaryColor);
    else if (classId === 'sports') attachGearHat(char.hatSocket, 'headband', cfg.primaryColor, cfg.accentColor);
    else if (classId === 'maritime') attachGearHat(char.hatSocket, 'inspector_cap', 0xf7f5f0, 0x162436);
    else if (classId === 'agriculture') attachGearHat(char.hatSocket, 'straw_hat', 0xe5c375, 0x5a7d32);
    else if (classId === 'angler') attachGearHat(char.hatSocket, 'souwester', 0xf2c94c, 0x1e6b8c);
    else if (classId === 'construction') attachGearHat(char.hatSocket, 'hard_hat', 0xf5d033, 0xe68a1e);
  }

  if (glassesSpec) {
    attachGearGlasses(char.glassesSocket, glassesSpec.style, glassesSpec.primaryColor, glassesSpec.accentColor ?? accentColor);
  } else if (classId === 'science') {
    attachGearGlasses(char.glassesSocket, 'goggles', cfg.primaryColor, cfg.accentColor);
  }

  attachClassWeapon(char.weaponSocket, classId);

  // Subtle sparkles & ground glow aura for Rare / Epic / Legendary equipped gear
  let bestRarityScore = 0;
  const checkGearRarity = (id: string | undefined): void => {
    if (!id) return;
    const rar = GEAR_CATALOG[id]?.rarity;
    if (rar === 'legendary') bestRarityScore = Math.max(bestRarityScore, 3);
    else if (rar === 'epic' || rar === 'rare') bestRarityScore = Math.max(bestRarityScore, 2);
  };
  for (const id of Object.values(cust.statEquipment ?? {})) checkGearRarity(id);
  for (const id of Object.values(cust.cosmeticEquipment ?? {})) checkGearRarity(id);
  if (bestRarityScore >= 2) {
    const isLeg = bestRarityScore >= 3;
    const auraColor = isLeg ? 0xffd94a : 0x7ce8ff;
    const auraGroup = new THREE.Group();
    const ring = new THREE.Mesh(
      sharedGeo('rarityHaloRing', () => new THREE.RingGeometry(0.46, 0.54, 24)),
      new THREE.MeshBasicMaterial({
        color: auraColor,
        transparent: true,
        opacity: isLeg ? 0.34 : 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    auraGroup.add(ring);

    const sparkGeo = sharedGeo('raritySparkDiamond', () => new THREE.OctahedronGeometry(0.055, 0));
    const sparkMat = new THREE.MeshBasicMaterial({
      color: auraColor,
      transparent: true,
      opacity: isLeg ? 0.72 : 0.56,
      depthWrite: false,
    });
    const sparkCount = isLeg ? 5 : 3;
    for (let i = 0; i < sparkCount; i++) {
      const ang = (i / sparkCount) * Math.PI * 2;
      const spark = new THREE.Mesh(sparkGeo, sparkMat);
      spark.position.set(Math.cos(ang) * 0.52, 0.65 + (i % 2) * 0.42, Math.sin(ang) * 0.52);
      auraGroup.add(spark);
    }
    char.root.add(auraGroup);
    char.rarityAuraGroup = auraGroup;
  }

  animateStylizedCharacter(char, 'idle', 0);
  return char;
}

// ============================================================================
// SUBTLE RECOGNISABLE VARIANTS FOR THE 5 CORE PLAZA ENEMIES
// ============================================================================

const CORE_VARIANTS = {
  classic: [
    { skin: 0xd8a880, shirt: 0x6f684c, pants: 0x343840, cap1: 0x5c5340, cap2: 0x3b352a, hair: 0x2a2018, fh: 'none' as FacialHairId },
    { skin: 0xc9966f, shirt: 0x7d7452, pants: 0x262b34, cap1: 0x6b6f75, cap2: 0x383b42, hair: 0x9ca3ad, fh: 'moustache' as FacialHairId },
    { skin: 0xe0b592, shirt: 0x5a6345, pants: 0x3e3932, cap1: 0x454138, cap2: 0x24211b, hair: 0x45352b, fh: 'stubble' as FacialHairId },
  ],
  hustler: [
    { skin: 0xd8a880, shirt: 0x9c8b6e, pants: 0x3b342c, cap1: 0x857458, cap2: 0x362f26, hair: 0x241c17, fh: 'none' as FacialHairId },
    { skin: 0xc7926b, shirt: 0xb0a388, pants: 0x232934, cap1: 0x5d6647, cap2: 0x2e3322, hair: 0x1a1816, fh: 'stubble' as FacialHairId },
    { skin: 0xe3b996, shirt: 0x8f7a5e, pants: 0x4a4236, cap1: 0x784b44, cap2: 0x3b221e, hair: 0x523828, fh: 'none' as FacialHairId },
  ],
  nanna: [
    { skin: 0xe8c3a5, dress: 0x5b4466, shawl: 0x3a2e42, scarf1: 0x322938, scarf2: 0x70567a, bag: 0x7c5434, specs: false },
    { skin: 0xdfc0a3, dress: 0x3c4d6b, shawl: 0x4f5a69, scarf1: 0x3c4452, scarf2: 0x6c7a8f, bag: 0x9e7d54, specs: false },
    { skin: 0xe2b798, dress: 0x6b3b4e, shawl: 0x4a2c38, scarf1: 0x422430, scarf2: 0x875469, bag: 0x5e2e2e, specs: true },
  ],
  blocker: [
    { skin: 0xd8a880, shirt: 0x5c4433, pants: 0x2e343e, hat: 'none', cane: 0x52341c, hair: 0xb6bcc4, fh: 'full_beard' as FacialHairId, suspenders: true },
    { skin: 0xc79570, shirt: 0x4d543c, pants: 0x25282e, hat: 'flat_cap', cane: 0x8c5e35, hair: 0x8a8f96, fh: 'moustache' as FacialHairId, suspenders: false },
    { skin: 0xdcb08c, shirt: 0x474e59, pants: 0x38322c, hat: 'none', cane: 0x3a2515, hair: 0xc8cdd4, fh: 'full_beard' as FacialHairId, suspenders: true },
  ],
  swarmer: [
    { skin: 0xd8a880, shirt: 0x5a5e52, pants: 0x32363d, cap1: 0x4a4d44, cap2: 0x262924, shoe: 0x22252b, beanie: false },
    { skin: 0xc9966e, shirt: 0x484d54, pants: 0x242830, cap1: 0x334054, cap2: 0x1c2430, shoe: 0x8d959e, beanie: false },
    { skin: 0xdfb18d, shirt: 0x665e4c, pants: 0x3b352d, cap1: 0x525c3c, cap2: 0x313822, shoe: 0x7a5c42, beanie: true },
  ],
} as const;

// ============================================================================
// PUBLIC FACTORY 2: ALL 26 BEGGARS & BOSSES
// ============================================================================

export function createStylizedBeggar(type: BeggarType, variant = 0): StylizedRiggedCharacter {
  const def = BEGGARS[type];
  const vIdx = ((variant % 3) + 3) % 3;
  const isNanna = type === 'nanna';
  const isFemaleArt = type === 'art_student';
  const isStocky =
    type === 'blocker' ||
    type === 'boss_terminus' ||
    type === 'boss_bouncer_knisja' ||
    type === 'boss_uom_driver' ||
    type === 'boss_tm_chief';
  const isHunched = type === 'swarmer' || type === 'boss_stinky';

  const silhouette: BodySilhouette = isNanna || isFemaleArt
    ? 'female'
    : isStocky
      ? 'stocky'
      : isHunched
        ? 'hunched'
        : 'male';

  const skinMap: Partial<Record<BeggarType, number>> = {
    hustler_street: 0x361e12,
    hustler_dealer: 0x2c170d,
    bus_driver: 0x7d4c2d,
    boss_uom_driver: 0x6f4224,
    boss_aldo_kingpin: 0x3b2013,
  };
  const pantsColorMap: Partial<Record<BeggarType, number>> = {
    parker: 0x263242,
    bus_driver: 0x1b2738,
    boss_uom_driver: 0x1b2738,
    tm_officer: 0x172436,
    bus_inspector: 0x1c2836,
    boss_tm_chief: 0x141e2e,
    boss_bouncer_knisja: 0x161922,
    boss_sindku: 0x212836,
    hustler_street: 0x222a36,
    hustler_dealer: 0x1c212b,
  };
  const shirtColorMap: Partial<Record<BeggarType, number>> = {
    parker: 0xc2d92b,
    bus_driver: 0x5ca4d6,
    tea_beggar: 0x6f4a2e,
    hustler_street: 0x232d3b,
    hustler_dealer: 0x1f2633,
    art_student: 0x4b74a8,
    paola_local: 0x317c9c,
    mahmuga_regular: 0xa44735,
    tm_officer: 0xc8e62e,
    bus_inspector: 0x268c5c,
    boss_tm_chief: 0xb7df22,
    boss_stinky: 0x4f6d24,
    boss_smoker: 0x626870,
    boss_two_euro: 0x8c294f,
    boss_serkin: 0xd4e629,
    boss_uom_driver: 0x3b84b8,
    boss_mosta_dean: 0x1e2028,
    boss_aldo_kingpin: 0x1a1e28,
    boss_flyover_warden: 0xe67e22,
    boss_bouncer_knisja: 0x1a1e26,
    boss_sindku: 0x233858,
  };

  let skin = skinMap[type] ?? 0xd8a880;
  let shirt = shirtColorMap[type] ?? def.accentColor;
  let pants = pantsColorMap[type] ?? 0x343840;
  let shoe = 0x221d1a;
  let facialHair: FacialHairId =
    type === 'boss_stinky' || type === 'boss_triton'
      ? 'full_beard'
      : type === 'parker' || type === 'boss_smoker' || type === 'boss_serkin'
        ? 'moustache'
        : 'none';
  let hairColor =
    isNanna || type === 'boss_stinky' || type === 'boss_smoker' || type === 'boss_triton'
      ? 0xbfc4cc
      : 0x241c17;

  if (type === 'classic') {
    const cv = CORE_VARIANTS.classic[vIdx];
    skin = cv.skin; shirt = cv.shirt; pants = cv.pants; hairColor = cv.hair; facialHair = cv.fh;
  } else if (type === 'hustler') {
    const hv = CORE_VARIANTS.hustler[vIdx];
    skin = hv.skin; shirt = hv.shirt; pants = hv.pants; hairColor = hv.hair; facialHair = hv.fh;
  } else if (type === 'nanna') {
    const nv = CORE_VARIANTS.nanna[vIdx];
    skin = nv.skin; shirt = nv.dress;
  } else if (type === 'blocker') {
    const bv = CORE_VARIANTS.blocker[vIdx];
    skin = bv.skin; shirt = bv.shirt; pants = bv.pants; hairColor = bv.hair; facialHair = bv.fh;
  } else if (type === 'swarmer') {
    const sv = CORE_VARIANTS.swarmer[vIdx];
    skin = sv.skin; shirt = sv.shirt; pants = sv.pants; shoe = sv.shoe;
  }

  const char = buildRigSkeleton(silhouette, {
    skin,
    shirt,
    shirtAccent: PALETTE.EURO_GOLD,
    pants,
    shoe,
    browAngle: def.isBoss ? -0.26 : -0.16,
    facialHair,
    hairColor,
  });

  const scaleMap: Partial<Record<BeggarType, number>> = {
    swarmer: 1.02,
    blocker: 1.12,
    boss_stinky: 1.38,
    boss_smoker: 1.42,
    boss_two_euro: 1.46,
    boss_triton: 1.46,
    boss_kiosk: 1.46,
    boss_terminus: 1.56,
    boss_serkin: 1.50,
    boss_uom_driver: 1.56,
    boss_mosta_dean: 1.48,
    boss_aldo_kingpin: 1.52,
    boss_flyover_warden: 1.52,
    boss_bouncer_knisja: 1.52,
    boss_sindku: 1.56,
    boss_tm_chief: 1.54,
  };
  char.baseScale = scaleMap[type] ?? 1.0;
  char.root.scale.setScalar(char.baseScale);
  // Keep the visual height bonus independent of elite spawn scales and hitboxes.
  char.bodyGroup.scale.set(1.11, 1.27, 1.11);

  // Archetype-specific attire, headgear & props (with zero-clipping offsets)
  if (isNanna) {
    const nv = CORE_VARIANTS.nanna[vIdx];
    const dress = makeTaperedPrism(0.32, 0.24, 0.50, 0.38, 0.48, flatMat(nv.dress), 8);
    dress.position.y = -0.14;
    char.pelvis.add(dress);
    const shawl = makeTaperedPrism(0.39, 0.27, 0.45, 0.29, 0.21, flatMat(nv.shawl), 8);
    shawl.position.y = 0.21;
    char.chest.add(shawl);
    attachGearHat(char.hatSocket, 'bandana', nv.scarf1, nv.scarf2);
    if (nv.specs) {
      attachGearGlasses(char.glassesSocket, 'round_specs', PALETTE.EURO_GOLD, 0x262d38);
    }
    const bag = new THREE.Mesh(sharedGeo('nannaBag', () => new THREE.BoxGeometry(0.10, 0.24, 0.22)), flatMat(nv.bag));
    bag.position.set(0.02, -0.14, 0.02);
    char.weaponSocket.add(bag);
  } else if (type === 'classic') {
    const cv = CORE_VARIANTS.classic[vIdx];
    attachGearHat(char.hatSocket, 'flat_cap', cv.cap1, cv.cap2);
    const cup = makeTaperedPrism(0.09, 0.09, 0.065, 0.065, 0.11, flatMat(0xaeb6bf, { metalness: 0.55 }), 8);
    cup.position.set(0, -0.02, 0.08);
    char.weaponSocket.add(cup);
  } else if (type === 'swarmer') {
    const sv = CORE_VARIANTS.swarmer[vIdx];
    attachGearHat(char.hatSocket, sv.beanie ? 'beanie' : 'flat_cap', sv.cap1, sv.cap2);
    const cup = makeTaperedPrism(0.09, 0.09, 0.065, 0.065, 0.11, flatMat(0xaeb6bf, { metalness: 0.55 }), 8);
    cup.position.set(0, -0.02, 0.08);
    char.weaponSocket.add(cup);
  } else if (type === 'hustler') {
    const hv = CORE_VARIANTS.hustler[vIdx];
    buildLowPolyHair(char.hairSocket, vIdx === 2 ? 'curly' : 'short', hv.hair, true);
    attachGearHat(char.hatSocket, 'flat_cap', hv.cap1, hv.cap2);
    char.hatSocket.rotation.y = Math.PI;
    const stub = new THREE.Mesh(sharedGeo('hustlerStub', () => new THREE.BoxGeometry(0.09, 0.02, 0.14)), flatMat(0xf4e9d4));
    stub.position.set(0, 0, 0.08);
    char.weaponSocket.add(stub);
  } else if (type === 'blocker') {
    const bv = CORE_VARIANTS.blocker[vIdx];
    buildLowPolyHair(char.hairSocket, 'buzz', bv.hair, bv.hat !== 'none');
    if (bv.hat === 'flat_cap') {
      attachGearHat(char.hatSocket, 'flat_cap', 0x5c5340, 0x3b352a);
    }
    if (bv.suspenders) {
      attachOuterSash(char.chest, char.chestDims, [0x9e7b3e]);
    }
    const cane = new THREE.Mesh(sharedGeo('blockerCane', () => new THREE.CylinderGeometry(0.024, 0.018, 0.85, 6)), flatMat(bv.cane));
    cane.position.set(0.02, -0.34, 0.08);
    cane.rotation.x = 0.18;
    const handle = new THREE.Mesh(
      sharedGeo('caneHandle', () => {
        const g = new THREE.TorusGeometry(0.05, 0.018, 5, 8, Math.PI);
        g.rotateY(Math.PI / 2);
        return g;
      }),
      flatMat(0x3a2412)
    );
    handle.position.set(0.02, 0.08, 0.04);
    char.weaponSocket.add(cane, handle);
  } else if (type === 'boss_stinky' || type === 'boss_triton') {
    attachGearHat(char.hatSocket, 'flat_cap', 0x5c5340, 0x3b352a);
    if (type === 'boss_stinky') {
      const stink = new THREE.Mesh(
        sharedGeo('stinkRing', () => new THREE.TorusGeometry(0.45, 0.045, 5, 10)),
        flatMat(0x78c934, { emissive: 0x3a7812 })
      );
      stink.rotation.x = Math.PI / 2;
      stink.position.y = 0.2;
      char.chest.add(stink);
      const cup = makeTaperedPrism(0.09, 0.09, 0.065, 0.065, 0.11, flatMat(0xaeb6bf, { metalness: 0.55 }), 8);
      cup.position.set(0, -0.02, 0.08);
      char.weaponSocket.add(cup);
    } else {
      const bucket = makeTaperedPrism(0.18, 0.18, 0.13, 0.13, 0.22, flatMat(0xcfa442, { metalness: 0.6 }), 8);
      bucket.position.set(0.03, -0.14, 0.05);
      char.weaponSocket.add(bucket);
    }
  } else if (type === 'parker' || type === 'boss_serkin' || type === 'boss_flyover_warden') {
    const vestStripe = makeTaperedPrism(char.chestDims.w + 0.02, char.chestDims.d + 0.015, char.chestDims.w - 0.03, char.chestDims.d + 0.01, 0.06, flatMat(0xf4f6f8), 8);
    vestStripe.position.y = 0.12;
    char.chest.add(vestStripe);
    if (type === 'boss_flyover_warden') {
      attachGearHat(char.hatSocket, 'moto_helmet', 0xf0c929, 0xe67e22);
      const cone = makeTaperedPrism(0.05, 0.05, 0.24, 0.24, 0.56, flatMat(0xe65319), 6);
      cone.rotation.x = Math.PI / 2 - 0.2;
      cone.position.set(0, 0.02, 0.28);
      char.weaponSocket.add(cone);
    } else {
      attachGearHat(char.hatSocket, 'flat_cap', 0x2a3c52, 0xc2d92b);
      if (type === 'boss_serkin') {
        const baton = new THREE.Mesh(sharedGeo('marshalBaton', () => new THREE.CylinderGeometry(0.024, 0.024, 0.45, 6)), flatMat(0xe8382c));
        baton.rotation.x = Math.PI / 2 - 0.3;
        baton.position.set(0, 0, 0.22);
        char.weaponSocket.add(baton);
      }
    }
  } else if (type === 'tea_beggar') {
    attachGearHat(char.hatSocket, 'beanie', 0x704224, 0xc9964c);
    const mug = makeTaperedPrism(0.085, 0.085, 0.075, 0.075, 0.12, flatMat(0xf4e9d4), 8);
    mug.position.set(0, -0.02, 0.07);
    char.weaponSocket.add(mug);
  } else if (type === 'bus_driver' || type === 'boss_uom_driver' || type === 'boss_terminus') {
    attachGearHat(
      char.hatSocket,
      'inspector_cap',
      type === 'boss_terminus' ? 0x2f5369 : 0x162436,
      PALETTE.EURO_GOLD
    );
    if (type === 'boss_terminus') {
      attachGearOutfitAndJewelry(
        char.chest,
        char.chestDims,
        { slot: 'outfit', style: 'bomber', primaryColor: 0x2f5369, accentColor: PALETTE.EURO_GOLD },
        undefined,
        PALETTE.EURO_GOLD
      );
      for (const side of ['leftHand', 'rightHand'] as const) {
        const tin = makeTaperedPrism(0.09, 0.09, 0.09, 0.09, 0.14, flatMat(PALETTE.EURO_GOLD, { metalness: 0.65 }), 8);
        tin.position.set(0, -0.04, 0.05);
        char[side].add(tin);
      }
    } else if (type === 'boss_uom_driver') {
      const board = new THREE.Mesh(sharedGeo('uomBoard', () => new THREE.BoxGeometry(0.26, 0.34, 0.03)), flatMat(0xf4e9d4));
      board.position.set(0.03, 0.06, 0.08);
      char.weaponSocket.add(board);
    }
  } else if (type === 'art_student') {
    buildLowPolyHair(char.hairSocket, 'wavy', 0x783824, true);
    attachGearHat(char.hatSocket, 'beret', 0x9b3db8, 0xdfaf39);
    attachGearBackpack(char.chest, char.chestDims, undefined, 0x3b2c40, 0x9b3db8);
    const cam = new THREE.Mesh(sharedGeo('artCam', () => new THREE.BoxGeometry(0.12, 0.08, 0.08)), flatMat(0x1e222b));
    cam.position.set(0, 0, 0.07);
    char.weaponSocket.add(cam);
  } else if (type === 'hustler_street' || type === 'hustler_dealer' || type === 'boss_aldo_kingpin') {
    buildLowPolyHair(char.hairSocket, 'buzz', 0x16181e, true);
    attachGearHat(
      char.hatSocket,
      type === 'boss_aldo_kingpin' ? 'bucket_hat' : 'flat_cap',
      0x1a1e28,
      type === 'hustler_dealer' ? 0xd94f45 : PALETTE.EURO_GOLD
    );
    attachGearOutfitAndJewelry(
      char.chest,
      char.chestDims,
      { slot: 'outfit', style: 'street_jacket', primaryColor: 0x1f2633, accentColor: type === 'hustler_dealer' ? 0xd94f45 : PALETTE.EURO_GOLD },
      { slot: 'jewelry', style: 'gold_chain', primaryColor: PALETTE.EURO_GOLD, accentColor: PALETTE.EURO_GOLD },
      PALETTE.EURO_GOLD
    );
    if (type === 'boss_aldo_kingpin') {
      attachGearGlasses(char.glassesSocket, 'gold_shades', PALETTE.EURO_GOLD, 0x16181e);
    }
  } else if (type === 'paola_local') {
    buildLowPolyHair(char.hairSocket, 'short', 0x261d17, false);
    attachGearOutfitAndJewelry(
      char.chest,
      char.chestDims,
      undefined,
      { slot: 'jewelry', style: 'velvet_sash', primaryColor: PALETTE.DANGER_RED, accentColor: PALETTE.EURO_GOLD },
      PALETTE.EURO_GOLD
    );
  } else if (type === 'mahmuga_regular') {
    attachGearHat(char.hatSocket, 'bandana', 0xa44735, 0xdfaf39);
    char.cigaretteGroup.visible = true;
    const tray = new THREE.Mesh(sharedGeo('friesTray', () => new THREE.BoxGeometry(0.24, 0.04, 0.18)), flatMat(0xd4a45e));
    tray.position.set(0, -0.02, 0.10);
    char.weaponSocket.add(tray);
  } else if (type === 'boss_smoker') {
    attachGearHat(char.hatSocket, 'flat_cap', 0x454a52, 0x6e7378);
    char.cigaretteGroup.visible = true;
  } else if (type === 'boss_two_euro') {
    attachGearHat(char.hatSocket, 'crown', PALETTE.EURO_GOLD, 0x99335c);
    attachGearOutfitAndJewelry(
      char.chest,
      char.chestDims,
      { slot: 'outfit', style: 'bomber', primaryColor: 0x8c294f, accentColor: PALETTE.EURO_GOLD },
      undefined,
      PALETTE.EURO_GOLD
    );
    const coin = new THREE.Mesh(
      sharedGeo('bossCoin', () => {
        const g = new THREE.CylinderGeometry(0.14, 0.14, 0.035, 10);
        g.rotateX(Math.PI / 2);
        return g;
      }),
      flatMat(PALETTE.EURO_GOLD, { metalness: 0.72 })
    );
    coin.position.set(0, 0.02, 0.08);
    char.weaponSocket.add(coin);
  } else if (type === 'boss_kiosk') {
    attachGearHat(char.hatSocket, 'inspector_cap', 0x6b3a5b, 0xf4e9d4);
    attachGearBackpack(char.chest, char.chestDims, 'pastizz_pack', 0xe5b14c, 0xa44735);
  } else if (type === 'boss_mosta_dean') {
    buildLowPolyHair(char.hairSocket, 'curly', 0x1e1b24, false);
    attachGearGlasses(char.glassesSocket, 'oversized', 0x16181e, 0x262d38);
    const pole = new THREE.Mesh(sharedGeo('boomPole', () => new THREE.CylinderGeometry(0.02, 0.02, 0.95, 6)), flatMat(0x2a2f3a));
    pole.rotation.x = Math.PI / 2 - 0.35;
    pole.position.set(0, 0.04, 0.35);
    const mic = new THREE.Mesh(sharedGeo('boomMic', () => new THREE.CylinderGeometry(0.06, 0.06, 0.16, 6)), flatMat(0x525a66));
    mic.rotation.x = Math.PI / 2 - 0.35;
    mic.position.set(0, 0.18, 0.80);
    char.weaponSocket.add(pole, mic);
  } else if (type === 'boss_bouncer_knisja') {
    buildLowPolyHair(char.hairSocket, 'buzz', 0x16181e, false);
    attachGearGlasses(char.glassesSocket, 'knight_shades', 0x16181e, 0x0c0e14);
    attachGearOutfitAndJewelry(
      char.chest,
      char.chestDims,
      { slot: 'outfit', style: 'sindku_suit', primaryColor: 0x1a1e26, accentColor: PALETTE.TERRACOTTA },
      { slot: 'jewelry', style: 'velvet_sash', primaryColor: PALETTE.TERRACOTTA, accentColor: PALETTE.EURO_GOLD },
      PALETTE.EURO_GOLD
    );
    const post = new THREE.Mesh(sharedGeo('ropePost', () => new THREE.CylinderGeometry(0.03, 0.045, 0.88, 8)), flatMat(PALETTE.EURO_GOLD, { metalness: 0.72 }));
    post.rotation.x = Math.PI / 2 - 0.25;
    post.position.set(0, 0.02, 0.34);
    char.weaponSocket.add(post);
  } else if (type === 'boss_sindku') {
    buildLowPolyHair(char.hairSocket, 'short', 0x454952, false);
    attachGearOutfitAndJewelry(
      char.chest,
      char.chestDims,
      { slot: 'outfit', style: 'sindku_suit', primaryColor: 0x233858, accentColor: PALETTE.EURO_GOLD },
      undefined,
      PALETTE.EURO_GOLD
    );
    const cone = makeTaperedPrism(0.11, 0.11, 0.04, 0.04, 0.24, flatMat(0xd94f45), 6);
    cone.rotation.x = Math.PI / 2;
    cone.position.set(0, 0.02, 0.14);
    char.weaponSocket.add(cone);
  } else if (type === 'tm_officer' || type === 'boss_tm_chief') {
    buildLowPolyHair(char.hairSocket, 'buzz', 0x22262e, true);
    attachGearHat(
      char.hatSocket,
      'inspector_cap',
      type === 'boss_tm_chief' ? PALETTE.HARBOUR_BLUE : 0xf2f4f7,
      type === 'boss_tm_chief' ? PALETTE.EURO_GOLD : 0x162436
    );
    attachGearOutfitAndJewelry(
      char.chest,
      char.chestDims,
      undefined,
      {
        slot: 'jewelry',
        style: 'velvet_sash',
        primaryColor: type === 'boss_tm_chief' ? PALETTE.EURO_GOLD : 0xeef533,
        accentColor: 0x1b2d47,
      },
      PALETTE.EURO_GOLD
    );
    if (type === 'boss_tm_chief') {
      attachGearGlasses(char.glassesSocket, 'knight_shades', 0x16181e, PALETTE.EURO_GOLD);
      const clamp = new THREE.Mesh(
        sharedGeo('tmClamp', () => new THREE.CylinderGeometry(0.05, 0.14, 0.42, 8)),
        flatMat(PALETTE.EURO_GOLD, { metalness: 0.55 })
      );
      clamp.rotation.x = Math.PI / 2;
      clamp.position.set(0, 0.02, 0.2);
      char.weaponSocket.add(clamp);
    } else {
      const pad = new THREE.Mesh(sharedGeo('tmPad', () => new THREE.BoxGeometry(0.14, 0.03, 0.20)), flatMat(0x28354a));
      pad.position.set(0, 0, 0.1);
      char.weaponSocket.add(pad);
    }
  } else if (type === 'bus_inspector') {
    buildLowPolyHair(char.hairSocket, 'short', 0x2b221c, true);
    attachGearHat(char.hatSocket, 'inspector_cap', 0x1c7349, 0x39ff88);
    const scanner = new THREE.Mesh(sharedGeo('tallinjaScanner', () => new THREE.BoxGeometry(0.08, 0.04, 0.16)), flatMat(0x16202a));
    scanner.position.set(0, 0.01, 0.08);
    char.weaponSocket.add(scanner);
  }

  if (def.isBoss) {
    const ring = new THREE.Mesh(
      sharedGeo('bossRing', () => new THREE.RingGeometry(0.62, 0.76, 16)),
      sharedBasicMat(def.accentColor, true)
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    char.root.add(ring);
    char.ringMesh = ring;
  }

  animateStylizedCharacter(char, 'idle', 0);
  if (!char.hairSocket.children.length) {
    buildLowPolyHair(char.hairSocket, 'buzz', hairColor, char.hatSocket.children.length > 0);
  }
  return char;
}

// ============================================================================
// PUBLIC FACTORY 3: SUNGLASSES VENDOR NPC
// ============================================================================

export function createStylizedVendor(): StylizedRiggedCharacter {
  const char = buildRigSkeleton('male', {
    skin: 0x4a2c1a,
    shirt: PALETTE.EURO_GOLD,
    shirtAccent: PALETTE.WARM_CREAM,
    pants: 0x263242,
    shoe: 0x1a1e26,
    facialHair: 'moustache',
    hairColor: 0x1a1512,
  });
  buildLowPolyHair(char.hairSocket, 'short', 0x1a1512, true);
  attachGearHat(char.hatSocket, 'straw_hat', 0xe5c485, PALETTE.TERRACOTTA);
  attachGearGlasses(char.glassesSocket, 'gold_shades', PALETTE.EURO_GOLD, 0x12151a);
  attachGearOutfitAndJewelry(
    char.chest,
    char.chestDims,
    undefined,
    { slot: 'jewelry', style: 'gold_chain', primaryColor: PALETTE.EURO_GOLD, accentColor: PALETTE.EURO_GOLD },
    PALETTE.EURO_GOLD
  );

  const tray = new THREE.Mesh(sharedGeo('vndTray', () => new THREE.BoxGeometry(0.56, 0.04, 0.34)), flatMat(0x6b4122));
  tray.position.set(0, 0.04, 0.32);
  const cloth = new THREE.Mesh(sharedGeo('vndCloth', () => new THREE.BoxGeometry(0.50, 0.02, 0.28)), flatMat(0x1f3652));
  cloth.position.set(0, 0.065, 0.32);
  char.chest.add(tray, cloth);
  const shadeColors = [0xffd94a, 0x34d6c4, 0xff5e57, 0x11151c, 0xc97cff, 0x57b8ff];
  const pairGeo = sharedGeo('vndPair', () => new THREE.BoxGeometry(0.12, 0.028, 0.07));
  for (let i = 0; i < 6; i++) {
    const col = (i % 3) - 1;
    const row = Math.floor(i / 3) - 0.5;
    const pair = new THREE.Mesh(pairGeo, flatMat(shadeColors[i], { metalness: 0.4 }));
    pair.position.set(col * 0.16, 0.085, 0.32 + row * 0.11);
    char.chest.add(pair);
  }

  animateStylizedCharacter(char, 'idle', 0);
  return char;
}

export function createStylizedFlowerSeller(): StylizedRiggedCharacter {
  const char = buildRigSkeleton('male', {
    skin: 0xd9b38c,
    shirt: 0x1e2530,
    shirtAccent: 0xf4efe6,
    pants: 0x1a202b,
    shoe: 0x111419,
    facialHair: 'moustache',
    hairColor: 0xc9cdd4,
  });
  buildLowPolyHair(char.hairSocket, 'short', 0xc9cdd4, true);
  attachGearHat(char.hatSocket, 'flat_cap', 0x3b3d44, 0x1e2026);

  const tie = new THREE.Mesh(
    sharedGeo('fsTie', () => new THREE.BoxGeometry(0.06, 0.24, 0.03)),
    flatMat(0x8c1d30, { roughness: 0.55 })
  );
  tie.position.set(0, 0.07, 0.145);
  char.chest.add(tie);

  const bouquet = new THREE.Group();
  bouquet.position.set(0.14, 0.05, 0.3);
  bouquet.rotation.x = 0.28;
  const coneWrap = new THREE.Mesh(
    sharedGeo('fsWrap', () => new THREE.ConeGeometry(0.13, 0.28, 8)),
    flatMat(0xf4efe6, { roughness: 0.78 })
  );
  coneWrap.rotation.x = Math.PI;
  bouquet.add(coneWrap);

  const stemMat = flatMat(0x2d6b38, { roughness: 0.75 });
  const budMat = flatMat(0xe62943, { emissive: 0x450610, roughness: 0.45 });
  const stemGeo = sharedGeo('fsStem', () => new THREE.CylinderGeometry(0.012, 0.012, 0.2, 6));
  const budGeo = sharedGeo('fsBud', () => new THREE.SphereGeometry(0.05, 8, 7));
  const offsets: [number, number][] = [
    [0, 0],
    [-0.06, 0.04],
    [0.06, 0.04],
    [-0.04, -0.05],
    [0.05, -0.04],
  ];
  for (const [ox, oz] of offsets) {
    const stem = new THREE.Mesh(stemGeo, stemMat);
    stem.position.set(ox, 0.14, oz);
    const bud = new THREE.Mesh(budGeo, budMat);
    bud.position.set(ox, 0.25, oz);
    bouquet.add(stem, bud);
  }
  char.chest.add(bouquet);

  animateStylizedCharacter(char, 'idle', 0);
  return char;
}

// ============================================================================
// ARTICULATED ANIMATION CONTROLLER (IDLE, WALK, RUN, ATTACK, SKATE, SMOKE, DOWNED)
// ============================================================================

export function animateStylizedCharacter(
  char: StylizedRiggedCharacter,
  anim: CharacterAnimState,
  t: number
): void {
  char.hips.position.set(0, char.baseHipY, 0);
  char.hips.rotation.set(0, 0, 0);
  char.pelvis.rotation.set(0, 0, 0);
  char.torso.rotation.set(0, 0, 0);
  char.chest.rotation.set(0, 0, 0);
  char.head.rotation.set(0, 0, 0);

  char.leftShoulder.rotation.set(0, 0, 0);
  char.rightShoulder.rotation.set(0, 0, 0);
  char.leftUpperArm.rotation.set(0, 0, 0);
  char.rightUpperArm.rotation.set(0, 0, 0);
  char.leftElbow.rotation.set(0, 0, 0);
  char.rightElbow.rotation.set(0, 0, 0);

  char.leftHip.rotation.set(0, 0, 0);
  char.rightHip.rotation.set(0, 0, 0);
  char.leftThigh.rotation.set(0, 0, 0);
  char.rightThigh.rotation.set(0, 0, 0);
  char.leftKnee.rotation.set(0, 0, 0);
  char.rightKnee.rotation.set(0, 0, 0);
  char.leftFoot.rotation.set(0, 0, 0);
  char.rightFoot.rotation.set(0, 0, 0);

  char.skateboardGroup.visible = anim === 'skateboard';
  char.scooterGroup.visible = anim === 'scooter';
  if (char.cigEmber) {
    char.cigEmber.scale.setScalar(1 + Math.sin(t * 9) * 0.3);
  }

  if (anim === 'idle') {
    const breath = Math.sin(t * 2.4);
    char.hips.position.y = char.baseHipY + breath * 0.012;
    char.chest.rotation.x = breath * 0.025;
    char.head.rotation.y = Math.sin(t * 0.9) * 0.14;
    char.head.rotation.x = Math.sin(t * 1.4) * 0.04;
    char.leftUpperArm.rotation.z = -0.11 - breath * 0.02;
    char.rightUpperArm.rotation.z = 0.11 + breath * 0.02;
    char.leftElbow.rotation.x = -0.18;
    char.rightElbow.rotation.x = -0.22;
    return;
  }

  if (anim === 'walk' || anim === 'smoking') {
    const phase = t * 7.5;
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    char.hips.position.y = char.baseHipY + Math.abs(s) * 0.045;
    char.hips.rotation.y = s * 0.06;
    char.torso.rotation.y = -s * 0.12;
    char.torso.rotation.x = 0.06;
    char.head.rotation.x = -0.04;

    char.leftThigh.rotation.x = s * 0.56;
    char.rightThigh.rotation.x = -s * 0.56;
    char.leftKnee.rotation.x = Math.max(0.06, -c * 0.52 + 0.18);
    char.rightKnee.rotation.x = Math.max(0.06, c * 0.52 + 0.18);
    char.leftFoot.rotation.x = -s * 0.22;
    char.rightFoot.rotation.x = s * 0.22;

    char.leftUpperArm.rotation.z = -0.12;
    char.rightUpperArm.rotation.z = 0.12;
    char.leftUpperArm.rotation.x = -s * 0.48;
    char.leftElbow.rotation.x = -0.25 - Math.max(0, s) * 0.35;

    if (anim === 'smoking') {
      char.cigaretteGroup.visible = true;
      const puff = Math.max(0, Math.sin(t * 2.2));
      char.rightUpperArm.rotation.x = -0.45 - puff * 0.65;
      char.rightUpperArm.rotation.z = 0.18 - puff * 0.22;
      char.rightElbow.rotation.x = -0.75 - puff * 0.7;
      char.head.rotation.x = -0.08 + puff * 0.12;
    } else {
      char.rightUpperArm.rotation.x = s * 0.42;
      char.rightElbow.rotation.x = -0.30 - Math.max(0, -s) * 0.32;
    }
    return;
  }

  if (anim === 'run') {
    const phase = t * 12.0;
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    char.hips.position.y = char.baseHipY + Math.abs(s) * 0.085;
    char.hips.rotation.y = s * 0.10;
    char.torso.rotation.y = -s * 0.20;
    char.torso.rotation.x = 0.22;
    char.chest.rotation.x = 0.08;
    char.head.rotation.x = -0.20;

    char.leftThigh.rotation.x = s * 0.85;
    char.rightThigh.rotation.x = -s * 0.85;
    char.leftKnee.rotation.x = Math.max(0.12, -c * 0.85 + 0.35);
    char.rightKnee.rotation.x = Math.max(0.12, c * 0.85 + 0.35);
    char.leftFoot.rotation.x = -s * 0.3;
    char.rightFoot.rotation.x = s * 0.3;

    char.leftUpperArm.rotation.z = -0.18;
    char.rightUpperArm.rotation.z = 0.18;
    char.leftUpperArm.rotation.x = -s * 0.78;
    char.rightUpperArm.rotation.x = s * 0.72;
    char.leftElbow.rotation.x = -1.15;
    char.rightElbow.rotation.x = -1.15;
    return;
  }

  if (anim === 'attack') {
    const cycle = (t * 2.2) % 1;
    let swing = 0;
    let twist = 0;
    if (cycle < 0.35) {
      const k = cycle / 0.35;
      swing = k * 0.9;
      twist = k * -0.45;
    } else if (cycle < 0.6) {
      const k = (cycle - 0.35) / 0.25;
      swing = 0.9 - k * 2.3;
      twist = -0.45 + k * 0.95;
    } else {
      const k = (cycle - 0.6) / 0.4;
      swing = -1.4 * (1 - k);
      twist = 0.5 * (1 - k);
    }
    char.torso.rotation.y = twist;
    char.torso.rotation.x = 0.14;
    char.rightUpperArm.rotation.x = -0.4 + swing;
    char.rightUpperArm.rotation.z = 0.25;
    char.rightElbow.rotation.x = -0.55;
    char.leftUpperArm.rotation.x = 0.35;
    char.leftUpperArm.rotation.z = -0.25;
    char.leftElbow.rotation.x = -0.6;
    char.leftThigh.rotation.x = -0.32;
    char.leftKnee.rotation.x = 0.42;
    char.rightThigh.rotation.x = 0.28;
    char.hips.position.y = char.baseHipY - 0.06;
    return;
  }

  if (anim === 'skateboard') {
    const carve = Math.sin(t * 5.2) * 0.14;
    char.hips.position.y = char.baseHipY + 0.11 + Math.abs(carve) * 0.12;
    char.hips.rotation.set(0.08, 0.72, carve);
    char.leftThigh.rotation.x = -0.28;
    char.leftKnee.rotation.x = 0.45;
    char.rightThigh.rotation.x = 0.26;
    char.rightKnee.rotation.x = 0.32;
    char.leftUpperArm.rotation.z = -0.78 - carve * 0.4;
    char.rightUpperArm.rotation.z = 0.78 - carve * 0.4;
    char.leftElbow.rotation.x = -0.22;
    char.rightElbow.rotation.x = -0.22;
    char.head.rotation.y = -0.52;
    for (const w of char.skateboardWheels) {
      w.rotation.x = t * 14;
    }
    return;
  }

  if (anim === 'scooter') {
    const lean = Math.sin(t * 7.5) * 0.05;
    char.hips.position.y = char.baseHipY + 0.12;
    char.hips.rotation.set(0.10, 0, lean);
    char.torso.rotation.x = 0.14;
    char.head.rotation.x = -0.06;
    char.leftThigh.rotation.x = -0.14;
    char.rightThigh.rotation.x = 0.22;
    char.leftKnee.rotation.x = 0.22;
    char.rightKnee.rotation.x = 0.30;
    char.leftUpperArm.rotation.set(-0.78, 0.1, -0.18);
    char.rightUpperArm.rotation.set(-0.78, -0.1, 0.18);
    char.leftElbow.rotation.x = -0.25;
    char.rightElbow.rotation.x = -0.25;
    return;
  }

  // downed
  char.hips.position.y = 0.18;
  char.hips.rotation.x = 1.38;
  char.torso.rotation.x = 0.18;
  char.head.rotation.x = -0.4;
  char.leftUpperArm.rotation.z = -0.65;
  char.rightUpperArm.rotation.z = 0.65;
  char.leftKnee.rotation.x = 0.35;
  char.rightKnee.rotation.x = 0.22;
}
