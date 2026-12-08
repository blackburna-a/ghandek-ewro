import * as THREE from 'three';
import { getMaltaTerrainTexture } from '../utils/textures';

interface BoatRef {
  group: THREE.Group;
  baseY: number;
  phase: number;
  radius: number;
  orbitSpeed: number;
  centerX: number;
  centerZ: number;
}

interface CloudRef {
  group: THREE.Group;
  speed: number;
  limit: number;
}

/**
 * Smooth sunlit Mediterranean 3D relief diorama of Malta, Gozo, and Comino
 * with coastal cliffs, Valletta peninsula, harbors, bobbing Luzzu boats, and Triton Fountain beacon.
 */
export class MaltaDiorama {
  readonly root = new THREE.Group();
  readonly islandGroup = new THREE.Group();
  private readonly tritonAnchor = new THREE.Object3D();
  private readonly beaconRings: THREE.Mesh[] = [];
  private readonly boats: BoatRef[] = [];
  private readonly clouds: CloudRef[] = [];
  private seaMesh!: THREE.Mesh;
  private seaBaseY!: Float32Array;
  private elapsed = 0;

  constructor() {
    this.buildSea();
    this.buildIslands();
    this.buildVallettaMiniatures();
    this.buildLuzzuBoats();
    this.buildClouds();
    this.root.add(this.islandGroup);
  }

  private buildSea(): void {
    const seaGeo = new THREE.PlaneGeometry(160, 160, 56, 56);
    seaGeo.rotateX(-Math.PI / 2);
    const pos = seaGeo.attributes.position as THREE.BufferAttribute;
    this.seaBaseY = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      this.seaBaseY[i] = pos.getY(i);
    }

    const seaMat = new THREE.MeshStandardMaterial({
      color: 0x167fa6,
      roughness: 0.28,
      metalness: 0.16,
    });
    this.seaMesh = new THREE.Mesh(seaGeo, seaMat);
    this.seaMesh.position.y = -0.35;
    this.seaMesh.receiveShadow = true;
    this.root.add(this.seaMesh);

