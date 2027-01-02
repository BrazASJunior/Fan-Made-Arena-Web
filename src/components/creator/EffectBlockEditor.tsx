import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { RichEntityText } from '../common/RichEntityText';
import { SearchableSelect } from '../common/SearchableSelect';
import { evaluateEffectBalance } from '../../engine/balance';
import { describeEffect } from '../../engine/describe';
import { getPresetsFromDb } from '../../engine/presets';
import {
  ALL_DENIALS,
  ALL_FORCES,
  ALL_PROTECTIONS,
  DYNAMIC_SELECTORS,
  STATUS_KEYS,
  TARGET_RESOLVERS,
  getOperationOptionsForEffectType,
} from '../../engine/taxonomy';
import type {
  Denial,
  DynamicElementSelector,
  EffectClass,
  EffectDefinition,
  EffectType,
  ElementCategory,
  ElementChanger,
  EntityCollection,
  Force,
  GameDatabase,
  Protection,
  SkillDecisionConfig,
  StatusKey,
  TargetResolver,
} from '../../types/game';
import { FieldLabel, QuickNumberInput } from './QuickNumberInput';
import { ValueFormulaEditor } from './ValueFormulaEditor';

interface EffectBlockEditorProps {
  effect: EffectDefinition;
  index: number;
  total: number;
  db: GameDatabase;
  contextMode: 'action' | 'element' | 'reaction';
  elementCategory?: ElementCategory;
  allowedClasses?: EffectClass[];
  decisionConfig?: SkillDecisionConfig;
  onChange: (next: EffectDefinition) => void;
  onMove?: (dir: -1 | 1) => void;
  onDelete?: () => void;
  onCreateLinkedEntity?: (collection: EntityCollection, assignToEffect: (newId: string) => void) => void;
}

type CategoryGroup = 'basic' | 'element' | 'control' | 'force' | 'status' | 'meta';

function getCategory(type: EffectType): CategoryGroup {
  if (type === 'Damage' || type === 'Heal') return 'basic';
  if (type === 'Buff' || type === 'Barrier' || type === 'Item' || type === 'Field' || type === 'Minion') return 'element';
  if (type === 'Denial' || type === 'Protection') return 'control';
  if (type === 'Status') return 'status';
  if (type === 'Variable' || type === 'CastAction') return 'meta';
  return 'force';
}

function getIntensityPresets(effect: EffectDefinition, db: GameDatabase) {
  const p = getPresetsFromDb(db);
  if (effect.type === 'Damage' || effect.type === 'Heal') return p.damageHeal;
  if (effect.type === 'Barrier') return p.barrierCharges;
  if (effect.type === 'Buff' || effect.type === 'Item' || effect.type === 'Field' || effect.type === 'Minion') {
    return p.elementStacks;
  }
  if (effect.type === 'Denial' || effect.type === 'Protection') return p.controlTurns;
  if (effect.type === 'Power' || effect.type === 'Vulnerability') return p.forcePower;
  if (effect.type === 'Bonus' || effect.type === 'Resistance') return p.forceBonus;
  if (effect.type === 'Status') {
    if (effect.statusKey === 'Speed') return p.statusSpeed;
    if (effect.statusKey === 'Momentum') return p.statusMomentum;
    return p.statusLife;
  }
  return p.damageHeal;
}

