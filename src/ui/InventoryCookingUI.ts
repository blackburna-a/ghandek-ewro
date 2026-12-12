import type {
  EquipSlot,
  EquipmentStatBonus,
  IngredientQuality,
  ItemRarity,
  ScratchCardInstance,
} from '../types';
import {
  DISH_RECIPES,
  GEAR_CATALOG,
  INGREDIENTS,
  QUALITY_META,
  SCRATCH_TICKETS,
  parseInventoryKey,
  type DishRecipeDef,
  type GearItemDef,
  type IngredientItemDef,
} from '../data/items';
import { ITEM_RARITY_META } from '../data/artDirection';
import { getInventoryQty } from '../game/EconomySystem';
import {
  canCookDish,
  cookDish,
  getDishInventoryQty,
  getSelectedPreRunBuffPreview,
  selectPreRunDish,
} from '../game/CookingSystem';
import type { GameEngine } from '../game/GameEngine';

export type InventoryFilter = 'all' | 'ticket' | 'ingredient' | 'dish' | 'gear';

const QUALITY_ORDER: IngredientQuality[] = ['standard', 'fresh', 'artisan'];

const SLOT_LABELS: Record<EquipSlot, string> = {
  hat: 'Hat',
  glasses: 'Glasses',
  outfit: 'Outfit',
  backpack: 'Backpack',
  footwear: 'Footwear',
  jewelry: 'Jewelry',
};

const SOURCE_LABELS: Record<GearItemDef['source'], string> = {
  terranova: 'Terranova',
  boss: 'Boss Trophy',
  gamble: 'Gamble',
  milestone: 'Milestone',
};

let activeCookingQuality: IngredientQuality = 'standard';

