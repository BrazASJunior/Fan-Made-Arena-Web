import type {
  ActionDefinition,
  ActiveControlSource,
  ActiveElementInstance,
  AdventurePersistentUpdate,
  BaseForceStats,
  BattleCharacter,
  BattleSnapshot,
  BattleState,
  BattleStep,
  CharacterBattleStats,
  Denial,
  DynamicEffectBindings,
  DynamicElementSelector,
  EffectDefinition,
  ElementCategory,
  ElementChanger,
  ElementDef,
  ElementExpireOn,
  ElementPolarity,
  Force,
  GameDatabase,
  HeroDef,
  MetaEffectPatch,
  MinionDef,
  PersistentHeroModifiers,
  PlayerOrder,
  Protection,
  QueuedAction,
  QueuedEffect,
  StatEffectInstance,
  StatEffectModifierSummary,
  StatForceKey,
  StatusKey,
  TargetResolver,
  TeamSide,
  TraitDef,
  TriggerCondition,
  TriggerContextSnapshot,
  TriggerEvent,
  ValueFormula,
} from '../types/game';
import { generateAiOrderForCharacter } from './ai';
import { clampDecisionForSkill, resolveActionIcon, resolveRuntimeDecisionChoices } from './decisions';
import { getMinionInnateBuffIds } from './entityLinks';
import { evaluateExpression, evaluateExpressionFloat } from './formulaExpr';
import { getHeroMaxItemSlots, pruneHeroEquipment } from './items';
import { createRng, type SeededRng } from './rng';
import {
  ALL_DENIALS,
  ALL_PROTECTIONS,
  DENIAL_META,
  elementVerb,
  expandForce,
  getBlockingTaxonomy,
  isPassiveTrigger,
  resolveForceAtRuntime,
  STAT_FORCE_KEYS,
} from './taxonomy';

export const ATB_THRESHOLD = 1000;
export const DEFAULT_BASE_SPEED = 100;
export const WORLD_TARGET_ID = '__WORLD__';
const MAX_EVENTS_PER_TURN = 500;
const MAX_EXTRA_ACTION_CHAIN = 4;
const MAX_STAT_INSTANCES_PER_SOURCE = 150;

export function symmetricalMultiplier(points: number): number {
  if (points >= 0) return 1 + points / 100;
  return 100 / (100 - points);
}

export function effectiveAtbSpeed(speed: number): number {
  return Math.max(1, speed);
}

function emptyForceRecord(): Record<StatForceKey, number> {
  const rec = {} as Record<StatForceKey, number>;
  for (const f of STAT_FORCE_KEYS) rec[f] = 0;
  return rec;
}

function applyInitialBaseForces(ch: BattleCharacter, baseForces?: BaseForceStats) {
  if (!baseForces) return;
  for (const f of STAT_FORCE_KEYS) {
    if (baseForces.bonus?.[f]) ch.bonus[f] += baseForces.bonus[f] ?? 0;
    if (baseForces.power?.[f]) ch.power[f] += baseForces.power[f] ?? 0;
    if (baseForces.resistance?.[f]) ch.resistance[f] += baseForces.resistance[f] ?? 0;
    if (baseForces.vulnerability?.[f]) ch.vulnerability[f] += baseForces.vulnerability[f] ?? 0;
  }
}

function applyInitialPersistentMods(ch: BattleCharacter, mods?: PersistentHeroModifiers) {
  if (!mods) return;
  if (mods.stats) {
    if (mods.stats.Maximum_Life) {
      const wasFull = ch.status.Current_Life >= ch.status.Maximum_Life;
      ch.status.Maximum_Life = Math.max(1, ch.status.Maximum_Life + mods.stats.Maximum_Life);
      if (wasFull && mods.stats.Maximum_Life > 0) {
        ch.status.Current_Life = Math.min(
          ch.status.Maximum_Life,
          ch.status.Current_Life + mods.stats.Maximum_Life
        );
      } else if (ch.status.Current_Life > ch.status.Maximum_Life) {
        ch.status.Current_Life = ch.status.Maximum_Life;
      }
    }
    if (mods.stats.Current_Life) {
      ch.status.Current_Life = Math.min(
        ch.status.Maximum_Life,
        Math.max(ch.status.Minimum_Life + 1, ch.status.Current_Life + mods.stats.Current_Life)
      );
    }
    if (mods.stats.Minimum_Life) {
      ch.status.Minimum_Life += mods.stats.Minimum_Life;
    }
    if (mods.stats.Speed) {
      ch.status.Speed += mods.stats.Speed;
    }
  }
  applyInitialBaseForces(ch, mods);
  if (mods.questCounters) {
    ch.questCounters = { ...mods.questCounters };
  }
  if (mods.persistentCapsUsed) {
    ch.persistentCapsUsed = { ...mods.persistentCapsUsed };
  }
}

function ensureCharPersistentDelta(state: BattleState, instanceId: string): PersistentHeroModifiers {
  if (!state.persistentDeltas) state.persistentDeltas = {};
  if (!state.persistentDeltas[instanceId]) {
    state.persistentDeltas[instanceId] = {};
  }
  return state.persistentDeltas[instanceId];
}

function evaluatePersistentCap(
  tc: TurnContext,
  fx: EffectDefinition,
  el: ActiveElementInstance | undefined,
  caster: BattleCharacter,
  target: BattleCharacter
): number | undefined {
  if (fx.persistentCapFormula) {
    return Math.max(
      0,
      evaluateFormula(tc.state, fx.persistentCapFormula, el, 0, caster, target, {
        holderOverride: target,
      })
    );
  }
  if (fx.persistentCap !== undefined) {
    return Math.max(0, fx.persistentCap);
  }
  return undefined;
}

function checkAndConsumePersistentCap(
  tc: TurnContext,
  target: BattleCharacter,
  fx: EffectDefinition,
  requestedAbs: number,
  caster: BattleCharacter
): { allowedAbs: number; cap?: number; usedAfter: number; cappedOut: boolean } {
  const absReq = Math.max(0, requestedAbs);
  const cap = evaluatePersistentCap(tc, fx, undefined, caster, target);
  if (cap === undefined) {
    return { allowedAbs: absReq, usedAfter: 0, cappedOut: false };
  }
  const key = (fx.persistentKey || fx.id || 'persistent').trim() || 'persistent';
  const prevUsed = target.persistentCapsUsed?.[key] ?? 0;
  const remaining = Math.max(0, cap - prevUsed);
  if (remaining <= 0) {
    return { allowedAbs: 0, cap, usedAfter: prevUsed, cappedOut: true };
  }
  const allowedAbs = Math.min(absReq, remaining);
  const nextUsed = prevUsed + allowedAbs;
  target.persistentCapsUsed = { ...(target.persistentCapsUsed ?? {}), [key]: nextUsed };
  const deltaEntry = ensureCharPersistentDelta(tc.state, target.instanceId);
  deltaEntry.persistentCapsUsed = { ...(deltaEntry.persistentCapsUsed ?? {}), [key]: nextUsed };
  return { allowedAbs, cap, usedAfter: nextUsed, cappedOut: allowedAbs < absReq };
}

export function extractAllyPersistentUpdates(state: BattleState): AdventurePersistentUpdate[] {
  const allAllyHeroes = Object.values(state.characters).filter(
    (c) => c.team === 'allies' && c.kind === 'Hero'
  );
  // Instance IDs preserve spawn order (matches allyHeroIds 0..N-1)
  return allAllyHeroes.map((ch, idx) => ({
    slotIndex: idx,
    delta: state.persistentDeltas?.[ch.instanceId],
    questCounters: ch.questCounters ? { ...ch.questCounters } : undefined,
    persistentCapsUsed: ch.persistentCapsUsed ? { ...ch.persistentCapsUsed } : undefined,
  }));
}

