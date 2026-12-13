export interface StatEncyclopaediaEntry {
  id: string;
  name: string;
  malteseName: string;
  category: 'Core Offense' | 'Defense & Sustain' | 'Utility & Progression' | 'World & Enemy Scaling';
  formula: string;
  cap: string;
  interactions: string;
  summary: string;
}

export const STAT_ENCYCLOPAEDIA: StatEncyclopaediaEntry[] = [
  {
    id: 'damage',
    name: 'Damage Multiplier',
    malteseName: 'Qawwa tal-Ħsara',
    category: 'Core Offense',
    formula: 'BaseWeaponDmg × WeaponRarityMult × (1 + StipendDamage + LevelBonus + Relics + Equipment + MealBuff)',
    cap: 'No hard cap (equipment bonuses capped modestly; relic per-level scale is +34%/lv)',
    interactions:
      'Additive across permanent Stipendju (+6%/rank), level scaling (+1.5%/lv), relics, Terranova/Gamble gear, and Maypole meal buffs. Multiplies with Critical Damage on crit.',
    summary: 'Increases damage dealt by all equipped weapons, evolutions, and class specials.',
  },
  {
    id: 'crit_chance',
    name: 'Critical Chance',
    malteseName: 'Ċans ta’ Daqqa Kritika',
    category: 'Core Offense',
    formula: '0.06 Base + ClassBonus + StipendLuck (+4%/rank) + Relics + Equipment + MealBuff',
    cap: 'Hard cap: 65% (0.65)',
    interactions:
      'Critical hits trigger Sharpshooter synergies (+45% Crit Damage with Slingshot/Coin Toss or +2 Pierce). Focused primarily in Salib ta’ Malta, Luzzu Eye Charm, Focus Specs, and gambling shades.',
    summary: 'Probability that any hit deals multiplied Critical Damage.',
  },
  {
    id: 'crit_damage',
    name: 'Critical Damage',
    malteseName: 'Ħsara Kritika',
    category: 'Core Offense',
    formula: '1.75× Base + Salib ta’ Malta (+18%/lv) + Equipment + Stuffat tal-Fenek Buff',
    cap: 'Softly bounded by available item sources (typically 1.75× – 3.4×)',
    interactions: 'Multiplies total post-multiplier weapon damage whenever a hit crits.',
    summary: 'Damage multiplier applied on critical hits.',
  },
  {
    id: 'attack_speed',
    name: 'Attack Speed / Cooldown Reduction',
    malteseName: 'Ħeffa u Cooldown',
    category: 'Core Offense',
    formula: 'FinalCooldown = WeaponLevelCooldown × CooldownMult (reduced additively/multiplicatively by Haste items)',
    cap: 'Minimum CooldownMult floor: 0.45× (max 55% cooldown reduction; Overpressure Chem gives an extra 0.9× post-cap factor)',
    interactions:
      'Reduced by Stipend Ħeffa (-4%/rank), Kinnie Bottle, Bus Schedule, Bunsen Catalyst, Kinnie Cooler, and Wudy Roll.',
    summary: 'Shortens time between automatic weapon attacks and reduces skill recharge wait.',
  },
  {
    id: 'area_size',
    name: 'Area & Reach Multiplier',
    malteseName: 'Daqs tal-Attakk',
    category: 'Core Offense',
    formula: 'BaseSwingOrBlast × WeaponAreaScale × PlayerAreaMult',
    cap: 'Hard cap: 2.40× PlayerAreaMult',
    interactions:
      'Expands melee arcs, chemical puddles, shockwaves, and projectile collision radii. Baseball Bat keeps base level reach tight while Grip Tape/Area still amplifies.',
    summary: 'Enlarges attack arcs, blasts, and splash zones without bloating early gameplay.',
  },
  {
    id: 'armor',
    name: 'Armor (Flat Reduction)',
    malteseName: 'Protezzjoni / Difiża',
    category: 'Defense & Sustain',
    formula: 'DamageTaken = max(2, Math.round(RawEnemyDamage - Armor))',
    cap: 'Hard cap: 18 Armor',
    interactions:
      'Subtracted flatly from normal incoming contact/projectile hits after difficulty & Night Mode (2×) multipliers (floor 2 HP). Ground hazard ticks bypass Armor (floor 1 HP).',
    summary: 'Reduces every hit taken by a fixed integer amount before HP loss.',
  },
  {
    id: 'hp_regen',
    name: 'HP Regeneration',
    malteseName: 'Riġenerazzjoni tal-Ħajja',
    category: 'Defense & Sustain',
    formula: 'Passive HP/sec = StipendRegen (+0.4/rank) + Pastizzi Pouch + Ħobż biż-Żejt + Gear + Torta Meal',
    cap: 'Practical build range: 0 – 6 HP/s',
    interactions: 'Ticks continuously each frame while alive, clamping at Max HP.',
    summary: 'Steadily restores Ħajja HP over time without needing Pastizzi drops.',
  },
  {
    id: 'move_speed',
    name: 'Movement Speed',
    malteseName: 'Veloċità tal-Mixi',
    category: 'Utility & Progression',
    formula: 'Base 8.6 × (1 + Stipend + Relics + Equipment + Meal + Cig(+22%) / Skate(+55%))',
    cap: 'Maximum Speed: 16.5 units/sec',
    interactions:
      'Combines multiplicative base modifiers with temporary Cigarette (+22% for 12s) and Skateboard (+55% for 13s) drops.',
    summary: 'Controls how quickly you kite crowds and reach bus bays or vendor events.',
  },
  {
    id: 'pickup_radius',
    name: 'Pickup Magnet Radius',
    malteseName: 'Raġġ tal-Kalamita',
    category: 'Utility & Progression',
    formula: 'Base 3.6 × StipendMagnet × Twistees × BCRS Pass × Equipment × Meal',
    cap: 'Softly bounded around ~11–13 units',
    interactions: 'Pulls XP gems, bundled Euro coins, ingredients, tickets, and healing drops toward the student.',
    summary: 'Attracts drops from further away so you collect XP without diving into swarms.',
  },
  {
    id: 'luck',
    name: 'Luck & Drop Quality',
    malteseName: 'Xorti',
    category: 'Utility & Progression',
    formula: 'StipendLuck (+0.04/rank) + Luzzu Eye + Equipment + Meal',
    cap: 'Softly bounded; feeds into Rarity Modifier and special drops',
    interactions:
      'Slightly lifts special pickup drops, Rare/Tad-Duluri card odds (+0.85× Luck contribution to RarityMod), and higher ingredient quality drop chances.',
    summary: 'Improves level-up rarity odds, food quality drops, and pickup drop quality during runs.',
  },
  {
    id: 'powerup_freq',
    name: 'Power-Up Frequency',
    malteseName: 'Frekwenza tal-Power-Ups',
    category: 'Utility & Progression',
    formula: 'BaseDropChance × PowerUpFreqMult (1 + Stipend(+10%/rank) + Kaxxa tal-Festa + Gear + Meal)',
    cap: 'Hard cap: 3.0× Base Drop Rate',
    interactions:
      'Scales spawn rates for Carrot Horse Stampede, Apartment Brick, Fireworks Box, Cigarette, Skateboard, and Imqaret drops after base rates were lowered.',
    summary: 'Specializes your build into triggering frequent chaotic street power-ups.',
  },
  {
    id: 'scaling_potency',
    name: 'Scaling Potency & Max Items',
    malteseName: 'Potenza tal-Livelli',
    category: 'Utility & Progression',
    formula: 'Unlimited player levels until every weapon, accessory & evolution is maxed; XPToNext scales each level & in Co-op',
    cap: 'No hard player level cap — EXP bar displays (MAX) once all equipped items & evolutions hit max rank',
    interactions:
      'Co-op increases per-player XP needed by lowering shared XP rate (2P: 0.5×, 3P: 0.25×, 4+P: 0.10×) to balance multi-player kill speed.',
    summary: 'Governs level-up pacing until your entire loadout is maxed out.',
  },
  {
    id: 'enemy_scaling',
    name: 'Enemy Scaling & Night Flashlight',
    malteseName: 'Qawwa tal-Għedewwa u d-Dawl',
    category: 'World & Enemy Scaling',
    formula: 'HP = Base × DiffMult × TimeCurve(0.5× early → ramp) × Co-opScale × (Night? 2× spawn, 2× dmg taken)',
    cap: 'Live mob caps keep frames smooth (95–125 mobile, 145–195 desktop)',
    interactions:
      'In Night Mode, enemies inside your forward Flashlight cone (range 15.5, 28° half-angle) take 1.25× damage per attacker without co-op stacking.',
    summary: 'Governs enemy toughness across minutes, Endless waves, Co-op players, and Night Mode.',
  },
];
