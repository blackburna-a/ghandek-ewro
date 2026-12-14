import * as THREE from 'three';
import type {
  BeggarType,
  CharacterVisualHandle,
  ClassCustomisation,
  ClassId,
  LobbyMember,
  MiniObjectiveSnapshot,
  PickupBannerTheme,
  SnapshotPlayer,
  WeatherEventKind,
  WorldSnapshot,
} from '../types';
import type { GameArena } from '../scene/ArenaTypes';
import { ELITE_MODIFIERS } from '../data/roguelike';
import { createTmBoothMesh } from '../game/CombatSystem';
import { createOzSofraStallMesh } from '../scene/ArenaProps';
import { createBeggarMesh, createFlowerSellerMesh, createStudentMesh, createSunglassesVendorMesh, disposeCharacterVisual } from '../scene/CharacterMeshes';
import {
  EffectsManager,
  applyObjectOpacity,
  buildPickupVisualMesh,
  buildProjectileVisualMesh,
  buildTallinjaCardMesh,
  disposeObject3D,
  isSpecialPickupKind,
} from '../scene/EffectsManager';
import { SoundEngine } from '../audio/sound';

interface MirrorPlayer {
  id: string;
  classId: ClassId;
  visual: CharacterVisualHandle;
  reviveRing: THREE.Mesh;
  flashlightGroup: THREE.Group;
  flashlightOn: boolean;
  targetX: number;
  targetY: number;
  targetZ: number;
  vx: number;
  vz: number;
  x: number;
  y: number;
  z: number;
  facing: number;
  targetFacing: number;
  moving: boolean;
  downed: boolean;
  flash: boolean;
  walkPhase: number;
  cigTimer: number;
  skateTimer: number;
  scooterTimer: number;
  smokePuffTimer: number;
  skateTrailTimer: number;
  orbitCount: number;
  orbitRadius: number;
  orbitAngle: number;
  orbitSpeed: number;
  orbitCards: THREE.Object3D[];
}

interface MirrorBeggar {
  id: number;
  type: BeggarType;
  visual: CharacterVisualHandle;
  targetX: number;
  targetY: number;
  targetZ: number;
  vx: number;
  vz: number;
  x: number;
  y: number;
  z: number;
  facing: number;
  targetFacing: number;
  flash: boolean;
  walkPhase: number;
  eliteRing?: THREE.Mesh;
}

function shortestAngleLerp(current: number, target: number, alpha: number): number {
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + diff * alpha;
}

/**
 * Renders and smoothly interpolates the Host's authoritative WorldSnapshot on Co-op Client browsers
 * using velocity-assisted dead-reckoning + exponential error correction + shortest-angle slerp.
 */
export class ClientMirror {
  readonly root = new THREE.Group();

  private players = new Map<string, MirrorPlayer>();
  private beggars = new Map<number, MirrorBeggar>();
  private projectiles = new Map<number, { mesh: THREE.Object3D; tx: number; ty: number; tz: number; vx: number; vz: number }>();
  private pickups = new Map<number, { mesh: THREE.Object3D; tx: number; ty: number; tz: number; bob: number; special: boolean }>();
  private hazards = new Map<number, THREE.Mesh>();
  private vendorMesh: THREE.Group | null = null;
  private ozSofraMesh: THREE.Group | null = null;
  private tmCheckpointMesh: THREE.Group | null = null;
  private flowerSellerMesh: THREE.Group | null = null;
  private memberCustomisations = new Map<string, ClassCustomisation>();
  private animElapsed = 0;
  private timeSinceSnapshot = 0;

  hostModalActive = false;
  activeObjective: MiniObjectiveSnapshot | null = null;
  latestSnapshot: WorldSnapshot | null = null;

  private readonly effects: EffectsManager;
  private readonly sound: SoundEngine;

  constructor(effects: EffectsManager, sound: SoundEngine) {
    this.effects = effects;
    this.sound = sound;
  }

  setLobbyMembers(members: LobbyMember[]): void {
    this.memberCustomisations.clear();
    for (const m of members) {
      if (m.customisation) {
        this.memberCustomisations.set(m.id, m.customisation);
      }
    }
  }

