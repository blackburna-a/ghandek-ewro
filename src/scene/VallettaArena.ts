import * as THREE from 'three';
import type { ArenaObstacle, MapId } from '../types';
import { PALETTE } from '../data/artDirection';
import type { GameArena } from './ArenaTypes';
import {
  type AnimatedNpc,
  createBushMesh,
  createKioskWithCashier,
  createMalteseBuilding,
  createParkedCarMesh,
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
  getBastionStoneTexture,
  getBaySignTexture,
  getBurgerKingArcadeSignTexture,
  getLimestonePlazaTexture,
  getMalteseBuildingTexture,
  getParliamentFacadeTexture,
  getTarmacTexture,
  getTurnaroundBrickTexture,
} from '../utils/textures';

interface WaterDrop {
  mesh: THREE.Mesh;
  angle: number;
  t: number;
  speed: number;
  spread: number;
}

interface WaterRipple {
  mesh: THREE.Mesh;
  t: number;
  speed: number;
}

interface DynamicZoneGate {
  bus: THREE.Group;
  gateLeft: THREE.Group;
  gateRight: THREE.Group;
  opened: boolean;
  openProgress: number;
  baseBusX: number;
  colliders: ArenaObstacle[];
}

/**
 * Expanded Valletta & Floriana World:
 * - North: Republic Street & Burger King Valletta -> Royal Opera House -> Freedom Square & Parliament -> Walkable City Gate Bridge
 * - Center: Large Circular Triton Fountain Square (radius 44m) ringed with galvanized police metal barriers
 * - South: Curved Turnaround Loop & Flanking Stairs -> Elongated & Widened Bus Terminus Plaza with Kiosks & Chilling NPCs (Bay A4)
 */
export class VallettaArena implements GameArena {
  readonly mapId: MapId = 'valletta';
  readonly hasZones = true;
  readonly root = new THREE.Group();

  private readonly staticObstacles: ArenaObstacle[] = [];
  private readonly zoneGates: DynamicZoneGate[] = [];
  private readonly waterDrops: WaterDrop[] = [];
  private readonly waterRipples: WaterRipple[] = [];
  private readonly animatedNpcs: AnimatedNpc[] = [];
  private readonly lampBulbs: THREE.MeshStandardMaterial[] = [];
  private readonly lampPools: THREE.Mesh[] = [];
  private readonly nightWindowMats: THREE.MeshStandardMaterial[] = [];
  private readonly nightVehicleGroups: THREE.Group[] = [];
  private readonly hazardMeshes: THREE.Mesh[] = [];
  private readonly nightMoonFill = new THREE.AmbientLight(0x5274a8, 0);
  private nightMode = false;
  private ditchLampMat: THREE.MeshStandardMaterial | null = null;
  private flagMeshes: THREE.Mesh[] = [];
  private fountainWaterMat!: THREE.MeshStandardMaterial;

  private heroBus!: THREE.Group;
  private extractionPad!: THREE.Group;
  private extractionRing!: THREE.Mesh;

  private busActive = false;
  private busArrived = false;
  private busDeparting = false;
  private busProgress = 0;
  private activeZone = 0;
  private elapsed = 0;

  readonly plazaCenterX = 0;
  readonly plazaCenterZ = -14;
  readonly plazaRadius = 43.2;
  readonly extractionPos = new THREE.Vector3(0, 0, 112);
  readonly playerSpawnPos = new THREE.Vector3(0, 0, -5);

  constructor() {
    this.root.add(this.nightMoonFill);
    this.buildSurroundingGroundAndSea();
    this.buildCircularTritonPlaza();
    this.buildPoliceBarriersAroundPlaza();
    this.buildTritonFountain();
    this.buildNorthBridgeToBurgerKing();
    this.buildTurnaroundAndBusTerminus();
    this.buildZoneGates();
    this.buildSurroundingCityscape();
  }

  private buildSurroundingGroundAndSea(): void {
    const earthMat = new THREE.MeshStandardMaterial({ color: 0xcab895, roughness: 0.94 });

    // Split ground North & South of the Valletta Ditch (z = -73.8..-54.2) so the bridge canyon drops to full depth (-8.2m)!
    const northEarth = new THREE.Mesh(new THREE.PlaneGeometry(360, 260), earthMat);
    northEarth.rotation.x = -Math.PI / 2;
    northEarth.position.set(0, -1.25, -203.8);
    northEarth.receiveShadow = true;

    const southEarth = new THREE.Mesh(new THREE.PlaneGeometry(360, 320), earthMat);
    southEarth.rotation.x = -Math.PI / 2;
    southEarth.position.set(0, -1.25, 105.8);
    southEarth.receiveShadow = true;
    this.root.add(northEarth, southEarth);

    const seaMat = new THREE.MeshStandardMaterial({
      color: 0x1a86ad,
      roughness: 0.32,
      metalness: 0.14,
    });
    // Marsamxett Harbour (West) & Grand Harbour (East) framing the Valletta/Floriana peninsula
    const westHarbour = new THREE.Mesh(new THREE.PlaneGeometry(240, 620), seaMat);
    westHarbour.rotation.x = -Math.PI / 2;
    westHarbour.position.set(-295, -1.55, -20);
    const eastHarbour = new THREE.Mesh(new THREE.PlaneGeometry(240, 620), seaMat);
    eastHarbour.rotation.x = -Math.PI / 2;
    eastHarbour.position.set(295, -1.55, -20);

    const outerSea = new THREE.Mesh(new THREE.RingGeometry(195, 760, 56), seaMat);
    outerSea.rotation.x = -Math.PI / 2;
    outerSea.position.set(0, -1.65, -20);
    this.root.add(westHarbour, eastHarbour, outerSea);
  }

