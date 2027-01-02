import { createSeedDatabase } from '../data/seedDatabase';
import { normalizeBalanceConfig } from '../engine/balanceConfig';
import type {
  ActionDefinition,
  BalanceConfig,
  BaseForceStats,
  EffectDefinition,
  ElementDef,
  EntityCollection,
  FMThingBase,
  Force,
  GameDatabase,
  HeroDef,
  MinionDef,
  SkillDef,
  StatForceKey,
  TalentDef,
  TraitDef,
  TriggerRule,
} from '../types/game';
import type { DatabaseAdapter, DbConfig } from './types';

const DB_STORAGE_KEY = 'fma_web_database_v1';
const CONFIG_STORAGE_KEY = 'fma_web_db_config_v1';

export function loadDbConfig(): DbConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DbConfig>;
      return {
        mode: parsed.mode ?? 'local',
        grist: {
          baseUrl: parsed.grist?.baseUrl ?? 'https://docs.getgrist.com',
          docId: parsed.grist?.docId ?? '',
          apiKey: parsed.grist?.apiKey ?? '',
        },
        supabase: {
          url: parsed.supabase?.url ?? '',
          anonKey: parsed.supabase?.anonKey ?? '',
        },
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    mode: 'local',
    grist: { baseUrl: 'https://docs.getgrist.com', docId: '', apiKey: '' },
    supabase: { url: '', anonKey: '' },
  };
}

