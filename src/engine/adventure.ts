import type {
  AdventureEncounterPreview,
  AdventureEncounterTier,
  AdventurePartyMember,
  AdventurePersistentUpdate,
  AdventureRewardOption,
  AdventureRollRules,
  AdventureRunState,
  GameDatabase,
  HeroDef,
  PersistentHeroModifiers,
  StatForceKey,
  StatusKey,
  TalentTier,
} from '../types/game';
import {
  buildAdventureDeckPools,
  computeEffectiveLuck,
  getEncounterTierForRules,
  normalizeAdventureRollRules,
  rollAdventureRewardCard,
} from './adventureRoll';
import { formatPersistentDeltaSummary } from './battleEngine';
import {
  allocateAiItems,
  canEquipItem,
  getHeroMaxItemSlots,
  pruneHeroEquipment,
  transferOrSwapItem,
} from './items';
import {
  applyHeroProgressionBase,
  MAX_HERO_STARS,
  mergeProgressionAndDraftTalents,
  resolveHeroProgression,
} from './progression';
import { createRng } from './rng';
import {
  allocateAiTalents,
  compileHeroPreview,
  compileMatchDatabaseWithTalents,
} from './talents';

export const ADVENTURE_RUN_STORAGE_KEY = 'fma_adventure_run_v1';
export const ADVENTURE_BEST_STORAGE_KEY = 'fma_adventure_best_v1';

