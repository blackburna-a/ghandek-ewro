import { MonsterBoost } from '../data/monster';
import type {
  ActiveMealBuff,
  BeggarType,
  ClassId,
  CursedDealId,
  DifficultyId,
  EndlessEscalationId,
  EvolutionId,
  GameModeId,
  MapId,
  MutatorId,
  OzSofraDealId,
  PlayerStats,
  RelicId,
  RunSnapshotMutator,
  SaveData,
  SetTagId,
  TalLinjaModId,
  UpgradeOption,
  UpgradeRarity,
  WeaponId,
  WeatherEventKind,
} from '../types';
import {
  BASE_PLAYER_STATS,
  DIFFICULTIES,
  GAME_MODES,
  isFunSurvivalMode,
  META_UPGRADES,
  RARITY_TIERS,
  STUDENT_CLASSES,
  isEvolutionUnlocked,
  isRelicUnlocked,
  isWeaponUnlocked,
} from '../data/config';
import {
  GEAR_CATALOG,
} from '../data/items';
import {
  OZ_SOFRA_DEALS,
  computeActiveSetCounts,
  computeMutatorEffects,
} from '../data/roguelike';
import { MAP_CONFIGS } from '../data/maps';
import { EVOLUTIONS, RELICS, WEAPONS } from '../data/upgrades';
import { SeededRNG } from '../utils/rng';
import { computeEquipmentBonuses } from './EconomySystem';

export class RunState implements RunSnapshotMutator {
  readonly seed: string;
  readonly difficultyId: DifficultyId;
  readonly classId: ClassId;
  readonly mapId: MapId;
  readonly gameMode: GameModeId;
  readonly targetDurationSec: number;
  readonly nightMode: boolean;
  readonly rng: SeededRNG;

  weapons = new Map<WeaponId, number>();
  weaponRarityMult = new Map<WeaponId, number>();
  relics: RelicId[] = [];
  relicLevels = new Map<RelicId, number>();
  relicRarityMult = new Map<RelicId, number>();
  evolutions: EvolutionId[] = [];
  banishedIds = new Set<string>();
  activeSynergies: string[] = [];

  maxWeaponSlots = 4;
  maxAccessorySlots = 4;

  stats: PlayerStats;
  level = 1;
  xp = 0;
  coopPlayerCount = 1;
  xpToNext = 54;
  pendingLevelUps = 0;
  pendingPostCapShop = false;

  euros = 0;
  private euroFracAccum = 0;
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
  lastChanceLeft = 0;
  extraLivesLeft = 0;
  extraLifeUsed = false;

  tempDamageBonus = 0;
  tempSpeedBonus = 0;
  tempMaxHpBonus = 0;
  tempArmorBonus = 0;
  tempDamageReduction = 0;
  tempHpRegenBonus = 0;
  tempDashCdrBonus = 0;
  awardedFunMilestones = new Set<number>();
  nextZoneSpawnMult = 1;

  cigSpeedTimer = 0;
  skateSpeedTimer = 0;
  scooterSpeedTimer = 0;
  readonly monster = new MonsterBoost();

  damageDealt = 0;
  damageTaken = 0;
  weaponDamage: Record<string, number> = {};
  bossKills = 0;
  eurosCollectedTotal = 0;
  pickupsCollected: Record<string, number> = {};

  activeSkillCooldown = 0;
  dashCooldownTimer = 0;

  encounteredBeggars = new Set<BeggarType>();

  readonly mutators: MutatorId[];
  readonly isDailyChallenge: boolean;
  readonly dailyDateKey: string | null;
  readonly useAltSpecial: boolean;
  readonly classMasteryLevel: number;
  coopUniqueClasses = 1;

  ozSofraDeals: OzSofraDealId[] = [];
  cursedDeals: CursedDealId[] = [];
  endlessEscalations: EndlessEscalationId[] = [];
  equippedCardMods: TalLinjaModId[] = [];
  roseBlessings = 0;
  trophyBonusCount = 0;
  weatherEvent: WeatherEventKind = 'none';
  weatherTimer = 0;
  fishStormsSurvivedInRun = 0;
  elitesKilledInRun = 0;
  bossChestsOpenedInRun = 0;
  tookBossDamage = false;

  killStreak = 0;
  killStreakTimer = 0;
  maxKillStreak = 0;
  festaFeverTimer = 0;
  nextFeverThreshold = 50;
  brawlerMomentum = 0;

  incomingDamageMult = 1;
  euroDropMult = 1;
  healDropMult = 1;
  shopCostMult = 1;
  enemySpeedMult = 1;
  eliteChanceMult = 1;
  doubleBossEnabled = false;
  activeSetCounts: Record<SetTagId, number> = {
    festa: 0,
    street_food: 0,
    harbour: 0,
    campus_tech: 0,
    brawler: 0,
  };

  readonly saveData: SaveData;
  readonly activeMealBuff: ActiveMealBuff | null;

