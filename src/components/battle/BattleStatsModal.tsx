import { useId, useState } from 'react';
import { BarChart3, ChevronDown, ChevronRight, Shield, Sparkles, Swords, X } from 'lucide-react';
import type { CharacterBattleStats, StatEffectInstance, TeamSide } from '../../types/game';
import { AssetImg } from '../common/AssetImg';
import { ModalDialog } from '../common/ModalDialog';

interface BattleStatsModalProps {
  stats: Record<string, CharacterBattleStats>;
  myTeam: TeamSide;
  turn: number;
  onClose: () => void;
}

type StatsTab = 'overview' | 'offense' | 'defense' | 'control';

interface BreakdownItem {
  label: string;
  value: number;
  pct: number;
}

function getBreakdownItems(map?: Record<string, number>): BreakdownItem[] {
  if (!map) return [];
  const entries = Object.entries(map).filter(([, v]) => Number.isFinite(v) && v > 0);
  if (entries.length === 0) return [];
  const total = entries.reduce((sum, [, v]) => sum + v, 0);
  return entries
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([label, value]) => ({
      label,
      value,
      pct: total > 0 ? Math.round((value / total) * 100) : 0,
    }));
}

function mergeBreakdowns(...maps: Array<Record<string, number> | undefined>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of maps) {
    if (!m) continue;
    for (const [k, v] of Object.entries(m)) {
      if (v > 0) out[k] = (out[k] ?? 0) + v;
    }
  }
  return out;
}

function mergeInstances(
  ...maps: Array<Record<string, StatEffectInstance[]> | undefined>
): Record<string, StatEffectInstance[]> {
  const out: Record<string, StatEffectInstance[]> = {};
  for (const m of maps) {
    if (!m) continue;
    for (const [k, arr] of Object.entries(m)) {
      if (!arr || arr.length === 0) continue;
      if (!out[k]) out[k] = [];
      out[k].push(...arr);
    }
  }
  for (const arr of Object.values(out)) {
    arr.sort((a, b) => a.turn - b.turn);
  }
  return out;
}

function formatTopLine(map?: Record<string, number>): string | null {
  const items = getBreakdownItems(map);
  if (items.length === 0) return null;
  const top = items[0];
  return `Top: ${top.label} (${top.pct}%)`;
}

