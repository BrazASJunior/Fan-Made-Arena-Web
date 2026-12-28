import { useState } from 'react';
import { Edit3, Package, Play, Plus, Save, Sparkles, Star, Trash2, Unlink, X } from 'lucide-react';
import { evaluateHeroBalance, evaluateSkillBalance, evaluateTraitBalance } from '../../engine/balance';
import { describeElement } from '../../engine/describe';
import { collectEntityReferences } from '../../engine/entityLinks';
import {
  ITEM_SLOT_TYPE_META,
  canEquipItem,
  getEquippedSlotUsage,
  getHeroMaxItemSlots,
  getItemSlotCost,
  isItemEquippable,
} from '../../engine/items';
import { buildStartingLifePresetsForMaxHp, getPresetsFromDb } from '../../engine/presets';
import { getStarUpgradeRarity } from '../../engine/progression';
import {
  formatTalentMaxRank,
  getTalentHeroIds,
  heroSatisfiesTalentRequirements,
  isTalentBoundToHero,
  isTalentUniversal,
  TALENT_RARITY_META,
} from '../../engine/talents';
import type {
  EntityCollection,
  EntityRef,
  GameDatabase,
  HeroDef,
  HeroProgressionNode,
  HeroProgressionStar,
  SkillDef,
  TraitDef,
} from '../../types/game';
import { resolveAssetUrl } from '../../utils/assets';
import { RichEntityText } from '../common/RichEntityText';
import { SearchableSelect } from '../common/SearchableSelect';
import { SkillMechanicsView } from '../common/SkillMechanicsView';
import { BalanceMeter } from './BalanceMeter';
import { BaseForcesEditor } from './BaseForcesEditor';
import { QuickNumberInput } from './QuickNumberInput';

interface HeroEditorProps {
  hero: HeroDef;
  db: GameDatabase;
  onChange: (next: HeroDef) => void;
  onSave: () => void;
  onPickIcon: (current: string, apply: (icon: string) => void) => void;
  onEditSubEntity: (collection: EntityCollection, id: string) => void;
  onCreateSubEntity: (
    collection: EntityCollection,
    slotKey: 'universeId' | 'traitId' | 'qSkillId' | 'wSkillId' | 'eSkillId' | 'rSkillId'
  ) => void;
  onTestHeroInArena: (heroId: string) => void;
  onOpenInDatabase?: (ref: EntityRef) => void;
  onCreateHeroTalent?: () => void;
  onAttachTalent?: (talentId: string) => void;
  onDetachTalent?: (talentId: string) => void;
}

