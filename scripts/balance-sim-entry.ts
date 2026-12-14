import fs from 'node:fs';
import path from 'node:path';
import { createDefaultSave, saveProgress } from '../src/utils/storage';
import { RunState } from '../src/game/RunState';
import { EVOLUTIONS, RELICS, WEAPONS } from '../src/data/upgrades';
import { BEGGARS } from '../src/data/beggars';
import { DETAILED_MODELS, PICKUP_MODEL_KEYS, getDetailedModelKey } from '../src/data/detailedModels';
import { CURSED_DEALS, OZ_SOFRA_DEALS, TAL_LINJA_MODS } from '../src/data/roguelike';
import {
  DIFFICULTIES,
  FUN_BOSS_WAVE_DURATION_SEC,
  FUN_BOSS_WAVE_INTERVAL_SEC,
  FUN_MODE_MILESTONES,
  META_UPGRADES,
  STUDENT_CLASSES,
  getFunBossWaveSpec,
  getMetaUpgradeCost,
  isFunSurvivalMode,
  isRelicUnlocked,
  isWeaponUnlocked,
} from '../src/data/config';
import { WaveDirector } from '../src/game/WaveDirector';
import {
  DISH_RECIPES,
  GEAR_CATALOG,
  INGREDIENTS,
  SCRATCH_TICKETS,
  SUPER5_ENTRY_TIERS,
} from '../src/data/items';
import { buyScratchCard, claimScratchCard, buySuper5Entry, resolveSuper5Entry } from '../src/game/GambleSystem';
import { rollBossChestRewards } from '../src/game/ProgressionSystem';

// Polyfill minimal window.localStorage for storage helpers in Node
if (typeof globalThis.window === 'undefined') {
  const store = new Map<string, string>();
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    },
  };
}

function weaponDps(weaponId: keyof typeof WEAPONS, level: number, run: RunState): number {
  const def = WEAPONS[weaponId];
  const spec = def.levels[Math.min(level - 1, def.levels.length - 1)];
  const cd = Math.max(0.14, spec.cooldown * run.stats.cooldownMult);
  const dmg = spec.damage * run.stats.damageMult * run.getWeaponEffectiveMult(weaponId);
  const avgCrit = 1 + run.stats.critChance * (run.stats.critMult - 1);
  return Math.round((dmg * spec.count * avgCrit) / cd);
}

console.log('=== GĦANDEK EWRO? MEDITERRANEAN MAYHEM — BALANCE SIMULATION ===\n');

const diff = DIFFICULTIES.rush_hour;
const mobHpAt = (minute: number, baseHp = BEGGARS.classic.maxHp) => {
  const timeMult = minute < 5 ? 0.5 + (minute / 5) * 0.5 : 1 + (minute - 5) * 0.14;
  return Math.round(baseHp * diff.enemyHpMult * timeMult);
};

// Profile A: Early Vanilla Student (min 2, 1-2 upgrades, no equipment)
const saveA = createDefaultSave();
const runEarly = new RunState('SIM1', 'rush_hour', 'sports', saveA, 'valletta', false);
runEarly.applyUpgradeOption({
  id: 'wpn_baseball_bat',
  kind: 'weapon',
  weaponId: 'baseball_bat',
  title: 'Bat',
  subtitle: '',
  description: '',
  icon: '',
  rarity: 'common',
  rarityMult: 1.0,
  nextLevel: 2,
});
console.log('[1] Early Vanilla (Min 2, Bat Lv.2):', {
  dmgMult: +runEarly.stats.damageMult.toFixed(2),
  critChance: +runEarly.stats.critChance.toFixed(2),
  batDps: weaponDps('baseball_bat', 2, runEarly),
  classicHpMin2: mobHpAt(2),
  timeToKillSec: +(mobHpAt(2) / Math.max(1, weaponDps('baseball_bat', 2, runEarly))).toFixed(2),
});

// Profile B: Standard Mid/Late Build (NO Terranova, NO Gamble gear) — should comfortably clear Min 10–20
const saveB = createDefaultSave();
const runStd = new RunState('SIM2', 'rush_hour', 'sports', saveB, 'aldo_moro', false);
runStd.level = 24;
runStd.weapons.set('baseball_bat', 9);
runStd.weapons.set('backpack_swing', 8);
runStd.weapons.set('coin_toss', 7);
runStd.relics = ['grip_tape', 'cisk_can', 'maltese_cross', 'kinnie_bottle'];
runStd.relicLevels.set('grip_tape', 4);
runStd.relicLevels.set('cisk_can', 4);
runStd.relicLevels.set('maltese_cross', 3);
runStd.relicLevels.set('kinnie_bottle', 3);
runStd.recalculateStats(true);
const stdTotalDps =
  weaponDps('baseball_bat', 9, runStd) +
  weaponDps('backpack_swing', 8, runStd) +
  weaponDps('coin_toss', 7, runStd);
console.log('[2] Standard No-Shop Late Build (Min 18, Lv.24):', {
  maxHp: runStd.stats.maxHp,
  armor: runStd.stats.armor,
  dmgMult: +runStd.stats.damageMult.toFixed(2),
  cooldownMult: +runStd.stats.cooldownMult.toFixed(2),
  critChance: +runStd.stats.critChance.toFixed(2),
  critMult: +runStd.stats.critMult.toFixed(2),
  areaMult: +runStd.stats.areaMult.toFixed(2),
  totalDps: stdTotalDps,
  hustlerHpMin18: mobHpAt(18, BEGGARS.hustler_street.maxHp),
  aldoKingpinHp: mobHpAt(18, BEGGARS.boss_aldo_kingpin.maxHp),
});

