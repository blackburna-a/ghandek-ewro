import * as THREE from 'three';
import type {
  BeggarType,
  CharacterVisualHandle,
  ClassCustomisation,
  ClassId,
  CosmeticVisualSpec,
  EquipSlot,
  FaceStyleId,
  FacialHairId,
  HairStyleId,
} from '../types';
import { STUDENT_CLASSES } from '../data/config';
import { AssetRegistry } from '../assets/AssetRegistry';
import { createStylizedMaterial, disposeObject3D, PALETTE } from '../data/artDirection';
import { createDefaultClassCustomisation, GEAR_CATALOG } from '../data/items';
import { getWornFabricTexture } from '../utils/textures';

// ============================================================================
// GPU MEMORY POOL (Shared Geometries & Static Materials)
// ============================================================================

const sharedGeoCache = new Map<string, THREE.BufferGeometry>();
const sharedMatCache = new Map<string, THREE.MeshStandardMaterial>();
const sharedBasicMatCache = new Map<string, THREE.MeshBasicMaterial>();

let experimentalCharacterModels = false;

export function setExperimentalCharacterModelsEnabled(enabled: boolean): void {
  experimentalCharacterModels = enabled;
}

export function isExperimentalCharacterModelsEnabled(): boolean {
  return experimentalCharacterModels;
}

function sharedGeo<T extends THREE.BufferGeometry>(key: string, factory: () => T): T {
  const existing = sharedGeoCache.get(key);
  if (existing) return existing as T;
  const geo = factory();
  geo.userData.shared = true;
  sharedGeoCache.set(key, geo);
  return geo;
}

function sharedMat(
  key: string,
  factory: () => THREE.MeshStandardMaterial
): THREE.MeshStandardMaterial {
  const existing = sharedMatCache.get(key);
  if (existing) return existing;
  const mat = factory();
  mat.userData.shared = true;
  sharedMatCache.set(key, mat);
  return mat;
}

function sharedBasicMat(
  key: string,
  factory: () => THREE.MeshBasicMaterial
): THREE.MeshBasicMaterial {
  const existing = sharedBasicMatCache.get(key);
  if (existing) return existing;
  const mat = factory();
  mat.userData.shared = true;
  sharedBasicMatCache.set(key, mat);
  return mat;
}

function getStdMat(
  color: number,
  options: {
    roughness?: number;
    metalness?: number;
    emissive?: number;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
  } = {}
): THREE.MeshStandardMaterial {
  const r = options.roughness ?? 0.72;
  const m = options.metalness ?? 0.06;
  const e = options.emissive ?? 0;
  const ei = options.emissiveIntensity ?? (e !== 0 ? 1 : 0);
  const t = options.transparent ? 1 : 0;
  const o = options.opacity ?? 1;
  const s = options.side ?? THREE.FrontSide;
  const key = `std:${color.toString(16)}:${r}:${m}:${e.toString(16)}:${ei}:${t}:${o}:${s}`;
  return sharedMat(key, () =>
    createStylizedMaterial({
      color,
      roughness: r,
      metalness: m,
      emissive: e,
      emissiveIntensity: ei,
      transparent: options.transparent,
      opacity: options.opacity,
      side: s,
      flatShading: false,
      shared: true,
    })
  );
}

/**
 * Per-instance flashable material (not tagged shared; disposed by disposeCharacterVisual).
 * Note: emissiveIntensity defaults to 1 so hit-flash `emissive.setHex(0xffffff)` works cleanly.
 */
function createFlashMat(
  color: number,
  options: {
    map?: THREE.Texture | null;
    roughness?: number;
    metalness?: number;
    emissive?: number;
  } = {}
): THREE.MeshStandardMaterial {
  return createStylizedMaterial({
    color,
    map: options.map ?? null,
    roughness: options.roughness ?? 0.72,
    metalness: options.metalness ?? 0.05,
    emissive: options.emissive ?? 0x000000,
    emissiveIntensity: 1,
    flatShading: false,
    shared: false,
  });
}

function isMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.innerWidth <= 920) return true;
  if (typeof window.matchMedia === 'function') {
    try {
      return window.matchMedia('(pointer: coarse)').matches;
    } catch {
      return false;
    }
  }
  return false;
}

/** Safely dispose non-shared per-character materials when an entity is removed. */
export function disposeCharacterVisual(visual: CharacterVisualHandle): void {
  if (!visual?.root) return;
  disposeObject3D(visual.root);
}

// ============================================================================
// EQUIPMENT RESOLUTION (Dual Layer: Cosmetic Override -> Stat Equipment)
// ============================================================================

const EQUIP_SLOTS: readonly EquipSlot[] = [
  'hat',
  'glasses',
  'outfit',
  'backpack',
  'footwear',
  'jewelry',
];

function resolveEffectiveGearSpecs(
  customisation?: ClassCustomisation
): Partial<Record<EquipSlot, CosmeticVisualSpec>> {
  const result: Partial<Record<EquipSlot, CosmeticVisualSpec>> = {};
  if (!customisation) return result;
  for (const slot of EQUIP_SLOTS) {
    const cosmeticId: string | undefined = customisation.cosmeticEquipment?.[slot];
    const statId: string | undefined = customisation.statEquipment?.[slot];
    const gearId = cosmeticId || statId;
    if (gearId) {
      const visual = GEAR_CATALOG[gearId]?.visual;
      if (visual) {
        result[slot] = visual;
      }
    }
  }
  return result;
}

/** Returns the active visual style name per equipment slot (cosmetic overrides stat gear). */
export function resolveEffectiveGearVisuals(
  customisation?: ClassCustomisation
): Partial<Record<EquipSlot, string>> {
  const specs = resolveEffectiveGearSpecs(customisation);
  const result: Partial<Record<EquipSlot, string>> = {};
  for (const slot of EQUIP_SLOTS) {
    if (specs[slot]) {
      result[slot] = specs[slot]!.style;
    }
  }
  return result;
}

// ============================================================================
// SHARED ORGANIC GEOMETRY & BUILDER HELPERS
// ============================================================================

function makeMesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  castShadow = false
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = castShadow;
  return mesh;
}

function addGroundShadow(root: THREE.Group, radius: number, opacity = 0.27): void {
  const shadow = new THREE.Mesh(
    sharedGeo(`shadow:${radius.toFixed(2)}`, () => new THREE.CircleGeometry(radius, 20)),
    sharedBasicMat(`shadowMat:${opacity.toFixed(2)}`, () => {
      const m = new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity,
        depthWrite: false,
      });
      return m;
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);
}

interface FaceOptions {
  skinMat: THREE.MeshStandardMaterial;
  skinToneHex: number;
  faceStyle?: FaceStyleId;
  facialHair?: FacialHairId;
  facialHairColor?: number;
  irisColor?: number;
  hasBlush?: boolean;
  allowShadow: boolean;
  headScaleX?: number;
}

/**
 * Builds an expressive rounded Mediterranean Mayhem head with whites, iris/pupils,
 * specular eye glint, arched brows, rounded nose, blush, mouth, and facial hair.
 */
function buildOrganicHead(headGroup: THREE.Group, opts: FaceOptions): void {
  const hsx = opts.headScaleX ?? 1.02;
  const head = makeMesh(
    sharedGeo('headSphere:0.25', () => new THREE.SphereGeometry(0.25, 18, 16)),
    opts.skinMat,
    opts.allowShadow
  );
  head.scale.set(hsx, 1.0, 0.96);
  headGroup.add(head);

  // Rounded ears
  const earGeo = sharedGeo('ear:0.052', () => new THREE.SphereGeometry(0.052, 8, 8));
  for (const sx of [-1, 1]) {
    const ear = makeMesh(earGeo, opts.skinMat);
    ear.scale.set(0.65, 1.05, 0.78);
    ear.position.set(sx * 0.245 * hsx, -0.01, -0.01);
    headGroup.add(ear);
  }

  // Expressive Eyes (white sclera + iris + dark pupil + tiny glint)
  const whiteMat = getStdMat(0xfdfbf7, { roughness: 0.35, metalness: 0 });
  const irisMat = getStdMat(opts.irisColor ?? 0x422d1e, { roughness: 0.38 });
  const pupilMat = getStdMat(0x16171d, { roughness: 0.25 });
  const glintMat = sharedBasicMat('eyeGlint', () => new THREE.MeshBasicMaterial({ color: 0xffffff }));

  const scleraGeo = sharedGeo('eyeSclera', () => new THREE.SphereGeometry(0.048, 10, 10));
  const irisGeo = sharedGeo('eyeIris', () => new THREE.SphereGeometry(0.032, 8, 8));
  const pupilGeo = sharedGeo('eyePupil', () => new THREE.SphereGeometry(0.02, 8, 8));
  const glintGeo = sharedGeo('eyeGlint', () => new THREE.SphereGeometry(0.009, 6, 6));

  for (const sx of [-1, 1]) {
    const ex = sx * 0.088;
    const ey = 0.026;
    const sclera = makeMesh(scleraGeo, whiteMat);
    sclera.scale.set(0.95, 1.12, 0.52);
    sclera.position.set(ex, ey, 0.214);

    const iris = makeMesh(irisGeo, irisMat);
    iris.scale.set(1, 1.08, 0.5);
    iris.position.set(ex, ey, 0.232);

    const pupil = makeMesh(pupilGeo, pupilMat);
    pupil.scale.set(1, 1, 0.45);
    pupil.position.set(ex, ey, 0.241);

    const glint = makeMesh(glintGeo, glintMat);
    glint.position.set(ex - 0.011, ey + 0.014, 0.247);

    headGroup.add(sclera, iris, pupil, glint);
  }

  // Arched Eyebrows
  const browColor = opts.facialHairColor ?? 0x261d17;
  const browMat = getStdMat(browColor, { roughness: 0.78 });
  const browGeo = sharedGeo('eyebrow', () => new THREE.CapsuleGeometry(0.013, 0.056, 4, 8));
  const faceStyle = opts.faceStyle ?? 'determined';

  for (const sx of [-1, 1]) {
    const brow = makeMesh(browGeo, browMat);
    brow.position.set(sx * 0.09, faceStyle === 'happy' ? 0.092 : 0.084, 0.228);
    if (faceStyle === 'determined') {
      brow.rotation.z = sx === -1 ? Math.PI / 2 - 0.22 : Math.PI / 2 + 0.22;
    } else if (faceStyle === 'happy') {
      brow.rotation.z = sx === -1 ? Math.PI / 2 + 0.14 : Math.PI / 2 - 0.14;
    } else if (faceStyle === 'cheeky') {
      brow.rotation.z = sx === -1 ? Math.PI / 2 + 0.18 : Math.PI / 2 - 0.08;
      if (sx === -1) brow.position.y += 0.014;
    } else {
      brow.rotation.z = Math.PI / 2;
    }
    headGroup.add(brow);
  }

  // Little rounded button nose (slightly warmer/darker than skin)
  const noseTint = new THREE.Color(opts.skinToneHex).offsetHSL(0, 0.06, -0.07).getHex();
  const noseMat = getStdMat(noseTint, { roughness: 0.65 });
  const nose = makeMesh(
    sharedGeo('noseSphere', () => new THREE.SphereGeometry(0.036, 10, 8)),
    noseMat
  );
  nose.scale.set(1.05, 0.85, 1.12);
  nose.position.set(0, -0.02, 0.244);
  headGroup.add(nose);

  // Cheek blush (subtle Mediterranean warmth)
  if (opts.hasBlush !== false) {
    const blushColor = new THREE.Color(opts.skinToneHex).lerp(new THREE.Color(0xe86b5f), 0.36).getHex();
    const blushMat = getStdMat(blushColor, { roughness: 0.75 });
    const blushGeo = sharedGeo('cheekBlush', () => new THREE.SphereGeometry(0.034, 8, 8));
    for (const sx of [-1, 1]) {
      const blush = makeMesh(blushGeo, blushMat);
      blush.scale.set(1.3, 0.72, 0.38);
      blush.position.set(sx * 0.142, -0.048, 0.195);
      headGroup.add(blush);
    }
  }

  // Expressive Mouth
  const mouthMat = getStdMat(0x542826, { roughness: 0.6 });
  if (faceStyle === 'happy') {
    const smile = makeMesh(
      sharedGeo('smileArc', () => new THREE.TorusGeometry(0.046, 0.012, 6, 10, Math.PI * 0.85)),
      mouthMat
    );
    smile.position.set(0, -0.082, 0.222);
    smile.rotation.z = Math.PI * 1.075;
    headGroup.add(smile);
  } else if (faceStyle === 'cheeky') {
    const smirk = makeMesh(
      sharedGeo('smirkArc', () => new THREE.TorusGeometry(0.042, 0.011, 6, 10, Math.PI * 0.7)),
      mouthMat
    );
    smirk.position.set(0.016, -0.088, 0.222);
    smirk.rotation.z = Math.PI * 1.15;
    headGroup.add(smirk);
  } else if (faceStyle === 'cool') {
    const line = makeMesh(
      sharedGeo('mouthLine', () => new THREE.CapsuleGeometry(0.009, 0.056, 4, 8)),
      mouthMat
    );
    line.rotation.z = Math.PI / 2 + 0.08;
    line.position.set(0.006, -0.095, 0.226);
    headGroup.add(line);
  } else {
    const line = makeMesh(
      sharedGeo('mouthLine', () => new THREE.CapsuleGeometry(0.009, 0.056, 4, 8)),
      mouthMat
    );
    line.rotation.z = Math.PI / 2;
    line.position.set(0, -0.095, 0.226);
    headGroup.add(line);
  }

  // Facial Hair
  const fh = opts.facialHair ?? 'none';
  if (fh !== 'none') {
    const fhMat = getStdMat(opts.facialHairColor ?? 0x261d17, { roughness: 0.82 });
    if (fh === 'stubble') {
      const stubbleColor = new THREE.Color(opts.skinToneHex).lerp(new THREE.Color(0x1f1916), 0.35).getHex();
      const stubble = makeMesh(
        sharedGeo(
          'stubbleJaw',
          () => new THREE.SphereGeometry(0.248, 14, 10, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.42)
        ),
        getStdMat(stubbleColor, { roughness: 0.88 })
      );
      stubble.scale.set(1.01, 0.99, 0.97);
      headGroup.add(stubble);
    }
    if (fh === 'moustache' || fh === 'full_beard') {
      const stacheGeo = sharedGeo('stacheHalf', () => new THREE.CapsuleGeometry(0.02, 0.044, 4, 8));
      for (const sx of [-1, 1]) {
        const stache = makeMesh(stacheGeo, fhMat);
        stache.position.set(sx * 0.036, -0.062, 0.236);
        stache.rotation.z = sx === -1 ? Math.PI / 2 + 0.24 : Math.PI / 2 - 0.24;
        headGroup.add(stache);
      }
    }
    if (fh === 'full_beard') {
      const beard = makeMesh(
        sharedGeo(
          'fullBeard',
          () => new THREE.SphereGeometry(0.242, 14, 10, -Math.PI * 0.15, Math.PI * 1.3, Math.PI * 0.54, Math.PI * 0.46)
        ),
        fhMat
      );
      beard.rotation.y = -Math.PI * 0.5;
      beard.scale.set(1.02, 1.02, 1.02);
      beard.position.set(0, -0.015, 0.01);
      const chin = makeMesh(
        sharedGeo('beardChin', () => new THREE.SphereGeometry(0.095, 10, 8)),
        fhMat
      );
      chin.scale.set(1.25, 0.9, 0.95);
      chin.position.set(0, -0.175, 0.12);
      headGroup.add(beard, chin);
    }
  }
}

