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
  relicLevels = new Map<RelicId, number>();
  evolutions: EvolutionId[] = [];
  banishedIds = new Set<string>();

  maxWeaponSlots = 4;
  maxAccessorySlots = 4;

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
  revivalsLeft = 0;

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

    const meta = saveData.metaUpgrades;
    const cls = STUDENT_CLASSES[classId];
    this.weapons.set(cls.startingWeapon, 1);
    this.relics.push(cls.startingRelic);
    this.relicLevels.set(cls.startingRelic, 1);

    this.maxWeaponSlots = 4 + (meta.weapon_slots ?? 0) * META_UPGRADES.weapon_slots.perRankValue;
    this.maxAccessorySlots = 4 + (meta.accessory_slots ?? 0) * META_UPGRADES.accessory_slots.perRankValue;

    this.euros = cls.startingEuros + (meta.starting_euro ?? 0) * META_UPGRADES.starting_euro.perRankValue;
    this.rerollsLeft = 1 + (meta.rerolls ?? 0) * META_UPGRADES.rerolls.perRankValue;
    this.banishesLeft = 1 + (meta.banishes ?? 0) * META_UPGRADES.banishes.perRankValue;
    this.revivalsLeft = (meta.revival ?? 0) * META_UPGRADES.revival.perRankValue;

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
      hpRegen: 0,
      xpMult: 1,
      enemyCountMult: 1,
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
      (meta.max_hp ?? 0) * META_UPGRADES.max_hp.perRankValue +
      (this.level - 1) * 4;
    let speed =
      (BASE_PLAYER_STATS.speed + cls.speedBonus) *
      (1 + (meta.move_speed ?? 0) * META_UPGRADES.move_speed.perRankValue + this.tempSpeedBonus);
    let damageMult =
      1 +
      this.tempDamageBonus +
      (meta.damage ?? 0) * META_UPGRADES.damage.perRankValue +
      (this.level - 1) * 0.03;
    let cooldownMult = 1 - (meta.attack_speed ?? 0) * META_UPGRADES.attack_speed.perRankValue;
    let critChance = 0.06 + cls.critBonus + (meta.luck ?? 0) * META_UPGRADES.luck.perRankValue;
    let pickupRadius =
      BASE_PLAYER_STATS.pickupRadius *
      (1 + (meta.pickup_radius ?? 0) * META_UPGRADES.pickup_radius.perRankValue);
    let luck = (meta.luck ?? 0) * META_UPGRADES.luck.perRankValue;
    let armor = (meta.armor ?? 0) * META_UPGRADES.armor.perRankValue;
    let dashCd = BASE_PLAYER_STATS.dashCooldown * (1 - cls.dashCdrBonus);
    let areaMult = 1 + (meta.area_size ?? 0) * META_UPGRADES.area_size.perRankValue;
    let projSpeedMult = 1;
    let bonusPierce = 0;
    let hpRegen = (meta.hp_regen ?? 0) * META_UPGRADES.hp_regen.perRankValue;
    let xpMult =
      1 +
      (meta.xp_gain ?? 0) * META_UPGRADES.xp_gain.perRankValue +
      (meta.crowd_curse ?? 0) * 0.1;
    let enemyCountMult = 1 + (meta.crowd_curse ?? 0) * META_UPGRADES.crowd_curse.perRankValue;

    for (const r of this.relics) {
      const lv = this.relicLevels.get(r) ?? 1;
      const scale = 1 + (lv - 1) * 0.55;
      switch (r) {
        case 'tallinja_card':
          speed *= 1 + 0.12 * scale;
          dashCd *= Math.pow(0.85, scale);
          break;
        case 'pastizzi_pouch':
          maxHp += Math.round(25 * scale);
          hpRegen += 1.2 * scale;
          break;
        case 'kinnie_bottle':
          cooldownMult *= Math.pow(0.88, scale);
          break;
        case 'cisk_can':
          damageMult += 0.18 * scale;
          break;
        case 'ftira':
          maxHp += Math.round(30 * scale);
          armor += Math.round(2 * lv);
          break;
        case 'earphones':
          damageMult += 0.15 * scale;
          break;
        case 'mcast_id':
          pickupRadius *= 1 + 0.2 * scale;
          break;
        case 'luzzu_eye':
          critChance += 0.12 * scale;
          luck += 0.12 * scale;
          break;
        case 'bus_schedule':
          cooldownMult *= Math.pow(0.9, scale);
          break;
        case 'xemxija':
          speed *= 1 + 0.12 * scale;
          critChance += 0.1 * scale;
          break;
        case 'grip_tape':
          areaMult += 0.22 * scale;
          damageMult += 0.12 * scale;
          break;
        case 'steel_bearings':
          projSpeedMult += 0.25 * scale;
          bonusPierce += 1 + lv;
          break;
        case 'bunsen_catalyst':
          areaMult += 0.25 * scale;
          cooldownMult *= Math.pow(0.9, scale);
          break;
        case 'harbour_rope':
          maxHp += Math.round(20 * scale);
          armor += 1 + lv;
          areaMult += 0.18 * scale;
          break;
        case 'fertile_soil':
          areaMult += 0.18 * scale;
          damageMult += 0.14 * scale;
          break;
        case 'qaghaq_ghasel':
          xpMult += 0.22 * scale;
          break;
        case 'bcrs_pass':
          pickupRadius *= 1 + 0.4 * scale;
          speed *= 1 + 0.08 * scale;
          break;
        case 'festa_murtali':
          enemyCountMult += 0.3 * scale;
          xpMult += 0.18 * scale;
          break;
        case 'valletta_megaphone':
          enemyCountMult += 0.35 * scale;
          areaMult += 0.15 * scale;
          break;
        case 'maltese_cross':
          critChance += 0.14 * scale;
          damageMult += 0.15 * scale;
          break;
        case 'hobz_zejt':
          maxHp += Math.round(25 * scale);
          hpRegen += 1.5 * scale;
          armor += Math.round(2 * lv);
          break;
        case 'twistees_pack':
          pickupRadius *= 1 + 0.25 * scale;
          xpMult += 0.12 * scale;
          cooldownMult *= Math.pow(0.92, scale);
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
    this.stats.cooldownMult = Math.max(0.4, cooldownMult);
    this.stats.critChance = Math.min(0.85, critChance);
    this.stats.pickupRadius = pickupRadius;
    this.stats.luck = luck;
    this.stats.armor = armor;
    this.stats.dashCooldown = Math.max(0.8, dashCd);
    this.stats.areaMult = areaMult;
    this.stats.projSpeedMult = projSpeedMult;
    this.stats.bonusPierce = bonusPierce;
    this.stats.hpRegen = hpRegen;
    this.stats.xpMult = xpMult;
    this.stats.enemyCountMult = enemyCountMult;
  }

  hasRelic(id: RelicId): boolean {
    return this.relics.includes(id);
  }

  getRelicLevel(id: RelicId): number {
    return this.relicLevels.get(id) ?? (this.hasRelic(id) ? 1 : 0);
  }

  hasEvolution(id: EvolutionId): boolean {
    return this.evolutions.includes(id);
  }

  addXp(amount: number): boolean {
    this.xp += Math.max(1, Math.round(amount * this.stats.xpMult));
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
    const idLv = this.getRelicLevel('mcast_id');
    const festaLv = this.getRelicLevel('festa_murtali');
    const mult =
      1 +
      (idLv > 0 ? 0.25 * (1 + (idLv - 1) * 0.55) : 0) +
      (festaLv > 0 ? 0.18 * (1 + (festaLv - 1) * 0.55) : 0);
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
    if (this.relics.length < this.maxAccessorySlots) {
      const pool = (Object.keys(RELICS) as RelicId[]).filter((id) => !this.relics.includes(id));
      if (pool.length > 0) {
        const picked = this.rng.pick(pool);
        this.relics.push(picked);
        this.relicLevels.set(picked, 1);
        this.recalculateStats(false);
        return picked;
      }
    }
    const upgradable = this.relics.filter((id) => this.getRelicLevel(id) < 5);
    if (upgradable.length === 0) return null;
    const picked = this.rng.pick(upgradable);
    this.relicLevels.set(picked, this.getRelicLevel(picked) + 1);
    this.recalculateStats(false);
    return picked;
  }

  buildLevelUpChoices(count = 3): UpgradeOption[] {
    const candidates: UpgradeOption[] = [];

    // 1. Check Weapon Evolutions (Weapon Lv >= 4 + paired Accessory owned)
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

    // 2. Weapons (new up to maxWeaponSlots, or level up existing)
    const ownedCount = this.weapons.size;
    for (const def of Object.values(WEAPONS)) {
      const lv = this.weapons.get(def.id) ?? 0;
      if (lv >= def.maxLevel) continue;
      if (lv === 0 && ownedCount >= this.maxWeaponSlots) continue;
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
        subtitle: lv === 0 ? `New Weapon • ${def.malteseTag}` : `Weapon Lv.${lv} → Lv.${lv + 1}`,
        description: def.description,
        statPreview,
        icon: def.icon,
        rarity: lv === 0 ? 'rare' : 'common',
        nextLevel: lv + 1,
      });
    }

    // 3. Accessories (new up to maxAccessorySlots, or level up existing up to Lv.5)
    const canAddRelic = this.relics.length < this.maxAccessorySlots;
    for (const rel of Object.values(RELICS)) {
      const lv = this.getRelicLevel(rel.id);
      if (lv >= 5) continue;
      if (lv === 0 && !canAddRelic) continue;
      const optId = `rel_${rel.id}`;
      if (this.banishedIds.has(optId)) continue;
      candidates.push({
        id: optId,
        kind: 'relic',
        relicId: rel.id,
        title: rel.name,
        subtitle: lv === 0 ? `New Accessory • ${rel.malteseTag}` : `Accessory Lv.${lv} → Lv.${lv + 1}`,
        description: rel.description,
        statPreview: lv === 0 ? 'Equip Accessory Slot' : '+55% Accessory Bonus Scaling',
        icon: rel.icon,
        rarity: lv === 0 ? 'rare' : 'common',
        nextLevel: lv + 1,
      });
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
        description: 'Restore 40% Ħajja HP and gain +10 Max Ħajja.',
        statPreview: '+40% Ħajja HP • +10 Max Ħajja',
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
        this.relicLevels.set(opt.relicId, 1);
      } else {
        this.relicLevels.set(opt.relicId, Math.min(5, this.getRelicLevel(opt.relicId) + 1));
      }
      this.recalculateStats(false);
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
    const metaMult = 1 + (this.saveData.metaUpgrades.stipendju_bonus ?? 0) * META_UPGRADES.stipendju_bonus.perRankValue;
    const base =
      10 +
      Math.floor(this.kills * 0.4) +
      this.zoneIndex * 14 +
      (victory ? 35 : 0) +
      this.endlessWave * 8;
    return Math.max(8, Math.round(base * diffMult * metaMult));
  }
}
