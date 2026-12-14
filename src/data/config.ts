import type {
  DifficultyConfig,
  DifficultyId,
  EvolutionId,
  GameModeId,
  MetaUpgradeConfig,
  MetaUpgradeId,
  RelicId,
  SaveData,
  StudentClassConfig,
  ClassId,
  UpgradeRarity,
  WeaponId,
  ZoneConfig,
} from '../types';

export interface GameModeDef {
  id: GameModeId;
  label: string;
  shortLabel: string;
  durationSec: number;
  icon: string;
  paceMult: number;
  category?: 'standard' | 'ghal_pjacir';
  isFunMode?: boolean;
}

export type FunModeId = 'ghal_pjacir_fish' | 'ghal_pjacir_buildings';

export function isFunSurvivalMode(mode: GameModeId): mode is FunModeId {
  return mode === 'ghal_pjacir_fish' || mode === 'ghal_pjacir_buildings';
}

export type FunModeMilestone =
  | { timeSec: number; kind: 'gear'; gearId: string; label: string; icon: string }
  | { timeSec: number; kind: 'class'; classId: ClassId; label: string; icon: string };

export const FUN_MODE_MILESTONES: Record<FunModeId, FunModeMilestone[]> = {
  ghal_pjacir_fish: [
    { timeSec: 120, kind: 'gear', gearId: 'gear_fish_souwester', label: "Marsaxlokk Sou'wester", icon: '🎩' },
    { timeSec: 300, kind: 'gear', gearId: 'gear_fish_wellies', label: 'Harbour Rain Wellies', icon: '🥾' },
    { timeSec: 480, kind: 'gear', gearId: 'gear_golden_lampuka', label: 'Golden Lampuka Pendant', icon: '🐟' },
    { timeSec: 600, kind: 'class', classId: 'angler', label: 'Angler (Sajjied) Class', icon: '🎣' },
  ],
  ghal_pjacir_buildings: [
    { timeSec: 120, kind: 'gear', gearId: 'gear_site_hivis', label: 'Malta Site Hi-Vis Vest', icon: '🦺' },
    { timeSec: 300, kind: 'gear', gearId: 'gear_steel_boots', label: 'Steel-Toe Site Boots', icon: '🥾' },
    { timeSec: 480, kind: 'gear', gearId: 'gear_golden_hardhat', label: 'Golden Contractor Hard Hat', icon: '⛑️' },
    { timeSec: 600, kind: 'class', classId: 'construction', label: 'Construction Worker Class', icon: '🏗️' },
  ],
};

export const FUN_BOSS_WAVE_INTERVAL_SEC = 90;
export const FUN_BOSS_WAVE_DURATION_SEC = 20;

export interface FunFishBossWaveSpec {
  name: string;
  fishScale: number;
  spawnInterval: number;
  volley: number;
  fallDur: number;
  impactDmg: number;
  splashDmg: number;
  impactRadius: number;
}

export interface FunBuildingBossWaveSpec {
  name: string;
  floors: number;
  buildingScale: number;
  spawnInterval: number;
  volley: number;
  warnDur: number;
  fallDur: number;
  damage: number;
  hitRadius: number;
}

