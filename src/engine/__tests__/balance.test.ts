import { describe, expect, it } from 'vitest';
import { createSeedDatabase } from '../../data/seedDatabase';
import type { HeroDef, SkillDef } from '../../types/game';
import { resolveAssetUrl } from '../../utils/assets';
import { evaluateHeroBalance, evaluateSkillBalance, scorePriority } from '../balance';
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
    expect(scorePriority(10)).toBe(-100);
    expect(scorePriority(50)).toBe(-25);
    expect(scorePriority(100)).toBe(0);
    expect(scorePriority(200)).toBe(25);
    expect(scorePriority(500)).toBe(100);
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
      stats: { ...baseHero.stats, maximumLife: 130, currentLife: 130, speed: 3 },
    };
    const buffedScore = evaluateHeroBalance(buffedHero, db).score;
    expect(buffedScore).toBeGreaterThan(baseScore);
  });
});
