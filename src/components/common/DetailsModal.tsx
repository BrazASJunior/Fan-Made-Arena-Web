import { useState } from 'react';
import { BookOpen, Link as LinkIcon, X } from 'lucide-react';
import { describeElement, describeSkillOrTrait } from '../../engine/describe';
import type {
  ElementDef,
  EntityCollection,
  EntityRef,
  FMThingBase,
  GameDatabase,
  HeroDef,
  SkillDef,
  TraitDef,
} from '../../types/game';

interface DetailsModalProps {
  hero?: HeroDef;
  initialRef?: EntityRef;
  db: GameDatabase;
  onClose: () => void;
}

function resolveEntity(db: GameDatabase, ref: EntityRef): FMThingBase | undefined {
  return (db[ref.collection] as FMThingBase[]).find((x) => x.id === ref.id);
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
          label: 'Q',
          ref: { collection: 'skills', id: hero.qSkillId },
          icon: db.skills.find((s) => s.id === hero.qSkillId)?.icon ?? './assets/images/Empty.png',
        },
        {
          label: 'W',
          ref: { collection: 'skills', id: hero.wSkillId },
          icon: db.skills.find((s) => s.id === hero.wSkillId)?.icon ?? './assets/images/Empty.png',
        },
        {
          label: 'E',
          ref: { collection: 'skills', id: hero.eSkillId },
          icon: db.skills.find((s) => s.id === hero.eSkillId)?.icon ?? './assets/images/Empty.png',
        },
        {
          label: 'R',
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

  const collectRefLabel = (col: EntityCollection, id: string) => {
    const found = resolveEntity(db, { collection: col, id });
    return found ? { name: found.name, icon: found.icon } : { name: id, icon: './assets/images/Empty.png' };
  };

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
                  <img src={t.icon} alt={t.label} className="h-5 w-5 rounded object-cover" />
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
                  src={entity.icon || './assets/images/Empty.png'}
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

              {entity.text && (
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-sm leading-relaxed text-slate-200 whitespace-pre-line">
                  {entity.text}
                </div>
              )}

              {rulesSummary && (
                <div className="rounded-xl border border-indigo-500/30 bg-indigo-950/25 p-4">
                  <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
                    Mechanics Breakdown
                  </h4>
                  <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-indigo-100">
                    {rulesSummary}
                  </pre>
                </div>
              )}

              {entity.links && entity.links.length > 0 && (
                <div>
                  <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <LinkIcon className="h-3.5 w-3.5" />
                    Linked Entries (click to inspect)
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {entity.links.map((lk, idx) => {
                      const info = collectRefLabel(lk.collection, lk.id);
                      return (
                        <button
                          key={`${lk.collection}-${lk.id}-${idx}`}
                          onClick={() => setActiveRef(lk)}
                          className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-teal-300 hover:border-teal-400 hover:bg-slate-800"
                        >
                          <img src={info.icon} alt={info.name} className="h-5 w-5 rounded object-cover" />
                          <span>{info.name}</span>
                        </button>
                      );
                    })}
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
