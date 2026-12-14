import * as THREE from 'three';
import type { ArenaObstacle, MapId } from '../types';
import { PALETTE } from '../data/artDirection';
import type { GameArena } from './ArenaTypes';
import {
  type AnimatedNpc,
  type StreetLampHandle,
  createBushMesh,
  createMalteseBuilding,
  createParkedCarMesh,
  createPastryStallMesh,
  createPoliceBarrier,
  createRoadSign,
  createSimpleNpcMesh,
  createStreetLampMesh,
  createStreetSignProp,
  createTallinjaBusMesh,
  createTreeMesh,
  updateHazardBlinkers,
} from './ArenaProps';
import {
  getAwningTexture,
  getLimestonePlazaTexture,
  getMalteseBuildingTexture,
  getParkingAsphaltTexture,
  getSerkinSignTexture,
} from '../utils/textures';

interface CarSpot {
  x: number;
  z: number;
  rot: number;
  col: number;
}

/**
 * Exact OpenStreetMap clockwise boundary polygon (in local meters relative to 35.88440N, 14.40100E)
 * for Pjazza Anton Agius public car park next to Is-Serkin (Crystal Palace Bar), Ir-Rabat.
 */
const LOT_POLY: readonly { x: number; z: number }[] = [
  { x: -39, z: 2 },
  { x: -30, z: -15 },
  { x: -21, z: -33 },
  { x: -2, z: -36 },
  { x: 31, z: -23 },
  { x: 40, z: -12 },
  { x: 45.5, z: 0 },
  { x: 48, z: 8 },
  { x: 41, z: 30 },
  { x: -32, z: 6 },
];

const LOT_BOUNDS = {
  minX: -40,
  maxX: 48,
  minZ: -36,
  maxZ: 30,
};

const CAR_PALETTE = [
  0xd93829,
  0xe6e8eb,
  0x2a6fb8,
  0x626b73,
  0xf0be32,
  0x2d8a5e,
  0xd0d4da,
  0x354354,
  0xc95a38,
];

/**
 * Map 2: Ir-Rabat — Pjazza Anton Agius Car Park next to Is-Serkin (Crystal Palace Bar).
 * Modeled directly from the real-world Rabat/Mdina street & car park geometry:
 * - Slanted polygon lot bordered by Triq San Pawl + Is-Serkin on the West,
 *   Triq tal-Muzew + Howard Gardens + bus stops on the North-East, and Triq il-Karrijiet on the South.
 * - Three angled WNW->ESE parking rows (north bay, central double spine, south+east L perimeter)
 *   with 28 parked Maltese cars acting as combat obstacles and clear driving lanes between rows.
 */
export class RabatSerkinArena implements GameArena {
  readonly mapId: MapId = 'rabat';
  readonly hasZones = false;
  readonly root = new THREE.Group();
  readonly extractionPos = new THREE.Vector3(-22, 0, -14);
  readonly playerSpawnPos = new THREE.Vector3(-6, 0, -10.5);

  private readonly staticObstacles: ArenaObstacle[] = [];
  private readonly carSpots: CarSpot[] = [];
  private readonly animatedNpcs: AnimatedNpc[] = [];
  private readonly streetLamps: StreetLampHandle[] = [];
  private readonly nightWindowMats: THREE.MeshStandardMaterial[] = [];
  private readonly nightVehicleGroups: THREE.Group[] = [];
  private readonly hazardMeshes: THREE.Mesh[] = [];
  private readonly nightMoonFill = new THREE.AmbientLight(0x5274a8, 0);
  private nightMode = false;
  private serkinCounterMat: THREE.MeshStandardMaterial | null = null;
  private readonly heroBus: THREE.Group;
  private readonly extractionPad: THREE.Group;
  private readonly extractionRing: THREE.Mesh;
  private busActive = false;
  private busReady = false;
  private busDeparting = false;
  private busProgress = 0;
  private elapsed = 0;

