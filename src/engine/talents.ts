import {
  TALENT_RARITY_LADDER,
  type ActionDefinition,
  type BattleState,
  type EffectDefinition,
  type ElementCategory,
  type ElementDef,
  type GameDatabase,
  type HeroDef,
  type HeroTalentAllocation,
  type SkillDecisionConfig,
  type SkillDef,
  type TalentDef,
  type TalentEffectFilter,
  type TalentPatch,
  type TalentSkillSlot,
  type TalentSlotRequirement,
  type TalentTier,
  type TraitDef,
  type TriggerCondition,
  type TriggerReaction,
  type TriggerRule,
  type ValueFormula,
} from '../types/game';
import { type BalanceReport, evaluateHeroBalance } from './balance';
import { getBalanceConfig } from './balanceConfig';
import { getEffectiveDecisionConfig } from './decisions';
import { describeActionFluid, describeEffect, describeTriggerRule } from './describe';
import { getHeroMaxItemSlots } from './items';
import { expandForce } from './taxonomy';
import {
  evaluateExpression,
  evaluateExpressionFloat,
  validateExpression,
} from './formulaExpr';

const DUMMY_RANK_STATE: BattleState = {
  seed: 0,
  rngState: 0,
  turn: 1,
  nextSeq: 0,
  winner: null,
  world: { speed: 100, momentum: 0, threshold: 1000 },
  characters: {},
  livingIds: [],
  deadIds: [],
  activeFields: [],
  stats: {},
  log: [],
};

const PURE_RANK_TOKENS = new Set([
  'rank',
  'talent.rank',
  'min',
  'max',
  'floor',
  'ceil',
  'round',
  'abs',
  'clamp',
  'if',
]);

export function isPureRankExpression(expr: string): boolean {
  const trimmed = expr.trim();
  if (!trimmed) return false;
  if (/['"]/.test(trimmed)) return false;
  if (!validateExpression(trimmed).valid) return false;
  const idents = trimmed.match(/[a-zA-Z_][a-zA-Z0-9_.]*/g) ?? [];
  return idents.every((tok) => PURE_RANK_TOKENS.has(tok.toLowerCase()));
}

export function evaluateRankExpr(expr: string, rank: number): number {
  if (!expr.trim()) return 0;
  return evaluateExpression(expr, {
    state: DUMMY_RANK_STATE,
    triggerIntensity: 0,
    rank,
  });
}

export function evaluateRankFloatExpr(expr: string, rank: number): number {
  if (!expr.trim()) return 0;
  return evaluateExpressionFloat(expr, {
    state: DUMMY_RANK_STATE,
    triggerIntensity: 0,
    rank,
  });
}

function substituteRankInExpr(expr: string, rank: number): string {
  // Replace whole-word rank / talent.rank outside quoted string literals
  return expr.replace(/('[^']*'|"[^"]*")|\b(talent\.rank|rank)\b/gi, (_full, quoted) => {
    if (quoted) return quoted;
    return String(rank);
  });
}

export function bakeRankIntoFormula(
  formula: ValueFormula | undefined,
  rank: number
): ValueFormula | undefined {
  if (!formula) return undefined;
  const cloned = structuredClone(formula);
  if (cloned.mode !== 'expr') return cloned;
  if (isPureRankExpression(cloned.expression)) {
    return { mode: 'flat', value: evaluateRankExpr(cloned.expression, rank) };
  }
  return {
    mode: 'expr',
    expression: substituteRankInExpr(cloned.expression, rank),
  };
}

export function bakeRankIntoEffect(fx: EffectDefinition, rank: number): EffectDefinition {
  const next = structuredClone(fx);
  if (next.intensityFormula) {
    const baked = bakeRankIntoFormula(next.intensityFormula, rank);
    if (baked?.mode === 'flat') {
      next.intensity = baked.value;
      delete next.intensityFormula;
    } else if (baked) {
      next.intensityFormula = baked;
    }
  }
  if (next.durationFormula) {
    const baked = bakeRankIntoFormula(next.durationFormula, rank);
    if (baked?.mode === 'flat') {
      next.durationInTurns = Math.max(0, baked.value);
      delete next.durationFormula;
    } else if (baked) {
      next.durationFormula = baked;
    }
  }
  if (next.priorityFormula) {
    const baked = bakeRankIntoFormula(next.priorityFormula, rank);
    if (baked?.mode === 'flat') {
      next.priority = baked.value;
      delete next.priorityFormula;
    } else if (baked) {
      next.priorityFormula = baked;
    }
  }
  if (next.repeatFormula) {
    const baked = bakeRankIntoFormula(next.repeatFormula, rank);
    if (baked) next.repeatFormula = baked;
  }
  if (next.persistentCapFormula) {
    const baked = bakeRankIntoFormula(next.persistentCapFormula, rank);
    if (baked?.mode === 'flat') {
      next.persistentCap = Math.max(0, baked.value);
      delete next.persistentCapFormula;
    } else if (baked) {
      next.persistentCapFormula = baked;
    }
  }
  if (next.condition) {
    next.condition = bakeRankIntoCondition(next.condition, rank);
  }
  return next;
}

export function bakeRankIntoAction(act: ActionDefinition, rank: number): ActionDefinition {
  const next = structuredClone(act);
  if (next.castTimeFormula) {
    const baked = bakeRankIntoFormula(next.castTimeFormula, rank);
    if (baked?.mode === 'flat') {
      next.castTime = Math.max(0, baked.value);
      delete next.castTimeFormula;
    } else if (baked) {
      next.castTimeFormula = baked;
    }
  }
  if (next.priorityFormula) {
    const baked = bakeRankIntoFormula(next.priorityFormula, rank);
    if (baked?.mode === 'flat') {
      next.priority = baked.value;
      delete next.priorityFormula;
    } else if (baked) {
      next.priorityFormula = baked;
    }
  }
  next.effects = next.effects.map((e) => bakeRankIntoEffect(e, rank));
  return next;
}

function bakeRankIntoCondition(cond: TriggerCondition, rank: number): TriggerCondition {
  const next = structuredClone(cond);
  if (next.mode === 'expr') {
    if (next.leftExpr) {
      next.leftExpr = isPureRankExpression(next.leftExpr)
        ? String(evaluateRankExpr(next.leftExpr, rank))
        : substituteRankInExpr(next.leftExpr, rank);
    }
    if (next.rightExpr) {
      next.rightExpr = isPureRankExpression(next.rightExpr)
        ? String(evaluateRankExpr(next.rightExpr, rank))
        : substituteRankInExpr(next.rightExpr, rank);
    }
  }
  return next;
}

function bakeRankIntoReaction(react: TriggerReaction, rank: number): TriggerReaction {
  const next = structuredClone(react);
  switch (next.kind) {
    case 'dispatchEffect':
      next.effect = bakeRankIntoEffect(next.effect, rank);
      if (next.intensityFormula) next.intensityFormula = bakeRankIntoFormula(next.intensityFormula, rank);
      if (next.dynamicBindings?.priorityFormula) {
        next.dynamicBindings.priorityFormula = bakeRankIntoFormula(next.dynamicBindings.priorityFormula, rank);
      }
      if (next.dynamicBindings?.accuracyFormula) {
        next.dynamicBindings.accuracyFormula = bakeRankIntoFormula(next.dynamicBindings.accuracyFormula, rank);
      }
      if (next.dynamicBindings?.durationFormula) {
        next.dynamicBindings.durationFormula = bakeRankIntoFormula(next.dynamicBindings.durationFormula, rank);
      }
      break;
    case 'mutateTriggering':
    case 'cloneTriggering':
      if (next.patch.intensityFormula) {
        next.patch.intensityFormula = bakeRankIntoFormula(next.patch.intensityFormula, rank);
      }
      break;
    case 'modifyEventIntensity':
    case 'setCharges':
      next.formula = bakeRankIntoFormula(next.formula, rank) ?? next.formula;
      break;
    case 'setVar':
      if (next.formula) next.formula = bakeRankIntoFormula(next.formula, rank);
      break;
    case 'advanceQuest':
      next.rewardEffect = bakeRankIntoEffect(next.rewardEffect, rank);
      if (next.amountFormula) next.amountFormula = bakeRankIntoFormula(next.amountFormula, rank);
      break;
    case 'generateAction':
      next.action = bakeRankIntoAction(next.action, rank);
      break;
  }
  return next;
}

export function bakeRankIntoTrigger(rule: TriggerRule, rank: number): TriggerRule {
  return {
    ...structuredClone(rule),
    conditions: rule.conditions.map((c) => bakeRankIntoCondition(c, rank)),
    reactions: rule.reactions.map((r) => bakeRankIntoReaction(r, rank)),
  };
}

export const TALENT_RARITY_META: Record<
  TalentTier,
  { label: string; badgeClass: string; borderClass: string }
> = {
  common: {
    label: 'Common',
    badgeClass: 'bg-slate-600/30 text-slate-200 border-slate-500/50',
    borderClass: 'border-slate-500/50',
  },
  uncommon: {
    label: 'Uncommon',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50',
    borderClass: 'border-emerald-500/50',
  },
  rare: {
    label: 'Rare',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/50',
    borderClass: 'border-sky-500/50',
  },
  epic: {
    label: 'Epic',
    badgeClass: 'bg-violet-500/20 text-violet-300 border-violet-500/50',
    borderClass: 'border-violet-500/50',
  },
  legendary: {
    label: 'Legendary',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/50',
    borderClass: 'border-amber-500/50',
  },
};

export function getMaxRankForRarity(baseRarity: TalentTier = 'common'): number {
  const idx = TALENT_RARITY_LADDER.indexOf(baseRarity);
  if (idx < 0) return TALENT_RARITY_LADDER.length;
  return TALENT_RARITY_LADDER.length - idx;
}

export function getInfinityStackGainForRarity(rarity: TalentTier): number {
  const idx = TALENT_RARITY_LADDER.indexOf(rarity);
  return idx >= 0 ? idx + 1 : 1;
}

export function getTalentMaxRank(
  talent: Pick<TalentDef, 'tier' | 'maxRank' | 'isInfinity'>
): number {
  if (talent.isInfinity) return Number.POSITIVE_INFINITY;
  if (talent.tier) return getMaxRankForRarity(talent.tier);
  return Math.max(1, talent.maxRank || 1);
}

export function getTalentPreviewRanks(
  talent: Pick<TalentDef, 'tier' | 'maxRank' | 'isInfinity'>
): number[] {
  if (talent.isInfinity) return [1, 2, 3, 4, 5];
  const maxR = getTalentMaxRank(talent);
  return Array.from({ length: maxR }, (_, i) => i + 1);
}

export function formatTalentMaxRank(
  talent: Pick<TalentDef, 'tier' | 'maxRank' | 'isInfinity'>
): string {
  if (talent.isInfinity) return '∞';
  return String(getTalentMaxRank(talent));
}

export function getEffectiveRarityAtRank(
  baseRarity: TalentTier = 'common',
  rank = 1
): TalentTier {
  const baseIdx = Math.max(0, TALENT_RARITY_LADDER.indexOf(baseRarity));
  const effIdx = Math.min(
    TALENT_RARITY_LADDER.length - 1,
    baseIdx + Math.max(1, rank) - 1
  );
  return TALENT_RARITY_LADDER[effIdx];
}

export function getTalentInitialCost(baseRarity: TalentTier = 'common'): number {
  const idx = TALENT_RARITY_LADDER.indexOf(baseRarity);
  return idx >= 0 ? idx + 1 : 1;
}

export function getTalentRankCost(
  talent: Pick<TalentDef, 'tier' | 'isInfinity'>,
  rank: number
): number {
  if (rank <= 0) return 0;
  if (talent.isInfinity) return Math.round(rank);
  return getTalentInitialCost(talent.tier ?? 'common') + (Math.round(rank) - 1);
}

export function getTalentNextRankCost(
  talent: Pick<TalentDef, 'tier' | 'isInfinity'>,
  currentRank: number
): number {
  if (talent.isInfinity) return 1;
  if (currentRank <= 0) return getTalentInitialCost(talent.tier ?? 'common');
  return 1;
}

export function getAllocationsPointCost(
  allocations: HeroTalentAllocation[],
  db: GameDatabase
): number {
  const allTalents = db.talents ?? [];
  let total = 0;
  for (const a of allocations) {
    if (a.rank <= 0) continue;
    const tDef = allTalents.find((t) => t.id === a.talentId);
    total += tDef ? getTalentRankCost(tDef, a.rank) : Math.round(a.rank);
  }
  return total;
}

export function getTalentHeroIds(talent: TalentDef): string[] {
  const set = new Set<string>();
  for (const id of talent.heroIds ?? []) {
    if (id) set.add(id);
  }
  if (talent.heroId) set.add(talent.heroId);
  return Array.from(set);
}

export function isTalentUniversal(talent: TalentDef): boolean {
  if (talent.isUniversal === true) return true;
  if (talent.isUniversal === false) return false;
  return getTalentHeroIds(talent).length === 0 && (talent.requiredTags?.length ?? 0) === 0;
}

export function isTalentBoundToHero(talent: TalentDef, hero: HeroDef): boolean {
  if (hero.talentIds?.includes(talent.id)) return true;
  if (getTalentHeroIds(talent).includes(hero.id)) return true;
  if (talent.requiredTags && talent.requiredTags.length > 0 && hero.tags && hero.tags.length > 0) {
    return talent.requiredTags.some((reqTag) =>
      hero.tags!.some((ht) => ht.trim().toLowerCase() === reqTag.trim().toLowerCase())
    );
  }
  return false;
}

export const TALENT_SLOT_LABELS: Record<TalentSkillSlot, string> = {
  Q: 'Basic Skill (Q)',
  W: 'Signature Skill (W)',
  E: 'Auxiliary Skill (E)',
  R: 'Alternative Skill (R)',
  ALL_SKILLS: 'All Skills (Q/W/E/R)',
  TRAIT: 'Trait',
};

export const TALENT_EFFECT_FILTER_LABELS: Record<TalentEffectFilter, string> = {
  all: 'All Effects',
  damage: 'Damage Only',
  heal: 'Heal Only',
  element: 'Elements (Buff / Barrier / Field / Item)',
  timed: 'Non-Permanent Timed Effects',
};

function getActionsForHeroSlot(
  hero: HeroDef,
  slot: TalentSkillSlot,
  db: GameDatabase
): ActionDefinition[] {
  if (slot === 'TRAIT') {
    return db.traits.find((t) => t.id === hero.traitId)?.actions ?? [];
  }
  const skillIds: string[] = [];
  if (slot === 'Q') skillIds.push(hero.qSkillId);
  else if (slot === 'W') skillIds.push(hero.wSkillId);
  else if (slot === 'E') skillIds.push(hero.eSkillId);
  else if (slot === 'R') skillIds.push(hero.rSkillId);
  else if (slot === 'ALL_SKILLS') {
    skillIds.push(hero.qSkillId, hero.wSkillId, hero.eSkillId, hero.rSkillId);
  }
  const out: ActionDefinition[] = [];
  const seen = new Set<string>();
  for (const sid of skillIds) {
    if (!sid || seen.has(sid)) continue;
    seen.add(sid);
    const sk = db.skills.find((s) => s.id === sid);
    if (sk) out.push(...sk.actions);
  }
  return out;
}

function isEffectTimed(fx: EffectDefinition, db: GameDatabase): boolean {
  if ((fx.durationInTurns ?? 0) > 0 || Boolean(fx.durationFormula)) return true;
  if (fx.entityId && (fx.type === 'Buff' || fx.type === 'Barrier' || fx.type === 'Field' || fx.type === 'Item')) {
    const found = findAnyElementInDb(db, fx.entityId);
    if (found && !found.element.permanent && found.element.duration > 0) {
      return true;
    }
  }
  return false;
}

function effectMatchesFilter(
  fx: EffectDefinition,
  filter: TalentEffectFilter = 'all',
  db: GameDatabase
): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'damage':
      return fx.type === 'Damage';
    case 'heal':
      return fx.type === 'Heal';
    case 'element':
      return fx.type === 'Buff' || fx.type === 'Barrier' || fx.type === 'Field' || fx.type === 'Item';
    case 'timed':
      return isEffectTimed(fx, db);
  }
}

