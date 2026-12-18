import { createSeedDatabase } from '../data/seedDatabase';
import { normalizeBalanceConfig } from '../engine/balanceConfig';
import type { BalanceConfig, EntityCollection, FMThingBase, GameDatabase } from '../types/game';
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

export function readLocalDatabase(): GameDatabase {
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as GameDatabase;
      if (parsed && Array.isArray(parsed.heroes) && parsed.heroes.length > 0) {
        const migrated = migrateV1ToV2({
          ...parsed,
          talents: Array.isArray(parsed.talents) ? parsed.talents : createSeedDatabase().talents,
          balanceConfig: normalizeBalanceConfig(parsed.balanceConfig),
        });
        if ((parsed.version ?? 1) < 2) {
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
    async testConnection() {
      return { ok: true, message: 'Browser LocalStorage is ready.' };
    },
  };
}
