import type { Force, TalentDef, TalentSkillSlot } from '../types/game';

const BASE_ICON = './assets/images/Tittle.png';

const GROUP_FORCES_PHASE2: Force[] = [
  'Physical',
  'Elemental',
  'Natural',
  'Mystical',
  'Sensory',
  'Critical',
];

const FORCE_STAT_SPECS: Array<{
  statType: 'Power' | 'Bonus' | 'Resistance' | 'Vulnerability';
  key: 'power' | 'potential' | 'resistance' | 'guard';
  labelSuffix: string;
  amountExpr: string;
  descFn: (force: Force) => string;
}> = [
  {
    statType: 'Power',
    key: 'power',
    labelSuffix: 'Power',
    amountExpr: '10 * rank',
    descFn: (f) => `Grants +10 ${f} Power per rank (stacks infinitely).`,
  },
  {
    statType: 'Bonus',
    key: 'potential',
    labelSuffix: 'Potential',
    amountExpr: '10 * rank',
    descFn: (f) =>
      f === 'Critical'
        ? 'Grants +10 Critical Potential (+10% crit chance) per rank (stacks infinitely).'
        : `Grants +10 ${f} Potential per rank (stacks infinitely).`,
  },
  {
    statType: 'Resistance',
    key: 'resistance',
    labelSuffix: 'Resistance',
    amountExpr: '10 * rank',
    descFn: (f) =>
      f === 'Critical'
        ? 'Grants +10 Critical Resistance (-10% crit taken chance) per rank (stacks infinitely).'
        : `Grants +10 ${f} Resistance per rank (stacks infinitely).`,
  },
  {
    statType: 'Vulnerability',
    key: 'guard',
    labelSuffix: 'Guard',
    amountExpr: '-10 * rank',
    descFn: (f) => `Reduces ${f} Vulnerability by 10 per rank (stacks infinitely).`,
  },
];

const SLOT_LABELS: Record<TalentSkillSlot, { short: string; name: string }> = {
  TRAIT: { short: 'trait', name: 'Trait' },
  Q: { short: 'q', name: 'Basic (Q)' },
  W: { short: 'w', name: 'Signature (W)' },
  E: { short: 'e', name: 'Auxiliary (E)' },
  R: { short: 'r', name: 'Alternative (R)' },
  ALL_SKILLS: { short: 'all', name: 'All Skills' },
};