function buildHairMesh(
  headGroup: THREE.Group,
  style: HairStyleId,
  hairColor: number,
  allowShadow: boolean,
  hasFullHat = false
): void {
  const hairMat = getStdMat(hairColor, { roughness: 0.78 });

  // Base skullcap dome shared by most styles
  const cap = makeMesh(
    sharedGeo(
      'hairCapBase',
      () => new THREE.SphereGeometry(0.262, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.54)
    ),
    hairMat,
    allowShadow
  );
  cap.rotation.x = -0.22;
  headGroup.add(cap);

  if (style === 'buzz') {
    cap.scale.set(0.99, 0.98, 0.99);
    return;
  }

  if (style === 'short') {
    if (!hasFullHat) {
      const tuftGeo = sharedGeo('hairTuft', () => new THREE.SphereGeometry(0.072, 8, 8));
      for (const [tx, ty, tz, sx] of [
        [-0.08, 0.19, 0.14, 1.2],
        [0.04, 0.2, 0.15, 1.3],
        [0.14, 0.16, 0.08, 1.0],
      ] as const) {
        const tuft = makeMesh(tuftGeo, hairMat);
        tuft.scale.set(sx, 0.75, 0.9);
        tuft.position.set(tx, ty, tz);
        headGroup.add(tuft);
      }
    }
    return;
  }

  if (style === 'curly') {
    const puffGeo = sharedGeo('curlPuff', () => new THREE.SphereGeometry(0.076, 8, 8));
    const offsets: Array<[number, number, number]> = hasFullHat
      ? [
          [-0.18, 0.08, 0.08],
          [0.18, 0.08, 0.08],
          [-0.16, 0.05, -0.12],
          [0.16, 0.05, -0.12],
          [0, 0.02, -0.22],
        ]
      : [
          [0, 0.24, 0.05],
          [-0.12, 0.21, 0.1],
          [0.12, 0.21, 0.1],
          [-0.19, 0.14, 0.04],
          [0.19, 0.14, 0.04],
          [-0.15, 0.17, -0.11],
          [0.15, 0.17, -0.11],
          [0, 0.21, -0.14],
          [0, 0.11, -0.22],
        ];
    for (const [cx, cy, cz] of offsets) {
      const puff = makeMesh(puffGeo, hairMat, allowShadow);
      puff.position.set(cx, cy, cz);
      headGroup.add(puff);
    }
    return;
  }

  if (style === 'ponytail') {
    const tie = makeMesh(
      sharedGeo('hairTie', () => new THREE.TorusGeometry(0.055, 0.016, 6, 12)),
      getStdMat(PALETTE.TERRACOTTA, { roughness: 0.65 })
    );
    tie.position.set(0, 0.08, -0.25);
    const tail = makeMesh(
      sharedGeo('ponytailLock', () => new THREE.CapsuleGeometry(0.062, 0.2, 6, 10)),
      hairMat,
      allowShadow
    );
    tail.position.set(0, -0.02, -0.32);
    tail.rotation.x = 0.36;
    headGroup.add(tie, tail);
    return;
  }

  if (style === 'mohawk') {
    if (!hasFullHat) {
      const finGeo = sharedGeo('mohawkFin', () => new THREE.CapsuleGeometry(0.048, 0.1, 6, 10));
      for (const [fy, fz, rx] of [
        [0.26, 0.12, 0.3],
        [0.29, 0.01, 0.05],
        [0.27, -0.1, -0.2],
        [0.18, -0.21, -0.55],
      ] as const) {
        const fin = makeMesh(finGeo, hairMat, allowShadow);
        fin.position.set(0, fy, fz);
        fin.rotation.x = rx;
        headGroup.add(fin);
      }
    }
    return;
  }

  if (style === 'afro') {
    const scale = hasFullHat ? 0.78 : 1.0;
    const afro = makeMesh(
      sharedGeo('afroCloud', () => new THREE.SphereGeometry(0.315, 16, 14)),
      hairMat,
      allowShadow
    );
    afro.scale.set(1.06 * scale, 0.98 * scale, 1.04 * scale);
    afro.position.set(0, hasFullHat ? 0.06 : 0.1, -0.04);
    headGroup.add(afro);
    return;
  }

  if (style === 'wavy') {
    const lockGeo = sharedGeo('wavyLock', () => new THREE.CapsuleGeometry(0.055, 0.16, 6, 10));
    for (const sx of [-1, 1]) {
      const sideLock = makeMesh(lockGeo, hairMat, allowShadow);
      sideLock.position.set(sx * 0.21, 0.01, -0.03);
      sideLock.rotation.z = sx * -0.18;
      headGroup.add(sideLock);
    }
    const backWave = makeMesh(
      sharedGeo('wavyBack', () => new THREE.CapsuleGeometry(0.14, 0.12, 6, 12)),
      hairMat,
      allowShadow
    );
    backWave.scale.set(1.25, 1, 0.65);
    backWave.position.set(0, -0.01, -0.19);
    headGroup.add(backWave);
  }
}

function buildHatAccessory(
  headGroup: THREE.Group,
  style: string,
  primaryColor: number,
  accentColor: number,
  allowShadow: boolean
): void {
  const priMat = getStdMat(primaryColor, { roughness: 0.76 });
  const accMat = getStdMat(accentColor, { roughness: 0.62 });

  if (style === 'flat_cap') {
    const crown = makeMesh(
      sharedGeo('flatCapCrown', () => new THREE.SphereGeometry(0.268, 16, 12)),
      priMat,
      allowShadow
    );
    crown.scale.set(1.04, 0.44, 1.14);
    crown.position.set(0, 0.21, 0.02);
    const visor = makeMesh(
      sharedGeo(
        'flatCapVisor',
        () => new THREE.CylinderGeometry(0.23, 0.23, 0.032, 12, 1, false, -0.95, 1.9)
      ),
      accMat
    );
    visor.position.set(0, 0.145, 0.13);
    const button = makeMesh(
      sharedGeo('capBtn', () => new THREE.SphereGeometry(0.024, 6, 6)),
      accMat
    );
    button.position.set(0, 0.32, 0.01);
    headGroup.add(crown, visor, button);
    return;
  }

  if (style === 'bucket_hat') {
    const crown = makeMesh(
      sharedGeo('bucketCrown', () => new THREE.CylinderGeometry(0.22, 0.26, 0.16, 16)),
      priMat,
      allowShadow
    );
    crown.position.set(0, 0.24, 0);
    const topCap = makeMesh(
      sharedGeo('bucketTop', () => new THREE.SphereGeometry(0.22, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.35)),
      priMat
    );
    topCap.scale.set(1, 0.35, 1);
    topCap.position.set(0, 0.28, 0);
    const ribbon = makeMesh(
      sharedGeo('bucketBand', () => new THREE.CylinderGeometry(0.264, 0.266, 0.045, 16)),
      accMat
    );
    ribbon.position.set(0, 0.18, 0);
    const brim = makeMesh(
      sharedGeo('bucketBrim', () => new THREE.CylinderGeometry(0.26, 0.38, 0.09, 18)),
      priMat,
      allowShadow
    );
    brim.position.set(0, 0.14, 0);
    headGroup.add(crown, topCap, ribbon, brim);
    return;
  }

  if (style === 'bandana') {
    const wrap = makeMesh(
      sharedGeo('bandanaWrap', () => new THREE.CylinderGeometry(0.266, 0.262, 0.11, 16)),
      priMat,
      allowShadow
    );
    wrap.position.set(0, 0.125, 0);
    wrap.rotation.x = -0.1;
    const stripe = makeMesh(
      sharedGeo('bandanaStripe', () => new THREE.TorusGeometry(0.264, 0.014, 6, 16)),
      accMat
    );
    stripe.rotation.x = Math.PI / 2 - 0.1;
    stripe.position.set(0, 0.125, 0);
    const knot = makeMesh(
      sharedGeo('bandanaKnot', () => new THREE.SphereGeometry(0.046, 8, 8)),
      priMat
    );
    knot.position.set(0, 0.1, -0.27);
    const tailGeo = sharedGeo('bandanaTail', () => new THREE.CapsuleGeometry(0.024, 0.13, 4, 8));
    for (const sx of [-1, 1]) {
      const tail = makeMesh(tailGeo, priMat);
      tail.position.set(sx * 0.055, 0.02, -0.31);
      tail.rotation.set(0.4, 0, sx * 0.32);
      headGroup.add(tail);
    }
    headGroup.add(wrap, stripe, knot);
    return;
  }

  if (style === 'moto_helmet') {
    const shell = makeMesh(
      sharedGeo('motoShell', () => new THREE.SphereGeometry(0.305, 18, 14)),
      priMat,
      allowShadow
    );
    shell.scale.set(1.02, 1.02, 1.06);
    shell.position.set(0, 0.05, -0.01);
    const stripe = makeMesh(
      sharedGeo('motoStripe', () => new THREE.TorusGeometry(0.304, 0.022, 6, 16, Math.PI * 1.1)),
      accMat
    );
    stripe.rotation.y = Math.PI / 2;
    stripe.rotation.z = -0.1;
    stripe.position.set(0, 0.05, -0.01);
    const visor = makeMesh(
      sharedGeo(
        'motoVisor',
        () => new THREE.CylinderGeometry(0.308, 0.308, 0.13, 14, 1, false, -0.82, 1.64)
      ),
      getStdMat(0x161b24, { roughness: 0.18, metalness: 0.55, transparent: true, opacity: 0.86 })
    );
    visor.position.set(0, 0.05, 0.02);
    headGroup.add(shell, stripe, visor);
    return;
  }

  if (style === 'crown') {
    const goldMat = getStdMat(primaryColor, { roughness: 0.28, metalness: 0.72 });
    const jewelMat = getStdMat(accentColor, { roughness: 0.25, emissive: accentColor, emissiveIntensity: 0.22 });
    const velvetMat = getStdMat(PALETTE.TERRACOTTA, { roughness: 0.85 });

    const cushion = makeMesh(
      sharedGeo('crownCushion', () => new THREE.SphereGeometry(0.21, 14, 10)),
      velvetMat
    );
    cushion.scale.set(1, 0.52, 1);
    cushion.position.set(0, 0.23, 0);
    const band = makeMesh(
      sharedGeo('crownBand', () => new THREE.CylinderGeometry(0.24, 0.22, 0.09, 16)),
      goldMat,
      allowShadow
    );
    band.position.set(0, 0.22, 0);
    headGroup.add(cushion, band);

    const spireGeo = sharedGeo('crownSpire', () => new THREE.ConeGeometry(0.042, 0.12, 8));
    const gemGeo = sharedGeo('crownGem', () => new THREE.SphereGeometry(0.022, 8, 8));
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const sx = Math.sin(ang) * 0.21;
      const sz = Math.cos(ang) * 0.21;
      const spire = makeMesh(spireGeo, goldMat);
      spire.position.set(sx, 0.31, sz);
      const gem = makeMesh(gemGeo, jewelMat);
      gem.position.set(sx, 0.37, sz);
      headGroup.add(spire, gem);
    }
    return;
  }

  if (style === 'inspector_cap') {
    const crown = makeMesh(
      sharedGeo('inspCrown', () => new THREE.CylinderGeometry(0.275, 0.235, 0.15, 16)),
      priMat,
      allowShadow
    );
    crown.position.set(0, 0.24, -0.01);
    const band = makeMesh(
      sharedGeo('inspBand', () => new THREE.CylinderGeometry(0.245, 0.245, 0.045, 16)),
      getStdMat(0x161b22, { roughness: 0.55 })
    );
    band.position.set(0, 0.18, -0.01);
    const visor = makeMesh(
      sharedGeo(
        'inspVisor',
        () => new THREE.CylinderGeometry(0.24, 0.24, 0.035, 12, 1, false, -0.9, 1.8)
      ),
      getStdMat(0x12161c, { roughness: 0.28, metalness: 0.25 })
    );
    visor.position.set(0, 0.155, 0.13);
    const badge = makeMesh(
      sharedGeo('inspBadge', () => new THREE.OctahedronGeometry(0.046, 0)),
      accMat
    );
    badge.position.set(0, 0.24, 0.25);
    headGroup.add(crown, band, visor, badge);
    return;
  }

  if (style === 'beret') {
    const beret = makeMesh(
      sharedGeo('beretDisk', () => new THREE.SphereGeometry(0.278, 16, 10)),
      priMat,
      allowShadow
    );
    beret.scale.set(1.08, 0.38, 1.08);
    beret.position.set(0.04, 0.235, -0.01);
    beret.rotation.z = -0.18;
    const stem = makeMesh(
      sharedGeo('beretStem', () => new THREE.CapsuleGeometry(0.015, 0.04, 4, 6)),
      accMat
    );
    stem.position.set(0.06, 0.34, -0.01);
    headGroup.add(beret, stem);
    return;
  }

  if (style === 'beanie') {
    const dome = makeMesh(
      sharedGeo('beanieDome', () => new THREE.SphereGeometry(0.268, 16, 12)),
      priMat,
      allowShadow
    );
    dome.scale.set(1.02, 0.85, 1.02);
    dome.position.set(0, 0.14, -0.01);
    const cuff = makeMesh(
      sharedGeo('beanieCuff', () => new THREE.TorusGeometry(0.258, 0.042, 8, 18)),
      accMat
    );
    cuff.rotation.x = Math.PI / 2 - 0.12;
    cuff.position.set(0, 0.12, -0.01);
    const pom = makeMesh(
      sharedGeo('beaniePom', () => new THREE.SphereGeometry(0.065, 10, 8)),
      accMat
    );
    pom.position.set(0, 0.38, -0.03);
    headGroup.add(dome, cuff, pom);
    return;
  }

  if (style === 'hard_hat') {
    const dome = makeMesh(
      sharedGeo(
        'hardHatDome',
        () => new THREE.SphereGeometry(0.275, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56)
      ),
      priMat,
      allowShadow
    );
    dome.position.set(0, 0.12, 0);
    const ridge = makeMesh(
      sharedGeo('hardHatRidge', () => new THREE.CapsuleGeometry(0.032, 0.22, 4, 8)),
      priMat
    );
    ridge.rotation.x = Math.PI / 2;
    ridge.position.set(0, 0.38, 0);
    const brim = makeMesh(
      sharedGeo('hardHatBrim', () => new THREE.CylinderGeometry(0.31, 0.33, 0.032, 18)),
      accMat
    );
    brim.position.set(0, 0.145, 0.03);
    headGroup.add(dome, ridge, brim);
    return;
  }

  if (style === 'straw_hat') {
    const strawMat = getStdMat(primaryColor, { roughness: 0.86 });
    const brim = makeMesh(
      sharedGeo('strawBrim', () => new THREE.CylinderGeometry(0.45, 0.47, 0.04, 18)),
      strawMat,
      allowShadow
    );
    brim.position.set(0, 0.19, 0);
    const crown = makeMesh(
      sharedGeo('strawCrown', () => new THREE.CylinderGeometry(0.23, 0.26, 0.15, 16)),
      strawMat,
      allowShadow
    );
    crown.position.set(0, 0.27, 0);
    const ribbon = makeMesh(
      sharedGeo('strawBand', () => new THREE.CylinderGeometry(0.266, 0.266, 0.045, 16)),
      accMat
    );
    ribbon.position.set(0, 0.22, 0);
    headGroup.add(brim, crown, ribbon);
    return;
  }

  if (style === 'headscarf') {
    const drape = makeMesh(
      sharedGeo('xallScarf', () => new THREE.SphereGeometry(0.275, 16, 12)),
      priMat,
      allowShadow
    );
    drape.scale.set(1.06, 1.05, 1.06);
    drape.position.set(0, 0.05, -0.04);
    const trim = makeMesh(
      sharedGeo('xallTrim', () => new THREE.TorusGeometry(0.24, 0.025, 6, 16)),
      accMat
    );
    trim.position.set(0, 0.04, 0.09);
    headGroup.add(drape, trim);
    return;
  }

  if (style === 'headphones') {
    const band = makeMesh(
      sharedGeo('hpBand', () => new THREE.TorusGeometry(0.275, 0.028, 8, 16, Math.PI)),
      accMat,
      allowShadow
    );
    band.position.set(0, 0.05, 0);
    const cupGeo = sharedGeo('hpCup', () => new THREE.CylinderGeometry(0.082, 0.082, 0.055, 12));
    for (const sx of [-1, 1]) {
      const cup = makeMesh(cupGeo, accMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(sx * 0.275, 0.0, 0);
      headGroup.add(cup);
    }
    headGroup.add(band);
    return;
  }

  if (style === 'headband') {
    const band = makeMesh(
      sharedGeo('sweatBand', () => new THREE.CylinderGeometry(0.266, 0.266, 0.072, 16)),
      accMat
    );
    band.position.set(0, 0.125, 0);
    headGroup.add(band);
  }
}

