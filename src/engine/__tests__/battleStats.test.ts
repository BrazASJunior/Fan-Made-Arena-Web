import { describe, expect, it } from 'vitest';
import { createSeedDatabase } from '../../data/seedDatabase';
import type { GameDatabase, HeroDef, SkillDef } from '../../types/game';
import { createBattleState, submitTurn } from '../battleEngine';

function cloneDb(): GameDatabase {
  return structuredClone(createSeedDatabase());
}

function makeHero(
  db: GameDatabase,
  id: string,
  name: string,
  skills: Partial<Pick<HeroDef, 'qSkillId' | 'wSkillId' | 'eSkillId' | 'rSkillId'>>,
  opts?: { maxHp?: number; speed?: number; baseForces?: HeroDef['baseForces'] }
): HeroDef {
  const idle: SkillDef = {
    id: `sk_idle_${id}`,
    name: 'Idle',
    title: '',
    text: '',
    icon: './assets/images/Empty.png',
    links: [],
    decisionBounds: 0,
    actions: [
      {
        id: `act_idle_${id}`,
        name: 'Idle',
        icon: './assets/images/Empty.png',
        priority: 0,
        castTime: 500,
        actionClass: 'Ability',
        actionType: 'Harmless',
        actionStyle: 'Morphing',
        caster: 'Self',
        target: 'Self',
        decisionBound: 0,
        effects: [],
      },
    ],
  };
  db.skills.push(idle);
  const hero: HeroDef = {
    id,
    name,
    title: '',
    text: '',
    icon: './assets/images/Empty.png',
    links: [],
    universeId: 'univ_custom',
    stats: {
      maximumLife: opts?.maxHp ?? 200,
      currentLife: opts?.maxHp ?? 200,
      minimumLife: 0,
      speed: opts?.speed ?? 100,
    },
    baseForces: opts?.baseForces,
    traitId: 'trait_empty',
    qSkillId: skills.qSkillId ?? idle.id,
    wSkillId: skills.wSkillId ?? idle.id,
    eSkillId: skills.eSkillId ?? idle.id,
    rSkillId: skills.rSkillId ?? idle.id,
  };
  db.heroes.push(hero);
  return hero;
}

