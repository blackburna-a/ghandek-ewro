import { isMonster, MONSTER_FLAVOURS, type MonsterFlavour } from '../data/monster';
import * as THREE from 'three';
import type { ArenaObstacle, WeatherEventKind } from '../types';
import { AssetRegistry } from '../assets/AssetRegistry';
import { DetailedModelManager } from '../assets/DetailedModelManager';
import { PALETTE } from '../data/artDirection';
import { getBcrsTicketTexture } from '../utils/textures';

export type ProjectileKind =
  | 'brush_wave'
  | 'coin'
  | 'kinnie_orb'
  | 'phone_beam'
  | 'guilt_orb'
  | 'cane_wave'
  | 'smoke_puff'
  | 'two_euro_coin'
  | 'slingshot_bolt'
  | 'lab_flask'
  | 'firework'
  | 'prickly_pear';

export interface ProjectileInstance {
  id: number;
  kind: ProjectileKind;
  x: number;
  y?: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  damage: number;
  knockback: number;
  pierceLeft: number;
  life: number;
  maxLife: number;
  fromEnemy: boolean;
  color: number;
  scale: number;
  slowAmount?: number;
  confuseDuration?: number;
  ricochetLeft?: number;
  stealEuros?: number;
  ownerId?: string;
  sourceKey?: string;
  hitIds: Set<number>;
  mesh: THREE.Object3D;
}

export interface HazardZone {
  id: number;
  kind: 'stink' | 'smoke' | 'flask_splash' | 'dirt_patch' | 'grease_slick';
  x: number;
  y?: number;
  z: number;
  radius: number;
  dps: number;
  slowFactor: number;
  fromPlayer: boolean;
  ownerId?: string;
  sourceKey?: string;
  life: number;
  maxLife: number;
  mesh: THREE.Mesh;
  puffTimer: number;
}

export interface TelegraphZone {
  x: number;
  z: number;
  radius: number;
  life: number;
  maxLife: number;
  outerMesh: THREE.Mesh;
  innerMesh: THREE.Mesh;
  onTrigger: () => void;
}

export type PickupKind =
  | 'xp'
  | 'euro'
  | 'pastizzi'
  | 'imqaret'
  | 'bcrs_ticket'
  | 'cigarette'
  | 'skateboard'
  | 'e_scooter'
  | MonsterFlavour
  | 'carrot'
  | 'brick'
  | 'fireworks_box'
  | 'lottery_ticket'
  | 'ingredient'
  | 'boss_chest';

export interface PickupInstance {
  id: number;
  kind: PickupKind;
  x: number;
  y?: number;
  z: number;
  value: number;
  life: number;
  bobPhase: number;
  magnetized?: boolean;
  mesh: THREE.Object3D;
}

export function isSpecialPickupKind(kind: PickupKind): boolean {
  return kind !== 'xp' && kind !== 'euro';
}

const SPECIAL_PICKUP_BEACON_COLORS: Record<Exclude<PickupKind, 'xp' | 'euro'>, number> = {
  pastizzi: 0x3ef29b,
  imqaret: 0xffd94a,
  bcrs_ticket: 0x26d97f,
  cigarette: 0xd9f7ff,
  skateboard: 0xff5a36,
  e_scooter: 0x39ff88,
  monster_original: MONSTER_FLAVOURS.monster_original.color,
  monster_ultra: MONSTER_FLAVOURS.monster_ultra.color,
  monster_mango: MONSTER_FLAVOURS.monster_mango.color,
  carrot: 0xff8c2b,
  brick: 0xf5b851,
  fireworks_box: 0xff4d6d,
  lottery_ticket: 0xffdf4a,
  ingredient: 0x4cc9a7,
  boss_chest: 0xffd94a,
};

/**
 * Shared 3D pickup visual builder (used by both Host EffectsManager and Co-op ClientMirror).
 * All special drops receive an unmistakable double ground halo, vertical light beacon,
 * and hovering diamond marker so players can spot them effortlessly amidst chaos.
 */
export function buildPickupVisualMesh(
  kind: PickupKind,
  tier = 1,
  shared?: {
    xpGeo?: THREE.BufferGeometry;
    xpTierMats?: THREE.MeshStandardMaterial[];
    pastizziGeo?: THREE.BufferGeometry;
    pastizziMat?: THREE.MeshStandardMaterial;
    bcrsCardGeo?: THREE.BufferGeometry;
    bcrsCardMat?: THREE.MeshStandardMaterial;
    euroMat?: THREE.MeshStandardMaterial;
  }
): THREE.Object3D {
  const dmm = DetailedModelManager.getInstance();
  const useDetailed = dmm.hasModel(kind);
  const sharedGeoSet = new Set<THREE.BufferGeometry>();
  if (shared?.xpGeo) sharedGeoSet.add(shared.xpGeo);
  if (shared?.pastizziGeo) sharedGeoSet.add(shared.pastizziGeo);
  if (shared?.bcrsCardGeo) sharedGeoSet.add(shared.bcrsCardGeo);
  const sharedMatSet = new Set<THREE.Material>();
  if (shared?.xpTierMats) for (const m of shared.xpTierMats) sharedMatSet.add(m);
  if (shared?.pastizziMat) sharedMatSet.add(shared.pastizziMat);
  if (shared?.bcrsCardMat) sharedMatSet.add(shared.bcrsCardMat);
  if (shared?.euroMat) sharedMatSet.add(shared.euroMat);

  if (kind === 'xp') {
    const xpColors = [0x39e5c6, 0x3ef26e, 0xffd644, 0xe55cff];
    const xpScales = [1.0, 1.24, 1.48, 1.72];
    const idx = Math.max(0, Math.min(3, tier - 1));
    const buildFallback = () => {
      const m = new THREE.Mesh(
        shared?.xpGeo ?? new THREE.OctahedronGeometry(0.24, 1),
        shared?.xpTierMats?.[idx] ??
          new THREE.MeshStandardMaterial({ color: xpColors[idx], emissive: xpColors[idx], emissiveIntensity: 0.45, roughness: 0.25 })
      );
      m.scale.setScalar(xpScales[idx]);
      return m;
    };
    if (!useDetailed) return buildFallback();

    const container = new THREE.Group();
    const targetSize = [0.55, 0.72, 0.9, 1.08][idx];
    const detailed = dmm.cloneNormalizedSync('xp', targetSize);
    if (detailed) {
      detailed.position.y -= targetSize * 0.35;
      container.add(detailed);
    } else {
      const fb = buildFallback();
      container.add(fb);
      dmm.whenLoaded('xp', () => {
        if (container.userData.disposed) return;
        const swap = dmm.cloneNormalizedSync('xp', targetSize);
        if (!swap) return;
        swap.position.y -= targetSize * 0.35;
        container.remove(fb);
        disposeObject3D(fb, sharedGeoSet, sharedMatSet);
        container.add(swap);
      });
    }
    return container;
  }

  if (kind === 'euro') {
    const buildFallback = () => {
      const g = new THREE.Group();
      const count = tier === 1 ? 1 : tier === 2 ? 3 : tier === 3 ? 5 : 7;
      const mat =
        tier >= 4
          ? new THREE.MeshStandardMaterial({ color: 0xffe45e, emissive: 0xb87e0a, metalness: 0.78, roughness: 0.2 })
          : (shared?.euroMat ??
              new THREE.MeshStandardMaterial({ color: 0xf7c93d, emissive: 0x735208, roughness: 0.28, metalness: 0.55 }));
      const r = tier >= 4 ? 0.34 : tier >= 3 ? 0.29 : 0.24;
      for (let i = 0; i < count; i++) {
        const coin = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.065, 14), mat);
        coin.position.set((i % 2 === 0 ? 0.02 : -0.02) * (tier >= 2 ? 1 : 0), i * 0.075 - 0.1, 0);
        if (tier === 1) coin.rotation.x = Math.PI / 2;
        g.add(coin);
      }
      return g;
    };
    if (!useDetailed) return buildFallback();

    const container = new THREE.Group();
    const idx = Math.max(0, Math.min(3, tier - 1));
    const targetSize = [0.55, 0.72, 0.88, 1.05][idx];
    const detailed = dmm.cloneNormalizedSync('euro', targetSize);
    if (detailed) {
      detailed.position.y -= 0.15;
      container.add(detailed);
    } else {
      const fb = buildFallback();
      container.add(fb);
      dmm.whenLoaded('euro', () => {
        if (container.userData.disposed) return;
        const swap = dmm.cloneNormalizedSync('euro', targetSize);
        if (!swap) return;
        swap.position.y -= 0.15;
        container.remove(fb);
        disposeObject3D(fb, sharedGeoSet, sharedMatSet);
        container.add(swap);
      });
    }
    return container;
  }

  const root = new THREE.Group();
  const propGroup = new THREE.Group();
  propGroup.scale.setScalar(1.35);

  const attachProceduralSpecial = (target: THREE.Group) => {
    if (kind === 'bcrs_ticket') {
      const card = new THREE.Mesh(
        shared?.bcrsCardGeo ?? new THREE.BoxGeometry(0.46, 0.68, 0.05),
        shared?.bcrsCardMat ??
          new THREE.MeshStandardMaterial({
            map: getBcrsTicketTexture(),
            emissive: 0x106640,
            emissiveIntensity: 0.55,
            roughness: 0.3,
          })
      );
      card.position.y = 0.22;
      target.add(card);
    } else if (kind === 'cigarette') {
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.075, 0.62, 10),
        new THREE.MeshStandardMaterial({ color: 0xf7f7f5, emissive: 0x444444, roughness: 0.55 })
      );
      body.rotation.z = Math.PI / 2.4;
      const filter = new THREE.Mesh(
        new THREE.CylinderGeometry(0.078, 0.078, 0.2, 10),
        new THREE.MeshStandardMaterial({ color: 0xd99b43, roughness: 0.65 })
      );
      filter.rotation.z = Math.PI / 2.4;
      filter.position.set(-0.26, -0.07, 0);
      const ember = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xff511f })
      );
      ember.position.set(0.28, 0.075, 0);
      target.add(body, filter, ember);
    } else if (kind === 'skateboard') {
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(1.02, 0.08, 0.38),
        new THREE.MeshStandardMaterial({ color: 0xe64833, emissive: 0x7a1a0d, emissiveIntensity: 0.45, roughness: 0.38 })
      );
      const grip = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.025, 0.32),
        new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.9 })
      );
      grip.position.y = 0.052;
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x57d4ff, emissive: 0x146d8c, roughness: 0.3 });
      for (const [wx, wz] of [
        [-0.31, 0.18],
        [0.31, 0.18],
        [-0.31, -0.18],
        [0.31, -0.18],
      ]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 8), wheelMat);
        w.rotation.x = Math.PI / 2;
        w.position.set(wx, -0.08, wz);
        target.add(w);
      }
      target.add(deck, grip);
    } else if (isMonster(kind)) {
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.55, 12),
        new THREE.MeshStandardMaterial({ color: MONSTER_FLAVOURS[kind].color }));
      can.position.y = 0.22;
      target.add(can);
    } else if (kind === 'e_scooter') {
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.075, 0.28),
        new THREE.MeshStandardMaterial({ color: 0x19232c, roughness: 0.42 })
      );
      const mintAccent = new THREE.MeshStandardMaterial({
        color: 0x39ff88,
        emissive: 0x14994b,
        emissiveIntensity: 0.65,
        roughness: 0.3,
      });
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.03, 0.31), mintAccent);
      strip.position.y = 0.01;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.88, 8), mintAccent);
      stem.position.set(0.38, 0.44, 0);
      stem.rotation.z = 0.15;
      const bar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 0.46, 8),
        new THREE.MeshStandardMaterial({ color: 0x1e252e, roughness: 0.5 })
      );
      bar.rotation.x = Math.PI / 2;
      bar.position.set(0.32, 0.86, 0);
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x11151a, roughness: 0.8 });
      for (const wx of [-0.36, 0.38]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 10), wheelMat);
        w.rotation.x = Math.PI / 2;
        w.position.set(wx, -0.06, 0);
        target.add(w);
      }
      target.add(deck, strip, stem, bar);
    } else if (kind === 'imqaret') {
      const crust = new THREE.Mesh(
        new THREE.BoxGeometry(0.52, 0.18, 0.52),
        new THREE.MeshStandardMaterial({ color: 0xd9862b, emissive: 0x733b05, emissiveIntensity: 0.55, roughness: 0.42 })
      );
      crust.rotation.y = Math.PI / 4;
      const filling = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.2, 0.32),
        new THREE.MeshStandardMaterial({ color: 0x42200a, roughness: 0.72 })
      );
      filling.rotation.y = Math.PI / 4;
      target.add(crust, filling);
    } else if (kind === 'carrot') {
      const rootCone = new THREE.Mesh(
        new THREE.ConeGeometry(0.17, 0.68, 10),
        new THREE.MeshStandardMaterial({ color: 0xff7b1c, emissive: 0x8c3204, emissiveIntensity: 0.5, roughness: 0.4 })
      );
      rootCone.rotation.z = Math.PI * 0.72;
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x35c953, emissive: 0x157028, roughness: 0.5 });
      for (const ang of [-0.3, 0, 0.3]) {
        const frond = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.28, 0.075), leafMat);
        frond.position.set(0.26, 0.18, Math.sin(ang) * 0.09);
        frond.rotation.z = -0.5 + ang;
        target.add(frond);
      }
      target.add(rootCone);
    } else if (kind === 'brick') {
      const block = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.35, 0.38),
        new THREE.MeshStandardMaterial({ color: 0xe3b172, emissive: 0x704114, emissiveIntensity: 0.45, roughness: 0.65 })
      );
      const holeMat = new THREE.MeshStandardMaterial({ color: 0x3d2410, roughness: 0.9 });
      for (const hx of [-0.16, 0.16]) {
        const core = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.37, 0.2), holeMat);
        core.position.x = hx;
        target.add(core);
      }
      target.add(block);
    } else if (kind === 'fireworks_box') {
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 0.45, 0.6),
        new THREE.MeshStandardMaterial({ color: 0xd92b2b, emissive: 0x730f0f, emissiveIntensity: 0.5, roughness: 0.4 })
      );
      const ribbon = new THREE.Mesh(
        new THREE.BoxGeometry(0.64, 0.13, 0.64),
        new THREE.MeshStandardMaterial({ color: 0xffd94a, emissive: 0x996d08, roughness: 0.3 })
      );
      const tubeCols = [0xff4d6d, 0x34d6c4, 0xffd94a, 0xc77dff];
      for (let i = 0; i < 4; i++) {
        const tx = i % 2 === 0 ? -0.15 : 0.15;
        const tz = i < 2 ? -0.15 : 0.15;
        const tube = new THREE.Mesh(
          new THREE.CylinderGeometry(0.068, 0.068, 0.3, 8),
          new THREE.MeshStandardMaterial({ color: tubeCols[i], emissive: tubeCols[i], emissiveIntensity: 0.55 })
        );
        tube.position.set(tx, 0.28, tz);
        target.add(tube);
      }
      target.add(crate, ribbon);
    } else if (kind === 'lottery_ticket') {
      const card = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.78, 0.055),
        new THREE.MeshStandardMaterial({
          color: 0xdfaf39,
          emissive: 0x8f5b0a,
          emissiveIntensity: 0.65,
          metalness: 0.45,
          roughness: 0.28,
        })
      );
      card.position.y = 0.24;
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.64, 0.16, 0.068),
        new THREE.MeshStandardMaterial({ color: 0xa44735, emissive: 0x5c190d, roughness: 0.4 })
      );
      stripe.position.y = 0.42;
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14, 0),
        new THREE.MeshStandardMaterial({ color: 0xfff3a6, emissive: 0xd9a01c, emissiveIntensity: 0.75 })
      );
      star.position.set(0, 0.14, 0.04);
      target.add(card, stripe, star);
    } else if (kind === 'ingredient') {
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.44, 0.36),
        new THREE.MeshStandardMaterial({ color: 0xc9965b, emissive: 0x523414, emissiveIntensity: 0.35, roughness: 0.72 })
      );
      crate.position.y = 0.16;
      const herb = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0x4cc9a7, emissive: 0x1a7055, emissiveIntensity: 0.4, roughness: 0.5 })
      );
      herb.position.set(0.08, 0.42, 0);
      const tomato = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xd94f45, emissive: 0x731812, emissiveIntensity: 0.4, roughness: 0.4 })
      );
      tomato.position.set(-0.1, 0.4, 0.05);
      target.add(crate, herb, tomato);
    } else if (kind === 'boss_chest') {
      const chestWood = new THREE.MeshStandardMaterial({ color: 0x6b3a1c, roughness: 0.68 });
      const chestGold = new THREE.MeshStandardMaterial({
        color: PALETTE.EURO_GOLD,
        emissive: 0x80560a,
        emissiveIntensity: 0.45,
        metalness: 0.65,
        roughness: 0.3,
      });
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 0.52), chestWood);
      base.position.y = 0.05;
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.76, 8, 1, false, 0, Math.PI), chestWood);
      lid.rotation.z = Math.PI / 2;
      lid.position.y = 0.26;
      const band1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.54, 0.56), chestGold);
      band1.position.set(-0.22, 0.14, 0);
      const band2 = band1.clone();
      band2.position.x = 0.22;
      const lock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.08), chestGold);
      lock.position.set(0, 0.18, 0.28);
      target.add(base, lid, band1, band2, lock);
    } else {
      const m = new THREE.Mesh(
        shared?.pastizziGeo ?? new THREE.SphereGeometry(0.24, 12, 10),
        shared?.pastizziMat ??
          new THREE.MeshStandardMaterial({ color: 0xf2b544, emissive: 0x804c0a, emissiveIntensity: 0.45, roughness: 0.48 })
      );
      m.scale.set(1.45, 0.78, 1.0);
      target.add(m);
    }
  };

  if (useDetailed) {
    const targetSize = kind === 'boss_chest' || kind === 'e_scooter' || kind === 'skateboard' ? 1.15 : 0.95;
    const detailed = dmm.cloneNormalizedSync(kind, targetSize);
    if (detailed) {
      propGroup.scale.setScalar(1);
      detailed.position.y = -0.22;
      propGroup.add(detailed);
    } else {
      attachProceduralSpecial(propGroup);
      dmm.whenLoaded(kind, () => {
        if (root.userData.disposed) return;
        const swap = dmm.cloneNormalizedSync(kind, targetSize);
        if (!swap) return;
        const prevChildren = [...propGroup.children];
        propGroup.clear();
        for (const ch of prevChildren) disposeObject3D(ch, sharedGeoSet, sharedMatSet);
        propGroup.scale.setScalar(1);
        swap.position.y = -0.22;
        propGroup.add(swap);
      });
    }
  } else {
    attachProceduralSpecial(propGroup);
  }
  root.add(propGroup);

  // High-visibility glow aura, ground ring, vertical light beacon & hovering diamond marker
  const col = SPECIAL_PICKUP_BEACON_COLORS[kind];
  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.64, 0.92, 24),
    new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
  );
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = -0.34;

  const innerDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.64, 24),
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.26, depthWrite: false })
  );
  innerDisc.rotation.x = -Math.PI / 2;
  innerDisc.position.y = -0.35;

  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.42, 3.8, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beacon.position.y = 1.55;
  beacon.name = 'pickupBeacon';

  const marker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshBasicMaterial({ color: col })
  );
  marker.position.y = 1.85;
  marker.name = 'pickupMarker';

  root.add(outerRing, innerDisc, beacon, marker);
  return root;
}

