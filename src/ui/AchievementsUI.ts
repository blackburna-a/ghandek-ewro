import type {
  BossChestReward,
  ClassId,
  CursedDealId,
  DifficultyId,
  EndlessEscalationId,
  MapId,
  MutatorId,
  OzSofraDealId,
  SaveData,
} from '../types';
import { DIFFICULTIES, RARITY_TIERS, STUDENT_CLASSES } from '../data/config';
import { GEAR_CATALOG } from '../data/items';
import { MAP_CONFIGS } from '../data/maps';
import { ACHIEVEMENTS, CURSED_DEALS, ENDLESS_ESCALATIONS, OZ_SOFRA_DEALS, RUN_MUTATORS } from '../data/roguelike';
import { hydrateDetailedModelImages } from '../assets/DetailedModelManager';
import type { GameEngine } from '../game/GameEngine';

function esc(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function countUnclaimedAchievements(save: SaveData): number {
  const unlocked = new Set(save.unlockedAchievements ?? []);
  const claimed = new Set(save.claimedAchievements ?? []);
  let count = 0;
  for (const ach of ACHIEVEMENTS) {
    if ((unlocked.has(ach.id) || ach.getProgress(save) >= ach.target) && !claimed.has(ach.id)) {
      count += 1;
    }
  }
  return count;
}

export function renderMedalsTab(
  container: HTMLDivElement,
  engine: GameEngine,
  _onRefresh?: () => void
): void {
  const save = engine.saveData;
  const unlocked = new Set(save.unlockedAchievements ?? []);
  const claimed = new Set(save.claimedAchievements ?? []);

  let unlockedCount = 0;
  let claimedCount = 0;
  const cardsHtml = ACHIEVEMENTS.map((ach) => {
    const progress = Math.min(ach.target, Math.max(0, Math.floor(ach.getProgress(save))));
    const isUnlocked = unlocked.has(ach.id) || progress >= ach.target;
    const isClaimed = claimed.has(ach.id);
    if (isUnlocked) unlockedCount += 1;
    if (isClaimed) claimedCount += 1;
    const pct = Math.min(100, Math.round((progress / Math.max(1, ach.target)) * 100));
    const gearDef = ach.gearRewardId ? GEAR_CATALOG[ach.gearRewardId] : null;
    const statusCls = isClaimed ? 'is-claimed' : isUnlocked ? 'is-ready' : 'is-locked';

    return `
      <div class="select-card medal-card ${statusCls}">
        <div class="card-title-row">
          <div style="display:flex;align-items:center;gap:8px;min-width:0">
            <span class="medal-icon">${ach.icon}</span>
            <div style="min-width:0">
              <div class="card-title" style="font-size:14px">${esc(ach.name)}</div>
              <div class="card-sub">${esc(ach.malteseTitle)}</div>
            </div>
          </div>
          <span class="card-tag">${isClaimed ? 'CLAIMED' : isUnlocked ? 'READY!' : `${progress}/${ach.target}`}</span>
        </div>
        <div class="card-desc" style="margin:6px 0 8px">${esc(ach.description)}</div>
        <div class="medal-progress-track">
          <div class="medal-progress-fill" style="width:${pct}%"></div>
        </div>
        <div class="medal-footer-row">
          <div class="medal-reward-pill">
            <span>+${ach.stipendjuReward} 🎓</span>
            ${
              gearDef
                ? `<span class="medal-gear-tag" style="display:inline-flex;align-items:center;gap:5px"><img class="detailed-only-thumb" style="width:20px;height:20px;border-radius:4px" data-model-key="${esc(gearDef.id)}" alt="" />👑 ${esc(gearDef.name)}</span>`
                : ''
            }
          </div>
          ${
            isClaimed
              ? '<span style="color:#4af29d;font-weight:800;font-size:12px">✓ Collected</span>'
              : isUnlocked
                ? `<button class="btn-gold medal-claim-btn" data-claim-medal="${esc(ach.id)}">Claim Reward</button>`
                : `<span style="color:#8da6bf;font-size:11.5px;font-weight:700">${pct}%</span>`
          }
        </div>
      </div>
    `;
  }).join('');

  container.innerHTML = `
    <div class="medals-summary-bar">
      <div>
        <div class="card-title" style="font-size:17px">🏅 Midalji ta’ Malta — Lifetime Achievements</div>
        <div class="card-desc">Complete combat, exploration, weather, cooking & gamble milestones across your commutes.</div>
      </div>
      <div class="medals-counter-pill">${unlockedCount} / ${ACHIEVEMENTS.length} Unlocked • ${claimedCount} Claimed</div>
    </div>
    <div class="medals-grid">${cardsHtml}</div>
  `;

  container.querySelectorAll('[data-claim-medal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = (btn as HTMLElement).dataset.claimMedal;
      if (!id) return;
      engine.claimAchievement(id);
    });
  });

  hydrateDetailedModelImages(container);
}

