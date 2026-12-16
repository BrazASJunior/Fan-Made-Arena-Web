import { Plus, Save, Wand2 } from 'lucide-react';
import { evaluateSkillBalance, evaluateTraitBalance } from '../../engine/balance';
import { describeSkillOrTrait } from '../../engine/describe';
import type {
  ActionDefinition,
  EntityCollection,
  GameDatabase,
  SkillDef,
  TraitDef,
} from '../../types/game';
import { resolveAssetUrl } from '../../utils/assets';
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

export function createBlankAction(name = 'New Action', icon = './assets/images/Empty.png'): ActionDefinition {
  return {
    id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    icon,
    priority: 150,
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
  const generatedSummary = describeSkillOrTrait(entity, db);
  const balanceReport = isSkill
    ? evaluateSkillBalance(entity as SkillDef, db)
    : evaluateTraitBalance(entity as TraitDef, db);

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
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-slate-400">Player Tooltip Description</label>
                <button
                  type="button"
                  onClick={() => onChange({ ...entity, text: generatedSummary })}
                  className="flex items-center gap-1 text-[11px] font-medium text-amber-300 hover:text-amber-200"
                >
                  <Wand2 className="h-3 w-3" />
                  Auto-fill from Actions
                </button>
              </div>
              <textarea
                rows={2}
                value={entity.text}
                onChange={(e) => onChange({ ...entity, text: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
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
        <div className="mt-4 border-t border-slate-800 pt-4">
          <BalanceMeter
            title={isSkill ? 'Skill Power Balance (vs 60-pt Turn Baseline)' : 'Trait Power Balance (vs 40-pt Passive Baseline)'}
            report={balanceReport}
          />
        </div>

        {/* Multi-Choice Decisions (Skills only) */}
        {skill && (
          <div className="mt-4 border-t border-slate-800 pt-4">
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-400">
                  Player Decision Choices (0 = Direct Cast, 2-5 = Pick Sub-Mode in Battle)
                </label>
                <select
                  value={skill.decisionBounds}
                  onChange={(e) => {
                    const count = Number(e.target.value);
                    const labels = Array.from({ length: Math.max(0, count) }, (_, i) =>
                      skill.decisionLabels?.[i] ?? `Choice ${i + 1}`
                    );
                    onChange({ ...skill, decisionBounds: count, decisionLabels: labels });
                  }}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
                >
                  <option value={0}>0 — No Choices (Single Cast)</option>
                  <option value={2}>2 Choices</option>
                  <option value={3}>3 Choices</option>
                  <option value={4}>4 Choices</option>
                  <option value={5}>5 Choices</option>
                </select>
              </div>

              {skill.decisionBounds > 0 && (
                <div className="flex flex-1 flex-wrap gap-2">
                  {Array.from({ length: skill.decisionBounds }, (_, i) => (
                    <input
                      key={i}
                      type="text"
                      value={skill.decisionLabels?.[i] ?? `Choice ${i + 1}`}
                      onChange={(e) => {
                        const labels = Array.from(
                          { length: skill.decisionBounds },
                          (_, idx) => skill.decisionLabels?.[idx] ?? `Choice ${idx + 1}`
                        );
                        labels[i] = e.target.value;
                        onChange({ ...skill, decisionLabels: labels });
                      }}
                      placeholder={`Choice #${i + 1}`}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-amber-200"
                    />
                  ))}
                </div>
              )}
            </div>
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
                actions: [...entity.actions, createBlankAction(entity.name || 'New Action', entity.icon)],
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
              decisionBounds={skill?.decisionBounds ?? 0}
              decisionLabels={skill?.decisionLabels}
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
