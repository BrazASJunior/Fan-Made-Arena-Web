import { useId, useState } from 'react';
import { BookOpen, Clock, Shield, Sparkles, Swords, X, Zap } from 'lucide-react';
import {
  ATB_THRESHOLD,
  computeCriticalParams,
  effectiveAtbSpeed,
  getEffectiveForceStat,
} from '../../engine/battleEngine';
import {
  ALL_DENIALS,
  ALL_PROTECTIONS,
  FORCE_META,
  STAT_FORCE_KEYS,
} from '../../engine/taxonomy';
import type {
  ActiveControlSource,
  ActiveElementInstance,
  BattleCharacter,
  BattleSnapshot,
  GameDatabase,
  StatForceKey,
  TeamSide,
} from '../../types/game';
import { AssetImg } from '../common/AssetImg';
import { ModalDialog } from '../common/ModalDialog';

interface CharacterBattleInfoModalProps {
  character: BattleCharacter;
  snapshot: BattleSnapshot;
  db: GameDatabase;
  myTeam: TeamSide;
  onOpenStaticKit: () => void;
  onClose: () => void;
}

const FORCE_GROUP_ORDER = ['Special', 'Physical', 'Elemental', 'Natural', 'Mystical', 'Sensory'] as const;

function fmtNum(v: number): string {
  return Number.isInteger(v) ? String(v) : (Math.round(v * 100) / 100).toString();
}