function buildGlassesAccessory(
  headGroup: THREE.Group,
  style: string,
  primaryColor: number,
  accentColor: number
): void {
  const frameMat = getStdMat(primaryColor, { roughness: 0.35, metalness: 0.45 });
  const trimMat = getStdMat(accentColor, { roughness: 0.28, metalness: 0.65 });

  if (style === 'oversized') {
    const lensMat = getStdMat(primaryColor, { roughness: 0.16, metalness: 0.4 });
    const lensGeo = sharedGeo('oversizedLens', () => new THREE.SphereGeometry(0.072, 12, 10));
    for (const sx of [-1, 1]) {
      const lens = makeMesh(lensGeo, lensMat);
      lens.scale.set(1.08, 0.92, 0.34);
      lens.position.set(sx * 0.095, 0.026, 0.245);
      const rim = makeMesh(
        sharedGeo('oversizedRim', () => new THREE.TorusGeometry(0.072, 0.011, 6, 16)),
        trimMat
      );
      rim.scale.set(1.08, 0.92, 1);
      rim.position.set(sx * 0.095, 0.026, 0.252);
      headGroup.add(lens, rim);
    }
    const bridge = makeMesh(
      sharedGeo('glassesBridge', () => new THREE.BoxGeometry(0.06, 0.018, 0.02)),
      trimMat
    );
    bridge.position.set(0, 0.036, 0.255);
    headGroup.add(bridge);
    return;
  }

  if (style === 'round_specs') {
    const tintMat = getStdMat(0xd6eef5, {
      roughness: 0.15,
      transparent: true,
      opacity: 0.45,
    });
    const rimGeo = sharedGeo('roundSpecRim', () => new THREE.TorusGeometry(0.058, 0.009, 6, 16));
    const lensGeo = sharedGeo('roundSpecLens', () => new THREE.CircleGeometry(0.054, 14));
    for (const sx of [-1, 1]) {
      const rim = makeMesh(rimGeo, trimMat);
      rim.position.set(sx * 0.09, 0.026, 0.252);
      const lens = makeMesh(lensGeo, tintMat);
      lens.position.set(sx * 0.09, 0.026, 0.25);
      headGroup.add(rim, lens);
    }
    const bridge = makeMesh(
      sharedGeo('glassesBridge', () => new THREE.BoxGeometry(0.06, 0.018, 0.02)),
      trimMat
    );
    bridge.position.set(0, 0.032, 0.254);
    headGroup.add(bridge);
    return;
  }

  if (style === 'gold_shades') {
    const shieldMat = getStdMat(0x1b2029, { roughness: 0.15, metalness: 0.72 });
    const shield = makeMesh(
      sharedGeo(
        'wrapShield',
        () => new THREE.CylinderGeometry(0.258, 0.258, 0.092, 16, 1, false, -0.68, 1.36)
      ),
      shieldMat
    );
    shield.position.set(0, 0.026, 0.018);
    const goldBar = makeMesh(
      sharedGeo(
        'wrapGoldBar',
        () => new THREE.CylinderGeometry(0.262, 0.262, 0.02, 16, 1, false, -0.7, 1.4)
      ),
      frameMat
    );
    goldBar.position.set(0, 0.068, 0.018);
    headGroup.add(shield, goldBar);
    return;
  }

  if (style === 'knight_shades') {
    const blueLensMat = getStdMat(primaryColor, { roughness: 0.15, metalness: 0.65 });
    const lensGeo = sharedGeo('knightLens', () => new THREE.BoxGeometry(0.115, 0.072, 0.028));
    for (const sx of [-1, 1]) {
      const lens = makeMesh(lensGeo, blueLensMat);
      lens.position.set(sx * 0.092, 0.024, 0.248);
      lens.rotation.z = sx * -0.08;
      headGroup.add(lens);
    }
    const goldBar = makeMesh(
      sharedGeo('knightBar', () => new THREE.BoxGeometry(0.28, 0.018, 0.03)),
      trimMat
    );
    goldBar.position.set(0, 0.056, 0.252);
    headGroup.add(goldBar);
    return;
  }

  if (style === 'goggles') {
    const strap = makeMesh(
      sharedGeo('goggleStrap', () => new THREE.CylinderGeometry(0.258, 0.258, 0.045, 16)),
      getStdMat(0x232832, { roughness: 0.7 })
    );
    strap.position.set(0, 0.085, 0);
    const rim = makeMesh(
      sharedGeo('goggleFrame', () => new THREE.BoxGeometry(0.32, 0.085, 0.09)),
      trimMat
    );
    rim.position.set(0, 0.088, 0.215);
    const lens = makeMesh(
      sharedGeo('goggleGlass', () => new THREE.BoxGeometry(0.27, 0.058, 0.096)),
      getStdMat(0x7af5cc, { roughness: 0.18, emissive: 0x165e47, emissiveIntensity: 0.45 })
    );
    lens.position.set(0, 0.088, 0.22);
    headGroup.add(strap, rim, lens);
  }
}

function buildRoundedLeg(
  x: number,
  hipY: number,
  pantsMat: THREE.Material,
  shoeMat: THREE.Material,
  soleMat: THREE.Material,
  allowShadow: boolean,
  footwearStyle?: string,
  footwearAccentColor?: number
): THREE.Group {
  const leg = new THREE.Group();
  leg.position.set(x, hipY, 0);

  const trouser = makeMesh(
    sharedGeo('legCapsule', () => new THREE.CapsuleGeometry(0.105, 0.26, 6, 12)),
    pantsMat,
    allowShadow
  );
  trouser.position.y = -0.23;

  const cuff = makeMesh(
    sharedGeo('legCuff', () => new THREE.CylinderGeometry(0.094, 0.098, 0.07, 12)),
    pantsMat
  );
  cuff.position.y = -0.45;

  // Rounded sneaker: SphereGeometry upper + BoxGeometry sole
  const shoeUpper = makeMesh(
    sharedGeo('shoeUpper', () => new THREE.SphereGeometry(0.115, 12, 10)),
    shoeMat
  );
  shoeUpper.scale.set(0.92, 0.68, 1.34);
  shoeUpper.position.set(0, -0.545, 0.045);

  const sole = makeMesh(
    sharedGeo('shoeSole', () => new THREE.BoxGeometry(0.205, 0.046, 0.305)),
    soleMat
  );
  sole.position.set(0, -0.618, 0.045);

  leg.add(trouser, cuff, shoeUpper, sole);

  if (footwearStyle === 'runners') {
    const stripeMat = getStdMat(footwearAccentColor ?? PALETTE.HARBOUR_BLUE, { roughness: 0.5 });
    const stripeGeo = sharedGeo('runnerStripe', () => new THREE.BoxGeometry(0.215, 0.032, 0.14));
    const stripe = makeMesh(stripeGeo, stripeMat);
    stripe.position.set(0, -0.545, 0.03);
    const heelTab = makeMesh(
      sharedGeo('runnerHeel', () => new THREE.SphereGeometry(0.055, 8, 8)),
      stripeMat
    );
    heelTab.position.set(0, -0.51, -0.09);
    leg.add(stripe, heelTab);
  }

  return leg;
}

function buildRoundedArm(
  x: number,
  shoulderY: number,
  sleeveMat: THREE.Material,
  skinMat: THREE.Material,
  allowShadow: boolean,
  cuffMat?: THREE.Material
): THREE.Group {
  const arm = new THREE.Group();
  arm.position.set(x, shoulderY, 0);

  const sleeve = makeMesh(
    sharedGeo('armSleeve', () => new THREE.CapsuleGeometry(0.088, 0.22, 6, 12)),
    sleeveMat,
    allowShadow
  );
  sleeve.position.y = -0.18;

  const cuff = makeMesh(
    sharedGeo('armCuff', () => new THREE.TorusGeometry(0.084, 0.02, 6, 12)),
    cuffMat ?? sleeveMat
  );
  cuff.rotation.x = Math.PI / 2;
  cuff.position.y = -0.3;

  const forearm = makeMesh(
    sharedGeo('armForearm', () => new THREE.CapsuleGeometry(0.066, 0.12, 6, 10)),
    skinMat
  );
  forearm.position.y = -0.36;

  const hand = makeMesh(
    sharedGeo('handSphere', () => new THREE.SphereGeometry(0.082, 10, 10)),
    skinMat
  );
  hand.position.y = -0.47;

  arm.add(sleeve, cuff, forearm, hand);
  return arm;
}

function attachClassWeaponProp(rightArm: THREE.Group, classId: ClassId, allowShadow: boolean): void {
  if (classId === 'sports') {
    const bat = makeMesh(
      sharedGeo('wpnBat', () => new THREE.CylinderGeometry(0.065, 0.025, 0.92, 10)),
      getStdMat(0xd49448, { roughness: 0.55 }),
      allowShadow
    );
    bat.rotation.x = Math.PI / 2 - 0.35;
    bat.position.set(0.02, -0.45, 0.36);
    rightArm.add(bat);
  } else if (classId === 'engineering') {
    const fork = makeMesh(
      sharedGeo('wpnSlingshotFork', () => new THREE.CylinderGeometry(0.03, 0.03, 0.24, 8)),
      getStdMat(0x52341c)
    );
    fork.position.set(0, -0.46, 0.14);
    const prongGeo = sharedGeo('wpnSlingshotProng', () => new THREE.CylinderGeometry(0.02, 0.02, 0.16, 8));
    const prongMat = getStdMat(0xcfd8e3, { metalness: 0.7 });
    const prongL = makeMesh(prongGeo, prongMat);
    prongL.position.set(-0.07, -0.34, 0.14);
    prongL.rotation.z = 0.35;
    const prongR = makeMesh(prongGeo, prongMat);
    prongR.position.set(0.07, -0.34, 0.14);
    prongR.rotation.z = -0.35;
    rightArm.add(fork, prongL, prongR);
  } else if (classId === 'science') {
    const flask = makeMesh(
      sharedGeo('wpnFlask', () => new THREE.CylinderGeometry(0.05, 0.14, 0.28, 12)),
      getStdMat(0x3ef29b, { emissive: 0x0e6e40, roughness: 0.25 })
    );
    flask.position.set(0, -0.48, 0.14);
    rightArm.add(flask);
  } else if (classId === 'maritime') {
    const pole = makeMesh(
      sharedGeo('wpnHookPole', () => new THREE.CylinderGeometry(0.03, 0.03, 1.05, 8)),
      getStdMat(0x8c6239),
      allowShadow
    );
    pole.rotation.x = Math.PI / 2 - 0.25;
    pole.position.set(0, -0.45, 0.38);
    const hook = makeMesh(
      sharedGeo('wpnHookTip', () => new THREE.TorusGeometry(0.11, 0.028, 8, 12, Math.PI * 1.2)),
      getStdMat(0xd4dde6, { metalness: 0.75 })
    );
    hook.position.set(0, -0.32, 0.86);
    hook.rotation.y = Math.PI / 2;
    rightArm.add(pole, hook);
  } else if (classId === 'ict') {
    const phone = makeMesh(
      sharedGeo('wpnPhone', () => new THREE.BoxGeometry(0.11, 0.03, 0.2)),
      getStdMat(0x45d8ff, { emissive: 0x0e5b78, roughness: 0.25 })
    );
    phone.position.set(0, -0.48, 0.14);
    rightArm.add(phone);
  } else if (classId === 'art') {
    const bottle = makeMesh(
      sharedGeo('wpnKinnie', () => new THREE.CylinderGeometry(0.06, 0.06, 0.26, 10)),
      getStdMat(0xf27d24)
    );
    bottle.position.set(0, -0.46, 0.12);
    rightArm.add(bottle);
  } else if (classId === 'business') {
    const briefcase = makeMesh(
      sharedGeo('wpnBriefcase', () => new THREE.BoxGeometry(0.09, 0.26, 0.34)),
      getStdMat(0x4a311e),
      allowShadow
    );
    briefcase.position.set(0.05, -0.58, 0.04);
    rightArm.add(briefcase);
  } else if (classId === 'agriculture') {
    const shaft = makeMesh(
      sharedGeo('wpnHoeShaft', () => new THREE.CylinderGeometry(0.032, 0.035, 1.12, 8)),
      getStdMat(0x9a6230, { roughness: 0.72 }),
      allowShadow
    );
    shaft.rotation.x = Math.PI / 2 - 0.3;
    shaft.position.set(0.02, -0.45, 0.42);
    const blade = makeMesh(
      sharedGeo('wpnHoeBlade', () => new THREE.BoxGeometry(0.28, 0.045, 0.16)),
      getStdMat(0xc8d2dc, { metalness: 0.75, roughness: 0.3 })
    );
    blade.position.set(0.02, -0.32, 0.94);
    blade.rotation.x = 0.55;
    rightArm.add(shaft, blade);
  } else if (classId === 'health') {
    const kit = makeMesh(
      sharedGeo('wpnMedkit', () => new THREE.BoxGeometry(0.12, 0.24, 0.28)),
      getStdMat(0xf5f5f5),
      allowShadow
    );
    kit.position.set(0.05, -0.56, 0.04);
    const cross = makeMesh(
      sharedGeo('wpnMedCross', () => new THREE.BoxGeometry(0.13, 0.1, 0.1)),
      getStdMat(0xd93644)
    );
    cross.position.set(0.05, -0.56, 0.04);
    rightArm.add(kit, cross);
  }
}

