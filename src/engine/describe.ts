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
  Force,
  GameDatabase,
  HeroDef,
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

function humanizeVarKey(key: string): string {
  const lower = key.toLowerCase();
  if (lower === 'storedheal' || lower === 'storedhealing') return 'stored healing';
  if (lower === 'storeddmg' || lower === 'storeddamage') return 'stored damage';
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .trim()
    .toLowerCase();
}

function translateScopeLabel(scopeRaw?: string): string {
  const s = (scopeRaw ?? 'all').toLowerCase();
  if (s === 'allies' || s === 'ally') return 'allied';
  if (s === 'enemies' || s === 'enemy' || s === 'foes' || s === 'foe') return 'enemy';
  return 'living';
}

function unwrapOuterRounding(expr: string): string {
  const trimmed = expr.trim();
  const match = trimmed.match(/^(?:floor|ceil|round)\s*\((.*)\)$/i);
  return match ? match[1].trim() : trimmed;
}

export function prettifyFormulaExpr(expr: string, db?: GameDatabase): string {
  if (!expr) return expr;
  let out = expr.trim();

  // Common exact patterns first
  if (/^living\.all\s*\*\s*element\.stacks$/i.test(out)) {
    return '1 per living combatant × stacks';
  }

  // Unwrap floor/ceil/round for cleaner prose
  out = unwrapOuterRounding(out);

  // var(caster|target|holder, 'elemId', 'varKey')
  out = out.replace(
    /var\s*\(\s*[a-zA-Z_]+\s*,\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]+)['"]\s*\)/gi,
    (_full, elId, varKey) => {
      const elName = (db && lookupAnyEntityName(db, elId)) ?? elId;
      return `the ${humanizeVarKey(varKey)} from ${elName}`;
    }
  );

  // countMinions('minionId', 'scope')
  out = out.replace(
    /countMinions\s*\(\s*['"]([^'"]+)['"](?:\s*,\s*['"]([^'"]+)['"])?\s*\)/gi,
    (_full, minionId, scope) => {
      const name = (db && lookupAnyEntityName(db, minionId)) ?? minionId;
      return `${translateScopeLabel(scope)} ${name} count`;
    }
  );

  // countBuff('buffId', 'scope')
  out = out.replace(
    /countBuff\s*\(\s*['"]([^'"]+)['"](?:\s*,\s*['"]([^'"]+)['"])?\s*\)/gi,
    (_full, buffId, scope) => {
      const name = (db && lookupAnyEntityName(db, buffId)) ?? buffId;
      const s = (scope ?? 'all').toLowerCase();
      const who = s === 'allies' ? 'allies' : s === 'enemies' || s === 'foes' ? 'enemies' : 'combatants';
      return `${who} with ${name}`;
    }
  );

  // periodicDamage(target[, 'Force'])
  out = out.replace(
    /periodicDamage\s*\(\s*([a-zA-Z_]+)(?:\s*,\s*['"]([^'"]+)['"])?\s*\)/gi,
    (_full, whoRaw, forceName) => {
      const who = whoRaw.toLowerCase();
      const owner =
        who === 'caster' || who === 'holder' || who === 'self'
          ? 'your'
          : "the target's";
      return forceName
        ? `${owner} periodic ${forceName} damage`
        : `${owner} periodic damage`;
    }
  );

  // Current Health % ratio (e.g. holder.hp / holder.maxHp or caster.hp / caster.maxHp)
  out = out.replace(
    /\b(?:holder|caster|self)\.hp\s*\/\s*(?:holder|caster|self)\.maxHp\b/gi,
    'your Current Health %'
  );
  out = out.replace(
    /\btarget\.hp\s*\/\s*target\.maxHp\b/gi,
    "the target's Current Health %"
  );

  // Humanize standard tokens
  const tokenMap: Array<[RegExp, string]> = [
    [/\btrigger\.overheal\b/g, 'overhealing'],
    [/\btrigger\.intensity\b/g, 'the triggering amount'],
    [/\bcaster\.maxHp\b/g, 'your Maximum Health'],
    [/\bcaster\.missingHp\b/g, 'your Missing Health'],
    [/\bcaster\.hp\b/g, 'your Current Health'],
    [/\bcaster\.speed\b/g, 'your Speed'],
    [/\bcaster\.skillStreak\b/g, 'consecutive uses'],
    [/\btarget\.maxHp\b/g, "the target's Maximum Health"],
    [/\btarget\.missingHp\b/g, "the target's Missing Health"],
    [/\btarget\.hp\b/g, "the target's Current Health"],
    [/\btarget\.speed\b/g, "the target's Speed"],
    [/\belement\.stacks\b/g, 'stacks'],
    [/\bliving\.allies\b/g, 'living allies'],
    [/\bliving\.enemies\b/g, 'living enemies'],
    [/\bliving\.all\b/g, 'living combatants'],
    [/\bdecision\b/g, 'your chosen value'],
  ];
  // effectiveSequence(N)
  out = out.replace(/effectiveSequence\s*\(\s*(\d+)\s*\)/gi, (_full, n) => `total sequence count (${n})`);
  // buffStacks(who, 'id')
  out = out.replace(
    /buffStacks\s*\(\s*[a-zA-Z_]+\s*,\s*['"]([^'"]+)['"]\s*\)/gi,
    (_full, buffId) => (db && lookupAnyEntityName(db, buffId)) ?? buffId
  );
  // stat(who, 'key')
  out = out.replace(
    /stat\s*\(\s*[a-zA-Z_]+\s*,\s*['"]([^'"]+)['"]\s*\)/gi,
    (_full, key) => humanizeVarKey(key)
  );
  for (const [re, replacement] of tokenMap) {
    out = out.replace(re, replacement);
  }

  // Fallback quoted entity ID replacement
  if (db) {
    out = out.replace(/(['"])([a-zA-Z0-9_-]+)\1/g, (full, _q, id) => {
      const name = lookupAnyEntityName(db, id);
      return name ? `[${name}]` : full;
    });
  }

  return out;
}

function describeSequenceFormula(
  formula: ValueFormula,
  db?: GameDatabase,
  options?: { triggerEvent?: TriggerEvent }
): string {
  if (formula.mode === 'flat') {
    return `${formula.value} time${formula.value === 1 ? '' : 's'}`;
  }
  if (formula.mode === 'expr') {
    const raw = formula.expression.trim();
    if (/^\d+$/.test(raw)) {
      const n = Number(raw);
      return `${n} time${n === 1 ? '' : 's'}`;
    }
    const perMatch = raw.match(/^(?:(?:floor|ceil|round)\s*\(\s*)?(.+?)\s*\/\s*(\d+(?:\.\d+)?)\s*\)?$/i);
    if (perMatch) {
      const subject = prettifyFormulaExpr(perMatch[1], db);
      const divisor = perMatch[2];
      return `once for each ${divisor} of ${subject}`;
    }
  }
  return `${describeFormula(formula, db, { triggerEvent: options?.triggerEvent })} times`;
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
      return 'yourself';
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
    case 'Master':
      return 'its master';
    case 'LinkPartner':
      return 'its linked partner';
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
  RandomDebuffOnTarget: { kind: 'random', adj: 'a random debuff', scope: 'target' },
  NewestDebuffOnTarget: { kind: 'superlative', adj: 'the newest debuff', scope: 'target' },
  OldestDebuffOnTarget: { kind: 'superlative', adj: 'the oldest debuff', scope: 'target' },
  NewestOnTarget: { kind: 'superlative', adj: 'the newest', scope: 'target' },
  OldestOnTarget: { kind: 'superlative', adj: 'the oldest', scope: 'target' },
  StrongestOnTarget: { kind: 'superlative', adj: 'the strongest', scope: 'target' },
  WeakestOnTarget: { kind: 'superlative', adj: 'the weakest', scope: 'target' },
  LongestOnTarget: { kind: 'superlative', adj: 'the longest-lasting', scope: 'target' },
  ShortestOnTarget: { kind: 'superlative', adj: 'the shortest-lasting', scope: 'target' },
  StoredInTarget: { kind: 'stored', adj: 'the stored', scope: 'target' },
  StoredInTargetByDecision: { kind: 'stored', adj: 'the chosen stored', scope: 'target' },
  RandomOnCaster: { kind: 'random', adj: 'a random', scope: 'caster' },
  RandomDebuffOnCaster: { kind: 'random', adj: 'a random debuff', scope: 'caster' },
  NewestDebuffOnCaster: { kind: 'superlative', adj: 'the newest debuff', scope: 'caster' },
  OldestDebuffOnCaster: { kind: 'superlative', adj: 'the oldest debuff', scope: 'caster' },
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
        return `${verb} ${nounPhrase} from yourself${forEachSuffix}${dur}`;
      }
      if (meta.kind === 'random') {
        return `${verb} ${nounPhrase} (of those on yourself)${forEachSuffix}${dur}`;
      }
      return `${verb} ${nounPhrase} on yourself${forEachSuffix}${dur}`;
    }
    return `${verb} ${nounPhrase} from yourself ${prep} ${targetPhrase}${forEachSuffix}${dur}`;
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
  const periodN = Math.max(1, Math.floor(fx.periodTurns ?? 1));
  const timing =
    fx.classification === 'Periodic'
      ? periodN > 1
        ? `every ${periodN} turns`
        : 'every turn'
      : fx.classification === 'Modifier'
      ? '(while active)'
      : '';
  const acc = fx.accuracy < 100 ? ` [${fx.accuracy}% accuracy]` : '';

  const crossed = resolveCrossedTarget(options?.actionTarget, fx.target);
  const effectiveTarget = crossed.effectiveTarget;
  const forEachSuffix = crossed.forEachSuffix;
  const hasOwnerPerspective =
    options?.hasOwnerPerspective ?? options?.elementContext?.category !== 'Field';
  const isFieldPeriodicAim =
    options?.elementContext?.category === 'Field' &&
    fx.classification === 'Periodic' &&
    fx.target === 'Aim';
  const targetPhrase = options?.triggerEvent
    ? resolveTriggerTargetPhrase(fx.target, options.triggerEvent, hasOwnerPerspective)
    : isFieldPeriodicAim
    ? 'everyone'
    : crossed.targetPhrase;

  const formatForceToken = (f?: string) =>
    f === 'RandomAtomic' ? 'random' : f ?? 'Slashing';
  const forceStr =
    options?.dynamicBindings?.force === 'FromTrigger'
      ? 'triggering'
      : fx.secondaryForce
      ? `${formatForceToken(fx.force)}+${formatForceToken(fx.secondaryForce)}`
      : formatForceToken(fx.force);

  let core = '';
  switch (fx.type) {
    case 'Damage':
      if (amount.startsWith('the stored ')) {
        core = `deal ${amount} as ${forceStr} damage to ${targetPhrase}${forEachSuffix}`;
      } else {
        core = `deal ${amount} ${forceStr} damage to ${targetPhrase}${forEachSuffix}`;
      }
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

      const isSelfAdd =
        op === 'Add' &&
        fx.type !== 'Minion' &&
        fx.type !== 'Field' &&
        (effectiveTarget === 'Self' || effectiveTarget === 'Caster' || targetPhrase === 'yourself');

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
        core = isSelfAdd
          ? `gain ${qty}${boundName}${dur}`
          : `${verb} ${qty}${boundName} ${prep} ${targetPhrase}${forEachSuffix}${dur}`;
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
          if (fx.scaleMinionHpByIntensity) {
            core = `${verb} ${selector} with ${amount} Max HP${dur}`;
          } else if (effectiveTarget === 'Aim' || (fx.target === 'Aim' && options?.actionTarget === 'Aim')) {
            core = `${verb} ${charges}${selector}${dur}`;
          } else {
            core = `${verb} ${charges}${selector} aimed at ${targetPhrase}${forEachSuffix}${dur}`;
          }
        } else if (fx.type === 'Field' && op === 'Add') {
          if (effectiveTarget === 'Self' || effectiveTarget === 'Caster' || targetPhrase === 'yourself') {
            const fieldDef = db.fields.find((f) => f.id === fx.entityId);
            const filteredIds = Array.from(
              new Set(
                (fieldDef?.effects ?? [])
                  .flatMap((e) => [e.casterFilterDefId, e.targetFilterDefId])
                  .filter((id): id is string => Boolean(id))
              )
            );
            if (filteredIds.length === 1) {
              const unitName = lookupAnyEntityName(db, filteredIds[0]) ?? filteredIds[0];
              core = `${verb} ${charges}${selector} for ${unitName}${dur}`;
            } else {
              core = `${verb} ${charges}${selector}${dur}`;
            }
          } else {
            core = `${verb} ${charges}${selector} for ${targetPhrase}${forEachSuffix}${dur}`;
          }
        } else if (isSelfAdd) {
          core = `gain ${charges}${selector}${dur}`;
        } else {
          const prep = op === 'Remove' || op === 'Steal' ? 'from' : 'on';
          core = `${verb} ${charges}${selector} ${prep} ${targetPhrase}${forEachSuffix}${dur}`;
        }
      }
      break;
    }
    case 'Denial': {
      const op = fx.operation ?? 'Add';
      if (fx.classification === 'Modifier' && op === 'Add') {
        const modTarget =
          options?.elementContext && (fx.target === 'Self' || fx.target === 'Caster')
            ? 'the holder'
            : targetPhrase;
        core = `keep ${modTarget} under ${fx.denial ?? 'Stun'}${forEachSuffix}`;
      } else {
        const prep = op === 'Remove' || op === 'Steal' ? 'from' : 'to';
        core = `${op.toLowerCase()} ${fx.denial ?? 'Stun'} (${amount}t) ${prep} ${targetPhrase}${forEachSuffix}`;
      }
      break;
    }
    case 'Protection': {
      const op = fx.operation ?? 'Add';
      if (fx.classification === 'Modifier' && op === 'Add') {
        const modTarget =
          options?.elementContext && (fx.target === 'Self' || fx.target === 'Caster')
            ? 'the holder'
            : targetPhrase;
        core = `keep ${modTarget} protected by ${fx.protection ?? 'Dodge'}${forEachSuffix}`;
      } else {
        const prep = op === 'Remove' || op === 'Steal' ? 'from' : 'to';
        core = `${op.toLowerCase()} ${fx.protection ?? 'Dodge'} (${amount}t) ${prep} ${targetPhrase}${forEachSuffix}`;
      }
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
    case 'Status': {
      const op = fx.operation ?? 'Add';
      const sKey = fx.statusKey ?? 'Maximum_Life';
      const forceTag = fx.force ? ` (${forceStr})` : '';
      if (op === 'Steal' && sKey === 'Current_Life' && (!fx.secondaryStatusKey || fx.secondaryStatusKey === 'Current_Life')) {
        let toCaster = '';
        if (fx.casterFilterDefId) {
          const casterUnitName = lookupAnyEntityName(db, fx.casterFilterDefId) ?? fx.casterFilterDefId;
          const scopePrefix = fx.caster.includes('Allied')
            ? 'allied '
            : fx.caster.includes('Enemy')
            ? 'enemy '
            : '';
          toCaster = ` to ${scopePrefix}${casterUnitName}`;
        } else if (fx.caster && fx.caster !== 'Caster' && fx.caster !== 'Self') {
          toCaster = ` to ${formatTargetPhrase(fx.caster)}`;
        } else if (options?.elementContext?.category === 'Field') {
          toCaster = " to the field's owner";
        }
        core = `drain ${amount}${forceTag} Current Life from ${targetPhrase}${forEachSuffix}${toCaster}`;
      } else {
        core = `${op.toLowerCase()} ${amount}${forceTag} ${sKey.replace('_', ' ')} on ${targetPhrase}${forEachSuffix}`;
      }
      break;
    }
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
    case 'CastAction': {
      const kind = fx.castTargetKind ?? 'slot';
      let targetLabel = 'your Basic skill (Q)';
      if (kind === 'slot') {
        const slot = fx.castSlot ?? 'Q';
        targetLabel =
          slot === 'TRAIT'
            ? 'your Trait'
            : slot === 'Q'
            ? 'your Basic skill (Q)'
            : slot === 'W'
            ? 'your Signature skill (W)'
            : slot === 'E'
            ? 'your Auxiliary skill (E)'
            : 'your Alternative skill (R)';
      } else if (kind === 'trait') {
        const trName = fx.castSkillId ? db.traits.find((t) => t.id === fx.castSkillId)?.name ?? fx.castSkillId : 'a Trait';
        targetLabel = trName;
      } else if (kind === 'skill') {
        const skName = fx.castSkillId ? db.skills.find((s) => s.id === fx.castSkillId)?.name ?? fx.castSkillId : 'a Skill';
        targetLabel = skName;
      } else if (kind === 'inline' && fx.castInlineAction) {
        targetLabel = fx.castInlineAction.name || 'an inline action';
      }
      const decNote =
        fx.castDecisionMode === 'fixed'
          ? ` (choice #${fx.castDecisionValue ?? 1})`
          : fx.castDecisionMode === 'random'
          ? ' (random choice)'
          : fx.castDecisionMode === 'formula'
          ? ' (dynamic choice)'
          : '';
      core = `cast ${targetLabel}${decNote}`;
      break;
    }
    default:
      core = `${fx.type} (${amount}) on ${targetPhrase}${forEachSuffix}`;
  }

  if (fx.targetFilterDefId) {
    const unitName = lookupAnyEntityName(db, fx.targetFilterDefId) ?? fx.targetFilterDefId;
    core += ` (only ${unitName})`;
  }
  if (fx.condition) {
    core += ` if ${describeCondition(fx.condition, db)}`;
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

  if (fx.persistent) {
    const capText = fx.persistentCapFormula
      ? describeFormula(fx.persistentCapFormula, db, { triggerEvent: options?.triggerEvent })
      : fx.persistentCap !== undefined
      ? `${fx.persistentCap}`
      : '';
    body += capText ? `, permanently (up to ${capText} total)` : ', permanently';
  }

  if (options?.includeChancePrefix && fx.absoluteChance && fx.chance < 100) {
    body = `${fx.chance}% chance to ${body}`;
  }

  const full = `${body}${acc}`.trim();
  return options?.lowercase ? full : capitalizeFirst(full);
}