export interface ParticleInstance {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  fromPlayer: boolean;
  mesh: THREE.Mesh;
}

export interface RingEffect {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  fromPlayer: boolean;
}

export interface ShockDomeEffect {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxRadius: number;
  fromPlayer: boolean;
}

export interface PillarEffect {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  fromPlayer: boolean;
}

export interface SlashEffect {
  mesh: THREE.Mesh;
  startAngle: number;
  sweepAngle: number;
  life: number;
  maxLife: number;
  fromPlayer: boolean;
}

/** Recursively disposes non-shared Three.js geometries and materials on removed objects. */
export function disposeObject3D(
  obj: THREE.Object3D,
  sharedGeos?: Set<THREE.BufferGeometry>,
  sharedMats?: Set<THREE.Material>
): void {
  obj.userData.disposed = true;
  obj.traverse((child) => {
    child.userData.disposed = true;
    const mesh = child as THREE.Mesh;
    if (
      mesh.geometry &&
      !mesh.geometry.userData?.shared &&
      (!sharedGeos || !sharedGeos.has(mesh.geometry))
    ) {
      mesh.geometry.dispose();
    }
    const m = mesh.material;
    if (m) {
      const mats = Array.isArray(m) ? m : [m];
      for (const mat of mats) {
        if (!mat.userData?.shared && (!sharedMats || !sharedMats.has(mat))) {
          mat.dispose();
        }
      }
    }
  });
}

/** Recursively sets opacity multiplier & visibility on an Object3D tree for player effect opacity slider. */
export function applyObjectOpacity(obj: THREE.Object3D, alpha: number): void {
  obj.visible = alpha > 0.015;
  if (!obj.visible) return;
  obj.traverse((child) => {
    const m = (child as THREE.Mesh).material;
    if (!m) return;
    const mats = Array.isArray(m) ? m : [m];
    for (const mat of mats) {
      const mAny = mat as THREE.MeshStandardMaterial & { userData: { baseOpacity?: number } };
      if (mAny.userData.baseOpacity === undefined) {
        mAny.userData.baseOpacity = mAny.opacity ?? 1;
      }
      mAny.transparent = true;
      mAny.opacity = (mAny.userData.baseOpacity ?? 1) * alpha;
    }
  });
}

/**
 * Builds a sleek 3D Tallinja bus card mesh used by both CombatSystem and Co-op ClientMirror.
 */
export function buildTallinjaCardMesh(): THREE.Group {
  const g = new THREE.Group();
  const card = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.08, 0.7),
    new THREE.MeshStandardMaterial({
      color: 0x10b8a8,
      emissive: 0x064f48,
      roughness: 0.38,
    })
  );
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.49, 0.09, 0.16),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x264440,
      roughness: 0.45,
    })
  );
  stripe.position.z = -0.14;
  const chip = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.095, 0.14),
    new THREE.MeshStandardMaterial({
      color: 0xffd94a,
      emissive: 0x6b4f0c,
      metalness: 0.55,
      roughness: 0.25,
    })
  );
  chip.position.set(-0.1, 0, 0.12);
  g.add(card, stripe, chip);
  return g;
}

/**
 * Builds sleek, multi-part 3D stylized projectiles instead of basic primitives.
 */
