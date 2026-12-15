import type { MonsterFlavour } from './data/monster';
import type * as THREE from 'three';

export type GameState =
  | 'TITLE'
  | 'MENU'
  | 'MAP_SELECT'
  | 'DISH_SELECT'
  | 'ZOOMING'
  | 'PLAYING'
  | 'LEVEL_UP'
  | 'ROUTE_CHOICE'
  | 'SHOP'
  | 'OZ_SOFRA'
  | 'BOSS_CHEST'
  | 'TM_CHECKPOINT'
  | 'ENDLESS_ESCALATION'
  | 'FLOWER_SELLER'
  | 'PAUSED'
  | 'VICTORY'
  | 'GAME_OVER';

export type MutatorId =
  | 'rush_hour'
  | 'inflation'
  | 'double_boss'
  | 'drought'
  | 'elite_surge'
  | 'crowd_surge'
  | 'glass_commuter';

export type SetTagId = 'festa' | 'street_food' | 'harbour' | 'campus_tech' | 'brawler';

export type EliteModifierId = 'enraged' | 'armoured' | 'siphoning' | 'volatile';

export type WeatherEventKind = 'none' | 'fish_rain' | 'powercut';

export type OzSofraDealId = 'extra_chili' | 'double_garlic' | 'mixed_grill' | 'mystery_wrap';

export type CursedDealId = 'fine_ticket' | 'broken_ac' | 'unlicensed_exhaust' | 'overloaded_bus';

export type TalLinjaModId =
  | 'student_discount'
  | 'night_owl'
  | 'lucky_commuter'
  | 'express_boarding'
  | 'pastizz_radar';

export type EndlessEscalationId =
  | 'elite_gold_rush'
  | 'permanent_fish_rain'
  | 'glass_festa'
  | 'turbo_horde';

export type MiniObjectiveKind = 'hold_bus_stop' | 'catch_inspector';

export interface MiniObjectiveSnapshot {
  kind: MiniObjectiveKind;
  title: string;
  progress: number;
  timeLeft: number;
  x: number;
  z: number;
}

export interface ClassMasteryEntry {
  xp: number;
  level: number;
  useAltSpecial: boolean;
}

export interface DailyChallengeRecord {
  dateKey: string;
  completed: boolean;
  bestScore: number;
  bestKills: number;
  bestDurationSec: number;
}

export interface BossChestReward {
  kind: 'weapon' | 'relic' | 'euros' | 'ingredient' | 'scratch_card' | 'stipendju';
  title: string;
  subtitle: string;
  icon: string;
  rarity: UpgradeRarity;
  amount?: number;
}

export interface AchievementDef {
  id: string;
  name: string;
  malteseTitle: string;
  description: string;
  icon: string;
  stipendjuReward: number;
  gearRewardId?: string;
  target: number;
  getProgress: (save: SaveData) => number;
}

export type MapId =
  | 'valletta'
  | 'rabat'
  | 'uom'
  | 'mcast_mosta'
  | 'aldo_moro'
  | 'rahal_gdid'
  | 'marsa_park_ride';

export type GameModeId =
  | 'late_5m'
  | 'standard_10m'
  | 'long_20m'
  | 'endless'
  | 'ghal_pjacir_fish'
  | 'ghal_pjacir_buildings';

export interface PreRunDishSelection {
  dishId: string;
  quality: IngredientQuality;
}

export type DifficultyId = 'festa' | 'rush_hour' | 'xirokk' | 'stipendju_day';

export type ClassId =
  | 'sports'
  | 'engineering'
  | 'ict'
  | 'agriculture'
  | 'science'
  | 'art'
  | 'maritime'
  | 'business'
  | 'health'
  | 'angler'
  | 'construction';

export type WeaponId =
  | 'baseball_bat'
  | 'slingshot'
  | 'hoe'
  | 'festa_petard'
  | 'prickly_pear'
  | 'brush_off'
  | 'lab_flask'
  | 'kinnie_spray'
  | 'maritime_hook'
  | 'coin_toss'
  | 'noise_pulse'
  | 'backpack_swing'
  | 'tallinja_orbit'
  | 'phone_decoy'
  | 'fishing_rod'
  | 'jackhammer';

