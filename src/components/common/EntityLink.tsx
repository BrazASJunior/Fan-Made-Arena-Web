import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, Sparkles } from 'lucide-react';
import {
  evaluateElementBalance,
  evaluateHeroBalance,
  evaluateMinionBalance,
  evaluateSkillBalance,
  evaluateTraitBalance,
} from '../../engine/balance';
import { describeAction, describeElement, describeSkillOrTrait } from '../../engine/describe';
import {
  COLLECTION_META,
  collectEntityReferences,
  getEntitySubtitle,
  resolveEntity,
} from '../../engine/entityLinks';
import type {
  ElementDef,
  EntityRef,
  FMThingBase,
  GameDatabase,
  HeroDef,
  MinionDef,
  SkillDef,
  TraitDef,
} from '../../types/game';
import { resolveAssetUrl } from '../../utils/assets';

export interface EntityLinkProps {
  entityRef: EntityRef;
  db: GameDatabase;
  label?: string;
  variant?: 'inline' | 'pill';
  onNavigate?: (ref: EntityRef) => void;
  showIcon?: boolean;
  showCollectionBadge?: boolean;
  className?: string;
}

function getEntityBalanceSummary(
  entity: FMThingBase,
  ref: EntityRef,
  db: GameDatabase
): { score: number; verdict: 'underpowered' | 'balanced' | 'overpowered' } | null {
  switch (ref.collection) {
    case 'heroes':
      return evaluateHeroBalance(entity as HeroDef, db);
    case 'skills':
      return evaluateSkillBalance(entity as SkillDef, db);
    case 'traits':
      return evaluateTraitBalance(entity as TraitDef, db);
    case 'buffs':
    case 'barriers':
    case 'items':
    case 'fields':
      return evaluateElementBalance(entity as ElementDef, db);
    case 'minions':
      return evaluateMinionBalance(entity as MinionDef, db);
    default:
      return null;
  }
}

