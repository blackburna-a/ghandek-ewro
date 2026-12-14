import type { AchievementDef, BossChestReward, ClassId, SaveData } from '../types';
import {
  ACHIEVEMENTS,
  MASTERY_MAX_LEVEL,
  getMasteryLevel,
} from '../data/roguelike';
import { GEAR_CATALOG, INGREDIENTS, SCRATCH_TICKETS } from '../data/items';
import { addInventoryItem, grantGear } from './EconomySystem';
import { createRolledScratchCard } from './GambleSystem';
import type { RunState } from './RunState';

export function getClassMasteryEntry(save: SaveData, classId: ClassId) {
  const existing = save.classMastery?.[classId];
  const xp = existing?.xp ?? 0;
  const level = getMasteryLevel(xp);
  return {
    xp,
    level,
    useAltSpecial: level >= 5 && Boolean(existing?.useAltSpecial),
  };
}

export function awardClassMasteryXp(
  save: SaveData,
  classId: ClassId,
  gainedXp: number
): { prevLevel: number; nextLevel: number; xpAdded: number } {
  const cur = getClassMasteryEntry(save, classId);
  const prevLevel = cur.level;
  const add = Math.max(0, Math.round(gainedXp));
  const nextXp = cur.xp + add;
  const nextLevel = Math.min(MASTERY_MAX_LEVEL, getMasteryLevel(nextXp));
  if (!save.classMastery) save.classMastery = {};
  save.classMastery[classId] = {
    xp: nextXp,
    level: nextLevel,
    useAltSpecial: nextLevel >= 5 ? cur.useAltSpecial : false,
  };
  return { prevLevel, nextLevel, xpAdded: add };
}

export function evaluateAchievements(save: SaveData): AchievementDef[] {
  const unlockedSet = new Set(save.unlockedAchievements ?? []);
  const newlyUnlocked: AchievementDef[] = [];
  for (const ach of ACHIEVEMENTS) {
    if (unlockedSet.has(ach.id)) continue;
    if (ach.getProgress(save) >= ach.target) {
      unlockedSet.add(ach.id);
      newlyUnlocked.push(ach);
    }
  }
  save.unlockedAchievements = Array.from(unlockedSet);
  return newlyUnlocked;
}

export function claimAchievementReward(
  save: SaveData,
  achievementId: string
): { ok: boolean; stipendju: number; gearName?: string } {
  const ach = ACHIEVEMENTS.find((a) => a.id === achievementId);
  if (!ach) return { ok: false, stipendju: 0 };
  if (!Array.isArray(save.unlockedAchievements)) save.unlockedAchievements = [];
  if (!Array.isArray(save.claimedAchievements)) save.claimedAchievements = [];

  const unlocked = save.unlockedAchievements.includes(ach.id) || ach.getProgress(save) >= ach.target;
  if (!unlocked) return { ok: false, stipendju: 0 };
  if (save.claimedAchievements.includes(ach.id)) return { ok: false, stipendju: 0 };

  if (!save.unlockedAchievements.includes(ach.id)) {
    save.unlockedAchievements.push(ach.id);
  }
  save.claimedAchievements.push(ach.id);
  save.stipendju += ach.stipendjuReward;
  save.lifetimeStats.totalStipendjuEarned += ach.stipendjuReward;
  let gearName: string | undefined;
  if (ach.gearRewardId && GEAR_CATALOG[ach.gearRewardId]) {
    const res = grantGear(save, ach.gearRewardId);
    if (res === 'granted') {
      gearName = GEAR_CATALOG[ach.gearRewardId].name;
    }
  }
  return { ok: true, stipendju: ach.stipendjuReward, gearName };
}