  private buildCircularTritonPlaza(): void {
    const plazaTex = getLimestonePlazaTexture();
    plazaTex.repeat.set(16, 16);
    const plazaMat = new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.85 });

    // Giant circular Triton Square slab (radius 44.2 around (0, -14))
    const circularPlaza = new THREE.Mesh(
      new THREE.CylinderGeometry(44.2, 44.5, 0.5, 64),
      plazaMat
    );
    circularPlaza.position.set(0, -0.25, -14);
    circularPlaza.receiveShadow = true;
    this.root.add(circularPlaza);

    // Subtle concentric decorative travertine curb ring
    const ringShape = new THREE.Shape();
    ringShape.absarc(0, 0, 44.2, 0, Math.PI * 2, false);
    const ringHole = new THREE.Path();
    ringHole.absarc(0, 0, 42.9, 0, Math.PI * 2, true);
    ringShape.holes.push(ringHole);
    const ringGeo = new THREE.ExtrudeGeometry(ringShape, { depth: 0.1, bevelEnabled: false, curveSegments: 56 });
    ringGeo.rotateX(-Math.PI / 2);
    const curb = new THREE.Mesh(ringGeo, new THREE.MeshStandardMaterial({ color: 0xd9c6a3, roughness: 0.85 }));
    curb.position.set(0, -0.02, -14);
    curb.receiveShadow = true;
    this.root.add(curb);

    // Benches arranged radially around the enlarged Triton Square
    const benchAngles = [0.55, 1.35, 2.05, 2.6, 3.68, 4.23, 4.93, 5.73];
    for (const a of benchAngles) {
      const r = 18.5;
      this.addSmoothBench(Math.cos(a) * r, -14 + Math.sin(a) * r, -a + Math.PI / 2);
    }

    // Mediterranean olive/ficus trees around outer plaza ring
    const treeAngles = [0.3, 1.0, 2.15, 2.85, 3.45, 4.15, 5.28, 5.98];
    for (const a of treeAngles) {
      const r = 33.5;
      this.addMediterraneanTree(Math.cos(a) * r, -14 + Math.sin(a) * r, true, 1.12, true);
    }

    // Classic Valletta red telephone box
    const redMat = new THREE.MeshStandardMaterial({ color: 0xc8242b, roughness: 0.45 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x93cbe0, roughness: 0.2 });
    const phoneBox = new THREE.Group();
    phoneBox.position.set(-22, 0, -34);
    const pbBody = new THREE.Mesh(new THREE.BoxGeometry(1.25, 3.0, 1.25), redMat);
    pbBody.position.y = 1.5;
    pbBody.castShadow = true;
    const pbGlass = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.8, 1.3), glassMat);
    pbGlass.position.y = 1.8;
    phoneBox.add(pbBody, pbGlass);
    this.root.add(phoneBox);
    this.staticObstacles.push({
      kind: 'box',
      minX: -22.7,
      maxX: -21.3,
      minZ: -34.7,
      maxZ: -33.3,
      label: 'Phone Box',
      height: 3.0,
      blocksProjectiles: true,
    });

    // Pastizzerija & Tallinja Kiosks on the spacious circular plaza flanks
    this.addKiosk(-26, 4, 5.8, 3.4, '#b6352d', '#f7edd4', 'Pastizzerija Il-Kjosk');
    this.addKiosk(26, 4, 5.6, 3.3, '#118a62', '#f7edd4', 'Tallinja Ticket Booth');

    // Triton Plaza street lamps
    for (const [lx, lz] of [
      [-15, -28],
      [15, -28],
      [-28, -14],
      [28, -14],
      [-15, 10],
      [15, 10],
    ] as [number, number][]) {
      const lamp = createStreetLampMesh();
      lamp.group.position.set(lx, 0, lz);
      this.root.add(lamp.group);
      this.lampBulbs.push(lamp.bulbMat);
      this.lampPools.push(lamp.lightPool);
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

    // Humorous Maltese signage at City Gate entrance and Terminus approach
    const gateSign = createRoadSign('TRITON SQUARE\nNO PARKERS ALLOWED', PALETTE.DANGER_RED);
    gateSign.position.set(8.8, 0, -52.2);
    gateSign.rotation.y = -0.25;
    this.root.add(gateSign);
    this.staticObstacles.push({
      kind: 'circle',
      x: 8.8,
      z: -52.2,
      radius: 0.45,
      label: 'Road Sign',
      height: 2.8,
      blocksProjectiles: false,
    });

    // Regulatory Maltese street signs near plaza terminus lanes & perimeter bushes
    for (const [sx, sz, yaw, kind] of [
      [-17.2, 26.5, 0.25, 'no_parking'],
      [17.2, 26.5, -0.25, 'stop'],
      [-31.5, -24.5, 0.65, 'no_parking'],
      [31.5, -24.5, -0.65, 'stop'],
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
      [-23.5, -26.5, 1.05],
      [23.5, -26.5, 1.05],
      [-35.5, 10.5, 1.1],
      [35.5, 10.5, 1.1],
      [-21.5, -45.5, 0.95],
      [21.5, -45.5, 0.95],
    ] as [number, number, number][]) {
      const bush = createBushMesh(bs);
      bush.position.set(bx, 0, bz);
      this.root.add(bush);
    }
  }

  private buildPoliceBarriersAroundPlaza(): void {
    // Ring the giant circular plaza (r = 43.2) with police metal barriers,
    // leaving open corridors at North Bridge (around angle -PI/2, x in [-6, 6])
    // and South Bus Terminus (around angle +PI/2, x in [-16, 16]).
    const segments = 68;
    const r = 43.3;
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const px = Math.cos(a) * r;
      const pz = -14 + Math.sin(a) * r;

      // North City Gate Bridge opening
      if (pz < -48 && Math.abs(px) < 6.2) continue;
      // South Bus Turnaround opening
      if (pz > 22 && Math.abs(px) < 17.5) continue;

      const barrier = this.createPoliceBarrier(3.8);
      barrier.position.set(px, 0, pz);
      barrier.rotation.y = -a + Math.PI / 2;
      this.root.add(barrier);
    }
  }

  private buildTritonFountain(): void {
    const fx = 0;
    const fz = -14;
    const fountain = new THREE.Group();
    fountain.position.set(fx, 0, fz);

    const travertineMat = new THREE.MeshStandardMaterial({ color: 0xe8d7b6, roughness: 0.8 });
    const stepMat = new THREE.MeshStandardMaterial({ color: 0xdcc59b, roughness: 0.84 });
    const poolFloorMat = new THREE.MeshStandardMaterial({ color: 0x1e6b73, roughness: 0.7 });
    const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x456657, roughness: 0.42, metalness: 0.52 });

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(5.85, 6.15, 0.34, 48), stepMat);
    plinth.position.y = 0.17;
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    fountain.add(plinth);

    const rimShape = new THREE.Shape();
    rimShape.absarc(0, 0, 5.18, 0, Math.PI * 2, false);
    const rimHole = new THREE.Path();
    rimHole.absarc(0, 0, 4.54, 0, Math.PI * 2, true);
    rimShape.holes.push(rimHole);

    const wallGeo = new THREE.ExtrudeGeometry(rimShape, {
      depth: 0.92,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.05,
      bevelSegments: 2,
      curveSegments: 48,
    });
    wallGeo.rotateX(-Math.PI / 2);
    const basinWall = new THREE.Mesh(wallGeo, travertineMat);
    basinWall.position.y = 0.32;
    basinWall.castShadow = true;
    basinWall.receiveShadow = true;
    fountain.add(basinWall);

    const poolFloor = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 0.14, 40), poolFloorMat);
    poolFloor.position.y = 0.4;
    fountain.add(poolFloor);

    this.fountainWaterMat = new THREE.MeshStandardMaterial({
      color: 0x2ec7cf,
      emissive: 0x0b525c,
      emissiveIntensity: 0.45,
      roughness: 0.16,
      metalness: 0.15,
      transparent: true,
      opacity: 0.86,
    });
    const waterDisc = new THREE.Mesh(new THREE.CircleGeometry(4.55, 48), this.fountainWaterMat);
    waterDisc.rotation.x = -Math.PI / 2;
    waterDisc.position.y = 0.98;
    fountain.add(waterDisc);

    for (let i = 0; i < 3; i++) {
      const rMesh = new THREE.Mesh(
        new THREE.RingGeometry(0.85, 1.0, 32),
        new THREE.MeshBasicMaterial({ color: 0xbef9ff, transparent: true, opacity: 0.55, depthWrite: false })
      );
      rMesh.rotation.x = -Math.PI / 2;
      rMesh.position.y = 1.0;
      fountain.add(rMesh);
      this.waterRipples.push({ mesh: rMesh, t: i / 3, speed: 0.42 });
    }

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.85, 1.45, 24), stepMat);
    pedestal.position.y = 1.15;
    pedestal.castShadow = true;
    fountain.add(pedestal);

    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2 + 0.35;
      const triton = new THREE.Group();
      triton.position.set(Math.cos(ang) * 0.92, 1.85, Math.sin(ang) * 0.92);
      triton.rotation.y = -ang + Math.PI / 2;

      const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.72, 12), bronzeMat);
      tail.position.y = 0.34;
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.48, 6, 12), bronzeMat);
      torso.position.y = 0.98;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), bronzeMat);
      head.position.y = 1.54;
      const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.78, 8), bronzeMat);
      armL.position.set(-0.26, 1.54, 0.08);
      armL.rotation.z = 0.16;
      const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.78, 8), bronzeMat);
      armR.position.set(0.26, 1.54, 0.08);
      armR.rotation.z = -0.16;

      triton.add(tail, torso, head, armL, armR);
      fountain.add(triton);
    }

    const dishPoints = [
      new THREE.Vector2(0.05, 0),
      new THREE.Vector2(0.75, 0.12),
      new THREE.Vector2(1.85, 0.38),
      new THREE.Vector2(2.35, 0.56),
      new THREE.Vector2(2.15, 0.62),
      new THREE.Vector2(0.25, 0.44),
      new THREE.Vector2(0.05, 0.48),
    ];
    const dish = new THREE.Mesh(new THREE.LatheGeometry(dishPoints, 28), bronzeMat);
    dish.position.y = 3.72;
    dish.castShadow = true;
    fountain.add(dish);

    const dropGeo = new THREE.SphereGeometry(0.11, 8, 8);
    const dropMat = new THREE.MeshBasicMaterial({ color: 0xc2f8ff, transparent: true, opacity: 0.8 });
    for (let i = 0; i < 24; i++) {
      const mesh = new THREE.Mesh(dropGeo, dropMat);
      fountain.add(mesh);
      this.waterDrops.push({
        mesh,
        angle: (i / 24) * Math.PI * 2,
        t: (i % 8) / 8,
        speed: 0.78 + (i % 3) * 0.1,
        spread: 2.25 + (i % 4) * 0.25,
      });
    }

    this.root.add(fountain);
    this.staticObstacles.push(
      {
        kind: 'circle',
        x: fx,
        z: fz,
        radius: 5.75,
        label: 'Triton Fountain Rim',
        height: 0.95,
        blocksProjectiles: false,
      },
      {
        kind: 'circle',
        x: fx,
        z: fz,
        radius: 2.55,
        label: 'Triton Fountain Core',
        height: 4.3,
        blocksProjectiles: true,
      }
    );
  }

  /**
   * Walkable North Valletta Entry matching Valletta Street View layout:
   * City Gate Bridge (over Valletta Ditch) + twin tall steel masts & sloped bastions
   * -> Twin Grand Staircases (with poster kiosk) -> Freedom Square, Parliament House (East cantilevered),
   * Arched Colonnade & Burger King Valletta (West), Royal Opera House Ruins (East)
   * -> Republic Street continuation sealed at the end by Malta Police barriers.
   */
  private buildNorthBridgeToBurgerKing(): void {
    const plazaMat = new THREE.MeshStandardMaterial({ map: getLimestonePlazaTexture(), roughness: 0.85 });
    const bastionMat = new THREE.MeshStandardMaterial({ map: getBastionStoneTexture(), color: 0xeddcb8, roughness: 0.86 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xe6d2aa, roughness: 0.8 });
    const stepMat = new THREE.MeshStandardMaterial({ color: 0xd9c6a3, roughness: 0.85 });
    const ditchMat = new THREE.MeshStandardMaterial({ color: 0x5c6648, roughness: 0.95 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xc2cbd4, metalness: 0.68, roughness: 0.3 });
    const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x2b343e, metalness: 0.55, roughness: 0.45 });
    const greenFacade = new THREE.MeshStandardMaterial({ map: getMalteseBuildingTexture('#21614c'), roughness: 0.82 });
    const maroonFacade = new THREE.MeshStandardMaterial({ map: getMalteseBuildingTexture('#6e2c26'), roughness: 0.82 });
    const parliamentMat = new THREE.MeshStandardMaterial({ map: getParliamentFacadeTexture(), roughness: 0.78 });

    // Deep Valletta Ditch (Il-Foss) canyon beneath the bridge (floor at y = -8.2)
    const ditch = new THREE.Mesh(new THREE.BoxGeometry(270, 0.5, 22), ditchMat);
    ditch.position.set(0, -8.2, -64);
    ditch.receiveShadow = true;
    this.root.add(ditch);

    // Retaining canyon walls lining the South (Triton side) and North (Valletta bastion side) edges down to -8.2m
    const southRetainL = new THREE.Mesh(new THREE.BoxGeometry(128, 8.2, 1.4), bastionMat);
    southRetainL.position.set(-70.5, -4.1, -54.4);
    const southRetainR = new THREE.Mesh(new THREE.BoxGeometry(128, 8.2, 1.4), bastionMat);
    southRetainR.position.set(70.5, -4.1, -54.4);
    const northRetainL = new THREE.Mesh(new THREE.BoxGeometry(128, 8.2, 1.4), bastionMat);
    northRetainL.position.set(-70.5, -4.1, -73.4);
    const northRetainR = new THREE.Mesh(new THREE.BoxGeometry(128, 8.2, 1.4), bastionMat);
    northRetainR.position.set(70.5, -4.1, -73.4);
    this.root.add(southRetainL, southRetainR, northRetainL, northRetainR);

    // Sculpted stone bridge piers & deep arch support structure down to ditch floor
    for (const px of [-5.5, 5.5]) {
      for (const pz of [-57.5, -64.0, -70.5]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(1.4, 8.0, 2.2), bastionMat);
        pier.position.set(px, -4.15, pz);
        pier.castShadow = true;
        pier.receiveShadow = true;
        this.root.add(pier);
      }
      const girder = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.35, 21), bastionMat);
      girder.position.set(px, -0.95, -64);
      this.root.add(girder);
    }

    // Ġnien il-Foss — Small Sunken Valletta Ditch Garden underneath & flanking the bridge (y = -8.0)
    const gardenLawnMat = new THREE.MeshStandardMaterial({ color: 0x528836, roughness: 0.9 });
    const gardenPathMat = new THREE.MeshStandardMaterial({ color: 0xe0cfab, roughness: 0.85 });
    const gardenWaterMat = new THREE.MeshStandardMaterial({ color: 0x32c8c2, emissive: 0x0b525c, emissiveIntensity: 0.35, roughness: 0.22 });
    const flowerColors = [0xd6487e, 0xe86b42, 0xf2be38, 0xb84fd6];

    const centerLawn = new THREE.Mesh(new THREE.BoxGeometry(148, 0.16, 15.2), gardenLawnMat);
    centerLawn.position.set(0, -7.9, -64);
    centerLawn.receiveShadow = true;
    const walkway = new THREE.Mesh(new THREE.BoxGeometry(140, 0.2, 3.2), gardenPathMat);
    walkway.position.set(0, -7.86, -64);
    walkway.receiveShadow = true;
    this.root.add(centerLawn, walkway);

    // Twin sunken garden ornamental stone planters/ponds flanking right under/beside the bridge
    for (const side of [-1, 1]) {
      const fx = side * 14.5;
      const curb = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.55, 24), gardenPathMat);
      curb.position.set(fx, -7.6, -64);
      const pond = new THREE.Mesh(new THREE.CircleGeometry(2.65, 24), gardenWaterMat);
      pond.rotation.x = -Math.PI / 2;
      pond.position.set(fx, -7.31, -64);
      this.root.add(curb, pond);

      // Garden cross footpaths & benches
      const crossPath = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.22, 14.5), gardenPathMat);
      crossPath.position.set(side * 24, -7.85, -64);
      this.root.add(crossPath);
    }

    // Colorful oleander/bougainvillea flower beds & miniature warm ditch lamps under the bridge
    const shrubGeo = new THREE.IcosahedronGeometry(0.65, 1);
    this.ditchLampMat = new THREE.MeshStandardMaterial({
      color: 0xffe48d,
      emissive: PALETTE.NIGHT_LAMP,
      emissiveIntensity: 0.25,
      roughness: 0.3,
    });
    for (let gx = -56; gx <= 56; gx += 6.5) {
      if (Math.abs(Math.abs(gx) - 14.5) < 3.6) continue;
      for (const gz of [-68.8, -59.2]) {
        const bushMat = new THREE.MeshStandardMaterial({
          color: flowerColors[Math.abs(Math.round(gx + gz)) % flowerColors.length],
          roughness: 0.78,
        });
        const bush = new THREE.Mesh(shrubGeo, bushMat);
        bush.position.set(gx, -7.35, gz);
        bush.scale.set(1.2, 0.85, 1.2);
        this.root.add(bush);
      }
      if (Math.abs(gx) > 8 && Math.abs(Math.round(gx)) % 2 === 0) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.2, 8), darkSteelMat);
        post.position.set(gx, -6.7, -61.8);
        const globe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), this.ditchLampMat);
        globe.position.set(gx, -5.55, -61.8);
        this.root.add(post, globe);
      }
    }

    // Trees rising from the sunken garden up toward bridge deck level
    for (const [tx, tz, sc] of [
      [-10.2, -68.2, 1.35],
      [10.2, -59.8, 1.35],
      [-21.5, -60.2, 1.45],
      [21.5, -67.8, 1.45],
      [-32.0, -67.6, 1.5],
      [32.0, -60.4, 1.5],
      [-44.0, -61.5, 1.45],
      [44.0, -66.5, 1.45],
      [-58.0, -64.0, 1.55],
      [58.0, -64.0, 1.55],
    ] as [number, number, number][]) {
      this.addMediterraneanTree(tx, tz, false, sc, false, -7.9);
    }

    // Outer Valletta Bastions flanking City Gate (with wide sloped breach around x in [-16, +16])
    const leftBastion = new THREE.Mesh(new THREE.BoxGeometry(108, 12.2, 12), bastionMat);
    leftBastion.position.set(-68, 5.1, -67);
    leftBastion.castShadow = true;
    leftBastion.receiveShadow = true;
    const rightBastion = new THREE.Mesh(new THREE.BoxGeometry(108, 12.2, 12), bastionMat);
    rightBastion.position.set(68, 5.1, -67);
    rightBastion.castShadow = true;
    rightBastion.receiveShadow = true;
    this.root.add(leftBastion, rightBastion);

    // Inward-sloping Renzo Piano City Gate bastion wings (matching photo 4)
    for (const side of [-1, 1]) {
      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, -1.0);
      wingShape.lineTo(10.5, -1.0);
      wingShape.lineTo(10.5, 11.4);
      wingShape.lineTo(2.4, 11.4);
      wingShape.closePath();

      const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 7.4, bevelEnabled: false });
      const wing = new THREE.Mesh(wingGeo, bastionMat);
      wing.scale.x = -side;
      wing.position.set(side * 16.5, 0, -73.8);
      wing.castShadow = true;
      wing.receiveShadow = true;
      this.root.add(wing);

      // Iconic towering slender silver masts with angled V-strut tripod braces on inner bastion faces
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.22, 24, 10), steelMat);
      mast.position.set(side * 6.8, 12.0, -70.6);
      mast.castShadow = true;
      this.root.add(mast);

      for (const braceZ of [-71.8, -69.4]) {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 4.4, 8), steelMat);
        strut.position.set(side * 8.1, 6.2, braceZ);
        strut.rotation.z = side * 0.62;
        strut.rotation.x = braceZ < -70.6 ? -0.22 : 0.22;
        this.root.add(strut);
      }
    }

    // Historic building with dark-green gallariji peeking over left City Gate bastion wing
    const westGateHouse = new THREE.Mesh(new THREE.BoxGeometry(12, 8.5, 8.5), greenFacade);
    westGateHouse.position.set(-20.5, 13.5, -70);
    westGateHouse.castShadow = true;
    this.root.add(westGateHouse);

    // Walkable Renzo Piano City Gate Bridge (x in [-6.3, 6.3], z in [-54, -74])
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.65, 22), trimMat);
    bridgeDeck.position.set(0, -0.32, -64);
    bridgeDeck.receiveShadow = true;
    this.root.add(bridgeDeck);

    // Bridge low sloped parapets & brushed steel rails (matching photos 3 & 4)
    for (const sx of [-5.95, 5.95]) {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.05, 20.5), trimMat);
      parapet.position.set(sx, 0.52, -64);
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 20.5), steelMat);
      topRail.position.set(sx, 1.08, -64);
      this.root.add(parapet, topRail);
    }
    for (const bx of [-4.2, 4.2]) {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.9, 10), darkSteelMat);
      bollard.position.set(bx, 0.45, -55.4);
      this.root.add(bollard);
    }

    // Maltese Flagpole on Parliament promenade & animated flag
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 13.0, 10), steelMat);
    pole.position.set(16.2, 6.5, -88);
    this.root.add(pole);
    const flagW = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.15, 0.08), new THREE.MeshStandardMaterial({ color: 0xf8f8f8 }));
    flagW.position.set(15.55, 12.1, -88);
    const flagR = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.15, 0.08), new THREE.MeshStandardMaterial({ color: 0xcf232b }));
    flagR.position.set(14.45, 12.1, -88);
    this.root.add(flagW, flagR);
    this.flagMeshes.push(flagW, flagR);

    // Freedom Square & Republic Street paved ground up to z = -125, plus visual continuation to -174
    const northSquare = new THREE.Mesh(new THREE.BoxGeometry(40, 0.5, 102), plazaMat);
    northSquare.position.set(0, -0.25, -123.5);
    northSquare.receiveShadow = true;
    this.root.add(northSquare);

    // Twin Monumental Grand Staircases flanking Freedom Square entrance (z = -74.5..-81.5)
    for (const side of [-1, 1]) {
      const stepsCount = 12;
      for (let i = 0; i < stepsCount; i++) {
        const sx = side * (17.2 + i * 1.45);
        const sy = 0.25 + i * 0.48;
        const step = new THREE.Mesh(new THREE.BoxGeometry(1.55, sy * 2, 7.2), stepMat);
        step.position.set(sx, sy * 0.5, -78.0);
        step.receiveShadow = true;
        this.root.add(step);
      }

      // Police metal barriers across the foot of each Grand Staircase
      const stairBarA = this.createPoliceBarrier(3.8);
      stairBarA.position.set(side * 16.6, 0, -76.2);
      stairBarA.rotation.y = Math.PI / 2;
      const stairBarB = this.createPoliceBarrier(3.8);
      stairBarB.position.set(side * 16.6, 0, -79.8);
      stairBarB.rotation.y = Math.PI / 2;
      this.root.add(stairBarA, stairBarB);
    }

    // Sloped limestone retaining wall + upper gallariji along north edge of West Staircase (photo 1)
    const westRetaining = new THREE.Mesh(new THREE.BoxGeometry(20, 8.2, 2.2), trimMat);
    westRetaining.position.set(-26, 4.1, -82.4);
    westRetaining.castShadow = true;
    const westUpper = new THREE.Mesh(new THREE.BoxGeometry(20, 7.5, 8.5), greenFacade);
    westUpper.position.set(-26, 11.4, -85.8);
    this.root.add(westRetaining, westUpper);

    // Poster kiosk box at foot of West Staircase (photo 1)
    const kioskBox = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.3, 1.4), darkSteelMat);
    kioskBox.position.set(-14.2, 1.15, -77.6);
    kioskBox.castShadow = true;
    const kioskPoster = new THREE.Mesh(
      new THREE.BoxGeometry(1.44, 1.75, 1.1),
      new THREE.MeshStandardMaterial({ color: 0xb9372a, roughness: 0.55 })
    );
    kioskPoster.position.set(-14.2, 1.2, -77.6);
    this.root.add(kioskBox, kioskPoster);
    this.staticObstacles.push({
      kind: 'box',
      minX: -15.0,
      maxX: -13.4,
      minZ: -78.4,
      maxZ: -76.8,
      label: 'Poster Kiosk',
      height: 2.3,
      blocksProjectiles: true,
    });

    // Vertical dark-grey steel slot pillars along East Staircase south bastion face (photo 2)
    for (let sx = 18; sx <= 30; sx += 4.2) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 11.5, 0.55), darkSteelMat);
      pillar.position.set(sx, 5.75, -73.8);
      this.root.add(pillar);
    }

    // MALTA PARLIAMENT HOUSE (East side: x = +16.6..+32, z = -79..-102) matching photos 2, 5 & 6
    for (const pz of [-84.5, -96.5]) {
      const upperBlock = new THREE.Mesh(new THREE.BoxGeometry(15, 10.6, 11.2), parliamentMat);
      upperBlock.position.set(24.0, 9.5, pz);
      upperBlock.castShadow = true;
      upperBlock.receiveShadow = true;
      this.root.add(upperBlock);

      // Recessed ground glass lobby under the cantilevered overhang
      const lobbyMat = new THREE.MeshStandardMaterial({
        color: 0x1a2630,
        emissive: 0x000000,
        emissiveIntensity: 0,
        roughness: 0.35,
      });
      this.nightWindowMats.push(lobbyMat);
      const lobby = new THREE.Mesh(new THREE.BoxGeometry(10, 4.2, 9.8), lobbyMat);
      lobby.position.set(26.5, 2.1, pz);
      this.root.add(lobby);

      // Angled V-stilts supporting the overhang
      for (const sz of [pz - 3.6, pz + 3.6]) {
        const legA = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 4.5, 8), darkSteelMat);
        legA.position.set(19.2, 2.1, sz);
        legA.rotation.x = 0.18;
        const legB = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 4.5, 8), darkSteelMat);
        legB.position.set(19.2, 2.1, sz);
        legB.rotation.x = -0.18;
        this.root.add(legA, legB);
      }
    }

    // ROYAL OPERA HOUSE RUINS (Pjazza Teatru Rjal: East side, z = -105..-122) matching photo 6
    const operaPlinth = new THREE.Mesh(new THREE.BoxGeometry(13.5, 1.5, 16.5), trimMat);
    operaPlinth.position.set(24.2, 0.75, -113.5);
    operaPlinth.receiveShadow = true;
    this.root.add(operaPlinth);

    const colSpecs: [number, number, number][] = [
      [18.8, -106.8, 7.2],
      [18.8, -110.2, 8.6],
      [18.8, -113.6, 9.2],
      [18.8, -117.0, 8.0],
      [22.4, -108.4, 7.6],
      [22.4, -113.6, 8.8],
      [22.4, -118.8, 6.8],
    ];
    for (const [cx, cz, ch] of colSpecs) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.7, 1.3), trimMat);
      base.position.set(cx, 1.85, cz);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, ch, 14), trimMat);
      col.position.set(cx, 2.2 + ch * 0.5, cz);
      col.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.55, 1.28), trimMat);
      cap.position.set(cx, 2.2 + ch + 0.25, cz);
      this.root.add(base, col, cap);
    }
    const operaBack = new THREE.Mesh(new THREE.BoxGeometry(12, 13.5, 18), maroonFacade);
    operaBack.position.set(34.5, 6.75, -113.5);
    this.root.add(operaBack);

    // WEST ARCHED COLONNADE (City Gate Arcade) & BURGER KING VALLETTA (z = -84..-124) matching photo 8
    const archSpan = 4.6;
    const archShape = new THREE.Shape();
    archShape.moveTo(0, 0);
    archShape.lineTo(0, 5.4);
    archShape.lineTo(archSpan, 5.4);
    archShape.lineTo(archSpan, 0);
    archShape.lineTo(archSpan - 0.85, 0);
    archShape.lineTo(archSpan - 0.85, 3.0);
    archShape.absarc(archSpan * 0.5, 3.0, archSpan * 0.5 - 0.85, 0, Math.PI, false);
    archShape.lineTo(0.85, 0);
    archShape.closePath();

    const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: 1.15, bevelEnabled: false, curveSegments: 16 });
    archGeo.rotateY(Math.PI / 2); // face East along Republic St (x = -17.8)

    for (let az = -84; az >= -121; az -= archSpan) {
      const archMesh = new THREE.Mesh(archGeo, trimMat);
      archMesh.position.set(-18.2, 0, az);
      archMesh.castShadow = true;
      archMesh.receiveShadow = true;
      this.root.add(archMesh);
    }

    // Upper historic Maltese stories & green gallariji crowning the West Arched Colonnade
    const westUpperBody = new THREE.Mesh(new THREE.BoxGeometry(11, 8.8, 42), greenFacade);
    westUpperBody.position.set(-22.5, 9.8, -104);
    westUpperBody.castShadow = true;
    this.root.add(westUpperBody);

    // Recessed shaded arcade shopfront wall & floor (x = -18..-24.5, z = -83..-125)
    const arcadeFloor = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.45, 43), plazaMat);
    arcadeFloor.position.set(-21.0, -0.22, -104.5);
    const arcadeWall = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 5.4, 43),
      new THREE.MeshStandardMaterial({ color: 0x1b2026, roughness: 0.7 })
    );
    arcadeWall.position.set(-23.8, 2.7, -104.5);
    this.root.add(arcadeFloor, arcadeWall);

    // BURGER KING VALLETTA inside the northern arcade arches (z = -110..-122, facing East!)
    const bkSignMat = new THREE.MeshBasicMaterial({ map: getBurgerKingArcadeSignTexture() });
    const bkBacklitSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 2.0, 8.8),
      bkSignMat
    );
    bkBacklitSign.position.set(-19.1, 3.05, -116.0);
    const bkDoorGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 2.4, 5.6),
      new THREE.MeshStandardMaterial({ color: 0xffe49c, emissive: 0xe08d28, emissiveIntensity: 0.72 })
    );
    bkDoorGlow.position.set(-22.8, 1.35, -116.0);
    this.root.add(bkBacklitSign, bkDoorGlow);

    // Sidewalk A-frame Burger King menu board + outdoor arcade café tables (photo 8)
    const aFrame = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.35, 0.75), darkSteelMat);
    aFrame.position.set(-16.1, 0.68, -113.8);
    aFrame.castShadow = true;
    const aFrameFace = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.55, 0.78), bkSignMat);
    aFrameFace.position.set(-16.1, 0.92, -113.8);
    this.root.add(aFrame, aFrameFace);
    for (const tz of [-114.6, -117.4, -120.2]) {
      const table = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.08, 12), darkSteelMat);
      table.position.set(-19.5, 0.76, tz);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.18, 0.76, 8), darkSteelMat);
      leg.position.set(-19.5, 0.38, tz);
      this.root.add(table, leg);
    }

    // Lush Freedom Square greenery planter partway along West sidewalk (photo 5)
    this.addMediterraneanTree(-14.6, -95.0, true, 1.12, true);

    // Visual continuation of Republic Street north past the barriers (z = -125..-172)
    const balconyPalette = [PALETTE.BALCONY_GREEN, PALETTE.TERRACOTTA, PALETTE.HARBOUR_BLUE];
    for (let idx = 0, sz = -130; sz >= -170; sz -= 13, idx++) {
      const bLeft = createMalteseBuilding({
        width: 12,
        height: 12 + (idx % 3) * 2,
        depth: 12,
        balconyColor: balconyPalette[idx % 3],
        hasSign: idx === 0,
        signTitle: 'PASTIZZI & KAFE',
        signColor: '#32665A',
      });
      bLeft.group.position.set(-23.5, 0, sz);
      bLeft.group.rotation.y = Math.PI / 2;
      this.root.add(bLeft.group);
      this.nightWindowMats.push(...bLeft.windowMats);

      const bRight = createMalteseBuilding({
        width: 12,
        height: 12 + ((idx + 1) % 3) * 2,
        depth: 12,
        balconyColor: balconyPalette[(idx + 1) % 3],
      });
      bRight.group.position.set(23.5, 0, sz);
      bRight.group.rotation.y = -Math.PI / 2;
      this.root.add(bRight.group);
      this.nightWindowMats.push(...bRight.windowMats);
    }

    // Freedom Square street lamps
    for (const [lx, lz] of [
      [-14.5, -88],
      [14.5, -88],
      [-14.5, -108],
      [14.5, -108],
    ] as [number, number][]) {
      const lamp = createStreetLampMesh();
      lamp.group.position.set(lx, 0, lz);
      this.root.add(lamp.group);
      this.lampBulbs.push(lamp.bulbMat);
      this.lampPools.push(lamp.lightPool);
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
    // Red Maltese festa/street banner overhead in distance along Republic St (photo 6)
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(28, 1.35, 0.15),
      new THREE.MeshStandardMaterial({ color: 0xb52929, roughness: 0.7 })
    );
    banner.position.set(0, 8.8, -140);
    this.root.add(banner);

    // Northern Malta Police Metal Barriers sealing Republic Street right at Burger King (z = -124.0)
    for (let bx = -14.4; bx <= 14.4; bx += 4.1) {
      const bar = this.createPoliceBarrier(3.9);
      bar.position.set(bx, 0, -124.0);
      this.root.add(bar);
    }
  }

  private buildTurnaroundAndBusTerminus(): void {
    const plazaMat = new THREE.MeshStandardMaterial({ map: getLimestonePlazaTexture(), roughness: 0.85 });
    const tarmacMat = new THREE.MeshStandardMaterial({ map: getTarmacTexture(), roughness: 0.9 });

    // Elongated & Widened Flanking Promenades along Turnaround & Bus Terminus (z = 26..136)
    const eastWalk = new THREE.Mesh(new THREE.BoxGeometry(18, 0.48, 118), plazaMat);
    eastWalk.position.set(20.5, -0.24, 82);
    eastWalk.receiveShadow = true;
    const westWalk = new THREE.Mesh(new THREE.BoxGeometry(18, 0.48, 118), plazaMat);
    westWalk.position.set(-20.5, -0.24, 82);
    westWalk.receiveShadow = true;
    this.root.add(eastWalk, westWalk);

    // Widened Bus Terminus tarmac corridor (width 29m, elongated past z = 138)
    const busRoad = new THREE.Mesh(new THREE.BoxGeometry(29.0, 0.36, 122), tarmacMat);
    busRoad.position.set(0, -0.21, 96);
    busRoad.receiveShadow = true;
    this.root.add(busRoad);

    // Central raised pedestrian island & landscaped median along the middle of the elongated Terminus
    const medianCurb = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.32, 34), plazaMat);
    medianCurb.position.set(0, 0.14, 82);
    medianCurb.receiveShadow = true;
    this.root.add(medianCurb);
    this.addMediterraneanTree(0, 70, true, 1.05, true);
    this.addMediterraneanTree(0, 94, true, 1.05, true);
    this.addSmoothBench(0, 82, 0);

    // Turnaround Loop centered at (0, 42) south of the enlarged circular plaza
    const loopDisc = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 14.5, 0.36, 48), tarmacMat);
    loopDisc.position.set(0, -0.2, 42);
    loopDisc.receiveShadow = true;
    this.root.add(loopDisc);

    const brickMat = new THREE.MeshStandardMaterial({ map: getTurnaroundBrickTexture(), roughness: 0.88 });
    const centerIsland = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.35, 0.18, 36), brickMat);
    centerIsland.position.set(0, 0.04, 42);
    centerIsland.receiveShadow = true;
    this.root.add(centerIsland);

    // Flanking stone staircases + silver guardrails
    this.addStaircaseFlank(-17.5, 30, 48);
    this.addStaircaseFlank(17.5, 30, 48);

    // Bay canopies flanking the widened terminus (x = ±14.8, z = 64..122)
    this.addCantileveredBayCanopy(-14.6, 70, 26, true, 'B2', false);
    this.addCantileveredBayCanopy(14.6, 70, 26, false, 'A2', false);
    this.addCantileveredBayCanopy(-14.6, 108, 28, true, 'B4', false);
    this.addCantileveredBayCanopy(14.6, 108, 28, false, 'A4', true);

    // Terminus Kiosks with NPC cashiers inside & NPC commuters chilling/ordering at café tables!
    const kioskSpecs: { x: number; z: number; rotY: number; a: string; b: string; title: string; shirt: number }[] = [
      { x: -16.2, z: 62, rotY: Math.PI / 2, a: '#b6352d', b: '#f7edd4', title: 'PASTIZZERIJA', shirt: 0xffe4b5 },
      { x: 16.2, z: 64, rotY: -Math.PI / 2, a: '#118a62', b: '#f7edd4', title: 'KINNIE BAR', shirt: 0x52c43e },
      { x: -16.2, z: 92, rotY: Math.PI / 2, a: '#1b498a', b: '#ffd94a', title: 'FTIRA CORNER', shirt: 0x57d4ff },
      { x: 16.2, z: 96, rotY: -Math.PI / 2, a: '#c45b18', b: '#f7edd4', title: 'TAL-LINJA INFO', shirt: 0xffffff },
    ];
    for (const ks of kioskSpecs) {
      const kObj = createKioskWithCashier(5.4, 3.2, ks.a, ks.b, ks.title, ks.shirt);
      kObj.group.position.set(ks.x, 0, ks.z);
      kObj.group.rotation.y = ks.rotY;
      this.root.add(kObj.group);
      this.animatedNpcs.push(...kObj.npcs);
      this.staticObstacles.push({
        kind: 'box',
        minX: ks.x - 1.9,
        maxX: ks.x + 1.9,
        minZ: ks.z - 2.9,
        maxZ: ks.z + 2.9,
        label: ks.title,
        height: 3.6,
        blocksProjectiles: true,
      });

      // Ordering customer standing right outside the service window + nearby chilling NPCs
      const dir = ks.x < 0 ? 1 : -1;
      const customer = createSimpleNpcMesh(ks.x < 0 ? 0x2a76d2 : 0xd46f24, 0x2c323b, true);
      customer.group.position.set(ks.x + dir * 2.55, 0, ks.z + 0.5);
      customer.group.rotation.y = ks.rotY + Math.PI;
      this.root.add(customer.group);
      this.animatedNpcs.push(customer);

      const friend = createSimpleNpcMesh(ks.x < 0 ? 0x9b3db8 : 0x268f4c, 0x3b3832, false);
      friend.group.position.set(ks.x + dir * 2.8, 0, ks.z - 1.2);
      friend.group.rotation.y = ks.rotY + Math.PI * 0.85;
      this.root.add(friend.group);
      this.animatedNpcs.push(friend);

      // Street lamp next to each kiosk
      const lamp = createStreetLampMesh();
      const lx = ks.x + dir * 2.1;
      const lz = ks.z - 4.2;
      lamp.group.position.set(lx, 0, lz);
      this.root.add(lamp.group);
      this.lampBulbs.push(lamp.bulbMat);
      this.lampPools.push(lamp.lightPool);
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

    const terminusSign = createRoadSign('ROUTE 82 • BAY A4\nLAST BUS: FORSI', PALETTE.BALCONY_GREEN);
    terminusSign.position.set(-13.5, 0, 102);
    terminusSign.rotation.y = Math.PI / 2;
    this.root.add(terminusSign);
    this.staticObstacles.push({
      kind: 'circle',
      x: -13.5,
      z: 102,
      radius: 0.42,
      label: 'Bus Bay Sign',
      height: 2.8,
      blocksProjectiles: false,
    });

    // Extra NPCs chilling near Triton benches & Turnaround loop
    for (const [nx, nz, shirt, ry] of [
      [-11.5, -18, 0x18886e, 0.6],
      [12.2, -16, 0xb8375a, -0.7],
      [-5.2, 42, 0x2a76d2, 0.2],
      [5.4, 43, 0xd46f24, -0.4],
    ] as [number, number, number, number][]) {
      const npc = createSimpleNpcMesh(shirt, 0x2d343e, true);
      npc.group.position.set(nx, 0, nz);
      npc.group.rotation.y = ry;
      this.root.add(npc.group);
      this.animatedNpcs.push(npc);
    }

    // Parked Tallinja buses along turnaround loop & elongated terminus bays
    const loopBusLeft = this.createTallinjaBusMesh(false);
    loopBusLeft.position.set(-10.2, 0, 42);
    loopBusLeft.rotation.y = 0.22;
    this.root.add(loopBusLeft);
    this.staticObstacles.push({
      kind: 'box',
      minX: -12.0,
      maxX: -8.3,
      minZ: 37.7,
      maxZ: 46.3,
      label: 'Tallinja Bus',
      height: 3.3,
      blocksProjectiles: true,
    });

    const loopBusRight = this.createTallinjaBusMesh(false);
    loopBusRight.position.set(10.2, 0, 43);
    loopBusRight.rotation.y = -0.32;
    this.root.add(loopBusRight);
    this.staticObstacles.push({
      kind: 'box',
      minX: 8.3,
      maxX: 12.0,
      minZ: 38.5,
      maxZ: 47.3,
      label: 'Tallinja Bus',
      height: 3.3,
      blocksProjectiles: true,
    });

    const bayBusL = this.createTallinjaBusMesh(false);
    bayBusL.position.set(-9.4, 0, 74);
    this.root.add(bayBusL);
    this.staticObstacles.push({
      kind: 'box',
      minX: -11.0,
      maxX: -7.8,
      minZ: 69.2,
      maxZ: 78.6,
      label: 'Tallinja Bay Bus',
      height: 3.3,
      blocksProjectiles: true,
    });

    const bayBusR = this.createTallinjaBusMesh(false);
    bayBusR.position.set(9.4, 0, 82);
    this.root.add(bayBusR);
    this.staticObstacles.push({
      kind: 'box',
      minX: 7.8,
      maxX: 11.0,
      minZ: 77.2,
      maxZ: 86.6,
      label: 'Tallinja Bay Bus',
      height: 3.3,
      blocksProjectiles: true,
    });

    // Southern exit blocker Tallinja buses + police barriers at z = 126
    const endBlockL = this.createTallinjaBusMesh(false);
    endBlockL.position.set(-7.5, 0, 128);
    endBlockL.rotation.y = Math.PI / 2 - 0.1;
    const endBlockR = this.createTallinjaBusMesh(false);
    endBlockR.position.set(7.5, 0, 128);
    endBlockR.rotation.y = -Math.PI / 2 + 0.1;
    this.root.add(endBlockL, endBlockR);
    this.staticObstacles.push({
      kind: 'box',
      minX: -14.5,
      maxX: 14.5,
      minZ: 125.6,
      maxZ: 130.5,
      label: 'Terminus Buses',
      height: 3.3,
      blocksProjectiles: true,
    });

    for (let bx = -13; bx <= 13; bx += 4.3) {
      const bar = createPoliceBarrier(4.0);
      bar.position.set(bx, 0, 125.2);
      this.root.add(bar);
    }

    for (const [bx, bz, ry] of [
      [-6.5, 138, 0.05],
      [6.8, 140, 0.08],
      [0.2, 146, 0],
    ] as [number, number, number][]) {
      const b = this.createTallinjaBusMesh(false);
      b.position.set(bx, 0, bz);
      b.rotation.y = ry;
      this.root.add(b);
    }

    // Hero Route 82 (Paola / MCAST) Tallinja bus
    this.heroBus = this.createTallinjaBusMesh(true);
    this.heroBus.position.set(5.4, 0, 148);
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

  private buildZoneGates(): void {
    const gateSpecs = [
      { z: 30.2, busX: 0 },
      { z: 54.0, busX: 0 },
    ];

    for (const spec of gateSpecs) {
      const bus = this.createTallinjaBusMesh(false);
      bus.position.set(spec.busX, 0, spec.z);
      bus.rotation.y = Math.PI / 2;
      this.root.add(bus);

      const gateLeft = this.createPoliceBarrier(12);
      gateLeft.position.set(-14.5, 0, spec.z);
      const gateRight = this.createPoliceBarrier(12);
      gateRight.position.set(14.5, 0, spec.z);
      this.root.add(gateLeft, gateRight);

      this.zoneGates.push({
        bus,
        gateLeft,
        gateRight,
        opened: false,
        openProgress: 0,
        baseBusX: spec.busX,
        colliders: [
          {
            kind: 'box',
            minX: -28,
            maxX: 28,
            minZ: spec.z - 1.6,
            maxZ: spec.z + 1.6,
            label: 'Zone Gate',
            height: 3.3,
            blocksProjectiles: true,
          },
        ],
      });
    }
  }

  private buildSurroundingCityscape(): void {
    const bastionMat = new THREE.MeshStandardMaterial({ map: getBastionStoneTexture(), color: 0xf2e1be, roughness: 0.86 });
    const lawnMat = new THREE.MeshStandardMaterial({ color: 0x678f3c, roughness: 0.92 });
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x454c54, roughness: 0.88 });
    const tarmacMat = new THREE.MeshStandardMaterial({ map: getTarmacTexture(), roughness: 0.9 });
    const facadeTeal = new THREE.MeshStandardMaterial({ map: getMalteseBuildingTexture('#21614c'), roughness: 0.82 });
    const facadeMaroon = new THREE.MeshStandardMaterial({ map: getMalteseBuildingTexture('#6e2c26'), roughness: 0.82 });
    const facadeBlue = new THREE.MeshStandardMaterial({ map: getMalteseBuildingTexture('#274c73'), roughness: 0.82 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe6d2aa, roughness: 0.84 });
    const facades = [facadeTeal, facadeMaroon, facadeBlue];

    // Outer bus lane ring outside Triton Square barriers (strictly West -> South -> East crescent, clearing north ditch)
    const busRingShape = new THREE.Shape();
    busRingShape.absarc(0, 0, 59.5, Math.PI - 0.28, Math.PI * 2 + 0.28, false);
    busRingShape.absarc(0, 0, 44.8, Math.PI * 2 + 0.28, Math.PI - 0.28, true);
    const busRingGeo = new THREE.ExtrudeGeometry(busRingShape, { depth: 0.16, bevelEnabled: false, curveSegments: 48 });
    busRingGeo.rotateX(-Math.PI / 2);
    const busRing = new THREE.Mesh(busRingGeo, tarmacMat);
    busRing.position.set(0, -0.34, -14);
    busRing.receiveShadow = true;
    this.root.add(busRing);

    // Tallinja Buses & Cantilevered Bay Canopies parked behind the Triton Square police barriers
    const outerBusSpecs: { angle: number; r: number; canopy?: string }[] = [
      { angle: -0.05, r: 51.5, canopy: 'A1' },
      { angle: 0.22, r: 52.0, canopy: 'A2' },
      { angle: 0.48, r: 51.2 },
      { angle: 0.72, r: 52.5, canopy: 'A3' },
      { angle: 1.0, r: 51.5 },
      { angle: 2.15, r: 51.8, canopy: 'C1' },
      { angle: 2.42, r: 52.2 },
      { angle: 2.68, r: 51.4, canopy: 'C2' },
      { angle: 2.94, r: 52.0, canopy: 'C3' },
      { angle: 3.18, r: 51.5 },
      { angle: 3.44, r: 52.2, canopy: 'C4' },
    ];
    for (const sp of outerBusSpecs) {
      const bx = Math.cos(sp.angle) * sp.r;
      const bz = -14 + Math.sin(sp.angle) * sp.r;
      const bus = this.createTallinjaBusMesh(false);
      bus.position.set(bx, 0, bz);
      bus.rotation.y = -sp.angle;
      this.root.add(bus);

      if (sp.canopy) {
        const cx = Math.cos(sp.angle) * (sp.r - 3.6);
        const cz = -14 + Math.sin(sp.angle) * (sp.r - 3.6);
        this.addCantileveredBayCanopy(cx, cz, 12, Math.cos(sp.angle) < 0, sp.canopy, false);
      }
    }

    // Lush Mediterranean trees behind the police barriers & bus ring (r = 49..67)
    for (let i = 0; i < 28; i++) {
      const a = 0.08 + (i / 27) * (Math.PI * 2 - 0.16);
      const tr = 49 + (i % 3) * 6.5;
      const tx = Math.cos(a) * tr;
      const tz = -14 + Math.sin(a) * tr;
      if (tz < -44 && Math.abs(tx) < 20) continue; // keep ditch/bridge open
      if (tz > 22 && Math.abs(tx) < 26) continue; // keep turnaround/terminus open
      if (tz > -34 && tz < 12 && Math.abs(tx) > 46 && Math.abs(tx) < 57) continue; // skip bus lanes
      this.addMediterraneanTree(tx, tz, false, 1.25 + (i % 3) * 0.16, false);
    }

    // Hotel Phoenicia Malta & Floriana limestone palazzi ringing behind the trees & buses (r = 68..84)
    const phoenicia = new THREE.Mesh(new THREE.BoxGeometry(20, 16, 36), stoneMat);
    phoenicia.position.set(-72, 8.0, -24);
    phoenicia.castShadow = true;
    const phoeniciaWing = new THREE.Mesh(new THREE.BoxGeometry(18, 12, 14), facadeTeal);
    phoeniciaWing.position.set(-70, 6.0, 2);
    this.root.add(phoenicia, phoeniciaWing);

    for (let i = 0; i < 16; i++) {
      const a = -0.18 + (i / 15) * (Math.PI + 0.36);
      const br = 74 + (i % 2) * 8;
      const px = Math.cos(a) * br;
      const pz = -14 + Math.sin(a) * br;
      if (pz > 28 && Math.abs(px) < 34) continue;
      if (Math.hypot(px + 72, pz + 24) < 20) continue;
      const bh = 14 + (i % 4) * 3.5;
      const palazzo = new THREE.Mesh(new THREE.BoxGeometry(17, bh, 16), facades[i % 3]);
      palazzo.position.set(px, bh * 0.5, pz);
      palazzo.rotation.y = -a + Math.PI / 2;
      this.root.add(palazzo);
    }

    // East Valletta Bastion wall strictly flanking the elongated Sunken Bus Terminus (z = 51..155)
    const eastBastion = new THREE.Mesh(new THREE.BoxGeometry(28, 14.5, 104), bastionMat);
    eastBastion.position.set(42, 7.2, 103);
    eastBastion.castShadow = true;
    eastBastion.receiveShadow = true;
    this.root.add(eastBastion);

    for (let i = 0; i < 6; i++) {
      const bh = 13 + (i % 3) * 4;
      const b = new THREE.Mesh(new THREE.BoxGeometry(16, bh, 15), facades[i % 3]);
      b.position.set(66 + (i % 2) * 8, bh * 0.5 + 8, 52 + i * 18);
      this.root.add(b);
    }

    // West Floriana retaining wall (z = 51..155), lawn (x <= -54), & upper viaduct
    const westWall = new THREE.Mesh(new THREE.BoxGeometry(4.5, 8.5, 104), bastionMat);
    westWall.position.set(-29, 4.2, 103);
    this.root.add(westWall);

    const westLawn = new THREE.Mesh(new THREE.BoxGeometry(36, 1.2, 160), lawnMat);
    westLawn.position.set(-72, 0.2, 30);
    westLawn.receiveShadow = true;
    this.root.add(westLawn);

    for (let tz = -35; tz <= 105; tz += 18) {
      this.addMediterraneanTree(-60 - (tz % 4), tz, false, 1.35, false);
    }

    const viaduct = new THREE.Mesh(new THREE.BoxGeometry(24, 9.2, 95), bastionMat);
    viaduct.position.set(-68, 4.6, 85);
    this.root.add(viaduct);
    const viaductDeck = new THREE.Mesh(new THREE.BoxGeometry(22, 0.3, 92), roadMat);
    viaductDeck.position.set(-68, 9.3, 85);
    this.root.add(viaductDeck);

    // Far North Valletta skyline & dense Old Town blocks filling zoomed-out North East & West quarters
    for (let nx = -112; nx <= 112; nx += 18) {
      const bh = 16 + (Math.abs(nx) % 4) * 3;
      const b = new THREE.Mesh(new THREE.BoxGeometry(16, bh, 16), facades[Math.abs(nx) % 3]);
      b.position.set(nx, bh * 0.5, -182);
      this.root.add(b);
    }

    // Valletta East & West Old Town Grid (z = -84..-204, flanking Freedom Square & Republic St)
    for (const side of [-1, 1]) {
      for (let gx = 42; gx <= 118; gx += 19) {
        for (let gz = -86; gz >= -168; gz -= 20) {
          if (gx < 46 && gz > -126) continue; // keep Parliament & Arcade silhouettes clean
          const bh = 12 + ((gx + Math.abs(gz)) % 4) * 2.5;
          const townBldg = new THREE.Mesh(
            new THREE.BoxGeometry(16, bh, 16),
            facades[((gx + Math.abs(gz)) / 3 | 0) % 3]
          );
          townBldg.position.set(side * gx, bh * 0.5, gz);
          this.root.add(townBldg);
        }
      }
      // Sea bastion walls framing Valletta Peninsula against Grand Harbour & Marsamxett
      const harbourBastion = new THREE.Mesh(new THREE.BoxGeometry(14, 11.5, 165), bastionMat);
      harbourBastion.position.set(side * 134, 4.8, -135);
      this.root.add(harbourBastion);
    }

    // Valletta Carmelites & St. Paul's iconic Church Domes on West Valletta skyline
    const northDome = new THREE.Mesh(
      new THREE.SphereGeometry(5.8, 18, 12),
      new THREE.MeshStandardMaterial({ color: 0xb8523d, roughness: 0.62 })
    );
    northDome.position.set(-64, 19.5, -124);
    const northSpire = new THREE.Mesh(new THREE.ConeGeometry(2.2, 11, 10), stoneMat);
    northSpire.position.set(-82, 22, -136);
    this.root.add(northDome, northSpire);

    // Floriana Town, Il-Mall Gardens, Circular Granaries (Il-Fosos) & Harbour Edges filling zoomed-out views
    const mallLawn = new THREE.Mesh(new THREE.BoxGeometry(36, 0.6, 130), lawnMat);
    mallLawn.position.set(-88, -0.8, 35);
    mallLawn.receiveShadow = true;
    const eastLawn = new THREE.Mesh(new THREE.BoxGeometry(46, 0.6, 135), lawnMat);
    eastLawn.position.set(92, -0.8, 35);
    eastLawn.receiveShadow = true;
    this.root.add(mallLawn, eastLawn);

    for (let z = -34; z <= 120; z += 18) {
      this.addMediterraneanTree(-88 + ((z % 3) - 1) * 6, z, false, 1.45, false);
      this.addMediterraneanTree(84 + ((z % 3) - 1) * 6, z, false, 1.45, false);
    }

    // Outer Floriana Limestone Palazzi (x = -118..118, z = -36..170)
    for (let fz = -38; fz <= 145; fz += 21) {
      for (const fx of [-114, 114]) {
        const bh = 13 + (Math.abs(fz) % 4) * 3;
        const block = new THREE.Mesh(new THREE.BoxGeometry(18, bh, 17), facades[Math.abs(fz + fx) % 3]);
        block.position.set(fx, bh * 0.5, fz);
        this.root.add(block);
      }
    }

    // Il-Fosos (Malta's famous circular stone Granaries plaza) in front of St. Publius Church
    const granariesPlaza = new THREE.Mesh(new THREE.BoxGeometry(118, 0.5, 42), stoneMat);
    granariesPlaza.position.set(0, -1.0, 162);
    granariesPlaza.receiveShadow = true;
    this.root.add(granariesPlaza);
    const granaryGeo = new THREE.CylinderGeometry(1.5, 1.65, 0.35, 14);
    for (const gx of [-50, -40, -30, 30, 40, 50]) {
      for (const gz of [152, 164]) {
        const cap = new THREE.Mesh(granaryGeo, bastionMat);
        cap.position.set(gx, -0.65, gz);
        this.root.add(cap);
      }
    }

    // Far South Floriana skyline & St. Publius Church dome + spires
    for (let sx = -96; sx <= 96; sx += 17) {
      const bh = 13 + (Math.abs(sx) % 4) * 3;
      const b = new THREE.Mesh(new THREE.BoxGeometry(15, bh, 15), facades[Math.abs(sx) % 3]);
      b.position.set(sx, bh * 0.5, 188);
      this.root.add(b);
    }
    const churchBody = new THREE.Mesh(new THREE.BoxGeometry(18, 16, 16), stoneMat);
    churchBody.position.set(6, 8, 194);
    const churchDome = new THREE.Mesh(
      new THREE.SphereGeometry(5.5, 18, 12),
      new THREE.MeshStandardMaterial({ color: 0xb8523d, roughness: 0.65 })
    );
    churchDome.position.set(6, 18, 194);
    const spireL = new THREE.Mesh(new THREE.ConeGeometry(2.0, 9, 8), stoneMat);
    spireL.position.set(-2, 20, 188);
    const spireR = new THREE.Mesh(new THREE.ConeGeometry(2.0, 9, 8), stoneMat);
    spireR.position.set(14, 20, 188);
    this.root.add(churchBody, churchDome, spireL, spireR);

    // Moored boats & ferries visible in Grand Harbour (East) & Marsamxett Harbour (West) when zoomed out
    const boatBlueMat = new THREE.MeshStandardMaterial({ color: 0x165aa6, roughness: 0.55 });
    const boatWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf7f9fb, roughness: 0.5 });
    for (const [bx, bz, isWhite] of [
      [-156, -80, true],
      [-164, -20, false],
      [-152, 48, true],
      [158, -95, false],
      [168, -30, true],
      [154, 42, true],
      [162, 105, false],
    ] as [number, number, boolean][]) {
      const boat = new THREE.Mesh(
        new THREE.CapsuleGeometry(1.4, 5.2, 6, 10),
        isWhite ? boatWhiteMat : boatBlueMat
      );
      boat.rotation.x = Math.PI / 2;
      boat.position.set(bx, -1.25, bz);
      this.root.add(boat);
    }

    // Parked Maltese taxis & patrol cars outside the Triton Square perimeter with night headlights/hazards
    for (const [cx, cz, ry, col, variant, hl, haz] of [
      [-48, 22, 0.35, 0xf4f6f8, 'car_taxi', true, true],
      [48, 24, -0.35, 0xf4f6f8, 'car_taxi', true, false],
      [-20, 48, 0.1, PALETTE.HARBOUR_BLUE, 'car_sedan', false, true],
      [20, 50, -0.12, PALETTE.TERRACOTTA, 'car_van', true, false],
    ] as [number, number, number, number, 'car_taxi' | 'car_sedan' | 'car_van', boolean, boolean][]) {
      const car = createParkedCarMesh(col, {
        variant,
        hasHeadlights: hl,
        hasHazards: haz,
        nightMode: this.nightMode,
      });
      car.position.set(cx, 0, cz);
      car.rotation.y = ry;
      this.root.add(car);
      this.nightVehicleGroups.push(car);
      if (Array.isArray(car.userData.hazardMeshes)) {
        this.hazardMeshes.push(...(car.userData.hazardMeshes as THREE.Mesh[]));
      }
    }

    // Distant Three Cities (East across Grand Harbour) & Sliema/Gzira (West across Marsamxett) horizon silhouettes
    for (let z = -160; z <= 160; z += 28) {
      const hEast = 16 + (Math.abs(z) % 5) * 3;
      const eastRidge = new THREE.Mesh(
        new THREE.BoxGeometry(26, hEast, 22),
        z % 56 === 0 ? bastionMat : facades[Math.abs(z) % 3]
      );
      eastRidge.position.set(365, hEast * 0.5 - 2, z);
      const hWest = 18 + (Math.abs(z + 14) % 4) * 3.5;
      const westRidge = new THREE.Mesh(
        new THREE.BoxGeometry(28, hWest, 22),
        facades[Math.abs(z + 7) % 3]
      );
      westRidge.position.set(-365, hWest * 0.5 - 2, z);
      this.root.add(eastRidge, westRidge);
    }

    // Distant North & South horizon hills/skyline caps so wide camera angles never hit void
    for (let x = -180; x <= 180; x += 28) {
      const farN = new THREE.Mesh(new THREE.BoxGeometry(24, 18 + (Math.abs(x) % 4) * 3, 20), bastionMat);
      farN.position.set(x, 7, -238);
      const farS = new THREE.Mesh(new THREE.BoxGeometry(24, 16 + (Math.abs(x) % 3) * 3, 20), stoneMat);
      farS.position.set(x, 6, 232);
      this.root.add(farN, farS);
    }
  }

  private addSmoothBench(x: number, z: number, rotY: number): void {
    const mat = new THREE.MeshStandardMaterial({ color: 0xe3cfab, roughness: 0.82 });
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.26, 0.92), mat);
    seat.position.y = 0.52;
    seat.castShadow = true;
    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.44, 12), mat);
    legL.position.set(-1.1, 0.22, 0);
    const legR = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.44, 12), mat);
    legR.position.set(1.1, 0.22, 0);
    g.add(seat, legL, legR);
    this.root.add(g);

    const halfW = Math.abs(Math.cos(rotY)) * 1.6 + Math.abs(Math.sin(rotY)) * 0.48;
    const halfD = Math.abs(Math.sin(rotY)) * 1.6 + Math.abs(Math.cos(rotY)) * 0.48;
    this.staticObstacles.push({
      kind: 'box',
      minX: x - halfW,
      maxX: x + halfW,
      minZ: z - halfD,
      maxZ: z + halfD,
      label: 'Bench',
      height: 0.65,
      blocksProjectiles: false,
    });
  }

  private addMediterraneanTree(x: number, z: number, withPlanter = true, scale = 1.0, collider = true, y = 0): void {
    const g = createTreeMesh(withPlanter, scale);
    g.position.set(x, y, z);
    this.root.add(g);
    if (collider) {
      this.staticObstacles.push({
        kind: 'circle',
        x,
        z,
        radius: 1.35 * scale,
        label: 'Tree',
        height: withPlanter ? 0.72 : 3.2,
        blocksProjectiles: false,
      });
    }
  }

  private addKiosk(x: number, z: number, w: number, d: number, stripeA: string, stripeB: string, label: string): void {
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xefe1c4, roughness: 0.8 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x3b2f28, roughness: 0.75 });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xffd578,
      emissive: 0xd68920,
      emissiveIntensity: 0.45,
      roughness: 0.45,
    });
    const awningMat = new THREE.MeshStandardMaterial({ map: getAwningTexture(stripeA, stripeB), roughness: 0.78 });

    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, 3.0, d), wallMat);
    body.position.y = 1.5;
    body.castShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.3, d + 0.35), trimMat);
    roof.position.y = 3.12;
    const counter = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 1.05, d + 0.08), glowMat);
    counter.position.y = 1.65;
    const awning = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.22, 1.55), awningMat);
    awning.position.set(0, 2.45, d * 0.5 + 0.65);
    awning.rotation.x = 0.24;
    awning.castShadow = true;
    g.add(body, roof, counter, awning);
    this.root.add(g);

    this.staticObstacles.push({
      kind: 'box',
      minX: x - w * 0.5 - 0.1,
      maxX: x + w * 0.5 + 0.1,
      minZ: z - d * 0.5 - 0.1,
      maxZ: z + d * 0.5 + 0.2,
      label,
      height: 3.1,
      blocksProjectiles: true,
    });
  }

  private addStaircaseFlank(x: number, zStart: number, zEnd: number): void {
    const stepMat = new THREE.MeshStandardMaterial({ color: 0xd9c6a3, roughness: 0.85 });
    const steps = 8;
    const len = zEnd - zStart;
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      const step = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, len / steps + 0.1), stepMat);
      step.position.set(x, 0.9 - t * 0.9, zStart + t * len);
      step.receiveShadow = true;
      this.root.add(step);
    }
  }

  private createTallinjaBusMesh(isHero = false): THREE.Group {
    return createTallinjaBusMesh(isHero);
  }

  private createPoliceBarrier(length = 2.6): THREE.Group {
    return createPoliceBarrier(length);
  }

  private addCantileveredBayCanopy(x: number, z: number, length: number, faceEast: boolean, bayLabel: string, highlight = false): void {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x3f4c58, metalness: 0.55, roughness: 0.4 });
    const roofMat = new THREE.MeshStandardMaterial({ color: highlight ? 0x4fd1b5 : 0xe9eef2, roughness: 0.5 });
    const signMat = new THREE.MeshBasicMaterial({ map: getBaySignTexture(bayLabel, highlight) });

    const dir = faceEast ? 1 : -1;
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, length), roofMat);
    roof.position.set(dir * 0.9, 3.25, 0);
    roof.rotation.z = dir * -0.09;
    roof.castShadow = true;
    g.add(roof);

    const posts = Math.max(3, Math.round(length / 7));
    for (let i = 0; i < posts; i++) {
      const pz = -length * 0.45 + (i / (posts - 1)) * (length * 0.9);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 3.2, 8), frameMat);
      post.position.set(-dir * 0.4, 1.6, pz);
      g.add(post);
    }

    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.0, 1.5), signMat);
    sign.position.set(dir * 1.4, 2.8, 0);
    g.add(sign);
    this.root.add(g);
  }

  /**
   * Constrains movement cleanly inside the union of:
   * - Republic St & Freedom Square up to Burger King / Police barriers (z in [-123.0, -73.5], x in [-16.2, 16.2])
   * - Walkable City Gate Bridge (z in [-73.5, -54], x in [-5.4, 5.4])
   * - Enlarged Circular Triton Square (r = 43.2 around (0, -14))
   * - South Turnaround Loop (zone >= 1, z in [24, 54], x in [-19.5, 19.5])
   * - Sunken Bus Terminus Canyon (zone >= 2, z in [52, 81], x in [-10.5, 10.5])
   */
  constrainPoint(x: number, z: number, radius: number, zoneIndex: number): { x: number; z: number } {
    let rx = x;
    let rz = Math.max(-123.0 + radius, z);

    const maxSouth = zoneIndex === 0 ? 29.0 : zoneIndex === 1 ? 52.8 : 124.2;
    rz = Math.min(maxSouth - radius, rz);

    if (rz <= -73.5) {
      rx = Math.max(-16.2 + radius, Math.min(16.2 - radius, rx));
    } else if (rz < -54.0) {
      rx = Math.max(-5.4 + radius, Math.min(5.4 - radius, rx));
    } else if (rz <= 27.5) {
      const inNorthEntry = rz < -48 && Math.abs(rx) < 5.4;
      const inSouthExit = zoneIndex >= 1 && rz > 22 && Math.abs(rx) < 16.0;
      if (!inNorthEntry && !inSouthExit) {
        const dx = rx - this.plazaCenterX;
        const dz = rz - this.plazaCenterZ;
        const dist = Math.hypot(dx, dz);
        const maxR = this.plazaRadius - radius;
        if (dist > maxR && dist > 0.001) {
          rx = this.plazaCenterX + (dx / dist) * maxR;
          rz = this.plazaCenterZ + (dz / dist) * maxR;
        }
      }
    } else if (rz <= 53.5) {
      rx = Math.max(-19.5 + radius, Math.min(19.5 - radius, rx));
    } else {
      rx = Math.max(-13.8 + radius, Math.min(13.8 - radius, rx));
    }

    return { x: rx, z: rz };
  }

  setZone(zoneIndex: number, immediate = false): void {
    this.activeZone = zoneIndex;
    for (let i = 0; i < this.zoneGates.length; i++) {
      if (i < zoneIndex) {
        const gate = this.zoneGates[i];
        gate.opened = true;
        if (immediate) {
          gate.openProgress = 1;
          gate.bus.visible = false;
          gate.gateLeft.position.y = -1.4;
          gate.gateRight.position.y = -1.4;
        }
      }
    }
  }

  resetBusState(): void {
    this.busActive = false;
    this.busArrived = false;
    this.busDeparting = false;
    this.busProgress = 0;
    this.heroBus.visible = false;
    this.heroBus.position.set(5.4, 0, 148);
    this.extractionPad.visible = false;

    for (const gate of this.zoneGates) {
      gate.opened = false;
      gate.openProgress = 0;
      gate.bus.visible = true;
      gate.bus.position.x = gate.baseBusX;
      gate.gateLeft.position.y = 0;
      gate.gateRight.position.y = 0;
    }
  }

  /**
   * Used when entering Endless Mode so previously unlocked areas stay WIDE OPEN!
   */
  prepareForEndless(): void {
    this.busActive = false;
    this.busArrived = false;
    this.busDeparting = false;
    this.busProgress = 0;
    this.heroBus.visible = false;
    this.extractionPad.visible = false;
    this.activeZone = 2;
    for (const gate of this.zoneGates) {
      gate.opened = true;
      gate.openProgress = 1;
      gate.bus.visible = false;
      gate.gateLeft.position.y = -1.4;
      gate.gateRight.position.y = -1.4;
    }
  }

  triggerExtractionBus(): void {
    this.busActive = true;
    this.busArrived = false;
    this.busDeparting = false;
    this.busProgress = 0;
    this.heroBus.visible = true;
    this.heroBus.position.set(5.4, 0, 148);
  }

  startBusDeparture(): void {
    this.busDeparting = true;
    this.extractionPad.visible = false;
  }

  isBusReadyForBoarding(): boolean {
    return this.busArrived && !this.busDeparting;
  }

  setNightMode(enabled: boolean): void {
    this.nightMode = enabled;
    this.nightMoonFill.intensity = enabled ? 0.48 : 0;

    for (const bulb of this.lampBulbs) {
      bulb.emissiveIntensity = enabled ? 2.6 : 0.15;
    }
    for (const pool of this.lampPools) {
      pool.visible = enabled;
    }
    if (this.ditchLampMat) {
      this.ditchLampMat.emissiveIntensity = enabled ? 2.2 : 0.25;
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

  getZoneBounds(zoneIndex: number): { minX: number; maxX: number; minZ: number; maxZ: number } {
    const zMax = zoneIndex === 0 ? 29.0 : zoneIndex === 1 ? 52.8 : 124.2;
    return {
      minX: -43.0,
      maxX: 43.0,
      minZ: -123.0,
      maxZ: zMax,
    };
  }

  getObstacles(zoneIndex = this.activeZone): readonly ArenaObstacle[] {
    const activeGateObstacles: ArenaObstacle[] = [];
    for (let i = 0; i < this.zoneGates.length; i++) {
      if (i >= zoneIndex && !this.zoneGates[i].opened) {
        activeGateObstacles.push(...this.zoneGates[i].colliders);
      }
    }
    return [...this.staticObstacles, ...activeGateObstacles];
  }

  getZoneIndex(): number {
    return this.activeZone;
  }

  getMinimapTransform(w: number, h: number): { toMx: (x: number) => number; toMz: (z: number) => number } {
    return {
      toMx: (x: number) => ((x + 48) / 96) * w,
      toMz: (z: number) => ((z + 128) / 260) * h,
    };
  }

  drawMinimap(ctx: CanvasRenderingContext2D, w: number, h: number, zoneIndex: number): void {
    const { toMx, toMz } = this.getMinimapTransform(w, h);
    ctx.fillStyle = '#152a3f';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#a89572';
    ctx.fillRect(toMx(-17), toMz(-124), toMx(17) - toMx(-17), toMz(-73) - toMz(-124));
    ctx.fillStyle = '#dfd0b0';
    ctx.fillRect(toMx(17.5), toMz(-122), toMx(28) - toMx(17.5), toMz(-79) - toMz(-122));
    ctx.fillStyle = '#e05024';
    ctx.fillRect(toMx(-22), toMz(-122), toMx(-17) - toMx(-22), toMz(-109) - toMz(-122));

    ctx.fillStyle = '#cab898';
    ctx.fillRect(toMx(-6), toMz(-74), toMx(6) - toMx(-6), toMz(-54) - toMz(-74));

    ctx.fillStyle = '#c4b18d';
    ctx.beginPath();
    ctx.arc(toMx(0), toMz(-14), (43.5 / 96) * w, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2d343d';
    ctx.beginPath();
    ctx.arc(toMx(0), toMz(42), (14.5 / 96) * w, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(toMx(-14.5), toMz(48), toMx(14.5) - toMx(-14.5), toMz(126) - toMz(48));

    ctx.fillStyle = '#9b5862';
    ctx.beginPath();
    ctx.arc(toMx(0), toMz(42), (4.2 / 96) * w, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#36c7ca';
    ctx.beginPath();
    ctx.arc(toMx(0), toMz(-14), (5.8 / 96) * w, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = this.isBusReadyForBoarding() ? '#3ef29b' : '#f5c644';
    ctx.fillRect(toMx(-4), toMz(110), 10, 4);

    if (zoneIndex < 2) {
      const gateZ = zoneIndex === 0 ? 30.2 : 54.0;
      ctx.strokeStyle = '#52c43e';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(toMx(-24), toMz(gateZ));
      ctx.lineTo(toMx(24), toMz(gateZ));
      ctx.stroke();
    }
  }

  update(dt: number): void {
    this.elapsed += dt;
    updateHazardBlinkers(this.hazardMeshes, this.elapsed, this.nightMode);

    for (const npc of this.animatedNpcs) {
      npc.rightArm.rotation.x = Math.sin(this.elapsed * 2.5 + npc.phase) * 0.18 - 0.15;
      npc.head.rotation.y = Math.sin(this.elapsed * 1.4 + npc.phase) * 0.25;
    }

    if (this.flagMeshes.length >= 2) {
      this.flagMeshes[0].rotation.y = Math.sin(this.elapsed * 4.2) * 0.14;
      this.flagMeshes[1].rotation.y = Math.sin(this.elapsed * 4.2 - 0.5) * 0.22;
    }

    if (this.fountainWaterMat) {
      this.fountainWaterMat.emissiveIntensity = 0.4 + Math.sin(this.elapsed * 2.8) * 0.12;
    }
    for (const r of this.waterRipples) {
      r.t = (r.t + dt * r.speed) % 1;
      const s = 1.0 + r.t * 3.1;
      r.mesh.scale.set(s, s, 1);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - r.t) * 0.55;
    }

    for (const d of this.waterDrops) {
      d.t = (d.t + dt * d.speed) % 1;
      const r = 0.65 + d.t * d.spread;
      const y = 4.25 + Math.sin(d.t * Math.PI) * 0.9 - d.t * d.t * 3.25;
      d.mesh.position.set(Math.cos(d.angle) * r, y, Math.sin(d.angle) * r);
    }

    for (const gate of this.zoneGates) {
      if (gate.opened && gate.openProgress < 1) {
        gate.openProgress = Math.min(1, gate.openProgress + dt * 0.9);
        const ease = gate.openProgress * gate.openProgress;
        gate.bus.position.x = gate.baseBusX + ease * 34;
        gate.gateLeft.position.y = -ease * 1.4;
        gate.gateRight.position.y = -ease * 1.4;
        if (gate.openProgress >= 1) {
          gate.bus.visible = false;
        }
      }
    }

    if (this.busActive && !this.busArrived) {
      this.busProgress = Math.min(1, this.busProgress + dt * 0.42);
      const ease = 1 - Math.pow(1 - this.busProgress, 3);
      this.heroBus.position.z = 148 - 36.0 * ease;
      if (this.busProgress >= 1) {
        this.busArrived = true;
        this.extractionPad.visible = true;
      }
    } else if (this.busDeparting) {
      this.heroBus.position.z -= dt * 11;
    }

    if (this.extractionPad.visible) {
      const pulse = 1 + Math.sin(this.elapsed * 5.0) * 0.08;
      this.extractionRing.scale.set(pulse, pulse, 1);
    }
  }
}
