import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Compass,
  Crown,
  Dices,
  Flame,
  HelpCircle,
  Info,
  Package,
  Play,
  Plus,
  RotateCcw,
  Shield,
  Skull,
  SlidersHorizontal,
  Sparkles,
  Star,
  Swords,
  Trash2,
  Trophy,
  UserPlus,
} from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';
import {
  applyAdventureReward,
  buildAdventureEffectiveHero,
  createAdventureRun,
  equipStashItemToMember,
  loadAdventureBestWave,
  rerollAdventureRewards,
  swapAdventurePartyItem,
  unequipMemberItemToStash,
} from '../../engine/adventure';
import {
  DEFAULT_ADVENTURE_ROLL_RULES,
  computeEffectiveLuck,
} from '../../engine/adventureRoll';
import { formatPersistentDeltaSummary } from '../../engine/battleEngine';
import { describeElement } from '../../engine/describe';
import {
  ITEM_SLOT_TYPE_META,
  canEquipItem,
  getEquippedSlotUsage,
  getHeroMaxItemSlots,
  getItemSlotCost,
} from '../../engine/items';
import {
  formatStarBar,
  resolveHeroProgression,
} from '../../engine/progression';
import {
  TALENT_RARITY_META,
  describeTalent,
  formatTalentMaxRank,
  getEffectiveRarityAtRank,
} from '../../engine/talents';
import type {
  AdventureEncounterTier,
  AdventureRewardOption,
  AdventureRollRules,
  AdventureRunState,
  GameDatabase,
  HeroDef,
} from '../../types/game';
import { AssetImg } from '../common/AssetImg';
import { playSfx } from '../../utils/sound';
import { DetailsModal } from '../common/DetailsModal';
import { SearchableSelect } from '../common/SearchableSelect';
import { DrawOddsModal } from './DrawOddsModal';

interface AdventureScreenProps {
  run: AdventureRunState | null;
  onUpdateRun: (next: AdventureRunState | null) => void;
  onStartEncounterBattle: (run: AdventureRunState) => void;
}

const TIER_STYLES: Record<
  AdventureEncounterTier,
  { badge: string; border: string; bg: string; label: string }
> = {
  standard: {
    label: 'Standard Encounter',
    badge: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200',
    border: 'border-emerald-500/40',
    bg: 'from-emerald-950/30 to-slate-900/95',
  },
  elite: {
    label: 'Elite Encounter',
    badge: 'border-violet-500/50 bg-violet-500/20 text-violet-200',
    border: 'border-violet-500/50',
    bg: 'from-violet-950/35 to-slate-900/95',
  },
  boss: {
    label: 'Boss Conclave',
    badge: 'border-amber-500/60 bg-amber-500/20 text-amber-200',
    border: 'border-amber-500/50',
    bg: 'from-amber-950/35 to-slate-900/95',
  },
};

