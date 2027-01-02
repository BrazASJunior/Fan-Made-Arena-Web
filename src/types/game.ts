// Complete Domain Schema for Fan-Made Arena Web
// Uses declarative TriggerRules & ValueFormulas for composable skills, reactive elements, talents, and ATB combat.

import type { BalanceConfig } from '../engine/balanceConfig';
export type { BalanceConfig } from '../engine/balanceConfig';

export type ActionClass = 'Attack' | 'Technique' | 'Ability';

export type ActionType =
  | 'Armed'
  | 'Unarmed'
  | 'Own'
  | 'External'
  | 'Harmful'
  | 'Harmless';

export type ActionStyle =
  | 'Melee'
  | 'Ranged'
  | 'Movement'
  | 'Command'
  | 'Magic'
  | 'Morphing';

export type AtomicForce =
  | 'Slashing'
  | 'Piercing'
  | 'Shocking'
  | 'Crushing'
  | 'Fire'
  | 'Water'
  | 'Earth'
  | 'Air'
  | 'Flesh'
  | 'Frost'
  | 'Grass'
  | 'Lightning'
  | 'Dark'
  | 'Holy'
  | 'Arcane'
  | 'Soul'
  | 'Emotional'
  | 'Mental'
  | 'Chemical'
  | 'Sound';

export type GroupForce =
  | 'Physical'
  | 'Elemental'
  | 'Natural'
  | 'Mystical'
  | 'Sensory'
  | 'All';

export type SpecialForce = 'Critical';

export type DynamicForce = 'RandomAtomic';

export type StatForceKey = AtomicForce | SpecialForce;

export type Force = AtomicForce | GroupForce | SpecialForce | DynamicForce;

export type Denial =
  | 'Disarm'
  | 'Exhaustion'
  | 'Hurling'
  | 'Blindness'
  | 'Paralysis'
  | 'Isolation'
  | 'Daze'
  | 'Root'
  | 'Demoralization'
  | 'KnockDown'
  | 'Silence'
  | 'Freeze'
  | 'Pacification'
  | 'Taunt'
  | 'Despair'
  | 'Sleep'
  | 'Madness'
  | 'Stun'
  | 'Sabotage'
  | 'Fear';

export type Protection =
  | 'Parry'
  | 'Dodge'
  | 'Retreat'
  | 'Wall'
  | 'Block'
  | 'PreInformation'
  | 'Watch'
  | 'Settlement'
  | 'Insurgency'
  | 'Preparation'
  | 'Ward'
  | 'Stability'
  | 'Love'
  | 'Hate'
  | 'Nullification'
  | 'Refuge'
  | 'Banishment'
  | 'Incorporeal'
  | 'Hostility'
  | 'Hiding';

export type StatusKey =
  | 'Maximum_Life'
  | 'Current_Life'
  | 'Minimum_Life'
  | 'Speed'
  | 'Momentum';

export type ElementChanger =
  | 'Add'
  | 'Remove'
  | 'Steal'
  | 'GiveAway'
  | 'Replace'
  | 'Swap'
  | 'Convert'
  | 'Invert'
  | 'Reverse';

export type EffectType =
  | 'Action'
  | 'Damage'
  | 'BarrierDamage'
  | 'Heal'
  | 'Buff'
  | 'Barrier'
  | 'Field'
  | 'Item'
  | 'Minion'
  | 'Denial'
  | 'Protection'
  | 'Bonus'
  | 'Power'
  | 'Resistance'
  | 'Vulnerability'
  | 'Status'
  | 'LifeState'
  | 'Storage'
  | 'Fading'
  | 'Variable'
  | 'CastAction';

export type EffectClass =
  | 'Instant'
  | 'Periodic'
  | 'Modifier'
  | 'Triggering';

export type TargetResolver =
  | 'Self'
  | 'Aim'
  | 'Caster'
  | 'Random'
  | 'RandomAlly'
  | 'RandomFoe'
  | 'All'
  | 'AllAllies'
  | 'AllFoes'
  | 'RandomHero'
  | 'RandomAlliedHero'
  | 'RandomEnemyHero'
  | 'AllHeroes'
  | 'AllAlliedHeroes'
  | 'AllEnemyHeroes'
  | 'RandomMinion'
  | 'RandomAlliedMinion'
  | 'RandomEnemyMinion'
  | 'AllMinions'
  | 'AllAlliedMinions'
  | 'AllEnemyMinions'
  | 'TriggerCaster'
  | 'TriggerTarget'
  | 'StoredTarget'
  | 'Master'
  | 'LinkPartner'
  | 'World';

export type DynamicElementSelector =
  | 'Static'
  | 'RandomOnTarget'
  | 'NewestOnTarget'
  | 'OldestOnTarget'
  | 'StrongestOnTarget'
  | 'WeakestOnTarget'
  | 'LongestOnTarget'
  | 'ShortestOnTarget'
  | 'StoredInTarget'
  | 'RandomOnCaster'
  | 'NewestOnCaster'
  | 'OldestOnCaster'
  | 'StrongestOnCaster'
  | 'WeakestOnCaster'
  | 'LongestOnCaster'
  | 'ShortestOnCaster'
  | 'StoredInCaster'
  | 'StoredInCasterByDecision'
  | 'StoredInTargetByDecision'
  | 'RandomDebuffOnTarget'
  | 'NewestDebuffOnTarget'
  | 'OldestDebuffOnTarget'
  | 'RandomDebuffOnCaster'
  | 'NewestDebuffOnCaster'
  | 'OldestDebuffOnCaster'
  | 'RandomOnDatabase';

