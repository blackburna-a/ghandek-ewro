import * as THREE from 'three';
import type {
  BeggarType,
  CharacterVisualHandle,
  ClassId,
  SnapshotPlayer,
  WorldSnapshot,
} from '../types';
import { createBeggarMesh, createStudentMesh } from '../scene/CharacterMeshes';
import { EffectsManager } from '../scene/EffectsManager';
import { SoundEngine } from '../audio/sound';

interface MirrorPlayer {
  id: string;
  classId: ClassId;
  visual: CharacterVisualHandle;
  reviveRing: THREE.Mesh;
  targetX: number;
  targetZ: number;
  x: number;
  z: number;
  facing: number;
  moving: boolean;
  downed: boolean;
  flash: boolean;
  walkPhase: number;
}

interface MirrorBeggar {
  id: number;
  type: BeggarType;
  visual: CharacterVisualHandle;
  targetX: number;
  targetZ: number;
  x: number;
  z: number;
  facing: number;
  flash: boolean;
  walkPhase: number;
}

/**
 * Renders and smoothly interpolates the Host's authoritative WorldSnapshot on Co-op Client browsers.
 */
export class ClientMirror {
  readonly root = new THREE.Group();

  private players = new Map<string, MirrorPlayer>();
  private beggars = new Map<number, MirrorBeggar>();
  private projectiles = new Map<number, { mesh: THREE.Object3D; tx: number; tz: number }>();
  private pickups = new Map<number, { mesh: THREE.Object3D; tx: number; tz: number; bob: number }>();
  private hazards = new Map<number, THREE.Mesh>();

  latestSnapshot: WorldSnapshot | null = null;

  private readonly effects: EffectsManager;
  private readonly sound: SoundEngine;

  constructor(effects: EffectsManager, sound: SoundEngine) {
    this.effects = effects;
    this.sound = sound;
  }

  clear(): void {
    for (const p of this.players.values()) this.root.remove(p.visual.root);
    this.players.clear();
    for (const b of this.beggars.values()) this.root.remove(b.visual.root);
    this.beggars.clear();
    for (const pr of this.projectiles.values()) this.root.remove(pr.mesh);
    this.projectiles.clear();
    for (const pk of this.pickups.values()) this.root.remove(pk.mesh);
    this.pickups.clear();
    for (const hz of this.hazards.values()) this.root.remove(hz);
    this.hazards.clear();
    this.latestSnapshot = null;
  }

