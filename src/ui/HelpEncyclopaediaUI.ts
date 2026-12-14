import { PALETTE_CSS } from '../data/artDirection';
import { STAT_ENCYCLOPAEDIA, type StatEncyclopaediaEntry } from '../data/statEncyclopaedia';

type CategoryFilter = 'All' | StatEncyclopaediaEntry['category'];

const CATEGORY_TABS: readonly CategoryFilter[] = [
  'All',
  'Core Offense',
  'Defense & Sustain',
  'Utility & Progression',
  'World & Enemy Scaling',
];

const CATEGORY_ACCENTS: Record<StatEncyclopaediaEntry['category'], { border: string; badgeBg: string; badgeText: string }> = {
  'Core Offense': {
    border: '#e07a5f',
    badgeBg: 'rgba(164, 71, 53, 0.34)',
    badgeText: '#ffbfa8',
  },
  'Defense & Sustain': {
    border: '#34d6c4',
    badgeBg: 'rgba(17, 163, 148, 0.28)',
    badgeText: '#7bf0e2',
  },
  'Utility & Progression': {
    border: '#f5c644',
    badgeBg: 'rgba(223, 175, 57, 0.24)',
    badgeText: '#ffe082',
  },
  'World & Enemy Scaling': {
    border: '#5db8e6',
    badgeBg: 'rgba(49, 124, 156, 0.32)',
    badgeText: '#9bdaf8',
  },
};

