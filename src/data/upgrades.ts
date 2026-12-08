import type {
  EvolutionDef,
  EvolutionId,
  RelicDef,
  RelicId,
  RouteOption,
  ShopItem,
  WeaponDef,
  WeaponId,
} from '../types';

export const WEAPONS: Record<WeaponId, WeaponDef> = {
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
    maxLevel: 5,
    levels: [
      { damage: 22, cooldown: 1.35, count: 1, range: 16, knockback: 4.5, pierce: 1, areaScale: 1.0 },
      { damage: 29, cooldown: 1.2, count: 1, range: 17, knockback: 5.0, pierce: 2, areaScale: 1.1 },
      { damage: 37, cooldown: 1.05, count: 2, range: 18, knockback: 5.5, pierce: 2, areaScale: 1.2 },
      { damage: 47, cooldown: 0.92, count: 2, range: 20, knockback: 6.0, pierce: 3, areaScale: 1.3 },
      { damage: 60, cooldown: 0.78, count: 3, range: 22, knockback: 7.0, pierce: 3, areaScale: 1.45 },
    ],
  },
};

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
    description: '+25 Max Sabar HP & passive +1.2 HP/sec regeneration.',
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
    description: '+30 Max Sabar HP & +2 Armor (reduces hit damage).',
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
};

export const ROUTE_CHOICES: RouteOption[] = [
  {
    id: 'pastizzi_shortcut',
    title: 'Pastizzerija Shortcut',
    subtitle: 'Passaġġ tal-Kjosk',
    description: 'Cut past the sizzling pastizzi oven. Warm aroma restores your patience.',
    modifierLabel: 'Heal 45% Sabar HP + €6',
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
    modifierLabel: 'Gain a Random Maltese Relic',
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
      description: 'Restores 50% of your Max Sabar HP immediately.',
      icon: './icons/pastizz.jpg',
      cost: 8,
      sold: false,
      kind: 'heal',
    },
    {
      id: 'shop_ftira',
      name: 'Ftira biż-Żejt',
      subtitle: 'Hearty Maltese Lunch',
      description: '+20 Max Sabar HP and heals 25 HP.',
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
      subtitle: 'Maltese Relic',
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
