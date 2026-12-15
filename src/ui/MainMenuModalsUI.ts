import { art } from './menuIcons';
import { CHANGELOG_ENTRIES, LATEST_VERSION } from '../data/changelog';
import { BEGGARS } from '../data/beggars';
import { GEAR_CATALOG } from '../data/items';
import { hydrateDetailedModelImages } from '../assets/DetailedModelManager';
import type { GameEngine } from '../game/GameEngine';
import type { ItemRarity } from '../types';

export type PhoneAppId =
  | 'shop'
  | 'gamble'
  | 'inventory'
  | 'cooking'
  | 'customise'
  | 'upgrades'
  | 'quests'
  | 'medals'
  | 'codex'
  | 'unlocks'
  | 'stats'
  | 'changelog'
  | 'guide'
  | 'trophies'
  | 'kofi';

export interface PhoneAppMeta {
  id: PhoneAppId;
  icon: string;
  iconImg?: string;
  label: string;
  subtitle: string;
  bg: string;
}

export const PHONE_APP_META: Record<PhoneAppId, PhoneAppMeta> = {
  shop: {
    id: 'shop',
    icon: '🛍️',
    label: 'Shop',
    subtitle: 'Maypole & Terranova',
    bg: 'linear-gradient(145deg, #2d7fa3, #1a4e6b)',
  },
  gamble: {
    id: 'gamble',
    icon: '🔵',
    iconImg: './icons/super5_emblem.png',
    label: 'Super 5',
    subtitle: 'ScratchiZ & Super 5',
    bg: 'linear-gradient(145deg, #dfaf39, #9c6a12)',
  },
  inventory: {
    id: 'inventory',
    icon: '🎒',
    label: 'Inventory',
    subtitle: 'Tickets, Food & Gear',
    bg: 'linear-gradient(145deg, #4b8f74, #285945)',
  },
  cooking: {
    id: 'cooking',
    icon: '🍳',
    label: 'Kċina',
    subtitle: 'Maltese Meal Prep',
    bg: 'linear-gradient(145deg, #d96b45, #96381c)',
  },
  customise: {
    id: 'customise',
    icon: '👕',
    label: 'Customise',
    subtitle: 'Student Wardrobe 3D',
    bg: 'linear-gradient(145deg, #7c67d9, #463596)',
  },
  upgrades: {
    id: 'upgrades',
    icon: '⬆️',
    label: 'Level Up',
    subtitle: 'Permanent Stipendju',
    bg: 'linear-gradient(145deg, #2fb59b, #186b5b)',
  },
  quests: {
    id: 'quests',
    icon: '📋',
    label: 'Faċendi',
    subtitle: 'Daily & Weekly Tasks',
    bg: 'linear-gradient(145deg, #3c8bd9, #1d518a)',
  },
  medals: {
    id: 'medals',
    icon: '🏅',
    label: 'Medals',
    subtitle: 'Midalji ta’ Malta',
    bg: 'linear-gradient(145deg, #d99326, #8f570d)',
  },
  codex: {
    id: 'codex',
    icon: '📖',
    label: 'Codex',
    subtitle: '3D Malta Beggars',
    bg: 'linear-gradient(145deg, #8c5c43, #523222)',
  },
  unlocks: {
    id: 'unlocks',
    icon: '🔓',
    label: 'Unlocks',
    subtitle: 'Weapons & Relics',
    bg: 'linear-gradient(145deg, #c75f8a, #7d2d4e)',
  },
  stats: {
    id: 'stats',
    icon: '📊',
    label: 'Stats',
    subtitle: 'Commute History',
    bg: 'linear-gradient(145deg, #4c729c, #27405e)',
  },
  changelog: {
    id: 'changelog',
    icon: '📜',
    label: 'Updates',
    subtitle: `Patch ${LATEST_VERSION}`,
    bg: 'linear-gradient(145deg, #5f6f85, #344052)',
  },
  guide: {
    id: 'guide',
    icon: '❓',
    label: 'Guide',
    subtitle: 'Stat Encyclopaedia',
    bg: 'linear-gradient(145deg, #2d87a8, #194d63)',
  },
  trophies: {
    id: 'trophies',
    icon: '🏆',
    label: 'Trophies',
    subtitle: 'Boss Trophy Room',
    bg: 'linear-gradient(145deg, #c7921e, #6e4e0a)',
  },
  kofi: {
    id: 'kofi',
    icon: '🫖',
    label: "Bala’ Te",
    subtitle: 'Support the Game',
    bg: 'linear-gradient(145deg, #b85d2b, #703012)',
  },
};

