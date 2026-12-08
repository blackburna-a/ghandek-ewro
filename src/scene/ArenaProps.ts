import * as THREE from 'three';
import {
  getAwningTexture,
  getKioskBannerTexture,
  getTallinjaLedTexture,
  getTallinjaSideTexture,
} from '../utils/textures';

export interface AnimatedNpc {
  group: THREE.Group;
  head: THREE.Object3D;
  rightArm: THREE.Object3D;
  phase: number;
}

export function createPoliceBarrier(length = 3.2): THREE.Group {
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xb7c2cc, metalness: 0.72, roughness: 0.32 });
  const blueStripeMat = new THREE.MeshStandardMaterial({ color: 0x164a8a, roughness: 0.5 });
  const g = new THREE.Group();

  const frameTop = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, length, 8), steelMat);
  frameTop.rotation.z = Math.PI / 2;
  frameTop.position.y = 1.05;
  const frameBot = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, length, 8), steelMat);
  frameBot.rotation.z = Math.PI / 2;
  frameBot.position.y = 0.25;
  g.add(frameTop, frameBot);

  const bars = Math.max(4, Math.floor(length / 0.36));
  for (let i = 0; i < bars; i++) {
    const bx = -length * 0.45 + (i / (bars - 1)) * (length * 0.9);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.82, 6), steelMat);
    bar.position.set(bx, 0.65, 0);
    g.add(bar);
  }

  for (const sx of [-length * 0.48, length * 0.48]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.06, 8), steelMat);
    leg.position.set(sx, 0.53, 0);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.55), steelMat);
    foot.position.set(sx, 0.025, 0);
    g.add(leg, foot);
  }

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.22, 0.06), blueStripeMat);
  plate.position.set(0, 0.86, 0);
  g.add(plate);
  return g;
}

export function createTallinjaBusMesh(isHero = false, routeText?: string): THREE.Group {
  const bus = new THREE.Group();
  const sideMat = new THREE.MeshStandardMaterial({ map: getTallinjaSideTexture(), roughness: 0.45 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f5, roughness: 0.5 });
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x52c43e, roughness: 0.45 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1c2d3b, roughness: 0.18, metalness: 0.15 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: 0.85 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.65, 9.2), sideMat);
  body.position.y = 1.82;
  body.castShadow = true;
  body.receiveShadow = true;
  bus.add(body);

  const acPod = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.34, 4.6), roofMat);
  acPod.position.set(0, 3.28, -0.4);
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 1.1), glassMat);
  hatch.position.set(0, 3.2, 2.9);
  bus.add(acPod, hatch);

  const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(2.82, 0.72, 0.32), greenMat);
  frontTrim.position.set(0, 0.88, -4.52);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.35, 0.14), glassMat);
  windshield.position.set(0, 2.05, -4.56);
  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.05, 0.14), glassMat);
  rearGlass.position.set(0, 2.25, 4.56);
  bus.add(frontTrim, windshield, rearGlass);

  if (isHero || routeText) {
    const ledMat = new THREE.MeshBasicMaterial({ map: getTallinjaLedTexture() });
    const frontLed = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.42, 0.12), ledMat);
    frontLed.position.set(0, 2.92, -4.6);
    const sideLed = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 2.4), ledMat);
    sideLed.position.set(1.42, 2.86, -1.8);
    bus.add(frontLed, sideLed);
  }

  for (const [wx, wz] of [
    [-1.34, -2.7],
    [1.34, -2.7],
    [-1.34, 2.5],
    [1.34, 2.5],
  ]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.34, 14), wheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.48, wz);
    bus.add(wheel);
  }

  return bus;
}

export function createParkedCarMesh(bodyColor: number): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.34, metalness: 0.25 });
  const cabinMat = new THREE.MeshStandardMaterial({ color: 0x202b36, roughness: 0.2, metalness: 0.2 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1a1d21, roughness: 0.86 });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.5 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.72, 4.15), bodyMat);
  chassis.position.y = 0.62;
  chassis.castShadow = true;
  chassis.receiveShadow = true;

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.58, 2.15), cabinMat);
  cabin.position.set(0, 1.24, -0.15);
  cabin.castShadow = true;

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 1.95), bodyMat);
  roof.position.set(0, 1.54, -0.15);

  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.05), plateMat);
  frontPlate.position.set(0, 0.46, 2.09);

  g.add(chassis, cabin, roof, frontPlate);

  for (const [wx, wz] of [
    [-0.95, 1.25],
    [0.95, 1.25],
    [-0.95, -1.25],
    [0.95, -1.25],
  ]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12), wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, 0.32, wz);
    g.add(w);
  }
  return g;
}

