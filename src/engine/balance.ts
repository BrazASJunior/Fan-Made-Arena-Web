import type {
  ActionDefinition,
  BaseForceStats,
  EffectDefinition,
  ElementDef,
  Force,
  GameDatabase,
  HeroDef,
  MinionDef,
  SkillDef,
  StatForceKey,
  TargetResolver,
  TraitDef,
  TriggerCondition,
  TriggerRule,
} from '../types/game';
import {
  DEFAULT_BALANCE_CONFIG,
  getBalanceConfig,
  type BalanceConfig,
  type PresetTier,
} from './balanceConfig';
import { ATOMIC_FORCES, expandForce } from './taxonomy';
import { getEffectiveDecisionConfig } from './decisions';
import { getMinionInnateBuffIds } from './entityLinks';

function resolveActionCastTime(action: ActionDefinition): number {
  if (typeof action.castTime === 'number') return Math.max(0, action.castTime);
  const p = action.priority ?? 100;
  if (p >= 500) return 0;
  if (p >= 200) return 250;
  if (p >= 100) return 500;
  if (p >= 50) return 1000;
  return Math.max(0, Math.round(2500 - p * 5));
}

export type BalanceLayer = 'raw' | 'nested' | 'character';

export interface BalanceBreakdownItem {
  label: string;
  points: number;
}

export interface BalanceNode {
  label: string;
  points: number;
  layer: BalanceLayer;
  detail?: string;
  children?: BalanceNode[];
}

export interface BalanceReport {
  score: number;
  verdict: 'underpowered' | 'balanced' | 'overpowered';
  breakdown: BalanceBreakdownItem[];
  layer?: BalanceLayer;
  nodes?: BalanceNode[];
}

function classifyVerdict(score: number, cfg: BalanceConfig): BalanceReport['verdict'] {
  const threshold = cfg.nested.verdictThreshold;
  if (score < -threshold) return 'underpowered';
  if (score > threshold) return 'overpowered';
  return 'balanced';
}

function roundScore(n: number): number {
  return Math.round(n * 10) / 10;
}

function scoreTierCurve(value: number, tiers: PresetTier[]): number {
  const sorted = [...tiers].sort((a, b) => a.value - b.value);
  const anchors: Array<[number, number]> = sorted.map((t) => [t.value, t.balancePoints ?? 0]);

  if (anchors.length < 2) return 0;

  if (value <= anchors[0][0]) {
    const dx = anchors[1][0] - anchors[0][0];
    const slope = dx !== 0 ? (anchors[1][1] - anchors[0][1]) / dx : 0;
    return roundScore(anchors[0][1] + (value - anchors[0][0]) * slope);
  }
  for (let i = 0; i < anchors.length - 1; i++) {
    const [x0, y0] = anchors[i];
    const [x1, y1] = anchors[i + 1];
    if (value <= x1) {
      const dx = x1 - x0;
      const t = dx !== 0 ? (value - x0) / dx : 0;
      return roundScore(y0 + t * (y1 - y0));
    }
  }
  const last = anchors[anchors.length - 1];
  const prev = anchors[anchors.length - 2];
  const dx = last[0] - prev[0];
  const slope = dx !== 0 ? (last[1] - prev[1]) / dx : 0;
  return roundScore(last[1] + (value - last[0]) * slope);
}

/**
 * Interpolates Casting Time (or legacy Priority) balance points from configured 5-tier anchors.
 * Default anchors: 2000 -> -100, 1000 -> -25, 500 -> 0, 250 -> +25, 0 -> +100.
 */
export function scorePriority(castTime: number, config?: BalanceConfig): number {
  const cfg = config ?? DEFAULT_BALANCE_CONFIG;
  return scoreTierCurve(castTime, cfg.presets.priority.tiers);
}

export const scoreCastTime = scorePriority;

/**
 * Interpolates Hero Starting/Current Life (% of Max HP) balance points.
 * Default anchors: 5% -> -95, 25% -> -70, 50% -> -45, 80% -> -18, 100% -> 0.
 */
export function scoreStartingLifePct(startingLifePct: number, config?: BalanceConfig): number {
  const cfg = config ?? DEFAULT_BALANCE_CONFIG;
  return scoreTierCurve(startingLifePct, cfg.presets.heroStartingLifePct.tiers);
}

/**
 * Interpolates Minimum Life / Death Threshold balance points.
 * Default anchors: 50 -> -65, 10 -> -15, 0 -> 0, -25 -> +35, -100 -> +120.
 */
export function scoreMinLife(minimumLife: number, config?: BalanceConfig): number {
  const cfg = config ?? DEFAULT_BALANCE_CONFIG;
  return scoreTierCurve(minimumLife, cfg.presets.heroMinLife.tiers);
}

function targetScopeMultiplier(target: TargetResolver, cfg: BalanceConfig): number {
  if (
    target === 'AllAllies' ||
    target === 'AllFoes' ||
    target === 'AllAlliedHeroes' ||
    target === 'AllEnemyHeroes'
  ) {
    return cfg.raw.targetScopeTeamAll;
  }
  if (target === 'AllAlliedMinions' || target === 'AllEnemyMinions') {
    return cfg.raw.targetScopeTeamMinions;
  }
  if (target === 'All' || target === 'AllHeroes' || target === 'AllMinions') {
    return cfg.raw.targetScopeBattlefieldAll;
  }
  return cfg.raw.targetScopeSingle;
}