export function heroSatisfiesSlotRequirement(
  hero: HeroDef,
  req: TalentSlotRequirement,
  db: GameDatabase
): boolean {
  const actions = getActionsForHeroSlot(hero, req.slot, db);
  if (actions.length === 0) return false;
  if (req.requiresActionClass && !actions.some((a) => a.actionClass === req.requiresActionClass)) {
    return false;
  }
  const effects = actions.flatMap((a) => a.effects);
  if (req.requiresDamage && !effects.some((fx) => fx.type === 'Damage')) {
    return false;
  }
  if (req.requiresHeal && !effects.some((fx) => fx.type === 'Heal')) {
    return false;
  }
  if (req.requiresNonPermanentDuration && !effects.some((fx) => isEffectTimed(fx, db))) {
    return false;
  }
  if (
    req.requiresCastTime &&
    !actions.some(
      (a) =>
        Boolean(a.castTimeFormula) ||
        (typeof a.castTime === 'number' ? a.castTime > 0 : (a.priority ?? 100) < 500)
    )
  ) {
    return false;
  }
  return true;
}

export interface HeroProgressionContext {
  stars: number;
  selectedNodeIds: string[];
}

export function heroSatisfiesTalentRequirements(
  talent: TalentDef,
  hero: HeroDef,
  db: GameDatabase,
  progression?: HeroProgressionContext
): boolean {
  if (progression) {
    if (talent.requiredMinStar && talent.requiredMinStar > 0 && progression.stars < talent.requiredMinStar) {
      return false;
    }
    if (
      talent.requiredProgressionNodeId &&
      !progression.selectedNodeIds.includes(talent.requiredProgressionNodeId)
    ) {
      return false;
    }
  }
  const reqs = talent.slotRequirements;
  if (!reqs || reqs.length === 0) return true;
  return reqs.every((req) => heroSatisfiesSlotRequirement(hero, req, db));
}

export function getEligibleTalentsForHero(
  heroId: string,
  db: GameDatabase,
  progression?: HeroProgressionContext
): TalentDef[] {
  const hero = db.heroes.find((h) => h.id === heroId);
  const all = db.talents ?? [];
  const eligible = all.filter((t) => {
    const scopeOk = (hero ? isTalentBoundToHero(t, hero) : false) || isTalentUniversal(t);
    if (!scopeOk) return false;
    return hero ? heroSatisfiesTalentRequirements(t, hero, db, progression) : true;
  });
  return eligible.sort((a, b) => {
    const aBound = hero && isTalentBoundToHero(a, hero) ? 0 : 1;
    const bBound = hero && isTalentBoundToHero(b, hero) ? 0 : 1;
    if (aBound !== bBound) return aBound - bBound;
    return a.name.localeCompare(b.name);
  });
}

function areTalentsMutuallyBlocked(a: TalentDef, b: TalentDef): boolean {
  return Boolean(
    a.blockedTalentIds?.includes(b.id) || b.blockedTalentIds?.includes(a.id)
  );
}

