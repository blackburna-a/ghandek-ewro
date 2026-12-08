import type { BeggarType } from '../types';
import { BEGGARS } from '../data/beggars';
import { BOSS_INTERVAL_SEC, DIFFICULTIES, RUN_DURATION_SEC, ZONES } from '../data/config';
import { VallettaArena } from '../scene/VallettaArena';
import { CombatSystem } from './CombatSystem';
import { RunState } from './RunState';

export interface WaveCallbacks {
  onAnnouncement: (title: string, subtitle: string) => void;
  onZoneCleared: (clearedZoneIndex: number) => void;
  onBusArrived: () => void;
  onVictoryBoarded: () => void;
}

const TIMED_BOSS_SCHEDULE: { timeSec: number; type: BeggarType; opensNextZone: boolean }[] = [
  { timeSec: 120, type: 'boss_stinky', opensNextZone: false },
  { timeSec: 240, type: 'boss_smoker', opensNextZone: true },
  { timeSec: 360, type: 'boss_two_euro', opensNextZone: false },
  { timeSec: 480, type: 'boss_triton', opensNextZone: true },
  { timeSec: 600, type: 'boss_terminus', opensNextZone: false },
];

const ENDLESS_BOSS_POOL: BeggarType[] = [
  'boss_stinky',
  'boss_smoker',
  'boss_two_euro',
  'boss_kiosk',
  'boss_triton',
  'boss_terminus',
];

export class WaveDirector {
  private spawnTimer = 0;
  private surgeTimer = 42;
  private nextBossScheduleIdx = 0;
  private nextEndlessBossAt = 0;
  private activeBossOpensZone = false;
  private extractionUnlocked = false;
  private zoneTransitionPending = false;
  private lastEndlessAnnouncementMin = 10;

  private readonly arena: VallettaArena;
  private readonly combat: CombatSystem;
  private readonly callbacks: WaveCallbacks;

  constructor(arena: VallettaArena, combat: CombatSystem, callbacks: WaveCallbacks) {
    this.arena = arena;
    this.combat = combat;
    this.callbacks = callbacks;
  }

  resetForNewRun(run: RunState): void {
    run.zoneIndex = 0;
    run.waveNumber = 1;
    run.endlessMode = false;
    run.endlessWave = 0;
    this.spawnTimer = 0.6;
    this.surgeTimer = 42;
    this.nextBossScheduleIdx = 0;
    this.nextEndlessBossAt = RUN_DURATION_SEC + BOSS_INTERVAL_SEC;
    this.activeBossOpensZone = false;
    this.extractionUnlocked = false;
    this.zoneTransitionPending = false;
    this.lastEndlessAnnouncementMin = 10;
    this.arena.setZone(0);
    this.arena.resetBusState();
  }

  announceZoneStart(run: RunState): void {
    const z = ZONES[run.zoneIndex];
    this.callbacks.onAnnouncement(z.name, z.subtitle);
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
    this.arena.resetBusState();
    this.spawnTimer = 0.5;
    this.lastEndlessAnnouncementMin = Math.floor(run.elapsedSec / 60);
    this.nextEndlessBossAt = run.elapsedSec + Math.max(70, BOSS_INTERVAL_SEC - 10);
    this.callbacks.onAnnouncement('L-Aħħar Linja — Endless Mode', 'Enemies scale exponentially every minute!');
  }

  onBossDefeated(bossType: BeggarType, run: RunState): void {
    if (run.endlessMode) {
      run.endlessWave += 1;
      this.callbacks.onAnnouncement(`Endless Boss Down!`, 'Keep surviving the endless Valletta rush!');
      return;
    }

    if (bossType === 'boss_terminus') {
      this.extractionUnlocked = true;
      this.arena.triggerExtractionBus();
      this.callbacks.onBusArrived();
      this.callbacks.onAnnouncement('Route 82 Arriving at Bay A4!', 'Walk to the glowing green boarding pad to leave for MCAST!');
      return;
    }

    if (this.activeBossOpensZone) {
      this.activeBossOpensZone = false;
      this.zoneTransitionPending = true;
      this.callbacks.onZoneCleared(run.zoneIndex);
    } else {
      this.callbacks.onAnnouncement(
        `${BEGGARS[bossType].name} Defeated!`,
        'Route 82 is getting closer — survive until the next boss!'
      );
    }
  }

  getNextBossSecondsRemaining(run: RunState): number {
    if (this.extractionUnlocked) return 0;
    if (run.endlessMode) {
      return Math.max(0, Math.ceil(this.nextEndlessBossAt - run.elapsedSec));
    }
    if (this.nextBossScheduleIdx >= TIMED_BOSS_SCHEDULE.length) return 0;
    return Math.max(0, Math.ceil(TIMED_BOSS_SCHEDULE[this.nextBossScheduleIdx].timeSec - run.elapsedSec));
  }

