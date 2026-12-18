import type {
  ActionClass,
  ActionDefinition,
  ActionStyle,
  ActionType,
  DynamicEffectBindings,
  DynamicElementSelector,
  EffectDefinition,
  ElementChanger,
  ElementDef,
  GameDatabase,
  MetaEffectPatch,
  SkillDef,
  TargetResolver,
  TraitDef,
  TriggerCondition,
  TriggerEvent,
  TriggerReaction,
  TriggerRule,
  ValueFormula,
} from '../types/game';
import {
  evaluateActionBalance,
  evaluateEffectBalance,
  type BalanceReport,
} from './balance';
import { getBalanceConfig } from './balanceConfig';
import { getDecisionOptionLabel } from './decisions';
import { getItemSlotCost, isItemEquippable } from './items';
import { TRIGGER_EVENT_SEMANTICS, elementVerb } from './taxonomy';

function lookupEntityName(
  db: GameDatabase,
  type: EffectDefinition['type'],
  entityId?: string
): string {
  if (!entityId) return '(None)';
  if (type === 'Buff') return db.buffs.find((b) => b.id === entityId)?.name ?? entityId;
  if (type === 'Barrier') return db.barriers.find((b) => b.id === entityId)?.name ?? entityId;
  if (type === 'Item') return db.items.find((b) => b.id === entityId)?.name ?? entityId;
  if (type === 'Field') return db.fields.find((b) => b.id === entityId)?.name ?? entityId;
  if (type === 'Minion') return db.minions.find((b) => b.id === entityId)?.name ?? entityId;
  return entityId;
}

function lookupAnyEntityName(db: GameDatabase, id: string): string | undefined {
  return (
    db.buffs.find((x) => x.id === id)?.name ??
    db.barriers.find((x) => x.id === id)?.name ??
    db.items.find((x) => x.id === id)?.name ??
    db.fields.find((x) => x.id === id)?.name ??
    db.heroes.find((x) => x.id === id)?.name ??
    db.minions.find((x) => x.id === id)?.name
  );
}

