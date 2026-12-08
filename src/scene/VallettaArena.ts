import * as THREE from 'three';
import type { ArenaObstacle } from '../types';
import {
  getAwningTexture,
  getBastionStoneTexture,
  getBaySignTexture,
  getBurgerKingSignTexture,
  getLimestonePlazaTexture,
  getMalteseBuildingTexture,
  getTallinjaLedTexture,
  getTallinjaSideTexture,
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
 * - South: Curved Turnaround Loop & Flanking Stairs -> Sunken Bus Terminus Canyon (Bay A4)
 */
export class VallettaArena {
  readonly root = new THREE.Group();

  private readonly staticObstacles: ArenaObstacle[] = [];
  private readonly zoneGates: DynamicZoneGate[] = [];
  private readonly waterDrops: WaterDrop[] = [];
  private readonly waterRipples: WaterRipple[] = [];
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
  readonly extractionPos = new THREE.Vector3(0, 0, 74.5);

  constructor() {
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
    const earth = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), earthMat);
    earth.rotation.x = -Math.PI / 2;
    earth.position.set(0, -1.25, -18);
    earth.receiveShadow = true;
    this.root.add(earth);

    const seaMat = new THREE.MeshStandardMaterial({
      color: 0x1e86ad,
      roughness: 0.35,
      metalness: 0.12,
    });
    const sea = new THREE.Mesh(new THREE.RingGeometry(185, 720, 48), seaMat);
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(0, -1.45, -18);
    this.root.add(sea);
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
    this.staticObstacles.push({ kind: 'box', minX: -22.7, maxX: -21.3, minZ: -34.7, maxZ: -33.3, label: 'Phone Box' });

    // Pastizzerija & Tallinja Kiosks on the spacious circular plaza flanks
    this.addKiosk(-26, 4, 5.8, 3.4, '#b6352d', '#f7edd4', 'Pastizzerija Il-Kjosk');
    this.addKiosk(26, 4, 5.6, 3.3, '#118a62', '#f7edd4', 'Tallinja Ticket Booth');
  }

  /** Interlocking galvanized steel Malta Police crowd-control barriers. */
  private createPoliceBarrier(length = 2.6): THREE.Group {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xb7c2cc, metalness: 0.72, roughness: 0.32 });
    const blueStripeMat = new THREE.MeshStandardMaterial({ color: 0x164a8a, roughness: 0.5 });
    const g = new THREE.Group();

    const frameTop = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, length, 8), steelMat);
    frameTop.rotation.z = Math.PI / 2;
    frameTop.position.y = 1.05;
    const frameBot = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, length, 8), steelMat);
    frameBot.rotation.z = Math.PI / 2;
    frameBot.position.y = 0.25;
    g.add(frameTop, frameBot);

    const bars = Math.max(4, Math.floor(length / 0.35));
    for (let i = 0; i < bars; i++) {
      const bx = -length * 0.45 + (i / (bars - 1)) * (length * 0.9);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.82, 6), steelMat);
      bar.position.set(bx, 0.65, 0);
      g.add(bar);
    }

    // Side legs & flared feet
    for (const sx of [-length * 0.48, length * 0.48]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.06, 8), steelMat);
      leg.position.set(sx, 0.53, 0);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.55), steelMat);
      foot.position.set(sx, 0.025, 0);
      g.add(leg, foot);
    }

    // Small Malta Police plate in the center
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 0.06), blueStripeMat);
    plate.position.set(0, 0.86, 0);
    g.add(plate);
    return g;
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
    this.staticObstacles.push({ kind: 'circle', x: fx, z: fz, radius: 5.75, label: 'Triton Fountain' });
  }

  /**
   * Walkable North Valletta Entry:
   * City Gate Bridge (over Valletta Ditch) -> City Gate Breach -> Freedom Square & Parliament House
   * -> Royal Opera House Ruins -> Republic Street ending right at BURGER KING VALLETTA!
   */
  private buildNorthBridgeToBurgerKing(): void {
    const plazaMat = new THREE.MeshStandardMaterial({ map: getLimestonePlazaTexture(), roughness: 0.85 });
    const bastionMat = new THREE.MeshStandardMaterial({ map: getBastionStoneTexture(), color: 0xeddcb8, roughness: 0.86 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xe6d2aa, roughness: 0.8 });
    const ditchMat = new THREE.MeshStandardMaterial({ color: 0x5c6648, roughness: 0.95 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x9aa6b2, metalness: 0.65, roughness: 0.35 });

    // Deep Valletta Ditch (Il-Foss) spanning beneath the bridge at z = -64
    const ditch = new THREE.Mesh(new THREE.BoxGeometry(190, 0.4, 18), ditchMat);
    ditch.position.set(0, -6.5, -64);
    ditch.receiveShadow = true;
    this.root.add(ditch);

    // Towering flanking Valletta Bastions at z = -65 (with open 12m City Gate breach!)
    const leftBastion = new THREE.Mesh(new THREE.BoxGeometry(68, 11.5, 11), bastionMat);
    leftBastion.position.set(-40.5, 4.6, -66);
    leftBastion.castShadow = true;
    leftBastion.receiveShadow = true;
    const rightBastion = new THREE.Mesh(new THREE.BoxGeometry(68, 11.5, 11), bastionMat);
    rightBastion.position.set(40.5, 4.6, -66);
    rightBastion.castShadow = true;
    rightBastion.receiveShadow = true;
    this.root.add(leftBastion, rightBastion);

    // Walkable Renzo Piano City Gate Bridge (x in [-6, 6], z in [-54, -74])
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.65, 22), trimMat);
    bridgeDeck.position.set(0, -0.32, -64);
    bridgeDeck.receiveShadow = true;
    this.root.add(bridgeDeck);

    // Bridge side balustrades + City Gate monumental steel blades
    for (const sx of [-5.8, 5.8]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.15, 20), steelMat);
      rail.position.set(sx, 0.58, -64);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.6, 12.2, 5.5), trimMat);
      blade.position.set(sx + Math.sign(sx) * 0.6, 6.0, -67);
      blade.castShadow = true;
      this.root.add(rail, blade);
    }

    // Maltese Flag flying above City Gate
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 5.0, 10), steelMat);
    pole.position.set(-6.8, 14.5, -66);
    this.root.add(pole);
    const flagW = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 0.08), new THREE.MeshStandardMaterial({ color: 0xf8f8f8 }));
    flagW.position.set(-6.05, 16.1, -66);
    const flagR = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 0.08), new THREE.MeshStandardMaterial({ color: 0xcf232b }));
    flagR.position.set(-4.75, 16.1, -66);
    this.root.add(flagW, flagR);
    this.flagMeshes.push(flagW, flagR);

    // Freedom Square & Republic Street paved ground up to Burger King (z in [-73, -124])
    const northSquare = new THREE.Mesh(new THREE.BoxGeometry(40, 0.5, 53), plazaMat);
    northSquare.position.set(0, -0.25, -99);
    northSquare.receiveShadow = true;
    this.root.add(northSquare);

    // Malta Parliament House on East side of Freedom Square (x = 20..34, z = -76..-98)
    const parliamentBody = new THREE.Mesh(new THREE.BoxGeometry(14, 10.5, 22), trimMat);
    parliamentBody.position.set(25.5, 7.6, -86);
    parliamentBody.castShadow = true;
    this.root.add(parliamentBody);
    for (let pz = -94; pz <= -78; pz += 4) {
      const piloti = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 3.2, 10), trimMat);
      piloti.position.set(19.6, 1.6, pz);
      this.root.add(piloti);
    }

    // Royal Opera House (Pjazza Teatru Rjal) classical columns on East Republic St (z = -102..-114)
    const operaStage = new THREE.Mesh(new THREE.BoxGeometry(12, 0.9, 13), trimMat);
    operaStage.position.set(24, 0.45, -108);
    this.root.add(operaStage);
    for (let cz = -113; cz <= -103; cz += 3.2) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 7.8, 12), trimMat);
      col.position.set(19.5, 4.2, cz);
      col.castShadow = true;
      this.root.add(col);
    }

    // West Cavalier Staircase & Maltese townhouses lining Freedom Square & Republic St
    for (let sz = -78; sz >= -118; sz -= 10) {
      const house = new THREE.Mesh(
        new THREE.BoxGeometry(14, 12 + (Math.abs(sz) % 3) * 2, 9.5),
        new THREE.MeshStandardMaterial({ map: getMalteseBuildingTexture(sz % 20 === 0 ? '#6e2c26' : '#21614c'), roughness: 0.82 })
      );
      house.position.set(-25.5, 6, sz);
      house.castShadow = true;
      this.root.add(house);
    }

    // Police barriers lining Freedom Square & Republic Street sides
    for (let bz = -77; bz >= -117; bz -= 5) {
      const bL = this.createPoliceBarrier(4.4);
      bL.position.set(-18.2, 0, bz);
      bL.rotation.y = Math.PI / 2;
      const bR = this.createPoliceBarrier(4.4);
      bR.position.set(18.2, 0, bz);
      bR.rotation.y = Math.PI / 2;
      this.root.add(bL, bR);
    }

    // BURGER KING VALLETTA (36 Republic Street) closing the northern avenue at z = -124!
    const bkFacade = new THREE.Mesh(
      new THREE.BoxGeometry(36, 13.5, 10),
      new THREE.MeshStandardMaterial({ map: getMalteseBuildingTexture('#21614c'), roughness: 0.82 })
    );
    bkFacade.position.set(0, 6.75, -126);
    bkFacade.castShadow = true;
    this.root.add(bkFacade);

    const bkStorefront = new THREE.Mesh(
      new THREE.BoxGeometry(18, 4.4, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x3b1f14, roughness: 0.6 })
    );
    bkStorefront.position.set(0, 2.2, -121.2);
    const bkSign = new THREE.Mesh(
      new THREE.BoxGeometry(11.5, 4.6, 0.3),
      new THREE.MeshBasicMaterial({ map: getBurgerKingSignTexture() })
    );
    bkSign.position.set(0, 6.4, -120.7);
    const bkGlow = new THREE.Mesh(
      new THREE.BoxGeometry(14, 2.8, 0.2),
      new THREE.MeshStandardMaterial({ color: 0xffd578, emissive: 0xd9841c, emissiveIntensity: 0.65 })
    );
    bkGlow.position.set(0, 1.8, -120.0);
    this.root.add(bkStorefront, bkSign, bkGlow);

    // Police barriers cleanly sealing Republic St right in front of Burger King (z = -119.5)
    for (let bx = -15; bx <= 15; bx += 4.3) {
      const bar = this.createPoliceBarrier(4.0);
      bar.position.set(bx, 0, -119.6);
      this.root.add(bar);
    }
  }

  private buildTurnaroundAndBusTerminus(): void {
    const plazaMat = new THREE.MeshStandardMaterial({ map: getLimestonePlazaTexture(), roughness: 0.85 });
    const tarmacMat = new THREE.MeshStandardMaterial({ map: getTarmacTexture(), roughness: 0.9 });

    // Flanking sidewalks along Turnaround & Sunken Bus Terminus (z = 26..92)
    const eastWalk = new THREE.Mesh(new THREE.BoxGeometry(16, 0.48, 78), plazaMat);
    eastWalk.position.set(18.5, -0.24, 65);
    eastWalk.receiveShadow = true;
    const westWalk = new THREE.Mesh(new THREE.BoxGeometry(16, 0.48, 78), plazaMat);
    westWalk.position.set(-18.5, -0.24, 65);
    westWalk.receiveShadow = true;
    this.root.add(eastWalk, westWalk);

    // Sunken tarmac bus corridor
    const busRoad = new THREE.Mesh(new THREE.BoxGeometry(22.5, 0.36, 94), tarmacMat);
    busRoad.position.set(0, -0.21, 88);
    busRoad.receiveShadow = true;
    this.root.add(busRoad);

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

    // Bay canopies along the sunken bus terminus canyon (z = 56..98)
    this.addCantileveredBayCanopy(-12.2, 71, 28, true, 'B2', false);
    this.addCantileveredBayCanopy(12.2, 71, 28, false, 'A4', true);
    this.addCantileveredBayCanopy(-12.2, 102, 26, true, 'B4', false);
    this.addCantileveredBayCanopy(12.2, 102, 26, false, 'A6', false);

    this.staticObstacles.push(
      { kind: 'box', minX: -14.2, maxX: -11.0, minZ: 56.5, maxZ: 84.0, label: 'West Bay Canopy' },
      { kind: 'box', minX: 11.0, maxX: 14.2, minZ: 56.5, maxZ: 84.0, label: 'East Bay Canopy' }
    );

    // Parked Tallinja buses along turnaround loop & terminus
    const loopBusLeft = this.createTallinjaBusMesh(false);
    loopBusLeft.position.set(-9.6, 0, 42);
    loopBusLeft.rotation.y = 0.25;
    this.root.add(loopBusLeft);
    this.staticObstacles.push({ kind: 'box', minX: -11.5, maxX: -7.7, minZ: 37.7, maxZ: 46.3, label: 'Tallinja Bus' });

    const loopBusRight = this.createTallinjaBusMesh(false);
    loopBusRight.position.set(9.6, 0, 43);
    loopBusRight.rotation.y = -0.35;
    this.root.add(loopBusRight);
    this.staticObstacles.push({ kind: 'box', minX: 7.7, maxX: 11.5, minZ: 38.5, maxZ: 47.3, label: 'Tallinja Bus' });

    const bayBusL = this.createTallinjaBusMesh(false);
    bayBusL.position.set(-8.2, 0, 69);
    this.root.add(bayBusL);
    this.staticObstacles.push({ kind: 'box', minX: -9.8, maxX: -6.6, minZ: 64.2, maxZ: 73.6, label: 'Tallinja Bay Bus' });

    // Southern exit blocker Tallinja buses
    const endBlockL = this.createTallinjaBusMesh(false);
    endBlockL.position.set(-5.8, 0, 83.5);
    endBlockL.rotation.y = Math.PI / 2 - 0.12;
    const endBlockR = this.createTallinjaBusMesh(false);
    endBlockR.position.set(5.8, 0, 83.5);
    endBlockR.rotation.y = -Math.PI / 2 + 0.12;
    this.root.add(endBlockL, endBlockR);
    this.staticObstacles.push({ kind: 'box', minX: -11.2, maxX: 11.2, minZ: 81.4, maxZ: 86.0, label: 'Terminus Buses' });

    for (const [bx, bz, ry] of [
      [-6.5, 95, 0.05],
      [6.8, 97, 0.08],
      [0.2, 106, 0],
      [-5.5, 116, -0.15],
      [5.5, 118, 0.15],
    ] as [number, number, number][]) {
      const b = this.createTallinjaBusMesh(false);
      b.position.set(bx, 0, bz);
      b.rotation.y = ry;
      this.root.add(b);
    }

    // Hero Route 82 (Paola / MCAST) Tallinja bus
    this.heroBus = this.createTallinjaBusMesh(true);
    this.heroBus.position.set(4.8, 0, 118);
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
          { kind: 'box', minX: -28, maxX: 28, minZ: spec.z - 1.6, maxZ: spec.z + 1.6, label: 'Zone Gate' },
        ],
      });
    }
  }

  private buildSurroundingCityscape(): void {
    const bastionMat = new THREE.MeshStandardMaterial({ map: getBastionStoneTexture(), color: 0xf2e1be, roughness: 0.86 });
    const lawnMat = new THREE.MeshStandardMaterial({ color: 0x678f3c, roughness: 0.92 });
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x454c54, roughness: 0.88 });
    const facadeTeal = new THREE.MeshStandardMaterial({ map: getMalteseBuildingTexture('#21614c'), roughness: 0.82 });
    const facadeMaroon = new THREE.MeshStandardMaterial({ map: getMalteseBuildingTexture('#6e2c26'), roughness: 0.82 });
    const facadeBlue = new THREE.MeshStandardMaterial({ map: getMalteseBuildingTexture('#274c73'), roughness: 0.82 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe6d2aa, roughness: 0.84 });
    const facades = [facadeTeal, facadeMaroon, facadeBlue];

    // East Valletta Bastion wall along the bus terminus
    const eastBastion = new THREE.Mesh(new THREE.BoxGeometry(30, 14.5, 130), bastionMat);
    eastBastion.position.set(37, 7.2, 65);
    eastBastion.castShadow = true;
    eastBastion.receiveShadow = true;
    this.root.add(eastBastion);

    for (let i = 0; i < 8; i++) {
      const bh = 13 + (i % 3) * 4;
      const b = new THREE.Mesh(new THREE.BoxGeometry(16, bh, 15), facades[i % 3]);
      b.position.set(60 + (i % 2) * 8, bh * 0.5 + 8, -10 + i * 18);
      this.root.add(b);
    }

    // West Floriana lawn, retaining wall, & upper car-park viaduct
    const westWall = new THREE.Mesh(new THREE.BoxGeometry(4.5, 8.5, 120), bastionMat);
    westWall.position.set(-25, 4.2, 65);
    this.root.add(westWall);

    const westLawn = new THREE.Mesh(new THREE.BoxGeometry(46, 1.2, 160), lawnMat);
    westLawn.position.set(-54, 0.2, 30);
    westLawn.receiveShadow = true;
    this.root.add(westLawn);

    for (let tz = -35; tz <= 105; tz += 18) {
      this.addMediterraneanTree(-48 - (tz % 4), tz, false, 1.3, false);
    }

    const viaduct = new THREE.Mesh(new THREE.BoxGeometry(24, 9.2, 95), bastionMat);
    viaduct.position.set(-66, 4.6, 75);
    this.root.add(viaduct);
    const viaductDeck = new THREE.Mesh(new THREE.BoxGeometry(22, 0.3, 92), roadMat);
    viaductDeck.position.set(-66, 9.3, 75);
    this.root.add(viaductDeck);

    // Far North Valletta skyline behind Burger King
    for (let nx = -68; nx <= 68; nx += 18) {
      const bh = 15 + (Math.abs(nx) % 4) * 3;
      const b = new THREE.Mesh(new THREE.BoxGeometry(16, bh, 16), facades[Math.abs(nx) % 3]);
      b.position.set(nx, bh * 0.5, -142);
      this.root.add(b);
    }

    // Far South Floriana skyline & St. Publius Church dome + spires
    for (let sx = -76; sx <= 76; sx += 17) {
      const bh = 13 + (Math.abs(sx) % 4) * 3;
      const b = new THREE.Mesh(new THREE.BoxGeometry(15, bh, 15), facades[Math.abs(sx) % 3]);
      b.position.set(sx, bh * 0.5, 145);
      this.root.add(b);
    }
    const churchBody = new THREE.Mesh(new THREE.BoxGeometry(18, 16, 16), stoneMat);
    churchBody.position.set(6, 8, 152);
    const churchDome = new THREE.Mesh(
      new THREE.SphereGeometry(5.5, 18, 12),
      new THREE.MeshStandardMaterial({ color: 0xb8523d, roughness: 0.65 })
    );
    churchDome.position.set(6, 18, 152);
    const spireL = new THREE.Mesh(new THREE.ConeGeometry(2.0, 9, 8), stoneMat);
    spireL.position.set(-2, 20, 146);
    const spireR = new THREE.Mesh(new THREE.ConeGeometry(2.0, 9, 8), stoneMat);
    spireR.position.set(14, 20, 146);
    this.root.add(churchBody, churchDome, spireL, spireR);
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
    });
  }

  private addMediterraneanTree(x: number, z: number, withPlanter = true, scale = 1.0, collider = true): void {
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd9c297, roughness: 0.84 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6e5136, roughness: 0.9 });
    const leafMatA = new THREE.MeshStandardMaterial({ color: 0x567d39, roughness: 0.85 });
    const leafMatB = new THREE.MeshStandardMaterial({ color: 0x6f9448, roughness: 0.85 });

    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(scale);

    if (withPlanter) {
      const planter = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.4, 0.72, 16), stoneMat);
      planter.position.y = 0.36;
      planter.castShadow = true;
      planter.receiveShadow = true;
      g.add(planter);
    }

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 2.2, 10), trunkMat);
    trunk.position.y = withPlanter ? 1.45 : 1.1;
    trunk.castShadow = true;
    g.add(trunk);

    const baseY = withPlanter ? 2.8 : 2.5;
    for (const [px, py, pz, r, useA] of [
      [0, baseY, 0, 1.55, true],
      [-0.85, baseY - 0.15, 0.45, 1.05, false],
      [0.85, baseY - 0.1, -0.35, 1.1, false],
      [0.15, baseY + 0.7, 0.2, 1.0, true],
    ] as [number, number, number, number, boolean][]) {
      const canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), useA ? leafMatA : leafMatB);
      canopy.position.set(px, py, pz);
      canopy.castShadow = true;
      g.add(canopy);
    }

    this.root.add(g);
    if (collider) {
      this.staticObstacles.push({ kind: 'circle', x, z, radius: 1.35 * scale, label: 'Tree' });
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
    const bus = new THREE.Group();
    const sideMat = new THREE.MeshStandardMaterial({ map: getTallinjaSideTexture(), roughness: 0.45 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f5, roughness: 0.5 });
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x52c43e, roughness: 0.45 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x1c2d3b, roughness: 0.18, metalness: 0.15 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: 0.85 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.65, 9.2), sideMat);
    body.position.y = 1.82;
    body.castShadow = true;
    body.receiveShadow = true;
    bus.add(body);

    const acPod = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.34, 4.6), roofMat);
    acPod.position.set(0, 3.28, -0.4);
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 1.1), glassMat);
    hatch.position.set(0, 3.2, 2.9);
    bus.add(acPod, hatch);

    const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(2.82, 0.72, 0.32), greenMat);
    frontTrim.position.set(0, 0.88, -4.52);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.35, 0.14), glassMat);
    windshield.position.set(0, 2.05, -4.56);
    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.05, 0.14), glassMat);
    rearGlass.position.set(0, 2.25, 4.56);
    bus.add(frontTrim, windshield, rearGlass);

    if (isHero) {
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
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.34, 14), wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.48, wz);
      bus.add(wheel);
    }

    return bus;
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
   * - Republic St & Freedom Square up to Burger King (z in [-118.5, -73], x in [-17.4, 17.4])
   * - Walkable City Gate Bridge (z in [-75, -53], x in [-5.3, 5.3])
   * - Enlarged Circular Triton Square (r = 42.6 around (0, -14))
   * - South Turnaround Loop (zone >= 1, z in [24, 54], x in [-22, 22])
   * - Sunken Bus Terminus Canyon (zone >= 2, z in [52, 81], x in [-10.5, 10.5])
   */
  constrainPoint(x: number, z: number, radius: number, zoneIndex: number): { x: number; z: number } {
    let rx = x;
    let rz = Math.max(-118.5 + radius, z);

    const maxSouth = zoneIndex === 0 ? 29.0 : zoneIndex === 1 ? 52.8 : 80.8;
    rz = Math.min(maxSouth - radius, rz);

    if (rz <= -73.5) {
      // Freedom Square & Republic Street up to Burger King
      rx = Math.max(-17.4 + radius, Math.min(17.4 - radius, rx));
    } else if (rz < -54.0) {
      // City Gate Bridge over Valletta Ditch
      rx = Math.max(-5.3 + radius, Math.min(5.3 - radius, rx));
    } else if (rz <= 27.5) {
      // Giant Circular Triton Square (with open bridge entry at north & bus exit at south)
      const inNorthEntry = rz < -48 && Math.abs(rx) < 5.3;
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
      rx = Math.max(-10.5 + radius, Math.min(10.5 - radius, rx));
    }

    return { x: rx, z: rz };
  }

  setZone(zoneIndex: number): void {
    this.activeZone = zoneIndex;
    for (let i = 0; i < this.zoneGates.length; i++) {
      if (i < zoneIndex) {
        this.zoneGates[i].opened = true;
      }
    }
  }

  resetBusState(): void {
    this.busActive = false;
    this.busArrived = false;
    this.busDeparting = false;
    this.busProgress = 0;
    this.heroBus.visible = false;
    this.heroBus.position.set(4.8, 0, 118);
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

  triggerExtractionBus(): void {
    this.busActive = true;
    this.busArrived = false;
    this.busDeparting = false;
    this.busProgress = 0;
    this.heroBus.visible = true;
    this.heroBus.position.set(4.8, 0, 118);
  }

  startBusDeparture(): void {
    this.busDeparting = true;
    this.extractionPad.visible = false;
  }

  isBusReadyForBoarding(): boolean {
    return this.busArrived && !this.busDeparting;
  }

  getZoneBounds(zoneIndex: number): { minX: number; maxX: number; minZ: number; maxZ: number } {
    const zMax = zoneIndex === 0 ? 29.0 : zoneIndex === 1 ? 52.8 : 80.8;
    return {
      minX: -43.0,
      maxX: 43.0,
      minZ: -118.5,
      maxZ: zMax,
    };
  }

  getObstacles(zoneIndex = this.activeZone): readonly ArenaObstacle[] {
    const activeGateObstacles: ArenaObstacle[] = [];
    for (let i = 0; i < this.zoneGates.length; i++) {
      if (i >= zoneIndex) {
        activeGateObstacles.push(...this.zoneGates[i].colliders);
      }
    }
    return [...this.staticObstacles, ...activeGateObstacles];
  }

  getZoneIndex(): number {
    return this.activeZone;
  }

  update(dt: number): void {
    this.elapsed += dt;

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
      this.heroBus.position.z = 118 - 43.5 * ease;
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