export type TriggerEvent =
  // Active (caster-side)
  | 'Acting'
  | 'ProjectingAction'
  | 'CounteredByDenial'
  | 'CounteredByProtection'
  | 'DealingLifeDamage'
  | 'DealingBarrierDamage'
  | 'BreakingBarrier'
  | 'Healing'
  | 'Denying'
  | 'Protecting'
  | 'Applying'
  | 'Dispelling'
  | 'Absorbing'
  | 'Expelling'
  | 'Building'
  | 'Detaching'
  | 'Replacing'
  | 'Transferring'
  | 'Creating'
  | 'Breaking'
  | 'Stealing'
  | 'Giving'
  | 'Stablishing'
  | 'Destroying'
  | 'Passing'
  | 'Claiming'
  | 'Spawning'
  | 'Unsummoning'
  | 'Transforming'
  | 'Powering'
  | 'Resisting'
  | 'Statusing'
  | 'Vulnerabiliting'
  | 'Bonusing'
  | 'CriticalHitting'
  | 'HeroKilling'
  | 'MinionKilling'
  // Passive (target-side)
  | 'BeingTargeted'
  | 'BeingProjected'
  | 'SavedByDenial'
  | 'SavedByProtection'
  | 'TakingLifeDamage'
  | 'TakingBarrierDamage'
  | 'TakingBarrierBreaking'
  | 'BeingHealed'
  | 'BeingOverhealed'
  | 'BeingDenied'
  | 'BeingProtected'
  | 'GettingApplied'
  | 'GettingDispelled'
  | 'GettingAbsorbed'
  | 'GettingExpelled'
  | 'GettingBuilt'
  | 'GettingDetached'
  | 'GettingReplaced'
  | 'GettingTransferred'
  | 'GettingCreated'
  | 'GettingBroken'
  | 'GettingStolen'
  | 'Receiving'
  | 'BeingPowered'
  | 'BeingResisted'
  | 'BeingStatused'
  | 'BeingVulnerabilited'
  | 'BeingBonused'
  | 'BeingCriticallyHit'
  | 'MitigatingDamage'
  | 'Expiring'
  | 'CastStarting'
  | 'CastInterrupted'
  | 'HeroDying'
  | 'MinionDying'
  // Turn-start generation
  | 'ActionGenerating';

export type ValueSource =
  | 'TriggerIntensity'
  | 'ElementCharges'
  | 'CasterCurrentHP'
  | 'CasterMaxHP'
  | 'TargetCurrentHP'
  | 'TargetMaxHP'
  | 'CasterBuffCharges'
  | 'TargetBuffCharges'
  | 'HolderBuffCharges'
  | 'StoredCount';

export type ValueFormula =
  | {
      mode: 'flat';
      value: number;
    }
  | {
      mode: 'scaled';
      source: ValueSource;
      percent: number; // e.g., 25 = 25% of source
      flatOffset?: number;
      scaleByElementCharges?: boolean;
      refEntityId?: string;
    }
  | {
      mode: 'expr';
      expression: string;
    };

export type ConditionProperty =
  | 'EffectType'
  | 'EffectClass'
  | 'EffectOperation'
  | 'EffectStatusKey'
  | 'EffectForce'
  | 'EffectDenial'
  | 'EffectProtection'
  | 'EffectElementId'
  | 'SourceElementId'
  | 'EffectIntensity'
  | 'ActionClass'
  | 'ActionType'
  | 'ActionStyle'
  | 'ActionAct'
  | 'TargetIsSelf'
  | 'CasterIsAlly'
  | 'TargetHasBuff'
  | 'HolderHasBuff'
  | 'FailReason'
  | 'ElementCharges';

export type ConditionOperator = '==' | '!=' | '>' | '>=' | '<' | '<=';

export interface TriggerCondition {
  id: string;
  mode?: 'property' | 'expr';
  property: ConditionProperty;
  operator: ConditionOperator;
  value: string | number | boolean;
  refEntityId?: string;
  leftExpr?: string;
  rightExpr?: string;
}

export type DynamicValueBinding = 'FromTrigger' | 'FromLastModified' | 'FromStored';

export interface DynamicEffectBindings {
  type?: 'FromTrigger';
  operation?: 'FromTrigger';
  force?: 'FromTrigger';
  secondaryForce?: 'FromTrigger';
  denial?: 'FromTrigger';
  protection?: 'FromTrigger';
  statusKey?: 'FromTrigger';
  entityId?: DynamicValueBinding;
  priorityFormula?: ValueFormula;
  accuracyFormula?: ValueFormula;
  durationFormula?: ValueFormula;
}

export interface MetaEffectPatch {
  type?: EffectType;
  operation?: ElementChanger;
  force?: Force;
  secondaryForce?: Force;
  denial?: Denial;
  protection?: Protection;
  statusKey?: StatusKey;
  entityId?: string;
  entityBinding?: DynamicValueBinding;
  caster?: TargetResolver;
  target?: TargetResolver;
  intensityOperation?: 'add' | 'multiplyPercent' | 'set';
  intensityFormula?: ValueFormula;
  accuracy?: number;
  priorityDelta?: number;
  durationInTurns?: number;
  actionClass?: ActionClass;
  actionType?: ActionType;
  actionStyle?: ActionStyle;
  ignoreProtection?: Protection | 'All';
  cancel?: boolean;
  failReason?: string;
}