export interface TalentAvailability {
  currentRank: number;
  maxRank: number;
  nextRankCost: number;
  spentPoints: number;
  lockedByPrereqs: Array<{
    talentId: string;
    talentName: string;
    requiredRank: number;
    currentRank: number;
  }>;
  blockedBy: Array<{ talentId: string; talentName: string }>;
  canIncrease: boolean;
  canDecrease: boolean;
  dependentTalents: Array<{ talentId: string; talentName: string }>;
}

export function evaluateTalentAvailability(
  talent: TalentDef,
  currentAllocations: HeroTalentAllocation[],
  budget: number,
  db: GameDatabase
): TalentAvailability {
  const allTalents = db.talents ?? [];
  const rankMap = new Map<string, number>();
  for (const a of currentAllocations) {
    if (a.rank > 0) {
      rankMap.set(a.talentId, a.rank);
    }
  }
  const spent = getAllocationsPointCost(currentAllocations, db);

  const currentRank = rankMap.get(talent.id) ?? 0;
  const maxRank = getTalentMaxRank(talent);
  const nextRankCost = currentRank < maxRank ? getTalentNextRankCost(talent, currentRank) : 0;

  const lockedByPrereqs: TalentAvailability['lockedByPrereqs'] = [];
  for (const req of talent.requiredTalents ?? []) {
    const need = Math.max(1, req.minRank ?? 1);
    const have = rankMap.get(req.talentId) ?? 0;
    if (have < need) {
      const refTal = allTalents.find((t) => t.id === req.talentId);
      lockedByPrereqs.push({
        talentId: req.talentId,
        talentName: refTal?.name ?? req.talentId,
        requiredRank: need,
        currentRank: have,
      });
    }
  }

  const blockedBy: TalentAvailability['blockedBy'] = [];
  for (const [otherId, otherRank] of rankMap.entries()) {
    if (otherRank <= 0 || otherId === talent.id) continue;
    const otherTal = allTalents.find((t) => t.id === otherId);
    if (otherTal && areTalentsMutuallyBlocked(talent, otherTal)) {
      blockedBy.push({ talentId: otherTal.id, talentName: otherTal.name });
    }
  }

  const dependentTalents: TalentAvailability['dependentTalents'] = [];
  if (currentRank > 0) {
    for (const [otherId, otherRank] of rankMap.entries()) {
      if (otherRank <= 0 || otherId === talent.id) continue;
      const otherTal = allTalents.find((t) => t.id === otherId);
      if (!otherTal) continue;
      const req = otherTal.requiredTalents?.find((r) => r.talentId === talent.id);
      if (req && currentRank - 1 < Math.max(1, req.minRank ?? 1)) {
        dependentTalents.push({ talentId: otherTal.id, talentName: otherTal.name });
      }
    }
  }

  const canIncrease =
    currentRank < maxRank &&
    spent + nextRankCost <= budget &&
    lockedByPrereqs.length === 0 &&
    blockedBy.length === 0;
  const canDecrease = currentRank > 0;

  return {
    currentRank,
    maxRank,
    nextRankCost,
    spentPoints: spent,
    lockedByPrereqs,
    blockedBy,
    canIncrease,
    canDecrease,
    dependentTalents,
  };
}

export function pruneInvalidTalentAllocations(
  allocations: HeroTalentAllocation[],
  budget: number,
  db: GameDatabase
): HeroTalentAllocation[] {
  if (budget <= 0 || allocations.length === 0) return [];
  const allTalents = db.talents ?? [];

  // Deduplicate and clamp maxRank & rarity-weighted budget
  const ordered: HeroTalentAllocation[] = [];
  const seen = new Set<string>();
  let remainingBudget = budget;

  for (const a of allocations) {
    if (a.rank <= 0 || seen.has(a.talentId)) continue;
    const tDef = allTalents.find((t) => t.id === a.talentId);
    if (!tDef) continue;
    seen.add(a.talentId);
    const maxR = getTalentMaxRank(tDef);
    const initCost = getTalentInitialCost(tDef.tier ?? 'common');
    if (Number.isFinite(remainingBudget) && remainingBudget < initCost) continue;
    const maxAffordable = Number.isFinite(remainingBudget)
      ? 1 + (remainingBudget - initCost)
      : maxR;
    const take = Math.min(Math.round(a.rank), maxR, maxAffordable);
    if (take <= 0) continue;
    ordered.push({ talentId: a.talentId, rank: take });
    if (Number.isFinite(remainingBudget)) {
      remainingBudget -= getTalentRankCost(tDef, take);
    }
  }

  // Iteratively enforce symmetric mutual exclusion and prerequisites (bounded pass loop prevents cycles)
  let current = ordered;
  for (let pass = 0; pass <= ordered.length + 2; pass++) {
    let changed = false;
    const rankMap = new Map(current.map((a) => [a.talentId, a.rank]));
    const next: HeroTalentAllocation[] = [];
    const keptTalents: TalentDef[] = [];

    for (const a of current) {
      const tDef = allTalents.find((t) => t.id === a.talentId);
      if (!tDef) {
        changed = true;
        continue;
      }
      const blocked = keptTalents.some((kept) => areTalentsMutuallyBlocked(tDef, kept));
      if (blocked) {
        changed = true;
        continue;
      }
      const prereqsOk = (tDef.requiredTalents ?? []).every(
        (req) => (rankMap.get(req.talentId) ?? 0) >= Math.max(1, req.minRank ?? 1)
      );
      if (!prereqsOk) {
        changed = true;
        continue;
      }
      next.push(a);
      keptTalents.push(tDef);
    }

    current = next;
    if (!changed) break;
  }

  return current;
}

function findAnyElementInDb(
  db: GameDatabase,
  elementId: string
): { element: ElementDef; collection: 'buffs' | 'barriers' | 'items' | 'fields' } | undefined {
  const b = db.buffs.find((x) => x.id === elementId);
  if (b) return { element: b, collection: 'buffs' };
  const br = db.barriers.find((x) => x.id === elementId);
  if (br) return { element: br, collection: 'barriers' };
  const it = db.items.find((x) => x.id === elementId);
  if (it) return { element: it, collection: 'items' };
  const fl = db.fields.find((x) => x.id === elementId);
  if (fl) return { element: fl, collection: 'fields' };
  return undefined;
}

function replaceQuotedIdInExpr(expr: string | undefined, oldId: string, newId: string): string | undefined {
  if (!expr || !expr.includes(oldId)) return expr;
  const escaped = oldId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return expr.replace(new RegExp(`(['"])${escaped}\\1`, 'g'), (_m, q) => `${q}${newId}${q}`);
}

function rewriteElementIdsInFormula(
  formula: ValueFormula | undefined,
  idMap: Map<string, string>
): void {
  if (!formula) return;
  if (formula.mode === 'scaled' && formula.refEntityId && idMap.has(formula.refEntityId)) {
    formula.refEntityId = idMap.get(formula.refEntityId);
  } else if (formula.mode === 'expr') {
    for (const [oldId, newId] of idMap.entries()) {
      formula.expression = replaceQuotedIdInExpr(formula.expression, oldId, newId) ?? formula.expression;
    }
  }
}

function rewriteElementIdsInEffect(fx: EffectDefinition, idMap: Map<string, string>): void {
  if (fx.entityId && idMap.has(fx.entityId)) {
    fx.entityId = idMap.get(fx.entityId);
  }
  rewriteElementIdsInFormula(fx.intensityFormula, idMap);
  rewriteElementIdsInFormula(fx.durationFormula, idMap);
  rewriteElementIdsInFormula(fx.priorityFormula, idMap);
  rewriteElementIdsInFormula(fx.repeatFormula, idMap);
}

function rewriteElementIdsInAction(act: ActionDefinition, idMap: Map<string, string>): void {
  rewriteElementIdsInFormula(act.castTimeFormula, idMap);
  rewriteElementIdsInFormula(act.priorityFormula, idMap);
  for (const fx of act.effects) rewriteElementIdsInEffect(fx, idMap);
}

function rewriteElementIdsInTrigger(rule: TriggerRule, idMap: Map<string, string>): void {
  for (const cond of rule.conditions) {
    if (cond.refEntityId && idMap.has(cond.refEntityId)) {
      cond.refEntityId = idMap.get(cond.refEntityId);
    }
    if (typeof cond.value === 'string' && idMap.has(cond.value)) {
      cond.value = idMap.get(cond.value)!;
    }
    if (cond.mode === 'expr') {
      for (const [oldId, newId] of idMap.entries()) {
        cond.leftExpr = replaceQuotedIdInExpr(cond.leftExpr, oldId, newId);
        cond.rightExpr = replaceQuotedIdInExpr(cond.rightExpr, oldId, newId);
      }
    }
  }
  for (const r of rule.reactions) {
    if (r.kind === 'dispatchEffect') {
      rewriteElementIdsInEffect(r.effect, idMap);
      rewriteElementIdsInFormula(r.intensityFormula, idMap);
      rewriteElementIdsInFormula(r.dynamicBindings?.priorityFormula, idMap);
      rewriteElementIdsInFormula(r.dynamicBindings?.accuracyFormula, idMap);
      rewriteElementIdsInFormula(r.dynamicBindings?.durationFormula, idMap);
    } else if (r.kind === 'generateAction') {
      rewriteElementIdsInAction(r.action, idMap);
    } else if (r.kind === 'mutateTriggering' || r.kind === 'cloneTriggering') {
      if (r.patch.entityId && idMap.has(r.patch.entityId)) {
        r.patch.entityId = idMap.get(r.patch.entityId);
      }
      rewriteElementIdsInFormula(r.patch.intensityFormula, idMap);
    } else if (r.kind === 'modifyEventIntensity' || r.kind === 'setCharges') {
      rewriteElementIdsInFormula(r.formula, idMap);
    } else if (r.kind === 'setVar') {
      rewriteElementIdsInFormula(r.formula, idMap);
    } else if (r.kind === 'advanceQuest') {
      rewriteElementIdsInEffect(r.rewardEffect, idMap);
      rewriteElementIdsInFormula(r.amountFormula, idMap);
    }
  }
}

