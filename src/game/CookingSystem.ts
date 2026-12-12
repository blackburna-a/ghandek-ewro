import type {
  ActiveMealBuff,
  EquipmentStatBonus,
  IngredientQuality,
  SaveData,
} from '../types';
import {
  DISH_RECIPES,
  QUALITY_META,
  makeInventoryKey,
  type DishRecipeDef,
} from '../data/items';
import { saveProgress } from '../utils/storage';
import { getInventoryQty } from './EconomySystem';
import { recordQuestEvent } from './QuestSystem';

function scaleDishBonuses(baseBuffs: EquipmentStatBonus, mult: number): EquipmentStatBonus {
  const scaled: EquipmentStatBonus = {};
  for (const [k, v] of Object.entries(baseBuffs) as Array<[keyof EquipmentStatBonus, number | undefined]>) {
    if (typeof v === 'number' && Number.isFinite(v)) {
      scaled[k] = Math.round(v * mult * 1000) / 1000;
    }
  }
  return scaled;
}

function buildActiveMealBuff(recipe: DishRecipeDef, quality: IngredientQuality): ActiveMealBuff {
  const qMeta = QUALITY_META[quality] ?? QUALITY_META.standard;
  return {
    dishId: recipe.id,
    dishName: recipe.name,
    quality: qMeta.id,
    bonuses: scaleDishBonuses(recipe.baseBuffs, qMeta.buffMult),
  };
}

export function restoreActiveMealBuff(
  dishId?: string,
  quality?: IngredientQuality
): ActiveMealBuff | null {
  if (!dishId) return null;
  const recipe = DISH_RECIPES[dishId];
  if (!recipe) return null;
  return buildActiveMealBuff(recipe, quality ?? 'standard');
}

export function getDishInventoryQty(
  save: SaveData,
  dishId: string,
  quality: IngredientQuality = 'standard'
): number {
  return getInventoryQty(save, dishId, quality);
}

export function canCookDish(
  save: SaveData,
  dishId: string,
  quality: IngredientQuality = 'standard'
): boolean {
  const recipe = DISH_RECIPES[dishId];
  if (!recipe) return false;
  return recipe.ingredients.every((ing) => getInventoryQty(save, ing.id, quality) >= ing.qty);
}

export function cookDish(
  save: SaveData,
  dishId: string,
  quality: IngredientQuality = 'standard'
): { ok: boolean; newQty: number; dish?: DishRecipeDef; reason?: string } {
  const recipe = DISH_RECIPES[dishId];
  if (!recipe) {
    return { ok: false, newQty: 0, reason: 'Unknown dish recipe.' };
  }
  if (!canCookDish(save, dishId, quality)) {
    return {
      ok: false,
      newQty: getDishInventoryQty(save, dishId, quality),
      dish: recipe,
      reason: 'Missing required ingredients at this quality tier.',
    };
  }

  for (const ing of recipe.ingredients) {
    const key = makeInventoryKey(ing.id, quality);
    const remaining = getInventoryQty(save, ing.id, quality) - ing.qty;
    if (remaining <= 0) {
      delete save.inventory[key];
    } else {
      save.inventory[key] = remaining;
    }
  }

  const dishKey = makeInventoryKey(dishId, quality);
  const newQty = getDishInventoryQty(save, dishId, quality) + 1;
  save.inventory[dishKey] = newQty;
  recordQuestEvent(save, 'dishes_cooked', 1);
  saveProgress(save);
  return { ok: true, newQty, dish: recipe };
}

export function selectPreRunDish(
  save: SaveData,
  selection: { dishId: string; quality: IngredientQuality } | null
): { ok: boolean; selected: { dishId: string; quality: IngredientQuality } | null; reason?: string } {
  if (selection === null) {
    save.selectedPreRunDish = null;
    saveProgress(save);
    return { ok: true, selected: null };
  }

  const recipe = DISH_RECIPES[selection.dishId];
  if (!recipe) {
    return { ok: false, selected: save.selectedPreRunDish, reason: 'Unknown dish.' };
  }
  if (getDishInventoryQty(save, selection.dishId, selection.quality) < 1) {
    return { ok: false, selected: save.selectedPreRunDish, reason: 'You do not own this prepared dish.' };
  }

  save.selectedPreRunDish = { dishId: selection.dishId, quality: selection.quality };
  saveProgress(save);
  return { ok: true, selected: save.selectedPreRunDish };
}

export function getSelectedPreRunBuffPreview(save: SaveData): ActiveMealBuff | null {
  const sel = save.selectedPreRunDish;
  if (!sel) return null;
  const recipe = DISH_RECIPES[sel.dishId];
  if (!recipe) return null;
  if (getDishInventoryQty(save, sel.dishId, sel.quality) < 1) return null;
  return buildActiveMealBuff(recipe, sel.quality);
}

export function consumePreRunDishForRun(save: SaveData): ActiveMealBuff | null {
  const sel = save.selectedPreRunDish;
  if (!sel) return null;

  const recipe = DISH_RECIPES[sel.dishId];
  const qty = getDishInventoryQty(save, sel.dishId, sel.quality);
  if (!recipe || qty < 1) {
    save.selectedPreRunDish = null;
    saveProgress(save);
    return null;
  }

  const buff = buildActiveMealBuff(recipe, sel.quality);
  const key = makeInventoryKey(sel.dishId, sel.quality);
  const remaining = qty - 1;
  if (remaining <= 0) {
    delete save.inventory[key];
    save.selectedPreRunDish = null;
  } else {
    save.inventory[key] = remaining;
  }

  saveProgress(save);
  return buff;
}
