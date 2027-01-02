import { describe, expect, it } from 'vitest';
import { createSeedDatabase } from '../../data/seedDatabase';
import type { HeroDef, TalentDef } from '../../types/game';
import { buildAdventureEffectiveHero, createAdventureRun, generateAdventureRewards } from '../adventure';
import {
  DEFAULT_ADVENTURE_ROLL_RULES,
  computeAdventureDrawOdds,
  computeEffectiveLuck,
  getEncounterTierForRules,
  getRarityDistributionForLuck,
} from '../adventureRoll';

describe('Adventure Draw/Roll System (2:1 Ladder, Luck, 3-Stage Decks, 3-Layer Rigging)', () => {
  it('follows the exact 2:1 halving rarity ladder at L=0, flat 20% at L=1, and inverted odds at L>1', () => {
    const l0 = getRarityDistributionForLuck(0);
    expect(l0.common).toBeCloseTo(16 / 31, 8);
    expect(l0.uncommon).toBeCloseTo(8 / 31, 8);
    expect(l0.rare).toBeCloseTo(4 / 31, 8);
    expect(l0.epic).toBeCloseTo(2 / 31, 8);
    expect(l0.legendary).toBeCloseTo(1 / 31, 8);

    const l1 = getRarityDistributionForLuck(1);
    expect(l1.common).toBeCloseTo(0.2, 8);
    expect(l1.uncommon).toBeCloseTo(0.2, 8);
    expect(l1.rare).toBeCloseTo(0.2, 8);
    expect(l1.epic).toBeCloseTo(0.2, 8);
    expect(l1.legendary).toBeCloseTo(0.2, 8);

    const l15 = getRarityDistributionForLuck(1.5);
    expect(l15.legendary).toBeGreaterThan(l15.epic);
    expect(l15.epic).toBeGreaterThan(l15.rare);
    expect(l15.rare).toBeGreaterThan(l15.uncommon);
    expect(l15.uncommon).toBeGreaterThan(l15.common);
  });

  it('uses 5/20 default Elite/Boss cadence and supports custom cadence & luck rules', () => {
    expect(DEFAULT_ADVENTURE_ROLL_RULES.deckWeights).toEqual({
      talent: 50,
      item: 25,
      hero: 25,
    });
    expect(getEncounterTierForRules(1)).toBe('standard');
    expect(getEncounterTierForRules(5)).toBe('elite');
    expect(getEncounterTierForRules(10)).toBe('elite');
    expect(getEncounterTierForRules(15)).toBe('elite');
    expect(getEncounterTierForRules(20)).toBe('boss');
    expect(getEncounterTierForRules(25)).toBe('elite');
    expect(getEncounterTierForRules(40)).toBe('boss');

    expect(computeEffectiveLuck(1, 'standard')).toBeCloseTo(0, 6);
    expect(computeEffectiveLuck(5, 'elite')).toBeCloseTo(4 * 0.03 + 0.35, 6);
    expect(computeEffectiveLuck(20, 'boss')).toBeCloseTo(19 * 0.03 + 1.1, 6);

    // Custom rule override
    expect(getEncounterTierForRules(4, { eliteEveryNWaves: 4, bossEveryNWaves: 12 })).toBe('elite');
    expect(getEncounterTierForRules(12, { eliteEveryNWaves: 4, bossEveryNWaves: 12 })).toBe('boss');
  });

  it('splits decks 50/25/25, protects heroBound from Infinity bloat, and sums analytical odds to 1.0', () => {
    const db = createSeedDatabase();
    const run = createAdventureRun(['hero_squirtle'], 3, db, 1234);
    const report = computeAdventureDrawOdds(run, db);

    expect(report.deckProbabilities.talent).toBeCloseTo(0.5, 6);
    expect(report.deckProbabilities.item).toBeCloseTo(0.25, 6);
    expect(report.deckProbabilities.hero).toBeCloseTo(0.25, 6);

    const totalProb = report.entries.reduce((acc, e) => acc + e.singleSlotChance, 0);
    expect(totalProb).toBeCloseTo(1, 8);

    // Verify Infinity bloat resistance: adding 40 extra Common Infinity talents leaves heroBound total share intact!
    const beforeHeroBoundShare = report.entries
      .filter((e) => e.deck === 'talent' && e.subBucket === 'heroBound')
      .reduce((acc, e) => acc + e.singleSlotChance, 0);

    for (let i = 0; i < 40; i++) {
      db.talents!.push({
        id: `tal_bloat_inf_${i}`,
        name: `Bloat Inf ${i}`,
        title: '',
        text: '',
        icon: './assets/images/Tittle.png',
        links: [],
        isUniversal: true,
        isInfinity: true,
        tier: 'common',
        maxRank: 5,
        patches: [],
      });
    }
    const bloatedReport = computeAdventureDrawOdds(run, db);
    const afterHeroBoundShare = bloatedReport.entries
      .filter((e) => e.deck === 'talent' && e.subBucket === 'heroBound')
      .reduce((acc, e) => acc + e.singleSlotChance, 0);

    expect(afterHeroBoundShare).toBeCloseTo(beforeHeroBoundShare, 8);
  });

  it('applies natural multi-rarity eligibility AND ×4 owned weight for owned Common talents', () => {
    const db = createSeedDatabase();
    const hero: HeroDef = {
      ...structuredClone(db.heroes[0]),
      id: 'hero_rig_test',
      name: 'RigHero',
      tags: [],
      talentIds: [],
    };
    const talOwned: TalentDef = {
      id: 'tal_rig_owned',
      name: 'Owned Common',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      heroIds: [hero.id],
      isUniversal: false,
      tier: 'common',
      maxRank: 5,
      patches: [],
    };
    const talUnowned: TalentDef = {
      id: 'tal_rig_unowned',
      name: 'Unowned Common',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      heroIds: [hero.id],
      isUniversal: false,
      tier: 'common',
      maxRank: 5,
      patches: [],
    };
    db.heroes = [hero];
    db.items = [];
    db.talents = [talOwned, talUnowned];

    const run = createAdventureRun([hero.id], 1, db, 999);
    // Own Rank 1 of talOwned -> eligible in BOTH Common AND Uncommon, AND weighted ×4!
    run.party[0].talents = [{ talentId: talOwned.id, rank: 1 }];

    const report = computeAdventureDrawOdds(run, db);
    const ownedEntry = report.entries.find((e) => e.key.endsWith(talOwned.id))!;
    const unownedEntry = report.entries.find((e) => e.key.endsWith(talUnowned.id))!;

    expect(ownedEntry.byRarity.common).toBeDefined();
    expect(ownedEntry.byRarity.uncommon).toBeDefined();
    expect(unownedEntry.byRarity.common).toBeDefined();
    expect(unownedEntry.byRarity.uncommon).toBeUndefined();

    // Owned gets 4/(4+1) = 80% of Common bucket AND 100% of Uncommon bucket -> vastly higher than unowned!
    expect(ownedEntry.singleSlotChance).toBeGreaterThan(unownedEntry.singleSlotChance * 4);
    expect(ownedEntry.inDraftChance).toBeGreaterThan(unownedEntry.inDraftChance);
  });

  it('produces unique cards per draft and honors custom rollRules stored on the run', () => {
    const db = createSeedDatabase();
    const run = createAdventureRun(['hero_squirtle', 'hero_bulbasaur'], 4, db, 555, {
      deckWeights: { talent: 0, item: 100, hero: 0 },
      cardsPerDraft: 3,
    });
    const rewards = generateAdventureRewards(run, db, 0);
    expect(rewards.length).toBe(3);
    expect(rewards.every((r) => r.kind === 'item')).toBe(true);
    const uniqueIds = new Set(rewards.map((r) => (r.kind === 'item' ? r.itemId : r.id)));
    expect(uniqueIds.size).toBe(3);

    // Mark drawn status accurately in on-demand odds report
    const withPending = { ...run, pendingRewards: rewards };
    const odds = computeAdventureDrawOdds(withPending, db);
    expect(odds.entries.filter((e) => e.drawnInCurrentOffer).length).toBe(3);
  });

  it('excludes progressionOnly talents from draft/odds while keeping normal progression talents freely draftable and commutatively stackable', () => {
    const db = createSeedDatabase();
    const talProgOnly: TalentDef = {
      id: 'tal_prog_exclusive',
      name: 'Mega Form Exclusive',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      heroIds: ['hero_prog_opt_test'],
      isUniversal: false,
      progressionOnly: true,
      tier: 'legendary',
      maxRank: 1,
      patches: [{ id: 'p_po_hp', kind: 'modifyHeroStat', stat: 'Maximum_Life', amountExpr: '50' }],
    };
    const talSharedInf: TalentDef = {
      id: 'tal_shared_hp_inf',
      name: 'Shared Vitality',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      isUniversal: true,
      isInfinity: true,
      tier: 'common',
      maxRank: 5,
      patches: [{ id: 'p_si_hp', kind: 'modifyHeroStat', stat: 'Maximum_Life', amountExpr: '10 * rank' }],
    };
    const talEvoTag: TalentDef = {
      id: 'tal_dragon_tag_only',
      name: 'Dragon Blood',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      requiredTags: ['Dragon'],
      isUniversal: false,
      tier: 'rare',
      maxRank: 3,
      patches: [],
    };
    const hero: HeroDef = {
      ...structuredClone(db.heroes[0]),
      id: 'hero_prog_opt_test',
      name: 'OptHero',
      stats: { maximumLife: 100, currentLife: 100, minimumLife: 0, speed: 100 },
      tags: ['Base'],
      talentIds: [],
      progression: [
        {
          id: 'node_opt_2',
          star: 2,
          name: 'OptHero II',
          addTags: ['Dragon'],
          talentIds: [talSharedInf.id, talProgOnly.id],
        },
      ],
    };

    db.heroes = [hero];
    db.items = [];
    db.talents = [talProgOnly, talSharedInf, talEvoTag];

    const run0 = createAdventureRun([hero.id], 1, db, 42);
    const odds0 = computeAdventureDrawOdds(run0, db);
    // progressionOnly talent MUST be excluded from pool even though heroIds includes this hero
    expect(odds0.entries.some((e) => e.key.endsWith(talProgOnly.id))).toBe(false);
    // normal infinity talent attached to 2★ IS STILL draftable at 0★
    expect(odds0.entries.some((e) => e.key.endsWith(talSharedInf.id))).toBe(true);
    // Dragon tag not owned yet at 0★
    expect(odds0.entries.some((e) => e.key.endsWith(talEvoTag.id))).toBe(false);

    // At 2★ with drafted rank 2 of talSharedInf:
    //  - progressionOnly talent compiles onto the hero (+50 HP) yet STILL stays excluded from odds pool
    //  - talSharedInf stacks commutatively: 1 (from 2★ node) + 2 (drafted) = 3 (+30 HP) -> total 180 HP!
    //  - talEvoTag unlocked by 2★ Dragon tag classifies into subBucket: 'heroBound'
    const run2 = createAdventureRun([hero.id], 1, db, 42);
    run2.party[0].stars = 2;
    run2.party[0].progressionNodeIds = ['node_opt_2'];
    run2.party[0].talents = [{ talentId: talSharedInf.id, rank: 2 }];

    const odds2 = computeAdventureDrawOdds(run2, db);
    expect(odds2.entries.some((e) => e.key.endsWith(talProgOnly.id))).toBe(false);
    const dragonEntry = odds2.entries.find((e) => e.key.endsWith(talEvoTag.id));
    expect(dragonEntry).toBeDefined();
    expect(dragonEntry?.subBucket).toBe('heroBound');

    const { hero: effHero } = buildAdventureEffectiveHero(run2.party[0], db);
    expect(effHero.stats.maximumLife).toBe(180); // 100 base + 50 (progOnly) + 30 (1 node + 2 drafted)
  });

  it('session-locks Deck and Rarity across all cards in a draft (with same-deck scarcity fallback)', () => {
    const db = createSeedDatabase();
    const run = createAdventureRun(['hero_squirtle', 'hero_bulbasaur'], 4, db, 2027);

    // Test across multiple seeds: every card in a draft shares the same Deck (kind)
    // and shares the same Rarity whenever that (deck, rarity) has >= 3 cards.
    for (let seed = 1; seed <= 25; seed++) {
      const r = { ...run, seed: seed * 1009 };
      const rewards = generateAdventureRewards(r, db, 0);
      expect(rewards.length).toBe(3);
      const kinds = new Set(rewards.map((c) => c.kind));
      expect(kinds.size).toBe(1);

      const rarities = new Set(rewards.map((c) => c.rarity));
      if (rewards[0].kind === 'talent') {
        expect(rarities.size).toBe(1);
      }
    }

    // Scarcity fallback: 1 Legendary item + 3 Epic items, Item-only deck with high luck
    const itemDb = createSeedDatabase();
    const baseItem = structuredClone(itemDb.items[0]);
    itemDb.items = [
      { ...baseItem, id: 'it_leg_only', name: 'Leg Only', itemConfig: { equippable: true, slotType: 'Weapon', slotCost: 1, rarity: 'legendary' } },
      { ...baseItem, id: 'it_epic_1', name: 'Epic 1', itemConfig: { equippable: true, slotType: 'Weapon', slotCost: 1, rarity: 'epic' } },
      { ...baseItem, id: 'it_epic_2', name: 'Epic 2', itemConfig: { equippable: true, slotType: 'Weapon', slotCost: 1, rarity: 'epic' } },
      { ...baseItem, id: 'it_epic_3', name: 'Epic 3', itemConfig: { equippable: true, slotType: 'Weapon', slotCost: 1, rarity: 'epic' } },
    ];
    const itemRun = createAdventureRun(['hero_squirtle'], 2, itemDb, 777, {
      deckWeights: { talent: 0, item: 100, hero: 0 },
      bossLuckBonus: 5,
      cardsPerDraft: 3,
    });
    itemRun.nextEncounter.tier = 'boss';
    const itemRewards = generateAdventureRewards(itemRun, itemDb, 0);
    expect(itemRewards.length).toBe(3);
    expect(itemRewards.every((c) => c.kind === 'item')).toBe(true);
    const itemIds = new Set(itemRewards.map((c) => (c.kind === 'item' ? c.itemId : '')));
    expect(itemIds.size).toBe(3);

    // Odds report still sums singleSlotChance to 1.0 and bounds inDraftChance to [0, 1]
    const odds = computeAdventureDrawOdds(itemRun, itemDb);
    expect(odds.entries.reduce((s, e) => s + e.singleSlotChance, 0)).toBeCloseTo(1, 8);
    expect(odds.entries.every((e) => e.inDraftChance >= 0 && e.inDraftChance <= 1)).toBe(true);
  });
});