function esc(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function fmtPct(raw: number): string {
  const pct = Math.round(raw * 1000) / 10;
  return Number.isInteger(pct) ? String(pct) : pct.toFixed(1);
}

function fmtNum(raw: number, decimals = 1): string {
  const factor = 10 ** decimals;
  const rounded = Math.round(raw * factor) / factor;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(decimals);
}

function formatStatBonuses(bonuses: EquipmentStatBonus | undefined, mult = 1): string[] {
  if (!bonuses) return [];
  const chips: string[] = [];
  if (typeof bonuses.maxHp === 'number' && bonuses.maxHp !== 0) {
    const v = Math.round(bonuses.maxHp * mult);
    chips.push(`${v > 0 ? '+' : ''}${v} Max HP`);
  }
  if (typeof bonuses.armor === 'number' && bonuses.armor !== 0) {
    const v = bonuses.armor * mult;
    chips.push(`${v > 0 ? '+' : ''}${fmtNum(v, 1)} Armor`);
  }
  if (typeof bonuses.hpRegen === 'number' && bonuses.hpRegen !== 0) {
    const v = bonuses.hpRegen * mult;
    chips.push(`${v > 0 ? '+' : ''}${fmtNum(v, 2)} HP/s`);
  }
  if (typeof bonuses.damageMult === 'number' && bonuses.damageMult !== 0) {
    const v = bonuses.damageMult * mult;
    chips.push(`${v > 0 ? '+' : ''}${fmtPct(v)}% Damage`);
  }
  if (typeof bonuses.speed === 'number' && bonuses.speed !== 0) {
    const v = bonuses.speed * mult;
    chips.push(`${v > 0 ? '+' : ''}${fmtPct(v)}% Speed`);
  }
  if (typeof bonuses.cooldownMult === 'number' && bonuses.cooldownMult !== 0) {
    const v = bonuses.cooldownMult * mult;
    chips.push(`${v > 0 ? '+' : ''}${fmtPct(v)}% Cooldown`);
  }
  if (typeof bonuses.critChance === 'number' && bonuses.critChance !== 0) {
    const v = bonuses.critChance * mult;
    chips.push(`${v > 0 ? '+' : ''}${fmtPct(v)}% Crit Chance`);
  }
  if (typeof bonuses.critMult === 'number' && bonuses.critMult !== 0) {
    const v = bonuses.critMult * mult;
    chips.push(`${v > 0 ? '+' : ''}${fmtPct(v)}% Crit DMG`);
  }
  if (typeof bonuses.luck === 'number' && bonuses.luck !== 0) {
    const v = bonuses.luck * mult;
    chips.push(`${v > 0 ? '+' : ''}${fmtPct(v)}% Luck`);
  }
  if (typeof bonuses.pickupRadius === 'number' && bonuses.pickupRadius !== 0) {
    const v = bonuses.pickupRadius * mult;
    chips.push(`${v > 0 ? '+' : ''}${fmtPct(v)}% Pickup`);
  }
  if (typeof bonuses.powerupFreq === 'number' && bonuses.powerupFreq !== 0) {
    const v = bonuses.powerupFreq * mult;
    chips.push(`${v > 0 ? '+' : ''}${fmtPct(v)}% Power-Ups`);
  }
  return chips;
}

function renderStatChipsHtml(bonuses: EquipmentStatBonus | undefined, mult = 1): string {
  const chips = formatStatBonuses(bonuses, mult);
  if (chips.length === 0) return '';
  return `<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:4px">${chips
    .map(
      (c) =>
        `<span class="stat-chip" style="padding:2px 7px;font-size:11px;color:#9ff7ec;background:rgba(17,163,148,0.2);border:1px solid rgba(52,214,196,0.32)">${esc(c)}</span>`
    )
    .join('')}</div>`;
}

function renderRarityBadge(rarity: ItemRarity): string {
  const meta = ITEM_RARITY_META[rarity];
  return `<span class="card-tag" style="color:${meta.color};background:${meta.bgTint};border:1px solid ${meta.borderColor}">${esc(meta.label)}</span>`;
}

function renderQualityBadge(quality: IngredientQuality): string {
  const q = QUALITY_META[quality];
  return `<span class="card-tag" style="color:${q.color};background:rgba(255,255,255,0.08);border:1px solid ${q.color}66">${esc(q.label)}</span>`;
}

interface IngredientEntry {
  def: IngredientItemDef;
  quality: IngredientQuality;
  qty: number;
}

interface DishEntry {
  def: DishRecipeDef;
  quality: IngredientQuality;
  qty: number;
}

export function renderInventoryTab(
  container: HTMLDivElement,
  engine: GameEngine,
  activeFilter: InventoryFilter,
  onFilterChange: (f: InventoryFilter) => void,
  onScratchCard: (instanceId: string) => void,
  onGoToCooking: () => void,
  onGoToCustomise: () => void
): void {
  const save = engine.saveData;

  const tickets: ScratchCardInstance[] = save.scratchCards.filter(
    (c) => !c.claimed && Boolean(SCRATCH_TICKETS[c.ticketId])
  );

  const ingredients: IngredientEntry[] = [];
  const dishes: DishEntry[] = [];

  for (const [key, rawQty] of Object.entries(save.inventory)) {
    const qty = Math.floor(rawQty ?? 0);
    if (qty <= 0) continue;
    const { id, quality } = parseInventoryKey(key);
    const ingDef = INGREDIENTS[id];
    if (ingDef) {
      ingredients.push({ def: ingDef, quality, qty });
      continue;
    }
    const dishDef = DISH_RECIPES[id];
    if (dishDef) {
      dishes.push({ def: dishDef, quality, qty });
    }
  }

  ingredients.sort(
    (a, b) =>
      a.def.name.localeCompare(b.def.name) ||
      QUALITY_ORDER.indexOf(a.quality) - QUALITY_ORDER.indexOf(b.quality)
  );
  dishes.sort(
    (a, b) =>
      a.def.name.localeCompare(b.def.name) ||
      QUALITY_ORDER.indexOf(a.quality) - QUALITY_ORDER.indexOf(b.quality)
  );

  const ownedGearSet = new Set(save.ownedGear);
  const gearItems: GearItemDef[] = Array.from(ownedGearSet)
    .map((id) => GEAR_CATALOG[id])
    .filter((g): g is GearItemDef => Boolean(g));

  const counts = {
    all: tickets.length + ingredients.length + dishes.length + gearItems.length,
    ticket: tickets.length,
    ingredient: ingredients.length,
    dish: dishes.length,
    gear: gearItems.length,
  };

  const filters: Array<{ id: InventoryFilter; label: string }> = [
    { id: 'all', label: `All (${counts.all})` },
    { id: 'ticket', label: `Scratch Cards (${counts.ticket})` },
    { id: 'ingredient', label: `Ingredients (${counts.ingredient})` },
    { id: 'dish', label: `Prepared Dishes (${counts.dish})` },
    { id: 'gear', label: `Cosmetics & Gear (${counts.gear})` },
  ];

  const filterBarHtml = filters
    .map(
      (f) => `
      <button class="tab-btn ${activeFilter === f.id ? 'active' : ''}" data-inv-filter="${f.id}" style="padding:6px 12px;font-size:12.5px">
        ${esc(f.label)}
      </button>
    `
    )
    .join('');

  const mealPreview = getSelectedPreRunBuffPreview(save);
  const mealRecipe = mealPreview ? DISH_RECIPES[mealPreview.dishId] : undefined;
  const mealBannerHtml = mealPreview
    ? `
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 12px;border-radius:10px;background:rgba(50,102,90,0.34);border:1px solid #4cc9a7">
        ${
          mealRecipe
            ? `<img src="${esc(mealRecipe.icon)}" alt="${esc(mealPreview.dishName)}" style="width:32px;height:32px;border-radius:7px;object-fit:cover;border:1px solid rgba(255,255,255,0.22)" />`
            : ''
        }
        <div style="display:flex;flex-direction:column;gap:2px">
          <div style="font-size:12.5px;font-weight:800;color:#fcf7eb">
            🍽️ Pre-Run Meal Ready: <span style="color:#ffd94a">${esc(mealPreview.dishName)}</span>
            ${renderQualityBadge(mealPreview.quality)}
          </div>
          ${renderStatChipsHtml(mealPreview.bonuses, 1)}
        </div>
        <button class="btn-secondary" id="btn-inv-unequip-meal" style="margin-left:auto;padding:5px 10px;font-size:11.5px">Unequip</button>
      </div>
    `
    : `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:8px 12px;border-radius:10px;background:rgba(255,255,255,0.04);border:1px dashed rgba(255,255,255,0.18)">
        <span style="font-size:12px;color:#b6c7d9">🍽️ <strong>Pre-Run Meal Slot:</strong> Empty — cook or equip a Maltese dish to boost your next run.</span>
        <button class="btn-secondary" id="btn-inv-go-cook" style="padding:5px 10px;font-size:11.5px">Open Kitchen →</button>
      </div>
    `;

  const showTickets = activeFilter === 'all' || activeFilter === 'ticket';
  const showIngredients = activeFilter === 'all' || activeFilter === 'ingredient';
  const showDishes = activeFilter === 'all' || activeFilter === 'dish';
  const showGear = activeFilter === 'all' || activeFilter === 'gear';

  const sectionsHtml: string[] = [];

  if (showTickets && tickets.length > 0) {
    const cards = tickets
      .map((card) => {
        const def = SCRATCH_TICKETS[card.ticketId]!;
        const rMeta = ITEM_RARITY_META[def.rarity];
        return `
          <div class="select-card" style="cursor:default;border-color:${rMeta.borderColor};background:linear-gradient(160deg, ${rMeta.bgTint}, rgba(15,31,49,0.92))">
            <div class="card-title-row">
              <div style="display:flex;align-items:center;gap:9px;min-width:0">
                <img src="${esc(def.icon)}" alt="${esc(def.name)}" style="width:40px;height:40px;border-radius:9px;object-fit:cover;border:1.5px solid ${rMeta.borderColor};flex-shrink:0" />
                <div style="min-width:0">
                  <div class="card-title" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(def.name)}</div>
                  <div class="card-sub">${esc(def.subtitle)}</div>
                </div>
              </div>
              ${renderRarityBadge(def.rarity)}
            </div>
            <div class="card-desc">${esc(def.description)}</div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:auto;padding-top:6px">
              <span class="card-tag" style="color:${card.scratched ? '#ffd94a' : '#9ff7ec'}">${card.scratched ? 'Ready to Claim' : 'Unscratched'}</span>
              <button class="btn-gold" data-scratch-card="${esc(card.instanceId)}" style="padding:6px 12px;font-size:12px">Scratch Card →</button>
            </div>
          </div>
        `;
      })
      .join('');
    sectionsHtml.push(`
      <div class="section-label">🎟️ Lottery Scratch Cards (${tickets.length})</div>
      <div class="grid-3" style="margin-bottom:16px">${cards}</div>
    `);
  }

  if (showDishes && dishes.length > 0) {
    const cards = dishes
      .map(({ def, quality, qty }) => {
        const rMeta = ITEM_RARITY_META[def.rarity];
        const qMeta = QUALITY_META[quality];
        const isSelected =
          save.selectedPreRunDish?.dishId === def.id && save.selectedPreRunDish?.quality === quality;
        return `
          <div class="select-card ${isSelected ? 'selected' : ''}" style="cursor:default;border-color:${isSelected ? '#ffd94a' : rMeta.borderColor};background:linear-gradient(160deg, ${rMeta.bgTint}, rgba(15,31,49,0.92))">
            <div class="card-title-row">
              <div style="display:flex;align-items:center;gap:9px;min-width:0">
                <img src="${esc(def.icon)}" alt="${esc(def.name)}" style="width:42px;height:42px;border-radius:9px;object-fit:cover;border:1.5px solid ${rMeta.borderColor};flex-shrink:0" />
                <div style="min-width:0">
                  <div class="card-title">${esc(def.name)}</div>
                  <div class="card-sub">${esc(def.malteseName)}</div>
                </div>
              </div>
              <span class="card-tag" style="color:#ffd94a;font-size:12px">x${qty}</span>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
              ${renderRarityBadge(def.rarity)}
              ${renderQualityBadge(quality)}
              <span class="card-tag" style="color:${qMeta.color}">${qMeta.buffMult}× Buff</span>
            </div>
            <div class="card-desc">${esc(def.description)}</div>
            ${renderStatChipsHtml(def.baseBuffs, qMeta.buffMult)}
            <div style="margin-top:auto;padding-top:8px">
              <button
                class="${isSelected ? 'btn-gold' : 'btn-secondary'}"
                data-inv-select-dish="${esc(def.id)}"
                data-inv-select-quality="${quality}"
                style="width:100%;padding:7px 12px;font-size:12px"
              >
                ${isSelected ? '✓ Selected for Next Run' : 'Equip for Next Run'}
              </button>
            </div>
          </div>
        `;
      })
      .join('');
    sectionsHtml.push(`
      <div class="section-label">🍽️ Prepared Maltese Dishes (${dishes.length})</div>
      <div class="grid-3" style="margin-bottom:16px">${cards}</div>
    `);
  }

  if (showIngredients && ingredients.length > 0) {
    const cards = ingredients
      .map(({ def, quality, qty }) => {
        const rMeta = ITEM_RARITY_META[def.rarity];
        return `
          <div class="select-card" style="cursor:default;border-color:${rMeta.borderColor};background:linear-gradient(160deg, ${rMeta.bgTint}, rgba(15,31,49,0.92))">
            <div class="card-title-row">
              <div style="display:flex;align-items:center;gap:9px;min-width:0">
                <img src="${esc(def.icon)}" alt="${esc(def.name)}" style="width:40px;height:40px;border-radius:9px;object-fit:cover;border:1.5px solid ${rMeta.borderColor};flex-shrink:0" />
                <div style="min-width:0">
                  <div class="card-title">${esc(def.name)}</div>
                  <div class="card-sub">${esc(def.malteseName)}</div>
                </div>
              </div>
              <span class="card-tag" style="color:#ffd94a;font-size:12px">x${qty}</span>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
              ${renderRarityBadge(def.rarity)}
              ${renderQualityBadge(quality)}
            </div>
            <div class="card-desc">${esc(def.description)}</div>
            <div style="margin-top:auto;padding-top:8px">
              <button class="btn-secondary" data-cook-with-quality="${quality}" style="width:100%;padding:7px 12px;font-size:12px">
                🍳 Cook With This
              </button>
            </div>
          </div>
        `;
      })
      .join('');
    sectionsHtml.push(`
      <div class="section-label">🥖 Maypole &amp; Dropped Ingredients (${ingredients.length})</div>
      <div class="grid-3" style="margin-bottom:16px">${cards}</div>
    `);
  }

  if (showGear && gearItems.length > 0) {
    const cards = gearItems
      .map((gear) => {
        const rMeta = ITEM_RARITY_META[gear.rarity];
        const isStat = gear.category === 'equipment';
        const sourceLabel = SOURCE_LABELS[gear.source];
        const slotLabel = SLOT_LABELS[gear.slot];
        return `
          <div class="select-card" style="cursor:default;border-color:${rMeta.borderColor};background:linear-gradient(160deg, ${rMeta.bgTint}, rgba(15,31,49,0.92))">
            <div class="card-title-row">
              <div style="display:flex;align-items:center;gap:9px;min-width:0">
                <img src="${esc(gear.icon)}" alt="${esc(gear.name)}" style="width:40px;height:40px;border-radius:9px;object-fit:cover;border:1.5px solid ${rMeta.borderColor};flex-shrink:0" />
                <div style="min-width:0">
                  <div class="card-title">${esc(gear.name)}</div>
                  <div class="card-sub">${esc(gear.malteseName)}</div>
                </div>
              </div>
              ${renderRarityBadge(gear.rarity)}
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
              <span class="card-tag" style="color:${isStat ? '#9ff7ec' : '#f4e9d4'};background:${isStat ? 'rgba(17,163,148,0.22)' : 'rgba(255,255,255,0.1)'}">
                ${isStat ? 'Stat Equipment' : 'Cosmetic'}
              </span>
              <span class="card-tag">${esc(slotLabel)}</span>
              <span class="card-tag" style="color:#ffd94a">${esc(sourceLabel)}</span>
            </div>
            <div class="card-desc">${esc(gear.description)}</div>
            ${isStat ? renderStatChipsHtml(gear.stats, 1) : ''}
            <div style="margin-top:auto;padding-top:8px">
              <button class="btn-secondary" data-go-customise="1" style="width:100%;padding:7px 12px;font-size:12px">
                Equip in Customise →
              </button>
            </div>
          </div>
        `;
      })
      .join('');
    sectionsHtml.push(`
      <div class="section-label">🎒 Cosmetics &amp; Equipment (${gearItems.length})</div>
      <div class="grid-3" style="margin-bottom:16px">${cards}</div>
    `);
  }

  if (sectionsHtml.length === 0) {
    sectionsHtml.push(renderEmptyInventoryState(activeFilter));
  }

  container.innerHTML = `
    <div class="select-card" style="cursor:default;margin-bottom:14px;gap:10px;border-color:rgba(245,198,68,0.45)">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <span class="card-tag" style="background:rgba(245,198,68,0.18);border:1px solid rgba(245,198,68,0.5);color:#ffd94a;font-size:12.5px;padding:4px 10px">
            🎓 Stipendju: ${save.stipendju}
          </span>
          <span style="font-size:12px;color:#d8e6f2">
            Persistent across commutes — unlike temporary in-run <strong style="color:#ffd94a">€ Coins</strong> lost when a run ends.
          </span>
        </div>
      </div>
      ${mealBannerHtml}
    </div>

    <div class="tab-bar" style="margin-bottom:14px">
      ${filterBarHtml}
    </div>

    ${sectionsHtml.join('')}
  `;

  container.querySelectorAll('[data-inv-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      engine.sound.playMenuClick();
      const nextFilter = (btn as HTMLElement).dataset.invFilter as InventoryFilter;
      onFilterChange(nextFilter);
    });
  });

  container.querySelector('#btn-inv-unequip-meal')?.addEventListener('click', () => {
    engine.sound.playMenuClick();
    selectPreRunDish(engine.saveData, null);
    engine.notifySaveMutated();
    renderInventoryTab(
      container,
      engine,
      activeFilter,
      onFilterChange,
      onScratchCard,
      onGoToCooking,
      onGoToCustomise
    );
  });

  container.querySelector('#btn-inv-go-cook')?.addEventListener('click', () => {
    engine.sound.playMenuClick();
    onGoToCooking();
  });

  container.querySelector('#btn-empty-go-cook')?.addEventListener('click', () => {
    engine.sound.playMenuClick();
    onGoToCooking();
  });

  container.querySelector('#btn-empty-go-customise')?.addEventListener('click', () => {
    engine.sound.playMenuClick();
    onGoToCustomise();
  });

  container.querySelectorAll('[data-scratch-card]').forEach((btn) => {
    btn.addEventListener('click', () => {
      engine.sound.playMenuClick();
      const instanceId = (btn as HTMLElement).dataset.scratchCard;
      if (instanceId) onScratchCard(instanceId);
    });
  });

  container.querySelectorAll('[data-cook-with-quality]').forEach((btn) => {
    btn.addEventListener('click', () => {
      engine.sound.playMenuClick();
      const q = (btn as HTMLElement).dataset.cookWithQuality as IngredientQuality | undefined;
      if (q === 'standard' || q === 'fresh' || q === 'artisan') {
        activeCookingQuality = q;
      }
      onGoToCooking();
    });
  });

  container.querySelectorAll('[data-inv-select-dish]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const el = btn as HTMLElement;
      const dishId = el.dataset.invSelectDish;
      const quality = el.dataset.invSelectQuality as IngredientQuality | undefined;
      if (!dishId || !quality) return;
      const currentlySelected =
        engine.saveData.selectedPreRunDish?.dishId === dishId &&
        engine.saveData.selectedPreRunDish?.quality === quality;
      const res = selectPreRunDish(
        engine.saveData,
        currentlySelected ? null : { dishId, quality }
      );
      if (res.ok) {
        engine.sound.playMenuClick();
        engine.notifySaveMutated();
        renderInventoryTab(
          container,
          engine,
          activeFilter,
          onFilterChange,
          onScratchCard,
          onGoToCooking,
          onGoToCustomise
        );
      }
    });
  });

  container.querySelectorAll('[data-go-customise]').forEach((btn) => {
    btn.addEventListener('click', () => {
      engine.sound.playMenuClick();
      onGoToCustomise();
    });
  });
}

