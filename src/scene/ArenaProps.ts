import { kioskDetails } from './KioskDetails';
import * as THREE from 'three';
import { AssetRegistry, TREE_ASSET_KEYS } from '../assets/AssetRegistry';
import { PALETTE, createStylizedMaterial } from '../data/artDirection';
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

export interface ParkedCarOptions {
  nightMode?: boolean;
  hasHeadlights?: boolean;
  hasHazards?: boolean;
  variant?: 'car_sedan' | 'car_hatchback' | 'car_taxi' | 'car_van' | 'car_suv' | 'car_truck';
}

export interface MalteseBuildingOptions {
  width?: number;
  height?: number;
  depth?: number;
  balconyColor?: number;
  facadeColor?: number;
  floors?: number;
  hasSign?: boolean;
  signTitle?: string;
  signColor?: string;
  hasGallarija?: boolean;
  nightMode?: boolean;
}

export interface MalteseBuildingHandle {
  group: THREE.Group;
  windowMats: THREE.MeshStandardMaterial[];
  setNightMode: (enabled: boolean) => void;
}

export interface StreetLampHandle {
  group: THREE.Group;
  bulbMat: THREE.MeshStandardMaterial;
  lightPool: THREE.Mesh;
  setNightMode: (enabled: boolean) => void;
}

export interface FoodTruckHandle {
  group: THREE.Group;
  awningLights: THREE.Mesh[];
  hazardMeshes: THREE.Mesh[];
}

function markShared<T extends THREE.BufferGeometry>(geo: T): T {
  geo.userData.shared = true;
  return geo;
}

// ---------------------------------------------------------------------------
// Cached procedural CanvasTextures (light pool glow, signs, Il-Maħmuġa truck)
// ---------------------------------------------------------------------------
const propTextureCache = new Map<string, THREE.CanvasTexture>();

function getCachedCanvasTexture(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture {
  const existing = propTextureCache.get(key);
  if (existing) return existing;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  propTextureCache.set(key, tex);
  return tex;
}

function getLampPoolTexture(): THREE.CanvasTexture {
  return getCachedCanvasTexture('lamp_pool_radial_v1', 128, 128, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, cx);
    g.addColorStop(0.0, 'rgba(255, 224, 140, 0.52)');
    g.addColorStop(0.45, 'rgba(255, 200, 100, 0.22)');
    g.addColorStop(1.0, 'rgba(255, 200, 100, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

function getHeadlightBeamTexture(): THREE.CanvasTexture {
  return getCachedCanvasTexture('car_headlight_beam_v1', 128, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, h, 0, 0);
    g.addColorStop(0.0, 'rgba(255, 246, 212, 0.45)');
    g.addColorStop(0.55, 'rgba(255, 238, 185, 0.16)');
    g.addColorStop(1.0, 'rgba(255, 238, 185, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(w * 0.36, h);
    ctx.lineTo(w * 0.64, h);
    ctx.lineTo(w * 0.96, 0);
    ctx.lineTo(w * 0.04, 0);
    ctx.closePath();
    ctx.fill();
  });
}

function getRoadSignTexture(label: string, accentHex: string): THREE.CanvasTexture {
  return getCachedCanvasTexture(`road_sign_${label}_${accentHex}`, 512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f4e9d4';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#262b35';
    ctx.lineWidth = 12;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    ctx.fillStyle = accentHex;
    ctx.fillRect(14, 14, w - 28, 42);

    const lines = label.split('\n').slice(0, 3);
    ctx.fillStyle = '#262b35';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (lines.length === 1) {
      ctx.font = '900 42px Outfit, Segoe UI, sans-serif';
      ctx.fillText(lines[0], w / 2, h * 0.58, w - 56);
    } else if (lines.length === 2) {
      ctx.font = '900 38px Outfit, Segoe UI, sans-serif';
      ctx.fillText(lines[0], w / 2, h * 0.48, w - 56);
      ctx.font = '700 28px Outfit, Segoe UI, sans-serif';
      ctx.fillStyle = '#a44735';
      ctx.fillText(lines[1], w / 2, h * 0.74, w - 56);
    } else {
      ctx.font = '900 32px Outfit, Segoe UI, sans-serif';
      ctx.fillText(lines[0], w / 2, h * 0.42, w - 56);
      ctx.font = '700 24px Outfit, Segoe UI, sans-serif';
      ctx.fillText(lines[1], w / 2, h * 0.64, w - 56);
      ctx.fillStyle = '#a44735';
      ctx.fillText(lines[2], w / 2, h * 0.82, w - 56);
    }
  });
}

function getMahmugaBannerTexture(): THREE.CanvasTexture {
  return getCachedCanvasTexture('il_mahmuga_banner_v1', 512, 160, (ctx, w, h) => {
    ctx.fillStyle = '#a44735';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#dfaf39';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);

    ctx.fillStyle = '#fff5df';
    ctx.font = '900 48px Outfit, Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('IL-MAĦMUĠA', w / 2, 54);

    ctx.fillStyle = '#ffdf73';
    ctx.font = 'bold 22px Outfit, Segoe UI, sans-serif';
    ctx.fillText('Burgers €2 • Fries €1.50 • Sigaretti 30c', w / 2, 114);
  });
}

function getMahmugaMenuBoardTexture(): THREE.CanvasTexture {
  return getCachedCanvasTexture('il_mahmuga_menu_v1', 384, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1e252e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#dfaf39';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, w - 12, h - 12);

    ctx.fillStyle = '#ffc864';
    ctx.font = '900 28px Outfit, Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MENU TAL-MAĦMUĠA', w / 2, 42);

    ctx.textAlign = 'left';
    ctx.font = 'bold 22px Outfit, Segoe UI, sans-serif';
    ctx.fillStyle = '#f4e9d4';
    ctx.fillText('🍔 Double Burger ...... €2.00', 26, 94);
    ctx.fillText('🍟 Greasy Fries ....... €1.50', 26, 134);
    ctx.fillText('🚬 Single Sigarett .... €0.30', 26, 174);
    ctx.fillStyle = '#8ef0b8';
    ctx.fillText('🥤 Kinnie Cold ........ €1.20', 26, 214);
  });
}

