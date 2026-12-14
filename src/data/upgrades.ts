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

function expandWeaponLevels(base: WeaponLevelSpec[], lockRange = false): WeaponLevelSpec[] {
  const levels = base.map((s) => ({ ...s }));
  const lv5 = levels[levels.length - 1];
  for (let step = 1; step <= 8; step++) {
    levels.push({
      damage: Math.round(lv5.damage * Math.pow(lockRange ? 1.08 : 1.09, step)),
      cooldown: Number(Math.max(0.18, lv5.cooldown * Math.pow(0.975, step)).toFixed(2)),
      count: lv5.count + (step >= 4 ? 1 : 0),
      range: lockRange ? lv5.range : Number((lv5.range * (1 + step * 0.022)).toFixed(1)),
      knockback: Number((lv5.knockback * (1 + step * 0.03)).toFixed(1)),
      pierce: lv5.pierce >= 90 ? 99 : lv5.pierce + Math.ceil(step * 0.5),
      areaScale: lockRange ? lv5.areaScale : Number((lv5.areaScale * (1 + step * 0.022)).toFixed(2)),
    });
  }
  return levels;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  baseball_bat: {
    id: 'baseball_bat',
    name: 'Varsity Baseball Bat',
    malteseTag: 'MCAST Sports Swing',
    icon: './icons/baseball_bat.jpg',
    description: 'Swings a heavy bat in a tight forward arc. Level-ups raise damage & knockback while keeping base reach fixed.',
    maxLevel: 10,
    evolutionId: 'grand_slam',
    evolutionRelic: 'grip_tape',
    levels: [
      { damage: 17, cooldown: 1.38, count: 1, range: 3.4, knockback: 8.0, pierce: 99, areaScale: 0.92 },
      { damage: 23, cooldown: 1.28, count: 1, range: 3.4, knockback: 9.0, pierce: 99, areaScale: 0.92 },
      { damage: 30, cooldown: 1.18, count: 1, range: 3.4, knockback: 10.2, pierce: 99, areaScale: 0.92 },
      { damage: 39, cooldown: 1.08, count: 2, range: 3.4, knockback: 11.5, pierce: 99, areaScale: 0.92 },
      { damage: 49, cooldown: 0.98, count: 2, range: 3.4, knockback: 13.0, pierce: 99, areaScale: 0.92 },
    ],
  },
  slingshot: {
    id: 'slingshot',
    name: 'Workshop Slingshot',
    malteseTag: 'IET Bolt Launcher',
    icon: './icons/slingshot.jpg',
    description: 'Fires precision high-velocity brass bolts that pierce cleanly through lines of beggars.',
    maxLevel: 10,
    evolutionId: 'railgun_slingshot',
    evolutionRelic: 'steel_bearings',
    levels: [
      { damage: 22, cooldown: 0.86, count: 1, range: 19, knockback: 5.5, pierce: 2, areaScale: 1.0 },
      { damage: 29, cooldown: 0.76, count: 2, range: 20, knockback: 6.2, pierce: 3, areaScale: 1.05 },
      { damage: 38, cooldown: 0.66, count: 2, range: 21, knockback: 7.0, pierce: 4, areaScale: 1.12 },
      { damage: 49, cooldown: 0.56, count: 3, range: 23, knockback: 7.8, pierce: 5, areaScale: 1.2 },
      { damage: 63, cooldown: 0.48, count: 3, range: 25, knockback: 8.8, pierce: 6, areaScale: 1.3 },
    ],
  },
  hoe: {
    id: 'hoe',
    name: 'Maltese Hoe',
    malteseTag: 'Mgħażqa ta’ Qormi',
    icon: './icons/hoe.jpg',
    description: 'Sweeps an iron Maltese hoe ahead of you. Tight base swing early, devastating with Red Soil.',
    maxLevel: 10,
    evolutionId: 'golden_harvest',
    evolutionRelic: 'fertile_soil',
    levels: [
      { damage: 21, cooldown: 1.34, count: 1, range: 3.6, knockback: 8.5, pierce: 99, areaScale: 0.88 },
      { damage: 29, cooldown: 1.2, count: 1, range: 4.2, knockback: 10.5, pierce: 99, areaScale: 1.04 },
      { damage: 40, cooldown: 1.05, count: 2, range: 4.9, knockback: 12.5, pierce: 99, areaScale: 1.2 },
      { damage: 53, cooldown: 0.9, count: 2, range: 5.6, knockback: 14.5, pierce: 99, areaScale: 1.35 },
      { damage: 70, cooldown: 0.76, count: 2, range: 6.3, knockback: 17.0, pierce: 99, areaScale: 1.52 },
    ],
  },
  lab_flask: {
    id: 'lab_flask',
    name: 'Bubbling Lab Flask',
    malteseTag: 'Taħlita tal-Lab',
    icon: './icons/lab_flask.jpg',
    description: 'Lobs bubbling flasks that burst into slowing chemical pools. Pair with Kinnie & Bunsen for Chemistry Synergy.',
    maxLevel: 10,
    evolutionId: 'valletta_lab_spill',
    evolutionRelic: 'bunsen_catalyst',
    levels: [
      { damage: 15, cooldown: 1.48, count: 1, range: 14, knockback: 2.5, pierce: 1, areaScale: 0.85 },
      { damage: 21, cooldown: 1.3, count: 1, range: 15, knockback: 3.0, pierce: 1, areaScale: 1.0 },
      { damage: 29, cooldown: 1.12, count: 2, range: 16, knockback: 3.5, pierce: 1, areaScale: 1.15 },
      { damage: 39, cooldown: 0.96, count: 2, range: 17, knockback: 4.0, pierce: 1, areaScale: 1.3 },
      { damage: 51, cooldown: 0.82, count: 3, range: 19, knockback: 4.6, pierce: 1, areaScale: 1.45 },
    ],
  },
  maritime_hook: {
    id: 'maritime_hook',
    name: 'Maritime Boat Hook',
    malteseTag: 'Għal fuq il-Baħar',
    icon: './icons/boat_hook.jpg',
    description: 'Sweeps a heavy nautical hook radially around you. Small initial reach; grows massive with Area items.',
    maxLevel: 10,
    evolutionId: 'harbour_anchor',
    evolutionRelic: 'harbour_rope',
    levels: [
      { damage: 18, cooldown: 1.38, count: 1, range: 3.4, knockback: 8.5, pierce: 99, areaScale: 0.86 },
      { damage: 25, cooldown: 1.22, count: 2, range: 4.0, knockback: 10.0, pierce: 99, areaScale: 1.0 },
      { damage: 34, cooldown: 1.08, count: 2, range: 4.7, knockback: 11.5, pierce: 99, areaScale: 1.16 },
      { damage: 45, cooldown: 0.94, count: 2, range: 5.4, knockback: 13.5, pierce: 99, areaScale: 1.32 },
      { damage: 59, cooldown: 0.8, count: 2, range: 6.1, knockback: 15.5, pierce: 99, areaScale: 1.46 },
    ],
  },
  brush_off: {
    id: 'brush_off',
    name: 'Brush-Off Wave',
    malteseTag: '"Skużani, għandi għaġla!"',
    icon: './icons/brush_off.svg',
    description: 'Fires crisp dismissive hand-wave arcs in your aim direction, pushing beggars aside.',
    maxLevel: 10,
    evolutionId: 'total_ghost_mode',
    evolutionRelic: 'earphones',
    levels: [
      { damage: 15, cooldown: 0.78, count: 1, range: 14, knockback: 5.0, pierce: 1, areaScale: 0.95 },
      { damage: 20, cooldown: 0.7, count: 2, range: 15, knockback: 5.8, pierce: 2, areaScale: 1.05 },
      { damage: 26, cooldown: 0.62, count: 2, range: 16, knockback: 6.6, pierce: 2, areaScale: 1.14 },
      { damage: 33, cooldown: 0.54, count: 3, range: 17, knockback: 7.5, pierce: 3, areaScale: 1.24 },
      { damage: 42, cooldown: 0.47, count: 4, range: 18, knockback: 8.5, pierce: 4, areaScale: 1.34 },
    ],
  },
  coin_toss: {
    id: 'coin_toss',
    name: '10c Coin Toss',
    malteseTag: 'Żewġ soldi biss!',
    icon: './icons/euro_coin.jpg',
    description: 'Flicks spinning 10c coins that ricochet cleanly between nearby beggars. Crits explode with Synergy!',
    maxLevel: 10,
    evolutionId: 'golden_euro_rain',
    evolutionRelic: 'mcast_id',
    levels: [
      { damage: 17, cooldown: 0.9, count: 1, range: 16, knockback: 2.8, pierce: 2, areaScale: 1.0 },
      { damage: 23, cooldown: 0.8, count: 2, range: 17, knockback: 3.2, pierce: 3, areaScale: 1.05 },
      { damage: 30, cooldown: 0.7, count: 2, range: 18, knockback: 3.6, pierce: 4, areaScale: 1.12 },
      { damage: 38, cooldown: 0.6, count: 3, range: 20, knockback: 4.1, pierce: 4, areaScale: 1.2 },
      { damage: 49, cooldown: 0.52, count: 4, range: 22, knockback: 4.7, pierce: 5, areaScale: 1.3 },
    ],
  },
  backpack_swing: {
    id: 'backpack_swing',
    name: 'MCAST Backpack Swing',
    malteseTag: 'Baskett tal-Kotba',
    icon: './icons/backpack.jpg',
    description: 'Sweeps your heavy MCAST backpack in a balanced arc. Pair with Speed for Kinetic Cleave.',
    maxLevel: 10,
    levels: [
      { damage: 20, cooldown: 1.34, count: 1, range: 3.5, knockback: 7.5, pierce: 99, areaScale: 0.92 },
      { damage: 26, cooldown: 1.24, count: 1, range: 3.8, knockback: 8.6, pierce: 99, areaScale: 1.0 },
      { damage: 34, cooldown: 1.14, count: 1, range: 4.1, knockback: 9.8, pierce: 99, areaScale: 1.08 },
      { damage: 43, cooldown: 1.04, count: 2, range: 4.4, knockback: 11.2, pierce: 99, areaScale: 1.16 },
      { damage: 55, cooldown: 0.94, count: 2, range: 4.8, knockback: 12.6, pierce: 99, areaScale: 1.25 },
    ],
  },
  kinnie_spray: {
    id: 'kinnie_spray',
    name: 'Kinnie Sprayer',
    malteseTag: 'Frott morr u fizz!',
    icon: './icons/kinnie.jpg',
    description: 'Sprays sticky bittersweet Kinnie fizz orbs that slow pursuing beggars.',
    maxLevel: 10,
    evolutionId: 'festa_sugar_rush',
    evolutionRelic: 'kinnie_bottle',
    levels: [
      { damage: 12, cooldown: 0.72, count: 2, range: 13, knockback: 2.2, pierce: 1, areaScale: 0.95 },
      { damage: 16, cooldown: 0.64, count: 3, range: 14, knockback: 2.6, pierce: 1, areaScale: 1.05 },
      { damage: 21, cooldown: 0.56, count: 4, range: 15, knockback: 3.0, pierce: 2, areaScale: 1.15 },
      { damage: 27, cooldown: 0.48, count: 5, range: 16, knockback: 3.4, pierce: 2, areaScale: 1.25 },
      { damage: 35, cooldown: 0.41, count: 6, range: 17, knockback: 4.0, pierce: 3, areaScale: 1.38 },
    ],
  },
  noise_pulse: {
    id: 'noise_pulse',
    name: 'Headphone Bass Pulse',
    malteseTag: 'Mużika fil-Massimu',
    icon: './icons/headphones.jpg',
    description: 'Emits radial acoustic bass rings around you. Weak early blast; dominates swarms once scaled!',
    maxLevel: 10,
    levels: [
      { damage: 13, cooldown: 2.25, count: 1, range: 4.0, knockback: 6.0, pierce: 99, areaScale: 0.82 },
      { damage: 19, cooldown: 1.98, count: 1, range: 4.8, knockback: 7.2, pierce: 99, areaScale: 0.98 },
      { damage: 26, cooldown: 1.72, count: 1, range: 5.7, knockback: 8.5, pierce: 99, areaScale: 1.16 },
      { damage: 35, cooldown: 1.48, count: 2, range: 6.7, knockback: 10.0, pierce: 99, areaScale: 1.35 },
      { damage: 46, cooldown: 1.28, count: 2, range: 7.8, knockback: 11.5, pierce: 99, areaScale: 1.54 },
    ],
  },
  tallinja_orbit: {
    id: 'tallinja_orbit',
    name: 'Tallinja Orbit Cards',
    malteseTag: 'Biljett Veloċi',
    icon: './icons/tallinja_bus.jpg',
    description: 'Spinning Tallinja bus cards orbit around you, slicing through crowding beggars.',
    maxLevel: 10,
    levels: [
      { damage: 13, cooldown: 0.42, count: 2, range: 2.9, knockback: 3.5, pierce: 99, areaScale: 0.95 },
      { damage: 18, cooldown: 0.37, count: 3, range: 3.2, knockback: 4.0, pierce: 99, areaScale: 1.05 },
      { damage: 24, cooldown: 0.32, count: 4, range: 3.5, knockback: 4.6, pierce: 99, areaScale: 1.12 },
      { damage: 31, cooldown: 0.27, count: 5, range: 3.8, knockback: 5.3, pierce: 99, areaScale: 1.2 },
      { damage: 40, cooldown: 0.23, count: 6, range: 4.2, knockback: 6.0, pierce: 99, areaScale: 1.3 },
    ],
  },
  phone_decoy: {
    id: 'phone_decoy',
    name: 'Urgent Call Beam',
    malteseTag: '"Iva ma, ġejja issa!"',
    icon: './icons/smartphone.jpg',
    description: 'Fires auto-targeted distraction pings at the nearest beggar, briefly confusing them.',
    maxLevel: 10,
    levels: [
      { damage: 21, cooldown: 1.38, count: 1, range: 16, knockback: 4.2, pierce: 1, areaScale: 1.0 },
      { damage: 28, cooldown: 1.22, count: 1, range: 17, knockback: 4.8, pierce: 2, areaScale: 1.1 },
      { damage: 36, cooldown: 1.06, count: 2, range: 18, knockback: 5.4, pierce: 2, areaScale: 1.2 },
      { damage: 46, cooldown: 0.92, count: 2, range: 20, knockback: 6.0, pierce: 3, areaScale: 1.3 },
      { damage: 59, cooldown: 0.78, count: 3, range: 22, knockback: 6.8, pierce: 3, areaScale: 1.45 },
    ],
  },
  festa_petard: {
    id: 'festa_petard',
    name: 'Festa Murtal',
    malteseTag: 'Murtal tal-Festa',
    icon: './icons/festa_fireworks.jpg',
    description: 'Launches festa sky-rockets that detonate in blasts. Small early explosion; scales into fireworks mayhem!',
    maxLevel: 10,
    evolutionId: 'grand_festa_finale',
    evolutionRelic: 'festa_murtali',
    levels: [
      { damage: 19, cooldown: 1.62, count: 1, range: 17, knockback: 7.0, pierce: 1, areaScale: 0.8 },
      { damage: 26, cooldown: 1.42, count: 1, range: 18, knockback: 8.2, pierce: 1, areaScale: 0.95 },
      { damage: 35, cooldown: 1.22, count: 2, range: 19, knockback: 9.4, pierce: 1, areaScale: 1.12 },
      { damage: 46, cooldown: 1.04, count: 2, range: 21, knockback: 10.6, pierce: 1, areaScale: 1.28 },
      { damage: 60, cooldown: 0.88, count: 3, range: 23, knockback: 12.0, pierce: 1, areaScale: 1.45 },
    ],
  },
  prickly_pear: {
    id: 'prickly_pear',
    name: 'Bajtra tax-Xewk',
    malteseTag: 'Spiky Maltese Pear',
    icon: './icons/prickly_pear.jpg',
    description: 'Lobs wild prickly pears that burst into radial piercing thorn needles on impact.',
    maxLevel: 10,
    evolutionId: 'honey_thorn_storm',
    evolutionRelic: 'qaghaq_ghasel',
    levels: [
      { damage: 18, cooldown: 1.28, count: 1, range: 16, knockback: 4.0, pierce: 1, areaScale: 0.95 },
      { damage: 24, cooldown: 1.14, count: 2, range: 17, knockback: 4.6, pierce: 1, areaScale: 1.05 },
      { damage: 32, cooldown: 1.0, count: 2, range: 18, knockback: 5.2, pierce: 1, areaScale: 1.16 },
      { damage: 42, cooldown: 0.88, count: 3, range: 20, knockback: 6.0, pierce: 1, areaScale: 1.26 },
      { damage: 54, cooldown: 0.76, count: 3, range: 22, knockback: 6.8, pierce: 1, areaScale: 1.38 },
    ],
  },
  fishing_rod: {
    id: 'fishing_rod',
    name: 'Qasba tal-Lampuki',
    malteseTag: 'Sajjied Line Cast',
    icon: './icons/fishing_rod.svg',
    description: 'Whips piercing Lampuki hooks downrange that snap crowds toward impact.',
    maxLevel: 10,
    levels: [
      { damage: 22, cooldown: 1.05, count: 1, range: 17, knockback: 4.5, pierce: 3, areaScale: 1.0 },
      { damage: 28, cooldown: 0.96, count: 1, range: 18, knockback: 5.0, pierce: 4, areaScale: 1.05 },
      { damage: 34, cooldown: 0.88, count: 2, range: 19, knockback: 5.4, pierce: 4, areaScale: 1.1 },
      { damage: 41, cooldown: 0.82, count: 2, range: 20, knockback: 6.0, pierce: 5, areaScale: 1.16 },
      { damage: 49, cooldown: 0.75, count: 3, range: 21, knockback: 6.5, pierce: 5, areaScale: 1.22 },
      { damage: 58, cooldown: 0.68, count: 3, range: 22, knockback: 7.0, pierce: 6, areaScale: 1.28 },
      { damage: 68, cooldown: 0.62, count: 4, range: 23, knockback: 7.5, pierce: 6, areaScale: 1.35 },
      { damage: 80, cooldown: 0.56, count: 4, range: 24, knockback: 8.2, pierce: 7, areaScale: 1.42 },
      { damage: 94, cooldown: 0.5, count: 5, range: 25, knockback: 9.0, pierce: 8, areaScale: 1.48 },
      { damage: 112, cooldown: 0.45, count: 5, range: 26, knockback: 9.8, pierce: 9, areaScale: 1.56 },
    ],
  },
  jackhammer: {
    id: 'jackhammer',
    name: 'Martell Pnewmatiku',
    malteseTag: 'Heavy Site Breaker',
    icon: './icons/jackhammer.svg',
    description: 'Drills radial limestone shockwaves around you with crushing knockback.',
    maxLevel: 10,
    levels: [
      { damage: 26, cooldown: 1.25, count: 1, range: 5.2, knockback: 11.5, pierce: 99, areaScale: 1.0 },
      { damage: 33, cooldown: 1.16, count: 1, range: 5.6, knockback: 12.2, pierce: 99, areaScale: 1.08 },
      { damage: 41, cooldown: 1.06, count: 2, range: 6.0, knockback: 13.0, pierce: 99, areaScale: 1.16 },
      { damage: 50, cooldown: 0.98, count: 2, range: 6.4, knockback: 13.8, pierce: 99, areaScale: 1.24 },
      { damage: 60, cooldown: 0.9, count: 2, range: 6.8, knockback: 14.5, pierce: 99, areaScale: 1.32 },
      { damage: 72, cooldown: 0.82, count: 3, range: 7.2, knockback: 15.2, pierce: 99, areaScale: 1.4 },
      { damage: 85, cooldown: 0.75, count: 3, range: 7.6, knockback: 16.0, pierce: 99, areaScale: 1.48 },
      { damage: 100, cooldown: 0.68, count: 3, range: 8.1, knockback: 16.8, pierce: 99, areaScale: 1.56 },
      { damage: 118, cooldown: 0.62, count: 4, range: 8.6, knockback: 17.6, pierce: 99, areaScale: 1.64 },
      { damage: 140, cooldown: 0.56, count: 4, range: 9.2, knockback: 18.5, pierce: 99, areaScale: 1.72 },
    ],
  },
};

