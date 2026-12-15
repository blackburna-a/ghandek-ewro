import { streetDetail } from './StreetDetail';
import * as THREE from 'three';
import { PALETTE, createStylizedMaterial } from '../data/artDirection';
import type { ArenaObstacle, MapId } from '../types';
import { getAwningTexture, getLimestonePlazaTexture, getMalteseBuildingTexture, getTarmacTexture } from '../utils/textures';
import {
  type AnimatedNpc,
  type StreetLampHandle,
  createBushMesh,
  createKioskWithCashier,
  createPastryStallMesh,
  createPoliceBarrier,
  createSimpleNpcMesh,
  createStreetLampMesh,
  createStreetSignProp,
  createTallinjaBusMesh,
  createTreeMesh,
} from './ArenaProps';
import type { GameArena } from './ArenaTypes';

function createSignCanvasTexture(
  w: number,
  h: number,
  bgHex: string,
  borderHex: string,
  line1: string,
  line2: string,
  line3 = '',
  l1Color = '#ffd859',
  l2Color = '#ffffff'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, w - 10, h - 10);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = l1Color;
  ctx.font = `900 ${line3 ? 34 : 36}px Outfit, Segoe UI, sans-serif`;
  ctx.fillText(line1, w / 2, line3 ? h * 0.27 : line2 ? h * 0.36 : h * 0.5);

  if (line2) {
    ctx.fillStyle = l2Color;
    ctx.font = `bold ${line3 ? 19 : 21}px Outfit, Segoe UI, sans-serif`;
    ctx.fillText(line2, w / 2, line3 ? h * 0.56 : h * 0.72);
  }
  if (line3) {
    ctx.fillStyle = '#ffe59d';
    ctx.font = 'bold 18px Outfit, Segoe UI, sans-serif';
    ctx.fillText(line3, w / 2, h * 0.8);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Map 6: Raħal Ġdid (Paola) — Christ the King Basilica, Pjazza Raħal Ġdid & MCAST Paola Campus.
 * - North: Twin-bell-tower Christ the King Basilica (Il-Knisja ta' Kristu Re), dome & stepped parvis
 * - Center/West: Limestone Pjazza Raħal Ġdid with green & terracotta gallariji townhouses, lamps & benches
 * - Junction: Prominent Il-Maħmuġa food truck with exaggerated signage, bulb strip & queue barricades
 * - South-East: Triq il-Perit Dom Mintoff leading to MCAST Paola Main Campus arched limestone gate & bus bay
 */
export class RahalGdidArena implements GameArena {
  readonly mapId: MapId = 'rahal_gdid';
  readonly hasZones = false;
  readonly root = new THREE.Group();
  readonly extractionPos = new THREE.Vector3(24.0, 0, 23.0);
  readonly playerSpawnPos = new THREE.Vector3(-8.5, 0, -2.0);

  private readonly staticObstacles: ArenaObstacle[] = [];
  private readonly animatedNpcs: AnimatedNpc[] = [];
  private readonly streetLamps: StreetLampHandle[] = [];
  private readonly lampPools: THREE.MeshBasicMaterial[] = [];
  private readonly basilicaGlowMats: THREE.MeshStandardMaterial[] = [];
  private readonly windowGlowMats: THREE.MeshStandardMaterial[] = [];
  private readonly truckBulbMats: THREE.MeshStandardMaterial[] = [];

  private heroBus!: THREE.Group;
  private extractionPad!: THREE.Group;
  private extractionRing!: THREE.Mesh;

  private busActive = false;
  private busReady = false;
  private busDeparting = false;
  private busProgress = 0;
  private elapsed = 0;

  private readonly minX = -38;
  private readonly maxX = 38;
  private readonly minZ = -34;
  private readonly maxZ = 38;

  constructor() {
    this.buildGroundAndRoads();
    this.buildChristTheKingBasilica();
    this.buildPlazaTownhousesAndProps();
    this.buildIlMahmugaFoodTruck();
    this.buildMcastPaolaCampusAndSurroundings();
    this.buildBarriersAndExtractionBus();
  }

  private buildGroundAndRoads(): void {
    const earthMat = createStylizedMaterial({ color: 0xc9b489, roughness: 0.94 });
    const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(460, 460), earthMat);
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.38;
    outerGround.receiveShadow = true;
    this.root.add(outerGround);

    // Pjazza Raħal Ġdid warm limestone paving
    const plazaTex = getLimestonePlazaTexture(12, 12);
    const plazaMat = createStylizedMaterial({ map: plazaTex, color: 0xffffff, roughness: 0.85 });
    const mainSquare = new THREE.Mesh(new THREE.BoxGeometry(84, 0.42, 62), plazaMat);
    mainSquare.position.set(-4, -0.2, -6);
    mainSquare.receiveShadow = true;
    this.root.add(mainSquare);

    // Triq il-Perit Dom Mintoff arterial road running West -> East/SE toward MCAST Paola
    const tarmacTex = getTarmacTexture(1, 10);
    const tarmacMat = createStylizedMaterial({ map: tarmacTex, color: 0xffffff, roughness: 0.9 });

    const southRoad = new THREE.Mesh(new THREE.BoxGeometry(260, 0.34, 15), tarmacMat);
    southRoad.position.set(0, -0.22, 31);
    southRoad.receiveShadow = true;

    const eastCampusRoad = new THREE.Mesh(new THREE.BoxGeometry(16, 0.34, 180), tarmacMat);
    eastCampusRoad.position.set(31, -0.22, 10);
    eastCampusRoad.receiveShadow = true;

    // MCAST Paola Campus limestone courtyard apron on SE side
    const campusApron = new THREE.Mesh(new THREE.BoxGeometry(44, 0.4, 48), plazaMat);
    campusApron.position.set(44, -0.18, 2);
    campusApron.receiveShadow = true;

    this.root.add(southRoad, eastCampusRoad, campusApron);
  }

  private buildChristTheKingBasilica(): void {
    // Christ the King Basilica (Il-Knisja ta' Kristu Re) overlooking Pjazza Raħal Ġdid on the North side
    const limestone = createStylizedMaterial({ color: PALETTE.LIMESTONE, roughness: 0.78 });
    const limestoneTrim = createStylizedMaterial({ color: PALETTE.WARM_CREAM, roughness: 0.72 });
    const woodMat = createStylizedMaterial({ color: 0x4f2e1d, roughness: 0.75 });
    const bronzeMat = createStylizedMaterial({ color: 0x8a6d3b, metalness: 0.55, roughness: 0.4 });
    const spireGlowMat = createStylizedMaterial({
      color: PALETTE.LIMESTONE_WARM,
      emissive: 0xffc45c,
      emissiveIntensity: 0.05,
      roughness: 0.65,
    });
    const roseGlowMat = createStylizedMaterial({
      color: 0xf4c86a,
      emissive: 0xffb347,
      emissiveIntensity: 0.14,
      roughness: 0.35,
    });
    this.basilicaGlowMats.push(spireGlowMat, roseGlowMat);

    const church = new THREE.Group();
    church.position.set(-10, 0, -44);

    // Stepped limestone parvis extending into the northern plaza edge
    for (let s = 0; s < 3; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(36 - s * 1.4, 0.24, 14 - s * 1.2), limestoneTrim);
      step.position.set(0, 0.12 + s * 0.24, 10.5 - s * 0.4);
      step.receiveShadow = true;
      church.add(step);
    }

    // Main nave facade
    const facade = new THREE.Mesh(new THREE.BoxGeometry(28, 15.5, 16), limestone);
    facade.position.set(0, 8.2, 0);
    facade.castShadow = true;
    facade.receiveShadow = true;

    // Classical triangular pediment & entablature
    const entablature = new THREE.Mesh(new THREE.BoxGeometry(29.5, 1.4, 16.8), limestoneTrim);
    entablature.position.set(0, 16.2, 0.3);
    const pediment = new THREE.Mesh(new THREE.ConeGeometry(9.2, 4.2, 4), limestoneTrim);
    pediment.rotation.y = Math.PI / 4;
    pediment.scale.set(1.35, 1, 0.45);
    pediment.position.set(0, 18.6, 4.5);

    // Grand Corinthian pilasters & arched oak portals
    for (const px of [-9, -4.5, 4.5, 9]) {
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(1.15, 14.2, 0.9), limestoneTrim);
      pilaster.position.set(px, 7.6, 8.2);
      church.add(pilaster);
    }
    for (const dx of [-6.8, 0, 6.8]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(dx === 0 ? 3.2 : 2.1, dx === 0 ? 5.6 : 4.2, 0.5), woodMat);
      door.position.set(dx, dx === 0 ? 3.2 : 2.5, 8.1);
      church.add(door);
    }

    // Illuminated rose window above central portal
    const rose = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.4, 18), roseGlowMat);
    rose.rotation.x = Math.PI / 2;
    rose.position.set(0, 11.6, 8.15);

    // Twin iconic bell towers (campanili) with belfries, clocks, spires & crosses
    for (const side of [-1, 1]) {
      const tx = side * 12.2;
      const base = new THREE.Mesh(new THREE.BoxGeometry(5.2, 18, 5.2), spireGlowMat);
      base.position.set(tx, 9.0, 4.8);
      base.castShadow = true;

      const belfry = new THREE.Mesh(new THREE.BoxGeometry(4.4, 5.2, 4.4), spireGlowMat);
      belfry.position.set(tx, 20.4, 4.8);
      const belfryVoid = new THREE.Mesh(new THREE.BoxGeometry(2.3, 3.0, 4.55), woodMat);
      belfryVoid.position.set(tx, 20.4, 4.8);

      const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.25, 14), roseGlowMat);
      clock.rotation.x = Math.PI / 2;
      clock.position.set(tx, 15.6, 7.5);

      const spire = new THREE.Mesh(new THREE.ConeGeometry(2.9, 5.8, 4), spireGlowMat);
      spire.rotation.y = Math.PI / 4;
      spire.position.set(tx, 25.8, 4.8);

      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.5, 0.18), bronzeMat);
      crossV.position.set(tx, 29.2, 4.8);
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 0.18), bronzeMat);
      crossH.position.set(tx, 29.4, 4.8);

      church.add(base, belfry, belfryVoid, clock, spire, crossV, crossH);
    }

    // Grand central Basilica dome drum + cupola behind facade
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.2, 7.2, 20), spireGlowMat);
    drum.position.set(0, 19.2, -3.5);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(6.7, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), spireGlowMat);
    dome.position.set(0, 22.8, -3.5);
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 3.4, 12), limestoneTrim);
    cupola.position.set(0, 30.2, -3.5);

    // Basilica sign banner on parvis edge
    const signMat = new THREE.MeshBasicMaterial({
      map: createSignCanvasTexture(
        512,
        128,
        '#4b2a22',
        '#dfaf39',
        'BAŻILIKA TA’ KRISTU RE',
        'PJAZZA RAĦAL ĠDID • PAOLA'
      ),
    });
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.8, 0.2), signMat);
    signBoard.position.set(0, 7.2, 8.45);

    church.add(facade, entablature, pediment, rose, drum, dome, cupola, signBoard);
    this.root.add(church);

    // Parvis stone columns at north edge of playable square (blocksProjectiles: true)
    for (const px of [-20, -2, 2]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 2.4, 10), limestoneTrim);
      col.position.set(px, 1.2, -31.8);
      col.castShadow = true;
      this.root.add(col);
      this.staticObstacles.push({
        kind: 'circle',
        x: px,
        z: -31.8,
        radius: 0.75,
        height: 2.4,
        blocksProjectiles: true,
        label: 'Parvis Pillar',
      });
    }
  }

  private buildPlazaTownhousesAndProps(): void {
    const limestone = createStylizedMaterial({ color: PALETTE.LIMESTONE_WARM, roughness: 0.84 });
    const stoneTrim = createStylizedMaterial({ color: PALETTE.WARM_CREAM, roughness: 0.78 });
    const greenBalcMat = createStylizedMaterial({ color: PALETTE.BALCONY_GREEN, roughness: 0.65 });
    const terraBalcMat = createStylizedMaterial({ color: PALETTE.TERRACOTTA, roughness: 0.65 });
    const winGlowMat = createStylizedMaterial({
      color: 0x3b4d5e,
      emissive: 0xffcf70,
      emissiveIntensity: 0.08,
      roughness: 0.3,
    });
    this.windowGlowMats.push(winGlowMat);

    // Maltese Townhouse Terraces with Green & Terracotta Gallariji along West side of Pjazza Raħal Ġdid
    const westTexA = createStylizedMaterial({ color: 0xffffff, map: getMalteseBuildingTexture('#32665a'), roughness: 0.85 });
    const westTexB = createStylizedMaterial({ color: 0xffffff, map: getMalteseBuildingTexture('#a44735'), roughness: 0.85 });
    for (let i = 0; i < 6; i++) {
      const hz = -28 + i * 11.2;
      const bh = 9.2 + (i % 2) * 1.8;
      const useGreen = i % 2 === 0;
      const house = new THREE.Mesh(new THREE.BoxGeometry(12, bh, 10.6), useGreen ? westTexA : westTexB);
      house.position.set(-46, bh * 0.5, hz);
      house.castShadow = true;
      house.receiveShadow = true;
      this.root.add(house);

      // 3D projecting enclosed Maltese gallarija balcony overlooking the square
      const gallarija = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.6, 4.4), useGreen ? greenBalcMat : terraBalcMat);
      gallarija.position.set(-39.6, 5.2, hz);
      const galWin = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.4, 3.6), winGlowMat);
      galWin.position.set(-38.78, 5.3, hz);
      this.root.add(gallarija, galWin);
    }

    // North-East parish band club & townhouses with gallariji
    for (let i = 0; i < 3; i++) {
      const hx = 14 + i * 11;
      const useGreen = i % 2 === 1;
      const house = new THREE.Mesh(new THREE.BoxGeometry(10.5, 9.6, 12), useGreen ? westTexA : westTexB);
      house.position.set(hx, 4.8, -42);
      house.castShadow = true;
      const gall = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.5, 1.5), useGreen ? greenBalcMat : terraBalcMat);
      gall.position.set(hx, 5.2, -35.6);
      const galWin = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.35, 0.14), winGlowMat);
      galWin.position.set(hx, 5.3, -34.82);
      this.root.add(house, gall, galWin);
    }

    // Central Pjazza Raħal Ġdid octagonal limestone monument / fountain island (blocksProjectiles: true)
    const fountainBase = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, 0.9, 8), limestone);
    fountainBase.position.set(-14, 0.45, -4);
    fountainBase.castShadow = true;
    const fountainWater = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 2.6, 0.95, 8),
      createStylizedMaterial({ color: PALETTE.HARBOUR_BLUE, roughness: 0.15, metalness: 0.15 })
    );
    fountainWater.position.set(-14, 0.46, -4);
    const spirePed = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.9, 3.4, 8), stoneTrim);
    spirePed.position.set(-14, 2.1, -4);
    const trim = streetDetail('piazza');
    trim.position.set(fountainBase.position.x, 0, fountainBase.position.z);
    this.root.add(fountainBase, fountainWater, spirePed, trim);
    this.staticObstacles.push({
      kind: 'circle',
      x: -14,
      z: -4,
      radius: 3.45,
      height: 3.8,
      blocksProjectiles: true,
      label: 'Pjazza Fountain',
    });

    // Low limestone & timber plaza benches (blocksProjectiles: false)
    const benchWoodMat = createStylizedMaterial({ color: 0x7c4e2d, roughness: 0.78 });
    for (const [bx, bz, rot] of [
      [-24, -14, Math.PI / 2],
      [-24, 6, Math.PI / 2],
      [-4, -18, 0],
      [-2, 12, 0],
    ] as [number, number, number][]) {
      const bench = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.18, 0.75), benchWoodMat);
      seat.position.y = 0.52;
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.45, 0.12), benchWoodMat);
      back.position.set(0, 0.8, -0.32);
      const legL = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.5, 0.7), stoneTrim);
      legL.position.set(-1.1, 0.25, 0);
      const legR = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.5, 0.7), stoneTrim);
      legR.position.set(1.1, 0.25, 0);
      bench.add(seat, back, legL, legR, streetDetail('bench'));
      bench.position.set(bx, 0, bz);
      bench.rotation.y = rot;
      this.root.add(bench);

      const isVert = Math.abs(Math.sin(rot)) > 0.7;
      this.staticObstacles.push({
        kind: 'box',
        minX: bx - (isVert ? 0.55 : 1.5),
        maxX: bx + (isVert ? 0.55 : 1.5),
        minZ: bz - (isVert ? 1.5 : 0.55),
        maxZ: bz + (isVert ? 1.5 : 0.55),
        height: 0.9,
        blocksProjectiles: false,
        label: 'Plaza Bench',
      });
    }

    // Parish Kiosk & Pastizzi Stall
    const parishKiosk = createKioskWithCashier(3.6, 2.2, '#32665a', '#f4e9d4', 'KAŻIN RAĦAL ĠDID');
    parishKiosk.group.position.set(-32, 0, -10);
    parishKiosk.group.rotation.y = Math.PI / 2;
    this.root.add(parishKiosk.group);
    this.animatedNpcs.push(...parishKiosk.npcs);
    this.staticObstacles.push({
      kind: 'box',
      minX: -33.3,
      maxX: -30.5,
      minZ: -12.0,
      maxZ: -8.0,
      height: 3.4,
      blocksProjectiles: true,
      label: 'Parish Kiosk',
    });

    const pastizziStall = createPastryStallMesh('pastizzi');
    pastizziStall.group.position.set(-28, 0, 18);
    pastizziStall.group.rotation.y = Math.PI / 2;
    this.root.add(pastizziStall.group);
    this.animatedNpcs.push(pastizziStall.npc);
    this.staticObstacles.push({
      kind: 'box',
      minX: -28.9,
      maxX: -27.1,
      minZ: 16.5,
      maxZ: 19.5,
      height: 2.8,
      blocksProjectiles: true,
      label: 'Pastizzi Cart',
    });

    // Trees around Pjazza Raħal Ġdid & MCAST boulevard
    for (const [tx, tz] of [
      [-31, -24],
      [-31, 4],
      [-31, 24],
      [4, -22],
      [6, 20],
      [32, -16],
      [32, 10],
    ] as [number, number][]) {
      const tree = createTreeMesh(true, 1.08);
      tree.position.set(tx, 0, tz);
      this.root.add(tree);
      this.staticObstacles.push({
        kind: 'circle',
        x: tx,
        z: tz,
        radius: 1.38,
        height: 3.6,
        blocksProjectiles: true,
        label: 'Plaza Tree',
      });
    }

    // Paola square street signs & planter bushes
    for (const [sx, sz, yaw, kind] of [
      [-14.5, -24.5, 0.25, 'no_parking'],
      [14.5, -22.5, -0.35, 'stop'],
      [24.5, 22.0, Math.PI - 0.35, 'no_parking'],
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
      [-28.8, -22.5, 1.05],
      [-28.8, 6.2, 1.05],
      [-28.8, 26.2, 1.05],
      [30.0, -13.8, 1.05],
      [30.0, 12.2, 1.05],
    ] as [number, number, number][]) {
      const bush = createBushMesh(bs);
      bush.position.set(bx, 0, bz);
      this.root.add(bush);
    }

    // Ornate Plaza & Campus Streetlamps + night ground pools
    const poolGeo = new THREE.CircleGeometry(4.8, 20);
    for (const [lx, lz] of [
      [-22, -22],
      [0, -14],
      [-22, 12],
      [4, 14],
      [20, -12],
      [22, 18],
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
        height: 4.5,
        blocksProjectiles: false,
        label: 'Street Lamp',
      });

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
    }
  }

  private buildIlMahmugaFoodTruck(): void {
    // Iconic Il-Maħmuġa Food Truck parked near the Pjazza / MCAST junction (x = 12, z = 4)
    const truck = new THREE.Group();
    truck.position.set(12, 0, 4);
    truck.rotation.y = -0.22;

    const weatheredCream = createStylizedMaterial({ color: 0xe3d1ac, roughness: 0.72 });
    const greaseRed = createStylizedMaterial({ color: PALETTE.TERRACOTTA, roughness: 0.62 });
    const cabMat = createStylizedMaterial({ color: 0x35434f, roughness: 0.55, metalness: 0.2 });
    const warmInterior = createStylizedMaterial({
      color: 0xffe296,
      emissive: 0xffa62b,
      emissiveIntensity: 0.55,
      roughness: 0.4,
    });
    const wheelMat = createStylizedMaterial({ color: 0x1a1e24, roughness: 0.85 });
    const awningMat = createStylizedMaterial({ color: 0xffffff, map: getAwningTexture('#a44735', '#f5e7c4'), roughness: 0.78 });

    // Main truck kitchen box + forward cab
    const boxBody = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.7, 6.2), weatheredCream);
    boxBody.position.set(0, 1.72, -0.4);
    boxBody.castShadow = true;
    boxBody.receiveShadow = true;

    const lowerSkirt = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.75, 6.26), greaseRed);
    lowerSkirt.position.set(0, 0.75, -0.4);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.9, 2.1, 2.2), cabMat);
    cab.position.set(0, 1.4, 3.6);
    cab.castShadow = true;
    const windshield = new THREE.Mesh(
      new THREE.BoxGeometry(2.55, 0.95, 0.12),
      createStylizedMaterial({ color: 0x1e303e, roughness: 0.18, metalness: 0.25 })
    );
    windshield.position.set(0, 1.8, 4.68);

    // Glowing serving hatch window facing West (-X) into the square
    const hatchGlow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.25, 3.6), warmInterior);
    hatchGlow.position.set(-1.55, 1.85, -0.4);
    const counterLedge = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.14, 3.9), greaseRed);
    counterLedge.position.set(-1.82, 1.18, -0.4);

    // Striped serving awning + warm string bulbs
    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.16, 4.4), awningMat);
    awning.position.set(-2.3, 2.65, -0.4);
    awning.rotation.z = 0.24;
    awning.castShadow = true;

    for (let i = 0; i < 6; i++) {
      const bulbMat = createStylizedMaterial({
        color: 0xfff0b0,
        emissive: 0xffbf42,
        emissiveIntensity: 0.35,
        roughness: 0.25,
      });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), bulbMat);
      bulb.position.set(-3.0, 2.38, -2.2 + i * 0.72);
      truck.add(bulb);
      this.truckBulbMats.push(bulbMat);
    }

    // Exaggerated humorous rooftop & side menu signs
    const roofSignMat = new THREE.MeshBasicMaterial({
      map: createSignCanvasTexture(
        512,
        160,
        '#2b1914',
        '#dfaf39',
        'IL-MAĦMUĠA',
        'Questionable Burgers €2 • Fries €1.50',
        'Individual Cigarettes 30c • MCAST Special'
      ),
    });
    const roofSign = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.35, 5.4), roofSignMat);
    roofSign.position.set(-1.45, 3.72, -0.4);

    const sideMenuMat = new THREE.MeshBasicMaterial({
      map: createSignCanvasTexture(
        384,
        128,
        '#1c242e',
        '#d94f45',
        'MENU TAL-MAĦMUĠA',
        'Mystery Burger €2 • Chips €1.50',
        '1x Sigarett 30c (No Receipts!)'
      ),
    });
    const sideMenu = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.95, 2.4), sideMenuMat);
    sideMenu.position.set(-1.66, 1.9, 1.7);

    // Truck wheels
    for (const [wx, wz] of [
      [-1.56, -2.2],
      [1.56, -2.2],
      [-1.56, 3.3],
      [1.56, 3.3],
    ]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.32, 14), wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.46, wz);
      truck.add(wheel);
    }

    // Chef NPC inside serving hatch + hungry student NPCs in queue
    const chef = createSimpleNpcMesh(0xf5eedc, 0x222933, true);
    chef.group.position.set(-1.25, 0.45, -0.4);
    chef.group.rotation.y = -Math.PI / 2;
    truck.add(chef.group);
    this.animatedNpcs.push(chef);

    for (const [qx, qz, shirt] of [
      [-2.85, -1.6, 0xa44735],
      [-2.95, -0.2, 0x317c9c],
      [-2.8, 1.2, 0xdfaf39],
    ] as [number, number, number][]) {
      const patron = createSimpleNpcMesh(shirt, 0x262b35, true);
      patron.group.position.set(qx, 0, qz);
      patron.group.rotation.y = Math.PI / 2;
      truck.add(patron.group);
      this.animatedNpcs.push(patron);
    }

    // Steel queue barricades outside Il-Maħmuġa (low obstacle -> blocksProjectiles: false)
    const qBarrier = createPoliceBarrier(3.6);
    qBarrier.position.set(-4.1, 0, -0.3);
    qBarrier.rotation.y = Math.PI / 2;
    truck.add(qBarrier);

    truck.add(boxBody, lowerSkirt, cab, windshield, hatchGlow, counterLedge, awning, roofSign, sideMenu);
    this.root.add(truck);

    // Tall collider for Il-Maħmuġa Truck (blocksProjectiles: true)
    this.staticObstacles.push({
      kind: 'box',
      minX: 9.6,
      maxX: 14.5,
      minZ: 0.1,
      maxZ: 8.6,
      height: 3.4,
      blocksProjectiles: true,
      label: 'Il-Maħmuġa Food Truck',
    });

    // Low collider for queue barricade (blocksProjectiles: false)
    this.staticObstacles.push({
      kind: 'box',
      minX: 7.4,
      maxX: 8.4,
      minZ: 2.0,
      maxZ: 5.8,
      height: 1.0,
      blocksProjectiles: false,
      label: 'Food Truck Queue Barrier',
    });
  }

  private buildMcastPaolaCampusAndSurroundings(): void {
    const limestone = createStylizedMaterial({ color: PALETTE.LIMESTONE, roughness: 0.82 });
    const mcastBlue = createStylizedMaterial({ color: PALETTE.HARBOUR_BLUE, roughness: 0.5 });
    const glassMat = createStylizedMaterial({ color: 0x213d54, roughness: 0.2, metalness: 0.25 });
    const roofBoxMat = createStylizedMaterial({ color: 0xb79b6f, roughness: 0.85 });

    // MCAST Paola Main Campus Arched Limestone Gate & Modern Campus Buildings on East / SE
    const campus = new THREE.Group();
    campus.position.set(46, 0, 2);

    const mainBlock = new THREE.Mesh(new THREE.BoxGeometry(16, 11.5, 42), limestone);
    mainBlock.position.set(6, 5.75, 0);
    mainBlock.castShadow = true;
    const glassStrip = new THREE.Mesh(new THREE.BoxGeometry(0.4, 7.5, 32), glassMat);
    glassStrip.position.set(-2.1, 5.8, 0);
    const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.9, 42.6), mcastBlue);
    roofTrim.position.set(6, 11.6, 0);

    // Iconic MCAST Paola arched limestone entrance gateway facing the bus bay
    const pillarL = new THREE.Mesh(new THREE.BoxGeometry(2.4, 6.2, 2.4), limestone);
    pillarL.position.set(-7.5, 3.1, 14);
    const pillarR = new THREE.Mesh(new THREE.BoxGeometry(2.4, 6.2, 2.4), limestone);
    pillarR.position.set(-7.5, 3.1, 22);
    const gateLint = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8, 10.6), limestone);
    gateLint.position.set(-7.5, 6.8, 18);

    const mcastSignMat = new THREE.MeshBasicMaterial({
      map: createSignCanvasTexture(
        512,
        128,
        '#142e47',
        '#5ca4be',
        'MCAST PAOLA CAMPUS',
        'RAĦAL ĠDID MAIN GATE • BUS BAY'
      ),
    });
    const mcastSign = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.65, 8.8), mcastSignMat);
    mcastSign.position.set(-8.85, 6.8, 18);

    campus.add(mainBlock, glassStrip, roofTrim, pillarL, pillarR, gateLint, mcastSign);
    this.root.add(campus);

    // Extended Paola / Raħal Ġdid surrounding residential blocks & rooftop water tanks (no void!)
    const facadeGreen = createStylizedMaterial({ color: 0xffffff, map: getMalteseBuildingTexture('#32665a'), roughness: 0.85 });
    const facadeTerra = createStylizedMaterial({ color: 0xffffff, map: getMalteseBuildingTexture('#a44735'), roughness: 0.85 });
    const facadeBlue = createStylizedMaterial({ color: 0xffffff, map: getMalteseBuildingTexture('#317c9c'), roughness: 0.85 });
    const facades = [facadeGreen, facadeTerra, facadeBlue];

    const outerBlocks: [number, number, number, number, number][] = [
      // South side across Triq il-Perit Dom Mintoff
      [-32, 52, 16, 10, 14],
      [-12, 52, 18, 9.5, 14],
      [10, 52, 16, 11, 14],
      [34, 52, 20, 10.5, 14],
      [62, 52, 22, 11, 16],
      // Deep West Paola rooftops
      [-68, -28, 20, 11, 22],
      [-68, 2, 20, 10, 24],
      [-68, 32, 20, 11, 22],
      // Deep North behind Basilica
      [-48, -68, 26, 11, 20],
      [28, -68, 28, 12, 22],
      [64, -44, 24, 11, 24],
      // Deep East behind MCAST Paola
      [78, -8, 24, 12, 34],
      [78, 32, 24, 11, 28],
    ];

    outerBlocks.forEach(([bx, bz, bw, bh, bd], idx) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), facades[idx % facades.length]);
      b.position.set(bx, bh * 0.5, bz);
      b.castShadow = true;
      b.receiveShadow = true;
      // Traditional Maltese rooftop washroom (kamra tal-bejt)
      const washroom = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.35, 2.2, bd * 0.35), roofBoxMat);
      washroom.position.set(bx - bw * 0.15, bh + 1.1, bz);
      this.root.add(b, washroom);
    });
  }

  private buildBarriersAndExtractionBus(): void {
    for (let x = -36; x <= 36; x += 4.5) {
      const bn = createPoliceBarrier(4.0);
      bn.position.set(x, 0, -34.4);
      const bs = createPoliceBarrier(4.0);
      bs.position.set(x, 0, 38.4);
      this.root.add(bn, bs);
    }
    for (let z = -32; z <= 36; z += 4.5) {
      const bw = createPoliceBarrier(4.0);
      bw.position.set(-38.4, 0, z);
      bw.rotation.y = Math.PI / 2;
      const be = createPoliceBarrier(4.0);
      be.position.set(38.4, 0, z);
      be.rotation.y = Math.PI / 2;
      this.root.add(bw, be);
    }

    // Extraction bus pulling up along Triq il-Perit Dom Mintoff outside MCAST Paola gate
    this.heroBus = createTallinjaBusMesh(true, '82 PAOLA');
    this.heroBus.position.set(52, 0, 29.5);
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
    this.heroBus.position.set(52, 0, 29.5);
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
    this.heroBus.position.set(52, 0, 29.5);
  }

  startBusDeparture(): void {
    this.busDeparting = true;
    this.extractionPad.visible = false;
  }

  isBusReadyForBoarding(): boolean {
    return this.busReady && !this.busDeparting;
  }

  setNightMode(enabled: boolean): void {
    for (const lamp of this.streetLamps) {
      lamp.setNightMode(enabled);
    }
    for (const pool of this.lampPools) {
      pool.opacity = enabled ? 0.2 : 0;
    }
    for (const m of this.basilicaGlowMats) {
      m.emissiveIntensity = enabled ? 0.36 : 0.06;
    }
    for (const w of this.windowGlowMats) {
      w.emissiveIntensity = enabled ? 0.95 : 0.08;
    }
    for (const tb of this.truckBulbMats) {
      tb.emissiveIntensity = enabled ? 2.4 : 0.35;
    }
  }

  getMinimapTransform(w: number, h: number): { toMx: (x: number) => number; toMz: (z: number) => number } {
    return {
      toMx: (x: number) => ((x + 42) / 84) * w,
      toMz: (z: number) => ((z + 42) / 86) * h,
    };
  }

  drawMinimap(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const { toMx, toMz } = this.getMinimapTransform(w, h);
    ctx.fillStyle = '#1b262e';
    ctx.fillRect(0, 0, w, h);

    // Pjazza Raħal Ġdid limestone plaza
    ctx.fillStyle = '#cab794';
    ctx.fillRect(toMx(-38), toMz(-34), toMx(28) - toMx(-38), toMz(23) - toMz(-34));

    // Triq il-Perit Dom Mintoff + MCAST Paola East road
    ctx.fillStyle = '#333b44';
    ctx.fillRect(toMx(-38), toMz(23), toMx(38) - toMx(-38), toMz(38) - toMz(23));
    ctx.fillRect(toMx(24), toMz(-34), toMx(38) - toMx(24), toMz(38) - toMz(-34));

    // Christ the King Basilica (North)
    ctx.fillStyle = '#e5c69b';
    ctx.fillRect(toMx(-24), toMz(-40), toMx(4) - toMx(-24), toMz(-34) - toMz(-40));

    // Il-Maħmuġa Food Truck marker
    ctx.fillStyle = '#d94f45';
    ctx.fillRect(toMx(9.5), toMz(0), Math.max(5, toMx(14.5) - toMx(9.5)), Math.max(7, toMz(8.5) - toMz(0)));

    // MCAST Paola Gate marker (SE)
    ctx.fillStyle = '#317c9c';
    ctx.fillRect(toMx(35), toMz(14), 5, 14);

    if (this.busActive || this.busReady) {
      ctx.fillStyle = this.isBusReadyForBoarding() ? '#3ef29b' : '#f5c644';
      ctx.fillRect(toMx(20), toMz(27), 9, 5);
    }
  }

  update(dt: number): void {
    this.elapsed += dt;
    for (const npc of this.animatedNpcs) {
      npc.rightArm.rotation.x = Math.sin(this.elapsed * 2.4 + npc.phase) * 0.2 - 0.15;
      npc.head.rotation.y = Math.sin(this.elapsed * 1.4 + npc.phase) * 0.24;
    }

    if (this.busActive && !this.busReady) {
      this.busProgress = Math.min(1, this.busProgress + dt * 0.45);
      const ease = 1 - Math.pow(1 - this.busProgress, 3);
      this.heroBus.position.x = 52 - 28 * ease;
      if (this.busProgress >= 1) {
        this.busReady = true;
        this.extractionPad.visible = true;
      }
    } else if (this.busDeparting) {
      this.heroBus.position.x -= dt * 12;
    }

    if (this.extractionPad.visible) {
      const pulse = 1 + Math.sin(this.elapsed * 5.0) * 0.08;
      this.extractionRing.scale.set(pulse, pulse, 1);
    }
  }
}