// ---------------------------------------------------------------------------
// Shared Materials & Geometries (userData.shared = true)
// ---------------------------------------------------------------------------
const SHARED_MATS = {
  steel: createStylizedMaterial({ color: 0xb7c2cc, metalness: 0.65, roughness: 0.34, shared: true }),
  darkInk: createStylizedMaterial({ color: PALETTE.DARK_INK, roughness: 0.55, metalness: 0.3, shared: true }),
  barrierStripe: createStylizedMaterial({ color: PALETTE.HARBOUR_BLUE, roughness: 0.5, shared: true }),
  wheel: createStylizedMaterial({ color: 0x1a1d21, roughness: 0.86, shared: true }),
  plate: createStylizedMaterial({ color: PALETTE.WARM_CREAM, roughness: 0.5, shared: true }),
  carGlass: createStylizedMaterial({ color: 0x202b36, roughness: 0.2, metalness: 0.18, shared: true }),
  stonePlanter: createStylizedMaterial({ color: PALETTE.LIMESTONE_WARM, roughness: 0.84, shared: true }),
  trunk: createStylizedMaterial({ color: 0x6e5136, roughness: 0.9, shared: true }),
  oliveLeafA: createStylizedMaterial({ color: PALETTE.OLIVE_LEAF, roughness: 0.84, shared: true }),
  oliveLeafB: createStylizedMaterial({ color: 0x6b9149, roughness: 0.84, shared: true }),
  lampPole: createStylizedMaterial({ color: PALETTE.DARK_INK, roughness: 0.45, metalness: 0.58, shared: true }),
  limestoneFacade: createStylizedMaterial({ color: PALETTE.LIMESTONE, roughness: 0.82, shared: true }),
  limestoneTrim: createStylizedMaterial({ color: PALETTE.LIMESTONE_SHADOW, roughness: 0.84, shared: true }),
  warmCream: createStylizedMaterial({ color: PALETTE.WARM_CREAM, roughness: 0.78, shared: true }),
  skin: createStylizedMaterial({ color: 0xdba982, roughness: 0.7, shared: true }),
  cupYellow: createStylizedMaterial({ color: PALETTE.EURO_GOLD, roughness: 0.45, shared: true }),
  busRoof: createStylizedMaterial({ color: 0xf4f6f5, roughness: 0.5, shared: true }),
  busGreen: createStylizedMaterial({ color: 0x52c43e, roughness: 0.45, shared: true }),
  headlightOff: createStylizedMaterial({ color: 0xf4efe0, roughness: 0.3, shared: true }),
  headlightOn: createStylizedMaterial({
    color: 0xfff8dc,
    emissive: 0xffeba8,
    emissiveIntensity: 2.2,
    roughness: 0.2,
    shared: true,
  }),
  hazardOff: createStylizedMaterial({ color: 0xb86d1c, roughness: 0.45, shared: true }),
  hazardOn: createStylizedMaterial({
    color: 0xffaa2b,
    emissive: 0xff8c1a,
    emissiveIntensity: 2.6,
    roughness: 0.25,
    shared: true,
  }),
  headlightBeam: new THREE.MeshBasicMaterial({
    map: getHeadlightBeamTexture(),
    color: 0xfff2c2,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  }),
  lampPool: new THREE.MeshBasicMaterial({
    map: getLampPoolTexture(),
    color: PALETTE.NIGHT_LAMP,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }),
};
SHARED_MATS.headlightBeam.userData.shared = true;
SHARED_MATS.lampPool.userData.shared = true;

const SHARED_GEOS = {
  carWheel: (() => {
    const g = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
    g.rotateZ(Math.PI / 2);
    return markShared(g);
  })(),
  busWheel: (() => {
    const g = new THREE.CylinderGeometry(0.48, 0.48, 0.34, 14);
    g.rotateZ(Math.PI / 2);
    return markShared(g);
  })(),
  carHeadlightLens: markShared(new THREE.BoxGeometry(0.28, 0.14, 0.06)),
  carHazardBulb: markShared(new THREE.SphereGeometry(0.11, 8, 6)),
  carHeadlightBeam: (() => {
    const g = new THREE.PlaneGeometry(2.1, 4.6);
    g.rotateX(Math.PI / 2);
    return markShared(g);
  })(),
  lampPoolDisc: (() => {
    const g = new THREE.CircleGeometry(4.4, 20);
    g.rotateX(-Math.PI / 2);
    return markShared(g);
  })(),
  lampBase: markShared(new THREE.CylinderGeometry(0.16, 0.24, 0.72, 8)),
  lampPole: markShared(new THREE.CylinderGeometry(0.065, 0.095, 4.3, 8)),
  lampCrown: markShared(new THREE.CylinderGeometry(0.34, 0.16, 0.36, 8)),
  lampBulb: markShared(new THREE.SphereGeometry(0.22, 10, 8)),
  treePlanter: markShared(new THREE.CylinderGeometry(1.3, 1.4, 0.72, 16)),
  treeTrunk: markShared(new THREE.CylinderGeometry(0.22, 0.32, 2.2, 10)),
  npcHead: markShared(new THREE.DodecahedronGeometry(0.19, 1)),
  npcTorso: markShared(new THREE.CylinderGeometry(0.22, 0.2, 0.56, 8)),
  npcLegs: markShared(new THREE.BoxGeometry(0.38, 0.65, 0.24)),
  npcArm: markShared(new THREE.CylinderGeometry(0.065, 0.055, 0.42, 6)),
  npcCup: markShared(new THREE.CylinderGeometry(0.06, 0.05, 0.13, 8)),
};

// ---------------------------------------------------------------------------
// Public Prop Builders
// ---------------------------------------------------------------------------

export function createPoliceBarrier(length = 3.2): THREE.Group {
  const g = new THREE.Group();

  const frameTop = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, length, 8), SHARED_MATS.steel);
  frameTop.rotation.z = Math.PI / 2;
  frameTop.position.y = 1.05;
  const frameBot = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, length, 8), SHARED_MATS.steel);
  frameBot.rotation.z = Math.PI / 2;
  frameBot.position.y = 0.25;
  g.add(frameTop, frameBot);

  const bars = Math.max(4, Math.floor(length / 0.36));
  for (let i = 0; i < bars; i++) {
    const bx = -length * 0.45 + (i / (bars - 1)) * (length * 0.9);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.82, 6), SHARED_MATS.steel);
    bar.position.set(bx, 0.65, 0);
    g.add(bar);
  }

  for (const sx of [-length * 0.48, length * 0.48]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.06, 8), SHARED_MATS.steel);
    leg.position.set(sx, 0.53, 0);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.55), SHARED_MATS.steel);
    foot.position.set(sx, 0.025, 0);
    g.add(leg, foot);
  }

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.22, 0.06), SHARED_MATS.barrierStripe);
  plate.position.set(0, 0.86, 0);
  g.add(plate);
  return g;
}

export function createTallinjaBusMesh(isHero = false, routeText?: string): THREE.Group {
  const bus = new THREE.Group();
  const sideMat = createStylizedMaterial({ color: 0xffffff, map: getTallinjaSideTexture(), roughness: 0.45 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.65, 9.2), sideMat);
  body.position.y = 1.82;
  body.castShadow = true;
  body.receiveShadow = true;
  bus.add(body);

  const acPod = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.34, 4.6), SHARED_MATS.busRoof);
  acPod.position.set(0, 3.28, -0.4);
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 1.1), SHARED_MATS.carGlass);
  hatch.position.set(0, 3.2, 2.9);
  bus.add(acPod, hatch);

  const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(2.82, 0.72, 0.32), SHARED_MATS.busGreen);
  frontTrim.position.set(0, 0.88, -4.52);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.35, 0.14), SHARED_MATS.carGlass);
  windshield.position.set(0, 2.05, -4.56);
  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.05, 0.14), SHARED_MATS.carGlass);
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
    const wheel = new THREE.Mesh(SHARED_GEOS.busWheel, SHARED_MATS.wheel);
    wheel.position.set(wx, 0.48, wz);
    bus.add(wheel);
  }

  return bus;
}

/**
 * Maltese traditional limestone townhouse / apartment block with recessed framed windows
 * (warm glowing in night mode), wooden gallariji enclosed balconies in Balcony Green,
 * Terracotta, or Harbour Blue, roof cornice, and optional stylized ground-floor signage.
 */
