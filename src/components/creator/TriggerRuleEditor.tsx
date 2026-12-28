import { Plus, Sparkles, Trash2, Zap } from 'lucide-react';
import { RichEntityText } from '../common/RichEntityText';
import { describeTriggerRule } from '../../engine/describe';
import {
  ALL_FORCES,
  ALL_PROTECTIONS,
  TARGET_RESOLVERS,
  TRIGGER_EVENT_SEMANTICS,
  TRIGGER_GROUPS,
} from '../../engine/taxonomy';
import type {
  ActionClass,
  ConditionOperator,
  ConditionProperty,
  DynamicValueBinding,
  EffectType,
  EntityCollection,
  Force,
  GameDatabase,
  MetaEffectPatch,
  Protection,
  TargetResolver,
  TriggerCondition,
  TriggerEvent,
  TriggerReaction,
  TriggerRule,
} from '../../types/game';
import { ActionCardEditor, createBlankEffect } from './ActionCardEditor';
import { EffectBlockEditor } from './EffectBlockEditor';
import { ValueFormulaEditor } from './ValueFormulaEditor';

interface TriggerRuleEditorProps {
  triggers: TriggerRule[];
  db: GameDatabase;
  onChange: (next: TriggerRule[]) => void;
  onCreateLinkedEntity?: (collection: EntityCollection, assignToEffect: (newId: string) => void) => void;
}

const CONDITION_PROPERTIES: Array<{ value: ConditionProperty; label: string }> = [
  { value: 'EffectType', label: 'Triggering Effect Type' },
  { value: 'EffectStatusKey', label: 'Triggering Status Key' },
  { value: 'EffectForce', label: 'Triggering Force' },
  { value: 'EffectOperation', label: 'Triggering Operation' },
  { value: 'EffectIntensity', label: 'Triggering Intensity' },
  { value: 'ActionClass', label: 'Action Class (Attack/Technique/Ability)' },
  { value: 'ActionType', label: 'Action Subtype' },
  { value: 'ActionStyle', label: 'Action Style' },
  { value: 'TargetIsSelf', label: 'Target Is Self (true/false)' },
  { value: 'CasterIsAlly', label: 'Caster Is Ally (true/false)' },
  { value: 'TargetHasBuff', label: 'Target Has Buff' },
  { value: 'HolderHasBuff', label: 'Holder Has Buff' },
  { value: 'ElementCharges', label: 'This Element Stacks' },
  { value: 'SourceElementId', label: 'Source Element ID' },
];

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

const PATCH_EFFECT_TYPES: EffectType[] = [
  'Damage',
  'Heal',
  'Buff',
  'Barrier',
  'Item',
  'Field',
  'Minion',
  'Denial',
  'Protection',
  'Power',
  'Bonus',
  'Resistance',
  'Vulnerability',
  'Status',
];

