import { describe, expect, it } from 'vitest';
import { createSeedDatabase } from '../../data/seedDatabase';
import type { HeroDef, SkillDef, TalentDef } from '../../types/game';
import { createBattleState, submitTurn } from '../battleEngine';
import { resolveRuntimeDecisionChoices } from '../decisions';
import { collectBacklinks } from '../entityLinks';
import {
  allocateAiTalents,
  bakeRankIntoEffect,
  bakeRankIntoFormula,
  compileMatchDatabaseWithTalents,
  describeTalent,
  evaluateTalentAvailability,
  evaluateTalentBalanceDelta,
  getAllocationsPointCost,
  getEffectiveRarityAtRank,
  getEligibleTalentsForHero,
  getMaxRankForRarity,
  getTalentInitialCost,
  getTalentNextRankCost,
  getTalentRankCost,
  heroSatisfiesTalentRequirements,
  pruneInvalidTalentAllocations,
} from '../talents';

describe('Ranked Talents (Compile-Time Kit Patching + Rank Variable)', () => {
  it('substitutes rank into formulas and simplifies pure rank expressions cleanly', () => {
    const pure = bakeRankIntoFormula({ mode: 'expr', expression: '5 * rank' }, 3);
    expect(pure).toEqual({ mode: 'flat', value: 15 });

    const mixed = bakeRankIntoFormula(
      { mode: 'expr', expression: '5 * rank + decision * 3' },
      2
    );
    expect(mixed).toEqual({ mode: 'expr', expression: '5 * 2 + decision * 3' });

    const fxBaked = bakeRankIntoEffect(
      {
        id: 'fx_r',
        type: 'Damage',
        classification: 'Instant',
        order: 0,
        absolutePriority: false,
        priority: 0,
        priorityFormula: { mode: 'expr', expression: '20 * rank' },
        absoluteChance: true,
        chance: 100,
        accuracy: 100,
        caster: 'Caster',
        target: 'Aim',
        decisionBound: 0,
        intensity: 0,
        intensityFormula: { mode: 'expr', expression: '10 + 4 * rank' },
        force: 'Fire',
      },
      2
    );
    expect(fxBaked.intensity).toBe(18);
    expect(fxBaked.intensityFormula).toBeUndefined();
    expect(fxBaked.priority).toBe(40);
    expect(fxBaked.priorityFormula).toBeUndefined();
  });

  it('modifies hero stats, skill action priority, and effect damage cleanly across ranks', () => {
    const db = createSeedDatabase();
    const compiled = compileMatchDatabaseWithTalents(
      ['hero_illidan'],
      ['hero_testiel'],
      [[{ talentId: 'talent_illi_fel_precision', rank: 3 }, { talentId: 'talent_univ_veteran_resolve', rank: 2 }]],
      [[]],
      db
    );

    const { state: s0 } = createBattleState(compiled.allyHeroIds, compiled.enemyHeroIds, compiled.matchDb, 42);
    const allyId = s0.livingIds.find((id) => s0.characters[id].team === 'allies')!;
    const enemyId = s0.livingIds.find((id) => s0.characters[id].team === 'enemies')!;

    // Illidan base 100 HP / 125 Speed + Veteran's Resolve rank 2 (+30 HP, +20 Speed) = 130 HP / 145 Speed
    expect(s0.characters[allyId].status.Maximum_Life).toBe(130);
    expect(s0.characters[allyId].status.Current_Life).toBe(130);
    expect(s0.characters[allyId].status.Speed).toBe(145);

    // Base DB must stay unmutated
    expect(db.heroes.find((h) => h.id === 'hero_illidan')?.stats.maximumLife).toBe(100);

    // Check castTime reduced cleanly by Unrelenting Hunt rank 3 (450 - 60*3 = 270)
    const patchedHunt = compiled.matchDb.skills.find((s) => s.id === compiled.matchDb.heroes.find((h) => h.id === compiled.allyHeroIds[0])?.qSkillId);
    expect(patchedHunt?.actions[0].castTime).toBe(270);

    // Illidan uses The Hunt (Q): base 8 Slashing + Unrelenting Hunt rank 3 (+15) = 23 * 1.1 (+10% Slashing Power) = 25 (or critted!)
    const t1 = submitTurn(
      s0,
      [
        { characterInstanceId: allyId, aimId: enemyId, act: 'Q', decision: 0 },
        { characterInstanceId: enemyId, aimId: enemyId, act: 'W', decision: 1 },
      ],
      compiled.matchDb
    );
    const dmgStep = t1.steps.find(
      (st) => st.kind === 'effect' && st.casterId === allyId && st.summary.includes('(Slashing) damage')
    );
    expect(dmgStep).toBeDefined();
  });

  it('supports modifyDecisions + addAction + addEffect on skills', () => {
    const db = createSeedDatabase();
    const waitSkill: SkillDef = {
      id: 'skill_tal_wait',
      name: 'Wait',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [],
    };
    db.skills.push(waitSkill);

    const modTalent: TalentDef = {
      id: 'talent_expand_strike',
      name: 'Twin Stance Mastery',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      heroId: 'hero_testiel',
      maxRank: 2,
      tier: 'epic',
      patches: [
        {
          id: 'p_add_opt',
          kind: 'modifyDecisions',
          targetSkillId: 'skill_testing_strike',
          operation: 'addOption',
          option: { value: 4, label: 'Lightning Bolt', description: 'Heavy Lightning strike' },
        },
        {
          id: 'p_add_act',
          kind: 'addAction',
          targetType: 'skill',
          targetSkillId: 'skill_testing_strike',
          action: {
            id: 'act_bolt',
            name: 'Lightning Bolt',
            icon: './assets/images/Empty.png',
            priority: 300,
            actionClass: 'Ability',
            actionType: 'Harmful',
            actionStyle: 'Magic',
            caster: 'Self',
            target: 'Aim',
            decisionBound: 4,
            effects: [
              {
                id: 'fx_bolt',
                type: 'Damage',
                classification: 'Instant',
                order: 0,
                absolutePriority: false,
                priority: 0,
                absoluteChance: true,
                chance: 100,
                accuracy: 100,
                caster: 'Caster',
                target: 'Aim',
                decisionBound: 0,
                intensity: 0,
                intensityFormula: { mode: 'expr', expression: '12 * rank' },
                force: 'Lightning',
              },
            ],
          },
        },
      ],
    };
    db.talents = [...(db.talents ?? []), modTalent];

    const dummy: HeroDef = {
      ...db.heroes.find((h) => h.id === 'hero_testiel')!,
      id: 'hero_tal_dummy',
      traitId: 'trait_empty',
      qSkillId: 'skill_tal_wait',
      wSkillId: 'skill_tal_wait',
    };
    db.heroes.push(dummy);

    const compiled = compileMatchDatabaseWithTalents(
      ['hero_testiel'],
      ['hero_tal_dummy'],
      [[{ talentId: 'talent_expand_strike', rank: 2 }]],
      [[]],
      db
    );
    const { state: s0 } = createBattleState(compiled.allyHeroIds, compiled.enemyHeroIds, compiled.matchDb, 77);
    const aId = s0.livingIds.find((id) => s0.characters[id].team === 'allies')!;
    const bId = s0.livingIds.find((id) => s0.characters[id].team === 'enemies')!;

    const compiledTestiel = compiled.matchDb.heroes.find((h) => h.id === compiled.allyHeroIds[0])!;
    const compiledQ = compiled.matchDb.skills.find((s) => s.id === compiledTestiel.qSkillId)!;
    const dec = resolveRuntimeDecisionChoices(s0, s0.characters[aId], s0.characters[bId], compiledQ, compiled.matchDb);
    expect(dec.options.some((o) => o.value === 4 && o.label === 'Lightning Bolt')).toBe(true);

    // Cast new decision #4 at Rank 2 -> 12 * 2 = 24 Lightning damage!
    const t1 = submitTurn(
      s0,
      [
        { characterInstanceId: aId, aimId: bId, act: 'Q', decision: 4 },
        { characterInstanceId: bId, aimId: bId, act: 'Q', decision: 0 },
      ],
      compiled.matchDb
    ).state;
    expect(t1.characters[bId].status.Current_Life).toBe(76);
  });

  it('isolates patched Elements in mirror matches (Adaptive Chrysalis Abathur vs Base Abathur)', () => {
    const db = createSeedDatabase();
    // Mirror match: Ally Abathur picks Adaptive Chrysalis (Rank 1); Enemy Abathur has NO talents!
    const compiled = compileMatchDatabaseWithTalents(
      ['hero_abathur'],
      ['hero_abathur'],
      [[{ talentId: 'talent_abat_adaptive_chrysalis', rank: 1 }]],
      [[]],
      db
    );

    const { state: s0 } = createBattleState(compiled.allyHeroIds, compiled.enemyHeroIds, compiled.matchDb, 99);
    const allyAba = s0.livingIds.find((id) => s0.characters[id].team === 'allies')!;
    const enemyAba = s0.livingIds.find((id) => s0.characters[id].team === 'enemies')!;

    // Both cast Evolution Chrysalis (E) on themselves
    const t1 = submitTurn(
      s0,
      [
        { characterInstanceId: allyAba, aimId: allyAba, act: 'E', decision: 0 },
        { characterInstanceId: enemyAba, aimId: enemyAba, act: 'E', decision: 0 },
      ],
      compiled.matchDb
    ).state;

    // Ally Abathur's Chrysalis gained Periodic RandomOnDatabase buff -> Ally now has >= 2 buffs (Biomass Gathering + 1 random)!
    // Enemy Abathur's unpatched Chrysalis did NOT grant a random buff -> Enemy only has Biomass Gathering (1 buff)!
    expect(t1.characters[allyAba].buffs.length).toBeGreaterThanOrEqual(2);
    expect(t1.characters[enemyAba].buffs.length).toBe(1);
  });

  it('evaluates seed talent descriptions, balance deltas, and deterministic AI allocation', () => {
    const db = createSeedDatabase();
    const tal = db.talents!.find((t) => t.id === 'talent_abat_brood_surge')!;
    expect(tal).toBeDefined();
    expect(describeTalent(tal, db, 2)).toContain('12 Chemical damage');
    expect(evaluateTalentBalanceDelta(tal, 2, db).score).toBeGreaterThan(0);

    const aiAlloc = allocateAiTalents('hero_illidan', 3, db, 123);
    const totalCost = getAllocationsPointCost(aiAlloc, db);
    expect(totalCost).toBeGreaterThan(0);
    expect(totalCost).toBeLessThanOrEqual(3);
  });

  it('standardizes Rarity Ladder <-> Max Rank progression across all rarities', () => {
    expect(getMaxRankForRarity('common')).toBe(5);
    expect(getMaxRankForRarity('uncommon')).toBe(4);
    expect(getMaxRankForRarity('rare')).toBe(3);
    expect(getMaxRankForRarity('epic')).toBe(2);
    expect(getMaxRankForRarity('legendary')).toBe(1);

    expect(getEffectiveRarityAtRank('common', 1)).toBe('common');
    expect(getEffectiveRarityAtRank('common', 2)).toBe('uncommon');
    expect(getEffectiveRarityAtRank('common', 3)).toBe('rare');
    expect(getEffectiveRarityAtRank('common', 4)).toBe('epic');
    expect(getEffectiveRarityAtRank('common', 5)).toBe('legendary');
    expect(getEffectiveRarityAtRank('epic', 1)).toBe('epic');
    expect(getEffectiveRarityAtRank('epic', 2)).toBe('legendary');
    expect(getEffectiveRarityAtRank('epic', 99)).toBe('legendary');
  });

  it('supports multi-hero bindings, hero tag eligibility, and Hero <-> Talent backlinks', () => {
    const db = createSeedDatabase();
    // Seed backlinks: hero_abathur links to talent_abat_brood_surge
    const broodBacklinks = collectBacklinks(
      { collection: 'talents', id: 'talent_abat_brood_surge' },
      db
    );
    expect(
      broodBacklinks.some((b) => b.ref.id === 'hero_abathur' && b.via === 'Talent Pool')
    ).toBe(true);

    // Multi-hero + tag-based talents
    const zergTagTalent: TalentDef = {
      id: 'talent_zerg_carapace',
      name: 'Zerg Carapace',
      title: 'Swarm Adaptation',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      requiredTags: ['Zerg'],
      isUniversal: false,
      tier: 'common',
      maxRank: 5,
      patches: [{ id: 'p_zerg', kind: 'modifyHeroStat', stat: 'Maximum_Life', amountExpr: '5 * rank' }],
    };
    const sharedDuoTalent: TalentDef = {
      id: 'talent_duo_focus',
      name: 'Shared Focus',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      heroIds: ['hero_abathur', 'hero_illidan'],
      isUniversal: false,
      tier: 'rare',
      maxRank: 3,
      patches: [{ id: 'p_duo', kind: 'modifyHeroStat', stat: 'Speed', amountExpr: 'rank' }],
    };
    db.talents = [...(db.talents ?? []), zergTagTalent, sharedDuoTalent];

    const abathurPool = getEligibleTalentsForHero('hero_abathur', db).map((t) => t.id);
    const illidanPool = getEligibleTalentsForHero('hero_illidan', db).map((t) => t.id);
    const testielPool = getEligibleTalentsForHero('hero_testiel', db).map((t) => t.id);

    expect(abathurPool).toContain('talent_zerg_carapace');
    expect(abathurPool).toContain('talent_duo_focus');
    expect(illidanPool).not.toContain('talent_zerg_carapace');
    expect(illidanPool).toContain('talent_duo_focus');
    expect(testielPool).not.toContain('talent_zerg_carapace');
    expect(testielPool).not.toContain('talent_duo_focus');
  });

  it('enforces symmetric mutual exclusions, rank prerequisites, and cascading pruning', () => {
    const db = createSeedDatabase();
    const talA: TalentDef = {
      id: 'tal_choice_a',
      name: 'Path of Fire',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      isUniversal: true,
      tier: 'common',
      maxRank: 5,
      patches: [],
    };
    const talB: TalentDef = {
      id: 'tal_choice_b',
      name: 'Path of Frost',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      isUniversal: true,
      tier: 'common',
      maxRank: 5,
      blockedTalentIds: ['tal_choice_a'],
      patches: [],
    };
    const talC: TalentDef = {
      id: 'tal_mastery_c',
      name: 'Flame Mastery',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      isUniversal: true,
      tier: 'rare',
      maxRank: 3,
      requiredTalents: [{ talentId: 'tal_choice_a', minRank: 2 }],
      patches: [],
    };
    db.talents = [talA, talB, talC];

    // Before picking A at Rank 2: B is available, C is locked
    expect(evaluateTalentAvailability(talB, [], 5, db).canIncrease).toBe(true);
    const lockC0 = evaluateTalentAvailability(talC, [{ talentId: 'tal_choice_a', rank: 1 }], 5, db);
    expect(lockC0.canIncrease).toBe(false);
    expect(lockC0.lockedByPrereqs.length).toBe(1);

    // After picking A at Rank 2: B is blocked (symmetry!), C is unlocked
    const allocA2 = [{ talentId: 'tal_choice_a', rank: 2 }];
    const blockB = evaluateTalentAvailability(talB, allocA2, 5, db);
    expect(blockB.canIncrease).toBe(false);
    expect(blockB.blockedBy.map((b) => b.talentName)).toContain('Path of Fire');
    expect(evaluateTalentAvailability(talC, allocA2, 5, db).canIncrease).toBe(true);

    // If A is lowered back to Rank 1, C is pruned automatically
    const pruned = pruneInvalidTalentAllocations(
      [
        { talentId: 'tal_choice_a', rank: 1 },
        { talentId: 'tal_mastery_c', rank: 1 },
      ],
      5,
      db
    );
    expect(pruned).toEqual([{ talentId: 'tal_choice_a', rank: 1 }]);
  });

  it('evolves hero identity per rank (Bulbasaur -> Ivysaur R1 -> Venusaur R2) and unlocks follow-up common talent', () => {
    const db = createSeedDatabase();
    const bulbaBase: HeroDef = {
      ...db.heroes[0],
      id: 'hero_bulbasaur',
      name: 'Bulbasaur',
      title: 'Seed Pokemon',
      icon: './assets/images/Tittle.png',
      tags: ['Starter', 'Grass'],
      talentIds: ['talent_bulba_evolve', 'talent_ivy_vine_lash'],
    };
    const evolveTalent: TalentDef = {
      id: 'talent_bulba_evolve',
      name: 'Overgrowth Evolution',
      title: 'Evolution',
      text: 'Evolves Bulbasaur at each rank.',
      icon: './assets/images/Tittle.png',
      links: [],
      heroIds: ['hero_bulbasaur'],
      isUniversal: false,
      tier: 'epic',
      maxRank: 2,
      patches: [
        {
          id: 'p_ivy_id',
          kind: 'modifyHeroIdentity',
          minRank: 1,
          maxRank: 1,
          name: 'Ivysaur',
          title: 'Blooming Bulbasaur',
          icon: './assets/images/elements/Biomass.png',
          addTags: ['Ivysaur'],
        },
        {
          id: 'p_ivy_hp',
          kind: 'modifyHeroStat',
          minRank: 1,
          maxRank: 1,
          stat: 'Maximum_Life',
          amountExpr: '15',
        },
        {
          id: 'p_venu_id',
          kind: 'modifyHeroIdentity',
          minRank: 2,
          maxRank: 2,
          name: 'Venusaur',
          title: 'Ancient Titan',
          icon: './assets/images/skills/ILLI The Hunt.jpg',
          addTags: ['Ivysaur', 'Venusaur'],
        },
        {
          id: 'p_venu_hp',
          kind: 'modifyHeroStat',
          minRank: 2,
          maxRank: 2,
          stat: 'Maximum_Life',
          amountExpr: '40',
        },
      ],
    };
    const ivyCommonTalent: TalentDef = {
      id: 'talent_ivy_vine_lash',
      name: 'Ivysaur Vine Lash',
      title: 'Common Post-Evolution',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      heroIds: ['hero_bulbasaur'],
      isUniversal: false,
      tier: 'common',
      maxRank: 5,
      requiredTalents: [{ talentId: 'talent_bulba_evolve', minRank: 1 }],
      patches: [{ id: 'p_spd', kind: 'modifyHeroStat', stat: 'Speed', amountExpr: 'rank' }],
    };

    db.heroes = [...db.heroes.filter((h) => h.id !== bulbaBase.id), bulbaBase];
    db.talents = [...(db.talents ?? []), evolveTalent, ivyCommonTalent];

    // Prerequisite check: common post-evolution talent requires Overgrowth Evolution R1
    expect(evaluateTalentAvailability(ivyCommonTalent, [], 5, db).canIncrease).toBe(false);
    expect(
      evaluateTalentAvailability(
        ivyCommonTalent,
        [{ talentId: 'talent_bulba_evolve', rank: 1 }],
        5,
        db
      ).canIncrease
    ).toBe(true);

    // Compile Rank 1 (Ivysaur) vs Rank 2 (Venusaur)
    const r1 = compileMatchDatabaseWithTalents(
      ['hero_bulbasaur'],
      ['hero_testiel'],
      [[{ talentId: 'talent_bulba_evolve', rank: 1 }, { talentId: 'talent_ivy_vine_lash', rank: 2 }]],
      [[]],
      db
    );
    const ivyHero = r1.matchDb.heroes.find((h) => h.id === r1.allyHeroIds[0])!;
    expect(ivyHero.name).toBe('Ivysaur');
    expect(ivyHero.title).toBe('Blooming Bulbasaur');
    expect(ivyHero.icon).toBe('./assets/images/elements/Biomass.png');
    expect(ivyHero.tags).toContain('Ivysaur');
    expect(ivyHero.stats.maximumLife).toBe(bulbaBase.stats.maximumLife + 15);
    expect(ivyHero.stats.speed).toBe(bulbaBase.stats.speed + 2);

    const r2 = compileMatchDatabaseWithTalents(
      ['hero_bulbasaur'],
      ['hero_testiel'],
      [[{ talentId: 'talent_bulba_evolve', rank: 2 }]],
      [[]],
      db
    );
    const venuHero = r2.matchDb.heroes.find((h) => h.id === r2.allyHeroIds[0])!;
    expect(venuHero.name).toBe('Venusaur');
    expect(venuHero.title).toBe('Ancient Titan');
    expect(venuHero.icon).toBe('./assets/images/skills/ILLI The Hunt.jpg');
    expect(venuHero.tags).toContain('Venusaur');
    expect(venuHero.stats.maximumLife).toBe(bulbaBase.stats.maximumLife + 40);
  });

  it('calculates rarity-weighted unlock cost and 1pt per rank-up across budgets', () => {
    expect(getTalentInitialCost('common')).toBe(1);
    expect(getTalentInitialCost('uncommon')).toBe(2);
    expect(getTalentInitialCost('rare')).toBe(3);
    expect(getTalentInitialCost('epic')).toBe(4);
    expect(getTalentInitialCost('legendary')).toBe(5);

    expect(getTalentRankCost({ tier: 'common' }, 1)).toBe(1);
    expect(getTalentRankCost({ tier: 'common' }, 5)).toBe(5);
    expect(getTalentRankCost({ tier: 'uncommon' }, 1)).toBe(2);
    expect(getTalentRankCost({ tier: 'uncommon' }, 4)).toBe(5);
    expect(getTalentRankCost({ tier: 'rare' }, 1)).toBe(3);
    expect(getTalentRankCost({ tier: 'rare' }, 3)).toBe(5);
    expect(getTalentRankCost({ tier: 'epic' }, 1)).toBe(4);
    expect(getTalentRankCost({ tier: 'epic' }, 2)).toBe(5);
    expect(getTalentRankCost({ tier: 'legendary' }, 1)).toBe(5);

    expect(getTalentNextRankCost({ tier: 'rare' }, 0)).toBe(3);
    expect(getTalentNextRankCost({ tier: 'rare' }, 1)).toBe(1);

    const db = createSeedDatabase();
    const talRare: TalentDef = {
      id: 't_rare_cost',
      name: 'Rare Boon',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      isUniversal: true,
      tier: 'rare',
      maxRank: 3,
      patches: [],
    };
    const talEpic: TalentDef = {
      id: 't_epic_cost',
      name: 'Epic Boon',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      isUniversal: true,
      tier: 'epic',
      maxRank: 2,
      patches: [],
    };
    const talLeg: TalentDef = {
      id: 't_leg_cost',
      name: 'Legendary Boon',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      isUniversal: true,
      tier: 'legendary',
      maxRank: 1,
      patches: [],
    };
    const talComm: TalentDef = {
      id: 't_comm_cost',
      name: 'Common Boon',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      isUniversal: true,
      tier: 'common',
      maxRank: 5,
      patches: [],
    };
    db.talents = [talRare, talEpic, talLeg, talComm];

    // Budget 4: Rare R0 costs 3 (allowed); Rare R1->R2 costs 1 (total 4, allowed); Rare R2->R3 needs 1 (total 5 > 4, blocked)
    const avRare0 = evaluateTalentAvailability(talRare, [], 4, db);
    expect(avRare0.nextRankCost).toBe(3);
    expect(avRare0.canIncrease).toBe(true);

    const avRare1 = evaluateTalentAvailability(talRare, [{ talentId: 't_rare_cost', rank: 1 }], 4, db);
    expect(avRare1.spentPoints).toBe(3);
    expect(avRare1.nextRankCost).toBe(1);
    expect(avRare1.canIncrease).toBe(true);

    const avRare2 = evaluateTalentAvailability(talRare, [{ talentId: 't_rare_cost', rank: 2 }], 4, db);
    expect(avRare2.spentPoints).toBe(4);
    expect(avRare2.canIncrease).toBe(false);

    // Budget 4 cannot unlock Legendary (cost 5), Budget 5 can
    expect(evaluateTalentAvailability(talLeg, [], 4, db).canIncrease).toBe(false);
    expect(evaluateTalentAvailability(talLeg, [], 5, db).canIncrease).toBe(true);

    // Pruning respects rarity initial cost and 1pt per rank-up
    expect(
      pruneInvalidTalentAllocations(
        [
          { talentId: 't_rare_cost', rank: 2 },
          { talentId: 't_comm_cost', rank: 2 },
        ],
        4,
        db
      )
    ).toEqual([{ talentId: 't_rare_cost', rank: 2 }]);
    expect(pruneInvalidTalentAllocations([{ talentId: 't_epic_cost', rank: 2 }], 3, db)).toEqual([]);
    expect(pruneInvalidTalentAllocations([{ talentId: 't_epic_cost', rank: 2 }], 4, db)).toEqual([
      { talentId: 't_epic_cost', rank: 1 },
    ]);
  });

  it('supports slot-agnostic echo, intensity scaling, and semi-agnostic duration scaling', () => {
    const db = createSeedDatabase();
    const twinStrikes = db.talents!.find((t) => t.id === 'talent_univ_twin_strikes')!;
    const sigMastery = db.talents!.find((t) => t.id === 'talent_univ_signature_amp')!;
    const lingeringAux = db.talents!.find((t) => t.id === 'talent_univ_lingering_aux')!;

    expect(twinStrikes).toBeDefined();
    expect(sigMastery).toBeDefined();
    expect(lingeringAux).toBeDefined();

    // 1. Twin Strikes eligibility: Q must be Attack (Illidan qualifies; dummy non-Attack hero does not)
    expect(getEligibleTalentsForHero('hero_illidan', db).map((t) => t.id)).toContain(
      'talent_univ_twin_strikes'
    );

    // Prepare neutral wait dummy + W signature test hero
    const waitSkill: SkillDef = {
      id: 'skill_wait_slot',
      name: 'Idle',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      decisionBounds: 0,
      decisionLabels: [],
      actions: [],
    };
    const sigBlast: SkillDef = {
      id: 'skill_sig_blast',
      name: 'Solar Flare',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      decisionBounds: 0,
      decisionLabels: [],
      actions: [
        {
          id: 'act_sig_blast',
          name: 'Solar Flare',
          icon: './assets/images/Tittle.png',
          actionType: 'Harmful',
          actionStyle: 'Magic',
          actionClass: 'Ability',
          priority: 100,
          caster: 'Caster',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_sig_blast',
              type: 'Damage',
              classification: 'Instant',
              order: 0,
              absolutePriority: false,
              priority: 0,
              absoluteChance: true,
              chance: 100,
              accuracy: 100,
              caster: 'Caster',
              target: 'Aim',
              decisionBound: 0,
              intensity: 20,
              force: 'Fire',
            },
          ],
        },
      ],
    };
    const sigHero: HeroDef = {
      ...db.heroes[0],
      id: 'hero_sig_dummy',
      name: 'Solari',
      traitId: 'trait_empty',
      qSkillId: 'skill_wait_slot',
      wSkillId: 'skill_sig_blast',
      eSkillId: 'skill_wait_slot', // E has no timed effects -> fails Lingering Auxiliary!
      rSkillId: 'skill_wait_slot',
    };
    db.skills.push(waitSkill, sigBlast);
    db.heroes.push(sigHero);

    expect(getEligibleTalentsForHero('hero_sig_dummy', db).map((t) => t.id)).not.toContain(
      'talent_univ_twin_strikes'
    );

    // Semi-agnostic filter: Lingering Auxiliary fits Abathur (3-turn Chrysalis E), NOT Solari (empty E)
    expect(heroSatisfiesTalentRequirements(lingeringAux, db.heroes[0], db)).toBe(true);
    expect(heroSatisfiesTalentRequirements(lingeringAux, sigHero, db)).toBe(false);

    // 2. Twin Strikes Rank 2 on neutral-affinities Illidan clone (Q base 8 + echo 8 = 16 damage across two hits)
    const illidanRef = db.heroes.find((h) => h.id === 'hero_illidan')!;
    const origBaseForces = illidanRef.baseForces;
    illidanRef.baseForces = undefined;
    const echoCompiled = compileMatchDatabaseWithTalents(
      ['hero_illidan'],
      ['hero_sig_dummy'],
      [[{ talentId: 'talent_univ_twin_strikes', rank: 2 }]],
      [[]],
      db
    );
    illidanRef.baseForces = origBaseForces;
    const echoStart = createBattleState(
      echoCompiled.allyHeroIds,
      echoCompiled.enemyHeroIds,
      echoCompiled.matchDb,
      51
    ).state;
    const illiId = echoStart.livingIds.find((id) => echoStart.characters[id].team === 'allies')!;
    const enemyDummyId = echoStart.livingIds.find(
      (id) => echoStart.characters[id].team === 'enemies'
    )!;
    const echoTurn = submitTurn(
      echoStart,
      [
        { characterInstanceId: illiId, aimId: enemyDummyId, act: 'Q', decision: 0 },
        { characterInstanceId: enemyDummyId, aimId: enemyDummyId, act: 'Q', decision: 0 },
      ],
      echoCompiled.matchDb
    );
    const slashHits = echoTurn.steps.filter(
      (st) => st.kind === 'effect' && st.casterId === illiId && st.summary.includes('8 (Slashing)')
    );
    // 2 Slashing hits (8 each) + Illidan's Twinblades Soul follow-up (5 each) = 26 total damage -> 74 HP left
    expect(slashHits.length).toBe(2);
    expect(echoTurn.state.characters[enemyDummyId].status.Current_Life).toBe(74);

    // 3. Signature Mastery Rank 2 (+50% W intensity: 20 -> 30 Fire damage)
    const sigCompiled = compileMatchDatabaseWithTalents(
      ['hero_sig_dummy'],
      ['hero_sig_dummy'],
      [[{ talentId: 'talent_univ_signature_amp', rank: 2 }]],
      [[]],
      db
    );
    const sigStart = createBattleState(
      sigCompiled.allyHeroIds,
      sigCompiled.enemyHeroIds,
      sigCompiled.matchDb,
      52
    ).state;
    const sId = sigStart.livingIds.find((id) => sigStart.characters[id].team === 'allies')!;
    const tId = sigStart.livingIds.find((id) => sigStart.characters[id].team === 'enemies')!;
    const sigTurn = submitTurn(
      sigStart,
      [
        { characterInstanceId: sId, aimId: tId, act: 'W', decision: 0 },
        { characterInstanceId: tId, aimId: tId, act: 'Q', decision: 0 }, // wait
      ],
      sigCompiled.matchDb
    ).state;
    expect(sigTurn.characters[tId].status.Current_Life).toBe(70);

    // 4. Lingering Auxiliary Rank 2 (2x E duration on Abathur: Chrysalis 3t -> 6t, remaining 5t after Turn 1 tick)
    const durCompiled = compileMatchDatabaseWithTalents(
      ['hero_abathur'],
      ['hero_sig_dummy'],
      [[{ talentId: 'talent_univ_lingering_aux', rank: 2 }]],
      [[]],
      db
    );
    const durStart = createBattleState(
      durCompiled.allyHeroIds,
      durCompiled.enemyHeroIds,
      durCompiled.matchDb,
      53
    ).state;
    const abaBuffed = durStart.livingIds.find((id) => durStart.characters[id].team === 'allies')!;
    const dummyWait = durStart.livingIds.find((id) => durStart.characters[id].team === 'enemies')!;
    const durTurn = submitTurn(
      durStart,
      [
        { characterInstanceId: abaBuffed, aimId: abaBuffed, act: 'E', decision: 0 },
        { characterInstanceId: dummyWait, aimId: dummyWait, act: 'Q', decision: 0 },
      ],
      durCompiled.matchDb
    ).state;
    expect(durTurn.characters[abaBuffed].barriers[0]?.duration).toBe(5);

    // Baseline Abathur without Lingering Auxiliary gets default 3t -> 2t after Turn 1 tick
    const baseStart = createBattleState(['hero_abathur'], ['hero_sig_dummy'], db, 53).state;
    const abaBase = baseStart.livingIds.find((id) => baseStart.characters[id].team === 'allies')!;
    const dummyBase = baseStart.livingIds.find((id) => baseStart.characters[id].team === 'enemies')!;
    const baseTurn = submitTurn(
      baseStart,
      [
        { characterInstanceId: abaBase, aimId: abaBase, act: 'E', decision: 0 },
        { characterInstanceId: dummyBase, aimId: dummyBase, act: 'Q', decision: 0 },
      ],
      db
    ).state;
    expect(baseTurn.characters[abaBase].barriers[0]?.duration).toBe(2);
  });
});
