import * as THREE from 'three';
import type {
  ClassCustomisation,
  EquipSlot,
  EquipmentStatBonus,
  IngredientQuality,
  ScratchCardInstance,
  ScratchTicketTierDef,
  Super5Entry,
} from '../types';
import {
  GEAR_CATALOG,
  INGREDIENTS,
  QUALITY_META,
  SCRATCH_TICKETS,
  SUPER5_ENTRY_TIERS,
  type GearItemDef,
} from '../data/items';
import { disposeObject3D, ITEM_RARITY_META, PALETTE } from '../data/artDirection';
import { getDetailedModelKey } from '../data/detailedModels';
import { DetailedModelManager, hydrateDetailedModelImages } from '../assets/DetailedModelManager';
import {
  EQUIP_SLOTS,
  buyMaypoleIngredient,
  buyTerranovaGear,
  getClassCustomisation,
  getInventoryQty,
  ownsGear,
} from '../game/EconomySystem';
import { createStudentMesh, disposeCharacterVisual } from '../scene/CharacterMeshes';
import {
  buyScratchCard,
  buySuper5Entry,
  claimScratchCard,
  getTicketOddsTable,
  isSuper5EntryReady,
  resolveSuper5Entry,
} from '../game/GambleSystem';
import { saveProgress } from '../utils/storage';
import type { GameEngine } from '../game/GameEngine';

export type ShopSubTab = 'lottery' | 'maypole' | 'terranova';
export type GambleSubTab = 'scratch' | 'super5';

interface FeedbackNotice {
  text: string;
  isError: boolean;
}

interface Super5RevealState {
  entryId: string;
  playerNumbers: number[];
  drawnNumbers: number[];
  revealedCount: number;
  matches: number;
  stipendju: number;
  itemDef?: GearItemDef;
  rewardText: string;
  won: boolean;
  completed: boolean;
}

const LOTTERY_TIER_ORDER = [
  'ticket_lucky_ewro',
  'ticket_tombola_blitz',
  'ticket_maltese_treasures',
  'ticket_golden_festa',
] as const;

const QUALITY_ORDER: IngredientQuality[] = ['standard', 'fresh', 'artisan'];

const SLOT_LABELS: Record<EquipSlot, string> = {
  hat: 'Hats',
  glasses: 'Glasses',
  outfit: 'Outfits',
  backpack: 'Backpacks',
  footwear: 'Footwear',
  jewelry: 'Jewelry',
};

const CONFETTI_PALETTE = ['#DFAF39', '#A44735', '#32665A', '#317C9C', '#F4E9D4'] as const;

// Persistent module UI state across re-renders
let selectedMaypoleQuality: IngredientQuality = 'standard';
let selectedTerranovaSlot: 'all' | EquipSlot = 'all';
let selectedSuper5Numbers: number[] = [];
let selectedSuper5TierCost: number = SUPER5_ENTRY_TIERS[0].cost;

let shopFeedback: FeedbackNotice | null = null;
let gambleFeedback: FeedbackNotice | null = null;

let activeSuper5Reveal: Super5RevealState | null = null;
let activeSuper5RevealInterval: number | null = null;

let activeCelebrateCleanup: (() => void) | null = null;
let activeScratchClose: (() => void) | null = null;
let activeTerranovaClose: (() => void) | null = null;

