import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Sparkles } from 'lucide-react';
import {
  buildSkillDescriptionModel,
  type DescribedActionNode,
  type DescribedEffectNode,
} from '../../engine/describe';
import { collectEntityReferences } from '../../engine/entityLinks';
import { resolveActionIcon } from '../../engine/decisions';
import type { EntityRef, GameDatabase, SkillDef, TraitDef } from '../../types/game';
import { resolveAssetUrl } from '../../utils/assets';
import { RichEntityText } from './RichEntityText';

interface SkillMechanicsViewProps {
  item: SkillDef | TraitDef;
  collection: 'skills' | 'traits';
  db: GameDatabase;
  onNavigate?: (ref: EntityRef) => void;
  compact?: boolean;
  defaultExpanded?: boolean;
}

function BalancePill({ score, verdict }: { score: number; verdict: 'underpowered' | 'balanced' | 'overpowered' }) {
  const cls =
    verdict === 'underpowered'
      ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
      : verdict === 'overpowered'
      ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
  return (
    <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${cls}`}>
      {score >= 0 ? `+${score}` : score}
    </span>
  );
}

function NestedEffectRow({
  node,
  action,
  db,
  ownerRef,
  preferredRefs,
  onNavigate,
}: {
  node: DescribedEffectNode;
  action: DescribedActionNode['action'];
  db: GameDatabase;
  ownerRef: EntityRef;
  preferredRefs: EntityRef[];
  onNavigate?: (ref: EntityRef) => void;
}) {
  const [open, setOpen] = useState(false);
  const fx = node.effect;

  return (
    <div className="rounded-lg border border-slate-800/90 bg-slate-900/75">
      <div className="flex items-start justify-between gap-2 px-2.5 py-1.5 text-xs">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="mt-0.5 shrink-0 text-slate-400 hover:text-white"
          title={open ? 'Hide raw effect parameters' : 'Show raw effect parameters'}
        >
          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </button>

        <div className="min-w-0 flex-1 text-slate-200 leading-relaxed">
          <RichEntityText
            text={node.summary}
            db={db}
            excludeRef={ownerRef}
            preferredRefs={preferredRefs}
            onNavigate={onNavigate}
          />
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span
            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
              node.chanceMode === 'OR'
                ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                : 'bg-slate-800 text-slate-300'
            }`}
            title={
              node.chanceMode === 'OR'
                ? `OR Weighted Pool (${node.sharePct}% share)`
                : `Independent Effect (${node.sharePct}% chance)`
            }
          >
            {node.chanceMode} {node.sharePct}%
          </span>
          <BalancePill score={node.balance.score} verdict={node.balance.verdict} />
        </div>
      </div>

      {open && (
        <div className="border-t border-slate-800/80 bg-slate-950/70 px-3 py-2 text-[11px] text-slate-400">
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
            <div>
              <span className="text-slate-500">Type / Class:</span>{' '}
              <span className="text-slate-200">{fx.type} · {fx.classification}</span>
            </div>
            <div>
              <span className="text-slate-500">Order / Priority:</span>{' '}
              <span className="text-slate-200">
                #{fx.order} · {fx.absolutePriority ? `Abs ${fx.priority}` : `+${fx.priority}`}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Accuracy:</span>{' '}
              <span className="text-slate-200">{fx.accuracy}%</span>
            </div>
            <div>
              <span className="text-slate-500">Action → Effect Target:</span>{' '}
              <span className="text-slate-200">{action.target} → {fx.target}</span>
            </div>
            <div>
              <span className="text-slate-500">Effective Target:</span>{' '}
              <span className="text-slate-200">{node.effectiveTargetLabel}</span>
            </div>
            <div>
              <span className="text-slate-500">Raw Weight:</span>{' '}
              <span className="text-slate-200">{node.balance.breakdown[0]?.label ?? `${node.balance.score}`}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function SkillMechanicsView({
  item,
  collection,
  db,
  onNavigate,
  compact = false,
  defaultExpanded = false,
}: SkillMechanicsViewProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const ownerRef: EntityRef = useMemo(
    () => ({ collection, id: item.id }),
    [collection, item.id]
  );
  const preferredRefs = useMemo(
    () => collectEntityReferences(item, collection, db),
    [item, collection, db]
  );
  const model = useMemo(
    () => buildSkillDescriptionModel(item, db, collection === 'skills'),
    [item, db, collection]
  );

  const totalEffects = model.actions.reduce((acc, a) => acc + a.effects.length, 0);

  return (
    <div className="space-y-2.5">
      {/* Classification Header + Fluid Summary */}
      <div
        className={`rounded-xl border border-indigo-500/30 bg-indigo-950/25 ${
          compact ? 'p-3' : 'p-4'
        }`}
      >
        <div className="mb-2 flex items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-indigo-300" />
            {model.sharedClassification ? (
              <span className="rounded-md border border-indigo-400/30 bg-indigo-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-200">
                {model.sharedClassification.label}
              </span>
            ) : model.actions.length > 1 ? (
              <span className="rounded-md border border-indigo-400/30 bg-indigo-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-200">
                Multi-Action Kit ({model.actions.length})
              </span>
            ) : null}

            {model.sharedPriority && (
              <span
                className="rounded-md border border-slate-700 bg-slate-900/80 px-2 py-0.5 text-[10px] font-semibold text-slate-300"
                title={
                  model.sharedSequenceCount && model.sharedSequenceCount > 1
                    ? `${model.sharedSequenceCount} sequential casts × ${model.sharedPriority.priority} ATB cast time (${model.sharedSequenceCount * model.sharedPriority.priority} total)`
                    : `ATB Casting Time ${model.sharedPriority.priority}`
                }
              >
                {model.sharedSequenceCount && model.sharedSequenceCount > 1
                  ? `${model.sharedSequenceCount}× · ${model.sharedPriority.priority} cast`
                  : `Cast ${model.sharedPriority.priority}`}
                {model.sharedPriority.adverb ? ` · ${model.sharedPriority.adverb}` : ''}
              </span>
            )}
          </div>

          {model.actions.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-label={
                expanded
                  ? 'Hide Action & Effect Details'
                  : `Show Action & Effect Details (${model.actions.length} action(s), ${totalEffects} effect(s))`
              }
              title={
                expanded
                  ? 'Hide Action & Effect Details'
                  : `Show Action & Effect Details (${model.actions.length} action(s), ${totalEffects} effect(s))`
              }
              className="shrink-0 rounded-md p-1 text-slate-400 transition hover:bg-slate-800/80 hover:text-indigo-200"
            >
              {expanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>

        <div className="text-xs leading-relaxed text-indigo-100">
          <RichEntityText
            text={model.summaryText}
            db={db}
            excludeRef={ownerRef}
            preferredRefs={preferredRefs}
            onNavigate={onNavigate}
          />
        </div>
      </div>

      {/* Collapsible Nested Actions -> Effects Drawer */}
      {expanded && model.actions.length > 0 && (
        <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
          {model.actions.map((da, idx) => (
            <div
              key={da.action.id || idx}
              className="rounded-xl border border-slate-800 bg-slate-900/70 p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <img
                    src={resolveAssetUrl(resolveActionIcon(da.action, item))}
                    alt=""
                    className="h-6 w-6 rounded border border-slate-700 object-cover"
                  />
                  <span className="text-xs font-bold text-white">
                    {da.action.name || `Action ${idx + 1}`}
                  </span>
                  {da.decisionLabel && (
                    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                      {da.decisionLabel}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                  <span className="rounded border border-slate-800 bg-slate-950 px-2 py-0.5 text-slate-300">
                    {da.classificationLabel}
                  </span>
                  <span className="rounded border border-slate-800 bg-slate-950 px-2 py-0.5 text-slate-300">
                    {da.sequenceCount > 1 ? `${da.sequenceCount}× · ${da.priority} cast` : `Cast ${da.priority}`}
                  </span>
                  <span className="rounded border border-slate-800 bg-slate-950 px-2 py-0.5 text-slate-400">
                    {da.action.caster} → {da.action.target}
                  </span>
                  <BalancePill score={da.balance.score} verdict={da.balance.verdict} />
                </div>
              </div>

              <div className="mt-2 space-y-1.5">
                {da.effects.map((node, eIdx) => (
                  <NestedEffectRow
                    key={node.effect.id || eIdx}
                    node={node}
                    action={da.action}
                    db={db}
                    ownerRef={ownerRef}
                    preferredRefs={preferredRefs}
                    onNavigate={onNavigate}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
