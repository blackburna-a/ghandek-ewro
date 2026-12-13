import type { BeggarType, MapId } from '../types';
import { BEGGARS } from '../data/beggars';
import { BOSS_INTERVAL_SEC, DIFFICULTIES, ZONES } from '../data/config';
import { MAP_CONFIGS } from '../data/maps';
import type { GameArena } from '../scene/ArenaTypes';
import { CombatSystem } from './CombatSystem';
import { RunState } from './RunState';

export interface WaveCallbacks {
  onAnnouncement: (title: string, subtitle: string) => void;
  onZoneCleared: (clearedZoneIndex: number) => void;
  onBusArrived: () => void;
  onVictoryBoarded: () => void;
}

interface BossScheduleEntry {
  timeSec: number;
  type: BeggarType;
  opensNextZone: boolean;
}

const MAP_BOSS_SCHEDULES: Record<MapId, BossScheduleEntry[]> = {
  valletta: [
    { timeSec: 120, type: 'boss_stinky', opensNextZone: false },
    { timeSec: 240, type: 'boss_smoker', opensNextZone: true },
    { timeSec: 360, type: 'boss_two_euro', opensNextZone: false },
    { timeSec: 480, type: 'boss_triton', opensNextZone: true },
    { timeSec: 600, type: 'boss_terminus', opensNextZone: false },
  ],
  rabat: [], // Endless mode uses periodic boss_serkin / boss_two_euro / boss_smoker
  uom: [
    { timeSec: 240, type: 'boss_two_euro', opensNextZone: false },
    { timeSec: 480, type: 'boss_smoker', opensNextZone: false },
    { timeSec: 720, type: 'boss_triton', opensNextZone: false },
    { timeSec: 960, type: 'boss_terminus', opensNextZone: false },
    { timeSec: 1200, type: 'boss_uom_driver', opensNextZone: false },
  ],
  mcast_mosta: [
    { timeSec: 150, type: 'boss_kiosk', opensNextZone: false },
    { timeSec: 300, type: 'boss_two_euro', opensNextZone: false },
    { timeSec: 450, type: 'boss_smoker', opensNextZone: false },
    { timeSec: 600, type: 'boss_mosta_dean', opensNextZone: false },
  ],
  aldo_moro: [
    { timeSec: 240, type: 'boss_smoker', opensNextZone: false },
    { timeSec: 480, type: 'boss_flyover_warden', opensNextZone: false },
    { timeSec: 720, type: 'boss_two_euro', opensNextZone: false },
    { timeSec: 960, type: 'boss_flyover_warden', opensNextZone: false },
    { timeSec: 1200, type: 'boss_aldo_kingpin', opensNextZone: false },
  ],
  rahal_gdid: [
    { timeSec: 240, type: 'boss_kiosk', opensNextZone: false },
    { timeSec: 480, type: 'boss_bouncer_knisja', opensNextZone: false },
    { timeSec: 720, type: 'boss_mosta_dean', opensNextZone: false },
    { timeSec: 960, type: 'boss_bouncer_knisja', opensNextZone: false },
    { timeSec: 1200, type: 'boss_sindku', opensNextZone: false },
  ],
};

export class WaveDirector {
  private spawnTimer = 0;
  private surgeTimer = 42;
  private nextBossScheduleIdx = 0;
  private nextEndlessBossAt = 0;
  private activeBossOpensZone = false;
  private extractionUnlocked = false;
  private zoneTransitionPending = false;
  private lastEndlessAnnouncementMin = 0;

  private arena: GameArena;
  private readonly combat: CombatSystem;
  private readonly callbacks: WaveCallbacks;
  private readonly isMobile: boolean;

