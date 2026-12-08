import type {
  EvolutionDef,
  EvolutionId,
  RelicDef,
  RelicId,
  RouteOption,
  ShopItem,
  WeaponDef,
  WeaponId,
  WeaponLevelSpec,
} from '../types';

function expandWeaponLevels(base: WeaponLevelSpec[]): WeaponLevelSpec[] {
  const levels = base.map((s) => ({ ...s }));
  const lv5 = levels[levels.length - 1];
  for (let step = 1; step <= 5; step++) {
    levels.push({
      damage: Math.round(lv5.damage * Math.pow(1.22, step)),
      cooldown: Number(Math.max(0.14, lv5.cooldown * Math.pow(0.92, step)).toFixed(2)),
      count: lv5.count + (step >= 2 ? 1 : 0) + (step >= 4 ? 1 : 0),
      range: Number((lv5.range * (1 + step * 0.08)).toFixed(1)),
      knockback: Number((lv5.knockback * (1 + step * 0.08)).toFixed(1)),
      pierce: lv5.pierce >= 90 ? 99 : lv5.pierce + step,
      areaScale: Number((lv5.areaScale * (1 + step * 0.08)).toFixed(2)),
    });
  }
  return levels;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  baseball_bat: {
    id: 'baseball_bat',
    name: 'Varsity Baseball Bat',
    malteseTag: 'MCAST Sports Swing',
    icon: './icons/baseball_bat.svg',
    description: 'Swings a heavy bat in a wide forward arc, launching crowding beggars backwards.',
    maxLevel: 5,
    evolutionId: 'grand_slam',
    evolutionRelic: 'grip_tape',
    levels: [
      { damage: 28, cooldown: 1.05, count: 1, range: 4.5, knockback: 13.0, pierce: 99, areaScale: 1.05 },
      { damage: 37, cooldown: 0.96, count: 1, range: 5.0, knockback: 14.5, pierce: 99, areaScale: 1.18 },
      { damage: 47, cooldown: 0.86, count: 2, range: 5.5, knockback: 16.0, pierce: 99, areaScale: 1.3 },
      { damage: 60, cooldown: 0.78, count: 2, range: 6.0, knockback: 17.5, pierce: 99, areaScale: 1.42 },
      { damage: 76, cooldown: 0.68, count: 2, range: 6.6, knockback: 19.5, pierce: 99, areaScale: 1.56 },
    ],
  },
  slingshot: {
    id: 'slingshot',
    name: 'Workshop Slingshot',
    malteseTag: 'IET Bolt Launcher',
    icon: './icons/slingshot.svg',
    description: 'Fires high-velocity brass bolts that pierce cleanly through lines of beggars.',
    maxLevel: 5,
    evolutionId: 'railgun_slingshot',
    evolutionRelic: 'steel_bearings',
    levels: [
      { damage: 24, cooldown: 0.78, count: 1, range: 20, knockback: 6.0, pierce: 3, areaScale: 1.0 },
      { damage: 31, cooldown: 0.7, count: 2, range: 21, knockback: 6.5, pierce: 4, areaScale: 1.05 },
      { damage: 40, cooldown: 0.62, count: 2, range: 22, knockback: 7.2, pierce: 5, areaScale: 1.12 },
      { damage: 50, cooldown: 0.54, count: 3, range: 24, knockback: 8.0, pierce: 6, areaScale: 1.2 },
      { damage: 64, cooldown: 0.46, count: 3, range: 26, knockback: 9.0, pierce: 7, areaScale: 1.3 },
    ],
  },
  hoe: {
    id: 'hoe',
    name: 'Maltese Hoe',
    malteseTag: 'Mgħażqa ta’ Qormi',
    icon: './icons/hoe.svg',
    description: 'Sweeps a heavy iron hoe across the ground in front of you, cleaving crowds back.',
    maxLevel: 5,
    evolutionId: 'golden_harvest',
    evolutionRelic: 'fertile_soil',
    levels: [
      { damage: 29, cooldown: 1.08, count: 1, range: 4.8, knockback: 11.5, pierce: 99, areaScale: 1.08 },
      { damage: 38, cooldown: 0.98, count: 1, range: 5.3, knockback: 13.0, pierce: 99, areaScale: 1.2 },
      { damage: 49, cooldown: 0.88, count: 2, range: 5.8, knockback: 14.5, pierce: 99, areaScale: 1.32 },
      { damage: 62, cooldown: 0.78, count: 2, range: 6.3, knockback: 16.0, pierce: 99, areaScale: 1.44 },
      { damage: 78, cooldown: 0.68, count: 2, range: 6.9, knockback: 18.0, pierce: 99, areaScale: 1.58 },
    ],
  },
  lab_flask: {
    id: 'lab_flask',
    name: 'Bubbling Lab Flask',
    malteseTag: 'Taħlita tal-Lab',
    icon: './icons/lab_flask.svg',
    description: 'Lobs fizzing lab flasks that splash into slowing, damaging puddles on impact.',
    maxLevel: 5,
    evolutionId: 'valletta_lab_spill',
    evolutionRelic: 'bunsen_catalyst',
    levels: [
      { damage: 20, cooldown: 1.25, count: 1, range: 15, knockback: 3.0, pierce: 1, areaScale: 1.0 },
      { damage: 26, cooldown: 1.12, count: 1, range: 16, knockback: 3.4, pierce: 1, areaScale: 1.12 },
      { damage: 33, cooldown: 1.0, count: 2, range: 17, knockback: 3.8, pierce: 1, areaScale: 1.24 },
      { damage: 42, cooldown: 0.88, count: 2, range: 18, knockback: 4.2, pierce: 1, areaScale: 1.36 },
      { damage: 54, cooldown: 0.76, count: 3, range: 19, knockback: 4.8, pierce: 1, areaScale: 1.5 },
    ],
  },
  maritime_hook: {
    id: 'maritime_hook',
    name: 'Maritime Boat Hook',
    malteseTag: 'Għal fuq il-Baħar',
    icon: './icons/maritime_hook.svg',
    description: 'Sweeps a heavy nautical hook 360° around you, dragging crowds clear of your path.',
    maxLevel: 5,
    evolutionId: 'harbour_anchor',
    evolutionRelic: 'harbour_rope',
    levels: [
      { damage: 24, cooldown: 1.15, count: 2, range: 4.4, knockback: 10.5, pierce: 99, areaScale: 1.0 },
      { damage: 31, cooldown: 1.04, count: 2, range: 4.9, knockback: 11.8, pierce: 99, areaScale: 1.12 },
      { damage: 40, cooldown: 0.94, count: 2, range: 5.4, knockback: 13.0, pierce: 99, areaScale: 1.25 },
      { damage: 51, cooldown: 0.84, count: 2, range: 5.9, knockback: 14.5, pierce: 99, areaScale: 1.38 },
      { damage: 65, cooldown: 0.74, count: 2, range: 6.5, knockback: 16.0, pierce: 99, areaScale: 1.5 },
    ],
  },
  brush_off: {
    id: 'brush_off',
    name: 'Brush-Off Wave',
    malteseTag: '"Skużani, għandi għaġla!"',
    icon: './icons/brush_off.svg',
    description: 'Fires crisp dismissive hand-wave arcs in your aim direction, pushing beggars aside.',
    maxLevel: 5,
    evolutionId: 'total_ghost_mode',
    evolutionRelic: 'earphones',
    levels: [
      { damage: 16, cooldown: 0.72, count: 1, range: 14, knockback: 5.5, pierce: 1, areaScale: 1.0 },
      { damage: 21, cooldown: 0.65, count: 2, range: 15, knockback: 6.2, pierce: 2, areaScale: 1.08 },
      { damage: 27, cooldown: 0.58, count: 2, range: 16, knockback: 7.0, pierce: 2, areaScale: 1.15 },
      { damage: 34, cooldown: 0.52, count: 3, range: 17, knockback: 7.8, pierce: 3, areaScale: 1.25 },
      { damage: 43, cooldown: 0.45, count: 4, range: 18, knockback: 8.8, pierce: 4, areaScale: 1.35 },
    ],
  },
  coin_toss: {
    id: 'coin_toss',
    name: '10c Coin Toss',
    malteseTag: 'Żewġ soldi biss!',
    icon: './icons/coin_toss.svg',
    description: 'Flicks spinning 10c coins that ricochet cleanly between nearby beggars.',
    maxLevel: 5,
    evolutionId: 'golden_euro_rain',
    evolutionRelic: 'mcast_id',
    levels: [
      { damage: 18, cooldown: 0.85, count: 1, range: 16, knockback: 3.0, pierce: 2, areaScale: 1.0 },
      { damage: 24, cooldown: 0.76, count: 2, range: 17, knockback: 3.4, pierce: 3, areaScale: 1.05 },
      { damage: 31, cooldown: 0.68, count: 2, range: 18, knockback: 3.8, pierce: 4, areaScale: 1.12 },
      { damage: 39, cooldown: 0.58, count: 3, range: 20, knockback: 4.2, pierce: 4, areaScale: 1.2 },
      { damage: 50, cooldown: 0.5, count: 4, range: 22, knockback: 4.8, pierce: 5, areaScale: 1.3 },
    ],
  },
  backpack_swing: {
    id: 'backpack_swing',
    name: 'MCAST Backpack Swing',
    malteseTag: 'Baskett tal-Kotba',
    icon: './icons/backpack.svg',
    description: 'Sweeps a heavy MCAST backpack arc around you, cleaving crowds with strong knockback.',
    maxLevel: 5,
    levels: [
      { damage: 26, cooldown: 1.25, count: 1, range: 4.2, knockback: 11.0, pierce: 99, areaScale: 1.0 },
      { damage: 34, cooldown: 1.15, count: 1, range: 4.7, knockback: 12.2, pierce: 99, areaScale: 1.14 },
      { damage: 43, cooldown: 1.04, count: 2, range: 5.1, knockback: 13.5, pierce: 99, areaScale: 1.25 },
      { damage: 55, cooldown: 0.94, count: 2, range: 5.6, knockback: 15.0, pierce: 99, areaScale: 1.38 },
      { damage: 70, cooldown: 0.84, count: 2, range: 6.2, knockback: 16.8, pierce: 99, areaScale: 1.52 },
    ],
  },
  kinnie_spray: {
    id: 'kinnie_spray',
    name: 'Kinnie Sprayer',
    malteseTag: 'Frott morr u fizz!',
    icon: './icons/kinnie_spray.svg',
    description: 'Sprays sticky bittersweet Kinnie fizz orbs that burst and slow pursuing beggars.',
    maxLevel: 5,
    evolutionId: 'festa_sugar_rush',
    evolutionRelic: 'kinnie_bottle',
    levels: [
      { damage: 13, cooldown: 0.65, count: 2, range: 13, knockback: 2.5, pierce: 1, areaScale: 1.0 },
      { damage: 17, cooldown: 0.58, count: 3, range: 14, knockback: 2.8, pierce: 1, areaScale: 1.1 },
      { damage: 22, cooldown: 0.52, count: 4, range: 15, knockback: 3.2, pierce: 2, areaScale: 1.2 },
      { damage: 28, cooldown: 0.45, count: 5, range: 16, knockback: 3.6, pierce: 2, areaScale: 1.3 },
      { damage: 36, cooldown: 0.38, count: 6, range: 17, knockback: 4.2, pierce: 3, areaScale: 1.42 },
    ],
  },
  noise_pulse: {
    id: 'noise_pulse',
    name: 'Headphone Bass Pulse',
    malteseTag: 'Mużika fil-Massimu',
    icon: './icons/noise_pulse.svg',
    description: 'Emits radial acoustic bass rings around you, pushing back anyone asking for change.',
    maxLevel: 5,
    levels: [
      { damage: 17, cooldown: 1.9, count: 1, range: 5.2, knockback: 7.5, pierce: 99, areaScale: 1.0 },
      { damage: 23, cooldown: 1.72, count: 1, range: 6.0, knockback: 8.5, pierce: 99, areaScale: 1.15 },
      { damage: 30, cooldown: 1.55, count: 1, range: 6.8, knockback: 9.5, pierce: 99, areaScale: 1.3 },
      { damage: 38, cooldown: 1.38, count: 2, range: 7.6, knockback: 10.5, pierce: 99, areaScale: 1.45 },
      { damage: 48, cooldown: 1.22, count: 2, range: 8.6, knockback: 12.0, pierce: 99, areaScale: 1.6 },
    ],
  },
  tallinja_orbit: {
    id: 'tallinja_orbit',
    name: 'Tallinja Orbit Cards',
    malteseTag: 'Biljett Veloċi',
    icon: './icons/tallinja_card.svg',
    description: 'Spinning Tallinja bus cards orbit around you, slicing through crowding beggars.',
    maxLevel: 5,
    levels: [
      { damage: 15, cooldown: 0.35, count: 2, range: 3.1, knockback: 4.0, pierce: 99, areaScale: 1.0 },
      { damage: 20, cooldown: 0.32, count: 3, range: 3.4, knockback: 4.5, pierce: 99, areaScale: 1.08 },
      { damage: 26, cooldown: 0.28, count: 4, range: 3.7, knockback: 5.0, pierce: 99, areaScale: 1.15 },
      { damage: 33, cooldown: 0.25, count: 5, range: 4.0, knockback: 5.6, pierce: 99, areaScale: 1.22 },
      { damage: 42, cooldown: 0.22, count: 6, range: 4.3, knockback: 6.4, pierce: 99, areaScale: 1.32 },
    ],
  },
  phone_decoy: {
    id: 'phone_decoy',
    name: 'Urgent Call Beam',
    malteseTag: '"Iva ma, ġejja issa!"',
    icon: './icons/phone_decoy.svg',
    description: 'Fires auto-targeted distraction pings at the nearest beggar, briefly confusing them.',
    maxLevel: 10,
    levels: [
      { damage: 22, cooldown: 1.35, count: 1, range: 16, knockback: 4.5, pierce: 1, areaScale: 1.0 },
      { damage: 29, cooldown: 1.2, count: 1, range: 17, knockback: 5.0, pierce: 2, areaScale: 1.1 },
      { damage: 37, cooldown: 1.05, count: 2, range: 18, knockback: 5.5, pierce: 2, areaScale: 1.2 },
      { damage: 47, cooldown: 0.92, count: 2, range: 20, knockback: 6.0, pierce: 3, areaScale: 1.3 },
      { damage: 60, cooldown: 0.78, count: 3, range: 22, knockback: 7.0, pierce: 3, areaScale: 1.45 },
    ],
  },
  festa_petard: {
    id: 'festa_petard',
    name: 'Festa Murtal',
    malteseTag: 'Murtal tal-Festa',
    icon: './icons/festa_petard.svg',
    description: 'Launches sizzling festa sky-rockets that detonate in explosive AoE blasts.',
    maxLevel: 10,
    evolutionId: 'grand_festa_finale',
    evolutionRelic: 'festa_murtali',
    levels: [
      { damage: 25, cooldown: 1.35, count: 1, range: 18, knockback: 8.5, pierce: 1, areaScale: 1.0 },
      { damage: 33, cooldown: 1.22, count: 1, range: 19, knockback: 9.2, pierce: 1, areaScale: 1.12 },
      { damage: 42, cooldown: 1.08, count: 2, range: 20, knockback: 10.0, pierce: 1, areaScale: 1.25 },
      { damage: 54, cooldown: 0.96, count: 2, range: 22, knockback: 11.0, pierce: 1, areaScale: 1.38 },
      { damage: 68, cooldown: 0.84, count: 3, range: 24, knockback: 12.2, pierce: 1, areaScale: 1.52 },
    ],
  },
  prickly_pear: {
    id: 'prickly_pear',
    name: 'Bajtra tax-Xewk',
    malteseTag: 'Spiky Maltese Pear',
    icon: './icons/prickly_pear.svg',
    description: 'Lobs wild prickly pears that shatter into radial piercing thorn needles on impact.',
    maxLevel: 10,
    evolutionId: 'honey_thorn_storm',
    evolutionRelic: 'qaghaq_ghasel',
    levels: [
      { damage: 20, cooldown: 1.18, count: 1, range: 17, knockback: 4.5, pierce: 1, areaScale: 1.0 },
      { damage: 26, cooldown: 1.06, count: 2, range: 18, knockback: 5.0, pierce: 1, areaScale: 1.08 },
      { damage: 34, cooldown: 0.95, count: 2, range: 19, knockback: 5.5, pierce: 1, areaScale: 1.18 },
      { damage: 43, cooldown: 0.84, count: 3, range: 20, knockback: 6.2, pierce: 1, areaScale: 1.28 },
      { damage: 55, cooldown: 0.74, count: 3, range: 22, knockback: 7.0, pierce: 1, areaScale: 1.4 },
    ],
  },
};

