import type {
  AchievementDef,
  ClassId,
  CursedDealId,
  DifficultyId,
  EliteModifierId,
  EndlessEscalationId,
  GameModeId,
  MapId,
  MutatorId,
  OzSofraDealId,
  RelicId,
  SetTagId,
  TalLinjaModId,
  WeaponId,
} from '../types';
import { SeededRNG } from '../utils/rng';

// ============================================================================
// 1. SET BONUSES / SYNERGY FAMILIES
// ============================================================================

export interface SetBonusDef {
  id: SetTagId;
  name: string;
  malteseName: string;
  color: string;
  twoPieceDesc: string;
  threePieceDesc: string;
  fourPieceDesc: string;
}

export const SET_BONUSES: Record<SetTagId, SetBonusDef> = {
  festa: {
    id: 'festa',
    name: 'Festa Fever',
    malteseName: 'Sett tal-Festa',
    color: '#ff6b4a',
    twoPieceDesc: '+15% Crit Chance & +12% Area Size.',
    threePieceDesc: 'Every crit triggers a mini-petard blast dealing +45% bonus AoE damage.',
    fourPieceDesc: 'L-Aħħar Talba: Every 25 kills erupts a cascading Festa murtal barrage.',
  },
  street_food: {
    id: 'street_food',
    name: 'Kiosk Gourmet',
    malteseName: 'Sett tal-Pastizzi',
    color: '#f5b942',
    twoPieceDesc: '+20 Max HP & +1.5 HP/s Regen.',
    threePieceDesc: 'Food & Euro pickups spill a golden grease slick that slows and burns chasing mobs.',
    fourPieceDesc: 'L-Aħħar Talba: Pickups ignite huge sizzling frying-oil rings that torch crowds.',
  },
  harbour: {
    id: 'harbour',
    name: 'Grand Harbour',
    malteseName: 'Sett tal-Port',
    color: '#34b4eb',
    twoPieceDesc: '+15% Knockback, +12% Speed & +1 Armour.',
    threePieceDesc: 'Every 6s unleash a harbour wave knocking back and drenching nearby enemies.',
    fourPieceDesc: 'L-Aħħar Talba: Dashing sends a crashing harbour shockwave that blasts pursuers back.',
  },
  campus_tech: {
    id: 'campus_tech',
    name: 'MCAST Lab',
    malteseName: 'Sett tat-Teknika',
    color: '#52e6b0',
    twoPieceDesc: '-12% Weapon Cooldown & +15% Pickup Radius.',
    threePieceDesc: 'Every 8th attack fires a chain-lightning arc jumping across up to 4 enemies.',
    fourPieceDesc: 'L-Aħħar Talba: Arcs chain further and stun-slow shocked enemies briefly.',
  },
  brawler: {
    id: 'brawler',
    name: 'Commute Brawler',
    malteseName: 'Sett tal-Ġlied',
    color: '#c97cff',
    twoPieceDesc: '+18% Damage & +10% Move Speed.',
    threePieceDesc: 'Moving continuously ramps up to +35% bonus Damage.',
    fourPieceDesc: 'L-Aħħar Talba: Full momentum adds heavy Crit Damage and steals HP on kills.',
  },
};

export const WEAPON_SET_TAG: Record<WeaponId, SetTagId> = {
  baseball_bat: 'brawler',
  slingshot: 'campus_tech',
  hoe: 'street_food',
  festa_petard: 'festa',
  prickly_pear: 'street_food',
  brush_off: 'campus_tech',
  lab_flask: 'campus_tech',
  kinnie_spray: 'street_food',
  maritime_hook: 'harbour',
  coin_toss: 'festa',
  noise_pulse: 'festa',
  backpack_swing: 'brawler',
  tallinja_orbit: 'harbour',
  phone_decoy: 'campus_tech',
  fishing_rod: 'harbour',
  jackhammer: 'brawler',
};