function addDeltaToFormulaOrNumber(
  curNum: number,
  curFormula: ValueFormula | undefined,
  deltaExpr: string,
  rank: number
): { num: number; formula?: ValueFormula } {
  const isPure = isPureRankExpression(deltaExpr);
  if (!curFormula) {
    if (isPure) {
      return { num: curNum + evaluateRankExpr(deltaExpr, rank) };
    }
    const subDelta = substituteRankInExpr(deltaExpr, rank);
    return {
      num: curNum,
      formula: { mode: 'expr', expression: `${curNum} + (${subDelta})` },
    };
  }
  const bakedCur = bakeRankIntoFormula(curFormula, rank) ?? curFormula;
  const subDelta = isPure
    ? String(evaluateRankExpr(deltaExpr, rank))
    : substituteRankInExpr(deltaExpr, rank);
  if (bakedCur.mode === 'flat') {
    if (isPure) {
      return { num: bakedCur.value + evaluateRankExpr(deltaExpr, rank) };
    }
    return {
      num: bakedCur.value,
      formula: { mode: 'expr', expression: `${bakedCur.value} + (${subDelta})` },
    };
  }
  if (bakedCur.mode === 'expr') {
    return {
      num: curNum,
      formula: { mode: 'expr', expression: `(${bakedCur.expression}) + (${subDelta})` },
    };
  }
  return {
    num: curNum,
    formula: {
      ...bakedCur,
      flatOffset: (bakedCur.flatOffset ?? 0) + evaluateRankExpr(deltaExpr, rank),
    },
  };
}

function multiplyFormulaOrNumber(
  curNum: number,
  curFormula: ValueFormula | undefined,
  multExpr: string,
  rank: number
): { num: number; formula?: ValueFormula } {
  const isPure = isPureRankExpression(multExpr);
  const multVal = isPure ? evaluateRankFloatExpr(multExpr, rank) : 1;
  if (!curFormula) {
    if (isPure) {
      return { num: Math.round(curNum * multVal) };
    }
    const subMult = substituteRankInExpr(multExpr, rank);
    return {
      num: curNum,
      formula: { mode: 'expr', expression: `(${curNum}) * (${subMult})` },
    };
  }
  const bakedCur = bakeRankIntoFormula(curFormula, rank) ?? curFormula;
  const subMult = isPure ? String(multVal) : substituteRankInExpr(multExpr, rank);
  if (bakedCur.mode === 'flat') {
    if (isPure) {
      return { num: Math.round(bakedCur.value * multVal) };
    }
    return {
      num: bakedCur.value,
      formula: { mode: 'expr', expression: `(${bakedCur.value}) * (${subMult})` },
    };
  }
  if (bakedCur.mode === 'expr') {
    return {
      num: curNum,
      formula: { mode: 'expr', expression: `(${bakedCur.expression}) * (${subMult})` },
    };
  }
  return {
    num: curNum,
    formula: {
      ...bakedCur,
      percent: Math.round(bakedCur.percent * multVal),
      flatOffset: Math.round((bakedCur.flatOffset ?? 0) * multVal),
    },
  };
}

function syncDecisionLabelsFromConfig(skill: SkillDef, cfg: SkillDecisionConfig): void {
  skill.decisionConfig = cfg;
  if (cfg.mode === 'choices') {
    const opts = cfg.options ?? [];
    skill.decisionBounds = opts.length;
    skill.decisionLabels = opts.map((o) => o.label);
  } else {
    skill.decisionBounds = 0;
    skill.decisionLabels = [];
  }
}

/**
 * Compiles a hero + all selected ranked talents into isolated copies inside `compiledDb`.
 * Returns the compiled hero ID (or original `hero.id` if no active talents apply).
 */
