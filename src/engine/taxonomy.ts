import type { SeededRng } from './rng';
import type {
  ActionClass,
  ActionStyle,
  ActionType,
  AtomicForce,
  Denial,
  DynamicElementSelector,
  EffectType,
  ElementChanger,
  Force,
  GroupForce,
  Protection,
  SpecialForce,
  StatForceKey,
  StatusKey,
  TargetResolver,
  TriggerEvent,
} from '../types/game';

export const ATOMIC_FORCES: AtomicForce[] = [
  'Slashing',
  'Piercing',
  'Shocking',
  'Crushing',
  'Fire',
  'Water',
  'Earth',
  'Air',
  'Flesh',
  'Frost',
  'Grass',
  'Lightning',
  'Dark',
  'Holy',
  'Arcane',
  'Soul',
  'Emotional',
  'Mental',
  'Chemical',
  'Sound',
];

export const GROUP_FORCES: GroupForce[] = [
  'Physical',
  'Elemental',
  'Natural',
  'Mystical',
  'Sensory',
  'All',
];

export const SPECIAL_FORCES: SpecialForce[] = ['Critical'];

export const STAT_FORCE_KEYS: StatForceKey[] = [...ATOMIC_FORCES, ...SPECIAL_FORCES];

export const ALL_FORCES: Force[] = [...ATOMIC_FORCES, ...GROUP_FORCES, ...SPECIAL_FORCES, 'RandomAtomic'];

export const FORCE_META: Record<
  Force,
  { group: GroupForce | 'All' | 'Special'; color: string; bg: string; description: string }
> = {
  Slashing: { group: 'Physical', color: '#f87171', bg: 'bg-red-500/15', description: 'Bladed & cutting strikes' },
  Piercing: { group: 'Physical', color: '#fb923c', bg: 'bg-orange-500/15', description: 'Puncturing & precision strikes' },
  Shocking: { group: 'Physical', color: '#facc15', bg: 'bg-yellow-500/15', description: 'Heavy blunt force' },
  Crushing: { group: 'Physical', color: '#a8a29e', bg: 'bg-stone-500/15', description: 'Pressure' },
  Fire: { group: 'Elemental', color: '#f97316', bg: 'bg-orange-600/20', description: 'Scorching flame & heat' },
  Water: { group: 'Elemental', color: '#38bdf8', bg: 'bg-sky-500/15', description: 'Tidal currents, torrents & depth' },
  Earth: { group: 'Elemental', color: '#d97706', bg: 'bg-amber-700/20', description: 'Sand, stone & gems' },
  Air: { group: 'Elemental', color: '#bae6fd', bg: 'bg-sky-300/15', description: 'Gales, vacuum, sky & clouds' },
  Flesh: { group: 'Natural', color: '#fb7185', bg: 'bg-rose-500/15', description: 'Biological tissue, blood & cells' },
  Frost: { group: 'Natural', color: '#67e8f9', bg: 'bg-cyan-400/15', description: 'Freezing ice & chill' },
  Grass: { group: 'Natural', color: '#4ade80', bg: 'bg-green-500/15', description: 'Living flora, spores & verdant growth' },
  Lightning: { group: 'Natural', color: '#fde047', bg: 'bg-yellow-400/15', description: 'Thunder, electricity & plasma' },
  Dark: { group: 'Mystical', color: '#a78bfa', bg: 'bg-violet-500/20', description: 'Shadow, void & profane' },
  Holy: { group: 'Mystical', color: '#fef08a', bg: 'bg-amber-300/15', description: 'Light, divine & sacred' },
  Arcane: { group: 'Mystical', color: '#60a5fa', bg: 'bg-blue-500/15', description: 'Pure raw mana, unknown & mystery' },
  Soul: { group: 'Mystical', color: '#e879f9', bg: 'bg-fuchsia-500/20', description: 'Spirit, ghost & ethereal' },
  Emotional: { group: 'Sensory', color: '#f43f5e', bg: 'bg-rose-500/15', description: 'Moral, feelings & social bonds' },
  Mental: { group: 'Sensory', color: '#f472b6', bg: 'bg-pink-500/15', description: 'Psychic, intellectual & thought' },
  Chemical: { group: 'Sensory', color: '#a3e635', bg: 'bg-lime-500/15', description: 'Acid, toxins & alchemy' },
  Sound: { group: 'Sensory', color: '#22d3ee', bg: 'bg-cyan-500/15', description: 'Waves, music & noise' },
  Physical: { group: 'All', color: '#f87171', bg: 'bg-red-500/15', description: 'All Physical: Slashing, Piercing, Shocking, Crushing' },
  Elemental: { group: 'All', color: '#fb923c', bg: 'bg-orange-500/15', description: 'All Elemental: Fire, Water, Earth, Air' },
  Natural: { group: 'All', color: '#4ade80', bg: 'bg-green-500/15', description: 'All Natural: Flesh, Frost, Grass, Lightning' },
  Mystical: { group: 'All', color: '#c084fc', bg: 'bg-purple-500/15', description: 'All Mystical: Dark, Holy, Arcane, Soul' },
  Sensory: { group: 'All', color: '#2dd4bf', bg: 'bg-teal-500/15', description: 'All Sensory: Emotional, Mental, Chemical, Sound' },
  All: { group: 'All', color: '#f1f5f9', bg: 'bg-slate-400/20', description: 'All 20 Atomic Forces simultaneously (excludes Critical)' },
  Critical: {
    group: 'Special',
    color: '#fbbf24',
    bg: 'bg-amber-400/20',
    description:
      'Critical Strike Force (outside All): Potential = +1% crit chance (+100% guarantees Crit + Over-Crit), Resistance = -1% crit chance, Power/Vulnerability = +1% crit bonus damage (base +50%; +100 Power = +150% crit bonus).',
  },
  RandomAtomic: {
    group: 'Special',
    color: '#f472b6',
    bg: 'bg-pink-500/15',
    description:
      'Random Atomic Force: picks one of the 20 atomic forces at execution time.',
  },
};

export function expandForce(force: Force): StatForceKey[] {
  switch (force) {
    case 'Physical':
      return ['Slashing', 'Piercing', 'Shocking', 'Crushing'];
    case 'Elemental':
      return ['Fire', 'Water', 'Earth', 'Air'];
    case 'Natural':
      return ['Flesh', 'Frost', 'Grass', 'Lightning'];
    case 'Mystical':
      return ['Dark', 'Holy', 'Arcane', 'Soul'];
    case 'Sensory':
      return ['Emotional', 'Mental', 'Chemical', 'Sound'];
    case 'All':
      return [...ATOMIC_FORCES];
    case 'Critical':
      return ['Critical'];
    case 'RandomAtomic':
      return ['Slashing'];
    default:
      return [force];
  }
}

