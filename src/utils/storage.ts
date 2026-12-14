import type {
  BeggarType,
  ClassCustomisation,
  ClassId,
  ClassMasteryEntry,
  CursedDealId,
  DailyChallengeRecord,
  EndlessEscalationId,
  EvolutionId,
  GameModeId,
  IngredientQuality,
  LifetimeStats,
  MapId,
  MetaUpgradeId,
  MutatorId,
  OzSofraDealId,
  QuestPeriodBucket,
  QuestsSaveState,
  RelicId,
  RunCheckpoint,
  SaveData,
  ScratchCardInstance,
  ScratchTileOutcome,
  Super5Entry,
  Super5State,
  TalLinjaModId,
  WeaponId,
} from '../types';
import { DIFFICULTIES, GAME_MODES, META_UPGRADES } from '../data/config';
import { MAP_ORDER } from '../data/maps';
import { BEGGARS } from '../data/beggars';
import { EVOLUTIONS, RELICS, WEAPONS } from '../data/upgrades';
import { createDefaultQuestsState, getPeriodKeys } from '../game/QuestSystem';
import {
  CURSED_DEALS,
  ENDLESS_ESCALATIONS,
  getMasteryLevel,
  OZ_SOFRA_DEALS,
  RUN_MUTATORS,
  TAL_LINJA_MODS,
} from '../data/roguelike';
import {
  GEAR_CATALOG,
  INGREDIENTS,
  SCRATCH_TICKETS,
  createDefaultClassCustomisation,
  makeInventoryKey,
} from '../data/items';

const STORAGE_KEY = 'ghandek_ewro_save_v1';
const NICK_STORAGE_KEY = 'ghandek_ewro_nick';
const STARTER_CLASSES: ClassId[] = ['sports', 'engineering', 'ict'];
const VALID_MAPS: MapId[] = [...MAP_ORDER];
const ALL_CLASS_IDS: ClassId[] = [
  'sports',
  'engineering',
  'ict',
  'agriculture',
  'science',
  'art',
  'maritime',
  'business',
  'health',
  'angler',
  'construction',
];

function getMetaMaxRank(id: MetaUpgradeId): number {
  return (META_UPGRADES as Record<string, { maxRank: number }>)[id]?.maxRank ?? 5;
}

export function createDefaultSuper5State(): Super5State {
  return {
    entries: [],
    history: [],
    drawsCompleted: 0,
    skipAnimation: false,
    consecutiveLosses: 0,
    streakSpent: 0,
  };
}

export function createDefaultLifetimeStats(): LifetimeStats {
  return {
    totalKills: 0,
    totalBossKills: 0,
    totalDamageDealt: 0,
    totalDamageTaken: 0,
    totalTimePlayedSec: 0,
    longestRunSec: 0,
    highestRunDamage: 0,
    bestAvgDps: 0,
    highestLevel: 1,
    bestEndlessWave: 0,
    totalEurosCollected: 0,
    totalStipendjuEarned: 0,
    totalPickupsCollected: 0,
    pickupsByKind: {},
    weaponDamageTotals: {},
    classPlayCounts: {},
    mapPlayCounts: {},
  };
}

export function createDefaultSave(): SaveData {
  return {
    stipendju: 25,
    unlockedClasses: [...STARTER_CLASSES],
    metaUpgrades: {
      max_hp: 0,
      move_speed: 0,
      damage: 0,
      attack_speed: 0,
      area_size: 0,
      armor: 0,
      hp_regen: 0,
      pickup_radius: 0,
      xp_gain: 0,
      weapon_slots: 0,
      accessory_slots: 0,
      rerolls: 0,
      banishes: 0,
      revival: 0,
      last_chance: 0,
      extra_life: 0,
      crowd_curse: 0,
      starting_euro: 0,
      stipendju_bonus: 0,
      luck: 0,
      extra_max_level: 0,
      rarity_luck: 0,
      powerup_freq: 0,
    },
    discoveredBeggars: [],
    discoveredWeapons: [],
    discoveredRelics: [],
    discoveredEvolutions: [],
    runHistory: [],
    bestScore: 0,
    totalRuns: 0,
    totalVictories: 0,
    lifetimeStats: createDefaultLifetimeStats(),
    muted: false,
    autoFire: true,
    autoAim: false,
    runInBackground: false,
    autoPickUpgrades: false,
    gameSpeed: 1,
    effectOpacity: 1,
    nightMode: false,
    useNewModels: true,
    selectedMap: 'valletta',
    unlockedMaps: ['valletta'],
    swapTouchControls: false,
    inventory: {},
    ownedGear: [],
    scratchCards: [],
    super5: createDefaultSuper5State(),
    classCustomisation: {},
    selectedPreRunDish: null,
    defeatedBosses: [],
    activeCheckpoint: null,
    quests: createDefaultQuestsState(),
    activeMutators: [],
    unlockedCardMods: [],
    equippedCardMods: [],
    classMastery: {},
    unlockedAchievements: [],
    claimedAchievements: [],
    dailyBest: null,
    fishStormsSurvived: 0,
    ozSofraDealsTaken: 0,
    elitesKilled: 0,
    bossChestsOpened: 0,
    maxKillStreak: 0,
    nightVictories: 0,
    gambleWins: 0,
  };
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function sanitizeInventory(raw: unknown): Record<string, number> {
  if (!isPlainRecord(raw)) return {};
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof k === 'string' && k.length > 0 && typeof v === 'number' && Number.isFinite(v)) {
      const qty = Math.floor(v);
      if (qty > 0) result[k] = qty;
    }
  }
  return result;
}

function sanitizeStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string' && item.length > 0) {
      seen.add(item);
    }
  }
  return Array.from(seen);
}

