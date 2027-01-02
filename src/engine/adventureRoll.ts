import {
  TALENT_RARITY_LADDER,
  type AdventureEncounterTier,
  type AdventurePartyMember,
  type AdventureRewardOption,
  type AdventureRollRules,
  type AdventureRunState,
  type GameDatabase,
  type HeroDef,
  type TalentTier,
} from '../types/game';
import { isItemEquippable } from './items';
import {
  applyHeroProgressionBase,
  getNextProgressionOptions,
  getStarUpgradeRarity,
  MAX_HERO_STARS,
  mergeProgressionAndDraftTalents,
  resolveHeroProgression,
} from './progression';
import type { SeededRng } from './rng';
import {
  compileHeroPreview,
  evaluateTalentAvailability,
  getEffectiveRarityAtRank,
  getEligibleTalentsForHero,
  getInfinityStackGainForRarity,
  isTalentBoundToHero,
} from './talents';

export type AdventureDeckKind = 'talent' | 'item' | 'hero';
export type TalentSubBucket = 'heroBound' | 'universal' | 'infinity';

export const DEFAULT_ADVENTURE_ROLL_RULES: AdventureRollRules = {
  deckWeights: {
    talent: 50,
    item: 25,
    hero: 25,
  },
  talentSubBucketWeights: {
    heroBound: 45,
    universal: 25,
    infinity: 30,
  },
  ownedTalentWeightMultiplier: 4,
  luckPerWave: 0.03,
  eliteLuckBonus: 0.35,
  bossLuckBonus: 1.1,
  eliteEveryNWaves: 5,
  bossEveryNWaves: 20,
  cardsPerDraft: 3,
};

const safeNonNeg = (val: number | undefined, fallback: number): number =>
  typeof val === 'number' && Number.isFinite(val) && val >= 0 ? val : fallback;

const safePosInt = (val: number | undefined, fallback: number, min = 1, max = 999): number => {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(val)));
};

export function normalizeAdventureRollRules(
  raw?: Partial<AdventureRollRules>
): AdventureRollRules {
  const def = DEFAULT_ADVENTURE_ROLL_RULES;
  return {
    deckWeights: {
      talent: safeNonNeg(raw?.deckWeights?.talent, def.deckWeights.talent),
      item: safeNonNeg(raw?.deckWeights?.item, def.deckWeights.item),
      hero: safeNonNeg(raw?.deckWeights?.hero, def.deckWeights.hero),
    },
    talentSubBucketWeights: {
      heroBound: safeNonNeg(
        raw?.talentSubBucketWeights?.heroBound,
        def.talentSubBucketWeights.heroBound
      ),
      universal: safeNonNeg(
        raw?.talentSubBucketWeights?.universal,
        def.talentSubBucketWeights.universal
      ),
      infinity: safeNonNeg(
        raw?.talentSubBucketWeights?.infinity,
        def.talentSubBucketWeights.infinity
      ),
    },
    ownedTalentWeightMultiplier: Math.max(
      0.1,
      safeNonNeg(raw?.ownedTalentWeightMultiplier, def.ownedTalentWeightMultiplier)
    ),
    luckPerWave: safeNonNeg(raw?.luckPerWave, def.luckPerWave),
    eliteLuckBonus: safeNonNeg(raw?.eliteLuckBonus, def.eliteLuckBonus),
    bossLuckBonus: safeNonNeg(raw?.bossLuckBonus, def.bossLuckBonus),
    eliteEveryNWaves: safePosInt(raw?.eliteEveryNWaves, def.eliteEveryNWaves, 1, 200),
    bossEveryNWaves: safePosInt(raw?.bossEveryNWaves, def.bossEveryNWaves, 1, 500),
    cardsPerDraft: safePosInt(raw?.cardsPerDraft, def.cardsPerDraft, 1, 5),
  };
}

export function getEncounterTierForRules(
  wave: number,
  rules?: Partial<AdventureRollRules>
): AdventureEncounterTier {
  const r = normalizeAdventureRollRules(rules);
  const w = Math.max(1, Math.floor(wave));
  if (w >= r.bossEveryNWaves && w % r.bossEveryNWaves === 0) return 'boss';
  if (w >= r.eliteEveryNWaves && w % r.eliteEveryNWaves === 0) return 'elite';
  return 'standard';
}