const PHONE_APP_ORDER: PhoneAppId[] = [
  'shop',
  'gamble',
  'inventory',
  'cooking',
  'customise',
  'upgrades',
  'quests',
  'medals',
  'codex',
  'unlocks',
  'stats',
  'changelog',
  'guide',
  'trophies',
  'kofi',
];

function getPhoneClockText(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function renderPhoneHomeModal(
  uiRoot: HTMLDivElement,
  engine: GameEngine,
  badges: { gambleCount: number; questClaimable: number; medalClaimable: number },
  callbacks: {
    onOpenApp: (appId: PhoneAppId) => void;
    onOpenSettings: () => void;
    onToggleMute: () => void;
    onOpenPlay: () => void;
    onClose: () => void;
  }
): void {
  const save = engine.saveData;

  const badgeFor = (id: PhoneAppId): number => {
    if (id === 'gamble') return badges.gambleCount;
    if (id === 'quests') return badges.questClaimable;
    if (id === 'medals') return badges.medalClaimable;
    return 0;
  };

  const appsHtml = PHONE_APP_ORDER.map((id, i) => {
    const app = PHONE_APP_META[id];
    const b = badgeFor(id);
    const visual = app.iconImg
      ? `<img src="${app.iconImg}" alt="" class="phone-app-img" />`
      : `${art[id]}`;
    return `
      <button type="button" class="phone-app-tile" style="--i:${i}" data-phone-app="${id}" title="${esc(app.subtitle)}">
        <div class="phone-app-squircle" style="background:${app.bg}">
          ${visual}
          ${b > 0 ? `<span class="phone-app-badge">${b}</span>` : ''}
        </div>
        <span class="phone-app-label">${esc(app.label)}</span>
      </button>
    `;
  }).join('');

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-overlay title-modal-overlay phone-backdrop ui-interactive';
  backdrop.innerHTML = `
    <div class="phone-shell mowbajl" aria-modal="true" role="dialog" aria-label="Student Mowbajl Menu">
      <div class="phone-status-bar">
        <span>${getPhoneClockText()}</span>
        <div class="phone-notch" aria-hidden="true"><span></span></div>
        <span class="reception">${art.signal} 5G ${art.battery}</span>
      </div>

      <div class="phone-wallet-card">
        <div>
          <div class="phone-wallet-kicker">Stipendju</div>
          <div class="phone-wallet-bal">${save.stipendju.toLocaleString('en-US')} ${art.school}</div>
        </div>
        <div class="phone-wallet-meta">
          <span>Best Score</span>
          <strong>${save.bestScore.toLocaleString('en-US')}</strong>
        </div>
      </div>

      <div class="phone-app-grid">${appsHtml}
        <button type="button" class="phone-app-tile" style="--i:15" id="btn-phone-settings" title="Game Settings">
          <div class="phone-app-squircle" style="background:linear-gradient(145deg,#8899b8,#354363)">${art.settings}</div>
          <span class="phone-app-label">Settings</span>
        </button>
      </div>

      <div class="phone-dock">
        <button type="button" class="phone-dock-btn ${save.muted ? 'is-muted' : ''}" id="btn-phone-mute" title="Toggle Audio">
          <span>${save.muted ? art.silent : art.sound}</span>
          <small>${save.muted ? 'Muted' : 'Audio'}</small>
        </button>

        <button type="button" class="phone-dock-btn is-home" id="btn-phone-putaway" title="Put Away Mowbajl (Esc)">
          <span>${art.down}</span>
          <small>Close</small>
        </button>
        <button type="button" class="phone-dock-btn is-play" id="btn-phone-play" title="Start Commute">
          <span>${art.play}</span>
          <small>Play</small>
        </button>
      </div>
      <div class="phone-home-bar" aria-hidden="true"></div>
    </div>
  `;
  uiRoot.appendChild(backdrop);

  const handset = backdrop.querySelector<HTMLElement>('.mowbajl')!;
  const handle = handset.querySelector<HTMLElement>('.phone-home-bar')!;
  let start = 0;
  handle.onpointerdown = (e) => {
    start = e.clientY;
    handle.setPointerCapture(e.pointerId);
  };
  handle.onpointermove = (e) => {
    if (handle.hasPointerCapture(e.pointerId) && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      handset.style.translate = '0 ' + Math.max(0, e.clientY - start) * 0.65 + 'px';
    }
  };
  handle.onpointerup = (e) => {
    handset.style.translate = '';
    if (e.clientY - start > 44 || Math.abs(e.clientY - start) < 6) callbacks.onClose();
  };
  handle.onpointercancel = () => {
    handset.style.translate = '';
  };
  handset.querySelector<HTMLElement>('.phone-app-tile')?.focus({ preventScroll: true });
  handset.addEventListener('keydown', (e) => {
    const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: 4, ArrowUp: -4 };
    if (!(e.key in moves)) return;
    e.preventDefault();
    const buttons = Array.from(handset.querySelectorAll('button'));
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(i + moves[e.key] + buttons.length) % buttons.length].focus();
  });

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) callbacks.onClose();
  });
  backdrop.querySelector('#btn-phone-mute')?.addEventListener('click', callbacks.onToggleMute);
  backdrop.querySelector('#btn-phone-putaway')?.addEventListener('click', callbacks.onClose);
  backdrop.querySelector('#btn-phone-settings')?.addEventListener('click', callbacks.onOpenSettings);
  backdrop.querySelector('#btn-phone-play')?.addEventListener('click', callbacks.onOpenPlay);
  backdrop.querySelectorAll('[data-phone-app]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const appId = (btn as HTMLElement).dataset.phoneApp as PhoneAppId | undefined;
      const rect = btn.getBoundingClientRect();
      uiRoot.style.setProperty(
        '--launch',
        ((rect.left + rect.width / 2) / innerWidth) * 100 +
          '% ' +
          ((rect.top + rect.height / 2) / innerHeight) * 100 +
          '%'
      );
      if (appId) callbacks.onOpenApp(appId);
    });
  });
}