function renderEmptyInventoryState(filter: InventoryFilter): string {
  const emptyConfigs: Record<
    InventoryFilter,
    { icon: string; title: string; desc: string; ctaHtml?: string }
  > = {
    all: {
      icon: '🎒',
      title: 'Your Persistent Pouch Is Empty',
      desc: 'Stock up at the Maypole & Terranova Shop, try your luck with Scratch Cards & Super 5 in Gamble, cook Maltese dishes in Kitchen, or hunt Bosses across Malta for trophies.',
      ctaHtml: `<button class="btn-secondary" id="btn-empty-go-cook" style="padding:7px 14px;font-size:12px">Visit Kitchen →</button>`,
    },
    ticket: {
      icon: '🎟️',
      title: 'No Unscratched Cards',
      desc: 'Pick up Lucky Ewro, Tombola Blitz, Maltese Treasures, or Golden Festa tickets in the Gamble tab — or find lucky ticket drops during commutes and Boss hunts.',
    },
    ingredient: {
      icon: '🥖',
      title: 'No Ingredients Stored',
      desc: 'Visit the Shop (Maypole) to buy Standard, Frisk (Fresh), or Artġjan (Artisan) Maltese ingredients, or collect dropped groceries while surviving Malta waves.',
      ctaHtml: `<button class="btn-secondary" id="btn-empty-go-cook" style="padding:7px 14px;font-size:12px">Browse Recipes in Kitchen →</button>`,
    },
    dish: {
      icon: '🍲',
      title: 'No Prepared Dishes',
      desc: 'Head to the Kitchen tab to cook Wudy Sausage Rolls, Ftira biż-Żejt, Maltese Pizza, or Stuffat tal-Fenek for a temporary pre-run boost.',
      ctaHtml: `<button class="btn-gold" id="btn-empty-go-cook" style="padding:7px 14px;font-size:12px">Go to Kitchen →</button>`,
    },
    gear: {
      icon: '🧢',
      title: 'No Cosmetics or Equipment Owned',
      desc: 'Browse Terranova in the Shop for outfits and stat gear, defeat Map Bosses for Boss Trophies, or chase legendary jackpots in Gamble.',
      ctaHtml: `<button class="btn-secondary" id="btn-empty-go-customise" style="padding:7px 14px;font-size:12px">Open Customise →</button>`,
    },
  };

  const cfg = emptyConfigs[filter];
  return `
    <div class="select-card" style="cursor:default;align-items:center;text-align:center;padding:24px 18px;border-style:dashed;border-color:rgba(255,255,255,0.22)">
      <div style="font-size:28px;margin-bottom:4px">${cfg.icon}</div>
      <div class="card-title">${esc(cfg.title)}</div>
      <div class="card-desc" style="max-width:560px">${esc(cfg.desc)}</div>
      ${cfg.ctaHtml ? `<div style="margin-top:8px">${cfg.ctaHtml}</div>` : ''}
    </div>
  `;
}