export function computeEffectiveLuck(
  wave: number,
  tier: AdventureEncounterTier,
  rules?: Partial<AdventureRollRules>
): number {
  const r = normalizeAdventureRollRules(rules);
  const waveLuck = (Math.max(1, Math.floor(wave)) - 1) * r.luckPerWave;
  const tierBonus =
    tier === 'boss' ? r.bossLuckBonus : tier === 'elite' ? r.eliteLuckBonus : 0;
  return Number((waveLuck + tierBonus).toFixed(4));
}

/**
 * Standardized 2:1 rarity ladder with smooth exponential Luck tilt:
 *   w(r, L) = 2^(r * (L - 1))
 * At L = 0: Common=16, Uncommon=8, Rare=4, Epic=2, Legendary=1 (each halves the previous).
 * At L = 1: all 5 rarities are equal (20% each).
 * At L > 1: upper rarities dominate (Super Lucky Boss rolls).
 */
export function getRarityWeightForLuck(rarity: TalentTier, luck: number): number {
  const idx = Math.max(0, TALENT_RARITY_LADDER.indexOf(rarity));
  return Math.pow(2, idx * (luck - 1));
}

export function getRarityDistributionForLuck(luck: number): Record<TalentTier, number> {
  const raw = TALENT_RARITY_LADDER.map((r) => getRarityWeightForLuck(r, luck));
  const total = raw.reduce((a, b) => a + b, 0) || 1;
  const out = {} as Record<TalentTier, number>;
  TALENT_RARITY_LADDER.forEach((r, i) => {
    out[r] = raw[i] / total;
  });
  return out;
}

export interface TalentPoolCandidate {
  key: string;
  deck: 'talent';
  memberSlotId: string;
  heroName: string;
  talentId: string;
  talentName: string;
  subBucket: TalentSubBucket;
  rarity: TalentTier;
  currentRank: number;
  nextRank: number;
  rankDelta: number;
  isOwned: boolean;
  isInfinity: boolean;
  weight: number;
}

export interface ItemPoolCandidate {
  key: string;
  deck: 'item';
  itemId: string;
  itemName: string;
  rarity: TalentTier;
  weight: number;
}

export interface HeroPoolCandidate {
  key: string;
  deck: 'hero';
  heroId: string;
  heroName: string;
  targetSlotId?: string;
  targetStar: number;
  targetNodeId?: string;
  isStarUp: boolean;
  rarity: TalentTier;
  subtitle: string;
  weight: number;
}

export interface AdventureDeckPools {
  talent: TalentPoolCandidate[];
  item: ItemPoolCandidate[];
  hero: HeroPoolCandidate[];
}

function buildEffectiveHeroForLookup(member: AdventurePartyMember, db: GameDatabase): {
  hero: HeroDef;
  attachedTalents: ReturnType<typeof applyHeroProgressionBase>['attachedTalents'];
  previewDb: GameDatabase;
} {
  const baseHero = db.heroes.find((h) => h.id === member.heroId) ?? db.heroes[0];
  const { hero: progressedHero, attachedTalents } = applyHeroProgressionBase(
    baseHero,
    member.stars ?? 0,
    member.progressionNodeIds ?? []
  );
  const mergedTalents = mergeProgressionAndDraftTalents(attachedTalents, member.talents, db);
  if (mergedTalents.length === 0) {
    return { hero: progressedHero, attachedTalents, previewDb: db };
  }
  const { compiledHero, compiledDb } = compileHeroPreview(progressedHero, mergedTalents, db);
  return { hero: compiledHero, attachedTalents, previewDb: compiledDb };
}

