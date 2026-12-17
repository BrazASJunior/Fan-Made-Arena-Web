import type { ElementDef, GameDatabase, HeroDef, ItemSlotType } from '../types/game';

export const DEFAULT_HERO_ITEM_SLOTS = 3;

export const ITEM_SLOT_TYPE_META: Record<
  ItemSlotType,
  { label: string; badgeClass: string }
> = {
  Weapon: {
    label: 'Weapon',
    badgeClass: 'border-rose-500/40 bg-rose-500/15 text-rose-200',
  },
  Armor: {
    label: 'Armor',
    badgeClass: 'border-sky-500/40 bg-sky-500/15 text-sky-200',
  },
  Accessory: {
    label: 'Accessory',
    badgeClass: 'border-purple-500/40 bg-purple-500/15 text-purple-200',
  },
  Consumable: {
    label: 'Consumable',
    badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-200',
  },
  Any: {
    label: 'Gear',
    badgeClass: 'border-slate-500/40 bg-slate-700/30 text-slate-200',
  },
};

export function getHeroMaxItemSlots(hero?: Pick<HeroDef, 'itemSlots'>): number {
  if (!hero || hero.itemSlots === undefined) return DEFAULT_HERO_ITEM_SLOTS;
  return Math.max(0, Math.min(8, Math.round(hero.itemSlots)));
}

export function isItemEquippable(item: Pick<ElementDef, 'category' | 'itemConfig'>): boolean {
  return item.category === 'Item' && item.itemConfig?.equippable !== false;
}

export function getItemSlotCost(item: Pick<ElementDef, 'itemConfig'>): number {
  return Math.max(1, Math.round(item.itemConfig?.slotCost ?? 1));
}

export function getEquippedSlotUsage(itemIds: string[], db: GameDatabase): number {
  let used = 0;
  for (const id of itemIds) {
    const item = db.items.find((x) => x.id === id);
    used += item ? getItemSlotCost(item) : 1;
  }
  return used;
}

export function canEquipItem(
  hero: HeroDef,
  currentItemIds: string[],
  item: ElementDef,
  db: GameDatabase,
  squadOtherItemIds: string[] = []
): { ok: boolean; reason?: string } {
  if (!isItemEquippable(item)) {
    return {
      ok: false,
      reason: `${item.name} can only be conjured during battle (not equippable in gear slots).`,
    };
  }
  const maxSlots = getHeroMaxItemSlots(hero);
  const used = getEquippedSlotUsage(currentItemIds, db);
  const cost = getItemSlotCost(item);
  if (used + cost > maxSlots) {
    const free = Math.max(0, maxSlots - used);
    return {
      ok: false,
      reason: `Not enough item slots on ${hero.name} (needs ${cost}, ${free} of ${maxSlots} free).`,
    };
  }
  if (item.unique) {
    if (currentItemIds.includes(item.id) || squadOtherItemIds.includes(item.id)) {
      return {
        ok: false,
        reason: `${item.name} is Unique and already equipped in the squad.`,
      };
    }
  } else if (!item.stackable && currentItemIds.includes(item.id)) {
    return {
      ok: false,
      reason: `${hero.name} already has ${item.name} equipped (non-stackable).`,
    };
  }
  return { ok: true };
}

