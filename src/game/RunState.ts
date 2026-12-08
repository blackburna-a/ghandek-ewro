import type {
  BeggarType,
  ClassId,
  DifficultyId,
  EvolutionId,
  PlayerStats,
  RelicId,
  RunSnapshotMutator,
  SaveData,
  UpgradeOption,
  WeaponId,
} from '../types';
import { BASE_PLAYER_STATS, DIFFICULTIES, META_UPGRADES, STUDENT_CLASSES } from '../data/config';
import { EVOLUTIONS, RELICS, WEAPONS } from '../data/upgrades';
import { SeededRNG } from '../utils/rng';

export class RunState implements RunSnapshotMutator {
  readonly seed: string;
  readonly rng: SeededRNG;
  readonly difficultyId: DifficultyId;
  readonly classId: ClassId;

  weapons = new Map<WeaponId, number>();
  relics: RelicId[] = [];
  evolutions: EvolutionId[] = [];
  banishedIds = new Set<string>();

  stats: PlayerStats;
  level = 1;
  xp = 0;
  xpToNext = 38;
  pendingLevelUps = 0;

  euros = 0;
  score = 0;
  kills = 0;
  zoneIndex = 0;
  waveNumber = 1;
  endlessMode = false;
  endlessWave = 0;
  elapsedSec = 0;

  rerollsLeft = 1;
  banishesLeft = 1;

  tempDamageBonus = 0;
  tempSpeedBonus = 0;
  nextZoneSpawnMult = 1;

  activeSkillCooldown = 0;
  dashCooldownTimer = 0;

  encounteredBeggars = new Set<BeggarType>();

  private readonly saveData: SaveData;

  constructor(seed: string, difficultyId: DifficultyId, classId: ClassId, saveData: SaveData) {
    this.seed = seed;
    this.rng = new SeededRNG(seed);
    this.difficultyId = difficultyId;
    this.classId = classId;
    this.saveData = saveData;

    const cls = STUDENT_CLASSES[classId];
    this.weapons.set(cls.startingWeapon, 1);
    this.relics.push(cls.startingRelic);
    this.euros = cls.startingEuros + saveData.metaUpgrades.starting_euro * META_UPGRADES.starting_euro.perRankValue;
    this.rerollsLeft = 1 + saveData.metaUpgrades.rerolls * META_UPGRADES.rerolls.perRankValue;

    this.stats = {
      hp: BASE_PLAYER_STATS.maxHp,
      maxHp: BASE_PLAYER_STATS.maxHp,
      speed: BASE_PLAYER_STATS.speed,
      damageMult: 1,
      cooldownMult: 1,
      critChance: 0.06,
      pickupRadius: BASE_PLAYER_STATS.pickupRadius,
      luck: 0,
      armor: 0,
      dashCooldown: BASE_PLAYER_STATS.dashCooldown,
      areaMult: 1,
      projSpeedMult: 1,
      bonusPierce: 0,
    };

    this.recalculateStats(true);
  }

