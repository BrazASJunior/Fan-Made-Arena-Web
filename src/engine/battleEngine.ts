import type {
  ActionDefinition,
  ActiveElementInstance,
  AtomicForce,
  BattleCharacter,
  BattleSnapshot,
  BattleState,
  BattleStep,
  Denial,
  DynamicEffectBindings,
  DynamicElementSelector,
  EffectDefinition,
  ElementCategory,
  ElementChanger,
  ElementDef,
  Force,
  GameDatabase,
  HeroDef,
  MetaEffectPatch,
  MinionDef,
  PlayerOrder,
  Protection,
  QueuedAction,
  QueuedEffect,
  StatusKey,
  TargetResolver,
  TeamSide,
  TraitDef,
  TriggerCondition,
  TriggerContextSnapshot,
  TriggerEvent,
  ValueFormula,
} from '../types/game';
import { clampDecisionForSkill, resolveRuntimeDecisionChoices } from './decisions';
import { evaluateExpression } from './formulaExpr';
import { getHeroMaxItemSlots, pruneHeroEquipment } from './items';
import { createRng, type SeededRng } from './rng';
import {
  ALL_DENIALS,
  ALL_PROTECTIONS,
  ATOMIC_FORCES,
  DENIAL_META,
  elementVerb,
  expandForce,
  getBlockingTaxonomy,
  isPassiveTrigger,
} from './taxonomy';

const MAX_EVENTS_PER_TURN = 500;

function emptyForceRecord(): Record<AtomicForce, number> {
  const rec = {} as Record<AtomicForce, number>;
  for (const f of ATOMIC_FORCES) rec[f] = 0;
  return rec;
}

function emptyDenialRecord(): Record<Denial, number> {
  const rec = {} as Record<Denial, number>;
  for (const d of ALL_DENIALS) rec[d] = 0;
  return rec;
}

function emptyProtectionRecord(): Record<Protection, number> {
  const rec = {} as Record<Protection, number>;
  for (const p of ALL_PROTECTIONS) rec[p] = 0;
  return rec;
}

function cloneState(state: BattleState): BattleState {
  return structuredClone(state);
}

function takeSnapshot(state: BattleState): BattleSnapshot {
  const chars = structuredClone(state.characters);
  const allyIds: string[] = [];
  const enemyIds: string[] = [];
  for (const id of state.livingIds) {
    const c = chars[id];
    if (!c) continue;
    if (c.team === 'allies') allyIds.push(id);
    else enemyIds.push(id);
  }
  return {
    turn: state.turn,
    winner: state.winner,
    characters: chars,
    allyIds,
    enemyIds,
    activeFields: structuredClone(state.activeFields),
  };
}

function nextId(state: BattleState, prefix: string): string {
  state.nextSeq += 1;
  return `${prefix}_${state.nextSeq}`;
}

function syncSortIds(state: BattleState, ids: string[]): string[] {
  return [...ids].sort((aId, bId) => {
    const a = state.characters[aId];
    const b = state.characters[bId];
    if (!a || !b) return 0;
    if (a.kind !== b.kind) return a.kind === 'Hero' ? -1 : 1;
    if (a.defId !== b.defId) return a.defId.localeCompare(b.defId);
    if (a.team !== b.team) return a.team === 'allies' ? -1 : 1;
    return a.instanceId.localeCompare(b.instanceId);
  });
}

function resolveTargets(
  state: BattleState,
  rng: SeededRng,
  target: TargetResolver,
  actCaster: BattleCharacter,
  fxCaster: BattleCharacter,
  aim: BattleCharacter,
  extra?: { triggerCaster?: BattleCharacter; triggerTarget?: BattleCharacter; storedTarget?: BattleCharacter }
): BattleCharacter[] {
  const living = state.livingIds.map((id) => state.characters[id]).filter((c) => c && c.alive);
  const allyTeam = fxCaster.team;
  const enemyTeam: TeamSide = allyTeam === 'allies' ? 'enemies' : 'allies';

  const alliedHeroes = living.filter((c) => c.team === allyTeam && c.kind === 'Hero');
  const enemyHeroes = living.filter((c) => c.team === enemyTeam && c.kind === 'Hero');
  const alliedMinions = living.filter((c) => c.team === allyTeam && c.kind === 'Minion');
  const enemyMinions = living.filter((c) => c.team === enemyTeam && c.kind === 'Minion');

  let pool: BattleCharacter[] = [];
  switch (target) {
    case 'Caster':
      return [actCaster];
    case 'Self':
      return [fxCaster];
    case 'Aim':
      return [aim];
    case 'TriggerCaster':
      return extra?.triggerCaster ? [extra.triggerCaster] : [actCaster];
    case 'TriggerTarget':
      return extra?.triggerTarget ? [extra.triggerTarget] : [aim];
    case 'StoredTarget':
      return extra?.storedTarget ? [extra.storedTarget] : [aim];
    case 'All':
    case 'Random':
      pool = [...alliedHeroes, ...enemyHeroes, ...alliedMinions, ...enemyMinions];
      break;
    case 'AllAllies':
    case 'RandomAlly':
      pool = [...alliedHeroes, ...alliedMinions];
      break;
    case 'AllFoes':
    case 'RandomFoe':
      pool = [...enemyHeroes, ...enemyMinions];
      break;
    case 'AllHeroes':
    case 'RandomHero':
      pool = [...alliedHeroes, ...enemyHeroes];
      break;
    case 'AllAlliedHeroes':
    case 'RandomAlliedHero':
      pool = [...alliedHeroes];
      break;
    case 'AllEnemyHeroes':
    case 'RandomEnemyHero':
      pool = [...enemyHeroes];
      break;
    case 'AllMinions':
    case 'RandomMinion':
      pool = [...alliedMinions, ...enemyMinions];
      break;
    case 'AllAlliedMinions':
    case 'RandomAlliedMinion':
      pool = [...alliedMinions];
      break;
    case 'AllEnemyMinions':
    case 'RandomEnemyMinion':
      pool = [...enemyMinions];
      break;
  }

  if (target.startsWith('Random')) {
    if (pool.length === 0) return [];
    const sortedIds = syncSortIds(state, pool.map((p) => p.instanceId));
    const pickedId = sortedIds[rng.rangeInt(0, sortedIds.length - 1)];
    return [state.characters[pickedId]];
  }
  return pool;
}

function getElementList(
  state: BattleState,
  char: BattleCharacter,
  category: ElementCategory
): ActiveElementInstance[] {
  if (category === 'Buff') return char.buffs;
  if (category === 'Barrier') return char.barriers;
  if (category === 'Item') return char.items;
  return state.activeFields;
}

function getDbElementPool(db: GameDatabase, category: ElementCategory): ElementDef[] {
  if (category === 'Buff') return db.buffs;
  if (category === 'Barrier') return db.barriers;
  if (category === 'Item') return db.items;
  return db.fields;
}

function findElementDef(db: GameDatabase, category: ElementCategory, id?: string): ElementDef | undefined {
  if (!id) return undefined;
  return getDbElementPool(db, category).find((e) => e.id === id);
}

function resolveDynamicElementDefId(
  state: BattleState,
  rng: SeededRng,
  db: GameDatabase,
  selector: DynamicElementSelector | undefined,
  staticId: string | undefined,
  category: ElementCategory,
  caster: BattleCharacter,
  target: BattleCharacter,
  decision?: number
): string | undefined {
  if (!selector || selector === 'Static') return staticId;

  if (selector === 'RandomOnDatabase') {
    const pool = getDbElementPool(db, category);
    if (pool.length === 0) return undefined;
    return pool[rng.rangeInt(0, pool.length - 1)].id;
  }

  const holder = selector.includes('Caster') ? caster : target;
  if (selector === 'StoredInTargetByDecision' || selector === 'StoredInCasterByDecision') {
    const allOwned = [...holder.buffs, ...holder.barriers, ...holder.items];
    const host =
      (staticId ? allOwned.find((e) => e.defId === staticId) : undefined) ??
      (staticId ? state.activeFields.find((f) => f.defId === staticId) : undefined) ??
      getElementList(state, holder, category)[0] ??
      allOwned[0];
    if (!host || host.storage.length === 0) return undefined;
    const idx = Math.max(0, Math.min(host.storage.length - 1, (decision ?? 1) - 1));
    return host.storage[idx]?.value;
  }

  if (selector === 'StoredInTarget' || selector === 'StoredInCaster') {
    const list = getElementList(state, holder, category);
    const allOwned = [...holder.buffs, ...holder.barriers, ...holder.items];
    const host =
      (staticId ? allOwned.find((e) => e.defId === staticId) : undefined) ??
      (staticId ? state.activeFields.find((f) => f.defId === staticId) : undefined) ??
      list[0] ??
      allOwned[0];
    return host?.storage[0]?.value;
  }

  const list = getElementList(state, holder, category);
  if (list.length === 0) return undefined;

  switch (selector) {
    case 'RandomOnTarget':
    case 'RandomOnCaster':
      return list[rng.rangeInt(0, list.length - 1)].defId;
    case 'NewestOnTarget':
    case 'NewestOnCaster':
      return list[list.length - 1].defId;
    case 'OldestOnTarget':
    case 'OldestOnCaster':
      return list[0].defId;
    case 'StrongestOnTarget':
    case 'StrongestOnCaster':
      return [...list].sort((a, b) => b.charges - a.charges)[0].defId;
    case 'WeakestOnTarget':
    case 'WeakestOnCaster':
      return [...list].sort((a, b) => a.charges - b.charges)[0].defId;
    case 'LongestOnTarget':
    case 'LongestOnCaster':
      return [...list].sort((a, b) => b.duration - a.duration)[0].defId;
    case 'ShortestOnTarget':
    case 'ShortestOnCaster':
      return [...list].sort((a, b) => a.duration - b.duration)[0].defId;
    default:
      return staticId;
  }
}

function buildActionQueueItems(
  state: BattleState,
  rng: SeededRng,
  actionDef: ActionDefinition,
  caster: BattleCharacter,
  aim: BattleCharacter,
  decision: number,
  sourceName: string,
  sourceDefId: string,
  act?: 'Q' | 'W' | 'E' | 'R',
  meta?: { triggerChain?: string[]; triggerContextSnapshot?: TriggerContextSnapshot }
): QueuedAction[] {
  const results: QueuedAction[] = [];
  const resolvedCasters = resolveTargets(state, rng, actionDef.caster, caster, caster, aim);

  for (const fxCaster of resolvedCasters) {
    const resolvedTargets = resolveTargets(state, rng, actionDef.target, caster, fxCaster, aim);
    for (const fxTarget of resolvedTargets) {
      const eligible = actionDef.effects
        .filter((fx) => {
          if (fx.decisionBound === 0 || decision === 0) return true;
          if (fx.decisionBound > 0) return fx.decisionBound === decision;
          return decision > -fx.decisionBound;
        })
        .sort((a, b) => a.order - b.order);

      const totalWeight = eligible
        .filter((fx) => !fx.absoluteChance)
        .reduce((acc, fx) => acc + Math.max(0, fx.chance), 0);

      const dice = totalWeight > 0 ? rng.rangeFloat(0, totalWeight) : 0;
      let sharedCursor = 0;

      const actInstId = nextId(state, 'act');
      const speedMult = Math.max(1, fxCaster.status.Speed + 10);
      const baseActionPriority = actionDef.priorityFormula
        ? evaluateFormula(state, actionDef.priorityFormula, undefined, 0, fxCaster, fxTarget, {
            holderOverride: fxCaster,
            decision,
          })
        : actionDef.priority;
      const priority = Math.floor(baseActionPriority * speedMult * rng.rangeFloat(0.9, 1.1));

      const queuedEffects: QueuedEffect[] = [];
      for (const fxBase of eligible) {
        let include = false;
        if (fxBase.absoluteChance) {
          include = rng.rangeInt(0, 99) < fxBase.chance;
        } else {
          if (dice >= sharedCursor && dice < sharedCursor + fxBase.chance) {
            include = true;
          }
          sharedCursor += fxBase.chance;
        }
        if (!include) continue;

        const fxCasters = resolveTargets(state, rng, fxBase.caster, fxCaster, fxCaster, fxTarget);
        const fxTargets = resolveTargets(state, rng, fxBase.target, fxCaster, fxCaster, fxTarget);

        for (const c of fxCasters) {
          for (const t of fxTargets) {
            const fxPriorityVal = fxBase.priorityFormula
              ? evaluateFormula(state, fxBase.priorityFormula, undefined, 0, c, t, {
                  holderOverride: c,
                  decision,
                })
              : fxBase.priority;
            queuedEffects.push({
              instanceId: nextId(state, 'fx'),
              sourceName: actionDef.name || sourceName,
              sourceIcon: actionDef.icon,
              sourceDefId,
              actionInstanceId: actInstId,
              actionClass: actionDef.actionClass,
              actionType: actionDef.actionType,
              actionStyle: actionDef.actionStyle,
              actionAct: act,
              decision,
              effect: fxBase,
              casterId: c.instanceId,
              targetId: t.instanceId,
              priority: fxBase.absolutePriority ? fxPriorityVal : priority + fxPriorityVal,
              intensity: fxBase.intensity,
              failed: false,
              triggerChain: meta?.triggerChain,
              triggerContextSnapshot: meta?.triggerContextSnapshot,
            });
          }
        }
      }

      results.push({
        instanceId: actInstId,
        name: actionDef.name,
        icon: actionDef.icon,
        sourceName,
        sourceDefId,
        actionClass: actionDef.actionClass,
        actionType: actionDef.actionType,
        actionStyle: actionDef.actionStyle,
        casterId: fxCaster.instanceId,
        targetId: fxTarget.instanceId,
        priority,
        act,
        decision,
        denied: false,
        ignoredProtections: [],
        effects: queuedEffects,
        triggerChain: meta?.triggerChain,
        triggerContextSnapshot: meta?.triggerContextSnapshot,
      });
    }
  }

  return results;
}

