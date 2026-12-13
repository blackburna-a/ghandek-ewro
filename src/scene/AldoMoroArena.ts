import * as THREE from 'three';
import { PALETTE, createStylizedMaterial } from '../data/artDirection';
import type { ArenaObstacle, MapId } from '../types';
import { getLimestonePlazaTexture, getMalteseBuildingTexture, getParkingAsphaltTexture, getTarmacTexture } from '../utils/textures';
import {
  type AnimatedNpc,
  createBushMesh,
  createKioskWithCashier,
  createParkedCarMesh,
  createPastryStallMesh,
  createPoliceBarrier,
  createSimpleNpcMesh,
  createStreetLampMesh,
  createStreetSignProp,
  createTallinjaBusMesh,
  createTreeMesh,
} from './ArenaProps';
import type { GameArena } from './ArenaTypes';

function createRoadSignTexture(
  key: string,
  bgHex: string,
  borderHex: string,
  title: string,
  subtitle: string,
  titleColor = '#ffffff',
  subColor = '#ffd95a'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);

  ctx.fillStyle = titleColor;
  ctx.font = '900 32px Outfit, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, canvas.width / 2, subtitle ? 46 : 64);

  if (subtitle) {
    ctx.fillStyle = subColor;
    ctx.font = 'bold 21px Outfit, Segoe UI, sans-serif';
    ctx.fillText(subtitle, canvas.width / 2, 90);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  tex.userData.key = key;
  return tex;
}

const BRIDGE_CENTER_Z = -2.0;
const BRIDGE_MIN_Z = -3.65;
const BRIDGE_MAX_Z = -0.35;
const BRIDGE_HALF_X = 18.0;
const BRIDGE_RAMP_OUTER_X = 31.0;
const BRIDGE_DECK_Y = 3.4;

function rampHeightAtX(x: number): number {
  const ax = Math.abs(x);
  if (ax <= BRIDGE_HALF_X) return BRIDGE_DECK_Y;
  if (ax >= BRIDGE_RAMP_OUTER_X) return 0;
  return BRIDGE_DECK_Y * ((BRIDGE_RAMP_OUTER_X - ax) / (BRIDGE_RAMP_OUTER_X - BRIDGE_HALF_X));
}

interface ParkedVehicleVisual {
  x: number;
  z: number;
  rot: number;
  headlightMat: THREE.MeshStandardMaterial;
  hazardMat: THREE.MeshStandardMaterial;
  phase: number;
}

/**
 * Map 5: Triq Aldo Moro, Il-Marsa.
 * - Wide 4+ lane arterial highway divided by a low central median barrier (blocksProjectiles: false)
 * - Iconic 59m white steel tied-arch pedestrian bridge spanning across the road above gameplay
 * - Marsa Junction curved flyover viaduct framing the southern horizon
 * - Addolorata Cemetery Neo-Gothic chapel spire & cypress ridge to the SW
 * - Marsa Industrial Estate warehouses, Park & Ride bays, satirical signs, and night light pools
 */
export class AldoMoroArena implements GameArena {
  readonly mapId: MapId = 'aldo_moro';
  readonly hasZones = false;
  readonly root = new THREE.Group();
  readonly extractionPos = new THREE.Vector3(-19.0, 0, -12.0);
  readonly playerSpawnPos = new THREE.Vector3(-6.5, 0, 5.0);

  private readonly staticObstacles: ArenaObstacle[] = [];
  private readonly animatedNpcs: AnimatedNpc[] = [];
  private readonly lampBulbs: THREE.MeshStandardMaterial[] = [];
  private readonly lampPools: THREE.MeshBasicMaterial[] = [];
  private readonly nightWindowMats: THREE.MeshStandardMaterial[] = [];
  private readonly vehicles: ParkedVehicleVisual[] = [];
  private readonly archAccentMat: THREE.MeshStandardMaterial;

  private heroBus!: THREE.Group;
  private extractionPad!: THREE.Group;
  private extractionRing!: THREE.Mesh;

  private busActive = false;
  private busReady = false;
  private busDeparting = false;
  private busProgress = 0;
  private elapsed = 0;
  private nightEnabled = false;

  private readonly minX = -37;
  private readonly maxX = 37;
  private readonly minZ = -40;
  private readonly maxZ = 40;

  constructor() {
    this.archAccentMat = createStylizedMaterial({
      color: 0xf4f7fa,
      emissive: 0x89d6ff,
      emissiveIntensity: 0.08,
      roughness: 0.35,
      metalness: 0.3,
    });

    this.buildHighwayAndTerrain();
    this.build59mTiedArchBridge();
    this.buildMedianBarriersAndProps();
    this.buildParkAndRideAndIndustrial();
    this.buildFlyoverAddolorataAndSurroundings();
    this.buildBarriersAndExtractionBus();
  }

  private buildHighwayAndTerrain(): void {
    const earthMat = createStylizedMaterial({ color: 0xbfa87f, roughness: 0.94 });
    const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(460, 460), earthMat);
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.38;
    outerGround.receiveShadow = true;
    this.root.add(outerGround);

    // 4+ lane arterial tarmac running N-S far past the playable bounds
    const tarmacTex = getTarmacTexture();
    tarmacTex.repeat.set(2, 16);
    const tarmacMat = createStylizedMaterial({ map: tarmacTex, color: 0xffffff, roughness: 0.9 });
    const highway = new THREE.Mesh(new THREE.BoxGeometry(32, 0.38, 320), tarmacMat);
    highway.position.set(0, -0.2, 0);
    highway.receiveShadow = true;
    this.root.add(highway);