export function HeroEditor({
  hero,
  db,
  onChange,
  onSave,
  onPickIcon,
  onEditSubEntity,
  onCreateSubEntity,
  onTestHeroInArena,
  onOpenInDatabase,
  onCreateHeroTalent,
  onAttachTalent,
  onDetachTalent,
}: HeroEditorProps) {
  const [selectedTalentToAdd, setSelectedTalentToAdd] = useState<string>('');
  const [selectedItemToAdd, setSelectedItemToAdd] = useState<string>('');
  const slots: Array<{
    key: 'traitId' | 'qSkillId' | 'wSkillId' | 'eSkillId' | 'rSkillId';
    badge: string;
    label: string;
    collection: 'traits' | 'skills';
  }> = [
    { key: 'traitId', badge: 'TRAIT', label: 'Passive / Battle-Start Trait', collection: 'traits' },
    { key: 'qSkillId', badge: 'Q', label: 'Basic Skill (Q)', collection: 'skills' },
    { key: 'wSkillId', badge: 'W', label: 'Signature Skill (W)', collection: 'skills' },
    { key: 'eSkillId', badge: 'E', label: 'Auxiliary Skill (E)', collection: 'skills' },
    { key: 'rSkillId', badge: 'R', label: 'Alternative Skill (R)', collection: 'skills' },
  ];

  const presets = getPresetsFromDb(db);
  const heroBalance = evaluateHeroBalance(hero, db);

  return (
    <div className="space-y-5">
      {/* Hero Identity & Stats */}
      <div className="rounded-2xl border border-slate-700 bg-slate-900/80 p-5 shadow-lg">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          <button
            type="button"
            onClick={() => onPickIcon(hero.icon, (icon) => onChange({ ...hero, icon }))}
            className="group relative h-28 w-28 shrink-0 overflow-hidden rounded-2xl border-2 border-amber-500/60 shadow-lg hover:border-amber-300"
          >
            <img src={resolveAssetUrl(hero.icon)} alt={hero.name} className="h-full w-full object-cover" />
            <span className="absolute inset-x-0 bottom-0 bg-black/75 py-1 text-[11px] font-semibold text-amber-300 opacity-0 transition group-hover:opacity-100">
              Change Portrait
            </span>
          </button>

          <div className="grid flex-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">Hero Name</label>
              <input
                type="text"
                value={hero.name}
                onChange={(e) => onChange({ ...hero, name: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-bold text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">Title</label>
              <input
                type="text"
                value={hero.title}
                onChange={(e) => onChange({ ...hero, title: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-400">Universe</label>
              <div className="flex gap-2">
                <SearchableSelect
                  className="flex-1"
                  buttonClassName="py-2"
                  value={hero.universeId}
                  onChange={(val) => onChange({ ...hero, universeId: val })}
                  options={db.universes.map((u) => ({
                    value: u.id,
                    label: `${u.name} — ${u.title}`,
                    keywords: u.text,
                  }))}
                  searchPlaceholder="Search universes..."
                />
                <button
                  type="button"
                  onClick={() => onCreateSubEntity('universes', 'universeId')}
                  className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 text-xs text-slate-200 hover:bg-slate-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Universe
                </button>
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Brief <span className="text-slate-500">(Succinct functional summary)</span>
              </label>
              <textarea
                rows={2}
                value={hero.text}
                placeholder="Concise summary of the hero's playstyle and role..."
                onChange={(e) => onChange({ ...hero, text: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs leading-relaxed text-slate-200"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Lore <span className="text-slate-500">(Optional — pure immersion / flavor text)</span>
              </label>
              <textarea
                rows={2}
                value={hero.lore ?? ''}
                placeholder="Optional backstory or quote (no gameplay rules)..."
                onChange={(e) => onChange({ ...hero, lore: e.target.value || undefined })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs italic leading-relaxed text-slate-300 placeholder:not-italic placeholder:text-slate-600"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Hero Tags / Archetypes (comma-separated, e.g. Zerg, Support, Evolutionary)
              </label>
              <input
                type="text"
                value={(hero.tags ?? []).join(', ')}
                onChange={(e) => {
                  const tags = e.target.value
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean);
                  onChange({ ...hero, tags: tags.length > 0 ? tags : undefined });
                }}
                placeholder="Zerg, Support, Assassin..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
              />
            </div>
          </div>

          <div className="flex flex-row gap-2 lg:flex-col">
            <button
              type="button"
              onClick={onSave}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow hover:bg-amber-400"
            >
              <Save className="h-4 w-4" />
              Save Hero
            </button>
            <button
              type="button"
              onClick={() => {
                onSave();
                onTestHeroInArena(hero.id);
              }}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow hover:bg-emerald-400"
            >
              <Play className="h-4 w-4" />
              Test in Arena
            </button>
          </div>
        </div>

        {/* Base Stats */}
        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-800 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <QuickNumberInput
            label="Max Life"
            tooltip="Hero's maximum health points (100 is standard baseline)."
            value={hero.stats.maximumLife}
            presets={presets.heroHp}
            onChange={(v) => onChange({ ...hero, stats: { ...hero.stats, maximumLife: v } })}
          />
          <QuickNumberInput
            label="Starting Life"
            tooltip="Health points at battle start as % of Max HP (5/25/50/80/100%, where 100% is 0 bal and lower starts grant negative balance points)."
            value={hero.stats.currentLife}
            presets={buildStartingLifePresetsForMaxHp(hero.stats.maximumLife, presets.heroStartingLifePct)}
            onChange={(v) => onChange({ ...hero, stats: { ...hero.stats, currentLife: v } })}
          />
          <QuickNumberInput
            label="Death Threshold"
            tooltip="HP at which the Hero dies (50/10/0/-25/-100; negative thresholds let a hero survive past 0 HP)."
            value={hero.stats.minimumLife}
            presets={presets.heroMinLife}
            onChange={(v) => onChange({ ...hero, stats: { ...hero.stats, minimumLife: v } })}
          />
          <QuickNumberInput
            label="Base Speed (ATB)"
            tooltip="Speed fills your 0→1000 Momentum bar and advances active Cast Bars. 100 is standard baseline (= World Clock)."
            value={hero.stats.speed}
            presets={presets.heroSpeed}
            onChange={(v) => onChange({ ...hero, stats: { ...hero.stats, speed: v } })}
          />
        </div>

        <BaseForcesEditor
          value={hero.baseForces}
          onChange={(next) => onChange({ ...hero, baseForces: next })}
          title="Innate Hero Force Affinities"
        />

        <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-800/70 pt-3">
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <Package className="h-3.5 w-3.5 text-purple-300" />
            <span className="font-medium text-slate-400">Gear Item Slots:</span>
            <input
              type="number"
              min={0}
              max={8}
              value={getHeroMaxItemSlots(hero)}
              onChange={(e) =>
                onChange({
                  ...hero,
                  itemSlots: Math.max(0, Math.min(8, Number(e.target.value) || 0)),
                })
              }
              className="w-16 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-center text-xs font-bold text-white"
            />
          </label>
          <span className="text-[11px] text-slate-500">
            Maximum persistent equipment slots this Hero can carry across battles (default 3).
          </span>
        </div>

        <div className="mt-4">
          <BalanceMeter title="Hero Overall Balance" report={heroBalance} />
        </div>
      </div>

      {/* 5-Slot Kit Assembly */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-white">
          Hero Kit (Trait + Q / W / E / R Skills)
        </h3>
        <div className="grid gap-3 md:grid-cols-2">
          {slots.map((slot) => {
            const pool = slot.collection === 'traits' ? db.traits : db.skills;
            const currentId = hero[slot.key];
            const item = pool.find((x) => x.id === currentId);
            const itemRef: EntityRef | undefined = item
              ? { collection: slot.collection, id: item.id }
              : undefined;
            const linkedRefs = item
              ? collectEntityReferences(item, slot.collection, db)
              : [];
            const slotBalance = item
              ? slot.collection === 'traits'
                ? evaluateTraitBalance(item as TraitDef, db)
                : evaluateSkillBalance(item as SkillDef, db)
              : null;

            return (
              <div
                key={slot.key}
                className="flex flex-col justify-between rounded-2xl border border-slate-700/80 bg-slate-900/75 p-4"
              >
                <div>
                  <div className="mb-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-amber-500/20 px-2 py-0.5 text-xs font-extrabold text-amber-300">
                        {slot.badge}
                      </span>
                      <span className="text-xs font-semibold text-slate-300">{slot.label}</span>
                      {slotBalance && (
                        <span
                          title="Estimated balance score of this slot"
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                            slotBalance.score < -15
                              ? 'bg-sky-500/15 text-sky-300'
                              : slotBalance.score > 15
                              ? 'bg-rose-500/15 text-rose-300'
                              : 'bg-emerald-500/15 text-emerald-300'
                          }`}
                        >
                          {slotBalance.score > 0 ? `+${slotBalance.score}` : slotBalance.score}
                        </span>
                      )}
                    </div>
                    <div className="flex gap-1.5">
                      {item && (
                        <button
                          type="button"
                          onClick={() => onEditSubEntity(slot.collection, item.id)}
                          className="flex items-center gap-1 rounded-lg bg-indigo-500/20 px-2.5 py-1 text-[11px] font-semibold text-indigo-300 hover:bg-indigo-500/30"
                        >
                          <Edit3 className="h-3 w-3" />
                          Edit
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onCreateSubEntity(slot.collection, slot.key)}
                        className="flex items-center gap-1 rounded-lg bg-teal-500/20 px-2.5 py-1 text-[11px] font-semibold text-teal-300 hover:bg-teal-500/30"
                      >
                        <Plus className="h-3 w-3" />
                        New
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <img
                      src={resolveAssetUrl(item?.icon)}
                      alt={item?.name || slot.badge}
                      className="h-12 w-12 shrink-0 rounded-xl border border-slate-700 object-cover"
                    />
                    <SearchableSelect
                      className="flex-1"
                      buttonClassName="py-2 font-semibold"
                      value={currentId}
                      onChange={(val) => onChange({ ...hero, [slot.key]: val })}
                      options={pool.map((opt) => ({
                        value: opt.id,
                        label: opt.name,
                        subtitle: opt.title || undefined,
                        keywords: opt.text,
                      }))}
                      searchPlaceholder={`Search ${slot.collection}...`}
                    />
                  </div>
                </div>

                {item?.text && (
                  <p className="mt-2.5 border-l-2 border-slate-700/70 pl-2.5 text-[11px] italic leading-relaxed text-slate-400">
                    <RichEntityText
                      text={item.text}
                      db={db}
                      excludeRef={itemRef}
                      preferredRefs={linkedRefs}
                      onNavigate={onOpenInDatabase}
                    />
                  </p>
                )}

                {item && (
                  <div className="mt-2.5">
                    <SkillMechanicsView
                      item={item}
                      collection={slot.collection}
                      db={db}
                      onNavigate={onOpenInDatabase}
                      compact
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Hero Progression & Branching Evolutions (1★ - 5★) */}
      {(() => {
        const nodes = [...(hero.progression ?? [])].sort((a, b) => a.star - b.star);
        const setNodes = (next: HeroProgressionNode[]) => {
          onChange({ ...hero, progression: next.length > 0 ? next : undefined });
        };
        const updateNode = (id: string, patch: Partial<HeroProgressionNode>) => {
          setNodes((hero.progression ?? []).map((n) => (n.id === id ? { ...n, ...patch } : n)));
        };
        const removeNode = (id: string) => {
          setNodes(
            (hero.progression ?? [])
              .filter((n) => n.id !== id)
              .map((n) => (n.parentNodeId === id ? { ...n, parentNodeId: undefined } : n))
          );
        };
        const addNode = () => {
          const usedStars = new Set((hero.progression ?? []).map((n) => n.star));
          const suggestedStar = ([1, 2, 3, 4, 5].find((s) => !usedStars.has(s as HeroProgressionStar)) ??
            5) as HeroProgressionStar;
          const newNode: HeroProgressionNode = {
            id: `prog_${hero.id}_${Date.now().toString(36)}`,
            star: suggestedStar,
            name: '',
            title: '',
          };
          setNodes([...(hero.progression ?? []), newNode]);
        };

        const allTalentOpts = (db.talents ?? []).map((t) => ({
          value: t.id,
          label: t.name,
          subtitle: `${TALENT_RARITY_META[t.tier ?? 'common'].label} · Max R${formatTalentMaxRank(t)}`,
          keywords: t.text,
        }));

        return (
          <div className="rounded-2xl border border-amber-500/35 bg-slate-900/90 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  Hero Progression &amp; Evolutions ({nodes.length} stage{nodes.length === 1 ? '' : 's'} · 0★ Base → 5★ Max)
                </h4>
                <p className="text-[11px] text-slate-400">
                  Define 1★–5★ skins, names, branches (via Parent Stage), tags, and attached Talents.
                  All stat/gear bonuses come from Talents (cumulative by default unless a stage replaces prior talents).
                  In Adventure: 0★/1★=Common · 2★=Uncommon · 3★=Rare · 4★=Epic · 5★=Legendary.
                </p>
              </div>
              <button
                type="button"
                onClick={addNode}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/30"
              >
                <Plus className="h-3.5 w-3.5" /> Add Evolution / Star Stage
              </button>
            </div>

            {nodes.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-800 px-3 py-3 text-center text-xs text-slate-500">
                No custom progression stages defined. Heroes can still generically star up 0★→5★ in Adventure,
                or add stages above for evolutions like Charmeleon → Charizard → Mega X / Mega Y.
              </p>
            ) : (
              <div className="space-y-3">
                {nodes.map((node) => {
                  const rarMeta = TALENT_RARITY_META[getStarUpgradeRarity(node.star)];
                  const parentCandidates = nodes.filter((other) => other.id !== node.id && other.star < node.star);
                  const attachedIds = node.talentIds ?? [];
                  const availableTalentOpts = allTalentOpts.filter((o) => !attachedIds.includes(o.value));

                  return (
                    <div
                      key={node.id}
                      className={`rounded-xl border bg-slate-950/75 p-3.5 ${rarMeta.borderClass}`}
                    >
                      <div className="flex flex-wrap items-start gap-3">
                        {/* Optional Stage Portrait */}
                        <div className="flex flex-col items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              onPickIcon(node.icon || hero.icon, (icon) => updateNode(node.id, { icon }))
                            }
                            className="group relative h-16 w-16 overflow-hidden rounded-xl border border-slate-700 hover:border-amber-400"
                            title="Set stage portrait/skin (empty inherits previous stage)"
                          >
                            <img
                              src={resolveAssetUrl(node.icon || hero.icon)}
                              alt={node.name || `${node.star}★`}
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute inset-x-0 bottom-0 bg-black/75 py-0.5 text-[9px] text-amber-200 opacity-0 transition group-hover:opacity-100">
                              Skin
                            </span>
                          </button>
                          {node.icon && (
                            <button
                              type="button"
                              onClick={() => updateNode(node.id, { icon: undefined })}
                              className="text-[10px] text-slate-400 hover:text-rose-300"
                            >
                              Reset Skin
                            </button>
                          )}
                        </div>

                        {/* Fields */}
                        <div className="grid flex-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                          <div>
                            <label className="mb-0.5 block text-[10px] font-semibold text-slate-400">
                              Star Tier
                            </label>
                            <div className="flex items-center gap-1.5">
                              <select
                                value={node.star}
                                onChange={(e) => {
                                  const nextStar = Number(e.target.value) as HeroProgressionStar;
                                  const nextParent =
                                    node.parentNodeId &&
                                    (hero.progression ?? []).some(
                                      (p) => p.id === node.parentNodeId && p.star < nextStar
                                    )
                                      ? node.parentNodeId
                                      : undefined;
                                  updateNode(node.id, { star: nextStar, parentNodeId: nextParent });
                                }}
                                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs font-bold text-white"
                              >
                                {([1, 2, 3, 4, 5] as HeroProgressionStar[]).map((s) => (
                                  <option key={s} value={s}>
                                    {s}★ · {TALENT_RARITY_META[getStarUpgradeRarity(s)].label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div>
                            <label className="mb-0.5 block text-[10px] font-semibold text-slate-400">
                              Parent Stage (Branching)
                            </label>
                            <select
                              value={node.parentNodeId ?? ''}
                              onChange={(e) =>
                                updateNode(node.id, { parentNodeId: e.target.value || undefined })
                              }
                              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                            >
                              <option value="">Any / Linear</option>
                              {parentCandidates.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.star}★ {p.name || p.choiceLabel || p.id}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="mb-0.5 block text-[10px] font-semibold text-slate-400">
                              Evolved Name (optional)
                            </label>
                            <input
                              type="text"
                              value={node.name ?? ''}
                              placeholder={hero.name}
                              onChange={(e) =>
                                updateNode(node.id, { name: e.target.value || undefined })
                              }
                              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                            />
                          </div>

                          <div>
                            <label className="mb-0.5 block text-[10px] font-semibold text-slate-400">
                              Branch Label (optional)
                            </label>
                            <input
                              type="text"
                              value={node.choiceLabel ?? ''}
                              placeholder="e.g. Mega X Path"
                              onChange={(e) =>
                                updateNode(node.id, { choiceLabel: e.target.value || undefined })
                              }
                              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                            />
                          </div>

                          <div>
                            <label className="mb-0.5 block text-[10px] font-semibold text-slate-400">
                              Evolved Title (optional)
                            </label>
                            <input
                              type="text"
                              value={node.title ?? ''}
                              placeholder={hero.title}
                              onChange={(e) =>
                                updateNode(node.id, { title: e.target.value || undefined })
                              }
                              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                            />
                          </div>

                          <div>
                            <label className="mb-0.5 block text-[10px] font-semibold text-slate-400">
                              Add Tags (comma-separated)
                            </label>
                            <input
                              type="text"
                              value={(node.addTags ?? []).join(', ')}
                              placeholder="Mega, Dragon..."
                              onChange={(e) => {
                                const tags = e.target.value
                                  .split(',')
                                  .map((s) => s.trim())
                                  .filter(Boolean);
                                updateNode(node.id, { addTags: tags.length > 0 ? tags : undefined });
                              }}
                              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                            />
                          </div>

                          <div>
                            <label className="mb-0.5 block text-[10px] font-semibold text-slate-400">
                              Remove Tags (comma-separated)
                            </label>
                            <input
                              type="text"
                              value={(node.removeTags ?? []).join(', ')}
                              placeholder="Flying..."
                              onChange={(e) => {
                                const tags = e.target.value
                                  .split(',')
                                  .map((s) => s.trim())
                                  .filter(Boolean);
                                updateNode(node.id, { removeTags: tags.length > 0 ? tags : undefined });
                              }}
                              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                            />
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1.5">
                          <span className={`rounded border px-2 py-0.5 text-[10px] font-bold ${rarMeta.badgeClass}`}>
                            {node.star}★ · {rarMeta.label}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeNode(node.id)}
                            className="rounded p-1 text-rose-400 hover:bg-rose-500/15"
                            title="Delete progression stage"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Attached Talents */}
                      <div className="mt-3 space-y-2 border-t border-slate-800/80 pt-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-violet-300">
                              Attached Talents (active at Rank 1):
                            </span>
                            {attachedIds.length === 0 ? (
                              <span className="text-[11px] text-slate-500">None</span>
                            ) : (
                              attachedIds.map((tid) => {
                                const tDef = (db.talents ?? []).find((t) => t.id === tid);
                                return (
                                  <span
                                    key={tid}
                                    className="inline-flex items-center gap-1 rounded-md border border-violet-500/40 bg-violet-500/15 px-2 py-0.5 text-[11px] font-semibold text-violet-200"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => onEditSubEntity('talents', tid)}
                                      className="hover:underline"
                                    >
                                      {tDef?.name ?? tid}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const next = attachedIds.filter((id) => id !== tid);
                                        updateNode(node.id, { talentIds: next.length > 0 ? next : undefined });
                                      }}
                                      className="text-violet-300 hover:text-rose-300"
                                      title="Remove attached talent"
                                    >
                                      <X className="h-3 w-3" />
                                    </button>
                                  </span>
                                );
                              })
                            )}
                          </div>
                          <label
                            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/70 px-2 py-1 text-[10px] font-semibold text-slate-300 hover:border-amber-500/40"
                            title="When checked, clears talents attached by lower-star stages and uses only this stage's talents (and later stages)."
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(node.replacePreviousTalents)}
                              onChange={(e) =>
                                updateNode(node.id, {
                                  replacePreviousTalents: e.target.checked || undefined,
                                })
                              }
                              className="rounded border-slate-600 bg-slate-950 text-amber-400"
                            />
                            Replace previous stages&apos; talents
                          </label>
                        </div>
                        {availableTalentOpts.length > 0 && (
                          <div className="max-w-sm">
                            <SearchableSelect
                              value=""
                              onChange={(tid) => {
                                if (!tid) return;
                                updateNode(node.id, { talentIds: [...attachedIds, tid] });
                              }}
                              options={availableTalentOpts}
                              placeholder="+ Attach talent to this stage..."
                              searchPlaceholder="Search talents..."
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* Hero Talent Pool */}
      {(() => {
        const heroTags = new Set((hero.tags ?? []).map((tag) => tag.toLowerCase()));
        const explicitIds = new Set(hero.talentIds ?? []);
        const boundTalents = (db.talents ?? []).filter(
          (t) =>
            !isTalentUniversal(t) &&
            isTalentBoundToHero(t, hero) &&
            heroSatisfiesTalentRequirements(t, hero, db)
        );
        const universalTalents = (db.talents ?? []).filter(
          (t) => isTalentUniversal(t) && heroSatisfiesTalentRequirements(t, hero, db)
        );
        const attachableTalents = (db.talents ?? []).filter(
          (t) => !isTalentUniversal(t) && !isTalentBoundToHero(t, hero)
        );

        const handleAttach = () => {
          const targetId = selectedTalentToAdd || attachableTalents[0]?.id;
          if (!targetId) return;
          if (onAttachTalent) {
            onAttachTalent(targetId);
          } else {
            const nextIds = Array.from(new Set([...(hero.talentIds ?? []), targetId]));
            onChange({ ...hero, talentIds: nextIds });
          }
          setSelectedTalentToAdd('');
        };

        const handleDetach = (talentId: string) => {
          if (onDetachTalent) {
            onDetachTalent(talentId);
          } else {
            const nextIds = (hero.talentIds ?? []).filter((id) => id !== talentId);
            onChange({ ...hero, talentIds: nextIds.length > 0 ? nextIds : undefined });
          }
        };

        return (
          <div className="rounded-2xl border border-violet-500/30 bg-slate-900/90 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  Hero Talent Pool ({boundTalents.length} hero/tag-bound · {universalTalents.length} universal)
                </h4>
                <p className="text-[11px] text-slate-400">
                  Attach talents directly here, scope talents to this hero, or match via Hero Tags.
                </p>
              </div>
              {onCreateHeroTalent && (
                <button
                  type="button"
                  onClick={onCreateHeroTalent}
                  className="inline-flex items-center gap-1 rounded-lg bg-violet-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-violet-200 hover:bg-violet-500/30"
                >
                  <Plus className="h-3 w-3" /> New Bound Talent
                </button>
              )}
            </div>

            {attachableTalents.length > 0 && (
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <SearchableSelect
                  className="min-w-[220px] flex-1"
                  value={selectedTalentToAdd || attachableTalents[0]?.id || ''}
                  onChange={(val) => setSelectedTalentToAdd(val)}
                  options={attachableTalents.map((t) => ({
                    value: t.id,
                    label: t.name,
                    subtitle: `${TALENT_RARITY_META[t.tier ?? 'common'].label} · Max R${formatTalentMaxRank(t)}`,
                    keywords: t.text,
                  }))}
                  searchPlaceholder="Search talents to attach..."
                />
                <button
                  type="button"
                  onClick={handleAttach}
                  className="inline-flex items-center gap-1 rounded-lg border border-violet-500/40 bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/25"
                >
                  <Plus className="h-3.5 w-3.5" /> Attach Talent
                </button>
              </div>
            )}

            {boundTalents.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-800 px-3 py-3 text-center text-xs text-slate-500">
                No hero-specific or tag-matched talents yet. Attach one above or create a new bound talent.
              </p>
            ) : (
              <div className="grid gap-2 md:grid-cols-2">
                {boundTalents.map((t) => {
                  const rarityMeta = TALENT_RARITY_META[t.tier ?? 'common'];
                  const maxRankLabel = formatTalentMaxRank(t);
                  const viaDirectHero = explicitIds.has(t.id) || getTalentHeroIds(t).includes(hero.id);
                  const matchingTags = (t.requiredTags ?? []).filter((tag) =>
                    heroTags.has(tag.toLowerCase())
                  );
                  return (
                    <div
                      key={t.id}
                      className="flex items-start justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-2.5"
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        <img
                          src={resolveAssetUrl(t.icon)}
                          alt=""
                          className="h-9 w-9 shrink-0 rounded-lg border border-slate-700 object-cover"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-xs font-bold text-white">{t.name}</span>
                            <span className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${rarityMeta.badgeClass}`}>
                              {t.isInfinity ? '∞ Infinity' : `${rarityMeta.label} · Max R${maxRankLabel}`}
                            </span>
                            {t.progressionOnly && (
                              <span className="rounded border border-amber-500/45 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                                Prog-Only
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap gap-1 text-[10px]">
                            {viaDirectHero && (
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                                Hero Bound
                              </span>
                            )}
                            {matchingTags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-cyan-200"
                              >
                                Tag: {tag}
                              </span>
                            ))}
                          </div>
                          {t.text && (
                            <p className="mt-1 line-clamp-2 text-[11px] italic text-slate-400">
                              {t.text}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => onEditSubEntity('talents', t.id)}
                          className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-700"
                        >
                          <Edit3 className="h-3 w-3" /> Edit
                        </button>
                        {viaDirectHero && (
                          <button
                            type="button"
                            onClick={() => handleDetach(t.id)}
                            title="Remove this hero from the talent's direct binding"
                            className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-2 py-1 text-[10px] text-rose-300 hover:bg-rose-500/25"
                          >
                            <Unlink className="h-3 w-3" /> Detach
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* Default Equipped Gear */}
      {(() => {
        const defaultIds = hero.defaultItemIds ?? [];
        const maxSlots = getHeroMaxItemSlots(hero);
        const usedSlots = getEquippedSlotUsage(defaultIds, db);
        const equippablePool = db.items.filter((it) => isItemEquippable(it));
        const pickId = selectedItemToAdd || equippablePool[0]?.id || '';
        const pickedDef = db.items.find((it) => it.id === pickId);
        const equipCheck = pickedDef
          ? canEquipItem(hero, defaultIds, pickedDef, db)
          : { ok: false, reason: 'No equippable items in database' };

        return (
          <div className="rounded-2xl border border-purple-500/30 bg-slate-900/90 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-purple-300">
                  <Package className="h-3.5 w-3.5" />
                  Default Equipped Items ({usedSlots}/{maxSlots} slots used)
                </h4>
                <p className="text-[11px] text-slate-400">
                  Optional starting gear automatically equipped when this Hero is drafted.
                </p>
              </div>
            </div>

            {equippablePool.length > 0 && (
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <SearchableSelect
                  className="min-w-[220px] flex-1"
                  value={pickId}
                  onChange={(val) => setSelectedItemToAdd(val)}
                  options={equippablePool.map((it) => ({
                    value: it.id,
                    label: it.name,
                    subtitle: `${ITEM_SLOT_TYPE_META[it.itemConfig?.slotType ?? 'Any'].label} · ${getItemSlotCost(it)} slot${getItemSlotCost(it) > 1 ? 's' : ''}`,
                    keywords: it.text,
                  }))}
                  searchPlaceholder="Search equippable items..."
                />
                <button
                  type="button"
                  disabled={!equipCheck.ok}
                  title={equipCheck.reason}
                  onClick={() => {
                    if (!pickedDef || !equipCheck.ok) return;
                    onChange({
                      ...hero,
                      defaultItemIds: [...defaultIds, pickedDef.id],
                    });
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-purple-500/40 bg-purple-500/15 px-3 py-1.5 text-xs font-semibold text-purple-200 hover:bg-purple-500/25 disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" /> Equip Default Item
                </button>
              </div>
            )}

            {defaultIds.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-800 px-3 py-3 text-center text-xs text-slate-500">
                No default items assigned. Equip items in the Match Lobby or attach defaults here.
              </p>
            ) : (
              <div className="grid gap-2 md:grid-cols-2">
                {defaultIds.map((itemId, idx) => {
                  const it = db.items.find((x) => x.id === itemId);
                  if (!it) return null;
                  const slotMeta = ITEM_SLOT_TYPE_META[it.itemConfig?.slotType ?? 'Any'];
                  return (
                    <div
                      key={`${itemId}_${idx}`}
                      className="flex items-start justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-2.5"
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        <img
                          src={resolveAssetUrl(it.icon)}
                          alt=""
                          className="h-9 w-9 shrink-0 rounded-lg border border-slate-700 object-cover"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-xs font-bold text-white">{it.name}</span>
                            <span className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${slotMeta.badgeClass}`}>
                              {slotMeta.label} · {getItemSlotCost(it)}sl
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] leading-snug text-slate-300">
                            {describeElement(it, db)}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => onEditSubEntity('items', it.id)}
                          className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-700"
                        >
                          <Edit3 className="h-3 w-3" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = defaultIds.filter((_, i) => i !== idx);
                            onChange({
                              ...hero,
                              defaultItemIds: next.length > 0 ? next : undefined,
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-2 py-1 text-[10px] text-rose-300 hover:bg-rose-500/25"
                        >
                          <Trash2 className="h-3 w-3" /> Remove
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}