function evaluateFormula(
  state: BattleState,
  formula: ValueFormula,
  element: ActiveElementInstance | undefined,
  triggerIntensity: number,
  triggerCaster?: BattleCharacter,
  triggerTarget?: BattleCharacter,
  extra?: {
    triggerPriority?: number;
    triggerAccuracy?: number;
    holderOverride?: BattleCharacter;
    decision?: number;
  }
): number {
  if (formula.mode === 'flat') return formula.value;

  const holder =
    (element ? state.characters[element.holderId] : undefined) ?? extra?.holderOverride;
  if (formula.mode === 'expr') {
    return evaluateExpression(formula.expression, {
      state,
      element,
      triggerIntensity,
      triggerPriority: extra?.triggerPriority,
      triggerAccuracy: extra?.triggerAccuracy,
      decision: extra?.decision,
      triggerCaster,
      triggerTarget,
      holder,
    });
  }

  let base = 0;
  switch (formula.source) {
    case 'TriggerIntensity':
      base = triggerIntensity;
      break;
    case 'ElementCharges':
      base = element?.charges ?? 1;
      break;
    case 'CasterCurrentHP':
      base = triggerCaster?.status.Current_Life ?? 0;
      break;
    case 'CasterMaxHP':
      base = triggerCaster?.status.Maximum_Life ?? 0;
      break;
    case 'TargetCurrentHP':
      base = triggerTarget?.status.Current_Life ?? 0;
      break;
    case 'TargetMaxHP':
      base = triggerTarget?.status.Maximum_Life ?? 0;
      break;
    case 'CasterBuffCharges':
      base = triggerCaster?.buffs.find((b) => b.defId === formula.refEntityId)?.charges ?? 0;
      break;
    case 'TargetBuffCharges':
      base = triggerTarget?.buffs.find((b) => b.defId === formula.refEntityId)?.charges ?? 0;
      break;
    case 'HolderBuffCharges':
      base = holder?.buffs.find((b) => b.defId === formula.refEntityId)?.charges ?? 0;
      break;
    case 'StoredCount':
      base = element?.storage.length ?? 0;
      break;
  }

  let val = Math.floor((base * formula.percent) / 100) + (formula.flatOffset ?? 0);
  if (formula.scaleByElementCharges) {
    val *= element?.charges ?? 1;
  }
  return val;
}

function compareConditionValues(
  actual: string | number | boolean,
  op: TriggerCondition['operator'],
  expected: string | number | boolean
): boolean {
  if (typeof actual === 'number' && typeof expected === 'number') {
    switch (op) {
      case '==': return actual === expected;
      case '!=': return actual !== expected;
      case '>': return actual > expected;
      case '>=': return actual >= expected;
      case '<': return actual < expected;
      case '<=': return actual <= expected;
    }
  }
  const aStr = String(actual);
  const eStr = String(expected);
  switch (op) {
    case '==': return aStr === eStr;
    case '!=': return aStr !== eStr;
    default: return Number(actual) > Number(expected);
  }
}

interface TriggerContext {
  event: TriggerEvent;
  triggeringEffect?: QueuedEffect;
  triggeringAction?: QueuedAction;
  casterId?: string;
  targetId?: string;
  intensity: number;
  triggerChain?: string[];
}

function checkCondition(
  state: BattleState,
  cond: TriggerCondition,
  element: ActiveElementInstance,
  ctx: TriggerContext
): boolean {
  const fx = ctx.triggeringEffect;
  const act = ctx.triggeringAction;
  const holder = state.characters[element.holderId];
  const trigCaster = ctx.casterId ? state.characters[ctx.casterId] : undefined;
  const trigTarget = ctx.targetId ? state.characters[ctx.targetId] : undefined;

  if (cond.mode === 'expr') {
    const evalCtx = {
      state,
      element,
      triggerIntensity: ctx.intensity,
      triggerPriority: ctx.triggeringEffect?.priority ?? ctx.triggeringAction?.priority,
      triggerAccuracy: ctx.triggeringEffect?.effect.accuracy,
      triggerCaster: trigCaster,
      triggerTarget: trigTarget,
      holder,
    };
    const leftVal = evaluateExpression(cond.leftExpr ?? '0', evalCtx);
    const rightVal = evaluateExpression(cond.rightExpr ?? '0', evalCtx);
    return compareConditionValues(leftVal, cond.operator, rightVal);
  }

  let actual: string | number | boolean = '';
  switch (cond.property) {
    case 'EffectType':
      actual = fx?.effect.type ?? '';
      break;
    case 'EffectClass':
      actual = fx?.effect.classification ?? '';
      break;
    case 'EffectOperation':
      actual = fx?.effect.operation ?? '';
      break;
    case 'EffectStatusKey':
      actual = fx?.effect.statusKey ?? '';
      break;
    case 'EffectForce':
      actual = fx?.effect.force ?? '';
      break;
    case 'EffectDenial':
      actual = fx?.effect.denial ?? '';
      break;
    case 'EffectProtection':
      actual = fx?.effect.protection ?? '';
      break;
    case 'EffectElementId':
      actual = fx?.effect.entityId ?? '';
      break;
    case 'EffectIntensity':
      actual = ctx.intensity;
      break;
    case 'ActionClass':
      actual = act?.actionClass ?? fx?.actionClass ?? '';
      break;
    case 'ActionType':
      actual = act?.actionType ?? fx?.actionType ?? '';
      break;
    case 'ActionStyle':
      actual = act?.actionStyle ?? fx?.actionStyle ?? '';
      break;
    case 'ActionAct':
      actual = act?.act ?? fx?.actionAct ?? '';
      break;
    case 'TargetIsSelf':
      actual = Boolean(ctx.casterId && ctx.targetId && ctx.casterId === ctx.targetId);
      break;
    case 'CasterIsAlly':
      actual = Boolean(holder && trigCaster && holder.team === trigCaster.team);
      break;
    case 'TargetHasBuff':
      actual = Boolean(trigTarget?.buffs.some((b) => b.defId === (cond.refEntityId ?? String(cond.value))));
      break;
    case 'HolderHasBuff':
      actual = Boolean(holder?.buffs.some((b) => b.defId === (cond.refEntityId ?? String(cond.value))));
      break;
    case 'FailReason':
      actual = act?.failReason ?? fx?.failReason ?? '';
      break;
    case 'ElementCharges':
      actual = element.charges;
      break;
  }

  return compareConditionValues(actual, cond.operator, cond.value);
}

interface TurnContext {
  state: BattleState;
  db: GameDatabase;
  rng: SeededRng;
  orderedActions: QueuedAction[];
  eventQueue: QueuedEffect[];
  steps: BattleStep[];
  eventsProcessed: number;
  activeTriggerStack: string[];
}

function recordStep(
  tc: TurnContext,
  kind: BattleStep['kind'],
  priority: number,
  icon: string,
  summary: string,
  opts?: { casterId?: string; targetId?: string; failed?: boolean }
) {
  const caster = opts?.casterId ? tc.state.characters[opts.casterId] : undefined;
  const target = opts?.targetId ? tc.state.characters[opts.targetId] : undefined;
  const step: BattleStep = {
    id: nextId(tc.state, 'step'),
    turn: tc.state.turn,
    kind,
    priority,
    icon,
    casterId: opts?.casterId,
    targetId: opts?.targetId,
    casterName: caster?.name,
    targetName: target?.name,
    summary,
    failed: opts?.failed,
    snapshot: takeSnapshot(tc.state),
  };
  tc.steps.push(step);
  tc.state.log.push(step);
}

function getAllActiveElements(state: BattleState): ActiveElementInstance[] {
  const list: ActiveElementInstance[] = [];
  for (const charId of state.livingIds) {
    const c = state.characters[charId];
    if (!c) continue;
    list.push(...c.buffs, ...c.barriers, ...c.items);
  }
  list.push(...state.activeFields);
  return list;
}

function findElementInstanceById(
  state: BattleState,
  instanceId?: string
): ActiveElementInstance | undefined {
  if (!instanceId) return undefined;
  for (const fld of state.activeFields) {
    if (fld.instanceId === instanceId) return fld;
  }
  for (const ch of Object.values(state.characters)) {
    for (const item of [...ch.buffs, ...ch.barriers, ...ch.items]) {
      if (item.instanceId === instanceId) return item;
    }
  }
  return undefined;
}

function evaluateEffectDefinitionFormula(state: BattleState, ev: QueuedEffect): void {
  if (ev.intensityFrozen || ev.isFadingReversal) return;
  if (!ev.effect.intensityFormula && !ev.effect.durationFormula) return;
  const el = findElementInstanceById(state, ev.sourceElementInstanceId);
  const caster = state.characters[ev.casterId];
  const target = state.characters[ev.targetId];
  const snap = ev.triggerContextSnapshot;
  const trigCaster = (snap?.casterId ? state.characters[snap.casterId] : undefined) ?? caster;
  const trigTarget = (snap?.targetId ? state.characters[snap.targetId] : undefined) ?? target;
  const extra = {
    triggerPriority: snap?.priority ?? ev.priority,
    triggerAccuracy: snap?.accuracy ?? ev.effect.accuracy,
    holderOverride: caster,
    decision: ev.decision ?? snap?.decision,
  };
  if (ev.effect.intensityFormula) {
    ev.intensity = evaluateFormula(
      state,
      ev.effect.intensityFormula,
      el,
      snap?.intensity ?? 0,
      trigCaster,
      trigTarget,
      extra
    );
  }
  if (ev.effect.durationFormula) {
    const computedDur = Math.max(
      0,
      evaluateFormula(
        state,
        ev.effect.durationFormula,
        el,
        snap?.intensity ?? 0,
        trigCaster,
        trigTarget,
        extra
      )
    );
    ev.effect = { ...ev.effect, durationInTurns: computedDur };
  }
  ev.intensityFrozen = true;
}

function resolveEntityBindingId(
  state: BattleState,
  el: ActiveElementInstance,
  ctx: TriggerContext,
  binding?: 'FromTrigger' | 'FromLastModified' | 'FromStored'
): { entityId?: string; category?: ElementCategory } {
  if (!binding) return {};
  if (binding === 'FromTrigger') {
    const trigFx = ctx.triggeringEffect?.effect;
    if (trigFx?.entityId) {
      const cat =
        trigFx.type === 'Buff' || trigFx.type === 'Barrier' || trigFx.type === 'Item' || trigFx.type === 'Field'
          ? (trigFx.type as ElementCategory)
          : undefined;
      return { entityId: trigFx.entityId, category: cat };
    }
    if (state.lastModifiedElement) {
      return {
        entityId: state.lastModifiedElement.defId,
        category: state.lastModifiedElement.category,
      };
    }
    return {};
  }
  if (binding === 'FromLastModified') {
    return state.lastModifiedElement
      ? {
          entityId: state.lastModifiedElement.defId,
          category: state.lastModifiedElement.category,
        }
      : {};
  }
  if (binding === 'FromStored') {
    const entry = el.storage.find((s) => s.kind === 'entity' || s.kind === 'element');
    return entry ? { entityId: entry.value } : {};
  }
  return {};
}

function applyDynamicBindings(
  baseFx: EffectDefinition,
  bindings: DynamicEffectBindings | undefined,
  state: BattleState,
  el: ActiveElementInstance,
  ctx: TriggerContext,
  trigCaster?: BattleCharacter,
  trigTarget?: BattleCharacter
): EffectDefinition {
  if (!bindings) return baseFx;
  const cloned = { ...baseFx };
  const trigFx = ctx.triggeringEffect?.effect;

  if (bindings.type === 'FromTrigger' && trigFx) cloned.type = trigFx.type;
  if (bindings.operation === 'FromTrigger' && trigFx?.operation) cloned.operation = trigFx.operation;
  if (bindings.force === 'FromTrigger' && trigFx?.force) cloned.force = trigFx.force;
  if (bindings.secondaryForce === 'FromTrigger' && trigFx?.secondaryForce) {
    cloned.secondaryForce = trigFx.secondaryForce;
  }
  if (bindings.denial === 'FromTrigger' && trigFx?.denial) cloned.denial = trigFx.denial;
  if (bindings.protection === 'FromTrigger' && trigFx?.protection) cloned.protection = trigFx.protection;
  if (bindings.statusKey === 'FromTrigger' && trigFx?.statusKey) cloned.statusKey = trigFx.statusKey;

  if (bindings.entityId) {
    const resolved = resolveEntityBindingId(state, el, ctx, bindings.entityId);
    if (resolved.entityId) cloned.entityId = resolved.entityId;
    if (bindings.entityId === 'FromLastModified' && resolved.category && !bindings.type) {
      cloned.type = resolved.category;
    }
  }

  const trigPrio = ctx.triggeringEffect?.priority ?? ctx.triggeringAction?.priority;
  const trigAcc = ctx.triggeringEffect?.effect.accuracy;
  if (bindings.priorityFormula) {
    cloned.priority = evaluateFormula(state, bindings.priorityFormula, el, ctx.intensity, trigCaster, trigTarget, {
      triggerPriority: trigPrio,
      triggerAccuracy: trigAcc,
    });
  }
  if (bindings.accuracyFormula) {
    cloned.accuracy = Math.max(
      0,
      Math.min(
        100,
        evaluateFormula(state, bindings.accuracyFormula, el, ctx.intensity, trigCaster, trigTarget, {
          triggerPriority: trigPrio,
          triggerAccuracy: trigAcc,
        })
      )
    );
  }
  if (bindings.durationFormula) {
    cloned.durationInTurns = Math.max(
      0,
      evaluateFormula(state, bindings.durationFormula, el, ctx.intensity, trigCaster, trigTarget, {
        triggerPriority: trigPrio,
        triggerAccuracy: trigAcc,
      })
    );
  }
  return cloned;
}

