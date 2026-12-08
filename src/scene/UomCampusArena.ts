import * as THREE from 'three';
import type { ArenaObstacle, MapId } from '../types';
import type { GameArena } from './ArenaTypes';
import {
  type AnimatedNpc,
  createPastryStallMesh,
  createPoliceBarrier,
  createStreetLampMesh,
  createTallinjaBusMesh,
  createTreeMesh,
} from './ArenaProps';
import {
  getLimestonePlazaTexture,
  getMalteseBuildingTexture,
  getTarmacTexture,
  getUomSignTexture,
} from '../utils/textures';

/**
 * Map 3: University of Malta (Msida Campus).
 * Survive 20 minutes (1200s) near the central campus quadrangle & the triangular entrance bus turnaround
 * while waiting for the bus driver to return from the pastizzi shop.
 */
export class UomCampusArena implements GameArena {
  readonly mapId: MapId = 'uom';
  readonly hasZones = false;
  readonly root = new THREE.Group();
  readonly extractionPos = new THREE.Vector3(6.5, 0, 27.6);
  readonly playerSpawnPos = new THREE.Vector3(0, 0, 2);

  private readonly staticObstacles: ArenaObstacle[] = [];
  private readonly animatedNpcs: AnimatedNpc[] = [];
  private readonly lampBulbs: THREE.MeshStandardMaterial[] = [];
  private heroBus!: THREE.Group;
  private extractionPad!: THREE.Group;
  private extractionRing!: THREE.Mesh;

  private busReady = false;
  private busDeparting = false;
  private elapsed = 0;

  private readonly minX = -37;
  private readonly maxX = 37;
  private readonly minZ = -34;
  private readonly maxZ = 38;

  constructor() {
    this.buildCampusGroundAndTriangle();
    this.buildCampusArchitecture();
    this.buildWaitingBusAndBarriers();
  }