export type TriggerReaction =
  | {
      kind: 'dispatchEffect';
      effect: EffectDefinition;
      intensityFormula?: ValueFormula;
      dynamicBindings?: DynamicEffectBindings;
    }
  | {
      kind: 'mutateTriggering';
      patch: MetaEffectPatch;
    }
  | {
      kind: 'cloneTriggering';
      patch: MetaEffectPatch;
    }
  | {
      kind: 'logAnnouncement';
      message: string;
    }
  | {
      kind: 'modifyEventIntensity';
      operation: 'add' | 'multiplyPercent' | 'set';
      formula: ValueFormula;
    }
  | {
      kind: 'cancelEvent';
      reason?: string;
    }
  | {
      kind: 'redirectEvent';
      newTarget: 'Holder' | 'TriggerCaster' | 'TriggerTarget';
    }
  | {
      kind: 'ignoreProtection';
      protection: Protection | 'All';
    }
  | {
      kind: 'generateAction';
      action: ActionDefinition;
      casterTarget: 'Holder' | 'TriggerCaster' | 'TriggerTarget';
      aimTarget: 'Holder' | 'TriggerCaster' | 'TriggerTarget' | 'StoredTarget';
    }
  | {
      kind: 'storageOp';
      op: 'add' | 'remove';
      source: 'TriggerCaster' | 'TriggerTarget' | 'TriggerElementId' | 'LastModifiedElement';
    }
  | {
      kind: 'setCharges';
      operation: 'add' | 'set';
      formula: ValueFormula;
    }
  | {
      kind: 'setVar';
      varKey: string;
      operation: 'set' | 'add' | 'subtract' | 'reset';
      formula?: ValueFormula;
    }
  | {
      kind: 'advanceQuest';
      questKey: string;
      threshold: number;
      amountFormula?: ValueFormula; // Defaults to TriggerIntensity
      rewardEffect: EffectDefinition;
    };

export interface TriggerRule {
  id: string;
  label?: string;
  event: TriggerEvent;
  listenerScope?: 'Holder' | 'Master' | 'HolderAndMaster';
  includeFadingReversals?: boolean;
  conditions: TriggerCondition[];
  reactions: TriggerReaction[];
}

export interface EffectDefinition {
  id: string;
  type: EffectType;
  classification: EffectClass;
  order: number;

  // Priority & Chance
  absolutePriority: boolean;
  priority: number;
  priorityFormula?: ValueFormula; // Optional dynamic formula for effect priority
  absoluteChance: boolean;
  chance: number; // Weight if !absoluteChance, or % chance to include in action if absoluteChance
  accuracy: number; // 0-100 roll when executing the effect
  canCrit?: boolean; // Defaults to true for positive-intensity effects (false disables crits)

  // Targeting & Decision
  caster: TargetResolver;
  casterFilterDefId?: string; // Optional Hero/Minion definition ID filter for dynamic caster resolution (e.g. Field periodic drains)
  target: TargetResolver;
  targetFilterDefId?: string; // Optional Hero/Minion definition ID filter for multi-target/random pools
  decisionBound: number; // 0 = always, >0 = exact decision, <0 = decision > -bound

  // Payload
  intensity: number;
  intensityFormula?: ValueFormula; // Optional dynamic formula evaluated at runtime (Skill/Action/Periodic/etc.)
  periodTurns?: number; // Interval in World Turns when classification === 'Periodic' (default 1)
  condition?: TriggerCondition; // Optional pre-condition gate before applying effect
  varKey?: string; // Variable key when type === 'Variable'
  varOperation?: 'set' | 'add' | 'subtract' | 'reset';
  operation?: ElementChanger; // Used by Bonus/Power/Resistance/Vulnerability/Denial/Protection/Status/Buff/Barrier/Item/Field/Minion

  // CastAction fields (type === 'CastAction')
  castTargetKind?: 'slot' | 'skill' | 'trait' | 'inline';
  castSlot?: 'Q' | 'W' | 'E' | 'R' | 'TRAIT';
  castSkillId?: string; // Target Skill or Trait ID when castTargetKind is 'skill' | 'trait'
  castDecisionMode?: 'inherit' | 'fixed' | 'formula' | 'random';
  castDecisionValue?: number;
  castDecisionFormula?: ValueFormula;
  castInlineAction?: ActionDefinition;

  // Force fields (Damage, Heal, Bonus, Power, Resistance, Vulnerability)
  force?: Force;
  secondaryForce?: Force;

  // Denial / Protection / Status
  denial?: Denial;
  secondaryDenial?: Denial;
  protection?: Protection;
  secondaryProtection?: Protection;
  statusKey?: StatusKey;
  secondaryStatusKey?: StatusKey;

  // Element & Minion fields (Buff, Barrier, Item, Field, Minion)
  elementSelector?: DynamicElementSelector;
  entityId?: string; // ID in corresponding Database collection
  scaleMinionHpByIntensity?: boolean; // When true on Minion Add, spawn with Maximum/Current HP = resolved intensity
  durationInTurns?: number; // Extra duration added on top of Base.duration (or override)
  durationFormula?: ValueFormula; // Optional dynamic formula for extra duration turns
  persistent?: boolean; // Persists across battles (e.g. Adventure mode / Account progression)
  persistentKey?: string; // Optional cap bucket key (defaults to effect.id when capped)
  persistentCap?: number; // Max total cumulative gain allowed across all battles
  persistentCapFormula?: ValueFormula; // Rank-scaled cap formula (e.g. 100 * rank)
}