export function resolveForceAtRuntime(force: Force, rng?: SeededRng): Force {
  if (force === 'RandomAtomic') {
    const idx = rng ? rng.rangeInt(0, ATOMIC_FORCES.length - 1) : 0;
    return ATOMIC_FORCES[idx] ?? 'Slashing';
  }
  return force;
}

export const ACTION_TAXONOMY: Record<
  ActionClass,
  {
    types: [ActionType, ActionType];
    styles: [ActionStyle, ActionStyle];
    description: string;
  }
> = {
  Attack: {
    types: ['Armed', 'Unarmed'],
    styles: ['Melee', 'Ranged'],
    description: 'Direct offensive strikes using weapons or body.',
  },
  Technique: {
    types: ['Own', 'External'],
    styles: ['Movement', 'Command'],
    description: 'Tactical maneuvers, positioning, evasion, and leadership.',
  },
  Ability: {
    types: ['Harmful', 'Harmless'],
    styles: ['Magic', 'Morphing'],
    description: 'Supernatural spells, transformations, and arcane effects.',
  },
};

export interface TaxonomyRuleInfo {
  denials: Denial[];
  protections: Protection[];
}

/**
 * Exact 1:1 port of Character.cs projectAction / beTargetedByAction rules.
 */
export function getBlockingTaxonomy(
  actionClass: ActionClass,
  actionType: ActionType,
  actionStyle: ActionStyle
): TaxonomyRuleInfo {
  const denials: Denial[] = [];
  const protections: Protection[] = [];

  if (actionClass === 'Attack') {
    denials.push('Sleep', 'Stun', 'Paralysis');
    denials.push(actionType === 'Armed' ? 'Disarm' : 'Exhaustion');
    denials.push(actionStyle === 'Melee' ? 'Hurling' : 'Blindness');

    protections.push('Refuge', 'Incorporeal', 'Block');
    protections.push(actionType === 'Armed' ? 'Parry' : 'Dodge');
    protections.push(actionStyle === 'Melee' ? 'Retreat' : 'Wall');
  } else if (actionClass === 'Technique') {
    denials.push('Sleep', 'Madness', 'KnockDown');
    denials.push(actionType === 'Own' ? 'Daze' : 'Isolation');
    denials.push(actionStyle === 'Movement' ? 'Root' : 'Demoralization');

    protections.push('Refuge', 'Banishment', 'Preparation');
    protections.push(actionType === 'Own' ? 'Watch' : 'PreInformation');
    protections.push(actionStyle === 'Movement' ? 'Settlement' : 'Insurgency');
  } else {
    denials.push('Madness', 'Stun', 'Despair');
    denials.push(actionType === 'Harmful' ? 'Pacification' : 'Taunt');
    denials.push(actionStyle === 'Magic' ? 'Silence' : 'Freeze');

    protections.push('Banishment', 'Incorporeal', 'Nullification');
    protections.push(actionType === 'Harmful' ? 'Love' : 'Hate');
    protections.push(actionStyle === 'Magic' ? 'Ward' : 'Stability');
  }

  return { denials, protections };
}

export const DENIAL_META: Record<
  Denial,
  { blocks: string; verbInf: string; verbPast: string }
> = {
  Disarm: { blocks: 'Armed Attacks', verbInf: 'to disarm', verbPast: 'disarmed' },
  Exhaustion: { blocks: 'Unarmed Attacks', verbInf: 'to exhaust', verbPast: 'exhausted' },
  Hurling: { blocks: 'Melee Attacks', verbInf: 'to hurl', verbPast: 'hurled' },
  Blindness: { blocks: 'Ranged Attacks', verbInf: 'to blind', verbPast: 'blinded' },
  Paralysis: { blocks: 'All Attacks', verbInf: 'to paralyze', verbPast: 'paralyzed' },
  Isolation: { blocks: 'External Techniques', verbInf: 'to isolate', verbPast: 'isolated' },
  Daze: { blocks: 'Own Techniques', verbInf: 'to daze', verbPast: 'dazed' },
  Root: { blocks: 'Movement Techniques', verbInf: 'to root', verbPast: 'rooted' },
  Demoralization: { blocks: 'Command Techniques', verbInf: 'to demoralize', verbPast: 'demoralized' },
  KnockDown: { blocks: 'All Techniques', verbInf: 'to knock down', verbPast: 'knocked down' },
  Silence: { blocks: 'Magic Abilities', verbInf: 'to silence', verbPast: 'silenced' },
  Freeze: { blocks: 'Morphing Abilities', verbInf: 'to freeze', verbPast: 'frozen' },
  Pacification: { blocks: 'Harmful Abilities', verbInf: 'to pacify', verbPast: 'pacified' },
  Taunt: { blocks: 'Harmless Abilities', verbInf: 'to taunt', verbPast: 'taunted' },
  Despair: { blocks: 'All Abilities', verbInf: 'to despair', verbPast: 'despaired' },
  Sleep: { blocks: 'Attacks & Techniques', verbInf: 'to numb', verbPast: 'numbed' },
  Madness: { blocks: 'Techniques & Abilities', verbInf: 'to madden', verbPast: 'maddened' },
  Stun: { blocks: 'Attacks & Abilities', verbInf: 'to stun', verbPast: 'stunned' },
  Sabotage: { blocks: 'Actions on Allies', verbInf: 'to sabotage', verbPast: 'sabotaged' },
  Fear: { blocks: 'Actions on Enemies', verbInf: 'to fear', verbPast: 'feared' },
};

export const PROTECTION_META: Record<
  Protection,
  { blocks: string }
> = {
  Parry: { blocks: 'Armed Attacks' },
  Dodge: { blocks: 'Unarmed Attacks' },
  Retreat: { blocks: 'Melee Attacks' },
  Wall: { blocks: 'Ranged Attacks' },
  Block: { blocks: 'All Attacks' },
  PreInformation: { blocks: 'External Techniques' },
  Watch: { blocks: 'Own Techniques' },
  Settlement: { blocks: 'Movement Techniques' },
  Insurgency: { blocks: 'Command Techniques' },
  Preparation: { blocks: 'All Techniques' },
  Ward: { blocks: 'Magic Abilities' },
  Stability: { blocks: 'Morphing Abilities' },
  Love: { blocks: 'Harmful Abilities' },
  Hate: { blocks: 'Harmless Abilities' },
  Nullification: { blocks: 'All Abilities' },
  Refuge: { blocks: 'Attacks & Techniques' },
  Banishment: { blocks: 'Techniques & Abilities' },
  Incorporeal: { blocks: 'Attacks & Abilities' },
  Hostility: { blocks: 'Actions from Allies' },
  Hiding: { blocks: 'Actions from Enemies' },
};