function sanitizeQuality(raw: unknown): IngredientQuality {
  return raw === 'fresh' || raw === 'artisan' ? raw : 'standard';
}

function sanitizeScratchCards(raw: unknown): ScratchCardInstance[] {
  if (!Array.isArray(raw)) return [];
  const cards: ScratchCardInstance[] = [];
  for (const item of raw) {
    if (!isPlainRecord(item)) continue;
    if (
      typeof item.instanceId !== 'string' ||
      typeof item.ticketId !== 'string' ||
      (item.outcomeKind !== 'loss' &&
        item.outcomeKind !== 'breakeven' &&
        item.outcomeKind !== 'profit' &&
        item.outcomeKind !== 'jackpot') ||
      !Array.isArray(item.tiles)
    ) {
      continue;
    }
    const tiles: ScratchTileOutcome[] = item.tiles
      .filter(isPlainRecord)
      .map((t) => ({
        label: typeof t.label === 'string' ? t.label : 'Symbol',
        icon: typeof t.icon === 'string' ? t.icon : '',
        value: typeof t.value === 'number' && Number.isFinite(t.value) ? t.value : 0,
        matched: Boolean(t.matched),
      }));
    cards.push({
      instanceId: item.instanceId,
      ticketId: item.ticketId,
      purchasedAt: typeof item.purchasedAt === 'number' && Number.isFinite(item.purchasedAt) ? item.purchasedAt : Date.now(),
      pricePaid: typeof item.pricePaid === 'number' && Number.isFinite(item.pricePaid) ? Math.max(0, item.pricePaid) : 0,
      outcomeKind: item.outcomeKind,
      prizeStipendju:
        typeof item.prizeStipendju === 'number' && Number.isFinite(item.prizeStipendju)
          ? Math.max(0, Math.floor(item.prizeStipendju))
          : 0,
      prizeItemId: typeof item.prizeItemId === 'string' ? item.prizeItemId : undefined,
      tiles,
      scratched: Boolean(item.scratched),
      claimed: Boolean(item.claimed),
    });
  }
  if (cards.length > 65) {
    // Prune oldest claimed cards first so held unscratched cards are preserved
    const kept: ScratchCardInstance[] = [];
    let toRemove = cards.length - 65;
    for (const c of cards) {
      if (toRemove > 0 && c.claimed) {
        toRemove--;
        continue;
      }
      kept.push(c);
    }
    return kept.slice(-65);
  }
  return cards;
}

function sanitizeSuper5Entry(raw: unknown): Super5Entry | null {
  if (!isPlainRecord(raw)) return null;
  if (typeof raw.entryId !== 'string' || !Array.isArray(raw.numbers)) return null;
  const numbers = raw.numbers.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 99);
  if (numbers.length !== 5 || new Set(numbers).size !== 5) return null;
  return {
    entryId: raw.entryId,
    numbers,
    cost: typeof raw.cost === 'number' && Number.isFinite(raw.cost) ? Math.max(0, raw.cost) : 450,
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
    eligibleAfterRunCount:
      typeof raw.eligibleAfterRunCount === 'number' && Number.isFinite(raw.eligibleAfterRunCount)
        ? Math.max(0, Math.floor(raw.eligibleAfterRunCount))
        : 0,
    drawn: Boolean(raw.drawn),
    drawnNumbers: Array.isArray(raw.drawnNumbers)
      ? raw.drawnNumbers.filter((n): n is number => typeof n === 'number' && Number.isInteger(n))
      : undefined,
    matches: typeof raw.matches === 'number' && Number.isFinite(raw.matches) ? raw.matches : undefined,
    payoutStipendju:
      typeof raw.payoutStipendju === 'number' && Number.isFinite(raw.payoutStipendju) ? raw.payoutStipendju : undefined,
    prizeItemId: typeof raw.prizeItemId === 'string' ? raw.prizeItemId : undefined,
    claimed: Boolean(raw.claimed),
  };
}

function sanitizeSuper5State(raw: unknown): Super5State {
  const defaults = createDefaultSuper5State();
  if (!isPlainRecord(raw)) return defaults;
  const entries = Array.isArray(raw.entries)
    ? raw.entries.map(sanitizeSuper5Entry).filter((e): e is Super5Entry => e !== null)
    : [];
  const history = Array.isArray(raw.history)
    ? raw.history.map(sanitizeSuper5Entry).filter((e): e is Super5Entry => e !== null).slice(0, 20)
    : [];
  return {
    entries,
    history,
    drawsCompleted:
      typeof raw.drawsCompleted === 'number' && Number.isFinite(raw.drawsCompleted)
        ? Math.max(0, Math.floor(raw.drawsCompleted))
        : 0,
    skipAnimation: typeof raw.skipAnimation === 'boolean' ? raw.skipAnimation : false,
    consecutiveLosses:
      typeof raw.consecutiveLosses === 'number' && Number.isFinite(raw.consecutiveLosses)
        ? Math.max(0, Math.floor(raw.consecutiveLosses))
        : 0,
    streakSpent:
      typeof raw.streakSpent === 'number' && Number.isFinite(raw.streakSpent) ? Math.max(0, raw.streakSpent) : 0,
  };
}