export function buildAdventureDeckPools(
  run: AdventureRunState,
  db: GameDatabase
): AdventureDeckPools {
  const rules = normalizeAdventureRollRules(run.rollRules);
  const talent: TalentPoolCandidate[] = [];
  const item: ItemPoolCandidate[] = [];
  const hero: HeroPoolCandidate[] = [];

  // 1. TALENT DECK (3-Layer Rigging: Sub-Buckets + Multi-Rarity for Owned + Owned Multiplier)
  for (const member of run.party) {
    const baseHero = db.heroes.find((h) => h.id === member.heroId);
    if (!baseHero) continue;
    const memberStars = member.stars ?? 0;
    const memberNodeIds = member.progressionNodeIds ?? [];
    const { hero: effectiveHero, attachedTalents, previewDb } = buildEffectiveHeroForLookup(
      member,
      db
    );
    const mergedHeroForLookup: HeroDef = {
      ...baseHero,
      tags: effectiveHero.tags,
      talentIds: effectiveHero.talentIds,
      qSkillId: effectiveHero.qSkillId,
      wSkillId: effectiveHero.wSkillId,
      eSkillId: effectiveHero.eSkillId,
      rSkillId: effectiveHero.rSkillId,
      traitId: effectiveHero.traitId,
    };
    const tempDb: GameDatabase = {
      ...previewDb,
      heroes: previewDb.heroes.map((h) => (h.id === baseHero.id ? mergedHeroForLookup : h)),
    };

    const eligible = getEligibleTalentsForHero(baseHero.id, tempDb, {
      stars: memberStars,
      selectedNodeIds: memberNodeIds,
    });
    const combinedAllocations = mergeProgressionAndDraftTalents(
      attachedTalents,
      member.talents,
      tempDb
    );

    for (const tal of eligible) {
      if (tal.progressionOnly) continue;
      const avail = evaluateTalentAvailability(
        tal,
        combinedAllocations,
        Number.POSITIVE_INFINITY,
        tempDb
      );
      if (!avail.canIncrease) continue;

      const isInf = Boolean(tal.isInfinity);
      const isOwned = !isInf && avail.currentRank >= 1;
      const subBucket: TalentSubBucket = isInf
        ? 'infinity'
        : isTalentBoundToHero(tal, mergedHeroForLookup)
        ? 'heroBound'
        : 'universal';
      const baseRarity: TalentTier = tal.tier ?? 'common';
      const key = `talent:${member.slotId}:${tal.id}`;

      if (isInf) {
        // Infinity talents exist in every rarity bucket (+1..+5 stacks)
        for (const r of TALENT_RARITY_LADDER) {
          const rankDelta = getInfinityStackGainForRarity(r);
          talent.push({
            key,
            deck: 'talent',
            memberSlotId: member.slotId,
            heroName: effectiveHero.name,
            talentId: tal.id,
            talentName: tal.name,
            subBucket,
            rarity: r,
            currentRank: avail.currentRank,
            nextRank: avail.currentRank + rankDelta,
            rankDelta,
            isOwned: avail.currentRank >= 1,
            isInfinity: true,
            weight: 1,
          });
        }
      } else {
        // Non-Infinity talents:
        //  - If unowned (rank 0): only appear in their base rarity bucket.
        //  - If owned (rank >= 1): appear in EVERY rarity from baseRarity up to next-rank rarity!
        const baseIdx = Math.max(0, TALENT_RARITY_LADDER.indexOf(baseRarity));
        const ceilingRarity = isOwned
          ? getEffectiveRarityAtRank(baseRarity, avail.currentRank + 1)
          : baseRarity;
        const ceilIdx = Math.max(baseIdx, TALENT_RARITY_LADDER.indexOf(ceilingRarity));
        const cardWeight = isOwned ? rules.ownedTalentWeightMultiplier : 1;

        for (let i = baseIdx; i <= ceilIdx; i++) {
          const r = TALENT_RARITY_LADDER[i];
          talent.push({
            key,
            deck: 'talent',
            memberSlotId: member.slotId,
            heroName: effectiveHero.name,
            talentId: tal.id,
            talentName: tal.name,
            subBucket,
            rarity: r,
            currentRank: avail.currentRank,
            nextRank: avail.currentRank + 1,
            rankDelta: 1,
            isOwned,
            isInfinity: false,
            weight: cardWeight,
          });
        }
      }
    }
  }

  // 2. ITEM DECK (exclude already owned unique items)
  const ownedUniqueIds = new Set<string>();
  for (const id of [...run.stashItemIds, ...run.party.flatMap((m) => m.itemIds)]) {
    if (db.items.find((x) => x.id === id)?.unique) {
      ownedUniqueIds.add(id);
    }
  }
  for (const it of db.items) {
    if (!isItemEquippable(it)) continue;
    if (it.unique && ownedUniqueIds.has(it.id)) continue;
    item.push({
      key: `item:${it.id}`,
      deck: 'item',
      itemId: it.id,
      itemName: it.name,
      rarity: it.itemConfig?.rarity ?? 'common',
      weight: 1,
    });
  }

  // 3. HERO DECK (New 0★ Recruits + Owned Party Star-Ups / Separate Branch Cards)
  const partyHeroIds = new Set(run.party.map((m) => m.heroId));
  if (run.party.length < run.maxPartySize) {
    for (const h of db.heroes) {
      if (partyHeroIds.has(h.id)) continue;
      hero.push({
        key: `recruit:new:${h.id}`,
        deck: 'hero',
        heroId: h.id,
        heroName: h.name,
        targetStar: 0,
        isStarUp: false,
        rarity: getStarUpgradeRarity(0),
        subtitle: 'New Recruit (0★)',
        weight: 1,
      });
    }
  }

  for (const member of run.party) {
    const memberStars = member.stars ?? 0;
    if (memberStars >= MAX_HERO_STARS) continue;
    const baseHero = db.heroes.find((h) => h.id === member.heroId);
    if (!baseHero) continue;
    const prevNodes = member.progressionNodeIds ?? [];
    const curName = resolveHeroProgression(baseHero, memberStars, prevNodes).name;
    const options = getNextProgressionOptions(baseHero, memberStars, prevNodes);
    for (const opt of options) {
      const nextNodes =
        opt.node && !prevNodes.includes(opt.node.id) ? [...prevNodes, opt.node.id] : prevNodes;
      const nextName = resolveHeroProgression(baseHero, opt.targetStar, nextNodes).name;
      const label =
        nextName !== curName ? `${curName} → ${nextName}` : `${curName} (${opt.targetStar}★)`;
      hero.push({
        key: `starup:${member.slotId}:${opt.targetStar}:${opt.node?.id ?? 'generic'}`,
        deck: 'hero',
        heroId: member.heroId,
        heroName: label,
        targetSlotId: member.slotId,
        targetStar: opt.targetStar,
        targetNodeId: opt.node?.id,
        isStarUp: true,
        rarity: getStarUpgradeRarity(opt.targetStar),
        subtitle: `${memberStars}★ → ${opt.targetStar}★${opt.node?.choiceLabel ? ` · ${opt.node.choiceLabel}` : ''}`,
        weight: 1,
      });
    }
  }

  return { talent, item, hero };
}