export const ALL_DENIALS: Denial[] = Object.keys(DENIAL_META) as Denial[];
export const ALL_PROTECTIONS: Protection[] = Object.keys(PROTECTION_META) as Protection[];

export const STATUS_KEYS: Array<{ key: StatusKey; label: string }> = [
  { key: 'Maximum_Life', label: 'Maximum Life' },
  { key: 'Current_Life', label: 'Current Life' },
  { key: 'Minimum_Life', label: 'Minimum Life' },
  { key: 'Speed', label: 'Speed' },
  { key: 'Momentum', label: 'Momentum (ATB / Cast / Turn Clock)' },
];

export const ELEMENT_CHANGERS: Array<{
  op: ElementChanger;
  label: string;
  hint: string;
}> = [
  { op: 'Add', label: 'Add', hint: 'Increase or apply' },
  { op: 'Remove', label: 'Remove', hint: 'Subtract, dispel, or destroy' },
  { op: 'Steal', label: 'Steal', hint: 'Take from target and give to caster' },
  { op: 'GiveAway', label: 'Give Away', hint: 'Transfer from caster to target' },
  { op: 'Replace', label: 'Replace / Set', hint: 'Overwrite value or transform minion' },
  { op: 'Swap', label: 'Swap', hint: 'Exchange between target and caster' },
  { op: 'Convert', label: 'Convert', hint: 'Transform primary stat into secondary stat' },
  { op: 'Invert', label: 'Invert', hint: 'Multiply current stat by -1' },
  { op: 'Reverse', label: 'Reverse', hint: 'Flip opposing stat (e.g. Power ↔ Vulnerability)' },
];

export const TARGET_RESOLVERS: Array<{ value: TargetResolver; label: string; group: string }> = [
  { value: 'Self', label: 'Self (Effect Caster)', group: 'Direct' },
  { value: 'Aim', label: 'Selected Aim', group: 'Direct' },
  { value: 'Caster', label: 'Action Caster', group: 'Direct' },
  { value: 'TriggerCaster', label: 'Trigger Event Caster', group: 'Trigger' },
  { value: 'TriggerTarget', label: 'Trigger Event Target', group: 'Trigger' },
  { value: 'StoredTarget', label: 'Stored Target', group: 'Trigger' },
  { value: 'LinkPartner', label: 'Linked Partner (Holder ↔ Master)', group: 'Trigger' },
  { value: 'Master', label: 'Minion Master (Summoner)', group: 'Minion' },
  { value: 'World', label: 'World (Turn Clock / Time)', group: 'Environment' },
  { value: 'All', label: 'All Living Characters', group: 'Area' },
  { value: 'AllAllies', label: 'All Allies', group: 'Area' },
  { value: 'AllFoes', label: 'All Enemies', group: 'Area' },
  { value: 'AllHeroes', label: 'All Heroes', group: 'Area' },
  { value: 'AllAlliedHeroes', label: 'All Allied Heroes', group: 'Area' },
  { value: 'AllEnemyHeroes', label: 'All Enemy Heroes', group: 'Area' },
  { value: 'AllMinions', label: 'All Minions', group: 'Area' },
  { value: 'AllAlliedMinions', label: 'All Allied Minions', group: 'Area' },
  { value: 'AllEnemyMinions', label: 'All Enemy Minions', group: 'Area' },
  { value: 'Random', label: 'Random Character', group: 'Random' },
  { value: 'RandomAlly', label: 'Random Ally', group: 'Random' },
  { value: 'RandomFoe', label: 'Random Enemy', group: 'Random' },
  { value: 'RandomHero', label: 'Random Hero', group: 'Random' },
  { value: 'RandomAlliedHero', label: 'Random Allied Hero', group: 'Random' },
  { value: 'RandomEnemyHero', label: 'Random Enemy Hero', group: 'Random' },
  { value: 'RandomMinion', label: 'Random Minion', group: 'Random' },
  { value: 'RandomAlliedMinion', label: 'Random Allied Minion', group: 'Random' },
  { value: 'RandomEnemyMinion', label: 'Random Enemy Minion', group: 'Random' },
];

export const DYNAMIC_SELECTORS: Array<{ value: DynamicElementSelector; label: string }> = [
  { value: 'Static', label: 'Specific Entity' },
  { value: 'RandomOnDatabase', label: 'Random from Database' },
  { value: 'RandomOnTarget', label: 'Random on Target' },
  { value: 'RandomDebuffOnTarget', label: 'Random Debuff on Target' },
  { value: 'NewestDebuffOnTarget', label: 'Newest Debuff on Target' },
  { value: 'OldestDebuffOnTarget', label: 'Oldest Debuff on Target' },
  { value: 'NewestOnTarget', label: 'Newest on Target' },
  { value: 'OldestOnTarget', label: 'Oldest on Target' },
  { value: 'StrongestOnTarget', label: 'Strongest on Target' },
  { value: 'WeakestOnTarget', label: 'Weakest on Target' },
  { value: 'LongestOnTarget', label: 'Longest Duration on Target' },
  { value: 'ShortestOnTarget', label: 'Shortest Duration on Target' },
  { value: 'StoredInTarget', label: 'Stored in Target' },
  { value: 'StoredInTargetByDecision', label: 'Stored in Target (by Decision #)' },
  { value: 'RandomOnCaster', label: 'Random on Caster' },
  { value: 'RandomDebuffOnCaster', label: 'Random Debuff on Caster' },
  { value: 'NewestDebuffOnCaster', label: 'Newest Debuff on Caster' },
  { value: 'OldestDebuffOnCaster', label: 'Oldest Debuff on Caster' },
  { value: 'NewestOnCaster', label: 'Newest on Caster' },
  { value: 'OldestOnCaster', label: 'Oldest on Caster' },
  { value: 'StrongestOnCaster', label: 'Strongest on Caster' },
  { value: 'WeakestOnCaster', label: 'Weakest on Caster' },
  { value: 'LongestOnCaster', label: 'Longest Duration on Caster' },
  { value: 'ShortestOnCaster', label: 'Shortest Duration on Caster' },
  { value: 'StoredInCaster', label: 'Stored in Caster' },
  { value: 'StoredInCasterByDecision', label: 'Stored in Caster (by Decision #)' },
];

