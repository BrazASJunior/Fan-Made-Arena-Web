export type PresetTierColor = 'red' | 'yellow' | 'white' | 'green' | 'blue';

export interface PresetTier {
  label: string;
  value: number;
  color: PresetTierColor;
  hint?: string;
}

export interface NumberPresetSpec {
  tiers: [PresetTier, PresetTier, PresetTier, PresetTier, PresetTier];
  allowNegative?: boolean;
  min?: number;
  max?: number;
}

export const PRIORITY_PRESETS: NumberPresetSpec = {
  tiers: [
    { label: '1', value: 10, color: 'red', hint: 'Extreme Slow (10) · -100 bal' },
    { label: '2', value: 50, color: 'yellow', hint: 'Slow (50) · -25 bal' },
    { label: '3', value: 100, color: 'white', hint: 'Common (100) · 0 bal' },
    { label: '4', value: 200, color: 'green', hint: 'Fast (200) · +25 bal' },
    { label: '5', value: 500, color: 'blue', hint: 'Extreme Fast (500) · +100 bal' },
  ],
  allowNegative: false,
  min: 0,
};

export const DAMAGE_HEAL_PRESETS: NumberPresetSpec = {
  tiers: [
    { label: '1', value: 5, color: 'red', hint: 'Chip (5)' },
    { label: '2', value: 10, color: 'yellow', hint: 'Light (10)' },
    { label: '3', value: 20, color: 'white', hint: 'Standard (20)' },
    { label: '4', value: 35, color: 'green', hint: 'Heavy (35)' },
    { label: '5', value: 60, color: 'blue', hint: 'Massive (60)' },
  ],
  allowNegative: true,
};

export const BARRIER_CHARGES_PRESETS: NumberPresetSpec = {
  tiers: [
    { label: '1', value: 10, color: 'red', hint: 'Fragile Shield (10)' },
    { label: '2', value: 20, color: 'yellow', hint: 'Light Shield (20)' },
    { label: '3', value: 35, color: 'white', hint: 'Standard Shield (35)' },
    { label: '4', value: 55, color: 'green', hint: 'Fortified Shield (55)' },
    { label: '5', value: 80, color: 'blue', hint: 'Aegis Shield (80)' },
  ],
  allowNegative: false,
  min: 1,
};

export const ELEMENT_STACKS_PRESETS: NumberPresetSpec = {
  tiers: [
    { label: '1', value: 1, color: 'red', hint: '1 Stack' },
    { label: '2', value: 2, color: 'yellow', hint: '2 Stacks' },
    { label: '3', value: 3, color: 'white', hint: '3 Stacks' },
    { label: '4', value: 5, color: 'green', hint: '5 Stacks' },
    { label: '5', value: 10, color: 'blue', hint: '10 Stacks' },
  ],
  allowNegative: false,
  min: 1,
};

export const DURATION_PRESETS: NumberPresetSpec = {
  tiers: [
    { label: '1', value: 1, color: 'red', hint: '1 Turn' },
    { label: '2', value: 2, color: 'yellow', hint: '2 Turns' },
    { label: '3', value: 3, color: 'white', hint: '3 Turns' },
    { label: '4', value: 5, color: 'green', hint: '5 Turns' },
    { label: '5', value: 8, color: 'blue', hint: '8 Turns' },
  ],
  allowNegative: false,
  min: 0,
};

export const CONTROL_TURNS_PRESETS: NumberPresetSpec = {
  tiers: [
    { label: '1', value: 1, color: 'red', hint: 'Brief (1 Turn)' },
    { label: '2', value: 2, color: 'yellow', hint: 'Short (2 Turns)' },
    { label: '3', value: 3, color: 'white', hint: 'Standard (3 Turns)' },
    { label: '4', value: 4, color: 'green', hint: 'Long (4 Turns)' },
    { label: '5', value: 6, color: 'blue', hint: 'Lockdown (6 Turns)' },
  ],
  allowNegative: true,
};

export const FORCE_POWER_PRESETS: NumberPresetSpec = {
  tiers: [
    { label: '1', value: 1, color: 'red', hint: '+10% Scaling (1)' },
    { label: '2', value: 2, color: 'yellow', hint: '+20% Scaling (2)' },
    { label: '3', value: 3, color: 'white', hint: '+30% Scaling (3)' },
    { label: '4', value: 5, color: 'green', hint: '+50% Scaling (5)' },
    { label: '5', value: 10, color: 'blue', hint: '+100% Scaling (10)' },
  ],
  allowNegative: true,
};