export function createMalteseBuilding(options: MalteseBuildingOptions = {}): MalteseBuildingHandle {
  const width = options.width ?? 10;
  const height = options.height ?? 9.5;
  const depth = options.depth ?? 8;
  const floors = options.floors ?? Math.max(2, Math.round(height / 3.4));
  const balconyColors = [PALETTE.BALCONY_GREEN, PALETTE.TERRACOTTA, PALETTE.HARBOUR_BLUE];
  const balconyColor = options.balconyColor ?? balconyColors[Math.floor((width + height) % balconyColors.length)];

  const g = new THREE.Group();
  const windowMats: THREE.MeshStandardMaterial[] = [];

  const facadeMat =
    options.facadeColor !== undefined
      ? createStylizedMaterial({ color: options.facadeColor, roughness: 0.82 })
      : SHARED_MATS.limestoneFacade;
  const balconyMat = createStylizedMaterial({ color: balconyColor, roughness: 0.62 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), facadeMat);
  body.position.y = height * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Roof cornice & parapet wall
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(width + 0.48, 0.38, depth + 0.48), SHARED_MATS.limestoneTrim);
  cornice.position.y = height + 0.14;
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(width + 0.16, 0.48, depth + 0.16), SHARED_MATS.warmCream);
  parapet.position.y = height + 0.48;
  g.add(cornice, parapet);

  const frontZ = depth * 0.5;
  const winCols = Math.max(2, Math.floor(width / 3.2));
  const floorStep = height / floors;

  // Shared window night material per building so night toggle updates cleanly
  const glassMat = createStylizedMaterial({
    color: 0x2a3b48,
    emissive: options.nightMode ? PALETTE.NIGHT_LAMP : 0x000000,
    emissiveIntensity: options.nightMode ? 1.15 : 0,
    roughness: 0.25,
    metalness: 0.12,
  });
  windowMats.push(glassMat);

  for (let fl = 0; fl < floors; fl++) {
    const wy = fl * floorStep + floorStep * 0.54;

    // Horizontal stone stringcourse between stories
    if (fl > 0) {
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(width + 0.18, 0.16, depth + 0.18), SHARED_MATS.limestoneTrim);
      ledge.position.y = fl * floorStep;
      g.add(ledge);
    }

    for (let c = 0; c < winCols; c++) {
      const wx = -width * 0.34 + (winCols > 1 ? (c / (winCols - 1)) * (width * 0.68) : 0);
      const isCenterUpper = (options.hasGallarija ?? true) && fl >= 1 && c === Math.floor(winCols / 2);

      if (isCenterUpper) {
        // Traditional Maltese enclosed wooden gallarija balcony
        const corbelBase = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.22, 0.95), SHARED_MATS.limestoneTrim);
        corbelBase.position.set(wx, wy - 0.92, frontZ + 0.42);
        const galBox = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.85, 0.85), balconyMat);
        galBox.position.set(wx, wy + 0.08, frontZ + 0.4);
        galBox.castShadow = true;
        const galCap = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.16, 0.98), balconyMat);
        galCap.position.set(wx, wy + 1.06, frontZ + 0.44);

        const galGlass = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.12, 0.08), glassMat);
        galGlass.position.set(wx, wy + 0.16, frontZ + 0.83);
        const mullionL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.18, 0.12), balconyMat);
        mullionL.position.set(wx - 0.35, wy + 0.16, frontZ + 0.83);
        const mullionR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.18, 0.12), balconyMat);
        mullionR.position.set(wx + 0.35, wy + 0.16, frontZ + 0.83);

        g.add(corbelBase, galBox, galCap, galGlass, mullionL, mullionR);
      } else {
        // Recessed framed window with Maltese shutters & lintel
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.72, 0.16), SHARED_MATS.limestoneTrim);
        frame.position.set(wx, wy, frontZ + 0.02);
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.38, 0.1), glassMat);
        pane.position.set(wx, wy, frontZ + 0.07);
        const shutterL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.44, 0.12), balconyMat);
        shutterL.position.set(wx - 0.62, wy, frontZ + 0.08);
        const shutterR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.44, 0.12), balconyMat);
        shutterR.position.set(wx + 0.62, wy, frontZ + 0.08);
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.18, 0.24), SHARED_MATS.limestoneTrim);
        lintel.position.set(wx, wy + 0.94, frontZ + 0.08);

        g.add(frame, pane, shutterL, shutterR, lintel);
      }
    }
  }

  // Stylized ground-floor shop/cafe signage helper
  if (options.hasSign && options.signTitle) {
    const signBg = options.signColor ?? '#32665A';
    const signMat = new THREE.MeshBasicMaterial({
      map: getKioskBannerTexture(options.signTitle, signBg, '#F4E9D4'),
    });
    const signMesh = new THREE.Mesh(new THREE.BoxGeometry(Math.min(width * 0.72, 6.2), 0.92, 0.18), signMat);
    signMesh.position.set(0, Math.min(3.1, floorStep * 0.92), frontZ + 0.14);
    g.add(signMesh);
  }

  const setNightMode = (enabled: boolean) => {
    for (const m of windowMats) {
      m.emissive.setHex(enabled ? PALETTE.NIGHT_LAMP : 0x000000);
      m.emissiveIntensity = enabled ? 1.2 : 0;
    }
  };

  return { group: g, windowMats, setNightMode };
}

const CAR_VARIANTS: readonly ('car_sedan' | 'car_hatchback' | 'car_taxi' | 'car_van' | 'car_suv' | 'car_truck')[] = [
  'car_sedan',
  'car_hatchback',
  'car_suv',
  'car_van',
  'car_taxi',
  'car_truck',
];

function isObjectDisposed(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (cur.userData?.disposed) return true;
    cur = cur.parent;
  }
  return false;
}

function disposeFallbackGroup(group: THREE.Group): void {
  group.userData.disposed = true;
  group.traverse((obj) => {
    obj.userData.disposed = true;
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry && !mesh.geometry.userData.shared) {
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (mat && !mat.userData.shared) {
        mat.dispose();
      }
    }
  });
}

/**
 * Parked Maltese car mesh: tries preloaded CC0 Kenney Car GLB first (and hot-swaps once loaded),
 * falling back cleanly to stylized rounded Mediterranean car geometry. Supports optional night headlights & blinking hazards.
 */