    // Crisp multi-lane highway markings (4 lanes + outer shoulder lines)
    const whiteLineMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.8 });
    const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xf4b932, transparent: true, opacity: 0.85 });

    for (const lx of [-14.2, -7.2, 7.2, 14.2]) {
      const solid = lx === -14.2 || lx === 14.2;
      if (solid) {
        const edge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 110), yellowLineMat);
        edge.position.set(lx, 0.015, 0);
        this.root.add(edge);
      } else {
        for (let z = -52; z <= 52; z += 6) {
          const dash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 2.8), whiteLineMat);
          dash.position.set(lx, 0.015, z);
          this.root.add(dash);
        }
      }
    }

    // Pedestrian crosswalk zebra stripes under the 59m bridge & north/south gaps
    for (const cz of [-19, 19]) {
      for (let sx = -12; sx <= 12; sx += 2.4) {
        if (Math.abs(sx) < 1.2) continue;
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.02, 2.8), whiteLineMat);
        stripe.position.set(sx, 0.018, cz);
        this.root.add(stripe);
      }
    }

    // Sidewalks & Park & Ride apron (West) + Industrial Workshop Yard (East)
    const plazaTex = getLimestonePlazaTexture();
    plazaTex.repeat.set(4, 10);
    const stoneMat = createStylizedMaterial({ map: plazaTex, color: 0xffffff, roughness: 0.85 });

    const parkAsphalt = getParkingAsphaltTexture();
    parkAsphalt.repeat.set(3, 6);
    const parkMat = createStylizedMaterial({ map: parkAsphalt, color: 0xffffff, roughness: 0.88 });

    const westWalk = new THREE.Mesh(new THREE.BoxGeometry(5, 0.44, 110), stoneMat);
    westWalk.position.set(-18.2, -0.16, 0);
    westWalk.receiveShadow = true;
    const westParkRide = new THREE.Mesh(new THREE.BoxGeometry(22, 0.36, 100), parkMat);
    westParkRide.position.set(-31.5, -0.2, 0);
    westParkRide.receiveShadow = true;

    const eastWalk = new THREE.Mesh(new THREE.BoxGeometry(5, 0.44, 110), stoneMat);
    eastWalk.position.set(18.2, -0.16, 0);
    eastWalk.receiveShadow = true;
    const eastYard = new THREE.Mesh(new THREE.BoxGeometry(22, 0.36, 100), parkMat);
    eastYard.position.set(31.5, -0.2, 0);
    eastYard.receiveShadow = true;

    this.root.add(westWalk, westParkRide, eastWalk, eastYard);
  }

  private build59mTiedArchBridge(): void {
    // Iconic 59m White/Steel Tied-Arch Pedestrian Bridge spanning across Triq Aldo Moro at z = -2 (climbable!)
    const bridgeGroup = new THREE.Group();
    bridgeGroup.position.set(0, 0, BRIDGE_CENTER_Z);

    const concreteMat = createStylizedMaterial({ color: PALETTE.LIMESTONE_WARM, roughness: 0.78 });
    const steelMat = createStylizedMaterial({ color: 0xf0f4f8, roughness: 0.35, metalness: 0.45 });
    const deckMat = createStylizedMaterial({ color: 0x3b444f, roughness: 0.8 });
    const railGlassMat = createStylizedMaterial({
      color: 0x9ed6eb,
      transparent: true,
      opacity: 0.35,
      roughness: 0.15,
      metalness: 0.2,
    });

    const rampRun = BRIDGE_RAMP_OUTER_X - BRIDGE_HALF_X;
    const rampLen = Math.hypot(rampRun, BRIDGE_DECK_Y);
    const rampSlope = Math.atan2(BRIDGE_DECK_Y, rampRun);

    // East & West walkable ramps + outer portal columns (open underneath center highway!)
    for (const side of [-1, 1]) {
      // Twin portal columns flanking the 3.3m deck at x = ±18.0 (outside the walkway)
      for (const pz of [-1.82, 1.82]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.95, BRIDGE_DECK_Y + 0.15, 0.55), concreteMat);
        col.position.set(side * BRIDGE_HALF_X, (BRIDGE_DECK_Y + 0.15) * 0.5, pz);
        col.castShadow = true;
        col.receiveShadow = true;
        bridgeGroup.add(col);
      }

      // Solid tapered concrete wedge forming the ramp base
      const wedgeShape = new THREE.Shape();
      wedgeShape.moveTo(side * BRIDGE_RAMP_OUTER_X, 0);
      wedgeShape.lineTo(side * BRIDGE_HALF_X, BRIDGE_DECK_Y);
      wedgeShape.lineTo(side * BRIDGE_HALF_X, 0);
      wedgeShape.closePath();
      const wedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, { depth: 3.3, bevelEnabled: false });
      wedgeGeo.translate(0, 0, -1.65);
      const wedgeMesh = new THREE.Mesh(wedgeGeo, concreteMat);
      wedgeMesh.castShadow = true;
      wedgeMesh.receiveShadow = true;
      bridgeGroup.add(wedgeMesh);

      // Sloped non-slip walkway surface + angled steel & glass balustrades up the ramp
      const midX = side * ((BRIDGE_HALF_X + BRIDGE_RAMP_OUTER_X) * 0.5);
      const midY = BRIDGE_DECK_Y * 0.5;
      const rampSurface = new THREE.Mesh(new THREE.BoxGeometry(rampLen, 0.1, 2.9), deckMat);
      rampSurface.position.set(midX, midY + 0.04, 0);
      rampSurface.rotation.z = side * -rampSlope;
      rampSurface.receiveShadow = true;
      bridgeGroup.add(rampSurface);

      for (const rz of [-1.55, 1.55]) {
        const rampGlass = new THREE.Mesh(new THREE.BoxGeometry(rampLen, 0.9, 0.06), railGlassMat);
        rampGlass.position.set(midX, midY + 0.48, rz);
        rampGlass.rotation.z = side * -rampSlope;
        const rampTop = new THREE.Mesh(new THREE.BoxGeometry(rampLen + 0.2, 0.09, 0.12), steelMat);
        rampTop.position.set(midX, midY + 0.96, rz);
        rampTop.rotation.z = side * -rampSlope;
        bridgeGroup.add(rampGlass, rampTop);
      }

      // Bright green & gold entry strips at the open East/West ramp mouths
      const entryPad = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.04, 2.8),
        new THREE.MeshBasicMaterial({ color: 0x3ef29b, transparent: true, opacity: 0.92 })
      );
      entryPad.position.set(side * (BRIDGE_RAMP_OUTER_X + 0.75), 0.025, 0);
      const chevron = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.05, 1.5),
        new THREE.MeshBasicMaterial({ color: 0xffd94a })
      );
      chevron.position.set(side * (BRIDGE_RAMP_OUTER_X + 0.25), 0.032, 0);
      bridgeGroup.add(entryPad, chevron);
    }

    // Elevated pedestrian deck (y = 3.4m so ground enemies & players walk freely underneath)
    const deck = new THREE.Mesh(new THREE.BoxGeometry(BRIDGE_HALF_X * 2 + 0.8, 0.38, 3.3), steelMat);
    deck.position.set(0, BRIDGE_DECK_Y - 0.18, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    const walkwaySurface = new THREE.Mesh(new THREE.BoxGeometry(BRIDGE_HALF_X * 2 + 0.4, 0.08, 2.95), deckMat);
    walkwaySurface.position.set(0, BRIDGE_DECK_Y + 0.02, 0);
    walkwaySurface.receiveShadow = true;
    bridgeGroup.add(deck, walkwaySurface);

    // Glass & steel side balustrades along the flat bridge deck
    for (const rz of [-1.55, 1.55]) {
      const glassPanel = new THREE.Mesh(new THREE.BoxGeometry(BRIDGE_HALF_X * 2, 0.95, 0.06), railGlassMat);
      glassPanel.position.set(0, BRIDGE_DECK_Y + 0.48, rz);
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(BRIDGE_HALF_X * 2 + 0.4, 0.09, 0.12), steelMat);
      topRail.position.set(0, BRIDGE_DECK_Y + 0.98, rz);
      bridgeGroup.add(glassPanel, topRail);
    }

    // Twin inclined parabolic tied arches + steel hanger cables anchored to deck level
    const spanHalf = BRIDGE_HALF_X + 1.5;
    const archHeight = 6.9;
    for (const archSide of [-1, 1]) {
      const pts: THREE.Vector3[] = [];
      const steps = 22;
      for (let i = 0; i <= steps; i++) {
        const t = -1 + (2 * i) / steps;
        const x = t * spanHalf;
        const y = BRIDGE_DECK_Y + 0.05 + archHeight * (1 - t * t);
        const zTilt = archSide * (1.52 - 0.55 * (1 - t * t));
        pts.push(new THREE.Vector3(x, y, zTilt));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const archTube = new THREE.Mesh(new THREE.TubeGeometry(curve, 26, 0.26, 8, false), this.archAccentMat);
      archTube.castShadow = true;
      bridgeGroup.add(archTube);

      // Vertical steel hanger cables connecting arch rib to bridge deck
      for (let x = -16; x <= 16; x += 4) {
        const t = x / spanHalf;
        const topY = BRIDGE_DECK_Y + 0.05 + archHeight * (1 - t * t);
        const hLen = topY - (BRIDGE_DECK_Y + 0.15);
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, hLen, 6), steelMat);
        const zPos = archSide * (1.52 - 0.55 * (1 - t * t));
        cable.position.set(x, BRIDGE_DECK_Y + 0.15 + hLen * 0.5, zPos);
        bridgeGroup.add(cable);
      }
    }

    // Overhead bridge signage banner mounted high on the arch so deck walkers remain visible
    const signMat = new THREE.MeshBasicMaterial({
      map: createRoadSignTexture(
        'aldo_moro_bridge_sign',
        '#143c66',
        '#f4f6f8',
        'TRIQ ALDO MORO — NO STOPPING',
        'CLIMB RAMPS EAST/WEST • CHOKE POINT AT TOP'
      ),
    });
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(11.5, 1.35, 0.16), signMat);
    signBoard.position.set(0, 8.6, 1.42);
    bridgeGroup.add(signBoard);

    this.root.add(bridgeGroup);
  }

  private buildMedianBarriersAndProps(): void {
    const jerseyMat = createStylizedMaterial({ color: 0xcbd2d9, roughness: 0.78 });
    const chevronMat = createStylizedMaterial({ color: PALETTE.DANGER_RED, roughness: 0.55 });
    const railMat = createStylizedMaterial({ color: 0x9aa4ae, metalness: 0.65, roughness: 0.35 });

    // Low central median Jersey barrier segments with crossing gaps (blocksProjectiles: false)
    const medianSegments: [number, number][] = [
      [-37, -22],
      [-16, -6],
      [6, 16],
      [22, 37],
    ];
    for (const [zStart, zEnd] of medianSegments) {
      const len = zEnd - zStart;
      const cz = (zStart + zEnd) * 0.5;
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.82, len), jerseyMat);
      base.position.set(0, 0.41, cz);
      base.castShadow = true;
      base.receiveShadow = true;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, len), railMat);
      rail.position.set(0, 0.96, cz);
      this.root.add(base, rail);

      for (let z = zStart + 1.5; z < zEnd - 1; z += 4) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.16, 0.55), chevronMat);
        cap.position.set(0, 0.78, z);
        this.root.add(cap);
      }

      this.staticObstacles.push({
        kind: 'box',
        minX: -0.7,
        maxX: 0.7,
        minZ: zStart,
        maxZ: zEnd,
        height: 0.95,
        blocksProjectiles: false,
        label: 'Median Barrier',
      });
    }

    // Highway dual-arm streetlights along the central median & outer kerbs + ground light pools
    const poolGeo = new THREE.CircleGeometry(4.8, 20);
    for (const [lx, lz] of [
      [0, -28],
      [0, -11],
      [0, 11],
      [0, 28],
      [-17.5, -24],
      [-17.5, 16],
      [17.5, -24],
      [17.5, 16],
    ] as [number, number][]) {
      const lamp = createStreetLampMesh();
      lamp.group.position.set(lx, 0, lz);
      this.root.add(lamp.group);
      this.lampBulbs.push(lamp.bulbMat);

      const poolMat = new THREE.MeshBasicMaterial({
        color: PALETTE.NIGHT_LAMP,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const pool = new THREE.Mesh(poolGeo, poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(lx, 0.03, lz);
      this.root.add(pool);
      this.lampPools.push(poolMat);
      this.staticObstacles.push({
        kind: 'circle',
        x: lx,
        z: lz,
        radius: 0.34,
        height: 4.5,
        blocksProjectiles: false,
        label: 'Street Lamp',
      });
    }

    // Low traffic cones & sidewalk bollards (blocksProjectiles: false)
    const coneMat = createStylizedMaterial({ color: 0xf46b1e, roughness: 0.55 });
    const coneBaseMat = createStylizedMaterial({ color: 0x22272e, roughness: 0.8 });
    const bollardMat = createStylizedMaterial({ color: 0x2b3440, metalness: 0.5, roughness: 0.45 });

    for (const [cx, cz] of [
      [14.8, -14],
      [14.8, -9],
      [14.8, 10],
      [14.8, 15],
      [-14.8, -22],
      [-14.8, 22],
    ] as [number, number][]) {
      const cone = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.46), coneBaseMat);
      base.position.y = 0.04;
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.68, 10), coneMat);
      body.position.y = 0.4;
      cone.add(base, body);
      cone.position.set(cx, 0, cz);
      this.root.add(cone);

      this.staticObstacles.push({
        kind: 'circle',
        x: cx,
        z: cz,
        radius: 0.45,
        height: 0.72,
        blocksProjectiles: false,
        label: 'Traffic Cone',
      });
    }

    for (const bz of [-30, -20, 8, 20, 30]) {
      for (const bx of [-16.6, 16.6]) {
        const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.85, 8), bollardMat);
        bollard.position.set(bx, 0.425, bz);
        bollard.castShadow = true;
        this.root.add(bollard);
        this.staticObstacles.push({
          kind: 'circle',
          x: bx,
          z: bz,
          radius: 0.35,
          height: 0.85,
          blocksProjectiles: false,
          label: 'Bollard',
        });
      }
    }
  }

  private addParkedVehicle(x: number, z: number, rot: number, color: number, idx: number): void {
    const car = createParkedCarMesh(color);
    car.position.set(x, 0, z);
    car.rotation.y = rot;

    const headlightMat = createStylizedMaterial({
      color: 0xfff5d4,
      emissive: 0xffe49e,
      emissiveIntensity: 0.1,
      roughness: 0.2,
    });
    const hazardMat = createStylizedMaterial({
      color: 0xff8a1c,
      emissive: 0xff7700,
      emissiveIntensity: 0.1,
      roughness: 0.3,
    });

    for (const sx of [-0.62, 0.62]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), headlightMat);
      hl.position.set(sx, 0.62, 2.08);
      const hz = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.08), hazardMat);
      hz.position.set(sx, 0.62, -2.08);
      car.add(hl, hz);
    }

    this.root.add(car);
    this.vehicles.push({ x, z, rot, headlightMat, hazardMat, phase: idx * 1.1 });

    const fx = Math.sin(rot) * 1.02;
    const fz = Math.cos(rot) * 1.02;
    this.staticObstacles.push(
      { kind: 'circle', x: x + fx, z: z + fz, radius: 1.02, height: 1.55, blocksProjectiles: true, label: 'Parked Car' },
      { kind: 'circle', x: x - fx, z: z - fz, radius: 1.02, height: 1.55, blocksProjectiles: true, label: 'Parked Car' }
    );
  }

  private buildParkAndRideAndIndustrial(): void {
    // West side: Marsa Park & Ride cars + shelter + pastizzi kiosk
    const carSpecs: [number, number, number, number][] = [
      [-28.5, -28, Math.PI / 2, 0xe6e8eb],
      [-28.5, -20, Math.PI / 2, 0x2a6fb8],
      [-28.5, 16, Math.PI / 2, 0xd93829],
      [-28.5, 24, Math.PI / 2, 0xf0be32],
      [-22.5, 30, Math.PI / 2, 0x626b73],
      // East side industrial service vehicles
      [27.5, -26, -Math.PI / 2, 0xf4f6f8],
      [27.5, 12, -Math.PI / 2, 0x354354],
      [27.5, 28, -Math.PI / 2, 0xc95a38],
    ];
    carSpecs.forEach(([x, z, rot, col], i) => this.addParkedVehicle(x, z, rot, col, i));

    // Pastizzi & Snack Kiosk at West Park & Ride
    const kiosk = createKioskWithCashier(3.6, 2.2, '#1c4d7a', '#f7ebd0', 'MARSA SNACK');
    kiosk.group.position.set(-29.5, 0, 5.5);
    kiosk.group.rotation.y = Math.PI / 2;
    this.root.add(kiosk.group);
    this.animatedNpcs.push(...kiosk.npcs);
    this.staticObstacles.push({
      kind: 'box',
      minX: -30.8,
      maxX: -28.0,
      minZ: 3.5,
      maxZ: 7.5,
      height: 3.4,
      blocksProjectiles: true,
      label: 'Marsa Kiosk',
    });

    // Imqaret stall on East industrial pavement
    const stall = createPastryStallMesh('imqaret');
    stall.group.position.set(22.5, 0, -16);
    stall.group.rotation.y = -Math.PI / 2;
    this.root.add(stall.group);
    this.animatedNpcs.push(stall.npc);
    this.staticObstacles.push({
      kind: 'box',
      minX: 21.6,
      maxX: 23.4,
      minZ: -17.5,
      maxZ: -14.5,
      height: 2.8,
      blocksProjectiles: true,
      label: 'Pastry Stall',
    });

    // Stacked tyres & workshop crates on East Industrial Yard (tall cover -> blocksProjectiles: true)
    const tyreMat = createStylizedMaterial({ color: 0x1d2126, roughness: 0.85 });
    const crateMat = createStylizedMaterial({ color: 0xb68649, roughness: 0.78 });
    for (const [tx, tz] of [
      [26, -10],
      [29, -22],
      [25, 20],
    ] as [number, number][]) {
      const stack = new THREE.Group();
      for (let h = 0; h < 3; h++) {
        const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.22, 8, 14), tyreMat);
        tyre.rotation.x = Math.PI / 2;
        tyre.position.y = 0.24 + h * 0.42;
        stack.add(tyre);
      }
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 1.3), crateMat);
      crate.position.set(1.4, 0.65, 0.2);
      crate.castShadow = true;
      stack.add(crate);
      stack.position.set(tx, 0, tz);
      this.root.add(stack);

      this.staticObstacles.push({
        kind: 'box',
        minX: tx - 0.9,
        maxX: tx + 2.2,
        minZ: tz - 0.9,
        maxZ: tz + 1.0,
        height: 1.5,
        blocksProjectiles: true,
        label: 'Workshop Stack',
      });
    }

    // Mediterranean olive/carob trees flanking outer edges
    for (const [tx, tz] of [
      [-33, -34],
      [-33, -8],
      [-33, 34],
      [33, -34],
      [33, 4],
      [33, 35],
    ] as [number, number][]) {
      const tree = createTreeMesh(true, 1.05);
      tree.position.set(tx, 0, tz);
      this.root.add(tree);
      this.staticObstacles.push({
        kind: 'circle',
        x: tx,
        z: tz,
        radius: 1.35,
        height: 3.6,
        blocksProjectiles: true,
        label: 'Tree',
      });
    }

    // Arterial road regulatory signs & verge bushes
    for (const [sx, sz, yaw, kind] of [
      [-22.5, -24.5, Math.PI / 2, 'no_parking'],
      [22.5, 22.5, -Math.PI / 2, 'stop'],
      [-22.5, 16.5, Math.PI / 2, 'stop'],
      [22.5, -18.5, -Math.PI / 2, 'no_parking'],
    ] as [number, number, number, 'no_parking' | 'stop'][]) {
      const sign = createStreetSignProp(kind, 1.0);
      sign.position.set(sx, 0, sz);
      sign.rotation.y = yaw;
      this.root.add(sign);
      this.staticObstacles.push({
        kind: 'circle',
        x: sx,
        z: sz,
        radius: 0.34,
        label: kind === 'stop' ? 'Stop Sign' : 'No Parking Sign',
        height: 2.4,
        blocksProjectiles: false,
      });
    }

    for (const [bx, bz, bs] of [
      [-31.2, -31.8, 1.05],
      [-31.2, -5.8, 1.05],
      [31.2, -31.8, 1.05],
      [31.2, 6.2, 1.05],
      [-31.2, 31.8, 1.05],
      [31.2, 32.8, 1.05],
    ] as [number, number, number][]) {
      const bush = createBushMesh(bs);
      bush.position.set(bx, 0, bz);
      this.root.add(bush);
    }

    // Commuter & workshop NPCs waiting along sidewalk
    for (const [nx, nz, shirt] of [
      [-19.5, 11, 0x317c9c],
      [-21.0, -20, 0xdfaf39],
      [21.5, 4, 0xd94f45],
    ] as [number, number, number][]) {
      const npc = createSimpleNpcMesh(shirt, 0x262b35, false);
      npc.group.position.set(nx, 0, nz);
      this.root.add(npc.group);
      this.animatedNpcs.push(npc);
    }
  }

  private buildFlyoverAddolorataAndSurroundings(): void {
    const concreteMat = createStylizedMaterial({ color: 0xcfc4ad, roughness: 0.85 });
    const roadMat = createStylizedMaterial({ color: PALETTE.TARMAC_WARM, roughness: 0.9 });
    const stoneMat = createStylizedMaterial({ color: PALETTE.LIMESTONE, roughness: 0.85 });
    const darkRoofMat = createStylizedMaterial({ color: 0x56616b, roughness: 0.65, metalness: 0.25 });

    // 1. Marsa Junction Curving Concrete Viaduct Flyover across Southern Horizon (z = 54..68)
    const flyoverGroup = new THREE.Group();
    const deckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-125, 4.5, 76),
      new THREE.Vector3(-48, 9.2, 62),
      new THREE.Vector3(0, 10.6, 56),
      new THREE.Vector3(48, 9.4, 62),
      new THREE.Vector3(125, 4.5, 78),
    ]);
    const deckSamples = 24;
    for (let i = 0; i < deckSamples; i++) {
      const p0 = deckCurve.getPoint(i / deckSamples);
      const p1 = deckCurve.getPoint((i + 1) / deckSamples);
      const mid = p0.clone().add(p1).multiplyScalar(0.5);
      const segLen = p0.distanceTo(p1) + 0.6;
      const yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z);

      const segDeck = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.3, segLen), concreteMat);
      segDeck.position.copy(mid);
      segDeck.rotation.y = yaw;
      segDeck.castShadow = true;

      const segRoad = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.16, segLen), roadMat);
      segRoad.position.set(mid.x, mid.y + 0.72, mid.z);
      segRoad.rotation.y = yaw;
      flyoverGroup.add(segDeck, segRoad);

      if (i % 4 === 2) {
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.5, mid.y, 10), concreteMat);
        pier.position.set(mid.x, mid.y * 0.5, mid.z);
        pier.castShadow = true;
        flyoverGroup.add(pier);
      }
    }

    // Satirical Flyover Billboard: "7 FLYOVERS, ZERO PARKING"
    const flySignMat = new THREE.MeshBasicMaterial({
      map: createRoadSignTexture(
        'marsa_flyover_billboard',
        '#232b35',
        '#dfaf39',
        '7 FLYOVERS, ZERO PARKING',
        'MARSA JUNCTION — GOOD LUCK CROSSING'
      ),
    });
    const flyBoard = new THREE.Mesh(new THREE.BoxGeometry(16, 3.2, 0.4), flySignMat);
    flyBoard.position.set(0, 13.4, 55.2);
    const flyPoleL = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 3.2, 8), darkRoofMat);
    flyPoleL.position.set(-5.8, 11.4, 55.2);
    const flyPoleR = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 3.2, 8), darkRoofMat);
    flyPoleR.position.set(5.8, 11.4, 55.2);
    flyoverGroup.add(flyBoard, flyPoleL, flyPoleR);
    this.root.add(flyoverGroup);

    // 2. Addolorata Cemetery Neo-Gothic Chapel Spire & Cypress Ridge (SW boundary)
    const addolorata = new THREE.Group();
    addolorata.position.set(-68, 0, 48);

    const hill = new THREE.Mesh(new THREE.CylinderGeometry(28, 36, 7.5, 18), createStylizedMaterial({ color: 0x998c6b, roughness: 0.94 }));
    hill.position.set(0, 3.5, 0);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(44, 3.4, 34), stoneMat);
    wall.position.set(0, 6.2, 0);

    const chapelBody = new THREE.Mesh(new THREE.BoxGeometry(11, 10, 15), stoneMat);
    chapelBody.position.set(-2, 12, 2);
    const spireBase = new THREE.Mesh(new THREE.BoxGeometry(4.6, 9, 4.6), stoneMat);
    spireBase.position.set(-2, 19, 2);
    const neoGothicSpire = new THREE.Mesh(new THREE.ConeGeometry(2.8, 13, 6), stoneMat);
    neoGothicSpire.position.set(-2, 29.5, 2);
    addolorata.add(hill, wall, chapelBody, spireBase, neoGothicSpire);

    const cypressMat = createStylizedMaterial({ color: 0x2b4f34, roughness: 0.9 });
    for (let i = 0; i < 14; i++) {
      const cx = -18 + (i % 5) * 8.5;
      const cz = -12 + Math.floor(i / 5) * 10;
      const cy = new THREE.Mesh(new THREE.ConeGeometry(1.15, 7.2 + (i % 3) * 1.4, 7), cypressMat);
      cy.position.set(cx, 10.5, cz);
      addolorata.add(cy);
    }

    // Directional sign pointing to Addolorata Hill: "ADDOLORATA HILL →"
    const addoSignMat = new THREE.MeshBasicMaterial({
      map: createRoadSignTexture('addolorata_dir', '#185c3a', '#ffffff', 'ADDOLORATA HILL →', 'CEMETERY & MARSA RIDGE'),
    });
    const addoSign = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.8, 0.25), addoSignMat);
    addoSign.position.set(27, 4.8, -14);
    addoSign.rotation.y = 0.45;
    const addoPost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 5.2, 8), darkRoofMat);
    addoPost.position.set(27, 2.4, -14);
    addolorata.add(addoSign, addoPost);
    this.root.add(addolorata);

    // 3. Marsa Industrial Estate Warehouses & Extended Surrounding Scenery (no void anywhere!)
    const warehouseWinMat = createStylizedMaterial({
      color: 0x354858,
      emissive: 0xffc766,
      emissiveIntensity: 0.06,
      roughness: 0.35,
    });
    this.nightWindowMats.push(warehouseWinMat);

    const facadeA = createStylizedMaterial({ color: 0xffffff, map: getMalteseBuildingTexture('#317c9c'), roughness: 0.85 });
    const facadeB = createStylizedMaterial({ color: 0xffffff, map: getMalteseBuildingTexture('#a44735'), roughness: 0.85 });

    const warehouseSpecs: [number, number, number, number, number, boolean][] = [
      // East Industrial Estate buildings
      [54, -36, 20, 9.5, 22, true],
      [54, -4, 22, 10.5, 26, false],
      [54, 28, 20, 8.8, 22, true],
      [84, -22, 24, 11, 34, false],
      [84, 20, 24, 10, 32, true],
      // West Marsa workshops & residential blocks
      [-55, -34, 20, 9, 24, false],
      [-55, -2, 22, 10, 26, true],
      [-86, -24, 24, 11, 36, false],
      // North Marsa continuation
      [-48, -82, 28, 12, 24, true],
      [48, -82, 28, 12, 24, false],
    ];

    for (const [wx, wz, ww, wh, wd, useLimestone] of warehouseSpecs) {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(ww, wh, wd),
        useLimestone ? stoneMat : (wx > 0 ? facadeA : facadeB)
      );
      body.position.set(wx, wh * 0.5, wz);
      body.castShadow = true;
      body.receiveShadow = true;

      const roof = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.8, 0.7, wd + 0.8), darkRoofMat);
      roof.position.set(wx, wh + 0.35, wz);

      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.8, wd * 0.65), warehouseWinMat);
      strip.position.set(wx + (wx > 0 ? -ww * 0.5 - 0.1 : ww * 0.5 + 0.1), wh * 0.55, wz);

      this.root.add(body, roof, strip);
    }

    // Distant Grand Harbour industrial gantry cranes in the NE background
    const craneMat = createStylizedMaterial({ color: PALETTE.TERRACOTTA, roughness: 0.6, metalness: 0.3 });
    for (const [gx, gz] of [
      [78, -96],
      [104, -108],
    ] as [number, number][]) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(3.2, 28, 3.2), craneMat);
      tower.position.set(gx, 14, gz);
      const boom = new THREE.Mesh(new THREE.BoxGeometry(24, 2.0, 2.2), craneMat);
      boom.position.set(gx - 6, 26, gz);
      this.root.add(tower, boom);
    }
  }

  private buildBarriersAndExtractionBus(): void {
    for (let x = -34; x <= 34; x += 4.4) {
      const bn = createPoliceBarrier(4.0);
      bn.position.set(x, 0, -40.4);
      const bs = createPoliceBarrier(4.0);
      bs.position.set(x, 0, 40.4);
      this.root.add(bn, bs);
    }
    for (let z = -38; z <= 38; z += 4.4) {
      const bw = createPoliceBarrier(4.0);
      bw.position.set(-37.4, 0, z);
      bw.rotation.y = Math.PI / 2;
      const be = createPoliceBarrier(4.0);
      be.position.set(37.4, 0, z);
      be.rotation.y = Math.PI / 2;
      this.root.add(bw, be);
    }

    this.heroBus = createTallinjaBusMesh(true, '82 MARSA');
    this.heroBus.position.set(-22.5, 0, -52);
    this.heroBus.visible = false;
    this.root.add(this.heroBus);

    this.extractionPad = new THREE.Group();
    this.extractionPad.position.copy(this.extractionPos);
    this.extractionPad.visible = false;
    const padDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(2.35, 2.35, 0.08, 32),
      new THREE.MeshBasicMaterial({ color: 0x2be092, transparent: true, opacity: 0.38 })
    );
    this.extractionRing = new THREE.Mesh(
      new THREE.RingGeometry(2.05, 2.48, 32),
      new THREE.MeshBasicMaterial({ color: 0x73ffbf, side: THREE.DoubleSide })
    );
    this.extractionRing.rotation.x = -Math.PI / 2;
    this.extractionRing.position.y = 0.06;
    this.extractionPad.add(padDisc, this.extractionRing);
    this.root.add(this.extractionPad);
  }

  constrainPoint(x: number, z: number, radius: number, _zoneIndex: number): { x: number; z: number } {
    return {
      x: Math.max(this.minX + radius, Math.min(this.maxX - radius, x)),
      z: Math.max(this.minZ + radius, Math.min(this.maxZ - radius, z)),
    };
  }

  getBridgeRampEntrances(): ReadonlyArray<{ x: number; z: number }> {
    return [
      { x: -(BRIDGE_RAMP_OUTER_X + 1.35), z: BRIDGE_CENTER_Z },
      { x: BRIDGE_RAMP_OUTER_X + 1.35, z: BRIDGE_CENTER_Z },
    ];
  }

  resolveElevationMovement(
    prevX: number,
    _prevZ: number,
    prevY: number,
    nextX: number,
    nextZ: number,
    radius: number
  ): { x: number; z: number; y: number } {
    let rx = Math.max(this.minX + radius, Math.min(this.maxX - radius, nextX));
    let rz = Math.max(this.minZ + radius, Math.min(this.maxZ - radius, nextZ));

    const zMin = BRIDGE_MIN_Z + radius;
    const zMax = BRIDGE_MAX_Z - radius;
    const clampBridgeZ = (z: number): number =>
      zMin <= zMax ? Math.max(zMin, Math.min(zMax, z)) : BRIDGE_CENTER_Z;

    // 1. Actor is already on the bridge / ramp deck
    if (prevY > 0.005) {
      if (Math.abs(rx) < BRIDGE_RAMP_OUTER_X) {
        rz = clampBridgeZ(rz);
        return { x: rx, z: rz, y: Math.max(0.02, rampHeightAtX(rx)) };
      }
      // Walked cleanly off East or West ramp mouth back to ground
      return { x: rx, z: rz, y: 0 };
    }

    // 2. Ground actor approaching or crossing through open West or East ramp mouth
    const inMouthZ = rz >= BRIDGE_MIN_Z + radius * 0.25 && rz <= BRIDGE_MAX_Z - radius * 0.25;
    if (inMouthZ) {
      const fromWestMouth = prevX <= -(BRIDGE_RAMP_OUTER_X - 0.9) && rx > -BRIDGE_RAMP_OUTER_X;
      const fromEastMouth = prevX >= BRIDGE_RAMP_OUTER_X - 0.9 && rx < BRIDGE_RAMP_OUTER_X;
      if (fromWestMouth || fromEastMouth) {
        rz = clampBridgeZ(rz);
        return { x: rx, z: rz, y: Math.max(0.02, rampHeightAtX(rx)) };
      }
      // Keep the outer mouth corridor completely clear so the outer ramp wall never pushes actors back
      if (Math.abs(rx) >= BRIDGE_RAMP_OUTER_X && Math.abs(rx) <= BRIDGE_RAMP_OUTER_X + radius + 0.4) {
        return { x: rx, z: rz, y: 0 };
      }
    }

    // 3. Ground actor collides with concrete ramp bases (center highway span |x| < 18 stays open underneath!)
    const rampBoxes: ReadonlyArray<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [
      { minX: -BRIDGE_RAMP_OUTER_X, maxX: -BRIDGE_HALF_X, minZ: BRIDGE_MIN_Z, maxZ: BRIDGE_MAX_Z },
      { minX: BRIDGE_HALF_X, maxX: BRIDGE_RAMP_OUTER_X, minZ: BRIDGE_MIN_Z, maxZ: BRIDGE_MAX_Z },
    ];
    for (const box of rampBoxes) {
      const closestX = Math.max(box.minX, Math.min(box.maxX, rx));
      const closestZ = Math.max(box.minZ, Math.min(box.maxZ, rz));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const dist = Math.hypot(dx, dz);
      if (dist < radius) {
        if (dist > 0.0001) {
          rx = closestX + (dx / dist) * radius;
          rz = closestZ + (dz / dist) * radius;
        } else {
          const dTop = Math.abs(rz - box.minZ);
          const dBot = Math.abs(box.maxZ - rz);
          const dInner = Math.abs(rx - (box.minX < 0 ? box.maxX : box.minX));
          if (dInner <= dTop && dInner <= dBot) {
            rx = box.minX < 0 ? box.maxX + radius : box.minX - radius;
          } else {
            rz = dTop < dBot ? box.minZ - radius : box.maxZ + radius;
          }
        }
      }
    }

    return {
      x: Math.max(this.minX + radius, Math.min(this.maxX - radius, rx)),
      z: Math.max(this.minZ + radius, Math.min(this.maxZ - radius, rz)),
      y: 0,
    };
  }

  getZoneBounds(_zoneIndex: number): { minX: number; maxX: number; minZ: number; maxZ: number } {
    return { minX: this.minX, maxX: this.maxX, minZ: this.minZ, maxZ: this.maxZ };
  }

  getObstacles(): readonly ArenaObstacle[] {
    return this.staticObstacles;
  }

  getZoneIndex(): number {
    return 0;
  }

  setZone(_zoneIndex: number): void {}

  resetBusState(): void {
    this.busActive = false;
    this.busReady = false;
    this.busDeparting = false;
    this.busProgress = 0;
    this.heroBus.visible = false;
    this.heroBus.position.set(-22.5, 0, -52);
    this.extractionPad.visible = false;
  }

  prepareForEndless(): void {
    this.resetBusState();
  }

  triggerExtractionBus(): void {
    this.busActive = true;
    this.busReady = false;
    this.busDeparting = false;
    this.busProgress = 0;
    this.heroBus.visible = true;
    this.heroBus.position.set(-22.5, 0, -52);
  }

  startBusDeparture(): void {
    this.busDeparting = true;
    this.extractionPad.visible = false;
  }

  isBusReadyForBoarding(): boolean {
    return this.busReady && !this.busDeparting;
  }

  setNightMode(enabled: boolean): void {
    this.nightEnabled = enabled;
    for (const bulb of this.lampBulbs) {
      bulb.emissiveIntensity = enabled ? 2.6 : 0.15;
    }
    for (const pool of this.lampPools) {
      pool.opacity = enabled ? 0.2 : 0;
    }
    for (const win of this.nightWindowMats) {
      win.emissiveIntensity = enabled ? 0.85 : 0.06;
    }
    for (const v of this.vehicles) {
      v.headlightMat.emissiveIntensity = enabled ? 1.85 : 0.08;
    }
    this.archAccentMat.emissiveIntensity = enabled ? 0.45 : 0.08;
  }

  getMinimapTransform(w: number, h: number): { toMx: (x: number) => number; toMz: (z: number) => number } {
    return {
      toMx: (x: number) => ((x + 42) / 84) * w,
      toMz: (z: number) => ((z + 44) / 88) * h,
    };
  }

  drawMinimap(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const { toMx, toMz } = this.getMinimapTransform(w, h);
    ctx.fillStyle = '#202830';
    ctx.fillRect(0, 0, w, h);

    // Park & Ride (West) + Industrial Yard (East)
    ctx.fillStyle = '#333b44';
    ctx.fillRect(toMx(-37), toMz(-40), toMx(-16) - toMx(-37), toMz(40) - toMz(-40));
    ctx.fillRect(toMx(16), toMz(-40), toMx(37) - toMx(16), toMz(40) - toMz(-40));

    // 4-lane highway
    ctx.fillStyle = '#474f59';
    ctx.fillRect(toMx(-16), toMz(-40), toMx(16) - toMx(-16), toMz(40) - toMz(-40));

    // Central median strips
    ctx.fillStyle = '#d94f45';
    for (const [zs, ze] of [
      [-37, -22],
      [-16, -6],
      [6, 16],
      [22, 37],
    ]) {
      ctx.fillRect(toMx(-0.8), toMz(zs), Math.max(2, toMx(0.8) - toMx(-0.8)), toMz(ze) - toMz(zs));
    }

    // 59m White Arch Pedestrian Bridge spanning E-W with climbable ramps
    ctx.fillStyle = '#e8f0f7';
    ctx.fillRect(toMx(-31), toMz(-3.5), toMx(31) - toMx(-31), Math.max(3, toMz(-0.5) - toMz(-3.5)));
    ctx.fillStyle = '#3ef29b';
    ctx.fillRect(toMx(-32.2), toMz(-3.2), 3, Math.max(2, toMz(-0.8) - toMz(-3.2)));
    ctx.fillRect(toMx(31.2), toMz(-3.2), 3, Math.max(2, toMz(-0.8) - toMz(-3.2)));

    // Parked vehicles & workshop cover blips
    ctx.fillStyle = '#8fa4b8';
    for (const v of this.vehicles) {
      ctx.fillRect(toMx(v.x) - 3, toMz(v.z) - 2, 6, 4);
    }

    if (this.busActive || this.busReady) {
      ctx.fillStyle = this.isBusReadyForBoarding() ? '#3ef29b' : '#f5c644';
      ctx.fillRect(toMx(-21), toMz(-15), 6, 9);
    }
  }

  update(dt: number): void {
    this.elapsed += dt;
    for (const npc of this.animatedNpcs) {
      npc.rightArm.rotation.x = Math.sin(this.elapsed * 2.4 + npc.phase) * 0.2 - 0.15;
      npc.head.rotation.y = Math.sin(this.elapsed * 1.3 + npc.phase) * 0.24;
    }

    // Blinking hazard lights on stalled Marsa cars (stronger at night)
    for (const v of this.vehicles) {
      const blink = Math.sin(this.elapsed * 6.0 + v.phase) > 0.25;
      v.hazardMat.emissiveIntensity = blink ? (this.nightEnabled ? 2.2 : 0.75) : 0.05;
    }

    if (this.busActive && !this.busReady) {
      this.busProgress = Math.min(1, this.busProgress + dt * 0.45);
      const ease = 1 - Math.pow(1 - this.busProgress, 3);
      this.heroBus.position.z = -52 + 40 * ease;
      if (this.busProgress >= 1) {
        this.busReady = true;
        this.extractionPad.visible = true;
      }
    } else if (this.busDeparting) {
      this.heroBus.position.z += dt * 12;
    }

    if (this.extractionPad.visible) {
      const pulse = 1 + Math.sin(this.elapsed * 5.0) * 0.08;
      this.extractionRing.scale.set(pulse, pulse, 1);
    }
  }
}