  constructor() {
    this.root.add(this.nightMoonFill);
    this.buildTerrainAndStreets();
    this.buildSerkinStorefront();
    this.buildParkingBaysAndCars();
    this.buildPerimeterBarriersAndSurroundings();

    // Route 51 extraction bus pulling past Is-Serkin along Triq San Pawl
    this.heroBus = createTallinjaBusMesh(true, 'ROUTE 51 • RABAT');
    this.heroBus.position.set(-12, 0, -42);
    this.heroBus.rotation.y = Math.atan2(14, -26);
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

  private buildTerrainAndStreets(): void {
    const earthMat = new THREE.MeshStandardMaterial({ color: 0xc2ab82, roughness: 0.94 });
    const outerEarth = new THREE.Mesh(new THREE.PlaneGeometry(680, 680), earthMat);
    outerEarth.rotation.x = -Math.PI / 2;
    outerEarth.position.y = -0.36;
    outerEarth.receiveShadow = true;
    this.root.add(outerEarth);

    // Exact polygon asphalt floor of Pjazza Anton Agius
    const shape = new THREE.Shape();
    shape.moveTo(LOT_POLY[0].x, -LOT_POLY[0].z);
    for (let i = 1; i < LOT_POLY.length; i++) {
      shape.lineTo(LOT_POLY[i].x, -LOT_POLY[i].z);
    }
    shape.closePath();

    const parkTex = getParkingAsphaltTexture(0.08, 0.08);
    const lotGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.32, bevelEnabled: false });
    lotGeo.rotateX(-Math.PI / 2);
    const asphaltMat = new THREE.MeshStandardMaterial({ map: parkTex, roughness: 0.88 });
    const lotMesh = new THREE.Mesh(lotGeo, asphaltMat);
    lotMesh.position.y = -0.31;
    lotMesh.receiveShadow = true;
    this.root.add(lotMesh);

    const streetMat = new THREE.MeshStandardMaterial({ color: 0x383e46, roughness: 0.9 });