  recalculateStats(fillHp = false): void {
    const cls = STUDENT_CLASSES[this.classId];
    const meta = this.saveData.metaUpgrades;
    const prevMax = this.stats.maxHp;

    let maxHp =
      BASE_PLAYER_STATS.maxHp +
      cls.hpBonus +
      meta.max_hp * META_UPGRADES.max_hp.perRankValue +
      (this.level - 1) * 4;
    let speed =
      (BASE_PLAYER_STATS.speed + cls.speedBonus) *
      (1 + meta.move_speed * META_UPGRADES.move_speed.perRankValue + this.tempSpeedBonus);
    let damageMult = 1 + this.tempDamageBonus + (this.level - 1) * 0.03;
    let cooldownMult = 1;
    let critChance = 0.06 + cls.critBonus + meta.luck * META_UPGRADES.luck.perRankValue;
    let pickupRadius = BASE_PLAYER_STATS.pickupRadius;
    let luck = meta.luck * META_UPGRADES.luck.perRankValue;
    let armor = 0;
    let dashCd = BASE_PLAYER_STATS.dashCooldown * (1 - cls.dashCdrBonus);
    let areaMult = 1;
    let projSpeedMult = 1;
    let bonusPierce = 0;

    for (const r of this.relics) {
      switch (r) {
        case 'tallinja_card':
          speed *= 1.12;
          dashCd *= 0.85;
          break;
        case 'pastizzi_pouch':
          maxHp += 25;
          break;
        case 'kinnie_bottle':
          cooldownMult *= 0.88;
          break;
        case 'cisk_can':
          damageMult += 0.18;
          break;
        case 'ftira':
          maxHp += 30;
          armor += 2;
          break;
        case 'earphones':
          damageMult += 0.15;
          break;
        case 'mcast_id':
          pickupRadius *= 1.2;
          break;
        case 'luzzu_eye':
          critChance += 0.12;
          luck += 0.12;
          break;
        case 'bus_schedule':
          cooldownMult *= 0.9;
          break;
        case 'xemxija':
          speed *= 1.12;
          critChance += 0.1;
          break;
        case 'grip_tape':
          areaMult += 0.22;
          damageMult += 0.12;
          break;
        case 'steel_bearings':
          projSpeedMult += 0.25;
          bonusPierce += 2;
          break;
        case 'bunsen_catalyst':
          areaMult += 0.25;
          cooldownMult *= 0.9;
          break;
        case 'harbour_rope':
          maxHp += 20;
          armor += 2;
          areaMult += 0.18;
          break;
      }
    }

    this.stats.maxHp = Math.round(maxHp);
    if (fillHp) {
      this.stats.hp = this.stats.maxHp;
    } else if (this.stats.maxHp > prevMax) {
      this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + (this.stats.maxHp - prevMax));
    } else {
      this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp);
    }

    this.stats.speed = speed;
    this.stats.damageMult = damageMult;
    this.stats.cooldownMult = Math.max(0.55, cooldownMult);
    this.stats.critChance = Math.min(0.75, critChance);
    this.stats.pickupRadius = pickupRadius;
    this.stats.luck = luck;
    this.stats.armor = armor;
    this.stats.dashCooldown = Math.max(0.95, dashCd);
    this.stats.areaMult = areaMult;
    this.stats.projSpeedMult = projSpeedMult;
    this.stats.bonusPierce = bonusPierce;
  }

  hasRelic(id: RelicId): boolean {
    return this.relics.includes(id);
  }

  hasEvolution(id: EvolutionId): boolean {
    return this.evolutions.includes(id);
  }

  addXp(amount: number): boolean {
    this.xp += amount;
    let leveled = false;
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level += 1;
      this.pendingLevelUps += 1;
      this.xpToNext = Math.round(35 + this.level * 18 + Math.pow(this.level, 1.35) * 5);
      this.recalculateStats(false);
      this.heal(4);
      leveled = true;
    }
    return leveled;
  }

  heal(amount: number): number {
    const before = this.stats.hp;
    this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + amount);
    return Math.round(this.stats.hp - before);
  }

  healPercent(pct: number): void {
    this.heal(Math.round(this.stats.maxHp * pct));
  }

  addEuros(amount: number): void {
    const mult = this.hasRelic('mcast_id') ? 1.25 : 1;
    this.euros += Math.max(1, Math.round(amount * mult));
  }

  addTempDamageBonus(amount: number): void {
    this.tempDamageBonus += amount;
    this.recalculateStats(false);
  }

  addTempSpeedBonus(amount: number): void {
    this.tempSpeedBonus += amount;
    this.recalculateStats(false);
  }

  addNextZoneSpawnMult(mult: number): void {
    this.nextZoneSpawnMult *= mult;
  }

  grantRandomRelic(): string | null {
    const pool = (Object.keys(RELICS) as RelicId[]).filter((id) => !this.relics.includes(id));
    if (pool.length === 0) return null;
    const picked = this.rng.pick(pool);
    this.relics.push(picked);
    this.recalculateStats(false);
    return picked;
  }

  buildLevelUpChoices(count = 3): UpgradeOption[] {
    const candidates: UpgradeOption[] = [];

    // 1. Check Weapon Evolutions (Weapon Lv >= 4 + paired Relic owned)
    for (const evo of Object.values(EVOLUTIONS)) {
      const wLv = this.weapons.get(evo.weaponId) ?? 0;
      if (!this.hasEvolution(evo.id) && wLv >= 4 && this.hasRelic(evo.relicId)) {
        candidates.push({
          id: `evo_${evo.id}`,
          kind: 'evolution',
          evolutionId: evo.id,
          title: evo.name,
          subtitle: 'MALTESE EVOLUTION',
          description: evo.description,
          icon: evo.icon,
          rarity: 'evolution',
        });
      }
    }

    // 2. Weapons (new or level up, cap 4 weapons unless already owned)
    const ownedCount = this.weapons.size;
    for (const def of Object.values(WEAPONS)) {
      const lv = this.weapons.get(def.id) ?? 0;
      if (lv >= def.maxLevel) continue;
      if (lv === 0 && ownedCount >= 4) continue;
      const optId = `wpn_${def.id}`;
      if (this.banishedIds.has(optId)) continue;

      const nextSpec = def.levels[Math.min(lv, def.levels.length - 1)];
      const curSpec = lv > 0 ? def.levels[lv - 1] : null;
      const statPreview = curSpec
        ? `DMG ${curSpec.damage} → ${nextSpec.damage} • CD ${curSpec.cooldown.toFixed(2)}s → ${nextSpec.cooldown.toFixed(2)}s`
        : `DMG ${nextSpec.damage} • Count ${nextSpec.count} • CD ${nextSpec.cooldown.toFixed(2)}s`;

      candidates.push({
        id: optId,
        kind: 'weapon',
        weaponId: def.id,
        title: def.name,
        subtitle: lv === 0 ? `New Weapon • ${def.malteseTag}` : `Lv.${lv} → Lv.${lv + 1}`,
        description: def.description,
        statPreview,
        icon: def.icon,
        rarity: lv === 0 ? 'rare' : 'common',
        nextLevel: lv + 1,
      });
    }

    // 3. Relics (cap 6 relics)
    if (this.relics.length < 6) {
      for (const rel of Object.values(RELICS)) {
        if (this.hasRelic(rel.id)) continue;
        const optId = `rel_${rel.id}`;
        if (this.banishedIds.has(optId)) continue;
        candidates.push({
          id: optId,
          kind: 'relic',
          relicId: rel.id,
          title: rel.name,
          subtitle: `Maltese Relic • ${rel.malteseTag}`,
          description: rel.description,
          icon: rel.icon,
          rarity: 'rare',
        });
      }
    }

    // Ensure evolutions appear upfront when unlocked, and shuffle remaining pool
    const evos = candidates.filter((c) => c.kind === 'evolution');
    const others = this.rng.shuffle(candidates.filter((c) => c.kind !== 'evolution'));
    const chosen = [...evos, ...others].slice(0, count);

    // Fallback stat options if everything is maxed out
    const fallbacks: UpgradeOption[] = [
      {
        id: 'stat_heal',
        kind: 'stat',
        statKey: 'heal_max',
        title: 'Fresh Pastizzi Box',
        subtitle: 'Instant Recovery',
        description: 'Restore 40% Sabar HP and gain +10 Max Sabar.',
        statPreview: '+40% Sabar HP • +10 Max Sabar',
        icon: './icons/pastizz.jpg',
        rarity: 'common',
      },
      {
        id: 'stat_damage',
        kind: 'stat',
        statKey: 'damage_up',
        title: 'Double Espresso',
        subtitle: 'Stat Boost',
        description: '+12% All Weapon Damage for this run.',
        statPreview: '+12% All Weapon Damage',
        icon: './icons/espresso.svg',
        rarity: 'common',
      },
      {
        id: 'stat_euros',
        kind: 'stat',
        statKey: 'euro_stash',
        title: 'Found €10 Note',
        subtitle: 'Valletta Luck',
        description: 'Pick up +€10 for Il-Kjosk shop.',
        statPreview: '+€10 Wallet',
        icon: './icons/euro_note.svg',
        rarity: 'common',
      },
    ];

    while (chosen.length < count && fallbacks.length > 0) {
      chosen.push(fallbacks.shift()!);
    }
    return chosen;
  }

  applyUpgradeOption(opt: UpgradeOption): void {
    if (opt.kind === 'weapon' && opt.weaponId) {
      const cur = this.weapons.get(opt.weaponId) ?? 0;
      this.weapons.set(opt.weaponId, Math.min(WEAPONS[opt.weaponId].maxLevel, cur + 1));
    } else if (opt.kind === 'relic' && opt.relicId) {
      if (!this.relics.includes(opt.relicId)) {
        this.relics.push(opt.relicId);
        this.recalculateStats(false);
      }
    } else if (opt.kind === 'evolution' && opt.evolutionId) {
      if (!this.evolutions.includes(opt.evolutionId)) {
        this.evolutions.push(opt.evolutionId);
      }
    } else if (opt.kind === 'stat') {
      if (opt.statKey === 'heal_max') {
        this.stats.maxHp += 10;
        this.healPercent(0.4);
      } else if (opt.statKey === 'damage_up') {
        this.addTempDamageBonus(0.12);
      } else if (opt.statKey === 'euro_stash') {
        this.addEuros(10);
      } else if (opt.statKey === 'speed_up') {
        this.addTempSpeedBonus(0.08);
      }
    }
  }

  computeStipendjuEarned(victory: boolean): number {
    const diffMult = DIFFICULTIES[this.difficultyId].stipendjuMult;
    const metaMult = 1 + this.saveData.metaUpgrades.stipendju_bonus * META_UPGRADES.stipendju_bonus.perRankValue;
    const base =
      10 +
      Math.floor(this.kills * 0.4) +
      this.zoneIndex * 14 +
      (victory ? 35 : 0) +
      this.endlessWave * 8;
    return Math.max(8, Math.round(base * diffMult * metaMult));
  }
}