  private buildCampusGroundAndTriangle(): void {
    const lawnMat = new THREE.MeshStandardMaterial({ color: 0x5c853b, roughness: 0.92 });
    const outerLawn = new THREE.Mesh(new THREE.PlaneGeometry(440, 440), lawnMat);
    outerLawn.rotation.x = -Math.PI / 2;
    outerLawn.position.y = -0.38;
    outerLawn.receiveShadow = true;
    this.root.add(outerLawn);

    const plazaTex = getLimestonePlazaTexture();
    plazaTex.repeat.set(14, 14);
    const plazaMat = new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.85 });

    // Wide University of Malta Quadrangle & Main Walkway
    const quad = new THREE.Mesh(new THREE.BoxGeometry(78, 0.42, 62), plazaMat);
    quad.position.set(0, -0.2, -5);
    quad.receiveShadow = true;
    this.root.add(quad);

    // Triangular bus bay & Tal-Qroqq entrance road loop at the South end of Campus (z = 22..44)
    const tarmacMat = new THREE.MeshStandardMaterial({ map: getTarmacTexture(), roughness: 0.9 });
    const roadBase = new THREE.Mesh(new THREE.BoxGeometry(86, 0.34, 24), tarmacMat);
    roadBase.position.set(0, -0.22, 34);
    roadBase.receiveShadow = true;
    this.root.add(roadBase);

    // Iconic Triangular landscaped roundabout island right at the start of UoM
    const triShape = new THREE.Shape();
    triShape.moveTo(-14, 0);
    triShape.lineTo(14, 0);
    triShape.lineTo(0, 11);
    triShape.closePath();
    const triGeo = new THREE.ExtrudeGeometry(triShape, { depth: 0.34, bevelEnabled: false });
    triGeo.rotateX(-Math.PI / 2);
    const triIsland = new THREE.Mesh(triGeo, plazaMat);
    triIsland.position.set(0, -0.04, 34);
    triIsland.receiveShadow = true;
    this.root.add(triIsland);

    const triGreenShape = new THREE.Shape();
    triGreenShape.moveTo(-11, 1.4);
    triGreenShape.lineTo(11, 1.4);
    triGreenShape.lineTo(0, 9.2);
    triGreenShape.closePath();
    const triGreenGeo = new THREE.ExtrudeGeometry(triGreenShape, { depth: 0.42, bevelEnabled: false });
    triGreenGeo.rotateX(-Math.PI / 2);
    const triGrass = new THREE.Mesh(triGreenGeo, lawnMat);
    triGrass.position.set(0, -0.02, 34);
    this.root.add(triGrass);

    this.staticObstacles.push({
      kind: 'circle',
      x: 0,
      z: 30,
      radius: 3.4,
      label: 'UoM Triangle Island',
    });
  }

  private buildCampusArchitecture(): void {
    const uomStone = new THREE.MeshStandardMaterial({ color: 0xe7d6b3, roughness: 0.82 });
    const redAccent = new THREE.MeshStandardMaterial({ color: 0x8b1e24, roughness: 0.65 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x264359, roughness: 0.2, metalness: 0.25 });
    const signMat = new THREE.MeshBasicMaterial({ map: getUomSignTexture() });

    // North Campus Library & Gateway Clock/Main Block (z = -38)
    const library = new THREE.Mesh(new THREE.BoxGeometry(36, 11.5, 14), uomStone);
    library.position.set(0, 5.75, -42);
    library.castShadow = true;
    const libraryRoofTrim = new THREE.Mesh(new THREE.BoxGeometry(37, 0.9, 14.5), redAccent);
    libraryRoofTrim.position.set(0, 11.5, -42);
    const libraryGlass = new THREE.Mesh(new THREE.BoxGeometry(28, 7.2, 0.4), glassMat);
    libraryGlass.position.set(0, 5.5, -34.9);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(16, 2.4, 0.3), signMat);
    sign.position.set(0, 8.8, -34.6);
    this.root.add(library, libraryRoofTrim, libraryGlass, sign);

    // East & West Faculty Wings (Gateway / Engineering / ICT) enclosing the drone-view Quadrangle
    const facade = new THREE.MeshStandardMaterial({ map: getMalteseBuildingTexture('#8b1e24'), roughness: 0.84 });
    const westWing = new THREE.Mesh(new THREE.BoxGeometry(14, 10, 56), facade);
    westWing.position.set(-46, 5, -6);
    westWing.castShadow = true;
    const eastWing = new THREE.Mesh(new THREE.BoxGeometry(14, 10, 56), uomStone);
    eastWing.position.set(46, 5, -6);
    eastWing.castShadow = true;
    this.root.add(westWing, eastWing);

    // Central raised Quadrangle Monument & Stone Planter Benches
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 0.9, 16), uomStone);
    plinth.position.set(0, 0.45, -8);
    const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.85, 5.4, 6), uomStone);
    obelisk.position.set(0, 3.2, -8);
    obelisk.castShadow = true;
    this.root.add(plinth, obelisk);
    this.staticObstacles.push({ kind: 'circle', x: 0, z: -8, radius: 3.6, label: 'Quad Monument' });

    // Courtyard palm/olive planters
    for (const [tx, tz] of [
      [-18, -18],
      [18, -18],
      [-22, 6],
      [22, 6],
      [-24, 21],
      [24, 21],
      [0, 29],
    ] as [number, number][]) {
      const tree = createTreeMesh(true, 1.15);
      tree.position.set(tx, 0, tz);
      this.root.add(tree);
      if (tx !== 0 || tz !== 29) {
        this.staticObstacles.push({ kind: 'circle', x: tx, z: tz, radius: 1.45, label: 'Campus Tree' });
      }
    }

    for (const [lx, lz] of [
      [-12, -24],
      [12, -24],
      [-16, 4],
      [16, 4],
      [-14, 26],
      [14, 26],
    ] as [number, number][]) {
      const lamp = createStreetLampMesh();
      lamp.group.position.set(lx, 0, lz);
      this.root.add(lamp.group);
      this.lampBulbs.push(lamp.bulbMat);
    }

    // Purely cosmetic Pastizzi & Imqaret stalls around UoM campus entrance & side walkways (no colliders)
    for (const [sx, sz, rot, kind] of [
      [-28, 29, Math.PI / 2, 'pastizzi'],
      [28, 29, -Math.PI / 2, 'imqaret'],
      [-18, 35.5, Math.PI, 'imqaret'],
      [-32, 12, Math.PI / 2, 'pastizzi'],
      [32, 12, -Math.PI / 2, 'pastizzi'],
    ] as [number, number, number, 'pastizzi' | 'imqaret'][]) {
      const stall = createPastryStallMesh(kind);
      stall.group.position.set(sx, 0, sz);
      stall.group.rotation.y = rot;
      this.root.add(stall.group);
      this.animatedNpcs.push(stall.npc);
    }
  }

  private buildWaitingBusAndBarriers(): void {
    // Tallinja Bus already parked at the triangular entrance bay (lights come alive when driver returns at 20:00!)
    this.heroBus = createTallinjaBusMesh(true);
    this.heroBus.position.set(6.5, 0, 31.8);
    this.heroBus.rotation.y = Math.PI / 2;
    this.root.add(this.heroBus);
    this.staticObstacles.push({
      kind: 'box',
      minX: 2.2,
      maxX: 10.8,
      minZ: 30.2,
      maxZ: 33.4,
      label: 'Waiting Campus Bus',
    });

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

    // Metal barriers framing playable campus rectangle
    for (let x = -36; x <= 36; x += 4.5) {
      const bn = createPoliceBarrier(4.0);
      bn.position.set(x, 0, -34.4);
      const bs = createPoliceBarrier(4.0);
      bs.position.set(x, 0, 38.4);
      this.root.add(bn, bs);
    }
    for (let z = -32; z <= 36; z += 4.5) {
      const bw = createPoliceBarrier(4.0);
      bw.position.set(-37.4, 0, z);
      bw.rotation.y = Math.PI / 2;
      const be = createPoliceBarrier(4.0);
      be.position.set(37.4, 0, z);
      be.rotation.y = Math.PI / 2;
      this.root.add(bw, be);
    }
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
    this.busReady = false;
    this.busDeparting = false;
    this.heroBus.position.set(6.5, 0, 31.8);
    this.extractionPad.visible = false;
  }

  prepareForEndless(): void {
    this.busReady = false;
    this.busDeparting = false;
    this.extractionPad.visible = false;
  }

  triggerExtractionBus(): void {
    this.busReady = true;
    this.busDeparting = false;
    this.extractionPad.visible = true;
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
      toMx: (x: number) => ((x + 40) / 80) * w,
      toMz: (z: number) => ((z + 38) / 80) * h,
    };
  }

  drawMinimap(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const { toMx, toMz } = this.getMinimapTransform(w, h);
    ctx.fillStyle = '#182b24';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#cab794';
    ctx.fillRect(toMx(-37), toMz(-34), toMx(37) - toMx(-37), toMz(23) - toMz(-34));

    ctx.fillStyle = '#333b42';
    ctx.fillRect(toMx(-37), toMz(23), toMx(37) - toMx(-37), toMz(38) - toMz(23));

    // Triangular bus bay
    ctx.fillStyle = '#5c853b';
    ctx.beginPath();
    ctx.moveTo(toMx(-11), toMz(33));
    ctx.lineTo(toMx(11), toMz(33));
    ctx.lineTo(toMx(0), toMz(24));
    ctx.closePath();
    ctx.fill();

    // Waiting bus / extraction pad
    ctx.fillStyle = this.isBusReadyForBoarding() ? '#3ef29b' : '#f5c644';
    ctx.fillRect(toMx(-2), toMz(29), 8, 5);
  }

  update(dt: number): void {
    this.elapsed += dt;
    for (const npc of this.animatedNpcs) {
      npc.rightArm.rotation.x = Math.sin(this.elapsed * 2.4 + npc.phase) * 0.2 - 0.15;
      npc.head.rotation.y = Math.sin(this.elapsed * 1.3 + npc.phase) * 0.24;
    }
    if (this.busDeparting) {
      this.heroBus.position.x -= dt * 11;
    }
    if (this.extractionPad.visible) {
      const pulse = 1 + Math.sin(this.elapsed * 5.0) * 0.08;
      this.extractionRing.scale.set(pulse, pulse, 1);
    }
  }
}