function esc(str: string): string {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function clearSuper5RevealTimer(): void {
  if (activeSuper5RevealInterval !== null) {
    window.clearInterval(activeSuper5RevealInterval);
    activeSuper5RevealInterval = null;
  }
}

export function cleanupShopGambleTimers(): void {
  clearSuper5RevealTimer();
  activeTerranovaClose?.();
}

export function closeScratchCardModal(): void {
  activeScratchClose?.();
}

export function closeTerranovaModal(): void {
  activeTerranovaClose?.();
}

export function resetShopGambleUiState(): void {
  clearSuper5RevealTimer();
  activeScratchClose?.();
  activeTerranovaClose?.();
  if (activeCelebrateCleanup) {
    activeCelebrateCleanup();
    activeCelebrateCleanup = null;
  }
  selectedMaypoleQuality = 'standard';
  selectedTerranovaSlot = 'all';
  selectedSuper5Numbers = [];
  selectedSuper5TierCost = SUPER5_ENTRY_TIERS[0].cost;
  shopFeedback = null;
  gambleFeedback = null;
  activeSuper5Reveal = null;
}

function formatStatBonuses(stats?: EquipmentStatBonus): string[] {
  if (!stats) return [];
  const lines: string[] = [];
  if (typeof stats.maxHp === 'number' && stats.maxHp !== 0) {
    lines.push(`${stats.maxHp > 0 ? '+' : ''}${Math.round(stats.maxHp)} Max HP`);
  }
  if (typeof stats.armor === 'number' && stats.armor !== 0) {
    lines.push(`${stats.armor > 0 ? '+' : ''}${stats.armor} Armor`);
  }
  if (typeof stats.hpRegen === 'number' && stats.hpRegen !== 0) {
    lines.push(`${stats.hpRegen > 0 ? '+' : ''}${stats.hpRegen.toFixed(2).replace(/\.?0+$/, '')} HP/s Regen`);
  }
  if (typeof stats.damageMult === 'number' && stats.damageMult !== 0) {
    lines.push(`${stats.damageMult > 0 ? '+' : ''}${Math.round(stats.damageMult * 100)}% Damage`);
  }
  if (typeof stats.speed === 'number' && stats.speed !== 0) {
    lines.push(`${stats.speed > 0 ? '+' : ''}${Math.round(stats.speed * 100)}% Move Speed`);
  }
  if (typeof stats.critChance === 'number' && stats.critChance !== 0) {
    lines.push(`${stats.critChance > 0 ? '+' : ''}${Math.round(stats.critChance * 100)}% Crit Chance`);
  }
  if (typeof stats.critMult === 'number' && stats.critMult !== 0) {
    lines.push(`${stats.critMult > 0 ? '+' : ''}${Math.round(stats.critMult * 100)}% Crit Damage`);
  }
  if (typeof stats.cooldownMult === 'number' && stats.cooldownMult !== 0) {
    lines.push(`${stats.cooldownMult > 0 ? '+' : ''}${Math.round(stats.cooldownMult * 100)}% Cooldown`);
  }
  if (typeof stats.luck === 'number' && stats.luck !== 0) {
    lines.push(`${stats.luck > 0 ? '+' : ''}${Math.round(stats.luck * 100)}% Luck`);
  }
  if (typeof stats.pickupRadius === 'number' && stats.pickupRadius !== 0) {
    lines.push(`${stats.pickupRadius > 0 ? '+' : ''}${Math.round(stats.pickupRadius * 100)}% Pickup Radius`);
  }
  if (typeof stats.powerupFreq === 'number' && stats.powerupFreq !== 0) {
    lines.push(`${stats.powerupFreq > 0 ? '+' : ''}${Math.round(stats.powerupFreq * 100)}% Power-Up Freq`);
  }
  return lines;
}

function getScratchTierList(): ScratchTicketTierDef[] {
  const ordered: ScratchTicketTierDef[] = [];
  for (const id of LOTTERY_TIER_ORDER) {
    if (SCRATCH_TICKETS[id]) ordered.push(SCRATCH_TICKETS[id]);
  }
  for (const def of Object.values(SCRATCH_TICKETS)) {
    if (!ordered.some((d) => d.id === def.id)) ordered.push(def);
  }
  return ordered;
}

function renderStipendjuPillHtml(stipendju: number): string {
  return `
    <div class="pill-badge shop-stipendju-pill">
      <span>🎓 Stipendju:</span>
      <strong style="color:#ffd94a;font-variant-numeric:tabular-nums">${stipendju}</strong>
    </div>
  `;
}

function renderFeedbackHtml(notice: FeedbackNotice | null): string {
  if (!notice) return '';
  const border = notice.isError ? '#d94f45' : '#4cc9a7';
  const bg = notice.isError ? 'rgba(164, 71, 53, 0.25)' : 'rgba(50, 102, 90, 0.28)';
  const color = notice.isError ? '#ffd2cc' : '#b7fff0';
  return `
    <div class="shop-feedback-banner" style="padding:8px 12px;border-radius:10px;border:1px solid ${border};background:${bg};color:${color};font-size:12.5px;font-weight:700;margin-bottom:12px;">
      ${esc(notice.text)}
    </div>
  `;
}

function renderLotteryCardsGridHtml(engine: GameEngine, mode: 'shop' | 'gamble'): string {
  const cards = engine.saveData.scratchCards;
  return getScratchTierList()
    .map((tier) => {
      const rarityStyle = ITEM_RARITY_META[tier.rarity];
      const ownedCount = cards.filter((c) => !c.claimed && c.ticketId === tier.id).length;
      const canAfford = engine.saveData.stipendju >= tier.cost;
      const exclusiveNames = tier.exclusiveJackpotItems
        .map((id) => GEAR_CATALOG[id]?.name)
        .filter((n): n is string => Boolean(n));

      return `
        <div class="select-card lottery-tier-card" style="border-color:${esc(rarityStyle.borderColor)};background:linear-gradient(180deg, ${esc(rarityStyle.bgTint)}, rgba(15, 31, 49, 0.94));padding:0;overflow:hidden;cursor:default;">
          <div class="lottery-tier-banner" style="background:linear-gradient(135deg, ${esc(tier.themeColor)}, rgba(14,29,46,0.92));border-bottom:2px solid ${esc(tier.accentColor)};padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;">
              <img class="shop-icon-img" src="${esc(tier.icon)}" data-model-key="${esc(tier.id)}" alt="${esc(tier.name)}" style="border-color:${esc(tier.accentColor)}" />
              <div style="min-width:0;">
                <div class="card-title" style="color:#fff">${esc(tier.name)}</div>
                <div class="card-sub" style="color:${esc(tier.accentColor)}">${esc(tier.subtitle)}</div>
              </div>
            </div>
            <span class="card-tag" style="color:${esc(rarityStyle.color)};border:1px solid ${esc(rarityStyle.borderColor)};flex-shrink:0;">${esc(rarityStyle.label)}</span>
          </div>
          <div style="padding:12px;display:flex;flex-direction:column;gap:8px;flex:1;justify-content:space-between;">
            <div>
              <div class="card-desc">${esc(tier.description)}</div>
              <div class="lottery-jackpot-teaser" style="margin-top:8px;padding:7px 9px;border-radius:8px;background:rgba(223,175,57,0.12);border:1px solid rgba(223,175,57,0.35);font-size:11.5px;line-height:1.35;">
                <strong style="color:#ffd94a;">Jackpot: ${tier.jackpotPayout} 🎓</strong>
                ${
                  exclusiveNames.length > 0
                    ? `<div style="color:#f4e9d4;margin-top:2px;">Exclusive Gear: ${esc(exclusiveNames.join(', '))}</div>`
                    : ''
                }
              </div>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:4px;">
              <span style="font-size:12px;font-weight:700;color:#b6c7d9;">Owned: <strong style="color:#fff">${ownedCount}</strong></span>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button class="btn-gold shop-buy-ticket-btn" data-buy-ticket="${esc(tier.id)}" style="padding:7px 12px;font-size:12.5px;" ${canAfford ? '' : 'disabled'}>
                  Buy Ticket (${tier.cost} 🎓)
                </button>
                ${
                  mode === 'gamble'
                    ? `<button class="btn-secondary shop-buy-scratch-btn" data-buy-scratch="${esc(tier.id)}" style="padding:7px 10px;font-size:12px;" ${canAfford ? '' : 'disabled'}>Buy &amp; Scratch</button>`
                    : ''
                }
              </div>
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

export function renderShopTab(
  container: HTMLDivElement,
  engine: GameEngine,
  activeSubTab: ShopSubTab,
  onSubTabChange: (t: ShopSubTab) => void,
  onGoToGamble: (sub?: GambleSubTab) => void,
  onRerender: () => void
): void {
  const save = engine.saveData;
  const totalUnscratched = save.scratchCards.filter((c) => !c.claimed).length;

  let bodyHtml = '';

  if (activeSubTab === 'lottery') {
    bodyHtml = `
      <div class="shop-section-head" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
        <div>
          <div class="section-label" style="margin-bottom:2px;">Malta National ScratchiZ Kiosk</div>
          <div style="font-size:12.5px;color:#b6c7d9;">Pick up scratch cards or head over to Super 5 draws.</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn-primary" id="btn-shop-scratch-cards" style="padding:8px 14px;font-size:13px;">
            🎫 Scratch My Cards${totalUnscratched > 0 ? ` (${totalUnscratched})` : ''}
          </button>
          <button class="btn-secondary" id="btn-shop-go-super5" style="padding:8px 14px;font-size:13px;">
            🔵 Go to Super 5
          </button>
        </div>
      </div>
      <div class="grid-2 shop-lottery-grid">
        ${renderLotteryCardsGridHtml(engine, 'shop')}
      </div>
    `;
  } else if (activeSubTab === 'maypole') {
    const qMeta = QUALITY_META[selectedMaypoleQuality];
    const qualityButtonsHtml = QUALITY_ORDER.map((qId) => {
      const meta = QUALITY_META[qId];
      const active = selectedMaypoleQuality === qId;
      return `
        <button
          class="speed-pill-btn maypole-quality-btn ${active ? 'active' : ''}"
          data-maypole-quality="${qId}"
          style="padding:8px 12px;display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-width:140px;${active ? `border-color:${esc(meta.color)};box-shadow:0 0 0 1px ${esc(meta.color)};` : ''}"
        >
          <span style="font-size:13px;font-weight:800;color:${active ? '#191309' : esc(meta.color)};">${esc(meta.label)}</span>
          <span style="font-size:11px;opacity:0.9;">Cost ×${meta.costMult} • Buff ×${meta.buffMult}</span>
        </button>
      `;
    }).join('');

    const ingredientsHtml = Object.values(INGREDIENTS)
      .map((ing) => {
        const rarityStyle = ITEM_RARITY_META[ing.rarity];
        const unitCost = Math.round(ing.baseCost * qMeta.costMult);
        const tripleCost = unitCost * 3;
        const ownedQty = getInventoryQty(save, ing.id, selectedMaypoleQuality);
        const canBuy1 = save.stipendju >= unitCost;
        const canBuy3 = save.stipendju >= tripleCost;

        return `
          <div class="select-card maypole-card" style="border-color:${esc(rarityStyle.borderColor)};background:linear-gradient(180deg, ${esc(rarityStyle.bgTint)}, rgba(15, 31, 49, 0.94));cursor:default;justify-content:space-between;">
            <div>
              <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px;">
                <img class="shop-icon-img" src="${esc(ing.icon)}" data-model-key="${esc(getDetailedModelKey(ing.id, selectedMaypoleQuality) ?? ing.id)}" alt="${esc(ing.name)}" />
                <div style="flex:1;min-width:0;">
                  <div class="card-title-row">
                    <span class="card-title">${esc(ing.name)}</span>
                    <span class="card-tag" style="color:${esc(rarityStyle.color)};border:1px solid ${esc(rarityStyle.borderColor)};">${esc(rarityStyle.label)}</span>
                  </div>
                  <div class="card-sub">${esc(ing.malteseName)}</div>
                </div>
              </div>
              <div class="card-desc">${esc(ing.description)}</div>
            </div>
            <div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.1);display:flex;flex-direction:column;gap:6px;">
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;gap:6px;flex-wrap:wrap;">
                <span style="color:${esc(qMeta.color)};font-weight:700;">${esc(qMeta.label)} • Buff ×${qMeta.buffMult}</span>
                <span style="color:#d8e6f2;">Owned: <strong>${ownedQty}</strong></span>
              </div>
              <div style="display:flex;gap:6px;">
                <button class="btn-gold maypole-buy-btn" data-ing-id="${esc(ing.id)}" data-qty="1" style="flex:1;padding:7px 8px;font-size:12px;" ${canBuy1 ? '' : 'disabled'}>
                  Buy ×1 (${unitCost} 🎓)
                </button>
                <button class="btn-secondary maypole-buy-btn" data-ing-id="${esc(ing.id)}" data-qty="3" style="flex:1;padding:7px 8px;font-size:12px;" ${canBuy3 ? '' : 'disabled'}>
                  Buy ×3 (${tripleCost} 🎓)
                </button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    bodyHtml = `
      <div style="margin-bottom:12px;">
        <div class="section-label" style="margin-bottom:4px;">🥖 Maypole Bakery &amp; Grocer</div>
        <div style="font-size:12.5px;color:#b6c7d9;margin-bottom:10px;">
          Select ingredient freshness for stronger pre-run cooked dish buffs (${esc(qMeta.label)}: <strong>×${qMeta.buffMult}</strong> buff potency).
        </div>
        <div class="maypole-quality-bar" style="display:flex;gap:8px;flex-wrap:wrap;">
          ${qualityButtonsHtml}
        </div>
      </div>
      <div class="grid-3 maypole-grid">
        ${ingredientsHtml}
      </div>
    `;
  } else {
    const terranovaItems = Object.values(GEAR_CATALOG).filter((g) => g.source === 'terranova');
    const filteredItems =
      selectedTerranovaSlot === 'all'
        ? terranovaItems
        : terranovaItems.filter((g) => g.slot === selectedTerranovaSlot);

    const filterBtnsHtml = [
      `<button class="speed-pill-btn terranova-slot-btn ${selectedTerranovaSlot === 'all' ? 'active' : ''}" data-slot="all" style="padding:6px 12px;">All (${terranovaItems.length})</button>`,
      ...EQUIP_SLOTS.map((slot) => {
        const count = terranovaItems.filter((g) => g.slot === slot).length;
        const active = selectedTerranovaSlot === slot;
        return `<button class="speed-pill-btn terranova-slot-btn ${active ? 'active' : ''}" data-slot="${slot}" style="padding:6px 12px;">${esc(SLOT_LABELS[slot])} (${count})</button>`;
      }),
    ].join('');

    const gearCardsHtml = filteredItems
      .map((gear) => {
        const rarityStyle = ITEM_RARITY_META[gear.rarity];
        const isOwned = ownsGear(save, gear.id);
        const price = gear.shopPrice ?? 0;
        const canAfford = save.stipendju >= price;
        const isStatGear = gear.category === 'equipment';
        const statLines = formatStatBonuses(gear.stats);

        return `
          <div class="select-card terranova-card" data-inspect-gear="${esc(gear.id)}" style="border:1.5px solid ${esc(rarityStyle.borderColor)};background:linear-gradient(180deg, ${esc(rarityStyle.bgTint)}, rgba(15, 31, 49, 0.94));cursor:pointer;justify-content:space-between;">
            <div>
              <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
                <img class="shop-icon-img" src="${esc(gear.icon)}" data-model-key="${esc(gear.id)}" alt="${esc(gear.name)}" style="border-color:${esc(rarityStyle.borderColor)}" />
                <div style="flex:1;min-width:0;">
                  <div class="card-title-row">
                    <span class="card-title">${esc(gear.name)}</span>
                    <span class="card-tag" style="color:${esc(rarityStyle.color)};border:1px solid ${esc(rarityStyle.borderColor)};">${esc(rarityStyle.label)}</span>
                  </div>
                  <div class="card-sub">${esc(gear.malteseName)}</div>
                </div>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
                <span class="card-tag" style="background:${isStatGear ? 'rgba(52,214,196,0.2)' : 'rgba(245,198,68,0.18)'};color:${isStatGear ? '#8cfaf0' : '#ffe48d'};">
                  ${isStatGear ? 'Stat Gear' : 'Cosmetic'}
                </span>
                <span class="card-tag">${esc(SLOT_LABELS[gear.slot])}</span>
              </div>
              <div class="card-desc">${esc(gear.description)}</div>
              ${
                statLines.length > 0
                  ? `<div class="card-stat-preview" style="margin-top:8px;">${statLines.map((s) => esc(s)).join(' • ')}</div>`
                  : `<div style="margin-top:8px;font-size:11px;color:#b6c7d9;font-style:italic;">Pure Malta drip (visual cosmetic)</div>`
              }
            </div>
            <div style="margin-top:10px;display:flex;flex-direction:column;gap:6px;">
              <div style="font-size:10.5px;color:#8cfaf0;font-weight:700;text-align:right;opacity:0.85;">🔍 Tap card to inspect in 3D</div>
              <div style="display:flex;justify-content:flex-end;align-items:center;">
                ${
                  isOwned
                    ? `<span class="card-tag" style="padding:6px 12px;background:rgba(76,201,167,0.22);border:1px solid #4cc9a7;color:#9ff7ec;font-size:12px;">✓ Owned</span>`
                    : `<button class="btn-gold terranova-buy-btn" data-gear-id="${esc(gear.id)}" style="width:100%;padding:8px 12px;font-size:12.5px;" ${canAfford ? '' : 'disabled'}>Buy for ${price} 🎓</button>`
                }
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    bodyHtml = `
      <div style="margin-bottom:12px;">
        <div class="section-label" style="margin-bottom:4px;">👕 Terranova Malta Boutique</div>
        <div style="font-size:12.5px;color:#b6c7d9;margin-bottom:10px;">
          Unlock Stat Gear and Cosmetic drip for your student wardrobe.
        </div>
        <div class="terranova-filter-bar" style="display:flex;gap:6px;flex-wrap:wrap;">
          ${filterBtnsHtml}
        </div>
      </div>
      <div class="grid-3 terranova-grid">
        ${gearCardsHtml}
      </div>
    `;
  }

  container.innerHTML = `
    <div class="shop-gamble-wrap">
      <div class="shop-subtab-bar" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;padding-bottom:10px;border-bottom:1px solid rgba(255,255,255,0.12);">
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="tab-btn ${activeSubTab === 'maypole' ? 'active' : ''}" data-shop-sub="maypole">🥖 Maypole</button>
          <button class="tab-btn ${activeSubTab === 'terranova' ? 'active' : ''}" data-shop-sub="terranova">👕 Terranova</button>
          <button class="tab-btn ${activeSubTab === 'lottery' ? 'active' : ''}" data-shop-sub="lottery">🎟️ Lottery</button>
        </div>
        ${renderStipendjuPillHtml(save.stipendju)}
      </div>
      ${renderFeedbackHtml(shopFeedback)}
      ${bodyHtml}
    </div>
  `;

  container.querySelectorAll<HTMLButtonElement>('[data-shop-sub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.shopSub as ShopSubTab;
      if (!next || next === activeSubTab) return;
      engine.sound.playMenuClick();
      shopFeedback = null;
      onSubTabChange(next);
    });
  });

  container.querySelector('#btn-shop-scratch-cards')?.addEventListener('click', () => {
    engine.sound.playMenuClick();
    onGoToGamble('scratch');
  });

  container.querySelector('#btn-shop-go-super5')?.addEventListener('click', () => {
    engine.sound.playMenuClick();
    onGoToGamble('super5');
  });

  container.querySelectorAll<HTMLButtonElement>('[data-buy-ticket]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ticketId = btn.dataset.buyTicket ?? '';
      const res = buyScratchCard(engine.saveData, ticketId);
      if (res.ok && res.card) {
        engine.sound.playPickupEuro();
        const def = SCRATCH_TICKETS[ticketId];
        shopFeedback = {
          text: `Purchased ${def?.name ?? 'Scratch Card'}! Head to Super 5 → Scratch Cards to scratch it.`,
          isError: false,
        };
        engine.notifySaveMutated();
      } else {
        engine.sound.playMenuClick();
        shopFeedback = { text: res.reason ?? 'Could not purchase ticket.', isError: true };
        onRerender();
      }
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-maypole-quality]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = btn.dataset.maypoleQuality as IngredientQuality;
      if (!q || !QUALITY_META[q]) return;
      engine.sound.playMenuClick();
      selectedMaypoleQuality = q;
      onRerender();
    });
  });

  container.querySelectorAll<HTMLButtonElement>('.maypole-buy-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ingId = btn.dataset.ingId ?? '';
      const qty = Number(btn.dataset.qty ?? 1);
      const res = buyMaypoleIngredient(engine.saveData, ingId, selectedMaypoleQuality, qty);
      if (res.ok) {
        engine.sound.playPickupEuro();
        const ing = INGREDIENTS[ingId];
        const qLabel = QUALITY_META[selectedMaypoleQuality].label;
        shopFeedback = {
          text: `Bought ${qty}× ${ing?.name ?? ingId} (${qLabel}) for ${res.cost} 🎓!`,
          isError: false,
        };
        engine.notifySaveMutated();
      } else {
        engine.sound.playMenuClick();
        shopFeedback = { text: res.reason ?? 'Could not buy ingredient.', isError: true };
        onRerender();
      }
    });
  });

  container.querySelectorAll<HTMLButtonElement>('.terranova-slot-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const slot = (btn.dataset.slot ?? 'all') as 'all' | EquipSlot;
      engine.sound.playMenuClick();
      selectedTerranovaSlot = slot;
      onRerender();
    });
  });

  container.querySelectorAll<HTMLButtonElement>('.terranova-buy-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const gearId = btn.dataset.gearId ?? '';
      const res = buyTerranovaGear(engine.saveData, gearId);
      if (res.ok && res.gear) {
        engine.sound.playPickupEuro();
        shopFeedback = {
          text: `Unlocked ${res.gear.name} for ${res.cost} 🎓! Equip it in your Wardrobe.`,
          isError: false,
        };
        engine.notifySaveMutated();
      } else {
        engine.sound.playMenuClick();
        shopFeedback = { text: res.reason ?? 'Purchase failed.', isError: true };
        onRerender();
      }
    });
  });

  container.querySelectorAll<HTMLElement>('[data-inspect-gear]').forEach((card) => {
    card.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      const gearId = card.dataset.inspectGear ?? '';
      if (!gearId) return;
      engine.sound.playMenuClick();
      openTerranovaItemModal(gearId, engine, onRerender);
    });
  });

  hydrateDetailedModelImages(container);
}

export function openTerranovaItemModal(gearId: string, engine: GameEngine, onBought?: () => void): void {
  const gear = GEAR_CATALOG[gearId];
  if (!gear) return;

  activeTerranovaClose?.();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay ui-interactive';
  overlay.style.zIndex = '9990';

  const rarityStyle = ITEM_RARITY_META[gear.rarity];
  const isStatGear = gear.category === 'equipment';
  const statLines = formatStatBonuses(gear.stats);
  const price = gear.shopPrice ?? 0;

  const renderBuyFooterHtml = (): string => {
    const owned = ownsGear(engine.saveData, gear.id);
    if (owned) {
      return `<span class="card-tag" style="padding:8px 16px;background:rgba(76,201,167,0.22);border:1.5px solid #4cc9a7;color:#9ff7ec;font-size:13px;">✓ Owned in Wardrobe</span>`;
    }
    const canAfford = engine.saveData.stipendju >= price;
    return `<button class="btn-gold" id="btn-terranova-modal-buy" ${canAfford ? '' : 'disabled'} style="padding:9px 18px;font-size:13.5px;">Buy for ${price} 🎓${canAfford ? '' : ` (Need ${price - engine.saveData.stipendju} more)`}</button>`;
  };

  overlay.innerHTML = `
    <div class="modal-box" style="max-width:540px;border-color:${esc(rarityStyle.borderColor)};">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:12px;">
        <div>
          <div class="modal-title" style="font-size:20px;line-height:1.15;">${esc(gear.name)}</div>
          <div class="modal-sub" style="margin-top:3px;">${esc(gear.malteseName)} • <span style="color:${esc(rarityStyle.color)};font-weight:800;">${esc(rarityStyle.label)}</span> • ${esc(SLOT_LABELS[gear.slot])}</div>
        </div>
        <button class="icon-btn" id="btn-terranova-modal-close" aria-label="Close" style="padding:6px 10px;">✕</button>
      </div>

      <div id="terranova-3d-host" style="position:relative;width:100%;height:260px;border-radius:14px;overflow:hidden;border:1.5px solid rgba(255,255,255,0.16);background:radial-gradient(circle at 50% 35%, rgba(49,124,156,0.34), rgba(10,21,36,0.96));touch-action:none;cursor:grab;"></div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:6px;flex-wrap:wrap;">
        <span style="font-size:11px;color:#b6c7d9;">Drag to rotate 3D preview</span>
        <button type="button" class="btn-secondary" id="btn-terranova-stage-mode" style="padding:3px 9px;font-size:11px;display:${engine.saveData.useNewModels ? 'inline-flex' : 'none'};">👤 Preview on Student</button>
      </div>

      <div style="margin-top:12px;padding:10px 12px;border-radius:12px;background:rgba(12,26,44,0.85);border:1px solid rgba(255,255,255,0.12);">
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
          <span class="card-tag" style="background:${isStatGear ? 'rgba(52,214,196,0.2)' : 'rgba(245,198,68,0.18)'};color:${isStatGear ? '#8cfaf0' : '#ffe48d'};">
            ${isStatGear ? 'Stat Equipment' : 'Cosmetic Drip'}
          </span>
          <span class="card-tag">${esc(SLOT_LABELS[gear.slot])}</span>
          <span class="card-tag" id="terranova-modal-stipendju" style="color:#ffd94a;">Stipendju: ${engine.saveData.stipendju} 🎓</span>
        </div>
        <div class="card-desc" style="font-size:12.5px;line-height:1.45;">${esc(gear.description)}</div>
        ${
          statLines.length > 0
            ? `<div class="card-stat-preview" style="margin-top:8px;">${statLines.map((s) => esc(s)).join(' • ')}</div>`
            : `<div style="margin-top:8px;font-size:11.5px;color:#b6c7d9;font-style:italic;">Visual cosmetic item (Wear in Customise → Cosmetic Layer).</div>`
        }
      </div>

      <div class="modal-footer" style="margin-top:14px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <button class="btn-secondary" id="btn-terranova-modal-back">Close</button>
        <div id="terranova-modal-action">${renderBuyFooterHtml()}</div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  hydrateDetailedModelImages(overlay);

  const host = overlay.querySelector<HTMLDivElement>('#terranova-3d-host')!;
  const stageToggleBtn = overlay.querySelector<HTMLButtonElement>('#btn-terranova-stage-mode');
  let disposePreview: (() => void) | null = null;
  let cleaned = false;

  const baseCustom = getClassCustomisation(engine.saveData, engine.selectedClass);
  const previewCustom: ClassCustomisation = {
    ...baseCustom,
    statEquipment: {},
    cosmeticEquipment: { [gear.slot]: gear.id },
  };

  const mountStudentStage = (): (() => void) => {
    try {
      const w = Math.max(240, host.clientWidth || 460);
      const h = Math.max(200, host.clientHeight || 260);
      const scene = new THREE.Scene();

      const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 30);
      const framingBySlot: Record<EquipSlot, { pos: [number, number, number]; look: [number, number, number]; startYaw: number }> = {
        hat: { pos: [0, 1.56, 2.3], look: [0, 1.48, 0], startYaw: 0.35 },
        glasses: { pos: [0, 1.48, 2.1], look: [0, 1.42, 0], startYaw: 0.2 },
        jewelry: { pos: [0, 1.24, 2.2], look: [0, 1.15, 0], startYaw: 0.25 },
        outfit: { pos: [0, 1.05, 3.05], look: [0, 0.92, 0], startYaw: 0.4 },
        backpack: { pos: [0, 1.16, 2.65], look: [0, 1.02, 0], startYaw: Math.PI * 0.85 },
        footwear: { pos: [0, 0.46, 2.3], look: [0, 0.25, 0], startYaw: 0.45 },
      };
      const framing = framingBySlot[gear.slot];
      camera.position.set(...framing.pos);
      camera.lookAt(...framing.look);

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      host.appendChild(renderer.domElement);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';

      const hemi = new THREE.HemisphereLight(0xfff4df, 0x294462, 1.3);
      const key = new THREE.DirectionalLight(0xfff0cc, 1.55);
      key.position.set(2.4, 3.8, 3.2);
      const rim = new THREE.DirectionalLight(0x6ad6ff, 0.72);
      rim.position.set(-2.8, 2.4, -2.5);
      scene.add(hemi, key, rim);

      const pedestalGroup = new THREE.Group();
      const baseDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 1.08, 0.16, 28),
        new THREE.MeshStandardMaterial({ color: PALETTE.LIMESTONE, roughness: 0.75 })
      );
      baseDisc.position.y = -0.09;
      const trimRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.96, 0.035, 8, 32),
        new THREE.MeshStandardMaterial({ color: PALETTE.EURO_GOLD, roughness: 0.35, metalness: 0.65 })
      );
      trimRing.rotation.x = Math.PI / 2;
      pedestalGroup.add(baseDisc, trimRing);
      scene.add(pedestalGroup);

      const studentVisual = createStudentMesh(engine.selectedClass, previewCustom);
      if (studentVisual.aimIndicator) studentVisual.aimIndicator.visible = false;
      let yaw = framing.startYaw;
      studentVisual.bodyGroup.rotation.y = yaw;
      scene.add(studentVisual.root);

      let dragging = false;
      let lastX = 0;
      let idleTime = 0;
      let rafId = 0;
      let lastTs = performance.now();

      const onPtrDown = (e: PointerEvent): void => {
        dragging = true;
        idleTime = 0;
        lastX = e.clientX;
        host.style.cursor = 'grabbing';
        try {
          host.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      };
      const onPtrMove = (e: PointerEvent): void => {
        if (!dragging) return;
        const dx = e.clientX - lastX;
        lastX = e.clientX;
        yaw += dx * 0.015;
      };
      const onPtrUp = (): void => {
        dragging = false;
        host.style.cursor = 'grab';
      };

      host.addEventListener('pointerdown', onPtrDown);
      host.addEventListener('pointermove', onPtrMove);
      host.addEventListener('pointerup', onPtrUp);
      host.addEventListener('pointercancel', onPtrUp);

      const animate = (now: number): void => {
        if (cleaned) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;
        if (!dragging) {
          idleTime += dt;
          if (idleTime > 0.4) {
            yaw += dt * 0.85;
          }
        }
        studentVisual.bodyGroup.rotation.y = yaw;
        pedestalGroup.rotation.y += dt * 0.38;
        renderer.render(scene, camera);
        rafId = requestAnimationFrame(animate);
      };
      rafId = requestAnimationFrame(animate);

      return () => {
        cancelAnimationFrame(rafId);
        host.removeEventListener('pointerdown', onPtrDown);
        host.removeEventListener('pointermove', onPtrMove);
        host.removeEventListener('pointerup', onPtrUp);
        host.removeEventListener('pointercancel', onPtrUp);
        scene.remove(studentVisual.root);
        disposeCharacterVisual(studentVisual);
        disposeObject3D(pedestalGroup, true);
        renderer.dispose();
        try {
          renderer.forceContextLoss();
        } catch {
          // ignore
        }
        renderer.domElement.remove();
      };
    } catch {
      host.innerHTML = `<div style="height:100%;display:flex;align-items:center;justify-content:center;"><img src="${esc(gear.icon)}" alt="${esc(gear.name)}" style="width:96px;height:96px;border-radius:16px;border:2px solid ${esc(rarityStyle.borderColor)};object-fit:cover;" /></div>`;
      return () => undefined;
    }
  };

  let showDetailedStage = Boolean(engine.saveData.useNewModels && DetailedModelManager.getInstance().hasModel(gear.id));
  const mountActiveStage = (): void => {
    disposePreview?.();
    disposePreview = null;
    host.replaceChildren();
    if (showDetailedStage) {
      disposePreview = DetailedModelManager.getInstance().mountDetailedModelStage(host, gear.id);
    } else {
      disposePreview = mountStudentStage();
    }
    if (stageToggleBtn) {
      stageToggleBtn.textContent = showDetailedStage ? '👤 Preview on Student' : '✨ Detailed 3D Item';
    }
  };
  mountActiveStage();
  stageToggleBtn?.addEventListener('click', () => {
    engine.sound.playMenuClick();
    showDetailedStage = !showDetailedStage;
    mountActiveStage();
  });

  let dirty = false;

  const closeModal = (notifyRefresh = true): void => {
    if (cleaned) return;
    cleaned = true;
    window.removeEventListener('keydown', onModalKey, true);
    disposePreview?.();
    if (activeTerranovaClose === forceCloseModal) {
      activeTerranovaClose = null;
    }
    overlay.remove();
    if (notifyRefresh && dirty) {
      onBought?.();
    }
  };
  const forceCloseModal = (): void => closeModal(false);

  const onModalKey = (e: KeyboardEvent): void => {
    if (!overlay.isConnected) {
      closeModal(false);
      return;
    }
    if (e.key === 'Escape' || e.code === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      e.stopPropagation();
      engine.sound.playMenuClick();
      closeModal(true);
    }
  };

  activeTerranovaClose = forceCloseModal;
  window.addEventListener('keydown', onModalKey, true);

  const wireBuyButton = (): void => {
    overlay.querySelector<HTMLButtonElement>('#btn-terranova-modal-buy')?.addEventListener('click', () => {
      const res = buyTerranovaGear(engine.saveData, gear.id);
      if (res.ok && res.gear) {
        dirty = true;
        engine.sound.playPickupEuro();
        shopFeedback = {
          text: `Unlocked ${res.gear.name} for ${res.cost} 🎓! Equip it in your Wardrobe.`,
          isError: false,
        };
        engine.notifySaveMutated(true);
        const actionWrap = overlay.querySelector<HTMLDivElement>('#terranova-modal-action');
        if (actionWrap) {
          actionWrap.innerHTML = renderBuyFooterHtml();
        }
        const stipEl = overlay.querySelector<HTMLElement>('#terranova-modal-stipendju');
        if (stipEl) {
          stipEl.textContent = `Stipendju: ${engine.saveData.stipendju} 🎓`;
        }
        const pillVal = document.querySelector<HTMLElement>('#menu-euro-counter .bottom-left-euro-val');
        if (pillVal) {
          pillVal.textContent = `${engine.saveData.stipendju} 🎓`;
        }
        const shopPill = document.querySelector<HTMLElement>('.shop-stipendju-pill strong');
        if (shopPill) {
          shopPill.textContent = String(engine.saveData.stipendju);
        }
      } else {
        engine.sound.playMenuClick();
        const modalDesc = overlay.querySelector<HTMLElement>('#terranova-modal-stipendju');
        if (modalDesc) {
          modalDesc.textContent = res.reason ?? 'Purchase failed.';
          modalDesc.style.color = '#ff8b80';
        }
      }
    });
  };
  wireBuyButton();

  overlay.querySelector('#btn-terranova-modal-close')?.addEventListener('click', () => {
    engine.sound.playMenuClick();
    closeModal(true);
  });
  overlay.querySelector('#btn-terranova-modal-back')?.addEventListener('click', () => {
    engine.sound.playMenuClick();
    closeModal(true);
  });
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeModal(true);
  });
}