export function loadAdventureRun(): AdventureRunState | null {
  try {
    const raw = localStorage.getItem(ADVENTURE_RUN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AdventureRunState;
    if (!parsed || !Array.isArray(parsed.party) || parsed.party.length === 0) return null;
    return {
      ...parsed,
      rollRules: normalizeAdventureRollRules(parsed.rollRules),
      party: parsed.party.map((m) => ({
        ...m,
        stars: typeof m.stars === 'number' ? m.stars : 0,
        progressionNodeIds: Array.isArray(m.progressionNodeIds) ? m.progressionNodeIds : [],
      })),
    };
  } catch {
    return null;
  }
}

export function saveAdventureRun(run: AdventureRunState | null): void {
  try {
    if (!run) {
      localStorage.removeItem(ADVENTURE_RUN_STORAGE_KEY);
    } else {
      localStorage.setItem(ADVENTURE_RUN_STORAGE_KEY, JSON.stringify(run));
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadAdventureBestWave(): number {
  try {
    const raw = localStorage.getItem(ADVENTURE_BEST_STORAGE_KEY);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

export function recordAdventureBestWave(victories: number): number {
  const prev = loadAdventureBestWave();
  const next = Math.max(prev, Math.max(0, Math.floor(victories)));
  try {
    localStorage.setItem(ADVENTURE_BEST_STORAGE_KEY, String(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function getEncounterTier(
  wave: number,
  rules?: Partial<AdventureRollRules>
): AdventureEncounterTier {
  return getEncounterTierForRules(wave, rules);
}

const ENCOUNTER_TITLES: Record<AdventureEncounterTier, string[]> = {
  standard: ['Border Skirmish', 'Outpost Ambush', 'Scouting Party', 'Wandering Champions'],
  elite: ['Vanguard Elite', 'Warband Lieutenants', 'Crossfire Gauntlet', 'Apex Hunters'],
  boss: ['Overlord Conclave', 'Grand Arena Trial', 'Catalyst Sovereign', 'Endgame Reckoning'],
};

export function generateEncounterForWave(
  wave: number,
  partySize: number,
  db: GameDatabase,
  seed: number,
  rules?: Partial<AdventureRollRules>
): AdventureEncounterPreview {
  const safeWave = Math.max(1, Math.floor(wave));
  const safeParty = Math.max(1, Math.min(5, partySize));
  const tier = getEncounterTier(safeWave, rules);
  const encSeed = (seed ^ (safeWave * 2654435761)) >>> 0;
  const rng = createRng(encSeed);

  let enemyCount = safeParty;
  if (safeWave === 1 && safeParty >= 3) {
    enemyCount = safeParty - 1;
  } else if (safeWave >= 6 && (tier === 'elite' || tier === 'boss')) {
    enemyCount = Math.min(5, safeParty + 1);
  }

  const heroPool = db.heroes.length > 0 ? db.heroes : [];
  const enemyHeroIds: string[] = [];
  for (let i = 0; i < enemyCount; i++) {
    const pick = heroPool[rng.rangeInt(0, heroPool.length - 1)] ?? heroPool[0];
    if (pick) enemyHeroIds.push(pick.id);
  }

  const tierTalentBonus = tier === 'boss' ? 4 : tier === 'elite' ? 2 : 0;
  const talentBudget = Math.floor((safeWave - 1) * 1.2) + tierTalentBonus;
  const enemyTalents = enemyHeroIds.map((hId, idx) =>
    allocateAiTalents(hId, talentBudget, db, encSeed + idx * 41)
  );

  const gearCount =
    tier === 'boss'
      ? Math.min(3, Math.floor(safeWave / 2) + 1)
      : tier === 'elite'
        ? Math.min(3, Math.floor(safeWave / 3) + 1)
        : Math.min(3, Math.floor(safeWave / 3));

  const takenUnique: string[] = [];
  const enemyItems = enemyHeroIds.map((hId, idx) => {
    const picked = allocateAiItems(hId, gearCount, db, encSeed + idx * 73, takenUnique);
    for (const id of picked) {
      if (db.items.find((x) => x.id === id)?.unique) takenUnique.push(id);
    }
    return picked;
  });

  const titles = ENCOUNTER_TITLES[tier];
  const title = titles[(safeWave - 1) % titles.length];

  return {
    wave: safeWave,
    tier,
    title,
    seed: encSeed,
    enemyHeroIds,
    enemyTalents,
    enemyItems,
  };
}

export function mergePersistentHeroModifiers(
  existing: PersistentHeroModifiers | undefined,
  update: AdventurePersistentUpdate
): PersistentHeroModifiers {
  const next: PersistentHeroModifiers = {
    stats: existing?.stats ? { ...existing.stats } : undefined,
    power: existing?.power ? { ...existing.power } : undefined,
    bonus: existing?.bonus ? { ...existing.bonus } : undefined,
    resistance: existing?.resistance ? { ...existing.resistance } : undefined,
    vulnerability: existing?.vulnerability ? { ...existing.vulnerability } : undefined,
    questCounters: existing?.questCounters ? { ...existing.questCounters } : undefined,
    persistentCapsUsed: existing?.persistentCapsUsed ? { ...existing.persistentCapsUsed } : undefined,
  };

  if (update.delta?.stats) {
    next.stats = { ...(next.stats ?? {}) };
    for (const [k, v] of Object.entries(update.delta.stats) as Array<[StatusKey, number]>) {
      if (!v) continue;
      next.stats[k] = (next.stats[k] ?? 0) + v;
    }
  }

  for (const bucket of ['power', 'bonus', 'resistance', 'vulnerability'] as const) {
    const src = update.delta?.[bucket];
    if (!src) continue;
    next[bucket] = { ...(next[bucket] ?? {}) };
    for (const [fk, v] of Object.entries(src) as Array<[StatForceKey, number]>) {
      if (!v) continue;
      next[bucket]![fk] = (next[bucket]![fk] ?? 0) + v;
    }
  }

  if (update.questCounters) {
    next.questCounters = { ...(next.questCounters ?? {}) };
    for (const [qKey, val] of Object.entries(update.questCounters)) {
      next.questCounters[qKey] = val;
    }
  }

  if (update.persistentCapsUsed) {
    next.persistentCapsUsed = { ...(next.persistentCapsUsed ?? {}) };
    for (const [cKey, val] of Object.entries(update.persistentCapsUsed)) {
      next.persistentCapsUsed[cKey] = Math.max(next.persistentCapsUsed[cKey] ?? 0, val);
    }
  }

  return next;
}

export function buildAdventureEffectiveHero(
  member: AdventurePartyMember,
  db: GameDatabase,
  overrideId?: string
): { hero: HeroDef; previewDb: GameDatabase } {
  const baseHero = db.heroes.find((h) => h.id === member.heroId) ?? db.heroes[0];
  const { hero: progressedHero, attachedTalents } = applyHeroProgressionBase(
    baseHero,
    member.stars ?? 0,
    member.progressionNodeIds ?? []
  );

  const pMods = member.persistentMods;
  const pMaxHp = pMods?.stats?.Maximum_Life ?? 0;
  const pSpeed = pMods?.stats?.Speed ?? 0;
  const pMinLife = pMods?.stats?.Minimum_Life ?? 0;
  const mergedBaseForces = {
    power: { ...(progressedHero.baseForces?.power ?? {}) },
    bonus: { ...(progressedHero.baseForces?.bonus ?? {}) },
    resistance: { ...(progressedHero.baseForces?.resistance ?? {}) },
    vulnerability: { ...(progressedHero.baseForces?.vulnerability ?? {}) },
  };
  for (const bucket of ['power', 'bonus', 'resistance', 'vulnerability'] as const) {
    const rec = pMods?.[bucket];
    if (!rec) continue;
    for (const [fk, v] of Object.entries(rec) as Array<[StatForceKey, number]>) {
      if (!v) continue;
      mergedBaseForces[bucket][fk] = (mergedBaseForces[bucket][fk] ?? 0) + v;
    }
  }

  const upgradedBase: HeroDef = {
    ...progressedHero,
    stats: {
      ...progressedHero.stats,
      maximumLife: Math.max(1, progressedHero.stats.maximumLife + member.bonusMaxHp + pMaxHp),
      currentLife: Math.max(1, progressedHero.stats.currentLife + member.bonusMaxHp + pMaxHp),
      minimumLife: progressedHero.stats.minimumLife + pMinLife,
      speed: progressedHero.stats.speed + member.bonusSpeed + pSpeed,
    },
    baseForces: mergedBaseForces,
    itemSlots: Math.min(8, getHeroMaxItemSlots(progressedHero) + member.bonusItemSlots),
    talentIds: Array.from(
      new Set([...(progressedHero.talentIds ?? []), ...member.talents.map((t) => t.talentId)])
    ),
  };

  const mergedTalents = mergeProgressionAndDraftTalents(attachedTalents, member.talents, db);

  if (mergedTalents.length === 0) {
    if (overrideId) upgradedBase.id = overrideId;
    return { hero: upgradedBase, previewDb: db };
  }

  const { compiledHero, compiledDb } = compileHeroPreview(upgradedBase, mergedTalents, db);
  if (overrideId) {
    compiledHero.id = overrideId;
  } else {
    compiledHero.id = baseHero.id;
  }
  return { hero: compiledHero, previewDb: compiledDb };
}

export function createAdventureRun(
  startingHeroIds: string[],
  maxPartySize: number,
  db: GameDatabase,
  seed: number = Date.now() >>> 0,
  rollRules?: Partial<AdventureRollRules>
): AdventureRunState {
  const clampedMax = Math.max(1, Math.min(5, Math.round(maxPartySize)));
  const cleanHeroIds = (startingHeroIds.length > 0 ? startingHeroIds : [db.heroes[0]?.id])
    .filter((id): id is string => Boolean(id && db.heroes.some((h) => h.id === id)))
    .slice(0, clampedMax);

  const takenUnique: string[] = [];
  const party: AdventurePartyMember[] = cleanHeroIds.map((heroId, idx) => {
    const heroDef = db.heroes.find((h) => h.id === heroId)!;
    const itemIds = pruneHeroEquipment(heroDef, heroDef.defaultItemIds ?? [], db, takenUnique);
    for (const id of itemIds) {
      if (db.items.find((x) => x.id === id)?.unique) takenUnique.push(id);
    }
    return {
      slotId: `adv_slot_${idx + 1}`,
      heroId,
      stars: 0,
      progressionNodeIds: [],
      talents: [],
      itemIds,
      bonusMaxHp: 0,
      bonusSpeed: 0,
      bonusItemSlots: 0,
    };
  });

  const wave = 1;
  const normalizedRules = normalizeAdventureRollRules(rollRules);
  return {
    id: `adv_${seed}_${Math.random().toString(36).slice(2, 6)}`,
    seed,
    wave,
    victories: 0,
    maxPartySize: clampedMax,
    phase: 'camp',
    rollRules: normalizedRules,
    party,
    stashItemIds: [],
    rerollsRemaining: 2,
    pendingRewards: [],
    nextEncounter: generateEncounterForWave(wave, party.length, db, seed, normalizedRules),
    history: [],
  };
}

export function generateAdventureRewards(
  run: AdventureRunState,
  db: GameDatabase,
  rerollOffset = 0
): AdventureRewardOption[] {
  const rewardSeed = (run.seed ^ (run.wave * 97777 + rerollOffset * 31337)) >>> 0;
  const rng = createRng(rewardSeed);
  const rules = normalizeAdventureRollRules(run.rollRules);
  const luck = computeEffectiveLuck(run.wave, run.nextEncounter.tier, rules);
  const pools = buildAdventureDeckPools(run, db);
  const chosen: AdventureRewardOption[] = [];
  const usedKeys = new Set<string>();

  for (let i = 0; i < rules.cardsPerDraft; i++) {
    const card = rollAdventureRewardCard(
      pools,
      rules,
      luck,
      usedKeys,
      rng,
      `rew_${run.wave}_${rerollOffset}_${chosen.length}`
    );
    if (!card) break;
    chosen.push(card);
  }

  // Fallback Camp Blessings only if all decks were exhausted before filling cardsPerDraft
  const fallbackTemplates = [
    {
      rarity: 'uncommon' as TalentTier,
      bonusMaxHp: 15,
      bonusSpeed: 10,
      bonusItemSlots: 0,
      title: 'Battle-Hardened Conditioning',
      description: 'Grants +15 Max Life and +10 Speed permanently for this run.',
    },
    {
      rarity: 'rare' as TalentTier,
      bonusMaxHp: 25,
      bonusSpeed: 0,
      bonusItemSlots: 0,
      title: 'Titan Vitality Blessing',
      description: 'Grants +25 Max Life permanently for this run.',
    },
    {
      rarity: 'rare' as TalentTier,
      bonusMaxHp: 10,
      bonusSpeed: 0,
      bonusItemSlots: 1,
      title: 'Expanded Satchel',
      description: 'Grants +1 Gear Item Slot and +10 Max Life for this run.',
    },
  ];

  let fbCursor = 0;
  while (chosen.length < rules.cardsPerDraft) {
    const member = run.party[fbCursor % run.party.length];
    const tpl = fallbackTemplates[fbCursor % fallbackTemplates.length];
    chosen.push({
      id: `rew_${run.wave}_${rerollOffset}_fb_${fbCursor}`,
      kind: 'statBoost',
      rarity: tpl.rarity,
      targetSlotId: member.slotId,
      bonusMaxHp: tpl.bonusMaxHp,
      bonusSpeed: tpl.bonusSpeed,
      bonusItemSlots: tpl.bonusItemSlots,
      title: tpl.title,
      description: tpl.description,
    });
    fbCursor++;
  }

  return chosen;
}

export function recordAdventureBattleOutcome(
  run: AdventureRunState,
  outcome: 'victory' | 'defeat',
  turns: number,
  db: GameDatabase,
  persistentUpdates?: AdventurePersistentUpdate[]
): AdventureRunState {
  const nextParty = run.party.map((m) => ({
    ...m,
    stars: m.stars ?? 0,
    progressionNodeIds: [...(m.progressionNodeIds ?? [])],
    talents: m.talents.map((t) => ({ ...t })),
    itemIds: [...m.itemIds],
    persistentMods: m.persistentMods ? structuredClone(m.persistentMods) : undefined,
  }));

  const pBits: string[] = [];
  if (persistentUpdates && persistentUpdates.length > 0) {
    for (const u of persistentUpdates) {
      const target = nextParty[u.slotIndex];
      if (!target) continue;
      target.persistentMods = mergePersistentHeroModifiers(target.persistentMods, u);
      const lines = formatPersistentDeltaSummary(u.delta, u.questCounters);
      if (lines.length > 0) {
        const heroName = db.heroes.find((h) => h.id === target.heroId)?.name ?? target.heroId;
        pBits.push(`${heroName}: ${lines.join(', ')}`);
      }
    }
  }
  const persistentSummary = pBits.length > 0 ? pBits.join(' | ') : undefined;

  if (outcome === 'defeat') {
    return {
      ...run,
      party: nextParty,
      phase: 'gameover',
      pendingRewards: [],
      history: [
        ...run.history,
        {
          wave: run.wave,
          tier: run.nextEncounter.tier,
          outcome: 'defeat',
          turns,
          persistentSummary,
        },
      ],
    };
  }

  const nextVictories = run.victories + 1;
  recordAdventureBestWave(nextVictories);

  const runWithPersisted: AdventureRunState = {
    ...run,
    party: nextParty,
  };
  const rewards = generateAdventureRewards(runWithPersisted, db, 0);
  return {
    ...runWithPersisted,
    victories: nextVictories,
    phase: 'reward',
    pendingRewards: rewards,
    history: [
      ...run.history,
      {
        wave: run.wave,
        tier: run.nextEncounter.tier,
        outcome: 'victory',
        turns,
        persistentSummary,
      },
    ],
  };
}

export function rerollAdventureRewards(
  run: AdventureRunState,
  db: GameDatabase
): AdventureRunState {
  if (run.phase !== 'reward' || run.rerollsRemaining <= 0) return run;
  const nextRerolls = run.rerollsRemaining - 1;
  const offset = run.wave * 10 + (10 - nextRerolls);
  return {
    ...run,
    rerollsRemaining: nextRerolls,
    pendingRewards: generateAdventureRewards(run, db, offset),
  };
}

export function applyAdventureReward(
  run: AdventureRunState,
  rewardId: string,
  db: GameDatabase,
  equipTargetSlotId?: string
): AdventureRunState {
  if (run.phase !== 'reward') return run;
  const reward = run.pendingRewards.find((r) => r.id === rewardId);
  if (!reward) return run;

  let nextParty = run.party.map((m) => ({
    ...m,
    stars: m.stars ?? 0,
    progressionNodeIds: [...(m.progressionNodeIds ?? [])],
    talents: m.talents.map((t) => ({ ...t })),
    itemIds: [...m.itemIds],
  }));
  const nextStash = [...run.stashItemIds];
  let summary = '';

  if (reward.kind === 'talent') {
    const tal = (db.talents ?? []).find((t) => t.id === reward.talentId);
    const target = nextParty.find((m) => m.slotId === reward.targetSlotId);
    if (target) {
      const delta = Math.max(1, Math.round(reward.rankDelta ?? 1));
      const existing = target.talents.find((a) => a.talentId === reward.talentId);
      if (existing) {
        existing.rank += delta;
      } else {
        target.talents.push({ talentId: reward.talentId, rank: delta });
      }
      const heroName = db.heroes.find((h) => h.id === target.heroId)?.name ?? target.heroId;
      summary = tal?.isInfinity
        ? `${heroName}: ${tal.name} +${delta} (R${reward.nextRank})`
        : `${heroName}: ${tal?.name ?? reward.talentId} Rank ${reward.nextRank}`;
    }
  } else if (reward.kind === 'item') {
    const itemDef = db.items.find((i) => i.id === reward.itemId);
    const squadItems = [...nextStash, ...nextParty.flatMap((m) => m.itemIds)];
    let equippedOnName: string | undefined;

    if (itemDef) {
      const preferredOrder = equipTargetSlotId
        ? [
            ...nextParty.filter((m) => m.slotId === equipTargetSlotId),
            ...nextParty.filter((m) => m.slotId !== equipTargetSlotId),
          ]
        : nextParty;

      for (const m of preferredOrder) {
        const { hero } = buildAdventureEffectiveHero(m, db);
        if (canEquipItem(hero, m.itemIds, itemDef, db, squadItems).ok) {
          m.itemIds.push(itemDef.id);
          equippedOnName = hero.name;
          break;
        }
      }
    }

    if (!equippedOnName) {
      nextStash.push(reward.itemId);
      summary = `Stash: ${itemDef?.name ?? reward.itemId}`;
    } else {
      summary = `${equippedOnName} equipped ${itemDef?.name ?? reward.itemId}`;
    }
  } else if (reward.kind === 'recruit') {
    const heroDef = db.heroes.find((h) => h.id === reward.heroId);
    if (reward.isStarUp && reward.targetSlotId) {
      const target = nextParty.find((m) => m.slotId === reward.targetSlotId);
      if (target && heroDef) {
        const prevStars = target.stars ?? 0;
        const prevNodes = target.progressionNodeIds ?? [];
        const prevName = resolveHeroProgression(heroDef, prevStars, prevNodes).name;

        const nextStars = Math.min(MAX_HERO_STARS, reward.targetStar ?? prevStars + 1);
        const nextNodes =
          reward.targetNodeId && !prevNodes.includes(reward.targetNodeId)
            ? [...prevNodes, reward.targetNodeId]
            : prevNodes;
        target.stars = nextStars;
        target.progressionNodeIds = nextNodes;

        const nextName = resolveHeroProgression(heroDef, nextStars, nextNodes).name;
        summary =
          prevName !== nextName
            ? `Evolved ${prevName} → ${nextName} (${nextStars}★)`
            : `Starred up ${nextName} (${nextStars}★)`;
      }
    } else if (heroDef && nextParty.length < run.maxPartySize) {
      const takenUnique: string[] = [
        ...nextStash,
        ...nextParty.flatMap((m) => m.itemIds),
      ].filter((id) => Boolean(db.items.find((x) => x.id === id)?.unique));
      const starterGear = pruneHeroEquipment(heroDef, heroDef.defaultItemIds ?? [], db, takenUnique);
      nextParty.push({
        slotId: `adv_slot_${nextParty.length + 1}_${run.wave}`,
        heroId: heroDef.id,
        stars: 0,
        progressionNodeIds: [],
        talents: [],
        itemIds: starterGear,
        bonusMaxHp: 0,
        bonusSpeed: 0,
        bonusItemSlots: 0,
      });
      summary = `Recruited ${heroDef.name} (0★)`;
    }
  } else if (reward.kind === 'statBoost') {
    const target = nextParty.find((m) => m.slotId === reward.targetSlotId);
    if (target) {
      target.bonusMaxHp += reward.bonusMaxHp;
      target.bonusSpeed += reward.bonusSpeed;
      target.bonusItemSlots += reward.bonusItemSlots ?? 0;
      const heroName = db.heroes.find((h) => h.id === target.heroId)?.name ?? target.heroId;
      summary = `${heroName}: ${reward.title}`;
    }
  }

  const nextWave = run.wave + 1;
  const bonusBossReroll = run.nextEncounter.tier === 'boss' ? 1 : 0;
  const nextHistory = run.history.map((h, idx) =>
    idx === run.history.length - 1 ? { ...h, rewardSummary: summary } : h
  );

  return {
    ...run,
    wave: nextWave,
    phase: 'camp',
    party: nextParty,
    stashItemIds: nextStash,
    rerollsRemaining: run.rerollsRemaining + bonusBossReroll,
    pendingRewards: [],
    nextEncounter: generateEncounterForWave(nextWave, nextParty.length, db, run.seed, run.rollRules),
    history: nextHistory,
  };
}

export function equipStashItemToMember(
  run: AdventureRunState,
  stashIdx: number,
  memberIdx: number,
  db: GameDatabase
): { nextRun: AdventureRunState; error?: string } {
  const itemId = run.stashItemIds[stashIdx];
  const member = run.party[memberIdx];
  const itemDef = db.items.find((i) => i.id === itemId);
  if (!itemId || !member || !itemDef) {
    return { nextRun: run, error: 'Missing item or party member.' };
  }
  const { hero } = buildAdventureEffectiveHero(member, db);
  const otherItems = run.party
    .filter((_, i) => i !== memberIdx)
    .flatMap((m) => m.itemIds);
  const check = canEquipItem(hero, member.itemIds, itemDef, db, otherItems);
  if (!check.ok) {
    return { nextRun: run, error: check.reason };
  }

  const nextParty = run.party.map((m, i) =>
    i === memberIdx ? { ...m, itemIds: [...m.itemIds, itemId] } : m
  );
  const nextStash = run.stashItemIds.filter((_, i) => i !== stashIdx);
  return {
    nextRun: {
      ...run,
      party: nextParty,
      stashItemIds: nextStash,
    },
  };
}

export function unequipMemberItemToStash(
  run: AdventureRunState,
  memberIdx: number,
  itemIdx: number
): AdventureRunState {
  const member = run.party[memberIdx];
  if (!member || itemIdx < 0 || itemIdx >= member.itemIds.length) return run;
  const itemId = member.itemIds[itemIdx];
  const nextParty = run.party.map((m, i) =>
    i === memberIdx ? { ...m, itemIds: m.itemIds.filter((_, j) => j !== itemIdx) } : m
  );
  return {
    ...run,
    party: nextParty,
    stashItemIds: [...run.stashItemIds, itemId],
  };
}

export function swapAdventurePartyItem(
  run: AdventureRunState,
  fromMemberIdx: number,
  itemIdx: number,
  toMemberIdx: number,
  db: GameDatabase
): { nextRun: AdventureRunState; swappedWithName?: string; error?: string } {
  const cloneDb: GameDatabase = {
    ...db,
    heroes: [...db.heroes],
  };
  const tempHeroIds: string[] = [];
  for (let i = 0; i < run.party.length; i++) {
    const tempId = `__swap_slot_${i}`;
    const { hero } = buildAdventureEffectiveHero(run.party[i], db, tempId);
    cloneDb.heroes.push(hero);
    tempHeroIds.push(tempId);
  }

  const res = transferOrSwapItem(
    run.party.map((m) => m.itemIds),
    fromMemberIdx,
    itemIdx,
    toMemberIdx,
    tempHeroIds,
    cloneDb
  );
  if (res.error) {
    return { nextRun: run, error: res.error };
  }

  const nextParty = run.party.map((m, i) => ({
    ...m,
    itemIds: res.nextLoadouts[i] ?? [],
  }));
  return {
    nextRun: { ...run, party: nextParty },
    swappedWithName: res.swappedWithName,
  };
}

export function compileAdventureBattleConfig(
  run: AdventureRunState,
  db: GameDatabase
): {
  allyHeroIds: string[];
  enemyHeroIds: string[];
  allyItems: string[][];
  enemyItems: string[][];
  allyPersistentMods: Array<PersistentHeroModifiers | undefined>;
  matchDb: GameDatabase;
  seed: number;
  wave: number;
  tier: AdventureEncounterTier;
  title: string;
} {
  const stagedDb = structuredClone(db);
  const allySlotHeroIds: string[] = [];
  const allyTalents: typeof run.party[number]['talents'][] = [];
  const allyItems: string[][] = [];
  const takenAllyUnique: string[] = [];

  for (let i = 0; i < run.party.length; i++) {
    const m = run.party[i];
    const baseHero = stagedDb.heroes.find((h) => h.id === m.heroId) ?? stagedDb.heroes[0];
    const { hero: progressedHero, attachedTalents } = applyHeroProgressionBase(
      baseHero,
      m.stars ?? 0,
      m.progressionNodeIds ?? []
    );
    const slotBaseId = `${baseHero.id}__adv_base_${i}`;
    const clonedHero: HeroDef = {
      ...progressedHero,
      id: slotBaseId,
      stats: {
        ...progressedHero.stats,
        maximumLife: Math.max(1, progressedHero.stats.maximumLife + m.bonusMaxHp),
        currentLife: Math.max(1, progressedHero.stats.currentLife + m.bonusMaxHp),
        speed: progressedHero.stats.speed + m.bonusSpeed,
      },
      itemSlots: Math.min(8, getHeroMaxItemSlots(progressedHero) + m.bonusItemSlots),
      talentIds: Array.from(
        new Set([...(progressedHero.talentIds ?? []), ...m.talents.map((t) => t.talentId)])
      ),
    };
    stagedDb.heroes.push(clonedHero);
    allySlotHeroIds.push(slotBaseId);
    allyTalents.push(mergeProgressionAndDraftTalents(attachedTalents, m.talents, stagedDb));

    const pruned = pruneHeroEquipment(clonedHero, m.itemIds, stagedDb, takenAllyUnique);
    for (const id of pruned) {
      if (stagedDb.items.find((x) => x.id === id)?.unique) takenAllyUnique.push(id);
    }
    allyItems.push(pruned);
  }

  const compiled = compileMatchDatabaseWithTalents(
    allySlotHeroIds,
    run.nextEncounter.enemyHeroIds,
    allyTalents,
    run.nextEncounter.enemyTalents,
    stagedDb
  );

  return {
    allyHeroIds: compiled.allyHeroIds,
    enemyHeroIds: compiled.enemyHeroIds,
    allyItems,
    enemyItems: run.nextEncounter.enemyItems,
    allyPersistentMods: run.party.map((m) => m.persistentMods),
    matchDb: compiled.matchDb,
    seed: run.nextEncounter.seed,
    wave: run.nextEncounter.wave,
    tier: run.nextEncounter.tier,
    title: run.nextEncounter.title,
  };
}
