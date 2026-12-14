import type {
  QuestCadence,
  QuestMetric,
  QuestPeriodBucket,
  QuestsSaveState,
  SaveData,
} from '../types';
import { GEAR_CATALOG, type GearItemDef } from '../data/items';
import { saveProgress } from '../utils/storage';
import { grantGear, ownsGear } from './EconomySystem';

export interface QuestTemplate {
  id: string;
  cadence: QuestCadence;
  title: string;
  malteseTitle: string;
  description: string;
  metric: QuestMetric;
  target: number;
  rewardStipendju: number;
}

export interface ActiveQuestView extends QuestTemplate {
  progress: number;
  completed: boolean;
  claimed: boolean;
  readyToClaim: boolean;
}

export interface QuestMilestoneDef {
  threshold: number;
  gearId: string;
  bonusStipendju: number;
  title: string;
  description: string;
}

export interface QuestMilestoneView extends QuestMilestoneDef {
  gear: GearItemDef | undefined;
  unlocked: boolean;
  claimed: boolean;
  readyToClaim: boolean;
  alreadyOwned: boolean;
}

export const QUEST_MILESTONES: readonly QuestMilestoneDef[] = [
  {
    threshold: 3,
    gearId: 'cos_quest_bastion_beret',
    bonusStipendju: 35,
    title: 'Commuter Initiate',
    description: 'Valletta Bastion Beret + 35 Euro',
  },
  {
    threshold: 6,
    gearId: 'cos_quest_luzzu_shades',
    bonusStipendju: 60,
    title: 'Harbour Regular',
    description: 'Luzzu Eye Aviators + 60 Euro',
  },
  {
    threshold: 12,
    gearId: 'cos_quest_festa_sash',
    bonusStipendju: 110,
    title: 'Festa Marshaler',
    description: 'Festa Patron Velvet Sash + 110 Euro',
  },
  {
    threshold: 20,
    gearId: 'cos_quest_festa_blazer',
    bonusStipendju: 180,
    title: 'Kažin Patron',
    description: 'Festa Ceremonial Blazer + 180 Euro',
  },
  {
    threshold: 30,
    gearId: 'cos_quest_bcrs_jetpack',
    bonusStipendju: 260,
    title: 'Island Legend',
    description: 'BCRS Platinum Collector Pack + 260 Euro',
  },
  {
    threshold: 45,
    gearId: 'cos_quest_sovereign_crown',
    bonusStipendju: 450,
    title: 'Gran Mastru',
    description: 'Grand Master’s Sovereign Crown + 450 Euro',
  },
];

const DAILY_POOL: readonly QuestTemplate[] = [
  {
    id: 'd_kills_180',
    cadence: 'daily',
    title: 'Crowd Control',
    malteseTitle: 'Naddaf il-Pjazza',
    description: 'Defeat 180 beggars & hustlers across any map.',
    metric: 'kills',
    target: 180,
    rewardStipendju: 25,
  },
  {
    id: 'd_euros_120',
    cadence: 'daily',
    title: 'Loose Change',
    malteseTitle: 'Munita għall-Karozza tal-Linja',
    description: 'Collect 120 in-run Euros dropped on the street.',
    metric: 'euros_collected',
    target: 120,
    rewardStipendju: 28,
  },
  {
    id: 'd_runs_2',
    cadence: 'daily',
    title: 'Daily Commute',
    malteseTitle: 'Vjaġġ ta’ Kuljum',
    description: 'Complete 2 runs (finish or fall fighting).',
    metric: 'runs_completed',
    target: 2,
    rewardStipendju: 30,
  },
  {
    id: 'd_boss_2',
    cadence: 'daily',
    title: 'Boss Encounter',
    malteseTitle: 'L-Isfida tal-Kbir',
    description: 'Defeat 2 bosses during your runs.',
    metric: 'boss_kills',
    target: 2,
    rewardStipendju: 36,
  },
  {
    id: 'd_pickups_45',
    cadence: 'daily',
    title: 'Street Forager',
    malteseTitle: 'Ġabar tal-Murtali',
    description: 'Collect 45 street pickups (Pastizzi, Cigarettes, Horses, etc.).',
    metric: 'pickups_collected',
    target: 45,
    rewardStipendju: 26,
  },
  {
    id: 'd_night_1',
    cadence: 'daily',
    title: 'Night Bus Shift',
    malteseTitle: 'Karozza ta’ Billejl',
    description: 'Complete 1 run in Night Mode.',
    metric: 'night_runs',
    target: 1,
    rewardStipendju: 35,
  },
  {
    id: 'd_cook_1',
    cadence: 'daily',
    title: 'Kitchen Prep',
    malteseTitle: 'Tisjir tal-Ġurnata',
    description: 'Cook 1 Maltese dish in the Cooking menu.',
    metric: 'dishes_cooked',
    target: 1,
    rewardStipendju: 24,
  },
  {
    id: 'd_scratch_1',
    cadence: 'daily',
    title: 'Lucky Scratch',
    malteseTitle: 'Xorti Tajba',
    description: 'Scratch and claim 1 ScratchiZ lottery card.',
    metric: 'scratch_scratched',
    target: 1,
    rewardStipendju: 25,
  },
  {
    id: 'd_dmg_25k',
    cadence: 'daily',
    title: 'Heavy Hitter',
    malteseTitle: 'Daqqiet Qalila',
    description: 'Deal 25,000 total weapon damage.',
    metric: 'damage_dealt',
    target: 25000,
    rewardStipendju: 32,
  },
];

