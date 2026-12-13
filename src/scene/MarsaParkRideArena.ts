import * as THREE from 'three';
import type { ArenaObstacle, MapId } from '../types';
import { PALETTE } from '../data/artDirection';
import type { GameArena } from './ArenaTypes';
import {
  type AnimatedNpc,
  createBushMesh,
  createKioskWithCashier,
  createMalteseBuilding,
  createPastryStallMesh,
  createPoliceBarrier,
  createRoadSign,
  createSimpleNpcMesh,
  createStreetLampMesh,
  createTallinjaBusMesh,
  createTreeMesh,
} from './ArenaProps';
import { getLimestonePlazaTexture, getParkingAsphaltTexture } from '../utils/textures';

/**
 * Map 7: Marsa Park & Ride.
 * Dedicated Tallinja bus park-and-ride hub: ONLY buses parked cleanly across terminal bays (no private cars),
 * passenger boarding canopies, Transport Malta dispatch booth, lamp posts, perimeter barriers & Malta buses.
 */
export class MarsaParkRideArena implements GameArena {
  readonly mapId: MapId = 'marsa_park_ride';
  readonly hasZones = false;
  readonly root = new THREE.Group();
  readonly extractionPos = new THREE.Vector3(0, 0, -22);
  readonly playerSpawnPos = new THREE.Vector3(0, 0, 2);

  private readonly staticObstacles: ArenaObstacle[] = [];
  private readonly animatedNpcs: AnimatedNpc[] = [];
  private readonly lampBulbs: THREE.MeshStandardMaterial[] = [];
  private readonly lampPools: THREE.Mesh[] = [];
  private readonly nightWindowMats: THREE.MeshStandardMaterial[] = [];
  private readonly nightMoonFill = new THREE.AmbientLight(0x5274a8, 0);

  private nightMode = false;
  private heroBus!: THREE.Group;
  private extractionPad!: THREE.Group;
  private extractionRing!: THREE.Mesh;

  private busActive = false;
  private busReady = false;
  private busDeparting = false;
  private busProgress = 0;
  private elapsed = 0;

  private readonly minX = -37;
  private readonly maxX = 37;
  private readonly minZ = -28;
  private readonly maxZ = 34;

  constructor() {
    this.root.add(this.nightMoonFill);
    this.buildTerrainAndMarkings();
    this.buildTerminalArchitecture();
    this.buildBusBaysAndObstacles();
  }