export function AdventureScreen({
  run,
  onUpdateRun,
  onStartEncounterBattle,
}: AdventureScreenProps) {
  const { db } = useDatabase();

  // Setup state when no active run
  const [startSize, setStartSize] = useState(2);
  const [maxPartySize, setMaxPartySize] = useState(4);
  const [startingHeroes, setStartingHeroes] = useState<string[]>(() =>
    db.heroes.slice(0, 2).map((h) => h.id)
  );
  const [rollRules, setRollRules] = useState<AdventureRollRules>(() =>
    structuredClone(DEFAULT_ADVENTURE_ROLL_RULES)
  );
  const [showRollSettings, setShowRollSettings] = useState(false);

  // Camp & Draft local UI state
  const [campNotice, setCampNotice] = useState<string | null>(null);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [showOddsModal, setShowOddsModal] = useState(false);
  const [itemTargetByRewardId, setItemTargetByRewardId] = useState<Record<string, string>>({});
  const [inspectModal, setInspectModal] = useState<{
    hero: HeroDef;
    overrideDb: GameDatabase;
  } | null>(null);

  const bestWave = loadAdventureBestWave();

  const effectiveParty = useMemo(() => {
    if (!run) return [];
    return run.party.map((member) => ({
      member,
      ...buildAdventureEffectiveHero(member, db),
    }));
  }, [run, db]);

  const adjustStartSize = (next: number) => {
    const clamped = Math.max(1, Math.min(3, next));
    setStartSize(clamped);
    if (maxPartySize < clamped) setMaxPartySize(clamped);
    setStartingHeroes((prev) => {
      const copy = prev.slice(0, clamped);
      while (copy.length < clamped) {
        const unused = db.heroes.find((h) => !copy.includes(h.id)) ?? db.heroes[0];
        if (unused) copy.push(unused.id);
        else break;
      }
      return copy;
    });
  };

  // ---------- 1. NEW EXPEDITION SETUP ----------
  if (!run) {
    const heroOpts = db.heroes.map((h) => ({
      value: h.id,
      label: h.name,
      subtitle: h.title || `HP ${h.stats.maximumLife} · SPD ${h.stats.speed}`,
      keywords: [...(h.tags ?? []), h.text].join(' '),
    }));

    return (
      <div className="mx-auto max-w-5xl space-y-6 p-4 pb-12">
        <div className="rounded-2xl border border-emerald-500/40 bg-gradient-to-br from-emerald-950/35 via-slate-900 to-slate-950 p-6 shadow-xl">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
                <Compass className="h-4 w-4" />
                Roguelike Endless Mode
              </div>
              <h1 className="mt-1 text-3xl font-black text-white">Endless Adventure</h1>
              <p className="mt-2 max-w-2xl text-xs leading-relaxed text-slate-300">
                Embark with custom Heroes, clear escalating Standard, Elite (every 5th wave), and
                Boss (every 20th wave — Super Lucky Roll!) fights, draft 1 of 3 cards across
                independent Talent, Item, and Hero decks, and swap persistent Items in camp.
              </p>
            </div>
            {bestWave > 0 && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-950/25 px-4 py-2.5 text-center">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  Best Expedition
                </div>
                <div className="text-xl font-black text-white">{bestWave} Victories</div>
              </div>
            )}
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-3">
          {/* Expedition Rules */}
          <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
            <h2 className="text-sm font-bold text-white">Expedition Settings</h2>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-400">
                Starting Heroes ({startSize})
              </label>
              <div className="flex gap-2">
                {[1, 2, 3].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      playSfx('minor');
                      adjustStartSize(n);
                    }}
                    className={`flex-1 rounded-xl border py-2 text-xs font-bold transition ${
                      startSize === n
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-white'
                    }`}
                  >
                    {n} {n === 1 ? 'Hero' : 'Heroes'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-400">
                Max Party Cap (Recruitable in Run)
              </label>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={n < startSize}
                    onClick={() => {
                      playSfx('minor');
                      setMaxPartySize(n);
                    }}
                    className={`flex-1 rounded-xl border py-2 text-xs font-bold transition disabled:opacity-30 ${
                      maxPartySize === n
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-white'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-[11px] leading-relaxed text-slate-400">
              <div className="font-bold text-slate-200">Run Loop:</div>
              <ul className="mt-1 list-disc space-y-1 pl-4">
                <li>Session roll: 1 Deck ({rollRules.deckWeights.talent}/{rollRules.deckWeights.item}/{rollRules.deckWeights.hero}) → 1 Rarity (2:1 ladder + Luck) → {rollRules.cardsPerDraft} matching cards.</li>
                <li>Owned talents gain multi-rarity eligibility &amp; ×{rollRules.ownedTalentWeightMultiplier} weight (no guarantees).</li>
                <li>Starts with 2 Reward Rerolls (+1 after every Boss wave).</li>
              </ul>
            </div>

            {/* Collapsible Draw & Encounter Rules */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/50">
              <button
                type="button"
                onClick={() => setShowRollSettings((v) => !v)}
                className="flex w-full items-center justify-between px-3 py-2 text-xs font-bold text-cyan-200 hover:text-cyan-100"
              >
                <span className="flex items-center gap-1.5">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Draw &amp; Encounter Rules
                </span>
                <span className="text-[10px] text-slate-400">
                  {showRollSettings ? 'Hide' : 'Customize'}
                </span>
              </button>
              {showRollSettings && (
                <div className="space-y-3 border-t border-slate-800 p-3 text-[11px]">
                  <div>
                    <div className="mb-1 font-semibold text-slate-300">Deck Weights (Talent / Item / Hero)</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['talent', 'item', 'hero'] as const).map((dk) => (
                        <label key={dk} className="space-y-0.5">
                          <span className="block text-[10px] capitalize text-slate-400">{dk}</span>
                          <input
                            type="number"
                            min={0}
                            value={rollRules.deckWeights[dk]}
                            onChange={(e) =>
                              setRollRules((prev) => ({
                                ...prev,
                                deckWeights: {
                                  ...prev.deckWeights,
                                  [dk]: Math.max(0, Number(e.target.value) || 0),
                                },
                              }))
                            }
                            className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-xs text-white"
                          />
                        </label>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 font-semibold text-slate-300">Talent Sub-Buckets (Hero / Univ / ∞)</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {([
                        ['heroBound', 'Hero/Tag'],
                        ['universal', 'Universal'],
                        ['infinity', '∞ Infinity'],
                      ] as const).map(([bk, lbl]) => (
                        <label key={bk} className="space-y-0.5">
                          <span className="block text-[10px] text-slate-400">{lbl}</span>
                          <input
                            type="number"
                            min={0}
                            value={rollRules.talentSubBucketWeights[bk]}
                            onChange={(e) =>
                              setRollRules((prev) => ({
                                ...prev,
                                talentSubBucketWeights: {
                                  ...prev.talentSubBucketWeights,
                                  [bk]: Math.max(0, Number(e.target.value) || 0),
                                },
                              }))
                            }
                            className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-xs text-white"
                          />
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="space-y-0.5">
                      <span className="block text-[10px] text-slate-400">Owned Weight ×</span>
                      <input
                        type="number"
                        min={0.1}
                        step={0.5}
                        value={rollRules.ownedTalentWeightMultiplier}
                        onChange={(e) =>
                          setRollRules((prev) => ({
                            ...prev,
                            ownedTalentWeightMultiplier: Math.max(0.1, Number(e.target.value) || 1),
                          }))
                        }
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-xs text-white"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="block text-[10px] text-slate-400">Luck / Wave</span>
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        value={rollRules.luckPerWave}
                        onChange={(e) =>
                          setRollRules((prev) => ({
                            ...prev,
                            luckPerWave: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-xs text-white"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="block text-[10px] text-slate-400">Elite Luck +</span>
                      <input
                        type="number"
                        min={0}
                        step={0.05}
                        value={rollRules.eliteLuckBonus}
                        onChange={(e) =>
                          setRollRules((prev) => ({
                            ...prev,
                            eliteLuckBonus: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-xs text-white"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="block text-[10px] text-slate-400">Boss Luck +</span>
                      <input
                        type="number"
                        min={0}
                        step={0.05}
                        value={rollRules.bossLuckBonus}
                        onChange={(e) =>
                          setRollRules((prev) => ({
                            ...prev,
                            bossLuckBonus: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-xs text-white"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="block text-[10px] text-slate-400">Elite Every N</span>
                      <input
                        type="number"
                        min={1}
                        value={rollRules.eliteEveryNWaves}
                        onChange={(e) =>
                          setRollRules((prev) => ({
                            ...prev,
                            eliteEveryNWaves: Math.max(1, Math.floor(Number(e.target.value) || 5)),
                          }))
                        }
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-xs text-white"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="block text-[10px] text-slate-400">Boss Every N</span>
                      <input
                        type="number"
                        min={1}
                        value={rollRules.bossEveryNWaves}
                        onChange={(e) =>
                          setRollRules((prev) => ({
                            ...prev,
                            bossEveryNWaves: Math.max(1, Math.floor(Number(e.target.value) || 20)),
                          }))
                        }
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-xs text-white"
                      />
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={() => setRollRules(structuredClone(DEFAULT_ADVENTURE_ROLL_RULES))}
                    className="w-full rounded border border-slate-700 bg-slate-900 py-1 text-[10px] font-semibold text-slate-300 hover:border-cyan-500/50 hover:text-white"
                  >
                    Reset to Defaults
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Starting Squad Pickers */}
          <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-5 lg:col-span-2">
            <h2 className="text-sm font-bold text-white">Choose Starting Squad</h2>
            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
              {Array.from({ length: startSize }, (_, idx) => {
                const hId = startingHeroes[idx] ?? db.heroes[0]?.id ?? '';
                const hero = db.heroes.find((h) => h.id === hId) ?? db.heroes[0];
                return (
                  <div
                    key={idx}
                    className="flex flex-col gap-2.5 rounded-xl border border-emerald-500/35 bg-slate-950/80 p-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <AssetImg
                        src={hero?.icon}
                        alt={hero?.name}
                        className="h-12 w-12 rounded-xl border border-slate-700 object-cover"
                      />
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase text-emerald-300">
                          Slot #{idx + 1}
                        </div>
                        <div className="truncate text-xs font-bold text-white">
                          {hero?.name ?? 'Hero'}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          HP {hero?.stats.maximumLife} · {getHeroMaxItemSlots(hero)} Gear Slots
                        </div>
                      </div>
                    </div>

                    <SearchableSelect
                      value={hId}
                      onChange={(nextId) => {
                        playSfx('minor');
                        setStartingHeroes((prev) => {
                          const copy = [...prev];
                          copy[idx] = nextId;
                          return copy;
                        });
                      }}
                      options={heroOpts}
                      searchPlaceholder="Search starting hero..."
                    />
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => {
                  playSfx('major');
                  const nextRun = createAdventureRun(
                    startingHeroes,
                    maxPartySize,
                    db,
                    undefined,
                    rollRules
                  );
                  setCampNotice(null);
                  setConfirmAbandon(false);
                  onUpdateRun(nextRun);
                }}
                className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 px-6 py-3 text-sm font-black text-slate-950 shadow-xl transition hover:scale-[1.02]"
              >
                <Play className="h-4 w-4" />
                BEGIN ENDLESS ADVENTURE
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------- TOP HUD SHARED ACROSS ACTIVE RUN ----------
  const tierMeta = TIER_STYLES[run.nextEncounter.tier];
  const currentLuck = computeEffectiveLuck(run.wave, run.nextEncounter.tier, run.rollRules);

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 pb-12">
      {/* Run Status Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/90 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="flex items-center gap-1.5 rounded-xl bg-emerald-500/20 px-3 py-1 text-xs font-black text-emerald-300">
            <Compass className="h-3.5 w-3.5" />
            WAVE {run.wave}
          </span>
          <span className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1 text-xs font-semibold text-slate-200">
            Victories: <strong className="text-amber-300">{run.victories}</strong>
          </span>
          <span className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1 text-xs font-semibold text-slate-200">
            Party: <strong className="text-white">{run.party.length}/{run.maxPartySize}</strong>
          </span>
          <span className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1 text-xs font-semibold text-slate-200">
            Rerolls: <strong className="text-cyan-300">{run.rerollsRemaining}</strong>
          </span>
          <span
            title="Current effective Luck modifier (L) shifting the 2:1 rarity ladder toward higher tiers"
            className="rounded-xl border border-cyan-500/35 bg-cyan-950/25 px-3 py-1 text-xs font-semibold text-cyan-200"
          >
            Luck: <strong className="font-mono">{currentLuck >= 0 ? `+${currentLuck.toFixed(2)}` : currentLuck.toFixed(2)}</strong>
          </span>
          {bestWave > 0 && (
            <span className="rounded-xl border border-amber-500/30 bg-amber-950/20 px-3 py-1 text-xs font-semibold text-amber-200">
              Best: {bestWave} Wins
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {confirmAbandon ? (
            <>
              <span className="text-xs text-rose-300">Abandon current run?</span>
              <button
                type="button"
                onClick={() => {
                  playSfx('cancel');
                  setConfirmAbandon(false);
                  onUpdateRun(null);
                }}
                className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-400"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmAbandon(false)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300"
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmAbandon(true)}
              className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
            >
              Abandon Run
            </button>
          )}
        </div>
      </div>

      {/* ---------- 2. POST-BATTLE REWARD DRAFT ---------- */}
      {run.phase === 'reward' && (
        <div className="space-y-4 rounded-2xl border border-amber-500/40 bg-gradient-to-br from-amber-950/20 via-slate-900 to-slate-950 p-5 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                <Trophy className="h-4 w-4" />
                Wave {run.wave} Cleared!
                {run.nextEncounter.tier === 'boss' && (
                  <span className="rounded-full border border-amber-400/60 bg-amber-500/20 px-2 py-0.5 text-[10px] font-black text-amber-200">
                    Super Lucky Boss Roll!
                  </span>
                )}
              </div>
              <h2 className="mt-0.5 flex flex-wrap items-center gap-2 text-xl font-black text-white">
                <span>Choose 1 Expedition Reward</span>
                {run.pendingRewards.length > 0 && (() => {
                  const first = run.pendingRewards[0];
                  const rarLabel = TALENT_RARITY_META[first.rarity]?.label ?? first.rarity;
                  const sameKind = run.pendingRewards.every((r) => r.kind === first.kind);
                  const sameRar = run.pendingRewards.every((r) => r.rarity === first.rarity);
                  const kindLabel =
                    first.kind === 'talent'
                      ? 'Talent Draft'
                      : first.kind === 'item'
                      ? 'Gear Draft'
                      : first.kind === 'recruit'
                      ? 'Hero Recruit Draft'
                      : 'Camp Blessing';
                  if (!sameKind && !sameRar) return null;
                  return (
                    <span className="rounded-full border border-slate-700 bg-slate-950/90 px-2.5 py-0.5 text-[11px] font-bold text-slate-200">
                      {sameRar ? `${rarLabel} · ` : ''}
                      {sameKind ? kindLabel : 'Mixed Draft'}
                    </span>
                  );
                })()}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowOddsModal(true)}
                title="View exact draw odds for all eligible cards (calculated on demand)"
                aria-label="View draw odds"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700 bg-slate-950 text-slate-300 transition hover:border-cyan-400 hover:text-cyan-200"
              >
                <HelpCircle className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={run.rerollsRemaining <= 0}
                onClick={() => {
                  playSfx('pop');
                  onUpdateRun(rerollAdventureRewards(run, db));
                }}
                className="flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-4 py-2 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-40"
              >
                <Dices className="h-4 w-4" />
                Reroll ({run.rerollsRemaining} left)
              </button>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {run.pendingRewards.map((rew: AdventureRewardOption) => {
              const rarMeta = TALENT_RARITY_META[rew.rarity];

              if (rew.kind === 'talent') {
                const tal = (db.talents ?? []).find((t) => t.id === rew.talentId);
                const effEntry = effectiveParty.find((e) => e.member.slotId === rew.targetSlotId);
                const targetName = effEntry?.hero.name ?? 'Hero';
                const maxRLabel = tal ? formatTalentMaxRank(tal) : '1';
                const prevRank = Math.max(0, rew.nextRank - (rew.rankDelta ?? 1));
                const isInf = Boolean(tal?.isInfinity);
                return (
                  <div
                    key={rew.id}
                    className={`flex flex-col justify-between gap-3 rounded-2xl border bg-slate-950/85 p-4 ${rarMeta.borderClass}`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-violet-300">
                          <Sparkles className="h-3.5 w-3.5" /> {isInf ? '∞ Infinity Talent' : 'Talent Upgrade'}
                        </span>
                        <span className={`rounded border px-2 py-0.5 text-[10px] font-bold ${rarMeta.badgeClass}`}>
                          {rarMeta.label} · {isInf ? `+${rew.rankDelta ?? 1} (R${rew.nextRank})` : `R${rew.nextRank}/${maxRLabel}`}
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <AssetImg
                          src={tal?.icon}
                          alt={tal?.name}
                          className="h-12 w-12 shrink-0 rounded-xl border border-slate-700 object-cover"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-black text-white">
                            {tal?.name ?? rew.talentId}
                          </div>
                          <div className="text-[11px] font-semibold text-emerald-300">
                            For {targetName} (
                            {isInf
                              ? `Rank ${prevRank} → ${rew.nextRank} (+${rew.rankDelta ?? 1})`
                              : rew.nextRank === 1
                              ? 'Unlock Rank 1'
                              : `Rank ${rew.nextRank - 1} → ${rew.nextRank}`}
                            )
                          </div>
                        </div>
                      </div>

                      <p className="rounded-xl border border-slate-800 bg-slate-900/75 p-2.5 text-xs leading-relaxed text-slate-200">
                        {tal ? describeTalent(tal, db, rew.nextRank) : ''}
                      </p>
                      {tal?.text && (
                        <p className="text-[11px] italic text-slate-400">{tal.text}</p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        playSfx('major');
                        setCampNotice(null);
                        onUpdateRun(applyAdventureReward(run, rew.id, db));
                      }}
                      className="w-full rounded-xl bg-violet-500 py-2.5 text-xs font-black text-white shadow hover:bg-violet-400"
                    >
                      Claim Talent
                    </button>
                  </div>
                );
              }

              if (rew.kind === 'item') {
                const it = db.items.find((x) => x.id === rew.itemId);
                const slotMeta = ITEM_SLOT_TYPE_META[it?.itemConfig?.slotType ?? 'Any'];
                const chosenTarget = itemTargetByRewardId[rew.id] ?? '';
                const allRunItems = [...run.stashItemIds, ...run.party.flatMap((m) => m.itemIds)];
                return (
                  <div
                    key={rew.id}
                    className={`flex flex-col justify-between gap-3 rounded-2xl border bg-slate-950/85 p-4 ${rarMeta.borderClass}`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-purple-300">
                          <Package className="h-3.5 w-3.5" /> Persistent Gear
                        </span>
                        <span className={`rounded border px-2 py-0.5 text-[10px] font-bold ${rarMeta.badgeClass}`}>
                          {rarMeta.label}
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <AssetImg
                          src={it?.icon}
                          alt={it?.name}
                          className="h-12 w-12 shrink-0 rounded-xl border border-slate-700 object-cover"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-black text-white">
                            {it?.name ?? rew.itemId}
                          </div>
                          <span className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${slotMeta.badgeClass}`}>
                            {slotMeta.label} · {it ? getItemSlotCost(it) : 1} Slot
                          </span>
                        </div>
                      </div>

                      <p className="rounded-xl border border-slate-800 bg-slate-900/75 p-2.5 text-xs leading-relaxed text-slate-200">
                        {it ? describeElement(it, db) : ''}
                      </p>

                      {it && (
                        <div>
                          <label className="mb-1 block text-[10px] font-semibold text-slate-400">
                            Equip Directly On:
                          </label>
                          <select
                            value={chosenTarget}
                            onChange={(e) =>
                              setItemTargetByRewardId((prev) => ({
                                ...prev,
                                [rew.id]: e.target.value,
                              }))
                            }
                            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-white"
                          >
                            <option value="">Auto-equip first open slot (or Party Stash)</option>
                            {effectiveParty.map(({ member, hero }, i) => {
                              const chk = canEquipItem(hero, member.itemIds, it, db, allRunItems);
                              return (
                                <option key={member.slotId} value={member.slotId}>
                                  #{i + 1} {hero.name} ({getEquippedSlotUsage(member.itemIds, db)}/
                                  {getHeroMaxItemSlots(hero)} slots)
                                  {chk.ok ? '' : ' — Full (sends to Stash)'}
                                </option>
                              );
                            })}
                          </select>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        playSfx('major');
                        setCampNotice(null);
                        onUpdateRun(
                          applyAdventureReward(run, rew.id, db, chosenTarget || undefined)
                        );
                      }}
                      className="w-full rounded-xl bg-purple-500 py-2.5 text-xs font-black text-white shadow hover:bg-purple-400"
                    >
                      Claim Gear
                    </button>
                  </div>
                );
              }

              if (rew.kind === 'recruit') {
                const baseHero = db.heroes.find((x) => x.id === rew.heroId);
                if (rew.isStarUp && rew.targetSlotId && baseHero) {
                  const member = run.party.find((m) => m.slotId === rew.targetSlotId);
                  const prevStars = member?.stars ?? 0;
                  const prevNodes = member?.progressionNodeIds ?? [];
                  const targetStar = rew.targetStar ?? prevStars + 1;
                  const nextNodes =
                    rew.targetNodeId && !prevNodes.includes(rew.targetNodeId)
                      ? [...prevNodes, rew.targetNodeId]
                      : prevNodes;
                  const prevRes = resolveHeroProgression(baseHero, prevStars, prevNodes);
                  const nextRes = resolveHeroProgression(baseHero, targetStar, nextNodes);
                  const targetNode = rew.targetNodeId
                    ? (baseHero.progression ?? []).find((n) => n.id === rew.targetNodeId)
                    : undefined;
                  const isEvolution = nextRes.name !== prevRes.name;
                  const attachedTalentDefs = (targetNode?.talentIds ?? [])
                    .map((tid) => (db.talents ?? []).find((t) => t.id === tid))
                    .filter((t): t is NonNullable<typeof t> => Boolean(t));

                  return (
                    <div
                      key={rew.id}
                      className={`flex flex-col justify-between gap-3 rounded-2xl border bg-slate-950/85 p-4 ${rarMeta.borderClass}`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                            {isEvolution ? 'Evolution' : 'Star Up'}
                          </span>
                          <span className={`rounded border px-2 py-0.5 text-[10px] font-bold ${rarMeta.badgeClass}`}>
                            {rarMeta.label} · {targetStar}★
                          </span>
                        </div>

                        <div className="flex items-center gap-3">
                          <AssetImg
                            src={nextRes.icon}
                            alt={nextRes.name}
                            className="h-12 w-12 shrink-0 rounded-xl border border-amber-500/50 object-cover"
                          />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-black text-white">
                              {isEvolution ? `${prevRes.name} → ${nextRes.name}` : nextRes.name}
                            </div>
                            <div className="text-[11px] font-semibold text-amber-300">
                              {prevStars}★ → {targetStar}★ ({formatStarBar(targetStar)})
                            </div>
                            {targetNode?.choiceLabel && (
                              <span className="mt-0.5 inline-block rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200">
                                {targetNode.choiceLabel}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-900/75 p-2.5 text-xs leading-relaxed text-slate-200">
                          {(targetNode?.replacePreviousTalents ||
                            (targetNode?.addTags?.length ?? 0) > 0 ||
                            (targetNode?.removeTags?.length ?? 0) > 0) && (
                            <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
                              {targetNode?.replacePreviousTalents && (
                                <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-rose-200">
                                  Replaces earlier stage talents
                                </span>
                              )}
                              {(targetNode?.addTags ?? []).map((tg) => (
                                <span
                                  key={`add_${tg}`}
                                  className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-cyan-200"
                                >
                                  +{tg}
                                </span>
                              ))}
                              {(targetNode?.removeTags ?? []).map((tg) => (
                                <span
                                  key={`rem_${tg}`}
                                  className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-200"
                                >
                                  -{tg}
                                </span>
                              ))}
                            </div>
                          )}
                          {attachedTalentDefs.length > 0 ? (
                            attachedTalentDefs.map((td) => (
                              <div key={td.id} className="text-[11px] text-slate-200">
                                <span className="font-bold text-violet-300">{td.name}:</span>{' '}
                                {describeTalent(td, db, 1)}
                              </div>
                            ))
                          ) : (
                            <div className="text-[11px] text-slate-300">
                              Promotes {prevRes.name} to {targetStar}★ and unlocks higher-star talents.
                            </div>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          playSfx('major');
                          setCampNotice(null);
                          onUpdateRun(applyAdventureReward(run, rew.id, db));
                        }}
                        className="w-full rounded-xl bg-amber-500 py-2.5 text-xs font-black text-slate-950 shadow hover:bg-amber-400"
                      >
                        {isEvolution ? `Evolve to ${nextRes.name} (${targetStar}★)` : `Star Up to ${targetStar}★`}
                      </button>
                    </div>
                  );
                }

                return (
                  <div
                    key={rew.id}
                    className={`flex flex-col justify-between gap-3 rounded-2xl border bg-slate-950/85 p-4 ${rarMeta.borderClass}`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                          <UserPlus className="h-3.5 w-3.5" /> New Recruit
                        </span>
                        <span className={`rounded border px-2 py-0.5 text-[10px] font-bold ${rarMeta.badgeClass}`}>
                          {rarMeta.label} · 0★
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <AssetImg
                          src={baseHero?.icon}
                          alt={baseHero?.name}
                          className="h-12 w-12 shrink-0 rounded-xl border border-slate-700 object-cover"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-black text-white">
                            {baseHero?.name ?? rew.heroId}
                          </div>
                          <div className="text-[11px] text-slate-400">{baseHero?.title}</div>
                        </div>
                      </div>

                      <p className="rounded-xl border border-slate-800 bg-slate-900/75 p-2.5 text-xs leading-relaxed text-slate-300">
                        HP {baseHero?.stats.maximumLife ?? 100} · SPD {baseHero?.stats.speed ?? 100} ·{' '}
                        {getHeroMaxItemSlots(baseHero)} Gear Slots. {baseHero?.text}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        playSfx('major');
                        setCampNotice(null);
                        onUpdateRun(applyAdventureReward(run, rew.id, db));
                      }}
                      className="w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-black text-slate-950 shadow hover:bg-emerald-400"
                    >
                      Recruit Hero (0★)
                    </button>
                  </div>
                );
              }

              // Fallback Camp Blessing (statBoost)
              const effEntry = effectiveParty.find((e) => e.member.slotId === rew.targetSlotId);
              return (
                <div
                  key={rew.id}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border bg-slate-950/85 p-4 ${rarMeta.borderClass}`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        <Crown className="h-3.5 w-3.5" /> Camp Blessing
                      </span>
                      <span className={`rounded border px-2 py-0.5 text-[10px] font-bold ${rarMeta.badgeClass}`}>
                        {rarMeta.label}
                      </span>
                    </div>
                    <div className="text-sm font-black text-white">{rew.title}</div>
                    <div className="text-[11px] font-semibold text-emerald-300">
                      For {effEntry?.hero.name ?? 'Hero'}
                    </div>
                    <p className="rounded-xl border border-slate-800 bg-slate-900/75 p-2.5 text-xs leading-relaxed text-slate-200">
                      {rew.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playSfx('major');
                      setCampNotice(null);
                      onUpdateRun(applyAdventureReward(run, rew.id, db));
                    }}
                    className="w-full rounded-xl bg-amber-500 py-2.5 text-xs font-black text-slate-950 shadow hover:bg-amber-400"
                  >
                    Claim Blessing
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ---------- 3. RUN SUMMARY / GAME OVER ---------- */}
      {run.phase === 'gameover' && (
        <div className="space-y-5 rounded-2xl border border-rose-500/40 bg-gradient-to-br from-rose-950/30 via-slate-900 to-slate-950 p-6 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-rose-500/20 p-3 text-rose-300">
                <Skull className="h-8 w-8" />
              </div>
              <div>
                <h2 className="text-2xl font-black text-white">Expedition Ended on Wave {run.wave}</h2>
                <p className="text-xs text-slate-300">
                  Cleared <strong>{run.victories}</strong> wave{run.victories === 1 ? '' : 's'} ·
                  Personal Best: <strong className="text-amber-300">{bestWave}</strong> victories
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                playSfx('major');
                onUpdateRun(null);
              }}
              className="flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-black text-slate-950 hover:bg-emerald-400"
            >
              <RotateCcw className="h-4 w-4" />
              Start New Expedition
            </button>
          </div>
        </div>
      )}

      {/* ---------- 4. CAMP: NEXT ENCOUNTER + PARTY MANAGEMENT + STASH ---------- */}
      {run.phase === 'camp' && (
        <>
          {/* Next Encounter Preview */}
          <div
            className={`rounded-2xl border bg-gradient-to-r p-5 shadow-lg ${tierMeta.border} ${tierMeta.bg}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase ${tierMeta.badge}`}>
                    {tierMeta.label}
                  </span>
                  <span className="text-xs text-slate-400">
                    Wave {run.nextEncounter.wave}
                  </span>
                </div>
                <h2 className="mt-1 text-xl font-black text-white">
                  {run.nextEncounter.title}
                </h2>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {run.nextEncounter.enemyHeroIds.map((eId, i) => {
                    const eh = db.heroes.find((h) => h.id === eId);
                    const eTalCount = (run.nextEncounter.enemyTalents[i] ?? []).reduce(
                      (s, a) => s + a.rank,
                      0
                    );
                    const eGearCount = (run.nextEncounter.enemyItems[i] ?? []).length;
                    return (
                      <div
                        key={`${eId}_${i}`}
                        className="flex items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-950/75 px-2.5 py-1.5"
                      >
                        <AssetImg
                          src={eh?.icon}
                          alt={eh?.name}
                          className="h-8 w-8 rounded-lg object-cover"
                        />
                        <div>
                          <div className="text-xs font-bold text-white">{eh?.name ?? eId}</div>
                          <div className="text-[10px] text-slate-400">
                            {eTalCount} Talent Rks · {eGearCount} Gear
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  playSfx('major');
                  onStartEncounterBattle(run);
                }}
                className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-6 py-3.5 text-sm font-black text-slate-950 shadow-xl transition hover:scale-[1.02]"
              >
                <Swords className="h-5 w-5" />
                FIGHT WAVE {run.wave}
              </button>
            </div>
          </div>

          {campNotice && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-950/25 px-3.5 py-2 text-xs font-semibold text-amber-200">
              {campNotice}
            </div>
          )}
        </>
      )}

      {/* Party Roster (Visible in Camp, Reward Preview & GameOver) */}
      <div className="space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-bold text-white">
          <Shield className="h-4 w-4 text-emerald-400" />
          Expedition Party ({effectiveParty.length}/{run.maxPartySize})
        </h3>
        <div className="grid gap-4 md:grid-cols-2">
          {effectiveParty.map(({ member, hero, previewDb }, memberIdx) => {
            const maxSlots = getHeroMaxItemSlots(hero);
            const usedSlots = getEquippedSlotUsage(member.itemIds, db);

            return (
              <div
                key={member.slotId}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/90 p-4"
              >
                <div className="space-y-3">
                  {/* Hero Header (reflects Evolutions & Bonus Stats!) */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <AssetImg
                        src={hero.icon}
                        alt={hero.name}
                        className="h-14 w-14 rounded-xl border border-emerald-500/40 object-cover"
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-black text-white">{hero.name}</span>
                          <span
                            title={`${member.stars ?? 0} / 5 Stars`}
                            className="rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold tracking-tight text-amber-300"
                          >
                            {formatStarBar(member.stars ?? 0)} {member.stars ?? 0}★
                          </span>
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                            #{memberIdx + 1}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400">{hero.title}</div>
                        <div className="mt-1 flex flex-wrap gap-2 text-[11px] font-semibold">
                          <span className="text-emerald-300">HP {hero.stats.maximumLife}</span>
                          <span className="text-sky-300">SPD {hero.stats.speed}</span>
                          <span className="text-purple-300">
                            Gear {usedSlots}/{maxSlots}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setInspectModal({ hero, overrideDb: previewDb })}
                      className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] text-slate-200 hover:border-amber-400"
                    >
                      <Info className="h-3.5 w-3.5" /> Inspect
                    </button>
                  </div>

                  {/* Permanent / Quest Progress Strip */}
                  {(() => {
                    const lines = formatPersistentDeltaSummary(member.persistentMods);
                    if (lines.length === 0) return null;
                    return (
                      <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 px-2.5 py-1.5">
                        <div className="mb-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                          Permanent &amp; Quest Progress
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {lines.map((line, i) => (
                            <span
                              key={i}
                              className="rounded border border-emerald-500/30 bg-emerald-950/60 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-100"
                            >
                              {line}
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Active Talents (Drafted + Progression-Attached) */}
                  {(() => {
                    const baseHero = db.heroes.find((h) => h.id === member.heroId);
                    const progTalentIds = baseHero
                      ? resolveHeroProgression(
                          baseHero,
                          member.stars ?? 0,
                          member.progressionNodeIds ?? []
                        ).attachedTalentIds
                      : [];
                    const totalCount = member.talents.length + progTalentIds.length;
                    return (
                      <div className="space-y-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-violet-300">
                          Active Talents ({totalCount})
                        </div>
                        {totalCount === 0 ? (
                          <div className="text-[11px] text-slate-500">None yet — win waves to draft talents.</div>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {progTalentIds.map((tid, idx) => {
                              const tDef = (db.talents ?? []).find((t) => t.id === tid);
                              return (
                                <span
                                  key={`prog_${tid}_${idx}`}
                                  title={tDef ? describeTalent(tDef, db, 1) : ''}
                                  className="inline-flex items-center gap-1 rounded-lg border border-amber-500/45 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-200"
                                >
                                  <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                                  {tDef?.name ?? tid}
                                </span>
                              );
                            })}
                            {member.talents.map((alloc) => {
                              const tDef = (db.talents ?? []).find((t) => t.id === alloc.talentId);
                              const rar = getEffectiveRarityAtRank(tDef?.tier, alloc.rank);
                              const meta = TALENT_RARITY_META[rar];
                              return (
                                <span
                                  key={alloc.talentId}
                                  title={tDef ? describeTalent(tDef, db, alloc.rank) : ''}
                                  className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                                >
                                  {tDef?.name ?? alloc.talentId} R{alloc.rank}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Equipped Gear + Camp Swap / Unequip Controls */}
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-purple-300">
                      Equipped Items ({usedSlots}/{maxSlots} slots)
                    </div>
                    {member.itemIds.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-800 px-3 py-2 text-[11px] text-slate-500">
                        No gear equipped. Equip from Party Stash or draft items after fights.
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {member.itemIds.map((itId, itemIdx) => {
                          const it = db.items.find((x) => x.id === itId);
                          if (!it) return null;
                          const ic = it.itemConfig ?? {};
                          const slotMeta = ITEM_SLOT_TYPE_META[ic.slotType ?? 'Any'];
                          return (
                            <div
                              key={`${itId}_${itemIdx}`}
                              className="rounded-xl border border-purple-500/35 bg-slate-950/75 p-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex min-w-0 items-center gap-2">
                                  <AssetImg
                                    src={it.icon}
                                    alt={it.name}
                                    className="h-7 w-7 rounded object-cover"
                                  />
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="truncate text-xs font-bold text-white">
                                        {it.name}
                                      </span>
                                      <span className={`rounded border px-1.5 py-0.5 text-[9px] font-semibold ${slotMeta.badgeClass}`}>
                                        {slotMeta.label} · {getItemSlotCost(it)}sl
                                      </span>
                                    </div>
                                    <div className="text-[10px] text-slate-400">
                                      {describeElement(it, db)}
                                    </div>
                                  </div>
                                </div>

                                {run.phase === 'camp' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      playSfx('minor');
                                      setCampNotice(`Moved ${it.name} to Party Stash.`);
                                      onUpdateRun(unequipMemberItemToStash(run, memberIdx, itemIdx));
                                    }}
                                    title="Unequip to Party Stash"
                                    className="shrink-0 rounded p-1 text-rose-400 hover:bg-rose-500/15"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>

                              {run.phase === 'camp' && effectiveParty.length > 1 && (
                                <div className="mt-1.5 flex flex-wrap items-center gap-1 border-t border-slate-800/70 pt-1">
                                  <span className="flex items-center gap-1 text-[10px] text-slate-400">
                                    <ArrowLeftRight className="h-3 w-3" /> Swap / Give:
                                  </span>
                                  {effectiveParty.map((other, otherIdx) => {
                                    if (otherIdx === memberIdx) return null;
                                    return (
                                      <button
                                        key={other.member.slotId}
                                        type="button"
                                        onClick={() => {
                                          const res = swapAdventurePartyItem(
                                            run,
                                            memberIdx,
                                            itemIdx,
                                            otherIdx,
                                            db
                                          );
                                          if (res.error) {
                                            playSfx('cancel');
                                            setCampNotice(res.error);
                                            return;
                                          }
                                          playSfx('mid');
                                          setCampNotice(
                                            res.swappedWithName
                                              ? `Swapped ${it.name} with #${otherIdx + 1} ${other.hero.name}'s ${res.swappedWithName}.`
                                              : `Moved ${it.name} to #${otherIdx + 1} ${other.hero.name}.`
                                          );
                                          onUpdateRun(res.nextRun);
                                        }}
                                        className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200 hover:border-purple-400"
                                      >
                                        #{otherIdx + 1} {other.hero.name}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Shared Party Stash (Camp) */}
      {run.phase === 'camp' && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
          <h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-purple-300">
            <Package className="h-3.5 w-3.5" />
            Shared Party Stash ({run.stashItemIds.length})
          </h3>
          {run.stashItemIds.length === 0 ? (
            <p className="text-xs text-slate-500">
              Party stash is empty. Unequipped or overflow reward gear appears here ready to equip between waves.
            </p>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {run.stashItemIds.map((itId, stashIdx) => {
                const it = db.items.find((x) => x.id === itId);
                if (!it) return null;
                const rarMeta = TALENT_RARITY_META[it.itemConfig?.rarity ?? 'common'];
                const allEquipped = run.party.flatMap((m) => m.itemIds);
                return (
                  <div
                    key={`${itId}_${stashIdx}`}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/80 p-3"
                  >
                    <div className="flex items-start gap-2.5">
                      <AssetImg
                        src={it.icon}
                        alt={it.name}
                        className="h-9 w-9 rounded-lg object-cover"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-xs font-bold text-white">{it.name}</span>
                          <span className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${rarMeta.badgeClass}`}>
                            {rarMeta.label}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-slate-300">
                          {describeElement(it, db)}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1 border-t border-slate-800 pt-2">
                      {effectiveParty.map(({ member, hero }, memberIdx) => {
                        const otherIds = allEquipped.filter((id) => !member.itemIds.includes(id));
                        const chk = canEquipItem(hero, member.itemIds, it, db, otherIds);
                        return (
                          <button
                            key={member.slotId}
                            type="button"
                            disabled={!chk.ok}
                            title={chk.reason}
                            onClick={() => {
                              const res = equipStashItemToMember(run, stashIdx, memberIdx, db);
                              if (res.error) {
                                playSfx('cancel');
                                setCampNotice(res.error);
                                return;
                              }
                              playSfx('minor');
                              setCampNotice(`Equipped ${it.name} on #${memberIdx + 1} ${hero.name}.`);
                              onUpdateRun(res.nextRun);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-purple-500/40 bg-purple-500/15 px-2 py-0.5 text-[10px] font-semibold text-purple-200 hover:bg-purple-500/25 disabled:opacity-35"
                          >
                            <Plus className="h-3 w-3" /> #{memberIdx + 1} {hero.name}
                          </button>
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

      {/* Expedition Log */}
      {run.history.length > 0 && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
          <h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
            <Flame className="h-3.5 w-3.5 text-amber-400" />
            Expedition Log
          </h3>
          <div className="flex flex-wrap gap-2">
            {run.history.map((entry, idx) => (
              <div
                key={idx}
                className={`rounded-lg border px-2.5 py-1 text-[11px] ${
                  entry.outcome === 'victory'
                    ? 'border-emerald-500/30 bg-emerald-950/20 text-emerald-200'
                    : 'border-rose-500/40 bg-rose-950/25 text-rose-200'
                }`}
              >
                <strong>Wave {entry.wave}</strong> ({entry.tier}) ·{' '}
                {entry.outcome === 'victory' ? `Cleared T${entry.turns}` : `Fell T${entry.turns}`}
                {entry.rewardSummary ? ` → ${entry.rewardSummary}` : ''}
                {entry.persistentSummary ? ` · [${entry.persistentSummary}]` : ''}
              </div>
            ))}
          </div>
        </div>
      )}

      {inspectModal && (
        <DetailsModal
          db={inspectModal.overrideDb}
          hero={inspectModal.hero}
          onClose={() => setInspectModal(null)}
        />
      )}
      {showOddsModal && (
        <DrawOddsModal
          run={run}
          db={db}
          onClose={() => setShowOddsModal(false)}
        />
      )}
    </div>
  );
}