for (const w of Object.values(WEAPONS)) {
  w.maxLevel = 10;
  w.levels = expandWeaponLevels(w.levels);
}

export const EVOLUTIONS: Record<EvolutionId, EvolutionDef> = {
  total_ghost_mode: {
    id: 'total_ghost_mode',
    name: 'Total Ghost Mode',
    weaponId: 'brush_off',
    relicId: 'earphones',
    icon: './icons/evo_ghost.svg',
    description:
      'Brush-Off Wave + Noise-Cancelling Earphones: Unleashes rapid 5-wave phantom sonic arcs that pierce crowds.',
  },
  festa_sugar_rush: {
    id: 'festa_sugar_rush',
    name: 'Festa Sugar Rush',
    weaponId: 'kinnie_spray',
    relicId: 'kinnie_bottle',
    icon: './icons/evo_festa.svg',
    description:
      'Kinnie Sprayer + Ice-Cold Kinnie: Fires explosive fiesta-fizz volleys in a wide spray that slows & bursts!',
  },
  golden_euro_rain: {
    id: 'golden_euro_rain',
    name: 'Golden Euro Rain',
    weaponId: 'coin_toss',
    relicId: 'mcast_id',
    icon: './icons/evo_euro_rain.svg',
    description:
      '10c Coin Toss + MCAST Student ID: Rapid-fires golden €1 coins that chain-ricochet across the whole plaza!',
  },
  grand_slam: {
    id: 'grand_slam',
    name: 'Valletta Grand Slam',
    weaponId: 'baseball_bat',
    relicId: 'grip_tape',
    icon: './icons/evo_grand_slam.svg',
    description:
      'Baseball Bat + Pro Grip Tape: Massive 360° stadium cleave that blasts entire crowds across the square!',
  },
  railgun_slingshot: {
    id: 'railgun_slingshot',
    name: 'Overclocked Rail-Sling',
    weaponId: 'slingshot',
    relicId: 'steel_bearings',
    icon: './icons/evo_railgun.svg',
    description:
      'Workshop Slingshot + Steel Bearings: Fires 5 hyper-velocity piercing bolts that tear through lines!',
  },
  valletta_lab_spill: {
    id: 'valletta_lab_spill',
    name: 'Grand Lab Spill',
    weaponId: 'lab_flask',
    relicId: 'bunsen_catalyst',
    icon: './icons/evo_lab_spill.svg',
    description:
      'Bubbling Lab Flask + Bunsen Catalyst: Hurls volatile triple flasks creating huge toxic-to-beggar pools!',
  },
  harbour_anchor: {
    id: 'harbour_anchor',
    name: 'Grand Harbour Anchor',
    weaponId: 'maritime_hook',
    relicId: 'harbour_rope',
    icon: './icons/evo_anchor.svg',
    description:
      'Maritime Boat Hook + Harbour Rope: Huge sweeping anchor whirlpool that crushes and slows crowds!',
  },
  golden_harvest: {
    id: 'golden_harvest',
    name: 'Golden Harvest',
    weaponId: 'hoe',
    relicId: 'fertile_soil',
    icon: './icons/evo_harvest.svg',
    description:
      'Maltese Hoe + Red Maltese Soil: Massive 360° golden harvest cleave that churns damaging dirt patches!',
  },
  grand_festa_finale: {
    id: 'grand_festa_finale',
    name: 'Grand Festa Finale',
    weaponId: 'festa_petard',
    relicId: 'festa_murtali',
    icon: './icons/evo_finale.svg',
    description:
      'Festa Murtal + Petard Box: Unleashes rapid triple sky-rockets with huge double-shockwave detonations!',
  },
  honey_thorn_storm: {
    id: 'honey_thorn_storm',
    name: 'Honey-Thorn Storm',
    weaponId: 'prickly_pear',
    relicId: 'qaghaq_ghasel',
    icon: './icons/evo_thorn.svg',
    description:
      'Bajtra tax-Xewk + Qagħaq tal-Għasel: Each exploding pear launches 7 piercing golden thorns across the crowd!',
  },
};