  private buildTerrainAndMarkings(): void {
    const earthMat = new THREE.MeshStandardMaterial({ color: 0xbba87e, roughness: 0.94 });
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), earthMat);
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = -0.36;
    outer.receiveShadow = true;
    this.root.add(outer);

    const parkTex = getParkingAsphaltTexture();
    parkTex.repeat.set(6, 5);
    const tarmac = new THREE.Mesh(
      new THREE.BoxGeometry(78, 0.4, 66),
      new THREE.MeshStandardMaterial({ map: parkTex, roughness: 0.88 })
    );
    tarmac.position.set(0, -0.2, 3);
    tarmac.receiveShadow = true;
    this.root.add(tarmac);

    // Central raised boarding island spine & perimeter sidewalks
    const plazaTex = getLimestonePlazaTexture();
    plazaTex.repeat.set(8, 2);
    const sidewalkMat = new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.85 });
    const northConcourse = new THREE.Mesh(new THREE.BoxGeometry(78, 0.44, 10), sidewalkMat);
    northConcourse.position.set(0, -0.16, -26);
    northConcourse.receiveShadow = true;
    this.root.add(northConcourse);

    // Yellow painted Tallinja bus bay markings
    const paintMat = new THREE.MeshBasicMaterial({ color: 0xf0c23a });
    for (const bx of [-27, -21, -15, 15, 21, 27]) {
      for (const bz of [-11, 13]) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 9.6), paintMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(bx - 2.2, 0.02, bz);
        this.root.add(stripe);
      }
    }
    // Crosswalk ribs across center lane
    for (let x = -10; x <= 10; x += 2.2) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 3.6), new THREE.MeshBasicMaterial({ color: 0xf4f4f0 }));
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(x, 0.02, -16);
      this.root.add(bar);
    }
  }

  private buildTerminalArchitecture(): void {
    // Surrounding skyline backdrop outside barriers so players never see empty void
    const bgDefs: [number, number, number, number, number][] = [
      [-48, -18, 12, 11, 12],
      [-48, 8, 12, 9.5, 14],
      [-46, 30, 12, 10, 10],
      [48, -16, 12, 10.5, 12],
      [48, 12, 12, 9.5, 14],
      [46, 32, 12, 10, 10],
      [-24, -44, 14, 11, 10],
      [0, -45, 16, 12, 11],
      [24, -44, 14, 11, 10],
    ];
    for (let i = 0; i < bgDefs.length; i++) {
      const [bx, bz, w, h, d] = bgDefs[i];
      const bld = createMalteseBuilding({
        width: w,
        height: h,
        depth: d,
        balconyColor: i % 2 === 0 ? PALETTE.BALCONY_GREEN : PALETTE.HARBOUR_BLUE,
      });
      bld.group.position.set(bx, 0, bz);
      this.root.add(bld.group);
      this.nightWindowMats.push(...bld.windowMats);
    }

    // Passenger boarding canopies along north terminal edge
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x168055, roughness: 0.48 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.55 });
    for (const cx of [-18, 18]) {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(11, 0.35, 3.6), canopyMat);
      roof.position.set(cx, 3.15, -24.5);
      roof.castShadow = true;
      this.root.add(roof);
      for (const px of [cx - 4.6, cx + 4.6]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 3.15, 8), postMat);
        post.position.set(px, 1.58, -24.5);
        this.root.add(post);
      }
      this.staticObstacles.push({
        kind: 'box',
        minX: cx - 5.4,
        maxX: cx + 5.4,
        minZ: -26.4,
        maxZ: -22.6,
        height: 3.3,
        blocksProjectiles: true,
        label: 'Bus Shelter',
      });
    }

    // Transport Malta Park & Ride Ticket Kiosk
    const tmKiosk = createKioskWithCashier(6.2, 3.4, '#168055', '#f4e9d4', 'MARSA P&R • TALLINJA', 0x39c47f);
    tmKiosk.group.position.set(-6.5, 0, -25.2);
    this.root.add(tmKiosk.group);
    this.animatedNpcs.push(...tmKiosk.npcs);
    this.staticObstacles.push({
      kind: 'box',
      minX: -9.8,
      maxX: -3.2,
      minZ: -27.2,
      maxZ: -23.1,
      height: 3.6,
      blocksProjectiles: true,
      label: 'TM Dispatch Kiosk',
    });

    // Cosmetic Pastizzi stall outside hub entrance
    const pastizzStall = createPastryStallMesh('pastizzi');
    pastizzStall.group.position.set(8.5, 0, -25.0);
    this.root.add(pastizzStall.group);
    this.animatedNpcs.push(pastizzStall.npc);
    this.staticObstacles.push({
      kind: 'box',
      minX: 6.7,
      maxX: 10.3,
      minZ: -26.3,
      maxZ: -23.6,
      height: 2.8,
      blocksProjectiles: true,
      label: 'Pastizzi Hub Stall',
    });

    const sign = createRoadSign('MARSA PARK & RIDE — BUSES ONLY', 0x26b872);
    sign.position.set(14.5, 0, -25.6);
    this.root.add(sign);

    // Waiting passengers & bus-hub greenery
    for (const [nx, nz, shirt] of [
      [-15.5, -22.4, 0x317c9c],
      [15.5, -22.4, 0xdfaf39],
      [-4.2, -22.1, 0xa44735],
    ] as [number, number, number][]) {
      const npc = createSimpleNpcMesh(shirt, 0x222933, true);
      npc.group.position.set(nx, 0, nz);
      this.root.add(npc.group);
      this.animatedNpcs.push(npc);
    }

    for (const [tx, tz] of [
      [-33.5, -25.5],
      [33.5, -25.5],
      [-34.0, 29.5],
      [34.0, 29.5],
    ] as [number, number][]) {
      const tree = createTreeMesh(true, 1.05);
      tree.position.set(tx, 0, tz);
      this.root.add(tree);
      this.staticObstacles.push({ kind: 'circle', x: tx, z: tz, radius: 1.05, height: 4.5, blocksProjectiles: true });

      const bush = createBushMesh(1.0);
      bush.position.set(tx + (tx < 0 ? 2.4 : -2.4), 0, tz);
      this.root.add(bush);
    }

    // Street lamps for Night Mode visibility across the depot
    for (const [lx, lz] of [
      [-26, -19],
      [0, -19],
      [26, -19],
      [-26, 4],
      [26, 4],
      [-22, 26],
      [0, 26],
      [22, 26],
    ] as [number, number][]) {
      const lamp = createStreetLampMesh(this.nightMode);
      lamp.group.position.set(lx, 0, lz);
      this.root.add(lamp.group);
      this.lampBulbs.push(lamp.bulbMat);
      this.lampPools.push(lamp.lightPool);
    }
  }

  private buildBusBaysAndObstacles(): void {
    // ONLY Tallinja buses are parked in Marsa Park & Ride! Organized terminal bays on left & right wings.
    const parkedBuses: { x: number; z: number; rotY: number; route: string }[] = [
      { x: -24, z: -10, rotY: 0, route: 'X4 AIRPORT' },
      { x: -16, z: -10, rotY: Math.PI, route: '71 ŻURRIEQ' },
      { x: 16, z: -10, rotY: 0, route: '72 QRENDI' },
      { x: 24, z: -10, rotY: Math.PI, route: 'X1 CIRKEWWA' },
      { x: -24, z: 14, rotY: Math.PI, route: '82 BIRŻEBBUĠA' },
      { x: -16, z: 14, rotY: 0, route: '13 VALLETTA' },
      { x: 16, z: 14, rotY: Math.PI, route: '210 MATER DEI' },
      { x: 24, z: 14, rotY: 0, route: '90 ŻABBAR' },
    ];

    for (const pb of parkedBuses) {
      const bus = createTallinjaBusMesh(false, pb.route);
      bus.position.set(pb.x, 0, pb.z);
      bus.rotation.y = pb.rotY;
      this.root.add(bus);
      this.staticObstacles.push({
        kind: 'box',
        minX: pb.x - 1.55,
        maxX: pb.x + 1.55,
        minZ: pb.z - 4.75,
        maxZ: pb.z + 4.75,
        height: 3.35,
        blocksProjectiles: true,
        label: `Tallinja Bus (${pb.route})`,
      });
    }

    // Perimeter metal barriers framing the depot perimeter
    for (let x = -34; x <= 34; x += 4.4) {
      const bn = createPoliceBarrier(4.0);
      bn.position.set(x, 0, -28.4);
      const bs = createPoliceBarrier(4.0);
      bs.position.set(x, 0, 34.4);
      this.root.add(bn, bs);
    }
    for (let z = -26; z <= 32; z += 4.4) {
      const bw = createPoliceBarrier(4.0);
      bw.position.set(-37.4, 0, z);
      bw.rotation.y = Math.PI / 2;
      const be = createPoliceBarrier(4.0);
      be.position.set(37.4, 0, z);
      be.rotation.y = Math.PI / 2;
      this.root.add(bw, be);
    }

    // Hero extraction bus pulling into north lane
    this.heroBus = createTallinjaBusMesh(true, 'EXPRESS 74');
    this.heroBus.position.set(42, 0, -22);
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
    this.heroBus.position.set(42, 0, -22);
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
    this.heroBus.position.set(42, 0, -22);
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
    this.nightMoonFill.intensity = enabled ? 0.52 : 0;

    for (const bulb of this.lampBulbs) {
      bulb.emissiveIntensity = enabled ? 2.6 : 0.15;
    }
    for (const pool of this.lampPools) {
      pool.visible = enabled;
    }
    for (const winMat of this.nightWindowMats) {
      winMat.emissive.setHex(enabled ? PALETTE.NIGHT_LAMP : 0x000000);
      winMat.emissiveIntensity = enabled ? 1.1 : 0;
    }
  }

  getMinimapTransform(w: number, h: number): { toMx: (x: number) => number; toMz: (z: number) => number } {
    return {
      toMx: (x: number) => ((x + 40) / 80) * w,
      toMz: (z: number) => ((z + 32) / 70) * h,
    };
  }

  drawMinimap(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const { toMx, toMz } = this.getMinimapTransform(w, h);
    ctx.fillStyle = '#152420';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#38414a';
    ctx.fillRect(toMx(-37), toMz(-28), toMx(37) - toMx(-37), toMz(34) - toMz(-28));

    ctx.fillStyle = '#26b872';
    for (const obs of this.staticObstacles) {
      if (obs.kind === 'box') {
        ctx.fillRect(
          toMx(obs.minX),
          toMz(obs.minZ),
          Math.max(3, toMx(obs.maxX) - toMx(obs.minX)),
          Math.max(4, toMz(obs.maxZ) - toMz(obs.minZ))
        );
      }
    }

    if (this.busActive || this.busReady) {
      ctx.fillStyle = this.isBusReadyForBoarding() ? '#3ef29b' : '#f5c644';
      ctx.fillRect(toMx(-4), toMz(-24), 8, 5);
    }
  }

  update(dt: number): void {
    this.elapsed += dt;
    for (const npc of this.animatedNpcs) {
      npc.rightArm.rotation.x = Math.sin(this.elapsed * 2.3 + npc.phase) * 0.2 - 0.15;
      npc.head.rotation.y = Math.sin(this.elapsed * 1.3 + npc.phase) * 0.25;
    }

    if (this.busActive && !this.busReady) {
      this.busProgress = Math.min(1, this.busProgress + dt * 0.45);
      const ease = 1 - Math.pow(1 - this.busProgress, 3);
      this.heroBus.position.x = 42 - 36 * ease;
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