function sanitizeClassCustomisation(raw: unknown): Partial<Record<ClassId, ClassCustomisation>> {
  if (!isPlainRecord(raw)) return {};
  const result: Partial<Record<ClassId, ClassCustomisation>> = {};
  for (const classId of ALL_CLASS_IDS) {
    const entry = raw[classId];
    if (!isPlainRecord(entry)) continue;
    const base = createDefaultClassCustomisation(classId);
    const statEq: ClassCustomisation['statEquipment'] = {};
    if (isPlainRecord(entry.statEquipment)) {
      for (const [slot, gearId] of Object.entries(entry.statEquipment)) {
        if (typeof gearId === 'string' && gearId.length > 0) {
          const gear = GEAR_CATALOG[gearId];
          if (gear && gear.slot === slot) {
            statEq[slot as keyof ClassCustomisation['statEquipment']] = gearId;
          }
        }
      }
    }
    const cosEq: ClassCustomisation['cosmeticEquipment'] = {};
    if (isPlainRecord(entry.cosmeticEquipment)) {
      for (const [slot, gearId] of Object.entries(entry.cosmeticEquipment)) {
        if (typeof gearId === 'string' && gearId.length > 0) {
          const gear = GEAR_CATALOG[gearId];
          if (gear && gear.slot === slot) {
            cosEq[slot as keyof ClassCustomisation['cosmeticEquipment']] = gearId;
          }
        }
      }
    }
    result[classId] = {
      gender: entry.gender === 'female' ? 'female' : entry.gender === 'male' ? 'male' : undefined,
      hairStyle: typeof entry.hairStyle === 'string' ? (entry.hairStyle as ClassCustomisation['hairStyle']) : base.hairStyle,
      hairColor: typeof entry.hairColor === 'number' && Number.isFinite(entry.hairColor) ? entry.hairColor : base.hairColor,
      skinTone: typeof entry.skinTone === 'number' && Number.isFinite(entry.skinTone) ? entry.skinTone : base.skinTone,
      faceStyle: typeof entry.faceStyle === 'string' ? (entry.faceStyle as ClassCustomisation['faceStyle']) : base.faceStyle,
      facialHair: typeof entry.facialHair === 'string' ? (entry.facialHair as ClassCustomisation['facialHair']) : base.facialHair,
      statEquipment: statEq,
      cosmeticEquipment: cosEq,
    };
  }
  return result;
}

function sanitizeSelectedPreRunDish(raw: unknown): SaveData['selectedPreRunDish'] {
  if (!isPlainRecord(raw) || typeof raw.dishId !== 'string' || raw.dishId.length === 0) return null;
  return {
    dishId: raw.dishId,
    quality: sanitizeQuality(raw.quality),
  };
}