function applyMetaPatchToEffectDef(
  sourceFx: EffectDefinition,
  patch: MetaEffectPatch,
  state: BattleState,
  el: ActiveElementInstance,
  ctx: TriggerContext
): EffectDefinition {
  const next = { ...sourceFx };
  if (patch.type !== undefined) next.type = patch.type;
  if (patch.operation !== undefined) next.operation = patch.operation;
  if (patch.force !== undefined) next.force = patch.force;
  if (patch.secondaryForce !== undefined) next.secondaryForce = patch.secondaryForce;
  if (patch.denial !== undefined) next.denial = patch.denial;
  if (patch.protection !== undefined) next.protection = patch.protection;
  if (patch.statusKey !== undefined) next.statusKey = patch.statusKey;
  if (patch.accuracy !== undefined) next.accuracy = Math.max(0, Math.min(100, patch.accuracy));
  if (patch.durationInTurns !== undefined) next.durationInTurns = patch.durationInTurns;
  if (patch.entityBinding) {
    const resolved = resolveEntityBindingId(state, el, ctx, patch.entityBinding);
    if (resolved.entityId) next.entityId = resolved.entityId;
  } else if (patch.entityId !== undefined) {
    next.entityId = patch.entityId;
  }
  return next;
}

function computePatchedIntensity(
  curIntensity: number,
  patch: MetaEffectPatch,
  state: BattleState,
  el: ActiveElementInstance,
  ctx: TriggerContext,
  trigCaster?: BattleCharacter,
  trigTarget?: BattleCharacter
): number {
  if (!patch.intensityFormula) return curIntensity;
  const val = evaluateFormula(state, patch.intensityFormula, el, ctx.intensity, trigCaster, trigTarget, {
    triggerPriority: ctx.triggeringEffect?.priority ?? ctx.triggeringAction?.priority,
    triggerAccuracy: ctx.triggeringEffect?.effect.accuracy,
  });
  const op = patch.intensityOperation ?? 'set';
  if (op === 'add') return curIntensity + val;
  if (op === 'multiplyPercent') return Math.floor((curIntensity * val) / 100);
  return val;
}

function fireTriggers(tc: TurnContext, ctx: TriggerContext) {
  const elements = getAllActiveElements(tc.state);
  const passive = isPassiveTrigger(ctx.event);
  const baseChain =
    ctx.triggerChain ??
    ctx.triggeringEffect?.triggerChain ??
    ctx.triggeringAction?.triggerChain ??
    [];

  for (const el of elements) {
    for (const rule of el.triggers) {
      if (rule.event !== ctx.event) continue;

      const ruleKey = `${el.instanceId}:${rule.id}`;
      // Cycle guard: allow arbitrarily long trigger chains, break only if THIS rule already exists on the chain
      if (baseChain.includes(ruleKey) || tc.activeTriggerStack.includes(ruleKey)) continue;
      if (
        el.maxUsesPerBattle !== undefined &&
        el.maxUsesPerBattle > 0 &&
        (el.usesRemaining ?? 0) <= 0
      ) {
        continue;
      }

      if (ctx.event !== 'ActionGenerating' && el.holderId !== 'FIELD') {
        const ownerId = el.holderId;
        if (passive && ctx.targetId !== ownerId) continue;
        if (!passive && ctx.casterId !== ownerId) continue;
      }

      const allMet = rule.conditions.every((cond) => checkCondition(tc.state, cond, el, ctx));
      if (!allMet) continue;

      const nextChain = [...baseChain, ruleKey];
      const trigCaster = ctx.casterId ? tc.state.characters[ctx.casterId] : undefined;
      const trigTarget = ctx.targetId ? tc.state.characters[ctx.targetId] : undefined;
      const holderChar =
        el.holderId !== 'FIELD' ? tc.state.characters[el.holderId] : trigCaster ?? trigTarget;
      const storedChar =
        el.storage[0]?.kind === 'character' ? tc.state.characters[el.storage[0].value] : undefined;

      tc.activeTriggerStack.push(ruleKey);
      try {
        for (const reaction of rule.reactions) {
          switch (reaction.kind) {
            case 'dispatchEffect': {
              const fxDef = applyDynamicBindings(
                reaction.effect,
                reaction.dynamicBindings,
                tc.state,
                el,
                ctx,
                trigCaster,
                trigTarget
              );
              const trigPrio = ctx.triggeringEffect?.priority ?? ctx.triggeringAction?.priority;
              const trigAcc = ctx.triggeringEffect?.effect.accuracy;
              const computedIntensity = reaction.intensityFormula
                ? evaluateFormula(
                    tc.state,
                    reaction.intensityFormula,
                    el,
                    ctx.intensity,
                    trigCaster,
                    trigTarget,
                    {
                      triggerPriority: trigPrio,
                      triggerAccuracy: trigAcc,
                      decision: ctx.triggeringEffect?.decision ?? ctx.triggeringAction?.decision,
                    }
                  )
                : fxDef.intensity * el.charges;

              if (reaction.intensityFormula && computedIntensity <= 0 && (fxDef.type === 'Damage' || fxDef.type === 'Heal' || fxDef.type === 'Buff' || fxDef.type === 'Barrier')) {
                continue;
              }

              if (!holderChar) continue;
              const targetList = resolveTargets(
                tc.state,
                tc.rng,
                fxDef.target,
                holderChar,
                holderChar,
                trigTarget ?? holderChar,
                {
                  triggerCaster: trigCaster,
                  triggerTarget: trigTarget,
                  storedTarget: storedChar,
                }
              );
              const casterList = resolveTargets(
                tc.state,
                tc.rng,
                fxDef.caster,
                holderChar,
                holderChar,
                trigTarget ?? holderChar,
                {
                  triggerCaster: trigCaster,
                  triggerTarget: trigTarget,
                  storedTarget: storedChar,
                }
              );

              for (const c of casterList) {
                for (const t of targetList) {
                  tc.eventQueue.push({
                    instanceId: nextId(tc.state, 'fx'),
                    sourceName: el.name,
                    sourceIcon: el.icon,
                    sourceDefId: el.defId,
                    sourceElementInstanceId: el.instanceId,
                    effect: fxDef,
                    casterId: c.instanceId,
                    targetId: t.instanceId,
                    priority: (ctx.triggeringEffect?.priority ?? ctx.triggeringAction?.priority ?? el.priority) + 1 + fxDef.priority,
                    intensity: computedIntensity,
                    failed: false,
                    triggerChain: nextChain,
                    intensityFrozen: true,
                  });
                }
              }
              break;
            }

            case 'mutateTriggering': {
              const p = reaction.patch;
              if (ctx.triggeringEffect) {
                const ev = ctx.triggeringEffect;
                evaluateEffectDefinitionFormula(tc.state, ev);
                ev.effect = applyMetaPatchToEffectDef(ev.effect, p, tc.state, el, ctx);
                if (p.priorityDelta) ev.priority += p.priorityDelta;
                if (p.caster && holderChar) {
                  const resolvedC = resolveTargets(tc.state, tc.rng, p.caster, holderChar, holderChar, trigTarget ?? holderChar, {
                    triggerCaster: trigCaster,
                    triggerTarget: trigTarget,
                    storedTarget: storedChar,
                  })[0];
                  if (resolvedC) {
                    ev.casterId = resolvedC.instanceId;
                    ctx.casterId = resolvedC.instanceId;
                  }
                }
                if (p.target && holderChar) {
                  const resolvedT = resolveTargets(tc.state, tc.rng, p.target, holderChar, holderChar, trigTarget ?? holderChar, {
                    triggerCaster: trigCaster,
                    triggerTarget: trigTarget,
                    storedTarget: storedChar,
                  })[0];
                  if (resolvedT) {
                    ev.targetId = resolvedT.instanceId;
                    ctx.targetId = resolvedT.instanceId;
                    ev.redirectedBy = el.name;
                  }
                }
                if (p.intensityFormula) {
                  ev.intensity = computePatchedIntensity(ev.intensity, p, tc.state, el, ctx, trigCaster, trigTarget);
                  ev.intensityFrozen = true;
                  ctx.intensity = ev.intensity;
                }
                if (p.cancel) {
                  ev.failed = true;
                  ev.failReason = p.failReason || `Countered by ${el.name}`;
                }
              } else if (ctx.triggeringAction) {
                const act = ctx.triggeringAction;
                if (p.actionClass) act.actionClass = p.actionClass;
                if (p.actionType) act.actionType = p.actionType;
                if (p.actionStyle) act.actionStyle = p.actionStyle;
                if (p.priorityDelta) act.priority += p.priorityDelta;
                if (p.ignoreProtection) act.ignoredProtections.push(p.ignoreProtection);
                if (p.caster && holderChar) {
                  const resolvedC = resolveTargets(tc.state, tc.rng, p.caster, holderChar, holderChar, trigTarget ?? holderChar, {
                    triggerCaster: trigCaster,
                    triggerTarget: trigTarget,
                    storedTarget: storedChar,
                  })[0];
                  if (resolvedC) {
                    act.casterId = resolvedC.instanceId;
                    ctx.casterId = resolvedC.instanceId;
                  }
                }
                if (p.target && holderChar) {
                  const resolvedT = resolveTargets(tc.state, tc.rng, p.target, holderChar, holderChar, trigTarget ?? holderChar, {
                    triggerCaster: trigCaster,
                    triggerTarget: trigTarget,
                    storedTarget: storedChar,
                  })[0];
                  if (resolvedT) {
                    act.targetId = resolvedT.instanceId;
                    ctx.targetId = resolvedT.instanceId;
                  }
                }
                for (const childFx of act.effects) {
                  evaluateEffectDefinitionFormula(tc.state, childFx);
                  childFx.effect = applyMetaPatchToEffectDef(childFx.effect, p, tc.state, el, ctx);
                  if (p.caster) childFx.casterId = act.casterId;
                  if (p.target && childFx.effect.target === 'Aim') childFx.targetId = act.targetId;
                  if (p.intensityFormula) {
                    childFx.intensity = computePatchedIntensity(childFx.intensity, p, tc.state, el, ctx, trigCaster, trigTarget);
                    childFx.intensityFrozen = true;
                  }
                }
                if (p.cancel) {
                  act.denied = true;
                  act.failReason = p.failReason || `Countered by ${el.name}`;
                }
              }
              break;
            }

            case 'cloneTriggering': {
              if (!holderChar) continue;
              const p = reaction.patch;

              const enqueueClonedEffect = (baseEv: QueuedEffect) => {
                const tempCopy = { ...baseEv };
                evaluateEffectDefinitionFormula(tc.state, tempCopy);
                const patchedFx = applyMetaPatchToEffectDef(baseEv.effect, p, tc.state, el, ctx);
                const casters = p.caster
                  ? resolveTargets(tc.state, tc.rng, p.caster, holderChar, holderChar, trigTarget ?? holderChar, {
                      triggerCaster: trigCaster,
                      triggerTarget: trigTarget,
                      storedTarget: storedChar,
                    })
                  : [tc.state.characters[baseEv.casterId]].filter(Boolean);
                const targets = p.target
                  ? resolveTargets(tc.state, tc.rng, p.target, holderChar, holderChar, trigTarget ?? holderChar, {
                      triggerCaster: trigCaster,
                      triggerTarget: trigTarget,
                      storedTarget: storedChar,
                    })
                  : [tc.state.characters[baseEv.targetId]].filter(Boolean);

                const nextIntensity = p.intensityFormula
                  ? computePatchedIntensity(tempCopy.intensity, p, tc.state, el, ctx, trigCaster, trigTarget)
                  : tempCopy.intensity;

                for (const c of casters) {
                  for (const t of targets) {
                    tc.eventQueue.push({
                      instanceId: nextId(tc.state, 'fx'),
                      sourceName: `${baseEv.sourceName} (${el.name})`,
                      sourceIcon: el.icon,
                      sourceDefId: el.defId,
                      sourceElementInstanceId: el.instanceId,
                      actionClass: p.actionClass ?? baseEv.actionClass,
                      actionType: p.actionType ?? baseEv.actionType,
                      actionStyle: p.actionStyle ?? baseEv.actionStyle,
                      effect: patchedFx,
                      casterId: c.instanceId,
                      targetId: t.instanceId,
                      priority: baseEv.priority + 1 + (p.priorityDelta ?? 0),
                      intensity: nextIntensity,
                      failed: false,
                      triggerChain: nextChain,
                      intensityFrozen: true,
                    });
                  }
                }
              };

              if (ctx.triggeringEffect) {
                enqueueClonedEffect(ctx.triggeringEffect);
              } else if (ctx.triggeringAction) {
                for (const childFx of ctx.triggeringAction.effects) {
                  enqueueClonedEffect(childFx);
                }
              }
              break;
            }

            case 'logAnnouncement': {
              const msg = reaction.message
                .replace(/\{caster\}/g, trigCaster?.name ?? holderChar?.name ?? 'Unknown')
                .replace(/\{target\}/g, trigTarget?.name ?? holderChar?.name ?? 'Unknown')
                .replace(/\{value\}/g, String(ctx.intensity))
                .replace(/\{element\}/g, tc.state.lastModifiedElement?.name ?? el.name);
              recordStep(
                tc,
                'trigger',
                (ctx.triggeringEffect?.priority ?? ctx.triggeringAction?.priority ?? el.priority) + 1,
                el.icon,
                msg,
                { casterId: ctx.casterId, targetId: ctx.targetId }
              );
              break;
            }

            case 'modifyEventIntensity': {
              const val = evaluateFormula(tc.state, reaction.formula, el, ctx.intensity, trigCaster, trigTarget);
              const applyMod = (cur: number): number => {
                if (reaction.operation === 'add') return cur + val;
                if (reaction.operation === 'multiplyPercent') return Math.floor((cur * val) / 100);
                return val;
              };
              if (ctx.triggeringEffect) {
                evaluateEffectDefinitionFormula(tc.state, ctx.triggeringEffect);
                ctx.triggeringEffect.intensity = applyMod(ctx.triggeringEffect.intensity);
                ctx.triggeringEffect.intensityFrozen = true;
                ctx.intensity = ctx.triggeringEffect.intensity;
              } else if (ctx.triggeringAction) {
                for (const childFx of ctx.triggeringAction.effects) {
                  evaluateEffectDefinitionFormula(tc.state, childFx);
                  childFx.intensity = applyMod(childFx.intensity);
                  childFx.intensityFrozen = true;
                }
              }
              break;
            }

            case 'cancelEvent': {
              if (ctx.triggeringAction) {
                ctx.triggeringAction.denied = true;
                ctx.triggeringAction.failReason = reaction.reason || `Countered by ${el.name}`;
              } else if (ctx.triggeringEffect) {
                ctx.triggeringEffect.failed = true;
                ctx.triggeringEffect.failReason = reaction.reason || `Countered by ${el.name}`;
              }
              break;
            }

            case 'redirectEvent': {
              const newTarget =
                reaction.newTarget === 'Holder'
                  ? el.holderId
                  : reaction.newTarget === 'TriggerCaster'
                  ? ctx.casterId
                  : ctx.targetId;
              if (!newTarget || !tc.state.characters[newTarget]) break;
              if (ctx.triggeringAction) {
                ctx.triggeringAction.targetId = newTarget;
                for (const childFx of ctx.triggeringAction.effects) {
                  if (childFx.effect.target === 'Aim') childFx.targetId = newTarget;
                }
              } else if (ctx.triggeringEffect) {
                ctx.triggeringEffect.targetId = newTarget;
                ctx.triggeringEffect.redirectedBy = el.name;
              }
              break;
            }

            case 'ignoreProtection': {
              if (ctx.triggeringAction) {
                ctx.triggeringAction.ignoredProtections.push(reaction.protection);
              }
              break;
            }

            case 'generateAction': {
              const actCaster =
                reaction.casterTarget === 'Holder'
                  ? holderChar
                  : reaction.casterTarget === 'TriggerCaster'
                  ? trigCaster
                  : trigTarget;
              const actAim =
                reaction.aimTarget === 'Holder'
                  ? holderChar
                  : reaction.aimTarget === 'TriggerCaster'
                  ? trigCaster
                  : reaction.aimTarget === 'StoredTarget' && el.storage[0]?.kind === 'character'
                  ? tc.state.characters[el.storage[0].value]
                  : trigTarget;

              const resolvedAim = actAim && actAim.alive ? actAim : actCaster;

              if (actCaster && actCaster.alive && resolvedAim) {
                const generated = buildActionQueueItems(
                  tc.state,
                  tc.rng,
                  reaction.action,
                  actCaster,
                  resolvedAim,
                  0,
                  el.name,
                  el.defId,
                  undefined,
                  {
                    triggerChain: nextChain,
                    triggerContextSnapshot: {
                      intensity: ctx.intensity,
                      casterId: ctx.casterId,
                      targetId: ctx.targetId,
                      priority: ctx.triggeringEffect?.priority ?? ctx.triggeringAction?.priority,
                      accuracy: ctx.triggeringEffect?.effect.accuracy,
                      decision: ctx.triggeringEffect?.decision ?? ctx.triggeringAction?.decision,
                    },
                  }
                );
                tc.orderedActions.push(...generated);
              }
              break;
            }

            case 'storageOp': {
              if (reaction.op === 'add') {
                if (reaction.source === 'LastModifiedElement') {
                  const lm = tc.state.lastModifiedElement;
                  if (lm) {
                    el.storage.push({ kind: 'entity', value: lm.defId, label: lm.name });
                  }
                } else {
                  const val =
                    reaction.source === 'TriggerCaster'
                      ? ctx.casterId
                      : reaction.source === 'TriggerTarget'
                      ? ctx.targetId
                      : ctx.triggeringEffect?.effect.entityId;
                  if (val) {
                    el.storage.push({
                      kind: reaction.source === 'TriggerElementId' ? 'entity' : 'character',
                      value: val,
                    });
                  }
                }
              } else {
                el.storage.pop();
              }
              break;
            }

            case 'setCharges': {
              const val = evaluateFormula(tc.state, reaction.formula, el, ctx.intensity, trigCaster, trigTarget);
              el.charges = reaction.operation === 'add' ? el.charges + val : val;
              if (el.charges <= 0) {
                fadeElement(tc, el, (ctx.triggeringEffect?.priority ?? 10) + 1);
              }
              break;
            }

            case 'setVar': {
              if (!el.vars) el.vars = {};
              const key = (reaction.varKey || 'counter').trim() || 'counter';
              const val =
                reaction.operation === 'reset'
                  ? 0
                  : reaction.formula
                  ? evaluateFormula(
                      tc.state,
                      reaction.formula,
                      el,
                      ctx.intensity,
                      trigCaster,
                      trigTarget,
                      {
                        triggerPriority: ctx.triggeringEffect?.priority ?? ctx.triggeringAction?.priority,
                        triggerAccuracy: ctx.triggeringEffect?.effect.accuracy,
                      }
                    )
                  : 0;
              if (reaction.operation === 'reset') {
                el.vars[key] = 0;
              } else if (reaction.operation === 'set') {
                el.vars[key] = val;
              } else if (reaction.operation === 'add') {
                el.vars[key] = (el.vars[key] ?? 0) + val;
              } else if (reaction.operation === 'subtract') {
                el.vars[key] = (el.vars[key] ?? 0) - val;
              }
              break;
            }
          }
        }
        if (el.maxUsesPerBattle !== undefined && el.maxUsesPerBattle > 0) {
          el.usesRemaining = Math.max(0, (el.usesRemaining ?? 1) - 1);
          if (el.usesRemaining <= 0) {
            recordStep(
              tc,
              'effect',
              (ctx.triggeringEffect?.priority ?? ctx.triggeringAction?.priority ?? 10) + 1,
              el.icon,
              `"${el.name}" spent all uses for this battle (recharges next battle).`,
              { casterId: el.holderId !== 'FIELD' ? el.holderId : undefined }
            );
            const itemDef = findElementDef(tc.db, el.category, el.defId);
            if (itemDef?.itemConfig?.consumeOnExhaust) {
              fadeElement(tc, el, (ctx.triggeringEffect?.priority ?? 10) + 1);
            }
          }
        }
      } finally {
        tc.activeTriggerStack.pop();
      }
    }
  }
}

