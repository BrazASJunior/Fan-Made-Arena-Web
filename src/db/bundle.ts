import { normalizeBalanceConfig } from '../engine/balanceConfig';
import { getTalentHeroIds, isTalentBoundToHero } from '../engine/talents';
import type {
  ActionDefinition,
  EffectDefinition,
  ElementCategory,
  ElementDef,
  EntityCollection,
  FMThingBase,
  GameDatabase,
  TalentDef,
} from '../types/game';
import { ALL_COLLECTIONS } from './types';

export interface HeroBundle {
  format: 'fma-hero-bundle-v1';
  exportedAt: string;
  rootHeroIds: string[];
  entities: Partial<Record<EntityCollection, FMThingBase[]>>;
}

export function exportHeroBundle(
  heroIds: string[],
  db: GameDatabase,
  extraTalentIds: string[] = [],
  extraItemIds: string[] = []
): HeroBundle {
  const picked: Record<EntityCollection, Map<string, FMThingBase>> = {
    universes: new Map(),
    heroes: new Map(),
    traits: new Map(),
    skills: new Map(),
    buffs: new Map(),
    barriers: new Map(),
    items: new Map(),
    fields: new Map(),
    minions: new Map(),
    talents: new Map(),
  };

  const visited = new Set<string>();

  const collectAnyElementById = (elId?: string) => {
    if (!elId) return;
    if (db.buffs.some((x) => x.id === elId)) collectEntityRef('buffs', elId);
    else if (db.barriers.some((x) => x.id === elId)) collectEntityRef('barriers', elId);
    else if (db.items.some((x) => x.id === elId)) collectEntityRef('items', elId);
    else if (db.fields.some((x) => x.id === elId)) collectEntityRef('fields', elId);
  };

  const collectEntityRef = (col: EntityCollection, id?: string) => {
    if (!id) return;
    const key = `${col}:${id}`;
    if (visited.has(key)) return;
    visited.add(key);

    const list = (db[col] ?? []) as FMThingBase[];
    const item = list.find((x) => x.id === id);
    if (!item) return;
    picked[col].set(id, structuredClone(item));

    for (const link of item.links ?? []) {
      collectEntityRef(link.collection, link.id);
    }

    if (col === 'heroes') {
      const h = db.heroes.find((x) => x.id === id);
      if (h) {
        collectEntityRef('universes', h.universeId);
        collectEntityRef('traits', h.traitId);
        collectEntityRef('skills', h.qSkillId);
        collectEntityRef('skills', h.wSkillId);
        collectEntityRef('skills', h.eSkillId);
        collectEntityRef('skills', h.rSkillId);
        for (const tid of h.talentIds ?? []) {
          collectEntityRef('talents', tid);
        }
        for (const tal of db.talents ?? []) {
          if (isTalentBoundToHero(tal, h)) collectEntityRef('talents', tal.id);
        }
        for (const itemId of h.defaultItemIds ?? []) {
          collectEntityRef('items', itemId);
        }
      }
    } else if (col === 'traits' || col === 'skills') {
      const st = db[col].find((x) => x.id === id);
      if (st) {
        for (const act of st.actions) collectAction(act);
      }
    } else if (col === 'minions') {
      const m = db.minions.find((x) => x.id === id);
      if (m) collectAction(m.action);
    } else if (col === 'buffs' || col === 'barriers' || col === 'items' || col === 'fields') {
      const el = db[col].find((x) => x.id === id) as ElementDef | undefined;
      if (el) {
        for (const fx of el.effects) collectEffect(fx);
        for (const trig of el.triggers) {
          for (const react of trig.reactions) {
            if (react.kind === 'dispatchEffect') {
              collectEffect(react.effect);
            } else if (react.kind === 'generateAction') {
              collectAction(react.action);
            }
            if ('intensityFormula' in react && react.intensityFormula?.mode === 'scaled' && react.intensityFormula.refEntityId) {
              collectEntityRef('buffs', react.intensityFormula.refEntityId);
            }
          }
        }
      }
    } else if (col === 'talents') {
      const t = (db.talents ?? []).find((x) => x.id === id) as TalentDef | undefined;
      if (t) {
        for (const hId of getTalentHeroIds(t)) collectEntityRef('heroes', hId);
        for (const req of t.requiredTalents ?? []) collectEntityRef('talents', req.talentId);
        for (const blkId of t.blockedTalentIds ?? []) collectEntityRef('talents', blkId);
        for (const p of t.patches) {
          if ('targetSkillId' in p && p.targetSkillId) collectEntityRef('skills', p.targetSkillId);
          if ('targetElementId' in p && p.targetElementId) collectAnyElementById(p.targetElementId);
          if (p.kind === 'addAction') collectAction(p.action);
          if (p.kind === 'addEffect') collectEffect(p.effect);
          if (p.kind === 'modifyEffect' && p.entityId) collectAnyElementById(p.entityId);
          if (p.kind === 'addTrigger') {
            for (const react of p.trigger.reactions) {
              if (react.kind === 'dispatchEffect') collectEffect(react.effect);
              else if (react.kind === 'generateAction') collectAction(react.action);
            }
          }
        }
      }
    }
  };

  const collectAction = (act: ActionDefinition) => {
    for (const fx of act.effects) collectEffect(fx);
  };

  const collectEffect = (fx: EffectDefinition) => {
    if (!fx.entityId) return;
    if (fx.type === 'Buff') collectEntityRef('buffs', fx.entityId);
    if (fx.type === 'Barrier') collectEntityRef('barriers', fx.entityId);
    if (fx.type === 'Item') collectEntityRef('items', fx.entityId);
    if (fx.type === 'Field') collectEntityRef('fields', fx.entityId);
    if (fx.type === 'Minion') collectEntityRef('minions', fx.entityId);
  };

  for (const heroId of heroIds) {
    collectEntityRef('heroes', heroId);
  }
  for (const talId of extraTalentIds) {
    collectEntityRef('talents', talId);
  }
  for (const itemId of extraItemIds) {
    collectEntityRef('items', itemId);
  }

  const entities: HeroBundle['entities'] = {};
  for (const col of ALL_COLLECTIONS) {
    const arr = Array.from(picked[col].values());
    if (arr.length > 0) entities[col] = arr;
  }

  return {
    format: 'fma-hero-bundle-v1',
    exportedAt: new Date().toISOString(),
    rootHeroIds: heroIds,
    entities,
  };
}