export const RELICS: Record<RelicId, RelicDef> = {
  tallinja_card: {
    id: 'tallinja_card',
    name: 'Tallinja Card',
    malteseTag: 'Free Bus Pass',
    icon: './icons/tallinja_bus.jpg',
    description: '+12% Move Speed and -15% Dash Cooldown.',
  },
  pastizzi_pouch: {
    id: 'pastizzi_pouch',
    name: 'Warm Pastizzi Pouch',
    malteseTag: 'Tal-Piżelli u l-Irkotta',
    icon: './icons/pastizz.jpg',
    description: '+25 Max Ħajja HP & passive +1.2 HP/sec regeneration.',
  },
  kinnie_bottle: {
    id: 'kinnie_bottle',
    name: 'Ice-Cold Kinnie',
    malteseTag: 'Bittersweet Boost',
    icon: './icons/kinnie.jpg',
    description: '-12% Weapon Cooldowns (faster firing).',
  },
  cisk_can: {
    id: 'cisk_can',
    name: 'Cisk Chill Can',
    malteseTag: 'Għal wara l-eżami',
    icon: './icons/cisk.jpg',
    description: '+18% All Weapon Damage.',
  },
  ftira: {
    id: 'ftira',
    name: 'Ftira biż-Żejt',
    malteseTag: 'Tuna, Capers & Kunserva',
    icon: './icons/ftira.jpg',
    description: '+30 Max Ħajja HP & +2 Armor (reduces hit damage).',
  },
  earphones: {
    id: 'earphones',
    name: 'Noise-Cancelling Earphones',
    malteseTag: 'Ma nisma xejn!',
    icon: './icons/earphones.svg',
    description: '+15% Damage & +25% Knockback resistance against nagging.',
  },
  mcast_id: {
    id: 'mcast_id',
    name: 'MCAST Student ID',
    malteseTag: 'Stipendju Verified',
    icon: './icons/mcast_id.svg',
    description: '+25% € Coin Value & +20% Pickup Magnet Radius.',
  },
  luzzu_eye: {
    id: 'luzzu_eye',
    name: 'Luzzu Eye Charm',
    malteseTag: 'Għajn tal-Luzzu',
    icon: './icons/luzzu_eye.jpg',
    description: '+12% Critical Hit Chance & +12% Luck.',
  },
  bus_schedule: {
    id: 'bus_schedule',
    name: 'Route 82 Timetable',
    malteseTag: 'Paola • MCAST',
    icon: './icons/bus_schedule.svg',
    description: '-10% Active Skill & Weapon Cooldowns.',
  },
  xemxija: {
    id: 'xemxija',
    name: 'Maltese Sunglasses',
    malteseTag: 'Xinxillanti',
    icon: './icons/sunglasses.svg',
    description: '+12% Move Speed & +10% Crit Chance.',
  },
  grip_tape: {
    id: 'grip_tape',
    name: 'Pro Bat Grip Tape',
    malteseTag: 'MCAST Sports Gear',
    icon: './icons/grip_tape.svg',
    description: '+22% Attack Area & +12% Melee Damage.',
  },
  steel_bearings: {
    id: 'steel_bearings',
    name: 'Precision Steel Bearings',
    malteseTag: 'IET Workshop Stock',
    icon: './icons/steel_bearings.svg',
    description: '+25% Projectile Speed & +2 Pierce on all shots.',
  },
  bunsen_catalyst: {
    id: 'bunsen_catalyst',
    name: 'Bunsen Catalyst',
    malteseTag: 'IAS Lab Reagent',
    icon: './icons/bunsen_catalyst.svg',
    description: '+25% Area Radius & -10% Weapon Cooldowns.',
  },
  harbour_rope: {
    id: 'harbour_rope',
    name: 'Braided Harbour Rope',
    malteseTag: 'Maritime Rigging',
    icon: './icons/harbour_rope.svg',
    description: '+20 Max Ħajja HP, +2 Armor & +18% Attack Area.',
  },
  fertile_soil: {
    id: 'fertile_soil',
    name: 'Red Maltese Soil',
    malteseTag: 'Ħamrija Ħamra',
    icon: './icons/fertile_soil.svg',
    description: '+18% Attack Area & +14% DoT / Weapon Damage per level.',
  },
  qaghaq_ghasel: {
    id: 'qaghaq_ghasel',
    name: 'Qagħaq tal-Għasel',
    malteseTag: 'Honey Ring Boost',
    icon: './icons/qaghaq_ghasel.svg',
    description: '+22% EXP Gain from all XP gems per level.',
  },
  bcrs_pass: {
    id: 'bcrs_pass',
    name: 'BCRS Bottle Bag',
    malteseTag: '10c Magnet Reach',
    icon: './icons/bcrs_pass.svg',
    description: '+40% Pickup Magnet Range & +8% Move Speed per level.',
  },
  festa_murtali: {
    id: 'festa_murtali',
    name: 'Festa Petard Box',
    malteseTag: '+30% Enemy Swarm',
    icon: './icons/festa_murtali.svg',
    description: '+30% Number of Enemies (more kills!) & +18% EXP/Euro Gain per level.',
  },
  valletta_megaphone: {
    id: 'valletta_megaphone',
    name: 'Busker Megaphone',
    malteseTag: '+35% Enemy Swarm',
    icon: './icons/megaphone.svg',
    description: '+35% Number of Enemies & +15% Attack Area Size per level.',
  },
  maltese_cross: {
    id: 'maltese_cross',
    name: "Salib ta' Malta",
    malteseTag: 'Eight-Pointed Relic',
    icon: './icons/maltese_cross.svg',
    description: '+14% Critical Hit Chance & +15% Weapon Damage per level.',
  },
  hobz_zejt: {
    id: 'hobz_zejt',
    name: 'Ħobż biż-Żejt',
    malteseTag: 'Kunserva & Olives',
    icon: './icons/hobz_zejt.svg',
    description: '+25 Max Ħajja HP, +1.5 Ħajja/sec Regen & +2 Armor per level.',
  },
  twistees_pack: {
    id: 'twistees_pack',
    name: 'Cheesy Twistees',
    malteseTag: 'Cisk Companion',
    icon: './icons/twistees.svg',
    description: '+25% Pickup Radius, +12% EXP Gain & -8% Weapon Cooldowns per level.',
  },
};

