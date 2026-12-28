import { describe, expect, it } from 'vitest';
import { createSeedDatabase } from '../../data/seedDatabase';
import type { HeroDef, TalentDef } from '../../types/game';
import {
  applyAdventureReward,
  compileAdventureBattleConfig,
  createAdventureRun,
  equipStashItemToMember,
  generateAdventureRewards,
  generateEncounterForWave,
  getEncounterTier,
  recordAdventureBattleOutcome,
  rerollAdventureRewards,
  swapAdventurePartyItem,
  unequipMemberItemToStash,
} from '../adventure';
import { createBattleState } from '../battleEngine';

describe('Roguelike Endless Adventure Mode', () => {
  it('escalates encounter tiers, enemy talent budgets, and gear across waves (Elite every 5, Boss every 20)', () => {
    const db = createSeedDatabase();
    expect(getEncounterTier(1)).toBe('standard');
    expect(getEncounterTier(5)).toBe('elite');
    expect(getEncounterTier(10)).toBe('elite');
    expect(getEncounterTier(15)).toBe('elite');
    expect(getEncounterTier(20)).toBe('boss');
    expect(getEncounterTier(25)).toBe('elite');
    expect(getEncounterTier(40)).toBe('boss');

    const w1 = generateEncounterForWave(1, 3, db, 100);
    const w5 = generateEncounterForWave(5, 3, db, 100);
    const w20 = generateEncounterForWave(20, 3, db, 100);

    expect(w1.tier).toBe('standard');
    expect(w1.enemyHeroIds.length).toBe(2); // softened Wave 1 for 3-hero squads
    expect(w5.tier).toBe('elite');
    expect(w20.tier).toBe('boss');
    expect(w20.enemyHeroIds.length).toBeGreaterThanOrEqual(3);

    const w1Ranks = w1.enemyTalents.flat().reduce((s, a) => s + a.rank, 0);
    const w20Ranks = w20.enemyTalents.flat().reduce((s, a) => s + a.rank, 0);
    expect(w20Ranks).toBeGreaterThan(w1Ranks);
    expect(w20.enemyItems.flat().length).toBeGreaterThan(w1.enemyItems.flat().length);
  });

  it('never drafts locked prerequisite talents or mutually blocked choice talents', () => {
    const db = createSeedDatabase();
    const heroOnly: HeroDef = {
      ...db.heroes[3],
      id: 'hero_adv_lock_test',
      name: 'LockTester',
      tags: [],
      talentIds: [],
    };
    const talA: TalentDef = {
      id: 'adv_tal_a',
      name: 'Path A',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      heroIds: ['hero_adv_lock_test'],
      isUniversal: false,
      tier: 'common',
      maxRank: 5,
      patches: [],
    };
    const talB: TalentDef = {
      id: 'adv_tal_b',
      name: 'Path B (Blocked by A)',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      heroIds: ['hero_adv_lock_test'],
      isUniversal: false,
      blockedTalentIds: ['adv_tal_a'],
      tier: 'common',
      maxRank: 5,
      patches: [],
    };
    const talC: TalentDef = {
      id: 'adv_tal_c',
      name: 'Tier 2 Mastery (Requires A)',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      heroIds: ['hero_adv_lock_test'],
      isUniversal: false,
      requiredTalents: [{ talentId: 'adv_tal_a', minRank: 1 }],
      tier: 'rare',
      maxRank: 3,
      patches: [],
    };
    db.heroes = [heroOnly];
    db.talents = [talA, talB, talC];

    let run = createAdventureRun(['hero_adv_lock_test'], 1, db, 777);
    run.party[0].talents = [{ talentId: 'adv_tal_a', rank: 1 }];

    // Draw rewards across 10 seed offsets: Path B MUST NEVER be offered, while Path A and Mastery C can be
    for (let offset = 0; offset < 10; offset++) {
      const drawn = generateAdventureRewards(run, db, offset);
      expect(drawn.length).toBe(3);
      const talentIds = drawn.filter((r) => r.kind === 'talent').map((r) => r.talentId);
      expect(talentIds).not.toContain('adv_tal_b');
    }

    // Before picking A, Mastery C must never appear
    run.party[0].talents = [];
    for (let offset = 0; offset < 10; offset++) {
      const drawn = generateAdventureRewards(run, db, offset);
      const talentIds = drawn.filter((r) => r.kind === 'talent').map((r) => r.talentId);
      expect(talentIds).not.toContain('adv_tal_c');
    }
  });

  it('runs full roguelike progression loop: victory -> reroll -> claim -> stash/swap -> recharged battles -> defeat', () => {
    const db = createSeedDatabase();
    // Give Illidan 1 slot so swapping when full exercises 1-for-1 item swap cleanly
    db.heroes = db.heroes.map((h) => (h.id === 'hero_illidan' ? { ...h, itemSlots: 1 } : h));
    let run = createAdventureRun(['hero_abathur', 'hero_illidan'], 3, db, 4242);
    expect(run.wave).toBe(1);
    expect(run.phase).toBe('camp');
    expect(run.party.length).toBe(2);

    // Equip an item onto stash -> equip onto Abathur -> swap with Illidan -> unequip
    run.stashItemIds.push('item_aegis_charm', 'item_swift_greaves');
    const eqRes = equipStashItemToMember(run, 0, 0, db);
    expect(eqRes.error).toBeUndefined();
    run = eqRes.nextRun;
    expect(run.party[0].itemIds).toEqual(['item_aegis_charm']);

    // Equip Greaves onto Illidan, then swap with Abathur's Aegis
    run = equipStashItemToMember(run, 0, 1, db).nextRun;
    const swapRes = swapAdventurePartyItem(run, 0, 0, 1, db);
    expect(swapRes.swappedWithName).toBe('Swiftstride Greaves');
    run = swapRes.nextRun;
    expect(run.party[0].itemIds).toEqual(['item_swift_greaves']);
    expect(run.party[1].itemIds).toEqual(['item_aegis_charm']);

    // Unequip Abathur's Greaves back to stash
    run = unequipMemberItemToStash(run, 0, 0);
    expect(run.party[0].itemIds).toEqual([]);
    expect(run.stashItemIds).toEqual(['item_swift_greaves']);

    // Victory on Wave 1 -> 3-card reward phase
    run = recordAdventureBattleOutcome(run, 'victory', 4, db);
    expect(run.phase).toBe('reward');
    expect(run.victories).toBe(1);
    expect(run.pendingRewards.length).toBe(3);

    // Reroll rewards
    const beforeRerolls = run.rerollsRemaining;
    run = rerollAdventureRewards(run, db);
    expect(run.rerollsRemaining).toBe(beforeRerolls - 1);
    expect(run.pendingRewards.length).toBe(3);

    // Claim a reward -> advances to Wave 2 camp
    run = applyAdventureReward(run, run.pendingRewards[0].id, db);
    expect(run.wave).toBe(2);
    expect(run.phase).toBe('camp');
    expect(run.history[0].rewardSummary).toBeTruthy();

    // Compile Wave 2 battle config -> Illidan's Aegis Talisman starts battle freshly charged (1/1)
    const cfg = compileAdventureBattleConfig(run, db);
    const { state } = createBattleState(cfg.allyHeroIds, cfg.enemyHeroIds, cfg.matchDb, cfg.seed, {
      allyItems: cfg.allyItems,
      enemyItems: cfg.enemyItems,
    });
    const allyIlli = state.livingIds
      .map((id) => state.characters[id])
      .find((c) => c.team === 'allies' && c.name.includes('Illidan'))!;
    expect(allyIlli.items.some((it) => it.defId === 'item_aegis_charm' && it.usesRemaining === 1)).toBe(true);

    // Defeat transitions cleanly to gameover
    run = recordAdventureBattleOutcome(run, 'defeat', 7, db);
    expect(run.phase).toBe('gameover');
    expect(run.pendingRewards.length).toBe(0);
    expect(run.history[run.history.length - 1].outcome).toBe('defeat');
  });
});