export function createTreeMesh(withPlanter = true, scale = 1.0): THREE.Group {
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd9c297, roughness: 0.84 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6e5136, roughness: 0.9 });
  const leafMatA = new THREE.MeshStandardMaterial({ color: 0x567d39, roughness: 0.85 });
  const leafMatB = new THREE.MeshStandardMaterial({ color: 0x6f9448, roughness: 0.85 });

  const g = new THREE.Group();
  g.scale.setScalar(scale);

  if (withPlanter) {
    const planter = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.4, 0.72, 16), stoneMat);
    planter.position.y = 0.36;
    planter.castShadow = true;
    planter.receiveShadow = true;
    g.add(planter);
  }

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 2.2, 10), trunkMat);
  trunk.position.y = withPlanter ? 1.45 : 1.1;
  trunk.castShadow = true;
  g.add(trunk);

  const baseY = withPlanter ? 2.8 : 2.5;
  for (const [px, py, pz, r, useA] of [
    [0, baseY, 0, 1.55, true],
    [-0.85, baseY - 0.15, 0.45, 1.05, false],
    [0.85, baseY - 0.1, -0.35, 1.1, false],
    [0.15, baseY + 0.7, 0.2, 1.0, true],
  ] as [number, number, number, number, boolean][]) {
    const canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), useA ? leafMatA : leafMatB);
    canopy.position.set(px, py, pz);
    canopy.castShadow = true;
    g.add(canopy);
  }
  return g;
}

export function createSimpleNpcMesh(shirtColor: number, pantsColor = 0x2b323d, holdingItem = false): AnimatedNpc {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xdba982, roughness: 0.7 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.75 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.85 });

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.65, 0.24), pantsMat);
  legs.position.y = 0.325;
  legs.castShadow = true;

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.56, 8), shirtMat);
  torso.position.y = 0.94;
  torso.castShadow = true;

  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.19, 1), skinMat);
  head.position.y = 1.4;
  head.castShadow = true;

  const rightArm = new THREE.Group();
  rightArm.position.set(0.28, 1.15, 0);
  const rLimb = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.42, 6), shirtMat);
  rLimb.position.y = -0.2;
  rightArm.add(rLimb);

  if (holdingItem) {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.05, 0.13, 8),
      new THREE.MeshStandardMaterial({ color: 0xf4c842, roughness: 0.4 })
    );
    cup.position.set(0, -0.44, 0.06);
    rightArm.add(cup);
  }

  const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.42, 6), shirtMat);
  leftArm.position.set(-0.28, 0.95, 0);

  group.add(legs, torso, head, rightArm, leftArm);
  return {
    group,
    head,
    rightArm,
    phase: Math.random() * Math.PI * 2,
  };
}

/**
 * Maltese street kiosk with warm lit interior service window, an NPC cashier visibly standing inside,
 * awning, and rooftop signboard.
 */
export function createKioskWithCashier(
  w: number,
  d: number,
  stripeA: string,
  stripeB: string,
  bannerTitle: string,
  shirtColor = 0xe8f0f5
): { group: THREE.Group; npcs: AnimatedNpc[] } {
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xefe1c4, roughness: 0.8 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x2f2824, roughness: 0.72 });
  const counterMat = new THREE.MeshStandardMaterial({ color: 0xc99c62, roughness: 0.65 });
  const insideGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffdf94,
    emissive: 0xd98e26,
    emissiveIntensity: 0.42,
    roughness: 0.5,
  });
  const awningMat = new THREE.MeshStandardMaterial({ map: getAwningTexture(stripeA, stripeB), roughness: 0.78 });
  const signMat = new THREE.MeshBasicMaterial({ map: getKioskBannerTexture(bannerTitle, stripeA) });

  const g = new THREE.Group();
  // Lower counter wall
  const baseWall = new THREE.Mesh(new THREE.BoxGeometry(w, 1.1, d), wallMat);
  baseWall.position.y = 0.55;
  baseWall.castShadow = true;

  // Back wall + left/right pillars creating an open service window
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, 2.0, 0.3), insideGlowMat);
  backWall.position.set(0, 2.1, -d * 0.42);
  const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.0, d), wallMat);
  pillarL.position.set(-w * 0.5 + 0.225, 2.1, 0);
  const pillarR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.0, d), wallMat);
  pillarR.position.set(w * 0.5 - 0.225, 2.1, 0);

  // Wooden serving ledge
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.12, 0.6), counterMat);
  ledge.position.set(0, 1.12, d * 0.5 + 0.14);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.3, d + 0.35), trimMat);
  roof.position.y = 3.2;

  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, 0.68, 0.14), signMat);
  signBoard.position.set(0, 3.62, d * 0.5 + 0.05);

  const awning = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.18, 1.6), awningMat);
  awning.position.set(0, 2.55, d * 0.5 + 0.7);
  awning.rotation.x = 0.24;
  awning.castShadow = true;

  g.add(baseWall, backWall, pillarL, pillarR, ledge, roof, signBoard, awning);

  // Cashier NPC standing visibly behind counter inside the open kiosk
  const cashier = createSimpleNpcMesh(shirtColor, 0x222933, true);
  cashier.group.position.set(0, 0.35, 0.05);
  g.add(cashier.group);

  return { group: g, npcs: [cashier] };
}

export function createStreetLampMesh(): { group: THREE.Group; bulbMat: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x252d36, roughness: 0.45, metalness: 0.6 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff0b8,
    emissive: 0xffbf47,
    emissiveIntensity: 0.15,
    roughness: 0.3,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.7, 8), poleMat);
  base.position.y = 0.35;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.4, 8), poleMat);
  pole.position.y = 2.6;
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.18, 0.42, 8), poleMat);
  head.position.y = 4.95;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), bulbMat);
  bulb.position.y = 4.72;
  g.add(base, pole, head, bulb);
  return { group: g, bulbMat };
}