for (const w of Object.values(WEAPONS)) {
  w.maxLevel = 13;
  w.levels = expandWeaponLevels(w.levels, w.id === 'baseball_bat');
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
    description: '+9% Move Speed and -12% Dash Cooldown (+22% scaling per level).',
  },
  pastizzi_pouch: {
    id: 'pastizzi_pouch',
    name: 'Warm Pastizzi Pouch',
    malteseTag: 'Tal-Piżelli u l-Irkotta',
    icon: './icons/pastizz.jpg',
    description: '+16 Max Ħajja HP & +0.45 HP/sec regeneration (+22% scaling per level).',
  },
  kinnie_bottle: {
    id: 'kinnie_bottle',
    name: 'Ice-Cold Kinnie',
    malteseTag: 'Bittersweet Boost',
    icon: './icons/kinnie.jpg',
    description: '-9% Weapon Cooldowns (+22% scaling per level).',
  },
  cisk_can: {
    id: 'cisk_can',
    name: 'Cisk Chill Can',
    malteseTag: 'Għal wara l-eżami',
    icon: './icons/cisk.jpg',
    description: '+12% All Weapon Damage (+22% scaling per level).',
  },
  ftira: {
    id: 'ftira',
    name: 'Ftira biż-Żejt',
    malteseTag: 'Tuna, Capers & Kunserva',
    icon: './icons/ftira.jpg',
    description: '+18 Max Ħajja HP & +1.2 Armor (+22% scaling per level).',
  },
  earphones: {
    id: 'earphones',
    name: 'Noise-Cancelling Earphones',
    malteseTag: 'Ma nisma xejn!',
    icon: './icons/headphones.jpg',
    description: '+11% Damage (+22% scaling per level).',
  },
  mcast_id: {
    id: 'mcast_id',
    name: 'MCAST Student ID',
    malteseTag: 'Stipendju Verified',
    icon: './icons/mcast_id.svg',
    description: '+18% € Coin Value & +14% Pickup Magnet Radius.',
  },
  luzzu_eye: {
    id: 'luzzu_eye',
    name: 'Luzzu Eye Charm',
    malteseTag: 'Għajn tal-Luzzu',
    icon: './icons/luzzu_eye.jpg',
    description: '+12% Luck (drops & crits) & +10% Rarity Luck per level.',
  },
  bus_schedule: {
    id: 'bus_schedule',
    name: 'Route 82 Timetable',
    malteseTag: 'Paola • MCAST',
    icon: './icons/tallinja_bus.jpg',
    description: '-7.5% Active Skill & Weapon Cooldowns per level.',
  },
  xemxija: {
    id: 'xemxija',
    name: 'Maltese Sunglasses',
    malteseTag: 'Xinxillanti',
    icon: './icons/sunglasses.jpg',
    description: '+7% Move Speed per level (+22% scaling).',
  },
  grip_tape: {
    id: 'grip_tape',
    name: 'Pro Bat Grip Tape',
    malteseTag: 'MCAST Sports Gear',
    icon: './icons/baseball_bat.jpg',
    description: '+9% Attack Area Size per level (+22% scaling).',
  },
  steel_bearings: {
    id: 'steel_bearings',
    name: 'Precision Steel Bearings',
    malteseTag: 'IET Workshop Stock',
    icon: './icons/steel_bearings.jpg',
    description: '+18% Projectile Speed & +1–4 Bonus Pierce.',
  },
  bunsen_catalyst: {
    id: 'bunsen_catalyst',
    name: 'Bunsen Catalyst',
    malteseTag: 'IAS Lab Reagent',
    icon: './icons/bunsen_catalyst.jpg',
    description: '-5.5% Weapon Cooldowns per level (Chemistry Synergy piece).',
  },
  harbour_rope: {
    id: 'harbour_rope',
    name: 'Braided Harbour Rope',
    malteseTag: 'Maritime Rigging',
    icon: './icons/rope.jpg',
    description: '+1.5 Armor & +4% Attack Area per level.',
  },
  fertile_soil: {
    id: 'fertile_soil',
    name: 'Red Maltese Soil',
    malteseTag: 'Ħamrija Ħamra',
    icon: './icons/red_soil.jpg',
    description: '+10% Weapon & Harvest Damage per level.',
  },
  qaghaq_ghasel: {
    id: 'qaghaq_ghasel',
    name: 'Qagħaq tal-Għasel',
    malteseTag: 'Honey Ring Boost',
    icon: './icons/qaghaq_ghasel.jpg',
    description: '+10% EXP Gain from all XP gems per level.',
  },
  bcrs_pass: {
    id: 'bcrs_pass',
    name: 'BCRS Bottle Bag',
    malteseTag: '10c Magnet Reach',
    icon: './icons/bcrs_bottle.jpg',
    description: '+24% Pickup Magnet Range & +5% Move Speed per level.',
  },
  festa_murtali: {
    id: 'festa_murtali',
    name: 'Festa Petard Box',
    malteseTag: '+10% Enemy Swarm',
    icon: './icons/festa_fireworks.jpg',
    description: '+10% Number of Enemies & +12% Euro Coin Gain per level.',
  },
  valletta_megaphone: {
    id: 'valletta_megaphone',
    name: 'Busker Megaphone',
    malteseTag: '+15% Enemy Swarm',
    icon: './icons/megaphone.jpg',
    description: '+15% Number of Enemies & +7% Attack Area Size per level.',
  },
  maltese_cross: {
    id: 'maltese_cross',
    name: "Salib ta' Malta",
    malteseTag: 'Eight-Pointed Relic',
    icon: './icons/maltese_cross.jpg',
    description: '+18% Critical Damage & +3.5% Critical Hit Chance per level.',
  },
  hobz_zejt: {
    id: 'hobz_zejt',
    name: 'Ħobż biż-Żejt',
    malteseTag: 'Kunserva & Olives',
    icon: './icons/hobz_zejt.jpg',
    description: '+16 Max Ħajja HP & +0.35 Ħajja/sec Regen per level.',
  },
  twistees_pack: {
    id: 'twistees_pack',
    name: 'Cheesy Twistees',
    malteseTag: 'Cisk Companion',
    icon: './icons/twistees.jpg',
    description: '+16% Pickup Radius & +7% EXP Gain per level.',
  },
  festa_dropper: {
    id: 'festa_dropper',
    name: 'Kaxxa tal-Festa',
    malteseTag: 'Power-Up Specialist',
    icon: './icons/festa_murtali.svg',
    description: '+25% Power-Up Drop Frequency (Horses, Bricks, Fireworks, Imqaret) per level.',
  },
  tackle_box: {
    id: 'tackle_box',
    name: 'Kaxxa tas-Sajd',
    malteseTag: 'Marsaxlokk Rig',
    icon: './icons/tackle_box.svg',
    description: '+8% Critical Hit Chance & +14% Luck per level (+22% scaling).',
  },
  hard_hat: {
    id: 'hard_hat',
    name: 'Elmu tal-Bini',
    malteseTag: 'Site Protection',
    icon: './icons/hard_hat.svg',
    description: '+2.5 Armor & +24 Max Ħajja HP per level (+22% scaling).',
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
      modifierLabel: '+€10 & +15% Damage, +15% Crowd Density',
      icon: './icons/euro_note.jpg',
      applyEffect: (run) => {
        run.addEuros(10);
        run.addTempDamageBonus(0.15);
        run.addNextZoneSpawnMult(1.15);
      },
    },
    {
      id: 'souvenir_alley',
      title: 'Souvenir Stall Detour',
      subtitle: 'Ħanut tat-Tifkiriet',
      description: 'Grab a lucky Maltese trinket off a market stand before heading to the bays.',
      modifierLabel: 'Gain a Random Unlocked Accessory',
      icon: './icons/luzzu_eye.jpg',
      applyEffect: (run) => {
        run.grantRandomRelic();
      },
    },
  ];