export function getFunBossWaveSpec(mode: 'ghal_pjacir_fish', waveNumber: number): FunFishBossWaveSpec;
export function getFunBossWaveSpec(mode: 'ghal_pjacir_buildings', waveNumber: number): FunBuildingBossWaveSpec;
export function getFunBossWaveSpec(mode: FunModeId, waveNumber: number): FunFishBossWaveSpec | FunBuildingBossWaveSpec;
export function getFunBossWaveSpec(mode: FunModeId, waveNumber: number): FunFishBossWaveSpec | FunBuildingBossWaveSpec {
  const w = Math.max(1, Math.floor(waveNumber));
  if (mode === 'ghal_pjacir_fish') {
    if (w === 1) {
      return {
        name: '🦈 Pixxispada Barrage',
        fishScale: 2.3,
        spawnInterval: 1.35,
        volley: 1,
        fallDur: 0.95,
        impactDmg: 36,
        splashDmg: 14,
        impactRadius: 2.9,
      };
    }
    if (w === 2) {
      return {
        name: '🐋 Megalampuka Deluge',
        fishScale: 2.75,
        spawnInterval: 1.1,
        volley: 2,
        fallDur: 0.88,
        impactDmg: 42,
        splashDmg: 17,
        impactRadius: 3.4,
      };
    }
    const extra = w - 3;
    return {
      name: '👑 Re tal-Baħar Tempest',
      fishScale: Math.min(3.7, 3.1 + extra * 0.16),
      spawnInterval: Math.max(0.62, 0.96 - extra * 0.08),
      volley: Math.min(3, 2 + Math.floor(extra / 2)),
      fallDur: Math.max(0.68, 0.84 - extra * 0.03),
      impactDmg: 48 + extra * 5,
      splashDmg: 20 + extra * 2,
      impactRadius: Math.min(4.4, 3.7 + extra * 0.16),
    };
  }

  if (w === 1) {
    return {
      name: '🏢 Portomaso Tower Drop',
      floors: 8,
      buildingScale: 0.78,
      spawnInterval: 2.55,
      volley: 1,
      warnDur: 0.95,
      fallDur: 1.28,
      damage: 44,
      hitRadius: 8.2,
    };
  }
  if (w === 2) {
    return {
      name: '🏙️ Mercury High-Rise Collapse',
      floors: 11,
      buildingScale: 0.86,
      spawnInterval: 2.15,
      volley: 1,
      warnDur: 0.9,
      fallDur: 1.2,
      damage: 52,
      hitRadius: 8.9,
    };
  }
  const extra = w - 3;
  return {
    name: '🏗️ Mega Development Boom',
    floors: Math.min(18, 13 + extra * 2),
    buildingScale: Math.min(0.98, 0.9 + extra * 0.02),
    spawnInterval: Math.max(1.35, 1.95 - extra * 0.14),
    volley: Math.min(2, 1 + Math.floor((extra + 1) / 2)),
    warnDur: Math.max(0.74, 0.88 - extra * 0.03),
    fallDur: Math.max(0.96, 1.15 - extra * 0.04),
    damage: 58 + extra * 6,
    hitRadius: Math.min(9.8, 9.2 + extra * 0.15),
  };
}

