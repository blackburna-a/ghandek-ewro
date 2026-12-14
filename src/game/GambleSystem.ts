import type {
  ItemRarity,
  SaveData,
  ScratchCardInstance,
  ScratchTileOutcome,
  Super5Entry,
} from '../types';
import {
  GEAR_CATALOG,
  SCRATCH_TICKETS,
  SUPER5_ENTRY_TIERS,
  SUPER5_EXCLUSIVE_ITEMS,
  type GearItemDef,
} from '../data/items';
import { saveProgress } from '../utils/storage';
import { grantGear, ownsGear } from './EconomySystem';
import { recordQuestEvent } from './QuestSystem';

const MAX_UNSCRATCHED_CARDS = 50;
const MAX_STORED_CARDS = 65;
const MAX_SUPER5_HISTORY = 20;
const DUPLICATE_SCRATCH_BONUS = 180;
const DUPLICATE_SUPER5_BONUS = 220;

interface ScratchSymbol {
  label: string;
  icon: string;
}

const SCRATCH_SYMBOLS: ScratchSymbol[] = [
  { label: 'Pastizz', icon: './icons/pastizz.jpg' },
  { label: 'Kinnie', icon: './icons/kinnie.jpg' },
  { label: 'Luzzu Eye', icon: './icons/luzzu_eye.jpg' },
  { label: 'Maltese Cross', icon: './icons/maltese_cross.jpg' },
  { label: 'Tallinja', icon: './icons/tallinja_bus.jpg' },
  { label: 'Cisk', icon: './icons/cisk.jpg' },
  { label: 'Ftira', icon: './icons/ftira.jpg' },
  { label: 'Euro Coin', icon: './icons/euro_coin.jpg' },
  { label: 'Festa', icon: './icons/festa_fireworks.jpg' },
];

export interface TicketOddsRow {
  outcome: 'loss' | 'breakeven' | 'profit' | 'jackpot';
  label: string;
  probabilityPct: number;
  payoutDesc: string;
}

export interface TicketOddsTable {
  ticketId: string;
  name: string;
  subtitle: string;
  cost: number;
  rarity: ItemRarity;
  lossPct: number;
  breakevenPct: number;
  profitPct: number;
  jackpotPct: number;
  rows: TicketOddsRow[];
  exclusiveItems: GearItemDef[];
}

export function getTicketOddsTable(ticketId: string): TicketOddsTable | null {
  const def = SCRATCH_TICKETS[ticketId];
  if (!def) return null;

  const toPct = (p: number): number => Math.round(p * 1000) / 10;
  const lossPct = toPct(def.lossProb);
  const breakevenPct = toPct(def.breakevenProb);
  const profitPct = toPct(def.profitProb);
  const jackpotPct = toPct(def.jackpotProb);

  const exclusiveItems = def.exclusiveJackpotItems
    .map((id) => GEAR_CATALOG[id])
    .filter((g): g is GearItemDef => Boolean(g));

  const rows: TicketOddsRow[] = [
    {
      outcome: 'jackpot',
      label: 'Grand Jackpot',
      probabilityPct: jackpotPct,
      payoutDesc:
        exclusiveItems.length > 0
          ? `${def.jackpotPayout} Stipendju + Exclusive Gear`
          : `${def.jackpotPayout} Stipendju`,
    },
    {
      outcome: 'profit',
      label: 'Profit Win',
      probabilityPct: profitPct,
      payoutDesc: `${def.profitRange[0]}–${def.profitRange[1]} Stipendju`,
    },
    {
      outcome: 'breakeven',
      label: 'Break-Even',
      probabilityPct: breakevenPct,
      payoutDesc: `${def.breakevenPayout} Stipendju`,
    },
    {
      outcome: 'loss',
      label: 'No Match',
      probabilityPct: lossPct,
      payoutDesc: '0 Stipendju',
    },
  ];

  return {
    ticketId: def.id,
    name: def.name,
    subtitle: def.subtitle,
    cost: def.cost,
    rarity: def.rarity,
    lossPct,
    breakevenPct,
    profitPct,
    jackpotPct,
    rows,
    exclusiveItems,
  };
}

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function randomInt(min: number, max: number): number {
  const lo = Math.ceil(Math.min(min, max));
  const hi = Math.floor(Math.max(min, max));
  return lo + Math.floor(Math.random() * (hi - lo + 1));
}