export const ROUTE_CHOICES: RouteOption[] = [
  {
    id: 'pastizzi_shortcut',
    title: 'Pastizzerija Shortcut',
    subtitle: 'Passaġġ tal-Kjosk',
    description: 'Cut past the sizzling pastizzi oven. Warm aroma restores your patience.',
    modifierLabel: 'Heal 45% Ħajja HP + €6',
    icon: './icons/pastizz.jpg',
    applyEffect: (run) => {
      run.healPercent(0.45);
      run.addEuros(6);
    },
  },
  {
    id: 'shade_arcade',
    title: 'Arcades & Bastion Shade',
    subtitle: 'Taħt is-Sur',
    description: 'Slip through the cool stone arches to sprint faster down toward the terminal.',
    modifierLabel: '+12% Speed for next zone',
    icon: './icons/valletta_arch.svg',
    applyEffect: (run) => {
      run.addTempSpeedBonus(0.12);
    },
  },
  {
    id: 'ticket_queue_rush',
    title: 'Tallinja Queue Rush',
    subtitle: 'Folla tal-Biljetti',
    description: 'Brave the busy ticket booth line for extra loose change and a boost in grit.',
    modifierLabel: '+€14 & +15% Damage, +15% Crowd Density',
    icon: './icons/euro_note.svg',
    applyEffect: (run) => {
      run.addEuros(14);
      run.addTempDamageBonus(0.15);
      run.addNextZoneSpawnMult(1.15);
    },
  },
  {
    id: 'souvenir_alley',
    title: 'Souvenir Stall Detour',
    subtitle: 'Ħanut tat-Tifkiriet',
    description: 'Grab a lucky Maltese trinket off a market stand before heading to the bays.',
    modifierLabel: 'Gain a Random Maltese Accessory',
    icon: './icons/luzzu_eye.jpg',
    applyEffect: (run) => {
      run.grantRandomRelic();
    },
  },
];

