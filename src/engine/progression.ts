import type {
  GameDatabase,
  HeroDef,
  HeroProgressionNode,
  HeroProgressionStar,
  HeroTalentAllocation,
  TalentTier,
} from '../types/game';

export const MAX_HERO_STARS = 5;

export function getStarUpgradeRarity(targetStar: number): TalentTier {
  if (targetStar <= 1) return 'common';
  if (targetStar === 2) return 'uncommon';
  if (targetStar === 3) return 'rare';
  if (targetStar === 4) return 'epic';
  return 'legendary';
}

export function formatStarBar(stars: number): string {
  const clamped = Math.max(0, Math.min(MAX_HERO_STARS, Math.floor(stars || 0)));
  return '★'.repeat(clamped) + '☆'.repeat(MAX_HERO_STARS - clamped);
}

export interface NextProgressionOption {
  targetStar: HeroProgressionStar;
  node?: HeroProgressionNode;
}

export function getNextProgressionOptions(
  hero: HeroDef,
  currentStars: number,
  selectedNodeIds: string[] = []
): NextProgressionOption[] {
  const cur = Math.max(0, Math.floor(currentStars || 0));
  if (cur >= MAX_HERO_STARS) return [];
  const nextStar = (cur + 1) as HeroProgressionStar;
  const selectedSet = new Set(selectedNodeIds);

  const matching = (hero.progression ?? []).filter(
    (node) =>
      node.star === nextStar &&
      (!node.parentNodeId || selectedSet.has(node.parentNodeId))
  );

  if (matching.length > 0) {
    return matching.map((node) => ({ targetStar: nextStar, node }));
  }

  return [{ targetStar: nextStar, node: undefined }];
}

export interface ResolvedHeroProgression {
  stars: number;
  activeNodes: HeroProgressionNode[];
  name: string;
  title: string;
  icon: string;
  addedTags: string[];
  removedTags: string[];
  attachedTalentIds: string[];
}

export function resolveHeroProgression(
  hero: HeroDef,
  stars: number,
  selectedNodeIds: string[] = []
): ResolvedHeroProgression {
  const clampedStars = Math.max(0, Math.min(MAX_HERO_STARS, Math.floor(stars || 0)));
  const nodes = hero.progression ?? [];
  const selectedSet = new Set(selectedNodeIds);

  const activeNodes: HeroProgressionNode[] = [];
  const activeNodeIds = new Set<string>();

  for (let s = 1; s <= clampedStars; s++) {
    const atStar = nodes.filter((n) => n.star === s);
    if (atStar.length === 0) continue;

    let picked = atStar.find(
      (n) =>
        selectedSet.has(n.id) &&
        (!n.parentNodeId || activeNodeIds.has(n.parentNodeId))
    );
    if (!picked) {
      picked = atStar.find((n) => selectedSet.has(n.id));
    }
    if (!picked) {
      const linearCandidates = atStar.filter(
        (n) => !n.parentNodeId || activeNodeIds.has(n.parentNodeId)
      );
      if (linearCandidates.length === 1) {
        picked = linearCandidates[0];
      }
    }

    if (picked) {
      activeNodes.push(picked);
      activeNodeIds.add(picked.id);
    }
  }

  let name = hero.name;
  let title = hero.title;
  let icon = hero.icon;
  const addedTagsMap = new Map<string, string>(); // lowercase -> original casing
  const removedTagsMap = new Map<string, string>(); // lowercase -> original casing
  let attachedTalentIds: string[] = [];

  for (const node of activeNodes) {
    if (node.name?.trim()) name = node.name.trim();
    if (node.title?.trim()) title = node.title.trim();
    if (node.icon?.trim()) icon = node.icon.trim();
    if (node.replacePreviousTalents) {
      attachedTalentIds = [];
    }
    for (const tag of node.removeTags ?? []) {
      const trimmed = tag.trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      removedTagsMap.set(key, trimmed);
      addedTagsMap.delete(key);
    }
    for (const tag of node.addTags ?? []) {
      const trimmed = tag.trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      addedTagsMap.set(key, trimmed);
      removedTagsMap.delete(key);
    }
    for (const tid of node.talentIds ?? []) {
      if (tid) attachedTalentIds.push(tid);
    }
  }

  return {
    stars: clampedStars,
    activeNodes,
    name,
    title,
    icon,
    addedTags: Array.from(addedTagsMap.values()),
    removedTags: Array.from(removedTagsMap.values()),
    attachedTalentIds,
  };
}