export const RELIC_SET_TAG: Record<RelicId, SetTagId> = {
  tallinja_card: 'harbour',
  pastizzi_pouch: 'street_food',
  kinnie_bottle: 'street_food',
  cisk_can: 'festa',
  ftira: 'street_food',
  earphones: 'campus_tech',
  mcast_id: 'campus_tech',
  luzzu_eye: 'harbour',
  bus_schedule: 'campus_tech',
  xemxija: 'festa',
  grip_tape: 'brawler',
  steel_bearings: 'brawler',
  bunsen_catalyst: 'campus_tech',
  harbour_rope: 'harbour',
  fertile_soil: 'street_food',
  qaghaq_ghasel: 'festa',
  bcrs_pass: 'harbour',
  festa_murtali: 'festa',
  valletta_megaphone: 'festa',
  maltese_cross: 'brawler',
  hobz_zejt: 'street_food',
  twistees_pack: 'street_food',
  festa_dropper: 'festa',
  tackle_box: 'harbour',
  hard_hat: 'brawler',
};

export function computeActiveSetCounts(
  weapons: Iterable<WeaponId>,
  relics: Iterable<RelicId>
): Record<SetTagId, number> {
  const counts: Record<SetTagId, number> = {
    festa: 0,
    street_food: 0,
    harbour: 0,
    campus_tech: 0,
    brawler: 0,
  };
  for (const w of weapons) {
    const tag = WEAPON_SET_TAG[w];
    if (tag) counts[tag] += 1;
  }
  for (const r of relics) {
    const tag = RELIC_SET_TAG[r];
    if (tag) counts[tag] += 1;
  }
  return counts;
}

// ============================================================================
// 2. ELITE ENEMY MODIFIERS
// ============================================================================

export interface EliteModifierDef {
  id: EliteModifierId;
  name: string;
  tag: string;
  ringColor: number;
  cssColor: string;
  hpMult: number;
  speedMult: number;
  damageMult: number;
  description: string;
}

export const ELITE_MODIFIERS: Record<EliteModifierId, EliteModifierDef> = {
  enraged: {
    id: 'enraged',
    name: 'Il-Miġnun (Enraged)',
    tag: '🔥 ENRAGED',
    ringColor: 0xff3c38,
    cssColor: '#ff5c58',
    hpMult: 2.4,
    speedMult: 1.32,
    damageMult: 1.35,
    description: '+32% speed and +35% hit damage.',
  },
  armoured: {
    id: 'armoured',
    name: 'Tal-Ħadid (Armoured)',
    tag: '🛡️ ARMOURED',
    ringColor: 0x57b8ff,
    cssColor: '#6ec4ff',
    hpMult: 3.6,
    speedMult: 0.92,
    damageMult: 1.15,
    description: '3.6× HP with heavy knockback resistance.',
  },
  siphoning: {
    id: 'siphoning',
    name: 'Taż-Żejt (Pickpocket)',
    tag: '🪙 SIPHONING',
    ringColor: 0xffd94a,
    cssColor: '#ffd94a',
    hpMult: 2.5,
    speedMult: 1.15,
    damageMult: 1.15,
    description: 'Steals an extra €1 on contact and drops a jackpot coin pile.',
  },
  volatile: {
    id: 'volatile',
    name: 'Tal-Murtal (Volatile)',
    tag: '💥 VOLATILE',
    ringColor: 0xc97cff,
    cssColor: '#d494ff',
    hpMult: 2.3,
    speedMult: 1.12,
    damageMult: 1.2,
    description: 'Detonates on defeat in a hazardous purple shockwave.',
  },
};

// ============================================================================
// 3. CUSTOM RUN MUTATORS (XIROKK HEAT SYSTEM)
// ============================================================================

export interface RunMutatorDef {
  id: MutatorId;
  name: string;
  icon: string;
  description: string;
  stipendjuBonusPct: number;
  luckBonusPct: number;
}

