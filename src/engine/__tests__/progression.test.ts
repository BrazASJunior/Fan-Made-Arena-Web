import { describe, expect, it } from 'vitest';
import { createSeedDatabase } from '../../data/seedDatabase';
import type { HeroDef, TalentDef } from '../../types/game';
import {
  ADVENTURE_RUN_STORAGE_KEY,
  applyAdventureReward,
  buildAdventureEffectiveHero,
  compileAdventureBattleConfig,
  createAdventureRun,
  generateAdventureRewards,
  loadAdventureRun,
} from '../adventure';
import { createBattleState } from '../battleEngine';
import { getHeroMaxItemSlots } from '../items';
import {
  applyHeroProgressionBase,
  formatStarBar,
  getNextProgressionOptions,
  getProgressionPathToNode,
  getStarUpgradeRarity,
} from '../progression';
import { getEligibleTalentsForHero } from '../talents';

function makeBranchingCharmanderFixture() {
  const db = createSeedDatabase();
  const baseHero = db.heroes.find((h) => h.id === 'hero_charmander') ?? db.heroes[0];

  const talCharmeleon: TalentDef = {
    id: 'tal_evo_charmeleon',
    name: 'Charmeleon Surge',
    title: 'Evolution Power',
    text: '+25 Max HP on evolving to Charmeleon.',
    icon: baseHero.icon,
    links: [],
    heroIds: ['hero_evo_charmander'],
    isUniversal: false,
    tier: 'uncommon',
    maxRank: 4,
    patches: [
      { id: 'p_chm_hp', kind: 'modifyHeroStat', stat: 'Maximum_Life', amountExpr: '25' },
    ],
  };

  const talCharizard: TalentDef = {
    id: 'tal_evo_charizard',
    name: 'Charizard Wings',
    title: 'Aerial Evolution',
    text: '+20 Max HP, +10 Speed, and +1 Gear Slot.',
    icon: baseHero.icon,
    links: [],
    heroIds: ['hero_evo_charmander'],
    isUniversal: false,
    tier: 'epic',
    maxRank: 2,
    patches: [
      { id: 'p_chz_hp', kind: 'modifyHeroStat', stat: 'Maximum_Life', amountExpr: '20' },
      { id: 'p_chz_spd', kind: 'modifyHeroStat', stat: 'Speed', amountExpr: '10' },
      { id: 'p_chz_slots', kind: 'modifyHeroItemSlots', amountExpr: '1' },
    ],
  };

  const talMegaX: TalentDef = {
    id: 'tal_evo_mega_x',
    name: 'Tough Claws (X)',
    title: 'Mega X Power',
    text: '+30 Max HP and +20 Speed.',
    icon: baseHero.icon,
    links: [],
    heroIds: ['hero_evo_charmander'],
    isUniversal: false,
    tier: 'legendary',
    maxRank: 1,
    patches: [
      { id: 'p_mx_hp', kind: 'modifyHeroStat', stat: 'Maximum_Life', amountExpr: '30' },
      { id: 'p_mx_spd', kind: 'modifyHeroStat', stat: 'Speed', amountExpr: '20' },
    ],
  };

  const talMegaY: TalentDef = {
    id: 'tal_evo_mega_y',
    name: 'Drought (Y)',
    title: 'Mega Y Power',
    text: '+10 Max HP and +40 Speed.',
    icon: baseHero.icon,
    links: [],
    heroIds: ['hero_evo_charmander'],
    isUniversal: false,
    tier: 'legendary',
    maxRank: 1,
    patches: [
      { id: 'p_my_hp', kind: 'modifyHeroStat', stat: 'Maximum_Life', amountExpr: '10' },
      { id: 'p_my_spd', kind: 'modifyHeroStat', stat: 'Speed', amountExpr: '40' },
    ],
  };

  const talStarGated: TalentDef = {
    id: 'tal_requires_3star',
    name: 'Veteran Flame',
    title: '3-Star Mastery',
    text: 'Requires 3★ or higher.',
    icon: baseHero.icon,
    links: [],
    heroIds: ['hero_evo_charmander'],
    isUniversal: false,
    requiredMinStar: 3,
    tier: 'rare',
    maxRank: 3,
    patches: [],
  };

  const talMegaXGated: TalentDef = {
    id: 'tal_requires_mega_x',
    name: 'Blue Flare Mastery',
    title: 'Mega X Exclusive',
    text: 'Requires Mega Charizard X.',
    icon: baseHero.icon,
    links: [],
    heroIds: ['hero_evo_charmander'],
    isUniversal: false,
    requiredProgressionNodeId: 'node_mega_x',
    tier: 'epic',
    maxRank: 2,
    patches: [],
  };

  const hero: HeroDef = {
    ...structuredClone(baseHero),
    id: 'hero_evo_charmander',
    name: 'Charmander',
    title: 'Lizard Pokémon',
    stats: { maximumLife: 100, currentLife: 100, minimumLife: 0, speed: 100 },
    itemSlots: 3,
    tags: ['Fire'],
    talentIds: [],
    progression: [
      {
        id: 'node_charmeleon_2',
        star: 2,
        name: 'Charmeleon',
        title: 'Flame Pokémon',
        icon: './assets/images/charmeleon.png',
        addTags: ['Evolved'],
        talentIds: [talCharmeleon.id],
      },
      {
        id: 'node_charizard_4',
        star: 4,
        parentNodeId: 'node_charmeleon_2',
        name: 'Charizard',
        title: 'Flame Dragon',
        icon: './assets/images/charizard.png',
        addTags: ['Flying'],
        talentIds: [talCharizard.id],
      },
      {
        id: 'node_mega_x',
        star: 5,
        parentNodeId: 'node_charizard_4',
        choiceLabel: 'Mega X Path',
        name: 'Mega Charizard X',
        title: 'Black Flame Dragon',
        icon: './assets/images/mega_x.png',
        addTags: ['Dragon', 'Mega'],
        removeTags: ['Flying'],
        talentIds: [talMegaX.id],
      },
      {
        id: 'node_mega_y',
        star: 5,
        parentNodeId: 'node_charizard_4',
        choiceLabel: 'Mega Y Path',
        name: 'Mega Charizard Y',
        title: 'Solar Flame Dragon',
        icon: './assets/images/mega_y.png',
        addTags: ['Sun', 'Mega'],
        replacePreviousTalents: true,
        talentIds: [talMegaY.id],
      },
    ],
  };

  db.heroes = [hero];
  db.talents = [talCharmeleon, talCharizard, talMegaX, talMegaY, talStarGated, talMegaXGated];

  return { db, hero, talCharmeleon, talCharizard, talMegaX, talMegaY, talStarGated, talMegaXGated };
}

