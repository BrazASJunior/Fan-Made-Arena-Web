import { Plus, RotateCcw, ShieldAlert, Trash2 } from 'lucide-react';
import { evaluateActionBalance } from '../../engine/balance';
import { isExplicitIcon, resolveActionIcon } from '../../engine/decisions';
import { getPresetsFromDb } from '../../engine/presets';
import {
  ACTION_TAXONOMY,
  getBlockingTaxonomy,
  TARGET_RESOLVERS,
} from '../../engine/taxonomy';
import type {
  ActionClass,
  ActionDefinition,
  ConditionOperator,
  EffectDefinition,
  EntityCollection,
  GameDatabase,
  SkillDecisionConfig,
  SkillDef,
  TargetResolver,
  TraitDef,
} from '../../types/game';
import { AssetImg } from '../common/AssetImg';
import { BalanceMeter } from './BalanceMeter';
import { EffectBlockEditor } from './EffectBlockEditor';
import { FieldLabel, QuickNumberInput } from './QuickNumberInput';
import { ValueFormulaEditor } from './ValueFormulaEditor';

interface ActionCardEditorProps {
  action: ActionDefinition;
  db: GameDatabase;
  parentEntity?: SkillDef | TraitDef;
  decisionBounds?: number;
  decisionLabels?: string[];
  decisionConfig?: SkillDecisionConfig;
  onChange: (next: ActionDefinition) => void;
  onDelete?: () => void;
  onPickIcon?: () => void;
  onCreateLinkedEntity?: (collection: EntityCollection, assignToEffect: (newId: string) => void) => void;
}

