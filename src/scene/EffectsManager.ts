import * as THREE from 'three';

export type ProjectileKind =
  | 'brush_wave'
  | 'coin'
  | 'kinnie_orb'
  | 'phone_beam'
  | 'guilt_orb'
  | 'cane_wave'
  | 'smoke_puff'
  | 'two_euro_coin'
  | 'slingshot_bolt'
  | 'lab_flask';

export interface ProjectileInstance {
  id: number;
  kind: ProjectileKind;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  damage: number;
  knockback: number;
  pierceLeft: number;
  life: number;
  maxLife: number;
  fromEnemy: boolean;
  color: number;
  scale: number;
  slowAmount?: number;
  confuseDuration?: number;
  ricochetLeft?: number;
  stealEuros?: number;
  hitIds: Set<number>;
  mesh: THREE.Object3D;
}

export interface HazardZone {
  id: number;
  kind: 'stink' | 'smoke' | 'flask_splash';
  x: number;
  z: number;
  radius: number;
  dps: number;
  slowFactor: number;
  fromPlayer: boolean;
  life: number;
  maxLife: number;
  mesh: THREE.Mesh;
  puffTimer: number;
}

export interface TelegraphZone {
  x: number;
  z: number;
  radius: number;
  life: number;
  maxLife: number;
  outerMesh: THREE.Mesh;
  innerMesh: THREE.Mesh;
  onTrigger: () => void;
}

export interface PickupInstance {
  id: number;
  kind: 'xp' | 'euro' | 'pastizzi';
  x: number;
  z: number;
  value: number;
  life: number;
  bobPhase: number;
  mesh: THREE.Object3D;
}

export interface ParticleInstance {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  mesh: THREE.Mesh;
}

export interface RingEffect {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

export interface DecoyInstance {
  x: number;
  z: number;
  life: number;
  mesh: THREE.Group;
}

interface SpeechBubbleRef {
  el: HTMLDivElement;
  worldPos: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface FloatingTextRef {
  el: HTMLDivElement;
  worldPos: THREE.Vector3;
  life: number;
  maxLife: number;
}

/**
 * Manages smooth stylized 3D projectiles, pickups, soft particles, expanding rings,
 * and pooled DOM screen-space speech bubbles & floating damage numbers.
 */
export class EffectsManager {
  readonly root = new THREE.Group();
  readonly projectiles: ProjectileInstance[] = [];
  readonly pickups: PickupInstance[] = [];
  readonly decoys: DecoyInstance[] = [];
  readonly hazardZones: HazardZone[] = [];
  private readonly telegraphs: TelegraphZone[] = [];
  private readonly particles: ParticleInstance[] = [];
  private readonly rings: RingEffect[] = [];

  private readonly overlayLayer: HTMLDivElement;
  private readonly speechBubbles: SpeechBubbleRef[] = [];
  private readonly floatingTexts: FloatingTextRef[] = [];
  private readonly playerLabelMap = new Map<string, HTMLDivElement>();
  private nextEntityId = 1;

  private readonly projVec = new THREE.Vector3();

  private readonly particleGeo = new THREE.SphereGeometry(0.11, 8, 8);
  private readonly xpGeo = new THREE.OctahedronGeometry(0.24, 1);
  private readonly coinGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.07, 16);
  private readonly pastizziGeo = new THREE.SphereGeometry(0.2, 12, 10);

  private readonly xpMat = new THREE.MeshStandardMaterial({
    color: 0x39e5c6,
    emissive: 0x0e7369,
    roughness: 0.25,
  });
  private readonly euroMat = new THREE.MeshStandardMaterial({
    color: 0xf7c93d,
    emissive: 0x735208,
    roughness: 0.28,
    metalness: 0.55,
  });
  private readonly pastizziMat = new THREE.MeshStandardMaterial({
    color: 0xe8a846,
    emissive: 0x5c3609,
    roughness: 0.55,
  });

  constructor(overlayLayer: HTMLDivElement) {
    this.overlayLayer = overlayLayer;
  }

  clearAll(): void {
    for (const p of this.projectiles) this.root.remove(p.mesh);
    this.projectiles.length = 0;

    for (const pk of this.pickups) this.root.remove(pk.mesh);
    this.pickups.length = 0;

    for (const d of this.decoys) this.root.remove(d.mesh);
    this.decoys.length = 0;

    for (const h of this.hazardZones) this.root.remove(h.mesh);
    this.hazardZones.length = 0;

    for (const tg of this.telegraphs) {
      this.root.remove(tg.outerMesh);
      this.root.remove(tg.innerMesh);
    }
    this.telegraphs.length = 0;

    for (const pt of this.particles) this.root.remove(pt.mesh);
    this.particles.length = 0;

    for (const r of this.rings) this.root.remove(r.mesh);
    this.rings.length = 0;

    for (const b of this.speechBubbles) b.el.remove();
    this.speechBubbles.length = 0;

    for (const f of this.floatingTexts) f.el.remove();
    this.floatingTexts.length = 0;

    for (const lbl of this.playerLabelMap.values()) lbl.remove();
    this.playerLabelMap.clear();
  }