export const GAME_MODES: Record<GameModeId, GameModeDef> = {
  late_5m: {
    id: 'late_5m',
    label: 'Qiegħed/a Tard (5m)',
    shortLabel: '5m Tard',
    durationSec: 300,
    icon: '🏃',
    paceMult: 1.55,
    category: 'standard',
  },
  standard_10m: {
    id: 'standard_10m',
    label: 'Standard (10m)',
    shortLabel: '10m',
    durationSec: 600,
    icon: '🚌',
    paceMult: 1.0,
    category: 'standard',
  },
  long_20m: {
    id: 'long_20m',
    label: 'Endurance (20m)',
    shortLabel: '20m',
    durationSec: 1200,
    icon: '⏱️',
    paceMult: 0.95,
    category: 'standard',
  },
  endless: {
    id: 'endless',
    label: 'Endless',
    shortLabel: 'Endless',
    durationSec: 0,
    icon: '♾️',
    paceMult: 1.0,
    category: 'standard',
  },
  ghal_pjacir_fish: {
    id: 'ghal_pjacir_fish',
    label: 'Għal Pjaċir: Xita tal-Ħut',
    shortLabel: 'Xita tal-Ħut',
    durationSec: 0,
    icon: '🐟',
    paceMult: 1.0,
    category: 'ghal_pjacir',
    isFunMode: true,
  },
  ghal_pjacir_buildings: {
    id: 'ghal_pjacir_buildings',
    label: 'Għal Pjaċir: Xita tal-Blokki',
    shortLabel: 'Xita tal-Blokki',
    durationSec: 0,
    icon: '🏗️',
    paceMult: 1.0,
    category: 'ghal_pjacir',
    isFunMode: true,
  },
};

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  festa: {
    id: 'festa',
    name: 'Festa',
    malteseName: 'Il-Festa',
    badge: 'Chill',
    description:
      'Sunny Sunday morning near Triton Fountain. Fewer hustlers on the plaza and softer hits.',
    enemyHpMult: 0.8,
    enemyDmgMult: 0.8,
    enemySpeedMult: 0.92,
    spawnRateMult: 0.85,
    stipendjuMult: 1.0,
    color: '#2eb872',
  },
  rush_hour: {
    id: 'rush_hour',
    name: 'Rush Hour',
    malteseName: 'Ħin il-Linja',
    badge: 'Standard',
    description:
      '08:00 Valletta commute. Packed bus bays, persistent beggars, classic rogue-like balance.',
    enemyHpMult: 1.0,
    enemyDmgMult: 1.0,
    enemySpeedMult: 1.0,
    spawnRateMult: 1.0,
    stipendjuMult: 1.25,
    color: '#0f9b8e',
  },
  xirokk: {
    id: 'xirokk',
    name: 'Xirokk',
    malteseName: 'Riħ Xlokk',
    badge: 'Hard',
    description:
      'Sweltering south-east wind. Faster, tougher crowds cornering you down to the terminal.',
    enemyHpMult: 1.35,
    enemyDmgMult: 1.35,
    enemySpeedMult: 1.15,
    spawnRateMult: 1.2,
    stipendjuMult: 1.65,
    color: '#e08b26',
  },
  stipendju_day: {
    id: 'stipendju_day',
    name: 'Stipendju Day',
    malteseName: 'Ġurnata tal-Istipendju',
    badge: 'Chaos',
    description:
      'Word got out your MCAST stipend just dropped. Everyone in Valletta wants that €1.',
    enemyHpMult: 1.75,
    enemyDmgMult: 1.7,
    enemySpeedMult: 1.24,
    spawnRateMult: 1.38,
    stipendjuMult: 2.25,
    color: '#d93d3d',
  },
};