function buildScratchTiles(
  outcomeKind: ScratchCardInstance['outcomeKind'],
  prizeStipendju: number,
  breakevenPayout: number,
  profitRange: [number, number]
): ScratchTileOutcome[] {
  const pool = shuffleInPlace([...SCRATCH_SYMBOLS]);
  if (outcomeKind === 'loss') {
    // 2 pairs + 2 singles ensures zero 3-of-a-kind matches.
    const tiles: ScratchTileOutcome[] = [
      { label: pool[0].label, icon: pool[0].icon, value: breakevenPayout, matched: false },
      { label: pool[0].label, icon: pool[0].icon, value: breakevenPayout, matched: false },
      { label: pool[1].label, icon: pool[1].icon, value: profitRange[0], matched: false },
      { label: pool[1].label, icon: pool[1].icon, value: profitRange[0], matched: false },
      { label: pool[2].label, icon: pool[2].icon, value: profitRange[1], matched: false },
      { label: pool[3].label, icon: pool[3].icon, value: breakevenPayout, matched: false },
    ];
    return shuffleInPlace(tiles);
  }

  const winSym = pool[0];
  const distractors = pool.slice(1, 5);
  const decoyValues = [breakevenPayout, profitRange[0], profitRange[1]];
  const tiles: ScratchTileOutcome[] = [
    { label: winSym.label, icon: winSym.icon, value: prizeStipendju, matched: true },
    { label: winSym.label, icon: winSym.icon, value: prizeStipendju, matched: true },
    { label: winSym.label, icon: winSym.icon, value: prizeStipendju, matched: true },
    { label: distractors[0].label, icon: distractors[0].icon, value: decoyValues[0], matched: false },
    { label: distractors[0].label, icon: distractors[0].icon, value: decoyValues[1], matched: false },
    { label: distractors[1].label, icon: distractors[1].icon, value: decoyValues[2], matched: false },
  ];
  return shuffleInPlace(tiles);
}

function pruneScratchCards(save: SaveData): void {
  if (save.scratchCards.length <= MAX_STORED_CARDS) return;
  const claimedIds = save.scratchCards.filter((c) => c.claimed).map((c) => c.instanceId);
  while (save.scratchCards.length > MAX_STORED_CARDS && claimedIds.length > 0) {
    const dropId = claimedIds.shift();
    const idx = save.scratchCards.findIndex((c) => c.instanceId === dropId);
    if (idx >= 0) save.scratchCards.splice(idx, 1);
  }
}

