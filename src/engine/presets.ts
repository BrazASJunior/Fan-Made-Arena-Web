import {
  DEFAULT_BALANCE_CONFIG,
  getBalanceConfig,
  type NumberPresetSpec,
  type PresetKey,
  type PresetTier,
} from './balanceConfig';

export type {
  NumberPresetSpec,
  PresetKey,
  PresetTier,
  PresetTierColor,
} from './balanceConfig';

export const PRIORITY_PRESETS: NumberPresetSpec = DEFAULT_BALANCE_CONFIG.presets.priority;
export const HERO_STARTING_LIFE_PCT_PRESETS: NumberPresetSpec =
  DEFAULT_BALANCE_CONFIG.presets.heroStartingLifePct;
export const HERO_MIN_LIFE_PRESETS: NumberPresetSpec =
  DEFAULT_BALANCE_CONFIG.presets.heroMinLife;
export const DAMAGE_HEAL_PRESETS: NumberPresetSpec = DEFAULT_BALANCE_CONFIG.presets.damageHeal;
export const BARRIER_CHARGES_PRESETS: NumberPresetSpec =
  DEFAULT_BALANCE_CONFIG.presets.barrierCharges;
export const ELEMENT_STACKS_PRESETS: NumberPresetSpec =
  DEFAULT_BALANCE_CONFIG.presets.elementStacks;
export const DURATION_PRESETS: NumberPresetSpec = DEFAULT_BALANCE_CONFIG.presets.duration;
export const CONTROL_TURNS_PRESETS: NumberPresetSpec = DEFAULT_BALANCE_CONFIG.presets.controlTurns;
export const FORCE_POWER_PRESETS: NumberPresetSpec = DEFAULT_BALANCE_CONFIG.presets.forcePower;
export const FORCE_BONUS_PRESETS: NumberPresetSpec = DEFAULT_BALANCE_CONFIG.presets.forceBonus;
export const STATUS_LIFE_PRESETS: NumberPresetSpec = DEFAULT_BALANCE_CONFIG.presets.statusLife;
export const STATUS_SPEED_PRESETS: NumberPresetSpec = DEFAULT_BALANCE_CONFIG.presets.statusSpeed;
export const ACCURACY_PRESETS: NumberPresetSpec = DEFAULT_BALANCE_CONFIG.presets.accuracy;
export const CHANCE_PRESETS: NumberPresetSpec = DEFAULT_BALANCE_CONFIG.presets.chance;
export const HERO_HP_PRESETS: NumberPresetSpec = DEFAULT_BALANCE_CONFIG.presets.heroHp;
export const HERO_SPEED_PRESETS: NumberPresetSpec = DEFAULT_BALANCE_CONFIG.presets.heroSpeed;
export const MINION_HP_PRESETS: NumberPresetSpec = DEFAULT_BALANCE_CONFIG.presets.minionHp;

export function getPresetsFromDb(
  db?: { balanceConfig?: import('./balanceConfig').BalanceConfig } | null
): Record<PresetKey, NumberPresetSpec> {
  return getBalanceConfig(db).presets;
}

/**
 * Converts percentage-based Starting Life preset tiers (e.g. 5/25/50/80/100%)
 * into concrete HP shortcut dots scaled to a character's Maximum Life.
 */
export function buildStartingLifePresetsForMaxHp(
  maxHp: number,
  pctSpec: NumberPresetSpec
): NumberPresetSpec {
  const safeMax = Math.max(1, maxHp);
  const tiers = pctSpec.tiers.map((tier) => {
    const hpVal = Math.max(1, Math.round((safeMax * tier.value) / 100));
    const bal = tier.balancePoints ?? 0;
    const balStr = bal === 0 ? '0 bal' : `${bal > 0 ? '+' : ''}${bal} bal`;
    return {
      ...tier,
      value: hpVal,
      hint: `${tier.hint ?? `${tier.value}%`} · ${hpVal} HP · ${balStr}`,
    };
  }) as [PresetTier, PresetTier, PresetTier, PresetTier, PresetTier];

  return {
    ...pctSpec,
    unit: 'HP',
    min: 1,
    max: safeMax,
    allowNegative: false,
    tiers,
  };
}
