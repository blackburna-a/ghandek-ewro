import { MonsterBoost, MONSTER_FLAVOURS, MONSTER_SECONDS, isMonster } from '../data/monster';
import * as THREE from 'three';
import type {
  ArenaObstacle,
  BeggarEntity,
  BeggarType,
  CharacterVisualHandle,
  ClassId,
  ClientInputPacket,
  EliteModifierId,
  FunBossWaveSnapshot,
  LobbyMember,
  MiniObjectiveKind,
  MiniObjectiveSnapshot,
  NetEvent,
  PickupBannerTheme,
  PlayerCombatStats,
  SnapshotPlayer,
  SnapshotVendor,
  UpgradeOption,
  WeaponId,
  WeatherEventKind,
} from '../types';
import { BEGGARS, SHARED_BUS_PHRASES } from '../data/beggars';
import {
  BASE_PLAYER_STATS,
  DIFFICULTIES,
  FUN_BOSS_WAVE_DURATION_SEC,
  FUN_BOSS_WAVE_INTERVAL_SEC,
  STUDENT_CLASSES,
  getFunBossWaveSpec,
  isFunSurvivalMode,
  isWeaponUnlocked,
} from '../data/config';
import { MAP_CONFIGS } from '../data/maps';
import { COOP_CALLOUTS, ELITE_MODIFIERS } from '../data/roguelike';
import { WEAPONS } from '../data/upgrades';
import type { GameArena } from '../scene/ArenaTypes';
import { createOzSofraStallMesh } from '../scene/ArenaProps';
import { enemyLabelHeight, createBeggarMesh, createFlowerSellerMesh, createStudentMesh, createSunglassesVendorMesh, disposeCharacterVisual } from '../scene/CharacterMeshes';
import { EffectsManager, applyObjectOpacity, buildTallinjaCardMesh } from '../scene/EffectsManager';
import { SoundEngine } from '../audio/sound';
import { saveProgress } from '../utils/storage';
import { INGREDIENTS, QUALITY_META, SCRATCH_TICKETS } from '../data/items';
import { addInventoryItem, getClassCustomisation, grantBossTrophy } from './EconomySystem';
import { restoreActiveMealBuff } from './CookingSystem';
import { grantDroppedScratchCard } from './GambleSystem';
import { RunState } from './RunState';

export interface CombatCallbacks {
  onLevelUp: () => void;
  onPostCapShop: () => void;
  onVendorInteract: () => void;
  onOzSofraInteract: () => void;
  onBossChestPickup: () => void;
  onWeatherChanged: (kind: WeatherEventKind) => void;
  onAnnouncement: (title: string, subtitle: string) => void;
  onPickupBanner: (title: string, subtitle: string, theme: PickupBannerTheme) => void;
  onPlayerDied: () => void;
  onBossDefeated: (type: BeggarType) => void;
  onBeggarEncountered: (type: BeggarType) => void;
  onCameraShake: (amount: number) => void;
  onTmCheckpointInteract?: () => void;
  onFlowerSellerInteract?: () => void;
  onMiniObjectiveCompleted?: (kind: MiniObjectiveKind) => void;
  isPointOnScreen?: (x: number, z: number) => boolean;
}

export interface CoopPeerState {
  id: string;
  name: string;
  classId: ClassId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  facingAngle: number;
  moving: boolean;
  walkPhase: number;
  hp: number;
  maxHp: number;
  speed: number;
  damageMult: number;
  cooldownMult: number;
  incomingDamageMult: number;
  armor: number;
  hpRegen: number;
  dashCdMult: number;
  regenAccum: number;
  downed: boolean;
  reviveProgress: number;
  hitInvuln: number;
  dashCooldownTimer: number;
  dashTimeLeft: number;
  dashDirX: number;
  dashDirZ: number;
  activeSkillCooldown: number;
  hazardDmgAccum: number;
  cigSpeedTimer: number;
  skateSpeedTimer: number;
  scooterSpeedTimer: number;
  monster: MonsterBoost;
  fishSplashCooldown: number;
  smokePuffTimer: number;
  skateTrailTimer: number;
  damageDealt: number;
  damageTaken: number;
  weaponDamage: Record<string, number>;
  weapons: Map<WeaponId, number>;
  weaponTimers: Map<WeaponId, number>;
  orbitAngle: number;
  orbitCards: THREE.Object3D[];
  orbitHitTimers: Map<number, number>;
  input: ClientInputPacket;
  visual: CharacterVisualHandle;
  reviveRing: THREE.Mesh;
  flashlightGroup?: THREE.Group;
}

const STUDENT_DASH_QUIPS = [
  'Skużani, tard għall-MCAST!',
  'M’għandix change!',
  'Bil-Tallinja card biss!',
  'Qed nitlef it-82!',
];

export class CombatSystem {
  readonly actorGroup = new THREE.Group();
  readonly beggars: BeggarEntity[] = [];
  readonly coopPeers = new Map<string, CoopPeerState>();
  readonly netEvents: NetEvent[] = [];
  recordNetEvents = false;

  playerVisual!: CharacterVisualHandle;
  playerX = 0;
  playerY = 0;
  playerZ = -8.5;
  playerFacingAngle = 0;
  playerDowned = false;
  playerReviveProgress = 0;
  hostName = 'Host';
  private hostId = 'host';

  private hostMoving = false;
  private hostVx = 0;
  private hostVz = 0;
  private hostReviveRing!: THREE.Mesh;
  private hostFlashlightGroup?: THREE.Group;
  private playerWalkPhase = 0;
  private animClock = 0;
  private hostSmokePuffTimer = 0;
  private hostSkateTrailTimer = 0;
  private hostFishSplashCooldown = 0;
  private playerHitInvuln = 0;
  private dashTimeLeft = 0;
  private dashDirX = 0;
  private dashDirZ = 1;
  private regenAccum = 0;
  private hazardDmgAccum = 0;
  private ambientBossParticleTimer = 0;

  private weaponTimers = new Map<WeaponId, number>();
  private orbitCards: THREE.Object3D[] = [];
  private orbitAngle = 0;
  private orbitHitTimers = new Map<number, number>();
  private nextBeggarId = 1;

  activeVendor: {
    x: number;
    z: number;
    timeLeft: number;
    speechTimer: number;
    bobPhase: number;
    mesh: THREE.Group;
  } | null = null;
  private vendorSpawnTimer = 60;
  activeOzSofra: {
    x: number;
    z: number;
    timeLeft: number;
    speechTimer: number;
    spinPhase: number;
    mesh: THREE.Group;
  } | null = null;
  private ozSofraSpawnTimer = 78;
  activeTmCheckpoint: {
    x: number;
    z: number;
    timeLeft: number;
    speechTimer: number;
    pulsePhase: number;
    mesh: THREE.Group;
  } | null = null;
  private tmCheckpointTimer = 90;
  activeFlowerSeller: {
    x: number;
    z: number;
    timeLeft: number;
    speechTimer: number;
    bobPhase: number;
    mesh: THREE.Group;
  } | null = null;
  private flowerSellerSpawnTimer = 68;
  private activeObjective: {
    kind: MiniObjectiveKind;
    x: number;
    z: number;
    timeLeft: number;
    duration: number;
    progress: number;
    targetBeggarId?: number;
    marker?: THREE.Group;
  } | null = null;
  private nextObjectiveTimer = 58;
  private crossBeamAccum = 0;
  private nextRandomEventTimer = 68;
  private eventRotationIndex = 0;
  private fishDropTimer = 0;
  private funHazardTimer = 0;
  private funWeatherStarted = false;
  private funBossWaveIndex = 0;
  private funBossWaveTimer = 0;
  private funBossWaveSpawnTimer = 0;
  private funBossWaveName = '';
  private harbourWaveTimer = 4.5;
  private attackFireCount = 0;
  private brawlerRefreshTimer = 0;
  private activeStampedes: {
    cx: number;
    cz: number;
    dirX: number;
    dirZ: number;
    elapsed: number;
    duration: number;
    shakeTimer: number;
    ownerId: string;
    hitTimers: Map<number, number>;
  }[] = [];
  private pendingApartments: {
    x: number;
    z: number;
    timer: number;
    ownerId: string;
    damagesPlayers?: boolean;
    radius?: number;
    damage?: number;
    isBoss?: boolean;
  }[] = [];

  private arena: GameArena;
  private readonly effects: EffectsManager;
  private readonly sound: SoundEngine;
  private readonly callbacks: CombatCallbacks;
  private flaskTickAccum = 0;

  constructor(arena: GameArena, effects: EffectsManager, sound: SoundEngine, callbacks: CombatCallbacks) {
    this.arena = arena;
    this.effects = effects;
    this.sound = sound;
    this.callbacks = callbacks;
  }

  setArena(arena: GameArena): void {
    this.arena = arena;
  }

