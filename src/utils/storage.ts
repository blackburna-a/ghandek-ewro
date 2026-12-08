import type { MetaUpgradeId, SaveData } from '../types';

const STORAGE_KEY = 'ghandek_ewro_save_v1';

export function createDefaultSave(): SaveData {
  return {
    stipendju: 25,
    metaUpgrades: {
      max_hp: 0,
      move_speed: 0,
      stipendju_bonus: 0,
      starting_euro: 0,
      rerolls: 0,
      luck: 0,
    },
    discoveredBeggars: [],
    discoveredWeapons: [],
    discoveredRelics: [],
    discoveredEvolutions: [],
    runHistory: [],
    bestScore: 0,
    totalRuns: 0,
    totalVictories: 0,
    muted: false,
    autoFire: true,
    autoAim: false,
    runInBackground: false,
    gameSpeed: 1,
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
          metaUpgrades[k] = Math.max(0, Math.min(5, Math.floor(val)));
        }
      }
    }
    return {
      ...defaults,
      ...parsed,
      metaUpgrades,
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
      runHistory: Array.isArray(parsed.runHistory)
        ? parsed.runHistory.slice(0, 15)
        : defaults.runHistory,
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