export interface SynergyDef {
  id: string;
  name: string;
  requirement: string;
  effectText: string;
}

export const SYNERGY_DEFS: SynergyDef[] = [
  {
    id: 'kinetic_cleave',
    name: 'Kinetic Cleave',
    requirement: 'Melee Weapon (Bat / Hoe / Hook / Backpack) + Move Speed ≥ +25%',
    effectText: '+22% Damage & +12% Attack Area',
  },
  {
    id: 'overpressure_chem',
    name: 'Overpressure Chemistry',
    requirement: 'Kinnie / Flask / Murtal + Kinnie Bottle or Bunsen Catalyst',
    effectText: '+20% Attack Area & -10% Weapon Cooldowns',
  },
  {
    id: 'sharpshooter',
    name: 'Sharpshooter Ricochet',
    requirement: 'Crit Chance ≥ 25% + Bonus Pierce ≥ 2 (Bearings/Slingshot/Coin)',
    effectText: '+0.45× Crit DMG Multiplier Bonus',
  },
  {
    id: 'iron_commuter',
    name: 'Fortified Commuter',
    requirement: 'Armor ≥ 5 + HP Regen ≥ 2.2/s (Ftira / Ħobż biż-Żejt / Pastizzi)',
    effectText: '+22 Max Ħajja & +2 Armor',
  },
  {
    id: 'festa_greed',
    name: 'Festa Greed Engine',
    requirement: 'Enemy Swarm ≥ 130% + EXP Gain ≥ 120%',
    effectText: '+28% Rarity Luck ("Tad-duluri!") & -8% Cooldowns',
  },
];