function sanitizeCheckpoint(raw: unknown): RunCheckpoint | null {
  if (!isPlainRecord(raw)) return null;
  if (
    typeof raw.checkpointId !== 'string' ||
    typeof raw.mapId !== 'string' ||
    !VALID_MAPS.includes(raw.mapId as MapId) ||
    typeof raw.difficulty !== 'string' ||
    !(raw.difficulty in DIFFICULTIES) ||
    typeof raw.classId !== 'string' ||
    !ALL_CLASS_IDS.includes(raw.classId as ClassId) ||
    !Array.isArray(raw.weapons) ||
    !Array.isArray(raw.relics)
  ) {
    return null;
  }
  const weapons = raw.weapons
    .filter(isPlainRecord)
    .filter((w) => typeof w.id === 'string' && w.id in WEAPONS)
    .map((w) => ({
      id: w.id as WeaponId,
      level: typeof w.level === 'number' && Number.isFinite(w.level) ? Math.max(1, Math.floor(w.level)) : 1,
      rarityMult: typeof w.rarityMult === 'number' && Number.isFinite(w.rarityMult) ? Math.max(0.5, w.rarityMult) : 1,
    }));
  const relics = raw.relics
    .filter(isPlainRecord)
    .filter((r) => typeof r.id === 'string' && r.id in RELICS)
    .map((r) => ({
      id: r.id as RelicId,
      level: typeof r.level === 'number' && Number.isFinite(r.level) ? Math.max(1, Math.floor(r.level)) : 1,
      rarityMult: typeof r.rarityMult === 'number' && Number.isFinite(r.rarityMult) ? Math.max(0.5, r.rarityMult) : 1,
    }));
  const gameMode: GameModeId | undefined =
    typeof raw.gameMode === 'string' && raw.gameMode in GAME_MODES
      ? (raw.gameMode as GameModeId)
      : raw.endlessMode
        ? 'endless'
        : undefined;
  const ozIds = new Set(OZ_SOFRA_DEALS.map((d) => d.id));
  const cursedIds = new Set(CURSED_DEALS.map((d) => d.id));
  const escIds = new Set(ENDLESS_ESCALATIONS.map((e) => e.id));
  return {
    checkpointId: raw.checkpointId,
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
    seed: typeof raw.seed === 'string' && raw.seed.trim().length > 0 ? raw.seed.trim() : undefined,
    mapId: raw.mapId as MapId,
    gameMode,
    endlessMode: Boolean(raw.endlessMode || gameMode === 'endless'),
    endlessWave: typeof raw.endlessWave === 'number' && Number.isFinite(raw.endlessWave) ? Math.max(0, Math.floor(raw.endlessWave)) : 0,
    isDailyChallenge: Boolean(raw.isDailyChallenge),
    dailyDateKey: typeof raw.dailyDateKey === 'string' ? raw.dailyDateKey : undefined,
    mutators: Array.isArray(raw.mutators)
      ? (raw.mutators.filter((m): m is MutatorId => typeof m === 'string' && m in RUN_MUTATORS) as MutatorId[])
      : undefined,
    zoneIndex: typeof raw.zoneIndex === 'number' && Number.isFinite(raw.zoneIndex) ? Math.max(0, Math.min(2, Math.floor(raw.zoneIndex))) : 0,
    waveNumber: typeof raw.waveNumber === 'number' && Number.isFinite(raw.waveNumber) ? Math.max(1, Math.floor(raw.waveNumber)) : 1,
    bossKills: typeof raw.bossKills === 'number' && Number.isFinite(raw.bossKills) ? Math.max(0, Math.floor(raw.bossKills)) : 0,
    ozSofraDeals: Array.isArray(raw.ozSofraDeals)
      ? (raw.ozSofraDeals.filter((d): d is OzSofraDealId => typeof d === 'string' && ozIds.has(d as OzSofraDealId)) as OzSofraDealId[])
      : undefined,
    cursedDeals: Array.isArray(raw.cursedDeals)
      ? (raw.cursedDeals.filter((d): d is CursedDealId => typeof d === 'string' && cursedIds.has(d as CursedDealId)) as CursedDealId[])
      : undefined,
    endlessEscalations: Array.isArray(raw.endlessEscalations)
      ? (raw.endlessEscalations.filter((e): e is EndlessEscalationId => typeof e === 'string' && escIds.has(e as EndlessEscalationId)) as EndlessEscalationId[])
      : undefined,
    nextBossScheduleIdx:
      typeof raw.nextBossScheduleIdx === 'number' && Number.isFinite(raw.nextBossScheduleIdx)
        ? Math.max(0, Math.floor(raw.nextBossScheduleIdx))
        : undefined,
    bossTimeShiftSec:
      typeof raw.bossTimeShiftSec === 'number' && Number.isFinite(raw.bossTimeShiftSec)
        ? Math.max(0, raw.bossTimeShiftSec)
        : undefined,
    nextEndlessBossAt:
      typeof raw.nextEndlessBossAt === 'number' && Number.isFinite(raw.nextEndlessBossAt)
        ? Math.max(0, raw.nextEndlessBossAt)
        : undefined,
    nextEscalationAt:
      typeof raw.nextEscalationAt === 'number' && Number.isFinite(raw.nextEscalationAt)
        ? Math.max(0, raw.nextEscalationAt)
        : undefined,
    lastEndlessAnnouncementMin:
      typeof raw.lastEndlessAnnouncementMin === 'number' && Number.isFinite(raw.lastEndlessAnnouncementMin)
        ? Math.max(0, Math.floor(raw.lastEndlessAnnouncementMin))
        : undefined,
    extractionUnlocked: Boolean(raw.extractionUnlocked),
    pendingExtractionBus: Boolean(raw.pendingExtractionBus),
    activeBosses: Array.isArray(raw.activeBosses)
      ? raw.activeBosses
          .filter(isPlainRecord)
          .filter((b) => typeof b.type === 'string' && b.type in BEGGARS && BEGGARS[b.type as BeggarType].isBoss)
          .map((b) => ({
            type: b.type as BeggarType,
            hp: typeof b.hp === 'number' && Number.isFinite(b.hp) ? Math.max(1, Math.round(b.hp)) : BEGGARS[b.type as BeggarType].maxHp,
            maxHp: typeof b.maxHp === 'number' && Number.isFinite(b.maxHp) ? Math.max(1, Math.round(b.maxHp)) : undefined,
            x: typeof b.x === 'number' && Number.isFinite(b.x) ? b.x : undefined,
            z: typeof b.z === 'number' && Number.isFinite(b.z) ? b.z : undefined,
          }))
      : undefined,
    activeBossOpensZone: Boolean(raw.activeBossOpensZone),
    zoneTransitionPending: Boolean(raw.zoneTransitionPending),
    pendingLevelUps:
      typeof raw.pendingLevelUps === 'number' && Number.isFinite(raw.pendingLevelUps)
        ? Math.max(0, Math.floor(raw.pendingLevelUps))
        : 0,
    revivalsLeft:
      typeof raw.revivalsLeft === 'number' && Number.isFinite(raw.revivalsLeft)
        ? Math.max(0, Math.floor(raw.revivalsLeft))
        : undefined,
    lastChanceLeft:
      typeof raw.lastChanceLeft === 'number' && Number.isFinite(raw.lastChanceLeft)
        ? Math.max(0, Math.floor(raw.lastChanceLeft))
        : undefined,
    extraLivesLeft:
      typeof raw.extraLivesLeft === 'number' && Number.isFinite(raw.extraLivesLeft)
        ? Math.max(0, Math.floor(raw.extraLivesLeft))
        : undefined,
    extraLifeUsed: Boolean(raw.extraLifeUsed),
    tempArmorBonus:
      typeof raw.tempArmorBonus === 'number' && Number.isFinite(raw.tempArmorBonus)
        ? Math.max(0, raw.tempArmorBonus)
        : 0,
    tempDamageReduction:
      typeof raw.tempDamageReduction === 'number' && Number.isFinite(raw.tempDamageReduction)
        ? Math.max(0, Math.min(0.55, raw.tempDamageReduction))
        : 0,
    tempHpRegenBonus:
      typeof raw.tempHpRegenBonus === 'number' && Number.isFinite(raw.tempHpRegenBonus)
        ? Math.max(0, raw.tempHpRegenBonus)
        : 0,
    tempDashCdrBonus:
      typeof raw.tempDashCdrBonus === 'number' && Number.isFinite(raw.tempDashCdrBonus)
        ? Math.max(0, Math.min(0.55, raw.tempDashCdrBonus))
        : 0,
    tempSpeedBonus:
      typeof raw.tempSpeedBonus === 'number' && Number.isFinite(raw.tempSpeedBonus)
        ? Math.max(0, raw.tempSpeedBonus)
        : 0,
    tempMaxHpBonus:
      typeof raw.tempMaxHpBonus === 'number' && Number.isFinite(raw.tempMaxHpBonus)
        ? Math.max(0, Math.floor(raw.tempMaxHpBonus))
        : 0,
    roseBlessings:
      typeof raw.roseBlessings === 'number' && Number.isFinite(raw.roseBlessings)
        ? Math.max(0, Math.floor(raw.roseBlessings))
        : undefined,
    bankedSummary: isPlainRecord(raw.bankedSummary)
      ? {
          kills: typeof raw.bankedSummary.kills === 'number' && Number.isFinite(raw.bankedSummary.kills) ? Math.max(0, Math.floor(raw.bankedSummary.kills)) : 0,
          bossKills: typeof raw.bankedSummary.bossKills === 'number' && Number.isFinite(raw.bankedSummary.bossKills) ? Math.max(0, Math.floor(raw.bankedSummary.bossKills)) : 0,
          score: typeof raw.bankedSummary.score === 'number' && Number.isFinite(raw.bankedSummary.score) ? Math.max(0, Math.floor(raw.bankedSummary.score)) : 0,
          durationSec: typeof raw.bankedSummary.durationSec === 'number' && Number.isFinite(raw.bankedSummary.durationSec) ? Math.max(0, raw.bankedSummary.durationSec) : 0,
          damageDealt: typeof raw.bankedSummary.damageDealt === 'number' && Number.isFinite(raw.bankedSummary.damageDealt) ? Math.max(0, raw.bankedSummary.damageDealt) : 0,
          damageTaken: typeof raw.bankedSummary.damageTaken === 'number' && Number.isFinite(raw.bankedSummary.damageTaken) ? Math.max(0, raw.bankedSummary.damageTaken) : 0,
          coinsPicked: typeof raw.bankedSummary.coinsPicked === 'number' && Number.isFinite(raw.bankedSummary.coinsPicked) ? Math.max(0, Math.floor(raw.bankedSummary.coinsPicked)) : 0,
          stipendjuEarned:
            typeof raw.bankedSummary.stipendjuEarned === 'number' && Number.isFinite(raw.bankedSummary.stipendjuEarned)
              ? Math.max(0, Math.floor(raw.bankedSummary.stipendjuEarned))
              : 0,
          super5Progressed: Boolean(raw.bankedSummary.super5Progressed),
        }
      : undefined,
    difficulty: raw.difficulty as RunCheckpoint['difficulty'],
    classId: raw.classId as ClassId,
    nightMode: Boolean(raw.nightMode),
    elapsedSec: typeof raw.elapsedSec === 'number' && Number.isFinite(raw.elapsedSec) ? Math.max(0, raw.elapsedSec) : 0,
    level: typeof raw.level === 'number' && Number.isFinite(raw.level) ? Math.max(1, Math.floor(raw.level)) : 1,
    xp: typeof raw.xp === 'number' && Number.isFinite(raw.xp) ? Math.max(0, raw.xp) : 0,
    euros: typeof raw.euros === 'number' && Number.isFinite(raw.euros) ? Math.max(0, raw.euros) : 0,
    kills: typeof raw.kills === 'number' && Number.isFinite(raw.kills) ? Math.max(0, Math.floor(raw.kills)) : 0,
    score: typeof raw.score === 'number' && Number.isFinite(raw.score) ? Math.max(0, Math.floor(raw.score)) : 0,
    hp: typeof raw.hp === 'number' && Number.isFinite(raw.hp) ? Math.max(1, raw.hp) : 100,
    weapons,
    relics,
    evolutions: Array.isArray(raw.evolutions)
      ? (raw.evolutions.filter((e): e is EvolutionId => typeof e === 'string' && e in EVOLUTIONS) as EvolutionId[])
      : [],
    activeDishId: typeof raw.activeDishId === 'string' ? raw.activeDishId : undefined,
    activeDishQuality: raw.activeDishQuality ? sanitizeQuality(raw.activeDishQuality) : undefined,
    consumed: Boolean(raw.consumed),
  };
}

