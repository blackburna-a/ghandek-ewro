import * as THREE from 'three';
import type {
  BeggarType,
  CharacterVisualHandle,
  ClassCustomisation,
  ClassId,
  CosmeticVisualSpec,
  EquipSlot,
} from '../types';
import { STUDENT_CLASSES } from '../data/config';
import { BEGGARS } from '../data/beggars';
import { disposeObject3D } from '../data/artDirection';
import { createDefaultClassCustomisation, GEAR_CATALOG } from '../data/items';
import {
  createStylizedBeggar,
  createStylizedFlowerSeller,
  createStylizedStudent,
  createStylizedVendor,
} from './StylizedCharacters';

const sharedGeoCache = new Map<string, THREE.BufferGeometry>();
const sharedBasicMatCache = new Map<string, THREE.MeshBasicMaterial>();

function sharedGeo<T extends THREE.BufferGeometry>(key: string, factory: () => T): T {
  const existing = sharedGeoCache.get(key);
  if (existing) return existing as T;
  const geo = factory();
  geo.userData.shared = true;
  sharedGeoCache.set(key, geo);
  return geo;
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

function disableShadowsIfMobile(root: THREE.Object3D): void {
  if (!isMobileViewport()) return;
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh) m.castShadow = false;
  });
}

function addGroundShadow(root: THREE.Group, radius: number, opacity = 0.27): void {
  const shadow = new THREE.Mesh(
    sharedGeo(`shadow:${radius.toFixed(2)}`, () => new THREE.CircleGeometry(radius, 20)),
    sharedBasicMat(`shadowMat:${opacity.toFixed(2)}`, () => {
      return new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity,
        depthWrite: false,
      });
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);
}

/** Dispose per-instance geometries/materials on a CharacterVisualHandle while preserving shared caches. */
export function disposeCharacterVisual(visual: CharacterVisualHandle): void {
  if (!visual?.root) return;
  disposeObject3D(visual.root);
}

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

/**
 * Scratch-modeled Quaternius-style articulated student character with customisation,
 * all 6 cosmetic/stat equipment slots, class weapon, skateboard, cigarette, and hit-flash support.
 */
export function createStudentMesh(
  classId: ClassId,
  customisation?: ClassCustomisation
): CharacterVisualHandle {
  const cfg = STUDENT_CLASSES[classId];
  const def = createDefaultClassCustomisation(classId);
  const gender = customisation?.gender === 'female' ? 'female' : 'male';
  const char = createStylizedStudent(classId, { ...def, ...customisation, gender }, gender);
  disableShadowsIfMobile(char.root);
  addGroundShadow(char.root, 0.64, 0.28);

  const aimIndicator = new THREE.Group();
  const aimMat = sharedBasicMat(`aimRing:${cfg.accentColor.toString(16)}`, () => {
    return new THREE.MeshBasicMaterial({
      color: cfg.accentColor,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    });
  });
  const aimArrowMat = sharedBasicMat(`aimArrow:${cfg.accentColor.toString(16)}`, () => {
    return new THREE.MeshBasicMaterial({
      color: cfg.accentColor,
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
  char.root.add(aimIndicator);

  return {
    root: char.root,
    bodyGroup: char.bodyGroup,
    leftArm: char.leftUpperArm,
    rightArm: char.rightUpperArm,
    leftLeg: char.leftThigh,
    rightLeg: char.rightThigh,
    weaponSocket: char.weaponSocket,
    aimIndicator,
    skateboardGroup: char.skateboardGroup,
    skateboardWheels: char.skateboardWheels,
    scooterGroup: char.scooterGroup,
    rarityAuraGroup: char.rarityAuraGroup,
    cigaretteGroup: char.cigaretteGroup,
    cigEmber: char.cigEmber,
    flashMaterials: char.flashMaterials,
    baseEmissives: char.baseEmissives,
  };
}

let beggarVariantCounter = 0;
const headHeights = new Map<string, number>();

export function enemyLabelHeight(visual: CharacterVisualHandle): number {
  return (visual.headHeight ?? 2.1) * visual.root.scale.y + 0.22;
}

/**
 * Scratch-modeled Quaternius-style articulated beggar or boss mesh with rotating
 * subtle appearance variants for common plaza mobs and scaled boss rigs.
 */
export function createBeggarMesh(type: BeggarType): CharacterVisualHandle {
  const def = BEGGARS[type];
  const variant = beggarVariantCounter++ % 3;
  const char = createStylizedBeggar(type, variant);
  // Cache the head and hat height before elite and event-specific scaling.
  const key = type + ':' + variant;
  let headHeight = headHeights.get(key);
  if (headHeight === undefined) {
    char.head.updateWorldMatrix(true, true);
    headHeight = new THREE.Box3().setFromObject(char.head).max.y / char.root.scale.y;
    headHeights.set(key, headHeight);
  }
  disableShadowsIfMobile(char.root);

  const s = def.isBoss ? Math.min(1.5, char.baseScale) : 1.0;
  addGroundShadow(char.root, 0.56 * s, 0.25);

  return {
    root: char.root,
    bodyGroup: char.bodyGroup,
    leftArm: char.leftUpperArm,
    rightArm: char.rightUpperArm,
    leftLeg: char.leftThigh,
    rightLeg: char.rightThigh,
    headHeight,
    bossRing: char.ringMesh,
    flashMaterials: char.flashMaterials,
    baseEmissives: char.baseEmissives,
  };
}

/** Builds the friendly sunglasses vendor carrying a colourful tray with a glowing golden ring. */
export function createSunglassesVendorMesh(): THREE.Group {
  const char = createStylizedVendor();
  disableShadowsIfMobile(char.root);
  char.bodyGroup.name = 'vendorBody';
  addGroundShadow(char.root, 0.68, 0.26);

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
  char.root.add(ring);

  return char.root;
}

export function createFlowerSellerMesh(): THREE.Group {
  const char = createStylizedFlowerSeller();
  disableShadowsIfMobile(char.root);
  char.bodyGroup.name = 'flowerSellerBody';
  addGroundShadow(char.root, 0.68, 0.26);

  const ring = new THREE.Mesh(
    sharedGeo('vendorRing', () => new THREE.RingGeometry(1.1, 1.42, 28)),
    sharedBasicMat('flowerRingMat', () => {
      return new THREE.MeshBasicMaterial({
        color: 0xe63956,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.88,
      });
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  ring.name = 'flowerSellerRing';
  char.root.add(ring);

  return char.root;
}
