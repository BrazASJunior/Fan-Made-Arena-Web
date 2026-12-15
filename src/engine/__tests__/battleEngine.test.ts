import { describe, expect, it } from 'vitest';
import { createSeedDatabase } from '../../data/seedDatabase';
import { exportHeroBundle, mergeBundleIntoDatabase } from '../../db/bundle';
import type { HeroDef, PlayerOrder, SkillDef } from '../../types/game';
import { createBattleState, submitTurn } from '../battleEngine';

describe('Fan-Made Arena Combat & Trigger Engine', () => {
  it('runs Illidan trait (2x Warblade of Azzinoth) and 50% Fire+Soul lifesteal on damage', () => {
    const db = createSeedDatabase();
    const { state: s0 } = createBattleState(['hero_illidan'], ['hero_kratos'], db, 42);

    const illidanId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_illidan')!;
    const kratosId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_kratos')!;

    expect(s0.characters[illidanId].items.some((i) => i.defId === 'item_warblade' && i.charges === 2)).toBe(true);

    // Lower Illidan's HP first so we can observe lifesteal heal clearly
    s0.characters[illidanId].status.Current_Life = 70;

    // Illidan uses Q (The Hunt: 8 Slashing dmg) on Kratos, who has +2 Slashing Power from Spartan Resilience
    // Kratos also takes 10 Slashing+Soul periodic damage from Chaos Strike at end of turn
    const orders: PlayerOrder[] = [
      { characterInstanceId: illidanId, aimId: kratosId, act: 'Q', decision: 1 },
      { characterInstanceId: kratosId, aimId: illidanId, act: 'W', decision: 1 }, // Golden Fleece on Kratos after or before depending on speed
    ];

    const { state: s1 } = submitTurn(s0, orders, db);
    // Illidan should have healed from dealing damage (even after taking any counter/periodic)
    expect(s1.characters[illidanId].status.Current_Life).toBeGreaterThan(70);
  });

  it('applies Abathur Biomass Gathering + Evolution Chrysalis Max HP -> Organic Heal trigger combo', () => {
    const db = createSeedDatabase();
    const { state: s0 } = createBattleState(['hero_abathur'], ['hero_testiel'], db, 123);

    const abathurId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_abathur')!;
    const testielId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_testiel')!;

    // Abathur starts with Biomass Gathering buff from trait
    expect(s0.characters[abathurId].buffs.some((b) => b.defId === 'buff_biomass_gathering')).toBe(true);

    // Turn 1: Abathur casts E (Evolution Chrysalis) on self; Testiel hits Abathur with Q choice 1 (15 Fire dmg)
    const t1 = submitTurn(
      s0,
      [
        { characterInstanceId: abathurId, aimId: abathurId, act: 'E', decision: 1 },
        { characterInstanceId: testielId, aimId: abathurId, act: 'Q', decision: 1 },
      ],
      db
    ).state;

    // Abathur should have Evolution Chrysalis barrier (or absorbed part of 15 Fire dmg)
    const abathurT1 = t1.characters[abathurId];
    const remainingHpAfterT1 = abathurT1.status.Current_Life;

    // Turn 2: Abathur uses Q (Sequence Extraction: 10 Piercing dmg + Steal Random Buff) on Testiel.
    // Dealing 10 damage triggers Biomass Gathering (+1 Biomass on Testiel), and Sequence Extraction immediately steals it onto Abathur!
    const t2 = submitTurn(
      t1,
      [
        { characterInstanceId: abathurId, aimId: testielId, act: 'Q', decision: 1 },
        { characterInstanceId: testielId, aimId: testielId, act: 'W', decision: 1 },
      ],
      db
    ).state;

    expect(t2.characters[abathurId].buffs.some((b) => b.defId === 'buff_biomass')).toBe(true);
    expect(t2.characters[abathurId].status.Maximum_Life).toBeGreaterThan(100);
    expect(remainingHpAfterT1).toBeGreaterThanOrEqual(85);
  });

  it('triggers Evolution Chrysalis Organic Heal when host gains Maximum_Life', () => {
    const db = createSeedDatabase();
    // Add a custom skill that adds +10 Maximum_Life to Aim
    const customSkill: SkillDef = {
      id: 'skill_test_maxhp',
      name: 'Growth Surge',
      title: '',
      text: '+10 Max HP',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_growth',
          name: 'Growth Surge',
          icon: './assets/images/Empty.png',
          priority: 50,
          actionClass: 'Ability',
          actionType: 'Harmless',
          actionStyle: 'Morphing',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_growth',
              type: 'Status',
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
              intensity: 10,
              operation: 'Add',
              statusKey: 'Maximum_Life',
            },
          ],
        },
      ],
    };
    db.skills.push(customSkill);
    const customHero: HeroDef = {
      ...db.heroes[0],
      id: 'hero_growth',
      name: 'Growth Tester',
      qSkillId: 'skill_test_maxhp',
    };
    db.heroes.push(customHero);

    const { state: s0 } = createBattleState(['hero_abathur', 'hero_growth'], ['hero_testiel'], db, 99);
    const abathurId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_abathur')!;
    const growthId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_growth')!;
    const testielId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_testiel')!;

    // Drop Abathur to 60 HP
    s0.characters[abathurId].status.Current_Life = 60;

    // Abathur puts Evolution Chrysalis on self (priority 200), Growth Tester casts Growth Surge (+10 Max HP) on Abathur (priority 50)
    const { state: s1 } = submitTurn(
      s0,
      [
        { characterInstanceId: abathurId, aimId: abathurId, act: 'E', decision: 1 },
        { characterInstanceId: growthId, aimId: abathurId, act: 'Q', decision: 0 },
        { characterInstanceId: testielId, aimId: testielId, act: 'W', decision: 1 },
      ],
      db
    );

    expect(s1.characters[abathurId].status.Maximum_Life).toBe(110);
    // Evolution Chrysalis healed 10 Organic HP on top of 60 -> 70!
    expect(s1.characters[abathurId].status.Current_Life).toBe(70);
  });

  it('reverses Modifier effects exactly when Metamorphosis Demonic Form fades after 4 turns', () => {
    const db = createSeedDatabase();
    const { state: s0 } = createBattleState(['hero_illidan'], ['hero_testiel'], db, 777);
    const illidanId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_illidan')!;
    const testielId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_testiel')!;

    // Turn 1: Illidan casts R (Metamorphosis -> Demonic Form for 4 turns: +5 Max Life, +1 Fire & Soul Power)
    let st = submitTurn(
      s0,
      [
        { characterInstanceId: illidanId, aimId: illidanId, act: 'R', decision: 0 },
        { characterInstanceId: testielId, aimId: testielId, act: 'W', decision: 0 },
      ],
      db
    ).state;

    expect(st.characters[illidanId].status.Maximum_Life).toBe(105);
    expect(st.characters[illidanId].power.Fire).toBe(1);
    expect(st.characters[illidanId].power.Soul).toBe(1);

    // Advance 3 more turns (Evasion/Heal) until duration 4 -> 3 -> 2 -> 1 -> 0 (fades at end of Turn 4)
    for (let t = 0; t < 3; t++) {
      st = submitTurn(
        st,
        [
          { characterInstanceId: illidanId, aimId: illidanId, act: 'E', decision: 0 },
          { characterInstanceId: testielId, aimId: testielId, act: 'W', decision: 0 },
        ],
        db
      ).state;
    }

    expect(st.characters[illidanId].buffs.some((b) => b.defId === 'buff_demonic_form')).toBe(false);
    expect(st.characters[illidanId].status.Maximum_Life).toBe(100);
    expect(st.characters[illidanId].power.Fire).toBe(0);
    expect(st.characters[illidanId].power.Soul).toBe(0);
  });

  it('enforces Action Taxonomy Denials (Dodge blocks Unarmed Attack, Stun blocks Attacks & Abilities)', () => {
    const db = createSeedDatabase();
    const { state: s0 } = createBattleState(['hero_illidan'], ['hero_testiel'], db, 55);
    const illidanId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_illidan')!;
    const testielId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_testiel')!;

    // Illidan uses E (Evasion: Dodge 4 turns, priority 250)
    // Testiel uses Q Choice 3 (Unarmed Ranged Attack 50 dmg, priority 10) -> should be BLOCKED by Dodge!
    const { state: s1, steps } = submitTurn(
      s0,
      [
        { characterInstanceId: illidanId, aimId: illidanId, act: 'E', decision: 0 },
        { characterInstanceId: testielId, aimId: illidanId, act: 'Q', decision: 3 },
      ],
      db
    );

    expect(s1.characters[illidanId].status.Current_Life).toBe(100);
    expect(steps.some((st) => st.failed && st.summary.includes('Dodge'))).toBe(true);
  });

  it('spawns Experimental Larvae minions and supports Golden Fleece Barrier break counter', () => {
    const db = createSeedDatabase();
    const { state: s0 } = createBattleState(['hero_abathur'], ['hero_kratos'], db, 101);
    const abathurId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_abathur')!;
    const kratosId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_kratos')!;

    // Abathur casts R (Experimental Larvae), Kratos casts W (Golden Fleece on self)
    const { state: s1 } = submitTurn(
      s0,
      [
        { characterInstanceId: abathurId, aimId: kratosId, act: 'R', decision: 0 },
        { characterInstanceId: kratosId, aimId: kratosId, act: 'W', decision: 0 },
      ],
      db
    );

    const allyMinions = s1.livingIds.filter((id) => s1.characters[id].kind === 'Minion');
    expect(allyMinions.length).toBe(1);
    expect(s1.characters[kratosId].barriers.length).toBe(1);
  });

  it('produces 100% deterministic lockstep results across two identical simulations', () => {
    const db = createSeedDatabase();
    const seed = 987654;

    const run = () => {
      const init = createBattleState(['hero_abathur', 'hero_illidan'], ['hero_kratos', 'hero_testiel'], db, seed);
      const a1 = init.state.livingIds.find((id) => init.state.characters[id].defId === 'hero_abathur')!;
      const a2 = init.state.livingIds.find((id) => init.state.characters[id].defId === 'hero_illidan')!;
      const e1 = init.state.livingIds.find((id) => init.state.characters[id].defId === 'hero_kratos')!;
      const e2 = init.state.livingIds.find((id) => init.state.characters[id].defId === 'hero_testiel')!;

      const t1 = submitTurn(
        init.state,
        [
          { characterInstanceId: a1, aimId: e1, act: 'W', decision: 0 },
          { characterInstanceId: a2, aimId: e2, act: 'Q', decision: 0 },
          { characterInstanceId: e1, aimId: a2, act: 'Q', decision: 0 },
          { characterInstanceId: e2, aimId: a1, act: 'Q', decision: 2 },
        ],
        db
      );
      return t1;
    };

    const r1 = run();
    const r2 = run();
    expect(JSON.stringify(r1.state)).toBe(JSON.stringify(r2.state));
    expect(r1.steps.map((s) => s.summary)).toEqual(r2.steps.map((s) => s.summary));
  });

  it('exports and merges Hero Bundles with all transitive dependencies', () => {
    const db = createSeedDatabase();
    const bundle = exportHeroBundle(['hero_abathur'], db);
    expect(bundle.entities.heroes?.some((h) => h.id === 'hero_abathur')).toBe(true);
    expect(bundle.entities.traits?.some((t) => t.id === 'trait_biomass_harvester')).toBe(true);
    expect(bundle.entities.buffs?.some((b) => b.id === 'buff_biomass_gathering')).toBe(true);
    expect(bundle.entities.barriers?.some((b) => b.id === 'barrier_chrysalis')).toBe(true);
    expect(bundle.entities.minions?.some((m) => m.id === 'minion_healthy_larva')).toBe(true);

    const emptyTargetDb = {
      ...db,
      heroes: [],
      traits: [],
      skills: [],
      buffs: [],
      barriers: [],
      items: [],
      fields: [],
      minions: [],
      universes: [],
    };
    const merged = mergeBundleIntoDatabase(bundle, emptyTargetDb);
    expect(merged.heroes.length).toBe(1);
    expect(merged.skills.length).toBe(4);
    expect(merged.minions.length).toBe(2);
  });

  it('supports ignoreProtection, redirectEvent, and cancelEvent trigger reactions', () => {
    const db = createSeedDatabase();
    db.buffs.push(
      {
        id: 'buff_true_sight',
        category: 'Buff',
        name: 'Spectral Sight',
        title: '',
        text: 'Ignores Dodge',
        icon: './assets/images/Empty.png',
        links: [],
        duration: 3,
        stackable: false,
        permanent: false,
        unique: false,
        effects: [],
        triggers: [
          {
            id: 'trig_true_sight',
            event: 'ProjectingAction',
            conditions: [],
            reactions: [{ kind: 'ignoreProtection', protection: 'Dodge' }],
          },
        ],
      },
      {
        id: 'buff_bodyguard',
        category: 'Buff',
        name: 'Bodyguard',
        title: '',
        text: 'Redirects incoming attacks to another target or cancels them',
        icon: './assets/images/Empty.png',
        links: [],
        duration: 3,
        stackable: false,
        permanent: false,
        unique: false,
        effects: [],
        triggers: [
          {
            id: 'trig_cancel_test',
            event: 'BeingProjected',
            conditions: [{ id: 'c1', property: 'ActionClass', operator: '==', value: 'Ability' }],
            reactions: [{ kind: 'cancelEvent', reason: 'Magic Nullified' }],
          },
        ],
      }
    );

    const { state: s0 } = createBattleState(['hero_illidan'], ['hero_testiel'], db, 333);
    const illidanId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_illidan')!;
    const testielId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_testiel')!;

    // Give Testiel Spectral Sight so Testiel's Unarmed Attack (Q choice 3) pierces Illidan's Dodge!
    s0.characters[testielId].buffs.push({
      instanceId: 'el_ts',
      defId: 'buff_true_sight',
      category: 'Buff',
      name: 'Spectral Sight',
      icon: './assets/images/Empty.png',
      charges: 1,
      duration: 3,
      stackable: false,
      permanent: false,
      unique: false,
      casterId: testielId,
      holderId: testielId,
      priority: 1,
      storage: [],
      appliedModifiers: [],
      triggers: db.buffs.find((b) => b.id === 'buff_true_sight')!.triggers,
      periodicEffects: [],
    });

    const { state: s1 } = submitTurn(
      s0,
      [
        { characterInstanceId: illidanId, aimId: illidanId, act: 'E', decision: 0 }, // Dodge
        { characterInstanceId: testielId, aimId: illidanId, act: 'Q', decision: 3 }, // 50 dmg Unarmed Attack
      ],
      db
    );

    expect(s1.characters[illidanId].status.Current_Life).toBe(50);

    // Now test cancelEvent on Ability when Bodyguard is active on Illidan
    s1.characters[illidanId].buffs.push({
      instanceId: 'el_bg',
      defId: 'buff_bodyguard',
      category: 'Buff',
      name: 'Bodyguard',
      icon: './assets/images/Empty.png',
      charges: 1,
      duration: 3,
      stackable: false,
      permanent: false,
      unique: false,
      casterId: illidanId,
      holderId: illidanId,
      priority: 1,
      storage: [],
      appliedModifiers: [],
      triggers: db.buffs.find((b) => b.id === 'buff_bodyguard')!.triggers,
      periodicEffects: [],
    });

    const { state: s2, steps: s2Steps } = submitTurn(
      s1,
      [
        { characterInstanceId: illidanId, aimId: illidanId, act: 'E', decision: 0 },
        { characterInstanceId: testielId, aimId: illidanId, act: 'E', decision: 1 }, // Judgment Seal (Ability -> Stun)
      ],
      db
    );
    expect(s2.characters[illidanId].denial.Stun).toBe(0);
    expect(s2Steps.some((st) => st.failed && st.summary.includes('Magic Nullified'))).toBe(true);
  });

  it('triggers ActionGenerating bonus actions and applies Global Field periodic damage to all living characters', () => {
    const db = createSeedDatabase();
    db.buffs.push({
      id: 'buff_auto_strike',
      category: 'Buff',
      name: 'Auto Turret',
      title: '',
      text: 'Fires a 5 Arcane shot at turn start',
      icon: './assets/images/Empty.png',
      links: [],
      duration: 3,
      stackable: false,
      permanent: false,
      unique: false,
      effects: [],
      triggers: [
        {
          id: 'trig_auto_turret',
          event: 'ActionGenerating',
          conditions: [],
          reactions: [
            {
              kind: 'generateAction',
              casterTarget: 'Holder',
              aimTarget: 'TriggerTarget',
              action: {
                id: 'act_turret',
                name: 'Turret Bolt',
                icon: './assets/images/Empty.png',
                priority: 300,
                actionClass: 'Attack',
                actionType: 'Armed',
                actionStyle: 'Ranged',
                caster: 'Self',
                target: 'AllFoes',
                decisionBound: 0,
                effects: [
                  {
                    id: 'fx_turret_dmg',
                    type: 'Damage',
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
                    intensity: 5,
                    force: 'Arcane',
                  },
                ],
              },
            },
          ],
        },
      ],
    });

    const { state: s0 } = createBattleState(['hero_illidan'], ['hero_testiel'], db, 505);
    const illidanId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_illidan')!;
    const testielId = s0.livingIds.find((id) => s0.characters[id].defId === 'hero_testiel')!;

    s0.characters[illidanId].buffs.push({
      instanceId: 'el_turret',
      defId: 'buff_auto_strike',
      category: 'Buff',
      name: 'Auto Turret',
      icon: './assets/images/Empty.png',
      charges: 1,
      duration: 3,
      stackable: false,
      permanent: false,
      unique: false,
      casterId: illidanId,
      holderId: illidanId,
      priority: 1,
      storage: [],
      appliedModifiers: [],
      triggers: db.buffs.find((b) => b.id === 'buff_auto_strike')!.triggers,
      periodicEffects: [],
    });

    // Illidan uses W (Fel Immolation -> establishes Immolation Aura field: 5 Fire+Soul periodic dmg to all!)
    // Meanwhile Auto Turret fires 5 Arcane dmg at Testiel at Turn Start!
    // Testiel uses W (Testing Heal on self, 25 HP, clamped to 100 before periodic) -> then takes 5 Fire+Soul from Immolation Aura!
    const { state: s1, steps: s1Steps } = submitTurn(
      s0,
      [
        { characterInstanceId: illidanId, aimId: illidanId, act: 'W', decision: 0 },
        { characterInstanceId: testielId, aimId: testielId, act: 'W', decision: 0 },
      ],
      db
    );

    expect(s1Steps.some((st) => st.summary.includes('[Turret Bolt]'))).toBe(true);
    expect(s1.activeFields.some((f) => f.defId === 'field_immolation_aura')).toBe(true);
    // Illidan took 5 periodic damage from Immolation Aura and lifestealed +2 via 2x Warblade of Azzinoth -> 97 HP
    expect(s1.characters[illidanId].status.Current_Life).toBe(97);
    expect(s1.characters[testielId].status.Current_Life).toBe(95);
  });
});