  constructor(
    seed: string,
    difficultyId: DifficultyId,
    classId: ClassId,
    saveData: SaveData,
    mapId: MapId = 'valletta',
    nightMode = false,
    mealBuff: ActiveMealBuff | null = null,
    options?: {
      mutators?: MutatorId[];
      isDailyChallenge?: boolean;
      dailyDateKey?: string;
      useAltSpecial?: boolean;
      classMasteryLevel?: number;
      coopUniqueClasses?: number;
      gameMode?: GameModeId;
    }
  ) {
    this.seed = seed;
    this.rng = new SeededRNG(seed);
    this.difficultyId = difficultyId;
    this.classId = classId;
    this.mapId = mapId;
    const requestedMode: GameModeId = options?.gameMode ?? 'standard_10m';
    this.gameMode = requestedMode;
    this.targetDurationSec = GAME_MODES[requestedMode].durationSec;
    this.nightMode = nightMode;
    this.saveData = saveData;
    this.activeMealBuff = mealBuff;
    this.mutators = [...(options?.mutators ?? saveData.activeMutators ?? [])];
    this.isDailyChallenge = Boolean(options?.isDailyChallenge);
    this.dailyDateKey = this.isDailyChallenge ? (options?.dailyDateKey ?? null) : null;
    this.useAltSpecial = Boolean(options?.useAltSpecial);
    this.classMasteryLevel = Math.max(1, options?.classMasteryLevel ?? saveData.classMastery?.[classId]?.level ?? 1);
    this.coopUniqueClasses = Math.max(1, options?.coopUniqueClasses ?? 1);

    const isFun = isFunSurvivalMode(requestedMode);
    if (requestedMode === 'endless') {
      this.endlessMode = true;
      this.endlessWave = 1;
    }

    const meta = saveData.metaUpgrades;
    const mapCfg = MAP_CONFIGS[mapId];
    const cls = STUDENT_CLASSES[classId];
    this.equippedCardMods = [...(saveData.equippedCardMods ?? [])].slice(0, 2);
    this.trophyBonusCount = (saveData.ownedGear ?? []).filter((gid) => GEAR_CATALOG[gid]?.source === 'boss').length;

    const startWpnLv = this.equippedCardMods.includes('express_boarding') ? 2 : 1;
    const startRelLv = this.classMasteryLevel >= 3 ? 2 : 1;
    if (!isFun) {
      this.weapons.set(cls.startingWeapon, startWpnLv);
      this.weaponRarityMult.set(cls.startingWeapon, 1);
      this.relics.push(cls.startingRelic);
      this.relicLevels.set(cls.startingRelic, startRelLv);
      this.relicRarityMult.set(cls.startingRelic, 1);
    }

    this.maxWeaponSlots = 4 + (meta.weapon_slots ?? 0) * META_UPGRADES.weapon_slots.perRankValue;
    this.maxAccessorySlots = 4 + (meta.accessory_slots ?? 0) * META_UPGRADES.accessory_slots.perRankValue;

    this.euros = isFun
      ? 0
      : Math.round(
          (cls.startingEuros + (meta.starting_euro ?? 0) * META_UPGRADES.starting_euro.perRankValue) *
            Math.max(0.5, mapCfg.coinDropMult)
        );
    const masteryUtilityBonus = this.classMasteryLevel >= 7 ? 1 : 0;
    const discountReroll = this.equippedCardMods.includes('student_discount') ? 1 : 0;
    this.rerollsLeft = 1 + (meta.rerolls ?? 0) * META_UPGRADES.rerolls.perRankValue + masteryUtilityBonus + discountReroll;
    this.banishesLeft = 1 + (meta.banishes ?? 0) * META_UPGRADES.banishes.perRankValue + masteryUtilityBonus;
    this.revivalsLeft = (meta.revival ?? 0) * META_UPGRADES.revival.perRankValue;
    this.lastChanceLeft = (meta.last_chance ?? 0) * META_UPGRADES.last_chance.perRankValue;
    this.extraLivesLeft = (meta.extra_life ?? 0) * META_UPGRADES.extra_life.perRankValue;
    this.extraLifeUsed = false;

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
      rarityMod: 1,
      critMult: 1.75,
      powerupFreqMult: 1,
    };