export function buildKioskShopItems(
  ownedRelics: RelicId[],
  rngPickRelic: () => RelicId | null
): ShopItem[] {
  const randomRelic = rngPickRelic();
  const items: ShopItem[] = [
    {
      id: 'shop_pastizzi',
      name: '2 Pastizzi tal-Irkotta',
      subtitle: 'Fresh from Il-Kjosk',
      description: 'Restores 50% of your Max Ħajja HP immediately.',
      icon: './icons/pastizz.jpg',
      cost: 8,
      sold: false,
      kind: 'heal',
    },
    {
      id: 'shop_ftira',
      name: 'Ftira biż-Żejt',
      subtitle: 'Hearty Maltese Lunch',
      description: '+20 Max Ħajja HP and heals 25 HP.',
      icon: './icons/ftira.jpg',
      cost: 12,
      sold: false,
      kind: 'max_hp',
    },
    {
      id: 'shop_imqaret',
      name: 'Hot Imqaret Pack',
      subtitle: 'Sugar Rush',
      description: '+10% Move Speed for the rest of the run.',
      icon: './icons/imqaret.jpg',
      cost: 11,
      sold: false,
      kind: 'speed',
    },
    {
      id: 'shop_espresso',
      name: 'Kafè Malti (Double)',
      subtitle: 'Pure Focus',
      description: '+15% Weapon Damage for the rest of the run.',
      icon: './icons/espresso.svg',
      cost: 14,
      sold: false,
      kind: 'damage',
    },
    {
      id: 'shop_reroll',
      name: 'Extra Draft Rerolls (+2)',
      subtitle: 'Lucky Dip',
      description: 'Gain +2 Rerolls for upcoming Level-Up cards.',
      icon: './icons/reroll_dice.svg',
      cost: 7,
      sold: false,
      kind: 'reroll',
    },
  ];

  if (randomRelic && !ownedRelics.includes(randomRelic)) {
    const def = RELICS[randomRelic];
    items.splice(3, 0, {
      id: `shop_relic_${randomRelic}`,
      name: def.name,
      subtitle: 'Maltese Accessory',
      description: def.description,
      icon: def.icon,
      cost: 16,
      sold: false,
      kind: 'relic',
      relicId: randomRelic,
    });
  }

  return items;
}
