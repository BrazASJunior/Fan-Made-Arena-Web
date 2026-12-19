import { useRef, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronRight, AlertCircle } from 'lucide-react';
import { describeFormula } from '../../engine/describe';
import { FORMULA_TOKEN_GROUPS, validateExpression } from '../../engine/formulaExpr';
import type { GameDatabase, ValueFormula, ValueSource } from '../../types/game';
import { SearchableSelect } from '../common/SearchableSelect';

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

export function ValueFormulaEditor({
  value,
  onChange,
  db,
  label = 'Value Formula',
}: ValueFormulaEditorProps) {
  const [showTokens, setShowTokens] = useState(false);
  const allElements = [
    ...db.buffs.map((x) => ({ ...x, _cat: 'Buff' as const })),
    ...db.barriers.map((x) => ({ ...x, _cat: 'Barrier' as const })),
    ...db.items.map((x) => ({ ...x, _cat: 'Item' as const })),
    ...db.fields.map((x) => ({ ...x, _cat: 'Field' as const })),
  ];
  const [pickedElementId, setPickedElementId] = useState<string>(allElements[0]?.id ?? '');
  const [pickedScope, setPickedScope] = useState<'all' | 'allies' | 'foes'>('all');
  const [pickedVarKey, setPickedVarKey] = useState<string>('dmg');
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedElMeta =
    allElements.find((e) => e.id === pickedElementId) ?? allElements[0];

  const needsBuffRef =
    value.mode === 'scaled' &&
    (value.source === 'HolderBuffCharges' ||
      value.source === 'CasterBuffCharges' ||
      value.source === 'TargetBuffCharges');

  const exprStatus =
    value.mode === 'expr' ? validateExpression(value.expression) : { valid: true };

  const insertToken = (snippet: string) => {
    if (value.mode !== 'expr') return;
    const el = inputRef.current;
    const cur = value.expression;
    if (el && typeof el.selectionStart === 'number') {
      const start = el.selectionStart;
      const end = el.selectionEnd ?? start;
      const next = cur.slice(0, start) + snippet + cur.slice(end);
      onChange({ mode: 'expr', expression: next });
      window.setTimeout(() => {
        el.focus();
        el.setSelectionRange(start + snippet.length, start + snippet.length);
      }, 0);
    } else {
      const sep = cur && !/[\s(+-/*%,]$/.test(cur) ? ' + ' : '';
      onChange({ mode: 'expr', expression: `${cur}${sep}${snippet}` });
    }
  };

  return (
    <div className="rounded-xl border border-slate-700/80 bg-slate-950/70 p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-300">{label}</span>
        <div className="flex flex-wrap rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() =>
              onChange({ mode: 'flat', value: value.mode === 'flat' ? value.value : 10 })
            }
            className={`rounded-md px-2.5 py-1 font-medium ${
              value.mode === 'flat'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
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
                  : {
                      mode: 'scaled',
                      source: 'TriggerIntensity',
                      percent: 25,
                      scaleByElementCharges: false,
                    }
              )
            }
            className={`rounded-md px-2.5 py-1 font-medium ${
              value.mode === 'scaled'
                ? 'bg-indigo-500 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Dynamic % Formula
          </button>
          <button
            type="button"
            onClick={() =>
              onChange(
                value.mode === 'expr'
                  ? value
                  : {
                      mode: 'expr',
                      expression:
                        value.mode === 'scaled'
                          ? `floor(trigger.intensity * ${value.percent / 100})`
                          : 'floor(target.missingHp * 0.25)',
                    }
              )
            }
            className={`rounded-md px-2.5 py-1 font-medium ${
              value.mode === 'expr'
                ? 'bg-fuchsia-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Math Expression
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
      ) : value.mode === 'scaled' ? (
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
              <SearchableSelect
                options={db.buffs.map((b) => ({
                  value: b.id,
                  label: b.name,
                  subtitle: b.id,
                }))}
                value={value.refEntityId ?? db.buffs[0]?.id ?? ''}
                onChange={(val) => onChange({ ...value, refEntityId: val })}
                placeholder="Select buff..."
                searchPlaceholder="Search buffs..."
              />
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
      ) : (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={value.expression}
              onChange={(e) => onChange({ mode: 'expr', expression: e.target.value })}
              placeholder="e.g. floor(target.missingHp * 0.25) + element.stacks * 2"
              className={`flex-1 rounded-lg border bg-slate-900 px-3 py-1.5 font-mono text-xs text-white focus:outline-none ${
                exprStatus.valid
                  ? 'border-fuchsia-500/40 focus:border-fuchsia-400'
                  : 'border-rose-500/70 focus:border-rose-400'
              }`}
            />
            <span
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold ${
                exprStatus.valid
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-rose-500/15 text-rose-300'
              }`}
            >
              {exprStatus.valid ? (
                <>
                  <CheckCircle2 className="h-3 w-3" /> Valid
                </>
              ) : (
                <>
                  <AlertCircle className="h-3 w-3" /> Error
                </>
              )}
            </span>
          </div>

          {!exprStatus.valid && exprStatus.error && (
            <p className="text-[11px] text-rose-400">{exprStatus.error}</p>
          )}

          <div>
            <button
              type="button"
              onClick={() => setShowTokens((v) => !v)}
              className="flex items-center gap-1 text-[11px] font-medium text-fuchsia-300 hover:text-fuchsia-200"
            >
              {showTokens ? (
                <ChevronDown className="h-3 w-3" />
              ) : (
                <ChevronRight className="h-3 w-3" />
              )}
              <span>Insert Context Variable or Function</span>
            </button>

            {showTokens && (
              <div className="mt-2 space-y-2 rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
                {allElements.length > 0 && (
                  <div className="space-y-1.5 rounded-lg border border-indigo-500/30 bg-slate-950/70 p-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                      Quick Battlefield Element Query Builder
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <SearchableSelect
                        options={allElements.map((el) => ({
                          value: el.id,
                          label: `[${el._cat}] ${el.name}`,
                          subtitle: el.id,
                        }))}
                        value={selectedElMeta?.id ?? ''}
                        onChange={(val) => setPickedElementId(val)}
                        placeholder="Select element..."
                        searchPlaceholder="Search elements..."
                        className="min-w-[160px] flex-1"
                      />
                      <select
                        value={pickedScope}
                        onChange={(e) => setPickedScope(e.target.value as 'all' | 'allies' | 'foes')}
                        className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-white"
                      >
                        <option value="all">Scope: All</option>
                        <option value="allies">Scope: Allies</option>
                        <option value="foes">Scope: Foes</option>
                      </select>
                      <input
                        type="text"
                        value={pickedVarKey}
                        onChange={(e) => setPickedVarKey(e.target.value)}
                        placeholder="Var key (e.g. dmg)"
                        className="w-24 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-[11px] text-white"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedElMeta && (
                        <button
                          type="button"
                          onClick={() => {
                            const fn =
                              selectedElMeta._cat === 'Buff'
                                ? `countWithBuff('${selectedElMeta.id}', '${pickedScope}')`
                                : selectedElMeta._cat === 'Barrier'
                                ? `countWithBarrier('${selectedElMeta.id}', '${pickedScope}')`
                                : selectedElMeta._cat === 'Item'
                                ? `countWithItem('${selectedElMeta.id}', '${pickedScope}')`
                                : `hasField('${selectedElMeta.id}')`;
                            insertToken(fn);
                          }}
                          className="rounded border border-indigo-500/40 bg-indigo-500/15 px-2 py-0.5 font-mono text-[10px] text-indigo-200 hover:bg-indigo-500/30"
                        >
                          {selectedElMeta._cat === 'Field' ? '+ hasField(...)' : `+ countWith${selectedElMeta._cat}(...)`}
                        </button>
                      )}
                      {selectedElMeta?._cat === 'Buff' && (
                        <button
                          type="button"
                          onClick={() =>
                            insertToken(`sumBuffStacks('${selectedElMeta.id}', '${pickedScope}')`)
                          }
                          className="rounded border border-indigo-500/40 bg-indigo-500/15 px-2 py-0.5 font-mono text-[10px] text-indigo-200 hover:bg-indigo-500/30"
                        >
                          + sumBuffStacks(...)
                        </button>
                      )}
                      {selectedElMeta && (
                        <button
                          type="button"
                          onClick={() =>
                            insertToken(
                              `sumVar('${selectedElMeta.id}', '${pickedVarKey.trim() || 'dmg'}', '${pickedScope}')`
                            )
                          }
                          className="rounded border border-fuchsia-500/40 bg-fuchsia-500/15 px-2 py-0.5 font-mono text-[10px] text-fuchsia-200 hover:bg-fuchsia-500/30"
                        >
                          + sumVar(..., &apos;{pickedVarKey.trim() || 'dmg'}&apos;)
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => insertToken(`thisVar('${pickedVarKey.trim() || 'dmg'}')`)}
                        className="rounded border border-fuchsia-500/40 bg-fuchsia-500/15 px-2 py-0.5 font-mono text-[10px] text-fuchsia-200 hover:bg-fuchsia-500/30"
                      >
                        + thisVar(&apos;{pickedVarKey.trim() || 'dmg'}&apos;)
                      </button>
                    </div>
                  </div>
                )}

                {FORMULA_TOKEN_GROUPS.map((grp) => (
                  <div key={grp.group} className="flex flex-wrap items-center gap-1.5">
                    <span className="w-24 shrink-0 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      {grp.group}:
                    </span>
                    {grp.tokens.map((tok) => (
                      <button
                        key={tok.label}
                        type="button"
                        title={tok.hint}
                        onClick={() => insertToken(tok.insert)}
                        className="rounded border border-fuchsia-500/30 bg-fuchsia-500/10 px-1.5 py-0.5 font-mono text-[10px] text-fuchsia-200 hover:bg-fuchsia-500/25"
                      >
                        {tok.label}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="mt-2 text-[11px] text-indigo-300">
        Formula preview: <span className="font-semibold">{describeFormula(value, db)}</span>
      </div>
    </div>
  );
}