export function describeCondition(cond: TriggerCondition, db: GameDatabase): string {
  if (cond.mode === 'expr') {
    const leftRaw = (cond.leftExpr || '0').trim();
    const rightRaw = (cond.rightExpr || '0').trim();
    const minionMatch = leftRaw.match(/^countMinions\s*\(\s*['"]([^'"]+)['"](?:\s*,\s*['"]([^'"]+)['"])?\s*\)$/i);
    if (minionMatch && rightRaw === '0') {
      const name = lookupAnyEntityName(db, minionMatch[1]) ?? minionMatch[1];
      const scope = (minionMatch[2] ?? 'all').toLowerCase();
      if (scope === 'allies') {
        if (cond.operator === '>' || cond.operator === '!=') return `you have an allied ${name}`;
        if (cond.operator === '==' || cond.operator === '<=') return `you have no allied ${name}`;
      } else if (scope === 'enemies' || scope === 'foes') {
        if (cond.operator === '>' || cond.operator === '!=') return `there is an enemy ${name}`;
        if (cond.operator === '==' || cond.operator === '<=') return `there are no enemy ${name}`;
      }
    }
    if (/^trigger\.overheal$/i.test(leftRaw) && rightRaw === '0' && cond.operator === '>') {
      return 'there is overhealing';
    }
    const periodicCondMatch = leftRaw.match(
      /^periodicDamage\s*\(\s*([a-zA-Z_]+)(?:\s*,\s*['"]([^'"]+)['"])?\s*\)$/i
    );
    if (periodicCondMatch && rightRaw === '0' && (cond.operator === '>' || cond.operator === '!=')) {
      const who = periodicCondMatch[1].toLowerCase();
      const owner = who === 'caster' || who === 'holder' || who === 'self' ? 'you have' : 'the target has';
      const f = periodicCondMatch[2];
      return f ? `${owner} periodic ${f} damage` : `${owner} periodic damage`;
    }
    return `${prettifyFormulaExpr(leftRaw, db)} ${cond.operator} ${prettifyFormulaExpr(rightRaw, db)}`;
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
    case 'SourceElementId':
      return `source element ${eqVerb} ${lookupAnyEntityName(db, val) ?? val}`;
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
    case 'advanceQuest': {
      const rewardText = describeEffect(reaction.rewardEffect, db, undefined, {
        lowercase: true,
        triggerEvent,
      });
      const srcLabel = reaction.amountFormula
        ? describeFormula(reaction.amountFormula, db, {
            triggerEvent,
            useShortPronoun: options?.useShortPronoun,
            triggerReference: Boolean(triggerEvent),
          })
        : 'progress';
      out = `every ${reaction.threshold} ${srcLabel} (${reaction.questKey}), ${rewardText}`;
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

function joinWithOrList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  if (items.length === 2) return `${items[0]} or ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, or ${items[items.length - 1]}`;
}

function describeDecisionChoicesClause(
  choiceEffects: EffectDefinition[],
  action: ActionDefinition,
  db: GameDatabase,
  skillContext?: SkillDef
): string {
  const first = choiceEffects[0];
  const allSinglePerDecision =
    new Set(choiceEffects.map((e) => e.decisionBound)).size === choiceEffects.length;

  if (allSinglePerDecision && choiceEffects.length >= 2) {
    // 1. Common static element Add choices (e.g. Vine Whip: Disarm / Hurling / Isolation / Root)
    const isElementType = (t: EffectDefinition['type']) =>
      t === 'Buff' || t === 'Barrier' || t === 'Item' || t === 'Field';
    if (
      isElementType(first.type) &&
      choiceEffects.every(
        (e) =>
          e.type === first.type &&
          (e.operation ?? 'Add') === (first.operation ?? 'Add') &&
          e.target === first.target &&
          e.intensity === first.intensity &&
          (e.durationInTurns ?? 0) === (first.durationInTurns ?? 0) &&
          (!e.elementSelector || e.elementSelector === 'Static') &&
          !e.intensityFormula &&
          !e.durationFormula
      )
    ) {
      const op = first.operation ?? 'Add';
      const { effectiveTarget, targetPhrase, forEachSuffix } = resolveCrossedTarget(
        action.target,
        first.target
      );
      const isSelfAdd =
        op === 'Add' &&
        first.type !== 'Field' &&
        (effectiveTarget === 'Self' || effectiveTarget === 'Caster' || targetPhrase === 'yourself');
      const verb = isSelfAdd ? 'gain' : elementVerb(first.type, op).toLowerCase();
      const qty = first.intensity === 1 ? '' : `${first.intensity}x `;
      const names = choiceEffects.map((e) => lookupEntityName(db, e.type, e.entityId));
      const dur =
        first.durationInTurns && first.durationInTurns > 0 ? ` for +${first.durationInTurns}t` : '';
      const prep = op === 'Remove' || op === 'Steal' ? 'from' : first.type === 'Field' ? 'for' : 'on';
      const targetPart = isSelfAdd ? '' : ` ${prep} ${targetPhrase}${forEachSuffix}`;
      return `choose one to ${verb}${targetPart}${dur}: ${qty}${joinWithOrList(names)}`;
    }

    // 2. Common Denial / Protection choices
    if (
      (first.type === 'Denial' || first.type === 'Protection') &&
      choiceEffects.every(
        (e) =>
          e.type === first.type &&
          (e.operation ?? 'Add') === (first.operation ?? 'Add') &&
          e.target === first.target &&
          e.intensity === first.intensity &&
          e.classification === first.classification
      )
    ) {
      const { targetPhrase, forEachSuffix } = resolveCrossedTarget(action.target, first.target);
      const names = choiceEffects.map((e) =>
        first.type === 'Denial' ? e.denial ?? 'Stun' : e.protection ?? 'Dodge'
      );
      if (first.classification === 'Modifier') {
        const verbPhrase = first.type === 'Denial' ? 'under' : 'protected by';
        return `choose what to keep ${targetPhrase}${forEachSuffix} ${verbPhrase}: ${joinWithOrList(names)}`;
      }
      const turnText = `${first.intensity} turn${first.intensity === 1 ? '' : 's'}`;
      const verbWord = first.type === 'Denial' ? 'deny' : 'protect';
      return `choose what to ${verbWord} ${targetPhrase}${forEachSuffix} for ${turnText}: ${joinWithOrList(names)}`;
    }

    // 3. Common Damage / Heal differing only by force
    if (
      (first.type === 'Damage' || first.type === 'Heal') &&
      choiceEffects.every(
        (e) =>
          e.type === first.type &&
          e.target === first.target &&
          e.intensity === first.intensity &&
          !e.intensityFormula &&
          !e.secondaryForce &&
          !first.secondaryForce
      )
    ) {
      const { targetPhrase, forEachSuffix } = resolveCrossedTarget(action.target, first.target);
      const forces = choiceEffects.map((e) => e.force ?? 'Slashing');
      if (first.type === 'Damage') {
        return `choose to deal ${first.intensity} ${joinWithOrList(forces)} damage to ${targetPhrase}${forEachSuffix}`;
      }
      return `choose to heal ${targetPhrase} for ${first.intensity} (${joinWithOrList(forces)})${forEachSuffix}`;
    }
  }

  // Fallback: list each decision branch cleanly
  const grouped = new Map<number, EffectDefinition[]>();
  for (const e of choiceEffects) {
    const arr = grouped.get(e.decisionBound) ?? [];
    arr.push(e);
    grouped.set(e.decisionBound, arr);
  }
  const branchTexts = Array.from(grouped.entries()).map(([decVal, list]) => {
    const label = skillContext ? getDecisionOptionLabel(skillContext, decVal) : `Choice ${decVal}`;
    const inner = list
      .map((e) =>
        describeEffect(e, db, undefined, {
          actionTarget: action.target,
          lowercase: true,
          includeChancePrefix: true,
        })
      )
      .join(', then ');
    return `[${label}] ${inner}`;
  });
  return `choose: ${branchTexts.join('; or ')}`;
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
        const prep = op === 'Remove' || op === 'Steal' ? 'from' : first.type === 'Field' ? 'for' : 'on';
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

  const positiveChoiceAnd = andEffects.filter((e) => e.decisionBound > 0);
  const distinctChoiceVals = new Set(positiveChoiceAnd.map((e) => e.decisionBound));

  if (distinctChoiceVals.size >= 2) {
    for (const e of andEffects) {
      if (e.decisionBound > 0) continue;
      clauses.push(
        `${formatDecisionTag(e)}${describeEffect(e, db, undefined, {
          actionTarget: action.target,
          lowercase: true,
          includeChancePrefix: true,
        })}`
      );
    }
    clauses.push(describeDecisionChoicesClause(positiveChoiceAnd, action, db, options?.skillContext));
  } else {
    for (const e of andEffects) {
      clauses.push(
        `${formatDecisionTag(e)}${describeEffect(e, db, undefined, {
          actionTarget: action.target,
          lowercase: true,
          includeChancePrefix: true,
        })}`
      );
    }
  }

  let combined = clauses.join(', then ');
  if (action.sequenceCountFormula) {
    combined += `, repeated ${describeSequenceFormula(action.sequenceCountFormula, db)}`;
  }
  if (action.condition) {
    combined = `if ${describeCondition(action.condition, db)}, ${lowercaseFirst(combined)}`;
  }

  const seqCount = Math.max(1, Math.floor(action.sequenceCount ?? 1));
  const adverb =
    options?.includePriorityAdverb === true
      ? getPriorityAdverb(resolveActionCastTimeLocal(action), db)
      : '';

  const seqPrefix = seqCount > 1 ? `${seqCount}× sequence: ` : '';
  const body = adverb ? `${adverb} ${lowercaseFirst(combined)}` : capitalizeFirst(combined);
  const sentence = `${seqPrefix}${seqPrefix ? lowercaseFirst(body) : body}`;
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

  if (el.statScalings && el.statScalings.length > 0) {
    for (const s of el.statScalings) {
      const exprText = prettifyFormulaExpr(s.multiplierExpr, db);
      parts.push(`${s.force} ${s.statType} is multiplied by ${exprText}`);
    }
  }

  if (el.castModifiers) {
    const cm = el.castModifiers;
    const scopeLabel = cm.applyToSequencesOnly !== false ? 'Action sequence' : 'Action';
    const modClauses: string[] = [];
    if (cm.castTimeMultiplierPct !== undefined && cm.castTimeMultiplierPct !== 100) {
      if (cm.castTimeMultiplierPct === 50) modClauses.push(`${scopeLabel} casting time is halved`);
      else if (cm.castTimeMultiplierPct === 200) modClauses.push(`${scopeLabel} casting time is doubled`);
      else modClauses.push(`${scopeLabel} casting time is multiplied by ${cm.castTimeMultiplierPct}%`);
    }
    if (cm.sequenceCountMultiplierPct !== undefined && cm.sequenceCountMultiplierPct !== 100) {
      if (cm.sequenceCountMultiplierPct === 200) modClauses.push('Action sequences are doubled');
      else if (cm.sequenceCountMultiplierPct === 50) modClauses.push('Action sequences are halved');
      else modClauses.push(`Action sequences are multiplied by ${cm.sequenceCountMultiplierPct}%`);
    }
    if (cm.randomizeTargetPerAction) {
      modClauses.push('targets are randomly chosen per action among suitable targets');
    }
    if (modClauses.length > 0) {
      parts.push(capitalizeFirst(modClauses.join(', and ')));
    }
  }

  if (parts.length === 0) {
    if (el.text) parts.push(el.text.replace(/\.+$/, ''));
  }

  if (el.expireOn === 'nextActionResolve') {
    parts.push('Lasts until your next action resolves');
  } else if (el.expireOn === 'castEnd') {
    parts.push('Lasts until this cast finishes');
  } else if (!hasPeriodicTimingAttached) {
    if (el.permanent) {
      parts.push('Lasts for the rest of the battle');
    } else if (el.duration > 0) {
      parts.push(
        `Lasts ${el.duration} turn${el.duration === 1 ? '' : 's'}${
          el.decaying ? ' (Decaying: drops 1 stack on expiry instead of fading completely)' : ''
        }`
      );
    }
  } else if (el.decaying && !el.permanent && el.duration > 0) {
    parts.push('Decaying: drops 1 stack on expiry instead of fading completely');
  }

  if (el.independent) {
    parts.push('Multiple instances can coexist independently');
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
  } else if (el.uniqueGroup) {
    parts.push(`Only one "${el.uniqueGroup}" effect can be active at a time`);
  }
  if (el.sealed) {
    parts.push('Sealed (cannot be dispelled, stolen, or transferred)');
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
  sequenceCount: number;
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
  sharedSequenceCount?: number;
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
  const firstSeq = Math.max(1, Math.floor(first.sequenceCount ?? 1));
  const sharedSequenceCount =
    firstSeq > 1 && actions.every((a) => Math.max(1, Math.floor(a.sequenceCount ?? 1)) === firstSeq)
      ? firstSeq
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
    const actSeq = Math.max(1, Math.floor(act.sequenceCount ?? 1));
    return {
      action: act,
      classificationLabel: `${act.actionType} · ${act.actionStyle} · ${act.actionClass}`,
      priority: actCt,
      sequenceCount: actSeq,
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
    sharedSequenceCount,
    summaryText: summaryLines.join('\n'),
    actions: describedActions,
  };
}

export function describeSkillOrTrait(item: SkillDef | TraitDef, db: GameDatabase): string {
  return buildSkillDescriptionModel(item, db).summaryText;
}

export interface HeroOverviewModel {
  summary: string;
  strengths: string[];
  weaknesses: string[];
  primaryForces: Force[];
  tags: string[];
}

/**
 * Generates a programmatic functional Overview describing a Hero's stats,
 * damage forces, utility/control/sustain capabilities, strengths, and weaknesses.
 */
export function generateHeroOverview(hero: HeroDef, db: GameDatabase): HeroOverviewModel {
  const trait = db.traits.find((t) => t.id === hero.traitId);
  const skills = [hero.qSkillId, hero.wSkillId, hero.eSkillId, hero.rSkillId]
    .map((id) => db.skills.find((s) => s.id === id))
    .filter((s): s is SkillDef => Boolean(s));

  const allActions = [...(trait?.actions ?? []), ...skills.flatMap((s) => s.actions ?? [])];
  const allEffects = allActions.flatMap((a) => a.effects ?? []);

  const forceCounts = new Map<Force, number>();
  let hasDamage = false;
  let hasHeal = false;
  let hasDrain = false;
  let hasDenial = false;
  let hasProtection = false;
  let hasMinion = false;
  let hasField = false;
  let hasBarrier = false;
  let hasBuff = false;
  let hasLongCast = false;
  let hasFastCast = false;
  let hasDecisions = false;

  const inspectEffect = (fx: EffectDefinition) => {
    if (fx.type === 'Damage') {
      hasDamage = true;
      const f = fx.force ?? 'Slashing';
      forceCounts.set(f, (forceCounts.get(f) ?? 0) + 1);
    } else if (fx.type === 'Heal') {
      hasHeal = true;
    } else if (fx.type === 'Status' && fx.operation === 'Steal' && fx.statusKey === 'Current_Life') {
      hasDrain = true;
      if (fx.force) forceCounts.set(fx.force, (forceCounts.get(fx.force) ?? 0) + 1);
    } else if (fx.type === 'Denial') {
      hasDenial = true;
    } else if (fx.type === 'Protection') {
      hasProtection = true;
    } else if (fx.type === 'Minion') {
      hasMinion = true;
    } else if (fx.type === 'Field') {
      hasField = true;
    } else if (fx.type === 'Barrier') {
      hasBarrier = true;
    } else if (fx.type === 'Buff') {
      hasBuff = true;
      const b = db.buffs.find((x) => x.id === fx.entityId);
      if (b?.effects.some((be) => be.type === 'Denial')) hasDenial = true;
      if (b?.effects.some((be) => be.type === 'Protection')) hasProtection = true;
      if (b?.effects.some((be) => be.type === 'Damage')) hasDamage = true;
    }
  };

  for (const act of allActions) {
    const ct = resolveActionCastTimeLocal(act);
    if (ct >= 1000) hasLongCast = true;
    if (ct <= 250) hasFastCast = true;
    for (const fx of act.effects) inspectEffect(fx);
  }
  for (const sk of skills) {
    if ((sk.decisionConfig?.mode && sk.decisionConfig.mode !== 'none') || sk.decisionBounds > 0) {
      hasDecisions = true;
    }
  }
  // Check innate buffs/actions on referenced minions and fields
  for (const fx of allEffects) {
    if (fx.type === 'Field' && fx.entityId) {
      const fld = db.fields.find((f) => f.id === fx.entityId);
      for (const ff of fld?.effects ?? []) inspectEffect(ff);
    }
  }

  const primaryForces = Array.from(forceCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([f]) => f);

  const strengths: string[] = [];
  const weaknesses: string[] = [];

  // Stat assessment
  if (hero.stats.maximumLife >= 130) {
    strengths.push(`High base durability (${hero.stats.maximumLife} Max HP).`);
  } else if (hero.stats.maximumLife <= 80) {
    weaknesses.push(`Low base HP (${hero.stats.maximumLife} Max HP).`);
  }

  if (hero.stats.speed >= 120) {
    strengths.push(`Fast ATB turn speed (${hero.stats.speed} Speed).`);
  } else if (hero.stats.speed <= 85) {
    weaknesses.push(`Slow ATB tempo (${hero.stats.speed} Speed).`);
  }

  if (hero.stats.minimumLife < 0) {
    strengths.push(`Delayed death threshold (${hero.stats.minimumLife} HP).`);
  } else if (hero.stats.minimumLife > 0) {
    weaknesses.push(`Vulnerable to early defeat (falls at ${hero.stats.minimumLife} HP).`);
  }

  // Kit assessment
  if (hasHeal || hasDrain) {
    strengths.push(
      hasHeal && hasDrain
        ? 'Strong sustain through both healing and life drain.'
        : hasDrain
        ? 'Direct life drain sustain that bypasses barriers.'
        : 'Reliable healing and sustain tools.'
    );
  } else if (!hasBarrier) {
    weaknesses.push('Limited built-in healing or barrier sustain.');
  }

  if (hasDenial) strengths.push('Crowd control via Denial effects.');
  if (hasProtection) strengths.push('Defensive counterplay via Protections.');
  if (hasMinion) strengths.push('Summons allied minions for extra action economy.');
  if (hasField) strengths.push('Arena-wide pressure with Field effects.');
  if (hasBarrier) strengths.push('Absorbs damage with Barriers.');
  if (hasDecisions) strengths.push('Flexible on-the-fly skill decisions.');
  if (hasFastCast && !hasLongCast) strengths.push('Quick casting times across active skills.');

  if (hasLongCast) {
    weaknesses.push('Relies on long cast times that can be interrupted by denials.');
  }
  if (!hasDamage && !hasDrain) {
    weaknesses.push('Low direct offensive output.');
  }
  if (!hasDenial && !hasProtection) {
    weaknesses.push('Lacks built-in Denial or Protection counterplay.');
  }

  // Base Force affinities
  const strongVulns = Object.entries(hero.baseForces?.vulnerability ?? {})
    .filter(([, v]) => (v ?? 0) <= -20)
    .map(([f]) => f);
  const weakVulns = Object.entries(hero.baseForces?.vulnerability ?? {})
    .filter(([, v]) => (v ?? 0) >= 20)
    .map(([f]) => f);
  const highPowers = Object.entries(hero.baseForces?.power ?? {})
    .filter(([, v]) => (v ?? 0) >= 20)
    .map(([f]) => f);

  if (highPowers.length > 0) strengths.push(`Innate power affinity with ${highPowers.join(', ')}.`);
  if (strongVulns.length > 0) strengths.push(`Resistant to ${strongVulns.join(', ')} damage.`);
  if (weakVulns.length > 0) weaknesses.push(`Extra vulnerable to ${weakVulns.join(', ')}.`);

  const roles: string[] = [];
  if (hasMinion) roles.push('summoner');
  if (hasHeal || hasBarrier || hasBuff) roles.push('sustain/support');
  if (hasDenial) roles.push('controller');
  if (hasDamage || hasDrain) roles.push('damage dealer');

  const roleText = roles.length > 0 ? roles.join(', ') : 'versatile fighter';
  const forceText =
    primaryForces.length > 0 ? ` focusing on ${primaryForces.join(' / ')}` : '';
  const summary = `${hero.name} plays as a ${roleText}${forceText}, with ${hero.stats.maximumLife} Max HP and ${hero.stats.speed} Speed.`;

  return {
    summary,
    strengths: strengths.length > 0 ? strengths : ['Well-rounded neutral kit with no extreme stat skew.'],
    weaknesses: weaknesses.length > 0 ? weaknesses : ['No glaring structural weaknesses detected.'],
    primaryForces,
    tags: hero.tags ?? [],
  };
}
