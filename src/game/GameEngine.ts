import * as THREE from 'three';
import type {
  BeggarType,
  ClassId,
  DifficultyId,
  GameState,
  MetaUpgradeId,
  NetEvent,
  NetMessage,
  RouteOption,
  SaveData,
  ShopItem,
  UpgradeOption,
} from '../types';
import { META_UPGRADES, STUDENT_CLASSES } from '../data/config';
import { buildKioskShopItems, RELICS, ROUTE_CHOICES } from '../data/upgrades';
import { MaltaDiorama } from '../scene/MaltaDiorama';
import { VallettaArena } from '../scene/VallettaArena';
import { EffectsManager } from '../scene/EffectsManager';
import { SoundEngine } from '../audio/sound';
import { loadSave, saveProgress } from '../utils/storage';
import { randomSeedCode } from '../utils/rng';
import { MultiplayerManager } from '../net/MultiplayerManager';
import { ClientMirror } from '../net/ClientMirror';
import { RunState } from './RunState';
import { CombatSystem } from './CombatSystem';
import { WaveDirector } from './WaveDirector';

export interface EngineCallbacks {
  onStateChanged: (state: GameState) => void;
  onAnnouncement: (title: string, subtitle: string) => void;
  onLevelUpChoices: (choices: UpgradeOption[]) => void;
  onRouteChoices: (choices: RouteOption[]) => void;
  onShopOpened: (items: ShopItem[]) => void;
  onHudTick: () => void;
  onSaveChanged: () => void;
  onLobbyChanged: () => void;
  onLevelUpTimerTick: (secondsLeft: number) => void;
}