function applyForceStatOperation(
  mapTarget: Record<AtomicForce, number>,
  mapCaster: Record<AtomicForce, number>,
  targetOtherReverse: Record<AtomicForce, number>,
  force: Force,
  secondaryForce: Force | undefined,
  op: ElementChanger,
  intensity: number
): number {
  const primaries = expandForce(force);
  const secondaries = expandForce(secondaryForce ?? force);
  let netApplied = 0;

  for (let i = 0; i < primaries.length; i++) {
    const f1 = primaries[i];
    const f2 = secondaries[i % secondaries.length];

    switch (op) {
      case 'Add': {
        const delta = secondaryForce ? Math.floor((mapTarget[f2] * intensity) / 100) : intensity;
        mapTarget[f1] += delta;
        netApplied = delta;
        break;
      }
      case 'Remove': {
        const delta = secondaryForce ? Math.floor((mapTarget[f2] * intensity) / 100) : intensity;
        mapTarget[f1] -= delta;
        netApplied = -delta;
        break;
      }
      case 'Steal': {
        let amt = Math.min(Math.max(0, mapTarget[f1]), intensity);
        mapTarget[f1] -= amt;
        mapCaster[f2] += amt;
        netApplied = amt;
        break;
      }
      case 'GiveAway': {
        let amt = Math.min(Math.max(0, mapCaster[f1]), intensity);
        mapCaster[f1] -= amt;
        mapTarget[f2] += amt;
        netApplied = amt;
        break;
      }
      case 'Replace': {
        mapTarget[f1] = secondaryForce ? Math.floor((mapTarget[f2] * intensity) / 100) : intensity;
        netApplied = mapTarget[f1];
        break;
      }
      case 'Swap': {
        const tmp = mapTarget[f1];
        mapTarget[f1] = mapCaster[f2];
        mapCaster[f2] = tmp;
        break;
      }
      case 'Convert': {
        const amt = Math.min(Math.max(0, mapTarget[f1]), intensity);
        mapTarget[f1] -= amt;
        mapTarget[f2] += amt;
        break;
      }
      case 'Invert':
        mapTarget[f1] *= -1;
        break;
      case 'Reverse': {
        const amt = Math.min(Math.max(0, mapTarget[f1]), intensity);
        mapTarget[f1] -= amt;
        targetOtherReverse[f2] += amt;
        break;
      }
    }
  }
  return netApplied;
}

function applyEnumCounterOp<K extends string>(
  targetMap: Record<K, number>,
  casterMap: Record<K, number>,
  reverseMap: Record<K, number>,
  key1: K,
  key2: K,
  op: ElementChanger,
  intensity: number
) {
  switch (op) {
    case 'Add':
      targetMap[key1] += key1 !== key2 ? Math.floor((targetMap[key2] * intensity) / 100) : intensity;
      break;
    case 'Remove':
      targetMap[key1] -= key1 !== key2 ? Math.floor((targetMap[key2] * intensity) / 100) : intensity;
      if (targetMap[key1] < 0) targetMap[key1] = 0;
      break;
    case 'Steal': {
      const amt = Math.min(Math.max(0, targetMap[key1]), intensity);
      targetMap[key1] -= amt;
      casterMap[key2] += amt;
      break;
    }
    case 'GiveAway': {
      const amt = Math.min(Math.max(0, casterMap[key1]), intensity);
      casterMap[key1] -= amt;
      targetMap[key2] += amt;
      break;
    }
    case 'Replace':
      targetMap[key1] = key1 !== key2 ? Math.floor((targetMap[key2] * intensity) / 100) : intensity;
      break;
    case 'Swap': {
      const tmp = targetMap[key1];
      targetMap[key1] = casterMap[key2];
      casterMap[key2] = tmp;
      break;
    }
    case 'Convert': {
      const amt = Math.min(Math.max(0, targetMap[key1]), intensity);
      targetMap[key1] -= amt;
      targetMap[key2] += amt;
      break;
    }
    case 'Invert':
      targetMap[key1] *= -1;
      break;
    case 'Reverse': {
      const amt = Math.min(Math.max(0, targetMap[key1]), intensity);
      targetMap[key1] -= amt;
      reverseMap[key2] += amt;
      break;
    }
  }
}

function applyStatusOp(
  target: BattleCharacter,
  caster: BattleCharacter,
  key1: StatusKey,
  key2: StatusKey,
  op: ElementChanger,
  intensity: number
) {
  switch (op) {
    case 'Add':
      target.status[key1] += key1 !== key2 ? Math.floor((target.status[key2] * intensity) / 100) : intensity;
      break;
    case 'Remove':
      target.status[key1] -= key1 !== key2 ? Math.floor((target.status[key2] * intensity) / 100) : intensity;
      break;
    case 'Steal': {
      const amt = Math.min(Math.max(0, target.status[key1]), intensity);
      target.status[key1] -= amt;
      caster.status[key2] += amt;
      break;
    }
    case 'GiveAway': {
      const amt = Math.min(Math.max(0, caster.status[key1]), intensity);
      caster.status[key1] -= amt;
      target.status[key2] += amt;
      break;
    }
    case 'Replace':
      target.status[key1] = key1 !== key2 ? Math.floor((target.status[key2] * intensity) / 100) : intensity;
      break;
    case 'Swap': {
      const tmp = target.status[key1];
      target.status[key1] = caster.status[key2];
      caster.status[key2] = tmp;
      break;
    }
    case 'Convert': {
      const amt = Math.min(Math.max(0, target.status[key1]), intensity);
      target.status[key1] -= amt;
      target.status[key2] += amt;
      break;
    }
    case 'Invert':
      target.status[key1] *= -1;
      break;
  }

  for (const ch of [target, caster]) {
    if (ch.status.Current_Life > ch.status.Maximum_Life) {
      ch.status.Current_Life = ch.status.Maximum_Life;
    }
  }
}

