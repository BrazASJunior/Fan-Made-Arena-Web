import { useMemo, useState } from 'react';
import { HelpCircle, Search, X } from 'lucide-react';
import {
  computeAdventureDrawOdds,
  type AdventureDeckKind,
} from '../../engine/adventureRoll';
import { TALENT_RARITY_META } from '../../engine/talents';
import {
  TALENT_RARITY_LADDER,
  type AdventureRunState,
  type GameDatabase,
} from '../../types/game';
import { ModalDialog } from '../common/ModalDialog';

interface DrawOddsModalProps {
  run: AdventureRunState;
  db: GameDatabase;
  onClose: () => void;
}

const fmtPct = (p: number): string => {
  const pct = p * 100;
  if (pct === 0) return '0%';
  if (pct < 0.01) return '<0.01%';
  if (pct < 1) return `${pct.toFixed(2)}%`;
  return `${pct.toFixed(1)}%`;
};

export function DrawOddsModal({ run, db, onClose }: DrawOddsModalProps) {
  const [deckFilter, setDeckFilter] = useState<'all' | AdventureDeckKind>('all');
  const [search, setSearch] = useState('');
  const [drawnOnly, setDrawnOnly] = useState(false);

  // Computed strictly on demand while this modal is mounted
  const report = useMemo(() => computeAdventureDrawOdds(run, db), [run, db]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return report.entries.filter((e) => {
      if (deckFilter !== 'all' && e.deck !== deckFilter) return false;
      if (drawnOnly && !e.drawnInCurrentOffer) return false;
      if (!q) return true;
      return (
        e.label.toLowerCase().includes(q) ||
        e.subtitle.toLowerCase().includes(q) ||
        (e.heroName?.toLowerCase().includes(q) ?? false) ||
        (e.subBucket?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [report.entries, deckFilter, search, drawnOnly]);

  return (
    <ModalDialog
      onClose={onClose}
      ariaLabelledBy="draw-odds-title"
      panelClassName="max-w-4xl"
    >
      <div className="flex max-h-[88vh] flex-col rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 px-5 py-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-300">
              <HelpCircle className="h-4 w-4" />
              Draw Odds Breakdown (Wave {report.wave} · {report.tier.toUpperCase()})
            </div>
            <h2 id="draw-odds-title" className="mt-0.5 text-lg font-black text-white">
              Exact Pool Probabilities (On-Demand)
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Stage 1 rolls Deck → Stage 2 rolls Rarity via <code className="text-cyan-300">2^(r × (L - 1))</code> → Stage 3 picks card (Talent sub-buckets + owned multi-rarity + ×{report.rules.ownedTalentWeightMultiplier} owned weight).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 bg-slate-950 p-1.5 text-slate-300 hover:border-slate-500 hover:text-white"
            aria-label="Close draw odds"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Summary Strip */}
        <div className="grid gap-3 border-b border-slate-800 bg-slate-950/60 px-5 py-3 sm:grid-cols-2">
          <div>
            <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Stage 1 · Deck Chances (Active Decks)
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
              <span className="rounded border border-violet-500/40 bg-violet-500/15 px-2 py-0.5 text-violet-200">
                Talent {fmtPct(report.deckProbabilities.talent)}
              </span>
              <span className="rounded border border-purple-500/40 bg-purple-500/15 px-2 py-0.5 text-purple-200">
                Item {fmtPct(report.deckProbabilities.item)}
              </span>
              <span className="rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-amber-200">
                Hero {fmtPct(report.deckProbabilities.hero)}
              </span>
              <span className="rounded border border-cyan-500/40 bg-cyan-500/15 px-2 py-0.5 text-cyan-200">
                Luck L = {report.luck >= 0 ? `+${report.luck.toFixed(2)}` : report.luck.toFixed(2)}
              </span>
            </div>
          </div>

          <div>
            <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Stage 2 · Base Rarity Ladder (at L = {report.luck.toFixed(2)})
            </div>
            <div className="flex flex-wrap gap-1 text-[10px] font-bold">
              {TALENT_RARITY_LADDER.map((r) => (
                <span
                  key={r}
                  className={`rounded border px-1.5 py-0.5 ${TALENT_RARITY_META[r].badgeClass}`}
                >
                  {TALENT_RARITY_META[r].label.slice(0, 3)} {fmtPct(report.baseRarityProbabilities[r])}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 px-5 py-2.5">
          {(
            [
              ['all', `All (${report.entries.length})`],
              ['talent', `Talents (${report.entries.filter((e) => e.deck === 'talent').length})`],
              ['item', `Items (${report.entries.filter((e) => e.deck === 'item').length})`],
              ['hero', `Heroes (${report.entries.filter((e) => e.deck === 'hero').length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setDeckFilter(key)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                deckFilter === key
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                  : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}

          <label className="ml-1 flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1 text-[11px] text-slate-300">
            <input
              type="checkbox"
              checked={drawnOnly}
              onChange={(e) => setDrawnOnly(e.target.checked)}
              className="rounded border-slate-600 bg-slate-900 text-emerald-400"
            />
            Drawn only
          </label>

          <div className="relative ml-auto min-w-[180px]">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter cards..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 py-1.5 pl-8 pr-2.5 text-xs text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>
        </div>

        {/* Possibilities Table */}
        <div className="flex-1 overflow-y-auto px-5 py-3">
          {filteredEntries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-xs text-slate-500">
              No eligible possibilities match your current filter.
            </div>
          ) : (
            <div className="space-y-1.5">
              {filteredEntries.map((entry) => (
                <div
                  key={entry.key}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                    entry.drawnInCurrentOffer
                      ? 'border-emerald-500/45 bg-emerald-950/20'
                      : 'border-slate-800 bg-slate-950/60'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-white">{entry.label}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-300">
                        {entry.deck}
                      </span>
                      {entry.subBucket && (
                        <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-violet-200">
                          {entry.subBucket === 'heroBound'
                            ? 'Hero/Tag'
                            : entry.subBucket === 'infinity'
                            ? '∞ Infinity'
                            : 'Universal'}
                        </span>
                      )}
                      {entry.isOwned && !entry.isInfinity && (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                          Owned ×{report.rules.ownedTalentWeightMultiplier}
                        </span>
                      )}
                      {entry.drawnInCurrentOffer && (
                        <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-[9px] font-bold text-emerald-200">
                          Drawn
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
                      <span>{entry.subtitle}</span>
                      {TALENT_RARITY_LADDER.map((r) => {
                        const bucket = entry.byRarity[r];
                        if (!bucket) return null;
                        return (
                          <span
                            key={r}
                            className={`rounded border px-1 py-0 text-[9px] font-semibold ${TALENT_RARITY_META[r].badgeClass}`}
                          >
                            {TALENT_RARITY_META[r].label.slice(0, 3)} {fmtPct(bucket.chance)}
                            {entry.isInfinity && bucket.rankDelta ? ` (+${bucket.rankDelta})` : ''}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-4 text-right font-mono">
                    <div>
                      <div className="text-[9px] uppercase text-slate-500">Per Slot</div>
                      <div className="text-xs font-bold text-cyan-200">
                        {fmtPct(entry.singleSlotChance)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase text-slate-500">
                        In {report.cardsPerDraft}-Card Draft
                      </div>
                      <div className="text-xs font-black text-white">
                        {fmtPct(entry.inDraftChance)}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
