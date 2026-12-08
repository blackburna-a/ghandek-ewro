import * as THREE from 'three';
import type { ArenaObstacle } from '../types';
import {
  getAwningTexture,
  getBastionStoneTexture,
  getBaySignTexture,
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
 * Sunlit stylized 3D Valletta & Floriana arena matching the real-world layout:
 * City Gate & Valletta Ditch (North) -> Triton Fountain Plaza -> Curved Turnaround Loop
 * with Terracotta Island & Flanking Stairs -> Sunken Bus Terminus Canyon (Bays A1-A15)
 * -> Full Surrounding Valletta Bastions, Floriana Gardens, Car-Park Viaduct & Skyline.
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

  readonly extractionPos = new THREE.Vector3(0, 0, 44.5);

  constructor() {
    this.buildSurroundingGroundAndSea();
    this.buildPlayableGroundAndTurnaround();
    this.buildCityGateAndDitch();
    this.buildTritonFountain();
    this.buildPlazaAndStairs();
    this.buildBusTerminusCanyon();
    this.buildZoneGates();
    this.buildSurroundingCityscape();
  }

  private buildSurroundingGroundAndSea(): void {
    // Huge grounded limestone & Mediterranean terrain skirt so horizon never ends in void
    const earthMat = new THREE.MeshStandardMaterial({ color: 0xcab895, roughness: 0.94 });
    const earth = new THREE.Mesh(new THREE.PlaneGeometry(440, 440), earthMat);
    earth.rotation.x = -Math.PI / 2;
    earth.position.set(0, -1.25, 18);
    earth.receiveShadow = true;
    this.root.add(earth);

    // Distant azure Mediterranean Sea surrounding Valletta peninsula beyond the bastions
    const seaMat = new THREE.MeshStandardMaterial({
      color: 0x1e86ad,
      roughness: 0.35,
      metalness: 0.12,
    });
    const sea = new THREE.Mesh(new THREE.RingGeometry(155, 290, 48), seaMat);
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(0, -1.45, 18);
    this.root.add(sea);
  }

  private buildPlayableGroundAndTurnaround(): void {
    const plazaTex = getLimestonePlazaTexture();
    const plazaMat = new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.85 });

    // Zone 1 & flanking sidewalks travertine base
    const mainPlaza = new THREE.Mesh(new THREE.BoxGeometry(62, 0.5, 44), plazaMat);
    mainPlaza.position.set(0, -0.25, -13);
    mainPlaza.receiveShadow = true;
    this.root.add(mainPlaza);

    // Sidewalks flanking the turnaround & bus canyon (East & West)
    const eastWalk = new THREE.Mesh(new THREE.BoxGeometry(16, 0.48, 86), plazaMat);
    eastWalk.position.set(18.5, -0.24, 51);
    eastWalk.receiveShadow = true;
    const westWalk = new THREE.Mesh(new THREE.BoxGeometry(16, 0.48, 86), plazaMat);
    westWalk.position.set(-18.5, -0.24, 51);
    westWalk.receiveShadow = true;
    this.root.add(eastWalk, westWalk);

    // Sunken central tarmac road corridor + semi-circular turnaround loop
    const tarmacTex = getTarmacTexture();
    const tarmacMat = new THREE.MeshStandardMaterial({ map: tarmacTex, roughness: 0.9 });

    const busRoad = new THREE.Mesh(new THREE.BoxGeometry(22.5, 0.36, 94), tarmacMat);
    busRoad.position.set(0, -0.21, 63);
    busRoad.receiveShadow = true;
    this.root.add(busRoad);

    // Curved turnaround asphalt loop around (0, 16.5) matching the reference photo!
    const loopDisc = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 14.5, 0.36, 48), tarmacMat);
    loopDisc.position.set(0, -0.2, 16.5);
    loopDisc.receiveShadow = true;
    this.root.add(loopDisc);

    // Travertine sidewalk apron framing the turnaround loop
    const loopRimShape = new THREE.Shape();
    loopRimShape.absarc(0, 0, 16.0, 0, Math.PI * 2, false);
    const loopHole = new THREE.Path();
    loopHole.absarc(0, 0, 14.4, 0, Math.PI * 2, true);
    loopRimShape.holes.push(loopHole);
    const rimGeo = new THREE.ExtrudeGeometry(loopRimShape, { depth: 0.14, bevelEnabled: false, curveSegments: 40 });
    rimGeo.rotateX(-Math.PI / 2);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xdecda9, roughness: 0.85 });
    const loopCurb = new THREE.Mesh(rimGeo, rimMat);
    loopCurb.position.set(0, -0.02, 16.5);
    loopCurb.receiveShadow = true;
    this.root.add(loopCurb);

    // Iconic circular terracotta-red brick traffic island inside the turnaround loop!
    const brickMat = new THREE.MeshStandardMaterial({
      map: getTurnaroundBrickTexture(),
      roughness: 0.88,
    });
    const centerIsland = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.35, 0.18, 36), brickMat);
    centerIsland.position.set(0, 0.04, 16.5);
    centerIsland.receiveShadow = true;
    this.root.add(centerIsland);

    // White painted crosswalk stripes leading from Triton Plaza into the Turnaround walkway
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf2f4f7, roughness: 0.7 });
    for (let x = -7.5; x <= 7.5; x += 2.2) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.03, 2.5), stripeMat);
      stripe.position.set(x, -0.01, 27.0);
      this.root.add(stripe);
    }
  }

  private buildCityGateAndDitch(): void {
    const bastionTex = getBastionStoneTexture();
    const stoneMat = new THREE.MeshStandardMaterial({
      map: bastionTex,
      color: 0xeddcb8,
      roughness: 0.86,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xe6d2aa, roughness: 0.8 });
    const ditchMat = new THREE.MeshStandardMaterial({ color: 0x6b7054, roughness: 0.95 });

    // Deep defensive Valletta Ditch (Il-Foss) behind City Gate
    const ditch = new THREE.Mesh(new THREE.BoxGeometry(160, 0.4, 14), ditchMat);
    ditch.position.set(0, -6.5, -39);
    ditch.receiveShadow = true;
    this.root.add(ditch);

    // Flanking historic Valletta Bastions at North (z = -35)
    const leftBastion = new THREE.Mesh(new THREE.BoxGeometry(55, 10.5, 9), stoneMat);
    leftBastion.position.set(-34, 4.2, -37);
    leftBastion.castShadow = true;
    leftBastion.receiveShadow = true;
    const rightBastion = new THREE.Mesh(new THREE.BoxGeometry(55, 10.5, 9), stoneMat);
    rightBastion.position.set(34, 4.2, -37);
    rightBastion.castShadow = true;
    rightBastion.receiveShadow = true;
    this.root.add(leftBastion, rightBastion);

    // Modern Renzo Piano City Gate pylons & bridge crossing the ditch
    const pylonL = new THREE.Mesh(new THREE.BoxGeometry(2.6, 11.2, 6.4), trimMat);
    pylonL.position.set(-6.2, 5.4, -36.5);
    pylonL.castShadow = true;
    const pylonR = new THREE.Mesh(new THREE.BoxGeometry(2.6, 11.2, 6.4), trimMat);
    pylonR.position.set(6.2, 5.4, -36.5);
    pylonR.castShadow = true;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.7, 16), trimMat);
    bridge.position.set(0, -0.35, -39);
    bridge.receiveShadow = true;
    this.root.add(pylonL, pylonR, bridge);

    // Sleek steel & glass balustrades on City Gate bridge
    const railMat = new THREE.MeshStandardMaterial({ color: 0x9aa6b2, metalness: 0.65, roughness: 0.35 });
    for (const sx of [-5.2, 5.2]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.1, 14), railMat);
      rail.position.set(sx, 0.55, -39);
      this.root.add(rail);
    }

    // Maltese Flag waving above the bastion
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 5.0, 10), railMat);
    pole.position.set(-6.2, 13.5, -36.5);
    this.root.add(pole);

    const flagW = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 1.3, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xf8f8f8, roughness: 0.7 })
    );
    flagW.position.set(-5.45, 15.1, -36.5);
    const flagR = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 1.3, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xcf232b, roughness: 0.7 })
    );
    flagR.position.set(-4.15, 15.1, -36.5);
    this.root.add(flagW, flagR);
    this.flagMeshes.push(flagW, flagR);
  }

  /**
   * FIXED Triton Fountain: genuinely hollow circular extruded basin wall, solid mosaic floor at y=0.42,
   * translucent water surface fixed cleanly at y=0.98 (never clipping into stone!), plus smooth bronze Tritons.
   */
  private buildTritonFountain(): void {
    const fx = 0;
    const fz = -17.5;
    const fountain = new THREE.Group();
    fountain.position.set(fx, 0, fz);

    const travertineMat = new THREE.MeshStandardMaterial({ color: 0xe8d7b6, roughness: 0.8 });
    const stepMat = new THREE.MeshStandardMaterial({ color: 0xdcc59b, roughness: 0.84 });
    const poolFloorMat = new THREE.MeshStandardMaterial({ color: 0x1e6b73, roughness: 0.7 });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0x456657,
      roughness: 0.42,
      metalness: 0.52,
    });

    // Stepped circular outer plinth
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(5.85, 6.15, 0.34, 48), stepMat);
    plinth.position.y = 0.17;
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    fountain.add(plinth);

    // Genuinely HOLLOW basin rim wall using Shape + Path hole (no overlapping solid cylinder!)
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
    basinWall.position.y = 0.32; // spans y = 0.32 .. 1.24 cleanly
    basinWall.castShadow = true;
    basinWall.receiveShadow = true;
    fountain.add(basinWall);

    // Recessed pool floor well below the water surface
    const poolFloor = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 0.14, 40), poolFloorMat);
    poolFloor.position.y = 0.4;
    poolFloor.receiveShadow = true;
    fountain.add(poolFloor);

    // Stable shimmering turquoise water plane at y = 0.98 (well above y=0.40 floor & below y=1.24 rim!)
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
    waterDisc.receiveShadow = true;
    fountain.add(waterDisc);

    // Expanding surface ripple rings safely above waterDisc at y = 1.00
    for (let i = 0; i < 3; i++) {
      const rMesh = new THREE.Mesh(
        new THREE.RingGeometry(0.85, 1.0, 32),
        new THREE.MeshBasicMaterial({
          color: 0xbef9ff,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        })
      );
      rMesh.rotation.x = -Math.PI / 2;
      rMesh.position.y = 1.0;
      fountain.add(rMesh);
      this.waterRipples.push({ mesh: rMesh, t: i / 3, speed: 0.42 });
    }

    // Central sculpted limestone & bronze pedestal
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.85, 1.45, 24), stepMat);
    pedestal.position.y = 1.15;
    pedestal.castShadow = true;
    fountain.add(pedestal);

    // 3 smooth stylized bronze Triton figures supporting the upper dish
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

    // Smooth lathed upper bronze dish
    const dishPoints = [
      new THREE.Vector2(0.05, 0),
      new THREE.Vector2(0.75, 0.12),
      new THREE.Vector2(1.85, 0.38),
      new THREE.Vector2(2.35, 0.56),
      new THREE.Vector2(2.15, 0.62),
      new THREE.Vector2(0.25, 0.44),
      new THREE.Vector2(0.05, 0.48),
    ];
    const dishGeo = new THREE.LatheGeometry(dishPoints, 28);
    const dish = new THREE.Mesh(dishGeo, bronzeMat);
    dish.position.y = 3.72;
    dish.castShadow = true;
    fountain.add(dish);

    // Smooth spherical translucent water droplets arcing into the basin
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
    const puffs: [number, number, number, number, boolean][] = [
      [0, baseY, 0, 1.55, true],
      [-0.85, baseY - 0.15, 0.45, 1.05, false],
      [0.85, baseY - 0.1, -0.35, 1.1, false],
      [0.15, baseY + 0.7, 0.2, 1.0, true],
    ];
    for (const [px, py, pz, r, useA] of puffs) {
      const canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), useA ? leafMatA : leafMatB);
      canopy.position.set(px, py, pz);
      canopy.castShadow = true;
      g.add(canopy);
    }

    this.root.add(g);
    if (collider) {
      this.staticObstacles.push({
        kind: 'circle',
        x,
        z,
        radius: 1.35 * scale,
        label: 'Tree',
      });
    }
  }

  private addKiosk(
    x: number,
    z: number,
    w: number,
    d: number,
    stripeA: string,
    stripeB: string,
    label: string
  ): void {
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

  /** Silver-grey tubular pedestrian guardrail matching the reference photo's foreground & sidewalk rails. */
  private createTubularGuardrail(length: number, rotY = 0): THREE.Group {
    const railMat = new THREE.MeshStandardMaterial({ color: 0x8d9aa6, metalness: 0.65, roughness: 0.35 });
    const g = new THREE.Group();
    g.rotation.y = rotY;

    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, length, 10), railMat);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.y = 1.02;
    const midBar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, length, 8), railMat);
    midBar.rotation.z = Math.PI / 2;
    midBar.position.y = 0.58;
    g.add(topBar, midBar);

    const posts = Math.max(2, Math.round(length / 2.2) + 1);
    for (let i = 0; i < posts; i++) {
      const px = -length * 0.5 + (i / (posts - 1)) * length;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 1.05, 8), railMat);
      post.position.set(px, 0.52, 0);
      post.castShadow = true;
      g.add(post);
    }
    return g;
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
    const rail = this.createTubularGuardrail(len, Math.PI / 2);
    rail.position.set(x + (x < 0 ? 1.7 : -1.7), 0.3, (zStart + zEnd) * 0.5);
    this.root.add(rail);
  }

  private buildPlazaAndStairs(): void {
    // Benches around Triton Fountain
    this.addSmoothBench(-10.8, -17.5, Math.PI / 2);
    this.addSmoothBench(10.8, -17.5, Math.PI / 2);
    this.addSmoothBench(-11.5, -7.2, 0.22);
    this.addSmoothBench(11.5, -7.2, -0.22);

    // Mediterranean olive/ficus planters
    this.addMediterraneanTree(-17.5, -23.5, true, 1.05);
    this.addMediterraneanTree(17.5, -23.5, true, 1.05);
    this.addMediterraneanTree(-20.5, -6.5, true, 1.0);
    this.addMediterraneanTree(20.5, -6.5, true, 1.0);

    // Classic Valletta red telephone box near fountain plaza
    const redMat = new THREE.MeshStandardMaterial({ color: 0xc8242b, roughness: 0.45 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x93cbe0, roughness: 0.2 });
    const phoneBox = new THREE.Group();
    phoneBox.position.set(-14.5, 0, -24.5);
    const pbBody = new THREE.Mesh(new THREE.BoxGeometry(1.25, 3.0, 1.25), redMat);
    pbBody.position.y = 1.5;
    pbBody.castShadow = true;
    const pbGlass = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.8, 1.3), glassMat);
    pbGlass.position.y = 1.8;
    phoneBox.add(pbBody, pbGlass);
    this.root.add(phoneBox);
    this.staticObstacles.push({ kind: 'box', minX: -15.2, maxX: -13.8, minZ: -25.2, maxZ: -23.8, label: 'Phone Box' });

    // Zone 1/2 transition kiosks flanking the square
    this.addKiosk(-15.8, 2.5, 5.8, 3.4, '#b6352d', '#f7edd4', 'Pastizzerija Il-Kjosk');
    this.addKiosk(15.8, 2.5, 5.6, 3.3, '#118a62', '#f7edd4', 'Tallinja Ticket Booth');

    // Architectural stone staircases & silver tubular guardrails leading down into the turnaround & bus bays
    this.addStaircaseFlank(-17.5, 6.5, 22.5);
    this.addStaircaseFlank(17.5, 6.5, 22.5);

    const railLeft = this.createTubularGuardrail(14, Math.PI / 2);
    railLeft.position.set(-15.0, 0, 16.5);
    const railRight = this.createTubularGuardrail(14, Math.PI / 2);
    railRight.position.set(15.0, 0, 16.5);
    this.root.add(railLeft, railRight);

    // Overhanging green trees framing the turnaround loop (matching foreground tree in reference photo)
    this.addMediterraneanTree(-11.8, 11.5, true, 1.12);
    this.addMediterraneanTree(11.8, 11.5, true, 1.12);

    // Streetlamps
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x262e38, metalness: 0.5, roughness: 0.45 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
    for (const [lx, lz] of [
      [-8.5, -26],
      [8.5, -26],
      [-9.5, -1],
      [9.5, -1],
      [-13.5, 28],
      [13.5, 28],
    ]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 4.4, 8), lampMat);
      post.position.set(lx, 2.2, lz);
      post.castShadow = true;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), bulbMat);
      bulb.position.set(lx, 4.5, lz);
      this.root.add(post, bulb);
    }
  }

  /** Authentic white & lime-green Tallinja bus matching the reference photo. */
  private createTallinjaBusMesh(isHero = false): THREE.Group {
    const bus = new THREE.Group();
    const sideMat = new THREE.MeshStandardMaterial({ map: getTallinjaSideTexture(), roughness: 0.45 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f5, roughness: 0.5 });
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x52c43e, roughness: 0.45 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x1c2d3b, roughness: 0.18, metalness: 0.15 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: 0.85 });

    // Main coach shell (oriented along Z by default, front facing -Z)
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.65, 9.2), sideMat);
    body.position.y = 1.82;
    body.castShadow = true;
    body.receiveShadow = true;
    bus.add(body);

    // Roof AC pods & skylights (matches roof detail in photo!)
    const acPod = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.34, 4.6), roofMat);
    acPod.position.set(0, 3.28, -0.4);
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 1.1), glassMat);
    hatch.position.set(0, 3.2, 2.9);
    bus.add(acPod, hatch);

    // Front & rear lime-green trim + panoramic windshield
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
    const roofMat = new THREE.MeshStandardMaterial({
      color: highlight ? 0x4fd1b5 : 0xe9eef2,
      roughness: 0.5,
    });
    const signMat = new THREE.MeshBasicMaterial({ map: getBaySignTexture(bayLabel, highlight) });

    const dir = faceEast ? 1 : -1;
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    // Long continuous white sloped cantilevered shelter roof (matching left & right shelters in photo)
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

    // Hanging bay sign
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.0, 1.5), signMat);
    sign.position.set(dir * 1.4, 2.8, 0);
    g.add(sign);

    this.root.add(g);
  }

  private buildBusTerminusCanyon(): void {
    // Continuous cantilevered white metal canopies on BOTH sides of the sunken bus canyon!
    this.addCantileveredBayCanopy(-12.2, 42, 28, true, 'B2', false);
    this.addCantileveredBayCanopy(12.2, 42, 28, false, 'A4', true);
    this.addCantileveredBayCanopy(-12.2, 72, 26, true, 'B4', false);
    this.addCantileveredBayCanopy(12.2, 72, 26, false, 'A6', false);

    // Sidewalk pedestrian guardrails along the bus canyon edges
    const guardL = this.createTubularGuardrail(26, Math.PI / 2);
    guardL.position.set(-11.2, 0, 40);
    const guardR = this.createTubularGuardrail(26, Math.PI / 2);
    guardR.position.set(11.2, 0, 40);
    this.root.add(guardL, guardR);

    this.staticObstacles.push(
      { kind: 'box', minX: -14.2, maxX: -11.0, minZ: 27.5, maxZ: 54.0, label: 'West Bay Canopy' },
      { kind: 'box', minX: 11.0, maxX: 14.2, minZ: 27.5, maxZ: 54.0, label: 'East Bay Canopy' }
    );

    // Parked Tallinja buses tucked along the turnaround loop & bay shoulders (just like the photo!)
    const loopBusLeft = this.createTallinjaBusMesh(false);
    loopBusLeft.position.set(-9.6, 0, 16.5);
    loopBusLeft.rotation.y = 0.25;
    this.root.add(loopBusLeft);
    this.staticObstacles.push({ kind: 'box', minX: -11.5, maxX: -7.7, minZ: 12.2, maxZ: 20.8, label: 'Tallinja Bus' });

    const loopBusRight = this.createTallinjaBusMesh(false);
    loopBusRight.position.set(9.6, 0, 17.5);
    loopBusRight.rotation.y = -0.35;
    this.root.add(loopBusRight);
    this.staticObstacles.push({ kind: 'box', minX: 7.7, maxX: 11.5, minZ: 13.0, maxZ: 21.8, label: 'Tallinja Bus' });

    // Parked side-bay Tallinja buses in Zone 3 + two Tallinja buses blocking the far southern exit (z=53.5)
    const bayBusL = this.createTallinjaBusMesh(false);
    bayBusL.position.set(-8.2, 0, 39.5);
    this.root.add(bayBusL);
    this.staticObstacles.push({ kind: 'box', minX: -9.8, maxX: -6.6, minZ: 34.8, maxZ: 44.2, label: 'Tallinja Bay Bus' });

    const endBlockL = this.createTallinjaBusMesh(false);
    endBlockL.position.set(-5.8, 0, 53.5);
    endBlockL.rotation.y = Math.PI / 2 - 0.12;
    const endBlockR = this.createTallinjaBusMesh(false);
    endBlockR.position.set(5.8, 0, 53.5);
    endBlockR.rotation.y = -Math.PI / 2 + 0.12;
    this.root.add(endBlockL, endBlockR);
    this.staticObstacles.push(
      { kind: 'box', minX: -11.2, maxX: 11.2, minZ: 51.4, maxZ: 56.0, label: 'Terminus Buses' }
    );

    // Distant parked Tallinja buses deeper down the terminus avenue (visible beyond the playable zone!)
    for (const [bx, bz, ry] of [
      [-6.5, 64, 0.05],
      [6.8, 66, 0.08],
      [0.2, 74, 0],
      [-5.5, 84, -0.15],
      [5.5, 86, 0.15],
    ] as [number, number, number][]) {
      const b = this.createTallinjaBusMesh(false);
      b.position.set(bx, 0, bz);
      b.rotation.y = ry;
      this.root.add(b);
    }

    // Hero Route 82 (Paola / MCAST) Tallinja bus that drives up into Bay A4 when Final Boss falls!
    this.heroBus = this.createTallinjaBusMesh(true);
    this.heroBus.position.set(4.8, 0, 88);
    this.heroBus.visible = false;
    this.root.add(this.heroBus);

    // Glowing green Bay A4 boarding pad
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

  /**
   * Zone progression gates built from parked Tallinja buses + sleek silver tubular pedestrian barriers
   * (zero orange cones or hazard lines!).
   */
  private buildZoneGates(): void {
    const gateSpecs = [
      { z: 7.4, busX: 0 },
      { z: 26.8, busX: 0 },
    ];

    for (const spec of gateSpecs) {
      const bus = this.createTallinjaBusMesh(false);
      bus.position.set(spec.busX, 0, spec.z);
      bus.rotation.y = Math.PI / 2;
      this.root.add(bus);

      const gateLeft = this.createTubularGuardrail(14, 0);
      gateLeft.position.set(-16.5, 0, spec.z);
      const gateRight = this.createTubularGuardrail(14, 0);
      gateRight.position.set(16.5, 0, spec.z);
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
          },
        ],
      });
    }
  }

  /**
   * Builds the full surrounding Valletta & Floriana cityscape so the map edge NEVER disappears into nothingness:
   * - Towering right-side (East) honey-limestone Valletta Bastion wall + Valletta skyline & church dome
   * - Left-side (West) stepped retaining wall, green Floriana gardens, elevated car-park viaduct & St. Publius Church
   * - North City Gate Parliament & Maltese gallariji townhouses
   * - South Floriana horizon & palm-lined avenue
   */
  private buildSurroundingCityscape(): void {
    const bastionMat = new THREE.MeshStandardMaterial({
      map: getBastionStoneTexture(),
      color: 0xf2e1be,
      roughness: 0.86,
    });
    const lawnMat = new THREE.MeshStandardMaterial({ color: 0x678f3c, roughness: 0.92 });
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x454c54, roughness: 0.88 });
    const facadeTeal = new THREE.MeshStandardMaterial({ map: getMalteseBuildingTexture('#21614c'), roughness: 0.82 });
    const facadeMaroon = new THREE.MeshStandardMaterial({ map: getMalteseBuildingTexture('#6e2c26'), roughness: 0.82 });
    const facadeBlue = new THREE.MeshStandardMaterial({ map: getMalteseBuildingTexture('#274c73'), roughness: 0.82 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe6d2aa, roughness: 0.84 });

    // 1. MASSIVE EAST VALLETTA BASTION WALL (right side of reference photo)
    const eastBastion = new THREE.Mesh(new THREE.BoxGeometry(28, 14.5, 130), bastionMat);
    eastBastion.position.set(36, 7.2, 32);
    eastBastion.rotation.y = -0.04;
    eastBastion.castShadow = true;
    eastBastion.receiveShadow = true;
    this.root.add(eastBastion);

    // Bastion top stone parapet & lush green Mediterranean trees along top of wall
    const eastParapet = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 130), stoneMat);
    eastParapet.position.set(22.4, 14.8, 32);
    this.root.add(eastParapet);

    for (let tz = -22; tz <= 86; tz += 14) {
      const tree = new THREE.Group();
      tree.position.set(26 + (tz % 5), 14.4, tz);
      const canopy = new THREE.Mesh(
        new THREE.IcosahedronGeometry(2.5, 1),
        new THREE.MeshStandardMaterial({ color: 0x567d39, roughness: 0.85 })
      );
      canopy.position.y = 2.0;
      tree.add(canopy);
      this.root.add(tree);
    }

    // Valletta skyline townhouses & Basilica dome rising east of the bastion
    const facades = [facadeTeal, facadeMaroon, facadeBlue];
    for (let i = 0; i < 8; i++) {
      const bh = 12 + (i % 3) * 4;
      const b = new THREE.Mesh(new THREE.BoxGeometry(16, bh, 14), facades[i % 3]);
      b.position.set(58 + (i % 2) * 8, bh * 0.5 + 8, -32 + i * 16);
      b.castShadow = true;
      this.root.add(b);
    }

    // 2. WEST FLORIANA STEPPED RETAINING WALL, GREEN LAWN, & UPPER CAR-PARK VIADUCT (left side of photo)
    const westRetainingWall = new THREE.Mesh(new THREE.BoxGeometry(4.5, 8.5, 125), bastionMat);
    westRetainingWall.position.set(-24.5, 4.2, 32);
    westRetainingWall.castShadow = true;
    westRetainingWall.receiveShadow = true;
    this.root.add(westRetainingWall);

    // Lush green Floriana garden lawn next to the retaining wall
    const westLawn = new THREE.Mesh(new THREE.BoxGeometry(36, 1.2, 125), lawnMat);
    westLawn.position.set(-44, 0.2, 32);
    westLawn.receiveShadow = true;
    this.root.add(westLawn);

    for (let tz = -15; tz <= 85; tz += 16) {
      this.addMediterraneanTree(-33 - (tz % 4), tz, false, 1.25, false);
    }

    // Elevated limestone car-park viaduct deck & parked cars (upper-left of reference photo)
    const viaduct = new THREE.Mesh(new THREE.BoxGeometry(24, 9.2, 90), bastionMat);
    viaduct.position.set(-54, 4.6, 52);
    viaduct.receiveShadow = true;
    this.root.add(viaduct);
    const viaductDeck = new THREE.Mesh(new THREE.BoxGeometry(22, 0.3, 88), roadMat);
    viaductDeck.position.set(-54, 9.3, 52);
    this.root.add(viaductDeck);

    const carColors = [0xd8dde3, 0x264b73, 0x9e2e2e, 0x3b4248, 0xe8e0d0];
    for (let cz = 16; cz <= 86; cz += 7) {
      const car = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 1.25, 4.2),
        new THREE.MeshStandardMaterial({ color: carColors[cz % carColors.length], roughness: 0.4 })
      );
      car.position.set(-49, 10.0, cz);
      this.root.add(car);
    }

    // 3. NORTH VALLETTA SKYLINE (beyond City Gate & Parliament)
    for (let nx = -68; nx <= 68; nx += 18) {
      if (Math.abs(nx) < 10) continue;
      const bh = 14 + (Math.abs(nx) % 3) * 3;
      const building = new THREE.Mesh(new THREE.BoxGeometry(15, bh, 16), facades[Math.abs(nx) % 3]);
      building.position.set(nx, bh * 0.5 + 1.5, -62);
      building.castShadow = true;
      this.root.add(building);
    }
    // Valletta Parliament / Opera silhouette behind City Gate
    const parliament = new THREE.Mesh(new THREE.BoxGeometry(28, 13, 14), stoneMat);
    parliament.position.set(16, 6.5, -56);
    parliament.castShadow = true;
    this.root.add(parliament);

    // 4. FAR SOUTH FLORIANA SKYLINE & ST. PUBLIUS CHURCH SPIRES/DOME (top of reference photo!)
    for (let sx = -76; sx <= 76; sx += 17) {
      const bh = 13 + (Math.abs(sx) % 4) * 3;
      const b = new THREE.Mesh(new THREE.BoxGeometry(15, bh, 15), facades[Math.abs(sx) % 3]);
      b.position.set(sx, bh * 0.5, 114);
      this.root.add(b);
    }
    // Iconic Floriana Church dome & twin bell-towers rising at the horizon
    const churchBody = new THREE.Mesh(new THREE.BoxGeometry(18, 16, 16), stoneMat);
    churchBody.position.set(6, 8, 122);
    const churchDome = new THREE.Mesh(
      new THREE.SphereGeometry(5.5, 18, 12),
      new THREE.MeshStandardMaterial({ color: 0xb8523d, roughness: 0.65 })
    );
    churchDome.position.set(6, 18, 122);
    const spireL = new THREE.Mesh(new THREE.ConeGeometry(2.0, 9, 8), stoneMat);
    spireL.position.set(-2, 20, 116);
    const spireR = new THREE.Mesh(new THREE.ConeGeometry(2.0, 9, 8), stoneMat);
    spireR.position.set(14, 20, 116);
    this.root.add(churchBody, churchDome, spireL, spireR);

    // Playable perimeter boundary wall colliders around Triton Fountain Plaza (so player stays cleanly in bounds)
    this.staticObstacles.push(
      { kind: 'box', minX: -32, maxX: -27.5, minZ: -35, maxZ: 60, label: 'West Boundary' },
      { kind: 'box', minX: 27.5, maxX: 32, minZ: -35, maxZ: 60, label: 'East Boundary' }
    );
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
    this.heroBus.position.set(4.8, 0, 88);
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
    this.heroBus.position.set(4.8, 0, 88);
  }

  startBusDeparture(): void {
    this.busDeparting = true;
    this.extractionPad.visible = false;
  }

  isBusReadyForBoarding(): boolean {
    return this.busArrived && !this.busDeparting;
  }

  getZoneBounds(zoneIndex: number): { minX: number; maxX: number; minZ: number; maxZ: number } {
    const zMax = zoneIndex === 0 ? 6.8 : zoneIndex === 1 ? 26.2 : 50.8;
    const xLimit = zoneIndex === 2 ? 10.6 : 26.5;
    return {
      minX: -xLimit,
      maxX: xLimit,
      minZ: -30.5,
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

    // Gentle Maltese flag flutter
    if (this.flagMeshes.length >= 2) {
      this.flagMeshes[0].rotation.y = Math.sin(this.elapsed * 4.2) * 0.14;
      this.flagMeshes[1].rotation.y = Math.sin(this.elapsed * 4.2 - 0.5) * 0.22;
    }

    // Triton Fountain water shimmer + concentric surface ripples (NO vertical clipping!)
    if (this.fountainWaterMat) {
      this.fountainWaterMat.emissiveIntensity = 0.4 + Math.sin(this.elapsed * 2.8) * 0.12;
    }
    for (const r of this.waterRipples) {
      r.t = (r.t + dt * r.speed) % 1;
      const s = 1.0 + r.t * 3.1;
      r.mesh.scale.set(s, s, 1);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - r.t) * 0.55;
    }

    // Smooth water droplets arcing from upper dish into basin
    for (const d of this.waterDrops) {
      d.t = (d.t + dt * d.speed) % 1;
      const r = 0.65 + d.t * d.spread;
      const y = 4.25 + Math.sin(d.t * Math.PI) * 0.9 - d.t * d.t * 3.25;
      d.mesh.position.set(Math.cos(d.angle) * r, y, Math.sin(d.angle) * r);
    }

    // Animate Zone Gates opening (Tallinja bus drives aside & pedestrian gates retract)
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

    // Route 82 hero bus pulling smoothly into Bay A4 from the bus canyon
    if (this.busActive && !this.busArrived) {
      this.busProgress = Math.min(1, this.busProgress + dt * 0.42);
      const ease = 1 - Math.pow(1 - this.busProgress, 3);
      this.heroBus.position.z = 88 - 43.5 * ease;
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
