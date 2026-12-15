import { regularCrowdMultiplier } from '../data/roguelike';
import type { BeggarType, RunCheckpoint } from '../types';
import { BEGGARS } from '../data/beggars';
import { BOSS_INTERVAL_SEC, DIFFICULTIES, GAME_MODES, ZONES, isFunSurvivalMode } from '../data/config';
import { MAP_CONFIGS } from '../data/maps';
import type { GameArena } from '../scene/ArenaTypes';
import { CombatSystem } from './CombatSystem';
import { RunState } from './RunState';

export interface WaveCallbacks {
  onAnnouncement: (title: string, subtitle: string) => void;
  onZoneCleared: (clearedZoneIndex: number) => void;
  onBusArrived: () => void;
  onVictoryBoarded: () => void;
  onEndlessEscalation?: () => void;
}

interface BossScheduleEntry {
  timeSec: number;
  type: BeggarType;
  opensNextZone: boolean;
}

function buildDynamicBossSchedule(run: RunState): BossScheduleEntry[] {
  if (run.gameMode === 'endless' || run.targetDurationSec <= 0) return [];
  const dur = run.targetDurationSec;
  const pool = MAP_CONFIGS[run.mapId].bossPool;
  const count = run.gameMode === 'late_5m' ? 3 : 5;
  const hasVallettaZones = run.mapId === 'valletta';
  const schedule: BossScheduleEntry[] = [];
  for (let i = 1; i <= count; i++) {
    const timeSec = Math.round((dur * i) / count);
    const poolIdx = i === count ? pool.length - 1 : (i - 1) % Math.max(1, pool.length);
    const opensNextZone = hasVallettaZones && (i === 2 || i === 4) && count >= 4;
    schedule.push({
      timeSec,
      type: pool[poolIdx] ?? 'boss_stinky',
      opensNextZone,
    });
  }
  return schedule;
}

export class WaveDirector {
  private spawnTimer = 0;
  private spawnFraction = 0;