function isHarmfulEffect(fx: EffectDefinition): boolean {
  const op = fx.operation ?? 'Add';
  if (fx.type === 'Damage') return fx.intensity >= 0;
  if (fx.type === 'Heal') return fx.intensity < 0;
  if (fx.type === 'Denial') return op === 'Add' || op === 'Replace' ? fx.intensity > 0 : false;
  if (fx.type === 'Vulnerability') return op === 'Add' ? fx.intensity > 0 : false;
  if (fx.type === 'Power' || fx.type === 'Bonus' || fx.type === 'Resistance') {
    return op === 'Remove' || op === 'Steal';
  }
  if (fx.type === 'Status') {
    if (fx.statusKey === 'Minimum_Life') return op === 'Add' && fx.intensity > 0;
    return op === 'Remove' && fx.intensity > 0;
  }
  if (
    fx.type === 'Buff' ||
    fx.type === 'Barrier' ||
    fx.type === 'Item' ||
    fx.type === 'Field' ||
    fx.type === 'Minion'
  ) {
    return op === 'Remove' || op === 'Steal';
  }
  return false;
}

function forceScopeFactor(primary?: Force, secondary?: Force): number {
  const count = Math.max(1, expandForce(primary ?? 'Slashing').length);
  let factor = 1 + Math.min(0.8, (count - 1) * 0.05);
  if (secondary) factor *= 1.12;
  return factor;
}

function collectAllDatabaseEffects(db: GameDatabase): EffectDefinition[] {
  const effects: EffectDefinition[] = [];
  for (const s of db.skills) {
    for (const a of s.actions) effects.push(...a.effects);
  }
  for (const t of db.traits) {
    for (const a of t.actions) effects.push(...a.effects);
    for (const tr of t.triggers ?? []) {
      for (const r of tr.reactions) {
        if (r.kind === 'dispatchEffect') effects.push(r.effect);
        else if (r.kind === 'generateAction') effects.push(...r.action.effects);
      }
    }
  }
  for (const m of db.minions) {
    effects.push(...m.action.effects);
  }
  for (const col of [db.buffs, db.barriers, db.items, db.fields]) {
    for (const el of col) {
      effects.push(...el.effects);
      for (const tr of el.triggers) {
        for (const r of tr.reactions) {
          if (r.kind === 'dispatchEffect') effects.push(r.effect);
          else if (r.kind === 'generateAction') effects.push(...r.action.effects);
        }
      }
    }
  }
  return effects;
}

/**
 * Estimates how likely a TriggerCondition is to be satisfied in an average match,
 * based on how commonly the referenced Buff/Element/Denial/Force/EffectType appears in `db`.
 */
export function estimateConditionLikelihood(
  cond: TriggerCondition,
  db: GameDatabase,
  cfg?: BalanceConfig
): { probability: number; reason: string } {
  const conf = cfg ?? getBalanceConfig(db);
  const floor = Math.max(0.05, Math.min(0.95, conf.nested.minConditionLikelihood));
  if (cond.mode === 'expr') {
    return { probability: 0.55, reason: 'dynamic formula comparison' };
  }
  const allEffects = collectAllDatabaseEffects(db);
  const clampProb = (p: number) => Math.max(floor, Math.min(0.92, p));

  switch (cond.property) {
    case 'TargetHasBuff':
    case 'HolderHasBuff':
    case 'EffectElementId': {
      const targetId = cond.refEntityId || String(cond.value);
      const matchingSources = allEffects.filter((fx) => {
        const op = fx.operation ?? 'Add';
        const isGrant = op === 'Add' || op === 'Replace' || op === 'GiveAway';
        return fx.entityId === targetId && isGrant;
      });
      if (matchingSources.length === 0) {
        return { probability: floor, reason: 'no database source grants this element' };
      }
      const el = [...db.buffs, ...db.barriers, ...db.items, ...db.fields].find(
        (x) => x.id === targetId
      );
      const durabilityMult = el?.permanent ? 1.3 : Math.min(1.25, Math.max(0.7, (el?.duration || 2) / 3));
      const reliabilitySum = matchingSources.reduce((acc, fx) => {
        const accRate = Math.max(0.1, Math.min(1, fx.accuracy / 100));
        const chRate = fx.absoluteChance ? Math.max(0.05, Math.min(1, fx.chance / 100)) : 0.5;
        return acc + accRate * chRate;
      }, 0);
      const est = clampProb(0.16 + reliabilitySum * 0.24 * durabilityMult);
      return {
        probability: Math.round(est * 100) / 100,
        reason: `${matchingSources.length} source(s) in DB`,
      };
    }

    case 'EffectDenial': {
      const val = String(cond.value);
      const matches = allEffects.filter(
        (fx) => fx.type === 'Denial' && (fx.denial === val || fx.secondaryDenial === val)
      ).length;
      if (matches === 0) return { probability: floor, reason: `no ${val} sources in DB` };
      const ratio = matches / Math.max(1, allEffects.length);
      return {
        probability: Math.round(clampProb(0.18 + ratio * 2.2) * 100) / 100,
        reason: `${matches} ${val} effect(s) in DB`,
      };
    }

    case 'EffectProtection': {
      const val = String(cond.value);
      const matches = allEffects.filter(
        (fx) => fx.type === 'Protection' && (fx.protection === val || fx.secondaryProtection === val)
      ).length;
      if (matches === 0) return { probability: floor, reason: `no ${val} sources in DB` };
      const ratio = matches / Math.max(1, allEffects.length);
      return {
        probability: Math.round(clampProb(0.18 + ratio * 2.2) * 100) / 100,
        reason: `${matches} ${val} effect(s) in DB`,
      };
    }

    case 'EffectForce': {
      const val = String(cond.value);
      const matches = allEffects.filter(
        (fx) => fx.force === val || fx.secondaryForce === val
      ).length;
      if (matches === 0) return { probability: floor, reason: `no ${val} force in DB` };
      const ratio = matches / Math.max(1, allEffects.length);
      return {
        probability: Math.round(clampProb(0.2 + ratio * 2.0) * 100) / 100,
        reason: `${matches} ${val} effect(s) in DB`,
      };
    }

    case 'EffectType': {
      const val = String(cond.value);
      const matches = allEffects.filter((fx) => fx.type === val).length;
      if (matches === 0) return { probability: floor, reason: `no ${val} effects in DB` };
      const ratio = matches / Math.max(1, allEffects.length);
      return {
        probability: Math.round(clampProb(0.24 + ratio * 1.8) * 100) / 100,
        reason: `${matches} ${val} effect(s) in DB`,
      };
    }

    case 'ElementCharges': {
      const threshold = Math.max(1, Number(cond.value) || 1);
      if (cond.operator === '<' || cond.operator === '<=') {
        return { probability: clampProb(0.7), reason: 'low stack threshold' };
      }
      if (cond.operator === '==') {
        return {
          probability: Math.round(clampProb(0.45 / Math.max(1, threshold * 0.6)) * 100) / 100,
          reason: `exact ${threshold} stacks`,
        };
      }
      return {
        probability: Math.round(clampProb(1 / (1 + threshold * 0.25)) * 100) / 100,
        reason: `${threshold}+ stacks required`,
      };
    }

    case 'TargetIsSelf':
      return { probability: 0.45, reason: 'self-target check' };
    case 'CasterIsAlly':
      return { probability: 0.5, reason: 'ally-caster check' };
    case 'EffectIntensity':
      return { probability: 0.65, reason: 'intensity threshold' };
    case 'ActionClass':
    case 'ActionType':
    case 'ActionStyle':
      return { probability: 0.55, reason: 'action classification filter' };
    default:
      return { probability: 0.5, reason: 'conditional filter' };
  }
}