export interface ActionDefinition {
  id: string;
  name: string;
  icon: string;
  priority: number;
  priorityFormula?: ValueFormula; // Legacy field retained for compatibility
  castTime?: number; // ATB Cast Bar duration (0 = instant, 250 = fast, 500 = normal, 1000 = heavy, 2000 = massive)
  castTimeFormula?: ValueFormula; // Optional dynamic formula for action castTime
  sequenceCount?: number; // Default 1; >1 runs N sequential ATB cast ticks of castTime each
  sequenceCountFormula?: ValueFormula; // Optional dynamic formula for action sequenceCount
  condition?: TriggerCondition; // Optional pre-condition gate before queuing this action
  actionClass: ActionClass;
  actionType: ActionType;
  actionStyle: ActionStyle;
  caster: TargetResolver;
  target: TargetResolver;
  decisionBound: number;
  effects: EffectDefinition[];
}

export interface CharacterBaseStats {
  maximumLife: number;
  currentLife: number;
  minimumLife: number;
  speed: number;
}

export interface BaseForceStats {
  bonus?: Partial<Record<StatForceKey, number>>; // Potential (and Critical Chance % for Critical)
  power?: Partial<Record<StatForceKey, number>>;
  resistance?: Partial<Record<StatForceKey, number>>;
  vulnerability?: Partial<Record<StatForceKey, number>>;
}

export type ElementCategory = 'Buff' | 'Barrier' | 'Item' | 'Field';

export type ItemSlotType = 'Weapon' | 'Armor' | 'Accessory' | 'Consumable' | 'Any';

export interface ItemConfig {
  equippable?: boolean; // Default true for Item category; false = in-battle conjured only
  slotType?: ItemSlotType; // Default 'Any'
  slotCost?: number; // Default 1
  rarity?: TalentTier;
  usesPerBattle?: number; // 0/undefined = unlimited passive; >0 = finite triggers per battle (recharges next battle)
  consumeOnExhaust?: boolean; // If true and usesPerBattle > 0, fades for rest of current battle on 0 uses
  startingCharges?: number; // Default 1
}

export interface FMThingBase {
  id: string;
  name: string;
  title: string;
  text: string; // Brief: succinct functional summary
  lore?: string; // Optional pure flavor / immersion text
  icon: string;
  links: EntityRef[];
  updatedAt?: string;
}

export type EntityCollection =
  | 'universes'
  | 'heroes'
  | 'traits'
  | 'skills'
  | 'buffs'
  | 'barriers'
  | 'items'
  | 'fields'
  | 'minions'
  | 'talents';

export interface EntityRef {
  collection: EntityCollection;
  id: string;
}

export interface UniverseDef extends FMThingBase {}

export interface ElementCastModifiers {
  castTimeMultiplierPct?: number; // 100 = normal, 50 = halved, 200 = doubled
  sequenceCountMultiplierPct?: number; // 100 = normal, 200 = doubled, 50 = halved (floor, min 1)
  randomizeTargetPerAction?: boolean; // Re-roll a random suitable target for each action execution
  applyToSequencesOnly?: boolean; // Default true: only affect actions whose base sequenceCount > 1
}

export interface ElementStatScaling {
  id: string;
  statType: 'Power' | 'Bonus' | 'Resistance' | 'Vulnerability';
  force: Force;
  multiplierExpr: string; // Evaluated as float (e.g. "holder.hp / holder.maxHp")
}

export type ElementPolarity = 'buff' | 'debuff' | 'neutral';

export type ElementExpireOn = 'none' | 'nextActionResolve' | 'castEnd';

export interface ElementDef extends FMThingBase {
  category: ElementCategory;
  duration: number;
  stackable: boolean;
  decaying?: boolean; // When duration reaches 0 with stacks > 1, drops 1 stack and resets duration
  independent?: boolean; // Allow multiple coexisting separate instances of the same element
  polarity?: ElementPolarity; // Optional explicit polarity ('buff' | 'debuff' | 'neutral')
  expireOn?: ElementExpireOn; // Optional lifecycle expiry trigger
  permanent: boolean;
  unique: boolean;
  sealed?: boolean; // Cannot be Dispelled, Detached, Broken, Destroyed, Stolen, or Given Away
  uniqueGroup?: string; // Shared exclusivity group (e.g. only 1 Vine Whip buff active at once)
  effects: EffectDefinition[];
  triggers: TriggerRule[];
  castModifiers?: ElementCastModifiers;
  statScalings?: ElementStatScaling[];
  itemConfig?: ItemConfig;
}

export interface MinionDef extends FMThingBase {
  stats: CharacterBaseStats;
  baseForces?: BaseForceStats;
  innateBuffId?: string; // Legacy single innate passive buff (normalized via getMinionInnateBuffIds)
  innateBuffIds?: string[]; // Optional permanent (typically Sealed) Buffs applied automatically upon spawn
  action: ActionDefinition;
}

export type SkillDecisionMode = 'none' | 'choices' | 'number' | 'stored';

export interface SkillDecisionOption {
  value: number;
  label: string;
  icon?: string;
  description?: string;
}

export interface SkillDecisionConfig {
  mode: SkillDecisionMode;
  prompt?: string;
  options?: SkillDecisionOption[];
  minExpr?: string;
  maxExpr?: string;
  step?: number;
  defaultValue?: number;
  storageElementId?: string;
  storageOwner?: 'Caster' | 'Target';
}