  syncPlayerLabels(
    entries: { id: string; text: string; x: number; y: number; z: number; downed: boolean }[],
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number
  ): void {
    const activeIds = new Set<string>();
    for (const e of entries) {
      activeIds.add(e.id);
      let el = this.playerLabelMap.get(e.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'player-nameplate';
        this.overlayLayer.appendChild(el);
        this.playerLabelMap.set(e.id, el);
      }
      el.textContent = e.text;
      el.classList.toggle('downed', e.downed);
      this.projVec.set(e.x, e.y, e.z).project(camera);
      if (this.projVec.z > 1) {
        el.style.display = 'none';
      } else {
        el.style.display = 'block';
        const sx = (this.projVec.x * 0.5 + 0.5) * width;
        const sy = (-this.projVec.y * 0.5 + 0.5) * height;
        el.style.transform = `translate(-50%, -100%) translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
      }
    }
    for (const [id, el] of this.playerLabelMap.entries()) {
      if (!activeIds.has(id)) {
        el.remove();
        this.playerLabelMap.delete(id);
      }
    }
  }

  spawnProjectile(opts: Omit<ProjectileInstance, 'id' | 'hitIds' | 'mesh' | 'maxLife' | 'scale'> & { color: number; scale?: number }): void {
    const scale = opts.scale ?? 1;
    let mesh: THREE.Object3D;

    if (opts.kind === 'brush_wave') {
      const m = new THREE.Mesh(
        new THREE.TorusGeometry(0.55 * scale, 0.1, 8, 16, Math.PI * 0.85),
        new THREE.MeshBasicMaterial({ color: opts.color, transparent: true, opacity: 0.9 })
      );
      m.rotation.x = Math.PI / 2;
      m.rotation.z = -Math.atan2(opts.vx, opts.vz) - Math.PI * 0.92;
      mesh = m;
    } else if (opts.kind === 'coin' || opts.kind === 'two_euro_coin') {
      const m = new THREE.Mesh(
        this.coinGeo,
        new THREE.MeshStandardMaterial({
          color: opts.color,
          emissive: opts.kind === 'two_euro_coin' ? 0x996a0e : 0x6b4d09,
          metalness: 0.72,
          roughness: 0.22,
        })
      );
      m.scale.setScalar(scale * (opts.kind === 'two_euro_coin' ? 1.55 : 1.15));
      mesh = m;
    } else if (opts.kind === 'smoke_puff') {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.42 * scale, 10, 10),
        new THREE.MeshStandardMaterial({
          color: opts.color,
          transparent: true,
          opacity: 0.72,
          roughness: 0.95,
        })
      );
      mesh = m;
    } else if (opts.kind === 'slingshot_bolt') {
      const m = new THREE.Mesh(
        new THREE.ConeGeometry(0.15 * scale, 0.56 * scale, 10),
        new THREE.MeshStandardMaterial({ color: opts.color, metalness: 0.75, roughness: 0.2 })
      );
      m.rotation.x = Math.PI / 2;
      m.rotation.z = -Math.atan2(opts.vx, opts.vz);
      mesh = m;
    } else if (opts.kind === 'lab_flask') {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12 * scale, 0.26 * scale, 0.42 * scale, 10),
        new THREE.MeshStandardMaterial({ color: opts.color, emissive: 0x17804f, roughness: 0.25 })
      );
      mesh = m;
    } else if (opts.kind === 'kinnie_orb' || opts.kind === 'guilt_orb') {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.22 * scale, 12, 10),
        new THREE.MeshStandardMaterial({
          color: opts.color,
          emissive: opts.fromEnemy ? 0x611338 : 0x803706,
          roughness: 0.3,
        })
      );
      mesh = m;
    } else if (opts.kind === 'phone_beam') {
      const m = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.12 * scale, 0.44 * scale, 6, 10),
        new THREE.MeshBasicMaterial({ color: opts.color })
      );
      m.rotation.x = Math.PI / 2;
      m.rotation.z = -Math.atan2(opts.vx, opts.vz);
      mesh = m;
    } else {
      const m = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.14, 0.55 * scale, 6, 10),
        new THREE.MeshBasicMaterial({ color: opts.color })
      );
      m.rotation.x = Math.PI / 2;
      m.rotation.z = -Math.atan2(opts.vx, opts.vz);
      mesh = m;
    }

    mesh.position.set(opts.x, 1.0, opts.z);
    this.root.add(mesh);

    this.projectiles.push({
      ...opts,
      id: this.nextEntityId++,
      scale,
      maxLife: opts.life,
      hitIds: new Set(),
      mesh,
    });
  }

  spawnHazardZone(
    kind: 'stink' | 'smoke' | 'flask_splash',
    x: number,
    z: number,
    radius: number,
    dps: number,
    life: number,
    fromPlayer = false
  ): void {
    const color = kind === 'stink' ? 0x76cc24 : kind === 'flask_splash' ? 0x3ef29b : 0x8a9299;
    const mesh = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 28),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.06, z);
    this.root.add(mesh);
    this.hazardZones.push({
      id: this.nextEntityId++,
      kind,
      x,
      z,
      radius,
      dps,
      slowFactor: kind === 'smoke' ? 0.68 : kind === 'flask_splash' ? 0.55 : 0.78,
      fromPlayer,
      life,
      maxLife: life,
      mesh,
      puffTimer: 0.1,
    });
  }

  spawnTelegraph(x: number, z: number, radius: number, duration: number, onTrigger: () => void): void {
    const outerMesh = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.9, radius, 32),
      new THREE.MeshBasicMaterial({ color: 0xff3d3d, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    outerMesh.rotation.x = -Math.PI / 2;
    outerMesh.position.set(x, 0.08, z);

    const innerMesh = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 32),
      new THREE.MeshBasicMaterial({ color: 0xff4538, transparent: true, opacity: 0.32, depthWrite: false })
    );
    innerMesh.rotation.x = -Math.PI / 2;
    innerMesh.position.set(x, 0.07, z);
    innerMesh.scale.setScalar(0.05);

    this.root.add(outerMesh, innerMesh);
    this.telegraphs.push({
      x,
      z,
      radius,
      life: duration,
      maxLife: duration,
      outerMesh,
      innerMesh,
      onTrigger,
    });
  }

  spawnRing(x: number, z: number, color: number, startScale: number, endScale: number, duration = 0.34): void {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 1.0, 28),
      new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.12, z);
    mesh.scale.setScalar(startScale);
    this.root.add(mesh);
    this.rings.push({ mesh, life: duration, maxLife: duration, startScale, endScale });
  }

  spawnBurst(x: number, y: number, z: number, color: number, count = 8, speed = 5): void {
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(x, y, z);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const spd = speed * (0.45 + Math.random() * 0.75);
      this.root.add(mesh);
      this.particles.push({
        x,
        y,
        z,
        vx: Math.cos(angle) * spd,
        vy: 2.2 + Math.random() * 3.0,
        vz: Math.sin(angle) * spd,
        life: 0.42 + Math.random() * 0.25,
        maxLife: 0.65,
        mesh,
      });
    }
  }

  spawnPickup(kind: 'xp' | 'euro' | 'pastizzi', x: number, z: number, value: number): void {
    let mesh: THREE.Object3D;
    if (kind === 'xp') {
      mesh = new THREE.Mesh(this.xpGeo, this.xpMat);
    } else if (kind === 'euro') {
      const m = new THREE.Mesh(this.coinGeo, this.euroMat);
      m.rotation.x = Math.PI / 2;
      mesh = m;
    } else {
      const m = new THREE.Mesh(this.pastizziGeo, this.pastizziMat);
      m.scale.set(1.3, 0.68, 0.9);
      mesh = m;
    }
    mesh.position.set(x, 0.55, z);
    this.root.add(mesh);

    this.pickups.push({
      id: this.nextEntityId++,
      kind,
      x,
      z,
      value,
      life: 26,
      bobPhase: Math.random() * Math.PI * 2,
      mesh,
    });
  }

  spawnDecoy(x: number, z: number, duration: number, isCoinPile = false): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.2, 0.38, 6, 12),
      new THREE.MeshStandardMaterial({
        color: isCoinPile ? 0xf5c842 : 0x3ec9ff,
        emissive: isCoinPile ? 0x805d07 : 0x105d80,
        roughness: 0.35,
      })
    );
    body.position.y = 0.55;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1.0, 24),
      new THREE.MeshBasicMaterial({
        color: isCoinPile ? 0xf5c842 : 0x62d9ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    g.add(body, ring);
    this.root.add(g);
    this.decoys.push({ x, z, life: duration, mesh: g });
  }

  spawnSpeechBubble(x: number, y: number, z: number, text: string, isStudent = false, duration = 2.2): void {
    while (this.speechBubbles.length >= 6) {
      const oldest = this.speechBubbles.shift();
      oldest?.el.remove();
    }
    const el = document.createElement('div');
    el.className = isStudent ? 'speech-bubble student-bubble' : 'speech-bubble beggar-bubble';
    el.textContent = text;
    this.overlayLayer.appendChild(el);
    this.speechBubbles.push({
      el,
      worldPos: new THREE.Vector3(x, y, z),
      life: duration,
      maxLife: duration,
    });
  }

  spawnFloatingText(x: number, y: number, z: number, text: string, variant: 'dmg' | 'crit' | 'heal' | 'euro'): void {
    if (this.floatingTexts.length > 26) {
      const oldest = this.floatingTexts.shift();
      oldest?.el.remove();
    }
    const el = document.createElement('div');
    el.className = `float-text float-${variant}`;
    el.textContent = text;
    this.overlayLayer.appendChild(el);
    this.floatingTexts.push({
      el,
      worldPos: new THREE.Vector3(x, y, z),
      life: 0.72,
      maxLife: 0.72,
    });
  }

  updateVisuals(dt: number, camera: THREE.PerspectiveCamera, width: number, height: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.root.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.1, p.y + p.vy * dt);
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);
      p.mesh.scale.setScalar(Math.max(0.1, p.life / p.maxLife));
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.root.remove(r.mesh);
        this.rings.splice(i, 1);
        continue;
      }
      const t = 1 - r.life / r.maxLife;
      const sc = r.startScale + (r.endScale - r.startScale) * t;
      r.mesh.scale.setScalar(sc);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
    }

    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const d = this.decoys[i];
      d.life -= dt;
      d.mesh.rotation.y += dt * 4.5;
      if (d.life <= 0) {
        this.root.remove(d.mesh);
        this.decoys.splice(i, 1);
      }
    }

    for (let i = this.hazardZones.length - 1; i >= 0; i--) {
      const h = this.hazardZones[i];
      h.life -= dt;
      if (h.life <= 0) {
        this.root.remove(h.mesh);
        this.hazardZones.splice(i, 1);
        continue;
      }
      const fade = Math.min(1, h.life / 1.0);
      (h.mesh.material as THREE.MeshBasicMaterial).opacity = 0.36 * fade;
      h.puffTimer -= dt;
      if (h.puffTimer <= 0) {
        h.puffTimer = 0.35;
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * h.radius * 0.7;
        this.spawnBurst(
          h.x + Math.cos(a) * r,
          0.35,
          h.z + Math.sin(a) * r,
          h.kind === 'stink' ? 0x8de034 : h.kind === 'flask_splash' ? 0x5effb0 : 0xa5adb5,
          2,
          1.1
        );
      }
    }

    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const tg = this.telegraphs[i];
      tg.life -= dt;
      const pct = Math.max(0.05, Math.min(1, 1 - tg.life / tg.maxLife));
      tg.innerMesh.scale.setScalar(pct);
      if (tg.life <= 0) {
        this.root.remove(tg.outerMesh);
        this.root.remove(tg.innerMesh);
        this.telegraphs.splice(i, 1);
        tg.onTrigger();
      }
    }

    for (const pk of this.pickups) {
      pk.bobPhase += dt * 3.8;
      pk.mesh.position.y = 0.55 + Math.sin(pk.bobPhase) * 0.14;
      pk.mesh.rotation.y += dt * 2.4;
    }

    for (let i = this.speechBubbles.length - 1; i >= 0; i--) {
      const b = this.speechBubbles[i];
      b.life -= dt;
      if (b.life <= 0) {
        b.el.remove();
        this.speechBubbles.splice(i, 1);
        continue;
      }
      b.worldPos.y += dt * 0.25;
      this.projVec.copy(b.worldPos).project(camera);
      if (this.projVec.z > 1) {
        b.el.style.display = 'none';
      } else {
        b.el.style.display = 'block';
        const sx = (this.projVec.x * 0.5 + 0.5) * width;
        const sy = (-this.projVec.y * 0.5 + 0.5) * height;
        b.el.style.transform = `translate(-50%, -100%) translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
        b.el.style.opacity = b.life < 0.4 ? (b.life / 0.4).toFixed(2) : '1';
      }
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const f = this.floatingTexts[i];
      f.life -= dt;
      if (f.life <= 0) {
        f.el.remove();
        this.floatingTexts.splice(i, 1);
        continue;
      }
      f.worldPos.y += dt * 1.45;
      this.projVec.copy(f.worldPos).project(camera);
      if (this.projVec.z > 1) {
        f.el.style.display = 'none';
      } else {
        f.el.style.display = 'block';
        const sx = (this.projVec.x * 0.5 + 0.5) * width;
        const sy = (-this.projVec.y * 0.5 + 0.5) * height;
        f.el.style.transform = `translate(-50%, -50%) translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
        f.el.style.opacity = Math.min(1, (f.life / f.maxLife) * 1.4).toFixed(2);
      }
    }
  }
}
