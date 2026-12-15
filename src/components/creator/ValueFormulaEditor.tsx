import { describeFormula } from '../../engine/describe';
import type { GameDatabase, ValueFormula, ValueSource } from '../../types/game';

interface ValueFormulaEditorProps {
  value: ValueFormula;
  onChange: (next: ValueFormula) => void;
  db: GameDatabase;
  label?: string;
}

const VALUE_SOURCES: Array<{ value: ValueSource; label: string }> = [
  { value: 'TriggerIntensity', label: 'Trigger Event Value (e.g. Damage Dealt)' },
  { value: 'ElementCharges', label: 'This Element Stacks' },
  { value: 'CasterCurrentHP', label: 'Trigger Caster Current HP' },
  { value: 'CasterMaxHP', label: 'Trigger Caster Max HP' },
  { value: 'TargetCurrentHP', label: 'Trigger Target Current HP' },
  { value: 'TargetMaxHP', label: 'Trigger Target Max HP' },
  { value: 'HolderBuffCharges', label: 'Buff Stacks on Holder' },
  { value: 'CasterBuffCharges', label: 'Buff Stacks on Caster' },
  { value: 'TargetBuffCharges', label: 'Buff Stacks on Target' },
  { value: 'StoredCount', label: 'Stored Entries Count' },
];

export function ValueFormulaEditor({ value, onChange, db, label = 'Value Formula' }: ValueFormulaEditorProps) {
  const needsBuffRef =
    value.mode === 'scaled' &&
    (value.source === 'HolderBuffCharges' ||
      value.source === 'CasterBuffCharges' ||
      value.source === 'TargetBuffCharges');

  return (
    <div className="rounded-xl border border-slate-700/80 bg-slate-950/70 p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-300">{label}</span>
        <div className="flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => onChange({ mode: 'flat', value: value.mode === 'flat' ? value.value : 10 })}
            className={`rounded-md px-2.5 py-1 font-medium ${
              value.mode === 'flat' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            Flat Number
          </button>
          <button
            type="button"
            onClick={() =>
              onChange(
                value.mode === 'scaled'
                  ? value
                  : { mode: 'scaled', source: 'TriggerIntensity', percent: 25, scaleByElementCharges: false }
              )
            }
            className={`rounded-md px-2.5 py-1 font-medium ${
              value.mode === 'scaled' ? 'bg-indigo-500 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            Dynamic % Formula
          </button>
        </div>
      </div>

      {value.mode === 'flat' ? (
        <div className="flex items-center gap-2">
          <input
            type="number"
            value={value.value}
            onChange={(e) => onChange({ mode: 'flat', value: Number(e.target.value) || 0 })}
            className="w-28 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-white"
          />
          <span className="text-xs text-slate-400">Fixed amount</span>
        </div>
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Percentage (%)</label>
            <input
              type="number"
              value={value.percent}
              onChange={(e) => onChange({ ...value, percent: Number(e.target.value) || 0 })}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Of Source</label>
            <select
              value={value.source}
              onChange={(e) => onChange({ ...value, source: e.target.value as ValueSource })}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
            >
              {VALUE_SOURCES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          {needsBuffRef && (
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] text-slate-400">Which Buff?</label>
              <select
                value={value.refEntityId ?? db.buffs[0]?.id ?? ''}
                onChange={(e) => onChange({ ...value, refEntityId: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
              >
                {db.buffs.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Flat Bonus Offset</label>
            <input
              type="number"
              value={value.flatOffset ?? 0}
              onChange={(e) => onChange({ ...value, flatOffset: Number(e.target.value) || 0 })}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
            />
          </div>
          <label className="flex items-center gap-2 pt-4 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={Boolean(value.scaleByElementCharges)}
              onChange={(e) => onChange({ ...value, scaleByElementCharges: e.target.checked })}
              className="rounded border-slate-600 bg-slate-900 text-indigo-500"
            />
            Multiply by element stacks
          </label>
        </div>
      )}

      <div className="mt-2 text-[11px] text-indigo-300">
        Formula preview: <span className="font-semibold">{describeFormula(value, db)}</span>
      </div>
    </div>
  );
}