export interface SkillDef extends FMThingBase {
  decisionBounds: number; // 0 = no choices, >0 = fixed choices, <0 = dynamic
  decisionLabels?: string[];
  decisionConfig?: SkillDecisionConfig;
  actions: ActionDefinition[];
}

export interface TraitDef extends FMThingBase {
  actions: ActionDefinition[];
  triggers?: TriggerRule[];
}

export type HeroProgressionStar = 1 | 2 | 3 | 4 | 5;

export interface HeroProgressionNode {
  id: string;
  star: HeroProgressionStar;
  parentNodeId?: string;
  choiceLabel?: string;
  name?: string;
  title?: string;
  icon?: string;
  addTags?: string[];
  removeTags?: string[];
  replacePreviousTalents?: boolean;
  talentIds?: string[];
}

export interface PersistentHeroModifiers {
  stats?: Partial<Record<StatusKey, number>>;
  power?: Partial<Record<StatForceKey, number>>;
  bonus?: Partial<Record<StatForceKey, number>>;
  resistance?: Partial<Record<StatForceKey, number>>;
  vulnerability?: Partial<Record<StatForceKey, number>>;
  questCounters?: Record<string, number>;
  persistentCapsUsed?: Record<string, number>;
}

export interface AdventurePersistentUpdate {
  slotIndex: number;
  delta?: PersistentHeroModifiers;
  questCounters?: Record<string, number>;
  persistentCapsUsed?: Record<string, number>;
}

export interface HeroProgressionState {
  heroId: string;
  stars: number; // 0..5
  selectedNodeIds: string[];
  persistentMods?: PersistentHeroModifiers;
  xp?: number;
}

export interface AccountProfile {
  accountId: string;
  xp: number;
  unlockedHeroIds: string[];
  unlockedTalentIds: string[];
  ownedItemIds: string[];
  heroProgression: Record<string, HeroProgressionState>;
}

export interface HeroDef extends FMThingBase {
  universeId: string;
  stats: CharacterBaseStats;
  baseForces?: BaseForceStats;
  traitId: string;
  qSkillId: string;
  wSkillId: string;
  eSkillId: string;
  rSkillId: string;
  tags?: string[];
  talentIds?: string[];
  progression?: HeroProgressionNode[];
  itemSlots?: number; // Default 3 equippable item slots
  defaultItemIds?: string[]; // Hero's default starting gear loadout
  equippedItemIds?: string[]; // Runtime/match snapshot override
}

export const TALENT_RARITY_LADDER = [
  'common',
  'uncommon',
  'rare',
  'epic',
  'legendary',
] as const;

export type TalentTier = (typeof TALENT_RARITY_LADDER)[number];

export type TalentTargetScope = 'skill' | 'trait' | 'element' | 'slot';

export type TalentSkillSlot = 'Q' | 'W' | 'E' | 'R' | 'ALL_SKILLS' | 'TRAIT';
export type TalentEffectFilter = 'all' | 'damage' | 'heal' | 'element' | 'timed';

export interface TalentSlotRequirement {
  slot: TalentSkillSlot;
  requiresNonPermanentDuration?: boolean;
  requiresDamage?: boolean;
  requiresHeal?: boolean;
  requiresCastTime?: boolean;
  requiresActionClass?: ActionClass;
}

export interface TalentPatchBase {
  id: string;
  minRank?: number;
  maxRank?: number;
}

export type TalentPatch = TalentPatchBase &
  (
    | {
        kind: 'modifyHeroStat';
        stat: StatusKey;
        amountExpr: string; // e.g. "10 * rank"
      }
    | {
        kind: 'modifyHeroItemSlots';
        amountExpr: string; // e.g. "1" or "rank"
      }
    | {
        kind: 'modifyHeroForce';
        statType: 'Power' | 'Bonus' | 'Resistance' | 'Vulnerability';
        force: Force;
        amountExpr: string; // e.g. "10 * rank" or "-10 * rank"
      }
    | {
        kind: 'modifyAction';
        targetType: 'skill' | 'trait' | 'slot';
        targetSlot?: TalentSkillSlot;
        targetSkillId?: string;
        targetActionId: string;
        priorityDeltaExpr?: string;
        priorityFormula?: ValueFormula;
        castTimeDeltaExpr?: string;
        castTimeFormula?: ValueFormula;
        actionClass?: ActionClass;
        actionType?: ActionType;
        actionStyle?: ActionStyle;
        targetOverride?: TargetResolver;
      }
    | {
        kind: 'addAction';
        targetType: 'skill' | 'trait' | 'slot';
        targetSlot?: TalentSkillSlot;
        targetSkillId?: string;
        action: ActionDefinition;
      }
    | {
        kind: 'removeAction';
        targetType: 'skill' | 'trait' | 'slot';
        targetSlot?: TalentSkillSlot;
        targetSkillId?: string;
        targetActionId: string;
      }
    | {
        kind: 'modifyEffect';
        targetType: TalentTargetScope;
        targetSlot?: TalentSkillSlot;
        targetSkillId?: string;
        targetElementId?: string;
        targetActionId?: string;
        targetEffectId: string;
        intensityDeltaExpr?: string;
        intensityFormula?: ValueFormula;
        durationDeltaExpr?: string;
        accuracyDeltaExpr?: string;
        chanceDeltaExpr?: string;
        force?: Force;
        secondaryForce?: Force;
        targetOverride?: TargetResolver;
        elementSelector?: DynamicElementSelector;
        entityId?: string;
        decisionBound?: number;
      }
    | {
        kind: 'addEffect';
        targetType: TalentTargetScope;
        targetSlot?: TalentSkillSlot;
        targetSkillId?: string;
        targetElementId?: string;
        targetActionId?: string;
        actionPosition?: 'first' | 'last' | 'all';
        effect: EffectDefinition;
      }
    | {
        kind: 'removeEffect';
        targetType: TalentTargetScope;
        targetSlot?: TalentSkillSlot;
        targetSkillId?: string;
        targetElementId?: string;
        targetActionId?: string;
        targetEffectId: string;
      }
    | {
        kind: 'modifyDecisions';
        targetSkillId: string;
        operation: 'setConfig' | 'addOption' | 'removeOption';
        decisionConfig?: SkillDecisionConfig;
        option?: SkillDecisionOption;
        removeValue?: number;
      }
    | {
        kind: 'addTrigger';
        targetType: 'trait' | 'element';
        targetElementId?: string;
        trigger: TriggerRule;
      }
    | {
        kind: 'scaleSlotEffects';
        targetSlot: TalentSkillSlot;
        effectFilter?: TalentEffectFilter;
        intensityMultiplierExpr?: string;
        intensityDeltaExpr?: string;
        durationMultiplierExpr?: string;
        durationDeltaExpr?: string;
        priorityDeltaExpr?: string;
        castTimeDeltaExpr?: string;
        castSpeedBonusPctExpr?: string; // e.g. "20 * rank" -> castTime = round(castTime / (1 + pct/100))
        accuracyDeltaExpr?: string;
        chanceDeltaExpr?: string;
      }
  );