export const TRIGGER_GROUPS: Array<{
  group: string;
  events: Array<{ event: TriggerEvent; label: string }>;
}> = [
  {
    group: 'Combat & Actions (Active — When Holder Acts)',
    events: [
      { event: 'ActionGenerating', label: 'Turn Start (Generating Actions)' },
      { event: 'ProjectingAction', label: 'When Projecting an Action (Before Checks)' },
      { event: 'Acting', label: 'When Acting Successfully' },
      { event: 'DealingLifeDamage', label: 'When Dealing Life Damage' },
      { event: 'DealingBarrierDamage', label: 'When Dealing Barrier Damage' },
      { event: 'BreakingBarrier', label: 'When Breaking a Barrier' },
      { event: 'Healing', label: 'When Healing' },
      { event: 'CriticalHitting', label: 'When Landing a Critical' },
      { event: 'CastStarting', label: 'When Starting an ATB Cast' },
      { event: 'HeroKilling', label: 'When Killing a Hero' },
      { event: 'MinionKilling', label: 'When Killing a Minion' },
      { event: 'CounteredByDenial', label: 'When Countered by Denial' },
      { event: 'CounteredByProtection', label: 'When Countered by Protection' },
    ],
  },
  {
    group: 'Combat & Actions (Passive — When Holder is Targeted)',
    events: [
      { event: 'BeingProjected', label: 'When Targeted by Incoming Action (Before Checks)' },
      { event: 'BeingTargeted', label: 'When Hit by an Action' },
      { event: 'TakingLifeDamage', label: 'When Taking Life Damage' },
      { event: 'TakingBarrierDamage', label: 'When Barrier Takes Damage' },
      { event: 'TakingBarrierBreaking', label: 'When Own Barrier Breaks' },
      { event: 'BeingHealed', label: 'When Being Healed' },
      { event: 'BeingOverhealed', label: 'When Overhealed (Heal or Drain Overflow)' },
      { event: 'BeingCriticallyHit', label: 'When Critically Hit / Affected' },
      { event: 'MitigatingDamage', label: 'When Mitigating / Preventing Damage' },
      { event: 'CastInterrupted', label: 'When Own ATB Cast Is Interrupted' },
      { event: 'HeroDying', label: 'When Hero Dies' },
      { event: 'MinionDying', label: 'When Minion Dies' },
      { event: 'SavedByDenial', label: 'When Saved by Caster Denial' },
      { event: 'SavedByProtection', label: 'When Saved by Own Protection' },
    ],
  },
  {
    group: 'Stats, Denials & Protections (Active / Passive)',
    events: [
      { event: 'Statusing', label: 'When Changing Status (Active)' },
      { event: 'BeingStatused', label: 'When Status Changes (Passive)' },
      { event: 'Denying', label: 'When Applying Denial (Active)' },
      { event: 'BeingDenied', label: 'When Receiving Denial (Passive)' },
      { event: 'Protecting', label: 'When Granting Protection (Active)' },
      { event: 'BeingProtected', label: 'When Receiving Protection (Passive)' },
      { event: 'Powering', label: 'When Changing Power (Active)' },
      { event: 'BeingPowered', label: 'When Power Changes (Passive)' },
      { event: 'Resisting', label: 'When Changing Resistance (Active)' },
      { event: 'BeingResisted', label: 'When Resistance Changes (Passive)' },
      { event: 'Vulnerabiliting', label: 'When Changing Vulnerability (Active)' },
      { event: 'BeingVulnerabilited', label: 'When Vulnerability Changes (Passive)' },
      { event: 'Bonusing', label: 'When Changing Potential (Active)' },
      { event: 'BeingBonused', label: 'When Potential Changes (Passive)' },
    ],
  },
  {
    group: 'Elements & Minions (Active / Passive)',
    events: [
      { event: 'Applying', label: 'When Applying Buff' },
      { event: 'GettingApplied', label: 'When Buff Applied to Self' },
      { event: 'Dispelling', label: 'When Dispelling Buff' },
      { event: 'GettingDispelled', label: 'When Buff Dispelled' },
      { event: 'Absorbing', label: 'When Absorbing Buff' },
      { event: 'GettingAbsorbed', label: 'When Buff Absorbed' },
      { event: 'Expelling', label: 'When Expelling Buff' },
      { event: 'GettingExpelled', label: 'When Buff Expelled' },
      { event: 'Building', label: 'When Building Barrier' },
      { event: 'GettingBuilt', label: 'When Barrier Built on Self' },
      { event: 'Detaching', label: 'When Detaching Barrier' },
      { event: 'GettingDetached', label: 'When Barrier Detached' },
      { event: 'Replacing', label: 'When Stealing/Replacing Barrier' },
      { event: 'GettingReplaced', label: 'When Barrier Replaced' },
      { event: 'Transferring', label: 'When Transferring Barrier' },
      { event: 'GettingTransferred', label: 'When Barrier Transferred' },
      { event: 'Creating', label: 'When Creating Item' },
      { event: 'GettingCreated', label: 'When Item Created on Self' },
      { event: 'Breaking', label: 'When Breaking Item' },
      { event: 'GettingBroken', label: 'When Item Broken' },
      { event: 'Stealing', label: 'When Stealing Item' },
      { event: 'GettingStolen', label: 'When Item Stolen' },
      { event: 'Giving', label: 'When Giving Item' },
      { event: 'Receiving', label: 'When Receiving Item' },
      { event: 'Stablishing', label: 'When Establishing Field' },
      { event: 'Destroying', label: 'When Destroying Field' },
      { event: 'Claiming', label: 'When Claiming Field' },
      { event: 'Passing', label: 'When Passing Field' },
      { event: 'Spawning', label: 'When Spawning Minion' },
      { event: 'Unsummoning', label: 'When Unsummoning Minion' },
      { event: 'Transforming', label: 'When Transforming Minion' },
      { event: 'Expiring', label: 'When Element Expires Naturally' },
    ],
  },
];

export interface OperationOption {
  op: ElementChanger;
  label: string;
  hint: string;
}

export const ELEMENT_OPERATION_LABELS: Record<
  'Buff' | 'Barrier' | 'Item' | 'Field' | 'Minion',
  Array<OperationOption>
