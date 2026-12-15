import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { describeEffect } from '../../engine/describe';
import {
  ALL_DENIALS,
  ALL_FORCES,
  ALL_PROTECTIONS,
  DYNAMIC_SELECTORS,
  ELEMENT_CHANGERS,
  STATUS_KEYS,
  TARGET_RESOLVERS,
} from '../../engine/taxonomy';
import type {
  Denial,
  DynamicElementSelector,
  EffectClass,
  EffectDefinition,
  EffectType,
  ElementChanger,
  EntityCollection,
  Force,
  GameDatabase,
  Protection,
  StatusKey,
  TargetResolver,
} from '../../types/game';

interface EffectBlockEditorProps {
  effect: EffectDefinition;
  index: number;
  total: number;
  db: GameDatabase;
  contextMode: 'action' | 'element' | 'reaction';
  allowedClasses?: EffectClass[];
  onChange: (next: EffectDefinition) => void;
  onMove?: (dir: -1 | 1) => void;
  onDelete?: () => void;
  onCreateLinkedEntity?: (collection: EntityCollection, assignToEffect: (newId: string) => void) => void;
}

type CategoryGroup = 'combat' | 'element' | 'control' | 'forcestat' | 'status';

function getCategory(type: EffectType): CategoryGroup {
  if (type === 'Damage' || type === 'Heal') return 'combat';
  if (type === 'Buff' || type === 'Barrier' || type === 'Item' || type === 'Field' || type === 'Minion') return 'element';
  if (type === 'Denial' || type === 'Protection') return 'control';
  if (type === 'Status') return 'status';
  return 'forcestat';
}