export function applyTalentPatchesToKit(
  hero: HeroDef,
  compiledDb: GameDatabase,
  allocations: HeroTalentAllocation[],
  slotSuffix: string
): string {
  const validAllocs = pruneInvalidTalentAllocations(
    allocations,
    Number.POSITIVE_INFINITY,
    compiledDb
  );
  if (validAllocs.length === 0) return hero.id;

  const resolvedTalents: Array<{ talent: TalentDef; rank: number }> = [];
  for (const alloc of validAllocs) {
    const tDef = (compiledDb.talents ?? []).find((t) => t.id === alloc.talentId);
    if (!tDef) continue;
    if (!isTalentBoundToHero(tDef, hero) && !isTalentUniversal(tDef)) continue;
    if (!heroSatisfiesTalentRequirements(tDef, hero, compiledDb)) continue;
    const maxR = getTalentMaxRank(tDef);
    const clampedRank = Math.max(1, Math.min(maxR, Math.round(alloc.rank)));
    resolvedTalents.push({ talent: tDef, rank: clampedRank });
  }
  if (resolvedTalents.length === 0) return hero.id;

  // Clone Hero, Trait, and Q/W/E/R Skills with isolated slotSuffix IDs
  const compiledHero: HeroDef = structuredClone(hero);
  compiledHero.id = `${hero.id}${slotSuffix}`;

  const skillIdMap = new Map<string, string>();
  const cloneSkillSlot = (origSkillId: string, slotKey: string): string => {
    if (!origSkillId) return origSkillId;
    if (skillIdMap.has(origSkillId)) return skillIdMap.get(origSkillId)!;
    const orig = compiledDb.skills.find((s) => s.id === origSkillId);
    if (!orig) return origSkillId;
    const cloned = structuredClone(orig);
    cloned.id = `${orig.id}${slotSuffix}_${slotKey}`;
    compiledDb.skills.push(cloned);
    skillIdMap.set(origSkillId, cloned.id);
    return cloned.id;
  };

  compiledHero.qSkillId = cloneSkillSlot(hero.qSkillId, 'q');
  compiledHero.wSkillId = cloneSkillSlot(hero.wSkillId, 'w');
  compiledHero.eSkillId = cloneSkillSlot(hero.eSkillId, 'e');
  compiledHero.rSkillId = cloneSkillSlot(hero.rSkillId, 'r');

  let compiledTrait: TraitDef | undefined;
  const origTrait = compiledDb.traits.find((t) => t.id === hero.traitId);
  if (origTrait) {
    compiledTrait = structuredClone(origTrait);
    compiledTrait.id = `${origTrait.id}${slotSuffix}`;
    compiledDb.traits.push(compiledTrait);
    compiledHero.traitId = compiledTrait.id;
  }

  // Clone any Element explicitly targeted by a talent patch for mirror isolation
  const elementIdMap = new Map<string, string>();
  const clonedElementsByNewId = new Map<string, ElementDef>();
  for (const { talent } of resolvedTalents) {
    for (const p of talent.patches) {
      if ('targetType' in p && p.targetType === 'element' && p.targetElementId) {
        if (!elementIdMap.has(p.targetElementId)) {
          const found = findAnyElementInDb(compiledDb, p.targetElementId);
          if (found) {
            const clonedEl = structuredClone(found.element);
            clonedEl.id = `${found.element.id}${slotSuffix}`;
            compiledDb[found.collection].push(clonedEl);
            elementIdMap.set(p.targetElementId, clonedEl.id);
            clonedElementsByNewId.set(clonedEl.id, clonedEl);
          }
        }
      }
    }
  }

  const compiledSkills: SkillDef[] = [
    compiledHero.qSkillId,
    compiledHero.wSkillId,
    compiledHero.eSkillId,
    compiledHero.rSkillId,
  ]
    .map((sid) => compiledDb.skills.find((s) => s.id === sid))
    .filter((s): s is SkillDef => Boolean(s));

  if (elementIdMap.size > 0) {
    for (const sk of compiledSkills) {
      for (const act of sk.actions) rewriteElementIdsInAction(act, elementIdMap);
      if (sk.decisionConfig?.storageElementId && elementIdMap.has(sk.decisionConfig.storageElementId)) {
        sk.decisionConfig.storageElementId = elementIdMap.get(sk.decisionConfig.storageElementId);
      }
    }
    if (compiledTrait) {
      for (const act of compiledTrait.actions) rewriteElementIdsInAction(act, elementIdMap);
      for (const trig of compiledTrait.triggers ?? []) rewriteElementIdsInTrigger(trig, elementIdMap);
    }
    for (const el of clonedElementsByNewId.values()) {
      for (const fx of el.effects) rewriteElementIdsInEffect(fx, elementIdMap);
      for (const trig of el.triggers) rewriteElementIdsInTrigger(trig, elementIdMap);
    }
  }

  const resolveActionsList = (
    targetType: 'skill' | 'trait' | 'element',
    targetSkillId?: string
  ): ActionDefinition[] | undefined => {
    if (targetType === 'element') return undefined;
    if (targetType === 'trait') return compiledTrait?.actions;
    if (!targetSkillId) return undefined;
    const mappedId = skillIdMap.get(targetSkillId) ?? targetSkillId;
    return compiledDb.skills.find((s) => s.id === mappedId)?.actions;
  };

  const resolveTargetEffectsList = (
    targetType: 'skill' | 'trait' | 'element',
    targetSkillId?: string,
    targetElementId?: string,
    targetActionId?: string
  ): EffectDefinition[] | undefined => {
    if (targetType === 'element') {
      if (!targetElementId) return undefined;
      const mappedId = elementIdMap.get(targetElementId) ?? targetElementId;
      return clonedElementsByNewId.get(mappedId)?.effects ?? findAnyElementInDb(compiledDb, mappedId)?.element.effects;
    }
    const actions = resolveActionsList(targetType, targetSkillId);
    if (!actions) return undefined;
    const act = (targetActionId ? actions.find((a) => a.id === targetActionId) : undefined) ?? actions[0];
    return act?.effects;
  };

  const resolveCompiledSlotActions = (slot: TalentSkillSlot): ActionDefinition[][] => {
    if (slot === 'TRAIT') return compiledTrait ? [compiledTrait.actions] : [];
    const ids: string[] = [];
    if (slot === 'Q') ids.push(compiledHero.qSkillId);
    else if (slot === 'W') ids.push(compiledHero.wSkillId);
    else if (slot === 'E') ids.push(compiledHero.eSkillId);
    else if (slot === 'R') ids.push(compiledHero.rSkillId);
    else if (slot === 'ALL_SKILLS') {
      ids.push(
        compiledHero.qSkillId,
        compiledHero.wSkillId,
        compiledHero.eSkillId,
        compiledHero.rSkillId
      );
    }
    const seen = new Set<string>();
    const out: ActionDefinition[][] = [];
    for (const sid of ids) {
      if (!sid || seen.has(sid)) continue;
      seen.add(sid);
      const sk = compiledDb.skills.find((s) => s.id === sid);
      if (sk) out.push(sk.actions);
    }
    return out;
  };

  // Apply patches in order across all selected talents (respecting per-patch minRank/maxRank)
  for (const { talent, rank } of resolvedTalents) {
    for (const patch of talent.patches) {
      if (patch.minRank && rank < patch.minRank) continue;
      if (patch.maxRank && rank > patch.maxRank) continue;
      switch (patch.kind) {
        case 'modifyHeroIdentity': {
          if (patch.name?.trim()) compiledHero.name = patch.name.trim();
          if (patch.title?.trim()) compiledHero.title = patch.title.trim();
          if (patch.icon?.trim()) compiledHero.icon = patch.icon.trim();
          if (patch.addTags && patch.addTags.length > 0) {
            const tagSet = new Set(compiledHero.tags ?? []);
            for (const tg of patch.addTags) {
              if (tg.trim()) tagSet.add(tg.trim());
            }
            compiledHero.tags = Array.from(tagSet);
          }
          break;
        }
        case 'modifyHeroStat': {
          const delta = evaluateRankExpr(patch.amountExpr, rank);
          if (patch.stat === 'Maximum_Life') {
            const wasFull = compiledHero.stats.currentLife >= compiledHero.stats.maximumLife;
            compiledHero.stats.maximumLife += delta;
            if (wasFull && delta > 0) {
              compiledHero.stats.currentLife += delta;
            }
          } else if (patch.stat === 'Current_Life') {
            compiledHero.stats.currentLife += delta;
          } else if (patch.stat === 'Minimum_Life') {
            compiledHero.stats.minimumLife += delta;
          } else if (patch.stat === 'Speed') {
            compiledHero.stats.speed += delta;
          }
          break;
        }
        case 'modifyHeroItemSlots': {
          const delta = evaluateRankExpr(patch.amountExpr, rank);
          compiledHero.itemSlots = Math.max(0, Math.min(8, getHeroMaxItemSlots(compiledHero) + delta));
          break;
        }
        case 'modifyHeroForce': {
          const delta = evaluateRankExpr(patch.amountExpr, rank);
          const expanded = expandForce(patch.force);
          const bucket: 'power' | 'bonus' | 'resistance' | 'vulnerability' =
            patch.statType === 'Power'
              ? 'power'
              : patch.statType === 'Bonus'
              ? 'bonus'
              : patch.statType === 'Resistance'
              ? 'resistance'
              : 'vulnerability';
          compiledHero.baseForces ??= {};
          compiledHero.baseForces[bucket] ??= {};
          const targetRec = compiledHero.baseForces[bucket]!;
          for (const fk of expanded) {
            targetRec[fk] = (targetRec[fk] ?? 0) + delta;
          }
          break;
        }

        case 'modifyAction': {
          const actions = resolveActionsList(patch.targetType, patch.targetSkillId);
          const act = actions?.find((a) => a.id === patch.targetActionId) ?? actions?.[0];
          if (!act) break;
          if (patch.castTimeFormula) {
            const baked = bakeRankIntoFormula(patch.castTimeFormula, rank);
            if (baked?.mode === 'flat') {
              act.castTime = Math.max(0, baked.value);
              delete act.castTimeFormula;
            } else if (baked) {
              act.castTimeFormula = baked;
            }
          } else if (patch.castTimeDeltaExpr) {
            const baseCt = typeof act.castTime === 'number' ? act.castTime : 500;
            const res = addDeltaToFormulaOrNumber(
              baseCt,
              act.castTimeFormula,
              patch.castTimeDeltaExpr,
              rank
            );
            act.castTime = Math.max(0, res.num);
            act.castTimeFormula = res.formula;
          }
          if (patch.priorityFormula) {
            const baked = bakeRankIntoFormula(patch.priorityFormula, rank);
            if (baked?.mode === 'flat') {
              act.priority = baked.value;
              delete act.priorityFormula;
            } else if (baked) {
              act.priorityFormula = baked;
            }
          } else if (patch.priorityDeltaExpr) {
            const res = addDeltaToFormulaOrNumber(
              act.priority,
              act.priorityFormula,
              patch.priorityDeltaExpr,
              rank
            );
            act.priority = res.num;
            act.priorityFormula = res.formula;
          }
          if (patch.actionClass) act.actionClass = patch.actionClass;
          if (patch.actionType) act.actionType = patch.actionType;
          if (patch.actionStyle) act.actionStyle = patch.actionStyle;
          if (patch.targetOverride) act.target = patch.targetOverride;
          break;
        }

        case 'addAction': {
          const actions = resolveActionsList(patch.targetType, patch.targetSkillId);
          if (actions) {
            const baked = bakeRankIntoAction(patch.action, rank);
            if (elementIdMap.size > 0) rewriteElementIdsInAction(baked, elementIdMap);
            actions.push(baked);
          }
          break;
        }

        case 'removeAction': {
          if (patch.targetType === 'trait' && compiledTrait) {
            compiledTrait.actions = compiledTrait.actions.filter((a) => a.id !== patch.targetActionId);
          } else if (patch.targetType === 'skill' && patch.targetSkillId) {
            const mappedId = skillIdMap.get(patch.targetSkillId) ?? patch.targetSkillId;
            const sk = compiledDb.skills.find((s) => s.id === mappedId);
            if (sk) sk.actions = sk.actions.filter((a) => a.id !== patch.targetActionId);
          }
          break;
        }

        case 'modifyEffect': {
          const list = resolveTargetEffectsList(
            patch.targetType,
            patch.targetSkillId,
            patch.targetElementId,
            patch.targetActionId
          );
          const fx = list?.find((e) => e.id === patch.targetEffectId) ?? list?.[0];
          if (!fx) break;
          if (patch.intensityFormula) {
            const baked = bakeRankIntoFormula(patch.intensityFormula, rank);
            if (baked?.mode === 'flat') {
              fx.intensity = baked.value;
              delete fx.intensityFormula;
            } else if (baked) {
              fx.intensityFormula = baked;
            }
          } else if (patch.intensityDeltaExpr) {
            const res = addDeltaToFormulaOrNumber(
              fx.intensity,
              fx.intensityFormula,
              patch.intensityDeltaExpr,
              rank
            );
            fx.intensity = res.num;
            fx.intensityFormula = res.formula;
          }
          if (patch.durationDeltaExpr) {
            const res = addDeltaToFormulaOrNumber(
              fx.durationInTurns ?? 0,
              fx.durationFormula,
              patch.durationDeltaExpr,
              rank
            );
            fx.durationInTurns = Math.max(0, res.num);
            fx.durationFormula = res.formula;
          }
          if (patch.accuracyDeltaExpr) {
            fx.accuracy = Math.max(0, Math.min(100, fx.accuracy + evaluateRankExpr(patch.accuracyDeltaExpr, rank)));
          }
          if (patch.chanceDeltaExpr) {
            fx.chance = Math.max(0, fx.chance + evaluateRankExpr(patch.chanceDeltaExpr, rank));
          }
          if (patch.force) fx.force = patch.force;
          if (patch.secondaryForce !== undefined) fx.secondaryForce = patch.secondaryForce;
          if (patch.targetOverride) fx.target = patch.targetOverride;
          if (patch.elementSelector) fx.elementSelector = patch.elementSelector;
          if (patch.entityId !== undefined) {
            fx.entityId = elementIdMap.get(patch.entityId) ?? patch.entityId;
          }
          if (patch.decisionBound !== undefined) fx.decisionBound = patch.decisionBound;
          break;
        }

        case 'addEffect': {
          const list = resolveTargetEffectsList(
            patch.targetType,
            patch.targetSkillId,
            patch.targetElementId,
            patch.targetActionId
          );
          if (list) {
            const baked = bakeRankIntoEffect(patch.effect, rank);
            if (elementIdMap.size > 0) rewriteElementIdsInEffect(baked, elementIdMap);
            baked.order = list.length;
            list.push(baked);
          }
          break;
        }

        case 'removeEffect': {
          if (patch.targetType === 'element' && patch.targetElementId) {
            const mappedId = elementIdMap.get(patch.targetElementId) ?? patch.targetElementId;
            const el = clonedElementsByNewId.get(mappedId);
            if (el) el.effects = el.effects.filter((e) => e.id !== patch.targetEffectId);
          } else {
            const actions = resolveActionsList(patch.targetType, patch.targetSkillId);
            const act = (patch.targetActionId ? actions?.find((a) => a.id === patch.targetActionId) : undefined) ?? actions?.[0];
            if (act) {
              act.effects = act.effects.filter((e) => e.id !== patch.targetEffectId);
            }
          }
          break;
        }

        case 'modifyDecisions': {
          const mappedId = skillIdMap.get(patch.targetSkillId) ?? patch.targetSkillId;
          const sk = compiledDb.skills.find((s) => s.id === mappedId);
          if (!sk) break;
          const currentCfg = structuredClone(getEffectiveDecisionConfig(sk));
          if (patch.operation === 'setConfig' && patch.decisionConfig) {
            const nextCfg = structuredClone(patch.decisionConfig);
            if (nextCfg.storageElementId && elementIdMap.has(nextCfg.storageElementId)) {
              nextCfg.storageElementId = elementIdMap.get(nextCfg.storageElementId);
            }
            syncDecisionLabelsFromConfig(sk, nextCfg);
          } else if (patch.operation === 'addOption' && patch.option) {
            const opts = currentCfg.options ? [...currentCfg.options] : [];
            const nextVal = patch.option.value || (opts.length > 0 ? Math.max(...opts.map((o) => o.value)) + 1 : 1);
            opts.push({ ...structuredClone(patch.option), value: nextVal });
            syncDecisionLabelsFromConfig(sk, { ...currentCfg, mode: 'choices', options: opts });
          } else if (patch.operation === 'removeOption' && patch.removeValue !== undefined) {
            const opts = (currentCfg.options ?? []).filter((o) => o.value !== patch.removeValue);
            syncDecisionLabelsFromConfig(sk, {
              ...currentCfg,
              mode: opts.length > 0 ? 'choices' : 'none',
              options: opts,
            });
          }
          break;
        }

        case 'addTrigger': {
          const baked = bakeRankIntoTrigger(patch.trigger, rank);
          if (elementIdMap.size > 0) rewriteElementIdsInTrigger(baked, elementIdMap);
          if (patch.targetType === 'trait' && compiledTrait) {
            compiledTrait.triggers = [...(compiledTrait.triggers ?? []), baked];
          } else if (patch.targetType === 'element' && patch.targetElementId) {
            const mappedId = elementIdMap.get(patch.targetElementId) ?? patch.targetElementId;
            const el = clonedElementsByNewId.get(mappedId);
            if (el) el.triggers.push(baked);
          }
          break;
        }

        case 'scaleSlotEffects': {
          const slotActionLists = resolveCompiledSlotActions(patch.targetSlot);
          const filter = patch.effectFilter ?? 'all';
          for (const actions of slotActionLists) {
            for (const act of actions) {
              if (patch.castSpeedBonusPctExpr?.trim()) {
                const pct = evaluateRankFloatExpr(patch.castSpeedBonusPctExpr, rank);
                const divisor = Math.max(0.1, 1 + pct / 100);
                if (act.castTimeFormula) {
                  const baked = bakeRankIntoFormula(act.castTimeFormula, rank);
                  if (baked?.mode === 'flat') {
                    if (baked.value > 0) {
                      act.castTimeFormula = {
                        mode: 'flat',
                        value: Math.max(1, Math.round(baked.value / divisor)),
                      };
                    }
                  } else if (baked?.mode === 'expr') {
                    act.castTimeFormula = {
                      mode: 'expr',
                      expression: `max(1, round((${baked.expression}) / ${Number(divisor.toFixed(4))}))`,
                    };
                  }
                } else {
                  const baseCt =
                    typeof act.castTime === 'number'
                      ? act.castTime
                      : (act.priority ?? 100) >= 500
                      ? 0
                      : (act.priority ?? 100) >= 200
                      ? 250
                      : (act.priority ?? 100) >= 100
                      ? 500
                      : (act.priority ?? 100) >= 50
                      ? 1000
                      : Math.max(0, Math.round(2500 - (act.priority ?? 100) * 5));
                  if (baseCt > 0) {
                    act.castTime = Math.max(1, Math.round(baseCt / divisor));
                  }
                }
              }
              if (patch.castTimeDeltaExpr?.trim()) {
                const baseCt = typeof act.castTime === 'number' ? act.castTime : 500;
                const ctRes = addDeltaToFormulaOrNumber(
                  baseCt,
                  act.castTimeFormula,
                  patch.castTimeDeltaExpr,
                  rank
                );
                act.castTime = Math.max(0, ctRes.num);
                act.castTimeFormula = ctRes.formula;
              }
              if (patch.priorityDeltaExpr?.trim()) {
                const pr = addDeltaToFormulaOrNumber(
                  act.priority,
                  act.priorityFormula,
                  patch.priorityDeltaExpr,
                  rank
                );
                act.priority = pr.num;
                act.priorityFormula = pr.formula;
              }
              for (const fx of act.effects) {
                if (!effectMatchesFilter(fx, filter, compiledDb)) continue;
                if (patch.intensityMultiplierExpr?.trim()) {
                  const res = multiplyFormulaOrNumber(
                    fx.intensity,
                    fx.intensityFormula,
                    patch.intensityMultiplierExpr,
                    rank
                  );
                  fx.intensity = res.num;
                  fx.intensityFormula = res.formula;
                }
                if (patch.intensityDeltaExpr?.trim()) {
                  const res = addDeltaToFormulaOrNumber(
                    fx.intensity,
                    fx.intensityFormula,
                    patch.intensityDeltaExpr,
                    rank
                  );
                  fx.intensity = res.num;
                  fx.intensityFormula = res.formula;
                }
                if (patch.durationMultiplierExpr?.trim()) {
                  const foundEl = fx.entityId ? findAnyElementInDb(compiledDb, fx.entityId) : undefined;
                  if (foundEl && !foundEl.element.permanent && foundEl.element.duration > 0) {
                    const mult = evaluateRankFloatExpr(patch.durationMultiplierExpr, rank);
                    const baseDur = foundEl.element.duration + (fx.durationInTurns ?? 0);
                    const targetDur = Math.max(1, Math.round(baseDur * mult));
                    if (fx.durationFormula) {
                      const baked = bakeRankIntoFormula(fx.durationFormula, rank);
                      if (baked?.mode === 'expr') {
                        fx.durationFormula = {
                          mode: 'expr',
                          expression: `round((${foundEl.element.duration} + (${baked.expression})) * (${Number(mult.toFixed(4))})) - ${foundEl.element.duration}`,
                        };
                      } else if (baked?.mode === 'flat') {
                        const fTarget = Math.max(1, Math.round((foundEl.element.duration + baked.value) * mult));
                        fx.durationFormula = { mode: 'flat', value: Math.max(0, fTarget - foundEl.element.duration) };
                      }
                    } else if (targetDur >= foundEl.element.duration) {
                      fx.durationInTurns = targetDur - foundEl.element.duration;
                    } else {
                      const clonedEl = structuredClone(foundEl.element);
                      clonedEl.id = `${foundEl.element.id}${slotSuffix}_dur_${fx.id}`;
                      clonedEl.duration = targetDur;
                      compiledDb[foundEl.collection].push(clonedEl);
                      fx.entityId = clonedEl.id;
                      fx.durationInTurns = 0;
                    }
                  } else if ((fx.durationInTurns ?? 0) > 0 || fx.durationFormula) {
                    const dr = multiplyFormulaOrNumber(
                      fx.durationInTurns ?? 0,
                      fx.durationFormula,
                      patch.durationMultiplierExpr,
                      rank
                    );
                    fx.durationInTurns = Math.max(0, dr.num);
                    fx.durationFormula = dr.formula;
                  }
                }
                if (patch.durationDeltaExpr?.trim()) {
                  const dr = addDeltaToFormulaOrNumber(
                    fx.durationInTurns ?? 0,
                    fx.durationFormula,
                    patch.durationDeltaExpr,
                    rank
                  );
                  fx.durationInTurns = Math.max(0, dr.num);
                  fx.durationFormula = dr.formula;
                }
                if (patch.accuracyDeltaExpr?.trim()) {
                  fx.accuracy = Math.max(
                    0,
                    Math.min(100, fx.accuracy + evaluateRankExpr(patch.accuracyDeltaExpr, rank))
                  );
                }
                if (patch.chanceDeltaExpr?.trim()) {
                  fx.chance = Math.max(
                    0,
                    fx.chance + evaluateRankExpr(patch.chanceDeltaExpr, rank)
                  );
                }
              }
            }
          }
          break;
        }

        case 'echoSlotActions': {
          const extraCasts = Math.max(
            0,
            Math.min(5, Math.floor(evaluateRankExpr(patch.extraCastsExpr || '1', rank)))
          );
          if (extraCasts <= 0) break;
          const slotActionLists = resolveCompiledSlotActions(patch.targetSlot);
          const prioStep = patch.priorityOffset ?? -1;
          const ctStep = patch.castTimeOffset ?? 0;
          for (const actions of slotActionLists) {
            const originals = actions.filter(
              (a) => !patch.actionClassFilter || a.actionClass === patch.actionClassFilter
            );
            for (let c = 1; c <= extraCasts; c++) {
              for (const orig of originals) {
                const echoed = structuredClone(orig);
                echoed.id = `${orig.id}__echo_${patch.id}_${c}`;
                if (ctStep !== 0 && typeof orig.castTime === 'number') {
                  const ctRes = addDeltaToFormulaOrNumber(
                    orig.castTime,
                    echoed.castTimeFormula,
                    String(ctStep * c),
                    rank
                  );
                  echoed.castTime = Math.max(0, ctRes.num);
                  echoed.castTimeFormula = ctRes.formula;
                }
                const pr = addDeltaToFormulaOrNumber(
                  echoed.priority,
                  echoed.priorityFormula,
                  String(prioStep * c),
                  rank
                );
                echoed.priority = pr.num;
                echoed.priorityFormula = pr.formula;
                if (
                  patch.intensityMultiplierExpr?.trim() &&
                  patch.intensityMultiplierExpr.trim() !== '1'
                ) {
                  for (const fx of echoed.effects) {
                    const res = multiplyFormulaOrNumber(
                      fx.intensity,
                      fx.intensityFormula,
                      patch.intensityMultiplierExpr,
                      rank
                    );
                    fx.intensity = res.num;
                    fx.intensityFormula = res.formula;
                  }
                }
                actions.push(echoed);
              }
            }
          }
          break;
        }
        case 'periodicTraitRetrigger': {
          if (compiledTrait) {
            const n = Math.max(1, Math.floor(patch.everyNTurns || 3));
            compiledTrait.retriggerEveryNTurns = compiledTrait.retriggerEveryNTurns
              ? Math.min(compiledTrait.retriggerEveryNTurns, n)
              : n;
          }
          break;
        }
        case 'modifySlotFlags': {
          const targetSkillIds: string[] = [];
          if (patch.targetSlot === 'Q') targetSkillIds.push(compiledHero.qSkillId);
          else if (patch.targetSlot === 'W') targetSkillIds.push(compiledHero.wSkillId);
          else if (patch.targetSlot === 'E') targetSkillIds.push(compiledHero.eSkillId);
          else if (patch.targetSlot === 'R') targetSkillIds.push(compiledHero.rSkillId);
          else if (patch.targetSlot === 'ALL_SKILLS') {
            targetSkillIds.push(
              compiledHero.qSkillId,
              compiledHero.wSkillId,
              compiledHero.eSkillId,
              compiledHero.rSkillId
            );
          }
          const seen = new Set<string>();
          for (const sid of targetSkillIds) {
            if (!sid || seen.has(sid)) continue;
            seen.add(sid);
            const sk = compiledDb.skills.find((s) => s.id === sid);
            if (!sk) continue;
            if (patch.grantExtraAction !== undefined) sk.grantExtraAction = patch.grantExtraAction;
            if (patch.forbidConsecutiveUse !== undefined) {
              sk.forbidConsecutiveUse = patch.forbidConsecutiveUse;
            }
          }
          break;
        }
      }
    }
  }

  compiledDb.heroes.push(compiledHero);
  return compiledHero.id;
}

