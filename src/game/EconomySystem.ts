import type {
  BeggarType,
  ClassCustomisation,
  ClassId,
  EquipSlot,
  EquipmentStatBonus,
  IngredientQuality,
  SaveData,
} from '../types';
import {
  GEAR_CATALOG,
  INGREDIENTS,
  QUALITY_META,
  createDefaultClassCustomisation,
  makeInventoryKey,
  type GearItemDef,
} from '../data/items';
import { saveProgress } from '../utils/storage';

export const EQUIP_SLOTS: EquipSlot[] = [
  'hat',
  'glasses',
  'outfit',
  'backpack',
  'footwear',
  'jewelry',
];

const STAT_BONUS_KEYS: Array<keyof EquipmentStatBonus> = [
  'maxHp',
  'speed',
  'damageMult',
  'critChance',
  'critMult',
  'luck',
  'armor',
  'hpRegen',
  'cooldownMult',
  'pickupRadius',
  'powerupFreq',
];

export function getInventoryQty(
  save: SaveData,
  itemId: string,
  quality: IngredientQuality = 'standard'
): number {
  const key = makeInventoryKey(itemId, quality);
  return Math.max(0, Math.floor(save.inventory[key] ?? 0));
}

export function addInventoryItem(
  save: SaveData,
  itemId: string,
  qty: number,
  quality: IngredientQuality = 'standard'
): number {
  const count = Number.isFinite(qty) ? Math.floor(qty) : 0;
  if (count <= 0) {
    return getInventoryQty(save, itemId, quality);
  }
  const key = makeInventoryKey(itemId, quality);
  const next = getInventoryQty(save, itemId, quality) + count;
  save.inventory[key] = next;
  saveProgress(save);
  return next;
}

export function consumeInventoryItem(
  save: SaveData,
  itemId: string,
  qty: number,
  quality: IngredientQuality = 'standard'
): boolean {
  const need = Number.isFinite(qty) ? Math.floor(qty) : 0;
  if (need <= 0) return false;
  const key = makeInventoryKey(itemId, quality);
  const current = getInventoryQty(save, itemId, quality);
  if (current < need) return false;
  const remaining = current - need;
  if (remaining <= 0) {
    delete save.inventory[key];
  } else {
    save.inventory[key] = remaining;
  }
  saveProgress(save);
  return true;
}

export function ownsGear(save: SaveData, gearId: string): boolean {
  return save.ownedGear.includes(gearId);
}

export function grantGear(save: SaveData, gearId: string): 'granted' | 'duplicate' | 'invalid' {
  if (!GEAR_CATALOG[gearId]) return 'invalid';
  if (ownsGear(save, gearId)) return 'duplicate';
  save.ownedGear.push(gearId);
  saveProgress(save);
  return 'granted';
}

export function buyMaypoleIngredient(
  save: SaveData,
  ingredientId: string,
  quality: IngredientQuality = 'standard',
  qty = 1
): { ok: boolean; cost: number; newQty: number; reason?: string } {
  const count = Number.isFinite(qty) ? Math.floor(qty) : 0;
  if (count <= 0) {
    return {
      ok: false,
      cost: 0,
      newQty: getInventoryQty(save, ingredientId, quality),
      reason: 'Invalid quantity.',
    };
  }
  const ing = INGREDIENTS[ingredientId];
  if (!ing) {
    return { ok: false, cost: 0, newQty: 0, reason: 'Unknown ingredient.' };
  }
  const qMeta = QUALITY_META[quality];
  if (!qMeta) {
    return {
      ok: false,
      cost: 0,
      newQty: getInventoryQty(save, ingredientId, 'standard'),
      reason: 'Invalid quality tier.',
    };
  }
  const totalCost = Math.round(ing.baseCost * qMeta.costMult) * count;
  if (save.stipendju < totalCost) {
    return {
      ok: false,
      cost: totalCost,
      newQty: getInventoryQty(save, ingredientId, quality),
      reason: 'Not enough Stipendju.',
    };
  }
  save.stipendju -= totalCost;
  const key = makeInventoryKey(ingredientId, quality);
  const newQty = getInventoryQty(save, ingredientId, quality) + count;
  save.inventory[key] = newQty;
  saveProgress(save);
  return { ok: true, cost: totalCost, newQty };
}

export function buyTerranovaGear(
  save: SaveData,
  gearId: string
): { ok: boolean; cost: number; gear?: GearItemDef; reason?: string } {
  const gear = GEAR_CATALOG[gearId];
  if (!gear || gear.source !== 'terranova' || typeof gear.shopPrice !== 'number') {
    return { ok: false, cost: 0, reason: 'Item not available at Terranova.' };
  }
  if (ownsGear(save, gearId)) {
    return { ok: false, cost: gear.shopPrice, gear, reason: 'Already owned.' };
  }
  if (save.stipendju < gear.shopPrice) {
    return { ok: false, cost: gear.shopPrice, gear, reason: 'Not enough Stipendju.' };
  }
  save.stipendju -= gear.shopPrice;
  save.ownedGear.push(gearId);
  saveProgress(save);
  return { ok: true, cost: gear.shopPrice, gear };
}

export function getClassCustomisation(save: SaveData, classId: ClassId): ClassCustomisation {
  const defaults = createDefaultClassCustomisation(classId);
  const stored = save.classCustomisation?.[classId];
  if (!stored) return defaults;
  return {
    ...defaults,
    ...stored,
    statEquipment: { ...defaults.statEquipment, ...(stored.statEquipment ?? {}) },
    cosmeticEquipment: { ...defaults.cosmeticEquipment, ...(stored.cosmeticEquipment ?? {}) },
  };
}