function pickWeighted<T extends { weight: number }>(items: T[], rng: SeededRng): T | undefined {
  if (items.length === 0) return undefined;
  const total = items.reduce((acc, it) => acc + Math.max(0, it.weight), 0);
  if (total <= 0) return items[rng.rangeInt(0, items.length - 1)];
  let roll = rng.rangeFloat(0, total);
  for (const it of items) {
    roll -= Math.max(0, it.weight);
    if (roll <= 0) return it;
  }
  return items[items.length - 1];
}

function getNormalizedDeckProbs(
  pools: AdventureDeckPools,
  rules: AdventureRollRules,
  usedKeys?: Set<string>
): Record<AdventureDeckKind, number> {
  const hasAny = (list: Array<{ key: string }>) =>
    usedKeys ? list.some((c) => !usedKeys.has(c.key)) : list.length > 0;
  const raw: Record<AdventureDeckKind, number> = {
    talent: hasAny(pools.talent) ? rules.deckWeights.talent : 0,
    item: hasAny(pools.item) ? rules.deckWeights.item : 0,
    hero: hasAny(pools.hero) ? rules.deckWeights.hero : 0,
  };
  const sum = raw.talent + raw.item + raw.hero;
  if (sum <= 0) {
    // Fall back to equal weights among non-empty decks if user set all deck weights to 0
    const nonEmpty: AdventureDeckKind[] = (['talent', 'item', 'hero'] as const).filter((d) =>
      hasAny(pools[d])
    );
    const eq = nonEmpty.length > 0 ? 1 / nonEmpty.length : 0;
    return {
      talent: nonEmpty.includes('talent') ? eq : 0,
      item: nonEmpty.includes('item') ? eq : 0,
      hero: nonEmpty.includes('hero') ? eq : 0,
    };
  }
  return {
    talent: raw.talent / sum,
    item: raw.item / sum,
    hero: raw.hero / sum,
  };
}

