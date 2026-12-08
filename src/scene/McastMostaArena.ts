import * as THREE from 'three';
import type { ArenaObstacle, MapId } from '../types';
import type { GameArena } from './ArenaTypes';
import {
  type AnimatedNpc,
  createParkedCarMesh,
  createPastryStallMesh,
  createPoliceBarrier,
  createSimpleNpcMesh,
  createStreetLampMesh,
  createTallinjaBusMesh,
  createTreeMesh,
} from './ArenaProps';
import {
  getLimestonePlazaTexture,
  getMcastMostaSignTexture,
  getParkingAsphaltTexture,
} from '../utils/textures';

/**
 * Map 4: MCAST Mosta — Institute for the Creative Arts (ICA).
 * Playable on the campus car park outside the MCAST Mosta building, ringed by metal barriers.
 * Distant Mosta Rotunda dome silhouette on the skyline.
 */
export class McastMostaArena implements GameArena {
  readonly mapId: MapId = 'mcast_mosta';
  readonly hasZones = false;
  readonly root = new THREE.Group();
  readonly extractionPos = new THREE.Vector3(0, 0, -20);
  readonly playerSpawnPos = new THREE.Vector3(0, 0, 2);

  private readonly staticObstacles: ArenaObstacle[] = [];
  private readonly animatedNpcs: AnimatedNpc[] = [];
  private readonly lampBulbs: THREE.MeshStandardMaterial[] = [];
  private heroBus!: THREE.Group;
  private extractionPad!: THREE.Group;
  private extractionRing!: THREE.Mesh;

  private busActive = false;
  private busReady = false;
  private busDeparting = false;
  private busProgress = 0;
  private elapsed = 0;

  private readonly minX = -35;
  private readonly maxX = 35;
  private readonly minZ = -26;
  private readonly maxZ = 34;

  constructor() {
    this.buildTerrain();
    this.buildMcastMostaCampus();
    this.buildParkingAndBarriers();
  }