  applySnapshot(snap: WorldSnapshot, onAnnouncement: (t: string, s: string) => void): void {
    this.latestSnapshot = snap;

    // 1. Sync Students
    const seenPlayers = new Set<string>();
    for (const sp of snap.players) {
      seenPlayers.add(sp.id);
      let mp = this.players.get(sp.id);
      if (!mp) {
        const visual = createStudentMesh(sp.classId);
        visual.root.position.set(sp.x, 0, sp.z);
        const reviveRing = new THREE.Mesh(
          new THREE.RingGeometry(0.9, 1.25, 24),
          new THREE.MeshBasicMaterial({ color: 0xffe066, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
        );
        reviveRing.rotation.x = -Math.PI / 2;
        reviveRing.position.y = 0.05;
        reviveRing.visible = false;
        visual.root.add(reviveRing);
        this.root.add(visual.root);
        mp = {
          id: sp.id,
          classId: sp.classId,
          visual,
          reviveRing,
          targetX: sp.x,
          targetZ: sp.z,
          x: sp.x,
          z: sp.z,
          facing: sp.facing,
          moving: sp.moving,
          downed: sp.downed,
          flash: sp.flash,
          walkPhase: 0,
        };
        this.players.set(sp.id, mp);
      }
      mp.targetX = sp.x;
      mp.targetZ = sp.z;
      mp.facing = sp.facing;
      mp.moving = sp.moving;
      mp.downed = sp.downed;
      mp.flash = sp.flash;
    }
    for (const [id, mp] of this.players.entries()) {
      if (!seenPlayers.has(id)) {
        this.root.remove(mp.visual.root);
        this.players.delete(id);
      }
    }

    // 2. Sync Beggars
    const seenBeggars = new Set<number>();
    for (const sb of snap.beggars) {
      seenBeggars.add(sb.id);
      let mb = this.beggars.get(sb.id);
      if (!mb) {
        const visual = createBeggarMesh(sb.type);
        visual.root.position.set(sb.x, 0, sb.z);
        this.root.add(visual.root);
        mb = {
          id: sb.id,
          type: sb.type,
          visual,
          targetX: sb.x,
          targetZ: sb.z,
          x: sb.x,
          z: sb.z,
          facing: sb.facing,
          flash: sb.flash,
          walkPhase: 0,
        };
        this.beggars.set(sb.id, mb);
      }
      mb.targetX = sb.x;
      mb.targetZ = sb.z;
      mb.facing = sb.facing;
      mb.flash = sb.flash;
    }
    for (const [id, mb] of this.beggars.entries()) {
      if (!seenBeggars.has(id)) {
        this.root.remove(mb.visual.root);
        this.beggars.delete(id);
      }
    }

    // 3. Sync Projectiles
    const seenProj = new Set<number>();
    for (const pr of snap.projectiles) {
      seenProj.add(pr.id);
      let entry = this.projectiles.get(pr.id);
      if (!entry) {
        const geo =
          pr.kind === 'coin' || pr.kind === 'two_euro_coin'
            ? new THREE.CylinderGeometry(0.24 * pr.scale, 0.24 * pr.scale, 0.08, 12)
            : new THREE.SphereGeometry(0.24 * pr.scale, 10, 8);
        const mat = new THREE.MeshBasicMaterial({ color: pr.color });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(pr.x, 1.0, pr.z);
        this.root.add(mesh);
        entry = { mesh, tx: pr.x, tz: pr.z };
        this.projectiles.set(pr.id, entry);
      }
      entry.tx = pr.x;
      entry.tz = pr.z;
    }
    for (const [id, entry] of this.projectiles.entries()) {
      if (!seenProj.has(id)) {
        this.root.remove(entry.mesh);
        this.projectiles.delete(id);
      }
    }

    // 4. Sync Pickups
    const seenPk = new Set<number>();
    for (const pk of snap.pickups) {
      seenPk.add(pk.id);
      let entry = this.pickups.get(pk.id);
      if (!entry) {
        const color = pk.kind === 'xp' ? 0x39e5c6 : pk.kind === 'euro' ? 0xf7c93d : 0xe8a846;
        const geo =
          pk.kind === 'xp'
            ? new THREE.OctahedronGeometry(0.24, 1)
            : pk.kind === 'euro'
              ? new THREE.CylinderGeometry(0.22, 0.22, 0.08, 12)
              : new THREE.SphereGeometry(0.2, 10, 8);
        const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25 }));
        mesh.position.set(pk.x, 0.55, pk.z);
        this.root.add(mesh);
        entry = { mesh, tx: pk.x, tz: pk.z, bob: Math.random() * Math.PI * 2 };
        this.pickups.set(pk.id, entry);
      }
      entry.tx = pk.x;
      entry.tz = pk.z;
    }
    for (const [id, entry] of this.pickups.entries()) {
      if (!seenPk.has(id)) {
        this.root.remove(entry.mesh);
        this.pickups.delete(id);
      }
    }

    // 5. Sync Hazards
    const seenHz = new Set<number>();
    for (const hz of snap.hazards) {
      seenHz.add(hz.id);
      if (!this.hazards.has(hz.id)) {
        const mesh = new THREE.Mesh(
          new THREE.CircleGeometry(hz.radius, 24),
          new THREE.MeshBasicMaterial({
            color: hz.kind === 'stink' ? 0x76cc24 : 0x8a9299,
            transparent: true,
            opacity: 0.36,
            depthWrite: false,
          })
        );
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(hz.x, 0.06, hz.z);
        this.root.add(mesh);
        this.hazards.set(hz.id, mesh);
      }
    }
    for (const [id, mesh] of this.hazards.entries()) {
      if (!seenHz.has(id)) {
        this.root.remove(mesh);
        this.hazards.delete(id);
      }
    }