function getNormalizedRarityProbs(
  availableRarities: TalentTier[],
  luck: number
): Map<TalentTier, number> {
  const map = new Map<TalentTier, number>();
  if (availableRarities.length === 0) return map;
  const unique = Array.from(new Set(availableRarities));
  const raw = unique.map((r) => getRarityWeightForLuck(r, luck));
  const sum = raw.reduce((a, b) => a + b, 0) || 1;
  unique.forEach((r, i) => map.set(r, raw[i] / sum));
  return map;
}

function getNormalizedSubBucketProbs(
  presentBuckets: TalentSubBucket[],
  rules: AdventureRollRules
): Map<TalentSubBucket, number> {
  const map = new Map<TalentSubBucket, number>();
  if (presentBuckets.length === 0) return map;
  const unique = Array.from(new Set(presentBuckets));
  const raw = unique.map((b) => rules.talentSubBucketWeights[b]);
  const sum = raw.reduce((a, b) => a + b, 0);
  if (sum <= 0) {
    const eq = 1 / unique.length;
    unique.forEach((b) => map.set(b, eq));
    return map;
  }
  unique.forEach((b, i) => map.set(b, raw[i] / sum));
  return map;
}

export interface AdventureDraftSessionResult {
  deck: AdventureDeckKind | null;
  rarity: TalentTier | null;
  cards: AdventureRewardOption[];
}

function drawCardFromDeckAtRarity(
  pools: AdventureDeckPools,
  deck: AdventureDeckKind,
  rarity: TalentTier,
  rules: AdventureRollRules,
  usedKeys: Set<string>,
  rng: SeededRng,
  cardId: string
): AdventureRewardOption | null {
  if (deck === 'talent') {
    const atRar = pools.talent.filter((c) => !usedKeys.has(c.key) && c.rarity === rarity);
    if (atRar.length === 0) return null;
    const subProbs = getNormalizedSubBucketProbs(
      atRar.map((c) => c.subBucket),
      rules
    );
    const pickedSub = pickWeighted(
      Array.from(subProbs.entries()).map(([subBucket, weight]) => ({ subBucket, weight })),
      rng
    );
    if (!pickedSub) return null;

    const inBucket = atRar.filter((c) => c.subBucket === pickedSub.subBucket);
    const card = pickWeighted(inBucket, rng);
    if (!card) return null;

    usedKeys.add(card.key);
    return {
      id: cardId,
      kind: 'talent',
      rarity: card.rarity,
      targetSlotId: card.memberSlotId,
      talentId: card.talentId,
      nextRank: card.nextRank,
      rankDelta: card.rankDelta,
    };
  }

  if (deck === 'item') {
    const atRar = pools.item.filter((c) => !usedKeys.has(c.key) && c.rarity === rarity);
    const card = pickWeighted(atRar, rng);
    if (!card) return null;

    usedKeys.add(card.key);
    return {
      id: cardId,
      kind: 'item',
      rarity: card.rarity,
      itemId: card.itemId,
    };
  }

  const atRar = pools.hero.filter((c) => !usedKeys.has(c.key) && c.rarity === rarity);
  const card = pickWeighted(atRar, rng);
  if (!card) return null;

  usedKeys.add(card.key);
  return {
    id: cardId,
    kind: 'recruit',
    rarity: card.rarity,
    heroId: card.heroId,
    isStarUp: card.isStarUp,
    targetSlotId: card.targetSlotId,
    targetStar: card.targetStar,
    targetNodeId: card.targetNodeId,
  };
}

function getRaritiesByProximity(target: TalentTier): TalentTier[] {
  const targetIdx = Math.max(0, TALENT_RARITY_LADDER.indexOf(target));
  return [...TALENT_RARITY_LADDER].sort((a, b) => {
    const idxA = TALENT_RARITY_LADDER.indexOf(a);
    const idxB = TALENT_RARITY_LADDER.indexOf(b);
    const distDiff = Math.abs(idxA - targetIdx) - Math.abs(idxB - targetIdx);
    if (distDiff !== 0) return distDiff;
    return idxA - idxB; // tie-break lower first, then higher
  });
}

