import { Save } from 'lucide-react';
import { evaluateMinionBalance } from '../../engine/balance';
import { buildStartingLifePresetsForMaxHp, getPresetsFromDb } from '../../engine/presets';
import type { EntityCollection, GameDatabase, MinionDef } from '../../types/game';
import { resolveAssetUrl } from '../../utils/assets';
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
                Flavor Text <span className="text-slate-500">(Optional)</span>
              </label>
              <textarea
                rows={2}
                value={minion.text}
                placeholder="Optional lore or flavor quote (minion action is auto-described)..."
                onChange={(e) => onChange({ ...minion, text: e.target.value })}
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