export function compileMatchDatabaseWithTalents(
  allyHeroIds: string[],
  enemyHeroIds: string[],
  allyTalents: HeroTalentAllocation[][],
  enemyTalents: HeroTalentAllocation[][],
  baseDb: GameDatabase
): { matchDb: GameDatabase; allyHeroIds: string[]; enemyHeroIds: string[] } {
  const matchDb = structuredClone(baseDb);

  const compileSide = (heroIds: string[], sideTalents: HeroTalentAllocation[][], prefix: string) =>
    heroIds.map((hId, idx) => {
      const hero = baseDb.heroes.find((h) => h.id === hId) ?? baseDb.heroes[0];
      if (!hero) return hId;
      const allocs = sideTalents[idx] ?? [];
      return applyTalentPatchesToKit(hero, matchDb, allocs, `__t_${prefix}${idx}`);
    });

  return {
    matchDb,
    allyHeroIds: compileSide(allyHeroIds, allyTalents, 'a'),
    enemyHeroIds: compileSide(enemyHeroIds, enemyTalents, 'e'),
  };
}

export function compileHeroPreview(
  hero: HeroDef,
  allocations: HeroTalentAllocation[],
  db: GameDatabase
): { compiledHero: HeroDef; compiledDb: GameDatabase } {
  const compiledDb = structuredClone(db);
  const compiledId = applyTalentPatchesToKit(hero, compiledDb, allocations, '__preview');
  const compiledHero = compiledDb.heroes.find((h) => h.id === compiledId) ?? hero;
  return { compiledHero, compiledDb };
}