function sanitizeQuestBucket(raw: unknown, expectedPeriodKey: string): QuestPeriodBucket {
  if (!isPlainRecord(raw) || raw.periodKey !== expectedPeriodKey) {
    return { periodKey: expectedPeriodKey, progress: {}, claimedIds: [] };
  }
  const progress: Record<string, number> = {};
  if (isPlainRecord(raw.progress)) {
    for (const [k, v] of Object.entries(raw.progress)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        progress[k] = Math.floor(v);
      }
    }
  }
  const claimedIds = Array.isArray(raw.claimedIds)
    ? raw.claimedIds.filter((id): id is string => typeof id === 'string')
    : [];
  return { periodKey: expectedPeriodKey, progress, claimedIds };
}

function sanitizeQuestsState(raw: unknown): QuestsSaveState {
  const keys = getPeriodKeys();
  const defaults = createDefaultQuestsState();
  if (!isPlainRecord(raw)) return defaults;
  return {
    daily: sanitizeQuestBucket(raw.daily, keys.daily),
    weekly: sanitizeQuestBucket(raw.weekly, keys.weekly),
    monthly: sanitizeQuestBucket(raw.monthly, keys.monthly),
    totalCompleted:
      typeof raw.totalCompleted === 'number' && Number.isFinite(raw.totalCompleted)
        ? Math.max(0, Math.floor(raw.totalCompleted))
        : 0,
    claimedMilestones: Array.isArray(raw.claimedMilestones)
      ? Array.from(
          new Set(
            raw.claimedMilestones.filter(
              (n): n is number => typeof n === 'number' && Number.isInteger(n) && n > 0
            )
          )
        )
      : [],
  };
}

