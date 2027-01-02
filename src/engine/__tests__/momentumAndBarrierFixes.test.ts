import { describe, expect, it } from 'vitest';
import { createSeedDatabase } from '../../data/seedDatabase';
import {
  ATB_THRESHOLD,
  advanceAtbUntilNextHumanTurn,
  createBattleState,
  submitActionOrder,
} from '../battleEngine';
import { describeEffect } from '../describe';
import type { GameDatabase, HeroDef, SkillDef } from '../../types/game';

function makeDummyHero(id: string, name: string, hp = 300, speed = 10): HeroDef {
  return {
    id,
    name,
    title: 'Target Dummy',
    text: '',
    icon: './assets/images/Empty.png',
    links: [],
    universeId: 'univ_custom',
    stats: { maximumLife: hp, currentLife: hp, minimumLife: 0, speed },
    traitId: '',
    qSkillId: '',
    wSkillId: '',
    eSkillId: '',
    rSkillId: '',
  };
}

function makeMomentumSkill(id: string, name: string, castTime: number, momentumGain: number): SkillDef {
  return {
    id,
    name,
    title: name,
    text: '',
    icon: './assets/images/Empty.png',
    links: [],
    decisionBounds: 0,
    actions: [
      {
        id: `act_${id}`,
        name,
        icon: './assets/images/Empty.png',
        priority: 100,
        castTime,
        actionClass: 'Technique',
        actionType: 'Own',
        actionStyle: 'Movement',
        caster: 'Self',
        target: 'Aim',
        decisionBound: 0,
        effects: [
          {
            id: `fx_dmg_${id}`,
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
            force: 'Crushing',
            canCrit: false,
          },
          {
            id: `fx_mom_${id}`,
            type: 'Status',
            classification: 'Instant',
            order: 1,
            absolutePriority: false,
            priority: 0,
            absoluteChance: true,
            chance: 100,
            accuracy: 100,
            caster: 'Caster',
            target: 'Self',
            decisionBound: 0,
            intensity: momentumGain,
            operation: 'Add',
            statusKey: 'Momentum',
            canCrit: false,
          },
        ],
      },
    ],
  };
}

function cloneDb(): GameDatabase {
  return structuredClone(createSeedDatabase());
}

