import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  ExternalLink,
  Gauge,
  Pencil,
  RotateCcw,
  Save,
  Scale,
  Sliders,
} from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';
import {
  evaluateElementBalance,
  evaluateHeroBalance,
  evaluateMinionBalance,
  evaluateSkillBalance,
  evaluateTraitBalance,
  scoreMinLife,
  scorePriority,
  scoreStartingLifePct,
  type BalanceReport,
} from '../../engine/balance';
import {
  ALL_PRESET_KEYS,
  getBalanceConfig,
  type BalanceConfig,
  type NestedBalanceWeights,
  type PresetKey,
  type PresetTierColor,
  type RawBalanceWeights,
} from '../../engine/balanceConfig';
import { getPriorityAdverb } from '../../engine/describe';
import { COLLECTION_META } from '../../engine/entityLinks';
import type {
  ElementDef,
  EntityCollection,
  EntityRef,
  FMThingBase,
  GameDatabase,
  HeroDef,
  MinionDef,
  SkillDef,
  TraitDef,
} from '../../types/game';
import { AssetImg } from '../common/AssetImg';

interface BalancingCenterProps {
  onOpenInDatabase?: (ref: EntityRef) => void;
  onEditInForge?: (ref: EntityRef) => void;
}

const DOT_BG: Record<PresetTierColor, string> = {
  red: 'bg-rose-500 border-rose-300',
  yellow: 'bg-amber-400 border-amber-200',
  white: 'bg-slate-100 border-white',
  green: 'bg-emerald-500 border-emerald-300',
  blue: 'bg-sky-500 border-sky-300',
};

const TIER_NAMES: Record<PresetTierColor, string> = {
  red: 'Tier 1 (Red / Low)',
  yellow: 'Tier 2 (Yellow)',
  white: 'Tier 3 (White / Base)',
  green: 'Tier 4 (Green / High)',
  blue: 'Tier 5 (Blue / Max)',
};

const RAW_FIELDS: Array<{ key: keyof RawBalanceWeights; label: string; step: number; hint: string }> = [
  { key: 'damagePerPoint', label: 'Damage (per point)', step: 0.1, hint: 'Points per 1 point of Damage (default 3.0)' },
  { key: 'healPerPoint', label: 'Heal (per point)', step: 0.1, hint: 'Points per 1 point of Healing (default 2.8)' },
  { key: 'dualForceMultiplier', label: 'Dual-Force Multiplier', step: 0.02, hint: 'Multiplier when an effect deals 2 forces' },
  { key: 'denialTurnWeight', label: 'Denial Base / Turn', step: 0.5, hint: 'Points per turn of Denial control' },
  { key: 'denialUniversalMultiplier', label: 'Universal Denial Mult', step: 0.05, hint: 'Stun, Sleep, Madness, Sabotage, Fear' },
  { key: 'denialClassWideMultiplier', label: 'Class-Wide Denial Mult', step: 0.05, hint: 'Paralysis, KnockDown, Despair' },
  { key: 'protectionTurnWeight', label: 'Protection Base / Turn', step: 0.5, hint: 'Points per turn of Protection' },
  { key: 'protectionUniversalMultiplier', label: 'Universal Protection Mult', step: 0.05, hint: 'Refuge, Banishment, Incorporeal, Hiding, Hostility' },
  { key: 'protectionClassWideMultiplier', label: 'Class-Wide Protection Mult', step: 0.05, hint: 'Block, Preparation, Nullification' },
  { key: 'powerVulnerabilityWeight', label: 'Power / Vulnerability Weight', step: 0.1, hint: 'Unified 1-1% scaling weight (+100 Power = +150 pts matching +100 Max HP)' },
  { key: 'bonusResistanceWeight', label: 'Potential / Resistance Weight', step: 0.1, hint: 'Unified weight for 0.1-flat Potential / Resistance & Critical Chance %' },
  { key: 'criticalForceWeightMultiplier', label: 'Critical Force Mult', step: 0.05, hint: 'Relative weight multiplier for Critical stats (not inside All)' },
  { key: 'statusCurrentLifeWeight', label: 'Status Current HP Weight', step: 0.1, hint: 'Direct Current Life change per point' },
  { key: 'statusMaxLifeWeight', label: 'Status Max HP Weight', step: 0.1, hint: 'Max Life change per point' },
  { key: 'statusMinLifeWeight', label: 'Status Min HP Weight', step: 0.1, hint: 'Death Threshold change per point' },
  { key: 'statusSpeedWeight', label: 'Status Speed Weight', step: 0.1, hint: 'ATB Speed change per point (100 baseline)' },
  { key: 'statusMomentumWeight', label: 'Status Momentum Weight', step: 0.05, hint: 'ATB Momentum / World Turn Clock shift per point (1000 = full bar)' },
  { key: 'barrierPerCharge', label: 'Barrier Weight / Shield Pt', step: 0.1, hint: 'Points per point of Barrier durability' },
  { key: 'barrierElementExtraFactor', label: 'Barrier Extra Rules Factor', step: 0.05, hint: 'Share of nested element effects on Barriers' },
  { key: 'stackDiminishingFactor', label: 'Stack Diminishing Rate', step: 0.05, hint: 'Extra value factor per additional stack applied' },
  { key: 'maxStackMultiplier', label: 'Max Stack Multiplier Cap', step: 0.1, hint: 'Upper cap for stack multiplier' },
  { key: 'stealMultiplier', label: 'Steal Operation Mult', step: 0.05, hint: 'Multiplier when stealing an element' },
  { key: 'removeMultiplier', label: 'Remove Operation Mult', step: 0.05, hint: 'Multiplier when dispelling/breaking an element' },
  { key: 'selfHarmDrawbackFactor', label: 'Self-Harm Drawback Factor', step: 0.05, hint: 'Negative offset factor for harmful Self effects' },
  { key: 'targetScopeSingle', label: 'Scope: Single Target', step: 0.1, hint: 'Multiplier for Aim / Self / Random' },
  { key: 'targetScopeTeamAll', label: 'Scope: All Allies / Foes', step: 0.1, hint: 'Multiplier for AllAllies / AllFoes / AllAlliedHeroes' },
  { key: 'targetScopeTeamMinions', label: 'Scope: All Team Minions', step: 0.1, hint: 'Multiplier for AllAlliedMinions / AllEnemyMinions' },
  { key: 'targetScopeBattlefieldAll', label: 'Scope: Entire Arena', step: 0.1, hint: 'Multiplier for All / AllHeroes / AllMinions' },
];