export function loadSave(): SaveData {
  const defaults = createDefaultSave();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const metaUpgrades = { ...defaults.metaUpgrades };
    if (parsed.metaUpgrades) {
      for (const k of Object.keys(metaUpgrades) as MetaUpgradeId[]) {
        const val = parsed.metaUpgrades[k];
        if (typeof val === 'number' && Number.isFinite(val)) {
          metaUpgrades[k] = Math.max(0, Math.min(getMetaMaxRank(k), Math.floor(val)));
        }
      }
    }
    const unlockedSet = new Set<ClassId>(STARTER_CLASSES);
    if (Array.isArray(parsed.unlockedClasses)) {
      for (const c of parsed.unlockedClasses) {
        if (typeof c === 'string' && ALL_CLASS_IDS.includes(c as ClassId)) {
          unlockedSet.add(c as ClassId);
        }
      }
    }
    const rawSpeed = parsed.gameSpeed;
    const gameSpeed: 1 | 2 | 3 | 4 | 5 =
      rawSpeed === 2 || rawSpeed === 3 || rawSpeed === 4 || rawSpeed === 5 ? rawSpeed : 1;
    const effectOpacity =
      typeof parsed.effectOpacity === 'number' && Number.isFinite(parsed.effectOpacity)
        ? Math.max(0, Math.min(1, parsed.effectOpacity))
        : 1;
    const selectedMap =
      typeof parsed.selectedMap === 'string' && VALID_MAPS.includes(parsed.selectedMap as MapId)
        ? (parsed.selectedMap as SaveData['selectedMap'])
        : 'valletta';
    const baseStats = createDefaultLifetimeStats();
    const rawStats = parsed.lifetimeStats;
    const lifetimeStats: LifetimeStats = rawStats
      ? {
          ...baseStats,
          ...rawStats,
          pickupsByKind: { ...(rawStats.pickupsByKind ?? {}) },
          weaponDamageTotals: { ...(rawStats.weaponDamageTotals ?? {}) },
          classPlayCounts: { ...(rawStats.classPlayCounts ?? {}) },
          mapPlayCounts: { ...(rawStats.mapPlayCounts ?? {}) },
        }
      : baseStats;
    const history = Array.isArray(parsed.runHistory)
      ? parsed.runHistory
          .filter(isPlainRecord)
          .filter((r) => typeof r.dateIso === 'string' && typeof r.classId === 'string')
          .slice(0, 15) as unknown as SaveData['runHistory']
      : defaults.runHistory;
    if (!rawStats && history.length > 0) {
      for (const r of history) {
        lifetimeStats.totalKills += r.kills ?? 0;
        lifetimeStats.totalTimePlayedSec += r.durationSec ?? 0;
        lifetimeStats.longestRunSec = Math.max(lifetimeStats.longestRunSec, r.durationSec ?? 0);
        lifetimeStats.totalStipendjuEarned += r.stipendjuEarned ?? 0;
        lifetimeStats.bestEndlessWave = Math.max(lifetimeStats.bestEndlessWave, r.endlessWave ?? 0);
        if (r.classId) {
          lifetimeStats.classPlayCounts[r.classId] = (lifetimeStats.classPlayCounts[r.classId] ?? 0) + 1;
        }
        if (r.mapId) {
          lifetimeStats.mapPlayCounts[r.mapId] = (lifetimeStats.mapPlayCounts[r.mapId] ?? 0) + 1;
        }
      }
    }
    return {
      ...defaults,
      ...parsed,
      stipendju:
        typeof parsed.stipendju === 'number' && Number.isFinite(parsed.stipendju)
          ? Math.max(0, Math.floor(parsed.stipendju))
          : defaults.stipendju,
      gameSpeed,
      effectOpacity,
      nightMode: typeof parsed.nightMode === 'boolean' ? parsed.nightMode : false,
      useNewModels: typeof parsed.useNewModels === 'boolean' ? parsed.useNewModels : defaults.useNewModels,
      selectedMap,
      autoPickUpgrades: typeof parsed.autoPickUpgrades === 'boolean' ? parsed.autoPickUpgrades : defaults.autoPickUpgrades,
      unlockedMaps: (() => {
        const set = new Set<MapId>(['valletta']);
        if (Array.isArray(parsed.unlockedMaps)) {
          for (const m of parsed.unlockedMaps) {
            if (typeof m === 'string' && MAP_ORDER.includes(m as MapId)) {
              set.add(m as MapId);
            }
          }
        }
        return Array.from(set);
      })(),
      swapTouchControls: Boolean(parsed.swapTouchControls),
      unlockedClasses: Array.from(unlockedSet),
      metaUpgrades,
      lifetimeStats,
      discoveredBeggars: Array.isArray(parsed.discoveredBeggars)
        ? (sanitizeStringList(parsed.discoveredBeggars).filter((b) => b in BEGGARS) as BeggarType[])
        : defaults.discoveredBeggars,
      discoveredWeapons: Array.isArray(parsed.discoveredWeapons)
        ? (sanitizeStringList(parsed.discoveredWeapons).filter((w) => w in WEAPONS) as WeaponId[])
        : defaults.discoveredWeapons,
      discoveredRelics: Array.isArray(parsed.discoveredRelics)
        ? (sanitizeStringList(parsed.discoveredRelics).filter((r) => r in RELICS) as RelicId[])
        : defaults.discoveredRelics,
      discoveredEvolutions: Array.isArray(parsed.discoveredEvolutions)
        ? (sanitizeStringList(parsed.discoveredEvolutions).filter((e) => e in EVOLUTIONS) as EvolutionId[])
        : defaults.discoveredEvolutions,
      runHistory: history,
      inventory: sanitizeInventory(parsed.inventory),
      ownedGear: sanitizeStringList(parsed.ownedGear),
      scratchCards: sanitizeScratchCards(parsed.scratchCards),
      super5: sanitizeSuper5State(parsed.super5),
      classCustomisation: sanitizeClassCustomisation(parsed.classCustomisation),
      selectedPreRunDish: sanitizeSelectedPreRunDish(parsed.selectedPreRunDish),
      defeatedBosses: sanitizeStringList(parsed.defeatedBosses) as BeggarType[],
      activeCheckpoint: sanitizeCheckpoint(parsed.activeCheckpoint),
      quests: sanitizeQuestsState(parsed.quests),
      funModeBestSec: isPlainRecord(parsed.funModeBestSec)
        ? {
            ghal_pjacir_fish:
              typeof parsed.funModeBestSec.ghal_pjacir_fish === 'number' && Number.isFinite(parsed.funModeBestSec.ghal_pjacir_fish)
                ? Math.max(0, Math.floor(parsed.funModeBestSec.ghal_pjacir_fish))
                : 0,
            ghal_pjacir_buildings:
              typeof parsed.funModeBestSec.ghal_pjacir_buildings === 'number' && Number.isFinite(parsed.funModeBestSec.ghal_pjacir_buildings)
                ? Math.max(0, Math.floor(parsed.funModeBestSec.ghal_pjacir_buildings))
                : 0,
          }
        : {},
      activeMutators: Array.isArray(parsed.activeMutators)
        ? Array.from(
            new Set(
              parsed.activeMutators.filter(
                (m): m is MutatorId => typeof m === 'string' && m in RUN_MUTATORS
              )
            )
          )
        : [],
      unlockedCardMods: Array.isArray(parsed.unlockedCardMods)
        ? Array.from(
            new Set(
              parsed.unlockedCardMods.filter(
                (m): m is TalLinjaModId => typeof m === 'string' && m in TAL_LINJA_MODS
              )
            )
          )
        : [],
      equippedCardMods: (() => {
        const unlockedMods = new Set(
          Array.isArray(parsed.unlockedCardMods)
            ? parsed.unlockedCardMods.filter((m): m is TalLinjaModId => typeof m === 'string' && m in TAL_LINJA_MODS)
            : []
        );
        return Array.isArray(parsed.equippedCardMods)
          ? Array.from(
              new Set(
                parsed.equippedCardMods.filter(
                  (m): m is TalLinjaModId => typeof m === 'string' && m in TAL_LINJA_MODS && unlockedMods.has(m as TalLinjaModId)
                )
              )
            ).slice(0, 2)
          : [];
      })(),
      classMastery: (() => {
        const res: Partial<Record<ClassId, ClassMasteryEntry>> = {};
        if (isPlainRecord(parsed.classMastery)) {
          for (const cid of ALL_CLASS_IDS) {
            const rawEntry = parsed.classMastery[cid];
            if (isPlainRecord(rawEntry)) {
              const xp =
                typeof rawEntry.xp === 'number' && Number.isFinite(rawEntry.xp)
                  ? Math.max(0, Math.floor(rawEntry.xp))
                  : 0;
              const lvl = getMasteryLevel(xp);
              res[cid] = {
                xp,
                level: lvl,
                useAltSpecial: lvl >= 5 && Boolean(rawEntry.useAltSpecial),
              };
            }
          }
        }
        return res;
      })(),
      unlockedAchievements: sanitizeStringList(parsed.unlockedAchievements),
      claimedAchievements: sanitizeStringList(parsed.claimedAchievements),
      dailyBest: (() => {
        if (!isPlainRecord(parsed.dailyBest) || typeof parsed.dailyBest.dateKey !== 'string') {
          return null;
        }
        return {
          dateKey: parsed.dailyBest.dateKey,
          completed: Boolean(parsed.dailyBest.completed),
          bestScore:
            typeof parsed.dailyBest.bestScore === 'number' && Number.isFinite(parsed.dailyBest.bestScore)
              ? Math.max(0, Math.floor(parsed.dailyBest.bestScore))
              : 0,
          bestKills:
            typeof parsed.dailyBest.bestKills === 'number' && Number.isFinite(parsed.dailyBest.bestKills)
              ? Math.max(0, Math.floor(parsed.dailyBest.bestKills))
              : 0,
          bestDurationSec:
            typeof parsed.dailyBest.bestDurationSec === 'number' &&
            Number.isFinite(parsed.dailyBest.bestDurationSec)
              ? Math.max(0, parsed.dailyBest.bestDurationSec)
              : 0,
        } satisfies DailyChallengeRecord;
      })(),
      fishStormsSurvived:
        typeof parsed.fishStormsSurvived === 'number' && Number.isFinite(parsed.fishStormsSurvived)
          ? Math.max(0, Math.floor(parsed.fishStormsSurvived))
          : 0,
      ozSofraDealsTaken:
        typeof parsed.ozSofraDealsTaken === 'number' && Number.isFinite(parsed.ozSofraDealsTaken)
          ? Math.max(0, Math.floor(parsed.ozSofraDealsTaken))
          : 0,
      elitesKilled:
        typeof parsed.elitesKilled === 'number' && Number.isFinite(parsed.elitesKilled)
          ? Math.max(0, Math.floor(parsed.elitesKilled))
          : 0,
      bossChestsOpened:
        typeof parsed.bossChestsOpened === 'number' && Number.isFinite(parsed.bossChestsOpened)
          ? Math.max(0, Math.floor(parsed.bossChestsOpened))
          : 0,
      maxKillStreak:
        typeof parsed.maxKillStreak === 'number' && Number.isFinite(parsed.maxKillStreak)
          ? Math.max(0, Math.floor(parsed.maxKillStreak))
          : 0,
      nightVictories:
        typeof parsed.nightVictories === 'number' && Number.isFinite(parsed.nightVictories)
          ? Math.max(0, Math.floor(parsed.nightVictories))
          : history.filter((r) => r.victory && r.nightMode).length,
      gambleWins:
        typeof parsed.gambleWins === 'number' && Number.isFinite(parsed.gambleWins)
          ? Math.max(0, Math.floor(parsed.gambleWins))
          : 0,
    };
  } catch {
    return defaults;
  }
}