  private buildFlashlightGroup(nightMode: boolean, wide = false): THREE.Group {
    const g = new THREE.Group();
    const coneRadius = wide ? 7.3 : 5.8;
    const beamRadius = wide ? 15.2 : 14.5;
    const arcHalf = wide ? 0.62 : 0.44;
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(coneRadius, 15.2, 22, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffe49e,
        transparent: true,
        opacity: wide ? 0.16 : 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    cone.rotation.x = -Math.PI / 2;
    cone.position.set(0, 1.05, 7.6);
    const groundBeam = new THREE.Mesh(
      new THREE.CircleGeometry(beamRadius, 22, Math.PI * 0.5 - arcHalf, arcHalf * 2),
      new THREE.MeshBasicMaterial({
        color: 0xffe6a3,
        transparent: true,
        opacity: wide ? 0.19 : 0.16,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    groundBeam.rotation.x = -Math.PI / 2;
    groundBeam.position.set(0, 0.05, 0);
    g.add(cone, groundBeam);
    g.visible = nightMode;
    return g;
  }

  private isInAttackerFlashlight(b: BeggarEntity, ownerId: string, run: RunState): boolean {
    if (!run.nightMode) return false;
    let ox = this.playerX;
    let oz = this.playerZ;
    let facing = this.playerFacingAngle;
    let downed = this.playerDowned;

    if (ownerId && ownerId !== this.hostId) {
      const peer = this.coopPeers.get(ownerId);
      if (!peer) return false;
      ox = peer.x;
      oz = peer.z;
      facing = peer.facingAngle;
      downed = peer.downed;
    }
    if (downed) return false;

    const dx = b.x - ox;
    const dz = b.z - oz;
    const dist = Math.hypot(dx, dz);
    if (dist > 15.5 + b.radius) return false;
    if (dist < 0.6) return true;
    const angTo = Math.atan2(dx, dz);
    const diff = Math.abs(Math.atan2(Math.sin(angTo - facing), Math.cos(angTo - facing)));
    const coneLimit = !ownerId || ownerId === this.hostId
      ? (run.hasCardMod('night_owl') ? 0.65 : 0.49)
      : 0.49;
    return diff <= coneLimit;
  }

  private updateCrossBeamFlashlights(dt: number, run: RunState): void {
    if (!run.nightMode || this.coopPeers.size === 0 || this.beggars.length === 0) return;
    this.crossBeamAccum += dt;
    if (this.crossBeamAccum < 0.25) return;
    this.crossBeamAccum = 0;

    const beams: { x: number; z: number; facing: number; cone: number; ownerId: string }[] = [];
    if (!this.playerDowned) {
      beams.push({
        x: this.playerX,
        z: this.playerZ,
        facing: this.playerFacingAngle,
        cone: run.hasCardMod('night_owl') ? 0.65 : 0.49,
        ownerId: this.hostId,
      });
    }
    for (const p of this.coopPeers.values()) {
      if (!p.downed) {
        beams.push({ x: p.x, z: p.z, facing: p.facingAngle, cone: 0.49, ownerId: p.id });
      }
    }
    if (beams.length < 2) return;

    for (const b of [...this.beggars]) {
      let hitCount = 0;
      for (const bm of beams) {
        const dx = b.x - bm.x;
        const dz = b.z - bm.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 15.5 + b.radius) continue;
        if (dist < 0.6) {
          hitCount += 1;
          continue;
        }
        const angTo = Math.atan2(dx, dz);
        const diff = Math.abs(Math.atan2(Math.sin(angTo - bm.facing), Math.cos(angTo - bm.facing)));
        if (diff <= bm.cone) hitCount += 1;
      }
      if (hitCount >= 2) {
        const burnDmg = Math.max(4, Math.round(14 * run.stats.damageMult));
        this.emitBurst(b.x, 1.1, b.z, 0xffd94a, 3, 2.5);
        this.damageBeggar(b, burnDmg, 0, 0, run, false, this.hostId, 'pickups', true);
      }
    }
  }

  getPlayerY(): number {
    return this.playerY;
  }

  initRun(run: RunState, coopMembers: LobbyMember[] = [], hostId = 'host'): void {
    this.clearEntities();
    this.netEvents.length = 0;

    const hostMember = coopMembers.find((m) => m.id === hostId || m.isHost);
    this.hostId = hostId;
    this.hostName = hostMember?.name ?? 'You';
    this.animClock = 0;
    this.hostSmokePuffTimer = 0;
    this.hostSkateTrailTimer = 0;

    const sp = this.arena.playerSpawnPos;
    const hostCustom = getClassCustomisation(run.saveData, run.classId);
    this.playerVisual = createStudentMesh(run.classId, hostCustom);
    this.playerX = sp.x + (coopMembers.length > 1 ? -1.8 : 0);
    this.playerY = 0;
    this.playerZ = sp.z;
    this.playerVisual.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.actorGroup.add(this.playerVisual.root);

    this.hostReviveRing = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.25, 24),
      new THREE.MeshBasicMaterial({ color: 0xffe066, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    this.hostReviveRing.rotation.x = -Math.PI / 2;
    this.hostReviveRing.position.y = 0.05;
    this.hostReviveRing.visible = false;
    this.playerVisual.root.add(this.hostReviveRing);

    this.hostFlashlightGroup = this.buildFlashlightGroup(run.nightMode, run.hasCardMod('night_owl'));
    this.playerVisual.root.add(this.hostFlashlightGroup);

    this.playerDowned = false;
    this.playerReviveProgress = 0;
    this.playerHitInvuln = 0;
    this.dashTimeLeft = 0;
    this.regenAccum = 0;
    this.hazardDmgAccum = 0;
    this.weaponTimers.clear();
    this.orbitHitTimers.clear();
    this.vendorSpawnTimer = 55 + run.rng.range(0, 30);
    this.tmCheckpointTimer = 85 + run.rng.range(0, 25);
    this.flowerSellerSpawnTimer = 68 + run.rng.range(0, 28);
    this.nextObjectiveTimer = 55 + run.rng.range(0, 20);
    this.crossBeamAccum = 0;
    this.ozSofraSpawnTimer = 74 + run.rng.range(0, 26);
    this.nextRandomEventTimer = 62 + run.rng.range(0, 20);
    this.eventRotationIndex = 0;
    this.fishDropTimer = 0;
    this.funHazardTimer = 0.6;
    this.funWeatherStarted = false;
    this.funBossWaveIndex = Math.floor(run.elapsedSec / FUN_BOSS_WAVE_INTERVAL_SEC);
    this.funBossWaveTimer = 0;
    this.funBossWaveSpawnTimer = 0;
    this.funBossWaveName = '';
    this.harbourWaveTimer = 4.5;
    this.hostFishSplashCooldown = 0;
    this.attackFireCount = 0;
    this.brawlerRefreshTimer = 0;

    // Spawn remote co-op students in a clean ring around spawn (supports up to 8 total players)
    const remoteMembers = coopMembers.filter((m) => m.id !== hostId && !m.isHost);
    remoteMembers.forEach((m, idx) => {
      const cls = STUDENT_CLASSES[m.classId];
      const visual = createStudentMesh(m.classId, m.customisation);
      const ang = (idx / Math.max(1, remoteMembers.length)) * Math.PI * 2;
      const ringR = remoteMembers.length <= 2 ? 2.2 : 2.8;
      const constrained = this.arena.constrainPoint(
        sp.x + Math.cos(ang) * ringR,
        sp.z + Math.sin(ang) * ringR,
        0.7,
        0
      );
      const sx = constrained.x;
      const sz = constrained.z;
      visual.root.position.set(sx, 0, sz);
      this.actorGroup.add(visual.root);

      const reviveRing = new THREE.Mesh(
        new THREE.RingGeometry(0.9, 1.25, 24),
        new THREE.MeshBasicMaterial({ color: 0xffe066, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
      );
      reviveRing.rotation.x = -Math.PI / 2;
      reviveRing.position.y = 0.05;
      reviveRing.visible = false;
      visual.root.add(reviveRing);

      const flashlightGroup = this.buildFlashlightGroup(run.nightMode);
      visual.root.add(flashlightGroup);

      const pMeal = m.selectedDish
        ? restoreActiveMealBuff(m.selectedDish.dishId, m.selectedDish.quality)
        : null;
      const peerMaxHp = Math.round(BASE_PLAYER_STATS.maxHp + cls.hpBonus + (pMeal?.bonuses.maxHp ?? 0));
      const peerSpeed = (BASE_PLAYER_STATS.speed + cls.speedBonus) * (1 + (pMeal?.bonuses.speed ?? 0));
      const peerDmgMult = 1 + (pMeal?.bonuses.damageMult ?? 0);
      const peerCdMult = Math.max(0.55, 1 + (pMeal?.bonuses.cooldownMult ?? 0));
      const weapons = new Map<WeaponId, number>();
      if (!isFunSurvivalMode(run.gameMode)) {
        weapons.set(cls.startingWeapon, 1);
      }

      this.coopPeers.set(m.id, {
        id: m.id,
        name: m.name,
        classId: m.classId,
        x: sx,
        y: 0,
        z: sz,
        vx: 0,
        vz: 0,
        facingAngle: 0,
        moving: false,
        walkPhase: 0,
        hp: peerMaxHp,
        maxHp: peerMaxHp,
        speed: peerSpeed,
        damageMult: peerDmgMult,
        cooldownMult: peerCdMult,
        incomingDamageMult: 1,
        armor: 0,
        hpRegen: 0,
        dashCdMult: 1,
        regenAccum: 0,
        downed: false,
        reviveProgress: 0,
        hitInvuln: 0,
        dashCooldownTimer: 0,
        dashTimeLeft: 0,
        dashDirX: 0,
        dashDirZ: 1,
        activeSkillCooldown: 0,
        hazardDmgAccum: 0,
        cigSpeedTimer: 0,
        skateSpeedTimer: 0,
        scooterSpeedTimer: 0,
        monster: new MonsterBoost(),
        fishSplashCooldown: 0,
        smokePuffTimer: 0,
        skateTrailTimer: 0,
        damageDealt: 0,
        damageTaken: 0,
        weaponDamage: {},
        weapons,
        weaponTimers: new Map(),
        orbitAngle: 0,
        orbitCards: [],
        orbitHitTimers: new Map(),
        input: { mx: 0, mz: 0, aimX: sx, aimZ: sz + 5, firing: false, dash: false, skill: false },
        visual,
        reviveRing,
        flashlightGroup,
      });
    });
  }

  clearEntities(): void {
    for (const b of this.beggars) {
      this.actorGroup.remove(b.visual.root);
      disposeCharacterVisual(b.visual);
    }
    this.beggars.length = 0;

    for (const p of this.coopPeers.values()) {
      this.actorGroup.remove(p.visual.root);
      disposeCharacterVisual(p.visual);
      for (const c of p.orbitCards) {
        this.actorGroup.remove(c);
      }
      p.orbitCards.length = 0;
    }
    this.coopPeers.clear();

    for (const c of this.orbitCards) {
      this.actorGroup.remove(c);
    }
    this.orbitCards.length = 0;

    if (this.playerVisual) {
      this.actorGroup.remove(this.playerVisual.root);
      disposeCharacterVisual(this.playerVisual);
    }
    this.hostFlashlightGroup = undefined;
    this.activeStampedes.length = 0;
    this.pendingApartments.length = 0;
    this.dismissVendor(false);
    this.dismissOzSofra(false);
    this.dismissTmCheckpoint(false);
    this.dismissFlowerSeller(false);
    this.clearActiveObjective();
    this.effects.setWeatherVisual('none', false);
  }

  getOzSofraSnapshot(): SnapshotVendor | null {
    if (!this.activeOzSofra) return null;
    return {
      x: this.activeOzSofra.x,
      z: this.activeOzSofra.z,
      timeLeft: this.activeOzSofra.timeLeft,
    };
  }

  dismissOzSofra(saidThanks = false): void {
    if (!this.activeOzSofra) return;
    if (saidThanks) {
      this.emitSpeech(this.activeOzSofra.x, 2.6, this.activeOzSofra.z, 'Saħħa ħabib, igawdi l-kebab!', true, 2.2);
      this.emitBurst(this.activeOzSofra.x, 1.0, this.activeOzSofra.z, 0xd94f45, 16, 6.0);
    }
    this.actorGroup.remove(this.activeOzSofra.mesh);
    this.activeOzSofra = null;
    this.emitNetEvent({ kind: 'oz_sofra_dismiss' });
  }

  getTmCheckpointSnapshot(): SnapshotVendor | null {
    if (!this.activeTmCheckpoint) return null;
    return {
      x: this.activeTmCheckpoint.x,
      z: this.activeTmCheckpoint.z,
      timeLeft: this.activeTmCheckpoint.timeLeft,
    };
  }

  dismissTmCheckpoint(saidThanks = false): void {
    if (!this.activeTmCheckpoint) return;
    if (saidThanks) {
      this.emitSpeech(this.activeTmCheckpoint.x, 2.6, this.activeTmCheckpoint.z, 'TM Contraband logged! Drive safe!', true, 2.2);
      this.emitBurst(this.activeTmCheckpoint.x, 1.0, this.activeTmCheckpoint.z, 0x317c9c, 16, 6.0);
    }
    this.actorGroup.remove(this.activeTmCheckpoint.mesh);
    this.activeTmCheckpoint = null;
  }

  getFlowerSellerSnapshot(): SnapshotVendor | null {
    if (!this.activeFlowerSeller) return null;
    return {
      x: this.activeFlowerSeller.x,
      z: this.activeFlowerSeller.z,
      timeLeft: this.activeFlowerSeller.timeLeft,
    };
  }

  dismissFlowerSeller(bought = false): void {
    if (!this.activeFlowerSeller) return;
    if (bought) {
      this.emitSpeech(this.activeFlowerSeller.x, 2.6, this.activeFlowerSeller.z, 'Grazzi boss! Alla jbierek!', true, 2.4);
      this.emitBurst(this.activeFlowerSeller.x, 1.2, this.activeFlowerSeller.z, 0xe63956, 22, 7.0);
    }
    this.actorGroup.remove(this.activeFlowerSeller.mesh);
    this.activeFlowerSeller = null;
    this.emitNetEvent({ kind: 'flower_seller_dismiss' });
  }

  applyPartyRoseBuff(run: RunState): void {
    this.playerDowned = false;
    this.playerReviveProgress = 0;
    this.sound.playLevelUp();
    this.emitNetEvent({ kind: 'sfx', sound: 'levelUp' });
    this.emitShockDome(this.playerX, this.playerZ, 0xe63956, 8.2, 0.55);
    this.emitBurst(this.playerX, 1.2, this.playerZ, 0xffd94a, 24, 7.5);
    this.emitFloatText(this.playerX, 2.7, this.playerZ, '🌹 ROSE BLESSING!', 'heal');
    for (const p of this.coopPeers.values()) {
      p.downed = false;
      p.reviveProgress = 0;
      p.hp = p.maxHp;
      p.damageMult *= 1.4;
      p.cooldownMult = Math.min(p.cooldownMult, Math.max(0.35, p.cooldownMult * 0.8));
      p.speed *= 1.2;
      p.incomingDamageMult *= 1.15;
      this.emitShockDome(p.x, p.z, 0xe63956, 7.0, 0.48);
      this.emitBurst(p.x, 1.2, p.z, 0xffd94a, 20, 7.0);
      this.emitFloatText(p.x, 2.7, p.z, '🌹 ROSE BLESSING!', 'heal');
    }
    void run;
  }

  private clearActiveObjective(): void {
    if (this.activeObjective?.marker) {
      this.actorGroup.remove(this.activeObjective.marker);
    }
    this.activeObjective = null;
  }

  getActiveObjectiveSnapshot(): MiniObjectiveSnapshot | null {
    const obj = this.activeObjective;
    if (!obj) return null;
    let x = obj.x;
    let z = obj.z;
    if (obj.kind === 'catch_inspector' && obj.targetBeggarId !== undefined) {
      const target = this.beggars.find((b) => b.id === obj.targetBeggarId);
      if (target) {
        x = target.x;
        z = target.z;
      }
    }
    return {
      kind: obj.kind,
      title: obj.kind === 'hold_bus_stop' ? '🚌 Hold Bus Bay (10s)' : '🎟️ Catch Ticket Inspector',
      progress: obj.progress,
      timeLeft: obj.timeLeft,
      x,
      z,
    };
  }

  broadcastCoopCallout(idx: number, senderName: string, posX?: number, posZ?: number): void {
    const entry = COOP_CALLOUTS[idx];
    if (!entry) return;
    const x = posX ?? this.playerX;
    const z = posZ ?? this.playerZ;
    const text = `${senderName}: ${entry.text}`;
    this.emitSpeech(x, 2.55, z, text, true, 2.5);
    this.emitRing(x, z, entry.color, 0.7, 4.4, 0.42);
    this.emitNetEvent({ kind: 'coop_callout', x, y: 2.55, z, text });
  }

  getVendorSnapshot(): SnapshotVendor | null {
    if (!this.activeVendor) return null;
    return {
      x: this.activeVendor.x,
      z: this.activeVendor.z,
      timeLeft: this.activeVendor.timeLeft,
    };
  }

  getFunBossWaveSnapshot(): FunBossWaveSnapshot | null {
    if (this.funBossWaveTimer <= 0 || !this.funBossWaveName) return null;
    return {
      name: this.funBossWaveName,
      remainingSec: Math.round(this.funBossWaveTimer * 10) / 10,
      totalSec: FUN_BOSS_WAVE_DURATION_SEC,
      waveNumber: Math.max(1, this.funBossWaveIndex),
    };
  }

  getNextFunBossWaveSeconds(elapsedSec: number): number {
    if (this.funBossWaveTimer > 0) return 0;
    const nextAt = (this.funBossWaveIndex + 1) * FUN_BOSS_WAVE_INTERVAL_SEC;
    return Math.max(0, Math.ceil(nextAt - elapsedSec));
  }

  dismissVendor(saidThanks = false): void {
    if (!this.activeVendor) return;
    if (saidThanks) {
      this.emitSpeech(this.activeVendor.x, 2.3, this.activeVendor.z, 'Grazzi boss! Enjoy the shades!', true, 2.2);
      this.emitBurst(this.activeVendor.x, 1.0, this.activeVendor.z, 0xffd94a, 14, 5.5);
    }
    this.actorGroup.remove(this.activeVendor.mesh);
    this.activeVendor = null;
  }

  removePeer(peerId: string): void {
    const peer = this.coopPeers.get(peerId);
    if (!peer) return;
    this.actorGroup.remove(peer.visual.root);
    disposeCharacterVisual(peer.visual);
    for (const c of peer.orbitCards) {
      this.actorGroup.remove(c);
    }
    peer.orbitCards.length = 0;
    this.coopPeers.delete(peerId);
    this.checkAllDowned();
  }

  setPeerInput(peerId: string, input: ClientInputPacket): void {
    const peer = this.coopPeers.get(peerId);
    if (!peer) return;
    peer.input = {
      ...input,
      dash: peer.input.dash || input.dash,
      skill: peer.input.skill || input.skill,
    };
  }

  applyPeerUpgrade(peerId: string, opt: UpgradeOption): void {
    const peer = this.coopPeers.get(peerId);
    if (!peer) return;
    const rMult = opt.rarityMult ?? 1.0;
    if (opt.kind === 'weapon' && opt.weaponId) {
      const cur = peer.weapons.get(opt.weaponId) ?? 0;
      const target = opt.nextLevel ?? cur + 1;
      peer.weapons.set(opt.weaponId, Math.min(WEAPONS[opt.weaponId].maxLevel, target));
      if (rMult > 1) peer.damageMult += (rMult - 1) * 0.14;
    } else if (opt.kind === 'stat') {
      if (opt.statKey === 'heal_max') {
        peer.maxHp += Math.round(10 * rMult);
        peer.hp = Math.min(peer.maxHp, peer.hp + Math.round(peer.maxHp * 0.4));
      } else if (opt.statKey === 'damage_up') {
        peer.damageMult += 0.12 * rMult;
      } else if (opt.statKey === 'speed_up') {
        peer.speed *= 1 + 0.08 * rMult;
      } else if (opt.statKey === 'fun_speed') {
        peer.speed = Math.min(19.5, peer.speed * (1 + 0.08 * rMult));
      } else if (opt.statKey === 'fun_dmg_reduce') {
        peer.incomingDamageMult = Math.max(0.45, peer.incomingDamageMult * (1 - 0.08 * rMult));
      } else if (opt.statKey === 'fun_armor') {
        peer.armor = Math.min(18, peer.armor + Math.max(1, Math.round(2 * rMult)));
      } else if (opt.statKey === 'fun_dash_cdr') {
        peer.dashCdMult = Math.max(0.45, peer.dashCdMult - 0.08 * rMult);
      } else if (opt.statKey === 'fun_max_hp') {
        const gain = Math.round(18 * rMult);
        peer.maxHp += gain;
        peer.hp = Math.min(peer.maxHp, peer.hp + gain + Math.round(peer.maxHp * 0.25));
      } else if (opt.statKey === 'fun_regen') {
        peer.hpRegen += 0.6 * rMult;
      }
    } else if (opt.kind === 'relic') {
      peer.damageMult += 0.1 * rMult;
      peer.cooldownMult = Math.min(peer.cooldownMult, Math.max(0.35, peer.cooldownMult * 0.92));
      peer.maxHp += Math.round(12 * rMult);
      peer.hp = Math.min(peer.maxHp, peer.hp + Math.round(12 * rMult));
    }
  }

  buildPeerLevelUpChoices(peerId: string, run: RunState): UpgradeOption[] {
    if (isFunSurvivalMode(run.gameMode)) {
      return run.buildLevelUpChoices(3);
    }
    const peer = this.coopPeers.get(peerId);
    if (!peer) return run.buildLevelUpChoices(3);
    const maxWpn = run.getMaxWeaponLevel();
    const list: UpgradeOption[] = [];
    for (const def of Object.values(WEAPONS)) {
      if (!isWeaponUnlocked(def.id, run.saveData)) continue;
      const lv = peer.weapons.get(def.id) ?? 0;
      if (lv >= maxWpn) continue;
      if (lv === 0 && peer.weapons.size >= run.maxWeaponSlots) continue;
      const nextSpec = def.levels[Math.min(lv, def.levels.length - 1)];
      list.push({
        id: `wpn_${def.id}`,
        kind: 'weapon',
        weaponId: def.id,
        title: def.name,
        subtitle: lv === 0 ? `New Weapon • ${def.malteseTag}` : `Lv.${lv} → Lv.${lv + 1}`,
        description: def.description,
        statPreview: `DMG ${nextSpec.damage} • Shots ${nextSpec.count}`,
        icon: def.icon,
        rarity: lv === 0 ? 'rare' : 'common',
        rarityLabel: lv === 0 ? 'Ostja, tajjeb!' : 'Uwijja.',
        rarityMult: lv === 0 ? 1.25 : 1.0,
        nextLevel: lv + 1,
      });
    }
    run.rng.shuffle(list);
    const chosen = list.slice(0, 3);
    if (chosen.length < 3) {
      chosen.push({
        id: 'stat_heal',
        kind: 'stat',
        statKey: 'heal_max',
        title: 'Fresh Pastizzi Box',
        subtitle: 'Instant Recovery',
        description: 'Restore 40% Ħajja HP and gain +10 Max Ħajja.',
        statPreview: '+40% Ħajja HP • +10 Max Ħajja',
        icon: './icons/pastizz.jpg',
        rarity: 'common',
        rarityLabel: 'Uwijja.',
        rarityMult: 1.0,
      });
    }
    return chosen.slice(0, 3);
  }

  getSnapshotPlayers(run: RunState, hostId: string): SnapshotPlayer[] {
    const hostOrbitLv = run.weapons.get('tallinja_orbit') ?? 0;
    const hostOrbitSpec =
      hostOrbitLv > 0
        ? WEAPONS.tallinja_orbit.levels[Math.min(hostOrbitLv - 1, WEAPONS.tallinja_orbit.levels.length - 1)]
        : null;
    const list: SnapshotPlayer[] = [
      {
        id: hostId,
        name: this.hostName,
        classId: run.classId,
        x: this.playerX,
        y: this.playerY,
        z: this.playerZ,
        vx: this.hostVx,
        vz: this.hostVz,
        facing: this.playerFacingAngle,
        moving: this.hostMoving,
        hp: run.stats.hp,
        maxHp: run.stats.maxHp,
        downed: this.playerDowned,
        reviveProgress: this.playerReviveProgress,
        flash: this.playerHitInvuln > 0 && Math.floor(this.playerHitInvuln * 20) % 2 === 0,
        dashCd: run.dashCooldownTimer,
        skillCd: run.activeSkillCooldown,
        cigTimer: run.cigSpeedTimer,
        skateTimer: run.skateSpeedTimer,
        scooterTimer: run.scooterSpeedTimer,
        monster: run.monster.flavour ?? undefined,
        monsterSeconds: run.monster.seconds || undefined,
        orbitCount: !this.playerDowned && hostOrbitSpec ? hostOrbitSpec.count : 0,
        orbitRadius: hostOrbitSpec ? hostOrbitSpec.range : 0,
        orbitAngle: this.orbitAngle,
        orbitSpeed: hostOrbitLv > 0 ? 3.6 + hostOrbitLv * 0.35 : 0,
        flashlightOn: run.nightMode,
      },
    ];
    for (const p of this.coopPeers.values()) {
      const pOrbitLv = p.weapons.get('tallinja_orbit') ?? 0;
      const pOrbitSpec =
        pOrbitLv > 0
          ? WEAPONS.tallinja_orbit.levels[Math.min(pOrbitLv - 1, WEAPONS.tallinja_orbit.levels.length - 1)]
          : null;
      list.push({
        id: p.id,
        name: p.name,
        classId: p.classId,
        x: p.x,
        y: p.y,
        z: p.z,
        vx: p.vx,
        vz: p.vz,
        facing: p.facingAngle,
        moving: p.moving,
        hp: p.hp,
        maxHp: p.maxHp,
        downed: p.downed,
        reviveProgress: p.reviveProgress,
        flash: p.hitInvuln > 0 && Math.floor(p.hitInvuln * 20) % 2 === 0,
        dashCd: p.dashCooldownTimer,
        skillCd: p.activeSkillCooldown,
        cigTimer: p.cigSpeedTimer,
        skateTimer: p.skateSpeedTimer,
        scooterTimer: p.scooterSpeedTimer,
        monster: p.monster.flavour ?? undefined,
        monsterSeconds: p.monster.seconds || undefined,
        orbitCount: !p.downed && pOrbitSpec ? pOrbitSpec.count : 0,
        orbitRadius: pOrbitSpec ? pOrbitSpec.range : 0,
        orbitAngle: p.orbitAngle,
        orbitSpeed: pOrbitLv > 0 ? 3.6 + pOrbitLv * 0.35 : 0,
        flashlightOn: run.nightMode,
      });
    }
    return list;
  }

  private emitNetEvent(ev: NetEvent): void {
    if (this.recordNetEvents) {
      this.netEvents.push(ev);
    }
  }

  private emitShake(amount: number): void {
    this.callbacks.onCameraShake(amount);
    this.emitNetEvent({ kind: 'shake', amount });
  }

  private emitPickupBanner(title: string, subtitle: string, theme: PickupBannerTheme): void {
    this.callbacks.onPickupBanner(title, subtitle, theme);
    this.emitNetEvent({ kind: 'pickupBanner', title, subtitle, theme });
  }

  buildRunCombatStats(run: RunState): PlayerCombatStats[] {
    const dur = Math.max(1, run.elapsedSec);
    const list: PlayerCombatStats[] = [
      {
        id: this.hostId,
        name: this.hostName,
        classId: run.classId,
        totalDamageDealt: Math.round(run.damageDealt),
        damageTaken: Math.round(run.damageTaken),
        avgDps: Math.round((run.damageDealt / dur) * 10) / 10,
        weaponDamage: { ...run.weaponDamage },
      },
    ];
    for (const p of this.coopPeers.values()) {
      list.push({
        id: p.id,
        name: p.name,
        classId: p.classId,
        totalDamageDealt: Math.round(p.damageDealt),
        damageTaken: Math.round(p.damageTaken),
        avgDps: Math.round((p.damageDealt / dur) * 10) / 10,
        weaponDamage: { ...p.weaponDamage },
      });
    }
    return list;
  }

  private emitSpeech(x: number, y: number, z: number, text: string, isStudent = false, duration = 2.2): void {
    this.effects.spawnSpeechBubble(x, y, z, text, isStudent, duration);
    this.emitNetEvent({ kind: 'speech', x, y, z, text, isStudent, duration });
  }

  private emitFloatText(x: number, y: number, z: number, text: string, variant: 'dmg' | 'crit' | 'heal' | 'euro'): void {
    this.effects.spawnFloatingText(x, y, z, text, variant);
    this.emitNetEvent({ kind: 'floatText', x, y, z, text, variant });
  }

  private emitBurst(x: number, y: number, z: number, color: number, count = 8, speed = 5): void {
    this.effects.spawnBurst(x, y, z, color, count, speed);
    this.emitNetEvent({ kind: 'burst', x, y, z, color, count, speed });
  }

  private emitRing(x: number, z: number, color: number, startScale: number, endScale: number, duration = 0.34): void {
    this.effects.spawnRing(x, z, color, startScale, endScale, duration);
    this.emitNetEvent({ kind: 'ring', x, z, color, startScale, endScale, duration });
  }

  private emitShockDome(x: number, z: number, color: number, maxRadius: number, duration = 0.52): void {
    this.effects.spawnShockDome(x, z, color, maxRadius, duration);
    this.emitNetEvent({ kind: 'shockDome', x, z, color, maxRadius, duration });
  }

  private emitPillar(x: number, z: number, color: number, radius = 1.15, height = 8.0, duration = 0.45): void {
    this.effects.spawnEnergyPillar(x, z, color, radius, height, duration);
    this.emitNetEvent({ kind: 'pillar', x, z, color, radius, height, duration });
  }

  private emitSlash(
    x: number,
    z: number,
    facing: number,
    radius: number,
    color: number,
    sweepAngle = 2.4,
    duration = 0.24
  ): void {
    this.effects.spawnSlashArc(x, z, facing, radius, color, sweepAngle, duration);
    this.emitNetEvent({ kind: 'slash', x, z, facing, radius, color, sweepAngle, duration });
  }

  private emitTelegraph(
    x: number,
    z: number,
    radius: number,
    duration: number,
    onTrigger: () => void,
    color = 0xff3d3d
  ): void {
    this.effects.spawnTelegraph(x, z, radius, duration, onTrigger);
    this.emitNetEvent({ kind: 'telegraph', x, z, radius, duration, color });
  }

  spawnBeggar(type: BeggarType, x: number, z: number, run: RunState, regularOnly = false): BeggarEntity {
    const def = BEGGARS[type];
    const diff = DIFFICULTIES[run.difficultyId];
    const mapDuration = run.targetDurationSec > 0 ? run.targetDurationSec : MAP_CONFIGS[run.mapId].durationSec;
    const halfGameSec = Math.max(240, mapDuration * 0.5);
    const earlyPaceMult =
      run.elapsedSec <= halfGameSec
        ? 0.5
        : Math.min(1, 0.5 + 0.5 * ((run.elapsedSec - halfGameSec) / Math.max(1, mapDuration - halfGameSec)));
    const coopMult = this.coopPeers.size > 0 ? 1 + this.coopPeers.size * 0.55 : 1;
    const endlessMins = run.endlessMode ? Math.max(0, (run.elapsedSec - mapDuration) / 60) : 0;
    const waveScale =
      (1 + (run.waveNumber - 1) * 0.1) *
      (run.endlessMode ? Math.pow(1.26, endlessMins) * Math.pow(1.16, run.endlessWave) : 1);
    const visual = createBeggarMesh(type);
    const isElite = !regularOnly && !def.isBoss && run.elapsedSec >= 45 && run.rng.chance(0.11 * run.eliteChanceMult);
    const eliteMod: EliteModifierId | undefined = isElite
      ? run.rng.pick(['enraged', 'armoured', 'siphoning', 'volatile'] as const)
      : undefined;
    const eliteSpec = eliteMod ? ELITE_MODIFIERS[eliteMod] : null;
    if (eliteSpec) {
      visual.root.scale.setScalar(1.18);
    }
    visual.root.position.set(x, 0, z);
    this.actorGroup.add(visual.root);

    let eliteRing: THREE.Mesh | undefined;
    if (eliteSpec) {
      eliteRing = new THREE.Mesh(
        new THREE.RingGeometry(0.72, 0.98, 22),
        new THREE.MeshBasicMaterial({
          color: eliteSpec.ringColor,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.88,
        })
      );
      eliteRing.rotation.x = -Math.PI / 2;
      eliteRing.position.y = 0.06;
      visual.root.add(eliteRing);
    }

    const maxHp = Math.max(
      1,
      Math.round(def.maxHp * diff.enemyHpMult * waveScale * coopMult * earlyPaceMult * (eliteSpec?.hpMult ?? 1))
    );
    const speedBoost = run.endlessMode ? Math.min(2.15, 1 + endlessMins * 0.045) : 1;
    const speed =
      def.speed *
      diff.enemySpeedMult *
      speedBoost *
      earlyPaceMult *
      run.enemySpeedMult *
      (eliteSpec?.speedMult ?? 1) *
      (def.isBoss ? 1 : run.rng.range(0.93, 1.08));
    const dmgScale = run.endlessMode ? Math.pow(1.16, endlessMins) * (1 + run.endlessWave * 0.16) : 1;
    const damage = Math.round(def.contactDamage * diff.enemyDmgMult * dmgScale * (eliteSpec?.damageMult ?? 1));

    const entity: BeggarEntity = {
      id: this.nextBeggarId++,
      type,
      def,
      x,
      y: 0,
      z,
      vx: 0,
      vz: 0,
      knockVx: 0,
      knockVz: 0,
      hp: maxHp,
      maxHp,
      speed,
      damage,
      radius: def.radius,
      hitFlashTimer: 0,
      attackCooldown: 0.4,
      specialTimer: def.isBoss ? 2.4 : run.rng.range(1.5, 3.2),
      confuseTimer: 0,
      slowTimer: 0,
      speechTimer: def.isBoss ? 0.4 : run.rng.range(0.6, 2.8),
      walkPhase: run.rng.range(0, Math.PI * 2),
      visual,
      lureTarget: null,
      eliteMod,
      eliteRing,
    };

    this.beggars.push(entity);
    if (!run.encounteredBeggars.has(type)) {
      run.encounteredBeggars.add(type);
      this.callbacks.onBeggarEncountered(type);
    }

    if (def.isBoss) {
      this.sound.playBossHorn();
      this.emitNetEvent({ kind: 'sfx', sound: 'bossHorn' });
      this.emitSpeech(x, enemyLabelHeight(visual), z, def.phrases[0], false, 3.4);
    }
    return entity;
  }

  triggerDash(run: RunState, moveX: number, moveZ: number): boolean {
    if (this.playerDowned || run.dashCooldownTimer > 0 || this.dashTimeLeft > 0) return false;
    let dx = moveX;
    let dz = moveZ;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) {
      dx = Math.sin(this.playerFacingAngle);
      dz = Math.cos(this.playerFacingAngle);
    } else {
      dx /= len;
      dz /= len;
    }

    this.dashDirX = dx;
    this.dashDirZ = dz;
    this.dashTimeLeft = 0.22;
    this.playerHitInvuln = Math.max(this.playerHitInvuln, 0.34);
    run.dashCooldownTimer = run.stats.dashCooldown;
    this.sound.playDash();
    this.emitNetEvent({ kind: 'sfx', sound: 'dash' });
    this.emitBurst(this.playerX, 0.4, this.playerZ, 0xfff0c2, 8, 4.5);

    if (run.activeSetCounts.harbour >= 4) {
      this.emitShockDome(this.playerX, this.playerZ, 0x317c9c, 6.2, 0.38);
      this.emitRing(this.playerX, this.playerZ, 0x70c7e8, 0.7, 6.2, 0.34);
      for (const b of [...this.beggars]) {
        const bdx = b.x - this.playerX;
        const bdz = b.z - this.playerZ;
        const bd = Math.hypot(bdx, bdz) || 0.01;
        if (bd <= 6.2 + b.radius) {
          this.damageBeggar(b, 36 * run.stats.damageMult, (bdx / bd) * 20, (bdz / bd) * 20, run, false, this.hostId, 'set_harbour', true);
        }
      }
    }

    if (run.rng.chance(0.35)) {
      const quip = run.rng.pick(STUDENT_DASH_QUIPS);
      this.emitSpeech(this.playerX, 2.3, this.playerZ, quip, true, 1.5);
    }
    return true;
  }

  triggerActiveSkill(run: RunState): boolean {
    if (this.playerDowned || run.activeSkillCooldown > 0) return false;
    const cls = STUDENT_CLASSES[run.classId];
    run.activeSkillCooldown = cls.activeCooldown * run.stats.cooldownMult;
    this.sound.playActiveSkill();
    this.emitNetEvent({ kind: 'sfx', sound: 'skill' });
    this.executeClassSkill(run.classId, this.playerX, this.playerZ, this.playerFacingAngle, run.stats.damageMult, run, true);
    return true;
  }

  private executeClassSkill(
    classId: ClassId,
    sx: number,
    sz: number,
    facing: number,
    dmgMult: number,
    run: RunState,
    isHost: boolean,
    peer?: CoopPeerState
  ): void {
    const areaMult = isHost ? run.stats.areaMult : 1.0;
    const ownerId = isHost ? this.hostId : (peer?.id ?? this.hostId);
    const sy = isHost ? this.playerY : (peer?.y ?? 0);
    const useAlt = isHost && run.useAltSpecial;

    if (useAlt) {
      if (classId === 'ict') {
        const nearby = this.beggars
          .filter((b) => Math.hypot(b.x - sx, b.z - sz) <= 11.5)
          .sort((a, b) => Math.hypot(a.x - sx, a.z - sz) - Math.hypot(b.x - sx, b.z - sz))
          .slice(0, 8);
        const pts: { x: number; z: number }[] = [{ x: sx, z: sz }];
        for (const b of nearby) {
          pts.push({ x: b.x, z: b.z });
          b.slowTimer = Math.max(b.slowTimer, 2.2);
          this.damageBeggar(b, 38 * dmgMult, 0, 0, run, true, ownerId, 'class_skill');
        }
        this.effects.spawnChainLightning(pts);
        this.emitNetEvent({ kind: 'chain_lightning', points: pts });
        this.emitShockDome(sx, sz, 0x62f5ff, 8.2 * areaMult, 0.45);
        this.emitSpeech(sx, 2.4, sz, '⚡ DDOS SURGE!', true, 2.0);
        this.callbacks.onCameraShake(0.55);
        return;
      } else if (classId === 'agriculture') {
        const radius = 7.4 * areaMult;
        this.emitSlash(sx, sz, facing, radius, 0x8de052, Math.PI * 2, 0.34);
        this.emitShockDome(sx, sz, 0x62d94c, radius, 0.52);
        this.emitRing(sx, sz, 0xf2c849, 0.9, radius * 1.15, 0.44);
        const healed = run.heal(12);
        this.emitFloatText(sx, 2.3, sz, `+${healed} Ħajja`, 'heal');
        for (const b of [...this.beggars]) {
          const dx = b.x - sx;
          const dz = b.z - sz;
          const d = Math.hypot(dx, dz) || 0.01;
          if (d <= radius) {
            this.damageBeggar(b, 46 * dmgMult, (dx / d) * 16, (dz / d) * 16, run, true, ownerId, 'class_skill');
          }
        }
        this.callbacks.onCameraShake(0.65);
        return;
      } else if (classId === 'sports') {
        const fx = Math.sin(facing);
        const fz = Math.cos(facing);
        const bx = sx + fx * 3.8;
        const bz = sz + fz * 3.8;
        this.playerHitInvuln = Math.max(this.playerHitInvuln, 0.55);
        this.emitSlash(sx, sz, facing, 9.2 * areaMult, 0xffe066, 1.4, 0.32);
        this.emitShockDome(bx, bz, 0xffe066, 8.5 * areaMult, 0.48);
        this.emitBurst(bx, 1.0, bz, 0xffe066, 24, 11.5);
        this.emitSpeech(sx, 2.4, sz, '⚽ PENALTY THUNDERBOLT!', true, 1.9);
        for (const b of [...this.beggars]) {
          const dx = b.x - sx;
          const dz = b.z - sz;
          const d = Math.hypot(dx, dz) || 0.01;
          const dot = (dx / d) * fx + (dz / d) * fz;
          if (d < 10.5 && (dot > 0.35 || d < 3.4)) {
            this.damageBeggar(b, 62 * dmgMult, fx * 22, fz * 22, run, true, ownerId, 'class_skill');
          }
        }
        this.callbacks.onCameraShake(0.75);
        return;
      } else if (classId === 'engineering') {
        const nearby = this.beggars
          .filter((b) => Math.hypot(b.x - sx, b.z - sz) <= 9.6)
          .slice(0, 6);
        const pts = [{ x: sx, z: sz }, ...nearby.map((b) => ({ x: b.x, z: b.z }))];
        this.effects.spawnChainLightning(pts);
        this.emitNetEvent({ kind: 'chain_lightning', points: pts });
        this.emitPillar(sx, sz, 0xff9f2e, 1.6, 9.5, 0.55);
        this.emitShockDome(sx, sz, 0x57d4ff, 9.2 * areaMult, 0.52);
        for (const b of [...this.beggars]) {
          const dx = b.x - sx;
          const dz = b.z - sz;
          const d = Math.hypot(dx, dz) || 0.01;
          if (d <= 9.6) {
            b.slowTimer = Math.max(b.slowTimer, 4.0);
            this.damageBeggar(b, 48 * dmgMult, (dx / d) * 14, (dz / d) * 14, run, false, ownerId, 'class_skill');
          }
        }
        this.callbacks.onCameraShake(0.72);
        return;
      } else if (classId === 'science') {
        for (let k = 0; k < 3; k++) {
          const ang = facing + (k - 1) * 1.1;
          const px = sx + Math.sin(ang) * 3.8;
          const pz = sz + Math.cos(ang) * 3.8;
          this.effects.spawnHazardZone('flask_splash', px, pz, 4.2 * areaMult, 32 * dmgMult, 6.8, true, ownerId, 'class_skill', sy);
          this.emitBurst(px, 0.9, pz, 0x52f7a2, 14, 7.5);
        }
        this.emitSpeech(sx, 2.4, sz, '🧪 ACID BARRAGE!', true, 2.0);
        this.callbacks.onCameraShake(0.58);
        return;
      } else if (classId === 'maritime') {
        for (const side of [-1, 1]) {
          const ang = facing + side * (Math.PI * 0.5);
          const wx = sx + Math.sin(ang) * 4.5;
          const wz = sz + Math.cos(ang) * 4.5;
          this.emitShockDome(wx, wz, 0x3fc9f5, 6.2 * areaMult, 0.48);
          this.emitRing(wx, wz, 0xf5c644, 0.8, 6.4, 0.4);
          for (const b of [...this.beggars]) {
            if (Math.hypot(b.x - wx, b.z - wz) <= 6.2) {
              b.confuseTimer = Math.max(b.confuseTimer, 3.0);
              this.damageBeggar(b, 44 * dmgMult, Math.sin(ang) * 18, Math.cos(ang) * 18, run, false, ownerId, 'class_skill');
            }
          }
        }
        this.callbacks.onCameraShake(0.76);
        return;
      } else if (classId === 'health') {
        const healed = run.heal(55);
        this.playerHitInvuln = Math.max(this.playerHitInvuln, 2.4);
        this.emitFloatText(sx, 2.4, sz, `+${healed} ĦAJJA • ADRENALINE!`, 'heal');
        for (const cp of this.coopPeers.values()) {
          if (cp.downed) cp.reviveProgress = Math.min(1, cp.reviveProgress + 0.55);
          else cp.hp = Math.min(cp.maxHp, cp.hp + 45);
        }
        this.emitShockDome(sx, sz, 0x4af29d, 8.8 * areaMult, 0.56);
        this.emitRing(sx, sz, 0xff70a6, 0.9, 8.8, 0.44);
        for (const b of [...this.beggars]) {
          const dx = b.x - sx;
          const dz = b.z - sz;
          const d = Math.hypot(dx, dz) || 0.01;
          if (d <= 8.4) {
            this.damageBeggar(b, 40 * dmgMult, (dx / d) * 15, (dz / d) * 15, run, false, ownerId, 'class_skill');
          }
        }
        this.callbacks.onCameraShake(0.55);
        return;
      } else if (classId === 'art') {
        this.emitShockDome(sx, sz, 0xff70a6, 9.6 * areaMult, 0.55);
        this.emitPillar(sx, sz, 0xc75cff, 1.4, 9.0, 0.48);
        this.emitRing(sx, sz, 0xffe066, 0.8, 9.4, 0.42);
        this.emitBurst(sx, 1.0, sz, 0xff70a6, 30, 10.5);
        for (const b of [...this.beggars]) {
          if (Math.hypot(b.x - sx, b.z - sz) <= 9.6) {
            b.confuseTimer = Math.max(b.confuseTimer, 4.0);
            this.damageBeggar(b, 44 * dmgMult, 0, 0, run, true, ownerId, 'class_skill');
          }
        }
        this.callbacks.onCameraShake(0.65);
        return;
      } else if (classId === 'angler') {
        this.emitShockDome(sx, sz, 0x317c9c, 8.8 * areaMult, 0.52);
        this.emitRing(sx, sz, 0x70d6ff, 0.9, 9.0, 0.44);
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2 + facing;
          const spd = 21;
          this.effects.spawnProjectile({
            kind: 'slingshot_bolt',
            x: sx + Math.sin(ang) * 0.7,
            y: sy,
            z: sz + Math.cos(ang) * 0.7,
            vx: Math.sin(ang) * spd,
            vz: Math.cos(ang) * spd,
            radius: 0.48 * areaMult,
            damage: 42 * dmgMult,
            knockback: 7,
            pierceLeft: 6,
            life: 1.0,
            fromEnemy: false,
            color: 0x57c8ff,
            scale: 1.15 * areaMult,
            ownerId,
            sourceKey: 'class_skill',
          });
        }
        this.callbacks.onCameraShake(0.55);
        return;
      } else if (classId === 'construction') {
        this.emitShockDome(sx, sz, 0xe68a1e, 10.5 * areaMult, 0.6);
        this.emitRing(sx, sz, 0xf5d033, 1.0, 10.8, 0.5);
        if (isHost) {
          this.playerHitInvuln = Math.max(this.playerHitInvuln, 0.55);
        } else if (peer) {
          peer.hitInvuln = Math.max(peer.hitInvuln, 0.55);
        }
        for (const b of [...this.beggars]) {
          const dx = b.x - sx;
          const dz = b.z - sz;
          const d = Math.hypot(dx, dz) || 0.01;
          if (d <= 10.5 * areaMult) {
            b.slowTimer = Math.max(b.slowTimer, 2.8);
            this.damageBeggar(b, 56 * dmgMult, (dx / d) * 20, (dz / d) * 20, run, true, ownerId, 'class_skill');
          }
        }
        this.callbacks.onCameraShake(0.95);
        return;
      } else {
        this.effects.spawnDecoy(sx + 2.2, sz, 5.2, true);
        this.effects.spawnDecoy(sx - 2.2, sz, 5.2, true);
        run.addEuros(2);
        this.emitFloatText(sx, 2.4, sz, '+€2 VIP TIP!', 'euro');
        this.emitShockDome(sx, sz, 0xdfaf39, 8.8 * areaMult, 0.52);
        for (const b of [...this.beggars]) {
          if (Math.hypot(b.x - sx, b.z - sz) <= 8.8) {
            b.confuseTimer = Math.max(b.confuseTimer, 3.0);
            this.damageBeggar(b, 42 * dmgMult, 0, 0, run, false, ownerId, 'class_skill');
          }
        }
        this.callbacks.onCameraShake(0.6);
        return;
      }
    }

    if (classId === 'ict') {
      this.effects.spawnDecoy(sx, sz, 5.2, false);
      this.emitSpeech(sx, 2.3, sz, '"Iva ma, qiegħed ħdejn il-Funtana!"', true, 2.0);
      this.emitShockDome(sx, sz, 0x57d4ff, 7.6 * areaMult, 0.52);
      this.emitPillar(sx, sz, 0x57d4ff, 0.9, 8.5, 0.55);
      this.emitRing(sx, sz, 0x57d4ff, 0.8, 8.2, 0.44);
      this.emitRing(sx, sz, 0xa8f0ff, 0.5, 5.5, 0.32);
      this.emitBurst(sx, 1.0, sz, 0x57d4ff, 22, 8.5);
      if (isHost) this.callbacks.onCameraShake(0.45);
    } else if (classId === 'agriculture') {
      const radius = 5.8 * areaMult;
      this.effects.spawnHazardZone('dirt_patch', sx, sz, radius, 34 * dmgMult, 7.5, true, ownerId, 'class_skill', sy);
      this.emitShockDome(sx, sz, 0x8f5b2e, radius * 1.12, 0.58);
      this.emitPillar(sx, sz, 0x62d94c, 1.35, 7.8, 0.52);
      this.emitRing(sx, sz, 0x8f5b2e, 0.9, radius * 1.25, 0.46);
      this.emitRing(sx, sz, 0x62d94c, 0.6, radius * 0.95, 0.36);
      this.emitBurst(sx, 0.7, sz, 0x7a4d28, 18, 9.5);
      this.emitBurst(sx, 1.1, sz, 0x62d94c, 12, 7.5);
      if (isHost) this.callbacks.onCameraShake(0.72);
      for (const b of [...this.beggars]) {
        const dx = b.x - sx;
        const dz = b.z - sz;
        const d = Math.hypot(dx, dz) || 0.01;
        if (d < radius + 1.0) {
          b.slowTimer = Math.max(b.slowTimer, 2.5);
          this.damageBeggar(b, 32 * dmgMult, (dx / d) * 11, (dz / d) * 11, run, false, ownerId, 'class_skill');
        }
      }
    } else if (classId === 'sports') {
      // Stationary heavy bat slam shockwave & knockback (no dash)
      if (isHost) {
        this.playerHitInvuln = Math.max(this.playerHitInvuln, 0.45);
      } else if (peer) {
        peer.hitInvuln = Math.max(peer.hitInvuln, 0.45);
      }
      this.emitShockDome(sx, sz, 0xffe066, 7.8 * areaMult, 0.5);
      this.emitPillar(sx, sz, 0xffd147, 1.2, 7.2, 0.42);
      this.emitSlash(sx, sz, facing, 5.2 * areaMult, 0xffe066, 3.1, 0.3);
      this.emitRing(sx, sz, 0xffe066, 0.8, 7.8, 0.4);
      this.emitRing(sx, sz, 0xffffff, 0.5, 5.2, 0.28);
      this.emitBurst(sx, 0.9, sz, 0xffe066, 26, 10.0);
      if (isHost) this.callbacks.onCameraShake(0.68);
      for (const b of [...this.beggars]) {
        const dx = b.x - sx;
        const dz = b.z - sz;
        const d = Math.hypot(dx, dz) || 0.01;
        if (d < 7.6) {
          this.damageBeggar(b, 44 * dmgMult, (dx / d) * 17, (dz / d) * 17, run, true, ownerId, 'class_skill');
        }
      }
    } else if (classId === 'engineering') {
      this.emitShockDome(sx, sz, 0xff9f2e, 8.6 * areaMult, 0.55);
      this.emitPillar(sx, sz, 0xffc857, 1.4, 8.8, 0.48);
      this.emitRing(sx, sz, 0xff9f2e, 0.8, 9.0, 0.44);
      this.emitRing(sx, sz, 0xffe094, 0.6, 6.0, 0.32);
      this.emitBurst(sx, 1.0, sz, 0xffa630, 28, 10.5);
      if (isHost) this.callbacks.onCameraShake(0.7);
      for (const b of [...this.beggars]) {
        const dx = b.x - sx;
        const dz = b.z - sz;
        const d = Math.hypot(dx, dz) || 0.01;
        if (d < 8.6) {
          this.damageBeggar(b, 38 * dmgMult, (dx / d) * 15, (dz / d) * 15, run, false, ownerId, 'class_skill');
          b.slowTimer = Math.max(b.slowTimer, 3.0);
        }
      }
    } else if (classId === 'science') {
      const r = 5.6 * areaMult;
      this.effects.spawnHazardZone('flask_splash', sx, sz, r, 28 * dmgMult, 6.2, true, ownerId, 'class_skill', sy);
      this.emitShockDome(sx, sz, 0x52f7a2, r * 1.15, 0.55);
      this.emitPillar(sx, sz, 0x3cf296, 1.25, 8.0, 0.48);
      this.emitRing(sx, sz, 0x52f7a2, 0.8, r * 1.2, 0.44);
      this.emitRing(sx, sz, 0xa8ffcf, 0.5, r * 0.85, 0.32);
      this.emitBurst(sx, 1.0, sz, 0x52f7a2, 26, 9.0);
      if (isHost) this.callbacks.onCameraShake(0.6);
      for (const b of [...this.beggars]) {
        if (Math.hypot(b.x - sx, b.z - sz) < r + 0.5) {
          b.confuseTimer = Math.max(b.confuseTimer, 2.4);
        }
      }
    } else if (classId === 'maritime') {
      this.emitShockDome(sx, sz, 0x3fc9f5, 9.4 * areaMult, 0.58);
      this.emitPillar(sx, sz, 0xf5c644, 1.5, 9.5, 0.5);
      this.emitRing(sx, sz, 0xf5c644, 1.0, 9.8, 0.48);
      this.emitRing(sx, sz, 0x57d4ff, 0.8, 7.2, 0.38);
      this.emitBurst(sx, 1.0, sz, 0x57d4ff, 28, 10.5);
      if (isHost) this.callbacks.onCameraShake(0.76);
      for (const b of [...this.beggars]) {
        const dx = b.x - sx;
        const dz = b.z - sz;
        const d = Math.hypot(dx, dz) || 0.01;
        if (d < 9.4) {
          b.confuseTimer = Math.max(b.confuseTimer, 2.6);
          this.damageBeggar(b, 36 * dmgMult, (dx / d) * 16, (dz / d) * 16, run, false, ownerId, 'class_skill');
        }
      }
    } else if (classId === 'health') {
      if (isHost) {
        const healed = run.heal(35);
        this.emitFloatText(sx, 2.3, sz, `+${healed} Ħajja`, 'heal');
      } else if (peer) {
        const before = peer.hp;
        peer.hp = Math.min(peer.maxHp, peer.hp + 35);
        this.emitFloatText(sx, 2.3, sz, `+${Math.round(peer.hp - before)} Ħajja`, 'heal');
      }
      this.emitShockDome(sx, sz, 0x4af29d, 7.2 * areaMult, 0.52);
      this.emitPillar(sx, sz, 0xff70a6, 1.2, 9.2, 0.54);
      this.emitRing(sx, sz, 0xff70a6, 0.8, 7.4, 0.4);
      this.emitRing(sx, sz, 0x4af29d, 0.5, 5.4, 0.32);
      this.emitBurst(sx, 1.0, sz, 0x4af29d, 24, 9.0);
      if (isHost) this.callbacks.onCameraShake(0.54);
      for (const b of [...this.beggars]) {
        const dx = b.x - sx;
        const dz = b.z - sz;
        const d = Math.hypot(dx, dz) || 0.01;
        if (d < 7.2) {
          this.damageBeggar(b, 28 * dmgMult, (dx / d) * 14, (dz / d) * 14, run, false, ownerId, 'class_skill');
        }
      }
    } else if (classId === 'art') {
      if (isHost) {
        this.dashDirX = Math.sin(facing);
        this.dashDirZ = Math.cos(facing);
        this.dashTimeLeft = 0.34;
        this.playerHitInvuln = Math.max(this.playerHitInvuln, 0.65);
      } else if (peer) {
        peer.dashDirX = Math.sin(facing);
        peer.dashDirZ = Math.cos(facing);
        peer.dashTimeLeft = 0.34;
        peer.hitInvuln = Math.max(peer.hitInvuln, 0.65);
      }
      this.emitShockDome(sx, sz, 0xff70a6, 7.2 * areaMult, 0.5);
      this.emitPillar(sx, sz, 0xc75cff, 1.15, 8.2, 0.45);
      this.emitRing(sx, sz, 0xff70a6, 0.8, 7.4, 0.38);
      this.emitRing(sx, sz, 0xffe066, 0.5, 5.2, 0.3);
      this.emitBurst(sx, 0.9, sz, 0xff70a6, 26, 9.5);
      if (isHost) this.callbacks.onCameraShake(0.6);
      for (const b of [...this.beggars]) {
        if (Math.hypot(b.x - sx, b.z - sz) < 7.2) {
          b.confuseTimer = Math.max(b.confuseTimer, 2.5);
          this.damageBeggar(b, 30 * dmgMult, 0, 0, run, true, ownerId, 'class_skill');
        }
      }
    } else if (classId === 'angler') {
      const r = 6.8 * areaMult;
      this.emitShockDome(sx, sz, 0x317c9c, r, 0.52);
      this.emitRing(sx, sz, 0xf2c94c, 0.8, r, 0.42);
      this.emitBurst(sx, 0.9, sz, 0x57c8ff, 22, 9.0);
      if (isHost) this.callbacks.onCameraShake(0.55);
      for (const b of [...this.beggars]) {
        const dx = b.x - sx;
        const dz = b.z - sz;
        const d = Math.hypot(dx, dz) || 0.01;
        if (d < r) {
          b.confuseTimer = Math.max(b.confuseTimer, 2.6);
          this.damageBeggar(b, 36 * dmgMult, (dx / d) * 14, (dz / d) * 14, run, false, ownerId, 'class_skill');
        }
      }
    } else if (classId === 'construction') {
      const r = 8.4 * areaMult;
      this.emitShockDome(sx, sz, 0xe68a1e, r, 0.56);
      this.emitPillar(sx, sz, 0xf5d033, 1.4, 8.2, 0.48);
      this.emitRing(sx, sz, 0xf5d033, 0.9, r, 0.44);
      this.emitBurst(sx, 0.8, sz, 0xe5c69b, 26, 10.5);
      if (isHost) this.callbacks.onCameraShake(0.85);
      for (const b of [...this.beggars]) {
        const dx = b.x - sx;
        const dz = b.z - sz;
        const d = Math.hypot(dx, dz) || 0.01;
        if (d < r) {
          b.slowTimer = Math.max(b.slowTimer, 2.5);
          this.damageBeggar(b, 46 * dmgMult, (dx / d) * 18, (dz / d) * 18, run, true, ownerId, 'class_skill');
        }
      }
    } else {
      this.effects.spawnDecoy(sx, sz, 4.8, true);
      this.emitShockDome(sx, sz, 0xf4c842, 8.2 * areaMult, 0.54);
      this.emitPillar(sx, sz, 0xffe066, 1.25, 8.5, 0.5);
      this.emitRing(sx, sz, 0xf4c842, 0.8, 8.4, 0.42);
      this.emitRing(sx, sz, 0xffffff, 0.5, 5.8, 0.32);
      this.emitBurst(sx, 1.0, sz, 0xf4c842, 28, 10.0);
      if (isHost) this.callbacks.onCameraShake(0.6);
      for (const b of [...this.beggars]) {
        if (Math.hypot(b.x - sx, b.z - sz) < 8.2) {
          b.confuseTimer = Math.max(b.confuseTimer, 2.4);
          this.damageBeggar(b, 28 * dmgMult, 0, 0, run, false, ownerId, 'class_skill');
        }
      }
    }
  }

  getActiveBoss(): BeggarEntity | null {
    return this.beggars.find((b) => b.def.isBoss) ?? null;
  }

  update(
    dt: number,
    run: RunState,
    input: { moveX: number; moveZ: number; aimX: number; aimZ: number; firing: boolean; autoFire: boolean; autoAim: boolean },
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
    obstacles: readonly ArenaObstacle[]
  ): void {
    if (run.activeSkillCooldown > 0) run.activeSkillCooldown = Math.max(0, run.activeSkillCooldown - dt);
    if (run.dashCooldownTimer > 0) run.dashCooldownTimer = Math.max(0, run.dashCooldownTimer - dt);
    if (this.playerHitInvuln > 0) this.playerHitInvuln = Math.max(0, this.playerHitInvuln - dt);
    this.animClock += dt;
    run.tickConsumableBuffs(dt);

    if (!this.playerDowned && run.stats.hpRegen > 0 && run.stats.hp < run.stats.maxHp) {
      this.regenAccum += dt * run.stats.hpRegen;
      if (this.regenAccum >= 1) {
        const healAmt = Math.floor(this.regenAccum);
        this.regenAccum -= healAmt;
        run.heal(healAmt);
      }
    }

    // Host movement & enemy hazard check
    let hazardSlow = 1.0;
    if (!this.playerDowned) {
      for (const h of this.effects.hazardZones) {
        if (h.fromPlayer) continue;
        if (Math.abs(this.playerY - (h.y ?? 0)) > 1.85) continue;
        if (Math.hypot(this.playerX - h.x, this.playerZ - h.z) <= h.radius) {
          hazardSlow = Math.min(hazardSlow, h.slowFactor);
          this.hazardDmgAccum += dt * h.dps;
        }
      }
      if (this.hazardDmgAccum >= 4) {
        const dmg = Math.floor(this.hazardDmgAccum);
        this.hazardDmgAccum -= dmg;
        this.damagePlayer(dmg, run, true);
      }
    }

    // Friendly flask chemical pools damaging & slowing beggars
    this.flaskTickAccum += dt;
    if (this.flaskTickAccum >= 0.4) {
      this.flaskTickAccum = 0;
      for (const h of this.effects.hazardZones) {
        if (!h.fromPlayer) continue;
        for (const b of [...this.beggars]) {
          if (Math.abs(b.y - (h.y ?? 0)) > 1.85) continue;
          if (Math.hypot(b.x - h.x, b.z - h.z) <= h.radius + b.radius) {
            b.slowTimer = Math.max(b.slowTimer, 0.8);
            this.damageBeggar(
              b,
              h.dps * 0.4,
              0,
              0,
              run,
              false,
              h.ownerId ?? this.hostId,
              h.sourceKey ?? 'lab_flask'
            );
          }
        }
      }
    }

    let vx = 0;
    let vz = 0;
    if (!this.playerDowned) {
      if (this.dashTimeLeft > 0) {
        this.dashTimeLeft -= dt;
        const dashSpeed = run.stats.speed * 2.75;
        vx = this.dashDirX * dashSpeed;
        vz = this.dashDirZ * dashSpeed;
      } else {
        const mLen = Math.hypot(input.moveX, input.moveZ);
        if (mLen > 0.01) {
          vx = (input.moveX / mLen) * run.stats.speed * hazardSlow;
          vz = (input.moveZ / mLen) * run.stats.speed * hazardSlow;
        }
      }
    }

    const nextPos = this.resolveCollisions(
      this.playerX + vx * dt,
      this.playerZ + vz * dt,
      0.56,
      bounds,
      obstacles,
      this.playerX,
      this.playerZ,
      this.playerY
    );
    this.playerX = nextPos.x;
    this.playerY = nextPos.y;
    this.playerZ = nextPos.z;
    this.hostVx = vx;
    this.hostVz = vz;

    let targetAngle = Math.atan2(input.aimX - this.playerX, input.aimZ - this.playerZ);
    if (input.autoAim && this.beggars.length > 0) {
      const nearest = this.findNearestBeggar(this.playerX, this.playerZ);
      if (nearest) {
        targetAngle = Math.atan2(nearest.x - this.playerX, nearest.z - this.playerZ);
      }
    }
    this.playerFacingAngle = targetAngle;

    this.hostMoving = !this.playerDowned && Math.hypot(vx, vz) > 0.25;
    if (this.hostMoving) {
      this.playerWalkPhase += dt * (this.dashTimeLeft > 0 ? 22 : 12);
    } else {
      this.playerWalkPhase = 0;
    }
    const hostScooting = !this.playerDowned && run.scooterSpeedTimer > 0;
    const hostSkating = !this.playerDowned && !hostScooting && run.skateSpeedTimer > 0;
    const hostSmoking = !this.playerDowned && run.cigSpeedTimer > 0;
    this.animateCharacter(
      this.playerVisual,
      this.playerWalkPhase,
      this.playerFacingAngle,
      this.playerHitInvuln > 0 && Math.floor(this.playerHitInvuln * 20) % 2 === 0,
      this.playerDowned,
      { scooting: hostScooting, skating: hostSkating, smoking: hostSmoking, moving: this.hostMoving, timeSec: this.animClock, dt }
    );
    if (hostSmoking) {
      this.hostSmokePuffTimer -= dt;
      if (this.hostSmokePuffTimer <= 0) {
        this.hostSmokePuffTimer = 0.24;
        const mx = this.playerX + Math.sin(this.playerFacingAngle) * 0.38;
        const mz = this.playerZ + Math.cos(this.playerFacingAngle) * 0.38;
        this.effects.spawnBurst(mx, this.playerY + 1.56, mz, 0xd9e0e6, 2, 1.4, true);
      }
    }
    if ((hostSkating || hostScooting) && this.hostMoving) {
      this.hostSkateTrailTimer -= dt;
      if (this.hostSkateTrailTimer <= 0) {
        this.hostSkateTrailTimer = 0.08;
        this.effects.spawnBurst(this.playerX, this.playerY + 0.14, this.playerZ, hostScooting ? 0x39ff88 : 0x57d4ff, 2, 2.3, true);
      }
    }
    this.playerVisual.root.position.set(this.playerX, this.playerY, this.playerZ);
    if (this.playerVisual.aimIndicator) {
      this.playerVisual.aimIndicator.visible = !this.playerDowned;
      this.playerVisual.aimIndicator.rotation.y = this.playerFacingAngle;
    }
    if (this.hostFlashlightGroup) {
      this.hostFlashlightGroup.visible = run.nightMode && !this.playerDowned;
      this.hostFlashlightGroup.rotation.y = this.playerFacingAngle;
    }
    this.hostReviveRing.visible = this.playerDowned;
    const isFun = isFunSurvivalMode(run.gameMode);

    if (!isFun && !this.playerDowned && (input.autoFire || input.firing)) {
      this.updateWeapons(dt, run);
    }

    // Update Co-op remote students
    this.updateCoopPeers(dt, run, bounds, obstacles);
    this.updateRevives(dt, run);

    if (!isFun) {
      this.updateTallinjaOrbit(dt, run);
      this.updateProjectiles(dt, run, bounds, obstacles);
      this.updateBeggars(dt, run, bounds, obstacles);
      this.updatePickups(dt, run);
    }
    this.updateSpectacleEffects(dt, run);
    if (isFun) {
      this.updateFunSurvivalMode(dt, run);
    } else {
      this.updateVendorEvent(dt, run, obstacles);
      this.updateOzSofraEvent(dt, run, obstacles);
      this.updateTmCheckpointEvent(dt, run, obstacles);
      this.updateFlowerSellerEvent(dt, run, obstacles);
      this.updateMiniObjective(dt, run, bounds, obstacles);
      this.updateRandomEvents(dt, run);
    }
    this.updateCrossBeamFlashlights(dt, run);

    // Harbour 3pc Set Bonus: Tidal Shockwave pulse every 6s
    if (!this.playerDowned && run.activeSetCounts.harbour >= 3) {
      this.harbourWaveTimer -= dt;
      if (this.harbourWaveTimer <= 0) {
        this.harbourWaveTimer = 6.0;
        this.emitShockDome(this.playerX, this.playerZ, 0x317c9c, 7.6, 0.45);
        this.emitRing(this.playerX, this.playerZ, 0x72c5e8, 0.8, 7.8, 0.36);
        for (const b of [...this.beggars]) {
          const dx = b.x - this.playerX;
          const dz = b.z - this.playerZ;
          const d = Math.hypot(dx, dz) || 0.01;
          if (d <= 7.6) {
            this.damageBeggar(b, 28 * run.stats.damageMult, (dx / d) * 16, (dz / d) * 16, run, false, this.hostId, 'set_harbour');
          }
        }
      }
    }

    // Brawler 3pc Set Bonus: Moving momentum damage build-up
    if (run.activeSetCounts.brawler >= 3) {
      const targetMom = this.hostMoving ? Math.min(1, run.brawlerMomentum + dt * 0.48) : Math.max(0, run.brawlerMomentum - dt * 0.9);
      if (Math.abs(targetMom - run.brawlerMomentum) > 0.001) {
        run.brawlerMomentum = targetMom;
        this.brawlerRefreshTimer -= dt;
        if (this.brawlerRefreshTimer <= 0) {
          this.brawlerRefreshTimer = 0.25;
          run.recalculateStats(false);
        }
      }
    }
  }

  private updateSpectacleEffects(dt: number, run: RunState): void {
    for (let i = this.activeStampedes.length - 1; i >= 0; i--) {
      const st = this.activeStampedes[i];
      st.elapsed += dt;
      st.shakeTimer -= dt;
      if (st.shakeTimer <= 0) {
        st.shakeTimer = 0.25;
        this.emitShake(1.2);
      }
      for (const [bid, cd] of st.hitTimers.entries()) {
        if (cd <= dt) st.hitTimers.delete(bid);
        else st.hitTimers.set(bid, cd - dt);
      }
      const horsePositions = this.effects.getActiveStampedePositions();
      for (const b of [...this.beggars]) {
        if (st.hitTimers.has(b.id)) continue;
        let hitHorse: { x: number; z: number } | null = null;
        for (const hp of horsePositions) {
          if (Math.hypot(b.x - hp.x, b.z - hp.z) <= 2.4 + b.radius) {
            hitHorse = hp;
            break;
          }
        }
        if (hitHorse) {
          st.hitTimers.set(b.id, 0.45);
          const kdx = b.x - hitHorse.x;
          const kdz = b.z - hitHorse.z;
          const kd = Math.hypot(kdx, kdz) || 0.01;
          this.damageBeggar(
            b,
            185 * run.stats.damageMult,
            (kdx / kd) * 18,
            (kdz / kd) * 18,
            run,
            true,
            st.ownerId,
            'pickups'
          );
          this.emitBurst(b.x, 1.0, b.z, 0xff8c2b, 7, 6.0);
        }
      }
      if (st.elapsed >= st.duration) {
        this.activeStampedes.splice(i, 1);
      }
    }

    for (let i = this.pendingApartments.length - 1; i >= 0; i--) {
      const ap = this.pendingApartments[i];
      ap.timer -= dt;
      if (ap.timer <= 0) {
        this.pendingApartments.splice(i, 1);
        this.sound.playBuildingCrash();
        this.emitNetEvent({ kind: 'sfx', sound: 'buildingCrash' });
        if (ap.damagesPlayers) {
          this.emitShake(ap.isBoss ? 1.85 : 1.05);
          const hitRadius = ap.radius ?? 5.8;
          const hitDamage = ap.damage ?? 36;
          const crushLabel = ap.isBoss ? '🏙️ SKYSCRAPER CRUSH!' : '🏗️ CRUSHED!';
          if (!this.playerDowned && Math.hypot(this.playerX - ap.x, this.playerZ - ap.z) <= hitRadius) {
            this.damagePlayer(hitDamage, run, false);
            this.emitFloatText(this.playerX, 2.35, this.playerZ, crushLabel, 'crit');
          }
          for (const cp of this.coopPeers.values()) {
            if (!cp.downed && Math.hypot(cp.x - ap.x, cp.z - ap.z) <= hitRadius) {
              this.damagePeer(cp, hitDamage, false, run.nightMode);
              this.emitFloatText(cp.x, 2.35, cp.z, crushLabel, 'crit');
            }
          }
        } else {
          this.emitShake(3.4);
          for (const b of [...this.beggars]) {
            const dx = b.x - ap.x;
            const dz = b.z - ap.z;
            const d = Math.hypot(dx, dz) || 0.01;
            if (d <= 13.5 + b.radius) {
              this.damageBeggar(
                b,
                380 * run.stats.damageMult,
                (dx / d) * 21,
                (dz / d) * 21,
                run,
                true,
                ap.ownerId,
                'pickups'
              );
            }
          }
        }
      }
    }
  }

  private updateFunSurvivalMode(dt: number, run: RunState): void {
    if (this.hostFishSplashCooldown > 0) this.hostFishSplashCooldown = Math.max(0, this.hostFishSplashCooldown - dt);
    const mins = run.elapsedSec / 60;
    const isMobile =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 900);

    const targets: { x: number; z: number }[] = [];
    if (!this.playerDowned) targets.push({ x: this.playerX, z: this.playerZ });
    for (const cp of this.coopPeers.values()) {
      if (!cp.downed) targets.push({ x: cp.x, z: cp.z });
    }
    if (targets.length === 0) targets.push({ x: this.playerX, z: this.playerZ });

    if (this.funBossWaveTimer <= 0 && run.elapsedSec >= (this.funBossWaveIndex + 1) * FUN_BOSS_WAVE_INTERVAL_SEC) {
      this.funBossWaveIndex += 1;
      this.funBossWaveTimer = FUN_BOSS_WAVE_DURATION_SEC;
      this.funBossWaveSpawnTimer = 0.45;
      const spec =
        run.gameMode === 'ghal_pjacir_fish'
          ? getFunBossWaveSpec('ghal_pjacir_fish', this.funBossWaveIndex)
          : getFunBossWaveSpec('ghal_pjacir_buildings', this.funBossWaveIndex);
      this.funBossWaveName = spec.name;
      this.sound.playBossHorn();
      this.emitNetEvent({ kind: 'sfx', sound: 'bossHorn' });
      this.emitShake(0.8);
      this.callbacks.onAnnouncement(`⚠️ BOSS WAVE #${this.funBossWaveIndex}`, spec.name);
    } else if (this.funBossWaveTimer > 0) {
      this.funBossWaveTimer = Math.max(0, this.funBossWaveTimer - dt);
      this.funBossWaveSpawnTimer -= dt;
      if (this.funBossWaveTimer === 0) {
        this.callbacks.onAnnouncement('✅ Boss Wave Survived!', '');
      }
    }

    if (run.gameMode === 'ghal_pjacir_fish') {
      if (!this.funWeatherStarted || run.weatherEvent !== 'fish_rain') {
        this.funWeatherStarted = true;
        run.weatherEvent = 'fish_rain';
        run.weatherTimer = 9999;
        this.effects.setWeatherVisual('fish_rain', run.nightMode);
        this.emitNetEvent({ kind: 'weather', event: 'fish_rain', duration: 9999, isNight: run.nightMode });
        this.callbacks.onWeatherChanged('fish_rain');
      } else {
        run.weatherTimer = 9999;
      }

      const interval = Math.max(0.06, 0.78 * Math.pow(0.76, mins));
      const effInterval = this.funBossWaveTimer > 0 ? interval * 1.35 : interval;
      const volley = Math.min(6, Math.max(1, Math.floor(Math.pow(1.22, mins))));
      const fallDur = Math.max(0.45, 0.92 - mins * 0.045);
      const impactDmg = Math.round(20 + mins * 2.5);
      const splashDmg = 8 + Math.floor(mins * 0.8);
      const fishCap = isMobile ? 42 : 70;
      const bossSpec = getFunBossWaveSpec('ghal_pjacir_fish', Math.max(1, this.funBossWaveIndex));

      this.funHazardTimer -= dt;
      if (this.funHazardTimer <= 0 && this.effects.getFallingFishCount() < fishCap) {
        this.funHazardTimer = effInterval;
        for (let v = 0; v < volley; v++) {
          if (this.effects.getFallingFishCount() >= fishCap) break;
          const anchor = run.rng.pick(targets);
          const tight = v === 0 || run.rng.chance(0.42);
          const spreadX = tight ? 4.8 : 14.5;
          const spreadZ = tight ? 4.2 : 12.5;
          const pos = this.arena.constrainPoint(
            anchor.x + run.rng.range(-spreadX, spreadX),
            anchor.z + run.rng.range(-spreadZ, spreadZ),
            0.8,
            run.zoneIndex
          );
          const onImpact = (fx: number, fz: number): void => {
            if (!this.playerDowned && Math.hypot(this.playerX - fx, this.playerZ - fz) < 1.55) {
              this.damagePlayer(impactDmg, run, false);
              this.emitFloatText(this.playerX, 2.3, this.playerZ, '🐟 BONK!', 'crit');
            }
            for (const cp of this.coopPeers.values()) {
              if (!cp.downed && Math.hypot(cp.x - fx, cp.z - fz) < 1.55) {
                this.damagePeer(cp, impactDmg, false, run.nightMode);
              }
            }
          };
          this.effects.spawnFallingFish(pos.x, pos.z, onImpact, fallDur);
          this.emitNetEvent({ kind: 'fish_drop', x: pos.x, z: pos.z, fallDur });
        }
      }

      if (this.funBossWaveTimer > 0 && this.funBossWaveSpawnTimer <= 0 && this.effects.getFallingFishCount() < fishCap + 6) {
        this.funBossWaveSpawnTimer = bossSpec.spawnInterval;
        for (let bv = 0; bv < bossSpec.volley; bv++) {
          const anchor = run.rng.pick(targets);
          const bx = bv === 0 ? run.rng.range(-3.5, 3.5) : run.rng.range(-10.5, 10.5);
          const bz = bv === 0 ? run.rng.range(-3.2, 3.2) : run.rng.range(-9.5, 9.5);
          const pos = this.arena.constrainPoint(anchor.x + bx, anchor.z + bz, 1.4, run.zoneIndex);
          const onBossImpact = (fx: number, fz: number): void => {
            this.emitShake(0.7);
            if (!this.playerDowned && Math.hypot(this.playerX - fx, this.playerZ - fz) < bossSpec.impactRadius) {
              this.damagePlayer(bossSpec.impactDmg, run, false);
              this.emitFloatText(this.playerX, 2.5, this.playerZ, '🦈 MEGA FISH HIT!', 'crit');
            }
            for (const cp of this.coopPeers.values()) {
              if (!cp.downed && Math.hypot(cp.x - fx, cp.z - fz) < bossSpec.impactRadius) {
                this.damagePeer(cp, bossSpec.impactDmg, false, run.nightMode);
              }
            }
          };
          this.effects.spawnFallingFish(pos.x, pos.z, onBossImpact, bossSpec.fallDur, {
            scale: bossSpec.fishScale,
            isBoss: true,
          });
          this.emitNetEvent({
            kind: 'fish_drop',
            x: pos.x,
            z: pos.z,
            fallDur: bossSpec.fallDur,
            scale: bossSpec.fishScale,
            isBoss: true,
          });
        }
      }

      const activeFish = this.effects.getActiveFlappingFish();
      if (activeFish.length > 0) {
        if (!this.playerDowned && this.hostFishSplashCooldown <= 0) {
          for (const ff of activeFish) {
            if (Math.hypot(this.playerX - ff.x, this.playerZ - ff.z) < ff.radius) {
              this.hostFishSplashCooldown = 0.85;
              this.damagePlayer(ff.isBoss ? bossSpec.splashDmg : splashDmg, run, false);
              this.emitFloatText(this.playerX, 2.2, this.playerZ, ff.isBoss ? '🦈 BIG SPLASH!' : '🐟 SPLASH!', 'crit');
              break;
            }
          }
        }
        for (const cp of this.coopPeers.values()) {
          if (cp.downed || cp.fishSplashCooldown > 0) continue;
          for (const ff of activeFish) {
            if (Math.hypot(cp.x - ff.x, cp.z - ff.z) < ff.radius) {
              cp.fishSplashCooldown = 0.85;
              this.damagePeer(cp, ff.isBoss ? bossSpec.splashDmg : splashDmg, false, run.nightMode);
              break;
            }
          }
        }
      }
      return;
    }

    // Għal pjaċir: Xita tal-Blokki (exponentially escalating falling apartment hazards + Boss Towers)
    const interval = Math.max(0.28, 2.6 * Math.pow(0.8, mins));
    const effInterval = this.funBossWaveTimer > 0 ? interval * 1.65 : interval;
    const volley = Math.min(4, Math.max(1, Math.floor(Math.pow(1.15, mins))));
    const warnDur = Math.max(0.25, 0.65 - mins * 0.04);
    const fallDur = Math.max(0.72, 1.15 - mins * 0.043);
    const scale = 0.56;
    const hitRadius = 5.8;
    const dmg = Math.round(32 + mins * 3.5);
    const aptCap = isMobile ? 10 : 16;

    this.funHazardTimer -= dt;
    if (this.funHazardTimer <= 0 && this.effects.getApartmentCount() < aptCap) {
      this.funHazardTimer = effInterval;
      const placed: { x: number; z: number }[] = [];
      for (let v = 0; v < volley; v++) {
        if (this.effects.getApartmentCount() >= aptCap) break;
        const anchor = run.rng.pick(targets);
        const rx = v === 0 ? run.rng.range(-4.2, 4.2) : run.rng.range(-13.5, 13.5);
        const rz = v === 0 ? run.rng.range(-4.0, 4.0) : run.rng.range(-12.5, 12.5);
        const pos = this.arena.constrainPoint(anchor.x + rx, anchor.z + rz, 1.6, run.zoneIndex);
        if (placed.some((p) => Math.hypot(p.x - pos.x, p.z - pos.z) < 5.5)) continue;
        placed.push(pos);
        this.effects.spawnApartmentDrop(pos.x, pos.z, { scale, warnDur, fallDur });
        this.emitNetEvent({ kind: 'apartment_drop', x: pos.x, z: pos.z, scale, warnDur, fallDur });
        this.pendingApartments.push({
          x: pos.x,
          z: pos.z,
          timer: warnDur + fallDur,
          ownerId: this.hostId,
          damagesPlayers: true,
          radius: hitRadius,
          damage: dmg,
        });
      }
    }

    if (this.funBossWaveTimer > 0 && this.funBossWaveSpawnTimer <= 0 && this.effects.getApartmentCount() < aptCap + 4) {
      const bossSpec = getFunBossWaveSpec('ghal_pjacir_buildings', Math.max(1, this.funBossWaveIndex));
      this.funBossWaveSpawnTimer = bossSpec.spawnInterval;
      const bossPlaced: { x: number; z: number }[] = [];
      for (let bv = 0; bv < bossSpec.volley; bv++) {
        const anchor = run.rng.pick(targets);
        const rx = bv === 0 ? run.rng.range(-3.6, 3.6) : run.rng.range(-11.5, 11.5);
        const rz = bv === 0 ? run.rng.range(-3.6, 3.6) : run.rng.range(-10.5, 10.5);
        const pos = this.arena.constrainPoint(anchor.x + rx, anchor.z + rz, 2.2, run.zoneIndex);
        if (bossPlaced.some((p) => Math.hypot(p.x - pos.x, p.z - pos.z) < 8.5)) continue;
        bossPlaced.push(pos);
        this.effects.spawnApartmentDrop(pos.x, pos.z, {
          scale: bossSpec.buildingScale,
          warnDur: bossSpec.warnDur,
          fallDur: bossSpec.fallDur,
          floors: bossSpec.floors,
          isBoss: true,
        });
        this.emitNetEvent({
          kind: 'apartment_drop',
          x: pos.x,
          z: pos.z,
          scale: bossSpec.buildingScale,
          warnDur: bossSpec.warnDur,
          fallDur: bossSpec.fallDur,
          floors: bossSpec.floors,
          isBoss: true,
        });
        this.pendingApartments.push({
          x: pos.x,
          z: pos.z,
          timer: bossSpec.warnDur + bossSpec.fallDur,
          ownerId: this.hostId,
          damagesPlayers: true,
          radius: bossSpec.hitRadius,
          damage: bossSpec.damage,
          isBoss: true,
        });
      }
    }
  }

  private updateVendorEvent(
    dt: number,
    run: RunState,
    obstacles: readonly ArenaObstacle[]
  ): void {
    if (!this.activeVendor) {
      this.vendorSpawnTimer -= dt;
      if (this.vendorSpawnTimer <= 0 && !this.getActiveBoss()) {
        this.vendorSpawnTimer = 95 + run.rng.range(0, 45);
        for (let tries = 0; tries < 14; tries++) {
          const ang = run.rng.range(0, Math.PI * 2);
          const dist = run.rng.range(9.5, 14.5);
          const clamped = this.arena.constrainPoint(
            this.playerX + Math.cos(ang) * dist,
            this.playerZ + Math.sin(ang) * dist,
            0.9,
            run.zoneIndex
          );
          if (!this.pointHitsObstacle(clamped.x, clamped.z, obstacles)) {
            const mesh = createSunglassesVendorMesh();
            mesh.position.set(clamped.x, 0, clamped.z);
            this.actorGroup.add(mesh);
            this.activeVendor = {
              x: clamped.x,
              z: clamped.z,
              timeLeft: 45,
              speechTimer: 4.5,
              bobPhase: 0,
              mesh,
            };
            this.sound.playLevelUp();
            this.emitNetEvent({ kind: 'sfx', sound: 'levelUp' });
            this.emitBurst(clamped.x, 1.0, clamped.z, 0xffd94a, 18, 6.5);
            this.emitSpeech(clamped.x, 2.35, clamped.z, 'Boss! Sunglasses, special price!', true, 2.6);
            this.callbacks.onAnnouncement('🕶️ Sunglasses Vendor', '');
            break;
          }
        }
      }
      return;
    }

    const v = this.activeVendor;
    v.timeLeft -= dt;
    v.bobPhase += dt * 3.0;
    const body = v.mesh.getObjectByName('vendorBody');
    if (body) {
      body.position.y = Math.sin(v.bobPhase) * 0.06;
      body.rotation.y += dt * 0.45;
    }
    v.speechTimer -= dt;
    if (v.speechTimer <= 0) {
      v.speechTimer = 6.5;
      const lines = [
        'Ray-Ban, Gucci, special price my friend!',
        'Come look boss, good deal!',
        'Best shades in Malta, €10 only!',
        'Boss, you need sunglasses for this sun!',
      ];
      this.emitSpeech(v.x, 2.35, v.z, run.rng.pick(lines), true, 2.2);
    }

    if (v.timeLeft <= 0) {
      this.emitSpeech(v.x, 2.35, v.z, 'Ok boss, see you next time!', false, 2.0);
      this.dismissVendor(false);
      return;
    }

    let touched = !this.playerDowned && Math.hypot(this.playerX - v.x, this.playerZ - v.z) < 2.6;
    if (!touched) {
      for (const p of this.coopPeers.values()) {
        if (!p.downed && Math.hypot(p.x - v.x, p.z - v.z) < 2.6) {
          touched = true;
          break;
        }
      }
    }
    if (touched) {
      this.callbacks.onVendorInteract();
    }
  }

  private createBusBayMarkerMesh(): THREE.Group {
    const g = new THREE.Group();
    const outer = new THREE.Mesh(
      new THREE.RingGeometry(3.25, 3.65, 32),
      new THREE.MeshBasicMaterial({ color: 0x4cc9a7, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
    );
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = 0.05;
    const inner = new THREE.Mesh(
      new THREE.CircleGeometry(3.2, 28),
      new THREE.MeshBasicMaterial({ color: 0xdfaf39, transparent: true, opacity: 0.26, depthWrite: false })
    );
    inner.name = 'bayFill';
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0.04;
    inner.scale.setScalar(0.05);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 3.6, 10),
      new THREE.MeshBasicMaterial({ color: 0xdfaf39, transparent: true, opacity: 0.45 })
    );
    pole.position.y = 1.8;
    g.add(outer, inner, pole);
    return g;
  }

  private updateFlowerSellerEvent(
    dt: number,
    run: RunState,
    obstacles: readonly ArenaObstacle[]
  ): void {
    if (this.coopPeers.size === 0) {
      if (this.activeFlowerSeller) {
        this.dismissFlowerSeller(false);
      }
      return;
    }

    if (!this.activeFlowerSeller) {
      this.flowerSellerSpawnTimer -= dt;
      if (this.flowerSellerSpawnTimer <= 0 && !this.getActiveBoss()) {
        this.flowerSellerSpawnTimer = 95 + run.rng.range(0, 40);
        for (let tries = 0; tries < 14; tries++) {
          const ang = run.rng.range(0, Math.PI * 2);
          const dist = run.rng.range(9.5, 14.5);
          const clamped = this.arena.constrainPoint(
            this.playerX + Math.cos(ang) * dist,
            this.playerZ + Math.sin(ang) * dist,
            1.4,
            run.zoneIndex
          );
          if (!this.pointHitsObstacle(clamped.x, clamped.z, obstacles)) {
            const mesh = createFlowerSellerMesh();
            mesh.position.set(clamped.x, 0, clamped.z);
            this.actorGroup.add(mesh);
            this.activeFlowerSeller = {
              x: clamped.x,
              z: clamped.z,
              timeLeft: 48,
              speechTimer: 3.2,
              bobPhase: 0,
              mesh,
            };
            this.sound.playLevelUp();
            this.emitNetEvent({ kind: 'sfx', sound: 'levelUp' });
            this.emitNetEvent({ kind: 'flower_seller_spawn', x: clamped.x, z: clamped.z });
            this.emitBurst(clamped.x, 1.1, clamped.z, 0xe63956, 18, 6.5);
            this.emitSpeech(clamped.x, 2.6, clamped.z, 'Rose for your lady, boss? Special price!', true, 2.8);
            this.callbacks.onAnnouncement('🌹 FLOWER SELLER', 'Buy a rose to bless the entire party!');
            break;
          }
        }
      }
      return;
    }

    const fs = this.activeFlowerSeller;
    fs.timeLeft -= dt;
    fs.bobPhase += dt * 2.6;
    const body = fs.mesh.getObjectByName('flowerSellerBody');
    if (body) {
      body.position.y = Math.sin(fs.bobPhase) * 0.05;
      body.rotation.y += dt * 0.38;
    }
    fs.speechTimer -= dt;
    if (fs.speechTimer <= 0) {
      fs.speechTimer = 6.2;
      const lines = [
        'One rose for good luck, boss!',
        'Make your friends smile — buy a flower!',
        'Fresh red roses from Paceville, my friend!',
        'Expensive, yes — but worth every euro!',
      ];
      this.emitSpeech(fs.x, 2.6, fs.z, run.rng.pick(lines), true, 2.2);
    }

    if (fs.timeLeft <= 0) {
      this.emitSpeech(fs.x, 2.5, fs.z, 'Buona sera boss, another time!', false, 2.0);
      this.dismissFlowerSeller(false);
      return;
    }

    let touched = !this.playerDowned && Math.hypot(this.playerX - fs.x, this.playerZ - fs.z) < 2.6;
    if (!touched) {
      for (const p of this.coopPeers.values()) {
        if (!p.downed && Math.hypot(p.x - fs.x, p.z - fs.z) < 2.6) {
          touched = true;
          break;
        }
      }
    }
    if (touched) {
      this.callbacks.onFlowerSellerInteract?.();
    }
  }

  private updateTmCheckpointEvent(
    dt: number,
    run: RunState,
    obstacles: readonly ArenaObstacle[]
  ): void {
    if (!this.activeTmCheckpoint) {
      this.tmCheckpointTimer -= dt;
      if (this.tmCheckpointTimer <= 0 && !this.getActiveBoss()) {
        this.tmCheckpointTimer = 115 + run.rng.range(0, 45);
        for (let tries = 0; tries < 14; tries++) {
          const ang = run.rng.range(0, Math.PI * 2);
          const dist = run.rng.range(10, 15);
          const clamped = this.arena.constrainPoint(
            this.playerX + Math.cos(ang) * dist,
            this.playerZ + Math.sin(ang) * dist,
            1.4,
            run.zoneIndex
          );
          if (!this.pointHitsObstacle(clamped.x, clamped.z, obstacles)) {
            const mesh = createTmBoothMesh();
            mesh.position.set(clamped.x, 0, clamped.z);
            this.actorGroup.add(mesh);
            this.activeTmCheckpoint = {
              x: clamped.x,
              z: clamped.z,
              timeLeft: 44,
              speechTimer: 3.0,
              pulsePhase: 0,
              mesh,
            };
            this.sound.playBossHorn();
            this.emitBurst(clamped.x, 1.2, clamped.z, 0x317c9c, 18, 7.0);
            this.emitSpeech(clamped.x, 2.7, clamped.z, '🚧 TM Checkpoint! Contraband deals!', true, 2.8);
            this.callbacks.onAnnouncement('🚧 TM CONTRABAND CHECKPOINT', 'Step in to trade a curse for power!');
            break;
          }
        }
      }
      return;
    }

    const tm = this.activeTmCheckpoint;
    tm.timeLeft -= dt;
    tm.pulsePhase += dt * 4.2;
    const beacon = tm.mesh.getObjectByName('tmBeacon');
    if (beacon) {
      const s = 0.85 + Math.sin(tm.pulsePhase) * 0.25;
      beacon.scale.setScalar(s);
    }
    tm.speechTimer -= dt;
    if (tm.speechTimer <= 0) {
      tm.speechTimer = 6.5;
      this.emitSpeech(tm.x, 2.7, tm.z, 'Licence & logbook? Sign a TM deal!', true, 2.1);
    }
    if (tm.timeLeft <= 0) {
      this.dismissTmCheckpoint(false);
      return;
    }

    let touched = !this.playerDowned && Math.hypot(this.playerX - tm.x, this.playerZ - tm.z) < 2.6;
    if (!touched) {
      for (const p of this.coopPeers.values()) {
        if (!p.downed && Math.hypot(p.x - tm.x, p.z - tm.z) < 2.6) {
          touched = true;
          break;
        }
      }
    }
    if (touched) {
      this.callbacks.onTmCheckpointInteract?.();
    }
  }

  private updateMiniObjective(
    dt: number,
    run: RunState,
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
    obstacles: readonly ArenaObstacle[]
  ): void {
    if (!this.activeObjective) {
      this.nextObjectiveTimer -= dt;
      if (this.nextObjectiveTimer <= 0 && !this.getActiveBoss()) {
        this.nextObjectiveTimer = 72 + run.rng.range(0, 26);
        const kind: MiniObjectiveKind = run.rng.chance(0.55) ? 'hold_bus_stop' : 'catch_inspector';
        for (let tries = 0; tries < 14; tries++) {
          const ang = run.rng.range(0, Math.PI * 2);
          const dist = run.rng.range(10, 16);
          const clamped = this.arena.constrainPoint(
            this.playerX + Math.cos(ang) * dist,
            this.playerZ + Math.sin(ang) * dist,
            2.0,
            run.zoneIndex
          );
          if (!this.pointHitsObstacle(clamped.x, clamped.z, obstacles)) {
            if (kind === 'hold_bus_stop') {
              const marker = this.createBusBayMarkerMesh();
              marker.position.set(clamped.x, 0, clamped.z);
              this.actorGroup.add(marker);
              this.activeObjective = {
                kind,
                x: clamped.x,
                z: clamped.z,
                timeLeft: 42,
                duration: 10,
                progress: 0,
                marker,
              };
              this.callbacks.onAnnouncement('🚌 TAL-LINJA DELAY!', 'Hold the glowing bus bay for 10s!');
            } else {
              const b = this.spawnBeggar('tm_officer', clamped.x, clamped.z, run);
              b.hp = Math.round(b.hp * 2.4);
              b.maxHp = b.hp;
              b.speed *= 1.32;
              b.visual.root.scale.setScalar(1.22);
              const goldRing = new THREE.Mesh(
                new THREE.RingGeometry(0.8, 1.15, 22),
                new THREE.MeshBasicMaterial({ color: 0xffd94a, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
              );
              goldRing.rotation.x = -Math.PI / 2;
              goldRing.position.y = 0.07;
              b.visual.root.add(goldRing);
              this.activeObjective = {
                kind,
                x: b.x,
                z: b.z,
                timeLeft: 45,
                duration: 45,
                progress: 0,
                targetBeggarId: b.id,
              };
              this.emitSpeech(b.x, b.y + enemyLabelHeight(b.visual), b.z, 'Tickets please! Catch me if you can!', false, 2.8);
              this.callbacks.onAnnouncement('🎟️ ROGUE INSPECTOR!', 'Defeat the gold-ringed Inspector before he escapes!');
            }
            break;
          }
        }
      }
      return;
    }

    const obj = this.activeObjective;
    obj.timeLeft -= dt;
    if (obj.kind === 'hold_bus_stop') {
      let holding = !this.playerDowned && Math.hypot(this.playerX - obj.x, this.playerZ - obj.z) <= 3.65;
      if (!holding) {
        for (const p of this.coopPeers.values()) {
          if (!p.downed && Math.hypot(p.x - obj.x, p.z - obj.z) <= 3.65) {
            holding = true;
            break;
          }
        }
      }
      if (holding) {
        obj.progress = Math.min(1, obj.progress + dt / obj.duration);
      } else {
        obj.progress = Math.max(0, obj.progress - dt * 0.12);
      }
      const fill = obj.marker?.getObjectByName('bayFill');
      if (fill) {
        fill.scale.setScalar(Math.max(0.05, obj.progress));
      }
      if (obj.progress >= 1) {
        const rx = obj.x;
        const rz = obj.z;
        this.clearActiveObjective();
        this.sound.playLevelUp();
        this.emitShockDome(rx, rz, 0x4cc9a7, 7.0, 0.45);
        this.emitBurst(rx, 1.0, rz, 0xdfaf39, 24, 8.0);
        this.effects.spawnPickup('boss_chest', rx, rz, 1, 0);
        for (let k = 0; k < 4; k++) {
          const ang = (k / 4) * Math.PI * 2;
          const pt = this.arena.constrainPoint(rx + Math.cos(ang) * 1.4, rz + Math.sin(ang) * 1.4, 0.5, run.zoneIndex);
          this.effects.spawnPickup('euro', pt.x, pt.z, 2, 0);
        }
        this.effects.spawnPickup('ingredient', rx - 1.1, rz, 2, 0);
        run.heal(15);
        this.emitFloatText(rx, 2.5, rz, '🚌 BAY SECURED!', 'euro');
        this.callbacks.onMiniObjectiveCompleted?.('hold_bus_stop');
        return;
      }
    } else if (obj.kind === 'catch_inspector' && obj.targetBeggarId !== undefined) {
      const target = this.beggars.find((b) => b.id === obj.targetBeggarId);
      if (target) {
        obj.x = target.x;
        obj.z = target.z;
        obj.progress = 1 - Math.max(0, target.hp) / Math.max(1, target.maxHp);
      }
    }

    if (obj.timeLeft <= 0) {
      if (obj.kind === 'catch_inspector' && obj.targetBeggarId !== undefined) {
        const idx = this.beggars.findIndex((b) => b.id === obj.targetBeggarId);
        if (idx >= 0) {
          const escaped = this.beggars[idx];
          this.emitBurst(escaped.x, 1.0, escaped.z, 0xffd94a, 12, 5.0);
          this.actorGroup.remove(escaped.visual.root);
          disposeCharacterVisual(escaped.visual);
          this.beggars.splice(idx, 1);
        }
      }
      this.clearActiveObjective();
      this.callbacks.onAnnouncement('🚌 Bus Left Early', 'Mini-objective expired.');
      void bounds;
    }
  }

  private updateOzSofraEvent(
    dt: number,
    run: RunState,
    obstacles: readonly ArenaObstacle[]
  ): void {
    if (!this.activeOzSofra) {
      this.ozSofraSpawnTimer -= dt;
      if (this.ozSofraSpawnTimer <= 0 && !this.getActiveBoss()) {
        this.ozSofraSpawnTimer = 105 + run.rng.range(0, 45);
        for (let tries = 0; tries < 14; tries++) {
          const ang = run.rng.range(0, Math.PI * 2);
          const dist = run.rng.range(9.5, 14.5);
          const clamped = this.arena.constrainPoint(
            this.playerX + Math.cos(ang) * dist,
            this.playerZ + Math.sin(ang) * dist,
            1.4,
            run.zoneIndex
          );
          if (!this.pointHitsObstacle(clamped.x, clamped.z, obstacles)) {
            const mesh = createOzSofraStallMesh();
            mesh.position.set(clamped.x, 0, clamped.z);
            this.actorGroup.add(mesh);
            this.activeOzSofra = {
              x: clamped.x,
              z: clamped.z,
              timeLeft: 48,
              speechTimer: 3.5,
              spinPhase: 0,
              mesh,
            };
            this.sound.playLevelUp();
            this.emitNetEvent({ kind: 'sfx', sound: 'levelUp' });
            this.emitNetEvent({ kind: 'oz_sofra_spawn', x: clamped.x, z: clamped.z });
            this.emitBurst(clamped.x, 1.2, clamped.z, 0xd94f45, 22, 7.5);
            this.emitSpeech(clamped.x, 2.7, clamped.z, 'Boss! Oz Sofra Kebab — extra spicy?', true, 2.8);
            this.callbacks.onAnnouncement('🥙 OZ SOFRA', '');
            break;
          }
        }
      }
      return;
    }

    const oz = this.activeOzSofra;
    oz.timeLeft -= dt;
    oz.spinPhase += dt * 1.8;
    const spit = oz.mesh.getObjectByName('donerSpit');
    if (spit) {
      spit.rotation.y = oz.spinPhase;
    }
    oz.speechTimer -= dt;
    if (oz.speechTimer <= 0) {
      oz.speechTimer = 6.2;
      const lines = [
        'Oz Sofra open! Mix doner, extra garlic sauce!',
        'Boss, you hungry? Double meat deal today!',
        'Hot Lahmacun & Baklava — special power!',
        'Strong kebab, strong commuter — come choose!',
      ];
      this.emitSpeech(oz.x, 2.7, oz.z, run.rng.pick(lines), true, 2.2);
    }

    if (oz.timeLeft <= 0) {
      this.emitSpeech(oz.x, 2.6, oz.z, 'Grill closing now boss, see you!', false, 2.0);
      this.dismissOzSofra(false);
      return;
    }

    let touched = !this.playerDowned && Math.hypot(this.playerX - oz.x, this.playerZ - oz.z) < 2.7;
    if (!touched) {
      for (const p of this.coopPeers.values()) {
        if (!p.downed && Math.hypot(p.x - oz.x, p.z - oz.z) < 2.7) {
          touched = true;
          break;
        }
      }
    }
    if (touched) {
      this.callbacks.onOzSofraInteract();
    }
  }

  private updateRandomEvents(dt: number, run: RunState): void {
    if (this.hostFishSplashCooldown > 0) this.hostFishSplashCooldown = Math.max(0, this.hostFishSplashCooldown - dt);
    if (run.endlessEscalations.includes('permanent_fish_rain') && run.weatherEvent !== 'fish_rain') {
      run.weatherEvent = 'fish_rain';
      run.weatherTimer = 20;
      this.fishDropTimer = 0.65;
      this.effects.setWeatherVisual('fish_rain', run.nightMode);
      this.emitNetEvent({ kind: 'weather', event: 'fish_rain', duration: 20, isNight: run.nightMode });
      this.callbacks.onWeatherChanged('fish_rain');
    }
    if (run.weatherEvent !== 'none') {
      run.weatherTimer = Math.max(0, run.weatherTimer - dt);
      if (run.weatherEvent === 'fish_rain') {
        this.fishDropTimer -= dt;
        if (this.fishDropTimer <= 0) {
          this.fishDropTimer = 0.55;
          const targets = [{ x: this.playerX, z: this.playerZ }];
          for (const cp of this.coopPeers.values()) {
            if (!cp.downed) targets.push({ x: cp.x, z: cp.z });
          }
          const anchor = run.rng.pick(targets);
          const pos = this.arena.constrainPoint(
            anchor.x + run.rng.range(-12.5, 12.5),
            anchor.z + run.rng.range(-10.5, 10.5),
            0.8,
            run.zoneIndex
          );
          const onImpact = (fx: number, fz: number): void => {
            if (!this.playerDowned && Math.hypot(this.playerX - fx, this.playerZ - fz) < 1.55) {
              this.damagePlayer(24, run);
              this.emitFloatText(this.playerX, 2.5, this.playerZ, '🐟 LAMPPUKA HIT!', 'crit');
            }
            for (const cp of this.coopPeers.values()) {
              if (!cp.downed && Math.hypot(cp.x - fx, cp.z - fz) < 1.55) {
                this.damagePeer(cp, 24, false, run.nightMode);
              }
            }
            for (const b of [...this.beggars]) {
              const dx = b.x - fx;
              const dz = b.z - fz;
              const d = Math.hypot(dx, dz) || 0.01;
              if (d <= 2.4 + b.radius) {
                this.damageBeggar(b, 32 * run.stats.damageMult, (dx / d) * 10, (dz / d) * 10, run, false, this.hostId, 'pickups');
              }
            }
          };
          this.effects.spawnFallingFish(pos.x, pos.z, onImpact);
          this.emitNetEvent({ kind: 'fish_drop', x: pos.x, z: pos.z });
        }
        // Flapping fish on the floor deal splash damage for a few seconds
        const activeFish = this.effects.getActiveFlappingFish();
        if (activeFish.length > 0) {
          if (!this.playerDowned && this.hostFishSplashCooldown <= 0) {
            for (const ff of activeFish) {
              if (Math.hypot(this.playerX - ff.x, this.playerZ - ff.z) < 1.35) {
                this.hostFishSplashCooldown = 0.85;
                this.damagePlayer(8, run, true);
                this.emitFloatText(this.playerX, 2.2, this.playerZ, '🐟 SPLASH!', 'crit');
                break;
              }
            }
          }
          for (const cp of this.coopPeers.values()) {
            if (cp.downed || cp.fishSplashCooldown > 0) continue;
            for (const ff of activeFish) {
              if (Math.hypot(cp.x - ff.x, cp.z - ff.z) < 1.35) {
                cp.fishSplashCooldown = 0.85;
                this.damagePeer(cp, 8, true, run.nightMode);
                break;
              }
            }
          }
        }
      }
      if (run.weatherTimer <= 0) {
        if (run.endlessEscalations.includes('permanent_fish_rain')) {
          run.weatherEvent = 'fish_rain';
          run.weatherTimer = 20;
          return;
        }
        if (run.weatherEvent === 'fish_rain') {
          run.fishStormsSurvivedInRun += 1;
        }
        run.weatherEvent = 'none';
        run.recalculateStats(false);
        this.effects.setWeatherVisual('none', run.nightMode);
        this.emitNetEvent({ kind: 'weather', event: 'none', duration: 0, isNight: run.nightMode });
        this.callbacks.onWeatherChanged('none');
        this.callbacks.onAnnouncement('☀️ Skies Cleared', '');
      }
      return;
    }

    this.nextRandomEventTimer -= dt;
    if (this.nextRandomEventTimer <= 0 && !this.getActiveBoss()) {
      const kind: WeatherEventKind = this.eventRotationIndex % 2 === 0 ? 'fish_rain' : 'powercut';
      this.eventRotationIndex += 1;
      run.weatherEvent = kind;
      run.weatherTimer = kind === 'fish_rain' ? 60 : 28;
      this.fishDropTimer = 0.7;
      this.nextRandomEventTimer = 78 + run.rng.range(0, 22);
      run.recalculateStats(false);
      this.effects.setWeatherVisual(kind, run.nightMode);
      this.emitNetEvent({ kind: 'weather', event: kind, duration: run.weatherTimer, isNight: run.nightMode });
      this.callbacks.onWeatherChanged(kind);
      if (kind === 'fish_rain') {
        this.callbacks.onPickupBanner('🌧️🐟 XITA TAL-ĦUT', '', 'weather');
        this.callbacks.onAnnouncement('🌧️🐟 XITA TAL-ĦUT', '');
      } else if (run.nightMode) {
        this.callbacks.onPickupBanner('⚡🌑 ENEMALTA BLACKOUT', '', 'weather');
        this.callbacks.onAnnouncement('⚡🌑 ENEMALTA BLACKOUT', '');
      } else {
        this.callbacks.onPickupBanner('⚡☀️ ENEMALTA POWERCUT', '', 'weather');
        this.callbacks.onAnnouncement('⚡☀️ ENEMALTA POWERCUT', '');
      }
    }
  }

  private updateCoopPeers(
    dt: number,
    run: RunState,
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
    obstacles: readonly ArenaObstacle[]
  ): void {
    for (const p of this.coopPeers.values()) {
      if (p.dashCooldownTimer > 0) p.dashCooldownTimer = Math.max(0, p.dashCooldownTimer - dt);
      if (p.activeSkillCooldown > 0) p.activeSkillCooldown = Math.max(0, p.activeSkillCooldown - dt);
      if (p.hitInvuln > 0) p.hitInvuln = Math.max(0, p.hitInvuln - dt);
      if (p.cigSpeedTimer > 0) p.cigSpeedTimer = Math.max(0, p.cigSpeedTimer - dt);
      if (p.skateSpeedTimer > 0) p.skateSpeedTimer = Math.max(0, p.skateSpeedTimer - dt);
      p.monster.tick(dt);
      if (p.scooterSpeedTimer > 0) p.scooterSpeedTimer = Math.max(0, p.scooterSpeedTimer - dt);
      if (p.fishSplashCooldown > 0) p.fishSplashCooldown = Math.max(0, p.fishSplashCooldown - dt);

      if (!p.downed) {
        if (p.hpRegen > 0 && p.hp < p.maxHp) {
          p.regenAccum += dt * p.hpRegen;
          if (p.regenAccum >= 1) {
            const healAmt = Math.floor(p.regenAccum);
            p.regenAccum -= healAmt;
            p.hp = Math.min(p.maxHp, p.hp + healAmt);
          }
        }
        if (p.input.dash && p.dashCooldownTimer <= 0 && p.dashTimeLeft <= 0) {
          let dx = p.input.mx;
          let dz = p.input.mz;
          const len = Math.hypot(dx, dz);
          if (len < 0.05) {
            dx = Math.sin(p.facingAngle);
            dz = Math.cos(p.facingAngle);
          } else {
            dx /= len;
            dz /= len;
          }
          p.dashDirX = dx;
          p.dashDirZ = dz;
          p.dashTimeLeft = 0.22;
          p.hitInvuln = Math.max(p.hitInvuln, 0.34);
          p.dashCooldownTimer = run.stats.dashCooldown * p.dashCdMult;
          this.emitBurst(p.x, 0.4, p.z, 0xfff0c2, 8, 4.5);
        }
        p.input.dash = false;

        if (p.input.skill && p.activeSkillCooldown <= 0) {
          const cls = STUDENT_CLASSES[p.classId];
          p.activeSkillCooldown = cls.activeCooldown * p.cooldownMult;
          this.executeClassSkill(p.classId, p.x, p.z, p.facingAngle, p.damageMult, run, false, p);
        }
        p.input.skill = false;

        let pHazardSlow = 1.0;
        for (const h of this.effects.hazardZones) {
          if (h.fromPlayer) continue;
          if (Math.abs(p.y - (h.y ?? 0)) > 1.85) continue;
          if (Math.hypot(p.x - h.x, p.z - h.z) <= h.radius) {
            pHazardSlow = Math.min(pHazardSlow, h.slowFactor);
            p.hazardDmgAccum += dt * h.dps;
          }
        }
        if (p.hazardDmgAccum >= 4) {
          const dmg = Math.floor(p.hazardDmgAccum);
          p.hazardDmgAccum -= dmg;
          this.damagePeer(p, dmg, true, run.nightMode);
        }

        const pWheeled = p.scooterSpeedTimer > 0 ? 0.85 : p.skateSpeedTimer > 0 ? 0.55 : 0;
        const pSpeedMult = 1 + (p.cigSpeedTimer > 0 ? 0.22 : 0) + pWheeled;
        let vx = 0;
        let vz = 0;
        if (p.dashTimeLeft > 0) {
          p.dashTimeLeft -= dt;
          vx = p.dashDirX * p.speed * pSpeedMult * 2.75;
          vz = p.dashDirZ * p.speed * pSpeedMult * 2.75;
        } else {
          const mLen = Math.hypot(p.input.mx, p.input.mz);
          if (mLen > 0.01) {
            vx = (p.input.mx / mLen) * p.speed * pSpeedMult * pHazardSlow;
            vz = (p.input.mz / mLen) * p.speed * pSpeedMult * pHazardSlow;
          }
        }

        const resolved = this.resolveCollisions(p.x + vx * dt, p.z + vz * dt, 0.56, bounds, obstacles, p.x, p.z, p.y);
        p.x = resolved.x;
        p.y = resolved.y;
        p.z = resolved.z;
        p.vx = vx;
        p.vz = vz;
        p.moving = Math.hypot(vx, vz) > 0.25;
        if (p.moving) p.walkPhase += dt * (p.dashTimeLeft > 0 ? 22 : 12);
        else p.walkPhase = 0;

        const nearest = this.findNearestBeggar(p.x, p.z);
        const targetAng = nearest
          ? Math.atan2(nearest.x - p.x, nearest.z - p.z)
          : Math.atan2(p.input.aimX - p.x, p.input.aimZ - p.z);
        const angDiff = Math.atan2(Math.sin(targetAng - p.facingAngle), Math.cos(targetAng - p.facingAngle));
        p.facingAngle += angDiff * Math.min(1, dt * 14);

        // Fire peer's weapons
        if (!isFunSurvivalMode(run.gameMode) && p.input.firing) {
          this.fireWeaponSet(dt * p.monster.speed, p.weapons, p.weaponTimers, p.x, p.z, p.facingAngle, p.damageMult, p.cooldownMult, run, false, p.id, p.y);
        }
      } else {
        p.input.dash = false;
        p.input.skill = false;
        p.moving = false;
      }

      const pScooting = !p.downed && p.scooterSpeedTimer > 0;
      const pSkating = !p.downed && !pScooting && p.skateSpeedTimer > 0;
      const pSmoking = !p.downed && p.cigSpeedTimer > 0;
      this.animateCharacter(
        p.visual,
        p.walkPhase,
        p.facingAngle,
        p.hitInvuln > 0 && Math.floor(p.hitInvuln * 20) % 2 === 0,
        p.downed,
        { scooting: pScooting, skating: pSkating, smoking: pSmoking, moving: p.moving, timeSec: this.animClock, dt }
      );
      if (pSmoking) {
        p.smokePuffTimer -= dt;
        if (p.smokePuffTimer <= 0) {
          p.smokePuffTimer = 0.24;
          this.effects.spawnBurst(p.x + Math.sin(p.facingAngle) * 0.38, p.y + 1.56, p.z + Math.cos(p.facingAngle) * 0.38, 0xd9e0e6, 2, 1.3, true);
        }
      }
      if ((pSkating || pScooting) && p.moving) {
        p.skateTrailTimer -= dt;
        if (p.skateTrailTimer <= 0) {
          p.skateTrailTimer = 0.09;
          this.effects.spawnBurst(p.x, p.y + 0.14, p.z, pScooting ? 0x39ff88 : 0x57d4ff, 2, 2.2, true);
        }
      }
      p.visual.root.position.set(p.x, p.y, p.z);
      if (p.visual.aimIndicator) {
        p.visual.aimIndicator.visible = !p.downed;
        p.visual.aimIndicator.rotation.y = p.facingAngle;
      }
      if (p.flashlightGroup) {
        p.flashlightGroup.visible = run.nightMode && !p.downed;
        p.flashlightGroup.rotation.y = p.facingAngle;
      }
      p.reviveRing.visible = p.downed;
    }
  }

  private updateRevives(dt: number, run: RunState): void {
    if (this.coopPeers.size === 0) return;

    const standing: { x: number; z: number }[] = [];
    if (!this.playerDowned) standing.push({ x: this.playerX, z: this.playerZ });
    for (const p of this.coopPeers.values()) {
      if (!p.downed) standing.push({ x: p.x, z: p.z });
    }

    if (this.playerDowned) {
      const helper = standing.some((s) => Math.hypot(s.x - this.playerX, s.z - this.playerZ) <= 2.7);
      if (helper) {
        this.playerReviveProgress = Math.min(1, this.playerReviveProgress + dt / 3.0);
        if (this.playerReviveProgress >= 1) {
          this.playerDowned = false;
          this.playerReviveProgress = 0;
          run.stats.hp = Math.round(run.stats.maxHp * 0.45);
          this.playerHitInvuln = 2.5;
          this.sound.playLevelUp();
          this.emitShockDome(this.playerX, this.playerZ, 0x3ef29b, 7.5, 0.48);
          this.emitRing(this.playerX, this.playerZ, 0xffd94a, 0.8, 7.6, 0.42);
          for (const b of [...this.beggars]) {
            const dx = b.x - this.playerX;
            const dz = b.z - this.playerZ;
            const d = Math.hypot(dx, dz) || 0.01;
            if (d <= 7.5) {
              this.damageBeggar(b, 45 * run.stats.damageMult, (dx / d) * 18, (dz / d) * 18, run, true, this.hostId, 'pickups');
            }
          }
          run.festaFeverTimer = Math.max(run.festaFeverTimer, 5.0);
          run.recalculateStats(false);
          this.emitFloatText(this.playerX, 2.7, this.playerZ, '⚡ REVIVE OVERCHARGE!', 'heal');
          this.emitSpeech(this.playerX, 2.3, this.playerZ, 'Grazzi ħi, it-82 ġejja!', true, 2.0);
        }
      } else {
        this.playerReviveProgress = Math.max(0, this.playerReviveProgress - dt * 0.25);
      }
    }

    for (const p of this.coopPeers.values()) {
      if (!p.downed) continue;
      const helper = standing.some((s) => Math.hypot(s.x - p.x, s.z - p.z) <= 2.7);
      if (helper) {
        p.reviveProgress = Math.min(1, p.reviveProgress + dt / 3.0);
        if (p.reviveProgress >= 1) {
          p.downed = false;
          p.reviveProgress = 0;
          p.hp = Math.round(p.maxHp * 0.45);
          p.hitInvuln = 2.5;
          this.sound.playLevelUp();
          this.emitShockDome(p.x, p.z, 0x3ef29b, 7.5, 0.48);
          this.emitRing(p.x, p.z, 0xffd94a, 0.8, 7.6, 0.42);
          for (const b of [...this.beggars]) {
            const dx = b.x - p.x;
            const dz = b.z - p.z;
            const d = Math.hypot(dx, dz) || 0.01;
            if (d <= 7.5) {
              this.damageBeggar(b, 45 * run.stats.damageMult, (dx / d) * 18, (dz / d) * 18, run, true, p.id, 'pickups');
            }
          }
          run.festaFeverTimer = Math.max(run.festaFeverTimer, 5.0);
          run.recalculateStats(false);
          this.emitFloatText(p.x, 2.7, p.z, '⚡ REVIVE OVERCHARGE!', 'heal');
          this.emitSpeech(p.x, 2.3, p.z, 'Grazzi ħi, nimxu!', true, 2.0);
        }
      } else {
        p.reviveProgress = Math.max(0, p.reviveProgress - dt * 0.25);
      }
    }
  }

  private getNearestStandingStudent(
    x: number,
    z: number
  ): { kind: 'host' | 'peer'; peer?: CoopPeerState; x: number; y: number; z: number } {
    let bestX = this.playerX;
    let bestY = this.playerY;
    let bestZ = this.playerZ;
    let bestD2 = this.playerDowned ? Infinity : (x - this.playerX) ** 2 + (z - this.playerZ) ** 2;
    let bestKind: 'host' | 'peer' = 'host';
    let bestPeer: CoopPeerState | undefined;

    for (const p of this.coopPeers.values()) {
      if (p.downed) continue;
      const d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestX = p.x;
        bestY = p.y;
        bestZ = p.z;
        bestKind = 'peer';
        bestPeer = p;
      }
    }
    return { kind: bestKind, peer: bestPeer, x: bestX, y: bestY, z: bestZ };
  }

  private findNearestBeggar(x: number, z: number, excludeIds?: Set<number>): BeggarEntity | null {
    let best: BeggarEntity | null = null;
    let bestD2 = Infinity;
    for (const b of this.beggars) {
      if (excludeIds?.has(b.id)) continue;
      const d2 = (b.x - x) ** 2 + (b.z - z) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = b;
      }
    }
    return best;
  }

  private updateWeapons(dt: number, run: RunState): void {
    this.fireWeaponSet(
      dt * run.monster.speed,
      run.weapons,
      this.weaponTimers,
      this.playerX,
      this.playerZ,
      this.playerFacingAngle,
      run.stats.damageMult,
      run.stats.cooldownMult,
      run,
      true,
      this.hostId,
      this.playerY
    );
  }

  private fireWeaponSet(
    dt: number,
    weapons: Map<WeaponId, number>,
    timers: Map<WeaponId, number>,
    ox: number,
    oz: number,
    facingAngle: number,
    damageMult: number,
    cooldownMult: number,
    run: RunState,
    allowEvos = false,
    ownerId = this.hostId,
    oy = 0
  ): void {
    for (const [wId, lv] of weapons.entries()) {
      if (wId === 'tallinja_orbit') continue;

      const def = WEAPONS[wId];
      const spec = def.levels[Math.min(lv - 1, def.levels.length - 1)];
      const timer = (timers.get(wId) ?? 0) - dt;
      if (timer > 0) {
        timers.set(wId, timer);
        continue;
      }

      const evoBrush = allowEvos && wId === 'brush_off' && run.hasEvolution('total_ghost_mode');
      const evoKinnie = allowEvos && wId === 'kinnie_spray' && run.hasEvolution('festa_sugar_rush');
      const evoCoin = allowEvos && wId === 'coin_toss' && run.hasEvolution('golden_euro_rain');
      const evoBat = allowEvos && wId === 'baseball_bat' && run.hasEvolution('grand_slam');
      const evoSling = allowEvos && wId === 'slingshot' && run.hasEvolution('railgun_slingshot');
      const evoFlask = allowEvos && wId === 'lab_flask' && run.hasEvolution('valletta_lab_spill');
      const evoHook = allowEvos && wId === 'maritime_hook' && run.hasEvolution('harbour_anchor');
      const evoHoe = allowEvos && wId === 'hoe' && run.hasEvolution('golden_harvest');
      const evoFirework = allowEvos && wId === 'festa_petard' && run.hasEvolution('grand_festa_finale');
      const evoPear = allowEvos && wId === 'prickly_pear' && run.hasEvolution('honey_thorn_storm');

      const hasEvo =
        evoBrush || evoKinnie || evoCoin || evoBat || evoSling || evoFlask || evoHook || evoHoe || evoFirework || evoPear;
      const cdScale = hasEvo ? 0.72 : 1.0;
      timers.set(wId, spec.cooldown * cooldownMult * cdScale);

      // Campus Tech 3pc / 4pc Set Bonus: Chain lightning every 8th weapon volley
      if (ownerId === this.hostId && run.activeSetCounts.campus_tech >= 3) {
        this.attackFireCount += 1;
        const hasCap = run.activeSetCounts.campus_tech >= 4;
        if (this.attackFireCount % 8 === 0 && this.beggars.length > 0) {
          const targets = this.beggars
            .filter((b) => Math.hypot(b.x - ox, b.z - oz) <= 13.5)
            .sort((a, b) => Math.hypot(a.x - ox, a.z - oz) - Math.hypot(b.x - ox, b.z - oz))
            .slice(0, hasCap ? 6 : 4);
          if (targets.length > 0) {
            const pts = [{ x: ox, z: oz }, ...targets.map((t) => ({ x: t.x, z: t.z }))];
            this.effects.spawnChainLightning(pts);
            this.emitNetEvent({ kind: 'chain_lightning', points: pts });
            for (const tb of targets) {
              if (hasCap) tb.slowTimer = Math.max(tb.slowTimer, 2.0);
              this.damageBeggar(tb, (hasCap ? 32 : 24) * run.stats.damageMult, 0, 0, run, true, ownerId, 'set_campus_tech');
            }
          }
        }
      }

      const wpnRarityMult = allowEvos ? run.getWeaponEffectiveMult(wId) : 1.0;
      const dmg = spec.damage * damageMult * wpnRarityMult * (hasEvo ? 1.38 : 1);
      const areaScale = spec.areaScale * run.stats.areaMult * (hasEvo ? 1.25 : 1);
      const projSpeedMult = run.stats.projSpeedMult;
      const bonusPierce = run.stats.bonusPierce;

      if (wId === 'hoe') {
        this.sound.playBackpackSwing();
        const radius = spec.range * areaScale;
        const slashColor = evoHoe ? 0xffd147 : 0x8de052;
        this.emitSlash(ox, oz, facingAngle, radius, slashColor, evoHoe ? Math.PI * 1.9 : 2.5, 0.25);
        this.emitRing(ox, oz, slashColor, 0.65, radius * 0.9, 0.24);
        if (evoHoe) {
          const px = ox + Math.sin(facingAngle) * 2.4;
          const pz = oz + Math.cos(facingAngle) * 2.4;
          this.effects.spawnHazardZone('dirt_patch', px, pz, 3.0 * run.stats.areaMult, dmg * 0.45, 3.4, true, ownerId, wId, oy);
        }
        for (const b of [...this.beggars]) {
          if (Math.abs(b.y - oy) > 1.85) continue;
          const dx = b.x - ox;
          const dz = b.z - oz;
          const d = Math.hypot(dx, dz) || 0.01;
          if (d <= radius + b.radius) {
            const angTo = Math.atan2(dx, dz);
            const diffAng = Math.abs(Math.atan2(Math.sin(angTo - facingAngle), Math.cos(angTo - facingAngle)));
            if (evoHoe || diffAng < 1.35) {
              this.damageBeggar(b, dmg, (dx / d) * spec.knockback, (dz / d) * spec.knockback, run, false, ownerId, wId);
              if (spec.count >= 2) b.slowTimer = Math.max(b.slowTimer, 1.0);
            }
          }
        }
      } else if (wId === 'baseball_bat') {
        this.sound.playBackpackSwing();
        const radius = spec.range * spec.areaScale * (1 + Math.max(0, run.stats.areaMult - 1) * 0.5) * (evoBat ? 1.2 : 1);
        const ringColor = evoBat ? 0xffd147 : 0xffe066;
        const sweep = evoBat ? Math.PI * 1.9 : 2.2;
        this.emitSlash(ox, oz, facingAngle, radius, ringColor, sweep, 0.25);
        this.emitRing(ox, oz, ringColor, 0.7, radius, 0.25);
        for (const b of [...this.beggars]) {
          if (Math.abs(b.y - oy) > 1.85) continue;
          const dx = b.x - ox;
          const dz = b.z - oz;
          const d = Math.hypot(dx, dz) || 0.01;
          if (d <= radius + b.radius) {
            const angTo = Math.atan2(dx, dz);
            const diffAng = Math.abs(Math.atan2(Math.sin(angTo - facingAngle), Math.cos(angTo - facingAngle)));
            if (evoBat || diffAng < 1.25) {
              this.damageBeggar(b, dmg, (dx / d) * spec.knockback, (dz / d) * spec.knockback, run, false, ownerId, wId);
            }
          }
        }
      } else if (wId === 'maritime_hook') {
        this.sound.playBackpackSwing();
        const radius = spec.range * areaScale;
        const ringColor = evoHook ? 0x6ee7ff : 0x57d4ff;
        this.emitSlash(
          ox,
          oz,
          facingAngle,
          radius,
          ringColor,
          hasEvo || spec.count >= 2 ? Math.PI * 1.9 : 2.4,
          0.25
        );
        this.emitRing(ox, oz, ringColor, 0.7, radius, 0.25);
        for (const b of [...this.beggars]) {
          if (Math.abs(b.y - oy) > 1.85) continue;
          const dx = b.x - ox;
          const dz = b.z - oz;
          const d = Math.hypot(dx, dz) || 0.01;
          if (d <= radius + b.radius) {
            const angTo = Math.atan2(dx, dz);
            const diffAng = Math.abs(Math.atan2(Math.sin(angTo - facingAngle), Math.cos(angTo - facingAngle)));
            if (hasEvo || spec.count >= 2 || diffAng < 1.95) {
              this.damageBeggar(b, dmg, (dx / d) * spec.knockback, (dz / d) * spec.knockback, run, false, ownerId, wId);
              b.slowTimer = Math.max(b.slowTimer, evoHook ? 2.2 : 1.0);
            }
          }
        }
      } else if (wId === 'slingshot') {
        this.sound.playBrushOff();
        const count = evoSling ? 5 : spec.count;
        for (let i = 0; i < count; i++) {
          const offset = (i - (count - 1) / 2) * 0.12;
          const ang = facingAngle + offset;
          const speed = (evoSling ? 36 : 29) * projSpeedMult;
          this.effects.spawnProjectile({
            kind: 'slingshot_bolt',
            x: ox + Math.sin(ang) * 0.7,
            y: oy,
            z: oz + Math.cos(ang) * 0.7,
            vx: Math.sin(ang) * speed,
            vz: Math.cos(ang) * speed,
            radius: 0.42 * areaScale,
            damage: dmg,
            knockback: spec.knockback,
            pierceLeft: spec.pierce + bonusPierce + (evoSling ? 4 : 0),
            life: spec.range / speed,
            fromEnemy: false,
            color: evoSling ? 0x6ee7ff : 0xffd147,
            scale: areaScale,
            ownerId,
            sourceKey: wId,
          });
        }
      } else if (wId === 'lab_flask') {
        this.sound.playKinnieSpray();
        const count = evoFlask ? 3 : spec.count;
        for (let i = 0; i < count; i++) {
          const nearest = this.findNearestBeggar(ox, oz);
          const baseAng = nearest ? Math.atan2(nearest.x - ox, nearest.z - oz) : facingAngle;
          const ang = baseAng + (i - (count - 1) / 2) * 0.3;
          const speed = 15 * projSpeedMult;
          this.effects.spawnProjectile({
            kind: 'lab_flask',
            x: ox + Math.sin(ang) * 0.7,
            y: oy,
            z: oz + Math.cos(ang) * 0.7,
            vx: Math.sin(ang) * speed,
            vz: Math.cos(ang) * speed,
            radius: 0.55 * areaScale,
            damage: dmg,
            knockback: spec.knockback,
            pierceLeft: 1,
            life: spec.range / speed,
            fromEnemy: false,
            color: evoFlask ? 0x4af2a1 : 0x3cf296,
            scale: areaScale,
            ownerId,
            sourceKey: wId,
          });
        }
      } else if (wId === 'brush_off') {
        const count = evoBrush ? 5 : spec.count;
        const spread = 0.22;
        this.sound.playBrushOff();
        for (let i = 0; i < count; i++) {
          const offset = (i - (count - 1) / 2) * spread;
          const ang = facingAngle + offset;
          const speed = 22 * projSpeedMult;
          this.effects.spawnProjectile({
            kind: 'brush_wave',
            x: ox + Math.sin(ang) * 0.8,
            y: oy,
            z: oz + Math.cos(ang) * 0.8,
            vx: Math.sin(ang) * speed,
            vz: Math.cos(ang) * speed,
            radius: 0.72 * areaScale,
            damage: dmg,
            knockback: spec.knockback,
            pierceLeft: (evoBrush ? 6 : spec.pierce) + bonusPierce,
            life: spec.range / speed,
            fromEnemy: false,
            color: evoBrush ? 0x9ef7ff : 0x57d4ff,
            scale: areaScale,
            ownerId,
            sourceKey: wId,
          });
        }
      } else if (wId === 'coin_toss') {
        const count = evoCoin ? spec.count + 2 : spec.count;
        this.sound.playCoinToss();
        for (let i = 0; i < count; i++) {
          const nearest = this.findNearestBeggar(ox, oz);
          const baseAng = nearest ? Math.atan2(nearest.x - ox, nearest.z - oz) : facingAngle;
          const ang = baseAng + (i - (count - 1) / 2) * 0.25;
          const speed = 24 * projSpeedMult;
          this.effects.spawnProjectile({
            kind: 'coin',
            x: ox,
            y: oy,
            z: oz,
            vx: Math.sin(ang) * speed,
            vz: Math.cos(ang) * speed,
            radius: 0.45 * areaScale,
            damage: dmg,
            knockback: spec.knockback,
            pierceLeft: (evoCoin ? 5 : spec.pierce) + bonusPierce,
            ricochetLeft: (evoCoin ? 5 : spec.pierce) + bonusPierce,
            life: spec.range / speed,
            fromEnemy: false,
            color: evoCoin ? 0xffe45e : 0xf4c842,
            scale: areaScale,
            ownerId,
            sourceKey: wId,
          });
        }
      } else if (wId === 'backpack_swing') {
        this.sound.playBackpackSwing();
        const radius = spec.range * areaScale;
        this.emitSlash(ox, oz, facingAngle, radius, 0xffaa44, spec.count >= 2 ? Math.PI * 1.85 : 2.2, 0.25);
        this.emitRing(ox, oz, 0xffaa44, 0.7, radius, 0.26);
        for (const b of [...this.beggars]) {
          if (Math.abs(b.y - oy) > 1.85) continue;
          const dx = b.x - ox;
          const dz = b.z - oz;
          const d = Math.hypot(dx, dz) || 0.01;
          if (d <= radius + b.radius) {
            const angTo = Math.atan2(dx, dz);
            const diffAng = Math.abs(Math.atan2(Math.sin(angTo - facingAngle), Math.cos(angTo - facingAngle)));
            if (spec.count >= 2 || diffAng < 1.75) {
              this.damageBeggar(b, dmg, (dx / d) * spec.knockback, (dz / d) * spec.knockback, run, false, ownerId, wId);
            }
          }
        }
      } else if (wId === 'kinnie_spray') {
        const count = evoKinnie ? spec.count + 3 : spec.count;
        this.sound.playKinnieSpray();
        for (let i = 0; i < count; i++) {
          const ang = facingAngle + (i - (count - 1) / 2) * (evoKinnie ? 0.16 : 0.2);
          const speed = 17.5 * projSpeedMult;
          this.effects.spawnProjectile({
            kind: 'kinnie_orb',
            x: ox + Math.sin(ang) * 0.7,
            y: oy,
            z: oz + Math.cos(ang) * 0.7,
            vx: Math.sin(ang) * speed,
            vz: Math.cos(ang) * speed,
            radius: 0.48 * areaScale,
            damage: dmg,
            knockback: spec.knockback,
            pierceLeft: (evoKinnie ? 3 : spec.pierce) + bonusPierce,
            slowAmount: evoKinnie ? 2.5 : 1.5,
            life: spec.range / speed,
            fromEnemy: false,
            color: evoKinnie ? 0xff4d94 : 0xf27d24,
            scale: areaScale,
            ownerId,
            sourceKey: wId,
          });
        }
      } else if (wId === 'noise_pulse') {
        this.sound.playNoisePulse();
        const radius = spec.range * areaScale;
        this.emitRing(ox, oz, 0x8a7dff, 0.8, radius, 0.38);
        for (const b of [...this.beggars]) {
          if (Math.abs(b.y - oy) > 1.85) continue;
          const dx = b.x - ox;
          const dz = b.z - oz;
          const d = Math.hypot(dx, dz) || 0.01;
          if (d <= radius + b.radius) {
            this.damageBeggar(b, dmg, (dx / d) * spec.knockback, (dz / d) * spec.knockback, run, false, ownerId, wId);
          }
        }
      } else if (wId === 'fishing_rod') {
        this.sound.playKinnieSpray();
        for (let i = 0; i < spec.count; i++) {
          const target = this.findNearestBeggar(ox, oz);
          const baseAng = target ? Math.atan2(target.x - ox, target.z - oz) : facingAngle;
          const ang = baseAng + (i - (spec.count - 1) / 2) * 0.16;
          const speed = 22 * projSpeedMult;
          this.effects.spawnProjectile({
            kind: 'slingshot_bolt',
            x: ox + Math.sin(ang) * 0.7,
            y: oy,
            z: oz + Math.cos(ang) * 0.7,
            vx: Math.sin(ang) * speed,
            vz: Math.cos(ang) * speed,
            radius: 0.46 * areaScale,
            damage: dmg,
            knockback: spec.knockback,
            pierceLeft: spec.pierce + bonusPierce,
            life: spec.range / speed,
            fromEnemy: false,
            color: 0x57c8ff,
            scale: areaScale,
            ownerId,
            sourceKey: wId,
          });
        }
      } else if (wId === 'jackhammer') {
        this.sound.playNoisePulse();
        const radius = spec.range * areaScale;
        this.emitRing(ox, oz, 0xf5d033, 0.8, radius, 0.4);
        this.emitShockDome(ox, oz, 0xe68a1e, radius * 0.92, 0.36);
        for (const b of [...this.beggars]) {
          if (Math.abs(b.y - oy) > 1.85) continue;
          const dx = b.x - ox;
          const dz = b.z - oz;
          const d = Math.hypot(dx, dz) || 0.01;
          if (d <= radius + b.radius) {
            b.slowTimer = Math.max(b.slowTimer, 1.4);
            this.damageBeggar(b, dmg, (dx / d) * spec.knockback, (dz / d) * spec.knockback, run, true, ownerId, wId);
          }
        }
      } else if (wId === 'festa_petard') {
        this.sound.playKinnieSpray();
        const count = evoFirework ? spec.count + 2 : spec.count;
        for (let i = 0; i < count; i++) {
          const target = this.findNearestBeggar(ox, oz);
          const baseAng = target ? Math.atan2(target.x - ox, target.z - oz) : facingAngle;
          const ang = baseAng + (i - (count - 1) / 2) * 0.28;
          const speed = 18 * projSpeedMult;
          this.effects.spawnProjectile({
            kind: 'firework',
            x: ox + Math.sin(ang) * 0.7,
            y: oy,
            z: oz + Math.cos(ang) * 0.7,
            vx: Math.sin(ang) * speed,
            vz: Math.cos(ang) * speed,
            radius: 0.55 * areaScale,
            damage: dmg,
            knockback: spec.knockback,
            pierceLeft: 1,
            life: spec.range / speed,
            fromEnemy: false,
            color: evoFirework ? 0xffd94a : 0xff4858,
            scale: areaScale,
            ownerId,
            sourceKey: wId,
          });
        }
      } else if (wId === 'prickly_pear') {
        this.sound.playCoinToss();
        const count = evoPear ? spec.count + 2 : spec.count;
        for (let i = 0; i < count; i++) {
          const ang = facingAngle + (i - (count - 1) / 2) * 0.26;
          const speed = 17 * projSpeedMult;
          this.effects.spawnProjectile({
            kind: 'prickly_pear',
            x: ox + Math.sin(ang) * 0.7,
            y: oy,
            z: oz + Math.cos(ang) * 0.7,
            vx: Math.sin(ang) * speed,
            vz: Math.cos(ang) * speed,
            radius: 0.52 * areaScale,
            damage: dmg,
            knockback: spec.knockback,
            pierceLeft: 1,
            life: spec.range / speed,
            fromEnemy: false,
            color: evoPear ? 0xffb830 : 0xf27d24,
            scale: areaScale,
            ownerId,
            sourceKey: wId,
          });
        }
      } else if (wId === 'phone_decoy') {
        const count = spec.count;
        for (let i = 0; i < count; i++) {
          const target = this.findNearestBeggar(ox, oz);
          if (!target) break;
          const ang = Math.atan2(target.x - ox, target.z - oz) + i * 0.12;
          const speed = 26 * projSpeedMult;
          this.effects.spawnProjectile({
            kind: 'phone_beam',
            x: ox,
            y: oy,
            z: oz,
            vx: Math.sin(ang) * speed,
            vz: Math.cos(ang) * speed,
            radius: 0.45 * areaScale,
            damage: dmg,
            knockback: spec.knockback,
            pierceLeft: spec.pierce + bonusPierce,
            confuseDuration: 1.1,
            life: spec.range / speed,
            fromEnemy: false,
            color: 0x3bf09c,
            scale: areaScale,
            ownerId,
            sourceKey: wId,
          });
        }
      }
    }
  }

  private updateTallinjaOrbit(dt: number, run: RunState): void {
    this.orbitAngle = this.updateOrbitForPlayer(
      dt * run.monster.speed,
      run,
      run.weapons.get('tallinja_orbit') ?? 0,
      this.playerDowned,
      this.playerX,
      this.playerZ,
      run.stats.damageMult,
      run.stats.cooldownMult,
      this.orbitAngle,
      this.orbitCards,
      this.orbitHitTimers,
      this.hostId,
      this.playerY
    );

    for (const peer of this.coopPeers.values()) {
      peer.orbitAngle = this.updateOrbitForPlayer(
        dt * peer.monster.speed,
        run,
        peer.weapons.get('tallinja_orbit') ?? 0,
        peer.downed,
        peer.x,
        peer.z,
        peer.damageMult,
        peer.cooldownMult,
        peer.orbitAngle,
        peer.orbitCards,
        peer.orbitHitTimers,
        peer.id,
        peer.y
      );
    }
  }

  private updateOrbitForPlayer(
    dt: number,
    run: RunState,
    lv: number,
    downed: boolean,
    ownerX: number,
    ownerZ: number,
    dmgMult: number,
    cdMult: number,
    curAngle: number,
    cards: THREE.Object3D[],
    hitTimers: Map<number, number>,
    ownerId = this.hostId,
    ownerY = 0
  ): number {
    for (const [id, t] of hitTimers.entries()) {
      if (t - dt <= 0) hitTimers.delete(id);
      else hitTimers.set(id, t - dt);
    }

    if (lv <= 0 || downed) {
      for (const c of cards) c.visible = false;
      return curAngle;
    }

    const spec = WEAPONS.tallinja_orbit.levels[Math.min(lv - 1, WEAPONS.tallinja_orbit.levels.length - 1)];
    while (cards.length < spec.count) {
      const card = buildTallinjaCardMesh();
      this.actorGroup.add(card);
      cards.push(card);
    }

    const nextAngle = curAngle + dt * (3.6 + lv * 0.35);

    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      if (i >= spec.count) {
        card.visible = false;
        continue;
      }
      const ang = nextAngle + (i / spec.count) * Math.PI * 2;
      const cx = ownerX + Math.cos(ang) * spec.range;
      const cz = ownerZ + Math.sin(ang) * spec.range;
      card.position.set(cx, ownerY + 1.0, cz);
      card.rotation.y = -ang;
      applyObjectOpacity(card, this.effects.effectOpacity);

      for (const b of [...this.beggars]) {
        if (hitTimers.has(b.id)) continue;
        if (Math.abs(b.y - ownerY) > 1.85) continue;
        const d = Math.hypot(b.x - cx, b.z - cz);
        if (d <= b.radius + 0.55) {
          hitTimers.set(b.id, spec.cooldown * cdMult);
          const kLen = Math.hypot(b.x - ownerX, b.z - ownerZ) || 1;
          const rarityMult = ownerId === this.hostId ? run.getWeaponEffectiveMult('tallinja_orbit') : 1.0;
          this.damageBeggar(
            b,
            spec.damage * dmgMult * rarityMult,
            ((b.x - ownerX) / kLen) * spec.knockback,
            ((b.z - ownerZ) / kLen) * spec.knockback,
            run,
            false,
            ownerId,
            'tallinja_orbit'
          );
        }
      }
    }
    return nextAngle;
  }

  private updateProjectiles(
    dt: number,
    run: RunState,
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
    obstacles: readonly ArenaObstacle[]
  ): void {
    const projs = this.effects.projectiles;
    for (let i = projs.length - 1; i >= 0; i--) {
      const p = projs[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, (p.y ?? 0) + 1.0, p.z);
      if (p.kind === 'coin' || p.kind === 'two_euro_coin') p.mesh.rotation.y += dt * 16;
      if (p.kind === 'lab_flask' || p.kind === 'prickly_pear') {
        p.mesh.rotation.x += dt * 9;
        p.mesh.rotation.z += dt * 6;
      }
      if (p.kind === 'smoke_puff') {
        const growth = 1 + (1 - p.life / p.maxLife) * 1.1;
        p.mesh.scale.setScalar(growth);
      }
      if (p.kind === 'kinnie_orb' || p.kind === 'guilt_orb') {
        p.mesh.rotation.x += dt * 7;
        p.mesh.rotation.y += dt * 8;
      }

      if (
        p.life <= 0 ||
        p.x < bounds.minX - 2 ||
        p.x > bounds.maxX + 2 ||
        p.z < bounds.minZ - 2 ||
        p.z > bounds.maxZ + 2 ||
        this.pointHitsProjectileObstacle(p.x, p.z, obstacles, p.y ?? 0)
      ) {
        this.effects.removeProjectileAt(i);
        continue;
      }

      const py = p.y ?? 0;
      if (p.fromEnemy) {
        let hitStudent = false;
        if (!this.playerDowned && Math.abs(py - this.playerY) < 1.85 && Math.hypot(p.x - this.playerX, p.z - this.playerZ) <= p.radius + 0.52) {
          this.damagePlayer(p.damage, run);
          if (p.stealEuros && run.euros > 0) {
            const stolen = Math.min(run.euros, p.stealEuros);
            run.euros -= stolen;
            this.emitFloatText(this.playerX, this.playerY + 2.5, this.playerZ, `-€${stolen}!`, 'euro');
          }
          hitStudent = true;
        } else {
          for (const cp of this.coopPeers.values()) {
            if (!cp.downed && Math.abs(py - cp.y) < 1.85 && Math.hypot(p.x - cp.x, p.z - cp.z) <= p.radius + 0.52) {
              this.damagePeer(cp, p.damage, false, run.nightMode);
              hitStudent = true;
              break;
            }
          }
        }
        if (hitStudent) {
          this.effects.removeProjectileAt(i);
        }
        continue;
      }

      let removed = false;
      for (let j = this.beggars.length - 1; j >= 0; j--) {
        const b = this.beggars[j];
        if (p.hitIds.has(b.id)) continue;
        if (Math.abs(py - b.y) > 2.15) continue;
        const d = Math.hypot(p.x - b.x, p.z - b.z);
        if (d <= p.radius + b.radius) {
          p.hitIds.add(b.id);
          const vLen = Math.hypot(p.vx, p.vz) || 1;
          const projOwner = p.ownerId ?? this.hostId;
          const projSource = p.sourceKey ?? 'pickups';
          this.damageBeggar(
            b,
            p.damage,
            (p.vx / vLen) * p.knockback,
            (p.vz / vLen) * p.knockback,
            run,
            false,
            projOwner,
            projSource
          );
          if (p.kind === 'lab_flask') {
            this.effects.spawnHazardZone('flask_splash', p.x, p.z, 2.7 * p.scale, p.damage * 0.85, 4.2, true, projOwner, projSource, py);
            this.emitBurst(p.x, 0.6, p.z, 0x3cf296, 8, 4.5);
          } else if (p.kind === 'firework') {
            const blastR = 3.8 * p.scale;
            this.emitRing(p.x, p.z, p.color, 0.6, blastR, 0.34);
            this.emitBurst(p.x, 0.8, p.z, p.color, 14, 7.5);
            for (const other of [...this.beggars]) {
              if (other.id === b.id) continue;
              const odx = other.x - p.x;
              const odz = other.z - p.z;
              const od = Math.hypot(odx, odz) || 0.01;
              if (od <= blastR + other.radius) {
                this.damageBeggar(other, p.damage * 0.85, (odx / od) * p.knockback, (odz / od) * p.knockback, run, false, projOwner, projSource);
              }
            }
          } else if (p.kind === 'prickly_pear') {
            const thornCount = p.scale >= 1.45 ? 7 : 4;
            this.emitBurst(p.x, 0.8, p.z, p.color, 10, 6.0);
            for (let t = 0; t < thornCount; t++) {
              const ta = (t / thornCount) * Math.PI * 2;
              this.effects.spawnProjectile({
                kind: 'slingshot_bolt',
                x: p.x,
                y: py,
                z: p.z,
                vx: Math.sin(ta) * 24,
                vz: Math.cos(ta) * 24,
                radius: 0.36,
                damage: Math.round(p.damage * 0.65),
                knockback: 3.5,
                pierceLeft: 2,
                life: 0.45,
                fromEnemy: false,
                color: 0x9be846,
                scale: 0.85,
                ownerId: projOwner,
                sourceKey: projSource,
              });
            }
          }
          if (p.slowAmount) b.slowTimer = Math.max(b.slowTimer, p.slowAmount);
          if (p.confuseDuration) b.confuseTimer = Math.max(b.confuseTimer, p.confuseDuration);

          if (p.ricochetLeft && p.ricochetLeft > 0) {
            p.ricochetLeft--;
            const nextTarget = this.findNearestBeggar(p.x, p.z, p.hitIds);
            if (nextTarget) {
              const spd = Math.hypot(p.vx, p.vz);
              const ang = Math.atan2(nextTarget.x - p.x, nextTarget.z - p.z);
              p.vx = Math.sin(ang) * spd;
              p.vz = Math.cos(ang) * spd;
              continue;
            }
          }

          p.pierceLeft--;
          if (p.pierceLeft <= 0) {
            this.effects.removeProjectileAt(i);
            removed = true;
            break;
          }
        }
      }
      if (removed) continue;
    }
  }

  private updateBeggars(
    dt: number,
    run: RunState,
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
    obstacles: readonly ArenaObstacle[]
  ): void {
    const decoy = this.effects.decoys[0] ?? null;
    this.ambientBossParticleTimer -= dt;
    const emitAmbient = this.ambientBossParticleTimer <= 0;
    if (emitAmbient) this.ambientBossParticleTimer = 0.3;

    for (let i = this.beggars.length - 1; i >= 0; i--) {
      const b = this.beggars[i];

      if (emitAmbient && b.type === 'boss_stinky') {
        this.emitBurst(b.x, 1.4, b.z, 0x8be336, 3, 1.8);
      } else if (emitAmbient && b.type === 'boss_smoker') {
        this.emitBurst(b.x, 2.2, b.z, 0xb8c0c7, 3, 1.6);
      }

      if (b.hitFlashTimer > 0) b.hitFlashTimer -= dt;
      if (b.attackCooldown > 0) b.attackCooldown -= dt;
      if (b.confuseTimer > 0) b.confuseTimer -= dt;
      if (b.slowTimer > 0) b.slowTimer -= dt;

      const nearestTarget = this.getNearestStandingStudent(b.x, b.z);

      b.speechTimer -= dt;
      if (b.speechTimer <= 0) {
        b.speechTimer = b.def.isBoss ? run.rng.range(4.2, 6.2) : run.rng.range(5.0, 9.5);
        const dist = Math.hypot(b.x - nearestTarget.x, b.z - nearestTarget.z);
        if (dist < 22) {
          const phrase = run.rng.chance(0.45)
            ? run.rng.pick(SHARED_BUS_PHRASES)
            : run.rng.pick(b.def.phrases);
          this.emitSpeech(b.x, b.y + enemyLabelHeight(b.visual), b.z, phrase, false, 2.2);
          if (run.rng.chance(0.45)) this.sound.playBeggarMutter();
        }
      }

      let targetX = nearestTarget.x;
      let targetZ = nearestTarget.z;
      if (decoy && !b.def.isBoss && Math.hypot(decoy.x - b.x, decoy.z - b.z) < 12) {
        targetX = decoy.x;
        targetZ = decoy.z;
      } else if (this.arena.getBridgeRampEntrances) {
        const targetOnBridge = nearestTarget.y > 0.65;
        const beggarOnBridge = b.y > 0.65;
        if (targetOnBridge !== beggarOnBridge) {
          const entrances = this.arena.getBridgeRampEntrances();
          if (entrances.length > 0) {
            let bestEnt = entrances[0];
            let bestEd = Infinity;
            for (const ent of entrances) {
              const ed = Math.hypot(ent.x - b.x, ent.z - b.z);
              if (ed < bestEd) {
                bestEd = ed;
                bestEnt = ent;
              }
            }
            targetX = bestEnt.x;
            targetZ = bestEnt.z;
            if (!beggarOnBridge && targetOnBridge && bestEd < 2.1 && Math.abs(b.z - bestEnt.z) < 1.05) {
              targetX = bestEnt.x < 0 ? bestEnt.x + 3.4 : bestEnt.x - 3.4;
              targetZ = bestEnt.z;
            }
          }
        }
      }

      const dx = targetX - b.x;
      const dz = targetZ - b.z;
      const dist = Math.hypot(dx, dz) || 0.001;

      const speedMult = (b.slowTimer > 0 ? 0.5 : 1.0) * (b.confuseTimer > 0 ? 0.45 : 1.0);
      let moveSpd = b.speed * speedMult;

      let dirX = dx / dist;
      let dirZ = dz / dist;

      if (b.confuseTimer > 0) {
        dirX = -dirX;
        dirZ = -dirZ;
      } else if (b.type === 'hustler' && dist < 8) {
        const strafe = Math.sin(run.elapsedSec * 4 + b.id) * 0.65;
        dirX += -dirZ * strafe;
        dirZ += (dx / dist) * strafe;
      } else if (b.type === 'nanna' && dist < 8.5) {
        moveSpd *= dist < 6.0 ? -0.45 : 0.2;
      }

      b.specialTimer -= dt;
      if (b.specialTimer <= 0 && b.confuseTimer <= 0) {
        const mobOnScreen = !this.callbacks.isPointOnScreen || this.callbacks.isPointOnScreen(b.x, b.z);
        const targetingNearbyPeer = nearestTarget.kind === 'peer' && dist < 14;
        if ((b.type === 'nanna' && dist < 16) || (b.type === 'tm_officer' && dist < 14)) {
          if (!mobOnScreen && !targetingNearbyPeer) {
            b.specialTimer = 0.4;
          } else {
            b.specialTimer = b.type === 'tm_officer' ? 2.9 : 2.6;
            this.effects.spawnProjectile({
              kind: 'guilt_orb',
              x: b.x,
              y: b.y,
              z: b.z,
              vx: (dx / dist) * (b.type === 'tm_officer' ? 10.2 : 9.5),
              vz: (dz / dist) * (b.type === 'tm_officer' ? 10.2 : 9.5),
              radius: 0.42,
              damage: b.damage,
              knockback: 0,
              pierceLeft: 1,
              life: 2.0,
              fromEnemy: true,
              color: b.type === 'tm_officer' ? 0xdff533 : 0xd9468f,
            });
          }
        } else if (b.type === 'blocker' && dist < 5.2 && Math.abs(b.y - nearestTarget.y) <= 1.85) {
          b.specialTimer = 3.2;
          this.emitRing(b.x, b.z, 0xc97b3e, 0.6, 4.4, 0.35);
          if (dist < 4.4) {
            if (nearestTarget.kind === 'host') this.damagePlayer(Math.round(b.damage * 0.85), run);
            else if (nearestTarget.peer) this.damagePeer(nearestTarget.peer, Math.round(b.damage * 0.85), false, run.nightMode);
          }
        } else if (b.def.isBoss) {
          const enraged = b.hp < b.maxHp * 0.5;
          if (b.type === 'boss_stinky') {
            b.specialTimer = enraged ? 2.1 : 2.9;
            this.effects.spawnHazardZone('stink', b.x, b.z, 3.8, 10, 7.5, false, undefined, undefined, b.y);
            // Telegraphed 5.8m toxic nova slam
            const tx = b.x;
            const tz = b.z;
            const bDmg = b.damage;
            this.emitTelegraph(tx, tz, 5.8, 1.0, () => {
              this.emitRing(tx, tz, 0x7cd926, 0.9, 5.8, 0.36);
              if (!this.playerDowned && Math.hypot(this.playerX - tx, this.playerZ - tz) <= 5.8) {
                this.damagePlayer(Math.round(bDmg * 0.9), run, false, true);
              }
              for (const cp of this.coopPeers.values()) {
                if (!cp.downed && Math.hypot(cp.x - tx, cp.z - tz) <= 5.8) {
                  this.damagePeer(cp, Math.round(bDmg * 0.9), false, run.nightMode);
                }
              }
            });
            if (enraged && this.beggars.length < 40) {
              this.spawnBeggar('swarmer', b.x + 2.5, b.z, run);
              this.spawnBeggar('swarmer', b.x - 2.5, b.z, run);
            }
          } else if (b.type === 'boss_smoker') {
            b.specialTimer = enraged ? 2.0 : 2.6;
            const aimAng = Math.atan2(dx, dz);
            const coneCount = enraged ? 7 : 5;
            const half = Math.floor(coneCount / 2);
            for (let k = -half; k <= half; k++) {
              const ang = aimAng + k * 0.2;
              this.effects.spawnProjectile({
                kind: 'smoke_puff',
                x: b.x + Math.sin(ang) * 0.8,
                y: b.y,
                z: b.z + Math.cos(ang) * 0.8,
                vx: Math.sin(ang) * 9.2,
                vz: Math.cos(ang) * 9.2,
                radius: 0.65,
                damage: Math.round(b.damage * 0.72),
                knockback: 0,
                pierceLeft: 1,
                life: 2.0,
                fromEnemy: true,
                color: 0x9aa3ab,
                scale: 1.15,
              });
            }
            // Telegraphed ash mortar strikes around target student
            const by = b.y;
            const bDmg = b.damage;
            for (let m = 0; m < (enraged ? 3 : 2); m++) {
              const mx = nearestTarget.x + run.rng.range(-4.5, 4.5);
              const mz = nearestTarget.z + run.rng.range(-4.5, 4.5);
              this.emitTelegraph(mx, mz, 2.8, 1.15, () => {
                this.effects.spawnHazardZone('smoke', mx, mz, 2.8, 9.0, 5.5, false, undefined, undefined, by);
                if (!this.playerDowned && Math.hypot(this.playerX - mx, this.playerZ - mz) <= 2.8) {
                  this.damagePlayer(Math.round(bDmg * 0.75), run, false, true);
                }
                for (const cp of this.coopPeers.values()) {
                  if (!cp.downed && Math.hypot(cp.x - mx, cp.z - mz) <= 2.8) {
                    this.damagePeer(cp, Math.round(bDmg * 0.75), false, run.nightMode);
                  }
                }
              });
            }
          } else if (b.type === 'boss_two_euro') {
            b.specialTimer = enraged ? 1.85 : 2.35;
            const spokes = enraged ? 12 : 8;
            for (let s = 0; s < spokes; s++) {
              const ang = (s / spokes) * Math.PI * 2 + run.elapsedSec;
              this.effects.spawnProjectile({
                kind: 'two_euro_coin',
                x: b.x,
                y: b.y,
                z: b.z,
                vx: Math.sin(ang) * 11.4,
                vz: Math.cos(ang) * 11.4,
                radius: 0.54,
                damage: Math.round(b.damage * 0.85),
                knockback: 0,
                pierceLeft: 1,
                life: 2.3,
                fromEnemy: true,
                stealEuros: 2,
                color: 0xf7c93d,
              });
            }
            b.knockVx += (dx / dist) * (enraged ? 13.5 : 9.5);
            b.knockVz += (dz / dist) * (enraged ? 13.5 : 9.5);
            if (enraged && this.beggars.length < 40 && run.rng.chance(0.45)) {
              this.spawnBeggar('blocker', b.x + 2.8, b.z, run);
            }
          } else {
            b.specialTimer = enraged ? 1.85 : b.type === 'boss_terminus' ? 2.1 : 2.5;
            const spokes = enraged ? 14 : b.type === 'boss_terminus' ? 10 : 8;
            for (let s = 0; s < spokes; s++) {
              const ang = (s / spokes) * Math.PI * 2 + run.elapsedSec;
              this.effects.spawnProjectile({
                kind: 'guilt_orb',
                x: b.x,
                y: b.y,
                z: b.z,
                vx: Math.sin(ang) * 10.6,
                vz: Math.cos(ang) * 10.6,
                radius: 0.5,
                damage: Math.round(b.damage * 0.82),
                knockback: 0,
                pierceLeft: 1,
                life: 2.2,
                fromEnemy: true,
                color: 0xff5e42,
              });
            }
            if (enraged) {
              const tx = nearestTarget.x;
              const tz = nearestTarget.z;
              const bDmg = b.damage;
              this.emitTelegraph(tx, tz, 3.6, 1.05, () => {
                this.emitRing(tx, tz, 0xff4538, 0.6, 3.6, 0.35);
                if (!this.playerDowned && Math.hypot(this.playerX - tx, this.playerZ - tz) <= 3.6) {
                  this.damagePlayer(Math.round(bDmg * 0.9), run, false, true);
                }
                for (const cp of this.coopPeers.values()) {
                  if (!cp.downed && Math.hypot(cp.x - tx, cp.z - tz) <= 3.6) {
                    this.damagePeer(cp, Math.round(bDmg * 0.9), false, run.nightMode);
                  }
                }
              });
            }
            b.knockVx += (dx / dist) * 10.5;
            b.knockVz += (dz / dist) * 10.5;
          }
        } else {
          b.specialTimer = 3.0;
        }
      }

      let sepX = 0;
      let sepZ = 0;
      for (let j = 0; j < this.beggars.length; j++) {
        if (i === j) continue;
        const other = this.beggars[j];
        const sx = b.x - other.x;
        const sz = b.z - other.z;
        const minSep = b.radius + other.radius + 0.12;
        // Reject distant pairs before computing the distance in dense waves.
        if (Math.abs(sx) >= minSep || Math.abs(sz) >= minSep) continue;
        const sd = Math.hypot(sx, sz);
        if (sd > 0.001 && sd < minSep) {
          const push = (minSep - sd) / minSep;
          sepX += (sx / sd) * push * 5.0;
          sepZ += (sz / sd) * push * 5.0;
        }
      }

      const totalVx = dirX * moveSpd + b.knockVx + sepX;
      const totalVz = dirZ * moveSpd + b.knockVz + sepZ;
      b.knockVx *= Math.pow(0.02, dt);
      b.knockVz *= Math.pow(0.02, dt);

      const resolved = this.resolveCollisions(
        b.x + totalVx * dt,
        b.z + totalVz * dt,
        b.radius,
        bounds,
        obstacles,
        b.x,
        b.z,
        b.y
      );
      b.vx = totalVx;
      b.vz = totalVz;
      b.x = resolved.x;
      b.y = resolved.y;
      b.z = resolved.z;

      b.walkPhase += dt * (moveSpd * 2.2);
      const faceAng = Math.atan2(dx, dz);
      this.animateCharacter(b.visual, b.walkPhase, faceAng, b.hitFlashTimer > 0, false);
      b.visual.root.position.set(b.x, b.y, b.z);
      if (b.visual.bossRing) {
        b.visual.bossRing.rotation.z += dt * 1.6;
      }
      if (b.eliteRing) {
        b.eliteRing.rotation.z -= dt * 2.1;
      }

      if (b.attackCooldown <= 0 && b.confuseTimer <= 0) {
        if (!this.playerDowned && Math.abs(b.y - this.playerY) < 1.85 && Math.hypot(b.x - this.playerX, b.z - this.playerZ) < b.radius + 0.56) {
          b.attackCooldown = 0.72;
          this.damagePlayer(b.damage, run, false, b.def.isBoss);
          if ((b.type === 'boss_two_euro' || b.eliteMod === 'siphoning') && run.euros > 0) {
            const stolen = Math.min(run.euros, b.type === 'boss_two_euro' ? 2 : 1);
            run.euros -= stolen;
            this.emitFloatText(this.playerX, this.playerY + 2.5, this.playerZ, `-€${stolen}!`, 'euro');
          }
        } else {
          for (const cp of this.coopPeers.values()) {
            if (!cp.downed && Math.abs(b.y - cp.y) < 1.85 && Math.hypot(b.x - cp.x, b.z - cp.z) < b.radius + 0.56) {
              b.attackCooldown = 0.72;
              this.damagePeer(cp, b.damage, false, run.nightMode);
              break;
            }
          }
        }
      }
    }
  }

  private damageBeggar(
    b: BeggarEntity,
    rawDmg: number,
    kx: number,
    kz: number,
    run: RunState,
    forceCrit: boolean,
    ownerId = this.hostId,
    sourceKey = 'pickups',
    skipSetProc = false
  ): void {
    if (b.hp <= 0) return;
    const flashlightMult = this.isInAttackerFlashlight(b, ownerId, run) ? 1.25 : 1.0;
    const isCrit = forceCrit || run.rng.chance(run.stats.critChance);
    const dmg = Math.max(1, Math.round(rawDmg * flashlightMult * (isCrit ? run.stats.critMult : 1)));
    const dealt = Math.max(0, Math.min(b.hp, dmg));
    if (dealt > 0) {
      const peer = ownerId && ownerId !== this.hostId ? this.coopPeers.get(ownerId) : undefined;
      if (peer) {
        peer.damageDealt += dealt;
        peer.weaponDamage[sourceKey] = (peer.weaponDamage[sourceKey] ?? 0) + dealt;
      } else {
        run.recordWeaponDamage(sourceKey, dealt);
      }
    }
    b.hp -= dmg;
    b.hitFlashTimer = 0.1;

    // Festa 3pc Set Bonus: Crits ignite a celebratory petard blast nearby
    if (isCrit && !skipSetProc && ownerId === this.hostId && run.activeSetCounts.festa >= 3) {
      this.emitRing(b.x, b.z, 0xdfaf39, 0.5, 3.8, 0.28);
      this.emitBurst(b.x, b.y + 0.9, b.z, 0xd94f45, 7, 5.5);
      const splashDmg = Math.max(4, Math.round(dmg * 0.45));
      for (const other of [...this.beggars]) {
        if (other.id === b.id) continue;
        if (Math.hypot(other.x - b.x, other.z - b.z) <= 3.8 + other.radius) {
          this.damageBeggar(other, splashDmg, 0, 0, run, false, ownerId, 'set_festa', true);
        }
      }
    }

    const baseKbResist = b.def.isBoss ? 0.06 : b.type === 'blocker' ? 0.45 : 1.0;
    const kbResist = b.eliteMod === 'armoured' ? Math.min(baseKbResist, 0.25) : baseKbResist;
    b.knockVx += kx * kbResist;
    b.knockVz += kz * kbResist;
    if (b.def.isBoss) {
      const kSpd = Math.hypot(b.knockVx, b.knockVz);
      if (kSpd > 2.4) {
        b.knockVx = (b.knockVx / kSpd) * 2.4;
        b.knockVz = (b.knockVz / kSpd) * 2.4;
      }
    }

    this.sound.playHitEnemy();
    this.emitFloatText(
      b.x,
      b.y + enemyLabelHeight(b.visual),
      b.z,
      isCrit ? `${dmg}!` : `${dmg}`,
      isCrit ? 'crit' : 'dmg'
    );

    if (b.hp <= 0) {
      this.handleBeggarDefeated(b, run);
    }
  }

  private handleBeggarDefeated(b: BeggarEntity, run: RunState): void {
    const idx = this.beggars.indexOf(b);
    if (idx === -1) return;
    this.beggars.splice(idx, 1);
    this.actorGroup.remove(b.visual.root);
    disposeCharacterVisual(b.visual);

    run.kills += 1;
    if (run.activeSetCounts.brawler >= 4 && run.kills % 5 === 0) {
      run.heal(1);
    }
    if (run.activeSetCounts.festa >= 4 && run.kills % 25 === 0) {
      this.emitShockDome(this.playerX, this.playerZ, 0xffd147, 9.5, 0.55);
      this.emitRing(this.playerX, this.playerZ, 0xd94f45, 0.9, 9.5, 0.45);
      this.emitFloatText(this.playerX, 2.8, this.playerZ, '🎆 L-AĦĦAR TALBA!', 'crit');
      for (const other of [...this.beggars]) {
        if (other.id === b.id) continue;
        if (Math.hypot(other.x - this.playerX, other.z - this.playerZ) <= 9.5 + other.radius) {
          this.damageBeggar(other, 55 * run.stats.damageMult, 0, 0, run, true, this.hostId, 'set_festa', true);
        }
      }
    }
    if (this.activeObjective?.kind === 'catch_inspector' && this.activeObjective.targetBeggarId === b.id) {
      this.clearActiveObjective();
      this.sound.playLevelUp();
      this.emitShockDome(b.x, b.z, 0xdfaf39, 6.8, 0.45);
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2;
        this.effects.spawnPickup('euro', b.x + Math.cos(ang) * 1.1, b.z + Math.sin(ang) * 1.1, 2, b.y);
      }
      this.effects.spawnPickup('ingredient', b.x - 0.8, b.z, 2, b.y);
      this.effects.spawnPickup('lottery_ticket', b.x + 0.8, b.z, 1, b.y);
      this.emitFloatText(b.x, b.y + enemyLabelHeight(b.visual), b.z, '🎟️ INSPECTOR CAUGHT!', 'euro');
      this.callbacks.onMiniObjectiveCompleted?.('catch_inspector');
    }
    run.score += b.def.scoreValue;
    if (run.recordKillStreak()) {
      this.sound.playLevelUp();
      this.emitNetEvent({ kind: 'sfx', sound: 'levelUp' });
      this.emitShockDome(this.playerX, this.playerZ, 0xdfaf39, 8.6, 0.52);
      this.emitRing(this.playerX, this.playerZ, 0xffe066, 0.8, 9.0, 0.44);
      this.callbacks.onAnnouncement('🔥 FESTA FEVER!', `Kill Streak ${run.killStreak}! 8s Rampage: +30% Dmg & +18% Speed!`);
    }
    this.emitBurst(b.x, b.y + 1.0, b.z, b.def.accentColor, b.def.isBoss ? 22 : 9, 6.5);

    if (b.def.isBoss || run.rng.chance(0.24)) {
      const quip = run.rng.pick(b.def.defeatPhrases);
      this.emitSpeech(b.x, b.y + enemyLabelHeight(b.visual), b.z, quip, false, 1.6);
    }

    if (b.eliteMod) {
      run.elitesKilledInRun += 1;
      const spec = ELITE_MODIFIERS[b.eliteMod];
      this.emitRing(b.x, b.z, spec.ringColor, 0.7, 3.8, 0.36);
      this.emitFloatText(b.x, b.y + enemyLabelHeight(b.visual), b.z, `★ ELITE ${spec.tag}!`, 'euro');
      this.effects.spawnPickup('xp', b.x + 0.35, b.z - 0.35, b.def.xpValue * 2, b.y);
      if (run.rng.chance(Math.min(1, 0.75 * run.euroDropMult))) {
        this.effects.spawnPickup('euro', b.x - 0.45, b.z + 0.3, Math.max(1, b.def.euroAmount * 2), b.y);
      }
      if (run.rng.chance(0.35 * run.healDropMult)) {
        this.effects.spawnPickup('pastizzi', b.x + 0.5, b.z + 0.4, 24, b.y);
      } else if (run.rng.chance(0.18)) {
        this.effects.spawnPickup('ingredient', b.x - 0.5, b.z - 0.4, 2, b.y);
      }
      if (b.eliteMod === 'volatile') {
        this.emitShockDome(b.x, b.z, 0xf27d3b, 4.2, 0.38);
        this.emitBurst(b.x, 1.0, b.z, 0xf27d3b, 20, 9.0);
        for (const other of [...this.beggars]) {
          if (Math.hypot(other.x - b.x, other.z - b.z) <= 4.2 + other.radius) {
            this.damageBeggar(other, 35 * run.stats.damageMult, 0, 0, run, false, this.hostId, 'pickups', true);
          }
        }
        if (!this.playerDowned && Math.hypot(this.playerX - b.x, this.playerZ - b.z) <= 2.6) {
          this.damagePlayer(10, run);
        }
      }
    }

    this.effects.spawnPickup('xp', b.x, b.z, b.def.xpValue, b.y);
    this.effects.coalesceXpPickups(45);
    if (run.rng.chance(Math.min(1, (b.def.euroChance + run.stats.luck * 0.2) * run.euroDropMult))) {
      this.effects.spawnPickup('euro', b.x + run.rng.range(-0.6, 0.6), b.z + run.rng.range(-0.6, 0.6), b.def.euroAmount, b.y);
      this.effects.coalesceEuroPickups(24);
    }
    const pMult = run.stats.powerupFreqMult ?? 1;
    if (b.def.isBoss || run.rng.chance((0.02 + run.stats.luck * 0.04) * pMult * run.healDropMult)) {
      this.effects.spawnPickup('pastizzi', b.x + 0.4, b.z - 0.4, 24, b.y);
    }
    const imqaretCount = this.effects.pickups.filter((pk) => pk.kind === 'imqaret').length;
    if (imqaretCount < 1 && run.rng.chance((b.def.isBoss ? 0.05 : 0.0022 + run.stats.luck * 0.003) * pMult * run.healDropMult)) {
      this.effects.spawnPickup('imqaret', b.x - 0.25, b.z + 0.5, 1, b.y);
    }
    const carrotCount = this.effects.pickups.filter((pk) => pk.kind === 'carrot').length;
    if (carrotCount < 1 && run.rng.chance((b.def.isBoss ? 0.06 : 0.0028 + run.stats.luck * 0.004) * pMult)) {
      this.effects.spawnPickup('carrot', b.x + 0.55, b.z + 0.35, 1, b.y);
    }
    const brickCount = this.effects.pickups.filter((pk) => pk.kind === 'brick').length;
    if (brickCount < 1 && run.rng.chance((b.def.isBoss ? 0.06 : 0.0028 + run.stats.luck * 0.004) * pMult)) {
      this.effects.spawnPickup('brick', b.x - 0.55, b.z - 0.35, 1, b.y);
    }
    const fwBoxCount = this.effects.pickups.filter((pk) => pk.kind === 'fireworks_box').length;
    if (fwBoxCount < 1 && run.rng.chance((b.def.isBoss ? 0.04 : 0.0018 + run.stats.luck * 0.003) * pMult)) {
      this.effects.spawnPickup('fireworks_box', b.x + 0.2, b.z - 0.55, 1, b.y);
    }
    const cigCount = this.effects.pickups.filter((pk) => pk.kind === 'cigarette').length;
    if (cigCount < 2 && run.rng.chance((0.011 + run.stats.luck * 0.015) * pMult)) {
      this.effects.spawnPickup('cigarette', b.x + 0.35, b.z + 0.35, 1, b.y);
    }
    const skateCount = this.effects.pickups.filter((pk) => pk.kind === 'skateboard').length;
    if (skateCount < 2 && run.rng.chance((b.def.isBoss ? 0.22 : 0.004 + run.stats.luck * 0.008) * pMult)) {
      this.effects.spawnPickup('skateboard', b.x - 0.35, b.z - 0.35, 1, b.y);
    }
    const scooterCount = this.effects.pickups.filter((pk) => pk.kind === 'e_scooter').length;
    if (scooterCount < 1 && run.rng.chance((b.def.isBoss ? 0.14 : 0.0022 + run.stats.luck * 0.005) * pMult)) {
      this.effects.spawnPickup('e_scooter', b.x + 0.42, b.z - 0.42, 1, b.y);
    }
    if (run.rng.chance((b.def.isBoss ? 0.25 : 0.006) * pMult) &&
        this.effects.pickups.filter(pk => isMonster(pk.kind)).length < 2) {
      const roll = run.rng.next();
      const flavour = roll < 0.55 ? 'monster_original' : roll < 0.85 ? 'monster_ultra' : 'monster_mango';
      this.effects.spawnPickup(flavour, b.x - 0.42, b.z + 0.42, 1, b.y);
    }
    const bcrsCount = this.effects.pickups.filter((pk) => pk.kind === 'bcrs_ticket').length;
    if (bcrsCount < 2 && run.rng.chance((b.def.isBoss ? 0.28 : 0.006 + run.stats.luck * 0.012) * pMult)) {
      this.effects.spawnPickup('bcrs_ticket', b.x - 0.4, b.z + 0.4, 1, b.y);
    }

    // Lottery Scratch Card Drops: 0.1% from regular mobs, 15% from bosses (guaranteed with Golden Elite Rush)
    const scratchChance = b.def.isBoss
      ? run.endlessEscalations.includes('elite_gold_rush')
        ? 1.0
        : 0.15
      : 0.001;
    if (run.rng.chance(scratchChance)) {
      this.effects.spawnPickup('lottery_ticket', b.x + 0.3, b.z + 0.55, b.def.isBoss ? 2 : 1, b.y);
    }

    // Cooking Ingredient Drops: 2.2% regular mobs, 35% bosses
    if (run.rng.chance(b.def.isBoss ? 0.35 : 0.022)) {
      this.effects.spawnPickup('ingredient', b.x - 0.45, b.z + 0.25, b.def.isBoss ? 2 : 1, b.y);
    }

    if (b.def.isBoss) {
      run.bossKills += 1;
      const unlockedTrophy = grantBossTrophy(run.saveData, b.type);
      if (unlockedTrophy) {
        this.callbacks.onAnnouncement(`🏆 ${unlockedTrophy.name}`, '');
      }
      this.effects.spawnPickup('boss_chest', b.x, b.z + 0.7, 1, b.y);
      this.callbacks.onAnnouncement('🎁 BOSS CHEST!', '');
      this.callbacks.onCameraShake(0.5);
      this.callbacks.onBossDefeated(b.type);
    }
  }

  private damagePlayer(rawDmg: number, run: RunState, ignoreInvuln = false, fromBoss = false): void {
    if (this.playerDowned) return;
    if (!ignoreInvuln && this.playerHitInvuln > 0) return;
    const nightMult = run.nightMode ? 2.0 : 1.0;
    const coopDmgMult = this.coopPeers.size > 0 ? 0.88 : 1.0;
    const finalDmg = Math.max(
      ignoreInvuln ? 1 : 2,
      Math.round(rawDmg * nightMult * coopDmgMult * run.incomingDamageMult - (ignoreInvuln ? 0 : run.stats.armor))
    );
    if (fromBoss || this.getActiveBoss()) {
      run.tookBossDamage = true;
    }
    run.damageTaken += finalDmg;
    run.stats.hp = Math.max(0, run.stats.hp - finalDmg);
    if (!ignoreInvuln) this.playerHitInvuln = 0.55;
    this.sound.playPlayerHit();
    this.emitNetEvent({ kind: 'sfx', sound: 'playerHit' });
    if (!ignoreInvuln) this.callbacks.onCameraShake(0.32);
    this.emitFloatText(this.playerX, 2.3, this.playerZ, `-${finalDmg}`, 'crit');

    if (run.stats.hp <= 0) {
      if (run.tryTriggerLastChance()) {
        this.playerHitInvuln = 1.6;
        this.sound.playLevelUp();
        this.emitNetEvent({ kind: 'sfx', sound: 'levelUp' });
        this.emitShockDome(this.playerX, this.playerZ, 0xdfaf39, 6.5, 0.45);
        this.emitRing(this.playerX, this.playerZ, 0xd94f45, 0.9, 6.8, 0.42);
        this.emitBurst(this.playerX, 1.0, this.playerZ, 0xdfaf39, 20, 8.5);
        this.callbacks.onCameraShake(0.6);
        this.emitFloatText(this.playerX, 2.5, this.playerZ, 'L-AĦĦAR ĊANS! 1 HP!', 'heal');
        this.emitSpeech(this.playerX, 2.4, this.playerZ, 'L-aħħar ċans — għadni ħaj!', true, 2.4);
        for (const b of [...this.beggars]) {
          const dx = b.x - this.playerX;
          const dz = b.z - this.playerZ;
          const d = Math.hypot(dx, dz) || 0.01;
          if (d < 6.5) {
            this.damageBeggar(b, 20 * run.stats.damageMult, (dx / d) * 14, (dz / d) * 14, run, false);
          }
        }
        return;
      }
      if (run.revivalsLeft > 0) {
        run.revivalsLeft -= 1;
        run.stats.hp = Math.round(run.stats.maxHp * 0.5);
        this.playerHitInvuln = 2.6;
        this.sound.playLevelUp();
        this.emitNetEvent({ kind: 'sfx', sound: 'levelUp' });
        this.emitShockDome(this.playerX, this.playerZ, 0xffd94a, 9.5, 0.62);
        this.emitPillar(this.playerX, this.playerZ, 0x3ef29b, 1.5, 10.0, 0.6);
        this.emitRing(this.playerX, this.playerZ, 0xffd94a, 1.0, 10.0, 0.5);
        this.emitBurst(this.playerX, 1.0, this.playerZ, 0xffd94a, 30, 11.0);
        this.callbacks.onCameraShake(0.85);
        this.emitFloatText(this.playerX, 2.5, this.playerZ, 'SECOND BUS! REVIVED!', 'heal');
        this.emitSpeech(this.playerX, 2.4, this.playerZ, 'Il-linja li jmiss — għadni hawn!', true, 2.4);
        for (const b of [...this.beggars]) {
          const dx = b.x - this.playerX;
          const dz = b.z - this.playerZ;
          const d = Math.hypot(dx, dz) || 0.01;
          if (d < 9.5) {
            this.damageBeggar(b, 45 * run.stats.damageMult, (dx / d) * 18, (dz / d) * 18, run, true);
          }
        }
        return;
      }
      if (run.tryTriggerExtraLife()) {
        this.playerHitInvuln = 2.6;
        this.sound.playLevelUp();
        this.emitNetEvent({ kind: 'sfx', sound: 'levelUp' });
        this.emitShockDome(this.playerX, this.playerZ, 0xff7b54, 9.5, 0.62);
        this.emitPillar(this.playerX, this.playerZ, 0xd94f45, 1.5, 10.0, 0.6);
        this.emitRing(this.playerX, this.playerZ, 0xff7b54, 1.0, 10.0, 0.5);
        this.emitBurst(this.playerX, 1.0, this.playerZ, 0xff7b54, 30, 11.0);
        this.callbacks.onCameraShake(0.85);
        this.emitFloatText(this.playerX, 2.5, this.playerZ, 'ĦAJJA ŻEJDA! 2ND LIFE!', 'heal');
        this.emitSpeech(this.playerX, 2.4, this.playerZ, 'Ħajja żejda — oqgħod attent!', true, 2.4);
        for (const b of [...this.beggars]) {
          const dx = b.x - this.playerX;
          const dz = b.z - this.playerZ;
          const d = Math.hypot(dx, dz) || 0.01;
          if (d < 9.5) {
            this.damageBeggar(b, 35 * run.stats.damageMult, (dx / d) * 18, (dz / d) * 18, run, false);
          }
        }
        return;
      }
      if (this.coopPeers.size > 0) {
        this.playerDowned = true;
        this.playerReviveProgress = 0;
        this.emitSpeech(this.playerX, 2.3, this.playerZ, 'Għajnuna! Qabżuni!', true, 2.5);
        this.checkAllDowned();
      } else {
        this.callbacks.onPlayerDied();
      }
    }
  }

  private damagePeer(peer: CoopPeerState, rawDmg: number, ignoreInvuln = false, nightMode = false): void {
    if (peer.downed) return;
    if (!ignoreInvuln && peer.hitInvuln > 0) return;
    const coopDmgMult = this.coopPeers.size > 0 ? 0.88 : 1.0;
    const finalDmg = Math.max(
      ignoreInvuln ? 1 : 2,
      Math.round(rawDmg * (nightMode ? 2.0 : 1.0) * coopDmgMult * peer.incomingDamageMult - (ignoreInvuln ? 0 : peer.armor))
    );
    peer.damageTaken += finalDmg;
    peer.hp = Math.max(0, peer.hp - finalDmg);
    if (!ignoreInvuln) peer.hitInvuln = 0.55;
    this.emitNetEvent({ kind: 'sfx', sound: 'playerHit' });
    this.emitFloatText(peer.x, 2.3, peer.z, `-${finalDmg}`, 'crit');

    if (peer.hp <= 0) {
      peer.downed = true;
      peer.reviveProgress = 0;
      this.emitSpeech(peer.x, 2.3, peer.z, 'Għajnuna! Qabżuni!', true, 2.5);
      this.checkAllDowned();
    }
  }

  private checkAllDowned(): void {
    if (this.coopPeers.size === 0) {
      if (this.playerDowned) this.callbacks.onPlayerDied();
      return;
    }
    if (!this.playerDowned) return;
    for (const p of this.coopPeers.values()) {
      if (!p.downed) return;
    }
    this.callbacks.onPlayerDied();
  }

  private updatePickups(dt: number, run: RunState): void {
    if (this.playerDowned && this.coopPeers.size === 0) return;
    const pickups = this.effects.pickups;
    for (let i = pickups.length - 1; i >= 0; i--) {
      const pk = pickups[i];
      pk.life -= dt;
      if (pk.life <= 0) {
        this.effects.removePickupAt(i);
        continue;
      }

      // Check closest standing student (host or peer)
      const nearest = this.getNearestStandingStudent(pk.x, pk.z);
      const dx = nearest.x - pk.x;
      const dy = nearest.y - (pk.y ?? 0);
      const dz = nearest.z - pk.z;
      const horizDist = Math.hypot(dx, dz) || 0.001;
      const dist3d = Math.hypot(dx, dy, dz) || 0.001;

      if (pk.magnetized || (Math.abs(dy) <= 1.85 && horizDist < run.stats.pickupRadius)) {
        const pull = pk.magnetized ? 34 : 14 + (run.stats.pickupRadius - horizDist) * 2.5;
        pk.x += (dx / dist3d) * pull * dt;
        pk.y = (pk.y ?? 0) + (dy / dist3d) * pull * dt;
        pk.z += (dz / dist3d) * pull * dt;
        pk.mesh.position.x = pk.x;
        pk.mesh.position.z = pk.z;
      }

      if (dist3d < 1.05 && Math.abs(dy) < 1.6) {
        this.effects.removePickupAt(i);
        const pickerId = nearest.kind === 'peer' && nearest.peer ? nearest.peer.id : this.hostId;
        if (pk.kind !== 'xp' && pk.kind !== 'euro') {
          run.recordPickup(pk.kind);
        }
        if (pk.kind === 'xp') {
          this.sound.playPickupXp();
          this.emitNetEvent({ kind: 'sfx', sound: 'pickupXp' });
          run.score += 5;
          if (run.addXp(pk.value)) {
            this.sound.playLevelUp();
            this.emitNetEvent({ kind: 'sfx', sound: 'levelUp' });
            if (run.pendingLevelUps > 0) {
              this.callbacks.onLevelUp();
              return;
            } else if (run.pendingPostCapShop) {
              run.pendingPostCapShop = false;
              this.callbacks.onPostCapShop();
              return;
            }
          }
        } else if (pk.kind === 'euro') {
          this.sound.playPickupEuro();
          this.emitNetEvent({ kind: 'sfx', sound: 'pickupEuro' });
          const gained = run.addEuros(pk.value);
          run.score += 15;
          if (gained > 0) {
            this.emitFloatText(nearest.x, 2.2, nearest.z, `+€${gained}`, 'euro');
          } else {
            this.emitFloatText(nearest.x, 2.2, nearest.z, `+€0.${Math.round(pk.value * 28)}`, 'euro');
          }
        } else if (pk.kind === 'cigarette') {
          this.sound.playPickupXp();
          this.emitNetEvent({ kind: 'sfx', sound: 'pickupXp' });
          if (nearest.kind === 'peer' && nearest.peer) {
            nearest.peer.cigSpeedTimer = 12.0;
          } else {
            run.applyCigaretteBuff();
          }
          this.emitBurst(nearest.x, 0.9, nearest.z, 0xd9e0e6, 14, 5.5);
          this.emitFloatText(nearest.x, 2.3, nearest.z, '🚬 SIGARETT!', 'heal');
          this.emitPickupBanner('🚬 SIGARETT!', '', 'cig');
        } else if (pk.kind === 'skateboard') {
          this.sound.playActiveSkill();
          this.emitNetEvent({ kind: 'sfx', sound: 'skill' });
          if (nearest.kind === 'peer' && nearest.peer) {
            if (nearest.peer.scooterSpeedTimer <= 0) {
              nearest.peer.skateSpeedTimer = 13.0;
            }
          } else {
            run.applySkateboardBuff();
          }
          this.emitShockDome(nearest.x, nearest.z, 0xe64833, 4.5, 0.38);
          this.emitBurst(nearest.x, 0.8, nearest.z, 0x57d4ff, 22, 9.5);
          this.emitShake(0.45);
          this.emitFloatText(nearest.x, 2.4, nearest.z, '🛹 SKATEBOARD!', 'crit');
          this.emitPickupBanner('🛹 SKATEBOARD!', '', 'skate');
        } else if (isMonster(pk.kind)) {
          const boost = nearest.peer?.monster ?? run.monster;
          boost.collect(pk.kind);
          this.sound.playActiveSkill();
          this.emitNetEvent({ kind: 'sfx', sound: 'skill' });
          const label = 'Monster ' + MONSTER_FLAVOURS[boost.flavour ?? pk.kind].name;
          this.emitFloatText(nearest.x, 2.6, nearest.z, '⚡ ' + boost.speed + '×', 'crit');
          this.emitPickupBanner(label, boost.speed + '× attack speed for ' + MONSTER_SECONDS + 's', 'skate');
        } else if (pk.kind === 'e_scooter') {
          this.sound.playActiveSkill();
          this.emitNetEvent({ kind: 'sfx', sound: 'skill' });
          if (nearest.kind === 'peer' && nearest.peer) {
            nearest.peer.skateSpeedTimer = 0;
            nearest.peer.scooterSpeedTimer = 15.0;
          } else {
            run.applyScooterBuff();
          }
          this.emitShockDome(nearest.x, nearest.z, 0x39ff88, 5.0, 0.42);
          this.emitBurst(nearest.x, 0.9, nearest.z, 0x39ff88, 24, 10.5);
          this.emitShake(0.5);
          this.emitFloatText(nearest.x, 2.4, nearest.z, '🛴 E-SCOOTER!', 'crit');
          this.emitPickupBanner('🛴 E-SCOOTER!', '', 'skate');
        } else if (pk.kind === 'bcrs_ticket') {
          this.sound.playLevelUp();
          this.emitNetEvent({ kind: 'sfx', sound: 'levelUp' });
          run.addEuros(1);
          run.score += 50;
          for (const other of this.effects.pickups) {
            if (other.kind === 'xp' || other.kind === 'euro') {
              other.magnetized = true;
            }
          }
          this.emitShockDome(nearest.x, nearest.z, 0x26d97f, 8.5, 0.52);
          this.emitRing(nearest.x, nearest.z, 0x26d97f, 0.8, 9.0, 0.45);
          this.emitBurst(nearest.x, 1.0, nearest.z, 0x3ef29b, 26, 9.5);
          this.emitShake(0.55);
          this.emitFloatText(nearest.x, 2.4, nearest.z, '♻️ BCRS MAGNET!', 'heal');
          this.emitPickupBanner('♻️ BCRS MAGNET!', '', 'magnet');
        } else if (pk.kind === 'imqaret') {
          this.sound.playHeal();
          this.sound.playLevelUp();
          this.emitNetEvent({ kind: 'sfx', sound: 'heal' });
          this.emitRing(nearest.x, nearest.z, 0xffd94a, 0.7, 5.5, 0.42);
          this.emitBurst(nearest.x, 1.0, nearest.z, 0xffd94a, 24, 8.5);
          this.emitShake(0.45);
          if (nearest.kind === 'host') {
            run.heal(run.stats.maxHp);
            this.emitFloatText(this.playerX, 2.4, this.playerZ, '🍯 IMQARET!', 'heal');
          } else if (nearest.peer) {
            nearest.peer.hp = nearest.peer.maxHp;
            this.emitFloatText(nearest.x, 2.4, nearest.z, '🍯 IMQARET!', 'heal');
          }
          if (nearest.kind === 'host' && run.activeSetCounts.street_food >= 3) {
            const wide = run.activeSetCounts.street_food >= 4;
            this.effects.spawnHazardZone('grease_slick', nearest.x, nearest.z, wide ? 6.8 : 4.6, (wide ? 32 : 24) * run.stats.damageMult, 6.5, true, pickerId, 'set_street_food', nearest.y);
            this.emitNetEvent({ kind: 'grease_slick', x: nearest.x, z: nearest.z });
          }
          this.emitPickupBanner('🍯 IMQARET!', '', 'imqaret');
        } else if (pk.kind === 'boss_chest') {
          run.bossChestsOpenedInRun += 1;
          this.sound.playLevelUp();
          this.emitNetEvent({ kind: 'sfx', sound: 'levelUp' });
          this.emitShockDome(nearest.x, nearest.z, 0xdfaf39, 7.2, 0.5);
          this.emitRing(nearest.x, nearest.z, 0xffd94a, 0.8, 7.5, 0.45);
          this.emitBurst(nearest.x, 1.2, nearest.z, 0xdfaf39, 28, 9.5);
          this.emitShake(0.65);
          this.emitFloatText(nearest.x, 2.5, nearest.z, '🎁 BOSS CHEST!', 'euro');
          this.callbacks.onBossChestPickup();
          return;
        } else if (pk.kind === 'carrot') {
          this.sound.playHorseNeigh();
          this.emitNetEvent({ kind: 'sfx', sound: 'horseNeigh' });
          this.emitShake(2.2);
          const dirX = run.rng.chance(0.5) ? 1 : -1;
          const dirZ = 0;
          this.effects.spawnKarozzinStampede(nearest.x, nearest.z, dirX, dirZ);
          this.emitNetEvent({ kind: 'karozzin_stampede', x: nearest.x, z: nearest.z, dirX, dirZ });
          this.activeStampedes.push({
            cx: nearest.x,
            cz: nearest.z,
            dirX,
            dirZ,
            elapsed: 0,
            duration: 5.1,
            shakeTimer: 0.25,
            ownerId: pickerId,
            hitTimers: new Map(),
          });
          this.emitFloatText(nearest.x, 2.5, nearest.z, '🐎 KAROZZIN!', 'crit');
          this.emitPickupBanner('🐎 KAROZZIN!', '', 'carrot');
        } else if (pk.kind === 'brick') {
          this.sound.playActiveSkill();
          this.emitNetEvent({ kind: 'sfx', sound: 'skill' });
          this.emitShake(0.8);
          const nearby = this.beggars.filter((b) => Math.hypot(b.x - nearest.x, b.z - nearest.z) <= 20);
          const chosen = nearby.length > 0 ? run.rng.pick(nearby) : this.beggars.length > 0 ? run.rng.pick(this.beggars) : null;
          const tx = chosen ? chosen.x : nearest.x;
          const tz = chosen ? chosen.z : nearest.z;
          this.effects.spawnApartmentDrop(tx, tz);
          this.emitNetEvent({ kind: 'apartment_drop', x: tx, z: tz });
          this.pendingApartments.push({ x: tx, z: tz, timer: 1.50, ownerId: pickerId });
          this.emitFloatText(nearest.x, 2.5, nearest.z, '🧱 APARTMENT!', 'crit');
          this.emitPickupBanner('🧱 APARTMENT!', '', 'brick');
        } else if (pk.kind === 'fireworks_box') {
          this.sound.playLevelUp();
          this.sound.playBuildingCrash();
          this.emitNetEvent({ kind: 'sfx', sound: 'buildingCrash' });
          this.emitShake(2.6);
          this.effects.spawnFestaFireworksNuke(nearest.x, nearest.z);
          this.emitNetEvent({ kind: 'festa_nuke', x: nearest.x, z: nearest.z });
          this.emitFloatText(nearest.x, 2.6, nearest.z, '🎆 KAXXA MURTALI!', 'crit');
          this.emitPickupBanner('🎆 KAXXA MURTALI!', '', 'fireworks');
          for (const b of [...this.beggars]) {
            if (b.def.isBoss) {
              const bossDmg = Math.max(450 * run.stats.damageMult, Math.round(b.maxHp * 0.35));
              this.damageBeggar(b, bossDmg, 0, 0, run, true, pickerId, 'pickups');
            } else {
              this.damageBeggar(b, b.hp + 999, 0, 0, run, true, pickerId, 'pickups');
            }
          }
        } else if (pk.kind === 'lottery_ticket') {
          this.sound.playLevelUp();
          this.emitNetEvent({ kind: 'sfx', sound: 'levelUp' });
          const isBossDrop = pk.value >= 2;
          const card = grantDroppedScratchCard(run.saveData, isBossDrop);
          if (card) {
            const def = SCRATCH_TICKETS[card.ticketId];
            saveProgress(run.saveData);
            this.emitBurst(nearest.x, 1.1, nearest.z, 0xdfaf39, 20, 8.0);
            this.emitFloatText(nearest.x, 2.4, nearest.z, `🎟️ ${def?.name ?? 'Scratch Card'}`, 'euro');
            this.emitPickupBanner(`🎟️ ${def?.name ?? 'Scratch Card'}`, '', 'gamble');
          } else {
            run.saveData.stipendju += 10;
            saveProgress(run.saveData);
            this.emitBurst(nearest.x, 1.1, nearest.z, 0xdfaf39, 14, 7.0);
            this.emitFloatText(nearest.x, 2.4, nearest.z, '🎟️ +10 🎓', 'euro');
            this.emitPickupBanner('🎟️ +10 Stipendju', '', 'gamble');
          }
        } else if (pk.kind === 'ingredient') {
          this.sound.playPickupEuro();
          this.emitNetEvent({ kind: 'sfx', sound: 'pickupEuro' });
          const allIngs = Object.values(INGREDIENTS);
          const pickedIng = run.rng.pick(allIngs);
          const qRoll = run.rng.next() + run.stats.luck * 0.2 + (pk.value >= 2 ? 0.25 : 0);
          const quality = qRoll > 0.92 ? 'artisan' : qRoll > 0.62 ? 'fresh' : 'standard';
          addInventoryItem(run.saveData, pickedIng.id, 1, quality);
          this.emitBurst(nearest.x, 0.9, nearest.z, 0x4cc9a7, 14, 6.0);
          this.emitFloatText(nearest.x, 2.3, nearest.z, `🧺 ${pickedIng.name}`, 'heal');
          this.emitPickupBanner(`🧺 ${pickedIng.name} (${QUALITY_META[quality].label})`, '', 'ingredient');
        } else {
          this.sound.playHeal();
          this.emitNetEvent({ kind: 'sfx', sound: 'heal' });
          let healedAmt = pk.value;
          if (nearest.kind === 'host') {
            healedAmt = run.heal(pk.value);
            this.emitFloatText(this.playerX, 2.2, this.playerZ, `+${healedAmt} Ħajja`, 'heal');
          } else if (nearest.peer) {
            const before = nearest.peer.hp;
            nearest.peer.hp = Math.min(nearest.peer.maxHp, nearest.peer.hp + pk.value);
            healedAmt = Math.round(nearest.peer.hp - before);
            this.emitFloatText(nearest.x, 2.2, nearest.z, `+${healedAmt} Ħajja`, 'heal');
          }
          if (nearest.kind === 'host' && run.activeSetCounts.street_food >= 3) {
            const wide = run.activeSetCounts.street_food >= 4;
            this.effects.spawnHazardZone('grease_slick', nearest.x, nearest.z, wide ? 6.8 : 4.6, (wide ? 32 : 24) * run.stats.damageMult, 6.5, true, pickerId, 'set_street_food', nearest.y);
            this.emitNetEvent({ kind: 'grease_slick', x: nearest.x, z: nearest.z });
          }
          this.emitPickupBanner(`🥟 +${Math.max(1, healedAmt)} Ħajja`, '', 'heal');
        }
      }
    }
  }

  private animateCharacter(
    vis: CharacterVisualHandle,
    walkPhase: number,
    facingAngle: number,
    flash: boolean,
    downed: boolean,
    opts?: { scooting?: boolean; skating?: boolean; smoking?: boolean; moving?: boolean; timeSec?: number; dt?: number }
  ): void {
    const scooting = Boolean(opts?.scooting && !downed);
    const skating = Boolean(opts?.skating && !scooting && !downed);
    const smoking = Boolean(opts?.smoking && !downed);
    const timeSec = opts?.timeSec ?? 0;
    const dt = opts?.dt ?? 0.016;

    if (vis.scooterGroup) {
      vis.scooterGroup.visible = scooting;
      if (scooting) {
        vis.scooterGroup.rotation.y = facingAngle;
      }
    }
    if (vis.rarityAuraGroup) {
      vis.rarityAuraGroup.visible = !downed;
      vis.rarityAuraGroup.rotation.y += dt * 1.4;
    }

    if (vis.skateboardGroup) {
      vis.skateboardGroup.visible = skating;
      if (skating) {
        vis.skateboardGroup.rotation.y = facingAngle;
        if (vis.skateboardWheels) {
          for (const w of vis.skateboardWheels) {
            w.rotation.x += dt * (opts?.moving ? 22 : 7);
          }
        }
      }
    }

    if (vis.cigaretteGroup) {
      vis.cigaretteGroup.visible = smoking;
      if (smoking && vis.cigEmber) {
        const glow = 1 + Math.sin(timeSec * 9.0) * 0.35;
        vis.cigEmber.scale.setScalar(glow);
      }
    }

    if (downed) {
      vis.bodyGroup.rotation.set(0.65, facingAngle, 0);
      vis.bodyGroup.position.y = -0.35;
      vis.leftLeg.rotation.x = 0;
      vis.rightLeg.rotation.x = 0;
      vis.leftArm.rotation.z = 0;
      vis.rightArm.rotation.z = 0;
    } else if (scooting) {
      const lean = Math.sin(timeSec * 8.0) * 0.05;
      vis.bodyGroup.rotation.set(0.10, facingAngle, lean);
      vis.bodyGroup.position.y = 0.14;
      vis.leftLeg.rotation.x = -0.14;
      vis.rightLeg.rotation.x = 0.22;
      vis.leftArm.rotation.x = -0.78;
      vis.rightArm.rotation.x = -0.78;
      vis.leftArm.rotation.z = -0.16;
      vis.rightArm.rotation.z = 0.16;
    } else if (skating) {
      const carve = Math.sin(timeSec * 7.5) * 0.14;
      vis.bodyGroup.rotation.set(0.14, facingAngle + 0.56, carve);
      vis.bodyGroup.position.y = 0.16 + Math.abs(Math.sin(timeSec * 7.5)) * 0.04;
      vis.leftLeg.rotation.x = 0.24;
      vis.rightLeg.rotation.x = -0.24;
      vis.leftArm.rotation.x = 0;
      vis.rightArm.rotation.x = 0;
      vis.leftArm.rotation.z = -0.58 - carve * 0.4;
      vis.rightArm.rotation.z = 0.58 - carve * 0.4;
    } else {
      vis.leftArm.rotation.z = 0;
      vis.rightArm.rotation.z = 0;
      vis.bodyGroup.rotation.z = 0;
      vis.bodyGroup.rotation.y = facingAngle;
      vis.bodyGroup.rotation.x = smoking ? Math.max(0, Math.sin(timeSec * 3.2)) * 0.06 : 0;
      const swing = Math.sin(walkPhase) * 0.45;
      vis.leftLeg.rotation.x = swing;
      vis.rightLeg.rotation.x = -swing;
      vis.leftArm.rotation.x = -swing * 0.7;
      vis.bodyGroup.position.y = Math.abs(Math.sin(walkPhase)) * 0.08;
    }

    for (let i = 0; i < vis.flashMaterials.length; i++) {
      vis.flashMaterials[i].emissive.setHex(flash ? 0xffffff : vis.baseEmissives[i]);
    }
  }

  private pointHitsProjectileObstacle(x: number, z: number, obstacles: readonly ArenaObstacle[], y = 0): boolean {
    for (const obs of obstacles) {
      if (obs.blocksProjectiles === false) continue;
      if (y > 1.0 && (obs.height ?? 2.5) < y + 0.5) continue;
      if (obs.kind === 'circle') {
        if ((x - obs.x) ** 2 + (z - obs.z) ** 2 < (obs.radius - 0.15) ** 2) return true;
      } else {
        if (x > obs.minX && x < obs.maxX && z > obs.minZ && z < obs.maxZ) return true;
      }
    }
    return false;
  }

  private pointHitsObstacle(x: number, z: number, obstacles: readonly ArenaObstacle[]): boolean {
    for (const obs of obstacles) {
      if (obs.kind === 'circle') {
        if ((x - obs.x) ** 2 + (z - obs.z) ** 2 < (obs.radius - 0.15) ** 2) return true;
      } else {
        if (x > obs.minX && x < obs.maxX && z > obs.minZ && z < obs.maxZ) return true;
      }
    }
    return false;
  }

  private resolveCollisions(
    x: number,
    z: number,
    radius: number,
    _bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
    obstacles: readonly ArenaObstacle[],
    prevX = x,
    prevZ = z,
    prevY = 0
  ): { x: number; y: number; z: number } {
    const elevated = this.arena.resolveElevationMovement
      ? this.arena.resolveElevationMovement(prevX, prevZ, prevY, x, z, radius)
      : { ...this.arena.constrainPoint(x, z, radius, this.arena.getZoneIndex()), y: 0 };
    let rx = elevated.x;
    let rz = elevated.z;
    const ry = elevated.y;

    for (const obs of obstacles) {
      if (ry > 1.0 && (obs.height ?? 2.5) < 3.5) continue;
      if (obs.kind === 'circle') {
        const dx = rx - obs.x;
        const dz = rz - obs.z;
        const dist = Math.hypot(dx, dz) || 0.001;
        const minD = obs.radius + radius;
        if (dist < minD) {
          rx = obs.x + (dx / dist) * minD;
          rz = obs.z + (dz / dist) * minD;
        }
      } else {
        const closestX = Math.max(obs.minX, Math.min(obs.maxX, rx));
        const closestZ = Math.max(obs.minZ, Math.min(obs.maxZ, rz));
        const dx = rx - closestX;
        const dz = rz - closestZ;
        const dist = Math.hypot(dx, dz);
        if (dist < radius) {
          if (dist > 0.0001) {
            rx = closestX + (dx / dist) * radius;
            rz = closestZ + (dz / dist) * radius;
          } else {
            rz = obs.maxZ + radius;
          }
        }
      }
    }

    if (this.arena.resolveElevationMovement) {
      return this.arena.resolveElevationMovement(prevX, prevZ, prevY, rx, rz, radius);
    }
    const constrained = this.arena.constrainPoint(rx, rz, radius, this.arena.getZoneIndex());
    return { x: constrained.x, y: 0, z: constrained.z };
  }
}

export function createTmBoothMesh(): THREE.Group {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.1, 2.55, 28),
    new THREE.MeshBasicMaterial({ color: 0x317c9c, side: THREE.DoubleSide, transparent: true, opacity: 0.82 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 1.4, 1.25),
    new THREE.MeshStandardMaterial({ color: 0x1e4f6e, roughness: 0.6 })
  );
  base.position.y = 0.7;
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.28, 1.3),
    new THREE.MeshStandardMaterial({ color: 0xf4e9d4, roughness: 0.5 })
  );
  stripe.position.y = 1.02;
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(2.05, 0.24, 1.55),
    new THREE.MeshStandardMaterial({ color: 0x262b35, roughness: 0.55 })
  );
  roof.position.y = 1.85;
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xffc83d })
  );
  beacon.name = 'tmBeacon';
  beacon.position.y = 2.18;
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 0.55, 8),
    new THREE.MeshStandardMaterial({ color: 0xd9e0e6, roughness: 0.4 })
  );
  post.position.set(1.25, 0.3, 0);
  g.add(ring, base, stripe, roof, beacon, post);
  return g;
}
