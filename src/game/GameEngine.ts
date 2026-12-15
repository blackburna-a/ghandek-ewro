import * as THREE from 'three';
import type {
  BeggarType,
  BossChestReward,
  ClassId,
  CursedDealId,
  DifficultyId,
  EndlessEscalationId,
  GameModeId,
  GameState,
  MapId,
  MetaUpgradeId,
  MiniObjectiveKind,
  MutatorId,
  NetEvent,
  NetMessage,
  NetRouteChoiceSummary,
  OzSofraDealId,
  PickupBannerTheme,
  PlayerCombatStats,
  PreRunDishSelection,
  RouteOption,
  RunCheckpoint,
  SaveData,
  ShopItem,
  TalLinjaModId,
  UpgradeOption,
  WeaponId,
  WeatherEventKind,
} from '../types';
import {
  FUN_MODE_MILESTONES,
  type FunModeId,
  META_UPGRADES,
  STUDENT_CLASSES,
  getMetaUpgradeCost,
  isFunSurvivalMode,
  isRelicUnlocked,
  isWeaponUnlocked,
} from '../data/config';
import { MAP_CONFIGS, MAP_ORDER } from '../data/maps';
import { ENDLESS_ESCALATIONS, TAL_LINJA_MODS, getDailyChallengeSpec } from '../data/roguelike';
import { buildKioskShopItems, buildVendorShopItems, RELICS, ROUTE_CHOICES, WEAPONS } from '../data/upgrades';
import { disposeObject3D } from '../data/artDirection';
import { AssetRegistry } from '../assets/AssetRegistry';
import { DetailedModelManager } from '../assets/DetailedModelManager';
import { MaltaDiorama } from '../scene/MaltaDiorama';
import type { GameArena } from '../scene/ArenaTypes';
import { VallettaArena } from '../scene/VallettaArena';
import { RabatSerkinArena } from '../scene/RabatSerkinArena';
import { UomCampusArena } from '../scene/UomCampusArena';
import { McastMostaArena } from '../scene/McastMostaArena';
import { AldoMoroArena } from '../scene/AldoMoroArena';
import { RahalGdidArena } from '../scene/RahalGdidArena';
import { MarsaParkRideArena } from '../scene/MarsaParkRideArena';
import { EffectsManager } from '../scene/EffectsManager';
import { SoundEngine } from '../audio/sound';
import {
  clearCheckpoint,
  loadSave,
  resetAllSaveData,
  saveCheckpoint,
  saveProgress,
  unlockEverythingSave,
} from '../utils/storage';
import { randomSeedCode } from '../utils/rng';
import { MultiplayerManager } from '../net/MultiplayerManager';
import { ClientMirror } from '../net/ClientMirror';
import { consumePreRunDishForRun, getDishInventoryQty, restoreActiveMealBuff } from './CookingSystem';
import { getClassCustomisation } from './EconomySystem';
import {
  awardClassMasteryXp,
  claimAchievementReward,
  evaluateAchievements,
  getClassMasteryEntry,
  rollBossChestRewards,
} from './ProgressionSystem';
import { recordRunQuestProgress } from './QuestSystem';
import { RunState } from './RunState';
import { CombatSystem } from './CombatSystem';
import { WaveDirector } from './WaveDirector';

export interface EngineCallbacks {
  onStateChanged: (state: GameState) => void;
  onAnnouncement: (title: string, subtitle: string) => void;
  onPickupBanner: (title: string, subtitle: string, theme: PickupBannerTheme) => void;
  onLevelUpChoices: (choices: UpgradeOption[]) => void;
  onRouteChoices: (choices: RouteOption[]) => void;
  onShopOpened: (items: ShopItem[]) => void;
  onHudTick: () => void;
  onSaveChanged: () => void;
  onLobbyChanged: () => void;
  onLevelUpTimerTick: (secondsLeft: number) => void;
  onMapSelectHoverChanged?: (hoveredMap: MapId | null) => void;
  onWebglContextChange?: (lost: boolean) => void;
}

const KONAMI_SEQUENCE = [
  'ArrowUp',
  'ArrowUp',
  'ArrowDown',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowLeft',
  'ArrowRight',
  'KeyB',
  'KeyA',
];