export const RUN_MUTATORS: Record<MutatorId, RunMutatorDef> = {
  rush_hour: {
    id: 'rush_hour',
    name: 'Traffic Rush Hour',
    icon: '🚌',
    description: 'All beggars move +50% faster.',
    stipendjuBonusPct: 20,
    luckBonusPct: 10,
  },
  inflation: {
    id: 'inflation',
    name: '2026 Inflation',
    icon: '💸',
    description: 'In-run kiosk & vendor shops cost 2.5× Euros.',
    stipendjuBonusPct: 20,
    luckBonusPct: 8,
  },
  double_boss: {
    id: 'double_boss',
    name: 'Double Trouble',
    icon: '👑',
    description: 'Twin boss spawns & +25% incoming hit damage.',
    stipendjuBonusPct: 30,
    luckBonusPct: 15,
  },
  drought: {
    id: 'drought',
    name: 'Pastizzi Shortage',
    icon: '🥐',
    description: 'Healing drops & regen restore 75% less HP.',
    stipendjuBonusPct: 15,
    luckBonusPct: 8,
  },
  elite_surge: {
    id: 'elite_surge',
    name: 'Elite Surge',
    icon: '⚡',
    description: '3.2× Elite enemy spawn frequency.',
    stipendjuBonusPct: 25,
    luckBonusPct: 20,
  },
  crowd_surge: {
    id: 'crowd_surge',
    name: 'Standing Room Only',
    icon: '👥',
    description: 'Regular enemies start at +200% and rise to +500% at 15 minutes. Boss counts stay the same.',
    stipendjuBonusPct: 0,
    luckBonusPct: 0,
  },
  glass_commuter: {
    id: 'glass_commuter',
    name: 'Glass Commuter',
    icon: '💔',
    description: 'Take +100% incoming damage for +20% Damage dealt.',
    stipendjuBonusPct: 25,
    luckBonusPct: 12,
  },
};

export function regularCrowdMultiplier(seconds: number): number {
  return 3 + 3 * Math.min(1, Math.max(0, seconds) / 900);
}

export function computeMutatorEffects(mutators: readonly MutatorId[]) {
  const set = new Set(mutators);
  let stipendjuPct = 0;
  let luckPct = 0;
  for (const id of set) {
    const def = RUN_MUTATORS[id];
    if (def) {
      stipendjuPct += def.stipendjuBonusPct;
      luckPct += def.luckBonusPct;
    }
  }
  return {
    stipendjuMult: 1 + stipendjuPct / 100,
    luckBonus: luckPct / 100,
    enemySpeedMult: set.has('rush_hour') ? 1.5 : 1,
    shopCostMult: set.has('inflation') ? 2.5 : 1,
    doubleBoss: set.has('double_boss'),
    healMult: set.has('drought') ? 0.25 : 1,
    eliteChanceMult: set.has('elite_surge') ? 3.2 : 1,
    incomingDamageMult: (set.has('glass_commuter') ? 2.0 : 1.0) * (set.has('double_boss') ? 1.25 : 1.0),
    bonusDamageMult: set.has('glass_commuter') ? 0.2 : 0,
  };
}

// ============================================================================
// 4. OZ SOFRA TURKISH KEBAB SHOP (RISK-REWARD PACTS)
// ============================================================================

export interface OzSofraDealDef {
  id: OzSofraDealId;
  name: string;
  tagline: string;
  icon: string;
  boonDesc: string;
  curseDesc: string;
  damageDelta?: number;
  speedDelta?: number;
  maxHpMult?: number;
  incomingDamageDelta?: number;
  euroMultDelta?: number;
  hpRegenMult?: number;
  xpDelta?: number;
  cooldownMult?: number;
}

export const OZ_SOFRA_DEALS: OzSofraDealDef[] = [
  {
    id: 'extra_chili',
    name: 'Extra Pul Biber Kebab Wrap',
    tagline: 'Spicy crimson sauce straight off the spit',
    icon: '🌯',
    boonDesc: '+40% All Damage & +18% Attack Speed',
    curseDesc: 'Take +25% Incoming Damage',
    damageDelta: 0.4,
    cooldownMult: 0.85,
    incomingDamageDelta: 0.25,
  },
  {
    id: 'double_garlic',
    name: 'Double Garlic Mayo Iskender',
    tagline: 'Strong enough to stun half of Floriana',
    icon: '🧄',
    boonDesc: '+25% Move Speed & +30% Enemy Slow/Knockback',
    curseDesc: '-25% Max HP immediately',
    speedDelta: 0.25,
    maxHpMult: 0.75,
  },
  {
    id: 'mixed_grill',
    name: 'Oz Sofra Mixed Grill Platter',
    tagline: 'For greedy commuters only',
    icon: '🍖',
    boonDesc: '2× Euro Coin Drops & +35% XP Gain',
    curseDesc: 'HP Regeneration disabled (-100% Regen)',
    euroMultDelta: 1.0,
    xpDelta: 0.35,
    hpRegenMult: 0,
  },
  {
    id: 'mystery_wrap',
    name: '3 AM Chef Special Dürüm',
    tagline: 'Mystery meat after a Paceville shift',
    icon: '🔥',
    boonDesc: '+50% Damage & +20% Luck',
    curseDesc: 'Heal drops halved & +20% Incoming Damage',
    damageDelta: 0.5,
    incomingDamageDelta: 0.2,
  },
];

