import { Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { evaluateSkillBalance, evaluateTraitBalance } from '../../engine/balance';
import { getEffectiveDecisionConfig, isExplicitIcon, resolveDecisionOptionIcon } from '../../engine/decisions';
import type {
  ActionDefinition,
  EntityCollection,
  GameDatabase,
  SkillDecisionConfig,
  SkillDecisionMode,
  SkillDecisionOption,
  SkillDef,
  TraitDef,
} from '../../types/game';
import { resolveAssetUrl } from '../../utils/assets';
import { SkillMechanicsView } from '../common/SkillMechanicsView';
import { ActionCardEditor, createBlankEffect } from './ActionCardEditor';
import { BalanceMeter } from './BalanceMeter';

interface SkillTraitEditorProps {
  mode: 'skill' | 'trait';
  entity: SkillDef | TraitDef;
  db: GameDatabase;
  onChange: (next: SkillDef | TraitDef) => void;
  onSave: () => void;
  onPickIcon: (current: string, apply: (icon: string) => void) => void;
  onCreateLinkedEntity: (collection: EntityCollection, assignToEffect: (newId: string) => void) => void;
}

export function createBlankAction(name = 'New Action', icon = ''): ActionDefinition {
  return {
    id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    icon,
    priority: 100,
    castTime: 500,
    actionClass: 'Attack',
    actionType: 'Armed',
    actionStyle: 'Melee',
    caster: 'Self',
    target: 'Aim',
    decisionBound: 0,
    effects: [createBlankEffect(0)],
  };
}

export function SkillTraitEditor({
  mode,
  entity,
  db,
  onChange,
  onSave,
  onPickIcon,
  onCreateLinkedEntity,
}: SkillTraitEditorProps) {
  const isSkill = mode === 'skill';
  const skill = isSkill ? (entity as SkillDef) : null;
  const decCfg = skill ? getEffectiveDecisionConfig(skill) : { mode: 'none' as const };
  const balanceReport = isSkill
    ? evaluateSkillBalance(entity as SkillDef, db)
    : evaluateTraitBalance(entity as TraitDef, db);

  const updateDecisionConfig = (nextCfg: SkillDecisionConfig) => {
    if (!skill) return;
    const opts = nextCfg.options ?? [];
    onChange({
      ...skill,
      decisionConfig: nextCfg,
      decisionBounds: nextCfg.mode === 'choices' ? opts.length : 0,
      decisionLabels: nextCfg.mode === 'choices' ? opts.map((o) => o.label) : [],
    });
  };

  return (
    <div className="space-y-5">
      {/* Identity Card */}
      <div className="rounded-2xl border border-slate-700 bg-slate-900/80 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <button
            type="button"
            onClick={() => onPickIcon(entity.icon, (icon) => onChange({ ...entity, icon }))}
            className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-2 border-slate-600 hover:border-amber-400"
          >
            <img src={resolveAssetUrl(entity.icon)} alt={entity.name} className="h-full w-full object-cover" />
            <span className="absolute inset-x-0 bottom-0 bg-black/70 py-0.5 text-[10px] font-semibold text-amber-300 opacity-0 transition group-hover:opacity-100">
              Change
            </span>
          </button>

          <div className="grid flex-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">
                {isSkill ? 'Skill Name' : 'Trait Name'}
              </label>
              <input
                type="text"
                value={entity.name}
                onChange={(e) => onChange({ ...entity, name: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-semibold text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">Subtitle / Tagline</label>
              <input
                type="text"
                value={entity.title}
                onChange={(e) => onChange({ ...entity, title: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Brief <span className="text-slate-500">(Succinct functional summary)</span>
              </label>
              <textarea
                rows={2}
                value={entity.text}
                placeholder="Concise summary of what this skill/trait does (full mechanics are auto-generated below)..."
                onChange={(e) => onChange({ ...entity, text: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 placeholder:text-slate-600"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Lore <span className="text-slate-500">(Optional — pure immersion / flavor text)</span>
              </label>
              <textarea
                rows={2}
                value={entity.lore ?? ''}
                placeholder="Optional in-universe quote or backstory (no gameplay rules)..."
                onChange={(e) => onChange({ ...entity, lore: e.target.value || undefined })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs italic text-slate-300 placeholder:not-italic placeholder:text-slate-600"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={onSave}
            className="flex items-center gap-1.5 self-start rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 shadow hover:bg-amber-400"
          >
            <Save className="h-4 w-4" />
            Save
          </button>
        </div>

        {/* Skill / Trait Power Balance Meter */}
        <div className="mt-4 space-y-3 border-t border-slate-800 pt-4">
          <BalanceMeter
            title={isSkill ? 'Skill Power Balance' : 'Trait Power Balance'}
            report={balanceReport}
          />
          <SkillMechanicsView
            item={entity}
            collection={isSkill ? 'skills' : 'traits'}
            db={db}
            compact
          />
        </div>

        {/* Decisions (Skills only) */}
        {skill && (
          <div className="mt-4 space-y-3 border-t border-slate-800 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-200">Skill Decisions</div>
                <p className="text-[11px] text-slate-400">
                  Let players customize this skill on the fly — branch Actions/Effects, slide a number, or pick a stored Buff/Trait.
                </p>
              </div>
              <div className="flex flex-wrap rounded-xl border border-slate-700 bg-slate-950 p-0.5 text-[11px]">
                {(
                  [
                    ['none', 'None (Direct)'],
                    ['choices', 'Named Choices'],
                    ['number', 'Numeric Slider'],
                    ['stored', 'Stored Picker'],
                  ] as Array<[SkillDecisionMode, string]>
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      if (m === decCfg.mode) return;
                      if (m === 'none') {
                        updateDecisionConfig({ mode: 'none' });
                      } else if (m === 'choices') {
                        const existingOpts = decCfg.options?.length
                          ? decCfg.options
                          : [
                              { value: 1, label: 'Option 1' },
                              { value: 2, label: 'Option 2' },
                            ];
                        updateDecisionConfig({
                          ...decCfg,
                          mode: 'choices',
                          options: existingOpts,
                        });
                      } else if (m === 'number') {
                        updateDecisionConfig({
                          mode: 'number',
                          prompt: decCfg.prompt || 'Choose Intensity Level',
                          minExpr: decCfg.minExpr || '1',
                          maxExpr: decCfg.maxExpr || '5',
                          step: decCfg.step ?? 1,
                          defaultValue: decCfg.defaultValue ?? 1,
                        });
                      } else {
                        const firstContainer =
                          db.buffs[0]?.id ?? db.barriers[0]?.id ?? db.items[0]?.id ?? '';
                        updateDecisionConfig({
                          mode: 'stored',
                          prompt: decCfg.prompt || 'Pick Stored Element',
                          storageElementId: decCfg.storageElementId || firstContainer,
                          storageOwner: decCfg.storageOwner || 'Caster',
                        });
                      }
                    }}
                    className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                      decCfg.mode === m
                        ? 'bg-indigo-500 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {decCfg.mode !== 'none' && (
              <div className="space-y-3 rounded-xl border border-indigo-500/30 bg-slate-950/60 p-3">
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">
                    Decision Prompt (shown in Battle UI)
                  </label>
                  <input
                    type="text"
                    value={decCfg.prompt ?? ''}
                    onChange={(e) => updateDecisionConfig({ ...decCfg, prompt: e.target.value })}
                    placeholder="e.g. Choose mutation or power level..."
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                  />
                </div>

                {decCfg.mode === 'choices' && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-indigo-300">
                        Choice Options ({decCfg.options?.length ?? 0})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const cur = decCfg.options ?? [];
                          const nextVal = cur.length > 0 ? Math.max(...cur.map((o) => o.value)) + 1 : 1;
                          const nextOpts: SkillDecisionOption[] = [
                            ...cur,
                            { value: nextVal, label: `Choice ${nextVal}` },
                          ];
                          updateDecisionConfig({ ...decCfg, options: nextOpts });
                        }}
                        className="flex items-center gap-1 rounded-lg bg-indigo-500/20 px-2.5 py-1 text-[11px] font-semibold text-indigo-200 hover:bg-indigo-500/30"
                      >
                        <Plus className="h-3 w-3" />
                        Add Choice
                      </button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {(decCfg.options ?? []).map((opt, oIdx) => (
                        <div
                          key={oIdx}
                          className="flex items-start gap-2 rounded-lg border border-slate-800 bg-slate-900/90 p-2"
                        >
                          <div className="relative shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                onPickIcon(resolveDecisionOptionIcon(opt, skill), (icon) => {
                                  const copy = [...(decCfg.options ?? [])];
                                  copy[oIdx] = { ...opt, icon };
                                  updateDecisionConfig({ ...decCfg, options: copy });
                                })
                              }
                              title={
                                isExplicitIcon(opt.icon)
                                  ? 'Change option icon (Custom)'
                                  : 'Change option icon (Currently Inherited from Action/Skill)'
                              }
                              className="relative h-10 w-10 overflow-hidden rounded-lg border border-slate-700 hover:border-amber-400"
                            >
                              <img
                                src={resolveAssetUrl(resolveDecisionOptionIcon(opt, skill))}
                                alt={opt.label}
                                className="h-full w-full object-cover"
                              />
                              {!isExplicitIcon(opt.icon) && (
                                <span className="absolute inset-x-0 bottom-0 bg-slate-950/75 py-px text-[7px] font-semibold uppercase text-slate-300">
                                  Inherit
                                </span>
                              )}
                            </button>
                            {isExplicitIcon(opt.icon) && (
                              <button
                                type="button"
                                onClick={() => {
                                  const copy = [...(decCfg.options ?? [])];
                                  copy[oIdx] = { ...opt, icon: '' };
                                  updateDecisionConfig({ ...decCfg, options: copy });
                                }}
                                title="Reset to inherit icon from Action / Skill"
                                className="absolute -right-1 -top-1 rounded-full border border-slate-600 bg-slate-950 p-0.5 text-slate-300 shadow hover:border-amber-400 hover:text-amber-300"
                              >
                                <RotateCcw className="h-2.5 w-2.5" />
                              </button>
                            )}
                          </div>
                          <div className="flex-1 space-y-1">
                            <div className="flex items-center gap-1.5">
                              <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-300">
                                #{opt.value}
                              </span>
                              <input
                                type="text"
                                value={opt.label}
                                onChange={(e) => {
                                  const copy = [...(decCfg.options ?? [])];
                                  copy[oIdx] = { ...opt, label: e.target.value };
                                  updateDecisionConfig({ ...decCfg, options: copy });
                                }}
                                placeholder={`Choice #${opt.value}`}
                                className="flex-1 rounded border border-slate-700 bg-slate-950 px-2 py-0.5 text-xs font-medium text-amber-200"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const copy = (decCfg.options ?? [])
                                    .filter((_, i) => i !== oIdx)
                                    .map((o, i) => ({ ...o, value: i + 1 }));
                                  updateDecisionConfig({ ...decCfg, options: copy });
                                }}
                                className="text-rose-400 hover:text-rose-300"
                                title="Remove option"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <input
                              type="text"
                              value={opt.description ?? ''}
                              onChange={(e) => {
                                const copy = [...(decCfg.options ?? [])];
                                copy[oIdx] = { ...opt, description: e.target.value };
                                updateDecisionConfig({ ...decCfg, options: copy });
                              }}
                              placeholder="Tooltip / option note (optional)"
                              className="w-full rounded border border-slate-800 bg-slate-950/70 px-2 py-0.5 text-[11px] text-slate-300"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {decCfg.mode === 'number' && (
                  <div className="space-y-2">
                    <div className="grid gap-2.5 sm:grid-cols-4">
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">
                          Min Formula
                        </label>
                        <input
                          type="text"
                          value={decCfg.minExpr ?? '1'}
                          onChange={(e) =>
                            updateDecisionConfig({ ...decCfg, minExpr: e.target.value })
                          }
                          placeholder="1"
                          className="w-full rounded-lg border border-fuchsia-500/40 bg-slate-900 px-2.5 py-1 font-mono text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">
                          Max Formula
                        </label>
                        <input
                          type="text"
                          value={decCfg.maxExpr ?? '5'}
                          onChange={(e) =>
                            updateDecisionConfig({ ...decCfg, maxExpr: e.target.value })
                          }
                          placeholder="e.g. buffStacks(caster, 'buff_biomass')"
                          className="w-full rounded-lg border border-fuchsia-500/40 bg-slate-900 px-2.5 py-1 font-mono text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">Step</label>
                        <input
                          type="number"
                          min={1}
                          value={decCfg.step ?? 1}
                          onChange={(e) =>
                            updateDecisionConfig({
                              ...decCfg,
                              step: Math.max(1, Number(e.target.value) || 1),
                            })
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">Default</label>
                        <input
                          type="number"
                          value={decCfg.defaultValue ?? 1}
                          onChange={(e) =>
                            updateDecisionConfig({
                              ...decCfg,
                              defaultValue: Number(e.target.value) || 0,
                            })
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-white"
                        />
                      </div>
                    </div>
                    <p className="text-[11px] text-fuchsia-300">
                      Use <code className="rounded bg-slate-900 px-1 py-0.5">decision</code> inside any Effect Intensity, Extra Duration, or Priority Math Formula!
                    </p>
                  </div>
                )}

                {decCfg.mode === 'stored' && (
                  <div className="space-y-2">
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">
                          Read Stored Entries From Element
                        </label>
                        <select
                          value={decCfg.storageElementId ?? ''}
                          onChange={(e) =>
                            updateDecisionConfig({ ...decCfg, storageElementId: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="">-- Any Container Element --</option>
                          {[...db.buffs, ...db.barriers, ...db.items, ...db.fields].map((el) => (
                            <option key={el.id} value={el.id}>
                              [{el.category}] {el.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">
                          Container Owner
                        </label>
                        <select
                          value={decCfg.storageOwner ?? 'Caster'}
                          onChange={(e) =>
                            updateDecisionConfig({
                              ...decCfg,
                              storageOwner: e.target.value as 'Caster' | 'Target',
                            })
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="Caster">Caster</option>
                          <option value="Target">Selected Aim Target</option>
                        </select>
                      </div>
                    </div>
                    <p className="text-[11px] text-indigo-300">
                      Pair with Element Selection Mode: <strong>Stored in Caster/Target (by Decision #)</strong> on any Buff/Element Effect!
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Actions List */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">
            Actions ({entity.actions.length})
            <span className="ml-2 text-xs font-normal text-slate-400">
              {isSkill ? 'Executed when hero uses this skill' : 'Executed automatically when battle begins'}
            </span>
          </h3>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...entity,
                actions: [...entity.actions, createBlankAction(entity.name || 'New Action', '')],
              })
            }
            className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" />
            Add Action
          </button>
        </div>

        {entity.actions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-700 p-8 text-center text-xs text-slate-400">
            No actions yet. Click "Add Action" to define attacks, techniques, or abilities.
          </div>
        ) : (
          entity.actions.map((act, idx) => (
            <ActionCardEditor
              key={act.id}
              action={act}
              db={db}
              parentEntity={entity}
              decisionBounds={skill?.decisionBounds ?? 0}
              decisionLabels={skill?.decisionLabels}
              decisionConfig={isSkill ? decCfg : undefined}
              onChange={(nextAct) => {
                const copy = [...entity.actions];
                copy[idx] = nextAct;
                onChange({ ...entity, actions: copy });
              }}
              onDelete={() =>
                onChange({
                  ...entity,
                  actions: entity.actions.filter((_, i) => i !== idx),
                })
              }
              onPickIcon={() =>
                onPickIcon(act.icon, (icon) => {
                  const copy = [...entity.actions];
                  copy[idx] = { ...act, icon };
                  onChange({ ...entity, actions: copy });
                })
              }
              onCreateLinkedEntity={onCreateLinkedEntity}
            />
          ))
        )}
      </div>
    </div>
  );
}