function buildStudentBackpack(
  bodyGroup: THREE.Group,
  backpackSpec: CosmeticVisualSpec | undefined,
  defaultAccentColor: number,
  allowShadow: boolean
): void {
  if (backpackSpec?.style === 'pastizz_pack') {
    const pastryMat = getStdMat(backpackSpec.primaryColor, { roughness: 0.68 });
    const crimpMat = getStdMat(backpackSpec.accentColor ?? PALETTE.TERRACOTTA, { roughness: 0.72 });
    const pack = makeMesh(
      sharedGeo('pastizzShell', () => new THREE.SphereGeometry(0.3, 16, 12)),
      pastryMat,
      allowShadow
    );
    pack.scale.set(1.18, 0.92, 0.58);
    pack.position.set(0, 1.03, -0.27);
    const crimp = makeMesh(
      sharedGeo('pastizzCrimp', () => new THREE.TorusGeometry(0.275, 0.042, 8, 16)),
      crimpMat
    );
    crimp.scale.set(1.18, 0.92, 0.6);
    crimp.position.set(0, 1.03, -0.28);
    const puff = makeMesh(
      sharedGeo('pastizzCenter', () => new THREE.SphereGeometry(0.16, 12, 10)),
      getStdMat(0xf7dc8f, { roughness: 0.65 })
    );
    puff.scale.set(1.2, 0.85, 0.55);
    puff.position.set(0, 1.03, -0.35);
    bodyGroup.add(pack, crimp, puff);
    return;
  }

  if (backpackSpec?.style === 'kinnie_cooler') {
    const coolerMat = getStdMat(backpackSpec.primaryColor, { roughness: 0.55 });
    const lidMat = getStdMat(backpackSpec.accentColor ?? PALETTE.WARM_CREAM, { roughness: 0.5 });
    const body = makeMesh(
      sharedGeo('coolerBody', () => new THREE.CapsuleGeometry(0.24, 0.22, 6, 14)),
      coolerMat,
      allowShadow
    );
    body.scale.set(1.16, 1, 0.68);
    body.position.set(0, 1.0, -0.29);
    const lid = makeMesh(
      sharedGeo('coolerLid', () => new THREE.CapsuleGeometry(0.25, 0.04, 6, 14)),
      lidMat
    );
    lid.scale.set(1.18, 0.55, 0.7);
    lid.position.set(0, 1.24, -0.29);
    const kinnie = makeMesh(
      sharedGeo('kinnieBottle', () => new THREE.CylinderGeometry(0.05, 0.05, 0.22, 10)),
      getStdMat(0xe87b24, { roughness: 0.35 })
    );
    kinnie.position.set(0.27, 0.98, -0.28);
    bodyGroup.add(body, lid, kinnie);
    return;
  }

  // Default rounded MCAST backpack
  const packMat = getStdMat(0x233040, { roughness: 0.72 });
  const accMat = getStdMat(defaultAccentColor, { roughness: 0.58 });
  const pack = makeMesh(
    sharedGeo('studentPack', () => new THREE.CapsuleGeometry(0.23, 0.22, 6, 14)),
    packMat,
    allowShadow
  );
  pack.scale.set(1.08, 1, 0.58);
  pack.position.set(0, 1.03, -0.27);
  const pocket = makeMesh(
    sharedGeo('studentPocket', () => new THREE.CapsuleGeometry(0.14, 0.1, 6, 10)),
    accMat
  );
  pocket.scale.set(1.22, 0.85, 0.52);
  pocket.position.set(0, 0.9, -0.37);
  const kinnie = makeMesh(
    sharedGeo('kinnieBottle', () => new THREE.CylinderGeometry(0.05, 0.05, 0.22, 10)),
    getStdMat(0xe87b24, { roughness: 0.35 })
  );
  kinnie.position.set(0.24, 0.96, -0.27);
  bodyGroup.add(pack, pocket, kinnie);
}

function buildStudentOutfitAndJewelry(
  bodyGroup: THREE.Group,
  outfitSpec: CosmeticVisualSpec | undefined,
  jewelrySpec: CosmeticVisualSpec | undefined,
  defaultAccentColor: number
): void {
  const accentColor = outfitSpec?.accentColor ?? defaultAccentColor;
  const accentMat = getStdMat(accentColor, { roughness: 0.55 });

  if (outfitSpec?.style === 'street_jacket') {
    const lapelGeo = sharedGeo('jacketLapel', () => new THREE.CapsuleGeometry(0.06, 0.38, 4, 8));
    for (const sx of [-1, 1]) {
      const lapel = makeMesh(lapelGeo, accentMat);
      lapel.scale.set(0.95, 1, 0.55);
      lapel.position.set(sx * 0.14, 1.04, 0.185);
      bodyGroup.add(lapel);
    }
    const zip = makeMesh(
      sharedGeo('jacketZip', () => new THREE.BoxGeometry(0.03, 0.44, 0.03)),
      getStdMat(PALETTE.WARM_CREAM, { roughness: 0.45 })
    );
    zip.position.set(0, 1.02, 0.21);
    bodyGroup.add(zip);
  } else if (outfitSpec?.style === 'bomber' || outfitSpec?.style === 'super5_bomber') {
    const ribMat = getStdMat(accentColor, { roughness: 0.62 });
    for (const ry of [0.82, 0.97, 1.12]) {
      const rib = makeMesh(
        sharedGeo('bomberRib', () => new THREE.TorusGeometry(0.275, 0.022, 6, 16)),
        ribMat
      );
      rib.rotation.x = Math.PI / 2;
      rib.scale.set(1.06, 0.74, 1);
      rib.position.y = ry;
      bodyGroup.add(rib);
    }
    if (outfitSpec.style === 'super5_bomber') {
      const ballMat = getStdMat(PALETTE.EURO_GOLD, { roughness: 0.32, metalness: 0.55 });
      const ballGeo = sharedGeo('super5Ball', () => new THREE.SphereGeometry(0.034, 8, 8));
      for (let i = 0; i < 5; i++) {
        const ball = makeMesh(ballGeo, ballMat);
        ball.position.set((i - 2) * 0.085, 1.18 - Math.abs(i - 2) * 0.025, 0.22);
        bodyGroup.add(ball);
      }
    }
  } else if (outfitSpec?.style === 'sindku_suit') {
    const whiteShirt = makeMesh(
      sharedGeo('suitShirtV', () => new THREE.ConeGeometry(0.14, 0.3, 6)),
      getStdMat(PALETTE.WARM_CREAM, { roughness: 0.6 })
    );
    whiteShirt.rotation.x = Math.PI;
    whiteShirt.scale.set(1, 1, 0.35);
    whiteShirt.position.set(0, 1.2, 0.195);
    bodyGroup.add(whiteShirt);

    // Tri-band Maltese municipal sash
    const bandColors = [PALETTE.TERRACOTTA, PALETTE.WARM_CREAM, PALETTE.EURO_GOLD];
    for (let i = 0; i < 3; i++) {
      const band = makeMesh(
        sharedGeo('sashBand', () => new THREE.TorusGeometry(0.32, 0.024, 6, 18)),
        getStdMat(bandColors[i], { roughness: 0.55 })
      );
      band.scale.set(1.05, 1.15, 0.72);
      band.rotation.set(0.22, 0.15, -0.58);
      band.position.set((i - 1) * 0.032, 1.02, 0.015);
      bodyGroup.add(band);
    }
  }

  // Jewelry Layer (chest/neck)
  if (jewelrySpec?.style === 'gold_chain') {
    const goldMat = getStdMat(jewelrySpec.primaryColor, { roughness: 0.26, metalness: 0.78 });
    const chain = makeMesh(
      sharedGeo('goldChain', () => new THREE.TorusGeometry(0.19, 0.024, 8, 18)),
      goldMat
    );
    chain.rotation.x = Math.PI / 2 - 0.58;
    chain.position.set(0, 1.28, 0.075);
    const medal = makeMesh(
      sharedGeo('goldMedal', () => new THREE.CylinderGeometry(0.068, 0.068, 0.022, 14)),
      getStdMat(jewelrySpec.accentColor ?? PALETTE.EURO_GOLD, { roughness: 0.22, metalness: 0.82 })
    );
    medal.rotation.x = Math.PI / 2 - 0.15;
    medal.position.set(0, 1.12, 0.225);
    bodyGroup.add(chain, medal);
  } else if (jewelrySpec?.style === 'cross_pendant') {
    const silverMat = getStdMat(jewelrySpec.primaryColor, { roughness: 0.3, metalness: 0.7 });
    const rubyMat = getStdMat(jewelrySpec.accentColor ?? PALETTE.DANGER_RED, { roughness: 0.35 });
    const chain = makeMesh(
      sharedGeo('thinChain', () => new THREE.TorusGeometry(0.185, 0.012, 6, 16)),
      silverMat
    );
    chain.rotation.x = Math.PI / 2 - 0.56;
    chain.position.set(0, 1.28, 0.07);
    const crossGroup = new THREE.Group();
    crossGroup.position.set(0, 1.13, 0.228);
    const wingGeo = sharedGeo('malteseWing', () => new THREE.ConeGeometry(0.032, 0.068, 4));
    for (let i = 0; i < 4; i++) {
      const wing = makeMesh(wingGeo, silverMat);
      const ang = (i * Math.PI) / 2;
      wing.rotation.z = ang + Math.PI;
      wing.position.set(Math.sin(ang) * 0.028, Math.cos(ang) * 0.028, 0);
      crossGroup.add(wing);
    }
    const core = makeMesh(
      sharedGeo('crossCore', () => new THREE.SphereGeometry(0.02, 8, 8)),
      rubyMat
    );
    crossGroup.add(core);
    bodyGroup.add(chain, crossGroup);
  } else if (jewelrySpec?.style === 'velvet_sash') {
    const sash = makeMesh(
      sharedGeo('velvetSash', () => new THREE.TorusGeometry(0.32, 0.038, 8, 18)),
      getStdMat(jewelrySpec.primaryColor, { roughness: 0.78 })
    );
    sash.scale.set(1.05, 1.15, 0.74);
    sash.rotation.set(0.2, 0.15, -0.58);
    sash.position.set(0, 1.02, 0.015);
    const clasp = makeMesh(
      sharedGeo('sashClasp', () => new THREE.CylinderGeometry(0.055, 0.055, 0.028, 12)),
      getStdMat(jewelrySpec.accentColor ?? PALETTE.EURO_GOLD, { roughness: 0.26, metalness: 0.78 })
    );
    clasp.rotation.x = Math.PI / 2;
    clasp.position.set(-0.14, 0.88, 0.22);
    bodyGroup.add(sash, clasp);
  }
}

// ============================================================================
// STUDENT CHARACTER BUILDER
// ============================================================================

function buildStudentAimIndicator(accentColor: number): THREE.Group {
  const aimIndicator = new THREE.Group();
  const aimMat = sharedBasicMat(`aimRing:${accentColor.toString(16)}`, () => {
    return new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    });
  });
  const aimArrowMat = sharedBasicMat(`aimArrow:${accentColor.toString(16)}`, () => {
    return new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.9,
    });
  });
  const aimRing = new THREE.Mesh(
    sharedGeo('aimRing', () => new THREE.RingGeometry(0.68, 0.76, 24)),
    aimMat
  );
  aimRing.rotation.x = -Math.PI / 2;
  aimRing.position.y = 0.03;
  const aimArrow = new THREE.Mesh(
    sharedGeo('aimArrow', () => new THREE.ConeGeometry(0.16, 0.36, 10)),
    aimArrowMat
  );
  aimArrow.rotation.x = Math.PI / 2;
  aimArrow.position.set(0, 0.05, 0.9);
  aimIndicator.add(aimRing, aimArrow);
  return aimIndicator;
}

function buildStudentSkateboard(allowShadow: boolean): {
  skateboardGroup: THREE.Group;
  skateboardWheels: THREE.Object3D[];
} {
  const skateboardGroup = new THREE.Group();
  skateboardGroup.visible = false;
  const deckMat = getStdMat(0xe64833, { emissive: 0x5c140c, roughness: 0.4 });
  const deck = makeMesh(
    sharedGeo('skateDeck', () => new THREE.BoxGeometry(0.38, 0.06, 1.08)),
    deckMat,
    allowShadow
  );
  deck.position.y = 0.14;
  const grip = makeMesh(
    sharedGeo('skateGrip', () => new THREE.BoxGeometry(0.32, 0.02, 0.98)),
    getStdMat(0x161a20, { roughness: 0.9 })
  );
  grip.position.y = 0.18;
  const kickGeo = sharedGeo('skateKick', () => new THREE.BoxGeometry(0.36, 0.05, 0.2));
  const nose = makeMesh(kickGeo, deckMat);
  nose.position.set(0, 0.18, 0.58);
  nose.rotation.x = -0.32;
  const tail = makeMesh(kickGeo, deckMat);
  tail.position.set(0, 0.18, -0.58);
  tail.rotation.x = 0.32;

  const axleGeo = sharedGeo('skateAxle', () => {
    const g = new THREE.CylinderGeometry(0.028, 0.028, 0.36, 8);
    g.rotateZ(Math.PI / 2);
    return g;
  });
  const wheelGeo = sharedGeo('skateWheel', () => {
    const g = new THREE.CylinderGeometry(0.078, 0.078, 0.055, 12);
    g.rotateZ(Math.PI / 2);
    return g;
  });
  const axleMat = getStdMat(0xc8d2de, { metalness: 0.75 });
  const wheelMat = getStdMat(0x57d4ff, { emissive: 0x10556e, roughness: 0.28 });
  const skateboardWheels: THREE.Object3D[] = [];
  for (const wz of [-0.34, 0.34]) {
    const axle = makeMesh(axleGeo, axleMat);
    axle.position.set(0, 0.08, wz);
    skateboardGroup.add(axle);
    for (const wx of [-0.18, 0.18]) {
      const wheel = makeMesh(wheelGeo, wheelMat);
      wheel.position.set(wx, 0.08, wz);
      skateboardGroup.add(wheel);
      skateboardWheels.push(wheel);
    }
  }
  skateboardGroup.add(deck, grip, nose, tail);
  return { skateboardGroup, skateboardWheels };
}

function buildStudentCigarette(): { cigaretteGroup: THREE.Group; cigEmber: THREE.Mesh } {
  const cigaretteGroup = new THREE.Group();
  cigaretteGroup.visible = false;
  const cigPaper = makeMesh(
    sharedGeo('cigPaper', () => new THREE.CylinderGeometry(0.022, 0.022, 0.22, 8)),
    getStdMat(0xf7f7f5, { roughness: 0.55 })
  );
  cigPaper.rotation.x = Math.PI / 2;
  cigPaper.position.z = 0.11;
  const cigFilter = makeMesh(
    sharedGeo('cigFilter', () => new THREE.CylinderGeometry(0.024, 0.024, 0.075, 8)),
    getStdMat(0xd99b43, { roughness: 0.68 })
  );
  cigFilter.rotation.x = Math.PI / 2;
  cigFilter.position.z = 0.02;
  const cigEmber = new THREE.Mesh(
    sharedGeo('cigEmber', () => new THREE.SphereGeometry(0.032, 8, 8)),
    sharedBasicMat('cigEmberMat', () => new THREE.MeshBasicMaterial({ color: 0xff5a1f }))
  );
  cigEmber.position.z = 0.225;
  cigaretteGroup.add(cigPaper, cigFilter, cigEmber);
  return { cigaretteGroup, cigEmber };
}