const STYLES_ID = 'help-encyclopaedia-styles';
const MODAL_ID = 'help-encyclopaedia-modal';
let activeModalClose: (() => void) | null = null;

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function ensureHelpStyles(): void {
  if (document.getElementById(STYLES_ID)) return;

  const style = document.createElement('style');
  style.id = STYLES_ID;
  style.textContent = `
    .help-fab {
      position: fixed;
      bottom: 14px;
      bottom: calc(14px + env(safe-area-inset-bottom, 0px));
      right: 14px;
      right: calc(14px + env(safe-area-inset-right, 0px));
      z-index: 40;
      width: 44px;
      height: 44px;
      border-radius: 50%;
      border: 2px solid var(--gold, ${PALETTE_CSS.euroGold});
      background: radial-gradient(circle at 30% 25%, #23476d 0%, #0f2136 86%);
      color: var(--limestone, ${PALETTE_CSS.limestone});
      font-family: 'Merriweather', Georgia, serif;
      font-size: 20px;
      font-weight: 900;
      line-height: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.48), 0 0 0 1px rgba(245, 198, 68, 0.22);
      touch-action: manipulation;
      -webkit-tap-highlight-color: transparent;
      transition: transform 0.14s ease, box-shadow 0.16s ease, border-color 0.16s ease, background 0.16s ease;
    }

    .help-fab:hover {
      transform: translateY(-2px) scale(1.05);
      border-color: #ffe07d;
      background: radial-gradient(circle at 30% 25%, #2d5a88 0%, #142c47 86%);
      box-shadow: 0 10px 24px rgba(0, 0, 0, 0.56), 0 0 14px rgba(245, 198, 68, 0.35);
    }

    .help-fab:active {
      transform: scale(0.95);
    }

    .help-fab:focus-visible {
      outline: 2px solid var(--teal-bright, #34d6c4);
      outline-offset: 3px;
    }

    .help-modal-overlay {
      position: fixed;
      inset: 0;
      z-index: 95;
      background: rgba(7, 15, 26, 0.8);
      backdrop-filter: blur(7px);
      display: flex;
      justify-content: center;
      align-items: center;
      padding: max(14px, env(safe-area-inset-top, 14px))
        max(14px, env(safe-area-inset-right, 14px))
        max(14px, env(safe-area-inset-bottom, 14px))
        max(14px, env(safe-area-inset-left, 14px));
      pointer-events: auto;
      touch-action: none;
    }

    .help-modal-box {
      width: 100%;
      max-width: 980px;
      max-height: 90dvh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      background: linear-gradient(180deg, rgba(16, 35, 57, 0.98) 0%, rgba(10, 22, 37, 0.99) 100%);
      border: 2px solid var(--gold, ${PALETTE_CSS.euroGold});
      border-radius: 18px;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(244, 230, 198, 0.14);
      color: var(--cream, #fcf7eb);
    }

    .help-modal-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 14px;
      padding: 18px 22px 14px;
      background: linear-gradient(180deg, rgba(24, 51, 80, 0.65) 0%, rgba(15, 33, 54, 0.3) 100%);
      border-bottom: 1px solid rgba(245, 198, 68, 0.25);
      flex-shrink: 0;
    }

    .help-modal-title-wrap {
      min-width: 0;
    }

    .help-modal-title {
      font-family: 'Merriweather', Georgia, serif;
      font-size: clamp(20px, 2.5vw, 25px);
      font-weight: 900;
      color: var(--limestone, ${PALETTE_CSS.limestone});
      line-height: 1.2;
    }

    .help-modal-sub {
      margin-top: 4px;
      font-size: 13px;
      color: var(--teal-bright, #34d6c4);
      line-height: 1.35;
    }

    .help-close-btn {
      width: 36px;
      height: 36px;
      flex-shrink: 0;
      border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.22);
      background: rgba(14, 29, 46, 0.86);
      color: var(--limestone, ${PALETTE_CSS.limestone});
      font-size: 18px;
      font-weight: 700;
      line-height: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      touch-action: manipulation;
      transition: background 0.14s ease, border-color 0.14s ease, transform 0.12s ease;
    }

    .help-close-btn:hover {
      background: rgba(164, 71, 53, 0.45);
      border-color: var(--gold, ${PALETTE_CSS.euroGold});
      transform: translateY(-1px);
    }

    .help-controls {
      padding: 14px 22px 12px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.1);
      background: rgba(12, 27, 44, 0.68);
      display: flex;
      flex-direction: column;
      gap: 10px;
      flex-shrink: 0;
    }

    .help-search-row {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .help-search-wrap {
      position: relative;
      flex: 1 1 280px;
      display: flex;
      align-items: center;
    }

    .help-search-icon {
      position: absolute;
      left: 12px;
      font-size: 14px;
      opacity: 0.78;
      pointer-events: none;
    }

    .help-search-input {
      width: 100%;
      padding: 9px 36px 9px 36px;
      border-radius: 10px;
      border: 1px solid rgba(245, 198, 68, 0.34);
      background: rgba(8, 18, 30, 0.82);
      color: var(--cream, #fcf7eb);
      font-family: inherit;
      font-size: 14px;
      font-weight: 500;
      outline: none;
      user-select: text;
      -webkit-user-select: text;
      touch-action: manipulation;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }

    .help-search-input::placeholder {
      color: rgba(182, 199, 217, 0.65);
    }

    .help-search-input:focus {
      border-color: var(--teal-bright, #34d6c4);
      box-shadow: 0 0 0 2px rgba(52, 214, 196, 0.22);
    }

    .help-search-clear {
      position: absolute;
      right: 8px;
      width: 24px;
      height: 24px;
      border-radius: 6px;
      border: none;
      background: rgba(255, 255, 255, 0.1);
      color: var(--cream, #fcf7eb);
      font-size: 12px;
      cursor: pointer;
      display: none;
      align-items: center;
      justify-content: center;
    }

    .help-search-clear.visible {
      display: inline-flex;
    }

    .help-count-pill {
      font-size: 12px;
      font-weight: 700;
      color: var(--muted, #b6c7d9);
      padding: 6px 11px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.12);
      white-space: nowrap;
    }

    .help-tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
    }

    .help-tab-btn {
      padding: 6px 12px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.16);
      background: rgba(255, 255, 255, 0.05);
      color: var(--muted, #b6c7d9);
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
      touch-action: manipulation;
      transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
    }

    .help-tab-btn:hover {
      background: rgba(255, 255, 255, 0.11);
      color: var(--cream, #fcf7eb);
    }

    .help-tab-btn.active {
      background: var(--teal, ${PALETTE_CSS.balconyGreen});
      border-color: var(--teal-bright, #34d6c4);
      color: #ffffff;
    }

    .help-modal-body {
      flex: 1;
      overflow-y: auto;
      padding: 16px 22px 22px;
      touch-action: pan-y;
      -webkit-overflow-scrolling: touch;
      overscroll-behavior: contain;
    }

    .help-cards-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
    }

    .help-stat-card {
      background: linear-gradient(180deg, rgba(24, 47, 74, 0.94) 0%, rgba(15, 31, 50, 0.96) 100%);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-left: 4px solid var(--card-accent, ${PALETTE_CSS.euroGold});
      border-radius: 14px;
      padding: 14px 16px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.26);
    }

    .help-stat-top {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
    }

    .help-stat-name {
      font-family: 'Merriweather', Georgia, serif;
      font-size: 16px;
      font-weight: 800;
      color: var(--limestone, ${PALETTE_CSS.limestone});
      line-height: 1.25;
    }

    .help-stat-mt {
      margin-top: 2px;
      font-size: 12.5px;
      font-style: italic;
      font-weight: 600;
      color: var(--gold, ${PALETTE_CSS.euroGold});
    }

    .help-stat-cat {
      flex-shrink: 0;
      padding: 3px 9px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.02em;
      border: 1px solid rgba(255, 255, 255, 0.16);
      white-space: nowrap;
    }

    .help-stat-summary {
      font-size: 13px;
      line-height: 1.45;
      color: var(--cream, #fcf7eb);
    }

    .help-block {
      border-radius: 10px;
      padding: 8px 10px;
      font-size: 12.5px;
      line-height: 1.42;
      user-select: text;
      -webkit-user-select: text;
    }

    .help-block-label {
      display: block;
      font-size: 10.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      margin-bottom: 3px;
    }

    .help-block-formula {
      background: rgba(7, 16, 28, 0.78);
      border: 1px solid rgba(52, 214, 196, 0.28);
      color: #93f7ea;
    }

    .help-block-formula .help-block-label {
      color: #46decb;
    }

    .help-block-formula code {
      font-family: ui-monospace, 'Cascadia Mono', 'Segoe UI Mono', Consolas, monospace;
      font-size: 12px;
      word-break: break-word;
    }

    .help-block-cap {
      background: rgba(245, 198, 68, 0.11);
      border: 1px solid rgba(245, 198, 68, 0.34);
      color: #fbe192;
    }

    .help-block-cap .help-block-label {
      color: var(--gold, ${PALETTE_CSS.euroGold});
    }

    .help-block-interactions {
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.1);
      color: #d6e2ee;
    }

    .help-block-interactions .help-block-label {
      color: var(--muted, #b6c7d9);
    }

    .help-empty {
      text-align: center;
      padding: 38px 18px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.04);
      border: 1px dashed rgba(245, 198, 68, 0.35);
      color: var(--muted, #b6c7d9);
    }

    .help-empty-title {
      font-size: 16px;
      font-weight: 800;
      color: var(--limestone, ${PALETTE_CSS.limestone});
      margin-bottom: 6px;
    }

    .help-reset-btn {
      margin-top: 12px;
      padding: 8px 16px;
      border-radius: 10px;
      border: 1px solid var(--teal-bright, #34d6c4);
      background: var(--teal, ${PALETTE_CSS.balconyGreen});
      color: #ffffff;
      font-family: inherit;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }

    @media (max-width: 760px) {
      .help-modal-header {
        padding: 14px 16px 12px;
      }

      .help-controls {
        padding: 12px 16px;
      }

      .help-modal-body {
        padding: 12px 16px 18px;
      }

      .help-cards-grid {
        grid-template-columns: minmax(0, 1fr);
      }

      .help-stat-top {
        flex-direction: column;
        gap: 6px;
      }
    }

    @media (max-width: 900px), (orientation: landscape) and (max-height: 540px) {
      .help-fab {
        width: 38px;
        height: 38px;
        font-size: 17px;
        bottom: calc(10px + env(safe-area-inset-bottom, 0px));
        right: calc(10px + env(safe-area-inset-right, 0px));
      }
      .menu-footer,
      .map-info-card {
        padding-right: 58px !important;
      }
    }
  `;
  document.head.appendChild(style);
}

