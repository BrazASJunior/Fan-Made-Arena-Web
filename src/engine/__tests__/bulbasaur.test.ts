import { describe, expect, it } from 'vitest';
import { createSeedDatabase } from '../../data/seedDatabase';
import { migrateDatabaseToLatest } from '../../db/localAdapter';
import type { GameDatabase, HeroDef, SkillDef } from '../../types/game';
import {
  advanceAtbUntilNextHumanTurn,
  createBattleState,
  submitActionOrder,
  submitTurn,
} from '../battleEngine';
import {
  collectBacklinks,
  collectEntityReferences,
  getMinionInnateBuffIds,
} from '../entityLinks';

function cloneDb(): GameDatabase {
  return structuredClone(createSeedDatabase());
}

function addNeutralDummyHero(
  db: GameDatabase,
  id = 'hero_dummy',
  name = 'Training Dummy',
  speed = 50,
  maxHp = 200,
  extraSkills: Partial<Pick<HeroDef, 'qSkillId' | 'wSkillId' | 'eSkillId' | 'rSkillId'>> = {}
): HeroDef {
  const idleSkill: SkillDef = {
    id: `sk_idle_${id}`,
    name: 'Idle Wait',
    title: '',
    text: '',
    icon: './assets/images/Empty.png',
    links: [],
    decisionBounds: 0,
    actions: [
      {
        id: `act_idle_${id}`,
        name: 'Wait',
        icon: './assets/images/Empty.png',
        priority: 100,
        castTime: 500,
        actionClass: 'Ability',
        actionType: 'Harmless',
        actionStyle: 'Morphing',
        caster: 'Self',
        target: 'Self',
        decisionBound: 0,
        effects: [],
      },
    ],
  };
  db.skills.push(idleSkill);

  const hero: HeroDef = {
    id,
    name,
    title: 'Neutral Target',
    text: '',
    icon: './assets/images/Empty.png',
    links: [],
    universeId: 'univ_custom',
    stats: { maximumLife: maxHp, currentLife: maxHp, minimumLife: 0, speed },
    traitId: 'trait_empty',
    qSkillId: extraSkills.qSkillId ?? idleSkill.id,
    wSkillId: extraSkills.wSkillId ?? idleSkill.id,
    eSkillId: extraSkills.eSkillId ?? idleSkill.id,
    rSkillId: extraSkills.rSkillId ?? idleSkill.id,
  };
  db.heroes.push(hero);
  return hero;
}