function attachClassOrSlotHeadgear(
  targetHead: THREE.Group,
  classId: ClassId,
  cfg: (typeof STUDENT_CLASSES)[ClassId],
  gearSpecs: Partial<Record<EquipSlot, CosmeticVisualSpec>>,
  allowShadow: boolean
): void {
  const hatSpec = gearSpecs.hat;
  if (hatSpec) {
    buildHatAccessory(
      targetHead,
      hatSpec.style,
      hatSpec.primaryColor,
      hatSpec.accentColor ?? cfg.accentColor,
      allowShadow
    );
  } else {
    if (classId === 'ict') {
      buildHatAccessory(targetHead, 'headphones', cfg.primaryColor, cfg.accentColor, allowShadow);
    } else if (classId === 'art') {
      buildHatAccessory(targetHead, 'beret', cfg.accentColor, cfg.primaryColor, allowShadow);
    } else if (classId === 'sports') {
      buildHatAccessory(targetHead, 'headband', cfg.primaryColor, cfg.accentColor, allowShadow);
    } else if (classId === 'maritime') {
      buildHatAccessory(targetHead, 'inspector_cap', 0xf7f5f0, 0x162436, allowShadow);
    } else if (classId === 'agriculture') {
      buildHatAccessory(targetHead, 'straw_hat', 0xe5c375, 0x5a7d32, allowShadow);
    }
  }

  const glassesSpec = gearSpecs.glasses;
  if (glassesSpec) {
    buildGlassesAccessory(
      targetHead,
      glassesSpec.style,
      glassesSpec.primaryColor,
      glassesSpec.accentColor ?? cfg.accentColor
    );
  } else if (classId === 'science') {
    buildGlassesAccessory(targetHead, 'goggles', cfg.primaryColor, cfg.accentColor);
  }
}

interface DrivenBoneBinding {
  bone: THREE.Object3D;
  restQuat: THREE.Quaternion;
  axisX: THREE.Vector3;
  axisY: THREE.Vector3;
  axisZ: THREE.Vector3;
}

function createExperimentalStudentMesh(
  classId: ClassId,
  cust: ClassCustomisation,
  gearSpecs: Partial<Record<EquipSlot, CosmeticVisualSpec>>,
  cfg: (typeof STUDENT_CLASSES)[ClassId],
  allowShadow: boolean
): CharacterVisualHandle | null {
  const feminine =
    cust.hairStyle === 'ponytail' || cust.hairStyle === 'wavy';
  const modelKey = feminine ? 'char_woman_base' : 'char_man_base';
  const glbModel = AssetRegistry.getInstance().cloneSync(modelKey, {
    castShadow: allowShadow,
    receiveShadow: allowShadow,
  });
  if (!glbModel) {
    void AssetRegistry.getInstance().preloadKeys(['char_man_base', 'char_woman_base']);
    return null;
  }

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  bodyGroup.add(glbModel);

  const outfitPrimary = gearSpecs.outfit?.primaryColor ?? cfg.primaryColor;
  const outfitAccent = gearSpecs.outfit?.accentColor ?? cfg.accentColor;
  const shoePrimary = gearSpecs.footwear?.primaryColor ?? 0x242932;

  const bones = new Map<string, THREE.Object3D>();
  const flashMaterials: THREE.MeshStandardMaterial[] = [];

  glbModel.traverse((obj) => {
    if (obj.name) bones.set(obj.name, obj);
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;

    const applyInstanceMat = (orig: THREE.Material): THREE.Material => {
      const clonedMat = orig.clone();
      clonedMat.userData.shared = false;
      if (clonedMat instanceof THREE.MeshStandardMaterial) {
        const matName = (clonedMat.name || '').toLowerCase();
        const meshName = (mesh.name || '').toLowerCase();
        if (matName.includes('skin')) {
          clonedMat.color.setHex(cust.skinTone);
        } else if (matName.includes('hair')) {
          clonedMat.color.setHex(cust.hairColor);
        } else if (meshName.includes('feet') || matName === 'brown') {
          clonedMat.color.setHex(shoePrimary);
        } else if (meshName.includes('legs')) {
          clonedMat.color.setHex(matName === 'grey' ? 0x223346 : 0x283e56);
        } else if (
          matName === 'purple' ||
          matName === 'orange' ||
          (meshName.includes('body') && (matName === 'white' || matName === 'grey'))
        ) {
          clonedMat.color.setHex(outfitPrimary);
        } else if (matName === 'lightblue') {
          clonedMat.color.setHex(outfitAccent);
        }
        flashMaterials.push(clonedMat);
      }
      return clonedMat;
    };

    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map(applyInstanceMat)
      : applyInstanceMat(mesh.material);
  });

  // Compute bone axes & world-scale-compensated equipment sockets in rest pose
  bodyGroup.updateMatrixWorld(true);

  const createBoneSocket = (bone: THREE.Object3D): THREE.Group => {
    const bs = new THREE.Vector3();
    const bq = new THREE.Quaternion();
    bone.getWorldScale(bs);
    bone.getWorldQuaternion(bq);
    const socket = new THREE.Group();
    socket.scale.set(
      1 / Math.max(0.0001, bs.x),
      1 / Math.max(0.0001, bs.y),
      1 / Math.max(0.0001, bs.z)
    );
    socket.quaternion.copy(bq).invert();
    bone.add(socket);
    return socket;
  };

  const makeBinding = (name: string): DrivenBoneBinding | null => {
    const bone = bones.get(name);
    if (!bone || !bone.parent) return null;
    const pqInv = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    return {
      bone,
      restQuat: bone.quaternion.clone(),
      axisX: new THREE.Vector3(1, 0, 0).applyQuaternion(pqInv).normalize(),
      axisY: new THREE.Vector3(0, 1, 0).applyQuaternion(pqInv).normalize(),
      axisZ: new THREE.Vector3(0, 0, 1).applyQuaternion(pqInv).normalize(),
    };
  };

  // Attach Hat, Glasses, and Cigarette onto the rigged Head bone
  const { cigaretteGroup, cigEmber } = buildStudentCigarette();
  const headBone = bones.get('Head');
  if (headBone) {
    const headSocket = createBoneSocket(headBone);

    const hatMount = new THREE.Group();
    hatMount.position.set(0, 0.08, 0.035);
    hatMount.scale.setScalar(0.68);
    if (gearSpecs.hat || classId === 'ict' || classId === 'art' || classId === 'sports' || classId === 'maritime' || classId === 'agriculture') {
      const dummyGlassesOnly = { ...gearSpecs, glasses: undefined };
      attachClassOrSlotHeadgear(hatMount, classId === 'science' ? 'business' : classId, cfg, dummyGlassesOnly, allowShadow);
      headSocket.add(hatMount);
    }

    const glassesMount = new THREE.Group();
    glassesMount.position.set(0, 0.085, -0.055);
    glassesMount.scale.set(0.58, 0.65, 0.68);
    if (gearSpecs.glasses) {
      buildGlassesAccessory(
        glassesMount,
        gearSpecs.glasses.style,
        gearSpecs.glasses.primaryColor,
        gearSpecs.glasses.accentColor ?? cfg.accentColor
      );
      headSocket.add(glassesMount);
    } else if (classId === 'science') {
      buildGlassesAccessory(glassesMount, 'goggles', cfg.primaryColor, cfg.accentColor);
      headSocket.add(glassesMount);
    }

    cigaretteGroup.position.set(0.04, 0.035, 0.145);
    cigaretteGroup.rotation.set(0.18, 0.18, 0);
    headSocket.add(cigaretteGroup);
  } else {
    cigaretteGroup.position.set(0.06, 1.5, 0.255);
    cigaretteGroup.rotation.set(0.18, 0.18, 0);
    bodyGroup.add(cigaretteGroup);
  }

  // Attach Outfit overlays, Jewelry & Backpack onto Chest bone
  const chestBone = bones.get('Chest') ?? bones.get('Torso');
  if (chestBone) {
    const chestSocket = createBoneSocket(chestBone);
    const chestInner = new THREE.Group();
    chestInner.position.set(0, -1.36, 0.02);
    buildStudentOutfitAndJewelry(chestInner, gearSpecs.outfit, gearSpecs.jewelry, cfg.accentColor);
    buildStudentBackpack(chestInner, gearSpecs.backpack, cfg.accentColor, allowShadow);
    chestSocket.add(chestInner);
  }

  // Attach Class Weapon onto rigged Right Hand bone
  const handR = bones.get('Hand.R');
  if (handR) {
    const handSocket = createBoneSocket(handR);
    const weaponMount = new THREE.Group();
    weaponMount.position.set(0, 0.36, 0.02);
    weaponMount.scale.setScalar(0.84);
    attachClassWeaponProp(weaponMount, classId, allowShadow);
    handSocket.add(weaponMount);
  }

  addGroundShadow(root, 0.64, 0.28);
  const aimIndicator = buildStudentAimIndicator(cfg.accentColor);
  root.add(aimIndicator);

  const { skateboardGroup, skateboardWheels } = buildStudentSkateboard(allowShadow);
  root.add(skateboardGroup);

  // Proxy limb nodes driven by CombatSystem / ClientMirror / GameEngine; syncRig applies them onto bones
  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();
  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();

  const bTorso = makeBinding('Torso');
  const bUpperArmL = makeBinding('UpperArm.L');
  const bLowerArmL = makeBinding('LowerArm.L');
  const bUpperArmR = makeBinding('UpperArm.R');
  const bLowerArmR = makeBinding('LowerArm.R');
  const bUpperLegL = makeBinding('UpperLeg.L');
  const bLowerLegL = makeBinding('LowerLeg.L');
  const bUpperLegR = makeBinding('UpperLeg.R');
  const bLowerLegR = makeBinding('LowerLeg.R');

  const qTemp = new THREE.Quaternion();
  const qRot = new THREE.Quaternion();
  const applyBoneDelta = (
    binding: DrivenBoneBinding | null,
    rx: number,
    ry: number,
    rz: number
  ): void => {
    if (!binding) return;
    qRot.identity();
    if (rz !== 0) {
      qTemp.setFromAxisAngle(binding.axisZ, rz);
      qRot.premultiply(qTemp);
    }
    if (ry !== 0) {
      qTemp.setFromAxisAngle(binding.axisY, ry);
      qRot.premultiply(qTemp);
    }
    if (rx !== 0) {
      qTemp.setFromAxisAngle(binding.axisX, rx);
      qRot.premultiply(qTemp);
    }
    binding.bone.quaternion.copy(qRot).multiply(binding.restQuat);
  };

  const syncRig = (): void => {
    // Lower T-pose arms down naturally along torso sides, then apply animation offsets
    applyBoneDelta(bUpperArmL, leftArm.rotation.x, leftArm.rotation.y, -1.16 + leftArm.rotation.z);
    applyBoneDelta(bUpperArmR, rightArm.rotation.x - leftArm.rotation.x * 0.45, rightArm.rotation.y, 1.16 + rightArm.rotation.z);
    applyBoneDelta(bLowerArmL, 0, -0.26, 0);
    applyBoneDelta(bLowerArmR, 0, 0.26, 0);

    applyBoneDelta(bUpperLegL, leftLeg.rotation.x, 0, 0);
    applyBoneDelta(bUpperLegR, rightLeg.rotation.x, 0, 0);
    applyBoneDelta(bLowerLegL, Math.max(0, leftLeg.rotation.x) * 0.68, 0, 0);
    applyBoneDelta(bLowerLegR, Math.max(0, rightLeg.rotation.x) * 0.68, 0, 0);
    applyBoneDelta(bTorso, Math.abs(leftLeg.rotation.x) * 0.08, leftLeg.rotation.x * 0.14, 0);
  };
  syncRig();

  const baseEmissives = flashMaterials.map((m) => m.emissive.getHex());

  return {
    root,
    bodyGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    aimIndicator,
    skateboardGroup,
    skateboardWheels,
    cigaretteGroup,
    cigEmber,
    flashMaterials,
    baseEmissives,
    syncRig,
  };
}

/**
 * Mediterranean Mayhem organic stylized Maltese MCAST student with rounded CapsuleGeometry
 * torso & limbs, expressive SphereGeometry head, full hair/face customisation, dual-layer
 * cosmetic/stat equipment rendering, MCAST backpack, and held class weapon.
 */