export type EvolutionId =
  | 'total_ghost_mode'
  | 'festa_sugar_rush'
  | 'golden_euro_rain'
  | 'grand_slam'
  | 'railgun_slingshot'
  | 'valletta_lab_spill'
  | 'harbour_anchor'
  | 'golden_harvest'
  | 'grand_festa_finale'
  | 'honey_thorn_storm';

export type RelicId =
  | 'tallinja_card'
  | 'pastizzi_pouch'
  | 'kinnie_bottle'
  | 'cisk_can'
  | 'ftira'
  | 'earphones'
  | 'mcast_id'
  | 'luzzu_eye'
  | 'bus_schedule'
  | 'xemxija'
  | 'grip_tape'
  | 'steel_bearings'
  | 'bunsen_catalyst'
  | 'harbour_rope'
  | 'fertile_soil'
  | 'qaghaq_ghasel'
  | 'bcrs_pass'
  | 'festa_murtali'
  | 'valletta_megaphone'
  | 'maltese_cross'
  | 'hobz_zejt'
  | 'twistees_pack'
  | 'festa_dropper'
  | 'tackle_box'
  | 'hard_hat';

export type BeggarType =
  | 'classic'
  | 'hustler'
  | 'nanna'
  | 'blocker'
  | 'swarmer'
  | 'parker'
  | 'tea_beggar'
  | 'bus_driver'
  | 'art_student'
  | 'hustler_street'
  | 'hustler_dealer'
  | 'paola_local'
  | 'mahmuga_regular'
  | 'tm_officer'
  | 'bus_inspector'
  | 'boss_stinky'
  | 'boss_smoker'
  | 'boss_two_euro'
  | 'boss_triton'
  | 'boss_kiosk'
  | 'boss_terminus'
  | 'boss_serkin'
  | 'boss_uom_driver'
  | 'boss_mosta_dean'
  | 'boss_aldo_kingpin'
  | 'boss_flyover_warden'
  | 'boss_bouncer_knisja'
  | 'boss_sindku'
  | 'boss_tm_chief';

export type MetaUpgradeId =
  | 'max_hp'
  | 'move_speed'
  | 'damage'
  | 'attack_speed'
  | 'area_size'
  | 'armor'
  | 'hp_regen'
  | 'pickup_radius'
  | 'xp_gain'
  | 'weapon_slots'
  | 'accessory_slots'
  | 'rerolls'
  | 'banishes'
  | 'revival'
  | 'last_chance'
  | 'extra_life'
  | 'crowd_curse'
  | 'starting_euro'
  | 'stipendju_bonus'
  | 'luck'
  | 'extra_max_level'
  | 'rarity_luck'
  | 'powerup_freq';

export type UpgradeRarity = 'common' | 'uncommon' | 'rare' | 'legendary' | 'evolution';

export interface MapConfig {
  id: MapId;
  name: string;
  malteseName: string;
  subtitle: string;
  description: string;
  difficultyLabel: string;
  durationSec: number;
  endlessOnly: boolean;
  hasZones: boolean;
  coinDropMult: number;
  dioramaPos: { x: number; z: number };
  spawnHighlight: string;
  enemyTypes: BeggarType[];
  bossPool: BeggarType[];
  victoryTitle: string;
  victoryDesc: string;
}

export interface DifficultyConfig {
  id: DifficultyId;
  name: string;
  malteseName: string;
  badge: string;
  description: string;
  enemyHpMult: number;
  enemyDmgMult: number;
  enemySpeedMult: number;
  spawnRateMult: number;
  stipendjuMult: number;
  color: string;
}

export interface StudentClassConfig {
  id: ClassId;
  name: string;
  institute: string;
  subtitle: string;
  description: string;
  primaryColor: number;
  accentColor: number;
  hpBonus: number;
  speedBonus: number;
  critBonus: number;
  dashCdrBonus: number;
  startingEuros: number;
  startingWeapon: WeaponId;
  startingRelic: RelicId;
  activeName: string;
  activeDesc: string;
  activeCooldown: number;
  unlockCost: number;
  unlockRequirement?: string;
}