export class GameEngine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly maltaDiorama: MaltaDiorama;
  readonly vallettaArena: VallettaArena;
  readonly effects: EffectsManager;
  readonly sound: SoundEngine;
  readonly combat: CombatSystem;
  readonly waveDirector: WaveDirector;
  readonly net: MultiplayerManager;
  readonly clientMirror: ClientMirror;
  readonly isMobile: boolean;

  saveData: SaveData;
  state: GameState = 'TITLE';
  run: RunState | null = null;
  selectedDifficulty: DifficultyId = 'rush_hour';
  selectedClass: ClassId = 'sports';
  seedInput = randomSeedCode();
  playerName = `Student-${Math.floor(10 + Math.random() * 89)}`;
  joinRoomInput = '';
  waitingForTeammates = false;

  currentUpgradeChoices: UpgradeOption[] = [];
  currentRouteChoices: RouteOption[] = [];
  currentShopItems: ShopItem[] = [];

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
  private virtualMoveX = 0;
  private virtualMoveZ = 0;
  private pendingTouchDash = false;
  private pendingTouchSkill = false;
  private lastPinchDist: number | null = null;
  private mouseNdc = new THREE.Vector2(0, 0);
  private mouseFiring = false;
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private aimWorldPoint = new THREE.Vector3(0, 0, 0);

  private rafId = 0;
  private bgTimerId: number | null = null;
  private lastTime = 0;
  private lastStepTimestamp = 0;
  private windowFocused = true;
  private hudAccum = 0;
  private snapshotAccum = 0;
  private clientInputAccum = 0;
  private endSummaryStipendju = 0;

  // Co-op host tracking for level-up draft barriers & 20s auto-pick timer
  levelUpTimeLeft = 20.0;
  private pendingLevelUpPeers = new Map<string, UpgradeOption[]>();
  private hostLevelUpPicked = false;
  private teamLevelUpDeadline = 0;
  private pendingNetAnnouncements: NetEvent[] = [];
  private lastBusTriggeredSent = false;

  constructor(
    canvasContainer: HTMLElement,
    overlayLayer: HTMLDivElement,
    fadeEl: HTMLDivElement,
    callbacks: EngineCallbacks
  ) {
    this.saveData = loadSave();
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

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.isMobile ? 1.5 : 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = this.isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    canvasContainer.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcce7f7);
    this.scene.fog = new THREE.Fog(0xd0e9f7, 95, 500);

    const initPortrait = window.innerWidth / Math.max(1, window.innerHeight) < 0.85;
    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.35, 1200);
    this.camera.position.set(-1.6, initPortrait ? 11.4 : 9.6, initPortrait ? 28.0 : 22.8);
    this.camera.lookAt(this.cameraLookCurrent);

    const hemi = new THREE.HemisphereLight(0xfff6dc, 0x3b6e8c, 0.85);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1cc, 1.55);
    sun.position.set(28, 44, 22);
    sun.castShadow = true;
    const shadowRes = this.isMobile ? 1024 : 2048;
    sun.shadow.mapSize.set(shadowRes, shadowRes);
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 220;
    sun.shadow.camera.left = -75;
    sun.shadow.camera.right = 75;
    sun.shadow.camera.top = 130;
    sun.shadow.camera.bottom = -95;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    const warmRim = new THREE.DirectionalLight(0xffcf88, 0.55);
    warmRim.position.set(55, 22, -75);
    this.scene.add(warmRim);

    this.maltaDiorama = new MaltaDiorama();
    this.scene.add(this.maltaDiorama.root);

    this.vallettaArena = new VallettaArena();
    this.vallettaArena.root.visible = false;
    this.scene.add(this.vallettaArena.root);

    this.effects = new EffectsManager(overlayLayer);
    this.effects.root.visible = false;
    this.scene.add(this.effects.root);

    this.clientMirror = new ClientMirror(this.effects, this.sound);
    this.clientMirror.root.visible = false;
    this.scene.add(this.clientMirror.root);

    this.combat = new CombatSystem(this.vallettaArena, this.effects, this.sound, {
      onLevelUp: () => this.openLevelUpModal(),
      onPlayerDied: () => this.finishRun(false),
      onBossDefeated: (type) => {
        if (this.run) this.waveDirector.onBossDefeated(type, this.run);
      },
      onBeggarEncountered: (type) => this.recordDiscoveredBeggar(type),
      onCameraShake: (amt) => {
        this.cameraShake = Math.max(this.cameraShake, amt);
      },
    });
    this.combat.actorGroup.visible = false;
    this.scene.add(this.combat.actorGroup);

    this.waveDirector = new WaveDirector(this.vallettaArena, this.combat, {
      onAnnouncement: (t, s) => {
        this.callbacks.onAnnouncement(t, s);
        if (this.net.role === 'host') {
          this.pendingNetAnnouncements.push({ kind: 'announcement', title: t, subtitle: s });
        }
      },
      onZoneCleared: () => this.openRouteChoiceModal(),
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
        if (this.pendingLevelUpPeers.delete(peerId)) {
          this.checkTeamLevelUpComplete();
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
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.lastStepTimestamp = now;
      this.update(dt);
      this.renderer.render(this.scene, this.camera);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);

    // Fallback background ticker when "Run Unfocused" is enabled and rAF is throttled
    this.bgTimerId = window.setInterval(() => {
      if (!this.saveData.runInBackground) return;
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
    this.net.updateLocalProfile(this.playerName, this.selectedClass);
  }

  setSelectedClass(classId: ClassId): void {
    this.selectedClass = classId;
    this.net.updateLocalProfile(this.playerName, classId);
  }

  setSelectedDifficulty(diff: DifficultyId): void {
    this.selectedDifficulty = diff;
    this.net.updateHostSettings(diff, this.seedInput);
  }

  setSeedInput(seed: string): void {
    this.seedInput = seed;
    this.net.updateHostSettings(this.selectedDifficulty, seed);
  }

  private setState(next: GameState): void {
    this.state = next;
    if (next !== 'PLAYING') {
      this.virtualMoveX = 0;
      this.virtualMoveZ = 0;
      this.mouseFiring = false;
    }
    this.callbacks.onStateChanged(next);
  }

  setVirtualMove(x: number, z: number): void {
    this.virtualMoveX = x;
    this.virtualMoveZ = z;
  }

  triggerMobileDash(): void {
    if (this.state !== 'PLAYING' || !this.run) return;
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
    if (this.state !== 'PLAYING' || !this.run) return;
    this.sound.unlock();
    if (this.net.role === 'client') {
      this.pendingTouchSkill = true;
      return;
    }
    this.combat.triggerActiveSkill(this.run);
  }

  openPlayMenu(): void {
    this.sound.playMenuClick();
    if (this.run) {
      this.run.score += 0;
    }
    this.setState('MENU');
  }

  returnToTitle(): void {
    this.sound.playMenuClick();
    this.showMaltaDiorama();
    this.setState('TITLE');
  }

  private showMaltaDiorama(): void {
    this.maltaDiorama.root.visible = true;
    this.vallettaArena.root.visible = false;
    this.effects.root.visible = false;
    this.combat.actorGroup.visible = false;
    this.clientMirror.root.visible = false;
    this.effects.clearAll();
    this.combat.clearEntities();
    this.clientMirror.clear();
    this.scene.background = new THREE.Color(0xcce7f7);
    this.scene.fog = new THREE.Fog(0xd0e9f7, 95, 500);
  }

  startNewRun(seed?: string): void {
    if (this.net.role === 'client') return;
    this.sound.playZoomStart();
    const chosenSeed = (seed ?? this.seedInput).trim() || randomSeedCode();
    this.seedInput = chosenSeed;

    const isHost = this.net.role === 'host';
    if (isHost) {
      this.net.updateHostSettings(this.selectedDifficulty, chosenSeed);
      this.net.broadcast({
        type: 'start_game',
        seed: chosenSeed,
        difficulty: this.selectedDifficulty,
        members: this.net.members,
      });
    }

    this.run = new RunState(chosenSeed, this.selectedDifficulty, this.selectedClass, this.saveData);
    this.recordDiscoveredWeapon(this.run.weapons.keys().next().value!);
    this.recordDiscoveredRelic(this.run.relics[0]);

    this.effects.clearAll();
    this.clientMirror.clear();
    this.combat.recordNetEvents = isHost;
    this.combat.initRun(this.run, this.net.members, this.net.localPeerId);
    this.waveDirector.resetForNewRun(this.run);
    this.lastBusTriggeredSent = false;
    this.pendingNetAnnouncements.length = 0;

    this.maltaDiorama.root.visible = true;
    this.vallettaArena.root.visible = false;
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

  private startClientRun(seed: string, difficulty: DifficultyId): void {
    this.sound.playZoomStart();
    this.run = new RunState(seed, difficulty, this.selectedClass, this.saveData);
    this.effects.clearAll();
    this.combat.clearEntities();
    this.clientMirror.clear();
    this.vallettaArena.setZone(0);
    this.vallettaArena.resetBusState();
    this.waitingForTeammates = false;

    this.maltaDiorama.root.visible = true;
    this.vallettaArena.root.visible = false;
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

  private handleNetMessage(fromPeerId: string, msg: NetMessage): void {
    if (this.net.role === 'host') {
      if (msg.type === 'client_input') {
        this.combat.setPeerInput(fromPeerId, msg.input);
      } else if (msg.type === 'level_up_pick') {
        const offered = this.pendingLevelUpPeers.get(fromPeerId);
        if (offered && offered[msg.optionIndex]) {
          this.combat.applyPeerUpgrade(fromPeerId, offered[msg.optionIndex]);
        }
        this.pendingLevelUpPeers.delete(fromPeerId);
        this.checkTeamLevelUpComplete();
      }
      return;
    }

    // Client handling messages from Host
    if (msg.type === 'start_game') {
      this.startClientRun(msg.seed, msg.difficulty);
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

      const me = s.players.find((p) => p.id === this.net.localPeerId);
      if (me) {
        this.run.stats.hp = me.hp;
        this.run.stats.maxHp = me.maxHp;
        this.run.dashCooldownTimer = me.dashCd;
        this.run.activeSkillCooldown = me.skillCd;
      }

      if (this.vallettaArena.getZoneIndex() !== s.zoneIndex) {
        this.vallettaArena.setZone(s.zoneIndex);
      }
      if (s.busTriggered && !this.vallettaArena.isBusReadyForBoarding()) {
        this.vallettaArena.triggerExtractionBus();
      }
      if (s.busDeparting) {
        this.vallettaArena.startBusDeparture();
      }

      this.clientMirror.applySnapshot(s, (t, sub) => this.callbacks.onAnnouncement(t, sub));
    } else if (msg.type === 'level_up_offer') {
      if (this.run) this.run.level = msg.level;
      this.waitingForTeammates = false;
      this.levelUpTimeLeft = 20.0;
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
    } else if (msg.type === 'resume_play') {
      this.waitingForTeammates = false;
      if (this.state !== 'ZOOMING') {
        this.setState('PLAYING');
      }
    } else if (msg.type === 'route_selected') {
      this.vallettaArena.setZone(msg.zoneIndex);
      this.setState('PLAYING');
    } else if (msg.type === 'run_ended') {
      this.finishClientRun(msg.victory, msg.score, msg.kills, msg.stipendju);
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
    this.saveData.gameSpeed = speed;
    saveProgress(this.saveData);
    this.callbacks.onSaveChanged();
    return this.saveData.gameSpeed;
  }

  toggleGameSpeed(): 1 | 2 | 3 | 4 | 5 {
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
    this.saveData.runInBackground = !this.saveData.runInBackground;
    saveProgress(this.saveData);
    this.callbacks.onSaveChanged();
    return this.saveData.runInBackground;
  }

  unlockClass(id: ClassId): boolean {
    if (this.saveData.unlockedClasses.includes(id)) return true;
    const cfg = STUDENT_CLASSES[id];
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
    const cost = cfg.baseCost + rank * cfg.costStep;
    if (this.saveData.stipendju < cost) return false;

    this.saveData.stipendju -= cost;
    this.saveData.metaUpgrades[id] = rank + 1;
    saveProgress(this.saveData);
    this.sound.playPickupEuro();
    this.callbacks.onSaveChanged();
    return true;
  }

  private openLevelUpModal(): void {
    if (!this.run) return;
    if (this.run.pendingLevelUps > 0) {
      this.run.pendingLevelUps -= 1;
    }

    if (this.saveData.autoPickUpgrades && this.net.role === 'solo') {
      let lastTitle = '';
      let remaining = 1 + this.run.pendingLevelUps;
      this.run.pendingLevelUps = 0;
      while (remaining-- > 0) {
        const choices = this.run.buildLevelUpChoices(3);
        const bestIdx = this.pickBestAutoUpgradeIndex(choices);
        const chosen = choices[bestIdx] ?? choices[0];
        if (chosen) {
          this.run.applyUpgradeOption(chosen);
          if (chosen.weaponId) this.recordDiscoveredWeapon(chosen.weaponId);
          if (chosen.relicId) this.recordDiscoveredRelic(chosen.relicId);
          if (chosen.evolutionId && !this.saveData.discoveredEvolutions.includes(chosen.evolutionId)) {
            this.saveData.discoveredEvolutions.push(chosen.evolutionId);
            saveProgress(this.saveData);
          }
          lastTitle = chosen.title;
        }
      }
      if (lastTitle) {
        this.callbacks.onAnnouncement(`Auto-Picked: ${lastTitle}`, `Level ${this.run.level} reached!`);
      }
      return;
    }

    if (this.net.role === 'host' && this.combat.coopPeers.size > 0) {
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

    this.currentUpgradeChoices = this.run.buildLevelUpChoices(3);
    this.levelUpTimeLeft = 20.0;
    this.teamLevelUpDeadline = 21.0;
    this.setState('LEVEL_UP');
    this.callbacks.onLevelUpChoices(this.currentUpgradeChoices);
  }

  private pickBestAutoUpgradeIndex(choices: UpgradeOption[] = this.currentUpgradeChoices): number {
    const evoIdx = choices.findIndex((c) => c.kind === 'evolution');
    if (evoIdx >= 0) return evoIdx;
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
    if (!this.run || this.state !== 'LEVEL_UP') return;
    const opt = this.currentUpgradeChoices[index];
    if (!opt) return;

    this.sound.playMenuClick();
    if (this.net.role === 'client') {
      this.waitingForTeammates = true;
      this.net.sendToHost({ type: 'level_up_pick', optionIndex: index });
      this.callbacks.onLevelUpChoices(this.currentUpgradeChoices);
      return;
    }

    this.run.applyUpgradeOption(opt);
    if (opt.weaponId) this.recordDiscoveredWeapon(opt.weaponId);
    if (opt.relicId) this.recordDiscoveredRelic(opt.relicId);
    if (opt.evolutionId && !this.saveData.discoveredEvolutions.includes(opt.evolutionId)) {
      this.saveData.discoveredEvolutions.push(opt.evolutionId);
      saveProgress(this.saveData);
    }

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
      this.openLevelUpModal();
    } else {
      this.setState('PLAYING');
    }
  }

  private checkTeamLevelUpComplete(): void {
    if (this.net.role !== 'host' || !this.hostLevelUpPicked || this.pendingLevelUpPeers.size > 0) return;
    this.waitingForTeammates = false;
    if (this.run && this.run.pendingLevelUps > 0) {
      this.openLevelUpModal();
    } else {
      this.net.broadcast({ type: 'resume_play' });
      this.setState('PLAYING');
    }
  }

  rerollUpgradeChoices(): void {
    if (!this.run || this.state !== 'LEVEL_UP' || this.run.rerollsLeft <= 0 || this.net.role === 'client') return;
    this.sound.playMenuClick();
    this.run.rerollsLeft -= 1;
    this.levelUpTimeLeft = 20.0;
    this.teamLevelUpDeadline = Math.max(this.teamLevelUpDeadline, 21.0);
    this.currentUpgradeChoices = this.run.buildLevelUpChoices(3);
    this.callbacks.onLevelUpChoices(this.currentUpgradeChoices);
    this.callbacks.onLevelUpTimerTick(this.levelUpTimeLeft);
  }

  banishUpgradeChoice(index: number): void {
    if (!this.run || this.state !== 'LEVEL_UP' || this.run.banishesLeft <= 0 || this.net.role === 'client') return;
    const opt = this.currentUpgradeChoices[index];
    if (!opt || opt.kind === 'stat' || opt.kind === 'evolution') return;
    this.sound.playMenuClick();
    this.run.banishesLeft -= 1;
    this.run.banishedIds.add(opt.id);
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

    const rngPickRelic = () => {
      const avail = (Object.keys(RELICS) as (keyof typeof RELICS)[]).filter(
        (id) => !this.run!.hasRelic(id)
      );
      return avail.length > 0 ? this.run!.rng.pick(avail) : null;
    };
    this.currentShopItems = buildKioskShopItems(this.run.relics, rngPickRelic);
    this.setState('SHOP');
    this.callbacks.onShopOpened(this.currentShopItems);
  }

  buyShopItem(index: number): boolean {
    if (!this.run || this.state !== 'SHOP') return false;
    const item = this.currentShopItems[index];
    if (!item || item.sold || this.run.euros < item.cost) return false;

    this.run.euros -= item.cost;
    item.sold = true;
    this.sound.playPickupEuro();

    switch (item.kind) {
      case 'heal':
        this.run.healPercent(0.5);
        break;
      case 'max_hp':
        this.run.stats.maxHp += 20;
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
      case 'relic':
        if (item.relicId) {
          if (!this.run.hasRelic(item.relicId) && this.run.relics.length < this.run.maxAccessorySlots) {
            this.run.relics.push(item.relicId);
            this.run.relicLevels.set(item.relicId, 1);
            this.run.recalculateStats(false);
            this.recordDiscoveredRelic(item.relicId);
          } else if (this.run.hasRelic(item.relicId) && this.run.getRelicLevel(item.relicId) < 5) {
            this.run.relicLevels.set(item.relicId, this.run.getRelicLevel(item.relicId) + 1);
            this.run.recalculateStats(false);
          }
        }
        break;
    }
    this.callbacks.onShopOpened(this.currentShopItems);
    return true;
  }

  leaveShopToNextZone(): void {
    if (!this.run || this.state !== 'SHOP') return;
    this.sound.playMenuClick();
    this.waveDirector.advanceToNextZone(this.run);
    if (this.net.role === 'host') {
      this.net.broadcast({ type: 'route_selected', zoneIndex: this.run.zoneIndex });
    }
    this.setState('PLAYING');
  }

  togglePause(): void {
    if (this.net.role === 'client') return;
    if (this.state === 'PLAYING') {
      this.sound.playMenuClick();
      this.setState('PAUSED');
    } else if (this.state === 'PAUSED') {
      this.sound.playMenuClick();
      this.setState('PLAYING');
    }
  }

  continueEndlessFromVictory(): void {
    if (!this.run || this.state !== 'VICTORY' || this.net.role === 'client') return;
    this.sound.playMenuClick();
    this.waveDirector.startEndlessMode(this.run);
    this.setState('PLAYING');
  }

  abandonRunToMenu(): void {
    this.sound.playMenuClick();
    this.run = null;
    this.showMaltaDiorama();
    this.setState('MENU');
  }

  getLastStipendjuEarned(): number {
    return this.endSummaryStipendju;
  }

  private finishRun(victory: boolean): void {
    if (!this.run) return;
    const earned = this.run.computeStipendjuEarned(victory);
    this.endSummaryStipendju = earned;

    if (this.net.role === 'host') {
      this.net.broadcast({
        type: 'run_ended',
        victory,
        score: this.run.score,
        kills: this.run.kills,
        stipendju: earned,
      });
    }

    this.saveRunSummary(victory, earned);
    this.setState(victory ? 'VICTORY' : 'GAME_OVER');
  }

  private finishClientRun(victory: boolean, score: number, kills: number, earned: number): void {
    if (this.run) {
      this.run.score = score;
      this.run.kills = kills;
    }
    this.endSummaryStipendju = earned;
    this.saveRunSummary(victory, earned);
    this.setState(victory ? 'VICTORY' : 'GAME_OVER');
  }

  private saveRunSummary(victory: boolean, earned: number): void {
    if (!this.run) return;
    this.saveData.stipendju += earned;
    this.saveData.totalRuns += 1;
    if (victory) this.saveData.totalVictories += 1;
    if (this.run.score > this.saveData.bestScore) {
      this.saveData.bestScore = this.run.score;
    }

    this.saveData.runHistory.unshift({
      dateIso: new Date().toISOString(),
      seed: this.run.seed,
      difficulty: this.run.difficultyId,
      classId: this.run.classId,
      victory,
      endlessWave: this.run.endlessWave,
      kills: this.run.kills,
      score: this.run.score,
      stipendjuEarned: earned,
      durationSec: Math.round(this.run.elapsedSec),
    });
    this.saveData.runHistory = this.saveData.runHistory.slice(0, 15);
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
    this.sound.update(dt);

    if (this.state === 'TITLE' || this.state === 'MENU') {
      const rotSpd = this.state === 'TITLE' ? 0.095 : 0.045;
      this.maltaDiorama.update(dt, rotSpd);
      this.titleSwayTime += dt;

      const aspect = window.innerWidth / Math.max(1, window.innerHeight);
      const portrait = aspect < 0.85;
      const swayX = Math.sin(this.titleSwayTime * 0.22) * 1.1;
      const swayY = Math.sin(this.titleSwayTime * 0.3) * 0.3;

      const targetCamPos =
        this.state === 'TITLE'
          ? new THREE.Vector3(-1.6 + swayX, (portrait ? 11.4 : 9.6) + swayY, portrait ? 28.0 : 22.8)
          : new THREE.Vector3(2.5, 7.6, 13.8);
      const targetLook =
        this.state === 'TITLE' ? new THREE.Vector3(-1.4, 1.35, -1.5) : new THREE.Vector3(1.8, 0.95, -1.3);

      this.camera.position.lerp(targetCamPos, Math.min(1, dt * 3.0));
      this.cameraLookCurrent.lerp(targetLook, Math.min(1, dt * 3.0));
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

    if (this.state === 'ZOOMING') {
      this.updateZoomCinematic(dt);
      return;
    }

    if (this.state === 'PLAYING' && this.run) {
      if (this.net.role === 'client') {
        this.updateClientPlaying(dt);
        return;
      }

      const simTotal = dt * this.saveData.gameSpeed;
      const substeps = Math.max(1, Math.min(8, Math.ceil(simTotal / 0.02)));
      const stepDt = simTotal / substeps;

      for (let s = 0; s < substeps; s++) {
        this.run.elapsedSec += stepDt;
        this.vallettaArena.update(stepDt);

        let mx = this.virtualMoveX;
        let mz = this.virtualMoveZ;
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;

        this.raycaster.setFromCamera(this.mouseNdc, this.camera);
        this.raycaster.ray.intersectPlane(this.groundPlane, this.aimWorldPoint);

        const bounds = this.vallettaArena.getZoneBounds(this.run.zoneIndex);
        const obstacles = this.vallettaArena.getObstacles(this.run.zoneIndex);

        this.combat.update(
          stepDt,
          this.run,
          {
            moveX: mx,
            moveZ: mz,
            aimX: this.aimWorldPoint.x,
            aimZ: this.aimWorldPoint.z,
            firing: this.mouseFiring,
            autoFire: this.saveData.autoFire,
            autoAim: this.saveData.autoAim,
          },
          bounds,
          obstacles
        );

        this.waveDirector.update(stepDt, this.run);
        this.effects.updateVisuals(stepDt, this.camera, window.innerWidth, window.innerHeight);

        if (this.state !== 'PLAYING') break;
      }

      if (this.combat.coopPeers.size > 0) {
        const labels = this.combat.getSnapshotPlayers(this.run, this.net.localPeerId).map((sp) => ({
          id: sp.id,
          text: sp.downed ? `${sp.name} (DOWN ${Math.round(sp.reviveProgress * 100)}%)` : sp.name,
          x: sp.x,
          y: 2.35,
          z: sp.z,
          downed: sp.downed,
        }));
        this.effects.syncPlayerLabels(labels, this.camera, window.innerWidth, window.innerHeight);
      }

      // Host broadcasts 30Hz authoritative snapshots to Co-op peers over unreliable fast channel
      if (this.net.role === 'host' && this.combat.coopPeers.size > 0) {
        this.snapshotAccum += dt;
        if (this.snapshotAccum >= 0.033) {
          this.snapshotAccum = 0;
          this.broadcastHostSnapshot();
        }
      }

      this.updateTopDownCamera(dt, this.combat.playerX, this.combat.playerZ);

      this.hudAccum += dt;
      if (this.hudAccum >= 0.08) {
        this.hudAccum = 0;
        this.callbacks.onHudTick();
      }
      return;
    }

    if (this.state === 'VICTORY') {
      this.vallettaArena.update(dt);
      const targetPos = new THREE.Vector3(0, 16, 88);
      const targetLook = new THREE.Vector3(0, 1.5, 74);
      this.camera.position.lerp(targetPos, Math.min(1, dt * 2.2));
      this.cameraLookCurrent.lerp(targetLook, Math.min(1, dt * 2.2));
      this.camera.lookAt(this.cameraLookCurrent);
    }
  }

  private updateClientPlaying(dt: number): void {
    this.vallettaArena.update(dt);
    this.clientMirror.update(dt);
    this.effects.updateVisuals(dt, this.camera, window.innerWidth, window.innerHeight);

    const snap = this.clientMirror.latestSnapshot;
    if (snap) {
      const labels = snap.players.map((sp) => ({
        id: sp.id,
        text: sp.downed ? `${sp.name} (DOWN ${Math.round(sp.reviveProgress * 100)}%)` : sp.name,
        x: sp.x,
        y: 2.35,
        z: sp.z,
        downed: sp.downed,
      }));
      this.effects.syncPlayerLabels(labels, this.camera, window.innerWidth, window.innerHeight);
    }

    this.raycaster.setFromCamera(this.mouseNdc, this.camera);
    this.raycaster.ray.intersectPlane(this.groundPlane, this.aimWorldPoint);

    let mx = this.virtualMoveX;
    let mz = this.virtualMoveZ;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;

    if (this.run) {
      this.clientMirror.applyLocalPrediction(this.net.localPeerId, mx, mz, this.run.stats.speed, dt);
    }

    this.clientInputAccum += dt;
    if (this.clientInputAccum >= 0.033) {
      this.clientInputAccum = 0;
      this.net.sendFastToHost({
        type: 'client_input',
        input: {
          mx,
          mz,
          aimX: this.aimWorldPoint.x,
          aimZ: this.aimWorldPoint.z,
          firing: this.saveData.autoFire || this.mouseFiring,
          dash: this.pendingTouchDash,
          skill: this.pendingTouchSkill,
        },
      });
      this.pendingTouchDash = false;
      this.pendingTouchSkill = false;
    }

    const myPos = this.clientMirror.getPlayerPosition(this.net.localPeerId);
    const fx = myPos?.x ?? 0;
    const fz = myPos?.z ?? -8.5;
    this.updateTopDownCamera(dt, fx, fz);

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

    const busReady = this.vallettaArena.isBusReadyForBoarding();
    const busTriggered = busReady || this.lastBusTriggeredSent;
    if (busReady) this.lastBusTriggeredSent = true;

    this.net.broadcastFast({
      type: 'world_snapshot',
      snapshot: {
        elapsedSec: this.run.elapsedSec,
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
        players: this.combat.getSnapshotPlayers(this.run, this.net.localPeerId),
        beggars: this.combat.beggars.map((b) => ({
          id: b.id,
          type: b.type,
          x: b.x,
          z: b.z,
          vx: b.vx,
          vz: b.vz,
          facing: b.visual.bodyGroup.rotation.y,
          hp: b.hp,
          maxHp: b.maxHp,
          flash: b.hitFlashTimer > 0,
        })),
        projectiles: this.effects.projectiles.map((p) => ({
          id: p.id,
          kind: p.kind,
          x: p.x,
          z: p.z,
          vx: p.vx,
          vz: p.vz,
          color: p.color,
          scale: p.scale,
        })),
        pickups: this.effects.pickups.map((pk) => ({
          id: pk.id,
          kind: pk.kind,
          x: pk.x,
          z: pk.z,
          tier: pk.kind === 'xp' ? this.effects.getXpTier(pk.value) : undefined,
        })),
        hazards: this.effects.hazardZones.map((h) => ({
          id: h.id,
          kind: h.kind,
          x: h.x,
          z: h.z,
          radius: h.radius,
        })),
        events,
      },
    });
  }

  private updateTopDownCamera(dt: number, targetX: number, targetZ: number): void {
    this.cameraShake = Math.max(0, this.cameraShake - dt * 2.1);
    const shakeX = (Math.random() - 0.5) * this.cameraShake * 1.15;
    const shakeY = (Math.random() - 0.5) * this.cameraShake * 0.72;
    const shakeZ = (Math.random() - 0.5) * this.cameraShake * 1.15;

    const lookOffsetX = Math.max(-2.2, Math.min(2.2, (this.aimWorldPoint.x - targetX) * 0.12));
    const lookOffsetZ = Math.max(-2.2, Math.min(2.2, (this.aimWorldPoint.z - targetZ) * 0.12));

    this.cameraZoom += (this.targetCameraZoom - this.cameraZoom) * Math.min(1, dt * 10);
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const portraitBoost = aspect < 0.85 ? 1.28 : 1.0;
    const effZoom = this.cameraZoom * portraitBoost;
    const desiredPos = new THREE.Vector3(
      targetX + lookOffsetX + shakeX,
      21.5 * effZoom + shakeY,
      targetZ + 12.8 * effZoom + lookOffsetZ + shakeZ
    );
    const desiredLook = new THREE.Vector3(
      targetX + lookOffsetX * 0.6,
      0.5,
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
      this.maltaDiorama.update(dt, 0.03);
      const t = this.zoomTimer / swapAt;
      const ease = t * t * (3 - 2 * t);

      const tritonPos = this.maltaDiorama.getTritonWorldPosition();
      const diveCam = new THREE.Vector3(tritonPos.x + 0.5, tritonPos.y + 1.4, tritonPos.z + 2.2);

      this.camera.position.lerpVectors(this.zoomStartPos, diveCam, ease);
      this.cameraLookCurrent.lerpVectors(this.zoomStartLook, tritonPos, ease);
      this.camera.lookAt(this.cameraLookCurrent);

      const mist = Math.max(0, (t - 0.72) / 0.28);
      this.fadeEl.style.opacity = mist.toFixed(2);
    } else {
      if (!this.zoomSwapped) {
        this.zoomSwapped = true;
        this.maltaDiorama.root.visible = false;
        this.vallettaArena.root.visible = true;
        this.effects.root.visible = true;
        if (this.net.role === 'client') {
          this.combat.actorGroup.visible = false;
          this.clientMirror.root.visible = true;
        } else {
          this.combat.actorGroup.visible = true;
          this.clientMirror.root.visible = false;
        }
        this.scene.background = new THREE.Color(0x6cb8eb);
        this.scene.fog = new THREE.Fog(0xb5dbf2, 72, 235);

        this.camera.position.set(0, 38, -28);
        this.cameraLookCurrent.set(0, 1, -15);
        this.camera.lookAt(this.cameraLookCurrent);
      }

      this.vallettaArena.update(dt);
      const t2 = Math.min(1, (this.zoomTimer - swapAt) / (duration - swapAt));
      const easeOut = 1 - Math.pow(1 - t2, 3);

      this.fadeEl.style.opacity = Math.max(0, 1 - t2 * 2.4).toFixed(2);

      if (this.net.role !== 'client') {
        this.combat.playerX = this.combat.coopPeers.size > 0 ? -1.8 : 0;
        this.combat.playerZ = -8.0 + 3.0 * easeOut;
        this.combat.playerVisual.root.position.set(this.combat.playerX, 0, this.combat.playerZ);
        this.combat.playerVisual.bodyGroup.rotation.y = 0;
        const walkSin = Math.sin(t2 * Math.PI * 6) * 0.4;
        this.combat.playerVisual.leftLeg.rotation.x = walkSin;
        this.combat.playerVisual.rightLeg.rotation.x = -walkSin;
      }

      const highCam = new THREE.Vector3(0, 38, -28);
      const playCam = new THREE.Vector3(0, 21.5, -5.0 + 12.8);
      const highLook = new THREE.Vector3(0, 1, -15);
      const playLook = new THREE.Vector3(0, 0.5, -5.0);

      this.camera.position.lerpVectors(highCam, playCam, easeOut);
      this.cameraLookCurrent.lerpVectors(highLook, playLook, easeOut);
      this.camera.lookAt(this.cameraLookCurrent);

      if (this.zoomTimer >= duration && this.run) {
        this.fadeEl.style.opacity = '0';
        if (this.net.role !== 'client') {
          this.combat.playerVisual.leftLeg.rotation.x = 0;
          this.combat.playerVisual.rightLeg.rotation.x = 0;
          this.waveDirector.announceZoneStart(this.run);
          this.effects.spawnSpeechBubble(
            this.combat.playerX,
            2.35,
            this.combat.playerZ,
            'Lejn Bay A4... ma rridx nitlef it-82!',
            true,
            2.6
          );
        }
        this.setState('PLAYING');
      }
    }
  }

  private bindInput(): void {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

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

    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);

      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') {
        if (e.code === 'Escape') {
          (document.activeElement as HTMLElement).blur();
        }
        return;
      }

      if (e.code === 'KeyM') {
        this.toggleMute();
        return;
      }

      if (this.state === 'TITLE') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          this.openPlayMenu();
        }
        return;
      }

      if (this.state === 'MENU') {
        if (e.code === 'Escape') {
          this.returnToTitle();
        } else if (e.code === 'Enter' && this.net.role !== 'client') {
          e.preventDefault();
          this.startNewRun();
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
          this.startNewRun(randomSeedCode());
        } else if (e.code === 'KeyE' && this.state === 'VICTORY' && this.net.role !== 'client') {
          this.continueEndlessFromVictory();
        } else if (e.code === 'Escape') {
          this.abandonRunToMenu();
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.state === 'PLAYING') {
          this.togglePause();
        }
        return;
      }

      if (this.state === 'PLAYING' && this.run) {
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
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('mousemove', (e) => {
      this.mouseNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouseNdc.y = -(e.clientY / window.innerHeight) * 2 + 1;
    });

    window.addEventListener('mousedown', (e) => {
      this.sound.unlock();
      if (this.state !== 'PLAYING' || !this.run) return;
      if ((e.target as HTMLElement)?.closest('.ui-interactive')) return;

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
      if (e.button === 0) this.mouseFiring = false;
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

    window.addEventListener(
      'touchstart',
      (e) => {
        this.sound.unlock();
        document.body.classList.add('is-touch');
        if (e.touches.length === 2 && this.state === 'PLAYING') {
          this.lastPinchDist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
        }
      },
      { passive: true }
    );

    window.addEventListener(
      'touchmove',
      (e) => {
        if (e.touches.length === 2 && this.state === 'PLAYING') {
          if ((e.target as HTMLElement)?.closest('.ui-interactive')) return;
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
      { passive: true }
    );

    window.addEventListener('touchend', (e) => {
      if (e.touches.length < 2) {
        this.lastPinchDist = null;
      }
    });
  }
}