export function buildProjectileVisualMesh(
  kind: ProjectileKind,
  color: number,
  scale: number,
  vx: number,
  vz: number,
  fromEnemy: boolean
): THREE.Object3D {
  const yaw = -Math.atan2(vx, vz);

  if (kind === 'brush_wave') {
    const g = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.TorusGeometry(0.56 * scale, 0.065 * scale, 8, 20, Math.PI * 0.85),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 })
    );
    core.rotation.x = Math.PI / 2;
    const echo = new THREE.Mesh(
      new THREE.TorusGeometry(0.42 * scale, 0.04 * scale, 6, 16, Math.PI * 0.72),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 })
    );
    echo.rotation.x = Math.PI / 2;
    echo.rotation.z = 0.1;
    g.add(core, echo);
    g.rotation.y = Math.atan2(vx, vz) - Math.PI * 0.42;
    return g;
  }

  if (kind === 'coin' || kind === 'two_euro_coin') {
    const g = new THREE.Group();
    const isTwoEuro = kind === 'two_euro_coin';
    const r = (isTwoEuro ? 0.34 : 0.26) * scale;
    const outer = new THREE.Mesh(
      new THREE.TorusGeometry(r * 0.78, r * 0.24, 8, 18),
      new THREE.MeshStandardMaterial({
        color: isTwoEuro ? 0xcfd6de : 0xf7c93d,
        emissive: isTwoEuro ? 0x3b4959 : 0x735208,
        metalness: 0.78,
        roughness: 0.22,
      })
    );
    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.68, r * 0.68, r * 0.24, 16),
      new THREE.MeshStandardMaterial({
        color: isTwoEuro ? 0xf7c93d : 0xd9a838,
        emissive: 0x6b4d09,
        metalness: 0.72,
        roughness: 0.24,
      })
    );
    inner.rotation.x = Math.PI / 2;
    g.add(outer, inner);
    return g;
  }

  if (kind === 'slingshot_bolt') {
    const g = new THREE.Group();
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.11 * scale, 0.34 * scale, 10),
      new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0x8a5e08, metalness: 0.85, roughness: 0.18 })
    );
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 0.22 * scale;
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055 * scale, 0.04 * scale, 0.48 * scale, 8),
      new THREE.MeshStandardMaterial({ color, metalness: 0.7, roughness: 0.25 })
    );
    shaft.rotation.x = Math.PI / 2;
    const finMat = new THREE.MeshBasicMaterial({ color: 0x57d4ff, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
    const finH = new THREE.Mesh(new THREE.PlaneGeometry(0.24 * scale, 0.2 * scale), finMat);
    finH.rotation.x = Math.PI / 2;
    finH.position.z = -0.18 * scale;
    g.add(tip, shaft, finH);
    g.rotation.y = Math.atan2(vx, vz);
    return g;
  }

  if (kind === 'lab_flask') {
    const g = new THREE.Group();
    const liquid = new THREE.Mesh(
      new THREE.ConeGeometry(0.24 * scale, 0.34 * scale, 12),
      new THREE.MeshStandardMaterial({ color, emissive: 0x17804f, roughness: 0.2, transparent: true, opacity: 0.9 })
    );
    liquid.position.y = -0.04 * scale;
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075 * scale, 0.085 * scale, 0.2 * scale, 10),
      new THREE.MeshStandardMaterial({ color: 0xdff7ff, roughness: 0.15, transparent: true, opacity: 0.72 })
    );
    neck.position.y = 0.2 * scale;
    const cork = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08 * scale, 0.065 * scale, 0.09 * scale, 8),
      new THREE.MeshStandardMaterial({ color: 0xb5834a, roughness: 0.8 })
    );
    cork.position.y = 0.32 * scale;
    g.add(liquid, neck, cork);
    return g;
  }

  if (kind === 'kinnie_orb') {
    const g = new THREE.Group();
    const drop = new THREE.Mesh(
      new THREE.SphereGeometry(0.2 * scale, 12, 10),
      new THREE.MeshStandardMaterial({ color, emissive: 0x993e08, roughness: 0.22, metalness: 0.1 })
    );
    drop.scale.set(0.9, 0.9, 1.35);
    const bubbleA = new THREE.Mesh(
      new THREE.SphereGeometry(0.08 * scale, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffd68a, transparent: true, opacity: 0.82 })
    );
    bubbleA.position.set(0.08 * scale, 0.06 * scale, -0.22 * scale);
    const bubbleB = new THREE.Mesh(
      new THREE.SphereGeometry(0.06 * scale, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 })
    );
    bubbleB.position.set(-0.07 * scale, -0.04 * scale, -0.3 * scale);
    g.add(drop, bubbleA, bubbleB);
    g.rotation.y = Math.atan2(vx, vz);
    return g;
  }

  if (kind === 'firework') {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11 * scale, 0.11 * scale, 0.46 * scale, 10),
      new THREE.MeshStandardMaterial({ color: 0xeb3b2d, emissive: 0x6e150e, roughness: 0.35 })
    );
    body.rotation.x = Math.PI / 2;
    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.125 * scale, 0.24 * scale, 10),
      new THREE.MeshStandardMaterial({ color: 0xffd147, emissive: 0x855a07, roughness: 0.3 })
    );
    nose.rotation.x = Math.PI / 2;
    nose.position.z = 0.34 * scale;
    const flare = new THREE.Mesh(
      new THREE.SphereGeometry(0.13 * scale, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xff9f43, transparent: true, opacity: 0.92 })
    );
    flare.position.z = -0.28 * scale;
    g.add(body, nose, flare);
    g.rotation.y = Math.atan2(vx, vz);
    return g;
  }

  if (kind === 'prickly_pear') {
    const g = new THREE.Group();
    const pear = new THREE.Mesh(
      new THREE.SphereGeometry(0.22 * scale, 10, 8),
      new THREE.MeshStandardMaterial({ color, emissive: 0x613008, roughness: 0.55 })
    );
    pear.scale.set(0.88, 1.0, 1.25);
    const spineMat = new THREE.MeshBasicMaterial({ color: 0xffe488 });
    for (const [sx, sy, sz] of [
      [0.18, 0.08, 0],
      [-0.18, 0.08, 0],
      [0, 0.18, 0.08],
      [0, -0.15, -0.06],
    ] as [number, number, number][]) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.03 * scale, 0.14 * scale, 5), spineMat);
      sp.position.set(sx * scale, sy * scale, sz * scale);
      sp.lookAt(sx * 3, sy * 3, sz * 3);
      sp.rotateX(Math.PI / 2);
      g.add(sp);
    }
    g.add(pear);
    return g;
  }

  if (kind === 'phone_beam') {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry((0.18 + i * 0.12) * scale, 0.035 * scale, 6, 12, Math.PI * 0.7),
        new THREE.MeshBasicMaterial({ color: i === 0 ? 0xffffff : color, transparent: true, opacity: 0.9 - i * 0.18 })
      );
      arc.rotation.x = Math.PI / 2;
      arc.rotation.z = -Math.PI * 0.35;
      arc.position.z = -i * 0.08 * scale;
      g.add(arc);
    }
    g.rotation.y = Math.atan2(vx, vz) - Math.PI * 0.5;
    return g;
  }

  if (kind === 'smoke_puff') {
    const g = new THREE.Group();
    const smokeMat = new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.72, roughness: 0.95 });
    for (const [px, py, pz, r] of [
      [0, 0, 0, 0.34],
      [0.2, 0.08, 0.1, 0.24],
      [-0.18, -0.04, 0.12, 0.22],
    ]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r * scale, 8, 8), smokeMat);
      puff.position.set(px * scale, py * scale, pz * scale);
      g.add(puff);
    }
    return g;
  }

  if (kind === 'cane_wave') {
    const m = new THREE.Mesh(
      new THREE.TorusGeometry(0.45 * scale, 0.075 * scale, 7, 16, Math.PI * 0.9),
      new THREE.MeshStandardMaterial({ color, emissive: 0x45220c, roughness: 0.45 })
    );
    m.rotation.x = Math.PI / 2;
    m.rotation.z = yaw - Math.PI * 0.95;
    return m;
  }

  // Guilt orb / generic stylized orb with glowing halo ring
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22 * scale, 1),
    new THREE.MeshStandardMaterial({
      color,
      emissive: fromEnemy ? 0x6b143b : color,
      emissiveIntensity: 0.55,
      roughness: 0.25,
    })
  );
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.3 * scale, 0.035 * scale, 6, 16),
    new THREE.MeshBasicMaterial({ color: fromEnemy ? 0xff70a6 : 0xffffff, transparent: true, opacity: 0.75 })
  );
  halo.rotation.x = Math.PI / 2;
  g.add(core, halo);
  return g;
}

export interface DecoyInstance {
  x: number;
  z: number;
  life: number;
  mesh: THREE.Group;
}