function renderSuper5BallsHtml(
  numbers: number[],
  highlightMatches?: Set<number>,
  revealedCount?: number
): string {
  return numbers
    .map((num, idx) => {
      const isVisible = revealedCount === undefined || idx < revealedCount;
      const isMatch = isVisible && Boolean(highlightMatches?.has(num));
      const bg = !isVisible
        ? 'rgba(20, 42, 68, 0.7)'
        : isMatch
          ? 'radial-gradient(circle at 32% 28%, #fff6c2 0%, #dfaf39 58%, #9b6b12 100%)'
          : 'radial-gradient(circle at 32% 28%, #6fd0ff 0%, #317c9c 55%, #16446b 100%)';
      const color = isVisible && isMatch ? '#1a1204' : '#ffffff';
      const border = !isVisible
        ? '1.5px dashed rgba(93, 184, 230, 0.45)'
        : isMatch
          ? '2px solid #fff3b0'
          : '1.5px solid #96dcff';
      const shadow = isMatch ? '0 0 14px rgba(223, 175, 57, 0.75)' : '0 3px 10px rgba(0,0,0,0.35)';

      return `
        <span
          class="super5-ball ${isMatch ? 'is-match' : ''} ${isVisible ? 'is-revealed' : 'is-hidden'}"
          data-super5-ball-idx="${idx}"
          style="display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:50%;background:${bg};color:${color};border:${border};box-shadow:${shadow};font-weight:900;font-size:13.5px;font-variant-numeric:tabular-nums;transition:transform 0.25s ease, box-shadow 0.25s ease;"
        >
          ${isVisible ? num : '?'}
        </span>
      `;
    })
    .join('');
}

