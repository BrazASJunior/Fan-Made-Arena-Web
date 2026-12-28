import type {
  ActionDefinition,
  EffectDefinition,
  ElementDef,
  EntityCollection,
  EntityRef,
  FMThingBase,
  GameDatabase,
  HeroDef,
  MinionDef,
  SkillDef,
  TalentDef,
  TraitDef,
  TriggerRule,
  ValueFormula,
} from '../types/game';
import {
  TALENT_RARITY_META,
  formatTalentMaxRank,
  getTalentHeroIds,
  isTalentBoundToHero,
  isTalentUniversal,
} from './talents';

export const ENTITY_COLLECTION_ORDER: EntityCollection[] = [
  'heroes',
  'talents',
  'skills',
  'traits',
  'buffs',
  'barriers',
  'items',
  'fields',
  'minions',
  'universes',
];

export interface CollectionDisplayMeta {
  collection: EntityCollection;
  label: string;
  singular: string;
  chipClass: string;
  badgeClass: string;
  cardAccentClass: string;
}

export const COLLECTION_META: Record<EntityCollection, CollectionDisplayMeta> = {
  heroes: {
    collection: 'heroes',
    label: 'Heroes',
    singular: 'Hero',
    chipClass:
      'border-amber-400/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/25 hover:border-amber-300',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    cardAccentClass: 'border-amber-500/40',
  },
  skills: {
    collection: 'skills',
    label: 'Skills',
    singular: 'Skill',
    chipClass:
      'border-sky-400/40 bg-sky-500/10 text-sky-200 hover:bg-sky-500/25 hover:border-sky-300',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    cardAccentClass: 'border-sky-500/40',
  },
  traits: {
    collection: 'traits',
    label: 'Traits',
    singular: 'Trait',
    chipClass:
      'border-teal-400/40 bg-teal-500/10 text-teal-200 hover:bg-teal-500/25 hover:border-teal-300',
    badgeClass: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
    cardAccentClass: 'border-teal-500/40',
  },
  buffs: {
    collection: 'buffs',
    label: 'Buffs',
    singular: 'Buff',
    chipClass:
      'border-emerald-400/40 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/25 hover:border-emerald-300',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    cardAccentClass: 'border-emerald-500/40',
  },
  barriers: {
    collection: 'barriers',
    label: 'Barriers',
    singular: 'Barrier',
    chipClass:
      'border-cyan-400/40 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/25 hover:border-cyan-300',
    badgeClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
    cardAccentClass: 'border-cyan-500/40',
  },
  items: {
    collection: 'items',
    label: 'Items',
    singular: 'Item',
    chipClass:
      'border-purple-400/40 bg-purple-500/10 text-purple-200 hover:bg-purple-500/25 hover:border-purple-300',
    badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
    cardAccentClass: 'border-purple-500/40',
  },
  fields: {
    collection: 'fields',
    label: 'Fields',
    singular: 'Field',
    chipClass:
      'border-lime-400/40 bg-lime-500/10 text-lime-200 hover:bg-lime-500/25 hover:border-lime-300',
    badgeClass: 'bg-lime-500/20 text-lime-300 border-lime-500/40',
    cardAccentClass: 'border-lime-500/40',
  },
  minions: {
    collection: 'minions',
    label: 'Minions',
    singular: 'Minion',
    chipClass:
      'border-rose-400/40 bg-rose-500/10 text-rose-200 hover:bg-rose-500/25 hover:border-rose-300',
    badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    cardAccentClass: 'border-rose-500/40',
  },
  universes: {
    collection: 'universes',
    label: 'Universes',
    singular: 'Universe',
    chipClass:
      'border-indigo-400/40 bg-indigo-500/10 text-indigo-200 hover:bg-indigo-500/25 hover:border-indigo-300',
    badgeClass: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
    cardAccentClass: 'border-indigo-500/40',
  },
  talents: {
    collection: 'talents',
    label: 'Talents',
    singular: 'Talent',
    chipClass:
      'border-violet-400/40 bg-violet-500/10 text-violet-200 hover:bg-violet-500/25 hover:border-violet-300',
    badgeClass: 'bg-violet-500/20 text-violet-300 border-violet-500/40',
    cardAccentClass: 'border-violet-500/40',
  },
};