export function saveProgress(data: SaveData): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    // Ignore storage quota or private-mode errors gracefully.
    return false;
  }
}

export function resetAllSaveData(): SaveData {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(NICK_STORAGE_KEY);
  } catch {
    // ignore
  }
  const fresh = createDefaultSave();
  saveProgress(fresh);
  return fresh;
}

export function saveCheckpoint(save: SaveData, cp: RunCheckpoint): SaveData {
  const prev = save.activeCheckpoint;
  save.activeCheckpoint = {
    ...cp,
    weapons: cp.weapons.map((w) => ({ ...w })),
    relics: cp.relics.map((r) => ({ ...r })),
    evolutions: [...cp.evolutions],
    mutators: cp.mutators ? [...cp.mutators] : undefined,
    ozSofraDeals: cp.ozSofraDeals ? [...cp.ozSofraDeals] : undefined,
    cursedDeals: cp.cursedDeals ? [...cp.cursedDeals] : undefined,
    endlessEscalations: cp.endlessEscalations ? [...cp.endlessEscalations] : undefined,
    activeBosses: cp.activeBosses ? cp.activeBosses.map((b) => ({ ...b })) : undefined,
  };
  if (!saveProgress(save)) {
    save.activeCheckpoint = prev;
  }
  return save;
}

