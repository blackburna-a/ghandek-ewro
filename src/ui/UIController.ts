import * as THREE from 'three';
import type {
  BeggarType,
  ClassId,
  DifficultyId,
  EvolutionId,
  GameModeId,
  GameState,
  IngredientQuality,
  MapId,
  MetaUpgradeId,
  MutatorId,
  PickupBannerTheme,
  PlayerCombatStats,
  PreRunDishSelection,
  RelicId,
  RouteOption,
  ShopItem,
  SetTagId,
  TalLinjaModId,
  UpgradeOption,
  WeaponId,
} from '../types';
import {
  BEGGARS,
} from '../data/beggars';
import {
  DIFFICULTIES,
  FUN_BOSS_WAVE_INTERVAL_SEC,
  FUN_MODE_MILESTONES,
  type FunModeId,
  GAME_MODES,
  META_UPGRADES,
  RARITY_TIERS,
  STUDENT_CLASSES,
  ZONES,
  getMetaUpgradeCost,
  isEvolutionUnlocked,
  isFunSurvivalMode,
  isRelicUnlocked,
  isWeaponUnlocked,
} from '../data/config';
import { MAP_CONFIGS, MAP_ORDER } from '../data/maps';
import {
  CLASS_ALT_SPECIALS,
  COOP_CALLOUTS,
  CURSED_DEALS,
  ENDLESS_ESCALATIONS,
  RUN_MUTATORS,
  SET_BONUSES,
  TAL_LINJA_MODS,
  computeMutatorEffects,
  getDailyChallengeSpec,
  getMasteryProgress,
} from '../data/roguelike';
import { EVOLUTIONS, RELICS, SYNERGY_DEFS, WEAPONS } from '../data/upgrades';
import { createBeggarMesh, disposeCharacterVisual } from '../scene/CharacterMeshes';
import { getClassCustomisation } from '../game/EconomySystem';
import { getClassMasteryEntry } from '../game/ProgressionSystem';
import { DISH_RECIPES, QUALITY_META, parseInventoryKey } from '../data/items';
import {
  countUnclaimedAchievements,
  exportRunVictoryCardPng,
  renderBossChestModal,
  renderEndlessEscalationModal,
  renderFlowerSellerModal,
  renderMedalsTab,
  renderOzSofraModal,
  renderTmCheckpointModal,
} from './AchievementsUI';
import { closeHelpEncyclopaediaModal, openHelpEncyclopaediaModal } from './HelpEncyclopaediaUI';
import {
  PHONE_APP_META,
  type PhoneAppId,
  renderChangelogModal,
  renderKofiConfirmModal,
  renderPhoneHomeModal,
  renderSettingsModal,
  renderTrophyRoomModal,
} from './MainMenuModalsUI';
import {
  renderCustomiseTab,
  resetCustomiseUiState,
  type CustomiseViewerCleanup,
} from './CustomiseUI';
import {
  renderCookingTab,
  renderInventoryTab,
  type InventoryFilter,
} from './InventoryCookingUI';
import {
  cleanupShopGambleTimers,
  closeScratchCardModal,
  closeTerranovaModal,
  openScratchCardModal,
  renderGambleTab,
  renderShopTab,
  resetShopGambleUiState,
  type GambleSubTab,
  type ShopSubTab,
} from './ShopGambleUI';
import { countClaimableQuests } from '../game/QuestSystem';
import { renderQuestsTab, resetQuestsUiState } from './QuestsUI';
import { randomSeedCode } from '../utils/rng';
import { DetailedModelManager, hydrateDetailedModelImages } from '../assets/DetailedModelManager';
import { DETAILED_MODELS, getDetailedModelKey, resolveShopItemModelKey } from '../data/detailedModels';
import { GameEngine } from '../game/GameEngine';

type MenuTab =
  | 'play'
  | 'coop'
  | 'quests'
  | 'medals'
  | 'shop'
  | 'gamble'
  | 'inventory'
  | 'cooking'
  | 'customise'
  | 'upgrades'
  | 'codex'
  | 'unlocks'
  | 'stats';

interface CodexViewerCleanup {
  dispose: () => void;
}

export class UIController {
  private readonly uiRoot: HTMLDivElement;
  private readonly engine: GameEngine;

  private menuTab: MenuTab = 'play';
  private renderedMenuTab: MenuTab | null = null;
  private shopSubTab: ShopSubTab = 'maypole';
  private gambleSubTab: GambleSubTab = 'scratch';
  private inventoryFilter: InventoryFilter = 'all';
  private menuScrollByTab: Partial<Record<MenuTab, number>> = {};
  private toastTitle = '';
  private toastSub = '';
  private toastTimer = 0;
  private globalToastEl: HTMLDivElement | null = null;
  private globalToastClearTimer: number | null = null;
  private globalToastKeyHandler: ((e: KeyboardEvent) => void) | null = null;
  private titleModal: 'none' | 'phone' | 'settings' | 'changelog' | 'trophies' | 'kofi' = 'none';
  private reopenPhoneOnTitle = false;
  private titleModalKeyHandler: ((e: KeyboardEvent) => void) | null = null;
  private resetConfirmPending = false;
  private activeInspectorModal: HTMLDivElement | null = null;
  private activeInspectorKeyHandler: ((e: KeyboardEvent) => void) | null = null;
  private activeCodexViewer: CodexViewerCleanup | null = null;
  private activeCustomiseViewer: CustomiseViewerCleanup | null = null;
  private activeItemInspectorCleanup: (() => void) | null = null;
  private pickupFxLayer: HTMLDivElement | null = null;
  private pickupFxClearTimer: number | null = null;
  private summarySelectedActorId: string | null = null;

  private minimapCanvas: HTMLCanvasElement | null = null;
  private fullMapOverlay: HTMLDivElement | null = null;
  private fullMapCanvas: HTMLCanvasElement | null = null;
  private fullMapKeyHandler: ((e: KeyboardEvent) => void) | null = null;
  private hudHpFill: HTMLDivElement | null = null;
  private hudHpText: HTMLSpanElement | null = null;
  private hudXpFill: HTMLDivElement | null = null;
  private hudLvlText: HTMLSpanElement | null = null;
  private hudEuroText: HTMLSpanElement | null = null;
  private hudDashText: HTMLSpanElement | null = null;
  private hudSkillText: HTMLSpanElement | null = null;
  private hudBuffsWrap: HTMLDivElement | null = null;
  private hudBuffPopover: HTMLDivElement | null = null;
  private activeBuffKey: string | null = null;
  private lastBuffSignature = '';
  private hudWeatherBanner: HTMLDivElement | null = null;
  private hudObjectiveBanner: HTMLDivElement | null = null;
  private hudTimerText: HTMLDivElement | null = null;
  private hudWaveText: HTMLDivElement | null = null;
  private hudBossWrap: HTMLDivElement | null = null;
  private hudBossName: HTMLDivElement | null = null;
  private hudBossFill: HTMLDivElement | null = null;
  private hudLoadout: HTMLDivElement | null = null;
  private lastLoadoutSignature = '';
  private hudMates: HTMLDivElement | null = null;
  private toastEl: HTMLDivElement | null = null;
  private levelUpTimerText: HTMLDivElement | null = null;
  private levelUpTimerFill: HTMLDivElement | null = null;
  private touchDashBtn: HTMLButtonElement | null = null;
  private touchSkillBtn: HTMLButtonElement | null = null;

