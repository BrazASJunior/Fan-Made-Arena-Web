import type {
  ActionDefinition,
  EffectDefinition,
  ElementDef,
  Force,
  GameDatabase,
  HeroDef,
  MinionDef,
  SkillDef,
  TargetResolver,
  TraitDef,
  TriggerRule,
} from '../types/game';
import { expandForce } from './taxonomy';

export interface BalanceBreakdownItem {
  label: string;
  points: number;
}

export interface BalanceReport {
  score: number;
  verdict: 'underpowered' | 'balanced' | 'overpowered';
  breakdown: BalanceBreakdownItem[];
}

function classifyVerdict(score: number): BalanceReport['verdict'] {
  if (score < -15) return 'underpowered';
  if (score > 15) return 'overpowered';
  return 'balanced';
}

function roundScore(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Anchored Priority Curve:
 *   10  -> -100
 *   50  ->  -25
 *   100 ->    0
 *   200 ->  +25
 *   500 -> +100
 */
export function scorePriority(priority: number): number {
  const anchors: Array<[number, number]> = [
    [10, -100],
    [50, -25],
    [100, 0],
    [200, 25],
    [500, 100],
  ];

  if (priority <= anchors[0][0]) {
    const slope = (anchors[1][1] - anchors[0][1]) / (anchors[1][0] - anchors[0][0]);
    return roundScore(anchors[0][1] + (priority - anchors[0][0]) * slope);
  }
  for (let i = 0; i < anchors.length - 1; i++) {
    const [x0, y0] = anchors[i];
    const [x1, y1] = anchors[i + 1];
    if (priority <= x1) {
      const t = (priority - x0) / (x1 - x0);
      return roundScore(y0 + t * (y1 - y0));
    }
  }
  const last = anchors[anchors.length - 1];
  const prev = anchors[anchors.length - 2];
  const slope = (last[1] - prev[1]) / (last[0] - prev[0]);
  return roundScore(last[1] + (priority - last[0]) * slope);
}

function targetScopeMultiplier(target: TargetResolver): number {
  if (target === 'AllAllies' || target === 'AllFoes' || target === 'AllAlliedHeroes' || target === 'AllEnemyHeroes') {
    return 2.2;
  }
  if (target === 'AllAlliedMinions' || target === 'AllEnemyMinions') {
    return 1.5;
  }
  if (target === 'All' || target === 'AllHeroes' || target === 'AllMinions') {
    return 1.4;
  }
  return 1.0;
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
  if (fx.type === 'Buff' || fx.type === 'Barrier' || fx.type === 'Item' || fx.type === 'Field' || fx.type === 'Minion') {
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

export function evaluateTriggerRuleBalance(
  rule: TriggerRule,
  db: GameDatabase,
  visited: Set<string>
): number {
  let total = 0;
  const condFactor = rule.conditions.length > 0 ? Math.max(0.45, 1 - rule.conditions.length * 0.18) : 1;

  for (const react of rule.reactions) {
    if (react.kind === 'dispatchEffect') {
      const fx = react.effect;
      if (react.intensityFormula?.mode === 'scaled') {
        const pct = react.intensityFormula.percent;
        const mult = react.intensityFormula.scaleByElementCharges ? 1.5 : 1;
        total += (pct * 0.65 * mult) + (react.intensityFormula.flatOffset ?? 0) * 2;
      } else {
        total += evaluateEffectBalance(fx, db, undefined, visited).score * 0.85;
      }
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
    }
  }

  return roundScore(total * condFactor);
}

export function evaluateEffectBalance(
  fx: EffectDefinition,
  db: GameDatabase,
  poolTotalWeight?: number,
  visited: Set<string> = new Set()
): BalanceReport {
  let raw = 0;
  const op = fx.operation ?? 'Add';

  switch (fx.type) {
    case 'Damage': {
      const dual = fx.secondaryForce ? 1.12 : 1.0;
      raw = Math.abs(fx.intensity) * 3.0 * dual;
      break;
    }
    case 'Heal': {
      const dual = fx.secondaryForce ? 1.12 : 1.0;
      raw = Math.abs(fx.intensity) * 2.8 * dual;
      break;
    }
    case 'Denial': {
      const universal = fx.denial === 'Stun' || fx.denial === 'Sleep' || fx.denial === 'Madness' || fx.denial === 'Sabotage' || fx.denial === 'Fear';
      const classWide = fx.denial === 'Paralysis' || fx.denial === 'KnockDown' || fx.denial === 'Despair';
      const mult = universal ? 1.35 : classWide ? 1.2 : 1.0;
      raw = Math.abs(fx.intensity) * 18 * mult;
      break;
    }
    case 'Protection': {
      const universal = fx.protection === 'Refuge' || fx.protection === 'Banishment' || fx.protection === 'Incorporeal' || fx.protection === 'Hiding' || fx.protection === 'Hostility';
      const classWide = fx.protection === 'Block' || fx.protection === 'Preparation' || fx.protection === 'Nullification';
      const mult = universal ? 1.35 : classWide ? 1.2 : 1.0;
      raw = Math.abs(fx.intensity) * 14 * mult;
      break;
    }
    case 'Power':
    case 'Vulnerability': {
      raw = Math.abs(fx.intensity) * 12 * forceScopeFactor(fx.force, fx.secondaryForce);
      break;
    }
    case 'Bonus':
    case 'Resistance': {
      raw = Math.abs(fx.intensity) * 5 * forceScopeFactor(fx.force, fx.secondaryForce);
      break;
    }
    case 'Status': {
      if (fx.statusKey === 'Speed') raw = Math.abs(fx.intensity) * 10;
      else if (fx.statusKey === 'Current_Life') raw = Math.abs(fx.intensity) * 2.8;
      else if (fx.statusKey === 'Minimum_Life') raw = Math.abs(fx.intensity) * 3.0;
      else raw = Math.abs(fx.intensity) * 2.2;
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
      const stacks = Math.max(1, fx.intensity);
      if (fx.type === 'Barrier') {
        const baseShield = stacks * 2.6;
        const extra = el && !visited.has(el.id) ? Math.max(0, evaluateElementBalance(el, db, visited).score * 0.4) : 0;
        raw = baseShield + extra;
      } else if (el && !visited.has(el.id)) {
        const elScore = evaluateElementBalance(el, db, visited).score;
        raw = Math.max(12, elScore) * Math.min(3, 1 + (stacks - 1) * 0.45);
      } else {
        raw = stacks * 26;
      }
      if (op === 'Steal') raw *= 1.45;
      if (op === 'Remove') raw *= 0.9;
      break;
    }
    case 'Minion': {
      const m = fx.entityId ? db.minions.find((x) => x.id === fx.entityId) : undefined;
      raw = m && !visited.has(m.id) ? evaluateMinionBalance(m, db, visited).score : 32;
      break;
    }
    default:
      raw = 10;
  }

  // Timing factor when effect lives inside an Element
  if (fx.classification === 'Periodic') raw *= 2.1;
  else if (fx.classification === 'Modifier') raw *= 1.4;

  // Target scope & self-drawback check
  const scope = targetScopeMultiplier(fx.target);
  const selfTargeting = fx.target === 'Self';
  const harmful = isHarmfulEffect(fx);

  let signed = raw * scope;
  if (selfTargeting && harmful) {
    // Self-damage or self-denial acts as a drawback balancing stronger effects
    signed = -raw * 0.85;
  } else if (fx.target === 'AllFoes' && !harmful) {
    signed = -raw * 0.9;
  } else if (fx.target === 'All' && fx.type === 'Damage') {
    // Hits allies and enemies alike, net modest advantage only if caster built around it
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
  return {
    score: finalScore,
    verdict: classifyVerdict(finalScore),
    breakdown: [{ label: `${fx.type} (${fx.accuracy}% acc, ${Math.round(chanceMult * 100)}% prob)`, points: finalScore }],
  };
}

export function evaluateActionBalance(
  action: ActionDefinition,
  db: GameDatabase,
  includePriority = true,
  visited: Set<string> = new Set()
): BalanceReport {
  const breakdown: BalanceBreakdownItem[] = [];
  let total = 0;

  if (includePriority) {
    const prioPts = scorePriority(action.priority);
    breakdown.push({ label: `Base Priority (${action.priority})`, points: prioPts });
    total += prioPts;
  }

  const poolTotalWeight = action.effects
    .filter((e) => !e.absoluteChance)
    .reduce((acc, e) => acc + Math.max(0, e.chance), 0);

  const actionScope = targetScopeMultiplier(action.target);

  for (const fx of action.effects) {
    const res = evaluateEffectBalance(fx, db, poolTotalWeight, visited);
    const scaled = roundScore(res.score * (fx.target === 'Aim' ? actionScope : 1));
    breakdown.push({ label: `${fx.type} (${fx.intensity})`, points: scaled });
    total += scaled;
  }

  const finalScore = roundScore(total);
  return {
    score: finalScore,
    verdict: classifyVerdict(finalScore),
    breakdown,
  };
}

export function evaluateElementBalance(
  element: ElementDef,
  db: GameDatabase,
  visited: Set<string> = new Set()
): BalanceReport {
  const nextVisited = new Set(visited);
  nextVisited.add(element.id);

  const breakdown: BalanceBreakdownItem[] = [];
  let total = 0;

  const durationFactor = element.permanent ? 1.5 : Math.max(0.6, Math.min(1.6, (element.duration || 3) / 3));

  for (const fx of element.effects) {
    const res = evaluateEffectBalance(fx, db, undefined, nextVisited);
    const pts = roundScore(res.score * durationFactor);
    breakdown.push({ label: `${fx.classification} ${fx.type}`, points: pts });
    total += pts;
  }

  for (const trig of element.triggers) {
    const pts = roundScore(evaluateTriggerRuleBalance(trig, db, nextVisited) * durationFactor);
    breakdown.push({ label: `Trigger (${trig.label || trig.event})`, points: pts });
    total += pts;
  }

  if (element.stackable) {
    breakdown.push({ label: 'Stackable bonus', points: 6 });
    total += 6;
  }

  const finalScore = roundScore(total);
  return {
    score: finalScore,
    verdict: classifyVerdict(finalScore),
    breakdown,
  };
}

export function evaluateMinionBalance(
  minion: MinionDef,
  db: GameDatabase,
  visited: Set<string> = new Set()
): BalanceReport {
  const nextVisited = new Set(visited);
  nextVisited.add(minion.id);

  const hpPts = roundScore(minion.stats.currentLife * 1.1 + (minion.stats.maximumLife - minion.stats.currentLife) * 0.35);
  const spdPts = roundScore(minion.stats.speed * 4);
  const actRes = evaluateActionBalance(minion.action, db, false, nextVisited);
  const actPts = roundScore(actRes.score * 1.4);

  const breakdown: BalanceBreakdownItem[] = [
    { label: `Stats (${minion.stats.currentLife}/${minion.stats.maximumLife} HP)`, points: hpPts },
    ...(spdPts !== 0 ? [{ label: `Speed (${minion.stats.speed})`, points: spdPts }] : []),
    { label: `Auto-Action (${minion.action.name})`, points: actPts },
  ];

  const finalScore = roundScore(hpPts + spdPts + actPts);
  return {
    score: finalScore,
    verdict: classifyVerdict(finalScore),
    breakdown,
  };
}

export function evaluateSkillBalance(skill: SkillDef, db: GameDatabase): BalanceReport {
  const breakdown: BalanceBreakdownItem[] = [{ label: 'Turn Cast Baseline', points: -60 }];

  if (skill.actions.length === 0) {
    return { score: -60, verdict: 'underpowered', breakdown };
  }

  let actionsSum = 0;
  if (skill.decisionBounds > 0) {
    const perChoice: number[] = [];
    for (let d = 1; d <= skill.decisionBounds; d++) {
      const matching = skill.actions.filter((a) => a.decisionBound === 0 || a.decisionBound === d);
      const choicePts = matching.reduce((acc, a) => acc + evaluateActionBalance(a, db, true).score, 0);
      perChoice.push(choicePts);
    }
    const avgChoice = perChoice.reduce((a, b) => a + b, 0) / Math.max(1, perChoice.length);
    const versatility = (skill.decisionBounds - 1) * 8;
    actionsSum = roundScore(avgChoice + versatility);
    breakdown.push({ label: `Avg Decision Action Value (${skill.decisionBounds} choices)`, points: roundScore(avgChoice) });
    breakdown.push({ label: 'Decision Versatility', points: versatility });
  } else {
    for (const act of skill.actions) {
      const res = evaluateActionBalance(act, db, true);
      actionsSum += res.score;
      breakdown.push({ label: `Action: ${act.name}`, points: res.score });
    }
  }

  const finalScore = roundScore(-60 + actionsSum);
  return {
    score: finalScore,
    verdict: classifyVerdict(finalScore),
    breakdown,
  };
}

export function evaluateTraitBalance(trait: TraitDef, db: GameDatabase): BalanceReport {
  const breakdown: BalanceBreakdownItem[] = [{ label: 'Trait Baseline', points: -40 }];
  let total = -40;

  for (const act of trait.actions) {
    const res = evaluateActionBalance(act, db, false);
    breakdown.push({ label: `Start Action: ${act.name}`, points: res.score });
    total += res.score;
  }

  const finalScore = roundScore(total);
  return {
    score: finalScore,
    verdict: classifyVerdict(finalScore),
    breakdown,
  };
}

export function evaluateHeroBalance(hero: HeroDef, db: GameDatabase): BalanceReport {
  const breakdown: BalanceBreakdownItem[] = [];
  let total = 0;

  const hpDelta = roundScore((hero.stats.maximumLife - 100) * 1.5 + (hero.stats.currentLife - hero.stats.maximumLife) * 1.2);
  const spdDelta = roundScore(hero.stats.speed * 10);
  if (hpDelta !== 0) {
    breakdown.push({ label: `HP Stat Delta (${hero.stats.maximumLife})`, points: hpDelta });
    total += hpDelta;
  }
  if (spdDelta !== 0) {
    breakdown.push({ label: `Base Speed (${hero.stats.speed})`, points: spdDelta });
    total += spdDelta;
  }

  const trait = db.traits.find((t) => t.id === hero.traitId);
  if (trait) {
    const tBal = evaluateTraitBalance(trait, db);
    breakdown.push({ label: `Trait: ${trait.name}`, points: tBal.score });
    total += tBal.score;
  }

  const slots = [
    ['Q', hero.qSkillId],
    ['W', hero.wSkillId],
    ['E', hero.eSkillId],
    ['R', hero.rSkillId],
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
    verdict: classifyVerdict(finalScore),
    breakdown,
  };
}
