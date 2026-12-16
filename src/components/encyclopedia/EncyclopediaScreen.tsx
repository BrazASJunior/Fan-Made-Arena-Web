import { BookOpen, Boxes, Flame, Layers, Shield, Swords } from 'lucide-react';
import {
  ACTION_TAXONOMY,
  ALL_DENIALS,
  ALL_PROTECTIONS,
  ATOMIC_FORCES,
  CORE_ENTITIES_ENCYCLOPEDIA,
  DENIAL_META,
  FORCE_META,
  GROUP_FORCES,
  PROTECTION_META,
  getBlockingTaxonomy,
} from '../../engine/taxonomy';

export function EncyclopediaScreen() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 pb-12">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6">
        <h1 className="flex items-center gap-2 text-2xl font-extrabold text-white">
          <BookOpen className="h-6 w-6 text-amber-400" />
          Fan-Made Arena Mechanics Encyclopedia
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Complete reference for Heroes, Minions, Elements, glossary verbs, Action Taxonomy, Forces, Denials, and Protections.
        </p>
      </div>

      {/* 1. Core Entities & Element Operations Glossary */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
        <h2 className="mb-2 flex items-center gap-2 text-base font-bold text-emerald-300">
          <Boxes className="h-4 w-4" />
          1. Core Entities & Element Operations Glossary
        </h2>
        <p className="mb-4 text-xs text-slate-400">
          Each entity type has a distinct tactical role and its own rescued glossary verbs for <strong>Add / Remove / Steal / Give Away / Replace</strong>:
        </p>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {CORE_ENTITIES_ENCYCLOPEDIA.map((entry) => (
            <div
              key={entry.key}
              className={`flex flex-col justify-between rounded-xl border p-4 ${entry.accent}`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-extrabold text-white">{entry.title}</h3>
                  <span className="rounded-full bg-black/30 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider">
                    {entry.key}
                  </span>
                </div>
                <p className="mt-0.5 text-xs font-semibold opacity-90">{entry.tagline}</p>
                <p className="mt-2.5 text-xs leading-relaxed text-slate-200">{entry.definingTrait}</p>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">{entry.lifecycle}</p>
              </div>

              {entry.operations.length > 0 && (
                <div className="mt-3 border-t border-white/10 pt-2.5">
                  <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Specific Operations
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {entry.operations.map((op) => (
                      <span
                        key={op.op}
                        title={`${op.op}: ${op.hint}`}
                        className="rounded-md bg-slate-950/80 px-2 py-0.5 text-[11px] font-semibold text-white ring-1 ring-white/10"
                      >
                        {op.label}
                        <span className="ml-1 text-[10px] font-normal text-slate-400">({op.op})</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 2. Action Taxonomy Matrix */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
        <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-amber-300">
          <Swords className="h-4 w-4" />
          2. Action Taxonomy & Counterplay Matrix
        </h2>
        <p className="mb-4 text-xs text-slate-400">
          Every Action has a <strong>Class</strong>, <strong>Subtype</strong>, and <strong>Style</strong>. Plus universal rules: <strong>Sabotage / Hostility</strong> apply to Ally-targeted actions; <strong>Fear / Hiding</strong> apply to Enemy-targeted actions.
        </p>

        <div className="grid gap-4 md:grid-cols-3">
          {(['Attack', 'Technique', 'Ability'] as const).map((cls) => {
            const tax = ACTION_TAXONOMY[cls];
            return (
              <div key={cls} className="rounded-xl border border-slate-700/80 bg-slate-950/70 p-4">
                <h3 className="text-sm font-bold text-white">{cls}</h3>
                <p className="mt-0.5 text-[11px] text-slate-400">{tax.description}</p>
                <div className="mt-3 space-y-2">
                  {tax.types.map((t) =>
                    tax.styles.map((s) => {
                      const { denials, protections } = getBlockingTaxonomy(cls, t, s);
                      return (
                        <div key={`${t}-${s}`} className="rounded-lg border border-slate-800 bg-slate-900 p-2 text-[11px]">
                          <div className="font-semibold text-amber-200">
                            {t} {s} {cls}
                          </div>
                          <div className="mt-1 text-rose-300">Denied: {denials.join(', ')}</div>
                          <div className="text-sky-300">Blocked: {protections.join(', ')}</div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Forces & Scaling Formula */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
        <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-orange-300">
          <Flame className="h-4 w-4" />
          3. The 16 Forces, 5 Groups & Damage/Heal Formula
        </h2>
        <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-950/20 p-3 text-xs text-amber-100">
          <strong>Formula:</strong>{' '}
          <code className="rounded bg-black/40 px-2 py-0.5 text-amber-300">
            Final = floor((Base × (1 + Power / 10) + Bonus - Resistance) × (1 + Vulnerability / 10))
          </code>
          <span className="ml-2 text-slate-300">
            (Dual-force actions sum Power, Bonus, Resistance, and Vulnerability from both forces!)
          </span>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {ATOMIC_FORCES.map((f) => (
            <div key={f} className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold" style={{ color: FORCE_META[f].color }}>
                  {f}
                </span>
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                  {FORCE_META[f].group}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">{FORCE_META[f].description}</p>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {GROUP_FORCES.map((gf) => (
            <span key={gf} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200">
              <strong style={{ color: FORCE_META[gf].color }}>{gf}:</strong> {FORCE_META[gf].description}
            </span>
          ))}
        </div>
      </section>

      {/* 4 & 5. Denials & Protections */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
          <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-rose-300">
            <Shield className="h-4 w-4" />
            4. All 20 Denials (Caster Locks)
          </h2>
          <div className="grid grid-cols-2 gap-2">
            {ALL_DENIALS.map((d) => (
              <div key={d} className="rounded-lg border border-slate-800 bg-slate-950/60 p-2 text-xs">
                <div className="font-bold text-rose-300">{d}</div>
                <div className="text-[11px] text-slate-400">Blocks: {DENIAL_META[d].blocks}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
          <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-sky-300">
            <Shield className="h-4 w-4" />
            5. All 20 Protections (Target Guards)
          </h2>
          <div className="grid grid-cols-2 gap-2">
            {ALL_PROTECTIONS.map((p) => (
              <div key={p} className="rounded-lg border border-slate-800 bg-slate-950/60 p-2 text-xs">
                <div className="font-bold text-sky-300">{p}</div>
                <div className="text-[11px] text-slate-400">Blocks: {PROTECTION_META[p].blocks}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Element Effect Timings */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
        <h2 className="mb-2 flex items-center gap-2 text-base font-bold text-indigo-300">
          <Layers className="h-4 w-4" />
          6. Effect Timings (Instant, Periodic, Modifier & Triggering)
        </h2>
        <div className="grid gap-3 text-xs sm:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="font-bold text-amber-300">Instant</div>
            <p className="mt-1 text-slate-400">Fires immediately when applied or cast (scales by total element stacks).</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="font-bold text-orange-300">Periodic</div>
            <p className="mt-1 text-slate-400">Triggers at the end of every turn while the Element stays active (× stacks).</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="font-bold text-emerald-300">Modifier</div>
            <p className="mt-1 text-slate-400">Applies stat changes when gained and automatically reverses them when the Element fades.</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="font-bold text-indigo-300">Triggering (WHEN → IF → THEN)</div>
            <p className="mt-1 text-slate-400">Reacts dynamically to combat events like dealing damage, breaking barriers, or gaining Max HP.</p>
          </div>
        </div>
      </section>
    </div>
  );
}