export function createRolledScratchCard(
  save: SaveData,
  ticketId: string,
  pricePaid: number
): ScratchCardInstance | null {
  const def = SCRATCH_TICKETS[ticketId];
  if (!def) return null;

  const unscratchedCount = save.scratchCards.filter((c) => !c.claimed && !c.scratched).length;
  if (unscratchedCount >= MAX_UNSCRATCHED_CARDS) {
    return null;
  }

  const totalWeight = def.lossProb + def.breakevenProb + def.profitProb + def.jackpotProb;
  let roll = Math.random() * totalWeight;
  let outcomeKind: ScratchCardInstance['outcomeKind'] = 'loss';
  if (roll < def.lossProb) {
    outcomeKind = 'loss';
  } else if ((roll -= def.lossProb) < def.breakevenProb) {
    outcomeKind = 'breakeven';
  } else if ((roll -= def.breakevenProb) < def.profitProb) {
    outcomeKind = 'profit';
  } else {
    outcomeKind = 'jackpot';
  }

  let prizeStipendju = 0;
  let prizeItemId: string | undefined;
  if (outcomeKind === 'breakeven') {
    prizeStipendju = def.breakevenPayout;
  } else if (outcomeKind === 'profit') {
    prizeStipendju = randomInt(def.profitRange[0], def.profitRange[1]);
  } else if (outcomeKind === 'jackpot') {
    prizeStipendju = def.jackpotPayout;
    if (def.exclusiveJackpotItems.length > 0) {
      const idx = Math.floor(Math.random() * def.exclusiveJackpotItems.length);
      prizeItemId = def.exclusiveJackpotItems[idx];
    }
  }

  const instance: ScratchCardInstance = {
    instanceId: `sc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    ticketId: def.id,
    purchasedAt: Date.now(),
    pricePaid: Math.max(0, Math.floor(pricePaid)),
    outcomeKind,
    prizeStipendju,
    prizeItemId,
    tiles: buildScratchTiles(outcomeKind, prizeStipendju, def.breakevenPayout, def.profitRange),
    scratched: false,
    claimed: false,
  };

  save.scratchCards.push(instance);
  pruneScratchCards(save);
  saveProgress(save);
  return instance;
}

export function buyScratchCard(
  save: SaveData,
  ticketId: string
): { ok: boolean; card?: ScratchCardInstance; reason?: string } {
  const def = SCRATCH_TICKETS[ticketId];
  if (!def) {
    return { ok: false, reason: 'Unknown scratch ticket tier.' };
  }
  const unscratchedCount = save.scratchCards.filter((c) => !c.claimed && !c.scratched).length;
  if (unscratchedCount >= MAX_UNSCRATCHED_CARDS) {
    return { ok: false, reason: `Ticket pouch is full (${MAX_UNSCRATCHED_CARDS} unscratched max).` };
  }
  if (save.stipendju < def.cost) {
    return { ok: false, reason: 'Not enough Stipendju.' };
  }

  save.stipendju -= def.cost;
  const card = createRolledScratchCard(save, ticketId, def.cost);
  if (!card) {
    // Refund defensively if card creation failed.
    save.stipendju += def.cost;
    return { ok: false, reason: 'Could not create scratch card.' };
  }
  return { ok: true, card };
}

export function grantDroppedScratchCard(
  save: SaveData,
  isBoss: boolean
): ScratchCardInstance | null {
  const weights: Array<{ id: string; weight: number }> = isBoss
    ? [
        { id: 'ticket_lucky_ewro', weight: 0.15 },
        { id: 'ticket_tombola_blitz', weight: 0.35 },
        { id: 'ticket_maltese_treasures', weight: 0.34 },
        { id: 'ticket_golden_festa', weight: 0.16 },
      ]
    : [
        { id: 'ticket_lucky_ewro', weight: 0.58 },
        { id: 'ticket_tombola_blitz', weight: 0.28 },
        { id: 'ticket_maltese_treasures', weight: 0.11 },
        { id: 'ticket_golden_festa', weight: 0.03 },
      ];

  const validWeights = weights.filter((w) => Boolean(SCRATCH_TICKETS[w.id]));
  const total = validWeights.reduce((acc, w) => acc + w.weight, 0);
  if (total <= 0) return null;

  let roll = Math.random() * total;
  let pickedId = validWeights[0].id;
  for (const w of validWeights) {
    if (roll < w.weight) {
      pickedId = w.id;
      break;
    }
    roll -= w.weight;
  }
  return createRolledScratchCard(save, pickedId, 0);
}

export interface ClaimScratchResult {
  ok: boolean;
  won: boolean;
  outcomeKind: ScratchCardInstance['outcomeKind'];
  stipendju: number;
  itemDef?: GearItemDef;
  convertedDuplicateBonus?: number;
  rewardText: string;
  reason?: string;
}

export function claimScratchCard(save: SaveData, instanceId: string): ClaimScratchResult {
  const card = save.scratchCards.find((c) => c.instanceId === instanceId);
  if (!card) {
    return {
      ok: false,
      won: false,
      outcomeKind: 'loss',
      stipendju: 0,
      rewardText: 'Scratch card not found.',
      reason: 'Scratch card not found.',
    };
  }
  if (card.claimed) {
    return {
      ok: false,
      won: false,
      outcomeKind: card.outcomeKind,
      stipendju: 0,
      rewardText: 'Scratch card already claimed.',
      reason: 'Already claimed.',
    };
  }

  card.scratched = true;
  card.claimed = true;

  let totalStipendju = card.prizeStipendju;
  let itemDef: GearItemDef | undefined;
  let convertedDuplicateBonus: number | undefined;

  if (card.prizeStipendju > 0) {
    save.stipendju += card.prizeStipendju;
  }

  if (card.prizeItemId) {
    const grantStatus = grantGear(save, card.prizeItemId);
    const catalogDef = GEAR_CATALOG[card.prizeItemId];
    if (grantStatus === 'granted' && catalogDef) {
      itemDef = catalogDef;
    } else if (grantStatus === 'duplicate') {
      convertedDuplicateBonus = DUPLICATE_SCRATCH_BONUS;
      totalStipendju += DUPLICATE_SCRATCH_BONUS;
      save.stipendju += DUPLICATE_SCRATCH_BONUS;
    }
  }

  if (card.outcomeKind !== 'loss') {
    save.gambleWins = (save.gambleWins ?? 0) + 1;
  }

  pruneScratchCards(save);
  recordQuestEvent(save, 'scratch_scratched', 1);
  saveProgress(save);

  const won = card.outcomeKind !== 'loss';
  let rewardText = 'No matching symbols this time.';
  if (won) {
    const parts: string[] = [];
    if (totalStipendju > 0) parts.push(`+${totalStipendju} Stipendju`);
    if (itemDef) parts.push(`Unlocked ${itemDef.name}`);
    if (convertedDuplicateBonus) parts.push(`Duplicate gear converted (+${convertedDuplicateBonus} Stipendju)`);
    rewardText = parts.join(' • ');
  }

  return {
    ok: true,
    won,
    outcomeKind: card.outcomeKind,
    stipendju: totalStipendju,
    itemDef,
    convertedDuplicateBonus,
    rewardText,
  };
}

export function buySuper5Entry(
  save: SaveData,
  numbers: number[],
  cost: number
): { ok: boolean; entry?: Super5Entry; reason?: string } {
  const validTier = SUPER5_ENTRY_TIERS.some((t) => t.cost === cost);
  if (!validTier) {
    return { ok: false, reason: 'Invalid Super 5 entry tier.' };
  }
  if (!Array.isArray(numbers) || numbers.length !== 5) {
    return { ok: false, reason: 'Pick exactly 5 numbers.' };
  }
  const unique = new Set<number>();
  for (const n of numbers) {
    if (!Number.isInteger(n) || n < 1 || n > 99) {
      return { ok: false, reason: 'Numbers must be integers from 1 to 99.' };
    }
    unique.add(n);
  }
  if (unique.size !== 5) {
    return { ok: false, reason: 'All 5 numbers must be unique.' };
  }
  if (save.stipendju < cost) {
    return { ok: false, reason: 'Not enough Stipendju.' };
  }

  save.stipendju -= cost;
  const entry: Super5Entry = {
    entryId: `s5_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    numbers: Array.from(unique).sort((a, b) => a - b),
    cost,
    createdAt: Date.now(),
    eligibleAfterRunCount: save.totalRuns + 1,
    drawn: false,
    claimed: false,
  };
  save.super5.entries.push(entry);
  saveProgress(save);
  return { ok: true, entry };
}