  update(dt: number, run: RunState): void {
    if (this.zoneTransitionPending) return;

    if (this.extractionUnlocked) {
      if (this.arena.isBusReadyForBoarding()) {
        const d = Math.hypot(
          this.combat.playerX - this.arena.extractionPos.x,
          this.combat.playerZ - this.arena.extractionPos.z
        );
        if (d < 2.6) {
          this.extractionUnlocked = false;
          this.arena.startBusDeparture();
          this.callbacks.onVictoryBoarded();
        }
      }
      return;
    }

    // Track 1..10 minute intensity wave number for scaling
    run.waveNumber = Math.min(10, Math.floor(run.elapsedSec / 60) + 1);

    // Timed 2-minute Boss Spawns over the 10-minute run
    if (!run.endlessMode) {
      if (
        this.nextBossScheduleIdx < TIMED_BOSS_SCHEDULE.length &&
        run.elapsedSec >= TIMED_BOSS_SCHEDULE[this.nextBossScheduleIdx].timeSec &&
        !this.combat.getActiveBoss()
      ) {
        const entry = TIMED_BOSS_SCHEDULE[this.nextBossScheduleIdx];
        this.nextBossScheduleIdx += 1;
        this.activeBossOpensZone = entry.opensNextZone;
        this.spawnBoss(entry.type, run);
      }
    } else if (run.elapsedSec >= this.nextEndlessBossAt && !this.combat.getActiveBoss()) {
      const interval = Math.max(70, BOSS_INTERVAL_SEC - run.endlessWave * 8);
      this.nextEndlessBossAt = run.elapsedSec + interval;
      const bType = ENDLESS_BOSS_POOL[run.endlessWave % ENDLESS_BOSS_POOL.length];
      this.spawnBoss(bType, run);
    }

    if (run.endlessMode) {
      const curMin = Math.floor(run.elapsedSec / 60);
      if (curMin >= this.lastEndlessAnnouncementMin + 2) {
        this.lastEndlessAnnouncementMin = curMin;
        this.callbacks.onAnnouncement(
          `Endless Minute ${curMin}!`,
          'Beggar HP, damage & rush speed just escalated exponentially!'
        );
      }
    }

    this.spawnTimer -= dt;
    this.surgeTimer -= dt;
    const diff = DIFFICULTIES[run.difficultyId];
    const enemyMult = Math.max(1, run.stats.enemyCountMult);
    const endlessMins = run.endlessMode ? Math.max(0, (run.elapsedSec - RUN_DURATION_SEC) / 60) : 0;
    const cap = Math.min(
      155,
      Math.round((48 + run.waveNumber * 5 + run.endlessWave * 8 + endlessMins * 3) * enemyMult)
    );
    if (this.spawnTimer <= 0 && this.combat.beggars.length < cap) {
      const interval = Math.max(
        0.16,
        (0.88 - run.waveNumber * 0.055) / (diff.spawnRateMult * run.nextZoneSpawnMult * enemyMult)
      );
      this.spawnTimer = interval;

      const baseBatch = run.waveNumber >= 5 ? 3 : run.waveNumber >= 2 ? 2 : 1;
      const batch = Math.max(1, Math.min(8, Math.round(baseBatch * enemyMult)));
      for (let i = 0; i < batch; i++) {
        this.spawnWaveBeggar(run);
      }
    }

    // Rush Hour Surge Swarm every 45 seconds!
    if (this.surgeTimer <= 0 && this.combat.beggars.length < cap + 16) {
      this.surgeTimer = run.endlessMode ? 35 : 45;
      const ringCount = Math.min(28, Math.round((10 + Math.min(6, run.waveNumber)) * enemyMult));
      for (let i = 0; i < ringCount; i++) {
        const ang = (i / ringCount) * Math.PI * 2;
        const pos = this.arena.constrainPoint(
          this.combat.playerX + Math.cos(ang) * 16,
          this.combat.playerZ + Math.sin(ang) * 16,
          0.6,
          run.zoneIndex
        );
        if (Math.hypot(pos.x, pos.z + 14) > 7.2) {
          this.combat.spawnBeggar(i % 2 === 0 ? 'swarmer' : 'hustler', pos.x, pos.z, run);
        }
      }
      this.callbacks.onAnnouncement('Rush Hour Surge!', 'A fresh bus just unloaded — hold your ground!');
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
      if (Math.hypot(sx, sz + 14) > 7.2 && Math.hypot(sx - this.combat.playerX, sz - this.combat.playerZ) > 9) break;
    }

    this.combat.spawnBeggar(type, sx, sz, run);
  }

  private pickBeggarType(run: RunState): BeggarType {
    const w = run.waveNumber + run.endlessWave;
    const r = run.rng.next();
    if (w <= 2) {
      if (r < 0.55) return 'classic';
      if (r < 0.8) return 'swarmer';
      return 'hustler';
    }
    if (w <= 5) {
      if (r < 0.34) return 'classic';
      if (r < 0.56) return 'hustler';
      if (r < 0.78) return 'nanna';
      if (r < 0.9) return 'swarmer';
      return 'blocker';
    }
    if (r < 0.25) return 'classic';
    if (r < 0.45) return 'hustler';
    if (r < 0.67) return 'nanna';
    if (r < 0.85) return 'blocker';
    return 'swarmer';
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
    this.callbacks.onAnnouncement(`BOSS: ${def.name}`, def.title);
  }
}
