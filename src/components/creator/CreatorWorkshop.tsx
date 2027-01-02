import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Copy,
  Database,
  Download,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';
import { exportHeroBundle, type HeroBundle } from '../../db/bundle';
import type {
  ElementCategory,
  ElementDef,
  EntityCollection,
  EntityRef,
  FMThingBase,
  GameDatabase,
  HeroDef,
  MinionDef,
  SkillDef,
  TalentDef,
  TraitDef,
  UniverseDef,
} from '../../types/game';
import { EMPTY_ICON_PATH, remapIconUrlInEntity } from '../../utils/assets';
import { IconPickerModal } from '../common/IconPickerModal';
import { AssetImg } from '../common/AssetImg';
import { ElementEditor } from './ElementEditor';
import { HeroEditor } from './HeroEditor';
import { MinionEditor } from './MinionEditor';
import { createBlankAction, SkillTraitEditor } from './SkillTraitEditor';
import { TalentEditor } from './TalentEditor';

interface CreatorWorkshopProps {
  initialTarget?: EntityRef | null;
  onOpenInDatabase?: (ref: EntityRef) => void;
  onTestHeroInArena: (heroId: string) => void;
}

const COLLECTION_TABS: Array<{ col: EntityCollection; label: string }> = [
  { col: 'heroes', label: 'Heroes' },
  { col: 'talents', label: 'Talents' },
  { col: 'skills', label: 'Skills' },
  { col: 'traits', label: 'Traits' },
  { col: 'buffs', label: 'Buffs' },
  { col: 'barriers', label: 'Barriers' },
  { col: 'items', label: 'Items' },
  { col: 'fields', label: 'Fields' },
  { col: 'minions', label: 'Minions' },
  { col: 'universes', label: 'Universes' },
];

