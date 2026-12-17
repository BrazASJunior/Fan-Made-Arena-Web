import { createSeedDatabase } from '../data/seedDatabase';
import { getBalanceConfig, normalizeBalanceConfig } from '../engine/balanceConfig';
import type { BalanceConfig, EntityCollection, FMThingBase, GameDatabase } from '../types/game';
import { ALL_COLLECTIONS, type DatabaseAdapter, type GristConfig } from './types';

const SETTINGS_TABLE = 'FMA_Settings';
const BALANCE_CONFIG_ENTITY_ID = '__balance_config__';

const TABLE_NAMES: Record<EntityCollection, string> = {
  universes: 'FMA_Universes',
  heroes: 'FMA_Heroes',
  traits: 'FMA_Traits',
  skills: 'FMA_Skills',
  buffs: 'FMA_Buffs',
  barriers: 'FMA_Barriers',
  items: 'FMA_Items',
  fields: 'FMA_Fields',
  minions: 'FMA_Minions',
  talents: 'FMA_Talents',
};

function cleanBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

async function gristFetch(
  config: GristConfig,
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  if (!config.docId.trim() || !config.apiKey.trim()) {
    throw new Error('Grist Document ID and API Key are required.');
  }
  const url = `${cleanBaseUrl(config.baseUrl)}/api/docs/${encodeURIComponent(config.docId.trim())}${path}`;
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${config.apiKey.trim()}`,
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
      },
    });
  } catch (err) {
    throw new Error(
      `Network/CORS error reaching Grist (${err instanceof Error ? err.message : 'failed'}). Check URL and ensure Grist allows browser CORS.`
    );
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Grist API ${res.status}: ${body || res.statusText}`);
  }
  return res;
}

export async function initializeGristSchema(config: GristConfig): Promise<void> {
  const existingRes = await gristFetch(config, '/tables');
  const existingJson = (await existingRes.json()) as { tables?: Array<{ id: string }> };
  const existingIds = new Set((existingJson.tables ?? []).map((t) => t.id));

  const missingTables = [...ALL_COLLECTIONS.map((col) => TABLE_NAMES[col]), SETTINGS_TABLE].filter(
    (tableId) => !existingIds.has(tableId)
  );

  if (missingTables.length === 0) return;

  await gristFetch(config, '/tables', {
    method: 'POST',
    body: JSON.stringify({
      tables: missingTables.map((id) => ({
        id,
        columns: [
          { id: 'EntityId', fields: { type: 'Text' } },
          { id: 'Name', fields: { type: 'Text' } },
          { id: 'Title', fields: { type: 'Text' } },
          { id: 'Text', fields: { type: 'Text' } },
          { id: 'Icon', fields: { type: 'Text' } },
          { id: 'DataJson', fields: { type: 'Text' } },
          { id: 'UpdatedAt', fields: { type: 'Text' } },
        ],
      })),
    }),
  });
}

interface GristRecord {
  id: number;
  fields: Record<string, unknown>;
}

