import { describe, expect, it } from 'vitest';
import { createSeedDatabase } from '../../data/seedDatabase';
import type { ElementDef, SkillDef } from '../../types/game';
import {
  collectBacklinks,
  collectEntityReferences,
  tokenizeRichText,
} from '../entityLinks';
import { SKILL_SLOT_META } from '../taxonomy';

describe('entityLinks & Q/W/E/R skill slot metadata', () => {
  it('defines canonical Basic / Signature / Auxiliary / Alternative labels for Q/W/E/R', () => {
    expect(SKILL_SLOT_META.Q.name).toBe('Basic');
    expect(SKILL_SLOT_META.W.name).toBe('Signature');
    expect(SKILL_SLOT_META.E.name).toBe('Auxiliary');
    expect(SKILL_SLOT_META.R.name).toBe('Alternative');
  });

  it('matches longer entity names before substrings and respects alphanumeric boundaries', () => {
    const db = createSeedDatabase();
    const buffShort: ElementDef = {
      id: 'buff_test_aether',
      category: 'Buff',
      name: 'Aether',
      title: '',
      text: 'Short buff',
      icon: './assets/images/Empty.png',
      links: [],
      duration: 2,
      stackable: true,
      permanent: false,
      unique: false,
      effects: [],
      triggers: [],
    };
    const skillLong: SkillDef = {
      id: 'skill_test_aether_surge',
      name: 'Aether Surge',
      title: '',
      text: 'Long skill',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [],
    };
    db.buffs.push(buffShort);
    db.skills.push(skillLong);

    const tokens = tokenizeRichText(
      'Aether Surge grants [Aether], not Aethers.',
      db
    );

    const matched = tokens
      .filter((t) => t.kind === 'entity')
      .map((t) => ({
        text: t.text,
        id: t.kind === 'entity' ? t.ref.id : '',
      }));

    expect(matched).toEqual([
      { text: 'Aether Surge', id: 'skill_test_aether_surge' },
      { text: 'Aether', id: 'buff_test_aether' },
    ]);
  });

  it('respects excludeRef and preferredRefs when tokenizing', () => {
    const db = createSeedDatabase();
    const firstBuff = db.buffs[0];
    expect(firstBuff).toBeDefined();

    const tokensExcluded = tokenizeRichText(`Gain ${firstBuff.name} stacks.`, db, {
      excludeRef: { collection: 'buffs', id: firstBuff.id },
    });
    expect(
      tokensExcluded.some(
        (t) => t.kind === 'entity' && t.ref.collection === 'buffs' && t.ref.id === firstBuff.id
      )
    ).toBe(false);

    // Preferred ref overrides default collection priority when two entities share a name
    const dupSkill: SkillDef = {
      id: 'skill_dup_name',
      name: firstBuff.name,
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [],
    };
    db.skills.push(dupSkill);

    const tokensPref = tokenizeRichText(`Invoke ${firstBuff.name}.`, db, {
      preferredRefs: [{ collection: 'skills', id: 'skill_dup_name' }],
    });
    expect(
      tokensPref.find((t) => t.kind === 'entity')
    ).toMatchObject({
      kind: 'entity',
      ref: { collection: 'skills', id: 'skill_dup_name' },
    });
  });

  it('collects references from heroes and skills and builds accurate backlinks', () => {
    const db = createSeedDatabase();
    const firstHero = db.heroes[0];
    expect(firstHero).toBeDefined();

    const heroRefs = collectEntityReferences(firstHero, 'heroes', db);
    expect(heroRefs.some((r) => r.collection === 'skills' && r.id === firstHero.qSkillId)).toBe(
      true
    );
    expect(heroRefs.some((r) => r.collection === 'traits' && r.id === firstHero.traitId)).toBe(
      true
    );

    const qBacklinks = collectBacklinks(
      { collection: 'skills', id: firstHero.qSkillId },
      db
    );
    expect(
      qBacklinks.some(
        (b) =>
          b.ref.collection === 'heroes' &&
          b.ref.id === firstHero.id &&
          b.via === 'Q · Basic'
      )
    ).toBe(true);
  });
});