  private buildTerrain(): void {
    const earthMat = new THREE.MeshStandardMaterial({ color: 0xc2b08a, roughness: 0.94 });
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), earthMat);
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = -0.36;
    outer.receiveShadow = true;
    this.root.add(outer);

    const parkTex = getParkingAsphaltTexture();
    parkTex.repeat.set(5, 4);
    const asphaltMat = new THREE.MeshStandardMaterial({ map: parkTex, roughness: 0.88 });
    const carPark = new THREE.Mesh(new THREE.BoxGeometry(74, 0.4, 62), asphaltMat);
    carPark.position.set(0, -0.2, 4);
    carPark.receiveShadow = true;
    this.root.add(carPark);

    const plazaTex = getLimestonePlazaTexture();
    plazaTex.repeat.set(6, 2);
    const frontWalk = new THREE.Mesh(new THREE.BoxGeometry(74, 0.46, 12), new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.85 }));
    frontWalk.position.set(0, -0.15, -24);
    frontWalk.receiveShadow = true;
    this.root.add(frontWalk);
  }

  private buildMcastMostaCampus(): void {
    const limestone = new THREE.MeshStandardMaterial({ color: 0xe6d5b2, roughness: 0.8 });
    const darkSlate = new THREE.MeshStandardMaterial({ color: 0x26313d, roughness: 0.55 });
    const tealAccent = new THREE.MeshStandardMaterial({ color: 0x16a39a, roughness: 0.48 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x224157, roughness: 0.2, metalness: 0.25 });
    const signMat = new THREE.MeshBasicMaterial({ map: getMcastMostaSignTexture() });

    // Contemporary MCAST Mosta ICA studio complex on the north side of the parking lot
    const mainHall = new THREE.Mesh(new THREE.BoxGeometry(42, 10.5, 14), limestone);
    mainHall.position.set(0, 5.25, -36);
    mainHall.castShadow = true;
    mainHall.receiveShadow = true;

    const glassCurtain = new THREE.Mesh(new THREE.BoxGeometry(24, 6.8, 0.4), glassMat);
    glassCurtain.position.set(0, 4.8, -28.9);

    const canopyFrame = new THREE.Mesh(new THREE.BoxGeometry(16, 0.45, 5.5), darkSlate);
    canopyFrame.position.set(0, 3.6, -26.5);
    const turquoiseFinL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 9.6, 1.8), tealAccent);
    turquoiseFinL.position.set(-13.5, 4.8, -28.6);
    const turquoiseFinR = new THREE.Mesh(new THREE.BoxGeometry(1.1, 9.6, 1.8), tealAccent);
    turquoiseFinR.position.set(13.5, 4.8, -28.6);

    const sign = new THREE.Mesh(new THREE.BoxGeometry(15, 2.3, 0.28), signMat);
    sign.position.set(0, 8.6, -28.6);

    this.root.add(mainHall, glassCurtain, canopyFrame, turquoiseFinL, turquoiseFinR, sign);

    // Outdoor creative-arts sculptural centerpiece outside entrance
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 1.0, 12), darkSlate);
    ped.position.set(-16, 0.5, -23.5);
    const artKnot = new THREE.Mesh(
      new THREE.TorusKnotGeometry(0.95, 0.28, 48, 8),
      new THREE.MeshStandardMaterial({ color: 0xff9f43, roughness: 0.3, metalness: 0.35 })
    );
    artKnot.position.set(-16, 2.3, -23.5);
    this.root.add(ped, artKnot);
    this.staticObstacles.push({ kind: 'circle', x: -16, z: -23.5, radius: 1.7, label: 'ICA Sculpture' });

    // NPC students sketching / setting up cameras outside MCAST entrance
    for (const [nx, nz, shirt] of [
      [-4.2, -23, 0x9b3db8],
      [-2.6, -23.4, 0x16a39a],
      [6.5, -22.8, 0xd46f24],
    ] as [number, number, number][]) {
      const npc = createSimpleNpcMesh(shirt, 0x222933, true);
      npc.group.position.set(nx, 0, nz);
      this.root.add(npc.group);
      this.animatedNpcs.push(npc);
    }

    // Distant Mosta Rotunda Church dome towering on the northern skyline behind MCAST
    const rotundaBase = new THREE.Mesh(new THREE.CylinderGeometry(14, 15, 16, 24), limestone);
    rotundaBase.position.set(32, 8, -96);
    const rotundaDome = new THREE.Mesh(
      new THREE.SphereGeometry(12.5, 24, 16),
      new THREE.MeshStandardMaterial({ color: 0xe9dbc0, roughness: 0.72 })
    );
    rotundaDome.scale.set(1, 0.85, 1);
    rotundaDome.position.set(32, 18, -96);
    const rotundaLantern = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.2, 5.2, 12), limestone);
    rotundaLantern.position.set(32, 29, -96);
    this.root.add(rotundaBase, rotundaDome, rotundaLantern);
  }

  private buildParkingAndBarriers(): void {
    // Student & lecturer cars parked in bays
    const carSpecs: { x: number; z: number; rot: number; col: number }[] = [
      { x: -23, z: -6, rot: 0, col: 0x3894c2 },
      { x: -14, z: -6, rot: 0.05, col: 0xf4f6f8 },
      { x: 15, z: -6, rot: -0.04, col: 0x9b3db8 },
      { x: 24, z: -6, rot: 0, col: 0xe67e22 },
      { x: -22, z: 16, rot: Math.PI, col: 0x2ecc71 },
      { x: 20, z: 16, rot: Math.PI - 0.04, col: 0xd93829 },
    ];
    for (const c of carSpecs) {
      const car = createParkedCarMesh(c.col);
      car.position.set(c.x, 0, c.z);
      car.rotation.y = c.rot;
      this.root.add(car);
      this.staticObstacles.push({
        kind: 'box',
        minX: c.x - 1.15,
        maxX: c.x + 1.15,
        minZ: c.z - 2.25,
        maxZ: c.z + 2.25,
        label: 'Student Car',
      });
    }

    for (const [tx, tz] of [
      [-31, -18],
      [31, -18],
      [-31, 6],
      [31, 6],
      [-30, 29],
      [30, 29],
    ] as [number, number][]) {
      const tree = createTreeMesh(true, 1.08);
      tree.position.set(tx, 0, tz);
      this.root.add(tree);
      this.staticObstacles.push({ kind: 'circle', x: tx, z: tz, radius: 1.4, label: 'Tree' });
    }

    for (const [lx, lz] of [
      [-16, -20],
      [16, -20],
      [-24, 5],
      [24, 5],
      [-16, 28],
      [16, 28],
    ] as [number, number][]) {
      const lamp = createStreetLampMesh();
      lamp.group.position.set(lx, 0, lz);
      this.root.add(lamp.group);
      this.lampBulbs.push(lamp.bulbMat);
    }

    // Purely cosmetic Pastizzi & Imqaret stalls around MCAST Mosta parking lot edges (no colliders)
    for (const [sx, sz, rot, kind] of [
      [-30.5, -11.5, Math.PI / 2, 'pastizzi'],
      [30.5, -11.5, -Math.PI / 2, 'imqaret'],
      [-30.5, 19, Math.PI / 2, 'imqaret'],
      [30.5, 19, -Math.PI / 2, 'pastizzi'],
      [0, 31.2, Math.PI, 'pastizzi'],
    ] as [number, number, number, 'pastizzi' | 'imqaret'][]) {
      const stall = createPastryStallMesh(kind);
      stall.group.position.set(sx, 0, sz);
      stall.group.rotation.y = rot;
      this.root.add(stall.group);
      this.animatedNpcs.push(stall.npc);
    }

    // Metal barriers ringing the edges of the MCAST Mosta parking area
    for (let x = -33; x <= 33; x += 4.4) {
      const bn = createPoliceBarrier(4.0);
      bn.position.set(x, 0, -26.4);
      const bs = createPoliceBarrier(4.0);
      bs.position.set(x, 0, 34.4);
      this.root.add(bn, bs);
    }
    for (let z = -24; z <= 32; z += 4.4) {
      const bw = createPoliceBarrier(4.0);
      bw.position.set(-35.4, 0, z);
      bw.rotation.y = Math.PI / 2;
      const be = createPoliceBarrier(4.0);
      be.position.set(35.4, 0, z);
      be.rotation.y = Math.PI / 2;
      this.root.add(bw, be);
    }

    // Extraction bus pulling into north gate at 10:00
    this.heroBus = createTallinjaBusMesh(true);
    this.heroBus.position.set(38, 0, -20);
    this.heroBus.rotation.y = Math.PI / 2;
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
    this.heroBus.position.set(38, 0, -20);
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
    this.heroBus.position.set(38, 0, -20);
  }

  startBusDeparture(): void {
    this.busDeparting = true;
    this.extractionPad.visible = false;
  }

  isBusReadyForBoarding(): boolean {
    return this.busReady && !this.busDeparting;
  }

  setNightMode(enabled: boolean): void {
    for (const bulb of this.lampBulbs) {
      bulb.emissiveIntensity = enabled ? 2.4 : 0.15;
    }
  }

  getMinimapTransform(w: number, h: number): { toMx: (x: number) => number; toMz: (z: number) => number } {
    return {
      toMx: (x: number) => ((x + 38) / 76) * w,
      toMz: (z: number) => ((z + 34) / 72) * h,
    };
  }

  drawMinimap(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const { toMx, toMz } = this.getMinimapTransform(w, h);
    ctx.fillStyle = '#172330';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#3b424b';
    ctx.fillRect(toMx(-35), toMz(-26), toMx(35) - toMx(-35), toMz(34) - toMz(-26));

    // MCAST Mosta ICA building
    ctx.fillStyle = '#16a39a';
    ctx.fillRect(toMx(-21), toMz(-32), toMx(21) - toMx(-21), toMz(-27) - toMz(-32));

    ctx.fillStyle = '#8fa4b8';
    for (const obs of this.staticObstacles) {
      if (obs.kind === 'box') {
        ctx.fillRect(toMx(obs.minX), toMz(obs.minZ), Math.max(3, toMx(obs.maxX) - toMx(obs.minX)), Math.max(4, toMz(obs.maxZ) - toMz(obs.minZ)));
      }
    }

    if (this.busActive || this.busReady) {
      ctx.fillStyle = this.isBusReadyForBoarding() ? '#3ef29b' : '#f5c644';
      ctx.fillRect(toMx(-4), toMz(-22), 8, 5);
    }
  }

  update(dt: number): void {
    this.elapsed += dt;
    for (const npc of this.animatedNpcs) {
      npc.rightArm.rotation.x = Math.sin(this.elapsed * 2.4 + npc.phase) * 0.2 - 0.15;
      npc.head.rotation.y = Math.sin(this.elapsed * 1.4 + npc.phase) * 0.25;
    }

    if (this.busActive && !this.busReady) {
      this.busProgress = Math.min(1, this.busProgress + dt * 0.45);
      const ease = 1 - Math.pow(1 - this.busProgress, 3);
      this.heroBus.position.x = 38 - 32 * ease;
      if (this.busProgress >= 1) {
        this.busReady = true;
        this.extractionPad.visible = true;
      }
    } else if (this.busDeparting) {
      this.heroBus.position.x -= dt * 11;
    }

    if (this.extractionPad.visible) {
      const pulse = 1 + Math.sin(this.elapsed * 5.0) * 0.08;
      this.extractionRing.scale.set(pulse, pulse, 1);
    }
  }
}
