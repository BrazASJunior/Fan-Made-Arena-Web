import { describe, expect, it } from 'vitest';
import { createSeedDatabase } from '../../data/seedDatabase';
import { migrateDatabaseToLatest } from '../../db/localAdapter';
import type { HeroDef, SkillDef } from '../../types/game';
import {
  buildAdventureEffectiveHero,
  compileAdventureBattleConfig,
  createAdventureRun,
  recordAdventureBattleOutcome,
} from '../adventure';
import {
  createBattleState,
  extractAllyPersistentUpdates,
  formatPersistentDeltaSummary,
  submitTurn,
} from '../battleEngine';
import { createRng } from '../rng';
import { ATOMIC_FORCES, resolveForceAtRuntime } from '../taxonomy';

function makePressureTestFixture() {
  const db = createSeedDatabase();
  const waitSkill: SkillDef = {
    id: 'sk_pq_wait',
    name: 'Wait',
    title: '',
    text: '',
    icon: './assets/images/Tittle.png',
    links: [],
    decisionBounds: 0,
    actions: [],
  };
  const pressureSkill: SkillDef = {
    id: 'sk_pq_gain_pressure',
    name: 'Pump Pressure',
    title: '',
    text: '',
    icon: './assets/images/Tittle.png',
    links: [],
    decisionBounds: 3,
    decisionLabels: ['160', '250', '600'],
    actions: [
      {
        id: 'act_pq_160',
        name: 'Gain 160 Pressure',
        icon: '',
        priority: 200,
        castTime: 0,
        actionClass: 'Ability',
        actionType: 'Harmless',
        actionStyle: 'Magic',
        caster: 'Self',
        target: 'Self',
        decisionBound: 1,
        effects: [
          {
            id: 'fx_pq_160',
            type: 'Buff',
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
            intensity: 160,
            operation: 'Add',
            elementSelector: 'Static',
            entityId: 'buff_pressure',
            canCrit: false,
          },
        ],
      },
      {
        id: 'act_pq_250',
        name: 'Gain 250 Pressure',
        icon: '',
        priority: 200,
        castTime: 0,
        actionClass: 'Ability',
        actionType: 'Harmless',
        actionStyle: 'Magic',
        caster: 'Self',
        target: 'Self',
        decisionBound: 2,
        effects: [
          {
            id: 'fx_pq_250',
            type: 'Buff',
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
            intensity: 250,
            operation: 'Add',
            elementSelector: 'Static',
            entityId: 'buff_pressure',
            canCrit: false,
          },
        ],
      },
      {
        id: 'act_pq_600',
        name: 'Gain 600 Pressure',
        icon: '',
        priority: 200,
        castTime: 0,
        actionClass: 'Ability',
        actionType: 'Harmless',
        actionStyle: 'Magic',
        caster: 'Self',
        target: 'Self',
        decisionBound: 3,
        effects: [
          {
            id: 'fx_pq_600',
            type: 'Buff',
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
            intensity: 600,
            operation: 'Add',
            elementSelector: 'Static',
            entityId: 'buff_pressure',
            canCrit: false,
          },
        ],
      },
    ],
  };

  const dummy: HeroDef = {
    ...structuredClone(db.heroes.find((h) => h.id === 'hero_testiel')!),
    id: 'hero_pq_dummy',
    traitId: 'trait_empty',
    qSkillId: waitSkill.id,
    wSkillId: waitSkill.id,
    eSkillId: waitSkill.id,
    rSkillId: waitSkill.id,
  };

  db.skills.push(waitSkill, pressureSkill);
  db.heroes.push(dummy);

  // Give Squirtle our pressure-testing skill in Q so we can control exact Pressure gains
  const squirtle = db.heroes.find((h) => h.id === 'hero_squirtle')!;
  squirtle.qSkillId = pressureSkill.id;

  return { db, dummy };
}

