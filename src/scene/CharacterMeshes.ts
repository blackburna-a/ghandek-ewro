import * as THREE from 'three';
import type { BeggarType, CharacterVisualHandle, ClassId } from '../types';
import { STUDENT_CLASSES } from '../data/config';
import { getWornFabricTexture } from '../utils/textures';

function makeMat(
  color: number,
  options: { map?: THREE.Texture | null; roughness?: number; metalness?: number; emissive?: number; flat?: boolean } = {}
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    map: options.map ?? null,
    roughness: options.roughness ?? 0.72,
    metalness: options.metalness ?? 0.06,
    emissive: options.emissive ?? 0x000000,
    flatShading: options.flat ?? true,
  });
}

function attachClassWeaponProp(rightArm: THREE.Group, classId: ClassId): void {
  if (classId === 'sports') {
    const bat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.025, 0.92, 8),
      makeMat(0xd49448, { roughness: 0.55 })
    );
    bat.rotation.x = Math.PI / 2 - 0.35;
    bat.position.set(0.02, -0.45, 0.36);
    rightArm.add(bat);
  } else if (classId === 'engineering') {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.24, 6), makeMat(0x52341c));
    fork.position.set(0, -0.46, 0.14);
    const prongL = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 6), makeMat(0xcfd8e3, { metalness: 0.7 }));
    prongL.position.set(-0.07, -0.34, 0.14);
    prongL.rotation.z = 0.35;
    const prongR = prongL.clone();
    prongR.position.x = 0.07;
    prongR.rotation.z = -0.35;
    rightArm.add(fork, prongL, prongR);
  } else if (classId === 'science') {
    const flask = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.14, 0.28, 8),
      makeMat(0x3ef29b, { emissive: 0x0e6e40, roughness: 0.25 })
    );
    flask.position.set(0, -0.48, 0.14);
    rightArm.add(flask);
  } else if (classId === 'maritime') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.05, 7), makeMat(0x8c6239));
    pole.rotation.x = Math.PI / 2 - 0.25;
    pole.position.set(0, -0.45, 0.38);
    const hook = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.028, 6, 10, Math.PI * 1.2),
      makeMat(0xd4dde6, { metalness: 0.75 })
    );
    hook.position.set(0, -0.32, 0.86);
    hook.rotation.y = Math.PI / 2;
    rightArm.add(pole, hook);
  } else if (classId === 'ict') {
    const phone = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.03, 0.2),
      makeMat(0x45d8ff, { emissive: 0x0e5b78, roughness: 0.25 })
    );
    phone.position.set(0, -0.48, 0.14);
    rightArm.add(phone);
  } else if (classId === 'art') {
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.26, 8), makeMat(0xf27d24));
    bottle.position.set(0, -0.46, 0.12);
    rightArm.add(bottle);
  } else if (classId === 'business') {
    const briefcase = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.26, 0.34), makeMat(0x4a311e));
    briefcase.position.set(0.05, -0.58, 0.04);
    rightArm.add(briefcase);
  } else if (classId === 'agriculture') {
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.035, 1.12, 7),
      makeMat(0x9a6230, { roughness: 0.72 })
    );
    shaft.rotation.x = Math.PI / 2 - 0.3;
    shaft.position.set(0.02, -0.45, 0.42);
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.045, 0.16),
      makeMat(0xc8d2dc, { metalness: 0.75, roughness: 0.3 })
    );
    blade.position.set(0.02, -0.32, 0.94);
    blade.rotation.x = 0.55;
    rightArm.add(shaft, blade);
  } else if (classId === 'health') {
    const kit = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.28), makeMat(0xf5f5f5));
    kit.position.set(0.05, -0.56, 0.04);
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.1), makeMat(0xd93644));
    cross.position.set(0.05, -0.56, 0.04);
    rightArm.add(kit, cross);
  }
}

