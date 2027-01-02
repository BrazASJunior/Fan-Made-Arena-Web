export type PresetTierColor = 'red' | 'yellow' | 'white' | 'green' | 'blue';

export interface PresetTier {
  label: string;
  value: number;
  color: PresetTierColor;
  hint?: string;
  /** Speed adverb used in skill/action descriptions (primarily for Priority presets). */
  adverb?: string;
  /** Balance points anchor corresponding to this preset tier (primarily for Priority presets). */
  balancePoints?: number;
}

export interface NumberPresetSpec {
  title: string;
  unit?: string;
  tiers: [PresetTier, PresetTier, PresetTier, PresetTier, PresetTier];
  allowNegative?: boolean;
  min?: number;
  max?: number;
}

export type PresetKey =
  | 'priority'
  | 'heroStartingLifePct'
  | 'heroMinLife'
  | 'damageHeal'
  | 'barrierCharges'
  | 'elementStacks'
  | 'duration'
  | 'controlTurns'
  | 'forcePower'
  | 'forceBonus'
  | 'statusLife'
  | 'statusSpeed'
  | 'statusMomentum'
  | 'accuracy'
  | 'chance'
  | 'heroHp'
  | 'heroSpeed'
  | 'minionHp';

export const ALL_PRESET_KEYS: PresetKey[] = [
  'priority',
  'heroStartingLifePct',
  'heroMinLife',
  'damageHeal',
  'barrierCharges',
  'elementStacks',
  'duration',
  'controlTurns',
  'forcePower',
  'forceBonus',
  'statusLife',
  'statusSpeed',
  'statusMomentum',
  'accuracy',
  'chance',
  'heroHp',
  'heroSpeed',
  'minionHp',
];

export interface RawBalanceWeights {
  damagePerPoint: number;
  healPerPoint: number;
  dualForceMultiplier: number;
  denialTurnWeight: number;
  denialUniversalMultiplier: number;
  denialClassWideMultiplier: number;
  protectionTurnWeight: number;
  protectionUniversalMultiplier: number;
  protectionClassWideMultiplier: number;
  powerVulnerabilityWeight: number;
  bonusResistanceWeight: number;
  criticalForceWeightMultiplier: number;
  statusMaxLifeWeight: number;
  statusCurrentLifeWeight: number;
  statusMinLifeWeight: number;
  statusSpeedWeight: number;
  statusMomentumWeight: number;
  barrierPerCharge: number;
  barrierElementExtraFactor: number;
  stackDiminishingFactor: number;
  maxStackMultiplier: number;
  stealMultiplier: number;
  removeMultiplier: number;
  selfHarmDrawbackFactor: number;
  targetScopeSingle: number;
  targetScopeTeamAll: number;
  targetScopeTeamMinions: number;
  targetScopeBattlefieldAll: number;
}

export interface NestedBalanceWeights {
  skillBaseline: number;
  traitBaseline: number;
  verdictThreshold: number;
  talentCommonBudget: number;
  decisionVersatilityBonus: number;
  periodicPerTurnFactor: number;
  permanentPeriodicTurns: number;
  modifierPerTurnFactor: number;
  permanentModifierFactor: number;
  triggerPerTurnFactor: number;
  permanentTriggerFactor: number;
  stackableBonus: number;
  uniqueDiscountFactor: number;
  minConditionLikelihood: number;
  heroBaseHp: number;
  heroHpWeight: number;
  heroBaseSpeed: number;
  heroSpeedWeight: number;
  minionHpWeight: number;
  minionMaxHpDeltaWeight: number;
  minionSpeedWeight: number;
  minionActionMultiplier: number;
}

export interface BalanceConfig {
  version: number;
  presets: Record<PresetKey, NumberPresetSpec>;
  raw: RawBalanceWeights;
  nested: NestedBalanceWeights;
}

