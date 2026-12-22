import React, { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, HelpCircle } from 'lucide-react';
import type { NumberPresetSpec, PresetTierColor } from '../../engine/presets';

interface FieldLabelProps {
  label: string;
  tooltip?: string;
}

export function FieldLabel({ label, tooltip }: FieldLabelProps) {
  const rawId = useId();
  const tooltipId = `field-tip-${rawId.replace(/:/g, '')}`;
  const anchorName = `--anchor-${tooltipId}`;
  const popRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const cancelCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const openTip = () => {
    cancelCloseTimer();
    const el = popRef.current;
    if (!el || el.matches(':popover-open')) return;
    try {
      el.showPopover();
    } catch {
      // Ignore in environments lacking Popover API
    }
  };

  const scheduleCloseTip = () => {
    cancelCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      const el = popRef.current;
      if (!el || !el.matches(':popover-open')) return;
      try {
        el.hidePopover();
      } catch {
        // Ignore in environments lacking Popover API
      }
    }, 120);
  };

  useEffect(() => {
    const el = popRef.current;
    if (!el || !tooltip) return;

    const handleBeforeToggle = () => {
      // Safari fallback: upgrade unsupported popover="hint" to "auto" so click-opened toggletips light-dismiss
      if (el.getAttribute('popover') === 'hint' && el.popover !== 'hint') {
        el.setAttribute('popover', 'auto');
      }
    };

    const handleToggle = (event: Event) => {
      const toggleEvent = event as Event & { newState?: string };
      setIsOpen(toggleEvent.newState === 'open');
    };

    el.addEventListener('beforetoggle', handleBeforeToggle);
    el.addEventListener('toggle', handleToggle);
    return () => {
      cancelCloseTimer();
      el.removeEventListener('beforetoggle', handleBeforeToggle);
      el.removeEventListener('toggle', handleToggle);
    };
  }, [tooltip]);

  const popoverAttr = { popover: 'hint' } as Record<string, string>;

  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
      <span>{label}</span>
      {tooltip && (
        <>
          <button
            type="button"
            popoverTarget={tooltipId}
            popoverTargetAction="toggle"
            aria-label={`Help for ${label}`}
            aria-expanded={isOpen}
            aria-describedby={isOpen ? tooltipId : undefined}
            style={{ anchorName } as React.CSSProperties}
            onPointerEnter={openTip}
            onPointerLeave={scheduleCloseTip}
            onFocus={openTip}
            onBlur={scheduleCloseTip}
            className="inline-flex cursor-help items-center rounded-full text-slate-500 transition hover:text-amber-300 focus-visible:text-amber-300 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400"
          >
            <HelpCircle className="h-3 w-3" />
          </button>
          <div
            ref={popRef}
            id={tooltipId}
            role="tooltip"
            {...popoverAttr}
            style={{ positionAnchor: anchorName } as React.CSSProperties}
            onPointerEnter={cancelCloseTimer}
            onPointerLeave={scheduleCloseTip}
            className="mwg-toggletip max-w-xs rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-left text-[11px] font-normal leading-relaxed text-slate-200 shadow-2xl"
          >
            {tooltip}
          </div>
        </>
      )}
    </span>
  );
}

const DOT_STYLES: Record<PresetTierColor, string> = {
  red: 'bg-rose-500 text-white hover:bg-rose-400',
  yellow: 'bg-amber-400 text-slate-950 hover:bg-amber-300',
  white: 'bg-slate-100 text-slate-950 hover:bg-white',
  green: 'bg-emerald-500 text-slate-950 hover:bg-emerald-400',
  blue: 'bg-sky-500 text-white hover:bg-sky-400',
};

interface QuickNumberInputProps {
  label: string;
  tooltip?: string;
  value: number;
  presets: NumberPresetSpec;
  disabled?: boolean;
  onChange: (next: number) => void;
}

function findNearestTierValue(value: number, presets: NumberPresetSpec): number {
  let best = presets.tiers[2].value;
  let bestDiff = Math.abs(value - best);
  for (const tier of presets.tiers) {
    const diff = Math.abs(value - tier.value);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = tier.value;
    }
  }
  return best;
}

export function QuickNumberInput({
  label,
  tooltip,
  value,
  presets,
  disabled = false,
  onChange,
}: QuickNumberInputProps) {
  const [selectedTierVal, setSelectedTierVal] = useState<number>(() =>
    findNearestTierValue(value, presets)
  );

  const clamp = (n: number): number => {
    let out = n;
    if (presets.min !== undefined) out = Math.max(presets.min, out);
    if (presets.max !== undefined) out = Math.min(presets.max, out);
    if (presets.allowNegative === false && out < 0) out = 0;
    return out;
  };

  const stepAmount = Math.max(1, Math.round(Math.abs(selectedTierVal) * 0.1));

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <FieldLabel label={label} tooltip={tooltip} />

        {/* 5 colored shortcut dots */}
        <div className="flex items-center gap-1" title="Quick preset tiers (10% step based on active dot)">
          {presets.tiers.map((tier) => {
            const isSelected = selectedTierVal === tier.value;
            const isExact = value === tier.value;
            return (
              <button
                key={tier.label}
                type="button"
                disabled={disabled}
                onClick={() => {
                  setSelectedTierVal(tier.value);
                  onChange(clamp(tier.value));
                }}
                aria-label={tier.hint ?? `Preset ${tier.label}: ${tier.value}`}
                title={tier.hint ?? `Preset ${tier.label}: ${tier.value}`}
                className={`h-2.5 w-2.5 rounded-full transition disabled:opacity-40 ${
                  DOT_STYLES[tier.color]
                } ${
                  isExact
                    ? 'ring-2 ring-amber-300 ring-offset-1 ring-offset-slate-900 scale-110'
                    : isSelected
                    ? 'ring-1 ring-white/70'
                    : 'opacity-80 hover:opacity-100 hover:scale-110'
                }`}
              />
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-1">
        <input
          type="number"
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(clamp(Number(e.target.value) || 0))}
          className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-semibold text-white focus:border-amber-400 focus:outline-none disabled:opacity-40"
        />

        <div className="flex flex-col gap-0.5">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(clamp(value + stepAmount))}
            title={`+${stepAmount} (+10% of ${selectedTierVal})`}
            className="flex h-3.5 w-5 items-center justify-center rounded bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-35"
          >
            <ChevronUp className="h-3 w-3" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(clamp(value - stepAmount))}
            title={`-${stepAmount} (-10% of ${selectedTierVal})`}
            className="flex h-3.5 w-5 items-center justify-center rounded bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-35"
          >
            <ChevronDown className="h-3 w-3" />
          </button>
        </div>

        {presets.allowNegative !== false && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(clamp(value * -1))}
            title="Negate value (× -1)"
            className="flex h-7 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 px-1.5 text-[11px] font-bold text-slate-200 hover:border-amber-400 hover:text-amber-300 disabled:opacity-35"
          >
            (-)
          </button>
        )}
      </div>
    </div>
  );
}