export function evaluateTriggerRuleDetailed(
  rule: TriggerRule,
  db: GameDatabase,
  visited: Set<string> = new Set()
): { score: number; likelihood: number; breakdown: BalanceBreakdownItem[] } {
  const cfg = getBalanceConfig(db);
  let total = 0;

  let condLikelihood = 1;
  const reasons: string[] = [];
  for (const cond of rule.conditions) {
    const est = estimateConditionLikelihood(cond, db, cfg);
    condLikelihood *= est.probability;
    reasons.push(`${cond.property} (${Math.round(est.probability * 100)}%: ${est.reason})`);
  }
  if (rule.conditions.length > 0) {
    condLikelihood = Math.max(cfg.nested.minConditionLikelihood, Math.min(0.95, condLikelihood));
  }

  for (const react of rule.reactions) {
    if (react.kind === 'dispatchEffect') {
      const fx = react.effect;
      if (react.intensityFormula?.mode === 'scaled') {
        const pct = react.intensityFormula.percent;
        const mult = react.intensityFormula.scaleByElementCharges ? 1.5 : 1;
        total += pct * 0.65 * mult + (react.intensityFormula.flatOffset ?? 0) * 2;
      } else if (react.intensityFormula?.mode === 'expr') {
        total += 26;
      } else {
        total += evaluateEffectBalance(fx, db, undefined, visited, { inElement: true }).score * 0.85;
      }
    } else if (react.kind === 'mutateTriggering') {
      const p = react.patch;
      let pts = 0;
      if (p.cancel) pts += 32;
      if (p.type) pts += 38;
      if (p.target) pts += 20;
      if (p.caster) pts += 12;
      if (p.intensityFormula) pts += 22;
      if (p.ignoreProtection) pts += p.ignoreProtection === 'All' ? 35 : 14;
      if (p.force || p.secondaryForce || p.operation || p.actionClass || p.accuracy !== undefined) {
        pts += 12;
      }
      total += pts || 10;
    } else if (react.kind === 'cloneTriggering') {
      const p = react.patch;
      let scale = 1.0;
      if (p.intensityFormula?.mode === 'scaled' && p.intensityOperation === 'multiplyPercent') {
        scale = Math.max(0.15, p.intensityFormula.percent / 100);
      } else if (p.intensityFormula?.mode === 'flat' && p.intensityOperation === 'multiplyPercent') {
        scale = Math.max(0.15, p.intensityFormula.value / 100);
      }
      const scope = p.target ? targetScopeMultiplier(p.target, cfg) : 1.0;
      total += roundScore(34 * scale * scope);
    } else if (react.kind === 'logAnnouncement') {
      total += 0;
    } else if (react.kind === 'modifyEventIntensity') {
      total += 22;
    } else if (react.kind === 'ignoreProtection') {
      total += react.protection === 'All' ? 35 : 14;
    } else if (react.kind === 'cancelEvent') {
      total += 32;
    } else if (react.kind === 'redirectEvent') {
      total += 20;
    } else if (react.kind === 'generateAction') {
      total += evaluateActionBalance(react.action, db, false, visited).score * 0.9;
    } else if (react.kind === 'storageOp') {
      total += 6;
    } else if (react.kind === 'setCharges') {
      total += 12;
    } else if (react.kind === 'setVar') {
      total += react.operation === 'reset' ? 0 : 12;
    }
  }

  const finalScore = roundScore(total * condLikelihood);
  const condLabel =
    rule.conditions.length > 0
      ? `Trigger (${rule.label || rule.event}, ${Math.round(condLikelihood * 100)}% cond prob: ${reasons.join('; ')})`
      : `Trigger (${rule.label || rule.event})`;

  return {
    score: finalScore,
    likelihood: condLikelihood,
    breakdown: [{ label: condLabel, points: finalScore }],
  };
}