export function EffectBlockEditor({
  effect,
  index,
  total,
  db,
  contextMode,
  elementCategory,
  allowedClasses = ['Instant', 'Periodic', 'Modifier'],
  decisionConfig,
  onChange,
  onMove,
  onDelete,
  onCreateLinkedEntity,
}: EffectBlockEditorProps) {
  const category = getCategory(effect.type);
  const operationOptions = getOperationOptionsForEffectType(effect.type);
  const intensityPresets = getIntensityPresets(effect, db);
  const effectBalance = evaluateEffectBalance(effect, db);

  const switchCategory = (cat: CategoryGroup) => {
    if (cat === 'basic') {
      onChange({ ...effect, type: 'Damage', force: effect.force ?? 'Slashing', intensity: effect.intensity || 10 });
    } else if (cat === 'element') {
      onChange({
        ...effect,
        type: 'Buff',
        operation: 'Add',
        elementSelector: 'Static',
        entityId: db.buffs[0]?.id,
        intensity: effect.intensity || 1,
        force: undefined,
        secondaryForce: undefined,
      });
    } else if (cat === 'control') {
      onChange({
        ...effect,
        type: 'Denial',
        operation: 'Add',
        denial: 'Stun',
        intensity: effect.intensity || 1,
        force: undefined,
        secondaryForce: undefined,
      });
    } else if (cat === 'force') {
      onChange({
        ...effect,
        type: 'Power',
        operation: 'Add',
        force: 'Slashing',
        intensity: effect.intensity || 1,
      });
    } else if (cat === 'meta') {
      onChange({
        ...effect,
        type: 'Variable',
        varKey: effect.varKey || 'dmg',
        varOperation: effect.varOperation || 'reset',
        intensity: 0,
        force: undefined,
        secondaryForce: undefined,
      });
    } else {
      onChange({
        ...effect,
        type: 'Status',
        operation: 'Add',
        statusKey: 'Maximum_Life',
        intensity: effect.intensity || 5,
        force: undefined,
        secondaryForce: undefined,
      });
    }
  };

  const elementPool =
    effect.type === 'Buff'
      ? db.buffs
      : effect.type === 'Barrier'
      ? db.barriers
      : effect.type === 'Item'
      ? db.items
      : effect.type === 'Field'
      ? db.fields
      : db.minions;

  const targetCollection: EntityCollection | null =
    effect.type === 'Buff'
      ? 'buffs'
      : effect.type === 'Barrier'
      ? 'barriers'
      : effect.type === 'Item'
      ? 'items'
      : effect.type === 'Field'
      ? 'fields'
      : effect.type === 'Minion'
      ? 'minions'
      : null;

  const currentOpValid = operationOptions.some((o) => o.op === (effect.operation ?? 'Add'));
  const selectedOp = currentOpValid ? (effect.operation ?? 'Add') : operationOptions[0]?.op ?? 'Add';

  return (
    <div className="rounded-xl border border-slate-700/80 bg-slate-900/90 p-3.5 shadow-sm">
      {/* Header + Renamed Category Tabs with Tooltips */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-amber-300">
            #{index + 1}
          </span>
          {(
            [
              ['basic', 'Basic', 'Damage / Heal'],
              ['element', 'Element', 'Buff / Barrier / Item / Field / Minion'],
              ['control', 'Control', 'Denial / Protection'],
              ['force', 'Force', 'Power / Potential / Resistance / Vulnerability'],
              ['status', 'Status', 'Max / Current / Min Life / Speed / Momentum'],
              ['meta', 'Meta', 'Variable (Element Memory) / Cast Action (Skill or Trait)'],
            ] as const
          ).map(([catKey, label, tip]) => (
            <button
              key={catKey}
              type="button"
              title={tip}
              onClick={() => switchCategory(catKey)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                category === catKey
                  ? 'bg-amber-500 text-slate-950 font-bold'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
          <span
            title="Estimated balance contribution of this single effect"
            className={`ml-1 rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
              effectBalance.score < 0
                ? 'bg-sky-500/15 text-sky-300'
                : 'bg-amber-500/15 text-amber-300'
            }`}
          >
            {effectBalance.score > 0 ? `+${effectBalance.score}` : effectBalance.score} bal
          </span>
        </div>

        <div className="flex items-center gap-1">
          {onMove && (
            <>
              <button
                type="button"
                disabled={index === 0}
                onClick={() => onMove(-1)}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30"
                title="Move effect earlier in execution order"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={index === total - 1}
                onClick={() => onMove(1)}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30"
                title="Move effect later in execution order"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="rounded p-1 text-rose-400 hover:bg-rose-500/15"
              title="Remove effect"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Fields Grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Specific Type */}
        <div>
          <div className="mb-1">
            <FieldLabel
              label="Effect Type"
              tooltip="Exact mechanic executed by this effect block."
            />
          </div>
          <select
            value={effect.type}
            onChange={(e) => {
              const nextType = e.target.value as EffectType;
              const patch: Partial<EffectDefinition> = { type: nextType };
              const requiredForceTypes: EffectType[] = [
                'Damage',
                'Heal',
                'Power',
                'Bonus',
                'Resistance',
                'Vulnerability',
              ];
              if (
                requiredForceTypes.includes(effect.type) &&
                !requiredForceTypes.includes(nextType)
              ) {
                patch.force = undefined;
                patch.secondaryForce = undefined;
              }
              if (nextType === 'Buff') patch.entityId = db.buffs[0]?.id;
              if (nextType === 'Barrier') patch.entityId = db.barriers[0]?.id;
              if (nextType === 'Item') patch.entityId = db.items[0]?.id;
              if (nextType === 'Field') patch.entityId = db.fields[0]?.id;
              if (nextType === 'Minion') patch.entityId = db.minions[0]?.id;
              if (nextType === 'CastAction') {
                patch.castTargetKind = effect.castTargetKind ?? 'slot';
                patch.castSlot = effect.castSlot ?? 'Q';
                patch.castDecisionMode = effect.castDecisionMode ?? 'inherit';
                patch.intensity = 0;
              }
              const validOps = getOperationOptionsForEffectType(nextType);
              if (!validOps.some((o) => o.op === effect.operation)) {
                patch.operation = validOps[0]?.op ?? 'Add';
              }
              onChange({ ...effect, ...patch });
            }}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
          >
            {category === 'basic' && (
              <>
                <option value="Damage">Damage</option>
                <option value="Heal">Heal</option>
              </>
            )}
            {category === 'element' && (
              <>
                <option value="Buff">Buff (Temporary Carried)</option>
                <option value="Barrier">Barrier (Bonus HP Shield)</option>
                <option value="Item">Item (Everlasting Carried)</option>
                <option value="Field">Field (Global Environment)</option>
                <option value="Minion">Minion (Single-Skill Unit)</option>
              </>
            )}
            {category === 'control' && (
              <>
                <option value="Denial">Denial (Lock Caster)</option>
                <option value="Protection">Protection (Guard Target)</option>
              </>
            )}
            {category === 'force' && (
              <>
                <option value="Power">Power (% Inverse-Fraction Scale)</option>
                <option value="Bonus">Potential (+0.1 Flat / +1% Crit Chance)</option>
                <option value="Resistance">Resistance (-0.1 Flat / -1% Crit Chance)</option>
                <option value="Vulnerability">Vulnerability (% Taken Inverse-Fraction)</option>
              </>
            )}
            {category === 'status' && <option value="Status">Status (Life / Speed)</option>}
            {category === 'meta' && (
              <>
                <option value="Variable">Variable (Element Memory)</option>
                <option value="CastAction">Cast Action (Skill / Trait / Slot)</option>
              </>
            )}
          </select>
        </div>

        {/* Classification (for Element effects or Trait Periodic CastAction) */}
        {(contextMode === 'element' || effect.type === 'CastAction') && (
          <div>
            <div className="mb-1">
              <FieldLabel
                label="Timing"
                tooltip="Instant fires once when applied. Periodic triggers every N World Turns. Modifier applies stats while active and reverts them when the element fades."
              />
            </div>
            <select
              value={effect.classification}
              onChange={(e) => onChange({ ...effect, classification: e.target.value as EffectClass })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
            >
              {allowedClasses.map((c) => (
                <option key={c} value={c}>
                  {c === 'Instant'
                    ? 'Instant (On Apply)'
                    : c === 'Periodic'
                    ? 'Periodic (Every N Turns)'
                    : 'Modifier (Active & Reverted on Fade)'}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Periodic Interval (Every N World Turns) */}
        {effect.classification === 'Periodic' && (
          <div>
            <div className="mb-1">
              <FieldLabel
                label="Period (Every N Turns)"
                tooltip="How many World Turns pass between each trigger of this Periodic effect (default 1 = every turn)."
              />
            </div>
            <input
              type="number"
              min={1}
              max={50}
              value={effect.periodTurns ?? 1}
              onChange={(e) => {
                const n = Math.max(1, Math.min(50, Math.floor(Number(e.target.value) || 1)));
                onChange({ ...effect, periodTurns: n <= 1 ? undefined : n });
              }}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
            />
          </div>
        )}

        {/* CastAction Configuration */}
        {effect.type === 'CastAction' && (
          <div className="grid gap-2.5 rounded-xl border border-fuchsia-500/30 bg-fuchsia-950/15 p-3 sm:col-span-2 sm:grid-cols-3 lg:col-span-4">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-fuchsia-200">
                Cast Target Kind
              </label>
              <select
                value={effect.castTargetKind ?? 'slot'}
                onChange={(e) => {
                  const nextKind = e.target.value as 'slot' | 'skill' | 'trait';
                  onChange({
                    ...effect,
                    castTargetKind: nextKind,
                    castSlot: nextKind === 'slot' ? effect.castSlot ?? 'Q' : effect.castSlot,
                    castSkillId:
                      nextKind === 'skill'
                        ? db.skills[0]?.id
                        : nextKind === 'trait'
                        ? db.traits[0]?.id
                        : undefined,
                  });
                }}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="slot">Agnostic Slot (Hero Kit)</option>
                <option value="skill">Specific Skill</option>
                <option value="trait">Specific Trait</option>
              </select>
            </div>
            {(effect.castTargetKind ?? 'slot') === 'slot' && (
              <div>
                <label className="mb-1 block text-[11px] font-medium text-fuchsia-200">
                  Hero Slot
                </label>
                <select
                  value={effect.castSlot ?? 'Q'}
                  onChange={(e) =>
                    onChange({
                      ...effect,
                      castSlot: e.target.value as 'Q' | 'W' | 'E' | 'R' | 'TRAIT',
                    })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="TRAIT">Trait</option>
                  <option value="Q">Basic (Q)</option>
                  <option value="W">Signature (W)</option>
                  <option value="E">Auxiliary (E)</option>
                  <option value="R">Alternative (R)</option>
                </select>
              </div>
            )}
            {effect.castTargetKind === 'skill' && (
              <div>
                <label className="mb-1 block text-[11px] font-medium text-fuchsia-200">
                  Skill
                </label>
                <SearchableSelect
                  value={effect.castSkillId ?? ''}
                  onChange={(val) => onChange({ ...effect, castSkillId: val })}
                  options={db.skills.map((s) => ({
                    value: s.id,
                    label: s.name,
                    subtitle: s.title || s.id,
                  }))}
                  searchPlaceholder="Search skills..."
                />
              </div>
            )}
            {effect.castTargetKind === 'trait' && (
              <div>
                <label className="mb-1 block text-[11px] font-medium text-fuchsia-200">
                  Trait
                </label>
                <SearchableSelect
                  value={effect.castSkillId ?? ''}
                  onChange={(val) => onChange({ ...effect, castSkillId: val })}
                  options={db.traits.map((t) => ({
                    value: t.id,
                    label: t.name,
                    subtitle: t.title || t.id,
                  }))}
                  searchPlaceholder="Search traits..."
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-[11px] font-medium text-fuchsia-200">
                Decision Mode
              </label>
              <select
                value={effect.castDecisionMode ?? 'inherit'}
                onChange={(e) =>
                  onChange({
                    ...effect,
                    castDecisionMode: e.target.value as 'inherit' | 'fixed' | 'formula' | 'random',
                  })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="inherit">Inherit Current Decision (dynamic)</option>
                <option value="fixed">Fixed Choice #</option>
                <option value="formula">Formula Expression</option>
                <option value="random">Random Choice</option>
              </select>
            </div>
            {effect.castDecisionMode === 'fixed' && (
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-300">
                  Choice #
                </label>
                <input
                  type="number"
                  min={0}
                  value={effect.castDecisionValue ?? 1}
                  onChange={(e) =>
                    onChange({
                      ...effect,
                      castDecisionValue: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                    })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
                />
              </div>
            )}
            {effect.castDecisionMode === 'formula' && (
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="mb-1 block text-[11px] font-medium text-slate-300">
                  Decision Formula
                </label>
                <input
                  type="text"
                  value={effect.castDecisionFormula?.mode === 'expr' ? effect.castDecisionFormula.expression : ''}
                  onChange={(e) =>
                    onChange({
                      ...effect,
                      castDecisionFormula: e.target.value.trim()
                        ? { mode: 'expr', expression: e.target.value }
                        : undefined,
                    })
                  }
                  placeholder="e.g. decision"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
                />
              </div>
            )}
          </div>
        )}

        {/* Contextual Glossary Operation */}
        {category !== 'basic' && category !== 'meta' && (
          <div>
            <div className="mb-1">
              <FieldLabel
                label="Operation"
                tooltip="Uses the exact rescued glossary verbs for the chosen Effect Type (e.g. Buff: Apply/Dispel/Absorb/Expel; Barrier: Build/Detach/Replace/Transfer)."
              />
            </div>
            <select
              value={selectedOp}
              onChange={(e) => onChange({ ...effect, operation: e.target.value as ElementChanger })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
            >
              {operationOptions.map((c) => (
                <option key={c.op} value={c.op}>
                  {c.label} — {c.hint}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Meta Variable Fields */}
        {category === 'meta' && (
          <>
            <div>
              <div className="mb-1">
                <FieldLabel
                  label="Variable Name"
                  tooltip="Named memory slot stored inside the Element instance (e.g. dmg). Reset with a Periodic Variable effect or increment via Trigger Rules."
                />
              </div>
              <input
                type="text"
                value={effect.varKey ?? 'dmg'}
                onChange={(e) => onChange({ ...effect, varKey: e.target.value })}
                placeholder="dmg"
                className="w-full rounded-lg border border-fuchsia-500/40 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
              />
            </div>
            <div>
              <div className="mb-1">
                <FieldLabel
                  label="Variable Op"
                  tooltip="Reset clears the variable to 0 (ideal as a Periodic effect at end of turn). Set/Add/Subtract modify it by Intensity."
                />
              </div>
              <select
                value={effect.varOperation ?? 'reset'}
                onChange={(e) =>
                  onChange({
                    ...effect,
                    varOperation: e.target.value as 'set' | 'add' | 'subtract' | 'reset',
                  })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="reset">Reset to 0 (Turn End / Periodic)</option>
                <option value="set">Set Variable</option>
                <option value="add">Add to Variable</option>
                <option value="subtract">Subtract from Variable</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <div className="mb-1">
                <FieldLabel
                  label="Target Element (optional)"
                  tooltip="Leave on (This Element) for Periodic effects inside a Buff/Barrier/Item/Field, or pick a specific Element to modify it on the Effect Target."
                />
              </div>
              <select
                value={effect.entityId ?? ''}
                onChange={(e) => onChange({ ...effect, entityId: e.target.value || undefined })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="">(This Element — Periodic / Trigger Owner)</option>
                {[...db.buffs, ...db.barriers, ...db.items, ...db.fields].map((el) => (
                  <option key={el.id} value={el.id}>
                    [{el.category}] {el.name}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        {/* Intensity with 5-tier colored shortcut dots or Dynamic Formula */}
        {!(category === 'meta' && (effect.varOperation ?? 'reset') === 'reset') &&
          (effect.intensityFormula && contextMode !== 'reaction' ? (
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-fuchsia-300">
                  Formula-Driven Intensity (Meta)
                </span>
                <button
                  type="button"
                  onClick={() => onChange({ ...effect, intensityFormula: undefined })}
                  className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-slate-300 hover:bg-slate-800"
                >
                  Switch to Flat Number
                </button>
              </div>
              <ValueFormulaEditor
                value={effect.intensityFormula}
                db={db}
                label="Dynamic Intensity Formula"
                onChange={(f) => onChange({ ...effect, intensityFormula: f })}
              />
            </div>
          ) : (
            <div className="space-y-1">
              <QuickNumberInput
                label={
                  category === 'control'
                    ? 'Turns / Intensity'
                    : effect.type === 'Barrier'
                    ? 'Barrier HP / Charges'
                    : category === 'element'
                    ? 'Stacks / Charges'
                    : 'Intensity / Amount'
                }
                tooltip={
                  effect.type === 'Barrier'
                    ? 'Shield points added (absorbs damage before target HP). Use the 5 colored dots for standard tiers, ▲/▼ for ±10%, or (-) to invert.'
                    : 'Numeric strength, stacks, or turn count. Use the 5 colored dots for standard presets, ▲/▼ for ±10% of the active preset, or (-) to multiply by -1.'
                }
                value={effect.intensity}
                presets={intensityPresets}
                onChange={(nextVal) => onChange({ ...effect, intensity: nextVal })}
              />
              {contextMode !== 'reaction' && (
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...effect,
                      intensityFormula: {
                        mode: 'expr',
                        expression: String(effect.intensity || 10),
                      },
                    })
                  }
                  className="w-full rounded-lg border border-fuchsia-500/35 bg-fuchsia-500/10 px-2 py-1 text-[10px] font-semibold text-fuchsia-300 hover:bg-fuchsia-500/20"
                  title="Switch to a dynamic math expression (e.g. 5 * countWithBuff(...) or 0.5 * sumVar(...))"
                >
                  fx Use Math Formula
                </button>
              )}
              {category !== 'meta' && (
                <label className="mt-1 flex items-center gap-1.5 text-[11px] text-amber-200/90">
                  <input
                    type="checkbox"
                    checked={effect.canCrit !== false}
                    onChange={(e) => onChange({ ...effect, canCrit: e.target.checked })}
                    className="h-3.5 w-3.5 rounded border-slate-700 bg-slate-950 accent-amber-400"
                  />
                  <span>Can Crit (+50% base, Over-Crit supported)</span>
                </label>
              )}
            </div>
          ))}

        {/* Force / Dual Force */}
        {(() => {
          const isOptionalForce =
            category === 'status' || effect.type === 'Buff' || effect.type === 'Barrier';
          if (category !== 'basic' && category !== 'force' && !isOptionalForce) return null;
          return (
            <>
              <div>
                <div className="mb-1">
                  <FieldLabel
                    label={isOptionalForce ? 'Force Scaling (Optional)' : 'Primary Force'}
                    tooltip="Damage/stat element (Slashing, Fire, Grass, Soul, etc.). Group Forces (Physical, Elemental, Natural, Mystical, Sensory, All) affect all forces in that group."
                  />
                </div>
                <select
                  value={isOptionalForce ? (effect.force ?? '') : (effect.force ?? 'Slashing')}
                  onChange={(e) => {
                    const nextForce = (e.target.value || undefined) as Force | undefined;
                    onChange({
                      ...effect,
                      force: nextForce,
                      secondaryForce: nextForce ? effect.secondaryForce : undefined,
                    });
                  }}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                >
                  {isOptionalForce && <option value="">None (Unscaled)</option>}
                  {ALL_FORCES.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              {(!isOptionalForce || effect.force) && (
                <div>
                  <div className="mb-1">
                    <FieldLabel
                      label="Secondary Force (Optional)"
                      tooltip="Optional dual-force element (e.g. Slashing + Soul). Both forces' Power, Potential, Resistance, and Vulnerability combine in the formula."
                    />
                  </div>
                  <select
                    value={effect.secondaryForce ?? ''}
                    onChange={(e) =>
                      onChange({ ...effect, secondaryForce: (e.target.value || undefined) as Force | undefined })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="">None (Single Force)</option>
                    {ALL_FORCES.map((f) => (
                      <option key={f} value={f}>
                        + {f}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </>
          );
        })()}

        {/* Denial / Protection */}
        {effect.type === 'Denial' && (
          <div>
            <div className="mb-1">
              <FieldLabel
                label="Denial Type"
                tooltip="Prevents the target from projecting matching Actions (see Encyclopedia for the full 20-Denial matrix)."
              />
            </div>
            <select
              value={effect.denial ?? 'Stun'}
              onChange={(e) => onChange({ ...effect, denial: e.target.value as Denial })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
            >
              {ALL_DENIALS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        )}
        {effect.type === 'Protection' && (
          <div>
            <div className="mb-1">
              <FieldLabel
                label="Protection Type"
                tooltip="Blocks incoming matching Actions targeting this character (see Encyclopedia for the full 20-Protection matrix)."
              />
            </div>
            <select
              value={effect.protection ?? 'Dodge'}
              onChange={(e) => onChange({ ...effect, protection: e.target.value as Protection })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
            >
              {ALL_PROTECTIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Status Key */}
        {effect.type === 'Status' && (
          <div>
            <div className="mb-1">
              <FieldLabel
                label="Character / World Status"
                tooltip="Maximum/Current/Minimum Life, Speed (ATB fill speed, default 100), or Momentum (0->1000 bar; also works on World Turn Clock)."
              />
            </div>
            <select
              value={effect.statusKey ?? 'Maximum_Life'}
              onChange={(e) => onChange({ ...effect, statusKey: e.target.value as StatusKey })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
            >
              {STATUS_KEYS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Element / Minion Picker */}
        {category === 'element' && (
          <>
            <div>
              <div className="mb-1">
                <FieldLabel
                  label="Selection Mode"
                  tooltip="Choose a Specific Entity or resolve dynamically at cast time (e.g. RandomOnTarget for Sequence Extraction, RandomOnDatabase for Mutation Weaving)."
                />
              </div>
              <select
                value={effect.elementSelector ?? 'Static'}
                onChange={(e) =>
                  onChange({ ...effect, elementSelector: e.target.value as DynamicElementSelector })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
              >
                {DYNAMIC_SELECTORS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            {(!effect.elementSelector || effect.elementSelector === 'Static') && (
              <div className="sm:col-span-2">
                <div className="mb-1">
                  <FieldLabel
                    label={`Target ${effect.type}`}
                    tooltip={`Choose which ${effect.type} definition to use, or click + New to create one right now.`}
                  />
                </div>
                <div className="flex gap-1.5">
                  <div className="min-w-0 flex-1">
                    <SearchableSelect
                      options={[
                        { value: '', label: `-- Select ${effect.type} --` },
                        ...elementPool.map((item) => ({
                          value: item.id,
                          label: item.name,
                          subtitle: item.id,
                          keywords: `${item.title ?? ''} ${item.text ?? ''}`,
                        })),
                      ]}
                      value={effect.entityId ?? ''}
                      onChange={(val) => onChange({ ...effect, entityId: val })}
                      placeholder={`-- Select ${effect.type} --`}
                      searchPlaceholder={`Search ${effect.type.toLowerCase()}s...`}
                    />
                  </div>
                  {onCreateLinkedEntity && targetCollection && (
                    <button
                      type="button"
                      onClick={() =>
                        onCreateLinkedEntity(targetCollection, (newId) =>
                          onChange({ ...effect, entityId: newId })
                        )
                      }
                      className="flex items-center gap-1 rounded-lg border border-teal-500/40 bg-teal-500/15 px-2.5 py-1.5 text-xs font-medium text-teal-300 hover:bg-teal-500/25"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      New
                    </button>
                  )}
                </div>
              </div>
            )}

            {(effect.elementSelector === 'StoredInCaster' ||
              effect.elementSelector === 'StoredInTarget' ||
              effect.elementSelector === 'StoredInCasterByDecision' ||
              effect.elementSelector === 'StoredInTargetByDecision') && (
              <div className="sm:col-span-2">
                <div className="mb-1">
                  <FieldLabel
                    label="Storage Container Element (optional)"
                    tooltip="Pick the specific Element whose stored entries will be read (leave blank for the first active container matching the selector)."
                  />
                </div>
                <SearchableSelect
                  options={[
                    { value: '', label: '(First Active Container)' },
                    ...[...db.buffs, ...db.barriers, ...db.items, ...db.fields].map((item) => ({
                      value: item.id,
                      label: item.name,
                      subtitle: `${item.category} · ${item.id}`,
                    })),
                  ]}
                  value={effect.entityId ?? ''}
                  onChange={(val) => onChange({ ...effect, entityId: val || undefined })}
                  placeholder="(First Active Container)"
                  searchPlaceholder="Search elements..."
                />
              </div>
            )}

            {effect.type !== 'Minion' &&
              (effect.durationFormula && contextMode !== 'reaction' ? (
                <div className="space-y-1.5 sm:col-span-2 lg:col-span-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-fuchsia-300">
                      Formula-Driven Extra Duration (turns)
                    </span>
                    <button
                      type="button"
                      onClick={() => onChange({ ...effect, durationFormula: undefined })}
                      className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800"
                    >
                      Switch to Flat Turns
                    </button>
                  </div>
                  <ValueFormulaEditor
                    value={effect.durationFormula}
                    db={db}
                    label="Extra Duration Formula"
                    onChange={(f) => onChange({ ...effect, durationFormula: f })}
                  />
                </div>
              ) : (
                <div className="space-y-1">
                  <QuickNumberInput
                    label="Extra Duration (turns)"
                    tooltip="Extra turns added on top of the Element's base Duration when applied by this effect (e.g. Metamorphosis sets +4 turns on Demonic Form)."
                    value={effect.durationInTurns ?? 0}
                    presets={getPresetsFromDb(db).duration}
                    onChange={(nextVal) => onChange({ ...effect, durationInTurns: nextVal })}
                  />
                  {contextMode !== 'reaction' && (
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...effect,
                          durationFormula: {
                            mode: 'expr',
                            expression: 'decision',
                          },
                        })
                      }
                      className="w-full rounded-lg border border-fuchsia-500/35 bg-fuchsia-500/10 px-2 py-1 text-[10px] font-semibold text-fuchsia-300 hover:bg-fuchsia-500/20"
                      title="Use a Math Formula for Extra Duration (e.g. decision or element.stacks)"
                    >
                      fx Duration Formula
                    </button>
                  )}
                </div>
              ))}
          </>
        )}

        {/* Dynamic Effect Caster (Fields / Elements / Custom) */}
        {(contextMode === 'element' ||
          (effect.caster !== 'Caster' && effect.caster !== 'Self') ||
          Boolean(effect.casterFilterDefId)) && (
          <div className="space-y-1.5">
            <div>
              <div className="mb-1">
                <FieldLabel
                  label={
                    elementCategory === 'Field'
                      ? effect.operation === 'Steal'
                        ? 'Effect Caster (Drains TO — Field Owner by default)'
                        : 'Effect Caster (Field Owner by default)'
                      : effect.operation === 'Steal'
                      ? 'Effect Caster (Drains TO)'
                      : 'Effect Caster'
                  }
                  tooltip={
                    elementCategory === 'Field'
                      ? "Who acts as the source/beneficiary of this Field effect. 'Caster' / 'Self' resolves to the Owner of the Field (whoever established or last Claimed/Stole it). For draining to a specific minion like Bulb, set AllAlliedMinions + filter Bulb."
                      : 'Who acts as the source/beneficiary of this effect (e.g. for Field periodic Life Drains, set AllAlliedMinions + filter Bulb so the Bulb drains HP from everyone).'
                  }
                />
              </div>
              <select
                value={effect.caster}
                onChange={(e) => onChange({ ...effect, caster: e.target.value as TargetResolver })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
              >
                {TARGET_RESOLVERS.map((tr) => (
                  <option key={tr.value} value={tr.value}>
                    [{tr.group}] {tr.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-0.5 block text-[11px] font-medium text-slate-400">
                Filter Caster by Unit ID (optional)
              </label>
              <SearchableSelect
                options={[
                  { value: '', label: 'All Matched Units' },
                  ...db.minions.map((m) => ({
                    value: m.id,
                    label: m.name,
                    subtitle: `Minion · ${m.id}`,
                  })),
                  ...db.heroes.map((h) => ({
                    value: h.id,
                    label: h.name,
                    subtitle: `Hero · ${h.id}`,
                  })),
                ]}
                value={effect.casterFilterDefId ?? ''}
                onChange={(val) =>
                  onChange({ ...effect, casterFilterDefId: val ? val : undefined })
                }
                placeholder="All Matched Units"
                searchPlaceholder="Search minions or heroes..."
              />
            </div>
          </div>
        )}

        {/* Targeting */}
        <div className="space-y-1.5">
          <div>
            <div className="mb-1">
              <FieldLabel
                label={
                  elementCategory === 'Field'
                    ? effect.operation === 'Steal'
                      ? 'Effect Target (Drains FROM — Aim = Everyone)'
                      : 'Effect Target (Aim = Everyone)'
                    : effect.operation === 'Steal'
                    ? 'Effect Target (Drains FROM)'
                    : 'Effect Target'
                }
                tooltip={
                  elementCategory === 'Field'
                    ? "On Field periodic effects, 'Aim' hits every living combatant on the battlefield. Use another resolver (e.g. AllFoes) or a Unit ID filter to narrow it."
                    : 'Who receives this effect: Selected Aim, Self (caster), Area (AllFoes/AllAllies), Random, or Trigger Caster/Target inside reactive rules.'
                }
              />
            </div>
            <select
              value={effect.target}
              onChange={(e) => onChange({ ...effect, target: e.target.value as TargetResolver })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
            >
              {TARGET_RESOLVERS.map((tr) => (
                <option key={tr.value} value={tr.value}>
                  [{tr.group}] {tr.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-0.5 block text-[11px] font-medium text-slate-400">
              Filter Target by Unit ID (optional)
            </label>
            <SearchableSelect
              options={[
                { value: '', label: 'All Matched Units' },
                ...db.minions.map((m) => ({
                  value: m.id,
                  label: m.name,
                  subtitle: `Minion · ${m.id}`,
                })),
                ...db.heroes.map((h) => ({
                  value: h.id,
                  label: h.name,
                  subtitle: `Hero · ${h.id}`,
                })),
              ]}
              value={effect.targetFilterDefId ?? ''}
              onChange={(val) =>
                onChange({ ...effect, targetFilterDefId: val ? val : undefined })
              }
              placeholder="All Matched Units"
              searchPlaceholder="Search minions or heroes..."
            />
          </div>
        </div>

        {/* Directional flow summary for Status Steal / GiveAway */}
        {effect.type === 'Status' && (effect.operation === 'Steal' || effect.operation === 'GiveAway') && (() => {
          const resolveSummaryName = (resolver: TargetResolver, filterDefId?: string, isCasterSlot = false) => {
            if (elementCategory === 'Field' && isCasterSlot && !filterDefId && (resolver === 'Caster' || resolver === 'Self')) {
              return 'Field Owner (claimable)';
            }
            if (elementCategory === 'Field' && !isCasterSlot && resolver === 'Aim' && !filterDefId) {
              return 'Everyone';
            }
            const base = TARGET_RESOLVERS.find((t) => t.value === resolver)?.label ?? resolver;
            if (!filterDefId) return base;
            const unitName =
              db.minions.find((m) => m.id === filterDefId)?.name ??
              db.heroes.find((h) => h.id === filterDefId)?.name ??
              filterDefId;
            return `${base} (${unitName})`;
          };
          const fromLabel =
            effect.operation === 'Steal'
              ? resolveSummaryName(effect.target, effect.targetFilterDefId, false)
              : resolveSummaryName(effect.caster, effect.casterFilterDefId, true);
          const toLabel =
            effect.operation === 'Steal'
              ? resolveSummaryName(effect.caster, effect.casterFilterDefId, true)
              : resolveSummaryName(effect.target, effect.targetFilterDefId, false);
          const verb = effect.operation === 'Steal' ? 'Steals' : 'Gives Away';
          const statusLabel = (effect.statusKey ?? 'Current_Life').replace(/_/g, ' ');
          return (
            <div className="sm:col-span-2 lg:col-span-3 rounded-lg border border-fuchsia-500/35 bg-fuchsia-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-fuchsia-200">
              {verb} {statusLabel}: <span className="text-amber-200">FROM [{fromLabel}]</span>{' '}
              <span className="text-slate-400">→</span>{' '}
              <span className="text-emerald-200">TO [{toLabel}]</span>
            </div>
          );
        })()}

        {/* Accuracy */}
        <QuickNumberInput
          label="Accuracy (%)"
          tooltip="Rolled when this effect actually executes in the priority queue. If the 0–99 roll is >= Accuracy, the effect visibly Misses in combat."
          value={effect.accuracy}
          presets={getPresetsFromDb(db).accuracy}
          onChange={(nextVal) => onChange({ ...effect, accuracy: nextVal })}
        />

        {/* Include Chance / Weighted Pool (only in Action editor) */}
        {contextMode === 'action' && (
          <div className="space-y-1">
            <QuickNumberInput
              label={effect.absoluteChance ? 'Include Chance (%)' : 'Random Pool Weight'}
              tooltip="Rolled when the Action is cast (before execution) to decide whether this effect is included. In Independent % mode, each effect rolls its own 0–100% chance. In Weighted Pool mode, all pooled effects share ONE dice roll so exactly one outcome is picked proportionally to its weight (e.g. 25% Healthy Larva vs 75% Failed Larva)."
              value={effect.chance}
              presets={getPresetsFromDb(db).chance}
              onChange={(nextVal) => onChange({ ...effect, chance: nextVal })}
            />
            <select
              value={effect.absoluteChance ? 'abs' : 'pool'}
              onChange={(e) => onChange({ ...effect, absoluteChance: e.target.value === 'abs' })}
              title="Independent % rolls each effect separately; Weighted Pool picks 1 effect from the shared pool."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200"
            >
              <option value="abs">Independent % (Roll Separately)</option>
              <option value="pool">Weighted Pool (Pick 1 From Group)</option>
            </select>
          </div>
        )}

        {/* Effect-Level Decision Filter (only in Action editor when Skill uses Decisions) */}
        {contextMode === 'action' && decisionConfig && decisionConfig.mode !== 'none' && (
          <div>
            <div className="mb-1">
              <FieldLabel
                label="Decision Branch"
                tooltip="Run this effect unconditionally (Always), or only when the player picks a specific Skill Decision."
              />
            </div>
            <select
              value={effect.decisionBound}
              onChange={(e) => onChange({ ...effect, decisionBound: Number(e.target.value) })}
              className="w-full rounded-lg border border-indigo-500/40 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
            >
              <option value={0}>Always Runs (All Decisions)</option>
              {decisionConfig.mode === 'choices'
                ? (decisionConfig.options ?? []).map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      Only Choice #{opt.value}: {opt.label}
                    </option>
                  ))
                : [1, 2, 3, 4, 5].map((d) => (
                    <option key={d} value={d}>
                      Only Decision == #{d}
                    </option>
                  ))}
              {(decisionConfig.mode === 'number' || decisionConfig.mode === 'stored') && (
                <option value={-1}>Only Decision &gt; 1</option>
              )}
            </select>
          </div>
        )}

        {effect.type === 'Minion' && (effect.operation ?? 'Add') === 'Add' && (
          <div className="flex items-end pb-1">
            <label
              title="Override the spawned minion's Maximum and Current Life with this effect's evaluated intensity."
              className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200"
            >
              <input
                type="checkbox"
                checked={Boolean(effect.scaleMinionHpByIntensity)}
                onChange={(e) => onChange({ ...effect, scaleMinionHpByIntensity: e.target.checked })}
                className="rounded border-slate-600 bg-slate-950 text-amber-500"
              />
              <span>Scale Minion HP by Intensity</span>
            </label>
          </div>
        )}

        {(effect.type === 'Status' ||
          effect.type === 'Power' ||
          effect.type === 'Bonus' ||
          effect.type === 'Resistance' ||
          effect.type === 'Vulnerability') && (
          <div className="space-y-2 rounded-xl border border-emerald-500/25 bg-emerald-950/15 p-2.5 sm:col-span-2 lg:col-span-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-emerald-200">
              <input
                type="checkbox"
                checked={Boolean(effect.persistent)}
                onChange={(e) =>
                  onChange({
                    ...effect,
                    persistent: e.target.checked || undefined,
                  })
                }
                className="rounded border-slate-600 bg-slate-950 text-emerald-400"
              />
              <span>Persistent Across Battles (Adventure / Account Progression)</span>
            </label>
            {effect.persistent && (
              <div className="grid gap-2 sm:grid-cols-3">
                <div>
                  <label className="mb-0.5 block text-[10px] font-semibold text-slate-400">
                    Cap Bucket Key (optional)
                  </label>
                  <input
                    type="text"
                    value={effect.persistentKey ?? ''}
                    placeholder={effect.id}
                    onChange={(e) =>
                      onChange({
                        ...effect,
                        persistentKey: e.target.value.trim() || undefined,
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-white"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[10px] font-semibold text-slate-400">
                    Flat Total Cap (optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={effect.persistentCap ?? ''}
                    placeholder="Uncapped"
                    onChange={(e) =>
                      onChange({
                        ...effect,
                        persistentCap: e.target.value !== '' ? Math.max(0, Number(e.target.value) || 0) : undefined,
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-white"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[10px] font-semibold text-slate-400">
                    Cap Formula (e.g. 100 * rank)
                  </label>
                  <input
                    type="text"
                    value={
                      effect.persistentCapFormula?.mode === 'expr'
                        ? effect.persistentCapFormula.expression
                        : ''
                    }
                    placeholder="optional"
                    onChange={(e) => {
                      const raw = e.target.value;
                      onChange({
                        ...effect,
                        persistentCapFormula: raw.trim()
                          ? { mode: 'expr', expression: raw }
                          : undefined,
                      });
                    }}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-white"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Plain-English Live Preview */}
      <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-xs text-emerald-300">
        <RichEntityText text={describeEffect(effect, db)} db={db} />
      </div>
    </div>
  );
}
