import * as THREE from 'three';
import type { ArenaObstacle, MapId } from '../types';
import type { GameArena } from './ArenaTypes';
import {
  type AnimatedNpc,
  createParkedCarMesh,
  createPoliceBarrier,
  createSimpleNpcMesh,
  createStreetLampMesh,
  createTreeMesh,
} from './ArenaProps';
import {
  getAwningTexture,
  getLimestonePlazaTexture,
  getMalteseBuildingTexture,
  getParkingAsphaltTexture,
  getSerkinSignTexture,
} from '../utils/textures';

/**
 * Map 2: Ir-Rabat — Car Park next to Is-Serkin (Crystal Palace Bar).
 * Exclusively Endless Mode with reduced coin drops.
 * Features the famous pastizzerija storefront, parking bays, parked cars, limestone rubble walls,
 * Mdina skyline silhouettes, and galvanized metal barriers around the perimeter.
 */
export class RabatSerkinArena implements GameArena {
  readonly mapId: MapId = 'rabat';
  readonly hasZones = false;
  readonly root = new THREE.Group();
  readonly extractionPos = new THREE.Vector3(0, 0, -24);
  readonly playerSpawnPos = new THREE.Vector3(0, 0, 2);

  private readonly staticObstacles: ArenaObstacle[] = [];
  private readonly animatedNpcs: AnimatedNpc[] = [];
  private readonly lampBulbs: THREE.MeshStandardMaterial[] = [];
  private elapsed = 0;

  private readonly minX = -35;
  private readonly maxX = 35;
  private readonly minZ = -28;
  private readonly maxZ = 34;

  constructor() {
    this.buildTerrain();
    this.buildSerkinStorefront();
    this.buildParkingLotProps();
    this.buildPerimeterBarriersAndTown();
  }

