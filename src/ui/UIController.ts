import type {
  BeggarType,
  ClassId,
  DifficultyId,
  GameState,
  MetaUpgradeId,
  RelicId,
  RouteOption,
  ShopItem,
  UpgradeOption,
  WeaponId,
} from '../types';
import { BEGGARS } from '../data/beggars';
import { DIFFICULTIES, META_UPGRADES, RUN_DURATION_SEC, STUDENT_CLASSES, ZONES } from '../data/config';
import { EVOLUTIONS, RELICS, WEAPONS } from '../data/upgrades';
import { randomSeedCode } from '../utils/rng';
import { GameEngine } from '../game/GameEngine';

type MenuTab = 'play' | 'coop' | 'upgrades' | 'codex';

export class UIController {
  private readonly uiRoot: HTMLDivElement;
  private readonly engine: GameEngine;

  private menuTab: MenuTab = 'play';
  private toastTitle = '';
  private toastSub = '';
  private toastTimer = 0;

  private minimapCanvas: HTMLCanvasElement | null = null;
  private hudHpFill: HTMLDivElement | null = null;
  private hudHpText: HTMLSpanElement | null = null;
  private hudXpFill: HTMLDivElement | null = null;
  private hudLvlText: HTMLSpanElement | null = null;
  private hudEuroText: HTMLSpanElement | null = null;
  private hudDashText: HTMLSpanElement | null = null;
  private hudSkillText: HTMLSpanElement | null = null;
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
  }

  showAnnouncement(title: string, subtitle: string): void {
    this.toastTitle = title;
    this.toastSub = subtitle;
    this.toastTimer = 3.2;
    this.refreshToastDom();
  }

  private refreshToastDom(): void {
    if (!this.toastEl) return;
    if (this.toastTimer > 0) {
      this.toastEl.style.display = 'block';
      this.toastEl.innerHTML = `<div style="font-weight:800;font-size:15px;color:#ffd94a">${this.esc(this.toastTitle)}</div><div style="font-size:12px;color:#e6f4ff">${this.esc(this.toastSub)}</div>`;
    } else {
      this.toastEl.style.display = 'none';
    }
  }

  renderState(state: GameState): void {
    this.uiRoot.innerHTML = '';
    this.minimapCanvas = null;
    this.lastLoadoutSignature = '';
    this.levelUpTimerText = null;
    this.levelUpTimerFill = null;

    if (state === 'TITLE') {
      this.renderTitleScreen();
    } else if (state === 'MENU') {
      this.renderMenuScreen();
    } else if (state === 'ZOOMING') {
      this.renderZoomOverlay();
    } else if (state === 'PLAYING') {
      this.renderHud();
      this.updateHud();
    } else if (state === 'LEVEL_UP') {
      this.renderHud();
      this.updateHud();
      this.renderLevelUpModal(this.engine.currentUpgradeChoices);
    } else if (state === 'ROUTE_CHOICE') {
      this.renderHud();
      this.updateHud();
      this.renderRouteModal(this.engine.currentRouteChoices);
    } else if (state === 'SHOP') {
      this.renderHud();
      this.updateHud();
      this.renderShopModal(this.engine.currentShopItems);
    } else if (state === 'PAUSED') {
      this.renderHud();
      this.updateHud();
      this.renderPauseModal();
    } else if (state === 'VICTORY') {
      this.renderSummaryModal(true);
    } else if (state === 'GAME_OVER') {
      this.renderSummaryModal(false);
    }
  }

  private renderTitleScreen(): void {
    const wrap = document.createElement('div');
    wrap.className = 'title-screen';
    wrap.innerHTML = `
      <div class="title-top-bar">
        <div class="pill-badge ui-interactive">
          <span>🎓 Stipendju:</span>
          <strong style="color:#ffd94a">${this.engine.saveData.stipendju}</strong>
          <span style="opacity:.6">•</span>
          <span>Best: ${this.engine.saveData.bestScore}</span>
        </div>
        <button class="icon-btn ui-interactive" id="btn-title-mute">
          ${this.engine.saveData.muted ? '🔇 Muted' : '🔊 Sound On'}
        </button>
      </div>

      <div class="title-hero">
        <div class="title-kicker">Il-Belt Valletta • Funtana tat-Tritoni → MCAST</div>
        <h1 class="title-logo">Għandek Ewro?</h1>
        <p class="title-sub">Survive the Valletta commute down to Bus Bay A4 without losing your €1.</p>
      </div>

      <div class="title-actions">
        <button class="btn-primary ui-interactive" id="btn-title-play">PLAY <span class="key-badge">Enter</span></button>
        ${
          this.engine.joinRoomInput
            ? `<button class="btn-gold ui-interactive" id="btn-title-join-room">JOIN ROOM ${this.esc(this.engine.joinRoomInput)}</button>`
            : ''
        }
        <div style="font-size:12px;color:rgba(255,255,255,0.78);text-shadow:0 2px 6px rgba(0,0,0,0.8)">
          WASD Move • Space Dash • E Skill • Q Aim • F Auto-Fire • 1–3 Draft Cards • M Mute • P/Esc Pause
        </div>
      </div>
    `;
    this.uiRoot.appendChild(wrap);

    wrap.querySelector('#btn-title-play')?.addEventListener('click', () => {
      this.engine.openPlayMenu();
    });
    wrap.querySelector('#btn-title-join-room')?.addEventListener('click', () => {
      this.menuTab = 'coop';
      this.engine.openPlayMenu();
      this.engine.net.joinRoom(this.engine.joinRoomInput, this.engine.playerName, this.engine.selectedClass);
    });
    wrap.querySelector('#btn-title-mute')?.addEventListener('click', () => {
      this.engine.toggleMute();
      this.renderState('TITLE');
    });
  }

  private renderMenuScreen(): void {
    const backdrop = document.createElement('div');
    backdrop.className = 'menu-backdrop ui-interactive';

    const panel = document.createElement('div');
    panel.className = 'menu-panel';
    const isClient = this.engine.net.role === 'client';
    const roomBadge =
      this.engine.net.role === 'solo'
        ? 'Solo'
        : `Room ${this.engine.net.roomCode} (${this.engine.net.members.length}/4)`;

    panel.innerHTML = `
      <div class="menu-header">
        <div style="display:flex;align-items:center;gap:12px">
          <button class="icon-btn" id="btn-menu-back">← Malta</button>
          <span class="menu-brand">Għandek Ewro?</span>
        </div>
        <div class="tab-bar">
          <button class="tab-btn ${this.menuTab === 'play' ? 'active' : ''}" data-tab="play">Commute Setup</button>
          <button class="tab-btn ${this.menuTab === 'coop' ? 'active' : ''}" data-tab="coop">Co-op (${this.esc(roomBadge)})</button>
          <button class="tab-btn ${this.menuTab === 'upgrades' ? 'active' : ''}" data-tab="upgrades">Stipendju (${this.engine.saveData.stipendju})</button>
          <button class="tab-btn ${this.menuTab === 'codex' ? 'active' : ''}" data-tab="codex">Valletta Codex</button>
        </div>
        <button class="icon-btn" id="btn-menu-mute">${this.engine.saveData.muted ? '🔇' : '🔊'}</button>
      </div>
      <div class="menu-body" id="menu-body"></div>
      <div class="menu-footer">
        <div class="seed-box">
          <span style="font-size:13px;font-weight:700;color:#b6c7d9">Seed:</span>
          <input class="seed-input" id="input-seed" value="${this.esc(isClient ? this.engine.net.hostSeed || this.engine.seedInput : this.engine.seedInput)}" ${isClient ? 'disabled' : ''} />
          <button class="btn-secondary" id="btn-rand-seed" ${isClient ? 'disabled' : ''}>🎲 Random</button>
        </div>
        <div style="display:flex;align-items:center;gap:12px">
          <span style="font-size:13px;color:#b6c7d9">
            ${DIFFICULTIES[isClient ? this.engine.net.hostDifficulty : this.engine.selectedDifficulty].name} • ${STUDENT_CLASSES[this.engine.selectedClass].name}
          </span>
          <button class="btn-gold" id="btn-start-run" ${isClient ? 'disabled' : ''}>
            ${isClient ? 'Waiting for Host...' : 'START COMMUTE →'}
          </button>
        </div>
      </div>
    `;

    backdrop.appendChild(panel);
    this.uiRoot.appendChild(backdrop);

    const body = panel.querySelector('#menu-body') as HTMLDivElement;
    if (this.menuTab === 'play') this.renderPlaySetupTab(body);
    else if (this.menuTab === 'coop') this.renderCoopTab(body);
    else if (this.menuTab === 'upgrades') this.renderMetaUpgradesTab(body);
    else this.renderCodexTab(body);

    panel.querySelector('#btn-menu-back')?.addEventListener('click', () => this.engine.returnToTitle());
    panel.querySelector('#btn-menu-mute')?.addEventListener('click', () => {
      this.engine.toggleMute();
      this.renderState('MENU');
    });
    panel.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.sound.playMenuClick();
        this.menuTab = (btn as HTMLElement).dataset.tab as MenuTab;
        this.renderState('MENU');
      });
    });

    const seedInputEl = panel.querySelector('#input-seed') as HTMLInputElement;
    seedInputEl.addEventListener('input', () => {
      this.engine.setSeedInput(seedInputEl.value);
    });
    panel.querySelector('#btn-rand-seed')?.addEventListener('click', () => {
      this.engine.sound.playMenuClick();
      const nextSeed = randomSeedCode();
      this.engine.setSeedInput(nextSeed);
      seedInputEl.value = nextSeed;
    });
    panel.querySelector('#btn-start-run')?.addEventListener('click', () => {
      this.engine.startNewRun(seedInputEl.value);
    });
  }

  private renderPlaySetupTab(container: HTMLDivElement): void {
    const isClient = this.engine.net.role === 'client';
    const activeDiff = isClient ? this.engine.net.hostDifficulty : this.engine.selectedDifficulty;
    const diffCards = (Object.keys(DIFFICULTIES) as DifficultyId[])
      .map((id) => {
        const d = DIFFICULTIES[id];
        const sel = activeDiff === id ? 'selected' : '';
        return `
          <div class="select-card ${sel}" data-diff="${id}" style="${isClient ? 'opacity:0.75;cursor:default' : ''}">
            <div class="card-title-row">
              <span class="card-title">${d.name}</span>
              <span class="card-tag" style="color:${d.color}">${d.badge}</span>
            </div>
            <div class="card-sub">${d.malteseName} • ${d.stipendjuMult}x Stipendju</div>
            <div class="card-desc">${d.description}</div>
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
        return `
          <div class="select-card ${sel} ${unlocked ? '' : 'locked-class'}" data-class="${id}" data-unlocked="${unlocked ? '1' : '0'}">
            <div class="card-title-row">
              <span class="card-title">${unlocked ? '' : '🔒 '}${c.name}</span>
              <img class="shop-icon-img" style="width:30px;height:30px" src="${wDef.icon}" alt="${this.esc(wDef.name)}" />
            </div>
            <div class="card-sub">${c.institute}</div>
            <div class="card-desc">${c.description}</div>
            <div style="font-size:11px;color:#ffd94a;margin-top:4px">
              Active (E/RMB): <strong>${c.activeName}</strong>
            </div>
            ${
              unlocked
                ? ''
                : `<div style="margin-top:8px">
                    <button class="btn-gold" data-unlock-class="${id}" style="width:100%;padding:7px 10px;font-size:12px" ${canAfford ? '' : 'disabled'}>
                      Unlock Class (${c.unlockCost} 🎓)
                    </button>
                  </div>`
            }
          </div>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="section-label">1. Select Difficulty ${isClient ? '(Controlled by Host)' : '(Diffikultà)'}</div>
      <div class="grid-4">${diffCards}</div>
      <div class="section-label">2. Select MCAST Student Course (${Object.keys(STUDENT_CLASSES).length} Institutes • Stipendju: 🎓 ${this.engine.saveData.stipendju})</div>
      <div class="grid-3">${classCards}</div>
    `;

    if (!isClient) {
      container.querySelectorAll('[data-diff]').forEach((el) => {
        el.addEventListener('click', () => {
          this.engine.sound.playMenuClick();
          this.engine.setSelectedDifficulty((el as HTMLElement).dataset.diff as DifficultyId);
          this.renderState('MENU');
        });
      });
    }
    container.querySelectorAll('[data-class]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('[data-unlock-class]')) return;
        const card = el as HTMLElement;
        if (card.dataset.unlocked !== '1') return;
        this.engine.sound.playMenuClick();
        this.engine.setSelectedClass(card.dataset.class as ClassId);
        this.renderState('MENU');
      });
    });
    container.querySelectorAll('[data-unlock-class]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const cid = (btn as HTMLElement).dataset.unlockClass as ClassId;
        if (this.engine.unlockClass(cid)) {
          this.renderState('MENU');
        }
      });
    });
  }

  private renderCoopTab(container: HTMLDivElement): void {
    const net = this.engine.net;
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
      <div class="section-label">Serverless Browser-to-Browser Co-op (Up to 4 MCAST Students)</div>
      <div class="select-card" style="margin-bottom:14px;cursor:default">
        <div class="card-title-row">
          <span class="card-title">Your Student Nickname</span>
          <span class="card-tag" style="color:#34d6c4">${this.esc(net.statusText || 'Ready')}</span>
        </div>
        <div style="display:flex;gap:10px;align-items:center;margin-top:6px;flex-wrap:wrap">
          <input class="seed-input" id="input-nick" value="${this.esc(this.engine.playerName)}" maxlength="18" style="width:210px" />
          <span class="card-desc">Direct WebRTC DataChannel • Works on GitHub Pages with no game server.</span>
        </div>
      </div>

      <div class="grid-2">
        <div class="select-card" style="cursor:default">
          <div class="card-title-row">
            <span class="card-title">Host a Room</span>
            <span class="card-tag">${net.role === 'host' ? `${net.members.length}/4` : 'Host'}</span>
          </div>
          <div class="card-desc">Generate a room code and hand it to your friends so they join directly.</div>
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
          <div class="card-desc">Enter the 5-character code from your friend and join their commute.</div>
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

      <div class="section-label" style="margin-top:16px">Lobby Roster</div>
      <div class="lobby-roster">${rosterHtml}</div>
    `;

    const nickEl = container.querySelector('#input-nick') as HTMLInputElement;
    nickEl?.addEventListener('change', () => {
      this.engine.setPlayerName(nickEl.value);
    });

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
        this.engine.seedInput
      );
    });

    container.querySelector('#btn-join-room')?.addEventListener('click', () => {
      this.engine.sound.playMenuClick();
      this.engine.setPlayerName(nickEl.value);
      net.joinRoom(joinCodeEl.value, this.engine.playerName, this.engine.selectedClass);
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
        const rank = this.engine.saveData.metaUpgrades[id];
        const maxed = rank >= u.maxRank;
        const cost = u.baseCost + rank * u.costStep;
        const canAfford = this.engine.saveData.stipendju >= cost && !maxed;
        return `
          <div class="select-card">
            <div class="card-title-row">
              <span class="card-title">${u.name}</span>
              <span class="card-tag">Rank ${rank}/${u.maxRank}</span>
            </div>
            <div class="card-sub">${u.subtitle}</div>
            <div class="card-desc">${u.description}</div>
            <div style="margin-top:8px">
              <button class="btn-secondary" data-buy-meta="${id}" ${!canAfford ? 'disabled' : ''}>
                ${maxed ? 'MAXED' : `Upgrade • ${cost} Stipendju`}
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="section-label">Permanent MCAST Stipendju Upgrades</div>
      <div class="grid-3">${cards}</div>
    `;

    container.querySelectorAll('[data-buy-meta]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.buyMeta as MetaUpgradeId;
        if (this.engine.buyMetaUpgrade(id)) {
          this.renderState('MENU');
        }
      });
    });
  }

  private renderCodexTab(container: HTMLDivElement): void {
    const discBeggars = new Set(this.engine.saveData.discoveredBeggars);
    const beggarHtml = (Object.keys(BEGGARS) as BeggarType[])
      .map((t) => {
        const b = BEGGARS[t];
        const known = discBeggars.has(t);
        return `
          <div class="select-card">
            <div class="card-title-row">
              <span class="card-title">${known ? b.name : '???'}</span>
              <span class="card-tag">${b.isBoss ? 'BOSS' : 'Plaza'}</span>
            </div>
            <div class="card-sub">${known ? b.title : 'Encounter in Valletta to unlock'}</div>
            <div class="card-desc">${known ? `${b.attireDesc} — ${b.codexLore}` : 'Unknown Valletta commuter obstacle.'}</div>
          </div>
        `;
      })
      .join('');

    const historyHtml =
      this.engine.saveData.runHistory.length === 0
        ? `<div class="card-desc">No commutes recorded yet. Start from Triton Fountain!</div>`
        : this.engine.saveData.runHistory
            .slice(0, 6)
            .map(
              (r) => `
          <div class="select-card">
            <div class="card-title-row">
              <span class="card-title">${r.victory ? '🚌 Boarded 82' : '💸 Cornered'} • ${DIFFICULTIES[r.difficulty].name}</span>
              <span class="card-tag">Score ${r.score}</span>
            </div>
            <div class="card-desc">
              ${STUDENT_CLASSES[r.classId].name} • Kills ${r.kills} • Seed ${this.esc(r.seed)} • +${r.stipendjuEarned} Stipendju
            </div>
          </div>
        `
            )
            .join('');

    container.innerHTML = `
      <div class="section-label">Discovered Beggars (${discBeggars.size}/${Object.keys(BEGGARS).length})</div>
      <div class="grid-2" style="margin-bottom:16px">${beggarHtml}</div>
      <div class="section-label">Recent Commutes (Runs: ${this.engine.saveData.totalRuns} • Wins: ${this.engine.saveData.totalVictories})</div>
      <div class="grid-3">${historyHtml}</div>
    `;
  }

  private renderZoomOverlay(): void {
    const el = document.createElement('div');
    el.style.cssText =
      'position:absolute;bottom:34px;left:50%;transform:translateX(-50%);padding:10px 22px;border-radius:999px;background:rgba(15,33,54,0.86);border:1px solid rgba(245,198,68,0.6);font-weight:800;letter-spacing:0.05em;';
    el.textContent = 'Arriving at Valletta — Funtana tat-Tritoni...';
    this.uiRoot.appendChild(el);
  }

  private renderHud(): void {
    const run = this.engine.run;
    if (!run) return;

    const hud = document.createElement('div');
    hud.className = 'hud-layer';
    hud.innerHTML = `
      <div class="hud-top">
        <div class="hud-left-col" style="display:flex;flex-direction:column;gap:6px">
          <div class="hud-panel hud-left">
            <div>
              <div class="bar-row"><span>Ħajja (HP)</span><span id="hud-hp-txt">100/100</span></div>
              <div class="progress-track"><div class="progress-fill-hp" id="hud-hp-fill"></div></div>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:800">
              <span style="color:#b6c7d9">Wallet</span>
              <span id="hud-euro-txt" style="color:#ffd94a">€5</span>
            </div>
            <div class="hud-stat-chips">
              <span class="stat-chip" id="hud-dash-txt">Dash: Ready</span>
              <span class="stat-chip" id="hud-skill-txt">Skill (E): Ready</span>
            </div>
          </div>
          <div class="coop-teammates" id="hud-mates"></div>
        </div>

        <div class="hud-center">
          <div class="hud-panel zone-banner">
            <div class="zone-name" id="hud-zone-name">${ZONES[run.zoneIndex].name}</div>
            <div class="hud-timer-box" id="hud-timer-txt">00:00 / 10:00</div>
            <div class="hud-timer-sub" id="hud-wave-txt">Next Boss in 02:00</div>
          </div>
          <div class="boss-bar-wrap" id="hud-boss-wrap" style="display:none">
            <div class="bar-row"><span id="hud-boss-name" style="color:#ffd94a">BOSS</span><span>Valletta Threat</span></div>
            <div class="progress-track"><div class="progress-fill-boss" id="hud-boss-fill"></div></div>
          </div>
          <div class="toast-banner" id="hud-toast" style="display:none"></div>
        </div>

        <div class="hud-right">
          <div class="minimap-wrap">
            <canvas class="minimap-canvas" id="hud-minimap" width="124" height="156"></canvas>
          </div>
          <div class="hud-toggles ui-interactive">
            <button class="icon-btn" id="btn-hud-autofire">${this.engine.saveData.autoFire ? 'Auto-Fire (F): ON' : 'Auto-Fire (F): OFF'}</button>
            <button class="icon-btn" id="btn-hud-autoaim">${this.engine.saveData.autoAim ? 'Aim: Auto (Q)' : 'Aim: Mouse (Q)'}</button>
            <button class="icon-btn" id="btn-hud-pause">⏸ P / Esc</button>
          </div>
        </div>
      </div>

      <div class="hud-bottom">
        <div class="controls-hint">
          WASD Move • Space Dash • E / RMB Skill • Q Aim • F Auto-Fire • P/Esc Pause • M Mute • +/- Zoom • Seed: <strong>${this.esc(run.seed)}</strong>
        </div>
        <div class="loadout-bar ui-interactive" id="hud-loadout"></div>
      </div>

      <div class="hud-xp-bar-wrap">
        <div class="hud-xp-track">
          <div class="hud-xp-fill" id="hud-xp-fill"></div>
          <div class="hud-xp-level-badge" id="hud-lvl-txt">LEVEL 1</div>
          <div class="hud-xp-numbers" id="hud-xp-txt">0 / 38 EXP</div>
        </div>
      </div>

      <div class="touch-controls">
        <div class="touch-joystick-zone ui-interactive" id="touch-joystick">
          <div class="touch-joystick-base" id="touch-joystick-base">
            <div class="touch-joystick-knob" id="touch-joystick-knob"></div>
          </div>
        </div>
        <div class="touch-actions ui-interactive">
          <button class="touch-action-btn" id="btn-touch-dash">DASH</button>
          <button class="touch-action-btn skill-btn" id="btn-touch-skill">SKILL</button>
        </div>
      </div>
    `;

    this.uiRoot.appendChild(hud);

    this.hudHpFill = hud.querySelector('#hud-hp-fill');
    this.hudHpText = hud.querySelector('#hud-hp-txt');
    this.hudXpFill = hud.querySelector('#hud-xp-fill');
    this.hudLvlText = hud.querySelector('#hud-lvl-txt');
    this.hudEuroText = hud.querySelector('#hud-euro-txt');
    this.hudDashText = hud.querySelector('#hud-dash-txt');
    this.hudSkillText = hud.querySelector('#hud-skill-txt');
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

    this.bindTouchControls(hud);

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
  }

  syncHudToggles(): void {
    const fireBtn = document.getElementById('btn-hud-autofire');
    if (fireBtn) {
      fireBtn.textContent = this.engine.saveData.autoFire ? 'Auto-Fire (F): ON' : 'Auto-Fire (F): OFF';
    }
    const aimBtn = document.getElementById('btn-hud-autoaim');
    if (aimBtn) {
      aimBtn.textContent = this.engine.saveData.autoAim ? 'Aim: Auto (Q)' : 'Aim: Mouse (Q)';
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
      const xpPct = Math.max(0, Math.min(100, (run.xp / run.xpToNext) * 100));
      this.hudXpFill.style.width = `${xpPct.toFixed(1)}%`;
      this.hudLvlText.textContent = `LVL ${run.level}`;
      const xpTxtEl = document.getElementById('hud-xp-txt');
      if (xpTxtEl) {
        xpTxtEl.textContent = `${run.xp} / ${run.xpToNext} EXP`;
      }
      this.hudEuroText.textContent = `€${run.euros}`;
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
      if (run.endlessMode) {
        this.hudTimerText.textContent = `${this.formatClock(elapsed)} (ENDLESS)`;
      } else {
        this.hudTimerText.textContent = `${this.formatClock(elapsed)} / ${this.formatClock(RUN_DURATION_SEC)}`;
      }
      const nextBossSec =
        this.engine.net.role === 'client' && this.engine.clientMirror.latestSnapshot
          ? this.engine.clientMirror.latestSnapshot.nextBossSec
          : this.engine.waveDirector.getNextBossSecondsRemaining(run);
      const bossActive = Boolean(this.engine.combat.getActiveBoss()) ||
        Boolean(
          this.engine.net.role === 'client' &&
            this.engine.clientMirror.latestSnapshot?.beggars.some((b) => b.type.startsWith('boss_'))
        );
      if (this.engine.vallettaArena.isBusReadyForBoarding()) {
        this.hudWaveText.textContent = 'Route 82 at Bay A4 — Board now!';
      } else if (bossActive) {
        this.hudWaveText.textContent = `Boss Fight! • Kills ${run.kills}`;
      } else {
        this.hudWaveText.textContent = `Next Boss in ${this.formatClock(nextBossSec)} • Kills ${run.kills}`;
      }
    }

    const boss = this.engine.combat.getActiveBoss();
    const clientBoss =
      this.engine.net.role === 'client'
        ? this.engine.clientMirror.latestSnapshot?.beggars.find((b) => b.type.startsWith('boss_'))
        : null;
    if (this.hudBossWrap && this.hudBossName && this.hudBossFill) {
      if (boss) {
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
              <div class="slot-pill ${isEvo ? 'evo' : ''}" tabindex="0">
                <img class="slot-icon-img" src="${iconSrc}" alt="${this.esc(def.name)}" />
                <span>${def.name.split(' ')[0]} Lv.${lv}</span>
                <div class="slot-tooltip">
                  <div style="font-weight:800;color:#ffd94a;font-size:13px">${this.esc(title)}</div>
                  <div style="font-size:11px;color:#34d6c4;margin:2px 0">DMG ${spec.damage} • CD ${spec.cooldown.toFixed(2)}s • Count ${spec.count}</div>
                  <div style="font-size:11px;color:#d8e6f2;line-height:1.35">${this.esc(desc)}</div>
                </div>
              </div>
            `;
          })
          .join('');
        const emptyWeaponCount = Math.max(0, run.maxWeaponSlots - run.weapons.size);
        const wEmpties = '<div class="slot-pill empty-slot" title="Open Weapon Slot">+</div>'.repeat(emptyWeaponCount);

        const rPills = run.relics
          .map((r: RelicId) => {
            const rel = RELICS[r];
            const rLv = run.getRelicLevel(r);
            return `
              <div class="slot-pill accessory-pill" tabindex="0">
                <img class="slot-icon-img" src="${rel.icon}" alt="${this.esc(rel.name)}" />
                <span>Lv.${rLv}</span>
                <div class="slot-tooltip">
                  <div style="font-weight:800;color:#ffd94a;font-size:13px">${this.esc(rel.name)} (Lv.${rLv}/5)</div>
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
            <span class="loadout-group-label">Weapons (${run.weapons.size}/${run.maxWeaponSlots})</span>
            ${wPills}${wEmpties}
          </div>
          <div class="loadout-divider"></div>
          <div class="loadout-group">
            <span class="loadout-group-label">Accessories (${run.relics.length}/${run.maxAccessorySlots})</span>
            ${rPills}${rEmpties}
          </div>
        `;
      }
    }

    this.drawMinimap();
  }

  private drawMinimap(): void {
    const canvas = this.minimapCanvas;
    const run = this.engine.run;
    if (!canvas || !run) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    // Map world x in [-46, 46], z in [-128, 86] (Republic St/BK -> City Gate Bridge -> Circular Plaza -> Bus Bay A4)
    const toMx = (x: number) => ((x + 46) / 92) * w;
    const toMz = (z: number) => ((z + 128) / 214) * h;

    ctx.fillStyle = '#152a3f';
    ctx.fillRect(0, 0, w, h);

    // North Freedom Square & Republic Street up to northern police barriers
    ctx.fillStyle = '#a89572';
    ctx.fillRect(toMx(-17), toMz(-124), toMx(17) - toMx(-17), toMz(-73) - toMz(-124));
    // Parliament House & Royal Opera House on East side
    ctx.fillStyle = '#dfd0b0';
    ctx.fillRect(toMx(17.5), toMz(-122), toMx(28) - toMx(17.5), toMz(-79) - toMz(-122));
    // Burger King Valletta inside West Arched Colonnade
    ctx.fillStyle = '#e05024';
    ctx.fillRect(toMx(-22), toMz(-122), toMx(-17) - toMx(-22), toMz(-109) - toMz(-122));
    // Northern police barrier line across Republic St
    ctx.strokeStyle = '#92b9db';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(toMx(-17), toMz(-124));
    ctx.lineTo(toMx(17), toMz(-124));
    ctx.stroke();

    // City Gate Bridge across the ditch
    ctx.fillStyle = '#cab898';
    ctx.fillRect(toMx(-6), toMz(-74), toMx(6) - toMx(-6), toMz(-54) - toMz(-74));

    // Giant Circular Triton Square
    ctx.fillStyle = '#c4b18d';
    ctx.beginPath();
    ctx.arc(toMx(0), toMz(-14), (43.5 / 92) * w, 0, Math.PI * 2);
    ctx.fill();

    // South Turnaround Loop & Sunken Bus Terminus tarmac
    ctx.fillStyle = '#2d343d';
    ctx.beginPath();
    ctx.arc(toMx(0), toMz(42), (14.5 / 92) * w, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(toMx(-10.5), toMz(48), toMx(10.5) - toMx(-10.5), toMz(82) - toMz(48));

    // Circular terracotta turnaround island
    ctx.fillStyle = '#9b5862';
    ctx.beginPath();
    ctx.arc(toMx(0), toMz(42), (4.2 / 92) * w, 0, Math.PI * 2);
    ctx.fill();

    // Triton Fountain circle
    ctx.fillStyle = '#36c7ca';
    ctx.beginPath();
    ctx.arc(toMx(0), toMz(-14), (5.8 / 92) * w, 0, Math.PI * 2);
    ctx.fill();

    // Bay A4 Bus extraction pad
    ctx.fillStyle = this.engine.vallettaArena.isBusReadyForBoarding() ? '#3ef29b' : '#f5c644';
    ctx.fillRect(toMx(-4), toMz(73), 10, 4);

    // Active zone barrier gate (Tallinja bus line)
    if (run.zoneIndex < 2) {
      const gateZ = run.zoneIndex === 0 ? 30.2 : 54.0;
      ctx.strokeStyle = '#52c43e';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(toMx(-24), toMz(gateZ));
      ctx.lineTo(toMx(24), toMz(gateZ));
      ctx.stroke();
    }

    // Beggars & Players (Solo / Host / Client Mirror)
    if (this.engine.net.role === 'client' && this.engine.clientMirror.latestSnapshot) {
      const snap = this.engine.clientMirror.latestSnapshot;
      for (const b of snap.beggars) {
        ctx.fillStyle = b.type.startsWith('boss_') ? '#ff3838' : '#ff9f43';
        ctx.beginPath();
        ctx.arc(toMx(b.x), toMz(b.z), b.type.startsWith('boss_') ? 4 : 2, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const p of snap.players) {
        ctx.fillStyle = p.id === this.engine.net.localPeerId ? '#58f2ff' : '#96ff7a';
        ctx.beginPath();
        ctx.arc(toMx(p.x), toMz(p.z), 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      for (const b of this.engine.combat.beggars) {
        ctx.fillStyle = b.def.isBoss ? '#ff3838' : '#ff9f43';
        ctx.beginPath();
        ctx.arc(toMx(b.x), toMz(b.z), b.def.isBoss ? 4 : 2, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const p of this.engine.combat.coopPeers.values()) {
        ctx.fillStyle = '#96ff7a';
        ctx.beginPath();
        ctx.arc(toMx(p.x), toMz(p.z), 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#58f2ff';
      ctx.beginPath();
      ctx.arc(toMx(this.engine.combat.playerX), toMz(this.engine.combat.playerZ), 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private renderLevelUpModal(choices: UpgradeOption[]): void {
    const run = this.engine.run;
    if (!run) return;
    const modal = document.createElement('div');
    modal.className = 'modal-overlay ui-interactive';

    const cardsHtml = choices
      .map(
        (c, idx) => `
        <div class="upgrade-card rarity-${c.rarity}" data-upg-idx="${idx}" style="position:relative">
          <span class="key-badge" style="position:absolute;top:10px;left:10px">[${idx + 1}]</span>
          <div style="width:100%">
            <div class="card-icon-frame">
              <img class="card-icon-img" src="${c.icon}" alt="${this.esc(c.title)}" />
            </div>
            <span class="card-tag" style="margin-bottom:8px;display:inline-block">${c.rarity.toUpperCase()}</span>
            <div class="card-title" style="font-size:18px">${this.esc(c.title)}</div>
            <div class="card-sub" style="margin:5px 0">${this.esc(c.subtitle)}</div>
            <div class="card-desc" style="margin-top:8px">${this.esc(c.description)}</div>
            ${c.statPreview ? `<div class="card-stat-preview">${this.esc(c.statPreview)}</div>` : ''}
          </div>
          ${
            c.kind !== 'stat' && c.kind !== 'evolution' && run.banishesLeft > 0
              ? `<button class="btn-secondary" data-banish-idx="${idx}" style="font-size:11px;padding:6px 12px;margin-top:6px">Banish (${run.banishesLeft}) <span class="key-badge">Shift+${idx + 1}</span></button>`
              : '<div style="height:8px"></div>'
          }
        </div>
      `
      )
      .join('');

    const isWaiting = this.engine.waitingForTeammates;
    const isClient = this.engine.net.role === 'client';

    modal.innerHTML = `
      <div class="modal-box">
        <div class="modal-header">
          <div class="modal-title">Level ${run.level} — MCAST Commute Draft</div>
          <div class="modal-sub">
            ${
              isWaiting
                ? 'Choice locked in! Waiting for your Valletta teammates to pick...'
                : 'Level Up Bonus Active: +4 Max Ħajja & +3% Damage per level • Pick an upgrade'
            }
          </div>
          ${
            !isWaiting
              ? `<div class="levelup-timer-wrap">
                  <div class="levelup-timer-label" id="levelup-timer-text">Auto-pick in ${Math.ceil(this.engine.levelUpTimeLeft)}s</div>
                  <div class="progress-track"><div class="levelup-timer-fill" id="levelup-timer-fill" style="width:${((this.engine.levelUpTimeLeft / 20) * 100).toFixed(1)}%"></div></div>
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
      const pct = Math.max(0, Math.min(100, (secondsLeft / 20) * 100));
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
        <div class="upgrade-card rarity-rare" data-route-idx="${idx}" style="position:relative">
          <span class="key-badge" style="position:absolute;top:10px;left:10px">[${idx + 1}]</span>
          <div style="width:100%">
            <div class="card-icon-frame">
              <img class="card-icon-img" src="${r.icon}" alt="${this.esc(r.title)}" />
            </div>
            <div class="card-title" style="font-size:17px;margin-top:6px">${this.esc(r.title)}</div>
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
          <div class="modal-sub">Pick your next leg toward Valletta Bus Terminal, then visit Il-Kjosk</div>
        </div>
        <div class="grid-3">${cardsHtml}</div>
      </div>
    `;
    this.uiRoot.appendChild(modal);
    this.levelUpTimerText = modal.querySelector('#levelup-timer-text');
    this.levelUpTimerFill = modal.querySelector('#levelup-timer-fill');
    modal.querySelectorAll('[data-route-idx]').forEach((el) => {
      el.addEventListener('click', () => {
        this.engine.selectRouteChoice(Number((el as HTMLElement).dataset.routeIdx));
      });
    });
  }

  private renderShopModal(items: ShopItem[]): void {
    const run = this.engine.run;
    if (!run) return;
    const modal = document.createElement('div');
    modal.className = 'modal-overlay ui-interactive';

    const itemsHtml = items
      .map((item, idx) => {
        const disabled = item.sold || run.euros < item.cost;
        return `
          <div class="select-card">
            <div class="card-title-row">
              <div style="display:flex;align-items:center;gap:9px">
                <img class="shop-icon-img" src="${item.icon}" alt="${this.esc(item.name)}" />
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

    modal.innerHTML = `
      <div class="modal-box">
        <div class="modal-header">
          <div class="modal-title">Il-Kjosk ta' Valletta — Wallet: <span style="color:#ffd94a">€${run.euros}</span></div>
          <div class="modal-sub">Grab pastizzi, ftira, or Maltese charms before heading down</div>
        </div>
        <div class="grid-3">${itemsHtml}</div>
        <div class="modal-footer">
          <button class="btn-gold" id="btn-shop-continue">Continue Down Toward Terminus → <span class="key-badge">Enter</span></button>
        </div>
      </div>
    `;
    this.uiRoot.appendChild(modal);
    this.levelUpTimerText = modal.querySelector('#levelup-timer-text');
    this.levelUpTimerFill = modal.querySelector('#levelup-timer-fill');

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
                <img class="shop-icon-img" src="${evo ? evo.icon : def.icon}" alt="${this.esc(def.name)}" />
                <div>
                  <div style="font-weight:800;font-size:13px;color:${evo ? '#ffd94a' : '#ffffff'}">${this.esc(evo ? `${evo.name} (Evolved)` : `${def.name} Lv.${lv}`)}</div>
                  <div style="font-size:11px;color:#34d6c4">DMG ${spec.damage} • CD ${spec.cooldown.toFixed(2)}s • Shots ${spec.count}</div>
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
                <img class="shop-icon-img" src="${rel.icon}" alt="${this.esc(rel.name)}" />
                <div>
                  <div style="font-weight:800;font-size:13px;color:#f5c644">${this.esc(rel.name)} <span style="color:#34d6c4">Lv.${rLv}/5</span></div>
                  <div style="font-size:11px;color:#b6c7d9">${this.esc(rel.description)}</div>
                </div>
              </div>
            `;
          })
          .join('')
      : '';

    const statsLine = run
      ? `Ħajja ${Math.ceil(run.stats.hp)}/${run.stats.maxHp} • DMG ${Math.round(run.stats.damageMult * 100)}% • EXP ${Math.round(run.stats.xpMult * 100)}% • Enemies ${Math.round(run.stats.enemyCountMult * 100)}%`
      : '';

    const speedButtonsHtml = ([1, 2, 3, 4, 5] as const)
      .map(
        (spd) =>
          `<button class="speed-pill-btn ${this.engine.saveData.gameSpeed === spd ? 'active' : ''}" data-set-speed="${spd}">${spd}x</button>`
      )
      .join('');

    modal.innerHTML = `
      <div class="modal-box" style="max-width:780px;text-align:center">
        <div class="modal-header">
          <div class="modal-title">Commute Paused</div>
          <div class="modal-sub">${this.esc(statsLine)}</div>
        </div>
        <div class="pause-grid">
          <div style="display:flex;flex-direction:column;gap:9px">
            <button class="btn-primary" id="btn-pause-resume">Resume <span class="key-badge">Esc</span></button>
            <div class="speed-selector-box">
              <div style="font-size:11px;font-weight:800;color:#b6c7d9;margin-bottom:5px">Run Speed <span class="key-badge">S</span></div>
              <div class="speed-pill-row">${speedButtonsHtml}</div>
            </div>
            <button class="btn-secondary" id="btn-pause-autopick" style="${this.engine.saveData.autoPickUpgrades ? 'border-color:#ffd94a;color:#ffd94a;background:rgba(48,72,32,0.72)' : ''}">Auto-Pick Level-Ups: ${this.engine.saveData.autoPickUpgrades ? 'ON' : 'OFF'} <span class="key-badge">A</span></button>
            <button class="btn-secondary" id="btn-pause-bg" style="${this.engine.saveData.runInBackground ? 'border-color:#34d6c4;color:#8ff7ea;background:rgba(16,86,94,0.68)' : ''}">Run Unfocused: ${this.engine.saveData.runInBackground ? 'ON' : 'OFF'} <span class="key-badge">U</span></button>
            <button class="btn-secondary" id="btn-pause-autofire">${this.engine.saveData.autoFire ? 'Auto-Fire: ON' : 'Auto-Fire: OFF'} <span class="key-badge">F</span></button>
            <button class="btn-secondary" id="btn-pause-autoaim">${this.engine.saveData.autoAim ? 'Auto-Aim: ON' : 'Auto-Aim: OFF'} <span class="key-badge">Q</span></button>
            <button class="btn-secondary" id="btn-pause-mute">${this.engine.saveData.muted ? '🔇 Unmute Audio' : '🔊 Mute Audio'} <span class="key-badge">M</span></button>
            <button class="btn-secondary" id="btn-pause-quit" style="border-color:#d63c3c;color:#ff9494">Abandon Run</button>
          </div>
          <div class="pause-skills-panel">
            <div class="section-label" style="margin-bottom:4px">Weapons (${run?.weapons.size ?? 0}/${run?.maxWeaponSlots ?? 4})</div>
            ${weaponsHtml}
            ${relicsHtml ? `<div class="section-label" style="margin:10px 0 4px">Accessories (${run?.relics.length ?? 0}/${run?.maxAccessorySlots ?? 4})</div>${relicsHtml}` : ''}
          </div>
        </div>
      </div>
    `;
    this.uiRoot.appendChild(modal);
    this.levelUpTimerText = modal.querySelector('#levelup-timer-text');
    this.levelUpTimerFill = modal.querySelector('#levelup-timer-fill');

    modal.querySelector('#btn-pause-resume')?.addEventListener('click', () => this.engine.togglePause());
    modal.querySelectorAll('[data-set-speed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const spd = Number((btn as HTMLElement).dataset.setSpeed) as 1 | 2 | 3 | 4 | 5;
        this.engine.setGameSpeed(spd);
        this.renderState('PAUSED');
      });
    });
    modal.querySelector('#btn-pause-autopick')?.addEventListener('click', () => {
      this.engine.toggleAutoPickUpgrades();
      this.renderState('PAUSED');
    });
    modal.querySelector('#btn-pause-bg')?.addEventListener('click', () => {
      this.engine.toggleRunInBackground();
      this.renderState('PAUSED');
    });
    modal.querySelector('#btn-pause-autofire')?.addEventListener('click', () => {
      this.engine.toggleAutoFire();
      this.renderState('PAUSED');
    });
    modal.querySelector('#btn-pause-autoaim')?.addEventListener('click', () => {
      this.engine.toggleAutoAim();
      this.renderState('PAUSED');
    });
    modal.querySelector('#btn-pause-mute')?.addEventListener('click', () => {
      this.engine.toggleMute();
      this.renderState('PAUSED');
    });
    modal.querySelector('#btn-pause-quit')?.addEventListener('click', () => this.engine.abandonRunToMenu());
  }

  private renderSummaryModal(victory: boolean): void {
    const run = this.engine.run;
    const earned = this.engine.getLastStipendjuEarned();
    const modal = document.createElement('div');
    modal.className = 'modal-overlay ui-interactive';

    modal.innerHTML = `
      <div class="modal-box" style="max-width:620px;text-align:center">
        <div class="modal-header">
          <div class="modal-title">${victory ? '🚌 Tlaqt lejn l-MCAST!' : '💸 Tlift il-Linja!'}</div>
          <div class="modal-sub">
            ${
              victory
                ? 'You survived Valletta from Triton Fountain to Bay A4 and boarded Route 82!'
                : 'Too many "Have 1 euro for the bus?" guilt-trips wore down your Ħajja!'
            }
          </div>
        </div>
        <div class="grid-2" style="margin-bottom:16px;text-align:left">
          <div class="select-card"><div class="card-sub">Score</div><div class="card-title">${run?.score ?? 0}</div></div>
          <div class="select-card"><div class="card-sub">Beggars Brushed Off</div><div class="card-title">${run?.kills ?? 0}</div></div>
          <div class="select-card"><div class="card-sub">Stipendju Earned</div><div class="card-title" style="color:#ffd94a">+${earned} (Total: ${this.engine.saveData.stipendju})</div></div>
          <div class="select-card"><div class="card-sub">Time / Seed</div><div class="card-title">${Math.round(run?.elapsedSec ?? 0)}s • ${this.esc(run?.seed ?? '')}</div></div>
        </div>
        <div class="modal-footer">
          ${victory && this.engine.net.role !== 'client' ? `<button class="btn-gold" id="btn-endless">Endless Mode (L-Aħħar Linja) <span class="key-badge">E</span></button>` : ''}
          ${this.engine.net.role !== 'client' ? `<button class="btn-primary" id="btn-play-again">Play Again <span class="key-badge">Enter</span></button>` : ''}
          <button class="btn-secondary" id="btn-to-menu">Main Menu <span class="key-badge">Esc</span></button>
        </div>
      </div>
    `;
    this.uiRoot.appendChild(modal);
    this.levelUpTimerText = modal.querySelector('#levelup-timer-text');
    this.levelUpTimerFill = modal.querySelector('#levelup-timer-fill');

    modal.querySelector('#btn-endless')?.addEventListener('click', () => {
      this.engine.continueEndlessFromVictory();
    });
    modal.querySelector('#btn-play-again')?.addEventListener('click', () => {
      this.engine.startNewRun(randomSeedCode());
    });
    modal.querySelector('#btn-to-menu')?.addEventListener('click', () => {
      this.engine.abandonRunToMenu();
    });
  }

  private bindTouchControls(hud: HTMLElement): void {
    const joyZone = hud.querySelector('#touch-joystick') as HTMLDivElement | null;
    const base = hud.querySelector('#touch-joystick-base') as HTMLDivElement | null;
    const knob = hud.querySelector('#touch-joystick-knob') as HTMLDivElement | null;
    if (joyZone && base && knob) {
      let activePointerId: number | null = null;
      let originX = 0;
      let originY = 0;
      const maxRadius = 46;
      const deadzone = 6;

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
        base.style.transform = 'translate3d(0, 0, 0)';
        knob.style.transform = 'translate3d(0, 0, 0)';
        this.engine.setVirtualMove(0, 0);
      };

      joyZone.addEventListener('pointerdown', (e) => {
        if (activePointerId !== null) return;
        e.preventDefault();
        e.stopPropagation();
        activePointerId = e.pointerId;
        joyZone.setPointerCapture(e.pointerId);
        const rect = joyZone.getBoundingClientRect();
        const defaultCx = rect.left + rect.width * 0.5;
        const defaultCy = rect.top + rect.height * 0.5;
        // Float base smoothly toward initial thumb touch inside zone
        const offX = Math.max(-28, Math.min(28, e.clientX - defaultCx));
        const offY = Math.max(-28, Math.min(28, e.clientY - defaultCy));
        originX = defaultCx + offX;
        originY = defaultCy + offY;
        base.style.transform = `translate3d(${offX.toFixed(1)}px, ${offY.toFixed(1)}px, 0)`;
        updateStick(e.clientX, e.clientY);
      });

      joyZone.addEventListener('pointermove', (e) => {
        if (e.pointerId !== activePointerId) return;
        e.preventDefault();
        updateStick(e.clientX, e.clientY);
      });

      const endPointer = (e: PointerEvent) => {
        if (e.pointerId !== activePointerId) return;
        if (joyZone.hasPointerCapture(e.pointerId)) {
          joyZone.releasePointerCapture(e.pointerId);
        }
        resetStick();
      };
      joyZone.addEventListener('pointerup', endPointer);
      joyZone.addEventListener('pointercancel', endPointer);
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
