import { describe, expect, it } from 'vitest';
import { createSeedDatabase } from '../../data/seedDatabase';
import type { ElementDef, HeroDef, SkillDef, TraitDef } from '../../types/game';
import { generateAiOrders } from '../ai';
import { evaluateSkillBalance } from '../balance';
import { createBattleState, submitTurn } from '../battleEngine';
import {
  clampDecisionForSkill,
  resolveActionIcon,
  resolveDecisionOptionIcon,
  resolveRuntimeDecisionChoices,
} from '../decisions';
import { describeSkillOrTrait } from '../describe';
import { buildDynamicAssetGallery } from '../../utils/assets';

describe('Decisions 2.0 (Named Choices, Numeric Sliders, Stored Pickers & Formulas)', () => {
  it('supports rich named choices filtering both Actions and individual Effects', () => {
    const db = createSeedDatabase();
    const skill: SkillDef = {
      id: 'skill_dec_branch',
      name: 'Adaptive Strike',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 2,
      decisionLabels: ['Fire Cleave', 'Holy Mend'],
      decisionConfig: {
        mode: 'choices',
        prompt: 'Choose Stance',
        options: [
          {
            value: 1,
            label: 'Fire Cleave',
            icon: './assets/images/Empty.png',
            description: 'Deal 15 Fire damage to enemy',
          },
          {
            value: 2,
            label: 'Holy Mend',
            icon: './assets/images/Tittle.png',
            description: 'Heal self for 20 Holy',
          },
        ],
      },
      actions: [
        {
          id: 'act_adaptive',
          name: 'Adaptive Strike',
          icon: './assets/images/Empty.png',
          priority: 200,
          actionClass: 'Attack',
          actionType: 'Armed',
          actionStyle: 'Melee',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0, // Shared action; branches live on individual Effects!
          effects: [
            {
              id: 'fx_dec_fire',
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
              decisionBound: 1,
              intensity: 15,
              force: 'Fire',
            },
            {
              id: 'fx_dec_heal',
              type: 'Heal',
              classification: 'Instant',
              order: 1,
              absolutePriority: false,
              priority: 0,
              absoluteChance: true,
              chance: 100,
              accuracy: 100,
              caster: 'Caster',
              target: 'Self',
              decisionBound: 2,
              intensity: 20,
              force: 'Holy',
            },
          ],
        },
      ],
    };
    const noopSkill: SkillDef = {
      id: 'skill_dec_noop',
      name: 'Wait',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [],
    };
    db.skills.push(skill, noopSkill);

    const tester: HeroDef = {
      ...db.heroes.find((h) => h.id === 'hero_testiel')!,
      id: 'hero_dec_tester',
      traitId: 'trait_empty',
      qSkillId: 'skill_dec_branch',
      wSkillId: 'skill_dec_noop',
    };
    db.heroes.push(tester);

    const { state: s0 } = createBattleState(['hero_dec_tester'], ['hero_dec_tester'], db, 101);
    const aId = s0.livingIds.find((id) => s0.characters[id].team === 'allies')!;
    const bId = s0.livingIds.find((id) => s0.characters[id].team === 'enemies')!;

    // Runtime options expose rich icons & descriptions
    const resolved = resolveRuntimeDecisionChoices(
      s0,
      s0.characters[aId],
      s0.characters[bId],
      skill,
      db
    );
    expect(resolved.mode).toBe('choices');
    expect(resolved.options[0].icon).toBe('./assets/images/Empty.png');
    expect(resolved.options[1].description).toBe('Heal self for 20 Holy');

    // Choice #1 -> deals 15 Fire damage to B, does NOT heal A
    s0.characters[aId].status.Current_Life = 70;
    const t1 = submitTurn(
      s0,
      [
        { characterInstanceId: aId, aimId: bId, act: 'Q', decision: 1 },
        { characterInstanceId: bId, aimId: bId, act: 'W', decision: 0 },
      ],
      db
    ).state;
    expect(t1.characters[bId].status.Current_Life).toBe(85);
    expect(t1.characters[aId].status.Current_Life).toBe(70);

    // Choice #2 -> heals A by 20 (70 -> 90), does NOT damage B
    const t2 = submitTurn(
      s0,
      [
        { characterInstanceId: aId, aimId: bId, act: 'Q', decision: 2 },
        { characterInstanceId: bId, aimId: bId, act: 'W', decision: 0 },
      ],
      db
    ).state;
    expect(t2.characters[bId].status.Current_Life).toBe(100);
    expect(t2.characters[aId].status.Current_Life).toBe(90);

    // Descriptions and balance reflect effect-level decision branching
    const summary = describeSkillOrTrait(skill, db);
    expect(summary).toContain('[Fire Cleave]');
    expect(summary).toContain('[Holy Mend]');
    expect(evaluateSkillBalance(skill, db).score).toBeGreaterThan(0);
  });

  it('supports Numeric Slider decisions scaling Intensity, Extra Duration, and Priority formulas with dynamic max bounds', () => {
    const db = createSeedDatabase();
    const chargeBuff: ElementDef = {
      id: 'buff_biomass_charge',
      category: 'Buff',
      name: 'Biomass Charge',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      duration: 5,
      stackable: true,
      permanent: true,
      unique: false,
      effects: [],
      triggers: [],
    };
    const shieldBuff: ElementDef = {
      id: 'buff_scaled_dur',
      category: 'Buff',
      name: 'Chitin Shell',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      duration: 1,
      stackable: false,
      permanent: false,
      unique: false,
      effects: [],
      triggers: [],
    };
    db.buffs.push(chargeBuff, shieldBuff);

    const chargeTrait: TraitDef = {
      id: 'trait_start_4_charges',
      name: 'Starts with 4 Biomass',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      actions: [
        {
          id: 'act_4c',
          name: 'Load Biomass',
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
              id: 'fx_4c',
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
              intensity: 4,
              operation: 'Add',
              elementSelector: 'Static',
              entityId: 'buff_biomass_charge',
            },
          ],
        },
      ],
    };
    db.traits.push(chargeTrait);

    const spentSkill: SkillDef = {
      id: 'skill_biomass_spend',
      name: 'Spore Salvo',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      decisionConfig: {
        mode: 'number',
        prompt: 'Spend Biomass Charges',
        minExpr: '1',
        maxExpr: "buffStacks(caster, 'buff_biomass_charge')",
        step: 1,
        defaultValue: 2,
      },
      actions: [
        {
          id: 'act_spend',
          name: 'Spore Salvo',
          icon: './assets/images/Empty.png',
          priority: 100,
          priorityFormula: { mode: 'expr', expression: '100 + decision * 100' },
          actionClass: 'Ability',
          actionType: 'Harmful',
          actionStyle: 'Magic',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_spend_dmg',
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
              intensityFormula: { mode: 'expr', expression: 'decision * 5' },
              force: 'Chemical',
            },
            {
              id: 'fx_spend_shell',
              type: 'Buff',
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
              intensity: 1,
              operation: 'Add',
              elementSelector: 'Static',
              entityId: 'buff_scaled_dur',
              durationFormula: { mode: 'expr', expression: 'decision' },
            },
          ],
        },
      ],
    };
    const noopSkill: SkillDef = {
      id: 'skill_num_noop',
      name: 'Wait',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [],
    };
    db.skills.push(spentSkill, noopSkill);

    const sliderHero: HeroDef = {
      ...db.heroes.find((h) => h.id === 'hero_testiel')!,
      id: 'hero_slider',
      traitId: 'trait_start_4_charges',
      qSkillId: 'skill_biomass_spend',
      wSkillId: 'skill_num_noop',
    };
    const slowEnemy: HeroDef = {
      ...sliderHero,
      id: 'hero_slow_dummy',
      traitId: 'trait_empty',
      qSkillId: 'skill_num_noop',
    };
    db.heroes.push(sliderHero, slowEnemy);

    const { state: s0 } = createBattleState(['hero_slider'], ['hero_slow_dummy'], db, 202);
    const aId = s0.livingIds.find((id) => s0.characters[id].team === 'allies')!;
    const bId = s0.livingIds.find((id) => s0.characters[id].team === 'enemies')!;

    const resolved = resolveRuntimeDecisionChoices(
      s0,
      s0.characters[aId],
      s0.characters[bId],
      spentSkill,
      db
    );
    expect(resolved.mode).toBe('number');
    expect(resolved.min).toBe(1);
    expect(resolved.max).toBe(4);
    expect(clampDecisionForSkill(99, resolved)).toBe(4); // clamped to buffStacks = 4!

    // Cast with decision = 3 -> deals 3 * 5 = 15 dmg, applies Chitin Shell for 1 + 3 - 1 = 3t (after turn-end decrement: 3t!)
    const turn1 = submitTurn(
      s0,
      [
        { characterInstanceId: aId, aimId: bId, act: 'Q', decision: 3 },
        { characterInstanceId: bId, aimId: bId, act: 'W', decision: 0 },
      ],
      db
    );
    expect(turn1.state.characters[bId].status.Current_Life).toBe(85);
    const shell = turn1.state.characters[aId].buffs.find((b) => b.defId === 'buff_scaled_dur');
    // Base duration 1 + extra duration 3 = 4 turns; minus 1 turn end-of-turn decrement = 3 turns!
    expect(shell?.duration).toBe(3);
    // Priority formula 100 + 3*100 = 400 -> scaled by Speed(3)+10 = 13 -> around ~5200
    const actStep = turn1.steps.find((st) => st.kind === 'action');
    expect(actStep?.priority ?? 0).toBeGreaterThan(4000);

    // Even if client sends out-of-range 99, battleEngine clamps to max=4 -> 20 dmg
    const clampedTurn = submitTurn(
      s0,
      [
        { characterInstanceId: aId, aimId: bId, act: 'Q', decision: 99 },
        { characterInstanceId: bId, aimId: bId, act: 'W', decision: 0 },
      ],
      db
    ).state;
    expect(clampedTurn.characters[bId].status.Current_Life).toBe(80);
  });

  it('supports Stored Element Picker + StoredInCasterByDecision (Abathur Mutation Weaving pattern)', () => {
    const db = createSeedDatabase();
    const seqContainer: ElementDef = {
      id: 'buff_seq_dna',
      category: 'Buff',
      name: 'Sequenced Traits',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      duration: 5,
      stackable: false,
      permanent: true,
      unique: false,
      effects: [],
      triggers: [],
    };
    const alphaBuff: ElementDef = {
      id: 'buff_dna_alpha',
      category: 'Buff',
      name: 'Alpha Carapace',
      title: '',
      text: '',
      icon: './assets/images/elements/Biomass.png',
      links: [],
      duration: 3,
      stackable: false,
      permanent: false,
      unique: false,
      effects: [],
      triggers: [],
    };
    const betaBuff: ElementDef = {
      id: 'buff_dna_beta',
      category: 'Buff',
      name: 'Beta Venom',
      title: '',
      text: '',
      icon: './assets/images/elements/Failed Larvae.png',
      links: [],
      duration: 3,
      stackable: false,
      permanent: false,
      unique: false,
      effects: [],
      triggers: [],
    };
    db.buffs.push(seqContainer, alphaBuff, betaBuff);

    const weaveSkill: SkillDef = {
      id: 'skill_weave_stored',
      name: 'Mutation Weaving',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      decisionConfig: {
        mode: 'stored',
        prompt: 'Select Sequenced Buff to Weave',
        storageElementId: 'buff_seq_dna',
        storageOwner: 'Caster',
      },
      actions: [
        {
          id: 'act_weave',
          name: 'Weave',
          icon: './assets/images/Empty.png',
          priority: 200,
          actionClass: 'Ability',
          actionType: 'Harmless',
          actionStyle: 'Morphing',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_weave',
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
              elementSelector: 'StoredInCasterByDecision',
              entityId: 'buff_seq_dna',
            },
          ],
        },
      ],
    };
    const noopSkill: SkillDef = {
      id: 'skill_stored_noop',
      name: 'Wait',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [],
    };
    db.skills.push(weaveSkill, noopSkill);

    const weaver: HeroDef = {
      ...db.heroes.find((h) => h.id === 'hero_abathur')!,
      id: 'hero_dna_weaver',
      traitId: 'trait_empty',
      qSkillId: 'skill_weave_stored',
      wSkillId: 'skill_stored_noop',
      eSkillId: 'skill_stored_noop',
      rSkillId: 'skill_stored_noop',
    };
    db.heroes.push(weaver);

    const { state: s0 } = createBattleState(['hero_dna_weaver'], ['hero_dna_weaver'], db, 303);
    const casterId = s0.livingIds.find((id) => s0.characters[id].team === 'allies')!;
    const allyOrFoeId = s0.livingIds.find((id) => s0.characters[id].team === 'enemies')!;

    // Inject Sequenced Traits container holding two distinct buffs in storage
    s0.characters[casterId].buffs.push({
      instanceId: 'el_seq_1',
      defId: 'buff_seq_dna',
      category: 'Buff',
      name: 'Sequenced Traits',
      icon: './assets/images/Empty.png',
      charges: 1,
      duration: 5,
      stackable: false,
      permanent: true,
      unique: false,
      casterId,
      holderId: casterId,
      priority: 100,
      storage: [
        { kind: 'entity', value: 'buff_dna_alpha', label: 'Alpha Carapace' },
        { kind: 'entity', value: 'buff_dna_beta', label: 'Beta Venom' },
      ],
      vars: {},
      appliedModifiers: [],
      triggers: [],
      periodicEffects: [],
    });

    const resolved = resolveRuntimeDecisionChoices(
      s0,
      s0.characters[casterId],
      s0.characters[allyOrFoeId],
      weaveSkill,
      db
    );
    expect(resolved.mode).toBe('stored');
    expect(resolved.options).toHaveLength(2);
    expect(resolved.options[0]).toMatchObject({ value: 1, label: 'Alpha Carapace' });
    expect(resolved.options[1]).toMatchObject({ value: 2, label: 'Beta Venom' });

    // Choosing decision 2 applies Beta Venom (not Alpha Carapace)
    const afterPick2 = submitTurn(
      s0,
      [
        { characterInstanceId: casterId, aimId: allyOrFoeId, act: 'Q', decision: 2 },
        { characterInstanceId: allyOrFoeId, aimId: allyOrFoeId, act: 'W', decision: 0 },
      ],
      db
    ).state;
    expect(afterPick2.characters[allyOrFoeId].buffs.some((b) => b.defId === 'buff_dna_beta')).toBe(true);
    expect(afterPick2.characters[allyOrFoeId].buffs.some((b) => b.defId === 'buff_dna_alpha')).toBe(false);

    // AI picks a valid stored choice without crashing
    const aiOrders = generateAiOrders(s0, 'allies', db);
    expect(aiOrders[0].decision).toBeGreaterThanOrEqual(1);
    expect(aiOrders[0].decision).toBeLessThanOrEqual(2);
  });

  it('inherits Action <-> Decision <-> Skill icons bidirectionally and builds a deduplicated dynamic gallery', () => {
    const db = createSeedDatabase();
    const skill: SkillDef = {
      id: 'sk_inherit_test',
      name: 'Inherit Test',
      title: '',
      text: '',
      icon: './assets/images/skills/Vine Whip.jpeg',
      links: [],
      decisionBounds: 3,
      decisionConfig: {
        mode: 'choices',
        options: [
          { value: 1, label: 'Opt With Icon', icon: './assets/images/elements/Bulb.jpeg' },
          { value: 2, label: 'Opt Inherits From Action', icon: '' },
          { value: 3, label: 'Opt Falls Back To Skill', icon: './assets/images/Empty.png' },
        ],
      },
      actions: [
        {
          id: 'a1',
          name: 'A1',
          icon: '', // should inherit Opt #1's icon
          priority: 100,
          castTime: 250,
          actionClass: 'Ability',
          actionType: 'Harmless',
          actionStyle: 'Morphing',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 1,
          effects: [],
        },
        {
          id: 'a2',
          name: 'A2',
          icon: './assets/images/skills/Solar Beam.jpeg', // explicit override; Opt #2 inherits this!
          priority: 100,
          castTime: 250,
          actionClass: 'Ability',
          actionType: 'Harmless',
          actionStyle: 'Morphing',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 2,
          effects: [],
        },
        {
          id: 'a3',
          name: 'A3',
          icon: '', // falls back to skill icon
          priority: 100,
          castTime: 250,
          actionClass: 'Ability',
          actionType: 'Harmless',
          actionStyle: 'Morphing',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 3,
          effects: [],
        },
      ],
    };

    expect(resolveActionIcon(skill.actions[0], skill)).toBe('./assets/images/elements/Bulb.jpeg');
    expect(resolveActionIcon(skill.actions[1], skill)).toBe('./assets/images/skills/Solar Beam.jpeg');
    expect(resolveActionIcon(skill.actions[2], skill)).toBe('./assets/images/skills/Vine Whip.jpeg');

    const opts = skill.decisionConfig!.options!;
    expect(resolveDecisionOptionIcon(opts[0], skill)).toBe('./assets/images/elements/Bulb.jpeg');
    expect(resolveDecisionOptionIcon(opts[1], skill)).toBe('./assets/images/skills/Solar Beam.jpeg');
    expect(resolveDecisionOptionIcon(opts[2], skill)).toBe('./assets/images/skills/Vine Whip.jpeg');

    // Dynamic gallery merges local folder scan + DB icons + uploaded data URLs without duplicates
    const uploadedDataUrl = 'data:image/webp;base64,AAAA1111';
    db.heroes[0].icon = uploadedDataUrl;
    const gallery = buildDynamicAssetGallery(db, {
      characters: [
        { label: 'Bulbasaur', path: './assets/images/characters/Bulbasaur.jpeg' },
        { label: 'NewLocal', path: './assets/images/characters/NewLocal.png' },
      ],
      skills: [],
      elements: [],
      universes: [],
    });

    const uploadedGroup = gallery.find((g) => g.title.includes('Uploaded'));
    expect(uploadedGroup?.items.some((i) => i.path === uploadedDataUrl)).toBe(true);

    const charGroup = gallery.find((g) => g.title === 'Characters')!;
    const bulbaMatches = charGroup.items.filter((i) => i.path.includes('Bulbasaur.jpeg'));
    expect(bulbaMatches).toHaveLength(1);
    expect(charGroup.items.some((i) => i.path.includes('NewLocal.png'))).toBe(true);
  });
});