export const STUDENT_CLASSES: Record<ClassId, StudentClassConfig> = {
  sports: {
    id: 'sports',
    name: 'Sports Student',
    institute: 'MCAST ICS • BSc Sport, Exercise & Health',
    subtitle: 'Baseball Bat • High Endurance',
    description:
      'Athletic commuter carrying a heavy wooden baseball bat. Smashes entire crowds back.',
    primaryColor: 0x268f4c,
    accentColor: 0xffe066,
    hpBonus: 25,
    speedBonus: 1.0,
    critBonus: 0.08,
    dashCdrBonus: 0.18,
    startingEuros: 5,
    startingWeapon: 'baseball_bat',
    startingRelic: 'grip_tape',
    activeName: 'Sprint Tackle',
    activeDesc: 'High-speed shoulder dash forward that slams & knocks back nearby beggars.',
    activeCooldown: 9.5,
    unlockCost: 0,
  },
  engineering: {
    id: 'engineering',
    name: 'Engineering Student',
    institute: 'MCAST IET • BEng Mechanical & Electronics',
    subtitle: 'Workshop Slingshot • High Ħajja',
    description:
      'Built a precision workshop slingshot that fires piercing steel bolts across the square.',
    primaryColor: 0xd46f24,
    accentColor: 0xffc857,
    hpBonus: 30,
    speedBonus: 0.0,
    critBonus: 0.1,
    dashCdrBonus: 0,
    startingEuros: 4,
    startingWeapon: 'slingshot',
    startingRelic: 'steel_bearings',
    activeName: 'Kinnie Pressure Burst',
    activeDesc: 'Shakes a warm Kinnie bottle for a 360° sticky knockback blast that slows crowds.',
    activeCooldown: 11,
    unlockCost: 0,
  },
  ict: {
    id: 'ict',
    name: 'ICT Student',
    institute: 'MCAST IICT • BSc Software Development',
    subtitle: 'Fast Walk • Ghost Specialist',
    description:
      'Moves briskly with noise-cancelling headphones on. Starts with Brush-Off Wave.',
    primaryColor: 0x2a76d2,
    accentColor: 0x57d4ff,
    hpBonus: 0,
    speedBonus: 1.15,
    critBonus: 0.05,
    dashCdrBonus: 0.12,
    startingEuros: 5,
    startingWeapon: 'brush_off',
    startingRelic: 'earphones',
    activeName: 'Fake Phone Call',
    activeDesc: 'Drops a ringing phone decoy for 5s that lures & confuses nearby beggars.',
    activeCooldown: 12,
    unlockCost: 0,
  },
  agriculture: {
    id: 'agriculture',
    name: 'Agriculture Student',
    institute: 'MCAST IAS • Centre of Agriculture (Qormi)',
    subtitle: 'Maltese Hoe • Tilled Earth DoT',
    description:
      'Sweeps a heavy Maltese iron hoe across crowds in front and tills damaging soil patches.',
    primaryColor: 0x5a7d32,
    accentColor: 0xd9a74a,
    hpBonus: 20,
    speedBonus: 0.2,
    critBonus: 0.06,
    dashCdrBonus: 0.06,
    startingEuros: 5,
    startingWeapon: 'hoe',
    startingRelic: 'fertile_soil',
    activeName: 'Tilled Earth',
    activeDesc: 'Slams your hoe down to create a fertile dirt patch beneath you that slows & damages beggars over time.',
    activeCooldown: 10.5,
    unlockCost: 6000,
  },
  science: {
    id: 'science',
    name: 'Applied Science Student',
    institute: 'MCAST IAS • BSc Applied Chemistry',
    subtitle: 'Lab Flasks • Area Control',
    description:
      'Hurls bubbling non-toxic lab flasks that shatter into slowing, damaging puddles.',
    primaryColor: 0x168078,
    accentColor: 0x52f7a2,
    hpBonus: 10,
    speedBonus: 0.3,
    critBonus: 0.05,
    dashCdrBonus: 0.05,
    startingEuros: 5,
    startingWeapon: 'lab_flask',
    startingRelic: 'bunsen_catalyst',
    activeName: 'Lab Mist Cloud',
    activeDesc: 'Releases a wide fizzing mist that confuses and slows surrounding crowds.',
    activeCooldown: 11.5,
    unlockCost: 8000,
  },
  art: {
    id: 'art',
    name: 'Creative Arts Student',
    institute: 'MCAST ICA • BA Graphic Design (Mosta)',
    subtitle: 'Crit & Dash Mobility',
    description:
      'Agile commuter armed with sticky Kinnie fizz and a lucky Luzzu Eye charm for rapid crits.',
    primaryColor: 0x9b3db8,
    accentColor: 0xff70a6,
    hpBonus: -5,
    speedBonus: 0.85,
    critBonus: 0.14,
    dashCdrBonus: 0.25,
    startingEuros: 5,
    startingWeapon: 'kinnie_spray',
    startingRelic: 'luzzu_eye',
    activeName: 'Sketch Sprint',
    activeDesc: 'Instant super-dash burst leaving dazzling foam gusts that stun pursuers.',
    activeCooldown: 9,
    unlockCost: 9000,
  },
  business: {
    id: 'business',
    name: 'Business Student',
    institute: 'MCAST IBMC • BA Business Enterprise',
    subtitle: 'Starts with €15 • Coin Tactics',
    description:
      'Always keeps exact loose change for the bus and kiosks. Pelts crowds with stinging 10c coins.',
    primaryColor: 0x18886e,
    accentColor: 0xf4c842,
    hpBonus: 10,
    speedBonus: 0.25,
    critBonus: 0.06,
    dashCdrBonus: 0.05,
    startingEuros: 15,
    startingWeapon: 'coin_toss',
    startingRelic: 'mcast_id',
    activeName: 'Loose Change Scatter',
    activeDesc: 'Flings a glittering ring of decoys that distract beggars to scramble for coins.',
    activeCooldown: 13,
    unlockCost: 11000,
  },
  maritime: {
    id: 'maritime',
    name: 'Maritime Student',
    institute: 'MCAST Centre for Maritime Studies • Deck Ops',
    subtitle: 'Anchor Hook • Harbour Grit',
    description:
      'Trained for rough Mediterranean swells. Sweeps a heavy maritime boat hook around you.',
    primaryColor: 0x1d4b7a,
    accentColor: 0xf5c644,
    hpBonus: 25,
    speedBonus: 0.2,
    critBonus: 0.06,
    dashCdrBonus: 0.05,
    startingEuros: 6,
    startingWeapon: 'maritime_hook',
    startingRelic: 'harbour_rope',
    activeName: 'Harbour Foghorn',
    activeDesc: 'Sounds a deafening ferry horn, knocking back & confusing all beggars around you.',
    activeCooldown: 11,
    unlockCost: 13000,
  },
  health: {
    id: 'health',
    name: 'Nursing & Health Student',
    institute: 'MCAST ICS • BSc Nursing Studies',
    subtitle: 'Self-Heal • Acoustic Pulse',
    description:
      'Durable student with warm Pastizzi recovery and radial pulse waves to clear space.',
    primaryColor: 0xb8375a,
    accentColor: 0xffb3c6,
    hpBonus: 40,
    speedBonus: 0.15,
    critBonus: 0.04,
    dashCdrBonus: 0.08,
    startingEuros: 6,
    startingWeapon: 'noise_pulse',
    startingRelic: 'pastizzi_pouch',
    activeName: 'Adrenaline Shot',
    activeDesc: 'Restores 35 Ħajja HP immediately and pushes nearby beggars away.',
    activeCooldown: 13,
    unlockCost: 15000,
  },
  angler: {
    id: 'angler',
    name: 'Angler (Sajjied)',
    institute: 'Marsaxlokk Harbour • Lampuki Fleet',
    subtitle: 'Fishing Rod • Storm Dodge Champion',
    description:
      'Seasoned Marsaxlokk fisherman armed with a whipping Lampuki rod and lucky tackle box.',
    primaryColor: 0x1e6b8c,
    accentColor: 0xf2c94c,
    hpBonus: 15,
    speedBonus: 0.55,
    critBonus: 0.16,
    dashCdrBonus: 0.15,
    startingEuros: 5,
    startingWeapon: 'fishing_rod',
    startingRelic: 'tackle_box',
    activeName: 'Cast Net Surge',
    activeDesc: 'Whips a weighted harbour cast-net outward, snaring and slamming nearby crowds.',
    activeCooldown: 11,
    unlockCost: 0,
    unlockRequirement: 'Survive 10:00 in Għal Pjaċir: Xita tal-Ħut',
  },
  construction: {
    id: 'construction',
    name: 'Construction Worker',
    institute: 'Maltese Site Crew • Crane & Limestone Ops',
    subtitle: 'Pneumatic Jackhammer • Iron Hard Hat',
    description:
      'Heavy-duty site veteran carrying a rattling pneumatic jackhammer and crane-calling radio.',
    primaryColor: 0xe68a1e,
    accentColor: 0xf5d033,
    hpBonus: 55,
    speedBonus: 0.05,
    critBonus: 0.06,
    dashCdrBonus: 0.05,
    startingEuros: 6,
    startingWeapon: 'jackhammer',
    startingRelic: 'hard_hat',
    activeName: 'Site Tremor Slam',
    activeDesc: 'Drives the jackhammer into the limestone for a massive seismic shockwave & stun.',
    activeCooldown: 12,
    unlockCost: 0,
    unlockRequirement: 'Survive 10:00 in Għal Pjaċir: Xita tal-Blokki',
  },
};

