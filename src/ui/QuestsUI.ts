import type { QuestCadence } from '../types';
import { ITEM_RARITY_META } from '../data/artDirection';
import {
  claimQuestMilestone,
  claimQuestReward,
  ensureQuestPeriodsUpToDate,
  getActiveQuests,
  getPeriodCountdownLabel,
  getQuestMilestones,
  type ActiveQuestView,
} from '../game/QuestSystem';
import type { GameEngine } from '../game/GameEngine';
import { showGamblingWinCelebrate } from './ShopGambleUI';

let questFeedback: { text: string; isError: boolean } | null = null;

function esc(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function fmtNum(n: number): string {
  return n >= 1000 ? n.toLocaleString('en-US') : String(n);
}

export function resetQuestsUiState(): void {
  questFeedback = null;
}

export function renderQuestsTab(container: HTMLDivElement, engine: GameEngine): void {
  const save = engine.saveData;
  const rotated = ensureQuestPeriodsUpToDate(save);
  if (rotated) {
    engine.notifySaveMutated(true);
  }

  const active = getActiveQuests(save);
  const milestones = getQuestMilestones(save);
  const completedCount = save.quests.totalCompleted;
  const maxThreshold = milestones[milestones.length - 1]?.threshold ?? 45;
  const trackPct = Math.min(100, Math.round((completedCount / maxThreshold) * 100));

  const milestoneHtml = milestones
    .map((m) => {
      const rarity = m.gear ? ITEM_RARITY_META[m.gear.rarity] : ITEM_RARITY_META.rare;
      const borderCol = m.readyToClaim
        ? '#ffd94a'
        : m.claimed
          ? '#4cc9a7'
          : 'rgba(255,255,255,0.16)';
      const bgStyle = m.readyToClaim
        ? 'linear-gradient(155deg, rgba(223,175,57,0.22), rgba(20,38,60,0.94))'
        : m.claimed
          ? 'linear-gradient(155deg, rgba(50,102,90,0.25), rgba(15,31,49,0.92))'
          : 'rgba(13,27,44,0.86)';

      return `
        <div class="select-card" style="cursor:default;border-color:${borderCol};background:${bgStyle};display:flex;flex-direction:column;justify-content:space-between;gap:8px">
          <div style="display:flex;align-items:center;gap:9px">
            ${
              m.gear
                ? `<img class="shop-icon-img" src="${esc(m.gear.icon)}" alt="${esc(m.gear.name)}" style="border-color:${esc(rarity.borderColor)}" />`
                : ''
            }
            <div style="min-width:0;flex:1">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                <span class="card-tag" style="color:${m.unlocked ? '#ffd94a' : '#b6c7d9'}">${m.threshold} Faċendi</span>
                <span style="font-size:10.5px;font-weight:800;color:${esc(rarity.color)}">${esc(rarity.label)}</span>
              </div>
              <div class="card-title" style="font-size:13.5px;margin-top:3px">${esc(m.gear?.name ?? m.title)}</div>
            </div>
          </div>
          <div class="card-desc" style="font-size:11.5px">${esc(m.gear?.description ?? m.description)}</div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-top:auto">
            <span class="stat-chip">+${m.bonusStipendju} 🎓 Bonus</span>
            ${
              m.claimed
                ? '<span style="font-size:11.5px;font-weight:800;color:#4cc9a7">✓ Claimed</span>'
                : m.readyToClaim
                  ? `<button class="btn-gold" data-claim-milestone="${m.threshold}" style="padding:6px 12px;font-size:12px">Claim Cosmetic!</button>`
                  : `<span style="font-size:11px;color:#b6c7d9">${Math.min(completedCount, m.threshold)}/${m.threshold}</span>`
            }
          </div>
        </div>
      `;
    })
    .join('');

  const renderCadenceSection = (
    cadence: QuestCadence,
    title: string,
    subtitle: string,
    accentHex: string,
    quests: ActiveQuestView[]
  ): string => {
    const countdown = getPeriodCountdownLabel(cadence);
    const rowsHtml = quests
      .map((q) => {
        const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100));
        return `
          <div class="select-card" style="cursor:default;border-color:${q.readyToClaim ? '#ffd94a' : q.claimed ? '#4cc9a7' : 'rgba(255,255,255,0.16)'};display:flex;flex-direction:column;justify-content:space-between;gap:8px">
            <div>
              <div class="card-title-row">
                <span class="card-title" style="font-size:14px">${esc(q.title)}</span>
                <span class="card-tag" style="color:${accentHex};border-color:${accentHex}55">+${q.rewardStipendju} 🎓</span>
              </div>
              <div class="card-sub" style="font-size:11px">${esc(q.malteseTitle)}</div>
              <div class="card-desc" style="font-size:12px;margin-top:4px">${esc(q.description)}</div>
            </div>
            <div>
              <div style="display:flex;justify-content:space-between;font-size:11px;font-weight:700;color:#d8e6f2;margin-bottom:4px">
                <span>Progress: ${fmtNum(q.progress)} / ${fmtNum(q.target)}</span>
                <span>${pct}%</span>
              </div>
              <div class="progress-track" style="height:8px;margin-bottom:8px">
                <div class="progress-fill-xp" style="width:${pct}%;background:${q.completed ? 'linear-gradient(90deg, #32665a, #4cc9a7)' : accentHex}"></div>
              </div>
              ${
                q.claimed
                  ? '<button class="btn-secondary" disabled style="width:100%;padding:6px 10px;font-size:12px">✓ Reward Claimed</button>'
                  : q.readyToClaim
                    ? `<button class="btn-gold" data-claim-quest="${q.id}" data-quest-cadence="${cadence}" style="width:100%;padding:7px 12px;font-size:12.5px">Claim +${q.rewardStipendju} 🎓 →</button>`
                    : `<button class="btn-secondary" disabled style="width:100%;padding:6px 10px;font-size:12px">In Progress</button>`
              }
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <div style="margin-bottom:18px">
        <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap;margin-bottom:8px">
          <div>
            <span class="section-label" style="margin-bottom:0;color:${accentHex}">${esc(title)}</span>
            <span style="font-size:11.5px;color:#b6c7d9;margin-left:8px">${esc(subtitle)}</span>
          </div>
          <span class="stat-chip">${esc(countdown)}</span>
        </div>
        <div class="grid-3">${rowsHtml}</div>
      </div>
    `;
  };

  container.innerHTML = `
    <div style="margin-bottom:16px">
      <div class="hud-panel" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px">
        <div style="flex:1;min-width:220px">
          <div style="font-size:16px;font-weight:900;color:#ffd94a">📋 Faċendi — Rotating Quests &amp; Cosmetic Milestones</div>
          <div style="font-size:12px;color:#d8e6f2;margin-top:2px">
            Complete rotating Daily, Weekly, and Monthly jobs for <strong>Stipendju</strong> payouts and unlock exclusive Maltese cosmetics.
          </div>
        </div>
        <div style="min-width:190px;text-align:right">
          <div style="font-size:12.5px;font-weight:800;color:#f4e9d4;margin-bottom:4px">
            Faċendi Completed: <span style="color:#ffd94a">${completedCount}</span> / ${maxThreshold}
          </div>
          <div class="progress-track" style="height:9px">
            <div class="progress-fill-xp" style="width:${trackPct}%;background:linear-gradient(90deg, #dfaf39, #4cc9a7)"></div>
          </div>
        </div>
      </div>

      ${
        questFeedback
          ? `<div style="margin-bottom:12px;padding:9px 14px;border-radius:10px;font-size:12.5px;font-weight:700;background:${questFeedback.isError ? 'rgba(217,79,69,0.2)' : 'rgba(50,102,90,0.32)'};border:1px solid ${questFeedback.isError ? '#d94f45' : '#4cc9a7'};color:#fff;">
              ${esc(questFeedback.text)}
            </div>`
          : ''
      }

      <div class="section-label" style="margin-bottom:8px">🏆 Cosmetic Milestone Rewards (Customise → Cosmetic Override)</div>
      <div class="grid-3" style="margin-bottom:18px">${milestoneHtml}</div>

      ${renderCadenceSection(
        'daily',
        '☀️ Daily Faċendi',
        'Quick commute tasks • Rotates every midnight',
        '#4cc9a7',
        active.daily
      )}
      ${renderCadenceSection(
        'weekly',
        '📅 Weekly Faċendi',
        'Medium Island challenges • Rotates every Monday',
        '#5db8e6',
        active.weekly
      )}
      ${renderCadenceSection(
        'monthly',
        '🔥 Monthly Faċendi (Hardest)',
        'Substantial high-payout challenges • Rotates on the 1st',
        '#ffd94a',
        active.monthly
      )}
    </div>
  `;

  container.querySelectorAll<HTMLButtonElement>('[data-claim-quest]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const qId = btn.dataset.claimQuest ?? '';
      const cadence = btn.dataset.questCadence as QuestCadence;
      const res = claimQuestReward(engine.saveData, cadence, qId);
      if (res.ok) {
        engine.sound.playLevelUp();
        questFeedback = {
          text: `Completed "${res.questTitle}"! Earned +${res.rewardStipendju} Stipendju.`,
          isError: false,
        };
        showGamblingWinCelebrate(`+${res.rewardStipendju} Stipendju`);
        engine.notifySaveMutated();
      } else {
        engine.sound.playMenuClick();
        questFeedback = { text: res.reason ?? 'Could not claim quest.', isError: true };
        engine.notifySaveMutated();
      }
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-claim-milestone]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const threshold = Number(btn.dataset.claimMilestone);
      const res = claimQuestMilestone(engine.saveData, threshold);
      if (res.ok) {
        engine.sound.playLevelUp();
        const label = res.gear
          ? `${res.gear.name} + ${res.bonusStipendju} Euro`
          : `+${res.bonusStipendju} Euro`;
        questFeedback = {
          text: `Milestone Unlocked (${threshold} Faċendi): ${label}! Equip in Customise → Cosmetic Override.`,
          isError: false,
        };
        showGamblingWinCelebrate(label);
        engine.notifySaveMutated();
      } else {
        engine.sound.playMenuClick();
        questFeedback = { text: res.reason ?? 'Could not claim milestone.', isError: true };
        engine.notifySaveMutated();
      }
    });
  });
}
