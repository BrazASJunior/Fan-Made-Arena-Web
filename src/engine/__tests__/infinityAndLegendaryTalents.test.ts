import { describe, expect, it } from 'vitest';
import { createSeedDatabase } from '../../data/seedDatabase';
import { migrateDatabaseToLatest } from '../../db/localAdapter';
import type { HeroDef, SkillDef } from '../../types/game';
import {
  applyAdventureReward,
  createAdventureRun,
  generateAdventureRewards,
} from '../adventure';
import { generateAiOrderForCharacter } from '../ai';
import {
  advanceAtbUntilNextHumanTurn,
  createBattleState,
  submitActionOrder,
  submitTurn,
} from '../battleEngine';
import {
  compileMatchDatabaseWithTalents,
  formatTalentMaxRank,
  getEligibleTalentsForHero,
  getInfinityStackGainForRarity,
  getTalentPreviewRanks,
} from '../talents';

describe('Phase 2: Infinity Talents & 5 Non-Infinity Legendary Agnostic Talents', () => {
  it('maps Infinity Talent rarities to multi-rank stacks (+1..+5) and keeps them in Adventure pool indefinitely', () => {
    expect(getInfinityStackGainForRarity('common')).toBe(1);
    expect(getInfinityStackGainForRarity('uncommon')).toBe(2);
    expect(getInfinityStackGainForRarity('rare')).toBe(3);
    expect(getInfinityStackGainForRarity('epic')).toBe(4);
    expect(getInfinityStackGainForRarity('legendary')).toBe(5);

    const db = createSeedDatabase();
    const infHp = db.talents!.find((t) => t.id === 'talent_inf_max_hp')!;
    expect(infHp.isInfinity).toBe(true);
    expect(formatTalentMaxRank(infHp)).toBe('∞');
    expect(getTalentPreviewRanks(infHp)).toEqual([1, 2, 3, 4, 5]);

    // Isolate pool to just Infinity Vitality Surge at rank 12
    db.talents = [infHp];
    db.items = [];
    let run = createAdventureRun(['hero_testiel'], 1, db, 9001);
    run.party[0].stars = 5;
    run.party[0].talents = [{ talentId: infHp.id, rank: 12 }];

    const rewards = generateAdventureRewards(run, db, 0);
    const infCard = rewards.find((r) => r.kind === 'talent' && r.talentId === infHp.id);
    expect(infCard).toBeDefined();
    if (infCard && infCard.kind === 'talent') {
      expect(infCard.rankDelta).toBe(getInfinityStackGainForRarity(infCard.rarity));
      expect(infCard.nextRank).toBe(12 + (infCard.rankDelta ?? 1));
      run = applyAdventureReward(
        { ...run, phase: 'reward', pendingRewards: rewards },
        infCard.id,
        db
      );
      expect(run.party[0].talents[0].rank).toBe(infCard.nextRank);
    }
  });

  it('applies Group Force & Critical Infinity Talents cleanly via modifyHeroForce', () => {
    const db = createSeedDatabase();
    const compiled = compileMatchDatabaseWithTalents(
      ['hero_testiel'],
      ['hero_testiel'],
      [
        [
          { talentId: 'talent_inf_force_physical_power', rank: 2 }, // +20 to Slashing/Piercing/Shocking/Crushing
          { talentId: 'talent_inf_force_elemental_guard', rank: 1 }, // -10 Vuln to Fire/Water/Earth/Air
          { talentId: 'talent_inf_force_critical_potential', rank: 3 }, // +30 Crit Potential
          { talentId: 'talent_inf_max_hp', rank: 4 }, // +40 Max HP
        ],
      ],
      [[]],
      db
    );
    const { state } = createBattleState(
      compiled.allyHeroIds,
      compiled.enemyHeroIds,
      compiled.matchDb,
      10
    );
    const ally = state.livingIds
      .map((id) => state.characters[id])
      .find((c) => c.team === 'allies')!;

    expect(ally.status.Maximum_Life).toBe(140);
    expect(ally.power.Slashing).toBe(20);
    expect(ally.power.Piercing).toBe(20);
    expect(ally.power.Shocking).toBe(20);
    expect(ally.power.Crushing).toBe(20);
    expect(ally.power.Fire).toBe(0);
    expect(ally.vulnerability.Fire).toBe(-10);
    expect(ally.vulnerability.Water).toBe(-10);
    expect(ally.vulnerability.Earth).toBe(-10);
    expect(ally.vulnerability.Air).toBe(-10);
    expect(ally.bonus.Critical).toBe(30);
  });

  it('scales casting speed via castSpeedBonusPctExpr and gates via requiresCastTime', () => {
    const db = createSeedDatabase();
    const instantSkill: SkillDef = {
      id: 'sk_test_instant_q',
      name: 'Instant Poke',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_inst',
          name: 'Poke',
          icon: '',
          priority: 500,
          castTime: 0,
          actionClass: 'Attack',
          actionType: 'Armed',
          actionStyle: 'Melee',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [],
        },
      ],
    };
    const castSkill: SkillDef = {
      id: 'sk_test_cast_w',
      name: 'Slow Beam',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_slow',
          name: 'Beam',
          icon: '',
          priority: 100,
          castTime: 500,
          actionClass: 'Ability',
          actionType: 'Harmful',
          actionStyle: 'Magic',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [],
        },
      ],
    };
    const hasteHero: HeroDef = {
      ...structuredClone(db.heroes[0]),
      id: 'hero_haste_tester',
      name: 'HasteTest',
      traitId: 'trait_empty',
      qSkillId: instantSkill.id,
      wSkillId: castSkill.id,
      eSkillId: instantSkill.id,
      rSkillId: instantSkill.id,
    };
    db.skills.push(instantSkill, castSkill);
    db.heroes.push(hasteHero);

    const eligibleIds = getEligibleTalentsForHero(hasteHero.id, db).map((t) => t.id);
    expect(eligibleIds).not.toContain('talent_inf_slot_q_cast_speed');
    expect(eligibleIds).toContain('talent_inf_slot_w_cast_speed');

    // Rank 1 (+20%): round(500 / 1.2) = 417
    const r1 = compileMatchDatabaseWithTalents(
      [hasteHero.id],
      [hasteHero.id],
      [[{ talentId: 'talent_inf_slot_w_cast_speed', rank: 1 }]],
      [[]],
      db
    );
    const w1 = r1.matchDb.skills.find(
      (s) => s.id === r1.matchDb.heroes.find((h) => h.id === r1.allyHeroIds[0])?.wSkillId
    )!;
    expect(w1.actions[0].castTime).toBe(417);

    // Rank 5 (+100%): round(500 / 2.0) = 250
    const r5 = compileMatchDatabaseWithTalents(
      [hasteHero.id],
      [hasteHero.id],
      [[{ talentId: 'talent_inf_slot_w_cast_speed', rank: 5 }]],
      [[]],
      db
    );
    const w5 = r5.matchDb.skills.find(
      (s) => s.id === r5.matchDb.heroes.find((h) => h.id === r5.allyHeroIds[0])?.wSkillId
    )!;
    expect(w5.actions[0].castTime).toBe(250);
  });

  it('1. Born This Way re-triggers Trait every 3 World Turns', () => {
    const db = createSeedDatabase();
    // Neutralize target attacks with a wait hero
    const waitSkill: SkillDef = {
      id: 'sk_btw_wait',
      name: 'Wait',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      decisionBounds: 0,
      actions: [],
    };
    const dummy: HeroDef = {
      ...structuredClone(db.heroes.find((h) => h.id === 'hero_testiel')!),
      id: 'hero_btw_dummy',
      traitId: 'trait_empty',
      qSkillId: waitSkill.id,
      wSkillId: waitSkill.id,
      eSkillId: waitSkill.id,
      rSkillId: waitSkill.id,
    };
    db.skills.push(waitSkill);
    db.heroes.push(dummy);

    const compiled = compileMatchDatabaseWithTalents(
      ['hero_bulbasaur'],
      [dummy.id],
      [[{ talentId: 'talent_leg_born_this_way', rank: 1 }]],
      [[]],
      db
    );
    let { state } = createBattleState(
      compiled.allyHeroIds,
      compiled.enemyHeroIds,
      compiled.matchDb,
      20
    );
    const allyId = state.livingIds.find((id) => state.characters[id].team === 'allies')!;
    const enemyId = state.livingIds.find((id) => state.characters[id].team === 'enemies')!;
    // Lower Bulbasaur HP to 50 so we clearly see the +20 Overgrow heal on Turn 3
    state.characters[allyId].status.Current_Life = 50;

    let sawTurn3Retrigger = false;
    for (let t = 0; t < 4; t++) {
      const res = submitTurn(
        state,
        [
          { characterInstanceId: allyId, aimId: enemyId, act: 'Q', decision: 1 },
          { characterInstanceId: enemyId, aimId: enemyId, act: 'Q', decision: 0 },
        ],
        compiled.matchDb
      );
      if (res.steps.some((st) => st.summary.includes('[Overgrow] re-triggers (every 3 turns)'))) {
        sawTurn3Retrigger = true;
      }
      state = res.state;
    }

    expect(sawTurn3Retrigger).toBe(true);
    expect(state.characters[allyId].status.Current_Life).toBeGreaterThanOrEqual(70);
  });

  it('2. Twin Strikes casts Basic (Q) twice at 100% intensity (including non-Attack skills)', () => {
    const db = createSeedDatabase();
    const waitSkill: SkillDef = {
      id: 'sk_ts_wait',
      name: 'Wait',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      decisionBounds: 0,
      actions: [],
    };
    const spellQ: SkillDef = {
      id: 'sk_ts_spell_q',
      name: 'Arcane Bolt',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_ts_spell',
          name: 'Arcane Bolt',
          icon: '',
          priority: 200,
          castTime: 0,
          actionClass: 'Ability',
          actionType: 'Harmful',
          actionStyle: 'Magic',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_ts_dmg',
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
              intensity: 15,
              force: 'Arcane',
              canCrit: false,
            },
          ],
        },
      ],
    };
    const mage: HeroDef = {
      ...structuredClone(db.heroes.find((h) => h.id === 'hero_testiel')!),
      id: 'hero_ts_mage',
      traitId: 'trait_empty',
      qSkillId: spellQ.id,
      wSkillId: waitSkill.id,
      eSkillId: waitSkill.id,
      rSkillId: waitSkill.id,
    };
    db.skills.push(waitSkill, spellQ);
    db.heroes.push(mage);

    const compiled = compileMatchDatabaseWithTalents(
      [mage.id],
      [mage.id],
      [[{ talentId: 'talent_leg_twin_strikes', rank: 1 }]],
      [[]],
      db
    );
    const s0 = createBattleState(
      compiled.allyHeroIds,
      compiled.enemyHeroIds,
      compiled.matchDb,
      30
    ).state;
    const aId = s0.livingIds.find((id) => s0.characters[id].team === 'allies')!;
    const eId = s0.livingIds.find((id) => s0.characters[id].team === 'enemies')!;
    const res = submitTurn(
      s0,
      [
        { characterInstanceId: aId, aimId: eId, act: 'Q', decision: 0 },
        { characterInstanceId: eId, aimId: eId, act: 'W', decision: 0 },
      ],
      compiled.matchDb
    );
    // 2 casts * 15 Arcane damage = 30 damage -> 70 HP left
    expect(res.state.characters[eId].status.Current_Life).toBe(70);
  });

  it('3. What I Am Known For doubles Signature (W) intensity', () => {
    const db = createSeedDatabase();
    const waitSkill: SkillDef = {
      id: 'sk_wakf_wait',
      name: 'Wait',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      decisionBounds: 0,
      actions: [],
    };
    const sigW: SkillDef = {
      id: 'sk_wakf_w',
      name: 'Nova',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_wakf_w',
          name: 'Nova',
          icon: '',
          priority: 200,
          castTime: 0,
          actionClass: 'Ability',
          actionType: 'Harmful',
          actionStyle: 'Magic',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_wakf_dmg',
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
              intensity: 18,
              force: 'Fire',
              canCrit: false,
            },
          ],
        },
      ],
    };
    const casterHero: HeroDef = {
      ...structuredClone(db.heroes.find((h) => h.id === 'hero_testiel')!),
      id: 'hero_wakf',
      traitId: 'trait_empty',
      qSkillId: waitSkill.id,
      wSkillId: sigW.id,
      eSkillId: waitSkill.id,
      rSkillId: waitSkill.id,
    };
    db.skills.push(waitSkill, sigW);
    db.heroes.push(casterHero);

    const compiled = compileMatchDatabaseWithTalents(
      [casterHero.id],
      [casterHero.id],
      [[{ talentId: 'talent_leg_what_i_am_known_for', rank: 1 }]],
      [[]],
      db
    );
    const s0 = createBattleState(
      compiled.allyHeroIds,
      compiled.enemyHeroIds,
      compiled.matchDb,
      40
    ).state;
    const aId = s0.livingIds.find((id) => s0.characters[id].team === 'allies')!;
    const eId = s0.livingIds.find((id) => s0.characters[id].team === 'enemies')!;
    const res = submitTurn(
      s0,
      [
        { characterInstanceId: aId, aimId: eId, act: 'W', decision: 0 },
        { characterInstanceId: eId, aimId: eId, act: 'Q', decision: 0 },
      ],
      compiled.matchDb
    );
    // 18 * 2 = 36 Fire damage -> 64 HP left
    expect(res.state.characters[eId].status.Current_Life).toBe(64);
  });

  it('4. Stay a Little Longer doubles Auxiliary (E) applied Element duration', () => {
    const db = createSeedDatabase();
    const waitSkill: SkillDef = {
      id: 'sk_sall_wait',
      name: 'Wait',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      decisionBounds: 0,
      actions: [],
    };
    const dummy: HeroDef = {
      ...structuredClone(db.heroes.find((h) => h.id === 'hero_testiel')!),
      id: 'hero_sall_dummy',
      traitId: 'trait_empty',
      qSkillId: waitSkill.id,
      wSkillId: waitSkill.id,
      eSkillId: waitSkill.id,
      rSkillId: waitSkill.id,
    };
    db.skills.push(waitSkill);
    db.heroes.push(dummy);

    const compiled = compileMatchDatabaseWithTalents(
      ['hero_abathur'],
      [dummy.id],
      [[{ talentId: 'talent_leg_stay_a_little_longer', rank: 1 }]],
      [[]],
      db
    );
    const s0 = createBattleState(
      compiled.allyHeroIds,
      compiled.enemyHeroIds,
      compiled.matchDb,
      50
    ).state;
    const aId = s0.livingIds.find((id) => s0.characters[id].team === 'allies')!;
    const eId = s0.livingIds.find((id) => s0.characters[id].team === 'enemies')!;
    const res = submitTurn(
      s0,
      [
        { characterInstanceId: aId, aimId: aId, act: 'E', decision: 0 },
        { characterInstanceId: eId, aimId: eId, act: 'Q', decision: 0 },
      ],
      compiled.matchDb
    );
    // Abathur's Chrysalis base 3t -> doubled to 6t -> 5t remaining after Turn 1 tick
    expect(res.state.characters[aId].barriers[0]?.duration).toBe(5);
  });

  it("5. I Don't Even Need to Stop grants extra action (instant & timed R) and forbids consecutive use in engine & AI", () => {
    const db = createSeedDatabase();
    const pokeQ: SkillDef = {
      id: 'sk_ns_q',
      name: 'Poke',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_ns_q',
          name: 'Poke',
          icon: '',
          priority: 200,
          castTime: 0,
          actionClass: 'Attack',
          actionType: 'Armed',
          actionStyle: 'Melee',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_ns_q',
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
              intensity: 5,
              force: 'Slashing',
              canCrit: false,
            },
          ],
        },
      ],
    };
    const instantR: SkillDef = {
      id: 'sk_ns_r_inst',
      name: 'Instant Burst',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_ns_r_inst',
          name: 'Burst',
          icon: '',
          priority: 500,
          castTime: 0,
          actionClass: 'Ability',
          actionType: 'Harmful',
          actionStyle: 'Magic',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_ns_r_inst',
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
              intensity: 10,
              force: 'Fire',
              canCrit: false,
            },
          ],
        },
      ],
    };
    const timedR: SkillDef = {
      id: 'sk_ns_r_timed',
      name: 'Timed Burst',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          ...structuredClone(instantR.actions[0]),
          id: 'act_ns_r_timed',
          castTime: 300,
        },
      ],
    };
    const heroInst: HeroDef = {
      ...structuredClone(db.heroes.find((h) => h.id === 'hero_testiel')!),
      id: 'hero_ns_inst',
      traitId: 'trait_empty',
      qSkillId: pokeQ.id,
      wSkillId: pokeQ.id,
      eSkillId: pokeQ.id,
      rSkillId: instantR.id,
    };
    const heroTimed: HeroDef = {
      ...structuredClone(heroInst),
      id: 'hero_ns_timed',
      rSkillId: timedR.id,
    };
    db.skills.push(pokeQ, instantR, timedR);
    db.heroes.push(heroInst, heroTimed);

    // Instant R case
    const cInst = compileMatchDatabaseWithTalents(
      [heroInst.id],
      [heroInst.id],
      [[{ talentId: 'talent_leg_dont_need_to_stop', rank: 1 }]],
      [[]],
      db
    );
    let sInst = createBattleState(
      cInst.allyHeroIds,
      cInst.enemyHeroIds,
      cInst.matchDb,
      60
    ).state;
    const aInst = sInst.livingIds.find((id) => sInst.characters[id].team === 'allies')!;
    const eInst = sInst.livingIds.find((id) => sInst.characters[id].team === 'enemies')!;
    sInst.characters[aInst].status.Momentum = 1000;
    sInst.awaitingOrderForId = aInst;

    const rRes = submitActionOrder(
      sInst,
      { characterInstanceId: aInst, aimId: eInst, act: 'R', decision: 0 },
      cInst.matchDb,
      { stopForAlliesOnly: true }
    );
    expect(rRes.state.characters[eInst].status.Current_Life).toBe(90);
    // Immediate extra action -> awaiting order for SAME hero right away!
    expect(rRes.state.awaitingOrderForId).toBe(aInst);
    expect(rRes.state.characters[aInst].status.Momentum).toBeGreaterThanOrEqual(1000);

    // AI must NOT pick R again consecutively
    const aiOrd = generateAiOrderForCharacter(
      rRes.state,
      rRes.state.characters[aInst],
      cInst.matchDb
    );
    expect(aiOrd?.act).not.toBe('R');

    // Engine directly blocks repeating R twice in a row
    const blockedRes = submitActionOrder(
      rRes.state,
      { characterInstanceId: aInst, aimId: eInst, act: 'R', decision: 0 },
      cInst.matchDb,
      { stopForAlliesOnly: true }
    );
    expect(blockedRes.steps.some((st) => st.failed && st.summary.includes('twice in a row'))).toBe(
      true
    );
    expect(blockedRes.state.characters[eInst].status.Current_Life).toBe(90); // no extra dmg dealt

    // Timed R case: grants extra action after cast bar finishes!
    const cTimed = compileMatchDatabaseWithTalents(
      [heroTimed.id],
      [heroTimed.id],
      [[{ talentId: 'talent_leg_dont_need_to_stop', rank: 1 }]],
      [[]],
      db
    );
    let sTimed = createBattleState(
      cTimed.allyHeroIds,
      cTimed.enemyHeroIds,
      cTimed.matchDb,
      61
    ).state;
    const aTimed = sTimed.livingIds.find((id) => sTimed.characters[id].team === 'allies')!;
    const eTimed = sTimed.livingIds.find((id) => sTimed.characters[id].team === 'enemies')!;
    sTimed.characters[aTimed].status.Momentum = 1000;
    sTimed.awaitingOrderForId = aTimed;
    const tStart = submitActionOrder(
      sTimed,
      { characterInstanceId: aTimed, aimId: eTimed, act: 'R', decision: 0 },
      cTimed.matchDb,
      { stopForAlliesOnly: true }
    );
    const tAdv =
      tStart.state.awaitingOrderForId === aTimed
        ? tStart
        : advanceAtbUntilNextHumanTurn(tStart.state, cTimed.matchDb, { stopForAlliesOnly: true });
    expect(tAdv.state.characters[eTimed].status.Current_Life).toBe(90);
    expect(tAdv.state.awaitingOrderForId).toBe(aTimed);
    expect(tAdv.state.characters[aTimed].status.Momentum).toBeGreaterThanOrEqual(1000);
  });

  it('migrates v9 databases to v10 cleanly (renames Echoing Blows and adds Phase 2 talents)', () => {
    const v9 = {
      ...createSeedDatabase(),
      version: 9,
      talents: [
        {
          id: 'talent_univ_twin_strikes',
          name: 'Twin Strikes',
          title: 'Slot Talent · Echoed Basic Attack',
          text: '',
          icon: './assets/images/Tittle.png',
          links: [],
          isUniversal: true,
          maxRank: 2,
          tier: 'epic' as const,
          patches: [],
        },
      ],
    };
    const migrated = migrateDatabaseToLatest(v9);
    expect(migrated.version).toBeGreaterThanOrEqual(10);
    expect(migrated.talents!.find((t) => t.id === 'talent_univ_twin_strikes')?.name).toBe(
      'Echoing Blows'
    );
    expect(migrated.talents!.find((t) => t.id === 'talent_leg_twin_strikes')?.name).toBe(
      'Twin Strikes'
    );
    expect(migrated.talents!.some((t) => t.id === 'talent_inf_max_hp' && t.isInfinity)).toBe(true);
    expect(migrated.talents!.some((t) => t.id === 'talent_leg_born_this_way')).toBe(true);
    expect(migrated.talents!.some((t) => t.id === 'talent_leg_what_i_am_known_for')).toBe(true);
    expect(migrated.talents!.some((t) => t.id === 'talent_leg_stay_a_little_longer')).toBe(true);
    expect(migrated.talents!.some((t) => t.id === 'talent_leg_dont_need_to_stop')).toBe(true);
  });
});