export type AppearancePatch = Partial<
  Pick<ClassCustomisation, 'gender' | 'hairStyle' | 'hairColor' | 'skinTone' | 'faceStyle' | 'facialHair'>
>;

export function updateClassAppearance(
  save: SaveData,
  classId: ClassId,
  patch: AppearancePatch
): ClassCustomisation {
  const current = getClassCustomisation(save, classId);
  const updated: ClassCustomisation = {
    ...current,
    ...(patch.gender !== undefined ? { gender: patch.gender } : {}),
    ...(patch.hairStyle !== undefined ? { hairStyle: patch.hairStyle } : {}),
    ...(patch.hairColor !== undefined ? { hairColor: patch.hairColor } : {}),
    ...(patch.skinTone !== undefined ? { skinTone: patch.skinTone } : {}),
    ...(patch.faceStyle !== undefined ? { faceStyle: patch.faceStyle } : {}),
    ...(patch.facialHair !== undefined ? { facialHair: patch.facialHair } : {}),
  };
  save.classCustomisation[classId] = updated;
  saveProgress(save);
  return updated;
}

export function equipStatGear(
  save: SaveData,
  classId: ClassId,
  slot: EquipSlot,
  gearId: string | null
): { ok: boolean; customisation: ClassCustomisation; reason?: string } {
  const current = getClassCustomisation(save, classId);
  if (gearId === null) {
    delete current.statEquipment[slot];
    save.classCustomisation[classId] = current;
    saveProgress(save);
    return { ok: true, customisation: current };
  }
  const gear = GEAR_CATALOG[gearId];
  if (!gear) {
    return { ok: false, customisation: current, reason: 'Unknown gear.' };
  }
  if (gear.category !== 'equipment') {
    return { ok: false, customisation: current, reason: 'Cosmetic items cannot go in stat slots.' };
  }
  if (gear.slot !== slot) {
    return { ok: false, customisation: current, reason: 'Gear does not match this slot.' };
  }
  if (!ownsGear(save, gearId)) {
    return { ok: false, customisation: current, reason: 'Gear not owned.' };
  }
  current.statEquipment[slot] = gearId;
  save.classCustomisation[classId] = current;
  saveProgress(save);
  return { ok: true, customisation: current };
}

export function equipCosmeticGear(
  save: SaveData,
  classId: ClassId,
  slot: EquipSlot,
  gearId: string | null
): { ok: boolean; customisation: ClassCustomisation; reason?: string } {
  const current = getClassCustomisation(save, classId);
  if (gearId === null) {
    delete current.cosmeticEquipment[slot];
    save.classCustomisation[classId] = current;
    saveProgress(save);
    return { ok: true, customisation: current };
  }
  const gear = GEAR_CATALOG[gearId];
  if (!gear) {
    return { ok: false, customisation: current, reason: 'Unknown gear.' };
  }
  if (gear.slot !== slot) {
    return { ok: false, customisation: current, reason: 'Gear does not match this slot.' };
  }
  if (!ownsGear(save, gearId)) {
    return { ok: false, customisation: current, reason: 'Gear not owned.' };
  }
  current.cosmeticEquipment[slot] = gearId;
  save.classCustomisation[classId] = current;
  saveProgress(save);
  return { ok: true, customisation: current };
}

export function getEffectiveVisualGear(
  save: SaveData,
  classId: ClassId
): Partial<Record<EquipSlot, GearItemDef>> {
  const custom = getClassCustomisation(save, classId);
  const resolved: Partial<Record<EquipSlot, GearItemDef>> = {};
  for (const slot of EQUIP_SLOTS) {
    const cosmeticId = custom.cosmeticEquipment[slot];
    const statId = custom.statEquipment[slot];
    const pickedId =
      cosmeticId && ownsGear(save, cosmeticId) && GEAR_CATALOG[cosmeticId]
        ? cosmeticId
        : statId && ownsGear(save, statId) && GEAR_CATALOG[statId]
          ? statId
          : null;
    if (pickedId) {
      resolved[slot] = GEAR_CATALOG[pickedId];
    }
  }
  return resolved;
}

export function computeEquipmentBonuses(
  save: SaveData,
  classId: ClassId
): Required<EquipmentStatBonus> {
  const totals: Required<EquipmentStatBonus> = {
    maxHp: 0,
    speed: 0,
    damageMult: 0,
    critChance: 0,
    critMult: 0,
    luck: 0,
    armor: 0,
    hpRegen: 0,
    cooldownMult: 0,
    pickupRadius: 0,
    powerupFreq: 0,
  };
  const custom = getClassCustomisation(save, classId);
  for (const slot of EQUIP_SLOTS) {
    const gearId = custom.statEquipment[slot];
    if (!gearId || !ownsGear(save, gearId)) continue;
    const gear = GEAR_CATALOG[gearId];
    if (!gear || gear.category !== 'equipment' || gear.slot !== slot || !gear.stats) continue;
    for (const key of STAT_BONUS_KEYS) {
      const val = gear.stats[key];
      if (typeof val === 'number' && Number.isFinite(val)) {
        totals[key] += val;
      }
    }
  }
  return totals;
}

export function grantBossTrophy(save: SaveData, bossType: BeggarType): GearItemDef | null {
  let dirty = false;
  if (!save.defeatedBosses.includes(bossType)) {
    save.defeatedBosses.push(bossType);
    dirty = true;
  }

  const trophy = Object.values(GEAR_CATALOG).find(
    (item) => item.source === 'boss' && item.bossSource === bossType
  );
  if (!trophy) {
    if (dirty) saveProgress(save);
    return null;
  }

  const result = grantGear(save, trophy.id);
  if (result === 'granted') {
    return trophy;
  }
  if (dirty) {
    saveProgress(save);
  }
  return null;
}