export function renderKofiConfirmModal(uiRoot: HTMLDivElement, onClose: () => void): void {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay title-modal-overlay ui-interactive';
  modal.innerHTML = `
    <div class="modal-box kofi-modal-box" role="dialog" aria-label="Support on Ko-fi">
      <div class="modal-header" style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;text-align:left">
        <div>
          <div class="modal-title">🫖 Bala’ Te?</div>
          <div class="modal-sub" style="color:#ffd94a">External webpage: https://ko-fi.com/ghandekewro</div>
        </div>
        <button type="button" class="icon-btn" id="btn-kofi-x" aria-label="Close">✕</button>
      </div>
      <div class="select-card" style="cursor:default;margin-top:8px;padding:16px;text-align:center">
        <div style="font-size:15px;font-weight:800;color:#f4e9d4;line-height:1.5">
          Enjoying the game and got an extra ewro? Buy me a bala’ te 🫖, supports the game!
        </div>
        <div style="font-size:12px;color:#b6c7d9;margin-top:8px">
          Continuing will open Ko-fi in a new browser tab outside the game.
        </div>
      </div>
      <div class="modal-footer" style="margin-top:16px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
        <button type="button" class="btn-secondary" id="btn-kofi-cancel">M’għandix ewro</button>
        <a href="https://ko-fi.com/ghandekewro" target="_blank" rel="noopener noreferrer" class="btn-gold" id="btn-kofi-go" style="text-decoration:none;display:inline-flex;align-items:center;gap:6px">
          Buy a Bala’ Te 🫖 ↗
        </a>
      </div>
    </div>
  `;
  uiRoot.appendChild(modal);

  modal.addEventListener('click', (e) => {
    if (e.target === modal) onClose();
  });
  modal.querySelector('#btn-kofi-x')?.addEventListener('click', onClose);
  modal.querySelector('#btn-kofi-cancel')?.addEventListener('click', onClose);
  modal.querySelector('#btn-kofi-go')?.addEventListener('click', () => {
    window.setTimeout(onClose, 120);
  });
}