export interface MetaUpgradeConfig {
  id: MetaUpgradeId;
  name: string;
  subtitle: string;
  description: string;
  maxRank: number;
  baseCost: number;
  costStep: number;
  perRankValue: number;
}

export interface ZoneConfig {
  index: number;
  name: string;
  subtitle: string;
  waves: number[];
  bossType: BeggarType;
  bossName: string;
  zMin: number;
  zMax: number;
}

export interface WeaponLevelSpec {
  damage: number;
  cooldown: number;
  count: number;
  range: number;
  knockback: number;
  pierce: number;
  areaScale: number;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  malteseTag: string;
  icon: string;
  description: string;
  maxLevel: number;
  evolutionId?: EvolutionId;
  evolutionRelic?: RelicId;
  levels: WeaponLevelSpec[];
}

export interface EvolutionDef {
  id: EvolutionId;
  name: string;
  weaponId: WeaponId;
  relicId: RelicId;
  icon: string;
  description: string;
}

export interface RelicDef {
  id: RelicId;
  name: string;
  malteseTag: string;
  icon: string;
  description: string;
}

export interface BeggarDef {
  type: BeggarType;
  name: string;
  title: string;
  isBoss: boolean;
  maxHp: number;
  speed: number;
  contactDamage: number;
  radius: number;
  xpValue: number;
  euroChance: number;
  euroAmount: number;
  scoreValue: number;
  attireDesc: string;
  codexLore: string;
  phrases: string[];
  defeatPhrases: string[];
  accentColor: number;
  maps: MapId[];
  scalingNote: string;
}

export type UpgradeCardKind = 'weapon' | 'relic' | 'evolution' | 'stat';

export interface UpgradeOption {
  id: string;
  kind: UpgradeCardKind;
  weaponId?: WeaponId;
  relicId?: RelicId;
  evolutionId?: EvolutionId;
  statKey?:
    | 'heal_max'
    | 'euro_stash'
    | 'speed_up'
    | 'damage_up'
    | 'fun_speed'
    | 'fun_dmg_reduce'
    | 'fun_armor'
    | 'fun_dash_cdr'
    | 'fun_max_hp'
    | 'fun_regen';
  title: string;
  subtitle: string;
  description: string;
  statPreview?: string;
  icon: string;
  rarity: UpgradeRarity;
  rarityLabel?: string;
  rarityMult?: number;
  nextLevel?: number;
}

export interface RouteOption {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  modifierLabel: string;
  icon: string;
  applyEffect: (run: RunSnapshotMutator) => void;
}

export interface RunSnapshotMutator {
  healPercent: (pct: number) => void;
  addEuros: (amount: number) => void;
  addTempDamageBonus: (amount: number) => void;
  addTempSpeedBonus: (amount: number) => void;
  addNextZoneSpawnMult: (mult: number) => void;
  grantRandomRelic: () => string | null;
}

export interface ShopItem {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  statPreview?: string;
  icon: string;
  cost: number;
  sold: boolean;
  kind: 'heal' | 'full_heal' | 'max_hp' | 'speed' | 'damage' | 'relic' | 'weapon' | 'reroll';
  relicId?: RelicId;
  weaponId?: WeaponId;
}

export interface RunRecord {
  dateIso: string;
  seed: string;
  mapId?: MapId;
  nightMode?: boolean;
  difficulty: DifficultyId;
  classId: ClassId;
  victory: boolean;
  endlessWave: number;
  kills: number;
  score: number;
  stipendjuEarned: number;
  durationSec: number;
  damageDealt?: number;
  damageTaken?: number;
  avgDps?: number;
}

export type PickupBannerTheme =
  | 'heal'
  | 'imqaret'
  | 'cig'
  | 'skate'
  | 'magnet'
  | 'carrot'
  | 'brick'
  | 'fireworks'
  | 'gamble'
  | 'ingredient'
  | 'oz_sofra'
  | 'weather'
  | 'chest'
  | 'achievement';

