/** Mulberry32 seeded PRNG for deterministic Valletta rogue-like runs. */
export class SeededRNG {
  private state: number;

  constructor(seedInput: string | number) {
    this.state = typeof seedInput === 'number' ? seedInput >>> 0 : hashSeed(seedInput);
    if (this.state === 0) this.state = 0x6d2b79f5;
  }

  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  int(minInclusive: number, maxInclusive: number): number {
    return Math.floor(this.range(minInclusive, maxInclusive + 1));
  }

  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)];
  }

  shuffle<T>(items: T[]): T[] {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  chance(probability: number): boolean {
    return this.next() < probability;
  }
}

export function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  const clean = str.trim().toUpperCase() || 'VALLETTA';
  for (let i = 0; i < clean.length; i++) {
    h ^= clean.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const SEED_WORDS = [
  'TRITON',
  'PASTIZZI',
  'KINNIE',
  'MCAST',
  'TALLINJA',
  'LUZZU',
  'XIROKK',
  'STIPENDJU',
  'VALLETTA',
  'FTIRA',
  'FESTA',
  'BIEB',
];

export function randomSeedCode(): string {
  const word = SEED_WORDS[Math.floor(Math.random() * SEED_WORDS.length)];
  const num = Math.floor(100 + Math.random() * 900);
  return `${word}-${num}`;
}