export function EffectBlockEditor({
  effect,
  index,
  total,
  db,
  contextMode,
  allowedClasses = ['Instant', 'Periodic', 'Modifier'],
  onChange,
  onMove,
  onDelete,
  onCreateLinkedEntity,
}: EffectBlockEditorProps) {
  const category = getCategory(effect.type);

  const switchCategory = (cat: CategoryGroup) => {
    if (cat === 'combat') {
      onChange({ ...effect, type: 'Damage', force: effect.force ?? 'Slashing', intensity: effect.intensity || 10 });
    } else if (cat === 'element') {
      onChange({
        ...effect,
        type: 'Buff',
        operation: 'Add',
        elementSelector: 'Static',
        entityId: db.buffs[0]?.id,
        intensity: effect.intensity || 1,
      });
    } else if (cat === 'control') {
      onChange({
        ...effect,
        type: 'Denial',
        operation: 'Add',
        denial: 'Stun',
        intensity: effect.intensity || 1,
      });
    } else if (cat === 'forcestat') {
      onChange({
        ...effect,
        type: 'Power',
        operation: 'Add',
        force: 'Slashing',
        intensity: effect.intensity || 1,
      });
    } else {
      onChange({
        ...effect,
        type: 'Status',
        operation: 'Add',
        statusKey: 'Maximum_Life',
        intensity: effect.intensity || 5,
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

  return (
    <div className="rounded-xl border border-slate-700/80 bg-slate-900/90 p-3.5 shadow-sm">
      {/* Header + Category Switcher */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-amber-300">
            #{index + 1}
          </span>
          {(
            [
              ['combat', 'Damage / Heal'],
              ['element', 'Buff / Barrier / Item / Field / Minion'],
              ['control', 'Denial / Protection'],
              ['forcestat', 'Force Stat'],
              ['status', 'HP / Speed'],
            ] as const
          ).map(([catKey, label]) => (
            <button
              key={catKey}
              type="button"
              onClick={() => switchCategory(catKey)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                category === catKey
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          {onMove && (
            <>
              <button
                type="button"
                disabled={index === 0}
                onClick={() => onMove(-1)}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30"
                title="Move up"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={index === total - 1}
                onClick={() => onMove(1)}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30"
                title="Move down"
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
          <label className="mb-1 block text-[11px] text-slate-400">Effect Type</label>
          <select
            value={effect.type}
            onChange={(e) => {
              const nextType = e.target.value as EffectType;
              const patch: Partial<EffectDefinition> = { type: nextType };
              if (nextType === 'Buff') patch.entityId = db.buffs[0]?.id;
              if (nextType === 'Barrier') patch.entityId = db.barriers[0]?.id;
              if (nextType === 'Item') patch.entityId = db.items[0]?.id;
              if (nextType === 'Field') patch.entityId = db.fields[0]?.id;
              if (nextType === 'Minion') patch.entityId = db.minions[0]?.id;
              onChange({ ...effect, ...patch });
            }}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
          >
            {category === 'combat' && (
              <>
                <option value="Damage">Damage</option>
                <option value="Heal">Heal</option>
              </>
            )}
            {category === 'element' && (
              <>
                <option value="Buff">Buff</option>
                <option value="Barrier">Barrier</option>
                <option value="Item">Item</option>
                <option value="Field">Field (Global)</option>
                <option value="Minion">Minion</option>
              </>
            )}
            {category === 'control' && (
              <>
                <option value="Denial">Denial (Lock Caster)</option>
                <option value="Protection">Protection (Guard Target)</option>
              </>
            )}
            {category === 'forcestat' && (
              <>
                <option value="Power">Power (% Damage/Heal Boost)</option>
                <option value="Bonus">Bonus (Flat Damage/Heal Boost)</option>
                <option value="Resistance">Resistance (Flat Reduction)</option>
                <option value="Vulnerability">Vulnerability (% Taken Boost)</option>
              </>
            )}
            {category === 'status' && <option value="Status">Status (HP / Speed)</option>}
          </select>
        </div>

        {/* Classification (for Element effects) */}
        {contextMode === 'element' && (
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Timing</label>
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
                    ? 'Periodic (Every Turn)'
                    : 'Modifier (Active & Reversed on Fade)'}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Operation (non-combat) */}
        {category !== 'combat' && (
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Operation</label>
            <select
              value={effect.operation ?? 'Add'}
              onChange={(e) => onChange({ ...effect, operation: e.target.value as ElementChanger })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
            >
              {ELEMENT_CHANGERS.filter((c) =>
                category === 'element'
                  ? effect.type === 'Minion'
                    ? ['Add', 'Remove', 'Steal', 'GiveAway', 'Replace'].includes(c.op)
                    : ['Add', 'Remove', 'Steal', 'GiveAway'].includes(c.op)
                  : true
              ).map((c) => (
                <option key={c.op} value={c.op}>
                  {c.label} — {c.hint}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Intensity */}
        <div>
          <label className="mb-1 block text-[11px] text-slate-400">
            {category === 'control'
              ? 'Turns / Intensity'
              : category === 'element'
              ? 'Stacks / Charges'
              : 'Intensity / Amount'}
          </label>
          <input
            type="number"
            value={effect.intensity}
            onChange={(e) => onChange({ ...effect, intensity: Number(e.target.value) || 0 })}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
          />
        </div>

        {/* Force / Dual Force */}
        {(category === 'combat' || category === 'forcestat') && (
          <>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Primary Force</label>
              <select
                value={effect.force ?? 'Slashing'}
                onChange={(e) => onChange({ ...effect, force: e.target.value as Force })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
              >
                {ALL_FORCES.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Secondary Force (Optional)</label>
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
          </>
        )}

        {/* Denial / Protection */}
        {effect.type === 'Denial' && (
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Denial Type</label>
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
            <label className="mb-1 block text-[11px] text-slate-400">Protection Type</label>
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
            <label className="mb-1 block text-[11px] text-slate-400">Character Status</label>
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
              <label className="mb-1 block text-[11px] text-slate-400">Selection Mode</label>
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
                <label className="mb-1 block text-[11px] text-slate-400">
                  Target {effect.type}
                </label>
                <div className="flex gap-1.5">
                  <select
                    value={effect.entityId ?? ''}
                    onChange={(e) => onChange({ ...effect, entityId: e.target.value })}
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="">-- Select {effect.type} --</option>
                    {elementPool.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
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

            {effect.type !== 'Minion' && (
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Extra Duration (turns)</label>
                <input
                  type="number"
                  min={0}
                  value={effect.durationInTurns ?? 0}
                  onChange={(e) =>
                    onChange({ ...effect, durationInTurns: Number(e.target.value) || 0 })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
            )}
          </>
        )}

        {/* Targeting */}
        <div>
          <label className="mb-1 block text-[11px] text-slate-400">Effect Target</label>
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

        {/* Accuracy */}
        <div>
          <label className="mb-1 block text-[11px] text-slate-400">Accuracy (%)</label>
          <input
            type="number"
            min={1}
            max={100}
            value={effect.accuracy}
            onChange={(e) =>
              onChange({ ...effect, accuracy: Math.max(1, Math.min(100, Number(e.target.value) || 100)) })
            }
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
          />
        </div>

        {/* Chance / Weighted Pool (only in Action editor) */}
        {contextMode === 'action' && (
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">
              {effect.absoluteChance ? 'Include Chance (%)' : 'Random Pool Weight'}
            </label>
            <div className="flex gap-1.5">
              <input
                type="number"
                min={0}
                value={effect.chance}
                onChange={(e) => onChange({ ...effect, chance: Math.max(0, Number(e.target.value) || 0) })}
                className="w-20 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"
              />
              <select
                value={effect.absoluteChance ? 'abs' : 'pool'}
                onChange={(e) => onChange({ ...effect, absoluteChance: e.target.value === 'abs' })}
                className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-[11px] text-slate-200"
              >
                <option value="abs">Independent %</option>
                <option value="pool">Weighted Pool</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Plain-English Live Preview */}
      <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-xs text-emerald-300">
        {describeEffect(effect, db)}
      </div>
    </div>
  );
}