export function createStudentMesh(
  classId: ClassId,
  customisation?: ClassCustomisation
): CharacterVisualHandle {
  const cfg = STUDENT_CLASSES[classId];
  const defaults = createDefaultClassCustomisation(classId);
  const cust: ClassCustomisation = {
    hairStyle: customisation?.hairStyle ?? defaults.hairStyle,
    hairColor: customisation?.hairColor ?? defaults.hairColor,
    skinTone: customisation?.skinTone ?? defaults.skinTone,
    faceStyle: customisation?.faceStyle ?? defaults.faceStyle,
    facialHair: customisation?.facialHair ?? defaults.facialHair,
    statEquipment: customisation?.statEquipment ?? {},
    cosmeticEquipment: customisation?.cosmeticEquipment ?? {},
  };

  const gearSpecs = resolveEffectiveGearSpecs(cust);
  const allowShadow = !isMobileViewport();

  if (experimentalCharacterModels) {
    const expHandle = createExperimentalStudentMesh(classId, cust, gearSpecs, cfg, allowShadow);
    if (expHandle) return expHandle;
  }

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const outfitPrimary = gearSpecs.outfit?.primaryColor ?? cfg.primaryColor;
  const outfitAccent = gearSpecs.outfit?.accentColor ?? cfg.accentColor;

  // Non-shared flashable materials (3 per student; disposed by disposeCharacterVisual)
  const skinMat = createFlashMat(cust.skinTone, { roughness: 0.62 });
  const shirtMat = createFlashMat(outfitPrimary, { roughness: 0.68 });
  const accentMat = createFlashMat(outfitAccent, { roughness: 0.55 });

  const pantsMat = getStdMat(0x283e56, { roughness: 0.8 });
  const beltMat = getStdMat(0x231b15, { roughness: 0.7 });
  const buckleMat = getStdMat(PALETTE.EURO_GOLD, { roughness: 0.3, metalness: 0.7 });
  const shoeMat = getStdMat(gearSpecs.footwear?.primaryColor ?? 0x242932, { roughness: 0.68 });
  const soleMat = getStdMat(0xf4f6f8, { roughness: 0.55 });

  addGroundShadow(root, 0.64, 0.28);

  const aimIndicator = buildStudentAimIndicator(cfg.accentColor);
  root.add(aimIndicator);

  // Legs (rounded CapsuleGeometry + Sphere/Box sneakers)
  const leftLeg = buildRoundedLeg(
    -0.16,
    0.66,
    pantsMat,
    shoeMat,
    soleMat,
    allowShadow,
    gearSpecs.footwear?.style,
    gearSpecs.footwear?.accentColor
  );
  const rightLeg = buildRoundedLeg(
    0.16,
    0.66,
    pantsMat,
    shoeMat,
    soleMat,
    allowShadow,
    gearSpecs.footwear?.style,
    gearSpecs.footwear?.accentColor
  );
  bodyGroup.add(leftLeg, rightLeg);

  // Organic rounded Torso + Belt + Collar + Lanyard
  const torso = makeMesh(
    sharedGeo('studentTorso', () => new THREE.CapsuleGeometry(0.28, 0.3, 8, 16)),
    shirtMat,
    allowShadow
  );
  torso.scale.set(1.06, 1, 0.74);
  torso.position.y = 1.01;

  const belt = makeMesh(
    sharedGeo('studentBelt', () => new THREE.CylinderGeometry(0.268, 0.268, 0.075, 16)),
    beltMat
  );
  belt.scale.set(1.07, 1, 0.78);
  belt.position.y = 0.74;

  const buckle = makeMesh(
    sharedGeo('beltBuckle', () => new THREE.BoxGeometry(0.085, 0.068, 0.035)),
    buckleMat
  );
  buckle.position.set(0, 0.74, 0.21);

  const collar = makeMesh(
    sharedGeo('studentCollar', () => new THREE.TorusGeometry(0.16, 0.042, 8, 16)),
    accentMat
  );
  collar.rotation.x = Math.PI / 2;
  collar.scale.set(1.05, 0.85, 1);
  collar.position.y = 1.35;

  const lanyard = makeMesh(
    sharedGeo('lanyard', () => new THREE.BoxGeometry(0.042, 0.3, 0.025)),
    accentMat
  );
  lanyard.position.set(0.085, 1.14, 0.195);

  const badge = makeMesh(
    sharedGeo('idBadge', () => new THREE.BoxGeometry(0.13, 0.17, 0.028)),
    getStdMat(0xffffff, { roughness: 0.45 })
  );
  badge.position.set(0.085, 0.96, 0.215);

  bodyGroup.add(torso, belt, buckle, collar, lanyard, badge);

  if (classId === 'health' && !gearSpecs.outfit) {
    const whiteMat = getStdMat(0xffffff, { roughness: 0.5 });
    const crossH = makeMesh(sharedGeo('healthCrossH', () => new THREE.BoxGeometry(0.16, 0.05, 0.04)), whiteMat);
    crossH.position.set(-0.1, 1.08, 0.22);
    const crossV = makeMesh(sharedGeo('healthCrossV', () => new THREE.BoxGeometry(0.05, 0.16, 0.04)), whiteMat);
    crossV.position.set(-0.1, 1.08, 0.22);
    bodyGroup.add(crossH, crossV);
  }

  // Outfit & Jewelry layers
  buildStudentOutfitAndJewelry(bodyGroup, gearSpecs.outfit, gearSpecs.jewelry, cfg.accentColor);

  // Backpack layer
  buildStudentBackpack(bodyGroup, gearSpecs.backpack, cfg.accentColor, allowShadow);

  // Expressive Head + Hair + Hat + Glasses
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.6, 0);
  buildOrganicHead(headGroup, {
    skinMat,
    skinToneHex: cust.skinTone,
    faceStyle: cust.faceStyle,
    facialHair: cust.facialHair,
    facialHairColor: cust.hairColor,
    hasBlush: true,
    allowShadow,
  });

  const hatSpec = gearSpecs.hat;
  const hasFullHat = Boolean(
    hatSpec || classId === 'art' || classId === 'maritime' || classId === 'agriculture'
  );
  buildHairMesh(headGroup, cust.hairStyle, cust.hairColor, allowShadow, hasFullHat);

  if (hatSpec) {
    buildHatAccessory(
      headGroup,
      hatSpec.style,
      hatSpec.primaryColor,
      hatSpec.accentColor ?? cfg.accentColor,
      allowShadow
    );
  } else {
    // Signature class headgear when no hat slot override is equipped
    if (classId === 'ict') {
      buildHatAccessory(headGroup, 'headphones', cfg.primaryColor, cfg.accentColor, allowShadow);
    } else if (classId === 'art') {
      buildHatAccessory(headGroup, 'beret', cfg.accentColor, cfg.primaryColor, allowShadow);
    } else if (classId === 'sports') {
      buildHatAccessory(headGroup, 'headband', cfg.primaryColor, cfg.accentColor, allowShadow);
    } else if (classId === 'maritime') {
      buildHatAccessory(headGroup, 'inspector_cap', 0xf7f5f0, 0x162436, allowShadow);
    } else if (classId === 'agriculture') {
      buildHatAccessory(headGroup, 'straw_hat', 0xe5c375, 0x5a7d32, allowShadow);
    }
  }

  const glassesSpec = gearSpecs.glasses;
  if (glassesSpec) {
    buildGlassesAccessory(
      headGroup,
      glassesSpec.style,
      glassesSpec.primaryColor,
      glassesSpec.accentColor ?? cfg.accentColor
    );
  } else if (classId === 'science') {
    buildGlassesAccessory(headGroup, 'goggles', cfg.primaryColor, cfg.accentColor);
  }

  bodyGroup.add(headGroup);

  // Arms + Class Weapon Prop
  const sleeveMat =
    gearSpecs.outfit?.style === 'super5_bomber'
      ? getStdMat(gearSpecs.outfit.accentColor ?? cfg.accentColor, { roughness: 0.62 })
      : shirtMat;
  const leftArm = buildRoundedArm(-0.37, 1.25, sleeveMat, skinMat, allowShadow, accentMat);
  const rightArm = buildRoundedArm(0.37, 1.25, sleeveMat, skinMat, allowShadow, accentMat);
  attachClassWeaponProp(rightArm, classId, allowShadow);
  bodyGroup.add(leftArm, rightArm);

  const { skateboardGroup, skateboardWheels } = buildStudentSkateboard(allowShadow);
  root.add(skateboardGroup);

  // Lit Cigarette prop near mouth (hidden unless Smoking buff active)
  const { cigaretteGroup, cigEmber } = buildStudentCigarette();
  cigaretteGroup.position.set(0.06, 1.5, 0.255);
  cigaretteGroup.rotation.set(0.18, 0.18, 0);
  bodyGroup.add(cigaretteGroup);

  const flashMaterials = [shirtMat, skinMat, accentMat];
  const baseEmissives = flashMaterials.map((m) => m.emissive.getHex());

  return {
    root,
    bodyGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    aimIndicator,
    skateboardGroup,
    skateboardWheels,
    cigaretteGroup,
    cigEmber,
    flashMaterials,
    baseEmissives,
  };
}

// ============================================================================
// BEGGAR & BOSS VISUAL CONFIGURATIONS (26 Types)
// ============================================================================

let hustlerVariantCounter = 0;

const TRACKSUIT_PALETTES = [
  { main: 0x2456a8, stripe: 0xf4e9d4, cap: 0xd94f45 },
  { main: 0xa44735, stripe: 0xdfaf39, cap: 0x262b35 },
  { main: 0x2a7a5c, stripe: 0xf4e9d4, cap: 0xdfaf39 },
  { main: 0x353b48, stripe: 0xff7b29, cap: 0x317c9c },
  { main: 0x6c3582, stripe: 0x8ef26b, cap: 0x1e222b },
] as const;

const VERY_DARK_SKIN_TONES = [0x361e12, 0x2c170d, 0x412516] as const;

function getBeggarScale(type: BeggarType): number {
  switch (type) {
    case 'boss_terminus':
    case 'boss_uom_driver':
      return 1.85;
    case 'boss_flyover_warden':
    case 'boss_sindku':
      return 1.76;
    case 'boss_aldo_kingpin':
    case 'boss_bouncer_knisja':
    case 'boss_two_euro':
    case 'boss_kiosk':
    case 'boss_serkin':
      return 1.72;
    case 'boss_smoker':
    case 'boss_triton':
    case 'boss_mosta_dean':
      return 1.64;
    case 'boss_stinky':
      return 1.58;
    case 'blocker':
      return 1.24;
    case 'swarmer':
      return 0.86;
    case 'hustler_dealer':
      return 0.98;
    default:
      return 1.0;
  }
}

/**
 * Mediterranean Mayhem organic Maltese beggars, Aldo Moro / Raħal Ġdid enemies & bosses.
 * Strictly shares all BufferGeometries and static Materials in module GPU caches, leaving
 * at most 2 lightweight non-shared materials per enemy for hit-flashing.
 */