export function buildKioskShopItems(
  ownedRelics: RelicId[],
  rngPickRelic: () => RelicId | null,
  costMult = 1
): ShopItem[] {
  const randomRelic = rngPickRelic();
  const c = (base: number) => Math.max(40, Math.round(base * costMult));
  const items: ShopItem[] = [
    {
      id: 'shop_pastizzi',
      name: '2 Pastizzi tal-Irkotta',
      subtitle: 'Fresh from Il-Kjosk',
      description: 'Restores 50% of your Max Ħajja HP immediately.',
      icon: './icons/pastizz.jpg',
      cost: c(80),
      sold: false,
      kind: 'heal',
    },
    {
      id: 'shop_ftira',
      name: 'Ftira biż-Żejt',
      subtitle: 'Hearty Maltese Lunch',
      description: '+20 Max Ħajja HP and heals 25 HP.',
      icon: './icons/ftira.jpg',
      cost: c(120),
      sold: false,
      kind: 'max_hp',
    },
    {
      id: 'shop_imqaret',
      name: 'Hot Imqaret Pack',
      subtitle: 'Sugar Rush',
      description: '+10% Move Speed for the rest of the run.',
      icon: './icons/imqaret.jpg',
      cost: c(110),
      sold: false,
      kind: 'speed',
    },
    {
      id: 'shop_espresso',
      name: 'Kafè Malti (Double)',
      subtitle: 'Pure Focus',
      description: '+15% Weapon Damage for the rest of the run.',
      icon: './icons/espresso.jpg',
      cost: c(140),
      sold: false,
      kind: 'damage',
    },
    {
      id: 'shop_reroll',
      name: 'Extra Draft Rerolls (+2)',
      subtitle: 'Lucky Dip',
      description: 'Gain +2 Rerolls for upcoming Level-Up cards.',
      icon: './icons/reroll_dice.svg',
      cost: c(70),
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
      cost: c(160),
      sold: false,
      kind: 'relic',
      relicId: randomRelic,
    });
  }

  return items;
}