export function allocateAiTalents(
  heroId: string,
  budget: number,
  db: GameDatabase,
  seed: number
): HeroTalentAllocation[] {
  if (budget <= 0) return [];
  const hero = db.heroes.find((h) => h.id === heroId);
  const pool = getEligibleTalentsForHero(heroId, db).filter(
    (t) => !t.progressionOnly && getTalentMaxRank(t) > 0
  );
  if (pool.length === 0) return [];

  // Prefer hero-bound talents first, then deterministically step through respecting prereqs & block lists
  const sorted = [...pool].sort((a, b) => {
    const aSpec = hero && isTalentBoundToHero(a, hero) ? 0 : 1;
    const bSpec = hero && isTalentBoundToHero(b, hero) ? 0 : 1;
    if (aSpec !== bSpec) return aSpec - bSpec;
    return a.id.localeCompare(b.id);
  });

  let allocs: HeroTalentAllocation[] = [];
  let remaining = budget;
  let cursor = Math.abs(seed) % sorted.length;
  let staleTurns = 0;

  while (remaining > 0 && staleTurns < sorted.length * 2) {
    const pick = sorted[cursor % sorted.length];
    const avail = evaluateTalentAvailability(pick, allocs, budget, db);
    if (avail.canIncrease) {
      const existing = allocs.find((a) => a.talentId === pick.id);
      if (existing) {
        allocs = allocs.map((a) => (a.talentId === pick.id ? { ...a, rank: a.rank + 1 } : a));
      } else {
        allocs = [...allocs, { talentId: pick.id, rank: 1 }];
      }
      remaining -= avail.nextRankCost;
      staleTurns = 0;
    } else {
      staleTurns += 1;
    }
    cursor += 1;
  }

  return pruneInvalidTalentAllocations(allocs, budget, db);
}

function lookupTargetSkillName(db: GameDatabase, id?: string): string {
  if (!id) return 'Skill';
  return db.skills.find((s) => s.id === id)?.name ?? id;
}

function lookupTargetElementName(db: GameDatabase, id?: string): { name: string; cat: ElementCategory } {
  const found = id ? findAnyElementInDb(db, id) : undefined;
  return found ? { name: found.element.name, cat: found.element.category } : { name: id ?? 'Element', cat: 'Buff' };
}

