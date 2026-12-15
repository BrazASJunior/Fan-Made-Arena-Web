import { Save } from 'lucide-react';
import type { EntityCollection, GameDatabase, MinionDef } from '../../types/game';
import { ActionCardEditor } from './ActionCardEditor';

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
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-700 bg-slate-900/80 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <button
            type="button"
            onClick={() => onPickIcon(minion.icon, (icon) => onChange({ ...minion, icon }))}
            className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-2 border-slate-600 hover:border-amber-400"
          >
            <img src={minion.icon || './assets/images/Empty.png'} alt={minion.name} className="h-full w-full object-cover" />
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
              <label className="mb-1 block text-xs font-medium text-slate-400">Description</label>
              <textarea
                rows={2}
                value={minion.text}
                onChange={(e) => onChange({ ...minion, text: e.target.value })}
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

        {/* Minion Stats */}
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-800 pt-4 sm:grid-cols-4">
          {(
            [
              ['maximumLife', 'Max Life'],
              ['currentLife', 'Starting Life'],
              ['minimumLife', 'Death Threshold'],
              ['speed', 'Base Speed'],
            ] as const
          ).map(([key, label]) => (
            <div key={key}>
              <label className="mb-1 block text-[11px] text-slate-400">{label}</label>
              <input
                type="number"
                value={minion.stats[key]}
                onChange={(e) =>
                  onChange({
                    ...minion,
                    stats: { ...minion.stats, [key]: Number(e.target.value) || 0 },
                  })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
              />
            </div>
          ))}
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