export function prettifyFormulaExpr(expr: string, db?: GameDatabase): string {
  if (!db || !expr) return expr;
  return expr.replace(/(['"])([a-zA-Z0-9_-]+)\1/g, (full, _q, id) => {
    const name = lookupAnyEntityName(db, id);
    return name ? `[${name}]` : full;
  });
}

function resolveActionCastTimeLocal(action: ActionDefinition): number {
  if (typeof action.castTime === 'number') return Math.max(0, action.castTime);
  const p = action.priority ?? 100;
  if (p >= 500) return 0;
  if (p >= 200) return 250;
  if (p >= 100) return 500;
  if (p >= 50) return 1000;
  return Math.max(0, Math.round(2500 - p * 5));
}

function capitalizeFirst(s: string): string {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function lowercaseFirst(s: string): string {
  if (!s) return s;
  return s.charAt(0).toLowerCase() + s.slice(1);
}

/**
 * Returns the nearest speed adverb configured for `priority` in `db.balanceConfig.presets.priority`.
 */
export function getPriorityAdverb(priority: number, db?: GameDatabase): string {
  const tiers = [...getBalanceConfig(db).presets.priority.tiers].sort(
    (a, b) => a.value - b.value
  );
  if (tiers.length === 0) return '';

  let chosen = tiers[0];
  for (let i = 0; i < tiers.length - 1; i++) {
    const mid = (tiers[i].value + tiers[i + 1].value) / 2;
    if (priority < mid) {
      chosen = tiers[i];
      break;
    }
    chosen = tiers[i + 1];
  }
  return (chosen.adverb ?? '').trim();
}

export function formatTargetPhrase(target: TargetResolver | 'Holder'): string {
  switch (target) {
    case 'Holder':
      return 'the holder';
    case 'Aim':
      return 'the target';
    case 'Self':
    case 'Caster':
      return 'self';
    case 'Random':
      return 'a random combatant';
    case 'RandomAlly':
      return 'a random ally';
    case 'RandomFoe':
      return 'a random enemy';
    case 'All':
      return 'everyone';
    case 'AllAllies':
      return 'all allies';
    case 'AllFoes':
      return 'all enemies';
    case 'RandomHero':
      return 'a random hero';
    case 'RandomAlliedHero':
      return 'a random allied hero';
    case 'RandomEnemyHero':
      return 'a random enemy hero';
    case 'AllHeroes':
      return 'all heroes';
    case 'AllAlliedHeroes':
      return 'all allied heroes';
    case 'AllEnemyHeroes':
      return 'all enemy heroes';
    case 'RandomMinion':
      return 'a random minion';
    case 'RandomAlliedMinion':
      return 'a random allied minion';
    case 'RandomEnemyMinion':
      return 'a random enemy minion';
    case 'AllMinions':
      return 'all minions';
    case 'AllAlliedMinions':
      return 'all allied minions';
    case 'AllEnemyMinions':
      return 'all enemy minions';
    case 'TriggerCaster':
      return 'the triggering caster';
    case 'TriggerTarget':
      return 'the triggering target';
    case 'StoredTarget':
      return 'the stored target';
    case 'World':
      return 'the World Turn Clock';
  }
}

export function formatForEachSingular(target?: TargetResolver): string | null {
  switch (target) {
    case 'AllAlliedHeroes':
      return 'allied hero';
    case 'AllEnemyHeroes':
      return 'enemy hero';
    case 'AllHeroes':
      return 'hero';
    case 'AllAllies':
      return 'ally';
    case 'AllFoes':
      return 'enemy';
    case 'AllAlliedMinions':
      return 'allied minion';
    case 'AllEnemyMinions':
      return 'enemy minion';
    case 'AllMinions':
      return 'minion';
    case 'All':
      return 'combatant';
    default:
      return null;
  }
}

function resolveCrossedTarget(
  actionTarget: TargetResolver | undefined,
  effectTarget: TargetResolver
): {
  effectiveTarget: TargetResolver;
  targetPhrase: string;
  forEachSuffix: string;
} {
  if (effectTarget === 'Aim') {
    const resolved = actionTarget ?? 'Aim';
    return {
      effectiveTarget: resolved,
      targetPhrase: formatTargetPhrase(resolved),
      forEachSuffix: '',
    };
  }

  const singular = formatForEachSingular(actionTarget);
  return {
    effectiveTarget: effectTarget,
    targetPhrase: formatTargetPhrase(effectTarget),
    forEachSuffix: singular ? `, for each ${singular}` : '',
  };
}

export function describeFormula(
  formula: ValueFormula,
  db?: GameDatabase,
  options?: { triggerEvent?: TriggerEvent; useShortPronoun?: boolean; triggerReference?: boolean }
): string {
  if (formula.mode === 'flat') return `${formula.value}`;
  if (formula.mode === 'expr') return prettifyFormulaExpr(formula.expression.trim(), db) || '0';
  const sourceLabel = (() => {
    switch (formula.source) {
      case 'TriggerIntensity':
        if (options?.useShortPronoun) return 'it';
        if (options?.triggerEvent) {
          return `the ${TRIGGER_EVENT_SEMANTICS[options.triggerEvent].valueLabel}`;
        }
        return options?.triggerReference ? 'that' : 'trigger value';
      case 'ElementCharges':
        return 'element stacks';
      case 'CasterCurrentHP':
        return 'caster current HP';
      case 'CasterMaxHP':
        return 'caster max HP';
      case 'TargetCurrentHP':
        return 'target current HP';
      case 'TargetMaxHP':
        return 'target max HP';
      case 'CasterBuffCharges':
        return `${db?.buffs.find((b) => b.id === formula.refEntityId)?.name ?? 'buff'} stacks on caster`;
      case 'TargetBuffCharges':
        return `${db?.buffs.find((b) => b.id === formula.refEntityId)?.name ?? 'buff'} stacks on target`;
      case 'HolderBuffCharges':
        return `${db?.buffs.find((b) => b.id === formula.refEntityId)?.name ?? 'buff'} stacks on holder`;
      case 'StoredCount':
        return 'stored items count';
    }
  })();
  const offset = formula.flatOffset
    ? formula.flatOffset > 0
      ? ` + ${formula.flatOffset}`
      : ` - ${Math.abs(formula.flatOffset)}`
    : '';
  const stacks = formula.scaleByElementCharges ? ' × stacks' : '';
  return `${formula.percent}% of ${sourceLabel}${offset}${stacks}`;
}

interface DynamicSelectorMeta {
  kind: 'random' | 'superlative' | 'stored';
  adj: string;
  scope: 'target' | 'caster' | 'database';
}

const DYNAMIC_SELECTOR_META: Record<
  Exclude<DynamicElementSelector, 'Static'>,
  DynamicSelectorMeta
> = {
  RandomOnTarget: { kind: 'random', adj: 'a random', scope: 'target' },
  NewestOnTarget: { kind: 'superlative', adj: 'the newest', scope: 'target' },
  OldestOnTarget: { kind: 'superlative', adj: 'the oldest', scope: 'target' },
  StrongestOnTarget: { kind: 'superlative', adj: 'the strongest', scope: 'target' },
  WeakestOnTarget: { kind: 'superlative', adj: 'the weakest', scope: 'target' },
  LongestOnTarget: { kind: 'superlative', adj: 'the longest-lasting', scope: 'target' },
  ShortestOnTarget: { kind: 'superlative', adj: 'the shortest-lasting', scope: 'target' },
  StoredInTarget: { kind: 'stored', adj: 'the stored', scope: 'target' },
  StoredInTargetByDecision: { kind: 'stored', adj: 'the chosen stored', scope: 'target' },
  RandomOnCaster: { kind: 'random', adj: 'a random', scope: 'caster' },
  NewestOnCaster: { kind: 'superlative', adj: 'the newest', scope: 'caster' },
  OldestOnCaster: { kind: 'superlative', adj: 'the oldest', scope: 'caster' },
  StrongestOnCaster: { kind: 'superlative', adj: 'the strongest', scope: 'caster' },
  WeakestOnCaster: { kind: 'superlative', adj: 'the weakest', scope: 'caster' },
  LongestOnCaster: { kind: 'superlative', adj: 'the longest-lasting', scope: 'caster' },
  ShortestOnCaster: { kind: 'superlative', adj: 'the shortest-lasting', scope: 'caster' },
  StoredInCaster: { kind: 'stored', adj: 'the stored', scope: 'caster' },
  StoredInCasterByDecision: { kind: 'stored', adj: 'the chosen stored', scope: 'caster' },
  RandomOnDatabase: { kind: 'random', adj: 'a random', scope: 'database' },
};

function formatDynamicElementEffect(
  fx: EffectDefinition,
  op: ElementChanger,
  verb: string,
  amount: string,
  effectiveTarget: TargetResolver,
  targetPhrase: string,
  forEachSuffix: string,
  dur: string
): string {
  const selectorKey = fx.elementSelector as Exclude<DynamicElementSelector, 'Static'>;
  const meta = DYNAMIC_SELECTOR_META[selectorKey];
  const typeWord = fx.type.toLowerCase();
  const qty =
    amount === '1'
      ? ''
      : fx.type === 'Minion'
      ? `${amount}x `
      : `${amount} stacks of `;
  const nounPhrase = `${qty}${meta.adj} ${typeWord}`;
  const isRemoval = op === 'Remove' || op === 'Steal';
  const prep = isRemoval ? 'from' : 'on';

  if (meta.scope === 'target') {
    if (isRemoval) {
      return `${verb} ${nounPhrase} from ${targetPhrase}${forEachSuffix}${dur}`;
    }
    if (meta.kind === 'random') {
      return `${verb} ${nounPhrase} (of those on ${targetPhrase})${forEachSuffix}${dur}`;
    }
    return `${verb} ${nounPhrase} on ${targetPhrase}${forEachSuffix}${dur}`;
  }

  if (meta.scope === 'caster') {
    if (effectiveTarget === 'Self' || effectiveTarget === 'Caster') {
      if (isRemoval) {
        return `${verb} ${nounPhrase} from self${forEachSuffix}${dur}`;
      }
      if (meta.kind === 'random') {
        return `${verb} ${nounPhrase} (of those on self)${forEachSuffix}${dur}`;
      }
      return `${verb} ${nounPhrase} on self${forEachSuffix}${dur}`;
    }
    return `${verb} ${nounPhrase} from self ${prep} ${targetPhrase}${forEachSuffix}${dur}`;
  }

  // scope === 'database'
  if (fx.type === 'Minion' && op === 'Add' && effectiveTarget === 'Aim') {
    return `${verb} ${nounPhrase}${dur}`;
  }
  return `${verb} ${nounPhrase} ${prep} ${targetPhrase}${forEachSuffix}${dur}`;
}

export interface DescribeEffectOptions {
  actionTarget?: TargetResolver;
  lowercase?: boolean;
  includeChancePrefix?: boolean;
  elementContext?: ElementDef;
  triggerEvent?: TriggerEvent;
  useShortPronoun?: boolean;
  hasOwnerPerspective?: boolean;
  dynamicBindings?: DynamicEffectBindings;
}

function resolveTriggerTargetPhrase(
  target: TargetResolver | 'Holder',
  triggerEvent: TriggerEvent,
  hasOwnerPerspective: boolean
): string {
  const sem = TRIGGER_EVENT_SEMANTICS[triggerEvent];
  if (hasOwnerPerspective) {
    if (target === 'Self' || target === 'Holder') return 'yourself';
    if (!sem.passive && target === 'TriggerCaster') return 'yourself';
    if (sem.passive && target === 'TriggerTarget') return 'yourself';
  }
  if (target === 'TriggerCaster') return sem.casterLabel;
  if (target === 'TriggerTarget') return sem.targetLabel;
  return formatTargetPhrase(target);
}

export function describeEffect(
  fx: EffectDefinition,
  db: GameDatabase,
  formulaOverride?: ValueFormula,
  options?: DescribeEffectOptions
): string {
  const effectiveFormula = formulaOverride ?? fx.intensityFormula;
  const amount = effectiveFormula
    ? describeFormula(effectiveFormula, db, {
        triggerEvent: options?.triggerEvent,
        useShortPronoun: options?.useShortPronoun,
        triggerReference: Boolean(options?.triggerEvent),
      })
    : `${fx.intensity}`;
  const isScaledFormula = effectiveFormula?.mode === 'scaled';
  const timing =
    fx.classification === 'Periodic'
      ? 'every turn'
      : fx.classification === 'Modifier'
      ? '(while active)'
      : '';
  const acc = fx.accuracy < 100 ? ` [${fx.accuracy}% accuracy]` : '';

  const crossed = resolveCrossedTarget(options?.actionTarget, fx.target);
  const effectiveTarget = crossed.effectiveTarget;
  const forEachSuffix = crossed.forEachSuffix;
  const hasOwnerPerspective =
    options?.hasOwnerPerspective ?? options?.elementContext?.category !== 'Field';
  const targetPhrase = options?.triggerEvent
    ? resolveTriggerTargetPhrase(fx.target, options.triggerEvent, hasOwnerPerspective)
    : crossed.targetPhrase;

  const forceStr =
    options?.dynamicBindings?.force === 'FromTrigger'
      ? 'triggering'
      : fx.secondaryForce
      ? `${fx.force ?? 'Slashing'}+${fx.secondaryForce}`
      : fx.force ?? 'Slashing';

  let core = '';
  switch (fx.type) {
    case 'Damage':
      core = `deal ${amount} ${forceStr} damage to ${targetPhrase}${forEachSuffix}`;
      break;
    case 'Heal':
      core = `heal ${targetPhrase} for ${amount} (${forceStr})${forEachSuffix}`;
      break;
    case 'Buff':
    case 'Barrier':
    case 'Item':
    case 'Field':
    case 'Minion': {
      const op = fx.operation ?? 'Add';
      const verb = elementVerb(fx.type, op).toLowerCase();
      const dur = fx.durationFormula
        ? ` for +${describeFormula(fx.durationFormula, db, { triggerEvent: options?.triggerEvent })}t`
        : fx.durationInTurns && fx.durationInTurns > 0
        ? ` for +${fx.durationInTurns}t`
        : '';

      const boundEntity = options?.dynamicBindings?.entityId;
      if (boundEntity) {
        const boundName =
          boundEntity === 'FromLastModified'
            ? 'the last modified element'
            : boundEntity === 'FromStored'
            ? 'the stored element'
            : 'the triggering element';
        const prep = op === 'Remove' || op === 'Steal' ? 'from' : 'on';
        const qty = amount === '1' ? '' : `${amount}x `;
        core = `${verb} ${qty}${boundName} ${prep} ${targetPhrase}${forEachSuffix}${dur}`;
      } else if (fx.elementSelector && fx.elementSelector !== 'Static') {
        core = formatDynamicElementEffect(
          fx,
          op,
          verb,
          amount,
          effectiveTarget,
          targetPhrase,
          forEachSuffix,
          dur
        );
      } else {
        const selector = lookupEntityName(db, fx.type, fx.entityId);
        const charges = isScaledFormula ? `${amount} as ` : `${amount}x `;
        if (fx.type === 'Minion' && op === 'Add') {
          if (effectiveTarget === 'Aim' || (fx.target === 'Aim' && options?.actionTarget === 'Aim')) {
            core = `${verb} ${charges}${selector}${dur}`;
          } else {
            core = `${verb} ${charges}${selector} aimed at ${targetPhrase}${forEachSuffix}${dur}`;
          }
        } else {
          const prep = op === 'Remove' || op === 'Steal' ? 'from' : 'on';
          core = `${verb} ${charges}${selector} ${prep} ${targetPhrase}${forEachSuffix}${dur}`;
        }
      }
      break;
    }
    case 'Denial': {
      const op = fx.operation ?? 'Add';
      const prep = op === 'Remove' || op === 'Steal' ? 'from' : 'to';
      core = `${op.toLowerCase()} ${fx.denial ?? 'Stun'} (${amount}t) ${prep} ${targetPhrase}${forEachSuffix}`;
      break;
    }
    case 'Protection': {
      const op = fx.operation ?? 'Add';
      const prep = op === 'Remove' || op === 'Steal' ? 'from' : 'to';
      core = `${op.toLowerCase()} ${fx.protection ?? 'Dodge'} (${amount}t) ${prep} ${targetPhrase}${forEachSuffix}`;
      break;
    }
    case 'Bonus': {
      const numVal = typeof amount === 'number' ? amount : Number(amount);
      const isNum = Number.isFinite(numVal);
      const hint =
        fx.force === 'Critical' && isNum
          ? ` (${numVal >= 0 ? '+' : ''}${numVal}% crit chance)`
          : isNum
          ? ` (${numVal >= 0 ? '+' : ''}${(numVal * 0.1).toFixed(1)} flat)`
          : '';
      core = `${(fx.operation ?? 'Add').toLowerCase()} ${amount} ${forceStr} Potential${hint} on ${targetPhrase}${forEachSuffix}`;
      break;
    }
    case 'Resistance': {
      const numVal = typeof amount === 'number' ? amount : Number(amount);
      const isNum = Number.isFinite(numVal);
      const hint =
        fx.force === 'Critical' && isNum
          ? ` (${numVal >= 0 ? '-' : '+'}${Math.abs(numVal)}% crit chance)`
          : isNum
          ? ` (${numVal >= 0 ? '-' : '+'}${Math.abs(numVal * 0.1).toFixed(1)} flat)`
          : '';
      core = `${(fx.operation ?? 'Add').toLowerCase()} ${amount} ${forceStr} Resistance${hint} on ${targetPhrase}${forEachSuffix}`;
      break;
    }
    case 'Power':
    case 'Vulnerability':
      core = `${(fx.operation ?? 'Add').toLowerCase()} ${amount} ${forceStr} ${fx.type} on ${targetPhrase}${forEachSuffix}`;
      break;
    case 'Status':
      core = `${(fx.operation ?? 'Add').toLowerCase()} ${amount} ${(
        fx.statusKey ?? 'Maximum_Life'
      ).replace('_', ' ')} on ${targetPhrase}${forEachSuffix}`;
      break;
    case 'Variable': {
      const varKey = (fx.varKey || 'counter').trim() || 'counter';
      const varOp = fx.varOperation ?? 'set';
      const elName = fx.entityId ? lookupAnyEntityName(db, fx.entityId) ?? fx.entityId : '';
      const elSuffix = elName ? ` on ${elName}` : '';
      if (varOp === 'reset') {
        core = `reset variable "${varKey}" to 0${elSuffix}`;
      } else if (varOp === 'add') {
        core = `add ${amount} to variable "${varKey}"${elSuffix}`;
      } else if (varOp === 'subtract') {
        core = `subtract ${amount} from variable "${varKey}"${elSuffix}`;
      } else {
        core = `set variable "${varKey}" to ${amount}${elSuffix}`;
      }
      break;
    }
    default:
      core = `${fx.type} (${amount}) on ${targetPhrase}${forEachSuffix}`;
  }

  let body = `${core}${timing ? ' ' + timing : ''}`;

  if (options?.elementContext && fx.classification === 'Periodic') {
    const el = options.elementContext;
    if (el.permanent) {
      body += ', for the rest of the battle';
    } else if (el.duration > 0) {
      body += ` for ${el.duration} turn${el.duration === 1 ? '' : 's'}`;
    }
  }

  if (options?.includeChancePrefix && fx.absoluteChance && fx.chance < 100) {
    body = `${fx.chance}% chance to ${body}`;
  }

  const full = `${body}${acc}`.trim();
  return options?.lowercase ? full : capitalizeFirst(full);
}

export function describeCondition(cond: TriggerCondition, db: GameDatabase): string {
  if (cond.mode === 'expr') {
    return `${cond.leftExpr || '0'} ${cond.operator} ${cond.rightExpr || '0'}`;
  }
  let val = String(cond.value);
  if (
    cond.property === 'TargetHasBuff' ||
    cond.property === 'HolderHasBuff' ||
    cond.property === 'EffectElementId'
  ) {
    val =
      [...db.buffs, ...db.barriers, ...db.items, ...db.fields].find((b) => b.id === val)?.name ??
      val;
  }

  const eqVerb = cond.operator === '!=' ? 'is not' : 'is';
  switch (cond.property) {
    case 'EffectStatusKey':
      return `status ${eqVerb} ${val.replace('_', ' ')}`;
    case 'EffectIntensity':
      return `amount ${cond.operator} ${val}`;
    case 'TargetHasBuff':
      return cond.operator === '!=' ? `target lacks ${val}` : `target has ${val}`;
    case 'HolderHasBuff':
      return cond.operator === '!=' ? `holder lacks ${val}` : `holder has ${val}`;
    case 'EffectElementId':
      return `element ${eqVerb} ${val}`;
    case 'ElementCharges':
      return `stacks ${cond.operator} ${val}`;
    case 'EffectForce':
      return `force ${eqVerb} ${val}`;
    case 'EffectType':
      return `effect ${eqVerb} ${val}`;
    case 'EffectDenial':
      return `denial ${eqVerb} ${val}`;
    case 'EffectProtection':
      return `protection ${eqVerb} ${val}`;
    case 'EffectOperation':
      return `operation ${eqVerb} ${val}`;
    case 'EffectClass':
      return `timing ${eqVerb} ${val}`;
    case 'ActionClass':
    case 'ActionType':
    case 'ActionStyle':
    case 'ActionAct':
      return `${cond.property.replace('Action', 'action ').toLowerCase()} ${eqVerb} ${val}`;
    case 'TargetIsSelf':
      return val === 'false' ? 'target is not self' : 'targeting self';
    case 'CasterIsAlly':
      return val === 'false' ? 'caster is an enemy' : 'caster is an ally';
    default:
      return `${cond.property} ${cond.operator} ${val}`;
  }
}

function describeMetaPatch(
  kind: 'mutate' | 'clone',
  patch: MetaEffectPatch,
  db: GameDatabase,
  formatTarget: (t: TargetResolver | 'Holder') => string,
  triggerEvent?: TriggerEvent,
  useShortPronoun?: boolean
): string {
  const parts: string[] = [];
  if (patch.cancel) {
    parts.push(`cancel it${patch.failReason ? ` (${patch.failReason})` : ''}`);
  }
  if (patch.type) {
    const fStr = patch.force ? ` (${patch.force})` : '';
    parts.push(
      kind === 'mutate' ? `transform it into ${patch.type}${fStr}` : `as ${patch.type}${fStr}`
    );
  } else if (patch.force) {
    parts.push(`change its force to ${patch.force}`);
  }
  if (patch.target) {
    parts.push(
      kind === 'clone' ? `onto ${formatTarget(patch.target)}` : `redirect it to ${formatTarget(patch.target)}`
    );
  }
  if (patch.caster) {
    parts.push(`with caster ${formatTarget(patch.caster)}`);
  }
  if (patch.intensityFormula) {
    const fText = describeFormula(patch.intensityFormula, db, {
      triggerEvent,
      useShortPronoun,
      triggerReference: Boolean(triggerEvent),
    });
    const op = patch.intensityOperation ?? 'set';
    if (op === 'multiplyPercent') {
      const pctStr =
        patch.intensityFormula.mode === 'flat' ? `${patch.intensityFormula.value}%` : fText;
      parts.push(`at ${pctStr} of ${useShortPronoun ? 'it' : 'trigger value'}`);
    } else if (op === 'add') {
      parts.push(`add ${fText} to it`);
    } else {
      parts.push(`set value to ${fText}`);
    }
  }
  if (patch.ignoreProtection) {
    parts.push(`ignoring ${patch.ignoreProtection} protection`);
  }
  if (parts.length === 0) {
    return kind === 'clone' ? 'clone the triggering effect' : 'modify the triggering event';
  }
  return kind === 'clone' ? `clone it ${parts.join(' ')}` : parts.join(', ');
}

export function describeReaction(
  reaction: TriggerReaction,
  db: GameDatabase,
  triggerEvent?: TriggerEvent,
  options?: { lowercase?: boolean; useShortPronoun?: boolean; hasOwnerPerspective?: boolean }
): string {
  const hasOwnerPerspective = options?.hasOwnerPerspective ?? true;
  const formatTarget = (t: TargetResolver | 'Holder'): string => {
    if (triggerEvent) {
      return resolveTriggerTargetPhrase(t, triggerEvent, hasOwnerPerspective);
    }
    return formatTargetPhrase(t);
  };

  let out = '';
  switch (reaction.kind) {
    case 'dispatchEffect':
      return describeEffect(reaction.effect, db, reaction.intensityFormula, {
        includeChancePrefix: true,
        triggerEvent,
        lowercase: options?.lowercase,
        useShortPronoun: options?.useShortPronoun,
        hasOwnerPerspective,
        dynamicBindings: reaction.dynamicBindings,
      });
    case 'mutateTriggering':
      out = describeMetaPatch(
        'mutate',
        reaction.patch,
        db,
        formatTarget,
        triggerEvent,
        options?.useShortPronoun
      );
      break;
    case 'cloneTriggering':
      out = describeMetaPatch(
        'clone',
        reaction.patch,
        db,
        formatTarget,
        triggerEvent,
        options?.useShortPronoun
      );
      break;
    case 'logAnnouncement':
      out = `announce "${reaction.message}"`;
      break;
    case 'modifyEventIntensity':
      out = `${
        reaction.operation === 'multiplyPercent'
          ? 'scale'
          : reaction.operation === 'add'
          ? 'add'
          : 'set'
      } event intensity by ${describeFormula(reaction.formula, db, {
        triggerEvent,
        useShortPronoun: options?.useShortPronoun,
        triggerReference: Boolean(triggerEvent),
      })}`;
      break;
    case 'cancelEvent':
      out = `cancel triggering event${reaction.reason ? ` (${reaction.reason})` : ''}`;
      break;
    case 'redirectEvent':
      out = `redirect target to ${formatTarget(reaction.newTarget)}`;
      break;
    case 'ignoreProtection':
      out = `ignore ${reaction.protection} protection`;
      break;
    case 'generateAction':
      out = `queue extra action [${reaction.action.name}] on ${formatTarget(reaction.aimTarget)}`;
      break;
    case 'storageOp': {
      const srcLabel =
        reaction.source === 'LastModifiedElement' ? 'last modified element' : reaction.source;
      out = `${reaction.op === 'add' ? 'store' : 'remove'} ${srcLabel} in element storage`;
      break;
    }
    case 'setCharges':
      out = `${reaction.operation === 'add' ? 'add' : 'set'} element stacks to ${describeFormula(
        reaction.formula,
        db,
        {
          triggerEvent,
          useShortPronoun: options?.useShortPronoun,
          triggerReference: Boolean(triggerEvent),
        }
      )}`;
      break;
    case 'setVar': {
      const key = (reaction.varKey || 'counter').trim() || 'counter';
      if (reaction.operation === 'reset') {
        out = `reset variable "${key}" to 0`;
      } else {
        const fText = reaction.formula
          ? describeFormula(reaction.formula, db, {
              triggerEvent,
              useShortPronoun: options?.useShortPronoun,
              triggerReference: Boolean(triggerEvent),
            })
          : '0';
        if (reaction.operation === 'add') out = `add ${fText} to variable "${key}"`;
        else if (reaction.operation === 'subtract') out = `subtract ${fText} from variable "${key}"`;
        else out = `set variable "${key}" to ${fText}`;
      }
      break;
    }
  }

  return options?.lowercase ? out : capitalizeFirst(out);
}

export function describeTriggerRule(
  rule: TriggerRule,
  db: GameDatabase,
  options?: { isField?: boolean }
): string {
  const semantics = TRIGGER_EVENT_SEMANTICS[rule.event];
  const whenPart = semantics?.whenClause ?? `When ${rule.event}`;
  const condPart =
    rule.conditions.length > 0
      ? ` (if ${rule.conditions.map((c) => describeCondition(c, db)).join(' and ')})`
      : '';
  const hasOwnerPerspective = !options?.isField;
  const reacts = rule.reactions
    .map((r, idx) =>
      describeReaction(r, db, rule.event, {
        lowercase: true,
        useShortPronoun: idx === 0 && rule.conditions.length === 0,
        hasOwnerPerspective,
      })
    )
    .join(', and ');
  return `${whenPart}${condPart}, ${reacts || '(no reaction)'}`;
}

function canFactorOrPool(effects: EffectDefinition[]): boolean {
  if (effects.length < 2) return false;
  const first = effects[0];
  const isElementType =
    first.type === 'Buff' ||
    first.type === 'Barrier' ||
    first.type === 'Item' ||
    first.type === 'Field' ||
    first.type === 'Minion';
  if (!isElementType) return false;

  const op = first.operation ?? 'Add';
  return effects.every(
    (e) =>
      e.type === first.type &&
      (e.operation ?? 'Add') === op &&
      e.target === first.target &&
      e.accuracy === 100 &&
      e.classification === first.classification &&
      (!e.elementSelector || e.elementSelector === 'Static') &&
      !e.intensityFormula &&
      !e.durationFormula &&
      !e.durationInTurns &&
      e.decisionBound === 0
  );
}

/**
 * Generates a natural-language sentence describing an Action, crossing action/effect targets,
 * normalizing weighted OR pools into percentages, and prefixing priority speed adverbs.
 */
export function describeActionFluid(
  action: ActionDefinition,
  db: GameDatabase,
  options?: { includePriorityAdverb?: boolean; skillContext?: SkillDef }
): string {
  if (action.effects.length === 0) {
    return 'Does nothing.';
  }

  const formatDecisionTag = (e: EffectDefinition): string => {
    if (!options?.skillContext || e.decisionBound === 0) return '';
    if (e.decisionBound > 0) {
      return `[${getDecisionOptionLabel(options.skillContext, e.decisionBound)}] `;
    }
    return `[Decision > ${-e.decisionBound}] `;
  };

  const orEffects = action.effects.filter((e) => !e.absoluteChance);
  const andEffects = action.effects.filter((e) => e.absoluteChance);
  const poolTotal = orEffects.reduce((s, e) => s + Math.max(0, e.chance), 0);

  const clauses: string[] = [];

  if (orEffects.length === 1) {
    const e = orEffects[0];
    const clause = describeEffect(e, db, undefined, {
      actionTarget: action.target,
      lowercase: true,
    });
    const pct = poolTotal > 0 ? Math.round((e.chance / poolTotal) * 100) : e.chance;
    clauses.push(`${formatDecisionTag(e)}${pct < 100 ? `${pct}% chance to ${clause}` : clause}`);
  } else if (orEffects.length >= 2) {
    if (canFactorOrPool(orEffects)) {
      const first = orEffects[0];
      const op = first.operation ?? 'Add';
      const verb = elementVerb(first.type, op).toLowerCase();
      const { effectiveTarget, targetPhrase, forEachSuffix } = resolveCrossedTarget(
        action.target,
        first.target
      );
      const itemsText = orEffects
        .map((e) => {
          const name = lookupEntityName(db, e.type, e.entityId);
          const pct = poolTotal > 0 ? Math.round((e.chance / poolTotal) * 100) : 0;
          return `${e.intensity}x ${name} (${pct}%)`;
        })
        .join(' or ');

      if (first.type === 'Minion' && op === 'Add') {
        if (effectiveTarget === 'Aim') {
          clauses.push(`${verb} ${itemsText}`);
        } else {
          clauses.push(`${verb} ${itemsText} aimed at ${targetPhrase}${forEachSuffix}`);
        }
      } else {
        const prep = op === 'Remove' || op === 'Steal' ? 'from' : 'on';
        clauses.push(`${verb} ${itemsText} ${prep} ${targetPhrase}${forEachSuffix}`);
      }
    } else {
      const branches = orEffects.map((e) => {
        const pct = poolTotal > 0 ? Math.round((e.chance / poolTotal) * 100) : 0;
        const clause = describeEffect(e, db, undefined, {
          actionTarget: action.target,
          lowercase: true,
        });
        return `${formatDecisionTag(e)}${clause} (${pct}%)`;
      });
      clauses.push(branches.join(' or '));
    }
  }

  for (const e of andEffects) {
    clauses.push(
      `${formatDecisionTag(e)}${describeEffect(e, db, undefined, {
        actionTarget: action.target,
        lowercase: true,
        includeChancePrefix: true,
      })}`
    );
  }

  const combined =
    clauses.length === 2
      ? `${clauses[0]}, and ${clauses[1]}`
      : clauses.join('; ');

  const adverb =
    options?.includePriorityAdverb === true
      ? getPriorityAdverb(resolveActionCastTimeLocal(action), db)
      : '';

  const sentence = adverb ? `${adverb} ${lowercaseFirst(combined)}` : capitalizeFirst(combined);
  return sentence.endsWith('.') ? sentence : `${sentence}.`;
}

export function describeAction(action: ActionDefinition, db: GameDatabase): string {
  return describeActionFluid(action, db);
}

export function describeElement(el: ElementDef, db: GameDatabase): string {
  const parts: string[] = [];
  let hasPeriodicTimingAttached = false;

  for (const fx of el.effects) {
    if (fx.classification === 'Periodic') hasPeriodicTimingAttached = true;
    parts.push(
      describeEffect(fx, db, undefined, {
        includeChancePrefix: true,
        elementContext: el,
      })
    );
  }

  for (const rule of el.triggers) {
    parts.push(describeTriggerRule(rule, db, { isField: el.category === 'Field' }));
  }

  if (parts.length === 0) {
    if (el.text) parts.push(el.text.replace(/\.+$/, ''));
  }

  if (!hasPeriodicTimingAttached) {
    if (el.permanent) {
      parts.push('Lasts for the rest of the battle');
    } else if (el.duration > 0) {
      parts.push(`Lasts ${el.duration} turn${el.duration === 1 ? '' : 's'}`);
    }
  }

  if (el.category === 'Item') {
    if (!isItemEquippable(el)) {
      parts.push('Conjured in battle only');
    } else {
      const slotName = el.itemConfig?.slotType === 'Any' || !el.itemConfig?.slotType ? 'Gear' : el.itemConfig.slotType;
      const cost = getItemSlotCost(el);
      parts.push(`Equippable ${slotName} (${cost} slot${cost === 1 ? '' : 's'})`);
    }
    if (el.itemConfig?.usesPerBattle && el.itemConfig.usesPerBattle > 0) {
      const uses = el.itemConfig.usesPerBattle;
      parts.push(
        `${uses === 1 ? 'Once' : `${uses}x`} per battle${
          el.itemConfig.consumeOnExhaust ? ' (breaks until next battle)' : ' (recharges next battle)'
        }`
      );
    }
  }

  if (el.unique) {
    parts.push('Only one of these can be active at a time');
  }

  if (parts.length === 0) return 'No active effects.';
  return parts.map((p) => p.replace(/\.+$/, '')).join('. ') + '.';
}

export interface DescribedEffectNode {
  effect: EffectDefinition;
  summary: string;
  chanceMode: 'AND' | 'OR';
  sharePct: number;
  effectiveTargetLabel: string;
  balance: BalanceReport;
}

export interface DescribedActionNode {
  action: ActionDefinition;
  classificationLabel: string;
  priority: number;
  adverb: string;
  decisionLabel?: string;
  fluidSummary: string;
  effects: DescribedEffectNode[];
  balance: BalanceReport;
}

export interface SkillDescriptionModel {
  sharedClassification?: {
    actionType: ActionType;
    actionStyle: ActionStyle;
    actionClass: ActionClass;
    label: string;
  };
  sharedPriority?: {
    priority: number;
    adverb: string;
  };
  summaryText: string;
  actions: DescribedActionNode[];
}

export function buildSkillDescriptionModel(
  item: SkillDef | TraitDef,
  db: GameDatabase,
  isSkill = 'decisionBounds' in item
): SkillDescriptionModel {
  const actions = item.actions;
  if (actions.length === 0) {
    return {
      summaryText: item.text || 'No active actions.',
      actions: [],
    };
  }

  const first = actions[0];
  const firstCastTime = resolveActionCastTimeLocal(first);
  const allSameClass = actions.every(
    (a) =>
      a.actionType === first.actionType &&
      a.actionStyle === first.actionStyle &&
      a.actionClass === first.actionClass
  );
  const sharedClassification = allSameClass
    ? {
        actionType: first.actionType,
        actionStyle: first.actionStyle,
        actionClass: first.actionClass,
        label: `${first.actionType} · ${first.actionStyle} · ${first.actionClass}`,
      }
    : undefined;

  const allSamePriority = actions.every((a) => resolveActionCastTimeLocal(a) === firstCastTime);
  const sharedPriority = allSamePriority
    ? { priority: firstCastTime, adverb: getPriorityAdverb(firstCastTime, db) }
    : undefined;

  const describedActions: DescribedActionNode[] = actions.map((act) => {
    const orTotal = act.effects
      .filter((e) => !e.absoluteChance)
      .reduce((s, e) => s + Math.max(0, e.chance), 0);

    const effects: DescribedEffectNode[] = act.effects.map((fx) => {
      const sharePct = fx.absoluteChance
        ? fx.chance
        : orTotal > 0
        ? Math.round((fx.chance / orTotal) * 100)
        : 0;
      const crossed = resolveCrossedTarget(act.target, fx.target);
      const decPrefix =
        isSkill && fx.decisionBound > 0
          ? `[${getDecisionOptionLabel(item as SkillDef, fx.decisionBound)}] `
          : isSkill && fx.decisionBound < 0
          ? `[Decision > ${-fx.decisionBound}] `
          : '';
      return {
        effect: fx,
        summary: `${decPrefix}${describeEffect(fx, db, undefined, {
          actionTarget: act.target,
          includeChancePrefix: true,
        })}`,
        chanceMode: fx.absoluteChance ? 'AND' : 'OR',
        sharePct,
        effectiveTargetLabel: `${crossed.targetPhrase}${crossed.forEachSuffix}`,
        balance: evaluateEffectBalance(fx, db, fx.absoluteChance ? undefined : orTotal),
      };
    });

    const decisionLabel =
      isSkill && act.decisionBound > 0
        ? getDecisionOptionLabel(item as SkillDef, act.decisionBound)
        : act.decisionBound < 0
        ? `Choice > ${-act.decisionBound}`
        : undefined;

    const actCt = resolveActionCastTimeLocal(act);
    return {
      action: act,
      classificationLabel: `${act.actionType} · ${act.actionStyle} · ${act.actionClass}`,
      priority: actCt,
      adverb: getPriorityAdverb(actCt, db),
      decisionLabel,
      fluidSummary: describeActionFluid(act, db, {
        skillContext: isSkill ? (item as SkillDef) : undefined,
      }),
      effects,
      balance: evaluateActionBalance(act, db, isSkill),
    };
  });

  // Build concise, fluid overall summary text
  const summaryLines = describedActions.map((da) => {
    const classTag = !sharedClassification ? `[${da.classificationLabel}] ` : '';
    const choiceTag = da.decisionLabel ? `${da.decisionLabel}: ` : '';
    return `${choiceTag}${classTag}${da.fluidSummary}`;
  });

  return {
    sharedClassification,
    sharedPriority,
    summaryText: summaryLines.join('\n'),
    actions: describedActions,
  };
}

export function describeSkillOrTrait(item: SkillDef | TraitDef, db: GameDatabase): string {
  return buildSkillDescriptionModel(item, db).summaryText;
}