export const FORCE_BONUS_PRESETS: NumberPresetSpec = {
  tiers: [
    { label: '1', value: 2, color: 'red', hint: 'Minor (+2)' },
    { label: '2', value: 5, color: 'yellow', hint: 'Low (+5)' },
    { label: '3', value: 10, color: 'white', hint: 'Standard (+10)' },
    { label: '4', value: 15, color: 'green', hint: 'High (+15)' },
    { label: '5', value: 25, color: 'blue', hint: 'Extreme (+25)' },
  ],
  allowNegative: true,
};

export const STATUS_LIFE_PRESETS: NumberPresetSpec = {
  tiers: [
    { label: '1', value: 5, color: 'red', hint: 'Tiny (5 HP)' },
    { label: '2', value: 10, color: 'yellow', hint: 'Minor (10 HP)' },
    { label: '3', value: 20, color: 'white', hint: 'Standard (20 HP)' },
    { label: '4', value: 40, color: 'green', hint: 'Large (40 HP)' },
    { label: '5', value: 80, color: 'blue', hint: 'Massive (80 HP)' },
  ],
  allowNegative: true,
};

export const STATUS_SPEED_PRESETS: NumberPresetSpec = {
  tiers: [
    { label: '1', value: 1, color: 'red', hint: 'Slight (+1 Speed)' },
    { label: '2', value: 2, color: 'yellow', hint: 'Moderate (+2 Speed)' },
    { label: '3', value: 4, color: 'white', hint: 'Fast (+4 Speed)' },
    { label: '4', value: 7, color: 'green', hint: 'Very Fast (+7 Speed)' },
    { label: '5', value: 12, color: 'blue', hint: 'Hyper (+12 Speed)' },
  ],
  allowNegative: true,
};

export const ACCURACY_PRESETS: NumberPresetSpec = {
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
};

export const CHANCE_PRESETS: NumberPresetSpec = {
  tiers: [
    { label: '1', value: 10, color: 'red', hint: 'Rare (10)' },
    { label: '2', value: 25, color: 'yellow', hint: 'Low (25)' },
    { label: '3', value: 50, color: 'white', hint: 'Half (50)' },
    { label: '4', value: 75, color: 'green', hint: 'Likely (75)' },
    { label: '5', value: 100, color: 'blue', hint: 'Always (100)' },
  ],
  allowNegative: false,
  min: 0,
};

export const HERO_HP_PRESETS: NumberPresetSpec = {
  tiers: [
    { label: '1', value: 60, color: 'red', hint: 'Fragile (60 HP)' },
    { label: '2', value: 80, color: 'yellow', hint: 'Squishy (80 HP)' },
    { label: '3', value: 100, color: 'white', hint: 'Standard (100 HP)' },
    { label: '4', value: 130, color: 'green', hint: 'Bruiser (130 HP)' },
    { label: '5', value: 180, color: 'blue', hint: 'Juggernaut (180 HP)' },
  ],
  allowNegative: true,
};

export const HERO_SPEED_PRESETS: NumberPresetSpec = {
  tiers: [
    { label: '1', value: -3, color: 'red', hint: 'Lumbering (-3)' },
    { label: '2', value: -1, color: 'yellow', hint: 'Heavy (-1)' },
    { label: '3', value: 0, color: 'white', hint: 'Standard (0)' },
    { label: '4', value: 2, color: 'green', hint: 'Agile (+2)' },
    { label: '5', value: 5, color: 'blue', hint: 'Blinding (+5)' },
  ],
  allowNegative: true,
};

export const MINION_HP_PRESETS: NumberPresetSpec = {
  tiers: [
    { label: '1', value: 5, color: 'red', hint: 'Swarm (5 HP)' },
    { label: '2', value: 15, color: 'yellow', hint: 'Light (15 HP)' },
    { label: '3', value: 25, color: 'white', hint: 'Standard (25 HP)' },
    { label: '4', value: 45, color: 'green', hint: 'Tough (45 HP)' },
    { label: '5', value: 75, color: 'blue', hint: 'Elite (75 HP)' },
  ],
  allowNegative: true,
};
