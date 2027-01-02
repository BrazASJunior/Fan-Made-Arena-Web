import { describe, expect, it } from 'vitest';
import { createSeedDatabase } from '../../data/seedDatabase';
import { migrateDatabaseToLatest } from '../../db/localAdapter';
import type { GameDatabase, HeroDef, SkillDef } from '../../types/game';
import {
  advanceAtbUntilNextHumanTurn,
  computeCriticalParams,
  createBattleState,
  submitActionOrder,
  submitTurn,
} from '../battleEngine';

function cloneDb(): GameDatabase {
  return structuredClone(createSeedDatabase());
}

function addDummyHero(
  db: GameDatabase,
  id: string,
  name: string,
  maxHp = 300,
  speed = 50,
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
  const idleTraitId = `tr_idle_${id}`;
  db.skills.push(idleSkill);
  db.traits.push({
    id: idleTraitId,
    name: 'Idle',
    title: '',
    text: '',
    icon: './assets/images/Empty.png',
    links: [],
    actions: [],
  });
  const hero: HeroDef = {
    id,
    name,
    title: 'Dummy',
    text: '',
    icon: './assets/images/Empty.png',
    links: [],
    universeId: 'univ_custom',
    stats: { maximumLife: maxHp, currentLife: maxHp, minimumLife: 0, speed },
    traitId: idleTraitId,
    qSkillId: extraSkills.qSkillId ?? idleSkill.id,
    wSkillId: extraSkills.wSkillId ?? idleSkill.id,
    eSkillId: extraSkills.eSkillId ?? idleSkill.id,
    rSkillId: extraSkills.rSkillId ?? idleSkill.id,
  };
  db.heroes.push(hero);
  return hero;
}

function getPressure(ch: { buffs: Array<{ defId: string; charges: number }> }): number {
  return ch.buffs.find((b) => b.defId === 'buff_pressure')?.charges ?? 0;
}