// ============================================================================
// 4B. TRANSPORT MALTA CHECKPOINT — CONTRABAND CURSED DEALS
// ============================================================================

export interface CursedDealDef {
  id: CursedDealId;
  name: string;
  tagline: string;
  icon: string;
  boonDesc: string;
  curseDesc: string;
}

export const CURSED_DEALS: CursedDealDef[] = [
  {
    id: 'fine_ticket',
    name: 'Contraband Fine Citation',
    tagline: 'Torn-up yellow Transport Malta ticket',
    icon: '🚧',
    boonDesc: '+45% Crit Damage & +10% Crit Chance',
    curseDesc: '-35% Euro coin drops this run',
  },
  {
    id: 'broken_ac',
    name: 'Busted Bus AC Unit',
    tagline: 'Ripped compressor wired straight to your bat',
    icon: '♨️',
    boonDesc: '-22% Weapon Cooldown',
    curseDesc: '-14% Base Move Speed',
  },
  {
    id: 'unlicensed_exhaust',
    name: 'Unlicensed VRT Exhaust',
    tagline: 'Roars loud enough to shake Floriana',
    icon: '💨',
    boonDesc: '+25% Area Size & +20% Move Speed',
    curseDesc: '+25% Incoming Damage',
  },
  {
    id: 'overloaded_bus',
    name: 'Overloaded X4 Axle',
    tagline: 'Standing room only, full throttle',
    icon: '🚌',
    boonDesc: '+35% All Damage & +4 Armour',
    curseDesc: '+25% Enemy Rush Speed',
  },
];

// ============================================================================
// 4C. TAL-LINJA CARD MODS (PRE-RUN RULE PERKS)
// ============================================================================

export interface TalLinjaModDef {
  id: TalLinjaModId;
  name: string;
  icon: string;
  cost: number;
  description: string;
}

export const TAL_LINJA_MODS: Record<TalLinjaModId, TalLinjaModDef> = {
  student_discount: {
    id: 'student_discount',
    name: 'Student Discount',
    icon: '💳',
    cost: 4200,
    description: '25% cheaper mid-run Kiosk shops and +1 extra Reroll.',
  },
  night_owl: {
    id: 'night_owl',
    name: 'Night Owl Torch',
    icon: '🦉',
    cost: 4800,
    description: 'Wider flashlight beam & +15% Damage during Night Mode commutes.',
  },
  lucky_commuter: {
    id: 'lucky_commuter',
    name: 'Lucky Cardholder',
    icon: '🍀',
    cost: 5500,
    description: 'Each remaining Banish boosts active run Luck & item Rarity.',
  },
  express_boarding: {
    id: 'express_boarding',
    name: 'Express Boarding',
    icon: '⚡',
    cost: 6000,
    description: 'Begin every run with your starter weapon already upgraded to Lv.2.',
  },
  pastizz_radar: {
    id: 'pastizz_radar',
    name: 'Pastizz Radar',
    icon: '🧭',
    cost: 5000,
    description: 'Boosts special power-up drops and wider XP/Euro pickup magnet reach.',
  },
};

// ============================================================================
// 4D. ENDLESS FESTA ESCALATION DRAFTS
// ============================================================================

export interface EndlessEscalationDef {
  id: EndlessEscalationId;
  name: string;
  icon: string;
  boonDesc: string;
  riskDesc: string;
}

