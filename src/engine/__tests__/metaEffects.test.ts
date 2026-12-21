import { describe, expect, it } from 'vitest';
import { createSeedDatabase } from '../../data/seedDatabase';
import type { ElementDef, HeroDef, SkillDef, TraitDef } from '../../types/game';
import { evaluateElementBalance, evaluateSkillBalance } from '../balance';
import { createBattleState, submitTurn } from '../battleEngine';
import { describeElement, describeSkillOrTrait } from '../describe';
import { evaluateExpression, parseExpression, validateExpression } from '../formulaExpr';

describe('Modern Meta Effects (Expression Engine + Clone/Mutate + Dynamic Bindings)', () => {
  it('parses and evaluates safe arithmetic, comparisons, functions, and context stats without eval', () => {
    const db = createSeedDatabase();
    const { state } = createBattleState(['hero_abathur'], ['hero_testiel'], db, 42);
    const abathurId = state.livingIds.find((id) => state.characters[id].defId === 'hero_abathur')!;
    const testielId = state.livingIds.find((id) => state.characters[id].defId === 'hero_testiel')!;
    const abathur = state.characters[abathurId];
    const testiel = state.characters[testielId];

    // Drop Testiel HP from 100 -> 60 so missingHp = 40
    testiel.status.Current_Life = 60;

    const val = evaluateExpression('floor(target.missingHp * 0.5) + min(10, trigger.intensity)', {
      state,
      triggerIntensity: 16,
      triggerCaster: abathur,
      triggerTarget: testiel,
      holder: abathur,
    });
    expect(val).toBe(30); // 20 + 10

    const condTrue = evaluateExpression('if(caster.hp > target.hp, 25, 5)', {
      state,
      triggerIntensity: 0,
      triggerCaster: abathur,
      triggerTarget: testiel,
      holder: abathur,
    });
    expect(condTrue).toBe(25);

    const safeDivZero = evaluateExpression('100 / (living.allies - 1)', {
      state,
      triggerIntensity: 0,
      triggerCaster: abathur,
      triggerTarget: testiel,
      holder: abathur,
    });
    expect(safeDivZero).toBe(0);

    expect(parseExpression('clamp(150, 0, 100)').ok).toBe(true);
    expect(validateExpression('caster.hp + (2 * 3)').valid).toBe(true);
    expect(validateExpression('caster.hp + * 3').valid).toBe(false);
    expect(validateExpression('(1 + 2').valid).toBe(false);
  });

  it('reflects 50% incoming damage keeping the original Force via cloneTriggering', () => {
    const db = createSeedDatabase();
    const reflectBuff: ElementDef = {
      id: 'buff_test_reflect',
      category: 'Buff',
      name: 'Mirror Carapace',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      duration: 3,
      stackable: false,
      permanent: false,
      unique: false,
      effects: [],
      triggers: [
        {
          id: 'trig_reflect',
          event: 'TakingLifeDamage',
          conditions: [],
          reactions: [
            {
              kind: 'cloneTriggering',
              patch: {
                caster: 'Self',
                target: 'TriggerCaster',
                intensityOperation: 'multiplyPercent',
                intensityFormula: { mode: 'flat', value: 50 },
              },
            },
          ],
        },
      ],
    };
    db.buffs.push(reflectBuff);

    const strikeSkill: SkillDef = {
      id: 'skill_test_strike20',
      name: 'Heavy Slash',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_hs',
          name: 'Heavy Slash',
          icon: './assets/images/Empty.png',
          priority: 200,
          actionClass: 'Attack',
          actionType: 'Armed',
          actionStyle: 'Melee',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_hs',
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
    const passiveReflectTrait = {
      id: 'trait_reflect_start',
      name: 'Reflect Start',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      actions: [
        {
          id: 'act_ref_start',
          name: 'Apply Reflect',
          icon: './assets/images/Empty.png',
          priority: 100,
          actionClass: 'Ability' as const,
          actionType: 'Harmless' as const,
          actionStyle: 'Magic' as const,
          caster: 'Self' as const,
          target: 'Self' as const,
          decisionBound: 0,
          effects: [
            {
              id: 'fx_ref_start',
              type: 'Buff' as const,
              classification: 'Instant' as const,
              order: 0,
              absolutePriority: false,
              priority: 0,
              absoluteChance: true,
              chance: 100,
              accuracy: 100,
              caster: 'Caster' as const,
              target: 'Aim' as const,
              decisionBound: 0,
              intensity: 1,
              operation: 'Add' as const,
              elementSelector: 'Static' as const,
              entityId: 'buff_test_reflect',
            },
          ],
        },
      ],
    };
    db.skills.push(strikeSkill);
    db.traits.push(passiveReflectTrait);

    const attacker: HeroDef = {
      ...db.heroes[0],
      id: 'hero_att',
      name: 'Attacker',
      traitId: 'trait_empty',
      qSkillId: 'skill_test_strike20',
    };
    const waitSkill: SkillDef = {
      id: 'skill_test_reflect_wait',
      name: 'Brace',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [],
    };
    db.skills.push(waitSkill);
    const defender: HeroDef = {
      ...db.heroes[0],
      id: 'hero_def',
      name: 'Defender',
      traitId: 'trait_reflect_start',
      qSkillId: 'skill_test_strike20',
      wSkillId: 'skill_test_reflect_wait',
    };
    db.heroes.push(attacker, defender);

    const { state: s0 } = createBattleState(['hero_att'], ['hero_def'], db, 77);
    const attId = s0.livingIds.find((id) => s0.characters[id].team === 'allies')!;
    const defId = s0.livingIds.find((id) => s0.characters[id].team === 'enemies')!;

    const res = submitTurn(
      s0,
      [
        { characterInstanceId: attId, aimId: defId, act: 'Q', decision: 0 },
        { characterInstanceId: defId, aimId: defId, act: 'W', decision: 1 }, // defender uses harmless W or self
      ],
      db
    );
    // Replace defender order cleanly with wait/self-harmless so only Attacker's Q damage hits Defender
    const attAfter = res.state.characters[attId];
    const defAfter = res.state.characters[defId];

    expect(defAfter.status.Current_Life).toBe(80); // took 20 Slashing
    expect(attAfter.status.Current_Life).toBe(90); // took 10 reflected Slashing

    // Recursion safety guard: even if BOTH carry Reflect Barrier, turn finishes cleanly without infinite loop
    const { state: mirror0 } = createBattleState(['hero_def'], ['hero_def'], db, 88);
    const mA = mirror0.livingIds.find((id) => mirror0.characters[id].team === 'allies')!;
    const mB = mirror0.livingIds.find((id) => mirror0.characters[id].team === 'enemies')!;
    const mirrorTurn = submitTurn(
      mirror0,
      [
        { characterInstanceId: mA, aimId: mB, act: 'Q', decision: 0 },
        { characterInstanceId: mB, aimId: mB, act: 'W', decision: 1 },
      ],
      db
    );
    expect(mirrorTurn.state.characters[mB].status.Current_Life).toBeLessThan(100);
    expect(mirrorTurn.state.characters[mA].status.Current_Life).toBeLessThan(100);
  });

  it('transforms incoming Fire Damage into Flesh Healing via mutateTriggering', () => {
    const db = createSeedDatabase();
    const fireAbsorbBuff: ElementDef = {
      id: 'buff_fire_absorb',
      category: 'Buff',
      name: 'Flame Drinker',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      duration: 3,
      stackable: false,
      permanent: false,
      unique: false,
      effects: [],
      triggers: [
        {
          id: 'trig_absorb_fire',
          event: 'TakingLifeDamage',
          conditions: [{ id: 'c_fire', property: 'EffectForce', operator: '==', value: 'Fire' }],
          reactions: [
            {
              kind: 'mutateTriggering',
              patch: { type: 'Heal', force: 'Flesh' },
            },
          ],
        },
      ],
    };
    db.buffs.push(fireAbsorbBuff);

    const absorbTrait = {
      id: 'trait_fire_absorb',
      name: 'Absorb Fire Start',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      actions: [
        {
          id: 'act_abs_start',
          name: 'Start Fire Absorb',
          icon: './assets/images/Empty.png',
          priority: 100,
          actionClass: 'Ability' as const,
          actionType: 'Harmless' as const,
          actionStyle: 'Magic' as const,
          caster: 'Self' as const,
          target: 'Self' as const,
          decisionBound: 0,
          effects: [
            {
              id: 'fx_abs_start',
              type: 'Buff' as const,
              classification: 'Instant' as const,
              order: 0,
              absolutePriority: false,
              priority: 0,
              absoluteChance: true,
              chance: 100,
              accuracy: 100,
              caster: 'Caster' as const,
              target: 'Aim' as const,
              decisionBound: 0,
              intensity: 1,
              operation: 'Add' as const,
              elementSelector: 'Static' as const,
              entityId: 'buff_fire_absorb',
            },
          ],
        },
      ],
    };
    db.traits.push(absorbTrait);

    const tankHero: HeroDef = {
      ...db.heroes.find((h) => h.id === 'hero_testiel')!,
      id: 'hero_flame_drinker',
      traitId: 'trait_fire_absorb',
    };
    db.heroes.push(tankHero);

    const { state: s0 } = createBattleState(['hero_testiel'], ['hero_flame_drinker'], db, 99);
    const casterId = s0.livingIds.find((id) => s0.characters[id].team === 'allies')!;
    const receiverId = s0.livingIds.find((id) => s0.characters[id].team === 'enemies')!;

    // Drop receiver HP to 60 so healing is visible
    s0.characters[receiverId].status.Current_Life = 60;

    // Testiel Q choice 1 deals 15 Fire damage
    const after = submitTurn(
      s0,
      [
        { characterInstanceId: casterId, aimId: receiverId, act: 'Q', decision: 1 },
        { characterInstanceId: receiverId, aimId: receiverId, act: 'W', decision: 1 },
      ],
      db
    ).state;

    // Wait: receiver also cast Testing Heal (W) on self (+25) AND converted 15 Fire into +15 Flesh Heal -> 60 + 25 + 15 = 100!
    // Let's double check with receiver healing casterId (W on casterId) so ONLY the 15 Fire -> +15 Heal affects receiverId:
    const afterOnlyFire = submitTurn(
      s0,
      [
        { characterInstanceId: casterId, aimId: receiverId, act: 'Q', decision: 1 },
        { characterInstanceId: receiverId, aimId: casterId, act: 'W', decision: 1 },
      ],
      db
    ).state;

    expect(after.characters[receiverId].status.Current_Life).toBe(100);
    expect(afterOnlyFire.characters[receiverId].status.Current_Life).toBe(75);
  });

  it('applies missing HP execute bonus via mutateTriggering + Math Expression + formula condition', () => {
    const db = createSeedDatabase();
    const execBuff: ElementDef = {
      id: 'buff_execute',
      category: 'Buff',
      name: 'Executioner Instinct',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      duration: 0,
      stackable: false,
      permanent: true,
      unique: false,
      effects: [],
      triggers: [
        {
          id: 'trig_exec',
          event: 'DealingLifeDamage',
          conditions: [
            {
              id: 'c_hp_cmp',
              mode: 'expr',
              property: 'EffectIntensity',
              operator: '>',
              value: 0,
              leftExpr: 'target.missingHp',
              rightExpr: '0',
            },
          ],
          reactions: [
            {
              kind: 'mutateTriggering',
              patch: {
                intensityOperation: 'add',
                intensityFormula: { mode: 'expr', expression: 'floor(target.missingHp * 0.5)' },
              },
            },
          ],
        },
      ],
    };
    db.buffs.push(execBuff);

    const execTrait = {
      id: 'trait_exec',
      name: 'Exec Trait',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      actions: [
        {
          id: 'act_ex',
          name: 'Start Exec',
          icon: './assets/images/Empty.png',
          priority: 100,
          actionClass: 'Ability' as const,
          actionType: 'Harmless' as const,
          actionStyle: 'Magic' as const,
          caster: 'Self' as const,
          target: 'Self' as const,
          decisionBound: 0,
          effects: [
            {
              id: 'fx_ex',
              type: 'Buff' as const,
              classification: 'Instant' as const,
              order: 0,
              absolutePriority: false,
              priority: 0,
              absoluteChance: true,
              chance: 100,
              accuracy: 100,
              caster: 'Caster' as const,
              target: 'Aim' as const,
              decisionBound: 0,
              intensity: 1,
              operation: 'Add' as const,
              elementSelector: 'Static' as const,
              entityId: 'buff_execute',
            },
          ],
        },
      ],
    };
    db.traits.push(execTrait);

    const execHero: HeroDef = {
      ...db.heroes.find((h) => h.id === 'hero_testiel')!,
      id: 'hero_exec',
      traitId: 'trait_exec',
    };
    db.heroes.push(execHero);

    const { state: s0 } = createBattleState(['hero_exec'], ['hero_testiel'], db, 15);
    const exId = s0.livingIds.find((id) => s0.characters[id].team === 'allies')!;
    const targetId = s0.livingIds.find((id) => s0.characters[id].team === 'enemies')!;

    // Victim missing 40 HP -> bonus execute = floor(40 * 0.5) = 20 on top of 15 Fire Q = 35 total dmg -> 60 - 35 = 25 HP left
    s0.characters[targetId].status.Current_Life = 60;
    const after = submitTurn(
      s0,
      [
        { characterInstanceId: exId, aimId: targetId, act: 'Q', decision: 1 },
        { characterInstanceId: targetId, aimId: targetId, act: 'E', decision: 1 },
      ],
      db
    ).state;

    expect(after.characters[targetId].status.Current_Life).toBe(25);
  });

  it('copies the last dispelled buff onto caster using lastModifiedElement binding', () => {
    const db = createSeedDatabase();
    const copyDispelBuff: ElementDef = {
      id: 'buff_spell_thief',
      category: 'Buff',
      name: 'Spell Thief',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      duration: 0,
      stackable: false,
      permanent: true,
      unique: false,
      effects: [],
      triggers: [
        {
          id: 'trig_copy_dispel',
          event: 'Dispelling',
          conditions: [],
          reactions: [
            {
              kind: 'dispatchEffect',
              dynamicBindings: { entityId: 'FromLastModified' },
              effect: {
                id: 'fx_copy_disp',
                type: 'Buff',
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
                intensity: 1,
                operation: 'Add',
                elementSelector: 'Static',
              },
            },
          ],
        },
      ],
    };
    db.buffs.push(copyDispelBuff);

    const dispelSkill: SkillDef = {
      id: 'skill_dispel_test',
      name: 'Arcane Purge',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_purge',
          name: 'Purge',
          icon: './assets/images/Empty.png',
          priority: 200,
          actionClass: 'Ability',
          actionType: 'Harmful',
          actionStyle: 'Magic',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_purge',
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
              operation: 'Remove',
              elementSelector: 'RandomOnTarget',
            },
          ],
        },
      ],
    };
    const thiefTrait = {
      id: 'trait_thief',
      name: 'Thief Start',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      actions: [
        {
          id: 'act_thief',
          name: 'Start Thief',
          icon: './assets/images/Empty.png',
          priority: 100,
          actionClass: 'Ability' as const,
          actionType: 'Harmless' as const,
          actionStyle: 'Magic' as const,
          caster: 'Self' as const,
          target: 'Self' as const,
          decisionBound: 0,
          effects: [
            {
              id: 'fx_th',
              type: 'Buff' as const,
              classification: 'Instant' as const,
              order: 0,
              absolutePriority: false,
              priority: 0,
              absoluteChance: true,
              chance: 100,
              accuracy: 100,
              caster: 'Caster' as const,
              target: 'Aim' as const,
              decisionBound: 0,
              intensity: 1,
              operation: 'Add' as const,
              elementSelector: 'Static' as const,
              entityId: 'buff_spell_thief',
            },
          ],
        },
      ],
    };
    db.skills.push(dispelSkill);
    db.traits.push(thiefTrait);

    const thiefHero: HeroDef = {
      ...db.heroes.find((h) => h.id === 'hero_testiel')!,
      id: 'hero_thief',
      traitId: 'trait_thief',
      qSkillId: 'skill_dispel_test',
    };
    db.heroes.push(thiefHero);

    // Enemy is Abathur who starts with buff_biomass_gathering from battle-start trait
    const { state: s0 } = createBattleState(['hero_thief'], ['hero_abathur'], db, 33);
    const thiefId = s0.livingIds.find((id) => s0.characters[id].team === 'allies')!;
    const abatId = s0.livingIds.find((id) => s0.characters[id].team === 'enemies')!;

    expect(s0.characters[abatId].buffs.some((b) => b.defId === 'buff_biomass_gathering')).toBe(true);
    expect(s0.characters[thiefId].buffs.some((b) => b.defId === 'buff_biomass_gathering')).toBe(false);

    const after = submitTurn(
      s0,
      [
        { characterInstanceId: thiefId, aimId: abatId, act: 'Q', decision: 0 },
        { characterInstanceId: abatId, aimId: abatId, act: 'W', decision: 1 },
      ],
      db
    ).state;

    expect(after.characters[abatId].buffs.some((b) => b.defId === 'buff_biomass_gathering')).toBe(false);
    expect(after.characters[thiefId].buffs.some((b) => b.defId === 'buff_biomass_gathering')).toBe(true);
  });

  it('produces readable descriptions and positive balance points for Meta reactions', () => {
    const db = createSeedDatabase();
    const metaEl: ElementDef = {
      id: 'buff_meta_preview',
      category: 'Buff',
      name: 'Mirror Carapace',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      duration: 3,
      stackable: false,
      permanent: false,
      unique: false,
      effects: [],
      triggers: [
        {
          id: 'tr_m1',
          event: 'TakingLifeDamage',
          conditions: [],
          reactions: [
            {
              kind: 'cloneTriggering',
              patch: {
                caster: 'Self',
                target: 'TriggerCaster',
                intensityOperation: 'multiplyPercent',
                intensityFormula: { mode: 'flat', value: 50 },
              },
            },
          ],
        },
      ],
    };

    expect(describeElement(metaEl, db)).toBe(
      'When taking life damage, clone it onto the damage dealer with caster yourself at 50% of it. Lasts 3 turns.'
    );
    expect(evaluateElementBalance(metaEl, db).score).toBeGreaterThan(0);
  });

  it('evaluates 5 * countWithBuff dynamically inside a normal Skill Damage effect (Example A)', () => {
    const db = createSeedDatabase();
    const markB: ElementDef = {
      id: 'buff_mark_b',
      category: 'Buff',
      name: 'Mark B',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      duration: 5,
      stackable: true,
      permanent: false,
      unique: false,
      effects: [],
      triggers: [],
    };
    db.buffs.push(markB);

    const startTraitB: TraitDef = {
      id: 'trait_start_mark_b',
      name: 'Starts Marked B',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      actions: [
        {
          id: 'act_start_b',
          name: 'Apply B',
          icon: './assets/images/Empty.png',
          priority: 500,
          actionClass: 'Ability',
          actionType: 'Harmless',
          actionStyle: 'Morphing',
          caster: 'Caster',
          target: 'Self',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_start_b',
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
              entityId: 'buff_mark_b',
            },
          ],
        },
      ],
    };
    db.traits.push(startTraitB);

    const noopSkill: SkillDef = {
      id: 'skill_noop',
      name: 'Wait',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_noop',
          name: 'Idle',
          icon: './assets/images/Empty.png',
          priority: 100,
          actionClass: 'Technique',
          actionType: 'Own',
          actionStyle: 'Command',
          caster: 'Caster',
          target: 'Self',
          decisionBound: 0,
          effects: [],
        },
      ],
    };
    const scaleSkill: SkillDef = {
      id: 'skill_5x_b',
      name: 'Resonant Surge',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_5x_b',
          name: 'Resonant Surge',
          icon: './assets/images/Empty.png',
          priority: 200,
          actionClass: 'Ability',
          actionType: 'Harmful',
          actionStyle: 'Magic',
          caster: 'Caster',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_5x_b',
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
              intensityFormula: { mode: 'expr', expression: "5 * countWithBuff('buff_mark_b', 'all')" },
              force: 'Arcane',
            },
          ],
        },
      ],
    };
    db.skills.push(noopSkill, scaleSkill);

    const unmarkedHero: HeroDef = {
      ...db.heroes.find((h) => h.id === 'hero_testiel')!,
      id: 'hero_unmarked_caster',
      traitId: 'trait_testiel_stub',
      qSkillId: 'skill_5x_b',
      wSkillId: 'skill_noop',
    };
    db.traits.push({
      id: 'trait_testiel_stub',
      name: 'None',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      actions: [],
    });
    const markedHero: HeroDef = {
      ...unmarkedHero,
      id: 'hero_marked_b',
      traitId: 'trait_start_mark_b',
      qSkillId: 'skill_noop',
    };
    db.heroes.push(unmarkedHero, markedHero);

    // Case 1: 0 combatants hold Buff B -> 0 damage
    const { state: sEmpty } = createBattleState(['hero_unmarked_caster'], ['hero_unmarked_caster'], db, 11);
    const c0 = sEmpty.livingIds.find((id) => sEmpty.characters[id].team === 'allies')!;
    const t0 = sEmpty.livingIds.find((id) => sEmpty.characters[id].team === 'enemies')!;
    const res0 = submitTurn(
      sEmpty,
      [
        { characterInstanceId: c0, aimId: t0, act: 'Q', decision: 0 },
        { characterInstanceId: t0, aimId: t0, act: 'W', decision: 0 },
      ],
      db
    ).state;
    expect(res0.characters[t0].status.Current_Life).toBe(100);

    // Case 2: 3 combatants hold Buff B -> 5 * 3 = 15 Arcane damage
    const { state: s3 } = createBattleState(
      ['hero_unmarked_caster', 'hero_marked_b'],
      ['hero_marked_b', 'hero_marked_b'],
      db,
      12
    );
    const casterId = s3.livingIds.find((id) => s3.characters[id].defId === 'hero_unmarked_caster')!;
    const enemyTarget = s3.livingIds.find((id) => s3.characters[id].team === 'enemies')!;
    const res3 = submitTurn(
      s3,
      s3.livingIds.map((id) => ({
        characterInstanceId: id,
        aimId: id === casterId ? enemyTarget : id,
        act: id === casterId ? 'Q' : 'W',
        decision: 0,
      })),
      db
    ).state;
    expect(res3.characters[enemyTarget].status.Current_Life).toBe(85);
    expect(describeSkillOrTrait(scaleSkill, db)).toContain('[Mark B]');
    expect(evaluateSkillBalance(scaleSkill, db).score).toBeGreaterThan(0);
  });

  it('tracks damage across Buff X carriers into Element vars, heals 50% sumVar, and resets via Periodic Variable effect (Example B)', () => {
    const db = createSeedDatabase();
    const buffX: ElementDef = {
      id: 'buff_x_tracker',
      category: 'Buff',
      name: 'Blood Ledger X',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      duration: 5,
      stackable: false,
      permanent: true,
      unique: false,
      effects: [
        {
          id: 'fx_reset_dmg',
          type: 'Variable',
          classification: 'Periodic',
          order: 0,
          absolutePriority: false,
          priority: 0,
          absoluteChance: true,
          chance: 100,
          accuracy: 100,
          caster: 'Caster',
          target: 'Self',
          decisionBound: 0,
          intensity: 0,
          varKey: 'dmg',
          varOperation: 'reset',
        },
      ],
      triggers: [
        {
          id: 'tr_record_dmg',
          label: 'Record Damage Done',
          event: 'DealingLifeDamage',
          conditions: [],
          reactions: [
            {
              kind: 'setVar',
              varKey: 'dmg',
              operation: 'add',
              formula: { mode: 'expr', expression: 'trigger.intensity' },
            },
          ],
        },
      ],
    };
    db.buffs.push(buffX);

    db.traits.push({
      id: 'trait_start_x',
      name: 'Carry X',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      actions: [
        {
          id: 'act_start_x',
          name: 'Carry X',
          icon: './assets/images/Empty.png',
          priority: 500,
          actionClass: 'Ability',
          actionType: 'Harmless',
          actionStyle: 'Morphing',
          caster: 'Caster',
          target: 'Self',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_apply_x',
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
              entityId: 'buff_x_tracker',
            },
          ],
        },
      ],
    });

    const hit20: SkillDef = {
      id: 'skill_hit20',
      name: 'Hit 20',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_hit20',
          name: 'Hit 20',
          icon: './assets/images/Empty.png',
          priority: 500,
          actionClass: 'Attack',
          actionType: 'Armed',
          actionStyle: 'Melee',
          caster: 'Caster',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_h20',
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
    const hit30: SkillDef = {
      ...hit20,
      id: 'skill_hit30',
      actions: [
        {
          ...hit20.actions[0],
          id: 'act_hit30',
          effects: [{ ...hit20.actions[0].effects[0], id: 'fx_h30', intensity: 30 }],
        },
      ],
    };
    const healHalfX: SkillDef = {
      id: 'skill_heal_x',
      name: 'Ledger Reaping',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_heal_x',
          name: 'Ledger Reaping',
          icon: './assets/images/Empty.png',
          priority: 10, // Runs AFTER fast damage dealers (500)
          actionClass: 'Ability',
          actionType: 'Harmless',
          actionStyle: 'Magic',
          caster: 'Caster',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_heal_x',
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
              intensity: 0,
              intensityFormula: { mode: 'expr', expression: "floor(0.5 * sumVar('buff_x_tracker', 'dmg', 'all'))" },
              force: 'Holy',
            },
          ],
        },
      ],
    };
    const noopSkill: SkillDef = {
      id: 'skill_noop_x',
      name: 'Wait',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_noop_x',
          name: 'Wait',
          icon: './assets/images/Empty.png',
          priority: 10,
          actionClass: 'Technique',
          actionType: 'Own',
          actionStyle: 'Command',
          caster: 'Caster',
          target: 'Self',
          decisionBound: 0,
          effects: [],
        },
      ],
    };
    db.skills.push(hit20, hit30, healHalfX, noopSkill);

    const baseHero = db.heroes.find((h) => h.id === 'hero_testiel')!;
    const h20: HeroDef = {
      ...baseHero,
      id: 'hero_x_20',
      traitId: 'trait_start_x',
      qSkillId: 'skill_hit20',
      wSkillId: 'skill_noop_x',
    };
    const h30: HeroDef = {
      ...baseHero,
      id: 'hero_x_30',
      traitId: 'trait_start_x',
      qSkillId: 'skill_hit30',
      wSkillId: 'skill_noop_x',
    };
    const healer: HeroDef = {
      ...baseHero,
      id: 'hero_x_healer',
      traitId: 'trait_none_x',
      qSkillId: 'skill_heal_x',
      wSkillId: 'skill_noop_x',
    };
    db.traits.push({ id: 'trait_none_x', name: 'None', title: '', text: '', icon: './assets/images/Empty.png', links: [], actions: [] });
    db.heroes.push(h20, h30, healer);

    const { state: s0 } = createBattleState(['hero_x_20', 'hero_x_healer'], ['hero_x_30'], db, 21);
    const id20 = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_x_20')!;
    const id30 = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_x_30')!;
    const healerId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_x_healer')!;

    // Drop healer to 40 HP so 30 incoming from h30 wouldn't kill it? Keep h20 targeting id30 and h30 targeting healerId:
    // Actually drop id20 HP to 50 and have healer heal id20, while h30 hits id20? No: id20 takes 30 from h30 (100 -> 70), healer heals id20 by floor(0.5*(20+30))=25 -> 70+25=95!
    const t1 = submitTurn(
      s0,
      [
        { characterInstanceId: id20, aimId: id30, act: 'Q', decision: 0 }, // deals 20 -> id30 HP=80, X_20.dmg=20
        { characterInstanceId: id30, aimId: id20, act: 'Q', decision: 0 }, // deals 30 -> id20 HP=70, X_30.dmg=30
        { characterInstanceId: healerId, aimId: id20, act: 'Q', decision: 0 }, // heals id20 by 0.5*(20+30)=25 -> 95!
      ],
      db
    ).state;

    expect(t1.characters[id20].status.Current_Life).toBe(95);
    expect(t1.characters[id30].status.Current_Life).toBe(80);
    // Periodic Variable Reset ran at end of Turn 1! Both Buff X vars.dmg must be back to 0!
    expect(t1.characters[id20].buffs.find((b) => b.defId === 'buff_x_tracker')?.vars?.dmg).toBe(0);
    expect(t1.characters[id30].buffs.find((b) => b.defId === 'buff_x_tracker')?.vars?.dmg).toBe(0);

    // Turn 2: Nobody deals damage; healer casts Q on id20 again -> 0 heal (stays at 95)!
    const t2 = submitTurn(
      t1,
      [
        { characterInstanceId: id20, aimId: id20, act: 'W', decision: 0 },
        { characterInstanceId: id30, aimId: id30, act: 'W', decision: 0 },
        { characterInstanceId: healerId, aimId: id20, act: 'Q', decision: 0 },
      ],
      db
    ).state;
    expect(t2.characters[id20].status.Current_Life).toBe(95);
    expect(describeElement(buffX, db)).toContain('Reset variable "dmg" to 0 every turn');
  });

  it('retributes Melee Attacks with a multi-effect Melee Attack Action and breaks mutual cycles cleanly (Example C)', () => {
    const db = createSeedDatabase();
    const bleedBuff: ElementDef = {
      id: 'buff_ret_bleed',
      category: 'Buff',
      name: 'Bleed',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      duration: 2,
      stackable: true,
      permanent: false,
      unique: false,
      effects: [],
      triggers: [],
    };
    const retBuff: ElementDef = {
      id: 'buff_melee_retribution',
      category: 'Buff',
      name: 'Iron Counterstance',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      duration: 5,
      stackable: false,
      permanent: true,
      unique: false,
      effects: [],
      triggers: [
        {
          id: 'tr_melee_ret',
          label: 'Melee Retribution',
          event: 'BeingTargeted',
          conditions: [
            { id: 'c1', property: 'ActionClass', operator: '==', value: 'Attack' },
            { id: 'c2', property: 'ActionStyle', operator: '==', value: 'Melee' },
          ],
          reactions: [
            {
              kind: 'generateAction',
              casterTarget: 'Holder',
              aimTarget: 'TriggerCaster',
              action: {
                id: 'act_counter',
                name: 'Counter Slash',
                icon: './assets/images/Empty.png',
                priority: 250,
                actionClass: 'Attack',
                actionType: 'Armed',
                actionStyle: 'Melee',
                caster: 'Self',
                target: 'Aim',
                decisionBound: 0,
                effects: [
                  {
                    id: 'fx_ret_dmg',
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
                    force: 'Slashing',
                  },
                  {
                    id: 'fx_ret_bleed',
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
                    operation: 'Add',
                    elementSelector: 'Static',
                    entityId: 'buff_ret_bleed',
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    db.buffs.push(bleedBuff, retBuff);

    db.traits.push({
      id: 'trait_counterstance',
      name: 'Counterstance',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      actions: [
        {
          id: 'act_cs_init',
          name: 'Counterstance',
          icon: './assets/images/Empty.png',
          priority: 500,
          actionClass: 'Ability',
          actionType: 'Harmless',
          actionStyle: 'Morphing',
          caster: 'Caster',
          target: 'Self',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_cs_init',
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
              entityId: 'buff_melee_retribution',
            },
          ],
        },
      ],
    });

    const meleeStrike: SkillDef = {
      id: 'skill_melee_10',
      name: 'Heavy Slash',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_m10',
          name: 'Heavy Slash',
          icon: './assets/images/Empty.png',
          priority: 200,
          actionClass: 'Attack',
          actionType: 'Armed',
          actionStyle: 'Melee',
          caster: 'Caster',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_m10',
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
              force: 'Slashing',
            },
          ],
        },
      ],
    };
    const noopSkill: SkillDef = {
      id: 'skill_ret_noop',
      name: 'Wait',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_ret_noop',
          name: 'Wait',
          icon: './assets/images/Empty.png',
          priority: 10,
          actionClass: 'Technique',
          actionType: 'Own',
          actionStyle: 'Command',
          caster: 'Caster',
          target: 'Self',
          decisionBound: 0,
          effects: [],
        },
      ],
    };
    db.skills.push(meleeStrike, noopSkill);

    const duelist: HeroDef = {
      ...db.heroes.find((h) => h.id === 'hero_testiel')!,
      id: 'hero_duelist',
      traitId: 'trait_counterstance',
      qSkillId: 'skill_melee_10',
      wSkillId: 'skill_ret_noop',
    };
    db.heroes.push(duelist);

    const { state: s0 } = createBattleState(['hero_duelist'], ['hero_duelist'], db, 55);
    const dA = s0.livingIds.find((id) => s0.characters[id].team === 'allies')!;
    const dB = s0.livingIds.find((id) => s0.characters[id].team === 'enemies')!;

    // dA uses Melee Attack on dB (10 dmg); dB waits.
    // dB retributes -> Melee Attack on dA (10 dmg + Bleed)
    // dA retributes -> Melee Attack on dB (10 dmg + Bleed)
    // dB tries to retribute again -> ALREADY in triggerChain -> cycle stops cleanly!
    const after = submitTurn(
      s0,
      [
        { characterInstanceId: dA, aimId: dB, act: 'Q', decision: 0 },
        { characterInstanceId: dB, aimId: dB, act: 'W', decision: 0 },
      ],
      db
    ).state;

    expect(after.characters[dB].status.Current_Life).toBe(80); // 10 initial + 10 dA retribution
    expect(after.characters[dA].status.Current_Life).toBe(90); // 10 dB retribution
    expect(after.characters[dA].buffs.some((b) => b.defId === 'buff_ret_bleed')).toBe(true);
    expect(after.characters[dB].buffs.some((b) => b.defId === 'buff_ret_bleed')).toBe(true);
  });

  it('executes long non-cyclic trigger chains (> 4 steps deep) completely without arbitrary depth cutoff', () => {
    const db = createSeedDatabase();
    const chainBuff: ElementDef = {
      id: 'buff_long_chain',
      category: 'Buff',
      name: 'Domino Circuit',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      duration: 5,
      stackable: false,
      permanent: true,
      unique: false,
      effects: [],
      triggers: [
        {
          id: 'r1',
          event: 'Acting',
          conditions: [{ id: 'c1', property: 'ActionClass', operator: '==', value: 'Attack' }],
          reactions: [
            {
              kind: 'dispatchEffect',
              effect: {
                id: 'f1',
                type: 'Damage',
                classification: 'Instant',
                order: 0,
                absolutePriority: false,
                priority: 0,
                absoluteChance: true,
                chance: 100,
                accuracy: 100,
                caster: 'Caster',
                target: 'TriggerTarget',
                decisionBound: 0,
                intensity: 5,
                force: 'Fire',
              },
            },
          ],
        },
        {
          id: 'r2',
          event: 'DealingLifeDamage',
          conditions: [{ id: 'c2', property: 'EffectForce', operator: '==', value: 'Fire' }],
          reactions: [
            {
              kind: 'dispatchEffect',
              effect: {
                id: 'f2',
                type: 'Damage',
                classification: 'Instant',
                order: 0,
                absolutePriority: false,
                priority: 0,
                absoluteChance: true,
                chance: 100,
                accuracy: 100,
                caster: 'Caster',
                target: 'TriggerTarget',
                decisionBound: 0,
                intensity: 5,
                force: 'Frost',
              },
            },
          ],
        },
        {
          id: 'r3',
          event: 'DealingLifeDamage',
          conditions: [{ id: 'c3', property: 'EffectForce', operator: '==', value: 'Frost' }],
          reactions: [
            {
              kind: 'dispatchEffect',
              effect: {
                id: 'f3',
                type: 'Damage',
                classification: 'Instant',
                order: 0,
                absolutePriority: false,
                priority: 0,
                absoluteChance: true,
                chance: 100,
                accuracy: 100,
                caster: 'Caster',
                target: 'TriggerTarget',
                decisionBound: 0,
                intensity: 5,
                force: 'Lightning',
              },
            },
          ],
        },
        {
          id: 'r4',
          event: 'DealingLifeDamage',
          conditions: [{ id: 'c4', property: 'EffectForce', operator: '==', value: 'Lightning' }],
          reactions: [
            {
              kind: 'dispatchEffect',
              effect: {
                id: 'f4',
                type: 'Damage',
                classification: 'Instant',
                order: 0,
                absolutePriority: false,
                priority: 0,
                absoluteChance: true,
                chance: 100,
                accuracy: 100,
                caster: 'Caster',
                target: 'TriggerTarget',
                decisionBound: 0,
                intensity: 5,
                force: 'Arcane',
              },
            },
          ],
        },
        {
          id: 'r5',
          event: 'DealingLifeDamage',
          conditions: [{ id: 'c5', property: 'EffectForce', operator: '==', value: 'Arcane' }],
          reactions: [
            {
              kind: 'dispatchEffect',
              effect: {
                id: 'f5',
                type: 'Damage',
                classification: 'Instant',
                order: 0,
                absolutePriority: false,
                priority: 0,
                absoluteChance: true,
                chance: 100,
                accuracy: 100,
                caster: 'Caster',
                target: 'TriggerTarget',
                decisionBound: 0,
                intensity: 5,
                force: 'Dark',
              },
            },
          ],
        },
        {
          id: 'r6',
          event: 'DealingLifeDamage',
          conditions: [{ id: 'c6', property: 'EffectForce', operator: '==', value: 'Dark' }],
          reactions: [
            {
              kind: 'dispatchEffect',
              effect: {
                id: 'f6',
                type: 'Damage',
                classification: 'Instant',
                order: 0,
                absolutePriority: false,
                priority: 0,
                absoluteChance: true,
                chance: 100,
                accuracy: 100,
                caster: 'Caster',
                target: 'TriggerTarget',
                decisionBound: 0,
                intensity: 5,
                force: 'Holy',
              },
            },
          ],
        },
      ],
    };
    db.buffs.push(chainBuff);
    db.traits.push({
      id: 'trait_chain6',
      name: 'Chain 6',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      actions: [
        {
          id: 'act_c6',
          name: 'Chain 6',
          icon: './assets/images/Empty.png',
          priority: 500,
          actionClass: 'Ability',
          actionType: 'Harmless',
          actionStyle: 'Morphing',
          caster: 'Caster',
          target: 'Self',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_c6',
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
              entityId: 'buff_long_chain',
            },
          ],
        },
      ],
    });
    const zeroAttack: SkillDef = {
      id: 'skill_zero_atk',
      name: 'Spark Attack',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_za',
          name: 'Spark',
          icon: './assets/images/Empty.png',
          priority: 200,
          actionClass: 'Attack',
          actionType: 'Unarmed',
          actionStyle: 'Melee',
          caster: 'Caster',
          target: 'Aim',
          decisionBound: 0,
          effects: [],
        },
      ],
    };
    const waitSkill: SkillDef = {
      id: 'skill_chain_wait',
      name: 'Wait',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_cw',
          name: 'Wait',
          icon: './assets/images/Empty.png',
          priority: 10,
          actionClass: 'Technique',
          actionType: 'Own',
          actionStyle: 'Command',
          caster: 'Caster',
          target: 'Self',
          decisionBound: 0,
          effects: [],
        },
      ],
    };
    db.skills.push(zeroAttack, waitSkill);
    db.heroes.push({
      ...db.heroes.find((h) => h.id === 'hero_testiel')!,
      id: 'hero_chain_caster',
      traitId: 'trait_chain6',
      qSkillId: 'skill_zero_atk',
      wSkillId: 'skill_chain_wait',
    });
    db.heroes.push({
      ...db.heroes.find((h) => h.id === 'hero_testiel')!,
      id: 'hero_chain_dummy',
      traitId: 'trait_empty',
      qSkillId: 'skill_chain_wait',
      wSkillId: 'skill_chain_wait',
    });

    const { state: s0 } = createBattleState(['hero_chain_caster'], ['hero_chain_dummy'], db, 61);
    const allyId = s0.livingIds.find((id) => s0.characters[id].team === 'allies')!;
    const enemyId = s0.livingIds.find((id) => s0.characters[id].team === 'enemies')!;

    const after = submitTurn(
      s0,
      [
        { characterInstanceId: allyId, aimId: enemyId, act: 'Q', decision: 0 },
        { characterInstanceId: enemyId, aimId: enemyId, act: 'W', decision: 1 },
      ],
      db
    ).state;

    // 6 chained effects of 5 dmg each (Fire -> Frost -> Lightning -> Arcane -> Dark -> Holy) = 30 damage!
    expect(after.characters[enemyId].status.Current_Life).toBe(70);
  });
});