function ControlRow({
  label,
  turns,
  sources,
  snapshot,
  tone,
}: {
  label: string;
  turns: number;
  sources: ActiveControlSource[];
  snapshot: BattleSnapshot;
  tone: 'denial' | 'protection';
}) {
  const pillCls =
    tone === 'denial'
      ? 'border-rose-500/35 bg-rose-950/30 text-rose-200'
      : 'border-sky-500/35 bg-sky-950/30 text-sky-200';
  return (
    <div className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${pillCls}`}>
      <div className="flex items-center justify-between gap-2 font-bold">
        <span>{label}</span>
        <span className="font-mono text-[10px]">{turns}t</span>
      </div>
      {sources.length > 0 && (
        <div className="mt-1 space-y-0.5 text-[10px] text-slate-300">
          {sources.map((src, i) => {
            const casterName = snapshot.characters[src.casterId]?.name ?? src.casterId;
            return (
              <div key={i} className="flex items-center justify-between gap-2">
                <span className="truncate">
                  {src.sourceName} <span className="text-slate-400">by {casterName}</span>
                </span>
                <span className="shrink-0 font-mono text-slate-400">
                  {src.remainingTurns < 0 ? 'while active' : `${src.remainingTurns}t`}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ElementInspectorRow({
  el,
  snapshot,
}: {
  el: ActiveElementInstance;
  snapshot: BattleSnapshot;
}) {
  const casterName = snapshot.characters[el.casterId]?.name ?? el.casterId;
  const varEntries = Object.entries(el.vars ?? {});
  const badges: string[] = [];
  if (el.permanent) badges.push('Permanent');
  else badges.push(`${el.duration}t`);
  if (el.decaying) badges.push('Decaying');
  if (el.sealed) badges.push('Sealed');
  if (el.expireOn === 'nextActionResolve') badges.push('Until next action');
  if (el.expireOn === 'castEnd') badges.push('Until cast ends');
  if (el.category === 'Item' && el.maxUsesPerBattle && el.maxUsesPerBattle > 0) {
    badges.push(`Uses ${el.usesRemaining ?? 0}/${el.maxUsesPerBattle}`);
  }

  return (
    <div className="rounded-lg border border-slate-800 bg-slate-950/75 p-2.5 text-[11px]">
      <div className="flex items-start gap-2.5">
        <AssetImg
          src={el.icon}
          alt={el.name}
          className="h-8 w-8 shrink-0 rounded-md border border-slate-700 object-cover"
        />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="truncate font-bold text-white">{el.name}</span>
              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-slate-300">
                {el.category}
              </span>
              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-300">
                {el.charges}×
              </span>
            </div>
            <span className="text-[10px] text-slate-400">from {casterName}</span>
          </div>

          <div className="flex flex-wrap gap-1">
            {badges.map((b) => (
              <span
                key={b}
                className="rounded border border-slate-700/80 bg-slate-900 px-1.5 py-0.5 text-[9px] font-semibold text-slate-300"
              >
                {b}
              </span>
            ))}
          </div>

          {el.statScalings && el.statScalings.length > 0 && (
            <div className="space-y-0.5 pt-0.5 text-[10px] text-cyan-200">
              {el.statScalings.map((sc) => (
                <div key={sc.id}>
                  Scales <span className="font-semibold">{sc.force} {sc.statType === 'Bonus' ? 'Potential' : sc.statType}</span>{' '}
                  <span className="font-mono text-slate-300">× ({sc.multiplierExpr})</span>
                </div>
              ))}
            </div>
          )}

          {el.castModifiers && (
            <div className="flex flex-wrap gap-1.5 pt-0.5 text-[10px] text-fuchsia-200">
              {el.castModifiers.castTimeMultiplierPct !== undefined && el.castModifiers.castTimeMultiplierPct !== 100 && (
                <span>Cast time: {el.castModifiers.castTimeMultiplierPct}%</span>
              )}
              {el.castModifiers.sequenceCountMultiplierPct !== undefined && el.castModifiers.sequenceCountMultiplierPct !== 100 && (
                <span>Sequences: {el.castModifiers.sequenceCountMultiplierPct}%</span>
              )}
              {el.castModifiers.randomizeTargetPerAction && <span>Randomizes target per action</span>}
            </div>
          )}

          {(varEntries.length > 0 || el.storage.length > 0) && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {varEntries.map(([k, v]) => (
                <span
                  key={k}
                  className="rounded border border-emerald-500/30 bg-emerald-950/30 px-1.5 py-0.5 font-mono text-[9.5px] text-emerald-200"
                >
                  {k}: {fmtNum(v)}
                </span>
              ))}
              {el.storage.length > 0 && (
                <span className="rounded border border-amber-500/30 bg-amber-950/30 px-1.5 py-0.5 font-mono text-[9.5px] text-amber-200">
                  Stored: {el.storage.length}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function CharacterBattleInfoModal({
  character: c,
  snapshot,
  db,
  myTeam,
  onOpenStaticKit,
  onClose,
}: CharacterBattleInfoModalProps) {
  const titleId = useId();
  const [showAllForces, setShowAllForces] = useState(false);

  const isAlly = c.team === myTeam;
  const masterName = c.masterId ? snapshot.characters[c.masterId]?.name : undefined;
  const totalBarrier = c.barriers.reduce((sum, b) => sum + b.charges, 0);
  const effSpeed = effectiveAtbSpeed(c.status.Speed);
  const lastSkillName = c.lastSkillId
    ? db.skills.find((s) => s.id === c.lastSkillId)?.name ?? c.lastSkillId
    : undefined;
  const critParams = computeCriticalParams(c, undefined, snapshot);
  const critVuln = getEffectiveForceStat(snapshot, c, 'Vulnerability', 'Critical');
  const critRes = getEffectiveForceStat(snapshot, c, 'Resistance', 'Critical');

  const activeDenials = ALL_DENIALS.filter((d) => c.denial[d] > 0);
  const activeProtections = ALL_PROTECTIONS.filter((p) => c.protection[p] > 0);
  const elements = [...c.buffs, ...c.barriers, ...c.items];
  const questEntries = Object.entries(c.questCounters ?? {});
  const capEntries = Object.entries(c.persistentCapsUsed ?? {});

  const forceRows = STAT_FORCE_KEYS.map((key: StatForceKey) => {
    const rawPow = c.power[key] ?? 0;
    const rawPot = c.bonus[key] ?? 0;
    const rawRes = c.resistance[key] ?? 0;
    const rawVuln = c.vulnerability[key] ?? 0;
    const effPow = getEffectiveForceStat(snapshot, c, 'Power', key);
    const effPot = getEffectiveForceStat(snapshot, c, 'Bonus', key);
    const effRes = getEffectiveForceStat(snapshot, c, 'Resistance', key);
    const effVuln = getEffectiveForceStat(snapshot, c, 'Vulnerability', key);
    const hasAny =
      key === 'Critical' ||
      rawPow !== 0 ||
      rawPot !== 0 ||
      rawRes !== 0 ||
      rawVuln !== 0 ||
      effPow !== 0 ||
      effPot !== 0 ||
      effRes !== 0 ||
      effVuln !== 0;
    return {
      key,
      group: FORCE_META[key]?.group ?? 'Special',
      color: FORCE_META[key]?.color ?? '#e2e8f0',
      rawPow,
      rawPot,
      rawRes,
      rawVuln,
      effPow,
      effPot,
      effRes,
      effVuln,
      hasAny,
    };
  })
    .filter((row) => showAllForces || row.hasAny)
    .sort((a, b) => {
      const ga = FORCE_GROUP_ORDER.indexOf(a.group as (typeof FORCE_GROUP_ORDER)[number]);
      const gb = FORCE_GROUP_ORDER.indexOf(b.group as (typeof FORCE_GROUP_ORDER)[number]);
      if (ga !== gb) return ga - gb;
      return a.key.localeCompare(b.key);
    });

  const renderStatCell = (eff: number, raw: number) => {
    const changed = Math.abs(eff - raw) > 0.001;
    const tone =
      eff > 0 ? 'text-emerald-300' : eff < 0 ? 'text-rose-300' : 'text-slate-500';
    return (
      <td className={`px-2 py-1 text-right font-mono text-[11px] ${tone}`}>
        {eff > 0 ? `+${fmtNum(eff)}` : fmtNum(eff)}
        {changed && (
          <span className="ml-1 text-[9.5px] text-amber-300">
            (base {raw > 0 ? `+${fmtNum(raw)}` : fmtNum(raw)})
          </span>
        )}
      </td>
    );
  };

  return (
    <ModalDialog onClose={onClose} ariaLabelledBy={titleId} panelClassName="w-full max-w-3xl">
      {({ requestClose }) => (
        <div className="flex max-h-[86vh] w-full flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <AssetImg
                src={c.icon}
                alt={c.name}
                className={`h-12 w-12 shrink-0 rounded-xl border object-cover ${
                  c.kind === 'Minion' ? 'border-teal-500/60' : 'border-slate-600'
                }`}
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 id={titleId} className="truncate text-base font-black text-white">
                    {c.name}
                  </h2>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold uppercase ${
                      isAlly
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {isAlly ? 'Ally' : 'Enemy'} · {c.kind}
                  </span>
                  {!c.alive && (
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-rose-400">
                      KO
                    </span>
                  )}
                </div>
                <div className="truncate text-[11px] text-slate-400">
                  {c.title}
                  {masterName ? ` · Master: ${masterName}` : ''}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenStaticKit}
                className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Full Kit
              </button>
              <button
                type="button"
                aria-label="Close live character inspector"
                onClick={requestClose}
                className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            {/* 1. Live Status & Turn State */}
            <section className="space-y-2.5">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
                <Zap className="h-3.5 w-3.5 text-amber-400" />
                Live Status &amp; Turn State
              </h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                  <div className="text-[10px] uppercase text-slate-400">Life (Cur / Max / Min)</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-emerald-300">
                    {c.status.Current_Life} / {c.status.Maximum_Life}{' '}
                    <span className="text-[11px] font-normal text-slate-400">
                      (min {c.status.Minimum_Life})
                    </span>
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                  <div className="text-[10px] uppercase text-slate-400">Barrier Total</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-cyan-300">
                    {totalBarrier}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                  <div className="text-[10px] uppercase text-slate-400">ATB Speed</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-sky-300">
                    {effSpeed}
                    {effSpeed !== c.status.Speed && (
                      <span className="ml-1 text-[10px] font-normal text-slate-400">
                        (raw {c.status.Speed})
                      </span>
                    )}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                  <div className="text-[10px] uppercase text-slate-400">Momentum</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-amber-300">
                    {fmtNum(c.status.Momentum)} / {ATB_THRESHOLD}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                  <div className="text-[10px] uppercase text-slate-400">Age</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-slate-100">
                    {c.age} turn{c.age === 1 ? '' : 's'}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                  <div className="text-[10px] uppercase text-slate-400">Last Skill / Streak</div>
                  <div className="mt-0.5 truncate text-xs font-bold text-slate-200">
                    {lastSkillName ? `${lastSkillName} (${c.skillStreak ?? 1}×)` : 'None yet'}
                  </div>
                </div>
              </div>

              {c.activeCast && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-amber-200">
                      <Clock className="h-3.5 w-3.5" />
                      Casting [{c.activeCast.skillName}]
                      <span className="text-[11px] font-normal text-amber-300/80">
                        → {snapshot.characters[c.activeCast.aimId]?.name ?? c.activeCast.aimId}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-amber-100">
                      {fmtNum(c.activeCast.elapsed)} / {fmtNum(c.activeCast.totalCastTime)}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {c.activeCast.actions.map((a) => (
                      <span
                        key={a.id}
                        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                          a.fired
                            ? 'border-emerald-500/35 bg-emerald-950/40 text-emerald-300'
                            : 'border-amber-500/30 bg-slate-950/60 text-slate-200'
                        }`}
                      >
                        {a.fired ? '✓ ' : ''}
                        {a.name} @{fmtNum(a.castTime)}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {c.extraActionChainSkillIds && c.extraActionChainSkillIds.length > 0 && (
                <div className="rounded-lg border border-fuchsia-500/35 bg-fuchsia-950/20 px-3 py-2 text-[11px] text-fuchsia-200">
                  <span className="font-bold">Extra-Action Chain ({c.extraActionChainSkillIds.length}/4):</span>{' '}
                  {c.extraActionChainSkillIds
                    .map((id) => db.skills.find((s) => s.id === id)?.name ?? id)
                    .join(' → ')}
                </div>
              )}
            </section>

            {/* 2. Active Force Modifiers */}
            <section className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
                  <Swords className="h-3.5 w-3.5 text-rose-400" />
                  Force Modifiers (Effective vs. Base)
                </h3>
                <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-400 hover:text-slate-200">
                  <input
                    type="checkbox"
                    checked={showAllForces}
                    onChange={(e) => setShowAllForces(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-950 text-amber-500"
                  />
                  Show all forces (including 0)
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-xl border border-amber-500/25 bg-amber-950/15 p-2.5 text-[11px] sm:grid-cols-4">
                <div>
                  <div className="text-[9.5px] uppercase text-slate-400">Crit Chance (Pot)</div>
                  <div className="font-mono font-bold text-amber-300">{fmtNum(critParams.critChancePct)}%</div>
                </div>
                <div>
                  <div className="text-[9.5px] uppercase text-slate-400">Crit Resistance</div>
                  <div className="font-mono font-bold text-sky-300">{fmtNum(critRes)}%</div>
                </div>
                <div>
                  <div className="text-[9.5px] uppercase text-slate-400">Crit Bonus Mult</div>
                  <div className="font-mono font-bold text-rose-300">
                    +{Math.round(critParams.critBonusMultiplier * 100)}% (×{fmtNum(1 + critParams.critBonusMultiplier)})
                  </div>
                </div>
                <div>
                  <div className="text-[9.5px] uppercase text-slate-400">Crit Vulnerability</div>
                  <div className="font-mono font-bold text-violet-300">{fmtNum(critVuln)}%</div>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400">
                      <th className="px-2.5 py-2">Force</th>
                      <th className="px-2 py-2 text-right">Power</th>
                      <th className="px-2 py-2 text-right">Potential</th>
                      <th className="px-2 py-2 text-right">Resistance</th>
                      <th className="px-2 py-2 text-right">Vulnerability</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {forceRows.map((row) => (
                      <tr key={row.key} className="hover:bg-slate-900/60">
                        <td className="px-2.5 py-1.5">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: row.color }}
                            />
                            <span className="font-semibold text-slate-200">{row.key}</span>
                            <span className="text-[9.5px] text-slate-500">{row.group}</span>
                          </div>
                        </td>
                        {renderStatCell(row.effPow, row.rawPow)}
                        {renderStatCell(row.effPot, row.rawPot)}
                        {renderStatCell(row.effRes, row.rawRes)}
                        {renderStatCell(row.effVuln, row.rawVuln)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* 3. Active Denials & Protections */}
            <section className="space-y-2.5">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
                <Shield className="h-3.5 w-3.5 text-sky-400" />
                Active Denials &amp; Protections
              </h3>
              {activeDenials.length === 0 && activeProtections.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-800 p-3 text-center text-[11px] text-slate-500">
                  No active Denials or Protections.
                </div>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {activeDenials.map((d) => (
                    <ControlRow
                      key={d}
                      label={d}
                      turns={c.denial[d]}
                      sources={(c.denialSources ?? []).filter((s) => s.key === d)}
                      snapshot={snapshot}
                      tone="denial"
                    />
                  ))}
                  {activeProtections.map((p) => (
                    <ControlRow
                      key={p}
                      label={p}
                      turns={c.protection[p]}
                      sources={(c.protectionSources ?? []).filter((s) => s.key === p)}
                      snapshot={snapshot}
                      tone="protection"
                    />
                  ))}
                </div>
              )}
            </section>

            {/* 4. Active Elements & Runtime Counters */}
            <section className="space-y-2.5">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
                <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                Active Buffs, Barriers &amp; Items ({elements.length})
              </h3>
              {elements.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-800 p-3 text-center text-[11px] text-slate-500">
                  No active Buffs, Barriers, or Items.
                </div>
              ) : (
                <div className="space-y-2">
                  {elements.map((el) => (
                    <ElementInspectorRow key={el.instanceId} el={el} snapshot={snapshot} />
                  ))}
                </div>
              )}

              {(questEntries.length > 0 || capEntries.length > 0) && (
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-[11px]">
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Quest &amp; Persistent Counters
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {questEntries.map(([k, v]) => (
                      <span
                        key={k}
                        className="rounded border border-amber-500/30 bg-amber-950/30 px-1.5 py-0.5 font-mono text-[10px] text-amber-200"
                      >
                        {k}: {fmtNum(v)}
                      </span>
                    ))}
                    {capEntries.map(([k, v]) => (
                      <span
                        key={k}
                        className="rounded border border-cyan-500/30 bg-cyan-950/30 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200"
                      >
                        cap[{k}]: {fmtNum(v)}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