export const ENDLESS_ESCALATIONS: EndlessEscalationDef[] = [
  {
    id: 'elite_gold_rush',
    name: 'Golden Elite Rush',
    icon: '🪙',
    boonDesc: '+45% Stipendju payout & guaranteed Scratch Card on boss kills',
    riskDesc: 'Double Elite spawn rate',
  },
  {
    id: 'permanent_fish_rain',
    name: 'Eternal Xita tal-Ħut',
    icon: '🐟',
    boonDesc: '+30% All Damage & +25% Crit Damage',
    riskDesc: 'Permanent Fish Rain storm all run',
  },
  {
    id: 'glass_festa',
    name: 'Festa Fireworks Pact',
    icon: '🎆',
    boonDesc: '+40% Attack Speed & +30% Area Size',
    riskDesc: '+35% Incoming Damage taken',
  },
  {
    id: 'turbo_horde',
    name: 'Qiegħed/a Tard Swarm',
    icon: '⚡',
    boonDesc: '+25% Move Speed & +35% XP Gain',
    riskDesc: 'Enemies sprint +25% faster',
  },
];

// ============================================================================
// 5. CLASS MASTERIES (LV 1-10) & ALTERNATE SPECIALS (LV 5)
// ============================================================================

export interface AltSpecialDef {
  name: string;
  desc: string;
}

export const CLASS_ALT_SPECIALS: Record<ClassId, AltSpecialDef> = {
  sports: {
    name: 'Penalty Box Blitz',
    desc: 'Slams a huge 360° stun shockwave around you + +40% crit boost for 4s.',
  },
  engineering: {
    name: 'Welding Arc Nova',
    desc: 'Overloads in a 10m electromagnetic ring dealing massive shock damage + armor buff.',
  },
  ict: {
    name: 'DDoS Blackout Pulse',
    desc: 'Confuses every beggar within 15m and triggers rapid cyber bolts.',
  },
  agriculture: {
    name: 'Locust Honey Swarm',
    desc: 'Unleashes circling prickly-pear shards across 11m and restores 14 HP.',
  },
  science: {
    name: 'Cryo Liquid Nitrogen',
    desc: 'Drops a wide freezing puddle that slows beggars by 60% and blasts frost.',
  },
  art: {
    name: 'Neon Murals Burst',
    desc: 'Dashes forward in a rainbow burst leaving slowing paint slicks along your trail.',
  },
  maritime: {
    name: 'Foghorn Tsunami',
    desc: 'Tidal ring blasts every nearby enemy away 2× harder with heavy splash damage.',
  },
  business: {
    name: 'Crypto Pump & Dump',
    desc: 'Cashes in an instant Euro rain + turns greed into a wide golden blast.',
  },
  health: {
    name: 'Defibrillator Surge',
    desc: 'Mass heal +28 HP to all teammates AND jolts all nearby beggars.',
  },
  angler: {
    name: 'Lampuka Frenzy',
    desc: 'Fires a 360° ring of piercing harbour hooks and boosts sprint speed briefly.',
  },
  construction: {
    name: 'Demolition Tremor',
    desc: 'Triggers twin seismic rings across 11m and boosts Armor temporarily.',
  },
};

export const MASTERY_MAX_LEVEL = 10;

export function getMasteryXpThreshold(level: number): number {
  if (level <= 1) return 0;
  return (level - 1) * 140 + Math.pow(level - 1, 2) * 35;
}

export function getMasteryLevel(xp: number): number {
  let lvl = 1;
  for (let l = 2; l <= MASTERY_MAX_LEVEL; l++) {
    if (xp >= getMasteryXpThreshold(l)) lvl = l;
  }
  return lvl;
}

export function getMasteryProgress(xp: number): {
  level: number;
  currentXp: number;
  nextThreshold: number;
  pct: number;
} {
  const level = getMasteryLevel(xp);
  if (level >= MASTERY_MAX_LEVEL) {
    return { level, currentXp: xp, nextThreshold: xp, pct: 100 };
  }
  const curBase = getMasteryXpThreshold(level);
  const nextBase = getMasteryXpThreshold(level + 1);
  const span = Math.max(1, nextBase - curBase);
  const pct = Math.min(100, Math.max(0, Math.round(((xp - curBase) / span) * 100)));
  return { level, currentXp: xp - curBase, nextThreshold: span, pct };
}