function renderSuper5RevealStageHtml(reveal: Super5RevealState): string {
  const playerSet = new Set(reveal.playerNumbers);
  const drawnSet = new Set(reveal.drawnNumbers.slice(0, reveal.revealedCount));

  return `
    <div class="super5-reveal-stage" data-super5-reveal-id="${esc(reveal.entryId)}" style="margin-bottom:14px;padding:14px;border-radius:14px;background:linear-gradient(135deg, rgba(22, 68, 107, 0.92), rgba(13, 33, 56, 0.96));border:2px solid #5db8e6;box-shadow:0 12px 28px rgba(0,0,0,0.45);">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <div style="display:flex;align-items:center;gap:8px;">
          <img src="./icons/super5_emblem.png" alt="Super 5" style="width:28px;height:28px;border-radius:50%;object-fit:cover;border:1px solid #ffd94a;" />
          <strong style="color:#fff;font-size:15px;">Super 5 Official Draw Results</strong>
        </div>
        ${
          reveal.completed
            ? `<button class="btn-secondary" id="btn-super5-dismiss-reveal" style="padding:5px 10px;font-size:11.5px;">Dismiss</button>`
            : `<span class="card-tag super5-reveal-status" style="color:#8cfaf0;">Drawing balls (${reveal.revealedCount}/5)...</span>`
        }
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:12px;align-items:center;">
        <div>
          <div style="font-size:11px;font-weight:700;color:#b6c7d9;margin-bottom:6px;text-transform:uppercase;">Your Numbers</div>
          <div class="super5-reveal-player-balls" style="display:flex;gap:6px;flex-wrap:wrap;">
            ${renderSuper5BallsHtml(reveal.playerNumbers, drawnSet)}
          </div>
        </div>
        <div>
          <div style="font-size:11px;font-weight:700;color:#8cfaf0;margin-bottom:6px;text-transform:uppercase;">Drawn Balls</div>
          <div class="super5-reveal-drawn-balls" style="display:flex;gap:6px;flex-wrap:wrap;">
            ${renderSuper5BallsHtml(reveal.drawnNumbers, playerSet, reveal.revealedCount)}
          </div>
        </div>
      </div>
      <div class="super5-reveal-result" style="margin-top:12px;padding:9px 12px;border-radius:10px;background:rgba(10, 22, 36, 0.72);border:1px solid ${reveal.completed ? (reveal.won ? '#dfaf39' : 'rgba(255,255,255,0.16)') : 'rgba(93,184,230,0.35)'};font-size:13px;font-weight:700;color:${reveal.completed ? (reveal.won ? '#ffd94a' : '#d8e6f2') : '#8cfaf0'};">
        ${
          reveal.completed
            ? esc(reveal.rewardText)
            : 'Rolling lottery drum...'
        }
      </div>
    </div>
  `;
}