export function formatPersistentDeltaSummary(
  mods?: PersistentHeroModifiers,
  questCounters?: Record<string, number>
): string[] {
  const items: string[] = [];
  if (mods?.stats) {
    for (const [k, v] of Object.entries(mods.stats)) {
      if (!v) continue;
      items.push(`${v > 0 ? '+' : ''}${v} ${k.replace('_', ' ')}`);
    }
  }
  const buckets: Array<['power' | 'bonus' | 'resistance' | 'vulnerability', string]> = [
    ['power', 'Power'],
    ['bonus', 'Potential'],
    ['resistance', 'Res'],
    ['vulnerability', 'Vuln'],
  ];
  for (const [bucket, label] of buckets) {
    const rec = mods?.[bucket];
    if (!rec) continue;
    for (const [f, v] of Object.entries(rec)) {
      if (!v) continue;
      items.push(`${v > 0 ? '+' : ''}${v} ${f} ${label}`);
    }
  }
  const qc = questCounters ?? mods?.questCounters;
  if (qc) {
    for (const [qKey, val] of Object.entries(qc)) {
      if (val && val > 0) {
        items.push(`Quest ${qKey.replace(/_/g, ' ')}: ${val}`);
      }
    }
  }
  return items;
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

function createEmptyCharStats(ch: BattleCharacter): CharacterBattleStats {
  return {
    instanceId: ch.instanceId,
    defId: ch.defId,
    name: ch.name,
    icon: ch.icon,
    kind: ch.kind,
    team: ch.team,
    damageProjected: 0,
    damageDealt: 0,
    barrierDamageDealt: 0,
    overkillDamage: 0,
    damageTaken: 0,
    damageMitigatedTotal: 0,
    damageMitigatedByDefense: 0,
    damageMitigatedByBarrier: 0,
    damageMitigatedByProtection: 0,
    damageMitigatedByEffects: 0,
    healingProjected: 0,
    healingEffective: 0,
    overhealing: 0,
    healingReceived: 0,
    lifeDrained: 0,
    lifeDrainedFrom: 0,
    barrierBuilt: 0,
    barrierAbsorbed: 0,
    barrierBroken: 0,
    denialsApplied: 0,
    denialsTaken: 0,
    denialTurnsApplied: 0,
    denialTurnsTaken: 0,
    actionsDenied: 0,
    successfulDenials: 0,
    actionsFailedByDenial: 0,
    actionsFailedByProtection: 0,
    protectionsGranted: 0,
    protectionsTaken: 0,
    protectionTurnsApplied: 0,
    protectionTurnsTaken: 0,
    actionsBlockedByProtection: 0,
    successfulProtections: 0,
    actionsAvoidedByProtection: 0,
    actionsAvoidedByDenial: 0,
    castsInterrupted: 0,
    actionsProjected: 0,
    actionsResolved: 0,
    actionsFailed: 0,
    critsLanded: 0,
    overCritsLanded: 0,
    timesCrit: 0,
    buffsApplied: 0,
    buffsTaken: 0,
    buffTurnsApplied: 0,
    buffTurnsTaken: 0,
    buffsDispelled: 0,
    fieldsEstablished: 0,
    fieldsDestroyed: 0,
    fieldTurnsUp: 0,
    minionsSpawned: 0,
    minionsDestroyed: 0,
    minionTurnsUp: 0,
    statusChangesDone: 0,
    statusChangesTaken: 0,
    statusModsPosCount: 0,
    statusModsNegCount: 0,
    statusModsPosTotal: 0,
    statusModsNegTotal: 0,
    forceModsDone: 0,
    forceModsPosCount: 0,
    forceModsNegCount: 0,
    forceModsPosTotal: 0,
    forceModsNegTotal: 0,
    kills: 0,
    deaths: 0,
    breakdowns: {},
    instances: {},
  };
}

function addStatBreakdown(
  stats: CharacterBattleStats | undefined,
  statKey: string,
  sourceLabel: string | undefined,
  amount: number
) {
  if (!stats || !sourceLabel || amount <= 0 || !Number.isFinite(amount)) return;
  if (!stats.breakdowns) stats.breakdowns = {};
  if (!stats.breakdowns[statKey]) stats.breakdowns[statKey] = {};
  stats.breakdowns[statKey][sourceLabel] = (stats.breakdowns[statKey][sourceLabel] ?? 0) + amount;
}

function addStatInstance(
  stats: CharacterBattleStats | undefined,
  statKey: string,
  sourceLabel: string | undefined,
  instance: StatEffectInstance
) {
  if (!stats || !sourceLabel) return;
  if (!stats.instances) stats.instances = {};
  if (!stats.instances[statKey]) stats.instances[statKey] = {};
  if (!stats.instances[statKey][sourceLabel]) stats.instances[statKey][sourceLabel] = [];
  const arr = stats.instances[statKey][sourceLabel];
  if (arr.length < MAX_STAT_INSTANCES_PER_SOURCE) {
    arr.push(instance);
  }
}

function formatForcePair(primary?: Force, secondary?: Force): string | undefined {
  if (!primary) return undefined;
  return secondary ? `${primary}+${secondary}` : primary;
}

function formatControlSourceLabel(sourceName: string, controlKey: string): string {
  const clean = (sourceName || controlKey).trim();
  if (clean.toLowerCase().includes(controlKey.toLowerCase())) return clean;
  return `${clean} (${controlKey})`;
}

function registerControlSource(
  target: BattleCharacter,
  kind: 'denial' | 'protection',
  key: Denial | Protection,
  casterId: string,
  sourceName: string,
  remainingTurns: number,
  fromElementInstanceId?: string
) {
  const field = kind === 'denial' ? 'denialSources' : 'protectionSources';
  if (!target[field]) target[field] = [];
  const list = target[field]!;
  list.push({
    key,
    casterId,
    sourceName: formatControlSourceLabel(sourceName, key),
    remainingTurns,
    fromElementInstanceId,
  });
}

function pruneControlSourcesForElement(target: BattleCharacter, elementInstanceId: string) {
  if (target.denialSources) {
    target.denialSources = target.denialSources.filter((s) => s.fromElementInstanceId !== elementInstanceId);
  }
  if (target.protectionSources) {
    target.protectionSources = target.protectionSources.filter((s) => s.fromElementInstanceId !== elementInstanceId);
  }
}

function removeControlSourcesByKey(target: BattleCharacter, kind: 'denial' | 'protection', key: Denial | Protection) {
  const field = kind === 'denial' ? 'denialSources' : 'protectionSources';
  const list = target[field];
  if (!list) return;
  if ((kind === 'denial' ? target.denial[key as Denial] : target.protection[key as Protection]) <= 0) {
    target[field] = list.filter((s) => s.key !== key);
  }
}

function tickControlSources(ch: BattleCharacter) {
  const tickList = (list: ActiveControlSource[] | undefined, counts: Record<string, number>) => {
    if (!list) return undefined;
    const next: ActiveControlSource[] = [];
    for (const s of list) {
      if ((counts[s.key] ?? 0) <= 0) continue;
      if (s.remainingTurns > 0) {
        const dec = s.remainingTurns - 1;
        if (dec > 0) next.push({ ...s, remainingTurns: dec });
      } else {
        // Element-backed modifier (-1) persists until element fades
        next.push(s);
      }
    }
    return next;
  };
  ch.denialSources = tickList(ch.denialSources, ch.denial);
  ch.protectionSources = tickList(ch.protectionSources, ch.protection);
}

function recordTurnUptimeStats(state: BattleState) {
  for (const id of state.livingIds) {
    const ch = state.characters[id];
    if (!ch || !ch.alive) continue;
    const chStats = ensureCharStats(state, ch);

    for (const d of ALL_DENIALS) {
      if (ch.denial[d] > 0) {
        const activeSources = (ch.denialSources ?? []).filter((s) => s.key === d);
        if (chStats) {
          chStats.denialTurnsTaken += 1;
          addStatBreakdown(chStats, 'denialTurnsTaken', activeSources[0]?.sourceName ?? d, 1);
        }
        const seenCasters = new Set<string>();
        for (const src of activeSources) {
          if (seenCasters.has(src.casterId)) continue;
          seenCasters.add(src.casterId);
          const casterStats = ensureCharStats(state, state.characters[src.casterId]);
          if (casterStats) {
            casterStats.denialTurnsApplied += 1;
            addStatBreakdown(casterStats, 'denialTurnsApplied', src.sourceName, 1);
          }
        }
      }
    }

    for (const p of ALL_PROTECTIONS) {
      if (ch.protection[p] > 0) {
        const activeSources = (ch.protectionSources ?? []).filter((s) => s.key === p);
        if (chStats) {
          chStats.protectionTurnsTaken += 1;
          addStatBreakdown(chStats, 'protectionTurnsTaken', activeSources[0]?.sourceName ?? p, 1);
        }
        const seenCasters = new Set<string>();
        for (const src of activeSources) {
          if (seenCasters.has(src.casterId)) continue;
          seenCasters.add(src.casterId);
          const casterStats = ensureCharStats(state, state.characters[src.casterId]);
          if (casterStats) {
            casterStats.protectionTurnsApplied += 1;
            addStatBreakdown(casterStats, 'protectionTurnsApplied', src.sourceName, 1);
          }
        }
      }
    }

    for (const el of ch.buffs) {
      if (chStats) {
        chStats.buffTurnsTaken += 1;
        addStatBreakdown(chStats, 'buffTurnsTaken', el.name, 1);
      }
      const casterStats = ensureCharStats(state, state.characters[el.casterId]);
      if (casterStats) {
        casterStats.buffTurnsApplied += 1;
        addStatBreakdown(casterStats, 'buffTurnsApplied', el.name, 1);
      }
    }

    if (ch.kind === 'Minion' && ch.masterId) {
      const masterStats = ensureCharStats(state, state.characters[ch.masterId]);
      if (masterStats) {
        masterStats.minionTurnsUp += 1;
        addStatBreakdown(masterStats, 'minionTurnsUp', ch.name, 1);
      }
    }
  }

  for (const fld of state.activeFields) {
    const casterStats = ensureCharStats(state, state.characters[fld.casterId]);
    if (casterStats) {
      casterStats.fieldTurnsUp += 1;
      addStatBreakdown(casterStats, 'fieldTurnsUp', fld.name, 1);
    }
  }
}

function describeDefenseMitigationSource(
  state: BattleState,
  target: BattleCharacter,
  primary: Force = 'Slashing',
  secondary?: Force
): string {
  const forces: StatForceKey[] = [expandForce(primary)[0]];
  if (secondary) {
    const sec = expandForce(secondary)[0];
    if (sec && !forces.includes(sec)) forces.push(sec);
  }
  const hasRes = forces.some((f) => getEffectiveForceStat(state, target, 'Resistance', f) > 0);
  const hasNegVuln = forces.some((f) => getEffectiveForceStat(state, target, 'Vulnerability', f) < 0);
  const fLabel = forces.join('+');
  if (hasRes && hasNegVuln) return `${fLabel} Resistance & Toughness`;
  if (hasRes) return `${fLabel} Resistance`;
  if (hasNegVuln) return `${fLabel} Toughness (-Vuln)`;
  return `${fLabel} Defense`;
}

function ensureCharStats(state: BattleState, ch?: BattleCharacter): CharacterBattleStats | undefined {
  if (!ch) return undefined;
  if (!state.stats) state.stats = {};
  let rec = state.stats[ch.instanceId];
  if (!rec) {
    rec = createEmptyCharStats(ch);
    state.stats[ch.instanceId] = rec;
  }
  return rec;
}

function inferElementPolarity(el: ElementDef | ActiveElementInstance): ElementPolarity {
  if (el.polarity) return el.polarity;
  const fxs = 'periodicEffects' in el ? [...el.periodicEffects, ...el.appliedModifiers.map((m) => m.effect)] : el.effects;
  const isDebuff = fxs.some((fx) => {
    const op = fx.operation ?? 'Add';
    if (fx.type === 'Damage' && fx.classification === 'Periodic') return true;
    if (fx.type === 'Denial' && (op === 'Add' || op === 'Replace')) return true;
    if (fx.type === 'Vulnerability' && op === 'Add') return true;
    if ((fx.type === 'Power' || fx.type === 'Bonus' || fx.type === 'Resistance') && op === 'Remove') return true;
    return false;
  });
  return isDebuff ? 'debuff' : 'buff';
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
    world: structuredClone(state.world),
    awaitingOrderForId: state.awaitingOrderForId ?? null,
    characters: chars,
    allyIds,
    enemyIds,
    activeFields: structuredClone(state.activeFields),
    stats: structuredClone(state.stats ?? {}),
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

interface ResolveTargetsExtra {
  triggerCaster?: BattleCharacter;
  triggerTarget?: BattleCharacter;
  storedTarget?: BattleCharacter;
  linkPartner?: BattleCharacter;
}

function filterTargetsByDefId(list: BattleCharacter[], filterDefId?: string): BattleCharacter[] {
  if (!filterDefId) return list;
  return list.filter((c) => c.defId === filterDefId);
}

function resolveTargets(
  state: BattleState,
  rng: SeededRng,
  target: TargetResolver,
  actCaster: BattleCharacter,
  fxCaster: BattleCharacter,
  aim: BattleCharacter,
  extra?: ResolveTargetsExtra,
  filterDefId?: string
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
      return filterTargetsByDefId([actCaster], filterDefId);
    case 'Self':
      return filterTargetsByDefId([fxCaster], filterDefId);
    case 'Aim':
      return filterTargetsByDefId([aim], filterDefId);
    case 'Master': {
      const m = fxCaster.masterId ? state.characters[fxCaster.masterId] : undefined;
      return m && m.alive ? filterTargetsByDefId([m], filterDefId) : [];
    }
    case 'LinkPartner':
      return extra?.linkPartner && extra.linkPartner.alive
        ? filterTargetsByDefId([extra.linkPartner], filterDefId)
        : [];
    case 'TriggerCaster':
      return filterTargetsByDefId(extra?.triggerCaster ? [extra.triggerCaster] : [actCaster], filterDefId);
    case 'TriggerTarget':
      return filterTargetsByDefId(extra?.triggerTarget ? [extra.triggerTarget] : [aim], filterDefId);
    case 'StoredTarget':
      return filterTargetsByDefId(extra?.storedTarget ? [extra.storedTarget] : [aim], filterDefId);
    case 'World':
      return [];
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

  pool = filterTargetsByDefId(pool, filterDefId);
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
  decision?: number,
  excludeSealed?: boolean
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

  const rawList = getElementList(state, holder, category);
  const isDebuffSelector =
    selector === 'RandomDebuffOnTarget' ||
    selector === 'NewestDebuffOnTarget' ||
    selector === 'OldestDebuffOnTarget' ||
    selector === 'RandomDebuffOnCaster' ||
    selector === 'NewestDebuffOnCaster' ||
    selector === 'OldestDebuffOnCaster';
  const list = rawList.filter((e) => {
    if (excludeSealed && e.sealed) return false;
    if (isDebuffSelector && inferElementPolarity(e) !== 'debuff') return false;
    return true;
  });
  if (list.length === 0) return undefined;

  switch (selector) {
    case 'RandomOnTarget':
    case 'RandomOnCaster':
    case 'RandomDebuffOnTarget':
    case 'RandomDebuffOnCaster':
      return list[rng.rangeInt(0, list.length - 1)].defId;
    case 'NewestOnTarget':
    case 'NewestOnCaster':
    case 'NewestDebuffOnTarget':
    case 'NewestDebuffOnCaster':
      return list[list.length - 1].defId;
    case 'OldestOnTarget':
    case 'OldestOnCaster':
    case 'OldestDebuffOnTarget':
    case 'OldestDebuffOnCaster':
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

export function getActionCastTime(
  actionDef: ActionDefinition,
  state?: BattleState,
  caster?: BattleCharacter,
  aim?: BattleCharacter,
  decision: number = 0
): number {
  if (actionDef.castTimeFormula && state && caster) {
    return Math.max(
      0,
      Math.round(
        evaluateFormula(state, actionDef.castTimeFormula, undefined, 0, caster, aim ?? caster, {
          holderOverride: caster,
          decision,
        })
      )
    );
  }
  if (typeof actionDef.castTime === 'number') {
    return Math.max(0, actionDef.castTime);
  }
  // Legacy priority fallback conversion (500->0 Instant, 200->250 Quick, 100->500 Normal, 50->1000 Heavy, 10->2000 Massive)
  const p = actionDef.priority ?? 100;
  if (p >= 500) return 0;
  if (p >= 200) return 250;
  if (p >= 100) return 500;
  if (p >= 50) return 1000;
  return Math.max(0, Math.round(2500 - p * 5));
}

export function getBaseActionSequenceCount(
  actionDef: ActionDefinition,
  state?: BattleState,
  caster?: BattleCharacter,
  aim?: BattleCharacter,
  decision: number = 0
): number {
  if (actionDef.sequenceCountFormula && state && caster) {
    return Math.max(
      1,
      Math.floor(
        evaluateFormula(state, actionDef.sequenceCountFormula, undefined, 0, caster, aim ?? caster, {
          holderOverride: caster,
          decision,
        })
      )
    );
  }
  return Math.max(1, Math.floor(actionDef.sequenceCount ?? 1));
}

function getEffectiveCastParams(
  actionDef: ActionDefinition,
  state: BattleState,
  caster: BattleCharacter,
  aim?: BattleCharacter,
  decision: number = 0
): { sequenceCount: number; castTime: number; randomizeTargetPerAction: boolean } {
  const baseSeq = getBaseActionSequenceCount(actionDef, state, caster, aim, decision);
  const baseCt = getActionCastTime(actionDef, state, caster, aim, decision);
  const isSequence = baseSeq > 1;

  let seq = baseSeq;
  let ct = baseCt;
  let randomizeTargetPerAction = false;

  const sources = [...caster.buffs, ...caster.barriers, ...caster.items, ...state.activeFields];
  for (const el of sources) {
    const cm = el.castModifiers;
    if (!cm) continue;
    const seqOnly = cm.applyToSequencesOnly !== false;
    if (seqOnly && !isSequence) continue;

    if (cm.sequenceCountMultiplierPct !== undefined) {
      seq = Math.max(1, Math.floor((seq * cm.sequenceCountMultiplierPct) / 100));
    }
    if (cm.castTimeMultiplierPct !== undefined) {
      ct = Math.max(0, Math.floor((ct * cm.castTimeMultiplierPct) / 100));
    }
    if (cm.randomizeTargetPerAction) {
      randomizeTargetPerAction = true;
    }
  }

  return { sequenceCount: seq, castTime: ct, randomizeTargetPerAction };
}

function shouldRandomizeTargetForAction(
  actionDef: ActionDefinition,
  state: BattleState,
  caster: BattleCharacter
): boolean {
  const baseSeq = getBaseActionSequenceCount(actionDef);
  const isSequence = baseSeq > 1;
  const sources = [...caster.buffs, ...caster.barriers, ...caster.items, ...state.activeFields];
  for (const el of sources) {
    const cm = el.castModifiers;
    if (!cm || !cm.randomizeTargetPerAction) continue;
    const seqOnly = cm.applyToSequencesOnly !== false;
    if (!seqOnly || isSequence) return true;
  }
  return false;
}

function resolveRandomizedAimForAction(
  state: BattleState,
  rng: SeededRng,
  actionDef: ActionDefinition,
  caster: BattleCharacter,
  originalAim: BattleCharacter
): BattleCharacter {
  if (actionDef.target !== 'Aim') return originalAim;
  let pool: BattleCharacter[];
  if (originalAim.team !== caster.team) {
    pool = resolveTargets(state, rng, 'AllFoes', caster, caster, originalAim);
  } else if (originalAim.instanceId !== caster.instanceId) {
    pool = resolveTargets(state, rng, 'AllAllies', caster, caster, originalAim);
  } else {
    return originalAim;
  }
  if (pool.length === 0) return originalAim;
  const sortedIds = syncSortIds(state, pool.map((p) => p.instanceId));
  const pickedId = sortedIds[rng.rangeInt(0, sortedIds.length - 1)];
  return state.characters[pickedId] ?? originalAim;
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
  meta?: {
    triggerChain?: string[];
    triggerContextSnapshot?: TriggerContextSnapshot;
    atbPriorityOverride?: number;
    iconOverride?: string;
    generatedByTrigger?: boolean;
    fromActiveCast?: boolean;
  }
): QueuedAction[] {
  const results: QueuedAction[] = [];
  const resolvedActionIcon = meta?.iconOverride || actionDef.icon;
  const resolvedCasters = resolveTargets(state, rng, actionDef.caster, caster, caster, aim);

  for (const fxCaster of resolvedCasters) {
    const resolvedTargetIds =
      actionDef.target === 'World'
        ? [WORLD_TARGET_ID]
        : resolveTargets(state, rng, actionDef.target, caster, fxCaster, aim).map((t) => t.instanceId);

    for (const fxTargetId of resolvedTargetIds) {
      const fxTarget = state.characters[fxTargetId] ?? aim;
      if (actionDef.condition && !evaluateStandaloneCondition(state, actionDef.condition, fxCaster, fxTarget, decision)) {
        continue;
      }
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
      const ct = getActionCastTime(actionDef, state, fxCaster, fxTarget, decision);
      const speed = effectiveAtbSpeed(fxCaster.status.Speed);
      const computedPriority =
        meta?.atbPriorityOverride !== undefined
          ? meta.atbPriorityOverride
          : Math.floor(10000 - ((ct / speed) * 100) + rng.rangeFloat(0, 5));

      const queuedEffects: QueuedEffect[] = [];
      for (let fxIdx = 0; fxIdx < eligible.length; fxIdx++) {
        const fxBase = eligible[fxIdx];
        if (fxBase.condition && !evaluateStandaloneCondition(state, fxBase.condition, fxCaster, fxTarget, decision)) {
          continue;
        }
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
        // Skip Periodic effects during immediate action execution (they tick on World Turns)
        if (fxBase.classification === 'Periodic') continue;

        const fxCasters = resolveTargets(state, rng, fxBase.caster, fxCaster, fxCaster, fxTarget);
        const fxTargetIds =
          fxBase.target === 'World'
            ? [WORLD_TARGET_ID]
            : resolveTargets(
                state,
                rng,
                fxBase.target,
                fxCaster,
                fxCaster,
                fxTarget,
                undefined,
                fxBase.targetFilterDefId
              ).map((t) => t.instanceId);

        for (const c of fxCasters) {
          for (const tId of fxTargetIds) {
            const tChar = state.characters[tId] ?? fxTarget;
            const fxPriorityVal = fxBase.priorityFormula
              ? evaluateFormula(state, fxBase.priorityFormula, undefined, 0, c, tChar, {
                  holderOverride: c,
                  decision,
                })
              : fxBase.priority;
            queuedEffects.push({
              instanceId: nextId(state, 'fx'),
              sourceName: actionDef.name || sourceName,
              sourceIcon: resolvedActionIcon,
              sourceDefId,
              actionInstanceId: actInstId,
              actionClass: actionDef.actionClass,
              actionType: actionDef.actionType,
              actionStyle: actionDef.actionStyle,
              actionAct: act,
              decision,
              effect: fxBase,
              casterId: c.instanceId,
              targetId: tId,
              priority: fxBase.absolutePriority
                ? fxPriorityVal
                : computedPriority + fxPriorityVal - fxIdx * 0.001,
              intensity: fxBase.intensity,
              failed: false,
              triggerChain: meta?.triggerChain,
              triggerContextSnapshot: meta?.triggerContextSnapshot,
              fromActiveCast: meta?.fromActiveCast,
            });
          }
        }
      }

      const isSelfTargeted =
        actionDef.target === 'Self' ||
        actionDef.target === 'Caster' ||
        (actionDef.target === 'Aim' && fxTargetId === fxCaster.instanceId);

      results.push({
        instanceId: actInstId,
        name: actionDef.name,
        icon: resolvedActionIcon,
        sourceName,
        sourceDefId,
        actionClass: actionDef.actionClass,
        actionType: actionDef.actionType,
        actionStyle: actionDef.actionStyle,
        casterId: fxCaster.instanceId,
        targetId: fxTargetId,
        priority: computedPriority,
        act,
        decision,
        denied: false,
        isSelfTargeted,
        generatedByTrigger: meta?.generatedByTrigger,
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
    triggerOverheal?: number;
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
      triggerOverheal: extra?.triggerOverheal,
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
  overheal?: number;
  isFadingReversal?: boolean;
  triggerChain?: string[];
  expiringElementInstanceId?: string;
}

function evaluateStandaloneCondition(
  state: BattleState,
  cond: TriggerCondition,
  caster: BattleCharacter,
  target: BattleCharacter,
  decision?: number
): boolean {
  const virtualEl: ActiveElementInstance = {
    instanceId: '__cond__',
    defId: '',
    category: 'Buff',
    name: '',
    icon: '',
    charges: 1,
    duration: 0,
    stackable: false,
    permanent: false,
    unique: false,
    casterId: caster.instanceId,
    holderId: caster.instanceId,
    priority: 0,
    storage: [],
    appliedModifiers: [],
    triggers: [],
    periodicEffects: [],
  };
  return checkCondition(state, cond, virtualEl, {
    event: 'Acting',
    casterId: caster.instanceId,
    targetId: target.instanceId,
    intensity: decision ?? 0,
  });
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
      triggerOverheal: ctx.overheal,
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
    case 'SourceElementId':
      actual = fx?.sourceDefId ?? '';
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
    targetName: opts?.targetId === WORLD_TARGET_ID ? 'World Turn Clock' : target?.name,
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
    if (ctx.event === 'Expiring' && el.instanceId !== ctx.expiringElementInstanceId) continue;
    for (const rule of el.triggers) {
      if (rule.event !== ctx.event) continue;
      if (ctx.isFadingReversal && !rule.includeFadingReversals) continue;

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

      const trigCaster = ctx.casterId ? tc.state.characters[ctx.casterId] : undefined;
      const trigTarget = ctx.targetId ? tc.state.characters[ctx.targetId] : undefined;
      const rawHolder =
        el.holderId !== 'FIELD' ? tc.state.characters[el.holderId] : trigCaster ?? trigTarget;
      const masterChar =
        rawHolder?.masterId && tc.state.characters[rawHolder.masterId]?.alive
          ? tc.state.characters[rawHolder.masterId]
          : undefined;

      const scope = rule.listenerScope ?? 'Holder';
      let matchedOwnerId: string | undefined;
      if (ctx.event !== 'ActionGenerating' && ctx.event !== 'Expiring' && el.holderId !== 'FIELD') {
        const subjectId = passive ? ctx.targetId : ctx.casterId;
        const candidateIds: string[] = [];
        if (scope === 'Holder' || scope === 'HolderAndMaster') candidateIds.push(el.holderId);
        if ((scope === 'Master' || scope === 'HolderAndMaster') && masterChar) {
          candidateIds.push(masterChar.instanceId);
        }
        if (!subjectId || !candidateIds.includes(subjectId)) continue;
        matchedOwnerId = subjectId;
      }

      const allMet = rule.conditions.every((cond) => checkCondition(tc.state, cond, el, ctx));
      if (!allMet) continue;

      const nextChain = [...baseChain, ruleKey];
      const holderChar =
        (matchedOwnerId ? tc.state.characters[matchedOwnerId] : undefined) ?? rawHolder;
      const linkPartner =
        scope === 'HolderAndMaster'
          ? matchedOwnerId === masterChar?.instanceId
            ? rawHolder
            : masterChar
          : masterChar;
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
                      triggerOverheal: ctx.overheal,
                      decision: ctx.triggeringEffect?.decision ?? ctx.triggeringAction?.decision,
                    }
                  )
                : el.category === 'Barrier'
                ? fxDef.intensity
                : fxDef.intensity * el.charges;

              if (
                reaction.intensityFormula &&
                computedIntensity <= 0 &&
                (fxDef.type === 'Damage' ||
                  fxDef.type === 'Heal' ||
                  fxDef.type === 'Buff' ||
                  fxDef.type === 'Barrier' ||
                  fxDef.type === 'Status' ||
                  (fxDef.type === 'Minion' && fxDef.scaleMinionHpByIntensity))
              ) {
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
                  linkPartner,
                },
                fxDef.targetFilterDefId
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
                  linkPartner,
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
                      linkPartner,
                    })
                  : [tc.state.characters[baseEv.casterId]].filter(Boolean);
                const targets = p.target
                  ? resolveTargets(tc.state, tc.rng, p.target, holderChar, holderChar, trigTarget ?? holderChar, {
                      triggerCaster: trigCaster,
                      triggerTarget: trigTarget,
                      storedTarget: storedChar,
                      linkPartner,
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
                      isFadingReversal: baseEv.isFadingReversal,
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
                    generatedByTrigger: true,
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
            case 'advanceQuest': {
              if (!holderChar || holderChar.kind !== 'Hero') break;
              const gain = Math.max(
                0,
                reaction.amountFormula
                  ? evaluateFormula(
                      tc.state,
                      reaction.amountFormula,
                      el,
                      ctx.intensity,
                      trigCaster,
                      trigTarget,
                      {
                        triggerPriority: ctx.triggeringEffect?.priority ?? ctx.triggeringAction?.priority,
                        triggerAccuracy: ctx.triggeringEffect?.effect.accuracy,
                        holderOverride: holderChar,
                      }
                    )
                  : ctx.intensity
              );
              if (gain <= 0) break;
              const qKey = (reaction.questKey || 'quest').trim() || 'quest';
              const threshold = Math.max(1, Math.floor(reaction.threshold || 100));
              const prev = holderChar.questCounters?.[qKey] ?? 0;
              const total = prev + gain;
              const crossings = Math.floor(total / threshold);
              const remainder = total % threshold;

              holderChar.questCounters = {
                ...(holderChar.questCounters ?? {}),
                [qKey]: remainder,
              };
              const qDelta = ensureCharPersistentDelta(tc.state, holderChar.instanceId);
              qDelta.questCounters = {
                ...(qDelta.questCounters ?? {}),
                [qKey]: remainder,
              };

              if (crossings > 0) {
                recordStep(
                  tc,
                  'trigger',
                  (ctx.triggeringEffect?.priority ?? ctx.triggeringAction?.priority ?? el.priority) + 1,
                  el.icon,
                  `${holderChar.name} advanced quest [${qKey}] ×${crossings} (${remainder}/${threshold} carried over)!`,
                  { casterId: holderChar.instanceId, targetId: holderChar.instanceId }
                );
                const rewardFx = structuredClone(reaction.rewardEffect);
                const targetList = resolveTargets(
                  tc.state,
                  tc.rng,
                  rewardFx.target ?? 'Self',
                  holderChar,
                  holderChar,
                  trigTarget ?? holderChar,
                  { triggerCaster: trigCaster, triggerTarget: trigTarget }
                );
                const safeTargets = targetList.length > 0 ? targetList : [holderChar];
                for (let cIdx = 0; cIdx < crossings; cIdx++) {
                  for (const tgt of safeTargets) {
                    tc.eventQueue.push({
                      instanceId: nextId(tc.state, 'fx'),
                      sourceName: el.name,
                      sourceIcon: el.icon,
                      sourceDefId: el.defId,
                      sourceElementInstanceId: el.instanceId,
                      effect: structuredClone(rewardFx),
                      casterId: holderChar.instanceId,
                      targetId: tgt.instanceId,
                      priority:
                        (ctx.triggeringEffect?.priority ?? ctx.triggeringAction?.priority ?? el.priority) +
                        1 +
                        (rewardFx.priority ?? 0) -
                        cIdx * 0.001,
                      intensity: rewardFx.intensity,
                      failed: false,
                      triggerChain: nextChain,
                      intensityFrozen: true,
                    });
                  }
                }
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
  mapTarget: Record<StatForceKey, number>,
  mapCaster: Record<StatForceKey, number>,
  targetOtherReverse: Record<StatForceKey, number>,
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
  intensity: number,
  opts?: { preserveMomentumDuringCast?: boolean }
): { stolenAmt: number; targetOverheal: number; casterOverheal: number } {
  const prevTargetMomentum = target.status.Momentum;
  const prevCasterMomentum = caster.status.Momentum;
  let stolenAmt = 0;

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
      stolenAmt = amt;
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

  const targetOverheal = Math.max(0, target.status.Current_Life - target.status.Maximum_Life);
  const casterOverheal =
    caster !== target ? Math.max(0, caster.status.Current_Life - caster.status.Maximum_Life) : 0;

  for (const ch of [target, caster]) {
    if (ch.status.Current_Life > ch.status.Maximum_Life) {
      ch.status.Current_Life = ch.status.Maximum_Life;
    }
  }

  // If Momentum changed while a character is mid-cast, shift their Cast Bar elapsed progress proportionally
  // (skip when the Momentum change is the character's own active cast refunding Momentum for their next turn)
  if ((key1 === 'Momentum' || key2 === 'Momentum') && !opts?.preserveMomentumDuringCast) {
    if (target.activeCast && target.status.Momentum !== prevTargetMomentum) {
      target.activeCast.elapsed = Math.max(0, target.activeCast.elapsed + (target.status.Momentum - prevTargetMomentum));
    }
    if (caster !== target && caster.activeCast && caster.status.Momentum !== prevCasterMomentum) {
      caster.activeCast.elapsed = Math.max(0, caster.activeCast.elapsed + (caster.status.Momentum - prevCasterMomentum));
    }
  }

  return { stolenAmt, targetOverheal, casterOverheal };
}

function applyWorldStatusOp(
  state: BattleState,
  caster: BattleCharacter,
  key1: StatusKey,
  op: ElementChanger,
  intensity: number
) {
  const worldKey: 'momentum' | 'speed' = key1 === 'Speed' ? 'speed' : 'momentum';
  switch (op) {
    case 'Add':
      state.world[worldKey] += intensity;
      break;
    case 'Remove':
      state.world[worldKey] -= intensity;
      break;
    case 'Steal': {
      const amt = Math.min(Math.max(0, state.world[worldKey]), intensity);
      state.world[worldKey] -= amt;
      caster.status[key1] += amt;
      break;
    }
    case 'GiveAway': {
      const amt = Math.min(Math.max(0, caster.status[key1]), intensity);
      caster.status[key1] -= amt;
      state.world[worldKey] += amt;
      break;
    }
    case 'Replace':
      state.world[worldKey] = intensity;
      break;
    case 'Swap': {
      const tmp = state.world[worldKey];
      state.world[worldKey] = caster.status[key1];
      caster.status[key1] = tmp;
      break;
    }
    case 'Invert':
      state.world[worldKey] *= -1;
      break;
  }
  if (state.world.speed < 10) state.world.speed = 10;
}

function fadeElement(
  tc: TurnContext,
  el: ActiveElementInstance,
  priority: number,
  opts?: { expiredNaturally?: boolean }
) {
  if (opts?.expiredNaturally && el.triggers.some((t) => t.event === 'Expiring')) {
    fireTriggers(tc, {
      event: 'Expiring',
      casterId: el.casterId,
      targetId: el.holderId === 'FIELD' ? el.casterId : el.holderId,
      intensity: el.charges,
      expiringElementInstanceId: el.instanceId,
    });
  }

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
    pruneControlSourcesForElement(holder, el.instanceId);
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
      sourceElementInstanceId: el.instanceId,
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

function fadeElementsByLifecycle(
  tc: TurnContext,
  ch: BattleCharacter,
  mode: Exclude<ElementExpireOn, 'none'>,
  priority: number,
  currentActionId?: string
) {
  const candidates = [...ch.buffs, ...ch.barriers, ...ch.items].filter((el) => {
    if (el.expireOn !== mode) return false;
    if (mode === 'nextActionResolve' && currentActionId && el.createdByActionId === currentActionId) {
      return false;
    }
    return true;
  });
  for (const el of candidates) {
    fadeElement(tc, el, priority);
  }
}

function recordDamageMitigation(
  tc: TurnContext,
  target: BattleCharacter,
  casterId: string,
  amount: number,
  source: 'defense' | 'barrier' | 'protection' | 'effects',
  triggeringEffect?: QueuedEffect,
  triggeringAction?: QueuedAction,
  sourceLabel?: string,
  instanceExtra?: Partial<StatEffectInstance>
) {
  const prevented = Math.max(0, Math.round(amount));
  if (prevented <= 0 || !target.alive) return;
  const tStats = ensureCharStats(tc.state, target);
  if (tStats) {
    tStats.damageMitigatedTotal += prevented;
    const label =
      sourceLabel ??
      triggeringEffect?.sourceName ??
      triggeringAction?.name ??
      (source === 'defense'
        ? 'Defense'
        : source === 'barrier'
        ? 'Barrier'
        : source === 'protection'
        ? 'Protection'
        : 'Effects');
    const casterName = tc.state.characters[casterId]?.name ?? casterId;
    const mitInst: StatEffectInstance = {
      turn: tc.state.turn,
      casterName: instanceExtra?.casterName ?? casterName,
      targetName: instanceExtra?.targetName ?? target.name,
      projected: instanceExtra?.projected,
      effective: prevented,
      force:
        instanceExtra?.force ??
        formatForcePair(triggeringEffect?.effect.force, triggeringEffect?.effect.secondaryForce),
      modifiers: {
        ...(instanceExtra?.modifiers ?? {}),
        note: instanceExtra?.modifiers?.note ?? (source === 'defense' ? label : `${source}: ${label}`),
      },
    };
    addStatBreakdown(tStats, 'damageMitigatedTotal', label, prevented);
    addStatInstance(tStats, 'damageMitigatedTotal', label, mitInst);
    if (source === 'defense') {
      tStats.damageMitigatedByDefense += prevented;
      addStatBreakdown(tStats, 'damageMitigatedByDefense', label, prevented);
      addStatInstance(tStats, 'damageMitigatedByDefense', label, mitInst);
    } else if (source === 'barrier') {
      tStats.damageMitigatedByBarrier += prevented;
      addStatBreakdown(tStats, 'damageMitigatedByBarrier', label, prevented);
      addStatInstance(tStats, 'damageMitigatedByBarrier', label, mitInst);
    } else if (source === 'protection') {
      tStats.damageMitigatedByProtection += prevented;
      addStatBreakdown(tStats, 'damageMitigatedByProtection', label, prevented);
      addStatInstance(tStats, 'damageMitigatedByProtection', label, mitInst);
    } else {
      tStats.damageMitigatedByEffects += prevented;
      addStatBreakdown(tStats, 'damageMitigatedByEffects', label, prevented);
      addStatInstance(tStats, 'damageMitigatedByEffects', label, mitInst);
    }
  }
  fireTriggers(tc, {
    event: 'MitigatingDamage',
    triggeringEffect,
    triggeringAction,
    casterId,
    targetId: target.instanceId,
    intensity: prevented,
  });
}

function updateHeroSkillStreak(ch: BattleCharacter, skillId: string) {
  if (ch.lastSkillId === skillId) {
    ch.skillStreak = (ch.skillStreak ?? 0) + 1;
  } else {
    ch.lastSkillId = skillId;
    ch.skillStreak = 1;
  }
}

function decayElementStack(tc: TurnContext, el: ActiveElementInstance, priority: number) {
  let exists = false;
  if (el.category === 'Field') {
    exists = tc.state.activeFields.some((f) => f.instanceId === el.instanceId);
  } else {
    const holder = tc.state.characters[el.holderId];
    if (holder) {
      exists = getElementList(tc.state, holder, el.category).some((item) => item.instanceId === el.instanceId);
    }
  }
  if (!exists || el.charges <= 1) return;

  const prevCharges = el.charges;
  el.charges -= 1;
  el.duration = Math.max(1, el.baseDuration || 1);

  tc.state.lastModifiedElement = {
    defId: el.defId,
    category: el.category,
    name: el.name,
    charges: el.charges,
    instanceId: el.instanceId,
  };

  // Group applied modifiers by (effect.id, targetId) and reverse 1 stack's worth
  const groups = new Map<
    string,
    {
      effect: EffectDefinition;
      targetId: string;
      totalApplied: number;
      entries: Array<{ index: number; appliedIntensity: number }>;
    }
  >();

  for (let i = 0; i < el.appliedModifiers.length; i++) {
    const mod = el.appliedModifiers[i];
    const key = `${mod.effect.id}::${mod.targetId}`;
    let grp = groups.get(key);
    if (!grp) {
      grp = { effect: mod.effect, targetId: mod.targetId, totalApplied: 0, entries: [] };
      groups.set(key, grp);
    }
    grp.totalApplied += mod.appliedIntensity;
    grp.entries.push({ index: i, appliedIntensity: mod.appliedIntensity });
  }

  const removeIndices = new Set<number>();
  for (const grp of groups.values()) {
    if (grp.totalApplied <= 0) continue;
    const toReverse = Math.min(grp.totalApplied, Math.max(1, Math.round(grp.totalApplied / prevCharges)));
    let remaining = toReverse;
    // Deduct from newest entries first so remaining entries sum to the exact un-reversed amount
    for (let j = grp.entries.length - 1; j >= 0 && remaining > 0; j--) {
      const entry = grp.entries[j];
      const mod = el.appliedModifiers[entry.index];
      const take = Math.min(mod.appliedIntensity, remaining);
      mod.appliedIntensity -= take;
      remaining -= take;
      if (mod.appliedIntensity <= 0) {
        removeIndices.add(entry.index);
      }
    }

    const t = tc.state.characters[grp.targetId];
    if (t && t.alive) {
      tc.eventQueue.push({
        instanceId: nextId(tc.state, 'fx'),
        sourceName: `${el.name} (decaying)`,
        sourceIcon: el.icon,
        sourceDefId: el.defId,
        effect: {
          ...grp.effect,
          operation: grp.effect.operation === 'Remove' ? 'Add' : 'Remove',
        },
        casterId: el.casterId,
        targetId: grp.targetId,
        priority,
        intensity: toReverse,
        failed: false,
        isFadingReversal: true,
      });
    }
  }

  if (removeIndices.size > 0) {
    el.appliedModifiers = el.appliedModifiers.filter((_, idx) => !removeIndices.has(idx));
  }

  const holderName =
    el.holderId === 'FIELD' ? 'the battlefield' : tc.state.characters[el.holderId]?.name ?? 'target';
  recordStep(
    tc,
    'fade',
    priority - 1,
    el.icon,
    `${el.name} decayed by 1 stack on ${holderName} (${el.charges} left).`,
    { casterId: el.holderId !== 'FIELD' ? el.holderId : undefined }
  );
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
  extraMeta?: { equipped?: boolean; createdByActionId?: string }
): ActiveElementInstance {
  const list = getElementList(tc.state, target, def.category);

  if (def.unique || def.uniqueGroup) {
    const existingGlobal: ActiveElementInstance[] = [];
    for (const cId of tc.state.livingIds) {
      const c = tc.state.characters[cId];
      for (const item of getElementList(tc.state, c, def.category)) {
        const matchSameDef = def.unique && item.defId === def.id && item.holderId !== target.instanceId;
        const matchGroup =
          Boolean(def.uniqueGroup) &&
          item.uniqueGroup === def.uniqueGroup &&
          !(item.defId === def.id && item.holderId === target.instanceId);
        if (matchSameDef || matchGroup) {
          existingGlobal.push(item);
        }
      }
    }
    if (def.category === 'Field') {
      for (const f of tc.state.activeFields) {
        if ((def.unique && f.defId === def.id) || (def.uniqueGroup && f.uniqueGroup === def.uniqueGroup)) {
          existingGlobal.push(f);
        }
      }
    }
    for (const prev of existingGlobal) {
      fadeElement(tc, prev, priority + 1);
    }
  }

  const existing = def.independent ? undefined : list.find((e) => e.defId === def.id);
  const newDuration = extraDuration > 0 ? def.duration + extraDuration : def.duration;

  if (existing) {
    const added = def.stackable ? charges : 0;
    if (def.stackable) existing.charges += charges;
    if (newDuration > existing.duration) existing.duration = newDuration;
    if (newDuration > (existing.baseDuration ?? 0)) existing.baseDuration = newDuration;
    if (extraMeta?.createdByActionId) existing.createdByActionId = extraMeta.createdByActionId;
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
    baseDuration: newDuration,
    periodicTicks: 0,
    stackable: def.stackable,
    decaying: Boolean(def.decaying),
    independent: Boolean(def.independent),
    polarity: def.polarity ?? inferElementPolarity(def),
    expireOn: def.expireOn ?? 'none',
    createdByActionId: extraMeta?.createdByActionId,
    permanent: def.permanent,
    unique: def.unique,
    sealed: Boolean(def.sealed),
    uniqueGroup: def.uniqueGroup,
    castModifiers: def.castModifiers ? { ...def.castModifiers } : undefined,
    statScalings: def.statScalings ? def.statScalings.map((s) => ({ ...s })) : undefined,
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
  const ch: BattleCharacter = {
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
      Momentum: 0,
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
  applyInitialBaseForces(ch, def.baseForces);
  ensureCharStats(state, ch);
  return ch;
}

function resolveNextAction(tc: TurnContext) {
  tc.orderedActions.sort((a, b) => b.priority - a.priority);
  const act = tc.orderedActions.shift();
  if (!act) return;

  const isWorldAction = act.targetId === WORLD_TARGET_ID;
  const caster = tc.state.characters[act.casterId];
  const initialTarget = isWorldAction ? caster : tc.state.characters[act.targetId];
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
  const isWorldAction2 = act.targetId === WORLD_TARGET_ID;

  // Record action projection stat
  const casterStats = ensureCharStats(tc.state, caster);
  if (casterStats) casterStats.actionsProjected += 1;

  // Check caster Denials
  if (!act.denied) {
    const isAllyTarget = isWorldAction2 ? true : effectiveCaster.team === (target?.team ?? effectiveCaster.team);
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

  // Check target alive & target Protections (explicitly self-targeted actions skip own Protections)
  if (!act.denied && !isWorldAction2) {
    if (!target || !target.alive) {
      act.denied = true;
      act.failReason = 'Death';
    } else if (!(effectiveCaster.instanceId === target.instanceId && (act.isSelfTargeted ?? false))) {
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
    if (casterStats) casterStats.actionsFailed += 1;
    if (act.failReason && ALL_DENIALS.includes(act.failReason as Denial)) {
      const denKey = act.failReason as Denial;
      if (casterStats) {
        casterStats.actionsDenied += 1;
        casterStats.actionsFailedByDenial += 1;
        addStatBreakdown(casterStats, 'actionsFailedByDenial', denKey, 1);
      }
      const denSources = (effectiveCaster.denialSources ?? []).filter((s) => s.key === denKey);
      const seenDeniers = new Set<string>();
      for (const src of denSources) {
        if (seenDeniers.has(src.casterId)) continue;
        seenDeniers.add(src.casterId);
        const denierStats = ensureCharStats(tc.state, tc.state.characters[src.casterId]);
        if (denierStats) {
          denierStats.successfulDenials += 1;
          addStatBreakdown(denierStats, 'successfulDenials', src.sourceName, 1);
          addStatInstance(denierStats, 'successfulDenials', src.sourceName, {
            turn: tc.state.turn,
            casterName: effectiveCaster.name,
            targetName: target?.name ?? effectiveCaster.name,
            effective: 1,
            modifiers: { note: `${denKey} blocked [${act.name}]` },
          });
        }
      }
      if (casterStats) {
        addStatInstance(casterStats, 'actionsFailedByDenial', denKey, {
          turn: tc.state.turn,
          casterName: effectiveCaster.name,
          targetName: target?.name ?? effectiveCaster.name,
          effective: 1,
          modifiers: { note: `[${act.name}] denied by ${denKey}` },
        });
      }
      if (target && target.instanceId !== effectiveCaster.instanceId) {
        const tStats = ensureCharStats(tc.state, target);
        if (tStats) {
          tStats.actionsAvoidedByDenial += 1;
          const avoidLabel = denSources[0]?.sourceName ?? denKey;
          addStatBreakdown(tStats, 'actionsAvoidedByDenial', avoidLabel, 1);
          addStatInstance(tStats, 'actionsAvoidedByDenial', avoidLabel, {
            turn: tc.state.turn,
            casterName: effectiveCaster.name,
            targetName: target.name,
            effective: 1,
            modifiers: { note: `[${act.name}] denied by ${denKey}` },
          });
        }
      }
    } else if (act.failReason && ALL_PROTECTIONS.includes(act.failReason as Protection) && target) {
      const protKey = act.failReason as Protection;
      if (casterStats) {
        casterStats.actionsFailedByProtection += 1;
        addStatBreakdown(casterStats, 'actionsFailedByProtection', protKey, 1);
        addStatInstance(casterStats, 'actionsFailedByProtection', protKey, {
          turn: tc.state.turn,
          casterName: effectiveCaster.name,
          targetName: target.name,
          effective: 1,
          modifiers: { note: `[${act.name}] blocked by ${protKey}` },
        });
      }
      const tStats = ensureCharStats(tc.state, target);
      if (tStats) {
        tStats.actionsBlockedByProtection += 1;
        tStats.actionsAvoidedByProtection += 1;
        addStatBreakdown(tStats, 'actionsAvoidedByProtection', protKey, 1);
        addStatInstance(tStats, 'actionsAvoidedByProtection', protKey, {
          turn: tc.state.turn,
          casterName: effectiveCaster.name,
          targetName: target.name,
          effective: 1,
          modifiers: { note: `[${act.name}] blocked by ${protKey}` },
        });
      }
      const protSources = (target.protectionSources ?? []).filter((s) => s.key === protKey);
      const granterIds =
        protSources.length > 0
          ? Array.from(new Set(protSources.map((s) => s.casterId)))
          : [target.instanceId];
      for (const gId of granterIds) {
        const granterStats = ensureCharStats(tc.state, tc.state.characters[gId]);
        if (granterStats) {
          const matchSrc = protSources.find((s) => s.casterId === gId);
          const gLabel = matchSrc?.sourceName ?? protKey;
          granterStats.successfulProtections += 1;
          addStatBreakdown(granterStats, 'successfulProtections', gLabel, 1);
          addStatInstance(granterStats, 'successfulProtections', gLabel, {
            turn: tc.state.turn,
            casterName: effectiveCaster.name,
            targetName: target.name,
            effective: 1,
            modifiers: { note: `${protKey} blocked [${act.name}]` },
          });
        }
      }
      let prevented = 0;
      for (const child of act.effects) {
        if (child.effect.type === 'Damage') {
          const tempChild = { ...child };
          evaluateEffectDefinitionFormula(tc.state, tempChild);
          prevented += computeScaledForceAmount(
            tc.state,
            tempChild.intensity,
            effectiveCaster,
            target,
            tempChild.effect.force,
            tempChild.effect.secondaryForce,
            { ignoreTargetDefense: true }
          );
        }
      }
      if (prevented > 0) {
        recordDamageMitigation(tc, target, effectiveCaster.instanceId, prevented, 'protection', undefined, act, protKey);
      }
    }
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
      generatedByTrigger: act.generatedByTrigger,
    });
  } else {
    if (casterStats) casterStats.actionsResolved += 1;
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
      generatedByTrigger: act.generatedByTrigger,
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

export function getEffectiveForceStat(
  state: Pick<BattleState, 'characters' | 'activeFields'>,
  ch: BattleCharacter,
  statType: 'Power' | 'Bonus' | 'Resistance' | 'Vulnerability',
  forceKey: StatForceKey
): number {
  let val =
    statType === 'Power'
      ? ch.power[forceKey] ?? 0
      : statType === 'Bonus'
      ? ch.bonus[forceKey] ?? 0
      : statType === 'Resistance'
      ? ch.resistance[forceKey] ?? 0
      : ch.vulnerability[forceKey] ?? 0;

  const sources = [...ch.buffs, ...ch.barriers, ...ch.items, ...state.activeFields];
  for (const el of sources) {
    if (!el.statScalings || el.statScalings.length === 0) continue;
    for (const scaling of el.statScalings) {
      if (scaling.statType !== statType) continue;
      if (!expandForce(scaling.force).includes(forceKey)) continue;
      const mult = evaluateExpressionFloat(scaling.multiplierExpr, {
        state: state as BattleState,
        element: el,
        triggerIntensity: 0,
        holder: ch,
        triggerCaster: state.characters[el.casterId] ?? ch,
        triggerTarget: ch,
      });
      val = val * mult;
    }
  }
  return val;
}

export function computeCriticalParams(
  caster: BattleCharacter,
  target?: BattleCharacter,
  state?: Pick<BattleState, 'characters' | 'activeFields'>
): { critChancePct: number; critBonusMultiplier: number } {
  const casterCritPot = state
    ? getEffectiveForceStat(state, caster, 'Bonus', 'Critical')
    : caster.bonus.Critical ?? 0;
  const targetCritRes = target
    ? state
      ? getEffectiveForceStat(state, target, 'Resistance', 'Critical')
      : target.resistance.Critical ?? 0
    : 0;
  const casterCritPow = state
    ? getEffectiveForceStat(state, caster, 'Power', 'Critical')
    : caster.power.Critical ?? 0;
  const targetCritVuln = target
    ? state
      ? getEffectiveForceStat(state, target, 'Vulnerability', 'Critical')
      : target.vulnerability.Critical ?? 0
    : 0;
  const critChancePct = casterCritPot - targetCritRes;
  const netCritPower = casterCritPow + targetCritVuln;
  // Base crit bonus is +50%; +1 Crit Power = +1% crit bonus damage (+100 -> +150% bonus = 2.5x)
  const critBonusMultiplier = netCritPower >= 0 ? 0.5 + netCritPower / 100 : 0.5 * (50 / (50 - netCritPower));
  return { critChancePct, critBonusMultiplier };
}

function maybeApplyCrit(
  tc: TurnContext,
  ev: QueuedEffect,
  caster: BattleCharacter,
  target: BattleCharacter | undefined,
  baseAmount: number
): { amount: number; critTier: number; critMult?: number } {
  if (
    ev.critTier !== undefined ||
    ev.isFadingReversal ||
    ev.effect.canCrit === false ||
    baseAmount <= 0 ||
    ev.effect.operation === 'Invert' ||
    ev.effect.operation === 'Swap'
  ) {
    return { amount: baseAmount, critTier: ev.critTier ?? 0 };
  }
  const { critChancePct, critBonusMultiplier } = computeCriticalParams(caster, target, tc.state);
  if (critChancePct <= 0) {
    return { amount: baseAmount, critTier: 0 };
  }
  const guaranteedTiers = Math.floor(critChancePct / 100);
  const remainderPct = critChancePct % 100;
  const bonusTier = remainderPct > 0 && tc.rng.rangeInt(0, 99) < remainderPct ? 1 : 0;
  const tier = guaranteedTiers + bonusTier;
  if (tier <= 0) {
    return { amount: baseAmount, critTier: 0 };
  }
  const totalMult = Math.max(1, 1 + tier * critBonusMultiplier);
  const critAmount = Math.max(baseAmount, Math.round(baseAmount * totalMult));
  const roundedMult = Math.round(totalMult * 100) / 100;
  ev.critTier = tier;
  ev.intensity = critAmount;
  const cStats = ensureCharStats(tc.state, caster);
  const critInst: StatEffectInstance = {
    turn: tc.state.turn,
    casterName: caster.name,
    targetName: target?.name ?? caster.name,
    projected: baseAmount,
    effective: critAmount,
    force: formatForcePair(ev.effect.force, ev.effect.secondaryForce),
    modifiers: {
      critTier: tier,
      critMult: roundedMult,
      note: tier > 1 ? `OVER-CRIT ×${tier} (×${roundedMult})` : `CRIT (×${roundedMult})`,
    },
  };
  if (cStats) {
    cStats.critsLanded += 1;
    addStatBreakdown(cStats, 'critsLanded', ev.sourceName, 1);
    addStatInstance(cStats, 'critsLanded', ev.sourceName, critInst);
    if (tier > 1) {
      cStats.overCritsLanded += 1;
      addStatBreakdown(cStats, 'overCritsLanded', ev.sourceName, 1);
      addStatInstance(cStats, 'overCritsLanded', ev.sourceName, critInst);
    }
  }
  if (target) {
    const tStats = ensureCharStats(tc.state, target);
    if (tStats) {
      tStats.timesCrit += 1;
      addStatBreakdown(tStats, 'timesCrit', ev.sourceName, 1);
      addStatInstance(tStats, 'timesCrit', ev.sourceName, critInst);
    }
    fireTriggers(tc, {
      event: 'CriticalHitting',
      triggeringEffect: ev,
      casterId: ev.casterId,
      targetId: ev.targetId,
      intensity: tier,
    });
    fireTriggers(tc, {
      event: 'BeingCriticallyHit',
      triggeringEffect: ev,
      casterId: ev.casterId,
      targetId: ev.targetId,
      intensity: tier,
    });
  }
  return { amount: critAmount, critTier: tier, critMult: roundedMult };
}

function critTag(ev: QueuedEffect): string {
  if (!ev.critTier || ev.critTier <= 0) return '';
  return ev.critTier === 1 ? ' [CRIT!]' : ` [OVER-CRIT x${ev.critTier}!]`;
}

function maybeInterruptActiveCast(
  tc: TurnContext,
  target: BattleCharacter,
  reason: string,
  priority: number,
  interrupterCasterId?: string
) {
  if (!target.activeCast) return;
  const nextAct = target.activeCast.actions.find((a) => !a.fired);
  if (!nextAct) return;
  let blocked = false;
  const aimChar = tc.state.characters[target.activeCast.aimId];
  const isAlly = target.instanceId === target.activeCast.aimId || aimChar?.team === target.team;
  if (target.denial.Sabotage > 0 && isAlly) blocked = true;
  else if (target.denial.Fear > 0 && !isAlly) blocked = true;
  else {
    const { denials } = getBlockingTaxonomy(
      nextAct.actionDef.actionClass,
      nextAct.actionDef.actionType,
      nextAct.actionDef.actionStyle
    );
    for (const d of denials) {
      if (target.denial[d] > 0) {
        blocked = true;
        break;
      }
    }
  }
  if (blocked) {
    const interruptedSkill = target.activeCast.skillName;
    const remTime = Math.max(0, target.activeCast.totalCastTime - target.activeCast.elapsed);
    target.activeCast = null;
    target.status.Momentum = 0;
    const intLabel = `${reason} (Interrupt)`;
    const tStats = ensureCharStats(tc.state, target);
    if (tStats) {
      tStats.castsInterrupted += 1;
      tStats.actionsFailedByDenial += 1;
      addStatBreakdown(tStats, 'actionsFailedByDenial', intLabel, 1);
    }
    if (interrupterCasterId) {
      const iStats = ensureCharStats(tc.state, tc.state.characters[interrupterCasterId]);
      if (iStats) {
        iStats.successfulDenials += 1;
        addStatBreakdown(iStats, 'successfulDenials', intLabel, 1);
      }
    }
    if (aimChar && aimChar.instanceId !== target.instanceId) {
      const aStats = ensureCharStats(tc.state, aimChar);
      if (aStats) {
        aStats.actionsAvoidedByDenial += 1;
        addStatBreakdown(aStats, 'actionsAvoidedByDenial', intLabel, 1);
      }
    }
    fadeElementsByLifecycle(tc, target, 'castEnd', priority);
    recordStep(
      tc,
      'cast_interrupt',
      priority,
      target.icon,
      `${target.name}'s cast [${interruptedSkill}] was interrupted (${reason})!`,
      { targetId: target.instanceId, failed: true }
    );
    fireTriggers(tc, {
      event: 'CastInterrupted',
      casterId: target.instanceId,
      targetId: target.instanceId,
      intensity: Math.round(remTime),
    });
  }
}

function computeScaledForceDetailed(
  state: BattleState,
  baseIntensity: number,
  caster: BattleCharacter,
  target: BattleCharacter,
  primary: Force = 'Slashing',
  secondary?: Force,
  opts?: { ignoreTargetDefense?: boolean }
): {
  amount: number;
  forces: StatForceKey[];
  power: number;
  potential: number;
  resistance: number;
  vulnerability: number;
  netMult: number;
} {
  const forces: StatForceKey[] = [expandForce(primary)[0]];
  if (secondary) {
    const sec = expandForce(secondary)[0];
    if (sec && !forces.includes(sec)) forces.push(sec);
  }
  let potential = 0;
  let resistance = 0;
  let power = 0;
  let vulnerability = 0;

  for (const f of forces) {
    potential += getEffectiveForceStat(state, caster, 'Bonus', f);
    power += getEffectiveForceStat(state, caster, 'Power', f);
    if (!opts?.ignoreTargetDefense) {
      resistance += getEffectiveForceStat(state, target, 'Resistance', f);
      vulnerability += getEffectiveForceStat(state, target, 'Vulnerability', f);
    }
  }

  const netBase = Math.max(0, baseIntensity + 0.1 * (potential - resistance));
  const netMult = symmetricalMultiplier(power + vulnerability);
  const amount = Math.max(0, Math.round(netBase * netMult));
  return {
    amount,
    forces,
    power: Math.round(power * 10) / 10,
    potential: Math.round(potential * 10) / 10,
    resistance: Math.round(resistance * 10) / 10,
    vulnerability: Math.round(vulnerability * 10) / 10,
    netMult: Math.round(netMult * 100) / 100,
  };
}

function computeScaledForceAmount(
  state: BattleState,
  baseIntensity: number,
  caster: BattleCharacter,
  target: BattleCharacter,
  primary: Force = 'Slashing',
  secondary?: Force,
  opts?: { ignoreTargetDefense?: boolean }
): number {
  return computeScaledForceDetailed(state, baseIntensity, caster, target, primary, secondary, opts).amount;
}

function resolveNextEffect(tc: TurnContext) {
  tc.eventQueue.sort((a, b) => b.priority - a.priority);
  const ev = tc.eventQueue.shift();
  if (!ev) return;

  tc.eventsProcessed += 1;

  const isWorldTarget = ev.targetId === WORLD_TARGET_ID;
  const caster = tc.state.characters[ev.casterId];
  const target = isWorldTarget ? caster : tc.state.characters[ev.targetId];
  if (!caster || (!isWorldTarget && !target)) return;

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
    if (ev.effect.type === 'Action' && ev.actionInstanceId && !ev.generatedByTrigger) {
      fadeElementsByLifecycle(tc, caster, 'nextActionResolve', ev.priority - 0.5, ev.actionInstanceId);
    }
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

  if (!isWorldTarget && !target.alive && ev.effect.type !== 'LifeState' && ev.effect.type !== 'Variable') {
    return;
  }

  evaluateEffectDefinitionFormula(tc.state, ev);
  const fx = ev.effect;

  // Roll crits for general positive-intensity effects (Damage, BarrierDamage, Heal handle crits post-scaling)
  if (
    fx.type !== 'Damage' &&
    fx.type !== 'BarrierDamage' &&
    fx.type !== 'Heal' &&
    fx.type !== 'Action' &&
    fx.type !== 'LifeState' &&
    fx.type !== 'Variable' &&
    fx.type !== 'Storage' &&
    fx.type !== 'Fading' &&
    fx.type !== 'Minion' &&
    fx.type !== 'CastAction'
  ) {
    const { critTier } = maybeApplyCrit(tc, ev, caster, isWorldTarget ? undefined : target, ev.intensity);
    if (critTier > 0 && fx.classification === 'Modifier' && ev.sourceElementInstanceId) {
      const hostEl = findElementInstanceById(tc.state, ev.sourceElementInstanceId);
      const modEntry = hostEl?.appliedModifiers.find((m) => m.effect.id === fx.id && m.targetId === ev.targetId);
      if (modEntry) modEntry.appliedIntensity = ev.intensity;
    }
  }

  switch (fx.type) {
    case 'Action': {
      if (!ev.generatedByTrigger) {
        fadeElementsByLifecycle(tc, caster, 'nextActionResolve', ev.priority + 0.5, ev.actionInstanceId);
      }
      fireTriggers(tc, { event: 'Acting', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: 0 });
      fireTriggers(tc, { event: 'BeingTargeted', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: 0 });
      const targetDesc = isWorldTarget ? 'World Turn Clock' : ev.casterId === ev.targetId ? 'self' : target.name;
      recordStep(tc, 'action', ev.priority, ev.sourceIcon, `${caster.name} used [${ev.sourceName}] on ${targetDesc}.`, {
        casterId: ev.casterId,
        targetId: ev.targetId,
      });
      break;
    }

    case 'Damage': {
      const dmgForce = fx.force ? resolveForceAtRuntime(fx.force, tc.rng) : undefined;
      const forceLabel = formatForcePair(dmgForce, fx.secondaryForce);
      const rawBaseDmg = ev.intensity;
      const unmitigatedDetail = computeScaledForceDetailed(tc.state, rawBaseDmg, caster, target, dmgForce, fx.secondaryForce, {
        ignoreTargetDefense: true,
      });
      const scaledDetail = computeScaledForceDetailed(tc.state, rawBaseDmg, caster, target, dmgForce, fx.secondaryForce);
      const unmitigatedDmg = unmitigatedDetail.amount;
      const scaledDmg = scaledDetail.amount;
      const { amount: dmg, critTier, critMult } = maybeApplyCrit(tc, ev, caster, target, scaledDmg);
      const cStatsDmg = ensureCharStats(tc.state, caster);
      const projAmt = Math.max(unmitigatedDmg, dmg);
      const defMit = Math.max(0, unmitigatedDmg - scaledDmg);
      const baseMods: StatEffectModifierSummary = {
        forces: scaledDetail.forces,
        power: scaledDetail.power || undefined,
        potential: scaledDetail.potential || undefined,
        resistance: scaledDetail.resistance || undefined,
        vulnerability: scaledDetail.vulnerability || undefined,
        netMult: scaledDetail.netMult !== 1 ? scaledDetail.netMult : undefined,
        critTier: critTier > 0 ? critTier : undefined,
        critMult: critTier > 0 ? critMult : undefined,
        defenseMitigated: defMit > 0 ? defMit : undefined,
      };
      if (cStatsDmg) {
        cStatsDmg.damageProjected += projAmt;
        addStatBreakdown(cStatsDmg, 'damageProjected', ev.sourceName, projAmt);
        addStatInstance(cStatsDmg, 'damageProjected', ev.sourceName, {
          turn: tc.state.turn,
          casterName: caster.name,
          targetName: target.name,
          projected: rawBaseDmg,
          effective: projAmt,
          force: forceLabel,
          modifiers: baseMods,
        });
      }
      if (defMit > 0) {
        const defLabel = describeDefenseMitigationSource(tc.state, target, dmgForce, fx.secondaryForce);
        recordDamageMitigation(tc, target, ev.casterId, defMit, 'defense', ev, undefined, defLabel, {
          projected: unmitigatedDmg,
          force: forceLabel,
          modifiers: baseMods,
        });
      }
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
          critTier: ev.critTier ?? 0,
          triggerChain: ev.triggerChain,
        });
        recordStep(
          tc,
          'effect',
          ev.priority,
          ev.sourceIcon,
          `[${ev.sourceName}] struck ${target.name}'s ${topBarrier.name} for ${dmg} (${fx.secondaryForce ? `${fx.force}+${fx.secondaryForce}` : fx.force}) damage.${critTag(ev)}`,
          { casterId: ev.casterId, targetId: ev.targetId }
        );
      } else {
        const preTriggerDmg = ev.intensity;
        fireTriggers(tc, { event: 'DealingLifeDamage', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
        fireTriggers(tc, { event: 'TakingLifeDamage', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
        if (ev.failed) {
          recordDamageMitigation(tc, target, ev.casterId, preTriggerDmg, 'effects', ev, undefined, undefined, {
            projected: projAmt,
            force: forceLabel,
            modifiers: { ...baseMods, effectMitigated: preTriggerDmg, note: ev.failReason ?? 'Countered' },
          });
          recordStep(tc, 'effect', ev.priority, ev.sourceIcon, `[${ev.sourceName}] was canceled (${ev.failReason ?? 'Countered'}).`, {
            casterId: ev.casterId,
            targetId: ev.targetId,
            failed: true,
          });
          break;
        }
        if (ev.effect.type !== 'Damage' && !ev.transformed) {
          recordDamageMitigation(tc, target, ev.casterId, preTriggerDmg, 'effects', ev, undefined, undefined, {
            projected: projAmt,
            force: forceLabel,
            modifiers: { ...baseMods, effectMitigated: preTriggerDmg, note: 'Transformed' },
          });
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
        const effMit = Math.max(0, preTriggerDmg - finalDmg);
        if (effMit > 0) {
          recordDamageMitigation(tc, activeTarget, ev.casterId, effMit, 'effects', ev, undefined, undefined, {
            projected: projAmt,
            force: forceLabel,
            modifiers: { ...baseMods, effectMitigated: effMit },
          });
        }
        const finalMods: StatEffectModifierSummary = {
          ...baseMods,
          effectMitigated: effMit > 0 ? effMit : undefined,
        };
        const hpBefore = activeTarget.status.Current_Life;
        activeTarget.status.Current_Life -= finalDmg;
        if (activeTarget.status.Current_Life <= activeTarget.status.Minimum_Life) {
          const overkill = Math.max(0, activeTarget.status.Minimum_Life - activeTarget.status.Current_Life);
          const effectiveLifeDmg = Math.max(0, hpBefore - activeTarget.status.Minimum_Life);
          activeTarget.status.Current_Life = activeTarget.status.Minimum_Life;
          const dmgInst: StatEffectInstance = {
            turn: tc.state.turn,
            casterName: caster.name,
            targetName: activeTarget.name,
            projected: projAmt,
            effective: effectiveLifeDmg,
            force: forceLabel,
            modifiers: finalMods,
          };
          if (cStatsDmg) {
            cStatsDmg.damageDealt += effectiveLifeDmg;
            cStatsDmg.overkillDamage += overkill;
            addStatBreakdown(cStatsDmg, 'damageDealt', ev.sourceName, effectiveLifeDmg);
            addStatBreakdown(cStatsDmg, 'lifeDamageDealt', ev.sourceName, effectiveLifeDmg);
            addStatBreakdown(cStatsDmg, 'overkillDamage', ev.sourceName, overkill);
            addStatInstance(cStatsDmg, 'damageDealt', ev.sourceName, dmgInst);
            addStatInstance(cStatsDmg, 'lifeDamageDealt', ev.sourceName, dmgInst);
            if (overkill > 0) {
              addStatInstance(cStatsDmg, 'overkillDamage', ev.sourceName, { ...dmgInst, effective: overkill, modifiers: { ...finalMods, note: 'Overkill' } });
            }
          }
          const tStatsDmg = ensureCharStats(tc.state, activeTarget);
          if (tStatsDmg) {
            tStatsDmg.damageTaken += effectiveLifeDmg;
            addStatBreakdown(tStatsDmg, 'damageTaken', ev.sourceName, effectiveLifeDmg);
            addStatInstance(tStatsDmg, 'damageTaken', ev.sourceName, dmgInst);
          }
          enqueueDeathIfLethal(tc, activeTarget, ev.casterId, ev.sourceName, ev.sourceIcon, ev.priority);
        } else {
          const dmgInst: StatEffectInstance = {
            turn: tc.state.turn,
            casterName: caster.name,
            targetName: activeTarget.name,
            projected: projAmt,
            effective: finalDmg,
            force: forceLabel,
            modifiers: finalMods,
          };
          if (cStatsDmg) {
            cStatsDmg.damageDealt += finalDmg;
            addStatBreakdown(cStatsDmg, 'damageDealt', ev.sourceName, finalDmg);
            addStatBreakdown(cStatsDmg, 'lifeDamageDealt', ev.sourceName, finalDmg);
            addStatInstance(cStatsDmg, 'damageDealt', ev.sourceName, dmgInst);
            addStatInstance(cStatsDmg, 'lifeDamageDealt', ev.sourceName, dmgInst);
          }
          const tStatsDmg = ensureCharStats(tc.state, activeTarget);
          if (tStatsDmg) {
            tStatsDmg.damageTaken += finalDmg;
            addStatBreakdown(tStatsDmg, 'damageTaken', ev.sourceName, finalDmg);
            addStatInstance(tStatsDmg, 'damageTaken', ev.sourceName, dmgInst);
          }
        }
        recordStep(
          tc,
          'effect',
          ev.priority,
          ev.sourceIcon,
          `[${ev.sourceName}] dealt ${finalDmg} (${fx.secondaryForce ? `${fx.force}+${fx.secondaryForce}` : fx.force}) damage to ${activeTarget.name}.${critTag(ev)}`,
          { casterId: ev.casterId, targetId: activeTarget.instanceId }
        );
      }
      break;
    }

    case 'BarrierDamage': {
      const { critTier: bCritTier, critMult: bCritMult } = maybeApplyCrit(tc, ev, caster, target, ev.intensity);
      if (target.barriers.length === 0) break;
      const barrier = target.barriers[target.barriers.length - 1];
      const bForceLabel = formatForcePair(fx.force, fx.secondaryForce);
      const bMods: StatEffectModifierSummary = {
        critTier: bCritTier > 0 ? bCritTier : undefined,
        critMult: bCritTier > 0 ? bCritMult : undefined,
        note: `Barrier: ${barrier.name}`,
      };
      const cStatsBar = ensureCharStats(tc.state, caster);
      const tStatsBar = ensureCharStats(tc.state, target);
      if (barrier.charges > ev.intensity) {
        barrier.charges -= ev.intensity;
        const barInst: StatEffectInstance = {
          turn: tc.state.turn,
          casterName: caster.name,
          targetName: target.name,
          projected: ev.intensity,
          effective: ev.intensity,
          force: bForceLabel,
          modifiers: { ...bMods, barrierAbsorbed: ev.intensity },
        };
        if (cStatsBar) {
          cStatsBar.barrierDamageDealt += ev.intensity;
          addStatBreakdown(cStatsBar, 'damageDealt', ev.sourceName, ev.intensity);
          addStatBreakdown(cStatsBar, 'barrierDamageDealt', ev.sourceName, ev.intensity);
          addStatInstance(cStatsBar, 'damageDealt', ev.sourceName, barInst);
          addStatInstance(cStatsBar, 'barrierDamageDealt', ev.sourceName, barInst);
        }
        if (tStatsBar) {
          tStatsBar.barrierAbsorbed += ev.intensity;
          addStatBreakdown(tStatsBar, 'barrierAbsorbed', barrier.name, ev.intensity);
          addStatInstance(tStatsBar, 'barrierAbsorbed', barrier.name, barInst);
        }
        recordDamageMitigation(tc, target, ev.casterId, ev.intensity, 'barrier', ev, undefined, barrier.name, barInst);
        fireTriggers(tc, { event: 'DealingBarrierDamage', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
        fireTriggers(tc, { event: 'TakingBarrierDamage', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
        recordStep(tc, 'effect', ev.priority, barrier.icon, `${barrier.name} on ${target.name} absorbed ${ev.intensity} damage (${barrier.charges} left).${critTag(ev)}`, {
          casterId: ev.casterId,
          targetId: ev.targetId,
        });
      } else {
        const overflow = ev.intensity - barrier.charges;
        const absorbed = barrier.charges;
        const barInst: StatEffectInstance = {
          turn: tc.state.turn,
          casterName: caster.name,
          targetName: target.name,
          projected: ev.intensity,
          effective: absorbed,
          force: bForceLabel,
          modifiers: { ...bMods, barrierAbsorbed: absorbed, note: `Shattered ${barrier.name}` },
        };
        if (cStatsBar) {
          cStatsBar.barrierDamageDealt += absorbed;
          addStatBreakdown(cStatsBar, 'damageDealt', ev.sourceName, absorbed);
          addStatBreakdown(cStatsBar, 'barrierDamageDealt', ev.sourceName, absorbed);
          addStatInstance(cStatsBar, 'damageDealt', ev.sourceName, barInst);
          addStatInstance(cStatsBar, 'barrierDamageDealt', ev.sourceName, barInst);
        }
        if (tStatsBar) {
          tStatsBar.barrierAbsorbed += absorbed;
          tStatsBar.barrierBroken += 1;
          addStatBreakdown(tStatsBar, 'barrierAbsorbed', barrier.name, absorbed);
          addStatInstance(tStatsBar, 'barrierAbsorbed', barrier.name, barInst);
        }
        recordDamageMitigation(tc, target, ev.casterId, absorbed, 'barrier', ev, undefined, barrier.name, barInst);
        // Fire barrier-break triggers BEFORE fading the barrier so its own TakingBarrierBreaking trigger fires
        fireTriggers(tc, { event: 'BreakingBarrier', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: absorbed });
        fireTriggers(tc, { event: 'TakingBarrierBreaking', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: absorbed });
        fadeElement(tc, barrier, ev.priority + 2);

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
            critTier: ev.critTier ?? 0,
            triggerChain: ev.triggerChain,
          };
          // Apply overflow directly as life damage if no more barriers
          if (target.barriers.length > 0) {
            tc.eventQueue.push(overflowEv);
          } else {
            const preOv = overflowEv.intensity;
            fireTriggers(tc, { event: 'DealingLifeDamage', triggeringEffect: overflowEv, casterId: ev.casterId, targetId: ev.targetId, intensity: overflow });
            fireTriggers(tc, { event: 'TakingLifeDamage', triggeringEffect: overflowEv, casterId: ev.casterId, targetId: ev.targetId, intensity: overflow });
            const ovEffMit = Math.max(0, preOv - Math.max(0, overflowEv.intensity));
            if (ovEffMit > 0) {
              recordDamageMitigation(tc, target, ev.casterId, ovEffMit, 'effects', overflowEv);
            }
            const ovDmg = Math.max(0, overflowEv.intensity);
            target.status.Current_Life -= ovDmg;
            const ovInst: StatEffectInstance = {
              turn: tc.state.turn,
              casterName: caster.name,
              targetName: target.name,
              projected: overflow,
              effective: ovDmg,
              force: bForceLabel,
              modifiers: {
                critTier: bCritTier > 0 ? bCritTier : undefined,
                critMult: bCritTier > 0 ? bCritMult : undefined,
                effectMitigated: ovEffMit > 0 ? ovEffMit : undefined,
                note: `Overflow after ${barrier.name}`,
              },
            };
            if (cStatsBar) {
              cStatsBar.damageDealt += ovDmg;
              addStatBreakdown(cStatsBar, 'damageDealt', ev.sourceName, ovDmg);
              addStatBreakdown(cStatsBar, 'lifeDamageDealt', ev.sourceName, ovDmg);
              addStatInstance(cStatsBar, 'damageDealt', ev.sourceName, ovInst);
              addStatInstance(cStatsBar, 'lifeDamageDealt', ev.sourceName, ovInst);
            }
            if (tStatsBar) {
              tStatsBar.damageTaken += ovDmg;
              addStatBreakdown(tStatsBar, 'damageTaken', ev.sourceName, ovDmg);
              addStatInstance(tStatsBar, 'damageTaken', ev.sourceName, ovInst);
            }
            enqueueDeathIfLethal(tc, target, ev.casterId, ev.sourceName, ev.sourceIcon, ev.priority);
            recordStep(tc, 'effect', ev.priority, ev.sourceIcon, `${barrier.name} shattered! ${ovDmg} overflow damage hit ${target.name}.${critTag(ev)}`, {
              casterId: ev.casterId,
              targetId: ev.targetId,
            });
          }
        } else {
          recordStep(tc, 'effect', ev.priority, barrier.icon, `${caster.name} broke ${target.name}'s ${barrier.name}!${critTag(ev)}`, {
            casterId: ev.casterId,
            targetId: ev.targetId,
          });
        }
      }
      break;
    }

    case 'Heal': {
      const healForce = fx.force ? resolveForceAtRuntime(fx.force, tc.rng) : undefined;
      const healForceLabel = formatForcePair(healForce, fx.secondaryForce);
      const healDetail = computeScaledForceDetailed(tc.state, ev.intensity, caster, target, healForce, fx.secondaryForce);
      const { amount: healAmt, critTier: hCritTier, critMult: hCritMult } = maybeApplyCrit(tc, ev, caster, target, healDetail.amount);
      const healMods: StatEffectModifierSummary = {
        forces: healDetail.forces,
        power: healDetail.power || undefined,
        potential: healDetail.potential || undefined,
        resistance: healDetail.resistance || undefined,
        vulnerability: healDetail.vulnerability || undefined,
        netMult: healDetail.netMult !== 1 ? healDetail.netMult : undefined,
        critTier: hCritTier > 0 ? hCritTier : undefined,
        critMult: hCritTier > 0 ? hCritMult : undefined,
      };
      ev.intensity = healAmt;
      const cStatsHeal = ensureCharStats(tc.state, caster);
      if (cStatsHeal) {
        cStatsHeal.healingProjected += Math.max(0, ev.intensity);
        addStatBreakdown(cStatsHeal, 'healingProjected', ev.sourceName, Math.max(0, ev.intensity));
        addStatInstance(cStatsHeal, 'healingProjected', ev.sourceName, {
          turn: tc.state.turn,
          casterName: caster.name,
          targetName: target.name,
          projected: healDetail.amount,
          effective: Math.max(0, ev.intensity),
          force: healForceLabel,
          modifiers: healMods,
        });
      }
      const missingBefore = Math.max(0, target.status.Maximum_Life - target.status.Current_Life);
      const overheal = Math.max(0, ev.intensity - missingBefore);
      fireTriggers(tc, {
        event: 'Healing',
        triggeringEffect: ev,
        casterId: ev.casterId,
        targetId: ev.targetId,
        intensity: ev.intensity,
        overheal,
      });
      fireTriggers(tc, {
        event: 'BeingHealed',
        triggeringEffect: ev,
        casterId: ev.casterId,
        targetId: ev.targetId,
        intensity: ev.intensity,
        overheal,
      });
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
      const finalOverheal = Math.max(0, before + finalHeal - activeTarget.status.Maximum_Life);
      const healInst: StatEffectInstance = {
        turn: tc.state.turn,
        casterName: caster.name,
        targetName: activeTarget.name,
        projected: finalHeal,
        effective: gained,
        force: healForceLabel,
        modifiers: healMods,
      };
      if (cStatsHeal) {
        cStatsHeal.healingEffective += gained;
        cStatsHeal.overhealing += finalOverheal;
        addStatBreakdown(cStatsHeal, 'healingEffective', ev.sourceName, gained);
        addStatBreakdown(cStatsHeal, 'overhealing', ev.sourceName, finalOverheal);
        if (gained > 0) addStatInstance(cStatsHeal, 'healingEffective', ev.sourceName, healInst);
        if (finalOverheal > 0) {
          addStatInstance(cStatsHeal, 'overhealing', ev.sourceName, { ...healInst, effective: finalOverheal, modifiers: { ...healMods, note: 'Overheal' } });
        }
      }
      const tStatsHeal = ensureCharStats(tc.state, activeTarget);
      if (tStatsHeal) {
        tStatsHeal.healingReceived += gained;
        addStatBreakdown(tStatsHeal, 'healingReceived', ev.sourceName, gained);
        if (gained > 0) addStatInstance(tStatsHeal, 'healingReceived', ev.sourceName, healInst);
      }
      if (finalOverheal > 0) {
        fireTriggers(tc, {
          event: 'BeingOverhealed',
          triggeringEffect: ev,
          casterId: ev.casterId,
          targetId: activeTarget.instanceId,
          intensity: finalOverheal,
          overheal: finalOverheal,
        });
      }
      recordStep(
        tc,
        'effect',
        ev.priority,
        ev.sourceIcon,
        `[${ev.sourceName}] healed ${activeTarget.name} for ${gained} (${finalHeal} raw) HP.${critTag(ev)}`,
        { casterId: ev.casterId, targetId: activeTarget.instanceId }
      );
      break;
    }

    case 'Bonus':
    case 'Power':
    case 'Resistance':
    case 'Vulnerability': {
      const op = fx.operation ?? 'Add';
      const force = resolveForceAtRuntime(fx.force ?? 'Slashing', tc.rng);
      const mapKey = fx.type.toLowerCase() as 'bonus' | 'power' | 'resistance' | 'vulnerability';
      const labelType = fx.type === 'Bonus' ? 'Potential' : fx.type;
      const reverseKey =
        fx.type === 'Power'
          ? 'vulnerability'
          : fx.type === 'Vulnerability'
          ? 'power'
          : fx.type === 'Resistance'
          ? 'bonus'
          : 'resistance';

      let effectiveIntensity = ev.intensity;
      let persistentTag = '';
      if (fx.persistent && !ev.isFadingReversal && target.kind === 'Hero' && (op === 'Add' || op === 'Remove')) {
        const capRes = checkAndConsumePersistentCap(tc, target, fx, Math.abs(ev.intensity), caster);
        if (capRes.allowedAbs <= 0) {
          recordStep(
            tc,
            'effect',
            ev.priority,
            ev.sourceIcon,
            `[${ev.sourceName}] persistent ${labelType} cap reached on ${target.name} (${capRes.usedAfter}/${capRes.cap}).`,
            { casterId: ev.casterId, targetId: ev.targetId, failed: true }
          );
          break;
        }
        effectiveIntensity = ev.intensity >= 0 ? capRes.allowedAbs : -capRes.allowedAbs;
        persistentTag =
          capRes.cap !== undefined
            ? ` [Persistent ${capRes.usedAfter}/${capRes.cap}]`
            : ' [Persistent]';
      }

      const beforeForceVal = target[mapKey][expandForce(force)[0]];
      const netApplied = applyForceStatOperation(
        target[mapKey],
        caster[mapKey],
        target[reverseKey],
        force,
        fx.secondaryForce,
        op,
        effectiveIntensity
      );
      const afterForceVal = target[mapKey][expandForce(force)[0]];

      if (fx.persistent && !ev.isFadingReversal && target.kind === 'Hero' && (op === 'Add' || op === 'Remove')) {
        const pDelta = ensureCharPersistentDelta(tc.state, target.instanceId);
        pDelta[mapKey] = { ...(pDelta[mapKey] ?? {}) };
        const signed = op === 'Remove' ? -effectiveIntensity : effectiveIntensity;
        for (const fk of expandForce(force)) {
          pDelta[mapKey]![fk] = (pDelta[mapKey]![fk] ?? 0) + signed;
        }
      }

      if (!ev.isFadingReversal) {
        const cStatsF = ensureCharStats(tc.state, caster);
        if (cStatsF) {
          cStatsF.forceModsDone += 1;
          const signedForceDelta =
            op === 'Add'
              ? effectiveIntensity
              : op === 'Remove'
              ? -effectiveIntensity
              : op === 'Steal'
              ? -Math.abs(netApplied)
              : op === 'GiveAway'
              ? Math.abs(netApplied)
              : afterForceVal - beforeForceVal;
          const fSrcLabel = `${ev.sourceName} (${force} ${labelType})`;
          if (signedForceDelta > 0) {
            cStatsF.forceModsPosCount += 1;
            cStatsF.forceModsPosTotal += signedForceDelta;
            addStatBreakdown(cStatsF, 'forceModsPos', fSrcLabel, signedForceDelta);
            addStatInstance(cStatsF, 'forceModsPos', fSrcLabel, {
              turn: tc.state.turn,
              casterName: caster.name,
              targetName: target.name,
              effective: signedForceDelta,
              force,
              modifiers: { note: `${op} ${force} ${labelType}` },
            });
          } else if (signedForceDelta < 0) {
            cStatsF.forceModsNegCount += 1;
            cStatsF.forceModsNegTotal += Math.abs(signedForceDelta);
            addStatBreakdown(cStatsF, 'forceModsNeg', fSrcLabel, Math.abs(signedForceDelta));
            addStatInstance(cStatsF, 'forceModsNeg', fSrcLabel, {
              turn: tc.state.turn,
              casterName: caster.name,
              targetName: target.name,
              effective: Math.abs(signedForceDelta),
              force,
              modifiers: { note: `${op} ${force} ${labelType}` },
            });
          }
        }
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
        fireTriggers(tc, { event: activeEvt, triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: effectiveIntensity });
        fireTriggers(tc, { event: passiveEvt, triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: effectiveIntensity });
      }
      recordStep(
        tc,
        'effect',
        ev.priority,
        ev.sourceIcon,
        `[${ev.sourceName}] ${op === 'Remove' ? 'lowered' : 'modified'} ${target.name}'s ${force} ${labelType} (${op} ${effectiveIntensity}).${persistentTag}${critTag(ev)}`,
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
      if (!ev.isFadingReversal && (op === 'Add' || op === 'Replace')) {
        const denLabel = formatControlSourceLabel(ev.sourceName, d1);
        const remTurns =
          fx.classification === 'Modifier' && ev.sourceElementInstanceId ? -1 : Math.max(1, ev.intensity);
        registerControlSource(target, 'denial', d1, ev.casterId, ev.sourceName, remTurns, ev.sourceElementInstanceId);
        const cStatsD = ensureCharStats(tc.state, caster);
        const tStatsD = ensureCharStats(tc.state, target);
        if (cStatsD) {
          cStatsD.denialsApplied += 1;
          addStatBreakdown(cStatsD, 'denialsApplied', denLabel, 1);
          addStatInstance(cStatsD, 'denialsApplied', denLabel, {
            turn: tc.state.turn,
            casterName: caster.name,
            targetName: target.name,
            effective: 1,
            modifiers: { note: remTurns < 0 ? `${d1} (while active)` : `${d1} (${remTurns}t)` },
          });
        }
        if (tStatsD) {
          tStatsD.denialsTaken += 1;
          addStatBreakdown(tStatsD, 'denialsTaken', denLabel, 1);
          addStatInstance(tStatsD, 'denialsTaken', denLabel, {
            turn: tc.state.turn,
            casterName: caster.name,
            targetName: target.name,
            effective: 1,
            modifiers: { note: remTurns < 0 ? `${d1} (while active)` : `${d1} (${remTurns}t)` },
          });
        }
      } else if (op === 'Remove') {
        removeControlSourcesByKey(target, 'denial', d1);
      }
      recordStep(
        tc,
        'effect',
        ev.priority,
        ev.sourceIcon,
        `[${ev.sourceName}] ${DENIAL_META[d1]?.verbPast ?? d1.toLowerCase()} ${target.name} (${d1}, ${ev.intensity}t).${critTag(ev)}`,
        { casterId: ev.casterId, targetId: ev.targetId }
      );
      if (op === 'Add' || op === 'Replace') {
        maybeInterruptActiveCast(tc, target, d1, ev.priority + 1, ev.casterId);
      }
      break;
    }

    case 'Protection': {
      const op = fx.operation ?? 'Add';
      const p1 = fx.protection ?? 'Dodge';
      const p2 = fx.secondaryProtection ?? p1;
      fireTriggers(tc, { event: 'Protecting', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
      fireTriggers(tc, { event: 'BeingProtected', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
      applyEnumCounterOp(target.protection, caster.protection, target.denial as unknown as Record<Protection, number>, p1, p2, op, ev.intensity);
      if (!ev.isFadingReversal && (op === 'Add' || op === 'Replace')) {
        const protLabel = formatControlSourceLabel(ev.sourceName, p1);
        const remTurns =
          fx.classification === 'Modifier' && ev.sourceElementInstanceId ? -1 : Math.max(1, ev.intensity);
        registerControlSource(target, 'protection', p1, ev.casterId, ev.sourceName, remTurns, ev.sourceElementInstanceId);
        const cStatsP = ensureCharStats(tc.state, caster);
        const tStatsP = ensureCharStats(tc.state, target);
        if (cStatsP) {
          cStatsP.protectionsGranted += 1;
          addStatBreakdown(cStatsP, 'protectionsGranted', protLabel, 1);
          addStatInstance(cStatsP, 'protectionsGranted', protLabel, {
            turn: tc.state.turn,
            casterName: caster.name,
            targetName: target.name,
            effective: 1,
            modifiers: { note: remTurns < 0 ? `${p1} (while active)` : `${p1} (${remTurns}t)` },
          });
        }
        if (tStatsP) {
          tStatsP.protectionsTaken += 1;
          addStatBreakdown(tStatsP, 'protectionsTaken', protLabel, 1);
          addStatInstance(tStatsP, 'protectionsTaken', protLabel, {
            turn: tc.state.turn,
            casterName: caster.name,
            targetName: target.name,
            effective: 1,
            modifiers: { note: remTurns < 0 ? `${p1} (while active)` : `${p1} (${remTurns}t)` },
          });
        }
      } else if (op === 'Remove') {
        removeControlSourcesByKey(target, 'protection', p1);
      }
      recordStep(
        tc,
        'effect',
        ev.priority,
        ev.sourceIcon,
        `[${ev.sourceName}] granted ${p1} (${ev.intensity}t) to ${target.name}.${critTag(ev)}`,
        { casterId: ev.casterId, targetId: ev.targetId }
      );
      break;
    }

    case 'Status': {
      const op = fx.operation ?? 'Add';
      const s1 = fx.statusKey ?? 'Maximum_Life';
      const s2 = fx.secondaryStatusKey ?? s1;
      if (isWorldTarget) {
        applyWorldStatusOp(tc.state, caster, s1, op, ev.intensity);
        if (!ev.isFadingReversal) {
          fireTriggers(tc, { event: 'Statusing', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: ev.intensity });
        }
        recordStep(
          tc,
          'effect',
          ev.priority,
          ev.sourceIcon,
          `[${ev.sourceName}] shifted World Turn Clock ${s1.replace('_', ' ')} (${op} ${ev.intensity}).${critTag(ev)}`,
          { casterId: ev.casterId, targetId: ev.targetId }
        );
      } else {
        if (fx.force && !ev.isFadingReversal) {
          const statusForce = resolveForceAtRuntime(fx.force, tc.rng);
          const scaledStatus = computeScaledForceAmount(tc.state, ev.intensity, caster, target, statusForce, fx.secondaryForce);
          const { amount: statusAmt } = maybeApplyCrit(tc, ev, caster, target, scaledStatus);
          ev.intensity = statusAmt;
        }
        let cappedOutStatus = false;
        if (
          fx.persistent &&
          !ev.isFadingReversal &&
          target.kind === 'Hero' &&
          (op === 'Add' || op === 'Remove') &&
          s1 !== 'Momentum'
        ) {
          const capRes = checkAndConsumePersistentCap(tc, target, fx, Math.abs(ev.intensity), caster);
          if (capRes.allowedAbs <= 0) {
            cappedOutStatus = true;
            recordStep(
              tc,
              'effect',
              ev.priority,
              ev.sourceIcon,
              `[${ev.sourceName}] persistent ${s1.replace('_', ' ')} cap reached on ${target.name} (${capRes.usedAfter}/${capRes.cap}).`,
              { casterId: ev.casterId, targetId: ev.targetId, failed: true }
            );
          } else {
            ev.intensity = ev.intensity >= 0 ? capRes.allowedAbs : -capRes.allowedAbs;
            const signedDelta = op === 'Remove' ? -ev.intensity : ev.intensity;
            const pDelta = ensureCharPersistentDelta(tc.state, target.instanceId);
            pDelta.stats = { ...(pDelta.stats ?? {}), [s1]: (pDelta.stats?.[s1] ?? 0) + signedDelta };
          }
        }
        if (cappedOutStatus) break;
        const beforeStatusVal = target.status[s1];
        const res = applyStatusOp(target, caster, s1, s2, op, ev.intensity, {
          preserveMomentumDuringCast: Boolean(ev.fromActiveCast && ev.casterId === ev.targetId),
        });
        const afterStatusVal = target.status[s1];
        const reportedIntensity = op === 'Steal' ? res.stolenAmt : ev.intensity;
        if (!ev.isFadingReversal) {
          const cStatsS = ensureCharStats(tc.state, caster);
          const tStatsS = ensureCharStats(tc.state, target);
          if (cStatsS) {
            cStatsS.statusChangesDone += 1;
            const signedStatusDelta =
              op === 'Add'
                ? ev.intensity
                : op === 'Remove'
                ? -ev.intensity
                : op === 'Steal'
                ? -res.stolenAmt
                : op === 'GiveAway'
                ? ev.intensity
                : afterStatusVal - beforeStatusVal;
            const sSrcLabel = `${ev.sourceName} (${s1.replace('_', ' ')})`;
            if (signedStatusDelta > 0) {
              cStatsS.statusModsPosCount += 1;
              cStatsS.statusModsPosTotal += signedStatusDelta;
              addStatBreakdown(cStatsS, 'statusModsPos', sSrcLabel, signedStatusDelta);
              addStatInstance(cStatsS, 'statusModsPos', sSrcLabel, {
                turn: tc.state.turn,
                casterName: caster.name,
                targetName: target.name,
                projected: ev.intensity,
                effective: signedStatusDelta,
                force: fx.force,
                modifiers: { note: `${op} ${s1.replace(/_/g, ' ')}` },
              });
            } else if (signedStatusDelta < 0) {
              cStatsS.statusModsNegCount += 1;
              cStatsS.statusModsNegTotal += Math.abs(signedStatusDelta);
              addStatBreakdown(cStatsS, 'statusModsNeg', sSrcLabel, Math.abs(signedStatusDelta));
              addStatInstance(cStatsS, 'statusModsNeg', sSrcLabel, {
                turn: tc.state.turn,
                casterName: caster.name,
                targetName: target.name,
                projected: ev.intensity,
                effective: Math.abs(signedStatusDelta),
                force: fx.force,
                modifiers: { note: `${op} ${s1.replace(/_/g, ' ')}` },
              });
            }
          }
          if (tStatsS) tStatsS.statusChangesTaken += 1;
          if (op === 'Steal' && s1 === 'Current_Life' && res.stolenAmt > 0) {
            const drainInst: StatEffectInstance = {
              turn: tc.state.turn,
              casterName: caster.name,
              targetName: target.name,
              projected: ev.intensity,
              effective: res.stolenAmt,
              force: fx.force,
              modifiers: { note: res.casterOverheal > 0 ? `Life Drain (+${res.casterOverheal} overheal)` : 'Life Drain' },
            };
            if (cStatsS) {
              cStatsS.lifeDrained += res.stolenAmt;
              addStatBreakdown(cStatsS, 'lifeDrained', ev.sourceName, res.stolenAmt);
              addStatInstance(cStatsS, 'lifeDrained', ev.sourceName, drainInst);
            }
            if (tStatsS) {
              tStatsS.lifeDrainedFrom += res.stolenAmt;
              addStatBreakdown(tStatsS, 'lifeDrainedFrom', ev.sourceName, res.stolenAmt);
              addStatInstance(tStatsS, 'lifeDrainedFrom', ev.sourceName, drainInst);
            }
          }
        }

        if (!ev.isFadingReversal) {
          fireTriggers(tc, {
            event: 'Statusing',
            triggeringEffect: ev,
            casterId: ev.casterId,
            targetId: ev.targetId,
            intensity: reportedIntensity,
            overheal: res.casterOverheal,
          });
        }
        fireTriggers(tc, {
          event: 'BeingStatused',
          triggeringEffect: ev,
          casterId: ev.casterId,
          targetId: ev.targetId,
          intensity: reportedIntensity,
          overheal: res.targetOverheal,
          isFadingReversal: ev.isFadingReversal,
        });
        if (!ev.isFadingReversal && res.targetOverheal > 0) {
          fireTriggers(tc, {
            event: 'BeingOverhealed',
            triggeringEffect: ev,
            casterId: ev.casterId,
            targetId: ev.targetId,
            intensity: res.targetOverheal,
            overheal: res.targetOverheal,
          });
        }
        if (!ev.isFadingReversal && res.casterOverheal > 0) {
          fireTriggers(tc, {
            event: 'BeingOverhealed',
            triggeringEffect: ev,
            casterId: ev.casterId,
            targetId: ev.casterId,
            intensity: res.casterOverheal,
            overheal: res.casterOverheal,
          });
        }
        enqueueDeathIfLethal(tc, target, ev.casterId, ev.sourceName, ev.sourceIcon, ev.priority);
        enqueueDeathIfLethal(tc, caster, ev.casterId, ev.sourceName, ev.sourceIcon, ev.priority);
        const msg =
          op === 'Steal' && s1 === 'Current_Life'
            ? `[${ev.sourceName}] drained ${res.stolenAmt}${fx.force ? ` (${fx.force})` : ''} Current Life from ${target.name} to ${caster.name}.${critTag(ev)}`
            : `[${ev.sourceName}] ${op === 'Remove' ? 'reduced' : 'modified'} ${target.name}'s ${s1.replace('_', ' ')} (${op} ${reportedIntensity}).${critTag(ev)}`;
        recordStep(tc, 'effect', ev.priority, ev.sourceIcon, msg, { casterId: ev.casterId, targetId: ev.targetId });
      }
      break;
    }

    case 'Buff':
    case 'Barrier':
    case 'Item':
    case 'Field': {
      const category = fx.type as ElementCategory;
      const op = fx.operation ?? 'Add';
      const excludeSealed = op === 'Remove' || op === 'Steal' || op === 'GiveAway';
      const resolvedDefId = resolveDynamicElementDefId(
        tc.state,
        tc.rng,
        tc.db,
        fx.elementSelector,
        fx.entityId,
        category,
        caster,
        target,
        ev.decision ?? ev.triggerContextSnapshot?.decision,
        excludeSealed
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
        if ((category === 'Buff' || category === 'Barrier') && fx.force && !ev.isFadingReversal) {
          ev.intensity = Math.max(
            1,
            computeScaledForceAmount(tc.state, ev.intensity, caster, target, fx.force, fx.secondaryForce)
          );
        }
        const addAmt = Math.max(1, ev.intensity);
        addElementToTarget(tc, def, caster, target, addAmt, fx.durationInTurns ?? 0, ev.priority, {
          createdByActionId: ev.actionInstanceId,
        });
        const cStatsEl = ensureCharStats(tc.state, caster);
        const tStatsEl = ensureCharStats(tc.state, target);
        if (cStatsEl) {
          if (category === 'Buff') {
            cStatsEl.buffsApplied += addAmt;
            addStatBreakdown(cStatsEl, 'buffsApplied', def.name, addAmt);
            addStatInstance(cStatsEl, 'buffsApplied', def.name, {
              turn: tc.state.turn,
              casterName: caster.name,
              targetName: target.name,
              effective: addAmt,
              modifiers: { note: def.permanent ? 'Permanent' : `${def.duration + (fx.durationInTurns ?? 0)}t` },
            });
          } else if (category === 'Barrier') {
            cStatsEl.barrierBuilt += addAmt;
            addStatBreakdown(cStatsEl, 'barrierBuilt', def.name, addAmt);
            addStatInstance(cStatsEl, 'barrierBuilt', def.name, {
              turn: tc.state.turn,
              casterName: caster.name,
              targetName: target.name,
              effective: addAmt,
              force: fx.force,
              modifiers: { note: def.permanent ? 'Permanent' : `${def.duration + (fx.durationInTurns ?? 0)}t` },
            });
          } else if (category === 'Field') {
            cStatsEl.fieldsEstablished += 1;
            addStatBreakdown(cStatsEl, 'fieldsEstablished', def.name, 1);
            addStatInstance(cStatsEl, 'fieldsEstablished', def.name, {
              turn: tc.state.turn,
              casterName: caster.name,
              targetName: 'Battlefield',
              effective: 1,
              modifiers: { note: def.permanent ? 'Permanent' : `${def.duration + (fx.durationInTurns ?? 0)}t` },
            });
          }
        }
        if (tStatsEl && category === 'Buff') {
          tStatsEl.buffsTaken += addAmt;
          addStatBreakdown(tStatsEl, 'buffsTaken', def.name, addAmt);
          addStatInstance(tStatsEl, 'buffsTaken', def.name, {
            turn: tc.state.turn,
            casterName: caster.name,
            targetName: target.name,
            effective: addAmt,
            modifiers: { note: def.permanent ? 'Permanent' : `${def.duration + (fx.durationInTurns ?? 0)}t` },
          });
        }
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
          const allowSelfStaticRemove =
            category !== 'Field' &&
            caster.instanceId === target.instanceId &&
            (!fx.elementSelector || fx.elementSelector === 'Static');
          if (found.sealed && !allowSelfStaticRemove) {
            recordStep(tc, 'effect', ev.priority, found.icon, `${found.name} is Sealed and cannot be removed!`, {
              casterId: ev.casterId,
              targetId: ev.targetId,
              failed: true,
            });
            break;
          }
          fadeElement(tc, found, ev.priority + 1);
          const cStatsRem = ensureCharStats(tc.state, caster);
          if (cStatsRem && category === 'Buff') {
            cStatsRem.buffsDispelled += 1;
            addStatBreakdown(cStatsRem, 'buffsDispelled', found.name, 1);
            addStatInstance(cStatsRem, 'buffsDispelled', found.name, {
              turn: tc.state.turn,
              casterName: caster.name,
              targetName: target.name,
              effective: 1,
              modifiers: { note: 'Dispelled' },
            });
          }
          if (cStatsRem && category === 'Field') {
            cStatsRem.fieldsDestroyed += 1;
            addStatBreakdown(cStatsRem, 'fieldsDestroyed', found.name, 1);
            addStatInstance(cStatsRem, 'fieldsDestroyed', found.name, {
              turn: tc.state.turn,
              casterName: caster.name,
              targetName: 'Battlefield',
              effective: 1,
              modifiers: { note: 'Destroyed' },
            });
          }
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
            if (fld.sealed) {
              recordStep(tc, 'effect', ev.priority, fld.icon, `${fld.name} is Sealed and cannot be claimed!`, {
                casterId: ev.casterId,
                failed: true,
              });
              break;
            }
            fld.casterId = caster.instanceId;
            fireTriggers(tc, { event: 'Claiming', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: fld.charges });
            recordStep(tc, 'effect', ev.priority, def.icon, `${caster.name} claimed field "${def.name}".`, { casterId: ev.casterId });
          }
        } else if (caster.instanceId !== target.instanceId) {
          const list = getElementList(tc.state, target, category);
          const stolen = list.find((e) => e.defId === def.id);
          if (stolen) {
            if (stolen.sealed) {
              recordStep(tc, 'effect', ev.priority, stolen.icon, `${stolen.name} is Sealed and cannot be stolen!`, {
                casterId: ev.casterId,
                targetId: ev.targetId,
                failed: true,
              });
              break;
            }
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
            if (fld.sealed) {
              recordStep(tc, 'effect', ev.priority, fld.icon, `${fld.name} is Sealed and cannot be passed!`, {
                casterId: ev.casterId,
                targetId: ev.targetId,
                failed: true,
              });
              break;
            }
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
            if (given.sealed) {
              recordStep(tc, 'effect', ev.priority, given.icon, `${given.name} is Sealed and cannot be transferred!`, {
                casterId: ev.casterId,
                targetId: ev.targetId,
                failed: true,
              });
              break;
            }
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
        if (fx.scaleMinionHpByIntensity && ev.intensity > 0) {
          const hpVal = Math.max(1, Math.round(ev.intensity));
          minion.status.Maximum_Life = hpVal;
          minion.status.Current_Life = hpVal;
        }
        tc.state.characters[minion.instanceId] = minion;
        tc.state.livingIds.push(minion.instanceId);

        // Apply optional innate passive Buffs (e.g. sealed symbiosis/passive traits) onto Minion
        for (const innateBuffId of getMinionInnateBuffIds(minionDef)) {
          const innateDef = tc.db.buffs.find((b) => b.id === innateBuffId);
          if (innateDef) {
            addElementToTarget(tc, innateDef, minion, minion, 1, 0, ev.priority + 1);
          }
        }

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

        fireTriggers(tc, { event: 'Spawning', triggeringEffect: ev, casterId: ev.casterId, targetId: minion.instanceId, intensity: 1 });
        const cStatsMin = ensureCharStats(tc.state, caster);
        if (cStatsMin) {
          cStatsMin.minionsSpawned += 1;
          addStatBreakdown(cStatsMin, 'minionsSpawned', minionDef.name, 1);
          addStatInstance(cStatsMin, 'minionsSpawned', minionDef.name, {
            turn: tc.state.turn,
            casterName: caster.name,
            targetName: minion.name,
            effective: 1,
            modifiers: { note: `${minion.status.Maximum_Life} Max HP` },
          });
        }
        recordStep(tc, 'effect', ev.priority, minion.icon, `${caster.name} spawned ${minion.name} (${minion.status.Current_Life}/${minion.status.Maximum_Life} HP).`, {
          casterId: ev.casterId,
          targetId: minion.instanceId,
        });
      } else if (op === 'Remove' && target.kind === 'Minion') {
        const cStatsMinRem = ensureCharStats(tc.state, caster);
        if (cStatsMinRem) {
          cStatsMinRem.minionsDestroyed += 1;
          addStatBreakdown(cStatsMinRem, 'minionsDestroyed', target.name, 1);
          addStatInstance(cStatsMinRem, 'minionsDestroyed', target.name, {
            turn: tc.state.turn,
            casterName: caster.name,
            targetName: target.name,
            effective: 1,
            modifiers: { note: 'Unsummoned' },
          });
        }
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
          Momentum: target.status.Momentum ?? 0,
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

      const tStatsDeath = ensureCharStats(tc.state, target);
      if (tStatsDeath) tStatsDeath.deaths += 1;
      if (ev.casterId !== ev.targetId) {
        const cStatsKill = ensureCharStats(tc.state, caster);
        if (cStatsKill) {
          cStatsKill.kills += 1;
          if (target.kind === 'Minion') {
            cStatsKill.minionsDestroyed += 1;
            addStatBreakdown(cStatsKill, 'minionsDestroyed', target.name, 1);
            addStatInstance(cStatsKill, 'minionsDestroyed', target.name, {
              turn: tc.state.turn,
              casterName: caster.name,
              targetName: target.name,
              effective: 1,
              modifiers: { note: 'Defeated' },
            });
          }
        }
      }

      if (target.kind === 'Hero') {
        fireTriggers(tc, { event: 'HeroKilling', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: 0 });
        fireTriggers(tc, { event: 'HeroDying', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: 0 });
      } else {
        fireTriggers(tc, { event: 'MinionKilling', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: 0 });
        fireTriggers(tc, { event: 'MinionDying', triggeringEffect: ev, casterId: ev.casterId, targetId: ev.targetId, intensity: 0 });
      }

      recordStep(tc, 'death', ev.priority, './assets/images/Empty.png', `${target.name} was slain by ${caster.name}!`, {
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

    case 'CastAction': {
      // Self-cycle guard: allow chaining CastAction A -> B, break only when THIS CastAction re-enters its own chain
      const castKey = `castAction:${ev.casterId}:${fx.id}`;
      const prevChain = ev.triggerChain ?? [];
      if (prevChain.includes(castKey)) {
        break;
      }
      const nextChain = [...prevChain, castKey];
      const kind = fx.castTargetKind ?? 'slot';
      const effAim = !isWorldTarget && target?.alive ? target : tc.state.characters[caster.aimId]?.alive ? tc.state.characters[caster.aimId] : caster;

      let srcName = ev.sourceName;
      let srcIcon = ev.sourceIcon;
      let srcDefId = ev.sourceDefId ?? fx.id;
      let castActSlot: 'Q' | 'W' | 'E' | 'R' | undefined;
      let resolvedDecision = ev.decision ?? ev.triggerContextSnapshot?.decision ?? caster.decision;
      let actionsToRun: ActionDefinition[] = [];

      if (kind === 'inline' && fx.castInlineAction) {
        srcName = fx.castInlineAction.name || ev.sourceName;
        srcIcon = fx.castInlineAction.icon || ev.sourceIcon;
        actionsToRun = [fx.castInlineAction];
      } else {
        let skillDef: GameDatabase['skills'][number] | undefined;
        let traitDef: TraitDef | undefined;
        if (kind === 'slot') {
          const slot = fx.castSlot ?? 'Q';
          if (slot === 'TRAIT') {
            traitDef = caster.heroKit?.traitId ? tc.db.traits.find((t) => t.id === caster.heroKit?.traitId) : undefined;
          } else {
            castActSlot = slot;
            const sid =
              slot === 'Q'
                ? caster.heroKit?.qSkillId
                : slot === 'W'
                ? caster.heroKit?.wSkillId
                : slot === 'E'
                ? caster.heroKit?.eSkillId
                : caster.heroKit?.rSkillId;
            skillDef = sid ? tc.db.skills.find((s) => s.id === sid) : undefined;
          }
        } else if (kind === 'trait') {
          traitDef = fx.castSkillId ? tc.db.traits.find((t) => t.id === fx.castSkillId) : undefined;
        } else {
          skillDef = fx.castSkillId ? tc.db.skills.find((s) => s.id === fx.castSkillId) : undefined;
        }

        if (traitDef) {
          srcName = traitDef.name;
          srcIcon = traitDef.icon || ev.sourceIcon;
          srcDefId = traitDef.id;
          actionsToRun = traitDef.actions;
        } else if (skillDef) {
          srcName = skillDef.name;
          srcIcon = skillDef.icon || ev.sourceIcon;
          srcDefId = skillDef.id;
          const mode = fx.castDecisionMode ?? 'inherit';
          const runtimeDec = resolveRuntimeDecisionChoices(tc.state, caster, effAim, skillDef, tc.db);
          let rawDec = resolvedDecision;
          if (mode === 'fixed') {
            rawDec = fx.castDecisionValue ?? 1;
          } else if (mode === 'formula' && fx.castDecisionFormula) {
            rawDec = evaluateFormula(tc.state, fx.castDecisionFormula, undefined, ev.intensity, caster, effAim, {
              holderOverride: caster,
              decision: resolvedDecision,
            });
          } else if (mode === 'random' && runtimeDec.options.length > 0) {
            rawDec = runtimeDec.options[tc.rng.rangeInt(0, runtimeDec.options.length - 1)].value;
          }
          resolvedDecision = clampDecisionForSkill(rawDec, runtimeDec);
          actionsToRun = skillDef.actions.filter(
            (actDef) =>
              actDef.decisionBound === 0 ||
              resolvedDecision === 0 ||
              (actDef.decisionBound > 0 ? actDef.decisionBound === resolvedDecision : resolvedDecision > -actDef.decisionBound)
          );
        }
      }

      if (actionsToRun.length === 0) break;

      recordStep(
        tc,
        'trigger',
        ev.priority,
        srcIcon,
        `${caster.name}'s [${ev.sourceName}] cast [${srcName}]!`,
        { casterId: caster.instanceId, targetId: effAim.instanceId }
      );

      for (let i = 0; i < actionsToRun.length; i++) {
        const actDef = actionsToRun[i];
        const { sequenceCount, randomizeTargetPerAction } = getEffectiveCastParams(
          actDef,
          tc.state,
          caster,
          effAim,
          resolvedDecision
        );
        for (let k = 0; k < sequenceCount; k++) {
          const finalAim = randomizeTargetPerAction
            ? resolveRandomizedAimForAction(tc.state, tc.rng, actDef, caster, effAim)
            : effAim;
          tc.orderedActions.push(
            ...buildActionQueueItems(
              tc.state,
              tc.rng,
              actDef,
              caster,
              finalAim,
              resolvedDecision,
              srcName,
              srcDefId,
              castActSlot,
              {
                atbPriorityOverride: ev.priority + 0.5 - i * 0.01 - k * 0.001,
                iconOverride: actDef.icon || srcIcon,
                generatedByTrigger: true,
                triggerChain: nextChain,
                triggerContextSnapshot: ev.triggerContextSnapshot,
              }
            )
          );
        }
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
  const ch: BattleCharacter = {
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
    extraActionChainSkillIds: [],
    status: {
      Maximum_Life: def.stats.maximumLife,
      Current_Life: def.stats.currentLife,
      Minimum_Life: def.stats.minimumLife,
      Speed: def.stats.speed,
      Momentum: 0,
    },
    bonus: emptyForceRecord(),
    power: emptyForceRecord(),
    resistance: emptyForceRecord(),
    vulnerability: emptyForceRecord(),
    denial: emptyDenialRecord(),
    protection: emptyProtectionRecord(),
    activeCast: null,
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
  applyInitialBaseForces(ch, def.baseForces);
  ensureCharStats(state, ch);
  return ch;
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
  allyPersistentMods?: Array<PersistentHeroModifiers | undefined>;
  enemyPersistentMods?: Array<PersistentHeroModifiers | undefined>;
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
    world: { speed: DEFAULT_BASE_SPEED, momentum: 0, threshold: ATB_THRESHOLD },
    awaitingOrderForId: null,
    characters: {},
    livingIds: [],
    deadIds: [],
    activeFields: [],
    stats: {},
    persistentDeltas: {},
    log: [],
  };

  const spawnedSlots: Array<{ ch: BattleCharacter; def: HeroDef; rawItems: string[] }> = [];

  for (let i = 0; i < allyHeroIds.length; i++) {
    const hId = allyHeroIds[i];
    const def = db.heroes.find((h) => h.id === hId) ?? db.heroes[0];
    if (!def) continue;
    const c = createHeroCharacter(state, def, 'allies');
    applyInitialPersistentMods(c, options?.allyPersistentMods?.[i]);
    state.characters[c.instanceId] = c;
    state.livingIds.push(c.instanceId);
    ensureCharStats(state, c);
    const rawItems = options?.allyItems?.[i] ?? def.equippedItemIds ?? def.defaultItemIds ?? [];
    spawnedSlots.push({ ch: c, def, rawItems });
  }

  for (let i = 0; i < enemyHeroIds.length; i++) {
    const hId = enemyHeroIds[i];
    const def = db.heroes.find((h) => h.id === hId) ?? db.heroes[0];
    if (!def) continue;
    const c = createHeroCharacter(state, def, 'enemies');
    applyInitialPersistentMods(c, options?.enemyPersistentMods?.[i]);
    state.characters[c.instanceId] = c;
    state.livingIds.push(c.instanceId);
    ensureCharStats(state, c);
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
            ...buildActionQueueItems(state, rng, actDef, c, c, 0, trait.name, trait.id, undefined, {
              iconOverride: resolveActionIcon(actDef, trait),
            })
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

export function runPeriodicTraitEffects(tc: TurnContext) {
  const { state } = tc;
  if (state.turn <= 0) return;
  let periodicIdx = 0;
  for (const id of state.livingIds) {
    const c = state.characters[id];
    if (!c || !c.alive || c.kind !== 'Hero' || !c.heroKit?.traitId) continue;
    const trait = tc.db.traits.find((t) => t.id === c.heroKit?.traitId);
    if (!trait) continue;
    for (const actDef of trait.actions) {
      for (const pFx of actDef.effects) {
        if (pFx.classification !== 'Periodic') continue;
        const period = Math.max(1, Math.floor(pFx.periodTurns ?? 1));
        if (state.turn % period !== 0) continue;
        const targets =
          pFx.type === 'CastAction' || pFx.target === 'Self' || pFx.target === 'Caster'
            ? [c]
            : resolveTargets(state, tc.rng, pFx.target, c, c, state.characters[c.aimId]?.alive ? state.characters[c.aimId] : c, undefined, pFx.targetFilterDefId);
        for (const t of targets) {
          tc.eventQueue.push({
            instanceId: nextId(state, 'fx'),
            sourceName: trait.name,
            sourceIcon: pFx.type === 'CastAction' ? trait.icon : actDef.icon || trait.icon,
            sourceDefId: trait.id,
            effect: pFx,
            casterId: c.instanceId,
            targetId: t.instanceId,
            priority: 9950 - periodicIdx++ * 0.01,
            intensity: pFx.intensity,
            failed: false,
            generatedByTrigger: true,
          });
        }
      }
    }
  }
  if (tc.eventQueue.length > 0) {
    drainQueues(tc);
  }
}

function executeWorldTurnTick(tc: TurnContext) {
  const { state } = tc;
  recordStep(tc, 'turn_start', 9999, './assets/images/Tittle.png', `--- World Turn ${state.turn} Tick ---`);
  fireTriggers(tc, { event: 'ActionGenerating', intensity: 0 });
  drainQueues(tc);
  runPeriodicTraitEffects(tc);

  // Periodic Checking & Duration Decrement
  recordTurnUptimeStats(state);
  let periodicIdx = 0;
  const elementsToCheck = getAllActiveElements(state);
  const fadingList: ActiveElementInstance[] = [];
  const decayingList: ActiveElementInstance[] = [];

  for (const el of elementsToCheck) {
    if (el.periodicEffects.length > 0) {
      el.periodicTicks = (el.periodicTicks ?? 0) + 1;
    }
    for (const pFx of el.periodicEffects) {
      const period = Math.max(1, Math.floor(pFx.periodTurns ?? 1));
      if ((el.periodicTicks ?? 1) % period !== 0) continue;
      let casters: BattleCharacter[];
      if (
        el.category === 'Field' &&
        ((pFx.caster && pFx.caster !== 'Caster' && pFx.caster !== 'Self') || Boolean(pFx.casterFilterDefId))
      ) {
        const fieldOwner = state.characters[el.casterId];
        casters = fieldOwner
          ? resolveTargets(state, tc.rng, pFx.caster, fieldOwner, fieldOwner, fieldOwner, undefined, pFx.casterFilterDefId)
          : [];
      } else {
        casters = state.characters[el.casterId] ? [state.characters[el.casterId]] : [];
      }
      if (casters.length === 0) continue;

      let targets: BattleCharacter[];
      if (el.category === 'Field') {
        if (pFx.target !== 'Aim') {
          const fieldCaster = state.characters[el.casterId];
          targets = fieldCaster
            ? resolveTargets(state, tc.rng, pFx.target, fieldCaster, fieldCaster, fieldCaster, undefined, pFx.targetFilterDefId)
            : [];
        } else {
          targets = filterTargetsByDefId(
            state.livingIds.map((id) => state.characters[id]).filter((c) => c && c.alive),
            pFx.targetFilterDefId
          );
        }
      } else {
        targets = [state.characters[el.holderId]].filter((c) => c && c.alive);
      }

      for (const c of casters) {
        for (const t of targets) {
          if (pFx.operation === 'Steal' && c.instanceId === t.instanceId) continue;
          tc.eventQueue.push({
            instanceId: nextId(state, 'fx'),
            sourceName: el.name,
            sourceIcon: el.icon,
            sourceDefId: el.defId,
            sourceElementInstanceId: el.instanceId,
            effect: pFx,
            casterId: c.instanceId,
            targetId: t.instanceId,
            priority: 50 - periodicIdx++ * 0.01,
            intensity: el.category === 'Barrier' ? pFx.intensity : pFx.intensity * el.charges,
            failed: false,
          });
        }
      }
    }

    if (!el.permanent && el.duration > 0) {
      el.duration -= 1;
      if (el.duration <= 0) {
        if (el.decaying && el.charges > 1) {
          decayingList.push(el);
        } else {
          fadingList.push(el);
        }
      }
    }
  }

  drainQueues(tc);

  for (const el of decayingList) {
    decayElementStack(tc, el, 1);
  }
  for (const el of fadingList) {
    fadeElement(tc, el, 1, { expiredNaturally: true });
  }
  drainQueues(tc);

  // Increment age and decrement Denials/Protections (while keeping active Modifier floors intact)
  for (const id of state.livingIds) {
    const ch = state.characters[id];
    if (!ch || !ch.alive) continue;
    ch.age += 1;
    const modFloorD: Partial<Record<Denial, number>> = {};
    const modFloorP: Partial<Record<Protection, number>> = {};
    for (const activeEl of [...ch.buffs, ...ch.barriers, ...ch.items]) {
      for (const mod of activeEl.appliedModifiers) {
        if (mod.effect.type === 'Denial' && (mod.effect.operation ?? 'Add') === 'Add' && mod.effect.denial) {
          modFloorD[mod.effect.denial] = (modFloorD[mod.effect.denial] ?? 0) + Math.max(0, mod.appliedIntensity);
        } else if (mod.effect.type === 'Protection' && (mod.effect.operation ?? 'Add') === 'Add' && mod.effect.protection) {
          modFloorP[mod.effect.protection] = (modFloorP[mod.effect.protection] ?? 0) + Math.max(0, mod.appliedIntensity);
        }
      }
    }
    for (const d of ALL_DENIALS) {
      if (ch.denial[d] > (modFloorD[d] ?? 0)) ch.denial[d] -= 1;
    }
    for (const p of ALL_PROTECTIONS) {
      if (ch.protection[p] > (modFloorP[p] ?? 0)) ch.protection[p] -= 1;
    }
    tickControlSources(ch);
  }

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
    recordStep(tc, 'turn_end', 0, './assets/images/Tittle.png', `World Turn ${state.turn - 1} complete.`);
  }
}

function finalizeSkillExtraAction(
  tc: TurnContext,
  ch: BattleCharacter,
  skill: { id: string; name: string; icon: string } | undefined
) {
  if (!ch.alive || !skill) return;
  const EPS = 1e-6;
  if (ch.status.Momentum >= ATB_THRESHOLD - EPS) {
    const chain = ch.extraActionChainSkillIds ?? [];
    if (chain.includes(skill.id) || chain.length >= MAX_EXTRA_ACTION_CHAIN) {
      ch.status.Momentum = 0;
      recordStep(
        tc,
        'trigger',
        60,
        skill.icon,
        `${ch.name}'s extra-action chain prevented full Momentum regeneration from [${skill.name}]!`,
        { casterId: ch.instanceId, failed: true }
      );
    } else {
      ch.extraActionChainSkillIds = [...chain, skill.id];
      recordStep(
        tc,
        'trigger',
        60,
        skill.icon,
        `${ch.name}'s [${skill.name}] grants an extra action! (${ch.extraActionChainSkillIds.length}/${MAX_EXTRA_ACTION_CHAIN})`,
        { casterId: ch.instanceId }
      );
    }
  }
}

function startHeroOrMinionCast(
  tc: TurnContext,
  ch: BattleCharacter,
  order: { aimId: string; act: 'Q' | 'W' | 'E' | 'R'; decision: number }
) {
  if (!ch.alive) return;
  if (tc.state.characters[order.aimId]?.alive) {
    ch.aimId = order.aimId;
  }
  ch.act = order.act;
  ch.decision = order.decision;
  const aim = tc.state.characters[ch.aimId]?.alive ? tc.state.characters[ch.aimId] : ch;

  if (ch.kind === 'Minion' && ch.minionAction) {
    // Deduct ATB cost when cast begins so Momentum gained during the cast is preserved
    ch.status.Momentum = Math.max(0, ch.status.Momentum - ATB_THRESHOLD);
    const { sequenceCount, castTime: ct, randomizeTargetPerAction } = getEffectiveCastParams(
      ch.minionAction,
      tc.state,
      ch,
      aim,
      0
    );
    if (ct <= 0) {
      for (let k = 0; k < sequenceCount; k++) {
        const effAim = randomizeTargetPerAction
          ? resolveRandomizedAimForAction(tc.state, tc.rng, ch.minionAction, ch, aim)
          : aim;
        tc.orderedActions.push(
          ...buildActionQueueItems(tc.state, tc.rng, ch.minionAction, ch, effAim, 0, ch.name, ch.defId, undefined, {
            atbPriorityOverride: 9500 - k * 0.01,
            fromActiveCast: true,
          })
        );
      }
      drainQueues(tc);
    } else {
      const mActions: Array<{ id: string; name: string; castTime: number; fired: boolean; actionDef: ActionDefinition }> = [];
      for (let k = 0; k < sequenceCount; k++) {
        mActions.push({
          id: sequenceCount > 1 ? `${ch.minionAction.id}#${k + 1}` : ch.minionAction.id,
          name: sequenceCount > 1 ? `${ch.minionAction.name || ch.name} (${k + 1}/${sequenceCount})` : ch.minionAction.name,
          castTime: ct * (k + 1),
          fired: false,
          actionDef: structuredClone(ch.minionAction),
        });
      }
      const totalCastTime = ct * sequenceCount;
      ch.activeCast = {
        skillId: ch.defId,
        skillName: ch.minionAction.name || ch.name,
        skillIcon: ch.icon,
        act: 'Q',
        aimId: aim.instanceId,
        decision: 0,
        elapsed: 0,
        totalCastTime,
        actions: mActions,
      };
      recordStep(
        tc,
        'cast_start',
        50,
        ch.icon,
        `${ch.name} began casting [${ch.activeCast.skillName}] (${sequenceCount > 1 ? `${sequenceCount}×${ct} = ` : ''}${totalCastTime} cast).`,
        {
          casterId: ch.instanceId,
          targetId: aim.instanceId,
        }
      );
    }
    return;
  }

  const skill = getHeroSkillForAct(ch, tc.db);
  if (!skill) {
    ch.status.Momentum = Math.max(0, ch.status.Momentum - ATB_THRESHOLD);
    return;
  }
  updateHeroSkillStreak(ch, skill.id);
  // Deduct ATB cost when cast begins so Momentum regenerated by the skill's own effects is preserved
  ch.status.Momentum = Math.max(0, ch.status.Momentum - ATB_THRESHOLD);
  const resolvedDec = resolveRuntimeDecisionChoices(tc.state, ch, aim, skill, tc.db);
  const decision = clampDecisionForSkill(ch.decision, resolvedDec);
  ch.decision = decision;

  const matchingActs = skill.actions.filter(
    (actDef) =>
      actDef.decisionBound === 0 ||
      decision === 0 ||
      (actDef.decisionBound > 0 ? actDef.decisionBound === decision : decision > -actDef.decisionBound)
  );

  const immediateActs: Array<{ actionDef: ActionDefinition; randomize: boolean }> = [];
  const timedActs: Array<{ id: string; name: string; castTime: number; fired: boolean; actionDef: ActionDefinition }> = [];

  for (const actDef of matchingActs) {
    const { sequenceCount, castTime: ct, randomizeTargetPerAction } = getEffectiveCastParams(
      actDef,
      tc.state,
      ch,
      aim,
      decision
    );
    if (ct <= 0) {
      for (let k = 0; k < sequenceCount; k++) {
        immediateActs.push({ actionDef: actDef, randomize: randomizeTargetPerAction });
      }
    } else {
      for (let k = 0; k < sequenceCount; k++) {
        timedActs.push({
          id: sequenceCount > 1 ? `${actDef.id}#${k + 1}` : actDef.id,
          name:
            sequenceCount > 1
              ? `${actDef.name || skill.name} (${k + 1}/${sequenceCount})`
              : actDef.name || skill.name,
          castTime: ct * (k + 1),
          fired: false,
          actionDef: structuredClone(actDef),
        });
      }
    }
  }

  for (let i = 0; i < immediateActs.length; i++) {
    const item = immediateActs[i];
    const effAim = item.randomize
      ? resolveRandomizedAimForAction(tc.state, tc.rng, item.actionDef, ch, aim)
      : aim;
    tc.orderedActions.push(
      ...buildActionQueueItems(tc.state, tc.rng, item.actionDef, ch, effAim, decision, skill.name, skill.id, ch.act, {
        atbPriorityOverride: 9500 - i * 0.01,
        iconOverride: resolveActionIcon(item.actionDef, skill),
        fromActiveCast: true,
      })
    );
  }
  if (immediateActs.length > 0) {
    drainQueues(tc);
  }

  if (timedActs.length === 0) {
    ch.activeCast = null;
    finalizeSkillExtraAction(tc, ch, skill);
    return;
  }

  timedActs.sort((a, b) => a.castTime - b.castTime);
  const totalCastTime = Math.max(...timedActs.map((a) => a.castTime));
  ch.activeCast = {
    skillId: skill.id,
    skillName: skill.name,
    skillIcon: skill.icon,
    act: ch.act,
    aimId: aim.instanceId,
    decision,
    elapsed: 0,
    totalCastTime,
    actions: timedActs,
  };
  recordStep(
    tc,
    'cast_start',
    50,
    skill.icon,
    `${ch.name} began casting [${skill.name}] (${totalCastTime} cast).`,
    { casterId: ch.instanceId, targetId: aim.instanceId }
  );
  fireTriggers(tc, {
    event: 'CastStarting',
    casterId: ch.instanceId,
    targetId: aim.instanceId,
    intensity: totalCastTime,
  });
  drainQueues(tc);
}

function advanceAtbLoop(
  tc: TurnContext,
  opts?: { stopForAlliesOnly?: boolean; stopForAllHeroes?: boolean; maxIterations?: number }
) {
  const { state, db, rng } = tc;
  const maxIter = opts?.maxIterations ?? 80;
  const EPS = 1e-6;
  state.awaitingOrderForId = null;

  for (let iter = 0; iter < maxIter; iter++) {
    state.winner = checkWinner(state);
    if (state.winner) break;

    state.livingIds = syncSortIds(state, state.livingIds);
    const livingChars = state.livingIds.map((id) => state.characters[id]).filter((c) => c && c.alive);
    if (livingChars.length === 0) break;

    // 1. Check for already-due events (dt <= EPS)
    // 1a. Active casts whose next action or completion is already reached
    const readyCastActionChars = livingChars
      .filter((c) => c.activeCast && c.activeCast.actions.some((a) => !a.fired && c.activeCast!.elapsed >= a.castTime - EPS))
      .sort((a, b) => b.status.Speed - a.status.Speed);
    if (readyCastActionChars.length > 0) {
      for (const caster of readyCastActionChars) {
        if (!caster.alive || !caster.activeCast) continue;
        const rawAim = state.characters[caster.activeCast.aimId] ?? caster;
        for (const stepAct of caster.activeCast.actions) {
          if (!stepAct.fired && caster.activeCast.elapsed >= stepAct.castTime - EPS) {
            stepAct.fired = true;
            const effAim = shouldRandomizeTargetForAction(stepAct.actionDef, state, caster)
              ? resolveRandomizedAimForAction(state, rng, stepAct.actionDef, caster, rawAim)
              : rawAim;
            tc.orderedActions.push(
              ...buildActionQueueItems(
                state,
                rng,
                stepAct.actionDef,
                caster,
                effAim,
                caster.activeCast.decision,
                caster.activeCast.skillName,
                caster.activeCast.skillId,
                caster.activeCast.act,
                {
                  atbPriorityOverride: 9000 + effectiveAtbSpeed(caster.status.Speed),
                  iconOverride: resolveActionIcon(stepAct.actionDef, tc.db.skills.find((s) => s.id === caster.activeCast?.skillId)),
                  fromActiveCast: true,
                }
              )
            );
          }
        }
        drainQueues(tc);
        if (caster.alive && caster.activeCast && caster.activeCast.elapsed >= caster.activeCast.totalCastTime - EPS && caster.activeCast.actions.every((a) => a.fired)) {
          const completedSkillId = caster.activeCast.skillId;
          caster.activeCast = null;
          fadeElementsByLifecycle(tc, caster, 'castEnd', 1);
          drainQueues(tc);
          const completedSkill = db.skills.find((s) => s.id === completedSkillId);
          finalizeSkillExtraAction(tc, caster, completedSkill);
        }
      }
      state.winner = checkWinner(state);
      if (state.winner) break;
      continue;
    }

    // 1b. World Turn Clock already >= threshold
    if (state.world.momentum >= state.world.threshold - EPS) {
      state.world.momentum = Math.max(0, state.world.momentum - state.world.threshold);
      executeWorldTurnTick(tc);
      if (state.winner) break;
      continue;
    }

    // 1c. Any character without activeCast whose Momentum >= 1000
    const readyChars = livingChars
      .filter((c) => !c.activeCast && c.status.Momentum >= ATB_THRESHOLD - EPS)
      .sort((a, b) => b.status.Momentum - a.status.Momentum || b.status.Speed - a.status.Speed);
    if (readyChars.length > 0) {
      const nextReady = readyChars[0];
      const stopHuman =
        nextReady.kind === 'Hero' &&
        (opts?.stopForAllHeroes || ((opts?.stopForAlliesOnly ?? true) && nextReady.team === 'allies'));
      if (stopHuman) {
        state.awaitingOrderForId = nextReady.instanceId;
        recordStep(
          tc,
          'turn_start',
          0,
          nextReady.icon,
          `${nextReady.name} is ready to act!`,
          { casterId: nextReady.instanceId }
        );
        break;
      }
      const aiOrder = generateAiOrderForCharacter(state, nextReady, db);
      if (aiOrder) {
        startHeroOrMinionCast(tc, nextReady, aiOrder);
      } else {
        nextReady.status.Momentum = 0;
      }
      continue;
    }

    // 2. Compute exact time delta to the next earliest event
    let minDt = (state.world.threshold - state.world.momentum) / Math.max(1, state.world.speed);
    for (const c of livingChars) {
      const spd = effectiveAtbSpeed(c.status.Speed);
      if (c.activeCast) {
        const nextPending = c.activeCast.actions.find((a) => !a.fired);
        const targetPos = nextPending ? nextPending.castTime : c.activeCast.totalCastTime;
        const dtCast = Math.max(0, (targetPos - c.activeCast.elapsed) / spd);
        if (dtCast < minDt) minDt = dtCast;
      } else {
        const dtReady = Math.max(0, (ATB_THRESHOLD - c.status.Momentum) / spd);
        if (dtReady < minDt) minDt = dtReady;
      }
    }

    if (!Number.isFinite(minDt) || minDt <= 0) minDt = 0;

    // Advance World Clock & every living character proportionally
    state.world.momentum = Math.round((state.world.momentum + Math.max(1, state.world.speed) * minDt) * 1000) / 1000;
    for (const c of livingChars) {
      const spd = effectiveAtbSpeed(c.status.Speed);
      if (c.activeCast) {
        c.activeCast.elapsed = Math.round((c.activeCast.elapsed + spd * minDt) * 1000) / 1000;
      } else {
        if (minDt > EPS && c.extraActionChainSkillIds?.length) {
          c.extraActionChainSkillIds = [];
        }
        c.status.Momentum = Math.round((c.status.Momentum + spd * minDt) * 1000) / 1000;
      }
    }
  }
}

export function advanceAtbUntilNextHumanTurn(
  prevState: BattleState,
  db: GameDatabase,
  opts?: { stopForAlliesOnly?: boolean; stopForAllHeroes?: boolean }
): { state: BattleState; steps: BattleStep[] } {
  if (prevState.winner) return { state: prevState, steps: [] };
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
  advanceAtbLoop(tc, opts);
  state.rngState = rng.state;
  state.winner = checkWinner(state);
  return { state, steps: tc.steps };
}

export function submitActionOrder(
  prevState: BattleState,
  order: PlayerOrder,
  db: GameDatabase,
  opts?: { stopForAlliesOnly?: boolean; stopForAllHeroes?: boolean }
): { state: BattleState; steps: BattleStep[] } {
  if (prevState.winner) return { state: prevState, steps: [] };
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

  const actor = state.characters[order.characterInstanceId];
  if (actor && actor.alive && !actor.activeCast) {
    startHeroOrMinionCast(tc, actor, order);
  }
  advanceAtbLoop(tc, opts);
  state.rngState = rng.state;
  state.winner = checkWinner(state);
  return { state, steps: tc.steps };
}

export interface AtbTimelineEntry {
  id: string;
  kind: 'world' | 'cast' | 'turn';
  name: string;
  icon?: string;
  team?: TeamSide;
  act?: 'Q' | 'W' | 'E' | 'R';
  eta: number;
}

export function previewAtbTimeline(state: BattleState, maxEvents: number = 8): AtbTimelineEntry[] {
  const entries: AtbTimelineEntry[] = [];
  const living = state.livingIds.map((id) => state.characters[id]).filter((c) => c && c.alive);
  if (living.length === 0) return entries;

  const worldSpd = Math.max(1, state.world.speed);
  const firstWorldEta = Math.max(0, (state.world.threshold - state.world.momentum) / worldSpd);
  const worldPeriod = state.world.threshold / worldSpd;
  for (let k = 0; k < 3; k++) {
    entries.push({
      id: `world_tick_${k}`,
      kind: 'world',
      name: `World Turn ${state.turn + k} Tick`,
      icon: './assets/images/Tittle.png',
      eta: Number((firstWorldEta + k * worldPeriod).toFixed(2)),
    });
  }

  for (const c of living) {
    const spd = effectiveAtbSpeed(c.status.Speed);
    let cursor = 0;
    if (c.activeCast) {
      const rem = Math.max(0, c.activeCast.totalCastTime - c.activeCast.elapsed) / spd;
      entries.push({
        id: `${c.instanceId}_cast`,
        kind: 'cast',
        name: `${c.name} [${c.activeCast.skillName}]`,
        icon: c.activeCast.skillIcon || c.icon,
        team: c.team,
        act: c.activeCast.act,
        eta: Number(rem.toFixed(2)),
      });
      cursor = rem + ATB_THRESHOLD / spd;
    } else {
      cursor = Math.max(0, (ATB_THRESHOLD - c.status.Momentum) / spd);
    }
    const turnPeriod = ATB_THRESHOLD / spd;
    for (let k = 0; k < 2; k++) {
      entries.push({
        id: `${c.instanceId}_t_${k}`,
        kind: 'turn',
        name: c.name,
        icon: c.icon,
        team: c.team,
        eta: Number((cursor + k * turnPeriod).toFixed(2)),
      });
    }
  }

  entries.sort((a, b) => a.eta - b.eta || (a.kind === 'cast' ? -1 : 1));
  return entries.slice(0, maxEvents);
}

/**
 * Synchronous 1-World-Turn batch driver (backwards-compatible with round-by-round tests).
 * Resolves all ordered actors in ATB arrival + Cast Time completion order, then executes
 * the World Turn Periodic/Duration tick.
 */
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

  // 1. Fire ActionGenerating triggers & periodic Trait effects
  fireTriggers(tc, { event: 'ActionGenerating', intensity: 0 });
  drainQueues(tc);
  runPeriodicTraitEffects(tc);

  // 2. Build orders from all living characters sorted by ATB Speed + Casting Time completion
  state.livingIds = syncSortIds(state, state.livingIds);
  for (const id of state.livingIds) {
    const ch = state.characters[id];
    if (!ch || !ch.alive) continue;
    const aim = state.characters[ch.aimId]?.alive ? state.characters[ch.aimId] : ch;
    const spd = effectiveAtbSpeed(ch.status.Speed);
    const readyGap = Math.max(0, ATB_THRESHOLD - ch.status.Momentum);

    if (ch.kind === 'Hero') {
      const skill = getHeroSkillForAct(ch, db);
      if (skill) {
        updateHeroSkillStreak(ch, skill.id);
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
            const { sequenceCount, castTime: ct, randomizeTargetPerAction } = getEffectiveCastParams(
              actDef,
              state,
              ch,
              aim,
              decision
            );
            for (let k = 0; k < sequenceCount; k++) {
              const effAim = randomizeTargetPerAction
                ? resolveRandomizedAimForAction(state, rng, actDef, ch, aim)
                : aim;
              const completionTime = (readyGap + ct * (k + 1)) / spd;
              const atbPrio = Math.floor(10000 - completionTime * 100 + rng.rangeFloat(0, 3)) - k * 0.01;
              tc.orderedActions.push(
                ...buildActionQueueItems(state, rng, actDef, ch, effAim, decision, skill.name, skill.id, ch.act, {
                  atbPriorityOverride: atbPrio,
                  iconOverride: resolveActionIcon(actDef, skill),
                })
              );
            }
          }
        }
      }
    } else if (ch.kind === 'Minion' && ch.minionAction) {
      const { sequenceCount, castTime: ct, randomizeTargetPerAction } = getEffectiveCastParams(
        ch.minionAction,
        state,
        ch,
        aim,
        0
      );
      for (let k = 0; k < sequenceCount; k++) {
        const effAim = randomizeTargetPerAction
          ? resolveRandomizedAimForAction(state, rng, ch.minionAction, ch, aim)
          : aim;
        const completionTime = (readyGap + ct * (k + 1)) / spd;
        const atbPrio = Math.floor(10000 - completionTime * 100 + rng.rangeFloat(0, 3)) - k * 0.01;
        tc.orderedActions.push(
          ...buildActionQueueItems(state, rng, ch.minionAction, ch, effAim, 0, ch.name, ch.defId, undefined, {
            atbPriorityOverride: atbPrio,
          })
        );
      }
    }
  }

  // 3. Resolve Actions & Triggered Events
  drainQueues(tc);
  for (const id of state.livingIds) {
    const ch = state.characters[id];
    if (ch && ch.alive) fadeElementsByLifecycle(tc, ch, 'castEnd', 1);
  }
  drainQueues(tc);

  // 4. Periodic Checking & Duration Decrement
  recordTurnUptimeStats(state);
  let periodicIdx = 0;
  const elementsToCheck = getAllActiveElements(state);
  const fadingList: ActiveElementInstance[] = [];
  const decayingList: ActiveElementInstance[] = [];

  for (const el of elementsToCheck) {
    if (el.periodicEffects.length > 0) {
      el.periodicTicks = (el.periodicTicks ?? 0) + 1;
    }
    for (const pFx of el.periodicEffects) {
      const period = Math.max(1, Math.floor(pFx.periodTurns ?? 1));
      if ((el.periodicTicks ?? 1) % period !== 0) continue;
      let casters: BattleCharacter[];
      if (
        el.category === 'Field' &&
        ((pFx.caster && pFx.caster !== 'Caster' && pFx.caster !== 'Self') || Boolean(pFx.casterFilterDefId))
      ) {
        const fieldOwner = state.characters[el.casterId];
        casters = fieldOwner
          ? resolveTargets(state, tc.rng, pFx.caster, fieldOwner, fieldOwner, fieldOwner, undefined, pFx.casterFilterDefId)
          : [];
      } else {
        casters = state.characters[el.casterId] ? [state.characters[el.casterId]] : [];
      }
      if (casters.length === 0) continue;

      let targets: BattleCharacter[];
      if (el.category === 'Field') {
        if (pFx.target !== 'Aim') {
          const fieldCaster = state.characters[el.casterId];
          targets = fieldCaster
            ? resolveTargets(state, tc.rng, pFx.target, fieldCaster, fieldCaster, fieldCaster, undefined, pFx.targetFilterDefId)
            : [];
        } else {
          targets = filterTargetsByDefId(
            state.livingIds.map((id) => state.characters[id]).filter((c) => c && c.alive),
            pFx.targetFilterDefId
          );
        }
      } else {
        targets = [state.characters[el.holderId]].filter((c) => c && c.alive);
      }

      for (const c of casters) {
        for (const t of targets) {
          if (pFx.operation === 'Steal' && c.instanceId === t.instanceId) continue;
          tc.eventQueue.push({
            instanceId: nextId(state, 'fx'),
            sourceName: el.name,
            sourceIcon: el.icon,
            sourceDefId: el.defId,
            sourceElementInstanceId: el.instanceId,
            effect: pFx,
            casterId: c.instanceId,
            targetId: t.instanceId,
            priority: 50 - periodicIdx++ * 0.01,
            intensity: el.category === 'Barrier' ? pFx.intensity : pFx.intensity * el.charges,
            failed: false,
          });
        }
      }
    }

    if (!el.permanent && el.duration > 0) {
      el.duration -= 1;
      if (el.duration <= 0) {
        if (el.decaying && el.charges > 1) {
          decayingList.push(el);
        } else {
          fadingList.push(el);
        }
      }
    }
  }

  drainQueues(tc);

  for (const el of decayingList) {
    decayElementStack(tc, el, 1);
  }
  for (const el of fadingList) {
    fadeElement(tc, el, 1, { expiredNaturally: true });
  }
  drainQueues(tc);

  // 5. End of Turn: increment age, decrement all 20 Denials and 20 Protections by 1 (preserving active Modifier floors)
  for (const id of state.livingIds) {
    const ch = state.characters[id];
    if (!ch || !ch.alive) continue;
    ch.age += 1;
    const modFloorD: Partial<Record<Denial, number>> = {};
    const modFloorP: Partial<Record<Protection, number>> = {};
    for (const activeEl of [...ch.buffs, ...ch.barriers, ...ch.items]) {
      for (const mod of activeEl.appliedModifiers) {
        if (mod.effect.type === 'Denial' && (mod.effect.operation ?? 'Add') === 'Add' && mod.effect.denial) {
          modFloorD[mod.effect.denial] = (modFloorD[mod.effect.denial] ?? 0) + Math.max(0, mod.appliedIntensity);
        } else if (mod.effect.type === 'Protection' && (mod.effect.operation ?? 'Add') === 'Add' && mod.effect.protection) {
          modFloorP[mod.effect.protection] = (modFloorP[mod.effect.protection] ?? 0) + Math.max(0, mod.appliedIntensity);
        }
      }
    }
    for (const d of ALL_DENIALS) {
      if (ch.denial[d] > (modFloorD[d] ?? 0)) ch.denial[d] -= 1;
    }
    for (const p of ALL_PROTECTIONS) {
      if (ch.protection[p] > (modFloorP[p] ?? 0)) ch.protection[p] -= 1;
    }
    tickControlSources(ch);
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