export function buildVendorShopItems(
  ownedWeapons: Map<WeaponId, number>,
  ownedRelics: RelicId[],
  rngPickWeapon: () => WeaponId | null,
  rngPickRelic: () => RelicId | null,
  rngChance: (p: number) => boolean,
  costMult = 1,
  maxAccessorySlots = 6
): ShopItem[] {
  const c = (base: number) => Math.max(40, Math.round(base * costMult));
  const items: ShopItem[] = [];

  const pickedWeapon = rngPickWeapon();
  if (pickedWeapon) {
    const wDef = WEAPONS[pickedWeapon];
    const curLv = ownedWeapons.get(pickedWeapon) ?? 0;
    items.push({
      id: `vendor_wpn_${pickedWeapon}`,
      name: curLv > 0 ? `${wDef.name} (+1 Lv)` : wDef.name,
      subtitle: curLv > 0 ? `Black-Market Tune-Up (Lv.${curLv}→${curLv + 1})` : `Street Bargain Weapon`,
      description: wDef.description,
      icon: wDef.icon,
      cost: c(curLv > 0 ? 130 : 160),
      sold: false,
      kind: 'weapon',
      weaponId: pickedWeapon,
    });
  } else {
    items.push({
      id: 'vendor_spice_espresso',
      name: 'Contraband Espresso Shot',
      subtitle: 'Special Price My Friend!',
      description: '+15% Weapon Damage for the rest of the run.',
      icon: './icons/espresso.jpg',
      cost: c(100),
      sold: false,
      kind: 'damage',
    });
  }

  const pickedRelic = rngPickRelic();
  if (pickedRelic) {
    const rDef = RELICS[pickedRelic];
    items.push({
      id: `vendor_rel_${pickedRelic}`,
      name: rDef.name,
      subtitle: 'Random Accessory Deal',
      description: rDef.description,
      icon: rDef.icon,
      cost: c(120),
      sold: false,
      kind: 'relic',
      relicId: pickedRelic,
    });
  } else {
    items.push({
      id: 'vendor_luck_dice',
      name: 'Street Vendor Dice (+2)',
      subtitle: 'Lucky Shuffle',
      description: 'Gain +2 Rerolls for upcoming Level-Up cards.',
      icon: './icons/reroll_dice.svg',
      cost: c(60),
      sold: false,
      kind: 'reroll',
    });
  }

  if (!ownedRelics.includes('xemxija') && ownedRelics.length < maxAccessorySlots) {
    const shades = RELICS.xemxija;
    items.push({
      id: 'vendor_shades_relic',
      name: 'Signature Shades (Special Price!)',
      subtitle: 'Signature Accessory Deal',
      description: shades.description,
      icon: shades.icon,
      cost: c(100),
      sold: false,
      kind: 'relic',
      relicId: 'xemxija',
    });
  } else if (rngChance(0.5)) {
    items.push({
      id: 'vendor_polarized_shades',
      name: 'Polarized Designer Shades',
      subtitle: '"Best quality boss!"',
      description: '+15% Weapon Damage — crisp glare-free aim.',
      icon: './icons/sunglasses.jpg',
      cost: c(110),
      sold: false,
      kind: 'damage',
    });
  } else {
    items.push({
      id: 'vendor_sport_shades',
      name: 'Turbo Tourist Shades',
      subtitle: '"Only €90 for you!"',
      description: '+10% Move Speed for the rest of the run.',
      icon: './icons/sunglasses.jpg',
      cost: c(90),
      sold: false,
      kind: 'speed',
    });
  }

  if (rngChance(0.65)) {
    items.push({
      id: 'vendor_imqaret_full',
      name: 'Fresh Imqaret Tray',
      subtitle: 'Rare Golden Pastry',
      description: 'Restores 100% of your Max Ħajja HP immediately.',
      icon: './icons/imqaret.jpg',
      cost: c(110),
      sold: false,
      kind: 'full_heal',
    });
  } else {
    items.push({
      id: 'vendor_ftira_deal',
      name: 'Harbour Ftira Special',
      subtitle: 'Extra Filling',
      description: '+20 Max Ħajja HP and heals 25 HP.',
      icon: './icons/ftira.jpg',
      cost: c(90),
      sold: false,
      kind: 'max_hp',
    });
  }

  return items;
}