export function renderCookingTab(
  container: HTMLDivElement,
  engine: GameEngine,
  onRerender: () => void
): void {
  const save = engine.saveData;
  const activeQuality = activeCookingQuality;
  const activeQMeta = QUALITY_META[activeQuality];
  const preRunPreview = getSelectedPreRunBuffPreview(save);
  const preRunRecipe = preRunPreview ? DISH_RECIPES[preRunPreview.dishId] : undefined;

  const preRunCardHtml = preRunPreview
    ? `
      <div class="select-card selected" style="cursor:default;margin-bottom:14px;border-color:#ffd94a;background:linear-gradient(135deg, rgba(50,102,90,0.45), rgba(16,44,64,0.92))">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
          <div style="display:flex;align-items:center;gap:12px;min-width:0">
            ${
              preRunRecipe
                ? `<img src="${esc(preRunRecipe.icon)}" alt="${esc(preRunPreview.dishName)}" style="width:48px;height:48px;border-radius:10px;object-fit:cover;border:1.5px solid #ffd94a;flex-shrink:0" />`
                : ''
            }
            <div>
              <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#ffd94a">
                Active Pre-Run Meal Slot
              </div>
              <div class="card-title" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <span>${esc(preRunPreview.dishName)}</span>
                ${renderQualityBadge(preRunPreview.quality)}
              </div>
              ${renderStatChipsHtml(preRunPreview.bonuses, 1)}
            </div>
          </div>
          <button class="btn-secondary" id="btn-cook-unequip-meal" style="padding:7px 14px;font-size:12px">
            Unequip
          </button>
        </div>
        <div class="card-desc" style="margin-top:4px;color:#d8e6f2">
          Temporary pre-run meal buff: <strong>1 dish active at a time</strong>, consumed when your commute starts (no infinite stacking).
        </div>
      </div>
    `
    : `
      <div class="select-card" style="cursor:default;margin-bottom:14px;border-style:dashed;border-color:rgba(245,198,68,0.4)">
        <div class="card-title-row">
          <span class="card-title">🍽️ Pre-Run Meal Slot</span>
          <span class="card-tag">1 Active Max • Consumed on Start</span>
        </div>
        <div class="card-desc">No dish selected — cook below to boost your next commute! Dishes grant temporary pre-run buffs (no infinite stacking).</div>
      </div>
    `;

  const qualityPillsHtml = QUALITY_ORDER.map((q) => {
    const meta = QUALITY_META[q];
    const isActive = q === activeQuality;
    return `
      <button
        class="speed-pill-btn ${isActive ? 'active' : ''}"
        data-cook-quality="${q}"
        style="padding:7px 13px;font-size:12.5px;font-weight:800;border-color:${isActive ? meta.color : 'rgba(255,255,255,0.18)'};color:${isActive ? meta.color : '#b6c7d9'};background:${isActive ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.04)'}"
      >
        ${esc(meta.label)} ${meta.buffMult}×
      </button>
    `;
  }).join('');

  const recipeCardsHtml = Object.values(DISH_RECIPES)
    .map((recipe) => {
      const rMeta = ITEM_RARITY_META[recipe.rarity];
      const cookable = canCookDish(save, recipe.id, activeQuality);
      const ownedDishQty = getDishInventoryQty(save, recipe.id, activeQuality);
      const isSelected =
        save.selectedPreRunDish?.dishId === recipe.id &&
        save.selectedPreRunDish?.quality === activeQuality;

      const ingredientsHtml = recipe.ingredients
        .map((req) => {
          const ingDef = INGREDIENTS[req.id];
          const owned = getInventoryQty(save, req.id, activeQuality);
          const hasEnough = owned >= req.qty;
          const ingName = ingDef ? ingDef.name : req.id;
          return `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:4px 8px;border-radius:7px;font-size:11.5px;background:${hasEnough ? 'rgba(17,163,148,0.14)' : 'rgba(214,60,60,0.16)'};border:1px solid ${hasEnough ? 'rgba(52,214,196,0.3)' : 'rgba(214,60,60,0.42)'}">
              <span style="display:flex;align-items:center;gap:6px;color:${hasEnough ? '#e8fcfa' : '#ffb8b8'};font-weight:600">
                ${
                  ingDef
                    ? `<img src="${esc(ingDef.icon)}" alt="${esc(ingName)}" style="width:18px;height:18px;border-radius:4px;object-fit:cover" />`
                    : ''
                }
                ${esc(ingName)}
              </span>
              <strong style="color:${hasEnough ? '#4cc9a7' : '#ff8a8a'};font-variant-numeric:tabular-nums">
                ${owned}/${req.qty} ${hasEnough ? '✓' : 'Missing'}
              </strong>
            </div>
          `;
        })
        .join('');

      return `
        <div class="select-card" style="cursor:default;border-color:${rMeta.borderColor};background:linear-gradient(160deg, ${rMeta.bgTint}, rgba(15,31,49,0.92))">
          <div class="card-title-row">
            <div style="display:flex;align-items:center;gap:10px;min-width:0">
              <img src="${esc(recipe.icon)}" alt="${esc(recipe.name)}" style="width:46px;height:46px;border-radius:10px;object-fit:cover;border:1.5px solid ${rMeta.borderColor};flex-shrink:0" />
              <div style="min-width:0">
                <div class="card-title">${esc(recipe.malteseName)}</div>
                <div class="card-sub">${esc(recipe.name)}</div>
              </div>
            </div>
            <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0">
              ${renderRarityBadge(recipe.rarity)}
              ${
                ownedDishQty > 0
                  ? `<span class="card-tag" style="color:#ffd94a">Owned: x${ownedDishQty}</span>`
                  : ''
              }
            </div>
          </div>

          <div class="card-desc">${esc(recipe.description)}</div>

          <div>
            <div style="font-size:10.5px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:${activeQMeta.color}">
              Buff Preview (${esc(activeQMeta.label)} ${activeQMeta.buffMult}×)
            </div>
            ${renderStatChipsHtml(recipe.baseBuffs, activeQMeta.buffMult)}
          </div>

          <div style="display:flex;flex-direction:column;gap:4px;margin-top:4px">
            <div style="font-size:10.5px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:#b6c7d9">
              Required Ingredients (${esc(activeQMeta.label)})
            </div>
            ${ingredientsHtml}
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:auto;padding-top:8px">
            <button
              class="btn-gold"
              data-cook-recipe="${esc(recipe.id)}"
              style="flex:1;min-width:120px;padding:8px 12px;font-size:12.5px;${cookable ? '' : 'opacity:0.45;cursor:not-allowed'}"
              ${cookable ? '' : 'disabled'}
            >
              🍳 Cook Dish
            </button>
            ${
              ownedDishQty >= 1
                ? `
                  <button
                    class="${isSelected ? 'btn-primary' : 'btn-secondary'}"
                    data-cook-select-dish="${esc(recipe.id)}"
                    style="flex:1;min-width:130px;padding:8px 12px;font-size:12px"
                  >
                    ${isSelected ? '✓ Selected for Next Run' : '🍽️ Select for Next Run'}
                  </button>
                `
                : ''
            }
          </div>
        </div>
      `;
    })
    .join('');

  container.innerHTML = `
    ${preRunCardHtml}

    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px">
      <div class="section-label" style="margin-bottom:0">Maltese Kitchen — Select Ingredient Quality Tier</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">${qualityPillsHtml}</div>
    </div>

    <div class="grid-2">${recipeCardsHtml}</div>
  `;

  container.querySelector('#btn-cook-unequip-meal')?.addEventListener('click', () => {
    engine.sound.playMenuClick();
    selectPreRunDish(engine.saveData, null);
    engine.notifySaveMutated();
    onRerender();
  });

  container.querySelectorAll('[data-cook-quality]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = (btn as HTMLElement).dataset.cookQuality as IngredientQuality;
      if (q === activeCookingQuality) return;
      engine.sound.playMenuClick();
      activeCookingQuality = q;
      onRerender();
    });
  });

  container.querySelectorAll('[data-cook-recipe]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dishId = (btn as HTMLElement).dataset.cookRecipe;
      if (!dishId) return;
      const res = cookDish(engine.saveData, dishId, activeCookingQuality);
      if (res.ok) {
        engine.sound.playMenuClick();
        engine.notifySaveMutated();
        onRerender();
      }
    });
  });

  container.querySelectorAll('[data-cook-select-dish]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dishId = (btn as HTMLElement).dataset.cookSelectDish;
      if (!dishId) return;
      const alreadySelected =
        engine.saveData.selectedPreRunDish?.dishId === dishId &&
        engine.saveData.selectedPreRunDish?.quality === activeCookingQuality;
      const res = selectPreRunDish(
        engine.saveData,
        alreadySelected ? null : { dishId, quality: activeCookingQuality }
      );
      if (res.ok) {
        engine.sound.playMenuClick();
        engine.notifySaveMutated();
        onRerender();
      }
    });
  });
}