export interface PlayerCombatStats {
  id: string;
  name: string;
  classId: ClassId;
  totalDamageDealt: number;
  damageTaken: number;
  avgDps: number;
  weaponDamage: Record<string, number>;
}

export interface LifetimeStats {
  totalKills: number;
  totalBossKills: number;
  totalDamageDealt: number;
  totalDamageTaken: number;
  totalTimePlayedSec: number;
  longestRunSec: number;
  highestRunDamage: number;
  bestAvgDps: number;
  highestLevel: number;
  bestEndlessWave: number;
  totalEurosCollected: number;
  totalStipendjuEarned: number;
  totalPickupsCollected: number;
  pickupsByKind: Record<string, number>;
  weaponDamageTotals: Record<string, number>;
  classPlayCounts: Record<string, number>;
  mapPlayCounts: Record<string, number>;
}

export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export type InventoryCategory = 'ticket' | 'ingredient' | 'dish' | 'cosmetic' | 'equipment';
export type EquipSlot = 'hat' | 'glasses' | 'outfit' | 'backpack' | 'footwear' | 'jewelry';
export type IngredientQuality = 'standard' | 'fresh' | 'artisan';

export type HairStyleId = 'short' | 'curly' | 'ponytail' | 'buzz' | 'mohawk' | 'afro' | 'wavy';
export type FaceStyleId = 'determined' | 'happy' | 'cheeky' | 'cool';
export type FacialHairId = 'none' | 'stubble' | 'moustache' | 'full_beard';

export interface EquipmentStatBonus {
  maxHp?: number;
  speed?: number;
  damageMult?: number;
  critChance?: number;
  critMult?: number;
  luck?: number;
  armor?: number;
  hpRegen?: number;
  cooldownMult?: number;
  pickupRadius?: number;
  powerupFreq?: number;
}

export interface CosmeticVisualSpec {
  slot: EquipSlot;
  style: string;
  primaryColor: number;
  accentColor?: number;
}

export interface ScratchTicketTierDef {
  id: string;
  name: string;
  subtitle: string;
  cost: number;
  rarity: ItemRarity;
  icon: string;
  themeColor: string;
  accentColor: string;
  lossProb: number;
  breakevenProb: number;
  profitProb: number;
  jackpotProb: number;
  breakevenPayout: number;
  profitRange: [number, number];
  jackpotPayout: number;
  exclusiveJackpotItems: string[];
  description: string;
}

export interface ScratchTileOutcome {
  label: string;
  icon: string;
  value: number;
  matched: boolean;
}

export interface ScratchCardInstance {
  instanceId: string;
  ticketId: string;
  purchasedAt: number;
  pricePaid: number;
  outcomeKind: 'loss' | 'breakeven' | 'profit' | 'jackpot';
  prizeStipendju: number;
  prizeItemId?: string;
  tiles: ScratchTileOutcome[];
  scratched: boolean;
  claimed: boolean;
}

export interface Super5Entry {
  entryId: string;
  numbers: number[];
  cost: number;
  createdAt: number;
  eligibleAfterRunCount: number;
  drawn: boolean;
  drawnNumbers?: number[];
  matches?: number;
  payoutStipendju?: number;
  prizeItemId?: string;
  claimed: boolean;
}

export interface Super5State {
  entries: Super5Entry[];
  history: Super5Entry[];
  drawsCompleted: number;
  skipAnimation: boolean;
  consecutiveLosses: number;
  streakSpent: number;
}

export interface ClassCustomisation {
  gender?: 'male' | 'female';
  hairStyle: HairStyleId;
  hairColor: number;
  skinTone: number;
  faceStyle: FaceStyleId;
  facialHair: FacialHairId;
  statEquipment: Partial<Record<EquipSlot, string>>;
  cosmeticEquipment: Partial<Record<EquipSlot, string>>;
}

export interface ActiveMealBuff {
  dishId: string;
  dishName: string;
  quality: IngredientQuality;
  bonuses: EquipmentStatBonus;
}

export type QuestCadence = 'daily' | 'weekly' | 'monthly';