export function createBeggarMesh(type: BeggarType): CharacterVisualHandle {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const isBoss = type.startsWith('boss_');
  const scale = getBeggarScale(type);
  const allowShadow = !isMobileViewport();

  // Slim/lean vs stocky silhouette multipliers
  const widthScale =
    type === 'hustler_dealer' || type === 'hustler'
      ? 0.9
      : type === 'boss_bouncer_knisja' || type === 'blocker'
        ? 1.16
        : 1.0;
  bodyGroup.scale.set(scale * widthScale, scale, scale);

  // Pick randomized colorway for street hustlers so crowds look organic & varied
  const variantIdx =
    type === 'hustler_street' || type === 'hustler_dealer' ? hustlerVariantCounter++ : 0;
  const trackSet = TRACKSUIT_PALETTES[variantIdx % TRACKSUIT_PALETTES.length];

  // Skin tone selection
  const skinHex =
    type === 'hustler_street' || type === 'hustler_dealer'
      ? VERY_DARK_SKIN_TONES[variantIdx % VERY_DARK_SKIN_TONES.length]
      : type === 'nanna'
        ? 0xdab294
        : type === 'bus_driver' || type === 'boss_uom_driver'
          ? 0x9c6b49
          : type === 'paola_local'
            ? 0xd5a47d
            : type === 'boss_aldo_kingpin'
              ? 0x3b2114
              : 0xcfa07a;

  const isTracksuitOrSuit =
    type === 'hustler_street' ||
    type === 'hustler_dealer' ||
    type === 'paola_local' ||
    type === 'mahmuga_regular' ||
    type === 'boss_aldo_kingpin' ||
    type === 'boss_bouncer_knisja' ||
    type === 'boss_sindku';

  const shirtHex =
    type === 'hustler'
      ? 0xd8cfb8
      : type === 'nanna'
        ? 0x564759
        : type === 'bus_driver' || type === 'boss_uom_driver'
          ? 0x6cb6eb
          : type === 'art_student' || type === 'boss_mosta_dean'
            ? 0x232830
            : type === 'hustler_street' || type === 'hustler_dealer'
              ? trackSet.main
              : type === 'paola_local'
                ? 0x8f4938
                : type === 'mahmuga_regular'
                  ? 0xc4a882
                  : type === 'boss_aldo_kingpin'
                    ? 0x1d2330
                    : type === 'boss_flyover_warden'
                      ? 0x252b36
                      : type === 'boss_bouncer_knisja'
                        ? 0x161920
                        : type === 'boss_sindku'
                          ? 0x1d3557
                          : 0xc9bfa6;

  const vestBaseHex =
    type === 'parker' || type === 'boss_serkin' || type === 'boss_flyover_warden'
      ? '#c8ef1f'
      : type === 'bus_driver' || type === 'boss_uom_driver'
        ? '#1a4973'
        : type === 'art_student'
          ? '#5e3c78'
          : type === 'boss_mosta_dean'
            ? '#1d222b'
            : type === 'tea_beggar'
              ? '#6e4e35'
              : type === 'classic'
                ? '#5b563c'
                : type === 'hustler'
                  ? '#c7bfa4'
                  : type === 'nanna'
                    ? '#3b3340'
                    : type === 'blocker'
                      ? '#5c4635'
                      : type === 'swarmer'
                        ? '#4b4e44'
                        : type === 'boss_stinky'
                          ? '#4c5e2c'
                          : type === 'boss_smoker'
                            ? '#5a5f66'
                            : type === 'boss_two_euro'
                              ? '#6b2242'
                              : '#4a3a2f';

  const patchHex =
    type === 'boss_stinky'
      ? '#6e8c35'
      : type === 'boss_smoker'
        ? '#5b6166'
        : type === 'boss_two_euro'
          ? '#d6a22b'
          : type === 'boss_triton'
            ? '#a86b3a'
            : type === 'boss_kiosk'
              ? '#8c4e66'
              : type === 'boss_terminus'
                ? '#2a6b73'
                : type === 'parker' || type === 'boss_serkin' || type === 'boss_flyover_warden'
                  ? '#eef5f7'
                  : type === 'art_student' || type === 'boss_mosta_dean'
                    ? '#ff70a6'
                    : '#7d6c4d';

  const pantsHex =
    type === 'hustler_street' || type === 'hustler_dealer'
      ? trackSet.main
      : type === 'boss_bouncer_knisja'
        ? 0x161920
        : type === 'boss_sindku'
          ? 0x1d2b40
          : type === 'boss_aldo_kingpin'
            ? 0x1c2029
            : type === 'nanna'
              ? 0x38323e
              : 0x3b3832;

  const shoeHex =
    type === 'hustler_dealer'
      ? 0xf4f6f8
      : type === 'boss_bouncer_knisja' || type === 'boss_sindku'
        ? 0x15171c
        : 0x2a241e;

  // Strictly <= 2 non-shared flash materials per enemy!
  const skinFlashMat = createFlashMat(skinHex, { roughness: 0.72 });
  const torsoFlashMat = isTracksuitOrSuit
    ? createFlashMat(shirtHex, { roughness: type === 'boss_bouncer_knisja' ? 0.58 : 0.74 })
    : createFlashMat(0xffffff, { map: getWornFabricTexture(vestBaseHex, patchHex), roughness: 0.86 });

  const shirtSharedMat = getStdMat(shirtHex, { roughness: 0.82 });
  const pantsMat = getStdMat(pantsHex, { roughness: 0.82 });
  const shoeMat = getStdMat(shoeHex, { roughness: 0.65 });
  const soleMat = getStdMat(
    type === 'hustler_dealer' ? trackSet.stripe : 0x1f1c18,
    { roughness: 0.6 }
  );
  const tinMat = getStdMat(0xb8bec2, { roughness: 0.38, metalness: 0.62 });

  addGroundShadow(root, 0.6 * scale, 0.26);

  // Boss Ring
  let bossRing: THREE.Object3D | undefined;
  if (isBoss) {
    const ringColor =
      type === 'boss_stinky'
        ? 0x7cd926
        : type === 'boss_smoker'
          ? 0x9aa3ab
          : type === 'boss_two_euro' || type === 'boss_aldo_kingpin' || type === 'boss_sindku'
            ? 0xf5c644
            : type === 'boss_flyover_warden'
              ? 0xff7b29
              : type === 'boss_bouncer_knisja'
                ? 0xd93644
                : 0xff5a36;
    const ringMat = sharedBasicMat(`bossRing:${ringColor.toString(16)}`, () => {
      return new THREE.MeshBasicMaterial({
        color: ringColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      });
    });
    const ring = new THREE.Mesh(
      sharedGeo('bossRing', () => new THREE.RingGeometry(1.12, 1.4, 24)),
      ringMat
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    root.add(ring);
    bossRing = ring;
  }

  // Legs
  const leftLeg = buildRoundedLeg(
    -0.15,
    0.64,
    pantsMat,
    shoeMat,
    soleMat,
    allowShadow,
    type === 'hustler_dealer' ? 'runners' : undefined,
    trackSet.stripe
  );
  const rightLeg = buildRoundedLeg(
    0.15,
    0.64,
    pantsMat,
    shoeMat,
    soleMat,
    allowShadow,
    type === 'hustler_dealer' ? 'runners' : undefined,
    trackSet.stripe
  );
  bodyGroup.add(leftLeg, rightLeg);

  // Tracksuit leg stripes
  if (type === 'hustler_street' || type === 'hustler_dealer' || type === 'boss_aldo_kingpin') {
    const legStripeMat = getStdMat(
      type === 'boss_aldo_kingpin' ? PALETTE.EURO_GOLD : trackSet.stripe,
      { roughness: 0.55 }
    );
    const stripeGeo = sharedGeo('trackLegStripe', () => new THREE.BoxGeometry(0.03, 0.34, 0.04));
    for (const [leg, sx] of [
      [leftLeg, -0.095],
      [rightLeg, 0.095],
    ] as const) {
      const s = makeMesh(stripeGeo, legStripeMat);
      s.position.set(sx, -0.24, 0);
      leg.add(s);
    }
  }

  // Torso (organic CapsuleGeometry)
  const isHeavy = type === 'blocker' || isBoss;
  const torsoGeo = isHeavy
    ? sharedGeo('beggarTorsoHeavy', () => new THREE.CapsuleGeometry(0.32, 0.28, 8, 16))
    : sharedGeo('beggarTorsoStd', () => new THREE.CapsuleGeometry(0.265, 0.28, 8, 16));

  const torso = makeMesh(torsoGeo, isTracksuitOrSuit ? torsoFlashMat : shirtSharedMat, allowShadow);
  torso.scale.set(1.06, 1, 0.75);
  torso.position.y = 0.98;

  const belt = makeMesh(
    sharedGeo(
      isHeavy ? 'beggarBeltHeavy' : 'beggarBeltStd',
      () => new THREE.CylinderGeometry(isHeavy ? 0.305 : 0.255, isHeavy ? 0.305 : 0.255, 0.075, 16)
    ),
    getStdMat(0x2b2017, { roughness: 0.72 })
  );
  belt.scale.set(1.07, 1, 0.8);
  belt.position.y = 0.72;

  bodyGroup.add(torso, belt);

  if (!isTracksuitOrSuit) {
    const vest = makeMesh(
      sharedGeo(
        isHeavy ? 'beggarVestHeavy' : 'beggarVestStd',
        () => new THREE.CapsuleGeometry(isHeavy ? 0.338 : 0.28, 0.24, 8, 16)
      ),
      torsoFlashMat,
      allowShadow
    );
    vest.scale.set(1.07, 1, 0.78);
    vest.position.y = 0.99;
    bodyGroup.add(vest);
  }

  // Distinct Torso & Body Silhouettes per Enemy / Boss Type
  if (type === 'blocker') {
    const strapMat = getStdMat(0x8a3a2b, { roughness: 0.75 });
    const strapGeo = sharedGeo('blockerStrap', () => new THREE.BoxGeometry(0.068, 0.48, 0.44));
    for (const sx of [-0.16, 0.16]) {
      const strap = makeMesh(strapGeo, strapMat);
      strap.position.set(sx, 1.0, 0);
      bodyGroup.add(strap);
    }
  } else if (type === 'nanna') {
    const shawl = makeMesh(
      sharedGeo('nannaShawl', () => new THREE.CylinderGeometry(0.32, 0.42, 0.26, 14)),
      getStdMat(0x2c2530, { roughness: 0.88 })
    );
    shawl.scale.set(1.1, 1, 0.82);
    shawl.position.y = 1.19;
    const skirt = makeMesh(
      sharedGeo('nannaSkirt', () => new THREE.CylinderGeometry(0.27, 0.4, 0.44, 14)),
      getStdMat(0x473a4c, { roughness: 0.86 })
    );
    skirt.position.y = 0.62;
    bodyGroup.add(shawl, skirt);
  } else if (type === 'hustler_street' || type === 'hustler_dealer') {
    const stripeMat = getStdMat(trackSet.stripe, { roughness: 0.55 });
    const collar = makeMesh(
      sharedGeo('hoodieCollar', () => new THREE.TorusGeometry(0.18, 0.052, 8, 14)),
      torsoFlashMat
    );
    collar.rotation.x = Math.PI / 2 + 0.15;
    collar.position.set(0, 1.32, -0.02);

    // Crossbody stash pouch
    const pouchStrap = makeMesh(
      sharedGeo('stashStrap', () => new THREE.TorusGeometry(0.28, 0.02, 6, 16)),
      getStdMat(0x16181e, { roughness: 0.7 })
    );
    pouchStrap.scale.set(1.05, 1.1, 0.76);
    pouchStrap.rotation.set(0.2, 0.1, -0.55);
    pouchStrap.position.y = 0.98;
    const pouch = makeMesh(
      sharedGeo('stashPouch', () => new THREE.CapsuleGeometry(0.08, 0.1, 4, 8)),
      stripeMat
    );
    pouch.rotation.z = Math.PI / 2 - 0.3;
    pouch.position.set(-0.14, 0.86, 0.21);
    bodyGroup.add(collar, pouchStrap, pouch);

    if (type === 'hustler_street') {
      const chain = makeMesh(
        sharedGeo('hustlerChain', () => new THREE.TorusGeometry(0.175, 0.022, 6, 14)),
        getStdMat(PALETTE.EURO_GOLD, { roughness: 0.28, metalness: 0.78 })
      );
      chain.rotation.x = Math.PI / 2 - 0.52;
      chain.position.set(0, 1.25, 0.065);
      bodyGroup.add(chain);
    }
  } else if (type === 'paola_local') {
    const knitTrim = makeMesh(
      sharedGeo('paolaCardiganTrim', () => new THREE.BoxGeometry(0.08, 0.44, 0.04)),
      getStdMat(PALETTE.WARM_CREAM, { roughness: 0.78 })
    );
    knitTrim.position.set(0, 0.98, 0.2);
    const scarf = makeMesh(
      sharedGeo('paolaCollar', () => new THREE.TorusGeometry(0.165, 0.04, 8, 14)),
      getStdMat(PALETTE.BALCONY_GREEN, { roughness: 0.75 })
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.32;
    bodyGroup.add(knitTrim, scarf);
  } else if (type === 'mahmuga_regular') {
    const hood = makeMesh(
      sharedGeo('mahmugaHood', () => new THREE.SphereGeometry(0.18, 10, 8)),
      getStdMat(0x8c3a2b, { roughness: 0.82 })
    );
    hood.scale.set(1.2, 0.75, 0.9);
    hood.position.set(0, 1.28, -0.2);
    const stain = makeMesh(
      sharedGeo('greaseSpot', () => new THREE.SphereGeometry(0.075, 8, 8)),
      getStdMat(0xd99b26, { roughness: 0.55 })
    );
    stain.scale.set(1.2, 0.9, 0.25);
    stain.position.set(-0.07, 0.95, 0.21);
    bodyGroup.add(hood, stain);
  } else if (type === 'boss_aldo_kingpin') {
    // Puffy varsity jacket ribs + massive sovereign gold chain
    const trimMat = getStdMat(PALETTE.EURO_GOLD, { roughness: 0.3, metalness: 0.75 });
    for (const ry of [0.84, 0.99, 1.14]) {
      const rib = makeMesh(
        sharedGeo('kingpinRib', () => new THREE.TorusGeometry(0.32, 0.028, 6, 16)),
        torsoFlashMat
      );
      rib.rotation.x = Math.PI / 2;
      rib.scale.set(1.08, 0.78, 1);
      rib.position.y = ry;
      bodyGroup.add(rib);
    }
    const chain = makeMesh(
      sharedGeo('kingpinChain', () => new THREE.TorusGeometry(0.21, 0.032, 8, 18)),
      trimMat
    );
    chain.rotation.x = Math.PI / 2 - 0.55;
    chain.position.set(0, 1.27, 0.08);
    const medal = makeMesh(
      sharedGeo('kingpinMedal', () => new THREE.CylinderGeometry(0.082, 0.082, 0.025, 14)),
      trimMat
    );
    medal.rotation.x = Math.PI / 2;
    medal.position.set(0, 1.08, 0.26);
    bodyGroup.add(chain, medal);
  } else if (type === 'boss_flyover_warden') {
    const reflectMat = getStdMat(0xf4f8ff, {
      roughness: 0.22,
      emissive: 0xc8ef1f,
      emissiveIntensity: 0.25,
    });
    for (const ry of [0.85, 1.05]) {
      const band = makeMesh(
        sharedGeo('wardenStripe', () => new THREE.TorusGeometry(0.335, 0.022, 6, 16)),
        reflectMat
      );
      band.rotation.x = Math.PI / 2;
      band.scale.set(1.08, 0.8, 1);
      band.position.y = ry;
      bodyGroup.add(band);
    }
  } else if (type === 'boss_bouncer_knisja') {
    const shirtV = makeMesh(
      sharedGeo('bouncerShirtV', () => new THREE.ConeGeometry(0.15, 0.34, 6)),
      getStdMat(0xf5f5f5, { roughness: 0.55 })
    );
    shirtV.rotation.x = Math.PI;
    shirtV.scale.set(1, 1, 0.38);
    shirtV.position.set(0, 1.18, 0.24);
    const tie = makeMesh(
      sharedGeo('bouncerTie', () => new THREE.BoxGeometry(0.055, 0.32, 0.03)),
      getStdMat(PALETTE.DANGER_RED, { roughness: 0.45 })
    );
    tie.position.set(0, 1.05, 0.255);
    bodyGroup.add(shirtV, tie);
  } else if (type === 'boss_sindku') {
    const shirtV = makeMesh(
      sharedGeo('bouncerShirtV', () => new THREE.ConeGeometry(0.15, 0.34, 6)),
      getStdMat(PALETTE.WARM_CREAM, { roughness: 0.55 })
    );
    shirtV.rotation.x = Math.PI;
    shirtV.scale.set(1, 1, 0.38);
    shirtV.position.set(0, 1.18, 0.24);
    bodyGroup.add(shirtV);

    // Ceremonial tri-band Maltese mayoral sash (#A44735 / #F4E9D4 / #DFAF39)
    const sashColors = [0xa44735, 0xf4e9d4, 0xdfaf39];
    for (let i = 0; i < 3; i++) {
      const band = makeMesh(
        sharedGeo('sindkuSashBand', () => new THREE.TorusGeometry(0.36, 0.028, 6, 18)),
        getStdMat(sashColors[i], { roughness: 0.5 })
      );
      band.scale.set(1.06, 1.14, 0.78);
      band.rotation.set(0.22, 0.14, -0.58);
      band.position.set((i - 1) * 0.036, 1.0, 0.015);
      bodyGroup.add(band);
    }
  }

  // Boss coat tails & Stinky aura
  if (
    isBoss &&
    type !== 'boss_aldo_kingpin' &&
    type !== 'boss_flyover_warden' &&
    type !== 'boss_bouncer_knisja'
  ) {
    const coat = makeMesh(
      sharedGeo('bossCoatTail', () => new THREE.CylinderGeometry(0.33, 0.43, 0.42, 14)),
      torsoFlashMat
    );
    coat.scale.set(1.08, 1, 0.78);
    coat.position.y = 0.64;
    bodyGroup.add(coat);
  }

  if (type === 'boss_stinky') {
    const stinkMat = getStdMat(0x7cd926, {
      roughness: 0.4,
      transparent: true,
      opacity: 0.55,
      emissive: 0x4b8f12,
      emissiveIntensity: 0.6,
    });
    const puffGeo = sharedGeo('stinkPuff', () => new THREE.SphereGeometry(0.11, 8, 8));
    for (const [px, py, pz] of [
      [-0.42, 1.25, -0.1],
      [0.42, 1.15, -0.15],
      [0.12, 1.55, -0.25],
    ] as const) {
      const puff = makeMesh(puffGeo, stinkMat);
      puff.position.set(px, py, pz);
      bodyGroup.add(puff);
    }
  }

  // Expressive Head + Beard + Hats/Shades
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.52, 0.04);
  const beggarFaceStyle: FaceStyleId =
    type === 'mahmuga_regular' || type === 'hustler_street' || type === 'hustler_dealer'
      ? 'cheeky'
      : type === 'paola_local' || type === 'nanna'
        ? 'happy'
        : isBoss
          ? 'determined'
          : 'cool';
  const beggarFacialHair: FacialHairId =
    type === 'nanna' || type === 'art_student' || type === 'hustler_dealer'
      ? 'none'
      : type === 'boss_sindku' || type === 'paola_local'
        ? 'moustache'
        : type === 'blocker' || type === 'boss_stinky' || type === 'boss_triton'
          ? 'full_beard'
          : 'stubble';

  buildOrganicHead(headGroup, {
    skinMat: skinFlashMat,
    skinToneHex: skinHex,
    faceStyle: beggarFaceStyle,
    facialHair: beggarFacialHair,
    facialHairColor: type === 'boss_sindku' ? 0xb8bdc7 : 0x453b32,
    hasBlush: type === 'nanna' || type === 'paola_local',
    allowShadow,
  });

  // Headgear per Beggar / Boss Type
  if (type === 'nanna') {
    buildHatAccessory(headGroup, 'headscarf', 0x2a232e, 0x5c4f63, allowShadow);
  } else if (type === 'art_student' || type === 'boss_mosta_dean') {
    buildHatAccessory(headGroup, 'beret', 0x7b2d8a, 0xff70a6, allowShadow);
  } else if (type === 'tea_beggar') {
    buildHatAccessory(headGroup, 'beanie', 0x5c422c, 0xa8825b, allowShadow);
  } else if (type === 'boss_terminus' || type === 'bus_driver' || type === 'boss_uom_driver') {
    buildHatAccessory(
      headGroup,
      'inspector_cap',
      0x163859,
      type === 'bus_driver' || type === 'boss_uom_driver' ? 0x52c43e : 0xf4c842,
      allowShadow
    );
  } else if (type === 'boss_two_euro') {
    buildHatAccessory(headGroup, 'inspector_cap', 0x6b2242, 0xf5c644, allowShadow);
  } else if (type === 'hustler_street') {
    buildHairMesh(headGroup, 'buzz', 0x16181e, allowShadow, true);
    if (variantIdx % 2 === 0) {
      buildHatAccessory(headGroup, 'flat_cap', trackSet.cap, trackSet.stripe, allowShadow);
    } else {
      buildHatAccessory(headGroup, 'beanie', trackSet.cap, trackSet.stripe, allowShadow);
    }
  } else if (type === 'hustler_dealer') {
    buildHairMesh(headGroup, 'short', 0x16181e, allowShadow, true);
    buildHatAccessory(headGroup, 'bandana', trackSet.cap, trackSet.stripe, allowShadow);
    buildGlassesAccessory(headGroup, 'oversized', 0x16181e, trackSet.stripe);
  } else if (type === 'paola_local') {
    buildHairMesh(headGroup, 'short', 0x4a3b32, allowShadow, false);
  } else if (type === 'mahmuga_regular') {
    buildHairMesh(headGroup, 'wavy', 0x2e231c, allowShadow, true);
    buildHatAccessory(headGroup, 'flat_cap', 0x5c4635, 0xd99b26, allowShadow);
  } else if (type === 'boss_aldo_kingpin') {
    buildHairMesh(headGroup, 'buzz', 0x16181e, allowShadow, true);
    buildHatAccessory(headGroup, 'crown', PALETTE.EURO_GOLD, PALETTE.TERRACOTTA, allowShadow);
    buildGlassesAccessory(headGroup, 'gold_shades', PALETTE.EURO_GOLD, 0x16181e);
  } else if (type === 'boss_flyover_warden') {
    buildHatAccessory(headGroup, 'hard_hat', 0xf2c229, 0x1e222b, allowShadow);
  } else if (type === 'boss_bouncer_knisja') {
    buildHairMesh(headGroup, 'buzz', 0x16181e, allowShadow, false);
    buildGlassesAccessory(headGroup, 'gold_shades', 0x181b22, 0x262b35);
    // Security earpiece
    const earpiece = makeMesh(
      sharedGeo('earpiece', () => new THREE.SphereGeometry(0.032, 8, 8)),
      getStdMat(0x14171c, { roughness: 0.4 })
    );
    earpiece.position.set(0.255, -0.02, 0.01);
    headGroup.add(earpiece);
  } else if (type === 'boss_sindku') {
    buildHairMesh(headGroup, 'short', 0xb8bdc7, allowShadow, false);
    buildGlassesAccessory(headGroup, 'round_specs', 0xd6eef5, PALETTE.EURO_GOLD);
  } else {
    // Classic Maltese berritta cap
    const capColor =
      type === 'parker' || type === 'boss_serkin' ? 0x2a2f36 : 0x3a3228;
    const capWrap = new THREE.Group();
    if (type === 'hustler') capWrap.rotation.y = Math.PI * 0.85;
    capWrap.rotation.z = type === 'hustler' ? -0.12 : 0.1;
    buildHatAccessory(capWrap, 'flat_cap', capColor, 0x26201a, allowShadow);
    headGroup.add(capWrap);
  }

  // Lit cigarette for Toni tas-Sigaretti & Il-Mahmuga Regular
  if (type === 'boss_smoker' || type === 'mahmuga_regular') {
    const cig = makeMesh(
      sharedGeo('enemyCig', () => new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8)),
      getStdMat(0xf5f5f5, { roughness: 0.55 })
    );
    cig.rotation.x = Math.PI / 2;
    cig.rotation.z = -0.2;
    cig.position.set(0.06, -0.08, 0.29);
    const ember = makeMesh(
      sharedGeo('enemyCigEmber', () => new THREE.SphereGeometry(0.028, 6, 6)),
      sharedBasicMat('enemyCigEmberMat', () => new THREE.MeshBasicMaterial({ color: 0xff5511 }))
    );
    ember.position.set(0.08, -0.08, 0.4);
    headGroup.add(cig, ember);
  }

  bodyGroup.add(headGroup);

  // Arms & Distinct Props
  const armSleeveMat = isTracksuitOrSuit ? torsoFlashMat : shirtSharedMat;
  const armCuffMat =
    type === 'hustler_street' || type === 'hustler_dealer'
      ? getStdMat(trackSet.stripe, { roughness: 0.55 })
      : type === 'boss_aldo_kingpin'
        ? getStdMat(PALETTE.EURO_GOLD, { roughness: 0.35, metalness: 0.65 })
        : undefined;

  const armX = isHeavy ? 0.38 : 0.33;
  const leftArm = buildRoundedArm(-armX, 1.2, armSleeveMat, skinFlashMat, allowShadow, armCuffMat);
  const rightArm = buildRoundedArm(armX, 1.2, armSleeveMat, skinFlashMat, allowShadow, armCuffMat);
  rightArm.position.z = 0.05;
  rightArm.rotation.x = -0.95;

  // Left-arm props
  if (type === 'nanna' || type === 'paola_local') {
    const bag = makeMesh(
      sharedGeo('nannaBag', () => new THREE.CapsuleGeometry(0.13, 0.14, 6, 10)),
      getStdMat(type === 'paola_local' ? 0x32665a : 0x7d6546, { roughness: 0.8 })
    );
    bag.position.set(-0.04, -0.62, 0.04);
    leftArm.add(bag);
  } else if (type === 'boss_two_euro') {
    const cupL = makeMesh(
      sharedGeo('bossTwoEuroTin', () => new THREE.CylinderGeometry(0.14, 0.11, 0.28, 10)),
      getStdMat(0xd9a838, { metalness: 0.65, roughness: 0.32 })
    );
    cupL.position.set(0, -0.52, 0.06);
    leftArm.add(cupL);
  }

  // Right-arm signature props
  if (type === 'blocker') {
    const caneMat = getStdMat(0x523118);
    const shaft = makeMesh(
      sharedGeo('caneShaft', () => new THREE.CylinderGeometry(0.036, 0.032, 0.94, 8)),
      caneMat,
      allowShadow
    );
    shaft.position.set(0, -0.68, 0.08);
    const crook = makeMesh(
      sharedGeo('caneCrook', () => new THREE.TorusGeometry(0.08, 0.03, 6, 10, Math.PI)),
      caneMat
    );
    crook.position.set(0, -0.22, 0.14);
    crook.rotation.y = Math.PI / 2;
    rightArm.add(shaft, crook);
  } else if (type === 'hustler') {
    const ticket = makeMesh(
      sharedGeo('busTicket', () => new THREE.BoxGeometry(0.16, 0.02, 0.22)),
      getStdMat(0xf5eed6)
    );
    ticket.position.set(0, -0.5, 0.08);
    rightArm.add(ticket);
  } else if (type === 'parker' || type === 'boss_serkin' || type === 'boss_flyover_warden') {
    rightArm.rotation.x = -1.55;
    const batonHandle = makeMesh(
      sharedGeo('batonHandle', () => new THREE.CylinderGeometry(0.032, 0.032, 0.18, 8)),
      getStdMat(0x1c2028)
    );
    batonHandle.position.set(0, -0.52, 0.06);
    const batonTip = makeMesh(
      sharedGeo('batonTip', () => new THREE.CylinderGeometry(0.038, 0.034, 0.34, 10)),
      getStdMat(
        type === 'parker' ? 0xeff75e : 0xff4c29,
        { emissive: type === 'parker' ? 0x626b14 : 0x8a1c08, emissiveIntensity: 0.45 }
      )
    );
    batonTip.position.set(0, -0.74, 0.06);
    rightArm.add(batonHandle, batonTip);
  } else if (type === 'tea_beggar') {
    const teacup = makeMesh(
      sharedGeo('teacup', () => new THREE.CylinderGeometry(0.08, 0.065, 0.16, 12)),
      getStdMat(0xf5e9d0, { roughness: 0.35 })
    );
    teacup.position.set(0, -0.49, 0.07);
    const tea = makeMesh(
      sharedGeo('teaLiquid', () => new THREE.CylinderGeometry(0.072, 0.072, 0.03, 12)),
      getStdMat(0x8a4818, { roughness: 0.2 })
    );
    tea.position.set(0, -0.42, 0.07);
    rightArm.add(teacup, tea);
  } else if (type === 'art_student' || type === 'boss_mosta_dean') {
    const camera = makeMesh(
      sharedGeo('dslrBody', () => new THREE.BoxGeometry(0.22, 0.16, 0.14)),
      getStdMat(0x1f2329)
    );
    camera.position.set(0, -0.48, 0.08);
    const lens = makeMesh(
      sharedGeo('dslrLens', () => new THREE.CylinderGeometry(0.055, 0.055, 0.12, 12)),
      getStdMat(0x3a4a5e, { metalness: 0.4 })
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, -0.48, 0.18);
    rightArm.add(camera, lens);
  } else if (type === 'mahmuga_regular') {
    // Questionable paper burger wrapper
    const wrap = makeMesh(
      sharedGeo('burgerWrap', () => new THREE.BoxGeometry(0.18, 0.1, 0.18)),
      getStdMat(0xf2e4c4, { roughness: 0.85 })
    );
    wrap.position.set(0, -0.5, 0.09);
    const patty = makeMesh(
      sharedGeo('burgerPatty', () => new THREE.CylinderGeometry(0.08, 0.08, 0.05, 10)),
      getStdMat(0x6e371b, { roughness: 0.75 })
    );
    patty.position.set(0, -0.46, 0.09);
    const cheese = makeMesh(
      sharedGeo('burgerCheese', () => new THREE.BoxGeometry(0.14, 0.02, 0.14)),
      getStdMat(0xf5c644, { roughness: 0.45 })
    );
    cheese.position.set(0, -0.43, 0.09);
    cheese.rotation.y = 0.4;
    rightArm.add(wrap, patty, cheese);
  } else if (type === 'boss_bouncer_knisja') {
    // Brass & crimson velvet-rope stanchion barrier post
    const brassMat = getStdMat(PALETTE.EURO_GOLD, { roughness: 0.28, metalness: 0.78 });
    const post = makeMesh(
      sharedGeo('stanchionPost', () => new THREE.CylinderGeometry(0.042, 0.048, 0.96, 10)),
      brassMat,
      allowShadow
    );
    post.position.set(0, -0.62, 0.08);
    const base = makeMesh(
      sharedGeo('stanchionBase', () => new THREE.CylinderGeometry(0.16, 0.18, 0.06, 12)),
      brassMat
    );
    base.position.set(0, -1.08, 0.08);
    const finial = makeMesh(
      sharedGeo('stanchionBall', () => new THREE.SphereGeometry(0.072, 10, 10)),
      brassMat
    );
    finial.position.set(0, -0.14, 0.08);
    const velvetRope = makeMesh(
      sharedGeo('velvetRope', () => new THREE.TorusGeometry(0.16, 0.026, 6, 12, Math.PI * 1.1)),
      getStdMat(PALETTE.DANGER_RED, { roughness: 0.78 })
    );
    velvetRope.position.set(0, -0.28, -0.06);
    velvetRope.rotation.y = Math.PI / 2;
    rightArm.add(post, base, finial, velvetRope);
  } else if (type === 'boss_sindku') {
    // Giant brass ceremonial key / seal of Raħal Ġdid
    const brassMat = getStdMat(PALETTE.EURO_GOLD, { roughness: 0.24, metalness: 0.82 });
    const keyShaft = makeMesh(
      sharedGeo('sindkuKeyShaft', () => new THREE.CylinderGeometry(0.036, 0.036, 0.78, 10)),
      brassMat,
      allowShadow
    );
    keyShaft.rotation.x = Math.PI / 2 - 0.25;
    keyShaft.position.set(0, -0.45, 0.32);
    const keyBow = makeMesh(
      sharedGeo('sindkuKeyBow', () => new THREE.TorusGeometry(0.11, 0.03, 8, 14)),
      brassMat
    );
    keyBow.position.set(0, -0.54, -0.04);
    const keyTooth = makeMesh(
      sharedGeo('sindkuKeyTooth', () => new THREE.BoxGeometry(0.05, 0.12, 0.1)),
      brassMat
    );
    keyTooth.position.set(0, -0.34, 0.64);
    rightArm.add(keyShaft, keyBow, keyTooth);
  } else if (type === 'paola_local') {
    const kinnie = makeMesh(
      sharedGeo('kinnieBottle', () => new THREE.CylinderGeometry(0.05, 0.05, 0.22, 10)),
      getStdMat(0xe87b24, { roughness: 0.35 })
    );
    kinnie.position.set(0, -0.5, 0.07);
    rightArm.add(kinnie);
  } else {
    const cupMat = isBoss ? getStdMat(0xd9a838, { metalness: 0.65, roughness: 0.32 }) : tinMat;
    const r = isBoss ? 0.13 : 0.085;
    const cup = makeMesh(
      sharedGeo(`beggarCup:${r}`, () => new THREE.CylinderGeometry(r * 1.15, r * 0.9, r * 2.2, 10)),
      cupMat
    );
    cup.position.set(0, -0.52, 0.06);
    rightArm.add(cup);
  }

  bodyGroup.add(leftArm, rightArm);

  // Strictly 2 flash materials per enemy!
  const flashMaterials = [torsoFlashMat, skinFlashMat];
  const baseEmissives = flashMaterials.map((m) => m.emissive.getHex());

  return {
    root,
    bodyGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    bossRing,
    flashMaterials,
    baseEmissives,
  };
}