export interface TalentPrerequisite {
  talentId: string;
  minRank?: number; // Defaults to 1
}

export interface TalentDef extends FMThingBase {
  heroId?: string; // Legacy single-hero field; normalized into heroIds
  heroIds?: string[]; // Multiple specific heroes allowed
  requiredTags?: string[]; // Tag-based access (e.g. ['Zerg', 'Support'])
  isUniversal?: boolean; // Explicit universal flag (true = every hero)
  isInfinity?: boolean; // Uncapped stackable talent; rarity determines +1..+5 stacks per pick
  progressionOnly?: boolean; // Exclusive to HeroProgressionNode.talentIds; excluded from draft/roll/AI pools
  slotRequirements?: TalentSlotRequirement[]; // Semi-agnostic hero slot capability filters
  requiredMinStar?: number; // Optional 0..5 minimum hero star requirement
  requiredProgressionNodeId?: string; // Optional required evolution/progression node ID
  blockedTalentIds?: string[]; // Mutually exclusive choices (symmetric)
  requiredTalents?: TalentPrerequisite[]; // Prerequisites that must be met
  maxRank: number; // Derived from TALENT_RARITY_LADDER for the base tier
  tier?: TalentTier;
  patches: TalentPatch[];
}

export interface HeroTalentAllocation {
  talentId: string;
  rank: number;
}

export interface GameDatabase {
  version: number;
  balanceConfig?: BalanceConfig;
  assetFolders?: Record<string, string>;
  universes: UniverseDef[];
  heroes: HeroDef[];
  traits: TraitDef[];
  skills: SkillDef[];
  buffs: ElementDef[];
  barriers: ElementDef[];
  items: ElementDef[];
  fields: ElementDef[];
  minions: MinionDef[];
  talents?: TalentDef[];
}

// ---------- Runtime Battle State Types ----------

export type TeamSide = 'allies' | 'enemies';

export interface ActiveElementInstance {
  instanceId: string;
  defId: string;
  category: ElementCategory;
  name: string;
  icon: string;
  charges: number;
  duration: number;
  baseDuration?: number;
  periodicTicks?: number; // World Turns elapsed since element was applied (for periodTurns intervals)
  stackable: boolean;
  decaying?: boolean;
  independent?: boolean;
  polarity?: ElementPolarity;
  expireOn?: ElementExpireOn;
  createdByActionId?: string;
  permanent: boolean;
  unique: boolean;
  sealed?: boolean;
  uniqueGroup?: string;
  castModifiers?: ElementCastModifiers;
  statScalings?: ElementStatScaling[];
  casterId: string;
  holderId: string; // 'FIELD' for global fields
  priority: number;
  storage: Array<{ kind: 'character' | 'element' | 'entity'; value: string; label?: string }>;
  vars?: Record<string, number>;
  appliedModifiers: Array<{
    effect: EffectDefinition;
    appliedIntensity: number;
    targetId: string;
  }>;
  triggers: TriggerRule[];
  periodicEffects: EffectDefinition[];
  equipped?: boolean;
  usesRemaining?: number;
  maxUsesPerBattle?: number;
}

export interface BattleCharacter {
  instanceId: string;
  kind: 'Hero' | 'Minion';
  defId: string;
  team: TeamSide;
  name: string;
  title: string;
  icon: string;
  alive: boolean;
  age: number;
  masterId?: string; // For minions
  aimId: string;
  act: 'Q' | 'W' | 'E' | 'R';
  decision: number;
  lastSkillId?: string;
  skillStreak?: number;
  extraActionChainSkillIds?: string[];

  status: Record<StatusKey, number>;
  bonus: Record<StatForceKey, number>;
  power: Record<StatForceKey, number>;
  resistance: Record<StatForceKey, number>;
  vulnerability: Record<StatForceKey, number>;
  denial: Record<Denial, number>;
  protection: Record<Protection, number>;
  denialSources?: ActiveControlSource[];
  protectionSources?: ActiveControlSource[];