export function transferOrSwapItem(
  loadouts: string[][],
  fromHeroIdx: number,
  itemIndex: number,
  toHeroIdx: number,
  squadHeroIds: string[],
  db: GameDatabase
): { nextLoadouts: string[][]; swappedWithName?: string; error?: string } {
  if (fromHeroIdx === toHeroIdx) {
    return { nextLoadouts: loadouts };
  }
  const size = Math.max(loadouts.length, squadHeroIds.length, fromHeroIdx + 1, toHeroIdx + 1);
  const next = Array.from({ length: size }, (_, i) => [...(loadouts[i] ?? [])]);

  const fromList = next[fromHeroIdx];
  const toList = next[toHeroIdx];
  if (itemIndex < 0 || itemIndex >= fromList.length) {
    return { nextLoadouts: loadouts, error: 'Selected item not found.' };
  }

  const movingId = fromList[itemIndex];
  const movingItem = db.items.find((x) => x.id === movingId);
  const fromHero = db.heroes.find((h) => h.id === squadHeroIds[fromHeroIdx]);
  const toHero = db.heroes.find((h) => h.id === squadHeroIds[toHeroIdx]);
  if (!movingItem || !fromHero || !toHero) {
    return { nextLoadouts: loadouts, error: 'Hero or item definition missing.' };
  }
  if (!isItemEquippable(movingItem)) {
    return { nextLoadouts: loadouts, error: `${movingItem.name} is not equippable.` };
  }

  const remainderFrom = fromList.filter((_, idx) => idx !== itemIndex);
  const otherSquadIds = (excludeA: number, excludeB: number, extraFromA: string[]) => {
    const out: string[] = [...extraFromA];
    for (let i = 0; i < next.length; i++) {
      if (i === excludeA || i === excludeB) continue;
      out.push(...next[i]);
    }
    return out;
  };

  // Try direct move first
  const directCheck = canEquipItem(
    toHero,
    toList,
    movingItem,
    db,
    otherSquadIds(fromHeroIdx, toHeroIdx, remainderFrom)
  );
  if (directCheck.ok) {
    next[fromHeroIdx] = remainderFrom;
    next[toHeroIdx] = [...toList, movingId];
    return { nextLoadouts: next };
  }

  // Otherwise try 1-for-1 swap with an item in destination hero's inventory
  for (let j = 0; j < toList.length; j++) {
    const candidateId = toList[j];
    if (candidateId === movingId) continue;
    const candidateItem = db.items.find((x) => x.id === candidateId);
    if (!candidateItem) continue;

    const toWithoutJ = toList.filter((_, idx) => idx !== j);
    const fitsTo = canEquipItem(
      toHero,
      toWithoutJ,
      movingItem,
      db,
      otherSquadIds(fromHeroIdx, toHeroIdx, remainderFrom)
    );
    if (!fitsTo.ok) continue;

    const fitsFrom = canEquipItem(
      fromHero,
      remainderFrom,
      candidateItem,
      db,
      otherSquadIds(fromHeroIdx, toHeroIdx, [...toWithoutJ, movingId])
    );
    if (!fitsFrom.ok) continue;

    next[fromHeroIdx] = [...remainderFrom, candidateId];
    next[toHeroIdx] = [...toWithoutJ, movingId];
    return { nextLoadouts: next, swappedWithName: candidateItem.name };
  }

  return {
    nextLoadouts: loadouts,
    error: directCheck.reason ?? `Cannot move ${movingItem.name} to ${toHero.name}.`,
  };
}

export function pruneHeroEquipment(
  hero: HeroDef,
  itemIds: string[],
  db: GameDatabase,
  alreadyInSquad: string[] = []
): string[] {
  const maxSlots = getHeroMaxItemSlots(hero);
  if (maxSlots <= 0 || itemIds.length === 0) return [];
  const kept: string[] = [];
  for (const id of itemIds) {
    const item = db.items.find((x) => x.id === id);
    if (!item) continue;
    const check = canEquipItem(hero, kept, item, db, alreadyInSquad);
    if (check.ok) kept.push(id);
  }
  return kept;
}

export function allocateAiItems(
  heroId: string,
  targetCount: number,
  db: GameDatabase,
  seed: number,
  alreadyInSquad: string[] = []
): string[] {
  if (targetCount <= 0) return [];
  const hero = db.heroes.find((h) => h.id === heroId);
  if (!hero) return [];
  const maxSlots = getHeroMaxItemSlots(hero);
  if (maxSlots <= 0) return [];

  const pool = db.items.filter((i) => isItemEquippable(i));
  if (pool.length === 0) return [];

  const kept: string[] = [];
  const defaults = hero.defaultItemIds ?? [];
  for (const defId of defaults) {
    if (kept.length >= targetCount) break;
    const item = pool.find((i) => i.id === defId);
    if (item && canEquipItem(hero, kept, item, db, alreadyInSquad).ok) {
      kept.push(item.id);
    }
  }

  let cursor = Math.abs(seed) % pool.length;
  let tries = 0;
  while (kept.length < targetCount && tries < pool.length * 2) {
    const item = pool[cursor % pool.length];
    if (canEquipItem(hero, kept, item, db, alreadyInSquad).ok) {
      kept.push(item.id);
    }
    cursor++;
    tries++;
  }
  return kept;
}