export function createParkedCarMesh(bodyColor: number, options: ParkedCarOptions = {}): THREE.Group {
  const g = new THREE.Group();
  const variant =
    options.variant ?? CAR_VARIANTS[Math.abs(bodyColor) % CAR_VARIANTS.length];

  let halfW = 0.95;
  let frontZ = 2.08;
  let rearZ = -2.08;
  let lightY = 0.56;

  const hazardMeshes: THREE.Mesh[] = [];
  const headlightMeshes: THREE.Mesh[] = [];
  const headlightBeams: THREE.Mesh[] = [];
  const initialNight = Boolean(options.nightMode);

  const repositionLightAttachments = () => {
    const xSigns = [-1, 1];
    for (let i = 0; i < headlightMeshes.length; i++) {
      const sx = xSigns[i % 2] * halfW * 0.72;
      headlightMeshes[i].position.set(sx, lightY, frontZ + 0.03);
      if (headlightBeams[i]) {
        headlightBeams[i].position.set(sx, 0.035, frontZ + 2.3);
      }
    }
    const hzOffsets: [number, number][] = [
      [-halfW * 0.84, frontZ + 0.02],
      [halfW * 0.84, frontZ + 0.02],
      [-halfW * 0.84, rearZ - 0.02],
      [halfW * 0.84, rearZ - 0.02],
    ];
    for (let i = 0; i < hazardMeshes.length && i < hzOffsets.length; i++) {
      hazardMeshes[i].position.set(hzOffsets[i][0], lightY + 0.04, hzOffsets[i][1]);
    }
  };

  let fallbackGroup: THREE.Group | null = null;
  let glbMounted = false;

  const tryMountGlb = (): boolean => {
    if (glbMounted || isObjectDisposed(g)) return false;
    const glbClone = AssetRegistry.getInstance().cloneSync(variant, {
      colorOverride: variant === 'car_taxi' ? undefined : bodyColor,
      castShadow: true,
      receiveShadow: true,
    });
    if (!glbClone) return false;

    glbMounted = true;
    if (fallbackGroup) {
      g.remove(fallbackGroup);
      disposeFallbackGroup(fallbackGroup);
      fallbackGroup = null;
    }

    // Ensure long axis is aligned along Z and scale fits collision footprint (~2.0 x 4.1)
    glbClone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(glbClone);
    const size = new THREE.Vector3();
    box.getSize(size);
    if (size.x > size.z) {
      glbClone.rotation.y = Math.PI / 2;
      glbClone.updateMatrixWorld(true);
      box.setFromObject(glbClone);
      box.getSize(size);
    }
    const targetLen = variant === 'car_van' || variant === 'car_truck' ? 4.25 : 4.05;
    const scaleFix = size.z > 0.05 ? Math.min(1.45, targetLen / size.z) : 1;
    glbClone.scale.multiplyScalar(scaleFix);
    glbClone.updateMatrixWorld(true);

    const finalBox = new THREE.Box3().setFromObject(glbClone);
    const center = new THREE.Vector3();
    finalBox.getCenter(center);
    glbClone.position.x -= center.x;
    glbClone.position.z -= center.z;
    glbClone.position.y -= finalBox.min.y;

    const finalSize = new THREE.Vector3();
    finalBox.getSize(finalSize);
    halfW = Math.max(0.75, finalSize.x * 0.42);
    frontZ = Math.max(1.6, finalSize.z * 0.49);
    rearZ = -frontZ;
    lightY = Math.max(0.45, finalSize.y * 0.34);

    g.add(glbClone);
    repositionLightAttachments();
    return true;
  };

  if (!tryMountGlb()) {
    fallbackGroup = new THREE.Group();
    const bodyMat = createStylizedMaterial({ color: bodyColor, roughness: 0.36, metalness: 0.22 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.66, 4.08), bodyMat);
    chassis.position.y = 0.62;
    chassis.castShadow = true;
    chassis.receiveShadow = true;

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.2, 1.15), bodyMat);
    hood.position.set(0, 0.94, 1.32);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.56, 2.08), SHARED_MATS.carGlass);
    cabin.position.set(0, 1.22, -0.18);
    cabin.castShadow = true;

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.1, 1.88), bodyMat);
    roof.position.set(0, 1.52, -0.18);

    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.22, 0.16), SHARED_MATS.darkInk);
    bumperF.position.set(0, 0.36, 2.06);
    const bumperR = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.22, 0.16), SHARED_MATS.darkInk);
    bumperR.position.set(0, 0.36, -2.06);

    const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.05), SHARED_MATS.plate);
    frontPlate.position.set(0, 0.46, 2.13);

    fallbackGroup.add(chassis, hood, cabin, roof, bumperF, bumperR, frontPlate);

    for (const [wx, wz] of [
      [-0.94, 1.25],
      [0.94, 1.25],
      [-0.94, -1.25],
      [0.94, -1.25],
    ]) {
      const w = new THREE.Mesh(SHARED_GEOS.carWheel, SHARED_MATS.wheel);
      w.position.set(wx, 0.32, wz);
      fallbackGroup.add(w);
    }
    g.add(fallbackGroup);
    AssetRegistry.getInstance().whenLoaded(variant, () => {
      tryMountGlb();
    });
  }

  if (options.hasHeadlights) {
    for (const sx of [-halfW * 0.72, halfW * 0.72]) {
      const lens = new THREE.Mesh(
        SHARED_GEOS.carHeadlightLens,
        initialNight ? SHARED_MATS.headlightOn : SHARED_MATS.headlightOff
      );
      lens.position.set(sx, lightY, frontZ + 0.03);
      g.add(lens);
      headlightMeshes.push(lens);

      const beam = new THREE.Mesh(SHARED_GEOS.carHeadlightBeam, SHARED_MATS.headlightBeam);
      beam.position.set(sx, 0.035, frontZ + 2.3);
      beam.visible = initialNight;
      g.add(beam);
      headlightBeams.push(beam);
    }
  }

  if (options.hasHazards) {
    for (const [hx, hz] of [
      [-halfW * 0.84, frontZ + 0.02],
      [halfW * 0.84, frontZ + 0.02],
      [-halfW * 0.84, rearZ - 0.02],
      [halfW * 0.84, rearZ - 0.02],
    ]) {
      const haz = new THREE.Mesh(SHARED_GEOS.carHazardBulb, SHARED_MATS.hazardOff);
      haz.position.set(hx, lightY + 0.04, hz);
      haz.visible = initialNight;
      g.add(haz);
      hazardMeshes.push(haz);
    }
  }

  const setNightMode = (enabled: boolean) => {
    for (const lens of headlightMeshes) {
      lens.material = enabled ? SHARED_MATS.headlightOn : SHARED_MATS.headlightOff;
    }
    for (const beam of headlightBeams) {
      beam.visible = enabled;
    }
    for (const haz of hazardMeshes) {
      haz.visible = enabled;
      if (!enabled) {
        haz.material = SHARED_MATS.hazardOff;
      }
    }
  };

  g.userData.hazardMeshes = hazardMeshes;
  g.userData.headlightMeshes = headlightMeshes;
  g.userData.headlightBeams = headlightBeams;
  g.userData.setNightMode = setNightMode;
  return g;
}

/** Helper for arena update(dt) loops to blink registered amber car hazard meshes cleanly. */
export function updateHazardBlinkers(hazardMeshes: readonly THREE.Mesh[], elapsed: number, nightMode: boolean): void {
  const on = nightMode && Math.sin(elapsed * 7.2) > 0;
  const mat = on ? SHARED_MATS.hazardOn : SHARED_MATS.hazardOff;
  for (let i = 0; i < hazardMeshes.length; i++) {
    hazardMeshes[i].visible = nightMode;
    hazardMeshes[i].material = mat;
  }
}

let treeVariantCounter = 0;

