import { useState } from 'react';
import { ChevronDown, ChevronRight, Plus, Sparkles, Trash2 } from 'lucide-react';
import { symmetricalMultiplier } from '../../engine/battleEngine';
import { FORCE_META, STAT_FORCE_KEYS } from '../../engine/taxonomy';
import type { BaseForceStats, StatForceKey } from '../../types/game';

interface BaseForcesEditorProps {
  value?: BaseForceStats;
  onChange: (next: BaseForceStats | undefined) => void;
  title?: string;
}

type StatKind = 'power' | 'bonus' | 'resistance' | 'vulnerability';

const STAT_KINDS: Array<{ key: StatKind; label: string; hint: string }> = [
  { key: 'power', label: 'Power', hint: '+X% outgoing multiplier (inverse-fraction)' },
  { key: 'bonus', label: 'Potential', hint: '+0.1*X flat (+1% Crit chance on Critical)' },
  { key: 'resistance', label: 'Resistance', hint: '-0.1*X flat (-1% Crit chance on Critical)' },
  { key: 'vulnerability', label: 'Vulnerability', hint: '+X% incoming multiplier (negative = tough)' },
];

export function BaseForcesEditor({
  value,
  onChange,
  title = 'Innate Force Affinities (Optional)',
}: BaseForcesEditorProps) {
  const [open, setOpen] = useState(false);
  const [newForce, setNewForce] = useState<StatForceKey>('Critical');

  const activeForces = STAT_FORCE_KEYS.filter(
    (f) =>
      (value?.power?.[f] ?? 0) !== 0 ||
      (value?.bonus?.[f] ?? 0) !== 0 ||
      (value?.resistance?.[f] ?? 0) !== 0 ||
      (value?.vulnerability?.[f] ?? 0) !== 0
  );

  const [stagedForces, setStagedForces] = useState<StatForceKey[]>([]);
  const displayForces = Array.from(new Set<StatForceKey>([...activeForces, ...stagedForces]));

  const setStatVal = (force: StatForceKey, kind: StatKind, raw: number) => {
    const val = Number.isFinite(raw) ? Math.round(raw) : 0;
    const next: BaseForceStats = {
      power: { ...(value?.power ?? {}) },
      bonus: { ...(value?.bonus ?? {}) },
      resistance: { ...(value?.resistance ?? {}) },
      vulnerability: { ...(value?.vulnerability ?? {}) },
    };
    if (val === 0) {
      delete next[kind]![force];
    } else {
      next[kind]![force] = val;
    }
    const anyLeft = STAT_KINDS.some((k) => Object.keys(next[k.key] ?? {}).length > 0);
    onChange(anyLeft ? next : undefined);
  };

  const removeForceRow = (force: StatForceKey) => {
    setStagedForces((prev) => prev.filter((f) => f !== force));
    const next: BaseForceStats = {
      power: { ...(value?.power ?? {}) },
      bonus: { ...(value?.bonus ?? {}) },
      resistance: { ...(value?.resistance ?? {}) },
      vulnerability: { ...(value?.vulnerability ?? {}) },
    };
    for (const k of STAT_KINDS) delete next[k.key]![force];
    const anyLeft = STAT_KINDS.some((k) => Object.keys(next[k.key] ?? {}).length > 0);
    onChange(anyLeft ? next : undefined);
  };

  return (
    <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between text-left"
      >
        <div className="flex items-center gap-2">
          {open ? (
            <ChevronDown className="h-3.5 w-3.5 text-amber-300" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          )}
          <Sparkles className="h-3.5 w-3.5 text-amber-300" />
          <span className="text-xs font-bold text-slate-200">{title}</span>
          {activeForces.length > 0 ? (
            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
              {activeForces.length} active
            </span>
          ) : (
            <span className="text-[11px] text-slate-500">All Neutral (0)</span>
          )}
        </div>
        <div className="flex flex-wrap gap-1">
          {activeForces.slice(0, 4).map((f) => (
            <span
              key={f}
              className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px]"
              style={{ color: FORCE_META[f]?.color ?? '#e2e8f0' }}
            >
              {f}
            </span>
          ))}
        </div>
      </button>

      {open && (
        <div className="mt-3 space-y-2.5 border-t border-slate-800 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={newForce}
              onChange={(e) => setNewForce(e.target.value as StatForceKey)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-white"
            >
              {STAT_FORCE_KEYS.map((f) => (
                <option key={f} value={f}>
                  {f} {f === 'Critical' ? '(Crit Chance / Bonus)' : `(${FORCE_META[f].group})`}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                if (!displayForces.includes(newForce)) {
                  setStagedForces((prev) => [...prev, newForce]);
                }
              }}
              className="flex items-center gap-1 rounded-lg bg-amber-500/20 px-2.5 py-1 text-xs font-semibold text-amber-300 hover:bg-amber-500/30"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Force Affinity
            </button>
          </div>

          {displayForces.length > 0 && (
            <div className="space-y-2">
              {displayForces.map((force) => {
                const pwr = value?.power?.[force] ?? 0;
                const pot = value?.bonus?.[force] ?? 0;
                const res = value?.resistance?.[force] ?? 0;
                const vuln = value?.vulnerability?.[force] ?? 0;
                return (
                  <div
                    key={force}
                    className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className="text-xs font-bold"
                          style={{ color: FORCE_META[force]?.color ?? '#f8fafc' }}
                        >
                          {force}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {force === 'Critical'
                            ? `Crit Chance ${pot >= 0 ? '+' : ''}${pot}% · Crit Mult +${Math.round(50 * symmetricalMultiplier(pwr))}%`
                            : `Out ×${symmetricalMultiplier(pwr).toFixed(2)} (${pot >= 0 ? '+' : ''}${(pot * 0.1).toFixed(1)}) · In ×${symmetricalMultiplier(vuln).toFixed(2)} (${res >= 0 ? '-' : '+'}${Math.abs(res * 0.1).toFixed(1)})`}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeForceRow(force)}
                        className="rounded p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-300"
                        title="Remove affinity"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {STAT_KINDS.map((sk) => {
                        const curr = value?.[sk.key]?.[force] ?? 0;
                        return (
                          <label key={sk.key} className="block" title={sk.hint}>
                            <span className="mb-0.5 block text-[10px] text-slate-400">{sk.label}</span>
                            <input
                              type="number"
                              value={curr}
                              onChange={(e) => setStatVal(force, sk.key, Number(e.target.value))}
                              className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs font-semibold text-white"
                            />
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