/**
 * Session-locked 3-Stage Draft Roller:
 *   Stage 1: Roll ONE Deck (Talent / Item / Hero) for the entire draft session.
 *   Stage 2: Roll ONE Rarity for the entire draft session.
 *   Stage 3: Draw up to `rules.cardsPerDraft` unique cards matching (Deck, Rarity).
 * If that exact (Deck, Rarity) runs short, steps to the nearest rarity within the SAME Deck
 * before ever spilling into another deck.
 */
export function rollAdventureDraftSession(
  pools: AdventureDeckPools,
  rules: AdventureRollRules,
  luck: number,
  rng: SeededRng,
  idPrefix: string
): AdventureDraftSessionResult {
  const usedKeys = new Set<string>();
  const deckProbs = getNormalizedDeckProbs(pools, rules, usedKeys);
  const deckOptions = (['talent', 'item', 'hero'] as const)
    .filter((d) => deckProbs[d] > 0)
    .map((d) => ({ deck: d, weight: deckProbs[d] }));
  const pickedDeckObj = pickWeighted(deckOptions, rng);
  if (!pickedDeckObj) return { deck: null, rarity: null, cards: [] };

  const sessionDeck = pickedDeckObj.deck;
  const remInDeck = pools[sessionDeck].filter((c) => !usedKeys.has(c.key));
  const rarityProbs = getNormalizedRarityProbs(
    remInDeck.map((c) => c.rarity),
    luck
  );
  const pickedRar = pickWeighted(
    Array.from(rarityProbs.entries()).map(([rarity, weight]) => ({ rarity, weight })),
    rng
  );
  if (!pickedRar) return { deck: sessionDeck, rarity: null, cards: [] };

  const sessionRarity = pickedRar.rarity;
  const cards: AdventureRewardOption[] = [];

  // 1. Primary pass: draw matching (sessionDeck, sessionRarity)
  for (const r of getRaritiesByProximity(sessionRarity)) {
    while (cards.length < rules.cardsPerDraft) {
      const card = drawCardFromDeckAtRarity(
        pools,
        sessionDeck,
        r,
        rules,
        usedKeys,
        rng,
        `${idPrefix}_${cards.length}`
      );
      if (!card) break;
      cards.push(card);
    }
    if (cards.length >= rules.cardsPerDraft) break;
  }

  // 2. Final fallback only if the entire sessionDeck was exhausted
  while (cards.length < rules.cardsPerDraft) {
    const fallback = rollAdventureRewardCard(
      pools,
      rules,
      luck,
      usedKeys,
      rng,
      `${idPrefix}_${cards.length}`
    );
    if (!fallback) break;
    cards.push(fallback);
  }

  return { deck: sessionDeck, rarity: sessionRarity, cards };
}

/**
 * 3-Stage Single Card Roller (used as last-resort spill fallback when a whole deck runs out).
 */
export function rollAdventureRewardCard(
  pools: AdventureDeckPools,
  rules: AdventureRollRules,
  luck: number,
  usedKeys: Set<string>,
  rng: SeededRng,
  cardId: string
): AdventureRewardOption | null {
  const deckProbs = getNormalizedDeckProbs(pools, rules, usedKeys);
  const deckOptions = (['talent', 'item', 'hero'] as const)
    .filter((d) => deckProbs[d] > 0)
    .map((d) => ({ deck: d, weight: deckProbs[d] }));
  const pickedDeckObj = pickWeighted(deckOptions, rng);
  if (!pickedDeckObj) return null;

  const deck = pickedDeckObj.deck;
  const rem = pools[deck].filter((c) => !usedKeys.has(c.key));
  const rarityProbs = getNormalizedRarityProbs(
    rem.map((c) => c.rarity),
    luck
  );
  const pickedRar = pickWeighted(
    Array.from(rarityProbs.entries()).map(([rarity, weight]) => ({ rarity, weight })),
    rng
  );
  if (!pickedRar) return null;

  return drawCardFromDeckAtRarity(pools, deck, pickedRar.rarity, rules, usedKeys, rng, cardId);
}