/**
 * OSRS / Run-Escape-inspired stylized Maltese MCAST student with crisp 8-sided tapered torso,
 * waist belt, shoulder straps, sculpted head/accessories, MCAST backpack, and held class weapon.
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
  const beltMat = makeMat(0x231b15, { roughness: 0.7 });
  const shoeMat = makeMat(0x242932, { roughness: 0.7 });
  const soleMat = makeMat(0xf4f6f8, { roughness: 0.6 });
  const hairMat = makeMat(classId === 'art' ? 0x3b2434 : 0x241c18, { roughness: 0.75 });
  const packMat = makeMat(0x1f2b38, { roughness: 0.72 });

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.64, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const aimIndicator = new THREE.Group();
  const aimRing = new THREE.Mesh(
    new THREE.RingGeometry(0.68, 0.76, 24),
    new THREE.MeshBasicMaterial({ color: cfg.accentColor, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
  );
  aimRing.rotation.x = -Math.PI / 2;
  aimRing.position.y = 0.03;
  const aimArrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.36, 8),
    new THREE.MeshBasicMaterial({ color: cfg.accentColor, transparent: true, opacity: 0.9 })
  );
  aimArrow.rotation.x = Math.PI / 2;
  aimArrow.position.set(0, 0.05, 0.9);
  aimIndicator.add(aimRing, aimArrow);
  root.add(aimIndicator);

  // Legs (tapered OSRS-style low-poly cylinders + cuffed boots)
  const makeLeg = (x: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.68, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.095, 0.54, 7), jeansMat);
    thigh.position.y = -0.27;
    thigh.castShadow = true;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.13, 0.3), shoeMat);
    boot.position.set(0, -0.57, 0.04);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.045, 0.31), soleMat);
    sole.position.set(0, -0.64, 0.04);
    leg.add(thigh, boot, sole);
    return leg;
  };
  const leftLeg = makeLeg(-0.16);
  const rightLeg = makeLeg(0.16);
  bodyGroup.add(leftLeg, rightLeg);

  // Tapered chest + waist belt + collar + MCAST lanyard
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.66, 8), shirtMat);
  torso.scale.set(1.05, 1, 0.72);
  torso.position.y = 1.02;
  torso.castShadow = true;
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.09, 8), beltMat);
  belt.scale.set(1.06, 1, 0.75);
  belt.position.y = 0.72;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.1, 8), accentMat);
  collar.scale.set(1.04, 1, 0.78);
  collar.position.y = 1.34;
  const lanyard = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.32, 0.03), accentMat);
  lanyard.position.set(0.08, 1.13, 0.19);
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.03), makeMat(0xffffff));
  badge.position.set(0.08, 0.94, 0.21);
  bodyGroup.add(torso, belt, collar, lanyard, badge);

  // Backpack + shoulder straps
  const pack = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.52, 8), packMat);
  pack.scale.set(1.1, 1, 0.58);
  pack.position.set(0, 1.04, -0.27);
  pack.castShadow = true;
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.1), accentMat);
  pocket.position.set(0, 0.9, -0.39);
  const kinnie = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 8), makeMat(0xe87b24));
  kinnie.position.set(0.24, 0.96, -0.27);
  bodyGroup.add(pack, pocket, kinnie);

  // Faceted OSRS-style sculpted Head + Hair + Course Headgear
  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.255, 1), skinMat);
  head.position.y = 1.59;
  head.castShadow = true;
  const eyeMat = makeMat(0x1a1a1a);
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.04), eyeMat);
  eyeL.position.set(-0.09, 1.6, 0.22);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.04), eyeMat);
  eyeR.position.set(0.09, 1.6, 0.22);
  const hairCap = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.27, 0.18, 8), hairMat);
  hairCap.position.set(0, 1.76, -0.02);
  bodyGroup.add(head, eyeL, eyeR, hairCap);

  if (classId === 'ict') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.035, 6, 12, Math.PI), accentMat);
    band.position.set(0, 1.62, 0);
    const cupL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 8), accentMat);
    cupL.rotation.z = Math.PI / 2;
    cupL.position.set(-0.27, 1.58, 0);
    const cupR = cupL.clone();
    cupR.position.x = 0.27;
    bodyGroup.add(band, cupL, cupR);
  } else if (classId === 'art') {
    const beret = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.09, 8), accentMat);
    beret.position.set(0.05, 1.86, -0.02);
    beret.rotation.z = -0.16;
    bodyGroup.add(beret);
  } else if (classId === 'sports') {
    const headband = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.075, 8), accentMat);
    headband.position.set(0, 1.69, 0);
    bodyGroup.add(headband);
  } else if (classId === 'science') {
    const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.14), accentMat);
    goggles.position.set(0, 1.66, 0.22);
    bodyGroup.add(goggles);
  } else if (classId === 'maritime') {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.14, 8), makeMat(0xffffff));
    cap.position.set(0, 1.86, 0);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.035, 8, 1, false, -0.9, 1.8), makeMat(0x162436));
    brim.position.set(0, 1.79, 0.14);
    bodyGroup.add(cap, brim);
  } else if (classId === 'agriculture') {
    const strawMat = makeMat(0xe5c375, { roughness: 0.85 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.045, 10), strawMat);
    brim.position.set(0, 1.82, 0);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.16, 10), strawMat);
    crown.position.set(0, 1.91, 0);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.275, 0.05, 10), makeMat(0x5a7d32));
    band.position.set(0, 1.86, 0);
    bodyGroup.add(brim, crown, band);
  } else if (classId === 'health') {
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.04), makeMat(0xffffff));
    crossH.position.set(-0.1, 1.06, 0.22);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.04), makeMat(0xffffff));
    crossV.position.set(-0.1, 1.06, 0.22);
    bodyGroup.add(crossH, crossV);
  }

  // Tapered Arms + Class Weapon Prop
  const makeArm = (x: number): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(x, 1.26, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.44, 7), shirtMat);
    sleeve.position.y = -0.22;
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08, 0), skinMat);
    hand.position.y = -0.47;
    arm.add(sleeve, hand);
    return arm;
  };
  const leftArm = makeArm(-0.37);
  const rightArm = makeArm(0.37);
  attachClassWeaponProp(rightArm, classId);
  bodyGroup.add(leftArm, rightArm);

  // Skateboard mesh attached at feet (hidden unless riding Skateboard buff)
  const skateboardGroup = new THREE.Group();
  skateboardGroup.visible = false;
  const deckMat = makeMat(0xe64833, { emissive: 0x5c140c, roughness: 0.4 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.06, 1.08), deckMat);
  deck.position.y = 0.14;
  deck.castShadow = true;
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.98), makeMat(0x161a20, { roughness: 0.9 }));
  grip.position.y = 0.18;
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.2), deckMat);
  nose.position.set(0, 0.18, 0.58);
  nose.rotation.x = -0.32;
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.2), deckMat);
  tail.position.set(0, 0.18, -0.58);
  tail.rotation.x = 0.32;
  const axleGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.36, 6);
  axleGeo.rotateZ(Math.PI / 2);
  const axleMat = makeMat(0xc8d2de, { metalness: 0.75 });
  const wheelMat = makeMat(0x57d4ff, { emissive: 0x10556e, roughness: 0.28 });
  const wheelGeo = new THREE.CylinderGeometry(0.078, 0.078, 0.055, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  const skateboardWheels: THREE.Object3D[] = [];
  for (const wz of [-0.34, 0.34]) {
    const axle = new THREE.Mesh(axleGeo, axleMat);
    axle.position.set(0, 0.08, wz);
    skateboardGroup.add(axle);
    for (const wx of [-0.18, 0.18]) {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.position.set(wx, 0.08, wz);
      skateboardGroup.add(wheel);
      skateboardWheels.push(wheel);
    }
  }
  skateboardGroup.add(deck, grip, nose, tail);
  root.add(skateboardGroup);

  // Lit Cigarette prop near mouth (hidden unless Smoking buff active)
  const cigaretteGroup = new THREE.Group();
  cigaretteGroup.position.set(0.075, 1.48, 0.27);
  cigaretteGroup.rotation.set(0.18, 0.18, 0);
  cigaretteGroup.visible = false;
  const cigPaper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.022, 0.22, 7),
    makeMat(0xf7f7f5, { roughness: 0.55 })
  );
  cigPaper.rotation.x = Math.PI / 2;
  cigPaper.position.z = 0.11;
  const cigFilter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.075, 7),
    makeMat(0xd99b43, { roughness: 0.68 })
  );
  cigFilter.rotation.x = Math.PI / 2;
  cigFilter.position.z = 0.02;
  const cigEmber = new THREE.Mesh(
    new THREE.SphereGeometry(0.032, 7, 7),
    new THREE.MeshBasicMaterial({ color: 0xff5a1f })
  );
  cigEmber.position.z = 0.225;
  cigaretteGroup.add(cigPaper, cigFilter, cigEmber);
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

/**
 * OSRS / Run-Escape-inspired Maltese beggars & bosses in classic run-down Maltese attire:
 * belted patched waistcoats, ragged coat hems, berritta caps, xall shawls, bastun canes,
 * lit cigarette on Toni tas-Sigaretti, stink aura on Il-Minten, and twin €2 tins.
 */
