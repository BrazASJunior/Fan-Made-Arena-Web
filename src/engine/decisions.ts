import type {
  ActionDefinition,
  ActiveElementInstance,
  BattleCharacter,
  BattleState,
  GameDatabase,
  SkillDecisionConfig,
  SkillDecisionMode,
  SkillDecisionOption,
  SkillDef,
  TraitDef,
} from '../types/game';
import { evaluateExpression } from './formulaExpr';

const DEFAULT_EMPTY_ICON = './assets/images/Empty.png';

export function isExplicitIcon(icon?: string): boolean {
  const trimmed = (icon ?? '').trim();
  return Boolean(trimmed) && trimmed !== DEFAULT_EMPTY_ICON;
}

/**
 * Bidirectional Action icon resolution:
 * 1. Explicit Action icon (non-empty and not Empty.png)
 * 2. Matching Decision option icon (when action.decisionBound > 0 on a Skill)
 * 3. Parent Skill / Trait icon
 * 4. Empty.png fallback
 */
export function resolveActionIcon(
  action: ActionDefinition,
  parent?: SkillDef | TraitDef
): string {
  if (isExplicitIcon(action.icon)) return action.icon.trim();
  if (parent && 'decisionBounds' in parent && action.decisionBound > 0) {
    const cfg = getEffectiveDecisionConfig(parent);
    const opt = cfg.options?.find((o) => o.value === action.decisionBound);
    if (opt && isExplicitIcon(opt.icon)) return opt.icon!.trim();
  }
  if (parent && isExplicitIcon(parent.icon)) return parent.icon.trim();
  return DEFAULT_EMPTY_ICON;
}

/**
 * Bidirectional Decision option icon resolution:
 * 1. Explicit option icon
 * 2. First Action bound to this decision value with an explicit icon
 * 3. Parent Skill icon
 * 4. Empty.png fallback
 */
export function resolveDecisionOptionIcon(
  opt: SkillDecisionOption,
  skill: SkillDef
): string {
  if (isExplicitIcon(opt.icon)) return opt.icon!.trim();
  const boundAct = skill.actions.find(
    (act) => act.decisionBound === opt.value && isExplicitIcon(act.icon)
  );
  if (boundAct) return boundAct.icon.trim();
  if (isExplicitIcon(skill.icon)) return skill.icon.trim();
  return DEFAULT_EMPTY_ICON;
}

export interface RuntimeDecisionChoice {
  value: number;
  label: string;
  icon?: string;
  description?: string;
  entityId?: string;
}

export interface ResolvedRuntimeDecision {
  mode: SkillDecisionMode;
  prompt?: string;
  options: RuntimeDecisionChoice[];
  min: number;
  max: number;
  step: number;
  defaultDecision: number;
}

/**
 * Normalizes a SkillDef's decision setup into a concrete SkillDecisionConfig,
 * preserving backward compatibility with legacy decisionBounds / decisionLabels.
 */
export function getEffectiveDecisionConfig(skill: SkillDef): SkillDecisionConfig {
  if (skill.decisionConfig) {
    return skill.decisionConfig;
  }
  if (skill.decisionBounds > 0) {
    return {
      mode: 'choices',
      options: Array.from({ length: skill.decisionBounds }, (_, i) => ({
        value: i + 1,
        label: skill.decisionLabels?.[i] || `Choice ${i + 1}`,
      })),
    };
  }
  return { mode: 'none' };
}

export function getDecisionOptionLabel(skill: SkillDef, decisionValue: number): string {
  const cfg = getEffectiveDecisionConfig(skill);
  const found = cfg.options?.find((o) => o.value === decisionValue);
  if (found?.label) return found.label;
  const legacyLabel = skill.decisionLabels?.[decisionValue - 1];
  if (legacyLabel) return legacyLabel;
  return `Choice #${decisionValue}`;
}

function findElementOnCharacter(
  state: BattleState,
  owner: BattleCharacter | undefined,
  elementDefId?: string
): ActiveElementInstance | undefined {
  if (owner) {
    const pools = [...owner.buffs, ...owner.barriers, ...owner.items];
    const match = elementDefId ? pools.find((e) => e.defId === elementDefId) : pools[0];
    if (match) return match;
  }
  if (elementDefId) {
    return state.activeFields.find((f) => f.defId === elementDefId);
  }
  return state.activeFields[0];
}

