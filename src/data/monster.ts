export const MONSTER_FLAVOURS = {
  monster_original: { name: 'Original', speed: 2, color: 0x9fe529 },
  monster_ultra: { name: 'Ultra White', speed: 2.5, color: 0xe9f9ff },
  monster_mango: { name: 'Mango Loco', speed: 3, color: 0xff932c },
} as const;

export type MonsterFlavour = keyof typeof MONSTER_FLAVOURS;
export const MONSTER_SECONDS = 10;

export function isMonster(kind: string): kind is MonsterFlavour {
  return Object.prototype.hasOwnProperty.call(MONSTER_FLAVOURS, kind);
}

export class MonsterBoost {
  flavour: MonsterFlavour | null = null;
  seconds = 0;

  get speed(): number {
    return this.flavour ? MONSTER_FLAVOURS[this.flavour].speed : 1;
  }

  collect(flavour: MonsterFlavour): void {
    if (MONSTER_FLAVOURS[flavour].speed >= this.speed) this.flavour = flavour;
    this.seconds = MONSTER_SECONDS;
  }

  tick(dt: number): void {
    if (this.seconds <= 0) return;
    this.seconds = Math.max(0, this.seconds - dt);
    if (!this.seconds) this.flavour = null;
  }
}