export function evaluateTriggerRuleBalance(
  rule: TriggerRule,
  db: GameDatabase,
  visited: Set<string> = new Set()
): number {
  return evaluateTriggerRuleDetailed(rule, db, visited).score;
}

export function evaluateEffectBalance(
  fx: EffectDefinition,
  db: GameDatabase,
  poolTotalWeight?: number,
  visited: Set<string> = new Set(),
  options?: { inElement?: boolean }
): BalanceReport {
  const cfg = getBalanceConfig(db);
  const w = cfg.raw;

  if (fx.type === 'Variable') {
    const pts = fx.varOperation === 'reset' ? 0 : 12;
    return {
      score: pts,
      verdict: classifyVerdict(pts, cfg),
      layer: 'raw',
      breakdown: [{ label: `Meta Variable (${fx.varKey || 'counter'})`, points: pts }],
    };
  }

  let raw = 0;
  const op = fx.operation ?? 'Add';
  const effIntensity = fx.intensityFormula
    ? fx.intensityFormula.mode === 'flat'
      ? fx.intensityFormula.value
      : fx.intensityFormula.mode === 'scaled'
      ? Math.max(10, Math.round(fx.intensityFormula.percent * 0.35))
      : Math.max(15, fx.intensity || 15)
    : fx.intensity;

  switch (fx.type) {
    case 'Damage': {
      const dual = fx.secondaryForce ? w.dualForceMultiplier : 1.0;
      raw = Math.abs(effIntensity) * w.damagePerPoint * dual;
      break;
    }
    case 'Heal': {
      const dual = fx.secondaryForce ? w.dualForceMultiplier : 1.0;
      raw = Math.abs(effIntensity) * w.healPerPoint * dual;
      break;
    }
    case 'Denial': {
      const universal =
        fx.denial === 'Stun' ||
        fx.denial === 'Sleep' ||
        fx.denial === 'Madness' ||
        fx.denial === 'Sabotage' ||
        fx.denial === 'Fear';
      const classWide =
        fx.denial === 'Paralysis' || fx.denial === 'KnockDown' || fx.denial === 'Despair';
      const mult = universal
        ? w.denialUniversalMultiplier
        : classWide
        ? w.denialClassWideMultiplier
        : 1.0;
      raw = Math.abs(effIntensity) * w.denialTurnWeight * mult;
      break;
    }
    case 'Protection': {
      const universal =
        fx.protection === 'Refuge' ||
        fx.protection === 'Banishment' ||
        fx.protection === 'Incorporeal' ||
        fx.protection === 'Hiding' ||
        fx.protection === 'Hostility';
      const classWide =
        fx.protection === 'Block' ||
        fx.protection === 'Preparation' ||
        fx.protection === 'Nullification';
      const mult = universal
        ? w.protectionUniversalMultiplier
        : classWide
        ? w.protectionClassWideMultiplier
        : 1.0;
      raw = Math.abs(effIntensity) * w.protectionTurnWeight * mult;
      break;
    }
    case 'Power':
    case 'Vulnerability': {
      const hasCrit = fx.force === 'Critical' || fx.secondaryForce === 'Critical';
      const critScale = hasCrit ? w.criticalForceWeightMultiplier * 1.4 : 1.0;
      raw = Math.abs(effIntensity) * w.powerVulnerabilityWeight * forceScopeFactor(fx.force, fx.secondaryForce) * critScale;
      break;
    }
    case 'Bonus':
    case 'Resistance': {
      const hasCrit = fx.force === 'Critical' || fx.secondaryForce === 'Critical';
      const critScale = hasCrit ? w.criticalForceWeightMultiplier * 1.4 : 1.0;
      raw = Math.abs(effIntensity) * w.bonusResistanceWeight * forceScopeFactor(fx.force, fx.secondaryForce) * critScale;
      break;
    }
    case 'Status': {
      if (fx.statusKey === 'Speed') raw = Math.abs(effIntensity) * w.statusSpeedWeight;
      else if (fx.statusKey === 'Momentum') raw = Math.abs(effIntensity) * w.statusMomentumWeight;
      else if (fx.statusKey === 'Current_Life') raw = Math.abs(effIntensity) * w.statusCurrentLifeWeight;
      else if (fx.statusKey === 'Minimum_Life') raw = Math.abs(effIntensity) * w.statusMinLifeWeight;
      else raw = Math.abs(effIntensity) * w.statusMaxLifeWeight;
      break;
    }
    case 'Buff':
    case 'Barrier':
    case 'Item':
    case 'Field': {
      const pool =
        fx.type === 'Buff'
          ? db.buffs
          : fx.type === 'Barrier'
          ? db.barriers
          : fx.type === 'Item'
          ? db.items
          : db.fields;
      const el = fx.entityId ? pool.find((x) => x.id === fx.entityId) : undefined;
      const stacks = Math.max(1, effIntensity);
      if (fx.type === 'Barrier') {
        const baseShield = stacks * w.barrierPerCharge;
        const extra =
          el && !visited.has(el.id)
            ? Math.max(0, evaluateElementBalance(el, db, visited).score * w.barrierElementExtraFactor)
            : 0;
        raw = baseShield + extra;
      } else if (el && !visited.has(el.id)) {
        const elScore = evaluateElementBalance(el, db, visited).score;
        const stackMult = Math.min(w.maxStackMultiplier, 1 + (stacks - 1) * w.stackDiminishingFactor);
        raw = Math.max(12, elScore) * stackMult;
      } else {
        raw = stacks * 26;
      }
      if (op === 'Steal') raw *= w.stealMultiplier;
      if (op === 'Remove') raw *= w.removeMultiplier;
      break;
    }
    case 'Minion': {
      const m = fx.entityId ? db.minions.find((x) => x.id === fx.entityId) : undefined;
      raw = m && !visited.has(m.id) ? evaluateMinionBalance(m, db, visited).score : 32;
      break;
    }
    case 'CastAction': {
      if (fx.classification === 'Periodic') {
        const period = Math.max(1, Math.floor(fx.periodTurns ?? 1));
        const avgTicks = cfg.nested.permanentPeriodicTurns / period;
        raw = fx.castSlot === 'TRAIT' ? 40 * avgTicks : 55 * avgTicks;
      } else {
        raw = fx.castSlot === 'TRAIT' ? 40 : 65;
      }
      break;
    }
    default:
      raw = 10;
  }

  // Standalone timing fallback (inside Element, evaluateElementBalance handles exact duration weighting)
  if (!options?.inElement && fx.type !== 'CastAction') {
    if (fx.classification === 'Periodic') raw *= cfg.nested.periodicPerTurnFactor * 2.5;
    else if (fx.classification === 'Modifier') raw *= cfg.nested.modifierPerTurnFactor * 3.0;
  }

  // Target scope & self-drawback check
  const scope = targetScopeMultiplier(fx.target, cfg);
  const selfTargeting = fx.target === 'Self';
  const harmful = isHarmfulEffect(fx);

  let signed = raw * scope;
  if (selfTargeting && harmful) {
    signed = -raw * w.selfHarmDrawbackFactor;
  } else if (fx.target === 'AllFoes' && !harmful) {
    signed = -raw * 0.9;
  } else if (fx.target === 'All' && fx.type === 'Damage') {
    signed = raw * 0.5;
  }

  // Accuracy & Chance scaling
  const accMult = Math.max(0.05, Math.min(1, fx.accuracy / 100));
  let chanceMult = 1;
  if (fx.absoluteChance) {
    chanceMult = Math.max(0, Math.min(1, fx.chance / 100));
  } else if (poolTotalWeight && poolTotalWeight > 0) {
    chanceMult = Math.max(0, fx.chance / poolTotalWeight);
  }

  const finalScore = roundScore(signed * accMult * chanceMult);
  const probPct = Math.round(chanceMult * 100);
  return {
    score: finalScore,
    verdict: classifyVerdict(finalScore, cfg),
    layer: 'raw',
    breakdown: [
      {
        label: `${fx.type} (${fx.accuracy}% acc, ${probPct}% prob)`,
        points: finalScore,
      },
    ],
  };
}