> = {
  Buff: [
    { op: 'Add', label: 'Apply', hint: 'Apply buff stacks to the target' },
    { op: 'Remove', label: 'Dispel', hint: 'Remove buff from the target' },
    { op: 'Steal', label: 'Absorb', hint: 'Take buff from target onto caster' },
    { op: 'GiveAway', label: 'Expel', hint: 'Transfer buff from caster to target' },
  ],
  Barrier: [
    { op: 'Add', label: 'Build', hint: 'Build barrier shield points on the target' },
    { op: 'Remove', label: 'Detach', hint: 'Remove barrier from the target' },
    { op: 'Steal', label: 'Replace', hint: 'Steal/relocate barrier from target onto caster' },
    { op: 'GiveAway', label: 'Transfer', hint: 'Transfer barrier from caster to target' },
  ],
  Item: [
    { op: 'Add', label: 'Create', hint: 'Create everlasting item on the target' },
    { op: 'Remove', label: 'Break', hint: 'Break and destroy item on the target' },
    { op: 'Steal', label: 'Steal', hint: 'Steal item from target onto caster' },
    { op: 'GiveAway', label: 'Give', hint: 'Give item from caster to target' },
  ],
  Field: [
    { op: 'Add', label: 'Establish', hint: 'Establish global field affecting all characters' },
    { op: 'Remove', label: 'Destroy', hint: 'Destroy active global field' },
    { op: 'Steal', label: 'Claim', hint: 'Claim ownership of active field for caster' },
    { op: 'GiveAway', label: 'Pass', hint: 'Pass ownership of active field to target' },
  ],
  Minion: [
    { op: 'Add', label: 'Spawn', hint: 'Spawn a new allied minion into the arena' },
    { op: 'Remove', label: 'Unsummon', hint: 'Dismiss and remove target minion' },
    { op: 'Steal', label: 'Enslave', hint: 'Seize control of enemy minion for caster' },
    { op: 'GiveAway', label: 'Bind', hint: 'Hand minion control to target character' },
    { op: 'Replace', label: 'Transform', hint: 'Transform target minion into another Minion type' },
  ],
};

export function getOperationOptionsForEffectType(type: EffectType): OperationOption[] {
  if (type === 'Buff' || type === 'Barrier' || type === 'Item' || type === 'Field' || type === 'Minion') {
    return ELEMENT_OPERATION_LABELS[type];
  }
  if (type === 'Status') {
    return ELEMENT_CHANGERS.filter((c) => c.op !== 'Reverse');
  }
  if (type === 'Denial' || type === 'Protection') {
    return ELEMENT_CHANGERS.map((c) =>
      c.op === 'Reverse'
        ? {
            op: c.op,
            label: 'Reverse',
            hint: type === 'Denial' ? 'Convert Denial into Protection' : 'Convert Protection into Denial',
          }
        : c
    );
  }
  return ELEMENT_CHANGERS;
}

export interface CoreEntityGuideEntry {
  key: 'Hero' | 'Minion' | 'Buff' | 'Barrier' | 'Item' | 'Field';
  title: string;
  tagline: string;
  definingTrait: string;
  lifecycle: string;
  operations: OperationOption[];
  accent: string;
}

export interface SkillSlotMeta {
  slot: 'Q' | 'W' | 'E' | 'R';
  name: string;
  label: string;
  description: string;
}

export const SKILL_SLOT_META: Record<'Q' | 'W' | 'E' | 'R', SkillSlotMeta> = {
  Q: {
    slot: 'Q',
    name: 'Basic',
    label: 'Basic Skill (Q)',
    description: 'Reliable bread-and-butter ability defining the Hero’s core rhythm.',
  },
  W: {
    slot: 'W',
    name: 'Signature',
    label: 'Signature Skill (W)',
    description: 'Iconic ability expressing the Hero’s defining kit mechanics.',
  },
  E: {
    slot: 'E',
    name: 'Auxiliary',
    label: 'Auxiliary Skill (E)',
    description: 'Supportive, defensive, mobility, or setup tool complementing the kit.',
  },
  R: {
    slot: 'R',
    name: 'Alternative',
    label: 'Alternative Skill (R)',
    description: 'Situational, high-commitment, or mode-shifting skill option.',
  },
};

export const CORE_ENTITIES_ENCYCLOPEDIA: CoreEntityGuideEntry[] = [
  {
    key: 'Hero',
    title: 'Heroes',
    tagline: 'Primary combatants with multiple abilities',
    definingTrait:
      'Every Hero carries a battle-start Trait plus 4 active Skills — Q (Basic), W (Signature), E (Auxiliary), R (Alternative) — that can hold multiple Actions, player Decisions, innate Force affinities (Power / Potential / Resistance / Vulnerability), and per-Action ATB Casting Times.',
    lifecycle:
      'Heroes fill their 0 → 1000 Momentum bar at their Speed (default 100), cast skills onto a live Cast Bar, and resolve Periodic effects whenever the global World Turn Clock hits 1000. Victory/defeat is decided when all enemy Heroes are eliminated.',
    operations: [],
    accent: 'border-amber-500/40 bg-amber-950/20 text-amber-300',
  },
  {
    key: 'Minion',
    title: 'Minions',
    tagline: 'Summoned units with one action & optional innate passive',
    definingTrait:
      'Each Minion has its own HP/Speed stats, one automatic Action that fires on Spawn and every ATB turn, and an optional innate permanent Buff.',
    lifecycle:
      'Can carry Buffs, Barriers, and Items, and automatically receive active global Field modifiers upon spawning.',
    operations: ELEMENT_OPERATION_LABELS.Minion,
    accent: 'border-teal-500/40 bg-teal-950/20 text-teal-300',
  },
  {
    key: 'Buff',
    title: 'Buffs',
    tagline: 'Temporary or innate carried effects',
    definingTrait:
      'Attached to a single carrier. Typically temporary (counting down Duration turns), though can be Permanent (e.g., Biomass), share a Unique Group, or be Sealed against Dispel/Steal/Transfer.',
    lifecycle:
      'Can hold Instant, Periodic, Modifier (reverted on fade), and Triggering effects.',
    operations: ELEMENT_OPERATION_LABELS.Buff,
    accent: 'border-emerald-500/40 bg-emerald-950/20 text-emerald-300',
  },
  {
    key: 'Barrier',
    title: 'Barriers',
    tagline: 'Temporary "bonus health points" shields',
    definingTrait:
      'Barrier stacks act as bonus HP that must be destroyed before the carrier’s actual health can take damage (excess damage overflows).',
    lifecycle:
      'Typically temporary; also supports Modifiers, Periodic ticks, and reactive break triggers (e.g., Evolution Chrysalis).',
    operations: ELEMENT_OPERATION_LABELS.Barrier,
    accent: 'border-cyan-500/40 bg-cyan-950/20 text-cyan-300',
  },
  {
    key: 'Item',
    title: 'Items',
    tagline: 'Equippable, battle-persistent gear & artifacts',
    definingTrait:
      'Persistent gear equipped into a Hero’s limited item slots (3 slots by default) and swappable between allies outside combat. Unlike temporary Buffs, Items carry over across battles and recharge per-battle trigger charges after every fight.',
    lifecycle:
      'Can grant passive stat/combat Modifiers, Periodic ticks, or finite-use Triggers (e.g. once per battle) that recharge next fight. Can also be conjured, Broken, or Stolen in combat (conjured-only items like Warblade of Azzinoth are not pre-equipped).',
    operations: ELEMENT_OPERATION_LABELS.Item,
    accent: 'border-purple-500/40 bg-purple-950/20 text-purple-300',
  },
  {
    key: 'Field',
    title: 'Fields',
    tagline: 'Global environment effects acting upon all',
    definingTrait:
      'Battlefield-wide aura affecting all living characters (and newly spawned Minions) simultaneously.',
    lifecycle:
      'Owned by a controller who can be changed with Claim or Pass; ticks every character on Periodic checks.',
    operations: ELEMENT_OPERATION_LABELS.Field,
    accent: 'border-orange-500/40 bg-orange-950/20 text-orange-300',
  },
];