describe('Phase 1: Hero Progression (0-5★ & Branching Evolutions)', () => {
  it('maps star upgrades to the exact Adventure draft rarities', () => {
    expect(getStarUpgradeRarity(0)).toBe('common');
    expect(getStarUpgradeRarity(1)).toBe('common');
    expect(getStarUpgradeRarity(2)).toBe('uncommon');
    expect(getStarUpgradeRarity(3)).toBe('rare');
    expect(getStarUpgradeRarity(4)).toBe('epic');
    expect(getStarUpgradeRarity(5)).toBe('legendary');
    expect(formatStarBar(0)).toBe('☆☆☆☆☆');
    expect(formatStarBar(3)).toBe('★★★☆☆');
    expect(formatStarBar(5)).toBe('★★★★★');
  });

  it('supports cumulative talents by default, optional replacePreviousTalents, and removeTags', () => {
    const { hero, db } = makeBranchingCharmanderFixture();

    // 0 -> 1★ has no custom node, returns generic step
    expect(getNextProgressionOptions(hero, 0, [])).toEqual([{ targetStar: 1, node: undefined }]);

    // 1 -> 2★ picks Charmeleon
    expect(getNextProgressionOptions(hero, 1, [])[0].node?.id).toBe('node_charmeleon_2');

    // 4 -> 5★ from Charizard returns BOTH Mega X and Mega Y
    const opt5 = getNextProgressionOptions(hero, 4, ['node_charmeleon_2', 'node_charizard_4']);
    expect(opt5.map((o) => o.node?.id).sort()).toEqual(['node_mega_x', 'node_mega_y']);

    // Mega X is cumulative AND strips Flying tag
    const pathToX = getProgressionPathToNode(hero, 'node_mega_x');
    expect(pathToX.selectedNodeIds).toEqual(['node_charmeleon_2', 'node_charizard_4', 'node_mega_x']);
    const evolvedX = applyHeroProgressionBase(hero, pathToX.stars, pathToX.selectedNodeIds);
    expect(evolvedX.hero.name).toBe('Mega Charizard X');
    expect(evolvedX.hero.icon).toBe('./assets/images/mega_x.png');
    expect(evolvedX.hero.tags).toEqual(expect.arrayContaining(['Fire', 'Evolved', 'Dragon', 'Mega']));
    expect(evolvedX.hero.tags).not.toContain('Flying');
    expect(evolvedX.attachedTalents.map((t) => t.talentId)).toEqual([
      'tal_evo_charmeleon',
      'tal_evo_charizard',
      'tal_evo_mega_x',
    ]);

    // Mega Y has replacePreviousTalents: true -> keeps only Mega Y's attached talent (keeps Flying tag since not removed)
    const pathToY = getProgressionPathToNode(hero, 'node_mega_y');
    const evolvedY = applyHeroProgressionBase(hero, pathToY.stars, pathToY.selectedNodeIds);
    expect(evolvedY.hero.name).toBe('Mega Charizard Y');
    expect(evolvedY.hero.tags).toEqual(expect.arrayContaining(['Fire', 'Evolved', 'Flying', 'Sun', 'Mega']));
    expect(evolvedY.attachedTalents.map((t) => t.talentId)).toEqual(['tal_evo_mega_y']);

    // Verify stats & gear slots come exclusively via compiled talents
    const { hero: effY } = buildAdventureEffectiveHero(
      {
        slotId: 's_y',
        heroId: hero.id,
        stars: 5,
        progressionNodeIds: pathToY.selectedNodeIds,
        talents: [],
        itemIds: [],
        bonusMaxHp: 0,
        bonusSpeed: 0,
        bonusItemSlots: 0,
      },
      db
    );
    expect(effY.stats.maximumLife).toBe(110); // 100 + 10 (only Mega Y, prior stages replaced!)
    expect(effY.stats.speed).toBe(140); // 100 + 40
    expect(getHeroMaxItemSlots(effY)).toBe(3); // Charizard's +1 slot was replaced
  });

  it('rolls branching 5★ evolutions as separate legendary draft cards even when party is full and compiles attached talents (incl. gear slots) into battle', () => {
    const { db } = makeBranchingCharmanderFixture();
    let run = createAdventureRun(['hero_evo_charmander'], 1, db, 12345);
    run.party[0].stars = 4;
    run.party[0].progressionNodeIds = ['node_charmeleon_2', 'node_charizard_4'];
    db.items = [];
    db.talents = db.talents!.filter((t) => t.id !== 'tal_requires_3star');

    let sawMegaX = false;
    let sawMegaY = false;
    let megaXRewardId: string | null = null;
    let megaXRunSnapshot = run;

    for (let offset = 0; offset < 40; offset++) {
      const rewards = generateAdventureRewards(run, db, offset);
      const starUps = rewards.filter((r) => r.kind === 'recruit' && r.isStarUp);
      for (const r of starUps) {
        if (r.kind !== 'recruit') continue;
        expect(r.rarity).toBe('legendary');
        expect(r.targetStar).toBe(5);
        if (r.targetNodeId === 'node_mega_x') {
          sawMegaX = true;
          if (!megaXRewardId) {
            megaXRewardId = r.id;
            megaXRunSnapshot = { ...run, phase: 'reward', pendingRewards: rewards };
          }
        }
        if (r.targetNodeId === 'node_mega_y') {
          sawMegaY = true;
        }
      }
    }

    expect(sawMegaX).toBe(true);
    expect(sawMegaY).toBe(true);
    expect(megaXRewardId).toBeTruthy();

    run = applyAdventureReward(megaXRunSnapshot, megaXRewardId!, db);
    expect(run.party[0].stars).toBe(5);
    expect(run.party[0].progressionNodeIds).toContain('node_mega_x');

    const { hero: effHero } = buildAdventureEffectiveHero(run.party[0], db);
    expect(effHero.name).toBe('Mega Charizard X');
    // 100 base + 25 (Charmeleon) + 20 (Charizard) + 30 (Mega X) = 175
    expect(effHero.stats.maximumLife).toBe(175);
    // 100 base + 10 (Charizard) + 20 (Mega X) = 130
    expect(effHero.stats.speed).toBe(130);
    // 3 base + 1 (Charizard tal modifyHeroItemSlots) = 4
    expect(getHeroMaxItemSlots(effHero)).toBe(4);

    const cfg = compileAdventureBattleConfig(run, db);
    const { state } = createBattleState(cfg.allyHeroIds, cfg.enemyHeroIds, cfg.matchDb, cfg.seed);
    const ally = state.livingIds
      .map((id) => state.characters[id])
      .find((c) => c.team === 'allies')!;
    expect(ally.name).toBe('Mega Charizard X');
    expect(ally.status.Maximum_Life).toBe(175);
    expect(ally.status.Speed).toBe(130);
    expect(ally.maxItemSlots).toBe(4);
  });

  it('enforces requiredMinStar and requiredProgressionNodeId talent gating', () => {
    const { db } = makeBranchingCharmanderFixture();

    const at0 = getEligibleTalentsForHero('hero_evo_charmander', db, { stars: 0, selectedNodeIds: [] }).map((t) => t.id);
    expect(at0).not.toContain('tal_requires_3star');
    expect(at0).not.toContain('tal_requires_mega_x');

    const at3 = getEligibleTalentsForHero('hero_evo_charmander', db, {
      stars: 3,
      selectedNodeIds: ['node_charmeleon_2'],
    }).map((t) => t.id);
    expect(at3).toContain('tal_requires_3star');
    expect(at3).not.toContain('tal_requires_mega_x');

    const atMegaY = getEligibleTalentsForHero('hero_evo_charmander', db, {
      stars: 5,
      selectedNodeIds: ['node_charmeleon_2', 'node_charizard_4', 'node_mega_y'],
    }).map((t) => t.id);
    expect(atMegaY).toContain('tal_requires_3star');
    expect(atMegaY).not.toContain('tal_requires_mega_x');

    const atMegaX = getEligibleTalentsForHero('hero_evo_charmander', db, {
      stars: 5,
      selectedNodeIds: ['node_charmeleon_2', 'node_charizard_4', 'node_mega_x'],
    }).map((t) => t.id);
    expect(atMegaX).toContain('tal_requires_3star');
    expect(atMegaX).toContain('tal_requires_mega_x');
  });

  it('supports generic 0→5★ star-ups for heroes without custom progression nodes and normalizes legacy saves', () => {
    const db = createSeedDatabase();
    const hero = db.heroes[0];
    const cleanHero: HeroDef = { ...structuredClone(hero), progression: undefined };
    expect(getNextProgressionOptions(cleanHero, 2, [])).toEqual([{ targetStar: 3, node: undefined }]);
    expect(getStarUpgradeRarity(3)).toBe('rare');

    const fakeStorage = new Map<string, string>();
    const prevStorage = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => fakeStorage.get(k) ?? null,
        setItem: (k: string, v: string) => fakeStorage.set(k, v),
        removeItem: (k: string) => fakeStorage.delete(k),
      },
    });
    try {
      const legacyRun = createAdventureRun([hero.id], 2, db, 111);
      delete legacyRun.party[0].stars;
      delete legacyRun.party[0].progressionNodeIds;
      fakeStorage.set(ADVENTURE_RUN_STORAGE_KEY, JSON.stringify(legacyRun));

      const loaded = loadAdventureRun();
      expect(loaded).not.toBeNull();
      expect(loaded!.party[0].stars).toBe(0);
      expect(loaded!.party[0].progressionNodeIds).toEqual([]);
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: prevStorage,
      });
    }
  });
});