export function saveDbConfig(config: DbConfig): void {
  try {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
}

function migrateV1ToV2(db: GameDatabase): GameDatabase {
  if ((db.version ?? 1) >= 2) return db;
  const seed = createSeedDatabase();
  const seedHeroesById = new Map(seed.heroes.map((h) => [h.id, h]));
  const seedMinionsById = new Map(seed.minions.map((m) => [m.id, m]));
  const seedTalentsById = new Map((seed.talents ?? []).map((t) => [t.id, t]));

  const heroes = db.heroes.map((h) => {
    const sh = seedHeroesById.get(h.id);
    if (sh) {
      return {
        ...h,
        stats: { ...h.stats, speed: sh.stats.speed },
        baseForces: h.baseForces ?? sh.baseForces,
      };
    }
    const oldSpd = h.stats.speed;
    return {
      ...h,
      stats: { ...h.stats, speed: Math.abs(oldSpd) <= 20 ? 100 + oldSpd * 10 : oldSpd },
    };
  });

  const minions = db.minions.map((m) => {
    const sm = seedMinionsById.get(m.id);
    return {
      ...m,
      stats: { ...m.stats, speed: sm ? sm.stats.speed : Math.abs(m.stats.speed) <= 20 ? 90 + m.stats.speed * 10 : m.stats.speed },
      action: { ...m.action, castTime: m.action.castTime ?? 500 },
    };
  });

  const talents = (Array.isArray(db.talents) ? db.talents : seed.talents ?? []).map(
    (t) => seedTalentsById.get(t.id) ?? t
  );

  return {
    ...db,
    version: 2,
    balanceConfig: normalizeBalanceConfig(db.balanceConfig),
    heroes,
    minions,
    talents,
  };
}

const LEGACY_FORCE_REMAP: Record<string, Force> = {
  Nature: 'Grass',
  Shadow: 'Dark',
  Organic: 'Flesh',
};

function remapForceName(value?: Force | string): Force | undefined {
  if (!value) return undefined;
  return (LEGACY_FORCE_REMAP[value] ?? value) as Force;
}

function remapIconPath(icon: string): string {
  if (icon === './assets/images/skills/ILLI Evasion.png') {
    return './assets/images/skills/ILLI Evasion.jpg';
  }
  return icon;
}

function remapBaseForceRecord(
  rec?: Partial<Record<StatForceKey | string, number>>
): Partial<Record<StatForceKey, number>> | undefined {
  if (!rec) return undefined;
  const out: Partial<Record<StatForceKey, number>> = {};
  for (const [k, v] of Object.entries(rec)) {
    if (typeof v !== 'number') continue;
    const mapped = (LEGACY_FORCE_REMAP[k] ?? k) as StatForceKey;
    out[mapped] = (out[mapped] ?? 0) + v;
  }
  return out;
}

function remapBaseForces(bf?: BaseForceStats): BaseForceStats | undefined {
  if (!bf) return undefined;
  return {
    power: remapBaseForceRecord(bf.power),
    bonus: remapBaseForceRecord(bf.bonus),
    resistance: remapBaseForceRecord(bf.resistance),
    vulnerability: remapBaseForceRecord(bf.vulnerability),
  };
}

function remapEffectForces(fx: EffectDefinition): EffectDefinition {
  return {
    ...fx,
    force: remapForceName(fx.force),
    secondaryForce: remapForceName(fx.secondaryForce),
  };
}

function remapAction(act: ActionDefinition): ActionDefinition {
  return {
    ...act,
    icon: remapIconPath(act.icon),
    effects: act.effects.map(remapEffectForces),
  };
}

function remapTriggerRule(rule: TriggerRule): TriggerRule {
  return {
    ...rule,
    conditions: rule.conditions.map((c) =>
      c.property === 'EffectForce' && typeof c.value === 'string' && LEGACY_FORCE_REMAP[c.value]
        ? { ...c, value: LEGACY_FORCE_REMAP[c.value] }
        : c
    ),
    reactions: rule.reactions.map((r) => {
      if (r.kind === 'dispatchEffect') {
        return { ...r, effect: remapEffectForces(r.effect) };
      }
      if (r.kind === 'generateAction') {
        return { ...r, action: remapAction(r.action) };
      }
      if (r.kind === 'mutateTriggering' || r.kind === 'cloneTriggering') {
        return {
          ...r,
          patch: {
            ...r.patch,
            force: remapForceName(r.patch.force),
            secondaryForce: remapForceName(r.patch.secondaryForce),
          },
        };
      }
      return r;
    }),
  };
}

function remapElement(el: ElementDef): ElementDef {
  return {
    ...el,
    icon: remapIconPath(el.icon),
    effects: el.effects.map(remapEffectForces),
    triggers: el.triggers.map(remapTriggerRule),
  };
}

function remapTalent(talent: TalentDef): TalentDef {
  return {
    ...talent,
    icon: remapIconPath(talent.icon),
    patches: talent.patches.map((p) => {
      if (p.kind === 'addEffect') {
        return { ...p, effect: remapEffectForces(p.effect) };
      }
      if (p.kind === 'modifyEffect') {
        return {
          ...p,
          force: remapForceName(p.force),
          secondaryForce: remapForceName(p.secondaryForce),
        };
      }
      if (p.kind === 'addAction') {
        return { ...p, action: remapAction(p.action) };
      }
      if (p.kind === 'addTrigger') {
        return { ...p, trigger: remapTriggerRule(p.trigger) };
      }
      return p;
    }),
  };
}

function migrateV3ToV4(db: GameDatabase): GameDatabase {
  const remapSkillOrTrait = <T extends SkillDef | TraitDef>(st: T): T => ({
    ...st,
    icon: remapIconPath(st.icon),
    actions: st.actions.map(remapAction),
  });

  const remapHero = (h: HeroDef): HeroDef => ({
    ...h,
    icon: remapIconPath(h.icon),
    baseForces: remapBaseForces(h.baseForces),
  });

  const remapMinion = (m: MinionDef): MinionDef => ({
    ...m,
    icon: remapIconPath(m.icon),
    baseForces: remapBaseForces(m.baseForces),
    action: remapAction(m.action),
  });

  const universes = db.universes.map((u) =>
    u.id === 'univ_pokemon' &&
    (u.icon === './assets/images/characters/Bulbasaur.jpeg' || u.icon === './assets/images/Empty.png')
      ? { ...u, icon: './assets/images/universes/Pokémon.png' }
      : u
  );

  return {
    ...db,
    version: 4,
    universes,
    heroes: db.heroes.map(remapHero),
    traits: db.traits.map(remapSkillOrTrait),
    skills: db.skills.map(remapSkillOrTrait),
    buffs: db.buffs.map(remapElement),
    barriers: db.barriers.map(remapElement),
    items: db.items.map(remapElement),
    fields: db.fields.map(remapElement),
    minions: db.minions.map(remapMinion),
    talents: (db.talents ?? []).map(remapTalent),
  };
}

function migrateV4ToV5(db: GameDatabase, seed: GameDatabase): GameDatabase {
  const mergeMissing = <T extends { id: string }>(existing: T[], fromSeed: T[]): T[] => {
    const seen = new Set(existing.map((x) => x.id));
    const extras = fromSeed.filter((x) => !seen.has(x.id));
    return extras.length > 0 ? [...existing, ...extras] : existing;
  };

  const universes = mergeMissing(db.universes, seed.universes).map((u) => {
    if (u.id === 'univ_pokemon' && !u.links.some((l) => l.collection === 'heroes' && l.id === 'hero_charmander')) {
      return {
        ...u,
        links: [...u.links, { collection: 'heroes' as const, id: 'hero_charmander' }],
      };
    }
    return u;
  });

  return {
    ...db,
    version: 5,
    universes,
    heroes: mergeMissing(db.heroes, seed.heroes),
    traits: mergeMissing(db.traits, seed.traits),
    skills: mergeMissing(db.skills, seed.skills),
    buffs: mergeMissing(db.buffs, seed.buffs),
    barriers: mergeMissing(db.barriers, seed.barriers),
    items: mergeMissing(db.items, seed.items),
    fields: mergeMissing(db.fields, seed.fields),
    minions: mergeMissing(db.minions, seed.minions),
    talents: mergeMissing(db.talents ?? [], seed.talents ?? []),
  };
}

function migrateV5ToV6(db: GameDatabase, seed: GameDatabase): GameDatabase {
  const mergeMissing = <T extends { id: string }>(existing: T[], fromSeed: T[]): T[] => {
    const seen = new Set(existing.map((x) => x.id));
    const extras = fromSeed.filter((x) => !seen.has(x.id));
    return extras.length > 0 ? [...existing, ...extras] : existing;
  };

  const universes = mergeMissing(db.universes, seed.universes).map((u) => {
    if (u.id === 'univ_pokemon' && !u.links.some((l) => l.collection === 'heroes' && l.id === 'hero_squirtle')) {
      return {
        ...u,
        links: [...u.links, { collection: 'heroes' as const, id: 'hero_squirtle' }],
      };
    }
    return u;
  });

  return {
    ...db,
    version: 6,
    universes,
    heroes: mergeMissing(db.heroes, seed.heroes),
    traits: mergeMissing(db.traits, seed.traits),
    skills: mergeMissing(db.skills, seed.skills),
    buffs: mergeMissing(db.buffs, seed.buffs),
    barriers: mergeMissing(db.barriers, seed.barriers),
    items: mergeMissing(db.items, seed.items),
    fields: mergeMissing(db.fields, seed.fields),
    minions: mergeMissing(db.minions, seed.minions),
    talents: mergeMissing(db.talents ?? [], seed.talents ?? []),
  };
}

function migrateV6ToV7(db: GameDatabase, seed: GameDatabase): GameDatabase {
  const seedSymbiosis = seed.buffs.find((b) => b.id === 'buff_bulb_symbiosis');
  const seedSolarCharge = seed.buffs.find((b) => b.id === 'buff_solar_charge');
  const seedLeechField = seed.fields.find((f) => f.id === 'field_leech_seed');
  const seedLeechSkill = seed.skills.find((s) => s.id === 'skill_leech_seed');

  const buffs = db.buffs.map((b) => {
    if (b.id === 'buff_bulb_symbiosis' && seedSymbiosis) {
      const nextTriggers = b.triggers.map((t) => {
        if (t.id !== 'trig_symb_share_status') return t;
        return {
          ...t,
          conditions: t.conditions.filter(
            (c) => !(c.property === 'SourceElementId' && c.operator === '!=' && c.value === 'buff_overgrow')
          ),
        };
      });
      const seedDrainTrig = seedSymbiosis.triggers.find((t) => t.id === 'trig_symb_share_drain');
      if (seedDrainTrig && !nextTriggers.some((t) => t.id === 'trig_symb_share_drain')) {
        nextTriggers.push(structuredClone(seedDrainTrig));
      }
      return { ...b, triggers: nextTriggers };
    }
    if (b.id === 'buff_solar_charge' && seedSolarCharge) {
      const seedOverhealTrig = seedSolarCharge.triggers.find((t) => t.id === 'trig_solar_absorb_overheal');
      if (seedOverhealTrig && !b.triggers.some((t) => t.id === 'trig_solar_absorb_overheal')) {
        return { ...b, triggers: [...b.triggers, structuredClone(seedOverhealTrig)] };
      }
    }
    return b;
  });

  const fields = db.fields.map((f) => {
    if (f.id === 'field_leech_seed' && seedLeechField) {
      const hasDrainEffect = f.effects.some(
        (fx) => fx.type === 'Status' && fx.operation === 'Steal' && fx.statusKey === 'Current_Life'
      );
      if (!hasDrainEffect) {
        return {
          ...f,
          text: seedLeechField.text,
          effects: structuredClone(seedLeechField.effects),
        };
      }
    }
    return f;
  });

  const skills = db.skills.map((s) => {
    if (s.id === 'skill_leech_seed' && seedLeechSkill) {
      const firstAction = s.actions[0];
      const hasLegacyConditions = Boolean(
        firstAction &&
          'conditions' in firstAction &&
          Array.isArray((firstAction as { conditions?: unknown[] }).conditions) &&
          ((firstAction as { conditions?: unknown[] }).conditions?.length ?? 0) > 0
      );
      const establishesLeechField = Boolean(
        firstAction?.effects.some((fx) => fx.type === 'Field' && fx.entityId === 'field_leech_seed')
      );
      if (!firstAction || hasLegacyConditions || !establishesLeechField) {
        return {
          ...s,
          text: seedLeechSkill.text,
          actions: structuredClone(seedLeechSkill.actions),
        };
      }
    }
    return s;
  });

  return {
    ...db,
    version: 7,
    buffs,
    fields,
    skills,
  };
}

function migrateV7ToV8(db: GameDatabase, seed: GameDatabase): GameDatabase {
  const seedHydro = seed.skills.find((s) => s.id === 'skill_hydro_pump');
  const seedOpt3 = seedHydro?.decisionConfig?.options?.find((o) => o.value === 3);

  const skills = db.skills.map((s) => {
    if (s.id !== 'skill_hydro_pump' || !seedHydro) return s;
    const actions = s.actions.map((act) => {
      if (act.id !== 'act_hydro_lift_stream') return act;
      return {
        ...act,
        effects: act.effects.map((fx) => {
          if (
            fx.id === 'fx_hydro_lift_stream' &&
            fx.durationFormula?.mode === 'expr' &&
            fx.durationFormula.expression?.includes('effectiveSequence')
          ) {
            return {
              ...fx,
              durationFormula: {
                mode: 'expr' as const,
                expression: "5 + floor(buffStacks(caster, 'buff_hydro_lift_power') / 20)",
              },
            };
          }
          return fx;
        }),
      };
    });

    const decisionConfig = s.decisionConfig?.options
      ? {
          ...s.decisionConfig,
          options: s.decisionConfig.options.map((opt) =>
            opt.value === 3 && seedOpt3 ? { ...opt, description: seedOpt3.description } : opt
          ),
        }
      : s.decisionConfig;

    return { ...s, actions, decisionConfig };
  });

  return {
    ...db,
    version: 8,
    skills,
  };
}

function migrateV8ToV9(db: GameDatabase): GameDatabase {
  const dedupe = <T extends { id: string }>(list: T[]): T[] => {
    const seen = new Set<string>();
    return list.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  };
  const cleanElements = (list: ElementDef[], expected: ElementDef['category']): ElementDef[] =>
    dedupe(list.filter((el) => !el.category || el.category === expected));

  return {
    ...db,
    version: 9,
    universes: dedupe(db.universes),
    heroes: dedupe(db.heroes),
    traits: dedupe(db.traits),
    skills: dedupe(db.skills),
    buffs: cleanElements(db.buffs, 'Buff'),
    barriers: cleanElements(db.barriers, 'Barrier'),
    items: cleanElements(db.items, 'Item'),
    fields: cleanElements(db.fields, 'Field'),
    minions: dedupe(db.minions),
    talents: dedupe(db.talents ?? []),
  };
}

function migrateV9ToV10(db: GameDatabase, seed: GameDatabase): GameDatabase {
  const existingTalents = Array.isArray(db.talents) ? db.talents : [];
  const renamed = existingTalents.map((t) =>
    t.id === 'talent_univ_twin_strikes' && t.name === 'Twin Strikes'
      ? { ...t, name: 'Echoing Blows' }
      : t
  );
  const seenIds = new Set(renamed.map((t) => t.id));
  const missingFromSeed = (seed.talents ?? []).filter((t) => !seenIds.has(t.id));
  return {
    ...db,
    version: 10,
    talents: [...renamed, ...missingFromSeed],
  };
}

function migrateV10ToV11(db: GameDatabase, seed: GameDatabase): GameDatabase {
  const existingTalents = Array.isArray(db.talents) ? db.talents : [];
  const seenIds = new Set(existingTalents.map((t) => t.id));
  const missingFromSeed = (seed.talents ?? []).filter((t) => !seenIds.has(t.id));
  return {
    ...db,
    version: 11,
    talents: [...existingTalents, ...missingFromSeed],
  };
}

export function migrateDatabaseToLatest(db: GameDatabase): GameDatabase {
  let current = db;
  const seed = createSeedDatabase();

  if ((current.version ?? 1) < 2) {
    current = migrateV1ToV2(current);
  }

  if ((current.version ?? 1) < 3) {
    const mergeMissing = <T extends { id: string }>(existing: T[], fromSeed: T[]): T[] => {
      const seen = new Set(existing.map((x) => x.id));
      const extras = fromSeed.filter((x) => !seen.has(x.id));
      return extras.length > 0 ? [...existing, ...extras] : existing;
    };

    const seedPokemonUniv = seed.universes.find((u) => u.id === 'univ_pokemon');
    const universes = current.universes.map((u) =>
      u.id === 'univ_pokemon' && seedPokemonUniv ? seedPokemonUniv : u
    );

    current = {
      ...current,
      version: 3,
      universes: mergeMissing(universes, seed.universes),
      heroes: mergeMissing(current.heroes, seed.heroes),
      traits: mergeMissing(current.traits, seed.traits),
      skills: mergeMissing(current.skills, seed.skills),
      buffs: mergeMissing(current.buffs, seed.buffs),
      barriers: mergeMissing(current.barriers, seed.barriers),
      items: mergeMissing(current.items, seed.items),
      fields: mergeMissing(current.fields, seed.fields),
      minions: mergeMissing(current.minions, seed.minions),
      talents: mergeMissing(current.talents ?? [], seed.talents ?? []),
    };
  }

  if ((current.version ?? 1) < 4) {
    current = migrateV3ToV4(current);
  }

  if ((current.version ?? 1) < 5) {
    current = migrateV4ToV5(current, seed);
  }

  if ((current.version ?? 1) < 6) {
    current = migrateV5ToV6(current, seed);
  }

  if ((current.version ?? 1) < 7) {
    current = migrateV6ToV7(current, seed);
  }

  if ((current.version ?? 1) < 8) {
    current = migrateV7ToV8(current, seed);
  }

  if ((current.version ?? 1) < 9) {
    current = migrateV8ToV9(current);
  }

  if ((current.version ?? 1) < 10) {
    current = migrateV9ToV10(current, seed);
  }

  if ((current.version ?? 1) < 11) {
    current = migrateV10ToV11(current, seed);
  }

  return current;
}

export function readLocalDatabase(): GameDatabase {
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as GameDatabase;
      if (parsed && Array.isArray(parsed.heroes) && parsed.heroes.length > 0) {
        const migrated = migrateDatabaseToLatest({
          ...parsed,
          talents: Array.isArray(parsed.talents) ? parsed.talents : createSeedDatabase().talents,
          balanceConfig: normalizeBalanceConfig(parsed.balanceConfig),
        });
        if ((parsed.version ?? 1) < migrated.version) {
          writeLocalDatabase(migrated);
        }
        return migrated;
      }
    }
  } catch {
    // ignore corrupted cache
  }
  const seed = createSeedDatabase();
  writeLocalDatabase(seed);
  return seed;
}

