import { useState } from 'react';
import { Package, Plus, Save } from 'lucide-react';
import { evaluateElementBalance } from '../../engine/balance';
import { getPresetsFromDb } from '../../engine/presets';
import { TALENT_RARITY_META } from '../../engine/talents';
import {
  TALENT_RARITY_LADDER,
  type ElementDef,
  type EntityCollection,
  type GameDatabase,
  type ItemConfig,
  type ItemSlotType,
  type TalentTier,
} from '../../types/game';
import { resolveAssetUrl } from '../../utils/assets';
import { BalanceMeter } from './BalanceMeter';
import { EffectBlockEditor } from './EffectBlockEditor';
import { QuickNumberInput } from './QuickNumberInput';
import { createBlankAction } from './SkillTraitEditor';
import { TriggerRuleEditor } from './TriggerRuleEditor';

interface ElementEditorProps {
  element: ElementDef;
  db: GameDatabase;
  onChange: (next: ElementDef) => void;
  onSave: () => void;
  onPickIcon: (current: string, apply: (icon: string) => void) => void;
  onCreateLinkedEntity: (collection: EntityCollection, assignToEffect: (newId: string) => void) => void;
}

export function ElementEditor({
  element,
  db,
  onChange,
  onSave,
  onPickIcon,
  onCreateLinkedEntity,
}: ElementEditorProps) {
  const [tab, setTab] = useState<'effects' | 'triggers'>(
    element.triggers.length > 0 && element.effects.length === 0 ? 'triggers' : 'effects'
  );
  const balanceReport = evaluateElementBalance(element, db);

  return (
    <div className="space-y-5">
      {/* Identity & Lifecycle */}
      <div className="rounded-2xl border border-slate-700 bg-slate-900/80 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <button
            type="button"
            onClick={() => onPickIcon(element.icon, (icon) => onChange({ ...element, icon }))}
            className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-2 border-slate-600 hover:border-amber-400"
          >
            <img src={resolveAssetUrl(element.icon)} alt={element.name} className="h-full w-full object-cover" />
            <span className="absolute inset-x-0 bottom-0 bg-black/70 py-0.5 text-[10px] font-semibold text-amber-300 opacity-0 transition group-hover:opacity-100">
              Change
            </span>
          </button>

          <div className="grid flex-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">
                {element.category} Name
              </label>
              <input
                type="text"
                value={element.name}
                onChange={(e) => onChange({ ...element, name: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-semibold text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">Subtitle</label>
              <input
                type="text"
                value={element.title}
                onChange={(e) => onChange({ ...element, title: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Brief <span className="text-slate-500">(Succinct functional summary)</span>
              </label>
              <textarea
                rows={2}
                value={element.text}
                placeholder="Concise summary of what this element does (rules text is auto-generated below)..."
                onChange={(e) => onChange({ ...element, text: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 placeholder:text-slate-600"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Lore <span className="text-slate-500">(Optional — pure immersion / flavor text)</span>
              </label>
              <textarea
                rows={2}
                value={element.lore ?? ''}
                placeholder="Optional in-universe flavor quote..."
                onChange={(e) => onChange({ ...element, lore: e.target.value || undefined })}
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

        {/* Duration & Rules */}
        <div className="mt-4 flex flex-wrap items-center gap-5 border-t border-slate-800 pt-4">
          <div className="w-52">
            <QuickNumberInput
              label="Default Duration (Turns)"
              tooltip="Turns before this Element expires (unless Permanent is checked). Buffs & Barriers are normally temporary; Items are normally Permanent."
              disabled={element.permanent}
              value={element.permanent ? 0 : element.duration}
              presets={getPresetsFromDb(db).duration}
              onChange={(nextVal) => onChange({ ...element, duration: nextVal })}
            />
          </div>

          <label
            title="Permanent elements never expire from turn countdown (typical for Items and passive Buffs like Biomass)."
            className="flex items-center gap-2 text-xs text-slate-200"
          >
            <input
              type="checkbox"
              checked={element.permanent}
              onChange={(e) => onChange({ ...element, permanent: e.target.checked })}
              className="rounded border-slate-600 bg-slate-950 text-amber-500"
            />
            <span>Permanent (never expires by turn count)</span>
          </label>

          <label
            title="Stackable elements accumulate stacks when re-applied, scaling Instant, Periodic, and Trigger effects."
            className="flex items-center gap-2 text-xs text-slate-200"
          >
            <input
              type="checkbox"
              checked={element.stackable}
              onChange={(e) => onChange({ ...element, stackable: e.target.checked })}
              className="rounded border-slate-600 bg-slate-950 text-amber-500"
            />
            <span>Stackable (re-applying adds stacks)</span>
          </label>

          <label
            title="Unique elements can only exist once across the entire battlefield; applying a new one fades the previous instance."
            className="flex items-center gap-2 text-xs text-slate-200"
          >
            <input
              type="checkbox"
              checked={element.unique}
              onChange={(e) => onChange({ ...element, unique: e.target.checked })}
              className="rounded border-slate-600 bg-slate-950 text-amber-500"
            />
            <span>Unique (only 1 instance across arena)</span>
          </label>
          <label
            title="Sealed elements cannot be dispelled, stolen, or transferred away by element-manipulation effects."
            className="flex items-center gap-2 text-xs text-slate-200"
          >
            <input
              type="checkbox"
              checked={Boolean(element.sealed)}
              onChange={(e) => onChange({ ...element, sealed: e.target.checked })}
              className="rounded border-slate-600 bg-slate-950 text-amber-500"
            />
            <span>Sealed (cannot be dispelled / stolen / transferred)</span>
          </label>
        </div>

        <div className="mt-3">
          <label className="mb-1 block text-xs font-medium text-slate-400">Unique Group (optional)</label>
          <input
            type="text"
            value={element.uniqueGroup ?? ''}
            onChange={(e) => {
              const trimmed = e.target.value.trim();
              onChange({ ...element, uniqueGroup: trimmed ? trimmed : undefined });
            }}
            placeholder="e.g. vine_whip (applying fades any active instance sharing this group)"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-white"
          />
        </div>

        <div className="mt-4">
          <BalanceMeter title={`${element.category} Power Value`} report={balanceReport} compact />
        </div>

        {/* Item Equipment & Persistence Settings */}
        {element.category === 'Item' && (() => {
          const ic: ItemConfig = element.itemConfig ?? {};
          const patchIc = (patch: Partial<ItemConfig>) =>
            onChange({
              ...element,
              itemConfig: { ...ic, ...patch },
            });
          return (
            <div className="mt-4 space-y-3 rounded-xl border border-purple-500/30 bg-purple-950/15 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-purple-300">
                  <Package className="h-3.5 w-3.5" />
                  Equipment & Persistence Rules
                </h4>
                <label className="flex items-center gap-2 text-xs text-slate-200">
                  <input
                    type="checkbox"
                    checked={ic.equippable !== false}
                    onChange={(e) => patchIc({ equippable: e.target.checked })}
                    className="rounded border-slate-600 bg-slate-950 text-purple-400"
                  />
                  <span>Equippable in Hero Gear Slots (uncheck for in-battle conjured items)</span>
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Slot Category</label>
                  <select
                    value={ic.slotType ?? 'Any'}
                    onChange={(e) => patchIc({ slotType: e.target.value as ItemSlotType })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="Weapon">Weapon</option>
                    <option value="Armor">Armor</option>
                    <option value="Accessory">Accessory</option>
                    <option value="Consumable">Consumable</option>
                    <option value="Any">Any Gear</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Rarity</label>
                  <select
                    value={ic.rarity ?? 'common'}
                    onChange={(e) => patchIc({ rarity: e.target.value as TalentTier })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                  >
                    {TALENT_RARITY_LADDER.map((tier) => (
                      <option key={tier} value={tier}>
                        {TALENT_RARITY_META[tier].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Slot Cost</label>
                  <input
                    type="number"
                    min={1}
                    max={4}
                    value={ic.slotCost ?? 1}
                    onChange={(e) =>
                      patchIc({ slotCost: Math.max(1, Math.min(4, Number(e.target.value) || 1)) })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label
                    className="mb-1 block text-[11px] text-slate-400"
                    title="0 = unlimited passive triggers; > 0 = triggers up to N times per battle, then recharges next fight"
                  >
                    Uses / Battle (0 = Passive)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={ic.usesPerBattle ?? 0}
                    onChange={(e) =>
                      patchIc({
                        usesPerBattle: Math.max(0, Math.min(10, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Starting Charges</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={ic.startingCharges ?? 1}
                    onChange={(e) =>
                      patchIc({
                        startingCharges: Math.max(1, Math.min(10, Number(e.target.value) || 1)),
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
              </div>

              {(ic.usesPerBattle ?? 0) > 0 && (
                <label className="flex items-center gap-2 text-xs text-amber-200">
                  <input
                    type="checkbox"
                    checked={Boolean(ic.consumeOnExhaust)}
                    onChange={(e) => patchIc({ consumeOnExhaust: e.target.checked })}
                    className="rounded border-slate-600 bg-slate-950 text-amber-400"
                  />
                  <span>
                    Break for remainder of this battle when spent (item still returns recharged next battle)
                  </span>
                </label>
              )}
            </div>
          );
        })()}
      </div>

      {/* Tabs: Effects vs Triggers */}
      <div className="flex gap-2 border-b border-slate-800 pb-2">
        <button
          type="button"
          onClick={() => setTab('effects')}
          className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
            tab === 'effects' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
          }`}
        >
          Stat Modifiers & Periodic Effects ({element.effects.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('triggers')}
          className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
            tab === 'triggers' ? 'bg-indigo-500 text-white' : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
          }`}
        >
          Reactive Triggers — WHEN → IF → THEN ({element.triggers.length})
        </button>
      </div>

      {tab === 'effects' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-400">
              Choose <strong>Periodic</strong> for damage/heal over time, or <strong>Modifier</strong> for stat boosts that revert when faded.
            </p>
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...element,
                  effects: [
                    ...element.effects,
                    {
                      ...createBlankAction().effects[0],
                      order: element.effects.length,
                      classification: 'Modifier',
                      type: 'Status',
                      operation: 'Add',
                      statusKey: 'Maximum_Life',
                      intensity: 5,
                      caster: 'Self',
                      target: 'Aim',
                    },
                  ],
                })
              }
              className="flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Effect
            </button>
          </div>

          {element.effects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-700 p-6 text-center text-xs text-slate-500">
              No direct or periodic effects. Switch to Reactive Triggers if this {element.category.toLowerCase()} works via triggers.
            </div>
          ) : (
            element.effects.map((fx, idx) => (
              <EffectBlockEditor
                key={fx.id}
                effect={fx}
                index={idx}
                total={element.effects.length}
                db={db}
                contextMode="element"
                onChange={(nextFx) => {
                  const copy = [...element.effects];
                  copy[idx] = nextFx;
                  onChange({ ...element, effects: copy });
                }}
                onMove={(dir) => {
                  const nextIdx = idx + dir;
                  if (nextIdx < 0 || nextIdx >= element.effects.length) return;
                  const copy = [...element.effects];
                  const [moved] = copy.splice(idx, 1);
                  copy.splice(nextIdx, 0, moved);
                  onChange({
                    ...element,
                    effects: copy.map((e, i) => ({ ...e, order: i })),
                  });
                }}
                onDelete={() =>
                  onChange({
                    ...element,
                    effects: element.effects
                      .filter((_, i) => i !== idx)
                      .map((e, i) => ({ ...e, order: i })),
                  })
                }
                onCreateLinkedEntity={onCreateLinkedEntity}
              />
            ))
          )}
        </div>
      ) : (
        <TriggerRuleEditor
          triggers={element.triggers}
          db={db}
          onChange={(next) => onChange({ ...element, triggers: next })}
          onCreateLinkedEntity={onCreateLinkedEntity}
        />
      )}
    </div>
  );
}