function InstanceRow({
  inst,
  unit,
  perspective = 'neutral',
}: {
  inst: StatEffectInstance;
  unit: string;
  perspective: 'outgoing' | 'incoming' | 'neutral';
}) {
  const m = inst.modifiers;
  const counterparty =
    perspective === 'outgoing'
      ? `→ ${inst.targetName}`
      : perspective === 'incoming'
      ? `← ${inst.casterName}`
      : inst.casterName === inst.targetName
      ? inst.targetName
      : `${inst.casterName} → ${inst.targetName}`;
  const hasDelta = inst.projected !== undefined && inst.projected !== inst.effective;

  const chips: Array<{ text: string; cls: string }> = [];
  if (m?.critTier && m.critTier > 0) {
    chips.push({
      text:
        m.critTier > 1
          ? `OVER-CRIT ×${m.critTier}${m.critMult ? ` (×${m.critMult})` : ''}`
          : `CRIT${m.critMult ? ` (×${m.critMult})` : '!'}`,
      cls: 'bg-amber-500/20 text-amber-200 border-amber-500/40',
    });
  }
  if (m?.power) {
    chips.push({
      text: `Pow ${m.power > 0 ? `+${m.power}` : m.power}`,
      cls: 'bg-rose-500/15 text-rose-200 border-rose-500/30',
    });
  }
  if (m?.potential) {
    chips.push({
      text: `Pot ${m.potential > 0 ? `+${m.potential}` : m.potential}`,
      cls: 'bg-orange-500/15 text-orange-200 border-orange-500/30',
    });
  }
  if (m?.resistance) {
    chips.push({
      text: `Res ${m.resistance > 0 ? `+${m.resistance}` : m.resistance}`,
      cls: 'bg-sky-500/15 text-sky-200 border-sky-500/30',
    });
  }
  if (m?.vulnerability) {
    chips.push({
      text: `Vuln ${m.vulnerability > 0 ? `+${m.vulnerability}` : m.vulnerability}`,
      cls: 'bg-violet-500/15 text-violet-200 border-violet-500/30',
    });
  }
  if (m?.netMult !== undefined && m.netMult !== 1) {
    chips.push({
      text: `×${m.netMult}`,
      cls: 'bg-slate-800 text-slate-200 border-slate-700',
    });
  }
  if (m?.defenseMitigated && m.defenseMitigated > 0) {
    chips.push({
      text: `Def -${m.defenseMitigated}`,
      cls: 'bg-cyan-500/15 text-cyan-200 border-cyan-500/30',
    });
  }
  if (m?.barrierAbsorbed && m.barrierAbsorbed > 0) {
    chips.push({
      text: `Barrier ${m.barrierAbsorbed}`,
      cls: 'bg-amber-500/15 text-amber-200 border-amber-500/30',
    });
  }
  if (m?.effectMitigated && m.effectMitigated > 0) {
    chips.push({
      text: `Eff -${m.effectMitigated}`,
      cls: 'bg-teal-500/15 text-teal-200 border-teal-500/30',
    });
  }
  if (m?.note) {
    chips.push({
      text: m.note,
      cls: 'bg-slate-800/90 text-slate-300 border-slate-700',
    });
  }

  return (
    <div className="space-y-0.5 rounded border border-slate-800/80 bg-slate-900/80 px-2 py-1 text-[9.5px]">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="shrink-0 rounded bg-slate-800 px-1 py-0.2 font-mono text-[9px] font-bold text-slate-400">
            T{inst.turn}
          </span>
          <span className="truncate text-slate-200">{counterparty}</span>
          {inst.force && (
            <span className="shrink-0 rounded border border-slate-700 bg-slate-950 px-1 text-[8.5px] font-semibold text-slate-300">
              {inst.force}
            </span>
          )}
        </div>
        <div className="shrink-0 font-mono text-slate-100">
          {hasDelta ? (
            <>
              <span className="text-slate-400">{inst.projected!.toLocaleString()}</span>
              <span className="mx-1 text-slate-500">→</span>
              <span className="font-bold">
                {inst.effective.toLocaleString()}
                {unit}
              </span>
            </>
          ) : (
            <span className="font-bold">
              {inst.effective.toLocaleString()}
              {unit}
            </span>
          )}
        </div>
      </div>
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1 pt-0.5">
          {chips.map((c, idx) => (
            <span key={idx} className={`rounded border px-1 text-[8.5px] font-semibold ${c.cls}`}>
              {c.text}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function BreakdownList({
  items,
  unit = '',
  instancesMap,
  perspective = 'neutral',
}: {
  items: BreakdownItem[];
  unit?: string;
  instancesMap?: Record<string, StatEffectInstance[]>;
  perspective?: 'outgoing' | 'incoming' | 'neutral';
}) {
  const [expandedLabels, setExpandedLabels] = useState<Record<string, boolean>>({});
  if (items.length === 0) return null;

  const toggleLabel = (label: string) => {
    setExpandedLabels((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  return (
    <div className="space-y-1">
      {items.map((item) => {
        const instList = instancesMap?.[item.label] ?? [];
        const hasInstances = instList.length > 0;
        const isExpanded = Boolean(expandedLabels[item.label]);
        return (
          <div key={item.label} className="space-y-1">
            {hasInstances ? (
              <button
                type="button"
                onClick={() => toggleLabel(item.label)}
                className="flex w-full items-center justify-between gap-2 rounded px-1 py-0.5 text-left text-[10px] text-slate-300 transition hover:bg-slate-800/70 hover:text-amber-200"
              >
                <span className="flex min-w-0 items-center gap-1">
                  {isExpanded ? (
                    <ChevronDown className="h-3 w-3 shrink-0 text-amber-300" />
                  ) : (
                    <ChevronRight className="h-3 w-3 shrink-0 text-slate-500" />
                  )}
                  <span className="truncate">{item.label}</span>
                  <span className="shrink-0 rounded bg-slate-800 px-1 text-[8.5px] font-semibold text-slate-400">
                    {instList.length}×
                  </span>
                </span>
                <span className="shrink-0 font-mono text-slate-200">
                  {item.value.toLocaleString()}
                  {unit} <span className="text-slate-400">({item.pct}%)</span>
                </span>
              </button>
            ) : (
              <div className="flex items-center justify-between gap-2 px-1 text-[10px] text-slate-300">
                <span className="truncate">{item.label}</span>
                <span className="shrink-0 font-mono text-slate-200">
                  {item.value.toLocaleString()}
                  {unit} <span className="text-slate-400">({item.pct}%)</span>
                </span>
              </div>
            )}
            {hasInstances && isExpanded && (
              <div className="ml-3 space-y-1 border-l border-slate-700/80 pl-2">
                {instList.map((inst, idx) => (
                  <InstanceRow key={idx} inst={inst} unit={unit} perspective={perspective} />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function StatBar({
  label,
  value,
  max,
  color,
  sub,
  breakdown,
  instances,
  perspective = 'neutral',
  unit = '',
}: {
  label: string;
  value: number;
  max: number;
  color: string;
  sub?: string;
  breakdown?: Record<string, number>;
  instances?: Record<string, StatEffectInstance[]>;
  perspective?: 'outgoing' | 'incoming' | 'neutral';
  unit?: string;
}) {
  const [open, setOpen] = useState(false);
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const items = getBreakdownItems(breakdown);
  const topLabel = items.length > 0 ? `${items[0].label} (${items[0].pct}%)` : null;

  return (
    <div className="space-y-1 rounded-lg border border-slate-800/70 bg-slate-950/40 p-2">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-slate-300">{label}</span>
        <span className="font-mono font-bold text-slate-100">
          {value.toLocaleString()}
          {unit}
          {sub ? <span className="ml-1 font-normal text-slate-400">{sub}</span> : null}
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
      {topLabel && (
        <div className="pt-0.5">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="flex w-full items-center justify-between gap-1 text-[10px] text-slate-400 transition hover:text-amber-300"
          >
            <span className="truncate">Top: {topLabel}</span>
            <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold">
              Details
              {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            </span>
          </button>
          {open && (
            <div className="mt-1.5 rounded border border-slate-800 bg-slate-950/80 p-2">
              <BreakdownList items={items} unit={unit} instancesMap={instances} perspective={perspective} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface MetricBreakdownGroup {
  label: string;
  map?: Record<string, number>;
  instances?: Record<string, StatEffectInstance[]>;
  perspective?: 'outgoing' | 'incoming' | 'neutral';
  unit?: string;
}

function ExpandableMetricCard({
  title,
  valueText,
  legend,
  valueClassName = 'text-white',
  primaryBreakdown,
  groups,
  badge,
}: {
  title: string;
  valueText: string;
  legend?: string;
  valueClassName?: string;
  primaryBreakdown?: Record<string, number>;
  groups: MetricBreakdownGroup[];
  badge?: string;
}) {
  const [open, setOpen] = useState(false);
  const nonEmptyGroups = groups
    .map((g) => ({ ...g, items: getBreakdownItems(g.map) }))
    .filter((g) => g.items.length > 0);
  const topLine = formatTopLine(primaryBreakdown ?? nonEmptyGroups[0]?.map);

  return (
    <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-[11px]">
      <div className="flex items-start justify-between gap-2">
        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
          {title}
        </div>
        {badge && (
          <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-semibold text-slate-300">
            {badge}
          </span>
        )}
      </div>
      <div className={`mt-1 font-mono text-sm font-bold ${valueClassName}`}>{valueText}</div>
      {legend && <div className="mt-0.5 text-[10px] leading-tight text-slate-500">{legend}</div>}
      {nonEmptyGroups.length > 0 && (
        <div className="mt-1.5 border-t border-slate-800/80 pt-1">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="flex w-full items-center justify-between gap-1 text-[10px] text-slate-400 transition hover:text-amber-300"
          >
            <span className="truncate">{topLine ?? 'Source breakdown'}</span>
            <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold">
              Details
              {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            </span>
          </button>
          {open && (
            <div className="mt-1.5 space-y-2 rounded border border-slate-800 bg-slate-950/90 p-2">
              {nonEmptyGroups.map((g) => (
                <div key={g.label}>
                  {nonEmptyGroups.length > 1 && (
                    <div className="mb-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                      {g.label}
                    </div>
                  )}
                  <BreakdownList
                    items={g.items}
                    unit={g.unit}
                    instancesMap={g.instances}
                    perspective={g.perspective ?? 'neutral'}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function BattleStatsModal({ stats, myTeam, turn, onClose }: BattleStatsModalProps) {
  const titleId = useId();
  const [tab, setTab] = useState<StatsTab>('overview');
  const rows = Object.values(stats).sort((a, b) => {
    if (a.team !== b.team) return a.team === myTeam ? -1 : 1;
    if (a.kind !== b.kind) return a.kind === 'Hero' ? -1 : 1;
    return b.damageDealt - a.damageDealt;
  });

  const maxDmgDealt = Math.max(1, ...rows.map((r) => r.damageDealt + r.barrierDamageDealt));
  const maxDmgProj = Math.max(1, ...rows.map((r) => r.damageProjected));
  const maxHeal = Math.max(1, ...rows.map((r) => r.healingEffective));
  const maxMit = Math.max(1, ...rows.map((r) => r.damageMitigatedTotal));
  const maxTaken = Math.max(1, ...rows.map((r) => r.damageTaken));

  return (
    <ModalDialog onClose={onClose} ariaLabelledBy={titleId} panelClassName="w-full max-w-4xl">
      {({ requestClose }) => (
        <div className="flex max-h-[85vh] w-full flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <BarChart3 className="h-5 w-5 text-amber-400" />
              <div>
                <h2 id={titleId} className="text-base font-black text-white">
                  Battle Statistics
                </h2>
                <p className="text-[11px] text-slate-400">
                  World Turn {turn} · {rows.length} combatant{rows.length === 1 ? '' : 's'} tracked
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Close battle statistics"
              onClick={requestClose}
              className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5 border-b border-slate-800 bg-slate-950/60 px-5 py-2.5">
            {(
              [
                { id: 'overview', label: 'Overview', icon: BarChart3 },
                { id: 'offense', label: 'Offense', icon: Swords },
                { id: 'defense', label: 'Defense & Mitigation', icon: Shield },
                { id: 'control', label: 'Control & Utility', icon: Sparkles },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    tab === t.id
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-5">
            {rows.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                No statistics recorded yet.
              </div>
            ) : (
              rows.map((r) => {
                const isAlly = r.team === myTeam;
                const bd = r.breakdowns ?? {};
                const instMap = r.instances ?? {};
                const lifePlusBarrierBd = mergeBreakdowns(
                  bd.damageDealt,
                  bd.lifeDamageDealt ? {} : bd.barrierDamageDealt
                );
                const lifePlusBarrierInst = mergeInstances(
                  instMap.damageDealt,
                  instMap.lifeDamageDealt ? {} : instMap.barrierDamageDealt
                );
                const failedByDen = r.actionsFailedByDenial ?? r.actionsDenied ?? 0;
                const failedByProt = r.actionsFailedByProtection ?? 0;
                const avoidedByProt = r.actionsAvoidedByProtection ?? r.actionsBlockedByProtection ?? 0;
                const avoidedByDen = r.actionsAvoidedByDenial ?? 0;

                return (
                  <div
                    key={r.instanceId}
                    className={`rounded-xl border p-4 ${
                      isAlly
                        ? 'border-emerald-500/25 bg-emerald-950/15'
                        : 'border-rose-500/25 bg-rose-950/15'
                    }`}
                  >
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <AssetImg
                          src={r.icon}
                          alt={r.name}
                          className="h-9 w-9 rounded-lg border border-slate-700 object-cover"
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-white">{r.name}</span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                isAlly
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-rose-500/20 text-rose-300'
                              }`}
                            >
                              {isAlly ? 'Ally' : 'Enemy'} · {r.kind}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Actions: {r.actionsResolved}/{r.actionsProjected} resolved
                            {r.actionsFailed > 0 ? ` (${r.actionsFailed} failed)` : ''} · Kills:{' '}
                            {r.kills} · Deaths: {r.deaths}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
                        <span className="rounded bg-slate-900/90 px-2 py-0.5 text-rose-300">
                          DMG {r.damageDealt + r.barrierDamageDealt}
                        </span>
                        <span className="rounded bg-slate-900/90 px-2 py-0.5 text-emerald-300">
                          HEAL {r.healingEffective}
                        </span>
                        <span className="rounded bg-slate-900/90 px-2 py-0.5 text-cyan-300">
                          MIT {r.damageMitigatedTotal}
                        </span>
                      </div>
                    </div>

                    {tab === 'overview' && (
                      <div className="grid gap-3 sm:grid-cols-3">
                        <StatBar
                          label="Damage Dealt (Life + Barrier)"
                          value={r.damageDealt + r.barrierDamageDealt}
                          max={maxDmgDealt}
                          color="bg-rose-500"
                          breakdown={lifePlusBarrierBd}
                          instances={lifePlusBarrierInst}
                          perspective="outgoing"
                        />
                        <StatBar
                          label="Effective Healing"
                          value={r.healingEffective}
                          max={maxHeal}
                          color="bg-emerald-500"
                          sub={r.overhealing > 0 ? `(+${r.overhealing} over)` : undefined}
                          breakdown={bd.healingEffective}
                          instances={instMap.healingEffective}
                          perspective="outgoing"
                        />
                        <StatBar
                          label="Damage Mitigated"
                          value={r.damageMitigatedTotal}
                          max={maxMit}
                          color="bg-cyan-400"
                          breakdown={bd.damageMitigatedTotal}
                          instances={instMap.damageMitigatedTotal}
                          perspective="incoming"
                        />
                      </div>
                    )}

                    {tab === 'offense' && (
                      <div className="space-y-2.5">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <StatBar
                            label="Damage Projected"
                            value={r.damageProjected}
                            max={maxDmgProj}
                            color="bg-orange-400"
                            breakdown={bd.damageProjected}
                            instances={instMap.damageProjected}
                            perspective="outgoing"
                          />
                          <StatBar
                            label="Effective Life Damage"
                            value={r.damageDealt}
                            max={maxDmgDealt}
                            color="bg-rose-500"
                            sub={r.overkillDamage > 0 ? `(${r.overkillDamage} overkill)` : undefined}
                            breakdown={bd.lifeDamageDealt ?? bd.damageDealt}
                            instances={instMap.lifeDamageDealt ?? instMap.damageDealt}
                            perspective="outgoing"
                          />
                          <StatBar
                            label="Barrier Damage Dealt"
                            value={r.barrierDamageDealt}
                            max={maxDmgDealt}
                            color="bg-amber-400"
                            breakdown={bd.barrierDamageDealt}
                            instances={instMap.barrierDamageDealt}
                            perspective="outgoing"
                          />
                          <StatBar
                            label="Life Drained"
                            value={r.lifeDrained}
                            max={Math.max(1, r.lifeDrained)}
                            color="bg-fuchsia-500"
                            breakdown={bd.lifeDrained}
                            instances={instMap.lifeDrained}
                            perspective="outgoing"
                          />
                        </div>
                        <div className="grid gap-2 sm:grid-cols-3">
                          <ExpandableMetricCard
                            title="Crits Landed"
                            valueText={String(r.critsLanded)}
                            valueClassName="text-amber-300"
                            primaryBreakdown={bd.critsLanded}
                            groups={[{ label: 'Crits', map: bd.critsLanded, instances: instMap.critsLanded, perspective: 'outgoing' }]}
                          />
                          <ExpandableMetricCard
                            title="Over-Crits Landed"
                            valueText={String(r.overCritsLanded)}
                            valueClassName="text-orange-300"
                            primaryBreakdown={bd.overCritsLanded}
                            groups={[{ label: 'Over-Crits', map: bd.overCritsLanded, instances: instMap.overCritsLanded, perspective: 'outgoing' }]}
                          />
                          <ExpandableMetricCard
                            title="Overkill Damage"
                            valueText={String(r.overkillDamage)}
                            valueClassName="text-rose-300"
                            primaryBreakdown={bd.overkillDamage}
                            groups={[{ label: 'Overkill', map: bd.overkillDamage, instances: instMap.overkillDamage, perspective: 'outgoing' }]}
                          />
                        </div>
                      </div>
                    )}

                    {tab === 'defense' && (
                      <div className="space-y-2.5">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <StatBar
                            label="Damage Taken"
                            value={r.damageTaken}
                            max={maxTaken}
                            color="bg-rose-500"
                            sub={r.timesCrit > 0 ? `(${r.timesCrit} crits taken)` : undefined}
                            breakdown={bd.damageTaken}
                            instances={instMap.damageTaken}
                            perspective="incoming"
                          />
                          <StatBar
                            label="Total Mitigated"
                            value={r.damageMitigatedTotal}
                            max={maxMit}
                            color="bg-cyan-400"
                            breakdown={bd.damageMitigatedTotal}
                            instances={instMap.damageMitigatedTotal}
                            perspective="incoming"
                          />
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                          <ExpandableMetricCard
                            title="By Defense (Res/Vuln)"
                            valueText={r.damageMitigatedByDefense.toLocaleString()}
                            valueClassName="text-sky-300"
                            primaryBreakdown={bd.damageMitigatedByDefense}
                            groups={[{ label: 'Defense', map: bd.damageMitigatedByDefense, instances: instMap.damageMitigatedByDefense, perspective: 'incoming' }]}
                          />
                          <ExpandableMetricCard
                            title="By Barrier"
                            valueText={r.damageMitigatedByBarrier.toLocaleString()}
                            badge={r.barrierBroken > 0 ? `${r.barrierBroken} broken` : undefined}
                            valueClassName="text-amber-300"
                            primaryBreakdown={bd.damageMitigatedByBarrier}
                            groups={[{ label: 'Barrier', map: bd.damageMitigatedByBarrier, instances: instMap.damageMitigatedByBarrier, perspective: 'incoming' }]}
                          />
                          <ExpandableMetricCard
                            title="By Protection"
                            valueText={r.damageMitigatedByProtection.toLocaleString()}
                            badge={avoidedByProt > 0 ? `${avoidedByProt} avoided` : undefined}
                            valueClassName="text-indigo-300"
                            primaryBreakdown={bd.damageMitigatedByProtection}
                            groups={[{ label: 'Protection', map: bd.damageMitigatedByProtection, instances: instMap.damageMitigatedByProtection, perspective: 'incoming' }]}
                          />
                          <ExpandableMetricCard
                            title="By Effects"
                            valueText={r.damageMitigatedByEffects.toLocaleString()}
                            valueClassName="text-teal-300"
                            primaryBreakdown={bd.damageMitigatedByEffects}
                            groups={[{ label: 'Effects', map: bd.damageMitigatedByEffects, instances: instMap.damageMitigatedByEffects, perspective: 'incoming' }]}
                          />
                        </div>
                        <div className="grid gap-2 sm:grid-cols-3">
                          <ExpandableMetricCard
                            title="Healing Received"
                            valueText={r.healingReceived.toLocaleString()}
                            valueClassName="text-emerald-300"
                            primaryBreakdown={bd.healingReceived}
                            groups={[{ label: 'Sources', map: bd.healingReceived, instances: instMap.healingReceived, perspective: 'incoming' }]}
                          />
                          <ExpandableMetricCard
                            title="Barrier Built"
                            valueText={r.barrierBuilt.toLocaleString()}
                            valueClassName="text-amber-300"
                            primaryBreakdown={bd.barrierBuilt}
                            groups={[{ label: 'Barriers', map: bd.barrierBuilt, instances: instMap.barrierBuilt, perspective: 'outgoing' }]}
                          />
                          <ExpandableMetricCard
                            title="Life Drained From"
                            valueText={r.lifeDrainedFrom.toLocaleString()}
                            valueClassName="text-fuchsia-300"
                            primaryBreakdown={bd.lifeDrainedFrom}
                            groups={[{ label: 'Sources', map: bd.lifeDrainedFrom, instances: instMap.lifeDrainedFrom, perspective: 'incoming' }]}
                          />
                        </div>
                      </div>
                    )}

                    {tab === 'control' && (
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        <ExpandableMetricCard
                          title="Denials"
                          valueText={`${r.denialsApplied} / ${r.denialsTaken} / ${r.denialTurnsApplied ?? 0} / ${r.denialTurnsTaken ?? 0}`}
                          legend="Applied / Taken / Turns Applied / Turns Taken"
                          valueClassName="text-rose-300"
                          primaryBreakdown={bd.denialTurnsApplied ?? bd.denialsApplied}
                          groups={[
                            { label: 'Applied', map: bd.denialsApplied, instances: instMap.denialsApplied, perspective: 'outgoing' },
                            { label: 'Taken', map: bd.denialsTaken, instances: instMap.denialsTaken, perspective: 'incoming' },
                            { label: 'Turns Applied', map: bd.denialTurnsApplied, unit: 't' },
                            { label: 'Turns Taken', map: bd.denialTurnsTaken, unit: 't' },
                          ]}
                        />
                        <ExpandableMetricCard
                          title="Denial Outcomes"
                          valueText={`${r.successfulDenials ?? 0} / ${failedByDen} / ${failedByProt}`}
                          legend="Successful Denials / Failed by Denial / Failed by Protection"
                          valueClassName="text-amber-300"
                          primaryBreakdown={bd.successfulDenials ?? bd.actionsFailedByDenial}
                          groups={[
                            { label: 'Successful Denials', map: bd.successfulDenials, instances: instMap.successfulDenials, perspective: 'neutral' },
                            { label: 'Failed by Denial', map: bd.actionsFailedByDenial, instances: instMap.actionsFailedByDenial, perspective: 'outgoing' },
                            { label: 'Failed by Protection', map: bd.actionsFailedByProtection, instances: instMap.actionsFailedByProtection, perspective: 'outgoing' },
                          ]}
                        />
                        <ExpandableMetricCard
                          title="Protections"
                          valueText={`${r.protectionsGranted} / ${r.protectionsTaken ?? 0} / ${r.protectionTurnsApplied ?? 0} / ${r.protectionTurnsTaken ?? 0}`}
                          legend="Granted / Taken / Turns Granted / Turns Taken"
                          valueClassName="text-sky-300"
                          primaryBreakdown={bd.protectionTurnsApplied ?? bd.protectionsGranted}
                          groups={[
                            { label: 'Granted', map: bd.protectionsGranted, instances: instMap.protectionsGranted, perspective: 'outgoing' },
                            { label: 'Taken', map: bd.protectionsTaken, instances: instMap.protectionsTaken, perspective: 'incoming' },
                            { label: 'Turns Granted', map: bd.protectionTurnsApplied, unit: 't' },
                            { label: 'Turns Taken', map: bd.protectionTurnsTaken, unit: 't' },
                          ]}
                        />
                        <ExpandableMetricCard
                          title="Protection Outcomes"
                          valueText={`${r.successfulProtections ?? 0} / ${avoidedByProt} / ${avoidedByDen}`}
                          legend="Successful Protections / Avoided by Protection / Avoided by Denial"
                          valueClassName="text-indigo-300"
                          primaryBreakdown={bd.successfulProtections ?? bd.actionsAvoidedByProtection}
                          groups={[
                            { label: 'Successful Protections', map: bd.successfulProtections, instances: instMap.successfulProtections, perspective: 'neutral' },
                            { label: 'Avoided by Protection', map: bd.actionsAvoidedByProtection, instances: instMap.actionsAvoidedByProtection, perspective: 'incoming' },
                            { label: 'Avoided by Denial', map: bd.actionsAvoidedByDenial, instances: instMap.actionsAvoidedByDenial, perspective: 'incoming' },
                          ]}
                        />
                        <ExpandableMetricCard
                          title="Buffs"
                          valueText={`${r.buffsApplied} / ${r.buffsTaken ?? 0} / ${r.buffTurnsApplied ?? 0} / ${r.buffTurnsTaken ?? 0}`}
                          legend="Applied / Taken / Turns Applied / Turns Taken"
                          badge={r.buffsDispelled > 0 ? `${r.buffsDispelled} dispelled` : undefined}
                          valueClassName="text-emerald-300"
                          primaryBreakdown={bd.buffTurnsApplied ?? bd.buffsApplied}
                          groups={[
                            { label: 'Applied', map: bd.buffsApplied, instances: instMap.buffsApplied, perspective: 'outgoing' },
                            { label: 'Taken', map: bd.buffsTaken, instances: instMap.buffsTaken, perspective: 'incoming' },
                            { label: 'Turns Applied', map: bd.buffTurnsApplied, unit: 't' },
                            { label: 'Turns Taken', map: bd.buffTurnsTaken, unit: 't' },
                            { label: 'Dispelled', map: bd.buffsDispelled, instances: instMap.buffsDispelled, perspective: 'outgoing' },
                          ]}
                        />
                        <ExpandableMetricCard
                          title="Fields"
                          valueText={`${r.fieldsEstablished} / ${r.fieldsDestroyed ?? 0} / ${r.fieldTurnsUp ?? 0}`}
                          legend="Created / Destroyed / Turns Up"
                          valueClassName="text-orange-300"
                          primaryBreakdown={bd.fieldTurnsUp ?? bd.fieldsEstablished}
                          groups={[
                            { label: 'Created', map: bd.fieldsEstablished, instances: instMap.fieldsEstablished, perspective: 'outgoing' },
                            { label: 'Destroyed', map: bd.fieldsDestroyed, instances: instMap.fieldsDestroyed, perspective: 'outgoing' },
                            { label: 'Turns Up', map: bd.fieldTurnsUp, unit: 't' },
                          ]}
                        />
                        <ExpandableMetricCard
                          title="Minions"
                          valueText={`${r.minionsSpawned} / ${r.minionsDestroyed ?? 0} / ${r.minionTurnsUp ?? 0}`}
                          legend="Spawned / Destroyed / Turns Up"
                          valueClassName="text-teal-300"
                          primaryBreakdown={bd.minionTurnsUp ?? bd.minionsSpawned}
                          groups={[
                            { label: 'Spawned', map: bd.minionsSpawned, instances: instMap.minionsSpawned, perspective: 'outgoing' },
                            { label: 'Destroyed', map: bd.minionsDestroyed, instances: instMap.minionsDestroyed, perspective: 'outgoing' },
                            { label: 'Turns Up', map: bd.minionTurnsUp, unit: 't' },
                          ]}
                        />
                        <ExpandableMetricCard
                          title="Status Modifiers"
                          valueText={`${r.statusModsPosCount ?? 0} / ${r.statusModsNegCount ?? 0} / +${r.statusModsPosTotal ?? 0} / -${r.statusModsNegTotal ?? 0}`}
                          legend="+Mods / -Mods / +Total / -Total"
                          valueClassName="text-cyan-300"
                          primaryBreakdown={bd.statusModsPos ?? bd.statusModsNeg}
                          groups={[
                            { label: 'Positive (+Total)', map: bd.statusModsPos, instances: instMap.statusModsPos, perspective: 'outgoing' },
                            { label: 'Negative (-Total)', map: bd.statusModsNeg, instances: instMap.statusModsNeg, perspective: 'outgoing' },
                          ]}
                        />
                        <ExpandableMetricCard
                          title="Force Modifiers"
                          valueText={`${r.forceModsPosCount ?? 0} / ${r.forceModsNegCount ?? 0} / +${r.forceModsPosTotal ?? 0} / -${r.forceModsNegTotal ?? 0}`}
                          legend="+Mods / -Mods / +Total / -Total"
                          valueClassName="text-violet-300"
                          primaryBreakdown={bd.forceModsPos ?? bd.forceModsNeg}
                          groups={[
                            { label: 'Positive (+Total)', map: bd.forceModsPos, instances: instMap.forceModsPos, perspective: 'outgoing' },
                            { label: 'Negative (-Total)', map: bd.forceModsNeg, instances: instMap.forceModsNeg, perspective: 'outgoing' },
                          ]}
                        />
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
