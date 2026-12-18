import { describe, expect, it } from 'vitest';
import { createSeedDatabase } from '../../data/seedDatabase';
import type { ElementDef, HeroDef, SkillDef, TriggerRule } from '../../types/game';
import { resolveAssetUrl } from '../../utils/assets';
import {
  estimateConditionLikelihood,
  evaluateActionBalance,
  evaluateElementBalance,
  evaluateHeroBalance,
  evaluateSkillBalance,
  evaluateTriggerRuleDetailed,
  scoreMinLife,
  scorePriority,
  scoreStartingLifePct,
} from '../balance';
import { createDefaultBalanceConfig } from '../balanceConfig';
import { getOperationOptionsForEffectType } from '../taxonomy';

describe('Asset URL resolution, Element Glossary & Balancing System', () => {
  it('resolves relative asset URLs cleanly for local and GitHub Pages subpaths', () => {
    expect(resolveAssetUrl('./assets/images/Tittle.png', './')).toBe('./assets/images/Tittle.png');
    expect(resolveAssetUrl("./assets/images/skills/ILLI Azzinoth's Legacy.png", '/Fan-Made-Arena-Web/')).toBe(
      '/Fan-Made-Arena-Web/assets/images/skills/ILLI%20Azzinoth\'s%20Legacy.png'
    );
    expect(resolveAssetUrl('assets/images/elements/zyro-image (1).png', '/Fan-Made-Arena-Web')).toBe(
      '/Fan-Made-Arena-Web/assets/images/elements/zyro-image%20(1).png'
    );
    expect(resolveAssetUrl('data:image/png;base64,AAA', '/Fan-Made-Arena-Web/')).toBe('data:image/png;base64,AAA');
    expect(resolveAssetUrl(undefined, './')).toBe('./assets/images/Empty.png');
  });

  it('returns exact rescued glossary operation verbs per element type', () => {
    expect(getOperationOptionsForEffectType('Buff').map((o) => o.label)).toEqual([
      'Apply',
      'Dispel',
      'Absorb',
      'Expel',
    ]);
    expect(getOperationOptionsForEffectType('Barrier').map((o) => o.label)).toEqual([
      'Build',
      'Detach',
      'Replace',
      'Transfer',
    ]);
    expect(getOperationOptionsForEffectType('Item').map((o) => o.label)).toEqual([
      'Create',
      'Break',
      'Steal',
      'Give',
    ]);
    expect(getOperationOptionsForEffectType('Field').map((o) => o.label)).toEqual([
      'Establish',
      'Destroy',
      'Claim',
      'Pass',
    ]);
    expect(getOperationOptionsForEffectType('Minion').map((o) => o.label)).toEqual([
      'Spawn',
      'Unsummon',
      'Enslave',
      'Bind',
      'Transform',
    ]);
  });

  it('matches exact priority balancing anchor points', () => {
    expect(scorePriority(2000)).toBe(-100);
    expect(scorePriority(1000)).toBe(-25);
    expect(scorePriority(500)).toBe(0);
    expect(scorePriority(250)).toBe(25);
    expect(scorePriority(0)).toBe(100);
  });

  it('scores underpowered, balanced, and overpowered skills accurately', () => {
    const db = createSeedDatabase();

    const makeTestSkill = (priority: number, damage: number, accuracy = 100): SkillDef => ({
      id: 'sk_bal_test',
      name: 'Bal Test',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_bal',
          name: 'Strike',
          icon: './assets/images/Empty.png',
          priority,
          actionClass: 'Attack',
          actionType: 'Armed',
          actionStyle: 'Melee',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_bal',
              type: 'Damage',
              classification: 'Instant',
              order: 0,
              absolutePriority: false,
              priority: 0,
              absoluteChance: true,
              chance: 100,
              accuracy,
              caster: 'Caster',
              target: 'Aim',
              decisionBound: 0,
              intensity: damage,
              force: 'Slashing',
            },
          ],
        },
      ],
    });

    // 20 dmg @ 100 priority = +60 dmg + 0 prio - 60 baseline = 0 (Balanced)
    const balanced = evaluateSkillBalance(makeTestSkill(100, 20), db);
    expect(balanced.score).toBe(0);
    expect(balanced.verdict).toBe('balanced');

    // 5 dmg @ 10 priority = +15 dmg - 100 prio - 60 baseline = -145 (Underpowered)
    const weak = evaluateSkillBalance(makeTestSkill(10, 5), db);
    expect(weak.score).toBeLessThan(-15);
    expect(weak.verdict).toBe('underpowered');

    // 60 dmg @ 500 priority = +180 dmg + 100 prio - 60 baseline = +220 (Overpowered)
    const strong = evaluateSkillBalance(makeTestSkill(500, 60), db);
    expect(strong.score).toBeGreaterThan(15);
    expect(strong.verdict).toBe('overpowered');

    // Lowering accuracy reduces score proportionally
    const inaccurate = evaluateSkillBalance(makeTestSkill(100, 20, 50), db);
    expect(inaccurate.score).toBeLessThan(balanced.score);
  });

  it('evaluates hero stat deltas in Hero balance report', () => {
    const db = createSeedDatabase();
    const baseHero: HeroDef = structuredClone(db.heroes[0]);
    const baseScore = evaluateHeroBalance(baseHero, db).score;

    const buffedHero: HeroDef = {
      ...baseHero,
      stats: { ...baseHero.stats, maximumLife: 130, currentLife: 130, speed: 125 },
    };
    const buffedScore = evaluateHeroBalance(buffedHero, db).score;
    expect(buffedScore).toBeGreaterThan(baseScore);
  });

  it('weights OR pools by normalized chance while summing AND effects', () => {
    const db = createSeedDatabase();
    const orAction = evaluateActionBalance(
      {
        id: 'act_or',
        name: 'OR Choice',
        icon: './assets/images/Empty.png',
        priority: 100,
        actionClass: 'Attack',
        actionType: 'Armed',
        actionStyle: 'Melee',
        caster: 'Self',
        target: 'Aim',
        decisionBound: 0,
        effects: [
          {
            id: 'f1',
            type: 'Damage',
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
            intensity: 40,
            force: 'Slashing',
          },
          {
            id: 'f2',
            type: 'Damage',
            classification: 'Instant',
            order: 1,
            absolutePriority: false,
            priority: 0,
            absoluteChance: false,
            chance: 75,
            accuracy: 100,
            caster: 'Caster',
            target: 'Aim',
            decisionBound: 0,
            intensity: 20,
            force: 'Slashing',
          },
        ],
      },
      db,
      true
    );
    // Expected damage = 0.25*40 + 0.75*20 = 25 -> 25 * 3.0 = 75
    expect(orAction.score).toBe(75);
  });

  it('scales periodic effects by turn duration and gives higher weight to permanent elements', () => {
    const db = createSeedDatabase();
    const makeDot = (duration: number, permanent: boolean): ElementDef => ({
      id: `buff_dot_${duration}_${permanent}`,
      category: 'Buff',
      name: 'Test DoT',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      duration,
      stackable: false,
      permanent,
      unique: false,
      effects: [
        {
          id: 'fx_dot',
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
          force: 'Fire',
        },
      ],
      triggers: [],
    });

    const shortDot = evaluateElementBalance(makeDot(2, false), db).score;
    const longDot = evaluateElementBalance(makeDot(5, false), db).score;
    const permDot = evaluateElementBalance(makeDot(0, true), db).score;

    expect(longDot).toBeGreaterThan(shortDot);
    expect(permDot).toBeGreaterThan(longDot);
  });

  it('estimates trigger condition likelihood from database prevalence', () => {
    const db = createSeedDatabase();
    const rareCond = estimateConditionLikelihood(
      { id: 'c_rare', property: 'TargetHasBuff', operator: '==', value: 'buff_nonexistent_freeze', refEntityId: 'buff_nonexistent_freeze' },
      db
    );
    const commonCond = estimateConditionLikelihood(
      { id: 'c_common', property: 'TargetHasBuff', operator: '==', value: 'buff_biomass_gathering', refEntityId: 'buff_biomass_gathering' },
      db
    );
    expect(commonCond.probability).toBeGreaterThan(rareCond.probability);

    const makeConditionalRule = (buffId: string): TriggerRule => ({
      id: 'r1',
      event: 'Acting',
      conditions: [{ id: 'c1', property: 'TargetHasBuff', operator: '==', value: buffId, refEntityId: buffId }],
      reactions: [
        {
          kind: 'dispatchEffect',
          effect: {
            id: 'fx_r',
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
            intensity: 20,
            force: 'Frost',
          },
        },
      ],
    });

    const rareScore = evaluateTriggerRuleDetailed(makeConditionalRule('buff_nonexistent_freeze'), db).score;
    const commonScore = evaluateTriggerRuleDetailed(makeConditionalRule('buff_biomass_gathering'), db).score;
    expect(commonScore).toBeGreaterThan(rareScore);
  });

  it('respects custom database balanceConfig weights and priority anchors', () => {
    const db = createSeedDatabase();
    const custom = createDefaultBalanceConfig();
    custom.raw.damagePerPoint = 5.0;
    custom.presets.priority.tiers[3].balancePoints = 60;
    db.balanceConfig = custom;

    expect(scorePriority(250, db.balanceConfig)).toBe(60);
    const actRes = evaluateActionBalance(
      {
        id: 'act_custom',
        name: 'Heavy Slash',
        icon: './assets/images/Empty.png',
        priority: 200,
        castTime: 250,
        actionClass: 'Attack',
        actionType: 'Armed',
        actionStyle: 'Melee',
        caster: 'Self',
        target: 'Aim',
        decisionBound: 0,
        effects: [
          {
            id: 'fx_c',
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
      db,
      true
    );
    // 10 * 5.0 + 60 = 110
    expect(actRes.score).toBe(110);
  });

  it('scores Starting Life (%) and Minimum Life / Death Threshold anchors on Heroes', () => {
    expect(scoreStartingLifePct(100)).toBe(0);
    expect(scoreStartingLifePct(80)).toBe(-18);
    expect(scoreStartingLifePct(50)).toBe(-45);
    expect(scoreStartingLifePct(25)).toBe(-70);
    expect(scoreStartingLifePct(5)).toBe(-95);

    expect(scoreMinLife(50)).toBe(-65);
    expect(scoreMinLife(10)).toBe(-15);
    expect(scoreMinLife(0)).toBe(0);
    expect(scoreMinLife(-25)).toBe(35);
    expect(scoreMinLife(-100)).toBe(120);

    const db = createSeedDatabase();
    const baseHero: HeroDef = structuredClone(db.heroes[0]);
    const baseScore = evaluateHeroBalance(baseHero, db).score;

    const woundedStartHero: HeroDef = {
      ...baseHero,
      stats: { ...baseHero.stats, currentLife: Math.round(baseHero.stats.maximumLife * 0.5) },
    };
    expect(evaluateHeroBalance(woundedStartHero, db).score).toBe(baseScore - 45);

    const undyingHero: HeroDef = {
      ...baseHero,
      stats: { ...baseHero.stats, minimumLife: -25 },
    };
    expect(evaluateHeroBalance(undyingHero, db).score).toBe(baseScore + 35);

    const fragileHero: HeroDef = {
      ...baseHero,
      stats: { ...baseHero.stats, minimumLife: 10 },
    };
    expect(evaluateHeroBalance(fragileHero, db).score).toBe(baseScore - 15);
  });
});