export function rollBossChestRewards(run: RunState, save: SaveData): BossChestReward[] {
  const luckScore = Math.max(0, run.stats.luck + (run.stats.rarityMod - 1) * 0.5);
  const jackpotRoll = run.rng.next();
  const count =
    jackpotRoll < Math.min(0.28, 0.06 + luckScore * 0.14)
      ? 5
      : jackpotRoll < Math.min(0.65, 0.28 + luckScore * 0.22)
        ? 3
        : 1;

  const rewards: BossChestReward[] = [];
  let upgradePicks = 0;

  for (let i = 0; i < count; i++) {
    if (upgradePicks < 3) {
      const usableUpgrades = run
        .buildLevelUpChoices(3)
        .filter((c) => c.kind === 'weapon' || c.kind === 'relic' || c.kind === 'evolution');
      const upg = usableUpgrades[0];
      if (upg) {
        upgradePicks += 1;
        run.applyUpgradeOption(upg);
        rewards.push({
          kind: upg.kind === 'relic' ? 'relic' : 'weapon',
          title: upg.title,
          subtitle: `${upg.subtitle} (${upg.rarityLabel ?? upg.rarity})`,
          icon: upg.icon,
          rarity: upg.rarity,
        });
        continue;
      }
    }

    const roll = run.rng.next();
    if (roll < 0.34) {
      const ticketIds = Object.keys(SCRATCH_TICKETS);
      const tid =
        luckScore > 0.4 && ticketIds.length > 2
          ? ticketIds[Math.min(ticketIds.length - 1, Math.floor(run.rng.next() * ticketIds.length))]
          : ticketIds[0];
      const card = createRolledScratchCard(save, tid, 0);
      if (card) {
        const tDef = SCRATCH_TICKETS[tid];
        const cardRarity = tDef?.rarity === 'epic' ? 'legendary' : (tDef?.rarity ?? 'rare');
        rewards.push({
          kind: 'scratch_card',
          title: tDef?.name ?? 'Scratch Ticket',
          subtitle: 'Added to Gamble Inventory!',
          icon: tDef?.icon ?? './icons/scratch_card.png',
          rarity: cardRarity,
        });
      } else {
        const bonusStip = Math.round(25 + luckScore * 15);
        save.stipendju += bonusStip;
        save.lifetimeStats.totalStipendjuEarned += bonusStip;
        rewards.push({
          kind: 'stipendju',
          title: `+${bonusStip} 🎓 Stipendju`,
          subtitle: 'Ticket Pouch Full — Banked Directly',
          icon: './icons/euro_note.jpg',
          rarity: 'rare',
          amount: bonusStip,
        });
      }
    } else if (roll < 0.68) {
      const ingList = Object.values(INGREDIENTS);
      const ing = ingList[Math.floor(run.rng.next() * ingList.length)];
      const qual = run.rng.chance(0.4 + luckScore * 0.2) ? 'artisan' : 'fresh';
      if (ing) {
        addInventoryItem(save, ing.id, 2, qual);
        rewards.push({
          kind: 'ingredient',
          title: `2× ${ing.name}`,
          subtitle: `${qual === 'artisan' ? 'Artisan' : 'Fresh'} Pantry Ingredient`,
          icon: ing.icon,
          rarity: qual === 'artisan' ? 'legendary' : 'rare',
          amount: 2,
        });
      }
    } else if (roll < 0.86) {
      const bonusEuros = Math.round(18 + luckScore * 14);
      run.euros += bonusEuros;
      run.eurosCollectedTotal += bonusEuros;
      rewards.push({
        kind: 'euros',
        title: `+€${bonusEuros} Cash Bag`,
        subtitle: 'Immediate In-Run Wallet',
        icon: './icons/euro_note.jpg',
        rarity: 'uncommon',
        amount: bonusEuros,
      });
    } else {
      const bonusStip = Math.round(28 + luckScore * 20);
      save.stipendju += bonusStip;
      save.lifetimeStats.totalStipendjuEarned += bonusStip;
      rewards.push({
        kind: 'stipendju',
        title: `+${bonusStip} 🎓 Stipendju`,
        subtitle: 'Saved Directly to Bank',
        icon: './icons/euro_note.jpg',
        rarity: 'rare',
        amount: bonusStip,
      });
    }
  }

  return rewards;
}