export function createGristAdapter(config: GristConfig): DatabaseAdapter {
  return {
    mode: 'grist',

    async testConnection() {
      try {
        const res = await gristFetch(config, '/tables');
        const data = (await res.json()) as { tables?: Array<{ id: string }> };
        const found = new Set((data.tables ?? []).map((t) => t.id));
        const missing = Object.values(TABLE_NAMES).filter((t) => !found.has(t));
        if (missing.length > 0) {
          return {
            ok: true,
            message: `Connected! Missing ${missing.length} FMA tables (${missing.slice(0, 3).join(', ')}...). Click "Initialize Grist Tables".`,
          };
        }
        return { ok: true, message: 'Connected to Grist! All 9 FMA tables present.' };
      } catch (err) {
        return { ok: false, message: err instanceof Error ? err.message : 'Connection failed.' };
      }
    },

    async loadAll() {
      const seed = createSeedDatabase();
      const result: GameDatabase = {
        version: seed.version,
        balanceConfig: seed.balanceConfig,
        universes: [],
        heroes: [],
        traits: [],
        skills: [],
        buffs: [],
        barriers: [],
        items: [],
        fields: [],
        minions: [],
        talents: [],
      };

      for (const col of ALL_COLLECTIONS) {
        const res = await gristFetch(config, `/tables/${TABLE_NAMES[col]}/records`);
        const json = (await res.json()) as { records?: GristRecord[] };
        const parsed: FMThingBase[] = [];
        for (const rec of json.records ?? []) {
          const rawJson = rec.fields.DataJson;
          if (typeof rawJson === 'string' && rawJson.trim()) {
            try {
              parsed.push(JSON.parse(rawJson) as FMThingBase);
            } catch {
              // ignore malformed row
            }
          }
        }
        (result[col] as FMThingBase[]) = parsed.length > 0 ? parsed : (seed[col] as FMThingBase[]);
      }

      try {
        const settingsRes = await gristFetch(config, `/tables/${SETTINGS_TABLE}/records`);
        const settingsJson = (await settingsRes.json()) as { records?: GristRecord[] };
        const cfgRow = (settingsJson.records ?? []).find(
          (r) => r.fields.EntityId === BALANCE_CONFIG_ENTITY_ID
        );
        const rawCfg = cfgRow?.fields.DataJson;
        if (typeof rawCfg === 'string' && rawCfg.trim()) {
          result.balanceConfig = normalizeBalanceConfig(JSON.parse(rawCfg) as Partial<BalanceConfig>);
        }
      } catch {
        // FMA_Settings table may not exist yet on older Grist docs; keep defaults
      }

      return result;
    },

    async pushAll(db: GameDatabase) {
      await initializeGristSchema(config);
      const now = new Date().toISOString();
      for (const col of ALL_COLLECTIONS) {
        const items = db[col] as FMThingBase[];
        if (items.length === 0) continue;
        await gristFetch(config, `/tables/${TABLE_NAMES[col]}/records`, {
          method: 'PUT',
          body: JSON.stringify({
            records: items.map((item) => ({
              require: { EntityId: item.id },
              fields: {
                EntityId: item.id,
                Name: item.name,
                Title: item.title,
                Text: item.text,
                Icon: item.icon,
                DataJson: JSON.stringify(item),
                UpdatedAt: item.updatedAt ?? now,
              },
            })),
          }),
        });
      }

      await gristFetch(config, `/tables/${SETTINGS_TABLE}/records`, {
        method: 'PUT',
        body: JSON.stringify({
          records: [
            {
              require: { EntityId: BALANCE_CONFIG_ENTITY_ID },
              fields: {
                EntityId: BALANCE_CONFIG_ENTITY_ID,
                Name: 'Balance Config',
                Title: 'Balancing Center Parameters',
                Text: 'Presets and raw/nested balancing formula weights',
                Icon: '',
                DataJson: JSON.stringify(getBalanceConfig(db)),
                UpdatedAt: now,
              },
            },
          ],
        }),
      });
    },

    async upsertEntity(collection: EntityCollection, entity: FMThingBase) {
      const now = new Date().toISOString();
      const updated = { ...entity, updatedAt: now };
      await gristFetch(config, `/tables/${TABLE_NAMES[collection]}/records`, {
        method: 'PUT',
        body: JSON.stringify({
          records: [
            {
              require: { EntityId: updated.id },
              fields: {
                EntityId: updated.id,
                Name: updated.name,
                Title: updated.title,
                Text: updated.text,
                Icon: updated.icon,
                DataJson: JSON.stringify(updated),
                UpdatedAt: now,
              },
            },
          ],
        }),
      });
    },

    async deleteEntity(collection: EntityCollection, id: string) {
      const res = await gristFetch(
        config,
        `/tables/${TABLE_NAMES[collection]}/records?filter=${encodeURIComponent(JSON.stringify({ EntityId: [id] }))}`
      );
      const json = (await res.json()) as { records?: GristRecord[] };
      const rowIds = (json.records ?? []).map((r) => r.id);
      if (rowIds.length > 0) {
        await gristFetch(config, `/tables/${TABLE_NAMES[collection]}/data/delete`, {
          method: 'POST',
          body: JSON.stringify(rowIds),
        });
      }
    },

    async saveBalanceConfig(cfg: BalanceConfig) {
      await initializeGristSchema(config);
      const now = new Date().toISOString();
      const normalized = normalizeBalanceConfig(cfg);
      await gristFetch(config, `/tables/${SETTINGS_TABLE}/records`, {
        method: 'PUT',
        body: JSON.stringify({
          records: [
            {
              require: { EntityId: BALANCE_CONFIG_ENTITY_ID },
              fields: {
                EntityId: BALANCE_CONFIG_ENTITY_ID,
                Name: 'Balance Config',
                Title: 'Balancing Center Parameters',
                Text: 'Presets and raw/nested balancing formula weights',
                Icon: '',
                DataJson: JSON.stringify(normalized),
                UpdatedAt: now,
              },
            },
          ],
        }),
      });
    },
  };
}
