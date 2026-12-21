import { describe, expect, it } from 'vitest';
import { createSeedDatabase } from '../../data/seedDatabase';
import { migrateDatabaseToLatest } from '../../db/localAdapter';
import type { GameDatabase, HeroDef, SkillDef } from '../../types/game';
import {
  createBattleState,
  getEffectiveForceStat,
  submitActionOrder,
  submitTurn,
} from '../battleEngine';
import { FORCE_META } from '../taxonomy';

function cloneDb(): GameDatabase {
  return structuredClone(createSeedDatabase());
}

function addDummyHero(
  db: GameDatabase,
  id: string,
  name: string,
  maxHp = 200,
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

describe('Charmander Kit & Reusable Engine Primitives', () => {
  it('Vital Flame grants +50 Fire Power at 100% HP and multiplies raw Fire Power (even negative) by current HP %', () => {
    const db = cloneDb();
    addDummyHero(db, 'hero_dummy', 'Dummy', 200, 50);

    const { state } = createBattleState(['hero_charmander'], ['hero_dummy'], db, 42);
    const char = Object.values(state.characters).find((c) => c.defId === 'hero_charmander')!;

    expect(char.buffs.some((b) => b.defId === 'buff_vital_flame' && b.sealed)).toBe(true);
    expect(char.power.Fire).toBe(50);
    expect(getEffectiveForceStat(state, char, 'Power', 'Fire')).toBeCloseTo(50, 5);

    // At 50% HP, +50 raw Fire Power scales live to +25
    char.status.Current_Life = 50;
    expect(getEffectiveForceStat(state, char, 'Power', 'Fire')).toBeCloseTo(25, 5);

    // Negative raw Fire Power also scales by HP %
    char.power.Fire = -40;
    expect(getEffectiveForceStat(state, char, 'Power', 'Fire')).toBeCloseTo(-20, 5);
  });

  it('Flamethrower executes 5 sequential casts (50..250), stacks burn, and refreshes 5-turn duration', () => {
    const db = cloneDb();
    addDummyHero(db, 'hero_dummy', 'Dummy', 300, 10);

    let { state } = createBattleState(['hero_charmander'], ['hero_dummy'], db, 7);
    const char = Object.values(state.characters).find((c) => c.defId === 'hero_charmander')!;
    const dummy = Object.values(state.characters).find((c) => c.defId === 'hero_dummy')!;

    char.status.Momentum = 1000;
    const castRes = submitActionOrder(
      state,
      { characterInstanceId: char.instanceId, aimId: dummy.instanceId, act: 'W', decision: 0 },
      db
    );
    const castStartStep = castRes.steps.find((s) => s.kind === 'cast_start' && s.casterId === char.instanceId)!;
    expect(castStartStep).toBeTruthy();
    const startedCast = castStartStep.snapshot.characters[char.instanceId].activeCast!;
    expect(startedCast.actions).toHaveLength(5);
    expect(startedCast.actions.map((a) => a.castTime)).toEqual([50, 100, 150, 200, 250]);
    expect(startedCast.totalCastTime).toBe(250);

    // Resolve synchronously via submitTurn to verify stacking & 5-turn duration refresh
    const turn1 = submitTurn(
      createBattleState(['hero_charmander'], ['hero_dummy'], db, 7).state,
      [{ characterInstanceId: char.instanceId, aimId: dummy.instanceId, act: 'W', decision: 0 }],
      db
    );
    const d1 = Object.values(turn1.state.characters).find((c) => c.defId === 'hero_dummy')!;
    const burn1 = d1.buffs.find((b) => b.defId === 'buff_flamethrower_burn');
    expect(burn1).toBeDefined();
    expect(burn1!.charges).toBe(5);
    // Duration decremented from 5 -> 4 at end of Turn 1
    expect(burn1!.duration).toBe(4);

    // Re-apply Flamethrower on Turn 2: stacks -> 10, duration refreshes to 5 then ticks down to 4
    const c2 = Object.values(turn1.state.characters).find((c) => c.defId === 'hero_charmander')!;
    const turn2 = submitTurn(
      turn1.state,
      [{ characterInstanceId: c2.instanceId, aimId: d1.instanceId, act: 'W', decision: 0 }],
      db
    );
    const d2 = Object.values(turn2.state.characters).find((c) => c.defId === 'hero_dummy')!;
    const burn2 = d2.buffs.find((b) => b.defId === 'buff_flamethrower_burn');
    expect(burn2!.charges).toBe(10);
    expect(burn2!.duration).toBe(4);
  });

  it('Dragon Claw strikes twice (100, 200) and converts all periodic damage on target (any force) into Fire damage', () => {
    const db = cloneDb();
    addDummyHero(db, 'hero_dummy', 'Dummy', 500, 10);

    const base = createBattleState(['hero_charmander'], ['hero_dummy'], db, 12).state;
    const char = Object.values(base.characters).find((c) => c.defId === 'hero_charmander')!;
    const dummy = Object.values(base.characters).find((c) => c.defId === 'hero_dummy')!;

    // No periodic damage on target -> only 2x 5 Slashing = 10 total damage
    const cleanTurn = submitTurn(
      base,
      [{ characterInstanceId: char.instanceId, aimId: dummy.instanceId, act: 'Q', decision: 0 }],
      db
    );
    const dClean = Object.values(cleanTurn.state.characters).find((c) => c.defId === 'hero_dummy')!;
    expect(dClean.status.Current_Life).toBe(490);
    expect(cleanTurn.steps.some((s) => s.summary.includes('(Fire) damage'))).toBe(false);

    // Apply both Flamethrower Burn (5 stacks * 1 Fire = 5) and Chaos Strike (1 * 10 Slashing+Soul = 10) => 15 periodic damage
    const dotBase = createBattleState(['hero_charmander'], ['hero_dummy'], db, 12).state;
    const cDot = Object.values(dotBase.characters).find((c) => c.defId === 'hero_charmander')!;
    const dDot = Object.values(dotBase.characters).find((c) => c.defId === 'hero_dummy')!;
    dDot.buffs.push(
      {
        instanceId: 'el_test_burn',
        defId: 'buff_flamethrower_burn',
        category: 'Buff',
        name: 'Flamethrower Burn',
        icon: './assets/images/Empty.png',
        charges: 5,
        duration: 5,
        stackable: true,
        permanent: false,
        unique: false,
        casterId: cDot.instanceId,
        holderId: dDot.instanceId,
        priority: 0,
        storage: [],
        appliedModifiers: [],
        triggers: [],
        periodicEffects: [
          {
            id: 'fx_t_burn',
            type: 'Damage',
            classification: 'Periodic',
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
            force: 'Fire',
          },
        ],
      },
      {
        instanceId: 'el_test_chaos',
        defId: 'buff_chaos_strike',
        category: 'Buff',
        name: 'Chaos Strike',
        icon: './assets/images/Empty.png',
        charges: 1,
        duration: 0,
        stackable: false,
        permanent: true,
        unique: true,
        casterId: cDot.instanceId,
        holderId: dDot.instanceId,
        priority: 0,
        storage: [],
        appliedModifiers: [],
        triggers: [],
        periodicEffects: [
          {
            id: 'fx_t_chaos',
            type: 'Damage',
            classification: 'Periodic',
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
            force: 'Slashing',
            secondaryForce: 'Soul',
          },
        ],
      }
    );

    const dotTurn = submitTurn(
      dotBase,
      [{ characterInstanceId: cDot.instanceId, aimId: dDot.instanceId, act: 'Q', decision: 0 }],
      db
    );
    const fireHits = dotTurn.steps.filter((s) => s.summary.includes('Dragon Claw') && s.summary.includes('(Fire) damage'));
    expect(fireHits).toHaveLength(2);
    // 15 periodic damage * 1.5 (Vital Flame +50 Fire Power at 100% HP) = 23 Fire damage per hit
    expect(fireHits[0].summary).toContain('23 (Fire) damage');
  });

  it('Light Up runs 10x and builds a Decaying 1-turn buff that drops 1 stack per turn', () => {
    const db = cloneDb();
    addDummyHero(db, 'hero_dummy', 'Dummy', 500, 10);

    const { state } = createBattleState(['hero_charmander'], ['hero_dummy'], db, 99);
    const char = Object.values(state.characters).find((c) => c.defId === 'hero_charmander')!;
    const dummy = Object.values(state.characters).find((c) => c.defId === 'hero_dummy')!;

    // Lower HP so Light Up heals are visibly recorded
    char.status.Current_Life = 80;

    // Turn 1: Light Up adds 10 stacks (+10 Fire Power, 1t Decaying). End of Turn 1 decays 10 -> 9 stacks (+9 Fire Power, duration reset to 1)
    const t1 = submitTurn(
      state,
      [{ characterInstanceId: char.instanceId, aimId: char.instanceId, act: 'E', decision: 0 }],
      db
    );
    const c1 = Object.values(t1.state.characters).find((c) => c.defId === 'hero_charmander')!;
    const light1 = c1.buffs.find((b) => b.defId === 'buff_light_up');
    expect(light1).toBeDefined();
    expect(light1!.charges).toBe(9);
    expect(light1!.duration).toBe(1);
    expect(c1.power.Fire).toBe(59); // 50 from Vital Flame + 9 remaining from Light Up
    expect(c1.status.Current_Life).toBeGreaterThan(80);

    // Turn 2 (idle wait): decays 9 -> 8 stacks (+8 Fire Power)
    const t2 = submitTurn(
      t1.state,
      [{ characterInstanceId: c1.instanceId, aimId: dummy.instanceId, act: 'R', decision: 2 }],
      db
    );
    const c2 = Object.values(t2.state.characters).find((c) => c.defId === 'hero_charmander')!;
    const light2 = c2.buffs.find((b) => b.defId === 'buff_light_up');
    expect(light2!.charges).toBe(8);
    expect(light2!.duration).toBe(1);
    expect(c2.power.Fire).toBe(58);

    // Force down to 1 stack -> next turn fades cleanly back to 50 Fire Power
    light2!.charges = 1;
    light2!.appliedModifiers = light2!.appliedModifiers.slice(0, 1);
    c2.power.Fire = 51;
    const t3 = submitTurn(
      t2.state,
      [{ characterInstanceId: c2.instanceId, aimId: c2.instanceId, act: 'R', decision: 2 }],
      db
    );
    const c3 = Object.values(t3.state.characters).find((c) => c.defId === 'hero_charmander')!;
    expect(c3.buffs.find((b) => b.defId === 'buff_light_up')).toBeUndefined();
    expect(c3.power.Fire).toBe(50);
  });

  it('Hothead Temper switches freely even from Stubborn (self-cast skips own Insurgency), while allies are still blocked by Retreat', () => {
    const db = cloneDb();
    const allyMeleeHeal: SkillDef = {
      id: 'sk_ally_melee_heal',
      name: 'Bandage Jab',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_ally_melee_heal',
          name: 'Bandage Jab',
          icon: './assets/images/Empty.png',
          priority: 100,
          castTime: 0,
          actionClass: 'Attack',
          actionType: 'Unarmed',
          actionStyle: 'Melee',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_ally_melee_heal',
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
              intensity: 20,
              force: 'Grass',
            },
          ],
        },
      ],
    };
    db.skills.push(allyMeleeHeal);
    addDummyHero(db, 'hero_ally', 'Ally Medic', 200, 100, { qSkillId: allyMeleeHeal.id });
    addDummyHero(db, 'hero_dummy', 'Dummy', 200, 10);

    let { state } = createBattleState(['hero_charmander', 'hero_ally'], ['hero_dummy'], db, 55);
    let char = Object.values(state.characters).find((c) => c.defId === 'hero_charmander')!;
    const ally = Object.values(state.characters).find((c) => c.defId === 'hero_ally')!;

    // Switch to Stubborn (grants Insurgency, blocks Command Techniques)
    const r1 = submitTurn(
      state,
      [{ characterInstanceId: char.instanceId, aimId: char.instanceId, act: 'R', decision: 1 }],
      db
    );
    state = r1.state;
    char = state.characters[char.instanceId];
    expect(char.buffs.some((b) => b.defId === 'buff_temper_stubborn')).toBe(true);
    expect(char.protection.Insurgency).toBeGreaterThan(0);

    // Self-cast Hothead Temper (Own Command Technique) STILL SUCCEEDS and switches to Grumpy (grants Retreat)
    const r2 = submitTurn(
      state,
      [{ characterInstanceId: char.instanceId, aimId: char.instanceId, act: 'R', decision: 3 }],
      db
    );
    state = r2.state;
    char = state.characters[char.instanceId];
    expect(char.buffs.some((b) => b.defId === 'buff_temper_stubborn')).toBe(false);
    expect(char.buffs.some((b) => b.defId === 'buff_temper_grumpy')).toBe(true);
    expect(char.protection.Retreat).toBeGreaterThan(0);

    // Hurt Charmander, then have ally target him with a Melee Attack (even though it heals) -> MUST be blocked by Retreat!
    char.status.Current_Life = 50;
    const r3 = submitTurn(
      state,
      [{ characterInstanceId: ally.instanceId, aimId: char.instanceId, act: 'Q', decision: 0 }],
      db
    );
    const charAfter = r3.state.characters[char.instanceId];
    expect(charAfter.status.Current_Life).toBe(50);
    expect(r3.steps.some((s) => s.summary.includes('blocked by Retreat'))).toBe(true);
  });

  it('Obsessed doubles sequences (5->10, 2->4, 10->20), Grumpy halves rounding down (5->2, 2->1, 10->5), Stubborn halves cast time and randomizes targets', () => {
    const db = cloneDb();
    addDummyHero(db, 'hero_e1', 'Enemy A', 400, 10);
    addDummyHero(db, 'hero_e2', 'Enemy B', 400, 10);

    const startWithTemper = (decision: 1 | 2 | 3) => {
      const init = createBattleState(['hero_charmander'], ['hero_e1', 'hero_e2'], db, 123).state;
      const c = Object.values(init.characters).find((x) => x.defId === 'hero_charmander')!;
      const res = submitTurn(
        init,
        [{ characterInstanceId: c.instanceId, aimId: c.instanceId, act: 'R', decision }],
        db
      );
      return res.state;
    };

    const getStartedCast = (
      s: GameDatabase extends never ? never : ReturnType<typeof startWithTemper>,
      casterId: string,
      aimId: string,
      act: 'Q' | 'W' | 'E' | 'R'
    ) => {
      const res = submitActionOrder(s, { characterInstanceId: casterId, aimId, act, decision: 0 }, db);
      const step = res.steps.find((st) => st.kind === 'cast_start' && st.casterId === casterId)!;
      expect(step).toBeTruthy();
      return step.snapshot.characters[casterId].activeCast!;
    };

    // Obsessed: 5 -> 10, 2 -> 4, 10 -> 20, and 1x Hothead Temper stays 1x
    const obsState = startWithTemper(2);
    const obsChar = Object.values(obsState.characters).find((x) => x.defId === 'hero_charmander')!;
    const e1Obs = Object.values(obsState.characters).find((x) => x.defId === 'hero_e1')!;
    obsChar.status.Momentum = 1000;
    expect(getStartedCast(obsState, obsChar.instanceId, e1Obs.instanceId, 'W').actions).toHaveLength(10);
    expect(getStartedCast(obsState, obsChar.instanceId, e1Obs.instanceId, 'Q').actions).toHaveLength(4);
    expect(getStartedCast(obsState, obsChar.instanceId, obsChar.instanceId, 'E').actions).toHaveLength(20);
    // 1x Hothead Temper stays 1x (applyToSequencesOnly: true)
    const obsTemper = submitTurn(
      obsState,
      [{ characterInstanceId: obsChar.instanceId, aimId: obsChar.instanceId, act: 'R', decision: 2 }],
      db
    );
    expect(obsTemper.steps.filter((s) => s.kind === 'action' && s.summary.includes('[Hothead Temper]'))).toHaveLength(1);

    // Grumpy: 5 -> 2 (floor!), 2 -> 1, 10 -> 5
    const gruState = startWithTemper(3);
    const gruChar = Object.values(gruState.characters).find((x) => x.defId === 'hero_charmander')!;
    const e1Gru = Object.values(gruState.characters).find((x) => x.defId === 'hero_e1')!;
    gruChar.status.Momentum = 1000;
    expect(getStartedCast(gruState, gruChar.instanceId, e1Gru.instanceId, 'W').actions).toHaveLength(2);
    expect(getStartedCast(gruState, gruChar.instanceId, e1Gru.instanceId, 'Q').actions).toHaveLength(1);
    expect(getStartedCast(gruState, gruChar.instanceId, gruChar.instanceId, 'E').actions).toHaveLength(5);

    // Stubborn: Flamethrower castTime 50 -> 25 (total 125) and randomizes targets across both enemies
    const stuState = startWithTemper(1);
    const stuChar = Object.values(stuState.characters).find((x) => x.defId === 'hero_charmander')!;
    const e1Stu = Object.values(stuState.characters).find((x) => x.defId === 'hero_e1')!;
    stuChar.status.Momentum = 1000;
    const stuCast = getStartedCast(stuState, stuChar.instanceId, e1Stu.instanceId, 'W');
    expect(stuCast.actions).toHaveLength(5);
    expect(stuCast.actions.map((a) => a.castTime)).toEqual([25, 50, 75, 100, 125]);
    expect(stuCast.totalCastTime).toBe(125);

    // Run synchronous Flamethrower under Stubborn -> both Enemy A and Enemy B receive burn stacks across 5 random rolls (try a few seeds if needed)
    let hitBoth = false;
    for (let seed = 1; seed <= 10; seed++) {
      const s0 = createBattleState(['hero_charmander'], ['hero_e1', 'hero_e2'], db, seed).state;
      const c0 = Object.values(s0.characters).find((x) => x.defId === 'hero_charmander')!;
      const tA = submitTurn(s0, [{ characterInstanceId: c0.instanceId, aimId: c0.instanceId, act: 'R', decision: 1 }], db).state;
      const eA0 = Object.values(tA.characters).find((x) => x.defId === 'hero_e1')!;
      const tB = submitTurn(tA, [{ characterInstanceId: c0.instanceId, aimId: eA0.instanceId, act: 'W', decision: 0 }], db).state;
      const b1 = Object.values(tB.characters).find((x) => x.defId === 'hero_e1')!.buffs.find((b) => b.defId === 'buff_flamethrower_burn')?.charges ?? 0;
      const b2 = Object.values(tB.characters).find((x) => x.defId === 'hero_e2')!.buffs.find((b) => b.defId === 'buff_flamethrower_burn')?.charges ?? 0;
      expect(b1 + b2).toBe(5);
      if (b1 > 0 && b2 > 0) {
        hitBoth = true;
        break;
      }
    }
    expect(hitBoth).toBe(true);
  });

  it('updates Encyclopedia Force briefs and migrates v4 -> v5 non-destructively preserving Bulbasaur edits', () => {
    expect(FORCE_META.Shocking.description).toBe('Heavy blunt force');
    expect(FORCE_META.Crushing.description).toBe('Pressure');
    expect(FORCE_META.Fire.description).toBe('Scorching flame & heat');
    expect(FORCE_META.Earth.description).toBe('Sand, stone & gems');
    expect(FORCE_META.Air.description).toBe('Gales, vacuum, sky & clouds');
    expect(FORCE_META.Flesh.description).toBe('Biological tissue, blood & cells');
    expect(FORCE_META.Lightning.description).toBe('Thunder, electricity & plasma');
    expect(FORCE_META.Dark.description).toBe('Shadow, void & profane');
    expect(FORCE_META.Holy.description).toBe('Light, divine & sacred');
    expect(FORCE_META.Arcane.description).toBe('Pure raw mana, unknown & mystery');
    expect(FORCE_META.Soul.description).toBe('Spirit, ghost & ethereal');
    expect(FORCE_META.Emotional.description).toBe('Moral, feelings & social bonds');
    expect(FORCE_META.Mental.description).toBe('Psychic, intellectual & thought');
    expect(FORCE_META.Sound.description).toBe('Waves, music & noise');

    const v4Db = cloneDb();
    v4Db.version = 4;
    const bulba = v4Db.heroes.find((h) => h.id === 'hero_bulbasaur')!;
    bulba.icon = './assets/images/characters/CustomBulba.png';
    // Strip Charmander to simulate an existing v4 browser database
    v4Db.heroes = v4Db.heroes.filter((h) => h.id !== 'hero_charmander');
    v4Db.traits = v4Db.traits.filter((t) => t.id !== 'trait_vital_flame');
    v4Db.skills = v4Db.skills.filter((s) => !['skill_dragon_claw', 'skill_flamethrower', 'skill_light_up', 'skill_hothead_temper'].includes(s.id));
    v4Db.buffs = v4Db.buffs.filter((b) => !b.id.startsWith('buff_temper_') && !['buff_vital_flame', 'buff_flamethrower_burn', 'buff_light_up'].includes(b.id));
    const poke = v4Db.universes.find((u) => u.id === 'univ_pokemon')!;
    poke.links = poke.links.filter((l) => l.id !== 'hero_charmander');

    const migrated = migrateDatabaseToLatest(v4Db);
    expect(migrated.version).toBeGreaterThanOrEqual(5);
    expect(migrated.heroes.find((h) => h.id === 'hero_bulbasaur')?.icon).toBe('./assets/images/characters/CustomBulba.png');
    expect(migrated.heroes.find((h) => h.id === 'hero_charmander')).toBeDefined();
    expect(migrated.universes.find((u) => u.id === 'univ_pokemon')?.links.some((l) => l.id === 'hero_charmander')).toBe(true);
  });
});