export function evaluateActionBalance(
  action: ActionDefinition,
  db: GameDatabase,
  includePriority = true,
  visited: Set<string> = new Set()
): BalanceReport {
  const cfg = getBalanceConfig(db);
  const breakdown: BalanceBreakdownItem[] = [];
  const nodes: BalanceNode[] = [];
  let total = 0;

  const seqCount = action.sequenceCountFormula
    ? action.sequenceCountFormula.mode === 'flat'
      ? Math.max(1, action.sequenceCountFormula.value)
      : action.sequenceCountFormula.mode === 'expr' && action.sequenceCountFormula.expression.includes('maxHp')
      ? 10
      : 3
    : Math.max(1, Math.floor(action.sequenceCount ?? 1));

  if (includePriority) {
    const ct = resolveActionCastTime(action);
    const totalCt = ct * seqCount;
    const prioPts = scorePriority(totalCt, cfg);
    const ctLabel =
      seqCount > 1 ? `Casting Time (${seqCount}×${ct} = ${totalCt})` : `Casting Time (${ct})`;
    breakdown.push({ label: ctLabel, points: prioPts });
    nodes.push({
      label: ctLabel,
      points: prioPts,
      layer: 'nested',
    });
    total += prioPts;
  }

  const actionScope = targetScopeMultiplier(action.target, cfg);
  const andEffects = action.effects.filter((e) => e.absoluteChance);
  const orEffects = action.effects.filter((e) => !e.absoluteChance);
  const poolTotalWeight = orEffects.reduce((acc, e) => acc + Math.max(0, e.chance), 0);

  // AND effects (all execute independently)
  for (const fx of andEffects) {
    const res = evaluateEffectBalance(fx, db, undefined, visited, { inElement: false });
    const mult = actionScope * seqCount;
    const scaled = roundScore(res.score * mult);
    const label = `${fx.type} (${fx.intensity}${fx.chance < 100 ? `, ${fx.chance}%` : ''}${seqCount > 1 ? ` ×${seqCount}` : ''})`;
    breakdown.push({ label, points: scaled });
    nodes.push({
      label,
      points: scaled,
      layer: 'raw',
      detail: `${fx.target}${action.target !== 'Aim' && fx.target !== 'Aim' ? ` × ${action.target}` : ''}`,
    });
    total += scaled;
  }

  // OR weighted pool (weighted expectation by normalized branch chance)
  if (orEffects.length > 0) {
    const branchNodes: BalanceNode[] = [];
    let poolSum = 0;
    for (const fx of orEffects) {
      const res = evaluateEffectBalance(fx, db, poolTotalWeight || 1, visited, { inElement: false });
      const scaled = roundScore(res.score * actionScope * seqCount);
      const pct = poolTotalWeight > 0 ? Math.round((fx.chance / poolTotalWeight) * 100) : 0;
      poolSum += scaled;
      branchNodes.push({
        label: `${fx.type} (${fx.intensity}, ${pct}% pool share${seqCount > 1 ? ` ×${seqCount}` : ''})`,
        points: scaled,
        layer: 'raw',
      });
    }
    const roundedPool = roundScore(poolSum);
    breakdown.push({ label: `OR Pool (${orEffects.length} outcomes)`, points: roundedPool });
    nodes.push({
      label: `OR Pool (${orEffects.length} outcomes)`,
      points: roundedPool,
      layer: 'nested',
      children: branchNodes,
    });
    total += roundedPool;
  }

  const finalScore = roundScore(total);
  return {
    score: finalScore,
    verdict: classifyVerdict(finalScore, cfg),
    layer: 'nested',
    breakdown,
    nodes,
  };
}