export function mergeBundleIntoDatabase(
  bundle: HeroBundle | GameDatabase,
  current: GameDatabase
): GameDatabase {
  const next = structuredClone(current);
  const sourceEntities: Partial<Record<EntityCollection, FMThingBase[]>> =
    'format' in bundle && bundle.format === 'fma-hero-bundle-v1'
      ? bundle.entities
      : (bundle as GameDatabase);

  const expectedCategories: Partial<Record<EntityCollection, ElementCategory>> = {
    buffs: 'Buff',
    barriers: 'Barrier',
    items: 'Item',
    fields: 'Field',
  };

  for (const col of ALL_COLLECTIONS) {
    const expectedCat = expectedCategories[col];
    if (!next[col]) (next[col] as unknown as FMThingBase[]) = [];
    // Clean any pre-existing misfiled or duplicate entries in current DB
    const deduped: FMThingBase[] = [];
    const seen = new Set<string>();
    for (const existing of next[col] as FMThingBase[]) {
      if (expectedCat && 'category' in existing) {
        const cat = (existing as { category?: ElementCategory }).category;
        if (cat && cat !== expectedCat) continue;
      }
      if (seen.has(existing.id)) continue;
      seen.add(existing.id);
      deduped.push(existing);
    }
    (next[col] as FMThingBase[]) = deduped;

    const incoming = sourceEntities[col];
    if (!incoming) continue;
    const list = next[col] as FMThingBase[];
    for (const item of incoming) {
      if (expectedCat && 'category' in item) {
        const cat = (item as { category?: ElementCategory }).category;
        if (cat && cat !== expectedCat) continue;
      }
      const idx = list.findIndex((existing) => existing.id === item.id);
      if (idx >= 0) {
        list[idx] = structuredClone(item);
      } else {
        list.push(structuredClone(item));
      }
    }
  }
  if ('balanceConfig' in bundle && bundle.balanceConfig) {
    next.balanceConfig = normalizeBalanceConfig(bundle.balanceConfig);
  }
  return next;
}