    const shelf = new THREE.Mesh(
      new THREE.CylinderGeometry(24, 27, 0.22, 48),
      new THREE.MeshStandardMaterial({
        color: 0x2cb0bf,
        roughness: 0.4,
        transparent: true,
        opacity: 0.52,
      })
    );
    shelf.position.y = -0.26;
    this.islandGroup.add(shelf);
  }

  private createSmoothIsland(
    points: [number, number][],
    layers: { height: number; insetScale: number; color: number; yOffset: number; textured?: boolean }[]
  ): THREE.Group {
    const group = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) {
      shape.lineTo(points[i][0], points[i][1]);
    }
    shape.closePath();

    let cx = 0;
    let cz = 0;
    for (const [x, z] of points) {
      cx += x;
      cz += z;
    }
    cx /= points.length;
    cz /= points.length;

    const terrainTex = getMaltaTerrainTexture();

    for (const layer of layers) {
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: layer.height,
        bevelEnabled: true,
        bevelThickness: 0.12,
        bevelSize: 0.14,
        bevelSegments: 2,
        curveSegments: 10,
      });
      geo.rotateX(Math.PI / 2);

      const mat = new THREE.MeshStandardMaterial({
        color: layer.color,
        map: layer.textured ? terrainTex : null,
        roughness: 0.82,
        metalness: 0.04,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.position.set(cx * (1 - layer.insetScale), layer.yOffset + layer.height, cz * (1 - layer.insetScale));
      mesh.scale.set(layer.insetScale, 1, layer.insetScale);
      group.add(mesh);
    }
    return group;
  }

  private buildIslands(): void {
    const maltaOutline: [number, number][] = [
      [-11.5, -1.6],
      [-10.2, -3.1],
      [-7.8, -2.5],
      [-6.0, -3.6],
      [-3.5, -3.2],
      [-0.8, -2.6],
      [1.2, -2.1],
      [2.0, -1.1],
      [2.2, -1.9],
      [3.7, -2.35],
      [3.95, -1.45],
      [2.65, -0.8],
      [3.85, -0.35],
      [5.4, 0.7],
      [6.4, 2.3],
      [5.2, 4.1],
      [2.8, 5.1],
      [-0.4, 5.2],
      [-3.8, 4.4],
      [-7.4, 3.0],
      [-9.8, 1.4],
      [-11.4, -0.2],
    ];

    this.islandGroup.add(
      this.createSmoothIsland(maltaOutline, [
        { height: 0.52, insetScale: 1.0, color: 0xe0c892, yOffset: -0.25 },
        { height: 0.42, insetScale: 0.92, color: 0xcab072, yOffset: 0.25, textured: true },
        { height: 0.36, insetScale: 0.7, color: 0xaab46b, yOffset: 0.66, textured: true },
      ])
    );

    // Mdina hilltop silhouette
    const limestoneMat = new THREE.MeshStandardMaterial({ color: 0xe6cf9c, roughness: 0.8 });
    const mdina = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.55, 16), limestoneMat);
    mdina.position.set(-3.4, 1.45, 1.3);
    mdina.castShadow = true;
    const mdinaDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 14, 10),
      new THREE.MeshStandardMaterial({ color: 0xc75b39, roughness: 0.65 })
    );
    mdinaDome.position.set(-3.4, 1.8, 1.3);
    this.islandGroup.add(mdina, mdinaDome);

    // Gozo (Għawdex)
    const gozoOutline: [number, number][] = [
      [-18.8, -6.2],
      [-16.4, -7.8],
      [-13.5, -7.3],
      [-11.8, -5.6],
      [-12.6, -4.0],
      [-15.6, -3.5],
      [-18.2, -4.4],
    ];
    this.islandGroup.add(
      this.createSmoothIsland(gozoOutline, [
        { height: 0.48, insetScale: 1.0, color: 0xdcc088, yOffset: -0.25 },
        { height: 0.38, insetScale: 0.85, color: 0xb9b06d, yOffset: 0.2, textured: true },
      ])
    );

    const citta = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 0.45, 12), limestoneMat);
    citta.position.set(-15.3, 1.0, -5.6);
    this.islandGroup.add(citta);

    // Comino (Kemmuna) & Blue Lagoon
    const cominoOutline: [number, number][] = [
      [-12.4, -3.5],
      [-10.9, -3.8],
      [-10.6, -2.7],
      [-12.1, -2.5],
    ];
    this.islandGroup.add(
      this.createSmoothIsland(cominoOutline, [
        { height: 0.36, insetScale: 1.0, color: 0xe2ca94, yOffset: -0.22 },
        { height: 0.25, insetScale: 0.72, color: 0xb2b26e, yOffset: 0.14 },
      ])
    );

    const lagoon = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 0.1, 24),
      new THREE.MeshStandardMaterial({ color: 0x3ce0d0, roughness: 0.28 })
    );
    lagoon.position.set(-11.8, -0.2, -3.4);
    this.islandGroup.add(lagoon);
  }

  private buildVallettaMiniatures(): void {
    const bastionMat = new THREE.MeshStandardMaterial({ color: 0xe6cb8f, roughness: 0.78 });
    const gridMat = new THREE.MeshStandardMaterial({ color: 0xf1dbb0, roughness: 0.8 });
    const domeMat = new THREE.MeshStandardMaterial({ color: 0xb94f3a, roughness: 0.62 });

    const vallettaBase = new THREE.Group();
    vallettaBase.position.set(2.45, 0.78, -1.42);
    vallettaBase.rotation.y = -0.35;

    const platform = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.48, 1.2), bastionMat);
    platform.position.set(0.3, 0.15, 0);
    platform.castShadow = true;
    vallettaBase.add(platform);

    for (let gx = -0.38; gx <= 1.08; gx += 0.34) {
      for (let gz = -0.34; gz <= 0.34; gz += 0.26) {
        const bh = 0.2 + ((Math.abs(gx * 7 + gz * 13) % 1) * 0.16);
        const block = new THREE.Mesh(new THREE.BoxGeometry(0.24, bh, 0.18), gridMat);
        block.position.set(gx, 0.39 + bh * 0.5, gz);
        block.castShadow = true;
        vallettaBase.add(block);
      }
    }

    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), domeMat);
    dome.position.set(0.42, 0.78, -0.2);
    vallettaBase.add(dome);

    this.tritonAnchor.position.set(-0.85, 0.55, 0.02);
    vallettaBase.add(this.tritonAnchor);

    const miniBasin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.3, 0.12, 20),
      new THREE.MeshStandardMaterial({ color: 0x35d4c5, roughness: 0.25 })
    );
    this.tritonAnchor.add(miniBasin);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd147,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 2; i++) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.48, 28), ringMat.clone());
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08 + i * 0.12;
      this.tritonAnchor.add(ring);
      this.beaconRings.push(ring);
    }

    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.06, 1.1, 10),
      new THREE.MeshBasicMaterial({ color: 0xffe074, transparent: true, opacity: 0.45 })
    );
    spire.position.y = 0.65;
    this.tritonAnchor.add(spire);

    this.islandGroup.add(vallettaBase);
  }

  private buildLuzzuBoats(): void {
    const spots: [number, number, number][] = [
      [3.2, -0.6, 0.55],
      [2.1, -2.6, 0.5],
      [7.2, 2.4, 0.65],
      [-6.8, -4.4, 0.6],
      [-11.2, -4.2, 0.5],
    ];

    for (let i = 0; i < spots.length; i++) {
      const [cx, cz, r] = spots[i];
      const boat = new THREE.Group();
      const hull = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.11, 0.32, 6, 10),
        new THREE.MeshStandardMaterial({ color: 0x165aa6, roughness: 0.55 })
      );
      hull.rotation.z = Math.PI / 2;
      const stripe = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.115, 0.28, 4, 10),
        new THREE.MeshStandardMaterial({ color: 0xf4c842, roughness: 0.55 })
      );
      stripe.rotation.z = Math.PI / 2;
      stripe.position.y = 0.04;
      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(0.15, 0.12, 0.12),
        new THREE.MeshStandardMaterial({ color: 0xd93b3b, roughness: 0.55 })
      );
      cabin.position.y = 0.11;
      boat.add(hull, stripe, cabin);
      boat.position.set(cx, -0.22, cz);
      this.islandGroup.add(boat);

      this.boats.push({
        group: boat,
        baseY: -0.22,
        phase: i * 1.4,
        radius: r,
        orbitSpeed: 0.35 + (i % 3) * 0.12,
        centerX: cx,
        centerZ: cz,
      });
    }
  }

  private buildClouds(): void {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      transparent: true,
      opacity: 0.88,
    });
    const layout: [number, number, number][] = [
      [-16, 8.5, -10],
      [14, 9.2, -12],
      [-9, 10.0, 11],
      [17, 8.8, 8],
    ];
    for (let i = 0; i < layout.length; i++) {
      const [x, y, z] = layout[i];
      const g = new THREE.Group();
      const p1 = new THREE.Mesh(new THREE.SphereGeometry(1.15, 12, 10), cloudMat);
      p1.scale.set(1.6, 0.65, 1.0);
      const p2 = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 10), cloudMat);
      p2.position.set(0.8, 0.32, 0.1);
      const p3 = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 10), cloudMat);
      p3.position.set(-1.1, -0.05, -0.2);
      g.add(p1, p2, p3);
      g.position.set(x, y, z);
      this.root.add(g);
      this.clouds.push({ group: g, speed: 0.35 + (i % 2) * 0.18, limit: 26 });
    }
  }

  getTritonWorldPosition(target = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    return this.tritonAnchor.getWorldPosition(target);
  }

  update(dt: number, rotationSpeed: number): void {
    this.elapsed += dt;
    this.islandGroup.rotation.y += rotationSpeed * dt;

    const pos = this.seaMesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const wave =
        Math.sin(vx * 0.25 + this.elapsed * 1.4) * 0.08 +
        Math.cos(vz * 0.28 + this.elapsed * 1.1) * 0.07;
      pos.setY(i, this.seaBaseY[i] + wave);
    }
    pos.needsUpdate = true;

    for (let i = 0; i < this.beaconRings.length; i++) {
      const ring = this.beaconRings[i];
      const t = (this.elapsed * 0.9 + i * 0.5) % 1;
      const scale = 0.85 + t * 1.6;
      ring.scale.set(scale, scale, 1);
      (ring.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.9;
    }

    for (const b of this.boats) {
      const a = this.elapsed * b.orbitSpeed + b.phase;
      b.group.position.x = b.centerX + Math.cos(a) * b.radius;
      b.group.position.z = b.centerZ + Math.sin(a) * b.radius;
      b.group.position.y = b.baseY + Math.sin(this.elapsed * 2.5 + b.phase) * 0.04;
      b.group.rotation.y = -a;
    }

    for (const c of this.clouds) {
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > c.limit) {
        c.group.position.x = -c.limit;
      }
    }
  }
}
