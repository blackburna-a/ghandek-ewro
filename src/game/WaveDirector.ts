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
  private nextBossScheduleIdx = 0;
  private nextEndlessBossAt = 0;
  private activeBossOpensZone = false;
  private extractionUnlocked = false;
  private zoneTransitionPending = false;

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
    this.spawnTimer = 0.8;
    this.nextBossScheduleIdx = 0;
    this.nextEndlessBossAt = RUN_DURATION_SEC + BOSS_INTERVAL_SEC;
    this.activeBossOpensZone = false;
    this.extractionUnlocked = false;
    this.zoneTransitionPending = false;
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
    this.nextEndlessBossAt = run.elapsedSec + BOSS_INTERVAL_SEC;
    this.callbacks.onAnnouncement('L-Aħħar Linja — Endless Mode', 'Hold out at Valletta Terminus as long as you can!');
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
      this.nextEndlessBossAt = run.elapsedSec + BOSS_INTERVAL_SEC;
      const bType = ENDLESS_BOSS_POOL[run.endlessWave % ENDLESS_BOSS_POOL.length];
      this.spawnBoss(bType, run);
    }

    this.spawnTimer -= dt;
    const diff = DIFFICULTIES[run.difficultyId];
    const cap = 26 + run.waveNumber * 3 + run.endlessWave * 5;
    if (this.spawnTimer <= 0 && this.combat.beggars.length < cap) {
      const interval = Math.max(
        0.34,
        (1.42 - run.waveNumber * 0.085) / (diff.spawnRateMult * run.nextZoneSpawnMult)
      );
      this.spawnTimer = interval;

      const batch = run.waveNumber >= 4 ? (run.rng.chance(0.5) ? 2 : 1) : 1;
      for (let i = 0; i < batch; i++) {
        this.spawnWaveBeggar(run);
      }
    }
  }

  private spawnWaveBeggar(run: RunState): void {
    const type = this.pickBeggarType(run);
    const bounds = this.arena.getZoneBounds(run.zoneIndex);

    let sx = this.combat.playerX;
    let sz = this.combat.playerZ;
    for (let attempt = 0; attempt < 6; attempt++) {
      const ang = run.rng.range(0, Math.PI * 2);
      const dist = run.rng.range(12.5, 19.5);
      sx = Math.max(bounds.minX + 1.5, Math.min(bounds.maxX - 1.5, this.combat.playerX + Math.cos(ang) * dist));
      sz = Math.max(bounds.minZ + 1.5, Math.min(bounds.maxZ - 1.5, this.combat.playerZ + Math.sin(ang) * dist));
      if (Math.hypot(sx, sz + 17.5) > 7.2) break;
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
    const bounds = this.arena.getZoneBounds(run.zoneIndex);
    const sz = Math.min(bounds.maxZ - 2.5, this.combat.playerZ + 11);
    const sx = Math.max(bounds.minX + 2.5, Math.min(bounds.maxX - 2.5, this.combat.playerX + (Math.abs(this.combat.playerX) < 3 ? 4 : 0)));
    this.combat.spawnBeggar(bossType, sx, sz, run);
    this.callbacks.onAnnouncement(`BOSS: ${def.name}`, def.title);
  }
}