// Profile C: Full Terranova + Artisan Stuffat tal-Fenek vs Profile D: Full Gambling Legendaries
const saveC = createDefaultSave();
saveC.ownedGear = ['gear_moto_helmet', 'gear_terranova_bomber', 'gear_cross_pendant', 'gear_kinnie_cooler'];
saveC.classCustomisation.sports = {
  hairStyle: 'short',
  hairColor: 0x261d17,
  skinTone: 0xe2b38c,
  faceStyle: 'determined',
  facialHair: 'none',
  statEquipment: {
    hat: 'gear_moto_helmet',
    outfit: 'gear_terranova_bomber',
    jewelry: 'gear_cross_pendant',
    backpack: 'gear_kinnie_cooler',
  },
  cosmeticEquipment: {},
};
const runTerranova = new RunState('SIM3', 'rush_hour', 'sports', saveC, 'aldo_moro', false, {
  dishId: 'dish_stuffat_fenek',
  dishName: 'Stuffat tal-Fenek',
  quality: 'artisan',
  bonuses: { damageMult: 0.11 * 1.55, critMult: 0.18 * 1.55 },
});
runTerranova.level = 24;
runTerranova.weapons.set('baseball_bat', 9);
runTerranova.weapons.set('backpack_swing', 8);
runTerranova.weapons.set('coin_toss', 7);
runTerranova.relics = ['grip_tape', 'cisk_can', 'maltese_cross', 'kinnie_bottle'];
for (const r of runTerranova.relics) runTerranova.relicLevels.set(r, 4);
runTerranova.recalculateStats(true);
const terrTotalDps =
  weaponDps('baseball_bat', 9, runTerranova) +
  weaponDps('backpack_swing', 8, runTerranova) +
  weaponDps('coin_toss', 7, runTerranova);

const saveD = createDefaultSave();
saveD.ownedGear = [
  'gear_golden_beritta',
  'gear_kinnie_jackpot_shades',
  'gear_golden_pastizz_pack',
  'gear_super5_jacket',
  'gear_sovereign_chain',
];
saveD.classCustomisation.sports = {
  hairStyle: 'short',
  hairColor: 0x261d17,
  skinTone: 0xe2b38c,
  faceStyle: 'cool',
  facialHair: 'none',
  statEquipment: {
    hat: 'gear_golden_beritta',
    glasses: 'gear_kinnie_jackpot_shades',
    backpack: 'gear_golden_pastizz_pack',
    outfit: 'gear_super5_jacket',
    jewelry: 'gear_sovereign_chain',
  },
  cosmeticEquipment: {},
};
const runGamble = new RunState('SIM4', 'rush_hour', 'sports', saveD, 'aldo_moro', false, {
  dishId: 'dish_stuffat_fenek',
  dishName: 'Stuffat tal-Fenek',
  quality: 'artisan',
  bonuses: { damageMult: 0.11 * 1.55, critMult: 0.18 * 1.55 },
});
runGamble.level = 24;
runGamble.weapons.set('baseball_bat', 9);
runGamble.weapons.set('backpack_swing', 8);
runGamble.weapons.set('coin_toss', 7);
runGamble.relics = ['grip_tape', 'cisk_can', 'maltese_cross', 'kinnie_bottle'];
for (const r of runGamble.relics) runGamble.relicLevels.set(r, 4);
runGamble.recalculateStats(true);
const gambleTotalDps =
  weaponDps('baseball_bat', 9, runGamble) +
  weaponDps('backpack_swing', 8, runGamble) +
  weaponDps('coin_toss', 7, runGamble);

console.log('[3] Terranova + Artisan Meal DPS:', terrTotalDps, '| Armor:', runTerranova.stats.armor, '| MaxHP:', runTerranova.stats.maxHp);
console.log('[4] Gambling Legendaries + Meal DPS:', gambleTotalDps, `(ratio vs Std: ${(gambleTotalDps / stdTotalDps).toFixed(2)}x)`);

// Gambling Bad-Luck Protection & Scratch Card Monte Carlo Check
console.log('\n=== GAMBLING VERIFICATION ===');
const scratchSave = createDefaultSave();
scratchSave.stipendju = 100000;
const counts = { loss: 0, breakeven: 0, profit: 0, jackpot: 0 };
for (let i = 0; i < 400; i++) {
  const res = buyScratchCard(scratchSave, 'ticket_lucky_ewro');
  if (res.card) {
    counts[res.card.outcomeKind]++;
    claimScratchCard(scratchSave, res.card.instanceId);
  }
}
console.log('400 Lucky Ewro Scratch Cards distribution:', counts);

// Verify Super 5 5th consecutive loss guarantees 80% return
const s5Cost = SUPER5_ENTRY_TIERS[0].cost;
const s5Save = createDefaultSave();
s5Save.stipendju = s5Cost * 10;
let streakWinTriggeredAt = -1;
let lastPayout = 0;
for (let attempt = 1; attempt <= 6; attempt++) {
  s5Save.totalRuns += 1;
  // Force bad-luck counter check via normal API when natural misses happen
  const buy = buySuper5Entry(s5Save, [1, 2, 3, 4, 5], s5Cost);
  if (buy.entry) {
    s5Save.totalRuns += 1;
    // Simulate natural loss streak for first 4 attempts if needed? Let's test real resolveSuper5Entry!
    const res = resolveSuper5Entry(s5Save, buy.entry.entryId);
    const won = res.stipendju > 0 || Boolean(res.itemDef);
    if (won && attempt <= 5) {
      streakWinTriggeredAt = attempt;
      lastPayout = res.stipendju;
      break;
    }
  }
}
console.log('Super 5 check (first win in 6 attempts):', { streakWinTriggeredAt, lastPayout });

