import { useState } from 'react';
import { BarChart3, Shield, Sparkles, Swords, X } from 'lucide-react';
import type { CharacterBattleStats, TeamSide } from '../../types/game';
import { resolveAssetUrl } from '../../utils/assets';

interface BattleStatsModalProps {
  stats: Record<string, CharacterBattleStats>;
  myTeam: TeamSide;
  turn: number;
  onClose: () => void;
}

type StatsTab = 'overview' | 'offense' | 'defense' | 'control';

function StatBar({
  label,
  value,
  max,
  color,
  sub,
}: {
  label: string;
  value: number;
  max: number;
  color: string;
  sub?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-slate-400">{label}</span>
        <span className="font-mono font-bold text-slate-100">
          {value.toLocaleString()}
          {sub ? <span className="ml-1 font-normal text-slate-400">{sub}</span> : null}
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function BattleStatsModal({ stats, myTeam, turn, onClose }: BattleStatsModalProps) {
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <BarChart3 className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-base font-black text-white">Battle Statistics</h2>
              <p className="text-[11px] text-slate-400">
                World Turn {turn} · {rows.length} combatant{rows.length === 1 ? '' : 's'} tracked
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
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
            <div className="py-12 text-center text-sm text-slate-400">No statistics recorded yet.</div>
          ) : (
            rows.map((r) => {
              const isAlly = r.team === myTeam;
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
                      <img
                        src={resolveAssetUrl(r.icon)}
                        alt={r.name}
                        className="h-9 w-9 rounded-lg border border-slate-700 object-cover"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-white">{r.name}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                              isAlly ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {isAlly ? 'Ally' : 'Enemy'} · {r.kind}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Actions: {r.actionsResolved}/{r.actionsProjected} resolved
                          {r.actionsFailed > 0 ? ` (${r.actionsFailed} failed)` : ''} · Kills: {r.kills} · Deaths: {r.deaths}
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
                      />
                      <StatBar
                        label="Effective Healing"
                        value={r.healingEffective}
                        max={maxHeal}
                        color="bg-emerald-500"
                        sub={r.overhealing > 0 ? `(+${r.overhealing} over)` : undefined}
                      />
                      <StatBar
                        label="Damage Mitigated"
                        value={r.damageMitigatedTotal}
                        max={maxMit}
                        color="bg-cyan-400"
                      />
                    </div>
                  )}

                  {tab === 'offense' && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <StatBar
                        label="Damage Projected"
                        value={r.damageProjected}
                        max={maxDmgProj}
                        color="bg-orange-400"
                      />
                      <StatBar
                        label="Effective Life Damage"
                        value={r.damageDealt}
                        max={maxDmgDealt}
                        color="bg-rose-500"
                        sub={r.overkillDamage > 0 ? `(${r.overkillDamage} overkill)` : undefined}
                      />
                      <StatBar
                        label="Barrier Damage Dealt"
                        value={r.barrierDamageDealt}
                        max={maxDmgDealt}
                        color="bg-amber-400"
                      />
                      <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-2 text-center text-[11px]">
                        <div>
                          <div className="text-slate-400">Crits</div>
                          <div className="font-mono font-bold text-amber-300">{r.critsLanded}</div>
                        </div>
                        <div>
                          <div className="text-slate-400">Over-Crits</div>
                          <div className="font-mono font-bold text-orange-300">{r.overCritsLanded}</div>
                        </div>
                        <div>
                          <div className="text-slate-400">Life Drained</div>
                          <div className="font-mono font-bold text-fuchsia-300">{r.lifeDrained}</div>
                        </div>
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
                        />
                        <StatBar
                          label="Total Mitigated"
                          value={r.damageMitigatedTotal}
                          max={maxMit}
                          color="bg-cyan-400"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-[11px] sm:grid-cols-4">
                        <div>
                          <div className="text-slate-400">By Defense (Res/Vuln)</div>
                          <div className="font-mono font-bold text-sky-300">{r.damageMitigatedByDefense}</div>
                        </div>
                        <div>
                          <div className="text-slate-400">By Barrier</div>
                          <div className="font-mono font-bold text-amber-300">
                            {r.damageMitigatedByBarrier}
                            {r.barrierBroken > 0 ? ` (${r.barrierBroken} broken)` : ''}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400">By Protection</div>
                          <div className="font-mono font-bold text-indigo-300">
                            {r.damageMitigatedByProtection}
                            {r.actionsBlockedByProtection > 0 ? ` (${r.actionsBlockedByProtection} blk)` : ''}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400">By Effects</div>
                          <div className="font-mono font-bold text-teal-300">{r.damageMitigatedByEffects}</div>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-3 text-[11px] text-slate-300">
                        <span>Healing Received: <strong className="text-emerald-300">{r.healingReceived}</strong></span>
                        <span>Barrier Built: <strong className="text-amber-300">{r.barrierBuilt}</strong></span>
                        <span>Life Drained From: <strong className="text-fuchsia-300">{r.lifeDrainedFrom}</strong></span>
                      </div>
                    </div>
                  )}

                  {tab === 'control' && (
                    <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-[11px] sm:grid-cols-4">
                      <div>
                        <div className="text-slate-400">Denials Applied / Taken</div>
                        <div className="font-mono font-bold text-rose-300">
                          {r.denialsApplied} / {r.denialsTaken}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">Actions Denied</div>
                        <div className="font-mono font-bold text-amber-300">{r.actionsDenied}</div>
                      </div>
                      <div>
                        <div className="text-slate-400">Protections Granted</div>
                        <div className="font-mono font-bold text-sky-300">{r.protectionsGranted}</div>
                      </div>
                      <div>
                        <div className="text-slate-400">Casts Interrupted</div>
                        <div className="font-mono font-bold text-violet-300">{r.castsInterrupted}</div>
                      </div>
                      <div>
                        <div className="text-slate-400">Buffs Applied / Dispelled</div>
                        <div className="font-mono font-bold text-emerald-300">
                          {r.buffsApplied} / {r.buffsDispelled}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">Fields Established</div>
                        <div className="font-mono font-bold text-orange-300">{r.fieldsEstablished}</div>
                      </div>
                      <div>
                        <div className="text-slate-400">Minions Spawned</div>
                        <div className="font-mono font-bold text-teal-300">{r.minionsSpawned}</div>
                      </div>
                      <div>
                        <div className="text-slate-400">Status / Force Mods</div>
                        <div className="font-mono font-bold text-indigo-300">
                          {r.statusChangesDone} / {r.forceModsDone}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