export const META_UPGRADES: Record<MetaUpgradeId, MetaUpgradeConfig> = {
  max_hp: {
    id: 'max_hp',
    name: 'Ħajja (Vitality)',
    subtitle: 'Max Health Pool',
    description: '+15 Max Ħajja per rank so you can shrug off more guilt-trips.',
    maxRank: 5,
    baseCost: 150,
    costStep: 150,
    perRankValue: 15,
  },
  damage: {
    id: 'damage',
    name: 'Qawwa tal-Ktieb',
    subtitle: 'All Weapon Damage',
    description: '+6% all weapon & skill damage per rank.',
    maxRank: 5,
    baseCost: 220,
    costStep: 220,
    perRankValue: 0.06,
  },
  attack_speed: {
    id: 'attack_speed',
    name: 'Ħeffa tal-Idejn',
    subtitle: 'Attack & Skill Haste',
    description: '-4% weapon & skill cooldowns per rank.',
    maxRank: 5,
    baseCost: 240,
    costStep: 240,
    perRankValue: 0.04,
  },
  area_size: {
    id: 'area_size',
    name: 'Spazju tal-Pjazza',
    subtitle: 'Weapon & Aura Size',
    description: '+6% attack area, splash radius & swing width per rank.',
    maxRank: 5,
    baseCost: 220,
    costStep: 200,
    perRankValue: 0.06,
  },
  armor: {
    id: 'armor',
    name: 'Ġilda Ħoxna',
    subtitle: 'Damage Reduction',
    description: '+1 flat Armor per rank against beggar hits.',
    maxRank: 5,
    baseCost: 250,
    costStep: 250,
    perRankValue: 1,
  },
  hp_regen: {
    id: 'hp_regen',
    name: 'Nifs Kiesaħ',
    subtitle: 'Passive Recovery',
    description: '+0.4 Ħajja HP regenerated per second per rank.',
    maxRank: 5,
    baseCost: 200,
    costStep: 200,
    perRankValue: 0.4,
  },
  move_speed: {
    id: 'move_speed',
    name: 'Pass Mgħaġġel',
    subtitle: 'Brisk Valletta Stride',
    description: '+5% movement speed per rank down to the bus bays.',
    maxRank: 5,
    baseCost: 200,
    costStep: 180,
    perRankValue: 0.05,
  },
  pickup_radius: {
    id: 'pickup_radius',
    name: 'Kalamita tal-Ewro',
    subtitle: 'Pickup Magnet Reach',
    description: '+18% XP, Euro & BCRS pickup magnet radius per rank.',
    maxRank: 5,
    baseCost: 180,
    costStep: 160,
    perRankValue: 0.18,
  },
  xp_gain: {
    id: 'xp_gain',
    name: 'Noti tal-Lezzjoni',
    subtitle: 'EXP Multiplier',
    description: '+8% EXP gained from gems per rank.',
    maxRank: 5,
    baseCost: 220,
    costStep: 220,
    perRankValue: 0.08,
  },
  weapon_slots: {
    id: 'weapon_slots',
    name: 'Baskett Dopjju',
    subtitle: 'Extra Weapon Slot',
    description: '+1 extra Weapon Slot per rank (4 base → up to 6!).',
    maxRank: 2,
    baseCost: 850,
    costStep: 1150,
    perRankValue: 1,
  },
  accessory_slots: {
    id: 'accessory_slots',
    name: 'Bwied tal-Aċċessorji',
    subtitle: 'Extra Accessory Slot',
    description: '+1 extra Accessory Slot per rank (4 base → up to 6!).',
    maxRank: 2,
    baseCost: 750,
    costStep: 1050,
    perRankValue: 1,
  },
  rerolls: {
    id: 'rerolls',
    name: 'Reroll tal-Karti',
    subtitle: 'Draft Rerolls',
    description: '+1 extra Level-Up Reroll per run per rank.',
    maxRank: 5,
    baseCost: 250,
    costStep: 250,
    perRankValue: 1,
  },
  banishes: {
    id: 'banishes',
    name: 'Blokk tal-Għażla',
    subtitle: 'Draft Banishes',
    description: '+1 extra Level-Up Banish per run per rank.',
    maxRank: 5,
    baseCost: 250,
    costStep: 250,
    perRankValue: 1,
  },
  revival: {
    id: 'revival',
    name: 'Tal-Linja li Jmiss',
    subtitle: 'Second Wind Revival',
    description: 'Revive once per run at 50% Ħajja with a shockwave blast!',
    maxRank: 1,
    baseCost: 1400,
    costStep: 0,
    perRankValue: 1,
  },
  last_chance: {
    id: 'last_chance',
    name: 'L-Aħħar Ċans',
    subtitle: 'Death-Defying Clutch',
    description: 'Survive one killing blow per run at 1 Ħajja HP. Triggers before extra lives and cannot be reapplied once used.',
    maxRank: 1,
    baseCost: 4500,
    costStep: 0,
    perRankValue: 1,
  },
  extra_life: {
    id: 'extra_life',
    name: 'Ħajja Żejda',
    subtitle: 'Second Life (1/8 Max HP)',
    description: 'Grants a second life per run. Upon respawning, your Max Ħajja is cut down to 1/8th of the original.',
    maxRank: 1,
    baseCost: 6500,
    costStep: 0,
    perRankValue: 1,
  },
  crowd_curse: {
    id: 'crowd_curse',
    name: 'Folla tal-Festa',
    subtitle: 'Enemy Swarm & EXP',
    description: '+15% Number of Enemies & +10% EXP Gain per rank for faster leveling.',
    maxRank: 5,
    baseCost: 240,
    costStep: 240,
    perRankValue: 0.15,
  },
  starting_euro: {
    id: 'starting_euro',
    name: 'Bwiet Fondi',
    subtitle: 'Pocket Change',
    description: '+€4 starting cash at Triton Fountain per rank.',
    maxRank: 5,
    baseCost: 180,
    costStep: 160,
    perRankValue: 4,
  },
  stipendju_bonus: {
    id: 'stipendju_bonus',
    name: 'Stipendju Bonus',
    subtitle: 'MCAST Grant Boost',
    description: '+15% Stipendju earned from every run per rank.',
    maxRank: 5,
    baseCost: 200,
    costStep: 200,
    perRankValue: 0.15,
  },
  luck: {
    id: 'luck',
    name: 'Xorti tal-Pastizzi',
    subtitle: 'Crit & Drop Luck',
    description: '+4% Crit chance & better Pastizzi/BCRS/Skateboard drop rates per rank.',
    maxRank: 5,
    baseCost: 220,
    costStep: 200,
    perRankValue: 0.04,
  },
  extra_max_level: {
    id: 'extra_max_level',
    name: 'Livell Extra',
    subtitle: '+Max Weapon & Accessory Level',
    description: 'Raises max Weapon Lv (+1/rank up to 13) & Accessory Lv (+1/rank up to 8).',
    maxRank: 3,
    baseCost: 550,
    costStep: 650,
    perRankValue: 1,
  },
  rarity_luck: {
    id: 'rarity_luck',
    name: 'Xorti tad-Duluri',
    subtitle: 'Upgrade Card Rarity',
    description: '+20% Rarity Modifier per rank for rolling "Ostja, tajjeb!" & "Tad-duluri!" cards.',
    maxRank: 5,
    baseCost: 280,
    costStep: 260,
    perRankValue: 0.2,
  },
  powerup_freq: {
    id: 'powerup_freq',
    name: 'Festa tad-Drops',
    subtitle: 'Power-Up Drop Frequency',
    description: '+10% street Power-Up spawn chance (Horses, Bricks, Fireworks, Imqaret) per rank.',
    maxRank: 5,
    baseCost: 240,
    costStep: 240,
    perRankValue: 0.1,
  },
};