// Explicit deterministic bad-luck 5th attempt check
const s5Det = createDefaultSave();
s5Det.stipendju = s5Cost * 2;
s5Det.super5.consecutiveLosses = 4;
s5Det.super5.streakSpent = s5Cost * 4;
const buy5 = buySuper5Entry(s5Det, [10, 20, 30, 40, 50], s5Cost);
if (!buy5.ok || !buy5.entry) {
  throw new Error(`Super 5 buy failed in fixture: ${buy5.reason ?? 'unknown'}`);
}
s5Det.totalRuns = buy5.entry.eligibleAfterRunCount;
const res5 = resolveSuper5Entry(s5Det, buy5.entry.entryId);
console.log(`Super 5 5th consecutive loss guarantee (expected 80% of ${s5Cost * 5} = ${Math.round(s5Cost * 5 * 0.8)}):`, {
  won: res5.stipendju > 0,
  matches: res5.matches,
  payoutStipendju: res5.stipendju,
  resetLosses: s5Det.super5.consecutiveLosses,
});

// Verify Backwards-Compatible Save Migration + Cooking + Dual Layer Customisation
import { loadSave, saveCheckpoint, unlockEverythingSave } from '../src/utils/storage';
import { buyMaypoleIngredient, buyTerranovaGear, equipStatGear, equipCosmeticGear, getEffectiveVisualGear } from '../src/game/EconomySystem';
import { cookDish, selectPreRunDish, consumePreRunDishForRun, restoreActiveMealBuff } from '../src/game/CookingSystem';

window.localStorage.setItem('ghandek_ewro_save_v1', JSON.stringify({
  stipendju: 777,
  unlockedClasses: ['sports', 'art'],
  metaUpgrades: { max_hp: 3 },
  selectedMap: 'rabat',
  nightMode: true,
}));
const migrated = loadSave();
console.log('\n=== SAVE MIGRATION & PROGRESSION LOOP CHECK ===');
console.log('Migrated legacy save:', {
  stipendju: migrated.stipendju,
  nightMode: migrated.nightMode,
  maxHpRank: migrated.metaUpgrades.max_hp,
  hasInventory: typeof migrated.inventory === 'object',
  hasSuper5: Array.isArray(migrated.super5.entries),
});

// Buy ingredients, cook Artisan Wudy Roll, select & consume
migrated.stipendju = 50000;
buyMaypoleIngredient(migrated, 'ing_puff_pastry', 'artisan', 2);
buyMaypoleIngredient(migrated, 'ing_wudy_sausage', 'artisan', 1);
const cooked = cookDish(migrated, 'dish_wudy_roll', 'artisan');
selectPreRunDish(migrated, { dishId: 'dish_wudy_roll', quality: 'artisan' });
const activeMeal = consumePreRunDishForRun(migrated);
if (!cooked.ok || !activeMeal || migrated.selectedPreRunDish !== null) {
  throw new Error('Cooking/consuming Artisan Wudy Roll assertion failed!');
}
console.log('Cooking Artisan Wudy Roll:', { cookedOk: cooked.ok, consumedMeal: activeMeal.dishId });

// Dual-layer Stat vs Cosmetic override fallback test
buyTerranovaGear(migrated, 'gear_moto_helmet');
buyTerranovaGear(migrated, 'gear_bucket_hat');
equipStatGear(migrated, 'sports', 'hat', 'gear_moto_helmet');
const visBefore = getEffectiveVisualGear(migrated, 'sports');
equipCosmeticGear(migrated, 'sports', 'hat', 'gear_bucket_hat');
const visAfter = getEffectiveVisualGear(migrated, 'sports');
if (visBefore.hat?.id !== 'gear_moto_helmet' || visAfter.hat?.id !== 'gear_bucket_hat') {
  throw new Error('Dual-layer visual override assertion failed!');
}
console.log('Dual-layer visual override check:', {
  fallbackUsesStatGear: visBefore.hat?.id === 'gear_moto_helmet',
  cosmeticOverridesStatGear: visAfter.hat?.id === 'gear_bucket_hat',
});

// Regression assertions: Checkpoint endless/daily/meal fidelity + Rose Blessing penalty
const cpSave = createDefaultSave();
cpSave.inventory['dish_wudy_roll::artisan'] = 1;
saveCheckpoint(cpSave, {
  checkpointId: 'cp_test',
  createdAt: Date.now(),
  seed: 'DAILY1',
  mapId: 'rabat',
  gameMode: 'endless',
  endlessMode: true,
  endlessWave: 3,
  isDailyChallenge: true,
  dailyDateKey: '2026-12-14',
  mutators: ['rush_hour'],
  difficulty: 'rush_hour',
  classId: 'sports',
  nightMode: false,
  elapsedSec: 320,
  level: 10,
  xp: 50,
  euros: 40,
  kills: 200,
  score: 12000,
  hp: 110,
  weapons: [{ id: 'baseball_bat', level: 2, rarityMult: 1 }],
  relics: [{ id: 'tallinja_card', level: 2, rarityMult: 1 }],
  evolutions: [],
  activeDishId: 'dish_wudy_roll',
  activeDishQuality: 'artisan',
  consumed: false,
});
const reloadedCpSave = loadSave();
const restoredMeal = restoreActiveMealBuff(
  reloadedCpSave.activeCheckpoint?.activeDishId,
  reloadedCpSave.activeCheckpoint?.activeDishQuality
);
if (
  !reloadedCpSave.activeCheckpoint ||
  reloadedCpSave.activeCheckpoint.gameMode !== 'endless' ||
  !reloadedCpSave.activeCheckpoint.endlessMode ||
  !reloadedCpSave.activeCheckpoint.isDailyChallenge ||
  !restoredMeal ||
  reloadedCpSave.inventory['dish_wudy_roll::artisan'] !== 1
) {
  throw new Error('Checkpoint endless/daily/meal preservation assertion failed!');
}
const roseRun = new RunState('ROSE1', 'rush_hour', 'sports', cpSave, 'valletta', false);
const beforeRoseDmg = roseRun.incomingDamageMult;
roseRun.applyRoseBlessing();
if (Math.abs(roseRun.incomingDamageMult - beforeRoseDmg * 1.15) > 0.001) {
  throw new Error('Rose Blessing incomingDamageMult assertion failed!');
}
console.log('Regression checks passed:', {
  checkpointEndlessPreserved: reloadedCpSave.activeCheckpoint.endlessMode,
  checkpointDailyPreserved: reloadedCpSave.activeCheckpoint.isDailyChallenge,
  mealRestoredWithoutConsuming: reloadedCpSave.inventory['dish_wudy_roll::artisan'] === 1,
  roseIncomingMult: +roseRun.incomingDamageMult.toFixed(3),
});