export function applyHeroProgressionBase(
  hero: HeroDef,
  stars: number,
  selectedNodeIds: string[] = []
): {
  hero: HeroDef;
  attachedTalents: HeroTalentAllocation[];
  resolved: ResolvedHeroProgression;
} {
  const resolved = resolveHeroProgression(hero, stars, selectedNodeIds);
  const cloned = structuredClone(hero);

  cloned.name = resolved.name;
  cloned.title = resolved.title;
  cloned.icon = resolved.icon;

  if (resolved.addedTags.length > 0 || resolved.removedTags.length > 0) {
    const removedLower = new Set(resolved.removedTags.map((t) => t.toLowerCase()));
    const keptTags = (cloned.tags ?? []).filter((t) => !removedLower.has(t.trim().toLowerCase()));
    const keptLower = new Set(keptTags.map((t) => t.trim().toLowerCase()));
    for (const tg of resolved.addedTags) {
      if (!keptLower.has(tg.trim().toLowerCase())) {
        keptTags.push(tg);
        keptLower.add(tg.trim().toLowerCase());
      }
    }
    cloned.tags = keptTags.length > 0 ? keptTags : undefined;
  }

  const talentRankCounts = new Map<string, number>();
  for (const tid of resolved.attachedTalentIds) {
    talentRankCounts.set(tid, (talentRankCounts.get(tid) ?? 0) + 1);
  }

  const attachedTalents: HeroTalentAllocation[] = Array.from(
    talentRankCounts.entries()
  ).map(([talentId, rank]) => ({ talentId, rank }));

  if (attachedTalents.length > 0) {
    cloned.talentIds = Array.from(
      new Set([...(cloned.talentIds ?? []), ...attachedTalents.map((a) => a.talentId)])
    );
  }

  return { hero: cloned, attachedTalents, resolved };
}

export function mergeProgressionAndDraftTalents(
  attachedTalents: HeroTalentAllocation[],
  draftedTalents: HeroTalentAllocation[],
  db: GameDatabase
): HeroTalentAllocation[] {
  const byId = new Map<string, number>();
  const order: string[] = [];

  const getMaxForId = (talentId: string): number => {
    const tDef = (db.talents ?? []).find((t) => t.id === talentId);
    if (!tDef) return 5;
    if (tDef.isInfinity) return Number.POSITIVE_INFINITY;
    // Matches TALENT_RARITY_LADDER length - index
    const ladder = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
    const idx = tDef.tier ? ladder.indexOf(tDef.tier) : -1;
    if (idx >= 0) return ladder.length - idx;
    return Math.max(1, tDef.maxRank || 1);
  };

  for (const a of attachedTalents) {
    if (!a.talentId || a.rank <= 0) continue;
    const maxR = getMaxForId(a.talentId);
    if (!byId.has(a.talentId)) order.push(a.talentId);
    byId.set(a.talentId, Math.min(maxR, Math.max(byId.get(a.talentId) ?? 0, Math.round(a.rank))));
  }

  for (const d of draftedTalents) {
    if (!d.talentId || d.rank <= 0) continue;
    const maxR = getMaxForId(d.talentId);
    if (!byId.has(d.talentId)) order.push(d.talentId);
    byId.set(d.talentId, Math.min(maxR, Math.max(byId.get(d.talentId) ?? 0, Math.round(d.rank))));
  }

  return order.map((talentId) => ({ talentId, rank: byId.get(talentId) ?? 1 }));
}

export function getProgressionPathToNode(
  hero: HeroDef,
  targetNodeId: string
): { stars: number; selectedNodeIds: string[] } {
  const nodes = hero.progression ?? [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const target = byId.get(targetNodeId);
  if (!target) return { stars: 0, selectedNodeIds: [] };

  const selectedByStar = new Map<number, string>();
  let cursor: HeroProgressionNode | undefined = target;
  const visited = new Set<string>();

  while (cursor && !visited.has(cursor.id)) {
    visited.add(cursor.id);
    selectedByStar.set(cursor.star, cursor.id);
    cursor = cursor.parentNodeId ? byId.get(cursor.parentNodeId) : undefined;
  }

  // Fill any lower star that has a single unambiguous linear node
  for (let s = 1; s < target.star; s++) {
    if (selectedByStar.has(s)) continue;
    const prevId = s > 1 ? selectedByStar.get(s - 1) : undefined;
    const candidates = nodes.filter(
      (n) => n.star === s && (!n.parentNodeId || (prevId && n.parentNodeId === prevId))
    );
    if (candidates.length === 1) {
      selectedByStar.set(s, candidates[0].id);
    }
  }

  const selectedNodeIds = Array.from(selectedByStar.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, id]) => id);

  return {
    stars: target.star,
    selectedNodeIds,
  };
}