export function getTotalMetaRanks(save: SaveData): number {
  let sum = 0;
  for (const val of Object.values(save.metaUpgrades)) {
    sum += Number(val) || 0;
  }
  return sum;
}

export function getMetaUpgradeCost(id: MetaUpgradeId, save: SaveData): number {
  const cfg = META_UPGRADES[id];
  const rank = save.metaUpgrades[id] ?? 0;
  const totalRanks = getTotalMetaRanks(save);
  const raw = cfg.baseCost + rank * cfg.costStep;
  return Math.round(raw * (1 + totalRanks * 0.1));
}

export const LOCKED_CLASS_EXCLUSIVE_WEAPONS: Partial<Record<WeaponId, ClassId>> = {
  hoe: 'agriculture',
  lab_flask: 'science',
  kinnie_spray: 'art',
  coin_toss: 'business',
  maritime_hook: 'maritime',
  noise_pulse: 'health',
  festa_petard: 'art',
  prickly_pear: 'agriculture',
  fishing_rod: 'angler',
  jackhammer: 'construction',
};

export const LOCKED_CLASS_EXCLUSIVE_RELICS: Partial<Record<RelicId, ClassId>> = {
  fertile_soil: 'agriculture',
  bunsen_catalyst: 'science',
  luzzu_eye: 'art',
  mcast_id: 'business',
  harbour_rope: 'maritime',
  pastizzi_pouch: 'health',
  tackle_box: 'angler',
  hard_hat: 'construction',
};