// Isolated WaveDirector final-boss checkpoint reload & Daily date preservation tests
{
  const makeStubArena = () => {
    const events: string[] = [];
    return {
      mapId: 'rabat' as const,
      extractionPos: { x: 0, z: 0 },
      events,
      prepareForEndless: () => { events.push('prepareForEndless'); },
      setZone: (z: number, immediate?: boolean) => { events.push(`setZone:${z}:${Boolean(immediate)}`); },
      resetBusState: () => { events.push('resetBusState'); },
      triggerExtractionBus: () => { busArrivedCount += 1; events.push('triggerExtractionBus'); },
      isBusReadyForBoarding: () => busArrivedCount > 0,
      startBusDeparture: () => {},
      constrainPoint: (x: number, z: number) => ({ x, z }),
    };
  };

  const makeStubCombat = () => {
    const beggars: Array<{ id: number; type: keyof typeof BEGGARS; def: (typeof BEGGARS)[keyof typeof BEGGARS]; hp: number; maxHp: number }> = [];
    return {
      playerX: 0,
      playerZ: 0,
      beggars,
      getActiveBoss: () => beggars.find((b) => b.def.isBoss && b.hp > 0) ?? null,
      spawnBeggar: (type: keyof typeof BEGGARS, _x: number, _z: number) => {
        const def = BEGGARS[type];
        const ent = { id: beggars.length + 1, type, def, hp: def.maxHp, maxHp: def.maxHp };
        beggars.push(ent);
        return ent;
      },
    };
  };

  let busArrivedCount = 0;
  const arenaA = makeStubArena();
  const combatA = makeStubCombat();
  const wdA = new WaveDirector(arenaA as never, combatA as never, {
    onAnnouncement: () => {},
    onZoneCleared: () => {},
    onBusArrived: () => {},
    onVictoryBoarded: () => {},
  }, false);

  const dailyRun = new RunState('DAILY-20261213', 'rush_hour', 'sports', cpSave, 'rabat', false, null, {
    isDailyChallenge: true,
    dailyDateKey: '2026-12-13',
    gameMode: 'late_5m',
  });
  if (dailyRun.dailyDateKey !== '2026-12-13') {
    throw new Error('RunState failed to preserve original dailyDateKey!');
  }

  wdA.resetForNewRun(dailyRun);
  // Progress through all earlier scheduled bosses (1 & 2) before reaching the final boss (#3 in late_5m)
  dailyRun.elapsedSec = 301;
  for (let bossNum = 1; bossNum <= 2; bossNum++) {
    wdA.update(0.1, dailyRun);
    const earlyBoss = combatA.getActiveBoss();
    if (!earlyBoss) throw new Error(`Expected boss #${bossNum} to spawn`);
    combatA.beggars.length = 0;
    wdA.onBossDefeated(earlyBoss.type, dailyRun);
  }
  wdA.update(0.1, dailyRun);
  const spawnedBoss = combatA.getActiveBoss();
  if (!spawnedBoss) {
    throw new Error('WaveDirector failed to spawn final scheduled boss!');
  }
  spawnedBoss.hp = Math.max(1, Math.round(spawnedBoss.maxHp * 0.4));
  const savedWaveState = wdA.getCheckpointState();
  if (!savedWaveState.activeBosses.length || savedWaveState.nextBossScheduleIdx !== 3) {
    throw new Error('WaveDirector.getCheckpointState failed to record final active boss!');
  }

  // Case A: Restore from checkpoint with active final boss saved -> must recreate boss & unlock bus on defeat
  const combatRestored = makeStubCombat();
  const wdRestored = new WaveDirector(arenaA as never, combatRestored as never, {
    onAnnouncement: () => {},
    onZoneCleared: () => {},
    onBusArrived: () => {},
    onVictoryBoarded: () => {},
  }, false);
  wdRestored.restoreFromCheckpoint(dailyRun, {
    ...reloadedCpSave.activeCheckpoint,
    mapId: 'rabat',
    gameMode: 'late_5m',
    endlessMode: false,
    elapsedSec: 301,
    dailyDateKey: '2026-12-13',
    ...savedWaveState,
  });
  const restoredBoss = combatRestored.getActiveBoss();
  if (!restoredBoss || restoredBoss.hp !== spawnedBoss.hp) {
    throw new Error('WaveDirector.restoreFromCheckpoint failed to restore final boss HP!');
  }
  combatRestored.beggars.length = 0;
  wdRestored.onBossDefeated(restoredBoss.type, dailyRun);
  if (busArrivedCount !== 1) {
    throw new Error('Defeating restored final boss did not unlock extraction bus!');
  }

  // Case B: Legacy checkpoint without activeBosses at final boss stage -> must replay final boss, then extract
  busArrivedCount = 0;
  const combatLegacy = makeStubCombat();
  const wdLegacy = new WaveDirector(arenaA as never, combatLegacy as never, {
    onAnnouncement: () => {},
    onZoneCleared: () => {},
    onBusArrived: () => {},
    onVictoryBoarded: () => {},
  }, false);
  wdLegacy.restoreFromCheckpoint(dailyRun, {
    ...reloadedCpSave.activeCheckpoint,
    mapId: 'rabat',
    gameMode: 'late_5m',
    endlessMode: false,
    elapsedSec: 301,
    nextBossScheduleIdx: savedWaveState.nextBossScheduleIdx,
    extractionUnlocked: false,
    activeBosses: undefined,
  });
  wdLegacy.update(0.1, dailyRun);
  const replayedBoss = combatLegacy.getActiveBoss();
  if (!replayedBoss) {
    throw new Error('Legacy final-boss checkpoint did not replay final boss encounter!');
  }
  combatLegacy.beggars.length = 0;
  wdLegacy.onBossDefeated(replayedBoss.type, dailyRun);
  if (busArrivedCount !== 1) {
    throw new Error('Defeating replayed legacy final boss did not unlock extraction bus!');
  }
  console.log('WaveDirector & Daily date regression checks passed:', {
    restoredBossType: restoredBoss.type,
    restoredBossHp: restoredBoss.hp,
    legacyReplayExtracted: busArrivedCount === 1,
    preservedDailyDateKey: dailyRun.dailyDateKey,
  });

  // Additional Fix-All regression checks:
  // 1) shopCostMult must not compound across repeated recalculateStats() calls
  const shopSave = createDefaultSave();
  shopSave.unlockedCardMods = ['student_discount'];
  shopSave.equippedCardMods = ['student_discount'];
  const shopRun = new RunState('SHOP1', 'chill', 'sports', shopSave, 'valletta', false);
  const firstMult = shopRun.shopCostMult;
  shopRun.recalculateStats(false);
  shopRun.recalculateStats(false);
  if (Math.abs(shopRun.shopCostMult - firstMult) > 0.0001 || Math.abs(firstMult - 0.75) > 0.0001) {
    throw new Error(`shopCostMult compounded unexpectedly: ${firstMult} -> ${shopRun.shopCostMult}`);
  }

  // 2) consumePreRunDishForRun must clear selectedPreRunDish even when remaining > 0
  shopSave.inventory['dish_wudy_roll::standard'] = 3;
  shopSave.selectedPreRunDish = { dishId: 'dish_wudy_roll', quality: 'standard' };
  const dishOnce = consumePreRunDishForRun(shopSave);
  if (!dishOnce || shopSave.inventory['dish_wudy_roll::standard'] !== 2 || shopSave.selectedPreRunDish !== null) {
    throw new Error('consumePreRunDishForRun did not clear selectedPreRunDish while qty remained!');
  }

  // 3) WaveDirector.restoreFromCheckpoint must resetBusState BEFORE setZone(z, true)
  const restoreArena = makeStubArena();
  const wdRestoreOrder = new WaveDirector(restoreArena as never, makeStubCombat() as never, {
    onAnnouncement: () => {},
    onZoneCleared: () => {},
    onBusArrived: () => {},
    onVictoryBoarded: () => {},
  }, false);
  wdRestoreOrder.restoreFromCheckpoint(dailyRun, {
    ...reloadedCpSave.activeCheckpoint,
    mapId: 'rabat',
    gameMode: 'late_5m',
    endlessMode: false,
    elapsedSec: 120,
    zoneIndex: 2,
    extractionUnlocked: false,
  });
  const resetIdx = restoreArena.events.indexOf('resetBusState');
  const setZoneIdx = restoreArena.events.indexOf('setZone:2:true');
  if (resetIdx < 0 || setZoneIdx < 0 || resetIdx > setZoneIdx) {
    throw new Error(`WaveDirector arena restore ordering check failed: ${JSON.stringify(restoreArena.events)}`);
  }
  // 4) Valletta zoneTransitionPending checkpoint advance + legacy fallback
  const valArena = makeStubArena();
  valArena.mapId = 'valletta' as never;
  const valRun = new RunState('VALCP', 'rush_hour', 'sports', shopSave, 'valletta', false, null, { gameMode: 'late_5m' });
  const wdVal = new WaveDirector(valArena as never, makeStubCombat() as never, {
    onAnnouncement: () => {},
    onZoneCleared: () => {},
    onBusArrived: () => {},
    onVictoryBoarded: () => {},
  }, false);
  wdVal.restoreFromCheckpoint(valRun, {
    ...reloadedCpSave.activeCheckpoint!,
    mapId: 'valletta',
    gameMode: 'late_5m',
    endlessMode: false,
    zoneIndex: 0,
    nextBossScheduleIdx: 1,
    activeBossOpensZone: false,
    zoneTransitionPending: true,
    activeBosses: undefined,
  });
  if (valRun.zoneIndex !== 1 || !valArena.events.includes('setZone:1:true')) {
    throw new Error(`Valletta zoneTransitionPending restore failed: zoneIndex=${valRun.zoneIndex}, events=${JSON.stringify(valArena.events)}`);
  }

  // 5) rollBossChestRewards at weapons.size === maxWeaponSlots - 1 & relics.length === maxAccessorySlots - 1 must never drop/waste rewards
  const chestSave = createDefaultSave();
  for (let trial = 0; trial < 20; trial++) {
    const chestRun = new RunState(`CHEST${trial}`, 'rush_hour', 'sports', chestSave, 'valletta', false);
    chestRun.stats.luck = 2.0; // boost multi-reward chest frequency
    const extraWpns = (Object.keys(WEAPONS) as Array<keyof typeof WEAPONS>).filter((w) => !chestRun.weapons.has(w));
    for (const w of extraWpns.slice(0, Math.max(0, chestRun.maxWeaponSlots - 1 - chestRun.weapons.size))) {
      chestRun.weapons.set(w, 1);
    }
    while (chestRun.relics.length < chestRun.maxAccessorySlots - 1) {
      const nextRel = (['tallinja_card', 'pastizz_box', 'kinnie_can', 'ftira_shield', 'sunscreen_spf50'] as const).find(
        (r) => !chestRun.hasRelic(r)
      );
      if (!nextRel) break;
      chestRun.relics.push(nextRel);
      chestRun.relicLevels.set(nextRel, 1);
    }
    const rewards = rollBossChestRewards(chestRun, chestSave);
    if (chestRun.weapons.size > chestRun.maxWeaponSlots || chestRun.relics.length > chestRun.maxAccessorySlots) {
      throw new Error('rollBossChestRewards exceeded slot capacity!');
    }
    const wpnRewards = rewards.filter((r) => r.kind === 'weapon');
    const relRewards = rewards.filter((r) => r.kind === 'relic');
    for (const r of wpnRewards) {
      const matched = Array.from(chestRun.weapons.keys()).some((w) => WEAPONS[w].name === r.title || r.title.includes(WEAPONS[w].name));
      if (!matched) throw new Error(`Dropped unapplied weapon reward: ${r.title}`);
    }
    if (relRewards.length > chestRun.maxAccessorySlots) {
      throw new Error(`Too many relic rewards emitted: ${relRewards.length}`);
    }
  }

  // 6) L-Aħħar Ċans & Ħajja Żejda priority, non-reapplication, 1/8 Max HP respawn, and checkpoint persistence
  const lcSave = createDefaultSave();
  if (getMetaUpgradeCost('last_chance', lcSave) < 4500 || getMetaUpgradeCost('extra_life', lcSave) < 6500) {
    throw new Error('last_chance / extra_life base costs are unexpectedly low!');
  }
  lcSave.metaUpgrades.last_chance = 1;
  lcSave.metaUpgrades.extra_life = 1;
  lcSave.metaUpgrades.max_hp = 5;
  const lcRun = new RunState('LCCHECK', 'rush_hour', 'sports', lcSave, 'valletta', false);
  const origMaxHp = lcRun.stats.maxHp;
  if (lcRun.lastChanceLeft !== META_UPGRADES.last_chance.perRankValue || lcRun.extraLivesLeft !== META_UPGRADES.extra_life.perRankValue) {
    throw new Error('RunState did not initialize lastChanceLeft / extraLivesLeft from metaUpgrades');
  }
  // 1st lethal hit -> L-Aħħar Ċans triggers first -> 1 HP, Max HP unchanged
  if (!lcRun.tryTriggerLastChance() || lcRun.stats.hp !== 1 || lcRun.lastChanceLeft !== 0 || lcRun.extraLivesLeft !== 1 || lcRun.stats.maxHp !== origMaxHp) {
    throw new Error('L-Aħħar Ċans trigger failed priority or state check!');
  }
  // 2nd lethal hit -> Ħajja Żejda triggers -> Max HP cut to 1/8th, L-Aħħar Ċans remains 0 (not reapplied)
  if (!lcRun.tryTriggerExtraLife()) {
    throw new Error('Ħajja Żejda failed to trigger on second lethal blow!');
  }
  const expectedCutMaxHp = Math.max(1, Math.round(origMaxHp / 8));
  if (
    lcRun.extraLivesLeft !== 0 ||
    !lcRun.extraLifeUsed ||
    lcRun.lastChanceLeft !== 0 ||
    lcRun.stats.maxHp !== expectedCutMaxHp ||
    lcRun.stats.hp !== expectedCutMaxHp
  ) {
    throw new Error(
      `Ħajja Żejda mismatch: extraLives=${lcRun.extraLivesLeft}, lastChance=${lcRun.lastChanceLeft}, maxHp=${lcRun.stats.maxHp} vs ${expectedCutMaxHp}`
    );
  }
  // Stat recalc afterwards preserves 1/8 cut and does not reapply L-Aħħar Ċans
  lcRun.recalculateStats(false);
  if (lcRun.stats.maxHp !== expectedCutMaxHp || lcRun.lastChanceLeft !== 0 || lcRun.tryTriggerLastChance()) {
    throw new Error('L-Aħħar Ċans reapplied or 1/8 Max HP cut lost after recalculateStats!');
  }
  // Checkpoint persistence + unlockEverythingSave
  saveCheckpoint(lcSave, {
    ...reloadedCpSave.activeCheckpoint!,
    lastChanceLeft: lcRun.lastChanceLeft,
    extraLivesLeft: lcRun.extraLivesLeft,
    extraLifeUsed: lcRun.extraLifeUsed,
    revivalsLeft: 0,
  });
  const loadedLcCp = loadSave().activeCheckpoint;
  if (!loadedLcCp || loadedLcCp.lastChanceLeft !== 0 || loadedLcCp.extraLivesLeft !== 0 || !loadedLcCp.extraLifeUsed) {
    throw new Error('Checkpoint failed to persist L-Aħħar Ċans / Ħajja Żejda state!');
  }
  const unlockedAll = unlockEverythingSave(createDefaultSave());
  if (unlockedAll.metaUpgrades.last_chance !== 1 || unlockedAll.metaUpgrades.extra_life !== 1) {
    throw new Error('unlockEverythingSave did not unlock last_chance and extra_life!');
  }

  console.log('Additional Fix-All regression checks passed:', {
    shopCostMultStable: shopRun.shopCostMult === firstMult,
    preRunDishClearedWithStock: shopSave.selectedPreRunDish === null,
    restoreArenaOrdering: restoreArena.events.slice(0, 2),
    vallettaZonePendingRestored: valRun.zoneIndex,
    bossChestCapacitySafe: true,
    lastChanceCost: getMetaUpgradeCost('last_chance', createDefaultSave()),
    extraLifeCost: getMetaUpgradeCost('extra_life', createDefaultSave()),
    origMaxHp,
    cutMaxHp: lcRun.stats.maxHp,
  });

  // Għal pjaċir dodge survival modes + Angler / Construction Worker classes regression checks
  const funModes = ['ghal_pjacir_fish', 'ghal_pjacir_buildings'] as const;
  for (const fm of funModes) {
    if (!isFunSurvivalMode(fm)) {
      throw new Error(`Expected ${fm} to be recognized by isFunSurvivalMode`);
    }
    const fmSave = createDefaultSave();
    fmSave.metaUpgrades.starting_euro = 5;
    fmSave.metaUpgrades.stipendju_bonus = 5;
    const fmRun = new RunState(`fun-${fm}`, 'chill', 'sports', fmSave, 'valletta', false, null, { gameMode: fm });
    if (
      fmRun.euros !== 0 ||
      fmRun.xpToNext !== 300 ||
      fmRun.addEuros(50) !== 0 ||
      fmRun.euros !== 0 ||
      fmRun.computeStipendjuEarned(true) !== 0 ||
      fmRun.isAtLevelCap()
    ) {
      throw new Error(
        `Fun mode ${fm} economy/EXP invariant failed: euros=${fmRun.euros}, xpToNext=${fmRun.xpToNext}, stipend=${fmRun.computeStipendjuEarned(true)}`
      );
    }
    if (fmRun.advanceFunModeXp(15) || Math.round(fmRun.xp) !== 150) {
      throw new Error(`Fun mode ${fm} 15s XP advance mismatch: xp=${fmRun.xp}`);
    }
    if (!fmRun.advanceFunModeXp(15) || fmRun.pendingLevelUps !== 1 || fmRun.xp !== 0) {
      throw new Error(
        `Fun mode ${fm} 30s level-up trigger failed: pendingLevelUps=${fmRun.pendingLevelUps}, xp=${fmRun.xp}`
      );
    }
    const choices = fmRun.buildLevelUpChoices(3);
    if (choices.length !== 3 || choices.some((c) => c.kind !== 'stat' || !c.statKey?.startsWith('fun_'))) {
      throw new Error(`Fun mode ${fm} choices must be passive-only fun_* upgrades: ${JSON.stringify(choices)}`);
    }
    for (const c of choices) {
      fmRun.applyUpgradeOption(c);
    }
  }

  // Angler & Construction Worker exclusive weapons/relics gating + unlockEverythingSave
  const baseGateSave = createDefaultSave();
  if (
    isWeaponUnlocked('fishing_rod', baseGateSave) ||
    isRelicUnlocked('tackle_box', baseGateSave) ||
    isWeaponUnlocked('jackhammer', baseGateSave) ||
    isRelicUnlocked('hard_hat', baseGateSave)
  ) {
    throw new Error('Angler/Construction exclusive weapons or relics should be locked initially!');
  }
  baseGateSave.unlockedClasses.push('angler', 'construction');
  if (
    !isWeaponUnlocked('fishing_rod', baseGateSave) ||
    !isRelicUnlocked('tackle_box', baseGateSave) ||
    !isWeaponUnlocked('jackhammer', baseGateSave) ||
    !isRelicUnlocked('hard_hat', baseGateSave)
  ) {
    throw new Error('Angler/Construction exclusive weapons or relics did not unlock after class unlock!');
  }
  if (!STUDENT_CLASSES.angler.unlockRequirement || !STUDENT_CLASSES.construction.unlockRequirement) {
    throw new Error('Expected unlockRequirement on Angler and Construction Worker classes!');
  }
  if (!unlockedAll.unlockedClasses.includes('angler') || !unlockedAll.unlockedClasses.includes('construction')) {
    throw new Error('unlockEverythingSave did not unlock angler and construction classes!');
  }
  for (const fm of funModes) {
    for (const ms of FUN_MODE_MILESTONES[fm]) {
      if (ms.kind === 'gear' && !unlockedAll.ownedGear.includes(ms.gearId)) {
        throw new Error(`unlockEverythingSave missing fun milestone gear ${ms.gearId}!`);
      }
      if (ms.kind === 'class' && !unlockedAll.unlockedClasses.includes(ms.classId)) {
        throw new Error(`unlockEverythingSave missing fun milestone class ${ms.classId}!`);
      }
    }
  }

  // Għal pjaċir Boss Waves scaling checks (giant fish + taller buildings)
  if (FUN_BOSS_WAVE_INTERVAL_SEC <= 0 || FUN_BOSS_WAVE_DURATION_SEC <= 0) {
    throw new Error('Expected positive FUN_BOSS_WAVE timing constants!');
  }
  const fishBossW1 = getFunBossWaveSpec('ghal_pjacir_fish', 1);
  const fishBossW2 = getFunBossWaveSpec('ghal_pjacir_fish', 2);
  const fishBossW3 = getFunBossWaveSpec('ghal_pjacir_fish', 3);
  const fishBossW5 = getFunBossWaveSpec('ghal_pjacir_fish', 5);
  if (
    fishBossW1.fishScale < 2.2 ||
    !(fishBossW1.fishScale < fishBossW2.fishScale && fishBossW2.fishScale < fishBossW3.fishScale && fishBossW3.fishScale < fishBossW5.fishScale) ||
    fishBossW5.spawnInterval < 0.5 ||
    fishBossW5.spawnInterval >= fishBossW1.spawnInterval
  ) {
    throw new Error(`Fish boss wave scaling invalid: ${JSON.stringify([fishBossW1, fishBossW2, fishBossW3, fishBossW5])}`);
  }
  const bldBossW1 = getFunBossWaveSpec('ghal_pjacir_buildings', 1);
  const bldBossW2 = getFunBossWaveSpec('ghal_pjacir_buildings', 2);
  const bldBossW3 = getFunBossWaveSpec('ghal_pjacir_buildings', 3);
  const bldBossW5 = getFunBossWaveSpec('ghal_pjacir_buildings', 5);
  if (
    bldBossW1.floors < 8 ||
    !(bldBossW1.floors < bldBossW2.floors && bldBossW2.floors < bldBossW3.floors && bldBossW3.floors < bldBossW5.floors) ||
    bldBossW5.warnDur < 0.7 ||
    bldBossW5.spawnInterval >= bldBossW1.spawnInterval
  ) {
    throw new Error(`Building boss wave scaling invalid: ${JSON.stringify([bldBossW1, bldBossW2, bldBossW3, bldBossW5])}`);
  }
  console.log('Għal pjaċir & new class regression checks passed!');

  // Detailed-Models 224-asset catalog & useNewModels toggle persistence checks
  const modelEntries = Object.values(DETAILED_MODELS);
  if (modelEntries.length !== 224) {
    throw new Error(`Expected 224 entries in DETAILED_MODELS, got ${modelEntries.length}`);
  }
  for (const spec of modelEntries) {
    const relPath = spec.url.replace(/^\.\//, '');
    const fullPath = path.resolve('public', relPath);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Missing extracted detailed GLB on disk for ${spec.key}: ${fullPath}`);
    }
  }
  for (const wId of Object.keys(WEAPONS)) {
    if (!DETAILED_MODELS[wId]) throw new Error(`Missing detailed model for weapon ${wId}`);
  }
  for (const rId of Object.keys(RELICS)) {
    if (!DETAILED_MODELS[rId]) throw new Error(`Missing detailed model for relic ${rId}`);
  }
  for (const eId of Object.keys(EVOLUTIONS)) {
    if (!DETAILED_MODELS[eId]) throw new Error(`Missing detailed model for evolution ${eId}`);
  }
  for (const gId of Object.keys(GEAR_CATALOG)) {
    if (!DETAILED_MODELS[gId]) throw new Error(`Missing detailed model for gear ${gId}`);
  }
  for (const tId of Object.keys(SCRATCH_TICKETS)) {
    if (!DETAILED_MODELS[tId]) throw new Error(`Missing detailed model for ticket ${tId}`);
  }
  for (const tier of SUPER5_ENTRY_TIERS) {
    if (!DETAILED_MODELS[tier.id]) throw new Error(`Missing detailed model for Super 5 tier ${tier.id}`);
  }
  for (const deal of OZ_SOFRA_DEALS) {
    if (!DETAILED_MODELS[deal.id]) throw new Error(`Missing detailed model for Oz Sofra meal ${deal.id}`);
  }
  for (const deal of CURSED_DEALS) {
    if (!DETAILED_MODELS[deal.id]) throw new Error(`Missing detailed model for Cursed deal ${deal.id}`);
  }
  for (const modId of Object.keys(TAL_LINJA_MODS)) {
    if (!DETAILED_MODELS[modId]) throw new Error(`Missing detailed model for Tal-Linja mod ${modId}`);
  }
  for (const metaId of Object.keys(META_UPGRADES)) {
    if (!DETAILED_MODELS[metaId]) throw new Error(`Missing detailed model for Meta upgrade ${metaId}`);
  }
  for (const pk of PICKUP_MODEL_KEYS) {
    if (!DETAILED_MODELS[pk]) throw new Error(`Missing detailed model for pickup ${pk}`);
  }
  const qualities = ['standard', 'fresh', 'artisan'] as const;
  for (const ingId of Object.keys(INGREDIENTS)) {
    for (const q of qualities) {
      const mk = getDetailedModelKey(ingId, q);
      if (!mk || !DETAILED_MODELS[mk]) throw new Error(`Missing detailed model for ingredient ${ingId} (${q})`);
    }
  }
  for (const dishId of Object.keys(DISH_RECIPES)) {
    for (const q of qualities) {
      const mk = getDetailedModelKey(dishId, q);
      if (!mk || !DETAILED_MODELS[mk]) throw new Error(`Missing detailed model for dish ${dishId} (${q})`);
    }
  }
  const defaultModelsSave = createDefaultSave();
  if (defaultModelsSave.useNewModels !== true) {
    throw new Error('Expected createDefaultSave().useNewModels to default to true');
  }
  defaultModelsSave.useNewModels = false;
  saveProgress(defaultModelsSave);
  if (loadSave().useNewModels !== false) {
    throw new Error('Expected useNewModels=false to persist across saveProgress/loadSave');
  }
  console.log('Detailed 224-model catalog, disk GLBs, and toggle persistence checks passed!');
}