export const DEFAULT_BALANCE_CONFIG: BalanceConfig = {
  version: 2,
  presets: {
    priority: {
      title: 'Action Casting Time (ATB)',
      unit: 'cast',
      tiers: [
        { label: '1', value: 2000, color: 'red', hint: 'Massive Cast (2000)', adverb: 'After a massive windup', balancePoints: -100 },
        { label: '2', value: 1000, color: 'yellow', hint: 'Heavy Cast (1000)', adverb: 'Slowly', balancePoints: -25 },
        { label: '3', value: 500, color: 'white', hint: 'Normal Cast (500)', adverb: '', balancePoints: 0 },
        { label: '4', value: 250, color: 'green', hint: 'Quick Cast (250)', adverb: 'Quickly', balancePoints: 25 },
        { label: '5', value: 0, color: 'blue', hint: 'Instant (0)', adverb: 'Instantly', balancePoints: 100 },
      ],
      allowNegative: false,
      min: 0,
    },
    damageHeal: {
      title: 'Damage / Heal Intensity',
      unit: 'HP',
      tiers: [
        { label: '1', value: 5, color: 'red', hint: 'Chip (5)' },
        { label: '2', value: 10, color: 'yellow', hint: 'Light (10)' },
        { label: '3', value: 20, color: 'white', hint: 'Standard (20)' },
        { label: '4', value: 35, color: 'green', hint: 'Heavy (35)' },
        { label: '5', value: 60, color: 'blue', hint: 'Massive (60)' },
      ],
      allowNegative: true,
    },
    barrierCharges: {
      title: 'Barrier Shield Charges',
      unit: 'Shield',
      tiers: [
        { label: '1', value: 10, color: 'red', hint: 'Fragile Shield (10)' },
        { label: '2', value: 20, color: 'yellow', hint: 'Light Shield (20)' },
        { label: '3', value: 35, color: 'white', hint: 'Standard Shield (35)' },
        { label: '4', value: 55, color: 'green', hint: 'Fortified Shield (55)' },
        { label: '5', value: 80, color: 'blue', hint: 'Aegis Shield (80)' },
      ],
      allowNegative: false,
      min: 1,
    },
    elementStacks: {
      title: 'Element Stacks Applied',
      unit: 'stacks',
      tiers: [
        { label: '1', value: 1, color: 'red', hint: '1 Stack' },
        { label: '2', value: 2, color: 'yellow', hint: '2 Stacks' },
        { label: '3', value: 3, color: 'white', hint: '3 Stacks' },
        { label: '4', value: 5, color: 'green', hint: '5 Stacks' },
        { label: '5', value: 10, color: 'blue', hint: '10 Stacks' },
      ],
      allowNegative: false,
      min: 1,
    },
    duration: {
      title: 'Element Duration (Turns)',
      unit: 'turns',
      tiers: [
        { label: '1', value: 1, color: 'red', hint: '1 Turn' },
        { label: '2', value: 2, color: 'yellow', hint: '2 Turns' },
        { label: '3', value: 3, color: 'white', hint: '3 Turns' },
        { label: '4', value: 5, color: 'green', hint: '5 Turns' },
        { label: '5', value: 8, color: 'blue', hint: '8 Turns' },
      ],
      allowNegative: false,
      min: 0,
    },
    controlTurns: {
      title: 'Denial / Protection Duration',
      unit: 'turns',
      tiers: [
        { label: '1', value: 1, color: 'red', hint: 'Brief (1 Turn)' },
        { label: '2', value: 2, color: 'yellow', hint: 'Short (2 Turns)' },
        { label: '3', value: 3, color: 'white', hint: 'Standard (3 Turns)' },
        { label: '4', value: 4, color: 'green', hint: 'Long (4 Turns)' },
        { label: '5', value: 6, color: 'blue', hint: 'Lockdown (6 Turns)' },
      ],
      allowNegative: true,
    },
    forcePower: {
      title: 'Force Power / Vulnerability',
      unit: '%',
      tiers: [
        { label: '1', value: 10, color: 'red', hint: '+10% Scaling (1.1x / 0.91x)' },
        { label: '2', value: 25, color: 'yellow', hint: '+25% Scaling (1.25x / 0.8x)' },
        { label: '3', value: 50, color: 'white', hint: '+50% Scaling (1.5x / 0.67x)' },
        { label: '4', value: 100, color: 'green', hint: '+100% Scaling (2.0x / 0.5x)' },
        { label: '5', value: 200, color: 'blue', hint: '+200% Scaling (3.0x / 0.33x)' },
      ],
      allowNegative: true,
    },
    forceBonus: {
      title: 'Force Potential / Resistance',
      unit: 'pts',
      tiers: [
        { label: '1', value: 10, color: 'red', hint: 'Minor (10 -> +1.0 flat / +10% Crit)' },
        { label: '2', value: 25, color: 'yellow', hint: 'Low (25 -> +2.5 flat / +25% Crit)' },
        { label: '3', value: 50, color: 'white', hint: 'Standard (50 -> +5.0 flat / +50% Crit)' },
        { label: '4', value: 100, color: 'green', hint: 'High (100 -> +10.0 flat / +100% Crit)' },
        { label: '5', value: 200, color: 'blue', hint: 'Extreme (200 -> +20.0 flat / +200% Crit)' },
      ],
      allowNegative: true,
    },
    statusLife: {
      title: 'Status Life Adjustment',
      unit: 'HP',
      tiers: [
        { label: '1', value: 5, color: 'red', hint: 'Tiny (5 HP)' },
        { label: '2', value: 10, color: 'yellow', hint: 'Minor (10 HP)' },
        { label: '3', value: 20, color: 'white', hint: 'Standard (20 HP)' },
        { label: '4', value: 40, color: 'green', hint: 'Large (40 HP)' },
        { label: '5', value: 80, color: 'blue', hint: 'Massive (80 HP)' },
      ],
      allowNegative: true,
    },
    statusSpeed: {
      title: 'Status Speed Adjustment',
      unit: 'SPD',
      tiers: [
        { label: '1', value: 10, color: 'red', hint: 'Slight (+10 Speed)' },
        { label: '2', value: 25, color: 'yellow', hint: 'Moderate (+25 Speed)' },
        { label: '3', value: 50, color: 'white', hint: 'Fast (+50 Speed)' },
        { label: '4', value: 100, color: 'green', hint: 'Very Fast (+100 Speed)' },
        { label: '5', value: 200, color: 'blue', hint: 'Hyper (+200 Speed)' },
      ],
      allowNegative: true,
    },
    statusMomentum: {
      title: 'Momentum Adjustment (ATB / World Clock)',
      unit: 'ATB',
      tiers: [
        { label: '1', value: 50, color: 'red', hint: 'Nudge (50 ATB)' },
        { label: '2', value: 150, color: 'yellow', hint: 'Small Shift (150 ATB)' },
        { label: '3', value: 300, color: 'white', hint: 'Medium Shift (300 ATB)' },
        { label: '4', value: 500, color: 'green', hint: 'Half Bar (500 ATB)' },
        { label: '5', value: 1000, color: 'blue', hint: 'Full Turn Bar (1000 ATB)' },
      ],
      allowNegative: true,
    },
    accuracy: {
      title: 'Effect Accuracy (%)',
      unit: '%',
      tiers: [
        { label: '1', value: 25, color: 'red', hint: 'Unreliable (25%)' },
        { label: '2', value: 50, color: 'yellow', hint: 'Coinflip (50%)' },
        { label: '3', value: 75, color: 'white', hint: 'Good (75%)' },
        { label: '4', value: 90, color: 'green', hint: 'High (90%)' },
        { label: '5', value: 100, color: 'blue', hint: 'Guaranteed (100%)' },
      ],
      allowNegative: false,
      min: 1,
      max: 100,
    },
    chance: {
      title: 'Include Chance / Pool Weight',
      unit: '%',
      tiers: [
        { label: '1', value: 10, color: 'red', hint: 'Rare (10)' },
        { label: '2', value: 25, color: 'yellow', hint: 'Low (25)' },
        { label: '3', value: 50, color: 'white', hint: 'Half (50)' },
        { label: '4', value: 75, color: 'green', hint: 'Likely (75)' },
        { label: '5', value: 100, color: 'blue', hint: 'Always (100)' },
      ],
      allowNegative: false,
      min: 0,
    },
    heroHp: {
      title: 'Hero Base Health Points',
      unit: 'HP',
      tiers: [
        { label: '1', value: 60, color: 'red', hint: 'Fragile (60 HP)' },
        { label: '2', value: 80, color: 'yellow', hint: 'Squishy (80 HP)' },
        { label: '3', value: 100, color: 'white', hint: 'Standard (100 HP)' },
        { label: '4', value: 130, color: 'green', hint: 'Bruiser (130 HP)' },
        { label: '5', value: 180, color: 'blue', hint: 'Juggernaut (180 HP)' },
      ],
      allowNegative: true,
    },
    heroStartingLifePct: {
      title: 'Starting / Current Life (% of Max HP)',
      unit: '%',
      tiers: [
        { label: '1', value: 5, color: 'red', hint: 'Critical (5%)', balancePoints: -95 },
        { label: '2', value: 25, color: 'yellow', hint: 'Wounded (25%)', balancePoints: -70 },
        { label: '3', value: 50, color: 'white', hint: 'Half HP (50%)', balancePoints: -45 },
        { label: '4', value: 80, color: 'green', hint: 'Bruised (80%)', balancePoints: -18 },
        { label: '5', value: 100, color: 'blue', hint: 'Full HP (100% · Default)', balancePoints: 0 },
      ],
      allowNegative: false,
      min: 1,
      max: 100,
    },
    heroMinLife: {
      title: 'Minimum Life / Death Threshold',
      unit: 'HP',
      tiers: [
        { label: '1', value: 50, color: 'red', hint: 'Fragile (+50 HP)', balancePoints: -65 },
        { label: '2', value: 10, color: 'yellow', hint: 'Early Death (+10 HP)', balancePoints: -15 },
        { label: '3', value: 0, color: 'white', hint: 'Standard (0 HP)', balancePoints: 0 },
        { label: '4', value: -25, color: 'green', hint: 'Resilient (-25 HP)', balancePoints: 35 },
        { label: '5', value: -100, color: 'blue', hint: 'Undying (-100 HP)', balancePoints: 120 },
      ],
      allowNegative: true,
    },
    heroSpeed: {
      title: 'Character Base Speed',
      unit: 'SPD',
      tiers: [
        { label: '1', value: 50, color: 'red', hint: 'Lumbering (50 · 0.5x)' },
        { label: '2', value: 80, color: 'yellow', hint: 'Heavy (80 · 0.8x)' },
        { label: '3', value: 100, color: 'white', hint: 'Standard (100 · 1.0x)' },
        { label: '4', value: 125, color: 'green', hint: 'Agile (125 · 1.25x)' },
        { label: '5', value: 160, color: 'blue', hint: 'Blinding (160 · 1.6x)' },
      ],
      allowNegative: false,
      min: 1,
    },
    minionHp: {
      title: 'Minion Health Points',
      unit: 'HP',
      tiers: [
        { label: '1', value: 5, color: 'red', hint: 'Swarm (5 HP)' },
        { label: '2', value: 15, color: 'yellow', hint: 'Light (15 HP)' },
        { label: '3', value: 25, color: 'white', hint: 'Standard (25 HP)' },
        { label: '4', value: 45, color: 'green', hint: 'Tough (45 HP)' },
        { label: '5', value: 75, color: 'blue', hint: 'Elite (75 HP)' },
      ],
      allowNegative: true,
    },
  },
  raw: {
    damagePerPoint: 3.0,
    healPerPoint: 2.8,
    dualForceMultiplier: 1.12,
    denialTurnWeight: 18,
    denialUniversalMultiplier: 1.35,
    denialClassWideMultiplier: 1.2,
    protectionTurnWeight: 14,
    protectionUniversalMultiplier: 1.35,
    protectionClassWideMultiplier: 1.2,
    powerVulnerabilityWeight: 1.5,
    bonusResistanceWeight: 1.5,
    criticalForceWeightMultiplier: 0.9,
    statusMaxLifeWeight: 1.5,
    statusCurrentLifeWeight: 1.5,
    statusMinLifeWeight: 1.5,
    statusSpeedWeight: 1.5,
    statusMomentumWeight: 0.15,
    barrierPerCharge: 2.6,
    barrierElementExtraFactor: 0.4,
    stackDiminishingFactor: 0.45,
    maxStackMultiplier: 3.0,
    stealMultiplier: 1.45,
    removeMultiplier: 0.9,
    selfHarmDrawbackFactor: 0.85,
    targetScopeSingle: 1.0,
    targetScopeTeamAll: 2.2,
    targetScopeTeamMinions: 1.5,
    targetScopeBattlefieldAll: 1.4,
  },
  nested: {
    skillBaseline: -60,
    traitBaseline: -40,
    verdictThreshold: 15,
    talentCommonBudget: 25,
    decisionVersatilityBonus: 8,
    periodicPerTurnFactor: 0.85,
    permanentPeriodicTurns: 6.5,
    modifierPerTurnFactor: 0.45,
    permanentModifierFactor: 3.2,
    triggerPerTurnFactor: 0.45,
    permanentTriggerFactor: 2.8,
    stackableBonus: 6,
    uniqueDiscountFactor: 0.9,
    minConditionLikelihood: 0.12,
    heroBaseHp: 100,
    heroHpWeight: 1.5,
    heroBaseSpeed: 100,
    heroSpeedWeight: 1.5,
    minionHpWeight: 1.1,
    minionMaxHpDeltaWeight: 0.35,
    minionSpeedWeight: 0.75,
    minionActionMultiplier: 1.4,
  },
};