const NESTED_FIELDS: Array<{ key: keyof NestedBalanceWeights; label: string; step: number; hint: string }> = [
  { key: 'skillBaseline', label: 'Skill Turn-Cast Baseline', step: 5, hint: 'Opportunity cost of spending a turn casting a skill (default -60)' },
  { key: 'traitBaseline', label: 'Trait Passive Baseline', step: 5, hint: 'Opportunity cost of a Hero Trait slot (default -40)' },
  { key: 'verdictThreshold', label: 'Balanced Threshold (±)', step: 1, hint: 'Within [-threshold, +threshold] is considered Balanced' },
  { key: 'talentCommonBudget', label: 'Common Talent Budget (1×)', step: 5, hint: 'Target power points for a Common (1×) talent. Uncommon=2×, Rare=3×, Epic=4×, Legendary=5×.' },
  { key: 'decisionVersatilityBonus', label: 'Decision Choice Bonus', step: 1, hint: 'Extra points per additional player choice on multi-mode skills' },
  { key: 'periodicPerTurnFactor', label: 'Periodic Weight / Turn', step: 0.05, hint: 'Multiplier per turn for Periodic effects on temporary elements' },
  { key: 'permanentPeriodicTurns', label: 'Periodic Permanent Equiv. Turns', step: 0.5, hint: 'Effective turn multiplier for permanent Periodic effects (e.g. 6.5)' },
  { key: 'modifierPerTurnFactor', label: 'Modifier Weight / Turn', step: 0.05, hint: 'Multiplier per turn for Modifier effects on temporary elements' },
  { key: 'permanentModifierFactor', label: 'Modifier Permanent Mult', step: 0.1, hint: 'Multiplier for permanent Modifier effects' },
  { key: 'triggerPerTurnFactor', label: 'Trigger Weight / Turn', step: 0.05, hint: 'Multiplier per turn for Trigger rules on temporary elements' },
  { key: 'permanentTriggerFactor', label: 'Trigger Permanent Mult', step: 0.1, hint: 'Multiplier for permanent Trigger rules' },
  { key: 'stackableBonus', label: 'Stackable Element Bonus', step: 1, hint: 'Flat bonus if an Element can stack' },
  { key: 'uniqueDiscountFactor', label: 'Unique Element Mult', step: 0.05, hint: 'Discount multiplier if an Element is Unique (only 1 in arena)' },
  { key: 'minConditionLikelihood', label: 'Min Condition Probability Floor', step: 0.02, hint: 'Minimum probability assumed when a trigger condition is rare in DB' },
  { key: 'heroBaseHp', label: 'Hero Standard Base HP', step: 5, hint: 'HP baseline where Hero HP delta = 0 (default 100)' },
  { key: 'heroHpWeight', label: 'Hero HP Weight / Pt', step: 0.1, hint: 'Hero balance points per HP above/below base' },
  { key: 'heroBaseSpeed', label: 'Hero Standard Base Speed', step: 5, hint: 'ATB Speed baseline where Speed delta = 0 (default 100 = World Clock)' },
  { key: 'heroSpeedWeight', label: 'Hero Base Speed Weight', step: 0.1, hint: 'Hero balance points per +1 base Speed above/below 100' },
  { key: 'minionHpWeight', label: 'Minion Current HP Weight', step: 0.1, hint: 'Points per point of Minion starting HP' },
  { key: 'minionMaxHpDeltaWeight', label: 'Minion Max HP Bonus Weight', step: 0.05, hint: 'Points per point of (Max HP - Start HP)' },
  { key: 'minionSpeedWeight', label: 'Minion Speed Weight', step: 0.5, hint: 'Points per +1 Minion base Speed' },
  { key: 'minionActionMultiplier', label: 'Minion Auto-Action Mult', step: 0.1, hint: 'Multiplier for Minion automatic every-turn action' },
];