describe('Bulbasaur & Bulb Minion Kit Mechanics', () => {
  it('spawns Sealed [Bulb] from battle-start Overgrow overheal with Sealed Symbiosis buff', () => {
    const db = cloneDb();
    addNeutralDummyHero(db);

    const { state } = createBattleState(['hero_bulbasaur'], ['hero_dummy'], db, 101);
    const bulba = Object.values(state.characters).find((c) => c.defId === 'hero_bulbasaur')!;
    const bulb = Object.values(state.characters).find((c) => c.defId === 'minion_bulb')!;

    expect(bulba).toBeDefined();
    expect(bulb).toBeDefined();
    expect(bulb.team).toBe('allies');
    expect(bulb.masterId).toBe(bulba.instanceId);
    // Spawned minions begin with 0 Momentum and do NOT act immediately on spawn
    expect(bulba.status.Maximum_Life).toBe(100);
    expect(bulba.status.Current_Life).toBe(100);
    expect(bulb.status.Maximum_Life).toBe(20);
    expect(bulb.status.Current_Life).toBe(20);
    expect(bulb.status.Momentum).toBe(0);

    const overgrowBuff = bulba.buffs.find((b) => b.defId === 'buff_overgrow');
    const symbiosisBuff = bulb.buffs.find((b) => b.defId === 'buff_bulb_symbiosis');
    expect(overgrowBuff).toBeDefined();
    expect(overgrowBuff?.sealed).toBe(true);
    expect(symbiosisBuff).toBeDefined();
    expect(symbiosisBuff?.sealed).toBe(true);

    // Once Bulb's turn arrives and Synthesis fires (+5), Symbiosis replicates +5 overheal to Bulbasaur
    // -> Overgrow grows Bulb Max_Life 20 -> 25 -> Symbiosis replicates +5 Max_Life to Bulbasaur (100 -> 105) without looping back to Bulb
    const dummy = Object.values(state.characters).find((c) => c.defId === 'hero_dummy')!;
    const afterTurn = submitTurn(
      state,
      [{ characterInstanceId: bulba.instanceId, aimId: dummy.instanceId, act: 'Q', decision: 1 }],
      db
    ).state;
    expect(afterTurn.characters[bulb.instanceId].status.Maximum_Life).toBe(25);
    expect(afterTurn.characters[bulb.instanceId].status.Current_Life).toBe(20);
    expect(afterTurn.characters[bulba.instanceId].status.Maximum_Life).toBe(105);
    expect(afterTurn.characters[bulba.instanceId].status.Current_Life).toBe(100);
  });

  it('prevents Sealed buffs (Overgrow & Bulb Symbiosis) from being dispelled or stolen', () => {
    const db = cloneDb();
    const stealSkill: SkillDef = {
      id: 'sk_test_dispel_steal',
      name: 'Arcane Purify & Plunder',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_test_dispel',
          name: 'Strip All',
          icon: './assets/images/Empty.png',
          priority: 200,
          castTime: 250,
          actionClass: 'Ability',
          actionType: 'Harmful',
          actionStyle: 'Magic',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_steal_rand',
              type: 'Buff',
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
              operation: 'Steal',
              elementSelector: 'RandomOnTarget',
            },
            {
              id: 'fx_remove_static_og',
              type: 'Buff',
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
              intensity: 1,
              operation: 'Remove',
              elementSelector: 'Static',
              entityId: 'buff_overgrow',
            },
            {
              id: 'fx_remove_static_sym',
              type: 'Buff',
              classification: 'Instant',
              order: 2,
              absolutePriority: false,
              priority: 0,
              absoluteChance: true,
              chance: 100,
              accuracy: 100,
              caster: 'Caster',
              target: 'AllFoes',
              decisionBound: 0,
              intensity: 1,
              operation: 'Remove',
              elementSelector: 'Static',
              entityId: 'buff_bulb_symbiosis',
            },
          ],
        },
      ],
    };
    db.skills.push(stealSkill);
    addNeutralDummyHero(db, 'hero_thief', 'Buff Thief', 150, 200, { qSkillId: stealSkill.id });

    const { state: s0 } = createBattleState(['hero_bulbasaur'], ['hero_thief'], db, 202);
    const bulbaId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_bulbasaur')!;
    const bulbId = s0.livingIds.find((id) => s0.characters[id].defId === 'minion_bulb')!;
    const thiefId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_thief')!;

    const { state: s1 } = submitTurn(
      s0,
      [
        { characterInstanceId: thiefId, aimId: bulbaId, act: 'Q', decision: 1 },
        { characterInstanceId: bulbaId, aimId: thiefId, act: 'W', decision: 1 }, // skipped (Wait: bulb exists so use Q? Keep safe: thief steals from Bulba first anyway)
      ],
      db
    );

    expect(s1.characters[bulbaId].buffs.some((b) => b.defId === 'buff_overgrow')).toBe(true);
    expect(s1.characters[bulbId].buffs.some((b) => b.defId === 'buff_bulb_symbiosis')).toBe(true);
    expect(s1.characters[thiefId].buffs.some((b) => b.defId === 'buff_overgrow')).toBe(false);
    expect(s1.characters[thiefId].buffs.some((b) => b.defId === 'buff_bulb_symbiosis')).toBe(false);
  });

  it('grows [Bulb] on Bulbasaur overheal, shares heals & temporary status reversals symmetrically, and ignores direct [Bulb] overheals', () => {
    const db = cloneDb();
    db.buffs.push({
      id: 'buff_temp_haste',
      category: 'Buff',
      name: 'Temp Haste',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      duration: 1,
      stackable: false,
      permanent: false,
      unique: false,
      effects: [
        {
          id: 'fx_haste_spd',
          type: 'Status',
          classification: 'Modifier',
          order: 0,
          absolutePriority: false,
          priority: 0,
          absoluteChance: true,
          chance: 100,
          accuracy: 100,
          caster: 'Caster',
          target: 'Self',
          decisionBound: 0,
          intensity: 25,
          operation: 'Add',
          statusKey: 'Speed',
        },
      ],
      triggers: [],
    });

    const healSkill: SkillDef = {
      id: 'sk_test_heal',
      name: 'Rejuvenate',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_test_heal',
          name: 'Rejuvenate',
          icon: './assets/images/Empty.png',
          priority: 200,
          castTime: 250,
          actionClass: 'Ability',
          actionType: 'Harmless',
          actionStyle: 'Magic',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_test_heal_30',
              type: 'Heal',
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
              force: 'Grass',
              canCrit: false,
            },
          ],
        },
      ],
    };
    const hasteSkill: SkillDef = {
      id: 'sk_test_haste',
      name: 'Haste Ally',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_test_haste',
          name: 'Haste Ally',
          icon: './assets/images/Empty.png',
          priority: 200,
          castTime: 250,
          actionClass: 'Ability',
          actionType: 'Harmless',
          actionStyle: 'Magic',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_apply_haste',
              type: 'Buff',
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
              elementSelector: 'Static',
              entityId: 'buff_temp_haste',
            },
          ],
        },
      ],
    };
    db.skills.push(healSkill, hasteSkill);

    addNeutralDummyHero(db, 'hero_cleric', 'Ally Cleric', 150, 200, {
      qSkillId: healSkill.id,
      wSkillId: hasteSkill.id,
    });
    addNeutralDummyHero(db, 'hero_dummy', 'Dummy', 50, 300);

    // 1. Overheal full-HP Bulbasaur by +30 -> Bulb grows by Overgrow AND Symbiosis replicates the Max HP delta to Bulbasaur once (no bounce-back loop)
    const { state: s0 } = createBattleState(['hero_bulbasaur', 'hero_cleric'], ['hero_dummy'], db, 303);
    const bulbaId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_bulbasaur')!;
    const clericId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_cleric')!;
    const bulbId = s0.livingIds.find((id) => s0.characters[id].defId === 'minion_bulb')!;
    const dummyId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_dummy')!;

    const bulbaMaxStart = s0.characters[bulbaId].status.Maximum_Life;
    const bulbMaxStart = s0.characters[bulbId].status.Maximum_Life;
    // Hurt Bulb before overhealing Bulbasaur so we can observe Symbiosis healing Bulb alongside Max HP growth
    s0.characters[bulbId].status.Current_Life = 5;
    // Top off Bulbasaur so the entire +30 heal is an overheal
    s0.characters[bulbaId].status.Current_Life = bulbaMaxStart;
    const { state: s1 } = submitTurn(
      s0,
      [
        { characterInstanceId: clericId, aimId: bulbaId, act: 'Q', decision: 1 },
        { characterInstanceId: bulbaId, aimId: dummyId, act: 'Q', decision: 1 },
      ],
      db
    );
    const bulbMaxDelta = s1.characters[bulbId].status.Maximum_Life - bulbMaxStart;
    const bulbaMaxDelta = s1.characters[bulbaId].status.Maximum_Life - bulbaMaxStart;
    expect(bulbMaxDelta).toBeGreaterThanOrEqual(30);
    expect(bulbaMaxDelta).toBe(bulbMaxDelta);
    expect(s1.characters[bulbId].status.Current_Life).toBeGreaterThan(5);

    // 2. Direct overheal on [Bulb] does NOT trigger Overgrow when Bulbasaur absorbs shared heal below full HP
    const preMax = s1.characters[bulbId].status.Maximum_Life;
    s1.characters[bulbId].status.Current_Life = preMax;
    s1.characters[bulbaId].status.Current_Life = 50; // 50 missing HP > 30 + Synthesis heal
    const { state: s2 } = submitTurn(
      s1,
      [
        { characterInstanceId: clericId, aimId: bulbId, act: 'Q', decision: 1 },
        { characterInstanceId: bulbaId, aimId: dummyId, act: 'Q', decision: 1 },
      ],
      db
    );
    expect(s2.characters[bulbId].status.Maximum_Life).toBe(preMax);
    expect(s2.characters[bulbaId].status.Current_Life).toBeGreaterThanOrEqual(80);

    // 3. Temporary Status buff (+25 Speed, duration: 1) shares gain to Bulb, then reverses when duration expires
    addNeutralDummyHero(db, 'hero_cleric2', 'Cleric2', 200, 200, { qSkillId: hasteSkill.id });
    addNeutralDummyHero(db, 'hero_dummy2', 'Dummy2', 50, 300);
    const startAtb = createBattleState(['hero_bulbasaur', 'hero_cleric2'], ['hero_dummy2'], db, 304);
    const readyCleric = advanceAtbUntilNextHumanTurn(startAtb.state, db, { stopForAllHeroes: true }).state;
    const b2 = readyCleric.livingIds.find((id) => readyCleric.characters[id].defId === 'hero_bulbasaur')!;
    const c2 = readyCleric.livingIds.find((id) => readyCleric.characters[id].defId === 'hero_cleric2')!;
    const m2 = readyCleric.livingIds.find((id) => readyCleric.characters[id].defId === 'minion_bulb')!;
    expect(readyCleric.awaitingOrderForId).toBe(c2);

    const afterHasteApplied = submitActionOrder(
      readyCleric,
      { characterInstanceId: c2, aimId: b2, act: 'Q', decision: 1 },
      db,
      { stopForAllHeroes: true }
    ).state;
    expect(afterHasteApplied.characters[b2].status.Speed).toBe(125);
    expect(afterHasteApplied.characters[m2].status.Speed).toBe(115);

    // Run until World Turn 1 ticks so duration 1 expires and fades
    let cursor = afterHasteApplied;
    let safety = 0;
    while (cursor.turn === 1 && safety++ < 25) {
      if (cursor.awaitingOrderForId) {
        const actor = cursor.characters[cursor.awaitingOrderForId];
        const enemyId = cursor.livingIds.find((id) => cursor.characters[id].team !== actor.team)!;
        cursor = submitActionOrder(
          cursor,
          { characterInstanceId: actor.instanceId, aimId: enemyId, act: 'Q', decision: 1 },
          db,
          { stopForAllHeroes: true }
        ).state;
      } else {
        cursor = advanceAtbUntilNextHumanTurn(cursor, db, { stopForAllHeroes: true }).state;
      }
    }
    expect(cursor.turn).toBeGreaterThanOrEqual(2);
    expect(cursor.characters[b2].status.Speed).toBe(100);
    expect(cursor.characters[m2].status.Speed).toBe(90);
  });

  it('keeps Vine Whip denial active across turns until replaced by another Vine Whip choice', () => {
    const db = cloneDb();
    addNeutralDummyHero(db, 'hero_dummy_a', 'Dummy A', 50, 200);
    addNeutralDummyHero(db, 'hero_dummy_b', 'Dummy B', 50, 200);

    const { state: s0 } = createBattleState(['hero_bulbasaur'], ['hero_dummy_a', 'hero_dummy_b'], db, 404);
    const bulbaId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_bulbasaur')!;
    const dummyA = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_dummy_a')!;
    const dummyB = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_dummy_b')!;

    // Turn 1: Vine Whip Choice #1 (Disarm) on Dummy A
    const { state: s1 } = submitTurn(
      s0,
      [{ characterInstanceId: bulbaId, aimId: dummyA, act: 'Q', decision: 1 }],
      db
    );
    expect(s1.characters[dummyA].buffs.some((b) => b.defId === 'buff_vine_disarm')).toBe(true);
    expect(s1.characters[dummyA].denial.Disarm).toBeGreaterThanOrEqual(1);

    // Turn 2: Bulbasaur uses Petal Dance instead of Vine Whip -> Disarm must STILL hold after World Turn decrement
    const { state: s2 } = submitTurn(
      s1,
      [{ characterInstanceId: bulbaId, aimId: dummyB, act: 'E', decision: 1 }],
      db
    );
    expect(s2.characters[dummyA].buffs.some((b) => b.defId === 'buff_vine_disarm')).toBe(true);
    expect(s2.characters[dummyA].denial.Disarm).toBeGreaterThanOrEqual(1);

    // Turn 3: Switch Vine Whip to Choice #4 (Root) on Dummy B -> uniqueGroup fades Dummy A's Disarm
    const { state: s3 } = submitTurn(
      s2,
      [{ characterInstanceId: bulbaId, aimId: dummyB, act: 'Q', decision: 4 }],
      db
    );
    expect(s3.characters[dummyA].buffs.some((b) => b.defId === 'buff_vine_disarm')).toBe(false);
    expect(s3.characters[dummyA].denial.Disarm).toBe(0);
    expect(s3.characters[dummyB].buffs.some((b) => b.defId === 'buff_vine_root')).toBe(true);
    expect(s3.characters[dummyB].denial.Root).toBeGreaterThanOrEqual(1);
  });

  it('establishes Leech Seed even without [Bulb], wakes when [Bulb] spawns, drains Current_Life bypassing Barriers with Grass scaling, and triggers BeingOverhealed', () => {
    const db = cloneDb();
    addNeutralDummyHero(db, 'hero_dummy', 'Dummy', 40, 200);

    const { state: s0 } = createBattleState(['hero_bulbasaur'], ['hero_dummy'], db, 505);
    const bulbaId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_bulbasaur')!;
    const bulbId = s0.livingIds.find((id) => s0.characters[id].defId === 'minion_bulb')!;
    const dummyId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_dummy')!;

    // Test A: Remove Bulb -> Leech Seed STILL establishes the Field, but drains nothing while no Bulb is alive
    const noBulbState = structuredClone(s0);
    noBulbState.characters[bulbId].alive = false;
    noBulbState.characters[bulbId].status.Current_Life = 0;
    noBulbState.livingIds = noBulbState.livingIds.filter((id) => id !== bulbId);

    const { state: afterNoBulb, steps: dormantSteps } = submitTurn(
      noBulbState,
      [{ characterInstanceId: bulbaId, aimId: dummyId, act: 'W', decision: 1 }],
      db
    );
    expect(afterNoBulb.activeFields.find((f) => f.defId === 'field_leech_seed')?.charges).toBe(1);
    expect(afterNoBulb.characters[dummyId].status.Current_Life).toBe(200);
    expect(afterNoBulb.characters[bulbaId].status.Current_Life).toBe(100);
    expect(dormantSteps.some((st) => st.summary.includes('drained'))).toBe(false);

    // Test B: With Bulb alive, attach a 20-HP Barrier + +100 Grass Vulnerability to Dummy and stack 2x Leech Seed
    s0.characters[dummyId].status.Current_Life = 150;
    s0.characters[dummyId].vulnerability.Grass = 100; // 2x Grass scaling -> 2 drained per stack = 4 at 2 stacks
    s0.characters[dummyId].barriers.push({
      instanceId: 'bar_test_leech',
      defId: 'barrier_aegis',
      category: 'Barrier',
      name: 'Test Barrier',
      icon: './assets/images/Empty.png',
      charges: 20,
      duration: 3,
      stackable: true,
      permanent: false,
      unique: false,
      casterId: dummyId,
      holderId: dummyId,
      priority: 0,
      storage: [],
      vars: {},
      appliedModifiers: [],
      triggers: [],
      periodicEffects: [],
    });
    // Put Bulbasaur at full HP with Solar Charge active so drain overheal hits Overgrow AND Solar Charge!
    s0.characters[bulbaId].status.Current_Life = s0.characters[bulbaId].status.Maximum_Life;
    s0.characters[bulbaId].buffs.push({
      instanceId: 'el_test_solar',
      defId: 'buff_solar_charge',
      category: 'Buff',
      name: 'Solar Charge',
      icon: './assets/images/skills/Solar Beam.jpeg',
      charges: 1,
      duration: 0,
      stackable: false,
      permanent: true,
      unique: false,
      casterId: bulbaId,
      holderId: bulbaId,
      priority: 0,
      storage: [],
      vars: {},
      appliedModifiers: [],
      triggers: structuredClone(db.buffs.find((b) => b.id === 'buff_solar_charge')!.triggers),
      periodicEffects: [],
    });
    const bulbMaxBefore = s0.characters[bulbId].status.Maximum_Life;

    const { state: s1 } = submitTurn(
      s0,
      [{ characterInstanceId: bulbaId, aimId: dummyId, act: 'W', decision: 1 }],
      db
    );
    expect(s1.activeFields.find((f) => f.defId === 'field_leech_seed')?.charges).toBe(1);
    // 1 stack * 2x Grass Vulnerability = 2 HP drained from Dummy straight through its 20-HP Barrier!
    expect(s1.characters[dummyId].status.Current_Life).toBe(148);
    expect(s1.characters[dummyId].barriers.find((b) => b.instanceId === 'bar_test_leech')?.charges).toBe(20);
    // Drained Current_Life shared to full-HP Bulbasaur triggered BeingOverhealed -> grew Bulb AND stored in Solar Charge!
    expect(s1.characters[bulbId].status.Maximum_Life).toBeGreaterThan(bulbMaxBefore);
    const solarVars = s1.characters[bulbaId].buffs.find((b) => b.defId === 'buff_solar_charge')?.vars;
    expect(solarVars?.storedHeal ?? 0).toBeGreaterThan(0);

    // Turn 2: stack Leech Seed to 2x -> Dummy loses 4 (2 stacks * 2x Grass Vuln)
    const { state: s2, steps: s2Steps } = submitTurn(
      s1,
      [{ characterInstanceId: bulbaId, aimId: dummyId, act: 'W', decision: 1 }],
      db
    );
    expect(s2.activeFields.find((f) => f.defId === 'field_leech_seed')?.charges).toBe(2);
    expect(s2.characters[dummyId].status.Current_Life).toBe(144);
    expect(s2Steps.some((st) => st.summary.includes('Leech Seed') && st.summary.includes('drained'))).toBe(true);
    expect(s2Steps.some((st) => st.summary.includes('Leech Seed') && st.summary.includes('Bulb'))).toBe(true);
  });

  it('repeats Petal Dance once per 10 Maximum_Life of the caster', () => {
    const db = cloneDb();
    addNeutralDummyHero(db, 'hero_dummy', 'Dummy', 40, 300);

    const { state: s0 } = createBattleState(['hero_bulbasaur'], ['hero_dummy'], db, 606);
    const bulbaId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_bulbasaur')!;
    const dummyId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_dummy')!;

    // At 100 Max HP -> 10 hits of 1 Nature damage = 10 damage
    const { state: s1 } = submitTurn(
      s0,
      [{ characterInstanceId: bulbaId, aimId: dummyId, act: 'E', decision: 1 }],
      db
    );
    expect(300 - s1.characters[dummyId].status.Current_Life).toBe(10);

    // Raise Bulbasaur Max HP to 130 -> 13 hits of 1 Nature damage = 13 damage
    s1.characters[bulbaId].status.Maximum_Life = 130;
    const hpBefore = s1.characters[dummyId].status.Current_Life;
    const { state: s2 } = submitTurn(
      s1,
      [{ characterInstanceId: bulbaId, aimId: dummyId, act: 'E', decision: 1 }],
      db
    );
    expect(hpBefore - s2.characters[dummyId].status.Current_Life).toBe(13);
  });

  it('stores all healing taken during Solar Beam cast, releases stored damage on completion, and clears on interrupt', () => {
    const db = cloneDb();
    const fastHealSkill: SkillDef = {
      id: 'sk_fast_ally_heal',
      name: 'Morning Dew',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_fast_ally_heal',
          name: 'Morning Dew',
          icon: './assets/images/Empty.png',
          priority: 200,
          castTime: 100,
          actionClass: 'Ability',
          actionType: 'Harmless',
          actionStyle: 'Magic',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_fast_heal_35',
              type: 'Heal',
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
              intensity: 35,
              force: 'Grass',
              canCrit: false,
            },
          ],
        },
      ],
    };
    const fastStunSkill: SkillDef = {
      id: 'sk_fast_stun',
      name: 'Interrupt Bolt',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_fast_stun',
          name: 'Interrupt Bolt',
          icon: './assets/images/Empty.png',
          priority: 300,
          castTime: 100,
          actionClass: 'Ability',
          actionType: 'Harmful',
          actionStyle: 'Magic',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_fast_stun_1',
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
    db.skills.push(fastHealSkill, fastStunSkill);

    addNeutralDummyHero(db, 'hero_healer', 'Fast Healer', 90, 200, { qSkillId: fastHealSkill.id });
    addNeutralDummyHero(db, 'hero_dummy', 'Target Dummy', 40, 300);

    // Scenario A: Completed Solar Beam releases stored healing as Grass damage
    const startA = createBattleState(['hero_bulbasaur', 'hero_healer'], ['hero_dummy'], db, 707);
    const bulbaId = startA.state.livingIds.find((id) => startA.state.characters[id].defId === 'hero_bulbasaur')!;
    const healerId = startA.state.livingIds.find((id) => startA.state.characters[id].defId === 'hero_healer')!;
    const dummyId = startA.state.livingIds.find((id) => startA.state.characters[id].defId === 'hero_dummy')!;

    // Bulbasaur (Speed 100) reaches 1000 Momentum first
    let sA = advanceAtbUntilNextHumanTurn(startA.state, db, { stopForAllHeroes: true }).state;
    expect(sA.awaitingOrderForId).toBe(bulbaId);

    // Bulbasaur begins R (Solar Beam): castTime 0 gather immediately applies buff_solar_charge; release cast is 2000
    sA = submitActionOrder(sA, { characterInstanceId: bulbaId, aimId: dummyId, act: 'R', decision: 1 }, db, {
      stopForAllHeroes: true,
    }).state;
    expect(sA.characters[bulbaId].buffs.some((b) => b.defId === 'buff_solar_charge')).toBe(true);
    expect(sA.characters[bulbaId].activeCast?.totalCastTime).toBe(2000);

    // Advance until Healer acts while Bulbasaur is charging Solar Beam
    if (sA.awaitingOrderForId !== healerId) {
      sA = advanceAtbUntilNextHumanTurn(sA, db, { stopForAllHeroes: true }).state;
    }
    expect(sA.awaitingOrderForId).toBe(healerId);
    sA = submitActionOrder(sA, { characterInstanceId: healerId, aimId: bulbaId, act: 'Q', decision: 1 }, db, {
      stopForAllHeroes: true,
    }).state;

    // Step ATB until Solar Beam completes (i.e. Bulbasaur.activeCast becomes null)
    let guard = 0;
    let maxStoredObserved = 0;
    while (sA.characters[bulbaId].activeCast && guard++ < 25) {
      const chargeBuff = sA.characters[bulbaId].buffs.find((b) => b.defId === 'buff_solar_charge');
      if (chargeBuff?.vars?.storedHeal) {
        maxStoredObserved = Math.max(maxStoredObserved, chargeBuff.vars.storedHeal);
      }
      if (sA.awaitingOrderForId) {
        const actor = sA.characters[sA.awaitingOrderForId];
        sA = submitActionOrder(
          sA,
          { characterInstanceId: actor.instanceId, aimId: bulbaId, act: 'Q', decision: 1 },
          db,
          { stopForAllHeroes: true }
        ).state;
      } else {
        sA = advanceAtbUntilNextHumanTurn(sA, db, { stopForAllHeroes: true }).state;
      }
    }

    expect(maxStoredObserved).toBeGreaterThanOrEqual(35);
    expect(sA.characters[bulbaId].activeCast).toBeNull();
    expect(sA.characters[bulbaId].buffs.some((b) => b.defId === 'buff_solar_charge')).toBe(false);
    expect(300 - sA.characters[dummyId].status.Current_Life).toBeGreaterThanOrEqual(maxStoredObserved);

    // Scenario B: Stunning Bulbasaur mid-Solar Beam triggers CastInterrupted and removes buff_solar_charge
    addNeutralDummyHero(db, 'hero_stunner', 'Fast Stunner', 95, 200, { qSkillId: fastStunSkill.id });
    const startB = createBattleState(['hero_bulbasaur'], ['hero_stunner'], db, 808);
    const bulbaB = startB.state.livingIds.find((id) => startB.state.characters[id].defId === 'hero_bulbasaur')!;
    const stunnerB = startB.state.livingIds.find((id) => startB.state.characters[id].defId === 'hero_stunner')!;

    let sB = advanceAtbUntilNextHumanTurn(startB.state, db, { stopForAllHeroes: true }).state;
    expect(sB.awaitingOrderForId).toBe(bulbaB);
    sB = submitActionOrder(sB, { characterInstanceId: bulbaB, aimId: stunnerB, act: 'R', decision: 1 }, db, {
      stopForAllHeroes: true,
    }).state;
    expect(sB.characters[bulbaB].buffs.some((b) => b.defId === 'buff_solar_charge')).toBe(true);

    // Stunner acts next and casts Interrupt Bolt (100 castTime -> interrupts Bulbasaur's 2000 Solar Beam)
    if (sB.awaitingOrderForId !== stunnerB) {
      sB = advanceAtbUntilNextHumanTurn(sB, db, { stopForAllHeroes: true }).state;
    }
    expect(sB.awaitingOrderForId).toBe(stunnerB);
    sB = submitActionOrder(sB, { characterInstanceId: stunnerB, aimId: bulbaB, act: 'Q', decision: 1 }, db, {
      stopForAllHeroes: true,
    }).state;

    // Advance until Bulbasaur's Stun fires and interrupts Solar Beam
    let stepB = 0;
    while (sB.characters[bulbaB].activeCast && stepB++ < 15) {
      if (sB.awaitingOrderForId) {
        const actor = sB.characters[sB.awaitingOrderForId];
        sB = submitActionOrder(
          sB,
          { characterInstanceId: actor.instanceId, aimId: bulbaB, act: 'Q', decision: 1 },
          db,
          { stopForAllHeroes: true }
        ).state;
      } else {
        sB = advanceAtbUntilNextHumanTurn(sB, db, { stopForAllHeroes: true }).state;
      }
    }

    expect(sB.characters[bulbaB].activeCast).toBeNull();
    expect(sB.characters[bulbaB].buffs.some((b) => b.defId === 'buff_solar_charge')).toBe(false);
    expect(sB.characters[stunnerB].status.Current_Life).toBe(200);
  });

  it('preserves remaining stacked Denial turns when Vine Whip modifier buff is removed', () => {
    const db = cloneDb();
    const longDisarmSkill: SkillDef = {
      id: 'sk_long_disarm',
      name: 'Shackle',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_long_disarm',
          name: 'Shackle',
          icon: './assets/images/Empty.png',
          priority: 250,
          castTime: 100,
          actionClass: 'Ability',
          actionType: 'Harmful',
          actionStyle: 'Magic',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_long_disarm_5',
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
              intensity: 5,
              operation: 'Add',
              denial: 'Disarm',
              canCrit: false,
            },
          ],
        },
      ],
    };
    db.skills.push(longDisarmSkill);
    addNeutralDummyHero(db, 'hero_shackler', 'Shackler', 140, 200, { qSkillId: longDisarmSkill.id });
    addNeutralDummyHero(db, 'hero_dummy_a', 'Dummy A', 50, 200);
    addNeutralDummyHero(db, 'hero_dummy_b', 'Dummy B', 50, 200);

    const { state: s0 } = createBattleState(
      ['hero_bulbasaur', 'hero_shackler'],
      ['hero_dummy_a', 'hero_dummy_b'],
      db,
      909
    );
    const bulbaId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_bulbasaur')!;
    const shacklerId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_shackler')!;
    const dummyA = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_dummy_a')!;
    const dummyB = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_dummy_b')!;

    // Turn 1: Shackler applies 5t Disarm + Bulbasaur applies Vine Whip Disarm (Modifier +1) => 6 total, decrements to 5
    const s1 = submitTurn(
      s0,
      [
        { characterInstanceId: shacklerId, aimId: dummyA, act: 'Q', decision: 1 },
        { characterInstanceId: bulbaId, aimId: dummyA, act: 'Q', decision: 1 },
      ],
      db
    ).state;
    expect(s1.characters[dummyA].denial.Disarm).toBe(5);
    expect(s1.characters[dummyA].buffs.some((b) => b.defId === 'buff_vine_disarm')).toBe(true);

    // Turn 2: no Vine Whip / Shackle cast -> decrements to 4 (3 remaining timed + 1 from Vine Whip modifier)
    const s2 = submitTurn(
      s1,
      [
        { characterInstanceId: shacklerId, aimId: shacklerId, act: 'W', decision: 1 },
        { characterInstanceId: bulbaId, aimId: dummyB, act: 'E', decision: 1 },
      ],
      db
    ).state;
    expect(s2.characters[dummyA].denial.Disarm).toBe(4);

    // Turn 3: move Vine Whip to Dummy B (Root) -> removes Vine Whip Disarm modifier (-1), leaves 3 timed turns (decrements to 2 at end of Turn 3)
    const s3 = submitTurn(
      s2,
      [
        { characterInstanceId: shacklerId, aimId: shacklerId, act: 'W', decision: 1 },
        { characterInstanceId: bulbaId, aimId: dummyB, act: 'Q', decision: 4 },
      ],
      db
    ).state;
    expect(s3.characters[dummyA].buffs.some((b) => b.defId === 'buff_vine_disarm')).toBe(false);
    expect(s3.characters[dummyA].denial.Disarm).toBe(2);
  });

  it('supports multiple innate passive buffs on Minions and surfaces them in entity references and backlinks', () => {
    const db = cloneDb();
    db.buffs.push(
      {
        id: 'buff_test_innate_a',
        category: 'Buff',
        name: 'Innate Alpha',
        title: '',
        text: '',
        icon: './assets/images/Empty.png',
        links: [],
        duration: 0,
        stackable: false,
        permanent: true,
        unique: false,
        sealed: true,
        effects: [],
        triggers: [],
      },
      {
        id: 'buff_test_innate_b',
        category: 'Buff',
        name: 'Innate Beta',
        title: '',
        text: '',
        icon: './assets/images/Empty.png',
        links: [],
        duration: 0,
        stackable: false,
        permanent: true,
        unique: false,
        sealed: true,
        effects: [],
        triggers: [],
      }
    );

    const multiMinion = {
      ...db.minions.find((m) => m.id === 'minion_bulb')!,
      id: 'minion_multi_innate',
      name: 'Multi Bulb',
      innateBuffId: undefined,
      innateBuffIds: ['buff_test_innate_a', 'buff_test_innate_b'],
    };
    db.minions.push(multiMinion);
    expect(getMinionInnateBuffIds(multiMinion)).toEqual(['buff_test_innate_a', 'buff_test_innate_b']);

    const refs = collectEntityReferences(multiMinion, 'minions', db);
    expect(refs.some((r) => r.collection === 'buffs' && r.id === 'buff_test_innate_a')).toBe(true);
    expect(refs.some((r) => r.collection === 'buffs' && r.id === 'buff_test_innate_b')).toBe(true);

    const backlinks = collectBacklinks({ collection: 'buffs', id: 'buff_test_innate_a' }, db);
    expect(backlinks.some((b) => b.ref.collection === 'minions' && b.ref.id === 'minion_multi_innate' && b.via === 'Innate Buff')).toBe(true);

    const bulbBacklinks = collectBacklinks({ collection: 'buffs', id: 'buff_bulb_symbiosis' }, db);
    expect(bulbBacklinks.some((b) => b.ref.collection === 'minions' && b.ref.id === 'minion_bulb' && b.via === 'Innate Buff')).toBe(true);

    // Spawn the multi-innate minion in combat and verify both buffs are applied
    const spawnSkill: SkillDef = {
      id: 'sk_spawn_multi',
      name: 'Spawn Multi',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_spawn_multi',
          name: 'Spawn Multi',
          icon: './assets/images/Empty.png',
          priority: 100,
          castTime: 100,
          actionClass: 'Ability',
          actionType: 'Harmless',
          actionStyle: 'Morphing',
          caster: 'Self',
          target: 'Self',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_spawn_multi',
              type: 'Minion',
              classification: 'Instant',
              order: 0,
              absolutePriority: false,
              priority: 0,
              absoluteChance: true,
              chance: 100,
              accuracy: 100,
              caster: 'Caster',
              target: 'Self',
              decisionBound: 0,
              intensity: 1,
              operation: 'Add',
              entityId: 'minion_multi_innate',
            },
          ],
        },
      ],
    };
    db.skills.push(spawnSkill);
    addNeutralDummyHero(db, 'hero_summoner', 'Summoner', 120, 200, { qSkillId: spawnSkill.id });
    addNeutralDummyHero(db, 'hero_dummy', 'Dummy', 50, 200);

    const { state: s0 } = createBattleState(['hero_summoner'], ['hero_dummy'], db, 999);
    const summonerId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_summoner')!;
    const dummyId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_dummy')!;
    const s1 = submitTurn(s0, [{ characterInstanceId: summonerId, aimId: dummyId, act: 'Q', decision: 1 }], db).state;
    const spawned = Object.values(s1.characters).find((c) => c.defId === 'minion_multi_innate')!;
    expect(spawned).toBeDefined();
    expect(spawned.buffs.some((b) => b.defId === 'buff_test_innate_a')).toBe(true);
    expect(spawned.buffs.some((b) => b.defId === 'buff_test_innate_b')).toBe(true);
  });

  it('migrates v6 -> v7 fixing Bulb Symbiosis Overgrow condition and legacy Leech Seed Damage+Heal while preserving custom icons', () => {
    const legacyDb = cloneDb();
    legacyDb.version = 6;

    const sym = legacyDb.buffs.find((b) => b.id === 'buff_bulb_symbiosis')!;
    sym.icon = './assets/images/elements/CustomSym.png';
    sym.triggers = sym.triggers.filter((t) => t.id !== 'trig_symb_share_drain');
    const shareStatus = sym.triggers.find((t) => t.id === 'trig_symb_share_status')!;
    shareStatus.conditions.push({
      id: 'c_sym_s3',
      property: 'SourceElementId',
      operator: '!=',
      value: 'buff_overgrow',
    });

    const solar = legacyDb.buffs.find((b) => b.id === 'buff_solar_charge')!;
    solar.triggers = solar.triggers.filter((t) => t.id !== 'trig_solar_absorb_overheal');

    const leechField = legacyDb.fields.find((f) => f.id === 'field_leech_seed')!;
    leechField.icon = './assets/images/elements/CustomLeech.png';
    leechField.effects = [
      {
        id: 'fx_old_dmg',
        type: 'Damage',
        classification: 'Periodic',
        order: 0,
        absolutePriority: false,
        priority: 0,
        absoluteChance: true,
        chance: 100,
        accuracy: 100,
        caster: 'Caster',
        target: 'All',
        decisionBound: 0,
        intensity: 1,
        force: 'Grass',
      },
      {
        id: 'fx_old_heal',
        type: 'Heal',
        classification: 'Periodic',
        order: 1,
        absolutePriority: false,
        priority: 0,
        absoluteChance: true,
        chance: 100,
        accuracy: 100,
        caster: 'Caster',
        target: 'AllAlliedMinions',
        decisionBound: 0,
        intensity: 1,
        force: 'Grass',
      },
    ];

    const migrated = migrateDatabaseToLatest(legacyDb);
    expect(migrated.version).toBeGreaterThanOrEqual(7);

    const mSym = migrated.buffs.find((b) => b.id === 'buff_bulb_symbiosis')!;
    expect(mSym.icon).toBe('./assets/images/elements/CustomSym.png');
    expect(
      mSym.triggers
        .find((t) => t.id === 'trig_symb_share_status')
        ?.conditions.some((c) => c.property === 'SourceElementId' && c.value === 'buff_overgrow')
    ).toBe(false);
    expect(mSym.triggers.some((t) => t.id === 'trig_symb_share_drain')).toBe(true);

    const mSolar = migrated.buffs.find((b) => b.id === 'buff_solar_charge')!;
    expect(mSolar.triggers.some((t) => t.id === 'trig_solar_absorb_overheal')).toBe(true);

    const mLeech = migrated.fields.find((f) => f.id === 'field_leech_seed')!;
    expect(mLeech.icon).toBe('./assets/images/elements/CustomLeech.png');
    expect(mLeech.effects).toHaveLength(1);
    expect(mLeech.effects[0].type).toBe('Status');
    expect(mLeech.effects[0].operation).toBe('Steal');
    expect(mLeech.effects[0].statusKey).toBe('Current_Life');
  });
});
