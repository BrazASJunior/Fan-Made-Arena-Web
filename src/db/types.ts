import type { BalanceConfig, EntityCollection, FMThingBase, GameDatabase } from '../types/game';

export type DbMode = 'local' | 'grist' | 'supabase';

export interface GristConfig {
  baseUrl: string; // e.g., https://docs.getgrist.com
  docId: string;
  apiKey: string;
}

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

export interface DbConfig {
  mode: DbMode;
  grist: GristConfig;
  supabase: SupabaseConfig;
}

export interface SyncStatus {
  state: 'idle' | 'syncing' | 'ok' | 'error';
  message?: string;
  lastSyncedAt?: string;
}

export interface DatabaseAdapter {
  readonly mode: DbMode;
  loadAll: () => Promise<GameDatabase>;
  pushAll: (db: GameDatabase) => Promise<void>;
  upsertEntity: (collection: EntityCollection, entity: FMThingBase) => Promise<void>;
  deleteEntity: (collection: EntityCollection, id: string) => Promise<void>;
  saveBalanceConfig?: (cfg: BalanceConfig) => Promise<void>;
  saveAssetFolders?: (folders: Record<string, string>) => Promise<void>;
  testConnection: () => Promise<{ ok: boolean; message: string }>;
}

export const ALL_COLLECTIONS: EntityCollection[] = [
  'universes',
  'heroes',
  'traits',
  'skills',
  'buffs',
  'barriers',
  'items',
  'fields',
  'minions',
  'talents',
];