export function renderOzSofraModal(
  uiRoot: HTMLDivElement,
  dealsTaken: OzSofraDealId[],
  onPick: (id: OzSofraDealId) => void,
  onSkip: () => void
): void {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay ui-interactive';

  const cards = OZ_SOFRA_DEALS.map((deal) => {
    const taken = dealsTaken.includes(deal.id);
    return `
      <div class="select-card oz-deal-card ${taken ? 'is-taken' : ''}" data-oz-deal="${deal.id}">
        <div class="card-title-row">
          <div style="display:flex;align-items:center;gap:8px">
            <img class="shop-icon-img detailed-only-thumb" style="width:42px;height:42px" data-model-key="${deal.id}" alt="" />
            <span style="font-size:24px">${deal.icon}</span>
            <div>
              <div class="card-title">${esc(deal.name)}</div>
              <div class="card-sub">${esc(deal.tagline)}</div>
            </div>
          </div>
          <span class="card-tag">${taken ? 'EATEN' : 'PACT'}</span>
        </div>
        <div class="oz-buff-line">▲ ${esc(deal.boonDesc)}</div>
        <div class="oz-curse-line">▼ ${esc(deal.curseDesc)}</div>
        <button class="${taken ? 'btn-secondary' : 'btn-gold'}" data-oz-pick="${deal.id}" ${taken ? 'disabled' : ''}>
          ${taken ? 'Already Devoured' : 'Accept Kebab Pact'}
        </button>
      </div>
    `;
  }).join('');

  modal.innerHTML = `
    <div class="modal-box oz-modal-box">
      <div class="modal-header">
        <div class="modal-title">🥙 OZ SOFRA • TURKISH KEBAB PACT</div>
        <div class="modal-sub">Boss! Take a spicy mid-run kebab deal for huge power — every blessing comes with a street curse!</div>
      </div>
      <div class="oz-sofra-grid">${cards}</div>
      <div class="modal-footer" style="margin-top:14px">
        <button class="btn-secondary" id="btn-oz-skip">No Thanks, Keep Walking <span class="key-badge">Esc</span></button>
      </div>
    </div>
  `;
  uiRoot.appendChild(modal);
  hydrateDetailedModelImages(modal);

  modal.querySelectorAll('[data-oz-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = (btn as HTMLElement).dataset.ozPick as OzSofraDealId | undefined;
      if (id) onPick(id);
    });
  });
  modal.querySelector('#btn-oz-skip')?.addEventListener('click', onSkip);
}

export function renderBossChestModal(
  uiRoot: HTMLDivElement,
  rewards: BossChestReward[],
  onClose: () => void
): void {
  const tierTitle =
    rewards.length >= 5
      ? '🎆 JACKPOT KAXXA — 5 REWARDS!'
      : rewards.length >= 3
        ? '✨ SUPER CHEST — 3 REWARDS!'
        : '🎁 BOSS CHEST OPENED!';

  const cardsHtml = rewards
    .map((r, idx) => {
      const rarityMeta = RARITY_TIERS[r.rarity] ?? RARITY_TIERS.common;
      const isImg = r.icon.startsWith('./') || r.icon.startsWith('/') || r.icon.includes('.');
      const iconHtml = isImg
        ? `<img class="shop-icon-img" style="width:46px;height:46px" src="${esc(r.icon)}" alt="${esc(r.title)}" />`
        : `<span style="font-size:34px;line-height:1">${esc(r.icon)}</span>`;
      return `
        <div class="boss-chest-card" style="--chest-delay:${idx * 110}ms;border-color:${rarityMeta.color}">
          <div class="boss-chest-rarity" style="color:${rarityMeta.color}">${esc(rarityMeta.label)}</div>
          <div class="boss-chest-icon-wrap">${iconHtml}</div>
          <div class="card-title" style="font-size:14px">${esc(r.title)}</div>
          <div class="card-desc" style="font-size:11.5px">${esc(r.subtitle)}</div>
        </div>
      `;
    })
    .join('');

  const modal = document.createElement('div');
  modal.className = 'modal-overlay ui-interactive';
  modal.innerHTML = `
    <div class="modal-box boss-chest-modal-box">
      <div class="modal-header">
        <div class="modal-title">${tierTitle}</div>
        <div class="modal-sub">Luck rolled ${rewards.length} reward${rewards.length > 1 ? 's' : ''} from the boss treasure chest!</div>
      </div>
      <div class="boss-chest-grid count-${rewards.length}">${cardsHtml}</div>
      <div class="modal-footer" style="margin-top:16px">
        <button class="btn-gold" id="btn-boss-chest-collect">Collect All & Continue <span class="key-badge">Enter</span></button>
      </div>
    </div>
  `;
  uiRoot.appendChild(modal);
  hydrateDetailedModelImages(modal);

  modal.querySelector('#btn-boss-chest-collect')?.addEventListener('click', onClose);
}