  constructor(uiRoot: HTMLDivElement, engine: GameEngine) {
    this.uiRoot = uiRoot;
    this.engine = engine;
    if (engine.isMobile) {
      document.body.classList.add('is-touch');
    }
    window.addEventListener('pointerdown', (e) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('.slot-pill, .hud-buff-chip, .hud-buff-popover')) {
        this.closeHudTooltips();
      }
    });
    window.addEventListener('keydown', (e) => {
      if (
        e.code === 'KeyW' ||
        e.code === 'KeyA' ||
        e.code === 'KeyS' ||
        e.code === 'KeyD' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space'
      ) {
        this.closeHudTooltips();
      }
    });
  }

  private closeHudTooltips(): void {
    this.activeBuffKey = null;
    if (this.hudBuffPopover) {
      this.hudBuffPopover.style.display = 'none';
      this.hudBuffPopover.textContent = '';
    }
    this.hudLoadout?.querySelectorAll('.slot-pill.is-open').forEach((el) => el.classList.remove('is-open'));
  }

  private closeFullMapModal(): void {
    if (this.fullMapKeyHandler) {
      window.removeEventListener('keydown', this.fullMapKeyHandler, true);
      this.fullMapKeyHandler = null;
    }
    this.fullMapOverlay?.remove();
    this.fullMapOverlay = null;
    this.fullMapCanvas = null;
    this.engine.setFullMapPaused(false);
  }

  private toggleFullMapModal(): void {
    if (this.fullMapOverlay && this.fullMapOverlay.isConnected) {
      this.engine.sound.playMenuClick();
      this.closeFullMapModal();
      return;
    }
    this.openFullMapModal();
  }

  private openFullMapModal(): void {
    const run = this.engine.run;
    if (!run || this.engine.state !== 'PLAYING') return;
    this.closeFullMapModal();
    this.engine.setFullMapPaused(true);
    this.engine.sound.playMenuClick();

    const mapName = run.mapId === 'valletta' ? ZONES[run.zoneIndex].name : MAP_CONFIGS[run.mapId].name;
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay ui-interactive full-map-overlay';
    overlay.innerHTML = `
      <div class="modal-box full-map-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
          <div>
            <div class="modal-title" style="font-size:18px;line-height:1.15;">🗺️ ${this.esc(mapName)} — Live Map</div>
            <div class="modal-sub" style="font-size:11.5px;margin-top:2px;">Live player positions &amp; all street loot drops</div>
          </div>
          <button class="icon-btn" id="btn-close-full-map" type="button" aria-label="Close Map" style="padding:6px 10px;">✕</button>
        </div>
        <canvas class="full-map-canvas" id="full-map-canvas" width="480" height="604"></canvas>
        <div class="full-map-legend">
          <span class="full-map-legend-item"><span class="full-map-dot" style="background:#58f2ff"></span>You</span>
          <span class="full-map-legend-item"><span class="full-map-dot" style="background:#96ff7a"></span>Teammates</span>
          <span class="full-map-legend-item"><span class="full-map-dot" style="background:#ff3838"></span>Boss</span>
          <span class="full-map-legend-item"><span class="full-map-dot" style="background:#ffd94a"></span>Euro / Vendor</span>
          <span class="full-map-legend-item"><span class="full-map-dot" style="background:#58d5ff"></span>EXP</span>
          <span class="full-map-legend-item"><span class="full-map-dot" style="background:#3ef29b"></span>Pastizzi / BCRS</span>
          <span class="full-map-legend-item"><span class="full-map-dot" style="background:#ff8c2b"></span>Power-Ups</span>
          <span class="full-map-legend-item"><span class="full-map-dot" style="background:#4cc9a7"></span>Ingredients / Tickets</span>
        </div>
      </div>
    `;

    overlay.addEventListener('pointerdown', (e) => e.stopPropagation());
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        this.engine.sound.playMenuClick();
        this.closeFullMapModal();
      }
    });
    overlay.querySelector('#btn-close-full-map')?.addEventListener('click', () => {
      this.engine.sound.playMenuClick();
      this.closeFullMapModal();
    });

    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' || e.code === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        e.stopPropagation();
        this.engine.sound.playMenuClick();
        this.closeFullMapModal();
      }
    };
    this.fullMapKeyHandler = onKey;
    window.addEventListener('keydown', onKey, true);

    document.body.appendChild(overlay);
    this.fullMapOverlay = overlay;
    this.fullMapCanvas = overlay.querySelector<HTMLCanvasElement>('#full-map-canvas');
    if (this.fullMapCanvas) {
      this.drawMapOnCanvas(this.fullMapCanvas, true);
    }
  }

  private closeInspectorModal(): void {
    closeHelpEncyclopaediaModal();
    closeScratchCardModal();
    closeTerranovaModal();
    this.closeFullMapModal();
    if (this.activeInspectorKeyHandler) {
      window.removeEventListener('keydown', this.activeInspectorKeyHandler, true);
      this.activeInspectorKeyHandler = null;
    }
    if (this.activeCodexViewer) {
      this.activeCodexViewer.dispose();
      this.activeCodexViewer = null;
    }
    if (this.activeCustomiseViewer) {
      this.activeCustomiseViewer.dispose();
      this.activeCustomiseViewer = null;
    }
    if (this.activeItemInspectorCleanup) {
      this.activeItemInspectorCleanup();
      this.activeItemInspectorCleanup = null;
    }
    if (this.activeInspectorModal) {
      this.activeInspectorModal.remove();
      this.activeInspectorModal = null;
    }
  }

  private clearGlobalToast(): void {
    if (this.globalToastKeyHandler) {
      window.removeEventListener('keydown', this.globalToastKeyHandler, true);
      this.globalToastKeyHandler = null;
    }
    if (this.globalToastClearTimer !== null) {
      window.clearTimeout(this.globalToastClearTimer);
      this.globalToastClearTimer = null;
    }
    this.globalToastEl?.remove();
    this.globalToastEl = null;
  }

  showAnnouncement(title: string, subtitle: string): void {
    if (this.toastEl && this.toastEl.isConnected) {
      this.toastTitle = title;
      this.toastSub = subtitle;
      this.toastTimer = 3.2;
      this.refreshToastDom();
      return;
    }
    this.clearGlobalToast();
    const el = document.createElement('div');
    el.className = 'toast-banner global-toast-banner ui-interactive';
    el.style.pointerEvents = 'auto';
    el.style.cursor = 'pointer';
    el.innerHTML = `<div class="toast-title">${this.esc(title)}</div>${subtitle ? `<div class="toast-sub">${this.esc(subtitle)}</div>` : ''}`;
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      this.clearGlobalToast();
    });
    let swipeY: number | null = null;
    el.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length === 1) swipeY = e.touches[0].clientY;
      },
      { passive: true }
    );
    el.addEventListener(
      'touchend',
      (e) => {
        if (swipeY !== null && e.changedTouches.length > 0 && e.changedTouches[0].clientY - swipeY > 36) {
          this.clearGlobalToast();
        }
        swipeY = null;
      },
      { passive: true }
    );
    const onKey = (e: KeyboardEvent): void => {
      const ae = document.activeElement as HTMLElement | null;
      const isTextInput =
        ae instanceof HTMLInputElement ||
        ae instanceof HTMLTextAreaElement ||
        ae instanceof HTMLSelectElement ||
        Boolean(ae?.isContentEditable);
      if (e.key === 'Escape' || e.code === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        e.stopPropagation();
        this.clearGlobalToast();
      } else if ((e.code === 'Space' || e.key === ' ') && !isTextInput) {
        e.preventDefault();
        e.stopImmediatePropagation();
        e.stopPropagation();
        this.clearGlobalToast();
      }
    };
    this.globalToastKeyHandler = onKey;
    window.addEventListener('keydown', onKey, true);
    document.body.appendChild(el);
    this.globalToastEl = el;
    this.globalToastClearTimer = window.setTimeout(() => {
      if (this.globalToastEl === el) {
        this.clearGlobalToast();
      }
    }, 4500);
  }

  showPickupBanner(title: string, subtitle: string, theme: PickupBannerTheme): void {
    if (this.pickupFxClearTimer !== null) {
      clearTimeout(this.pickupFxClearTimer);
      this.pickupFxClearTimer = null;
    }
    this.pickupFxLayer?.remove();

    const layer = document.createElement('div');
    layer.className = 'pickup-fx-layer';
    layer.innerHTML = `
      <div class="pickup-screen-fx theme-${theme}"></div>
      <div class="pickup-callout-banner theme-${theme}">
        <div class="pickup-callout-title">${this.esc(title)}</div>
        <div class="pickup-callout-sub">${this.esc(subtitle)}</div>
      </div>
    `;
    document.body.appendChild(layer);
    this.pickupFxLayer = layer;
    this.pickupFxClearTimer = window.setTimeout(() => {
      if (this.pickupFxLayer === layer) {
        layer.remove();
        this.pickupFxLayer = null;
      }
      this.pickupFxClearTimer = null;
    }, 2400);
  }

  private refreshToastDom(): void {
    if (!this.toastEl) return;
    if (this.toastTimer > 0) {
      this.toastEl.style.display = 'block';
      this.toastEl.innerHTML = `<div class="toast-title">${this.esc(this.toastTitle)}</div>${this.toastSub ? `<div class="toast-sub">${this.esc(this.toastSub)}</div>` : ''}`;
    } else {
      this.toastEl.style.display = 'none';
    }
  }

  renderState(state: GameState): void {
    // Capture scroll position before DOM replacement using the tab that was actually rendered
    const activeBody = this.uiRoot.querySelector('#menu-body') as HTMLDivElement | null;
    if (state === 'MENU' && activeBody && this.renderedMenuTab) {
      this.menuScrollByTab[this.renderedMenuTab] = activeBody.scrollTop;
    }
    const prevMenuScroll =
      state === 'MENU' ? (this.menuScrollByTab[this.menuTab] ?? 0) : 0;

    if (state !== 'MENU' || this.menuTab !== 'gamble') {
      cleanupShopGambleTimers();
    }
    if (state !== 'MENU') {
      this.renderedMenuTab = null;
    }
    if (
      state === 'PLAYING' ||
      state === 'ZOOMING' ||
      state === 'LEVEL_UP' ||
      state === 'SHOP' ||
      state === 'ROUTE_CHOICE'
    ) {
      this.clearGlobalToast();
    }
    if (state !== 'TITLE') {
      this.titleModal = 'none';
      this.resetConfirmPending = false;
    } else if (this.reopenPhoneOnTitle) {
      this.reopenPhoneOnTitle = false;
      this.titleModal = 'phone';
    }
    if (this.titleModalKeyHandler) {
      window.removeEventListener('keydown', this.titleModalKeyHandler);
      this.titleModalKeyHandler = null;
    }

    this.closeHudTooltips();
    this.closeInspectorModal();
    this.uiRoot.classList.toggle('phone-stays', Boolean(this.uiRoot.querySelector('.mowbajl')));
    this.uiRoot.classList.toggle('app-stays', Boolean(this.uiRoot.querySelector('.phone-app-shell')));
    this.uiRoot.innerHTML = '';
    this.minimapCanvas = null;
    this.hudHpFill = null;
    this.hudHpText = null;
    this.hudXpFill = null;
    this.hudLvlText = null;
    this.hudEuroText = null;
    this.hudDashText = null;
    this.hudSkillText = null;
    this.hudBuffsWrap = null;
    this.hudBuffPopover = null;
    this.lastBuffSignature = '';
    this.hudWeatherBanner = null;
    this.hudTimerText = null;
    this.hudWaveText = null;
    this.hudBossWrap = null;
    this.hudBossName = null;
    this.hudBossFill = null;
    this.hudLoadout = null;
    this.hudMates = null;
    this.toastEl = null;
    this.touchDashBtn = null;
    this.touchSkillBtn = null;
    this.lastLoadoutSignature = '';
    this.levelUpTimerText = null;
    this.levelUpTimerFill = null;

    if (state === 'TITLE') {
      this.renderTitleScreen();
    } else if (state === 'MENU') {
      this.renderMenuScreen(prevMenuScroll);
    } else if (state === 'MAP_SELECT') {
      this.renderMapSelectScreen();
    } else if (state === 'DISH_SELECT') {
      this.renderDishSelectScreen();
    } else if (state === 'ZOOMING') {
      this.renderZoomOverlay();
    } else if (state === 'PLAYING') {
      this.renderHud(true);
      this.updateHud();
    } else if (state === 'LEVEL_UP') {
      this.renderHud(false);
      this.updateHud();
      this.renderLevelUpModal(this.engine.currentUpgradeChoices);
    } else if (state === 'ROUTE_CHOICE') {
      this.renderHud(false);
      this.updateHud();
      this.renderRouteModal(this.engine.currentRouteChoices);
    } else if (state === 'SHOP') {
      this.renderHud(false);
      this.updateHud();
      this.renderShopModal(this.engine.currentShopItems);
    } else if (state === 'OZ_SOFRA') {
      this.renderHud(false);
      this.updateHud();
      renderOzSofraModal(
        this.uiRoot,
        this.engine.run?.ozSofraDeals ?? [],
        (dealId) => this.engine.pickOzSofraDeal(dealId),
        () => this.engine.closeOzSofraModal()
      );
    } else if (state === 'TM_CHECKPOINT') {
      this.renderHud(false);
      this.updateHud();
      renderTmCheckpointModal(
        this.uiRoot,
        this.engine.run?.cursedDeals ?? [],
        (dealId) => this.engine.pickCursedDeal(dealId),
        () => this.engine.closeTmCheckpointModal()
      );
    } else if (state === 'ENDLESS_ESCALATION') {
      this.renderHud(false);
      this.updateHud();
      renderEndlessEscalationModal(
        this.uiRoot,
        this.engine.currentEscalationChoices,
        (escId) => this.engine.pickEndlessEscalation(escId)
      );
    } else if (state === 'FLOWER_SELLER') {
      this.renderHud(false);
      this.updateHud();
      renderFlowerSellerModal(
        this.uiRoot,
        this.engine.currentFlowerCostEuros,
        this.engine.run?.euros ?? 0,
        () => this.engine.buyFlowerRose(),
        () => this.engine.closeFlowerSellerModal()
      );
    } else if (state === 'BOSS_CHEST') {
      this.renderHud(false);
      this.updateHud();
      renderBossChestModal(
        this.uiRoot,
        this.engine.currentBossChestRewards,
        () => this.engine.closeBossChestModal()
      );
    } else if (state === 'PAUSED') {
      this.renderHud(false);
      this.updateHud();
      this.renderPauseModal();
    } else if (state === 'VICTORY') {
      this.renderSummaryModal(true);
    } else if (state === 'GAME_OVER') {
      this.renderSummaryModal(false);
    }
    hydrateDetailedModelImages(this.uiRoot);
  }

  private renderTitleScreen(): void {
    const save = this.engine.saveData;
    const unscratchedCount = save.scratchCards.filter((c) => !c.claimed).length;
    const pendingDrawsCount = save.super5.entries.filter(
      (e) => !e.drawn && save.totalRuns >= e.eligibleAfterRunCount
    ).length;
    const gambleCount = unscratchedCount + pendingDrawsCount;
    const questClaimable = countClaimableQuests(save);
    const medalClaimable = countUnclaimedAchievements(save);
    const totalNotifs = gambleCount + questClaimable + medalClaimable;

    const phoneHidden = this.titleModal !== 'none';
    const wrap = document.createElement('div');
    wrap.className = 'title-screen';
    wrap.innerHTML = `
      <div class="title-hero">
        <h1 class="title-logo">Għandek Ewro?</h1>
        <p class="title-sub">Survive Malta’s commute without losing your €1.</p>
      </div>

      <div class="title-actions">
        <div class="title-primary-stack ui-interactive">
          <button class="btn-primary" id="btn-title-play">PLAY <span class="key-badge">Enter</span></button>
          ${
            phoneHidden
              ? ''
              : `<button type="button" class="phone-pullup-btn ui-interactive" id="btn-title-phone" title="Mowbajl (Tab)">
            <span class="phone-pullup-notch" aria-hidden="true"></span>
            <span class="phone-pullup-icon">📱</span>
            <span class="phone-pullup-text">
              <strong>Mowbajl</strong>
              <small>Apps &amp; Gear</small>
            </span>
            ${totalNotifs > 0 ? `<span class="phone-pullup-badge">${totalNotifs}</span>` : ''}
          </button>
          <button type="button" class="model-toggle-btn ui-interactive ${save.useNewModels ? 'is-on' : ''}" id="btn-title-new-models" aria-pressed="${save.useNewModels ? 'true' : 'false'}" title="Toggle reworked 3D item & pickup models">
            <span>✨ Use new models</span>
            <span class="model-toggle-pill">${save.useNewModels ? 'ON' : 'OFF'}</span>
          </button>`
          }
          ${
            this.engine.joinRoomInput
              ? `<button class="btn-gold" id="btn-title-join-room">JOIN ROOM ${this.esc(this.engine.joinRoomInput)}</button>`
              : ''
          }
        </div>
      </div>
    `;
    this.uiRoot.appendChild(wrap);

    wrap.querySelector('#btn-title-play')?.addEventListener('click', () => {
      this.menuTab = 'play';
      this.menuScrollByTab.play = 0;
      this.engine.openPlayMenu();
    });
    wrap.querySelector('#btn-title-phone')?.addEventListener('click', () => {
      this.engine.sound.playMenuClick();
      this.titleModal = this.titleModal === 'phone' ? 'none' : 'phone';
      this.renderState('TITLE');
    });
    wrap.querySelector('#btn-title-new-models')?.addEventListener('click', () => {
      this.engine.toggleUseNewModels();
      this.renderState('TITLE');
    });
    wrap.querySelector('#btn-title-join-room')?.addEventListener('click', () => {
      this.menuTab = 'coop';
      this.engine.openPlayMenu();
      this.engine.net.joinRoom(
        this.engine.joinRoomInput,
        this.engine.playerName,
        this.engine.selectedClass,
        getClassCustomisation(this.engine.saveData, this.engine.selectedClass)
      );
    });

    const finishClose = () => {
      this.engine.sound.playMenuClick();
      this.titleModal = 'none';
      this.resetConfirmPending = false;
      this.renderState('TITLE');
    };

    const closeModal = () => {
      const phone = this.uiRoot.querySelector<HTMLElement>('.mowbajl');
      if (!phone || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        finishClose();
        return;
      }
      if (phone.inert) return;
      phone.inert = true;
      phone
        .animate(
          [
            { transform: 'translateY(0)' },
            { transform: 'translateY(110vh) rotate(5deg)', opacity: 0 },
          ],
          { duration: 255, easing: 'cubic-bezier(.55,0,.9,.42)', fill: 'forwards' }
        )
        .onfinish = () => {
          if (phone.isConnected) finishClose();
        };
    };

    const backToPhoneHome = () => {
      this.engine.sound.playMenuClick();
      this.resetConfirmPending = false;
      this.titleModal = 'phone';
      this.renderState('TITLE');
    };

    if (this.titleModal === 'phone') {
      renderPhoneHomeModal(
        this.uiRoot,
        this.engine,
        { gambleCount, questClaimable, medalClaimable },
        {
          onOpenApp: (appId: PhoneAppId) => {
            this.engine.sound.playMenuClick();
            if (appId === 'changelog') {
              this.titleModal = 'changelog';
              this.renderState('TITLE');
              return;
            }
            if (appId === 'guide') {
              openHelpEncyclopaediaModal();
              return;
            }
            if (appId === 'kofi') {
              this.titleModal = 'kofi';
              this.renderState('TITLE');
              return;
            }
            if (appId === 'trophies') {
              this.titleModal = 'trophies';
              this.renderState('TITLE');
              return;
            }
            this.menuTab = appId;
            this.menuScrollByTab[appId] = 0;
            this.engine.openPlayMenu();
          },
          onOpenSettings: () => {
            this.engine.sound.playMenuClick();
            this.resetConfirmPending = false;
            this.titleModal = 'settings';
            this.renderState('TITLE');
          },
          onToggleMute: () => {
            this.engine.toggleMute();
          },
          onOpenPlay: () => {
            this.menuTab = 'play';
            this.menuScrollByTab.play = 0;
            this.engine.openPlayMenu();
          },
          onClose: closeModal,
        }
      );
    } else if (this.titleModal === 'settings') {
      renderSettingsModal(this.uiRoot, this.engine, this.resetConfirmPending, {
        onClose: backToPhoneHome,
        onRequestReset: () => {
          this.resetConfirmPending = true;
          this.renderState('TITLE');
        },
        onCancelReset: () => {
          this.resetConfirmPending = false;
          this.renderState('TITLE');
        },
        onConfirmReset: () => {
          this.resetConfirmPending = false;
          resetShopGambleUiState();
          resetCustomiseUiState();
          resetQuestsUiState();
          this.titleModal = 'phone';
          this.renderState('TITLE');
        },
        onRefresh: () => this.renderState('TITLE'),
      });
    } else if (this.titleModal === 'changelog') {
      renderChangelogModal(this.uiRoot, backToPhoneHome);
    } else if (this.titleModal === 'kofi') {
      renderKofiConfirmModal(this.uiRoot, backToPhoneHome);
    } else if (this.titleModal === 'trophies') {
      renderTrophyRoomModal(this.uiRoot, this.engine, backToPhoneHome);
    }

    if (this.titleModal !== 'none') {
      this.titleModalKeyHandler = (e: KeyboardEvent) => {
        if (e.code === 'Escape') {
          if (document.getElementById('help-encyclopaedia-modal')) return;
          e.preventDefault();
          if (
            this.titleModal === 'settings' ||
            this.titleModal === 'changelog' ||
            this.titleModal === 'trophies' ||
            this.titleModal === 'kofi'
          ) {
            backToPhoneHome();
          } else {
            closeModal();
          }
        } else if (e.code === 'Tab' && this.titleModal === 'phone') {
          if (document.getElementById('help-encyclopaedia-modal')) return;
          e.preventDefault();
          closeModal();
        }
      };
      window.addEventListener('keydown', this.titleModalKeyHandler);
    }
  }

  private renderMenuScreen(restoreScrollTop = 0): void {
    const backdrop = document.createElement('div');
    backdrop.className = 'menu-backdrop ui-interactive';

    const panel = document.createElement('div');
    const isClient = this.engine.net.role === 'client';
    const activeDiff = isClient ? this.engine.net.hostDifficulty : this.engine.selectedDifficulty;
    const activeNight = isClient ? this.engine.net.hostNightMode : this.engine.nightMode;
    const coopLabel =
      this.engine.net.role === 'solo'
        ? 'Co-op'
        : `Co-op (${this.engine.net.members.length}/8)`;

    const isPlayHub = this.menuTab === 'play' || this.menuTab === 'coop';

    if (isPlayHub) {
      panel.className = 'menu-panel';
      const playHubTabs: readonly { id: MenuTab; label: string }[] = [
        { id: 'play', label: 'Play Setup' },
        { id: 'coop', label: coopLabel },
      ];
      const tabsHtml = playHubTabs
        .map(
          (t) =>
            `<button class="tab-btn ${this.menuTab === t.id ? 'active' : ''}" data-tab="${t.id}">${this.esc(t.label)}</button>`
        )
        .join('');

      panel.innerHTML = `
        <div class="menu-header">
          <div style="display:flex;align-items:center;gap:10px">
            <button class="icon-btn" id="btn-menu-back">← Main Menu</button>
            <span class="menu-brand">Għandek Ewro?</span>
          </div>
          <div class="tab-bar">${tabsHtml}</div>
          <button class="icon-btn" id="btn-menu-mute">${this.engine.saveData.muted ? '🔇' : '🔊'}</button>
        </div>
        <div class="menu-body" id="menu-body"></div>
        <div class="menu-footer">
          <div class="seed-box">
            <span style="font-size:13px;font-weight:700;color:#b6c7d9">Seed:</span>
            <input class="seed-input" id="input-seed" value="${this.esc(isClient ? this.engine.net.hostSeed || this.engine.seedInput : this.engine.seedInput)}" ${isClient ? 'disabled' : ''} />
            <button class="btn-secondary" id="btn-rand-seed" ${isClient ? 'disabled' : ''}>🎲</button>
          </div>
          <div class="menu-footer-cta">
            <span style="font-size:12.5px;color:#b6c7d9">
              ${DIFFICULTIES[activeDiff].name}${activeNight ? ' • 🌙' : ''} • ${STUDENT_CLASSES[this.engine.selectedClass].name.replace(' Student', '')}
            </span>
            <button class="btn-gold" id="btn-start-run" ${isClient ? 'disabled' : ''}>
              ${isClient ? 'Waiting for Host...' : 'SELECT MAP →'}
            </button>
          </div>
        </div>
      `;
    } else {
      panel.className = 'menu-panel phone-app-shell';
      const appMeta = PHONE_APP_META[this.menuTab as PhoneAppId] ?? PHONE_APP_META.inventory;
      const now = new Date();
      const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      panel.innerHTML = `
        <div class="phone-status-bar">
          <span>MELITA 5G</span>
          <div class="phone-notch" aria-hidden="true"><span></span></div>
          <span>${clock} • ${this.engine.saveData.stipendju} 🎓 • 🔋 88%</span>
        </div>
        <div class="phone-app-header">
          <button class="icon-btn" id="btn-app-back-phone">‹ Apps</button>
          <div class="phone-app-title-group">
            <span class="phone-app-title-icon">${appMeta.icon}</span>
            <div>
              <div class="phone-app-title-name">${this.esc(appMeta.label)}</div>
              <div class="phone-app-title-sub">${this.esc(appMeta.subtitle)}</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:6px">
            <button class="icon-btn" id="btn-menu-mute">${this.engine.saveData.muted ? '🔇' : '🔊'}</button>
            <button class="icon-btn" id="btn-menu-back" title="Put phone away">✕</button>
          </div>
        </div>
        <div class="menu-body" id="menu-body"></div>
        <button type="button" class="phone-home-bar-btn" id="btn-phone-home-pill" title="Back to Phone Home Screen">
          <span class="phone-home-bar" aria-hidden="true"></span>
        </button>
      `;
    }

    backdrop.appendChild(panel);
    this.uiRoot.appendChild(backdrop);

    const body = panel.querySelector('#menu-body') as HTMLDivElement;
    this.renderedMenuTab = this.menuTab;
    const safeRerenderMenu = () => {
      if (this.engine.state === 'MENU') this.renderState('MENU');
    };
    if (this.menuTab === 'play') this.renderPlaySetupTab(body);
    else if (this.menuTab === 'coop') this.renderCoopTab(body);
    else if (this.menuTab === 'quests') renderQuestsTab(body, this.engine);
    else if (this.menuTab === 'medals') renderMedalsTab(body, this.engine, safeRerenderMenu);
    else if (this.menuTab === 'shop') {
      renderShopTab(
        body,
        this.engine,
        this.shopSubTab,
        (sub) => {
          this.shopSubTab = sub;
          this.menuScrollByTab.shop = 0;
          safeRerenderMenu();
        },
        (gambleTarget) => {
          if (gambleTarget) this.gambleSubTab = gambleTarget;
          this.menuTab = 'gamble';
          this.menuScrollByTab.gamble = 0;
          safeRerenderMenu();
        },
        safeRerenderMenu
      );
    } else if (this.menuTab === 'gamble') {
      renderGambleTab(
        body,
        this.engine,
        this.gambleSubTab,
        (sub) => {
          this.gambleSubTab = sub;
          this.menuScrollByTab.gamble = 0;
          safeRerenderMenu();
        },
        safeRerenderMenu
      );
    } else if (this.menuTab === 'inventory') {
      renderInventoryTab(
        body,
        this.engine,
        this.inventoryFilter,
        (f) => {
          this.inventoryFilter = f;
          this.menuScrollByTab.inventory = 0;
          safeRerenderMenu();
        },
        (cardInstanceId) => {
          openScratchCardModal(cardInstanceId, this.engine, safeRerenderMenu);
        },
        () => {
          this.menuTab = 'cooking';
          this.menuScrollByTab.cooking = 0;
          safeRerenderMenu();
        },
        () => {
          this.menuTab = 'customise';
          this.menuScrollByTab.customise = 0;
          safeRerenderMenu();
        }
      );
    } else if (this.menuTab === 'cooking') {
      renderCookingTab(body, this.engine, safeRerenderMenu);
    } else if (this.menuTab === 'customise') {
      this.activeCustomiseViewer = renderCustomiseTab(body, this.engine, safeRerenderMenu);
    } else if (this.menuTab === 'upgrades') this.renderMetaUpgradesTab(body);
    else if (this.menuTab === 'codex') this.renderCodexTab(body);
    else if (this.menuTab === 'unlocks') this.renderUnlocksTab(body);
    else if (this.menuTab === 'stats') this.renderStatsTab(body);
    else {
      this.menuTab = 'play';
      this.renderPlaySetupTab(body);
    }

    const targetScroll = restoreScrollTop > 0 ? restoreScrollTop : (this.menuScrollByTab[this.menuTab] ?? 0);
    if (targetScroll > 0) {
      body.scrollTop = targetScroll;
      requestAnimationFrame(() => {
        body.scrollTop = targetScroll;
      });
    }
    body.addEventListener(
      'scroll',
      () => {
        this.menuScrollByTab[this.menuTab] = body.scrollTop;
      },
      { passive: true }
    );

    panel.querySelector('#btn-menu-back')?.addEventListener('click', () => {
      this.reopenPhoneOnTitle = false;
      this.engine.returnToTitle();
    });
    const backToPhone = () => {
      this.reopenPhoneOnTitle = true;
      this.engine.returnToTitle();
    };
    panel.querySelector('#btn-app-back-phone')?.addEventListener('click', backToPhone);
    panel.querySelector('#btn-phone-home-pill')?.addEventListener('click', backToPhone);
    panel.querySelector('#btn-menu-mute')?.addEventListener('click', () => {
      this.engine.toggleMute();
    });
    panel.querySelectorAll('.menu-header .tab-btn[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = (btn as HTMLElement).dataset.tab as MenuTab | undefined;
        if (!nextTab) return;
        this.engine.sound.playMenuClick();
        this.resetConfirmPending = false;
        if (nextTab !== this.menuTab) {
          this.menuScrollByTab[nextTab] = 0;
        }
        this.menuTab = nextTab;
        this.renderState('MENU');
      });
    });

    const seedInputEl = panel.querySelector('#input-seed') as HTMLInputElement | null;
    seedInputEl?.addEventListener('input', () => {
      this.engine.setSeedInput(seedInputEl.value, false);
    });
    seedInputEl?.addEventListener('change', () => {
      this.engine.setSeedInput(seedInputEl.value, true);
    });
    panel.querySelector('#btn-rand-seed')?.addEventListener('click', () => {
      this.engine.sound.playMenuClick();
      const nextSeed = randomSeedCode();
      if (seedInputEl) seedInputEl.value = nextSeed;
      this.engine.setSeedInput(nextSeed, true);
    });
    panel.querySelector('#btn-start-run')?.addEventListener('click', () => {
      if (this.engine.net.role === 'host') {
        this.engine.openMapSelect();
      } else {
        this.engine.openMapSelect();
      }
    });

    hydrateDetailedModelImages(panel);
  }

  private renderPlaySetupTab(container: HTMLDivElement): void {
    const isClient = this.engine.net.role === 'client';
    const activeDiff = isClient ? this.engine.net.hostDifficulty : this.engine.selectedDifficulty;
    const activeNight = isClient ? this.engine.net.hostNightMode : this.engine.nightMode;

    const diffCards = (Object.keys(DIFFICULTIES) as DifficultyId[])
      .map((id) => {
        const d = DIFFICULTIES[id];
        const sel = activeDiff === id ? 'selected' : '';
        return `
          <div class="select-card diff-card diff-${id} ${sel}" data-diff="${id}" title="${this.esc(d.description)}" style="${isClient ? 'opacity:0.75;cursor:default' : ''}">
            <div class="card-title-row">
              <span class="card-title">${d.name}</span>
              <span class="card-tag diff-badge">${d.badge}</span>
            </div>
            <div class="card-sub">${d.malteseName} • ${d.stipendjuMult}× 🎓</div>
          </div>
        `;
      })
      .join('');

    const classCards = (Object.keys(STUDENT_CLASSES) as ClassId[])
      .map((id) => {
        const c = STUDENT_CLASSES[id];
        const unlocked = this.engine.saveData.unlockedClasses.includes(id);
        const sel = unlocked && this.engine.selectedClass === id ? 'selected' : '';
        const wDef = WEAPONS[c.startingWeapon];
        const canAfford = this.engine.saveData.stipendju >= c.unlockCost;

        if (!unlocked) {
          const isChallengeClass = Boolean(c.unlockRequirement && c.unlockCost <= 0);
          return `
            <div class="select-card locked-class ${!isChallengeClass && canAfford ? 'can-unlock' : ''}" data-class="${id}" data-unlocked="0">
              <div class="card-title-row">
                <span class="card-title">🔒 ${this.esc(c.name.replace(' Student', ''))}</span>
                <span class="card-tag">${isChallengeClass ? 'CHALLENGE' : canAfford ? 'READY' : 'LOCKED'}</span>
              </div>
              <div style="margin-top:auto;padding-top:6px">
                ${
                  isChallengeClass
                    ? `<button class="btn-secondary" style="width:100%;padding:7px 10px;font-size:11px;opacity:0.85" disabled>
                        🔒 ${this.esc(c.unlockRequirement!)}
                      </button>`
                    : `<button class="btn-gold" data-unlock-class="${id}" style="width:100%;padding:7px 10px;font-size:12px" ${canAfford ? '' : 'disabled'}>
                        Unlock (${c.unlockCost.toLocaleString('en-US')} 🎓)
                      </button>`
                }
              </div>
            </div>
          `;
        }

        const mEntry = getClassMasteryEntry(this.engine.saveData, id);
        const mProg = getMasteryProgress(mEntry.xp);
        const altDef = CLASS_ALT_SPECIALS[id];
        const altToggleHtml =
          mEntry.level >= 5
            ? `<button type="button" class="alt-special-toggle ${mEntry.useAltSpecial ? 'is-alt' : ''}" data-toggle-alt-special="${id}" title="${this.esc(altDef.desc)}">
                ${mEntry.useAltSpecial ? `⚡ Alt Lv.5: ${this.esc(altDef.name)}` : `★ Std Special (Swap → ${this.esc(altDef.name)})`}
              </button>`
            : '';

        return `
          <div class="select-card ${sel}" data-class="${id}" data-unlocked="1" title="${this.esc(`${c.institute} — ${c.description}`)}">
            <div class="card-title-row">
              <span class="card-title ${mEntry.level >= 10 ? 'mastery-crown' : ''}">${mEntry.level >= 10 ? '👑 ' : ''}${this.esc(c.name.replace(' Student', ''))}</span>
              <img class="shop-icon-img" style="width:30px;height:30px" src="${wDef.icon}" data-model-key="${c.startingWeapon}" alt="${this.esc(wDef.name)}" />
            </div>
            <div class="card-sub">${this.esc(c.subtitle)}</div>
            <div style="font-size:11px;color:#ffd94a;margin-top:2px">
              Skill: <strong>${this.esc(mEntry.useAltSpecial ? altDef.name : c.activeName)}</strong>
            </div>
            <div class="mastery-bar-wrap">
              <div class="mastery-meta-row">
                <span>Mastery Lv.${mEntry.level}/10</span>
                <span>${mEntry.level >= 10 ? 'MAX' : `${Math.round(mProg.pct)}%`}</span>
              </div>
              <div class="mastery-track"><div class="mastery-fill" style="width:${mProg.pct}%"></div></div>
              <div class="mastery-perks-strip">
                <span class="mastery-perk-chip ${mEntry.level >= 3 ? 'unlocked' : ''}">Lv.3 Relic Lv.2</span>
                <span class="mastery-perk-chip ${mEntry.level >= 7 ? 'unlocked' : ''}">Lv.7 +1 Reroll</span>
                <span class="mastery-perk-chip ${mEntry.level >= 10 ? 'unlocked' : ''}">Lv.10 +8% Crit</span>
              </div>
            </div>
            ${altToggleHtml}
          </div>
        `;
      })
      .join('');

    const cp = this.engine.saveData.activeCheckpoint;
    const cpModeTag = cp
      ? cp.isDailyChallenge
        ? ' • 📅 Daily'
        : cp.endlessMode || cp.gameMode === 'endless'
          ? ' • ∞ Endless'
          : cp.gameMode
            ? ` • ${GAME_MODES[cp.gameMode]?.label ?? ''}`
            : ''
      : '';
    const cpMealTag = cp?.activeDishId && DISH_RECIPES[cp.activeDishId] ? ` • 🍽️ ${DISH_RECIPES[cp.activeDishId].name}` : '';
    const checkpointBanner =
      cp && !cp.consumed && !isClient && this.engine.net.role === 'solo'
        ? `
          <div class="select-card mm-checkpoint-banner" style="margin-bottom:12px;border-color:#DFAF39;background:rgba(164,71,53,0.22);flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;cursor:default">
            <div>
              <div class="card-title">🔄 Interrupted Commute Found (Lv.${cp.level} • ${this.esc(MAP_CONFIGS[cp.mapId].name)}${this.esc(cpModeTag)}${this.esc(cpMealTag)})</div>
              <div class="card-desc">Recover your interrupted solo run safely without re-rolling rewards.</div>
            </div>
            <div style="display:flex;gap:8px">
              <button class="btn-gold" id="btn-resume-checkpoint" style="padding:7px 14px;font-size:12.5px">Resume Run</button>
              <button class="btn-secondary" id="btn-discard-checkpoint" style="padding:7px 12px;font-size:12px">Discard</button>
            </div>
          </div>
        `
        : '';

    const daily = getDailyChallengeSpec();
    const dailyRec = this.engine.saveData.dailyBest?.dateKey === daily.dateKey ? this.engine.saveData.dailyBest : null;
    const dailyCompleted = Boolean(dailyRec?.completed);
    const nowUtc = new Date();
    const nextMidnight = Date.UTC(nowUtc.getUTCFullYear(), nowUtc.getUTCMonth(), nowUtc.getUTCDate() + 1);
    const remSec = Math.max(0, Math.floor((nextMidnight - nowUtc.getTime()) / 1000));
    const remH = String(Math.floor(remSec / 3600)).padStart(2, '0');
    const remM = String(Math.floor((remSec % 3600) / 60)).padStart(2, '0');
    const dailyModeLabel = GAME_MODES[daily.gameMode].label;
    const dailyCard = `
      <div class="daily-challenge-card">
        <div style="flex:1;min-width:220px">
          <div class="card-title" style="font-size:15px">📅 Il-Vjaġġ tal-Ġurnata (${this.esc(daily.dateKey)})</div>
          <div class="card-desc">Daily challenge • <strong>+60% 🎓</strong> • Resets in <strong>${remH}h ${remM}m</strong></div>
          <div class="daily-badge-row">
            <span class="daily-pill">📍 ${this.esc(MAP_CONFIGS[daily.mapId].name)}</span>
            <span class="daily-pill">⏱️ ${this.esc(dailyModeLabel)}</span>
            <span class="daily-pill">🎓 ${this.esc(STUDENT_CLASSES[daily.classId].name.replace(' Student', ''))}</span>
            <span class="daily-pill">⚡ ${this.esc(DIFFICULTIES[daily.difficulty].name)}</span>
            ${daily.nightMode ? '<span class="daily-pill">🌙 Night</span>' : ''}
            ${dailyRec ? `<span class="daily-pill" style="color:#4af29d">${dailyCompleted ? '✓ Completed' : 'Best'}: ${dailyRec.bestScore.toLocaleString()}</span>` : ''}
          </div>
        </div>
        <button class="btn-gold" id="btn-play-daily" ${isClient || dailyCompleted ? 'disabled' : ''}>
          ${dailyCompleted ? '✓ Completed Today' : 'Play Daily →'}
        </button>
      </div>
    `;

    const activeMutators = isClient ? this.engine.net.hostMutators : this.engine.selectedMutators;
    const mutFx = computeMutatorEffects(activeMutators);
    const mutBonusPct = Math.round((mutFx.stipendjuMult - 1) * 100);
    const mutCards = (Object.keys(RUN_MUTATORS) as MutatorId[])
      .map((mid) => {
        const m = RUN_MUTATORS[mid];
        const on = activeMutators.includes(mid);
        return `
          <div class="mutator-card ${on ? 'selected' : ''}" data-mutator="${mid}" style="${isClient ? 'opacity:0.72;cursor:default' : ''}">
            <div class="card-title-row">
              <span class="card-title" style="font-size:13px">${m.icon} ${this.esc(m.name)}</span>
              <span class="card-tag" style="color:${on ? '#ffd94a' : '#8da6bf'}">+${m.stipendjuBonusPct}% 🎓</span>
            </div>
            <div class="card-desc" style="margin-top:3px">${this.esc(m.description)}</div>
          </div>
        `;
      })
      .join('');

    const unlockedMods = this.engine.saveData.unlockedCardMods ?? [];
    const equippedMods = this.engine.saveData.equippedCardMods ?? [];
    const modCards = (Object.keys(TAL_LINJA_MODS) as TalLinjaModId[])
      .map((modId) => {
        const mod = TAL_LINJA_MODS[modId];
        const owned = unlockedMods.includes(modId);
        const equipped = equippedMods.includes(modId);
        return `
          <div class="card-mod-card ${equipped ? 'equipped' : ''} ${owned ? '' : 'locked'}" data-card-mod="${modId}">
            <div class="card-title-row">
              <div style="display:flex;align-items:center;gap:8px;min-width:0">
                <img class="shop-icon-img detailed-only-thumb" style="width:32px;height:32px;flex-shrink:0" data-model-key="${modId}" alt="" />
                <span class="card-title" style="font-size:13px">${mod.icon} ${this.esc(mod.name)}</span>
              </div>
              <span class="card-tag" style="color:${equipped ? '#ffd94a' : owned ? '#4cc9a7' : '#e5c69b'}">
                ${equipped ? 'EQUIPPED' : owned ? 'EQUIP' : `${mod.cost} 🎓`}
              </span>
            </div>
            <div class="card-desc" style="margin-top:2px">${this.esc(mod.description)}</div>
          </div>
        `;
      })
      .join('');

    container.innerHTML = `
      ${checkpointBanner}
      ${dailyCard}
      <div class="section-label">Difficulty ${isClient ? '(Host)' : ''}</div>
      <div class="grid-4">${diffCards}</div>
      <div class="select-card night-toggle-card ${activeNight ? 'selected' : ''}" id="card-night-toggle" style="margin-bottom:14px;flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap;${isClient ? 'opacity:0.75;cursor:default' : ''}">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <span class="card-title">🌙 Night Mode</span>
          <span class="card-desc">Moonlit Streets • Flashlight 1.25× Cone DMG • 2× Enemy DMG & Spawns • +50% 🎓</span>
        </div>
        <span class="card-tag" style="color:${activeNight ? '#ffd94a' : '#b6c7d9'}">${activeNight ? 'ON' : 'OFF'}</span>
      </div>
      <div class="section-label">MCAST Course</div>
      <div class="grid-3">${classCards}</div>
      <div class="section-label" style="margin-top:14px">💳 Tal-Linja Card Mods (${equippedMods.length}/2 Equipped)</div>
      <div class="card-mod-grid">${modCards}</div>
      <div class="section-label" style="margin-top:14px">🔥 Xirokk Heat — Run Mutators ${mutBonusPct > 0 ? `(+${mutBonusPct}% 🎓 • +${Math.round(mutFx.luckBonus * 100)}% Luck)` : '(Optional Challenge)'}</div>
      <div class="mutator-grid">${mutCards}</div>
    `;

    container.querySelectorAll('[data-card-mod]').forEach((el) => {
      el.addEventListener('click', () => {
        const modId = (el as HTMLElement).dataset.cardMod as TalLinjaModId | undefined;
        if (!modId) return;
        if (this.engine.saveData.unlockedCardMods?.includes(modId)) {
          this.engine.toggleCardMod(modId);
        } else {
          this.engine.unlockCardMod(modId);
        }
      });
    });

    container.querySelector('#btn-resume-checkpoint')?.addEventListener('click', () => {
      this.engine.resumeFromCheckpoint();
    });
    container.querySelector('#btn-discard-checkpoint')?.addEventListener('click', () => {
      this.engine.discardActiveCheckpoint();
    });
    container.querySelector('#btn-play-daily')?.addEventListener('click', () => {
      this.engine.startDailyChallenge();
    });

    if (!isClient) {
      container.querySelectorAll('[data-diff]').forEach((el) => {
        el.addEventListener('click', () => {
          this.engine.sound.playMenuClick();
          this.engine.setSelectedDifficulty((el as HTMLElement).dataset.diff as DifficultyId);
          this.renderState('MENU');
        });
      });
      container.querySelector('#card-night-toggle')?.addEventListener('click', () => {
        this.engine.sound.playMenuClick();
        this.engine.setNightMode(!this.engine.nightMode);
      });
      container.querySelectorAll('[data-mutator]').forEach((el) => {
        el.addEventListener('click', () => {
          const mid = (el as HTMLElement).dataset.mutator as MutatorId | undefined;
          if (mid) this.engine.toggleMutator(mid);
        });
      });
    }
    container.querySelectorAll('[data-class]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('[data-unlock-class], [data-toggle-alt-special]')) return;
        const card = el as HTMLElement;
        if (card.dataset.unlocked !== '1') return;
        this.engine.sound.playMenuClick();
        this.engine.setSelectedClass(card.dataset.class as ClassId);
        this.renderState('MENU');
      });
    });
    container.querySelectorAll('[data-toggle-alt-special]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const cid = (btn as HTMLElement).dataset.toggleAltSpecial as ClassId;
        this.engine.toggleClassAltSpecial(cid);
      });
    });
    container.querySelectorAll('[data-unlock-class]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const cid = (btn as HTMLElement).dataset.unlockClass as ClassId;
        this.engine.unlockClass(cid);
      });
    });
  }

  private renderCoopTab(container: HTMLDivElement): void {
    const net = this.engine.net;
    const isClient = net.role === 'client';
    const activeMap = isClient ? net.hostMapId : this.engine.selectedMap;
    const activeMode = isClient ? net.hostGameMode : this.engine.selectedGameMode;
    const activeDiff = isClient ? net.hostDifficulty : this.engine.selectedDifficulty;
    const activeNight = isClient ? net.hostNightMode : this.engine.nightMode;

    const mapBtns = MAP_ORDER.map((id) => {
      const unlocked = this.engine.isMapUnlocked(id);
      return `<button class="speed-pill-btn ${activeMap === id ? 'active' : ''} ${unlocked ? '' : 'is-locked'}" data-room-map="${id}" ${isClient || !unlocked ? 'disabled' : ''}>${unlocked ? '' : '🔒 '}${MAP_CONFIGS[id].name}</button>`;
    }).join('');

    const stdModeBtns = (Object.keys(GAME_MODES) as GameModeId[])
      .filter((gmId) => !isFunSurvivalMode(gmId))
      .map((gmId) => {
        const gm = GAME_MODES[gmId];
        return `<button class="speed-pill-btn ${activeMode === gmId ? 'active' : ''}" data-room-mode="${gmId}" ${isClient ? 'disabled' : ''}>${gm.icon} ${this.esc(gm.label)}</button>`;
      })
      .join('');
    const funModeBtns = (Object.keys(GAME_MODES) as GameModeId[])
      .filter((gmId) => isFunSurvivalMode(gmId))
      .map((gmId) => {
        const gm = GAME_MODES[gmId];
        return `<button class="speed-pill-btn ${activeMode === gmId ? 'active' : ''}" data-room-mode="${gmId}" ${isClient ? 'disabled' : ''}>${gm.icon} ${this.esc(gm.shortLabel)}</button>`;
      })
      .join('');
    const modeBtns = `
      <div style="display:flex;flex-wrap:wrap;gap:6px;width:100%">${stdModeBtns}</div>
      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;width:100%;margin-top:6px;padding-top:6px;border-top:1px dashed rgba(255,255,255,0.14)">
        <span style="font-size:11px;font-weight:800;color:#70d6ff;letter-spacing:0.4px">🎉 GĦAL PJAĊIR (0 Money • Unlock Rewards):</span>
        ${funModeBtns}
      </div>
    `;

    const diffBtns = (Object.keys(DIFFICULTIES) as DifficultyId[])
      .map(
        (id) =>
          `<button class="speed-pill-btn ${activeDiff === id ? 'active' : ''}" data-room-diff="${id}" ${isClient ? 'disabled' : ''}>${DIFFICULTIES[id].name}</button>`
      )
      .join('');

    const roomMutators = isClient ? net.hostMutators : this.engine.selectedMutators;
    const roomMutBtns = (Object.keys(RUN_MUTATORS) as MutatorId[])
      .map((mid) => {
        const m = RUN_MUTATORS[mid];
        return `<button class="speed-pill-btn ${roomMutators.includes(mid) ? 'active' : ''}" data-room-mutator="${mid}" ${isClient ? 'disabled' : ''}>${m.icon} ${this.esc(m.name)}</button>`;
      })
      .join('');

    const classOpts = this.engine.saveData.unlockedClasses
      .map(
        (cid) =>
          `<button class="speed-pill-btn ${this.engine.selectedClass === cid ? 'active' : ''}" data-room-class="${cid}">${STUDENT_CLASSES[cid].name.replace(' Student', '')}</button>`
      )
      .join('');
    const selCls = STUDENT_CLASSES[this.engine.selectedClass];
    const selWpn = WEAPONS[selCls.startingWeapon];
    const selRel = RELICS[selCls.startingRelic];

    const rosterHtml =
      net.members.length === 0
        ? `<div class="card-desc">No active room yet. Host a room or enter your friend's code!</div>`
        : net.members
            .map(
              (m) => `
          <div class="roster-row">
            <span>${m.isHost ? '👑 ' : '🎓 '}${this.esc(m.name)}</span>
            <span style="color:#34d6c4">${STUDENT_CLASSES[m.classId].name}</span>
          </div>
        `
            )
            .join('');

    container.innerHTML = `
      <div class="section-label">Serverless Browser-to-Browser Co-op (Up to 8 MCAST Students)</div>
      <div class="select-card" style="margin-bottom:14px;cursor:default">
        <div class="card-title-row">
          <span class="card-title">Your Student Nickname</span>
          <span class="card-tag" style="color:#34d6c4">${this.esc(net.statusText || 'Ready')}</span>
        </div>
        <div style="display:flex;gap:10px;align-items:center;margin-top:6px;flex-wrap:wrap">
          <input class="seed-input" id="input-nick" value="${this.esc(this.engine.playerName)}" maxlength="18" style="width:210px" />
          <span class="card-desc">Co-op rules: Global Pause • Local Settings • Speed-up disabled (1x) • Run Unfocused locked ON.</span>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:14px">
        <div class="select-card" style="cursor:default">
          <div class="card-title-row">
            <span class="card-title">Host a Room</span>
            <span class="card-tag">${net.role === 'host' ? `${net.members.length}/8` : 'Host'}</span>
          </div>
          <div class="card-desc">Generate a room code and share it directly.</div>
          ${
            net.role === 'host'
              ? `
            <div class="room-code-display">${this.esc(net.roomCode)}</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button class="btn-secondary" id="btn-copy-code">Copy Code</button>
              <button class="btn-secondary" id="btn-copy-link">Copy Invite Link</button>
              <button class="btn-secondary" id="btn-leave-room" style="border-color:#d63c3c;color:#ff9494">Close Room</button>
            </div>
          `
              : `
            <div style="margin-top:10px">
              <button class="btn-gold" id="btn-host-room" ${net.isConnecting ? 'disabled' : ''}>Create Room Code</button>
            </div>
          `
          }
        </div>

        <div class="select-card" style="cursor:default">
          <div class="card-title-row">
            <span class="card-title">Join Friend's Room</span>
            <span class="card-tag">${net.role === 'client' ? 'Connected' : 'Client'}</span>
          </div>
          <div class="card-desc">Enter the 5-character code from your friend to join their commute.</div>
          <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
            <input class="seed-input" id="input-join-code" placeholder="E.g. M8K4P" value="${this.esc(this.engine.joinRoomInput)}" maxlength="8" style="text-transform:uppercase;width:140px" />
            ${
              net.role === 'client'
                ? `<button class="btn-secondary" id="btn-leave-room-client" style="border-color:#d63c3c;color:#ff9494">Leave Room</button>`
                : `<button class="btn-primary" id="btn-join-room" style="padding:10px 22px;font-size:15px" ${net.isConnecting ? 'disabled' : ''}>Join Room</button>`
            }
          </div>
        </div>
      </div>

      <div class="select-card" style="margin-bottom:14px;cursor:default">
        <div class="card-title-row">
          <span class="card-title">Room Settings ${isClient ? '(Synced from Host)' : '(Adjust Directly in Room)'}</span>
          <button class="speed-pill-btn ${activeNight ? 'active' : ''}" id="btn-room-night" ${isClient ? 'disabled' : ''}>
            🌙 Night Mode: ${activeNight ? 'ON' : 'OFF'}
          </button>
        </div>
        <div class="card-sub" style="margin-top:4px">Malta Location</div>
        <div class="speed-pill-row" style="grid-template-columns:repeat(auto-fit,minmax(120px,1fr))">${mapBtns}</div>
        <div class="card-sub" style="margin-top:6px">Game Mode</div>
        <div class="speed-pill-row" style="grid-template-columns:repeat(auto-fit,minmax(105px,1fr))">${modeBtns}</div>
        <div class="card-sub" style="margin-top:6px">Difficulty</div>
        <div class="speed-pill-row" style="grid-template-columns:repeat(4,1fr)">${diffBtns}</div>
        <div class="card-sub" style="margin-top:6px">Xirokk Mutators</div>
        <div class="speed-pill-row" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr))">${roomMutBtns}</div>
        <div class="card-sub" style="margin-top:6px">Your MCAST Course</div>
        <div class="speed-pill-row" style="grid-template-columns:repeat(auto-fit,minmax(95px,1fr))">${classOpts}</div>
        <div class="coop-class-preview">
          <div style="display:flex;align-items:center;gap:8px">
            <img class="shop-icon-img" style="width:32px;height:32px" src="${selWpn.icon}" data-model-key="${selCls.startingWeapon}" alt="${this.esc(selWpn.name)}" />
            <div>
              <div style="font-size:12.5px;font-weight:800;color:#ffffff">${this.esc(selCls.name)} <span style="color:#ffd94a">• ${this.esc(selCls.subtitle)}</span></div>
              <div style="font-size:11px;color:#34d6c4;font-weight:700">Starts: ${this.esc(selWpn.name)} & ${this.esc(selRel.name)}</div>
            </div>
          </div>
          <div style="font-size:11px;color:#d8e6f2;margin-top:4px;line-height:1.35">${this.esc(selCls.description)}</div>
          <div style="font-size:11px;color:#ffd94a;margin-top:2px;line-height:1.3"><strong>Skill (E): ${this.esc(selCls.activeName)}</strong> — ${this.esc(selCls.activeDesc)}</div>
        </div>
      </div>

      <div class="section-label">Lobby Roster</div>
      <div class="lobby-roster">${rosterHtml}</div>
    `;

    const nickEl = container.querySelector('#input-nick') as HTMLInputElement;
    nickEl?.addEventListener('change', () => this.engine.setPlayerName(nickEl.value));

    const joinCodeEl = container.querySelector('#input-join-code') as HTMLInputElement;
    joinCodeEl?.addEventListener('input', () => {
      this.engine.joinRoomInput = joinCodeEl.value.toUpperCase();
    });

    container.querySelector('#btn-host-room')?.addEventListener('click', () => {
      this.engine.sound.playMenuClick();
      this.engine.setPlayerName(nickEl.value);
      net.hostRoom(
        this.engine.playerName,
        this.engine.selectedClass,
        this.engine.selectedDifficulty,
        this.engine.seedInput,
        this.engine.selectedMap,
        this.engine.nightMode,
        getClassCustomisation(this.engine.saveData, this.engine.selectedClass),
        this.engine.selectedMutators,
        this.engine.selectedGameMode
      );
    });

    container.querySelector('#btn-join-room')?.addEventListener('click', () => {
      this.engine.sound.playMenuClick();
      this.engine.setPlayerName(nickEl.value);
      net.joinRoom(
        joinCodeEl.value,
        this.engine.playerName,
        this.engine.selectedClass,
        getClassCustomisation(this.engine.saveData, this.engine.selectedClass)
      );
    });

    container.querySelectorAll('[data-room-map]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (isClient) return;
        const mid = (btn as HTMLElement).dataset.roomMap as MapId;
        if (!this.engine.isMapUnlocked(mid)) return;
        this.engine.sound.playMenuClick();
        this.engine.setSelectedMap(mid);
      });
    });

    container.querySelectorAll('[data-room-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (isClient) return;
        this.engine.sound.playMenuClick();
        this.engine.setSelectedGameMode((btn as HTMLElement).dataset.roomMode as GameModeId);
        this.renderState('MENU');
      });
    });

    container.querySelectorAll('[data-room-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (isClient) return;
        this.engine.sound.playMenuClick();
        this.engine.setSelectedDifficulty((btn as HTMLElement).dataset.roomDiff as DifficultyId);
        this.renderState('MENU');
      });
    });

    container.querySelector('#btn-room-night')?.addEventListener('click', () => {
      if (isClient) return;
      this.engine.sound.playMenuClick();
      this.engine.setNightMode(!this.engine.nightMode);
    });

    container.querySelectorAll('[data-room-mutator]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (isClient) return;
        const mid = (btn as HTMLElement).dataset.roomMutator as MutatorId | undefined;
        if (mid) this.engine.toggleMutator(mid);
      });
    });

    container.querySelectorAll('[data-room-class]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.sound.playMenuClick();
        this.engine.setSelectedClass((btn as HTMLElement).dataset.roomClass as ClassId);
        this.renderState('MENU');
      });
    });

    container.querySelector('#btn-copy-code')?.addEventListener('click', () => {
      void navigator.clipboard?.writeText(net.roomCode);
      const btn = container.querySelector('#btn-copy-code') as HTMLButtonElement;
      if (btn) btn.textContent = 'Copied!';
    });

    container.querySelector('#btn-copy-link')?.addEventListener('click', () => {
      void navigator.clipboard?.writeText(net.getInviteUrl());
      const btn = container.querySelector('#btn-copy-link') as HTMLButtonElement;
      if (btn) btn.textContent = 'Link Copied!';
    });

    container.querySelector('#btn-leave-room')?.addEventListener('click', () => net.leaveRoom());
    container.querySelector('#btn-leave-room-client')?.addEventListener('click', () => net.leaveRoom());
  }

  private renderMetaUpgradesTab(container: HTMLDivElement): void {
    const cards = (Object.keys(META_UPGRADES) as MetaUpgradeId[])
      .map((id) => {
        const u = META_UPGRADES[id];
        const rank = this.engine.saveData.metaUpgrades[id] ?? 0;
        const maxed = rank >= u.maxRank;
        const cost = getMetaUpgradeCost(id, this.engine.saveData);
        const canAfford = this.engine.saveData.stipendju >= cost && !maxed;

        let dotsHtml = '<div class="rank-dots">';
        for (let d = 0; d < u.maxRank; d++) {
          dotsHtml += `<span class="rank-dot ${d < rank ? 'filled' : ''}"></span>`;
        }
        dotsHtml += '</div>';

        return `
          <div class="select-card" style="cursor:default">
            <div class="card-title-row">
              <div style="display:flex;align-items:center;gap:8px;min-width:0">
                <img class="shop-icon-img detailed-only-thumb" style="width:36px;height:36px;flex-shrink:0" data-model-key="${id}" alt="" />
                <span class="card-title">${this.esc(u.name)}</span>
              </div>
              ${dotsHtml}
            </div>
            <div class="card-sub">${this.esc(u.subtitle)}</div>
            <div class="card-desc">${this.esc(u.description)}</div>
            <div style="margin-top:auto;padding-top:8px">
              <button class="btn-secondary" style="width:100%" data-buy-meta="${id}" ${!canAfford ? 'disabled' : ''}>
                ${maxed ? '★ MAXED' : `Upgrade • ${cost} 🎓`}
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="section-label">Permanent MCAST Stipendju Upgrades (Costs scale with total unlocked ranks)</div>
      <div class="grid-3">${cards}</div>
      <div class="select-card" style="margin-top:18px;border-color:rgba(214,60,60,0.5);cursor:default">
        <div class="card-title-row">
          <span class="card-title" style="color:#ff9494">Save Management</span>
          <span class="card-tag">Local Storage</span>
        </div>
        <div class="card-desc">Reset your entire progression, Stipendju balance, unlocked classes, and Codex back to a clean start.</div>
        <div style="display:flex;gap:10px;margin-top:8px;flex-wrap:wrap">
          ${
            this.resetConfirmPending
              ? `
            <button class="btn-secondary" id="btn-confirm-reset" style="border-color:#ff4538;background:rgba(168,28,28,0.85);color:#ffffff">Confirm Wipe Everything?</button>
            <button class="btn-secondary" id="btn-cancel-reset">Cancel</button>
          `
              : `<button class="btn-secondary" id="btn-request-reset" style="border-color:#d63c3c;color:#ff9494">Reset Save Data</button>`
          }
        </div>
      </div>
    `;

    container.querySelectorAll('[data-buy-meta]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.buyMeta as MetaUpgradeId;
        this.menuScrollByTab.upgrades = container.scrollTop;
        this.engine.buyMetaUpgrade(id);
      });
    });

    container.querySelector('#btn-request-reset')?.addEventListener('click', () => {
      this.resetConfirmPending = true;
      this.renderState('MENU');
    });
    container.querySelector('#btn-cancel-reset')?.addEventListener('click', () => {
      this.resetConfirmPending = false;
      this.renderState('MENU');
    });
    container.querySelector('#btn-confirm-reset')?.addEventListener('click', () => {
      this.resetConfirmPending = false;
      resetShopGambleUiState();
      resetCustomiseUiState();
      resetQuestsUiState();
      this.engine.resetSaveFromScratch();
    });
  }

  private renderCodexTab(container: HTMLDivElement): void {
    const discBeggars = new Set(this.engine.saveData.discoveredBeggars);
    const beggarHtml = (Object.keys(BEGGARS) as BeggarType[])
      .map((t) => {
        const b = BEGGARS[t];
        const known = discBeggars.has(t);
        const mapNames = b.maps.map((m) => MAP_CONFIGS[m].name.split('—')[0].trim()).join(' • ');
        return `
          <div class="select-card ${known ? '' : 'locked-class'}" ${known ? `data-codex-enemy="${t}"` : 'title="Encounter on Malta maps to unlock"'}>
            <div class="card-title-row">
              <span class="card-title">${known ? this.esc(b.name) : '???'}</span>
              <span class="card-tag">${b.isBoss ? 'BOSS' : this.esc(mapNames)}</span>
            </div>
            <div class="card-sub">${known ? this.esc(b.title) : `Found in: ${this.esc(mapNames)}`}</div>
            <div class="card-desc">
              ${known ? `${this.esc(b.attireDesc)}<br><strong style="color:#ffd94a">Click to inspect 3D model & scaling →</strong>` : 'Unknown Malta encounter — play maps to discover.'}
            </div>
          </div>
        `;
      })
      .join('');

    const historyHtml =
      this.engine.saveData.runHistory.length === 0
        ? `<div class="card-desc">No commutes recorded yet. Start across Malta!</div>`
        : this.engine.saveData.runHistory
            .slice(0, 6)
            .map((r) => {
              const mapLabel = r.mapId ? MAP_CONFIGS[r.mapId].name : 'Valletta';
              return `
          <div class="select-card" style="cursor:default">
            <div class="card-title-row">
              <span class="card-title">${r.victory ? '🚌 Extracted' : '💸 Cornered'} • ${this.esc(mapLabel)}</span>
              <span class="card-tag">Score ${r.score}</span>
            </div>
            <div class="card-desc">
              ${DIFFICULTIES[r.difficulty].name}${r.nightMode ? ' 🌙' : ''} • ${STUDENT_CLASSES[r.classId].name} • Kills ${r.kills} • +${r.stipendjuEarned} 🎓
            </div>
          </div>
        `;
            })
            .join('');

    container.innerHTML = `
      <div class="section-label">Malta Codex — Discovered Encounters (${discBeggars.size}/${Object.keys(BEGGARS).length})</div>
      <div class="grid-2" style="margin-bottom:16px">${beggarHtml}</div>
      <div class="section-label">Recent Commutes (Runs: ${this.engine.saveData.totalRuns} • Wins: ${this.engine.saveData.totalVictories})</div>
      <div class="grid-3">${historyHtml}</div>
    `;

    container.querySelectorAll('[data-codex-enemy]').forEach((el) => {
      el.addEventListener('click', () => {
        const type = (el as HTMLElement).dataset.codexEnemy as BeggarType;
        this.openCodexEnemyModal(type);
      });
    });
  }

  private openCodexEnemyModal(type: BeggarType): void {
    this.closeInspectorModal();
    const def = BEGGARS[type];
    const mapList = def.maps.map((m) => MAP_CONFIGS[m].name).join(' • ');
    const phrasesHtml = def.phrases.map((p) => `<span class="stat-chip">"${this.esc(p)}"</span>`).join('');

    const modal = document.createElement('div');
    modal.className = 'modal-overlay ui-interactive';
    modal.style.zIndex = '50';
    modal.innerHTML = `
      <div class="modal-box" style="max-width:740px">
        <div class="modal-header" style="margin-bottom:12px">
          <div class="modal-title">${this.esc(def.name)}</div>
          <div class="modal-sub">${this.esc(def.title)} • ${def.isBoss ? 'BOSS' : 'Malta Enemy'}</div>
        </div>
        <div class="codex-modal-grid">
          <div>
            <div class="codex-3d-stage" id="codex-3d-stage"></div>
            <div style="text-align:center;font-size:11px;color:#b6c7d9;margin-top:6px">Drag to rotate in 3D</div>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;text-align:left">
            <div class="card-stat-preview" style="margin-top:0">
              Base Ħajja: ${def.maxHp} • Damage: ${def.contactDamage} • Speed: ${def.speed.toFixed(1)}
            </div>
            <div style="font-size:12.5px;color:#ffd94a;font-weight:700">Scaling: ${this.esc(def.scalingNote)}</div>
            <div style="font-size:12.5px;color:#34d6c4;font-weight:700">Found In: ${this.esc(mapList)}</div>
            <div style="font-size:13px;color:#e6f2ff;line-height:1.4">${this.esc(def.codexLore)}</div>
            <div style="font-size:12px;color:#b6c7d9">Attire: ${this.esc(def.attireDesc)}</div>
            <div style="font-size:11px;font-weight:800;color:#f5c644;margin-top:4px">Signature Phrases:</div>
            <div style="display:flex;gap:5px;flex-wrap:wrap">${phrasesHtml}</div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn-secondary" id="btn-close-codex-modal">Close Inspector</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    this.activeInspectorModal = modal;

    const onKeyDown = (e: KeyboardEvent) => {
      if (!modal.isConnected) return;
      if (e.key === 'Escape' || e.code === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        e.stopPropagation();
        this.closeInspectorModal();
        return;
      }
      if (['Enter', 'NumpadEnter', 'Space', 'KeyP'].includes(e.code)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        e.stopPropagation();
      }
    };
    this.activeInspectorKeyHandler = onKeyDown;
    window.addEventListener('keydown', onKeyDown, true);

    const stage = modal.querySelector('#codex-3d-stage') as HTMLDivElement;
    const rect = stage.getBoundingClientRect();
    const w = Math.max(120, Math.round(rect.width || 240));
    const h = Math.max(120, Math.round(rect.height || 240));
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      stage.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:center;height:100%;padding:12px;text-align:center;color:#b6c7d9;font-size:11.5px;">3D Inspector unavailable</div>';
    }

    if (renderer) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      stage.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 30);
      camera.position.set(0, def.isBoss ? 2.4 : 1.9, def.isBoss ? 5.2 : 3.9);
      camera.lookAt(0, def.isBoss ? 1.25 : 0.9, 0);

      scene.add(new THREE.HemisphereLight(0xfff6dc, 0x3b6e8c, 1.0));
      const key = new THREE.DirectionalLight(0xfff1cc, 1.45);
      key.position.set(3, 5, 4);
      scene.add(key);

      const pedGeo = new THREE.CylinderGeometry(1.15, 1.25, 0.2, 24);
      const pedMat = new THREE.MeshStandardMaterial({ color: 0xdcc59b, roughness: 0.78 });
      const ped = new THREE.Mesh(pedGeo, pedMat);
      ped.position.y = -0.1;
      scene.add(ped);

      const actor = createBeggarMesh(type);
      scene.add(actor.root);

      let dragging = false;
      let lastX = 0;
      let yaw = 0.35;
      let autoSpin = true;
      let disposed = false;

      const onPointerDown = (e: PointerEvent) => {
        dragging = true;
        autoSpin = false;
        lastX = e.clientX;
        try {
          renderer?.domElement.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      };
      const onPointerMove = (e: PointerEvent) => {
        if (!dragging) return;
        const dx = e.clientX - lastX;
        lastX = e.clientX;
        yaw += dx * 0.014;
      };
      const stopDrag = () => {
        dragging = false;
      };
      const domEl = renderer.domElement;
      domEl.addEventListener('pointerdown', onPointerDown);
      domEl.addEventListener('pointermove', onPointerMove);
      domEl.addEventListener('pointerup', stopDrag);
      domEl.addEventListener('pointercancel', stopDrag);
      domEl.addEventListener('lostpointercapture', stopDrag);

      let rafId = 0;
      let lastT = performance.now();
      const animate = (now: number) => {
        if (disposed) return;
        const dt = Math.min(0.05, (now - lastT) / 1000);
        lastT = now;
        if (autoSpin) yaw += dt * 0.65;
        actor.bodyGroup.rotation.y = yaw;
        if (actor.bossRing) actor.bossRing.rotation.z += dt * 1.4;
        renderer!.render(scene, camera);
        rafId = requestAnimationFrame(animate);
      };
      rafId = requestAnimationFrame(animate);

      this.activeCodexViewer = {
        dispose: () => {
          disposed = true;
          cancelAnimationFrame(rafId);
          domEl.removeEventListener('pointerdown', onPointerDown);
          domEl.removeEventListener('pointermove', onPointerMove);
          domEl.removeEventListener('pointerup', stopDrag);
          domEl.removeEventListener('pointercancel', stopDrag);
          domEl.removeEventListener('lostpointercapture', stopDrag);
          disposeCharacterVisual(actor);
          pedGeo.dispose();
          pedMat.dispose();
          renderer!.dispose();
          renderer!.forceContextLoss();
          domEl.remove();
        },
      };
    }

    modal.querySelector('#btn-close-codex-modal')?.addEventListener('click', () => this.closeInspectorModal());
    modal.addEventListener('click', (e) => {
      if (e.target === modal) this.closeInspectorModal();
    });
  }

  private renderUnlocksTab(container: HTMLDivElement): void {
    const save = this.engine.saveData;
    const discW = new Set(save.discoveredWeapons);
    const discR = new Set(save.discoveredRelics);
    const discE = new Set(save.discoveredEvolutions);

    const weaponCards = (Object.keys(WEAPONS) as WeaponId[])
      .map((id) => {
        const w = WEAPONS[id];
        const unlocked = isWeaponUnlocked(id, save) && discW.has(id);
        return `
          <div class="unlock-tile ${unlocked ? '' : 'locked'}" ${unlocked ? `data-unlock-wpn="${id}"` : 'title="(???)"'}>
            <img class="shop-icon-img" src="${w.icon}" data-model-key="${id}" alt="${unlocked ? this.esc(w.name) : '???'}" />
            <div style="text-align:left;min-width:0">
              <div class="card-title" style="font-size:13px">${unlocked ? this.esc(w.name) : '???'}</div>
              <div class="card-sub" style="font-size:11px">${unlocked ? this.esc(w.malteseTag) : '(???)'}</div>
            </div>
          </div>
        `;
      })
      .join('');

    const evoCards = (Object.keys(EVOLUTIONS) as EvolutionId[])
      .map((id) => {
        const e = EVOLUTIONS[id];
        const unlocked = isEvolutionUnlocked(id, save) && discE.has(id);
        return `
          <div class="unlock-tile ${unlocked ? '' : 'locked'}" ${unlocked ? `data-unlock-evo="${id}"` : 'title="(???)"'}>
            <img class="shop-icon-img" src="${e.icon}" data-model-key="${id}" alt="${unlocked ? this.esc(e.name) : '???'}" />
            <div style="text-align:left;min-width:0">
              <div class="card-title" style="font-size:13px">${unlocked ? this.esc(e.name) : '???'}</div>
              <div class="card-sub" style="font-size:11px">${unlocked ? 'Maltese Evolution' : '(???)'}</div>
            </div>
          </div>
        `;
      })
      .join('');

    const relicCards = (Object.keys(RELICS) as RelicId[])
      .map((id) => {
        const r = RELICS[id];
        const unlocked = isRelicUnlocked(id, save) && discR.has(id);
        return `
          <div class="unlock-tile ${unlocked ? '' : 'locked'}" ${unlocked ? `data-unlock-rel="${id}"` : 'title="(???)"'}>
            <img class="shop-icon-img" src="${r.icon}" data-model-key="${id}" alt="${unlocked ? this.esc(r.name) : '???'}" />
            <div style="text-align:left;min-width:0">
              <div class="card-title" style="font-size:13px">${unlocked ? this.esc(r.name) : '???'}</div>
              <div class="card-sub" style="font-size:11px">${unlocked ? this.esc(r.malteseTag) : '(???)'}</div>
            </div>
          </div>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="section-label">Unlocked Weapons (${Array.from(discW).filter((id) => isWeaponUnlocked(id, save)).length}/${Object.keys(WEAPONS).length})</div>
      <div class="unlocks-grid" style="margin-bottom:16px">${weaponCards}</div>
      <div class="section-label">Unlocked Evolutions (${Array.from(discE).filter((id) => isEvolutionUnlocked(id, save)).length}/${Object.keys(EVOLUTIONS).length})</div>
      <div class="unlocks-grid" style="margin-bottom:16px">${evoCards}</div>
      <div class="section-label">Unlocked Accessories (${Array.from(discR).filter((id) => isRelicUnlocked(id, save)).length}/${Object.keys(RELICS).length})</div>
      <div class="unlocks-grid">${relicCards}</div>
    `;

    container.querySelectorAll('[data-unlock-wpn]').forEach((el) => {
      el.addEventListener('click', () => this.openItemInspector('weapon', (el as HTMLElement).dataset.unlockWpn!));
    });
    container.querySelectorAll('[data-unlock-evo]').forEach((el) => {
      el.addEventListener('click', () => this.openItemInspector('evolution', (el as HTMLElement).dataset.unlockEvo!));
    });
    container.querySelectorAll('[data-unlock-rel]').forEach((el) => {
      el.addEventListener('click', () => this.openItemInspector('relic', (el as HTMLElement).dataset.unlockRel!));
    });
  }

  private describeDamageSource(key: string): { name: string; icon: string } {
    if (key in WEAPONS) {
      const w = WEAPONS[key as WeaponId];
      return { name: w.name, icon: w.icon };
    }
    if (key === 'class_skill') {
      return { name: 'Class Active Skill', icon: './icons/sunglasses.jpg' };
    }
    if (key === 'pickups') {
      return { name: 'Special Pickups (Horses / Flats / Murtali)', icon: './icons/festa_fireworks.jpg' };
    }
    return { name: key, icon: './icons/coin_toss.svg' };
  }

  private renderStatsTab(container: HTMLDivElement): void {
    const save = this.engine.saveData;
    const lt = save.lifetimeStats;
    const runs = save.totalRuns;
    const wins = save.totalVictories;
    const losses = Math.max(0, runs - wins);
    const winRate = runs > 0 ? Math.round((wins / runs) * 100) : 0;

    const fmtNum = (n: number) => Math.round(n).toLocaleString('en-US');
    const fmtDur = (sec: number) => {
      const s = Math.max(0, Math.round(sec));
      const h = Math.floor(s / 3600);
      const m = Math.floor((s % 3600) / 60);
      const rem = s % 60;
      return h > 0 ? `${h}h ${m}m ${rem}s` : `${m}m ${rem}s`;
    };

    const topClassEntry = Object.entries(lt.classPlayCounts).sort((a, b) => b[1] - a[1])[0];
    const favClass = topClassEntry && topClassEntry[0] in STUDENT_CLASSES
      ? `${STUDENT_CLASSES[topClassEntry[0] as ClassId].name} (${topClassEntry[1]})`
      : 'None yet';

    const topMapEntry = Object.entries(lt.mapPlayCounts).sort((a, b) => b[1] - a[1])[0];
    const favMap = topMapEntry && topMapEntry[0] in MAP_CONFIGS
      ? `${MAP_CONFIGS[topMapEntry[0] as MapId].name} (${topMapEntry[1]})`
      : 'None yet';

    const weaponEntries = Object.entries(lt.weaponDamageTotals).sort((a, b) => b[1] - a[1]);
    const maxWeaponDmg = Math.max(1, weaponEntries[0]?.[1] ?? 1);
    const weaponsHtml =
      weaponEntries.length === 0
        ? `<div class="card-desc">Play a run to record lifetime weapon damage statistics.</div>`
        : weaponEntries
            .slice(0, 10)
            .map(([k, dmg]) => {
              const info = this.describeDamageSource(k);
              const pct = Math.max(4, Math.round((dmg / maxWeaponDmg) * 100));
              return `
                <div class="dmg-bar-row">
                  <img class="shop-icon-img" style="width:28px;height:28px" src="${info.icon}" ${DETAILED_MODELS[k] ? `data-model-key="${this.esc(k)}"` : ''} alt="${this.esc(info.name)}" />
                  <div style="flex:1;min-width:0">
                    <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700">
                      <span>${this.esc(info.name)}</span>
                      <span style="color:#ffd94a">${fmtNum(dmg)} DMG</span>
                    </div>
                    <div class="dmg-bar-track"><div class="dmg-bar-fill" style="width:${pct}%"></div></div>
                  </div>
                </div>
              `;
            })
            .join('');

    const pickupCatalog: [string, string][] = [
      ['pastizzi', '🥟 Pastizzi'],
      ['imqaret', '🍯 Imqaret'],
      ['bcrs_ticket', '♻️ BCRS Tickets'],
      ['cigarette', '🚬 Cigarettes'],
      ['skateboard', '🛹 Skateboards'],
      ['carrot', '🥕 Karozzin Carrots'],
      ['brick', '🧱 Apartment Bricks'],
      ['fireworks_box', '🎆 Murtali Boxes'],
    ];
    const pickupsHtml = pickupCatalog
      .map(
        ([k, label]) => `
        <div class="stat-mini-kpi">
          <div class="card-sub">${label}</div>
          <div class="card-title">${fmtNum(lt.pickupsByKind[k] ?? 0)}</div>
        </div>
      `
      )
      .join('');

    const historyHtml =
      save.runHistory.length === 0
        ? `<div class="card-desc">No completed runs recorded yet.</div>`
        : save.runHistory
            .slice(0, 10)
            .map((r) => {
              const mName = r.mapId && r.mapId in MAP_CONFIGS ? MAP_CONFIGS[r.mapId].name : 'Valletta';
              const cName = r.classId in STUDENT_CLASSES ? STUDENT_CLASSES[r.classId].name.replace(' Student', '') : r.classId;
              return `
                <div class="roster-row" style="gap:8px;flex-wrap:wrap">
                  <span>${r.victory ? '🏆 Victory' : '💸 Defeat'} • <strong>${this.esc(mName)}</strong>${r.nightMode ? ' 🌙' : ''}</span>
                  <span style="color:#b6c7d9;font-size:11.5px">${this.esc(cName)} • ${fmtDur(r.durationSec)} • ${fmtNum(r.kills)} kills</span>
                  <span style="color:#ffd94a;font-size:12px">${r.damageDealt !== undefined ? `${fmtNum(r.damageDealt)} DMG (${r.avgDps ?? 0} DPS)` : `Score ${fmtNum(r.score)}`}</span>
                </div>
              `;
            })
            .join('');

    container.innerHTML = `
      <div class="section-label">Career Overview</div>
      <div class="stats-kpi-grid" style="margin-bottom:14px">
        <div class="stat-mini-kpi"><div class="card-sub">Games Played</div><div class="card-title">${fmtNum(runs)}</div></div>
        <div class="stat-mini-kpi"><div class="card-sub">Victories / Losses</div><div class="card-title">${wins}W / ${losses}L (${winRate}%)</div></div>
        <div class="stat-mini-kpi"><div class="card-sub">Time Spent Playing</div><div class="card-title">${fmtDur(lt.totalTimePlayedSec)}</div></div>
        <div class="stat-mini-kpi"><div class="card-sub">Longest Run</div><div class="card-title">${fmtDur(lt.longestRunSec)}</div></div>
        <div class="stat-mini-kpi"><div class="card-sub">Best Score</div><div class="card-title" style="color:#ffd94a">${fmtNum(save.bestScore)}</div></div>
        <div class="stat-mini-kpi"><div class="card-sub">Highest Level / Endless</div><div class="card-title">Lv.${lt.highestLevel} • Wave ${lt.bestEndlessWave}</div></div>
      </div>

      <div class="section-label">Combat & Economy Totals</div>
      <div class="stats-kpi-grid" style="margin-bottom:14px">
        <div class="stat-mini-kpi"><div class="card-sub">Total Damage Dealt</div><div class="card-title" style="color:#ff9f43">${fmtNum(lt.totalDamageDealt)}</div></div>
        <div class="stat-mini-kpi"><div class="card-sub">Highest Run Damage</div><div class="card-title" style="color:#ff9f43">${fmtNum(lt.highestRunDamage)}</div></div>
        <div class="stat-mini-kpi"><div class="card-sub">Best Average DPS</div><div class="card-title" style="color:#34d6c4">${lt.bestAvgDps.toFixed(1)}/s</div></div>
        <div class="stat-mini-kpi"><div class="card-sub">Total Damage Taken</div><div class="card-title" style="color:#ff6b6b">${fmtNum(lt.totalDamageTaken)}</div></div>
        <div class="stat-mini-kpi"><div class="card-sub">Beggars Brushed Off</div><div class="card-title">${fmtNum(lt.totalKills)}</div></div>
        <div class="stat-mini-kpi"><div class="card-sub">Bosses Defeated</div><div class="card-title" style="color:#ffd94a">${fmtNum(lt.totalBossKills)}</div></div>
        <div class="stat-mini-kpi"><div class="card-sub">Total Euros Gained</div><div class="card-title" style="color:#ffd94a">€${fmtNum(lt.totalEurosCollected)}</div></div>
        <div class="stat-mini-kpi"><div class="card-sub">Total Stipendju Earned</div><div class="card-title" style="color:#ffd94a">${fmtNum(lt.totalStipendjuEarned)} 🎓</div></div>
        <div class="stat-mini-kpi"><div class="card-sub">Favorite Course</div><div class="card-title" style="font-size:13px">${this.esc(favClass)}</div></div>
        <div class="stat-mini-kpi"><div class="card-sub">Favorite Map</div><div class="card-title" style="font-size:13px">${this.esc(favMap)}</div></div>
      </div>

      <div class="section-label">Lifetime Damage by Weapon</div>
      <div class="select-card" style="cursor:default;margin-bottom:14px">${weaponsHtml}</div>

      <div class="section-label">Special Drops Picked Up (${fmtNum(lt.totalPickupsCollected)} Total)</div>
      <div class="stats-kpi-grid" style="margin-bottom:14px">${pickupsHtml}</div>

      <div class="section-label">Recent Commutes</div>
      <div class="lobby-roster">${historyHtml}</div>
    `;
  }

  private openItemInspector(kind: 'weapon' | 'evolution' | 'relic', id: string): void {
    this.closeInspectorModal();
    let title = '';
    let sub = '';
    let icon = '';
    let desc = '';
    let stats = '';

    if (kind === 'weapon') {
      const w = WEAPONS[id as WeaponId];
      title = w.name;
      sub = `Weapon • ${w.malteseTag}`;
      icon = w.icon;
      desc = w.description;
      const lv1 = w.levels[0];
      const lv10 = w.levels[Math.min(9, w.levels.length - 1)];
      const evoLine = w.evolutionId ? `Evolves with ${RELICS[w.evolutionRelic!].name} → ${EVOLUTIONS[w.evolutionId].name}` : 'Standalone Arsenal';
      stats = `Lv.1: DMG ${lv1.damage}, CD ${lv1.cooldown}s, Range ${lv1.range}m • Lv.10: DMG ${lv10.damage}, CD ${lv10.cooldown}s, Count ${lv10.count} • ${evoLine}`;
    } else if (kind === 'evolution') {
      const e = EVOLUTIONS[id as EvolutionId];
      title = e.name;
      sub = 'Maltese Evolution';
      icon = e.icon;
      desc = e.description;
      stats = `Requires: ${WEAPONS[e.weaponId].name} (Lv.4+) + ${RELICS[e.relicId].name}`;
    } else {
      const r = RELICS[id as RelicId];
      title = r.name;
      sub = `Accessory • ${r.malteseTag}`;
      icon = r.icon;
      desc = r.description;
      stats = 'Equips in Accessory slot • +22% scaling potency per level (Lv.1–5+, boosted by Livell Extra)';
    }

    const useStage3d = Boolean(this.engine.saveData.useNewModels && DETAILED_MODELS[id]);
    const modal = document.createElement('div');
    modal.className = 'modal-overlay ui-interactive';
    modal.style.zIndex = '50';
    modal.innerHTML = `
      <div class="modal-box unlock-inspector-box" style="max-width:520px;text-align:center">
        ${
          useStage3d
            ? `<div id="unlock-3d-stage" style="position:relative;width:100%;height:210px;border-radius:14px;overflow:hidden;border:1.5px solid rgba(255,255,255,0.16);background:radial-gradient(circle at 50% 35%, rgba(49,124,156,0.34), rgba(10,21,36,0.96));touch-action:none;cursor:grab;margin-bottom:10px"></div>`
            : `<div class="card-icon-frame unlock-inspector-icon">
          <img class="card-icon-img" src="${icon}" alt="${this.esc(title)}" />
        </div>`
        }
        <div class="modal-title unlock-inspector-title">${this.esc(title)}</div>
        <div class="modal-sub">${this.esc(sub)}</div>
        <p class="unlock-inspector-desc">${this.esc(desc)}</p>
        <div class="card-stat-preview">${this.esc(stats)}</div>
        <div class="modal-footer">
          <button class="btn-secondary" id="btn-close-item-modal">Close</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    if (useStage3d) {
      const stageHost = modal.querySelector('#unlock-3d-stage') as HTMLDivElement | null;
      if (stageHost) {
        this.activeItemInspectorCleanup = DetailedModelManager.getInstance().mountDetailedModelStage(stageHost, id);
      }
    }
    this.activeInspectorModal = modal;
    const onItemKeyDown = (e: KeyboardEvent) => {
      if (!modal.isConnected) return;
      if (e.key === 'Escape' || e.code === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        e.stopPropagation();
        this.closeInspectorModal();
        return;
      }
      if (['Enter', 'NumpadEnter', 'Space', 'KeyP'].includes(e.code)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        e.stopPropagation();
      }
    };
    this.activeInspectorKeyHandler = onItemKeyDown;
    window.addEventListener('keydown', onItemKeyDown, true);
    modal.querySelector('#btn-close-item-modal')?.addEventListener('click', () => this.closeInspectorModal());
    modal.addEventListener('click', (e) => {
      if (e.target === modal) this.closeInspectorModal();
    });
  }

  private renderMapSelectScreen(): void {
    const shownId = this.engine.hoveredMap ?? this.engine.selectedMap;
    const cfg = MAP_CONFIGS[shownId];
    const shownUnlocked = this.engine.isMapUnlocked(shownId);
    const selectedUnlocked = this.engine.isMapUnlocked(this.engine.selectedMap);
    const coinPct = Math.round(cfg.coinDropMult * 100);
    const shownIdx = MAP_ORDER.indexOf(shownId);
    const prevMapName = shownIdx > 0 ? MAP_CONFIGS[MAP_ORDER[shownIdx - 1]].name : 'Valletta';

    const chipsHtml = MAP_ORDER.map((id) => {
      const m = MAP_CONFIGS[id];
      const unlocked = this.engine.isMapUnlocked(id);
      const active = this.engine.selectedMap === id ? 'active' : '';
      return `<button class="speed-pill-btn ${active} ${unlocked ? '' : 'is-locked'}" data-map-chip="${id}" ${unlocked ? '' : 'disabled'}>${unlocked ? '' : '🔒 '}${this.esc(m.name)}</button>`;
    }).join('');

    const stdModesHtml = (Object.keys(GAME_MODES) as GameModeId[])
      .filter((modeId) => !isFunSurvivalMode(modeId))
      .map((modeId) => {
        const gm = GAME_MODES[modeId];
        const active = this.engine.selectedGameMode === modeId ? 'active' : '';
        return `<button type="button" class="speed-pill-btn ${active}" data-game-mode="${modeId}" title="${this.esc(gm.label)}">${gm.icon} ${this.esc(gm.shortLabel)}</button>`;
      })
      .join('');
    const funModesHtml = (Object.keys(GAME_MODES) as GameModeId[])
      .filter((modeId) => isFunSurvivalMode(modeId))
      .map((modeId) => {
        const gm = GAME_MODES[modeId];
        const active = this.engine.selectedGameMode === modeId ? 'active' : '';
        return `<button type="button" class="speed-pill-btn ${active}" data-game-mode="${modeId}" title="${this.esc(gm.label)}">${gm.icon} ${this.esc(gm.shortLabel)}</button>`;
      })
      .join('');
    const isFunSelected = isFunSurvivalMode(this.engine.selectedGameMode);
    const funInfoHtml = isFunSelected
      ? (() => {
          const fm = this.engine.selectedGameMode as FunModeId;
          const bestSec = this.engine.saveData.funModeBestSec?.[fm] ?? 0;
          const pills = FUN_MODE_MILESTONES[fm]
            .map((m) => {
              const unlocked =
                m.kind === 'gear'
                  ? this.engine.saveData.ownedGear.includes(m.gearId)
                  : this.engine.saveData.unlockedClasses.includes(m.classId);
              return `<span class="daily-pill" style="font-size:10.5px;${unlocked ? 'border-color:#4af29d;color:#4af29d' : ''}">${unlocked ? '✓' : '🔒'} ${this.formatClock(m.timeSec)} ${this.esc(m.label)}</span>`;
            })
            .join('');
          return `
            <div style="margin-top:8px;padding:7px 9px;border-radius:10px;background:rgba(16,42,64,0.72);border:1px solid rgba(112,214,255,0.28);text-align:left">
              <div style="font-size:11px;font-weight:800;color:#70d6ff;margin-bottom:4px">
                🎉 Għal Pjaċir Dodge Survival • 0 Money • Passives every 30s • Best: ${this.formatClock(bestSec)}
              </div>
              <div class="daily-badge-row" style="gap:4px">${pills}</div>
            </div>
          `;
        })()
      : '';
    const modesHtml = `
      <div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:center">${stdModesHtml}</div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:center;margin-top:6px;padding-top:6px;border-top:1px dashed rgba(255,255,255,0.14)">
        <span style="font-size:11px;font-weight:800;color:#70d6ff">🎉 Għal pjaċir:</span>
        ${funModesHtml}
      </div>
      ${funInfoHtml}
    `;

    const wrap = document.createElement('div');
    wrap.className = 'map-select-overlay';
    wrap.innerHTML = `
      <div class="map-select-top">
        <button class="icon-btn ui-interactive" id="btn-map-back">← Setup</button>
        <button class="icon-btn ui-interactive ${this.engine.nightMode ? 'night-active' : ''}" id="btn-map-night">
          ${this.engine.nightMode ? '🌙 Night' : '☀️ Day'}
        </button>
      </div>

      <div class="map-select-bottom">
        <div class="map-info-card ui-interactive">
          <div class="card-title-row">
            <span class="modal-title map-info-title">${shownUnlocked ? '' : '🔒 '}${this.esc(cfg.name)}</span>
            <span class="card-tag" style="color:#ffd94a">${isFunSelected ? '🪙 0% (Għal Pjaċir)' : `🪙 ${coinPct}%`}</span>
          </div>
          ${
            shownUnlocked
              ? ''
              : `<div class="card-sub" style="color:#ff9b94;margin-top:4px">🔒 Win ${this.esc(prevMapName)} to unlock</div>`
          }
          <div class="map-mode-bar">${modesHtml}</div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:10px;flex-wrap:wrap">
            <div class="map-chip-bar">${chipsHtml}</div>
            <button class="btn-gold" id="btn-map-launch" ${selectedUnlocked ? '' : 'disabled'}>
              Prepare for Commute →
            </button>
          </div>
        </div>
      </div>
    `;
    this.uiRoot.appendChild(wrap);

    wrap.querySelector('#btn-map-back')?.addEventListener('click', () => this.engine.openPlayMenu());
    wrap.querySelector('#btn-map-night')?.addEventListener('click', () => {
      this.engine.sound.playMenuClick();
      this.engine.setNightMode(!this.engine.nightMode);
    });
    wrap.querySelectorAll('[data-game-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = (btn as HTMLElement).dataset.gameMode as GameModeId;
        this.engine.setSelectedGameMode(mode);
      });
    });
    wrap.querySelectorAll('[data-map-chip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.sound.playMenuClick();
        this.engine.setSelectedMap((btn as HTMLElement).dataset.mapChip as MapId);
      });
    });
    wrap.querySelector('#btn-map-launch')?.addEventListener('click', () => {
      this.engine.openDishSelect();
    });
  }

  private renderDishSelectScreen(): void {
    const save = this.engine.saveData;
    const isClient = this.engine.net.role === 'client';
    const selectedDish = this.engine.pendingDishSelection;
    const mapCfg = MAP_CONFIGS[this.engine.selectedMap];
    const modeCfg = GAME_MODES[this.engine.selectedGameMode];

    const dishes: Array<{
      dishId: string;
      name: string;
      icon: string;
      quality: IngredientQuality;
      qty: number;
      buffs: Record<string, number | undefined>;
    }> = [];
    for (const [key, rawQty] of Object.entries(save.inventory)) {
      const qty = Math.floor(rawQty ?? 0);
      if (qty <= 0) continue;
      const { id, quality } = parseInventoryKey(key);
      const recipe = DISH_RECIPES[id];
      if (!recipe) continue;
      dishes.push({
        dishId: id,
        name: recipe.name,
        icon: recipe.icon,
        quality,
        qty,
        buffs: recipe.baseBuffs as Record<string, number | undefined>,
      });
    }

    const formatBuffTags = (buffs: Record<string, number | undefined>, mult: number): string => {
      const tags: string[] = [];
      if (buffs.maxHp) tags.push(`+${Math.round(buffs.maxHp * mult)} HP`);
      if (buffs.speed) tags.push(`+${Math.round(buffs.speed * mult * 100)}% SPD`);
      if (buffs.damageMult) tags.push(`+${Math.round(buffs.damageMult * mult * 100)}% DMG`);
      if (buffs.critChance) tags.push(`+${Math.round(buffs.critChance * mult * 100)}% CRIT`);
      if (buffs.cooldownMult) tags.push(`${Math.round(buffs.cooldownMult * mult * 100)}% CD`);
      if (buffs.armor) tags.push(`+${Math.round(buffs.armor * mult)} ARM`);
      if (buffs.hpRegen) tags.push(`+${(buffs.hpRegen * mult).toFixed(1)}/s REGEN`);
      if (buffs.luck) tags.push(`+${Math.round(buffs.luck * mult * 100)}% LUCK`);
      return tags.join(' • ');
    };

    const noneSelected = selectedDish === null;
    const dishCardsHtml = `
      <div class="select-card ${noneSelected ? 'selected' : ''}" data-pick-dish="none">
        <div class="card-title-row">
          <span class="card-title">🥤 Empty Stomach</span>
          <span class="card-tag">FREE</span>
        </div>
        <div class="card-desc">Save your cooked dishes for tougher commutes.</div>
      </div>
      ${dishes
        .map((d) => {
          const qMeta = QUALITY_META[d.quality];
          const active = selectedDish?.dishId === d.dishId && selectedDish?.quality === d.quality;
          return `
            <div class="select-card ${active ? 'selected' : ''}" data-pick-dish="${this.esc(d.dishId)}" data-pick-quality="${d.quality}">
              <div class="card-title-row">
                <div style="display:flex;align-items:center;gap:8px;min-width:0">
                  <img src="${this.esc(d.icon)}" data-model-key="${this.esc(getDetailedModelKey(d.dishId, d.quality) ?? d.dishId)}" alt="${this.esc(d.name)}" style="width:36px;height:36px;border-radius:8px;object-fit:cover" />
                  <span class="card-title">${this.esc(d.name)}</span>
                </div>
                <span class="card-tag" style="color:#ffd94a">x${d.qty}</span>
              </div>
              <div class="card-sub" style="color:${qMeta.color}">${this.esc(qMeta.label)} Quality</div>
              <div class="card-desc" style="color:#8cf7e6">${this.esc(formatBuffTags(d.buffs, qMeta.buffMult))}</div>
            </div>
          `;
        })
        .join('')}
    `;

    const matesHtml =
      this.engine.net.role !== 'solo' && this.engine.net.members.length > 0
        ? `<div class="dish-squad-row">
            ${this.engine.net.members
              .map((m) => {
                const md = m.selectedDish ? DISH_RECIPES[m.selectedDish.dishId]?.name ?? 'Meal' : 'No Dish';
                return `<span class="daily-pill">${m.isHost ? '👑 ' : ''}${this.esc(m.name)}: 🍽️ ${this.esc(md)}</span>`;
              })
              .join('')}
          </div>`
        : '';

    const wrap = document.createElement('div');
    wrap.className = 'menu-backdrop ui-interactive';
    wrap.innerHTML = `
      <div class="menu-panel dish-select-panel">
        <div class="menu-header">
          <div style="display:flex;align-items:center;gap:10px">
            <button class="icon-btn" id="btn-dish-back" ${isClient ? 'disabled' : ''}>← Maps</button>
            <span class="menu-brand">🍽️ Pre-Commute Meal</span>
          </div>
          <span class="pill-badge">${this.esc(mapCfg.name)} • ${this.esc(modeCfg.label)}</span>
        </div>
        <div class="menu-body">
          ${matesHtml}
          ${
            dishes.length === 0
              ? `<div class="card-desc" style="margin-bottom:10px;color:#b6c7d9">Your kitchen pantry is empty — cook Maltese dishes inside Mowbajl → Kċina!</div>`
              : `<div class="section-label">Choose a cooked dish for this commute (consumed on launch)</div>`
          }
          <div class="grid-3">${dishCardsHtml}</div>
        </div>
        <div class="menu-footer">
          <span style="font-size:12px;color:#b6c7d9">
            ${selectedDish ? `Selected: 🍽️ ${this.esc(DISH_RECIPES[selectedDish.dishId]?.name ?? 'Dish')}` : 'No dish selected'}
          </span>
          <button class="btn-gold" id="btn-dish-launch" ${isClient ? 'disabled' : ''}>
            ${isClient ? 'Waiting for Host...' : 'START COMMUTE →'}
          </button>
        </div>
      </div>
    `;
    this.uiRoot.appendChild(wrap);

    wrap.querySelector('#btn-dish-back')?.addEventListener('click', () => {
      if (!isClient) this.engine.openMapSelect();
    });
    wrap.querySelector('#btn-dish-launch')?.addEventListener('click', () => {
      if (!isClient) this.engine.confirmStartRunFromDishSelect();
    });
    wrap.querySelectorAll('[data-pick-dish]').forEach((card) => {
      card.addEventListener('click', () => {
        const el = card as HTMLElement;
        const dishId = el.dataset.pickDish;
        if (!dishId || dishId === 'none') {
          this.engine.selectPendingDish(null);
          return;
        }
        const quality = el.dataset.pickQuality as IngredientQuality;
        const sel: PreRunDishSelection = { dishId, quality };
        this.engine.selectPendingDish(sel);
      });
    });
  }

  private renderZoomOverlay(): void {
    const mapCfg = MAP_CONFIGS[this.engine.selectedMap];
    const el = document.createElement('div');
    el.style.cssText =
      'position:absolute;bottom:34px;left:50%;transform:translateX(-50%);padding:10px 22px;border-radius:999px;background:rgba(15,33,54,0.86);border:1px solid rgba(245,198,68,0.6);font-weight:800;letter-spacing:0.05em;';
    el.textContent = `Arriving at ${mapCfg.name} — ${mapCfg.malteseName}...`;
    this.uiRoot.appendChild(el);
  }

  private renderHud(showTouchControls = true): void {
    const run = this.engine.run;
    if (!run) return;
    const swappedTouch = Boolean(this.engine.saveData.swapTouchControls);

    const hud = document.createElement('div');
    hud.className = 'hud-layer';
    hud.innerHTML = `
      ${run.nightMode ? '<div class="night-vignette"></div>' : ''}
      <div class="hud-boss-top-bar" id="hud-boss-wrap" style="display:none">
        <div class="hud-boss-top-inner">
          <span class="hud-boss-top-name" id="hud-boss-name">BOSS</span>
          <div class="hud-boss-top-track"><div class="progress-fill-boss" id="hud-boss-fill"></div></div>
        </div>
      </div>
      <div class="hud-top">
        <div class="hud-left-col">
          <div class="hud-panel hud-euro-pill">
            <img class="hud-euro-icon" src="./icons/euro_coin.jpg" alt="Euro" />
            <span class="hud-euro-amount" id="hud-euro-txt">€5</span>
          </div>
          <div class="hud-stat-chips hud-dash-skill-chips">
            <span class="stat-chip" id="hud-dash-txt">Dash: Ready</span>
            <span class="stat-chip" id="hud-skill-txt">Skill (E): Ready</span>
          </div>
          <div class="hud-buffs-wrap ui-interactive">
            <div class="hud-buffs-icons" id="hud-buffs"></div>
            <div class="hud-buff-popover" id="hud-buff-popover" style="display:none"></div>
          </div>
          ${
            this.engine.net.role !== 'solo' || this.engine.combat.coopPeers.size > 0
              ? `<div class="coop-callout-bar ui-interactive">${COOP_CALLOUTS.map(
                  (c, idx) =>
                    `<button type="button" class="coop-callout-btn" data-callout-idx="${idx}" title="Press ${c.key}">${c.key}: ${this.esc(c.label)}</button>`
                ).join('')}</div>`
              : ''
          }
          <div class="coop-teammates" id="hud-mates"></div>
        </div>

        <div class="hud-center">
          <div class="hud-panel zone-banner">
            <div class="hud-timer-box" id="hud-timer-txt">00:00</div>
            <div class="hud-timer-sub" id="hud-wave-txt">Next Boss in 02:00</div>
          </div>
          <div class="hud-weather-banner" id="hud-weather-banner" style="display:none"></div>
          <div class="hud-objective-banner hidden" id="hud-objective-banner"></div>
          <div class="toast-banner" id="hud-toast" style="display:none"></div>
        </div>

        <div class="hud-right">
          <div class="minimap-wrap ui-interactive" id="hud-minimap-wrap" title="Tap to open full tactical map">
            <canvas class="minimap-canvas" id="hud-minimap" width="124" height="156"></canvas>
            <span class="minimap-expand-badge" aria-hidden="true">⤢</span>
          </div>
          <div class="hud-toggles ui-interactive">
            <button class="icon-btn hud-icon-toggle" id="btn-hud-autofire" aria-label="Toggle Auto-Fire" title="${this.engine.saveData.autoFire ? 'Auto-Fire ON (F)' : 'Manual Fire (F)'}">${this.engine.saveData.autoFire ? '🔫' : '✋'}</button>
            <button class="icon-btn hud-icon-toggle" id="btn-hud-autoaim" aria-label="Toggle Aim Mode" title="${this.engine.saveData.autoAim ? 'Auto Aim (Q)' : 'Manual Aim (Q)'}">${this.engine.saveData.autoAim ? '🎯' : '🕹️'}</button>
            <button class="icon-btn hud-icon-toggle" id="btn-hud-pause" aria-label="Pause" title="Pause (P / Esc)">⏸</button>
          </div>
        </div>
      </div>

      <div class="hud-bottom-stack">
        <div class="controls-hint desktop-only">
          WASD Move • Space Dash • E / RMB Skill • Q Aim • F Auto-Fire • P/Esc Pause • M Mute • +/- Zoom
        </div>
        <div class="hud-xp-track">
          <div class="hud-xp-fill" id="hud-xp-fill"></div>
          <div class="hud-xp-level-badge" id="hud-lvl-txt">LVL 1</div>
        </div>
        <div class="hud-bottom">
          <div class="loadout-bar ui-interactive" id="hud-loadout"></div>
        </div>
        <div class="hud-hp-track">
          <div class="hud-hp-fill" id="hud-hp-fill"></div>
          <div class="hud-hp-label">Ħajja</div>
          <div class="hud-hp-numbers" id="hud-hp-txt">100/100</div>
        </div>
      </div>

      ${
        showTouchControls
          ? `<div class="touch-controls ${swappedTouch ? 'swapped' : ''}" id="touch-controls">
        <div class="mobile-zoom-dock ui-interactive" id="mobile-zoom-dock" aria-label="Camera Zoom">
          <div class="mobile-zoom-gauge" id="mobile-zoom-gauge">
            <div class="mobile-zoom-gauge-track">
              <div class="mobile-zoom-gauge-fill" id="mobile-zoom-gauge-fill"></div>
            </div>
          </div>
          <button class="mobile-zoom-hold-btn" id="btn-zoom-hold" type="button" aria-label="Hold and drag vertically to zoom">🔍</button>
        </div>
        <div class="touch-actions ui-interactive">
          <button class="touch-swap-btn" id="btn-touch-swap" type="button" title="Swap controls left/right" aria-label="Swap controls">⇄</button>
          <div class="touch-action-row">
            <button class="touch-action-btn" id="btn-touch-dash">DASH</button>
            <button class="touch-action-btn skill-btn" id="btn-touch-skill">SKILL</button>
          </div>
        </div>
        <div class="touch-joystick-zone ui-interactive" id="touch-joystick">
          <div class="touch-joystick-base" id="touch-joystick-base">
            <div class="touch-joystick-knob" id="touch-joystick-knob"></div>
          </div>
        </div>
      </div>`
          : ''
      }
    `;

    this.uiRoot.appendChild(hud);

    this.hudHpFill = hud.querySelector('#hud-hp-fill');
    this.hudHpText = hud.querySelector('#hud-hp-txt');
    this.hudXpFill = hud.querySelector('#hud-xp-fill');
    this.hudLvlText = hud.querySelector('#hud-lvl-txt');
    this.hudEuroText = hud.querySelector('#hud-euro-txt');
    this.hudDashText = hud.querySelector('#hud-dash-txt');
    this.hudSkillText = hud.querySelector('#hud-skill-txt');
    this.hudBuffsWrap = hud.querySelector('#hud-buffs');
    this.hudBuffPopover = hud.querySelector('#hud-buff-popover');
    this.hudWeatherBanner = hud.querySelector('#hud-weather-banner');
    this.hudObjectiveBanner = hud.querySelector('#hud-objective-banner');
    this.hudTimerText = hud.querySelector('#hud-timer-txt');
    this.hudWaveText = hud.querySelector('#hud-wave-txt');
    this.hudBossWrap = hud.querySelector('#hud-boss-wrap');
    this.hudBossName = hud.querySelector('#hud-boss-name');
    this.hudBossFill = hud.querySelector('#hud-boss-fill');
    this.hudLoadout = hud.querySelector('#hud-loadout');
    this.hudMates = hud.querySelector('#hud-mates');
    this.toastEl = hud.querySelector('#hud-toast');
    this.minimapCanvas = hud.querySelector('#hud-minimap');
    this.touchDashBtn = hud.querySelector('#btn-touch-dash');
    this.touchSkillBtn = hud.querySelector('#btn-touch-skill');

    if (showTouchControls) {
      this.bindTouchControls(hud);
    }
    this.refreshToastDom();

    hud.querySelector('#btn-hud-autofire')?.addEventListener('click', () => {
      this.engine.toggleAutoFire();
      this.syncHudToggles();
    });
    hud.querySelector('#btn-hud-autoaim')?.addEventListener('click', () => {
      this.engine.toggleAutoAim();
      this.syncHudToggles();
    });
    hud.querySelector('#btn-hud-pause')?.addEventListener('click', () => {
      this.engine.togglePause();
    });
    hud.querySelectorAll('[data-callout-idx]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = Number((btn as HTMLElement).dataset.calloutIdx ?? '0');
        this.engine.sendCoopCallout(idx);
      });
    });
    const minimapWrap = hud.querySelector('#hud-minimap-wrap');
    minimapWrap?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
    minimapWrap?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleFullMapModal();
    });
  }

  syncHudToggles(): void {
    const fireBtn = document.getElementById('btn-hud-autofire');
    if (fireBtn) {
      fireBtn.textContent = this.engine.saveData.autoFire ? '🔫' : '✋';
      fireBtn.title = this.engine.saveData.autoFire ? 'Auto-Fire ON (F)' : 'Manual Fire (F)';
    }
    const aimBtn = document.getElementById('btn-hud-autoaim');
    if (aimBtn) {
      aimBtn.textContent = this.engine.saveData.autoAim ? '🎯' : '🕹️';
      aimBtn.title = this.engine.saveData.autoAim ? 'Auto Aim (Q)' : 'Manual Aim (Q)';
    }
  }

  updateHud(dt = 0.08): void {
    const run = this.engine.run;
    if (!run) return;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      this.refreshToastDom();
    }

    if (this.hudHpFill && this.hudHpText) {
      const pct = Math.max(0, Math.min(100, (run.stats.hp / run.stats.maxHp) * 100));
      this.hudHpFill.style.width = `${pct.toFixed(1)}%`;
      this.hudHpText.textContent = `${Math.ceil(run.stats.hp)}/${run.stats.maxHp}`;
    }

    if (this.hudXpFill && this.hudLvlText && this.hudEuroText) {
      if (isFunSurvivalMode(run.gameMode)) {
        const xpPct = Math.max(0, Math.min(100, (run.xp / Math.max(1, run.xpToNext)) * 100));
        const secsLeft = Math.max(1, Math.ceil((run.xpToNext - run.xp) / 10));
        this.hudXpFill.style.width = `${xpPct.toFixed(1)}%`;
        this.hudXpFill.classList.toggle('is-maxed', false);
        this.hudLvlText.textContent = `LVL ${run.level} • Passive ${secsLeft}s`;
        this.hudEuroText.textContent = '€0';
      } else {
        const maxed =
          this.engine.net.role === 'client'
            ? Boolean(this.engine.clientMirror.latestSnapshot?.itemsMaxed)
            : run.isAtLevelCap();
        const xpPct = maxed ? 100 : Math.max(0, Math.min(100, (run.xp / run.xpToNext) * 100));
        this.hudXpFill.style.width = `${xpPct.toFixed(1)}%`;
        this.hudXpFill.classList.toggle('is-maxed', maxed);
        this.hudLvlText.textContent = maxed ? `LVL ${run.level} (MAX)` : `LVL ${run.level}`;
        this.hudEuroText.textContent = `€${run.euros}`;
      }
    }

    if (this.hudBuffsWrap) {
      const buffEntries: Array<{ key: string; icon: string; desc: string; border?: string; badge?: string }> = [];
      if (run.scooterSpeedTimer > 0) {
        buffEntries.push({ key: 'scooter', icon: '🛴', desc: `E-Scooter: +85% Speed (${Math.ceil(run.scooterSpeedTimer)}s)` });
      }
      if (run.cigSpeedTimer > 0) {
        buffEntries.push({ key: 'cig', icon: '🚬', desc: `Sigarett: +22% Speed (${Math.ceil(run.cigSpeedTimer)}s)` });
      }
      if (run.skateSpeedTimer > 0 && run.scooterSpeedTimer <= 0) {
        buffEntries.push({ key: 'skate', icon: '🛹', desc: `Skateboard: +55% Speed (${Math.ceil(run.skateSpeedTimer)}s)` });
      }
      if (run.festaFeverTimer > 0) {
        buffEntries.push({ key: 'fever', icon: '🎆', desc: `Festa Fever: +25% DMG, +15% SPD (${Math.ceil(run.festaFeverTimer)}s)`, border: '#dfaf39' });
      } else if (run.killStreak >= 5) {
        buffEntries.push({ key: 'genn', icon: '🔥', desc: `Ġenn Kill Streak ×${run.killStreak}` });
      }
      if (run.activeMealBuff) {
        buffEntries.push({ key: 'meal', icon: '🍽️', desc: `${run.activeMealBuff.dishName} (${QUALITY_META[run.activeMealBuff.quality].label})` });
      }
      const activeSetLines: string[] = [];
      let maxSetTier = 0;
      for (const [setId, cnt] of Object.entries(run.activeSetCounts) as [SetTagId, number][]) {
        if (cnt >= 2) {
          const sDef = SET_BONUSES[setId];
          const tier = cnt >= 4 ? 4 : cnt >= 3 ? 3 : 2;
          maxSetTier = Math.max(maxSetTier, tier);
          const tierDesc = tier === 4 ? sDef.fourPieceDesc : tier === 3 ? sDef.threePieceDesc : sDef.twoPieceDesc;
          activeSetLines.push(`${sDef.name} (${tier}pc): ${tierDesc}`);
        }
      }
      if (activeSetLines.length > 0) {
        buffEntries.push({
          key: `sets_${maxSetTier}_${activeSetLines.length}`,
          icon: maxSetTier >= 3 ? '🌟' : '★',
          badge: activeSetLines.length > 1 ? String(activeSetLines.length) : undefined,
          desc: activeSetLines.join('\n'),
          border: maxSetTier >= 3 ? '#ffd94a' : '#4cc9a7',
        });
      }
      if (run.ozSofraDeals.length > 0) {
        buffEntries.push({
          key: 'oz',
          icon: '🥙',
          badge: run.ozSofraDeals.length > 1 ? String(run.ozSofraDeals.length) : undefined,
          desc: `${run.ozSofraDeals.length} Oz Sofra Kebab Pact(s) active`,
        });
      }
      if (run.roseBlessings > 0) {
        buffEntries.push({
          key: 'rose',
          icon: '🌹',
          badge: run.roseBlessings > 1 ? String(run.roseBlessings) : undefined,
          desc: `Rose Blessing ×${run.roseBlessings}: Massive Party Buff (+40% DMG, +25% ATK SPD, +20% SPD, +20% Crit, +15% DMG Taken)`,
          border: '#e63956',
        });
      }
      if (run.cursedDeals.length > 0) {
        const names = run.cursedDeals.map((id) => CURSED_DEALS.find((d) => d.id === id)?.name ?? id).join(', ');
        buffEntries.push({
          key: 'tm_curse',
          icon: '🚧',
          badge: run.cursedDeals.length > 1 ? String(run.cursedDeals.length) : undefined,
          desc: `TM Cursed Deals: ${names}`,
          border: '#317c9c',
        });
      }
      if (run.endlessEscalations.length > 0) {
        const names = run.endlessEscalations.map((id) => ENDLESS_ESCALATIONS.find((e) => e.id === id)?.name ?? id).join(', ');
        buffEntries.push({
          key: 'esc',
          icon: '🔥',
          badge: run.endlessEscalations.length > 1 ? String(run.endlessEscalations.length) : undefined,
          desc: `Endless Escalations: ${names}`,
          border: '#d94f45',
        });
      }
      if (run.lastChanceLeft > 0) {
        buffEntries.push({
          key: 'last_chance',
          icon: '🛡️',
          desc: 'L-Aħħar Ċans: Survive 1 killing blow at 1 HP',
          border: '#dfaf39',
        });
      }
      if (run.extraLivesLeft > 0) {
        buffEntries.push({
          key: 'extra_life',
          icon: '❤️‍🔥',
          desc: 'Ħajja Żejda: Extra life ready (respawns at 1/8 Max HP)',
          border: '#ff7b54',
        });
      } else if (run.extraLifeUsed) {
        buffEntries.push({
          key: 'extra_life_used',
          icon: '💔',
          desc: 'Ħajja Żejda active: Max HP cut to 1/8th',
          border: '#d94f45',
        });
      }
      if (run.equippedCardMods.length > 0) {
        const names = run.equippedCardMods.map((id) => TAL_LINJA_MODS[id]?.name ?? id).join(', ');
        buffEntries.push({
          key: 'mods',
          icon: '💳',
          badge: run.equippedCardMods.length > 1 ? String(run.equippedCardMods.length) : undefined,
          desc: `Tal-Linja Mods: ${names}`,
          border: '#4cc9a7',
        });
      }
      if (run.coopUniqueClasses > 1) {
        buffEntries.push({ key: 'coop', icon: '🎓', desc: `Co-op Squad Bonus: +${(run.coopUniqueClasses - 1) * 5}% DMG & EXP` });
      }
      if (run.activeSynergies.length > 0) {
        buffEntries.push({
          key: 'syn',
          icon: '⚡',
          badge: run.activeSynergies.length > 1 ? String(run.activeSynergies.length) : undefined,
          desc: `${run.activeSynergies.length} Weapon Synergy bonus active`,
        });
      }
      if (this.engine.gamepadConnected) {
        buffEntries.push({ key: 'pad', icon: '🎮', desc: 'Gamepad Connected' });
      }

      const buffSig = buffEntries.map((b) => `${b.key}:${b.badge ?? ''}:${b.desc}`).join('|');
      if (buffSig !== this.lastBuffSignature) {
        this.lastBuffSignature = buffSig;
        this.hudBuffsWrap.innerHTML = buffEntries
          .map(
            (b) =>
              `<button type="button" class="hud-buff-chip" data-buff-key="${this.esc(b.key)}" data-buff-desc="${this.esc(b.desc)}" ${b.border ? `style="border-color:${b.border}"` : ''}>${b.icon}${b.badge ? `<span class="hud-buff-badge">${this.esc(b.badge)}</span>` : ''}</button>`
          )
          .join('');
        this.hudBuffsWrap.querySelectorAll<HTMLButtonElement>('.hud-buff-chip').forEach((chip) => {
          chip.addEventListener('click', (e) => {
            e.stopPropagation();
            const key = chip.dataset.buffKey ?? '';
            const desc = chip.dataset.buffDesc ?? '';
            if (this.activeBuffKey === key && this.hudBuffPopover?.style.display !== 'none') {
              this.closeHudTooltips();
              return;
            }
            this.closeHudTooltips();
            this.activeBuffKey = key;
            if (this.hudBuffPopover) {
              this.hudBuffPopover.textContent = desc;
              this.hudBuffPopover.style.display = 'block';
            }
          });
        });
        if (this.activeBuffKey) {
          const activeMatch = buffEntries.find((b) => b.key === this.activeBuffKey);
          if (!activeMatch && this.hudBuffPopover) {
            this.activeBuffKey = null;
            this.hudBuffPopover.style.display = 'none';
          } else if (activeMatch && this.hudBuffPopover) {
            this.hudBuffPopover.textContent = activeMatch.desc;
          }
        }
      }
    }

    const funBoss = isFunSurvivalMode(run.gameMode)
      ? this.engine.net.role === 'client'
        ? (this.engine.clientMirror.latestSnapshot?.funBossWave ?? null)
        : this.engine.combat.getFunBossWaveSnapshot()
      : null;

    if (this.hudWeatherBanner) {
      if (isFunSurvivalMode(run.gameMode)) {
        this.hudWeatherBanner.style.display = 'inline-block';
        if (funBoss) {
          this.hudWeatherBanner.className = 'hud-weather-banner is-heat';
          this.hudWeatherBanner.textContent = `⚠️ ${funBoss.name.toUpperCase()} • ${Math.max(1, Math.ceil(funBoss.remainingSec))}s`;
        } else if (run.gameMode === 'ghal_pjacir_fish') {
          this.hudWeatherBanner.className = 'hud-weather-banner is-fish';
          this.hudWeatherBanner.textContent = '🐟 XITA TAL-ĦUT • DODGE!';
        } else {
          this.hudWeatherBanner.className = 'hud-weather-banner is-heat';
          this.hudWeatherBanner.textContent = '🏗️ XITA TAL-BLOKKI • DODGE!';
        }
      } else if (run.weatherEvent === 'fish_rain') {
        this.hudWeatherBanner.style.display = 'inline-block';
        this.hudWeatherBanner.className = 'hud-weather-banner is-fish';
        this.hudWeatherBanner.textContent = `🌧️🐟 TORRENTIAL FISH RAIN • ${Math.max(0, Math.ceil(run.weatherTimer))}s`;
      } else if (run.weatherEvent === 'powercut') {
        this.hudWeatherBanner.style.display = 'inline-block';
        this.hudWeatherBanner.className = `hud-weather-banner ${run.nightMode ? 'is-blackout' : 'is-heat'}`;
        this.hudWeatherBanner.textContent = run.nightMode
          ? `⚡🌑 ENEMALTA BLACKOUT • ${Math.max(0, Math.ceil(run.weatherTimer))}s`
          : `⚡☀️ HEATWAVE POWERCUT (-22% SPD) • ${Math.max(0, Math.ceil(run.weatherTimer))}s`;
      } else if (this.engine.net.role === 'client' && this.engine.hostModalLabel) {
        this.hudWeatherBanner.style.display = 'inline-block';
        this.hudWeatherBanner.className = 'hud-weather-banner is-heat';
        this.hudWeatherBanner.textContent = `⏸️ Host in ${this.engine.hostModalLabel.replace(/_/g, ' ')}...`;
      } else {
        this.hudWeatherBanner.style.display = 'none';
      }
    }

    if (this.hudObjectiveBanner) {
      const obj =
        this.engine.net.role === 'client'
          ? this.engine.clientMirror.activeObjective
          : this.engine.combat.getActiveObjectiveSnapshot();
      if (obj) {
        this.hudObjectiveBanner.classList.remove('hidden');
        const pct = Math.max(0, Math.min(100, Math.round(obj.progress * 100)));
        this.hudObjectiveBanner.innerHTML = `
          <div>${this.esc(obj.title)} • ${Math.max(0, Math.ceil(obj.timeLeft))}s</div>
          <div class="hud-objective-bar"><div class="hud-objective-fill" style="width:${pct}%"></div></div>
        `;
      } else {
        this.hudObjectiveBanner.classList.add('hidden');
      }
    }

    if (this.hudDashText) {
      this.hudDashText.textContent =
        run.dashCooldownTimer <= 0.05 ? 'Dash (Space): Ready' : `Dash: ${run.dashCooldownTimer.toFixed(1)}s`;
    }
    if (this.hudSkillText) {
      this.hudSkillText.textContent =
        run.activeSkillCooldown <= 0.05 ? 'Skill (E): Ready' : `Skill: ${run.activeSkillCooldown.toFixed(1)}s`;
    }

    if (this.touchDashBtn) {
      const ready = run.dashCooldownTimer <= 0.05;
      this.touchDashBtn.textContent = ready ? 'DASH' : `${run.dashCooldownTimer.toFixed(1)}s`;
      this.touchDashBtn.classList.toggle('on-cooldown', !ready);
    }
    if (this.touchSkillBtn) {
      const ready = run.activeSkillCooldown <= 0.05;
      this.touchSkillBtn.textContent = ready ? 'SKILL' : `${run.activeSkillCooldown.toFixed(1)}s`;
      this.touchSkillBtn.classList.toggle('on-cooldown', !ready);
    }

    if (this.hudTimerText && this.hudWaveText) {
      const elapsed = Math.floor(run.elapsedSec);
      if (isFunSurvivalMode(run.gameMode)) {
        this.hudTimerText.textContent = `${this.formatClock(elapsed)} (GĦAL PJAĊIR)`;
        const nextMs = FUN_MODE_MILESTONES[run.gameMode].find((m) => run.elapsedSec < m.timeSec);
        if (funBoss) {
          this.hudWaveText.textContent = `⚠️ ${funBoss.name} • ${Math.max(1, Math.ceil(funBoss.remainingSec))}s`;
        } else {
          const nextBossIn =
            this.engine.net.role === 'client'
              ? Math.max(0, FUN_BOSS_WAVE_INTERVAL_SEC - (Math.floor(run.elapsedSec) % FUN_BOSS_WAVE_INTERVAL_SEC))
              : this.engine.combat.getNextFunBossWaveSeconds(run.elapsedSec);
          this.hudWaveText.textContent = nextMs
            ? `Next Unlock: ${this.formatClock(nextMs.timeSec)} (${nextMs.label}) • Boss ${this.formatClock(nextBossIn)}`
            : `🏆 10m Class Unlocked! • Boss ${this.formatClock(nextBossIn)}`;
        }
      } else {
        if (run.endlessMode || run.targetDurationSec <= 0) {
          this.hudTimerText.textContent = `${this.formatClock(elapsed)} (ENDLESS)`;
        } else {
          this.hudTimerText.textContent = `${this.formatClock(elapsed)} / ${this.formatClock(run.targetDurationSec)}`;
        }
        const nextBossSec =
          this.engine.net.role === 'client' && this.engine.clientMirror.latestSnapshot
            ? this.engine.clientMirror.latestSnapshot.nextBossSec
            : this.engine.waveDirector.getNextBossSecondsRemaining(run);
        const bossActive =
          Boolean(this.engine.combat.getActiveBoss()) ||
          Boolean(
            this.engine.net.role === 'client' &&
              this.engine.clientMirror.latestSnapshot?.beggars.some((b) => b.type.startsWith('boss_'))
          );
        if (this.engine.activeArena.isBusReadyForBoarding()) {
          this.hudWaveText.textContent = 'Bus Ready — Walk to Green Pad!';
        } else if (bossActive) {
          this.hudWaveText.textContent = `Boss Fight! • Kills ${run.kills}`;
        } else {
          this.hudWaveText.textContent = `Next Boss in ${this.formatClock(nextBossSec)} • Kills ${run.kills}`;
        }
      }
    }

    const boss = this.engine.combat.getActiveBoss();
    const clientBoss =
      this.engine.net.role === 'client'
        ? this.engine.clientMirror.latestSnapshot?.beggars.find((b) => b.type.startsWith('boss_'))
        : null;
    if (this.hudBossWrap && this.hudBossName && this.hudBossFill) {
      if (funBoss) {
        this.hudBossWrap.style.display = 'block';
        this.hudBossName.textContent = `⚠️ BOSS WAVE #${funBoss.waveNumber} — ${funBoss.name} • ${Math.max(1, Math.ceil(funBoss.remainingSec))}s`;
        this.hudBossFill.style.width = `${Math.max(0, Math.min(100, (funBoss.remainingSec / Math.max(1, funBoss.totalSec)) * 100)).toFixed(1)}%`;
      } else if (boss) {
        this.hudBossWrap.style.display = 'block';
        this.hudBossName.textContent = `${boss.def.name} (${boss.def.title})`;
        this.hudBossFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100).toFixed(1)}%`;
      } else if (clientBoss) {
        const def = BEGGARS[clientBoss.type];
        this.hudBossWrap.style.display = 'block';
        this.hudBossName.textContent = `${def.name} (${def.title})`;
        this.hudBossFill.style.width = `${Math.max(0, (clientBoss.hp / clientBoss.maxHp) * 100).toFixed(1)}%`;
      } else {
        this.hudBossWrap.style.display = 'none';
      }
    }

    if (this.hudMates) {
      const players =
        this.engine.net.role === 'client'
          ? this.engine.clientMirror.latestSnapshot?.players ?? []
          : this.engine.combat.coopPeers.size > 0
            ? this.engine.combat.getSnapshotPlayers(run, this.engine.net.localPeerId)
            : [];
      const others = players.filter((p) => p.id !== this.engine.net.localPeerId);
      this.hudMates.innerHTML = others
        .map(
          (m) => `
          <div class="mate-card ${m.downed ? 'downed' : ''}">
            <div style="display:flex;justify-content:space-between">
              <span>${this.esc(m.name)}</span>
              <span>${m.downed ? 'DOWNED' : `${Math.ceil(m.hp)}/${m.maxHp}`}</span>
            </div>
          </div>
        `
        )
        .join('');
    }

    if (this.hudLoadout) {
      const rSig = run.relics.map((r) => `${r}:${run.getRelicLevel(r)}`).join(',');
      const sig = `${Array.from(run.weapons.entries()).map(([k, v]) => `${k}:${v}`).join(',')}|${rSig}|${run.evolutions.join(',')}|${run.maxWeaponSlots}:${run.maxAccessorySlots}`;
      if (sig !== this.lastLoadoutSignature) {
        this.lastLoadoutSignature = sig;
        const wPills = Array.from(run.weapons.entries())
          .map(([id, lv]: [WeaponId, number]) => {
            const def = WEAPONS[id];
            const isEvo = def.evolutionId && run.hasEvolution(def.evolutionId);
            const evoDef = isEvo ? EVOLUTIONS[def.evolutionId!] : null;
            const iconSrc = evoDef ? evoDef.icon : def.icon;
            const spec = def.levels[Math.min(lv - 1, def.levels.length - 1)];
            const title = evoDef ? `${evoDef.name} (Evolved)` : `${def.name} Lv.${lv}`;
            const desc = evoDef ? evoDef.description : def.description;
            return `
              <div class="slot-pill ${isEvo ? 'evo' : ''}">
                <img class="slot-icon-img" src="${iconSrc}" data-model-key="${evoDef ? evoDef.id : id}" alt="${this.esc(def.name)}" />
                <span><span class="desktop-only">${this.esc(def.name.split(' ')[0])} </span>Lv.${lv}</span>
                <div class="slot-tooltip">
                  <div style="font-weight:800;color:#ffd94a;font-size:13px">${this.esc(title)}</div>
                  <div style="font-size:11px;color:#34d6c4;margin:2px 0">DMG ${Math.round(spec.damage * run.getWeaponEffectiveMult(id))} • CD ${spec.cooldown.toFixed(2)}s • Count ${spec.count}</div>
                  <div style="font-size:11px;color:#d8e6f2;line-height:1.35">${this.esc(desc)}</div>
                </div>
              </div>
            `;
          })
          .join('');
        const emptyWeaponCount = Math.max(0, run.maxWeaponSlots - run.weapons.size);
        const wEmpties = '<div class="slot-pill empty-slot" title="Open Weapon Slot">+</div>'.repeat(emptyWeaponCount);

        const maxRel = run.getMaxRelicLevel();
        const rPills = run.relics
          .map((r: RelicId) => {
            const rel = RELICS[r];
            const rLv = run.getRelicLevel(r);
            return `
              <div class="slot-pill accessory-pill">
                <img class="slot-icon-img" src="${rel.icon}" data-model-key="${r}" alt="${this.esc(rel.name)}" />
                <span>Lv.${rLv}</span>
                <div class="slot-tooltip">
                  <div style="font-weight:800;color:#ffd94a;font-size:13px">${this.esc(rel.name)} (Lv.${rLv}/${maxRel})</div>
                  <div style="font-size:11px;color:#34d6c4;margin:2px 0">${this.esc(rel.malteseTag)}</div>
                  <div style="font-size:11px;color:#d8e6f2;line-height:1.35">${this.esc(rel.description)}</div>
                </div>
              </div>
            `;
          })
          .join('');
        const emptyAccCount = Math.max(0, run.maxAccessorySlots - run.relics.length);
        const rEmpties = '<div class="slot-pill empty-slot" title="Open Accessory Slot">+</div>'.repeat(emptyAccCount);

        this.hudLoadout.innerHTML = `
          <div class="loadout-group">
            <span class="loadout-group-label desktop-only">Weapons (${run.weapons.size}/${run.maxWeaponSlots})</span>
            ${wPills}${wEmpties}
          </div>
          <div class="loadout-divider"></div>
          <div class="loadout-group">
            <span class="loadout-group-label desktop-only">Accessories (${run.relics.length}/${run.maxAccessorySlots})</span>
            ${rPills}${rEmpties}
          </div>
        `;
        this.hudLoadout.querySelectorAll<HTMLElement>('.slot-pill:not(.empty-slot)').forEach((pill) => {
          pill.addEventListener('click', (e) => {
            e.stopPropagation();
            const wasOpen = pill.classList.contains('is-open');
            this.closeHudTooltips();
            if (!wasOpen) {
              pill.classList.add('is-open');
            }
          });
        });
        hydrateDetailedModelImages(this.hudLoadout);
      }
    }

    this.drawMinimap();
  }

  private drawMinimap(): void {
    if (this.minimapCanvas) {
      this.drawMapOnCanvas(this.minimapCanvas, false);
    }
    if (this.fullMapCanvas && this.fullMapCanvas.isConnected) {
      this.drawMapOnCanvas(this.fullMapCanvas, true);
    }
  }

  private drawMapOnCanvas(canvas: HTMLCanvasElement, detailed: boolean): void {
    const run = this.engine.run;
    if (!run) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    this.engine.activeArena.drawMinimap(ctx, w, h, run.zoneIndex);
    const { toMx, toMz } = this.engine.activeArena.getMinimapTransform(w, h);
    const isClientSnap = this.engine.net.role === 'client' && this.engine.clientMirror.latestSnapshot;

    // 1. Draw all street loot when viewing the expanded tactical map
    if (detailed) {
      const lootList: ReadonlyArray<{ kind: string; x: number; z: number; tier?: number }> = isClientSnap
        ? this.engine.clientMirror.latestSnapshot!.pickups
        : this.engine.effects.pickups.map((pk) => ({
            kind: pk.kind,
            x: pk.x,
            z: pk.z,
            tier:
              pk.kind === 'xp'
                ? this.effectsTier(pk.value, true)
                : pk.kind === 'euro'
                  ? this.effectsTier(pk.value, false)
                  : undefined,
          }));

      for (const pk of lootList) {
        const lx = toMx(pk.x);
        const lz = toMz(pk.z);
        if (pk.kind === 'xp') {
          const r = pk.tier && pk.tier >= 3 ? 4.2 : 3.0;
          ctx.fillStyle = '#58d5ff';
          ctx.beginPath();
          ctx.moveTo(lx, lz - r);
          ctx.lineTo(lx + r, lz);
          ctx.lineTo(lx, lz + r);
          ctx.lineTo(lx - r, lz);
          ctx.closePath();
          ctx.fill();
        } else if (pk.kind === 'euro') {
          const r = pk.tier && pk.tier >= 3 ? 5.2 : 4.0;
          ctx.fillStyle = '#ffd94a';
          ctx.strokeStyle = '#181408';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(lx, lz, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (pk.kind === 'pastizzi' || pk.kind === 'bcrs_ticket') {
          ctx.fillStyle = pk.kind === 'pastizzi' ? '#3ef29b' : '#26d97f';
          ctx.strokeStyle = '#092218';
          ctx.lineWidth = 1.2;
          ctx.fillRect(lx - 4, lz - 4, 8, 8);
          ctx.strokeRect(lx - 4, lz - 4, 8, 8);
        } else if (pk.kind === 'imqaret' || pk.kind === 'lottery_ticket') {
          ctx.fillStyle = pk.kind === 'imqaret' ? '#ffe066' : '#ffcf33';
          ctx.strokeStyle = '#8b2f1f';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(lx, lz, 5.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (pk.kind === 'ingredient') {
          ctx.fillStyle = '#4cc9a7';
          ctx.strokeStyle = '#0d2621';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.arc(lx, lz, 5.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          // Special power-ups (carrot, brick, fireworks_box, skateboard, cigarette)
          ctx.fillStyle =
            pk.kind === 'fireworks_box'
              ? '#ff4d6d'
              : pk.kind === 'brick'
                ? '#f5b851'
                : pk.kind === 'cigarette'
                  ? '#d9f7ff'
                  : '#ff8c2b';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(lx, lz, 6.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    // 2. Draw enemies (subtle on expanded map so loot & players pop)
    if (isClientSnap) {
      const snap = this.engine.clientMirror.latestSnapshot!;
      for (const b of snap.beggars) {
        const isBoss = b.type.startsWith('boss_');
        ctx.fillStyle = isBoss ? '#ff3838' : detailed ? 'rgba(255, 159, 67, 0.7)' : '#ff9f43';
        ctx.beginPath();
        ctx.arc(toMx(b.x), toMz(b.z), isBoss ? (detailed ? 7.5 : 4) : detailed ? 3 : 2, 0, Math.PI * 2);
        ctx.fill();
        if (detailed && isBoss) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
    } else {
      for (const b of this.engine.combat.beggars) {
        ctx.fillStyle = b.def.isBoss ? '#ff3838' : detailed ? 'rgba(255, 159, 67, 0.7)' : '#ff9f43';
        ctx.beginPath();
        ctx.arc(toMx(b.x), toMz(b.z), b.def.isBoss ? (detailed ? 7.5 : 4) : detailed ? 3 : 2, 0, Math.PI * 2);
        ctx.fill();
        if (detailed && b.def.isBoss) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
    }

    // 3. Draw Sunglasses Vendor
    const vendor = isClientSnap
      ? this.engine.clientMirror.latestSnapshot?.vendor
      : this.engine.combat.activeVendor;
    if (vendor) {
      const vx = toMx(vendor.x);
      const vz = toMz(vendor.z);
      const vr = detailed ? 7 : 4.5;
      ctx.fillStyle = '#ffd94a';
      ctx.strokeStyle = '#12151a';
      ctx.lineWidth = detailed ? 1.8 : 1.2;
      ctx.beginPath();
      ctx.moveTo(vx, vz - vr);
      ctx.lineTo(vx + vr, vz);
      ctx.lineTo(vx, vz + vr);
      ctx.lineTo(vx - vr, vz);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (detailed) {
        this.drawMapTag(ctx, vx, vz, 'Vendor', '#ffd94a', w);
      }
    }

    // 4. Draw Players ALWAYS ON TOP (with crisp names on the expanded map)
    if (isClientSnap) {
      const snap = this.engine.clientMirror.latestSnapshot!;
      const ordered = [...snap.players].sort((a, b) =>
        a.id === this.engine.net.localPeerId ? 1 : b.id === this.engine.net.localPeerId ? -1 : 0
      );
      for (const p of ordered) {
        const px = toMx(p.x);
        const pz = toMz(p.z);
        const isMe = p.id === this.engine.net.localPeerId;
        const fill = p.downed ? '#ff5e4d' : isMe ? '#58f2ff' : '#96ff7a';
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(px, pz, detailed ? 6.5 : 3.6, 0, Math.PI * 2);
        ctx.fill();
        if (detailed) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.stroke();
          this.drawMapTag(ctx, px, pz, p.downed ? `${p.name} (DOWN)` : p.name, fill, w);
        }
      }
    } else {
      for (const p of this.engine.combat.coopPeers.values()) {
        const px = toMx(p.x);
        const pz = toMz(p.z);
        const fill = p.downed ? '#ff5e4d' : '#96ff7a';
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(px, pz, detailed ? 6.2 : 3.4, 0, Math.PI * 2);
        ctx.fill();
        if (detailed) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.stroke();
          this.drawMapTag(ctx, px, pz, p.downed ? `${p.name} (DOWN)` : p.name, fill, w);
        }
      }
      const hx = toMx(this.engine.combat.playerX);
      const hz = toMz(this.engine.combat.playerZ);
      const hostDown = this.engine.combat.playerDowned;
      const hostFill = hostDown ? '#ff5e4d' : '#58f2ff';
      ctx.fillStyle = hostFill;
      ctx.beginPath();
      ctx.arc(hx, hz, detailed ? 6.8 : 3.6, 0, Math.PI * 2);
      ctx.fill();
      if (detailed) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        const selfName = this.engine.playerName?.trim() || this.engine.combat.hostName || 'You';
        this.drawMapTag(ctx, hx, hz, hostDown ? `${selfName} (DOWN)` : selfName, hostFill, w);
      }
    }
  }

  private effectsTier(val: number, isXp: boolean): number {
    return isXp ? this.engine.effects.getXpTier(val) : this.engine.effects.getEuroTier(val);
  }

  private drawMapTag(
    ctx: CanvasRenderingContext2D,
    x: number,
    z: number,
    label: string,
    textColor: string,
    canvasW: number
  ): void {
    ctx.save();
    ctx.font = '800 12px Outfit, Segoe UI, sans-serif';
    const tw = ctx.measureText(label).width;
    const bw = tw + 12;
    const bh = 18;
    const bx = Math.max(4, Math.min(canvasW - bw - 4, x - bw / 2));
    const by = z < 28 ? z + 11 : z - bh - 10;
    ctx.fillStyle = 'rgba(8, 17, 29, 0.88)';
    ctx.strokeStyle = textColor;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + bw / 2, by + bh / 2 + 0.5);
    ctx.restore();
  }

  private renderLevelUpModal(choices: UpgradeOption[]): void {
    const run = this.engine.run;
    if (!run) return;
    const modal = document.createElement('div');
    modal.className = 'modal-overlay ui-interactive';

    const isWaiting = this.engine.waitingForTeammates;
    const isClient = this.engine.net.role === 'client';

    const cardsHtml = choices
      .map((c, idx) => {
        const tier = RARITY_TIERS[c.rarity] ?? RARITY_TIERS.common;
        const rLabel = c.rarityLabel ?? tier.label;
        const mKey = c.evolutionId ?? c.weaponId ?? c.relicId ?? '';
        const modelAttr = mKey && DETAILED_MODELS[mKey] ? `data-model-key="${this.esc(mKey)}"` : '';
        return `
        <div class="upgrade-card rarity-${c.rarity}" data-upg-idx="${idx}" style="position:relative">
          <span class="key-badge" style="position:absolute;top:10px;left:10px">[${idx + 1}]</span>
          <div style="width:100%">
            <div class="card-icon-frame">
              <img class="card-icon-img" src="${c.icon}" ${modelAttr} alt="${this.esc(c.title)}" />
            </div>
            <span class="card-tag rarity-badge-${c.rarity}" style="margin-bottom:8px;display:inline-block">${this.esc(rLabel)}</span>
            <div class="card-title">${this.esc(c.title)}</div>
            <div class="card-sub" style="margin:5px 0">${this.esc(c.subtitle)}</div>
            <div class="card-desc" style="margin-top:8px">${this.esc(c.description)}</div>
            ${c.statPreview ? `<div class="card-stat-preview">${this.esc(c.statPreview)}</div>` : ''}
          </div>
          ${
            !isClient && c.kind !== 'stat' && c.kind !== 'evolution' && run.banishesLeft > 0
              ? `<button class="btn-secondary" data-banish-idx="${idx}" style="font-size:11px;padding:6px 12px;margin-top:6px">Banish (${run.banishesLeft}) <span class="key-badge">Shift+${idx + 1}</span></button>`
              : '<div style="height:8px"></div>'
          }
        </div>
      `;
      })
      .join('');

    modal.innerHTML = `
      <div class="modal-box">
        <div class="modal-header">
          <div class="modal-title">Level ${run.level} — MCAST Commute Draft</div>
          <div class="modal-sub">
            ${
              isWaiting
                ? 'Choice locked in! Waiting for your teammates to pick...'
                : `Rarity Mod ×${run.stats.rarityMod.toFixed(2)} • Tad-duluri! › Ostja, tajjeb! › Mhux ħażin... › Uwijja.`
            }
          </div>
          ${
            !isWaiting
              ? `<div class="levelup-timer-wrap">
                  <div class="levelup-timer-label" id="levelup-timer-text">Auto-pick in ${Math.ceil(this.engine.levelUpTimeLeft)}s</div>
                  <div class="progress-track"><div class="levelup-timer-fill" id="levelup-timer-fill" style="width:${((this.engine.levelUpTimeLeft / Math.max(1, this.engine.getLevelUpDuration())) * 100).toFixed(1)}%"></div></div>
                </div>`
              : ''
          }
        </div>
        ${isWaiting ? '<div style="text-align:center;padding:30px;font-weight:800;color:#ffd94a">⏳ Waiting for teammates...</div>' : `<div class="grid-3">${cardsHtml}</div>`}
        <div class="modal-footer">
          ${
            !isClient && !isWaiting
              ? `<button class="btn-secondary" id="btn-reroll" ${run.rerollsLeft <= 0 ? 'disabled' : ''}>Reroll Cards (${run.rerollsLeft} left) <span class="key-badge">R</span></button>`
              : ''
          }
        </div>
      </div>
    `;
    this.uiRoot.appendChild(modal);
    this.levelUpTimerText = modal.querySelector('#levelup-timer-text');
    this.levelUpTimerFill = modal.querySelector('#levelup-timer-fill');

    modal.querySelectorAll('[data-upg-idx]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('[data-banish-idx]')) return;
        const idx = Number((el as HTMLElement).dataset.upgIdx);
        this.engine.selectUpgradeChoice(idx);
      });
    });
    modal.querySelectorAll('[data-banish-idx]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = Number((btn as HTMLElement).dataset.banishIdx);
        this.engine.banishUpgradeChoice(idx);
      });
    });
    modal.querySelector('#btn-reroll')?.addEventListener('click', () => {
      this.engine.rerollUpgradeChoices();
    });
  }

  updateLevelUpTimer(secondsLeft: number): void {
    if (this.levelUpTimerText) {
      this.levelUpTimerText.textContent = `Auto-pick in ${Math.max(0, Math.ceil(secondsLeft))}s`;
    }
    if (this.levelUpTimerFill) {
      const maxDur = Math.max(1, this.engine.getLevelUpDuration());
      const pct = Math.max(0, Math.min(100, (secondsLeft / maxDur) * 100));
      this.levelUpTimerFill.style.width = `${pct.toFixed(1)}%`;
      this.levelUpTimerFill.classList.toggle('urgent', secondsLeft <= 5);
    }
  }

  private renderRouteModal(choices: RouteOption[]): void {
    const modal = document.createElement('div');
    modal.className = 'modal-overlay ui-interactive';
    const cardsHtml = choices
      .map(
        (r, idx) => `
        <div class="upgrade-card rarity-uncommon" data-route-idx="${idx}" style="position:relative">
          <span class="key-badge" style="position:absolute;top:10px;left:10px">[${idx + 1}]</span>
          <div style="width:100%">
            <div class="card-icon-frame">
              <img class="card-icon-img" src="${r.icon}" alt="${this.esc(r.title)}" />
            </div>
            <div class="card-title" style="margin-top:6px">${this.esc(r.title)}</div>
            <div class="card-sub">${this.esc(r.subtitle)}</div>
            <div class="card-desc" style="margin-top:8px">${this.esc(r.description)}</div>
          </div>
          <div class="card-tag" style="color:#ffd94a">${this.esc(r.modifierLabel)}</div>
        </div>
      `
      )
      .join('');

    modal.innerHTML = `
      <div class="modal-box">
        <div class="modal-header">
          <div class="modal-title">Zone Cleared! Choose Your Path Down</div>
          <div class="modal-sub">Pick your next leg toward Valletta Bus Terminal, then all players visit Il-Kjosk</div>
        </div>
        <div class="grid-3">${cardsHtml}</div>
      </div>
    `;
    this.uiRoot.appendChild(modal);
    modal.querySelectorAll('[data-route-idx]').forEach((el) => {
      el.addEventListener('click', () => {
        this.engine.selectRouteChoice(Number((el as HTMLElement).dataset.routeIdx));
      });
    });
  }

  private renderShopModal(items: ShopItem[]): void {
    const run = this.engine.run;
    if (!run) return;
    const isWaiting = this.engine.waitingForTeammates;
    const modal = document.createElement('div');
    modal.className = 'modal-overlay ui-interactive';

    const itemsHtml = items
      .map((item, idx) => {
        const disabled = isWaiting || item.sold || run.euros < item.cost;
        const mKey = resolveShopItemModelKey(item);
        return `
          <div class="select-card" style="cursor:default">
            <div class="card-title-row">
              <div style="display:flex;align-items:center;gap:9px">
                <img class="shop-icon-img" src="${item.icon}" ${mKey ? `data-model-key="${this.esc(mKey)}"` : ''} alt="${this.esc(item.name)}" />
                <span class="card-title">${this.esc(item.name)}</span>
              </div>
              <span class="card-tag" style="color:#ffd94a">€${item.cost}</span>
            </div>
            <div class="card-sub">${this.esc(item.subtitle)}</div>
            <div class="card-desc">${this.esc(item.description)}</div>
            <div style="margin-top:8px">
              <button class="btn-secondary" data-shop-idx="${idx}" ${disabled ? 'disabled' : ''}>
                ${item.sold ? 'SOLD' : `Buy €${item.cost}`} <span class="key-badge">${idx + 1}</span>
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    const isVendor = this.engine.currentShopReason === 'vendor';
    const shopHeading = isVendor ? '🕶️ Sunglasses Vendor' : 'Il-Kjosk';
    const shopSub = isWaiting
      ? `Ready! Waiting for teammates to finish shopping...`
      : isVendor
        ? 'Boss, special price for you! Random street deals before he moves on.'
        : this.engine.currentShopReason === 'level_cap'
          ? 'Post-Cap Bonus Shop (Every 10 Levels past Cap!)'
          : 'Every player can buy supplies before heading down!';
    const continueLabel = isVendor ? 'Grazzi Boss, Continue →' : 'Continue Commute →';

    modal.innerHTML = `
      <div class="modal-box">
        <div class="modal-header">
          <div class="modal-title">${shopHeading} — Team Wallet: <span style="color:#ffd94a">€${run.euros}</span></div>
          <div class="modal-sub">${shopSub}</div>
        </div>
        ${isWaiting ? '<div style="text-align:center;padding:24px;font-weight:800;color:#ffd94a">⏳ Waiting for teammates...</div>' : `<div class="grid-3">${itemsHtml}</div>`}
        <div class="modal-footer">
          ${isWaiting ? '' : `<button class="btn-gold" id="btn-shop-continue">${continueLabel} <span class="key-badge">Enter</span></button>`}
        </div>
      </div>
    `;
    this.uiRoot.appendChild(modal);

    modal.querySelectorAll('[data-shop-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.buyShopItem(Number((btn as HTMLElement).dataset.shopIdx));
      });
    });
    modal.querySelector('#btn-shop-continue')?.addEventListener('click', () => {
      this.engine.leaveShopToNextZone();
    });
  }

  private renderPauseModal(): void {
    const run = this.engine.run;
    const isCoop = this.engine.net.role !== 'solo';
    const effOpacityPct = Math.round((this.engine.saveData.effectOpacity ?? 1) * 100);
    const modal = document.createElement('div');
    modal.className = 'modal-overlay ui-interactive';

    const weaponsHtml = run
      ? Array.from(run.weapons.entries())
          .map(([id, lv]) => {
            const def = WEAPONS[id];
            const isEvo = def.evolutionId && run.hasEvolution(def.evolutionId);
            const evo = isEvo ? EVOLUTIONS[def.evolutionId!] : null;
            const spec = def.levels[Math.min(lv - 1, def.levels.length - 1)];
            return `
              <div class="pause-skill-row">
                <img class="shop-icon-img" src="${evo ? evo.icon : def.icon}" data-model-key="${evo ? evo.id : id}" alt="${this.esc(def.name)}" />
                <div>
                  <div style="font-weight:800;font-size:13px;color:${evo ? '#ffd94a' : '#ffffff'}">${this.esc(evo ? `${evo.name} (Evolved)` : `${def.name} Lv.${lv}`)}</div>
                  <div style="font-size:11px;color:#34d6c4">DMG ${Math.round(spec.damage * run.getWeaponEffectiveMult(id))} • CD ${spec.cooldown.toFixed(2)}s • Shots ${spec.count}</div>
                  <div style="font-size:11px;color:#b6c7d9">${this.esc(evo ? evo.description : def.description)}</div>
                </div>
              </div>
            `;
          })
          .join('')
      : '';

    const relicsHtml = run
      ? run.relics
          .map((r) => {
            const rel = RELICS[r];
            const rLv = run.getRelicLevel(r);
            return `
              <div class="pause-skill-row">
                <img class="shop-icon-img" src="${rel.icon}" data-model-key="${r}" alt="${this.esc(rel.name)}" />
                <div>
                  <div style="font-weight:800;font-size:13px;color:#f5c644">${this.esc(rel.name)} <span style="color:#34d6c4">Lv.${rLv}/${run.getMaxRelicLevel()}</span></div>
                  <div style="font-size:11px;color:#b6c7d9">${this.esc(rel.description)}</div>
                </div>
              </div>
            `;
          })
          .join('')
      : '';

    const synHtml = run
      ? SYNERGY_DEFS.map((syn) => {
          const active = run.activeSynergies.includes(syn.id);
          return `
            <div class="pause-skill-row" style="${active ? '' : 'opacity:0.48'}">
              <span style="font-size:16px">${active ? '⚡' : '○'}</span>
              <div>
                <div style="font-weight:800;font-size:12px;color:${active ? '#4af29d' : '#b6c7d9'}">${this.esc(syn.name)} ${active ? '(ACTIVE)' : ''}</div>
                <div style="font-size:10.5px;color:#34d6c4">${this.esc(syn.effectText)}</div>
                <div style="font-size:10.5px;color:#b6c7d9">${this.esc(syn.requirement)}</div>
              </div>
            </div>
          `;
        }).join('')
      : '';

    const statsLine = run
      ? `Ħajja ${Math.ceil(run.stats.hp)}/${run.stats.maxHp} • DMG ${Math.round(run.stats.damageMult * 100)}% • Rarity ×${run.stats.rarityMod.toFixed(2)} • ${run.isAtLevelCap() ? 'All Items MAXED' : `Max Wpn Lv.${run.getMaxWeaponLevel()} • Acc Lv.${run.getMaxRelicLevel()}`}`
      : '';

    const speedButtonsHtml = ([1, 2, 3, 4, 5] as const)
      .map(
        (spd) =>
          `<button class="speed-pill-btn ${(!isCoop ? this.engine.saveData.gameSpeed : 1) === spd ? 'active' : ''}" data-set-speed="${spd}" ${isCoop ? 'disabled' : ''}>${spd}x</button>`
      )
      .join('');

    modal.innerHTML = `
      <div class="modal-box" style="max-width:820px;text-align:center">
        <div class="modal-header">
          <div class="modal-title">Commute Paused${isCoop && this.engine.pausedByName ? ` (by ${this.esc(this.engine.pausedByName)})` : ''}</div>
          <div class="modal-sub">${this.esc(statsLine)}</div>
        </div>
        <div class="pause-grid">
          <div style="display:flex;flex-direction:column;gap:8px">
            <button class="btn-primary" id="btn-pause-resume">Resume <span class="key-badge">Esc</span></button>
            <div class="speed-selector-box">
              <div style="font-size:11px;font-weight:800;color:#b6c7d9;margin-bottom:5px">Run Speed ${isCoop ? '(Disabled in Co-op)' : '<span class="key-badge">S</span>'}</div>
              <div class="speed-pill-row">${speedButtonsHtml}</div>
            </div>
            <div class="opacity-slider-box">
              <div style="display:flex;justify-content:space-between;font-size:11px;font-weight:800;color:#b6c7d9;margin-bottom:4px">
                <span>Player Effect Opacity</span>
                <span id="lbl-effect-opacity" style="color:#ffd94a">${effOpacityPct}%</span>
              </div>
              <input type="range" id="range-effect-opacity" min="0" max="100" step="5" value="${effOpacityPct}" style="width:100%" />
            </div>
            <button class="btn-secondary" id="btn-pause-autopick" style="${this.engine.saveData.autoPickUpgrades ? 'border-color:#ffd94a;color:#ffd94a;background:rgba(48,72,32,0.72)' : ''}">Auto-Pick Level-Ups: ${this.engine.saveData.autoPickUpgrades ? 'ON' : 'OFF'} <span class="key-badge">A</span></button>
            <button class="btn-secondary" id="btn-pause-bg" ${isCoop ? 'disabled' : ''} style="${isCoop || this.engine.saveData.runInBackground ? 'border-color:#34d6c4;color:#8ff7ea;background:rgba(16,86,94,0.68)' : ''}">Run Unfocused: ${isCoop ? 'LOCKED ON (Co-op)' : this.engine.saveData.runInBackground ? 'ON' : 'OFF'}</button>
            <button class="btn-secondary" id="btn-pause-autofire">${this.engine.saveData.autoFire ? 'Auto-Fire: ON' : 'Auto-Fire: OFF'} <span class="key-badge">F</span></button>
            <button class="btn-secondary" id="btn-pause-autoaim">${this.engine.saveData.autoAim ? 'Auto-Aim: ON' : 'Auto-Aim: OFF'} <span class="key-badge">Q</span></button>
            <button class="btn-secondary" id="btn-pause-mute">${this.engine.saveData.muted ? '🔇 Unmute Audio' : '🔊 Mute Audio'} <span class="key-badge">M</span></button>
            <button class="btn-secondary" id="btn-pause-quit" style="border-color:#d63c3c;color:#ff9494">Abandon Run</button>
          </div>
          <div class="pause-skills-panel">
            <div class="section-label" style="margin-bottom:4px">Weapons (${run?.weapons.size ?? 0}/${run?.maxWeaponSlots ?? 4})</div>
            ${weaponsHtml}
            ${relicsHtml ? `<div class="section-label" style="margin:10px 0 4px">Accessories (${run?.relics.length ?? 0}/${run?.maxAccessorySlots ?? 4})</div>${relicsHtml}` : ''}
            <div class="section-label" style="margin:10px 0 4px">Build Synergies</div>
            ${synHtml}
          </div>
        </div>
      </div>
    `;
    this.uiRoot.appendChild(modal);

    modal.querySelector('#btn-pause-resume')?.addEventListener('click', () => this.engine.togglePause());
    modal.querySelectorAll('[data-set-speed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (isCoop) return;
        const spd = Number((btn as HTMLElement).dataset.setSpeed) as 1 | 2 | 3 | 4 | 5;
        this.engine.setGameSpeed(spd);
      });
    });

    const opSlider = modal.querySelector('#range-effect-opacity') as HTMLInputElement | null;
    const opLabel = modal.querySelector('#lbl-effect-opacity');
    opSlider?.addEventListener('input', () => {
      const pct = Number(opSlider.value);
      if (opLabel) opLabel.textContent = `${pct}%`;
      this.engine.setEffectOpacity(pct / 100, true);
    });

    modal.querySelector('#btn-pause-autopick')?.addEventListener('click', () => {
      this.engine.toggleAutoPickUpgrades();
    });
    modal.querySelector('#btn-pause-bg')?.addEventListener('click', () => {
      if (isCoop) return;
      this.engine.toggleRunInBackground();
    });
    modal.querySelector('#btn-pause-autofire')?.addEventListener('click', () => {
      this.engine.toggleAutoFire();
    });
    modal.querySelector('#btn-pause-autoaim')?.addEventListener('click', () => {
      this.engine.toggleAutoAim();
    });
    modal.querySelector('#btn-pause-mute')?.addEventListener('click', () => {
      this.engine.toggleMute();
    });
    modal.querySelector('#btn-pause-quit')?.addEventListener('click', () => this.engine.abandonRunToMenu());
  }

  private renderSummaryModal(victory: boolean): void {
    const run = this.engine.run;
    const mapCfg = MAP_CONFIGS[run?.mapId ?? this.engine.selectedMap];
    const earned = this.engine.getLastStipendjuEarned();
    const durationSec = Math.max(1, run?.elapsedSec ?? 1);
    const statsList: PlayerCombatStats[] = this.engine.getLastRunCombatStats();
    const fallbackStat: PlayerCombatStats = {
      id: this.engine.net.localPeerId,
      name: this.engine.playerName,
      classId: run?.classId ?? this.engine.selectedClass,
      totalDamageDealt: Math.round(run?.damageDealt ?? 0),
      damageTaken: Math.round(run?.damageTaken ?? 0),
      avgDps: Math.round(((run?.damageDealt ?? 0) / durationSec) * 10) / 10,
      weaponDamage: { ...(run?.weaponDamage ?? {}) },
    };
    const effectiveList = statsList.length > 0 ? statsList : [fallbackStat];

    const isTeamView = effectiveList.length > 1 && this.summarySelectedActorId === '__TEAM__';
    if (
      !isTeamView &&
      (!this.summarySelectedActorId || !effectiveList.some((s) => s.id === this.summarySelectedActorId))
    ) {
      const localEntry = effectiveList.find((s) => s.id === this.engine.net.localPeerId);
      this.summarySelectedActorId = localEntry ? localEntry.id : effectiveList[0].id;
    }

    let activeStat: PlayerCombatStats;
    if (effectiveList.length > 1 && this.summarySelectedActorId === '__TEAM__') {
      const mergedWeapons: Record<string, number> = {};
      let sumDealt = 0;
      let sumTaken = 0;
      for (const s of effectiveList) {
        sumDealt += s.totalDamageDealt;
        sumTaken += s.damageTaken;
        for (const [wk, wv] of Object.entries(s.weaponDamage)) {
          mergedWeapons[wk] = (mergedWeapons[wk] ?? 0) + wv;
        }
      }
      activeStat = {
        id: '__TEAM__',
        name: 'Team Total',
        classId: effectiveList[0].classId,
        totalDamageDealt: Math.round(sumDealt),
        damageTaken: Math.round(sumTaken),
        avgDps: Math.round((sumDealt / durationSec) * 10) / 10,
        weaponDamage: mergedWeapons,
      };
    } else {
      activeStat = effectiveList.find((s) => s.id === this.summarySelectedActorId) ?? effectiveList[0];
    }

    const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
    const weaponEntries = Object.entries(activeStat.weaponDamage).sort((a, b) => b[1] - a[1]);
    const topWeaponDmg = Math.max(1, weaponEntries[0]?.[1] ?? 1);
    const totalWeaponDmg = Math.max(1, weaponEntries.reduce((acc, [, v]) => acc + v, 0));

    const switcherHtml =
      effectiveList.length > 1
        ? `<div class="speed-pill-row" style="margin-bottom:8px;flex-wrap:wrap;display:flex;gap:6px">
            <button class="speed-pill-btn ${this.summarySelectedActorId === '__TEAM__' ? 'active' : ''}" data-sum-actor="__TEAM__">Team Total</button>
            ${effectiveList
              .map(
                (s) =>
                  `<button class="speed-pill-btn ${this.summarySelectedActorId === s.id ? 'active' : ''}" data-sum-actor="${this.esc(s.id)}">${this.esc(s.name)}</button>`
              )
              .join('')}
          </div>`
        : '';

    const breakdownHtml =
      weaponEntries.length === 0
        ? `<div class="card-desc" style="padding:6px 0">No weapon damage recorded this run.</div>`
        : weaponEntries
            .map(([wk, dmg]) => {
              const info = this.describeDamageSource(wk);
              const pctOfTotal = Math.round((dmg / totalWeaponDmg) * 100);
              const pctBar = Math.max(5, Math.round((dmg / topWeaponDmg) * 100));
              const dps = (dmg / durationSec).toFixed(1);
              return `
                <div class="dmg-bar-row">
                  <img class="shop-icon-img" style="width:26px;height:26px" src="${info.icon}" ${DETAILED_MODELS[wk] ? `data-model-key="${this.esc(wk)}"` : ''} alt="${this.esc(info.name)}" />
                  <div style="flex:1;min-width:0">
                    <div style="display:flex;justify-content:space-between;font-size:11.5px;font-weight:700;gap:8px">
                      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${this.esc(info.name)}</span>
                      <span style="color:#ffd94a;white-space:nowrap">${fmt(dmg)} (${dps}/s • ${pctOfTotal}%)</span>
                    </div>
                    <div class="dmg-bar-track"><div class="dmg-bar-fill" style="width:${pctBar}%"></div></div>
                  </div>
                </div>
              `;
            })
            .join('');

    const isFunMode = run ? isFunSurvivalMode(run.gameMode) : false;
    const funBeat10m = isFunMode && durationSec >= 600;
    const modalTitle = isFunMode
      ? funBeat10m
        ? '🏆 Għal Pjaċir Champion!'
        : `🎉 ${GAME_MODES[run!.gameMode].shortLabel} — Run Complete!`
      : victory
        ? mapCfg.victoryTitle
        : '💸 Tlift il-Linja!';
    const modalSub = isFunMode
      ? funBeat10m
        ? `Incredible! You survived ${this.formatClock(Math.round(durationSec))} and unlocked the 10-minute class!`
        : `You survived ${this.formatClock(Math.round(durationSec))}! Unlockable items trigger at 2m, 5m, 8m & 10m.`
      : victory
        ? mapCfg.victoryDesc
        : 'Too many "Have 1 euro for the bus?" guilt-trips wore down your Ħajja!';
    const funBadgeHtml =
      isFunMode && run
        ? (() => {
            const fm = run.gameMode as FunModeId;
            const unlocked = this.engine.lastRunFunUnlocks
              .map((lbl) => `<span class="daily-pill" style="color:#4af29d;border-color:#4af29d">🎁 Unlocked: ${this.esc(lbl)}</span>`)
              .join('');
            const nextMs = FUN_MODE_MILESTONES[fm].find((m) => durationSec < m.timeSec);
            const nextPill = nextMs
              ? `<span class="daily-pill" style="color:#70d6ff">Next Reward at ${this.formatClock(nextMs.timeSec)}: ${this.esc(nextMs.label)}</span>`
              : '';
            return unlocked + nextPill;
          })()
        : '';

    const modal = document.createElement('div');
    modal.className = 'modal-overlay ui-interactive';

    modal.innerHTML = `
      <div class="modal-box" style="max-width:720px;text-align:center">
        <div class="modal-header">
          <div class="modal-title">${this.esc(modalTitle)}</div>
          <div class="modal-sub">${this.esc(modalSub)}</div>
        </div>
        <div class="stats-kpi-grid" style="margin-bottom:12px;text-align:left">
          <div class="stat-mini-kpi"><div class="card-sub">Score / Kills</div><div class="card-title">${fmt(run?.score ?? 0)} • ${fmt(run?.kills ?? 0)}</div></div>
          <div class="stat-mini-kpi"><div class="card-sub">Stipendju Earned</div><div class="card-title" style="color:#ffd94a">${isFunMode ? '0 (Għal Pjaċir)' : `+${earned} (${this.engine.saveData.stipendju})`}</div></div>
          <div class="stat-mini-kpi"><div class="card-sub">Location / Time</div><div class="card-title">${this.esc(mapCfg.name)} • ${this.formatClock(Math.round(durationSec))}</div></div>
          <div class="stat-mini-kpi"><div class="card-sub">Damage Dealt</div><div class="card-title" style="color:#ff9f43">${fmt(activeStat.totalDamageDealt)}</div></div>
          <div class="stat-mini-kpi"><div class="card-sub">Average DPS</div><div class="card-title" style="color:#34d6c4">${activeStat.avgDps.toFixed(1)}/s</div></div>
          <div class="stat-mini-kpi"><div class="card-sub">Damage Taken</div><div class="card-title" style="color:#ff6b6b">${fmt(activeStat.damageTaken)}</div></div>
        </div>
        <div class="summary-dmg-panel" style="text-align:left;margin-bottom:14px">
          <div style="font-size:12px;font-weight:800;color:#b6c7d9;margin-bottom:6px">Weapon Damage Breakdown — ${this.esc(activeStat.name)}</div>
          ${switcherHtml}
          <div class="summary-dmg-scroll">${breakdownHtml}</div>
        </div>
        ${
          this.engine.lastRunMasteryReport || this.engine.lastRunNewAchievements.length > 0 || funBadgeHtml
            ? `<div class="daily-badge-row" style="justify-content:center;margin-bottom:12px">
                ${funBadgeHtml}
                ${
                  this.engine.lastRunMasteryReport
                    ? `<span class="daily-pill" style="color:#ffd94a">🎓 ${this.esc(STUDENT_CLASSES[this.engine.lastRunMasteryReport.classId].name.replace(' Student', ''))} Mastery Lv.${this.engine.lastRunMasteryReport.levelAfter} (+${this.engine.lastRunMasteryReport.xpGained} XP)${this.engine.lastRunMasteryReport.unlockedAlt ? ' • ⭐ ALT SPECIAL UNLOCKED!' : ''}</span>`
                    : ''
                }
                ${this.engine.lastRunNewAchievements.map((a) => `<span class="daily-pill" style="color:#4af29d;border-color:#4af29d">🏅 ${this.esc(a)}</span>`).join('')}
              </div>`
            : ''
        }
        <div class="modal-footer">
          <button class="btn-secondary" id="btn-save-run-card">📸 Save Card (PNG)</button>
          ${victory && !mapCfg.endlessOnly && this.engine.net.role !== 'client' ? `<button class="btn-gold" id="btn-endless">Endless Mode (L-Aħħar Linja) <span class="key-badge">E</span></button>` : ''}
          ${this.engine.net.role !== 'client' ? `<button class="btn-primary" id="btn-play-again">Play Again <span class="key-badge">Enter</span></button>` : ''}
          <button class="btn-secondary" id="btn-to-menu">Main Menu <span class="key-badge">Esc</span></button>
        </div>
      </div>
    `;
    this.uiRoot.appendChild(modal);

    modal.querySelectorAll('[data-sum-actor]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.summarySelectedActorId = (btn as HTMLElement).dataset.sumActor ?? null;
        this.renderState(victory ? 'VICTORY' : 'GAME_OVER');
      });
    });
    modal.querySelector('#btn-save-run-card')?.addEventListener('click', () => {
      exportRunVictoryCardPng({
        victory,
        mapId: run?.mapId ?? this.engine.selectedMap,
        difficultyId: run?.difficultyId ?? this.engine.selectedDifficulty,
        classId: run?.classId ?? this.engine.selectedClass,
        nightMode: Boolean(run?.nightMode ?? this.engine.nightMode),
        isDaily: Boolean(run?.isDailyChallenge),
        score: run?.score ?? 0,
        kills: run?.kills ?? 0,
        bossKills: run?.bossKills ?? 0,
        durationSec,
        stipendjuEarned: earned,
        avgDps: activeStat.avgDps,
        damageDealt: activeStat.totalDamageDealt,
        damageTaken: activeStat.damageTaken,
        mutators: run?.mutators ?? this.engine.selectedMutators,
        seed: run?.seed ?? this.engine.seedInput,
        playerName: activeStat.name,
      });
    });
    modal.querySelector('#btn-endless')?.addEventListener('click', () => {
      this.engine.continueEndlessFromVictory();
    });
    modal.querySelector('#btn-play-again')?.addEventListener('click', () => {
      this.engine.retryLastRun();
    });
    modal.querySelector('#btn-to-menu')?.addEventListener('click', () => {
      this.engine.abandonRunToMenu();
    });
  }

  /**
   * Right-side semi-transparent touch movement joystick anchored strictly at the player's
   * exact initial touch-down position (base stays put while thumb drags up/down/left/right!),
   * paired with left-side DASH & SKILL action buttons.
   */
  private bindTouchControls(hud: HTMLElement): void {
    const joyZone = hud.querySelector('#touch-joystick') as HTMLDivElement | null;
    const base = hud.querySelector('#touch-joystick-base') as HTMLDivElement | null;
    const knob = hud.querySelector('#touch-joystick-knob') as HTMLDivElement | null;
    if (joyZone && base && knob) {
      let activePointerId: number | null = null;
      let originX = 0;
      let originY = 0;
      let maxRadius = 42;
      const deadzone = 5;

      const updateStick = (clientX: number, clientY: number) => {
        const dx = clientX - originX;
        const dy = clientY - originY;
        const dist = Math.hypot(dx, dy);
        if (dist < deadzone) {
          knob.style.transform = 'translate3d(0, 0, 0)';
          this.engine.setVirtualMove(0, 0);
          return;
        }
        const clamped = Math.min(maxRadius, dist);
        const ang = Math.atan2(dy, dx);
        const kx = Math.cos(ang) * clamped;
        const ky = Math.sin(ang) * clamped;
        knob.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0)`;
        this.engine.setVirtualMove(kx / maxRadius, ky / maxRadius);
      };

      const resetStick = () => {
        activePointerId = null;
        base.classList.remove('active', 'anchored');
        base.style.left = '';
        base.style.top = '';
        knob.style.transform = 'translate3d(0, 0, 0)';
        this.engine.setVirtualMove(0, 0);
      };

      joyZone.addEventListener('pointerdown', (e) => {
        if (activePointerId !== null) return;
        e.preventDefault();
        e.stopPropagation();
        this.closeHudTooltips();
        activePointerId = e.pointerId;
        try {
          joyZone.setPointerCapture(e.pointerId);
        } catch {
          // ignore if capture unsupported
        }

        maxRadius = Math.max(24, Math.round((base.clientWidth || 88) * 0.42));

        // Anchor the semi-transparent joystick base strictly at exact touch point!
        originX = e.clientX;
        originY = e.clientY;
        base.classList.add('active', 'anchored');
        base.style.left = `${originX}px`;
        base.style.top = `${originY}px`;
        knob.style.transform = 'translate3d(0, 0, 0)';
        this.engine.setVirtualMove(0, 0);
      });

      joyZone.addEventListener('pointermove', (e) => {
        if (e.pointerId !== activePointerId) return;
        e.preventDefault();
        updateStick(e.clientX, e.clientY);
      });

      const endPointer = (e: PointerEvent) => {
        if (e.pointerId !== activePointerId) return;
        try {
          if (joyZone.hasPointerCapture(e.pointerId)) {
            joyZone.releasePointerCapture(e.pointerId);
          }
        } catch {
          // ignore
        }
        resetStick();
      };
      joyZone.addEventListener('pointerup', endPointer);
      joyZone.addEventListener('pointercancel', endPointer);
      joyZone.addEventListener('lostpointercapture', endPointer);
    }

    this.touchDashBtn?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.engine.triggerMobileDash();
    });

    this.touchSkillBtn?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.engine.triggerMobileSkill();
    });

    const swapBtn = hud.querySelector('#btn-touch-swap') as HTMLButtonElement | null;
    const touchRoot = hud.querySelector('#touch-controls') as HTMLDivElement | null;
    swapBtn?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const swapped = this.engine.toggleSwapTouchControls();
      touchRoot?.classList.toggle('swapped', swapped);
    });

    const zoomHoldBtn = hud.querySelector('#btn-zoom-hold') as HTMLButtonElement | null;
    const zoomGauge = hud.querySelector('#mobile-zoom-gauge') as HTMLDivElement | null;
    const zoomFill = hud.querySelector('#mobile-zoom-gauge-fill') as HTMLDivElement | null;
    if (zoomHoldBtn && zoomGauge && zoomFill) {
      let zoomPointerId: number | null = null;
      let startY = 0;
      let startZoom = this.engine.getCameraZoom();
      const syncFill = (z: number) => {
        // Higher fill = zoomed closer / further indicator
        const pct = ((1.85 - z) / (1.85 - 0.62)) * 100;
        zoomFill.style.height = `${Math.max(4, Math.min(100, pct)).toFixed(1)}%`;
      };
      syncFill(startZoom);

      zoomHoldBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        zoomPointerId = e.pointerId;
        startY = e.clientY;
        startZoom = this.engine.getCameraZoom();
        syncFill(startZoom);
        zoomGauge.classList.add('is-visible');
        try {
          zoomHoldBtn.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      });

      zoomHoldBtn.addEventListener('pointermove', (e) => {
        if (e.pointerId !== zoomPointerId) return;
        e.preventDefault();
        const dy = e.clientY - startY;
        // Drag up => zoom in (lower cameraZoom); drag down => zoom out
        const nextZoom = Math.max(0.62, Math.min(1.85, startZoom + dy * 0.0065));
        this.engine.setCameraZoom(nextZoom);
        syncFill(this.engine.getCameraZoom());
      });

      const endZoom = (e: PointerEvent) => {
        if (e.pointerId !== zoomPointerId) return;
        zoomPointerId = null;
        zoomGauge.classList.remove('is-visible');
        try {
          if (zoomHoldBtn.hasPointerCapture(e.pointerId)) {
            zoomHoldBtn.releasePointerCapture(e.pointerId);
          }
        } catch {
          // ignore
        }
      };
      zoomHoldBtn.addEventListener('pointerup', endZoom);
      zoomHoldBtn.addEventListener('pointercancel', endZoom);
      zoomHoldBtn.addEventListener('lostpointercapture', endZoom);
    }
  }

  private formatClock(totalSeconds: number): string {
    const mins = Math.floor(Math.max(0, totalSeconds) / 60);
    const secs = Math.floor(Math.max(0, totalSeconds) % 60);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  private esc(str: string): string {
    return str
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }
}