export function isSuper5EntryReady(save: SaveData, entry: Super5Entry): boolean {
  return save.totalRuns >= entry.eligibleAfterRunCount && !entry.drawn;
}

function drawUniqueSuper5Numbers(): number[] {
  const picked = new Set<number>();
  while (picked.size < 5) {
    picked.add(1 + Math.floor(Math.random() * 99));
  }
  return Array.from(picked).sort((a, b) => a - b);
}

function pickSuper5ExclusiveGear(save: SaveData, preferCrown: boolean): string | undefined {
  const candidates = [...SUPER5_EXCLUSIVE_ITEMS];
  if (preferCrown && !ownsGear(save, 'gear_jackpot_crown')) {
    return 'gear_jackpot_crown';
  }
  const unowned = candidates.filter((id) => !ownsGear(save, id));
  const pool = unowned.length > 0 ? unowned : candidates;
  return pool[Math.floor(Math.random() * pool.length)];
}

export interface ResolveSuper5Result {
  ok: boolean;
  entry?: Super5Entry;
  matches: number;
  drawnNumbers: number[];
  stipendju: number;
  itemDef?: GearItemDef;
  convertedDuplicateBonus?: number;
  rewardText: string;
  reason?: string;
}

export function resolveSuper5Entry(save: SaveData, entryId: string): ResolveSuper5Result {
  const entryIdx = save.super5.entries.findIndex((e) => e.entryId === entryId);
  if (entryIdx < 0) {
    return {
      ok: false,
      matches: 0,
      drawnNumbers: [],
      stipendju: 0,
      rewardText: 'Super 5 ticket not found.',
      reason: 'Entry not found.',
    };
  }
  const entry = save.super5.entries[entryIdx];
  if (entry.claimed || entry.drawn) {
    return {
      ok: false,
      entry,
      matches: entry.matches ?? 0,
      drawnNumbers: entry.drawnNumbers ?? [],
      stipendju: 0,
      rewardText: 'Super 5 ticket already drawn.',
      reason: 'Already claimed.',
    };
  }
  if (!isSuper5EntryReady(save, entry)) {
    return {
      ok: false,
      entry,
      matches: 0,
      drawnNumbers: [],
      stipendju: 0,
      rewardText: 'Complete a run before drawing this ticket.',
      reason: 'Not ready yet.',
    };
  }

  let drawnNumbers = drawUniqueSuper5Numbers();
  const playerSet = new Set(entry.numbers);
  let matches = drawnNumbers.filter((n) => playerSet.has(n)).length;

  let payoutStipendju = 0;
  let candidateItemId: string | undefined;

  if (matches < 2 && save.super5.consecutiveLosses + 1 >= 5) {
    // Hidden bad-luck protection: ensure 2 matches and refund 80% of streak spend.
    const missingPlayerNumbers = shuffleInPlace(
      entry.numbers.filter((n) => !drawnNumbers.includes(n))
    );
    const nonMatchingIndices: number[] = [];
    for (let i = 0; i < drawnNumbers.length; i++) {
      if (!playerSet.has(drawnNumbers[i])) {
        nonMatchingIndices.push(i);
      }
    }
    const needed = 2 - matches;
    for (let i = 0; i < needed && i < missingPlayerNumbers.length && i < nonMatchingIndices.length; i++) {
      drawnNumbers[nonMatchingIndices[i]] = missingPlayerNumbers[i];
    }
    drawnNumbers = drawnNumbers.sort((a, b) => a - b);
    matches = 2;
    payoutStipendju = Math.round((save.super5.streakSpent + entry.cost) * 0.8);
    save.super5.consecutiveLosses = 0;
    save.super5.streakSpent = 0;
  } else if (matches < 2) {
    save.super5.consecutiveLosses += 1;
    save.super5.streakSpent += entry.cost;
    payoutStipendju = 0;
  } else {
    save.super5.consecutiveLosses = 0;
    save.super5.streakSpent = 0;
    if (matches === 2) {
      payoutStipendju = Math.round(entry.cost * 1.6);
    } else if (matches === 3) {
      payoutStipendju = Math.round(entry.cost * 4.5);
    } else if (matches === 4) {
      payoutStipendju = Math.round(entry.cost * 14);
      if (Math.random() < 0.35) {
        candidateItemId = pickSuper5ExclusiveGear(save, false);
      }
    } else {
      payoutStipendju = Math.round(entry.cost * 45);
      candidateItemId = pickSuper5ExclusiveGear(save, true);
    }
  }

  let totalStipendju = payoutStipendju;
  let itemDef: GearItemDef | undefined;
  let convertedDuplicateBonus: number | undefined;

  if (payoutStipendju > 0) {
    save.stipendju += payoutStipendju;
  }

  if (candidateItemId) {
    const grantStatus = grantGear(save, candidateItemId);
    const catalogDef = GEAR_CATALOG[candidateItemId];
    if (grantStatus === 'granted' && catalogDef) {
      itemDef = catalogDef;
    } else if (grantStatus === 'duplicate') {
      convertedDuplicateBonus = DUPLICATE_SUPER5_BONUS;
      totalStipendju += DUPLICATE_SUPER5_BONUS;
      save.stipendju += DUPLICATE_SUPER5_BONUS;
    }
  }

  entry.drawn = true;
  entry.claimed = true;
  entry.drawnNumbers = drawnNumbers;
  entry.matches = matches;
  entry.payoutStipendju = totalStipendju;
  entry.prizeItemId = candidateItemId;

  save.super5.entries.splice(entryIdx, 1);
  save.super5.history.unshift(entry);
  if (save.super5.history.length > MAX_SUPER5_HISTORY) {
    save.super5.history = save.super5.history.slice(0, MAX_SUPER5_HISTORY);
  }
  save.super5.drawsCompleted += 1;
  if (matches >= 2 || totalStipendju > 0 || Boolean(candidateItemId)) {
    save.gambleWins = (save.gambleWins ?? 0) + 1;
  }
  saveProgress(save);

  let rewardText = `Matched ${matches} number${matches === 1 ? '' : 's'}. Better luck next draw!`;
  if (matches >= 2) {
    const parts = [`Matched ${matches} numbers! +${totalStipendju} Stipendju`];
    if (itemDef) parts.push(`Unlocked ${itemDef.name}`);
    if (convertedDuplicateBonus) {
      parts.push(`Duplicate gear bonus (+${convertedDuplicateBonus} Stipendju)`);
    }
    rewardText = parts.join(' • ');
  }

  return {
    ok: true,
    entry,
    matches,
    drawnNumbers,
    stipendju: totalStipendju,
    itemDef,
    convertedDuplicateBonus,
    rewardText,
  };
}
