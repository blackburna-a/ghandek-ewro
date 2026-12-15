import './styles.css';
import './home.css';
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

function recordCrashDiagnostic(kind: string, detail: string, ctx?: { state?: string; map?: string; role?: string }): void {
  try {
    const payload = {
      kind,
      detail: detail.slice(0, 360),
      ts: new Date().toISOString(),
      state: ctx?.state ?? 'INIT',
      map: ctx?.map ?? 'unknown',
      role: ctx?.role ?? 'solo',
      ua: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 140) : '',
    };
    window.localStorage.setItem('ghandek_ewro_last_crash', JSON.stringify(payload));
  } catch {
    // ignore storage failures
  }
}

document.getElementById('recovery-reload-btn')?.addEventListener('click', () => {
  window.location.reload();
});
document.getElementById('recovery-dismiss-btn')?.addEventListener('click', () => {
  hideRecoveryModal();
});

let engine: GameEngine | undefined;
let ui!: UIController;

window.addEventListener('error', (event) => {
  const detail = String(event.message || event.error?.message || 'Unknown error').slice(0, 360);
  console.error('[GlobalError]', event.error || event.message);
  recordCrashDiagnostic('error', detail, { state: engine?.state, map: engine?.selectedMap, role: engine?.net.role });
  showRecoveryModal(
    'Unexpected Render or Script Issue',
    'A script exception occurred instead of crashing silently. Reload cleanly to resume safely.',
    detail
  );
});

window.addEventListener('unhandledrejection', (event) => {
  const msg = String((event.reason as Error)?.message || event.reason || '');
  // Ignore harmless PeerJS WebRTC connection closes
  if (/peer|webrtc|ice|network/i.test(msg)) return;
  console.error('[UnhandledRejection]', event.reason);
  recordCrashDiagnostic('unhandledrejection', msg, { state: engine?.state, map: engine?.selectedMap, role: engine?.net.role });
  showRecoveryModal(
    'Async Module Recovery',
    'An unexpected promise error was caught so the screen stays recoverable.',
    msg.slice(0, 360)
  );
});

try {
  const gameEngine = new GameEngine(canvasHost, worldOverlay, sunFade, {
    onStateChanged: (state) => ui.renderState(state),
    onAnnouncement: (title, sub) => ui.showAnnouncement(title, sub),
    onPickupBanner: (title, sub, theme) => ui.showPickupBanner(title, sub, theme),
    onLevelUpChoices: () => ui.renderState('LEVEL_UP'),
    onRouteChoices: () => ui.renderState('ROUTE_CHOICE'),
    onShopOpened: () => ui.renderState('SHOP'),
    onHudTick: () => ui.updateHud(),
    onSaveChanged: () => {
      if (gameEngine.state === 'TITLE') ui.renderState('TITLE');
      else if (gameEngine.state === 'MENU') ui.renderState('MENU');
      else if (gameEngine.state === 'MAP_SELECT') ui.renderState('MAP_SELECT');
      else if (gameEngine.state === 'DISH_SELECT') ui.renderState('DISH_SELECT');
      else if (gameEngine.state === 'PAUSED') ui.renderState('PAUSED');
      else if (gameEngine.state === 'PLAYING') ui.syncHudToggles();
    },
    onLobbyChanged: () => {
      if (gameEngine.state === 'MENU') ui.renderState('MENU');
      else if (gameEngine.state === 'DISH_SELECT') ui.renderState('DISH_SELECT');
    },
    onLevelUpTimerTick: (secondsLeft) => ui.updateLevelUpTimer(secondsLeft),
    onMapSelectHoverChanged: () => {
      if (gameEngine.state === 'MAP_SELECT') ui.renderState('MAP_SELECT');
    },
    onWebglContextChange: (lost) => {
      if (lost) {
        const diag = `state=${gameEngine.state} map=${gameEngine.selectedMap} kills=${gameEngine.run?.kills ?? 0}`;
        recordCrashDiagnostic('webglcontextlost', diag, { state: gameEngine.state, map: gameEngine.selectedMap, role: gameEngine.net.role });
        showRecoveryModal(
          'Mobile WebGL Context Lost',
          'Mobile GPU memory pressure paused the 3D canvas and solo simulation. Wait a moment for automatic restore or reload to recover your checkpoint.',
          diag
        );
      } else {
        hideRecoveryModal();
      }
    },
  });
  engine = gameEngine;
  ui = new UIController(uiRoot, gameEngine);
  ui.renderState('TITLE');
  gameEngine.startLoop();
} catch (err) {
  const detail = String((err as Error)?.message || err || 'WebGL initialization failed').slice(0, 360);
  console.error('[BootCrash]', err);
  recordCrashDiagnostic('boot_crash', detail);
  showRecoveryModal(
    'Graphics Startup Issue',
    'Could not initialize the 3D WebGL view on this device/tab. Reload or close other heavy browser tabs and try again.',
    detail
  );
}
