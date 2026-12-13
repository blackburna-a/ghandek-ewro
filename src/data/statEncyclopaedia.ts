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
    cap: 'WeaponRarityMult capped at 1.65×; RelicRarityMult capped at 1.45×; relic per-level scale is +22%/lv',
    interactions:
      'Additive across permanent Stipendju (+6%/rank), level scaling (+0.6%/lv), relics, Terranova/Gamble gear, and Maypole meal buffs. Multiplies with Critical Damage on crit.',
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
    formula: 'Single Player earns 0.56× EXP with a gentle late-level curve targeting build maxing around 12–15 minutes; Co-op scales XP requirements higher',
    cap: 'No hard player level cap — EXP bar displays (MAX) once all equipped items & evolutions hit max rank',
    interactions:
      'Solo runs use 0.56× EXP gain and up to 1.45× late-level XPToNext ramp; Co-op lowers shared XP rate (2P: 0.5×, 3P: 0.25×, 4+P: 0.10×) to balance multi-player kill speed.',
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
  {
    id: 'set_bonuses',
    name: 'Item Set Bonuses (2pc & 3pc)',
    malteseName: 'Settijiet ta’ Tagħmir',
    category: 'Core Offense',
    formula: '5 Families (Festa, Street Food, Harbour, Campus Tech, Brawler) unlock passive 2-piece stats & active 3-piece combat procs',
    cap: 'Stacks cleanly alongside Evolutions across weapons & accessories in the same family',
    interactions:
      'Festa 3pc triggers crit petard blasts; Street Food 3pc spawns damaging grease slicks on food pickups; Harbour 3pc emits 6s tidal shockwaves; Campus Tech 3pc chains lightning every 8 attacks; Brawler 3pc builds up to +35% Damage while moving.',
    summary: 'Drafting weapons and accessories from matching families unlocks mid-run synergy spikes.',
  },
  {
    id: 'elite_modifiers',
    name: 'Elite Enemy Modifiers',
    malteseName: 'Għedewwa Elite',
    category: 'World & Enemy Scaling',
    formula: 'After 45s, ~11% of non-boss spawns (scaled by Xirokk Mutators) gain glowing colored rings & Elite traits',
    cap: 'Enraged (red) • Armoured (blue, 0.25× knockback) • Siphoning (purple, steals €1) • Volatile (orange, explodes on death)',
    interactions:
      'Elites drop double XP, bonus Euros, and higher chances of Pastizzi & cooking ingredients.',
    summary: 'Priority mid-wave threats with distinct colored ground rings and extra loot rewards.',
  },
  {
    id: 'weather_events',
    name: 'Fish Rain & Enemalta Powercuts',
    malteseName: 'Tempests & Qtugħ tad-Dawl',
    category: 'World & Enemy Scaling',
    formula: 'Every ~68s, alternating storms strike: Torrential Rain + Falling Fish (22s) or Enemalta Powercut (24s)',
    cap: 'Fish impact deals 12 DMG in 1.45m; Daytime Powercut gives -22% Speed & +18% CD; Night Blackout turns streetlamps off',
    interactions:
      'During a Night Powercut, city lights & lamp pools switch off while your directional flashlight cone stays illuminated. Surviving a Fish Rain counts toward Malta Medals!',
    summary: 'Dynamic weather hazards that test positioning during both day heatwaves and night blackouts.',
  },
  {
    id: 'oz_sofra_kebab',
    name: 'Oz Sofra Kebab Risk-Reward Shop',
    malteseName: 'Patti ta’ Oz Sofra',
    category: 'Utility & Progression',
    formula: 'Random mid-run Turkish kebab stall offering 4 permanent run Pacts (Strong Buff + Explicit Curse)',
    cap: 'Each deal may be accepted once per run; expires after 48 seconds if ignored',
    interactions:
      'Trade Max HP, Move Speed, incoming damage vulnerability, or Heal Drop rate for major Damage, Cooldown, Speed, or Euro surges.',
    summary: 'High-stakes kebab deals for aggressive builds willing to juggle sharp trade-offs.',
  },
  {
    id: 'mutators_daily_mastery',
    name: 'Xirokk Mutators, Mastery & Daily Challenge',
    malteseName: 'Mutaturi, Esperjenza & Sfida tal-Ġurnata',
    category: 'Utility & Progression',
    formula: 'Up to 6 toggleable Xirokk Mutators (+Stipendju & +Luck) • 10 Mastery Levels per class • Daily UTC Seed Run (+60% 🎓)',
    cap: 'Reaching Class Mastery Lv.5 unlocks an Alternate Special Skill selectable directly on your class card',
    interactions:
      'In Co-op, each unique course in the squad grants +5% XP Gain & +5% Damage Aura (up to +20%), reviving downed teammates triggers a knockback shockwave + 2.5s invuln, and keys 1–4 send Maltese callouts. Gamepads are auto-detected.',
    summary: 'Meta progression layers, daily seeded competition, co-op teamwork rewards, and controller support.',
  },
];