describe('Phase 3: Persistent Effects, Cross-Battle Quests & Squirtle Torrent Quest', () => {
  it('resolves RandomAtomic Force deterministically to one of the 20 atomic forces', () => {
    const rng1 = createRng(42);
    const rng2 = createRng(42);
    const f1 = resolveForceAtRuntime('RandomAtomic', rng1);
    const f2 = resolveForceAtRuntime('RandomAtomic', rng2);
    expect(ATOMIC_FORCES).toContain(f1);
    expect(f1).toBe(f2);
    expect(resolveForceAtRuntime('Fire', rng1)).toBe('Fire');
  });

  it('persists partial quest progress across Adventure battles and permanently grants random Resistances', () => {
    const { db, dummy } = makePressureTestFixture();
    let run = createAdventureRun(['hero_squirtle'], 1, db, 101);
    run.party[0].talents = [{ talentId: 'talent_squirtle_torrent_quest', rank: 1 }];
    run.nextEncounter.enemyHeroIds = [dummy.id];
    run.nextEncounter.enemyTalents = [[]];
    run.nextEncounter.enemyItems = [[]];

    // --- BATTLE 1: Gain 160 Pressure (0 crossings, 160/200 carried over!) ---
    const cfg1 = compileAdventureBattleConfig(run, db);
    const s1Start = createBattleState(cfg1.allyHeroIds, cfg1.enemyHeroIds, cfg1.matchDb, 1001, {
      allyItems: cfg1.allyItems,
      enemyItems: cfg1.enemyItems,
      allyPersistentMods: cfg1.allyPersistentMods,
    }).state;
    const sq1 = s1Start.livingIds.find((id) => s1Start.characters[id].team === 'allies')!;
    const dm1 = s1Start.livingIds.find((id) => s1Start.characters[id].team === 'enemies')!;

    const s1After = submitTurn(
      s1Start,
      [
        { characterInstanceId: sq1, aimId: sq1, act: 'Q', decision: 1 }, // +160 Pressure
        { characterInstanceId: dm1, aimId: dm1, act: 'Q', decision: 0 },
      ],
      cfg1.matchDb
    ).state;

    expect(s1After.characters[sq1].questCounters?.torrent_pressure).toBe(160);
    const totalResB1 = Object.values(s1After.characters[sq1].resistance).reduce((a, b) => a + b, 0);
    expect(totalResB1).toBe(0);

    const updates1 = extractAllyPersistentUpdates(s1After);
    run = recordAdventureBattleOutcome(run, 'victory', 1, db, updates1);
    expect(run.party[0].persistentMods?.questCounters?.torrent_pressure).toBe(160);
    expect(formatPersistentDeltaSummary(run.party[0].persistentMods)).toEqual([
      'Quest torrent pressure: 160',
    ]);

    // --- BATTLE 2: Enters with 160, gains 250 (= 410 -> 2 crossings, 10 remainder!) ---
    run.nextEncounter.enemyHeroIds = [dummy.id];
    run.nextEncounter.enemyTalents = [[]];
    run.nextEncounter.enemyItems = [[]];
    const cfg2 = compileAdventureBattleConfig(run, db);
    const s2Start = createBattleState(cfg2.allyHeroIds, cfg2.enemyHeroIds, cfg2.matchDb, 2002, {
      allyItems: cfg2.allyItems,
      enemyItems: cfg2.enemyItems,
      allyPersistentMods: cfg2.allyPersistentMods,
    }).state;
    const sq2 = s2Start.livingIds.find((id) => s2Start.characters[id].team === 'allies')!;
    const dm2 = s2Start.livingIds.find((id) => s2Start.characters[id].team === 'enemies')!;
    expect(s2Start.characters[sq2].questCounters?.torrent_pressure).toBe(160);

    const s2After = submitTurn(
      s2Start,
      [
        { characterInstanceId: sq2, aimId: sq2, act: 'Q', decision: 2 }, // +250 Pressure
        { characterInstanceId: dm2, aimId: dm2, act: 'Q', decision: 0 },
      ],
      cfg2.matchDb
    ).state;

    expect(s2After.characters[sq2].questCounters?.torrent_pressure).toBe(10);
    const totalResB2 = Object.values(s2After.characters[sq2].resistance).reduce((a, b) => a + b, 0);
    expect(totalResB2).toBe(2);

    const updates2 = extractAllyPersistentUpdates(s2After);
    run = recordAdventureBattleOutcome(run, 'victory', 1, db, updates2);
    expect(run.party[0].persistentMods?.questCounters?.torrent_pressure).toBe(10);
    const persistedResSum = Object.values(run.party[0].persistentMods?.resistance ?? {}).reduce(
      (a, b) => a + (b ?? 0),
      0
    );
    expect(persistedResSum).toBe(2);
    expect(run.party[0].persistentMods?.persistentCapsUsed?.torrent_pressure_res).toBe(2);

    // Effective hero preview in Camp reflects permanent resistances
    const { hero: effSq } = buildAdventureEffectiveHero(run.party[0], db);
    const effResSum = Object.values(effSq.baseForces?.resistance ?? {}).reduce(
      (a, b) => a + (b ?? 0),
      0
    );
    expect(effResSum).toBe(2);

    // --- BATTLE 3: Starts immediately with the +2 permanent Resistances active ---
    run.nextEncounter.enemyHeroIds = [dummy.id];
    run.nextEncounter.enemyTalents = [[]];
    run.nextEncounter.enemyItems = [[]];
    const cfg3 = compileAdventureBattleConfig(run, db);
    const s3Start = createBattleState(cfg3.allyHeroIds, cfg3.enemyHeroIds, cfg3.matchDb, 3003, {
      allyPersistentMods: cfg3.allyPersistentMods,
    }).state;
    const sq3 = s3Start.livingIds.find((id) => s3Start.characters[id].team === 'allies')!;
    const totalResB3 = Object.values(s3Start.characters[sq3].resistance).reduce((a, b) => a + b, 0);
    expect(totalResB3).toBe(2);
    expect(s3Start.characters[sq3].questCounters?.torrent_pressure).toBe(10);
  });

  it('enforces rank-scaled persistent cap (100 * rank) and unlocks headroom when ranking up', () => {
    const { db, dummy } = makePressureTestFixture();
    let run = createAdventureRun(['hero_squirtle'], 1, db, 202);
    run.party[0].talents = [{ talentId: 'talent_squirtle_torrent_quest', rank: 1 }]; // cap = 100
    run.party[0].persistentMods = {
      resistance: { Fire: 99 },
      persistentCapsUsed: { torrent_pressure_res: 99 },
      questCounters: { torrent_pressure: 0 },
    };
    run.nextEncounter.enemyHeroIds = [dummy.id];
    run.nextEncounter.enemyTalents = [[]];
    run.nextEncounter.enemyItems = [[]];

    // +600 Pressure = 3 crossings requested, but only 1 remaining before Rank 1 cap (100)
    const cfg1 = compileAdventureBattleConfig(run, db);
    const s1Start = createBattleState(cfg1.allyHeroIds, cfg1.enemyHeroIds, cfg1.matchDb, 4004, {
      allyPersistentMods: cfg1.allyPersistentMods,
    }).state;
    const sq1 = s1Start.livingIds.find((id) => s1Start.characters[id].team === 'allies')!;
    const dm1 = s1Start.livingIds.find((id) => s1Start.characters[id].team === 'enemies')!;
    const s1After = submitTurn(
      s1Start,
      [
        { characterInstanceId: sq1, aimId: sq1, act: 'Q', decision: 3 },
        { characterInstanceId: dm1, aimId: dm1, act: 'Q', decision: 0 },
      ],
      cfg1.matchDb
    ).state;

    const totalRes1 = Object.values(s1After.characters[sq1].resistance).reduce((a, b) => a + b, 0);
    expect(totalRes1).toBe(100);
    expect(s1After.characters[sq1].persistentCapsUsed?.torrent_pressure_res).toBe(100);

    run = recordAdventureBattleOutcome(run, 'victory', 1, db, extractAllyPersistentUpdates(s1After));

    // Rank up to Rank 2 (cap = 200) -> +600 Pressure now grants ALL 3 resistances (100 -> 103)!
    run.party[0].talents = [{ talentId: 'talent_squirtle_torrent_quest', rank: 2 }];
    const cfg2 = compileAdventureBattleConfig(run, db);
    const s2Start = createBattleState(cfg2.allyHeroIds, cfg2.enemyHeroIds, cfg2.matchDb, 5005, {
      allyPersistentMods: cfg2.allyPersistentMods,
    }).state;
    const sq2 = s2Start.livingIds.find((id) => s2Start.characters[id].team === 'allies')!;
    const dm2 = s2Start.livingIds.find((id) => s2Start.characters[id].team === 'enemies')!;
    const s2After = submitTurn(
      s2Start,
      [
        { characterInstanceId: sq2, aimId: sq2, act: 'Q', decision: 3 },
        { characterInstanceId: dm2, aimId: dm2, act: 'Q', decision: 0 },
      ],
      cfg2.matchDb
    ).state;

    const totalRes2 = Object.values(s2After.characters[sq2].resistance).reduce((a, b) => a + b, 0);
    expect(totalRes2).toBe(103);
    expect(s2After.characters[sq2].persistentCapsUsed?.torrent_pressure_res).toBe(103);
  });

  it('migrates v10 databases to v11 cleanly and adds Squirtle Torrent Quest talent', () => {
    const v10 = {
      ...createSeedDatabase(),
      version: 10,
      talents: createSeedDatabase().talents!.filter((t) => t.id !== 'talent_squirtle_torrent_quest'),
    };
    const migrated = migrateDatabaseToLatest(v10);
    expect(migrated.version).toBe(11);
    const qTal = migrated.talents!.find((t) => t.id === 'talent_squirtle_torrent_quest');
    expect(qTal).toBeDefined();
    expect(qTal!.heroIds).toEqual(['hero_squirtle']);
  });
});