export function createTreeMesh(
  withPlanter = true,
  scale = 1.0,
  variant?: (typeof TREE_ASSET_KEYS)[number]
): THREE.Group {
  const g = new THREE.Group();
  g.scale.setScalar(scale);

  const idx = treeVariantCounter++;
  const chosenKey = variant ?? TREE_ASSET_KEYS[idx % TREE_ASSET_KEYS.length];
  const yaw = (idx * 1.6180339) % (Math.PI * 2);

  if (withPlanter) {
    const planter = new THREE.Mesh(SHARED_GEOS.treePlanter, SHARED_MATS.stonePlanter);
    planter.position.y = 0.36;
    planter.castShadow = true;
    planter.receiveShadow = true;
    g.add(planter);
  }

  let treeFallback: THREE.Group | null = null;
  let treeMounted = false;
  const tryMountTree = (): boolean => {
    if (treeMounted || isObjectDisposed(g)) return false;
    const glbTree = AssetRegistry.getInstance().cloneSync(chosenKey, {
      castShadow: true,
      receiveShadow: true,
    });
    if (!glbTree) return false;
    treeMounted = true;
    if (treeFallback) {
      g.remove(treeFallback);
      disposeFallbackGroup(treeFallback);
      treeFallback = null;
    }
    glbTree.position.y = withPlanter ? 0.68 : 0;
    glbTree.rotation.y = yaw;
    g.add(glbTree);
    return true;
  };

  if (!tryMountTree()) {
    treeFallback = new THREE.Group();
    const trunk = new THREE.Mesh(SHARED_GEOS.treeTrunk, SHARED_MATS.trunk);
    trunk.position.y = withPlanter ? 1.45 : 1.1;
    trunk.castShadow = true;
    treeFallback.add(trunk);

    const baseY = withPlanter ? 2.8 : 2.5;
    for (const [px, py, pz, r, useA] of [
      [0, baseY, 0, 1.55, true],
      [-0.85, baseY - 0.15, 0.45, 1.05, false],
      [0.85, baseY - 0.1, -0.35, 1.1, false],
      [0.15, baseY + 0.7, 0.2, 1.0, true],
      [0.0, baseY - 0.25, -0.75, 0.95, true],
    ] as [number, number, number, number, boolean][]) {
      const canopy = new THREE.Mesh(
        new THREE.IcosahedronGeometry(r, 1),
        useA ? SHARED_MATS.oliveLeafA : SHARED_MATS.oliveLeafB
      );
      canopy.position.set(px, py, pz);
      canopy.castShadow = true;
      treeFallback.add(canopy);
    }
    g.add(treeFallback);
    AssetRegistry.getInstance().whenLoaded(chosenKey, () => {
      tryMountTree();
    });
  }
  return g;
}

let bushYawCounter = 0;

/** Stylized low-poly Mediterranean shrub using Bush_1.glb with fallback. */
export function createBushMesh(scale = 1.0): THREE.Group {
  const g = new THREE.Group();
  g.scale.setScalar(scale);
  const yaw = ((bushYawCounter++) * 2.13) % (Math.PI * 2);

  let fallback: THREE.Group | null = null;
  let mounted = false;
  const tryMount = (): boolean => {
    if (mounted || isObjectDisposed(g)) return false;
    const glb = AssetRegistry.getInstance().cloneSync('nature_bush_1', {
      castShadow: true,
      receiveShadow: true,
    });
    if (!glb) return false;
    mounted = true;
    if (fallback) {
      g.remove(fallback);
      disposeFallbackGroup(fallback);
      fallback = null;
    }
    glb.rotation.y = yaw;
    g.add(glb);
    return true;
  };

  if (!tryMount()) {
    fallback = new THREE.Group();
    for (const [bx, by, bz, r, alt] of [
      [0, 0.42, 0, 0.52, false],
      [-0.32, 0.3, 0.2, 0.36, true],
      [0.32, 0.32, -0.18, 0.38, false],
    ] as [number, number, number, number, boolean][]) {
      const puff = new THREE.Mesh(
        new THREE.IcosahedronGeometry(r, 1),
        alt ? SHARED_MATS.oliveLeafB : SHARED_MATS.oliveLeafA
      );
      puff.position.set(bx, by, bz);
      puff.castShadow = true;
      fallback.add(puff);
    }
    g.add(fallback);
    AssetRegistry.getInstance().whenLoaded('nature_bush_1', () => {
      tryMount();
    });
  }
  return g;
}

/** Maltese roadside regulatory street sign using Sign_NoParking.glb or Sign_Stop.glb. */
export function createStreetSignProp(kind: 'no_parking' | 'stop', scale = 1.0): THREE.Group {
  const key = kind === 'stop' ? 'sign_stop' : 'sign_no_parking';
  const g = new THREE.Group();
  g.scale.setScalar(scale);

  let fallback: THREE.Group | null = null;
  let mounted = false;
  const tryMount = (): boolean => {
    if (mounted || isObjectDisposed(g)) return false;
    const glb = AssetRegistry.getInstance().cloneSync(key, {
      castShadow: true,
      receiveShadow: true,
    });
    if (!glb) return false;
    mounted = true;
    if (fallback) {
      g.remove(fallback);
      disposeFallbackGroup(fallback);
      fallback = null;
    }
    g.add(glb);
    return true;
  };

  if (!tryMount()) {
    fallback = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 2.2, 8), SHARED_MATS.steel);
    post.position.y = 1.1;
    post.castShadow = true;
    const plateMat = createStylizedMaterial({
      color: PALETTE.DANGER_RED,
      roughness: 0.55,
    });
    const plate = new THREE.Mesh(
      kind === 'stop'
        ? new THREE.CylinderGeometry(0.32, 0.32, 0.05, 8)
        : new THREE.CylinderGeometry(0.3, 0.3, 0.05, 16),
      plateMat
    );
    plate.rotation.x = Math.PI / 2;
    plate.position.y = 2.08;
    plate.castShadow = true;
    fallback.add(post, plate);
    g.add(fallback);
    AssetRegistry.getInstance().whenLoaded(key, () => {
      tryMount();
    });
  }
  return g;
}