function createBlankEntity(col: EntityCollection, db: GameDatabase): FMThingBase {
  const uid = `${col.slice(0, 4)}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
  switch (col) {
    case 'heroes':
      return {
        id: uid,
        name: 'New Hero',
        title: 'Custom Champion',
        text: 'A custom hero forged in the Arena Workshop.',
        icon: './assets/images/Empty.png',
        links: [],
        universeId: db.universes[0]?.id ?? 'univ_custom',
        stats: { maximumLife: 100, currentLife: 100, minimumLife: 0, speed: 0 },
        traitId: db.traits[0]?.id ?? 'trait_empty',
        qSkillId: db.skills[0]?.id ?? '',
        wSkillId: db.skills[1]?.id ?? db.skills[0]?.id ?? '',
        eSkillId: db.skills[2]?.id ?? db.skills[0]?.id ?? '',
        rSkillId: db.skills[3]?.id ?? db.skills[0]?.id ?? '',
      } as HeroDef;
    case 'skills':
      return {
        id: uid,
        name: 'New Skill',
        title: '',
        text: '',
        icon: './assets/images/Empty.png',
        links: [],
        decisionBounds: 0,
        actions: [createBlankAction('Strike', './assets/images/Empty.png')],
      } as SkillDef;
    case 'traits':
      return {
        id: uid,
        name: 'New Trait',
        title: '',
        text: '',
        icon: './assets/images/Empty.png',
        links: [],
        actions: [],
      } as TraitDef;
    case 'buffs':
    case 'barriers':
    case 'items':
    case 'fields': {
      const cat: ElementCategory =
        col === 'buffs' ? 'Buff' : col === 'barriers' ? 'Barrier' : col === 'items' ? 'Item' : 'Field';
      const isItem = cat === 'Item';
      return {
        id: uid,
        category: cat,
        name: `New ${cat}`,
        title: '',
        text: '',
        icon: './assets/images/Empty.png',
        links: [],
        duration: isItem ? 0 : 3,
        stackable: true,
        permanent: isItem,
        unique: false,
        effects: [],
        triggers: [],
      } as ElementDef;
    }
    case 'minions':
      return {
        id: uid,
        name: 'New Minion',
        title: 'Summon',
        text: 'Attacks the aimed enemy each turn.',
        icon: './assets/images/Empty.png',
        links: [],
        stats: { maximumLife: 20, currentLife: 20, minimumLife: 0, speed: 0 },
        action: createBlankAction('Minion Strike', './assets/images/Empty.png'),
      } as MinionDef;
    case 'universes':
      return {
        id: uid,
        name: 'New Universe',
        title: 'Original Realm',
        text: 'Describe the world your hero comes from.',
        icon: './assets/images/Tittle.png',
        links: [],
      } as UniverseDef;
    case 'talents':
      return {
        id: uid,
        name: 'New Talent',
        title: 'Hero Upgrade',
        text: 'Modifies hero stats, skills, decisions, or elements by rank.',
        icon: './assets/images/Tittle.png',
        links: [],
        heroIds: db.heroes[0]?.id ? [db.heroes[0].id] : [],
        isUniversal: false,
        maxRank: 5,
        tier: 'common',
        patches: [
          {
            id: `tp_${Date.now()}`,
            kind: 'modifyHeroStat',
            stat: 'Maximum_Life',
            amountExpr: '10 * rank',
          },
        ],
      } as TalentDef;
  }
}

export function CreatorWorkshop({
  initialTarget,
  onOpenInDatabase,
  onTestHeroInArena,
}: CreatorWorkshopProps) {
  const { db, upsertEntity, deleteEntity, importJsonData } = useDatabase();

  const [activeCol, setActiveCol] = useState<EntityCollection>(
    initialTarget?.collection ?? 'heroes'
  );
  const [selectedId, setSelectedId] = useState<string>(
    () => initialTarget?.id ?? db.heroes[0]?.id ?? ''
  );
  const [draft, setDraft] = useState<FMThingBase | null>(() => {
    if (initialTarget) {
      const found = (db[initialTarget.collection] as FMThingBase[]).find(
        (x) => x.id === initialTarget.id
      );
      if (found) return structuredClone(found);
    }
    return db.heroes[0] ? structuredClone(db.heroes[0]) : null;
  });

  useEffect(() => {
    if (!initialTarget) return;
    const found = (db[initialTarget.collection] as FMThingBase[]).find(
      (x) => x.id === initialTarget.id
    );
    if (found) {
      setActiveCol(initialTarget.collection);
      setSelectedId(found.id);
      setDraft(structuredClone(found));
      setNavStack([]);
    }
  }, [initialTarget, db]);
  const [navStack, setNavStack] = useState<Array<{ col: EntityCollection; id: string; draft: FMThingBase | null }>>([]);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');
  const [iconPickerState, setIconPickerState] = useState<{
    current: string;
    apply: (icon: string) => void;
  } | null>(null);

  const list = (db[activeCol] ?? []) as FMThingBase[];
  const filteredList = useMemo(
    () =>
      list.filter(
        (x) =>
          x.name.toLowerCase().includes(search.toLowerCase()) ||
          x.title.toLowerCase().includes(search.toLowerCase())
      ),
    [list, search]
  );

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2600);
  };

  const selectItem = (col: EntityCollection, id: string) => {
    setActiveCol(col);
    setSelectedId(id);
    const found = (db[col] as FMThingBase[]).find((x) => x.id === id);
    setDraft(found ? structuredClone(found) : null);
  };

  const handleSave = async () => {
    if (!draft) return;
    await upsertEntity(activeCol, draft);
    showToast(`Saved "${draft.name}"!`);
  };

  const handleCreateNew = async (
    col: EntityCollection,
    onCreatedForParent?: (newId: string, prevDraft: FMThingBase | null) => FMThingBase | null
  ) => {
    const fresh = createBlankEntity(col, db);
    await upsertEntity(col, fresh);
    if (onCreatedForParent) {
      const updatedParent = onCreatedForParent(fresh.id, draft);
      if (updatedParent) {
        await upsertEntity(activeCol, updatedParent);
      }
      setNavStack((prev) => [...prev, { col: activeCol, id: selectedId, draft: updatedParent }]);
    }
    setActiveCol(col);
    setSelectedId(fresh.id);
    setDraft(structuredClone(fresh));
    showToast(`Created "${fresh.name}"`);
  };

  const handleDuplicate = async () => {
    if (!draft) return;
    const copy = structuredClone(draft);
    copy.id = `${activeCol.slice(0, 4)}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    copy.name = `${copy.name} (Copy)`;
    await upsertEntity(activeCol, copy);
    setSelectedId(copy.id);
    setDraft(copy);
    showToast(`Duplicated as "${copy.name}"`);
  };

  const handleDelete = async () => {
    if (!draft) return;
    await deleteEntity(activeCol, draft.id);
    const remaining = (db[activeCol] as FMThingBase[]).filter((x) => x.id !== draft.id);
    const next = remaining[0];
    setSelectedId(next?.id ?? '');
    setDraft(next ? structuredClone(next) : null);
    showToast(`Deleted "${draft.name}"`);
  };

  const handleExportHero = () => {
    if (activeCol !== 'heroes' || !draft) return;
    const bundle = exportHeroBundle([draft.id], db);
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${draft.name.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_bundle.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported "${draft.name}" with all linked skills & elements!`);
  };

  const handleImportBundle = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as HeroBundle | GameDatabase;
      await importJsonData(parsed);
      showToast('Imported bundle into database!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid JSON file');
    }
    e.target.value = '';
  };

  const pushAndEditSub = (col: EntityCollection, id: string) => {
    setNavStack((prev) => [...prev, { col: activeCol, id: selectedId, draft }]);
    selectItem(col, id);
  };

  const popBreadcrumb = () => {
    const last = navStack[navStack.length - 1];
    if (!last) return;
    setNavStack((prev) => prev.slice(0, -1));
    setActiveCol(last.col);
    setSelectedId(last.id);
    const refreshed = (db[last.col] as FMThingBase[]).find((x) => x.id === last.id);
    setDraft(last.draft ?? (refreshed ? structuredClone(refreshed) : null));
  };

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-5 p-4 lg:flex-row">
      {/* Left Sidebar: Collection Switcher & Item List */}
      <aside className="flex w-full flex-col rounded-2xl border border-slate-800 bg-slate-900/90 p-3 lg:w-72 lg:shrink-0">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-amber-300">
            <Sparkles className="h-4 w-4" />
            Character & Content Forge
          </h2>
          <label className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700" title="Import Hero Bundle or DB JSON">
            <Upload className="inline h-3 w-3 mr-1" />
            Import
            <input type="file" accept=".json" onChange={handleImportBundle} className="hidden" />
          </label>
        </div>

        <div className="mb-3 grid grid-cols-3 gap-1">
          {COLLECTION_TABS.map((t) => (
            <button
              key={t.col}
              onClick={() => {
                setNavStack([]);
                const first = ((db[t.col] ?? []) as FMThingBase[])[0];
                selectItem(t.col, first?.id ?? '');
              }}
              className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
                activeCol === t.col
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-950/70 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="mb-2 flex gap-1.5">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${activeCol}...`}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 py-1.5 pl-8 pr-2 text-xs text-white focus:border-amber-400 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => handleCreateNew(activeCol)}
            className="flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            title={`Create new ${activeCol.slice(0, -1)}`}
          >
            <Plus className="h-4 w-4" />
            New
          </button>
        </div>

        <div className="max-h-[55vh] flex-1 space-y-1 overflow-y-auto pr-1">
          {filteredList.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                setNavStack([]);
                selectItem(activeCol, item.id);
              }}
              className={`flex w-full items-center gap-2.5 rounded-xl border p-2 text-left transition ${
                selectedId === item.id
                  ? 'border-amber-400 bg-amber-500/15'
                  : 'border-slate-800/80 bg-slate-950/40 hover:border-slate-700'
              }`}
            >
              <AssetImg
                src={item.icon}
                alt={item.name}
                className="h-9 w-9 shrink-0 rounded-lg object-cover"
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-white">{item.name}</div>
                <div className="truncate text-[10px] text-slate-400">{item.title || item.id}</div>
              </div>
            </button>
          ))}
        </div>
      </aside>

      {/* Main Editor Canvas */}
      <main className="min-w-0 flex-1 space-y-4">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-900/70 px-4 py-2.5">
          <div className="flex items-center gap-2">
            {navStack.length > 0 && (
              <button
                type="button"
                onClick={popBreadcrumb}
                className="flex items-center gap-1 rounded-lg bg-indigo-500/20 px-3 py-1.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/30"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to {navStack[navStack.length - 1].draft?.name ?? navStack[navStack.length - 1].col}
              </button>
            )}
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Editing {activeCol.slice(0, -1)}: <strong className="text-white">{draft?.name ?? 'None'}</strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {toast && (
              <span className="rounded-lg bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300">
                {toast}
              </span>
            )}
            {draft && onOpenInDatabase && (
              <button
                type="button"
                onClick={() => onOpenInDatabase({ collection: activeCol, id: draft.id })}
                className="flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-1.5 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25"
              >
                <Database className="h-3.5 w-3.5" />
                View in Database
              </button>
            )}
            {activeCol === 'heroes' && draft && (
              <button
                type="button"
                onClick={handleExportHero}
                className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
              >
                <Download className="h-3.5 w-3.5" />
                Export Bundle
              </button>
            )}
            {draft && (
              <>
                <button
                  type="button"
                  onClick={handleDuplicate}
                  className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Duplicate
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300 hover:bg-rose-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </>
            )}
          </div>
        </div>

        {/* Active Entity Form */}
        {!draft ? (
          <div className="rounded-2xl border border-dashed border-slate-700 p-12 text-center text-sm text-slate-400">
            Select an item on the left or click "+ New" to start creating!
          </div>
        ) : activeCol === 'heroes' ? (
          <HeroEditor
            hero={draft as HeroDef}
            db={db}
            onChange={(next) => setDraft(next)}
            onSave={handleSave}
            onPickIcon={(current, apply) => setIconPickerState({ current, apply })}
            onEditSubEntity={pushAndEditSub}
            onCreateSubEntity={(col, slotKey) => {
              void handleCreateNew(col, (newId, prevDraft) => {
                if (!prevDraft) return null;
                const copy = structuredClone(prevDraft) as HeroDef;
                copy[slotKey] = newId;
                return copy;
              });
            }}
            onTestHeroInArena={onTestHeroInArena}
            onOpenInDatabase={onOpenInDatabase}
            onCreateHeroTalent={() => {
              void (async () => {
                const currentHero = draft as HeroDef;
                const fresh = createBlankEntity('talents', db) as TalentDef;
                fresh.heroIds = [currentHero.id];
                fresh.isUniversal = false;
                await upsertEntity('talents', fresh);
                const updatedHero = structuredClone(currentHero);
                updatedHero.talentIds = Array.from(
                  new Set([...(updatedHero.talentIds ?? []), fresh.id])
                );
                await upsertEntity('heroes', updatedHero);
                setNavStack((prev) => [
                  ...prev,
                  { col: 'heroes', id: selectedId, draft: updatedHero },
                ]);
                setActiveCol('talents');
                setSelectedId(fresh.id);
                setDraft(structuredClone(fresh));
                showToast(`Created talent "${fresh.name}" for ${currentHero.name}`);
              })();
            }}
            onAttachTalent={(talentId) => {
              const currentHero = draft as HeroDef;
              const next = structuredClone(currentHero);
              next.talentIds = Array.from(new Set([...(next.talentIds ?? []), talentId]));
              setDraft(next);
            }}
            onDetachTalent={(talentId) => {
              const currentHero = draft as HeroDef;
              const next = structuredClone(currentHero);
              const remaining = (next.talentIds ?? []).filter((id) => id !== talentId);
              next.talentIds = remaining.length > 0 ? remaining : undefined;
              setDraft(next);
              const linkedTalent = (db.talents ?? []).find((t) => t.id === talentId);
              if (
                linkedTalent &&
                (linkedTalent.heroId === currentHero.id ||
                  (linkedTalent.heroIds ?? []).includes(currentHero.id))
              ) {
                const updatedTalent: TalentDef = {
                  ...structuredClone(linkedTalent),
                  heroId:
                    linkedTalent.heroId === currentHero.id ? undefined : linkedTalent.heroId,
                  heroIds: (linkedTalent.heroIds ?? []).filter((id) => id !== currentHero.id),
                };
                void upsertEntity('talents', updatedTalent);
              }
            }}
          />
        ) : activeCol === 'skills' || activeCol === 'traits' ? (
          <SkillTraitEditor
            mode={activeCol === 'skills' ? 'skill' : 'trait'}
            entity={draft as SkillDef | TraitDef}
            db={db}
            onChange={(next) => setDraft(next)}
            onSave={handleSave}
            onPickIcon={(current, apply) => setIconPickerState({ current, apply })}
            onCreateLinkedEntity={(col, assign) =>
              void handleCreateNew(col, (newId, prevDraft) => {
                assign(newId);
                return prevDraft;
              })
            }
          />
        ) : activeCol === 'minions' ? (
          <MinionEditor
            minion={draft as MinionDef}
            db={db}
            onChange={(next) => setDraft(next)}
            onSave={handleSave}
            onPickIcon={(current, apply) => setIconPickerState({ current, apply })}
            onCreateLinkedEntity={(col, assign) =>
              void handleCreateNew(col, (newId, prevDraft) => {
                assign(newId);
                return prevDraft;
              })
            }
          />
        ) : activeCol === 'talents' ? (
          <TalentEditor
            talent={draft as TalentDef}
            db={db}
            onChange={(next) => setDraft(next)}
            onSave={handleSave}
            onPickIcon={(current, apply) => setIconPickerState({ current, apply })}
            onCreateLinkedEntity={(col, assign) =>
              void handleCreateNew(col, (newId, prevDraft) => {
                assign(newId);
                return prevDraft;
              })
            }
          />
        ) : activeCol === 'universes' ? (
          <div className="space-y-4 rounded-2xl border border-slate-700 bg-slate-900/80 p-5">
            <div className="flex items-start gap-4">
              <button
                type="button"
                onClick={() =>
                  setIconPickerState({
                    current: draft.icon,
                    apply: (icon) => setDraft({ ...draft, icon }),
                  })
                }
                className="h-20 w-20 overflow-hidden rounded-2xl border-2 border-slate-600 hover:border-amber-400"
              >
                <AssetImg src={draft.icon} alt={draft.name} className="h-full w-full object-cover" />
              </button>
              <div className="flex-1 space-y-3">
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder="Universe Name"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-bold text-white"
                />
                <input
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  placeholder="Genre / Subtitle"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
                <textarea
                  rows={4}
                  value={draft.text}
                  onChange={(e) => setDraft({ ...draft, text: e.target.value })}
                  placeholder="Universe lore..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
                />
                <button
                  type="button"
                  onClick={handleSave}
                  className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                >
                  Save Universe
                </button>
              </div>
            </div>
          </div>
        ) : (
          <ElementEditor
            element={draft as ElementDef}
            db={db}
            onChange={(next) => setDraft(next)}
            onSave={handleSave}
            onPickIcon={(current, apply) => setIconPickerState({ current, apply })}
            onCreateLinkedEntity={(col, assign) =>
              void handleCreateNew(col, (newId, prevDraft) => {
                assign(newId);
                return prevDraft;
              })
            }
          />
        )}
      </main>

      {iconPickerState && (
        <IconPickerModal
          currentIcon={iconPickerState.current}
          defaultFolder={
            activeCol === 'heroes'
              ? 'characters'
              : activeCol === 'skills' ||
                activeCol === 'traits' ||
                activeCol === 'talents'
              ? 'skills'
              : activeCol === 'universes'
              ? 'universes'
              : 'elements'
          }
          defaultNameHint={draft?.name ?? ''}
          defaultHeroFolderId={activeCol === 'heroes' && draft ? draft.id : undefined}
          draftOverlay={draft ? { collection: activeCol, entity: draft } : undefined}
          onRetargetDeletedUrls={(deletedUrls) => {
            setDraft((prev) => {
              if (!prev) return prev;
              let next = prev;
              let changed = false;
              for (const url of deletedUrls) {
                const res = remapIconUrlInEntity(activeCol, next, url, EMPTY_ICON_PATH, {
                  preserveFragment: false,
                });
                if (res.replacedCount > 0) {
                  next = res.nextEntity;
                  changed = true;
                }
              }
              return changed ? next : prev;
            });
          }}
          onSelect={(path) => iconPickerState.apply(path)}
          onClose={() => setIconPickerState(null)}
        />
      )}
    </div>
  );
}
