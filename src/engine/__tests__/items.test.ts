import { describe, expect, it } from 'vitest';
import { createSeedDatabase } from '../../data/seedDatabase';
import { mergeBundleIntoDatabase } from '../../db/bundle';
import { ALL_COLLECTIONS } from '../../db/types';
import { normalizeSupabaseUrl } from '../../db/supabaseAdapter';
import type { ElementDef, HeroDef, SkillDef } from '../../types/game';
import { createBattleState, submitTurn } from '../battleEngine';
import {
  canEquipItem,
  getEquippedSlotUsage,
  pruneHeroEquipment,
  transferOrSwapItem,
} from '../items';

describe('Item Overhaul (Equippable Gear, Slots, Swapping & Per-Battle Recharge)', () => {
  it('enforces equippable flag, slot capacity, non-stackable, and unique constraints', () => {
    const db = createSeedDatabase();
    const hero: HeroDef = { ...db.heroes[3], id: 'hero_gear_test', itemSlots: 2 };
    const warblade = db.items.find((i) => i.id === 'item_warblade')!;
    const aegis = db.items.find((i) => i.id === 'item_aegis_charm')!;
    const greaves = db.items.find((i) => i.id === 'item_swift_greaves')!;
    const fang = db.items.find((i) => i.id === 'item_berserker_fang')!;

    // Conjured-only Warblade cannot be pre-equipped
    expect(canEquipItem(hero, [], warblade, db).ok).toBe(false);

    // Non-stackable Aegis cannot be equipped twice on same hero
    expect(canEquipItem(hero, [], aegis, db).ok).toBe(true);
    expect(canEquipItem(hero, ['item_aegis_charm'], aegis, db).ok).toBe(false);

    // Stackable Greaves can stack, up to max itemSlots (2)
    expect(canEquipItem(hero, ['item_swift_greaves'], greaves, db).ok).toBe(true);
    expect(
      canEquipItem(hero, ['item_swift_greaves', 'item_swift_greaves'], fang, db).ok
    ).toBe(false);
    expect(getEquippedSlotUsage(['item_swift_greaves', 'item_berserker_fang'], db)).toBe(2);

    // Unique item cannot be equipped if another squad member carries it
    const uniqueRelic: ElementDef = {
      ...aegis,
      id: 'item_unique_crown',
      name: 'Unique Crown',
      unique: true,
    };
    db.items.push(uniqueRelic);
    expect(canEquipItem(hero, [], uniqueRelic, db, ['item_unique_crown']).ok).toBe(false);

    // Prune trims invalid/excess items
    expect(
      pruneHeroEquipment(hero, ['item_warblade', 'item_aegis_charm', 'item_swift_greaves', 'item_berserker_fang'], db)
    ).toEqual(['item_aegis_charm', 'item_swift_greaves']);
  });

  it('moves items cleanly and performs 1-for-1 swaps when destination slots are full', () => {
    const db = createSeedDatabase();
    const h1: HeroDef = { ...db.heroes[0], id: 'h_swap_1', name: 'A', itemSlots: 2 };
    const h2: HeroDef = { ...db.heroes[1], id: 'h_swap_2', name: 'B', itemSlots: 1 };
    db.heroes = [h1, h2];

    // Direct move when h2 is empty
    const moved = transferOrSwapItem(
      [['item_swift_greaves', 'item_berserker_fang'], []],
      0,
      0,
      1,
      ['h_swap_1', 'h_swap_2'],
      db
    );
    expect(moved.error).toBeUndefined();
    expect(moved.swappedWithName).toBeUndefined();
    expect(moved.nextLoadouts).toEqual([['item_berserker_fang'], ['item_swift_greaves']]);

    // 1-for-1 swap when h2 (1 slot) is full with item_swift_greaves
    const swapped = transferOrSwapItem(moved.nextLoadouts, 0, 0, 1, ['h_swap_1', 'h_swap_2'], db);
    expect(swapped.error).toBeUndefined();
    expect(swapped.swappedWithName).toBe('Swiftstride Greaves');
    expect(swapped.nextLoadouts).toEqual([['item_swift_greaves'], ['item_berserker_fang']]);
  });

  it('equips passive items at battle start and grants modifier stats', () => {
    const db = createSeedDatabase();
    const baseHero = db.heroes[3]; // Testiel: 100 HP, 3 Speed
    const { state } = createBattleState([baseHero.id], [db.heroes[0].id], db, 11, {
      allyItems: [['item_swift_greaves', 'item_berserker_fang']],
      enemyItems: [[]],
    });
    const heroChar = state.livingIds
      .map((id) => state.characters[id])
      .find((c) => c.team === 'allies')!;

    expect(heroChar.items.length).toBe(2);
    expect(heroChar.items.every((it) => it.equipped)).toBe(true);
    expect(heroChar.status.Maximum_Life).toBe(110);
    expect(heroChar.status.Speed).toBe(120);
    expect(heroChar.power.Slashing).toBe(15);
    expect(heroChar.vulnerability.Slashing).toBe(5);
  });

  it('enforces once-per-battle triggers, consumeOnExhaust, and full recharge on Battle #2', () => {
    const db = createSeedDatabase();
    const waitSkill: SkillDef = {
      id: 'skill_item_wait',
      name: 'Idle',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      decisionBounds: 0,
      actions: [],
    };
    const heavyHit: SkillDef = {
      id: 'skill_item_hit',
      name: 'Heavy Strike',
      title: '',
      text: '',
      icon: './assets/images/Tittle.png',
      links: [],
      decisionBounds: 0,
      actions: [
        {
          id: 'act_item_hit',
          name: 'Heavy Strike',
          icon: './assets/images/Tittle.png',
          priority: 100,
          actionClass: 'Attack',
          actionType: 'Armed',
          actionStyle: 'Melee',
          caster: 'Caster',
          target: 'Aim',
          decisionBound: 0,
          effects: [
            {
              id: 'fx_item_hit',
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
              intensity: 30,
              force: 'Slashing',
            },
          ],
        },
      ],
    };
    const defenderHero: HeroDef = {
      ...db.heroes[0],
      id: 'hero_item_defender',
      name: 'Defender',
      traitId: 'trait_empty',
      qSkillId: 'skill_item_wait',
      wSkillId: 'skill_item_wait',
      eSkillId: 'skill_item_wait',
      rSkillId: 'skill_item_wait',
      stats: { maximumLife: 100, currentLife: 100, minimumLife: 0, speed: 0 },
    };
    const attackerHero: HeroDef = {
      ...defenderHero,
      id: 'hero_item_attacker',
      name: 'Attacker',
      qSkillId: 'skill_item_hit',
    };
    db.skills.push(waitSkill, heavyHit);
    db.heroes.push(defenderHero, attackerHero);

    // 1. Aegis Talisman (usesPerBattle: 1, consumeOnExhaust: false)
    const loadoutAegis = [['item_aegis_charm']];
    const b1Start = createBattleState(['hero_item_defender'], ['hero_item_attacker'], db, 21, {
      allyItems: loadoutAegis,
      enemyItems: [[]],
    }).state;
    const defId1 = b1Start.livingIds.find((id) => b1Start.characters[id].team === 'allies')!;
    const atkId1 = b1Start.livingIds.find((id) => b1Start.characters[id].team === 'enemies')!;

    expect(b1Start.characters[defId1].items[0].usesRemaining).toBe(1);

    // Turn 1: takes 30 damage -> Aegis triggers once -> usesRemaining becomes 0, Aegis Barrier (20) built
    const t1 = submitTurn(
      b1Start,
      [
        { characterInstanceId: defId1, aimId: atkId1, act: 'Q', decision: 0 },
        { characterInstanceId: atkId1, aimId: defId1, act: 'Q', decision: 0 },
      ],
      db
    ).state;
    expect(t1.characters[defId1].items.length).toBe(1);
    expect(t1.characters[defId1].items[0].usesRemaining).toBe(0);
    expect(t1.characters[defId1].barriers.length).toBe(1);

    // Turn 2: 30 damage breaks the 20-pt barrier (10 overflow HP damage) -> TakingLifeDamage fires on overflow
    // Aegis is spent (0/1) so it must NOT trigger a second barrier in Battle #1!
    const t2 = submitTurn(
      t1,
      [
        { characterInstanceId: defId1, aimId: atkId1, act: 'Q', decision: 0 },
        { characterInstanceId: atkId1, aimId: defId1, act: 'Q', decision: 0 },
      ],
      db
    ).state;
    expect(t2.characters[defId1].barriers.length).toBe(0);
    expect(t2.characters[defId1].items[0].usesRemaining).toBe(0);

    // Next battle with same persistent loadout -> recharged to 1/1!
    const b2Start = createBattleState(['hero_item_defender'], ['hero_item_attacker'], db, 22, {
      allyItems: loadoutAegis,
      enemyItems: [[]],
    }).state;
    const defId2 = b2Start.livingIds.find((id) => b2Start.characters[id].team === 'allies')!;
    expect(b2Start.characters[defId2].items[0].usesRemaining).toBe(1);

    // 2. Phoenix Ember (usesPerBattle: 1, consumeOnExhaust: true)
    const loadoutPhoenix = [['item_phoenix_ember']];
    const pStart = createBattleState(['hero_item_defender'], ['hero_item_attacker'], db, 31, {
      allyItems: loadoutPhoenix,
      enemyItems: [[]],
    }).state;
    const pDef = pStart.livingIds.find((id) => pStart.characters[id].team === 'allies')!;
    const pAtk = pStart.livingIds.find((id) => pStart.characters[id].team === 'enemies')!;

    // Turn 1: 100 -> 70 HP (> 50%), so Phoenix Ember does NOT consume its charge yet
    const pt1 = submitTurn(
      pStart,
      [
        { characterInstanceId: pDef, aimId: pAtk, act: 'Q', decision: 0 },
        { characterInstanceId: pAtk, aimId: pDef, act: 'Q', decision: 0 },
      ],
      db
    ).state;
    expect(pt1.characters[pDef].status.Current_Life).toBe(70);
    expect(pt1.characters[pDef].items[0].usesRemaining).toBe(1);

    // Turn 2: 70 -> 40 HP (<= 50%), Phoenix Ember triggers +30 Holy heal (40 -> 70) and breaks for Battle #1
    const pt2 = submitTurn(
      pt1,
      [
        { characterInstanceId: pDef, aimId: pAtk, act: 'Q', decision: 0 },
        { characterInstanceId: pAtk, aimId: pDef, act: 'Q', decision: 0 },
      ],
      db
    ).state;
    expect(pt2.characters[pDef].status.Current_Life).toBe(70);
    expect(pt2.characters[pDef].items.length).toBe(0);

    // Next battle -> Phoenix Ember returns fresh with 1 use ready
    const pNextBattle = createBattleState(['hero_item_defender'], ['hero_item_attacker'], db, 32, {
      allyItems: loadoutPhoenix,
      enemyItems: [[]],
    }).state;
    const pDefNext = pNextBattle.livingIds.find(
      (id) => pNextBattle.characters[id].team === 'allies'
    )!;
    expect(pNextBattle.characters[pDefNext].items.length).toBe(1);
    expect(pNextBattle.characters[pDefNext].items[0].usesRemaining).toBe(1);
  });

  it('keeps zero duplicate IDs in seed database, cleans legacy JSON imports, and normalizes Supabase dashboard URLs', () => {
    const seed = createSeedDatabase();
    const seen = new Map<string, string>();
    for (const col of ALL_COLLECTIONS) {
      for (const item of seed[col] ?? []) {
        expect(seen.has(item.id), `Duplicate id ${item.id} in ${col} and ${seen.get(item.id)}`).toBe(false);
        seen.set(item.id, col);
      }
    }

    // Legacy export with an Item accidentally inside buffs and barriers gets cleaned on merge
    const legacyExport = structuredClone(seed);
    const aegis = legacyExport.items.find((i) => i.id === 'item_aegis_charm')!;
    legacyExport.buffs.push(structuredClone(aegis));
    legacyExport.barriers.push(structuredClone(aegis));

    const merged = mergeBundleIntoDatabase(legacyExport, seed);
    expect(merged.buffs.some((b) => b.id === 'item_aegis_charm')).toBe(false);
    expect(merged.barriers.some((b) => b.id === 'item_aegis_charm')).toBe(false);
    expect(merged.items.filter((i) => i.id === 'item_aegis_charm')).toHaveLength(1);

    expect(
      normalizeSupabaseUrl('https://supabase.com/dashboard/project/exampleprojectref/editor')
    ).toBe('https://exampleprojectref.supabase.co');
    expect(normalizeSupabaseUrl('https://exampleprojectref.supabase.co/')).toBe(
      'https://exampleprojectref.supabase.co'
    );
  });
});