export function createSimpleNpcMesh(shirtColor: number, pantsColor = 0x2b323d, holdingItem = false): AnimatedNpc {
  const group = new THREE.Group();
  const shirtMat = createStylizedMaterial({ color: shirtColor, roughness: 0.75 });
  const pantsMat = createStylizedMaterial({ color: pantsColor, roughness: 0.85 });

  const legs = new THREE.Mesh(SHARED_GEOS.npcLegs, pantsMat);
  legs.position.y = 0.325;
  legs.castShadow = true;

  const torso = new THREE.Mesh(SHARED_GEOS.npcTorso, shirtMat);
  torso.position.y = 0.94;
  torso.castShadow = true;

  const head = new THREE.Mesh(SHARED_GEOS.npcHead, SHARED_MATS.skin);
  head.position.y = 1.4;
  head.castShadow = true;

  const rightArm = new THREE.Group();
  rightArm.position.set(0.28, 1.15, 0);
  const rLimb = new THREE.Mesh(SHARED_GEOS.npcArm, shirtMat);
  rLimb.position.y = -0.2;
  rightArm.add(rLimb);

  if (holdingItem) {
    const cup = new THREE.Mesh(SHARED_GEOS.npcCup, SHARED_MATS.cupYellow);
    cup.position.set(0, -0.44, 0.06);
    rightArm.add(cup);
  }

  const leftArm = new THREE.Mesh(SHARED_GEOS.npcArm, shirtMat);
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
  const wallMat = createStylizedMaterial({ color: PALETTE.WARM_CREAM, roughness: 0.8 });
  const trimMat = createStylizedMaterial({ color: PALETTE.DARK_INK, roughness: 0.72 });
  const counterMat = createStylizedMaterial({ color: PALETTE.LIMESTONE_SHADOW, roughness: 0.65 });
  const insideGlowMat = createStylizedMaterial({
    color: 0xffdf94,
    emissive: 0xd98e26,
    emissiveIntensity: 0.45,
    roughness: 0.5,
  });
  const awningMat = createStylizedMaterial({ color: 0xffffff, map: getAwningTexture(stripeA, stripeB), roughness: 0.78 });
  const signMat = new THREE.MeshBasicMaterial({ map: getKioskBannerTexture(bannerTitle, stripeA) });

  const g = new THREE.Group();
  const baseWall = new THREE.Mesh(new THREE.BoxGeometry(w, 1.1, d), wallMat);
  baseWall.position.y = 0.55;
  baseWall.castShadow = true;

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, 2.0, 0.3), insideGlowMat);
  backWall.position.set(0, 2.1, -d * 0.42);
  const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.0, d), wallMat);
  pillarL.position.set(-w * 0.5 + 0.225, 2.1, 0);
  const pillarR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.0, d), wallMat);
  pillarR.position.set(w * 0.5 - 0.225, 2.1, 0);

  const ledge = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.12, 0.6), counterMat);
  ledge.position.set(0, 1.12, d * 0.5 + 0.14);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.3, d + 0.35), trimMat);
  roof.position.y = 3.2;

  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, 0.68, 0.14), signMat);
  signBoard.position.set(0, 3.62, d * 0.5 + 0.05);

  const awning = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.14, 1.35), awningMat);
  awning.position.set(0, 2.88, d * 0.5 + 0.59);
  awning.rotation.x = 0.14;
  awning.castShadow = true;

  g.name = 'Kiosk · ' + bannerTitle;
  g.add(baseWall, backWall, pillarL, pillarR, ledge, roof, signBoard, awning);
  g.add(kioskDetails(w, d, stripeA, stripeB, bannerTitle));

  const cashier = createSimpleNpcMesh(shirtColor, 0x222933, true);
  cashier.group.position.set(0, 0.35, d * 0.5 - 0.36);
  const capMat = createStylizedMaterial({ color: new THREE.Color(stripeA).getHex() });
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(.166, .2, .109, 12), capMat);
  cap.position.y = .142;
  const brim = new THREE.Mesh(new THREE.BoxGeometry(.278,.033,.157), capMat);
  brim.position.set(0,.098,.155);
  cashier.head.add(cap,brim);
  for (const side of [-1,1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.023, 6, 4), trimMat);
    eye.position.set(side*.065, .008, .173);
    cashier.head.add(eye);
  }
  g.add(cashier.group);

  return { group: g, npcs: [cashier] };
}

/**
 * Street lamp: tries preloaded 'street_lamp' GLB first or uses stylized Mediterranean cast-iron lamp.
 * Exposes glowing bulbMat and a lightweight additive ground light-pool disc (no expensive GPU PointLights).
 */
export function createStreetLampMesh(nightMode = false): StreetLampHandle {
  const g = new THREE.Group();
  let currentNight = nightMode;
  let bulbMat = createStylizedMaterial({
    color: 0xfff0b8,
    emissive: PALETTE.NIGHT_LAMP,
    emissiveIntensity: nightMode ? 2.6 : 0.15,
    roughness: 0.3,
  });
  let activeBulbMats: THREE.MeshStandardMaterial[] = [bulbMat];

  let fallbackLampGroup: THREE.Group | null = null;
  let glbLampMounted = false;

  const lightPool = new THREE.Mesh(SHARED_GEOS.lampPoolDisc, SHARED_MATS.lampPool);
  lightPool.position.y = 0.03;
  lightPool.visible = nightMode;
  g.add(lightPool);

  const tryMountLamp = (): boolean => {
    if (glbLampMounted || isObjectDisposed(g)) return false;
    const glbLamp = AssetRegistry.getInstance().cloneSync('street_lamp', {
      castShadow: true,
      receiveShadow: true,
    });
    if (!glbLamp) return false;
    glbLampMounted = true;
    if (fallbackLampGroup) {
      g.remove(fallbackLampGroup);
      disposeFallbackGroup(fallbackLampGroup);
      fallbackLampGroup = null;
    }

    const foundLightMats: THREE.MeshStandardMaterial[] = [];
    glbLamp.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (let idx = 0; idx < mats.length; idx++) {
          const mat = mats[idx];
          if (mat instanceof THREE.MeshStandardMaterial && /light/i.test(mat.name)) {
            const cloned = mat.clone();
            if (cloned.userData) delete cloned.userData.shared;
            cloned.emissive.setHex(PALETTE.NIGHT_LAMP);
            cloned.emissiveIntensity = currentNight ? 2.6 : 0.15;
            if (Array.isArray(m.material)) m.material[idx] = cloned;
            else m.material = cloned;
            foundLightMats.push(cloned);
          }
        }
      }
    });
    if (foundLightMats.length > 0) {
      activeBulbMats = foundLightMats;
      bulbMat = foundLightMats[0];
      g.userData.bulbMat = bulbMat;
    } else {
      bulbMat = createStylizedMaterial({
        color: 0xfff0b8,
        emissive: PALETTE.NIGHT_LAMP,
        emissiveIntensity: currentNight ? 2.6 : 0.15,
        roughness: 0.3,
      });
      activeBulbMats = [bulbMat];
      g.userData.bulbMat = bulbMat;
      const bulb = new THREE.Mesh(SHARED_GEOS.lampBulb, bulbMat);
      bulb.position.y = 4.55;
      g.add(bulb);
    }
    g.add(glbLamp);
    return true;
  };

  if (!tryMountLamp()) {
    fallbackLampGroup = new THREE.Group();
    const base = new THREE.Mesh(SHARED_GEOS.lampBase, SHARED_MATS.lampPole);
    base.position.y = 0.36;
    const pole = new THREE.Mesh(SHARED_GEOS.lampPole, SHARED_MATS.lampPole);
    pole.position.y = 2.65;
    const crown = new THREE.Mesh(SHARED_GEOS.lampCrown, SHARED_MATS.lampPole);
    crown.position.y = 4.95;
    const bulb = new THREE.Mesh(SHARED_GEOS.lampBulb, bulbMat);
    bulb.position.y = 4.72;
    fallbackLampGroup.add(base, pole, crown, bulb);
    g.add(fallbackLampGroup);
    AssetRegistry.getInstance().whenLoaded('street_lamp', () => {
      tryMountLamp();
    });
  }

  const setNightMode = (enabled: boolean): void => {
    currentNight = enabled;
    for (const m of activeBulbMats) {
      m.emissiveIntensity = enabled ? 2.6 : 0.15;
    }
    lightPool.visible = enabled;
  };

  g.userData.lightPool = lightPool;
  g.userData.bulbMat = bulbMat;
  g.userData.setNightMode = setNightMode;

  return { group: g, bulbMat, lightPool, setNightMode };
}

/**
 * Purely cosmetic Maltese street cart / stall selling hot pastizzi or imqaret,
 * complete with striped canopy awning, warm glass display warmer with 3D pastries,
 * signage, and an animated vendor NPC behind the counter.
 */
