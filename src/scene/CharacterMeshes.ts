import * as THREE from 'three';
import type { BeggarType, CharacterVisualHandle, ClassId } from '../types';
import { STUDENT_CLASSES } from '../data/config';
import { getWornFabricTexture } from '../utils/textures';

function makeMat(
  color: number,
  options: { map?: THREE.Texture | null; roughness?: number; metalness?: number; emissive?: number } = {}
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    map: options.map ?? null,
    roughness: options.roughness ?? 0.72,
    metalness: options.metalness ?? 0.05,
    emissive: options.emissive ?? 0x000000,
    flatShading: false,
  });
}

/**
 * Smooth stylized Maltese MCAST student with rounded head, sculpted hair, fitted hoodie,
 * lanyard ID badge, rounded backpack + Kinnie bottle, sneakers, and aim indicator.
 */
export function createStudentMesh(classId: ClassId): CharacterVisualHandle {
  const cfg = STUDENT_CLASSES[classId];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMat = makeMat(0xe2b18d, { roughness: 0.65 });
  const shirtMat = makeMat(cfg.primaryColor, { roughness: 0.68 });
  const accentMat = makeMat(cfg.accentColor, { roughness: 0.55 });
  const jeansMat = makeMat(0x283e56, { roughness: 0.8 });
  const shoeMat = makeMat(0x242932, { roughness: 0.7 });
  const soleMat = makeMat(0xf4f6f8, { roughness: 0.6 });
  const hairMat = makeMat(classId === 'art' ? 0x3b2434 : 0x241c18, { roughness: 0.75 });
  const packMat = makeMat(0x1f2b38, { roughness: 0.72 });

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.62, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const aimIndicator = new THREE.Group();
  const aimRing = new THREE.Mesh(
    new THREE.RingGeometry(0.66, 0.74, 24),
    new THREE.MeshBasicMaterial({ color: cfg.accentColor, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
  );
  aimRing.rotation.x = -Math.PI / 2;
  aimRing.position.y = 0.03;
  const aimArrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.36, 12),
    new THREE.MeshBasicMaterial({ color: cfg.accentColor, transparent: true, opacity: 0.9 })
  );
  aimArrow.rotation.x = Math.PI / 2;
  aimArrow.position.set(0, 0.05, 0.88);
  aimIndicator.add(aimRing, aimArrow);
  root.add(aimIndicator);

  // Legs
  const makeLeg = (x: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.68, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.34, 6, 12), jeansMat);
    thigh.position.y = -0.26;
    thigh.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.14, 6, 10), shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, -0.56, 0.05);
    const sole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 12), soleMat);
    sole.position.set(0, -0.64, 0.04);
    leg.add(thigh, shoe, sole);
    return leg;
  };
  const leftLeg = makeLeg(-0.16);
  const rightLeg = makeLeg(0.16);
  bodyGroup.add(leftLeg, rightLeg);

  // Torso (smooth capsule jacket + collar + MCAST lanyard)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.38, 8, 16), shirtMat);
  torso.scale.set(1.08, 1, 0.72);
  torso.position.y = 1.02;
  torso.castShadow = true;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.055, 8, 16), accentMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.32;
  const lanyard = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.32, 8), accentMat);
  lanyard.position.set(0.08, 1.12, 0.19);
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.03), makeMat(0xffffff));
  badge.position.set(0.08, 0.94, 0.21);
  bodyGroup.add(torso, collar, lanyard, badge);

  // Rounded MCAST Backpack + Kinnie bottle
  const pack = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.28, 8, 14), packMat);
  pack.scale.set(1.1, 1, 0.65);
  pack.position.set(0, 1.04, -0.27);
  pack.castShadow = true;
  const pocket = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.12, 6, 12), accentMat);
  pocket.scale.set(1.15, 1, 0.55);
  pocket.position.set(0, 0.9, -0.38);
  const kinnie = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 10), makeMat(0xe87b24));
  kinnie.position.set(0.24, 0.96, -0.27);
  bodyGroup.add(pack, pocket, kinnie);

  // Smooth Head + sculpted hair
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 18, 14), skinMat);
  head.position.y = 1.58;
  head.castShadow = true;
  const eyeMat = makeMat(0x1a1a1a);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), eyeMat);
  eyeL.position.set(-0.09, 1.6, 0.22);
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), eyeMat);
  eyeR.position.set(0.09, 1.6, 0.22);
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.265, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hairCap.position.set(0, 1.61, -0.02);
  hairCap.rotation.x = -0.18;
  bodyGroup.add(head, eyeL, eyeR, hairCap);

  if (classId === 'ict') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.035, 8, 16, Math.PI), accentMat);
    band.position.set(0, 1.62, 0);
    const cupL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 12), accentMat);
    cupL.rotation.z = Math.PI / 2;
    cupL.position.set(-0.27, 1.58, 0);
    const cupR = cupL.clone();
    cupR.position.x = 0.27;
    bodyGroup.add(band, cupL, cupR);
  } else if (classId === 'art') {
    const beret = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.09, 16), accentMat);
    beret.position.set(0.05, 1.84, -0.02);
    beret.rotation.z = -0.16;
    bodyGroup.add(beret);
  }

  // Arms
  const makeArm = (x: number): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(x, 1.24, 0);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.34, 6, 10), shirtMat);
    sleeve.position.y = -0.22;
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), skinMat);
    hand.position.y = -0.46;
    arm.add(sleeve, hand);
    return arm;
  };
  const leftArm = makeArm(-0.37);
  const rightArm = makeArm(0.37);
  bodyGroup.add(leftArm, rightArm);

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
    flashMaterials,
    baseEmissives,
  };
}

