import type {
  ActionDefinition,
  EffectDefinition,
  ElementDef,
  GameDatabase,
  SkillDef,
  TraitDef,
  TriggerCondition,
  TriggerReaction,
  TriggerRule,
  ValueFormula,
} from '../types/game';
import { elementVerb } from './taxonomy';

function lookupEntityName(db: GameDatabase, type: EffectDefinition['type'], entityId?: string): string {
  if (!entityId) return '(None)';
  if (type === 'Buff') return db.buffs.find((b) => b.id === entityId)?.name ?? entityId;
  if (type === 'Barrier') return db.barriers.find((b) => b.id === entityId)?.name ?? entityId;
  if (type === 'Item') return db.items.find((b) => b.id === entityId)?.name ?? entityId;
  if (type === 'Field') return db.fields.find((b) => b.id === entityId)?.name ?? entityId;
  if (type === 'Minion') return db.minions.find((b) => b.id === entityId)?.name ?? entityId;
  return entityId;
}

export function describeFormula(formula: ValueFormula, db?: GameDatabase): string {
  if (formula.mode === 'flat') return `${formula.value}`;
  const sourceLabel = (() => {
    switch (formula.source) {
      case 'TriggerIntensity':
        return 'trigger value';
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
  const offset = formula.flatOffset ? (formula.flatOffset > 0 ? ` + ${formula.flatOffset}` : ` - ${Math.abs(formula.flatOffset)}`) : '';
  const stacks = formula.scaleByElementCharges ? ' × stacks' : '';
  return `${formula.percent}% of ${sourceLabel}${offset}${stacks}`;
}

export function describeEffect(
  fx: EffectDefinition,
  db: GameDatabase,
  formulaOverride?: ValueFormula
): string {
  const amount = formulaOverride ? describeFormula(formulaOverride, db) : `${fx.intensity}`;
  const timing =
    fx.classification === 'Periodic'
      ? 'each turn'
      : fx.classification === 'Modifier'
      ? '(while active)'
      : '';
  const acc = fx.accuracy < 100 ? ` [${fx.accuracy}% accuracy]` : '';
  const targetStr = fx.target === 'Self' ? 'self' : fx.target === 'Aim' ? 'target' : fx.target;

  const forceStr = fx.secondaryForce
    ? `${fx.force ?? 'Slashing'}+${fx.secondaryForce}`
    : fx.force ?? 'Slashing';

  let core = '';
  switch (fx.type) {
    case 'Damage':
      core = `Deal ${amount} ${forceStr} damage to ${targetStr}`;
      break;
    case 'Heal':
      core = `Heal ${targetStr} for ${amount} (${forceStr})`;
      break;
    case 'Buff':
    case 'Barrier':
    case 'Item':
    case 'Field':
    case 'Minion': {
      const op = fx.operation ?? 'Add';
      const verb = elementVerb(fx.type, op);
      const selector = fx.elementSelector && fx.elementSelector !== 'Static'
        ? `[${fx.elementSelector}] ${fx.type.toLowerCase()}`
        : lookupEntityName(db, fx.type, fx.entityId);
      const charges = fx.type === 'Minion' ? '' : `${amount}x `;
      const dur = fx.durationInTurns && fx.durationInTurns > 0 ? ` for +${fx.durationInTurns}t` : '';
      const prep = op === 'Remove' || op === 'Steal' ? 'from' : 'on';
      core = `${verb.charAt(0).toUpperCase() + verb.slice(1)} ${charges}${selector} ${prep} ${targetStr}${dur}`;
      break;
    }
    case 'Denial':
      core = `${fx.operation ?? 'Add'} ${fx.denial ?? 'Stun'} (${amount}t) on ${targetStr}`;
      break;
    case 'Protection':
      core = `${fx.operation ?? 'Add'} ${fx.protection ?? 'Dodge'} (${amount}t) on ${targetStr}`;
      break;
    case 'Bonus':
    case 'Power':
    case 'Resistance':
    case 'Vulnerability':
      core = `${fx.operation ?? 'Add'} ${amount} ${forceStr} ${fx.type} on ${targetStr}`;
      break;
    case 'Status':
      core = `${fx.operation ?? 'Add'} ${amount} ${(fx.statusKey ?? 'Maximum_Life').replace('_', ' ')} on ${targetStr}`;
      break;
    default:
      core = `${fx.type} (${amount}) on ${targetStr}`;
  }

  return `${core}${timing ? ' ' + timing : ''}${acc}`.trim();
}

export function describeCondition(cond: TriggerCondition, db: GameDatabase): string {
  let val = String(cond.value);
  if (cond.property === 'TargetHasBuff' || cond.property === 'HolderHasBuff' || cond.property === 'EffectElementId') {
    val = db.buffs.find((b) => b.id === val)?.name ?? val;
  }
  return `${cond.property} ${cond.operator} ${val}`;
}

export function describeReaction(reaction: TriggerReaction, db: GameDatabase): string {
  switch (reaction.kind) {
    case 'dispatchEffect':
      return describeEffect(reaction.effect, db, reaction.intensityFormula);
    case 'modifyEventIntensity':
      return `${reaction.operation === 'multiplyPercent' ? 'Scale' : reaction.operation === 'add' ? 'Add' : 'Set'} event intensity by ${describeFormula(reaction.formula, db)}`;
    case 'cancelEvent':
      return `Cancel triggering event${reaction.reason ? ` (${reaction.reason})` : ''}`;
    case 'redirectEvent':
      return `Redirect target to ${reaction.newTarget}`;
    case 'ignoreProtection':
      return `Ignore ${reaction.protection} protection`;
    case 'generateAction':
      return `Queue extra action [${reaction.action.name}] on ${reaction.aimTarget}`;
    case 'storageOp':
      return `${reaction.op === 'add' ? 'Store' : 'Remove'} ${reaction.source} in element storage`;
    case 'setCharges':
      return `${reaction.operation === 'add' ? 'Add' : 'Set'} element stacks to ${describeFormula(reaction.formula, db)}`;
  }
}

export function describeTriggerRule(rule: TriggerRule, db: GameDatabase): string {
  const conds =
    rule.conditions.length > 0
      ? ` IF ${rule.conditions.map((c) => describeCondition(c, db)).join(' AND ')}`
      : '';
  const reacts = rule.reactions.map((r) => describeReaction(r, db)).join('; ');
  return `WHEN ${rule.event}${conds} → ${reacts || '(No reaction)'}`;
}

export function describeAction(action: ActionDefinition, db: GameDatabase): string {
  const head = `[${action.name}] (${action.actionType} ${action.actionStyle} ${action.actionClass}, Priority ${action.priority})`;
  const body = action.effects.map((e) => `• ${describeEffect(e, db)}`).join('\n');
  return body ? `${head}\n${body}` : head;
}

export function describeElement(el: ElementDef, db: GameDatabase): string {
  const parts: string[] = [];
  for (const fx of el.effects) {
    parts.push(describeEffect(fx, db));
  }
  for (const rule of el.triggers) {
    parts.push(describeTriggerRule(rule, db));
  }
  if (parts.length === 0) return el.text || 'No active effects.';
  return parts.join('. ') + '.';
}

export function describeSkillOrTrait(item: SkillDef | TraitDef, db: GameDatabase): string {
  return item.actions.map((a) => describeAction(a, db)).join('\n\n');
}
