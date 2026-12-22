import { describe, expect, it } from 'vitest';
import { createSeedDatabase } from '../../data/seedDatabase';
import { migrateDatabaseToLatest } from '../../db/localAdapter';
import type { GameDatabase, HeroDef, MinionDef, SkillDef, TraitDef } from '../../types/game';
import { evaluateHeroBalance, evaluateMinionBalance } from '../balance';
import {
  advanceAtbUntilNextHumanTurn,
  ATB_THRESHOLD,
  createBattleState,
  submitActionOrder,
  submitTurn,
  symmetricalMultiplier,
} from '../battleEngine';
import { expandForce } from '../taxonomy';

function makeSimpleAttackSkill(
  id: string,
  name: string,
  castTime: number,
  damage: number,
  force: 'Fire' | 'Slashing' = 'Slashing',
  canCrit = true
): SkillDef {
  return {
    id,
    name,
    title: '',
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
        actionClass: 'Attack',
        actionType: 'Armed',
        actionStyle: 'Melee',
        caster: 'Self',
        target: 'Aim',
        decisionBound: 0,
        effects: [
          {
            id: `fx_${id}`,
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
            intensity: damage,
            force,
            canCrit,
          },
        ],
      },
    ],
  };
}

describe('ATB Combat, Symmetrical Pooled Forces, Criticals, Momentum & World Clock', () => {
  it('computes exact inverse-fraction symmetrical multipliers (+X Power cancels -X Vulnerability cleanly)', () => {
    expect(symmetricalMultiplier(0)).toBe(1);
    expect(symmetricalMultiplier(100)).toBe(2);
    expect(symmetricalMultiplier(-100)).toBe(0.5);
    expect(symmetricalMultiplier(50)).toBe(1.5);
    expect(symmetricalMultiplier(-50)).toBeCloseTo(100 / 150, 6);

    const db = createSeedDatabase();
    db.skills.push(makeSimpleAttackSkill('sk_sym_hit', 'Sym Slash', 0, 20, 'Fire', false));
    db.skills.push({
      id: 'sk_sym_idle',
      name: 'Brace',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [],
    });

    const emptyTrait: TraitDef = {
      id: 'trait_sym_none',
      name: 'Neutral',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      actions: [],
    };
    db.traits.push(emptyTrait);

    const attacker: HeroDef = {
      id: 'hero_sym_atk',
      name: 'Pyromancer',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      universeId: 'univ_custom',
      stats: { maximumLife: 200, currentLife: 200, minimumLife: 0, speed: 100 },
      baseForces: { power: { Fire: 100 }, bonus: { Fire: 50 } }, // +50 Pot = +5.0 flat -> 25 * 2 = 50 vs neutral
      traitId: 'trait_sym_none',
      qSkillId: 'sk_sym_hit',
      wSkillId: 'sk_sym_hit',
      eSkillId: 'sk_sym_hit',
      rSkillId: 'sk_sym_hit',
    };
    const defender: HeroDef = {
      id: 'hero_sym_def',
      name: 'Warded Knight',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      universeId: 'univ_custom',
      stats: { maximumLife: 200, currentLife: 200, minimumLife: 0, speed: 100 },
      baseForces: { vulnerability: { Fire: -100 }, resistance: { Fire: 30 } }, // -3.0 flat; +100 - 100 = 0 (1.000x!)
      traitId: 'trait_sym_none',
      qSkillId: 'sk_sym_idle',
      wSkillId: 'sk_sym_idle',
      eSkillId: 'sk_sym_idle',
      rSkillId: 'sk_sym_idle',
    };
    db.heroes.push(attacker, defender);

    const { state: s0 } = createBattleState([attacker.id], [defender.id], db, 1);
    const atkId = s0.livingIds.find((id) => s0.characters[id].defId === attacker.id)!;
    const defId = s0.livingIds.find((id) => s0.characters[id].defId === defender.id)!;

    // 20 + 0.1 * (50 - 30) = 22 base; * symmetricalMultiplier(100 + (-100) = 0) = 22 * 1 = 22 damage
    const res = submitTurn(
      s0,
      [
        { characterInstanceId: atkId, aimId: defId, act: 'Q', decision: 0 },
        { characterInstanceId: defId, aimId: defId, act: 'Q', decision: 0 },
      ],
      db
    );
    expect(res.state.characters[defId].status.Current_Life).toBe(200 - 22);
  });

  it('keeps Critical outside All, supports Over-Crits (+50% base, +100% @ +100 Crit Power), all-intensity crits, and Critical triggers', () => {
    expect(expandForce('All')).not.toContain('Critical');
    expect(expandForce('Critical')).toEqual(['Critical']);

    const db = createSeedDatabase();
    db.skills.push(makeSimpleAttackSkill('sk_crit_atk', 'Crit Hit', 0, 20, 'Slashing', true));
    db.skills.push(makeSimpleAttackSkill('sk_nocrit_atk', 'Flat Hit', 0, 20, 'Slashing', false));
    db.skills.push({
      id: 'sk_crit_heal',
      name: 'Crit Heal',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_crit_heal',
          name: 'Crit Heal',
          icon: './assets/images/Empty.png',
          priority: 100,
          castTime: 0,
          actionClass: 'Ability',
          actionType: 'Harmless',
          actionStyle: 'Magic',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_crit_heal',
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
              force: 'Holy',
              canCrit: true,
            },
            {
              id: 'fx_crit_denial',
              type: 'Denial',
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
              intensity: 2,
              operation: 'Add',
              denial: 'Silence',
              canCrit: true,
            },
          ],
        },
      ],
    });

    db.buffs.push({
      id: 'buff_crit_surge',
      category: 'Buff',
      name: 'Precision Surge Buff',
      title: '',
      text: 'Heal 5 HP when landing a critical.',
      icon: './assets/images/Empty.png',
      links: [],
      duration: 0,
      stackable: false,
      permanent: true,
      unique: false,
      effects: [],
      triggers: [
        {
          id: 'tr_on_crit',
          label: 'Heal 5 on Crit',
          event: 'CriticalHitting',
          conditions: [],
          reactions: [
            {
              kind: 'dispatchEffect',
              effect: {
                id: 'fx_crit_trig_heal',
                type: 'Heal',
                classification: 'Instant',
                order: 0,
                absolutePriority: false,
                priority: 0,
                absoluteChance: true,
                chance: 100,
                accuracy: 100,
                caster: 'Self',
                target: 'Self',
                decisionBound: 0,
                intensity: 5,
                force: 'Holy',
                canCrit: false,
              },
            },
          ],
        },
      ],
    });

    const critReactTrait: TraitDef = {
      id: 'trait_crit_react',
      name: 'Precision Surge',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      actions: [
        {
          id: 'act_grant_crit_buff',
          name: 'Precision Surge',
          icon: './assets/images/Empty.png',
          priority: 200,
          castTime: 0,
          actionClass: 'Ability',
          actionType: 'Harmless',
          actionStyle: 'Morphing',
          caster: 'Self',
          target: 'Self',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_grant_crit_buff',
              type: 'Buff',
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
              elementSelector: 'Static',
              entityId: 'buff_crit_surge',
              canCrit: false,
            },
          ],
        },
      ],
    };
    db.traits.push(critReactTrait);

    const critHero: HeroDef = {
      id: 'hero_crit_master',
      name: 'Blademaster',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      universeId: 'univ_custom',
      // 200 Crit Potential = guaranteed tier-2 Over-Crit; +100 Crit Power -> critBonus = +150% per tier => 1 + 2*1.5 = 4.0x!
      stats: { maximumLife: 200, currentLife: 150, minimumLife: 0, speed: 100 },
      baseForces: { bonus: { Critical: 200 }, power: { Critical: 100 } },
      traitId: 'trait_crit_react',
      qSkillId: 'sk_crit_atk',
      wSkillId: 'sk_nocrit_atk',
      eSkillId: 'sk_crit_heal',
      rSkillId: 'sk_crit_atk',
    };
    db.skills.push({
      id: 'sk_crit_dummy_idle',
      name: 'Stand Still',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [],
    });
    const dummy: HeroDef = {
      id: 'hero_crit_dummy',
      name: 'Target Dummy',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      universeId: 'univ_custom',
      stats: { maximumLife: 200, currentLife: 200, minimumLife: 0, speed: 100 },
      baseForces: { resistance: { Critical: 0 } },
      traitId: 'trait_empty',
      qSkillId: 'sk_crit_dummy_idle',
      wSkillId: 'sk_crit_dummy_idle',
      eSkillId: 'sk_crit_dummy_idle',
      rSkillId: 'sk_crit_dummy_idle',
    };
    db.heroes.push(critHero, dummy);

    const { state: s0 } = createBattleState([critHero.id], [dummy.id], db, 99);
    const atkId = s0.livingIds.find((id) => s0.characters[id].defId === critHero.id)!;
    const defId = s0.livingIds.find((id) => s0.characters[id].defId === dummy.id)!;

    // 1. Over-Crit tier 2 with +100 Crit Power: 20 dmg * 4.0 = 80 damage, plus CriticalHitting heals caster +5 (150 -> 155)
    const t1 = submitTurn(
      s0,
      [
        { characterInstanceId: atkId, aimId: defId, act: 'Q', decision: 0 },
        { characterInstanceId: defId, aimId: defId, act: 'Q', decision: 0 },
      ],
      db
    );
    expect(t1.state.characters[defId].status.Current_Life).toBe(200 - 80);
    expect(t1.state.characters[atkId].status.Current_Life).toBe(155);
    expect(t1.steps.some((st) => st.summary.includes('[OVER-CRIT x2!]'))).toBe(true);

    // 2. canCrit: false suppresses crit cleanly (stays exact 20 damage)
    const t2 = submitTurn(
      t1.state,
      [
        { characterInstanceId: atkId, aimId: defId, act: 'W', decision: 0 },
        { characterInstanceId: defId, aimId: defId, act: 'W', decision: 0 },
      ],
      db
    );
    expect(t2.state.characters[defId].status.Current_Life).toBe(120 - 20);

    // 3. Non-damage intensities also crit (Heal 20 * 4 = 80 HP, Mute 2 * 4 - 1 world decrement = 7t)
    t2.state.characters[defId].status.Current_Life = 50;
    const t3 = submitTurn(
      t2.state,
      [
        { characterInstanceId: atkId, aimId: defId, act: 'E', decision: 0 },
        { characterInstanceId: defId, aimId: defId, act: 'W', decision: 0 },
      ],
      db
    );
    expect(t3.state.characters[defId].status.Current_Life).toBe(130);
    expect(t3.state.characters[defId].denial.Silence).toBe(7);
  });

  it('gives Fast Heroes 2x actions while keeping World Turn Clock periodic ticks speed-independent', () => {
    const db = createSeedDatabase();
    db.skills.push(makeSimpleAttackSkill('sk_atb_fast', 'Quick Strike', 0, 10, 'Slashing', false));
    db.buffs.push({
      id: 'buff_atb_dot',
      category: 'Buff',
      name: 'Clock Burn',
      title: '',
      text: 'Deals 5 Fire damage per World Turn.',
      icon: './assets/images/Empty.png',
      links: [],
      duration: 5,
      stackable: false,
      permanent: false,
      unique: false,
      effects: [
        {
          id: 'fx_clock_dot',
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
          intensity: 5,
          force: 'Fire',
          canCrit: false,
        },
      ],
      triggers: [],
    });

    const sprinter: HeroDef = {
      id: 'hero_sprinter',
      name: 'Sprinter',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      universeId: 'univ_custom',
      stats: { maximumLife: 200, currentLife: 200, minimumLife: 0, speed: 200 },
      traitId: 'trait_empty',
      qSkillId: 'sk_atb_fast',
      wSkillId: 'sk_atb_fast',
      eSkillId: 'sk_atb_fast',
      rSkillId: 'sk_atb_fast',
    };
    const juggernaut: HeroDef = {
      id: 'hero_jugg',
      name: 'Juggernaut',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      universeId: 'univ_custom',
      stats: { maximumLife: 200, currentLife: 200, minimumLife: 0, speed: 100 },
      traitId: 'trait_empty',
      qSkillId: 'sk_atb_fast',
      wSkillId: 'sk_atb_fast',
      eSkillId: 'sk_atb_fast',
      rSkillId: 'sk_atb_fast',
    };
    db.heroes.push(sprinter, juggernaut);

    const start = createBattleState([sprinter.id], [juggernaut.id], db, 77);
    const atkId = start.state.livingIds.find((id) => start.state.characters[id].defId === sprinter.id)!;
    const defId = start.state.livingIds.find((id) => start.state.characters[id].defId === juggernaut.id)!;

    // Advance ATB: Sprinter (SPD 200) hits 1000 Momentum FIRST at t = 5.0s; World Clock at 500/1000!
    let st = advanceAtbUntilNextHumanTurn(start.state, db, { stopForAlliesOnly: true }).state;
    expect(st.awaitingOrderForId).toBe(atkId);
    expect(st.world.momentum).toBeCloseTo(500, 1);
    expect(st.characters[defId].status.Momentum).toBeCloseTo(500, 1);

    // Order #1 (at t = 5.0s): Sprinter casts instant Q (10 dmg -> 190) -> advances to Sprinter's Order #2 at t = 10.0s!
    const step1 = submitActionOrder(
      st,
      { characterInstanceId: atkId, aimId: defId, act: 'Q', decision: 0 },
      db,
      { stopForAllHeroes: true }
    );
    st = step1.state;
    // Notice at t = 10.0s, Sprinter (Speed 200) and Juggernaut (Speed 100) hit 1000 — Sprinter's 2nd turn arrives BEFORE Juggernaut takes his 1st!
    expect(st.characters[defId].status.Current_Life).toBe(190);
    expect(st.awaitingOrderForId).toBe(atkId);

    // Order #2 (at t = 10.0s): Sprinter casts Q a 2nd time -> Juggernaut drops to 180 before taking his 1st action, World Turn 1 ticks cleanly!
    const step2 = submitActionOrder(
      st,
      { characterInstanceId: atkId, aimId: defId, act: 'Q', decision: 0 },
      db,
      { stopForAllHeroes: true }
    );
    st = step2.state;
    expect(st.characters[defId].status.Current_Life).toBe(180);
    expect(st.turn).toBeGreaterThanOrEqual(1);
    expect(st.awaitingOrderForId).toBe(defId);
  });

  it('populates Cast Bars for non-zero castTime and interrupts them on Interrupt/Stun + supports World Momentum control', () => {
    const db = createSeedDatabase();
    db.skills.push(makeSimpleAttackSkill('sk_heavy_cast', 'Meteor', 1000, 50, 'Fire', false));
    db.skills.push({
      id: 'sk_chrono_interrupt',
      name: 'Time Disrupt',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_chrono_int',
          name: 'Time Disrupt',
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
              id: 'fx_int_denial',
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
            {
              id: 'fx_steal_world_mom',
              type: 'Status',
              classification: 'Instant',
              order: 1,
              absolutePriority: false,
              priority: 0,
              absoluteChance: true,
              chance: 100,
              accuracy: 100,
              caster: 'Caster',
              target: 'World',
              decisionBound: 0,
              intensity: 300,
              operation: 'Steal',
              statusKey: 'Momentum',
              canCrit: false,
            },
          ],
        },
      ],
    });

    const slowCaster: HeroDef = {
      id: 'hero_slow_mage',
      name: 'Slow Mage',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      universeId: 'univ_custom',
      stats: { maximumLife: 200, currentLife: 200, minimumLife: 0, speed: 120 },
      traitId: 'trait_empty',
      qSkillId: 'sk_heavy_cast',
      wSkillId: 'sk_heavy_cast',
      eSkillId: 'sk_heavy_cast',
      rSkillId: 'sk_heavy_cast',
    };
    const chronoHero: HeroDef = {
      id: 'hero_chrono',
      name: 'Chronomancer',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      universeId: 'univ_custom',
      stats: { maximumLife: 200, currentLife: 200, minimumLife: 0, speed: 100 },
      traitId: 'trait_empty',
      qSkillId: 'sk_chrono_interrupt',
      wSkillId: 'sk_chrono_interrupt',
      eSkillId: 'sk_chrono_interrupt',
      rSkillId: 'sk_chrono_interrupt',
    };
    db.heroes.push(slowCaster, chronoHero);

    const start = createBattleState([slowCaster.id], [chronoHero.id], db, 5);
    const mageId = start.state.livingIds.find((id) => start.state.characters[id].defId === slowCaster.id)!;
    const chronoId = start.state.livingIds.find((id) => start.state.characters[id].defId === chronoHero.id)!;

    // Hotseat-style stopForAllHeroes: Mage hits 1000 first (t=8.33s), starts 1000 castTime spell!
    const ready1 = advanceAtbUntilNextHumanTurn(start.state, db, { stopForAllHeroes: true }).state;
    expect(ready1.awaitingOrderForId).toBe(mageId);

    // Mage begins casting Meteor (1000 castTime). Meanwhile Chronomancer reaches 1000 at t=10s while Mage is mid-cast (~200/1000 elapsed)!
    const ready2 = submitActionOrder(
      ready1,
      { characterInstanceId: mageId, aimId: chronoId, act: 'Q', decision: 0 },
      db,
      { stopForAllHeroes: true }
    );
    expect(ready2.state.awaitingOrderForId).toBe(chronoId);
    expect(ready2.state.characters[mageId].activeCast?.skillName).toBe('Meteor');

    // Give World 500 momentum right before Chronomancer steals 300 from World -> verifies World Steal!
    ready2.state.world.momentum = 500;
    const afterInterrupt = submitActionOrder(
      ready2.state,
      { characterInstanceId: chronoId, aimId: mageId, act: 'Q', decision: 0 },
      db,
      { stopForAllHeroes: true }
    );

    // Mage's cast was shattered and Momentum reset to 0, Chronomancer took zero Meteor damage!
    expect(afterInterrupt.state.characters[mageId].activeCast).toBeNull();
    expect(afterInterrupt.state.characters[chronoId].status.Current_Life).toBe(200);
    expect(afterInterrupt.steps.some((st) => st.kind === 'cast_interrupt')).toBe(true);
    // World had 500, Chronomancer stole 300 (world dropped to 200 before subsequent ATB advance)
    expect(
      afterInterrupt.steps.some((st) => st.summary.includes('shifted World Turn Clock Momentum (Steal 300)'))
    ).toBe(true);
    expect(ATB_THRESHOLD).toBe(1000);
  });

  it('scores innate Hero & Minion baseForces in Balance system (including negative Vulnerability toughness)', () => {
    const db = createSeedDatabase();
    const baseHero = structuredClone(db.heroes.find((h) => h.id === 'hero_testiel')!);
    baseHero.baseForces = undefined;
    const baseScore = evaluateHeroBalance(baseHero, db).score;

    const toughHero: HeroDef = {
      ...baseHero,
      baseForces: { vulnerability: { Slashing: -50, Fire: -50 }, bonus: { Critical: 25 } },
    };
    const toughReport = evaluateHeroBalance(toughHero, db);
    expect(toughReport.score).toBeGreaterThan(baseScore);
    expect(toughReport.breakdown.some((b) => b.label.includes('Critical Potential'))).toBe(true);

    const baseMinion = structuredClone(db.minions[0]);
    const baseMinionScore = evaluateMinionBalance(baseMinion, db).score;
    const armoredMinion: MinionDef = {
      ...baseMinion,
      baseForces: { vulnerability: { Slashing: -50 } },
    };
    expect(evaluateMinionBalance(armoredMinion, db).score).toBeGreaterThan(baseMinionScore);
  });

  it('expands the 5 Force Groups (20 Atomic Forces) and migrates v3 legacy Forces & icons to v4', () => {
    expect(expandForce('Physical')).toEqual(['Slashing', 'Piercing', 'Shocking', 'Crushing']);
    expect(expandForce('Elemental')).toEqual(['Fire', 'Water', 'Earth', 'Air']);
    expect(expandForce('Natural')).toEqual(['Flesh', 'Frost', 'Grass', 'Lightning']);
    expect(expandForce('Mystical')).toEqual(['Dark', 'Holy', 'Arcane', 'Soul']);
    expect(expandForce('Sensory')).toEqual(['Emotional', 'Mental', 'Chemical', 'Sound']);
    expect(expandForce('All')).toHaveLength(20);
    expect(expandForce('All')).not.toContain('Critical');

    const legacyV3 = structuredClone(createSeedDatabase()) as unknown as GameDatabase;
    legacyV3.version = 3;
    // Inject legacy v3 force names & stale icon path into a copy of the DB
    const dummyBuff = legacyV3.buffs[0] as unknown as Record<string, unknown>;
    dummyBuff.icon = './assets/images/skills/ILLI Evasion.png';
    legacyV3.skills[0].actions[0].effects[0].force = 'Shadow' as never;
    legacyV3.skills[0].actions[0].effects[0].secondaryForce = 'Nature' as never;
    legacyV3.barriers[0].triggers[0].reactions[0] = {
      kind: 'mutateTriggering',
      patch: { force: 'Organic' as never },
    };
    legacyV3.heroes[0].baseForces = {
      power: { ['Shadow' as never]: 20, ['Nature' as never]: 15 } as never,
      vulnerability: { ['Organic' as never]: -10 } as never,
    };

    const migrated = migrateDatabaseToLatest(legacyV3);
    expect(migrated.version).toBeGreaterThanOrEqual(4);
    expect(migrated.buffs[0].icon).toBe('./assets/images/skills/ILLI Evasion.jpg');
    expect(migrated.skills[0].actions[0].effects[0].force).toBe('Dark');
    expect(migrated.skills[0].actions[0].effects[0].secondaryForce).toBe('Grass');
    expect(
      (migrated.barriers[0].triggers[0].reactions[0] as { kind: 'mutateTriggering'; patch: { force?: string } }).patch.force
    ).toBe('Flesh');
    expect(migrated.heroes[0].baseForces?.power?.Dark).toBe(20);
    expect(migrated.heroes[0].baseForces?.power?.Grass).toBe(15);
    expect(migrated.heroes[0].baseForces?.vulnerability?.Flesh).toBe(-10);
  });

  it('emits a ready step with full Momentum snapshot when pausing ATB for a human hero', () => {
    const db = createSeedDatabase();
    const { state: s0 } = createBattleState(['hero_abathur'], ['hero_illidan'], db, 42);
    const adv = advanceAtbUntilNextHumanTurn(s0, db, { stopForAlliesOnly: true });

    expect(adv.state.awaitingOrderForId).toBeTruthy();
    const readyId = adv.state.awaitingOrderForId!;
    const readyHero = adv.state.characters[readyId];
    const lastStep = adv.steps[adv.steps.length - 1];

    expect(lastStep).toBeDefined();
    expect(lastStep.summary).toBe(`${readyHero.name} is ready to act!`);
    expect(lastStep.snapshot.awaitingOrderForId).toBe(readyId);
    expect(lastStep.snapshot.characters[readyId].status.Momentum).toBeGreaterThanOrEqual(ATB_THRESHOLD);
  });
});