  private scaleBatch(count: number, multiplier: number): number {
    const exact = count * multiplier + this.spawnFraction;
    this.spawnFraction = exact - Math.floor(exact);
    return Math.floor(exact);
  }
  private surgeTimer = 42;
  private nextBossScheduleIdx = 0;
  private nextEndlessBossAt = 0;
  private nextEscalationAt = 180;
  private bossTimeShiftSec = 0;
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
    if (isFunSurvivalMode(run.gameMode)) {
      run.zoneIndex = run.mapId === 'valletta' ? 2 : 0;
      run.waveNumber = 1;
      run.endlessMode = false;
      run.endlessWave = 0;
      this.spawnTimer = 9999;
      this.surgeTimer = 9999;
      this.nextBossScheduleIdx = 0;
      this.bossTimeShiftSec = 0;
      this.nextEndlessBossAt = Number.POSITIVE_INFINITY;
      this.nextEscalationAt = Number.POSITIVE_INFINITY;
      this.activeBossOpensZone = false;
      this.extractionUnlocked = false;
      this.zoneTransitionPending = false;
      this.arena.prepareForEndless();
      return;
    }
    const isEndless = run.gameMode === 'endless' || run.targetDurationSec <= 0;
    run.zoneIndex = run.mapId === 'valletta' && isEndless ? 2 : 0;
    run.waveNumber = 1;
    run.endlessMode = isEndless;
    run.endlessWave = isEndless ? 1 : 0;
    this.spawnFraction = 0;
    this.spawnTimer = 0.6;
    this.surgeTimer = run.gameMode === 'late_5m' ? 28 : 42;
    this.nextBossScheduleIdx = 0;
    this.bossTimeShiftSec = 0;
    this.nextEndlessBossAt = isEndless ? 110 : run.targetDurationSec + BOSS_INTERVAL_SEC;
    this.nextEscalationAt = isEndless ? 180 : Number.POSITIVE_INFINITY;
    this.activeBossOpensZone = false;
    this.extractionUnlocked = false;
    this.zoneTransitionPending = false;
    this.lastEndlessAnnouncementMin = isEndless ? 0 : Math.floor(run.targetDurationSec / 60);
    if (isEndless) {
      this.arena.prepareForEndless();
    } else {
      this.arena.setZone(run.zoneIndex);
      this.arena.resetBusState();
    }
  }

  getCheckpointState(): {
    nextBossScheduleIdx: number;
    bossTimeShiftSec: number;
    nextEndlessBossAt: number;
    nextEscalationAt: number;
    lastEndlessAnnouncementMin: number;
    extractionUnlocked: boolean;
    pendingExtractionBus: boolean;
    activeBosses: Array<{ type: BeggarType; hp: number; maxHp: number; x: number; z: number }>;
    activeBossOpensZone: boolean;
    zoneTransitionPending: boolean;
  } {
    const activeBosses = this.combat.beggars
      .filter((b) => b.def.isBoss && b.hp > 0)
      .map((b) => ({
        type: b.type,
        hp: Math.max(1, Math.round(b.hp)),
        maxHp: Math.max(1, Math.round(b.maxHp)),
        x: Math.round(b.x * 100) / 100,
        z: Math.round(b.z * 100) / 100,
      }));
    return {
      nextBossScheduleIdx: this.nextBossScheduleIdx,
      bossTimeShiftSec: this.bossTimeShiftSec,
      nextEndlessBossAt: this.nextEndlessBossAt,
      nextEscalationAt: this.nextEscalationAt,
      lastEndlessAnnouncementMin: this.lastEndlessAnnouncementMin,
      extractionUnlocked: this.extractionUnlocked,
      pendingExtractionBus: this.extractionUnlocked && !this.arena.isBusReadyForBoarding(),
      activeBosses,
      activeBossOpensZone: this.activeBossOpensZone,
      zoneTransitionPending: this.zoneTransitionPending,
    };
  }

  restoreFromCheckpoint(run: RunState, cp: RunCheckpoint): void {
    if (isFunSurvivalMode(run.gameMode)) {
      run.endlessMode = false;
      run.endlessWave = 0;
      run.zoneIndex = run.mapId === 'valletta' ? 2 : 0;
      run.waveNumber = Math.max(1, cp.waveNumber ?? 1);
      this.nextBossScheduleIdx = 0;
      this.bossTimeShiftSec = 0;
      this.nextEndlessBossAt = Number.POSITIVE_INFINITY;
      this.nextEscalationAt = Number.POSITIVE_INFINITY;
      this.extractionUnlocked = false;
      this.activeBossOpensZone = false;
      this.zoneTransitionPending = false;
      this.arena.prepareForEndless();
      return;
    }
    const isEndless = Boolean(cp.endlessMode || run.gameMode === 'endless' || run.targetDurationSec <= 0);
    run.endlessMode = isEndless;
    run.endlessWave = isEndless ? Math.max(1, cp.endlessWave ?? 1) : 0;
    run.zoneIndex = run.mapId === 'valletta' && isEndless ? 2 : Math.max(0, Math.min(2, cp.zoneIndex ?? 0));
    run.waveNumber = Math.max(1, cp.waveNumber ?? 1);

    this.bossTimeShiftSec = cp.bossTimeShiftSec ?? 0;
    const schedule = buildDynamicBossSchedule(run);
    if (typeof cp.nextBossScheduleIdx === 'number') {
      this.nextBossScheduleIdx = Math.max(0, Math.min(schedule.length, cp.nextBossScheduleIdx));
    } else {
      const effectiveTime = run.elapsedSec + this.bossTimeShiftSec;
      this.nextBossScheduleIdx = schedule.filter((entry) => entry.timeSec <= effectiveTime).length;
    }

    this.nextEndlessBossAt =
      typeof cp.nextEndlessBossAt === 'number'
        ? Math.max(run.elapsedSec + 15, cp.nextEndlessBossAt)
        : isEndless
          ? run.elapsedSec + 60
          : run.targetDurationSec + BOSS_INTERVAL_SEC;
    this.nextEscalationAt =
      typeof cp.nextEscalationAt === 'number' && Number.isFinite(cp.nextEscalationAt)
        ? Math.max(run.elapsedSec + 20, cp.nextEscalationAt)
        : isEndless
          ? run.elapsedSec + 120
          : Number.POSITIVE_INFINITY;
    this.lastEndlessAnnouncementMin =
      typeof cp.lastEndlessAnnouncementMin === 'number'
        ? cp.lastEndlessAnnouncementMin
        : Math.floor(run.elapsedSec / 60);
    this.extractionUnlocked = Boolean(cp.extractionUnlocked);
    this.activeBossOpensZone = Boolean(cp.activeBossOpensZone);
    this.zoneTransitionPending = false;
    this.spawnFraction = 0;
    this.spawnTimer = 0.6;
    this.surgeTimer = run.gameMode === 'late_5m' ? 28 : 42;

    if (!isEndless && run.mapId === 'valletta' && run.zoneIndex < 2) {
      if (cp.zoneTransitionPending) {
        run.zoneIndex = Math.min(2, run.zoneIndex + 1);
      } else if ((!cp.activeBosses || cp.activeBosses.length === 0) && !this.activeBossOpensZone) {
        const pastEntries = schedule.slice(0, this.nextBossScheduleIdx);
        const completedZoneOpens =
          run.gameMode === 'late_5m'
            ? Math.min(2, this.nextBossScheduleIdx)
            : Math.min(2, pastEntries.filter((e) => e.opensNextZone).length);
        run.zoneIndex = Math.max(run.zoneIndex, completedZoneOpens);
      }
    }

    if (isEndless) {
      this.arena.prepareForEndless();
    } else {
      this.arena.resetBusState();
      this.arena.setZone(run.zoneIndex, true);
      if (this.extractionUnlocked) {
        this.arena.triggerExtractionBus();
      }
    }

    if (!this.extractionUnlocked) {
      if (cp.activeBosses && cp.activeBosses.length > 0) {
        const basePos = this.arena.constrainPoint(
          this.combat.playerX + (Math.abs(this.combat.playerX) < 3 ? 4 : 0),
          this.combat.playerZ + 12,
          1.5,
          run.zoneIndex
        );
        cp.activeBosses.forEach((savedBoss, idx) => {
          const spawnPos =
            typeof savedBoss.x === 'number' && typeof savedBoss.z === 'number'
              ? this.arena.constrainPoint(savedBoss.x, savedBoss.z, 1.5, run.zoneIndex)
              : idx === 0
                ? basePos
                : this.arena.constrainPoint(basePos.x + 3.4 * idx, basePos.z - 2.6, 1.5, run.zoneIndex);
          const spawned = this.combat.spawnBeggar(savedBoss.type, spawnPos.x, spawnPos.z, run);
          if (typeof savedBoss.maxHp === 'number' && savedBoss.maxHp > 0) {
            spawned.maxHp = Math.max(spawned.maxHp, savedBoss.maxHp);
          }
          spawned.hp = Math.max(1, Math.min(spawned.maxHp, savedBoss.hp));
        });
      } else if (!isEndless && schedule.length > 0 && this.nextBossScheduleIdx >= schedule.length && !this.combat.getActiveBoss()) {
        this.nextBossScheduleIdx = schedule.length - 1;
        this.activeBossOpensZone = schedule[schedule.length - 1].opensNextZone;
      }
    } else if (cp.pendingExtractionBus) {
      this.arena.triggerExtractionBus();
    }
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
    this.nextEscalationAt = run.elapsedSec + 180;
    this.callbacks.onAnnouncement(
      'L-Aħħar Linja — Endless Mode',
      'All zones remain open! Enemies scale exponentially every minute!'
    );
  }

  reduceNextBossTimer(seconds: number): void {
    this.bossTimeShiftSec += seconds;
    this.nextEndlessBossAt = Math.max(10, this.nextEndlessBossAt - seconds);
    this.callbacks.onAnnouncement(
      '⏱️ DELAY COMPENSATED!',
      `Next boss arrival moved ${Math.round(seconds)}s closer!`
    );
  }

  onBossDefeated(bossType: BeggarType, run: RunState): void {
    if (run.endlessMode) {
      run.endlessWave += 1;
      this.callbacks.onAnnouncement('Endless Boss Down!', 'Keep surviving the endless rush!');
      return;
    }

    const schedule = buildDynamicBossSchedule(run);
    if (this.nextBossScheduleIdx >= schedule.length && !this.combat.getActiveBoss()) {
      this.extractionUnlocked = true;
      this.arena.triggerExtractionBus();
      this.callbacks.onBusArrived();
      this.callbacks.onAnnouncement(
        run.mapId === 'uom' ? 'Driver Back from Pastizzi Shop!' : 'Bus Arrived!',
        'Walk to the glowing green boarding pad to extract!'
      );
      return;
    }

    if (
      (this.activeBossOpensZone || (run.mapId === 'valletta' && run.gameMode === 'late_5m' && run.zoneIndex < 2)) &&
      !this.combat.getActiveBoss()
    ) {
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
    const schedule = buildDynamicBossSchedule(run);
    if (this.nextBossScheduleIdx >= schedule.length) return 0;
    return Math.max(0, Math.ceil(schedule[this.nextBossScheduleIdx].timeSec - (run.elapsedSec + this.bossTimeShiftSec)));
  }

  update(dt: number, run: RunState): void {
    if (isFunSurvivalMode(run.gameMode)) return;
    if (this.zoneTransitionPending) return;

    if (this.extractionUnlocked) {
      if (this.arena.isBusReadyForBoarding()) {
        let canBoard = false;
        if (!this.combat.playerDowned) {
          const d = Math.hypot(
            this.combat.playerX - this.arena.extractionPos.x,
            this.combat.playerZ - this.arena.extractionPos.z
          );
          if (d < 2.8) canBoard = true;
        }
        if (!canBoard) {
          for (const p of this.combat.coopPeers.values()) {
            if (p.downed) continue;
            const d = Math.hypot(p.x - this.arena.extractionPos.x, p.z - this.arena.extractionPos.z);
            if (d < 2.8) {
              canBoard = true;
              break;
            }
          }
        }
        if (canBoard) {
          this.extractionUnlocked = false;
          this.arena.startBusDeparture();
          this.callbacks.onVictoryBoarded();
        }
      }
      return;
    }

    const mapCfg = MAP_CONFIGS[run.mapId];
    const modeCfg = GAME_MODES[run.gameMode];
    const maxNormalWaves = run.targetDurationSec >= 1200 ? 20 : 10;
    run.waveNumber = Math.min(maxNormalWaves, Math.floor((run.elapsedSec * modeCfg.paceMult) / 60) + 1);

    const schedule = buildDynamicBossSchedule(run);
    if (!run.endlessMode && schedule.length > 0) {
      if (
        this.nextBossScheduleIdx < schedule.length &&
        run.elapsedSec + this.bossTimeShiftSec >= schedule[this.nextBossScheduleIdx].timeSec &&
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
      if (run.elapsedSec >= this.nextEscalationAt && !this.combat.getActiveBoss()) {
        this.nextEscalationAt = run.elapsedSec + 180;
        this.callbacks.onEndlessEscalation?.();
      }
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
    const endlessMins = run.endlessMode ? Math.max(0, (run.elapsedSec - run.targetDurationSec) / 60) : 0;
    const maxLiveCap = this.isMobile
      ? (run.nightMode ? 125 : 95)
      : (run.nightMode ? 195 : 145);
    const mobileDensityMult = this.isMobile ? 0.72 : 1.0;
    // Scale normal batches and capacity once, leaving boss schedules and pacing alone.
    const crowd = run.mutators.includes('crowd_surge') ? regularCrowdMultiplier(run.elapsedSec) : 1;
    const cap = Math.min(
      maxLiveCap,
      Math.round((46 + run.waveNumber * 4.5 + run.endlessWave * 8 + endlessMins * 3) * enemyMult * mobileDensityMult)
    ) * crowd;

    if (this.spawnTimer <= 0 && this.combat.beggars.length < cap) {
      const interval = Math.max(
        this.isMobile ? 0.16 : 0.13,
        (0.92 - Math.min(0.45, run.waveNumber * 0.045)) / (diff.spawnRateMult * run.nextZoneSpawnMult * enemyMult * modeCfg.paceMult)
      );
      this.spawnTimer = interval;

      const baseBatch = run.waveNumber >= 5 ? 3 : run.waveNumber >= 2 ? 2 : 1;
      const maxBatch = this.isMobile ? 6 : 10;
      const batch = Math.max(1, Math.min(maxBatch, Math.round(baseBatch * enemyMult * mobileDensityMult * (run.gameMode === 'late_5m' ? 1.2 : 1))));
      const count = this.scaleBatch(batch, crowd);
      for (let i = 0; i < count; i++) {
        this.spawnWaveBeggar(run, i >= batch);
      }
    }

    const surgeHeadroom = this.isMobile ? 8 : 20;
    if (this.surgeTimer <= 0 && this.combat.beggars.length < cap + surgeHeadroom) {
      this.surgeTimer = run.endlessMode ? 35 : run.gameMode === 'late_5m' ? 32 : 46;
      const maxRing = this.isMobile ? 22 : 34;
      const baseRing = Math.min(maxRing, Math.round((10 + Math.min(6, run.waveNumber)) * enemyMult * mobileDensityMult));
      const ringCount = this.scaleBatch(baseRing, crowd);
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
        this.combat.spawnBeggar(pool[i % pool.length], pos.x, pos.z, run, i >= baseRing);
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
                  : run.mapId === 'marsa_park_ride'
                    ? 'Tallinja Depot Inspection!'
                    : 'Rush Hour Surge!';
      this.callbacks.onAnnouncement(surgeTitle, '');
    }
  }

  private spawnWaveBeggar(run: RunState, regularOnly: boolean): void {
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

    this.combat.spawnBeggar(type, sx, sz, run, regularOnly);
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