export function createPastryStallMesh(kind: 'pastizzi' | 'imqaret'): { group: THREE.Group; npc: AnimatedNpc } {
  const isPastizzi = kind === 'pastizzi';
  const stripeA = isPastizzi ? '#32665A' : '#A44735';
  const stripeB = isPastizzi ? '#F4E9D4' : '#fae6b1';
  const title = isPastizzi ? 'PASTIZZI SĦAN' : 'IMQARET FRISKI';

  const g = new THREE.Group();
  const baseMat = createStylizedMaterial({
    color: isPastizzi ? PALETTE.WARM_CREAM : PALETTE.LIMESTONE,
    roughness: 0.78,
  });
  const woodMat = createStylizedMaterial({ color: PALETTE.LIMESTONE_SHADOW, roughness: 0.66 });
  const awningMat = createStylizedMaterial({ color: 0xffffff, map: getAwningTexture(stripeA, stripeB), roughness: 0.78 });
  const signMat = new THREE.MeshBasicMaterial({ map: getKioskBannerTexture(title, stripeA) });
  const trayMat = createStylizedMaterial({
    color: 0xffd573,
    emissive: 0xd98b24,
    emissiveIntensity: 0.36,
    roughness: 0.45,
  });
  const glassMat = createStylizedMaterial({
    color: 0xdcf4ff,
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.36,
  });
  const pastryMat = createStylizedMaterial({
    color: isPastizzi ? PALETTE.EURO_GOLD : PALETTE.TERRACOTTA,
    roughness: 0.55,
  });

  const counterBody = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.96, 1.15), baseMat);
  counterBody.position.set(0, 0.52, 0);
  counterBody.castShadow = true;
  counterBody.receiveShadow = true;

  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.1, 1.32), woodMat);
  counterTop.position.set(0, 1.04, 0.04);
  counterTop.castShadow = true;

  const wheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.12, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelL = new THREE.Mesh(wheelGeo, SHARED_MATS.darkInk);
  wheelL.position.set(-1.38, 0.24, 0.25);
  const wheelR = new THREE.Mesh(wheelGeo, SHARED_MATS.darkInk);
  wheelR.position.set(1.38, 0.24, 0.25);

  const postGeo = new THREE.CylinderGeometry(0.045, 0.045, 1.55, 8);
  for (const [px, pz] of [
    [-1.26, -0.48],
    [1.26, -0.48],
    [-1.26, 0.54],
    [1.26, 0.54],
  ] as [number, number][]) {
    const post = new THREE.Mesh(postGeo, SHARED_MATS.darkInk);
    post.position.set(px, 1.82, pz);
    g.add(post);
  }

  const awning = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.14, 1.9), awningMat);
  awning.position.set(0, 2.58, 0.18);
  awning.rotation.x = 0.2;
  awning.castShadow = true;

  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.52, 0.12), signMat);
  signBoard.position.set(0, 2.94, 0.28);

  const tray = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 0.68), trayMat);
  tray.position.set(-0.55, 1.12, 0.12);
  const warmerGlass = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.42, 0.72), glassMat);
  warmerGlass.position.set(-0.55, 1.32, 0.12);

  const pastryGeo = isPastizzi
    ? new THREE.OctahedronGeometry(0.085, 0)
    : new THREE.BoxGeometry(0.11, 0.055, 0.11);
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 5; col++) {
      const piece = new THREE.Mesh(pastryGeo, pastryMat);
      piece.position.set(-0.98 + col * 0.21, 1.18, -0.02 + row * 0.24);
      if (isPastizzi) {
        piece.scale.set(1.25, 0.65, 0.85);
      } else {
        piece.rotation.y = Math.PI / 4;
      }
      g.add(piece);
    }
  }

  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.14, 12), SHARED_MATS.plate);
  stack.position.set(0.75, 1.16, 0.16);

  g.add(counterBody, counterTop, wheelL, wheelR, awning, signBoard, tray, warmerGlass, stack);

  const vendor = createSimpleNpcMesh(isPastizzi ? 0xf5f2e6 : 0xf4d29a, 0x262d38, true);
  vendor.group.position.set(0.15, 0, -0.88);
  g.add(vendor.group);

  return { group: g, npc: vendor };
}

/**
 * Iconic Maltese roadside food truck "IL-MAĦMUĠA" ("Burgers €2 • Fries €1.50 • Sigaretti 30c"),
 * with propped counter hatch, glowing interior menu board, string of awning lights, corner hazards,
 * and hamburger/fries/cigarette props on the serving ledge.
 */