  activeCast?: ActiveCastState | null;

  buffs: ActiveElementInstance[];
  barriers: ActiveElementInstance[];
  items: ActiveElementInstance[];
  maxItemSlots?: number;
  questCounters?: Record<string, number>;
  persistentCapsUsed?: Record<string, number>;

  // Hero-specific kit snapshot
  heroKit?: {
    traitId: string;
    qSkillId: string;
    wSkillId: string;
    eSkillId: string;
    rSkillId: string;
  };
  minionAction?: ActionDefinition;
}

export interface ActiveCastState {
  skillId: string;
  skillName: string;
  skillIcon: string;
  act: 'Q' | 'W' | 'E' | 'R';
  aimId: string;
  decision: number;
  elapsed: number;
  totalCastTime: number;
  actions: Array<{
    id: string;
    name: string;
    castTime: number;
    fired: boolean;
    actionDef: ActionDefinition;
  }>;
}

export interface WorldClockState {
  speed: number;
  momentum: number;
  threshold: number;
}

export interface PlayerOrder {
  characterInstanceId: string;
  aimId: string;
  act: 'Q' | 'W' | 'E' | 'R';
  decision: number;
  lastSkillId?: string;
  skillStreak?: number;
  extraActionChainSkillIds?: string[];
}

export interface TriggerContextSnapshot {
  intensity: number;
  casterId?: string;
  targetId?: string;
  priority?: number;
  accuracy?: number;
  decision?: number;
}

export interface QueuedAction {
  instanceId: string;
  name: string;
  icon: string;
  sourceName: string;
  sourceDefId: string;
  actionClass: ActionClass;
  actionType: ActionType;
  actionStyle: ActionStyle;
  casterId: string;
  targetId: string;
  priority: number;
  act?: 'Q' | 'W' | 'E' | 'R';
  decision?: number;
  denied: boolean;
  failReason?: string;
  isSelfTargeted?: boolean;
  generatedByTrigger?: boolean;
  ignoredProtections: Array<Protection | 'All'>;
  effects: QueuedEffect[];
  triggerChain?: string[];
  triggerContextSnapshot?: TriggerContextSnapshot;
}

export interface QueuedEffect {
  instanceId: string;
  sourceName: string;
  sourceIcon: string;
  sourceDefId?: string;
  sourceElementInstanceId?: string;
  actionInstanceId?: string;
  actionClass?: ActionClass;
  actionType?: ActionType;
  actionStyle?: ActionStyle;
  actionAct?: 'Q' | 'W' | 'E' | 'R';
  decision?: number;
  effect: EffectDefinition;
  casterId: string;
  targetId: string;
  priority: number;
  intensity: number;
  failed: boolean;
  failReason?: string;
  redirectedBy?: string;
  isFadingReversal?: boolean;
  isFieldAnnouncement?: boolean;
  textOverride?: string;
  metaDepth?: number;
  triggerChain?: string[];
  triggerContextSnapshot?: TriggerContextSnapshot;
  intensityFrozen?: boolean;
  transformed?: boolean;
  critTier?: number;
  generatedByTrigger?: boolean;
  fromActiveCast?: boolean;
}

export interface BattleStep {
  id: string;
  turn: number;
  kind:
    | 'turn_start'
    | 'cast_start'
    | 'cast_interrupt'
    | 'action'
    | 'effect'
    | 'trigger'
    | 'death'
    | 'fade'
    | 'turn_end'
    | 'victory';
  priority: number;
  icon: string;
  casterId?: string;
  targetId?: string;
  casterName?: string;
  targetName?: string;
  summary: string;
  failed?: boolean;
  snapshot: BattleSnapshot;
}

export interface ActiveControlSource {
  key: Denial | Protection;
  casterId: string;
  sourceName: string;
  remainingTurns: number; // -1 for element-backed Modifier (lives until element fades), >0 for timed
  fromElementInstanceId?: string;
}

export interface StatEffectModifierSummary {
  forces?: string[];
  power?: number;
  potential?: number;
  resistance?: number;
  vulnerability?: number;
  netMult?: number;
  critTier?: number;
  critMult?: number;
  defenseMitigated?: number;
  barrierAbsorbed?: number;
  effectMitigated?: number;
  note?: string;
}

export interface StatEffectInstance {
  turn: number;
  casterName: string;
  targetName: string;
  projected?: number;
  effective: number;
  force?: string;
  modifiers?: StatEffectModifierSummary;
}

