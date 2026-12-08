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

app.append(canvasHost, worldOverlay, sunFade, uiRoot);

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
    else if (engine.state === 'PAUSED') ui.renderState('PAUSED');
    else if (engine.state === 'PLAYING') ui.syncHudToggles();
  },
  onLobbyChanged: () => {
    if (engine.state === 'MENU') ui.renderState('MENU');
  },
  onLevelUpTimerTick: (secondsLeft) => ui.updateLevelUpTimer(secondsLeft),
  onMapSelectHoverChanged: () => {
    if (engine.state === 'MAP_SELECT') ui.renderState('MAP_SELECT');
  },
});

ui = new UIController(uiRoot, engine);
ui.renderState('TITLE');
engine.startLoop();