export interface AdventureOddsEntry {
  key: string;
  deck: AdventureDeckKind;
  label: string;
  subtitle: string;
  heroName?: string;
  subBucket?: TalentSubBucket;
  isOwned?: boolean;
  isInfinity?: boolean;
  isStarUp?: boolean;
  drawnInCurrentOffer: boolean;
  singleSlotChance: number;
  inDraftChance: number;
  byRarity: Partial<Record<TalentTier, { chance: number; rankDelta?: number; nextRank?: number }>>;
}

export interface AdventureDrawOddsReport {
  wave: number;
  tier: AdventureEncounterTier;
  luck: number;
  cardsPerDraft: number;
  rules: AdventureRollRules;
  deckProbabilities: Record<AdventureDeckKind, number>;
  baseRarityProbabilities: Record<TalentTier, number>;
  entries: AdventureOddsEntry[];
}

function getRewardOptionKey(rew: AdventureRewardOption): string {
  if (rew.kind === 'talent') return `talent:${rew.targetSlotId}:${rew.talentId}`;
  if (rew.kind === 'item') return `item:${rew.itemId}`;
  if (rew.kind === 'recruit') {
    return rew.isStarUp
      ? `starup:${rew.targetSlotId}:${rew.targetStar}:${rew.targetNodeId ?? 'generic'}`
      : `recruit:new:${rew.heroId}`;
  }
  return `stat:${rew.id}`;
}

/**
 * Exact on-demand analytical probability calculation for every eligible card
 * in the current Adventure run state (both drawn and undrawn).
 * Computes first-slot exact probabilities plus approximate "in draft" chance
 * `1 - (1 - p)^cardsPerDraft`.
 */