/**
 * Smooth stylized Maltese beggars in classic run-down Maltese attire:
 * curved tweed flat caps (berritta), patched waistcoats (sidrija), frayed flokk vests,
 * draped xall shawls, suspenders (ċineg), gnarled canes (bastun), and tin cups.
 */
export function createBeggarMesh(type: BeggarType): CharacterVisualHandle {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const isBoss = type.startsWith('boss_');
  const scale =
    type === 'boss_terminus'
      ? 1.82
      : type === 'boss_two_euro' || type === 'boss_kiosk'
        ? 1.7
        : type === 'boss_smoker' || type === 'boss_triton'
          ? 1.62
          : type === 'boss_stinky'
            ? 1.56
            : type === 'blocker'
              ? 1.22
              : type === 'swarmer'
                ? 0.86
                : 1.0;

  bodyGroup.scale.setScalar(scale);

  const skinMat = makeMat(type === 'nanna' ? 0xd9b091 : 0xcfa07a, { roughness: 0.72 });
  const shirtHex =
    type === 'hustler' ? '#d8cfb8' : type === 'nanna' ? '#564759' : '#c9bfa6';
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
                : '#7d6c4d';
  const vestBaseHex =
    type === 'classic'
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

  const vestTex = getWornFabricTexture(vestBaseHex, patchHex);
  const vestMat = makeMat(0xffffff, { map: vestTex, roughness: 0.88 });
  const shirtMat = makeMat(new THREE.Color(shirtHex).getHex(), { roughness: 0.84 });
  const pantsMat = makeMat(type === 'nanna' ? 0x38323e : 0x3b3832, { roughness: 0.86 });
  const capMat = makeMat(type === 'boss_terminus' ? 0x1e3c4c : 0x3a3228, { roughness: 0.82 });
  const tinMat = makeMat(0xb8bec2, { roughness: 0.4, metalness: 0.6 });

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.58 * scale, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  let bossRing: THREE.Object3D | undefined;
  if (isBoss) {
    const ringColor =
      type === 'boss_stinky'
        ? 0x7cd926
        : type === 'boss_smoker'
          ? 0x9aa3ab
          : type === 'boss_two_euro'
            ? 0xf5c644
            : 0xff5a36;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.12, 1.4, 32),
      new THREE.MeshBasicMaterial({
        color: ringColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    root.add(ring);
    bossRing = ring;
  }

  // Legs
  const makeLeg = (x: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.64, 0);
    const trouser = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.34, 6, 10), pantsMat);
    trouser.position.y = -0.25;
    trouser.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.13, 6, 10), makeMat(0x2a241e));
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, -0.54, 0.04);
    leg.add(trouser, shoe);
    return leg;
  };
  const leftLeg = makeLeg(-0.15);
  const rightLeg = makeLeg(0.15);
  bodyGroup.add(leftLeg, rightLeg);

  // Slightly hunched torso + patched waistcoat/vest
  const torsoRadius = type === 'blocker' || isBoss ? 0.32 : 0.27;
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(torsoRadius, 0.38, 8, 16), shirtMat);
  torso.scale.set(1.06, 1, 0.74);
  torso.position.y = 0.98;
  torso.castShadow = true;
  const vest = new THREE.Mesh(new THREE.CylinderGeometry(torsoRadius * 1.05, torsoRadius * 1.08, 0.52, 16), vestMat);
  vest.scale.set(1.05, 1, 0.76);
  vest.position.y = 0.98;
  bodyGroup.add(torso, vest);

  if (type === 'blocker') {
    const strapMat = makeMat(0x8a3a2b);
    for (const sx of [-0.16, 0.16]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.54, 0.42), strapMat);
      strap.position.set(sx, 1.0, 0);
      bodyGroup.add(strap);
    }
  }

  if (type === 'nanna') {
    // Draped traditional Maltese shoulder shawl (xall) & skirt
    const shawl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.28, 16), makeMat(0x2c2530));
    shawl.scale.set(1.1, 1, 0.8);
    shawl.position.y = 1.2;
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 0.46, 16), makeMat(0x473a4c));
    skirt.position.y = 0.64;
    bodyGroup.add(shawl, skirt);
  }

  if (isBoss) {
    const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.45, 16), vestMat);
    coat.scale.set(1.08, 1, 0.78);
    coat.position.y = 0.65;
    bodyGroup.add(coat);
  }

  // Head + classic Maltese headwear
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.5, 0.05);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 12), skinMat);
  head.castShadow = true;
  const eyeMat = makeMat(0x1f1a17);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
  eyeL.position.set(-0.085, 0.02, 0.2);
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
  eyeR.position.set(0.085, 0.02, 0.2);
  headGroup.add(head, eyeL, eyeR);

  if (type === 'nanna') {
    const scarf = new THREE.Mesh(
      new THREE.SphereGeometry(0.25, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
      makeMat(0x2a232e)
    );
    scarf.position.set(0, 0.03, -0.02);
    scarf.rotation.x = -0.35;
    headGroup.add(scarf);
  } else if (type === 'boss_terminus' || type === 'boss_two_euro') {
    const capCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.23, 0.18, 16), capMat);
    capCrown.position.y = 0.22;
    const capBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 16, 1, false, -0.9, 1.8), makeMat(0x16191e));
    capBrim.position.set(0, 0.12, 0.14);
    const crest = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), makeMat(0xf4c842));
    crest.position.set(0, 0.22, 0.24);
    headGroup.add(capCrown, capBrim, crest);
  } else {
    // Classic crooked Maltese berritta (smooth curved tweed flat cap)
    const capGroup = new THREE.Group();
    capGroup.rotation.z = type === 'hustler' ? -0.14 : 0.11;
    if (type === 'hustler') capGroup.rotation.y = Math.PI * 0.85;
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.255, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), capMat);
    crown.scale.set(1.05, 0.65, 1.15);
    crown.position.set(0, 0.14, 0.02);
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.035, 14, 1, false, -0.9, 1.8), capMat);
    visor.position.set(0, 0.13, 0.15);
    capGroup.add(crown, visor);
    headGroup.add(capGroup);
  }
  if (type === 'boss_smoker') {
    // Lit cigarette sticking out of mouth with glowing orange ember
    const cig = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 8), makeMat(0xf5f5f5));
    cig.rotation.x = Math.PI / 2;
    cig.rotation.z = -0.2;
    cig.position.set(0.06, -0.07, 0.28);
    const ember = new THREE.Mesh(
      new THREE.SphereGeometry(0.028, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff5511 })
    );
    ember.position.set(0.08, -0.07, 0.4);
    headGroup.add(cig, ember);
  }
  bodyGroup.add(headGroup);

  // Arms — outstretched right arm begging with tin cup / ticket / bastun!
  const leftArm = new THREE.Group();
  leftArm.position.set(-torsoRadius * 1.15, 1.2, 0);
  const lSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.34, 6, 10), shirtMat);
  lSleeve.position.y = -0.2;
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), skinMat);
  lHand.position.y = -0.45;
  leftArm.add(lSleeve, lHand);
  if (type === 'nanna') {
    const bag = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.26, 10), makeMat(0x7d6546));
    bag.position.set(-0.04, -0.62, 0.04);
    leftArm.add(bag);
  } else if (type === 'boss_two_euro') {
    // Second tin & €2 coin sign in left hand
    const cupL = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.11, 0.28, 12),
      makeMat(0xd9a838, { metalness: 0.65, roughness: 0.3 })
    );
    cupL.position.set(0, -0.52, 0.06);
    leftArm.add(cupL);
  }
  bodyGroup.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(torsoRadius * 1.15, 1.2, 0.05);
  rightArm.rotation.x = -0.95;
  const rSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.34, 6, 10), shirtMat);
  rSleeve.position.y = -0.2;
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), skinMat);
  rHand.position.y = -0.45;
  rightArm.add(rSleeve, rHand);

  if (type === 'blocker') {
    const caneMat = makeMat(0x523118);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.035, 0.94, 10), caneMat);
    shaft.position.set(0, -0.68, 0.08);
    const crook = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.032, 8, 12, Math.PI), caneMat);
    crook.position.set(0, -0.22, 0.14);
    crook.rotation.y = Math.PI / 2;
    rightArm.add(shaft, crook);
  } else if (type === 'hustler') {
    const ticket = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.22), makeMat(0xf5eed6));
    ticket.position.set(0, -0.5, 0.08);
    rightArm.add(ticket);
  } else {
    const cupMat = isBoss ? makeMat(0xd9a838, { metalness: 0.6, roughness: 0.35 }) : tinMat;
    const r = isBoss ? 0.13 : 0.085;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.15, r * 0.9, r * 2.2, 12), cupMat);
    cup.position.set(0, -0.52, 0.06);
    rightArm.add(cup);
  }
  bodyGroup.add(rightArm);

  const flashMaterials = [vestMat, shirtMat, skinMat];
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
