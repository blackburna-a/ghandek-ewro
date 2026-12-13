export interface ChangelogEntry {
  version: string;
  dateLabel: string;
  title: string;
  badge?: string;
  highlights: string[];
}

export const LATEST_VERSION = 'v2.4';

export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    version: 'v2.4',
    dateLabel: '13 Dec 2026',
    title: 'Roguelike Expansion & Main Menu Overhaul',
    badge: 'LATEST',
    highlights: [
      '🌧️🐟 Torrential Rain & Falling Fish random storm event — dodge falling fish (12 DMG) before they flap on the street.',
      '⚡ Enemalta Powercuts — daytime heatwaves slow movement (-22%) & attack speed; nighttime blackouts shut down streetlamps while keeping your flashlight cone active.',
      '🥙 Oz Sofra Turkish Kebab stall mid-run event — choose from 4 high-risk, high-reward Kebab Pacts (buff + street curse).',
      '★ 5 Item Set Bonuses (Festa, Street Food, Harbour, Campus Tech, Brawler) unlocking passive 2-piece boosts & active 3-piece combat procs.',
      '🔥 Elite Enemy Modifiers (Enraged, Armoured, Siphoning, Volatile) with colored ground rings & bonus loot drops.',
      '🌋 6 Xirokk Heat Run Mutators (including Double Boss) + 📅 Daily Challenge (Il-Vjaġġ tal-Ġurnata) + 10-Level Class Masteries with Lv. 5 Alternate Specials.',
      '🏅 14 Malta Medals (Achievements), Kill-Streak Festa Fever bursts, Boss Chest 1/3/5 reward roulette, Co-op callouts (1–4), Gamepad support & downloadable 1200×675 PNG Victory Card.',
      '📱 Replaced cluttered Main Menu with a "Pull Up Your Phone" Maltese smartphone OS for Shop, Gamble, Inventory, Kitchen, Customise, Quests, Medals & Stats — plus ⚙️ Settings under PLAY and 📜 Changelog.',
      '⚖️ Nerfed per-level stat/rarity scaling and slowed single-player EXP pacing so builds max out around the 12–15 minute mark.',
    ],
  },
  {
    version: 'v2.3',
    dateLabel: '12 Dec 2026',
    title: 'Scratch-Modeled Cast & Power-Up Polish',
    highlights: [
      '🐎 Hitched traditional Maltese Karozzini carriages to stampeding horses.',
      '🏢 Slowed apartment drop fall speed so you see the 4-storey block descend before shattering into crumbling dust & 2s debris.',
      '🎟️ Fixed scratch card persistence inside the modal after completion on desktop.',
      '🎨 Modeled custom Quaternius-style 3D student & beggar casts with 3 distinct variants per enemy + varied street trees, bushes & signs.',
    ],
  },
  {
    version: 'v2.2',
    dateLabel: '11 Dec 2026',
    title: 'Aldo Moro Bridge, Tactical Map & Faċendi Quests',
    highlights: [
      '🌉 Made the Aldo Moro flyover bridge climbable as an elevated choke point.',
      '🗺️ Added tap-to-expand Tactical Minimap showing ground loot & player names.',
      '📈 Replaced hardcoded level cap with dynamic item-max EXP bar ((MAX) once all equipped weapons, accessories & evolutions are maxed).',
      '📋 Added rotating Daily, Weekly & Monthly Faċendi Quests with Stipendju & cosmetic rewards.',
      '🔍 Added vertical mobile zoom slider, Terranova 3D rotating item modal & 10× shop economy rebalance.',
    ],
  },
  {
    version: 'v2.1',
    dateLabel: '10 Dec 2026',
    title: 'Mediterranean Mayhem Overhaul',
    highlights: [
      '🇲🇹 Rebuilt rotating 3D Malta diorama with Gozo & Comino, harbour boats, passing plane & looping festa fireworks.',
      '🛍️ Added Maypole grocery, Terranova clothing store, ScratchiZ interactive scratch cards & Super 5 lottery.',
      '🍳 Added Maltese Cooking Kitchen for pre-run dish buffs + 3D Character Customisation (Stat & Cosmetic layers).',
      '🛣️ Added Aldo Moro Road (Marsa) & Raħal Ġdid MCAST maps, overhauled Night Mode with directional 1.25× flashlight cones, and added (?) Stat Encyclopaedia.',
    ],
  },
  {
    version: 'v2.0',
    dateLabel: '08 Dec 2026',
    title: 'Multi-Map Commute & 8-Player Co-op',
    highlights: [
      '📍 Added Rabat Is-Serkin, University of Malta Msida, and MCAST Mosta arenas.',
      '🤝 Expanded PeerJS Co-op up to 8 players with in-room settings & shared pause.',
      '📖 Added 3D rotatable Malta Codex, rarity-tiered level-up cards ("Tad-duluri!"), Sunglasses Vendor, and street drops.',
    ],
  },
];