    // West border road: Triq San Pawl (running SSW -> NNE past Is-Serkin & Roman Villa Centre)
    const addRoad = (x1: number, z1: number, x2: number, z2: number, width: number, y = -0.18) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const road = new THREE.Mesh(new THREE.BoxGeometry(width, 0.22, len), streetMat);
      road.position.set((x1 + x2) * 0.5, y, (z1 + z2) * 0.5);
      road.rotation.y = Math.atan2(dx, dz);
      road.receiveShadow = true;
      this.root.add(road);
    };

    addRoad(-68, 42, -21, -43, 9.5); // Triq San Pawl
    addRoad(-24, -42, 40, -24, 10.5); // North link to Triq tal-Muzew
    addRoad(40, -24, 62, 18, 10.5); // East side Triq tal-Muzew (beside Howard Gardens)
    addRoad(-55, 1, 76, 46, 10.0); // South side Triq il-Karrijiet

    // Raised limestone pedestrian triangle + Is-Serkin apron along Triq San Pawl
    const plazaTex = getLimestonePlazaTexture(4, 2);
    const stoneMat = new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.84 });

    const serkinDeck = new THREE.Mesh(new THREE.BoxGeometry(28, 0.36, 7.5), stoneMat);
    const roadAng = Math.atan2(35, 19); // parallel to Triq San Pawl
    serkinDeck.position.set(-41.5, -0.06, -15);
    serkinDeck.rotation.y = roadAng;
    serkinDeck.receiveShadow = true;
    this.root.add(serkinDeck);

    // North Anton Agius monument island triangle
    const agiusPad = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.8, 0.3, 18), stoneMat);
    agiusPad.position.set(-8, -0.04, -27);
    agiusPad.receiveShadow = true;
    this.root.add(agiusPad);

    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 1.8, 1.1),
      new THREE.MeshStandardMaterial({ color: 0xdfd1b2, roughness: 0.72 })
    );
    plinth.position.set(-8, 0.9, -27);
    const bust = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0x3b352d, metalness: 0.4, roughness: 0.5 })
    );
    bust.position.set(-8, 2.05, -27);
    this.root.add(plinth, bust);
    this.staticObstacles.push({
      kind: 'circle',
      x: -8,
      z: -27,
      radius: 1.15,
      label: 'Anton Agius Bust',
      height: 2.5,
      blocksProjectiles: true,
    });
  }

  private buildSerkinStorefront(): void {
    // Is-Serkin (Crystal Palace Bar) sits directly on the West side of Triq San Pawl facing ESE into the car park
    const creamFacade = new THREE.MeshStandardMaterial({ color: PALETTE.WARM_CREAM, roughness: 0.8 });
    const darkGreen = new THREE.MeshStandardMaterial({ color: PALETTE.BALCONY_GREEN, roughness: 0.6 });
    this.serkinCounterMat = new THREE.MeshStandardMaterial({
      color: 0xffdf94,
      emissive: 0xe69728,
      emissiveIntensity: 0.5,
      roughness: 0.5,
    });
    const awningMat = new THREE.MeshStandardMaterial({ map: getAwningTexture('#15472b', '#f5e7c4'), roughness: 0.78 });
    const signMat = new THREE.MeshBasicMaterial({ map: getSerkinSignTexture() });

    const g = new THREE.Group();
    g.position.set(-46.5, 0, -16);
    g.rotation.y = Math.atan2(35, 19); // Faces ESE across Triq San Pawl directly toward Pjazza Anton Agius

    const upperBlock = new THREE.Mesh(new THREE.BoxGeometry(20, 8.2, 8.5), creamFacade);
    upperBlock.position.set(0, 4.1, 0);
    upperBlock.castShadow = true;
    upperBlock.receiveShadow = true;

    const sign = new THREE.Mesh(new THREE.BoxGeometry(15.2, 2.25, 0.28), signMat);
    sign.position.set(0, 4.7, 4.4);

    const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.9, 0.32), darkGreen);
    leftDoor.position.set(-6.0, 1.45, 4.3);
    const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.9, 0.32), darkGreen);
    rightDoor.position.set(6.0, 1.45, 4.3);

    const pastizziWindow = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.9, 0.32), this.serkinCounterMat);
    pastizziWindow.position.set(0, 1.9, 4.3);
    const windowTrim = new THREE.Mesh(new THREE.BoxGeometry(7.4, 1.0, 0.6), darkGreen);
    windowTrim.position.set(0, 0.5, 4.45);

    const awning = new THREE.Mesh(new THREE.BoxGeometry(19, 0.22, 3.4), awningMat);
    awning.position.set(0, 3.25, 5.9);
    awning.rotation.x = 0.2;
    awning.castShadow = true;

    const balcony = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 1.3), darkGreen);
    balcony.position.set(0, 6.8, 4.6);

    g.add(upperBlock, sign, leftDoor, rightDoor, pastizziWindow, windowTrim, awning, balcony);

    // Baker NPC + outdoor tea regulars right outside Is-Serkin's counter
    const tableMat = new THREE.MeshStandardMaterial({ color: 0x35423a, roughness: 0.6 });
    const baker = createSimpleNpcMesh(0xffffff, 0x222933, true);
    baker.group.position.set(0, 0.35, 4.9);
    g.add(baker.group);
    this.animatedNpcs.push(baker);

    for (const tx of [-7.0, -3.5, 3.5, 7.0]) {
      const table = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 12), tableMat);
      table.position.set(tx, 0.78, 6.2);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.2, 0.78, 8), tableMat);
      leg.position.set(tx, 0.39, 6.2);
      g.add(table, leg);

      const patron = createSimpleNpcMesh(tx < 0 ? 0x3b6998 : 0xb5533c, 0x35322c, true);
      patron.group.position.set(tx + 0.85, 0, 6.1);
      patron.group.rotation.y = -Math.PI / 2;
      g.add(patron.group);
      this.animatedNpcs.push(patron);
    }

    this.root.add(g);

    // Adjacent Rabat buildings along West side (Roman Villa Centre to the NW, BNF / houses SW)
    const villaShop = createMalteseBuilding({
      width: 14,
      height: 8.2,
      depth: 9,
      balconyColor: PALETTE.BALCONY_GREEN,
      hasSign: true,
      signTitle: 'ROMAN VILLA KAFE',
      signColor: '#32665A',
    });
    villaShop.group.position.set(-41, 0, -31);
    villaShop.group.rotation.y = Math.atan2(35, 19);
    const southCorner = createMalteseBuilding({
      width: 18,
      height: 9.2,
      depth: 10,
      balconyColor: PALETTE.TERRACOTTA,
    });
    southCorner.group.position.set(-53, 0, 1);
    southCorner.group.rotation.y = Math.atan2(35, 19);
    this.root.add(villaShop.group, southCorner.group);
    this.nightWindowMats.push(...villaShop.windowMats, ...southCorner.windowMats);

    // Humorous Rabat parking sign near entrance
    const parkerSign = createRoadSign('PARKING "FREE"\n(TIP TA\' €2 MANDATORY)', PALETTE.EURO_GOLD);
    parkerSign.position.set(-34, 0, -14);
    parkerSign.rotation.y = Math.atan2(35, 19);
    this.root.add(parkerSign);
    this.staticObstacles.push({
      kind: 'circle',
      x: -34,
      z: -14,
      radius: 0.42,
      label: 'Parking Sign',
      height: 2.8,
      blocksProjectiles: false,
    });
  }

  private addParkedCar(
    x: number,
    z: number,
    rot: number,
    colorIdx: number,
    opts?: { hasHeadlights?: boolean; hasHazards?: boolean }
  ): void {
    const col = CAR_PALETTE[colorIdx % CAR_PALETTE.length];
    const mesh = createParkedCarMesh(col, {
      nightMode: this.nightMode,
      hasHeadlights: opts?.hasHeadlights,
      hasHazards: opts?.hasHazards,
    });
    mesh.position.set(x, 0, z);
    mesh.rotation.y = rot;
    this.root.add(mesh);
    this.nightVehicleGroups.push(mesh);
    if (Array.isArray(mesh.userData.hazardMeshes)) {
      this.hazardMeshes.push(...(mesh.userData.hazardMeshes as THREE.Mesh[]));
    }

    this.carSpots.push({ x, z, rot, col });

    // Dual circle colliders aligned with the angled chassis so angled cars block cleanly
    const fx = Math.sin(rot) * 1.05;
    const fz = Math.cos(rot) * 1.05;
    this.staticObstacles.push(
      { kind: 'circle', x: x + fx, z: z + fz, radius: 1.04, label: 'Parked Car', height: 1.55, blocksProjectiles: true },
      { kind: 'circle', x: x - fx, z: z - fz, radius: 1.04, label: 'Parked Car', height: 1.55, blocksProjectiles: true }
    );
  }

  private buildParkingBaysAndCars(): void {
    // True WNW->ESE tilt angle of Pjazza Anton Agius parking rows (~18.1 degrees)
    const uX = 0.9505;
    const uZ = 0.3106;
    const nX = -0.3106; // perpendicular pointing SSW
    const nZ = 0.9505;
    const noseSouthRot = Math.atan2(nX, nZ);
    const noseNorthRot = Math.atan2(-nX, -nZ);

    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xe9eef4, transparent: true, opacity: 0.72 });
    const drawStallStrip = (sx: number, sz: number, ex: number, ez: number, depth: number, rot: number) => {
      const len = Math.hypot(ex - sx, ez - sz);
      const count = Math.max(2, Math.floor(len / 3.0));
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        const px = sx + (ex - sx) * t;
        const pz = sz + (ez - sz) * t;
        const line = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, depth), stripeMat);
        line.position.set(px, 0.025, pz);
        line.rotation.y = rot;
        this.root.add(line);
      }
    };

    // 1. North Strip (OSM WAY 1354858554): (-5, -17.5) -> (23.5, -8.2)
    drawStallStrip(-5, -17.5, 23.5, -8.2, 4.8, noseSouthRot);
    const row1Offsets = [0, 3.2, 9.6, 15.8, 22.2];
    row1Offsets.forEach((d, idx) => {
      this.addParkedCar(-3.5 + uX * d, -17.0 + uZ * d, noseSouthRot + (idx % 2 === 0 ? 0.03 : -0.02), idx, {
        hasHeadlights: idx === 1,
        hasHazards: idx === 4,
      });
    });

    // 2. Central Double-Back Spine (OSM WAY 1354858553): (-26, -6.5) -> (34, 13.1)
    drawStallStrip(-26, -4.0, 34, 15.6, 4.8, noseSouthRot);
    drawStallStrip(-20, -8.8, 34, 8.9, 4.8, noseNorthRot);

    // Leave middle gap (~d = 21..27) open as a pedestrian cut-through
    const centralNorthOffsets = [4.0, 10.5, 17.0, 29.5, 36.0, 48.0];
    centralNorthOffsets.forEach((d, idx) => {
      const cx = -24 + uX * d - nX * 2.45;
      const cz = -6.2 + uZ * d - nZ * 2.45;
      this.addParkedCar(cx, cz, noseNorthRot + (idx % 3 === 0 ? -0.03 : 0.02), idx + 2, {
        hasHazards: idx === 2,
      });
    });

    const centralSouthOffsets = [1.5, 8.0, 14.5, 28.5, 38.5, 51.0];
    centralSouthOffsets.forEach((d, idx) => {
      const cx = -24 + uX * d + nX * 2.45;
      const cz = -6.2 + uZ * d + nZ * 2.45;
      this.addParkedCar(cx, cz, noseSouthRot + (idx % 2 === 0 ? 0.02 : -0.03), idx + 5, {
        hasHeadlights: idx === 3,
      });
    });

    // 3. South & East L-Shaped Perimeter Bays (OSM WAY 1354858555)
    drawStallStrip(-29, 3.5, 38, 25.4, 4.8, noseNorthRot);
    const southOffsets = [3.5, 10.2, 16.8, 25.5, 32.0, 41.0, 50.0, 59.5];
    southOffsets.forEach((d, idx) => {
      const cx = -28 + uX * d - nX * 0.2;
      const cz = 3.8 + uZ * d - nZ * 0.2;
      this.addParkedCar(cx, cz, noseNorthRot + (idx % 2 === 0 ? 0.02 : -0.02), idx + 1, {
        hasHazards: idx === 6,
      });
    });

    // East perimeter hook: (42, 22) -> (44.8, 10)
    const eastCars: [number, number, number][] = [
      [40.8, 21.5, -1.25],
      [42.4, 15.2, -1.28],
      [44.1, 8.8, -1.22],
    ];
    eastCars.forEach(([cx, cz, rot], idx) => {
      this.addParkedCar(cx, cz, rot, idx + 4);
    });

    // Trees inside the triangular North island & along Triq tal-Muzew / Howard Gardens
    for (const [tx, tz] of [
      [-15, -31],
      [34, -18],
      [43, -2],
      [-33, 2],
      [39, 26],
      [-16, 8],
    ] as [number, number][]) {
      const tree = createTreeMesh(true, 1.0);
      tree.position.set(tx, 0, tz);
      this.root.add(tree);
      this.staticObstacles.push({
        kind: 'circle',
        x: tx,
        z: tz,
        radius: 1.35,
        label: 'Tree',
        height: 0.72,
        blocksProjectiles: false,
      });
    }

    for (const [lx, lz] of [
      [-26, -13],
      [6, -24],
      [36, -10],
      [35, 22],
      [-25, 4],
      [5, 8],
    ] as [number, number][]) {
      const lamp = createStreetLampMesh();
      lamp.group.position.set(lx, 0, lz);
      this.root.add(lamp.group);
      this.streetLamps.push(lamp);
      this.staticObstacles.push({
        kind: 'circle',
        x: lx,
        z: lz,
        radius: 0.34,
        label: 'Street Lamp',
        height: 4.5,
        blocksProjectiles: false,
      });
    }

    // No-Parking & Stop signs around Serkin car park bays + perimeter shrubs
    for (const [sx, sz, yaw, kind] of [
      [-21.5, -23.0, 0.35, 'no_parking'],
      [18.5, -26.5, -0.35, 'no_parking'],
      [37.5, 14.5, -Math.PI / 2, 'stop'],
      [-28.5, 11.5, Math.PI / 2, 'stop'],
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
      [-17.2, -30.5, 1.0],
      [36.2, -16.5, 1.05],
      [41.5, -4.5, 1.1],
      [-31.2, 4.5, 1.0],
      [37.2, 28.0, 1.1],
    ] as [number, number, number][]) {
      const bush = createBushMesh(bs);
      bush.position.set(bx, 0, bz);
      this.root.add(bush);
    }

    // Pastizzi & Imqaret street stalls around Pjazza Anton Agius curbs
    for (const [sx, sz, rot, kind] of [
      [-16.5, -24.5, 0.55, 'pastizzi'],
      [6.5, -29.5, -0.31, 'imqaret'],
      [24.5, -16.5, -0.35, 'pastizzi'],
      [38.5, -1.5, -Math.PI / 2, 'imqaret'],
      [-29.5, -2.5, Math.PI / 2, 'imqaret'],
    ] as [number, number, number, 'pastizzi' | 'imqaret'][]) {
      const stall = createPastryStallMesh(kind);
      stall.group.position.set(sx, 0, sz);
      stall.group.rotation.y = rot;
      this.root.add(stall.group);
      this.animatedNpcs.push(stall.npc);
      const c = Math.abs(Math.cos(rot));
      const s = Math.abs(Math.sin(rot));
      const halfX = c * 1.45 + s * 0.88;
      const halfZ = s * 1.45 + c * 0.88;
      this.staticObstacles.push({
        kind: 'box',
        minX: sx - halfX,
        maxX: sx + halfX,
        minZ: sz - halfZ,
        maxZ: sz + halfZ,
        label: kind === 'pastizzi' ? 'Pastizzi Stall' : 'Imqaret Stall',
        height: 2.8,
        blocksProjectiles: true,
      });
    }
  }

  private buildPerimeterBarriersAndSurroundings(): void {
    // Galvanized metal barriers placed strictly along all 10 edges of Pjazza Anton Agius
    for (let i = 0; i < LOT_POLY.length; i++) {
      const a = LOT_POLY[i];
      const b = LOT_POLY[(i + 1) % LOT_POLY.length];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      const count = Math.max(1, Math.floor(len / 4.2));
      const ang = Math.atan2(dx, dz);
      for (let k = 0; k < count; k++) {
        // Keep Is-Serkin pedestrian entrance opening along NW/West gap clear visually
        const t = (k + 0.5) / count;
        const bx = a.x + dx * t;
        const bz = a.z + dz * t;
        const barrier = createPoliceBarrier(3.9);
        barrier.position.set(bx, 0, bz);
        barrier.rotation.y = ang + Math.PI / 2;
        this.root.add(barrier);
      }
    }

    // Parked Tallinja Bus on Triq tal-Muzew (East Ir-Rabat bus stop)
    const bus = createTallinjaBusMesh();
    bus.position.set(52, 0, -6);
    bus.rotation.y = Math.atan2(-12, -26);
    this.root.add(bus);

    // Howard Gardens (Gnien Howard) lush Mediterranean treeline on the East/NE side
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x5c8b44, roughness: 0.92 });
    const gardenPatch = new THREE.Mesh(new THREE.BoxGeometry(55, 0.25, 70), grassMat);
    gardenPatch.position.set(82, -0.22, -16);
    this.root.add(gardenPatch);
    for (let i = 0; i < 16; i++) {
      const gx = 60 + (i % 4) * 11 + ((i * 3) % 5);
      const gz = -44 + Math.floor(i / 4) * 16;
      const t = createTreeMesh(i % 2 === 0, 1.2 + (i % 3) * 0.2);
      t.position.set(gx, 0, gz);
      this.root.add(t);
    }

    // Surrounding Rabat limestone residential blocks along South (Triq il-Karrijiet / Triq Labini) & West
    const facades = [
      new THREE.MeshStandardMaterial({ map: getMalteseBuildingTexture('#21614c'), roughness: 0.85 }),
      new THREE.MeshStandardMaterial({ map: getMalteseBuildingTexture('#6e2c26'), roughness: 0.85 }),
      new THREE.MeshStandardMaterial({ map: getMalteseBuildingTexture('#274c73'), roughness: 0.85 }),
    ];
    const balconyPalette = [PALETTE.BALCONY_GREEN, PALETTE.TERRACOTTA, PALETTE.HARBOUR_BLUE];
    for (let i = 0; i < 8; i++) {
      const hx = -36 + i * 11;
      const hz = 24 + (hx + 36) * 0.31 + 14;
      const bh = 9 + (i % 3) * 2.5;
      if (i % 2 === 0) {
        const b = createMalteseBuilding({
          width: 10.2,
          height: bh,
          depth: 12,
          balconyColor: balconyPalette[i % 3],
        });
        b.group.position.set(hx, 0, hz);
        b.group.rotation.y = Math.PI - 0.31;
        this.root.add(b.group);
        this.nightWindowMats.push(...b.windowMats);
      } else {
        const bldg = new THREE.Mesh(new THREE.BoxGeometry(10.2, bh, 12), facades[i % 3]);
        bldg.position.set(hx, bh * 0.5, hz);
        bldg.rotation.y = -0.31;
        this.root.add(bldg);
      }
    }

    // Mdina fortified bastion skyline far to the North-East + St. Paul's Cathedral dome
    const bastionMat = new THREE.MeshStandardMaterial({ color: PALETTE.LIMESTONE, roughness: 0.9 });
    const bastion = new THREE.Mesh(new THREE.BoxGeometry(140, 16, 18), bastionMat);
    bastion.position.set(45, 7.5, -108);
    bastion.rotation.y = -0.38;
    const mdinaDome = new THREE.Mesh(
      new THREE.SphereGeometry(8.5, 18, 12),
      new THREE.MeshStandardMaterial({ color: PALETTE.TERRACOTTA, roughness: 0.65 })
    );
    mdinaDome.position.set(54, 18, -120);
    this.root.add(bastion, mdinaDome);

    // Outer distant Rabat townhouses & terraced limestone hills on West, North-West, East, and South edges
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2;
      const dist = 148 + (i % 3) * 22;
      const ox = Math.cos(angle) * dist;
      const oz = Math.sin(angle) * dist;
      const bh = 12 + (i % 4) * 3.5;
      const block = new THREE.Mesh(
        new THREE.BoxGeometry(24, bh, 18),
        i % 3 === 0 ? bastionMat : facades[i % 3]
      );
      block.position.set(ox, bh * 0.5 - 0.4, oz);
      block.rotation.y = -angle + Math.PI / 2;
      this.root.add(block);
    }
  }

  constrainPoint(x: number, z: number, radius: number, _zoneIndex: number): { x: number; z: number } {
    let cx = Math.max(LOT_BOUNDS.minX + radius, Math.min(LOT_BOUNDS.maxX - radius, x));
    let cz = Math.max(LOT_BOUNDS.minZ + radius, Math.min(LOT_BOUNDS.maxZ - radius, z));

    // Exact convex polygon inward half-plane projection (clockwise LOT_POLY)
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < LOT_POLY.length; i++) {
        const a = LOT_POLY[i];
        const b = LOT_POLY[(i + 1) % LOT_POLY.length];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz) || 1;
        // Inward normal for clockwise winding in XZ (+x right, +z down)
        const nx = -dz / len;
        const nz = dx / len;
        const dist = (cx - a.x) * nx + (cz - a.z) * nz;
        if (dist < radius) {
          const push = radius - dist;
          cx += nx * push;
          cz += nz * push;
        }
      }
    }
    return { x: cx, z: cz };
  }

  getZoneBounds(_zoneIndex: number): { minX: number; maxX: number; minZ: number; maxZ: number } {
    return LOT_BOUNDS;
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
    this.heroBus.position.set(-12, 0, -42);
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
    this.heroBus.position.set(-12, 0, -42);
  }

  startBusDeparture(): void {
    this.busDeparting = true;
    this.extractionPad.visible = false;
  }

  isBusReadyForBoarding(): boolean {
    return this.busReady && !this.busDeparting;
  }

  setNightMode(enabled: boolean): void {
    this.nightMode = enabled;
    this.nightMoonFill.intensity = enabled ? 0.48 : 0;

    for (const lamp of this.streetLamps) {
      lamp.setNightMode(enabled);
    }
    if (this.serkinCounterMat) {
      this.serkinCounterMat.emissiveIntensity = enabled ? 1.25 : 0.5;
    }
    for (const winMat of this.nightWindowMats) {
      winMat.emissive.setHex(enabled ? PALETTE.NIGHT_LAMP : 0x000000);
      winMat.emissiveIntensity = enabled ? 1.15 : 0;
    }
    for (const car of this.nightVehicleGroups) {
      const fn = car.userData.setNightMode as ((on: boolean) => void) | undefined;
      if (fn) fn(enabled);
    }
    if (!enabled) {
      updateHazardBlinkers(this.hazardMeshes, 0, false);
    }
  }

  getMinimapTransform(w: number, h: number): { toMx: (x: number) => number; toMz: (z: number) => number } {
    return {
      toMx: (x: number) => ((x + 52) / 106) * w,
      toMz: (z: number) => ((z + 44) / 86) * h,
    };
  }

  drawMinimap(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const { toMx, toMz } = this.getMinimapTransform(w, h);
    ctx.fillStyle = '#18242e';
    ctx.fillRect(0, 0, w, h);

    // Howard Gardens (East)
    ctx.fillStyle = '#204930';
    ctx.fillRect(toMx(46), toMz(-42), w - toMx(46), h);

    // Triq San Pawl (West street past Is-Serkin)
    ctx.strokeStyle = '#28313b';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(toMx(-58), toMz(28));
    ctx.lineTo(toMx(-21), toMz(-42));
    ctx.stroke();

    // True slanted Pjazza Anton Agius polygon
    ctx.fillStyle = '#3d4550';
    ctx.strokeStyle = '#8aa0b5';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(toMx(LOT_POLY[0].x), toMz(LOT_POLY[0].z));
    for (let i = 1; i < LOT_POLY.length; i++) {
      ctx.lineTo(toMx(LOT_POLY[i].x), toMz(LOT_POLY[i].z));
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Is-Serkin (Crystal Palace Bar) on West side of Triq San Pawl
    ctx.save();
    ctx.translate(toMx(-45), toMz(-16));
    ctx.rotate(-Math.atan2(35, 19));
    ctx.fillStyle = '#1e7844';
    ctx.fillRect(-7, -3.5, 14, 7);
    ctx.restore();

    // Parked car blips at true angled orientations
    ctx.fillStyle = '#a3b8cc';
    for (const c of this.carSpots) {
      ctx.save();
      ctx.translate(toMx(c.x), toMz(c.z));
      ctx.rotate(-c.rot);
      ctx.fillRect(-1.4, -2.5, 2.8, 5);
      ctx.restore();
    }

    if (this.busActive || this.busReady) {
      ctx.fillStyle = this.isBusReadyForBoarding() ? '#3ef29b' : '#f5c644';
      ctx.fillRect(toMx(this.extractionPos.x) - 4, toMz(this.extractionPos.z) - 2.5, 8, 5);
    }
  }

  update(dt: number): void {
    this.elapsed += dt;
    updateHazardBlinkers(this.hazardMeshes, this.elapsed, this.nightMode);
    for (const npc of this.animatedNpcs) {
      npc.rightArm.rotation.x = Math.sin(this.elapsed * 2.4 + npc.phase) * 0.2 - 0.15;
      npc.head.rotation.y = Math.sin(this.elapsed * 1.3 + npc.phase) * 0.24;
    }

    if (this.busActive && !this.busReady) {
      this.busProgress = Math.min(1, this.busProgress + dt * 0.45);
      const ease = 1 - Math.pow(1 - this.busProgress, 3);
      this.heroBus.position.set(-12 - 14 * ease, 0, -42 + 26 * ease);
      if (this.busProgress >= 1) {
        this.busReady = true;
        this.extractionPad.visible = true;
      }
    } else if (this.busDeparting) {
      const len = Math.hypot(-14, 26);
      this.heroBus.position.x += (-14 / len) * dt * 12;
      this.heroBus.position.z += (26 / len) * dt * 12;
    }

    if (this.extractionPad.visible) {
      const pulse = 1 + Math.sin(this.elapsed * 5.0) * 0.08;
      this.extractionRing.scale.set(pulse, pulse, 1);
    }
  }
}
