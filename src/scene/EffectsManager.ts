import * as THREE from 'three';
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
  kind: 'stink' | 'smoke' | 'flask_splash' | 'dirt_patch';
  x: number;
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
  | 'carrot'
  | 'brick'
  | 'fireworks_box';

export interface PickupInstance {
  id: number;
  kind: PickupKind;
  x: number;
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
  carrot: 0xff8c2b,
  brick: 0xf5b851,
  fireworks_box: 0xff4d6d,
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
  if (kind === 'xp') {
    const xpColors = [0x39e5c6, 0x3ef26e, 0xffd644, 0xe55cff];
    const xpScales = [1.0, 1.24, 1.48, 1.72];
    const idx = Math.max(0, Math.min(3, tier - 1));
    const m = new THREE.Mesh(
      shared?.xpGeo ?? new THREE.OctahedronGeometry(0.24, 1),
      shared?.xpTierMats?.[idx] ??
        new THREE.MeshStandardMaterial({ color: xpColors[idx], emissive: xpColors[idx], emissiveIntensity: 0.45, roughness: 0.25 })
    );
    m.scale.setScalar(xpScales[idx]);
    return m;
  }

  if (kind === 'euro') {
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
  }

  const root = new THREE.Group();
  const propGroup = new THREE.Group();
  propGroup.scale.setScalar(1.35);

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
    propGroup.add(card);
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
    propGroup.add(body, filter, ember);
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
      propGroup.add(w);
    }
    propGroup.add(deck, grip);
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
    propGroup.add(crust, filling);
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
      propGroup.add(frond);
    }
    propGroup.add(rootCone);
  } else if (kind === 'brick') {
    const block = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.35, 0.38),
      new THREE.MeshStandardMaterial({ color: 0xe3b172, emissive: 0x704114, emissiveIntensity: 0.45, roughness: 0.65 })
    );
    const holeMat = new THREE.MeshStandardMaterial({ color: 0x3d2410, roughness: 0.9 });
    for (const hx of [-0.16, 0.16]) {
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.37, 0.2), holeMat);
      core.position.x = hx;
      propGroup.add(core);
    }
    propGroup.add(block);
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
      propGroup.add(tube);
    }
    propGroup.add(crate, ribbon);
  } else {
    const m = new THREE.Mesh(
      shared?.pastizziGeo ?? new THREE.SphereGeometry(0.24, 12, 10),
      shared?.pastizziMat ??
        new THREE.MeshStandardMaterial({ color: 0xf2b544, emissive: 0x804c0a, emissiveIntensity: 0.45, roughness: 0.48 })
    );
    m.scale.set(1.45, 0.78, 1.0);
    propGroup.add(m);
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
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry && (!sharedGeos || !sharedGeos.has(mesh.geometry))) {
      mesh.geometry.dispose();
    }
    const m = mesh.material;
    if (m) {
      const mats = Array.isArray(m) ? m : [m];
      for (const mat of mats) {
        if (!sharedMats || !sharedMats.has(mat)) {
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

interface KarozzinStampedeEffect {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  legs: THREE.Mesh[];
  cx: number;
  cz: number;
  dirX: number;
  dirZ: number;
  elapsed: number;
  duration: number;
  dustTimer: number;
}

interface ApartmentDropEffect {
  group: THREE.Group;
  building: THREE.Group;
  ring: THREE.Mesh;
  x: number;
  z: number;
  elapsed: number;
  warnDur: number;
  fallDur: number;
  holdDur: number;
  totalDur: number;
  impacted: boolean;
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

  private readonly sharedGeos = new Set<THREE.BufferGeometry>();
  private readonly sharedMats = new Set<THREE.Material>();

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

    mesh.position.set(opts.x, 1.0, opts.z);
    this.root.add(mesh);

    this.projectiles.push({
      ...opts,
      id: this.nextEntityId++,
      scale,
      maxLife: opts.life,
      hitIds: new Set(),
      mesh,
    });
  }

  spawnHazardZone(
    kind: 'stink' | 'smoke' | 'flask_splash' | 'dirt_patch',
    x: number,
    z: number,
    radius: number,
    dps: number,
    life: number,
    fromPlayer = false,
    ownerId?: string,
    sourceKey?: string
  ): void {
    const color =
      kind === 'stink'
        ? 0x76cc24
        : kind === 'flask_splash'
          ? 0x3ef29b
          : kind === 'dirt_patch'
            ? 0x6b4423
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
    mesh.position.set(x, 0.06, z);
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

  spawnTelegraph(x: number, z: number, radius: number, duration: number, onTrigger: () => void): void {
    const outerMesh = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.9, radius, 32),
      new THREE.MeshBasicMaterial({ color: 0xff3d3d, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    outerMesh.rotation.x = -Math.PI / 2;
    outerMesh.position.set(x, 0.08, z);

    const innerMesh = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 32),
      new THREE.MeshBasicMaterial({ color: 0xff4538, transparent: true, opacity: 0.32, depthWrite: false })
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
    const mat = new THREE.MeshBasicMaterial({ color, transparent: alpha < 0.99, opacity: alpha });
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
    nextMesh.position.set(pk.x, 0.55, pk.z);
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
    value: number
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
    mesh.position.set(x, isSpecialPickupKind(kind) ? 0.72 : 0.55, z);
    this.root.add(mesh);

    const pk: PickupInstance = {
      id: this.nextEntityId++,
      kind,
      x,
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

  /** Spawns a 5-lane herd of horses pulling old-school Maltese karozzin carriages rushing across the arena. */
  spawnKarozzinStampede(centerX: number, centerZ: number, dirX: number, dirZ: number): void {
    const group = new THREE.Group();
    const wheels: THREE.Mesh[] = [];
    const legs: THREE.Mesh[] = [];
    const yaw = Math.atan2(dirX, dirZ);

    const horseMat = new THREE.MeshStandardMaterial({ color: 0x6b3a1c, roughness: 0.72 });
    const maneMat = new THREE.MeshStandardMaterial({ color: 0x1e140d, roughness: 0.85 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c2d1f, roughness: 0.65 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xf5c644, metalness: 0.65, roughness: 0.3 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xf6eedb, roughness: 0.75 });
    const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.1, 12);
    const legGeo = new THREE.BoxGeometry(0.14, 0.6, 0.14);

    for (const laneOffset of [-8, -4, 0, 4, 8]) {
      const unit = new THREE.Group();
      unit.position.set(laneOffset, 0, 0);

      // Horse (leading at z = +1.4)
      const hBody = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.65, 1.45), horseMat);
      hBody.position.set(0, 0.92, 1.45);
      const hNeck = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.68, 0.42), horseMat);
      hNeck.position.set(0, 1.38, 2.05);
      hNeck.rotation.x = 0.45;
      const hHead = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.62), horseMat);
      hHead.position.set(0, 1.56, 2.38);
      hHead.rotation.x = 0.25;
      const hMane = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.64, 0.18), maneMat);
      hMane.position.set(0, 1.44, 1.92);
      hMane.rotation.x = 0.45;
      unit.add(hBody, hNeck, hHead, hMane);

      for (const [lx, lz] of [
        [-0.22, 1.95],
        [0.22, 1.95],
        [-0.22, 0.95],
        [0.22, 0.95],
      ]) {
        const leg = new THREE.Mesh(legGeo, horseMat);
        leg.position.set(lx, 0.42, lz);
        unit.add(leg);
        legs.push(leg);
      }

      // Traditional Wooden Karozzin Carriage (at z = -1.1)
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.95, 1.8), woodMat);
      cab.position.set(0, 1.05, -1.05);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.18, 2.0), canopyMat);
      roof.position.set(0, 2.15, -1.05);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 1.84), brassMat);
      trim.position.set(0, 1.5, -1.05);
      unit.add(cab, roof, trim);

      for (const sx of [-0.6, 0.6]) {
        for (const pz of [-1.85, -0.35]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.68, 6), brassMat);
          post.position.set(sx, 1.82, pz);
          unit.add(post);
        }
        const wheel = new THREE.Mesh(wheelGeo, brassMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(sx + Math.sign(sx) * 0.14, 0.45, -1.05);
        unit.add(wheel);
        wheels.push(wheel);
      }

      // Trace shafts linking horse to carriage
      for (const sx of [-0.38, 0.38]) {
        const pole = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 1.6), woodMat);
        pole.position.set(sx, 0.85, 0.35);
        unit.add(pole);
      }

      group.add(unit);
    }

    group.rotation.y = yaw;
    group.position.set(centerX - dirX * 22, 0, centerZ - dirZ * 22);
    this.root.add(group);
    this.stampedes.push({
      group,
      wheels,
      legs,
      cx: centerX,
      cz: centerZ,
      dirX,
      dirZ,
      elapsed: 0,
      duration: 2.4,
      dustTimer: 0,
    });
  }

  /** Drops an entire 4-storey Maltese limestone apartment block onto enemies. */
  spawnApartmentDrop(x: number, z: number): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(9.6, 11.4, 36),
      new THREE.MeshBasicMaterial({ color: 0xff5a36, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    group.add(ring);

    const building = new THREE.Group();
    building.position.y = 28;
    const stone = new THREE.MeshStandardMaterial({ color: 0xe6d2a4, roughness: 0.82 });
    const balconyMat = new THREE.MeshStandardMaterial({ color: 0x1c5c3b, roughness: 0.65 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x26445e, metalness: 0.45, roughness: 0.25 });
    const tankMat = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.7 });
    const craneMat = new THREE.MeshStandardMaterial({ color: 0xf5c644, roughness: 0.45 });

    const block = new THREE.Mesh(new THREE.BoxGeometry(9.6, 13.5, 8.2), stone);
    block.position.y = 6.75;
    block.castShadow = true;
    building.add(block);

    // Traditional Maltese closed timber balconies (gallariji) across stories
    for (const floorY of [3.2, 6.4, 9.6, 12.2]) {
      for (const side of [-1, 1]) {
        const gal = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.9, 1.0), balconyMat);
        gal.position.set(side * 2.2, floorY, 4.4);
        const galBack = gal.clone();
        galBack.position.z = -4.4;
        building.add(gal, galBack);
      }
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 8.35), glassMat);
      win.position.set(0, floorY, 0);
      building.add(win);
    }

    // Rooftop water tank + mini crane boom
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.4, 12), tankMat);
    tank.position.set(-2.5, 14.2, -1.5);
    const mast = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.8, 0.45), craneMat);
    mast.position.set(2.4, 15.4, 1.2);
    const jib = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.42, 0.42), craneMat);
    jib.position.set(0.2, 17.2, 1.2);
    building.add(tank, mast, jib);

    group.add(building);
    this.root.add(group);
    this.apartments.push({
      group,
      building,
      ring,
      x,
      z,
      elapsed: 0,
      warnDur: 0.22,
      fallDur: 0.34,
      holdDur: 1.05,
      totalDur: 1.95,
      impacted: false,
    });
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

  updateVisuals(dt: number, camera: THREE.PerspectiveCamera, width: number, height: number): void {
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

    // Animate charging Karozzin horses & carriages
    for (let i = this.stampedes.length - 1; i >= 0; i--) {
      const st = this.stampedes[i];
      st.elapsed += dt;
      if (st.elapsed >= st.duration) {
        this.root.remove(st.group);
        disposeObject3D(st.group, this.sharedGeos, this.sharedMats);
        this.stampedes.splice(i, 1);
        continue;
      }
      const prog = -22 + (st.elapsed / st.duration) * 44;
      st.group.position.set(st.cx + st.dirX * prog, 0, st.cz + st.dirZ * prog);
      for (const w of st.wheels) w.rotation.x += dt * 16;
      const gallop = st.elapsed * 22;
      for (let li = 0; li < st.legs.length; li++) {
        st.legs[li].rotation.x = Math.sin(gallop + li * 1.4) * 0.65;
      }
      st.dustTimer -= dt;
      if (st.dustTimer <= 0) {
        st.dustTimer = 0.08;
        this.spawnBurst(st.group.position.x, 0.3, st.group.position.z, 0xd8c39b, 4, 4.0, true);
      }
    }

    // Animate falling Maltese limestone apartment blocks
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
      if (t < ap.warnDur) {
        ap.building.position.y = 28;
        ap.ring.scale.setScalar(0.85 + Math.sin(t * 36) * 0.12);
      } else if (t < ap.warnDur + ap.fallDur) {
        const u = (t - ap.warnDur) / ap.fallDur;
        ap.building.position.y = 28 * (1 - u * u);
      } else {
        ap.building.position.y = 0;
        if (!ap.impacted) {
          ap.impacted = true;
          ap.ring.visible = false;
          this.spawnShockDome(ap.x, ap.z, 0xf2c97d, 11.5, 0.55, false);
          this.spawnRing(ap.x, ap.z, 0xffd94a, 2.0, 12.0, 0.45, false);
          this.spawnBurst(ap.x, 1.2, ap.z, 0xe8d5aa, 22, 11.0, false);
        }
        const fadeStart = ap.warnDur + ap.fallDur + ap.holdDur;
        if (t > fadeStart) {
          const sink = (t - fadeStart) / Math.max(0.05, ap.totalDur - fadeStart);
          ap.building.position.y = -sink * 14.5;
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

    for (const pk of this.pickups) {
      pk.bobPhase += dt * 3.8;
      const special = isSpecialPickupKind(pk.kind);
      pk.mesh.position.y = (special ? 0.72 : 0.55) + Math.sin(pk.bobPhase) * (special ? 0.18 : 0.14);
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