export function renderTrophyRoomModal(
  uiRoot: HTMLDivElement,
  engine: GameEngine,
  onClose: () => void
): void {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay title-modal-overlay ui-interactive';
  const save = engine.saveData;
  const ownedGear = new Set(save.ownedGear ?? []);
  const bossItems = Object.values(GEAR_CATALOG).filter((g) => g.source === 'boss' || Boolean(g.bossSource));
  const unlockedCount = bossItems.filter((g) => ownedGear.has(g.id)).length;
  const luckBonusPct = Math.min(15, unlockedCount * 1.2).toFixed(1);
  const stipBonusPct = Math.min(25, unlockedCount * 2);
  const itemRarities: Record<ItemRarity, { color: string; label: string }> = {
    common: { color: '#b6c7d9', label: 'Common' },
    uncommon: { color: '#4cc9a7', label: 'Uncommon' },
    rare: { color: '#57a6ff', label: 'Rare' },
    epic: { color: '#c47dff', label: 'Epic' },
    legendary: { color: '#dfaf39', label: 'Legendary' },
  };

  const cardsHtml = bossItems
    .map((g) => {
      const unlocked = ownedGear.has(g.id);
      const rar = itemRarities[g.rarity];
      const bossName = g.bossSource ? BEGGARS[g.bossSource]?.name ?? g.bossSource : 'Boss';
      return `
        <div class="trophy-card ${unlocked ? 'is-unlocked' : 'is-locked'}" style="border-color:${unlocked ? rar.color : 'rgba(130,150,175,0.22)'}">
          <div class="trophy-icon-wrap">
            ${unlocked ? `<img class="shop-icon-img" style="width:44px;height:44px" src="${g.icon}" data-model-key="${esc(g.id)}" alt="${esc(g.name)}" />` : `<span style="font-size:26px;opacity:0.45">🔒</span>`}
          </div>
          <div class="trophy-body">
            <div class="trophy-title" style="color:${unlocked ? rar.color : '#8da6bf'}">${unlocked ? esc(g.name) : '???'}</div>
            <div class="trophy-boss">${esc(bossName)} • <span style="color:${rar.color}">${esc(rar.label)}</span></div>
            <div class="trophy-desc">${unlocked ? esc(g.description) : esc(g.unlockHint)}</div>
          </div>
        </div>
      `;
    })
    .join('');

  modal.innerHTML = `
    <div class="modal-box" role="dialog" aria-label="Boss Trophy Room" style="max-width:860px">
      <div class="modal-header" style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;text-align:left">
        <div>
          <div class="modal-title">🏆 BOSS TROPHY CABINET (${unlockedCount}/${bossItems.length})</div>
          <div class="modal-sub" style="color:#ffd94a">
            Passive Flair Active: +${luckBonusPct}% Luck • +${stipBonusPct}% Stipendju Bonus across all runs!
          </div>
        </div>
        <button type="button" class="icon-btn" id="btn-trophy-close" aria-label="Close">✕</button>
      </div>
      <div class="trophy-room-grid">${cardsHtml}</div>
      <div class="modal-footer" style="margin-top:14px">
        <button type="button" class="btn-secondary" id="btn-trophy-back">← Back to Mowbajl</button>
      </div>
    </div>
  `;
  uiRoot.appendChild(modal);

  modal.addEventListener('click', (e) => {
    if (e.target === modal) onClose();
  });
  modal.querySelector('#btn-trophy-close')?.addEventListener('click', onClose);
  modal.querySelector('#btn-trophy-back')?.addEventListener('click', onClose);
  hydrateDetailedModelImages(modal);
}