type TabKey = 'priority' | 'presets' | 'formulas' | 'audit';

export function BalancingCenter({ onOpenInDatabase, onEditInForge }: BalancingCenterProps) {
  const { db, updateBalanceConfig, resetBalanceConfig } = useDatabase();
  const persisted = useMemo(() => getBalanceConfig(db), [db]);

  const [draft, setDraft] = useState<BalanceConfig>(() => structuredClone(persisted));
  const [tab, setTab] = useState<TabKey>('priority');
  const [dirty, setDirty] = useState(false);
  const [toast, setToast] = useState('');
  const [testPriority, setTestPriority] = useState(250);
  const [testStartLifePct, setTestStartLifePct] = useState(50);
  const [testMinLife, setTestMinLife] = useState(-25);
  const [auditCol, setAuditCol] = useState<'all' | Exclude<EntityCollection, 'universes'>>('all');
  const [auditVerdict, setAuditVerdict] = useState<'all' | BalanceReport['verdict']>('all');

  useEffect(() => {
    setDraft(structuredClone(persisted));
    setDirty(false);
  }, [persisted]);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2500);
  };

  const handleSave = async () => {
    await updateBalanceConfig(draft);
    setDirty(false);
    notify('Saved Balancing Center settings to database!');
  };

  const handleReset = async () => {
    await resetBalanceConfig();
    setDirty(false);
    notify('Restored default Balancing Center values.');
  };

  const updateDraft = (updater: (copy: BalanceConfig) => void) => {
    setDraft((prev) => {
      const next = structuredClone(prev);
      updater(next);
      return next;
    });
    setDirty(true);
  };

  const previewDb: GameDatabase = useMemo(
    () => ({ ...db, balanceConfig: draft }),
    [db, draft]
  );

  const auditRows = useMemo(() => {
    const cols: Array<Exclude<EntityCollection, 'universes'>> =
      auditCol === 'all'
        ? ['heroes', 'skills', 'traits', 'buffs', 'barriers', 'items', 'fields', 'minions']
        : [auditCol];

    const rows: Array<{
      ref: EntityRef;
      entity: FMThingBase;
      report: BalanceReport;
    }> = [];

    for (const col of cols) {
      for (const item of previewDb[col] as FMThingBase[]) {
        let report: BalanceReport;
        if (col === 'heroes') report = evaluateHeroBalance(item as HeroDef, previewDb);
        else if (col === 'skills') report = evaluateSkillBalance(item as SkillDef, previewDb);
        else if (col === 'traits') report = evaluateTraitBalance(item as TraitDef, previewDb);
        else if (col === 'minions') report = evaluateMinionBalance(item as MinionDef, previewDb);
        else report = evaluateElementBalance(item as ElementDef, previewDb);

        if (auditVerdict !== 'all' && report.verdict !== auditVerdict) continue;
        rows.push({ ref: { collection: col, id: item.id }, entity: item, report });
      }
    }

    return rows.sort((a, b) => Math.abs(b.report.score) - Math.abs(a.report.score));
  }, [previewDb, auditCol, auditVerdict]);

  const anchorKeys = new Set<PresetKey>(['priority', 'heroStartingLifePct', 'heroMinLife']);
  const nonAnchorKeys = ALL_PRESET_KEYS.filter((k) => !anchorKeys.has(k)) as Array<
    Exclude<PresetKey, 'priority' | 'heroStartingLifePct' | 'heroMinLife'>
  >;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold text-white">
            <Scale className="h-6 w-6 text-amber-400" />
            Balancing Center
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Configure all 5-dot shortcut tiers, speed adverbs, and Layer 1 (Raw) + Layer 2 (Nested) balancing weights stored in the database.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {toast && (
            <span className="rounded-xl bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-300">
              {toast}
            </span>
          )}
          {dirty && (
            <span className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200">
              Unsaved Changes
            </span>
          )}
          <button
            type="button"
            onClick={() => void handleReset()}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:border-slate-500 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold shadow transition ${
              dirty
                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                : 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <Save className="h-3.5 w-3.5" />
            Save to Database
          </button>
        </div>
      </div>

      {/* Multi-Layer Roadmap Banner */}
      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/20 p-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">Layer 1 · Active</div>
          <div className="mt-0.5 text-xs font-bold text-white">Raw Effect Balance</div>
          <div className="text-[11px] text-slate-400">Base stats, forces, denials, scopes, accuracy</div>
        </div>
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/20 p-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">Layer 2 · Active</div>
          <div className="mt-0.5 text-xs font-bold text-white">Nested Skill &amp; Element</div>
          <div className="text-[11px] text-slate-400">OR/AND pools, periodic duration, DB condition odds</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3 opacity-75">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Layer 3 · Roadmap</div>
          <div className="mt-0.5 text-xs font-bold text-slate-200">Character Synergy</div>
          <div className="text-[11px] text-slate-500">Kit self-enablers (e.g. Freeze + Shatter combos)</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3 opacity-75">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Layer 4 · Roadmap</div>
          <div className="mt-0.5 text-xs font-bold text-slate-200">Team Comp Synergy</div>
          <div className="text-[11px] text-slate-500">Cross-hero combos &amp; aura stacking warnings</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-5 flex flex-wrap gap-2">
        {(
          [
            ['priority', 'Priority & Status Anchors', Gauge],
            ['presets', `Field Shortcut Presets (${nonAnchorKeys.length})`, Sliders],
            ['formulas', 'Raw & Nested Formulas', Activity],
            ['audit', `Live Balance Audit (${auditRows.length})`, BarChart3],
          ] as const
        ).map(([k, label, Icon]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              tab === k
                ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: PRIORITY TIERS */}
      {tab === 'priority' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white">
                  Action Casting Time (ATB) Anchors &amp; Description Adverbs
                </h2>
                <p className="text-xs text-slate-400">
                  Each colored dot sets the Casting Time (2000 = Massive → 0 = Instant), anchors its balance curve, and picks the speed adverb in generated descriptions.
                </p>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs">
                <span className="text-slate-400">Test Cast Time:</span>
                <input
                  type="number"
                  value={testPriority}
                  onChange={(e) => setTestPriority(Number(e.target.value) || 0)}
                  className="w-20 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-right font-mono text-white"
                />
                <span className="font-mono font-bold text-amber-300">
                  {scorePriority(testPriority, draft) >= 0
                    ? `+${scorePriority(testPriority, draft)}`
                    : scorePriority(testPriority, draft)}{' '}
                  bal
                </span>
                <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-indigo-200">
                  {getPriorityAdverb(testPriority, previewDb) || '(Standard — omitted)'}
                </span>
              </div>
            </div>

            <div className="space-y-3">
              {draft.presets.priority.tiers.map((tier, idx) => (
                <div
                  key={tier.color}
                  className="grid grid-cols-1 items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3 sm:grid-cols-12"
                >
                  <div className="flex items-center gap-2.5 sm:col-span-3">
                    <span className={`h-3.5 w-3.5 rounded-full border ${DOT_BG[tier.color]}`} />
                    <span className="text-xs font-bold text-white">{TIER_NAMES[tier.color]}</span>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[10px] uppercase tracking-wider text-slate-500">
                      Priority Value
                    </label>
                    <input
                      type="number"
                      value={tier.value}
                      onChange={(e) =>
                        updateDraft((c) => {
                          c.presets.priority.tiers[idx].value = Number(e.target.value) || 0;
                        })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[10px] uppercase tracking-wider text-slate-500">
                      Balance Points
                    </label>
                    <input
                      type="number"
                      value={tier.balancePoints ?? 0}
                      onChange={(e) =>
                        updateDraft((c) => {
                          c.presets.priority.tiers[idx].balancePoints = Number(e.target.value) || 0;
                        })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-amber-300"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[10px] uppercase tracking-wider text-slate-500">
                      Speed Adverb
                    </label>
                    <input
                      type="text"
                      value={tier.adverb ?? ''}
                      placeholder="(omitted)"
                      onChange={(e) =>
                        updateDraft((c) => {
                          c.presets.priority.tiers[idx].adverb = e.target.value;
                        })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-indigo-200"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-[10px] uppercase tracking-wider text-slate-500">
                      Tooltip Label
                    </label>
                    <input
                      type="text"
                      value={tier.hint ?? ''}
                      onChange={(e) =>
                        updateDraft((c) => {
                          c.presets.priority.tiers[idx].hint = e.target.value;
                        })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* CARD 2: STARTING / CURRENT LIFE (%) */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white">
                  Starting / Current Life (% of Max HP) Anchors
                </h2>
                <p className="text-xs text-slate-400">
                  Blue (100% full health) is the default 0-point baseline; starting with lower Current HP grants negative balancing points so fragile starts compensate for stronger kits.
                </p>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs">
                <span className="text-slate-400">Test Start %:</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={testStartLifePct}
                  onChange={(e) => setTestStartLifePct(Number(e.target.value) || 0)}
                  className="w-20 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-right font-mono text-white"
                />
                <span className="font-mono font-bold text-amber-300">
                  {scoreStartingLifePct(testStartLifePct, draft) >= 0
                    ? `+${scoreStartingLifePct(testStartLifePct, draft)}`
                    : scoreStartingLifePct(testStartLifePct, draft)}{' '}
                  bal
                </span>
              </div>
            </div>

            <div className="space-y-3">
              {draft.presets.heroStartingLifePct.tiers.map((tier, idx) => (
                <div
                  key={tier.color}
                  className="grid grid-cols-1 items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3 sm:grid-cols-12"
                >
                  <div className="flex items-center gap-2.5 sm:col-span-3">
                    <span className={`h-3.5 w-3.5 rounded-full border ${DOT_BG[tier.color]}`} />
                    <span className="text-xs font-bold text-white">{TIER_NAMES[tier.color]}</span>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[10px] uppercase tracking-wider text-slate-500">
                      Percent (%)
                    </label>
                    <input
                      type="number"
                      value={tier.value}
                      onChange={(e) =>
                        updateDraft((c) => {
                          c.presets.heroStartingLifePct.tiers[idx].value = Number(e.target.value) || 0;
                        })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[10px] uppercase tracking-wider text-slate-500">
                      Balance Points
                    </label>
                    <input
                      type="number"
                      value={tier.balancePoints ?? 0}
                      onChange={(e) =>
                        updateDraft((c) => {
                          c.presets.heroStartingLifePct.tiers[idx].balancePoints = Number(e.target.value) || 0;
                        })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-amber-300"
                    />
                  </div>

                  <div className="sm:col-span-5">
                    <label className="mb-1 block text-[10px] uppercase tracking-wider text-slate-500">
                      Tooltip Label
                    </label>
                    <input
                      type="text"
                      value={tier.hint ?? ''}
                      onChange={(e) =>
                        updateDraft((c) => {
                          c.presets.heroStartingLifePct.tiers[idx].hint = e.target.value;
                        })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* CARD 3: MINIMUM LIFE / DEATH THRESHOLD */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white">
                  Minimum Life / Death Threshold Anchors
                </h2>
                <p className="text-xs text-slate-400">
                  Sets the HP at which a character dies (50 / 10 / 0 / -25 / -100). Higher thresholds kill earlier (negative balance); negative thresholds let characters keep fighting below 0 HP (positive balance).
                </p>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs">
                <span className="text-slate-400">Test Min HP:</span>
                <input
                  type="number"
                  value={testMinLife}
                  onChange={(e) => setTestMinLife(Number(e.target.value) || 0)}
                  className="w-20 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-right font-mono text-white"
                />
                <span className="font-mono font-bold text-amber-300">
                  {scoreMinLife(testMinLife, draft) >= 0
                    ? `+${scoreMinLife(testMinLife, draft)}`
                    : scoreMinLife(testMinLife, draft)}{' '}
                  bal
                </span>
              </div>
            </div>

            <div className="space-y-3">
              {draft.presets.heroMinLife.tiers.map((tier, idx) => (
                <div
                  key={tier.color}
                  className="grid grid-cols-1 items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3 sm:grid-cols-12"
                >
                  <div className="flex items-center gap-2.5 sm:col-span-3">
                    <span className={`h-3.5 w-3.5 rounded-full border ${DOT_BG[tier.color]}`} />
                    <span className="text-xs font-bold text-white">{TIER_NAMES[tier.color]}</span>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[10px] uppercase tracking-wider text-slate-500">
                      Threshold HP
                    </label>
                    <input
                      type="number"
                      value={tier.value}
                      onChange={(e) =>
                        updateDraft((c) => {
                          c.presets.heroMinLife.tiers[idx].value = Number(e.target.value) || 0;
                        })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[10px] uppercase tracking-wider text-slate-500">
                      Balance Points
                    </label>
                    <input
                      type="number"
                      value={tier.balancePoints ?? 0}
                      onChange={(e) =>
                        updateDraft((c) => {
                          c.presets.heroMinLife.tiers[idx].balancePoints = Number(e.target.value) || 0;
                        })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-amber-300"
                    />
                  </div>

                  <div className="sm:col-span-5">
                    <label className="mb-1 block text-[10px] uppercase tracking-wider text-slate-500">
                      Tooltip Label
                    </label>
                    <input
                      type="text"
                      value={tier.hint ?? ''}
                      onChange={(e) =>
                        updateDraft((c) => {
                          c.presets.heroMinLife.tiers[idx].hint = e.target.value;
                        })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FIELD PRESETS */}
      {tab === 'presets' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {nonAnchorKeys.map((key) => {
            const spec = draft.presets[key];
            return (
              <div
                key={key}
                className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4"
              >
                <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2">
                  <div>
                    <div className="text-sm font-bold text-white">{spec.title}</div>
                    {spec.unit && (
                      <div className="text-[11px] text-slate-400">Unit: {spec.unit}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {spec.tiers.map((t) => (
                      <span
                        key={t.color}
                        title={`${t.hint ?? t.color}: ${t.value}`}
                        className={`h-2.5 w-2.5 rounded-full border ${DOT_BG[t.color]}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-5 gap-2">
                  {spec.tiers.map((tier, idx) => (
                    <div key={tier.color} className="space-y-1">
                      <div className="flex items-center gap-1 text-[10px] text-slate-400">
                        <span className={`h-2 w-2 rounded-full border ${DOT_BG[tier.color]}`} />
                        <span>#{idx + 1}</span>
                      </div>
                      <input
                        type="number"
                        value={tier.value}
                        onChange={(e) =>
                          updateDraft((c) => {
                            c.presets[key].tiers[idx].value = Number(e.target.value) || 0;
                          })
                        }
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-white"
                      />
                      <input
                        type="text"
                        value={tier.hint ?? ''}
                        onChange={(e) =>
                          updateDraft((c) => {
                            c.presets[key].tiers[idx].hint = e.target.value;
                          })
                        }
                        placeholder="Hint"
                        className="w-full rounded-lg border border-slate-800 bg-slate-950/70 px-1.5 py-0.5 text-[10px] text-slate-400"
                      />
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: RAW & NESTED FORMULAS */}
      {tab === 'formulas' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <h2 className="mb-1 text-base font-bold text-white">Layer 1: Raw Effect Weights</h2>
            <p className="mb-4 text-xs text-slate-400">
              Controls the base balance point value of each standalone Effect type and target scope.
            </p>
            <div className="space-y-2.5">
              {RAW_FIELDS.map((f) => (
                <div
                  key={f.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-white">{f.label}</div>
                    <div className="truncate text-[11px] text-slate-500" title={f.hint}>
                      {f.hint}
                    </div>
                  </div>
                  <input
                    type="number"
                    step={f.step}
                    value={draft.raw[f.key]}
                    onChange={(e) =>
                      updateDraft((c) => {
                        c.raw[f.key] = Number(e.target.value);
                      })
                    }
                    className="w-24 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-right font-mono text-xs text-amber-300"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <h2 className="mb-1 text-base font-bold text-white">Layer 2: Nested &amp; Baseline Weights</h2>
            <p className="mb-4 text-xs text-slate-400">
              Controls OR/AND action aggregation, Periodic/Permanent duration curves, DB condition likelihood floor, and Hero/Minion baselines.
            </p>
            <div className="space-y-2.5">
              {NESTED_FIELDS.map((f) => (
                <div
                  key={f.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-white">{f.label}</div>
                    <div className="truncate text-[11px] text-slate-500" title={f.hint}>
                      {f.hint}
                    </div>
                  </div>
                  <input
                    type="number"
                    step={f.step}
                    value={draft.nested[f.key]}
                    onChange={(e) =>
                      updateDraft((c) => {
                        c.nested[f.key] = Number(e.target.value);
                      })
                    }
                    className="w-24 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-right font-mono text-xs text-sky-300"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: LIVE BALANCE AUDIT */}
      {tab === 'audit' && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <select
                value={auditCol}
                onChange={(e) =>
                  setAuditCol(e.target.value as 'all' | Exclude<EntityCollection, 'universes'>)
                }
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
              >
                <option value="all">All Collections</option>
                <option value="heroes">Heroes</option>
                <option value="skills">Skills</option>
                <option value="traits">Traits</option>
                <option value="buffs">Buffs</option>
                <option value="barriers">Barriers</option>
                <option value="items">Items</option>
                <option value="fields">Fields</option>
                <option value="minions">Minions</option>
              </select>

              <select
                value={auditVerdict}
                onChange={(e) =>
                  setAuditVerdict(e.target.value as 'all' | BalanceReport['verdict'])
                }
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
              >
                <option value="all">All Verdicts</option>
                <option value="overpowered">Overpowered (&gt; +{draft.nested.verdictThreshold})</option>
                <option value="balanced">Balanced</option>
                <option value="underpowered">Underpowered (&lt; -{draft.nested.verdictThreshold})</option>
              </select>
            </div>
            <div className="text-xs text-slate-400">
              Showing {auditRows.length} entries computed live with current draft parameters.
            </div>
          </div>

          <div className="space-y-2 max-h-[62vh] overflow-y-auto pr-1">
            {auditRows.map(({ ref, entity, report }) => {
              const meta = COLLECTION_META[ref.collection];
              const verdictCls =
                report.verdict === 'overpowered'
                  ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                  : report.verdict === 'underpowered'
                  ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                  : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';
              return (
                <div
                  key={`${ref.collection}:${ref.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <AssetImg
                      src={entity.icon}
                      alt={entity.name}
                      className="h-9 w-9 shrink-0 rounded-lg border border-slate-700 object-cover"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-bold text-white">
                          {entity.name}
                        </span>
                        <span className={`rounded border px-1.5 py-0.2 text-[9px] font-bold uppercase ${meta.badgeClass}`}>
                          {meta.singular}
                        </span>
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        {report.breakdown
                          .slice(0, 4)
                          .map((b) => `${b.label}: ${b.points >= 0 ? `+${b.points}` : b.points}`)
                          .join(' · ')}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-bold ${verdictCls}`}>
                      {report.score >= 0 ? `+${report.score}` : report.score}{' '}
                      ({report.verdict})
                    </span>
                    {onOpenInDatabase && (
                      <button
                        type="button"
                        onClick={() => onOpenInDatabase(ref)}
                        className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-indigo-400 hover:text-white"
                        title="Open in Database Viewer"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {onEditInForge && (
                      <button
                        type="button"
                        onClick={() => onEditInForge(ref)}
                        className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-amber-400 hover:text-amber-300"
                        title="Edit in Forge"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