export type QuestMetric =
  | 'kills'
  | 'boss_kills'
  | 'runs_completed'
  | 'victories'
  | 'night_runs'
  | 'euros_collected'
  | 'pickups_collected'
  | 'damage_dealt'
  | 'dishes_cooked'
  | 'scratch_scratched';

export interface QuestPeriodBucket {
  periodKey: string;
  progress: Record<string, number>;
  claimedIds: string[];
}

export interface QuestsSaveState {
  daily: QuestPeriodBucket;
  weekly: QuestPeriodBucket;
  monthly: QuestPeriodBucket;
  totalCompleted: number;
  claimedMilestones: number[];
}

export interface RunCheckpoint {
  checkpointId: string;
  createdAt: number;
  seed?: string;
  mapId: MapId;
  gameMode?: GameModeId;
  endlessMode?: boolean;
  endlessWave?: number;
  isDailyChallenge?: boolean;
  dailyDateKey?: string;
  mutators?: MutatorId[];
  zoneIndex?: number;
  waveNumber?: number;
  bossKills?: number;
  ozSofraDeals?: OzSofraDealId[];
  cursedDeals?: CursedDealId[];
  endlessEscalations?: EndlessEscalationId[];
  nextBossScheduleIdx?: number;
  bossTimeShiftSec?: number;
  nextEndlessBossAt?: number;
  nextEscalationAt?: number;
  lastEndlessAnnouncementMin?: number;
  extractionUnlocked?: boolean;
  pendingExtractionBus?: boolean;
  activeBosses?: Array<{ type: BeggarType; hp: number; maxHp?: number; x?: number; z?: number }>;
  activeBossOpensZone?: boolean;
  zoneTransitionPending?: boolean;
  pendingLevelUps?: number;
  revivalsLeft?: number;
  lastChanceLeft?: number;
  extraLivesLeft?: number;
  extraLifeUsed?: boolean;
  tempArmorBonus?: number;
  tempDamageReduction?: number;
  tempHpRegenBonus?: number;
  tempDashCdrBonus?: number;
  tempSpeedBonus?: number;
  tempMaxHpBonus?: number;
  roseBlessings?: number;
  bankedSummary?: {
    kills: number;
    bossKills: number;
    score: number;
    durationSec: number;
    damageDealt: number;
    damageTaken: number;
    coinsPicked: number;
    stipendjuEarned?: number;
    super5Progressed: boolean;
  };
  difficulty: DifficultyId;
  classId: ClassId;
  nightMode: boolean;
  elapsedSec: number;
  level: number;
  xp: number;
  euros: number;
  kills: number;
  score: number;
  hp: number;
  weapons: Array<{ id: WeaponId; level: number; rarityMult: number }>;
  relics: Array<{ id: RelicId; level: number; rarityMult: number }>;
  evolutions: EvolutionId[];
  activeDishId?: string;
  activeDishQuality?: IngredientQuality;
  consumed: boolean;
}

export interface SaveData {
  stipendju: number;
  unlockedClasses: ClassId[];
  metaUpgrades: Record<MetaUpgradeId, number>;
  discoveredBeggars: BeggarType[];
  discoveredWeapons: WeaponId[];
  discoveredRelics: RelicId[];
  discoveredEvolutions: EvolutionId[];
  runHistory: RunRecord[];
  bestScore: number;
  totalRuns: number;
  totalVictories: number;
  lifetimeStats: LifetimeStats;
  muted: boolean;
  autoFire: boolean;
  autoAim: boolean;
  runInBackground: boolean;
  autoPickUpgrades: boolean;
  gameSpeed: 1 | 2 | 3 | 4 | 5;
  effectOpacity: number;
  nightMode: boolean;
  selectedMap: MapId;
  unlockedMaps: MapId[];
  swapTouchControls: boolean;
  inventory: Record<string, number>;
  ownedGear: string[];
  scratchCards: ScratchCardInstance[];
  super5: Super5State;
  classCustomisation: Partial<Record<ClassId, ClassCustomisation>>;
  selectedPreRunDish: PreRunDishSelection | null;
  defeatedBosses: BeggarType[];
  activeCheckpoint: RunCheckpoint | null;
  quests: QuestsSaveState;
  activeMutators: MutatorId[];
  unlockedCardMods: TalLinjaModId[];
  equippedCardMods: TalLinjaModId[];
  classMastery: Partial<Record<ClassId, ClassMasteryEntry>>;
  unlockedAchievements: string[];
  claimedAchievements: string[];
  dailyBest: DailyChallengeRecord | null;
  fishStormsSurvived: number;
  funModeBestSec?: Partial<Record<'ghal_pjacir_fish' | 'ghal_pjacir_buildings', number>>;
  ozSofraDealsTaken: number;
  elitesKilled: number;
  bossChestsOpened: number;
  maxKillStreak: number;
  nightVictories: number;
  gambleWins: number;
}