function esc(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderSettingsModal(
  uiRoot: HTMLDivElement,
  engine: GameEngine,
  resetConfirmPending: boolean,
  callbacks: {
    onClose: () => void;
    onRequestReset: () => void;
    onCancelReset: () => void;
    onConfirmReset: () => void;
    onRefresh: () => void;
  }
): void {
  const save = engine.saveData;
  const effOpacityPct = Math.round((save.effectOpacity ?? 1) * 100);
  const speedButtons = ([1, 2, 3, 4, 5] as const)
    .map(
      (spd) =>
        `<button type="button" class="speed-pill-btn ${save.gameSpeed === spd ? 'active' : ''}" data-settings-speed="${spd}">${spd}x</button>`
    )
    .join('');

  const modal = document.createElement('div');
  modal.className = 'modal-overlay title-modal-overlay ui-interactive';
  modal.innerHTML = `
    <div class="modal-box settings-modal-box">
      <div class="modal-header" style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;text-align:left">
        <div>
          <div class="modal-title">⚙️ Game Settings</div>
          <div class="modal-sub">Audio, solo simulation, visuals, controls & save data</div>
        </div>
        <button type="button" class="icon-btn" id="btn-settings-x" aria-label="Close settings">✕</button>
      </div>

      <div class="settings-section-grid">
        <div class="select-card settings-card" style="cursor:default">
          <div class="card-title" style="font-size:14px">🔊 Audio & Visuals</div>
          <div class="settings-row">
            <span>Master Sound</span>
            <button type="button" class="btn-secondary" id="btn-settings-mute">${save.muted ? '🔇 Muted' : '🔊 Sound On'}</button>
          </div>
          <div class="settings-row">
            <span>Default Night Mode</span>
            <button type="button" class="btn-secondary" id="btn-settings-night">${engine.nightMode ? '🌙 ON' : '☀️ OFF'}</button>
          </div>
          <div class="settings-row">
            <span>Use New Detailed Models</span>
            <button type="button" class="btn-secondary" id="btn-settings-new-models">${save.useNewModels ? '✨ ON' : 'OFF'}</button>
          </div>
          <div class="opacity-slider-box" style="margin-top:4px">
            <div style="display:flex;justify-content:space-between;font-size:11.5px;font-weight:800;color:#b6c7d9;margin-bottom:4px">
              <span>Player Effect Opacity</span>
              <span id="lbl-settings-opacity" style="color:#ffd94a">${effOpacityPct}%</span>
            </div>
            <input type="range" id="range-settings-opacity" min="0" max="100" step="5" value="${effOpacityPct}" style="width:100%" />
          </div>
        </div>

        <div class="select-card settings-card" style="cursor:default">
          <div class="card-title" style="font-size:14px">🎮 Gameplay & Assists</div>
          <div style="margin-top:2px">
            <div style="font-size:11.5px;font-weight:800;color:#b6c7d9;margin-bottom:5px">Solo Run Speed</div>
            <div class="speed-pill-row">${speedButtons}</div>
          </div>
          <div class="settings-row">
            <span>Auto-Fire Weapons</span>
            <button type="button" class="btn-secondary" id="btn-settings-autofire">${save.autoFire ? 'ON' : 'OFF'}</button>
          </div>
          <div class="settings-row">
            <span>Auto-Aim Nearest</span>
            <button type="button" class="btn-secondary" id="btn-settings-autoaim">${save.autoAim ? 'ON' : 'OFF'}</button>
          </div>
          <div class="settings-row">
            <span>Auto-Pick Level-Ups</span>
            <button type="button" class="btn-secondary" id="btn-settings-autopick">${save.autoPickUpgrades ? 'ON' : 'OFF'}</button>
          </div>
          <div class="settings-row">
            <span>Run When Tab Unfocused</span>
            <button type="button" class="btn-secondary" id="btn-settings-bg">${save.runInBackground ? 'ON' : 'OFF'}</button>
          </div>
        </div>
      </div>

      <div class="select-card settings-card" style="cursor:default;margin-top:10px;text-align:left">
        <div class="card-title" style="font-size:13.5px">🕹️ Controls Summary</div>
        <div class="card-desc" style="margin-top:4px;line-height:1.45">
          <strong>Keyboard:</strong> WASD / Arrows Move • Space/Shift Dash • E Class Skill • Q Aim • F Auto-Fire • 1–4 Co-op Callouts • +/- Zoom • P/Esc Pause<br/>
          <strong>Touch:</strong> Right-Side Floating Stick Move • Left-Side Dash & Skill • Left Slider Zoom<br/>
          <strong>Gamepad:</strong> Left Stick Move • Right Stick Aim • A/X Dash • B/Y/RB Skill • RT Fire • Start Pause
        </div>
      </div>

      <div class="select-card settings-card" style="cursor:default;margin-top:10px;border-color:rgba(214,60,60,0.45);text-align:left">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
          <div>
            <div class="card-title" style="font-size:13.5px;color:#ff9494">⚠️ Save Data</div>
            <div class="card-desc">Stipendju, quests, unlocks, inventory, customisation & medals are saved locally.</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${
              resetConfirmPending
                ? `
              <button type="button" class="btn-secondary" id="btn-settings-reset-confirm" style="border-color:#ff4f4f;color:#ff9494;background:rgba(140,24,24,0.65)">Confirm Full Reset</button>
              <button type="button" class="btn-secondary" id="btn-settings-reset-cancel">Cancel</button>
            `
                : `<button type="button" class="btn-secondary" id="btn-settings-reset" style="border-color:#d63c3c;color:#ff9494">Reset Save From Scratch</button>`
            }
          </div>
        </div>
      </div>

      <div class="modal-footer" style="margin-top:14px">
        <button type="button" class="btn-gold" id="btn-settings-done">Done</button>
      </div>
    </div>
  `;
  uiRoot.appendChild(modal);

  modal.addEventListener('click', (e) => {
    if (e.target === modal) callbacks.onClose();
  });
  modal.querySelector('#btn-settings-x')?.addEventListener('click', callbacks.onClose);
  modal.querySelector('#btn-settings-done')?.addEventListener('click', callbacks.onClose);

  modal.querySelector('#btn-settings-mute')?.addEventListener('click', () => {
    engine.toggleMute();
    callbacks.onRefresh();
  });
  modal.querySelector('#btn-settings-night')?.addEventListener('click', () => {
    engine.sound.playMenuClick();
    engine.setNightMode(!engine.nightMode);
  });
  modal.querySelector('#btn-settings-new-models')?.addEventListener('click', () => {
    engine.toggleUseNewModels();
    callbacks.onRefresh();
  });
  const opSlider = modal.querySelector('#range-settings-opacity') as HTMLInputElement | null;
  const opLabel = modal.querySelector('#lbl-settings-opacity');
  opSlider?.addEventListener('input', () => {
    const pct = Number(opSlider.value);
    if (opLabel) opLabel.textContent = `${pct}%`;
    engine.setEffectOpacity(pct / 100, true);
  });

  modal.querySelectorAll('[data-settings-speed]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const spd = Number((btn as HTMLElement).dataset.settingsSpeed) as 1 | 2 | 3 | 4 | 5;
      engine.setGameSpeed(spd);
      callbacks.onRefresh();
    });
  });
  modal.querySelector('#btn-settings-autofire')?.addEventListener('click', () => {
    engine.toggleAutoFire();
    callbacks.onRefresh();
  });
  modal.querySelector('#btn-settings-autoaim')?.addEventListener('click', () => {
    engine.toggleAutoAim();
    callbacks.onRefresh();
  });
  modal.querySelector('#btn-settings-autopick')?.addEventListener('click', () => {
    engine.toggleAutoPickUpgrades();
    callbacks.onRefresh();
  });
  modal.querySelector('#btn-settings-bg')?.addEventListener('click', () => {
    engine.toggleRunInBackground();
    callbacks.onRefresh();
  });

  modal.querySelector('#btn-settings-reset')?.addEventListener('click', callbacks.onRequestReset);
  modal.querySelector('#btn-settings-reset-cancel')?.addEventListener('click', callbacks.onCancelReset);
  modal.querySelector('#btn-settings-reset-confirm')?.addEventListener('click', () => {
    engine.resetSaveFromScratch();
    callbacks.onConfirmReset();
  });
}

