import * as THREE from 'three';
import type { ArenaObstacle, MapId } from '../types';
import { PALETTE } from '../data/artDirection';
import type { GameArena } from './ArenaTypes';
import {
  type AnimatedNpc,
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
  private readonly lampPools: THREE.Mesh[] = [];
  private readonly nightWindowMats: THREE.MeshStandardMaterial[] = [];
  private readonly nightVehicleGroups: THREE.Group[] = [];
  private readonly hazardMeshes: THREE.Mesh[] = [];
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

  private readonly minX = -35;
  private readonly maxX = 35;
  private readonly minZ = -26;
  private readonly maxZ = 34;

  constructor() {
    this.root.add(this.nightMoonFill);
    this.buildTerrain();
    this.buildMcastMostaCampus();
    this.buildParkingAndBarriers();
  }

  private buildTerrain(): void {
    const earthMat = new THREE.MeshStandardMaterial({ color: 0xc2b08a, roughness: 0.94 });
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(680, 680), earthMat);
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
    const limestone = new THREE.MeshStandardMaterial({ color: PALETTE.LIMESTONE, roughness: 0.8 });
    const darkSlate = new THREE.MeshStandardMaterial({ color: PALETTE.DARK_INK, roughness: 0.55 });
    const tealAccent = new THREE.MeshStandardMaterial({ color: PALETTE.BALCONY_GREEN, roughness: 0.48 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x224157,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.2,
      metalness: 0.25,
    });
    this.nightWindowMats.push(glassMat);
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
    this.staticObstacles.push({
      kind: 'circle',
      x: -16,
      z: -23.5,
      radius: 1.7,
      label: 'ICA Sculpture',
      height: 3.3,
      blocksProjectiles: true,
    });

    // Concrete entrance bollards along front plaza (low obstacles)
    const bollardGeo = new THREE.CylinderGeometry(0.22, 0.26, 0.85, 10);
    for (const bx of [-8, -4, 4, 8]) {
      const bollard = new THREE.Mesh(bollardGeo, darkSlate);
      bollard.position.set(bx, 0.425, -18.5);
      bollard.castShadow = true;
      this.root.add(bollard);
      this.staticObstacles.push({
        kind: 'circle',
        x: bx,
        z: -18.5,
        radius: 0.35,
        label: 'Bollard',
        height: 0.85,
        blocksProjectiles: false,
      });
    }

    const filmingSign = createRoadSign('MCAST ICA\nSILENCE: FILMING!', PALETTE.HARBOUR_BLUE);
    filmingSign.position.set(17, 0, -23);
    this.root.add(filmingSign);
    this.staticObstacles.push({
      kind: 'circle',
      x: 17,
      z: -23,
      radius: 0.45,
      label: 'Filming Sign',
      height: 2.8,
      blocksProjectiles: false,
    });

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

    // Surrounding Mosta Maltese townhouses & outer valley hills so no void edges show at any angle
    const balconyPalette = [PALETTE.BALCONY_GREEN, PALETTE.TERRACOTTA, PALETTE.HARBOUR_BLUE];
    for (let i = 0; i < 6; i++) {
      const bSouth = createMalteseBuilding({
        width: 12,
        height: 10 + (i % 3) * 2.5,
        depth: 10,
        balconyColor: balconyPalette[i % 3],
      });
      bSouth.group.position.set(-40 + i * 16, 0, 52);
      bSouth.group.rotation.y = Math.PI;
      this.root.add(bSouth.group);
      this.nightWindowMats.push(...bSouth.windowMats);
    }

    for (let i = 0; i < 4; i++) {
      const bWest = createMalteseBuilding({
        width: 11,
        height: 10 + (i % 2) * 3,
        depth: 10,
        balconyColor: balconyPalette[(i + 1) % 3],
      });
      bWest.group.position.set(-52, 0, -14 + i * 16);
      bWest.group.rotation.y = Math.PI / 2;
      this.root.add(bWest.group);
      this.nightWindowMats.push(...bWest.windowMats);

      const bEast = createMalteseBuilding({
        width: 11,
        height: 10 + ((i + 1) % 2) * 3,
        depth: 10,
        balconyColor: balconyPalette[(i + 2) % 3],
      });
      bEast.group.position.set(52, 0, -14 + i * 16);
      bEast.group.rotation.y = -Math.PI / 2;
      this.root.add(bEast.group);
      this.nightWindowMats.push(...bEast.windowMats);
    }

    const rubbleWallMat = new THREE.MeshStandardMaterial({ color: PALETTE.LIMESTONE_SHADOW, roughness: 0.94 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const dist = 128 + (i % 3) * 18;
      const bh = 12 + (i % 4) * 3.2;
      const farBlock = new THREE.Mesh(
        new THREE.BoxGeometry(26, bh, 18),
        i % 2 === 0 ? limestone : rubbleWallMat
      );
      farBlock.position.set(Math.cos(a) * dist, bh * 0.5 - 0.3, Math.sin(a) * dist);
      farBlock.rotation.y = -a + Math.PI / 2;
      this.root.add(farBlock);
    }
  }

  private buildParkingAndBarriers(): void {
    // Student & lecturer cars parked in bays
    const carSpecs: { x: number; z: number; rot: number; col: number; hl?: boolean; haz?: boolean }[] = [
      { x: -23, z: -6, rot: 0, col: 0x3894c2, hl: true },
      { x: -14, z: -6, rot: 0.05, col: 0xf4f6f8, haz: true },
      { x: 15, z: -6, rot: -0.04, col: 0x9b3db8 },
      { x: 24, z: -6, rot: 0, col: 0xe67e22, hl: true },
      { x: -22, z: 16, rot: Math.PI, col: 0x2ecc71, haz: true },
      { x: 20, z: 16, rot: Math.PI - 0.04, col: 0xd93829, hl: true },
    ];
    for (const c of carSpecs) {
      const car = createParkedCarMesh(c.col, {
        nightMode: this.nightMode,
        hasHeadlights: c.hl,
        hasHazards: c.haz,
      });
      car.position.set(c.x, 0, c.z);
      car.rotation.y = c.rot;
      this.root.add(car);
      this.nightVehicleGroups.push(car);
      if (Array.isArray(car.userData.hazardMeshes)) {
        this.hazardMeshes.push(...(car.userData.hazardMeshes as THREE.Mesh[]));
      }
      this.staticObstacles.push({
        kind: 'box',
        minX: c.x - 1.15,
        maxX: c.x + 1.15,
        minZ: c.z - 2.25,
        maxZ: c.z + 2.25,
        label: 'Student Car',
        height: 1.55,
        blocksProjectiles: true,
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
      this.staticObstacles.push({
        kind: 'circle',
        x: tx,
        z: tz,
        radius: 1.4,
        label: 'Tree',
        height: 0.72,
        blocksProjectiles: false,
      });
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

    // Car park Stop / No-Parking signs + border bushes
    for (const [sx, sz, yaw, kind] of [
      [-13.5, 29.5, Math.PI - 0.3, 'stop'],
      [13.5, 29.5, Math.PI + 0.3, 'no_parking'],
      [-28.5, -16.5, 0.5, 'no_parking'],
      [28.5, -16.5, -0.5, 'stop'],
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
      [-32.5, -15.5, 1.05],
      [32.5, -15.5, 1.05],
      [-32.5, 8.5, 1.1],
      [32.5, 8.5, 1.1],
      [-27.8, 30.2, 1.0],
      [27.8, 30.2, 1.0],
    ] as [number, number, number][]) {
      const bush = createBushMesh(bs);
      bush.position.set(bx, 0, bz);
      this.root.add(bush);
    }

    // Pastizzi & Imqaret stalls around MCAST Mosta parking lot edges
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
      const rotated = Math.abs(Math.sin(rot)) > 0.6;
      const halfX = rotated ? 0.9 : 1.45;
      const halfZ = rotated ? 1.45 : 0.9;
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
    this.nightMode = enabled;
    this.nightMoonFill.intensity = enabled ? 0.48 : 0;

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
    updateHazardBlinkers(this.hazardMeshes, this.elapsed, this.nightMode);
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