export function clearCheckpoint(save: SaveData, markConsumed = false): SaveData {
  if (markConsumed && save.activeCheckpoint) {
    save.activeCheckpoint = { ...save.activeCheckpoint, consumed: true };
  } else {
    save.activeCheckpoint = null;
  }
  saveProgress(save);
  return save;
}

function createSampleTicketInstance(ticketId: string, index: number): ScratchCardInstance {
  const def = SCRATCH_TICKETS[ticketId];
  const payout = def?.breakevenPayout ?? 30;
  return {
    instanceId: `unlock_${ticketId}_${Date.now()}_${index}`,
    ticketId,
    purchasedAt: Date.now(),
    pricePaid: 0,
    outcomeKind: 'breakeven',
    prizeStipendju: payout,
    tiles: [
      { label: 'Pastizz', icon: './icons/pastizz.jpg', value: payout, matched: true },
      { label: 'Pastizz', icon: './icons/pastizz.jpg', value: payout, matched: true },
      { label: 'Pastizz', icon: './icons/pastizz.jpg', value: payout, matched: true },
      { label: 'Kinnie', icon: './icons/kinnie.jpg', value: payout * 2, matched: false },
      { label: 'Luzzu Eye', icon: './icons/luzzu_eye.jpg', value: payout * 3, matched: false },
      { label: 'Cisk', icon: './icons/cisk.jpg', value: payout, matched: false },
    ],
    scratched: false,
    claimed: false,
  };
}

export function unlockEverythingSave(current: SaveData): SaveData {
  const defaults = createDefaultSave();
  const nextMeta = { ...defaults.metaUpgrades, ...current.metaUpgrades };
  for (const k of Object.keys(nextMeta) as MetaUpgradeId[]) {
    nextMeta[k] = getMetaMaxRank(k);
  }

  const nextInventory: Record<string, number> = { ...(current.inventory ?? {}) };
  for (const ingId of Object.keys(INGREDIENTS)) {
    const stdKey = makeInventoryKey(ingId, 'standard');
    const freshKey = makeInventoryKey(ingId, 'fresh');
    const artKey = makeInventoryKey(ingId, 'artisan');
    nextInventory[stdKey] = Math.max(nextInventory[stdKey] ?? 0, 5);
    nextInventory[freshKey] = Math.max(nextInventory[freshKey] ?? 0, 3);
    nextInventory[artKey] = Math.max(nextInventory[artKey] ?? 0, 2);
  }

  const existingTickets = [...(current.scratchCards ?? [])];
  const unscratchedByTier = new Set(
    existingTickets.filter((c) => !c.claimed && !c.scratched).map((c) => c.ticketId)
  );
  let sampleIdx = 0;
  for (const ticketId of Object.keys(SCRATCH_TICKETS)) {
    if (!unscratchedByTier.has(ticketId) && existingTickets.filter((c) => !c.claimed).length < 50) {
      existingTickets.push(createSampleTicketInstance(ticketId, sampleIdx++));
    }
  }

  const next: SaveData = {
    ...current,
    stipendju: Math.max(current.stipendju, 99999),
    unlockedClasses: [...ALL_CLASS_IDS],
    unlockedMaps: [...MAP_ORDER],
    unlockedCardMods: Object.keys(TAL_LINJA_MODS) as TalLinjaModId[],
    metaUpgrades: nextMeta,
    discoveredBeggars: Object.keys(BEGGARS) as BeggarType[],
    discoveredWeapons: Object.keys(WEAPONS) as WeaponId[],
    discoveredRelics: Object.keys(RELICS) as RelicId[],
    discoveredEvolutions: Object.keys(EVOLUTIONS) as EvolutionId[],
    ownedGear: Object.keys(GEAR_CATALOG),
    inventory: nextInventory,
    scratchCards: existingTickets,
  };
  saveProgress(next);
  return next;
}