export function computeAdventureDrawOdds(
  run: AdventureRunState,
  db: GameDatabase
): AdventureDrawOddsReport {
  const rules = normalizeAdventureRollRules(run.rollRules);
  const tier = run.nextEncounter.tier;
  const luck = computeEffectiveLuck(run.wave, tier, rules);
  const pools = buildAdventureDeckPools(run, db);
  const deckProbabilities = getNormalizedDeckProbs(pools, rules);
  const baseRarityProbabilities = getRarityDistributionForLuck(luck);
  const drawnKeys = new Set((run.pendingRewards ?? []).map(getRewardOptionKey));
  const entryMap = new Map<string, AdventureOddsEntry>();

  const ensureEntry = (base: Omit<AdventureOddsEntry, 'singleSlotChance' | 'inDraftChance' | 'byRarity' | 'drawnInCurrentOffer'>) => {
    let e = entryMap.get(base.key);
    if (!e) {
      e = {
        ...base,
        drawnInCurrentOffer: drawnKeys.has(base.key),
        singleSlotChance: 0,
        inDraftChance: 0,
        byRarity: {},
      };
      entryMap.set(base.key, e);
    }
    return e;
  };

  // TALENT DECK exact probabilities (session-locked Deck & Rarity)
  if (deckProbabilities.talent > 0 && pools.talent.length > 0) {
    const rarProbs = getNormalizedRarityProbs(
      pools.talent.map((c) => c.rarity),
      luck
    );
    for (const [rarity, rarProb] of rarProbs.entries()) {
      const atRar = pools.talent.filter((c) => c.rarity === rarity);
      const countAtRar = new Set(atRar.map((c) => c.key)).size;
      const pSession = deckProbabilities.talent * rarProb;
      const subProbs = getNormalizedSubBucketProbs(
        atRar.map((c) => c.subBucket),
        rules
      );
      for (const [subBucket, subProb] of subProbs.entries()) {
        const inBucket = atRar.filter((c) => c.subBucket === subBucket);
        const wSum = inBucket.reduce((s, c) => s + Math.max(0, c.weight), 0) || 1;
        for (const c of inBucket) {
          const pWithinSlot = subProb * (Math.max(0, c.weight) / wSum);
          const p = pSession * pWithinSlot;
          const pInSession =
            countAtRar <= rules.cardsPerDraft
              ? 1
              : 1 - Math.pow(Math.max(0, 1 - pWithinSlot), rules.cardsPerDraft);
          const entry = ensureEntry({
            key: c.key,
            deck: 'talent',
            label: c.talentName,
            subtitle: c.isInfinity
              ? `For ${c.heroName} · R${c.currentRank} (+1..+5 stacks)`
              : c.isOwned
              ? `For ${c.heroName} · R${c.currentRank} → R${c.nextRank}`
              : `For ${c.heroName} · Unlock R1`,
            heroName: c.heroName,
            subBucket: c.subBucket,
            isOwned: c.isOwned,
            isInfinity: c.isInfinity,
          });
          entry.singleSlotChance += p;
          entry.inDraftChance += pSession * pInSession;
          entry.byRarity[rarity] = {
            chance: (entry.byRarity[rarity]?.chance ?? 0) + p,
            rankDelta: c.rankDelta,
            nextRank: c.nextRank,
          };
        }
      }
    }
  }

  // ITEM DECK exact probabilities (session-locked Deck & Rarity)
  if (deckProbabilities.item > 0 && pools.item.length > 0) {
    const rarProbs = getNormalizedRarityProbs(
      pools.item.map((c) => c.rarity),
      luck
    );
    for (const [rarity, rarProb] of rarProbs.entries()) {
      const atRar = pools.item.filter((c) => c.rarity === rarity);
      const countAtRar = new Set(atRar.map((c) => c.key)).size;
      const pSession = deckProbabilities.item * rarProb;
      const wSum = atRar.reduce((s, c) => s + Math.max(0, c.weight), 0) || 1;
      for (const c of atRar) {
        const pWithinSlot = Math.max(0, c.weight) / wSum;
        const p = pSession * pWithinSlot;
        const pInSession =
          countAtRar <= rules.cardsPerDraft
            ? 1
            : 1 - Math.pow(Math.max(0, 1 - pWithinSlot), rules.cardsPerDraft);
        const entry = ensureEntry({
          key: c.key,
          deck: 'item',
          label: c.itemName,
          subtitle: `Persistent Gear · ${rarity}`,
        });
        entry.singleSlotChance += p;
        entry.inDraftChance += pSession * pInSession;
        entry.byRarity[rarity] = { chance: (entry.byRarity[rarity]?.chance ?? 0) + p };
      }
    }
  }

  // HERO DECK exact probabilities (session-locked Deck & Rarity)
  if (deckProbabilities.hero > 0 && pools.hero.length > 0) {
    const rarProbs = getNormalizedRarityProbs(
      pools.hero.map((c) => c.rarity),
      luck
    );
    for (const [rarity, rarProb] of rarProbs.entries()) {
      const atRar = pools.hero.filter((c) => c.rarity === rarity);
      const countAtRar = new Set(atRar.map((c) => c.key)).size;
      const pSession = deckProbabilities.hero * rarProb;
      const wSum = atRar.reduce((s, c) => s + Math.max(0, c.weight), 0) || 1;
      for (const c of atRar) {
        const pWithinSlot = Math.max(0, c.weight) / wSum;
        const p = pSession * pWithinSlot;
        const pInSession =
          countAtRar <= rules.cardsPerDraft
            ? 1
            : 1 - Math.pow(Math.max(0, 1 - pWithinSlot), rules.cardsPerDraft);
        const entry = ensureEntry({
          key: c.key,
          deck: 'hero',
          label: c.heroName,
          subtitle: c.subtitle,
          isStarUp: c.isStarUp,
        });
        entry.singleSlotChance += p;
        entry.inDraftChance += pSession * pInSession;
        entry.byRarity[rarity] = { chance: (entry.byRarity[rarity]?.chance ?? 0) + p };
      }
    }
  }

  const entries = Array.from(entryMap.values())
    .map((e) => ({
      ...e,
      inDraftChance: Math.min(1, Math.max(0, e.inDraftChance)),
    }))
    .sort((a, b) => b.singleSlotChance - a.singleSlotChance || a.label.localeCompare(b.label));

  return {
    wave: run.wave,
    tier,
    luck,
    cardsPerDraft: rules.cardsPerDraft,
    rules,
    deckProbabilities,
    baseRarityProbabilities,
    entries,
  };
}