export interface CircleCollider {
  kind: 'circle';
  x: number;
  z: number;
  radius: number;
  label?: string;
  height?: number;
  blocksProjectiles?: boolean;
}

export interface BoxCollider {
  kind: 'box';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  label?: string;
  height?: number;
  blocksProjectiles?: boolean;
}

export type ArenaObstacle = CircleCollider | BoxCollider;

export interface CharacterVisualHandle {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  weaponSocket?: THREE.Group;
  headHeight?: number;
  aimIndicator?: THREE.Object3D;
  bossRing?: THREE.Object3D;
  skateboardGroup?: THREE.Group;
  skateboardWheels?: THREE.Object3D[];
  scooterGroup?: THREE.Group;
  rarityAuraGroup?: THREE.Group;
  cigaretteGroup?: THREE.Group;
  cigEmber?: THREE.Mesh;
  flashMaterials: THREE.MeshStandardMaterial[];
  baseEmissives: number[];
}

export interface BeggarEntity {
  id: number;
  type: BeggarType;
  def: BeggarDef;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  knockVx: number;
  knockVz: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  radius: number;
  hitFlashTimer: number;
  attackCooldown: number;
  specialTimer: number;
  confuseTimer: number;
  slowTimer: number;
  speechTimer: number;
  walkPhase: number;
  visual: CharacterVisualHandle;
  lureTarget: { x: number; z: number } | null;
  eliteMod?: EliteModifierId;
  eliteRing?: THREE.Mesh;
}

export interface PlayerStats {
  hp: number;
  maxHp: number;
  speed: number;
  damageMult: number;
  cooldownMult: number;
  critChance: number;
  pickupRadius: number;
  luck: number;
  armor: number;
  dashCooldown: number;
  areaMult: number;
  projSpeedMult: number;
  bonusPierce: number;
  hpRegen: number;
  xpMult: number;
  enemyCountMult: number;
  rarityMod: number;
  critMult: number;
  powerupFreqMult: number;
}

export type NetRole = 'solo' | 'host' | 'client';

export interface LobbyMember {
  id: string;
  name: string;
  classId: ClassId;
  isHost: boolean;
  customisation?: ClassCustomisation;
  selectedDish?: PreRunDishSelection | null;
}

export interface ClientInputPacket {
  mx: number;
  mz: number;
  aimX: number;
  aimZ: number;
  firing: boolean;
  dash: boolean;
  skill: boolean;
}

