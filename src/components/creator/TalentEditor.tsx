import { useState } from 'react';
import { Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import { ALL_FORCES, STATUS_KEYS, TARGET_RESOLVERS } from '../../engine/taxonomy';
import {
  describeTalent,
  describeTalentPatch,
  evaluateTalentBalanceDelta,
  formatTalentMaxRank,
  getEffectiveRarityAtRank,
  getMaxRankForRarity,
  getTalentHeroIds,
  getTalentInitialCost,
  getTalentMaxRank,
  getTalentPreviewRanks,
  getTalentRankCost,
  isTalentUniversal,
  TALENT_EFFECT_FILTER_LABELS,
  TALENT_RARITY_META,
  TALENT_SLOT_LABELS,
} from '../../engine/talents';
import {
  TALENT_RARITY_LADDER,
  type ActionClass,
  type ActionStyle,
  type ActionType,
  type DynamicElementSelector,
  type EffectDefinition,
  type EntityCollection,
  type Force,
  type GameDatabase,
  type HeroDef,
  type SkillDecisionConfig,
  type SkillDef,
  type StatusKey,
  type TalentDef,
  type TalentEffectFilter,
  type TalentPatch,
  type TalentSkillSlot,
  type TalentSlotRequirement,
  type TalentTier,
  type TargetResolver,
  type TriggerRule,
} from '../../types/game';
import { resolveAssetUrl } from '../../utils/assets';
import { RichEntityText } from '../common/RichEntityText';
import { SearchableSelect } from '../common/SearchableSelect';
import { ActionCardEditor, createBlankEffect } from './ActionCardEditor';
import { BalanceMeter } from './BalanceMeter';
import { EffectBlockEditor } from './EffectBlockEditor';
import { createBlankAction } from './SkillTraitEditor';
import { TriggerRuleEditor } from './TriggerRuleEditor';
import { ValueFormulaEditor } from './ValueFormulaEditor';

interface TalentEditorProps {
  talent: TalentDef;
  db: GameDatabase;
  onChange: (next: TalentDef) => void;
  onSave: () => void;
  onPickIcon: (current: string, apply: (icon: string) => void) => void;
  onCreateLinkedEntity: (
    collection: EntityCollection,
    assignToEffect: (newId: string) => void
  ) => void;
}

function makePatchId(): string {
  return `tp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

export function TalentEditor({
  talent,
  db,
  onChange,
  onSave,
  onPickIcon,
  onCreateLinkedEntity,
}: TalentEditorProps) {
  const [previewRank, setPreviewRank] = useState<number>(1);
  const effectiveMaxRank = getTalentMaxRank(talent);
  const maxRankLabel = formatTalentMaxRank(talent);
  const previewRanks = getTalentPreviewRanks(talent);
  const clampedRank = Math.max(1, Math.min(effectiveMaxRank, previewRank));

  const boundHeroIds = getTalentHeroIds(talent);
  const boundHeroes = db.heroes.filter((h) => boundHeroIds.includes(h.id));
  const hero: HeroDef | undefined = boundHeroes[0];
  const universalFlag = isTalentUniversal(talent);

  // Put scoped Heroes' Q/W/E/R skills first in skill pickers
  const prioritizedSkills: Array<{ skill: SkillDef; badge?: string }> = (() => {
    const out: Array<{ skill: SkillDef; badge?: string }> = [];
    const seen = new Set<string>();
    for (const h of boundHeroes) {
      const slots: Array<[string, string]> = [
        [h.qSkillId, 'Q'],
        [h.wSkillId, 'W'],
        [h.eSkillId, 'E'],
        [h.rSkillId, 'R'],
      ];
      for (const [id, slot] of slots) {
        const sk = db.skills.find((s) => s.id === id);
        if (sk && !seen.has(sk.id)) {
          seen.add(sk.id);
          out.push({ skill: sk, badge: `${h.name} ${slot}` });
        }
      }
    }
    for (const sk of db.skills) {
      if (!seen.has(sk.id)) {
        seen.add(sk.id);
        out.push({ skill: sk });
      }
    }
    return out;
  })();

  const allElements = [
    ...db.buffs.map((x) => ({ ...x })),
    ...db.barriers.map((x) => ({ ...x })),
    ...db.items.map((x) => ({ ...x })),
    ...db.fields.map((x) => ({ ...x })),
  ];

  const defaultSkillId = prioritizedSkills[0]?.skill.id ?? db.skills[0]?.id ?? '';
  const defaultAction =
    db.skills.find((s) => s.id === defaultSkillId)?.actions[0];
  const defaultElement = allElements[0];

  const skillSelectOptions = prioritizedSkills.map(({ skill, badge }) => ({
    value: skill.id,
    label: `${badge ? `[${badge}] ` : ''}${skill.name}`,
    subtitle: skill.title || undefined,
    keywords: skill.text,
  }));
  const elementSelectOptions = allElements.map((el) => ({
    value: el.id,
    label: `[${el.category}] ${el.name}`,
    subtitle: el.title || undefined,
    keywords: el.text,
  }));

  const balanceDelta = evaluateTalentBalanceDelta(talent, clampedRank, db);

  const addPatch = (kind: TalentPatch['kind']) => {
    let nextPatch: TalentPatch;
    switch (kind) {
      case 'modifyHeroStat':
        nextPatch = {
          id: makePatchId(),
          kind: 'modifyHeroStat',
          stat: 'Maximum_Life',
          amountExpr: '10 * rank',
        };
        break;
      case 'modifyHeroItemSlots':
        nextPatch = {
          id: makePatchId(),
          kind: 'modifyHeroItemSlots',
          amountExpr: '1',
        };
        break;
      case 'modifyHeroForce':
        nextPatch = {
          id: makePatchId(),
          kind: 'modifyHeroForce',
          statType: 'Power',
          force: 'Physical',
          amountExpr: '10 * rank',
        };
        break;
      case 'periodicTraitRetrigger':
        nextPatch = {
          id: makePatchId(),
          kind: 'periodicTraitRetrigger',
          everyNTurns: 3,
        };
        break;
      case 'modifySlotFlags':
        nextPatch = {
          id: makePatchId(),
          kind: 'modifySlotFlags',
          targetSlot: 'R',
          grantExtraAction: true,
          forbidConsecutiveUse: true,
        };
        break;
      case 'modifyAction':
        nextPatch = {
          id: makePatchId(),
          kind: 'modifyAction',
          targetType: 'skill',
          targetSkillId: defaultSkillId,
          targetActionId: defaultAction?.id ?? '',
          priorityDeltaExpr: '25 * rank',
        };
        break;
      case 'addAction':
        nextPatch = {
          id: makePatchId(),
          kind: 'addAction',
          targetType: 'skill',
          targetSkillId: defaultSkillId,
          action: createBlankAction('Talent Bonus Action', talent.icon),
        };
        break;
      case 'removeAction':
        nextPatch = {
          id: makePatchId(),
          kind: 'removeAction',
          targetType: 'skill',
          targetSkillId: defaultSkillId,
          targetActionId: defaultAction?.id ?? '',
        };
        break;
      case 'modifyEffect':
        nextPatch = {
          id: makePatchId(),
          kind: 'modifyEffect',
          targetType: 'skill',
          targetSkillId: defaultSkillId,
          targetActionId: defaultAction?.id,
          targetEffectId: defaultAction?.effects[0]?.id ?? '',
          intensityDeltaExpr: '5 * rank',
        };
        break;
      case 'addEffect':
        nextPatch = {
          id: makePatchId(),
          kind: 'addEffect',
          targetType: 'skill',
          targetSkillId: defaultSkillId,
          targetActionId: defaultAction?.id,
          effect: {
            ...createBlankEffect(0),
            intensity: 5,
            intensityFormula: { mode: 'expr', expression: '5 * rank' },
          },
        };
        break;
      case 'removeEffect':
        nextPatch = {
          id: makePatchId(),
          kind: 'removeEffect',
          targetType: 'skill',
          targetSkillId: defaultSkillId,
          targetActionId: defaultAction?.id,
          targetEffectId: defaultAction?.effects[0]?.id ?? '',
        };
        break;
      case 'modifyDecisions':
        nextPatch = {
          id: makePatchId(),
          kind: 'modifyDecisions',
          targetSkillId: defaultSkillId,
          operation: 'addOption',
          option: { value: 0, label: 'Evolved Choice', description: 'Unlocked by talent' },
        };
        break;
      case 'addTrigger': {
        const blankRule: TriggerRule = {
          id: `tr_${Date.now()}`,
          label: 'Talent Trigger',
          event: 'DealingLifeDamage',
          conditions: [],
          reactions: [
            {
              kind: 'dispatchEffect',
              effect: { ...createBlankEffect(0), intensity: 4, target: 'TriggerTarget' },
              intensityFormula: { mode: 'expr', expression: '4 * rank' },
            },
          ],
        };
        nextPatch = {
          id: makePatchId(),
          kind: 'addTrigger',
          targetType: defaultElement ? 'element' : 'trait',
          targetElementId: defaultElement?.id,
          trigger: blankRule,
        };
        break;
      }
      case 'modifyHeroIdentity':
        nextPatch = {
          id: makePatchId(),
          kind: 'modifyHeroIdentity',
          name: '',
          title: '',
          icon: '',
          addTags: [],
        };
        break;
      case 'scaleSlotEffects':
        nextPatch = {
          id: makePatchId(),
          kind: 'scaleSlotEffects',
          targetSlot: 'W',
          effectFilter: 'all',
          intensityMultiplierExpr: '1 + 0.25 * rank',
        };
        break;
      case 'echoSlotActions':
        nextPatch = {
          id: makePatchId(),
          kind: 'echoSlotActions',
          targetSlot: 'Q',
          extraCastsExpr: '1',
          intensityMultiplierExpr: '0.5 * rank',
          priorityOffset: -1,
        };
        break;
    }
    onChange({ ...talent, patches: [...talent.patches, nextPatch] });
  };

  const updatePatch = (idx: number, next: TalentPatch) => {
    const copy = [...talent.patches];
    copy[idx] = next;
    onChange({ ...talent, patches: copy });
  };

  const removePatch = (idx: number) => {
    onChange({ ...talent, patches: talent.patches.filter((_, i) => i !== idx) });
  };

  const getActionsForScope = (targetType: 'skill' | 'trait' | 'element', targetSkillId?: string) => {
    if (targetType === 'trait') {
      const tr = hero ? db.traits.find((t) => t.id === hero.traitId) : db.traits[0];
      return tr?.actions ?? [];
    }
    if (targetType === 'skill' && targetSkillId) {
      return db.skills.find((s) => s.id === targetSkillId)?.actions ?? [];
    }
    return [];
  };

  const getEffectsForScope = (
    targetType: 'skill' | 'trait' | 'element',
    targetSkillId?: string,
    targetElementId?: string,
    targetActionId?: string
  ): EffectDefinition[] => {
    if (targetType === 'element') {
      return allElements.find((e) => e.id === targetElementId)?.effects ?? [];
    }
    const acts = getActionsForScope(targetType, targetSkillId);
    const act = (targetActionId ? acts.find((a) => a.id === targetActionId) : undefined) ?? acts[0];
    return act?.effects ?? [];
  };

  return (
    <div className="space-y-5">
      {/* Identity Card */}
      <div className="rounded-2xl border border-slate-700 bg-slate-900/80 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <button
            type="button"
            onClick={() => onPickIcon(talent.icon, (icon) => onChange({ ...talent, icon }))}
            className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-2 border-violet-500/50 hover:border-amber-400"
            title="Pick Talent Icon"
          >
            <img
              src={resolveAssetUrl(talent.icon)}
              alt={talent.name}
              className="h-full w-full object-cover"
            />
            <span className="absolute inset-x-0 bottom-0 bg-black/70 py-0.5 text-[10px] text-white opacity-0 transition group-hover:opacity-100">
              Change
            </span>
          </button>

          <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Talent Name
              </label>
              <input
                type="text"
                value={talent.name}
                onChange={(e) => onChange({ ...talent, name: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-bold text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Base Rarity ({talent.isInfinity ? '∞ Uncapped' : `Unlock ${getTalentInitialCost(talent.tier)} pt · Max R${maxRankLabel}`})
              </label>
              <select
                value={talent.tier ?? 'common'}
                onChange={(e) => {
                  const nextTier = e.target.value as TalentTier;
                  onChange({
                    ...talent,
                    tier: nextTier,
                    maxRank: getMaxRankForRarity(nextTier),
                  });
                }}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              >
                {TALENT_RARITY_LADDER.map((tier) => (
                  <option key={tier} value={tier}>
                    {TALENT_RARITY_META[tier].label} (Unlock {getTalentInitialCost(tier)} pt · Max R
                    {getMaxRankForRarity(tier)})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-400">
                Availability &amp; Stacking
              </label>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...talent,
                      isUniversal: !universalFlag,
                      heroId: undefined,
                    })
                  }
                  className={`flex-1 rounded-lg border px-2 py-2 text-left text-[11px] font-semibold transition ${
                    universalFlag
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                      : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {universalFlag ? 'Universal' : 'Scoped'}
                </button>
                <button
                  type="button"
                  title="Infinity Talents never leave the Adventure draft pool. Rolled rarity adds +1..+5 stacks at once."
                  onClick={() =>
                    onChange({
                      ...talent,
                      isInfinity: !talent.isInfinity,
                      tier: !talent.isInfinity ? 'common' : talent.tier ?? 'common',
                    })
                  }
                  className={`rounded-lg border px-2.5 py-2 text-[11px] font-bold transition ${
                    talent.isInfinity
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                      : 'border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-500 hover:text-slate-200'
                  }`}
                >
                  ∞ {talent.isInfinity ? 'On' : 'Off'}
                </button>
              </div>
              <label
                className="flex cursor-pointer items-center gap-1.5 text-[10px] font-semibold text-amber-200/90"
                title="Progression-Only: never randomly rolled in Adventure or pickable in Arena; granted strictly via Hero Progression stages."
              >
                <input
                  type="checkbox"
                  checked={Boolean(talent.progressionOnly)}
                  onChange={(e) =>
                    onChange({
                      ...talent,
                      progressionOnly: e.target.checked || undefined,
                    })
                  }
                  className="rounded border-slate-600 bg-slate-950 text-amber-400"
                />
                <span>Progression-Only (exclude from draft/roll pools)</span>
              </label>
            </div>

            {!universalFlag && (
              <>
                <div className="sm:col-span-2 lg:col-span-4">
                  <label className="mb-1 block text-xs font-medium text-slate-400">
                    Allowed Heroes ({boundHeroIds.length} selected — leave empty to rely on Hero Tags or Hero Talent Pool)
                  </label>
                  <div className="flex flex-wrap gap-1.5 rounded-lg border border-slate-800 bg-slate-950/60 p-2">
                    {db.heroes.map((h) => {
                      const active = boundHeroIds.includes(h.id);
                      return (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => {
                            const nextIds = active
                              ? boundHeroIds.filter((id) => id !== h.id)
                              : [...boundHeroIds, h.id];
                            onChange({
                              ...talent,
                              isUniversal: false,
                              heroId: undefined,
                              heroIds: nextIds,
                            });
                          }}
                          className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                            active
                              ? 'border-violet-400 bg-violet-500/25 text-white'
                              : 'border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-500 hover:text-slate-200'
                          }`}
                        >
                          <img
                            src={resolveAssetUrl(h.icon)}
                            alt=""
                            className="h-4 w-4 rounded object-cover"
                          />
                          {h.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="sm:col-span-2 lg:col-span-4">
                  <label className="mb-1 block text-xs font-medium text-slate-400">
                    Required Hero Tags (comma-separated, e.g. Zerg, Support — hero must carry any listed tag)
                  </label>
                  <input
                    type="text"
                    value={(talent.requiredTags ?? []).join(', ')}
                    onChange={(e) => {
                      const tags = e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean);
                      onChange({
                        ...talent,
                        isUniversal: false,
                        heroId: undefined,
                        requiredTags: tags.length > 0 ? tags : undefined,
                      });
                    }}
                    placeholder="Zerg, Support..."
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200"
                  />
                </div>
              </>
            )}

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Prerequisites (Required Talents)
              </label>
              <div className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-950/60 p-2">
                {(talent.requiredTalents ?? []).map((req, rIdx) => {
                  const reqDef = (db.talents ?? []).find((t) => t.id === req.talentId);
                  const reqMax = reqDef ? getTalentMaxRank(reqDef) : 5;
                  return (
                    <div key={`${req.talentId}_${rIdx}`} className="flex items-center gap-1.5 text-xs">
                      <span className="min-w-0 flex-1 truncate font-semibold text-slate-200">
                        {reqDef?.name ?? req.talentId}
                      </span>
                      <select
                        value={req.minRank ?? 1}
                        onChange={(e) => {
                          const next = [...(talent.requiredTalents ?? [])];
                          next[rIdx] = { ...req, minRank: Math.max(1, Number(e.target.value) || 1) };
                          onChange({ ...talent, requiredTalents: next });
                        }}
                        className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[11px] text-white"
                      >
                        {Array.from({ length: reqMax }, (_, i) => i + 1).map((rankOpt) => (
                          <option key={rankOpt} value={rankOpt}>
                            Min R{rankOpt}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          const next = (talent.requiredTalents ?? []).filter((_, i) => i !== rIdx);
                          onChange({
                            ...talent,
                            requiredTalents: next.length > 0 ? next : undefined,
                          });
                        }}
                        className="rounded p-0.5 text-rose-400 hover:bg-rose-500/15"
                        title="Remove prerequisite"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
                {(() => {
                  const existingReqIds = new Set((talent.requiredTalents ?? []).map((r) => r.talentId));
                  const candidates = (db.talents ?? []).filter(
                    (t) => t.id !== talent.id && !existingReqIds.has(t.id)
                  );
                  if (candidates.length === 0) {
                    return (
                      <p className="text-[11px] text-slate-500">No more talents available to require.</p>
                    );
                  }
                  return (
                    <SearchableSelect
                      value=""
                      onChange={(val) => {
                        if (!val) return;
                        onChange({
                          ...talent,
                          requiredTalents: [
                            ...(talent.requiredTalents ?? []),
                            { talentId: val, minRank: 1 },
                          ],
                        });
                      }}
                      options={candidates.map((t) => ({
                        value: t.id,
                        label: t.name,
                        subtitle: `${TALENT_RARITY_META[t.tier ?? 'common'].label} · Max R${getTalentMaxRank(t)}`,
                        keywords: t.text,
                      }))}
                      placeholder="+ Add prerequisite talent..."
                      searchPlaceholder="Search prerequisite talents..."
                    />
                  );
                })()}
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Mutually Exclusive / Choice Blocks (picking one blocks the other)
              </label>
              <div className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-950/60 p-2">
                {(talent.blockedTalentIds ?? []).map((blkId) => {
                  const blkDef = (db.talents ?? []).find((t) => t.id === blkId);
                  return (
                    <div key={blkId} className="flex items-center gap-1.5 text-xs">
                      <span className="min-w-0 flex-1 truncate font-semibold text-rose-200">
                        {blkDef?.name ?? blkId}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const next = (talent.blockedTalentIds ?? []).filter((id) => id !== blkId);
                          onChange({
                            ...talent,
                            blockedTalentIds: next.length > 0 ? next : undefined,
                          });
                        }}
                        className="rounded p-0.5 text-rose-400 hover:bg-rose-500/15"
                        title="Remove choice block"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
                {(db.talents ?? [])
                  .filter(
                    (other) =>
                      other.id !== talent.id &&
                      (other.blockedTalentIds ?? []).includes(talent.id) &&
                      !(talent.blockedTalentIds ?? []).includes(other.id)
                  )
                  .map((other) => (
                    <div
                      key={`sym_${other.id}`}
                      title={`Blocked reciprocally by ${other.name}`}
                      className="flex items-center justify-between gap-1.5 text-xs text-rose-300/80"
                    >
                      <span className="min-w-0 flex-1 truncate font-semibold">{other.name}</span>
                      <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
                        Reciprocal
                      </span>
                    </div>
                  ))}
                {(() => {
                  const alreadyBlocked = new Set<string>(talent.blockedTalentIds ?? []);
                  for (const other of db.talents ?? []) {
                    if ((other.blockedTalentIds ?? []).includes(talent.id)) {
                      alreadyBlocked.add(other.id);
                    }
                  }
                  const candidates = (db.talents ?? []).filter(
                    (t) => t.id !== talent.id && !alreadyBlocked.has(t.id)
                  );
                  if (candidates.length === 0) {
                    return (
                      <p className="text-[11px] text-slate-500">
                        No more talents available to block.
                      </p>
                    );
                  }
                  return (
                    <SearchableSelect
                      value=""
                      onChange={(val) => {
                        if (!val) return;
                        onChange({
                          ...talent,
                          blockedTalentIds: [...(talent.blockedTalentIds ?? []), val],
                        });
                      }}
                      options={candidates.map((t) => ({
                        value: t.id,
                        label: t.name,
                        subtitle: `${TALENT_RARITY_META[t.tier ?? 'common'].label} · Max R${getTalentMaxRank(t)}`,
                        keywords: t.text,
                      }))}
                      placeholder="+ Add blocked talent..."
                      searchPlaceholder="Search talents to block..."
                    />
                  );
                })()}
              </div>
            </div>

            {/* Progression Gating (Optional Star / Evolution Requirement) */}
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Progression Gating (Optional — restrict talent to starred or evolved forms)
              </label>
              <div className="grid gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-2 sm:grid-cols-2">
                <div>
                  <label className="mb-0.5 block text-[10px] font-semibold text-slate-400">
                    Min Hero Star
                  </label>
                  <select
                    value={talent.requiredMinStar ?? 0}
                    onChange={(e) => {
                      const val = Number(e.target.value) || 0;
                      onChange({
                        ...talent,
                        requiredMinStar: val > 0 ? val : undefined,
                      });
                    }}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value={0}>Any Star (0★+)</option>
                    {[1, 2, 3, 4, 5].map((s) => (
                      <option key={s} value={s}>
                        {s}★ or higher
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-0.5 block text-[10px] font-semibold text-slate-400">
                    Required Evolution Stage
                  </label>
                  {(() => {
                    const sourceHeroes = !universalFlag && boundHeroes.length > 0 ? boundHeroes : db.heroes;
                    const nodeOpts = [
                      { value: '', label: 'None (Any Evolution)', subtitle: 'No specific stage required' },
                      ...sourceHeroes.flatMap((h) =>
                        (h.progression ?? []).map((n) => ({
                          value: n.id,
                          label: `${h.name} · ${n.star}★ ${n.name || n.choiceLabel || n.id}`,
                          subtitle: n.title || `${n.star}★ progression node`,
                          keywords: `${h.name} ${n.name ?? ''} ${n.choiceLabel ?? ''}`,
                        }))
                      ),
                    ];
                    return (
                      <SearchableSelect
                        value={talent.requiredProgressionNodeId ?? ''}
                        onChange={(val) =>
                          onChange({
                            ...talent,
                            requiredProgressionNodeId: val || undefined,
                          })
                        }
                        options={nodeOpts}
                        placeholder="None (Any Evolution)"
                        searchPlaceholder="Search evolution stages..."
                      />
                    );
                  })()}
                </div>
              </div>
            </div>

            {/* Semi-Agnostic Slot Capability Requirements */}
            <div className="sm:col-span-2 lg:col-span-4">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-medium text-slate-400">
                  Slot Capability Requirements (Semi-Agnostic Filters — hides talent if hero slot lacks matching traits)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const nextReq: TalentSlotRequirement = {
                      slot: 'E',
                      requiresNonPermanentDuration: true,
                    };
                    onChange({
                      ...talent,
                      slotRequirements: [...(talent.slotRequirements ?? []), nextReq],
                    });
                  }}
                  className="inline-flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/15 px-2 py-0.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25"
                >
                  <Plus className="h-3 w-3" /> Add Slot Filter
                </button>
              </div>
              {(talent.slotRequirements ?? []).length > 0 && (
                <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
                  {(talent.slotRequirements ?? []).map((req, rIdx) => {
                    const updateReq = (nextReq: TalentSlotRequirement) => {
                      const next = [...(talent.slotRequirements ?? [])];
                      next[rIdx] = nextReq;
                      onChange({ ...talent, slotRequirements: next });
                    };
                    return (
                      <div
                        key={rIdx}
                        className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5 text-[11px]"
                      >
                        <select
                          value={req.slot}
                          onChange={(e) =>
                            updateReq({ ...req, slot: e.target.value as TalentSkillSlot })
                          }
                          className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] font-semibold text-white"
                        >
                          {(Object.keys(TALENT_SLOT_LABELS) as TalentSkillSlot[]).map((slotKey) => (
                            <option key={slotKey} value={slotKey}>
                              {TALENT_SLOT_LABELS[slotKey]}
                            </option>
                          ))}
                        </select>
                        <label className="flex items-center gap-1 text-slate-300">
                          <input
                            type="checkbox"
                            checked={Boolean(req.requiresNonPermanentDuration)}
                            onChange={(e) =>
                              updateReq({
                                ...req,
                                requiresNonPermanentDuration: e.target.checked || undefined,
                              })
                            }
                            className="rounded border-slate-600 bg-slate-950 text-cyan-400"
                          />
                          Has Timed Effect/Element
                        </label>
                        <label className="flex items-center gap-1 text-slate-300">
                          <input
                            type="checkbox"
                            checked={Boolean(req.requiresDamage)}
                            onChange={(e) =>
                              updateReq({
                                ...req,
                                requiresDamage: e.target.checked || undefined,
                              })
                            }
                            className="rounded border-slate-600 bg-slate-950 text-cyan-400"
                          />
                          Has Damage
                        </label>
                        <label className="flex items-center gap-1 text-slate-300">
                          <input
                            type="checkbox"
                            checked={Boolean(req.requiresHeal)}
                            onChange={(e) =>
                              updateReq({
                                ...req,
                                requiresHeal: e.target.checked || undefined,
                              })
                            }
                            className="rounded border-slate-600 bg-slate-950 text-cyan-400"
                          />
                          Has Heal
                        </label>
                        <label className="flex items-center gap-1 text-slate-300">
                          <input
                            type="checkbox"
                            checked={Boolean(req.requiresCastTime)}
                            onChange={(e) =>
                              updateReq({
                                ...req,
                                requiresCastTime: e.target.checked || undefined,
                              })
                            }
                            className="rounded border-slate-600 bg-slate-950 text-cyan-400"
                          />
                          Has Cast Time (&gt;0)
                        </label>
                        <select
                          value={req.requiresActionClass ?? ''}
                          onChange={(e) =>
                            updateReq({
                              ...req,
                              requiresActionClass: (e.target.value || undefined) as
                                | ActionClass
                                | undefined,
                            })
                          }
                          className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200"
                        >
                          <option value="">Any Action Class</option>
                          <option value="Attack">Attack</option>
                          <option value="Technique">Technique</option>
                          <option value="Ability">Ability</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            const next = (talent.slotRequirements ?? []).filter(
                              (_, i) => i !== rIdx
                            );
                            onChange({
                              ...talent,
                              slotRequirements: next.length > 0 ? next : undefined,
                            });
                          }}
                          className="ml-auto rounded p-1 text-rose-400 hover:bg-rose-500/15"
                          title="Remove slot filter"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="sm:col-span-2 lg:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Brief <span className="text-slate-500">(Succinct functional summary)</span>
              </label>
              <input
                type="text"
                value={talent.text}
                placeholder="Concise functional note (patches below auto-generate rank tooltips)..."
                onChange={(e) => onChange({ ...talent, text: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Lore <span className="text-slate-500">(Optional — flavor)</span>
              </label>
              <input
                type="text"
                value={talent.lore ?? ''}
                placeholder="Optional immersion / flavor quote..."
                onChange={(e) => onChange({ ...talent, lore: e.target.value || undefined })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs italic text-slate-300 placeholder:not-italic"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={onSave}
            className="flex items-center gap-1.5 self-start rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 shadow hover:bg-amber-400"
          >
            <Save className="h-4 w-4" />
            Save
          </button>
        </div>

        {/* Live Rank Preview + Net Balance Delta */}
        <div className="mt-4 space-y-3 border-t border-slate-800 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold text-violet-300">Live Rank Preview:</span>
              {previewRanks.map((r) => {
                const effRarity = getEffectiveRarityAtRank(talent.tier, r);
                const meta = TALENT_RARITY_META[effRarity];
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setPreviewRank(r)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                      clampedRank === r
                        ? 'border-violet-400 bg-violet-500 text-white shadow'
                        : `${meta.badgeClass} opacity-80 hover:opacity-100`
                    }`}
                  >
                    R{r} · {talent.isInfinity ? `+${r} ${meta.label}` : `${meta.label} · ${getTalentRankCost(talent, r)}pt`}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-violet-500/30 bg-violet-950/20 px-3.5 py-2.5 text-xs text-violet-100">
            <RichEntityText text={describeTalent(talent, db, clampedRank)} db={db} />
          </div>

          <BalanceMeter
            title={`Net Power Delta (Rank ${clampedRank}${hero ? ` on ${hero.name}` : ''})`}
            report={balanceDelta}
          />
        </div>
      </div>

      {/* Add Patch Toolbar */}
      <div className="rounded-2xl border border-violet-500/30 bg-slate-900/80 p-4">
        <div className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-violet-300">
          <Sparkles className="h-4 w-4" />
          Add Kit Modification Patch (use <code className="rounded bg-slate-950 px-1">rank</code> in expressions!)
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['modifyHeroStat', '+ Hero Stat'],
              ['modifyHeroForce', '+ Force Affinity'],
              ['modifyHeroItemSlots', '+ Gear Slots'],
              ['modifyEffect', '+ Edit Effect'],
              ['addEffect', '+ Add Effect'],
              ['removeEffect', '+ Remove Effect'],
              ['modifyAction', '+ Edit Action'],
              ['addAction', '+ Add Action'],
              ['removeAction', '+ Remove Action'],
              ['modifyDecisions', '+ Edit Decisions'],
              ['addTrigger', '+ Add Trigger'],
              ['modifyHeroIdentity', '+ Hero Identity (Evolution)'],
              ['scaleSlotEffects', '+ Scale Slot (Agnostic)'],
              ['echoSlotActions', '+ Echo / Cast Twice'],
              ['periodicTraitRetrigger', '+ Retrigger Trait'],
              ['modifySlotFlags', '+ Slot Extra Action / No Repeat'],
            ] as Array<[TalentPatch['kind'], string]>
          ).map(([kind, label]) => (
            <button
              key={kind}
              type="button"
              onClick={() => addPatch(kind)}
              className="flex items-center gap-1 rounded-lg border border-violet-500/35 bg-violet-500/15 px-2.5 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/25"
            >
              <Plus className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Patch Cards */}
      {talent.patches.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-700 p-8 text-center text-xs text-slate-400">
          No patches yet. Add Hero Stat, Effect, Action, Decision, or Trigger modifications above.
        </div>
      ) : (
        <div className="space-y-4">
          {talent.patches.map((patch, idx) => (
            <div
              key={patch.id}
              className="space-y-3 rounded-2xl border border-slate-700 bg-slate-900/85 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-violet-500/20 px-2 py-0.5 text-[11px] font-bold text-violet-300">
                    Patch #{idx + 1} · {patch.kind}
                  </span>
                  <span className="text-xs text-emerald-300">
                    <RichEntityText text={describeTalentPatch(patch, db, clampedRank)} db={db} />
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <label className="flex items-center gap-1 text-[10px] text-slate-400">
                    Min R
                    <select
                      value={patch.minRank ?? ''}
                      onChange={(e) =>
                        updatePatch(idx, {
                          ...patch,
                          minRank: e.target.value ? Number(e.target.value) : undefined,
                        })
                      }
                      className="rounded border border-slate-700 bg-slate-950 px-1 py-0.5 text-[10px] text-white"
                    >
                      <option value="">Any</option>
                      {previewRanks.map((r) => (
                        <option key={r} value={r}>
                          R{r}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-1 text-[10px] text-slate-400">
                    Max R
                    <select
                      value={patch.maxRank ?? ''}
                      onChange={(e) =>
                        updatePatch(idx, {
                          ...patch,
                          maxRank: e.target.value ? Number(e.target.value) : undefined,
                        })
                      }
                      className="rounded border border-slate-700 bg-slate-950 px-1 py-0.5 text-[10px] text-white"
                    >
                      <option value="">Any</option>
                      {previewRanks.map((r) => (
                        <option key={r} value={r}>
                          R{r}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => removePatch(idx)}
                    className="rounded p-1 text-rose-400 hover:bg-rose-500/15"
                    title="Remove patch"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {patch.kind === 'modifyHeroStat' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">Hero Stat</label>
                    <select
                      value={patch.stat}
                      onChange={(e) =>
                        updatePatch(idx, { ...patch, stat: e.target.value as StatusKey })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                    >
                      {STATUS_KEYS.map((s) => (
                        <option key={s.key} value={s.key}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">
                      Amount Formula (uses <code className="text-violet-300">rank</code>)
                    </label>
                    <input
                      type="text"
                      value={patch.amountExpr}
                      onChange={(e) =>
                        updatePatch(idx, { ...patch, amountExpr: e.target.value })
                      }
                      placeholder="10 * rank"
                      className="w-full rounded-lg border border-violet-500/40 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
                    />
                  </div>
                </div>
              )}

              {patch.kind === 'modifyHeroItemSlots' && (
                <div className="max-w-sm">
                  <label className="mb-1 block text-[11px] text-slate-400">
                    Gear Slot Delta Formula (uses <code className="text-violet-300">rank</code>, clamped 0–8)
                  </label>
                  <input
                    type="text"
                    value={patch.amountExpr}
                    onChange={(e) =>
                      updatePatch(idx, { ...patch, amountExpr: e.target.value })
                    }
                    placeholder="1"
                    className="w-full rounded-lg border border-violet-500/40 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
                  />
                </div>
              )}

              {patch.kind === 'modifyHeroForce' && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">Force (or Group / Critical)</label>
                    <select
                      value={patch.force}
                      onChange={(e) =>
                        updatePatch(idx, { ...patch, force: e.target.value as Force })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                    >
                      {ALL_FORCES.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">Modifier Type</label>
                    <select
                      value={patch.statType}
                      onChange={(e) =>
                        updatePatch(idx, {
                          ...patch,
                          statType: e.target.value as 'Power' | 'Bonus' | 'Resistance' | 'Vulnerability',
                        })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="Power">Power</option>
                      <option value="Bonus">Potential</option>
                      <option value="Resistance">Resistance</option>
                      <option value="Vulnerability">Vulnerability</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">
                      Amount Formula (uses <code className="text-violet-300">rank</code>)
                    </label>
                    <input
                      type="text"
                      value={patch.amountExpr}
                      onChange={(e) =>
                        updatePatch(idx, { ...patch, amountExpr: e.target.value })
                      }
                      placeholder="10 * rank"
                      className="w-full rounded-lg border border-violet-500/40 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
                    />
                  </div>
                </div>
              )}

              {patch.kind === 'periodicTraitRetrigger' && (
                <div className="max-w-xs">
                  <label className="mb-1 block text-[11px] text-slate-400">
                    Re-trigger Trait Every N World Turns
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={patch.everyNTurns}
                    onChange={(e) =>
                      updatePatch(idx, {
                        ...patch,
                        everyNTurns: Math.max(1, Number(e.target.value) || 3),
                      })
                    }
                    className="w-full rounded-lg border border-violet-500/40 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
                  />
                </div>
              )}

              {patch.kind === 'modifySlotFlags' && (
                <div className="flex flex-wrap items-end gap-4">
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">Target Slot</label>
                    <select
                      value={patch.targetSlot}
                      onChange={(e) =>
                        updatePatch(idx, {
                          ...patch,
                          targetSlot: e.target.value as TalentSkillSlot,
                        })
                      }
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                    >
                      {(Object.keys(TALENT_SLOT_LABELS) as TalentSkillSlot[]).map((slotKey) => (
                        <option key={slotKey} value={slotKey}>
                          {TALENT_SLOT_LABELS[slotKey]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <label className="flex items-center gap-1.5 pb-1.5 text-xs text-slate-200">
                    <input
                      type="checkbox"
                      checked={Boolean(patch.grantExtraAction)}
                      onChange={(e) =>
                        updatePatch(idx, {
                          ...patch,
                          grantExtraAction: e.target.checked,
                        })
                      }
                      className="rounded border-slate-600 bg-slate-950 text-amber-400"
                    />
                    Grant Extra Action (restore Momentum to 1000)
                  </label>
                  <label className="flex items-center gap-1.5 pb-1.5 text-xs text-slate-200">
                    <input
                      type="checkbox"
                      checked={Boolean(patch.forbidConsecutiveUse)}
                      onChange={(e) =>
                        updatePatch(idx, {
                          ...patch,
                          forbidConsecutiveUse: e.target.checked,
                        })
                      }
                      className="rounded border-slate-600 bg-slate-950 text-rose-400"
                    />
                    Cannot Be Used Twice in a Row
                  </label>
                </div>
              )}

              {(patch.kind === 'modifyAction' ||
                patch.kind === 'addAction' ||
                patch.kind === 'removeAction') && (
                <div className="space-y-3">
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">Owner Scope</label>
                      <select
                        value={patch.targetType}
                        onChange={(e) =>
                          updatePatch(idx, {
                            ...patch,
                            targetType: e.target.value as 'skill' | 'trait',
                          })
                        }
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                      >
                        <option value="skill">Hero Skill</option>
                        <option value="trait">Hero Trait</option>
                      </select>
                    </div>
                    {patch.targetType === 'skill' && (
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">Target Skill</label>
                        <SearchableSelect
                          value={patch.targetSkillId ?? ''}
                          onChange={(val) => {
                            const nextActs = getActionsForScope('skill', val);
                            if (patch.kind === 'addAction') {
                              updatePatch(idx, { ...patch, targetSkillId: val });
                            } else {
                              updatePatch(idx, {
                                ...patch,
                                targetSkillId: val,
                                targetActionId: nextActs[0]?.id ?? '',
                              });
                            }
                          }}
                          options={skillSelectOptions}
                          searchPlaceholder="Search skills..."
                        />
                      </div>
                    )}
                    {patch.kind !== 'addAction' && (
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">Target Action</label>
                        <select
                          value={patch.targetActionId}
                          onChange={(e) =>
                            updatePatch(idx, { ...patch, targetActionId: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                        >
                          {getActionsForScope(patch.targetType, patch.targetSkillId).map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {patch.kind === 'modifyAction' && (
                    <div className="grid gap-2.5 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">
                          Cast Time Delta (e.g. -50 * rank)
                        </label>
                        <input
                          type="text"
                          value={patch.castTimeDeltaExpr ?? patch.priorityDeltaExpr ?? ''}
                          onChange={(e) =>
                            updatePatch(idx, {
                              ...patch,
                              castTimeDeltaExpr: e.target.value || undefined,
                              priorityDeltaExpr: undefined,
                            })
                          }
                          placeholder="e.g. -50 * rank"
                          className="w-full rounded-lg border border-violet-500/40 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">Override Target</label>
                        <select
                          value={patch.targetOverride ?? ''}
                          onChange={(e) =>
                            updatePatch(idx, {
                              ...patch,
                              targetOverride: (e.target.value || undefined) as TargetResolver | undefined,
                            })
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="">(Keep original)</option>
                          {TARGET_RESOLVERS.map((tr) => (
                            <option key={tr.value} value={tr.value}>
                              {tr.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">Override Class</label>
                        <select
                          value={patch.actionClass ?? ''}
                          onChange={(e) =>
                            updatePatch(idx, {
                              ...patch,
                              actionClass: (e.target.value || undefined) as ActionClass | undefined,
                              actionType: undefined as ActionType | undefined,
                              actionStyle: undefined as ActionStyle | undefined,
                            })
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="">(Keep original)</option>
                          <option value="Attack">Attack</option>
                          <option value="Technique">Technique</option>
                          <option value="Ability">Ability</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {patch.kind === 'addAction' && (
                    <ActionCardEditor
                      action={patch.action}
                      db={db}
                      onChange={(nextAction) => updatePatch(idx, { ...patch, action: nextAction })}
                      onPickIcon={() =>
                        onPickIcon(patch.action.icon, (icon) =>
                          updatePatch(idx, { ...patch, action: { ...patch.action, icon } })
                        )
                      }
                      onCreateLinkedEntity={onCreateLinkedEntity}
                    />
                  )}
                </div>
              )}

              {(patch.kind === 'modifyEffect' ||
                patch.kind === 'addEffect' ||
                patch.kind === 'removeEffect') && (
                <div className="space-y-3">
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">Target Scope</label>
                      <select
                        value={patch.targetType}
                        onChange={(e) => {
                          const nextType = e.target.value as 'skill' | 'trait' | 'element';
                          const nextSkillId = nextType === 'skill' ? defaultSkillId : undefined;
                          const nextElId = nextType === 'element' ? defaultElement?.id : undefined;
                          if (patch.kind === 'addEffect') {
                            updatePatch(idx, {
                              ...patch,
                              targetType: nextType,
                              targetSkillId: nextSkillId,
                              targetElementId: nextElId,
                            });
                          } else {
                            const fxs = getEffectsForScope(
                              nextType,
                              nextSkillId,
                              nextElId,
                              patch.targetActionId
                            );
                            updatePatch(idx, {
                              ...patch,
                              targetType: nextType,
                              targetSkillId: nextSkillId,
                              targetElementId: nextElId,
                              targetEffectId: fxs[0]?.id ?? '',
                            });
                          }
                        }}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                      >
                        <option value="skill">Skill Action</option>
                        <option value="trait">Hero Trait</option>
                        <option value="element">Element (Buff/Barrier/Item/Field)</option>
                      </select>
                    </div>

                    {patch.targetType === 'skill' && (
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">Skill</label>
                        <SearchableSelect
                          value={patch.targetSkillId ?? ''}
                          onChange={(val) => {
                            const acts = getActionsForScope('skill', val);
                            const nextActId = acts[0]?.id;
                            const fxs = acts[0]?.effects ?? [];
                            if (patch.kind === 'addEffect') {
                              updatePatch(idx, {
                                ...patch,
                                targetSkillId: val,
                                targetActionId: nextActId,
                              });
                            } else {
                              updatePatch(idx, {
                                ...patch,
                                targetSkillId: val,
                                targetActionId: nextActId,
                                targetEffectId: fxs[0]?.id ?? '',
                              });
                            }
                          }}
                          options={skillSelectOptions}
                          searchPlaceholder="Search skills..."
                        />
                      </div>
                    )}

                    {patch.targetType === 'element' && (
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">Element</label>
                        <SearchableSelect
                          value={patch.targetElementId ?? ''}
                          onChange={(val) => {
                            const fxs = getEffectsForScope('element', undefined, val);
                            if (patch.kind === 'addEffect') {
                              updatePatch(idx, { ...patch, targetElementId: val });
                            } else {
                              updatePatch(idx, {
                                ...patch,
                                targetElementId: val,
                                targetEffectId: fxs[0]?.id ?? '',
                              });
                            }
                          }}
                          options={elementSelectOptions}
                          searchPlaceholder="Search elements..."
                        />
                      </div>
                    )}

                    {patch.targetType !== 'element' && (
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">Action</label>
                        <select
                          value={patch.targetActionId ?? ''}
                          onChange={(e) => {
                            const fxs = getEffectsForScope(
                              patch.targetType,
                              patch.targetSkillId,
                              patch.targetElementId,
                              e.target.value
                            );
                            if (patch.kind === 'addEffect') {
                              updatePatch(idx, { ...patch, targetActionId: e.target.value });
                            } else {
                              updatePatch(idx, {
                                ...patch,
                                targetActionId: e.target.value,
                                targetEffectId: fxs[0]?.id ?? '',
                              });
                            }
                          }}
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                        >
                          {getActionsForScope(patch.targetType, patch.targetSkillId).map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {patch.kind !== 'addEffect' && (
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">Effect</label>
                        <select
                          value={patch.targetEffectId}
                          onChange={(e) =>
                            updatePatch(idx, { ...patch, targetEffectId: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                        >
                          {getEffectsForScope(
                            patch.targetType,
                            patch.targetSkillId,
                            patch.targetElementId,
                            patch.targetActionId
                          ).map((fx, fi) => (
                            <option key={fx.id} value={fx.id}>
                              #{fi + 1} {fx.type} ({fx.intensity})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {patch.kind === 'modifyEffect' && (
                    <div className="space-y-2.5">
                      <div className="grid gap-2.5 sm:grid-cols-4">
                        <div>
                          <label className="mb-1 block text-[11px] text-slate-400">
                            Intensity Delta (e.g. 5 * rank)
                          </label>
                          <input
                            type="text"
                            value={patch.intensityDeltaExpr ?? ''}
                            onChange={(e) =>
                              updatePatch(idx, {
                                ...patch,
                                intensityDeltaExpr: e.target.value || undefined,
                              })
                            }
                            placeholder="5 * rank"
                            className="w-full rounded-lg border border-violet-500/40 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] text-slate-400">
                            Duration Delta (turns)
                          </label>
                          <input
                            type="text"
                            value={patch.durationDeltaExpr ?? ''}
                            onChange={(e) =>
                              updatePatch(idx, {
                                ...patch,
                                durationDeltaExpr: e.target.value || undefined,
                              })
                            }
                            placeholder="e.g. rank"
                            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] text-slate-400">Override Force</label>
                          <select
                            value={patch.force ?? ''}
                            onChange={(e) =>
                              updatePatch(idx, {
                                ...patch,
                                force: (e.target.value || undefined) as Force | undefined,
                              })
                            }
                            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                          >
                            <option value="">(Keep original)</option>
                            {ALL_FORCES.map((f) => (
                              <option key={f} value={f}>
                                {f}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] text-slate-400">
                            Override Selector
                          </label>
                          <select
                            value={patch.elementSelector ?? ''}
                            onChange={(e) =>
                              updatePatch(idx, {
                                ...patch,
                                elementSelector: (e.target.value || undefined) as
                                  | DynamicElementSelector
                                  | undefined,
                              })
                            }
                            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                          >
                            <option value="">(Keep original)</option>
                            <option value="StoredInCasterByDecision">Stored in Caster (by Decision #)</option>
                            <option value="StoredInTargetByDecision">Stored in Target (by Decision #)</option>
                            <option value="RandomOnDatabase">Random from Database</option>
                          </select>
                        </div>
                      </div>

                      {patch.intensityFormula ? (
                        <div className="space-y-1">
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                updatePatch(idx, { ...patch, intensityFormula: undefined })
                              }
                              className="text-[11px] text-slate-400 hover:text-white"
                            >
                              Clear Intensity Formula Override
                            </button>
                          </div>
                          <ValueFormulaEditor
                            value={patch.intensityFormula}
                            db={db}
                            label="Replace Effect Intensity Formula"
                            onChange={(f) => updatePatch(idx, { ...patch, intensityFormula: f })}
                          />
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            updatePatch(idx, {
                              ...patch,
                              intensityFormula: { mode: 'expr', expression: '10 * rank' },
                            })
                          }
                          className="rounded-lg border border-fuchsia-500/35 bg-fuchsia-500/10 px-2.5 py-1 text-[11px] font-semibold text-fuchsia-300 hover:bg-fuchsia-500/20"
                        >
                          + Override Effect Intensity Formula
                        </button>
                      )}
                    </div>
                  )}

                  {patch.kind === 'addEffect' && (
                    <EffectBlockEditor
                      effect={patch.effect}
                      index={0}
                      total={1}
                      db={db}
                      contextMode={patch.targetType === 'element' ? 'element' : 'action'}
                      onChange={(nextFx) => updatePatch(idx, { ...patch, effect: nextFx })}
                      onCreateLinkedEntity={onCreateLinkedEntity}
                    />
                  )}
                </div>
              )}

              {patch.kind === 'modifyDecisions' && (
                <div className="space-y-3">
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">Target Skill</label>
                      <SearchableSelect
                        value={patch.targetSkillId}
                        onChange={(val) =>
                          updatePatch(idx, { ...patch, targetSkillId: val })
                        }
                        options={skillSelectOptions}
                        searchPlaceholder="Search skills..."
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">Decision Edit</label>
                      <select
                        value={patch.operation}
                        onChange={(e) => {
                          const op = e.target.value as 'setConfig' | 'addOption' | 'removeOption';
                          if (op === 'setConfig') {
                            updatePatch(idx, {
                              ...patch,
                              operation: op,
                              decisionConfig: patch.decisionConfig ?? {
                                mode: 'stored',
                                prompt: 'Choose Sequenced Trait',
                                storageElementId: db.buffs[0]?.id ?? '',
                                storageOwner: 'Caster',
                              },
                            });
                          } else if (op === 'addOption') {
                            updatePatch(idx, {
                              ...patch,
                              operation: op,
                              option: patch.option ?? { value: 0, label: 'Bonus Option' },
                            });
                          } else {
                            updatePatch(idx, { ...patch, operation: op, removeValue: 1 });
                          }
                        }}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                      >
                        <option value="addOption">Add Named Choice Option</option>
                        <option value="removeOption">Remove Named Choice Option</option>
                        <option value="setConfig">Replace Decision Mode / Config</option>
                      </select>
                    </div>
                  </div>

                  {patch.operation === 'addOption' && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={patch.option?.label ?? ''}
                        onChange={(e) =>
                          updatePatch(idx, {
                            ...patch,
                            option: { ...(patch.option ?? { value: 0, label: '' }), label: e.target.value },
                          })
                        }
                        placeholder="Choice Label"
                        className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                      />
                      <input
                        type="text"
                        value={patch.option?.description ?? ''}
                        onChange={(e) =>
                          updatePatch(idx, {
                            ...patch,
                            option: {
                              ...(patch.option ?? { value: 0, label: 'Choice' }),
                              description: e.target.value,
                            },
                          })
                        }
                        placeholder="Description"
                        className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-300"
                      />
                    </div>
                  )}

                  {patch.operation === 'removeOption' && (
                    <input
                      type="number"
                      min={1}
                      value={patch.removeValue ?? 1}
                      onChange={(e) =>
                        updatePatch(idx, { ...patch, removeValue: Number(e.target.value) || 1 })
                      }
                      placeholder="Option # to remove"
                      className="w-40 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                    />
                  )}

                  {patch.operation === 'setConfig' && (
                    <div className="grid gap-2.5 sm:grid-cols-3">
                      <select
                        value={patch.decisionConfig?.mode ?? 'stored'}
                        onChange={(e) =>
                          updatePatch(idx, {
                            ...patch,
                            decisionConfig: {
                              ...(patch.decisionConfig ?? {}),
                              mode: e.target.value as SkillDecisionConfig['mode'],
                            },
                          })
                        }
                        className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                      >
                        <option value="none">None</option>
                        <option value="choices">Named Choices</option>
                        <option value="number">Numeric Slider</option>
                        <option value="stored">Stored Picker</option>
                      </select>
                      <input
                        type="text"
                        value={patch.decisionConfig?.prompt ?? ''}
                        onChange={(e) =>
                          updatePatch(idx, {
                            ...patch,
                            decisionConfig: {
                              ...(patch.decisionConfig ?? { mode: 'stored' }),
                              prompt: e.target.value,
                            },
                          })
                        }
                        placeholder="Prompt"
                        className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                      />
                      {patch.decisionConfig?.mode === 'stored' && (
                        <SearchableSelect
                          value={patch.decisionConfig?.storageElementId ?? ''}
                          onChange={(val) =>
                            updatePatch(idx, {
                              ...patch,
                              decisionConfig: {
                                ...(patch.decisionConfig ?? { mode: 'stored' }),
                                storageElementId: val,
                              },
                            })
                          }
                          options={[
                            { value: '', label: '-- Any Element --' },
                            ...elementSelectOptions,
                          ]}
                          searchPlaceholder="Search storage element..."
                        />
                      )}
                      {patch.decisionConfig?.mode === 'number' && (
                        <input
                          type="text"
                          value={patch.decisionConfig?.maxExpr ?? 'rank * 2'}
                          onChange={(e) =>
                            updatePatch(idx, {
                              ...patch,
                              decisionConfig: {
                                ...(patch.decisionConfig ?? { mode: 'number' }),
                                maxExpr: e.target.value,
                              },
                            })
                          }
                          placeholder="Max Expr (e.g. rank * 2)"
                          className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
                        />
                      )}
                    </div>
                  )}
                </div>
              )}

              {patch.kind === 'modifyHeroIdentity' && (
                <div className="space-y-3">
                  <p className="text-[11px] text-slate-400">
                    Use <code className="rounded bg-slate-950 px-1">Min R</code> /{' '}
                    <code className="rounded bg-slate-950 px-1">Max R</code> above to evolve a hero at specific ranks (e.g., R1 Ivysaur, R2 Venusaur). Leave blank to keep existing hero fields.
                  </p>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                    <div className="flex flex-col items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          onPickIcon(patch.icon || talent.icon, (icon) =>
                            updatePatch(idx, { ...patch, icon })
                          )
                        }
                        className="h-14 w-14 overflow-hidden rounded-xl border border-slate-700 bg-slate-950 hover:border-violet-400"
                        title="Pick evolved hero portrait"
                      >
                        {patch.icon ? (
                          <img
                            src={resolveAssetUrl(patch.icon)}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center text-[10px] text-slate-500">
                            No Icon
                          </span>
                        )}
                      </button>
                      {patch.icon && (
                        <button
                          type="button"
                          onClick={() => updatePatch(idx, { ...patch, icon: undefined })}
                          className="text-[10px] text-rose-400 hover:underline"
                        >
                          Clear Icon
                        </button>
                      )}
                    </div>

                    <div className="grid flex-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">
                          New Hero Name
                        </label>
                        <input
                          type="text"
                          value={patch.name ?? ''}
                          placeholder="e.g. Ivysaur"
                          onChange={(e) =>
                            updatePatch(idx, {
                              ...patch,
                              name: e.target.value || undefined,
                            })
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">
                          New Hero Title
                        </label>
                        <input
                          type="text"
                          value={patch.title ?? ''}
                          placeholder="e.g. Seed Pokemon"
                          onChange={(e) =>
                            updatePatch(idx, {
                              ...patch,
                              title: e.target.value || undefined,
                            })
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[11px] text-slate-400">
                          Grant Hero Tags (comma-separated, e.g. Ivysaur, Grass)
                        </label>
                        <input
                          type="text"
                          value={(patch.addTags ?? []).join(', ')}
                          onChange={(e) => {
                            const tags = e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean);
                            updatePatch(idx, {
                              ...patch,
                              addTags: tags.length > 0 ? tags : undefined,
                            });
                          }}
                          placeholder="Ivysaur, Evolved..."
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {patch.kind === 'addTrigger' && (
                <div className="space-y-3">
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">Attach To</label>
                      <select
                        value={patch.targetType}
                        onChange={(e) =>
                          updatePatch(idx, {
                            ...patch,
                            targetType: e.target.value as 'trait' | 'element',
                            targetElementId:
                              e.target.value === 'element'
                                ? patch.targetElementId ?? defaultElement?.id
                                : undefined,
                          })
                        }
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                      >
                        <option value="trait">Hero Trait</option>
                        <option value="element">Element (Buff / Barrier / Item / Field)</option>
                      </select>
                    </div>
                    {patch.targetType === 'element' && (
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">Target Element</label>
                        <SearchableSelect
                          value={patch.targetElementId ?? ''}
                          onChange={(val) =>
                            updatePatch(idx, { ...patch, targetElementId: val })
                          }
                          options={elementSelectOptions}
                          searchPlaceholder="Search elements..."
                        />
                      </div>
                    )}
                  </div>

                  <TriggerRuleEditor
                    triggers={[patch.trigger]}
                    db={db}
                    onChange={(nextList) => {
                      if (nextList.length === 0) removePatch(idx);
                      else updatePatch(idx, { ...patch, trigger: nextList[0] });
                    }}
                    onCreateLinkedEntity={onCreateLinkedEntity}
                  />
                </div>
              )}

              {patch.kind === 'scaleSlotEffects' && (
                <div className="space-y-3">
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">Target Slot</label>
                      <select
                        value={patch.targetSlot}
                        onChange={(e) =>
                          updatePatch(idx, {
                            ...patch,
                            targetSlot: e.target.value as TalentSkillSlot,
                          })
                        }
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                      >
                        {(Object.keys(TALENT_SLOT_LABELS) as TalentSkillSlot[]).map((slotKey) => (
                          <option key={slotKey} value={slotKey}>
                            {TALENT_SLOT_LABELS[slotKey]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">Effect Filter</label>
                      <select
                        value={patch.effectFilter ?? 'all'}
                        onChange={(e) =>
                          updatePatch(idx, {
                            ...patch,
                            effectFilter: e.target.value as TalentEffectFilter,
                          })
                        }
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                      >
                        {(Object.keys(TALENT_EFFECT_FILTER_LABELS) as TalentEffectFilter[]).map(
                          (fKey) => (
                            <option key={fKey} value={fKey}>
                              {TALENT_EFFECT_FILTER_LABELS[fKey]}
                            </option>
                          )
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">
                        Intensity Multiplier (e.g. 1 + 0.5 * rank)
                      </label>
                      <input
                        type="text"
                        value={patch.intensityMultiplierExpr ?? ''}
                        onChange={(e) =>
                          updatePatch(idx, {
                            ...patch,
                            intensityMultiplierExpr: e.target.value || undefined,
                          })
                        }
                        placeholder="1 + 0.25 * rank"
                        className="w-full rounded-lg border border-violet-500/40 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">
                        Duration Multiplier (e.g. 2 or 1 + 0.5 * rank)
                      </label>
                      <input
                        type="text"
                        value={patch.durationMultiplierExpr ?? ''}
                        onChange={(e) =>
                          updatePatch(idx, {
                            ...patch,
                            durationMultiplierExpr: e.target.value || undefined,
                          })
                        }
                        placeholder="e.g. 2"
                        className="w-full rounded-lg border border-cyan-500/40 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">
                        Cast Time Delta (e.g. -50 * rank)
                      </label>
                      <input
                        type="text"
                        value={patch.castTimeDeltaExpr ?? patch.priorityDeltaExpr ?? ''}
                        onChange={(e) =>
                          updatePatch(idx, {
                            ...patch,
                            castTimeDeltaExpr: e.target.value || undefined,
                            priorityDeltaExpr: undefined,
                          })
                        }
                        placeholder="optional"
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">
                        Intensity Delta (e.g. 5 * rank)
                      </label>
                      <input
                        type="text"
                        value={patch.intensityDeltaExpr ?? ''}
                        onChange={(e) =>
                          updatePatch(idx, {
                            ...patch,
                            intensityDeltaExpr: e.target.value || undefined,
                          })
                        }
                        placeholder="optional"
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">
                        Cast Speed Bonus % (e.g. 20 * rank)
                      </label>
                      <input
                        type="text"
                        value={patch.castSpeedBonusPctExpr ?? ''}
                        onChange={(e) =>
                          updatePatch(idx, {
                            ...patch,
                            castSpeedBonusPctExpr: e.target.value || undefined,
                          })
                        }
                        placeholder="optional"
                        className="w-full rounded-lg border border-cyan-500/40 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {patch.kind === 'echoSlotActions' && (
                <div className="space-y-3">
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">Target Slot</label>
                      <select
                        value={patch.targetSlot}
                        onChange={(e) =>
                          updatePatch(idx, {
                            ...patch,
                            targetSlot: e.target.value as TalentSkillSlot,
                          })
                        }
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                      >
                        {(Object.keys(TALENT_SLOT_LABELS) as TalentSkillSlot[]).map((slotKey) => (
                          <option key={slotKey} value={slotKey}>
                            {TALENT_SLOT_LABELS[slotKey]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">
                        Extra Casts (e.g. 1 or rank)
                      </label>
                      <input
                        type="text"
                        value={patch.extraCastsExpr}
                        onChange={(e) =>
                          updatePatch(idx, {
                            ...patch,
                            extraCastsExpr: e.target.value || '1',
                          })
                        }
                        placeholder="1"
                        className="w-full rounded-lg border border-violet-500/40 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">
                        Echo Intensity Mult (e.g. 0.5 * rank)
                      </label>
                      <input
                        type="text"
                        value={patch.intensityMultiplierExpr ?? ''}
                        onChange={(e) =>
                          updatePatch(idx, {
                            ...patch,
                            intensityMultiplierExpr: e.target.value || undefined,
                          })
                        }
                        placeholder="1 (full power)"
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">
                        Action Class Filter
                      </label>
                      <select
                        value={patch.actionClassFilter ?? ''}
                        onChange={(e) =>
                          updatePatch(idx, {
                            ...patch,
                            actionClassFilter: (e.target.value || undefined) as
                              | ActionClass
                              | undefined,
                          })
                        }
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                      >
                        <option value="">Any Class</option>
                        <option value="Attack">Attack Only</option>
                        <option value="Technique">Technique Only</option>
                        <option value="Ability">Ability Only</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