export interface RunSummaryCardExportData {
  victory: boolean;
  mapId: MapId;
  difficultyId: DifficultyId;
  classId: ClassId;
  nightMode: boolean;
  isDaily: boolean;
  score: number;
  kills: number;
  bossKills: number;
  durationSec: number;
  stipendjuEarned: number;
  avgDps: number;
  damageDealt: number;
  damageTaken: number;
  mutators: MutatorId[];
  seed: string;
  playerName: string;
}

export function exportRunVictoryCardPng(data: RunSummaryCardExportData): void {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 675;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Mediterranean night/sunlit parchment backdrop
  const grad = ctx.createLinearGradient(0, 0, 1200, 675);
  grad.addColorStop(0, data.victory ? '#10283d' : '#2b141a');
  grad.addColorStop(0.55, '#19354f');
  grad.addColorStop(1, '#262b35');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1200, 675);

  // Subtle Maltese cross & border frame
  ctx.strokeStyle = '#DFAF39';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, 1152, 627);
  ctx.strokeStyle = 'rgba(229, 198, 155, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, 1128, 603);

  // Top Header
  ctx.fillStyle = data.victory ? '#DFAF39' : '#D94F45';
  ctx.font = '900 48px Georgia, serif';
  ctx.fillText(
    data.victory ? 'GĦANDEK EWRO? — BUS BOARDED!' : 'GĦANDEK EWRO? — RUN ENDED',
    64,
    98
  );

  const mapName = MAP_CONFIGS[data.mapId]?.name ?? data.mapId;
  const diffName = DIFFICULTIES[data.difficultyId]?.name ?? data.difficultyId;
  const clsName = STUDENT_CLASSES[data.classId]?.name ?? data.classId;
  const modeBits = [
    mapName,
    diffName,
    clsName,
    data.nightMode ? 'Night Mode' : 'Daytime',
    data.isDaily ? 'Daily Challenge' : null,
  ]
    .filter(Boolean)
    .join('  •  ');
  ctx.fillStyle = '#E5C69B';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText(modeBits, 64, 140);

  // Player Name + Seed pill
  ctx.fillStyle = '#8ecdf2';
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText(`Commuter: ${data.playerName}    •    Seed: ${data.seed}`, 64, 174);

  // 6 KPI tiles
  const mins = Math.floor(data.durationSec / 60);
  const secs = String(data.durationSec % 60).padStart(2, '0');
  const kpis = [
    { label: 'FINAL SCORE', value: data.score.toLocaleString('en-US'), color: '#F4E9D4' },
    { label: 'STIPENDJU EARNED', value: `+${data.stipendjuEarned} 🎓`, color: '#DFAF39' },
    { label: 'TIME SURVIVED', value: `${mins}:${secs}`, color: '#5db8e6' },
    { label: 'BEGGARS DEFEATED', value: `${data.kills.toLocaleString('en-US')} (${data.bossKills} Boss)`, color: '#4af29d' },
    { label: 'DAMAGE DEALT / DPS', value: `${Math.round(data.damageDealt).toLocaleString()} (${data.avgDps.toFixed(1)}/s)`, color: '#ff9f43' },
    { label: 'DAMAGE TAKEN', value: Math.round(data.damageTaken).toLocaleString('en-US'), color: '#D94F45' },
  ];

  kpis.forEach((k, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const x = 64 + col * 364;
    const y = 212 + row * 140;
    ctx.fillStyle = 'rgba(13, 27, 42, 0.85)';
    ctx.fillRect(x, y, 344, 118);
    ctx.strokeStyle = 'rgba(229, 198, 155, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, 344, 118);

    ctx.fillStyle = '#a5bfd6';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText(k.label, x + 20, y + 34);

    ctx.fillStyle = k.color;
    ctx.font = '900 30px Georgia, serif';
    ctx.fillText(k.value, x + 20, y + 84);
  });

  // Active Mutators strip
  const mutNames =
    data.mutators.length > 0
      ? data.mutators.map((m) => RUN_MUTATORS[m]?.name ?? m).join('  |  ')
      : 'None (Standard Commute)';
  ctx.fillStyle = 'rgba(50, 102, 90, 0.35)';
  ctx.fillRect(64, 504, 1072, 62);
  ctx.strokeStyle = '#32665A';
  ctx.strokeRect(64, 504, 1072, 62);
  ctx.fillStyle = '#F4E9D4';
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText(`Xirokk Mutators: ${mutNames}`, 84, 542);

  // Footer
  ctx.fillStyle = '#DFAF39';
  ctx.font = '800 20px Georgia, serif';
  ctx.fillText('MEDITERRANEAN MAYHEM EDITION', 64, 616);
  ctx.fillStyle = '#b6c7d9';
  ctx.textAlign = 'right';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText('https://ghandekewro.xyz', 1136, 616);

  const link = document.createElement('a');
  link.download = `ghandek-ewro-${data.mapId}-${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export function renderTmCheckpointModal(
  uiRoot: HTMLDivElement,
  dealsTaken: CursedDealId[],
  onPick: (id: CursedDealId) => void,
  onSkip: () => void
): void {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay ui-interactive';

  const cards = CURSED_DEALS.map((deal) => {
    const taken = dealsTaken.includes(deal.id);
    return `
      <div class="select-card oz-deal-card ${taken ? 'is-taken' : ''}" data-tm-deal="${deal.id}">
        <div class="card-title-row">
          <div style="display:flex;align-items:center;gap:8px">
            <img class="shop-icon-img detailed-only-thumb" style="width:42px;height:42px" data-model-key="${deal.id}" alt="" />
            <span style="font-size:24px">${deal.icon}</span>
            <div>
              <div class="card-title">${esc(deal.name)}</div>
              <div class="card-sub">${esc(deal.tagline)}</div>
            </div>
          </div>
          <span class="card-tag">${taken ? 'SIGNED' : 'CURSE'}</span>
        </div>
        <div class="oz-buff-line">▲ ${esc(deal.boonDesc)}</div>
        <div class="oz-curse-line">▼ ${esc(deal.curseDesc)}</div>
        <button class="${taken ? 'btn-secondary' : 'btn-gold'}" data-tm-pick="${deal.id}" ${taken ? 'disabled' : ''}>
          ${taken ? 'Already Signed' : 'Accept Cursed Deal'}
        </button>
      </div>
    `;
  }).join('');

  modal.innerHTML = `
    <div class="modal-box oz-modal-box" style="border-color:#317c9c">
      <div class="modal-header">
        <div class="modal-title">🚧 TM CONTRABAND CHECKPOINT</div>
        <div class="modal-sub">Transport Malta inspectors offer illicit roadside mods — huge upsides with permanent penalties!</div>
      </div>
      <div class="oz-sofra-grid">${cards}</div>
      <div class="modal-footer" style="margin-top:14px">
        <button class="btn-secondary" id="btn-tm-skip">Keep Driving <span class="key-badge">Esc</span></button>
      </div>
    </div>
  `;
  uiRoot.appendChild(modal);
  hydrateDetailedModelImages(modal);

  modal.querySelectorAll('[data-tm-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = (btn as HTMLElement).dataset.tmPick as CursedDealId | undefined;
      if (id) onPick(id);
    });
  });
  modal.querySelector('#btn-tm-skip')?.addEventListener('click', onSkip);
  hydrateDetailedModelImages(modal);
}

export function renderEndlessEscalationModal(
  uiRoot: HTMLDivElement,
  choices: EndlessEscalationId[],
  onPick: (id: EndlessEscalationId) => void
): void {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay ui-interactive';
  const defs = choices
    .map((cid) => ENDLESS_ESCALATIONS.find((e) => e.id === cid))
    .filter((d): d is NonNullable<typeof d> => Boolean(d));

  const cards = defs
    .map(
      (escItem) => `
      <div class="select-card oz-deal-card" data-esc-deal="${escItem.id}">
        <div class="card-title-row">
          <div style="display:flex;align-items:center;gap:8px">
            <span style="font-size:26px">${escItem.icon}</span>
            <div>
              <div class="card-title">${esc(escItem.name)}</div>
              <div class="card-sub">${esc(escItem.boonDesc)}</div>
            </div>
          </div>
          <span class="card-tag" style="color:#ffd94a">FESTA DRAFT</span>
        </div>
        <div class="oz-buff-line">▲ ${esc(escItem.boonDesc)}</div>
        <div class="oz-curse-line">▼ ${esc(escItem.riskDesc)}</div>
        <button class="btn-gold" data-esc-pick="${escItem.id}">Accept Escalation</button>
      </div>
    `
    )
    .join('');

  modal.innerHTML = `
    <div class="modal-box oz-modal-box" style="border-color:#d94f45">
      <div class="modal-header">
        <div class="modal-title">🔥 ENDLESS FESTA ESCALATION</div>
        <div class="modal-sub">Every 3 minutes of Endless mayhem demands a volatile pact. Choose how Malta escalates!</div>
      </div>
      <div class="oz-sofra-grid">${cards}</div>
    </div>
  `;
  uiRoot.appendChild(modal);
  hydrateDetailedModelImages(modal);

  modal.querySelectorAll('[data-esc-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = (btn as HTMLElement).dataset.escPick as EndlessEscalationId | undefined;
      if (id) onPick(id);
    });
  });
}

export function renderFlowerSellerModal(
  uiRoot: HTMLDivElement,
  costEuros: number,
  currentEuros: number,
  onBuy: () => void,
  onDecline: () => void
): void {
  const canAfford = currentEuros >= costEuros;
  const modal = document.createElement('div');
  modal.className = 'modal-overlay ui-interactive';
  modal.innerHTML = `
    <div class="modal-box oz-modal-box" style="max-width:560px;border-color:#e63956">
      <div class="modal-header">
        <div class="modal-title">🌹 OLD MAN WITH ROSES • CO-OP</div>
        <div class="modal-sub">“Rose for your lady, boss? Make your whole crew happy — special Paceville price!”</div>
      </div>
      <div class="select-card oz-deal-card" style="cursor:default;margin-top:6px">
        <div class="card-title-row">
          <div style="display:flex;align-items:center;gap:10px">
            <span style="font-size:30px">🌹</span>
            <div>
              <div class="card-title">Buy a Red Rose for the Party</div>
              <div class="card-sub">Your Shared Wallet: €${currentEuros} • Price: €${costEuros} (75% of €)</div>
            </div>
          </div>
          <span class="card-tag" style="color:#ffd94a">PARTY BUFF</span>
        </div>
        <div class="oz-buff-line">▲ Full Party Heal & Revive • +40% DMG • +25% Attack Speed • +20% Move Speed • +20% Crit • +35% Crit DMG • +25% Luck</div>
        <div class="oz-curse-line">▼ Costs €${costEuros} from Party Wallet & +15% Incoming Damage Taken</div>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:8px">
          <button class="${canAfford ? 'btn-gold' : 'btn-secondary'}" id="btn-flower-buy" ${canAfford ? '' : 'disabled'}>
            ${canAfford ? `Buy Rose (€${costEuros})` : `Need €${costEuros} (Have €${currentEuros})`}
          </button>
          <button class="btn-secondary" id="btn-flower-skip">No Thanks, Boss <span class="key-badge">Esc</span></button>
        </div>
      </div>
    </div>
  `;
  uiRoot.appendChild(modal);
  hydrateDetailedModelImages(modal);

  modal.querySelector('#btn-flower-buy')?.addEventListener('click', onBuy);
  modal.querySelector('#btn-flower-skip')?.addEventListener('click', onDecline);
}