export function renderChangelogModal(uiRoot: HTMLDivElement, onClose: () => void): void {
  const entriesHtml = CHANGELOG_ENTRIES.map(
    (entry) => `
      <div class="changelog-entry ${entry.badge ? 'is-latest' : ''}">
        <div class="changelog-entry-head">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <span class="changelog-version-badge">${esc(entry.version)}</span>
            <strong style="font-size:15px;color:#f4e9d4">${esc(entry.title)}</strong>
            ${entry.badge ? `<span class="changelog-latest-pill">${esc(entry.badge)}</span>` : ''}
          </div>
          <span style="font-size:11.5px;color:#9bb6cf;font-weight:700">${esc(entry.dateLabel)}</span>
        </div>
        <ul class="changelog-list">
          ${entry.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}
        </ul>
      </div>
    `
  ).join('');

  const modal = document.createElement('div');
  modal.className = 'modal-overlay title-modal-overlay ui-interactive';
  modal.innerHTML = `
    <div class="modal-box changelog-modal-box">
      <div class="modal-header" style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;text-align:left">
        <div>
          <div class="modal-title">📜 Patch Notes & Changelog (${esc(LATEST_VERSION)})</div>
          <div class="modal-sub">Every update to Għandek Ewro? — Mediterranean Mayhem</div>
        </div>
        <button type="button" class="icon-btn" id="btn-changelog-x" aria-label="Close changelog">✕</button>
      </div>
      <div class="changelog-scroll">${entriesHtml}</div>
      <div class="modal-footer" style="margin-top:14px">
        <button type="button" class="btn-gold" id="btn-changelog-done">Close <span class="key-badge">Esc</span></button>
      </div>
    </div>
  `;
  uiRoot.appendChild(modal);

  modal.addEventListener('click', (e) => {
    if (e.target === modal) onClose();
  });
  modal.querySelector('#btn-changelog-x')?.addEventListener('click', onClose);
  modal.querySelector('#btn-changelog-done')?.addEventListener('click', onClose);
}