// ============================================================================
// SUNGLASSES VENDOR MESH (Organic Mediterranean Mayhem + Gold Bling)
// ============================================================================

/** Builds a friendly street vendor carrying a tray of sunglasses with a glowing golden beacon ring. */
export function createSunglassesVendorMesh(): THREE.Group {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.name = 'vendorBody';
  root.add(body);

  const allowShadow = !isMobileViewport();

  const skinMat = getStdMat(0x4a2c1a, { roughness: 0.72 });
  const shirtMat = getStdMat(0x168f7f, { roughness: 0.65 });
  const goldTrimMat = getStdMat(0xf5c644, { metalness: 0.65, roughness: 0.28 });
  const pantsMat = getStdMat(0x1e2838, { roughness: 0.8 });
  const shoeMat = getStdMat(0xf2f4f8, { roughness: 0.58 });
  const soleMat = getStdMat(0xd9a838, { roughness: 0.45 });

  // Glow beacon ring on ground
  const ring = new THREE.Mesh(
    sharedGeo('vendorRing', () => new THREE.RingGeometry(1.1, 1.42, 28)),
    sharedBasicMat('vendorRingMat', () => {
      return new THREE.MeshBasicMaterial({
        color: 0xffd94a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      });
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  ring.name = 'vendorRing';
  root.add(ring);

  addGroundShadow(root, 0.68, 0.26);

  // Rounded Legs + white sneakers
  const leftLeg = buildRoundedLeg(-0.15, 0.68, pantsMat, shoeMat, soleMat, allowShadow, 'runners', 0xdfaf39);
  const rightLeg = buildRoundedLeg(0.15, 0.68, pantsMat, shoeMat, soleMat, allowShadow, 'runners', 0xdfaf39);
  body.add(leftLeg, rightLeg);

  // Organic Torso + gold collar + coin bling chain
  const torso = makeMesh(
    sharedGeo('vendorTorso', () => new THREE.CapsuleGeometry(0.29, 0.34, 8, 16)),
    shirtMat,
    allowShadow
  );
  torso.scale.set(1.06, 1, 0.75);
  torso.position.y = 1.04;

  const sash = makeMesh(
    sharedGeo('vendorCollar', () => new THREE.TorusGeometry(0.24, 0.036, 8, 16)),
    goldTrimMat
  );
  sash.rotation.x = Math.PI / 2;
  sash.scale.set(1.06, 0.78, 1);
  sash.position.y = 1.33;

  const chain = makeMesh(
    sharedGeo('vendorChain', () => new THREE.TorusGeometry(0.18, 0.02, 6, 16)),
    goldTrimMat
  );
  chain.rotation.x = Math.PI / 2 - 0.55;
  chain.position.set(0, 1.24, 0.08);

  const coinMedallion = makeMesh(
    sharedGeo('vendorCoin', () => new THREE.CylinderGeometry(0.062, 0.062, 0.022, 14)),
    goldTrimMat
  );
  coinMedallion.rotation.x = Math.PI / 2;
  coinMedallion.position.set(0, 1.08, 0.23);

  body.add(torso, sash, chain, coinMedallion);

  // Expressive Head + straw sunhat + wrap shades
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.66, 0);
  buildOrganicHead(headGroup, {
    skinMat,
    skinToneHex: 0x4a2c1a,
    faceStyle: 'happy',
    facialHair: 'moustache',
    facialHairColor: 0x1a1512,
    hasBlush: false,
    allowShadow,
  });
  buildHatAccessory(headGroup, 'straw_hat', 0xe5c485, 0xf5c644, allowShadow);
  buildGlassesAccessory(headGroup, 'gold_shades', 0xf5c644, 0x12151a);
  body.add(headGroup);

  // Rounded Arms holding forward tray of colourful sunglasses
  for (const sx of [-0.38, 0.38]) {
    const arm = buildRoundedArm(sx, 1.24, shirtMat, skinMat, allowShadow, goldTrimMat);
    arm.rotation.x = -0.85;
    body.add(arm);
  }

  const tray = makeMesh(
    sharedGeo('vendorTray', () => new THREE.BoxGeometry(0.76, 0.05, 0.44)),
    getStdMat(0x6b4122, { roughness: 0.7 }),
    allowShadow
  );
  tray.position.set(0, 1.06, 0.44);
  tray.rotation.x = 0.25;
  const cloth = makeMesh(
    sharedGeo('vendorCloth', () => new THREE.BoxGeometry(0.7, 0.02, 0.38)),
    getStdMat(0x1f3652, { roughness: 0.85 })
  );
  cloth.position.set(0, 1.09, 0.44);
  cloth.rotation.x = 0.25;
  body.add(tray, cloth);

  const shadeColors = [0xffd94a, 0x34d6c4, 0xff5e57, 0x11151c, 0xc97cff, 0x57b8ff];
  const pairGeo = sharedGeo('vendorShadePair', () => new THREE.BoxGeometry(0.16, 0.035, 0.09));
  for (let i = 0; i < 6; i++) {
    const col = Math.floor(i % 3) - 1;
    const row = Math.floor(i / 3) - 0.5;
    const pair = makeMesh(
      pairGeo,
      getStdMat(shadeColors[i], { metalness: 0.35, roughness: 0.22 })
    );
    pair.position.set(col * 0.21, 1.12 - row * 0.035, 0.44 + row * 0.14);
    pair.rotation.x = 0.25;
    body.add(pair);
  }

  return root;
}