export function evaluateElementBalance(
  element: ElementDef,
  db: GameDatabase,
  visited: Set<string> = new Set()
): BalanceReport {
  const cfg = getBalanceConfig(db);
  const n = cfg.nested;
  const nextVisited = new Set(visited);
  nextVisited.add(element.id);

  const breakdown: BalanceBreakdownItem[] = [];
  const nodes: BalanceNode[] = [];
  let total = 0;

  for (const fx of element.effects) {
    const rawRes = evaluateEffectBalance(fx, db, undefined, nextVisited, { inElement: true });
    let factor = 1.0;
    let factorDesc = 'Instant';
    if (fx.classification === 'Periodic') {
      factor = element.permanent
        ? n.permanentPeriodicTurns
        : Math.max(1, element.duration || 1) * n.periodicPerTurnFactor;
      factorDesc = element.permanent
        ? `Periodic × Permanent (${factor.toFixed(1)})`
        : `Periodic × ${element.duration}t (${factor.toFixed(2)})`;
    } else if (fx.classification === 'Modifier') {
      factor = element.permanent
        ? n.permanentModifierFactor
        : Math.max(0.5, (element.duration || 3) * n.modifierPerTurnFactor);
      factorDesc = element.permanent
        ? `Modifier × Permanent (${factor.toFixed(1)})`
        : `Modifier × ${element.duration}t (${factor.toFixed(2)})`;
    }
    if (element.decaying && element.stackable && !element.permanent && (fx.classification === 'Periodic' || fx.classification === 'Modifier')) {
      factor *= 1.35;
      factorDesc += ' · Decaying ×1.35';
    }
    const pts = roundScore(rawRes.score * factor);
    const label = `${fx.classification} ${fx.type}`;
    breakdown.push({ label, points: pts });
    nodes.push({ label, points: pts, layer: 'nested', detail: factorDesc });
    total += pts;
  }

  if (element.statScalings && element.statScalings.length > 0) {
    for (const s of element.statScalings) {
      const expr = s.multiplierExpr.toLowerCase();
      const isHpRatio = expr.includes('hp') && expr.includes('maxhp');
      const pts = isHpRatio ? -12 : 0;
      if (pts !== 0) {
        const label = `Dynamic Scaling (${s.force} ${s.statType})`;
        breakdown.push({ label, points: pts });
        nodes.push({ label, points: pts, layer: 'nested', detail: s.multiplierExpr });
        total += pts;
      }
    }
  }

  if (element.castModifiers) {
    const cm = element.castModifiers;
    if (cm.sequenceCountMultiplierPct !== undefined && cm.sequenceCountMultiplierPct !== 100) {
      const pts = roundScore((cm.sequenceCountMultiplierPct - 100) * 0.3);
      const label = `Sequence Count (${cm.sequenceCountMultiplierPct}%)`;
      breakdown.push({ label, points: pts });
      nodes.push({ label, points: pts, layer: 'nested' });
      total += pts;
    }
    if (cm.castTimeMultiplierPct !== undefined && cm.castTimeMultiplierPct !== 100) {
      const pts = roundScore((100 - cm.castTimeMultiplierPct) * 0.35);
      const label = `Cast Time (${cm.castTimeMultiplierPct}%)`;
      breakdown.push({ label, points: pts });
      nodes.push({ label, points: pts, layer: 'nested' });
      total += pts;
    }
    if (cm.randomizeTargetPerAction) {
      const pts = -10;
      breakdown.push({ label: 'Randomized Targets', points: pts });
      nodes.push({ label: 'Randomized Targets', points: pts, layer: 'nested' });
      total += pts;
    }
  }

  const trigFactor = element.permanent
    ? n.permanentTriggerFactor
    : Math.max(0.5, (element.duration || 3) * n.triggerPerTurnFactor);

  for (const trig of element.triggers) {
    const det = evaluateTriggerRuleDetailed(trig, db, nextVisited);
    const pts = roundScore(det.score * trigFactor);
    const label = `Trigger (${trig.label || trig.event})`;
    breakdown.push({ label, points: pts });
    nodes.push({
      label,
      points: pts,
      layer: 'nested',
      detail: `${det.breakdown[0]?.label ?? ''} × ${trigFactor.toFixed(2)} duration factor`,
    });
    total += pts;
  }

  if (element.stackable) {
    breakdown.push({ label: 'Stackable bonus', points: n.stackableBonus });
    nodes.push({ label: 'Stackable bonus', points: n.stackableBonus, layer: 'nested' });
    total += n.stackableBonus;
  } else if (element.unique && total > 0) {
    const discounted = roundScore(total * n.uniqueDiscountFactor);
    const delta = roundScore(discounted - total);
    if (delta !== 0) {
      breakdown.push({ label: 'Unique restriction', points: delta });
      nodes.push({ label: 'Unique restriction', points: delta, layer: 'nested' });
      total = discounted;
    }
  }

  const finalScore = roundScore(total);
  return {
    score: finalScore,
    verdict: classifyVerdict(finalScore, cfg),
    layer: 'nested',
    breakdown,
    nodes,
  };
}

