import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Database,
  Link2,
  Pencil,
  Search,
  Sparkles,
  Star,
  Swords,
  Zap,
} from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';
import {
  evaluateElementBalance,
  evaluateHeroBalance,
  evaluateMinionBalance,
  evaluateSkillBalance,
  evaluateTraitBalance,
} from '../../engine/balance';
import {
  describeAction,
  describeEffect,
  describeElement,
  describeTriggerRule,
  generateHeroOverview,
} from '../../engine/describe';
import {
  COLLECTION_META,
  ENTITY_COLLECTION_ORDER,
  collectBacklinks,
  collectEntityReferences,
  getEntitySubtitle,
  getMinionInnateBuffIds,
  resolveEntity,
} from '../../engine/entityLinks';
import { SKILL_SLOT_META } from '../../engine/taxonomy';
import {
  getEffectiveDecisionConfig,
  resolveActionIcon,
  resolveDecisionOptionIcon,
} from '../../engine/decisions';
import {
  applyHeroProgressionBase,
  getProgressionPathToNode,
  getStarUpgradeRarity,
} from '../../engine/progression';
import {
  TALENT_RARITY_META,
  TALENT_SLOT_LABELS,
  compileHeroPreview,
  describeTalent,
  describeTalentPatch,
  evaluateTalentBalanceDelta,
  formatTalentMaxRank,
  getEffectiveRarityAtRank,
  getTalentHeroIds,
  getTalentInitialCost,
  getTalentMaxRank,
  getTalentPreviewRanks,
  getTalentRankCost,
  isTalentUniversal,
  getEligibleTalentsForHero,
} from '../../engine/talents';
import {
  ITEM_SLOT_TYPE_META,
  getHeroMaxItemSlots,
  getItemSlotCost,
  isItemEquippable,
} from '../../engine/items';
import type {
  ActionDefinition,
  ElementDef,
  EntityCollection,
  EntityRef,
  FMThingBase,
  HeroDef,
  MinionDef,
  SkillDef,
  TalentDef,
  TraitDef,
  TriggerRule,
} from '../../types/game';
import { resolveAssetUrl } from '../../utils/assets';
import { EntityLink } from '../common/EntityLink';
import { RichEntityText } from '../common/RichEntityText';
import { SkillMechanicsView } from '../common/SkillMechanicsView';
import { BalanceMeter } from '../creator/BalanceMeter';

interface DatabaseViewerProps {
  initialRef?: EntityRef | null;
  onEditInForge?: (ref: EntityRef) => void;
  onTestHeroInArena?: (heroId: string) => void;
}

