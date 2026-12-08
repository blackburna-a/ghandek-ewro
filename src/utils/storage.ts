import type { BeggarType, ClassId, EvolutionId, LifetimeStats, MetaUpgradeId, RelicId, SaveData, WeaponId } from '../types';
import { META_UPGRADES } from '../data/config';
import { BEGGARS } from '../data/beggars';
import { EVOLUTIONS, RELICS, WEAPONS } from '../data/upgrades';

const STORAGE_KEY = 'ghandek_ewro_save_v1';
const NICK_STORAGE_KEY = 'ghandek_ewro_nick';
const STARTER_CLASSES: ClassId[] = ['sports', 'engineering', 'ict'];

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
      crowd_curse: 0,
      starting_euro: 0,
      stipendju_bonus: 0,
      luck: 0,
      extra_max_level: 0,
      rarity_luck: 0,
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
    selectedMap: 'valletta',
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
          metaUpgrades[k] = Math.max(0, Math.min(META_UPGRADES[k].maxRank, Math.floor(val)));
        }
      }
    }
    const unlockedSet = new Set<ClassId>(STARTER_CLASSES);
    if (Array.isArray(parsed.unlockedClasses)) {
      for (const c of parsed.unlockedClasses) {
        unlockedSet.add(c);
      }
    }
    const rawSpeed = parsed.gameSpeed;
    const gameSpeed: 1 | 2 | 3 | 4 | 5 =
      rawSpeed === 2 || rawSpeed === 3 || rawSpeed === 4 || rawSpeed === 5 ? rawSpeed : 1;
    const effectOpacity =
      typeof parsed.effectOpacity === 'number' && Number.isFinite(parsed.effectOpacity)
        ? Math.max(0, Math.min(1, parsed.effectOpacity))
        : 1;
    const validMaps = ['valletta', 'rabat', 'uom', 'mcast_mosta'];
    const selectedMap =
      typeof parsed.selectedMap === 'string' && validMaps.includes(parsed.selectedMap)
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
    const history = Array.isArray(parsed.runHistory) ? parsed.runHistory.slice(0, 15) : defaults.runHistory;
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
      gameSpeed,
      effectOpacity,
      nightMode: typeof parsed.nightMode === 'boolean' ? parsed.nightMode : false,
      selectedMap,
      autoPickUpgrades: typeof parsed.autoPickUpgrades === 'boolean' ? parsed.autoPickUpgrades : defaults.autoPickUpgrades,
      unlockedClasses: Array.from(unlockedSet),
      metaUpgrades,
      lifetimeStats,
      discoveredBeggars: Array.isArray(parsed.discoveredBeggars)
        ? parsed.discoveredBeggars
        : defaults.discoveredBeggars,
      discoveredWeapons: Array.isArray(parsed.discoveredWeapons)
        ? parsed.discoveredWeapons
        : defaults.discoveredWeapons,
      discoveredRelics: Array.isArray(parsed.discoveredRelics)
        ? parsed.discoveredRelics
        : defaults.discoveredRelics,
      discoveredEvolutions: Array.isArray(parsed.discoveredEvolutions)
        ? parsed.discoveredEvolutions
        : defaults.discoveredEvolutions,
      runHistory: history,
    };
  } catch {
    return defaults;
  }
}

export function saveProgress(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private-mode errors gracefully.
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

export function unlockEverythingSave(current: SaveData): SaveData {
  const allClasses: ClassId[] = [
    'sports',
    'engineering',
    'ict',
    'agriculture',
    'science',
    'art',
    'maritime',
    'business',
    'health',
  ];
  const nextMeta = { ...current.metaUpgrades };
  for (const k of Object.keys(META_UPGRADES) as MetaUpgradeId[]) {
    nextMeta[k] = META_UPGRADES[k].maxRank;
  }
  const next: SaveData = {
    ...current,
    stipendju: Math.max(current.stipendju, 99999),
    unlockedClasses: allClasses,
    metaUpgrades: nextMeta,
    discoveredBeggars: Object.keys(BEGGARS) as BeggarType[],
    discoveredWeapons: Object.keys(WEAPONS) as WeaponId[],
    discoveredRelics: Object.keys(RELICS) as RelicId[],
    discoveredEvolutions: Object.keys(EVOLUTIONS) as EvolutionId[],
  };
  saveProgress(next);
  return next;
}