export function evaluateBaseForces(
  baseForces: BaseForceStats | undefined,
  cfg: BalanceConfig
): { total: number; items: BalanceBreakdownItem[] } {
  if (!baseForces) return { total: 0, items: [] };
  const items: BalanceBreakdownItem[] = [];
  let total = 0;

  const scoreGroup = (
    label: string,
    map: Partial<Record<StatForceKey, number>> | undefined,
    invertSign: boolean
  ) => {
    if (!map) return;
    let atomicSum = 0;
    let atomicPeak = 0;
    let nonZeroCount = 0;
    for (const f of ATOMIC_FORCES) {
      const raw = map[f] ?? 0;
      if (raw !== 0) {
        const eff = invertSign ? -raw : raw;
        atomicSum += eff;
        if (Math.abs(eff) > Math.abs(atomicPeak)) atomicPeak = eff;
        nonZeroCount += 1;
      }
    }
    if (nonZeroCount > 0) {
      const avgPts = (atomicSum / ATOMIC_FORCES.length) * cfg.raw.powerVulnerabilityWeight;
      const specPts = atomicPeak * 0.15;
      const pts = roundScore(avgPts + specPts);
      if (pts !== 0) {
        items.push({
          label: `Base ${label} (${nonZeroCount} force${nonZeroCount === 1 ? '' : 's'})`,
          points: pts,
        });
        total += pts;
      }
    }
    const critRaw = map.Critical ?? 0;
    if (critRaw !== 0) {
      const effCrit = invertSign ? -critRaw : critRaw;
      const critPts = roundScore(
        effCrit * cfg.raw.powerVulnerabilityWeight * cfg.raw.criticalForceWeightMultiplier
      );
      if (critPts !== 0) {
        items.push({
          label: `Base Critical ${label} (${critRaw >= 0 ? '+' : ''}${critRaw})`,
          points: critPts,
        });
        total += critPts;
      }
    }
  };

  scoreGroup('Power', baseForces.power, false);
  scoreGroup('Potential', baseForces.bonus, false);
  scoreGroup('Resistance', baseForces.resistance, false);
  scoreGroup('Vulnerability', baseForces.vulnerability, true);

  return { total: roundScore(total), items };
}

export function evaluateMinionBalance(
  minion: MinionDef,
  db: GameDatabase,
  visited: Set<string> = new Set()
): BalanceReport {
  const cfg = getBalanceConfig(db);
  const n = cfg.nested;
  const nextVisited = new Set(visited);
  nextVisited.add(minion.id);

  const hpPts = roundScore(
    minion.stats.currentLife * n.minionHpWeight +
      (minion.stats.maximumLife - minion.stats.currentLife) * n.minionMaxHpDeltaWeight
  );
  const minLifePts =
    minion.stats.minimumLife !== 0 ? roundScore(scoreMinLife(minion.stats.minimumLife, cfg) * 0.5) : 0;
  const spdPts = roundScore((minion.stats.speed - n.heroBaseSpeed) * n.minionSpeedWeight);
  const forceEval = evaluateBaseForces(minion.baseForces, cfg);
  const innateItems: BalanceBreakdownItem[] = [];
  let innatePts = 0;
  for (const buffId of getMinionInnateBuffIds(minion)) {
    const buff = db.buffs.find((b) => b.id === buffId);
    if (!buff || nextVisited.has(buff.id)) continue;
    const pts = roundScore(evaluateElementBalance(buff, db, nextVisited).score * 0.65);
    innatePts += pts;
    if (pts !== 0) {
      innateItems.push({ label: `Innate Buff (${buff.name})`, points: pts });
    }
  }
  const actRes = evaluateActionBalance(minion.action, db, false, nextVisited);
  const actPts = roundScore(actRes.score * n.minionActionMultiplier);

  const breakdown: BalanceBreakdownItem[] = [
    { label: `Stats (${minion.stats.currentLife}/${minion.stats.maximumLife} HP)`, points: hpPts },
    ...(minLifePts !== 0
      ? [{ label: `Death Threshold (${minion.stats.minimumLife} HP)`, points: minLifePts }]
      : []),
    ...(spdPts !== 0 ? [{ label: `Speed (${minion.stats.speed})`, points: spdPts }] : []),
    ...forceEval.items,
    ...innateItems,
    { label: `Auto-Action (${minion.action.name})`, points: actPts },
  ];

  const finalScore = roundScore(hpPts + minLifePts + spdPts + forceEval.total + innatePts + actPts);
  return {
    score: finalScore,
    verdict: classifyVerdict(finalScore, cfg),
    layer: 'nested',
    breakdown,
  };
}