export type NetEvent =
  | { kind: 'speech'; x: number; y: number; z: number; text: string; isStudent: boolean; duration: number }
  | { kind: 'floatText'; x: number; y: number; z: number; text: string; variant: 'dmg' | 'crit' | 'heal' | 'euro' }
  | { kind: 'burst'; x: number; y: number; z: number; color: number; count: number; speed: number }
  | { kind: 'ring'; x: number; z: number; color: number; startScale: number; endScale: number; duration: number }
  | { kind: 'shockDome'; x: number; z: number; color: number; maxRadius: number; duration: number }
  | { kind: 'pillar'; x: number; z: number; color: number; radius: number; height: number; duration: number }
  | { kind: 'slash'; x: number; z: number; facing: number; radius: number; color: number; sweepAngle: number; duration: number }
  | { kind: 'karozzin_stampede'; x: number; z: number; dirX: number; dirZ: number }
  | { kind: 'apartment_drop'; x: number; z: number; scale?: number; warnDur?: number; fallDur?: number; floors?: number; isBoss?: boolean }
  | { kind: 'festa_nuke'; x: number; z: number }
  | { kind: 'shake'; amount: number }
  | { kind: 'pickupBanner'; title: string; subtitle: string; theme: PickupBannerTheme }
  | { kind: 'announcement'; title: string; subtitle: string }
  | { kind: 'weather'; event: WeatherEventKind; duration: number; isNight: boolean }
  | { kind: 'fish_drop'; x: number; z: number; fallDur?: number; scale?: number; isBoss?: boolean }
  | { kind: 'oz_sofra_spawn'; x: number; z: number }
  | { kind: 'oz_sofra_dismiss' }
  | { kind: 'flower_seller_spawn'; x: number; z: number }
  | { kind: 'flower_seller_dismiss' }
  | { kind: 'coop_callout'; x: number; y: number; z: number; text: string }
  | { kind: 'telegraph'; x: number; z: number; radius: number; duration: number; color: number }
  | { kind: 'grease_slick'; x: number; z: number }
  | { kind: 'chain_lightning'; points: { x: number; z: number }[] }
  | {
      kind: 'sfx';
      sound:
        | 'hit'
        | 'playerHit'
        | 'pickupXp'
        | 'pickupEuro'
        | 'heal'
        | 'levelUp'
        | 'bossHorn'
        | 'bus'
        | 'dash'
        | 'skill'
        | 'horseNeigh'
        | 'buildingCrash';
    };

export interface SnapshotPlayer {
  id: string;
  name: string;
  classId: ClassId;
  x: number;
  y?: number;
  z: number;
  vx: number;
  vz: number;
  facing: number;
  moving: boolean;
  hp: number;
  maxHp: number;
  downed: boolean;
  reviveProgress: number;
  flash: boolean;
  dashCd: number;
  skillCd: number;
  cigTimer?: number;
  skateTimer?: number;
  scooterTimer?: number;
  monster?: MonsterFlavour;
  monsterSeconds?: number;
  orbitCount?: number;
  orbitRadius?: number;
  orbitAngle?: number;
  orbitSpeed?: number;
  flashlightOn?: boolean;
  customisation?: ClassCustomisation;
}

export interface SnapshotBeggar {
  id: number;
  type: BeggarType;
  x: number;
  y?: number;
  z: number;
  vx: number;
  vz: number;
  facing: number;
  hp: number;
  maxHp: number;
  flash: boolean;
  eliteMod?: EliteModifierId;
}

export interface SnapshotProjectile {
  id: number;
  kind:
    | 'brush_wave'
    | 'coin'
    | 'kinnie_orb'
    | 'phone_beam'
    | 'guilt_orb'
    | 'cane_wave'
    | 'smoke_puff'
    | 'two_euro_coin'
    | 'slingshot_bolt'
    | 'lab_flask'
    | 'firework'
    | 'prickly_pear';
  x: number;
  y?: number;
  z: number;
  vx: number;
  vz: number;
  color: number;
  scale: number;
}

export interface SnapshotPickup {
  id: number;
  kind:
    | 'xp'
    | 'euro'
    | 'pastizzi'
    | 'imqaret'
    | 'bcrs_ticket'
    | 'cigarette'
    | 'skateboard'
    | 'e_scooter'
    | MonsterFlavour
    | 'carrot'
    | 'brick'
    | 'fireworks_box'
    | 'lottery_ticket'
    | 'ingredient'
    | 'boss_chest';
  x: number;
  y?: number;
  z: number;
  tier?: number;
}

export interface SnapshotVendor {
  x: number;
  z: number;
  timeLeft: number;
}

export interface SnapshotHazard {
  id: number;
  kind: 'stink' | 'smoke' | 'flask_splash' | 'dirt_patch' | 'grease_slick';
  x: number;
  z: number;
  radius: number;
}

export interface FunBossWaveSnapshot {
  name: string;
  remainingSec: number;
  totalSec: number;
  waveNumber: number;
}