const WEEKLY_POOL: readonly QuestTemplate[] = [
  {
    id: 'w_kills_1400',
    cadence: 'weekly',
    title: 'Terminus Clearout',
    malteseTitle: 'Tindif tat-Terminus',
    description: 'Defeat 1,400 enemies across runs this week.',
    metric: 'kills',
    target: 1400,
    rewardStipendju: 115,
  },
  {
    id: 'w_boss_10',
    cadence: 'weekly',
    title: 'Syndicate Hunter',
    malteseTitle: 'Kaċċatur tal-Kapijiet',
    description: 'Defeat 10 bosses across Malta.',
    metric: 'boss_kills',
    target: 10,
    rewardStipendju: 145,
  },
  {
    id: 'w_victories_3',
    cadence: 'weekly',
    title: 'Express Pass',
    malteseTitle: 'Tliet Rebħiet',
    description: 'Win 3 full runs and board the Tallinja bus.',
    metric: 'victories',
    target: 3,
    rewardStipendju: 165,
  },
  {
    id: 'w_night_4',
    cadence: 'weekly',
    title: 'Torchbearer',
    malteseTitle: 'Dawl fid-Dlam',
    description: 'Complete 4 Night Mode runs.',
    metric: 'night_runs',
    target: 4,
    rewardStipendju: 150,
  },
  {
    id: 'w_euros_900',
    cadence: 'weekly',
    title: 'Street Economist',
    malteseTitle: 'Ġabar tal-Ewro',
    description: 'Collect 900 in-run Euros.',
    metric: 'euros_collected',
    target: 900,
    rewardStipendju: 120,
  },
  {
    id: 'w_cook_4',
    cadence: 'weekly',
    title: 'Għawdex Chef',
    malteseTitle: 'Kokk Malti',
    description: 'Prepare 4 dishes in Cooking.',
    metric: 'dishes_cooked',
    target: 4,
    rewardStipendju: 110,
  },
  {
    id: 'w_scratch_4',
    cadence: 'weekly',
    title: 'Festa Bettor',
    malteseTitle: 'Il-Lotterija tal-Ġimgħa',
    description: 'Scratch 4 lottery cards.',
    metric: 'scratch_scratched',
    target: 4,
    rewardStipendju: 115,
  },
  {
    id: 'w_dmg_250k',
    cadence: 'weekly',
    title: 'Harbour Bombardment',
    malteseTitle: 'Ħsara Massiva',
    description: 'Deal 250,000 total damage.',
    metric: 'damage_dealt',
    target: 250000,
    rewardStipendju: 155,
  },
];