  constructor(arena: GameArena, combat: CombatSystem, callbacks: WaveCallbacks, isMobile?: boolean) {
    this.arena = arena;
    this.combat = combat;
    this.callbacks = callbacks;
    this.isMobile =
      isMobile ??
      (typeof window !== 'undefined' &&
        ('ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 900));
  }

  setArena(arena: GameArena): void {
    this.arena = arena;
  }

  resetForNewRun(run: RunState): void {
    const mapCfg = MAP_CONFIGS[run.mapId];
    run.zoneIndex = 0;
    run.waveNumber = 1;
    run.endlessMode = mapCfg.endlessOnly;
    run.endlessWave = mapCfg.endlessOnly ? 1 : 0;
    this.spawnTimer = 0.6;
    this.surgeTimer = 42;
    this.nextBossScheduleIdx = 0;
    this.nextEndlessBossAt = mapCfg.endlessOnly ? 110 : mapCfg.durationSec + BOSS_INTERVAL_SEC;
    this.activeBossOpensZone = false;
    this.extractionUnlocked = false;
    this.zoneTransitionPending = false;
    this.lastEndlessAnnouncementMin = Math.floor(mapCfg.durationSec / 60);
    this.arena.setZone(0);
    this.arena.resetBusState();
  }

  announceZoneStart(run: RunState): void {
    if (run.mapId === 'valletta') {
      const z = ZONES[run.zoneIndex];
      this.callbacks.onAnnouncement(z.name, z.subtitle);
    } else {
      const mapCfg = MAP_CONFIGS[run.mapId];
      this.callbacks.onAnnouncement(mapCfg.name, mapCfg.subtitle);
    }
  }

  advanceToNextZone(run: RunState): void {
    run.zoneIndex = Math.min(2, run.zoneIndex + 1);
    this.spawnTimer = 0.7;
    this.zoneTransitionPending = false;
    this.arena.setZone(run.zoneIndex);
    this.announceZoneStart(run);
  }

  startEndlessMode(run: RunState): void {
    run.endlessMode = true;
    run.endlessWave = 1;
    this.extractionUnlocked = false;
    // Keep all unlocked areas wide open when entering Endless Mode!
    this.arena.prepareForEndless();
    if (run.mapId === 'valletta') {
      run.zoneIndex = 2;
    }
    this.spawnTimer = 0.5;
    this.lastEndlessAnnouncementMin = Math.floor(run.elapsedSec / 60);
    this.nextEndlessBossAt = run.elapsedSec + Math.max(70, BOSS_INTERVAL_SEC - 10);
    this.callbacks.onAnnouncement(
      'L-Aħħar Linja — Endless Mode',
      'All zones remain open! Enemies scale exponentially every minute!'
    );
  }

  onBossDefeated(bossType: BeggarType, run: RunState): void {
    if (run.endlessMode) {
      run.endlessWave += 1;
      this.callbacks.onAnnouncement('Endless Boss Down!', 'Keep surviving the endless rush!');
      return;
    }

    const schedule = MAP_BOSS_SCHEDULES[run.mapId];
    const finalBossType = schedule[schedule.length - 1]?.type;
    if (bossType === finalBossType) {
      this.extractionUnlocked = true;
      this.arena.triggerExtractionBus();
      this.callbacks.onBusArrived();
      this.callbacks.onAnnouncement(
        run.mapId === 'uom' ? 'Driver Back from Pastizzi Shop!' : 'Bus Arrived!',
        'Walk to the glowing green boarding pad to extract!'
      );
      return;
    }

    if (this.activeBossOpensZone) {
      this.activeBossOpensZone = false;
      this.zoneTransitionPending = true;
      this.callbacks.onZoneCleared(run.zoneIndex);
    } else {
      this.callbacks.onAnnouncement(
        `${BEGGARS[bossType].name} Defeated!`,
        'Hold out until the next milestone!'
      );
    }
  }

  getNextBossSecondsRemaining(run: RunState): number {
    if (this.extractionUnlocked) return 0;
    if (run.endlessMode) {
      return Math.max(0, Math.ceil(this.nextEndlessBossAt - run.elapsedSec));
    }
    const schedule = MAP_BOSS_SCHEDULES[run.mapId];
    if (this.nextBossScheduleIdx >= schedule.length) return 0;
    return Math.max(0, Math.ceil(schedule[this.nextBossScheduleIdx].timeSec - run.elapsedSec));
  }

  update(dt: number, run: RunState): void {
    if (this.zoneTransitionPending) return;

    if (this.extractionUnlocked) {
      if (this.arena.isBusReadyForBoarding()) {
        const d = Math.hypot(
          this.combat.playerX - this.arena.extractionPos.x,
          this.combat.playerZ - this.arena.extractionPos.z
        );
        if (d < 2.8) {
          this.extractionUnlocked = false;
          this.arena.startBusDeparture();
          this.callbacks.onVictoryBoarded();
        }
      }
      return;
    }

    const mapCfg = MAP_CONFIGS[run.mapId];
    const maxNormalWaves = mapCfg.durationSec >= 1200 ? 20 : 10;
    run.waveNumber = Math.min(maxNormalWaves, Math.floor(run.elapsedSec / 60) + 1);

    const schedule = MAP_BOSS_SCHEDULES[run.mapId];
    if (!run.endlessMode && schedule.length > 0) {
      if (
        this.nextBossScheduleIdx < schedule.length &&
        run.elapsedSec >= schedule[this.nextBossScheduleIdx].timeSec &&
        !this.combat.getActiveBoss()
      ) {
        const entry = schedule[this.nextBossScheduleIdx];
        this.nextBossScheduleIdx += 1;
        this.activeBossOpensZone = entry.opensNextZone;
        this.spawnBoss(entry.type, run);
      }
    } else if (run.elapsedSec >= this.nextEndlessBossAt && !this.combat.getActiveBoss()) {
      const interval = Math.max(70, BOSS_INTERVAL_SEC - run.endlessWave * 7);
      this.nextEndlessBossAt = run.elapsedSec + interval;
      const bPool = mapCfg.bossPool;
      const bType = bPool[run.endlessWave % bPool.length];
      this.spawnBoss(bType, run);
    }

    if (run.endlessMode) {
      const curMin = Math.floor(run.elapsedSec / 60);
      if (curMin >= this.lastEndlessAnnouncementMin + 2) {
        this.lastEndlessAnnouncementMin = curMin;
        this.callbacks.onAnnouncement(
          `Endless Minute ${curMin}!`,
          'Enemy HP, damage & rush speed just escalated exponentially!'
        );
      }
    }

    this.spawnTimer -= dt;
    this.surgeTimer -= dt;
    const diff = DIFFICULTIES[run.difficultyId];
    const nightSpawnMult = run.nightMode ? 2.0 * (1 + Math.min(0.85, run.elapsedSec / 900)) : 1.0;
    const enemyMult = Math.max(1, run.stats.enemyCountMult) * nightSpawnMult;
    const endlessMins = run.endlessMode ? Math.max(0, (run.elapsedSec - mapCfg.durationSec) / 60) : 0;
    const maxLiveCap = this.isMobile
      ? (run.nightMode ? 125 : 95)
      : (run.nightMode ? 195 : 145);
    const mobileDensityMult = this.isMobile ? 0.72 : 1.0;
    const cap = Math.min(
      maxLiveCap,
      Math.round((46 + run.waveNumber * 4.5 + run.endlessWave * 8 + endlessMins * 3) * enemyMult * mobileDensityMult)
    );

    if (this.spawnTimer <= 0 && this.combat.beggars.length < cap) {
      const interval = Math.max(
        this.isMobile ? 0.16 : 0.13,
        (0.92 - Math.min(0.45, run.waveNumber * 0.045)) / (diff.spawnRateMult * run.nextZoneSpawnMult * enemyMult)
      );
      this.spawnTimer = interval;

      const baseBatch = run.waveNumber >= 5 ? 3 : run.waveNumber >= 2 ? 2 : 1;
      const maxBatch = this.isMobile ? 6 : 10;
      const batch = Math.max(1, Math.min(maxBatch, Math.round(baseBatch * enemyMult * mobileDensityMult)));
      for (let i = 0; i < batch; i++) {
        this.spawnWaveBeggar(run);
      }
    }

    const surgeHeadroom = this.isMobile ? 8 : 20;
    if (this.surgeTimer <= 0 && this.combat.beggars.length < cap + surgeHeadroom) {
      this.surgeTimer = run.endlessMode ? 35 : 46;
      const maxRing = this.isMobile ? 22 : 34;
      const ringCount = Math.min(maxRing, Math.round((10 + Math.min(6, run.waveNumber)) * enemyMult * mobileDensityMult));
      const pool = mapCfg.enemyTypes;
      for (let i = 0; i < ringCount; i++) {
        const ang = (i / ringCount) * Math.PI * 2;
        const pos = this.arena.constrainPoint(
          this.combat.playerX + Math.cos(ang) * 16,
          this.combat.playerZ + Math.sin(ang) * 16,
          0.6,
          run.zoneIndex
        );
        if (run.mapId === 'valletta' && Math.hypot(pos.x, pos.z + 14) <= 7.2) continue;
        this.combat.spawnBeggar(pool[i % pool.length], pos.x, pos.z, run);
      }
      const surgeTitle =
        run.mapId === 'rabat'
          ? 'Is-Serkin Rush!'
          : run.mapId === 'uom'
            ? 'Lecture Just Finished!'
            : run.mapId === 'mcast_mosta'
              ? 'ICA Film Crew Swarm!'
              : run.mapId === 'aldo_moro'
                ? 'Marsa Flyover Rush!'
                : run.mapId === 'rahal_gdid'
                  ? 'Il-Maħmuġa & Parish Surge!'
                  : 'Rush Hour Surge!';
      this.callbacks.onAnnouncement(
        surgeTitle,
        run.nightMode ? 'Night Horde converging in the dark!' : 'A fresh crowd just arrived — hold your ground!'
      );
    }
  }

  private spawnWaveBeggar(run: RunState): void {
    const type = this.pickBeggarType(run);
    let sx = this.combat.playerX;
    let sz = this.combat.playerZ;
    for (let attempt = 0; attempt < 6; attempt++) {
      const ang = run.rng.range(0, Math.PI * 2);
      const dist = run.rng.range(13.5, 22.0);
      const c = this.arena.constrainPoint(
        this.combat.playerX + Math.cos(ang) * dist,
        this.combat.playerZ + Math.sin(ang) * dist,
        0.8,
        run.zoneIndex
      );
      sx = c.x;
      sz = c.z;
      const farFromPlayer = Math.hypot(sx - this.combat.playerX, sz - this.combat.playerZ) > 9;
      const clearFountain = run.mapId !== 'valletta' || Math.hypot(sx, sz + 14) > 7.2;
      if (farFromPlayer && clearFountain) break;
    }

    this.combat.spawnBeggar(type, sx, sz, run);
  }

  private pickBeggarType(run: RunState): BeggarType {
    const pool = MAP_CONFIGS[run.mapId].enemyTypes;
    const w = run.waveNumber + run.endlessWave;
    if (w <= 2 && pool.length >= 2) {
      return run.rng.next() < 0.72 ? pool[0] : pool[1];
    }
    return run.rng.pick(pool);
  }

  private spawnBoss(bossType: BeggarType, run: RunState): void {
    const def = BEGGARS[bossType];
    const pos = this.arena.constrainPoint(
      this.combat.playerX + (Math.abs(this.combat.playerX) < 3 ? 4 : 0),
      this.combat.playerZ + 12,
      1.5,
      run.zoneIndex
    );
    this.combat.spawnBeggar(bossType, pos.x, pos.z, run);
    if (run.doubleBossEnabled) {
      const bPool = MAP_CONFIGS[run.mapId].bossPool;
      const altBoss = bPool.find((b) => b !== bossType) ?? bossType;
      const pos2 = this.arena.constrainPoint(pos.x + 3.4, pos.z - 2.6, 1.5, run.zoneIndex);
      this.combat.spawnBeggar(altBoss, pos2.x, pos2.z, run);
      this.callbacks.onAnnouncement(`DOUBLE BOSS: ${def.name}`, `${def.title} (+ Il-Panza Doppja companion!)`);
    } else {
      this.callbacks.onAnnouncement(`BOSS: ${def.name}`, def.title);
    }
  }
}