export function describeTalentPatch(patch: TalentPatch, db: GameDatabase, rank = 1): string {
  switch (patch.kind) {
    case 'modifyHeroIdentity': {
      const bits: string[] = [];
      if (patch.name?.trim()) bits.push(`evolve into ${patch.name.trim()}`);
      if (patch.title?.trim()) bits.push(`title "${patch.title.trim()}"`);
      if (patch.icon?.trim()) bits.push('new portrait');
      if (patch.addTags && patch.addTags.length > 0) {
        bits.push(`add tag${patch.addTags.length > 1 ? 's' : ''} [${patch.addTags.join(', ')}]`);
      }
      return `Hero identity: ${bits.join(', ') || 'unchanged'}`;
    }
    case 'modifyHeroStat': {
      const val = evaluateRankExpr(patch.amountExpr, rank);
      const sign = val >= 0 ? '+' : '';
      return `Hero ${patch.stat.replace('_', ' ')} ${sign}${val}`;
    }
    case 'modifyHeroItemSlots': {
      const val = evaluateRankExpr(patch.amountExpr, rank);
      const sign = val >= 0 ? '+' : '';
      return `Hero Gear Slots ${sign}${val}`;
    }
    case 'modifyHeroForce': {
      const val = evaluateRankExpr(patch.amountExpr, rank);
      const sign = val >= 0 ? '+' : '';
      const label = patch.statType === 'Bonus' ? 'Potential' : patch.statType;
      return `Hero ${patch.force} ${label} ${sign}${val}`;
    }
    case 'modifyAction': {
      const targetName =
        patch.targetType === 'trait' ? 'Trait' : `[${lookupTargetSkillName(db, patch.targetSkillId)}]`;
      const parts: string[] = [];
      if (patch.castTimeFormula) {
        parts.push('set custom cast time');
      } else if (patch.castTimeDeltaExpr) {
        const d = evaluateRankExpr(patch.castTimeDeltaExpr, rank);
        parts.push(`${d >= 0 ? '+' : ''}${d} Cast Time`);
      }
      if (patch.priorityFormula) {
        parts.push('set custom priority');
      } else if (patch.priorityDeltaExpr) {
        const d = evaluateRankExpr(patch.priorityDeltaExpr, rank);
        parts.push(`${d >= 0 ? '+' : ''}${d} Priority`);
      }
      if (patch.actionClass || patch.actionType || patch.actionStyle) {
        parts.push(
          `reclassify (${[patch.actionType, patch.actionStyle, patch.actionClass].filter(Boolean).join(' ')})`
        );
      }
      if (patch.targetOverride) parts.push(`aim ${patch.targetOverride}`);
      return `${targetName}: ${parts.join(', ') || 'modify action'}`;
    }
    case 'addAction': {
      const targetName =
        patch.targetType === 'trait' ? 'Trait' : `[${lookupTargetSkillName(db, patch.targetSkillId)}]`;
      const baked = bakeRankIntoAction(patch.action, rank);
      return `${targetName}: add action (${describeActionFluid(baked, db)})`;
    }
    case 'removeAction': {
      const targetName =
        patch.targetType === 'trait' ? 'Trait' : `[${lookupTargetSkillName(db, patch.targetSkillId)}]`;
      return `${targetName}: remove action`;
    }
    case 'modifyEffect': {
      const targetLabel =
        patch.targetType === 'element'
          ? `[${lookupTargetElementName(db, patch.targetElementId).name}]`
          : patch.targetType === 'trait'
          ? 'Trait'
          : `[${lookupTargetSkillName(db, patch.targetSkillId)}]`;
      const parts: string[] = [];
      if (patch.intensityDeltaExpr) {
        const d = evaluateRankExpr(patch.intensityDeltaExpr, rank);
        parts.push(`${d >= 0 ? '+' : ''}${d} intensity`);
      }
      if (patch.intensityFormula) parts.push('override intensity formula');
      if (patch.durationDeltaExpr) {
        const d = evaluateRankExpr(patch.durationDeltaExpr, rank);
        parts.push(`${d >= 0 ? '+' : ''}${d}t extra duration`);
      }
      if (patch.accuracyDeltaExpr) {
        const d = evaluateRankExpr(patch.accuracyDeltaExpr, rank);
        parts.push(`${d >= 0 ? '+' : ''}${d}% accuracy`);
      }
      if (patch.chanceDeltaExpr) {
        const d = evaluateRankExpr(patch.chanceDeltaExpr, rank);
        parts.push(`${d >= 0 ? '+' : ''}${d}% chance`);
      }
      if (patch.force) parts.push(`force → ${patch.force}`);
      if (patch.targetOverride) parts.push(`target → ${patch.targetOverride}`);
      if (patch.elementSelector) parts.push(`selector → ${patch.elementSelector}`);
      if (patch.decisionBound !== undefined) parts.push(`decision #${patch.decisionBound}`);
      return `${targetLabel}: ${parts.join(', ') || 'modify effect'}`;
    }
    case 'addEffect': {
      const targetLabel =
        patch.targetType === 'element'
          ? `[${lookupTargetElementName(db, patch.targetElementId).name}]`
          : patch.targetType === 'trait'
          ? 'Trait'
          : `[${lookupTargetSkillName(db, patch.targetSkillId)}]`;
      const baked = bakeRankIntoEffect(patch.effect, rank);
      return `${targetLabel}: ${describeEffect(baked, db, undefined, { lowercase: true })}`;
    }
    case 'removeEffect': {
      const targetLabel =
        patch.targetType === 'element'
          ? `[${lookupTargetElementName(db, patch.targetElementId).name}]`
          : patch.targetType === 'trait'
          ? 'Trait'
          : `[${lookupTargetSkillName(db, patch.targetSkillId)}]`;
      return `${targetLabel}: remove effect`;
    }
    case 'modifyDecisions': {
      const skName = `[${lookupTargetSkillName(db, patch.targetSkillId)}]`;
      if (patch.operation === 'addOption' && patch.option) {
        return `${skName}: add choice "${patch.option.label}"`;
      }
      if (patch.operation === 'removeOption') {
        return `${skName}: remove choice #${patch.removeValue ?? ''}`;
      }
      return `${skName}: configure decisions (${patch.decisionConfig?.mode ?? 'choices'})`;
    }
    case 'addTrigger': {
      const owner =
        patch.targetType === 'trait' ? 'Trait' : `[${lookupTargetElementName(db, patch.targetElementId).name}]`;
      const baked = bakeRankIntoTrigger(patch.trigger, rank);
      return `${owner}: ${describeTriggerRule(baked, db)}`;
    }
    case 'scaleSlotEffects': {
      const slotLabel = TALENT_SLOT_LABELS[patch.targetSlot] ?? patch.targetSlot;
      const parts: string[] = [];
      if (patch.intensityMultiplierExpr?.trim()) {
        const val = isPureRankExpression(patch.intensityMultiplierExpr)
          ? evaluateRankFloatExpr(patch.intensityMultiplierExpr, rank)
          : undefined;
        if (val !== undefined) {
          const pct = Math.round((val - 1) * 100);
          parts.push(pct >= 0 ? `+${pct}% efficiency` : `${pct}% efficiency`);
        } else {
          parts.push(`intensity × (${patch.intensityMultiplierExpr})`);
        }
      }
      if (patch.intensityDeltaExpr?.trim()) {
        const d = evaluateRankExpr(patch.intensityDeltaExpr, rank);
        parts.push(`${d >= 0 ? '+' : ''}${d} intensity`);
      }
      if (patch.durationMultiplierExpr?.trim()) {
        const val = isPureRankExpression(patch.durationMultiplierExpr)
          ? evaluateRankFloatExpr(patch.durationMultiplierExpr, rank)
          : undefined;
        parts.push(val !== undefined ? `${val}x duration` : `duration × (${patch.durationMultiplierExpr})`);
      }
      if (patch.durationDeltaExpr?.trim()) {
        const d = evaluateRankExpr(patch.durationDeltaExpr, rank);
        parts.push(`${d >= 0 ? '+' : ''}${d}t duration`);
      }
      if (patch.castSpeedBonusPctExpr?.trim()) {
        const pct = evaluateRankFloatExpr(patch.castSpeedBonusPctExpr, rank);
        const sign = pct >= 0 ? '+' : '';
        parts.push(`${sign}${Math.round(pct)}% casting speed`);
      }
      if (patch.castTimeDeltaExpr?.trim()) {
        const d = evaluateRankExpr(patch.castTimeDeltaExpr, rank);
        parts.push(`${d >= 0 ? '+' : ''}${d} Cast Time`);
      }
      if (patch.priorityDeltaExpr?.trim()) {
        const d = evaluateRankExpr(patch.priorityDeltaExpr, rank);
        parts.push(`${d >= 0 ? '+' : ''}${d} Priority`);
      }
      if (patch.accuracyDeltaExpr?.trim()) {
        const d = evaluateRankExpr(patch.accuracyDeltaExpr, rank);
        parts.push(`${d >= 0 ? '+' : ''}${d}% accuracy`);
      }
      if (patch.chanceDeltaExpr?.trim()) {
        const d = evaluateRankExpr(patch.chanceDeltaExpr, rank);
        parts.push(`${d >= 0 ? '+' : ''}${d}% chance`);
      }
      const filterSuffix =
        patch.effectFilter && patch.effectFilter !== 'all'
          ? ` (${TALENT_EFFECT_FILTER_LABELS[patch.effectFilter]})`
          : '';
      return `${slotLabel}${filterSuffix}: ${parts.join(', ') || 'scale effects'}`;
    }
    case 'echoSlotActions': {
      const slotLabel = TALENT_SLOT_LABELS[patch.targetSlot] ?? patch.targetSlot;
      const casts = Math.max(
        0,
        Math.floor(evaluateRankExpr(patch.extraCastsExpr || '1', rank))
      );
      const classText = patch.actionClassFilter ? ` ${patch.actionClassFilter}` : '';
      let powerText = '';
      if (patch.intensityMultiplierExpr?.trim()) {
        const mult = isPureRankExpression(patch.intensityMultiplierExpr)
          ? evaluateRankFloatExpr(patch.intensityMultiplierExpr, rank)
          : undefined;
        if (mult !== undefined && mult !== 1) {
          powerText = ` at ${Math.round(mult * 100)}% intensity`;
        } else if (mult === undefined) {
          powerText = ` (×${patch.intensityMultiplierExpr})`;
        }
      }
      return `${slotLabel}: cast${classText} action ${casts} extra time${casts === 1 ? '' : 's'}${powerText}`;
    }
    case 'periodicTraitRetrigger': {
      const n = Math.max(1, Math.floor(patch.everyNTurns || 3));
      return `Trait re-triggers every ${n} turn${n === 1 ? '' : 's'}`;
    }
    case 'modifySlotFlags': {
      const slotLabel = TALENT_SLOT_LABELS[patch.targetSlot] ?? patch.targetSlot;
      const parts: string[] = [];
      if (patch.grantExtraAction) parts.push('grants an extra action (regenerates Momentum)');
      if (patch.forbidConsecutiveUse) parts.push('cannot be used twice in a row');
      return `${slotLabel}: ${parts.join(', ') || 'modify slot flags'}`;
    }
  }
}

export function describeTalent(talent: TalentDef, db: GameDatabase, rank = 1): string {
  if (talent.patches.length === 0) {
    return talent.text || 'No mechanical patches configured.';
  }
  const activePatches = talent.patches.filter(
    (p) => (!p.minRank || rank >= p.minRank) && (!p.maxRank || rank <= p.maxRank)
  );
  if (activePatches.length === 0) {
    return talent.text || `No active patches at Rank ${rank}.`;
  }
  return activePatches.map((p) => describeTalentPatch(p, db, rank)).join('; ') + '.';
}

export function evaluateTalentBalanceDelta(
  talent: TalentDef,
  rank: number,
  db: GameDatabase,
  overrideHero?: HeroDef
): BalanceReport {
  const cfg = getBalanceConfig(db);
  const directIds = getTalentHeroIds(talent);
  const baseHero =
    overrideHero ??
    (directIds[0] ? db.heroes.find((h) => h.id === directIds[0]) : undefined) ??
    db.heroes.find((h) => isTalentBoundToHero(talent, h) && heroSatisfiesTalentRequirements(talent, h, db)) ??
    db.heroes.find((h) => heroSatisfiesTalentRequirements(talent, h, db)) ??
    db.heroes[0];
  if (!baseHero) {
    return {
      score: 0,
      verdict: 'balanced',
      layer: 'nested',
      breakdown: [{ label: `Rank ${rank}`, points: 0 }],
    };
  }

  const baseScore = evaluateHeroBalance(baseHero, db).score;
  const { compiledHero, compiledDb } = compileHeroPreview(baseHero, [{ talentId: talent.id, rank }], db);
  const compiledScore = evaluateHeroBalance(compiledHero, compiledDb).score;
  const delta = Math.round((compiledScore - baseScore) * 10) / 10;
  const threshold = cfg.nested.verdictThreshold;

  return {
    score: delta,
    verdict: delta > threshold ? 'overpowered' : delta < -threshold ? 'underpowered' : 'balanced',
    layer: 'nested',
    breakdown: [
      { label: `${baseHero.name} Base`, points: baseScore },
      { label: `With ${talent.name} (Rank ${rank})`, points: compiledScore },
      { label: `Net Talent Value (Rank ${rank})`, points: delta },
    ],
  };
}