function fadeElement(tc: TurnContext, el: ActiveElementInstance, priority: number) {
  tc.state.lastModifiedElement = {
    defId: el.defId,
    category: el.category,
    name: el.name,
    charges: el.charges,
    instanceId: el.instanceId,
  };
  // Remove from holder or activeFields
  if (el.category === 'Field') {
    const idx = tc.state.activeFields.findIndex((f) => f.instanceId === el.instanceId);
    if (idx === -1) return;
    tc.state.activeFields.splice(idx, 1);
  } else {
    const holder = tc.state.characters[el.holderId];
    if (!holder) return;
    const list = getElementList(tc.state, holder, el.category);
    const idx = list.findIndex((item) => item.instanceId === el.instanceId);
    if (idx === -1) return;
    list.splice(idx, 1);
  }

  // Enqueue modifier reversals
  for (const mod of el.appliedModifiers) {
    const t = tc.state.characters[mod.targetId];
    if (!t || !t.alive) continue;
    tc.eventQueue.push({
      instanceId: nextId(tc.state, 'fx'),
      sourceName: `${el.name} (fading)`,
      sourceIcon: el.icon,
      sourceDefId: el.defId,
      effect: {
        ...mod.effect,
        operation: mod.effect.operation === 'Remove' ? 'Add' : 'Remove',
      },
      casterId: el.casterId,
      targetId: mod.targetId,
      priority,
      intensity: Math.abs(mod.appliedIntensity),
      failed: false,
      isFadingReversal: true,
    });
  }

  recordStep(tc, 'fade', priority - 1, el.icon, `${el.name} faded from ${el.holderId === 'FIELD' ? 'the battlefield' : tc.state.characters[el.holderId]?.name ?? 'target'}.`, {
    casterId: el.holderId !== 'FIELD' ? el.holderId : undefined,
  });
}

function enqueueDeathIfLethal(tc: TurnContext, target: BattleCharacter, casterId: string, sourceName: string, sourceIcon: string, priority: number) {
  if (!target.alive) return;
  if (target.status.Current_Life <= target.status.Minimum_Life) {
    target.status.Current_Life = target.status.Minimum_Life;
    tc.eventQueue.push({
      instanceId: nextId(tc.state, 'fx'),
      sourceName,
      sourceIcon,
      effect: {
        id: 'fx_death',
        type: 'LifeState',
        classification: 'Instant',
        order: 0,
        absolutePriority: true,
        priority,
        absoluteChance: true,
        chance: 100,
        accuracy: 100,
        caster: 'Caster',
        target: 'Aim',
        decisionBound: 0,
        intensity: 0,
      },
      casterId,
      targetId: target.instanceId,
      priority,
      intensity: 0,
      failed: false,
    });
  }
}

function applyElementInstanceEffects(
  tc: TurnContext,
  el: ActiveElementInstance,
  addedCharges: number,
  priority: number
) {
  const def = findElementDef(tc.db, el.category, el.defId);
  if (!def) return;

  for (const fxDef of def.effects) {
    if (fxDef.classification === 'Instant' || fxDef.classification === 'Modifier') {
      const mult = fxDef.classification === 'Instant' ? el.charges : addedCharges;
      const targets =
        el.category === 'Field'
          ? tc.state.livingIds.map((id) => tc.state.characters[id]).filter(Boolean)
          : [tc.state.characters[el.holderId]].filter(Boolean);

      for (const t of targets) {
        const appliedInt = fxDef.intensity * mult;
        tc.eventQueue.push({
          instanceId: nextId(tc.state, 'fx'),
          sourceName: el.name,
          sourceIcon: el.icon,
          sourceDefId: el.defId,
          sourceElementInstanceId: el.instanceId,
          effect: fxDef,
          casterId: el.casterId,
          targetId: t.instanceId,
          priority: priority + fxDef.priority,
          intensity: appliedInt,
          failed: false,
        });
        if (fxDef.classification === 'Modifier') {
          el.appliedModifiers.push({
            effect: fxDef,
            appliedIntensity: appliedInt,
            targetId: t.instanceId,
          });
        }
      }
    }
  }
}

function addElementToTarget(
  tc: TurnContext,
  def: ElementDef,
  caster: BattleCharacter,
  target: BattleCharacter,
  charges: number,
  extraDuration: number,
  priority: number,
  extraMeta?: { equipped?: boolean }
): ActiveElementInstance {
  const list = getElementList(tc.state, target, def.category);

  if (def.unique) {
    const existingGlobal: ActiveElementInstance[] = [];
    for (const cId of tc.state.livingIds) {
      const c = tc.state.characters[cId];
      for (const item of getElementList(tc.state, c, def.category)) {
        if (item.defId === def.id && !(item.holderId === target.instanceId)) {
          existingGlobal.push(item);
        }
      }
    }
    if (def.category === 'Field') {
      for (const f of tc.state.activeFields) {
        if (f.defId === def.id) existingGlobal.push(f);
      }
    }
    for (const prev of existingGlobal) {
      fadeElement(tc, prev, priority + 1);
    }
  }

  const existing = list.find((e) => e.defId === def.id);
  const newDuration = extraDuration > 0 ? def.duration + extraDuration : def.duration;

  if (existing) {
    const added = def.stackable ? charges : 0;
    if (def.stackable) existing.charges += charges;
    if (newDuration > existing.duration) existing.duration = newDuration;
    tc.state.lastModifiedElement = {
      defId: existing.defId,
      category: existing.category,
      name: existing.name,
      charges: existing.charges,
      instanceId: existing.instanceId,
    };
    applyElementInstanceEffects(tc, existing, added, priority);
    return existing;
  }

  const usesPerBattle =
    def.category === 'Item' && def.itemConfig?.usesPerBattle && def.itemConfig.usesPerBattle > 0
      ? def.itemConfig.usesPerBattle
      : undefined;

  const instance: ActiveElementInstance = {
    instanceId: nextId(tc.state, 'el'),
    defId: def.id,
    category: def.category,
    name: def.name,
    icon: def.icon,
    charges,
    duration: newDuration,
    stackable: def.stackable,
    permanent: def.permanent,
    unique: def.unique,
    casterId: caster.instanceId,
    holderId: def.category === 'Field' ? 'FIELD' : target.instanceId,
    priority,
    storage: [],
    vars: {},
    appliedModifiers: [],
    triggers: structuredClone(def.triggers),
    periodicEffects: def.effects.filter((e) => e.classification === 'Periodic'),
    equipped: extraMeta?.equipped,
    maxUsesPerBattle: usesPerBattle,
    usesRemaining: usesPerBattle,
  };

  list.push(instance);
  tc.state.lastModifiedElement = {
    defId: instance.defId,
    category: instance.category,
    name: instance.name,
    charges: instance.charges,
    instanceId: instance.instanceId,
  };
  applyElementInstanceEffects(tc, instance, charges, priority);
  return instance;
}

function createCharacterFromMinion(
  state: BattleState,
  def: MinionDef,
  team: TeamSide,
  master: BattleCharacter,
  aim: BattleCharacter
): BattleCharacter {
  const id = nextId(state, 'min');
  return {
    instanceId: id,
    kind: 'Minion',
    defId: def.id,
    team,
    name: def.name,
    title: def.title,
    icon: def.icon,
    alive: true,
    age: 0,
    masterId: master.instanceId,
    aimId: aim.instanceId,
    act: 'Q',
    decision: 0,
    status: {
      Maximum_Life: def.stats.maximumLife,
      Current_Life: def.stats.currentLife,
      Minimum_Life: def.stats.minimumLife,
      Speed: def.stats.speed,
    },
    bonus: emptyForceRecord(),
    power: emptyForceRecord(),
    resistance: emptyForceRecord(),
    vulnerability: emptyForceRecord(),
    denial: emptyDenialRecord(),
    protection: emptyProtectionRecord(),
    buffs: [],
    barriers: [],
    items: [],
    minionAction: structuredClone(def.action),
  };
}

function resolveNextAction(tc: TurnContext) {
  tc.orderedActions.sort((a, b) => b.priority - a.priority);
  const act = tc.orderedActions.shift();
  if (!act) return;

  const caster = tc.state.characters[act.casterId];
  const initialTarget = tc.state.characters[act.targetId];
  if (!caster || !caster.alive || !initialTarget) return;

  // Fire projection triggers (may modify intensity, cancel, redirect, ignoreProtection)
  fireTriggers(tc, {
    event: 'ProjectingAction',
    triggeringAction: act,
    casterId: act.casterId,
    targetId: act.targetId,
    intensity: 0,
  });
  fireTriggers(tc, {
    event: 'BeingProjected',
    triggeringAction: act,
    casterId: act.casterId,
    targetId: act.targetId,
    intensity: 0,
  });

  const target = tc.state.characters[act.targetId];
  const effectiveCaster = tc.state.characters[act.casterId] ?? caster;

  // Check caster Denials
  if (!act.denied) {
    const isAllyTarget = effectiveCaster.team === target.team;
    if (effectiveCaster.denial.Sabotage > 0 && isAllyTarget) {
      act.denied = true;
      act.failReason = 'Sabotage';
    } else if (effectiveCaster.denial.Fear > 0 && !isAllyTarget) {
      act.denied = true;
      act.failReason = 'Fear';
    } else {
      const { denials } = getBlockingTaxonomy(act.actionClass, act.actionType, act.actionStyle);
      for (const d of denials) {
        if (effectiveCaster.denial[d] > 0) {
          act.denied = true;
          act.failReason = d;
          break;
        }
      }
    }
  }

  // Check target alive & target Protections
  if (!act.denied) {
    if (!target || !target.alive) {
      act.denied = true;
      act.failReason = 'Death';
    } else {
      const ignoreAll = act.ignoredProtections.includes('All');
      const isIgnored = (p: Protection) => ignoreAll || act.ignoredProtections.includes(p);
      const isAllyCaster = effectiveCaster.team === target.team;

      if (target.protection.Hostility > 0 && isAllyCaster && !isIgnored('Hostility')) {
        act.denied = true;
        act.failReason = 'Hostility';
      } else if (target.protection.Hiding > 0 && !isAllyCaster && !isIgnored('Hiding')) {
        act.denied = true;
        act.failReason = 'Hiding';
      } else {
        const { protections } = getBlockingTaxonomy(act.actionClass, act.actionType, act.actionStyle);
        for (const p of protections) {
          if (target.protection[p] > 0 && !isIgnored(p)) {
            act.denied = true;
            act.failReason = p;
            break;
          }
        }
      }
    }
  }

  if (act.denied) {
    tc.eventQueue.push({
      instanceId: nextId(tc.state, 'fx'),
      sourceName: act.name,
      sourceIcon: act.icon,
      sourceDefId: act.sourceDefId,
      actionInstanceId: act.instanceId,
      actionClass: act.actionClass,
      actionType: act.actionType,
      actionStyle: act.actionStyle,
      actionAct: act.act,
      decision: act.decision,
      effect: {
        id: 'fx_action_fail',
        type: 'Action',
        classification: 'Instant',
        order: 0,
        absolutePriority: true,
        priority: act.priority,
        absoluteChance: true,
        chance: 100,
        accuracy: 100,
        caster: 'Caster',
        target: 'Aim',
        decisionBound: 0,
        intensity: 0,
      },
      casterId: act.casterId,
      targetId: act.targetId,
      priority: act.priority,
      intensity: 0,
      failed: true,
      failReason: act.failReason,
      triggerChain: act.triggerChain,
    });
  } else {
    tc.eventQueue.push({
      instanceId: nextId(tc.state, 'fx'),
      sourceName: act.name,
      sourceIcon: act.icon,
      sourceDefId: act.sourceDefId,
      actionInstanceId: act.instanceId,
      actionClass: act.actionClass,
      actionType: act.actionType,
      actionStyle: act.actionStyle,
      actionAct: act.act,
      decision: act.decision,
      effect: {
        id: 'fx_action_ok',
        type: 'Action',
        classification: 'Instant',
        order: 0,
        absolutePriority: true,
        priority: act.priority + 9,
        absoluteChance: true,
        chance: 100,
        accuracy: 100,
        caster: 'Caster',
        target: 'Aim',
        decisionBound: 0,
        intensity: 0,
      },
      casterId: act.casterId,
      targetId: act.targetId,
      priority: act.priority + 9,
      intensity: 0,
      failed: false,
      triggerChain: act.triggerChain,
    });

    for (const child of act.effects) {
      if (child.decision === undefined && act.decision !== undefined) {
        child.decision = act.decision;
      }
      if (!child.triggerChain && act.triggerChain) {
        child.triggerChain = act.triggerChain;
      }
      if (!child.triggerContextSnapshot && act.triggerContextSnapshot) {
        child.triggerContextSnapshot = act.triggerContextSnapshot;
      }
      tc.eventQueue.push(child);
    }
  }
}