describe('Detailed Battle Statistics (Control, Utility, Uptime & Merged Breakdowns)', () => {
  it('tracks permanent Denial uptime turns, successful denials, failed actions, and avoided actions across turns', () => {
    const db = cloneDb();
    db.buffs.push({
      id: 'buff_perm_disarm',
      category: 'Buff',
      name: 'Vine Lock',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      duration: 0,
      stackable: false,
      permanent: true,
      unique: false,
      effects: [
        {
          id: 'fx_perm_disarm',
          type: 'Denial',
          classification: 'Modifier',
          order: 0,
          absolutePriority: false,
          priority: 0,
          absoluteChance: true,
          chance: 100,
          accuracy: 100,
          caster: 'Caster',
          target: 'Aim',
          decisionBound: 0,
          intensity: 1,
          operation: 'Add',
          denial: 'Disarm',
        },
      ],
      triggers: [],
    });

    const lockSkill: SkillDef = {
      id: 'sk_vine_lock',
      name: 'Vine Lock',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_vine_lock',
          name: 'Vine Lock',
          icon: './assets/images/Empty.png',
          priority: 200,
          castTime: 100,
          actionClass: 'Ability',
          actionType: 'Harmless',
          actionStyle: 'Morphing',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_apply_vine_lock',
              type: 'Buff',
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
              intensity: 1,
              operation: 'Add',
              entityId: 'buff_perm_disarm',
            },
          ],
        },
      ],
    };
    const armedStrike: SkillDef = {
      id: 'sk_armed_strike',
      name: 'Armed Strike',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_armed_strike',
          name: 'Armed Strike',
          icon: './assets/images/Empty.png',
          priority: 100,
          castTime: 200,
          actionClass: 'Attack',
          actionType: 'Armed',
          actionStyle: 'Melee',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_armed_dmg',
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
              intensity: 10,
              force: 'Slashing',
              canCrit: false,
            },
          ],
        },
      ],
    };
    db.skills.push(lockSkill, armedStrike);

    const controller = makeHero(db, 'hero_ctrl', 'Controller', { qSkillId: lockSkill.id }, { speed: 150 });
    const fighter = makeHero(db, 'hero_ftr', 'Fighter', { qSkillId: armedStrike.id }, { speed: 100 });

    const s0 = createBattleState([controller.id], [fighter.id], db, 1).state;
    const ctrlId = s0.livingIds.find((id) => s0.characters[id].defId === controller.id)!;
    const ftrId = s0.livingIds.find((id) => s0.characters[id].defId === fighter.id)!;

    // Turn 1: apply permanent Disarm; Fighter fails Armed Strike
    let cur = submitTurn(
      s0,
      [
        { characterInstanceId: ctrlId, aimId: ftrId, act: 'Q', decision: 0 },
        { characterInstanceId: ftrId, aimId: ctrlId, act: 'Q', decision: 0 },
      ],
      db
    ).state;
    // Turn 2 & Turn 3: Controller idles, Fighter keeps getting blocked by the same permanent Disarm
    for (let t = 0; t < 2; t++) {
      cur = submitTurn(
        cur,
        [
          { characterInstanceId: ctrlId, aimId: ctrlId, act: 'W', decision: 0 },
          { characterInstanceId: ftrId, aimId: ctrlId, act: 'Q', decision: 0 },
        ],
        db
      ).state;
    }

    const cs = cur.stats[ctrlId];
    const fs = cur.stats[ftrId];

    // Applied only ONCE, lasted 3 turns, blocked 3 actions
    expect(cs.denialsApplied).toBe(1);
    expect(cs.denialTurnsApplied).toBe(3);
    expect(cs.successfulDenials).toBe(3);
    expect(cs.actionsAvoidedByDenial).toBe(3);
    expect(cs.buffsApplied).toBe(1);
    expect(cs.buffTurnsApplied).toBe(3);

    expect(fs.denialsTaken).toBe(1);
    expect(fs.denialTurnsTaken).toBe(3);
    expect(fs.actionsFailedByDenial).toBe(3);
    expect(fs.buffsTaken).toBe(1);
    expect(fs.buffTurnsTaken).toBe(3);
    expect(cs.breakdowns.denialTurnsApplied['Vine Lock (Disarm)']).toBe(3);
    expect(cs.breakdowns.successfulDenials['Vine Lock (Disarm)']).toBe(3);
  });

  it('credits ally-granted Protections to the granter, defender, and attacker accurately', () => {
    const db = cloneDb();
    const grantParry: SkillDef = {
      id: 'sk_grant_parry',
      name: 'Guard Ally',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_grant_parry',
          name: 'Guard Ally',
          icon: './assets/images/Empty.png',
          priority: 250,
          castTime: 50,
          actionClass: 'Ability',
          actionType: 'Harmless',
          actionStyle: 'Morphing',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_grant_parry',
              type: 'Protection',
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
              intensity: 2,
              operation: 'Add',
              protection: 'Parry',
              canCrit: false,
            },
          ],
        },
      ],
    };
    const meleeAttack: SkillDef = {
      id: 'sk_melee_atk',
      name: 'Sword Slash',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_melee_atk',
          name: 'Sword Slash',
          icon: './assets/images/Empty.png',
          priority: 100,
          castTime: 200,
          actionClass: 'Attack',
          actionType: 'Armed',
          actionStyle: 'Melee',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_melee_dmg',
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
              intensity: 15,
              force: 'Slashing',
              canCrit: false,
            },
          ],
        },
      ],
    };
    db.skills.push(grantParry, meleeAttack);

    const supporter = makeHero(db, 'hero_sup', 'Supporter', { qSkillId: grantParry.id }, { speed: 150 });
    const tank = makeHero(db, 'hero_tank', 'Tank', {}, { speed: 90 });
    const attacker = makeHero(db, 'hero_atk', 'Attacker', { qSkillId: meleeAttack.id }, { speed: 100 });

    const s0 = createBattleState([supporter.id, tank.id], [attacker.id], db, 2).state;
    const supId = s0.livingIds.find((id) => s0.characters[id].defId === supporter.id)!;
    const tankId = s0.livingIds.find((id) => s0.characters[id].defId === tank.id)!;
    const atkId = s0.livingIds.find((id) => s0.characters[id].defId === attacker.id)!;

    const s1 = submitTurn(
      s0,
      [
        { characterInstanceId: supId, aimId: tankId, act: 'Q', decision: 0 },
        { characterInstanceId: tankId, aimId: tankId, act: 'Q', decision: 0 },
        { characterInstanceId: atkId, aimId: tankId, act: 'Q', decision: 0 },
      ],
      db
    ).state;

    // Supporter granted Parry -> gets successfulProtections & protectionTurnsApplied
    expect(s1.stats[supId].protectionsGranted).toBe(1);
    expect(s1.stats[supId].protectionTurnsApplied).toBe(1);
    expect(s1.stats[supId].successfulProtections).toBe(1);

    // Tank received Parry -> avoided attack by protection (not granter)
    expect(s1.stats[tankId].protectionsTaken).toBe(1);
    expect(s1.stats[tankId].protectionTurnsTaken).toBe(1);
    expect(s1.stats[tankId].actionsAvoidedByProtection).toBe(1);
    expect(s1.stats[tankId].successfulProtections).toBe(0);
    expect(s1.stats[tankId].damageMitigatedByProtection).toBe(15);
    expect(s1.stats[tankId].breakdowns.damageMitigatedByProtection['Parry']).toBe(15);

    // Attacker failed due to Protection
    expect(s1.stats[atkId].actionsFailedByProtection).toBe(1);
  });

  it('tracks field/minion created/destroyed/uptime, signed status/force totals, and merged contribution breakdowns', () => {
    const db = cloneDb();
    const utilitySkill: SkillDef = {
      id: 'sk_util_combo',
      name: 'Utility Combo',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_util_combo',
          name: 'Utility Combo',
          icon: './assets/images/Empty.png',
          priority: 100,
          castTime: 100,
          actionClass: 'Ability',
          actionType: 'Harmless',
          actionStyle: 'Morphing',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_spd_up',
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
              intensity: 20,
              operation: 'Add',
              statusKey: 'Speed',
              canCrit: false,
            },
            {
              id: 'fx_spd_down',
              type: 'Status',
              classification: 'Instant',
              order: 1,
              absolutePriority: false,
              priority: 0,
              absoluteChance: true,
              chance: 100,
              accuracy: 100,
              caster: 'Caster',
              target: 'Aim',
              decisionBound: 0,
              intensity: 15,
              operation: 'Remove',
              statusKey: 'Speed',
              canCrit: false,
            },
            {
              id: 'fx_pwr_up',
              type: 'Power',
              classification: 'Instant',
              order: 2,
              absolutePriority: false,
              priority: 0,
              absoluteChance: true,
              chance: 100,
              accuracy: 100,
              caster: 'Caster',
              target: 'Self',
              decisionBound: 0,
              intensity: 30,
              operation: 'Add',
              force: 'Water',
              canCrit: false,
            },
            {
              id: 'fx_pwr_down',
              type: 'Power',
              classification: 'Instant',
              order: 3,
              absolutePriority: false,
              priority: 0,
              absoluteChance: true,
              chance: 100,
              accuracy: 100,
              caster: 'Caster',
              target: 'Aim',
              decisionBound: 0,
              intensity: 12,
              operation: 'Remove',
              force: 'Fire',
              canCrit: false,
            },
          ],
        },
      ],
    };
    const multiHit: SkillDef = {
      id: 'sk_multi_petal',
      name: 'Petal Burst',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_multi_petal',
          name: 'Petal Burst',
          icon: './assets/images/Empty.png',
          priority: 100,
          castTime: 100,
          actionClass: 'Attack',
          actionType: 'Unarmed',
          actionStyle: 'Ranged',
          caster: 'Self',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_multi_hit',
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
              intensity: 10,
              repeatFormula: { mode: 'expr', expression: '3' },
              force: 'Water',
              canCrit: false,
            },
          ],
        },
      ],
    };
    const destroyFieldSkill: SkillDef = {
      id: 'sk_clear_field',
      name: 'Clear Field',
      title: '',
      text: '',
      icon: './assets/images/Empty.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_clear_field',
          name: 'Clear Field',
          icon: './assets/images/Empty.png',
          priority: 100,
          castTime: 100,
          actionClass: 'Ability',
          actionType: 'Harmless',
          actionStyle: 'Morphing',
          caster: 'Self',
          target: 'Self',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_rm_leech',
              type: 'Field',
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
              operation: 'Remove',
              elementSelector: 'Static',
              entityId: 'field_leech_seed',
            },
          ],
        },
      ],
    };
    db.skills.push(utilitySkill, multiHit, destroyFieldSkill);

    const tester = makeHero(
      db,
      'hero_util',
      'Tester',
      { qSkillId: utilitySkill.id, wSkillId: multiHit.id, eSkillId: 'skill_leech_seed', rSkillId: destroyFieldSkill.id },
      { speed: 120 }
    );
    const dummy = makeHero(
      db,
      'hero_res_dummy',
      'Water Tank',
      {},
      { speed: 50, maxHp: 300, baseForces: { resistance: { Water: 20 } } }
    );

    const s0 = createBattleState([tester.id], [dummy.id], db, 3).state;
    const tId = s0.livingIds.find((id) => s0.characters[id].defId === tester.id)!;
    const dId = s0.livingIds.find((id) => s0.characters[id].defId === dummy.id)!;

    // Turn 1: signed status & force mods
    const s1 = submitTurn(s0, [{ characterInstanceId: tId, aimId: dId, act: 'Q', decision: 0 }], db).state;
    expect(s1.stats[tId].statusModsPosCount).toBe(1);
    expect(s1.stats[tId].statusModsPosTotal).toBe(20);
    expect(s1.stats[tId].statusModsNegCount).toBe(1);
    expect(s1.stats[tId].statusModsNegTotal).toBe(15);
    expect(s1.stats[tId].forceModsPosCount).toBe(1);
    expect(s1.stats[tId].forceModsPosTotal).toBe(30);
    expect(s1.stats[tId].forceModsNegCount).toBe(1);
    expect(s1.stats[tId].forceModsNegTotal).toBe(12);

    // Turn 2: 3x multi-hit Water damage vs Water Resistance (merged single entry)
    const s2 = submitTurn(s1, [{ characterInstanceId: tId, aimId: dId, act: 'W', decision: 0 }], db).state;
    expect(Object.keys(s2.stats[tId].breakdowns.damageDealt)).toEqual(['Petal Burst']);
    expect(s2.stats[tId].breakdowns.damageDealt['Petal Burst']).toBe(s2.stats[tId].damageDealt);
    expect(s2.stats[dId].damageMitigatedByDefense).toBeGreaterThan(0);
    expect(s2.stats[dId].breakdowns.damageMitigatedByDefense['Water Resistance']).toBe(
      s2.stats[dId].damageMitigatedByDefense
    );

    // Turn 3: establish Leech Seed field (uptime = 1), Turn 4: destroy it
    const s3 = submitTurn(s2, [{ characterInstanceId: tId, aimId: tId, act: 'E', decision: 0 }], db).state;
    expect(s3.stats[tId].fieldsEstablished).toBe(1);
    expect(s3.stats[tId].fieldTurnsUp).toBe(1);
    const s4 = submitTurn(s3, [{ characterInstanceId: tId, aimId: tId, act: 'R', decision: 0 }], db).state;
    expect(s4.stats[tId].fieldsDestroyed).toBe(1);
    expect(s4.stats[tId].breakdowns.fieldsDestroyed['Leech Seed']).toBe(1);
  });
});
