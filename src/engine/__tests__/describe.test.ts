import { describe, expect, it } from 'vitest';
import { createSeedDatabase } from '../../data/seedDatabase';
import type { SkillDef } from '../../types/game';
import { createDefaultBalanceConfig } from '../balanceConfig';
import {
  buildSkillDescriptionModel,
  describeActionFluid,
  describeEffect,
  describeElement,
  describeSkillOrTrait,
  describeTriggerRule,
  generateHeroOverview,
} from '../describe';
import { TRIGGER_EVENT_SEMANTICS, TRIGGER_GROUPS } from '../taxonomy';

describe('Smart Description Engine', () => {
  it('describes Biomass Harvester fluidly without duplicating speed adverb in text while preserving it in header', () => {
    const db = createSeedDatabase();
    const harvester = db.traits.find((t) => t.id === 'trait_biomass_harvester');
    expect(harvester).toBeDefined();

    const model = buildSkillDescriptionModel(harvester!, db, false);
    expect(model.sharedClassification?.label).toBe('Harmless · Morphing · Ability');
    expect(model.sharedPriority?.priority).toBe(0);
    expect(model.sharedPriority?.adverb).toBe('Instantly');
    expect(model.summaryText).toBe('Apply 1x Biomass Gathering on all allied heroes.');
  });

  it('appends ", for each ..." when both action target and effect target specify explicit non-Aim scopes', () => {
    const db = createSeedDatabase();
    const skill: SkillDef = {
      id: 'skill_cross_target',
      name: 'Hive Resonance',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_cross',
          name: 'Resonate',
          icon: './assets/images/Empty.png',
          priority: 200,
          actionClass: 'Ability',
          actionType: 'Harmless',
          actionStyle: 'Morphing',
          caster: 'Self',
          target: 'AllAlliedHeroes',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_cross',
              type: 'Buff',
              classification: 'Instant',
              order: 0,
              absolutePriority: false,
              priority: 0,
              absoluteChance: true,
              chance: 100,
              accuracy: 100,
              caster: 'Caster',
              target: 'AllAlliedHeroes',
              decisionBound: 0,
              intensity: 1,
              operation: 'Add',
              elementSelector: 'Static',
              entityId: 'buff_biomass_gathering',
            },
          ],
        },
      ],
    };

    expect(describeSkillOrTrait(skill, db)).toBe(
      'Apply 1x Biomass Gathering on all allied heroes, for each allied hero.'
    );
  });

  it('describes Chaos Strike with "the target", every turn, rest of the battle, and uniqueness', () => {
    const db = createSeedDatabase();
    const chaos = db.buffs.find((b) => b.id === 'buff_chaos_strike');
    expect(chaos).toBeDefined();

    expect(describeElement(chaos!, db)).toBe(
      'Deal 10 Slashing+Soul damage to the target every turn, for the rest of the battle. Only one of these can be active at a time.'
    );
  });

  it('describes Experimental Larvae as a compact normalized OR pool without minion Aim or adverb clutter', () => {
    const db = createSeedDatabase();
    const larvae = db.skills.find((s) => s.id === 'skill_experimental_larvae');
    expect(larvae).toBeDefined();

    const model = buildSkillDescriptionModel(larvae!, db, true);
    expect(model.sharedClassification?.label).toBe('Harmless · Morphing · Ability');
    expect(model.sharedPriority?.adverb).toBe('Quickly');
    expect(model.summaryText).toBe('Spawn 1x Healthy Larva (25%) or 1x Failed Larva (75%).');
  });

  it('joins mixed OR pool effects cleanly with "or"', () => {
    const db = createSeedDatabase();
    const mixedText = describeActionFluid(
      {
        id: 'act_mixed',
        name: 'Risky Ritual',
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
            id: 'fx_m1',
            type: 'Minion',
            classification: 'Instant',
            order: 0,
            absolutePriority: false,
            priority: 0,
            absoluteChance: false,
            chance: 25,
            accuracy: 100,
            caster: 'Caster',
            target: 'Aim',
            decisionBound: 0,
            intensity: 1,
            operation: 'Add',
            elementSelector: 'Static',
            entityId: 'minion_healthy_larva',
          },
          {
            id: 'fx_m2',
            type: 'Damage',
            classification: 'Instant',
            order: 1,
            absolutePriority: false,
            priority: 0,
            absoluteChance: false,
            chance: 75,
            accuracy: 100,
            caster: 'Caster',
            target: 'Self',
            decisionBound: 0,
            intensity: 5,
            force: 'Slashing',
          },
        ],
      },
      db
    );

    expect(mixedText).toBe('Spawn 1x Healthy Larva (25%) or deal 5 Slashing damage to yourself (75%).');
  });

  it('formats dynamic element selectors naturally without redundant target suffixes', () => {
    const db = createSeedDatabase();

    const seqExtraction = db.skills.find((s) => s.id === 'skill_sequence_extraction')!;
    expect(describeSkillOrTrait(seqExtraction, db)).toBe(
      'Deal 10 Piercing damage to the target, then absorb a random buff from the target.'
    );

    const mutWeaving = db.skills.find((s) => s.id === 'skill_mutation_weaving')!;
    expect(describeSkillOrTrait(mutWeaving, db)).toBe(
      'Apply a random buff on the target.'
    );

    expect(
      describeEffect(
        {
          id: 'dyn_1',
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
          elementSelector: 'RandomOnTarget',
        },
        db
      )
    ).toBe('Apply a random buff (of those on the target)');

    expect(
      describeEffect(
        {
          id: 'dyn_2',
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
          elementSelector: 'NewestOnTarget',
        },
        db
      )
    ).toBe('Apply the newest buff on the target');

    expect(
      describeEffect(
        {
          id: 'dyn_3',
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
          elementSelector: 'NewestOnCaster',
        },
        db
      )
    ).toBe('Apply the newest buff from yourself on the target');

    expect(
      describeEffect(
        {
          id: 'dyn_4',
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
          operation: 'Remove',
          elementSelector: 'OldestOnCaster',
        },
        db
      )
    ).toBe('Dispel the oldest buff from yourself');
  });

  it('updates header priority adverb dynamically from db.balanceConfig', () => {
    const db = createSeedDatabase();
    const cfg = createDefaultBalanceConfig();
    cfg.presets.priority.tiers[3].adverb = 'Swiftly';
    db.balanceConfig = cfg;

    const larvae = db.skills.find((s) => s.id === 'skill_experimental_larvae')!;
    const model = buildSkillDescriptionModel(larvae, db, true);
    expect(model.sharedPriority?.adverb).toBe('Swiftly');
  });

  it('describes trigger rules with reader perspective ("yourself"), "it", and literal role fallbacks', () => {
    const db = createSeedDatabase();

    const bioGather = db.buffs.find((b) => b.id === 'buff_biomass_gathering')!;
    expect(describeElement(bioGather, db)).toBe(
      'When dealing life damage, gain 10% of it as Biomass. Lasts for the rest of the battle.'
    );

    const warblade = db.items.find((i) => i.id === 'item_warblade')!;
    expect(describeElement(warblade, db)).toBe(
      'When dealing life damage, heal yourself for 25% of it × stacks (Fire+Soul). Lasts for the rest of the battle. Conjured in battle only. Only one of these can be active at a time.'
    );

    const aegis = db.barriers.find((b) => b.id === 'barrier_aegis')!;
    expect(describeElement(aegis, db)).toBe(
      'When a barrier breaks, deal 8 Shocking damage to the barrier breaker. Lasts 3 turns.'
    );

    const chrysalis = db.barriers.find((b) => b.id === 'barrier_chrysalis')!;
    expect(describeElement(chrysalis, db)).toBe(
      'When a status changes (if status is Maximum Life and amount > 0), heal yourself for 100% of the status change amount (Flesh). Lasts 3 turns. Only one of these can be active at a time.'
    );

    // Global Fields use literal role labels instead of reader perspective ("yourself")
    const fieldText = describeTriggerRule(
      {
        id: 'trig_field_multi',
        event: 'DealingLifeDamage',
        conditions: [],
        reactions: [
          {
            kind: 'dispatchEffect',
            intensityFormula: { mode: 'scaled', source: 'TriggerIntensity', percent: 10 },
            effect: {
              id: 'fx_f1',
              type: 'Heal',
              classification: 'Instant',
              order: 0,
              absolutePriority: false,
              priority: 0,
              absoluteChance: true,
              chance: 100,
              accuracy: 100,
              caster: 'Self',
              target: 'TriggerCaster',
              decisionBound: 0,
              intensity: 1,
              force: 'Holy',
            },
          },
          {
            kind: 'dispatchEffect',
            intensityFormula: { mode: 'scaled', source: 'TriggerIntensity', percent: 50 },
            effect: {
              id: 'fx_f2',
              type: 'Damage',
              classification: 'Instant',
              order: 1,
              absolutePriority: false,
              priority: 0,
              absoluteChance: true,
              chance: 100,
              accuracy: 100,
              caster: 'Self',
              target: 'TriggerTarget',
              decisionBound: 0,
              intensity: 1,
              force: 'Fire',
            },
          },
        ],
      },
      db,
      { isField: true }
    );
    expect(fieldText).toBe(
      'When dealing life damage, heal the damage dealer for 10% of it (Holy), and deal 50% of the life damage dealt Fire damage to the damaged target'
    );
  });

  it('defines non-empty semantics metadata for every trigger event in TRIGGER_GROUPS', () => {
    for (const grp of TRIGGER_GROUPS) {
      for (const item of grp.events) {
        const meta = TRIGGER_EVENT_SEMANTICS[item.event];
        expect(meta).toBeDefined();
        expect(meta.whenClause.length).toBeGreaterThan(0);
        expect(meta.casterLabel.length).toBeGreaterThan(0);
        expect(meta.targetLabel.length).toBeGreaterThan(0);
        expect(meta.valueLabel.length).toBeGreaterThan(0);
      }
    }
  });

  it('generates natural prose for Bulbasaur kit, formulas, self-gains, Field "for", Modifier Denials, and Choices', () => {
    const db = createSeedDatabase();

    // Overgrow: self buff -> "Gain", self heal -> "yourself", sequential -> "then"
    const overgrow = db.traits.find((t) => t.id === 'trait_overgrow')!;
    expect(describeSkillOrTrait(overgrow, db)).toBe(
      'Gain 1x Overgrow, then heal yourself for 20 (Grass).'
    );

    // Vine Whip: smart Choice factorization preserving linked buff names
    const vineWhip = db.skills.find((s) => s.id === 'skill_vine_whip')!;
    expect(describeSkillOrTrait(vineWhip, db)).toBe(
      'Choose one to apply on the target: Vine Whip: Disarm, Vine Whip: Hurling, Vine Whip: Isolation, or Vine Whip: Root.'
    );

    // Vine Whip Buff: Modifier Denial omits "(1t)" and reads clearly
    const vineDisarm = db.buffs.find((b) => b.id === 'buff_vine_disarm')!;
    expect(describeElement(vineDisarm, db)).toBe(
      'Keep the holder under Disarm (while active). Lasts for the rest of the battle. Only one of these can be active at a time.'
    );

    // Leech Seed: no pre-condition on skill; Field "for [unit]" + dynamic Bulb caster Life Drain wording
    const leechSeed = db.skills.find((s) => s.id === 'skill_leech_seed')!;
    expect(describeSkillOrTrait(leechSeed, db)).toBe('Establish 1x Leech Seed for Bulb.');
    const leechField = db.fields.find((f) => f.id === 'field_leech_seed')!;
    expect(describeElement(leechField, db)).toBe(
      'Drain 1 (Grass) Current Life from everyone to allied Bulb every turn for 4 turns.'
    );

    // Petal Dance: humanized sequenceCountFormula ("once for each 10 of your Maximum Health")
    const petalDance = db.skills.find((s) => s.id === 'skill_petal_dance')!;
    expect(describeSkillOrTrait(petalDance, db)).toBe(
      'Deal 1 Grass damage to a random enemy, repeated once for each 10 of your Maximum Health.'
    );

    // Solar Beam: humanized var(...) expression ("the stored healing from Solar Charge")
    const solarBeam = db.skills.find((s) => s.id === 'skill_solar_beam')!;
    const solarText = describeSkillOrTrait(solarBeam, db);
    expect(solarText).toContain('Gain 1x Solar Charge.');
    expect(solarText).toContain(
      'Deal the stored healing from Solar Charge as Grass damage to the target, then dispel 1x Solar Charge from yourself.'
    );

    // Direct Denial choice factorization
    const denyChoiceText = describeActionFluid(
      {
        id: 'act_deny_choice',
        name: 'Hex',
        icon: './assets/images/Empty.png',
        priority: 100,
        actionClass: 'Ability',
        actionType: 'Harmful',
        actionStyle: 'Magic',
        caster: 'Self',
        target: 'Aim',
        decisionBound: 0,
        effects: (['Disarm', 'Root', 'Silence'] as const).map((denial, idx) => ({
          id: `fx_d_${idx}`,
          type: 'Denial',
          classification: 'Instant',
          order: idx,
          absolutePriority: false,
          priority: 0,
          absoluteChance: true,
          chance: 100,
          accuracy: 100,
          caster: 'Caster',
          target: 'Aim',
          decisionBound: idx + 1,
          intensity: 1,
          operation: 'Add',
          denial,
        })),
      },
      db
    );
    expect(denyChoiceText).toBe('Choose what to deny the target for 1 turn: Disarm, Root, or Silence.');
  });

  it('generates programmatic Hero Overviews with summary, strengths, and weaknesses', () => {
    const db = createSeedDatabase();
    const bulba = db.heroes.find((h) => h.id === 'hero_bulbasaur')!;
    const abathur = db.heroes.find((h) => h.id === 'hero_abathur')!;

    const bulbaOv = generateHeroOverview(bulba, db);
    expect(bulbaOv.summary).toContain('Bulbasaur');
    expect(bulbaOv.summary).toContain('Grass');
    expect(bulbaOv.strengths.some((s) => s.toLowerCase().includes('drain'))).toBe(true);
    expect(bulbaOv.weaknesses.some((w) => w.toLowerCase().includes('long cast'))).toBe(true);

    const abaOv = generateHeroOverview(abathur, db);
    expect(abaOv.summary).toContain('Abathur');
    expect(abaOv.strengths.length).toBeGreaterThan(0);
    expect(abaOv.weaknesses.length).toBeGreaterThan(0);
  });
});