export function createBlankEffect(order: number): EffectDefinition {
  return {
    id: `fx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: 'Damage',
    classification: 'Instant',
    order,
    absolutePriority: false,
    priority: 0,
    absoluteChance: true,
    chance: 100,
    accuracy: 100,
    caster: 'Caster',
    target: 'Aim',
    decisionBound: 0,
    intensity: 10,
    force: 'Slashing',
  };
}

export function ActionCardEditor({
  action,
  db,
  parentEntity,
  decisionBounds = 0,
  decisionLabels,
  decisionConfig,
  onChange,
  onDelete,
  onPickIcon,
  onCreateLinkedEntity,
}: ActionCardEditorProps) {
  const tax = ACTION_TAXONOMY[action.actionClass];
  const blocking = getBlockingTaxonomy(action.actionClass, action.actionType, action.actionStyle);
  const actionBalance = evaluateActionBalance(action, db, true);
  const presets = getPresetsFromDb(db);
  const resolvedIcon = resolveActionIcon(action, parentEntity);
  const hasExplicitActionIcon = isExplicitIcon(action.icon);

  const elementIconShortcuts = Array.from(
    new Map(
      action.effects
        .filter((e) => e.entityId && (e.type === 'Buff' || e.type === 'Barrier' || e.type === 'Item' || e.type === 'Field' || e.type === 'Minion'))
        .map((e) => {
          const found =
            e.type === 'Buff'
              ? db.buffs.find((x) => x.id === e.entityId)
              : e.type === 'Barrier'
              ? db.barriers.find((x) => x.id === e.entityId)
              : e.type === 'Item'
              ? db.items.find((x) => x.id === e.entityId)
              : e.type === 'Field'
              ? db.fields.find((x) => x.id === e.entityId)
              : db.minions.find((x) => x.id === e.entityId);
          return found && isExplicitIcon(found.icon)
            ? ([found.icon, { name: found.name, icon: found.icon }] as const)
            : null;
        })
        .filter((x): x is readonly [string, { name: string; icon: string }] => Boolean(x))
    ).values()
  ).slice(0, 3);

  const pooledEffects = action.effects.filter((e) => !e.absoluteChance);
  const totalWeight = pooledEffects.reduce((acc, e) => acc + Math.max(0, e.chance), 0);

  const handleClassChange = (nextClass: ActionClass) => {
    const info = ACTION_TAXONOMY[nextClass];
    onChange({
      ...action,
      actionClass: nextClass,
      actionType: info.types[0],
      actionStyle: info.styles[0],
    });
  };

  const moveEffect = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= action.effects.length) return;
    const copy = [...action.effects];
    const [removed] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, removed);
    onChange({
      ...action,
      effects: copy.map((e, i) => ({ ...e, order: i })),
    });
  };

  return (
    <div className="rounded-2xl border border-slate-700 bg-slate-900/75 p-4 shadow-md">
      {/* Action Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-3">
          <div className="flex flex-col items-center gap-1">
            <div className="relative">
              <button
                type="button"
                onClick={onPickIcon}
                className="group relative h-12 w-12 overflow-hidden rounded-xl border border-slate-600 hover:border-amber-400"
                title={
                  hasExplicitActionIcon
                    ? 'Change Action Icon (Custom)'
                    : 'Change Action Icon (Currently Inherited from Decision/Skill)'
                }
              >
                <AssetImg src={resolvedIcon} alt={action.name} className="h-full w-full object-cover" />
                {!hasExplicitActionIcon && (
                  <span className="absolute inset-x-0 bottom-0 bg-slate-950/75 py-px text-[8px] font-semibold uppercase tracking-wide text-slate-300">
                    Inherit
                  </span>
                )}
              </button>
              {hasExplicitActionIcon && (
                <button
                  type="button"
                  onClick={() => onChange({ ...action, icon: '' })}
                  title="Reset to inherit icon from Decision / Skill"
                  className="absolute -right-1.5 -top-1.5 rounded-full border border-slate-600 bg-slate-950 p-0.5 text-slate-300 shadow hover:border-amber-400 hover:text-amber-300"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                </button>
              )}
            </div>
            {elementIconShortcuts.length > 0 && (
              <div className="flex items-center gap-1">
                {elementIconShortcuts.map((sc) => (
                  <button
                    key={sc.icon}
                    type="button"
                    onClick={() => onChange({ ...action, icon: sc.icon })}
                    title={`Use ${sc.name}'s image as Action icon`}
                    className={`h-5 w-5 overflow-hidden rounded border transition ${
                      action.icon === sc.icon
                        ? 'border-amber-400 ring-1 ring-amber-400/50'
                        : 'border-slate-700 opacity-75 hover:border-amber-300 hover:opacity-100'
                    }`}
                  >
                    <AssetImg src={sc.icon} alt={sc.name} className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            <input
              type="text"
              value={action.name}
              onChange={(e) => onChange({ ...action, name: e.target.value })}
              placeholder="Action Name"
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-sm font-semibold text-white focus:border-amber-400 focus:outline-none"
            />
            <p className="mt-0.5 text-[11px] text-slate-400">{tax.description}</p>
          </div>
        </div>

        {onDelete && (
          <button
            type="button"
            onClick={onDelete}
            className="flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Remove Action
          </button>
        )}
      </div>

      {/* 3-Axis Taxonomy Picker */}
      <div className="mb-4 grid gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-400">1. Action Class</label>
          <div className="flex gap-1">
            {(['Attack', 'Technique', 'Ability'] as const).map((cls) => (
              <button
                key={cls}
                type="button"
                onClick={() => handleClassChange(cls)}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                  action.actionClass === cls
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {cls}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-400">2. Subtype</label>
          <div className="flex gap-1">
            {tax.types.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onChange({ ...action, actionType: t })}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                  action.actionType === t
                    ? 'bg-indigo-500 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-400">3. Style</label>
          <div className="flex gap-1">
            {tax.styles.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onChange({ ...action, actionStyle: s })}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                  action.actionStyle === s
                    ? 'bg-teal-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* Live Counterplay / Blocking Callout */}
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-2.5 text-[11px] sm:col-span-3">
          <span className="flex items-center gap-1 font-semibold text-amber-300">
            <ShieldAlert className="h-3.5 w-3.5" />
            Counterplay:
          </span>
          <span className="text-slate-400">Denied by:</span>
          {blocking.denials.map((d) => (
            <span key={d} className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-300">
              {d}
            </span>
          ))}
          <span className="ml-1 text-slate-400">Blocked by:</span>
          {blocking.protections.map((p) => (
            <span key={p} className="rounded bg-sky-500/15 px-1.5 py-0.5 text-sky-300">
              {p}
            </span>
          ))}
        </div>
      </div>

      {/* Execution & Targeting Settings */}
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {action.castTimeFormula ? (
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-fuchsia-300">
                Formula-Driven Casting Time (ATB)
              </span>
              <button
                type="button"
                onClick={() => onChange({ ...action, castTimeFormula: undefined })}
                className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800"
              >
                Switch to Flat Cast Time
              </button>
            </div>
            <ValueFormulaEditor
              value={action.castTimeFormula}
              db={db}
              label="Casting Time Formula"
              onChange={(f) => onChange({ ...action, castTimeFormula: f })}
            />
          </div>
        ) : (
          <div className="space-y-1">
            <QuickNumberInput
              label="Casting Time (ATB)"
              tooltip="ATB Cast Bar duration after a Hero's Momentum reaches 1000 (0 = Instant, 250 = Quick, 500 = Normal, 1000 = Heavy, 2000 = Massive). Fills at Character Speed."
              value={action.castTime ?? 500}
              presets={presets.priority}
              onChange={(nextVal) =>
                onChange({ ...action, castTime: Math.max(0, nextVal), priority: nextVal <= 0 ? 500 : nextVal <= 250 ? 200 : nextVal <= 500 ? 100 : nextVal <= 1000 ? 50 : 10 })
              }
            />
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...action,
                  castTimeFormula: {
                    mode: 'expr',
                    expression: `${action.castTime ?? 500} - decision * 50`,
                  },
                })
              }
              className="w-full rounded-lg border border-fuchsia-500/35 bg-fuchsia-500/10 px-2 py-1 text-[10px] font-semibold text-fuchsia-300 hover:bg-fuchsia-500/20"
              title="Use a Math Formula for Casting Time (e.g. 500 - decision * 50)"
            >
              fx Cast Time Formula
            </button>
          </div>
        )}
        <div>
          <div className="mb-1">
            <FieldLabel
              label="Action Caster"
              tooltip="Who performs this action (normally Self = the Hero/Minion using the skill)."
            />
          </div>
          <select
            value={action.caster}
            onChange={(e) => onChange({ ...action, caster: e.target.value as TargetResolver })}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
          >
            {TARGET_RESOLVERS.map((tr) => (
              <option key={tr.value} value={tr.value}>
                {tr.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <div className="mb-1">
            <FieldLabel
              label="Action Target"
              tooltip="Who receives this action (Selected Aim, Self, AllFoes, AllAllies, Random, etc.)."
            />
          </div>
          <select
            value={action.target}
            onChange={(e) => onChange({ ...action, target: e.target.value as TargetResolver })}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
          >
            {TARGET_RESOLVERS.map((tr) => (
              <option key={tr.value} value={tr.value}>
                {tr.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <div className="mb-1">
            <FieldLabel
              label="Sequence Count"
              tooltip="Runs this action N sequential times at castTime, 2×castTime, …, N×castTime (total cast time = N × castTime). Affected by sequence modifiers like Obsessed / Grumpy / Stubborn."
            />
          </div>
          {action.sequenceCountFormula ? (
            <div className="space-y-1.5">
              <ValueFormulaEditor
                value={action.sequenceCountFormula}
                db={db}
                label="Sequence Count Formula"
                onChange={(f) => onChange({ ...action, sequenceCountFormula: f })}
              />
              <button
                type="button"
                onClick={() => onChange({ ...action, sequenceCountFormula: undefined })}
                className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800"
              >
                Switch to Fixed Count
              </button>
            </div>
          ) : (
            <div className="space-y-1">
              <input
                type="number"
                min={1}
                max={50}
                value={action.sequenceCount ?? 1}
                onChange={(e) => {
                  const n = Math.max(1, Math.min(50, Math.floor(Number(e.target.value) || 1)));
                  onChange({ ...action, sequenceCount: n === 1 ? undefined : n });
                }}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
              />
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...action,
                    sequenceCountFormula: { mode: 'expr', expression: 'floor(caster.maxHp / 10)' },
                  })
                }
                className="w-full rounded-lg border border-fuchsia-500/35 bg-fuchsia-500/10 px-2 py-1 text-[10px] font-semibold text-fuchsia-300 hover:bg-fuchsia-500/20"
                title="Use a Math Formula for Sequence Count (e.g. floor(caster.maxHp / 10))"
              >
                fx Sequence Count Formula
              </button>
              {(action.sequenceCount ?? 1) > 1 && (
                <p className="mt-1 text-[10px] text-amber-300">
                  Total cast: {(action.sequenceCount ?? 1) * (action.castTime ?? 500)} ({action.sequenceCount}×{action.castTime ?? 500})
                </p>
              )}
            </div>
          )}
        </div>
        <div>
          <div className="mb-1">
            <FieldLabel
              label="Decision Choice"
              tooltip="If the Skill has multiple Decisions, bind this Action to a specific choice or choose Always Runs."
            />
          </div>
          <select
            value={action.decisionBound}
            onChange={(e) => onChange({ ...action, decisionBound: Number(e.target.value) })}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
          >
            <option value={0}>Always Runs (No Choice Needed)</option>
            {decisionConfig?.mode === 'choices'
              ? (decisionConfig.options ?? []).map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    Choice #{opt.value} ({opt.label})
                  </option>
                ))
              : decisionBounds > 0
              ? Array.from({ length: decisionBounds }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    Choice #{d} {decisionLabels?.[d - 1] ? `(${decisionLabels[d - 1]})` : ''}
                  </option>
                ))
              : [1, 2, 3, 4, 5].map((d) => (
                  <option key={d} value={d}>
                    When Decision == #{d}
                  </option>
                ))}
            {(decisionConfig?.mode === 'number' || decisionConfig?.mode === 'stored') && (
              <option value={-1}>When Decision &gt; 1</option>
            )}
          </select>
        </div>
      </div>

      <div className="mb-4">
        <div className="mb-1">
          <FieldLabel
            label="Action Pre-Condition Expression (optional)"
            tooltip="If set, this Action only executes when Left Expr compared to Right Expr holds true. Leave Left Expr blank to always run."
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={action.condition?.leftExpr ?? ''}
            onChange={(e) => {
              const leftExpr = e.target.value;
              if (!leftExpr.trim()) {
                onChange({ ...action, condition: undefined });
                return;
              }
              onChange({
                ...action,
                condition: {
                  id: action.condition?.id ?? `cond_${action.id}`,
                  mode: 'expr',
                  property: action.condition?.property ?? 'EffectIntensity',
                  operator: action.condition?.operator ?? '>',
                  value: action.condition?.value ?? 0,
                  leftExpr,
                  rightExpr: action.condition?.rightExpr ?? '0',
                },
              });
            }}
            placeholder="Left expr (e.g. countMinions('minion_bulb', 'allies'))"
            className="min-w-[180px] flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-white"
          />
          {action.condition && (
            <>
              <select
                value={action.condition.operator}
                onChange={(e) =>
                  onChange({
                    ...action,
                    condition: {
                      ...action.condition!,
                      operator: e.target.value as ConditionOperator,
                    },
                  })
                }
                className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"
              >
                <option value="==">==</option>
                <option value="!=">!=</option>
                <option value=">">&gt;</option>
                <option value=">=">&gt;=</option>
                <option value="<">&lt;</option>
                <option value="<=">&lt;=</option>
              </select>
              <input
                type="text"
                value={action.condition.rightExpr ?? '0'}
                onChange={(e) =>
                  onChange({
                    ...action,
                    condition: {
                      ...action.condition!,
                      rightExpr: e.target.value,
                    },
                  })
                }
                placeholder="Right expr (e.g. 0)"
                className="w-28 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
              />
            </>
          )}
        </div>
      </div>

      <div className="mb-4">
        <BalanceMeter title="Action Balance" report={actionBalance} compact />
      </div>

      {/* Weighted Pool Bar if applicable */}
      {pooledEffects.length > 0 && totalWeight > 0 && (
        <div className="mb-3 rounded-xl border border-purple-500/30 bg-purple-950/20 p-2.5 text-xs text-purple-200">
          <div className="mb-1 font-semibold">
            Weighted Random Pool (1 effect picked per cast, total weight = {totalWeight}):
          </div>
          <div className="flex flex-wrap gap-2">
            {pooledEffects.map((e, i) => (
              <span key={e.id} className="rounded bg-purple-500/20 px-2 py-0.5 text-[11px]">
                Effect #{action.effects.indexOf(e) + 1 || i + 1}: {Math.round((e.chance / totalWeight) * 100)}% ({e.chance}/{totalWeight})
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Effects List */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Effects ({action.effects.length})
          </h5>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...action,
                effects: [...action.effects, createBlankEffect(action.effects.length)],
              })
            }
            className="flex items-center gap-1 rounded-lg bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Effect
          </button>
        </div>

        {action.effects.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-700 p-4 text-center text-xs text-slate-500">
            No effects yet. Click "Add Effect" to deal damage, heal, apply buffs, deny, or summon minions.
          </p>
        ) : (
          action.effects.map((fx, idx) => (
            <EffectBlockEditor
              key={fx.id}
              effect={fx}
              index={idx}
              total={action.effects.length}
              db={db}
              contextMode="action"
              decisionConfig={decisionConfig}
              onChange={(nextFx) => {
                const copy = [...action.effects];
                copy[idx] = nextFx;
                onChange({ ...action, effects: copy });
              }}
              onMove={(dir) => moveEffect(idx, dir)}
              onDelete={() => {
                const copy = action.effects.filter((_, i) => i !== idx).map((e, i) => ({ ...e, order: i }));
                onChange({ ...action, effects: copy });
              }}
              onCreateLinkedEntity={onCreateLinkedEntity}
            />
          ))
        )}
      </div>
    </div>
  );
}
