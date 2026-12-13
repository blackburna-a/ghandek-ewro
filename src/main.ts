import './styles.css';
import { GameEngine } from './game/GameEngine';
import { UIController } from './ui/UIController';

const app = document.getElementById('app')!;

const canvasHost = document.createElement('div');
canvasHost.className = 'canvas-host';

const worldOverlay = document.createElement('div');
worldOverlay.className = 'world-overlay';

const sunFade = document.createElement('div');
sunFade.className = 'sun-fade';

const uiRoot = document.createElement('div');
uiRoot.className = 'ui-root';

const recoveryOverlay = document.createElement('div');
recoveryOverlay.className = 'recovery-overlay hidden';
recoveryOverlay.innerHTML = `
  <div class="recovery-card">
    <div class="recovery-badge">MEDITERRANEAN MAYHEM RECOVERY</div>
    <h2 id="recovery-title">Graphics Context Interrupted</h2>
    <p id="recovery-msg">Your device paused WebGL rendering (often caused by low memory or backgrounding tabs). Your progress and checkpoint have been saved safely.</p>
    <pre id="recovery-detail" class="recovery-detail"></pre>
    <div class="recovery-actions">
      <button id="recovery-reload-btn" class="mm-btn mm-btn-primary">Reload & Recover</button>
      <button id="recovery-dismiss-btn" class="mm-btn mm-btn-ghost">Dismiss</button>
    </div>
  </div>
`;

app.append(canvasHost, worldOverlay, sunFade, uiRoot, recoveryOverlay);

function showRecoveryModal(title: string, msg: string, detail = ''): void {
  const titleEl = document.getElementById('recovery-title');
  const msgEl = document.getElementById('recovery-msg');
  const detailEl = document.getElementById('recovery-detail');
  if (titleEl) titleEl.textContent = title;
  if (msgEl) msgEl.textContent = msg;
  if (detailEl) {
    detailEl.textContent = detail;
    detailEl.style.display = detail ? 'block' : 'none';
  }
  recoveryOverlay.classList.remove('hidden');
}

function hideRecoveryModal(): void {
  recoveryOverlay.classList.add('hidden');
}

document.getElementById('recovery-reload-btn')?.addEventListener('click', () => {
  window.location.reload();
});
document.getElementById('recovery-dismiss-btn')?.addEventListener('click', () => {
  hideRecoveryModal();
});

window.addEventListener('error', (event) => {
  console.error('[GlobalError]', event.error || event.message);
  showRecoveryModal(
    'Unexpected Render or Script Issue',
    'A script exception occurred instead of crashing silently. Reload cleanly to resume safely.',
    String(event.message || event.error?.message || 'Unknown error').slice(0, 360)
  );
});

window.addEventListener('unhandledrejection', (event) => {
  const msg = String((event.reason as Error)?.message || event.reason || '');
  // Ignore harmless PeerJS WebRTC connection closes
  if (/peer|webrtc|ice|network/i.test(msg)) return;
  console.error('[UnhandledRejection]', event.reason);
  showRecoveryModal(
    'Async Module Recovery',
    'An unexpected promise error was caught so the screen stays recoverable.',
    msg.slice(0, 360)
  );
});

let ui!: UIController;

const engine = new GameEngine(canvasHost, worldOverlay, sunFade, {
  onStateChanged: (state) => ui.renderState(state),
  onAnnouncement: (title, sub) => ui.showAnnouncement(title, sub),
  onPickupBanner: (title, sub, theme) => ui.showPickupBanner(title, sub, theme),
  onLevelUpChoices: () => ui.renderState('LEVEL_UP'),
  onRouteChoices: () => ui.renderState('ROUTE_CHOICE'),
  onShopOpened: () => ui.renderState('SHOP'),
  onHudTick: () => ui.updateHud(),
  onSaveChanged: () => {
    if (engine.state === 'TITLE') ui.renderState('TITLE');
    else if (engine.state === 'MENU') ui.renderState('MENU');
    else if (engine.state === 'MAP_SELECT') ui.renderState('MAP_SELECT');
    else if (engine.state === 'DISH_SELECT') ui.renderState('DISH_SELECT');
    else if (engine.state === 'PAUSED') ui.renderState('PAUSED');
    else if (engine.state === 'PLAYING') ui.syncHudToggles();
  },
  onLobbyChanged: () => {
    if (engine.state === 'MENU') ui.renderState('MENU');
    else if (engine.state === 'DISH_SELECT') ui.renderState('DISH_SELECT');
  },
  onLevelUpTimerTick: (secondsLeft) => ui.updateLevelUpTimer(secondsLeft),
  onMapSelectHoverChanged: () => {
    if (engine.state === 'MAP_SELECT') ui.renderState('MAP_SELECT');
  },
  onWebglContextChange: (lost) => {
    if (lost) {
      showRecoveryModal(
        'Mobile WebGL Context Lost',
        'Mobile GPU memory pressure paused the 3D canvas. Wait a moment for automatic restore or reload to recover your checkpoint.'
      );
    } else {
      hideRecoveryModal();
    }
  },
});

ui = new UIController(uiRoot, engine);
ui.renderState('TITLE');
engine.startLoop();