const MONTHLY_POOL: readonly QuestTemplate[] = [
  {
    id: 'm_kills_6500',
    cadence: 'monthly',
    title: 'Island-Wide Lockdown',
    malteseTitle: 'Ħakma ta’ Malta',
    description: 'Defeat 6,500 enemies this month.',
    metric: 'kills',
    target: 6500,
    rewardStipendju: 380,
  },
  {
    id: 'm_boss_40',
    cadence: 'monthly',
    title: 'Grand Inquisitor',
    malteseTitle: 'Reżistenza Sħiħa',
    description: 'Take down 40 bosses across all arenas.',
    metric: 'boss_kills',
    target: 40,
    rewardStipendju: 480,
  },
  {
    id: 'm_victories_12',
    cadence: 'monthly',
    title: 'Season Ticket Holder',
    malteseTitle: 'Rebbieħ tax-Xahar',
    description: 'Achieve 12 full run victories.',
    metric: 'victories',
    target: 12,
    rewardStipendju: 520,
  },
  {
    id: 'm_night_12',
    cadence: 'monthly',
    title: 'Midnight Sovereign',
    malteseTitle: 'Ħalliel tad-Dlam',
    description: 'Survive or complete 12 Night Mode runs.',
    metric: 'night_runs',
    target: 12,
    rewardStipendju: 490,
  },
  {
    id: 'm_dmg_1m',
    cadence: 'monthly',
    title: 'Festa Finale',
    malteseTitle: 'Miljun Ħsara',
    description: 'Deal 1,200,000 cumulative damage this month.',
    metric: 'damage_dealt',
    target: 1200000,
    rewardStipendju: 440,
  },
  {
    id: 'm_pickups_750',
    cadence: 'monthly',
    title: 'Hoarder of Pastizzi',
    malteseTitle: 'Kollezzjonista',
    description: 'Collect 750 special & food pickups.',
    metric: 'pickups_collected',
    target: 750,
    rewardStipendju: 360,
  },
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getPeriodKeys(now = new Date()): Record<QuestCadence, string> {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const daily = `${y}-${m}-${d}`;
  const monthly = `${y}-${m}`;

  // ISO week calculation (local calendar date mapped to UTC midnight for clean week math)
  const utc = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  const weekly = `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;

  return { daily, weekly, monthly };
}

export function getPeriodCountdownLabel(cadence: QuestCadence, now = new Date()): string {
  if (cadence === 'daily') {
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const hrs = Math.max(0, Math.floor((end.getTime() - now.getTime()) / 3600000));
    const mins = Math.max(0, Math.floor(((end.getTime() - now.getTime()) % 3600000) / 60000));
    return `Resets in ${hrs}h ${mins}m`;
  }
  if (cadence === 'weekly') {
    const day = now.getDay() || 7;
    const daysLeft = 8 - day;
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysLeft);
    const totalHrs = Math.max(0, Math.floor((end.getTime() - now.getTime()) / 3600000));
    return `Resets in ${Math.floor(totalHrs / 24)}d ${totalHrs % 24}h`;
  }
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const days = Math.max(1, Math.ceil((end.getTime() - now.getTime()) / 86400000));
  return `Resets in ${days}d`;
}

function emptyBucket(periodKey: string): QuestPeriodBucket {
  return { periodKey, progress: {}, claimedIds: [] };
}

export function createDefaultQuestsState(now = new Date()): QuestsSaveState {
  const keys = getPeriodKeys(now);
  return {
    daily: emptyBucket(keys.daily),
    weekly: emptyBucket(keys.weekly),
    monthly: emptyBucket(keys.monthly),
    totalCompleted: 0,
    claimedMilestones: [],
  };
}

export function ensureQuestPeriodsUpToDate(save: SaveData, now = new Date()): boolean {
  if (!save.quests) {
    save.quests = createDefaultQuestsState(now);
    return true;
  }
  const keys = getPeriodKeys(now);
  let changed = false;
  for (const cadence of ['daily', 'weekly', 'monthly'] as const) {
    if (!save.quests[cadence] || save.quests[cadence].periodKey !== keys[cadence]) {
      save.quests[cadence] = emptyBucket(keys[cadence]);
      changed = true;
    }
  }
  return changed;
}

function selectActiveTemplates(pool: readonly QuestTemplate[], seedKey: string, count = 3): QuestTemplate[] {
  const arr = [...pool];
  let s = hashString(seedKey) || 1;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr.slice(0, Math.min(count, arr.length));
}

export function getActiveQuests(save: SaveData, now = new Date()): Record<QuestCadence, ActiveQuestView[]> {
  ensureQuestPeriodsUpToDate(save, now);
  const mapBucket = (pool: readonly QuestTemplate[], bucket: QuestPeriodBucket, salt: string): ActiveQuestView[] => {
    const selected = selectActiveTemplates(pool, `${salt}:${bucket.periodKey}`, 3);
    return selected.map((q) => {
      const rawProg = bucket.progress[q.id] ?? 0;
      const progress = Math.min(q.target, Math.max(0, Math.floor(rawProg)));
      const completed = progress >= q.target;
      const claimed = bucket.claimedIds.includes(q.id);
      return {
        ...q,
        progress,
        completed,
        claimed,
        readyToClaim: completed && !claimed,
      };
    });
  };

  return {
    daily: mapBucket(DAILY_POOL, save.quests.daily, 'daily'),
    weekly: mapBucket(WEEKLY_POOL, save.quests.weekly, 'weekly'),
    monthly: mapBucket(MONTHLY_POOL, save.quests.monthly, 'monthly'),
  };
}

export function getQuestMilestones(save: SaveData): QuestMilestoneView[] {
  ensureQuestPeriodsUpToDate(save);
  const completed = save.quests.totalCompleted;
  return QUEST_MILESTONES.map((m) => {
    const unlocked = completed >= m.threshold;
    const claimed = save.quests.claimedMilestones.includes(m.threshold);
    return {
      ...m,
      gear: GEAR_CATALOG[m.gearId],
      unlocked,
      claimed,
      readyToClaim: unlocked && !claimed,
      alreadyOwned: ownsGear(save, m.gearId),
    };
  });
}

export function countClaimableQuests(save: SaveData): number {
  const active = getActiveQuests(save);
  const questReady =
    active.daily.filter((q) => q.readyToClaim).length +
    active.weekly.filter((q) => q.readyToClaim).length +
    active.monthly.filter((q) => q.readyToClaim).length;
  const milestoneReady = getQuestMilestones(save).filter((m) => m.readyToClaim).length;
  return questReady + milestoneReady;
}

export function recordQuestEvent(save: SaveData, metric: QuestMetric, delta: number): boolean {
  if (!Number.isFinite(delta) || delta <= 0) return false;
  ensureQuestPeriodsUpToDate(save);
  const active = getActiveQuests(save);
  let mutated = false;

  for (const cadence of ['daily', 'weekly', 'monthly'] as const) {
    const bucket = save.quests[cadence];
    for (const q of active[cadence]) {
      if (q.metric !== metric || q.claimed || q.progress >= q.target) continue;
      const prev = bucket.progress[q.id] ?? 0;
      const next = Math.min(q.target, prev + Math.floor(delta));
      if (next !== prev) {
        bucket.progress[q.id] = next;
        mutated = true;
      }
    }
  }
  return mutated;
}

export function recordRunQuestProgress(
  save: SaveData,
  stats: {
    kills: number;
    bossKills: number;
    victory: boolean;
    nightMode: boolean;
    eurosCollected: number;
    pickupsCollected: number;
    damageDealt: number;
    isContinuation?: boolean;
  }
): void {
  ensureQuestPeriodsUpToDate(save);
  if (!stats.isContinuation) {
    recordQuestEvent(save, 'runs_completed', 1);
    if (stats.nightMode) recordQuestEvent(save, 'night_runs', 1);
  }
  if (stats.kills > 0) recordQuestEvent(save, 'kills', stats.kills);
  if (stats.bossKills > 0) recordQuestEvent(save, 'boss_kills', stats.bossKills);
  if (stats.victory) recordQuestEvent(save, 'victories', 1);
  if (stats.eurosCollected > 0) recordQuestEvent(save, 'euros_collected', stats.eurosCollected);
  if (stats.pickupsCollected > 0) recordQuestEvent(save, 'pickups_collected', stats.pickupsCollected);
  if (stats.damageDealt > 0) recordQuestEvent(save, 'damage_dealt', Math.round(stats.damageDealt));
}

export function claimQuestReward(
  save: SaveData,
  cadence: QuestCadence,
  questId: string
): { ok: boolean; rewardStipendju: number; questTitle?: string; reason?: string } {
  const active = getActiveQuests(save)[cadence];
  const quest = active.find((q) => q.id === questId);
  if (!quest) {
    return { ok: false, rewardStipendju: 0, reason: 'Quest is not active in this period.' };
  }
  if (!quest.completed) {
    return { ok: false, rewardStipendju: 0, reason: 'Quest objective is not completed yet.' };
  }
  if (quest.claimed) {
    return { ok: false, rewardStipendju: 0, reason: 'Quest reward already claimed.' };
  }

  save.quests[cadence].claimedIds.push(quest.id);
  save.quests.totalCompleted += 1;
  save.stipendju += quest.rewardStipendju;
  saveProgress(save);
  return {
    ok: true,
    rewardStipendju: quest.rewardStipendju,
    questTitle: quest.title,
  };
}

export function claimQuestMilestone(
  save: SaveData,
  threshold: number
): { ok: boolean; gear?: GearItemDef; bonusStipendju: number; reason?: string } {
  ensureQuestPeriodsUpToDate(save);
  const milestone = QUEST_MILESTONES.find((m) => m.threshold === threshold);
  if (!milestone) {
    return { ok: false, bonusStipendju: 0, reason: 'Unknown quest milestone.' };
  }
  if (save.quests.totalCompleted < milestone.threshold) {
    return {
      ok: false,
      bonusStipendju: 0,
      reason: `Complete ${milestone.threshold} Faċendi quests to unlock this cosmetic.`,
    };
  }
  if (save.quests.claimedMilestones.includes(threshold)) {
    return { ok: false, bonusStipendju: 0, reason: 'Milestone already claimed.' };
  }

  save.quests.claimedMilestones.push(threshold);
  save.stipendju += milestone.bonusStipendju;
  grantGear(save, milestone.gearId);
  saveProgress(save);
  return {
    ok: true,
    gear: GEAR_CATALOG[milestone.gearId],
    bonusStipendju: milestone.bonusStipendju,
  };
}