export const LOCKED_CLASS_EXCLUSIVE_EVOS: Partial<Record<EvolutionId, ClassId>> = {
  golden_harvest: 'agriculture',
  valletta_lab_spill: 'science',
  festa_sugar_rush: 'art',
  golden_euro_rain: 'business',
  harbour_anchor: 'maritime',
  grand_festa_finale: 'art',
  honey_thorn_storm: 'agriculture',
};

export function isWeaponUnlocked(id: WeaponId, save: SaveData): boolean {
  const reqClass = LOCKED_CLASS_EXCLUSIVE_WEAPONS[id];
  return !reqClass || save.unlockedClasses.includes(reqClass);
}

export function isRelicUnlocked(id: RelicId, save: SaveData): boolean {
  const reqClass = LOCKED_CLASS_EXCLUSIVE_RELICS[id];
  return !reqClass || save.unlockedClasses.includes(reqClass);
}

export function isEvolutionUnlocked(id: EvolutionId, save: SaveData): boolean {
  const reqClass = LOCKED_CLASS_EXCLUSIVE_EVOS[id];
  return !reqClass || save.unlockedClasses.includes(reqClass);
}

export interface RarityTierSpec {
  id: UpgradeRarity;
  label: string;
  mult: number;
  bonusSteps: number;
  color: string;
}