describe('Field Owner Description, Momentum Regen, Extra-Action Chain Cap, Barrier-Break & Instance Stats', () => {
  it('describes a Field periodic Life Drain to Caster as draining to the field owner', () => {
    const db = cloneDb();
    const field = db.fields.find((f) => f.id === 'field_leech_seed')!;
    const drainFx = field.effects[0];
    const text = describeEffect(
      { ...drainFx, caster: 'Caster', casterFilterDefId: undefined },
      db,
      undefined,
      { elementContext: field }
    );
    expect(text).toContain("to the field's owner");
  });

  it('preserves generalized Status: Momentum regen on timed casts and caps consecutive extra-action chains', () => {
    const db = cloneDb();
    const qSkill = makeMomentumSkill('skill_ea_q', 'EA Q', 0, 1000);
    const wSkill = makeMomentumSkill('skill_ea_w', 'EA W', 100, 1000);
    const eSkill = makeMomentumSkill('skill_ea_e', 'EA E', 0, 1000);
    const rSkill = makeMomentumSkill('skill_ea_r', 'EA R', 0, 1000);
    db.skills.push(qSkill, wSkill, eSkill, rSkill);

    const tester: HeroDef = {
      ...makeDummyHero('hero_ea_tester', 'Chain Tester', 200, 100),
      qSkillId: qSkill.id,
      wSkillId: wSkill.id,
      eSkillId: eSkill.id,
      rSkillId: rSkill.id,
    };
    const dummy = makeDummyHero('hero_ea_dummy', 'Dummy', 500, 5);
    db.heroes.push(tester, dummy);

    let { state } = createBattleState([tester.id], [dummy.id], db, 7);
    const tId = Object.values(state.characters).find((c) => c.defId === tester.id)!.instanceId;
    const dId = Object.values(state.characters).find((c) => c.defId === dummy.id)!.instanceId;

    // 1. Repeat Rapid-style instant skill: 1st grants free turn, 2nd fails full Momentum regen
    state.characters[tId].status.Momentum = ATB_THRESHOLD;
    let res = submitActionOrder(state, { characterInstanceId: tId, aimId: dId, act: 'Q', decision: 1 }, db);
    state = res.state;
    expect(state.characters[tId].status.Momentum).toBe(ATB_THRESHOLD);
    expect(state.characters[tId].extraActionChainSkillIds).toEqual([qSkill.id]);

    res = submitActionOrder(state, { characterInstanceId: tId, aimId: dId, act: 'Q', decision: 1 }, db);
    state = res.state;
    const capStep = res.steps.find((s) => s.summary.includes('extra-action chain prevented full Momentum regeneration'));
    expect(capStep).toBeDefined();
    expect(capStep!.snapshot.characters[tId].status.Momentum).toBe(0);
    // Because submitActionOrder advances ATB after the cap zeroes Momentum, the natural turn clears the chain
    expect(state.characters[tId].extraActionChainSkillIds).toEqual([]);

    // 2. Timed cast (W) preserves Momentum regen & advances chain across Q -> W -> E -> R
    state.characters[tId].status.Momentum = ATB_THRESHOLD;
    state.characters[tId].extraActionChainSkillIds = [];
    for (const act of ['Q', 'W', 'E', 'R'] as const) {
      res = submitActionOrder(state, { characterInstanceId: tId, aimId: dId, act, decision: 1 }, db);
      state = res.state;
      expect(state.characters[tId].status.Momentum).toBe(ATB_THRESHOLD);
    }
    expect(state.characters[tId].extraActionChainSkillIds).toHaveLength(4);

    // Waiting for a natural ATB tick clears the chain
    state.characters[tId].status.Momentum = 0;
    const nextTurn = advanceAtbUntilNextHumanTurn(state, db, { stopForAlliesOnly: true });
    expect(nextTurn.state.characters[tId].extraActionChainSkillIds).toEqual([]);
  });

  it('fires Golden Fleece Ward TakingBarrierBreaking counter BEFORE fading the barrier', () => {
    const db = cloneDb();
    const attackerSkill: SkillDef = {
      id: 'skill_breaker_test',
      name: 'Shield Breaker',
      title: 'Shield Breaker',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_breaker_test',
          name: 'Shield Breaker',
          icon: './assets/images/Empty.png',
          priority: 100,
          castTime: 0,
          actionClass: 'Attack',
          actionType: 'Armed',
          actionStyle: 'Melee',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_breaker_dmg',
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
              intensity: 30,
              force: 'Crushing',
              canCrit: false,
            },
          ],
        },
      ],
    };
    const shieldSkill = db.skills.find((s) => s.id === 'skill_golden_fleece')!;
    db.skills.push(attackerSkill);

    const attacker: HeroDef = {
      ...makeDummyHero('hero_fleece_atk', 'Breaker', 100, 100),
      qSkillId: attackerSkill.id,
    };
    const defender: HeroDef = {
      ...makeDummyHero('hero_fleece_def', 'Guardian', 200, 100),
      qSkillId: shieldSkill.id,
    };
    db.heroes.push(attacker, defender);

    let { state } = createBattleState([defender.id], [attacker.id], db, 3);
    const defId = Object.values(state.characters).find((c) => c.defId === defender.id)!.instanceId;
    const atkId = Object.values(state.characters).find((c) => c.defId === attacker.id)!.instanceId;

    // Defender casts Golden Fleece (22pt barrier_aegis) on self
    state.characters[defId].status.Momentum = ATB_THRESHOLD;
    state.characters[atkId].status.Momentum = 0;
    state = submitActionOrder(state, { characterInstanceId: defId, aimId: defId, act: 'Q', decision: 1 }, db).state;
    expect(state.characters[defId].barriers.some((b) => b.defId === 'barrier_aegis')).toBe(true);

    // Attacker hits for 30 Crushing, shattering the 22pt Golden Fleece Ward
    const atkHpBefore = state.characters[atkId].status.Current_Life;
    state.characters[atkId].status.Momentum = ATB_THRESHOLD;
    state.characters[defId].status.Momentum = 0;
    state = submitActionOrder(state, { characterInstanceId: atkId, aimId: defId, act: 'Q', decision: 1 }, db).state;

    // Barrier is gone AND attacker took the 8 Shocking counter damage!
    expect(state.characters[defId].barriers.some((b) => b.defId === 'barrier_aegis')).toBe(false);
    expect(state.characters[atkId].status.Current_Life).toBe(atkHpBefore - 8);
  });

  it('records 3rd-level per-instance battle stats with projected, effective, force, and modifiers', () => {
    const db = cloneDb();
    const atkSkill: SkillDef = {
      id: 'skill_inst_atk',
      name: 'Precision Strike',
      title: 'Precision Strike',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_inst_atk',
          name: 'Precision Strike',
          icon: './assets/images/Empty.png',
          priority: 100,
          castTime: 0,
          actionClass: 'Attack',
          actionType: 'Armed',
          actionStyle: 'Melee',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_inst_dmg',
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
              force: 'Slashing',
            },
          ],
        },
      ],
    };
    db.skills.push(atkSkill);

    const attacker: HeroDef = {
      ...makeDummyHero('hero_inst_atk', 'Striker', 150, 100),
      baseForces: { power: { Slashing: 25 }, bonus: { Critical: 100 } },
      qSkillId: atkSkill.id,
    };
    const defender: HeroDef = {
      ...makeDummyHero('hero_inst_def', 'Tank', 300, 10),
      baseForces: { resistance: { Slashing: 20 }, vulnerability: { Slashing: -10 } },
    };
    db.heroes.push(attacker, defender);

    let { state } = createBattleState([attacker.id], [defender.id], db, 11);
    const aId = Object.values(state.characters).find((c) => c.defId === attacker.id)!.instanceId;
    const dId = Object.values(state.characters).find((c) => c.defId === defender.id)!.instanceId;

    state.characters[aId].status.Momentum = ATB_THRESHOLD;
    state = submitActionOrder(state, { characterInstanceId: aId, aimId: dId, act: 'Q', decision: 1 }, db).state;

    const aStats = state.stats[aId];
    const dmgInstances = aStats.instances?.damageDealt?.['Precision Strike'];
    expect(dmgInstances).toBeDefined();
    expect(dmgInstances).toHaveLength(1);
    expect(dmgInstances![0].casterName).toBe('Striker');
    expect(dmgInstances![0].targetName).toBe('Tank');
    expect(dmgInstances![0].force).toBe('Slashing');
    expect(dmgInstances![0].effective).toBeGreaterThan(0);
    expect(dmgInstances![0].modifiers?.power).toBe(25);
    expect(dmgInstances![0].modifiers?.resistance).toBe(20);
    expect(dmgInstances![0].modifiers?.vulnerability).toBe(-10);
    expect(dmgInstances![0].modifiers?.critTier).toBeGreaterThanOrEqual(1);

    const critInstances = aStats.instances?.critsLanded?.['Precision Strike'];
    expect(critInstances).toHaveLength(1);
  });

  it('chains distinct CastAction effects (A -> B) while blocking self-recursion (A -> A) and inheriting decisions', () => {
    const db = cloneDb();
    const skillB: SkillDef = {
      id: 'sk_chain_b',
      name: 'Chain B',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 2,
      actions: [
        {
          id: 'act_chain_b1',
          name: 'B Choice 1',
          icon: './assets/images/Empty.png',
          priority: 100,
          castTime: 0,
          actionClass: 'Ability',
          actionType: 'Harmful',
          actionStyle: 'Magic',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 1,
          effects: [
            {
              id: 'fx_b1_dmg',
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
              intensity: 7,
              force: 'Fire',
              canCrit: false,
            },
          ],
        },
        {
          id: 'act_chain_b2',
          name: 'B Choice 2',
          icon: './assets/images/Empty.png',
          priority: 100,
          castTime: 0,
          actionClass: 'Ability',
          actionType: 'Harmful',
          actionStyle: 'Magic',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 2,
          effects: [
            {
              id: 'fx_b2_dmg',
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
              intensity: 19,
              force: 'Water',
              canCrit: false,
            },
          ],
        },
      ],
    };
    const skillA: SkillDef = {
      id: 'sk_chain_a',
      name: 'Chain A',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 2,
      actions: [
        {
          id: 'act_chain_a',
          name: 'Chain A',
          icon: './assets/images/Empty.png',
          priority: 100,
          castTime: 0,
          actionClass: 'Ability',
          actionType: 'Harmful',
          actionStyle: 'Magic',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_a_dmg',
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
              force: 'Crushing',
              canCrit: false,
            },
            {
              id: 'fx_a_self_loop',
              type: 'CastAction',
              classification: 'Instant',
              order: 1,
              absolutePriority: false,
              priority: 0,
              absoluteChance: true,
              chance: 100,
              accuracy: 100,
              caster: 'Caster',
              target: 'Aim',
              decisionBound: 0,
              intensity: 0,
              castTargetKind: 'skill',
              castSkillId: 'sk_chain_a',
              castDecisionMode: 'inherit',
              canCrit: false,
            },
            {
              id: 'fx_a_to_b',
              type: 'CastAction',
              classification: 'Instant',
              order: 2,
              absolutePriority: false,
              priority: 0,
              absoluteChance: true,
              chance: 100,
              accuracy: 100,
              caster: 'Caster',
              target: 'Aim',
              decisionBound: 0,
              intensity: 0,
              castTargetKind: 'skill',
              castSkillId: 'sk_chain_b',
              castDecisionMode: 'inherit',
              canCrit: false,
            },
          ],
        },
      ],
    };
    db.skills.push(skillA, skillB);
    const caster = { ...makeDummyHero('hero_ca_atk', 'Chainer', 200, 100), qSkillId: skillA.id };
    const dummy = makeDummyHero('hero_ca_def', 'Dummy', 200, 5);
    db.heroes.push(caster, dummy);

    let { state } = createBattleState([caster.id], [dummy.id], db, 99);
    const cId = Object.values(state.characters).find((c) => c.defId === caster.id)!.instanceId;
    const dId = Object.values(state.characters).find((c) => c.defId === dummy.id)!.instanceId;

    // Decision 2 on A: A fires twice (5 + 5 = 10) due to self-cycle guard, then chains into B Choice 2 (19) on BOTH = 10 + 19 + 19 = 48
    state.characters[cId].status.Momentum = ATB_THRESHOLD;
    state = submitActionOrder(state, { characterInstanceId: cId, aimId: dId, act: 'Q', decision: 2 }, db).state;
    expect(state.characters[dId].status.Current_Life).toBe(200 - (5 + 5 + 19 + 19));
  });

  it('fades Rapid Spin stance on expireOn: castEnd even when interrupted mid-cast', () => {
    const db = cloneDb();
    const stunSkill: SkillDef = {
      id: 'sk_mid_stun',
      name: 'Mid Stun',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_mid_stun',
          name: 'Mid Stun',
          icon: './assets/images/Empty.png',
          priority: 100,
          castTime: 0,
          actionClass: 'Ability',
          actionType: 'Harmful',
          actionStyle: 'Magic',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_mid_stun',
              type: 'Denial',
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
              intensity: 1,
              operation: 'Add',
              denial: 'Stun',
              canCrit: false,
            },
          ],
        },
      ],
    };
    db.skills.push(stunSkill);
    const stunner = { ...makeDummyHero('hero_rs_stunner', 'Stunner', 200, 100), qSkillId: stunSkill.id };
    db.heroes.push(stunner);

    let { state } = createBattleState(['hero_squirtle'], [stunner.id], db, 12);
    const sqId = Object.values(state.characters).find((c) => c.defId === 'hero_squirtle')!.instanceId;
    const stId = Object.values(state.characters).find((c) => c.defId === stunner.id)!.instanceId;

    // Squirtle begins Rapid Spin (stance buff_spin_top applied, casting Impact @ 200)
    state.characters[sqId].status.Momentum = ATB_THRESHOLD;
    state.characters[stId].status.Momentum = 950;
    const startRes = submitActionOrder(state, { characterInstanceId: sqId, aimId: stId, act: 'Q', decision: 1 }, db, { stopForAllHeroes: true });
    state = startRes.state;
    expect(state.characters[sqId].buffs.some((b) => b.defId === 'buff_spin_top')).toBe(true);

    // Stunner interrupts Squirtle mid-cast -> castEnd fades buff_spin_top cleanly
    state = submitActionOrder(state, { characterInstanceId: stId, aimId: sqId, act: 'Q', decision: 1 }, db, { stopForAllHeroes: true }).state;
    expect(state.characters[sqId].activeCast).toBeNull();
    expect(state.characters[sqId].buffs.some((b) => b.defId === 'buff_spin_top')).toBe(false);
  });
});