export function createBeggarMesh(type: BeggarType): CharacterVisualHandle {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const isBoss = type.startsWith('boss_');
  const scale =
    type === 'boss_terminus' || type === 'boss_uom_driver'
      ? 1.85
      : type === 'boss_two_euro' || type === 'boss_kiosk' || type === 'boss_serkin'
        ? 1.72
        : type === 'boss_smoker' || type === 'boss_triton' || type === 'boss_mosta_dean'
          ? 1.64
          : type === 'boss_stinky'
            ? 1.58
            : type === 'blocker'
              ? 1.24
              : type === 'swarmer'
                ? 0.86
                : 1.0;

  bodyGroup.scale.setScalar(scale);

  const skinMat = makeMat(type === 'nanna' ? 0xd9b091 : type === 'bus_driver' || type === 'boss_uom_driver' ? 0x9c6b49 : 0xcfa07a, { roughness: 0.72 });
  const shirtHex =
    type === 'hustler'
      ? '#d8cfb8'
      : type === 'nanna'
        ? '#564759'
        : type === 'bus_driver' || type === 'boss_uom_driver'
          ? '#6cb6eb'
          : type === 'art_student' || type === 'boss_mosta_dean'
            ? '#232830'
            : '#c9bfa6';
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
                : type === 'parker' || type === 'boss_serkin'
                  ? '#eef5f7'
                  : type === 'art_student' || type === 'boss_mosta_dean'
                    ? '#ff70a6'
                    : '#7d6c4d';
  const vestBaseHex =
    type === 'parker' || type === 'boss_serkin'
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

  const vestTex = getWornFabricTexture(vestBaseHex, patchHex);
  const vestMat = makeMat(0xffffff, { map: vestTex, roughness: 0.88 });
  const shirtMat = makeMat(new THREE.Color(shirtHex).getHex(), { roughness: 0.84 });
  const pantsMat = makeMat(type === 'nanna' ? 0x38323e : 0x3b3832, { roughness: 0.86 });
  const capMat = makeMat(
    type === 'boss_terminus' || type === 'bus_driver' || type === 'boss_uom_driver'
      ? 0x163859
      : type === 'art_student' || type === 'boss_mosta_dean'
        ? 0x7b2d8a
        : type === 'parker' || type === 'boss_serkin'
          ? 0x2a2f36
          : 0x3a3228,
    { roughness: 0.82 }
  );
  const tinMat = makeMat(0xb8bec2, { roughness: 0.4, metalness: 0.6 });

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.6 * scale, 20),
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
      new THREE.RingGeometry(1.12, 1.4, 24),
      new THREE.MeshBasicMaterial({ color: ringColor, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    root.add(ring);
    bossRing = ring;
  }

  const makeLeg = (x: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.64, 0);
    const trouser = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.09, 0.5, 7), pantsMat);
    trouser.position.y = -0.25;
    trouser.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.27), makeMat(0x2a241e));
    shoe.position.set(0, -0.54, 0.04);
    leg.add(trouser, shoe);
    return leg;
  };
  const leftLeg = makeLeg(-0.15);
  const rightLeg = makeLeg(0.15);
  bodyGroup.add(leftLeg, rightLeg);

  const torsoRadius = type === 'blocker' || isBoss ? 0.34 : 0.28;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(torsoRadius, torsoRadius * 0.82, 0.64, 8), shirtMat);
  torso.scale.set(1.06, 1, 0.74);
  torso.position.y = 0.98;
  torso.castShadow = true;
  const vest = new THREE.Mesh(new THREE.CylinderGeometry(torsoRadius * 1.05, torsoRadius * 0.9, 0.52, 8), vestMat);
  vest.scale.set(1.06, 1, 0.78);
  vest.position.y = 0.98;
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(torsoRadius * 0.92, torsoRadius * 0.92, 0.08, 8), makeMat(0x2b2017));
  belt.scale.set(1.06, 1, 0.8);
  belt.position.y = 0.72;
  bodyGroup.add(torso, vest, belt);

  if (type === 'blocker') {
    const strapMat = makeMat(0x8a3a2b);
    for (const sx of [-0.16, 0.16]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.54, 0.44), strapMat);
      strap.position.set(sx, 1.0, 0);
      bodyGroup.add(strap);
    }
  }

  if (type === 'nanna') {
    const shawl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.28, 8), makeMat(0x2c2530));
    shawl.scale.set(1.1, 1, 0.8);
    shawl.position.y = 1.2;
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 0.46, 8), makeMat(0x473a4c));
    skirt.position.y = 0.64;
    bodyGroup.add(shawl, skirt);
  }

  if (isBoss) {
    const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.44, 0.45, 8), vestMat);
    coat.scale.set(1.08, 1, 0.78);
    coat.position.y = 0.65;
    bodyGroup.add(coat);
  }

  // Faceted Head + Scruffy Beard/Brows + Maltese Berritta
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.5, 0.05);
  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.235, 1), skinMat);
  head.castShadow = true;
  const eyeMat = makeMat(0x1f1a17);
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.04), eyeMat);
  eyeL.position.set(-0.085, 0.03, 0.2);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.04), eyeMat);
  eyeR.position.set(0.085, 0.03, 0.2);
  headGroup.add(head, eyeL, eyeR);

  if (type !== 'nanna') {
    const beard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.1), makeMat(0x5a4f44));
    beard.position.set(0, -0.13, 0.16);
    headGroup.add(beard);
  }

  if (type === 'nanna') {
    const scarf = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.22, 8), makeMat(0x2a232e));
    scarf.position.set(0, 0.14, -0.02);
    headGroup.add(scarf);
  } else if (type === 'art_student' || type === 'boss_mosta_dean') {
    const beret = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.24, 0.1, 12), capMat);
    beret.rotation.z = 0.22;
    beret.position.set(0.03, 0.21, 0);
    headGroup.add(beret);
  } else if (type === 'boss_terminus' || type === 'boss_two_euro' || type === 'bus_driver' || type === 'boss_uom_driver') {
    const capCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.23, 0.18, 8), capMat);
    capCrown.position.y = 0.22;
    const capBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 8, 1, false, -0.9, 1.8), makeMat(0x16191e));
    capBrim.position.set(0, 0.12, 0.14);
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), makeMat(type === 'bus_driver' || type === 'boss_uom_driver' ? 0x52c43e : 0xf4c842));
    crest.position.set(0, 0.22, 0.24);
    headGroup.add(capCrown, capBrim, crest);
  } else {
    const capGroup = new THREE.Group();
    capGroup.rotation.z = type === 'hustler' ? -0.14 : 0.11;
    if (type === 'hustler') capGroup.rotation.y = Math.PI * 0.85;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.12, 8), capMat);
    crown.scale.set(1.05, 1, 1.15);
    crown.position.set(0, 0.2, 0.02);
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.035, 8, 1, false, -0.9, 1.8), capMat);
    visor.position.set(0, 0.14, 0.15);
    capGroup.add(crown, visor);
    headGroup.add(capGroup);
  }

  if (type === 'boss_smoker') {
    const cig = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 6), makeMat(0xf5f5f5));
    cig.rotation.x = Math.PI / 2;
    cig.rotation.z = -0.2;
    cig.position.set(0.06, -0.07, 0.28);
    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff5511 }));
    ember.position.set(0.08, -0.07, 0.4);
    headGroup.add(cig, ember);
  }
  bodyGroup.add(headGroup);

  const leftArm = new THREE.Group();
  leftArm.position.set(-torsoRadius * 1.15, 1.2, 0);
  const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.44, 7), shirtMat);
  lSleeve.position.y = -0.2;
  const lHand = new THREE.Mesh(new THREE.DodecahedronGeometry(0.075, 0), skinMat);
  lHand.position.y = -0.45;
  leftArm.add(lSleeve, lHand);
  if (type === 'nanna') {
    const bag = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.26, 7), makeMat(0x7d6546));
    bag.position.set(-0.04, -0.62, 0.04);
    leftArm.add(bag);
  } else if (type === 'boss_two_euro') {
    const cupL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.28, 8), makeMat(0xd9a838, { metalness: 0.65 }));
    cupL.position.set(0, -0.52, 0.06);
    leftArm.add(cupL);
  }
  bodyGroup.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(torsoRadius * 1.15, 1.2, 0.05);
  rightArm.rotation.x = -0.95;
  const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.44, 7), shirtMat);
  rSleeve.position.y = -0.2;
  const rHand = new THREE.Mesh(new THREE.DodecahedronGeometry(0.075, 0), skinMat);
  rHand.position.y = -0.45;
  rightArm.add(rSleeve, rHand);

  if (type === 'blocker') {
    const caneMat = makeMat(0x523118);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.035, 0.94, 7), caneMat);
    shaft.position.set(0, -0.68, 0.08);
    const crook = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.032, 6, 8, Math.PI), caneMat);
    crook.position.set(0, -0.22, 0.14);
    crook.rotation.y = Math.PI / 2;
    rightArm.add(shaft, crook);
  } else if (type === 'hustler') {
    const ticket = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.22), makeMat(0xf5eed6));
    ticket.position.set(0, -0.5, 0.08);
    rightArm.add(ticket);
  } else if (type === 'parker' || type === 'boss_serkin') {
    rightArm.rotation.x = -1.65;
    const baton = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.03, 0.42, 8),
      makeMat(type === 'boss_serkin' ? 0xff4c29 : 0xeff75e)
    );
    baton.position.set(0, -0.58, 0.06);
    rightArm.add(baton);
  } else if (type === 'tea_beggar') {
    const teacup = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.065, 0.16, 10), makeMat(0xf5e9d0));
    teacup.position.set(0, -0.49, 0.07);
    const tea = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.03, 10), makeMat(0x8a4818));
    tea.position.set(0, -0.42, 0.07);
    rightArm.add(teacup, tea);
  } else if (type === 'art_student' || type === 'boss_mosta_dean') {
    const camera = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.14), makeMat(0x1f2329));
    camera.position.set(0, -0.48, 0.08);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.12, 10), makeMat(0x3a4a5e));
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, -0.48, 0.18);
    rightArm.add(camera, lens);
  } else {
    const cupMat = isBoss ? makeMat(0xd9a838, { metalness: 0.6, roughness: 0.35 }) : tinMat;
    const r = isBoss ? 0.13 : 0.085;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.15, r * 0.9, r * 2.2, 8), cupMat);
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

