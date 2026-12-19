import { Plus, Save, Trash2 } from 'lucide-react';
import { evaluateMinionBalance } from '../../engine/balance';
import { getMinionInnateBuffIds } from '../../engine/entityLinks';
import { buildStartingLifePresetsForMaxHp, getPresetsFromDb } from '../../engine/presets';
import type { EntityCollection, GameDatabase, MinionDef } from '../../types/game';
import { resolveAssetUrl } from '../../utils/assets';
import { SearchableSelect } from '../common/SearchableSelect';
import { ActionCardEditor } from './ActionCardEditor';
import { BalanceMeter } from './BalanceMeter';
import { BaseForcesEditor } from './BaseForcesEditor';
import { QuickNumberInput } from './QuickNumberInput';

interface MinionEditorProps {
  minion: MinionDef;
  db: GameDatabase;
  onChange: (next: MinionDef) => void;
  onSave: () => void;
  onPickIcon: (current: string, apply: (icon: string) => void) => void;
  onCreateLinkedEntity: (collection: EntityCollection, assignToEffect: (newId: string) => void) => void;
}

export function MinionEditor({
  minion,
  db,
  onChange,
  onSave,
  onPickIcon,
  onCreateLinkedEntity,
}: MinionEditorProps) {
  const balanceReport = evaluateMinionBalance(minion, db);
  const presets = getPresetsFromDb(db);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-700 bg-slate-900/80 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <button
            type="button"
            onClick={() => onPickIcon(minion.icon, (icon) => onChange({ ...minion, icon }))}
            className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-2 border-slate-600 hover:border-amber-400"
          >
            <img src={resolveAssetUrl(minion.icon)} alt={minion.name} className="h-full w-full object-cover" />
          </button>

          <div className="grid flex-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">Minion Name</label>
              <input
                type="text"
                value={minion.name}
                onChange={(e) => onChange({ ...minion, name: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-semibold text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">Title</label>
              <input
                type="text"
                value={minion.title}
                onChange={(e) => onChange({ ...minion, title: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Brief <span className="text-slate-500">(Succinct functional summary)</span>
              </label>
              <textarea
                rows={2}
                value={minion.text}
                placeholder="Concise summary of this minion's role (action is auto-described below)..."
                onChange={(e) => onChange({ ...minion, text: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 placeholder:text-slate-600"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Lore <span className="text-slate-500">(Optional — pure immersion / flavor text)</span>
              </label>
              <textarea
                rows={2}
                value={minion.lore ?? ''}
                placeholder="Optional in-universe flavor quote..."
                onChange={(e) => onChange({ ...minion, lore: e.target.value || undefined })}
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

        {/* Minion Stats */}
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-800 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <QuickNumberInput
            label="Max Life"
            tooltip="Maximum health points for this summoned minion."
            value={minion.stats.maximumLife}
            presets={presets.minionHp}
            onChange={(v) => onChange({ ...minion, stats: { ...minion.stats, maximumLife: v } })}
          />
          <QuickNumberInput
            label="Starting Life"
            tooltip="Initial HP when spawned as % of Max HP (e.g. Failed Larva spawns wounded at 5 / 15 HP)."
            value={minion.stats.currentLife}
            presets={buildStartingLifePresetsForMaxHp(minion.stats.maximumLife, presets.heroStartingLifePct)}
            onChange={(v) => onChange({ ...minion, stats: { ...minion.stats, currentLife: v } })}
          />
          <QuickNumberInput
            label="Death Threshold"
            tooltip="HP threshold at which the minion dies (50/10/0/-25/-100)."
            value={minion.stats.minimumLife}
            presets={presets.heroMinLife}
            onChange={(v) => onChange({ ...minion, stats: { ...minion.stats, minimumLife: v } })}
          />
          <QuickNumberInput
            label="Base Speed (ATB)"
            tooltip="Rate at which this Minion fills its ATB Momentum & Cast Bar (100 = standard baseline)."
            value={minion.stats.speed}
            presets={presets.heroSpeed}
            onChange={(v) => onChange({ ...minion, stats: { ...minion.stats, speed: v } })}
          />
        </div>

        <BaseForcesEditor
          value={minion.baseForces}
          onChange={(next) => onChange({ ...minion, baseForces: next })}
          title="Innate Minion Force Affinities"
        />

        {(() => {
          const innateList =
            minion.innateBuffIds !== undefined
              ? minion.innateBuffIds
              : getMinionInnateBuffIds(minion);
          const buffOptions = db.buffs.map((b) => ({
            value: b.id,
            label: b.name,
            subtitle: b.sealed ? `${b.id} · Sealed` : b.id,
            keywords: `${b.title} ${b.text}`,
          }));
          const updateInnateList = (nextIds: string[]) =>
            onChange({
              ...minion,
              innateBuffId: undefined,
              innateBuffIds: nextIds.length > 0 ? nextIds : undefined,
            });
          return (
            <div className="mt-4 space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-200">
                    Innate Passive Buffs ({innateList.filter(Boolean).length})
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Automatically applied when this minion spawns (use Sealed buffs for un-dispellable passives).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => updateInnateList([...innateList, ''])}
                  className="flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Innate Buff
                </button>
              </div>

              {innateList.length === 0 ? (
                <p className="text-[11px] italic text-slate-500">
                  No innate passive buffs attached. Click &ldquo;Add Innate Buff&rdquo; to attach one.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {innateList.map((buffId, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <div className="min-w-0 flex-1">
                        <SearchableSelect
                          options={buffOptions}
                          value={buffId}
                          onChange={(nextVal) => {
                            const copy = [...innateList];
                            copy[idx] = nextVal;
                            updateInnateList(copy);
                          }}
                          placeholder="-- Select Buff --"
                          searchPlaceholder="Search buffs..."
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onCreateLinkedEntity('buffs', (newId) => {
                            const copy = [...innateList];
                            copy[idx] = newId;
                            updateInnateList(copy);
                          })
                        }
                        className="flex shrink-0 items-center gap-1 rounded-lg border border-teal-500/40 bg-teal-500/15 px-2.5 py-1.5 text-xs font-medium text-teal-300 hover:bg-teal-500/25"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        New
                      </button>
                      <button
                        type="button"
                        title="Remove innate buff"
                        onClick={() => updateInnateList(innateList.filter((_, i) => i !== idx))}
                        className="shrink-0 rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}

        <div className="mt-4">
          <BalanceMeter title="Minion Power Value" report={balanceReport} compact />
        </div>
      </div>

      <div>
        <h3 className="mb-3 text-sm font-bold text-white">Minion Automatic Action (Runs on Spawn & Every Turn)</h3>
        <ActionCardEditor
          action={minion.action}
          db={db}
          onChange={(nextAct) => onChange({ ...minion, action: nextAct })}
          onPickIcon={() =>
            onPickIcon(minion.action.icon, (icon) =>
              onChange({ ...minion, action: { ...minion.action, icon } })
            )
          }
          onCreateLinkedEntity={onCreateLinkedEntity}
        />
      </div>
    </div>
  );
}