/** Higher priority wins if two distinct entities ever share the same name. */
const TOKEN_COLLECTION_PRIORITY: Record<EntityCollection, number> = {
  buffs: 9,
  barriers: 8,
  items: 7,
  fields: 6,
  minions: 5,
  skills: 4,
  traits: 3,
  talents: 2.5,
  heroes: 2,
  universes: 1,
};

export function getMinionInnateBuffIds(minion: MinionDef): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of [...(minion.innateBuffIds ?? []), ...(minion.innateBuffId ? [minion.innateBuffId] : [])]) {
    if (id && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

export function resolveEntity(db: GameDatabase, ref: EntityRef): FMThingBase | undefined {
  const list = db[ref.collection] as FMThingBase[] | undefined;
  return list?.find((item) => item.id === ref.id);
}

export function findRefById(
  db: GameDatabase,
  id: string,
  preferredCollections?: EntityCollection[]
): EntityRef | undefined {
  if (!id) return undefined;
  const order = preferredCollections
    ? [
        ...preferredCollections,
        ...ENTITY_COLLECTION_ORDER.filter((c) => !preferredCollections.includes(c)),
      ]
    : ENTITY_COLLECTION_ORDER;
  for (const col of order) {
    const list = (db[col] ?? []) as FMThingBase[];
    if (list.some((item) => item.id === id)) {
      return { collection: col, id };
    }
  }
  return undefined;
}

export function getEntitySubtitle(
  entity: FMThingBase,
  collection: EntityCollection,
  db: GameDatabase
): string {
  switch (collection) {
    case 'heroes': {
      const h = entity as HeroDef;
      const universe = db.universes.find((u) => u.id === h.universeId)?.name ?? 'Original';
      return `${universe} · HP ${h.stats.maximumLife} · SPD ${h.stats.speed}`;
    }
    case 'skills': {
      const s = entity as SkillDef;
      const dec = s.decisionBounds > 0 ? ` · ${s.decisionBounds} decisions` : '';
      return `Skill · ${s.actions.length} action${s.actions.length === 1 ? '' : 's'}${dec}`;
    }
    case 'traits': {
      const t = entity as TraitDef;
      const trigCount = t.triggers?.length ?? 0;
      return `Trait · ${t.actions.length} start action${t.actions.length === 1 ? '' : 's'}${
        trigCount > 0 ? ` · ${trigCount} trigger${trigCount === 1 ? '' : 's'}` : ''
      }`;
    }
    case 'buffs':
    case 'barriers':
    case 'items':
    case 'fields': {
      const el = entity as ElementDef;
      if (collection === 'items') {
        const eq = el.itemConfig?.equippable !== false ? el.itemConfig?.slotType ?? 'Gear' : 'Conjured';
        const cost = el.itemConfig?.equippable !== false ? `${Math.max(1, el.itemConfig?.slotCost ?? 1)} slot` : 'In-Battle';
        const uses =
          el.itemConfig?.usesPerBattle && el.itemConfig.usesPerBattle > 0
            ? `${el.itemConfig.usesPerBattle}x/Battle`
            : 'Passive';
        return `Item · ${eq} (${cost}) · ${uses}`;
      }
      const dur = el.permanent ? 'Permanent' : `${el.duration} turn${el.duration === 1 ? '' : 's'}`;
      const stack = el.stackable ? 'Stackable' : 'Non-stacking';
      return `${el.category} · ${dur} · ${stack}`;
    }
    case 'minions': {
      const m = entity as MinionDef;
      return `Minion · HP ${m.stats.maximumLife} · SPD ${m.stats.speed}`;
    }
    case 'universes':
      return 'Universe Setting';
    case 'talents': {
      const tal = entity as TalentDef;
      const baseRarity = TALENT_RARITY_META[tal.tier ?? 'common']?.label ?? 'Common';
      const maxRLabel = formatTalentMaxRank(tal);
      const ids = getTalentHeroIds(tal);
      const scope = isTalentUniversal(tal)
        ? 'Universal'
        : ids.length > 0
        ? ids.map((id) => db.heroes.find((h) => h.id === id)?.name ?? id).join(', ')
        : tal.requiredTags && tal.requiredTags.length > 0
        ? `Tags: ${tal.requiredTags.join(', ')}`
        : 'Hero-Bound';
      return tal.isInfinity
        ? `∞ Infinity Talent · ${scope}`
        : `${baseRarity} Talent · ${scope} · ${maxRLabel} Rank${maxRLabel === '1' ? '' : 's'}`;
    }
  }
}

function effectTypeToCollection(type: EffectDefinition['type']): EntityCollection | undefined {
  switch (type) {
    case 'Buff':
      return 'buffs';
    case 'Barrier':
      return 'barriers';
    case 'Item':
      return 'items';
    case 'Field':
      return 'fields';
    case 'Minion':
      return 'minions';
    default:
      return undefined;
  }
}

/** Collect all unique EntityRefs referenced by a given entity (links, kit slots, effects, triggers). */
export function collectEntityReferences(
  entity: FMThingBase,
  collection: EntityCollection,
  db: GameDatabase
): EntityRef[] {
  const seen = new Set<string>([`${collection}:${entity.id}`]);
  const out: EntityRef[] = [];

  const pushRef = (ref: EntityRef | undefined) => {
    if (!ref || !ref.id) return;
    const key = `${ref.collection}:${ref.id}`;
    if (seen.has(key)) return;
    if (!resolveEntity(db, ref)) return;
    seen.add(key);
    out.push(ref);
  };

  const scanFormula = (formula?: ValueFormula) => {
    if (formula && formula.mode === 'scaled' && formula.refEntityId) {
      pushRef(findRefById(db, formula.refEntityId, ['buffs', 'barriers', 'items', 'fields']));
    }
  };

  const scanEffects = (effects?: EffectDefinition[]) => {
    if (!effects) return;
    for (const eff of effects) {
      const mapped = effectTypeToCollection(eff.type);
      if (eff.entityId) {
        pushRef(
          findRefById(
            db,
            eff.entityId,
            mapped ? [mapped] : ['buffs', 'barriers', 'items', 'fields', 'minions']
          )
        );
      }
      if (eff.targetFilterDefId) {
        pushRef(findRefById(db, eff.targetFilterDefId, ['minions', 'heroes']));
      }
      if (eff.casterFilterDefId) {
        pushRef(findRefById(db, eff.casterFilterDefId, ['minions', 'heroes']));
      }
    }
  };

  const scanTriggers = (triggers?: TriggerRule[]) => {
    if (!triggers) return;
    for (const rule of triggers) {
      for (const cond of rule.conditions) {
        if (cond.refEntityId) {
          pushRef(
            findRefById(db, cond.refEntityId, ['buffs', 'barriers', 'items', 'fields', 'minions'])
          );
        }
      }
      for (const react of rule.reactions) {
        if (react.kind === 'dispatchEffect') {
          scanEffects([react.effect]);
          scanFormula(react.intensityFormula);
        } else if (react.kind === 'modifyEventIntensity' || react.kind === 'setCharges') {
          scanFormula(react.formula);
        } else if (react.kind === 'generateAction') {
          scanAction(react.action);
        }
      }
    }
  };

  const scanAction = (action?: ActionDefinition) => {
    if (!action) return;
    scanEffects(action.effects);
  };

  if (collection === 'heroes') {
    const h = entity as HeroDef;
    pushRef({ collection: 'universes', id: h.universeId });
    pushRef({ collection: 'traits', id: h.traitId });
    pushRef({ collection: 'skills', id: h.qSkillId });
    pushRef({ collection: 'skills', id: h.wSkillId });
    pushRef({ collection: 'skills', id: h.eSkillId });
    pushRef({ collection: 'skills', id: h.rSkillId });
    for (const talId of h.talentIds ?? []) {
      pushRef({ collection: 'talents', id: talId });
    }
    for (const tal of db.talents ?? []) {
      if (!isTalentUniversal(tal) && isTalentBoundToHero(tal, h)) {
        pushRef({ collection: 'talents', id: tal.id });
      }
    }
    for (const node of h.progression ?? []) {
      for (const talId of node.talentIds ?? []) {
        pushRef({ collection: 'talents', id: talId });
      }
    }
    for (const itemId of h.defaultItemIds ?? []) {
      pushRef({ collection: 'items', id: itemId });
    }
  } else if (collection === 'skills') {
    const s = entity as SkillDef;
    s.actions.forEach(scanAction);
  } else if (collection === 'traits') {
    const t = entity as TraitDef;
    t.actions.forEach(scanAction);
    scanTriggers(t.triggers);
  } else if (
    collection === 'buffs' ||
    collection === 'barriers' ||
    collection === 'items' ||
    collection === 'fields'
  ) {
    const el = entity as ElementDef;
    scanEffects(el.effects);
    scanTriggers(el.triggers);
  } else if (collection === 'minions') {
    const m = entity as MinionDef;
    for (const buffId of getMinionInnateBuffIds(m)) {
      pushRef({ collection: 'buffs', id: buffId });
    }
    scanAction(m.action);
  } else if (collection === 'talents') {
    const tal = entity as TalentDef;
    for (const hId of getTalentHeroIds(tal)) {
      pushRef({ collection: 'heroes', id: hId });
    }
    for (const h of db.heroes) {
      if (isTalentBoundToHero(tal, h)) {
        pushRef({ collection: 'heroes', id: h.id });
      }
    }
    for (const req of tal.requiredTalents ?? []) {
      pushRef({ collection: 'talents', id: req.talentId });
    }
    for (const blkId of tal.blockedTalentIds ?? []) {
      pushRef({ collection: 'talents', id: blkId });
    }
    for (const p of tal.patches) {
      if ('targetSkillId' in p && p.targetSkillId) {
        pushRef({ collection: 'skills', id: p.targetSkillId });
      }
      if ('targetElementId' in p && p.targetElementId) {
        pushRef(findRefById(db, p.targetElementId, ['buffs', 'barriers', 'items', 'fields']));
      }
      if (p.kind === 'addAction') scanAction(p.action);
      if (p.kind === 'addEffect') scanEffects([p.effect]);
      if (p.kind === 'modifyEffect' && p.entityId) {
        pushRef(findRefById(db, p.entityId, ['buffs', 'barriers', 'items', 'fields', 'minions']));
      }
      if (p.kind === 'addTrigger') scanTriggers([p.trigger]);
    }
  }

  for (const link of entity.links ?? []) {
    pushRef(link);
  }

  return out;
}

export interface EntityBacklink {
  ref: EntityRef;
  entity: FMThingBase;
  via: string;
}

/** Find all database entries that directly reference `target`. */
export function collectBacklinks(target: EntityRef, db: GameDatabase): EntityBacklink[] {
  const results: EntityBacklink[] = [];

  for (const col of ENTITY_COLLECTION_ORDER) {
    const list = (db[col] ?? []) as FMThingBase[];
    for (const item of list) {
      if (col === target.collection && item.id === target.id) continue;
      const refs = collectEntityReferences(item, col, db);
      if (!refs.some((r) => r.collection === target.collection && r.id === target.id)) {
        continue;
      }

      let via = 'References';
      if (col === 'heroes') {
        const h = item as HeroDef;
        if (target.collection === 'universes' && h.universeId === target.id) via = 'Universe';
        else if (target.collection === 'traits' && h.traitId === target.id) via = 'Trait';
        else if (target.collection === 'skills' && h.qSkillId === target.id) via = 'Q · Basic';
        else if (target.collection === 'skills' && h.wSkillId === target.id) via = 'W · Signature';
        else if (target.collection === 'skills' && h.eSkillId === target.id) via = 'E · Auxiliary';
        else if (target.collection === 'skills' && h.rSkillId === target.id) via = 'R · Alternative';
        else if (target.collection === 'talents') {
          const progNode = (h.progression ?? []).find((n) => (n.talentIds ?? []).includes(target.id));
          via = progNode
            ? `Progression (${progNode.star}★${progNode.name ? ' ' + progNode.name : ''})`
            : 'Talent Pool';
        }
        else if (target.collection === 'items' && (h.defaultItemIds ?? []).includes(target.id)) {
          via = 'Default Gear';
        }
        else via = 'Linked';
      } else if (col === 'minions' && target.collection === 'buffs' && getMinionInnateBuffIds(item as MinionDef).includes(target.id)) {
        via = 'Innate Buff';
      } else if (col === 'skills' || col === 'traits' || col === 'minions') {
        via = 'Effect / Action';
      } else if (col === 'talents') {
        via = target.collection === 'talents' ? 'Prereq / Choice' : 'Talent Mod';
      } else if (col !== 'universes') {
        via = 'Element / Trigger';
      }

      results.push({ ref: { collection: col, id: item.id }, entity: item, via });
    }
  }

  return results;
}

export type RichTextToken =
  | { kind: 'text'; text: string }
  | { kind: 'entity'; text: string; ref: EntityRef; entity: FMThingBase };

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface TokenizeOptions {
  excludeRef?: EntityRef;
  collections?: EntityCollection[];
  preferredRefs?: EntityRef[];
}

/**
 * Splits a text block into plain text segments and hoverable/clickable entity tokens
 * by matching known entity names (longest-name-first, case-insensitive, alphanumeric boundaries).
 */
export function tokenizeRichText(
  text: string,
  db: GameDatabase,
  options?: TokenizeOptions
): RichTextToken[] {
  if (!text) return [];

  const collections = options?.collections ?? ENTITY_COLLECTION_ORDER;
  const preferredKeys = new Set(
    (options?.preferredRefs ?? []).map((r) => `${r.collection}:${r.id}`)
  );

  interface Candidate {
    name: string;
    lower: string;
    score: number;
    ref: EntityRef;
    entity: FMThingBase;
  }

  const byLowerName = new Map<string, Candidate>();

  for (const col of collections) {
    const list = (db[col] ?? []) as FMThingBase[];
    for (const item of list) {
      if (
        options?.excludeRef &&
        options.excludeRef.collection === col &&
        options.excludeRef.id === item.id
      ) {
        continue;
      }
      const trimmed = item.name?.trim();
      if (!trimmed || trimmed.length < 2) continue;

      const lower = trimmed.toLowerCase();
      const key = `${col}:${item.id}`;
      const score =
        (preferredKeys.has(key) ? 1000 : 0) + (TOKEN_COLLECTION_PRIORITY[col] ?? 0);

      const existing = byLowerName.get(lower);
      if (!existing || score > existing.score) {
        byLowerName.set(lower, {
          name: trimmed,
          lower,
          score,
          ref: { collection: col, id: item.id },
          entity: item,
        });
      }
    }
  }

  if (byLowerName.size === 0) {
    return [{ kind: 'text', text }];
  }

  const sortedCandidates = Array.from(byLowerName.values()).sort(
    (a, b) => b.name.length - a.name.length || b.score - a.score
  );

  const pattern = new RegExp(
    `(?<![A-Za-z0-9])(${sortedCandidates.map((c) => escapeRegExp(c.name)).join('|')})(?![A-Za-z0-9])`,
    'gi'
  );

  const tokens: RichTextToken[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    const start = match.index;
    const matchedText = match[0];
    if (start > cursor) {
      tokens.push({ kind: 'text', text: text.slice(cursor, start) });
    }
    const candidate = byLowerName.get(matchedText.toLowerCase());
    if (candidate) {
      tokens.push({
        kind: 'entity',
        text: matchedText,
        ref: candidate.ref,
        entity: candidate.entity,
      });
    } else {
      tokens.push({ kind: 'text', text: matchedText });
    }
    cursor = start + matchedText.length;
  }

  if (cursor < text.length) {
    tokens.push({ kind: 'text', text: text.slice(cursor) });
  }

  return tokens;
}