export function DatabaseViewer({
  initialRef,
  onEditInForge,
  onTestHeroInArena,
}: DatabaseViewerProps) {
  const { db } = useDatabase();

  const defaultRef: EntityRef = useMemo(() => {
    if (initialRef && resolveEntity(db, initialRef)) return initialRef;
    return { collection: 'heroes', id: db.heroes[0]?.id ?? '' };
  }, [initialRef, db]);

  const [activeCollection, setActiveCollection] = useState<EntityCollection>(
    defaultRef.collection
  );
  const [selectedRef, setSelectedRef] = useState<EntityRef>(defaultRef);
  const [history, setHistory] = useState<EntityRef[]>([]);
  const [search, setSearch] = useState('');
  const [searchAllCollections, setSearchAllCollections] = useState(false);
  const [talentPreviewRank, setTalentPreviewRank] = useState(1);
  const [activeHeroPanel, setActiveHeroPanel] = useState<'none' | 'talents' | 'overview' | 'lore'>('none');
  const [activeKitSlot, setActiveKitSlot] = useState<'TRAIT' | 'Q' | 'W' | 'E' | 'R'>('TRAIT');
  const [showAllHeroSkills, setShowAllHeroSkills] = useState(false);
  const [showEntityLore, setShowEntityLore] = useState(false);
  const [previewProgressionNodeId, setPreviewProgressionNodeId] = useState<string | null>(null);

  useEffect(() => {
    setActiveHeroPanel('none');
    setActiveKitSlot('TRAIT');
    setShowAllHeroSkills(false);
    setShowEntityLore(false);
    setPreviewProgressionNodeId(null);
  }, [selectedRef.collection, selectedRef.id]);

  useEffect(() => {
    if (initialRef && resolveEntity(db, initialRef)) {
      setActiveCollection(initialRef.collection);
      setSelectedRef(initialRef);
      setHistory([]);
    }
  }, [initialRef, db]);

  const navigateTo = (nextRef: EntityRef) => {
    if (!resolveEntity(db, nextRef)) return;
    if (
      nextRef.collection === selectedRef.collection &&
      nextRef.id === selectedRef.id
    ) {
      return;
    }
    setHistory((prev) => [...prev.slice(-19), selectedRef]);
    setActiveCollection(nextRef.collection);
    setSelectedRef(nextRef);
  };

  const handleBack = () => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const target = prev[prev.length - 1];
      setActiveCollection(target.collection);
      setSelectedRef(target);
      return prev.slice(0, -1);
    });
  };

  const listItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const colsToScan =
      searchAllCollections && q.length > 0
        ? ENTITY_COLLECTION_ORDER
        : [activeCollection];

    const entries: Array<{ ref: EntityRef; entity: FMThingBase }> = [];
    for (const col of colsToScan) {
      for (const item of (db[col] ?? []) as FMThingBase[]) {
        if (q) {
          const hay = `${item.name} ${item.title ?? ''} ${item.text ?? ''} ${item.id}`.toLowerCase();
          if (!hay.includes(q)) continue;
        }
        entries.push({ ref: { collection: col, id: item.id }, entity: item });
      }
    }
    return entries;
  }, [db, activeCollection, search, searchAllCollections]);

  const selectedEntity = useMemo(
    () => resolveEntity(db, selectedRef),
    [db, selectedRef]
  );

  const selectedMeta = COLLECTION_META[selectedRef.collection];

  const balanceReport = useMemo(() => {
    if (!selectedEntity) return null;
    switch (selectedRef.collection) {
      case 'heroes':
        return evaluateHeroBalance(selectedEntity as HeroDef, db);
      case 'skills':
        return evaluateSkillBalance(selectedEntity as SkillDef, db);
      case 'traits':
        return evaluateTraitBalance(selectedEntity as TraitDef, db);
      case 'buffs':
      case 'barriers':
      case 'items':
      case 'fields':
        return evaluateElementBalance(selectedEntity as ElementDef, db);
      case 'minions':
        return evaluateMinionBalance(selectedEntity as MinionDef, db);
      case 'talents': {
        const tal = selectedEntity as TalentDef;
        const r = Math.max(1, Math.min(tal.maxRank || 1, talentPreviewRank));
        return evaluateTalentBalanceDelta(tal, r, db);
      }
      default:
        return null;
    }
  }, [selectedEntity, selectedRef, db, talentPreviewRank]);

  const outgoingRefs = useMemo(() => {
    if (!selectedEntity) return [];
    return collectEntityReferences(selectedEntity, selectedRef.collection, db);
  }, [selectedEntity, selectedRef, db]);

  const backlinks = useMemo(() => {
    if (!selectedEntity) return [];
    return collectBacklinks(selectedRef, db);
  }, [selectedEntity, selectedRef, db]);

  const renderActionDetail = (action: ActionDefinition, idx: number, ownerRef: EntityRef) => {
    const summary = describeAction(action, db);
    return (
      <div
        key={action.id || idx}
        className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <img
              src={resolveAssetUrl(
                ownerRef.collection === 'skills' || ownerRef.collection === 'traits'
                  ? resolveActionIcon(action, resolveEntity(db, ownerRef) as SkillDef | TraitDef | undefined)
                  : action.icon
              )}
              alt=""
              loading="lazy"
              decoding="async"
              className="h-6 w-6 rounded border border-slate-700 object-cover"
            />
            <span className="text-sm font-bold text-white">{action.name || `Action ${idx + 1}`}</span>
            {action.decisionBound !== 0 && (
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                {action.decisionBound > 0
                  ? `Choice #${action.decisionBound}`
                  : `Choice > ${-action.decisionBound}`}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5 text-[10px] text-slate-400">
            <span className="rounded bg-slate-900 px-2 py-0.5 border border-slate-800">
              {action.actionClass} · {action.actionType} · {action.actionStyle}
            </span>
            <span className="rounded bg-slate-900 px-2 py-0.5 border border-slate-800">
              SPD {action.priority}
            </span>
          </div>
        </div>

        <div className="mt-2 text-xs leading-relaxed text-indigo-100">
          <RichEntityText
            text={summary}
            db={db}
            excludeRef={ownerRef}
            preferredRefs={outgoingRefs}
            onNavigate={navigateTo}
          />
        </div>

        {action.effects.length > 0 && (
          <div className="mt-2.5 space-y-1.5 border-t border-slate-800/80 pt-2">
            {action.effects.map((eff, eIdx) => {
              const effSummary = describeEffect(eff, db);
              const linkedElRefs = eff.entityId
                ? outgoingRefs.filter((r) => r.id === eff.entityId)
                : [];
              return (
                <div
                  key={eff.id || eIdx}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-900/70 px-2.5 py-1.5 text-xs text-slate-200"
                >
                  <div className="min-w-0 flex-1">
                    <RichEntityText
                      text={effSummary}
                      db={db}
                      excludeRef={ownerRef}
                      preferredRefs={outgoingRefs}
                      onNavigate={navigateTo}
                    />
                  </div>
                  {linkedElRefs.map((er) => (
                    <EntityLink
                      key={`${er.collection}:${er.id}`}
                      entityRef={er}
                      db={db}
                      variant="pill"
                      onNavigate={navigateTo}
                    />
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderTriggersList = (triggers: TriggerRule[], ownerRef: EntityRef) => {
    if (!triggers || triggers.length === 0) return null;
    return (
      <div className="space-y-2">
        <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-purple-300">
          <Zap className="h-3.5 w-3.5" />
          Event Triggers ({triggers.length})
        </h4>
        <div className="space-y-2">
          {triggers.map((rule, idx) => (
            <div
              key={rule.id || idx}
              className="rounded-xl border border-purple-500/25 bg-purple-950/15 p-3 text-xs leading-relaxed text-purple-100"
            >
              {rule.label && (
                <div className="mb-1 text-[11px] font-bold text-purple-300">{rule.label}</div>
              )}
              <RichEntityText
                text={describeTriggerRule(rule, db)}
                db={db}
                excludeRef={ownerRef}
                preferredRefs={outgoingRefs}
                onNavigate={navigateTo}
              />
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold text-white">
            <Database className="h-6 w-6 text-amber-400" />
            Database Viewer
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Browse Heroes, Skills, Traits, and Elements. Hover any highlighted element for a quick
            detail card, or click it to inspect its full record and backlinks.
          </p>
        </div>

        {/* Search bar + cross-search toggle */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64 sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${searchAllCollections ? 'all entries' : COLLECTION_META[activeCollection].label.toLowerCase()}...`}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>
          <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs text-slate-300 hover:border-slate-700">
            <input
              type="checkbox"
              checked={searchAllCollections}
              onChange={(e) => setSearchAllCollections(e.target.checked)}
              className="rounded border-slate-600 bg-slate-800 text-amber-400 focus:ring-0"
            />
            <span>Search all types</span>
          </label>
        </div>
      </div>

      {/* Collection Tabs */}
      <div className="mb-5 flex flex-wrap gap-2">
        {ENTITY_COLLECTION_ORDER.map((col) => {
          const meta = COLLECTION_META[col];
          const count = (db[col] as FMThingBase[]).length;
          const isActive = activeCollection === col;
          return (
            <button
              key={col}
              type="button"
              onClick={() => {
                setActiveCollection(col);
                const first = (db[col] as FMThingBase[])[0];
                if (first && selectedRef.collection !== col) {
                  setSelectedRef({ collection: col, id: first.id });
                }
              }}
              className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                isActive
                  ? `border-amber-400 bg-amber-500/15 text-amber-200 shadow-sm`
                  : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              <span>{meta.label}</span>
              <span className="rounded-md bg-slate-950/70 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Master-Detail Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left List */}
        <div className="lg:col-span-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-3">
            <div className="mb-2 flex items-center justify-between px-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <span>
                {searchAllCollections && search.trim()
                  ? 'Matching Entries'
                  : COLLECTION_META[activeCollection].label}
              </span>
              <span>{listItems.length}</span>
            </div>

            <div className="max-h-[68vh] space-y-1.5 overflow-y-auto pr-1">
              {listItems.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
                  No matching entries found.
                </div>
              ) : (
                listItems.map(({ ref, entity }) => {
                  const isSelected =
                    selectedRef.collection === ref.collection && selectedRef.id === ref.id;
                  const meta = COLLECTION_META[ref.collection];
                  return (
                    <button
                      key={`${ref.collection}:${ref.id}`}
                      type="button"
                      onClick={() => navigateTo(ref)}
                      className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition ${
                        isSelected
                          ? 'border-amber-400 bg-amber-500/10 shadow'
                          : 'border-slate-800/80 bg-slate-950/60 hover:border-slate-700 hover:bg-slate-900'
                      }`}
                    >
                      <img
                        src={resolveAssetUrl(entity.icon)}
                        alt={entity.name}
                        loading="lazy"
                        decoding="async"
                        className="h-10 w-10 shrink-0 rounded-lg border border-slate-700 object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-white">
                            {entity.name}
                          </span>
                          {searchAllCollections && search.trim() && (
                            <span
                              className={`shrink-0 rounded border px-1.5 py-0.2 text-[9px] font-bold uppercase ${meta.badgeClass}`}
                            >
                              {meta.singular}
                            </span>
                          )}
                        </div>
                        <div className="truncate text-[11px] text-slate-400">
                          {getEntitySubtitle(entity, ref.collection, db)}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Detail Panel */}
        <div className="lg:col-span-8">
          {!selectedEntity ? (
            <div className="flex h-64 items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 text-sm text-slate-500">
              Select an entry from the list to inspect its full details and element links.
            </div>
          ) : (
            <div className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
              {/* Navigation Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  {history.length > 0 && (
                    <button
                      type="button"
                      onClick={handleBack}
                      className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 font-semibold text-slate-200 hover:border-slate-500 hover:text-white"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Back
                    </button>
                  )}
                  <span
                    className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${selectedMeta.badgeClass}`}
                  >
                    {selectedMeta.singular}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">{selectedEntity.id}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {selectedRef.collection === 'heroes' && onTestHeroInArena && (
                    <button
                      type="button"
                      onClick={() => onTestHeroInArena(selectedEntity.id)}
                      className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-500"
                    >
                      <Swords className="h-3.5 w-3.5" />
                      Test in Arena
                    </button>
                  )}
                  {onEditInForge && (
                    <button
                      type="button"
                      onClick={() => onEditInForge(selectedRef)}
                      className="flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit in Forge
                    </button>
                  )}
                </div>
              </div>

              {/* Hero / Entity Identity */}
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <img
                  src={resolveAssetUrl(selectedEntity.icon)}
                  alt={selectedEntity.name}
                  className="h-24 w-24 shrink-0 rounded-2xl border border-slate-700 object-cover shadow-lg"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-2xl font-extrabold text-white">{selectedEntity.name}</h2>
                      {selectedEntity.title && (
                        <p className="text-sm font-medium text-slate-400">{selectedEntity.title}</p>
                      )}
                    </div>

                    {/* Discreet top-right icon actions (Talents / Overview & Balance / Lore) */}
                    <div className="flex shrink-0 items-center gap-1.5">
                      {selectedRef.collection === 'heroes' && (() => {
                        const heroObj = selectedEntity as HeroDef;
                        const heroTalentsCount = getEligibleTalentsForHero(heroObj.id, db).length;
                        return (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setActiveHeroPanel((p) => (p === 'talents' ? 'none' : 'talents'))
                              }
                              title={`Available Talents (${heroTalentsCount})`}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                                activeHeroPanel === 'talents'
                                  ? 'border-violet-400 bg-violet-500/20 text-violet-200'
                                  : 'border-slate-700 bg-slate-950/70 text-slate-300 hover:border-violet-400/60 hover:text-violet-200'
                              }`}
                            >
                              <Sparkles className="h-3.5 w-3.5 text-violet-300" />
                              <span>{heroTalentsCount}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setActiveHeroPanel((p) => (p === 'overview' ? 'none' : 'overview'))
                              }
                              title="Programmatic Overview & Balance Breakdown"
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                                activeHeroPanel === 'overview'
                                  ? 'border-indigo-400 bg-indigo-500/20 text-indigo-200'
                                  : 'border-slate-700 bg-slate-950/70 text-slate-300 hover:border-indigo-400/60 hover:text-indigo-200'
                              }`}
                            >
                              <BarChart3 className="h-3.5 w-3.5 text-indigo-300" />
                              {balanceReport && (
                                <span
                                  className={
                                    balanceReport.score > 15
                                      ? 'text-rose-300'
                                      : balanceReport.score < -15
                                      ? 'text-sky-300'
                                      : 'text-emerald-300'
                                  }
                                >
                                  {balanceReport.score > 0 ? `+${balanceReport.score}` : balanceReport.score}
                                </span>
                              )}
                            </button>
                          </>
                        );
                      })()}

                      {selectedEntity.lore?.trim() && (
                        <button
                          type="button"
                          onClick={() => {
                            if (selectedRef.collection === 'heroes') {
                              setActiveHeroPanel((p) => (p === 'lore' ? 'none' : 'lore'));
                            } else {
                              setShowEntityLore((v) => !v);
                            }
                          }}
                          title="Read Lore"
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                            (selectedRef.collection === 'heroes'
                              ? activeHeroPanel === 'lore'
                              : showEntityLore)
                              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                              : 'border-slate-700 bg-slate-950/70 text-slate-300 hover:border-amber-400/60 hover:text-amber-200'
                          }`}
                        >
                          <BookOpen className="h-3.5 w-3.5 text-amber-300" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Type-specific stats pills */}
                  {selectedRef.collection === 'heroes' && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-300">
                        HP {(selectedEntity as HeroDef).stats.currentLife}/
                        {(selectedEntity as HeroDef).stats.maximumLife}
                      </span>
                      <span className="rounded-lg bg-sky-500/15 px-2.5 py-1 font-semibold text-sky-300">
                        Speed {(selectedEntity as HeroDef).stats.speed}
                      </span>
                      {(selectedEntity as HeroDef).universeId && (
                        <EntityLink
                          entityRef={{
                            collection: 'universes',
                            id: (selectedEntity as HeroDef).universeId,
                          }}
                          db={db}
                          variant="pill"
                          onNavigate={navigateTo}
                        />
                      )}
                    </div>
                  )}

                  {selectedRef.collection === 'minions' && (
                    <div className="mt-2.5 flex flex-wrap gap-2 text-xs">
                      <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-300">
                        HP {(selectedEntity as MinionDef).stats.currentLife}/
                        {(selectedEntity as MinionDef).stats.maximumLife}
                      </span>
                      <span className="rounded-lg bg-sky-500/15 px-2.5 py-1 font-semibold text-sky-300">
                        Speed {(selectedEntity as MinionDef).stats.speed}
                      </span>
                    </div>
                  )}

                  {(selectedRef.collection === 'buffs' ||
                    selectedRef.collection === 'barriers' ||
                    selectedRef.collection === 'items' ||
                    selectedRef.collection === 'fields') && (
                    <div className="mt-2.5 flex flex-wrap gap-2 text-xs">
                      <span className="rounded-lg bg-slate-800 px-2.5 py-1 font-semibold text-slate-200">
                        {(selectedEntity as ElementDef).permanent
                          ? 'Permanent'
                          : `${(selectedEntity as ElementDef).duration} Turn(s)`}
                      </span>
                      <span className="rounded-lg bg-slate-800 px-2.5 py-1 text-slate-300">
                        {(selectedEntity as ElementDef).stackable ? 'Stackable' : 'Non-stacking'}
                      </span>
                      {(selectedEntity as ElementDef).unique && (
                        <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 font-semibold text-amber-300">
                          Unique
                        </span>
                      )}
                    </div>
                  )}

                  {selectedRef.collection === 'skills' && (() => {
                    const decCfg = getEffectiveDecisionConfig(selectedEntity as SkillDef);
                    if (decCfg.mode === 'none') return null;
                    if (decCfg.mode === 'choices') {
                      const opts = decCfg.options ?? [];
                      return (
                        <div className="mt-2.5 flex flex-wrap gap-2 text-xs">
                          <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 font-semibold text-amber-300">
                            {opts.length} Player Decisions
                          </span>
                          {opts.map((opt) => (
                            <span
                              key={opt.value}
                              title={opt.description || opt.label}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-slate-300"
                            >
                              <img
                                src={resolveAssetUrl(resolveDecisionOptionIcon(opt, selectedEntity as SkillDef))}
                                alt={opt.label}
                                className="h-4 w-4 rounded object-cover"
                              />
                              <span>
                                #{opt.value}: {opt.label}
                              </span>
                            </span>
                          ))}
                        </div>
                      );
                    }
                    if (decCfg.mode === 'number') {
                      return (
                        <div className="mt-2.5 flex flex-wrap gap-2 text-xs">
                          <span className="rounded-lg bg-indigo-500/15 px-2.5 py-1 font-semibold text-indigo-300">
                            Numeric Decision ({decCfg.minExpr ?? '1'}..{decCfg.maxExpr ?? '5'})
                          </span>
                        </div>
                      );
                    }
                    const containerName = decCfg.storageElementId
                      ? [...db.buffs, ...db.barriers, ...db.items, ...db.fields].find(
                          (x) => x.id === decCfg.storageElementId
                        )?.name ?? decCfg.storageElementId
                      : 'Any Stored Element';
                    return (
                      <div className="mt-2.5 flex flex-wrap gap-2 text-xs">
                        <span className="rounded-lg bg-fuchsia-500/15 px-2.5 py-1 font-semibold text-fuchsia-300">
                          Stored Picker ({containerName})
                        </span>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Non-Hero Balance Meter (Heroes show Balance inside the top-right Overview panel) */}
              {balanceReport && selectedRef.collection !== 'heroes' && (
                <BalanceMeter title={`${selectedMeta.singular} Balance`} report={balanceReport} />
              )}

              {/* Non-Hero Lore Panel (when toggled from top-right BookOpen icon) */}
              {selectedRef.collection !== 'heroes' &&
                showEntityLore &&
                selectedEntity.lore?.trim() && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-950/15 p-4">
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                      <BookOpen className="h-3.5 w-3.5" />
                      Lore
                    </div>
                    <p className="whitespace-pre-line text-sm italic leading-relaxed text-amber-50/90">
                      {selectedEntity.lore}
                    </p>
                  </div>
                )}

              {/* Hero Expandable Panels from top-right discreet icon buttons */}
              {selectedRef.collection === 'heroes' && activeHeroPanel === 'talents' && (() => {
                const heroTalents = getEligibleTalentsForHero(selectedEntity.id, db);
                return (
                  <div className="rounded-xl border border-violet-500/35 bg-violet-950/20 p-4">
                    <div className="mb-2.5 flex items-center justify-between">
                      <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-violet-300">
                        <Sparkles className="h-3.5 w-3.5" />
                        Available Talents ({heroTalents.length})
                      </h4>
                    </div>
                    {heroTalents.length === 0 ? (
                      <p className="text-xs text-slate-400">No talents are currently bound to this hero.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {heroTalents.map((t) => (
                          <EntityLink
                            key={t.id}
                            entityRef={{ collection: 'talents', id: t.id }}
                            db={db}
                            variant="pill"
                            label={`${t.name} (${t.isInfinity ? '∞ Infinity' : `${TALENT_RARITY_META[t.tier ?? 'common'].label} · R${formatTalentMaxRank(t)}`})`}
                            onNavigate={navigateTo}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {selectedRef.collection === 'heroes' && activeHeroPanel === 'overview' && (() => {
                const overview = generateHeroOverview(selectedEntity as HeroDef, db);
                return (
                  <div className="space-y-4 rounded-xl border border-indigo-500/35 bg-indigo-950/20 p-4">
                    <div>
                      <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-300">
                        <BarChart3 className="h-3.5 w-3.5" />
                        Overview
                      </h4>
                      <p className="text-sm leading-relaxed text-indigo-100">{overview.summary}</p>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-lg border border-emerald-500/25 bg-emerald-950/20 p-3">
                        <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                          Strengths
                        </div>
                        <ul className="space-y-1 text-xs text-emerald-100/90">
                          {overview.strengths.map((s, i) => (
                            <li key={i}>• {s}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="rounded-lg border border-rose-500/25 bg-rose-950/20 p-3">
                        <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-300">
                          Weaknesses
                        </div>
                        <ul className="space-y-1 text-xs text-rose-100/90">
                          {overview.weaknesses.map((w, i) => (
                            <li key={i}>• {w}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                    {balanceReport && (
                      <BalanceMeter title="Hero Balance Breakdown" report={balanceReport} />
                    )}
                  </div>
                );
              })()}

              {selectedRef.collection === 'heroes' && activeHeroPanel === 'lore' && selectedEntity.lore?.trim() && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-950/15 p-4">
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                    <BookOpen className="h-3.5 w-3.5" />
                    Lore
                  </div>
                  <p className="whitespace-pre-line text-sm italic leading-relaxed text-amber-50/90">
                    {selectedEntity.lore}
                  </p>
                </div>
              )}

              {/* Hero / Universe Brief */}
              {selectedEntity.text &&
                (selectedRef.collection === 'heroes' ||
                  selectedRef.collection === 'universes') && (
                  <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                    <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Brief
                    </div>
                    <div className="text-sm leading-relaxed text-slate-200">
                      <RichEntityText
                        text={selectedEntity.text}
                        db={db}
                        excludeRef={selectedRef}
                        preferredRefs={outgoingRefs}
                        onNavigate={navigateTo}
                      />
                    </div>
                  </div>
                )}

              {/* Hero Progression Tree / Star Preview (0★ - 5★) */}
              {selectedRef.collection === 'heroes' && (() => {
                const hero = selectedEntity as HeroDef;
                const nodes = [...(hero.progression ?? [])].sort((a, b) => a.star - b.star);
                if (nodes.length === 0) return null;

                const previewPath = previewProgressionNodeId
                  ? getProgressionPathToNode(hero, previewProgressionNodeId)
                  : null;
                const previewRes = previewPath
                  ? applyHeroProgressionBase(hero, previewPath.stars, previewPath.selectedNodeIds)
                  : null;
                const compiledPreview = previewRes
                  ? compileHeroPreview(previewRes.hero, previewRes.attachedTalents, db).compiledHero
                  : null;
                const previewNode = previewProgressionNodeId
                  ? nodes.find((n) => n.id === previewProgressionNodeId)
                  : undefined;

                return (
                  <div className="space-y-3 rounded-xl border border-amber-500/35 bg-amber-950/15 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        Progression &amp; Evolutions (0★ – 5★)
                      </h4>
                      <span className="text-[11px] text-slate-400">
                        Click a stage to preview evolved form &amp; attached talents
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPreviewProgressionNodeId(null)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                          previewProgressionNodeId === null
                            ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                            : 'border-slate-700 bg-slate-950/70 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        0★ Base ({hero.name})
                      </button>
                      {nodes.map((node) => {
                        const rarMeta = TALENT_RARITY_META[getStarUpgradeRarity(node.star)];
                        const parent = node.parentNodeId
                          ? nodes.find((n) => n.id === node.parentNodeId)
                          : undefined;
                        const active = previewProgressionNodeId === node.id;
                        return (
                          <button
                            key={node.id}
                            type="button"
                            onClick={() => setPreviewProgressionNodeId(node.id)}
                            title={parent ? `Branches from ${parent.star}★ ${parent.name || parent.id}` : undefined}
                            className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                              active
                                ? 'border-amber-400 bg-amber-500/30 text-white'
                                : `${rarMeta.badgeClass} opacity-85 hover:opacity-100`
                            }`}
                          >
                            {node.star}★ {node.name || node.choiceLabel || `Stage`}
                            {node.choiceLabel && node.name ? ` (${node.choiceLabel})` : ''}
                          </button>
                        );
                      })}
                    </div>

                    {previewRes && compiledPreview && previewNode && (
                      <div className="flex flex-col gap-3 rounded-xl border border-amber-500/30 bg-slate-950/80 p-3 sm:flex-row sm:items-center">
                        <img
                          src={resolveAssetUrl(compiledPreview.icon)}
                          alt={compiledPreview.name}
                          className="h-16 w-16 shrink-0 rounded-xl border border-amber-500/50 object-cover"
                        />
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-black text-white">
                              {compiledPreview.name}
                            </span>
                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                              {previewPath!.stars}★ · {TALENT_RARITY_META[getStarUpgradeRarity(previewPath!.stars)].label}
                            </span>
                            {previewNode.choiceLabel && (
                              <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200">
                                {previewNode.choiceLabel}
                              </span>
                            )}
                            {previewNode.replacePreviousTalents && (
                              <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-rose-200">
                                Replaces prior talents
                              </span>
                            )}
                          </div>
                          {compiledPreview.title && (
                            <div className="text-xs text-slate-400">{compiledPreview.title}</div>
                          )}
                          <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
                            <span className="text-emerald-300">
                              HP {compiledPreview.stats.maximumLife}
                            </span>
                            <span className="text-sky-300">
                              SPD {compiledPreview.stats.speed}
                            </span>
                            <span className="text-purple-300">
                              Gear {getHeroMaxItemSlots(compiledPreview)}
                            </span>
                            {previewRes.resolved.addedTags.map((tg) => (
                              <span
                                key={`add_${tg}`}
                                className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] text-cyan-200"
                              >
                                +{tg}
                              </span>
                            ))}
                            {previewRes.resolved.removedTags.map((tg) => (
                              <span
                                key={`rem_${tg}`}
                                className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] text-rose-200"
                              >
                                -{tg}
                              </span>
                            ))}
                          </div>
                          {previewRes.resolved.attachedTalentIds.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-violet-300">
                                Active Stage Talents:
                              </span>
                              {previewRes.resolved.attachedTalentIds.map((tid, tidIdx) => (
                                <EntityLink
                                  key={`${tid}_${tidIdx}`}
                                  entityRef={{ collection: 'talents', id: tid }}
                                  db={db}
                                  variant="pill"
                                  onNavigate={navigateTo}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* COMPACT HERO KIT ICON BAR + SINGLE-CARD PREVIEW */}
              {selectedRef.collection === 'heroes' && (() => {
                const hero = selectedEntity as HeroDef;
                const kitSlots: Array<{
                  key: 'TRAIT' | 'Q' | 'W' | 'E' | 'R';
                  slotName: string;
                  ref: EntityRef;
                }> = [
                  {
                    key: 'TRAIT',
                    slotName: 'Trait',
                    ref: { collection: 'traits', id: hero.traitId },
                  },
                  {
                    key: 'Q',
                    slotName: SKILL_SLOT_META.Q.name,
                    ref: { collection: 'skills', id: hero.qSkillId },
                  },
                  {
                    key: 'W',
                    slotName: SKILL_SLOT_META.W.name,
                    ref: { collection: 'skills', id: hero.wSkillId },
                  },
                  {
                    key: 'E',
                    slotName: SKILL_SLOT_META.E.name,
                    ref: { collection: 'skills', id: hero.eSkillId },
                  },
                  {
                    key: 'R',
                    slotName: SKILL_SLOT_META.R.name,
                    ref: { collection: 'skills', id: hero.rSkillId },
                  },
                ];

                const visibleSlots = showAllHeroSkills
                  ? kitSlots
                  : kitSlots.filter((s) => s.key === activeKitSlot);

                return (
                  <div className="space-y-3">
                    {/* Bigger full-bleed icon squares with top (slot name) & bottom (skill name) extrusions */}
                    <div className="grid grid-cols-5 gap-3 pt-1">
                      {kitSlots.map((slot) => {
                        const ability = resolveEntity(db, slot.ref) as
                          | SkillDef
                          | TraitDef
                          | undefined;
                        const isSelected = !showAllHeroSkills && activeKitSlot === slot.key;
                        const isTrait = slot.key === 'TRAIT';
                        const borderClass = isSelected
                          ? isTrait
                            ? 'border-teal-400'
                            : 'border-amber-400'
                          : 'border-slate-700 group-hover:border-slate-500';
                        const tabBgClass = isSelected
                          ? isTrait
                            ? 'bg-teal-950/90 text-teal-200'
                            : 'bg-amber-950/90 text-amber-200'
                          : 'bg-slate-900 text-slate-300 group-hover:text-white';
                        return (
                          <button
                            key={slot.key}
                            type="button"
                            onMouseEnter={() => {
                              if (!showAllHeroSkills) setActiveKitSlot(slot.key);
                            }}
                            onClick={() => {
                              setShowAllHeroSkills(false);
                              setActiveKitSlot(slot.key);
                            }}
                            className="group flex flex-col items-center text-center focus:outline-none"
                          >
                            {/* Top extrusion: Trait / Basic / Signature / Auxiliary / Alternative */}
                            <span
                              className={`relative z-10 -mb-px max-w-[92%] truncate rounded-t-lg border border-b-0 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider transition ${borderClass} ${tabBgClass}`}
                            >
                              {slot.slotName}
                            </span>

                            {/* Square: ONLY the icon */}
                            <div
                              className={`relative aspect-square w-full overflow-hidden rounded-xl border-2 bg-slate-950 transition ${borderClass} ${
                                isSelected
                                  ? isTrait
                                    ? 'shadow-[0_0_18px_rgba(45,212,191,0.22)]'
                                    : 'shadow-[0_0_18px_rgba(245,158,11,0.22)]'
                                  : ''
                              }`}
                            >
                              <img
                                src={resolveAssetUrl(ability?.icon)}
                                alt={ability?.name ?? slot.slotName}
                                className="h-full w-full object-cover"
                              />
                            </div>

                            {/* Bottom extrusion: Skill / Trait name */}
                            <span
                              className={`relative z-10 -mt-px max-w-[92%] truncate rounded-b-lg border border-t-0 px-2 py-1 text-[11px] font-semibold transition ${borderClass} ${tabBgClass}`}
                            >
                              {ability?.name ?? slot.slotName}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setShowAllHeroSkills((v) => !v)}
                        className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1 text-[11px] font-medium text-slate-400 transition hover:border-slate-600 hover:text-slate-200"
                      >
                        {showAllHeroSkills ? 'Show selected only' : 'Show all'}
                      </button>
                    </div>

                    {/* Rendered skill card(s): 1 at a time by default, or all when toggled */}
                    <div className="space-y-3">
                      {visibleSlots.map((slot) => {
                        const ability = resolveEntity(db, slot.ref) as
                          | SkillDef
                          | TraitDef
                          | undefined;
                        if (!ability) return null;
                        const refs = collectEntityReferences(ability, slot.ref.collection, db);
                        return (
                          <div
                            key={slot.key}
                            className="rounded-xl border border-slate-800 bg-slate-950/70 p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-3">
                                <img
                                  src={resolveAssetUrl(ability.icon)}
                                  alt={ability.name}
                                  className="h-11 w-11 rounded-lg border border-slate-700 object-cover"
                                />
                                <div>
                                  <span
                                    className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                                      slot.key === 'TRAIT'
                                        ? 'bg-teal-500/20 text-teal-300'
                                        : 'bg-amber-500/20 text-amber-300'
                                    }`}
                                  >
                                    {slot.slotName}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => navigateTo(slot.ref)}
                                    className="mt-0.5 text-left text-base font-bold text-white hover:text-amber-300 hover:underline"
                                  >
                                    {ability.name}
                                  </button>
                                </div>
                              </div>

                              <EntityLink
                                entityRef={slot.ref}
                                db={db}
                                variant="pill"
                                label="Inspect Full Skill"
                                showCollectionBadge={false}
                                onNavigate={navigateTo}
                              />
                            </div>

                            {ability.text && (
                              <div className="mt-2.5 border-l-2 border-slate-700/70 pl-2.5 text-xs leading-relaxed text-slate-300">
                                <RichEntityText
                                  text={ability.text}
                                  db={db}
                                  excludeRef={slot.ref}
                                  preferredRefs={refs}
                                  onNavigate={navigateTo}
                                />
                              </div>
                            )}

                            <div className="mt-2.5">
                              <SkillMechanicsView
                                item={ability}
                                collection={slot.ref.collection as 'skills' | 'traits'}
                                db={db}
                                onNavigate={navigateTo}
                                compact
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Discreet Flavor Text for Talent / Skill / Trait / Element / Minion */}
              {selectedEntity.text &&
                selectedRef.collection !== 'heroes' &&
                selectedRef.collection !== 'universes' && (
                  <div className="border-l-2 border-slate-700/80 pl-3 text-xs italic leading-relaxed text-slate-400">
                    <RichEntityText
                      text={selectedEntity.text}
                      db={db}
                      excludeRef={selectedRef}
                      preferredRefs={outgoingRefs}
                      onNavigate={navigateTo}
                    />
                  </div>
                )}

              {/* TALENT MECHANICS */}
              {selectedRef.collection === 'talents' && (() => {
                const tal = selectedEntity as TalentDef;
                const maxR = getTalentMaxRank(tal);
                const maxRLabel = formatTalentMaxRank(tal);
                const previewRanks = getTalentPreviewRanks(tal);
                const r = Math.max(1, Math.min(maxR, talentPreviewRank));
                const effRarity = getEffectiveRarityAtRank(tal.tier, r);
                const effMeta = TALENT_RARITY_META[effRarity];
                const baseMeta = TALENT_RARITY_META[tal.tier ?? 'common'];
                const heroIds = getTalentHeroIds(tal);
                const univ = isTalentUniversal(tal);
                const boundHeroEntities = heroIds
                  .map((id) => db.heroes.find((h) => h.id === id))
                  .filter((h): h is HeroDef => Boolean(h));
                const poolHeroEntities = db.heroes.filter(
                  (h) => (h.talentIds ?? []).includes(tal.id) && !heroIds.includes(h.id)
                );
                const allBoundHeroes = [...boundHeroEntities, ...poolHeroEntities];
                const symmetricBlockedIds = Array.from(
                  new Set([
                    ...(tal.blockedTalentIds ?? []),
                    ...(db.talents ?? [])
                      .filter((other) => (other.blockedTalentIds ?? []).includes(tal.id))
                      .map((other) => other.id),
                  ])
                );

                return (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-violet-300">Rank:</span>
                        {previewRanks.map((rankNum) => {
                          const rankMeta =
                            TALENT_RARITY_META[getEffectiveRarityAtRank(tal.tier, rankNum)];
                          return (
                            <button
                              key={rankNum}
                              type="button"
                              onClick={() => setTalentPreviewRank(rankNum)}
                              className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                                r === rankNum
                                  ? 'border-violet-400 bg-violet-500 text-white'
                                  : `${rankMeta.badgeClass} opacity-80 hover:opacity-100`
                              }`}
                            >
                              R{rankNum} · {tal.isInfinity ? `+${rankNum} ${rankMeta.label}` : `${rankMeta.label} (${getTalentRankCost(tal, rankNum)}pt)`}
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${baseMeta.badgeClass}`}>
                          {tal.isInfinity
                            ? '∞ Infinity (Stacks Uncapped)'
                            : `Base: ${baseMeta.label} · Unlock ${getTalentInitialCost(tal.tier)}pt · Max R${maxRLabel}`}
                        </span>
                        {tal.progressionOnly && (
                          <span className="rounded-lg border border-amber-500/45 bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-200">
                            Progression-Only
                          </span>
                        )}
                        {univ ? (
                          <span className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-200">
                            Universal Talent
                          </span>
                        ) : (
                          <span className="rounded-lg border border-violet-500/40 bg-violet-500/15 px-2.5 py-1 text-xs font-semibold text-violet-200">
                            Scoped Talent
                          </span>
                        )}
                      </div>
                    </div>

                    {!univ && (allBoundHeroes.length > 0 || (tal.requiredTags?.length ?? 0) > 0) && (
                      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2">
                        {allBoundHeroes.length > 0 && (
                          <>
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                              Heroes:
                            </span>
                            {allBoundHeroes.map((h) => (
                              <EntityLink
                                key={h.id}
                                entityRef={{ collection: 'heroes', id: h.id }}
                                db={db}
                                variant="pill"
                                onNavigate={navigateTo}
                              />
                            ))}
                          </>
                        )}
                        {(tal.requiredTags?.length ?? 0) > 0 && (
                          <>
                            <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-400">
                              Tags:
                            </span>
                            {tal.requiredTags!.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-md border border-cyan-500/30 bg-cyan-500/15 px-2 py-0.5 text-[11px] font-semibold text-cyan-200"
                              >
                                {tag}
                              </span>
                            ))}
                          </>
                        )}
                      </div>
                    )}

                    {((tal.slotRequirements?.length ?? 0) > 0 ||
                      (tal.requiredTalents?.length ?? 0) > 0 ||
                      (tal.requiredMinStar ?? 0) > 0 ||
                      Boolean(tal.requiredProgressionNodeId) ||
                      symmetricBlockedIds.length > 0) && (
                      <div className="flex flex-wrap gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2">
                        {(tal.requiredMinStar ?? 0) > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                              Requires {tal.requiredMinStar}★+
                            </span>
                          </div>
                        )}
                        {tal.requiredProgressionNodeId && (() => {
                          const ownerHero = db.heroes.find((h) =>
                            (h.progression ?? []).some((n) => n.id === tal.requiredProgressionNodeId)
                          );
                          const node = ownerHero?.progression?.find(
                            (n) => n.id === tal.requiredProgressionNodeId
                          );
                          return (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                                Stage: {node ? `${node.star}★ ${node.name || node.choiceLabel || node.id}` : tal.requiredProgressionNodeId}
                              </span>
                            </div>
                          );
                        })()}
                        {(tal.slotRequirements?.length ?? 0) > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                              Slot Requirements:
                            </span>
                            {tal.slotRequirements!.map((sr, sIdx) => {
                              const bits = [TALENT_SLOT_LABELS[sr.slot] ?? sr.slot];
                              if (sr.requiresActionClass) bits.push(sr.requiresActionClass);
                              if (sr.requiresNonPermanentDuration) bits.push('Timed');
                              if (sr.requiresCastTime) bits.push('Cast Time');
                              if (sr.requiresDamage) bits.push('Damage');
                              if (sr.requiresHeal) bits.push('Heal');
                              return (
                                <span
                                  key={sIdx}
                                  className="rounded-md border border-cyan-500/35 bg-cyan-500/15 px-2 py-0.5 text-[11px] font-semibold text-cyan-200"
                                >
                                  {bits.join(' · ')}
                                </span>
                              );
                            })}
                          </div>
                        )}
                        {(tal.requiredTalents?.length ?? 0) > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                              Requires:
                            </span>
                            {tal.requiredTalents!.map((req) => (
                              <EntityLink
                                key={req.talentId}
                                entityRef={{ collection: 'talents', id: req.talentId }}
                                db={db}
                                variant="pill"
                                label={`${(db.talents ?? []).find((t) => t.id === req.talentId)?.name ?? req.talentId}${
                                  (req.minRank ?? 1) > 1 ? ` R${req.minRank}` : ''
                                }`}
                                onNavigate={navigateTo}
                              />
                            ))}
                          </div>
                        )}
                        {symmetricBlockedIds.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-300">
                              Exclusive With:
                            </span>
                            {symmetricBlockedIds.map((bId) => (
                              <EntityLink
                                key={bId}
                                entityRef={{ collection: 'talents', id: bId }}
                                db={db}
                                variant="pill"
                                onNavigate={navigateTo}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="rounded-xl border border-violet-500/30 bg-violet-950/25 p-4">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-violet-300">
                          Effect at Rank {r}
                        </h4>
                        <span className={`rounded border px-2 py-0.5 text-[10px] font-bold ${effMeta.badgeClass}`}>
                          {effMeta.label} Tier
                        </span>
                      </div>
                      <div className="text-sm text-slate-100">
                        <RichEntityText
                          text={describeTalent(tal, db, r)}
                          db={db}
                          excludeRef={selectedRef}
                          preferredRefs={outgoingRefs}
                          onNavigate={navigateTo}
                        />
                      </div>
                    </div>

                    {tal.patches.length > 0 && (
                      <div className="space-y-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          Patches ({tal.patches.length})
                        </h4>
                        {tal.patches.map((p, i) => {
                          const activeAtRank =
                            (p.minRank === undefined || r >= p.minRank) &&
                            (p.maxRank === undefined || r <= p.maxRank);
                          return (
                            <div
                              key={p.id || i}
                              className={`rounded-xl border px-3 py-2 text-xs ${
                                activeAtRank
                                  ? 'border-slate-800 bg-slate-950/70 text-slate-200'
                                  : 'border-slate-800/50 bg-slate-950/30 text-slate-500 opacity-65'
                              }`}
                            >
                              {(p.minRank !== undefined || p.maxRank !== undefined) && (
                                <span className="mr-2 rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-bold text-violet-300">
                                  R{p.minRank ?? 1}–{p.maxRank ?? maxR}
                                </span>
                              )}
                              <RichEntityText
                                text={describeTalentPatch(p, db, r)}
                                db={db}
                                excludeRef={selectedRef}
                                preferredRefs={outgoingRefs}
                                onNavigate={navigateTo}
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* SKILL / TRAIT MECHANICS */}
              {(selectedRef.collection === 'skills' || selectedRef.collection === 'traits') && (
                <div className="space-y-4">
                  <SkillMechanicsView
                    item={selectedEntity as SkillDef | TraitDef}
                    collection={selectedRef.collection}
                    db={db}
                    onNavigate={navigateTo}
                  />

                  {selectedRef.collection === 'traits' &&
                    renderTriggersList((selectedEntity as TraitDef).triggers ?? [], selectedRef)}
                </div>
              )}

              {/* ELEMENT MECHANICS */}
              {(selectedRef.collection === 'buffs' ||
                selectedRef.collection === 'barriers' ||
                selectedRef.collection === 'items' ||
                selectedRef.collection === 'fields') && (
                <div className="space-y-4">
                  {selectedRef.collection === 'items' && (() => {
                    const el = selectedEntity as ElementDef;
                    const ic = el.itemConfig ?? {};
                    const slotMeta = ITEM_SLOT_TYPE_META[ic.slotType ?? 'Any'];
                    const rarMeta = TALENT_RARITY_META[ic.rarity ?? 'common'];
                    return (
                      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-purple-500/30 bg-purple-950/20 px-3 py-2 text-xs">
                        <span className={`rounded border px-2 py-0.5 font-bold ${rarMeta.badgeClass}`}>
                          {rarMeta.label}
                        </span>
                        <span className={`rounded border px-2 py-0.5 font-semibold ${slotMeta.badgeClass}`}>
                          {slotMeta.label}
                        </span>
                        {isItemEquippable(el) ? (
                          <span className="rounded bg-slate-800 px-2 py-0.5 font-semibold text-slate-200">
                            Equippable ({getItemSlotCost(el)} slot{getItemSlotCost(el) > 1 ? 's' : ''})
                          </span>
                        ) : (
                          <span className="rounded bg-slate-800 px-2 py-0.5 font-semibold text-amber-200">
                            Conjured In-Battle Only
                          </span>
                        )}
                        <span className="rounded bg-slate-800 px-2 py-0.5 font-semibold text-purple-200">
                          {ic.usesPerBattle && ic.usesPerBattle > 0
                            ? `${ic.usesPerBattle === 1 ? 'Once' : `${ic.usesPerBattle}x`} / Battle · Recharges Next Fight`
                            : 'Unlimited Passive'}
                        </span>
                      </div>
                    );
                  })()}
                  <div className="rounded-xl border border-indigo-500/30 bg-indigo-950/25 p-4">
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-300">
                      <Sparkles className="h-3.5 w-3.5" />
                      Element Behavior Summary
                    </h4>
                    <div className="text-xs leading-relaxed text-indigo-100">
                      <RichEntityText
                        text={describeElement(selectedEntity as ElementDef, db)}
                        db={db}
                        excludeRef={selectedRef}
                        preferredRefs={outgoingRefs}
                        onNavigate={navigateTo}
                      />
                    </div>
                  </div>

                  {(selectedEntity as ElementDef).effects.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Static / Periodic Effects ({(selectedEntity as ElementDef).effects.length})
                      </h4>
                      <div className="space-y-1.5">
                        {(selectedEntity as ElementDef).effects.map((eff, i) => (
                          <div
                            key={eff.id || i}
                            className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs text-slate-200"
                          >
                            <RichEntityText
                              text={describeEffect(eff, db)}
                              db={db}
                              excludeRef={selectedRef}
                              preferredRefs={outgoingRefs}
                              onNavigate={navigateTo}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {renderTriggersList((selectedEntity as ElementDef).triggers, selectedRef)}
                </div>
              )}

              {/* MINION INNATE BUFFS & ACTION */}
              {selectedRef.collection === 'minions' && (() => {
                const minion = selectedEntity as MinionDef;
                const innateBuffIds = getMinionInnateBuffIds(minion);
                const innateBuffs = innateBuffIds
                  .map((id) => db.buffs.find((b) => b.id === id))
                  .filter((b): b is ElementDef => Boolean(b));
                return (
                  <div className="space-y-4">
                    {innateBuffs.length > 0 && (
                      <div className="space-y-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          Innate Passive Buffs ({innateBuffs.length})
                        </h4>
                        <div className="space-y-2">
                          {innateBuffs.map((buff) => (
                            <div
                              key={buff.id}
                              className="rounded-xl border border-emerald-500/30 bg-emerald-950/15 p-3"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <EntityLink
                                  entityRef={{ collection: 'buffs', id: buff.id }}
                                  db={db}
                                  variant="pill"
                                  onNavigate={navigateTo}
                                />
                                {buff.permanent && (
                                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                                    Permanent
                                  </span>
                                )}
                                {buff.sealed && (
                                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                    Sealed
                                  </span>
                                )}
                              </div>
                              <div className="mt-2 text-xs leading-relaxed text-slate-200">
                                <RichEntityText
                                  text={describeElement(buff, db)}
                                  db={db}
                                  excludeRef={{ collection: 'buffs', id: buff.id }}
                                  preferredRefs={outgoingRefs}
                                  onNavigate={navigateTo}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="space-y-2.5">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Minion Action
                      </h4>
                      {renderActionDetail(minion.action, 0, selectedRef)}
                    </div>
                  </div>
                );
              })()}

              {/* OUTGOING REFERENCES + INCOMING BACKLINKS */}
              <div className="grid grid-cols-1 gap-4 border-t border-slate-800 pt-4 md:grid-cols-2">
                <div>
                  <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                    <Link2 className="h-3.5 w-3.5" />
                    Referenced Entries ({outgoingRefs.length})
                  </h4>
                  {outgoingRefs.length === 0 ? (
                    <p className="text-xs text-slate-500">No outgoing references.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {outgoingRefs.map((ref) => (
                        <EntityLink
                          key={`${ref.collection}:${ref.id}`}
                          entityRef={ref}
                          db={db}
                          variant="pill"
                          onNavigate={navigateTo}
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                    <Link2 className="h-3.5 w-3.5 rotate-180" />
                    Used By ({backlinks.length})
                  </h4>
                  {backlinks.length === 0 ? (
                    <p className="text-xs text-slate-500">Not referenced by any other entry yet.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {backlinks.map((b) => (
                        <div
                          key={`${b.ref.collection}:${b.ref.id}`}
                          className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/60 p-1 pr-2"
                        >
                          <EntityLink
                            entityRef={b.ref}
                            db={db}
                            variant="pill"
                            onNavigate={navigateTo}
                          />
                          <span className="text-[10px] text-slate-400">({b.via})</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