  private buildFlashlightGroup(): THREE.Group {
    const g = new THREE.Group();
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(5.8, 15.2, 22, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffe49e,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    cone.rotation.x = -Math.PI / 2;
    cone.position.set(0, 1.05, 7.6);
    const groundBeam = new THREE.Mesh(
      new THREE.CircleGeometry(14.5, 22, Math.PI * 0.5 - 0.44, 0.88),
      new THREE.MeshBasicMaterial({
        color: 0xffe6a3,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    groundBeam.rotation.x = -Math.PI / 2;
    groundBeam.position.set(0, 0.05, 0);
    g.add(cone, groundBeam);
    g.visible = false;
    return g;
  }

  clear(): void {
    for (const p of this.players.values()) {
      this.root.remove(p.visual.root);
      disposeCharacterVisual(p.visual);
      disposeObject3D(p.visual.root);
      for (const c of p.orbitCards) {
        this.root.remove(c);
        disposeObject3D(c);
      }
    }
    this.players.clear();
    for (const b of this.beggars.values()) {
      this.root.remove(b.visual.root);
      disposeCharacterVisual(b.visual);
    }
    this.beggars.clear();
    for (const pr of this.projectiles.values()) {
      this.root.remove(pr.mesh);
      disposeObject3D(pr.mesh);
    }
    this.projectiles.clear();
    for (const pk of this.pickups.values()) {
      this.root.remove(pk.mesh);
      disposeObject3D(pk.mesh);
    }
    this.pickups.clear();
    for (const hz of this.hazards.values()) {
      this.root.remove(hz);
      disposeObject3D(hz);
    }
    this.hazards.clear();
    if (this.vendorMesh) {
      this.root.remove(this.vendorMesh);
      disposeObject3D(this.vendorMesh);
      this.vendorMesh = null;
    }
    if (this.ozSofraMesh) {
      this.root.remove(this.ozSofraMesh);
      disposeObject3D(this.ozSofraMesh);
      this.ozSofraMesh = null;
    }
    if (this.tmCheckpointMesh) {
      this.root.remove(this.tmCheckpointMesh);
      disposeObject3D(this.tmCheckpointMesh);
      this.tmCheckpointMesh = null;
    }
    if (this.flowerSellerMesh) {
      this.root.remove(this.flowerSellerMesh);
      disposeObject3D(this.flowerSellerMesh);
      this.flowerSellerMesh = null;
    }
    this.effects.setWeatherVisual('none', false);
    this.latestSnapshot = null;
    this.activeObjective = null;
    this.hostModalActive = false;
    this.timeSinceSnapshot = 0;
  }

  applySnapshot(
    snap: WorldSnapshot,
    onAnnouncement: (t: string, s: string) => void,
    onShake?: (amount: number) => void,
    onPickupBanner?: (title: string, subtitle: string, theme: PickupBannerTheme) => void,
    onWeatherChanged?: (event: WeatherEventKind, isNight: boolean) => void
  ): void {
    this.latestSnapshot = snap;
    this.timeSinceSnapshot = 0;
    this.activeObjective = snap.activeObjective ?? null;

    const seenPlayers = new Set<string>();
    for (const sp of snap.players) {
      if (!Number.isFinite(sp.x) || !Number.isFinite(sp.z)) continue;
      seenPlayers.add(sp.id);
      let mp = this.players.get(sp.id);
      if (!mp) {
        const custom = sp.customisation ?? this.memberCustomisations.get(sp.id);
        const visual = createStudentMesh(sp.classId, custom);
        visual.root.position.set(sp.x, sp.y ?? 0, sp.z);
        const reviveRing = new THREE.Mesh(
          new THREE.RingGeometry(0.9, 1.25, 24),
          new THREE.MeshBasicMaterial({ color: 0xffe066, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
        );
        reviveRing.rotation.x = -Math.PI / 2;
        reviveRing.position.y = 0.05;
        reviveRing.visible = false;
        visual.root.add(reviveRing);
        const flashlightGroup = this.buildFlashlightGroup();
        flashlightGroup.visible = Boolean(sp.flashlightOn) && !sp.downed;
        visual.root.add(flashlightGroup);
        this.root.add(visual.root);
        mp = {
          id: sp.id,
          classId: sp.classId,
          visual,
          reviveRing,
          flashlightGroup,
          flashlightOn: Boolean(sp.flashlightOn),
          targetX: sp.x,
          targetY: sp.y ?? 0,
          targetZ: sp.z,
          vx: sp.vx ?? 0,
          vz: sp.vz ?? 0,
          x: sp.x,
          y: sp.y ?? 0,
          z: sp.z,
          facing: sp.facing,
          targetFacing: sp.facing,
          moving: sp.moving,
          downed: sp.downed,
          flash: sp.flash,
          walkPhase: 0,
          cigTimer: sp.cigTimer ?? 0,
          skateTimer: sp.skateTimer ?? 0,
          scooterTimer: sp.scooterTimer ?? 0,
          smokePuffTimer: 0,
          skateTrailTimer: 0,
          orbitCount: sp.orbitCount ?? 0,
          orbitRadius: sp.orbitRadius ?? 0,
          orbitAngle: sp.orbitAngle ?? 0,
          orbitSpeed: sp.orbitSpeed ?? 0,
          orbitCards: [],
        };
        this.players.set(sp.id, mp);
      }
      mp.targetX = sp.x;
      mp.targetY = sp.y ?? 0;
      mp.targetZ = sp.z;
      mp.vx = sp.vx ?? 0;
      mp.vz = sp.vz ?? 0;
      mp.targetFacing = sp.facing;
      mp.moving = sp.moving;
      mp.downed = sp.downed;
      mp.flash = sp.flash;
      mp.flashlightOn = Boolean(sp.flashlightOn);
      mp.cigTimer = sp.cigTimer ?? 0;
      mp.skateTimer = sp.skateTimer ?? 0;
      mp.scooterTimer = sp.scooterTimer ?? 0;

      const prevCount = mp.orbitCount;
      mp.orbitCount = sp.orbitCount ?? 0;
      mp.orbitRadius = sp.orbitRadius ?? 0;
      mp.orbitSpeed = sp.orbitSpeed ?? 0;
      if (sp.orbitAngle !== undefined) {
        if (prevCount === 0 && mp.orbitCount > 0) {
          mp.orbitAngle = sp.orbitAngle;
        } else {
          mp.orbitAngle = shortestAngleLerp(mp.orbitAngle, sp.orbitAngle, 0.35);
        }
      }
      while (mp.orbitCards.length < mp.orbitCount) {
        const card = buildTallinjaCardMesh();
        this.root.add(card);
        mp.orbitCards.push(card);
      }
      while (mp.orbitCards.length > mp.orbitCount) {
        const old = mp.orbitCards.pop();
        if (old) {
          this.root.remove(old);
          disposeObject3D(old);
        }
      }
    }
    for (const [id, mp] of this.players.entries()) {
      if (!seenPlayers.has(id)) {
        this.root.remove(mp.visual.root);
        disposeCharacterVisual(mp.visual);
        disposeObject3D(mp.visual.root);
        for (const c of mp.orbitCards) {
          this.root.remove(c);
          disposeObject3D(c);
        }
        this.players.delete(id);
      }
    }

    const seenBeggars = new Set<number>();
    for (const sb of snap.beggars) {
      if (!Number.isFinite(sb.x) || !Number.isFinite(sb.z)) continue;
      seenBeggars.add(sb.id);
      let mb = this.beggars.get(sb.id);
      if (!mb) {
        const visual = createBeggarMesh(sb.type);
        let eliteRing: THREE.Mesh | undefined;
        if (sb.eliteMod) {
          const spec = ELITE_MODIFIERS[sb.eliteMod];
          visual.root.scale.setScalar(1.18);
          eliteRing = new THREE.Mesh(
            new THREE.RingGeometry(0.72, 0.98, 22),
            new THREE.MeshBasicMaterial({
              color: spec.ringColor,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.88,
            })
          );
          eliteRing.rotation.x = -Math.PI / 2;
          eliteRing.position.y = 0.06;
          visual.root.add(eliteRing);
        }
        visual.root.position.set(sb.x, sb.y ?? 0, sb.z);
        this.root.add(visual.root);
        mb = {
          id: sb.id,
          type: sb.type,
          visual,
          targetX: sb.x,
          targetY: sb.y ?? 0,
          targetZ: sb.z,
          vx: sb.vx ?? 0,
          vz: sb.vz ?? 0,
          x: sb.x,
          y: sb.y ?? 0,
          z: sb.z,
          facing: sb.facing,
          targetFacing: sb.facing,
          flash: sb.flash,
          walkPhase: 0,
          eliteRing,
        };
        this.beggars.set(sb.id, mb);
      }
      mb.targetX = sb.x;
      mb.targetY = sb.y ?? 0;
      mb.targetZ = sb.z;
      mb.vx = sb.vx ?? 0;
      mb.vz = sb.vz ?? 0;
      mb.targetFacing = sb.facing;
      mb.flash = sb.flash;
    }
    for (const [id, mb] of this.beggars.entries()) {
      if (!seenBeggars.has(id)) {
        this.root.remove(mb.visual.root);
        disposeCharacterVisual(mb.visual);
        this.beggars.delete(id);
      }
    }

    const seenProj = new Set<number>();
    for (const pr of snap.projectiles) {
      if (!Number.isFinite(pr.x) || !Number.isFinite(pr.z)) continue;
      seenProj.add(pr.id);
      let entry = this.projectiles.get(pr.id);
      if (!entry) {
        const isEnemyProj = pr.kind === 'guilt_orb' || pr.kind === 'cane_wave' || pr.kind === 'smoke_puff' || pr.kind === 'two_euro_coin';
        const mesh = buildProjectileVisualMesh(pr.kind, pr.color, pr.scale, pr.vx, pr.vz, isEnemyProj);
        if (!isEnemyProj) {
          applyObjectOpacity(mesh, this.effects.effectOpacity);
        }
        mesh.position.set(pr.x, (pr.y ?? 0) + 1.0, pr.z);
        this.root.add(mesh);
        entry = { mesh, tx: pr.x, ty: pr.y ?? 0, tz: pr.z, vx: pr.vx, vz: pr.vz };
        this.projectiles.set(pr.id, entry);
      }
      entry.tx = pr.x;
      entry.ty = pr.y ?? 0;
      entry.tz = pr.z;
      entry.vx = pr.vx;
      entry.vz = pr.vz;
    }
    for (const [id, entry] of this.projectiles.entries()) {
      if (!seenProj.has(id)) {
        this.root.remove(entry.mesh);
        disposeObject3D(entry.mesh);
        this.projectiles.delete(id);
      }
    }

    const seenPk = new Set<number>();
    for (const pk of snap.pickups) {
      if (!Number.isFinite(pk.x) || !Number.isFinite(pk.z)) continue;
      seenPk.add(pk.id);
      let entry = this.pickups.get(pk.id);
      if (!entry) {
        const mesh = buildPickupVisualMesh(pk.kind, pk.tier ?? 1);
        const special = isSpecialPickupKind(pk.kind);
        mesh.position.set(pk.x, (pk.y ?? 0) + (special ? 0.72 : 0.55), pk.z);
        this.root.add(mesh);
        entry = { mesh, tx: pk.x, ty: pk.y ?? 0, tz: pk.z, bob: Math.random() * Math.PI * 2, special };
        this.pickups.set(pk.id, entry);
      }
      entry.tx = pk.x;
      entry.ty = pk.y ?? 0;
      entry.tz = pk.z;
    }
    for (const [id, entry] of this.pickups.entries()) {
      if (!seenPk.has(id)) {
        this.root.remove(entry.mesh);
        disposeObject3D(entry.mesh);
        this.pickups.delete(id);
      }
    }

    const seenHz = new Set<number>();
    for (const hz of snap.hazards) {
      seenHz.add(hz.id);
      if (!this.hazards.has(hz.id)) {
        const mesh = new THREE.Mesh(
          new THREE.CircleGeometry(hz.radius, 24),
          new THREE.MeshBasicMaterial({
            color:
              hz.kind === 'stink'
                ? 0x76cc24
                : hz.kind === 'flask_splash'
                  ? 0x3ef29b
                  : hz.kind === 'dirt_patch'
                    ? 0x6b4423
                    : 0x8a9299,
            transparent: true,
            opacity: hz.kind === 'dirt_patch' ? 0.72 : 0.36,
            depthWrite: false,
          })
        );
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(hz.x, 0.06, hz.z);
        const isPlayerHazard = hz.kind === 'flask_splash' || hz.kind === 'dirt_patch';
        if (isPlayerHazard) {
          applyObjectOpacity(mesh, this.effects.effectOpacity);
        }
        this.root.add(mesh);
        this.hazards.set(hz.id, mesh);
      }
      const existing = this.hazards.get(hz.id);
      if (existing && (hz.kind === 'flask_splash' || hz.kind === 'dirt_patch')) {
        applyObjectOpacity(existing, this.effects.effectOpacity);
      }
    }
    for (const [id, mesh] of this.hazards.entries()) {
      if (!seenHz.has(id)) {
        this.root.remove(mesh);
        disposeObject3D(mesh);
        this.hazards.delete(id);
      }
    }

    if (snap.vendor) {
      if (!this.vendorMesh) {
        this.vendorMesh = createSunglassesVendorMesh();
        this.root.add(this.vendorMesh);
      }
      this.vendorMesh.position.set(snap.vendor.x, 0, snap.vendor.z);
    } else if (this.vendorMesh) {
      this.root.remove(this.vendorMesh);
      disposeObject3D(this.vendorMesh);
      this.vendorMesh = null;
    }

    if (snap.ozSofra) {
      if (!this.ozSofraMesh) {
        this.ozSofraMesh = createOzSofraStallMesh();
        this.root.add(this.ozSofraMesh);
      }
      this.ozSofraMesh.position.set(snap.ozSofra.x, 0, snap.ozSofra.z);
    } else if (this.ozSofraMesh) {
      this.root.remove(this.ozSofraMesh);
      disposeObject3D(this.ozSofraMesh);
      this.ozSofraMesh = null;
    }

    if (snap.tmCheckpoint) {
      if (!this.tmCheckpointMesh) {
        this.tmCheckpointMesh = createTmBoothMesh();
        this.root.add(this.tmCheckpointMesh);
      }
      this.tmCheckpointMesh.position.set(snap.tmCheckpoint.x, 0, snap.tmCheckpoint.z);
    } else if (this.tmCheckpointMesh) {
      this.root.remove(this.tmCheckpointMesh);
      disposeObject3D(this.tmCheckpointMesh);
      this.tmCheckpointMesh = null;
    }

    if (snap.flowerSeller) {
      if (!this.flowerSellerMesh) {
        this.flowerSellerMesh = createFlowerSellerMesh();
        this.root.add(this.flowerSellerMesh);
      }
      this.flowerSellerMesh.position.set(snap.flowerSeller.x, 0, snap.flowerSeller.z);
    } else if (this.flowerSellerMesh) {
      this.root.remove(this.flowerSellerMesh);
      disposeObject3D(this.flowerSellerMesh);
      this.flowerSellerMesh = null;
    }

    for (const ev of snap.events) {
      if (ev.kind === 'speech') {
        this.effects.spawnSpeechBubble(ev.x, ev.y, ev.z, ev.text, ev.isStudent, ev.duration);
      } else if (ev.kind === 'floatText') {
        this.effects.spawnFloatingText(ev.x, ev.y, ev.z, ev.text, ev.variant);
      } else if (ev.kind === 'burst') {
        this.effects.spawnBurst(ev.x, ev.y, ev.z, ev.color, ev.count, ev.speed);
      } else if (ev.kind === 'ring') {
        this.effects.spawnRing(ev.x, ev.z, ev.color, ev.startScale, ev.endScale, ev.duration);
      } else if (ev.kind === 'shockDome') {
        this.effects.spawnShockDome(ev.x, ev.z, ev.color, ev.maxRadius, ev.duration);
      } else if (ev.kind === 'pillar') {
        this.effects.spawnEnergyPillar(ev.x, ev.z, ev.color, ev.radius, ev.height, ev.duration);
      } else if (ev.kind === 'slash') {
        this.effects.spawnSlashArc(ev.x, ev.z, ev.facing, ev.radius, ev.color, ev.sweepAngle, ev.duration);
      } else if (ev.kind === 'karozzin_stampede') {
        this.effects.spawnKarozzinStampede(ev.x, ev.z, ev.dirX, ev.dirZ);
      } else if (ev.kind === 'apartment_drop') {
        this.effects.spawnApartmentDrop(ev.x, ev.z, {
          scale: ev.scale,
          warnDur: ev.warnDur,
          fallDur: ev.fallDur,
          floors: ev.floors,
          isBoss: ev.isBoss,
        });
      } else if (ev.kind === 'festa_nuke') {
        this.effects.spawnFestaFireworksNuke(ev.x, ev.z);
      } else if (ev.kind === 'weather') {
        this.effects.setWeatherVisual(ev.event, ev.isNight);
        onWeatherChanged?.(ev.event, ev.isNight);
      } else if (ev.kind === 'fish_drop') {
        this.effects.spawnFallingFish(ev.x, ev.z, undefined, ev.fallDur, {
          scale: ev.scale,
          isBoss: ev.isBoss,
        });
      } else if (ev.kind === 'oz_sofra_spawn') {
        if (!this.ozSofraMesh) {
          this.ozSofraMesh = createOzSofraStallMesh();
          this.root.add(this.ozSofraMesh);
        }
        this.ozSofraMesh.position.set(ev.x, 0, ev.z);
      } else if (ev.kind === 'oz_sofra_dismiss') {
        if (this.ozSofraMesh) {
          this.root.remove(this.ozSofraMesh);
          disposeObject3D(this.ozSofraMesh);
          this.ozSofraMesh = null;
        }
      } else if (ev.kind === 'flower_seller_spawn') {
        if (!this.flowerSellerMesh) {
          this.flowerSellerMesh = createFlowerSellerMesh();
          this.root.add(this.flowerSellerMesh);
        }
        this.flowerSellerMesh.position.set(ev.x, 0, ev.z);
      } else if (ev.kind === 'flower_seller_dismiss') {
        if (this.flowerSellerMesh) {
          this.root.remove(this.flowerSellerMesh);
          disposeObject3D(this.flowerSellerMesh);
          this.flowerSellerMesh = null;
        }
      } else if (ev.kind === 'coop_callout') {
        this.effects.spawnSpeechBubble(ev.x, ev.y, ev.z, ev.text, true, 2.5);
      } else if (ev.kind === 'telegraph') {
        this.effects.spawnTelegraph(ev.x, ev.z, ev.radius, ev.duration, () => {}, ev.color);
      } else if (ev.kind === 'grease_slick') {
        this.effects.spawnHazardZone('grease_slick', ev.x, ev.z, 4.6, 0, 6.5, true);
      } else if (ev.kind === 'chain_lightning') {
        this.effects.spawnChainLightning(ev.points);
      } else if (ev.kind === 'shake') {
        onShake?.(ev.amount);
      } else if (ev.kind === 'pickupBanner') {
        onPickupBanner?.(ev.title, ev.subtitle, ev.theme);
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
          case 'horseNeigh':
            this.sound.playHorseNeigh();
            break;
          case 'buildingCrash':
            this.sound.playBuildingCrash();
            break;
        }
      }
    }
  }

  /** Instant client-side local prediction for the client's own student to eliminate input lag. */
  applyLocalPrediction(
    peerId: string,
    mx: number,
    mz: number,
    speed: number,
    dt: number,
    arena?: GameArena
  ): void {
    const mp = this.players.get(peerId);
    if (!mp || mp.downed) return;
    const len = Math.hypot(mx, mz);
    if (len > 0.05) {
      let nx = mp.x + (mx / len) * speed * dt * 0.45;
      let nz = mp.z + (mz / len) * speed * dt * 0.45;
      let ny = mp.y;
      if (arena) {
        const zoneIdx = this.latestSnapshot?.zoneIndex ?? 0;
        if (arena.resolveElevationMovement) {
          const res = arena.resolveElevationMovement(mp.x, mp.z, mp.y, nx, nz, 0.56);
          nx = res.x;
          ny = res.y;
          nz = res.z;
        }
        const bounded = arena.constrainPoint(nx, nz, 0.56, zoneIdx);
        nx = bounded.x;
        nz = bounded.z;
        if (ny < 0.3) {
          for (const obs of arena.getObstacles(zoneIdx)) {
            if (obs.kind === 'circle') {
              const odx = nx - obs.x;
              const odz = nz - obs.z;
              const minR = obs.radius + 0.56;
              const od = Math.hypot(odx, odz);
              if (od < minR && od > 0.001) {
                nx = obs.x + (odx / od) * minR;
                nz = obs.z + (odz / od) * minR;
              }
            } else {
              const cx = Math.max(obs.minX, Math.min(obs.maxX, nx));
              const cz = Math.max(obs.minZ, Math.min(obs.maxZ, nz));
              const odx = nx - cx;
              const odz = nz - cz;
              const od = Math.hypot(odx, odz);
              if (od < 0.56 && od > 0.001) {
                nx = cx + (odx / od) * 0.56;
                nz = cz + (odz / od) * 0.56;
              }
            }
          }
        }
      }
      mp.x = nx;
      mp.y = ny;
      mp.z = nz;
      mp.moving = true;
    }
  }

  getPlayerPosition(peerId: string): { x: number; y: number; z: number } | null {
    const mp = this.players.get(peerId);
    if (!mp) return null;
    return { x: mp.x, y: mp.y, z: mp.z };
  }

  getLocalSnapshotPlayer(peerId: string): SnapshotPlayer | null {
    return this.latestSnapshot?.players.find((p) => p.id === peerId) ?? null;
  }

  update(dt: number): void {
    this.animElapsed += dt;
    this.timeSinceSnapshot += dt;
    const extrapolate = !this.hostModalActive && this.timeSinceSnapshot <= 0.22;
    const corr = 1 - Math.exp(-14 * dt);
    const rotAlpha = 1 - Math.exp(-16 * dt);

    for (const p of this.players.values()) {
      if (extrapolate) {
        p.targetX += p.vx * dt;
        p.targetZ += p.vz * dt;
      }
      if (Math.hypot(p.targetX - p.x, p.targetZ - p.z) > 6.0) {
        p.x = p.targetX;
        p.y = p.targetY;
        p.z = p.targetZ;
      } else {
        p.x += (p.targetX - p.x) * corr;
        p.y += (p.targetY - p.y) * corr;
        p.z += (p.targetZ - p.z) * corr;
      }
      p.facing = shortestAngleLerp(p.facing, p.targetFacing, rotAlpha);
      p.visual.root.position.set(p.x, p.y, p.z);

      const scooting = !p.downed && p.scooterTimer > 0;
      const skating = !p.downed && !scooting && p.skateTimer > 0;
      const smoking = !p.downed && p.cigTimer > 0;

      if (p.visual.scooterGroup) {
        p.visual.scooterGroup.visible = scooting;
        if (scooting) {
          p.visual.scooterGroup.rotation.y = p.facing;
        }
      }
      if (p.visual.rarityAuraGroup) {
        p.visual.rarityAuraGroup.visible = !p.downed;
        p.visual.rarityAuraGroup.rotation.y += dt * 1.4;
      }

      if (p.visual.skateboardGroup) {
        p.visual.skateboardGroup.visible = skating;
        if (skating) {
          p.visual.skateboardGroup.rotation.y = p.facing;
          if (p.visual.skateboardWheels) {
            for (const w of p.visual.skateboardWheels) {
              w.rotation.x += dt * (p.moving ? 20 : 6);
            }
          }
        }
      }

      if (p.visual.cigaretteGroup) {
        p.visual.cigaretteGroup.visible = smoking;
        if (smoking && p.visual.cigEmber) {
          const glow = 1 + Math.sin(this.animElapsed * 9) * 0.35;
          p.visual.cigEmber.scale.setScalar(glow);
        }
      }

      if (p.downed) {
        p.visual.bodyGroup.rotation.set(0.65, p.facing, 0);
        p.visual.bodyGroup.position.y = -0.35;
      } else if (scooting) {
        const lean = Math.sin(this.animElapsed * 8.0) * 0.05;
        p.visual.bodyGroup.rotation.set(0.10, p.facing, lean);
        p.visual.bodyGroup.position.y = 0.14;
        p.visual.leftLeg.rotation.x = -0.14;
        p.visual.rightLeg.rotation.x = 0.22;
        p.visual.leftArm.rotation.x = -0.78;
        p.visual.rightArm.rotation.x = -0.78;
        p.visual.leftArm.rotation.z = -0.16;
        p.visual.rightArm.rotation.z = 0.16;
      } else if (skating) {
        const carve = Math.sin(this.animElapsed * 7.5) * 0.14;
        p.visual.bodyGroup.rotation.set(0.14, p.facing + 0.56, carve);
        p.visual.bodyGroup.position.y = 0.16 + Math.abs(Math.sin(this.animElapsed * 7.5)) * 0.04;
        p.visual.leftLeg.rotation.x = 0.24;
        p.visual.rightLeg.rotation.x = -0.24;
        p.visual.leftArm.rotation.z = -0.58 - carve * 0.4;
        p.visual.rightArm.rotation.z = 0.58 - carve * 0.4;
      } else {
        p.visual.leftArm.rotation.z = 0;
        p.visual.rightArm.rotation.z = 0;
        p.visual.bodyGroup.rotation.z = 0;
        p.visual.bodyGroup.rotation.y = p.facing;
        p.visual.bodyGroup.rotation.x = smoking ? Math.max(0, Math.sin(this.animElapsed * 3.2)) * 0.06 : 0;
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

      if (smoking) {
        p.smokePuffTimer -= dt;
        if (p.smokePuffTimer <= 0) {
          p.smokePuffTimer = 0.24;
          const mx = p.x + Math.sin(p.facing) * 0.38;
          const mz = p.z + Math.cos(p.facing) * 0.38;
          this.effects.spawnBurst(mx, 1.56, mz, 0xd9e0e6, 2, 1.3, true);
        }
      }
      if (skating && p.moving) {
        p.skateTrailTimer -= dt;
        if (p.skateTrailTimer <= 0) {
          p.skateTrailTimer = 0.09;
          this.effects.spawnBurst(p.x, 0.14, p.z, 0x57d4ff, 2, 2.2, true);
        }
      }
      if (scooting && p.moving) {
        p.skateTrailTimer -= dt;
        if (p.skateTrailTimer <= 0) {
          p.skateTrailTimer = 0.08;
          this.effects.spawnBurst(p.x, 0.16, p.z, 0x39ff88, 2, 2.6, true);
        }
      }
      p.reviveRing.visible = p.downed;
      p.flashlightGroup.visible = p.flashlightOn && !p.downed;
      p.flashlightGroup.rotation.y = p.facing;
      if (p.visual.aimIndicator) {
        p.visual.aimIndicator.visible = !p.downed;
        p.visual.aimIndicator.rotation.y = p.facing;
      }
      for (let i = 0; i < p.visual.flashMaterials.length; i++) {
        p.visual.flashMaterials[i].emissive.setHex(p.flash ? 0xffffff : p.visual.baseEmissives[i]);
      }

      if (p.orbitCount > 0 && !p.downed && p.orbitRadius > 0) {
        p.orbitAngle += dt * p.orbitSpeed;
        for (let i = 0; i < p.orbitCards.length; i++) {
          const card = p.orbitCards[i];
          const ang = p.orbitAngle + (i / p.orbitCount) * Math.PI * 2;
          card.position.set(p.x + Math.cos(ang) * p.orbitRadius, p.y + 1.0, p.z + Math.sin(ang) * p.orbitRadius);
          card.rotation.y = -ang;
          applyObjectOpacity(card, this.effects.effectOpacity);
        }
      } else {
        for (const card of p.orbitCards) {
          card.visible = false;
        }
      }
    }

    for (const b of this.beggars.values()) {
      if (extrapolate) {
        b.targetX += b.vx * dt;
        b.targetZ += b.vz * dt;
      }
      if (Math.hypot(b.targetX - b.x, b.targetZ - b.z) > 6.0) {
        b.x = b.targetX;
        b.y = b.targetY;
        b.z = b.targetZ;
      } else {
        b.x += (b.targetX - b.x) * corr;
        b.y += (b.targetY - b.y) * corr;
        b.z += (b.targetZ - b.z) * corr;
      }
      b.facing = shortestAngleLerp(b.facing, b.targetFacing, rotAlpha);
      b.visual.root.position.set(b.x, b.y, b.z);
      b.visual.bodyGroup.rotation.y = b.facing;
      b.walkPhase += dt * 8;
      const swing = Math.sin(b.walkPhase) * 0.38;
      b.visual.leftLeg.rotation.x = swing;
      b.visual.rightLeg.rotation.x = -swing;
      if (b.visual.bossRing) b.visual.bossRing.rotation.z += dt * 1.6;
      if (b.eliteRing) b.eliteRing.rotation.z -= dt * 2.1;
      for (let i = 0; i < b.visual.flashMaterials.length; i++) {
        b.visual.flashMaterials[i].emissive.setHex(b.flash ? 0xffffff : b.visual.baseEmissives[i]);
      }
    }

    for (const pr of this.projectiles.values()) {
      if (extrapolate) {
        pr.tx += pr.vx * dt;
        pr.tz += pr.vz * dt;
      }
      pr.mesh.position.x += (pr.tx - pr.mesh.position.x) * corr;
      pr.mesh.position.y += (pr.ty + 1.0 - pr.mesh.position.y) * corr;
      pr.mesh.position.z += (pr.tz - pr.mesh.position.z) * corr;
      pr.mesh.rotation.y += dt * 12;
    }

    for (const pk of this.pickups.values()) {
      pk.bob += dt * 3.8;
      pk.mesh.position.x += (pk.tx - pk.mesh.position.x) * corr;
      pk.mesh.position.z += (pk.tz - pk.mesh.position.z) * corr;
      pk.mesh.position.y = pk.ty + (pk.special ? 0.72 : 0.55) + Math.sin(pk.bob) * (pk.special ? 0.18 : 0.14);
      pk.mesh.rotation.y += dt * (pk.special ? 2.8 : 2.4);
      if (pk.special) {
        const beacon = pk.mesh.getObjectByName('pickupBeacon');
        if (beacon) {
          const pulse = 1 + Math.sin(pk.bob * 1.4) * 0.18;
          beacon.scale.set(pulse, 1, pulse);
        }
      }
    }

    if (this.vendorMesh) {
      const body = this.vendorMesh.getObjectByName('vendorBody');
      if (body) {
        body.position.y = Math.sin(performance.now() * 0.003) * 0.06;
        body.rotation.y += dt * 0.4;
      }
    }
    if (this.ozSofraMesh) {
      const spit = this.ozSofraMesh.getObjectByName('donerSpit');
      if (spit) spit.rotation.y += dt * 1.8;
    }
    if (this.tmCheckpointMesh) {
      const beacon = this.tmCheckpointMesh.getObjectByName('tmBeacon');
      if (beacon) {
        const s = 0.85 + Math.sin(this.animElapsed * 4.2) * 0.25;
        beacon.scale.setScalar(s);
      }
    }
    if (this.flowerSellerMesh) {
      const body = this.flowerSellerMesh.getObjectByName('flowerSellerBody');
      if (body) {
        body.position.y = Math.sin(performance.now() * 0.0026) * 0.05;
        body.rotation.y += dt * 0.38;
      }
    }
  }
}