export interface WorldSnapshot {
  elapsedSec: number;
  zoneIndex: number;
  waveNumber: number;
  level: number;
  xp: number;
  xpToNext: number;
  euros: number;
  kills: number;
  score: number;
  endlessMode: boolean;
  endlessWave: number;
  nextBossSec: number;
  busTriggered: boolean;
  busReady: boolean;
  busDeparting: boolean;
  itemsMaxed?: boolean;
  weatherEvent?: WeatherEventKind;
  weatherTimer?: number;
  funBossWave?: FunBossWaveSnapshot | null;
  ozSofra?: SnapshotVendor | null;
  flowerSeller?: SnapshotVendor | null;
  tmCheckpoint?: SnapshotVendor | null;
  activeObjective?: MiniObjectiveSnapshot | null;
  killStreak?: number;
  festaFever?: boolean;
  players: SnapshotPlayer[];
  beggars: SnapshotBeggar[];
  projectiles: SnapshotProjectile[];
  pickups: SnapshotPickup[];
  hazards: SnapshotHazard[];
  vendor?: SnapshotVendor | null;
  events: NetEvent[];
}

export interface NetRouteChoiceSummary {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  modifierLabel: string;
  icon: string;
}

export type NetMessage =
  | { type: 'hello'; name: string; classId: ClassId; customisation?: ClassCustomisation; selectedDish?: PreRunDishSelection | null }
  | { type: 'update_profile'; name: string; classId: ClassId; customisation?: ClassCustomisation; selectedDish?: PreRunDishSelection | null }
  | {
      type: 'lobby_state';
      roomCode: string;
      difficulty: DifficultyId;
      seed: string;
      mapId: MapId;
      nightMode: boolean;
      gameMode?: GameModeId;
      mutators?: MutatorId[];
      members: LobbyMember[];
    }
  | {
      type: 'open_dish_select';
      mapId: MapId;
      gameMode: GameModeId;
      difficulty: DifficultyId;
      nightMode: boolean;
      mutators?: MutatorId[];
    }
  | { type: 'select_dish'; dish: PreRunDishSelection | null }
  | { type: 'close_dish_select' }
  | {
      type: 'start_game';
      seed: string;
      difficulty: DifficultyId;
      mapId: MapId;
      nightMode: boolean;
      gameMode?: GameModeId;
      mutators?: MutatorId[];
      members: LobbyMember[];
    }
  | { type: 'client_input'; input: ClientInputPacket }
  | { type: 'world_snapshot'; snapshot: WorldSnapshot }
  | { type: 'level_up_offer'; level: number; choices: UpgradeOption[] }
  | { type: 'level_up_pick'; optionIndex: number }
  | { type: 'pause_sync'; paused: boolean; pausedBy: string }
  | { type: 'resume_play' }
  | { type: 'route_offer'; choices: NetRouteChoiceSummary[] }
  | { type: 'route_pick'; optionIndex: number }
  | { type: 'route_selected'; zoneIndex: number }
  | { type: 'shop_offer'; items: ShopItem[]; reason: 'zone' | 'level_cap' | 'vendor'; zoneIndex: number; wallet: number }
  | { type: 'shop_buy'; itemIndex: number }
  | { type: 'shop_buy_ack'; itemIndex: number; wallet: number }
  | { type: 'shop_wallet_sync'; wallet: number }
  | { type: 'shop_done' }
  | { type: 'open_flower_seller'; costEuros: number; wallet?: number }
  | { type: 'close_flower_seller'; bought: boolean; buyerName?: string }
  | { type: 'flower_seller_decision'; buy: boolean }
  | { type: 'host_modal_sync'; active: boolean; label?: string }
  | { type: 'return_to_lobby' }
  | { type: 'coop_callout'; idx: number }
  | {
      type: 'run_ended';
      victory: boolean;
      score: number;
      kills: number;
      stipendju: number;
      bossKills?: number;
      durationSec?: number;
      playerStats?: PlayerCombatStats[];
      pickupsCollected?: Record<string, number>;
    };