interface SpeechBubbleRef {
  el: HTMLDivElement;
  worldPos: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface FloatingTextRef {
  el: HTMLDivElement;
  worldPos: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface StampedeHorseUnit {
  group: THREE.Group;
  legs: THREE.Mesh[];
  wheels: THREE.Object3D[];
  mixer: THREE.AnimationMixer | null;
  phaseOffset: number;
  x: number;
  z: number;
  angle: number;
  yaw: number;
}

interface KarozzinStampedeEffect {
  group: THREE.Group;
  horses: StampedeHorseUnit[];
  cx: number;
  cz: number;
  baseRadius: number;
  elapsed: number;
  approachDur: number;
  circleDur: number;
  duration: number;
  dustTimer: number;
}

interface ApartmentDebrisChunk {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  rz: number;
  halfH: number;
  life: number;
  maxLife: number;
}

interface DustCloudPuff {
  mesh: THREE.Mesh;
  vx: number;
  vz: number;
  vy: number;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface ApartmentDropEffect {
  group: THREE.Group;
  building: THREE.Group;
  ring: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  debris: ApartmentDebrisChunk[];
  dustClouds: DustCloudPuff[];
  x: number;
  z: number;
  scale: number;
  startY: number;
  isBoss: boolean;
  elapsed: number;
  warnDur: number;
  fallDur: number;
  landHoldDur: number;
  debrisDur: number;
  totalDur: number;
  impacted: boolean;
  crumbled: boolean;
}

interface FestaNukeEffect {
  x: number;
  z: number;
  elapsed: number;
  duration: number;
  nextBurst: number;
  burstIndex: number;
}

/**
 * Manages smooth stylized 3D projectiles, pickups, soft particles, expanding rings,
 * and pooled DOM screen-space speech bubbles & floating damage numbers.
 */
export class EffectsManager {
  readonly root = new THREE.Group();
  readonly projectiles: ProjectileInstance[] = [];
  readonly pickups: PickupInstance[] = [];
  readonly decoys: DecoyInstance[] = [];
  readonly hazardZones: HazardZone[] = [];
  private readonly telegraphs: TelegraphZone[] = [];
  private readonly particles: ParticleInstance[] = [];
  private readonly rings: RingEffect[] = [];
  private readonly shockDomes: ShockDomeEffect[] = [];
  private readonly pillars: PillarEffect[] = [];
  private readonly slashes: SlashEffect[] = [];
  private readonly stampedes: KarozzinStampedeEffect[] = [];
  private readonly apartments: ApartmentDropEffect[] = [];
  private readonly festaNukes: FestaNukeEffect[] = [];
  private readonly fallingFish: {
    group: THREE.Group;
    fishMesh: THREE.Group;
    ring: THREE.Mesh;
    x: number;
    z: number;
    scale: number;
    isBoss: boolean;
    splashRadius: number;
    elapsed: number;
    fallDur: number;
    flapDur: number;
    impacted: boolean;
    onImpact?: (x: number, z: number) => void;
  }[] = [];
  private readonly rainStreaks: THREE.Mesh[] = [];
  private readonly heatWisps: THREE.Mesh[] = [];
  private readonly lightningBolts: { line: THREE.Line; life: number; maxLife: number }[] = [];
  private activeWeather: WeatherEventKind = 'none';
  private weatherIsNight = false;

  private readonly sharedGeos = new Set<THREE.BufferGeometry>();
  private readonly sharedMats = new Set<THREE.Material>();
  private readonly burstMatCache = new Map<string, THREE.MeshBasicMaterial>();
  private readonly debrisGeo = new THREE.BoxGeometry(1, 1, 1);
  private readonly dustSphereGeo = new THREE.SphereGeometry(0.95, 10, 8);

  private readonly overlayLayer: HTMLDivElement;
  private readonly speechBubbles: SpeechBubbleRef[] = [];
  private readonly floatingTexts: FloatingTextRef[] = [];
  private readonly playerLabelMap = new Map<string, HTMLDivElement>();
  private nextEntityId = 1;
  effectOpacity = 1.0;

  private readonly projVec = new THREE.Vector3();

  private readonly particleGeo = new THREE.SphereGeometry(0.11, 8, 8);
  private readonly xpGeo = new THREE.OctahedronGeometry(0.24, 1);
  private readonly pastizziGeo = new THREE.SphereGeometry(0.2, 12, 10);
  private readonly bcrsCardGeo = new THREE.BoxGeometry(0.46, 0.68, 0.05);

  private readonly xpTierMats: THREE.MeshStandardMaterial[] = [
    new THREE.MeshStandardMaterial({ color: 0x39e5c6, emissive: 0x0e7369, roughness: 0.25 }), // Tier 1: Cyan
    new THREE.MeshStandardMaterial({ color: 0x3ef26e, emissive: 0x107a2c, roughness: 0.22 }), // Tier 2: Emerald
    new THREE.MeshStandardMaterial({ color: 0xffd644, emissive: 0x996b08, roughness: 0.2 }), // Tier 3: Gold
    new THREE.MeshStandardMaterial({ color: 0xe55cff, emissive: 0x801099, roughness: 0.18 }), // Tier 4: Magenta
  ];
  private readonly euroMat = new THREE.MeshStandardMaterial({
    color: 0xf7c93d,
    emissive: 0x735208,
    roughness: 0.28,
    metalness: 0.55,
  });
  private readonly pastizziMat = new THREE.MeshStandardMaterial({
    color: 0xe8a846,
    emissive: 0x5c3609,
    roughness: 0.55,
  });
  private bcrsCardMat: THREE.MeshStandardMaterial | null = null;

  constructor(overlayLayer: HTMLDivElement) {
    this.overlayLayer = overlayLayer;
    this.sharedGeos.add(this.particleGeo);
    this.sharedGeos.add(this.xpGeo);
    this.sharedGeos.add(this.pastizziGeo);
    this.sharedGeos.add(this.bcrsCardGeo);
    this.sharedGeos.add(this.debrisGeo);
    this.sharedGeos.add(this.dustSphereGeo);
    for (const m of this.xpTierMats) this.sharedMats.add(m);
    this.sharedMats.add(this.euroMat);
    this.sharedMats.add(this.pastizziMat);
  }

  setEffectOpacity(opacity: number): void {
    this.effectOpacity = Math.max(0, Math.min(1, opacity));
    for (const p of this.projectiles) {
      if (!p.fromEnemy) applyObjectOpacity(p.mesh, this.effectOpacity);
    }
    for (const r of this.rings) {
      if (r.fromPlayer) r.mesh.visible = this.effectOpacity > 0.015;
    }
    for (const d of this.shockDomes) {
      if (d.fromPlayer) d.mesh.visible = this.effectOpacity > 0.015;
    }
    for (const pl of this.pillars) {
      if (pl.fromPlayer) pl.mesh.visible = this.effectOpacity > 0.015;
    }
    for (const sl of this.slashes) {
      if (sl.fromPlayer) sl.mesh.visible = this.effectOpacity > 0.015;
    }
    for (const h of this.hazardZones) {
      if (h.fromPlayer) h.mesh.visible = this.effectOpacity > 0.015;
    }
  }

  removeProjectileAt(index: number): void {
    const p = this.projectiles[index];
    if (!p) return;
    this.root.remove(p.mesh);
    disposeObject3D(p.mesh, this.sharedGeos, this.sharedMats);
    this.projectiles.splice(index, 1);
  }

  removePickupAt(index: number): void {
    const pk = this.pickups[index];
    if (!pk) return;
    this.root.remove(pk.mesh);
    disposeObject3D(pk.mesh, this.sharedGeos, this.sharedMats);
    this.pickups.splice(index, 1);
  }

  clearAll(): void {
    for (const p of this.projectiles) {
      this.root.remove(p.mesh);
      disposeObject3D(p.mesh, this.sharedGeos, this.sharedMats);
    }
    this.projectiles.length = 0;

    for (const pk of this.pickups) {
      this.root.remove(pk.mesh);
      disposeObject3D(pk.mesh, this.sharedGeos, this.sharedMats);
    }
    this.pickups.length = 0;

    for (const d of this.decoys) {
      this.root.remove(d.mesh);
      disposeObject3D(d.mesh, this.sharedGeos, this.sharedMats);
    }
    this.decoys.length = 0;

    for (const h of this.hazardZones) {
      this.root.remove(h.mesh);
      disposeObject3D(h.mesh, this.sharedGeos, this.sharedMats);
    }
    this.hazardZones.length = 0;

    for (const tg of this.telegraphs) {
      this.root.remove(tg.outerMesh);
      this.root.remove(tg.innerMesh);
      disposeObject3D(tg.outerMesh, this.sharedGeos, this.sharedMats);
      disposeObject3D(tg.innerMesh, this.sharedGeos, this.sharedMats);
    }
    this.telegraphs.length = 0;

    for (const pt of this.particles) {
      this.root.remove(pt.mesh);
      disposeObject3D(pt.mesh, this.sharedGeos, this.sharedMats);
    }
    this.particles.length = 0;

    for (const r of this.rings) {
      this.root.remove(r.mesh);
      disposeObject3D(r.mesh, this.sharedGeos, this.sharedMats);
    }
    this.rings.length = 0;

    for (const d of this.shockDomes) {
      this.root.remove(d.mesh);
      disposeObject3D(d.mesh, this.sharedGeos, this.sharedMats);
    }
    this.shockDomes.length = 0;

    for (const pl of this.pillars) {
      this.root.remove(pl.mesh);
      disposeObject3D(pl.mesh, this.sharedGeos, this.sharedMats);
    }
    this.pillars.length = 0;

    for (const sl of this.slashes) {
      this.root.remove(sl.mesh);
      disposeObject3D(sl.mesh, this.sharedGeos, this.sharedMats);
    }
    this.slashes.length = 0;

    for (const st of this.stampedes) {
      for (const h of st.horses) {
        if (h.mixer) AssetRegistry.getInstance().unregisterMixer(h.mixer);
      }
      this.root.remove(st.group);
      disposeObject3D(st.group, this.sharedGeos, this.sharedMats);
    }
    this.stampedes.length = 0;

    for (const ap of this.apartments) {
      this.root.remove(ap.group);
      disposeObject3D(ap.group, this.sharedGeos, this.sharedMats);
    }
    this.apartments.length = 0;
    this.festaNukes.length = 0;

    for (const f of this.fallingFish) {
      this.root.remove(f.group);
      disposeObject3D(f.group, this.sharedGeos, this.sharedMats);
    }
    this.fallingFish.length = 0;

    for (const b of this.lightningBolts) {
      this.root.remove(b.line);
      b.line.geometry.dispose();
      (b.line.material as THREE.Material).dispose();
    }
    this.lightningBolts.length = 0;
    this.setWeatherVisual('none', false);

    for (const b of this.speechBubbles) b.el.remove();
    this.speechBubbles.length = 0;

    for (const f of this.floatingTexts) f.el.remove();
    this.floatingTexts.length = 0;

    for (const lbl of this.playerLabelMap.values()) lbl.remove();
    this.playerLabelMap.clear();
  }

  syncPlayerLabels(
    entries: { id: string; text: string; x: number; y: number; z: number; downed: boolean }[],
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number
  ): void {
    const activeIds = new Set<string>();
    for (const e of entries) {
      activeIds.add(e.id);
      let el = this.playerLabelMap.get(e.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'player-nameplate';
        this.overlayLayer.appendChild(el);
        this.playerLabelMap.set(e.id, el);
      }
      el.textContent = e.text;
      el.classList.toggle('downed', e.downed);
      this.projVec.set(e.x, e.y, e.z).project(camera);
      if (this.projVec.z > 1) {
        el.style.display = 'none';
      } else {
        el.style.display = 'block';
        const sx = (this.projVec.x * 0.5 + 0.5) * width;
        const sy = (-this.projVec.y * 0.5 + 0.5) * height;
        el.style.transform = `translate(-50%, -100%) translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
      }
    }
    for (const [id, el] of this.playerLabelMap.entries()) {
      if (!activeIds.has(id)) {
        el.remove();
        this.playerLabelMap.delete(id);
      }
    }
  }

  spawnProjectile(opts: Omit<ProjectileInstance, 'id' | 'hitIds' | 'mesh' | 'maxLife' | 'scale'> & { color: number; scale?: number }): void {
    const scale = opts.scale ?? 1;
    const mesh = buildProjectileVisualMesh(opts.kind, opts.color, scale, opts.vx, opts.vz, opts.fromEnemy);
    if (!opts.fromEnemy) {
      applyObjectOpacity(mesh, this.effectOpacity);
    }

    const py = opts.y ?? 0;
    mesh.position.set(opts.x, py + 1.0, opts.z);
    this.root.add(mesh);

    this.projectiles.push({
      ...opts,
      y: py,
      id: this.nextEntityId++,
      scale,
      maxLife: opts.life,
      hitIds: new Set(),
      mesh,
    });
  }

  spawnHazardZone(
    kind: 'stink' | 'smoke' | 'flask_splash' | 'dirt_patch' | 'grease_slick',
    x: number,
    z: number,
    radius: number,
    dps: number,
    life: number,
    fromPlayer = false,
    ownerId?: string,
    sourceKey?: string,
    y = 0
  ): void {
    const color =
      kind === 'stink'
        ? 0x76cc24
        : kind === 'flask_splash'
          ? 0x3ef29b
          : kind === 'dirt_patch'
            ? 0x6b4423
            : kind === 'grease_slick'
              ? 0xe8a825
              : 0x8a9299;
    const mesh = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 32),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: kind === 'dirt_patch' ? 0.72 : 0.38,
        depthWrite: false,
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y + 0.06, z);
    if (kind === 'dirt_patch') {
      const soilRim = new THREE.Mesh(
        new THREE.RingGeometry(radius * 0.9, radius, 32),
        new THREE.MeshBasicMaterial({ color: 0x58cf4a, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
      );
      soilRim.position.z = 0.01;
      mesh.add(soilRim);
    }
    if (fromPlayer && this.effectOpacity <= 0.015) {
      mesh.visible = false;
    }
    this.root.add(mesh);
    this.hazardZones.push({
      id: this.nextEntityId++,
      kind,
      x,
      y,
      z,
      radius,
      dps,
      slowFactor:
        kind === 'smoke' ? 0.68 : kind === 'flask_splash' || kind === 'dirt_patch' ? 0.55 : 0.78,
      fromPlayer,
      ownerId,
      sourceKey,
      life,
      maxLife: life,
      mesh,
      puffTimer: 0.1,
    });
  }

  spawnTelegraph(
    x: number,
    z: number,
    radius: number,
    duration: number,
    onTrigger: () => void,
    color = 0xff3d3d
  ): void {
    const outerMesh = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.9, radius, 32),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    outerMesh.rotation.x = -Math.PI / 2;
    outerMesh.position.set(x, 0.08, z);

    const innerMesh = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 32),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.32, depthWrite: false })
    );
    innerMesh.rotation.x = -Math.PI / 2;
    innerMesh.position.set(x, 0.07, z);
    innerMesh.scale.setScalar(0.05);

    this.root.add(outerMesh, innerMesh);
    this.telegraphs.push({
      x,
      z,
      radius,
      life: duration,
      maxLife: duration,
      outerMesh,
      innerMesh,
      onTrigger,
    });
  }

  spawnRing(x: number, z: number, color: number, startScale: number, endScale: number, duration = 0.34, fromPlayer = true): void {
    while (this.rings.length >= 24) {
      const old = this.rings.shift();
      if (old) {
        this.root.remove(old.mesh);
        disposeObject3D(old.mesh, this.sharedGeos, this.sharedMats);
      }
    }
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 1.0, 28),
      new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85 * (fromPlayer ? this.effectOpacity : 1),
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.12, z);
    mesh.scale.setScalar(startScale);
    if (fromPlayer && this.effectOpacity <= 0.015) mesh.visible = false;
    this.root.add(mesh);
    this.rings.push({ mesh, life: duration, maxLife: duration, startScale, endScale, fromPlayer });
  }

  spawnShockDome(x: number, z: number, color: number, maxRadius = 6.5, duration = 0.52, fromPlayer = true): void {
    while (this.shockDomes.length >= 16) {
      const old = this.shockDomes.shift();
      if (old) {
        this.root.remove(old.mesh);
        disposeObject3D(old.mesh, this.sharedGeos, this.sharedMats);
      }
    }
    const geo = new THREE.SphereGeometry(1, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.48 * (fromPlayer ? this.effectOpacity : 1),
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.05, z);
    mesh.scale.setScalar(0.5);
    if (fromPlayer && this.effectOpacity <= 0.015) mesh.visible = false;
    this.root.add(mesh);
    this.shockDomes.push({ mesh, life: duration, maxLife: duration, maxRadius, fromPlayer });
  }

  spawnEnergyPillar(x: number, z: number, color: number, radius = 1.15, height = 8.0, duration = 0.45, fromPlayer = true): void {
    const geo = new THREE.CylinderGeometry(radius * 0.6, radius, height, 18, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.68 * (fromPlayer ? this.effectOpacity : 1),
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, height * 0.5, z);
    if (fromPlayer && this.effectOpacity <= 0.015) mesh.visible = false;
    this.root.add(mesh);
    this.pillars.push({ mesh, life: duration, maxLife: duration, fromPlayer });
  }

  spawnSlashArc(
    x: number,
    z: number,
    facingAngle: number,
    radius: number,
    color: number,
    sweepAngle = 2.4,
    duration = 0.24,
    fromPlayer = true
  ): void {
    while (this.slashes.length >= 24) {
      const old = this.slashes.shift();
      if (old) {
        this.root.remove(old.mesh);
        disposeObject3D(old.mesh, this.sharedGeos, this.sharedMats);
      }
    }
    const geo = new THREE.RingGeometry(radius * 0.48, radius, 20, 1, 0, sweepAngle * 0.72);
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88 * (fromPlayer ? this.effectOpacity : 1),
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.92, z);
    const centerRotationZ = facingAngle - Math.PI / 2;
    const startAngle = centerRotationZ - sweepAngle * 0.65;
    mesh.rotation.z = startAngle;
    if (fromPlayer && this.effectOpacity <= 0.015) mesh.visible = false;
    this.root.add(mesh);
    this.slashes.push({ mesh, startAngle, sweepAngle, life: duration, maxLife: duration, fromPlayer });
  }

  spawnBurst(x: number, y: number, z: number, color: number, count = 8, speed = 5, fromPlayer = false): void {
    const alpha = fromPlayer ? this.effectOpacity : 1;
    if (alpha <= 0.015) return;
    while (this.particles.length + count > 140 && this.particles.length > 0) {
      const old = this.particles.shift();
      if (old) {
        this.root.remove(old.mesh);
        disposeObject3D(old.mesh, this.sharedGeos, this.sharedMats);
      }
    }
    const alphaKey = Math.round(alpha * 20) / 20;
    const matKey = `${color}_${alphaKey}`;
    let mat = this.burstMatCache.get(matKey);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color, transparent: alphaKey < 0.99, opacity: alphaKey });
      this.sharedMats.add(mat);
      this.burstMatCache.set(matKey, mat);
    }
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(x, y, z);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const spd = speed * (0.45 + Math.random() * 0.75);
      this.root.add(mesh);
      this.particles.push({
        x,
        y,
        z,
        vx: Math.cos(angle) * spd,
        vy: 2.2 + Math.random() * 3.0,
        vz: Math.sin(angle) * spd,
        life: 0.42 + Math.random() * 0.25,
        maxLife: 0.65,
        fromPlayer,
        mesh,
      });
    }
  }

  getXpTier(value: number): number {
    if (value >= 150) return 4;
    if (value >= 50) return 3;
    if (value >= 15) return 2;
    return 1;
  }

  private applyXpTierVisual(pk: PickupInstance): void {
    const tier = this.getXpTier(pk.value);
    const scales = [1.0, 1.24, 1.48, 1.72];
    const m = pk.mesh as THREE.Mesh;
    m.material = this.xpTierMats[tier - 1];
    m.scale.setScalar(scales[tier - 1]);
  }

  coalesceXpPickups(maxFloorXp = 45): void {
    const unmagXp = () => this.pickups.filter((p) => p.kind === 'xp' && !p.magnetized);
    let pool = unmagXp();
    let guard = 0;
    while (pool.length > maxFloorXp && guard++ < 35) {
      let bestA: PickupInstance | null = null;
      let bestB: PickupInstance | null = null;
      let bestD2 = Infinity;
      for (let i = 0; i < pool.length; i++) {
        for (let j = i + 1; j < pool.length; j++) {
          const dx = pool[i].x - pool[j].x;
          const dz = pool[i].z - pool[j].z;
          const dy = (pool[i].y ?? 0) - (pool[j].y ?? 0);
          if (Math.abs(dy) > 1.2) continue;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestA = pool[i];
            bestB = pool[j];
            if (d2 <= 16) break;
          }
        }
        if (bestA && bestD2 <= 16) break;
      }
      if (!bestA || !bestB) break;
      bestA.value += bestB.value;
      bestA.life = Math.max(bestA.life, bestB.life, 26);
      bestA.x = (bestA.x + bestB.x) * 0.5;
      bestA.y = ((bestA.y ?? 0) + (bestB.y ?? 0)) * 0.5;
      bestA.z = (bestA.z + bestB.z) * 0.5;
      bestA.mesh.position.x = bestA.x;
      bestA.mesh.position.z = bestA.z;
      this.applyXpTierVisual(bestA);

      this.root.remove(bestB.mesh);
      disposeObject3D(bestB.mesh, this.sharedGeos, this.sharedMats);
      const rmIdx = this.pickups.indexOf(bestB);
      if (rmIdx !== -1) this.pickups.splice(rmIdx, 1);
      pool = unmagXp();
    }
  }

  getEuroTier(value: number): number {
    if (value >= 16) return 4;
    if (value >= 6) return 3;
    if (value >= 3) return 2;
    return 1;
  }

  private buildEuroCoinStackMesh(tier: number): THREE.Group {
    const g = new THREE.Group();
    const count = tier === 1 ? 1 : tier === 2 ? 3 : tier === 3 ? 5 : 7;
    const mat =
      tier >= 4
        ? new THREE.MeshStandardMaterial({ color: 0xffe45e, emissive: 0xb87e0a, metalness: 0.78, roughness: 0.2 })
        : this.euroMat;
    const r = tier >= 4 ? 0.34 : tier >= 3 ? 0.29 : 0.24;
    for (let i = 0; i < count; i++) {
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.065, 14), mat);
      coin.position.set((i % 2 === 0 ? 0.02 : -0.02) * (tier >= 2 ? 1 : 0), i * 0.075 - 0.1, 0);
      if (tier === 1) coin.rotation.x = Math.PI / 2;
      g.add(coin);
    }
    return g;
  }

  private applyEuroTierVisual(pk: PickupInstance): void {
    const tier = this.getEuroTier(pk.value);
    const parent = pk.mesh.parent ?? this.root;
    parent.remove(pk.mesh);
    disposeObject3D(pk.mesh, this.sharedGeos, this.sharedMats);
    const nextMesh = this.buildEuroCoinStackMesh(tier);
    nextMesh.position.set(pk.x, (pk.y ?? 0) + 0.55, pk.z);
    parent.add(nextMesh);
    pk.mesh = nextMesh;
  }

  coalesceEuroPickups(maxFloorEuros = 24): void {
    const unmagEuro = () => this.pickups.filter((p) => p.kind === 'euro' && !p.magnetized);
    let pool = unmagEuro();
    let guard = 0;
    while (pool.length > maxFloorEuros && guard++ < 35) {
      let bestA: PickupInstance | null = null;
      let bestB: PickupInstance | null = null;
      let bestD2 = Infinity;
      for (let i = 0; i < pool.length; i++) {
        for (let j = i + 1; j < pool.length; j++) {
          const dx = pool[i].x - pool[j].x;
          const dz = pool[i].z - pool[j].z;
          const dy = (pool[i].y ?? 0) - (pool[j].y ?? 0);
          if (Math.abs(dy) > 1.2) continue;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestA = pool[i];
            bestB = pool[j];
            if (d2 <= 24) break;
          }
        }
        if (bestA && bestD2 <= 24) break;
      }
      if (!bestA || !bestB) break;
      bestA.value += bestB.value;
      bestA.life = Math.max(bestA.life, bestB.life, 26);
      bestA.x = (bestA.x + bestB.x) * 0.5;
      bestA.y = ((bestA.y ?? 0) + (bestB.y ?? 0)) * 0.5;
      bestA.z = (bestA.z + bestB.z) * 0.5;
      this.applyEuroTierVisual(bestA);

      this.root.remove(bestB.mesh);
      disposeObject3D(bestB.mesh, this.sharedGeos, this.sharedMats);
      const rmIdx = this.pickups.indexOf(bestB);
      if (rmIdx !== -1) this.pickups.splice(rmIdx, 1);
      pool = unmagEuro();
    }
  }

  spawnPickup(
    kind: PickupKind,
    x: number,
    z: number,
    value: number,
    y = 0
  ): void {
    if (kind === 'bcrs_ticket' && !this.bcrsCardMat) {
      this.bcrsCardMat = new THREE.MeshStandardMaterial({
        map: getBcrsTicketTexture(),
        emissive: 0x106640,
        emissiveIntensity: 0.55,
        roughness: 0.3,
      });
      this.sharedMats.add(this.bcrsCardMat);
    }

    const mesh = buildPickupVisualMesh(
      kind,
      kind === 'euro' ? this.getEuroTier(value) : 1,
      {
        xpGeo: this.xpGeo,
        xpTierMats: this.xpTierMats,
        pastizziGeo: this.pastizziGeo,
        pastizziMat: this.pastizziMat,
        bcrsCardGeo: this.bcrsCardGeo,
        bcrsCardMat: this.bcrsCardMat ?? undefined,
        euroMat: this.euroMat,
      }
    );
    mesh.position.set(x, y + (isSpecialPickupKind(kind) ? 0.72 : 0.55), z);
    this.root.add(mesh);

    const pk: PickupInstance = {
      id: this.nextEntityId++,
      kind,
      x,
      y,
      z,
      value,
      life: isSpecialPickupKind(kind) ? 42 : 26,
      bobPhase: Math.random() * Math.PI * 2,
      mesh,
    };
    if (kind === 'xp') {
      this.applyXpTierVisual(pk);
    }
    this.pickups.push(pk);
  }

  spawnDecoy(x: number, z: number, duration: number, isCoinPile = false): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.2, 0.38, 6, 12),
      new THREE.MeshStandardMaterial({
        color: isCoinPile ? 0xf5c842 : 0x3ec9ff,
        emissive: isCoinPile ? 0x805d07 : 0x105d80,
        roughness: 0.35,
      })
    );
    body.position.y = 0.55;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1.0, 24),
      new THREE.MeshBasicMaterial({
        color: isCoinPile ? 0xf5c842 : 0x62d9ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    g.add(body, ring);
    this.root.add(g);
    this.decoys.push({ x, z, life: duration, mesh: g });
  }

  /**
   * Spawns 3 Maltese Karozzin horses that charge to the player's location, then
   * circle around the moving player twice while steering clear of terrain obstacles.
   */
  spawnKarozzinStampede(centerX: number, centerZ: number, dirX: number, dirZ: number): void {
    const group = new THREE.Group();
    const horses: StampedeHorseUnit[] = [];
    const registry = AssetRegistry.getInstance();
    const clips = registry.getClips('animal_horse');
    const horseColorOverrides = [0x7b4423, 0x3b281c, 0xc9a97d];

    const horseMat = new THREE.MeshStandardMaterial({ color: 0x7a421f, roughness: 0.68 });
    const maneMat = new THREE.MeshStandardMaterial({ color: 0x261a11, roughness: 0.85 });
    const brassMat = new THREE.MeshStandardMaterial({ color: PALETTE.EURO_GOLD, metalness: 0.65, roughness: 0.28 });
    const woodDarkMat = new THREE.MeshStandardMaterial({ color: 0x3f2414, roughness: 0.72 });
    const cabinBodyMat = new THREE.MeshStandardMaterial({ color: PALETTE.TERRACOTTA, roughness: 0.62 });
    const velvetMat = new THREE.MeshStandardMaterial({ color: 0x6f1926, roughness: 0.84 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: PALETTE.WARM_CREAM, roughness: 0.78 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.82 });
    const glassLampMat = new THREE.MeshBasicMaterial({ color: 0xffe484 });
    const legGeo = new THREE.CapsuleGeometry(0.08, 0.56, 4, 8);
    const canopyColors = [PALETTE.TERRACOTTA, PALETTE.BALCONY_GREEN, PALETTE.HARBOUR_BLUE];

    const startYaw = Math.atan2(dirX, dirZ);

    for (let idx = 0; idx < 3; idx++) {
      const unit = new THREE.Group();
      const legs: THREE.Mesh[] = [];
      const wheels: THREE.Object3D[] = [];
      let mixer: THREE.AnimationMixer | null = null;

      const glbHorse = registry.cloneSync('animal_horse', {
        scale: 1.12,
        colorOverride: horseColorOverrides[idx % horseColorOverrides.length],
      });
      if (glbHorse) {
        unit.add(glbHorse);
        if (clips.length > 0) {
          mixer = new THREE.AnimationMixer(glbHorse);
          const runClip =
            clips.find((c) => /gallop|run/i.test(c.name)) ?? clips[0];
          const action = mixer.clipAction(runClip);
          action.timeScale = 1.45;
          action.play();
          registry.registerMixer(mixer);
        }
      } else {
        const hBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 1.05, 6, 12), horseMat);
        hBody.rotation.x = Math.PI / 2;
        hBody.position.set(0, 0.98, 0);
        const hNeck = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.58, 5, 10), horseMat);
        hNeck.position.set(0, 1.42, 0.62);
        hNeck.rotation.x = 0.5;
        const hHead = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.34, 4, 8), horseMat);
        hHead.position.set(0, 1.66, 0.95);
        hHead.rotation.x = 1.15;
        const hMane = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.62, 0.16), maneMat);
        hMane.position.set(0, 1.46, 0.48);
        hMane.rotation.x = 0.5;
        const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.56), brassMat);
        saddle.position.set(0, 1.32, 0);
        unit.add(hBody, hNeck, hHead, hMane, saddle);

        for (const [lx, lz] of [
          [-0.2, 0.48],
          [0.2, 0.48],
          [-0.2, -0.45],
          [0.2, -0.45],
        ]) {
          const leg = new THREE.Mesh(legGeo, horseMat);
          leg.position.set(lx, 0.46, lz);
          unit.add(leg);
          legs.push(leg);
        }
      }

      // Traditional Maltese Karozzin carriage hitched behind the horse (-Z)
      const karozzin = new THREE.Group();
      const stripeTrimMat = new THREE.MeshStandardMaterial({
        color: canopyColors[idx % canopyColors.length],
        roughness: 0.68,
      });

      // Twin hitch shafts connecting horse harness (-0.3) back to carriage undercarriage (-1.75)
      for (const sx of [-0.46, 0.46]) {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 1.55, 6), woodDarkMat);
        shaft.rotation.x = Math.PI / 2;
        shaft.position.set(sx, 0.92, -0.95);
        karozzin.add(shaft);
      }
      const frontBar = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.07, 0.12), brassMat);
      frontBar.position.set(0, 0.88, -1.68);
      karozzin.add(frontBar);

      // Carriage chassis, passenger tub, tufted seat & coachman footboard
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 1.55), woodDarkMat);
      chassis.position.set(0, 0.66, -2.42);
      const tubLower = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.44, 1.32), cabinBodyMat);
      tubLower.position.set(0, 0.94, -2.46);
      const sideTrim = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.08, 1.36), brassMat);
      sideTrim.position.set(0, 1.14, -2.46);
      const seatBase = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.22, 0.64), velvetMat);
      seatBase.position.set(0, 1.06, -2.74);
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.56, 0.16), velvetMat);
      seatBack.position.set(0, 1.40, -3.02);
      const driverBench = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.18, 0.34), woodDarkMat);
      driverBench.position.set(0, 1.24, -1.82);
      const driverBack = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.18, 0.08), brassMat);
      driverBack.position.set(0, 1.38, -1.66);
      karozzin.add(chassis, tubLower, sideTrim, seatBase, seatBack, driverBench, driverBack);

      // Pair of brass carriage side lanterns
      for (const lx of [-0.66, 0.66]) {
        const lStem = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.06), brassMat);
        lStem.position.set(lx, 1.28, -1.84);
        const lBulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), glassLampMat);
        lBulb.position.set(lx, 1.38, -1.84);
        karozzin.add(lStem, lBulb);
      }

      // Iconic 4-post Maltese Karozzin fringed sun canopy
      for (const [px, pz] of [
        [-0.56, -1.88],
        [0.56, -1.88],
        [-0.56, -3.06],
        [0.56, -3.06],
      ]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.15, 6), brassMat);
        post.position.set(px, 1.72, pz);
        karozzin.add(post);
      }
      const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.1, 1.48), canopyMat);
      canopyRoof.position.set(0, 2.30, -2.47);
      const canopyArch = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 1.46, 10, 1, false, -Math.PI * 0.5, Math.PI), stripeTrimMat);
      canopyArch.rotation.x = Math.PI / 2;
      canopyArch.scale.set(1, 1, 0.28);
      canopyArch.position.set(0, 2.30, -2.47);
      const canopyFringe = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.13, 1.52), stripeTrimMat);
      canopyFringe.position.set(0, 2.22, -2.47);
      karozzin.add(canopyRoof, canopyArch, canopyFringe);

      // Four large spoked carriage wheels (front smaller than rear)
      const buildWheel = (wx: number, wz: number, radius: number) => {
        const wg = new THREE.Group();
        wg.position.set(wx, radius, wz);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.045, 6, 16), tireMat);
        rim.rotation.y = Math.PI / 2;
        const innerRim = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.04, 0.025, 6, 16), woodDarkMat);
        innerRim.rotation.y = Math.PI / 2;
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.14, 8), brassMat);
        hub.rotation.z = Math.PI / 2;
        wg.add(rim, innerRim, hub);
        for (let s = 0; s < 4; s++) {
          const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, radius * 1.9, 5), brassMat);
          spoke.rotation.x = (s * Math.PI) / 4;
          wg.add(spoke);
        }
        karozzin.add(wg);
        wheels.push(wg);
      };
      for (const sx of [-0.68, 0.68]) {
        buildWheel(sx, -1.84, 0.42);
        buildWheel(sx, -2.86, 0.56);
      }

      unit.add(karozzin);

      const phaseOffset = (idx / 3) * Math.PI * 2;
      const sx = centerX + Math.cos(startYaw + phaseOffset) * 17;
      const sz = centerZ + Math.sin(startYaw + phaseOffset) * 17;
      unit.position.set(sx, 0, sz);
      group.add(unit);
      horses.push({
        group: unit,
        legs,
        wheels,
        mixer,
        phaseOffset,
        x: sx,
        z: sz,
        angle: startYaw + phaseOffset,
        yaw: startYaw,
      });
    }

    this.root.add(group);
    this.stampedes.push({
      group,
      horses,
      cx: centerX,
      cz: centerZ,
      baseRadius: 6.4,
      elapsed: 0,
      approachDur: 0.7,
      circleDur: 4.4,
      duration: 5.1,
      dustTimer: 0,
    });
  }

  /** Drops a Maltese limestone apartment block (or taller high-rise boss tower) before crumbling into debris. */
  spawnApartmentDrop(
    x: number,
    z: number,
    opts?: { scale?: number; warnDur?: number; fallDur?: number; floors?: number; isBoss?: boolean }
  ): void {
    const scale = opts?.scale ?? 1;
    const floors = Math.max(4, Math.round(opts?.floors ?? 4));
    const isBoss = Boolean(opts?.isBoss || floors > 4);
    const warnDur = opts?.warnDur ?? 0.35;
    const fallDur = opts?.fallDur ?? 1.15;
    const landHoldDur = isBoss ? 0.3 : scale < 0.8 ? 0.2 : 0.35;
    const debrisDur = isBoss ? 2.1 : scale < 0.8 ? 1.3 : 2.0;
    const blockH = floors === 4 ? 13.5 : floors * 3.25;
    const startY = 20 + Math.max(0, floors - 4) * 2.2;

    const group = new THREE.Group();
    group.position.set(x, 0, z);
    if (scale !== 1) group.scale.setScalar(scale);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(9.6, 11.4, 36),
      new THREE.MeshBasicMaterial({
        color: isBoss ? PALETTE.EURO_GOLD : PALETTE.DANGER_RED,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: isBoss ? 0.92 : 0.85,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    if (isBoss) {
      const innerWarn = new THREE.Mesh(
        new THREE.CircleGeometry(9.5, 32),
        new THREE.MeshBasicMaterial({ color: PALETTE.DANGER_RED, transparent: true, opacity: 0.2, depthWrite: false })
      );
      innerWarn.rotation.x = -Math.PI / 2;
      innerWarn.position.y = -0.02;
      ring.add(innerWarn);
    }
    group.add(ring);

    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(6.2, 24),
      new THREE.MeshBasicMaterial({ color: 0x090d14, transparent: true, opacity: isBoss ? 0.56 : 0.45, depthWrite: false })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.05;
    shadowDisc.scale.setScalar(0.35);
    group.add(shadowDisc);

    const building = new THREE.Group();
    building.position.y = startY;
    const stone = new THREE.MeshStandardMaterial({ color: PALETTE.LIMESTONE, roughness: 0.82 });
    const balconyMat = new THREE.MeshStandardMaterial({ color: PALETTE.BALCONY_GREEN, roughness: 0.65 });
    const terracottaMat = new THREE.MeshStandardMaterial({ color: PALETTE.TERRACOTTA, roughness: 0.65 });
    const glassMat = new THREE.MeshStandardMaterial({ color: PALETTE.HARBOUR_BLUE, metalness: 0.35, roughness: 0.25 });
    const tankMat = new THREE.MeshStandardMaterial({ color: PALETTE.DARK_INK, roughness: 0.7 });
    const craneMat = new THREE.MeshStandardMaterial({ color: PALETTE.EURO_GOLD, roughness: 0.45 });

    const block = new THREE.Mesh(new THREE.BoxGeometry(9.6, blockH, 8.2), stone);
    block.position.y = blockH * 0.5;
    building.add(block);

    const floorStep = (blockH - 2.2) / Math.max(1, floors);
    for (let f = 0; f < floors; f++) {
      const floorY = 2.6 + f * floorStep;
      const bMat = isBoss && f % 2 === 1 ? terracottaMat : balconyMat;
      for (const side of [-1, 1]) {
        const gal = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.9, 1.0), bMat);
        gal.position.set(side * 2.2, floorY, 4.4);
        const galBack = gal.clone();
        galBack.position.z = -4.4;
        building.add(gal, galBack);
      }
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 8.35), glassMat);
      win.position.set(0, floorY, 0);
      building.add(win);
    }

    if (isBoss) {
      const crown = new THREE.Mesh(new THREE.BoxGeometry(10.1, 1.15, 8.7), terracottaMat);
      crown.position.y = blockH + 0.55;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(10.35, 0.35, 8.95), craneMat);
      trim.position.y = blockH + 1.2;
      building.add(crown, trim);
    }

    const roofBaseY = isBoss ? blockH + 1.35 : blockH;
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.4, 12), tankMat);
    tank.position.set(-2.5, roofBaseY + 0.7, -1.5);
    const mastH = isBoss ? 5.6 : 3.8;
    const mast = new THREE.Mesh(new THREE.BoxGeometry(0.48, mastH, 0.48), craneMat);
    mast.position.set(2.4, roofBaseY + mastH * 0.5, 1.2);
    const jib = new THREE.Mesh(new THREE.BoxGeometry(isBoss ? 8.2 : 6.5, 0.45, 0.45), craneMat);
    jib.position.set(0.2, roofBaseY + mastH, 1.2);
    building.add(tank, mast, jib);
    if (isBoss) {
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 8, 6),
        new THREE.MeshBasicMaterial({ color: PALETTE.DANGER_RED })
      );
      beacon.position.set(2.4, roofBaseY + mastH + 0.6, 1.2);
      building.add(beacon);
    }

    group.add(building);
    this.root.add(group);
    this.apartments.push({
      group,
      building,
      ring,
      shadowDisc,
      debris: [],
      dustClouds: [],
      x,
      z,
      scale,
      startY,
      isBoss,
      elapsed: 0,
      warnDur,
      fallDur,
      landHoldDur,
      debrisDur,
      totalDur: warnDur + fallDur + landHoldDur + debrisDur,
      impacted: false,
      crumbled: false,
    });
  }

  getApartmentCount(): number {
    return this.apartments.length;
  }

  getFallingFishCount(): number {
    return this.fallingFish.length;
  }

  /** Activates or clears 3D torrential rain streaks or daytime heat haze wisps around the focus point. */
  setWeatherVisual(kind: WeatherEventKind, isNight: boolean): void {
    this.activeWeather = kind;
    this.weatherIsNight = isNight;

    const showRain = kind === 'fish_rain';
    const showHeat = kind === 'powercut' && !isNight;

    if (showRain && this.rainStreaks.length === 0) {
      const geo = new THREE.BoxGeometry(0.055, 1.45, 0.055);
      const mat = new THREE.MeshBasicMaterial({ color: 0xaad8ff, transparent: true, opacity: 0.58 });
      this.sharedGeos.add(geo);
      this.sharedMats.add(mat);
      for (let i = 0; i < 65; i++) {
        const drop = new THREE.Mesh(geo, mat);
        drop.position.set((Math.random() - 0.5) * 38, Math.random() * 18, (Math.random() - 0.5) * 32);
        drop.rotation.z = 0.14;
        this.root.add(drop);
        this.rainStreaks.push(drop);
      }
    }
    for (const r of this.rainStreaks) r.visible = showRain;

    if (showHeat && this.heatWisps.length === 0) {
      const geo = new THREE.SphereGeometry(0.32, 6, 5);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffa838, transparent: true, opacity: 0.24, depthWrite: false });
      this.sharedGeos.add(geo);
      this.sharedMats.add(mat);
      for (let i = 0; i < 24; i++) {
        const wisp = new THREE.Mesh(geo, mat);
        wisp.position.set((Math.random() - 0.5) * 32, Math.random() * 5, (Math.random() - 0.5) * 28);
        this.root.add(wisp);
        this.heatWisps.push(wisp);
      }
    }
    for (const w of this.heatWisps) w.visible = showHeat;
  }

  /** World-space positions and hit radii of landed flapping fish currently hazarding the floor. */
  getActiveFlappingFish(): { x: number; z: number; radius: number; isBoss: boolean }[] {
    const out: { x: number; z: number; radius: number; isBoss: boolean }[] = [];
    for (const ff of this.fallingFish) {
      if (ff.impacted) {
        out.push({ x: ff.x, z: ff.z, radius: ff.splashRadius, isBoss: ff.isBoss });
      }
    }
    return out;
  }

  /** Drops a 3D Mediterranean fish (or giant boss fish) from storm clouds that splashes on impact and flaps on the ground. */
  spawnFallingFish(
    x: number,
    z: number,
    onImpact?: (fx: number, fz: number) => void,
    fallDur = 0.85,
    opts?: { scale?: number; isBoss?: boolean }
  ): void {
    const scale = opts?.scale ?? 1;
    const isBoss = Boolean(opts?.isBoss || scale > 1.35);
    const splashRadius = isBoss ? 1.35 * Math.max(1.3, scale * 0.72) : 1.35;

    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.85 * scale, 1.18 * scale, isBoss ? 28 : 20),
      new THREE.MeshBasicMaterial({
        color: isBoss ? PALETTE.DANGER_RED : 0x57c8ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: isBoss ? 0.92 : 0.85,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    if (isBoss) {
      const inner = new THREE.Mesh(
        new THREE.CircleGeometry(0.85 * scale, 24),
        new THREE.MeshBasicMaterial({ color: PALETTE.EURO_GOLD, transparent: true, opacity: 0.2, depthWrite: false })
      );
      inner.rotation.x = -Math.PI / 2;
      inner.position.y = -0.01;
      ring.add(inner);
    }

    const fishMesh = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: isBoss ? 0x1b4b72 : 0x7cb8e0,
      metalness: isBoss ? 0.45 : 0.35,
      roughness: 0.35,
      flatShading: true,
    });
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xe6f2fa, roughness: 0.45, flatShading: true });
    const finMat = new THREE.MeshStandardMaterial({
      color: isBoss ? PALETTE.EURO_GOLD : 0x3b6d8c,
      emissive: isBoss ? 0x7a5408 : 0x000000,
      emissiveIntensity: isBoss ? 0.4 : 0,
      roughness: isBoss ? 0.4 : 0.65,
      flatShading: true,
    });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 7, 6), bodyMat);
    body.scale.set(0.65, 0.72, 1.85);
    const belly = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.55), bellyMat);
    belly.position.set(0, -0.09, 0.05);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.36, 4), finMat);
    tail.rotation.x = Math.PI / 2;
    tail.scale.set(0.35, 1, 1);
    tail.position.z = -0.62;
    const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.11, isBoss ? 0.36 : 0.24, 4), finMat);
    dorsal.position.set(0, isBoss ? 0.28 : 0.22, -0.05);
    fishMesh.add(body, belly, tail, dorsal);

    if (isBoss) {
      const bill = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.75, 5), finMat);
      bill.rotation.x = Math.PI / 2;
      bill.position.set(0, 0.02, 0.72);
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
      for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), eyeMat);
        eye.position.set(side * 0.14, 0.08, 0.34);
        fishMesh.add(eye);
      }
      fishMesh.add(bill);
    }

    fishMesh.scale.setScalar(scale);
    fishMesh.position.y = isBoss ? 28 : 22;
    fishMesh.rotation.x = Math.PI * 0.45;
    fishMesh.rotation.y = Math.random() * Math.PI * 2;

    group.add(ring, fishMesh);
    this.root.add(group);
    this.fallingFish.push({
      group,
      fishMesh,
      ring,
      x,
      z,
      scale,
      isBoss,
      splashRadius,
      elapsed: 0,
      fallDur,
      flapDur: isBoss ? 4.2 : 3.5,
      impacted: false,
      onImpact,
    });
  }

  /** Spawns a glowing chain-lightning arc polyline for Campus Tech 3pc synergy. */
  spawnChainLightning(points: { x: number; z: number }[]): void {
    if (points.length < 2) return;
    const pts = points.map((p) => new THREE.Vector3(p.x, 1.15, p.z));
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: 0x57efff, transparent: true, opacity: 0.95 });
    const line = new THREE.Line(geo, mat);
    this.root.add(line);
    this.lightningBolts.push({ line, life: 0.24, maxLife: 0.24 });
  }

  /** Launches rapid Malta Festa firework volleys across the arena. */
  spawnFestaFireworksNuke(x: number, z: number): void {
    this.festaNukes.push({
      x,
      z,
      elapsed: 0,
      duration: 0.95,
      nextBurst: 0,
      burstIndex: 0,
    });
  }

  spawnSpeechBubble(x: number, y: number, z: number, text: string, isStudent = false, duration = 2.2): void {
    while (this.speechBubbles.length >= 6) {
      const oldest = this.speechBubbles.shift();
      oldest?.el.remove();
    }
    const el = document.createElement('div');
    el.className = isStudent ? 'speech-bubble student-bubble' : 'speech-bubble beggar-bubble';
    el.textContent = text;
    this.overlayLayer.appendChild(el);
    this.speechBubbles.push({
      el,
      worldPos: new THREE.Vector3(x, y, z),
      life: duration,
      maxLife: duration,
    });
  }

  spawnFloatingText(x: number, y: number, z: number, text: string, variant: 'dmg' | 'crit' | 'heal' | 'euro'): void {
    if (this.floatingTexts.length > 26) {
      const oldest = this.floatingTexts.shift();
      oldest?.el.remove();
    }
    const el = document.createElement('div');
    el.className = `float-text float-${variant}`;
    el.textContent = text;
    this.overlayLayer.appendChild(el);
    this.floatingTexts.push({
      el,
      worldPos: new THREE.Vector3(x, y, z),
      life: 0.72,
      maxLife: 0.72,
    });
  }

  private deflectAroundObstacles(
    x: number,
    z: number,
    radius: number,
    obstacles?: readonly ArenaObstacle[]
  ): { x: number; z: number } {
    if (!obstacles || obstacles.length === 0) return { x, z };
    let rx = x;
    let rz = z;
    for (const obs of obstacles) {
      if (obs.kind === 'circle') {
        const dx = rx - obs.x;
        const dz = rz - obs.z;
        const d = Math.hypot(dx, dz) || 0.01;
        const minD = obs.radius + radius;
        if (d < minD) {
          rx = obs.x + (dx / d) * minD;
          rz = obs.z + (dz / d) * minD;
        }
      } else {
        const cx = Math.max(obs.minX, Math.min(obs.maxX, rx));
        const cz = Math.max(obs.minZ, Math.min(obs.maxZ, rz));
        const dx = rx - cx;
        const dz = rz - cz;
        const d = Math.hypot(dx, dz);
        if (d < radius) {
          if (d > 0.001) {
            rx = cx + (dx / d) * radius;
            rz = cz + (dz / d) * radius;
          } else {
            rz = obs.maxZ + radius;
          }
        }
      }
    }
    return { x: rx, z: rz };
  }

  getActiveStampedePositions(): { x: number; z: number }[] {
    const out: { x: number; z: number }[] = [];
    for (const st of this.stampedes) {
      for (const h of st.horses) {
        out.push({ x: h.x, z: h.z });
        out.push({
          x: h.x - Math.sin(h.yaw) * 2.1,
          z: h.z - Math.cos(h.yaw) * 2.1,
        });
      }
    }
    return out;
  }

  updateVisuals(
    dt: number,
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number,
    focusPos?: { x: number; z: number },
    obstacles?: readonly ArenaObstacle[]
  ): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.root.remove(p.mesh);
        disposeObject3D(p.mesh, this.sharedGeos, this.sharedMats);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.1, p.y + p.vy * dt);
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);
      p.mesh.scale.setScalar(Math.max(0.1, p.life / p.maxLife));
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.root.remove(r.mesh);
        disposeObject3D(r.mesh, this.sharedGeos, this.sharedMats);
        this.rings.splice(i, 1);
        continue;
      }
      const t = 1 - r.life / r.maxLife;
      const sc = r.startScale + (r.endScale - r.startScale) * t;
      r.mesh.scale.setScalar(sc);
      const effAlpha = r.fromPlayer ? this.effectOpacity : 1;
      r.mesh.visible = effAlpha > 0.015;
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85 * effAlpha;
    }

    for (let i = this.shockDomes.length - 1; i >= 0; i--) {
      const d = this.shockDomes[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.root.remove(d.mesh);
        disposeObject3D(d.mesh, this.sharedGeos, this.sharedMats);
        this.shockDomes.splice(i, 1);
        continue;
      }
      const t = 1 - d.life / d.maxLife;
      const ease = 1 - Math.pow(1 - t, 2);
      d.mesh.scale.setScalar(0.5 + (d.maxRadius - 0.5) * ease);
      const effAlpha = d.fromPlayer ? this.effectOpacity : 1;
      d.mesh.visible = effAlpha > 0.015;
      (d.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.5 * effAlpha;
    }

    for (let i = this.pillars.length - 1; i >= 0; i--) {
      const pl = this.pillars[i];
      pl.life -= dt;
      if (pl.life <= 0) {
        this.root.remove(pl.mesh);
        disposeObject3D(pl.mesh, this.sharedGeos, this.sharedMats);
        this.pillars.splice(i, 1);
        continue;
      }
      const t = 1 - pl.life / pl.maxLife;
      pl.mesh.scale.set(1 + t * 0.45, 1 + t * 0.35, 1 + t * 0.45);
      const effAlpha = pl.fromPlayer ? this.effectOpacity : 1;
      pl.mesh.visible = effAlpha > 0.015;
      (pl.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.68 * effAlpha;
    }

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const sl = this.slashes[i];
      sl.life -= dt;
      if (sl.life <= 0) {
        this.root.remove(sl.mesh);
        disposeObject3D(sl.mesh, this.sharedGeos, this.sharedMats);
        this.slashes.splice(i, 1);
        continue;
      }
      const t = 1 - sl.life / sl.maxLife;
      sl.mesh.rotation.z = sl.startAngle + sl.sweepAngle * t;
      const effAlpha = sl.fromPlayer ? this.effectOpacity : 1;
      sl.mesh.visible = effAlpha > 0.015;
      (sl.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t * 0.75) * 0.9 * effAlpha;
    }

    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const d = this.decoys[i];
      d.life -= dt;
      d.mesh.rotation.y += dt * 4.5;
      if (d.life <= 0) {
        this.root.remove(d.mesh);
        disposeObject3D(d.mesh, this.sharedGeos, this.sharedMats);
        this.decoys.splice(i, 1);
      }
    }

    for (let i = this.hazardZones.length - 1; i >= 0; i--) {
      const h = this.hazardZones[i];
      h.life -= dt;
      if (h.life <= 0) {
        this.root.remove(h.mesh);
        disposeObject3D(h.mesh, this.sharedGeos, this.sharedMats);
        this.hazardZones.splice(i, 1);
        continue;
      }
      const fade = Math.min(1, h.life / 1.0);
      const effAlpha = h.fromPlayer ? this.effectOpacity : 1;
      h.mesh.visible = effAlpha > 0.015;
      (h.mesh.material as THREE.MeshBasicMaterial).opacity = (h.kind === 'dirt_patch' ? 0.72 : 0.36) * fade * effAlpha;
      h.puffTimer -= dt;
      if (h.puffTimer <= 0 && effAlpha > 0.05) {
        h.puffTimer = 0.35;
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * h.radius * 0.7;
        this.spawnBurst(
          h.x + Math.cos(a) * r,
          0.35,
          h.z + Math.sin(a) * r,
          h.kind === 'stink'
            ? 0x8de034
            : h.kind === 'flask_splash'
              ? 0x5effb0
              : h.kind === 'dirt_patch'
                ? (Math.random() > 0.4 ? 0x8a5832 : 0x58cf4a)
                : 0xa5adb5,
          2,
          1.1,
          h.fromPlayer
        );
      }
    }

    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const tg = this.telegraphs[i];
      tg.life -= dt;
      const pct = Math.max(0.05, Math.min(1, 1 - tg.life / tg.maxLife));
      tg.innerMesh.scale.setScalar(pct);
      if (tg.life <= 0) {
        this.root.remove(tg.outerMesh);
        this.root.remove(tg.innerMesh);
        disposeObject3D(tg.outerMesh, this.sharedGeos, this.sharedMats);
        disposeObject3D(tg.innerMesh, this.sharedGeos, this.sharedMats);
        this.telegraphs.splice(i, 1);
        tg.onTrigger();
      }
    }

    // Animate horses approaching player & circling player twice around obstacles
    for (let i = this.stampedes.length - 1; i >= 0; i--) {
      const st = this.stampedes[i];
      st.elapsed += dt;
      if (st.elapsed >= st.duration) {
        for (const h of st.horses) {
          if (h.mixer) AssetRegistry.getInstance().unregisterMixer(h.mixer);
        }
        this.root.remove(st.group);
        disposeObject3D(st.group, this.sharedGeos, this.sharedMats);
        this.stampedes.splice(i, 1);
        continue;
      }

      const cx = focusPos ? focusPos.x : st.cx;
      const cz = focusPos ? focusPos.z : st.cz;
      const inApproach = st.elapsed < st.approachDur;
      const radiusTarget = inApproach
        ? 17 - (st.elapsed / st.approachDur) * (17 - st.baseRadius)
        : st.baseRadius;
      const circleProgress = Math.max(0, (st.elapsed - st.approachDur) / st.circleDur);
      const totalOrbitAng = circleProgress * Math.PI * 4; // Exactly 2 full circles (4*PI)
      const gallop = st.elapsed * 22;

      for (const h of st.horses) {
        const theta = h.angle + totalOrbitAng;
        const desiredX = cx + Math.cos(theta) * radiusTarget;
        const desiredZ = cz + Math.sin(theta) * radiusTarget;
        const steered = this.deflectAroundObstacles(desiredX, desiredZ, 1.05, obstacles);
        const vx = steered.x - h.x;
        const vz = steered.z - h.z;
        h.x = steered.x;
        h.z = steered.z;
        h.group.position.set(h.x, Math.abs(Math.sin(gallop + h.phaseOffset)) * 0.14, h.z);
        if (Math.hypot(vx, vz) > 0.005) {
          h.yaw = Math.atan2(vx, vz);
        } else {
          h.yaw = Math.atan2(-Math.sin(theta), Math.cos(theta));
        }
        h.group.rotation.y = h.yaw;
        for (let li = 0; li < h.legs.length; li++) {
          h.legs[li].rotation.x = Math.sin(gallop + li * 1.45 + h.phaseOffset) * 0.68;
        }
        for (let wi = 0; wi < h.wheels.length; wi++) {
          h.wheels[wi].rotation.x += dt * 11;
        }
      }

      st.dustTimer -= dt;
      if (st.dustTimer <= 0) {
        st.dustTimer = 0.09;
        for (const h of st.horses) {
          this.spawnBurst(h.x, 0.25, h.z, PALETTE.LIMESTONE_WARM, 3, 3.8, true);
        }
      }
    }

    // Animate falling Maltese limestone apartment blocks with shockwave, thick dust cloud & 2s bouncing debris
    for (let i = this.apartments.length - 1; i >= 0; i--) {
      const ap = this.apartments[i];
      ap.elapsed += dt;
      if (ap.elapsed >= ap.totalDur) {
        this.root.remove(ap.group);
        disposeObject3D(ap.group, this.sharedGeos, this.sharedMats);
        this.apartments.splice(i, 1);
        continue;
      }
      const t = ap.elapsed;
      const slamT = ap.warnDur + ap.fallDur;
      const crumbleT = slamT + ap.landHoldDur;

      if (t < ap.warnDur) {
        ap.building.position.y = ap.startY;
        ap.ring.scale.setScalar(0.85 + Math.sin(t * 28) * 0.12);
        ap.shadowDisc.scale.setScalar(0.35 + (t / ap.warnDur) * 0.15);
      } else if (t < slamT) {
        const u = (t - ap.warnDur) / ap.fallDur;
        ap.building.position.y = ap.startY * (1 - u * u);
        ap.ring.scale.setScalar(1.0 + u * 0.08);
        ap.shadowDisc.scale.setScalar(0.5 + u * 0.65);
      } else {
        if (!ap.impacted) {
          ap.impacted = true;
          ap.ring.visible = false;
          ap.building.position.y = 0;
          const burstMult = ap.isBoss ? ap.scale * 1.25 : ap.scale;
          this.spawnShockDome(ap.x, ap.z, ap.isBoss ? PALETTE.TERRACOTTA : PALETTE.LIMESTONE, 13.5 * burstMult, 0.62, false);
          this.spawnRing(ap.x, ap.z, PALETTE.EURO_GOLD, 1.5 * burstMult, 14.0 * burstMult, 0.55, false);
          this.spawnBurst(ap.x, 1.4 * burstMult, ap.z, PALETTE.WARM_CREAM, ap.isBoss ? 34 : 26, 13.0 * burstMult, false);

          // Spawn thick billowing surrounding limestone dust fog clouds on touchdown
          for (let d = 0; d < 18; d++) {
            const ang = (d / 18) * Math.PI * 2 + Math.random() * 0.3;
            const rad = 2.0 + Math.random() * 4.5;
            const puffMat = new THREE.MeshBasicMaterial({
              color: d % 2 === 0 ? PALETTE.WARM_CREAM : PALETTE.LIMESTONE,
              transparent: true,
              opacity: 0.72,
              depthWrite: false,
            });
            const puff = new THREE.Mesh(this.dustSphereGeo, puffMat);
            const baseScale = 1.6 + Math.random() * 1.8;
            puff.position.set(Math.cos(ang) * rad, 1.0 + Math.random() * 1.4, Math.sin(ang) * rad);
            puff.scale.setScalar(baseScale);
            ap.group.add(puff);
            const spd = 2.2 + Math.random() * 4.4;
            ap.dustClouds.push({
              mesh: puff,
              vx: Math.cos(ang) * spd,
              vz: Math.sin(ang) * spd,
              vy: 0.7 + Math.random() * 1.2,
              life: 2.35,
              maxLife: 2.35,
              baseScale,
            });
          }
        }

        if (t < crumbleT) {
          // Briefly show intact landed apartment shuddering before crumbling into rubble
          const holdU = (t - slamT) / ap.landHoldDur;
          const squash = 1 - Math.sin(holdU * Math.PI) * 0.08;
          ap.building.scale.set(1 + (1 - squash) * 0.35, squash, 1 + (1 - squash) * 0.35);
          ap.building.position.x = (Math.random() - 0.5) * 0.25;
          ap.building.position.z = (Math.random() - 0.5) * 0.25;
        } else if (!ap.crumbled) {
          ap.crumbled = true;
          ap.building.visible = false;
          ap.shadowDisc.visible = false;

          // Spawn tumbling rubble chunks (more & taller for skyscraper boss drops) with 2.0s lifespan
          const colors = [PALETTE.LIMESTONE, PALETTE.LIMESTONE_WARM, PALETTE.BALCONY_GREEN, PALETTE.TERRACOTTA];
          const chunkMats = colors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }));
          const chunkCount = ap.isBoss ? 32 : 24;
          for (let k = 0; k < chunkCount; k++) {
            const ang = (k / chunkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
            const dist = 0.6 + Math.random() * 4.2;
            const sx = 0.65 + Math.random() * 1.15;
            const sy = 0.55 + Math.random() * 0.95;
            const sz = 0.65 + Math.random() * 1.15;
            const chunkMesh = new THREE.Mesh(this.debrisGeo, chunkMats[k % chunkMats.length]);
            chunkMesh.scale.set(sx, sy, sz);
            const px = Math.cos(ang) * dist;
            const pz = Math.sin(ang) * dist;
            const py = 0.8 + Math.random() * (ap.isBoss ? 8.5 : 4.8);
            chunkMesh.position.set(px, py, pz);
            chunkMesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
            ap.group.add(chunkMesh);
            const outSpd = 3.5 + Math.random() * 7.5;
            ap.debris.push({
              mesh: chunkMesh,
              x: px,
              y: py,
              z: pz,
              vx: Math.cos(ang) * outSpd,
              vy: 2.5 + Math.random() * 7.0,
              vz: Math.sin(ang) * outSpd,
              rx: (Math.random() - 0.5) * 8,
              rz: (Math.random() - 0.5) * 8,
              halfH: sy * 0.5,
              life: 2.0,
              maxLife: 2.0,
            });
          }
        }

        // Update rubble floor collisions & 2s fade
        for (let di = ap.debris.length - 1; di >= 0; di--) {
          const dChunk = ap.debris[di];
          dChunk.life -= dt;
          if (dChunk.life <= 0) {
            dChunk.mesh.visible = false;
            continue;
          }
          dChunk.vy -= 26 * dt;
          dChunk.x += dChunk.vx * dt;
          dChunk.y += dChunk.vy * dt;
          dChunk.z += dChunk.vz * dt;
          if (dChunk.y <= dChunk.halfH) {
            dChunk.y = dChunk.halfH;
            dChunk.vy = Math.abs(dChunk.vy) * 0.35;
            if (dChunk.vy < 0.8) dChunk.vy = 0;
            dChunk.vx *= 0.72;
            dChunk.vz *= 0.72;
          }
          dChunk.mesh.position.set(dChunk.x, dChunk.y, dChunk.z);
          if (dChunk.y > dChunk.halfH + 0.05) {
            dChunk.mesh.rotation.x += dChunk.rx * dt;
            dChunk.mesh.rotation.z += dChunk.rz * dt;
          }
          if (dChunk.life < 0.35) {
            const fade = Math.max(0.01, dChunk.life / 0.35);
            dChunk.mesh.scale.y = dChunk.halfH * 2 * fade;
          }
        }

        // Update billowing dust fog
        for (const puff of ap.dustClouds) {
          puff.life -= dt;
          if (puff.life <= 0) {
            puff.mesh.visible = false;
            continue;
          }
          const u = 1 - puff.life / puff.maxLife;
          puff.mesh.position.x += puff.vx * dt * (1 - u * 0.65);
          puff.mesh.position.z += puff.vz * dt * (1 - u * 0.65);
          puff.mesh.position.y += puff.vy * dt;
          puff.mesh.scale.setScalar(puff.baseScale * (1 + u * 1.45));
          (puff.mesh.material as THREE.MeshBasicMaterial).opacity = 0.72 * (1 - u);
        }
      }
    }

    // Staggered Festa Fireworks Nuke bursts
    const nukePalette = [0xff4d6d, 0xffd94a, 0x34d6c4, 0xc77dff, 0xffffff];
    for (let i = this.festaNukes.length - 1; i >= 0; i--) {
      const fn = this.festaNukes[i];
      fn.elapsed += dt;
      while (fn.elapsed >= fn.nextBurst && fn.burstIndex < 12) {
        const ang = (fn.burstIndex / 12) * Math.PI * 2 + fn.burstIndex * 0.4;
        const dist = fn.burstIndex === 0 ? 0 : 4 + ((fn.burstIndex * 3.7) % 12);
        const bx = fn.x + Math.cos(ang) * dist;
        const bz = fn.z + Math.sin(ang) * dist;
        const col = nukePalette[fn.burstIndex % nukePalette.length];
        this.spawnRing(bx, bz, col, 0.8, 7.5, 0.42, false);
        this.spawnEnergyPillar(bx, bz, col, 1.0, 10.5, 0.45, false);
        this.spawnShockDome(bx, bz, col, 6.8, 0.42, false);
        this.spawnBurst(bx, 1.4, bz, col, 10, 9.5, false);
        fn.burstIndex += 1;
        fn.nextBurst += 0.075;
      }
      if (fn.elapsed >= fn.duration && fn.burstIndex >= 12) {
        this.festaNukes.splice(i, 1);
      }
    }

    // Update Falling Fish (Torrential Rain event) & Rain/Heat particle curtains
    if (this.activeWeather === 'fish_rain') {
      const fx = focusPos?.x ?? 0;
      const fz = focusPos?.z ?? 0;
      for (const drop of this.rainStreaks) {
        drop.position.y -= dt * 36;
        drop.position.x -= dt * 4.5;
        if (drop.position.y < 0) {
          drop.position.set(fx + (Math.random() - 0.5) * 36, 16 + Math.random() * 6, fz + (Math.random() - 0.5) * 30);
        }
      }
    } else if (this.activeWeather === 'powercut' && !this.weatherIsNight) {
      const fx = focusPos?.x ?? 0;
      const fz = focusPos?.z ?? 0;
      for (const wisp of this.heatWisps) {
        wisp.position.y += dt * 2.4;
        wisp.scale.setScalar(0.8 + Math.sin(wisp.position.y * 2) * 0.25);
        if (wisp.position.y > 5.5) {
          wisp.position.set(fx + (Math.random() - 0.5) * 32, 0.2, fz + (Math.random() - 0.5) * 26);
        }
      }
    }

    for (let i = this.fallingFish.length - 1; i >= 0; i--) {
      const ff = this.fallingFish[i];
      ff.elapsed += dt;
      if (ff.elapsed >= ff.fallDur + ff.flapDur) {
        this.root.remove(ff.group);
        disposeObject3D(ff.group, this.sharedGeos, this.sharedMats);
        this.fallingFish.splice(i, 1);
        continue;
      }
      if (ff.elapsed < ff.fallDur) {
        const u = ff.elapsed / ff.fallDur;
        ff.fishMesh.position.y = (ff.isBoss ? 28 : 22) * (1 - u * u);
        ff.ring.scale.setScalar(0.55 + u * 0.65);
      } else {
        if (!ff.impacted) {
          ff.impacted = true;
          ff.ring.visible = false;
          this.spawnBurst(ff.x, 0.35 * ff.scale, ff.z, ff.isBoss ? PALETTE.EURO_GOLD : 0x8cdbff, ff.isBoss ? 18 : 8, ff.isBoss ? 9.5 : 5.5, false);
          this.spawnRing(ff.x, ff.z, ff.isBoss ? PALETTE.EURO_GOLD : 0x57c8ff, 0.3 * ff.scale, 1.9 * ff.scale, ff.isBoss ? 0.45 : 0.32, false);
          ff.onImpact?.(ff.x, ff.z);
        }
        const ft = ff.elapsed - ff.fallDur;
        const hop = Math.abs(Math.sin(ft * 14));
        ff.fishMesh.position.y = 0.16 * ff.scale + hop * 0.34 * ff.scale;
        ff.fishMesh.rotation.x = 0;
        ff.fishMesh.rotation.z = Math.PI * 0.5 + Math.sin(ft * 22) * 0.55;
        ff.fishMesh.rotation.y += dt * (ff.isBoss ? 3.2 : 4.2);
        if (ft > ff.flapDur - 0.5) {
          ff.fishMesh.scale.setScalar(ff.scale * Math.max(0.05, (ff.flapDur - ft) / 0.5));
        }
      }
    }

    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      const b = this.lightningBolts[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.root.remove(b.line);
        b.line.geometry.dispose();
        (b.line.material as THREE.Material).dispose();
        this.lightningBolts.splice(i, 1);
        continue;
      }
      (b.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, b.life / b.maxLife);
    }

    for (const pk of this.pickups) {
      pk.bobPhase += dt * 3.8;
      const special = isSpecialPickupKind(pk.kind);
      pk.mesh.position.y = (pk.y ?? 0) + (special ? 0.72 : 0.55) + Math.sin(pk.bobPhase) * (special ? 0.18 : 0.14);
      pk.mesh.rotation.y += dt * (special ? 2.8 : 2.4);
      if (special) {
        const beacon = pk.mesh.getObjectByName('pickupBeacon');
        if (beacon) {
          const pulse = 1 + Math.sin(pk.bobPhase * 1.4) * 0.18;
          beacon.scale.set(pulse, 1, pulse);
        }
      }
    }

    for (let i = this.speechBubbles.length - 1; i >= 0; i--) {
      const b = this.speechBubbles[i];
      b.life -= dt;
      if (b.life <= 0) {
        b.el.remove();
        this.speechBubbles.splice(i, 1);
        continue;
      }
      b.worldPos.y += dt * 0.25;
      this.projVec.copy(b.worldPos).project(camera);
      if (this.projVec.z > 1) {
        b.el.style.display = 'none';
      } else {
        b.el.style.display = 'block';
        const sx = (this.projVec.x * 0.5 + 0.5) * width;
        const sy = (-this.projVec.y * 0.5 + 0.5) * height;
        b.el.style.transform = `translate(-50%, -100%) translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
        b.el.style.opacity = b.life < 0.4 ? (b.life / 0.4).toFixed(2) : '1';
      }
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const f = this.floatingTexts[i];
      f.life -= dt;
      if (f.life <= 0) {
        f.el.remove();
        this.floatingTexts.splice(i, 1);
        continue;
      }
      f.worldPos.y += dt * 1.45;
      this.projVec.copy(f.worldPos).project(camera);
      if (this.projVec.z > 1) {
        f.el.style.display = 'none';
      } else {
        f.el.style.display = 'block';
        const sx = (this.projVec.x * 0.5 + 0.5) * width;
        const sy = (-this.projVec.y * 0.5 + 0.5) * height;
        f.el.style.transform = `translate(-50%, -50%) translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
        f.el.style.opacity = Math.min(1, (f.life / f.maxLife) * 1.4).toFixed(2);
      }
    }
  }
}