export interface CharacterBattleStats {
  instanceId: string;
  defId: string;
  name: string;
  icon: string;
  kind: 'Hero' | 'Minion';
  team: TeamSide;
  damageProjected: number;
  damageDealt: number;
  barrierDamageDealt: number;
  overkillDamage: number;
  damageTaken: number;
  damageMitigatedTotal: number;
  damageMitigatedByDefense: number;
  damageMitigatedByBarrier: number;
  damageMitigatedByProtection: number;
  damageMitigatedByEffects: number;
  healingProjected: number;
  healingEffective: number;
  overhealing: number;
  healingReceived: number;
  lifeDrained: number;
  lifeDrainedFrom: number;
  barrierBuilt: number;
  barrierAbsorbed: number;
  barrierBroken: number;
  denialsApplied: number;
  denialsTaken: number;
  denialTurnsApplied: number;
  denialTurnsTaken: number;
  actionsDenied: number;
  successfulDenials: number;
  actionsFailedByDenial: number;
  actionsFailedByProtection: number;
  protectionsGranted: number;
  protectionsTaken: number;
  protectionTurnsApplied: number;
  protectionTurnsTaken: number;
  actionsBlockedByProtection: number;
  successfulProtections: number;
  actionsAvoidedByProtection: number;
  actionsAvoidedByDenial: number;
  castsInterrupted: number;
  actionsProjected: number;
  actionsResolved: number;
  actionsFailed: number;
  critsLanded: number;
  overCritsLanded: number;
  timesCrit: number;
  buffsApplied: number;
  buffsTaken: number;
  buffTurnsApplied: number;
  buffTurnsTaken: number;
  buffsDispelled: number;
  fieldsEstablished: number;
  fieldsDestroyed: number;
  fieldTurnsUp: number;
  minionsSpawned: number;
  minionsDestroyed: number;
  minionTurnsUp: number;
  statusChangesDone: number;
  statusChangesTaken: number;
  statusModsPosCount: number;
  statusModsNegCount: number;
  statusModsPosTotal: number;
  statusModsNegTotal: number;
  forceModsDone: number;
  forceModsPosCount: number;
  forceModsNegCount: number;
  forceModsPosTotal: number;
  forceModsNegTotal: number;
  kills: number;
  deaths: number;
  breakdowns: Record<string, Record<string, number>>;
  instances?: Record<string, Record<string, StatEffectInstance[]>>;
}

export interface BattleSnapshot {
  turn: number;
  winner: TeamSide | 'draw' | null;
  world: WorldClockState;
  awaitingOrderForId?: string | null;
  characters: Record<string, BattleCharacter>;
  allyIds: string[];
  enemyIds: string[];
  activeFields: ActiveElementInstance[];
  stats: Record<string, CharacterBattleStats>;
}

// ---------- Roguelike Adventure Mode Types ----------

export type AdventureEncounterTier = 'standard' | 'elite' | 'boss';

export type AdventurePhase = 'camp' | 'reward' | 'gameover';

export interface AdventurePartyMember {
  slotId: string;
  heroId: string;
  stars?: number; // 0..5 (default 0)
  progressionNodeIds?: string[]; // Selected evolution/progression node IDs (default [])
  persistentMods?: PersistentHeroModifiers;
  talents: HeroTalentAllocation[];
  itemIds: string[];
  bonusMaxHp: number;
  bonusSpeed: number;
  bonusItemSlots: number;
}

export type AdventureRewardOption =
  | {
      id: string;
      kind: 'talent';
      rarity: TalentTier;
      targetSlotId: string;
      talentId: string;
      nextRank: number;
      rankDelta?: number;
    }
  | {
      id: string;
      kind: 'item';
      rarity: TalentTier;
      itemId: string;
    }
  | {
      id: string;
      kind: 'recruit';
      rarity: TalentTier;
      heroId: string;
      isStarUp?: boolean;
      targetSlotId?: string;
      targetStar?: number;
      targetNodeId?: string;
    }
  | {
      id: string;
      kind: 'statBoost';
      rarity: TalentTier;
      targetSlotId: string;
      bonusMaxHp: number;
      bonusSpeed: number;
      bonusItemSlots?: number;
      title: string;
      description: string;
    };

export interface AdventureEncounterPreview {
  wave: number;
  tier: AdventureEncounterTier;
  title: string;
  seed: number;
  enemyHeroIds: string[];
  enemyTalents: HeroTalentAllocation[][];
  enemyItems: string[][];
}

export interface AdventureRunHistoryEntry {
  wave: number;
  tier: AdventureEncounterTier;
  outcome: 'victory' | 'defeat';
  turns: number;
  rewardSummary?: string;
  persistentSummary?: string;
}

export interface AdventureRollRules {
  deckWeights: {
    talent: number; // default 50
    item: number; // default 25
    hero: number; // default 25
  };
  talentSubBucketWeights: {
    heroBound: number; // default 45
    universal: number; // default 25
    infinity: number; // default 30
  };
  ownedTalentWeightMultiplier: number; // default 4
  luckPerWave: number; // default 0.03
  eliteLuckBonus: number; // default 0.35
  bossLuckBonus: number; // default 1.1
  eliteEveryNWaves: number; // default 5
  bossEveryNWaves: number; // default 20
  cardsPerDraft: number; // default 3
}

export interface AdventureRunState {
  id: string;
  seed: number;
  wave: number;
  victories: number;
  maxPartySize: number;
  phase: AdventurePhase;
  rollRules?: AdventureRollRules;
  party: AdventurePartyMember[];
  stashItemIds: string[];
  rerollsRemaining: number;
  pendingRewards: AdventureRewardOption[];
  nextEncounter: AdventureEncounterPreview;
  history: AdventureRunHistoryEntry[];
}

export interface BattleState {
  seed: number;
  rngState: number;
  turn: number;
  nextSeq: number;
  winner: TeamSide | 'draw' | null;
  world: WorldClockState;
  awaitingOrderForId?: string | null;
  characters: Record<string, BattleCharacter>;
  livingIds: string[];
  deadIds: string[];
  activeFields: ActiveElementInstance[];
  stats: Record<string, CharacterBattleStats>;
  persistentDeltas?: Record<string, PersistentHeroModifiers>;
  log: BattleStep[];
  lastModifiedElement?: {
    defId: string;
    category: ElementCategory;
    name: string;
    charges: number;
    instanceId: string;
  };
}