function renderStatCardHtml(entry: StatEncyclopaediaEntry): string {
  const accent = CATEGORY_ACCENTS[entry.category];
  return `
    <article class="help-stat-card" style="--card-accent: ${accent.border}">
      <div class="help-stat-top">
        <div>
          <h3 class="help-stat-name">${escapeHtml(entry.name)}</h3>
          <div class="help-stat-mt">${escapeHtml(entry.malteseName)}</div>
        </div>
        <span
          class="help-stat-cat"
          style="background: ${accent.badgeBg}; color: ${accent.badgeText}; border-color: ${accent.border}55;"
        >
          ${escapeHtml(entry.category)}
        </span>
      </div>
      <p class="help-stat-summary">${escapeHtml(entry.summary)}</p>
      <div class="help-block help-block-formula">
        <span class="help-block-label">Exact Formula</span>
        <code>${escapeHtml(entry.formula)}</code>
      </div>
      <div class="help-block help-block-cap">
        <span class="help-block-label">Caps / Limits</span>
        <span>${escapeHtml(entry.cap)}</span>
      </div>
      <div class="help-block help-block-interactions">
        <span class="help-block-label">Stat Interactions</span>
        <span>${escapeHtml(entry.interactions)}</span>
      </div>
    </article>
  `;
}