function MetaPatchFields({
  mode,
  patch,
  db,
  onChange,
}: {
  mode: 'mutate' | 'clone';
  patch: MetaEffectPatch;
  db: GameDatabase;
  onChange: (next: MetaEffectPatch) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="mb-1 block text-[11px] text-slate-400">Override Effect Type</label>
          <select
            value={patch.type ?? ''}
            onChange={(e) =>
              onChange({
                ...patch,
                type: e.target.value ? (e.target.value as EffectType) : undefined,
              })
            }
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
          >
            <option value="">(Keep original)</option>
            {PATCH_EFFECT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] text-slate-400">Override Force</label>
          <select
            value={patch.force ?? ''}
            onChange={(e) =>
              onChange({
                ...patch,
                force: e.target.value ? (e.target.value as Force) : undefined,
              })
            }
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
          >
            <option value="">(Keep original)</option>
            {ALL_FORCES.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] text-slate-400">
            {mode === 'clone' ? 'Clone Target' : 'Redirect Target'}
          </label>
          <select
            value={patch.target ?? ''}
            onChange={(e) =>
              onChange({
                ...patch,
                target: e.target.value ? (e.target.value as TargetResolver) : undefined,
              })
            }
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
          >
            <option value="">(Keep original)</option>
            {TARGET_RESOLVERS.map((tr) => (
              <option key={tr.value} value={tr.value}>
                {tr.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] text-slate-400">Override Caster</label>
          <select
            value={patch.caster ?? ''}
            onChange={(e) =>
              onChange({
                ...patch,
                caster: e.target.value ? (e.target.value as TargetResolver) : undefined,
              })
            }
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
          >
            <option value="">(Keep original)</option>
            {TARGET_RESOLVERS.map((tr) => (
              <option key={tr.value} value={tr.value}>
                {tr.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-[11px] text-slate-400">Intensity Override</label>
          <select
            value={patch.intensityFormula ? patch.intensityOperation ?? 'set' : ''}
            onChange={(e) => {
              const val = e.target.value;
              if (!val) {
                onChange({ ...patch, intensityFormula: undefined, intensityOperation: undefined });
              } else {
                onChange({
                  ...patch,
                  intensityOperation: val as 'add' | 'multiplyPercent' | 'set',
                  intensityFormula: patch.intensityFormula ?? {
                    mode: 'flat',
                    value: val === 'multiplyPercent' ? 50 : 10,
                  },
                });
              }
            }}
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
          >
            <option value="">(Keep original)</option>
            <option value="multiplyPercent">Scale by %</option>
            <option value="add">Add / Subtract Formula</option>
            <option value="set">Overwrite To Formula</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] text-slate-400">Priority Offset</label>
          <input
            type="number"
            value={patch.priorityDelta ?? 0}
            onChange={(e) => {
              const n = Number(e.target.value) || 0;
              onChange({ ...patch, priorityDelta: n === 0 ? undefined : n });
            }}
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
          />
        </div>

        {mode === 'mutate' ? (
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Action Class / Cancel</label>
            <div className="flex items-center gap-2">
              <select
                value={patch.actionClass ?? ''}
                onChange={(e) =>
                  onChange({
                    ...patch,
                    actionClass: e.target.value ? (e.target.value as ActionClass) : undefined,
                  })
                }
                className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
              >
                <option value="">(Keep Class)</option>
                <option value="Attack">Attack</option>
                <option value="Technique">Technique</option>
                <option value="Ability">Ability</option>
              </select>
              <label className="flex items-center gap-1 text-xs text-rose-300">
                <input
                  type="checkbox"
                  checked={Boolean(patch.cancel)}
                  onChange={(e) => onChange({ ...patch, cancel: e.target.checked || undefined })}
                  className="rounded border-slate-600 bg-slate-900 text-rose-500"
                />
                Cancel
              </label>
            </div>
          </div>
        ) : (
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Accuracy % Override</label>
            <input
              type="number"
              min={1}
              max={100}
              placeholder="(Keep)"
              value={patch.accuracy ?? ''}
              onChange={(e) =>
                onChange({
                  ...patch,
                  accuracy: e.target.value === '' ? undefined : Number(e.target.value),
                })
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
            />
          </div>
        )}
      </div>

      {patch.intensityFormula && (
        <ValueFormulaEditor
          label="Override Intensity Formula"
          value={patch.intensityFormula}
          db={db}
          onChange={(f) => onChange({ ...patch, intensityFormula: f })}
        />
      )}
    </div>
  );
}

export function TriggerRuleEditor({
  triggers,
  db,
  onChange,
  onCreateLinkedEntity,
}: TriggerRuleEditorProps) {
  const addRecipe = (
    preset:
      | 'lifesteal'
      | 'thorns'
      | 'maxhp_heal'
      | 'stack_on_dmg'
      | 'ignore_prot'
      | 'boost_dmg'
      | 'reflect_50'
      | 'fire_to_heal'
      | 'echo_foe'
      | 'copy_dispelled'
      | 'missing_hp_exec'
      | 'track_turn_dmg'
      | 'melee_retribution'
  ) => {
    let rule: TriggerRule;
    if (preset === 'lifesteal') {
      rule = {
        id: makeId('trig'),
        label: 'Lifesteal on Damage',
        event: 'DealingLifeDamage',
        conditions: [],
        reactions: [
          {
            kind: 'dispatchEffect',
            intensityFormula: { mode: 'scaled', source: 'TriggerIntensity', percent: 25, scaleByElementCharges: true },
            effect: {
              ...createBlankEffect(0),
              type: 'Heal',
              force: 'Soul',
              caster: 'Self',
              target: 'Self',
              intensity: 0,
            },
          },
        ],
      };
    } else if (preset === 'thorns') {
      rule = {
        id: makeId('trig'),
        label: 'Thorns Counter-Damage',
        event: 'TakingLifeDamage',
        conditions: [],
        reactions: [
          {
            kind: 'dispatchEffect',
            effect: {
              ...createBlankEffect(0),
              type: 'Damage',
              force: 'Piercing',
              caster: 'Self',
              target: 'TriggerCaster',
              intensity: 5,
            },
          },
        ],
      };
    } else if (preset === 'maxhp_heal') {
      rule = {
        id: makeId('trig'),
        label: 'Heal on Max Life Gain',
        event: 'BeingStatused',
        conditions: [
          { id: makeId('cond'), property: 'EffectStatusKey', operator: '==', value: 'Maximum_Life' },
          { id: makeId('cond'), property: 'EffectIntensity', operator: '>', value: 0 },
        ],
        reactions: [
          {
            kind: 'dispatchEffect',
            intensityFormula: { mode: 'scaled', source: 'TriggerIntensity', percent: 100 },
            effect: {
              ...createBlankEffect(0),
              type: 'Heal',
              force: 'Flesh',
              caster: 'Self',
              target: 'Self',
              intensity: 0,
            },
          },
        ],
      };
    } else if (preset === 'stack_on_dmg') {
      rule = {
        id: makeId('trig'),
        label: 'Apply Buff on Damage',
        event: 'DealingLifeDamage',
        conditions: [],
        reactions: [
          {
            kind: 'dispatchEffect',
            intensityFormula: { mode: 'scaled', source: 'TriggerIntensity', percent: 10 },
            effect: {
              ...createBlankEffect(0),
              type: 'Buff',
              operation: 'Add',
              elementSelector: 'Static',
              entityId: db.buffs[0]?.id,
              caster: 'Self',
              target: 'TriggerTarget',
              intensity: 1,
            },
          },
        ],
      };
    } else if (preset === 'ignore_prot') {
      rule = {
        id: makeId('trig'),
        label: 'Pierce Protection (True Sight)',
        event: 'ProjectingAction',
        conditions: [],
        reactions: [{ kind: 'ignoreProtection', protection: 'Hiding' }],
      };
    } else if (preset === 'boost_dmg') {
      rule = {
        id: makeId('trig'),
        label: 'Empower Incoming/Outgoing Action',
        event: 'ProjectingAction',
        conditions: [],
        reactions: [
          {
            kind: 'modifyEventIntensity',
            operation: 'multiplyPercent',
            formula: { mode: 'flat', value: 150 },
          },
        ],
      };
    } else if (preset === 'reflect_50') {
      rule = {
        id: makeId('trig'),
        label: 'Reflect 50% Life Damage',
        event: 'TakingLifeDamage',
        conditions: [],
        reactions: [
          {
            kind: 'cloneTriggering',
            patch: {
              caster: 'Self',
              target: 'TriggerCaster',
              intensityOperation: 'multiplyPercent',
              intensityFormula: { mode: 'flat', value: 50 },
            },
          },
        ],
      };
    } else if (preset === 'fire_to_heal') {
      rule = {
        id: makeId('trig'),
        label: 'Absorb Fire Damage as Flesh Heal',
        event: 'TakingLifeDamage',
        conditions: [{ id: makeId('cond'), property: 'EffectForce', operator: '==', value: 'Fire' }],
        reactions: [
          {
            kind: 'mutateTriggering',
            patch: { type: 'Heal', force: 'Flesh' },
          },
        ],
      };
    } else if (preset === 'echo_foe') {
      rule = {
        id: makeId('trig'),
        label: 'Echo Effect onto Another Enemy (50%)',
        event: 'DealingLifeDamage',
        conditions: [],
        reactions: [
          {
            kind: 'cloneTriggering',
            patch: {
              target: 'RandomFoe',
              intensityOperation: 'multiplyPercent',
              intensityFormula: { mode: 'flat', value: 50 },
            },
          },
        ],
      };
    } else if (preset === 'copy_dispelled') {
      rule = {
        id: makeId('trig'),
        label: 'Copy Dispelled Buff',
        event: 'Dispelling',
        conditions: [],
        reactions: [
          {
            kind: 'dispatchEffect',
            dynamicBindings: { entityId: 'FromLastModified' },
            effect: {
              ...createBlankEffect(0),
              type: 'Buff',
              operation: 'Add',
              elementSelector: 'Static',
              caster: 'Self',
              target: 'Self',
              intensity: 1,
            },
          },
        ],
      };
    } else if (preset === 'missing_hp_exec') {
      rule = {
        id: makeId('trig'),
        label: 'Missing HP Execute Scaling',
        event: 'DealingLifeDamage',
        conditions: [],
        reactions: [
          {
            kind: 'mutateTriggering',
            patch: {
              intensityOperation: 'add',
              intensityFormula: { mode: 'expr', expression: 'floor(target.missingHp * 0.25)' },
            },
          },
        ],
      };
    } else if (preset === 'track_turn_dmg') {
      rule = {
        id: makeId('trig'),
        label: 'Track Damage Dealt This Turn (Add Periodic Meta Variable Reset)',
        event: 'DealingLifeDamage',
        conditions: [],
        reactions: [
          {
            kind: 'setVar',
            varKey: 'dmg',
            operation: 'add',
            formula: { mode: 'expr', expression: 'trigger.intensity' },
          },
        ],
      };
    } else {
      rule = {
        id: makeId('trig'),
        label: 'Melee Retribution Counter-Attack',
        event: 'BeingTargeted',
        conditions: [
          { id: makeId('cond'), property: 'ActionClass', operator: '==', value: 'Attack' },
          { id: makeId('cond'), property: 'ActionStyle', operator: '==', value: 'Melee' },
        ],
        reactions: [
          {
            kind: 'generateAction',
            casterTarget: 'Holder',
            aimTarget: 'TriggerCaster',
            action: {
              id: makeId('act'),
              name: 'Melee Retribution',
              icon: './assets/images/Empty.png',
              priority: 200,
              actionClass: 'Attack',
              actionType: 'Armed',
              actionStyle: 'Melee',
              caster: 'Self',
              target: 'Aim',
              decisionBound: 0,
              effects: [
                {
                  ...createBlankEffect(0),
                  type: 'Damage',
                  force: 'Slashing',
                  intensity: 10,
                },
              ],
            },
          },
        ],
      };
    }

    onChange([...triggers, rule]);
  };

  const addBlankRule = () => {
    onChange([
      ...triggers,
      {
        id: makeId('trig'),
        label: 'Custom Trigger',
        event: 'DealingLifeDamage',
        conditions: [],
        reactions: [
          {
            kind: 'dispatchEffect',
            effect: { ...createBlankEffect(0), target: 'TriggerTarget' },
          },
        ],
      },
    ]);
  };

  return (
    <div className="space-y-4">
      {/* Recipe Templates */}
      <div className="rounded-xl border border-indigo-500/30 bg-indigo-950/20 p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" />
            1-Click Trigger Recipes (or build custom below)
          </span>
          <button
            type="button"
            onClick={addBlankRule}
            className="flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            <Plus className="h-3.5 w-3.5" />
            Blank Trigger
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            ['lifesteal', '+ Lifesteal (% Damage)'],
            ['thorns', '+ Thorns Counter'],
            ['maxhp_heal', '+ Heal on Max HP Gain'],
            ['stack_on_dmg', '+ Stack Buff on Damage'],
            ['ignore_prot', '+ Ignore Protection'],
            ['boost_dmg', '+ Empower Action (+50%)'],
            ['reflect_50', '+ Reflect Damage (50%)'],
            ['fire_to_heal', '+ Convert Fire -> Heal'],
            ['echo_foe', '+ Echo onto Random Foe'],
            ['copy_dispelled', '+ Copy Dispelled Buff'],
            ['missing_hp_exec', '+ Missing HP Execute'],
            ['track_turn_dmg', '+ Track Turn Damage (Var)'],
            ['melee_retribution', '+ Melee Retribution Action'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => addRecipe(key as Parameters<typeof addRecipe>[0])}
              className="rounded-lg border border-indigo-500/30 bg-slate-900/90 px-2.5 py-1 text-[11px] font-medium text-indigo-200 hover:border-indigo-400 hover:bg-indigo-500/20"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {triggers.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-700 p-5 text-center text-xs text-slate-500">
          No reactive triggers yet. Pick a recipe above or click "Blank Trigger" to define WHEN → IF → THEN behavior!
        </p>
      ) : (
        triggers.map((rule, rIdx) => (
          <div key={rule.id} className="rounded-2xl border border-slate-700 bg-slate-900/80 p-4 shadow">
            {/* Header */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-amber-400" />
                <input
                  type="text"
                  value={rule.label ?? ''}
                  onChange={(e) => {
                    const copy = [...triggers];
                    copy[rIdx] = { ...rule, label: e.target.value };
                    onChange(copy);
                  }}
                  placeholder="Trigger Label (optional)"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-semibold text-white"
                />
              </div>
              <button
                type="button"
                onClick={() => onChange(triggers.filter((_, i) => i !== rIdx))}
                className="flex items-center gap-1 rounded-lg bg-rose-500/10 px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Rule
              </button>
            </div>

            {/* WHEN */}
            <div className="mb-3">
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-amber-400">
                WHEN this event happens:
              </label>
              <select
                value={rule.event}
                onChange={(e) => {
                  const copy = [...triggers];
                  copy[rIdx] = { ...rule, event: e.target.value as TriggerEvent };
                  onChange(copy);
                }}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              >
                {TRIGGER_GROUPS.map((grp) => (
                  <optgroup key={grp.group} label={grp.group}>
                    {grp.events.map((ev) => (
                      <option key={ev.event} value={ev.event}>
                        {ev.label} ({ev.event})
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>

              {(() => {
                const evMeta = TRIGGER_EVENT_SEMANTICS[rule.event];
                if (!evMeta) return null;
                return (
                  <div className="mt-2 flex flex-wrap gap-2 rounded-lg border border-amber-500/20 bg-amber-950/15 px-2.5 py-1.5 text-[11px] text-slate-300">
                    <span>
                      <strong className="text-amber-300">Trigger Caster:</strong> {evMeta.casterLabel}
                      {rule.event !== 'ActionGenerating' && !evMeta.passive && (
                        <span className="ml-1 text-emerald-300/90">(holder / yourself)</span>
                      )}
                    </span>
                    <span className="text-slate-600">·</span>
                    <span>
                      <strong className="text-amber-300">Trigger Target:</strong> {evMeta.targetLabel}
                      {rule.event !== 'ActionGenerating' && evMeta.passive && (
                        <span className="ml-1 text-emerald-300/90">(holder / yourself)</span>
                      )}
                    </span>
                    <span className="text-slate-600">·</span>
                    <span>
                      <strong className="text-amber-300">Trigger Value:</strong> {evMeta.valueLabel}
                    </span>
                  </div>
                );
              })()}

              <div className="mt-2.5 flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <label className="text-[11px] font-medium text-slate-400">Listener Scope:</label>
                  <select
                    value={rule.listenerScope ?? 'Holder'}
                    onChange={(e) => {
                      const copy = [...triggers];
                      copy[rIdx] = {
                        ...rule,
                        listenerScope: e.target.value as TriggerRule['listenerScope'],
                      };
                      onChange(copy);
                    }}
                    className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-white"
                  >
                    <option value="Holder">Holder Only</option>
                    <option value="Master">Master Only</option>
                    <option value="HolderAndMaster">Holder &amp; Master</option>
                  </select>
                </div>

                <label
                  title="Also fire this trigger when a temporary Buff/Barrier/Item fades and reverses its applied stat modifiers."
                  className="flex items-center gap-1.5 text-xs text-slate-300"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(rule.includeFadingReversals)}
                    onChange={(e) => {
                      const copy = [...triggers];
                      copy[rIdx] = { ...rule, includeFadingReversals: e.target.checked };
                      onChange(copy);
                    }}
                    className="rounded border-slate-600 bg-slate-950 text-amber-500"
                  />
                  <span>Include Fading Reversals</span>
                </label>
              </div>
            </div>

            {/* IF CONDITIONS */}
            <div className="mb-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                  IF all conditions match (optional):
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const nextCond: TriggerCondition = {
                      id: makeId('cond'),
                      property: 'EffectStatusKey',
                      operator: '==',
                      value: 'Maximum_Life',
                    };
                    const copy = [...triggers];
                    copy[rIdx] = { ...rule, conditions: [...rule.conditions, nextCond] };
                    onChange(copy);
                  }}
                  className="flex items-center gap-1 rounded bg-sky-500/20 px-2 py-0.5 text-[11px] font-medium text-sky-300 hover:bg-sky-500/30"
                >
                  <Plus className="h-3 w-3" />
                  Add Condition
                </button>
              </div>
              {rule.conditions.length === 0 ? (
                <p className="text-[11px] text-slate-500">No conditions — triggers every time {rule.event} fires.</p>
              ) : (
                <div className="space-y-2">
                  {rule.conditions.map((cond, cIdx) => (
                    <div key={cond.id} className="flex flex-wrap items-center gap-2">
                      <div className="flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-[10px]">
                        <button
                          type="button"
                          onClick={() => {
                            const copy = [...triggers];
                            const conds = [...rule.conditions];
                            conds[cIdx] = { ...cond, mode: 'property' };
                            copy[rIdx] = { ...rule, conditions: conds };
                            onChange(copy);
                          }}
                          className={`rounded px-1.5 py-0.5 font-semibold ${
                            (cond.mode ?? 'property') === 'property'
                              ? 'bg-sky-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Property
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const copy = [...triggers];
                            const conds = [...rule.conditions];
                            conds[cIdx] = {
                              ...cond,
                              mode: 'expr',
                              leftExpr: cond.leftExpr ?? 'caster.hp',
                              rightExpr: cond.rightExpr ?? 'target.hp',
                              operator: cond.operator === '==' ? '<' : cond.operator,
                            };
                            copy[rIdx] = { ...rule, conditions: conds };
                            onChange(copy);
                          }}
                          className={`rounded px-1.5 py-0.5 font-semibold ${
                            cond.mode === 'expr'
                              ? 'bg-fuchsia-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Formula
                        </button>
                      </div>

                      {cond.mode === 'expr' ? (
                        <>
                          <input
                            type="text"
                            value={cond.leftExpr ?? ''}
                            onChange={(e) => {
                              const copy = [...triggers];
                              const conds = [...rule.conditions];
                              conds[cIdx] = { ...cond, leftExpr: e.target.value };
                              copy[rIdx] = { ...rule, conditions: conds };
                              onChange(copy);
                            }}
                            placeholder="Left expr (e.g. caster.hp)"
                            className="min-w-[120px] flex-1 rounded-lg border border-fuchsia-500/40 bg-slate-900 px-2.5 py-1 font-mono text-xs text-white"
                          />
                          <select
                            value={cond.operator}
                            onChange={(e) => {
                              const copy = [...triggers];
                              const conds = [...rule.conditions];
                              conds[cIdx] = { ...cond, operator: e.target.value as ConditionOperator };
                              copy[rIdx] = { ...rule, conditions: conds };
                              onChange(copy);
                            }}
                            className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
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
                            value={cond.rightExpr ?? ''}
                            onChange={(e) => {
                              const copy = [...triggers];
                              const conds = [...rule.conditions];
                              conds[cIdx] = { ...cond, rightExpr: e.target.value };
                              copy[rIdx] = { ...rule, conditions: conds };
                              onChange(copy);
                            }}
                            placeholder="Right expr (e.g. target.hp)"
                            className="min-w-[120px] flex-1 rounded-lg border border-fuchsia-500/40 bg-slate-900 px-2.5 py-1 font-mono text-xs text-white"
                          />
                        </>
                      ) : (
                        <>
                          <select
                            value={cond.property}
                            onChange={(e) => {
                              const copy = [...triggers];
                              const conds = [...rule.conditions];
                              conds[cIdx] = { ...cond, property: e.target.value as ConditionProperty };
                              copy[rIdx] = { ...rule, conditions: conds };
                              onChange(copy);
                            }}
                            className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                          >
                            {CONDITION_PROPERTIES.map((cp) => (
                              <option key={cp.value} value={cp.value}>
                                {cp.label}
                              </option>
                            ))}
                          </select>
                          <select
                            value={cond.operator}
                            onChange={(e) => {
                              const copy = [...triggers];
                              const conds = [...rule.conditions];
                              conds[cIdx] = { ...cond, operator: e.target.value as ConditionOperator };
                              copy[rIdx] = { ...rule, conditions: conds };
                              onChange(copy);
                            }}
                            className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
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
                            value={String(cond.value)}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const parsed =
                                raw === 'true' ? true : raw === 'false' ? false : !Number.isNaN(Number(raw)) && raw.trim() !== '' ? Number(raw) : raw;
                              const copy = [...triggers];
                              const conds = [...rule.conditions];
                              conds[cIdx] = { ...cond, value: parsed };
                              copy[rIdx] = { ...rule, conditions: conds };
                              onChange(copy);
                            }}
                            className="min-w-[140px] flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-white"
                            placeholder="Value (e.g. Maximum_Life, 0, Fire)"
                          />
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const copy = [...triggers];
                          copy[rIdx] = {
                            ...rule,
                            conditions: rule.conditions.filter((_, i) => i !== cIdx),
                          };
                          onChange(copy);
                        }}
                        className="rounded p-1 text-rose-400 hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* THEN REACTIONS */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                  THEN execute these reactions:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const nextReact: TriggerReaction = {
                        kind: 'dispatchEffect',
                        effect: { ...createBlankEffect(0), target: 'TriggerTarget' },
                      };
                      const copy = [...triggers];
                      copy[rIdx] = { ...rule, reactions: [...rule.reactions, nextReact] };
                      onChange(copy);
                    }}
                    className="rounded bg-emerald-500/20 px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/30"
                  >
                    + Dispatch Effect
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextReact: TriggerReaction = {
                        kind: 'modifyEventIntensity',
                        operation: 'multiplyPercent',
                        formula: { mode: 'flat', value: 150 },
                      };
                      const copy = [...triggers];
                      copy[rIdx] = { ...rule, reactions: [...rule.reactions, nextReact] };
                      onChange(copy);
                    }}
                    className="rounded bg-purple-500/20 px-2.5 py-1 text-[11px] font-medium text-purple-300 hover:bg-purple-500/30"
                  >
                    + Scale Intensity
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextReact: TriggerReaction = {
                        kind: 'ignoreProtection',
                        protection: 'Hiding',
                      };
                      const copy = [...triggers];
                      copy[rIdx] = { ...rule, reactions: [...rule.reactions, nextReact] };
                      onChange(copy);
                    }}
                    className="rounded bg-sky-500/20 px-2.5 py-1 text-[11px] font-medium text-sky-300 hover:bg-sky-500/30"
                  >
                    + Ignore Protection
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextReact: TriggerReaction = {
                        kind: 'cancelEvent',
                        reason: 'Countered',
                      };
                      const copy = [...triggers];
                      copy[rIdx] = { ...rule, reactions: [...rule.reactions, nextReact] };
                      onChange(copy);
                    }}
                    className="rounded bg-rose-500/20 px-2.5 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/30"
                  >
                    + Cancel Event
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextReact: TriggerReaction = {
                        kind: 'redirectEvent',
                        newTarget: 'Holder',
                      };
                      const copy = [...triggers];
                      copy[rIdx] = { ...rule, reactions: [...rule.reactions, nextReact] };
                      onChange(copy);
                    }}
                    className="rounded bg-amber-500/20 px-2.5 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-500/30"
                  >
                    + Redirect Target
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextReact: TriggerReaction = {
                        kind: 'generateAction',
                        casterTarget: 'Holder',
                        aimTarget: 'TriggerCaster',
                        action: {
                          id: makeId('act'),
                          name: 'Triggered Action',
                          icon: './assets/images/Empty.png',
                          priority: 150,
                          actionClass: 'Attack',
                          actionType: 'Armed',
                          actionStyle: 'Melee',
                          caster: 'Self',
                          target: 'Aim',
                          decisionBound: 0,
                          effects: [createBlankEffect(0)],
                        },
                      };
                      const copy = [...triggers];
                      copy[rIdx] = { ...rule, reactions: [...rule.reactions, nextReact] };
                      onChange(copy);
                    }}
                    className="rounded bg-teal-500/20 px-2.5 py-1 text-[11px] font-medium text-teal-300 hover:bg-teal-500/30"
                  >
                    + Bonus Action
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextReact: TriggerReaction = {
                        kind: 'storageOp',
                        op: 'add',
                        source: 'TriggerTarget',
                      };
                      const copy = [...triggers];
                      copy[rIdx] = { ...rule, reactions: [...rule.reactions, nextReact] };
                      onChange(copy);
                    }}
                    className="rounded bg-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-600"
                  >
                    + Store Reference
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextReact: TriggerReaction = {
                        kind: 'mutateTriggering',
                        patch: { intensityOperation: 'multiplyPercent', intensityFormula: { mode: 'flat', value: 150 } },
                      };
                      const copy = [...triggers];
                      copy[rIdx] = { ...rule, reactions: [...rule.reactions, nextReact] };
                      onChange(copy);
                    }}
                    className="rounded bg-fuchsia-500/20 px-2.5 py-1 text-[11px] font-medium text-fuchsia-300 hover:bg-fuchsia-500/30"
                  >
                    + Modify Triggering
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextReact: TriggerReaction = {
                        kind: 'cloneTriggering',
                        patch: {
                          caster: 'Self',
                          target: 'TriggerCaster',
                          intensityOperation: 'multiplyPercent',
                          intensityFormula: { mode: 'flat', value: 50 },
                        },
                      };
                      const copy = [...triggers];
                      copy[rIdx] = { ...rule, reactions: [...rule.reactions, nextReact] };
                      onChange(copy);
                    }}
                    className="rounded bg-cyan-500/20 px-2.5 py-1 text-[11px] font-medium text-cyan-300 hover:bg-cyan-500/30"
                  >
                    + Clone &amp; Re-cast
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextReact: TriggerReaction = {
                        kind: 'logAnnouncement',
                        message: '{caster} triggered {element} on {target} ({value})!',
                      };
                      const copy = [...triggers];
                      copy[rIdx] = { ...rule, reactions: [...rule.reactions, nextReact] };
                      onChange(copy);
                    }}
                    className="rounded bg-slate-700/80 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-600"
                  >
                    + Narrate Log
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextReact: TriggerReaction = {
                        kind: 'setCharges',
                        operation: 'add',
                        formula: { mode: 'flat', value: 1 },
                      };
                      const copy = [...triggers];
                      copy[rIdx] = { ...rule, reactions: [...rule.reactions, nextReact] };
                      onChange(copy);
                    }}
                    className="rounded bg-orange-500/20 px-2.5 py-1 text-[11px] font-medium text-orange-300 hover:bg-orange-500/30"
                  >
                    + Set Stacks
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextReact: TriggerReaction = {
                        kind: 'setVar',
                        varKey: 'dmg',
                        operation: 'add',
                        formula: { mode: 'expr', expression: 'trigger.intensity' },
                      };
                      const copy = [...triggers];
                      copy[rIdx] = { ...rule, reactions: [...rule.reactions, nextReact] };
                      onChange(copy);
                    }}
                    className="rounded bg-violet-500/20 px-2.5 py-1 text-[11px] font-medium text-violet-300 hover:bg-violet-500/30"
                  >
                    + Set Variable
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextReact: TriggerReaction = {
                        kind: 'advanceQuest',
                        questKey: 'quest_progress',
                        threshold: 200,
                        rewardEffect: {
                          ...createBlankEffect(0),
                          type: 'Resistance',
                          operation: 'Add',
                          force: 'RandomAtomic',
                          target: 'Self',
                          intensity: 1,
                          canCrit: false,
                          persistent: true,
                          persistentKey: 'quest_reward',
                          persistentCapFormula: { mode: 'expr', expression: '100 * rank' },
                        },
                      };
                      const copy = [...triggers];
                      copy[rIdx] = { ...rule, reactions: [...rule.reactions, nextReact] };
                      onChange(copy);
                    }}
                    className="rounded bg-emerald-500/20 px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/30"
                  >
                    + Advance Quest
                  </button>
                </div>
              </div>

              {rule.reactions.map((react, kIdx) => {
                const updateReaction = (next: TriggerReaction) => {
                  const copy = [...triggers];
                  const reacts = [...rule.reactions];
                  reacts[kIdx] = next;
                  copy[rIdx] = { ...rule, reactions: reacts };
                  onChange(copy);
                };
                const removeReaction = () => {
                  const copy = [...triggers];
                  copy[rIdx] = { ...rule, reactions: rule.reactions.filter((_, i) => i !== kIdx) };
                  onChange(copy);
                };

                if (react.kind === 'dispatchEffect') {
                  return (
                    <div key={kIdx} className="space-y-2 rounded-xl border border-emerald-500/30 bg-slate-950/60 p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-emerald-300">Dispatch Triggered Effect</span>
                        <button type="button" onClick={removeReaction} className="text-xs text-rose-400 hover:underline">
                          Remove
                        </button>
                      </div>
                      <EffectBlockEditor
                        effect={react.effect}
                        index={kIdx}
                        total={rule.reactions.length}
                        db={db}
                        contextMode="reaction"
                        onChange={(nextFx) => updateReaction({ ...react, effect: nextFx })}
                        onCreateLinkedEntity={onCreateLinkedEntity}
                      />
                      <ValueFormulaEditor
                        label="Dynamic Intensity Formula (overrides flat intensity above)"
                        value={react.intensityFormula ?? { mode: 'flat', value: react.effect.intensity }}
                        db={db}
                        onChange={(f) =>
                          updateReaction({
                            ...react,
                            intensityFormula: f,
                            effect: f.mode === 'flat' ? { ...react.effect, intensity: f.value } : react.effect,
                          })
                        }
                      />
                      <details className="rounded-lg border border-fuchsia-500/25 bg-fuchsia-950/10 px-3 py-2 text-xs">
                        <summary className="cursor-pointer font-semibold text-fuchsia-300">
                          Dynamic Meta Bindings (Optional — inherit fields from Trigger / Last Modified / Storage)
                        </summary>
                        <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
                          <div>
                            <label className="mb-1 block text-[11px] text-slate-400">Element / Entity Binding</label>
                            <select
                              value={react.dynamicBindings?.entityId ?? ''}
                              onChange={(e) =>
                                updateReaction({
                                  ...react,
                                  dynamicBindings: {
                                    ...react.dynamicBindings,
                                    entityId: e.target.value ? (e.target.value as DynamicValueBinding) : undefined,
                                  },
                                })
                              }
                              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                            >
                              <option value="">Static (above)</option>
                              <option value="FromTrigger">From Triggering Effect</option>
                              <option value="FromLastModified">Last Modified Element</option>
                              <option value="FromStored">From Element Storage</option>
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] text-slate-400">Force Binding</label>
                            <select
                              value={react.dynamicBindings?.force ?? ''}
                              onChange={(e) =>
                                updateReaction({
                                  ...react,
                                  dynamicBindings: {
                                    ...react.dynamicBindings,
                                    force: e.target.value === 'FromTrigger' ? 'FromTrigger' : undefined,
                                  },
                                })
                              }
                              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                            >
                              <option value="">Static (above)</option>
                              <option value="FromTrigger">Inherit Trigger Force</option>
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] text-slate-400">Effect Type Binding</label>
                            <select
                              value={react.dynamicBindings?.type ?? ''}
                              onChange={(e) =>
                                updateReaction({
                                  ...react,
                                  dynamicBindings: {
                                    ...react.dynamicBindings,
                                    type: e.target.value === 'FromTrigger' ? 'FromTrigger' : undefined,
                                  },
                                })
                              }
                              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                            >
                              <option value="">Static (above)</option>
                              <option value="FromTrigger">Inherit Trigger Type</option>
                            </select>
                          </div>
                        </div>
                      </details>
                    </div>
                  );
                }

                if (react.kind === 'mutateTriggering') {
                  return (
                    <div key={kIdx} className="space-y-2.5 rounded-xl border border-fuchsia-500/40 bg-slate-950/60 p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-fuchsia-300">
                          Meta: Modify Triggering Effect / Action
                        </span>
                        <button type="button" onClick={removeReaction} className="text-xs text-rose-400 hover:underline">
                          Remove
                        </button>
                      </div>
                      <MetaPatchFields
                        mode="mutate"
                        patch={react.patch}
                        db={db}
                        onChange={(patch) => updateReaction({ ...react, patch })}
                      />
                    </div>
                  );
                }

                if (react.kind === 'cloneTriggering') {
                  return (
                    <div key={kIdx} className="space-y-2.5 rounded-xl border border-cyan-500/40 bg-slate-950/60 p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-cyan-300">
                          Meta: Clone Triggering Effect &amp; Re-cast
                        </span>
                        <button type="button" onClick={removeReaction} className="text-xs text-rose-400 hover:underline">
                          Remove
                        </button>
                      </div>
                      <MetaPatchFields
                        mode="clone"
                        patch={react.patch}
                        db={db}
                        onChange={(patch) => updateReaction({ ...react, patch })}
                      />
                    </div>
                  );
                }

                if (react.kind === 'logAnnouncement') {
                  return (
                    <div key={kIdx} className="space-y-2 rounded-xl border border-slate-600/60 bg-slate-950/60 p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-200">
                          Battle Log Announcement
                        </span>
                        <button type="button" onClick={removeReaction} className="text-xs text-rose-400 hover:underline">
                          Remove
                        </button>
                      </div>
                      <input
                        type="text"
                        value={react.message}
                        onChange={(e) => updateReaction({ ...react, message: e.target.value })}
                        placeholder="Tokens: {caster}, {target}, {value}, {element}"
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                  );
                }

                if (react.kind === 'modifyEventIntensity') {
                  return (
                    <div key={kIdx} className="space-y-2 rounded-xl border border-purple-500/30 bg-slate-950/60 p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-purple-300">Modify Triggering Event Intensity</span>
                        <button type="button" onClick={removeReaction} className="text-xs text-rose-400 hover:underline">
                          Remove
                        </button>
                      </div>
                      <select
                        value={react.operation}
                        onChange={(e) =>
                          updateReaction({ ...react, operation: e.target.value as 'add' | 'multiplyPercent' | 'set' })
                        }
                        className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                      >
                        <option value="multiplyPercent">Multiply by % (e.g. 150 = +50%)</option>
                        <option value="add">Add / Subtract Flat</option>
                        <option value="set">Overwrite To</option>
                      </select>
                      <ValueFormulaEditor
                        value={react.formula}
                        db={db}
                        onChange={(f) => updateReaction({ ...react, formula: f })}
                      />
                    </div>
                  );
                }

                if (react.kind === 'ignoreProtection') {
                  return (
                    <div key={kIdx} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/30 bg-slate-950/60 p-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-sky-300">Ignore Protection:</span>
                        <select
                          value={react.protection}
                          onChange={(e) => updateReaction({ ...react, protection: e.target.value as Protection | 'All' })}
                          className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-white"
                        >
                          <option value="All">All Protections</option>
                          {ALL_PROTECTIONS.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button type="button" onClick={removeReaction} className="text-xs text-rose-400 hover:underline">
                        Remove
                      </button>
                    </div>
                  );
                }

                if (react.kind === 'cancelEvent') {
                  return (
                    <div key={kIdx} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-slate-950/60 p-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-rose-300">Cancel Triggering Event — Reason:</span>
                        <input
                          type="text"
                          value={react.reason ?? ''}
                          onChange={(e) => updateReaction({ ...react, reason: e.target.value })}
                          className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-white"
                        />
                      </div>
                      <button type="button" onClick={removeReaction} className="text-xs text-rose-400 hover:underline">
                        Remove
                      </button>
                    </div>
                  );
                }

                if (react.kind === 'redirectEvent') {
                  return (
                    <div key={kIdx} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-slate-950/60 p-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-amber-300">Redirect Target To:</span>
                        <select
                          value={react.newTarget}
                          onChange={(e) =>
                            updateReaction({
                              ...react,
                              newTarget: e.target.value as 'Holder' | 'TriggerCaster' | 'TriggerTarget',
                            })
                          }
                          className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-white"
                        >
                          <option value="Holder">Element Holder</option>
                          <option value="TriggerCaster">Trigger Event Caster</option>
                          <option value="TriggerTarget">Trigger Event Target</option>
                        </select>
                      </div>
                      <button type="button" onClick={removeReaction} className="text-xs text-rose-400 hover:underline">
                        Remove
                      </button>
                    </div>
                  );
                }

                if (react.kind === 'generateAction') {
                  return (
                    <div key={kIdx} className="space-y-3 rounded-xl border border-teal-500/30 bg-slate-950/60 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-teal-300">Queue Extra Bonus Action</span>
                        <button type="button" onClick={removeReaction} className="text-xs text-rose-400 hover:underline">
                          Remove
                        </button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-[11px] text-slate-400">Action Caster</label>
                          <select
                            value={react.casterTarget}
                            onChange={(e) =>
                              updateReaction({
                                ...react,
                                casterTarget: e.target.value as 'Holder' | 'TriggerCaster' | 'TriggerTarget',
                              })
                            }
                            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                          >
                            <option value="Holder">Element Holder</option>
                            <option value="TriggerCaster">Trigger Event Caster</option>
                            <option value="TriggerTarget">Trigger Event Target</option>
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] text-slate-400">Action Aim Target</label>
                          <select
                            value={react.aimTarget}
                            onChange={(e) =>
                              updateReaction({
                                ...react,
                                aimTarget: e.target.value as 'Holder' | 'TriggerCaster' | 'TriggerTarget' | 'StoredTarget',
                              })
                            }
                            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                          >
                            <option value="TriggerCaster">Trigger Event Caster</option>
                            <option value="TriggerTarget">Trigger Event Target</option>
                            <option value="Holder">Element Holder</option>
                            <option value="StoredTarget">Stored Target in Element</option>
                          </select>
                        </div>
                      </div>
                      <ActionCardEditor
                        action={react.action}
                        db={db}
                        onChange={(nextAction) => updateReaction({ ...react, action: nextAction })}
                        onCreateLinkedEntity={onCreateLinkedEntity}
                      />
                    </div>
                  );
                }

                if (react.kind === 'storageOp') {
                  return (
                    <div key={kIdx} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700 bg-slate-950/60 p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-200">Element Storage:</span>
                        <select
                          value={react.op}
                          onChange={(e) =>
                            updateReaction({ ...react, op: e.target.value as 'add' | 'remove' })
                          }
                          className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-white"
                        >
                          <option value="add">Store</option>
                          <option value="remove">Pop Latest</option>
                        </select>
                        {react.op === 'add' && (
                          <select
                            value={react.source}
                            onChange={(e) =>
                              updateReaction({
                                ...react,
                                source: e.target.value as
                                  | 'TriggerCaster'
                                  | 'TriggerTarget'
                                  | 'TriggerElementId'
                                  | 'LastModifiedElement',
                              })
                            }
                            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-white"
                          >
                            <option value="TriggerTarget">Trigger Target</option>
                            <option value="TriggerCaster">Trigger Caster</option>
                            <option value="TriggerElementId">Trigger Element ID</option>
                            <option value="LastModifiedElement">Last Modified Element</option>
                          </select>
                        )}
                      </div>
                      <button type="button" onClick={removeReaction} className="text-xs text-rose-400 hover:underline">
                        Remove
                      </button>
                    </div>
                  );
                }

                if (react.kind === 'setCharges') {
                  return (
                    <div key={kIdx} className="space-y-2 rounded-xl border border-orange-500/30 bg-slate-950/60 p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-orange-300">Modify Element Stacks</span>
                        <button type="button" onClick={removeReaction} className="text-xs text-rose-400 hover:underline">
                          Remove
                        </button>
                      </div>
                      <select
                        value={react.operation}
                        onChange={(e) =>
                          updateReaction({ ...react, operation: e.target.value as 'add' | 'set' })
                        }
                        className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                      >
                        <option value="add">Add / Subtract Stacks</option>
                        <option value="set">Set Stacks To</option>
                      </select>
                      <ValueFormulaEditor
                        value={react.formula}
                        db={db}
                        onChange={(f) => updateReaction({ ...react, formula: f })}
                      />
                    </div>
                  );
                }

                if (react.kind === 'setVar') {
                  return (
                    <div key={kIdx} className="space-y-2.5 rounded-xl border border-violet-500/40 bg-slate-950/60 p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-violet-300">
                          Meta: Element Memory Variable
                        </span>
                        <button type="button" onClick={removeReaction} className="text-xs text-rose-400 hover:underline">
                          Remove
                        </button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-[11px] text-slate-400">Variable Key</label>
                          <input
                            type="text"
                            value={react.varKey}
                            onChange={(e) => updateReaction({ ...react, varKey: e.target.value })}
                            placeholder="dmg"
                            className="w-full rounded-lg border border-violet-500/30 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] text-slate-400">Operation</label>
                          <select
                            value={react.operation}
                            onChange={(e) =>
                              updateReaction({
                                ...react,
                                operation: e.target.value as 'set' | 'add' | 'subtract' | 'reset',
                                formula:
                                  e.target.value === 'reset'
                                    ? undefined
                                    : react.formula ?? { mode: 'expr', expression: 'trigger.intensity' },
                              })
                            }
                            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                          >
                            <option value="add">Add to Variable</option>
                            <option value="set">Set Variable To</option>
                            <option value="subtract">Subtract from Variable</option>
                            <option value="reset">Reset to 0</option>
                          </select>
                        </div>
                      </div>
                      {react.operation !== 'reset' && (
                        <ValueFormulaEditor
                          label="Variable Value Formula"
                          value={react.formula ?? { mode: 'expr', expression: 'trigger.intensity' }}
                          db={db}
                          onChange={(f) => updateReaction({ ...react, formula: f })}
                        />
                      )}
                    </div>
                  );
                }

                if (react.kind === 'advanceQuest') {
                  return (
                    <div key={kIdx} className="space-y-2.5 rounded-xl border border-emerald-500/40 bg-slate-950/60 p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-emerald-300">
                          Reaction #{kIdx + 1}: Advance Persistent Quest (Counter Carries Over Across Battles)
                        </span>
                        <button
                          type="button"
                          onClick={removeReaction}
                          className="text-rose-400 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-[11px] text-slate-400">Quest Counter Key</label>
                          <input
                            type="text"
                            value={react.questKey}
                            onChange={(e) => updateReaction({ ...react, questKey: e.target.value })}
                            placeholder="torrent_pressure"
                            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] text-slate-400">Threshold per Reward</label>
                          <input
                            type="number"
                            min={1}
                            value={react.threshold}
                            onChange={(e) =>
                              updateReaction({
                                ...react,
                                threshold: Math.max(1, Number(e.target.value) || 100),
                              })
                            }
                            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white"
                          />
                        </div>
                      </div>
                      <ValueFormulaEditor
                        label="Progress Amount Formula (optional — blank uses Trigger Intensity)"
                        value={react.amountFormula ?? { mode: 'expr', expression: 'trigger.intensity' }}
                        db={db}
                        onChange={(f) => updateReaction({ ...react, amountFormula: f })}
                      />
                      <div className="space-y-1">
                        <div className="text-[11px] font-semibold text-emerald-200">
                          Reward Effect (dispatched once per threshold crossed)
                        </div>
                        <EffectBlockEditor
                          effect={react.rewardEffect}
                          index={0}
                          total={1}
                          db={db}
                          contextMode="reaction"
                          allowedClasses={['Instant']}
                          onChange={(nextFx) => updateReaction({ ...react, rewardEffect: nextFx })}
                          onCreateLinkedEntity={onCreateLinkedEntity}
                        />
                      </div>
                    </div>
                  );
                }

                return null;
              })}
            </div>

            {/* Live Rule Summary */}
            <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-amber-200">
              <RichEntityText text={describeTriggerRule(rule, db)} db={db} />
            </div>
          </div>
        ))
      )}
    </div>
  );
}