    this.xpToNext = this.computeXpToNext(1);
    this.recalculateStats(true);
  }

  getMaxWeaponLevel(): number {
    return 10 + (this.saveData.metaUpgrades.extra_max_level ?? 0);
  }

  getMaxRelicLevel(): number {
    return 5 + (this.saveData.metaUpgrades.extra_max_level ?? 0);
  }

  getLevelCap(): number {
    return this.level;
  }

  isAllItemsMaxed(): boolean {
    if (isFunSurvivalMode(this.gameMode)) return false;
    const maxWpnLv = this.getMaxWeaponLevel();
    const maxRelLv = this.getMaxRelicLevel();

    // Unclaimed unlocked evolution waiting to be drafted
    for (const evo of Object.values(EVOLUTIONS)) {
      if (!isEvolutionUnlocked(evo.id, this.saveData)) continue;
      const wLv = this.weapons.get(evo.weaponId) ?? 0;
      if (!this.hasEvolution(evo.id) && wLv >= 4 && this.hasRelic(evo.relicId)) {
        return false;
      }
    }

    // Any owned weapon below max level
    for (const lv of this.weapons.values()) {
      if (lv < maxWpnLv) return false;
    }

    // Empty weapon slots that still have unlocked non-banished weapons available
    if (this.weapons.size < this.maxWeaponSlots) {
      for (const def of Object.values(WEAPONS)) {
        if (!isWeaponUnlocked(def.id, this.saveData)) continue;
        if ((this.weapons.get(def.id) ?? 0) > 0) continue;
        if (this.banishedIds.has(`wpn_${def.id}`)) continue;
        return false;
      }
    }

    // Any owned accessory below max level
    for (const id of this.relics) {
      if (this.getRelicLevel(id) < maxRelLv) return false;
    }

    // Empty accessory slots that still have unlocked non-banished accessories available
    if (this.relics.length < this.maxAccessorySlots) {
      for (const rel of Object.values(RELICS)) {
        if (!isRelicUnlocked(rel.id, this.saveData)) continue;
        if (this.relics.includes(rel.id)) continue;
        if (this.banishedIds.has(`rel_${rel.id}`)) continue;
        return false;
      }
    }

    return true;
  }

  isAtLevelCap(): boolean {
    return this.isAllItemsMaxed();
  }

  tickConsumableBuffs(dt: number): void {
    this.monster.tick(dt);
    let changed = false;
    if (this.cigSpeedTimer > 0) {
      this.cigSpeedTimer = Math.max(0, this.cigSpeedTimer - dt);
      if (this.cigSpeedTimer === 0) changed = true;
    }
    if (this.skateSpeedTimer > 0) {
      this.skateSpeedTimer = Math.max(0, this.skateSpeedTimer - dt);
      if (this.skateSpeedTimer === 0) changed = true;
    }
    if (this.scooterSpeedTimer > 0) {
      this.scooterSpeedTimer = Math.max(0, this.scooterSpeedTimer - dt);
      if (this.scooterSpeedTimer === 0) changed = true;
    }
    if (this.killStreak > 0) {
      this.killStreakTimer -= dt;
      if (this.killStreakTimer <= 0) {
        this.killStreak = 0;
        changed = true;
      }
    }
    if (this.festaFeverTimer > 0) {
      this.festaFeverTimer = Math.max(0, this.festaFeverTimer - dt);
      if (this.festaFeverTimer === 0) changed = true;
    }
    if (changed) {
      this.recalculateStats(false);
    }
  }

  recordKillStreak(): boolean {
    const prevTier = Math.floor(this.killStreak / 25);
    this.killStreak += 1;
    this.killStreakTimer = 4.6;
    if (this.killStreak > this.maxKillStreak) {
      this.maxKillStreak = this.killStreak;
    }
    let triggeredFever = false;
    if (this.killStreak >= this.nextFeverThreshold) {
      this.festaFeverTimer = 8.0;
      this.nextFeverThreshold += 75;
      triggeredFever = true;
    }
    if (Math.floor(this.killStreak / 25) !== prevTier || triggeredFever) {
      this.recalculateStats(false);
    }
    return triggeredFever;
  }

  applyOzSofraDeal(dealId: OzSofraDealId): boolean {
    const deal = OZ_SOFRA_DEALS.find((d) => d.id === dealId);
    if (!deal || this.ozSofraDeals.includes(dealId)) return false;
    this.ozSofraDeals.push(dealId);
    this.recalculateStats(false);
    return true;
  }

  applyCursedDeal(dealId: CursedDealId): boolean {
    if (this.cursedDeals.includes(dealId)) return false;
    this.cursedDeals.push(dealId);
    this.recalculateStats(false);
    return true;
  }

  applyEndlessEscalation(escId: EndlessEscalationId): boolean {
    if (this.endlessEscalations.includes(escId)) return false;
    this.endlessEscalations.push(escId);
    this.recalculateStats(false);
    return true;
  }

  applyRoseBlessing(): void {
    this.roseBlessings += 1;
    this.recalculateStats(false);
    this.stats.hp = this.stats.maxHp;
  }

  hasCardMod(id: TalLinjaModId): boolean {
    return this.equippedCardMods.includes(id);
  }

  setCoopUniqueClasses(count: number): void {
    const next = Math.max(1, count);
    if (next !== this.coopUniqueClasses) {
      this.coopUniqueClasses = next;
      this.recalculateStats(false);
    }
  }

  applyCigaretteBuff(): void {
    this.cigSpeedTimer = 12.0;
    this.recalculateStats(false);
  }

  applySkateboardBuff(): void {
    // Do not downgrade an active push e-scooter
    if (this.scooterSpeedTimer > 0) return;
    this.skateSpeedTimer = 13.0;
    this.recalculateStats(false);
  }

  applyScooterBuff(): void {
    // E-scooter overrides skateboard, does not override cigarette
    this.skateSpeedTimer = 0;
    this.scooterSpeedTimer = 15.0;
    this.recalculateStats(false);
  }

  recordWeaponDamage(sourceKey: string, amount: number): void {
    if (amount <= 0) return;
    this.damageDealt += amount;
    this.weaponDamage[sourceKey] = (this.weaponDamage[sourceKey] ?? 0) + amount;
  }

  recordPickup(kind: string): void {
    this.pickupsCollected[kind] = (this.pickupsCollected[kind] ?? 0) + 1;
  }

  getWeaponEffectiveMult(id: WeaponId): number {
    return this.weaponRarityMult.get(id) ?? 1.0;
  }

  recalculateStats(fillHp = false): void {
    const cls = STUDENT_CLASSES[this.classId];
    const meta = this.saveData.metaUpgrades;
    const eq = computeEquipmentBonuses(this.saveData, this.classId);
    const meal = this.activeMealBuff?.bonuses;
    const prevMax = this.stats.maxHp;

    let maxHp =
      BASE_PLAYER_STATS.maxHp +
      cls.hpBonus +
      (meta.max_hp ?? 0) * META_UPGRADES.max_hp.perRankValue +
      (eq.maxHp ?? 0) +
      (meal?.maxHp ?? 0) +
      this.tempMaxHpBonus +
      Math.round((this.level - 1) * 1.5);

    const cigBoost = this.cigSpeedTimer > 0 ? 0.22 : 0;
    const wheeledBoost = this.scooterSpeedTimer > 0 ? 0.85 : this.skateSpeedTimer > 0 ? 0.55 : 0;
    let speedMult =
      1 +
      (meta.move_speed ?? 0) * META_UPGRADES.move_speed.perRankValue +
      (eq.speed ?? 0) +
      (meal?.speed ?? 0) +
      this.tempSpeedBonus +
      cigBoost +
      wheeledBoost;

    let damageMult =
      1 +
      this.tempDamageBonus +
      (meta.damage ?? 0) * META_UPGRADES.damage.perRankValue +
      (eq.damageMult ?? 0) +
      (meal?.damageMult ?? 0) +
      (this.level - 1) * 0.006;
    let cooldownMult =
      1 -
      (meta.attack_speed ?? 0) * META_UPGRADES.attack_speed.perRankValue +
      (eq.cooldownMult ?? 0) +
      (meal?.cooldownMult ?? 0);
    let critChance =
      0.06 +
      cls.critBonus +
      (meta.luck ?? 0) * META_UPGRADES.luck.perRankValue +
      (eq.critChance ?? 0) +
      (meal?.critChance ?? 0);
    let pickupRadius =
      BASE_PLAYER_STATS.pickupRadius *
      (1 +
        (meta.pickup_radius ?? 0) * META_UPGRADES.pickup_radius.perRankValue +
        (eq.pickupRadius ?? 0) +
        (meal?.pickupRadius ?? 0));
    let luck = (meta.luck ?? 0) * META_UPGRADES.luck.perRankValue + (eq.luck ?? 0) + (meal?.luck ?? 0);
    let armor = (meta.armor ?? 0) * META_UPGRADES.armor.perRankValue + (eq.armor ?? 0) + (meal?.armor ?? 0);
    let dashCd = BASE_PLAYER_STATS.dashCooldown * (1 - cls.dashCdrBonus);
    let areaMult = 1 + (meta.area_size ?? 0) * META_UPGRADES.area_size.perRankValue;
    let projSpeedMult = 1;
    let bonusPierce = 0;
    let hpRegen =
      (meta.hp_regen ?? 0) * META_UPGRADES.hp_regen.perRankValue +
      (eq.hpRegen ?? 0) +
      (meal?.hpRegen ?? 0);
    let xpMult =
      1 +
      (meta.xp_gain ?? 0) * META_UPGRADES.xp_gain.perRankValue +
      (meta.crowd_curse ?? 0) * 0.05;
    let enemyCountMult = 1 + (meta.crowd_curse ?? 0) * META_UPGRADES.crowd_curse.perRankValue;
    let rarityMod = 1 + (meta.rarity_luck ?? 0) * META_UPGRADES.rarity_luck.perRankValue;
    let shopCostMult = 1;
    let critMult = 1.75 + (eq.critMult ?? 0) + (meal?.critMult ?? 0);
    let powerupFreqMult =
      1 +
      (meta.powerup_freq ?? 0) * META_UPGRADES.powerup_freq.perRankValue +
      (eq.powerupFreq ?? 0) +
      (meal?.powerupFreq ?? 0);

    for (const r of this.relics) {
      const lv = this.relicLevels.get(r) ?? 1;
      const rBoost = this.relicRarityMult.get(r) ?? 1.0;
      const scale = (1 + (lv - 1) * 0.22) * rBoost;
      switch (r) {
        case 'tallinja_card':
          speedMult += 0.09 * scale;
          dashCd *= Math.pow(0.88, scale);
          break;
        case 'pastizzi_pouch':
          maxHp += Math.round(16 * scale);
          hpRegen += 0.45 * scale;
          break;
        case 'kinnie_bottle':
          cooldownMult *= Math.pow(0.91, scale);
          break;
        case 'cisk_can':
          damageMult += 0.12 * scale;
          break;
        case 'ftira':
          maxHp += Math.round(18 * scale);
          armor += 1.2 * scale;
          break;
        case 'earphones':
          damageMult += 0.11 * scale;
          break;
        case 'mcast_id':
          pickupRadius *= 1 + 0.14 * scale;
          break;
        case 'luzzu_eye':
          luck += 0.12 * scale;
          critChance += 0.03 * scale;
          rarityMod += 0.1 * scale;
          break;
        case 'bus_schedule':
          cooldownMult *= Math.pow(0.925, scale);
          break;
        case 'xemxija':
          speedMult += 0.07 * scale;
          break;
        case 'grip_tape':
          areaMult += 0.09 * scale;
          break;
        case 'steel_bearings':
          projSpeedMult += 0.18 * scale;
          bonusPierce += Math.min(4, Math.ceil(lv * 0.7));
          break;
        case 'bunsen_catalyst':
          cooldownMult *= Math.pow(0.945, scale);
          break;
        case 'harbour_rope':
          armor += 1.5 * scale;
          areaMult += 0.04 * scale;
          break;
        case 'fertile_soil':
          damageMult += 0.1 * scale;
          break;
        case 'qaghaq_ghasel':
          xpMult += 0.1 * scale;
          break;
        case 'bcrs_pass':
          pickupRadius *= 1 + 0.24 * scale;
          speedMult += 0.05 * scale;
          break;
        case 'festa_murtali':
          enemyCountMult += 0.1 * scale;
          break;
        case 'valletta_megaphone':
          enemyCountMult += 0.15 * scale;
          areaMult += 0.07 * scale;
          break;
        case 'maltese_cross':
          critMult += 0.18 * scale;
          critChance += 0.035 * scale;
          break;
        case 'hobz_zejt':
          maxHp += Math.round(16 * scale);
          hpRegen += 0.35 * scale;
          break;
        case 'twistees_pack':
          pickupRadius *= 1 + 0.16 * scale;
          xpMult += 0.07 * scale;
          break;
        case 'festa_dropper':
          powerupFreqMult += 0.25 * scale;
          break;
        case 'tackle_box':
          critChance += 0.08 * scale;
          luck += 0.14 * scale;
          break;
        case 'hard_hat':
          armor += 2.5 * scale;
          maxHp += Math.round(24 * scale);
          break;
      }
    }

    armor += this.tempArmorBonus;
    hpRegen += this.tempHpRegenBonus;
    dashCd *= Math.max(0.45, 1 - this.tempDashCdrBonus);

    rarityMod += luck * 0.85;

    // Build Synergy Calculations — reward intentional combinations!
    const activeSyns: string[] = [];
    const hasMelee =
      this.weapons.has('baseball_bat') ||
      this.weapons.has('hoe') ||
      this.weapons.has('maritime_hook') ||
      this.weapons.has('backpack_swing');
    if (hasMelee && speedMult >= 1.25) {
      activeSyns.push('kinetic_cleave');
      damageMult += 0.22;
      areaMult += 0.12;
    }

    const hasChemWeapon =
      this.weapons.has('kinnie_spray') || this.weapons.has('lab_flask') || this.weapons.has('festa_petard');
    if (hasChemWeapon && (this.hasRelic('bunsen_catalyst') || this.hasRelic('kinnie_bottle'))) {
      activeSyns.push('overpressure_chem');
      areaMult += 0.2;
      cooldownMult *= 0.9;
    }

    const hasPierceWeapon = this.weapons.has('slingshot') || this.weapons.has('coin_toss') || bonusPierce >= 2;
    if (hasPierceWeapon && critChance >= 0.25) {
      activeSyns.push('sharpshooter');
      critMult += 0.45;
    }

    if (armor >= 5 && hpRegen >= 2.2) {
      activeSyns.push('iron_commuter');
      maxHp += 22;
      armor += 2;
    }

    if (enemyCountMult >= 1.3 && xpMult >= 1.2) {
      activeSyns.push('festa_greed');
      rarityMod += 0.28;
      cooldownMult *= 0.92;
    }

    this.activeSynergies = activeSyns;

    // Set Bonuses (2pc & 3pc item family synergies)
    this.activeSetCounts = computeActiveSetCounts(this.weapons.keys(), this.relics);
    if (this.activeSetCounts.festa >= 2) {
      critChance += 0.15;
      areaMult += 0.12;
      activeSyns.push('set_festa');
    }
    if (this.activeSetCounts.street_food >= 2) {
      maxHp += 20;
      hpRegen += 1.5;
      activeSyns.push('set_street_food');
    }
    if (this.activeSetCounts.harbour >= 2) {
      speedMult += 0.12;
      armor += 1;
      activeSyns.push('set_harbour');
    }
    if (this.activeSetCounts.campus_tech >= 2) {
      cooldownMult *= 0.88;
      pickupRadius *= 1.15;
      activeSyns.push('set_campus_tech');
    }
    if (this.activeSetCounts.brawler >= 2) {
      damageMult += 0.18;
      speedMult += 0.1;
      activeSyns.push('set_brawler');
      if (this.activeSetCounts.brawler >= 3) {
        damageMult += Math.min(0.35, this.brawlerMomentum * 0.35);
      }
    }

    // Class Mastery Milestones:
    // Lv.3+: starter relic starts Lv.2 | Lv.5: Alt Special | Lv.7+: +1 Reroll & Banish | Lv.10: +8% Crit & Gold Title
    if (this.classMasteryLevel > 1) {
      damageMult += (this.classMasteryLevel - 1) * 0.015;
      speedMult += (this.classMasteryLevel - 1) * 0.01;
    }
    if (this.classMasteryLevel >= 10) {
      critChance += 0.08;
    }

    // Tal-Linja Pre-Run Card Mods & Boss Trophy Flair
    if (this.trophyBonusCount > 0) {
      luck += Math.min(0.15, this.trophyBonusCount * 0.012);
    }
    if (this.hasCardMod('student_discount')) {
      shopCostMult *= 0.75;
    }
    if (this.hasCardMod('night_owl') && this.nightMode) {
      damageMult += 0.15;
    }
    if (this.hasCardMod('lucky_commuter') && this.banishesLeft > 0) {
      luck += this.banishesLeft * 0.12;
      rarityMod += this.banishesLeft * 0.12;
    }
    if (this.hasCardMod('pastizz_radar')) {
      powerupFreqMult += 0.35;
      pickupRadius *= 1.2;
    }
    if (this.activeSetCounts.brawler >= 4 && this.brawlerMomentum >= 0.8) {
      critMult += 0.25;
    }

    // Co-op Squad Course Diversity Aura (+5% Damage & XP per additional unique course)
    if (this.coopUniqueClasses > 1) {
      const extra = this.coopUniqueClasses - 1;
      damageMult += extra * 0.05;
      xpMult += extra * 0.05;
    }

    // Kill-Streak ("Genn!") & Festa Fever Buff
    if (this.killStreak > 0) {
      const streakTier = Math.min(4, Math.floor(this.killStreak / 25));
      speedMult += streakTier * 0.04;
      xpMult += streakTier * 0.05;
    }
    if (this.festaFeverTimer > 0) {
      damageMult += 0.25;
      speedMult += 0.15;
      cooldownMult *= 0.86;
    }

    // Run Mutators (Xirokk Heat)
    const mutFx = computeMutatorEffects(this.mutators);
    this.enemySpeedMult = mutFx.enemySpeedMult;
    shopCostMult *= mutFx.shopCostMult;
    this.shopCostMult = shopCostMult;
    this.doubleBossEnabled = mutFx.doubleBoss;
    this.eliteChanceMult = mutFx.eliteChanceMult;
    luck += mutFx.luckBonus;
    damageMult += mutFx.bonusDamageMult;

    let incomingDmgMult = mutFx.incomingDamageMult;
    let euroDropMult = 1.0;
    let healDropMult = mutFx.healMult;

    // Transport Malta Cursed Deals
    for (const cId of this.cursedDeals) {
      if (cId === 'fine_ticket') {
        critChance += 0.1;
        critMult += 0.45;
        euroDropMult = Math.max(0.25, euroDropMult - 0.35);
      } else if (cId === 'broken_ac') {
        cooldownMult *= 0.78;
        speedMult *= 0.86;
      } else if (cId === 'unlicensed_exhaust') {
        areaMult += 0.25;
        speedMult += 0.2;
        incomingDmgMult += 0.25;
      } else if (cId === 'overloaded_bus') {
        damageMult += 0.35;
        armor += 4;
        this.enemySpeedMult *= 1.25;
      }
    }

    // Endless Festa Escalations
    for (const escId of this.endlessEscalations) {
      if (escId === 'elite_gold_rush') {
        this.eliteChanceMult *= 2.0;
      } else if (escId === 'permanent_fish_rain') {
        damageMult += 0.3;
        critMult += 0.25;
      } else if (escId === 'glass_festa') {
        cooldownMult *= 0.72;
        areaMult += 0.3;
        incomingDmgMult += 0.35;
      } else if (escId === 'turbo_horde') {
        speedMult += 0.25;
        xpMult += 0.35;
        this.enemySpeedMult *= 1.25;
      }
    }

    // Oz Sofra Risk-Reward Kebab Pacts
    for (const dealId of this.ozSofraDeals) {
      const deal = OZ_SOFRA_DEALS.find((d) => d.id === dealId);
      if (!deal) continue;
      if (deal.damageDelta) damageMult += deal.damageDelta;
      if (deal.speedDelta) speedMult += deal.speedDelta;
      if (deal.cooldownMult) cooldownMult *= deal.cooldownMult;
      if (deal.maxHpMult) maxHp = Math.max(30, maxHp * deal.maxHpMult);
      if (deal.incomingDamageDelta) incomingDmgMult += deal.incomingDamageDelta;
      if (deal.euroMultDelta) euroDropMult += deal.euroMultDelta;
      if (deal.xpDelta) xpMult += deal.xpDelta;
      if (deal.hpRegenMult !== undefined) hpRegen *= deal.hpRegenMult;
      if (dealId === 'mystery_wrap') {
        luck += 0.2;
        healDropMult *= 0.5;
      }
    }

    // Daytime Powercut Heatwave Debuff (noticeable overheat slowdown when daytime power fails)
    if (this.weatherEvent === 'powercut' && !this.nightMode) {
      speedMult *= 0.78;
      cooldownMult *= 1.18;
    }

    // Co-op Rose Seller Blessing (massive party buff, steep wallet price + extra incoming damage)
    if (this.roseBlessings > 0) {
      damageMult *= Math.pow(1.4, this.roseBlessings);
      cooldownMult *= Math.pow(0.8, this.roseBlessings);
      speedMult *= Math.pow(1.2, this.roseBlessings);
      critChance += 0.2 * this.roseBlessings;
      critMult += 0.35 * this.roseBlessings;
      luck += 0.25 * this.roseBlessings;
      incomingDmgMult *= Math.pow(1.15, this.roseBlessings);
    }

    if (this.tempDamageReduction > 0) {
      incomingDmgMult *= 1 - Math.min(0.55, this.tempDamageReduction);
    }

    this.incomingDamageMult = incomingDmgMult;
    this.euroDropMult = euroDropMult;
    this.healDropMult = healDropMult;

    const maxSpeedCap = this.scooterSpeedTimer > 0 ? 19.5 : 16.5;
    const speed = Math.min(maxSpeedCap, (BASE_PLAYER_STATS.speed + cls.speedBonus) * speedMult);

    if (this.extraLifeUsed) {
      maxHp = Math.max(1, Math.round(maxHp / 8));
    }

    this.stats.maxHp = Math.max(1, Math.round(maxHp));
    if (fillHp) {
      this.stats.hp = this.stats.maxHp;
    } else if (this.stats.maxHp > prevMax) {
      this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + (this.stats.maxHp - prevMax));
    } else {
      this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp);
    }

    this.stats.speed = speed;
    this.stats.damageMult = damageMult;
    this.stats.cooldownMult = Math.max(0.45, cooldownMult);
    this.stats.critChance = Math.min(0.65, critChance);
    this.stats.pickupRadius = pickupRadius;
    this.stats.luck = luck;
    this.stats.armor = Math.min(18, Math.round(armor));
    this.stats.dashCooldown = Math.max(0.75, dashCd);
    this.stats.areaMult = Math.min(2.4, areaMult);
    this.stats.projSpeedMult = projSpeedMult;
    this.stats.bonusPierce = bonusPierce;
    this.stats.hpRegen = hpRegen;
    this.stats.xpMult = xpMult;
    this.stats.enemyCountMult = enemyCountMult;
    this.stats.rarityMod = rarityMod;
    this.stats.critMult = critMult;
    this.stats.powerupFreqMult = Math.min(3.0, Math.max(0.5, powerupFreqMult));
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

  getCoopXpNeedMultiplier(): number {
    if (this.coopPlayerCount >= 4) return 10; // 0.1x rate
    if (this.coopPlayerCount === 3) return 4; // 0.25x rate
    if (this.coopPlayerCount === 2) return 2; // 0.5x rate
    return 1;
  }

  computeXpToNext(level: number): number {
    if (isFunSurvivalMode(this.gameMode)) {
      return 300;
    }
    const base =
      level <= 1
        ? 54
        : 50 + level * 28 + Math.pow(level, 1.46) * 7.2;
    const soloRamp = this.coopPlayerCount === 1 ? 1 + Math.min(0.45, Math.max(0, level - 12) * 0.011) : 1;
    return Math.round(base * soloRamp * this.getCoopXpNeedMultiplier());
  }

  setCoopPlayerCount(count: number): void {
    this.coopPlayerCount = Math.max(1, Math.min(8, Math.round(count)));
    this.xpToNext = this.computeXpToNext(this.level);
  }

  addXp(amount: number): boolean {
    if (amount <= 0) return false;
    if (this.coopPlayerCount === 1 && this.isAllItemsMaxed()) {
      this.xp = this.xpToNext;
      return false;
    }
    const soloXpRate = this.coopPlayerCount === 1 ? 0.56 : 1.0;
    this.xp += Math.max(1, Math.round(amount * this.stats.xpMult * soloXpRate));
    let leveled = false;
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level += 1;
      this.pendingLevelUps += 1;
      this.xpToNext = this.computeXpToNext(this.level);
      this.recalculateStats(false);
      this.heal(2);
      leveled = true;
    }
    return leveled;
  }

  /** Advances auto-filling EXP bar for Għal pjaċir modes (ticks up smoothly every 30s). */
  advanceFunModeXp(dt: number): boolean {
    if (!isFunSurvivalMode(this.gameMode) || dt <= 0) return false;
    this.xpToNext = 300;
    this.xp += dt * 10;
    let leveled = false;
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level += 1;
      this.pendingLevelUps += 1;
      this.recalculateStats(false);
      leveled = true;
    }
    return leveled;
  }

  heal(amount: number): number {
    const before = this.stats.hp;
    this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + amount * this.healDropMult);
    return Math.round(this.stats.hp - before);
  }

  /** L-Aħħar Ċans: survive one lethal blow at 1 HP; never reapplied once spent. */
  tryTriggerLastChance(): boolean {
    if (this.lastChanceLeft <= 0) return false;
    this.lastChanceLeft = 0;
    this.stats.hp = 1;
    return true;
  }

  /** Ħajja Żejda: second life with Max HP permanently cut to 1/8th of original. */
  tryTriggerExtraLife(): boolean {
    if (this.extraLivesLeft <= 0) return false;
    this.extraLivesLeft -= 1;
    this.extraLifeUsed = true;
    this.recalculateStats(false);
    this.stats.hp = this.stats.maxHp;
    return true;
  }

  healPercent(pct: number): void {
    this.heal(Math.round(this.stats.maxHp * pct));
  }

  addEuros(amount: number): number {
    if (isFunSurvivalMode(this.gameMode)) return 0;
    const idLv = this.getRelicLevel('mcast_id');
    const festaLv = this.getRelicLevel('festa_murtali');
    const relicMult =
      1 +
      (idLv > 0 ? 0.18 * (1 + (idLv - 1) * 0.22) : 0) +
      (festaLv > 0 ? 0.12 * (1 + (festaLv - 1) * 0.22) : 0);
    const mapMult = MAP_CONFIGS[this.mapId].coinDropMult;
    this.euroFracAccum += amount * relicMult * mapMult * this.euroDropMult;
    const whole = Math.floor(this.euroFracAccum);
    if (whole > 0) {
      this.euroFracAccum -= whole;
      this.euros += whole;
      this.eurosCollectedTotal += whole;
    }
    return whole;
  }

  addTempDamageBonus(amount: number): void {
    this.tempDamageBonus += amount;
    this.recalculateStats(false);
  }

  addTempSpeedBonus(amount: number): void {
    this.tempSpeedBonus += amount;
    this.recalculateStats(false);
  }

  addTempMaxHpBonus(amount: number): void {
    this.tempMaxHpBonus += Math.max(0, Math.round(amount));
    this.recalculateStats(false);
  }

  addNextZoneSpawnMult(mult: number): void {
    this.nextZoneSpawnMult *= mult;
  }

  grantRandomRelic(): string | null {
    const maxAcc = this.getMaxRelicLevel();
    if (this.relics.length < this.maxAccessorySlots) {
      const pool = (Object.keys(RELICS) as RelicId[]).filter(
        (id) => !this.relics.includes(id) && isRelicUnlocked(id, this.saveData)
      );
      if (pool.length > 0) {
        const picked = this.rng.pick(pool);
        this.relics.push(picked);
        this.relicLevels.set(picked, 1);
        this.recalculateStats(false);
        return picked;
      }
    }
    const upgradable = this.relics.filter((id) => this.getRelicLevel(id) < maxAcc);
    if (upgradable.length === 0) return null;
    const picked = this.rng.pick(upgradable);
    this.relicLevels.set(picked, this.getRelicLevel(picked) + 1);
    this.recalculateStats(false);
    return picked;
  }

  private rollCardRarity(): UpgradeRarity {
    const mod = Math.max(0.7, this.stats.rarityMod);
    const wLeg = Math.min(0.24, 0.045 * Math.pow(mod, 1.35));
    const wRare = Math.min(0.38, 0.15 * Math.pow(mod, 1.15));
    const wUncommon = 0.28 + Math.min(0.12, (mod - 1) * 0.08);
    const roll = this.rng.next();
    if (roll < wLeg) return 'legendary';
    if (roll < wLeg + wRare) return 'rare';
    if (roll < wLeg + wRare + wUncommon) return 'uncommon';
    return 'common';
  }

  buildLevelUpChoices(count = 3): UpgradeOption[] {
    if (isFunSurvivalMode(this.gameMode)) {
      const passiveDefs: Array<{
        id: string;
        statKey: NonNullable<UpgradeOption['statKey']>;
        title: string;
        subtitle: string;
        description: string;
        statPreview: (m: number) => string;
        icon: string;
      }> = [
        {
          id: 'fun_speed',
          statKey: 'fun_speed',
          title: 'Sprint Pass',
          subtitle: 'Passive Mobility',
          description: 'Boosts movement speed to weave around hazards.',
          statPreview: (m) => `+${Math.round(8 * m)}% Move Speed`,
          icon: './icons/skateboard.jpg',
        },
        {
          id: 'fun_dmg_reduce',
          statKey: 'fun_dmg_reduce',
          title: 'Steel Nerve',
          subtitle: 'Passive Damage Reduction',
          description: 'Reduces all incoming hazard damage taken.',
          statPreview: (m) => `-${Math.round(8 * m)}% Damage Taken`,
          icon: './icons/hard_hat.svg',
        },
        {
          id: 'fun_armor',
          statKey: 'fun_armor',
          title: 'Ġilda Ħoxna',
          subtitle: 'Passive Armour',
          description: 'Adds flat armour against direct impacts and splashes.',
          statPreview: (m) => `+${Math.max(1, Math.round(2 * m))} Armour`,
          icon: './icons/ftira.jpg',
        },
        {
          id: 'fun_dash_cdr',
          statKey: 'fun_dash_cdr',
          title: 'Quick Reflex',
          subtitle: 'Passive Dodge Haste',
          description: 'Shortens your Space / Dash cooldown for tighter dodges.',
          statPreview: (m) => `-${Math.round(8 * m)}% Dash Cooldown`,
          icon: './icons/espresso.jpg',
        },
        {
          id: 'fun_max_hp',
          statKey: 'fun_max_hp',
          title: 'Pastizzi Vitality',
          subtitle: 'Passive Max Ħajja & Heal',
          description: 'Raises Max Ħajja and restores part of your health.',
          statPreview: (m) => `+${Math.round(18 * m)} Max HP • Heal 25%`,
          icon: './icons/pastizz.jpg',
        },
        {
          id: 'fun_regen',
          statKey: 'fun_regen',
          title: 'Sea Breeze Recovery',
          subtitle: 'Passive Regeneration',
          description: 'Steadily regenerates Ħajja HP over time.',
          statPreview: (m) => `+${(0.6 * m).toFixed(1)} HP/s Regen`,
          icon: './icons/kinnie.jpg',
        },
      ];
      const pool = this.rng.shuffle([...passiveDefs]).slice(0, count);
      return pool.map((p) => {
        const rarity = this.rollCardRarity();
        const tier = RARITY_TIERS[rarity];
        return {
          id: p.id,
          kind: 'stat',
          statKey: p.statKey,
          title: p.title,
          subtitle: p.subtitle,
          description: p.description,
          statPreview: p.statPreview(tier.mult),
          icon: p.icon,
          rarity,
          rarityLabel: tier.label,
          rarityMult: tier.mult,
        };
      });
    }

    const candidates: UpgradeOption[] = [];
    const maxWpnLv = this.getMaxWeaponLevel();
    const maxRelLv = this.getMaxRelicLevel();

    // 1. Check Weapon Evolutions (Weapon Lv >= 4 + paired Accessory owned)
    for (const evo of Object.values(EVOLUTIONS)) {
      if (!isEvolutionUnlocked(evo.id, this.saveData)) continue;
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
          rarityLabel: RARITY_TIERS.evolution.label,
          rarityMult: 1,
        });
      }
    }

    // 2. Weapons (new up to maxWeaponSlots, or level up existing, filtering out class-locked)
    const ownedCount = this.weapons.size;
    for (const def of Object.values(WEAPONS)) {
      if (!isWeaponUnlocked(def.id, this.saveData)) continue;
      const lv = this.weapons.get(def.id) ?? 0;
      if (lv >= maxWpnLv) continue;
      if (lv === 0 && ownedCount >= this.maxWeaponSlots) continue;
      const optId = `wpn_${def.id}`;
      if (this.banishedIds.has(optId)) continue;

      const rarity = this.rollCardRarity();
      const tier = RARITY_TIERS[rarity];
      const nextLv = Math.min(maxWpnLv, lv + tier.bonusSteps);
      const nextSpec = def.levels[Math.min(nextLv - 1, def.levels.length - 1)];
      const curSpec = lv > 0 ? def.levels[Math.min(lv - 1, def.levels.length - 1)] : null;
      const bonusNote = tier.mult > 1 ? ` • +${Math.round((tier.mult - 1) * 100)}% Power` : '';
      const statPreview = curSpec
        ? `Lv.${lv} → Lv.${nextLv} • DMG ${curSpec.damage} → ${Math.round(nextSpec.damage * tier.mult)}${bonusNote}`
        : `DMG ${Math.round(nextSpec.damage * tier.mult)} • Count ${nextSpec.count} • CD ${nextSpec.cooldown.toFixed(2)}s${bonusNote}`;

      candidates.push({
        id: optId,
        kind: 'weapon',
        weaponId: def.id,
        title: def.name,
        subtitle: lv === 0 ? `New Weapon • ${def.malteseTag}` : `Weapon Lv.${lv} → Lv.${nextLv}`,
        description: def.description,
        statPreview,
        icon: def.icon,
        rarity,
        rarityLabel: tier.label,
        rarityMult: tier.mult,
        nextLevel: nextLv,
      });
    }

    // 3. Accessories (filtering out class-locked)
    const canAddRelic = this.relics.length < this.maxAccessorySlots;
    for (const rel of Object.values(RELICS)) {
      if (!isRelicUnlocked(rel.id, this.saveData)) continue;
      const lv = this.getRelicLevel(rel.id);
      if (lv >= maxRelLv) continue;
      if (lv === 0 && !canAddRelic) continue;
      const optId = `rel_${rel.id}`;
      if (this.banishedIds.has(optId)) continue;

      const rarity = this.rollCardRarity();
      const tier = RARITY_TIERS[rarity];
      const nextLv = Math.min(maxRelLv, lv + tier.bonusSteps);
      const bonusNote = tier.mult > 1 ? ` • ×${tier.mult.toFixed(2)} Potency` : '';

      candidates.push({
        id: optId,
        kind: 'relic',
        relicId: rel.id,
        title: rel.name,
        subtitle: lv === 0 ? `New Accessory • ${rel.malteseTag}` : `Accessory Lv.${lv} → Lv.${nextLv}`,
        description: rel.description,
        statPreview: lv === 0 ? `Equip Slot${bonusNote}` : `+22% Scaling${bonusNote}`,
        icon: rel.icon,
        rarity,
        rarityLabel: tier.label,
        rarityMult: tier.mult,
        nextLevel: nextLv,
      });
    }

    const evos = candidates.filter((c) => c.kind === 'evolution');
    const others = this.rng.shuffle(candidates.filter((c) => c.kind !== 'evolution'));
    const chosen = [...evos, ...others].slice(0, count);

    const fallbacks: UpgradeOption[] = [
      {
        id: 'stat_heal',
        kind: 'stat',
        statKey: 'heal_max',
        title: 'Fresh Pastizzi Box',
        subtitle: 'Instant Recovery',
        description: 'Restore 40% Ħajja HP and gain +8 Max Ħajja.',
        statPreview: '+40% Ħajja HP • +8 Max Ħajja',
        icon: './icons/pastizz.jpg',
        rarity: 'uncommon',
        rarityLabel: RARITY_TIERS.uncommon.label,
        rarityMult: 1.12,
      },
      {
        id: 'stat_damage',
        kind: 'stat',
        statKey: 'damage_up',
        title: 'Double Espresso',
        subtitle: 'Stat Boost',
        description: '+7% All Weapon Damage for this run.',
        statPreview: '+7% All Weapon Damage',
        icon: './icons/espresso.jpg',
        rarity: 'rare',
        rarityLabel: RARITY_TIERS.rare.label,
        rarityMult: 1.26,
      },
      {
        id: 'stat_euros',
        kind: 'stat',
        statKey: 'euro_stash',
        title: 'Found €10 Note',
        subtitle: 'Maltese Luck',
        description: 'Pick up +€10 for Il-Kjosk shop.',
        statPreview: '+€10 Wallet',
        icon: './icons/euro_note.jpg',
        rarity: 'common',
        rarityLabel: RARITY_TIERS.common.label,
        rarityMult: 1.0,
      },
    ];

    while (chosen.length < count && fallbacks.length > 0) {
      chosen.push(fallbacks.shift()!);
    }
    return chosen;
  }

  applyUpgradeOption(opt: UpgradeOption): void {
    const rMult = opt.rarityMult ?? 1.0;
    const maxWpnLv = this.getMaxWeaponLevel();
    const maxRelLv = this.getMaxRelicLevel();

    if (opt.kind === 'weapon' && opt.weaponId) {
      const cur = this.weapons.get(opt.weaponId) ?? 0;
      if (cur === 0 && this.weapons.size >= this.maxWeaponSlots) return;
      const target = opt.nextLevel ?? cur + 1;
      this.weapons.set(opt.weaponId, Math.min(maxWpnLv, target));
      const prevBonus = this.weaponRarityMult.get(opt.weaponId) ?? 1.0;
      const bonusAdd = Math.max(0, (rMult - 1) * 0.22);
      this.weaponRarityMult.set(opt.weaponId, Math.min(1.65, prevBonus + bonusAdd));
      this.recalculateStats(false);
    } else if (opt.kind === 'relic' && opt.relicId) {
      const cur = this.getRelicLevel(opt.relicId);
      if (cur === 0 && !this.relics.includes(opt.relicId) && this.relics.length >= this.maxAccessorySlots) return;
      const target = opt.nextLevel ?? cur + 1;
      if (!this.relics.includes(opt.relicId)) {
        this.relics.push(opt.relicId);
      }
      this.relicLevels.set(opt.relicId, Math.min(maxRelLv, target));
      const prevBonus = this.relicRarityMult.get(opt.relicId) ?? 1.0;
      const bonusAdd = Math.max(0, (rMult - 1) * 0.18);
      this.relicRarityMult.set(opt.relicId, Math.min(1.45, prevBonus + bonusAdd));
      this.recalculateStats(false);
    } else if (opt.kind === 'evolution' && opt.evolutionId) {
      if (!this.evolutions.includes(opt.evolutionId)) {
        this.evolutions.push(opt.evolutionId);
        this.recalculateStats(false);
      }
    } else if (opt.kind === 'stat') {
      if (opt.statKey === 'heal_max') {
        this.addTempMaxHpBonus(Math.round(8 * rMult));
        this.healPercent(0.4);
      } else if (opt.statKey === 'damage_up') {
        this.addTempDamageBonus(0.07 * rMult);
      } else if (opt.statKey === 'euro_stash') {
        this.euros += Math.round(10 * rMult);
      } else if (opt.statKey === 'speed_up') {
        this.addTempSpeedBonus(0.05 * rMult);
      } else if (opt.statKey === 'fun_speed') {
        this.addTempSpeedBonus(0.08 * rMult);
      } else if (opt.statKey === 'fun_dmg_reduce') {
        this.tempDamageReduction = Math.min(0.55, this.tempDamageReduction + 0.08 * rMult);
        this.recalculateStats(false);
      } else if (opt.statKey === 'fun_armor') {
        this.tempArmorBonus += Math.max(1, Math.round(2 * rMult));
        this.recalculateStats(false);
      } else if (opt.statKey === 'fun_dash_cdr') {
        this.tempDashCdrBonus = Math.min(0.55, this.tempDashCdrBonus + 0.08 * rMult);
        this.recalculateStats(false);
      } else if (opt.statKey === 'fun_max_hp') {
        this.addTempMaxHpBonus(Math.round(18 * rMult));
        this.healPercent(0.25);
      } else if (opt.statKey === 'fun_regen') {
        this.tempHpRegenBonus += 0.6 * rMult;
        this.recalculateStats(false);
      }
    }

    if (this.coopPlayerCount === 1 && this.isAllItemsMaxed()) {
      this.pendingLevelUps = 0;
      this.xp = this.xpToNext;
    }
  }

  computeStipendjuEarned(victory: boolean): number {
    if (isFunSurvivalMode(this.gameMode)) return 0;
    const diffMult = DIFFICULTIES[this.difficultyId].stipendjuMult;
    const nightMult = this.nightMode ? 1.5 : 1.0;
    const metaMult = 1 + (this.saveData.metaUpgrades.stipendju_bonus ?? 0) * META_UPGRADES.stipendju_bonus.perRankValue;
    const mutMult = computeMutatorEffects(this.mutators).stipendjuMult;
    const trophyMult = 1 + Math.min(0.25, this.trophyBonusCount * 0.02);
    const escMult = this.endlessEscalations.includes('elite_gold_rush') ? 1.45 : 1.0;
    const dailyMult = this.isDailyChallenge ? 1.6 : 1.0;
    const dailyBonus = this.isDailyChallenge && victory ? 120 : this.isDailyChallenge ? 30 : 0;
    const base =
      10 +
      Math.floor(this.kills * 0.4) +
      this.zoneIndex * 14 +
      (victory ? 35 : 0) +
      this.endlessWave * 8;
    return Math.max(2, Math.round(base * diffMult * nightMult * metaMult * mutMult * trophyMult * escMult * dailyMult * 0.2) + dailyBonus);
  }
}