export function attachHelpButton(uiRoot: HTMLDivElement): HTMLButtonElement {
  ensureHelpStyles();

  const existing = uiRoot.querySelector('.help-fab');
  if (existing) {
    existing.remove();
  }

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'help-fab ui-interactive';
  button.title = 'Stat Encyclopaedia & Mechanics Guide';
  button.setAttribute('aria-label', 'Open Stat Encyclopaedia');
  button.textContent = '?';
  button.addEventListener('click', (e) => {
    e.stopPropagation();
    openHelpEncyclopaediaModal();
  });

  uiRoot.appendChild(button);
  return button;
}

export function closeHelpEncyclopaediaModal(): void {
  activeModalClose?.();
}

export function openHelpEncyclopaediaModal(): void {
  ensureHelpStyles();

  activeModalClose?.();
  const previous = document.getElementById(MODAL_ID);
  if (previous) {
    previous.remove();
  }

  let activeCategory: CategoryFilter = 'All';
  let searchQuery = '';

  const overlay = document.createElement('div');
  overlay.id = MODAL_ID;
  overlay.className = 'help-modal-overlay ui-interactive';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'help-encyclopaedia-title');

  const categoryCounts = new Map<CategoryFilter, number>();
  categoryCounts.set('All', STAT_ENCYCLOPAEDIA.length);
  for (const entry of STAT_ENCYCLOPAEDIA) {
    categoryCounts.set(entry.category, (categoryCounts.get(entry.category) ?? 0) + 1);
  }

  const tabsHtml = CATEGORY_TABS.map((cat) => {
    const count = categoryCounts.get(cat) ?? 0;
    const isActive = cat === activeCategory;
    return `<button
      type="button"
      class="help-tab-btn${isActive ? ' active' : ''}"
      data-help-cat="${escapeHtml(cat)}"
      role="tab"
      aria-selected="${isActive ? 'true' : 'false'}"
    >${escapeHtml(cat)} (${count})</button>`;
  }).join('');

  overlay.innerHTML = `
    <div class="help-modal-box">
      <div class="help-modal-header">
        <div class="help-modal-title-wrap">
          <h2 class="help-modal-title" id="help-encyclopaedia-title">📖 Stat Encyclopaedia &amp; Mechanics</h2>
          <p class="help-modal-sub">Every core stat formula, hard cap, and scaling interaction in Għandek Ewro?</p>
        </div>
        <button type="button" class="help-close-btn" id="help-modal-close" aria-label="Close Stat Encyclopaedia" title="Close (Esc)">✕</button>
      </div>
      <div class="help-controls">
        <div class="help-search-row">
          <div class="help-search-wrap">
            <span class="help-search-icon" aria-hidden="true">🔍</span>
            <input
              type="search"
              id="help-search-input"
              class="help-search-input"
              placeholder="Filter stats, caps, or formulas..."
              aria-label="Filter stats, caps, or formulas"
              autocomplete="off"
              spellcheck="false"
            />
            <button type="button" id="help-search-clear" class="help-search-clear" aria-label="Clear filter" title="Clear search">✕</button>
          </div>
          <div class="help-count-pill" id="help-count-pill">${STAT_ENCYCLOPAEDIA.length} / ${STAT_ENCYCLOPAEDIA.length} stats</div>
        </div>
        <div class="help-tabs" role="tablist" aria-label="Stat categories">
          ${tabsHtml}
        </div>
      </div>
      <div class="help-modal-body" id="help-modal-body"></div>
    </div>
  `;

  const bodyEl = overlay.querySelector('#help-modal-body') as HTMLDivElement;
  const searchInput = overlay.querySelector('#help-search-input') as HTMLInputElement;
  const clearBtn = overlay.querySelector('#help-search-clear') as HTMLButtonElement;
  const countPill = overlay.querySelector('#help-count-pill') as HTMLDivElement;
  const closeBtn = overlay.querySelector('#help-modal-close') as HTMLButtonElement;
  const tabButtons = Array.from(overlay.querySelectorAll<HTMLButtonElement>('[data-help-cat]'));

  const renderCards = (): void => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = STAT_ENCYCLOPAEDIA.filter((entry) => {
      if (activeCategory !== 'All' && entry.category !== activeCategory) {
        return false;
      }
      if (!query) return true;
      const haystack = `${entry.name} ${entry.malteseName} ${entry.category} ${entry.summary} ${entry.formula} ${entry.cap} ${entry.interactions}`.toLowerCase();
      return haystack.includes(query);
    });

    countPill.textContent = `${filtered.length} / ${STAT_ENCYCLOPAEDIA.length} stats`;
    clearBtn.classList.toggle('visible', query.length > 0);

    if (filtered.length === 0) {
      bodyEl.innerHTML = `
        <div class="help-empty">
          <div class="help-empty-title">No matching stats found</div>
          <div>Try searching for terms like <strong>Crit</strong>, <strong>Armor</strong>, <strong>Co-op</strong>, or <strong>Night</strong>.</div>
          <button type="button" class="help-reset-btn" id="help-empty-reset">Reset Filters</button>
        </div>
      `;
      bodyEl.querySelector('#help-empty-reset')?.addEventListener('click', () => {
        activeCategory = 'All';
        searchQuery = '';
        searchInput.value = '';
        updateTabActiveStates();
        renderCards();
        searchInput.focus();
      });
      return;
    }

    bodyEl.innerHTML = `<div class="help-cards-grid">${filtered.map(renderStatCardHtml).join('')}</div>`;
  };

  const updateTabActiveStates = (): void => {
    for (const btn of tabButtons) {
      const isSelected = btn.dataset.helpCat === activeCategory;
      btn.classList.toggle('active', isSelected);
      btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    }
  };

  const closeModal = (): void => {
    window.removeEventListener('keydown', onWindowKeyDown, true);
    if (activeModalClose === closeModal) {
      activeModalClose = null;
    }
    overlay.remove();
  };
  activeModalClose = closeModal;

  const onWindowKeyDown = (e: KeyboardEvent): void => {
    if (!overlay.isConnected) {
      window.removeEventListener('keydown', onWindowKeyDown, true);
      return;
    }
    if (e.key === 'Escape' || e.code === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      e.stopPropagation();
      closeModal();
      return;
    }
    if (['Enter', 'NumpadEnter', 'Space'].includes(e.code)) {
      const ae = document.activeElement as HTMLElement | null;
      const inInteractiveChild =
        ae !== null &&
        overlay.contains(ae) &&
        (ae instanceof HTMLButtonElement ||
          ae instanceof HTMLAnchorElement ||
          ae instanceof HTMLInputElement ||
          ae instanceof HTMLTextAreaElement ||
          ae instanceof HTMLSelectElement);
      if (inInteractiveChild) {
        e.stopPropagation();
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      e.stopPropagation();
      return;
    }
    if (
      document.activeElement !== searchInput &&
      ['KeyP', 'KeyM', 'KeyS', 'KeyA', 'KeyF', 'KeyQ', 'KeyU'].includes(e.code)
    ) {
      e.preventDefault();
      e.stopImmediatePropagation();
      e.stopPropagation();
    }
  };

  window.addEventListener('keydown', onWindowKeyDown, true);

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      closeModal();
    }
  });

  closeBtn.addEventListener('click', closeModal);

  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value;
    renderCards();
  });

  searchInput.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' && e.code !== 'Escape') {
      e.stopPropagation();
    }
  });

  clearBtn.addEventListener('click', () => {
    searchQuery = '';
    searchInput.value = '';
    renderCards();
    searchInput.focus();
  });

  for (const btn of tabButtons) {
    btn.addEventListener('click', () => {
      const nextCat = btn.dataset.helpCat as CategoryFilter | undefined;
      if (!nextCat) return;
      activeCategory = nextCat;
      updateTabActiveStates();
      renderCards();
    });
  }

  renderCards();
  document.body.appendChild(overlay);
  closeBtn.focus();
}