export function EntityLink({
  entityRef,
  db,
  label,
  variant = 'inline',
  onNavigate,
  showIcon = true,
  showCollectionBadge = variant === 'pill',
  className = '',
}: EntityLinkProps) {
  const entity = resolveEntity(db, entityRef);
  const meta = COLLECTION_META[entityRef.collection];

  const anchorRef = useRef<HTMLButtonElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    left: number;
    top: number;
    placeAbove: boolean;
    width: number;
  }>({ left: 16, top: 16, placeAbove: false, width: 340 });

  const clearTimers = () => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  useEffect(() => () => clearTimers(), []);

  const updatePosition = () => {
    const el = anchorRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = Math.min(350, window.innerWidth - 16);
    const spaceBelow = window.innerHeight - rect.bottom;
    const placeAbove = spaceBelow < 270 && rect.top > 260;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const top = placeAbove ? rect.top - 8 : rect.bottom + 8;
    setCoords({ left, top, placeAbove, width });
  };

  const handleEnter = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (open) return;
    openTimerRef.current = window.setTimeout(() => {
      updatePosition();
      setOpen(true);
    }, 140);
  };

  const handleLeave = () => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
    }, 120);
  };

  const cardDetails = useMemo(() => {
    if (!open || !entity) return null;

    const subtitle = getEntitySubtitle(entity, entityRef.collection, db);
    const balance = getEntityBalanceSummary(entity, entityRef, db);
    const linked = collectEntityReferences(entity, entityRef.collection, db).slice(0, 6);

    let mechanics = '';
    if (entityRef.collection === 'skills' || entityRef.collection === 'traits') {
      mechanics = describeSkillOrTrait(entity as SkillDef | TraitDef, db);
    } else if (
      entityRef.collection === 'buffs' ||
      entityRef.collection === 'barriers' ||
      entityRef.collection === 'items' ||
      entityRef.collection === 'fields'
    ) {
      mechanics = describeElement(entity as ElementDef, db);
    } else if (entityRef.collection === 'minions') {
      mechanics = describeAction((entity as MinionDef).action, db);
    }

    return { subtitle, balance, linked, mechanics };
  }, [open, entity, entityRef, db]);

  if (!entity) {
    return (
      <span className="inline-flex items-center rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-xs text-slate-400">
        {label ?? entityRef.id}
      </span>
    );
  }

  const displayLabel = label ?? entity.name;

  const baseStyle =
    variant === 'pill'
      ? `inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${meta.chipClass}`
      : `inline-flex items-center gap-1 rounded border px-1.5 py-[1px] mx-[1px] align-baseline text-[0.9em] font-semibold leading-tight transition cursor-pointer ${meta.chipClass}`;

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        onMouseEnter={handleEnter}
        onMouseLeave={handleLeave}
        onFocus={handleEnter}
        onBlur={handleLeave}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(false);
          onNavigate?.(entityRef);
        }}
        title={`${meta.singular}: ${entity.name}${onNavigate ? ' — Click to open in Database Viewer' : ''}`}
        className={`${baseStyle} ${className}`}
      >
        {showIcon && (
          <img
            src={resolveAssetUrl(entity.icon)}
            alt=""
            className={
              variant === 'pill'
                ? 'h-4 w-4 shrink-0 rounded object-cover'
                : 'h-3.5 w-3.5 shrink-0 rounded-[3px] object-cover'
            }
          />
        )}
        <span className={onNavigate ? 'underline decoration-dotted underline-offset-2' : ''}>
          {displayLabel}
        </span>
        {showCollectionBadge && (
          <span className="rounded bg-black/30 px-1 py-0.2 text-[9px] font-bold uppercase tracking-wider opacity-80">
            {meta.singular}
          </span>
        )}
      </button>

      {open &&
        cardDetails &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            onMouseEnter={() => {
              if (closeTimerRef.current !== null) {
                window.clearTimeout(closeTimerRef.current);
                closeTimerRef.current = null;
              }
            }}
            onMouseLeave={handleLeave}
            style={{
              position: 'fixed',
              left: coords.left,
              top: coords.top,
              width: coords.width,
              transform: coords.placeAbove ? 'translateY(-100%)' : undefined,
              zIndex: 9999,
            }}
            className={`rounded-xl border bg-slate-950/95 p-3.5 shadow-2xl ring-1 ring-white/10 backdrop-blur-md ${meta.cardAccentClass}`}
          >
            {/* Header */}
            <div className="flex items-start gap-3">
              <img
                src={resolveAssetUrl(entity.icon)}
                alt={entity.name}
                className="h-12 w-12 shrink-0 rounded-xl border border-slate-700 object-cover"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${meta.badgeClass}`}
                  >
                    {meta.singular}
                  </span>
                  {cardDetails.balance && (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        cardDetails.balance.verdict === 'balanced'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : cardDetails.balance.verdict === 'underpowered'
                          ? 'bg-sky-500/20 text-sky-300'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {cardDetails.balance.score >= 0
                        ? `+${cardDetails.balance.score}`
                        : cardDetails.balance.score}{' '}
                      bal
                    </span>
                  )}
                </div>
                <div className="mt-0.5 truncate text-sm font-bold text-white">{entity.name}</div>
                {entity.title && (
                  <div className="truncate text-[11px] text-slate-400">{entity.title}</div>
                )}
                <div className="mt-0.5 text-[10px] text-slate-400">{cardDetails.subtitle}</div>
              </div>
            </div>

            {/* Hero / Universe Bio */}
            {entity.text &&
              (entityRef.collection === 'heroes' || entityRef.collection === 'universes') && (
                <p className="mt-2.5 line-clamp-4 whitespace-pre-line text-xs leading-relaxed text-slate-200">
                  {entity.text}
                </p>
              )}

            {/* Discreet Flavor Text */}
            {entity.text &&
              entityRef.collection !== 'heroes' &&
              entityRef.collection !== 'universes' && (
                <p className="mt-2.5 line-clamp-3 border-l-2 border-slate-700/80 pl-2 whitespace-pre-line text-[11px] italic leading-relaxed text-slate-400">
                  {entity.text}
                </p>
              )}

            {/* Mechanics Preview */}
            {cardDetails.mechanics && (
              <div className="mt-2.5 rounded-lg border border-indigo-500/30 bg-indigo-950/30 p-2">
                <div className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                  <Sparkles className="h-3 w-3" />
                  Mechanics
                </div>
                <pre className="max-h-28 overflow-y-auto whitespace-pre-wrap font-sans text-[11px] leading-snug text-indigo-100">
                  {cardDetails.mechanics}
                </pre>
              </div>
            )}

            {/* Linked entities mini-chips */}
            {cardDetails.linked.length > 0 && (
              <div className="mt-2.5 flex flex-wrap items-center gap-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Refs:
                </span>
                {cardDetails.linked.map((subRef) => {
                  const sub = resolveEntity(db, subRef);
                  if (!sub) return null;
                  const subMeta = COLLECTION_META[subRef.collection];
                  return (
                    <span
                      key={`${subRef.collection}:${subRef.id}`}
                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] ${subMeta.badgeClass}`}
                    >
                      {sub.name}
                    </span>
                  );
                })}
              </div>
            )}

            {/* Footer CTA */}
            {onNavigate && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen(false);
                  onNavigate(entityRef);
                }}
                className="mt-2.5 flex w-full items-center justify-between border-t border-slate-800 pt-2 text-[11px] font-semibold text-amber-300 hover:text-amber-200"
              >
                <span>Open in Database Viewer</span>
                <ExternalLink className="h-3 w-3" />
              </button>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