export function evaluateSkillBalance(skill: SkillDef, db: GameDatabase): BalanceReport {
  const cfg = getBalanceConfig(db);
  const n = cfg.nested;
  const breakdown: BalanceBreakdownItem[] = [{ label: 'Turn Cast Baseline', points: n.skillBaseline }];
  const nodes: BalanceNode[] = [
    { label: 'Turn Cast Baseline', points: n.skillBaseline, layer: 'nested' },
  ];

  if (skill.actions.length === 0) {
    return {
      score: n.skillBaseline,
      verdict: classifyVerdict(n.skillBaseline, cfg),
      layer: 'nested',
      breakdown,
      nodes,
    };
  }

  let actionsSum = 0;
  const decCfg = getEffectiveDecisionConfig(skill);
  if (decCfg.mode === 'choices' && (decCfg.options?.length ?? 0) > 0) {
    const opts = decCfg.options ?? [];
    const perChoice: number[] = [];
    for (const opt of opts) {
      const d = opt.value;
      const matching = skill.actions.filter(
        (a) => a.decisionBound === 0 || (a.decisionBound > 0 ? a.decisionBound === d : d > -a.decisionBound)
      );
      const choicePts = matching.reduce((acc, a) => {
        const filteredAct: ActionDefinition = {
          ...a,
          effects: a.effects.filter(
            (fx) =>
              fx.decisionBound === 0 ||
              (fx.decisionBound > 0 ? fx.decisionBound === d : d > -fx.decisionBound)
          ),
        };
        return acc + evaluateActionBalance(filteredAct, db, true).score;
      }, 0);
      perChoice.push(choicePts);
    }
    const avgChoice = perChoice.reduce((a, b) => a + b, 0) / Math.max(1, perChoice.length);
    const versatility = Math.max(0, opts.length - 1) * n.decisionVersatilityBonus;
    actionsSum = roundScore(avgChoice + versatility);
    breakdown.push({
      label: `Avg Decision Action Value (${opts.length} choices)`,
      points: roundScore(avgChoice),
    });
    breakdown.push({ label: 'Decision Versatility', points: versatility });
    nodes.push({
      label: `Decision Choices (${opts.length})`,
      points: actionsSum,
      layer: 'nested',
    });
  } else {
    for (const act of skill.actions) {
      const res = evaluateActionBalance(act, db, true);
      actionsSum += res.score;
      breakdown.push({ label: `Action: ${act.name}`, points: res.score });
      nodes.push({
        label: `Action: ${act.name}`,
        points: res.score,
        layer: 'nested',
        children: res.nodes,
      });
    }
    if (decCfg.mode === 'number') {
      actionsSum = roundScore(actionsSum + n.decisionVersatilityBonus);
      breakdown.push({
        label: 'Numeric Decision Scaling',
        points: n.decisionVersatilityBonus,
      });
    } else if (decCfg.mode === 'stored') {
      const storedBonus = roundScore(n.decisionVersatilityBonus * 1.2);
      actionsSum = roundScore(actionsSum + storedBonus);
      breakdown.push({
        label: 'Stored Element Decision Picker',
        points: storedBonus,
      });
    }
  }

  const finalScore = roundScore(n.skillBaseline + actionsSum);
  return {
    score: finalScore,
    verdict: classifyVerdict(finalScore, cfg),
    layer: 'nested',
    breakdown,
    nodes,
  };
}

export function evaluateTraitBalance(trait: TraitDef, db: GameDatabase): BalanceReport {
  const cfg = getBalanceConfig(db);
  const n = cfg.nested;
  const breakdown: BalanceBreakdownItem[] = [{ label: 'Trait Baseline', points: n.traitBaseline }];
  let total = n.traitBaseline;

  for (const act of trait.actions) {
    const res = evaluateActionBalance(act, db, false);
    breakdown.push({ label: `Start Action: ${act.name}`, points: res.score });
    total += res.score;
  }

  for (const trig of trait.triggers ?? []) {
    const det = evaluateTriggerRuleDetailed(trig, db);
    const pts = roundScore(det.score * n.permanentTriggerFactor);
    breakdown.push({ label: `Trait Trigger (${trig.label || trig.event})`, points: pts });
    total += pts;
  }

  const finalScore = roundScore(total);
  return {
    score: finalScore,
    verdict: classifyVerdict(finalScore, cfg),
    layer: 'nested',
    breakdown,
  };
}

export function evaluateHeroBalance(hero: HeroDef, db: GameDatabase): BalanceReport {
  const cfg = getBalanceConfig(db);
  const n = cfg.nested;
  const breakdown: BalanceBreakdownItem[] = [];
  let total = 0;

  const hpDelta = roundScore((hero.stats.maximumLife - n.heroBaseHp) * n.heroHpWeight);
  const startPct =
    hero.stats.maximumLife > 0 ? (hero.stats.currentLife / hero.stats.maximumLife) * 100 : 100;
  const startLifePts = scoreStartingLifePct(startPct, cfg);
  const minLifePts = scoreMinLife(hero.stats.minimumLife, cfg);
  const spdDelta = roundScore((hero.stats.speed - n.heroBaseSpeed) * n.heroSpeedWeight);
  const forceEval = evaluateBaseForces(hero.baseForces, cfg);
  if (hpDelta !== 0) {
    breakdown.push({ label: `Max HP Delta (${hero.stats.maximumLife})`, points: hpDelta });
    total += hpDelta;
  }
  if (startLifePts !== 0) {
    breakdown.push({ label: `Starting Life (${Math.round(startPct)}%)`, points: startLifePts });
    total += startLifePts;
  }
  if (minLifePts !== 0) {
    breakdown.push({
      label: `Death Threshold (${hero.stats.minimumLife} HP)`,
      points: minLifePts,
    });
    total += minLifePts;
  }
  if (spdDelta !== 0) {
    breakdown.push({ label: `Base Speed (${hero.stats.speed})`, points: spdDelta });
    total += spdDelta;
  }
  if (forceEval.items.length > 0) {
    breakdown.push(...forceEval.items);
    total += forceEval.total;
  }

  const trait = db.traits.find((t) => t.id === hero.traitId);
  if (trait) {
    const tBal = evaluateTraitBalance(trait, db);
    breakdown.push({ label: `Trait: ${trait.name}`, points: tBal.score });
    total += tBal.score;
  }

  const slots = [
    ['Q · Basic', hero.qSkillId],
    ['W · Signature', hero.wSkillId],
    ['E · Auxiliary', hero.eSkillId],
    ['R · Alternative', hero.rSkillId],
  ] as const;

  for (const [key, sId] of slots) {
    const sk = db.skills.find((s) => s.id === sId);
    if (sk) {
      const sBal = evaluateSkillBalance(sk, db);
      breakdown.push({ label: `${key}: ${sk.name}`, points: sBal.score });
      total += sBal.score;
    }
  }

  const finalScore = roundScore(total);
  return {
    score: finalScore,
    verdict: classifyVerdict(finalScore, cfg),
    layer: 'character',
    breakdown,
  };
}
