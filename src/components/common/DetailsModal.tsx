import { useState } from 'react';
import { BookOpen, Link as LinkIcon, X } from 'lucide-react';
import { describeElement, describeSkillOrTrait } from '../../engine/describe';
import { collectEntityReferences, resolveEntity } from '../../engine/entityLinks';
import { resolveAssetUrl } from '../../utils/assets';
import type {
  ElementDef,
  EntityRef,
  GameDatabase,
  HeroDef,
  SkillDef,
  TraitDef,
} from '../../types/game';
import { EntityLink } from './EntityLink';
import { RichEntityText } from './RichEntityText';
import { SkillMechanicsView } from './SkillMechanicsView';

interface DetailsModalProps {
  hero?: HeroDef;
  initialRef?: EntityRef;
  db: GameDatabase;
  onClose: () => void;
}

export function DetailsModal({ hero, initialRef, db, onClose }: DetailsModalProps) {
  const [activeRef, setActiveRef] = useState<EntityRef>(
    initialRef ?? (hero ? { collection: 'heroes', id: hero.id } : { collection: 'heroes', id: db.heroes[0]?.id ?? '' })
  );

  const entity = resolveEntity(db, activeRef);

  const tabs: Array<{ label: string; ref: EntityRef; icon: string }> = hero
    ? [
        { label: 'Hero', ref: { collection: 'heroes', id: hero.id }, icon: hero.icon },
        {
          label: 'Universe',
          ref: { collection: 'universes', id: hero.universeId },
          icon: db.universes.find((u) => u.id === hero.universeId)?.icon ?? './assets/images/Empty.png',
        },
        {
          label: 'Trait',
          ref: { collection: 'traits', id: hero.traitId },
          icon: db.traits.find((t) => t.id === hero.traitId)?.icon ?? './assets/images/Empty.png',
        },
        {
          label: 'Q · Basic',
          ref: { collection: 'skills', id: hero.qSkillId },
          icon: db.skills.find((s) => s.id === hero.qSkillId)?.icon ?? './assets/images/Empty.png',
        },
        {
          label: 'W · Signature',
          ref: { collection: 'skills', id: hero.wSkillId },
          icon: db.skills.find((s) => s.id === hero.wSkillId)?.icon ?? './assets/images/Empty.png',
        },
        {
          label: 'E · Auxiliary',
          ref: { collection: 'skills', id: hero.eSkillId },
          icon: db.skills.find((s) => s.id === hero.eSkillId)?.icon ?? './assets/images/Empty.png',
        },
        {
          label: 'R · Alternative',
          ref: { collection: 'skills', id: hero.rSkillId },
          icon: db.skills.find((s) => s.id === hero.rSkillId)?.icon ?? './assets/images/Empty.png',
        },
      ]
    : [];

  const getRulesSummary = (): string | null => {
    if (!entity) return null;
    if (activeRef.collection === 'skills' || activeRef.collection === 'traits') {
      return describeSkillOrTrait(entity as SkillDef | TraitDef, db);
    }
    if (
      activeRef.collection === 'buffs' ||
      activeRef.collection === 'barriers' ||
      activeRef.collection === 'items' ||
      activeRef.collection === 'fields'
    ) {
      return describeElement(entity as ElementDef, db);
    }
    return null;
  };

  const rulesSummary = getRulesSummary();

  const referencedEntries = entity
    ? collectEntityReferences(entity, activeRef.collection, db)
    : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-300">
            <BookOpen className="h-4 w-4" />
            <span>{hero ? `${hero.name} — Kit & Lore Inspector` : 'Entity Details'}</span>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {tabs.length > 0 && (
          <div className="flex flex-wrap gap-2 border-b border-slate-800 bg-slate-950/60 px-5 py-3">
            {tabs.map((t) => {
              const isActive = activeRef.collection === t.ref.collection && activeRef.id === t.ref.id;
              return (
                <button
                  key={t.label}
                  onClick={() => setActiveRef(t.ref)}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    isActive
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <img src={resolveAssetUrl(t.icon)} alt={t.label} className="h-5 w-5 rounded object-cover" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {entity ? (
            <>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <img
                  src={resolveAssetUrl(entity.icon)}
                  alt={entity.name}
                  className="h-24 w-24 shrink-0 rounded-2xl border border-slate-700 object-cover shadow-lg"
                />
                <div>
                  <span className="inline-block rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wider text-amber-300">
                    {activeRef.collection.slice(0, -1)}
                  </span>
                  <h2 className="mt-1 text-2xl font-bold text-white">{entity.name}</h2>
                  {entity.title && <p className="text-sm font-medium text-slate-400">{entity.title}</p>}
                  {activeRef.collection === 'heroes' && (
                    <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-300">
                      <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                        Max HP: {(entity as HeroDef).stats.maximumLife}
                      </span>
                      <span className="rounded bg-sky-500/15 px-2 py-0.5 text-sky-300">
                        Speed: {(entity as HeroDef).stats.speed}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {entity.text &&
                (activeRef.collection === 'heroes' || activeRef.collection === 'universes') && (
                  <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-sm leading-relaxed text-slate-200">
                    <RichEntityText
                      text={entity.text}
                      db={db}
                      excludeRef={activeRef}
                      preferredRefs={referencedEntries}
                      onNavigate={(r) => setActiveRef(r)}
                    />
                  </div>
                )}

              {(activeRef.collection === 'skills' || activeRef.collection === 'traits') ? (
                <SkillMechanicsView
                  item={entity as SkillDef | TraitDef}
                  collection={activeRef.collection}
                  db={db}
                  onNavigate={(r) => setActiveRef(r)}
                />
              ) : (
                rulesSummary && (
                  <div className="rounded-xl border border-indigo-500/30 bg-indigo-950/25 p-4">
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
                      Mechanics Breakdown
                    </h4>
                    <div className="font-sans text-xs leading-relaxed text-indigo-100">
                      <RichEntityText
                        text={rulesSummary}
                        db={db}
                        excludeRef={activeRef}
                        preferredRefs={referencedEntries}
                        onNavigate={(r) => setActiveRef(r)}
                      />
                    </div>
                  </div>
                )
              )}

              {entity.text &&
                activeRef.collection !== 'heroes' &&
                activeRef.collection !== 'universes' && (
                  <div className="border-l-2 border-slate-700/80 pl-3 text-xs italic leading-relaxed text-slate-400">
                    <RichEntityText
                      text={entity.text}
                      db={db}
                      excludeRef={activeRef}
                      preferredRefs={referencedEntries}
                      onNavigate={(r) => setActiveRef(r)}
                    />
                  </div>
                )}

              {referencedEntries.length > 0 && (
                <div>
                  <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <LinkIcon className="h-3.5 w-3.5" />
                    Linked Entries (hover for card, click to inspect)
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {referencedEntries.map((lk, idx) => (
                      <EntityLink
                        key={`${lk.collection}-${lk.id}-${idx}`}
                        entityRef={lk}
                        db={db}
                        variant="pill"
                        onNavigate={(r) => setActiveRef(r)}
                      />
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-slate-400">Entry not found in database.</p>
          )}
        </div>
      </div>
    </div>
  );
}