export function elementVerb(type: EffectType, op: ElementChanger = 'Add'): string {
  switch (type) {
    case 'Buff':
      return op === 'Add' ? 'apply' : op === 'Remove' ? 'dispel' : op === 'Steal' ? 'absorb' : 'expel';
    case 'Barrier':
      return op === 'Add' ? 'build' : op === 'Remove' ? 'detach' : op === 'Steal' ? 'replace' : 'transfer';
    case 'Item':
      return op === 'Add' ? 'create' : op === 'Remove' ? 'break' : op === 'Steal' ? 'steal' : 'give';
    case 'Field':
      return op === 'Add' ? 'establish' : op === 'Remove' ? 'destroy' : op === 'Steal' ? 'claim' : 'pass';
    case 'Minion':
      return op === 'Add'
        ? 'spawn'
        : op === 'Remove'
        ? 'unsummon'
        : op === 'Steal'
        ? 'enslave'
        : op === 'Replace'
        ? 'transform into'
        : 'bind';
    default:
      return op.toLowerCase();
  }
}

export function isPassiveTrigger(event: TriggerEvent): boolean {
  const passive: Set<TriggerEvent> = new Set([
    'BeingTargeted',
    'BeingProjected',
    'SavedByDenial',
    'SavedByProtection',
    'TakingLifeDamage',
    'TakingBarrierDamage',
    'TakingBarrierBreaking',
    'BeingHealed',
    'BeingOverhealed',
    'BeingDenied',
    'BeingProtected',
    'GettingApplied',
    'GettingDispelled',
    'GettingAbsorbed',
    'GettingExpelled',
    'GettingBuilt',
    'GettingDetached',
    'GettingReplaced',
    'GettingTransferred',
    'GettingCreated',
    'GettingBroken',
    'GettingStolen',
    'Receiving',
    'BeingPowered',
    'BeingResisted',
    'BeingStatused',
    'BeingVulnerabilited',
    'BeingBonused',
    'BeingCriticallyHit',
    'MitigatingDamage',
    'CastInterrupted',
    'HeroDying',
    'MinionDying',
  ]);
  return passive.has(event);
}

export interface TriggerEventMeta {
  whenClause: string;
  casterLabel: string;
  targetLabel: string;
  valueLabel: string;
  passive: boolean;
}

/**
 * Exhaustive event role & prose metadata verified against `fireTriggers` in `battleEngine.ts`.
 * `TriggerCaster` always resolves to `ctx.casterId` and `TriggerTarget` to `ctx.targetId`.
 */