export function createDefaultBalanceConfig(): BalanceConfig {
  return structuredClone(DEFAULT_BALANCE_CONFIG);
}

export function normalizeBalanceConfig(partial?: Partial<BalanceConfig> | null): BalanceConfig {
  const base = createDefaultBalanceConfig();
  if (!partial || (partial.version ?? 1) < base.version) return base;

  const presets = { ...base.presets };
  if (partial.presets) {
    for (const key of ALL_PRESET_KEYS) {
      const incoming = partial.presets[key];
      if (!incoming) continue;
      const def = base.presets[key];
      const tiers = def.tiers.map((dt, i) => ({
        ...dt,
        ...(incoming.tiers?.[i] ?? {}),
      })) as [PresetTier, PresetTier, PresetTier, PresetTier, PresetTier];
      presets[key] = {
        ...def,
        ...incoming,
        tiers,
      };
    }
  }

  return {
    version: partial.version ?? base.version,
    presets,
    raw: { ...base.raw, ...(partial.raw ?? {}) },
    nested: { ...base.nested, ...(partial.nested ?? {}) },
  };
}

export function getBalanceConfig(db?: { balanceConfig?: BalanceConfig } | null): BalanceConfig {
  return db?.balanceConfig ? db.balanceConfig : DEFAULT_BALANCE_CONFIG;
}