// ============================================================================
// 6. DAILY CHALLENGE RUN (IL-VJAĠĠ TAL-ĠURNATA)
// ============================================================================

export interface DailyChallengeSpec {
  dateKey: string;
  seed: string;
  mapId: MapId;
  gameMode: GameModeId;
  classId: ClassId;
  difficulty: DifficultyId;
  nightMode: boolean;
  mutators: MutatorId[];
  bonusStipendju: number;
}

const DAILY_MAPS: MapId[] = ['valletta', 'uom', 'mcast_mosta', 'aldo_moro', 'rahal_gdid', 'rabat', 'marsa_park_ride'];
const DAILY_MODES: GameModeId[] = ['late_5m', 'standard_10m'];
const DAILY_CLASSES: ClassId[] = [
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
const DAILY_DIFFS: DifficultyId[] = ['rush_hour', 'xirokk', 'festa'];
const ALL_MUTATORS: MutatorId[] = [
  'rush_hour',
  'inflation',
  'double_boss',
  'drought',
  'elite_surge',
  'glass_commuter',
];

export function getDailyChallengeSpec(date = new Date()): DailyChallengeSpec {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const dateKey = `${y}-${m}-${d}`;
  const rng = new SeededRNG(`DAILY-${dateKey}`);
  const mapId = rng.pick(DAILY_MAPS);
  const gameMode = rng.pick(DAILY_MODES);
  const classId = rng.pick(DAILY_CLASSES);
  const difficulty = rng.pick(DAILY_DIFFS);
  const nightMode = rng.chance(0.45);
  const m1 = rng.pick(ALL_MUTATORS);
  const rem = ALL_MUTATORS.filter((x) => x !== m1);
  const m2 = rng.pick(rem);
  return {
    dateKey,
    seed: `DAILY-${dateKey.replaceAll('-', '')}`,
    mapId,
    gameMode,
    classId,
    difficulty,
    nightMode,
    mutators: [m1, m2],
    bonusStipendju: 220,
  };
}

// ============================================================================
// 7. ACHIEVEMENTS (MIDALJI TA' MALTA)
// ============================================================================

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'ach_first_commute',
    name: 'Bus Veteran',
    malteseTitle: 'Veteran tal-Linja',
    description: 'Win 10 commute runs across Malta.',
    icon: '🚌',
    stipendjuReward: 400,
    target: 10,
    getProgress: (s) => s.totalVictories,
  },
  {
    id: 'ach_slayer_500',
    name: 'Triton Crowdbuster',
    malteseTitle: 'Difensur tal-Funtana',
    description: 'Defeat 5,000 beggars & hustlers across all runs.',
    icon: '💥',
    stipendjuReward: 450,
    target: 5000,
    getProgress: (s) => s.lifetimeStats.totalKills,
  },
  {
    id: 'ach_slayer_3000',
    name: 'Island Legend',
    malteseTitle: 'Leġġenda ta’ Malta',
    description: 'Defeat 30,000 enemies lifetime.',
    icon: '⚔️',
    stipendjuReward: 1200,
    gearRewardId: 'gear_jackpot_crown',
    target: 30000,
    getProgress: (s) => s.lifetimeStats.totalKills,
  },
  {
    id: 'ach_boss_5',
    name: 'Union Negotiator',
    malteseTitle: 'Kaptan tal-Kjosk',
    description: 'Defeat 50 bosses across any maps.',
    icon: '👑',
    stipendjuReward: 550,
    target: 50,
    getProgress: (s) => s.lifetimeStats.totalBossKills,
  },
  {
    id: 'ach_elites_20',
    name: 'Elite Hunter',
    malteseTitle: 'Kaċċatur tal-Elites',
    description: 'Defeat 200 glowing Elite enemies.',
    icon: '⚡',
    stipendjuReward: 600,
    target: 200,
    getProgress: (s) => s.elitesKilled,
  },
  {
    id: 'ach_chests_5',
    name: 'Treasure Hoarder',
    malteseTitle: 'Teżorier tat-Terminus',
    description: 'Open 50 wooden Boss Chests.',
    icon: '🧰',
    stipendjuReward: 600,
    target: 50,
    getProgress: (s) => s.bossChestsOpened,
  },
  {
    id: 'ach_fish_storm',
    name: 'Weathering Lampuki Rain',
    malteseTitle: 'Ħut mis-Sema',
    description: 'Survive 30 Torrential Fish Rain storms.',
    icon: '🐟',
    stipendjuReward: 550,
    target: 30,
    getProgress: (s) => s.fishStormsSurvived,
  },
  {
    id: 'ach_oz_sofra_3',
    name: 'Oz Sofra Regular',
    malteseTitle: 'Klijent ta’ Oz Sofra',
    description: 'Accept 30 risky kebab pacts at Oz Sofra.',
    icon: '🥙',
    stipendjuReward: 550,
    target: 30,
    getProgress: (s) => s.ozSofraDealsTaken,
  },
  {
    id: 'ach_streak_100',
    name: 'Festa Fever!',
    malteseTitle: 'Ġenn tal-Festa',
    description: 'Reach a 500× Kill Streak inside a single run.',
    icon: '🎆',
    stipendjuReward: 700,
    target: 500,
    getProgress: (s) => s.maxKillStreak,
  },
  {
    id: 'ach_rabat_20',
    name: 'Is-Serkin Marathon',
    malteseTitle: 'Maratona tar-Rabat',
    description: 'Reach Wave 25+ in Endless mode.',
    icon: '🥐',
    stipendjuReward: 800,
    target: 25,
    getProgress: (s) => s.lifetimeStats.bestEndlessWave,
  },
  {
    id: 'ach_night_win',
    name: 'Torchbearer',
    malteseTitle: 'Re tal-Lejl',
    description: 'Win 10 runs in Night Mode.',
    icon: '🌙',
    stipendjuReward: 750,
    target: 10,
    getProgress: (s) =>
      Math.max(s.nightVictories ?? 0, s.runHistory.filter((r) => r.victory && r.nightMode).length),
  },
  {
    id: 'ach_daily_done',
    name: 'Daily Punctuality',
    malteseTitle: 'Fil-Ħin Kull Ġurnata',
    description: 'Complete a Daily Challenge run.',
    icon: '📅',
    stipendjuReward: 350,
    target: 1,
    getProgress: (s) => (s.dailyBest?.completed ? 1 : 0),
  },
  {
    id: 'ach_mastery_5',
    name: 'Senior Lecturer',
    malteseTitle: 'Master tal-Kors',
    description: 'Reach Mastery Level 10 with any MCAST student class.',
    icon: '🎓',
    stipendjuReward: 750,
    target: 10,
    getProgress: (s) =>
      Math.max(1, ...Object.values(s.classMastery ?? {}).map((m) => m?.level ?? 1)),
  },
  {
    id: 'ach_gambler',
    name: 'National Lottery VIP',
    malteseTitle: 'Xxurtjat',
    description: 'Win 10 times on Scratch Cards or Super 5 draws.',
    icon: '🎟️',
    stipendjuReward: 480,
    target: 10,
    getProgress: (s) =>
      Math.max(
        s.gambleWins ?? 0,
        (s.scratchCards ?? []).filter((c) => c.claimed && c.outcomeKind !== 'loss').length +
          (s.super5?.history ?? []).filter((h) => (h.payoutStipendju ?? 0) > 0 || Boolean(h.prizeItemId)).length
      ),
  },
];

// ============================================================================
// 8. CO-OP MALTESE QUICK CALLOUTS
// ============================================================================

export const COOP_CALLOUTS = [
  { key: '1', label: 'Ejja hawn!', text: '👋 Ejja hawn! Over here!', color: 0x57d4ff },
  { key: '2', label: 'Boss!', text: '⚠️ Attent! Boss incoming!', color: 0xff5c58 },
  { key: '3', label: 'Għinni!', text: '🆘 Għinni ħi! Need help!', color: 0xffe066 },
  { key: '4', label: 'Grazzi!', text: '🙏 Grazzi sabiħ! Cheers!', color: 0x3ef29b },
] as const;