export class GameEngine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly maltaDiorama: MaltaDiorama;
  private arenas: Partial<Record<MapId, GameArena>> = {};
  activeArena: GameArena;
  readonly effects: EffectsManager;
  readonly sound: SoundEngine;
  readonly combat: CombatSystem;
  readonly waveDirector: WaveDirector;
  readonly net: MultiplayerManager;
  readonly clientMirror: ClientMirror;
  readonly isMobile: boolean;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly warmRimLight: THREE.DirectionalLight;
  private readonly playerNightLight: THREE.PointLight;

  saveData: SaveData;
  state: GameState = 'TITLE';
  run: RunState | null = null;
  selectedDifficulty: DifficultyId = 'rush_hour';
  selectedClass: ClassId = 'sports';
  selectedMap: MapId = 'valletta';
  selectedGameMode: GameModeId = 'standard_10m';
  pendingDishSelection: PreRunDishSelection | null = null;
  nightMode = false;
  selectedMutators: MutatorId[] = [];
  isDailyRun = false;
  private preDailySelection: {
    classId: ClassId;
    mapId: MapId;
    difficulty: DifficultyId;
    gameMode: GameModeId;
    nightMode: boolean;
    mutators: MutatorId[];
    seed: string;
  } | null = null;
  hoveredMap: MapId | null = null;
  seedInput = randomSeedCode();
  playerName = `Student-${Math.floor(10 + Math.random() * 89)}`;
  joinRoomInput = '';
  waitingForTeammates = false;
  pausedByName = '';
  hostModalLabel = '';
  fullMapPaused = false;

  currentUpgradeChoices: UpgradeOption[] = [];
  currentRouteChoices: RouteOption[] = [];
  currentNetRouteChoices: NetRouteChoiceSummary[] = [];
  currentShopItems: ShopItem[] = [];
  currentShopReason: 'zone' | 'level_cap' | 'vendor' = 'zone';
  currentBossChestRewards: BossChestReward[] = [];
  currentEscalationChoices: EndlessEscalationId[] = [];
  currentFlowerCostEuros = 25;
  gamepadConnected = false;
  lastRunMasteryReport: {
    classId: ClassId;
    xpGained: number;
    levelBefore: number;
    levelAfter: number;
    unlockedAlt: boolean;
  } | null = null;
  lastRunNewAchievements: string[] = [];
  lastRunFunUnlocks: string[] = [];

  private readonly callbacks: EngineCallbacks;
  private readonly fadeEl: HTMLDivElement;

  private zoomTimer = 0;
  private titleSwayTime = 0;
  private zoomSwapped = false;
  private readonly zoomStartPos = new THREE.Vector3();
  private readonly zoomStartLook = new THREE.Vector3();
  private readonly cameraLookCurrent = new THREE.Vector3(-1.4, 1.35, -1.5);
  private cameraShake = 0;
  private cameraZoom = 1.0;
  private targetCameraZoom = 1.0;

  private keys = new Set<string>();
  private konamiIndex = 0;
  private virtualMoveX = 0;
  private virtualMoveZ = 0;
  private pendingTouchDash = false;
  private pendingTouchSkill = false;
  private lastPinchDist: number | null = null;
  private dioramaDragActive = false;
  private dioramaLastX = 0;
  private dioramaDragDist = 0;
  private dioramaAngularVel = 0;
  private mouseNdc = new THREE.Vector2(0, 0);
  private mouseFiring = false;
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private aimWorldPoint = new THREE.Vector3(0, 0, 0);
  private readonly projScreenVec = new THREE.Vector3();

  private rafId = 0;
  private bgTimerId: number | null = null;
  private lastTime = 0;
  private webglContextLost = false;
  private lastStepTimestamp = 0;
  private windowFocused = true;
  private hudAccum = 0;
  private checkpointAccum = 0;
  private snapshotAccum = 0;
  private clientInputAccum = 0;
  private endSummaryStipendju = 0;
  private lastRunCombatStats: PlayerCombatStats[] = [];
  private prevGamepadDash = false;
  private prevGamepadSkill = false;
  private prevGamepadPause = false;

  // Co-op barriers & timers
  levelUpTimeLeft = 30.0;
  private pendingLevelUpPeers = new Map<string, UpgradeOption[]>();
  private hostLevelUpPicked = false;
  private teamLevelUpDeadline = 0;

  private pendingShopPeers = new Set<string>();
  private peerShopItems = new Map<string, ShopItem[]>();
  private hostShopDone = false;
  private teamShopDeadline = 0;

  private pendingNetAnnouncements: NetEvent[] = [];
  private lastBusTriggeredSent = false;
  private lastClientBusTriggered = false;
  private lastClientEndlessMode = false;
  private currentRunIsSolo = true;
  private bankedSummary: {
    kills: number;
    bossKills: number;
    score: number;
    durationSec: number;
    damageDealt: number;
    damageTaken: number;
    coinsPicked: number;
    stipendjuEarned: number;
    super5Progressed: boolean;
  } | null = null;

  constructor(
    canvasContainer: HTMLElement,
    overlayLayer: HTMLDivElement,
    fadeEl: HTMLDivElement,
    callbacks: EngineCallbacks
  ) {
    this.saveData = loadSave();
    evaluateAchievements(this.saveData);
    this.syncDetailedModelsSetting();
    this.selectedMap = this.saveData.selectedMap ?? 'valletta';
    this.nightMode = Boolean(this.saveData.nightMode);
    this.selectedMutators = [...(this.saveData.activeMutators ?? [])];
    this.callbacks = callbacks;
    this.fadeEl = fadeEl;
    this.isMobile =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 900);
    if (this.isMobile && this.saveData.totalRuns === 0) {
      this.saveData.autoAim = true;
    }

    if (typeof window !== 'undefined') {
      const savedName = window.localStorage.getItem('ghandek_ewro_nick');
      if (savedName) this.playerName = savedName;
      const params = new URLSearchParams(window.location.search);
      const roomParam = params.get('room');
      if (roomParam) {
        this.joinRoomInput = roomParam.trim().toUpperCase().slice(0, 8);
      }
    }

    this.sound = new SoundEngine(this.saveData.muted);

    this.renderer = new THREE.WebGLRenderer({ antialias: !this.isMobile, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.0 : 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = this.isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    canvasContainer.appendChild(this.renderer.domElement);
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.webglContextLost = true;
      if (this.net.role === 'solo' && this.run && this.state === 'PLAYING') {
        this.clearHeldMovementInput();
        this.writeSoloCheckpoint();
      }
      this.callbacks.onWebglContextChange?.(true);
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.webglContextLost = false;
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.callbacks.onWebglContextChange?.(false);
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcce7f7);
    this.scene.fog = new THREE.Fog(0xd0e9f7, 95, 500);

    const initPortrait = window.innerWidth / Math.max(1, window.innerHeight) < 0.85;
    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.35, 1200);
    this.camera.position.set(-1.6, initPortrait ? 14.5 : 9.6, initPortrait ? 37.5 : 22.8);
    this.camera.lookAt(this.cameraLookCurrent);

    this.hemiLight = new THREE.HemisphereLight(0xfff6dc, 0x3b6e8c, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1cc, 1.55);
    this.sunLight.position.set(28, 44, 22);
    this.sunLight.castShadow = true;
    const shadowRes = this.isMobile ? 512 : 2048;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 220;
    this.sunLight.shadow.camera.left = -85;
    this.sunLight.shadow.camera.right = 85;
    this.sunLight.shadow.camera.top = 140;
    this.sunLight.shadow.camera.bottom = -115;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    this.warmRimLight = new THREE.DirectionalLight(0xffcf88, 0.55);
    this.warmRimLight.position.set(55, 22, -75);
    this.scene.add(this.warmRimLight);

    this.playerNightLight = new THREE.PointLight(0xffd78c, 0, 28, 1.4);
    this.playerNightLight.position.set(0, 5.5, 0);
    this.scene.add(this.playerNightLight);

    this.maltaDiorama = new MaltaDiorama();
    this.maltaDiorama.setNightMode(this.nightMode);
    document.body.classList.toggle('night-mode', this.nightMode);
    this.scene.add(this.maltaDiorama.root);
    this.applyDioramaAtmosphere(this.nightMode);

    this.activeArena = this.getOrCreateArena('valletta');
    void AssetRegistry.getInstance().preloadAll();

    this.effects = new EffectsManager(overlayLayer);
    this.effects.setEffectOpacity(this.saveData.effectOpacity ?? 1);
    this.effects.root.visible = false;
    this.scene.add(this.effects.root);

    this.clientMirror = new ClientMirror(this.effects, this.sound);
    this.clientMirror.root.visible = false;
    this.scene.add(this.clientMirror.root);

    this.combat = new CombatSystem(this.activeArena, this.effects, this.sound, {
      onLevelUp: () => this.openLevelUpModal(),
      onPostCapShop: () => this.openPostCapShopModal(),
      onVendorInteract: () => this.openVendorShop(),
      onOzSofraInteract: () => this.openOzSofraModal(),
      onTmCheckpointInteract: () => this.openTmCheckpointModal(),
      onFlowerSellerInteract: () => this.openFlowerSellerModal(),
      onMiniObjectiveCompleted: (kind) => this.handleMiniObjectiveCompleted(kind),
      onBossChestPickup: () => this.openBossChestModal(),
      onWeatherChanged: (kind) => this.handleWeatherChanged(kind),
      onAnnouncement: (t, s) => {
        this.callbacks.onAnnouncement(t, s);
        if (this.net.role === 'host') {
          this.pendingNetAnnouncements.push({ kind: 'announcement', title: t, subtitle: s });
        }
      },
      onPickupBanner: (t, s, theme) => {
        this.callbacks.onPickupBanner(t, s, theme);
      },
      onPlayerDied: () => this.finishRun(false),
      onBossDefeated: (type) => {
        if (this.run) this.waveDirector.onBossDefeated(type, this.run);
      },
      onBeggarEncountered: (type) => this.recordDiscoveredBeggar(type),
      onCameraShake: (amt) => {
        this.cameraShake = Math.max(this.cameraShake, amt);
      },
      isPointOnScreen: (x, z) => this.isPointOnScreen(x, z),
    });
    this.combat.actorGroup.visible = false;
    this.scene.add(this.combat.actorGroup);

    this.waveDirector = new WaveDirector(this.activeArena, this.combat, {
      onAnnouncement: (t, s) => {
        this.callbacks.onAnnouncement(t, s);
        if (this.net.role === 'host') {
          this.pendingNetAnnouncements.push({ kind: 'announcement', title: t, subtitle: s });
        }
      },
      onZoneCleared: () => this.openRouteChoiceModal(),
      onEndlessEscalation: () => this.openEndlessEscalationModal(),
      onBusArrived: () => {
        this.sound.playBusArrival();
        if (this.net.role === 'host') {
          this.pendingNetAnnouncements.push({ kind: 'sfx', sound: 'bus' });
        }
      },
      onVictoryBoarded: () => this.finishRun(true),
    });

    this.net = new MultiplayerManager({
      onLobbyUpdated: () => this.callbacks.onLobbyChanged(),
      onMessage: (fromPeerId, msg) => this.handleNetMessage(fromPeerId, msg),
      onPeerDisconnected: (peerId) => {
        this.combat.removePeer(peerId);
        this.run?.setCoopPlayerCount(1 + this.combat.coopPeers.size);
        if (this.pendingLevelUpPeers.delete(peerId)) {
          this.checkTeamLevelUpComplete();
        }
        this.peerShopItems.delete(peerId);
        if (this.pendingShopPeers.delete(peerId)) {
          this.checkTeamShopComplete();
        }
      },
      onHostDisconnected: (reason) => {
        this.callbacks.onAnnouncement('Disconnected', reason);
        if (this.state !== 'TITLE' && this.state !== 'MENU') {
          this.abandonRunToMenu();
        }
      },
    });

    this.bindInput();
  }

  startLoop(): void {
    this.lastTime = performance.now();
    this.lastStepTimestamp = this.lastTime;
    const tick = (now: number) => {
      if (this.webglContextLost && this.net.role === 'solo') {
        this.lastTime = now;
        this.lastStepTimestamp = now;
        this.rafId = requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.lastStepTimestamp = now;
      try {
        this.update(dt);
        if (!this.webglContextLost) {
          this.renderer.render(this.scene, this.camera);
        }
      } catch (err) {
        console.error('[GameLoop]', err);
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);

    // Fallback background ticker when "Run Unfocused" is enabled OR in multiplayer (locked ON)
    this.bgTimerId = window.setInterval(() => {
      if (this.webglContextLost && this.net.role === 'solo') {
        this.lastTime = performance.now();
        this.lastStepTimestamp = this.lastTime;
        return;
      }
      const mustRunInBg = this.saveData.runInBackground || this.net.role !== 'solo';
      if (!mustRunInBg) return;
      if (!document.hidden && this.windowFocused) return;
      const now = performance.now();
      const elapsed = (now - this.lastStepTimestamp) / 1000;
      if (elapsed >= 0.045) {
        const dt = Math.min(0.1, elapsed);
        this.lastStepTimestamp = now;
        this.lastTime = now;
        this.update(dt);
      }
    }, 50);
  }

  dispose(): void {
    this.net.leaveRoom(false);
    cancelAnimationFrame(this.rafId);
    if (this.bgTimerId !== null) clearInterval(this.bgTimerId);
  }

  setPlayerName(name: string): void {
    this.playerName = name.slice(0, 18);
    try {
      window.localStorage.setItem('ghandek_ewro_nick', this.playerName);
    } catch {
      // ignore
    }
    this.net.updateLocalProfile(
      this.playerName,
      this.selectedClass,
      getClassCustomisation(this.saveData, this.selectedClass)
    );
  }

  setSelectedClass(classId: ClassId): void {
    this.selectedClass = classId;
    this.net.updateLocalProfile(
      this.playerName,
      classId,
      getClassCustomisation(this.saveData, classId)
    );
  }

  notifySaveMutated(skipUiRerender = false): void {
    this.net.updateLocalProfile(
      this.playerName,
      this.selectedClass,
      getClassCustomisation(this.saveData, this.selectedClass),
      skipUiRerender
    );
    if (!skipUiRerender) {
      this.callbacks.onSaveChanged();
    }
  }

  getLevelUpDuration(): number {
    return this.net.role !== 'solo' && this.combat.coopPeers.size > 0 ? 15.0 : 30.0;
  }

  discardActiveCheckpoint(): void {
    this.saveData = clearCheckpoint(this.saveData, true);
    this.callbacks.onSaveChanged();
  }

  resumeFromCheckpoint(): boolean {
    const cp = this.saveData.activeCheckpoint;
    if (!cp || cp.consumed || this.net.role !== 'solo') return false;
    this.sound.playZoomStart();
    const restoredMode: GameModeId = cp.gameMode ?? (cp.endlessMode ? 'endless' : 'standard_10m');
    const restoredMutators = [...(cp.mutators ?? this.selectedMutators)];
    this.selectedMap = cp.mapId;
    this.selectedDifficulty = cp.difficulty;
    this.selectedClass = cp.classId;
    this.selectedGameMode = restoredMode;
    this.nightMode = cp.nightMode;
    this.isDailyRun = Boolean(cp.isDailyChallenge);
    this.selectedMutators = restoredMutators;
    if (cp.seed) {
      this.seedInput = cp.seed;
    }

    this.activateArena(cp.mapId);
    const mealBuff = restoreActiveMealBuff(cp.activeDishId, cp.activeDishQuality);
    const masteryEntry = getClassMasteryEntry(this.saveData, cp.classId);
    const resumedDailyDateKey = cp.isDailyChallenge
      ? (cp.dailyDateKey ?? getDailyChallengeSpec(new Date(cp.createdAt)).dateKey)
      : undefined;
    this.run = new RunState(
      cp.seed || randomSeedCode(),
      cp.difficulty,
      cp.classId,
      this.saveData,
      cp.mapId,
      cp.nightMode,
      mealBuff,
      {
        mutators: restoredMutators,
        isDailyChallenge: Boolean(cp.isDailyChallenge),
        dailyDateKey: resumedDailyDateKey,
        useAltSpecial: masteryEntry.useAltSpecial,
        classMasteryLevel: masteryEntry.level,
        coopUniqueClasses: 1,
        gameMode: restoredMode,
      }
    );
    this.run.elapsedSec = cp.elapsedSec;
    this.run.level = cp.level;
    this.run.xp = cp.xp;
    this.run.xpToNext = this.run.computeXpToNext(cp.level);
    this.run.euros = cp.euros;
    this.run.kills = cp.kills;
    this.run.score = cp.score;
    this.run.bossKills = cp.bossKills ?? 0;
    this.run.endlessMode = Boolean(cp.endlessMode || restoredMode === 'endless');
    this.run.endlessWave = cp.endlessWave ?? (this.run.endlessMode ? 1 : 0);
    this.run.zoneIndex = cp.zoneIndex ?? (cp.mapId === 'valletta' && this.run.endlessMode ? 2 : 0);
    this.run.waveNumber = cp.waveNumber ?? 1;
    this.run.pendingLevelUps = cp.pendingLevelUps ?? 0;
    this.run.ozSofraDeals = [...(cp.ozSofraDeals ?? [])];
    this.run.cursedDeals = [...(cp.cursedDeals ?? [])];
    this.run.endlessEscalations = [...(cp.endlessEscalations ?? [])];
    this.run.weapons.clear();
    this.run.weaponRarityMult.clear();
    for (const w of cp.weapons) {
      this.run.weapons.set(w.id, w.level);
      this.run.weaponRarityMult.set(w.id, w.rarityMult);
    }
    this.run.relics = [];
    this.run.relicLevels.clear();
    this.run.relicRarityMult.clear();
    for (const r of cp.relics) {
      this.run.relics.push(r.id);
      this.run.relicLevels.set(r.id, r.level);
      this.run.relicRarityMult.set(r.id, r.rarityMult);
    }
    this.run.tempSpeedBonus = cp.tempSpeedBonus ?? 0;
    this.run.tempMaxHpBonus = cp.tempMaxHpBonus ?? 0;
    this.run.tempArmorBonus = cp.tempArmorBonus ?? 0;
    this.run.tempDamageReduction = cp.tempDamageReduction ?? 0;
    this.run.tempHpRegenBonus = cp.tempHpRegenBonus ?? 0;
    this.run.tempDashCdrBonus = cp.tempDashCdrBonus ?? 0;
    this.run.evolutions = [...cp.evolutions];
    if (isFunSurvivalMode(this.run.gameMode)) {
      const msList = FUN_MODE_MILESTONES[this.run.gameMode];
      for (const m of msList) {
        if (cp.elapsedSec >= m.timeSec) this.run.awardedFunMilestones.add(m.timeSec);
      }
    }
    if (typeof cp.revivalsLeft === 'number') this.run.revivalsLeft = cp.revivalsLeft;
    if (typeof cp.lastChanceLeft === 'number') this.run.lastChanceLeft = cp.lastChanceLeft;
    if (typeof cp.extraLivesLeft === 'number') this.run.extraLivesLeft = cp.extraLivesLeft;
    this.run.extraLifeUsed = Boolean(cp.extraLifeUsed);
    this.run.recalculateStats(false);
    this.run.stats.hp = Math.max(1, Math.min(this.run.stats.maxHp, cp.hp));

    this.effects.clearAll();
    this.effects.setEffectOpacity(this.saveData.effectOpacity ?? 1);
    this.clientMirror.clear();
    this.combat.recordNetEvents = false;
    this.combat.initRun(this.run, this.net.members, this.net.localPeerId);
    this.waveDirector.restoreFromCheckpoint(this.run, cp);

    this.maltaDiorama.root.visible = false;
    this.activeArena.root.visible = true;
    this.effects.root.visible = true;
    this.combat.actorGroup.visible = true;
    this.clientMirror.root.visible = false;
    this.currentRunIsSolo = true;
    this.run.roseBlessings = cp.roseBlessings ?? 0;
    if (this.run.roseBlessings > 0) {
      this.run.recalculateStats(false);
    }
    this.bankedSummary = cp.bankedSummary
      ? { ...cp.bankedSummary, stipendjuEarned: cp.bankedSummary.stipendjuEarned ?? 0 }
      : null;
    this.waitingForTeammates = false;
    this.hostModalLabel = '';
    this.pausedByName = '';
    this.applyArenaAtmosphere(this.nightMode);
    this.checkpointAccum = 0;
    this.setState('PLAYING');
    if (this.run.pendingLevelUps > 0) {
      this.openLevelUpModal();
    } else {
      this.callbacks.onAnnouncement('🔄 Run Recovered!', `Resumed at Lv.${cp.level}`);
    }
    return true;
  }

  setSelectedDifficulty(diff: DifficultyId): void {
    this.selectedDifficulty = diff;
    this.net.updateHostSettings(diff, this.seedInput, this.selectedMap, this.nightMode, false, this.selectedMutators, this.selectedGameMode);
  }

  isMapUnlocked(mapId: MapId): boolean {
    const unlocked = this.saveData.unlockedMaps ?? ['valletta'];
    return unlocked.includes(mapId);
  }

  setSelectedMap(mapId: MapId): void {
    if (!this.isMapUnlocked(mapId)) return;
    this.selectedMap = mapId;
    this.saveData.selectedMap = mapId;
    saveProgress(this.saveData);
    this.maltaDiorama.setBeaconSelection(mapId, this.hoveredMap);
    this.net.updateHostSettings(this.selectedDifficulty, this.seedInput, mapId, this.nightMode, false, this.selectedMutators, this.selectedGameMode);
    this.callbacks.onSaveChanged();
  }

  setSelectedGameMode(mode: GameModeId): void {
    if (this.net.role === 'client') return;
    this.selectedGameMode = mode;
    this.net.updateHostSettings(this.selectedDifficulty, this.seedInput, this.selectedMap, this.nightMode, false, this.selectedMutators, mode);
    this.sound.playMenuClick();
    this.callbacks.onSaveChanged();
  }

  setNightMode(enabled: boolean): void {
    this.nightMode = enabled;
    this.saveData.nightMode = enabled;
    document.body.classList.toggle('night-mode', enabled);
    this.maltaDiorama.setNightMode(enabled);
    if (this.state === 'PLAYING') {
      this.applyArenaAtmosphere(enabled, this.run?.weatherEvent ?? 'none');
    } else if (
      this.state === 'TITLE' ||
      this.state === 'MENU' ||
      this.state === 'MAP_SELECT' ||
      this.state === 'DISH_SELECT'
    ) {
      this.applyDioramaAtmosphere(enabled);
    }
    saveProgress(this.saveData);
    this.net.updateHostSettings(this.selectedDifficulty, this.seedInput, this.selectedMap, enabled, false, this.selectedMutators, this.selectedGameMode);
    this.callbacks.onSaveChanged();
  }

  setSeedInput(seed: string, broadcast = true): void {
    this.seedInput = seed;
    if (broadcast) {
      this.net.updateHostSettings(this.selectedDifficulty, seed, this.selectedMap, this.nightMode, true, this.selectedMutators);
    }
  }

  setEffectOpacity(val: number, silent = false): void {
    const clamped = Math.max(0, Math.min(1, val));
    this.saveData.effectOpacity = clamped;
    this.effects.setEffectOpacity(clamped);
    saveProgress(this.saveData);
    if (!silent) {
      this.callbacks.onSaveChanged();
    }
  }

  handleWeatherChanged(kind: WeatherEventKind): void {
    this.applyArenaAtmosphere(Boolean(this.run?.nightMode), kind);
    this.callbacks.onHudTick();
  }

  toggleMutator(id: MutatorId): void {
    if (this.net.role === 'client') return;
    const idx = this.selectedMutators.indexOf(id);
    if (idx !== -1) {
      this.selectedMutators.splice(idx, 1);
    } else {
      this.selectedMutators.push(id);
    }
    this.saveData.activeMutators = [...this.selectedMutators];
    saveProgress(this.saveData);
    this.net.updateHostSettings(this.selectedDifficulty, this.seedInput, this.selectedMap, this.nightMode, false, this.selectedMutators);
    this.sound.playMenuClick();
    this.callbacks.onSaveChanged();
  }

  toggleClassAltSpecial(classId: ClassId): void {
    const entry = getClassMasteryEntry(this.saveData, classId);
    if (entry.level < 5) return;
    if (!this.saveData.classMastery) this.saveData.classMastery = {};
    this.saveData.classMastery[classId] = {
      xp: entry.xp,
      level: entry.level,
      useAltSpecial: !entry.useAltSpecial,
    };
    saveProgress(this.saveData);
    this.sound.playMenuClick();
    this.callbacks.onSaveChanged();
  }

  startDailyChallenge(): void {
    if (this.net.role === 'client') return;
    const spec = getDailyChallengeSpec();
    if (this.saveData.dailyBest?.dateKey === spec.dateKey && this.saveData.dailyBest?.completed) {
      this.callbacks.onAnnouncement('📅 Daily Challenge Complete', '');
      return;
    }
    if (!this.preDailySelection) {
      this.preDailySelection = {
        classId: this.selectedClass,
        mapId: this.selectedMap,
        difficulty: this.selectedDifficulty,
        gameMode: this.selectedGameMode,
        nightMode: this.nightMode,
        mutators: [...this.selectedMutators],
        seed: this.seedInput,
      };
    }
    this.selectedClass = spec.classId;
    this.selectedDifficulty = spec.difficulty;
    this.selectedMap = spec.mapId;
    this.selectedGameMode = spec.gameMode;
    this.nightMode = spec.nightMode;
    this.selectedMutators = [...spec.mutators];
    this.seedInput = spec.seed;
    if (this.net.role === 'host') {
      this.net.updateHostSettings(
        spec.difficulty,
        spec.seed,
        spec.mapId,
        spec.nightMode,
        true,
        spec.mutators,
        spec.gameMode
      );
    }
    this.startNewRun(spec.seed, spec.mapId, spec.nightMode, true, spec.gameMode, spec.dateKey);
  }

  private restorePreDailySelection(): void {
    if (!this.preDailySelection) return;
    const prev = this.preDailySelection;
    this.preDailySelection = null;
    this.selectedClass = this.saveData.unlockedClasses.includes(prev.classId)
      ? prev.classId
      : (this.saveData.unlockedClasses[0] ?? 'sports');
    this.selectedMap = this.isMapUnlocked(prev.mapId) ? prev.mapId : 'valletta';
    this.selectedDifficulty = prev.difficulty;
    this.selectedGameMode = prev.gameMode;
    this.nightMode = prev.nightMode;
    this.selectedMutators = [...prev.mutators];
    this.seedInput = prev.seed;
    if (this.net.role === 'host') {
      this.net.updateHostSettings(
        this.selectedDifficulty,
        this.seedInput,
        this.selectedMap,
        this.nightMode,
        true,
        this.selectedMutators,
        this.selectedGameMode
      );
    }
  }

  retryLastRun(): void {
    if (this.net.role === 'client') return;
    if (this.isDailyRun) {
      const spec = getDailyChallengeSpec();
      if (this.saveData.dailyBest?.dateKey === spec.dateKey && this.saveData.dailyBest?.completed) {
        this.abandonRunToMenu();
        this.callbacks.onAnnouncement('📅 Daily Challenge Complete', '');
        return;
      }
      this.startDailyChallenge();
      return;
    }
    this.restorePreDailySelection();
    this.startNewRun(randomSeedCode());
  }

  claimAchievement(achievementId: string): { ok: boolean; stipendju: number; gearName?: string } {
    const res = claimAchievementReward(this.saveData, achievementId);
    if (res.ok) {
      saveProgress(this.saveData);
      this.sound.playLevelUp();
      const label = res.gearName ? `+${res.stipendju} 🎓 & ${res.gearName}` : `+${res.stipendju} 🎓 Stipendju`;
      this.callbacks.onPickupBanner('🏅 MEDAL CLAIMED!', label, 'achievement');
      this.callbacks.onSaveChanged();
    }
    return res;
  }

  openOzSofraModal(): void {
    if (!this.run || this.state !== 'PLAYING' || this.net.role === 'client') return;
    this.sound.playMenuClick();
    this.setState('OZ_SOFRA');
  }

  pickOzSofraDeal(dealId: OzSofraDealId): boolean {
    if (!this.run || this.state !== 'OZ_SOFRA') return false;
    const applied = this.run.applyOzSofraDeal(dealId);
    if (!applied) return false;
    this.saveData.ozSofraDealsTaken = (this.saveData.ozSofraDealsTaken ?? 0) + 1;
    saveProgress(this.saveData);
    this.sound.playLevelUp();
    this.combat.dismissOzSofra(true);
    this.setState('PLAYING');
    this.callbacks.onHudTick();
    return true;
  }

  closeOzSofraModal(): void {
    if (this.state !== 'OZ_SOFRA') return;
    this.combat.dismissOzSofra(false);
    this.sound.playMenuClick();
    this.setState('PLAYING');
  }

  openTmCheckpointModal(): void {
    if (!this.run || this.state !== 'PLAYING' || this.net.role === 'client') return;
    this.sound.playMenuClick();
    this.setState('TM_CHECKPOINT');
  }

  pickCursedDeal(dealId: CursedDealId): boolean {
    if (!this.run || this.state !== 'TM_CHECKPOINT') return false;
    const applied = this.run.applyCursedDeal(dealId);
    if (!applied) return false;
    this.sound.playLevelUp();
    this.combat.dismissTmCheckpoint(true);
    this.setState('PLAYING');
    this.callbacks.onHudTick();
    return true;
  }

  closeTmCheckpointModal(): void {
    if (this.state !== 'TM_CHECKPOINT') return;
    this.combat.dismissTmCheckpoint(false);
    this.sound.playMenuClick();
    this.setState('PLAYING');
  }

  openFlowerSellerModal(): void {
    if (!this.run || this.state !== 'PLAYING' || this.net.role === 'client' || this.combat.coopPeers.size === 0) return;
    this.currentFlowerCostEuros = Math.max(25, Math.round(this.run.euros * 0.75));
    this.sound.playMenuClick();
    this.net.broadcast({ type: 'open_flower_seller', costEuros: this.currentFlowerCostEuros, wallet: this.run.euros });
    this.setState('FLOWER_SELLER');
  }

  buyFlowerRose(buyerName?: string): boolean {
    if (!this.run || this.state !== 'FLOWER_SELLER') return false;
    if (this.net.role === 'client') {
      if (this.run.euros < this.currentFlowerCostEuros) return false;
      this.net.sendToHost({ type: 'flower_seller_decision', buy: true });
      return true;
    }
    if (this.run.euros < this.currentFlowerCostEuros) return false;
    this.run.euros -= this.currentFlowerCostEuros;
    this.run.applyRoseBlessing();
    this.combat.applyPartyRoseBuff(this.run);
    this.combat.dismissFlowerSeller(true);
    const who = buyerName || this.playerName;
    this.net.broadcast({ type: 'close_flower_seller', bought: true, buyerName: who });
    this.callbacks.onPickupBanner('🌹 ROSE BLESSING!', `${who} bought roses for the whole squad!`, 'achievement');
    this.setState('PLAYING');
    this.callbacks.onHudTick();
    return true;
  }

  closeFlowerSellerModal(): void {
    if (this.state !== 'FLOWER_SELLER') return;
    if (this.net.role === 'client') {
      this.net.sendToHost({ type: 'flower_seller_decision', buy: false });
      return;
    }
    this.combat.dismissFlowerSeller(false);
    this.sound.playMenuClick();
    this.net.broadcast({ type: 'close_flower_seller', bought: false });
    this.setState('PLAYING');
  }

  openEndlessEscalationModal(): void {
    if (!this.run || this.state !== 'PLAYING' || this.net.role === 'client') return;
    const pool = ENDLESS_ESCALATIONS.map((e) => e.id).filter((id) => !this.run!.endlessEscalations.includes(id));
    if (pool.length === 0) return;
    this.currentEscalationChoices = this.run.rng.shuffle([...pool]).slice(0, 2);
    this.sound.playBossHorn();
    this.setState('ENDLESS_ESCALATION');
  }

  pickEndlessEscalation(escId: EndlessEscalationId): boolean {
    if (!this.run || this.state !== 'ENDLESS_ESCALATION') return false;
    const ok = this.run.applyEndlessEscalation(escId);
    if (!ok) return false;
    if (escId === 'permanent_fish_rain') {
      this.handleWeatherChanged('fish_rain');
    }
    const escDef = ENDLESS_ESCALATIONS.find((e) => e.id === escId);
    this.currentEscalationChoices = [];
    this.sound.playLevelUp();
    this.callbacks.onAnnouncement(`🔥 ${escDef?.name ?? escId}`, escDef?.boonDesc ?? '');
    this.setState('PLAYING');
    this.callbacks.onHudTick();
    return true;
  }

  closeEndlessEscalationModal(): void {
    if (this.state !== 'ENDLESS_ESCALATION') return;
    const first = this.currentEscalationChoices[0];
    if (first && this.run) {
      this.run.applyEndlessEscalation(first);
      if (first === 'permanent_fish_rain') {
        this.handleWeatherChanged('fish_rain');
      }
    }
    this.currentEscalationChoices = [];
    this.setState('PLAYING');
  }

  private handleMiniObjectiveCompleted(kind: MiniObjectiveKind): void {
    this.saveData.stipendju += 8;
    saveProgress(this.saveData);
    this.callbacks.onPickupBanner('🚌 OBJECTIVE CLEARED!', `+8 🎓 Stipendju${this.run?.gameMode === 'late_5m' ? ' & -15s Boss Timer' : ''}`, 'achievement');
    if (this.run?.gameMode === 'late_5m') {
      this.waveDirector.reduceNextBossTimer(15);
    }
    void kind;
  }

  openBossChestModal(): void {
    if (!this.run || this.state !== 'PLAYING' || this.net.role === 'client') return;
    this.currentBossChestRewards = rollBossChestRewards(this.run, this.saveData);
    this.saveData.bossChestsOpened = (this.saveData.bossChestsOpened ?? 0) + 1;
    saveProgress(this.saveData);
    this.sound.playLevelUp();
    this.setState('BOSS_CHEST');
  }

  closeBossChestModal(): void {
    if (this.state !== 'BOSS_CHEST') return;
    this.currentBossChestRewards = [];
    this.sound.playMenuClick();
    this.setState('PLAYING');
    this.callbacks.onHudTick();
  }

  sendCoopCallout(idx: number): void {
    if (this.state !== 'PLAYING' || !this.run) return;
    if (this.net.role === 'client') {
      this.net.sendToHost({ type: 'coop_callout', idx });
      return;
    }
    this.combat.broadcastCoopCallout(idx, this.playerName);
  }

  private pollGamepad(): { mx: number; mz: number; aimDx: number; aimDz: number; firing: boolean } {
    const pads = navigator.getGamepads?.() ?? [];
    const pad = Array.from(pads).find((p) => p && p.connected);
    this.gamepadConnected = Boolean(pad);
    if (!pad) {
      this.prevGamepadDash = false;
      this.prevGamepadSkill = false;
      this.prevGamepadPause = false;
      return { mx: 0, mz: 0, aimDx: 0, aimDz: 0, firing: false };
    }
    const dz = (v: number) => (Math.abs(v) < 0.18 ? 0 : v);
    const mx = dz(pad.axes[0] ?? 0);
    const mz = dz(pad.axes[1] ?? 0);
    const aimDx = dz(pad.axes[2] ?? 0);
    const aimDz = dz(pad.axes[3] ?? 0);
    const dashBtn = Boolean(pad.buttons[0]?.pressed || pad.buttons[2]?.pressed);
    const skillBtn = Boolean(pad.buttons[1]?.pressed || pad.buttons[3]?.pressed || pad.buttons[5]?.pressed);
    const pauseBtn = Boolean(pad.buttons[9]?.pressed);
    const firing = Boolean(pad.buttons[7]?.pressed || (pad.buttons[7]?.value ?? 0) > 0.35);

    if (dashBtn && !this.prevGamepadDash) {
      this.triggerMobileDash();
    }
    if (skillBtn && !this.prevGamepadSkill) {
      this.triggerMobileSkill();
    }
    if (pauseBtn && !this.prevGamepadPause && this.state === 'PLAYING') {
      this.togglePause();
    }
    this.prevGamepadDash = dashBtn;
    this.prevGamepadSkill = skillBtn;
    this.prevGamepadPause = pauseBtn;
    return { mx, mz, aimDx, aimDz, firing };
  }

  private setState(next: GameState): void {
    const prev = this.state;
    this.state = next;
    if (next !== 'ZOOMING') {
      this.fadeEl.style.opacity = '0';
    }
    const isModalState =
      next === 'PAUSED' ||
      next === 'LEVEL_UP' ||
      next === 'SHOP' ||
      next === 'ROUTE_CHOICE' ||
      next === 'OZ_SOFRA' ||
      next === 'TM_CHECKPOINT' ||
      next === 'ENDLESS_ESCALATION' ||
      next === 'BOSS_CHEST' ||
      next === 'FLOWER_SELLER';

    if (next !== 'PLAYING') {
      this.fullMapPaused = false;
      this.clearHeldMovementInput();
      if (isModalState && this.currentRunIsSolo && this.run && this.net.role === 'solo') {
        this.writeSoloCheckpoint();
      }
      if (isModalState && this.net.role === 'host' && this.combat.coopPeers.size > 0) {
        this.net.broadcast({ type: 'host_modal_sync', active: true, label: next });
      }
    } else {
      if (this.net.role === 'host' && this.combat.coopPeers.size > 0) {
        this.net.broadcast({ type: 'host_modal_sync', active: false });
      }
      if (
        prev === 'LEVEL_UP' ||
        prev === 'SHOP' ||
        prev === 'OZ_SOFRA' ||
        prev === 'TM_CHECKPOINT' ||
        prev === 'ENDLESS_ESCALATION' ||
        prev === 'FLOWER_SELLER' ||
        prev === 'BOSS_CHEST' ||
        prev === 'ROUTE_CHOICE' ||
        prev === 'PAUSED'
      ) {
        // Clear movement after modal picks so movement resumes only on fresh input
        this.clearHeldMovementInput();
      }
    }
    this.maltaDiorama.setMapBeaconsMode(next === 'MAP_SELECT');
    this.callbacks.onStateChanged(next);
  }

  clearHeldMovementInput(): void {
    this.virtualMoveX = 0;
    this.virtualMoveZ = 0;
    this.keys.clear();
    this.mouseFiring = false;
  }

  setFullMapPaused(paused: boolean): void {
    if (this.net.role !== 'solo' || this.state !== 'PLAYING') {
      this.fullMapPaused = false;
      return;
    }
    this.fullMapPaused = paused;
    if (paused) {
      this.clearHeldMovementInput();
    }
  }

  toggleSwapTouchControls(): boolean {
    this.saveData.swapTouchControls = !this.saveData.swapTouchControls;
    saveProgress(this.saveData);
    this.sound.playMenuClick();
    this.callbacks.onSaveChanged();
    return Boolean(this.saveData.swapTouchControls);
  }

  isPointOnScreen(x: number, z: number): boolean {
    this.projScreenVec.set(x, 1.0, z).project(this.camera);
    return (
      Math.abs(this.projScreenVec.x) <= 1.03 &&
      Math.abs(this.projScreenVec.y) <= 1.03 &&
      this.projScreenVec.z >= -1 &&
      this.projScreenVec.z <= 1
    );
  }

  setVirtualMove(x: number, z: number): void {
    this.virtualMoveX = x;
    this.virtualMoveZ = z;
  }

  triggerMobileDash(): void {
    if (this.state !== 'PLAYING' || !this.run || this.fullMapPaused) return;
    this.sound.unlock();
    if (this.net.role === 'client') {
      this.pendingTouchDash = true;
      return;
    }
    let mx = this.virtualMoveX;
    let mz = this.virtualMoveZ;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    this.combat.triggerDash(this.run, mx, mz);
  }

  triggerMobileSkill(): void {
    if (this.state !== 'PLAYING' || !this.run || this.fullMapPaused) return;
    this.sound.unlock();
    if (this.net.role === 'client') {
      this.pendingTouchSkill = true;
      return;
    }
    this.combat.triggerActiveSkill(this.run);
  }

  openPlayMenu(): void {
    this.sound.playMenuClick();
    this.setState('MENU');
  }

  openMapSelect(): void {
    if (this.net.role === 'client') return;
    if (this.net.role === 'host' && this.state === 'DISH_SELECT') {
      this.net.broadcast({ type: 'close_dish_select' });
    }
    if (!this.isMapUnlocked(this.selectedMap)) {
      this.selectedMap = 'valletta';
    }
    this.sound.playMenuClick();
    this.hoveredMap = null;
    this.maltaDiorama.setBeaconSelection(this.selectedMap, null);
    this.setState('MAP_SELECT');
  }

  openDishSelect(): void {
    if (this.net.role === 'client') return;
    if (!this.isMapUnlocked(this.selectedMap)) return;
    this.sound.playMenuClick();
    // Validate currently staged dish still exists in inventory
    const staged = this.saveData.selectedPreRunDish;
    if (staged) {
      const stillOwned = getDishInventoryQty(this.saveData, staged.dishId, staged.quality) > 0;
      this.pendingDishSelection = stillOwned ? { ...staged } : null;
    } else {
      this.pendingDishSelection = null;
    }
    this.net.updateLocalDish(this.pendingDishSelection);
    if (this.net.role === 'host') {
      this.net.broadcast({
        type: 'open_dish_select',
        mapId: this.selectedMap,
        gameMode: this.selectedGameMode,
        difficulty: this.selectedDifficulty,
        nightMode: this.nightMode,
        mutators: this.selectedMutators,
      });
    }
    this.setState('DISH_SELECT');
  }

  selectPendingDish(dish: PreRunDishSelection | null): void {
    this.pendingDishSelection = dish ? { ...dish } : null;
    this.saveData.selectedPreRunDish = this.pendingDishSelection;
    saveProgress(this.saveData);
    this.net.updateLocalDish(this.pendingDishSelection);
    this.sound.playMenuClick();
    this.callbacks.onSaveChanged();
  }

  confirmStartRunFromDishSelect(): void {
    if (this.net.role === 'client') return;
    this.saveData.selectedPreRunDish = this.pendingDishSelection ? { ...this.pendingDishSelection } : null;
    this.startNewRun(this.seedInput, this.selectedMap, this.nightMode, false, this.selectedGameMode);
  }

  returnToTitle(): void {
    this.sound.playMenuClick();
    this.showMaltaDiorama();
    this.setState('TITLE');
  }

  private applyArenaAtmosphere(isNight: boolean, weather: WeatherEventKind = 'none'): void {
    this.sunLight.position.set(28, 44, 22);
    Object.assign(this.sunLight.shadow.camera, { left: -85, right: 85, top: 140, bottom: -115, near: 4, far: 220 });
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0;
    this.warmRimLight.position.set(55, 22, -75);
    document.body.classList.toggle('night-mode', isNight);
    if (weather === 'powercut' && isNight) {
      this.activeArena.setNightMode(false);
      this.scene.background = new THREE.Color(0x050914);
      this.scene.fog = new THREE.Fog(0x060b18, 22, 74);
      this.hemiLight.intensity = 0.24;
      this.hemiLight.color.setHex(0x4b6ba8);
      this.hemiLight.groundColor.setHex(0x162033);
      this.sunLight.intensity = 0.28;
      this.sunLight.color.setHex(0x6d8fc4);
      this.warmRimLight.intensity = 0.14;
      this.playerNightLight.intensity = 7.4;
      this.renderer.toneMappingExposure = 1.02;
      return;
    }

    this.activeArena.setNightMode(isNight);
    if (weather === 'powercut' && !isNight) {
      this.scene.background = new THREE.Color(0xd99b52);
      this.scene.fog = new THREE.Fog(0xe8a85a, 46, 175);
      this.hemiLight.intensity = 0.92;
      this.hemiLight.color.setHex(0xffdf9e);
      this.hemiLight.groundColor.setHex(0x7c4f28);
      this.sunLight.intensity = 1.85;
      this.sunLight.color.setHex(0xffc97a);
      this.warmRimLight.intensity = 0.72;
      this.playerNightLight.intensity = 0;
      this.renderer.toneMappingExposure = 1.12;
    } else if (weather === 'fish_rain') {
      if (isNight) {
        this.scene.background = new THREE.Color(0x0b172c);
        this.scene.fog = new THREE.Fog(0x0e1d36, 36, 112);
        this.hemiLight.intensity = 0.68;
        this.hemiLight.color.setHex(0x7ca2de);
        this.hemiLight.groundColor.setHex(0x283a54);
        this.sunLight.intensity = 0.78;
        this.sunLight.color.setHex(0x9fc2f5);
        this.warmRimLight.intensity = 0.38;
        this.playerNightLight.intensity = 5.8;
        this.renderer.toneMappingExposure = 1.12;
      } else {
        this.scene.background = new THREE.Color(0x52728f);
        this.scene.fog = new THREE.Fog(0x6585a3, 46, 165);
        this.hemiLight.intensity = 0.72;
        this.hemiLight.color.setHex(0xcbe0f2);
        this.hemiLight.groundColor.setHex(0x365268);
        this.sunLight.intensity = 1.02;
        this.sunLight.color.setHex(0xd0e4f5);
        this.warmRimLight.intensity = 0.35;
        this.playerNightLight.intensity = 0;
        this.renderer.toneMappingExposure = 1.02;
      }
    } else if (isNight) {
      // Crisp moonlit Mediterranean night: clear visibility across the arena + lit lamps & flashlights
      this.scene.background = new THREE.Color(0x11203b);
      this.scene.fog = new THREE.Fog(0x132442, 44, 128);
      this.hemiLight.intensity = 0.78;
      this.hemiLight.color.setHex(0x88aef0);
      this.hemiLight.groundColor.setHex(0x2f4362);
      this.sunLight.intensity = 0.95;
      this.sunLight.color.setHex(0xb8d5ff);
      this.warmRimLight.intensity = 0.48;
      this.playerNightLight.intensity = 5.5;
      this.renderer.toneMappingExposure = 1.15;
    } else {
      this.scene.background = new THREE.Color(0x6cb8eb);
      this.scene.fog = new THREE.Fog(0xb5dbf2, 72, 235);
      this.hemiLight.intensity = 0.85;
      this.hemiLight.color.setHex(0xfff6dc);
      this.hemiLight.groundColor.setHex(0x3b6e8c);
      this.sunLight.intensity = 1.55;
      this.sunLight.color.setHex(0xfff1cc);
      this.warmRimLight.intensity = 0.55;
      this.playerNightLight.intensity = 0;
      this.renderer.toneMappingExposure = 1.08;
    }
  }

  private applyDioramaAtmosphere(isNight: boolean): void {
    this.sunLight.position.set(16, 19, -28);
    Object.assign(this.sunLight.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 78 });
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.sunLight.shadow.normalBias = 0.018;
    this.sunLight.shadow.bias = -0.00016;
    this.warmRimLight.position.set(-32, 14, 24);
    if (isNight) {
      this.scene.background = new THREE.Color(0x10213d);
      this.scene.fog = new THREE.Fog(0x1a3459, 56, 192);
      this.hemiLight.intensity = 0.86;
      this.hemiLight.color.setHex(0x8db6ff);
      this.hemiLight.groundColor.setHex(0x324766);
      this.sunLight.intensity = 1.1;
      this.sunLight.color.setHex(0xc2dcff);
      this.warmRimLight.intensity = 0.25;
      this.playerNightLight.intensity = 0;
      this.renderer.toneMappingExposure = 1.08;
    } else {
      this.scene.background = new THREE.Color(0xcce7f7);
      this.scene.fog = new THREE.Fog(0x8db4c5, 65, 217);
      this.hemiLight.intensity = 1.22;
      this.hemiLight.color.setHex(0xc1e1ff);
      this.hemiLight.groundColor.setHex(0x87644a);
      this.sunLight.intensity = 2.94;
      this.sunLight.color.setHex(0xffdfaa);
      this.warmRimLight.intensity = 0.87;
      this.playerNightLight.intensity = 0;
      this.renderer.toneMappingExposure = 1.08;
    }
  }

  private showMaltaDiorama(): void {
    const isNight = this.nightMode;
    document.body.classList.toggle('night-mode', isNight);
    this.maltaDiorama.root.visible = true;
    this.maltaDiorama.setNightMode(isNight);
    for (const arena of Object.values(this.arenas)) {
      if (!arena) continue;
      arena.root.visible = false;
      arena.setNightMode(false);
    }
    this.effects.root.visible = false;
    this.combat.actorGroup.visible = false;
    this.clientMirror.root.visible = false;
    this.effects.clearAll();
    this.combat.clearEntities();
    this.clientMirror.clear();
    this.applyDioramaAtmosphere(isNight);
  }

  private getOrCreateArena(mapId: MapId): GameArena {
    const existing = this.arenas[mapId];
    if (existing) return existing;
    let created: GameArena;
    switch (mapId) {
      case 'rabat':
        created = new RabatSerkinArena();
        break;
      case 'uom':
        created = new UomCampusArena();
        break;
      case 'mcast_mosta':
        created = new McastMostaArena();
        break;
      case 'aldo_moro':
        created = new AldoMoroArena();
        break;
      case 'rahal_gdid':
        created = new RahalGdidArena();
        break;
      case 'marsa_park_ride':
        created = new MarsaParkRideArena();
        break;
      case 'valletta':
      default:
        created = new VallettaArena();
        break;
    }
    created.root.visible = false;
    this.scene.add(created.root);
    this.arenas[mapId] = created;
    return created;
  }

  private activateArena(mapId: MapId): void {
    // On mobile, release previous arenas BEFORE allocating new ones to reduce peak VRAM spikes.
    for (const [id, arena] of Object.entries(this.arenas) as [MapId, GameArena | undefined][]) {
      if (!arena || id === mapId) continue;
      arena.root.visible = false;
      if (this.isMobile) {
        this.scene.remove(arena.root);
        disposeObject3D(arena.root, false);
        delete this.arenas[id];
      }
    }
    const targetArena = this.getOrCreateArena(mapId);
    targetArena.root.visible = true;
    this.activeArena = targetArena;
    this.combat.setArena(this.activeArena);
    this.waveDirector.setArena(this.activeArena);
  }

  startNewRun(
    seed?: string,
    mapIdOverride?: MapId,
    nightOverride?: boolean,
    isDaily = false,
    modeOverride?: GameModeId,
    dailyDateKey?: string
  ): void {
    if (this.net.role === 'client') return;
    const chosenMap = mapIdOverride ?? this.selectedMap;
    if (!isDaily && !this.isMapUnlocked(chosenMap)) return;
    if (!isDaily) {
      this.preDailySelection = null;
      if (!this.saveData.unlockedClasses.includes(this.selectedClass)) {
        this.selectedClass = this.saveData.unlockedClasses[0] ?? 'sports';
      }
    }
    this.sound.playZoomStart();
    const chosenSeed = (seed ?? this.seedInput).trim() || randomSeedCode();
    this.seedInput = chosenSeed;
    const chosenNight = nightOverride ?? this.nightMode;
    const chosenMode = modeOverride ?? this.selectedGameMode;
    this.selectedMap = chosenMap;
    this.nightMode = chosenNight;
    this.selectedGameMode = chosenMode;
    this.isDailyRun = isDaily;
    this.currentRunIsSolo = this.net.role === 'solo';
    this.bankedSummary = null;

    const isHost = this.net.role === 'host';
    const activeMutators = isDaily ? [...this.selectedMutators] : isHost ? this.net.hostMutators : this.selectedMutators;
    if (isHost) {
      this.net.updateHostSettings(this.selectedDifficulty, chosenSeed, chosenMap, chosenNight, false, activeMutators, chosenMode);
      this.net.broadcast({
        type: 'start_game',
        seed: chosenSeed,
        difficulty: this.selectedDifficulty,
        mapId: chosenMap,
        gameMode: chosenMode,
        nightMode: chosenNight,
        mutators: activeMutators,
        members: this.net.members,
      });
    }

    this.activateArena(chosenMap);
    const mealBuff = isDaily ? null : consumePreRunDishForRun(this.saveData);
    const masteryEntry = getClassMasteryEntry(this.saveData, this.selectedClass);
    const coopUniqueClasses = new Set<ClassId>([
      this.selectedClass,
      ...this.net.members.map((m) => m.classId),
    ]).size;
    this.run = new RunState(
      chosenSeed,
      this.selectedDifficulty,
      this.selectedClass,
      this.saveData,
      chosenMap,
      chosenNight,
      mealBuff,
      {
        mutators: activeMutators,
        isDailyChallenge: isDaily,
        dailyDateKey: isDaily ? (dailyDateKey ?? getDailyChallengeSpec().dateKey) : undefined,
        useAltSpecial: masteryEntry.useAltSpecial,
        classMasteryLevel: masteryEntry.level,
        coopUniqueClasses,
        gameMode: chosenMode,
      }
    );
    if (mealBuff) {
      this.callbacks.onAnnouncement(`🍽️ ${mealBuff.dishName}`, '');
    }
    if (isDaily) {
      this.callbacks.onAnnouncement('📅 IL-VJAĠĠ TAL-ĠURNATA', '');
    }
    const firstWpn = this.run.weapons.keys().next().value;
    if (firstWpn) this.recordDiscoveredWeapon(firstWpn);
    if (this.run.relics[0]) this.recordDiscoveredRelic(this.run.relics[0]);

    this.effects.clearAll();
    this.effects.setEffectOpacity(this.saveData.effectOpacity ?? 1);
    this.clientMirror.clear();
    this.combat.recordNetEvents = isHost;
    this.combat.initRun(this.run, this.net.members, this.net.localPeerId);
    this.pendingDishSelection = null;
    if (isHost) {
      this.net.clearAllMemberDishes();
    }
    this.run.setCoopPlayerCount(1 + this.combat.coopPeers.size);
    this.waveDirector.resetForNewRun(this.run);
    this.checkpointAccum = 0;
    this.lastBusTriggeredSent = false;
    this.pendingNetAnnouncements.length = 0;
    this.waitingForTeammates = false;
    this.hostModalLabel = '';
    this.pausedByName = '';
    this.lastRunCombatStats = [];
    this.lastRunFunUnlocks = [];
    if (this.currentRunIsSolo) {
      this.saveData = clearCheckpoint(this.saveData, true);
    }

    this.maltaDiorama.root.visible = true;
    for (const arena of Object.values(this.arenas)) if (arena) arena.root.visible = false;
    this.effects.root.visible = false;
    this.combat.actorGroup.visible = false;
    this.clientMirror.root.visible = false;

    this.zoomStartPos.copy(this.camera.position);
    this.zoomStartLook.copy(this.cameraLookCurrent);
    this.zoomTimer = 0;
    this.zoomSwapped = false;
    this.cameraZoom = 1.0;
    this.targetCameraZoom = 1.0;
    this.setState('ZOOMING');
  }

  private startClientRun(
    seed: string,
    difficulty: DifficultyId,
    mapId: MapId,
    nightMode: boolean,
    mutators: MutatorId[] = [],
    gameMode: GameModeId = 'standard_10m'
  ): void {
    this.sound.playZoomStart();
    this.selectedMap = mapId;
    this.selectedGameMode = gameMode;
    this.nightMode = nightMode;
    this.isDailyRun = false;
    this.currentRunIsSolo = false;
    this.bankedSummary = null;
    this.lastClientBusTriggered = false;
    this.lastClientEndlessMode = false;
    this.hostModalLabel = '';
    this.pausedByName = '';
    this.activateArena(mapId);
    const mealBuff = consumePreRunDishForRun(this.saveData);
    this.pendingDishSelection = null;
    this.net.updateLocalDish(null);
    const masteryEntry = getClassMasteryEntry(this.saveData, this.selectedClass);
    const coopUniqueClasses = new Set<ClassId>([
      this.selectedClass,
      ...this.net.members.map((m) => m.classId),
    ]).size;
    this.run = new RunState(seed, difficulty, this.selectedClass, this.saveData, mapId, nightMode, mealBuff, {
      mutators,
      isDailyChallenge: false,
      useAltSpecial: masteryEntry.useAltSpecial,
      classMasteryLevel: masteryEntry.level,
      coopUniqueClasses,
      gameMode,
    });
    this.run.setCoopPlayerCount(Math.max(1, this.net.members.length));
    this.effects.clearAll();
    this.effects.setEffectOpacity(this.saveData.effectOpacity ?? 1);
    this.combat.clearEntities();
    this.clientMirror.clear();
    if (isFunSurvivalMode(gameMode)) {
      this.activeArena.prepareForEndless();
      this.lastClientEndlessMode = true;
    } else {
      this.activeArena.setZone(0);
      this.activeArena.resetBusState();
    }
    this.waitingForTeammates = false;
    this.lastRunCombatStats = [];
    this.lastRunFunUnlocks = [];

    this.maltaDiorama.root.visible = true;
    for (const arena of Object.values(this.arenas)) if (arena) arena.root.visible = false;
    this.effects.root.visible = false;
    this.combat.actorGroup.visible = false;
    this.clientMirror.root.visible = false;

    this.zoomStartPos.copy(this.camera.position);
    this.zoomStartLook.copy(this.cameraLookCurrent);
    this.zoomTimer = 0;
    this.zoomSwapped = false;
    this.cameraZoom = 1.0;
    this.targetCameraZoom = 1.0;
    this.setState('ZOOMING');
  }

  private applyShopItemToRun(item: ShopItem, targetPeerId?: string): boolean {
    if (!this.run || item.sold || this.run.euros < item.cost) return false;

    const maxWpnLv = this.run.getMaxWeaponLevel();
    const maxRelLv = this.run.getMaxRelicLevel();
    const isRemotePeer = Boolean(targetPeerId && targetPeerId !== this.net.localPeerId);

    if (!isRemotePeer && item.kind === 'relic' && item.relicId) {
      const owned = this.run.hasRelic(item.relicId);
      if (!owned && this.run.relics.length >= this.run.maxAccessorySlots) return false;
      if (owned && this.run.getRelicLevel(item.relicId) >= maxRelLv) return false;
    }
    if (!isRemotePeer && item.kind === 'weapon' && item.weaponId) {
      const cur = this.run.weapons.get(item.weaponId) ?? 0;
      if (cur === 0 && this.run.weapons.size >= this.run.maxWeaponSlots) return false;
      if (cur >= maxWpnLv) return false;
    }
    if (isRemotePeer && targetPeerId) {
      const peer = this.combat.coopPeers.get(targetPeerId);
      if (peer && item.kind === 'weapon' && item.weaponId) {
        const cur = peer.weapons.get(item.weaponId) ?? 0;
        if (cur === 0 && peer.weapons.size >= this.run.maxWeaponSlots) return false;
        if (cur >= maxWpnLv) return false;
      }
    }

    this.run.euros -= item.cost;
    item.sold = true;
    this.sound.playPickupEuro();

    if (isRemotePeer && targetPeerId) {
      const peer = this.combat.coopPeers.get(targetPeerId);
      if (peer) {
        switch (item.kind) {
          case 'heal':
            peer.hp = Math.min(peer.maxHp, peer.hp + Math.round(peer.maxHp * 0.5));
            break;
          case 'full_heal':
            peer.hp = peer.maxHp;
            break;
          case 'max_hp':
            peer.maxHp += 20;
            peer.hp = Math.min(peer.maxHp, peer.hp + 25);
            break;
          case 'speed':
            peer.speed *= 1.1;
            break;
          case 'damage':
            peer.damageMult += 0.15;
            break;
          case 'reroll':
            this.run.rerollsLeft += 2;
            break;
          case 'relic':
            peer.damageMult += 0.12;
            peer.cooldownMult = Math.min(peer.cooldownMult, Math.max(0.35, peer.cooldownMult * 0.92));
            break;
          case 'weapon':
            if (item.weaponId) {
              const cur = peer.weapons.get(item.weaponId) ?? 0;
              peer.weapons.set(item.weaponId, Math.min(maxWpnLv, cur + 1));
            }
            break;
        }
      }
      return true;
    }

    switch (item.kind) {
      case 'heal':
        this.run.healPercent(0.5);
        break;
      case 'full_heal':
        this.run.heal(this.run.stats.maxHp);
        break;
      case 'max_hp':
        this.run.addTempMaxHpBonus(20);
        this.run.heal(25);
        break;
      case 'speed':
        this.run.addTempSpeedBonus(0.1);
        break;
      case 'damage':
        this.run.addTempDamageBonus(0.15);
        break;
      case 'reroll':
        this.run.rerollsLeft += 2;
        break;
      case 'weapon':
        if (item.weaponId) {
          const cur = this.run.weapons.get(item.weaponId) ?? 0;
          this.run.weapons.set(item.weaponId, Math.min(maxWpnLv, cur + 1));
          this.run.recalculateStats(false);
          this.recordDiscoveredWeapon(item.weaponId);
        }
        break;
      case 'relic':
        if (item.relicId) {
          if (!this.run.hasRelic(item.relicId) && this.run.relics.length < this.run.maxAccessorySlots) {
            this.run.relics.push(item.relicId);
            this.run.relicLevels.set(item.relicId, 1);
            this.run.recalculateStats(false);
            this.recordDiscoveredRelic(item.relicId);
          } else if (this.run.hasRelic(item.relicId) && this.run.getRelicLevel(item.relicId) < maxRelLv) {
            this.run.relicLevels.set(item.relicId, this.run.getRelicLevel(item.relicId) + 1);
            this.run.recalculateStats(false);
          }
        }
        break;
    }
    return true;
  }

  private handleNetMessage(fromPeerId: string, msg: NetMessage): void {
    if (this.net.role === 'host') {
      if (msg.type === 'client_input') {
        this.combat.setPeerInput(fromPeerId, msg.input);
      } else if (msg.type === 'level_up_pick') {
        if (this.state !== 'LEVEL_UP' || !this.pendingLevelUpPeers.has(fromPeerId)) return;
        const offered = this.pendingLevelUpPeers.get(fromPeerId);
        if (offered && offered[msg.optionIndex]) {
          this.combat.applyPeerUpgrade(fromPeerId, offered[msg.optionIndex]);
        }
        this.pendingLevelUpPeers.delete(fromPeerId);
        this.checkTeamLevelUpComplete();
      } else if (msg.type === 'pause_sync') {
        if (msg.paused && this.state === 'PLAYING') {
          this.pausedByName = msg.pausedBy || 'Teammate';
          this.sound.playMenuClick();
          this.net.broadcast({ type: 'pause_sync', paused: true, pausedBy: this.pausedByName });
          this.setState('PAUSED');
        } else if (!msg.paused && this.state === 'PAUSED') {
          this.pausedByName = '';
          this.sound.playMenuClick();
          this.net.broadcast({ type: 'pause_sync', paused: false, pausedBy: '' });
          this.setState('PLAYING');
        }
      } else if (msg.type === 'shop_buy') {
        if (this.state !== 'SHOP' || !this.pendingShopPeers.has(fromPeerId)) return;
        const peerItems = this.peerShopItems.get(fromPeerId);
        if (!peerItems) return;
        const item = peerItems[msg.itemIndex];
        if (item && this.applyShopItemToRun(item, fromPeerId)) {
          const newWallet = this.run?.euros ?? 0;
          this.net.sendTo(fromPeerId, {
            type: 'shop_buy_ack',
            itemIndex: msg.itemIndex,
            wallet: newWallet,
          });
          for (const pid of this.combat.coopPeers.keys()) {
            if (pid !== fromPeerId) {
              this.net.sendTo(pid, { type: 'shop_wallet_sync', wallet: newWallet });
            }
          }
          if (this.state === 'SHOP') {
            this.callbacks.onShopOpened(this.currentShopItems);
          }
        }
      } else if (msg.type === 'shop_done') {
        this.peerShopItems.delete(fromPeerId);
        if (this.pendingShopPeers.delete(fromPeerId)) {
          this.checkTeamShopComplete();
        }
      } else if (msg.type === 'flower_seller_decision') {
        if (this.state === 'FLOWER_SELLER') {
          if (msg.buy) {
            const peerName = this.combat.coopPeers.get(fromPeerId)?.name;
            this.buyFlowerRose(peerName);
          } else {
            this.closeFlowerSellerModal();
          }
        }
      } else if (msg.type === 'coop_callout') {
        const peer = this.combat.coopPeers.get(fromPeerId);
        if (peer) {
          this.combat.broadcastCoopCallout(msg.idx, peer.name, peer.x, peer.z);
        }
      }
      return;
    }

    // Client handling messages from Host
    if (msg.type === 'open_dish_select') {
      this.selectedMap = msg.mapId;
      this.selectedGameMode = msg.gameMode;
      this.selectedDifficulty = msg.difficulty;
      this.nightMode = msg.nightMode;
      this.selectedMutators = Array.isArray(msg.mutators) ? [...msg.mutators] : [];
      const staged = this.saveData.selectedPreRunDish;
      if (staged) {
        const stillOwned = getDishInventoryQty(this.saveData, staged.dishId, staged.quality) > 0;
        this.pendingDishSelection = stillOwned ? { ...staged } : null;
      } else {
        this.pendingDishSelection = null;
      }
      this.net.updateLocalDish(this.pendingDishSelection);
      this.setState('DISH_SELECT');
    } else if (msg.type === 'close_dish_select') {
      if (this.state === 'DISH_SELECT') {
        this.setState('MENU');
      }
    } else if (msg.type === 'open_flower_seller') {
      this.currentFlowerCostEuros = msg.costEuros;
      if (this.run && msg.wallet !== undefined) {
        this.run.euros = msg.wallet;
      }
      this.sound.playMenuClick();
      this.setState('FLOWER_SELLER');
    } else if (msg.type === 'close_flower_seller') {
      if (msg.bought) {
        this.run?.applyRoseBlessing();
        this.sound.playLevelUp();
        this.callbacks.onPickupBanner('🌹 ROSE BLESSING!', `${msg.buyerName ?? 'Teammate'} bought roses for the party!`, 'achievement');
      } else {
        this.sound.playMenuClick();
      }
      if (this.state === 'FLOWER_SELLER') {
        this.setState('PLAYING');
      }
      this.callbacks.onHudTick();
    } else if (msg.type === 'start_game') {
      this.clientMirror.setLobbyMembers(msg.members);
      this.startClientRun(
        msg.seed,
        msg.difficulty,
        msg.mapId ?? 'valletta',
        Boolean(msg.nightMode),
        msg.mutators ?? [],
        msg.gameMode ?? 'standard_10m'
      );
    } else if (msg.type === 'world_snapshot') {
      if (!this.run) return;
      const s = msg.snapshot;
      this.run.elapsedSec = s.elapsedSec;
      this.run.zoneIndex = s.zoneIndex;
      this.run.waveNumber = s.waveNumber;
      this.run.level = s.level;
      this.run.xp = s.xp;
      this.run.xpToNext = s.xpToNext;
      this.run.euros = s.euros;
      this.run.kills = s.kills;
      this.run.score = s.score;
      this.run.endlessMode = s.endlessMode;
      this.run.endlessWave = s.endlessWave;
      if (isFunSurvivalMode(this.run.gameMode)) {
        const newly = this.grantFunModeMilestones(this.run.gameMode, this.run.elapsedSec, true);
        for (const lbl of newly) {
          if (!this.lastRunFunUnlocks.includes(lbl)) {
            this.lastRunFunUnlocks.push(lbl);
          }
        }
      }
      if (s.weatherEvent !== undefined) this.run.weatherEvent = s.weatherEvent;
      if (s.weatherTimer !== undefined) this.run.weatherTimer = s.weatherTimer;
      if (s.killStreak !== undefined) this.run.killStreak = s.killStreak;

      const me = s.players.find((p) => p.id === this.net.localPeerId);
      if (me) {
        this.run.stats.hp = me.hp;
        this.run.stats.maxHp = me.maxHp;
        this.run.dashCooldownTimer = me.dashCd;
        this.run.activeSkillCooldown = me.skillCd;
        this.run.cigSpeedTimer = me.cigTimer ?? 0;
        this.run.skateSpeedTimer = me.skateTimer ?? 0;
        this.run.scooterSpeedTimer = me.scooterTimer ?? 0;
      }

      const openArena = s.endlessMode || isFunSurvivalMode(this.run.gameMode);
      if (openArena && !this.lastClientEndlessMode) {
        this.lastClientEndlessMode = true;
        if (this.activeArena.mapId === 'valletta' || isFunSurvivalMode(this.run.gameMode)) {
          this.activeArena.prepareForEndless();
        }
      } else if (!openArena && this.activeArena.getZoneIndex() !== s.zoneIndex) {
        this.activeArena.setZone(s.zoneIndex, true);
      }
      if (s.busTriggered && !this.lastClientBusTriggered) {
        this.lastClientBusTriggered = true;
        this.activeArena.triggerExtractionBus();
      }
      if (s.busDeparting) {
        this.activeArena.startBusDeparture();
      }

      this.clientMirror.applySnapshot(
        s,
        (t, sub) => this.callbacks.onAnnouncement(t, sub),
        (amt) => {
          this.cameraShake = Math.max(this.cameraShake, amt);
        },
        (t, sub, theme) => this.callbacks.onPickupBanner(t, sub, theme),
        (ev, isNight) => {
          if (this.run) this.run.weatherEvent = ev;
          this.applyArenaAtmosphere(isNight, ev);
          this.callbacks.onHudTick();
        }
      );
    } else if (msg.type === 'pause_sync') {
      if (msg.paused && this.state === 'PLAYING') {
        this.pausedByName = msg.pausedBy || 'Host';
        this.sound.playMenuClick();
        this.setState('PAUSED');
      } else if (!msg.paused && this.state === 'PAUSED') {
        this.pausedByName = '';
        this.sound.playMenuClick();
        this.setState('PLAYING');
      }
    } else if (msg.type === 'level_up_offer') {
      if (this.run) this.run.level = msg.level;
      this.waitingForTeammates = false;
      this.levelUpTimeLeft = 15.0;
      this.currentUpgradeChoices = msg.choices;
      if (this.saveData.autoPickUpgrades) {
        const bestIdx = this.pickBestAutoUpgradeIndex(msg.choices);
        const picked = msg.choices[bestIdx];
        if (picked) {
          this.callbacks.onAnnouncement(`Auto-Picked: ${picked.title}`, `Level ${msg.level}`);
        }
        this.state = 'LEVEL_UP';
        this.selectUpgradeChoice(bestIdx);
        return;
      }
      this.setState('LEVEL_UP');
      this.callbacks.onLevelUpChoices(msg.choices);
    } else if (msg.type === 'shop_offer') {
      this.waitingForTeammates = false;
      this.currentShopReason = msg.reason;
      this.currentShopItems = msg.items.map((it) => ({ ...it }));
      if (this.run) {
        this.run.zoneIndex = msg.zoneIndex;
        this.run.euros = msg.wallet;
      }
      this.setState('SHOP');
      this.callbacks.onShopOpened(this.currentShopItems);
    } else if (msg.type === 'shop_buy_ack') {
      if (this.run) this.run.euros = msg.wallet;
      const it = this.currentShopItems[msg.itemIndex];
      if (it) {
        it.sold = true;
        if (this.run) {
          if (it.kind === 'weapon' && it.weaponId) {
            const maxWpnLv = this.run.getMaxWeaponLevel();
            const cur = this.run.weapons.get(it.weaponId) ?? 0;
            this.run.weapons.set(it.weaponId, Math.min(maxWpnLv, cur + 1));
            this.recordDiscoveredWeapon(it.weaponId);
          } else if (it.kind === 'relic' && it.relicId) {
            const maxRelLv = this.run.getMaxRelicLevel();
            if (!this.run.hasRelic(it.relicId) && this.run.relics.length < this.run.maxAccessorySlots) {
              this.run.relics.push(it.relicId);
              this.run.relicLevels.set(it.relicId, 1);
              this.run.recalculateStats(false);
              this.recordDiscoveredRelic(it.relicId);
            } else if (this.run.hasRelic(it.relicId) && this.run.getRelicLevel(it.relicId) < maxRelLv) {
              this.run.relicLevels.set(it.relicId, this.run.getRelicLevel(it.relicId) + 1);
              this.run.recalculateStats(false);
            }
          }
        }
      }
      this.sound.playPickupEuro();
      if (this.state === 'SHOP') {
        this.callbacks.onShopOpened(this.currentShopItems);
      }
    } else if (msg.type === 'shop_wallet_sync') {
      if (this.run) this.run.euros = msg.wallet;
      if (this.state === 'SHOP') {
        this.callbacks.onShopOpened(this.currentShopItems);
      }
    } else if (msg.type === 'host_modal_sync') {
      this.clientMirror.hostModalActive = msg.active;
      this.hostModalLabel = msg.active ? (msg.label ?? '') : '';
      this.callbacks.onHudTick();
    } else if (msg.type === 'return_to_lobby') {
      this.run = null;
      this.bankedSummary = null;
      this.waitingForTeammates = false;
      this.hostModalLabel = '';
      this.pausedByName = '';
      this.lastClientBusTriggered = false;
      this.lastClientEndlessMode = false;
      this.showMaltaDiorama();
      this.setState('MENU');
    } else if (msg.type === 'resume_play') {
      this.waitingForTeammates = false;
      this.hostModalLabel = '';
      this.pausedByName = '';
      if (this.state !== 'ZOOMING') {
        this.setState('PLAYING');
      }
    } else if (msg.type === 'route_selected') {
      this.waitingForTeammates = false;
      this.activeArena.setZone(msg.zoneIndex, true);
      if (this.run) this.run.zoneIndex = msg.zoneIndex;
      this.setState('PLAYING');
    } else if (msg.type === 'run_ended') {
      this.finishClientRun(
        msg.victory,
        msg.score,
        msg.kills,
        msg.stipendju,
        msg.bossKills,
        msg.durationSec,
        msg.playerStats,
        msg.pickupsCollected
      );
    }
  }

  toggleMute(): boolean {
    this.saveData.muted = !this.saveData.muted;
    this.sound.setMuted(this.saveData.muted);
    saveProgress(this.saveData);
    this.callbacks.onSaveChanged();
    return this.saveData.muted;
  }

  toggleAutoFire(): boolean {
    this.saveData.autoFire = !this.saveData.autoFire;
    saveProgress(this.saveData);
    this.callbacks.onSaveChanged();
    return this.saveData.autoFire;
  }

  toggleAutoAim(): boolean {
    this.saveData.autoAim = !this.saveData.autoAim;
    saveProgress(this.saveData);
    this.callbacks.onSaveChanged();
    return this.saveData.autoAim;
  }

  setGameSpeed(speed: 1 | 2 | 3 | 4 | 5): 1 | 2 | 3 | 4 | 5 {
    if (this.net.role !== 'solo') {
      return 1;
    }
    this.saveData.gameSpeed = speed;
    saveProgress(this.saveData);
    this.callbacks.onSaveChanged();
    return this.saveData.gameSpeed;
  }

  toggleGameSpeed(): 1 | 2 | 3 | 4 | 5 {
    if (this.net.role !== 'solo') return 1;
    const order: (1 | 2 | 3 | 4 | 5)[] = [1, 2, 3, 4, 5];
    const next = order[(order.indexOf(this.saveData.gameSpeed) + 1) % order.length];
    return this.setGameSpeed(next);
  }

  toggleAutoPickUpgrades(): boolean {
    this.saveData.autoPickUpgrades = !this.saveData.autoPickUpgrades;
    saveProgress(this.saveData);
    this.callbacks.onSaveChanged();
    return this.saveData.autoPickUpgrades;
  }

  toggleRunInBackground(): boolean {
    if (this.net.role !== 'solo') return true;
    this.saveData.runInBackground = !this.saveData.runInBackground;
    saveProgress(this.saveData);
    this.callbacks.onSaveChanged();
    return this.saveData.runInBackground;
  }

  private syncDetailedModelsSetting(): void {
    const enabled = this.saveData.useNewModels !== false;
    DetailedModelManager.getInstance().setEnabled(enabled);
    if (typeof document !== 'undefined') {
      document.body.classList.toggle('use-new-models', enabled);
    }
    if (enabled) {
      void DetailedModelManager.getInstance().preloadPickups();
    }
  }

  toggleUseNewModels(): boolean {
    this.saveData.useNewModels = !this.saveData.useNewModels;
    saveProgress(this.saveData);
    this.syncDetailedModelsSetting();
    this.sound.playMenuClick();
    this.callbacks.onSaveChanged();
    return this.saveData.useNewModels;
  }

  unlockClass(id: ClassId): boolean {
    if (this.saveData.unlockedClasses.includes(id)) return true;
    const cfg = STUDENT_CLASSES[id];
    if (cfg.unlockRequirement && cfg.unlockCost <= 0) return false;
    if (this.saveData.stipendju < cfg.unlockCost) return false;
    this.saveData.stipendju -= cfg.unlockCost;
    this.saveData.unlockedClasses.push(id);
    this.setSelectedClass(id);
    saveProgress(this.saveData);
    this.sound.playPickupEuro();
    this.callbacks.onSaveChanged();
    return true;
  }

  buyMetaUpgrade(id: MetaUpgradeId): boolean {
    const cfg = META_UPGRADES[id];
    const rank = this.saveData.metaUpgrades[id];
    if (rank >= cfg.maxRank) return false;
    const cost = getMetaUpgradeCost(id, this.saveData);
    if (this.saveData.stipendju < cost) return false;

    this.saveData.stipendju -= cost;
    this.saveData.metaUpgrades[id] = rank + 1;
    saveProgress(this.saveData);
    this.sound.playPickupEuro();
    this.callbacks.onSaveChanged();
    return true;
  }

  unlockCardMod(id: TalLinjaModId): boolean {
    const spec = TAL_LINJA_MODS[id];
    if (!spec) return false;
    if (!this.saveData.unlockedCardMods) this.saveData.unlockedCardMods = [];
    if (this.saveData.unlockedCardMods.includes(id)) return false;
    if (this.saveData.stipendju < spec.cost) return false;
    this.saveData.stipendju -= spec.cost;
    this.saveData.unlockedCardMods.push(id);
    if (!this.saveData.equippedCardMods) this.saveData.equippedCardMods = [];
    if (this.saveData.equippedCardMods.length < 2) {
      this.saveData.equippedCardMods.push(id);
    }
    saveProgress(this.saveData);
    this.sound.playLevelUp();
    this.callbacks.onSaveChanged();
    return true;
  }

  toggleCardMod(id: TalLinjaModId): boolean {
    if (!this.saveData.unlockedCardMods?.includes(id)) return false;
    if (!this.saveData.equippedCardMods) this.saveData.equippedCardMods = [];
    const idx = this.saveData.equippedCardMods.indexOf(id);
    if (idx !== -1) {
      this.saveData.equippedCardMods.splice(idx, 1);
    } else {
      if (this.saveData.equippedCardMods.length >= 2) {
        this.saveData.equippedCardMods.shift();
      }
      this.saveData.equippedCardMods.push(id);
    }
    saveProgress(this.saveData);
    this.sound.playMenuClick();
    this.callbacks.onSaveChanged();
    return true;
  }

  activateKonamiUnlock(): void {
    Object.assign(this.saveData, unlockEverythingSave(this.saveData));
    this.syncDetailedModelsSetting();
    this.run?.recalculateStats(false);
    this.sound.playLevelUp();
    this.callbacks.onAnnouncement('KONAMI CODE ACTIVATED!', 'All MCAST classes, Codex entries & items unlocked!');
    this.callbacks.onSaveChanged();
  }

  resetSaveFromScratch(): void {
    this.saveData = resetAllSaveData();
    this.run = null;
    this.bankedSummary = null;
    this.waitingForTeammates = false;
    this.pausedByName = '';
    this.hostModalLabel = '';
    this.checkpointAccum = 0;
    this.playerName = 'Student';
    this.selectedClass = 'sports';
    this.selectedMap = 'valletta';
    this.selectedGameMode = 'standard_10m';
    this.selectedMutators = [];
    this.pendingDishSelection = null;
    this.preDailySelection = null;
    this.nightMode = false;
    document.body.classList.remove('night-mode');
    this.maltaDiorama.setNightMode(false);
    this.applyDioramaAtmosphere(false);
    this.effects.setEffectOpacity(this.saveData.effectOpacity);
    this.sound.setMuted(this.saveData.muted);
    this.syncDetailedModelsSetting();
    this.net.updateLocalProfile(
      this.playerName,
      this.selectedClass,
      getClassCustomisation(this.saveData, this.selectedClass),
      true
    );
    this.sound.playMenuClick();
    this.callbacks.onSaveChanged();
  }

  private openLevelUpModal(fromLevelUpChain = false): void {
    if (!this.run) return;
    if (this.state !== 'PLAYING' && !(fromLevelUpChain && this.state === 'LEVEL_UP')) return;
    if (this.run.pendingLevelUps > 0) {
      this.run.pendingLevelUps -= 1;
    }

    const isCoopHost = this.net.role === 'host' && this.combat.coopPeers.size > 0;

    if (!isCoopHost && this.run.isAllItemsMaxed()) {
      this.run.pendingLevelUps = 0;
      this.run.xp = this.run.xpToNext;
      if (this.state !== 'PLAYING') {
        this.setState('PLAYING');
      }
      return;
    }

    if (isCoopHost) {
      this.hostLevelUpPicked = false;
      this.waitingForTeammates = false;
      this.pendingLevelUpPeers.clear();
      for (const peerId of this.combat.coopPeers.keys()) {
        const peerChoices = this.combat.buildPeerLevelUpChoices(peerId, this.run);
        this.pendingLevelUpPeers.set(peerId, peerChoices);
        this.net.sendTo(peerId, {
          type: 'level_up_offer',
          level: this.run.level,
          choices: peerChoices,
        });
      }
    }

    if (this.saveData.autoPickUpgrades) {
      if (isCoopHost) {
        const choices = this.run.buildLevelUpChoices(3);
        this.currentUpgradeChoices = choices;
        const bestIdx = this.pickBestAutoUpgradeIndex(choices);
        const chosen = choices[bestIdx] ?? choices[0];
        if (chosen) {
          this.applyHostChoice(chosen);
          this.callbacks.onAnnouncement(`Auto-Picked: ${chosen.title}`, `Waiting for teammates (Lv.${this.run.level})`);
        }
        this.hostLevelUpPicked = true;
        this.waitingForTeammates = this.pendingLevelUpPeers.size > 0;
        if (this.waitingForTeammates) {
          this.teamLevelUpDeadline = 21.0;
          this.setState('LEVEL_UP');
          this.callbacks.onLevelUpChoices(this.currentUpgradeChoices);
        } else {
          this.checkTeamLevelUpComplete();
        }
        return;
      }

      let lastTitle = '';
      let remaining = 1 + this.run.pendingLevelUps;
      this.run.pendingLevelUps = 0;
      while (remaining-- > 0) {
        if (this.run.isAllItemsMaxed()) break;
        const choices = this.run.buildLevelUpChoices(3);
        const bestIdx = this.pickBestAutoUpgradeIndex(choices);
        const chosen = choices[bestIdx] ?? choices[0];
        if (chosen) {
          this.applyHostChoice(chosen);
          lastTitle = chosen.title;
        }
      }
      if (lastTitle) {
        this.callbacks.onAnnouncement(`Auto-Picked: ${lastTitle}`, `Level ${this.run.level} reached!`);
      }
      return;
    }

    this.currentUpgradeChoices = this.run.buildLevelUpChoices(3);
    const dur = this.getLevelUpDuration();
    this.levelUpTimeLeft = dur;
    this.teamLevelUpDeadline = dur + 1.0;
    this.setState('LEVEL_UP');
    this.callbacks.onLevelUpChoices(this.currentUpgradeChoices);
  }

  private applyHostChoice(opt: UpgradeOption): void {
    if (!this.run) return;
    this.run.applyUpgradeOption(opt);
    if (opt.weaponId) this.recordDiscoveredWeapon(opt.weaponId);
    if (opt.relicId) this.recordDiscoveredRelic(opt.relicId);
    if (opt.evolutionId && !this.saveData.discoveredEvolutions.includes(opt.evolutionId)) {
      this.saveData.discoveredEvolutions.push(opt.evolutionId);
      saveProgress(this.saveData);
    }
  }

  private pickBestAutoUpgradeIndex(choices: UpgradeOption[] = this.currentUpgradeChoices): number {
    const evoIdx = choices.findIndex((c) => c.kind === 'evolution');
    if (evoIdx >= 0) return evoIdx;
    const legIdx = choices.findIndex((c) => c.rarity === 'legendary');
    if (legIdx >= 0) return legIdx;
    if (this.run) {
      const ownWpnIdx = choices.findIndex((c) => c.kind === 'weapon' && c.weaponId && this.run!.weapons.has(c.weaponId));
      if (ownWpnIdx >= 0) return ownWpnIdx;
      const ownRelIdx = choices.findIndex((c) => c.kind === 'relic' && c.relicId && this.run!.hasRelic(c.relicId));
      if (ownRelIdx >= 0) return ownRelIdx;
    }
    const nonStatIdx = choices.findIndex((c) => c.kind !== 'stat');
    return nonStatIdx >= 0 ? nonStatIdx : 0;
  }

  selectUpgradeChoice(index: number): void {
    if (!this.run || this.state !== 'LEVEL_UP' || this.waitingForTeammates) return;
    if (this.net.role === 'host' && this.hostLevelUpPicked) return;
    const opt = this.currentUpgradeChoices[index];
    if (!opt) return;

    this.sound.playMenuClick();
    if (this.net.role === 'client') {
      this.applyHostChoice(opt);
      this.waitingForTeammates = true;
      this.net.sendToHost({ type: 'level_up_pick', optionIndex: index });
      this.callbacks.onLevelUpChoices(this.currentUpgradeChoices);
      return;
    }

    this.applyHostChoice(opt);

    if (this.net.role === 'host' && this.combat.coopPeers.size > 0) {
      this.hostLevelUpPicked = true;
      this.waitingForTeammates = this.pendingLevelUpPeers.size > 0;
      this.checkTeamLevelUpComplete();
      if (this.waitingForTeammates) {
        this.callbacks.onLevelUpChoices(this.currentUpgradeChoices);
      }
      return;
    }

    if (this.run.pendingLevelUps > 0) {
      this.openLevelUpModal(true);
    } else {
      this.setState('PLAYING');
    }
  }

  private checkTeamLevelUpComplete(): void {
    if (this.state !== 'LEVEL_UP' || this.net.role !== 'host' || !this.hostLevelUpPicked || this.pendingLevelUpPeers.size > 0) return;
    this.hostLevelUpPicked = false;
    this.waitingForTeammates = false;
    if (this.run && this.run.pendingLevelUps > 0) {
      this.openLevelUpModal(true);
    } else {
      this.net.broadcast({ type: 'resume_play' });
      this.setState('PLAYING');
    }
  }

  rerollUpgradeChoices(): void {
    if (!this.run || this.state !== 'LEVEL_UP' || this.waitingForTeammates || this.hostLevelUpPicked || this.run.rerollsLeft <= 0 || this.net.role === 'client') return;
    this.sound.playMenuClick();
    this.run.rerollsLeft -= 1;
    const dur = this.getLevelUpDuration();
    this.levelUpTimeLeft = dur;
    this.teamLevelUpDeadline = Math.max(this.teamLevelUpDeadline, dur + 1.0);
    this.currentUpgradeChoices = this.run.buildLevelUpChoices(3);
    this.callbacks.onLevelUpChoices(this.currentUpgradeChoices);
    this.callbacks.onLevelUpTimerTick(this.levelUpTimeLeft);
  }

  banishUpgradeChoice(index: number): void {
    if (!this.run || this.state !== 'LEVEL_UP' || this.waitingForTeammates || this.hostLevelUpPicked || this.run.banishesLeft <= 0 || this.net.role === 'client') return;
    const opt = this.currentUpgradeChoices[index];
    if (!opt || opt.kind === 'stat' || opt.kind === 'evolution') return;
    this.sound.playMenuClick();
    this.run.banishesLeft -= 1;
    this.run.banishedIds.add(opt.id);
    this.run.recalculateStats(false);
    this.currentUpgradeChoices = this.run.buildLevelUpChoices(3);
    this.callbacks.onLevelUpChoices(this.currentUpgradeChoices);
  }

  private openRouteChoiceModal(): void {
    if (!this.run) return;
    const pool = [...ROUTE_CHOICES];
    this.run.rng.shuffle(pool);
    this.currentRouteChoices = pool.slice(0, 3);
    this.setState('ROUTE_CHOICE');
    this.callbacks.onRouteChoices(this.currentRouteChoices);
  }

  selectRouteChoice(index: number): void {
    if (!this.run || this.state !== 'ROUTE_CHOICE') return;
    const opt = this.currentRouteChoices[index];
    if (!opt) return;
    this.sound.playMenuClick();
    opt.applyEffect(this.run);
    this.openKioskShop('zone');
  }

  private openPostCapShopModal(): void {
    if (!this.run) return;
    this.openKioskShop('level_cap');
  }

  private openVendorShop(): void {
    if (!this.run || this.state !== 'PLAYING' || this.net.role === 'client') return;
    const maxWpnLv = this.run.getMaxWeaponLevel();
    const maxRelLv = this.run.getMaxRelicLevel();
    const rngPickWeapon = (): WeaponId | null => {
      const slotsFull = this.run!.weapons.size >= this.run!.maxWeaponSlots;
      const avail = (Object.keys(WEAPONS) as WeaponId[]).filter((id) => {
        if (!isWeaponUnlocked(id, this.saveData)) return false;
        const lv = this.run!.weapons.get(id) ?? 0;
        if (lv >= maxWpnLv) return false;
        return slotsFull ? lv > 0 : true;
      });
      return avail.length > 0 ? this.run!.rng.pick(avail) : null;
    };
    const rngPickRelic = () => {
      const slotsFull = this.run!.relics.length >= this.run!.maxAccessorySlots;
      const avail = (Object.keys(RELICS) as (keyof typeof RELICS)[]).filter((id) => {
        if (!isRelicUnlocked(id, this.saveData)) return false;
        const lv = this.run!.getRelicLevel(id);
        if (lv >= maxRelLv) return false;
        return slotsFull ? lv > 0 : true;
      });
      return avail.length > 0 ? this.run!.rng.pick(avail) : null;
    };
    const costMult = (this.run.mapId === 'rabat' ? 0.55 : 1.0) * this.run.shopCostMult;
    this.currentShopReason = 'vendor';
    this.currentShopItems = buildVendorShopItems(
      this.run.weapons,
      this.run.relics,
      rngPickWeapon,
      rngPickRelic,
      (p) => this.run!.rng.chance(p),
      costMult,
      this.run.maxAccessorySlots
    );

    if (this.net.role === 'host' && this.combat.coopPeers.size > 0) {
      this.hostShopDone = false;
      this.waitingForTeammates = false;
      this.pendingShopPeers.clear();
      this.peerShopItems.clear();
      for (const peerId of this.combat.coopPeers.keys()) {
        const peerCopy = this.currentShopItems.map((it) => ({ ...it }));
        this.peerShopItems.set(peerId, peerCopy);
        this.pendingShopPeers.add(peerId);
        this.net.sendTo(peerId, {
          type: 'shop_offer',
          items: peerCopy,
          reason: 'vendor',
          zoneIndex: this.run.zoneIndex,
          wallet: this.run.euros,
        });
      }
      this.teamShopDeadline = 28.0;
    }

    this.sound.playMenuClick();
    this.setState('SHOP');
    this.callbacks.onShopOpened(this.currentShopItems);
  }

  private openKioskShop(reason: 'zone' | 'level_cap'): void {
    if (!this.run) return;
    const rngPickRelic = () => {
      if (this.run!.relics.length >= this.run!.maxAccessorySlots) return null;
      const avail = (Object.keys(RELICS) as (keyof typeof RELICS)[]).filter(
        (id) => !this.run!.hasRelic(id) && isRelicUnlocked(id, this.saveData)
      );
      return avail.length > 0 ? this.run!.rng.pick(avail) : null;
    };
    const costMult = (this.run.mapId === 'rabat' ? 0.55 : 1.0) * this.run.shopCostMult;
    this.currentShopReason = reason;
    this.currentShopItems = buildKioskShopItems(this.run.relics, rngPickRelic, costMult);

    if (this.net.role === 'host' && this.combat.coopPeers.size > 0) {
      this.hostShopDone = false;
      this.waitingForTeammates = false;
      this.pendingShopPeers.clear();
      this.peerShopItems.clear();
      for (const peerId of this.combat.coopPeers.keys()) {
        const peerCopy = this.currentShopItems.map((it) => ({ ...it }));
        this.peerShopItems.set(peerId, peerCopy);
        this.pendingShopPeers.add(peerId);
        this.net.sendTo(peerId, {
          type: 'shop_offer',
          items: peerCopy,
          reason,
          zoneIndex: this.run.zoneIndex,
          wallet: this.run.euros,
        });
      }
      this.teamShopDeadline = 28.0;
    }

    this.setState('SHOP');
    this.callbacks.onShopOpened(this.currentShopItems);
  }

  buyShopItem(index: number): boolean {
    if (!this.run || this.state !== 'SHOP' || this.waitingForTeammates) return false;
    if (this.net.role === 'host' && this.hostShopDone) return false;
    const item = this.currentShopItems[index];
    if (!item || item.sold || this.run.euros < item.cost) return false;

    if (this.net.role === 'client') {
      this.net.sendToHost({ type: 'shop_buy', itemIndex: index });
      return true;
    }

    if (this.applyShopItemToRun(item)) {
      if (this.net.role === 'host' && this.combat.coopPeers.size > 0) {
        this.net.broadcast({ type: 'shop_wallet_sync', wallet: this.run.euros });
      }
      this.callbacks.onShopOpened(this.currentShopItems);
      return true;
    }
    return false;
  }

  leaveShopToNextZone(): void {
    if (!this.run || this.state !== 'SHOP' || this.waitingForTeammates) return;
    if (this.net.role === 'host' && this.hostShopDone) return;
    this.sound.playMenuClick();

    if (this.net.role === 'client') {
      this.waitingForTeammates = true;
      this.net.sendToHost({ type: 'shop_done' });
      this.callbacks.onShopOpened(this.currentShopItems);
      return;
    }

    if (this.net.role === 'host' && this.combat.coopPeers.size > 0) {
      this.hostShopDone = true;
      this.waitingForTeammates = this.pendingShopPeers.size > 0;
      if (this.waitingForTeammates) {
        this.callbacks.onShopOpened(this.currentShopItems);
        return;
      }
      this.checkTeamShopComplete();
      return;
    }

    if (this.currentShopReason === 'zone') {
      this.waveDirector.advanceToNextZone(this.run);
    } else if (this.currentShopReason === 'vendor') {
      this.combat.dismissVendor(true);
    }
    this.setState('PLAYING');
  }

  private checkTeamShopComplete(): void {
    if (this.state !== 'SHOP' || !this.run || this.net.role !== 'host' || !this.hostShopDone || this.pendingShopPeers.size > 0) return;
    this.hostShopDone = false;
    this.peerShopItems.clear();
    this.waitingForTeammates = false;
    if (this.currentShopReason === 'zone') {
      this.waveDirector.advanceToNextZone(this.run);
      this.net.broadcast({ type: 'route_selected', zoneIndex: this.run.zoneIndex });
    } else {
      if (this.currentShopReason === 'vendor') {
        this.combat.dismissVendor(true);
      }
      this.net.broadcast({ type: 'resume_play' });
    }
    this.setState('PLAYING');
  }

  togglePause(): void {
    if (this.state !== 'PLAYING' && this.state !== 'PAUSED') return;
    const nextPaused = this.state === 'PLAYING';
    this.sound.playMenuClick();

    if (this.net.role === 'client') {
      this.net.sendToHost({
        type: 'pause_sync',
        paused: nextPaused,
        pausedBy: this.playerName,
      });
      return;
    }

    this.pausedByName = nextPaused ? this.playerName : '';
    if (this.net.role === 'host') {
      this.net.broadcast({
        type: 'pause_sync',
        paused: nextPaused,
        pausedBy: this.playerName,
      });
    }
    this.setState(nextPaused ? 'PAUSED' : 'PLAYING');
  }

  continueEndlessFromVictory(): void {
    if (!this.run || this.state !== 'VICTORY' || this.net.role === 'client') return;
    this.sound.playMenuClick();
    this.lastBusTriggeredSent = false;
    this.waveDirector.startEndlessMode(this.run);
    if (this.net.role === 'host') {
      this.net.broadcast({ type: 'resume_play' });
    }
    this.setState('PLAYING');
    if (this.currentRunIsSolo) {
      this.writeSoloCheckpoint();
    }
  }

  abandonRunToMenu(): void {
    this.sound.playMenuClick();
    if (this.net.role === 'host') {
      this.net.broadcast({ type: 'return_to_lobby' });
    }
    if (this.currentRunIsSolo) {
      this.saveData = clearCheckpoint(this.saveData, true);
    }
    this.run = null;
    this.bankedSummary = null;
    this.waitingForTeammates = false;
    this.hostModalLabel = '';
    this.pausedByName = '';
    this.lastRunFunUnlocks = [];
    this.restorePreDailySelection();
    this.showMaltaDiorama();
    this.setState('MENU');
  }

  getLastStipendjuEarned(): number {
    return this.endSummaryStipendju;
  }

  getLastRunCombatStats(): PlayerCombatStats[] {
    return this.lastRunCombatStats;
  }

  private finishRun(victory: boolean): void {
    if (!this.run) return;
    this.waitingForTeammates = false;
    this.hostModalLabel = '';
    if (this.currentRunIsSolo) {
      this.saveData = clearCheckpoint(this.saveData, true);
    }
    const cumulativeEarned = this.run.computeStipendjuEarned(victory || Boolean(this.bankedSummary));
    const earned = this.bankedSummary
      ? Math.max(0, cumulativeEarned - this.bankedSummary.stipendjuEarned)
      : cumulativeEarned;
    this.endSummaryStipendju = earned;
    const playerStats = this.combat.buildRunCombatStats(this.run);
    this.lastRunCombatStats = playerStats;

    if (this.net.role === 'host') {
      this.net.broadcast({
        type: 'run_ended',
        victory,
        score: this.run.score,
        kills: this.run.kills,
        stipendju: earned,
        bossKills: this.run.bossKills,
        durationSec: Math.round(this.run.elapsedSec),
        playerStats,
        pickupsCollected: { ...this.run.pickupsCollected },
      });
    }

    this.saveRunSummary(victory, earned, playerStats);
    this.setState(victory ? 'VICTORY' : 'GAME_OVER');
  }

  private finishClientRun(
    victory: boolean,
    score: number,
    kills: number,
    earned: number,
    bossKills = 0,
    durationSec?: number,
    playerStats?: PlayerCombatStats[],
    pickupsCollected?: Record<string, number>
  ): void {
    if (this.run) {
      this.run.score = score;
      this.run.kills = kills;
      this.run.bossKills = bossKills;
      if (durationSec !== undefined && durationSec > 0) {
        this.run.elapsedSec = durationSec;
      }
      if (pickupsCollected) {
        this.run.pickupsCollected = { ...pickupsCollected };
      }
      const mine = playerStats?.find((s) => s.id === this.net.localPeerId);
      if (mine) {
        this.run.damageDealt = mine.totalDamageDealt;
        this.run.damageTaken = mine.damageTaken;
        this.run.weaponDamage = { ...mine.weaponDamage };
      }
    }
    this.endSummaryStipendju = earned;
    this.lastRunCombatStats = playerStats ?? [];
    this.waitingForTeammates = false;
    this.hostModalLabel = '';
    this.saveRunSummary(victory, earned, this.lastRunCombatStats);
    this.setState(victory ? 'VICTORY' : 'GAME_OVER');
  }

  private saveRunSummary(victory: boolean, earned: number, playerStats: PlayerCombatStats[]): void {
    if (!this.run) return;
    const prev = this.bankedSummary;
    this.saveData.stipendju += earned;
    if (!prev) {
      this.saveData.totalRuns += 1;
    }
    const isFunMode = isFunSurvivalMode(this.run.gameMode);
    if (victory && !isFunMode) {
      if (!prev) {
        this.saveData.totalVictories += 1;
        if (this.run.nightMode) {
          this.saveData.nightVictories = (this.saveData.nightVictories ?? 0) + 1;
        }
      }
      const idx = MAP_ORDER.indexOf(this.run.mapId);
      if (idx >= 0 && idx + 1 < MAP_ORDER.length) {
        const nextMap = MAP_ORDER[idx + 1];
        if (!this.saveData.unlockedMaps.includes(nextMap)) {
          this.saveData.unlockedMaps.push(nextMap);
          this.callbacks.onAnnouncement(`🗺️ ${MAP_CONFIGS[nextMap].name} Unlocked!`, '');
        }
      }
    }
    if (isFunMode) {
      const funModeId = this.run.gameMode as FunModeId;
      if (!this.saveData.funModeBestSec) this.saveData.funModeBestSec = {};
      const prevBest = this.saveData.funModeBestSec[funModeId] ?? 0;
      const runDur = Math.round(this.run.elapsedSec);
      this.saveData.funModeBestSec[funModeId] = Math.max(prevBest, runDur);
      const newlyUnlocked = this.grantFunModeMilestones(funModeId, this.run.elapsedSec, false);
      for (const lbl of newlyUnlocked) {
        if (!this.lastRunFunUnlocks.includes(lbl)) {
          this.lastRunFunUnlocks.push(lbl);
        }
      }
    }
    if (this.run.score > this.saveData.bestScore) {
      this.saveData.bestScore = this.run.score;
    }

    const mine =
      playerStats.find((s) => s.id === this.net.localPeerId) ??
      playerStats[0] ?? {
        id: this.net.localPeerId,
        name: this.playerName,
        classId: this.run.classId,
        totalDamageDealt: Math.round(this.run.damageDealt),
        damageTaken: Math.round(this.run.damageTaken),
        avgDps: Math.round((this.run.damageDealt / Math.max(1, this.run.elapsedSec)) * 10) / 10,
        weaponDamage: { ...this.run.weaponDamage },
      };

    const durSec = Math.round(this.run.elapsedSec);
    const dKills = prev ? Math.max(0, this.run.kills - prev.kills) : this.run.kills;
    const dBossKills = prev ? Math.max(0, this.run.bossKills - prev.bossKills) : this.run.bossKills;
    const dDmgDealt = prev ? Math.max(0, mine.totalDamageDealt - prev.damageDealt) : mine.totalDamageDealt;
    const dDmgTaken = prev ? Math.max(0, mine.damageTaken - prev.damageTaken) : mine.damageTaken;
    const dDurSec = prev ? Math.max(0, durSec - prev.durationSec) : durSec;
    const dCoins = prev ? Math.max(0, this.run.eurosCollectedTotal - prev.coinsPicked) : this.run.eurosCollectedTotal;

    const lt = this.saveData.lifetimeStats;
    lt.totalKills += dKills;
    lt.totalBossKills += dBossKills;
    lt.totalDamageDealt += dDmgDealt;
    lt.totalDamageTaken += dDmgTaken;
    lt.totalTimePlayedSec += dDurSec;
    lt.longestRunSec = Math.max(lt.longestRunSec, durSec);
    lt.highestRunDamage = Math.max(lt.highestRunDamage, mine.totalDamageDealt);
    lt.bestAvgDps = Math.max(lt.bestAvgDps, mine.avgDps);
    lt.highestLevel = Math.max(lt.highestLevel, this.run.level);
    lt.bestEndlessWave = Math.max(lt.bestEndlessWave, this.run.endlessWave);
    lt.totalEurosCollected += dCoins;
    lt.totalStipendjuEarned += earned;
    if (!prev) {
      for (const [k, cnt] of Object.entries(this.run.pickupsCollected)) {
        lt.totalPickupsCollected += cnt;
        lt.pickupsByKind[k] = (lt.pickupsByKind[k] ?? 0) + cnt;
      }
      for (const [wk, dmg] of Object.entries(mine.weaponDamage)) {
        lt.weaponDamageTotals[wk] = (lt.weaponDamageTotals[wk] ?? 0) + Math.round(dmg);
      }
      lt.classPlayCounts[this.run.classId] = (lt.classPlayCounts[this.run.classId] ?? 0) + 1;
      lt.mapPlayCounts[this.run.mapId] = (lt.mapPlayCounts[this.run.mapId] ?? 0) + 1;
    }

    const histEntry = {
      dateIso: new Date().toISOString(),
      seed: this.run.seed,
      mapId: this.run.mapId,
      nightMode: this.run.nightMode,
      difficulty: this.run.difficultyId,
      classId: this.run.classId,
      victory: victory || Boolean(prev),
      endlessWave: this.run.endlessWave,
      kills: this.run.kills,
      score: this.run.score,
      stipendjuEarned: earned + (prev ? (this.saveData.runHistory[0]?.stipendjuEarned ?? 0) : 0),
      durationSec: durSec,
      damageDealt: mine.totalDamageDealt,
      damageTaken: mine.damageTaken,
      avgDps: mine.avgDps,
    };
    if (prev && this.saveData.runHistory[0]?.seed === this.run.seed) {
      this.saveData.runHistory[0] = histEntry;
    } else {
      this.saveData.runHistory.unshift(histEntry);
      this.saveData.runHistory = this.saveData.runHistory.slice(0, 15);
    }
    const totalPickupsThisRun = prev ? 0 : Object.values(this.run.pickupsCollected).reduce((a, b) => a + b, 0);
    recordRunQuestProgress(this.saveData, {
      kills: dKills,
      bossKills: dBossKills,
      victory: !prev && victory,
      nightMode: this.run.nightMode,
      eurosCollected: dCoins,
      pickupsCollected: totalPickupsThisRun,
      damageDealt: dDmgDealt,
      isContinuation: Boolean(prev),
    });

    if (!prev) {
      this.saveData.fishStormsSurvived = (this.saveData.fishStormsSurvived ?? 0) + this.run.fishStormsSurvivedInRun;
      this.saveData.elitesKilled = (this.saveData.elitesKilled ?? 0) + this.run.elitesKilledInRun;
    }
    this.saveData.maxKillStreak = Math.max(this.saveData.maxKillStreak ?? 0, this.run.maxKillStreak);

    this.bankedSummary = {
      kills: this.run.kills,
      bossKills: this.run.bossKills,
      score: this.run.score,
      durationSec: durSec,
      damageDealt: mine.totalDamageDealt,
      damageTaken: mine.damageTaken,
      coinsPicked: this.run.eurosCollectedTotal,
      stipendjuEarned: (prev?.stipendjuEarned ?? 0) + earned,
      super5Progressed: true,
    };

    const masteryXpGained = Math.max(
      prev ? 0 : 25,
      Math.round(dDurSec * 0.45 + dKills * 0.6 + dBossKills * 65 + (!prev && victory ? 150 : 0))
    );
    const masteryRes = awardClassMasteryXp(this.saveData, this.run.classId, masteryXpGained);
    this.lastRunMasteryReport = {
      classId: this.run.classId,
      xpGained: masteryRes.xpAdded,
      levelBefore: masteryRes.prevLevel,
      levelAfter: masteryRes.nextLevel,
      unlockedAlt: masteryRes.prevLevel < 5 && masteryRes.nextLevel >= 5,
    };

    if (this.run.isDailyChallenge) {
      const runDateKey = this.run.dailyDateKey ?? getDailyChallengeSpec().dateKey;
      const prevDaily = this.saveData.dailyBest;
      const prevIsNewerDay = Boolean(prevDaily && prevDaily.dateKey > runDateKey);
      if (!prevIsNewerDay) {
        const isNewDay = !prevDaily || prevDaily.dateKey !== runDateKey;
        const better =
          isNewDay ||
          this.run.score > prevDaily.bestScore ||
          (victory && !prevDaily.completed);
        this.saveData.dailyBest = {
          dateKey: runDateKey,
          bestScore: isNewDay ? this.run.score : Math.max(prevDaily.bestScore, this.run.score),
          completed: Boolean((!isNewDay && prevDaily?.completed) || victory),
          bestKills: isNewDay ? this.run.kills : Math.max(prevDaily.bestKills, this.run.kills),
          bestDurationSec: isNewDay ? durSec : Math.max(prevDaily.bestDurationSec, durSec),
        };
        if (better && victory) {
          this.callbacks.onAnnouncement('📅 DAILY CHALLENGE COMPLETE!', `Score: ${this.run.score.toLocaleString()}!`);
        }
      } else if (victory) {
        this.callbacks.onAnnouncement('📅 PAST DAILY COMPLETE!', `Score: ${this.run.score.toLocaleString()}!`);
      }
    }

    const newlyUnlockedAchs = evaluateAchievements(this.saveData);
    this.lastRunNewAchievements = newlyUnlockedAchs.map((a) => `${a.icon} ${a.name}`);
    for (const ach of newlyUnlockedAchs) {
      this.callbacks.onPickupBanner(`🏅 MEDAL: ${ach.name}`, `Claim +${ach.stipendjuReward} 🎓 in Medals tab!`, 'achievement');
    }

    if (this.currentRunIsSolo) {
      this.saveData = clearCheckpoint(this.saveData, true);
    }
    saveProgress(this.saveData);
    this.callbacks.onSaveChanged();
  }

  private recordDiscoveredBeggar(type: BeggarType): void {
    if (!this.saveData.discoveredBeggars.includes(type)) {
      this.saveData.discoveredBeggars.push(type);
      saveProgress(this.saveData);
      this.callbacks.onSaveChanged();
    }
  }

  private recordDiscoveredWeapon(id: import('../types').WeaponId): void {
    if (!this.saveData.discoveredWeapons.includes(id)) {
      this.saveData.discoveredWeapons.push(id);
      saveProgress(this.saveData);
    }
  }

  private recordDiscoveredRelic(id: import('../types').RelicId): void {
    if (!this.saveData.discoveredRelics.includes(id)) {
      this.saveData.discoveredRelics.push(id);
      saveProgress(this.saveData);
    }
  }

  private update(dt: number): void {
    if (this.webglContextLost && this.net.role === 'solo') return;
    this.sound.update(dt);
    AssetRegistry.getInstance().updateMixers(dt);

    if (this.state === 'TITLE' || this.state === 'MENU' || this.state === 'MAP_SELECT' || this.state === 'DISH_SELECT') {
      const autoRotSpd = this.dioramaDragActive
        ? 0
        : this.state === 'TITLE'
          ? 0.085
          : this.state === 'MAP_SELECT' || this.state === 'DISH_SELECT'
            ? 0.015
            : 0.04;
      if (!this.dioramaDragActive && Math.abs(this.dioramaAngularVel) > 0.0005) {
        this.maltaDiorama.rotateManual(this.dioramaAngularVel * dt);
        this.dioramaAngularVel *= Math.pow(0.06, dt);
      }
      this.maltaDiorama.update(dt, autoRotSpd);
      this.titleSwayTime += dt;

      const aspect = window.innerWidth / Math.max(1, window.innerHeight);
      const portrait = aspect < 0.85;
      const swayX = Math.sin(this.titleSwayTime * 0.22) * (this.state === 'MAP_SELECT' ? 0.2 : 1.0);
      const swayY = Math.sin(this.titleSwayTime * 0.3) * 0.28;

      const targetCamPos =
        this.state === 'TITLE'
          ? new THREE.Vector3(-1.8 + swayX, (portrait ? 14.5 : 9.8) + swayY, portrait ? 37.5 : 23.2)
          : this.state === 'MAP_SELECT'
            ? new THREE.Vector3(-1.8 + swayX, portrait ? 16.5 : 12.2, portrait ? 31.0 : 18.8)
            : new THREE.Vector3(2.2, 8.2, 15.2);
      const targetLook =
        this.state === 'MAP_SELECT'
          ? new THREE.Vector3(-1.6, 0.4, -1.2)
          : this.state === 'TITLE'
            ? new THREE.Vector3(-2.4, 0.85, -1.5)
            : new THREE.Vector3(1.6, 0.9, -1.3);

      if (this.state === 'TITLE') {
        this.maltaDiorama.titleFrame(aspect, targetLook, targetCamPos);
        targetCamPos.y += swayY * 0.35;
        if (this.titleSwayTime < 0.12) {
          this.camera.position.copy(targetCamPos);
          this.cameraLookCurrent.copy(targetLook);
        }
      }
      this.camera.position.lerp(targetCamPos, Math.min(1, dt * (this.dioramaDragActive ? 15 : 5)));
      this.cameraLookCurrent.lerp(targetLook, Math.min(1, dt * (this.dioramaDragActive ? 15 : 5)));
      this.camera.lookAt(this.cameraLookCurrent);
      return;
    }

    if (this.state === 'LEVEL_UP') {
      if (!this.waitingForTeammates) {
        this.levelUpTimeLeft = Math.max(0, this.levelUpTimeLeft - dt);
        this.callbacks.onLevelUpTimerTick(this.levelUpTimeLeft);
        if (this.levelUpTimeLeft <= 0) {
          this.selectUpgradeChoice(this.pickBestAutoUpgradeIndex());
          return;
        }
      }
      if (this.net.role === 'host' && this.pendingLevelUpPeers.size > 0) {
        this.teamLevelUpDeadline -= dt;
        if (this.teamLevelUpDeadline <= 0) {
          for (const [peerId, opts] of this.pendingLevelUpPeers.entries()) {
            if (opts[0]) this.combat.applyPeerUpgrade(peerId, opts[0]);
          }
          this.pendingLevelUpPeers.clear();
          this.checkTeamLevelUpComplete();
        }
      }
      return;
    }

    if (
      this.state === 'SHOP' ||
      this.state === 'OZ_SOFRA' ||
      this.state === 'TM_CHECKPOINT' ||
      this.state === 'ENDLESS_ESCALATION' ||
      this.state === 'FLOWER_SELLER' ||
      this.state === 'BOSS_CHEST'
    ) {
      if (this.state === 'SHOP' && this.net.role === 'host' && this.hostShopDone && this.pendingShopPeers.size > 0) {
        this.teamShopDeadline -= dt;
        if (this.teamShopDeadline <= 0) {
          this.pendingShopPeers.clear();
          this.checkTeamShopComplete();
        }
      }
      return;
    }

    if (this.state === 'ZOOMING') {
      this.updateZoomCinematic(dt);
      return;
    }

    if (this.state === 'PLAYING' && this.run) {
      if (this.fullMapPaused && this.net.role === 'solo') {
        return;
      }
      if (this.net.role !== 'client' && this.run.pendingLevelUps > 0) {
        this.openLevelUpModal();
        return;
      }
      const gp = this.pollGamepad();
      if (this.net.role === 'client') {
        this.updateClientPlaying(dt, gp);
        return;
      }

      const effectiveSpeed = this.net.role === 'solo' ? this.saveData.gameSpeed : 1;
      const simTotal = dt * effectiveSpeed;
      const substeps = Math.max(1, Math.min(8, Math.ceil(simTotal / 0.02)));
      const stepDt = simTotal / substeps;

      for (let s = 0; s < substeps; s++) {
        this.run.elapsedSec += stepDt;
        this.activeArena.update(stepDt);

        let mx = this.virtualMoveX + gp.mx;
        let mz = this.virtualMoveZ + gp.mz;
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;

        this.raycaster.setFromCamera(this.mouseNdc, this.camera);
        this.raycaster.ray.intersectPlane(this.groundPlane, this.aimWorldPoint);
        const aimX = Math.hypot(gp.aimDx, gp.aimDz) > 0.2 ? this.combat.playerX + gp.aimDx * 8 : this.aimWorldPoint.x;
        const aimZ = Math.hypot(gp.aimDx, gp.aimDz) > 0.2 ? this.combat.playerZ + gp.aimDz * 8 : this.aimWorldPoint.z;

        const bounds = this.activeArena.getZoneBounds(this.run.zoneIndex);
        const obstacles = this.activeArena.getObstacles(this.run.zoneIndex);

        this.combat.update(
          stepDt,
          this.run,
          {
            moveX: mx,
            moveZ: mz,
            aimX,
            aimZ,
            firing: this.mouseFiring || gp.firing,
            autoFire: this.saveData.autoFire,
            autoAim: this.saveData.autoAim && Math.hypot(gp.aimDx, gp.aimDz) <= 0.2,
          },
          bounds,
          obstacles
        );
        if (this.state !== 'PLAYING') break;

        this.waveDirector.update(stepDt, this.run);
        if (this.state !== 'PLAYING') break;
        if (isFunSurvivalMode(this.run.gameMode)) {
          const newly = this.grantFunModeMilestones(this.run.gameMode, this.run.elapsedSec, true);
          for (const lbl of newly) {
            if (!this.lastRunFunUnlocks.includes(lbl)) {
              this.lastRunFunUnlocks.push(lbl);
            }
          }
          if (this.run.advanceFunModeXp(stepDt)) {
            this.sound.playLevelUp();
            if (this.net.role === 'host') {
              this.pendingNetAnnouncements.push({ kind: 'sfx', sound: 'levelUp' });
            }
            this.openLevelUpModal();
            if (this.state !== 'PLAYING') break;
          }
        }
        this.effects.updateVisuals(
          stepDt,
          this.camera,
          window.innerWidth,
          window.innerHeight,
          { x: this.combat.playerX, z: this.combat.playerZ },
          obstacles
        );

        if (this.state !== 'PLAYING') break;
      }

      if (this.net.role === 'solo' && this.run) {
        this.checkpointAccum += dt;
        if (this.checkpointAccum >= 45) {
          this.checkpointAccum = 0;
          this.writeSoloCheckpoint();
        }
      }

      if (this.run.nightMode) {
        this.playerNightLight.position.set(this.combat.playerX, 5.2 + this.combat.getPlayerY(), this.combat.playerZ);
      }

      if (this.combat.coopPeers.size > 0) {
        const labels = this.combat.getSnapshotPlayers(this.run, this.net.localPeerId).map((sp) => ({
          id: sp.id,
          text: sp.downed ? `${sp.name} (DOWN ${Math.round(sp.reviveProgress * 100)}%)` : sp.name,
          x: sp.x,
          y: 2.35 + (sp.y ?? 0),
          z: sp.z,
          downed: sp.downed,
        }));
        this.effects.syncPlayerLabels(labels, this.camera, window.innerWidth, window.innerHeight);
      }

      if (this.net.role === 'host' && this.combat.coopPeers.size > 0) {
        this.snapshotAccum += dt;
        const sendInterval = this.combat.coopPeers.size >= 4 ? 0.05 : 0.033;
        if (this.snapshotAccum >= sendInterval) {
          this.snapshotAccum = 0;
          this.broadcastHostSnapshot();
        }
      }

      this.updateTopDownCamera(dt, this.combat.playerX, this.combat.playerZ, this.combat.getPlayerY());

      this.hudAccum += dt;
      if (this.hudAccum >= 0.08) {
        this.hudAccum = 0;
        this.callbacks.onHudTick();
      }
      return;
    }

    if (this.state === 'VICTORY') {
      this.activeArena.update(dt);
      const ex = this.activeArena.extractionPos;
      const targetPos = new THREE.Vector3(ex.x, 16, ex.z + 14);
      const targetLook = new THREE.Vector3(ex.x, 1.5, ex.z);
      this.camera.position.lerp(targetPos, Math.min(1, dt * 2.2));
      this.cameraLookCurrent.lerp(targetLook, Math.min(1, dt * 2.2));
      this.camera.lookAt(this.cameraLookCurrent);
    }
  }

  private updateClientPlaying(
    dt: number,
    gp: { mx: number; mz: number; aimDx: number; aimDz: number; firing: boolean }
  ): void {
    this.activeArena.update(dt);
    this.clientMirror.update(dt);
    const myCurPos = this.clientMirror.getPlayerPosition(this.net.localPeerId);
    const obsList = this.activeArena.getObstacles(this.run?.zoneIndex ?? 0);
    this.effects.updateVisuals(
      dt,
      this.camera,
      window.innerWidth,
      window.innerHeight,
      myCurPos ?? undefined,
      obsList
    );

    const snap = this.clientMirror.latestSnapshot;
    if (snap) {
      const labels = snap.players.map((sp) => ({
        id: sp.id,
        text: sp.downed ? `${sp.name} (DOWN ${Math.round(sp.reviveProgress * 100)}%)` : sp.name,
        x: sp.x,
        y: 2.35 + (sp.y ?? 0),
        z: sp.z,
        downed: sp.downed,
      }));
      this.effects.syncPlayerLabels(labels, this.camera, window.innerWidth, window.innerHeight);
    }

    this.raycaster.setFromCamera(this.mouseNdc, this.camera);
    this.raycaster.ray.intersectPlane(this.groundPlane, this.aimWorldPoint);

    let mx = this.virtualMoveX + gp.mx;
    let mz = this.virtualMoveZ + gp.mz;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;

    if (this.run) {
      this.clientMirror.applyLocalPrediction(this.net.localPeerId, mx, mz, this.run.stats.speed, dt, this.activeArena);
    }

    const myPosPre = this.clientMirror.getPlayerPosition(this.net.localPeerId);
    const useStickAim = Math.hypot(gp.aimDx, gp.aimDz) > 0.2 && Boolean(myPosPre);
    const aimX = useStickAim ? myPosPre!.x + gp.aimDx * 8 : this.aimWorldPoint.x;
    const aimZ = useStickAim ? myPosPre!.z + gp.aimDz * 8 : this.aimWorldPoint.z;

    this.clientInputAccum += dt;
    if (this.clientInputAccum >= 0.033) {
      this.clientInputAccum = 0;
      this.net.sendFastToHost({
        type: 'client_input',
        input: {
          mx,
          mz,
          aimX,
          aimZ,
          firing: this.saveData.autoFire || this.mouseFiring || gp.firing,
          dash: this.pendingTouchDash,
          skill: this.pendingTouchSkill,
        },
      });
      this.pendingTouchDash = false;
      this.pendingTouchSkill = false;
    }

    const myPos = this.clientMirror.getPlayerPosition(this.net.localPeerId);
    const fx = myPos?.x ?? this.activeArena.playerSpawnPos.x;
    const fy = myPos?.y ?? 0;
    const fz = myPos?.z ?? this.activeArena.playerSpawnPos.z;
    if (this.run?.nightMode) {
      this.playerNightLight.position.set(fx, 5.2 + fy, fz);
    }
    this.updateTopDownCamera(dt, fx, fz, fy);

    this.hudAccum += dt;
    if (this.hudAccum >= 0.08) {
      this.hudAccum = 0;
      this.callbacks.onHudTick();
    }
  }

  private broadcastHostSnapshot(): void {
    if (!this.run) return;
    const events = [...this.combat.netEvents, ...this.pendingNetAnnouncements];
    this.combat.netEvents.length = 0;
    this.pendingNetAnnouncements.length = 0;

    const busReady = this.activeArena.isBusReadyForBoarding();
    const busTriggered = busReady || this.lastBusTriggeredSent;
    if (busReady) this.lastBusTriggeredSent = true;
    const r2 = (n: number) => Math.round(n * 100) / 100;

    this.net.broadcastFast({
      type: 'world_snapshot',
      snapshot: {
        elapsedSec: r2(this.run.elapsedSec),
        zoneIndex: this.run.zoneIndex,
        waveNumber: this.run.waveNumber,
        level: this.run.level,
        xp: this.run.xp,
        xpToNext: this.run.xpToNext,
        euros: this.run.euros,
        kills: this.run.kills,
        score: this.run.score,
        endlessMode: this.run.endlessMode,
        endlessWave: this.run.endlessWave,
        nextBossSec: this.waveDirector.getNextBossSecondsRemaining(this.run),
        busTriggered,
        busReady,
        busDeparting: false,
        itemsMaxed: this.run.isAllItemsMaxed(),
        players: this.combat.getSnapshotPlayers(this.run, this.net.localPeerId).map((p) => ({
          ...p,
          x: r2(p.x),
          y: r2(p.y ?? 0),
          z: r2(p.z),
          vx: r2(p.vx),
          vz: r2(p.vz),
          facing: r2(p.facing),
        })),
        beggars: this.combat.beggars.map((b) => ({
          id: b.id,
          type: b.type,
          x: r2(b.x),
          y: r2(b.y),
          z: r2(b.z),
          vx: r2(b.vx),
          vz: r2(b.vz),
          facing: r2(b.visual.bodyGroup.rotation.y),
          hp: b.hp,
          maxHp: b.maxHp,
          flash: b.hitFlashTimer > 0,
          eliteMod: b.eliteMod,
        })),
        projectiles: this.effects.projectiles.map((p) => ({
          id: p.id,
          kind: p.kind,
          x: r2(p.x),
          y: r2(p.y ?? 0),
          z: r2(p.z),
          vx: r2(p.vx),
          vz: r2(p.vz),
          color: p.color,
          scale: r2(p.scale),
        })),
        pickups: this.effects.pickups.map((pk) => ({
          id: pk.id,
          kind: pk.kind,
          x: r2(pk.x),
          y: r2(pk.y ?? 0),
          z: r2(pk.z),
          tier:
            pk.kind === 'xp'
              ? this.effects.getXpTier(pk.value)
              : pk.kind === 'euro'
                ? this.effects.getEuroTier(pk.value)
                : undefined,
        })),
        hazards: this.effects.hazardZones.map((h) => ({
          id: h.id,
          kind: h.kind,
          x: r2(h.x),
          z: r2(h.z),
          radius: r2(h.radius),
        })),
        vendor: this.combat.getVendorSnapshot(),
        ozSofra: this.combat.getOzSofraSnapshot(),
        tmCheckpoint: this.combat.getTmCheckpointSnapshot(),
        flowerSeller: this.combat.getFlowerSellerSnapshot(),
        activeObjective: this.combat.getActiveObjectiveSnapshot(),
        weatherEvent: this.run.weatherEvent,
        weatherTimer: r2(this.run.weatherTimer),
        funBossWave: this.combat.getFunBossWaveSnapshot(),
        killStreak: this.run.killStreak,
        events,
      },
    });
  }

  getCameraZoom(): number {
    return this.targetCameraZoom;
  }

  setCameraZoom(zoom: number): void {
    this.targetCameraZoom = Math.max(0.62, Math.min(1.85, zoom));
  }

  private updateTopDownCamera(dt: number, targetX: number, targetZ: number, targetY = 0): void {
    if (!Number.isFinite(targetX) || !Number.isFinite(targetZ)) return;
    this.cameraShake = Math.max(0, Math.min(3.8, this.cameraShake - dt * (this.cameraShake > 1.2 ? 3.2 : 2.1)));
    const shakeX = (Math.random() - 0.5) * this.cameraShake * 1.35;
    const shakeY = (Math.random() - 0.5) * this.cameraShake * 0.9;
    const shakeZ = (Math.random() - 0.5) * this.cameraShake * 1.35;

    const lookOffsetX = Math.max(-2.2, Math.min(2.2, (this.aimWorldPoint.x - targetX) * 0.12));
    const lookOffsetZ = Math.max(-2.2, Math.min(2.2, (this.aimWorldPoint.z - targetZ) * 0.12));

    this.cameraZoom += (this.targetCameraZoom - this.cameraZoom) * Math.min(1, dt * 10);
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const portraitBoost = aspect < 0.85 ? 1.28 : this.isMobile && window.innerHeight <= 540 ? 1.08 : 1.0;
    const effZoom = this.cameraZoom * portraitBoost;
    const desiredPos = new THREE.Vector3(
      targetX + lookOffsetX + shakeX,
      21.5 * effZoom + targetY * 0.75 + shakeY,
      targetZ + 12.8 * effZoom + lookOffsetZ + shakeZ
    );
    const desiredLook = new THREE.Vector3(
      targetX + lookOffsetX * 0.6,
      0.5 + targetY,
      targetZ + lookOffsetZ * 0.6
    );

    this.camera.position.lerp(desiredPos, Math.min(1, dt * 6.5));
    this.cameraLookCurrent.lerp(desiredLook, Math.min(1, dt * 7.5));
    this.camera.lookAt(this.cameraLookCurrent);
  }

  private updateZoomCinematic(dt: number): void {
    const duration = 2.35;
    const swapAt = 1.2;
    this.zoomTimer += dt;

    if (this.zoomTimer < swapAt) {
      this.maltaDiorama.update(dt, 0.02);
      const t = this.zoomTimer / swapAt;
      const ease = t * t * (3 - 2 * t);

      const targetPos = this.maltaDiorama.getLocationWorldPosition(this.selectedMap);
      const diveCam = new THREE.Vector3(targetPos.x + 0.5, targetPos.y + 1.4, targetPos.z + 2.2);

      this.camera.position.lerpVectors(this.zoomStartPos, diveCam, ease);
      this.cameraLookCurrent.lerpVectors(this.zoomStartLook, targetPos, ease);
      this.camera.lookAt(this.cameraLookCurrent);

      const mist = Math.max(0, (t - 0.72) / 0.28);
      this.fadeEl.style.opacity = mist.toFixed(2);
    } else {
      const sp = this.activeArena.playerSpawnPos;
      if (!this.zoomSwapped) {
        this.zoomSwapped = true;
        this.maltaDiorama.setMapBeaconsMode(false);
        this.maltaDiorama.root.visible = false;
        this.activeArena.root.visible = true;
        this.effects.root.visible = true;
        if (this.net.role === 'client') {
          this.combat.actorGroup.visible = false;
          this.clientMirror.root.visible = true;
        } else {
          this.combat.actorGroup.visible = true;
          this.clientMirror.root.visible = false;
        }
        this.applyArenaAtmosphere(Boolean(this.run?.nightMode));

        this.camera.position.set(sp.x, 38, sp.z - 22);
        this.cameraLookCurrent.set(sp.x, 1, sp.z - 8);
        this.camera.lookAt(this.cameraLookCurrent);
      }

      this.activeArena.update(dt);
      const t2 = Math.min(1, (this.zoomTimer - swapAt) / (duration - swapAt));
      const easeOut = 1 - Math.pow(1 - t2, 3);

      this.fadeEl.style.opacity = Math.max(0, 1 - t2 * 2.4).toFixed(2);

      if (this.net.role !== 'client') {
        this.combat.playerX = sp.x + (this.combat.coopPeers.size > 0 ? -1.8 : 0);
        this.combat.playerZ = sp.z - 3.0 + 3.0 * easeOut;
        this.combat.playerVisual.root.position.set(this.combat.playerX, 0, this.combat.playerZ);
        this.combat.playerVisual.bodyGroup.rotation.y = 0;
        const walkSin = Math.sin(t2 * Math.PI * 6) * 0.4;
        this.combat.playerVisual.leftLeg.rotation.x = walkSin;
        this.combat.playerVisual.rightLeg.rotation.x = -walkSin;
      }

      const highCam = new THREE.Vector3(sp.x, 38, sp.z - 22);
      const playCam = new THREE.Vector3(sp.x, 21.5, sp.z + 12.8);
      const highLook = new THREE.Vector3(sp.x, 1, sp.z - 8);
      const playLook = new THREE.Vector3(sp.x, 0.5, sp.z);

      this.camera.position.lerpVectors(highCam, playCam, easeOut);
      this.cameraLookCurrent.lerpVectors(highLook, playLook, easeOut);
      this.camera.lookAt(this.cameraLookCurrent);

      if (this.zoomTimer >= duration && this.run) {
        this.fadeEl.style.opacity = '0';
        const runRef = this.run;
        if (this.net.role !== 'client') {
          this.combat.playerVisual.leftLeg.rotation.x = 0;
          this.combat.playerVisual.rightLeg.rotation.x = 0;
        }
        this.setState('PLAYING');
        if (this.net.role !== 'client') {
          this.waveDirector.announceZoneStart(runRef);
          this.effects.spawnSpeechBubble(
            this.combat.playerX,
            2.35,
            this.combat.playerZ,
            MAP_CONFIGS[runRef.mapId].spawnHighlight,
            true,
            2.6
          );
        }
        if (this.net.role === 'solo') {
          this.writeSoloCheckpoint();
        }
      }
    }
  }

  private grantFunModeMilestones(mode: FunModeId, elapsedSec: number, liveBanner: boolean): string[] {
    const unlockedLabels: string[] = [];
    const list = FUN_MODE_MILESTONES[mode];
    let mutated = false;
    for (const m of list) {
      if (elapsedSec < m.timeSec) continue;
      if (m.kind === 'gear') {
        if (!this.saveData.ownedGear.includes(m.gearId)) {
          this.saveData.ownedGear.push(m.gearId);
          unlockedLabels.push(`${m.icon} ${m.label}`);
          mutated = true;
          if (liveBanner) {
            this.callbacks.onPickupBanner(`🎁 UNLOCKED: ${m.label}!`, 'Għal Pjaċir Milestone', 'achievement');
          }
        }
      } else {
        if (!this.saveData.unlockedClasses.includes(m.classId)) {
          this.saveData.unlockedClasses.push(m.classId);
          unlockedLabels.push(`${m.icon} ${m.label}`);
          mutated = true;
          if (liveBanner) {
            this.callbacks.onPickupBanner(`🎉 CLASS UNLOCKED: ${m.label}!`, '10:00 Għal Pjaċir Champion!', 'achievement');
          }
        }
      }
      this.run?.awardedFunMilestones.add(m.timeSec);
    }
    if (mutated) {
      saveProgress(this.saveData);
      this.callbacks.onSaveChanged();
    }
    return unlockedLabels;
  }

  private writeSoloCheckpoint(): void {
    if (this.net.role !== 'solo' || !this.run) return;
    const waveState = this.waveDirector.getCheckpointState();
    const cp: RunCheckpoint = {
      checkpointId: `cp_${Date.now()}`,
      createdAt: Date.now(),
      seed: this.run.seed,
      mapId: this.run.mapId,
      gameMode: this.run.gameMode,
      endlessMode: this.run.endlessMode,
      endlessWave: this.run.endlessWave,
      isDailyChallenge: this.run.isDailyChallenge,
      dailyDateKey: this.run.isDailyChallenge ? (this.run.dailyDateKey ?? getDailyChallengeSpec().dateKey) : undefined,
      mutators: [...this.run.mutators],
      zoneIndex: this.run.zoneIndex,
      waveNumber: this.run.waveNumber,
      bossKills: this.run.bossKills,
      ozSofraDeals: [...this.run.ozSofraDeals],
      cursedDeals: [...this.run.cursedDeals],
      endlessEscalations: [...this.run.endlessEscalations],
      ...waveState,
      pendingLevelUps: this.run.pendingLevelUps + (this.state === 'LEVEL_UP' ? 1 : 0),
      revivalsLeft: this.run.revivalsLeft,
      lastChanceLeft: this.run.lastChanceLeft,
      extraLivesLeft: this.run.extraLivesLeft,
      extraLifeUsed: this.run.extraLifeUsed,
      tempArmorBonus: this.run.tempArmorBonus,
      tempDamageReduction: this.run.tempDamageReduction,
      tempHpRegenBonus: this.run.tempHpRegenBonus,
      tempDashCdrBonus: this.run.tempDashCdrBonus,
      tempSpeedBonus: this.run.tempSpeedBonus,
      tempMaxHpBonus: this.run.tempMaxHpBonus,
      roseBlessings: this.run.roseBlessings,
      bankedSummary: this.bankedSummary ? { ...this.bankedSummary } : undefined,
      difficulty: this.run.difficultyId,
      classId: this.run.classId,
      nightMode: this.run.nightMode,
      elapsedSec: this.run.elapsedSec,
      level: this.run.level,
      xp: this.run.xp,
      euros: this.run.euros,
      kills: this.run.kills,
      score: this.run.score,
      hp: this.run.stats.hp,
      weapons: Array.from(this.run.weapons.entries()).map(([id, level]) => ({
        id,
        level,
        rarityMult: this.run!.weaponRarityMult.get(id) ?? 1,
      })),
      relics: this.run.relics.map((id) => ({
        id,
        level: this.run!.getRelicLevel(id),
        rarityMult: this.run!.relicRarityMult.get(id) ?? 1,
      })),
      evolutions: [...this.run.evolutions],
      activeDishId: this.run.activeMealBuff?.dishId,
      activeDishQuality: this.run.activeMealBuff?.quality,
      consumed: false,
    };
    this.saveData = saveCheckpoint(this.saveData, cp);
  }

  private updateMapBeaconHover(clientX: number, clientY: number): MapId | null {
    if (this.state !== 'MAP_SELECT') return null;
    this.mouseNdc.x = (clientX / window.innerWidth) * 2 - 1;
    this.mouseNdc.y = -(clientY / window.innerHeight) * 2 + 1;
    this.raycaster.setFromCamera(this.mouseNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.maltaDiorama.getBeaconHitMeshes(), false);
    const hitId = hits.length > 0 ? ((hits[0].object.userData.mapId as MapId) ?? null) : null;
    if (hitId !== this.hoveredMap) {
      this.hoveredMap = hitId;
      this.maltaDiorama.setBeaconSelection(this.selectedMap, this.hoveredMap);
      this.callbacks.onMapSelectHoverChanged?.(hitId);
    }
    return hitId;
  }

  private bindInput(): void {
    const handleResize = () => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      window.scrollTo(0, 0);
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', () => {
      handleResize();
      window.setTimeout(handleResize, 120);
    });
    window.visualViewport?.addEventListener('resize', handleResize);

    window.addEventListener('blur', () => {
      this.windowFocused = false;
      this.keys.clear();
      this.virtualMoveX = 0;
      this.virtualMoveZ = 0;
      this.lastPinchDist = null;
      this.mouseFiring = false;
    });

    window.addEventListener('focus', () => {
      this.windowFocused = true;
    });

    const flushCheckpoint = () => {
      if (
        this.currentRunIsSolo &&
        this.net.role === 'solo' &&
        this.run &&
        this.state !== 'TITLE' &&
        this.state !== 'MENU' &&
        this.state !== 'GAME_OVER' &&
        this.state !== 'VICTORY'
      ) {
        this.writeSoloCheckpoint();
      }
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flushCheckpoint();
    });
    window.addEventListener('pagehide', flushCheckpoint);

    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);

      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') {
        if (e.code === 'Escape') {
          (document.activeElement as HTMLElement).blur();
        }
        return;
      }

      // Global Konami Code detection!
      if (e.code === KONAMI_SEQUENCE[this.konamiIndex]) {
        this.konamiIndex += 1;
        if (this.konamiIndex >= KONAMI_SEQUENCE.length) {
          this.konamiIndex = 0;
          this.activateKonamiUnlock();
        }
      } else {
        this.konamiIndex = e.code === KONAMI_SEQUENCE[0] ? 1 : 0;
      }

      if (e.code === 'KeyM') {
        this.toggleMute();
        return;
      }

      if (this.state === 'TITLE') {
        if (document.querySelector('.title-modal-overlay, #help-encyclopaedia-modal')) {
          return;
        }
        if (e.code === 'Tab') {
          e.preventDefault();
          (document.getElementById('btn-title-phone') as HTMLButtonElement | null)?.click();
          return;
        }
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          document.getElementById('btn-title-play')?.click();
        }
        return;
      }

      if (this.state === 'MENU') {
        if (e.code === 'Escape') {
          this.returnToTitle();
        } else if (
          e.code === 'Enter' &&
          this.net.role !== 'client' &&
          document.getElementById('btn-start-run')
        ) {
          e.preventDefault();
          this.openMapSelect();
        }
        return;
      }

      if (this.state === 'MAP_SELECT') {
        if (e.code === 'Escape') {
          this.openPlayMenu();
        } else if (e.code === 'Enter') {
          e.preventDefault();
          this.openDishSelect();
        }
        return;
      }

      if (this.state === 'DISH_SELECT') {
        if (e.code === 'Escape' && this.net.role !== 'client') {
          this.openMapSelect();
        } else if (e.code === 'Enter' && this.net.role !== 'client') {
          e.preventDefault();
          this.confirmStartRunFromDishSelect();
        }
        return;
      }

      if (this.state === 'LEVEL_UP') {
        const num = e.code.startsWith('Digit')
          ? Number(e.code.slice(5))
          : e.code.startsWith('Numpad')
            ? Number(e.code.slice(6))
            : NaN;
        if (num >= 1 && num <= 3) {
          e.preventDefault();
          if (e.shiftKey) {
            this.banishUpgradeChoice(num - 1);
          } else {
            this.selectUpgradeChoice(num - 1);
          }
        } else if (e.code === 'KeyR') {
          e.preventDefault();
          this.rerollUpgradeChoices();
        }
        return;
      }

      if (this.state === 'ROUTE_CHOICE') {
        const num = e.code.startsWith('Digit')
          ? Number(e.code.slice(5))
          : e.code.startsWith('Numpad')
            ? Number(e.code.slice(6))
            : NaN;
        if (num >= 1 && num <= 3) {
          e.preventDefault();
          this.selectRouteChoice(num - 1);
        }
        return;
      }

      if (this.state === 'OZ_SOFRA') {
        if (e.code === 'Escape') {
          this.closeOzSofraModal();
        }
        return;
      }
      if (this.state === 'TM_CHECKPOINT') {
        if (e.code === 'Escape') {
          this.closeTmCheckpointModal();
        }
        return;
      }
      if (this.state === 'ENDLESS_ESCALATION') {
        if (e.code === 'Escape') {
          this.closeEndlessEscalationModal();
        }
        return;
      }
      if (this.state === 'FLOWER_SELLER') {
        if (e.code === 'Escape') {
          this.closeFlowerSellerModal();
        }
        return;
      }

      if (this.state === 'BOSS_CHEST') {
        if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          this.closeBossChestModal();
        }
        return;
      }

      if (this.state === 'SHOP') {
        const num = e.code.startsWith('Digit')
          ? Number(e.code.slice(5))
          : e.code.startsWith('Numpad')
            ? Number(e.code.slice(6))
            : NaN;
        if (num >= 1 && num <= 6) {
          e.preventDefault();
          this.buyShopItem(num - 1);
        } else if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          this.leaveShopToNextZone();
        }
        return;
      }

      if (this.state === 'PAUSED') {
        if (e.code === 'Escape' || e.code === 'KeyP' || e.code === 'Space') {
          e.preventDefault();
          this.togglePause();
        } else if (e.code === 'KeyS') {
          this.toggleGameSpeed();
        } else if (e.code === 'KeyA') {
          this.toggleAutoPickUpgrades();
        } else if (e.code === 'KeyU') {
          this.toggleRunInBackground();
        } else if (e.code === 'KeyF') {
          this.toggleAutoFire();
        } else if (e.code === 'KeyQ') {
          this.toggleAutoAim();
        }
        return;
      }

      if (this.state === 'VICTORY' || this.state === 'GAME_OVER') {
        if ((e.code === 'Enter' || e.code === 'KeyR') && this.net.role !== 'client') {
          e.preventDefault();
          this.retryLastRun();
        } else if (e.code === 'KeyE' && this.state === 'VICTORY' && this.net.role !== 'client') {
          this.continueEndlessFromVictory();
        } else if (e.code === 'Escape') {
          this.abandonRunToMenu();
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.state === 'PLAYING') {
          if (this.fullMapPaused) return;
          this.togglePause();
        }
        return;
      }

      if (this.state === 'PLAYING' && this.run && !this.fullMapPaused) {
        if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
          e.preventDefault();
          if (this.net.role === 'client') {
            this.pendingTouchDash = true;
            return;
          }
          let mx = this.virtualMoveX;
          let mz = this.virtualMoveZ;
          if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
          if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;
          if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
          if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
          this.combat.triggerDash(this.run, mx, mz);
        } else if (e.code === 'KeyE') {
          if (this.net.role === 'client') {
            this.pendingTouchSkill = true;
          } else {
            this.combat.triggerActiveSkill(this.run);
          }
        } else if (e.code === 'KeyQ') {
          this.toggleAutoAim();
        } else if (e.code === 'KeyF') {
          this.toggleAutoFire();
        } else if (e.code === 'Equal' || e.code === 'NumpadAdd') {
          this.targetCameraZoom = Math.max(0.62, this.targetCameraZoom - 0.14);
        } else if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
          this.targetCameraZoom = Math.min(1.85, this.targetCameraZoom + 0.14);
        } else if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3' || e.code === 'Digit4') {
          const idx = Number(e.code.slice(5)) - 1;
          this.sendCoopCallout(idx);
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    const isDioramaDragTarget = (target: EventTarget | null): boolean => {
      if (this.state !== 'TITLE' && this.state !== 'MENU' && this.state !== 'MAP_SELECT') return false;
      const el = target as HTMLElement | null;
      if (!el) return true;
      if (el.closest('.phone-backdrop, .menu-panel, .map-info-card, .help-modal-overlay, .scratch-modal-overlay, .modal-box, button, input, a, .pill-badge, .help-fab, .bottom-left-euro-pill')) {
        return false;
      }
      return true;
    };

    window.addEventListener('mousemove', (e) => {
      this.mouseNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouseNdc.y = -(e.clientY / window.innerHeight) * 2 + 1;
      if (this.dioramaDragActive) {
        const dx = e.clientX - this.dioramaLastX;
        this.dioramaLastX = e.clientX;
        this.dioramaDragDist += Math.abs(dx);
        const deltaYaw = dx * 0.0055;
        this.maltaDiorama.rotateManual(deltaYaw);
        this.dioramaAngularVel = THREE.MathUtils.clamp(deltaYaw / 0.016, -1.7, 1.7);
        return;
      }
      if (this.state === 'MAP_SELECT') {
        this.updateMapBeaconHover(e.clientX, e.clientY);
      }
    });

    window.addEventListener('mousedown', (e) => {
      this.sound.unlock();
      if (e.button === 0 && isDioramaDragTarget(e.target)) {
        this.dioramaDragActive = true;
        this.dioramaLastX = e.clientX;
        this.dioramaDragDist = 0;
        this.dioramaAngularVel = 0;
        return;
      }
      if ((e.target as HTMLElement)?.closest('.ui-interactive')) return;

      if (this.state !== 'PLAYING' || !this.run) return;

      if (e.button === 0) {
        this.mouseFiring = true;
      } else if (e.button === 2) {
        if (this.net.role === 'client') {
          this.pendingTouchSkill = true;
        } else {
          this.combat.triggerActiveSkill(this.run);
        }
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.mouseFiring = false;
        if (this.dioramaDragActive) {
          const wasClick = this.dioramaDragDist <= 6;
          this.dioramaDragActive = false;
          if (wasClick && this.state === 'MAP_SELECT') {
            const hit = this.updateMapBeaconHover(e.clientX, e.clientY);
            if (hit) {
              this.sound.playMenuClick();
              this.setSelectedMap(hit);
            }
          }
        }
      }
    });

    window.addEventListener('contextmenu', (e) => {
      if (this.state === 'PLAYING') e.preventDefault();
    });

    window.addEventListener(
      'wheel',
      (e) => {
        if (this.state !== 'PLAYING') return;
        if ((e.target as HTMLElement)?.closest('.ui-interactive')) return;
        e.preventDefault();
        this.targetCameraZoom = Math.max(
          0.62,
          Math.min(1.85, this.targetCameraZoom + Math.sign(e.deltaY) * 0.1)
        );
      },
      { passive: false }
    );

    for (const evt of ['gesturestart', 'gesturechange', 'gestureend'] as const) {
      document.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
    }

    window.addEventListener(
      'touchstart',
      (e) => {
        this.sound.unlock();
        document.body.classList.add('is-touch');
        if (e.touches.length >= 2) {
          e.preventDefault();
        }
        if (e.touches.length === 1 && isDioramaDragTarget(e.target)) {
          this.dioramaDragActive = true;
          this.dioramaLastX = e.touches[0].clientX;
          this.dioramaDragDist = 0;
          this.dioramaAngularVel = 0;
          return;
        }
        if (e.touches.length === 2 && this.state === 'PLAYING') {
          const t0Interactive = (e.touches[0].target as HTMLElement | null)?.closest('.ui-interactive');
          const t1Interactive = (e.touches[1].target as HTMLElement | null)?.closest('.ui-interactive');
          if (t0Interactive || t1Interactive) {
            this.lastPinchDist = null;
            return;
          }
          this.lastPinchDist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
        }
      },
      { passive: false }
    );

    window.addEventListener(
      'touchmove',
      (e) => {
        if (e.touches.length >= 2) {
          e.preventDefault();
        }
        if (e.touches.length === 1 && this.dioramaDragActive) {
          const tx = e.touches[0].clientX;
          const dx = tx - this.dioramaLastX;
          this.dioramaLastX = tx;
          this.dioramaDragDist += Math.abs(dx);
          const deltaYaw = dx * 0.0065;
          this.maltaDiorama.rotateManual(deltaYaw);
          this.dioramaAngularVel = THREE.MathUtils.clamp(deltaYaw / 0.016, -1.7, 1.7);
          return;
        }
        if (e.touches.length === 2 && this.state === 'PLAYING') {
          const t0Interactive = (e.touches[0].target as HTMLElement | null)?.closest('.ui-interactive');
          const t1Interactive = (e.touches[1].target as HTMLElement | null)?.closest('.ui-interactive');
          if (t0Interactive || t1Interactive) return;
          const dist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          if (this.lastPinchDist !== null && dist > 10) {
            const delta = (this.lastPinchDist - dist) * 0.0045;
            this.targetCameraZoom = Math.max(0.62, Math.min(1.85, this.targetCameraZoom + delta));
          }
          this.lastPinchDist = dist;
        }
      },
      { passive: false }
    );

    const resetPinch = (e: TouchEvent) => {
      if (e.touches.length === 0 && this.dioramaDragActive) {
        const wasTap = this.dioramaDragDist <= 8;
        this.dioramaDragActive = false;
        if (wasTap && this.state === 'MAP_SELECT' && e.changedTouches.length > 0) {
          const hit = this.updateMapBeaconHover(
            e.changedTouches[0].clientX,
            e.changedTouches[0].clientY
          );
          if (hit) {
            this.sound.playMenuClick();
            this.setSelectedMap(hit);
          }
        }
      }
      if (e.touches.length < 2) {
        this.lastPinchDist = null;
      }
    };
    window.addEventListener('touchend', resetPinch);
    window.addEventListener('touchcancel', resetPinch);
  }
}