function resolveStoredEntryDisplay(
  entry: ActiveElementInstance['storage'][number],
  state: BattleState,
  db: GameDatabase
): { label: string; icon?: string } {
  if (entry.kind === 'character') {
    const ch = state.characters[entry.value];
    if (ch) return { label: ch.name, icon: ch.icon };
  }
  const dbMatch =
    db.buffs.find((x) => x.id === entry.value) ??
    db.barriers.find((x) => x.id === entry.value) ??
    db.items.find((x) => x.id === entry.value) ??
    db.fields.find((x) => x.id === entry.value) ??
    db.minions.find((x) => x.id === entry.value) ??
    db.heroes.find((x) => x.id === entry.value) ??
    db.traits.find((x) => x.id === entry.value) ??
    db.skills.find((x) => x.id === entry.value);
  if (dbMatch) {
    return { label: entry.label || dbMatch.name, icon: dbMatch.icon };
  }
  return { label: entry.label || entry.value };
}

/**
 * Resolves live battle decision choices or numeric bounds against the current BattleState.
 */
export function resolveRuntimeDecisionChoices(
  state: BattleState,
  caster: BattleCharacter,
  aim: BattleCharacter,
  skill: SkillDef,
  db: GameDatabase
): ResolvedRuntimeDecision {
  const cfg = getEffectiveDecisionConfig(skill);

  if (cfg.mode === 'choices') {
    const options: RuntimeDecisionChoice[] = (cfg.options ?? []).map((opt, idx) => ({
      value: opt.value || idx + 1,
      label: opt.label || `Choice ${idx + 1}`,
      icon: resolveDecisionOptionIcon(opt, skill),
      description: opt.description,
    }));
    const defaultDecision = options[0]?.value ?? 1;
    return {
      mode: options.length > 0 ? 'choices' : 'none',
      prompt: cfg.prompt,
      options,
      min: options[0]?.value ?? 1,
      max: options[options.length - 1]?.value ?? 1,
      step: 1,
      defaultDecision: options.length > 0 ? defaultDecision : 0,
    };
  }

  if (cfg.mode === 'number') {
    const ctx = {
      state,
      triggerIntensity: 0,
      triggerCaster: caster,
      triggerTarget: aim,
      holder: caster,
    };
    const min = evaluateExpression(cfg.minExpr?.trim() || '1', ctx);
    const rawMax = evaluateExpression(cfg.maxExpr?.trim() || '5', ctx);
    const max = Math.max(min, rawMax);
    const step = Math.max(1, Math.round(cfg.step ?? 1));
    const defRaw = cfg.defaultValue ?? min;
    const clampedDef = Math.max(min, Math.min(max, defRaw));
    const snappedDef = min + Math.round((clampedDef - min) / step) * step;
    const defaultDecision = Math.max(min, Math.min(max, snappedDef));

    return {
      mode: 'number',
      prompt: cfg.prompt,
      options: [],
      min,
      max,
      step,
      defaultDecision,
    };
  }

  if (cfg.mode === 'stored') {
    const host = cfg.storageOwner === 'Target' ? aim : caster;
    const el = findElementOnCharacter(state, host, cfg.storageElementId);
    const storage = el?.storage ?? [];
    const options: RuntimeDecisionChoice[] = storage.map((entry, idx) => {
      const disp = resolveStoredEntryDisplay(entry, state, db);
      return {
        value: idx + 1,
        label: disp.label,
        icon: disp.icon,
        entityId: entry.value,
        description: `Stored slot #${idx + 1}`,
      };
    });
    return {
      mode: 'stored',
      prompt: cfg.prompt,
      options,
      min: options.length > 0 ? 1 : 0,
      max: options.length,
      step: 1,
      defaultDecision: options.length > 0 ? 1 : 0,
    };
  }

  return {
    mode: 'none',
    options: [],
    min: 0,
    max: 0,
    step: 1,
    defaultDecision: 0,
  };
}

export function clampDecisionForSkill(
  rawDecision: number,
  resolved: ResolvedRuntimeDecision
): number {
  if (resolved.mode === 'none') return 0;
  if (resolved.mode === 'choices') {
    if (resolved.options.some((o) => o.value === rawDecision)) return rawDecision;
    return resolved.defaultDecision;
  }
  if (resolved.mode === 'stored') {
    if (resolved.options.length === 0) return 0;
    if (resolved.options.some((o) => o.value === rawDecision)) return rawDecision;
    return resolved.defaultDecision;
  }
  // mode === 'number'
  const val = Number.isFinite(rawDecision) ? rawDecision : resolved.defaultDecision;
  const clamped = Math.max(resolved.min, Math.min(resolved.max, val));
  const snapped =
    resolved.min + Math.round((clamped - resolved.min) / resolved.step) * resolved.step;
  return Math.max(resolved.min, Math.min(resolved.max, snapped));
}