export function createIlMahmugaFoodTruck(nightMode = false): FoodTruckHandle {
  const g = new THREE.Group();
  const awningLights: THREE.Mesh[] = [];
  const hazardMeshes: THREE.Mesh[] = [];

  const weatheredBodyMat = createStylizedMaterial({ color: 0xe6d6b5, roughness: 0.78 });
  const rustTrimMat = createStylizedMaterial({ color: PALETTE.TERRACOTTA, roughness: 0.72 });
  const counterSteelMat = createStylizedMaterial({ color: 0xcbd2d8, roughness: 0.35, metalness: 0.6 });
  const interiorWarmMat = createStylizedMaterial({
    color: 0xffdf94,
    emissive: 0xd98b24,
    emissiveIntensity: nightMode ? 1.15 : 0.45,
    roughness: 0.5,
  });

  // Main truck box & cab
  const cargoBody = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.25, 4.1), weatheredBodyMat);
  cargoBody.position.set(0, 1.48, -0.45);
  cargoBody.castShadow = true;
  cargoBody.receiveShadow = true;

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.38, 4.14), rustTrimMat);
  stripe.position.set(0, 0.85, -0.45);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.22, 1.72, 1.45), weatheredBodyMat);
  cab.position.set(0, 1.22, 2.25);
  cab.castShadow = true;
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.82, 0.14), SHARED_MATS.carGlass);
  windshield.position.set(0, 1.54, 2.94);

  // Wheels
  for (const [wx, wz] of [
    [-1.12, 2.1],
    [1.12, 2.1],
    [-1.12, -1.6],
    [1.12, -1.6],
  ]) {
    const w = new THREE.Mesh(SHARED_GEOS.carWheel, SHARED_MATS.wheel);
    w.scale.setScalar(1.18);
    w.position.set(wx, 0.38, wz);
    g.add(w);
  }

  // Open serving hatch on +X side with propped awning flap & steel serving ledge
  const hatchGlow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.15, 2.75), interiorWarmMat);
  hatchGlow.position.set(1.12, 1.72, -0.45);

  const menuBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.92, 1.65),
    new THREE.MeshBasicMaterial({ map: getMahmugaMenuBoardTexture() })
  );
  menuBoard.position.set(0.95, 1.82, -0.45);

  const counterLedge = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 2.85), counterSteelMat);
  counterLedge.position.set(1.38, 1.12, -0.45);
  counterLedge.castShadow = true;

  const hatchFlap = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, 2.95), rustTrimMat);
  hatchFlap.position.set(1.66, 2.38, -0.45);
  hatchFlap.rotation.z = -0.28;
  hatchFlap.castShadow = true;

  // Roof signboard: "IL-MAĦMUĠA" + "Burgers €2 • Fries €1.50 • Sigaretti 30c"
  const roofSignMat = new THREE.MeshBasicMaterial({ map: getMahmugaBannerTexture() });
  const roofSign = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.88, 3.65), roofSignMat);
  roofSign.position.set(1.06, 3.02, -0.45);

  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.16, 4.2), rustTrimMat);
  roofCap.position.set(0, 2.66, -0.45);

  g.add(cargoBody, stripe, cab, windshield, hatchGlow, menuBoard, counterLedge, hatchFlap, roofSign, roofCap);

  // String of warm awning bulbs along the serving hatch edge
  const bulbMat = createStylizedMaterial({
    color: 0xfff0be,
    emissive: PALETTE.NIGHT_LAMP,
    emissiveIntensity: nightMode ? 2.4 : 0.4,
    roughness: 0.25,
  });
  const bulbGeo = new THREE.SphereGeometry(0.075, 8, 6);
  for (let i = 0; i < 6; i++) {
    const bz = -1.65 + i * 0.48;
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(2.14, 2.22, bz);
    g.add(bulb);
    awningLights.push(bulb);
  }

  // Countertop hamburger, fries cup & cigarette pack props
  const bunMat = createStylizedMaterial({ color: 0xd99b43, roughness: 0.65 });
  const pattyMat = createStylizedMaterial({ color: 0x5c2e1c, roughness: 0.8 });
  const friesMat = createStylizedMaterial({ color: PALETTE.EURO_GOLD, roughness: 0.55 });
  const cigPackMat = createStylizedMaterial({ color: 0xf4f4f0, roughness: 0.5 });
  const cigRedMat = createStylizedMaterial({ color: PALETTE.DANGER_RED, roughness: 0.5 });

  for (const bz of [-1.2, -0.65]) {
    const bunBot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.05, 10), bunMat);
    bunBot.position.set(1.4, 1.2, bz);
    const patty = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.04, 10), pattyMat);
    patty.position.set(1.4, 1.24, bz);
    const bunTop = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), bunMat);
    bunTop.position.set(1.4, 1.26, bz);
    g.add(bunBot, patty, bunTop);
  }

  const fryCup = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.16, 8), cigRedMat);
  fryCup.position.set(1.42, 1.25, -0.1);
  const fries = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.1), friesMat);
  fries.position.set(1.42, 1.35, -0.1);
  g.add(fryCup, fries);

  const cigPack = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.06), cigPackMat);
  cigPack.position.set(1.38, 1.24, 0.45);
  const cigCap = new THREE.Mesh(new THREE.BoxGeometry(0.114, 0.045, 0.064), cigRedMat);
  cigCap.position.set(1.38, 1.29, 0.45);
  g.add(cigPack, cigCap);

  // Corner hazard lights
  for (const [hx, hz] of [
    [-1.02, 2.98],
    [1.02, 2.98],
    [-1.06, -2.52],
    [1.06, -2.52],
  ]) {
    const haz = new THREE.Mesh(SHARED_GEOS.carHazardBulb, SHARED_MATS.hazardOff);
    haz.position.set(hx, 0.62, hz);
    haz.visible = nightMode;
    g.add(haz);
    hazardMeshes.push(haz);
  }

  // Headlights
  for (const hx of [-0.76, 0.76]) {
    const hl = new THREE.Mesh(
      SHARED_GEOS.carHeadlightLens,
      nightMode ? SHARED_MATS.headlightOn : SHARED_MATS.headlightOff
    );
    hl.position.set(hx, 0.68, 2.98);
    g.add(hl);
  }

  const vendor = createSimpleNpcMesh(0xf4e9d4, 0x262b35, true);
  vendor.group.position.set(0.58, 0.35, -0.45);
  vendor.group.rotation.y = Math.PI / 2;
  g.add(vendor.group);

  g.userData.hazardMeshes = hazardMeshes;
  g.userData.awningLights = awningLights;
  g.userData.setNightMode = (enabled: boolean) => {
    interiorWarmMat.emissiveIntensity = enabled ? 1.25 : 0.45;
    bulbMat.emissiveIntensity = enabled ? 2.4 : 0.4;
    for (const h of hazardMeshes) {
      h.visible = enabled;
      if (!enabled) h.material = SHARED_MATS.hazardOff;
    }
  };

  return { group: g, awningLights, hazardMeshes };
}

/**
 * Maltese humorous roadside sign on galvanized steel post.
 */
export function createRoadSign(label: string, accentColor: number = PALETTE.EURO_GOLD): THREE.Group {
  const g = new THREE.Group();
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.14, 10), SHARED_MATS.limestoneTrim);
  pad.position.y = 0.07;

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 2.75, 8), SHARED_MATS.steel);
  post.position.y = 1.42;
  post.castShadow = true;

  const accentHex = `#${new THREE.Color(accentColor).getHexString()}`;
  const signMat = new THREE.MeshBasicMaterial({ map: getRoadSignTexture(label, accentHex) });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.05, 0.09), signMat);
  plate.position.set(0, 2.45, 0.04);
  plate.castShadow = true;

  g.add(pad, post, plate);
  return g;
}

/**
 * Oz Sofra Turkish Kebab Shop risk-reward pact stall spawned mid-run with spinning doner spit,
 * crimson & gold signboard, chef NPC, and glowing beacon ring.
 */
export function createOzSofraStallMesh(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = createStylizedMaterial({ color: 0xa42828, roughness: 0.72 });
  const goldMat = createStylizedMaterial({ color: PALETTE.EURO_GOLD, metalness: 0.55, roughness: 0.35 });
  const steelMat = createStylizedMaterial({ color: 0xd0d8e0, metalness: 0.65, roughness: 0.3 });
  const meatMat = createStylizedMaterial({ color: 0x7a3d20, roughness: 0.8 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.15, 2.5), bodyMat);
  base.position.y = 0.58;
  base.castShadow = true;
  base.receiveShadow = true;

  const counter = new THREE.Mesh(new THREE.BoxGeometry(4.58, 0.14, 2.66), steelMat);
  counter.position.y = 1.18;

  for (const [px, pz] of [
    [-2.05, -1.1],
    [2.05, -1.1],
    [-2.05, 1.1],
    [2.05, 1.1],
  ]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.9, 6), goldMat);
    post.position.set(px, 2.1, pz);
    g.add(post);
  }

  const roof = new THREE.Mesh(new THREE.BoxGeometry(4.75, 0.28, 2.85), bodyMat);
  roof.position.y = 3.05;
  roof.castShadow = true;

  const signMat = new THREE.MeshBasicMaterial({
    map: getKioskBannerTexture('OZ SOFRA • KEBAB', '#a42828'),
  });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.78, 0.14), signMat);
  sign.position.set(0, 3.55, 1.12);

  // Vertical spinning doner kebab spit
  const spitPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.15, 8), steelMat);
  spitPole.position.set(-1.1, 1.85, -0.35);
  const meatCone = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.18, 0.82, 10), meatMat);
  meatCone.position.set(-1.1, 1.82, -0.35);
  meatCone.name = 'donerSpit';

  const chef = createSimpleNpcMesh(0xf4e9d4, 0x22262e, false);
  chef.group.position.set(0.75, 0.25, -0.2);
  g.add(chef.group);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 3.05, 28),
    new THREE.MeshBasicMaterial({
      color: 0xffb338,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  ring.name = 'ozRing';

  g.add(base, counter, roof, sign, spitPole, meatCone, ring);
  return g;
}