export function writeLocalDatabase(db: GameDatabase): void {
  try {
    localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // ignore quota errors
  }
}

export function createLocalAdapter(): DatabaseAdapter {
  return {
    mode: 'local',
    async loadAll() {
      return readLocalDatabase();
    },
    async pushAll(db) {
      writeLocalDatabase(db);
    },
    async upsertEntity(collection: EntityCollection, entity: FMThingBase) {
      const db = readLocalDatabase();
      const list = db[collection] as FMThingBase[];
      const idx = list.findIndex((item) => item.id === entity.id);
      const next = { ...entity, updatedAt: new Date().toISOString() };
      if (idx >= 0) list[idx] = next;
      else list.push(next);
      writeLocalDatabase(db);
    },
    async deleteEntity(collection: EntityCollection, id: string) {
      const db = readLocalDatabase();
      (db[collection] as FMThingBase[]) = (db[collection] as FMThingBase[]).filter(
        (item) => item.id !== id
      );
      writeLocalDatabase(db);
    },
    async saveBalanceConfig(cfg: BalanceConfig) {
      const db = readLocalDatabase();
      db.balanceConfig = normalizeBalanceConfig(cfg);
      writeLocalDatabase(db);
    },
    async saveAssetFolders(folders: Record<string, string>) {
      const db = readLocalDatabase();
      db.assetFolders = { ...folders };
      writeLocalDatabase(db);
    },
    async testConnection() {
      return { ok: true, message: 'Browser LocalStorage is ready.' };
    },
  };
}
