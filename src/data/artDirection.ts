import * as THREE from 'three';
import type { ItemRarity } from '../types';

/** Mediterranean Mayhem official palette — Maltese Limestone & Vintage Poster tones. */
export const PALETTE = {
  LIMESTONE: 0xe5c69b,
  LIMESTONE_WARM: 0xd9b582,
  LIMESTONE_SHADOW: 0xb99665,
  WARM_CREAM: 0xf4e9d4,
  BALCONY_GREEN: 0x32665a,
  TERRACOTTA: 0xa44735,
  HARBOUR_BLUE: 0x317c9c,
  EURO_GOLD: 0xdfaf39,
  DARK_INK: 0x262b35,
  DANGER_RED: 0xd94f45,
  SEA_FOAM: 0x5ca4be,
  OLIVE_LEAF: 0x557a46,
  TARMAC_WARM: 0x414650,
  NIGHT_SKY: 0x0b1526,
  NIGHT_FOG: 0x101c30,
  NIGHT_LAMP: 0xffc864,
} as const;

export const PALETTE_CSS = {
  limestone: '#E5C69B',
  warmCream: '#F4E9D4',
  balconyGreen: '#32665A',
  terracotta: '#A44735',
  harbourBlue: '#317C9C',
  euroGold: '#DFAF39',
  darkInk: '#262B35',
  dangerRed: '#D94F45',
} as const;

export interface ItemRarityStyle {
  id: ItemRarity;
  label: string;
  malteseLabel: string;
  color: string;
  bgTint: string;
  borderColor: string;
  hex: number;
}

export const ITEM_RARITY_META: Record<ItemRarity, ItemRarityStyle> = {
  common: {
    id: 'common',
    label: 'Common',
    malteseLabel: 'Komuni',
    color: '#D5C7AE',
    bgTint: 'rgba(229, 198, 155, 0.14)',
    borderColor: '#9B896D',
    hex: 0xd5c7ae,
  },
  uncommon: {
    id: 'uncommon',
    label: 'Uncommon',
    malteseLabel: 'Mhux Ħażin',
    color: '#4CC9A7',
    bgTint: 'rgba(50, 102, 90, 0.28)',
    borderColor: '#4CC9A7',
    hex: 0x4cc9a7,
  },
  rare: {
    id: 'rare',
    label: 'Rare',
    malteseLabel: 'Rari',
    color: '#5DB8E6',
    bgTint: 'rgba(49, 124, 156, 0.28)',
    borderColor: '#5DB8E6',
    hex: 0x5db8e6,
  },
  epic: {
    id: 'epic',
    label: 'Epic',
    malteseLabel: 'Ostja Tajjeb!',
    color: '#E07A5F',
    bgTint: 'rgba(164, 71, 53, 0.3)',
    borderColor: '#E07A5F',
    hex: 0xe07a5f,
  },
  legendary: {
    id: 'legendary',
    label: 'Legendary',
    malteseLabel: 'Tad-Duluri!',
    color: '#DFAF39',
    bgTint: 'rgba(223, 175, 57, 0.26)',
    borderColor: '#F5CB5C',
    hex: 0xdfaf39,
  },
};

export interface StylizedMaterialOptions {
  color: THREE.ColorRepresentation;
  roughness?: number;
  metalness?: number;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  map?: THREE.Texture | null;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  flatShading?: boolean;
  shared?: boolean;
}

/**
 * Create a clean, warm Mediterranean Mayhem MeshStandardMaterial.
 * Avoids harsh plastic specular glare while preserving cartoon silhouette readability.
 */
export function createStylizedMaterial(opts: StylizedMaterialOptions): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: opts.color,
    roughness: opts.roughness ?? 0.72,
    metalness: opts.metalness ?? 0.06,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    map: opts.map ?? null,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
    flatShading: opts.flatShading ?? false,
  });
  if (opts.shared) {
    mat.userData.shared = true;
  }
  return mat;
}

const _warmTint = new THREE.Color(PALETTE.WARM_CREAM);

/**
 * Harmonize imported external GLB materials so different asset packs share
 * cohesive roughness, warmth, and lighting response in Mediterranean Mayhem.
 */
export function harmonizeMaterial(
  mat: THREE.Material,
  options?: { colorOverride?: THREE.ColorRepresentation; emissiveHint?: THREE.ColorRepresentation; emissiveIntensity?: number }
): THREE.Material {
  if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
    mat.roughness = Math.max(0.55, Math.min(0.9, mat.roughness || 0.72));
    mat.metalness = Math.min(0.28, mat.metalness || 0.08);
    if (options?.colorOverride !== undefined) {
      mat.color.set(options.colorOverride);
    } else if (!mat.map) {
      mat.color.lerp(_warmTint, 0.08);
    }
    if (options?.emissiveHint !== undefined) {
      mat.emissive.set(options.emissiveHint);
      mat.emissiveIntensity = options.emissiveIntensity ?? 0.3;
    }
    mat.needsUpdate = true;
  }
  return mat;
}

/**
 * Safely dispose non-shared geometries and materials from an Object3D subtree
 * to prevent mobile WebGL GPU memory leaks across long sessions.
 */
export function disposeObject3D(obj: THREE.Object3D, forceDisposeShared = false): void {
  obj.userData.disposed = true;
  obj.traverse((child) => {
    child.userData.disposed = true;
    const mesh = child as THREE.Mesh;
    if (mesh.geometry && (forceDisposeShared || !mesh.geometry.userData?.shared)) {
      mesh.geometry.dispose();
    }
    const mat = (mesh as { material?: THREE.Material | THREE.Material[] }).material;
    if (Array.isArray(mat)) {
      for (const m of mat) {
        if (m && (forceDisposeShared || !m.userData?.shared)) {
          m.dispose();
        }
      }
    } else if (mat && (forceDisposeShared || !mat.userData?.shared)) {
      mat.dispose();
    }
  });
}