describe('Squirtle Kit, Battle Statistics & Reusable Primitives', () => {
  it('sets Critical Power to +1%/pt (+100 Power = +150% crit bonus) and keeps Critical Potential at +1%/pt', () => {
    const db = cloneDb();
    addDummyHero(db, 'hero_dummy', 'Dummy', 200, 50);
    const { state } = createBattleState(['hero_squirtle'], ['hero_dummy'], db, 1);
    const sq = Object.values(state.characters).find((c) => c.defId === 'hero_squirtle')!;
    const dummy = Object.values(state.characters).find((c) => c.defId === 'hero_dummy')!;

    expect(computeCriticalParams(sq, dummy, state)).toEqual({ critChancePct: 0, critBonusMultiplier: 0.5 });

    sq.bonus.Critical = 50;
    sq.power.Critical = 100;
    const params = computeCriticalParams(sq, dummy, state);
    expect(params.critChancePct).toBe(50);
    expect(params.critBonusMultiplier).toBeCloseTo(1.5, 5);
  });

  it('Torrent reduces Physical Vulnerability by 20 and stores mitigated damage from defense, barrier, and protection into Pressure & Stats', () => {
    const db = cloneDb();
    const slashSkill: SkillDef = {
      id: 'sk_test_phys_slash',
      name: 'Heavy Slash',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_test_phys_slash',
          name: 'Heavy Slash',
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
              id: 'fx_test_phys_slash',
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
              intensity: 60,
              force: 'Slashing',
              canCrit: false,
            },
          ],
        },
      ],
    };
    db.skills.push(slashSkill);
    addDummyHero(db, 'hero_swordsman', 'Swordsman', 300, 100, { qSkillId: slashSkill.id });

    let { state } = createBattleState(['hero_squirtle'], ['hero_swordsman'], db, 5);
    let sq = Object.values(state.characters).find((c) => c.defId === 'hero_squirtle')!;
    const foe = Object.values(state.characters).find((c) => c.defId === 'hero_swordsman')!;

    expect(sq.buffs.some((b) => b.defId === 'buff_torrent' && b.sealed)).toBe(true);
    expect(sq.vulnerability.Slashing).toBe(-20);
    expect(sq.vulnerability.Crushing).toBe(-20);
    expect(sq.vulnerability.Fire).toBe(0);

    // 1. Defense mitigation: 60 * (100 / 120) = 50 -> 10 mitigated by defense -> +10 Pressure
    const r1 = submitTurn(
      state,
      [{ characterInstanceId: foe.instanceId, aimId: sq.instanceId, act: 'Q', decision: 0 }],
      db
    );
    state = r1.state;
    sq = state.characters[sq.instanceId];
    expect(sq.status.Current_Life).toBe(50);
    expect(getPressure(sq)).toBe(10);
    expect(state.stats[sq.instanceId].damageMitigatedByDefense).toBe(10);
    expect(state.stats[sq.instanceId].damageMitigatedTotal).toBe(10);

    // 2. Withdrawal Choice 1 (+50 Barrier & +50 Pressure) while foe waits, then get hit by 60 Slashing (50 after defense -> soaked by 50 barrier)
    sq.status.Current_Life = 100;
    const r2 = submitTurn(
      state,
      [
        { characterInstanceId: sq.instanceId, aimId: sq.instanceId, act: 'E', decision: 1 },
        { characterInstanceId: foe.instanceId, aimId: foe.instanceId, act: 'W', decision: 0 },
      ],
      db
    );
    state = r2.state;
    sq = state.characters[sq.instanceId];
    expect(getPressure(sq)).toBe(60);
    expect(sq.barriers.find((b) => b.defId === 'barrier_withdrawal')?.charges).toBe(50);

    // Temporarily put Idle on Squirtle's W so Squirtle doesn't re-cast Withdrawal in r3/r5
    const origSqW = sq.heroKit!.wSkillId;
    sq.heroKit!.wSkillId = `sk_idle_hero_swordsman`;
    const r3 = submitTurn(
      state,
      [
        { characterInstanceId: foe.instanceId, aimId: sq.instanceId, act: 'Q', decision: 0 },
        { characterInstanceId: sq.instanceId, aimId: sq.instanceId, act: 'W', decision: 0 },
      ],
      db
    );
    state = r3.state;
    sq = state.characters[sq.instanceId];
    sq.heroKit!.wSkillId = origSqW;
    // +10 defense +50 barrier = +60 Pressure (total 120)
    expect(getPressure(sq)).toBe(120);
    expect(state.stats[sq.instanceId].damageMitigatedByBarrier).toBe(50);
    expect(state.stats[sq.instanceId].barrierBroken).toBe(1);
    expect(state.stats[foe.instanceId].damageDealt).toBe(50);
    expect(state.stats[foe.instanceId].barrierDamageDealt).toBe(50);

    // 3. Protection mitigation: Withdrawal Choice 4 (Refuge) while foe waits, then Refuge blocks Melee Attack (60 prevented -> +60 Pressure!)
    const r4 = submitTurn(
      state,
      [
        { characterInstanceId: sq.instanceId, aimId: sq.instanceId, act: 'E', decision: 4 },
        { characterInstanceId: foe.instanceId, aimId: foe.instanceId, act: 'W', decision: 0 },
      ],
      db
    );
    state = r4.state;
    sq = state.characters[sq.instanceId];
    expect(sq.barriers).toHaveLength(0);
    expect(getPressure(sq)).toBe(120); // Choice 4 grants NO pressure

    sq.heroKit!.wSkillId = `sk_idle_hero_swordsman`;
    const r5 = submitTurn(
      state,
      [
        { characterInstanceId: foe.instanceId, aimId: sq.instanceId, act: 'Q', decision: 0 },
        { characterInstanceId: sq.instanceId, aimId: sq.instanceId, act: 'W', decision: 0 },
      ],
      db
    );
    state = r5.state;
    sq = state.characters[sq.instanceId];
    sq.heroKit!.wSkillId = origSqW;
    expect(getPressure(sq)).toBe(180);
    expect(state.stats[sq.instanceId].damageMitigatedByProtection).toBe(60);
    expect(state.stats[sq.instanceId].actionsBlockedByProtection).toBe(1);
    expect(state.stats[sq.instanceId].damageMitigatedTotal).toBe(130);
  });

  it('Rapid Spin cleanses debuffs only, scales Shocking damage with skillStreak, and keeps stance until Action 2 resolves', () => {
    const db = cloneDb();
    addDummyHero(db, 'hero_dummy', 'Dummy', 400, 10);

    let { state } = createBattleState(['hero_squirtle'], ['hero_dummy'], db, 9);
    let sq = Object.values(state.characters).find((c) => c.defId === 'hero_squirtle')!;
    const dummy = Object.values(state.characters).find((c) => c.defId === 'hero_dummy')!;

    // Give Squirtle a debuff (Flamethrower Burn) and a buff (Pressure x40)
    sq.buffs.push(
      {
        instanceId: 'el_test_debuff',
        defId: 'buff_flamethrower_burn',
        category: 'Buff',
        name: 'Burn',
        icon: './assets/images/Empty.png',
        charges: 2,
        duration: 5,
        stackable: true,
        permanent: false,
        unique: false,
        polarity: 'debuff',
        casterId: dummy.instanceId,
        holderId: sq.instanceId,
        priority: 0,
        storage: [],
        appliedModifiers: [],
        triggers: [],
        periodicEffects: [],
      },
      {
        instanceId: 'el_test_pres',
        defId: 'buff_pressure',
        category: 'Buff',
        name: 'Pressure',
        icon: './assets/images/skills/Torrent.jpeg',
        charges: 40,
        duration: 0,
        stackable: true,
        permanent: true,
        unique: false,
        sealed: true,
        polarity: 'buff',
        casterId: sq.instanceId,
        holderId: sq.instanceId,
        priority: 0,
        storage: [],
        appliedModifiers: [],
        triggers: [],
        periodicEffects: [],
      }
    );

    // 1st Rapid Spin: cleanses debuff (NOT Pressure!), deals 2*1 = 2 Shocking dmg, does NOT consume Pressure
    sq.status.Momentum = 1000;
    const cast1 = submitActionOrder(
      state,
      { characterInstanceId: sq.instanceId, aimId: dummy.instanceId, act: 'Q', decision: 2 },
      db
    );
    const start1 = cast1.steps.find((s) => s.kind === 'cast_start' && s.casterId === sq.instanceId)!;
    // Pressure 40 -> Impact cast time remains 200 (protects for full spin window) and refunds floor(40 * 2.5) = +100 Momentum
    expect(start1.snapshot.characters[sq.instanceId].activeCast!.totalCastTime).toBe(200);
    // Stance Dispersing Twirl is UP during the cast
    expect(start1.snapshot.characters[sq.instanceId].buffs.some((b) => b.defId === 'buff_spin_twirl')).toBe(true);

    // After Action 2 resolves, stance fades cleanly, Pressure remains 40, and Momentum >= 100
    state = cast1.state;
    sq = state.characters[sq.instanceId];
    expect(sq.buffs.some((b) => b.defId === 'buff_flamethrower_burn')).toBe(false);
    expect(getPressure(sq)).toBe(40);
    expect(sq.status.Momentum).toBeGreaterThanOrEqual(100);
    expect(sq.buffs.some((b) => b.defId === 'buff_spin_twirl')).toBe(false);
    expect(state.characters[dummy.instanceId].status.Current_Life).toBe(398);

    // 2nd Rapid Spin in a row: streak = 2 -> deals 2*2 = 4 Shocking damage
    const r2 = submitTurn(
      state,
      [{ characterInstanceId: sq.instanceId, aimId: dummy.instanceId, act: 'Q', decision: 1 }],
      db
    );
    expect(r2.state.characters[dummy.instanceId].status.Current_Life).toBe(394);
    expect(r2.state.characters[sq.instanceId].skillStreak).toBe(2);

    // Use Withdrawal -> resets streak; next Rapid Spin deals 2 again
    const r3 = submitTurn(
      r2.state,
      [{ characterInstanceId: sq.instanceId, aimId: sq.instanceId, act: 'E', decision: 1 }],
      db
    );
    const r4 = submitTurn(
      r3.state,
      [{ characterInstanceId: sq.instanceId, aimId: dummy.instanceId, act: 'Q', decision: 1 }],
      db
    );
    expect(r4.state.characters[dummy.instanceId].status.Current_Life).toBe(392);
    expect(r4.state.characters[sq.instanceId].skillStreak).toBe(1);
  });

  it('Hydro Pump supports Increase the flow (min 1 cast/shot), Thin the jet (+1 Crit Pow/Pot per Pressure for cast only), and Lift up (Water Power + effectiveSequence duration)', () => {
    const db = cloneDb();
    addDummyHero(db, 'hero_dummy', 'Dummy', 500, 10);

    const makeSqWithPressure = (pressure: number) => {
      const s = createBattleState(['hero_squirtle'], ['hero_dummy'], db, 22).state;
      const sq = Object.values(s.characters).find((c) => c.defId === 'hero_squirtle')!;
      sq.buffs.push({
        instanceId: 'el_test_p',
        defId: 'buff_pressure',
        category: 'Buff',
        name: 'Pressure',
        icon: './assets/images/skills/Torrent.jpeg',
        charges: pressure,
        duration: 0,
        stackable: true,
        permanent: true,
        unique: false,
        sealed: true,
        polarity: 'buff',
        casterId: sq.instanceId,
        holderId: sq.instanceId,
        priority: 0,
        storage: [],
        appliedModifiers: [],
        triggers: [],
        periodicEffects: [],
      });
      return s;
    };

    // 1. Increase the flow with 150 Pressure -> castTime per shot clamped to min 1 (10x1 = 10 total), Pressure consumed
    const flowState = makeSqWithPressure(150);
    const sqF = Object.values(flowState.characters).find((c) => c.defId === 'hero_squirtle')!;
    const dF = Object.values(flowState.characters).find((c) => c.defId === 'hero_dummy')!;
    sqF.status.Momentum = 1000;
    const flowRes = submitActionOrder(
      flowState,
      { characterInstanceId: sqF.instanceId, aimId: dF.instanceId, act: 'W', decision: 1 },
      db
    );
    const flowStart = flowRes.steps.find((s) => s.kind === 'cast_start' && s.casterId === sqF.instanceId)!;
    expect(flowStart.snapshot.characters[sqF.instanceId].activeCast!.actions).toHaveLength(10);
    expect(flowStart.snapshot.characters[sqF.instanceId].activeCast!.totalCastTime).toBe(10);
    expect(getPressure(flowRes.state.characters[sqF.instanceId])).toBe(0);

    // 2. Thin the jet with 100 Pressure -> +100 Crit Power & +100 Crit Potential during cast, fades on castEnd
    const thinState = makeSqWithPressure(100);
    const sqT = Object.values(thinState.characters).find((c) => c.defId === 'hero_squirtle')!;
    const dT = Object.values(thinState.characters).find((c) => c.defId === 'hero_dummy')!;
    sqT.status.Momentum = 1000;
    const thinRes = submitActionOrder(
      thinState,
      { characterInstanceId: sqT.instanceId, aimId: dT.instanceId, act: 'W', decision: 2 },
      db
    );
    const thinStart = thinRes.steps.find((s) => s.kind === 'cast_start' && s.casterId === sqT.instanceId)!;
    expect(thinStart.snapshot.characters[sqT.instanceId].power.Critical).toBe(100);
    expect(thinStart.snapshot.characters[sqT.instanceId].bonus.Critical).toBe(100);
    // All 10 shots guaranteed crit at +150% (2 * 2.5 = 5 dmg per shot = 50 total)
    expect(thinRes.state.characters[dT.instanceId].status.Current_Life).toBe(450);
    // Buff fades cleanly when cast finishes
    expect(thinRes.state.characters[sqT.instanceId].buffs.some((b) => b.defId === 'buff_hydro_thin_jet')).toBe(false);
    expect(thinRes.state.characters[sqT.instanceId].power.Critical).toBe(0);
    expect(thinRes.state.stats[sqT.instanceId].critsLanded).toBe(10);

    // 3a. Lift up with 0 Pressure -> base 2 dmg/turn for 5 turns (4 after end-of-turn tick)
    const liftZeroState = makeSqWithPressure(0);
    const sqL0 = Object.values(liftZeroState.characters).find((c) => c.defId === 'hero_squirtle')!;
    const dL0 = Object.values(liftZeroState.characters).find((c) => c.defId === 'hero_dummy')!;
    const liftZeroRes = submitTurn(
      liftZeroState,
      [{ characterInstanceId: sqL0.instanceId, aimId: dL0.instanceId, act: 'W', decision: 3 }],
      db
    );
    const stream0 = liftZeroRes.state.characters[dL0.instanceId].buffs.find((b) => b.defId === 'buff_hydro_stream');
    expect(stream0).toBeDefined();
    expect(stream0!.charges).toBe(2);
    expect(stream0!.duration).toBe(4); // 5 - 1 end-of-turn tick

    // 3b. Lift up with 100 Pressure (+100% Water Power -> 2 * 2 = 4 charges/dmg per turn, 5 + floor(100/20) = 10t -> 9t after tick)
    const liftState = makeSqWithPressure(100);
    const sqL = Object.values(liftState.characters).find((c) => c.defId === 'hero_squirtle')!;
    const dL = Object.values(liftState.characters).find((c) => c.defId === 'hero_dummy')!;
    const liftRes = submitTurn(
      liftState,
      [{ characterInstanceId: sqL.instanceId, aimId: dL.instanceId, act: 'W', decision: 3 }],
      db
    );
    const stream = liftRes.state.characters[dL.instanceId].buffs.find((b) => b.defId === 'buff_hydro_stream');
    expect(stream).toBeDefined();
    expect(stream!.charges).toBe(4);
    expect(stream!.duration).toBe(9); // 10 - 1 end-of-turn tick
    expect(getPressure(liftRes.state.characters[sqL.instanceId])).toBe(0);
    expect(liftRes.state.characters[sqL.instanceId].buffs.some((b) => b.defId === 'buff_hydro_lift_power')).toBe(false);
    expect(liftRes.state.characters[sqL.instanceId].power.Water).toBe(0);
  });

  it('Surf creates independent non-stacking waves (3/2/1/immediate), triggers Harmful Magic Ability blocked by Ward feeding Torrent, and cancels if destroyed', () => {
    const db = cloneDb();
    addDummyHero(db, 'hero_dummy', 'Dummy', 400, 10);

    let { state } = createBattleState(['hero_squirtle'], ['hero_dummy'], db, 33);
    let sq = Object.values(state.characters).find((c) => c.defId === 'hero_squirtle')!;
    const dummy = Object.values(state.characters).find((c) => c.defId === 'hero_dummy')!;

    // 1. 0 Pressure -> 3-turn field; cast twice -> 2 independent fields coexist!
    const t1 = submitTurn(
      state,
      [{ characterInstanceId: sq.instanceId, aimId: sq.instanceId, act: 'R', decision: 0 }],
      db
    );
    const t2 = submitTurn(
      t1.state,
      [{ characterInstanceId: sq.instanceId, aimId: sq.instanceId, act: 'R', decision: 0 }],
      db
    );
    const surfFields = t2.state.activeFields.filter((f) => f.defId === 'field_surf_wave');
    expect(surfFields).toHaveLength(2);
    expect(surfFields.map((f) => f.duration).sort()).toEqual([1, 2]);

    // Test Surf + Ward cleanly using a direct Ward buff active at world turn expiry:
    const wardState = structuredClone(t2.state);
    const sqW = wardState.characters[sq.instanceId];
    sqW.protection.Ward = 2;
    const dBefore = wardState.characters[dummy.instanceId].status.Current_Life;
    const sBefore = sqW.status.Current_Life;
    const tCrash = submitTurn(
      wardState,
      [{ characterInstanceId: sqW.instanceId, aimId: sqW.instanceId, act: 'E', decision: 1 }],
      db
    );
    expect(tCrash.state.characters[dummy.instanceId].status.Current_Life).toBe(dBefore - 20);
    expect(tCrash.state.characters[sqW.instanceId].status.Current_Life).toBe(sBefore);
    expect(getPressure(tCrash.state.characters[sqW.instanceId])).toBe(70); // 50 from Withdrawal + 20 from Ward blocking Surf!
    expect(tCrash.state.activeFields.filter((f) => f.defId === 'field_surf_wave')).toHaveLength(1);

    // 2. Destroying a Surf Field early cancels it (no detonation!)
    const destroySkill: SkillDef = {
      id: 'sk_test_destroy_surf',
      name: 'Calm Waters',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_test_destroy_surf',
          name: 'Calm Waters',
          icon: './assets/images/Empty.png',
          priority: 100,
          castTime: 0,
          actionClass: 'Ability',
          actionType: 'Harmful',
          actionStyle: 'Magic',
          caster: 'Self',
          target: 'Self',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_test_destroy_surf',
              type: 'Field',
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
              operation: 'Remove',
              elementSelector: 'Static',
              entityId: 'field_surf_wave',
            },
          ],
        },
      ],
    };
    db.skills.push(destroySkill);
    tCrash.state.characters[dummy.instanceId].heroKit!.qSkillId = destroySkill.id;
    const dHpBefore = tCrash.state.characters[dummy.instanceId].status.Current_Life;
    const tDestroy = submitTurn(
      tCrash.state,
      [{ characterInstanceId: dummy.instanceId, aimId: dummy.instanceId, act: 'Q', decision: 0 }],
      db
    );
    expect(tDestroy.state.activeFields.filter((f) => f.defId === 'field_surf_wave')).toHaveLength(0);
    expect(tDestroy.state.characters[dummy.instanceId].status.Current_Life).toBe(dHpBefore);

    // 3. At 200+ Pressure, Surf hits everyone IMMEDIATELY (no field created)
    const sqInst = tDestroy.state.characters[sq.instanceId];
    const pres = sqInst.buffs.find((b) => b.defId === 'buff_pressure')!;
    pres.charges = 200;
    const dHpPre200 = tDestroy.state.characters[dummy.instanceId].status.Current_Life;
    const t200 = submitTurn(
      tDestroy.state,
      [{ characterInstanceId: sqInst.instanceId, aimId: sqInst.instanceId, act: 'R', decision: 0 }],
      db
    );
    expect(t200.state.activeFields.filter((f) => f.defId === 'field_surf_wave')).toHaveLength(0);
    expect(t200.state.characters[dummy.instanceId].status.Current_Life).toBe(dHpPre200 - 20);
  });

  it('migrates v5 -> v6 non-destructively preserving custom edits on Charmander & Bulbasaur', () => {
    const v5Db = cloneDb();
    v5Db.version = 5;
    v5Db.heroes.find((h) => h.id === 'hero_charmander')!.icon = './assets/images/characters/CustomChar.png';
    v5Db.heroes = v5Db.heroes.filter((h) => h.id !== 'hero_squirtle');
    v5Db.traits = v5Db.traits.filter((t) => t.id !== 'trait_torrent');
    v5Db.skills = v5Db.skills.filter((s) => !['skill_rapid_spin', 'skill_hydro_pump', 'skill_withdrawal', 'skill_surf'].includes(s.id));
    v5Db.fields = v5Db.fields.filter((f) => f.id !== 'field_surf_wave');
    const poke = v5Db.universes.find((u) => u.id === 'univ_pokemon')!;
    poke.links = poke.links.filter((l) => l.id !== 'hero_squirtle');

    const migrated = migrateDatabaseToLatest(v5Db);
    expect(migrated.version).toBeGreaterThanOrEqual(6);
    expect(migrated.heroes.find((h) => h.id === 'hero_charmander')?.icon).toBe('./assets/images/characters/CustomChar.png');
    expect(migrated.heroes.find((h) => h.id === 'hero_squirtle')).toBeDefined();
    expect(migrated.universes.find((u) => u.id === 'univ_pokemon')?.links.some((l) => l.id === 'hero_squirtle')).toBe(true);
  });

  it('Surf -> Withdrawal combo keeps Shell Barrier active through Surf Wave crash and feeds Torrent Pressure', () => {
    const db = cloneDb();
    addDummyHero(db, 'hero_dummy', 'Dummy', 400, 10);

    const { state: s0 } = createBattleState(['hero_squirtle'], ['hero_dummy'], db, 77);
    const sqId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_squirtle')!;
    const dummyId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_dummy')!;

    // Turn 1: Cast Surf (0 Pressure -> 3-turn field, decrements to 2)
    const t1 = submitTurn(s0, [{ characterInstanceId: sqId, aimId: sqId, act: 'R', decision: 0 }], db).state;
    expect(t1.activeFields.filter((f) => f.defId === 'field_surf_wave')).toHaveLength(1);
    expect(t1.activeFields[0].duration).toBe(2);

    // Force wave to expire on the very next World Turn tick and use Withdrawal (Full Shell: +50 Barrier & +50 Pressure)
    t1.activeFields[0].duration = 1;
    t1.characters[sqId].status.Momentum = 1000;
    const sqHpBefore = t1.characters[sqId].status.Current_Life;
    const dHpBefore = t1.characters[dummyId].status.Current_Life;
    const afterWithdraw = submitActionOrder(
      t1,
      { characterInstanceId: sqId, aimId: sqId, act: 'E', decision: 1 },
      db,
      { stopForAllHeroes: true }
    ).state;

    // Advance ATB if the World Turn tick hasn't fired yet
    let cur = afterWithdraw;
    let guard = 0;
    while (cur.activeFields.some((f) => f.defId === 'field_surf_wave') && guard++ < 10) {
      if (cur.awaitingOrderForId === dummyId) {
        cur = submitActionOrder(
          cur,
          { characterInstanceId: dummyId, aimId: dummyId, act: 'Q', decision: 0 },
          db,
          { stopForAllHeroes: true }
        ).state;
      } else if (cur.awaitingOrderForId === sqId) {
        break;
      } else {
        cur = advanceAtbUntilNextHumanTurn(cur, db, { stopForAllHeroes: true }).state;
      }
    }

    // Surf Wave crashed cleanly into Squirtle's active Shell Barrier (50 -> 30), 0 HP lost, Torrent +20 Pressure (50 -> 70)
    expect(cur.activeFields.some((f) => f.defId === 'field_surf_wave')).toBe(false);
    const shellAfter = cur.characters[sqId].barriers.find((b) => b.defId === 'barrier_withdrawal');
    expect(shellAfter?.charges).toBe(30);
    expect(cur.characters[sqId].status.Current_Life).toBe(sqHpBefore);
    expect(getPressure(cur.characters[sqId])).toBe(70);
    expect(cur.characters[dummyId].status.Current_Life).toBe(dHpBefore - 20);

    // Next real action by Squirtle fades Shell Barrier as intended
    cur.characters[sqId].status.Momentum = 1000;
    const afterNextAct = submitActionOrder(
      cur,
      { characterInstanceId: sqId, aimId: dummyId, act: 'Q', decision: 1 },
      db,
      { stopForAllHeroes: true }
    ).state;
    expect(afterNextAct.characters[sqId].barriers.some((b) => b.defId === 'barrier_withdrawal')).toBe(false);
  });

  it('migrates v7 -> v8 updating Hydro Pump Lift Up duration formula while preserving custom edits', () => {
    const v7Db = cloneDb();
    v7Db.version = 7;
    const hydro = v7Db.skills.find((s) => s.id === 'skill_hydro_pump')!;
    hydro.icon = './assets/images/skills/CustomHydro.png';
    const liftAct = hydro.actions.find((a) => a.id === 'act_hydro_lift_stream')!;
    const liftFx = liftAct.effects.find((f) => f.id === 'fx_hydro_lift_stream')!;
    liftFx.durationFormula = { mode: 'expr', expression: 'effectiveSequence(10)' };

    const migrated = migrateDatabaseToLatest(v7Db);
    expect(migrated.version).toBeGreaterThanOrEqual(8);
    const mHydro = migrated.skills.find((s) => s.id === 'skill_hydro_pump')!;
    expect(mHydro.icon).toBe('./assets/images/skills/CustomHydro.png');
    const mFx = mHydro.actions
      .find((a) => a.id === 'act_hydro_lift_stream')!
      .effects.find((f) => f.id === 'fx_hydro_lift_stream')!;
    expect(mFx.durationFormula?.mode).toBe('expr');
    if (mFx.durationFormula?.mode === 'expr') {
      expect(mFx.durationFormula.expression).toBe(
        "5 + floor(buffStacks(caster, 'buff_hydro_lift_power') / 20)"
      );
    }
  });
});