function computeScaledForceAmount(
  baseIntensity: number,
  caster: BattleCharacter,
  target: BattleCharacter,
  primary: Force = 'Slashing',
  secondary?: Force
): number {
  const f1List = expandForce(primary);
  const f1 = f1List[0];
  let bonus = caster.bonus[f1] ?? 0;
  let power = 1 + (caster.power[f1] ?? 0) / 10;
  let resistance = target.resistance[f1] ?? 0;
  let vulnerability = 1 + (target.vulnerability[f1] ?? 0) / 10;

  if (secondary) {
    const f2 = expandForce(secondary)[0];
    bonus += caster.bonus[f2] ?? 0;
    power += (caster.power[f2] ?? 0) / 10;
    resistance += target.resistance[f2] ?? 0;
    vulnerability += (target.vulnerability[f2] ?? 0) / 10;
  }

  const finalAmount = Math.floor((baseIntensity * power + bonus - resistance) * vulnerability);
  return Math.max(0, finalAmount);
}

function resolveNextEffect(tc: TurnContext) {
  tc.eventQueue.sort((a, b) => b.priority - a.priority);
  const ev = tc.eventQueue.shift();
  if (!ev) return;

  tc.eventsProcessed += 1;

  const caster = tc.state.characters[ev.casterId];
  const target = tc.state.characters[ev.targetId];
  if (!caster || !target) return;

  // Accuracy check
  if (!ev.failed && ev.effect.accuracy < 100 && !ev.isFadingReversal) {
    const roll = tc.rng.rangeInt(0, 99);
    if (roll >= ev.effect.accuracy) {
      ev.failed = true;
      ev.failReason = `Missed (${roll + 1}% > ${ev.effect.accuracy}%)`;
    }
  }

  // Handle Failed Event
  if (ev.failed) {
    const reason = ev.failReason ?? 'Failed';
    if (ALL_DENIALS.includes(reason as Denial)) {
      fireTriggers(tc, { event: 'CounteredByDenial', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
      fireTriggers(tc, { event: 'SavedByDenial', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
      recordStep(tc, 'action', ev.priority, ev.sourceIcon, `${caster.name} failed to use [${ev.sourceName}] on ${target.name} (Denied by ${reason}).`, {
        casterId: ev.casterId,
        targetId: ev.targetId,
        failed: true,
      });
    } else if (ALL_PROTECTIONS.includes(reason as Protection)) {
      fireTriggers(tc, { event: 'CounteredByProtection', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
      fireTriggers(tc, { event: 'SavedByProtection', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
      recordStep(tc, 'action', ev.priority, ev.sourceIcon, `${caster.name}'s [${ev.sourceName}] on ${target.name} was blocked by ${reason}!`, {
        casterId: ev.casterId,
        targetId: ev.targetId,
        failed: true,
      });
    } else {
      recordStep(tc, 'effect', ev.priority, ev.sourceIcon, `[${ev.sourceName}] on ${target.name} failed (${reason}).`, {
        casterId: ev.casterId,
        targetId: ev.targetId,
        failed: true,
      });
    }
    return;
  }

  if (!target.alive && ev.effect.type !== 'LifeState' && ev.effect.type !== 'Variable') {
    return;
  }

  evaluateEffectDefinitionFormula(tc.state, ev);
  const fx = ev.effect;

  switch (fx.type) {
    case 'Action': {
      fireTriggers(tc, { event: 'Acting', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: 0 });
      fireTriggers(tc, { event: 'BeingTargeted', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: 0 });
      const targetDesc = ev.casterId === ev.targetId ? 'self' : target.name;
      recordStep(tc, 'action', ev.priority, ev.sourceIcon, `${caster.name} used [${ev.sourceName}] on ${targetDesc}.`, {
        casterId: ev.casterId,
        targetId: ev.targetId,
      });
      break;
    }

    case 'Damage': {
      const dmg = computeScaledForceAmount(ev.intensity, caster, target, fx.force, fx.secondaryForce);
      ev.intensity = dmg;
      if (dmg <= 0) {
        recordStep(tc, 'effect', ev.priority, ev.sourceIcon, `[${ev.sourceName}] dealt 0 damage to ${target.name}.`, {
          casterId: ev.casterId,
          targetId: ev.targetId,
        });
        break;
      }

      if (target.barriers.length > 0) {
        const topBarrier = target.barriers[target.barriers.length - 1];
        tc.eventQueue.push({
          instanceId: nextId(tc.state, 'fx'),
          sourceName: ev.sourceName,
          sourceIcon: topBarrier.icon,
          sourceDefId: ev.sourceDefId,
          effect: { ...fx, type: 'BarrierDamage' },
          casterId: ev.casterId,
          targetId: ev.targetId,
          priority: ev.priority + 1,
          intensity: dmg,
          failed: false,
          triggerChain: ev.triggerChain,
        });
        recordStep(
          tc,
          'effect',
          ev.priority,
          ev.sourceIcon,
          `[${ev.sourceName}] struck ${target.name}'s ${topBarrier.name} for ${dmg} (${fx.secondaryForce ? `${fx.force}+${fx.secondaryForce}` : fx.force}) damage.`,
          { casterId: ev.casterId, targetId: ev.targetId }
        );
      } else {
        fireTriggers(tc, { event: 'DealingLifeDamage', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
        fireTriggers(tc, { event: 'TakingLifeDamage', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
        if (ev.failed) {
          recordStep(tc, 'effect', ev.priority, ev.sourceIcon, `[${ev.sourceName}] was canceled (${ev.failReason ?? 'Countered'}).`, {
            casterId: ev.casterId,
            targetId: ev.targetId,
            failed: true,
          });
          break;
        }
        if (ev.effect.type !== 'Damage' && !ev.transformed) {
          tc.eventQueue.push({
            ...ev,
            instanceId: nextId(tc.state, 'fx'),
            priority: ev.priority + 1,
            transformed: true,
          });
          break;
        }
        const activeTarget = tc.state.characters[ev.targetId] ?? target;
        const finalDmg = Math.max(0, ev.intensity);
        activeTarget.status.Current_Life -= finalDmg;
        if (activeTarget.status.Current_Life <= activeTarget.status.Minimum_Life) {
          activeTarget.status.Current_Life = activeTarget.status.Minimum_Life;
          enqueueDeathIfLethal(tc, activeTarget, ev.casterId, ev.sourceName, ev.sourceIcon, ev.priority);
        }
        recordStep(
          tc,
          'effect',
          ev.priority,
          ev.sourceIcon,
          `[${ev.sourceName}] dealt ${finalDmg} (${fx.secondaryForce ? `${fx.force}+${fx.secondaryForce}` : fx.force}) damage to ${activeTarget.name}.`,
          { casterId: ev.casterId, targetId: activeTarget.instanceId }
        );
      }
      break;
    }

    case 'BarrierDamage': {
      if (target.barriers.length === 0) break;
      const barrier = target.barriers[target.barriers.length - 1];
      if (barrier.charges > ev.intensity) {
        barrier.charges -= ev.intensity;
        fireTriggers(tc, { event: 'DealingBarrierDamage', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
        fireTriggers(tc, { event: 'TakingBarrierDamage', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
        recordStep(tc, 'effect', ev.priority, barrier.icon, `${barrier.name} on ${target.name} absorbed ${ev.intensity} damage (${barrier.charges} left).`, {
          casterId: ev.casterId,
          targetId: ev.targetId,
        });
      } else {
        const overflow = ev.intensity - barrier.charges;
        const absorbed = barrier.charges;
        fadeElement(tc, barrier, ev.priority + 2);
        fireTriggers(tc, { event: 'BreakingBarrier', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: absorbed });
        fireTriggers(tc, { event: 'TakingBarrierBreaking', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: absorbed });

        if (overflow > 0) {
          const overflowEv: QueuedEffect = {
            instanceId: nextId(tc.state, 'fx'),
            sourceName: ev.sourceName,
            sourceIcon: ev.sourceIcon,
            sourceDefId: ev.sourceDefId,
            effect: { ...fx, type: 'Damage' },
            casterId: ev.casterId,
            targetId: ev.targetId,
            priority: ev.priority,
            intensity: overflow,
            failed: false,
            triggerChain: ev.triggerChain,
          };
          // Apply overflow directly as life damage if no more barriers
          if (target.barriers.length > 0) {
            tc.eventQueue.push(overflowEv);
          } else {
            fireTriggers(tc, { event: 'DealingLifeDamage', triggeringEffect: overflowEv, casterId: ev.casterId, targetId: ev.targetId, intensity: overflow });
            fireTriggers(tc, { event: 'TakingLifeDamage', triggeringEffect: overflowEv, casterId: ev.casterId, targetId: ev.targetId, intensity: overflow });
            target.status.Current_Life -= overflowEv.intensity;
            enqueueDeathIfLethal(tc, target, ev.casterId, ev.sourceName, ev.sourceIcon, ev.priority);
            recordStep(tc, 'effect', ev.priority, ev.sourceIcon, `${barrier.name} shattered! ${overflowEv.intensity} overflow damage hit ${target.name}.`, {
              casterId: ev.casterId,
              targetId: ev.targetId,
            });
          }
        } else {
          recordStep(tc, 'effect', ev.priority, barrier.icon, `${caster.name} broke ${target.name}'s ${barrier.name}!`, {
            casterId: ev.casterId,
            targetId: ev.targetId,
          });
        }
      }
      break;
    }

    case 'Heal': {
      const healAmt = computeScaledForceAmount(ev.intensity, caster, target, fx.force, fx.secondaryForce);
      ev.intensity = healAmt;
      fireTriggers(tc, { event: 'Healing', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
      fireTriggers(tc, { event: 'BeingHealed', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
      if (ev.failed) break;
      if (ev.effect.type !== 'Heal' && !ev.transformed) {
        tc.eventQueue.push({
          ...ev,
          instanceId: nextId(tc.state, 'fx'),
          priority: ev.priority + 1,
          transformed: true,
        });
        break;
      }
      const activeTarget = tc.state.characters[ev.targetId] ?? target;
      const finalHeal = Math.max(0, ev.intensity);
      const before = activeTarget.status.Current_Life;
      activeTarget.status.Current_Life = Math.min(activeTarget.status.Maximum_Life, activeTarget.status.Current_Life + finalHeal);
      const gained = activeTarget.status.Current_Life - before;
      recordStep(
        tc,
        'effect',
        ev.priority,
        ev.sourceIcon,
        `[${ev.sourceName}] healed ${activeTarget.name} for ${gained} (${finalHeal} raw) HP.`,
        { casterId: ev.casterId, targetId: activeTarget.instanceId }
      );
      break;
    }

    case 'Bonus':
    case 'Power':
    case 'Resistance':
    case 'Vulnerability': {
      const op = fx.operation ?? 'Add';
      const force = fx.force ?? 'Slashing';
      const mapKey = fx.type.toLowerCase() as 'bonus' | 'power' | 'resistance' | 'vulnerability';
      const reverseKey =
        fx.type === 'Power'
          ? 'vulnerability'
          : fx.type === 'Vulnerability'
          ? 'power'
          : fx.type === 'Resistance'
          ? 'bonus'
          : 'resistance';

      applyForceStatOperation(
        target[mapKey],
        caster[mapKey],
        target[reverseKey],
        force,
        fx.secondaryForce,
        op,
        ev.intensity
      );

      if (!ev.isFadingReversal) {
        const activeEvt: TriggerEvent =
          fx.type === 'Power'
            ? 'Powering'
            : fx.type === 'Resistance'
            ? 'Resisting'
            : fx.type === 'Vulnerability'
            ? 'Vulnerabiliting'
            : 'Bonusing';
        const passiveEvt: TriggerEvent =
          fx.type === 'Power'
            ? 'BeingPowered'
            : fx.type === 'Resistance'
            ? 'BeingResisted'
            : fx.type === 'Vulnerability'
            ? 'BeingVulnerabilited'
            : 'BeingBonused';
        fireTriggers(tc, { event: activeEvt, triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
        fireTriggers(tc, { event: passiveEvt, triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
      }
      recordStep(
        tc,
        'effect',
        ev.priority,
        ev.sourceIcon,
        `[${ev.sourceName}] ${op === 'Remove' ? 'lowered' : 'modified'} ${target.name}'s ${force} ${fx.type} (${op} ${ev.intensity}).`,
        { casterId: ev.casterId, targetId: ev.targetId }
      );
      break;
    }

    case 'Denial': {
      const op = fx.operation ?? 'Add';
      const d1 = fx.denial ?? 'Stun';
      const d2 = fx.secondaryDenial ?? d1;
      fireTriggers(tc, { event: 'Denying', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
      fireTriggers(tc, { event: 'BeingDenied', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
      applyEnumCounterOp(target.denial, caster.denial, target.protection as unknown as Record<Denial, number>, d1, d2, op, ev.intensity);
      recordStep(
        tc,
        'effect',
        ev.priority,
        ev.sourceIcon,
        `[${ev.sourceName}] ${DENIAL_META[d1].verbPast} ${target.name} (${d1}, ${ev.intensity}t).`,
        { casterId: ev.casterId, targetId: ev.targetId }
      );
      break;
    }

    case 'Protection': {
      const op = fx.operation ?? 'Add';
      const p1 = fx.protection ?? 'Dodge';
      const p2 = fx.secondaryProtection ?? p1;
      fireTriggers(tc, { event: 'Protecting', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
      fireTriggers(tc, { event: 'BeingProtected', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
      applyEnumCounterOp(target.protection, caster.protection, target.denial as unknown as Record<Protection, number>, p1, p2, op, ev.intensity);
      recordStep(
        tc,
        'effect',
        ev.priority,
        ev.sourceIcon,
        `[${ev.sourceName}] granted ${p1} (${ev.intensity}t) to ${target.name}.`,
        { casterId: ev.casterId, targetId: ev.targetId }
      );
      break;
    }

    case 'Status': {
      const op = fx.operation ?? 'Add';
      const s1 = fx.statusKey ?? 'Maximum_Life';
      const s2 = fx.secondaryStatusKey ?? s1;
      applyStatusOp(target, caster, s1, s2, op, ev.intensity);

      if (!ev.isFadingReversal) {
        fireTriggers(tc, { event: 'Statusing', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
        fireTriggers(tc, { event: 'BeingStatused', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
      }
      enqueueDeathIfLethal(tc, target, ev.casterId, ev.sourceName, ev.sourceIcon, ev.priority);
      enqueueDeathIfLethal(tc, caster, ev.casterId, ev.sourceName, ev.sourceIcon, ev.priority);
      recordStep(
        tc,
        'effect',
        ev.priority,
        ev.sourceIcon,
        `[${ev.sourceName}] ${op === 'Remove' ? 'reduced' : 'raised'} ${target.name}'s ${s1.replace('_', ' ')} (${op} ${ev.intensity}).`,
        { casterId: ev.casterId, targetId: ev.targetId }
      );
      break;
    }

    case 'Buff':
    case 'Barrier':
    case 'Item':
    case 'Field': {
      const category = fx.type as ElementCategory;
      const op = fx.operation ?? 'Add';
      const resolvedDefId = resolveDynamicElementDefId(
        tc.state,
        tc.rng,
        tc.db,
        fx.elementSelector,
        fx.entityId,
        category,
        caster,
        target,
        ev.decision ?? ev.triggerContextSnapshot?.decision
      );
      const def = findElementDef(tc.db, category, resolvedDefId);

      if (!def) {
        recordStep(tc, 'effect', ev.priority, ev.sourceIcon, `[${ev.sourceName}] found no matching ${category} to ${elementVerb(fx.type, op)}.`, {
          casterId: ev.casterId,
          targetId: ev.targetId,
          failed: true,
        });
        break;
      }

      if (op === 'Add') {
        addElementToTarget(tc, def, caster, target, Math.max(1, ev.intensity), fx.durationInTurns ?? 0, ev.priority);
        const evtMap: Record<ElementCategory, [TriggerEvent, TriggerEvent]> = {
          Buff: ['Applying', 'GettingApplied'],
          Barrier: ['Building', 'GettingBuilt'],
          Item: ['Creating', 'GettingCreated'],
          Field: ['Stablishing', 'Stablishing'],
        };
        fireTriggers(tc, { event: evtMap[category][0], triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
        if (category !== 'Field') {
          fireTriggers(tc, { event: evtMap[category][1], triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
        }
        recordStep(
          tc,
          'effect',
          ev.priority,
          def.icon,
          `[${ev.sourceName}] ${elementVerb(fx.type, 'Add')}ed ${Math.max(1, ev.intensity)}x "${def.name}" on ${category === 'Field' ? 'the battlefield' : target.name}.`,
          { casterId: ev.casterId, targetId: ev.targetId }
        );
      } else if (op === 'Remove') {
        const list = getElementList(tc.state, target, category);
        const found = list.find((e) => e.defId === def.id);
        if (found) {
          fadeElement(tc, found, ev.priority + 1);
          const evtMap: Record<ElementCategory, [TriggerEvent, TriggerEvent]> = {
            Buff: ['Dispelling', 'GettingDispelled'],
            Barrier: ['Detaching', 'GettingDetached'],
            Item: ['Breaking', 'GettingBroken'],
            Field: ['Destroying', 'Destroying'],
          };
          fireTriggers(tc, { event: evtMap[category][0], triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
          if (category !== 'Field') {
            fireTriggers(tc, { event: evtMap[category][1], triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
          }
          recordStep(tc, 'effect', ev.priority, def.icon, `[${ev.sourceName}] removed "${def.name}" from ${target.name}.`, {
            casterId: ev.casterId,
            targetId: ev.targetId,
          });
        }
      } else if (op === 'Steal') {
        if (category === 'Field') {
          const fld = tc.state.activeFields.find((f) => f.defId === def.id);
          if (fld) {
            fld.casterId = caster.instanceId;
            fireTriggers(tc, { event: 'Claiming', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: fld.charges });
            recordStep(tc, 'effect', ev.priority, def.icon, `${caster.name} claimed field "${def.name}".`, { casterId: ev.casterId });
          }
        } else if (caster.instanceId !== target.instanceId) {
          const list = getElementList(tc.state, target, category);
          const stolen = list.find((e) => e.defId === def.id);
          if (stolen) {
            addElementToTarget(tc, def, caster, caster, stolen.charges, 0, ev.priority);
            fadeElement(tc, stolen, ev.priority + 1);
            const evtMap: Record<ElementCategory, [TriggerEvent, TriggerEvent]> = {
              Buff: ['Absorbing', 'GettingAbsorbed'],
              Barrier: ['Replacing', 'GettingReplaced'],
              Item: ['Stealing', 'GettingStolen'],
              Field: ['Claiming', 'Claiming'],
            };
            fireTriggers(tc, { event: evtMap[category][0], triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: stolen.charges });
            fireTriggers(tc, { event: evtMap[category][1], triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: stolen.charges });
            recordStep(tc, 'effect', ev.priority, def.icon, `${caster.name} stole "${def.name}" from ${target.name}!`, {
              casterId: ev.casterId,
              targetId: ev.targetId,
            });
          }
        }
      } else if (op === 'GiveAway') {
        if (category === 'Field') {
          const fld = tc.state.activeFields.find((f) => f.defId === def.id);
          if (fld) {
            fld.casterId = target.instanceId;
            fireTriggers(tc, { event: 'Passing', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: fld.charges });
            recordStep(tc, 'effect', ev.priority, def.icon, `${caster.name} passed field "${def.name}" to ${target.name}.`, {
              casterId: ev.casterId,
              targetId: ev.targetId,
            });
          }
        } else if (caster.instanceId !== target.instanceId) {
          const list = getElementList(tc.state, caster, category);
          const given = list.find((e) => e.defId === def.id);
          if (given) {
            addElementToTarget(tc, def, caster, target, given.charges, 0, ev.priority);
            fadeElement(tc, given, ev.priority + 1);
            const evtMap: Record<ElementCategory, [TriggerEvent, TriggerEvent]> = {
              Buff: ['Expelling', 'GettingExpelled'],
              Barrier: ['Transferring', 'GettingTransferred'],
              Item: ['Giving', 'Receiving'],
              Field: ['Passing', 'Passing'],
            };
            fireTriggers(tc, { event: evtMap[category][0], triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: given.charges });
            fireTriggers(tc, { event: evtMap[category][1], triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: given.charges });
            recordStep(tc, 'effect', ev.priority, def.icon, `${caster.name} transferred "${def.name}" to ${target.name}.`, {
              casterId: ev.casterId,
              targetId: ev.targetId,
            });
          }
        }
      }
      break;
    }

    case 'Minion': {
      const op = fx.operation ?? 'Add';
      const minionDef = tc.db.minions.find((m) => m.id === fx.entityId) ?? tc.db.minions[0];
      if (!minionDef) break;

      if (op === 'Add') {
        const defaultEnemy = tc.state.livingIds
          .map((id) => tc.state.characters[id])
          .find((c) => c && c.alive && c.team !== caster.team);
        const minion = createCharacterFromMinion(
          tc.state,
          minionDef,
          caster.team,
          caster,
          target.team !== caster.team ? target : defaultEnemy ?? target
        );
        tc.state.characters[minion.instanceId] = minion;
        tc.state.livingIds.push(minion.instanceId);

        // Apply active field modifiers to newly spawned minion
        for (const fld of tc.state.activeFields) {
          const fldDef = findElementDef(tc.db, 'Field', fld.defId);
          if (!fldDef) continue;
          for (const modFx of fldDef.effects) {
            if (modFx.classification === 'Modifier') {
              const appliedInt = modFx.intensity * fld.charges;
              tc.eventQueue.push({
                instanceId: nextId(tc.state, 'fx'),
                sourceName: fld.name,
                sourceIcon: fld.icon,
                sourceDefId: fld.defId,
                effect: modFx,
                casterId: fld.casterId,
                targetId: minion.instanceId,
                priority: ev.priority,
                intensity: appliedInt,
                failed: false,
              });
              fld.appliedModifiers.push({
                effect: modFx,
                appliedIntensity: appliedInt,
                targetId: minion.instanceId,
              });
            }
          }
        }

        // Enqueue minion's immediate action
        if (minion.minionAction) {
          const aimChar = tc.state.characters[minion.aimId] ?? minion;
          const mActions = buildActionQueueItems(
            tc.state,
            tc.rng,
            minion.minionAction,
            minion,
            aimChar,
            0,
            minion.name,
            minion.defId
          );
          tc.orderedActions.push(...mActions);
        }

        fireTriggers(tc, { event: 'Spawning', triggeringEffect: ev, casterId: ev.casterId, targetId: minion.instanceId, intensity: 1 });
        recordStep(tc, 'effect', ev.priority, minion.icon, `${caster.name} spawned ${minion.name} (${minion.status.Current_Life}/${minion.status.Maximum_Life} HP).`, {
          casterId: ev.casterId,
          targetId: minion.instanceId,
        });
      } else if (op === 'Remove' && target.kind === 'Minion') {
        target.status.Current_Life = target.status.Minimum_Life;
        enqueueDeathIfLethal(tc, target, caster.instanceId, ev.sourceName, ev.sourceIcon, ev.priority);
        fireTriggers(tc, { event: 'Unsummoning', triggeringEffect: ev, casterId: ev.casterId, targetId: target.instanceId, intensity: 1 });
      } else if ((op === 'Steal' || op === 'GiveAway') && target.kind === 'Minion') {
        target.team = op === 'Steal' ? caster.team : target.team === 'allies' ? 'enemies' : 'allies';
        target.masterId = caster.instanceId;
        recordStep(tc, 'effect', ev.priority, target.icon, `${caster.name} took control of ${target.name}!`, {
          casterId: ev.casterId,
          targetId: target.instanceId,
        });
      } else if (op === 'Replace' && target.kind === 'Minion') {
        target.defId = minionDef.id;
        target.name = minionDef.name;
        target.icon = minionDef.icon;
        target.status = {
          Maximum_Life: minionDef.stats.maximumLife,
          Current_Life: minionDef.stats.currentLife,
          Minimum_Life: minionDef.stats.minimumLife,
          Speed: minionDef.stats.speed,
        };
        target.minionAction = structuredClone(minionDef.action);
        fireTriggers(tc, { event: 'Transforming', triggeringEffect: ev, casterId: ev.casterId, targetId: target.instanceId, intensity: 1 });
        recordStep(tc, 'effect', ev.priority, minionDef.icon, `${target.name} transformed into ${minionDef.name}!`, {
          casterId: ev.casterId,
          targetId: target.instanceId,
        });
      }
      break;
    }

    case 'LifeState': {
      if (!target.alive || target.status.Current_Life > target.status.Minimum_Life) {
        recordStep(tc, 'effect', ev.priority, ev.sourceIcon, `${target.name} survived!`, {
          casterId: ev.casterId,
          targetId: ev.targetId,
        });
        break;
      }

      target.alive = false;
      tc.state.livingIds = tc.state.livingIds.filter((id) => id !== target.instanceId);
      tc.state.deadIds.push(target.instanceId);
      tc.orderedActions = tc.orderedActions.filter((a) => a.casterId !== target.instanceId);
      tc.eventQueue = tc.eventQueue.filter((q) => q.casterId !== target.instanceId);

      // Fade all elements held by dead unit
      for (const el of [...target.buffs, ...target.barriers, ...target.items]) {
        fadeElement(tc, el, ev.priority + 1);
      }

      if (target.kind === 'Hero') {
        fireTriggers(tc, { event: 'HeroKilling', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: 0 });
        fireTriggers(tc, { event: 'HeroDying', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: 0 });
      } else {
        fireTriggers(tc, { event: 'MinionKilling', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: 0 });
        fireTriggers(tc, { event: 'MinionDying', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: 0 });
      }

      recordStep(tc, 'death', ev.priority, './assets/images/characters/Death.jpg', `${target.name} was slain by ${caster.name}!`, {
        casterId: ev.casterId,
        targetId: ev.targetId,
      });
      break;
    }

    case 'Variable': {
      const varKey = (fx.varKey || 'counter').trim() || 'counter';
      const varOp = fx.varOperation ?? 'set';
      const val = varOp === 'reset' ? 0 : ev.intensity;
      const targets: ActiveElementInstance[] = [];
      if (fx.entityId) {
        for (const item of [...target.buffs, ...target.barriers, ...target.items, ...tc.state.activeFields]) {
          if (item.defId === fx.entityId) targets.push(item);
        }
      } else {
        const owned = findElementInstanceById(tc.state, ev.sourceElementInstanceId);
        if (owned) targets.push(owned);
      }
      for (const inst of targets) {
        if (!inst.vars) inst.vars = {};
        if (varOp === 'reset') inst.vars[varKey] = 0;
        else if (varOp === 'set') inst.vars[varKey] = val;
        else if (varOp === 'add') inst.vars[varKey] = (inst.vars[varKey] ?? 0) + val;
        else if (varOp === 'subtract') inst.vars[varKey] = (inst.vars[varKey] ?? 0) - val;
      }
      if (targets.length > 0 && varOp !== 'reset') {
        const elName = targets[0].name;
        const verb = varOp === 'set' ? 'set' : varOp === 'add' ? 'added' : 'subtracted';
        recordStep(
          tc,
          'effect',
          ev.priority,
          ev.sourceIcon,
          `[${ev.sourceName}] ${verb} variable "${varKey}" (${val}) on ${elName}.`,
          { casterId: ev.casterId, targetId: ev.targetId }
        );
      }
      break;
    }

    default:
      break;
  }
}

function drainQueues(tc: TurnContext) {
  while ((tc.orderedActions.length > 0 || tc.eventQueue.length > 0) && tc.eventsProcessed < MAX_EVENTS_PER_TURN) {
    if (tc.orderedActions.length > 0 && tc.eventQueue.length > 0) {
      tc.orderedActions.sort((a, b) => b.priority - a.priority);
      tc.eventQueue.sort((a, b) => b.priority - a.priority);
      if (tc.eventQueue[0].priority < tc.orderedActions[0].priority) {
        resolveNextAction(tc);
      } else {
        resolveNextEffect(tc);
      }
    } else if (tc.orderedActions.length > 0) {
      resolveNextAction(tc);
    } else {
      resolveNextEffect(tc);
    }
  }
  if (tc.eventsProcessed >= MAX_EVENTS_PER_TURN) {
    recordStep(tc, 'trigger', 0, './assets/images/Empty.png', 'Trigger safety limit reached for this turn.');
    tc.orderedActions = [];
    tc.eventQueue = [];
  }
}

function createHeroCharacter(
  state: BattleState,
  def: HeroDef,
  team: TeamSide
): BattleCharacter {
  const id = nextId(state, 'hero');
  return {
    instanceId: id,
    kind: 'Hero',
    defId: def.id,
    team,
    name: def.name,
    title: def.title,
    icon: def.icon,
    alive: true,
    age: 0,
    aimId: id,
    act: 'Q',
    decision: 1,
    status: {
      Maximum_Life: def.stats.maximumLife,
      Current_Life: def.stats.currentLife,
      Minimum_Life: def.stats.minimumLife,
      Speed: def.stats.speed,
    },
    bonus: emptyForceRecord(),
    power: emptyForceRecord(),
    resistance: emptyForceRecord(),
    vulnerability: emptyForceRecord(),
    denial: emptyDenialRecord(),
    protection: emptyProtectionRecord(),
    buffs: [],
    barriers: [],
    items: [],
    maxItemSlots: getHeroMaxItemSlots(def),
    heroKit: {
      traitId: def.traitId,
      qSkillId: def.qSkillId,
      wSkillId: def.wSkillId,
      eSkillId: def.eSkillId,
      rSkillId: def.rSkillId,
    },
  };
}

function checkWinner(state: BattleState): TeamSide | 'draw' | null {
  const living = state.livingIds.map((id) => state.characters[id]).filter((c) => c && c.alive);
  const alliesAlive = living.some((c) => c.team === 'allies' && c.kind === 'Hero');
  const enemiesAlive = living.some((c) => c.team === 'enemies' && c.kind === 'Hero');
  if (!alliesAlive && !enemiesAlive) return 'draw';
  if (!enemiesAlive) return 'allies';
  if (!alliesAlive) return 'enemies';
  return null;
}

export interface CreateBattleOptions {
  allyItems?: string[][];
  enemyItems?: string[][];
}

export function createBattleState(
  allyHeroIds: string[],
  enemyHeroIds: string[],
  db: GameDatabase,
  seed: number = Date.now(),
  options?: CreateBattleOptions
): { state: BattleState; steps: BattleStep[] } {
  const state: BattleState = {
    seed,
    rngState: seed >>> 0,
    turn: 0,
    nextSeq: 0,
    winner: null,
    characters: {},
    livingIds: [],
    deadIds: [],
    activeFields: [],
    log: [],
  };

  const spawnedSlots: Array<{ ch: BattleCharacter; def: HeroDef; rawItems: string[] }> = [];

  for (let i = 0; i < allyHeroIds.length; i++) {
    const hId = allyHeroIds[i];
    const def = db.heroes.find((h) => h.id === hId) ?? db.heroes[0];
    if (!def) continue;
    const c = createHeroCharacter(state, def, 'allies');
    state.characters[c.instanceId] = c;
    state.livingIds.push(c.instanceId);
    const rawItems = options?.allyItems?.[i] ?? def.equippedItemIds ?? def.defaultItemIds ?? [];
    spawnedSlots.push({ ch: c, def, rawItems });
  }

  for (let i = 0; i < enemyHeroIds.length; i++) {
    const hId = enemyHeroIds[i];
    const def = db.heroes.find((h) => h.id === hId) ?? db.heroes[0];
    if (!def) continue;
    const c = createHeroCharacter(state, def, 'enemies');
    state.characters[c.instanceId] = c;
    state.livingIds.push(c.instanceId);
    const rawItems = options?.enemyItems?.[i] ?? def.equippedItemIds ?? def.defaultItemIds ?? [];
    spawnedSlots.push({ ch: c, def, rawItems });
  }

  // Default aim: first living enemy hero
  const firstEnemy = state.livingIds.find((id) => state.characters[id].team === 'enemies');
  const firstAlly = state.livingIds.find((id) => state.characters[id].team === 'allies');
  for (const id of state.livingIds) {
    const c = state.characters[id];
    c.aimId = c.team === 'allies' ? firstEnemy ?? id : firstAlly ?? id;
  }

  state.livingIds = syncSortIds(state, state.livingIds);

  const rng = createRng(state.rngState);
  const tc: TurnContext = {
    state,
    db,
    rng,
    orderedActions: [],
    eventQueue: [],
    steps: [],
    eventsProcessed: 0,
    activeTriggerStack: [],
  };

  // Equip persistent gear items on Battle Start (before Traits)
  for (const slot of spawnedSlots) {
    const equippedIds = pruneHeroEquipment(slot.def, slot.rawItems, db);
    for (const itemId of equippedIds) {
      const itemDef = db.items.find((it) => it.id === itemId);
      if (!itemDef) continue;
      addElementToTarget(
        tc,
        itemDef,
        slot.ch,
        slot.ch,
        Math.max(1, itemDef.itemConfig?.startingCharges ?? 1),
        0,
        5000,
        { equipped: true }
      );
    }
  }

  // Run Traits at Battle Start
  for (const id of state.livingIds) {
    const c = state.characters[id];
    if (c.kind === 'Hero' && c.heroKit) {
      const trait: TraitDef | undefined = db.traits.find((t) => t.id === c.heroKit?.traitId);
      if (trait) {
        for (const actDef of trait.actions) {
          tc.orderedActions.push(
            ...buildActionQueueItems(state, rng, actDef, c, c, 0, trait.name, trait.id)
          );
        }
      }
    }
  }

  drainQueues(tc);
  state.rngState = rng.state;
  state.turn = 1;
  state.winner = checkWinner(state);

  if (tc.steps.length === 0) {
    recordStep(tc, 'turn_start', 0, './assets/images/Tittle.png', 'Battle begins! Choose your actions for Turn 1.');
  }

  return { state, steps: tc.steps };
}

export function getHeroSkillForAct(hero: BattleCharacter, db: GameDatabase) {
  if (!hero.heroKit) return undefined;
  const skillId =
    hero.act === 'Q'
      ? hero.heroKit.qSkillId
      : hero.act === 'W'
      ? hero.heroKit.wSkillId
      : hero.act === 'E'
      ? hero.heroKit.eSkillId
      : hero.heroKit.rSkillId;
  return db.skills.find((s) => s.id === skillId);
}

export function submitTurn(
  prevState: BattleState,
  orders: PlayerOrder[],
  db: GameDatabase
): { state: BattleState; steps: BattleStep[] } {
  if (prevState.winner) {
    return { state: prevState, steps: [] };
  }

  const state = cloneState(prevState);
  const rng = createRng(state.rngState);
  const tc: TurnContext = {
    state,
    db,
    rng,
    orderedActions: [],
    eventQueue: [],
    steps: [],
    eventsProcessed: 0,
    activeTriggerStack: [],
  };

  // Apply orders
  for (const ord of orders) {
    const ch = state.characters[ord.characterInstanceId];
    if (!ch || !ch.alive) continue;
    if (state.characters[ord.aimId]?.alive) {
      ch.aimId = ord.aimId;
    }
    ch.act = ord.act;
    ch.decision = ord.decision;
  }

  recordStep(tc, 'turn_start', 9999, './assets/images/Tittle.png', `--- Turn ${state.turn} Begins ---`);

  // 1. Fire ActionGenerating triggers
  fireTriggers(tc, { event: 'ActionGenerating', intensity: 0 });

  // 2. Build orders from all living characters
  state.livingIds = syncSortIds(state, state.livingIds);
  for (const id of state.livingIds) {
    const ch = state.characters[id];
    if (!ch || !ch.alive) continue;
    const aim = state.characters[ch.aimId]?.alive ? state.characters[ch.aimId] : ch;

    if (ch.kind === 'Hero') {
      const skill = getHeroSkillForAct(ch, db);
      if (skill) {
        const resolvedDec = resolveRuntimeDecisionChoices(state, ch, aim, skill, db);
        const decision = clampDecisionForSkill(ch.decision, resolvedDec);
        ch.decision = decision;
        for (const actDef of skill.actions) {
          const matchesActDecision =
            actDef.decisionBound === 0 ||
            decision === 0 ||
            (actDef.decisionBound > 0
              ? actDef.decisionBound === decision
              : decision > -actDef.decisionBound);
          if (matchesActDecision) {
            tc.orderedActions.push(
              ...buildActionQueueItems(state, rng, actDef, ch, aim, decision, skill.name, skill.id, ch.act)
            );
          }
        }
      }
    } else if (ch.kind === 'Minion' && ch.minionAction) {
      tc.orderedActions.push(
        ...buildActionQueueItems(state, rng, ch.minionAction, ch, aim, 0, ch.name, ch.defId)
      );
    }
  }

  // 3. Resolve Actions & Triggered Events
  drainQueues(tc);

  // 4. Periodic Checking & Duration Decrement
  let periodicIdx = 0;
  const elementsToCheck = getAllActiveElements(state);
  const fadingList: ActiveElementInstance[] = [];

  for (const el of elementsToCheck) {
    for (const pFx of el.periodicEffects) {
      const targets =
        el.category === 'Field'
          ? state.livingIds.map((id) => state.characters[id]).filter((c) => c && c.alive)
          : [state.characters[el.holderId]].filter((c) => c && c.alive);

      for (const t of targets) {
        tc.eventQueue.push({
          instanceId: nextId(state, 'fx'),
          sourceName: el.name,
          sourceIcon: el.icon,
          sourceDefId: el.defId,
          sourceElementInstanceId: el.instanceId,
          effect: pFx,
          casterId: el.casterId,
          targetId: t.instanceId,
          priority: 2 + periodicIdx++,
          intensity: pFx.intensity * el.charges,
          failed: false,
        });
      }
    }

    if (!el.permanent && el.duration > 0) {
      el.duration -= 1;
      if (el.duration <= 0) {
        fadingList.push(el);
      }
    }
  }

  drainQueues(tc);

  for (const el of fadingList) {
    fadeElement(tc, el, 1);
  }
  drainQueues(tc);

  // 5. End of Turn: increment age, decrement all 20 Denials and 20 Protections by 1
  for (const id of state.livingIds) {
    const ch = state.characters[id];
    if (!ch || !ch.alive) continue;
    ch.age += 1;
    for (const d of ALL_DENIALS) {
      if (ch.denial[d] > 0) ch.denial[d] -= 1;
    }
    for (const p of ALL_PROTECTIONS) {
      if (ch.protection[p] > 0) ch.protection[p] -= 1;
    }
  }

  state.rngState = rng.state;
  state.winner = checkWinner(state);
  if (state.winner) {
    const msg =
      state.winner === 'draw'
        ? 'Battle ended in a Draw!'
        : state.winner === 'allies'
        ? 'Victory! Your squad triumphed!'
        : 'Defeat! The enemy squad prevailed.';
    recordStep(tc, 'victory', 0, './assets/images/Tittle.png', msg);
  } else {
    state.turn += 1;
    recordStep(tc, 'turn_end', 0, './assets/images/Tittle.png', `Turn ${state.turn - 1} complete.`);
  }

  return { state, steps: tc.steps };
}