    // 6. Replay discrete NetEvents
    for (const ev of snap.events) {
      if (ev.kind === 'speech') {
        this.effects.spawnSpeechBubble(ev.x, ev.y, ev.z, ev.text, ev.isStudent, ev.duration);
      } else if (ev.kind === 'floatText') {
        this.effects.spawnFloatingText(ev.x, ev.y, ev.z, ev.text, ev.variant);
      } else if (ev.kind === 'burst') {
        this.effects.spawnBurst(ev.x, ev.y, ev.z, ev.color, ev.count, ev.speed);
      } else if (ev.kind === 'ring') {
        this.effects.spawnRing(ev.x, ev.z, ev.color, ev.startScale, ev.endScale, ev.duration);
      } else if (ev.kind === 'announcement') {
        onAnnouncement(ev.title, ev.subtitle);
      } else if (ev.kind === 'sfx') {
        switch (ev.sound) {
          case 'hit':
            this.sound.playHitEnemy();
            break;
          case 'playerHit':
            this.sound.playPlayerHit();
            break;
          case 'pickupXp':
            this.sound.playPickupXp();
            break;
          case 'pickupEuro':
            this.sound.playPickupEuro();
            break;
          case 'heal':
            this.sound.playHeal();
            break;
          case 'levelUp':
            this.sound.playLevelUp();
            break;
          case 'bossHorn':
            this.sound.playBossHorn();
            break;
          case 'bus':
            this.sound.playBusArrival();
            break;
          case 'dash':
            this.sound.playDash();
            break;
          case 'skill':
            this.sound.playActiveSkill();
            break;
        }
      }
    }
  }

  getPlayerPosition(peerId: string): { x: number; z: number } | null {
    const mp = this.players.get(peerId);
    if (!mp) return null;
    return { x: mp.x, z: mp.z };
  }

  getLocalSnapshotPlayer(peerId: string): SnapshotPlayer | null {
    return this.latestSnapshot?.players.find((p) => p.id === peerId) ?? null;
  }

  update(dt: number): void {
    const k = Math.min(1, dt * 16);
    for (const p of this.players.values()) {
      p.x += (p.targetX - p.x) * k;
      p.z += (p.targetZ - p.z) * k;
      p.visual.root.position.set(p.x, 0, p.z);
      p.visual.bodyGroup.rotation.y = p.facing;
      if (p.downed) {
        p.visual.bodyGroup.rotation.x = 0.65;
        p.visual.bodyGroup.position.y = -0.35;
      } else {
        p.visual.bodyGroup.rotation.x = 0;
        if (p.moving) {
          p.walkPhase += dt * 12;
          const swing = Math.sin(p.walkPhase) * 0.45;
          p.visual.leftLeg.rotation.x = swing;
          p.visual.rightLeg.rotation.x = -swing;
          p.visual.leftArm.rotation.x = -swing * 0.7;
          p.visual.bodyGroup.position.y = Math.abs(Math.sin(p.walkPhase)) * 0.08;
        } else {
          p.visual.leftLeg.rotation.x = 0;
          p.visual.rightLeg.rotation.x = 0;
          p.visual.bodyGroup.position.y = 0;
        }
      }
      p.reviveRing.visible = p.downed;
      if (p.visual.aimIndicator) {
        p.visual.aimIndicator.visible = !p.downed;
        p.visual.aimIndicator.rotation.y = p.facing;
      }
      for (let i = 0; i < p.visual.flashMaterials.length; i++) {
        p.visual.flashMaterials[i].emissive.setHex(p.flash ? 0xffffff : p.visual.baseEmissives[i]);
      }
    }

    for (const b of this.beggars.values()) {
      b.x += (b.targetX - b.x) * k;
      b.z += (b.targetZ - b.z) * k;
      b.visual.root.position.set(b.x, 0, b.z);
      b.visual.bodyGroup.rotation.y = b.facing;
      b.walkPhase += dt * 8;
      const swing = Math.sin(b.walkPhase) * 0.38;
      b.visual.leftLeg.rotation.x = swing;
      b.visual.rightLeg.rotation.x = -swing;
      if (b.visual.bossRing) b.visual.bossRing.rotation.z += dt * 1.6;
      for (let i = 0; i < b.visual.flashMaterials.length; i++) {
        b.visual.flashMaterials[i].emissive.setHex(b.flash ? 0xffffff : b.visual.baseEmissives[i]);
      }
    }

    for (const pr of this.projectiles.values()) {
      pr.mesh.position.x += (pr.tx - pr.mesh.position.x) * k;
      pr.mesh.position.z += (pr.tz - pr.mesh.position.z) * k;
      pr.mesh.rotation.y += dt * 12;
    }

    for (const pk of this.pickups.values()) {
      pk.bob += dt * 3.8;
      pk.mesh.position.x += (pk.tx - pk.mesh.position.x) * k;
      pk.mesh.position.z += (pk.tz - pk.mesh.position.z) * k;
      pk.mesh.position.y = 0.55 + Math.sin(pk.bob) * 0.14;
      pk.mesh.rotation.y += dt * 2.4;
    }
  }
}