export const TRIGGER_EVENT_SEMANTICS: Record<TriggerEvent, TriggerEventMeta> = {
  ActionGenerating: {
    whenClause: 'At turn start',
    casterLabel: 'the holder',
    targetLabel: 'the holder',
    valueLabel: 'none (0)',
    passive: false,
  },
  ProjectingAction: {
    whenClause: 'When projecting an action',
    casterLabel: 'the actor',
    targetLabel: 'the action target',
    valueLabel: 'none (0)',
    passive: false,
  },
  Acting: {
    whenClause: 'When acting',
    casterLabel: 'the actor',
    targetLabel: 'the action target',
    valueLabel: 'none (0)',
    passive: false,
  },
  CounteredByDenial: {
    whenClause: 'When countered by a denial',
    casterLabel: 'the denied actor',
    targetLabel: 'the intended target',
    valueLabel: 'blocked effect intensity',
    passive: false,
  },
  CounteredByProtection: {
    whenClause: 'When blocked by a protection',
    casterLabel: 'the blocked actor',
    targetLabel: 'the protected target',
    valueLabel: 'blocked effect intensity',
    passive: false,
  },
  DealingLifeDamage: {
    whenClause: 'When dealing life damage',
    casterLabel: 'the damage dealer',
    targetLabel: 'the damaged target',
    valueLabel: 'life damage dealt',
    passive: false,
  },
  DealingBarrierDamage: {
    whenClause: 'When damaging a barrier',
    casterLabel: 'the damage dealer',
    targetLabel: 'the barrier holder',
    valueLabel: 'barrier damage dealt',
    passive: false,
  },
  BreakingBarrier: {
    whenClause: 'When breaking a barrier',
    casterLabel: 'the barrier breaker',
    targetLabel: 'the barrier holder',
    valueLabel: 'absorbed barrier damage',
    passive: false,
  },
  Healing: {
    whenClause: 'When healing',
    casterLabel: 'the healer',
    targetLabel: 'the healed target',
    valueLabel: 'healing done',
    passive: false,
  },
  Denying: {
    whenClause: 'When applying a denial',
    casterLabel: 'the caster',
    targetLabel: 'the denied target',
    valueLabel: 'denial duration (turns)',
    passive: false,
  },
  Protecting: {
    whenClause: 'When granting a protection',
    casterLabel: 'the protector',
    targetLabel: 'the protected target',
    valueLabel: 'protection duration (turns)',
    passive: false,
  },
  Applying: {
    whenClause: 'When applying a buff',
    casterLabel: 'the caster',
    targetLabel: 'the affected target',
    valueLabel: 'buff stacks',
    passive: false,
  },
  Dispelling: {
    whenClause: 'When dispelling a buff',
    casterLabel: 'the caster',
    targetLabel: 'the affected target',
    valueLabel: 'buff stacks',
    passive: false,
  },
  Absorbing: {
    whenClause: 'When absorbing a buff',
    casterLabel: 'the caster',
    targetLabel: 'the affected target',
    valueLabel: 'buff stacks',
    passive: false,
  },
  Expelling: {
    whenClause: 'When expelling a buff',
    casterLabel: 'the caster',
    targetLabel: 'the affected target',
    valueLabel: 'buff stacks',
    passive: false,
  },
  Building: {
    whenClause: 'When building a barrier',
    casterLabel: 'the caster',
    targetLabel: 'the barrier holder',
    valueLabel: 'barrier charges',
    passive: false,
  },
  Detaching: {
    whenClause: 'When detaching a barrier',
    casterLabel: 'the caster',
    targetLabel: 'the barrier holder',
    valueLabel: 'barrier charges',
    passive: false,
  },
  Replacing: {
    whenClause: 'When replacing a barrier',
    casterLabel: 'the caster',
    targetLabel: 'the barrier holder',
    valueLabel: 'barrier charges',
    passive: false,
  },
  Transferring: {
    whenClause: 'When transferring a barrier',
    casterLabel: 'the caster',
    targetLabel: 'the barrier holder',
    valueLabel: 'barrier charges',
    passive: false,
  },
  Creating: {
    whenClause: 'When creating an item',
    casterLabel: 'the caster',
    targetLabel: 'the item holder',
    valueLabel: 'item stacks',
    passive: false,
  },
  Breaking: {
    whenClause: 'When breaking an item',
    casterLabel: 'the caster',
    targetLabel: 'the item holder',
    valueLabel: 'item stacks',
    passive: false,
  },
  Stealing: {
    whenClause: 'When stealing an item',
    casterLabel: 'the thief',
    targetLabel: 'the item holder',
    valueLabel: 'item stacks',
    passive: false,
  },
  Giving: {
    whenClause: 'When giving an item',
    casterLabel: 'the giver',
    targetLabel: 'the recipient',
    valueLabel: 'item stacks',
    passive: false,
  },
  Stablishing: {
    whenClause: 'When establishing a field',
    casterLabel: 'the caster',
    targetLabel: 'the field target',
    valueLabel: 'field stacks',
    passive: false,
  },
  Destroying: {
    whenClause: 'When destroying a field',
    casterLabel: 'the caster',
    targetLabel: 'the field target',
    valueLabel: 'field stacks',
    passive: false,
  },
  Passing: {
    whenClause: 'When passing a field',
    casterLabel: 'the caster',
    targetLabel: 'the field target',
    valueLabel: 'field stacks',
    passive: false,
  },
  Claiming: {
    whenClause: 'When claiming a field',
    casterLabel: 'the caster',
    targetLabel: 'the field target',
    valueLabel: 'field stacks',
    passive: false,
  },
  Spawning: {
    whenClause: 'When spawning a minion',
    casterLabel: 'the summoner',
    targetLabel: 'the minion',
    valueLabel: 'minion count (1)',
    passive: false,
  },
  Unsummoning: {
    whenClause: 'When unsummoning a minion',
    casterLabel: 'the summoner',
    targetLabel: 'the minion',
    valueLabel: 'minion count (1)',
    passive: false,
  },
  Transforming: {
    whenClause: 'When transforming a minion',
    casterLabel: 'the summoner',
    targetLabel: 'the minion',
    valueLabel: 'minion count (1)',
    passive: false,
  },
  Powering: {
    whenClause: 'When altering force power',
    casterLabel: 'the caster',
    targetLabel: 'the affected target',
    valueLabel: 'force stat amount',
    passive: false,
  },
  Resisting: {
    whenClause: 'When altering resistance',
    casterLabel: 'the caster',
    targetLabel: 'the affected target',
    valueLabel: 'force stat amount',
    passive: false,
  },
  Statusing: {
    whenClause: 'When changing a status',
    casterLabel: 'the caster',
    targetLabel: 'the affected target',
    valueLabel: 'status change amount',
    passive: false,
  },
  Vulnerabiliting: {
    whenClause: 'When altering vulnerability',
    casterLabel: 'the caster',
    targetLabel: 'the affected target',
    valueLabel: 'force stat amount',
    passive: false,
  },
  Bonusing: {
    whenClause: 'When altering force potential',
    casterLabel: 'the caster',
    targetLabel: 'the affected target',
    valueLabel: 'force potential amount',
    passive: false,
  },
  CriticalHitting: {
    whenClause: 'When landing a critical',
    casterLabel: 'the caster',
    targetLabel: 'the affected target',
    valueLabel: 'critical tier (1 = Crit, 2+ = Over-Crit)',
    passive: false,
  },
  CastStarting: {
    whenClause: 'When starting an ATB cast',
    casterLabel: 'the caster',
    targetLabel: 'the aimed target',
    valueLabel: 'cast time (ATB)',
    passive: false,
  },
  CastInterrupted: {
    whenClause: 'When an ATB cast is interrupted',
    casterLabel: 'the interrupted caster',
    targetLabel: 'the interrupted caster',
    valueLabel: 'remaining cast time',
    passive: true,
  },
  HeroKilling: {
    whenClause: 'When killing a hero',
    casterLabel: 'the killer',
    targetLabel: 'the slain hero',
    valueLabel: 'none (0)',
    passive: false,
  },
  MinionKilling: {
    whenClause: 'When killing a minion',
    casterLabel: 'the killer',
    targetLabel: 'the slain minion',
    valueLabel: 'none (0)',
    passive: false,
  },
  BeingProjected: {
    whenClause: 'When targeted by an incoming action',
    casterLabel: 'the actor',
    targetLabel: 'the targeted character',
    valueLabel: 'none (0)',
    passive: true,
  },
  BeingTargeted: {
    whenClause: 'When targeted by an action',
    casterLabel: 'the actor',
    targetLabel: 'the targeted character',
    valueLabel: 'none (0)',
    passive: true,
  },
  SavedByDenial: {
    whenClause: 'When saved by a denial',
    casterLabel: 'the denied actor',
    targetLabel: 'the intended target',
    valueLabel: 'blocked effect intensity',
    passive: true,
  },
  SavedByProtection: {
    whenClause: 'When saved by a protection',
    casterLabel: 'the blocked actor',
    targetLabel: 'the protected target',
    valueLabel: 'blocked effect intensity',
    passive: true,
  },
  TakingLifeDamage: {
    whenClause: 'When taking life damage',
    casterLabel: 'the damage dealer',
    targetLabel: 'the damaged target',
    valueLabel: 'life damage taken',
    passive: true,
  },
  TakingBarrierDamage: {
    whenClause: 'When a barrier takes damage',
    casterLabel: 'the damage dealer',
    targetLabel: 'the barrier holder',
    valueLabel: 'barrier damage taken',
    passive: true,
  },
  TakingBarrierBreaking: {
    whenClause: 'When a barrier breaks',
    casterLabel: 'the barrier breaker',
    targetLabel: 'the barrier holder',
    valueLabel: 'absorbed barrier damage',
    passive: true,
  },
  BeingHealed: {
    whenClause: 'When healed',
    casterLabel: 'the healer',
    targetLabel: 'the healed target',
    valueLabel: 'healing received',
    passive: true,
  },
  BeingOverhealed: {
    whenClause: 'When overhealed',
    casterLabel: 'the overheal source',
    targetLabel: 'the overhealed target',
    valueLabel: 'overhealing',
    passive: true,
  },
  BeingDenied: {
    whenClause: 'When denied',
    casterLabel: 'the caster',
    targetLabel: 'the denied target',
    valueLabel: 'denial duration (turns)',
    passive: true,
  },
  BeingProtected: {
    whenClause: 'When granted a protection',
    casterLabel: 'the protector',
    targetLabel: 'the protected target',
    valueLabel: 'protection duration (turns)',
    passive: true,
  },
  GettingApplied: {
    whenClause: 'When getting a buff applied',
    casterLabel: 'the caster',
    targetLabel: 'the affected target',
    valueLabel: 'buff stacks',
    passive: true,
  },
  GettingDispelled: {
    whenClause: 'When having a buff dispelled',
    casterLabel: 'the caster',
    targetLabel: 'the affected target',
    valueLabel: 'buff stacks',
    passive: true,
  },
  GettingAbsorbed: {
    whenClause: 'When having a buff absorbed',
    casterLabel: 'the caster',
    targetLabel: 'the affected target',
    valueLabel: 'buff stacks',
    passive: true,
  },
  GettingExpelled: {
    whenClause: 'When receiving an expelled buff',
    casterLabel: 'the caster',
    targetLabel: 'the affected target',
    valueLabel: 'buff stacks',
    passive: true,
  },
  GettingBuilt: {
    whenClause: 'When gaining a barrier',
    casterLabel: 'the caster',
    targetLabel: 'the barrier holder',
    valueLabel: 'barrier charges',
    passive: true,
  },
  GettingDetached: {
    whenClause: 'When losing a barrier',
    casterLabel: 'the caster',
    targetLabel: 'the barrier holder',
    valueLabel: 'barrier charges',
    passive: true,
  },
  GettingReplaced: {
    whenClause: 'When having a barrier replaced',
    casterLabel: 'the caster',
    targetLabel: 'the barrier holder',
    valueLabel: 'barrier charges',
    passive: true,
  },
  GettingTransferred: {
    whenClause: 'When receiving a barrier',
    casterLabel: 'the caster',
    targetLabel: 'the barrier holder',
    valueLabel: 'barrier charges',
    passive: true,
  },
  GettingCreated: {
    whenClause: 'When receiving a created item',
    casterLabel: 'the caster',
    targetLabel: 'the item holder',
    valueLabel: 'item stacks',
    passive: true,
  },
  GettingBroken: {
    whenClause: 'When having an item broken',
    casterLabel: 'the caster',
    targetLabel: 'the item holder',
    valueLabel: 'item stacks',
    passive: true,
  },
  GettingStolen: {
    whenClause: 'When having an item stolen',
    casterLabel: 'the thief',
    targetLabel: 'the item holder',
    valueLabel: 'item stacks',
    passive: true,
  },
  Receiving: {
    whenClause: 'When receiving an item',
    casterLabel: 'the giver',
    targetLabel: 'the recipient',
    valueLabel: 'item stacks',
    passive: true,
  },
  BeingPowered: {
    whenClause: 'When force power is altered',
    casterLabel: 'the caster',
    targetLabel: 'the affected target',
    valueLabel: 'force stat amount',
    passive: true,
  },
  BeingResisted: {
    whenClause: 'When resistance is altered',
    casterLabel: 'the caster',
    targetLabel: 'the affected target',
    valueLabel: 'force stat amount',
    passive: true,
  },
  BeingStatused: {
    whenClause: 'When a status changes',
    casterLabel: 'the caster',
    targetLabel: 'the affected target',
    valueLabel: 'status change amount',
    passive: true,
  },
  BeingVulnerabilited: {
    whenClause: 'When vulnerability is altered',
    casterLabel: 'the caster',
    targetLabel: 'the affected target',
    valueLabel: 'force stat amount',
    passive: true,
  },
  BeingBonused: {
    whenClause: 'When force potential is altered',
    casterLabel: 'the caster',
    targetLabel: 'the affected target',
    valueLabel: 'force potential amount',
    passive: true,
  },
  BeingCriticallyHit: {
    whenClause: 'When critically affected',
    casterLabel: 'the caster',
    targetLabel: 'the affected target',
    valueLabel: 'critical tier (1 = Crit, 2+ = Over-Crit)',
    passive: true,
  },
  MitigatingDamage: {
    whenClause: 'When mitigating damage',
    casterLabel: 'the attacker',
    targetLabel: 'the defending target',
    valueLabel: 'damage prevented',
    passive: true,
  },
  Expiring: {
    whenClause: 'When expiring naturally',
    casterLabel: 'the element caster',
    targetLabel: 'the element holder',
    valueLabel: 'element stacks',
    passive: false,
  },
  HeroDying: {
    whenClause: 'When dying',
    casterLabel: 'the killer',
    targetLabel: 'the slain hero',
    valueLabel: 'none (0)',
    passive: true,
  },
  MinionDying: {
    whenClause: 'When a minion dies',
    casterLabel: 'the killer',
    targetLabel: 'the slain minion',
    valueLabel: 'none (0)',
    passive: true,
  },
};
