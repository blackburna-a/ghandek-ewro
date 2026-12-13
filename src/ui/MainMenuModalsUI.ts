import { CHANGELOG_ENTRIES, LATEST_VERSION } from '../data/changelog';
import type { GameEngine } from '../game/GameEngine';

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