export function createPhase2UniversalTalents(): TalentDef[] {
  const talents: TalentDef[] = [];

  // 1. Status Infinity Talents (+10 Max HP / +10 Speed per rank)
  talents.push(
    {
      id: 'talent_inf_max_hp',
      name: 'Vitality Surge',
      title: 'Infinity Talent · Status',
      text: 'Grants +10 Maximum Life per rank. Always available and stacks infinitely.',
      icon: BASE_ICON,
      links: [],
      isUniversal: true,
      isInfinity: true,
      tier: 'common',
      maxRank: 5,
      patches: [
        {
          id: 'tp_inf_hp',
          kind: 'modifyHeroStat',
          stat: 'Maximum_Life',
          amountExpr: '10 * rank',
        },
      ],
    },
    {
      id: 'talent_inf_speed',
      name: 'Swiftness Surge',
      title: 'Infinity Talent · Status',
      text: 'Grants +10 Speed per rank. Always available and stacks infinitely.',
      icon: BASE_ICON,
      links: [],
      isUniversal: true,
      isInfinity: true,
      tier: 'common',
      maxRank: 5,
      patches: [
        {
          id: 'tp_inf_spd',
          kind: 'modifyHeroStat',
          stat: 'Speed',
          amountExpr: '10 * rank',
        },
      ],
    }
  );

  // 2. Group Force + Critical Infinity Talents (24 total, balanced 1:1 with status at +/-10 per rank)
  for (const force of GROUP_FORCES_PHASE2) {
    for (const spec of FORCE_STAT_SPECS) {
      talents.push({
        id: `talent_inf_force_${force.toLowerCase()}_${spec.key}`,
        name: `${force} ${spec.labelSuffix}`,
        title: `Infinity Talent · ${force}`,
        text: spec.descFn(force),
        icon: BASE_ICON,
        links: [],
        isUniversal: true,
        isInfinity: true,
        tier: 'common',
        maxRank: 5,
        patches: [
          {
            id: `tp_inf_${force.toLowerCase()}_${spec.key}`,
            kind: 'modifyHeroForce',
            statType: spec.statType,
            force,
            amountExpr: spec.amountExpr,
          },
        ],
      });
    }
  }

  // 3. Action-Agnostic Slot Scaling Infinity Talents (+20% Intensity / Duration / Casting Speed per rank)
  const slots: TalentSkillSlot[] = ['TRAIT', 'Q', 'W', 'E', 'R'];
  for (const slot of slots) {
    const meta = SLOT_LABELS[slot];
    talents.push(
      {
        id: `talent_inf_slot_${meta.short}_intensity`,
        name: `${meta.name} Potency`,
        title: `Infinity Talent · ${meta.name}`,
        text: `Increases ${meta.name} intensity by +20% per rank. Stacks infinitely.`,
        icon: BASE_ICON,
        links: [],
        isUniversal: true,
        isInfinity: true,
        slotRequirements: [{ slot }],
        tier: 'common',
        maxRank: 5,
        patches: [
          {
            id: `tp_inf_slot_${meta.short}_int`,
            kind: 'scaleSlotEffects',
            targetSlot: slot,
            effectFilter: 'all',
            intensityMultiplierExpr: '1 + 0.2 * rank',
          },
        ],
      },
      {
        id: `talent_inf_slot_${meta.short}_duration`,
        name: `${meta.name} Persistence`,
        title: `Infinity Talent · ${meta.name}`,
        text: `Increases non-permanent durations of ${meta.name} by +20% per rank. Stacks infinitely.`,
        icon: BASE_ICON,
        links: [],
        isUniversal: true,
        isInfinity: true,
        slotRequirements: [{ slot, requiresNonPermanentDuration: true }],
        tier: 'common',
        maxRank: 5,
        patches: [
          {
            id: `tp_inf_slot_${meta.short}_dur`,
            kind: 'scaleSlotEffects',
            targetSlot: slot,
            effectFilter: 'timed',
            durationMultiplierExpr: '1 + 0.2 * rank',
          },
        ],
      },
      {
        id: `talent_inf_slot_${meta.short}_cast_speed`,
        name: `${meta.name} Haste`,
        title: `Infinity Talent · ${meta.name}`,
        text: `Increases ${meta.name} casting speed by +20% per rank. Stacks infinitely.`,
        icon: BASE_ICON,
        links: [],
        isUniversal: true,
        isInfinity: true,
        slotRequirements: [{ slot, requiresCastTime: true }],
        tier: 'common',
        maxRank: 5,
        patches: [
          {
            id: `tp_inf_slot_${meta.short}_spd`,
            kind: 'scaleSlotEffects',
            targetSlot: slot,
            effectFilter: 'all',
            castSpeedBonusPctExpr: '20 * rank',
          },
        ],
      }
    );
  }

  // 4. The 5 Non-Infinity Legendary Agnostic Talents
  talents.push(
    {
      id: 'talent_leg_born_this_way',
      name: 'Born This Way',
      title: 'Legendary Agnostic Talent · Trait',
      text: 'Your Trait triggers again every 3 World Turns.',
      icon: BASE_ICON,
      links: [],
      isUniversal: true,
      isInfinity: false,
      slotRequirements: [{ slot: 'TRAIT' }],
      tier: 'legendary',
      maxRank: 1,
      patches: [
        {
          id: 'tp_leg_born_this_way',
          kind: 'addEffect',
          targetType: 'slot',
          targetSlot: 'TRAIT',
          actionPosition: 'last',
          effect: {
            id: 'fx_leg_born_this_way',
            type: 'CastAction',
            classification: 'Periodic',
            periodTurns: 3,
            order: 0,
            absolutePriority: false,
            priority: 0,
            absoluteChance: true,
            chance: 100,
            accuracy: 100,
            caster: 'Caster',
            target: 'Self',
            decisionBound: 0,
            intensity: 0,
            castTargetKind: 'slot',
            castSlot: 'TRAIT',
            castDecisionMode: 'inherit',
            canCrit: false,
          },
        },
      ],
    },
    {
      id: 'talent_leg_twin_strikes',
      name: 'Twin Strikes',
      title: 'Legendary Agnostic Talent · Basic (Q)',
      text: 'Your Basic skill (Q) is cast twice at full intensity.',
      icon: BASE_ICON,
      links: [],
      isUniversal: true,
      isInfinity: false,
      slotRequirements: [{ slot: 'Q' }],
      tier: 'legendary',
      maxRank: 1,
      patches: [
        {
          id: 'tp_leg_twin_strikes',
          kind: 'addEffect',
          targetType: 'slot',
          targetSlot: 'Q',
          actionPosition: 'last',
          effect: {
            id: 'fx_leg_twin_strikes',
            type: 'CastAction',
            classification: 'Instant',
            order: 0,
            absolutePriority: false,
            priority: 0,
            absoluteChance: true,
            chance: 100,
            accuracy: 100,
            caster: 'Caster',
            target: 'Aim',
            decisionBound: 0,
            intensity: 0,
            castTargetKind: 'slot',
            castSlot: 'Q',
            castDecisionMode: 'inherit',
            canCrit: false,
          },
        },
      ],
    },
    {
      id: 'talent_leg_what_i_am_known_for',
      name: 'What I Am Known For',
      title: 'Legendary Agnostic Talent · Signature (W)',
      text: 'Your Signature skill (W) has double intensity.',
      icon: BASE_ICON,
      links: [],
      isUniversal: true,
      isInfinity: false,
      slotRequirements: [{ slot: 'W' }],
      tier: 'legendary',
      maxRank: 1,
      patches: [
        {
          id: 'tp_leg_known_for',
          kind: 'scaleSlotEffects',
          targetSlot: 'W',
          effectFilter: 'all',
          intensityMultiplierExpr: '2',
        },
      ],
    },
    {
      id: 'talent_leg_stay_a_little_longer',
      name: 'Stay a Little Longer',
      title: 'Legendary Agnostic Talent · Auxiliary (E)',
      text: 'Your Auxiliary skill (E) has double duration (including applied Buff/Barrier/Field durations).',
      icon: BASE_ICON,
      links: [],
      isUniversal: true,
      isInfinity: false,
      slotRequirements: [{ slot: 'E', requiresNonPermanentDuration: true }],
      tier: 'legendary',
      maxRank: 1,
      patches: [
        {
          id: 'tp_leg_stay_longer',
          kind: 'scaleSlotEffects',
          targetSlot: 'E',
          effectFilter: 'timed',
          durationMultiplierExpr: '2',
        },
      ],
    },
    {
      id: 'talent_leg_dont_need_to_stop',
      name: "I Don't Even Need to Stop",
      title: 'Legendary Agnostic Talent · Alternative (R)',
      text: 'Your Alternative skill (R) grants an extra action (regenerates Momentum to 1000 after cast), but cannot be used twice in a row.',
      icon: BASE_ICON,
      links: [],
      isUniversal: true,
      isInfinity: false,
      slotRequirements: [{ slot: 'R' }],
      tier: 'legendary',
      maxRank: 1,
      patches: [
        {
          id: 'tp_leg_no_stop_momentum',
          kind: 'addEffect',
          targetType: 'slot',
          targetSlot: 'R',
          actionPosition: 'last',
          effect: {
            id: 'fx_leg_no_stop_momentum',
            type: 'Status',
            classification: 'Instant',
            order: 0,
            absolutePriority: false,
            priority: 0,
            absoluteChance: true,
            chance: 100,
            accuracy: 100,
            caster: 'Caster',
            target: 'Self',
            decisionBound: 0,
            intensity: 1000,
            operation: 'Add',
            statusKey: 'Momentum',
            canCrit: false,
          },
        },
      ],
    },
    {
      id: 'talent_squirtle_torrent_quest',
      name: 'Torrential Temperance',
      title: 'Squirtle Quest Talent · Torrent',
      text: 'Every 200 Pressure you gain permanently grants you +1 random Resistance (up to 100/200/300/400/500 total depending on rank). Partial progress persists between battles.',
      icon: './assets/images/skills/Torrent.jpeg',
      links: [
        { collection: 'buffs', id: 'buff_torrent' },
        { collection: 'buffs', id: 'buff_pressure' },
      ],
      heroIds: ['hero_squirtle'],
      isUniversal: false,
      isInfinity: false,
      tier: 'common',
      maxRank: 5,
      patches: [
        {
          id: 'tp_sq_torrent_quest',
          kind: 'addTrigger',
          targetType: 'element',
          targetElementId: 'buff_torrent',
          trigger: {
            id: 'trig_torrent_pressure_quest',
            label: 'Torrent Pressure Quest',
            event: 'GettingApplied',
            conditions: [
              {
                id: 'cond_torrent_is_pressure',
                mode: 'property',
                property: 'EffectElementId',
                operator: '==',
                value: 'buff_pressure',
              },
            ],
            reactions: [
              {
                kind: 'advanceQuest',
                questKey: 'torrent_pressure',
                threshold: 200,
                rewardEffect: {
                  id: 'fx_torrent_quest_res',
                  type: 'Resistance',
                  classification: 'Instant',
                  order: 0,
                  absolutePriority: false,
                  priority: 0,
                  absoluteChance: true,
                  chance: 100,
                  accuracy: 100,
                  caster: 'Caster',
                  target: 'Self',
                  decisionBound: 0,
                  intensity: 1,
                  operation: 'Add',
                  force: 'RandomAtomic',
                  canCrit: false,
                  persistent: true,
                  persistentKey: 'torrent_pressure_res',
                  persistentCapFormula: { mode: 'expr', expression: '100 * rank' },
                },
              },
            ],
          },
        },
      ],
    }
  );

  return talents;
}