export function renderGambleTab(
  container: HTMLDivElement,
  engine: GameEngine,
  activeSubTab: GambleSubTab,
  onSubTabChange: (t: GambleSubTab) => void,
  onRerender: () => void
): void {
  const save = engine.saveData;
  const unscratched = save.scratchCards.filter((c) => !c.claimed);
  let bodyHtml = '';

  if (activeSubTab === 'scratch') {
    const ownedCardsHtml =
      unscratched.length === 0
        ? `
          <div style="padding:16px;border-radius:12px;background:rgba(15,31,49,0.75);border:1px dashed rgba(255,255,255,0.2);color:#b6c7d9;font-size:13px;text-align:center;">
            Your ticket pouch is empty. Grab a Malta ScratchiZ card below or win drops from beggars &amp; bosses!
          </div>
        `
        : `
          <div class="grid-3 gamble-scratch-grid">
            ${unscratched
              .map((card) => {
                const def = SCRATCH_TICKETS[card.ticketId];
                const rarityStyle = ITEM_RARITY_META[def?.rarity ?? 'common'];
                const themeColor = def?.themeColor ?? '#317C9C';
                const accentColor = def?.accentColor ?? '#DFAF39';
                const label = def?.name ?? card.ticketId;
                const sub = def?.subtitle ?? 'Scratch Card';
                return `
                  <button
                    class="select-card owned-scratch-card"
                    data-open-card="${esc(card.instanceId)}"
                    style="text-align:left;padding:0;overflow:hidden;border:1.5px solid ${esc(accentColor)};background:linear-gradient(155deg, ${esc(themeColor)}, rgba(14,29,46,0.95));"
                  >
                    <div style="padding:10px 12px;display:flex;align-items:center;gap:10px;border-bottom:1px solid rgba(255,255,255,0.14);">
                      <img class="shop-icon-img" src="${esc(def?.icon ?? './icons/scratch_card.png')}" data-model-key="${esc(card.ticketId)}" alt="${esc(label)}" style="border-color:${esc(accentColor)};" />
                      <div style="flex:1;min-width:0;">
                        <div class="card-title">${esc(label)}</div>
                        <div class="card-sub" style="color:${esc(accentColor)};">${esc(sub)}</div>
                      </div>
                      <span class="card-tag" style="color:${esc(rarityStyle.color)};border:1px solid ${esc(rarityStyle.borderColor)};">${esc(rarityStyle.label)}</span>
                    </div>
                    <div style="padding:10px 12px;display:flex;justify-content:space-between;align-items:center;gap:8px;width:100%;">
                      <span style="font-size:11.5px;color:#f4e9d4;">${card.pricePaid > 0 ? `Paid ${card.pricePaid} 🎓` : 'Run Drop'}</span>
                      <span class="btn-gold" style="padding:5px 10px;font-size:11.5px;border-radius:8px;">Scratch Now →</span>
                    </div>
                  </button>
                `;
              })
              .join('')}
          </div>
        `;

    bodyHtml = `
      <div style="margin-bottom:18px;">
        <div class="section-label" style="margin-bottom:8px;">🎫 Your Unscratched Cards (${unscratched.length})</div>
        ${ownedCardsHtml}
      </div>
      <div>
        <div class="section-label" style="margin-bottom:8px;">🏪 Buy Malta ScratchiZ Cards</div>
        <div class="grid-2 shop-lottery-grid">
          ${renderLotteryCardsGridHtml(engine, 'gamble')}
        </div>
      </div>
    `;
  } else {
    const selectedSet = new Set(selectedSuper5Numbers);
    const pickedSlotsHtml = Array.from({ length: 5 }, (_, idx) => {
      const val = selectedSuper5Numbers[idx];
      if (typeof val === 'number') {
        return `
          <button
            class="super5-ball is-selected"
            data-super5-unpick="${val}"
            title="Click to remove ${val}"
            style="display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:50%;background:radial-gradient(circle at 32% 28%, #6fd0ff 0%, #317c9c 55%, #16446b 100%);color:#fff;border:2px solid #96dcff;font-weight:900;font-size:14px;cursor:pointer;box-shadow:0 4px 12px rgba(49,124,156,0.5);"
          >
            ${val}
          </button>
        `;
      }
      return `
        <span
          class="super5-ball is-empty"
          style="display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:50%;background:rgba(14,29,46,0.75);color:#6e88a3;border:1.5px dashed rgba(93,184,230,0.45);font-weight:800;font-size:13px;"
        >
          —
        </span>
      `;
    }).join('');

    const numberGridHtml = Array.from({ length: 99 }, (_, i) => {
      const n = i + 1;
      const isPicked = selectedSet.has(n);
      return `
        <button
          class="super5-num-btn ${isPicked ? 'selected' : ''}"
          data-super5-num="${n}"
          style="padding:6px 2px;border-radius:8px;border:1px solid ${isPicked ? '#96dcff' : 'rgba(255,255,255,0.14)'};background:${isPicked ? 'linear-gradient(135deg, #317c9c, #16446b)' : 'rgba(15,31,49,0.82)'};color:${isPicked ? '#ffffff' : '#d8e6f2'};font-family:inherit;font-size:12px;font-weight:800;cursor:pointer;font-variant-numeric:tabular-nums;${isPicked ? 'box-shadow:0 0 8px rgba(93,184,230,0.6);' : ''}"
        >
          ${n}
        </button>
      `;
    }).join('');

    const tierButtonsHtml = SUPER5_ENTRY_TIERS.map((tier) => {
      const active = selectedSuper5TierCost === tier.cost;
      return `
        <button
          class="speed-pill-btn super5-tier-btn ${active ? 'active' : ''}"
          data-super5-tier="${tier.cost}"
          style="padding:8px 14px;display:flex;align-items:center;gap:10px;text-align:left;"
        >
          <img class="detailed-only-thumb" style="width:30px;height:30px;border-radius:6px;flex-shrink:0" data-model-key="${esc(tier.id)}" alt="" />
          <div style="display:flex;flex-direction:column;align-items:flex-start;gap:2px;">
            <span style="font-size:12.5px;font-weight:800;">${esc(tier.label)} — ${tier.cost} 🎓</span>
            <span style="font-size:10.5px;opacity:0.88;">${tier.rewardScale}× Payout Scale</span>
          </div>
        </button>
      `;
    }).join('');

    const canBuySuper5 =
      selectedSuper5Numbers.length === 5 && save.stipendju >= selectedSuper5TierCost;

    const pendingEntriesHtml =
      save.super5.entries.length === 0
        ? `<div style="padding:12px;border-radius:10px;background:rgba(15,31,49,0.68);border:1px dashed rgba(255,255,255,0.18);font-size:12.5px;color:#b6c7d9;">No pending Super 5 tickets. Pick 5 numbers above to enter the next draw!</div>`
        : save.super5.entries
            .map((entry: Super5Entry) => {
              const ready = isSuper5EntryReady(save, entry);
              const roundsLeft = Math.max(0, entry.eligibleAfterRunCount - save.totalRuns);
              const tierDef = SUPER5_ENTRY_TIERS.find((t) => t.cost === entry.cost);
              return `
                <div class="select-card super5-pending-card" style="cursor:default;flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;border-color:${ready ? '#dfaf39' : 'rgba(93,184,230,0.35)'};">
                  <div>
                    <div style="font-size:12px;font-weight:800;color:#8cfaf0;margin-bottom:6px;">
                      ${esc(tierDef?.label ?? 'Super 5')} (${entry.cost} 🎓)
                    </div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      ${renderSuper5BallsHtml(entry.numbers)}
                    </div>
                  </div>
                  <div style="display:flex;align-items:center;gap:8px;">
                    ${
                      ready
                        ? `<button class="btn-gold super5-see-results-btn" data-entry-id="${esc(entry.entryId)}" style="padding:8px 14px;font-size:13px;">🎲 See Results</button>`
                        : `<span style="font-size:12px;font-weight:700;color:#ffd94a;">Complete ${roundsLeft} more round(s) to unlock draw!</span>`
                    }
                  </div>
                </div>
              `;
            })
            .join('');

    const showSkipToggle = save.super5.drawsCompleted >= 1;
    const activeTier =
      SUPER5_ENTRY_TIERS.find((t) => t.cost === selectedSuper5TierCost) ?? SUPER5_ENTRY_TIERS[0];

    const historyHtml =
      save.super5.history.length === 0
        ? `<div style="font-size:12px;color:#b6c7d9;">No completed Super 5 draws yet.</div>`
        : save.super5.history
            .slice(0, 8)
            .map((h) => {
              const playerSet = new Set(h.numbers);
              const drawnSet = new Set(h.drawnNumbers ?? []);
              const matches = h.matches ?? 0;
              const payout = h.payoutStipendju ?? 0;
              const gear = h.prizeItemId ? GEAR_CATALOG[h.prizeItemId] : undefined;
              return `
                <div style="padding:10px 12px;border-radius:10px;background:rgba(15,31,49,0.78);border:1px solid ${matches >= 2 ? 'rgba(223,175,57,0.48)' : 'rgba(255,255,255,0.12)'};display:flex;flex-direction:column;gap:6px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;font-weight:700;">
                    <span style="color:${matches >= 2 ? '#ffd94a' : '#b6c7d9'};">
                      Matched ${matches}/5 • ${payout > 0 ? `+${payout} 🎓` : 'No Stipendju'}${gear ? ` • ${esc(gear.name)}` : ''}
                    </span>
                    <span style="color:#8cfaf0;font-size:11px;">Entry: ${h.cost} 🎓</span>
                  </div>
                  <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;font-size:11px;color:#b6c7d9;">
                    <span>Picked: ${h.numbers.map((n) => (drawnSet.has(n) ? `<strong style="color:#ffd94a">${n}</strong>` : `${n}`)).join(', ')}</span>
                    <span>•</span>
                    <span>Drawn: ${(h.drawnNumbers ?? []).map((n) => (playerSet.has(n) ? `<strong style="color:#ffd94a">${n}</strong>` : `${n}`)).join(', ')}</span>
                  </div>
                </div>
              `;
            })
            .join('');

    bodyHtml = `
      <div class="super5-panel">
        <div class="super5-header" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 14px;border-radius:14px;background:linear-gradient(135deg, rgba(22, 68, 107, 0.9), rgba(13, 33, 56, 0.95));border:1.5px solid #317c9c;margin-bottom:14px;">
          <div style="display:flex;align-items:center;gap:12px;">
            <img src="./icons/super5_emblem.png" alt="Super 5 Malta" style="width:48px;height:48px;border-radius:50%;object-fit:cover;border:2px solid #ffd94a;box-shadow:0 4px 12px rgba(0,0,0,0.4);" />
            <div>
              <div class="card-title" style="font-size:17px;color:#ffffff;">Malta Super 5 Draw</div>
              <div class="card-sub" style="color:#8cfaf0;">Pick 5 numbers (1–99). Complete 1 commute round to unlock each draw!</div>
            </div>
          </div>
          ${
            showSkipToggle
              ? `
                <label style="display:inline-flex;align-items:center;gap:7px;font-size:12.5px;font-weight:700;color:#f4e9d4;cursor:pointer;padding:6px 10px;border-radius:8px;background:rgba(10,22,36,0.65);border:1px solid rgba(255,255,255,0.16);">
                  <input type="checkbox" id="chk-super5-skip" ${save.super5.skipAnimation ? 'checked' : ''} />
                  Skip Draw Animation
                </label>
              `
              : ''
          }
        </div>

        ${activeSuper5Reveal ? renderSuper5RevealStageHtml(activeSuper5Reveal) : ''}

        <div class="super5-builder" style="padding:14px;border-radius:14px;background:rgba(15,31,49,0.88);border:1px solid rgba(93,184,230,0.3);margin-bottom:16px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
            <div class="super5-picked-tray" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span style="font-size:12px;font-weight:800;color:#8cfaf0;text-transform:uppercase;">Your 5 Balls:</span>
              ${pickedSlotsHtml}
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn-secondary" id="btn-super5-quickpick" style="padding:7px 12px;font-size:12.5px;">🎲 Quick Pick 5</button>
              <button class="btn-secondary" id="btn-super5-clear" style="padding:7px 10px;font-size:12.5px;" ${selectedSuper5Numbers.length === 0 ? 'disabled' : ''}>Clear</button>
            </div>
          </div>

          <div class="super5-number-grid" style="display:grid;grid-template-columns:repeat(auto-fill, minmax(36px, 1fr));gap:5px;margin-bottom:12px;">
            ${numberGridHtml}
          </div>

          <div class="super5-tier-row" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding-top:10px;border-top:1px solid rgba(255,255,255,0.12);">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              ${tierButtonsHtml}
            </div>
            <button class="btn-gold" id="btn-super5-buy" style="padding:10px 20px;font-size:14px;" ${canBuySuper5 ? '' : 'disabled'}>
              Buy Ticket (${selectedSuper5TierCost} 🎓)
            </button>
          </div>
        </div>

        <div style="margin-bottom:16px;">
          <div class="section-label" style="margin-bottom:8px;">🎟️ Pending Entries (${save.super5.entries.length})</div>
          <div class="super5-pending-list" style="display:flex;flex-direction:column;gap:8px;">
            ${pendingEntriesHtml}
          </div>
        </div>

        <div class="grid-2" style="align-items:start;">
          <div class="super5-payout-table" style="padding:12px;border-radius:12px;background:rgba(15,31,49,0.82);border:1px solid rgba(255,255,255,0.14);">
            <div class="section-label" style="margin-bottom:8px;">🏆 Super 5 Prize Tiers (${esc(activeTier.label)})</div>
            <table style="width:100%;border-collapse:collapse;font-size:12px;">
              <thead>
                <tr style="color:#8cfaf0;text-align:left;border-bottom:1px solid rgba(255,255,255,0.14);">
                  <th style="padding:5px 4px;">Matches</th>
                  <th style="padding:5px 4px;">Multiplier</th>
                  <th style="padding:5px 4px;">Payout</th>
                </tr>
              </thead>
              <tbody>
                <tr style="border-bottom:1px solid rgba(255,255,255,0.07);">
                  <td style="padding:6px 4px;font-weight:800;color:#ffd94a;">5 / 5 Balls</td>
                  <td style="padding:6px 4px;">45×</td>
                  <td style="padding:6px 4px;color:#ffd94a;font-weight:700;">${Math.round(activeTier.cost * 45)} 🎓 + Exclusive Gear</td>
                </tr>
                <tr style="border-bottom:1px solid rgba(255,255,255,0.07);">
                  <td style="padding:6px 4px;font-weight:800;color:#8cfaf0;">4 / 5 Balls</td>
                  <td style="padding:6px 4px;">14×</td>
                  <td style="padding:6px 4px;">${Math.round(activeTier.cost * 14)} 🎓 + 35% Gear Chance</td>
                </tr>
                <tr style="border-bottom:1px solid rgba(255,255,255,0.07);">
                  <td style="padding:6px 4px;font-weight:700;">3 / 5 Balls</td>
                  <td style="padding:6px 4px;">4.5×</td>
                  <td style="padding:6px 4px;">${Math.round(activeTier.cost * 4.5)} 🎓</td>
                </tr>
                <tr style="border-bottom:1px solid rgba(255,255,255,0.07);">
                  <td style="padding:6px 4px;font-weight:700;">2 / 5 Balls</td>
                  <td style="padding:6px 4px;">1.6×</td>
                  <td style="padding:6px 4px;">${Math.round(activeTier.cost * 1.6)} 🎓</td>
                </tr>
                <tr>
                  <td style="padding:6px 4px;color:#b6c7d9;">0–1 Balls</td>
                  <td style="padding:6px 4px;color:#b6c7d9;">—</td>
                  <td style="padding:6px 4px;color:#b6c7d9;">No Prize</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div style="padding:12px;border-radius:12px;background:rgba(15,31,49,0.82);border:1px solid rgba(255,255,255,0.14);">
            <div class="section-label" style="margin-bottom:8px;">📜 Previous Draw History</div>
            <div class="super5-history-list" style="display:flex;flex-direction:column;gap:8px;max-height:240px;overflow-y:auto;">
              ${historyHtml}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  container.innerHTML = `
    <div class="shop-gamble-wrap">
      <div class="shop-subtab-bar" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;padding-bottom:10px;border-bottom:1px solid rgba(255,255,255,0.12);">
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="tab-btn ${activeSubTab === 'scratch' ? 'active' : ''}" data-gamble-sub="scratch">🎫 Scratch Cards${unscratched.length > 0 ? ` (${unscratched.length})` : ''}</button>
          <button class="tab-btn ${activeSubTab === 'super5' ? 'active' : ''}" data-gamble-sub="super5">🔵 Super 5${save.super5.entries.length > 0 ? ` (${save.super5.entries.length})` : ''}</button>
        </div>
        ${renderStipendjuPillHtml(save.stipendju)}
      </div>
      ${renderFeedbackHtml(gambleFeedback)}
      ${bodyHtml}
    </div>
  `;

  container.querySelectorAll<HTMLButtonElement>('[data-gamble-sub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.gambleSub as GambleSubTab;
      if (!next || next === activeSubTab) return;
      engine.sound.playMenuClick();
      gambleFeedback = null;
      onSubTabChange(next);
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-open-card]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cardId = btn.dataset.openCard ?? '';
      if (!cardId) return;
      engine.sound.playMenuClick();
      openScratchCardModal(cardId, engine, onRerender);
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-buy-ticket]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ticketId = btn.dataset.buyTicket ?? '';
      const res = buyScratchCard(engine.saveData, ticketId);
      if (res.ok && res.card) {
        engine.sound.playPickupEuro();
        const def = SCRATCH_TICKETS[ticketId];
        gambleFeedback = {
          text: `Bought ${def?.name ?? 'Scratch Card'}! Click it above to scratch.`,
          isError: false,
        };
        engine.notifySaveMutated();
      } else {
        engine.sound.playMenuClick();
        gambleFeedback = { text: res.reason ?? 'Could not purchase ticket.', isError: true };
        onRerender();
      }
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-buy-scratch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ticketId = btn.dataset.buyScratch ?? '';
      const res = buyScratchCard(engine.saveData, ticketId);
      if (res.ok && res.card) {
        engine.sound.playPickupEuro();
        gambleFeedback = null;
        const newCardId = res.card.instanceId;
        engine.notifySaveMutated();
        openScratchCardModal(newCardId, engine, onRerender);
      } else {
        engine.sound.playMenuClick();
        gambleFeedback = { text: res.reason ?? 'Could not purchase ticket.', isError: true };
        onRerender();
      }
    });
  });

  // Super 5 listeners
  container.querySelectorAll<HTMLButtonElement>('[data-super5-num]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const n = Number(btn.dataset.super5Num);
      if (!Number.isInteger(n)) return;
      engine.sound.playMenuClick();
      const idx = selectedSuper5Numbers.indexOf(n);
      if (idx >= 0) {
        selectedSuper5Numbers.splice(idx, 1);
      } else if (selectedSuper5Numbers.length < 5) {
        selectedSuper5Numbers.push(n);
        selectedSuper5Numbers.sort((a, b) => a - b);
      } else {
        gambleFeedback = { text: 'You already picked 5 numbers — deselect one to swap.', isError: true };
      }
      onRerender();
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-super5-unpick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const n = Number(btn.dataset.super5Unpick);
      const idx = selectedSuper5Numbers.indexOf(n);
      if (idx >= 0) {
        engine.sound.playMenuClick();
        selectedSuper5Numbers.splice(idx, 1);
        onRerender();
      }
    });
  });

  container.querySelector('#btn-super5-quickpick')?.addEventListener('click', () => {
    engine.sound.playMenuClick();
    const picked = new Set<number>();
    while (picked.size < 5) {
      picked.add(1 + Math.floor(Math.random() * 99));
    }
    selectedSuper5Numbers = Array.from(picked).sort((a, b) => a - b);
    gambleFeedback = null;
    onRerender();
  });

  container.querySelector('#btn-super5-clear')?.addEventListener('click', () => {
    engine.sound.playMenuClick();
    selectedSuper5Numbers = [];
    onRerender();
  });

  container.querySelectorAll<HTMLButtonElement>('[data-super5-tier]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cost = Number(btn.dataset.super5Tier);
      if (!SUPER5_ENTRY_TIERS.some((t) => t.cost === cost)) return;
      engine.sound.playMenuClick();
      selectedSuper5TierCost = cost;
      onRerender();
    });
  });

  container.querySelector('#btn-super5-buy')?.addEventListener('click', () => {
    const res = buySuper5Entry(engine.saveData, selectedSuper5Numbers, selectedSuper5TierCost);
      if (res.ok && res.entry) {
        engine.sound.playPickupEuro();
        selectedSuper5Numbers = [];
        gambleFeedback = {
          text: 'Super 5 ticket entered! Complete 1 commute round to unlock the draw.',
          isError: false,
        };
        engine.notifySaveMutated();
      } else {
      engine.sound.playMenuClick();
      gambleFeedback = { text: res.reason ?? 'Could not buy Super 5 ticket.', isError: true };
      onRerender();
    }
  });

  const skipCheckbox = container.querySelector<HTMLInputElement>('#chk-super5-skip');
  skipCheckbox?.addEventListener('change', () => {
    engine.sound.playMenuClick();
    engine.saveData.super5.skipAnimation = skipCheckbox.checked;
    saveProgress(engine.saveData);
    engine.notifySaveMutated();
  });

  container.querySelector('#btn-super5-dismiss-reveal')?.addEventListener('click', () => {
    engine.sound.playMenuClick();
    clearSuper5RevealTimer();
    activeSuper5Reveal = null;
    onRerender();
  });

  container.querySelectorAll<HTMLButtonElement>('.super5-see-results-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const entryId = btn.dataset.entryId ?? '';
      const entry = engine.saveData.super5.entries.find((e) => e.entryId === entryId);
      if (!entry) return;

      const shouldSkipAnimation =
        engine.saveData.super5.drawsCompleted >= 1 && engine.saveData.super5.skipAnimation;

      const res = resolveSuper5Entry(engine.saveData, entry.entryId);
      if (!res.ok) {
        engine.sound.playMenuClick();
        gambleFeedback = { text: res.reason ?? 'Could not draw Super 5 ticket.', isError: true };
        onRerender();
        return;
      }

      clearSuper5RevealTimer();
      const won = res.matches >= 2;
      const winParts: string[] = [];
      if (res.stipendju > 0) winParts.push(`+${res.stipendju} Stipendju`);
      if (res.itemDef) winParts.push(res.itemDef.name);
      const celebrateLabel =
        winParts.length > 0
          ? `${winParts.join(' • ')} (${res.matches} Super 5 Matches)`
          : res.rewardText;

      activeSuper5Reveal = {
        entryId: entry.entryId,
        playerNumbers: [...entry.numbers],
        drawnNumbers: [...res.drawnNumbers],
        revealedCount: shouldSkipAnimation ? 5 : 0,
        matches: res.matches,
        stipendju: res.stipendju,
        itemDef: res.itemDef,
        rewardText: res.rewardText,
        won,
        completed: shouldSkipAnimation,
      };

      gambleFeedback = null;
      engine.notifySaveMutated();
      onRerender();

      if (shouldSkipAnimation) {
        if (won) {
          engine.sound.playLevelUp();
          showGamblingWinCelebrate(celebrateLabel);
        } else {
          engine.sound.playMenuClick();
        }
        return;
      }

      activeSuper5RevealInterval = window.setInterval(() => {
        if (!activeSuper5Reveal || activeSuper5Reveal.entryId !== entry.entryId) {
          clearSuper5RevealTimer();
          return;
        }
        activeSuper5Reveal.revealedCount = Math.min(5, activeSuper5Reveal.revealedCount + 1);
        const currentCount = activeSuper5Reveal.revealedCount;
        const justDrawn = activeSuper5Reveal.drawnNumbers[currentCount - 1];
        const isHit = activeSuper5Reveal.playerNumbers.includes(justDrawn);

        if (isHit) {
          engine.sound.playPickupEuro();
        } else {
          engine.sound.playMenuClick();
        }

        if (currentCount >= 5) {
          clearSuper5RevealTimer();
          activeSuper5Reveal.completed = true;
          const stageStillMounted = document.querySelector<HTMLElement>(
            `[data-super5-reveal-id="${entry.entryId}"]`
          );
          if (stageStillMounted) {
            onRerender();
            if (activeSuper5Reveal.won) {
              engine.sound.playLevelUp();
              showGamblingWinCelebrate(celebrateLabel);
            }
          }
        } else {
          const stageEl = document.querySelector<HTMLElement>(
            `[data-super5-reveal-id="${entry.entryId}"]`
          );
          if (stageEl) {
            const playerSet = new Set(activeSuper5Reveal.playerNumbers);
            const drawnSet = new Set(activeSuper5Reveal.drawnNumbers.slice(0, currentCount));
            const playerTray = stageEl.querySelector<HTMLElement>('.super5-reveal-player-balls');
            const drawnTray = stageEl.querySelector<HTMLElement>('.super5-reveal-drawn-balls');
            if (playerTray) {
              playerTray.innerHTML = renderSuper5BallsHtml(
                activeSuper5Reveal.playerNumbers,
                drawnSet
              );
            }
            if (drawnTray) {
              drawnTray.innerHTML = renderSuper5BallsHtml(
                activeSuper5Reveal.drawnNumbers,
                playerSet,
                currentCount
              );
            }
            const statusTag = stageEl.querySelector<HTMLElement>('.super5-reveal-status');
            if (statusTag) {
              statusTag.textContent = `Drawing balls (${currentCount}/5)...`;
            }
          } else {
            // Left Super 5 view mid-animation: complete reveal silently instead of hijacking active screen
            clearSuper5RevealTimer();
            activeSuper5Reveal.revealedCount = 5;
            activeSuper5Reveal.completed = true;
          }
        }
      }, 550);
    });
  });

  hydrateDetailedModelImages(container);
}

function paintScratchFoil(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  def: ScratchTicketTierDef
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#E8CE82');
  grad.addColorStop(0.28, '#F4E9D4');
  grad.addColorStop(0.55, '#DFAF39');
  grad.addColorStop(0.82, '#F2DC9B');
  grad.addColorStop(1, '#C59225');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Diagonal metallic sheen bands
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 10;
  for (let x = -height; x < width + height; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + height, height);
    ctx.stroke();
  }

  // Subtle dashed tile dividers so player knows where the 6 tiles sit
  ctx.strokeStyle = 'rgba(123, 84, 22, 0.35)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  for (let col = 1; col < 3; col++) {
    const x = Math.round((width / 3) * col);
    ctx.beginPath();
    ctx.moveTo(x, 10);
    ctx.lineTo(x, height - 10);
    ctx.stroke();
  }
  const midY = Math.round(height / 2);
  ctx.beginPath();
  ctx.moveTo(10, midY);
  ctx.lineTo(width - 10, midY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Outer foil frame & embossed title
  ctx.strokeStyle = def.themeColor;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, width - 8, height - 8);

  ctx.fillStyle = 'rgba(38, 43, 53, 0.78)';
  ctx.font = '800 20px "Outfit", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SCRATCH HERE • ĦOKK HAWN', width / 2, height / 2 - 10);

  ctx.fillStyle = 'rgba(38, 43, 53, 0.62)';
  ctx.font = '700 13px "Outfit", "Segoe UI", sans-serif';
  ctx.fillText('Swipe across all 6 tiles to reveal', width / 2, height / 2 + 16);

  ctx.restore();
}

export function openScratchCardModal(
  cardId: string,
  engine: GameEngine,
  onDone: () => void
): void {
  const card: ScratchCardInstance | undefined = engine.saveData.scratchCards.find(
    (c) => c.instanceId === cardId
  );
  if (!card) return;

  const def = SCRATCH_TICKETS[card.ticketId];
  if (!def) return;

  const oddsTable = getTicketOddsTable(card.ticketId);
  const rarityStyle = ITEM_RARITY_META[def.rarity];

  activeScratchClose?.();
  document.querySelectorAll('.scratch-modal-overlay').forEach((el) => el.remove());

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay scratch-modal-overlay ui-interactive';
  overlay.style.zIndex = '90';

  const alreadyRevealed = card.claimed;

  const tilesHtml = card.tiles
    .map((tile, idx) => {
      const matchedCls = alreadyRevealed && tile.matched ? 'is-matched' : '';
      return `
        <div
          class="scratch-tile ${matchedCls}"
          data-tile-idx="${idx}"
          style="position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:10px 6px;border-radius:10px;background:rgba(12, 26, 44, 0.92);border:1.5px solid ${alreadyRevealed && tile.matched ? '#ffd94a' : 'rgba(255,255,255,0.16)'};text-align:center;min-height:112px;transition:border-color 0.25s, box-shadow 0.25s;"
        >
          <img src="${esc(tile.icon)}" alt="${esc(tile.label)}" style="width:42px;height:42px;border-radius:8px;object-fit:cover;border:1px solid rgba(255,255,255,0.22);" />
          <div style="font-size:11.5px;font-weight:800;color:#ffffff;line-height:1.15;">${esc(tile.label)}</div>
          <div style="font-size:11px;font-weight:800;color:#ffd94a;">${tile.value} 🎓</div>
        </div>
      `;
    })
    .join('');

  const oddsRowsHtml = oddsTable
    ? oddsTable.rows
        .map(
          (row) => `
          <tr style="border-bottom:1px solid rgba(255,255,255,0.08);">
            <td style="padding:7px 6px;font-weight:800;color:${row.outcome === 'jackpot' ? '#ffd94a' : row.outcome === 'profit' ? '#4cc9a7' : row.outcome === 'breakeven' ? '#8cfaf0' : '#b6c7d9'};">${esc(row.label)}</td>
            <td style="padding:7px 6px;font-weight:700;font-variant-numeric:tabular-nums;">${row.probabilityPct}%</td>
            <td style="padding:7px 6px;color:#f4e9d4;">${esc(row.payoutDesc)}</td>
          </tr>
        `
        )
        .join('')
    : '';

  const exclusiveItemsHtml =
    oddsTable && oddsTable.exclusiveItems.length > 0
      ? `
        <div style="margin-top:10px;">
          <div style="font-size:11px;font-weight:800;color:#ffd94a;text-transform:uppercase;margin-bottom:6px;">Jackpot Exclusive Gear Pool</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${oddsTable.exclusiveItems
              .map((g) => {
                const r = ITEM_RARITY_META[g.rarity];
                return `
                  <div style="display:inline-flex;align-items:center;gap:6px;padding:5px 8px;border-radius:8px;background:rgba(255,255,255,0.06);border:1px solid ${esc(r.borderColor)};font-size:11.5px;">
                    <img src="${esc(g.icon)}" alt="${esc(g.name)}" style="width:20px;height:20px;border-radius:4px;object-fit:cover;" />
                    <span style="color:${esc(r.color)};font-weight:700;">${esc(g.name)}</span>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `
      : '';

  overlay.innerHTML = `
    <div class="modal-box scratch-modal-box" style="max-width:620px;border-color:${esc(def.accentColor)};">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
        <div style="display:flex;align-items:center;gap:10px;">
          <img class="shop-icon-img" src="${esc(def.icon)}" data-model-key="${esc(def.id)}" alt="${esc(def.name)}" style="border-color:${esc(def.accentColor)};" />
          <div>
            <div class="modal-title" style="font-size:21px;line-height:1.15;">${esc(def.name)}</div>
            <div class="modal-sub" style="font-size:12.5px;margin-top:2px;">${esc(def.subtitle)} • <span style="color:${esc(rarityStyle.color)};">${esc(rarityStyle.label)}</span></div>
          </div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <button class="btn-secondary" id="btn-scratch-flip" aria-pressed="false" style="padding:7px 12px;font-size:12.5px;">🔄 Flip Ticket (Odds)</button>
          <button class="icon-btn" id="btn-scratch-close-x" aria-label="Close" style="padding:6px 10px;">✕</button>
        </div>
      </div>

      <div class="scratch-flip-stage" style="perspective:1100px;width:100%;">
        <div class="scratch-flip-inner" id="scratch-flip-inner" style="position:relative;width:100%;transform-style:preserve-3d;transition:transform 0.52s cubic-bezier(0.22, 1, 0.36, 1);">
          <!-- FRONT FACE -->
          <div class="scratch-face scratch-face-front" style="backface-visibility:hidden;-webkit-backface-visibility:hidden;transform:rotateY(0deg) translateZ(1px);border-radius:14px;padding:12px;background:linear-gradient(155deg, ${esc(def.themeColor)}, rgba(14,29,46,0.96));border:2px solid ${esc(def.accentColor)};">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
              <span style="font-size:12px;font-weight:800;color:#f4e9d4;">Match 3 identical symbols to win!</span>
              <span style="font-size:12px;font-weight:800;color:${esc(def.accentColor)};">Jackpot: ${def.jackpotPayout} 🎓</span>
            </div>

            <div class="scratch-play-area" style="position:relative;border-radius:12px;overflow:hidden;background:rgba(9,19,32,0.85);padding:6px;">
              <div class="scratch-tiles-grid" style="position:relative;z-index:1;display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));gap:8px;">
                ${tilesHtml}
              </div>
              <canvas
                class="scratch-foil-canvas"
                id="scratch-foil-canvas"
                width="540"
                height="270"
                style="position:absolute;inset:0;z-index:2;width:100%;height:100%;background:transparent;touch-action:none;cursor:crosshair;border-radius:12px;${alreadyRevealed ? 'display:none;' : ''}"
              ></canvas>
            </div>

            <div class="scratch-progress-wrap" style="margin-top:10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div id="scratch-progress-text" style="font-size:12px;font-weight:700;color:#f4e9d4;">
                ${alreadyRevealed ? '100% Revealed' : 'Cleared: 0% (Need 75% overall & all 6 tiles scratched)'}
              </div>
              <div class="scratch-tile-indicators" id="scratch-tile-indicators" style="display:flex;gap:4px;">
                ${Array.from({ length: 6 }, (_, i) => `<span data-tile-dot="${i}" style="width:18px;height:18px;border-radius:5px;display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;background:${alreadyRevealed ? '#4cc9a7' : 'rgba(255,255,255,0.14)'};color:${alreadyRevealed ? '#0e1d2e' : '#d8e6f2'};border:1px solid rgba(255,255,255,0.2);">${i + 1}</span>`).join('')}
              </div>
            </div>
          </div>

          <!-- BACK FACE (ODDS & JACKPOT TABLE) -->
          <div class="scratch-face scratch-face-back" style="position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;transform:rotateY(180deg) translateZ(1px);visibility:hidden;pointer-events:none;border-radius:14px;padding:14px;background:rgba(12,26,44,0.98);border:2px solid ${esc(def.accentColor)};display:flex;flex-direction:column;justify-content:space-between;overflow-y:auto;">
            <div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <strong style="font-size:15px;color:#ffd94a;">Official Malta ScratchiZ Odds</strong>
                <span style="font-size:12px;color:#b6c7d9;">Ticket Price: ${def.cost} 🎓</span>
              </div>
              <table class="scratch-odds-table" style="width:100%;border-collapse:collapse;font-size:12.5px;">
                <thead>
                  <tr style="color:#8cfaf0;text-align:left;border-bottom:1px solid rgba(255,255,255,0.16);">
                    <th style="padding:6px;">Tier</th>
                    <th style="padding:6px;">Odds</th>
                    <th style="padding:6px;">Payout</th>
                  </tr>
                </thead>
                <tbody>
                  ${oddsRowsHtml}
                </tbody>
              </table>
              ${exclusiveItemsHtml}
            </div>
            <div style="display:flex;justify-content:flex-end;margin-top:10px;">
              <button class="btn-secondary" id="btn-scratch-flip-back" style="padding:6px 12px;font-size:12px;">← Back to Scratch</button>
            </div>
          </div>
        </div>
      </div>

      <div id="scratch-result-banner" style="display:${alreadyRevealed ? 'block' : 'none'};margin-top:12px;padding:12px 14px;border-radius:12px;background:rgba(15,31,49,0.9);border:1.5px solid rgba(255,255,255,0.18);text-align:center;">
        ${
          alreadyRevealed
            ? `<div style="font-weight:800;color:#ffd94a;">This card has already been claimed (${card.prizeStipendju} 🎓).</div>`
            : ''
        }
      </div>

      <div class="modal-footer" style="margin-top:14px;">
        <button class="btn-secondary" id="btn-scratch-done">${alreadyRevealed ? 'Done' : 'Keep for Later'}</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  hydrateDetailedModelImages(overlay);

  const flipInner = overlay.querySelector<HTMLDivElement>('#scratch-flip-inner')!;
  const frontFace = overlay.querySelector<HTMLDivElement>('.scratch-face-front')!;
  const backFace = overlay.querySelector<HTMLDivElement>('.scratch-face-back')!;
  const flipBtn = overlay.querySelector<HTMLButtonElement>('#btn-scratch-flip')!;
  const flipBackBtn = overlay.querySelector<HTMLButtonElement>('#btn-scratch-flip-back');
  const canvas = overlay.querySelector<HTMLCanvasElement>('#scratch-foil-canvas')!;
  const progressTextEl = overlay.querySelector<HTMLDivElement>('#scratch-progress-text')!;
  const resultBannerEl = overlay.querySelector<HTMLDivElement>('#scratch-result-banner')!;
  const doneBtn = overlay.querySelector<HTMLButtonElement>('#btn-scratch-done')!;
  const closeXBtn = overlay.querySelector<HTMLButtonElement>('#btn-scratch-close-x')!;

  let isFlipped = false;
  let flipTimer: number | null = null;
  let isRevealed = alreadyRevealed;
  let isDrawing = false;
  let lastPoint: { x: number; y: number } | null = null;
  let lastCheckTime = 0;

  const tileEls = Array.from(overlay.querySelectorAll<HTMLElement>('[data-tile-idx]'));
  const dotEls = Array.from(overlay.querySelectorAll<HTMLElement>('[data-tile-dot]'));

  const closeModal = (notifyDone = true): void => {
    if (flipTimer !== null) {
      window.clearTimeout(flipTimer);
      flipTimer = null;
    }
    window.removeEventListener('keydown', onScratchKeyDown, true);
    if (activeScratchClose === forceCloseModal) {
      activeScratchClose = null;
    }
    overlay.remove();
    if (notifyDone) onDone();
  };
  const forceCloseModal = (): void => closeModal(false);
  const onScratchKeyDown = (e: KeyboardEvent): void => {
    if (!overlay.isConnected) {
      window.removeEventListener('keydown', onScratchKeyDown, true);
      return;
    }
    if (e.key === 'Escape' || e.code === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      e.stopPropagation();
      engine.sound.playMenuClick();
      closeModal(true);
      return;
    }
    if (['Enter', 'NumpadEnter', 'Space', 'KeyP'].includes(e.code)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      e.stopPropagation();
    }
  };
  activeScratchClose = forceCloseModal;
  window.addEventListener('keydown', onScratchKeyDown, true);

  const toggleFlip = (): void => {
    engine.sound.playMenuClick();
    isFlipped = !isFlipped;
    flipInner.classList.toggle('is-flipped', isFlipped);
    flipInner.style.transform = isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)';
    flipBtn.setAttribute('aria-pressed', String(isFlipped));
    flipBtn.textContent = isFlipped ? '🎫 Front of Ticket' : '🔄 Flip Ticket (Odds)';
    if (!isRevealed) {
      canvas.style.pointerEvents = isFlipped ? 'none' : 'auto';
    }
    if (flipTimer !== null) {
      window.clearTimeout(flipTimer);
    }
    // Swap visibility cleanly at the 90deg edge-on midpoint so the canvas/front never bleeds mirrored onto the odds back face
    flipTimer = window.setTimeout(() => {
      flipTimer = null;
      if (isFlipped) {
        frontFace.style.visibility = 'hidden';
        frontFace.style.pointerEvents = 'none';
        canvas.style.visibility = 'hidden';
        backFace.style.visibility = 'visible';
        backFace.style.pointerEvents = 'auto';
      } else {
        backFace.style.visibility = 'hidden';
        backFace.style.pointerEvents = 'none';
        frontFace.style.visibility = 'visible';
        frontFace.style.pointerEvents = 'auto';
        canvas.style.visibility = isRevealed ? 'hidden' : 'visible';
      }
    }, 250);
  };

  flipBtn.addEventListener('click', toggleFlip);
  flipBackBtn?.addEventListener('click', toggleFlip);
  closeXBtn.addEventListener('click', () => {
    engine.sound.playMenuClick();
    closeModal();
  });
  doneBtn.addEventListener('click', () => {
    engine.sound.playMenuClick();
    closeModal();
  });
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay && isRevealed) {
      closeModal();
    }
  });

  if (alreadyRevealed) {
    return;
  }

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  paintScratchFoil(ctx, canvas.width, canvas.height, def);

  // Compute tile bounding boxes in canvas pixel coordinates (with clean 3x2 fallback)
  let cachedTileBoxes: Array<{ x0: number; y0: number; x1: number; y1: number }> | null = null;
  const computeTileBoxes = (): Array<{ x0: number; y0: number; x1: number; y1: number }> => {
    if (cachedTileBoxes) return cachedTileBoxes;
    const cRect = canvas.getBoundingClientRect();
    if (!isFlipped && cRect.width > 20 && cRect.height > 20 && tileEls.length === 6) {
      const boxes = tileEls.map((el) => {
        const r = el.getBoundingClientRect();
        return {
          x0: Math.max(0, ((r.left - cRect.left) / cRect.width) * canvas.width),
          y0: Math.max(0, ((r.top - cRect.top) / cRect.height) * canvas.height),
          x1: Math.min(canvas.width, ((r.right - cRect.left) / cRect.width) * canvas.width),
          y1: Math.min(canvas.height, ((r.bottom - cRect.top) / cRect.height) * canvas.height),
        };
      });
      if (boxes.every((b) => b.x1 - b.x0 > 10 && b.y1 - b.y0 > 10)) {
        cachedTileBoxes = boxes;
        return boxes;
      }
    }
    const colW = canvas.width / 3;
    const rowH = canvas.height / 2;
    return Array.from({ length: 6 }, (_, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      return {
        x0: col * colW,
        y0: row * rowH,
        x1: (col + 1) * colW,
        y1: (row + 1) * rowH,
      };
    });
  };

  requestAnimationFrame(() => {
    computeTileBoxes();
  });

  const getCanvasPoint = (e: PointerEvent): { x: number; y: number } => {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    return {
      x: ((e.clientX - rect.left) / w) * canvas.width,
      y: ((e.clientY - rect.top) / h) * canvas.height,
    };
  };

  const revealCardOutcome = (): void => {
    if (isRevealed) return;
    isRevealed = true;
    isDrawing = false;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    canvas.style.pointerEvents = 'none';
    canvas.style.opacity = '0';

    tileEls.forEach((el, idx) => {
      if (card.tiles[idx]?.matched) {
        el.classList.add('is-matched');
        el.style.borderColor = '#ffd94a';
        el.style.boxShadow = '0 0 18px rgba(223, 175, 57, 0.65)';
        el.style.background = 'linear-gradient(180deg, rgba(140, 102, 16, 0.52), rgba(20, 32, 48, 0.95))';
      }
    });
    dotEls.forEach((dot) => {
      dot.style.background = '#4cc9a7';
      dot.style.color = '#0e1d2e';
    });
    progressTextEl.textContent = '100% Revealed!';

    const res = claimScratchCard(engine.saveData, card.instanceId);
    engine.notifySaveMutated(true);
    const euroCounterStrong = document.querySelector<HTMLElement>('#menu-euro-counter strong');
    if (euroCounterStrong) {
      euroCounterStrong.textContent = String(engine.saveData.stipendju);
    }

    doneBtn.className = 'btn-gold';
    doneBtn.textContent = 'Done';

    resultBannerEl.style.display = 'block';
    if (res.won) {
      resultBannerEl.style.borderColor = '#dfaf39';
      resultBannerEl.style.background = 'rgba(50, 102, 90, 0.36)';
      resultBannerEl.innerHTML = `
        <div style="font-size:17px;font-weight:900;color:#ffd94a;margin-bottom:4px;">
          ${res.outcomeKind === 'jackpot' ? '🎉 JACKPOT WINNER!' : '✨ WINNER!'}
        </div>
        <div style="font-size:13.5px;font-weight:700;color:#ffffff;">${esc(res.rewardText)}</div>
        ${
          res.itemDef
            ? `
              <div style="margin-top:8px;display:inline-flex;align-items:center;gap:8px;padding:6px 12px;border-radius:10px;background:rgba(14,29,46,0.85);border:1px solid ${esc(ITEM_RARITY_META[res.itemDef.rarity].borderColor)};">
                <img src="${esc(res.itemDef.icon)}" alt="${esc(res.itemDef.name)}" style="width:26px;height:26px;border-radius:6px;object-fit:cover;" />
                <span style="font-size:12.5px;font-weight:800;color:${esc(ITEM_RARITY_META[res.itemDef.rarity].color)};">${esc(res.itemDef.name)} Unlocked!</span>
              </div>
            `
            : ''
        }
      `;
      engine.sound.playLevelUp();
      showGamblingWinCelebrate(res.rewardText);
    } else {
      resultBannerEl.style.borderColor = 'rgba(255,255,255,0.22)';
      resultBannerEl.style.background = 'rgba(15, 31, 49, 0.88)';
      resultBannerEl.innerHTML = `
        <div style="font-size:15px;font-weight:800;color:#d8e6f2;">No 3-of-a-Kind Match</div>
        <div style="font-size:12.5px;color:#b6c7d9;margin-top:3px;">${esc(res.rewardText)}</div>
      `;
      engine.sound.playMenuClick();
    }
  };

  const evaluateScratchProgress = (force = false): void => {
    if (isRevealed) return;
    const now = performance.now();
    if (!force && now - lastCheckTime < 75) return;
    lastCheckTime = now;

    const w = canvas.width;
    const h = canvas.height;
    const data = ctx.getImageData(0, 0, w, h).data;
    const tileBoxes = computeTileBoxes();

    const step = 2;
    let totalSamples = 0;
    let clearedSamples = 0;
    const tileTotals = [0, 0, 0, 0, 0, 0];
    const tileCleared = [0, 0, 0, 0, 0, 0];

    for (let y = 0; y < h; y += step) {
      const rowOffset = y * w;
      for (let x = 0; x < w; x += step) {
        const alpha = data[(rowOffset + x) * 4 + 3];
        const cleared = alpha < 128;
        totalSamples++;
        if (cleared) clearedSamples++;

        for (let i = 0; i < 6; i++) {
          const b = tileBoxes[i];
          if (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) {
            tileTotals[i]++;
            if (cleared) tileCleared[i]++;
            break;
          }
        }
      }
    }

    const overallPct = totalSamples > 0 ? clearedSamples / totalSamples : 0;
    const tilePcts = tileTotals.map((t, i) => (t > 0 ? tileCleared[i] / t : 0));
    const missingTiles: number[] = [];

    for (let i = 0; i < 6; i++) {
      const ok = tilePcts[i] >= 0.12;
      if (!ok) missingTiles.push(i + 1);
      const dot = dotEls[i];
      if (dot) {
        dot.style.background = ok ? '#4cc9a7' : 'rgba(255,255,255,0.14)';
        dot.style.color = ok ? '#0e1d2e' : '#d8e6f2';
      }
    }

    const overallRounded = Math.min(100, Math.round(overallPct * 100));
    if (overallPct >= 0.75 && missingTiles.length > 0) {
      progressTextEl.textContent = `Cleared ${overallRounded}% — scratch tile(s): #${missingTiles.join(', #')}`;
    } else {
      progressTextEl.textContent = `Cleared: ${overallRounded}% / 75% (${6 - missingTiles.length}/6 tiles scratched)`;
    }

    if (overallPct >= 0.75 && missingTiles.length === 0) {
      revealCardOutcome();
    }
  };

  const eraseAt = (pt: { x: number; y: number }): void => {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000000';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 44;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (lastPoint) {
      ctx.beginPath();
      ctx.moveTo(lastPoint.x, lastPoint.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    lastPoint = pt;
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (isRevealed || isFlipped) return;
    e.preventDefault();
    isDrawing = true;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }
    lastPoint = null;
    eraseAt(getCanvasPoint(e));
    evaluateScratchProgress(false);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!isDrawing || isRevealed || isFlipped) return;
    e.preventDefault();
    eraseAt(getCanvasPoint(e));
    evaluateScratchProgress(false);
  });

  const endStroke = (e: PointerEvent): void => {
    if (!isDrawing) return;
    isDrawing = false;
    lastPoint = null;
    try {
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    evaluateScratchProgress(true);
  };

  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointercancel', endStroke);
}

export function showGamblingWinCelebrate(rewardLabel: string): void {
  if (activeCelebrateCleanup) {
    activeCelebrateCleanup();
    activeCelebrateCleanup = null;
  }

  const layer = document.createElement('div');
  layer.className = 'gamble-celebrate-layer';
  layer.style.position = 'fixed';
  layer.style.inset = '0';
  layer.style.pointerEvents = 'none';
  layer.style.zIndex = '9998';
  layer.style.overflow = 'hidden';

  const canvas = document.createElement('canvas');
  canvas.className = 'gamble-confetti-canvas';
  canvas.style.position = 'absolute';
  canvas.style.inset = '0';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.background = 'transparent';
  canvas.style.pointerEvents = 'none';
  layer.appendChild(canvas);

  const banner = document.createElement('div');
  banner.className = 'pickup-callout-banner gamble-win-banner';
  banner.style.top = 'auto';
  banner.style.bottom = 'clamp(24px, 6vh, 56px)';
  banner.style.animation = 'none';
  banner.style.zIndex = '9999';
  banner.style.pointerEvents = 'auto';
  banner.style.cursor = 'pointer';
  banner.innerHTML = `
    <div class="pickup-callout-title" style="font-size:clamp(18px, 2.8vw, 30px);">
      🎉 Congratulations, you’ve won ${esc(rewardLabel)}!
    </div>
  `;
  layer.appendChild(banner);
  document.body.appendChild(layer);

  if (typeof banner.animate === 'function') {
    banner.animate(
      [
        { opacity: 0, transform: 'translate(-50%, 110px) scale(0.88)' },
        { opacity: 1, transform: 'translate(-50%, -6px) scale(1.03)', offset: 0.12 },
        { opacity: 1, transform: 'translate(-50%, 0px) scale(1)', offset: 0.18 },
        { opacity: 1, transform: 'translate(-50%, 0px) scale(1)', offset: 0.88 },
        { opacity: 0, transform: 'translate(-50%, 24px) scale(0.96)' },
      ],
      {
        duration: 4450,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards',
      }
    );
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let width = Math.max(1, window.innerWidth);
  let height = Math.max(1, window.innerHeight);
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);

  const ctx = canvas.getContext('2d');

  interface ConfettiParticle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    w: number;
    h: number;
    color: string;
    rot: number;
    vRot: number;
    tilt: number;
    vTilt: number;
    alpha: number;
  }

  const particles: ConfettiParticle[] = [];
  const totalParticles = 115;
  for (let i = 0; i < totalParticles; i++) {
    const originRoll = i % 3;
    const originX =
      originRoll === 0 ? width * 0.5 : originRoll === 1 ? width * 0.22 : width * 0.78;
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.15;
    const speed = 420 + Math.random() * 620;
    particles.push({
      x: originX + (Math.random() - 0.5) * 80,
      y: height + 12,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      w: 7 + Math.random() * 7,
      h: 4 + Math.random() * 5,
      color: CONFETTI_PALETTE[i % CONFETTI_PALETTE.length],
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 10,
      tilt: Math.random() * Math.PI * 2,
      vTilt: 6 + Math.random() * 8,
      alpha: 1,
    });
  }

  let rafId = 0;
  let lastTs = performance.now();
  const startTs = lastTs;
  const durationMs = 4500;
  let cleaned = false;

  const onKeyDismiss = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' || e.code === 'Escape' || e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      e.stopImmediatePropagation();
      e.stopPropagation();
      cleanup();
    }
  };

  const cleanup = (): void => {
    if (cleaned) return;
    cleaned = true;
    if (rafId) cancelAnimationFrame(rafId);
    window.clearTimeout(timeoutId);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('keydown', onKeyDismiss, true);
    layer.remove();
    if (activeCelebrateCleanup === cleanup) {
      activeCelebrateCleanup = null;
    }
  };

  banner.addEventListener('click', (e) => {
    e.stopPropagation();
    cleanup();
  });
  let swipeStartY: number | null = null;
  banner.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length === 1) swipeStartY = e.touches[0].clientY;
    },
    { passive: true }
  );
  banner.addEventListener(
    'touchend',
    (e) => {
      if (swipeStartY !== null && e.changedTouches.length > 0) {
        const dy = e.changedTouches[0].clientY - swipeStartY;
        if (dy > 38) cleanup();
      }
      swipeStartY = null;
    },
    { passive: true }
  );
  window.addEventListener('keydown', onKeyDismiss, true);

  const onResize = (): void => {
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
  };
  window.addEventListener('resize', onResize);

  const tick = (now: number): void => {
    if (cleaned) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    const elapsed = now - startTs;

    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const fadeProgress = elapsed > 3500 ? Math.max(0, 1 - (elapsed - 3500) / 1000) : 1;

      for (const p of particles) {
        p.vy += 880 * dt;
        p.vx *= Math.pow(0.985, dt * 60);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vRot * dt;
        p.tilt += p.vTilt * dt;
        p.alpha = fadeProgress;

        if (p.y > height + 40 || p.alpha <= 0.01) continue;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.max(0.22, Math.abs(Math.cos(p.tilt))));
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
    }

    if (elapsed < durationMs) {
      rafId = requestAnimationFrame(tick);
    } else {
      cleanup();
    }
  };

  const timeoutId = window.setTimeout(cleanup, durationMs + 50);
  activeCelebrateCleanup = cleanup;
  rafId = requestAnimationFrame(tick);
}
