import { useState } from 'react';
import { ChevronDown, ChevronUp, Scale } from 'lucide-react';
import type { BalanceReport } from '../../engine/balance';

interface BalanceMeterProps {
  title?: string;
  report: BalanceReport;
  compact?: boolean;
}

export function BalanceMeter({ title = 'Power Balance', report, compact = false }: BalanceMeterProps) {
  const [expanded, setExpanded] = useState(false);

  const clampedPct = Math.max(-100, Math.min(100, report.score));
  // Map -100..+100 -> 0%..100% bar position around center 50%
  const markerLeft = 50 + clampedPct * 0.5;

  const badgeClass =
    report.verdict === 'underpowered'
      ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
      : report.verdict === 'overpowered'
      ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
      : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';

  const verdictText =
    report.verdict === 'underpowered'
      ? 'Underpowered (Needs Buff)'
      : report.verdict === 'overpowered'
      ? 'Overpowered (Needs Nerf)'
      : 'Balanced';

  return (
    <div className={`rounded-xl border border-slate-800 bg-slate-950/75 ${compact ? 'px-3 py-2' : 'p-3'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <Scale className="h-3.5 w-3.5 text-amber-400" />
          <span className="font-semibold text-slate-200">{title}:</span>
          <span
            className={`font-mono font-black ${
              report.score < -15
                ? 'text-sky-300'
                : report.score > 15
                ? 'text-rose-300'
                : 'text-emerald-300'
            }`}
          >
            {report.score > 0 ? `+${report.score}` : report.score}
          </span>
          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badgeClass}`}>
            {verdictText}
          </span>
        </div>

        {report.breakdown.length > 0 && (
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-amber-300"
          >
            <span>Breakdown</span>
            {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
        )}
      </div>

      {/* Centered Balance Gauge */}
      <div className="relative mt-2 h-2 w-full overflow-hidden rounded-full bg-gradient-to-r from-sky-500/35 via-emerald-500/35 to-rose-500/40">
        <div className="absolute left-1/2 top-0 h-full w-0.5 -translate-x-1/2 bg-white/40" />
        <div
          className={`absolute top-0 h-full w-2 -translate-x-1/2 rounded-full shadow ${
            report.verdict === 'underpowered'
              ? 'bg-sky-300'
              : report.verdict === 'overpowered'
              ? 'bg-rose-400'
              : 'bg-emerald-300'
          }`}
          style={{ left: `${markerLeft}%` }}
        />
      </div>

      {expanded && report.breakdown.length > 0 && (
        <div className="mt-2.5 grid gap-1 border-t border-slate-800/80 pt-2 text-[11px] sm:grid-cols-2">
          {report.breakdown.map((item, i) => (
            <div key={i} className="flex items-center justify-between gap-2 rounded bg-slate-900/70 px-2 py-1">
              <span className="truncate text-slate-300">{item.label}</span>
              <span
                className={`font-mono font-bold ${
                  item.points > 0 ? 'text-amber-300' : item.points < 0 ? 'text-sky-300' : 'text-slate-400'
                }`}
              >
                {item.points > 0 ? `+${item.points}` : item.points}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
