import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createSeedDatabase } from '../data/seedDatabase';
import { getBalanceConfig, normalizeBalanceConfig } from '../engine/balanceConfig';
import type { BalanceConfig, EntityCollection, FMThingBase, GameDatabase } from '../types/game';
import { ALL_COLLECTIONS, type DatabaseAdapter, type SupabaseConfig } from './types';

const BALANCE_CONFIG_ROW_ID = '__balance_config__';
const SETTINGS_COLLECTION = 'settings';

export const SUPABASE_SCHEMA_SQL = `-- Run this in your Supabase SQL Editor
create table if not exists public.fma_entities (
  id text primary key,
  collection text not null,
  name text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_fma_entities_collection on public.fma_entities (collection);

-- Public read/write policy for friend-group play (tighten with Auth if desired)
alter table public.fma_entities enable row level security;

drop policy if exists "Allow public access to fma_entities" on public.fma_entities;
create policy "Allow public access to fma_entities"
  on public.fma_entities
  for all
  using (true)
  with check (true);
`;

function makeClient(config: SupabaseConfig): SupabaseClient {
  if (!config.url.trim() || !config.anonKey.trim()) {
    throw new Error('Supabase URL and Anon Key are required.');
  }
  return createClient(config.url.trim(), config.anonKey.trim());
}

export function createSupabaseAdapter(config: SupabaseConfig): DatabaseAdapter {
  return {
    mode: 'supabase',

    async testConnection() {
      try {
        const client = makeClient(config);
        const { error } = await client.from('fma_entities').select('id').limit(1);
        if (error) {
          return { ok: false, message: `Supabase error: ${error.message}` };
        }
        return { ok: true, message: 'Connected to Supabase fma_entities table!' };
      } catch (err) {
        return { ok: false, message: err instanceof Error ? err.message : 'Connection failed.' };
      }
    },

    async loadAll() {
      const client = makeClient(config);
      const { data, error } = await client.from('fma_entities').select('id, collection, payload');
      if (error) throw new Error(error.message);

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

      for (const row of data ?? []) {
        if (row.collection === SETTINGS_COLLECTION && row.id === BALANCE_CONFIG_ROW_ID && row.payload) {
          result.balanceConfig = normalizeBalanceConfig(row.payload as Partial<BalanceConfig>);
          continue;
        }
        const col = row.collection as EntityCollection;
        if (ALL_COLLECTIONS.includes(col) && row.payload) {
          (result[col] as FMThingBase[]).push(row.payload as FMThingBase);
        }
      }

      for (const col of ALL_COLLECTIONS) {
        if ((result[col] as FMThingBase[]).length === 0) {
          (result[col] as FMThingBase[]) = seed[col] as FMThingBase[];
        }
      }

      return result;
    },

    async pushAll(db: GameDatabase) {
      const client = makeClient(config);
      const now = new Date().toISOString();
      const rows: Array<{
        id: string;
        collection: string;
        name: string;
        payload: FMThingBase | BalanceConfig;
        updated_at: string;
      }> = [];

      for (const col of ALL_COLLECTIONS) {
        for (const item of db[col] as FMThingBase[]) {
          rows.push({
            id: item.id,
            collection: col,
            name: item.name,
            payload: item,
            updated_at: item.updatedAt ?? now,
          });
        }
      }

      rows.push({
        id: BALANCE_CONFIG_ROW_ID,
        collection: SETTINGS_COLLECTION,
        name: 'Balance Config',
        payload: getBalanceConfig(db),
        updated_at: now,
      });

      if (rows.length > 0) {
        const { error } = await client.from('fma_entities').upsert(rows, { onConflict: 'id' });
        if (error) throw new Error(error.message);
      }
    },

    async upsertEntity(collection: EntityCollection, entity: FMThingBase) {
      const client = makeClient(config);
      const now = new Date().toISOString();
      const updated = { ...entity, updatedAt: now };
      const { error } = await client.from('fma_entities').upsert(
        {
          id: updated.id,
          collection,
          name: updated.name,
          payload: updated,
          updated_at: now,
        },
        { onConflict: 'id' }
      );
      if (error) throw new Error(error.message);
    },

    async deleteEntity(_collection: EntityCollection, id: string) {
      const client = makeClient(config);
      const { error } = await client.from('fma_entities').delete().eq('id', id);
      if (error) throw new Error(error.message);
    },

    async saveBalanceConfig(cfg: BalanceConfig) {
      const client = makeClient(config);
      const now = new Date().toISOString();
      const normalized = normalizeBalanceConfig(cfg);
      const { error } = await client.from('fma_entities').upsert(
        {
          id: BALANCE_CONFIG_ROW_ID,
          collection: SETTINGS_COLLECTION,
          name: 'Balance Config',
          payload: normalized,
          updated_at: now,
        },
        { onConflict: 'id' }
      );
      if (error) throw new Error(error.message);
    },
  };
}