/** Builds a friendly street vendor carrying a tray of sunglasses with a glowing golden beacon ring. */
export function createSunglassesVendorMesh(): THREE.Group {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.name = 'vendorBody';
  root.add(body);

  const skinMat = makeMat(0x4a2c1a, { roughness: 0.72 });
  const shirtMat = makeMat(0x168f7f, { roughness: 0.65 });
  const goldTrimMat = makeMat(0xf5c644, { metalness: 0.45, roughness: 0.32 });
  const pantsMat = makeMat(0x1e2838, { roughness: 0.8 });
  const shoeMat = makeMat(0xf2f4f8, { roughness: 0.6 });
  const frameMat = makeMat(0x12151a, { metalness: 0.5, roughness: 0.25 });

  // Glow beacon ring on ground
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 1.42, 28),
    new THREE.MeshBasicMaterial({ color: 0xffd94a, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  ring.name = 'vendorRing';
  root.add(ring);

  // Legs + white sneakers
  for (const sx of [-0.15, 0.15]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.24), pantsMat);
    leg.position.set(sx, 0.4, 0);
    leg.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.34), shoeMat);
    shoe.position.set(sx, 0.065, 0.04);
    body.add(leg, shoe);
  }

  // Torso (bright patterned turquoise summer polo with gold collar stripe)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.78, 0.34), shirtMat);
  torso.position.y = 1.12;
  torso.castShadow = true;
  const sash = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.09, 0.36), goldTrimMat);
  sash.position.y = 1.38;
  body.add(torso, sash);

  // Head + stylish shades + straw sunhat
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), skinMat);
  head.position.y = 1.78;
  head.castShadow = true;
  const brim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.38, 0.04, 14),
    makeMat(0xe5c485, { roughness: 0.85 })
  );
  brim.position.y = 1.98;
  const crown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.25, 0.16, 12),
    makeMat(0xd4ad6a, { roughness: 0.82 })
  );
  crown.position.y = 2.06;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.045, 12), goldTrimMat);
  band.position.y = 2.01;
  body.add(head, brim, crown, band);

  for (const lx of [-0.095, 0.095]) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.04), frameMat);
    lens.position.set(lx, 1.81, 0.22);
    body.add(lens);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 0.04), goldTrimMat);
  bridge.position.set(0, 1.82, 0.22);
  body.add(bridge);

  // Arms holding forward tray of colourful sunglasses
  for (const sx of [-0.4, 0.4]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.52, 0.18), skinMat);
    arm.position.set(sx, 1.15, 0.18);
    arm.rotation.x = -0.85;
    body.add(arm);
  }

  const tray = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.05, 0.44),
    makeMat(0x6b4122, { roughness: 0.7 })
  );
  tray.position.set(0, 1.06, 0.44);
  tray.rotation.x = 0.25;
  const cloth = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.02, 0.38),
    makeMat(0x1f3652, { roughness: 0.85 })
  );
  cloth.position.set(0, 1.09, 0.44);
  cloth.rotation.x = 0.25;
  body.add(tray, cloth);

  const shadeColors = [0xffd94a, 0x34d6c4, 0xff5e57, 0x11151c, 0xc97cff, 0x57b8ff];
  for (let i = 0; i < 6; i++) {
    const col = Math.floor(i % 3) - 1;
    const row = Math.floor(i / 3) - 0.5;
    const pair = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.035, 0.09),
      makeMat(shadeColors[i], { metalness: 0.35, roughness: 0.22 })
    );
    pair.position.set(col * 0.21, 1.12 - row * 0.035, 0.44 + row * 0.14);
    pair.rotation.x = 0.25;
    body.add(pair);
  }

  return root;
}