export const RARITY_TIERS: Record<UpgradeRarity, RarityTierSpec> = {
  common: {
    id: 'common',
    label: 'Uwijja.',
    mult: 1.0,
    bonusSteps: 1,
    color: '#9db4cc',
  },
  uncommon: {
    id: 'uncommon',
    label: 'Mhux ħażin...',
    mult: 1.12,
    bonusSteps: 1,
    color: '#34d6c4',
  },
  rare: {
    id: 'rare',
    label: 'Ostja, tajjeb!',
    mult: 1.26,
    bonusSteps: 1,
    color: '#d96bff',
  },
  legendary: {
    id: 'legendary',
    label: 'Tad-duluri!',
    mult: 1.48,
    bonusSteps: 2,
    color: '#ffd94a',
  },
  evolution: {
    id: 'evolution',
    label: 'EVOLUZZJONI!',
    mult: 1.0,
    bonusSteps: 1,
    color: '#ff9f43',
  },
};

export const RUN_DURATION_SEC = 600;
export const BOSS_INTERVAL_SEC = 120;

export const ZONES: ZoneConfig[] = [
  {
    index: 0,
    name: 'Pjazza tat-Tritoni',
    subtitle: 'Triton Fountain Plaza — Hold out until 04:00',
    waves: [1, 2, 3],
    bossType: 'boss_smoker',
    bossName: 'Toni tas-Sigaretti',
    zMin: -30,
    zMax: 6.8,
  },
  {
    index: 1,
    name: 'Ir-Roundabout u l-Kjoskijiet',
    subtitle: 'Turnaround Loop & Stairs — Hold out until 08:00',
    waves: [4, 5, 6],
    bossType: 'boss_triton',
    bossName: 'Ċikku tat-Tritoni',
    zMin: -30,
    zMax: 26.2,
  },
  {
    index: 2,
    name: 'It-Terminus — Bay A4',
    subtitle: 'Valletta Bus Canyon • Route 82 arrives at 10:00',
    waves: [7, 8, 9],
    bossType: 'boss_terminus',
    bossName: 'Ir-Re tat-Terminus',
    zMin: -30,
    zMax: 50.8,
  },
];

export const BASE_PLAYER_STATS = {
  maxHp: 110,
  speed: 8.6,
  pickupRadius: 3.6,
  dashCooldown: 2.3,
};
