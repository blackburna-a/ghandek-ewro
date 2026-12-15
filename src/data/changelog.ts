export interface ChangelogEntry {
  version: string;
  dateLabel: string;
  title: string;
  badge?: string;
  highlights: string[];
}

export const LATEST_VERSION = 'v2.7';

export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    version: LATEST_VERSION,
    dateLabel: '15 Dec 2026',
    title: 'Characters & Street Details',
    badge: 'LATEST',
    highlights: [
      'Remodelled characters, made enemies taller and updated all seven hairstyles with full hair colouring.',
      'Detailed item models are now always on. Benches, fountains and bus shelters have new detailing.',
      'Refreshed the Malta home screen and Mowbajl animations. Fixed the Customise preview resizing on mobile.',
    ],
  },
  {
    version: 'v2.6',
    dateLabel: '13 Dec 2026',
    title: 'Roguelike Depth & Polish Patch',
    highlights: [
      'Added Transport Malta checkpoint contraband deals and live mid-run Tal-Linja delay mini-objectives.',
      'Expanded item family synergies with four-piece capstone bonuses and Class Mastery progression perks.',
      'Added equippable Tal-Linja Card Mods and three-minute Endless Festa Escalation votes.',
      'Added Co-op revive shockwaves, cross-beam flashlight reactions, and a Boss Trophy cabinet inside Mowbajl.',
      'Added a co-op-only old man selling roses who offers a massive party-wide blessing at a steep cost.',
      'Added L-Aħħar Ċans and Ħajja Żejda survival upgrades to the Level Up menu.',
      'Added two Għal pjaċir dodge-survival modes featuring escalating boss waves of giant fish and towering skyscrapers, passive-only upgrades, and unlockable Angler & Construction Worker classes.',
      'Reworked 224 pickups, weapons, relics, dishes, gear, tickets & upgrade models in 3D.',
      'Fixed timed boss extraction pacing, dish selection live sync, and mobile portrait touch button spacing.',
    ],
  },
  {
    version: 'v2.5',
    dateLabel: '13 Dec 2026',
    title: 'Mowbajl Overhaul, Park & Ride & Game Modes',
    highlights: [
      'Added the Marsa Park & Ride bus terminal arena alongside map-by-map campaign progression.',
      'Introduced selectable game modes per map including the brisk Qiegħed/a Tard rush.',
      'Added an E-Scooter power-up pickup for rapid temporary street speed.',
      'Redesigned the main screen around the Mowbajl smartphone interface, adding Super 5, Guide, and Bala’ Te support.',
      'Updated boss encounters with a dedicated top-of-screen bar and strengthened combat pacing.',
      'Added explicit character gender selection and subtle visual auras on rare and legendary gear.',
      'Added pre-run dish selection right before commuting, with independent meals per co-op player.',
    ],
  },
  {
    version: 'v2.4',
    dateLabel: '13 Dec 2026',
    title: 'Mediterranean Roguelike Expansion',
    highlights: [
      'Introduced Torrential Fish Rain storms and Enemalta daytime heatwaves or night blackouts.',
      'Added the mid-run Oz Sofra Turkish kebab stall offering risky trade-off pacts.',
      'Added item set synergies, glowing Elite enemy variants, and toggleable Xirokk run mutators.',
      'Added Class Masteries with alternate specials, Daily Challenges, Boss Chests, Medals, and controller support.',
    ],
  },
  {
    version: 'v2.3',
    dateLabel: '12 Dec 2026',
    title: 'Cast & Power-Up Polish',
    highlights: [
      'Hitched traditional Maltese Karozzini carriages to stampeding horse squads.',
      'Slowed falling apartment buildings before crumbling into animated rubble.',
      'Expanded custom low-poly characters and enemy street variants.',
    ],
  },
  {
    version: 'v2.2',
    dateLabel: '11 Dec 2026',
    title: 'Aldo Moro Bridge & Quests',
    highlights: [
      'Made the Aldo Moro bridge climbable and added a tap-to-expand live tactical map.',
      'Added rotating Faċendi quests and cosmetic milestone rewards.',
    ],
  },
  {
    version: 'v2.1',
    dateLabel: '10 Dec 2026',
    title: 'Mediterranean Mayhem',
    highlights: [
      'Launched Maypole grocery, Terranova clothing, ScratchiZ tickets, Super 5, and Maltese cooking.',
      'Added Aldo Moro Road and Raħal Ġdid MCAST maps alongside overhauled night lighting.',
    ],
  },
];