  private buildTerrain(): void {
    const earthMat = new THREE.MeshStandardMaterial({ color: 0xc2ab82, roughness: 0.94 });
    const outerEarth = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), earthMat);
    outerEarth.rotation.x = -Math.PI / 2;
    outerEarth.position.y = -0.35;
    outerEarth.receiveShadow = true;
    this.root.add(outerEarth);

    const parkTex = getParkingAsphaltTexture();
    parkTex.repeat.set(5, 4);
    const asphaltMat = new THREE.MeshStandardMaterial({ map: parkTex, roughness: 0.88 });
    const lotMesh = new THREE.Mesh(new THREE.BoxGeometry(74, 0.4, 64), asphaltMat);
    lotMesh.position.set(0, -0.2, 3);
    lotMesh.receiveShadow = true;
    this.root.add(lotMesh);

    const plazaTex = getLimestonePlazaTexture();
    plazaTex.repeat.set(6, 2);
    const sidewalkMat = new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.85 });
    const serkinApron = new THREE.Mesh(new THREE.BoxGeometry(74, 0.48, 14), sidewalkMat);
    serkinApron.position.set(0, -0.14, -27);
    serkinApron.receiveShadow = true;
    this.root.add(serkinApron);
  }

  private buildSerkinStorefront(): void {
    const creamFacade = new THREE.MeshStandardMaterial({ color: 0xefe2c4, roughness: 0.8 });
    const darkGreen = new THREE.MeshStandardMaterial({ color: 0x164a2d, roughness: 0.6 });
    const counterWarm = new THREE.MeshStandardMaterial({
      color: 0xffdf94,
      emissive: 0xe69728,
      emissiveIntensity: 0.48,
      roughness: 0.5,
    });
    const awningMat = new THREE.MeshStandardMaterial({ map: getAwningTexture('#15472b', '#f5e7c4'), roughness: 0.78 });
    const signMat = new THREE.MeshBasicMaterial({ map: getSerkinSignTexture() });

    const g = new THREE.Group();
    g.position.set(-2, 0, -34.5);

    // Main two-storey limestone corner building of Is-Serkin (Crystal Palace Bar)
    const upperBlock = new THREE.Mesh(new THREE.BoxGeometry(22, 8.2, 9), creamFacade);
    upperBlock.position.set(0, 4.1, 0);
    upperBlock.castShadow = true;
    upperBlock.receiveShadow = true;

    // Iconic large Is-Serkin sign board
    const sign = new THREE.Mesh(new THREE.BoxGeometry(15.5, 2.3, 0.28), signMat);
    sign.position.set(0, 4.6, 4.65);

    // Green timber doorways & warm glowing pastizzi display window
    const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.9, 0.35), darkGreen);
    leftDoor.position.set(-6.5, 1.45, 4.55);
    const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.9, 0.35), darkGreen);
    rightDoor.position.set(6.5, 1.45, 4.55);

    const pastizziWindow = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.9, 0.35), counterWarm);
    pastizziWindow.position.set(0, 1.9, 4.55);
    const windowTrim = new THREE.Mesh(new THREE.BoxGeometry(7.8, 1.0, 0.65), darkGreen);
    windowTrim.position.set(0, 0.5, 4.7);

    // Traditional striped awning protruding over outdoor tea tables
    const awning = new THREE.Mesh(new THREE.BoxGeometry(20, 0.22, 3.6), awningMat);
    awning.position.set(0, 3.25, 6.2);
    awning.rotation.x = 0.2;
    awning.castShadow = true;

    // Upper Maltese gallarija balcony
    const balcony = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 1.4), darkGreen);
    balcony.position.set(0, 6.8, 4.9);

    g.add(upperBlock, sign, leftDoor, rightDoor, pastizziWindow, windowTrim, awning, balcony);
    this.root.add(g);

    this.staticObstacles.push({
      kind: 'box',
      minX: -13.4,
      maxX: 9.4,
      minZ: -39.2,
      maxZ: -29.2,
      label: 'Is-Serkin Storefront',
    });

    // Server NPC inside pastizzi hatch + regulars sipping tea ("bala te'") at outdoor café tables
    const baker = createSimpleNpcMesh(0xffffff, 0x222933, true);
    baker.group.position.set(-2, 0.35, -29.8);
    this.root.add(baker.group);
    this.animatedNpcs.push(baker);

    const tableMat = new THREE.MeshStandardMaterial({ color: 0x35423a, roughness: 0.6 });
    for (const tx of [-9.5, -5.0, 3.8, 8.2]) {
      const table = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.08, 12), tableMat);
      table.position.set(tx, 0.78, -26.4);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.2, 0.78, 8), tableMat);
      leg.position.set(tx, 0.39, -26.4);
      this.root.add(table, leg);

      const patron = createSimpleNpcMesh(tx < 0 ? 0x3b6998 : 0xb5533c, 0x35322c, true);
      patron.group.position.set(tx + 0.9, 0, -26.2);
      patron.group.rotation.y = -Math.PI / 2;
      this.root.add(patron.group);
      this.animatedNpcs.push(patron);
    }

    // Flanking adjacent Rabat shopfronts (tea & pastry street strip)
    const marFacade = new THREE.MeshStandardMaterial({ map: getMalteseBuildingTexture('#21614c'), roughness: 0.84 });
    const leftShop = new THREE.Mesh(new THREE.BoxGeometry(22, 8.5, 11), marFacade);
    leftShop.position.set(-25, 4.25, -35);
    const rightShop = new THREE.Mesh(new THREE.BoxGeometry(24, 9.0, 11), marFacade);
    rightShop.position.set(22, 4.5, -35);
    this.root.add(leftShop, rightShop);
  }

  private buildParkingLotProps(): void {
    // Generously spaced parked Maltese cars so players weave naturally around them
    const carSpecs: { x: number; z: number; rot: number; col: number }[] = [
      { x: -22, z: -8, rot: 0.04, col: 0xd93829 },
      { x: -12, z: -8, rot: -0.03, col: 0xe6e8eb },
      { x: 14, z: -9, rot: 0.05, col: 0x2a6fb8 },
      { x: 24, z: -9, rot: -0.04, col: 0x626b73 },
      { x: -21, z: 16, rot: Math.PI + 0.03, col: 0xf0be32 },
      { x: 16, z: 16, rot: Math.PI - 0.05, col: 0x2d8a5e },
      { x: 26, z: 16, rot: Math.PI, col: 0xd0d4da },
    ];
    for (const c of carSpecs) {
      const mesh = createParkedCarMesh(c.col);
      mesh.position.set(c.x, 0, c.z);
      mesh.rotation.y = c.rot;
      this.root.add(mesh);
      this.staticObstacles.push({
        kind: 'box',
        minX: c.x - 1.15,
        maxX: c.x + 1.15,
        minZ: c.z - 2.25,
        maxZ: c.z + 2.25,
        label: 'Parked Car',
      });
    }

    // Mediterranean carob/olive trees on perimeter islands & Rabat streetlamps
    for (const [tx, tz] of [
      [-31, -22],
      [31, -22],
      [-31, 4],
      [31, 4],
      [-30, 29],
      [30, 29],
    ] as [number, number][]) {
      const tree = createTreeMesh(true, 1.05);
      tree.position.set(tx, 0, tz);
      this.root.add(tree);
      this.staticObstacles.push({ kind: 'circle', x: tx, z: tz, radius: 1.4, label: 'Tree' });
    }

    for (const [lx, lz] of [
      [-18, -22],
      [18, -22],
      [-26, 2],
      [26, 2],
      [-18, 28],
      [18, 28],
    ] as [number, number][]) {
      const lamp = createStreetLampMesh();
      lamp.group.position.set(lx, 0, lz);
      this.root.add(lamp.group);
      this.lampBulbs.push(lamp.bulbMat);
    }
  }

  private buildPerimeterBarriersAndTown(): void {
    // Metal barriers enclosing all edges of the Rabat Car Park
    for (let x = -33; x <= 33; x += 4.4) {
      const bSouth = createPoliceBarrier(4.0);
      bSouth.position.set(x, 0, 34.4);
      this.root.add(bSouth);

      if (Math.abs(x) > 12) {
        const bNorth = createPoliceBarrier(4.0);
        bNorth.position.set(x, 0, -29.2);
        this.root.add(bNorth);
      }
    }
    for (let z = -27; z <= 32; z += 4.4) {
      const bWest = createPoliceBarrier(4.0);
      bWest.position.set(-35.4, 0, z);
      bWest.rotation.y = Math.PI / 2;
      const bEast = createPoliceBarrier(4.0);
      bEast.position.set(35.4, 0, z);
      bEast.rotation.y = Math.PI / 2;
      this.root.add(bWest, bEast);
    }

    // Surrounding Rabat & Mdina town blocks behind the barriers
    const facades = [
      new THREE.MeshStandardMaterial({ map: getMalteseBuildingTexture('#21614c'), roughness: 0.85 }),
      new THREE.MeshStandardMaterial({ map: getMalteseBuildingTexture('#6e2c26'), roughness: 0.85 }),
      new THREE.MeshStandardMaterial({ map: getMalteseBuildingTexture('#274c73'), roughness: 0.85 }),
    ];
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const dist = 62 + (i % 3) * 10;
      const bx = Math.cos(ang) * dist;
      const bz = Math.sin(ang) * dist;
      const bh = 11 + (i % 4) * 3;
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(16, bh, 15), facades[i % 3]);
      bldg.position.set(bx, bh * 0.5, bz);
      bldg.rotation.y = -ang + Math.PI / 2;
      this.root.add(bldg);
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
  resetBusState(): void {}
  prepareForEndless(): void {}
  triggerExtractionBus(): void {}
  startBusDeparture(): void {}
  isBusReadyForBoarding(): boolean {
    return false;
  }

  setNightMode(enabled: boolean): void {
    for (const bulb of this.lampBulbs) {
      bulb.emissiveIntensity = enabled ? 2.4 : 0.15;
    }
  }

  getMinimapTransform(w: number, h: number): { toMx: (x: number) => number; toMz: (z: number) => number } {
    return {
      toMx: (x: number) => ((x + 38) / 76) * w,
      toMz: (z: number) => ((z + 36) / 74) * h,
    };
  }

  drawMinimap(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const { toMx, toMz } = this.getMinimapTransform(w, h);
    ctx.fillStyle = '#18242e';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#3a414a';
    ctx.fillRect(toMx(-35), toMz(-28), toMx(35) - toMx(-35), toMz(34) - toMz(-28));

    // Is-Serkin Storefront
    ctx.fillStyle = '#1e7844';
    ctx.fillRect(toMx(-13), toMz(-35), toMx(9) - toMx(-13), toMz(-29) - toMz(-35));

    // Parked car markers
    ctx.fillStyle = '#8fa4b8';
    for (const obs of this.staticObstacles) {
      if (obs.kind === 'box' && obs.label === 'Parked Car') {
        ctx.fillRect(toMx(obs.minX), toMz(obs.minZ), Math.max(3, toMx(obs.maxX) - toMx(obs.minX)), Math.max(4, toMz(obs.maxZ) - toMz(obs.minZ)));
      }
    }
  }

  update(dt: number): void {
    this.elapsed += dt;
    for (const npc of this.animatedNpcs) {
      npc.rightArm.rotation.x = Math.sin(this.elapsed * 2.4 + npc.phase) * 0.2 - 0.15;
      npc.head.rotation.y = Math.sin(this.elapsed * 1.3 + npc.phase) * 0.24;
    }
  }
}
