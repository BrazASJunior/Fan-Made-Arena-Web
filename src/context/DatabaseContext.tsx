import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createSeedDatabase } from '../data/seedDatabase';
import { createDefaultBalanceConfig, normalizeBalanceConfig } from '../engine/balanceConfig';
import { mergeBundleIntoDatabase, type HeroBundle } from '../db/bundle';
import { createGristAdapter, initializeGristSchema } from '../db/gristAdapter';
import { createLocalAdapter, loadDbConfig, readLocalDatabase, saveDbConfig, writeLocalDatabase } from '../db/localAdapter';
import { createSupabaseAdapter } from '../db/supabaseAdapter';
import type { DatabaseAdapter, DbConfig, SyncStatus } from '../db/types';
import type { BalanceConfig, EntityCollection, FMThingBase, GameDatabase } from '../types/game';

interface DatabaseContextValue {
  db: GameDatabase;
  config: DbConfig;
  syncStatus: SyncStatus;
  updateConfig: (next: DbConfig) => void;
  upsertEntity: <T extends FMThingBase>(collection: EntityCollection, entity: T) => Promise<void>;
  deleteEntity: (collection: EntityCollection, id: string) => Promise<void>;
  updateBalanceConfig: (next: BalanceConfig) => Promise<void>;
  resetBalanceConfig: () => Promise<void>;
  updateAssetFolders: (next: Record<string, string>) => Promise<void>;
  pullFromRemote: () => Promise<void>;
  pushToRemote: (cfgOverride?: DbConfig) => Promise<void>;
  replaceDatabaseAndPush: (nextDb: GameDatabase, cfgOverride?: DbConfig) => Promise<void>;
  testRemoteConnection: (cfg?: DbConfig) => Promise<{ ok: boolean; message: string }>;
  setupGristTables: (cfg: DbConfig) => Promise<void>;
  importJsonData: (data: HeroBundle | GameDatabase) => Promise<void>;
  resetToSeed: () => Promise<void>;
}

const DatabaseContext = createContext<DatabaseContextValue | null>(null);

function makeAdapter(config: DbConfig): DatabaseAdapter {
  if (config.mode === 'grist') return createGristAdapter(config.grist);
  if (config.mode === 'supabase') return createSupabaseAdapter(config.supabase);
  return createLocalAdapter();
}

export function DatabaseProvider({ children }: { children: React.ReactNode }) {
  const [config, setConfig] = useState<DbConfig>(() => loadDbConfig());
  const [db, setDb] = useState<GameDatabase>(() => readLocalDatabase());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({ state: 'idle' });

  const adapter = useMemo(() => makeAdapter(config), [config]);

  const updateConfig = useCallback((next: DbConfig) => {
    saveDbConfig(next);
    setConfig(next);
  }, []);

  const pullFromRemote = useCallback(async () => {
    setSyncStatus({ state: 'syncing', message: `Loading from ${config.mode}...` });
    try {
      const loaded = await adapter.loadAll();
      setDb(loaded);
      writeLocalDatabase(loaded);
      setSyncStatus({
        state: 'ok',
        message: `Synced from ${config.mode}`,
        lastSyncedAt: new Date().toLocaleTimeString(),
      });
    } catch (err) {
      setSyncStatus({
        state: 'error',
        message: err instanceof Error ? err.message : 'Failed to load database',
      });
    }
  }, [adapter, config.mode]);

  useEffect(() => {
    if (config.mode !== 'local') {
      void pullFromRemote();
    }
  }, [config.mode, pullFromRemote]);

  const pushToRemote = useCallback(
    async (cfgOverride?: DbConfig) => {
      const targetCfg = cfgOverride ?? config;
      const targetAdapter = cfgOverride ? makeAdapter(cfgOverride) : adapter;
      setSyncStatus({ state: 'syncing', message: `Pushing to ${targetCfg.mode}...` });
      try {
        await targetAdapter.pushAll(db);
        setSyncStatus({
          state: 'ok',
          message: `Pushed all data to ${targetCfg.mode}`,
          lastSyncedAt: new Date().toLocaleTimeString(),
        });
      } catch (err) {
        setSyncStatus({
          state: 'error',
          message: err instanceof Error ? err.message : 'Push failed',
        });
        throw err;
      }
    },
    [adapter, config, db]
  );

  const replaceDatabaseAndPush = useCallback(
    async (nextDb: GameDatabase, cfgOverride?: DbConfig) => {
      const targetCfg = cfgOverride ?? config;
      const targetAdapter = cfgOverride ? makeAdapter(cfgOverride) : adapter;
      setDb(nextDb);
      writeLocalDatabase(nextDb);
      if (targetCfg.mode !== 'local') {
        setSyncStatus({ state: 'syncing', message: `Syncing updated DB to ${targetCfg.mode}...` });
        try {
          await targetAdapter.pushAll(nextDb);
          setSyncStatus({
            state: 'ok',
            message: `Synced updated DB to ${targetCfg.mode}`,
            lastSyncedAt: new Date().toLocaleTimeString(),
          });
        } catch (err) {
          setSyncStatus({
            state: 'error',
            message: err instanceof Error ? err.message : 'Remote sync failed',
          });
          throw err;
        }
      }
    },
    [adapter, config]
  );

  const upsertEntity = useCallback(
    async <T extends FMThingBase>(collection: EntityCollection, entity: T) => {
      const nextEntity: T = { ...entity, updatedAt: new Date().toISOString() };
      setDb((prev) => {
        const next = structuredClone(prev);
        if (!next[collection]) (next[collection] as unknown as FMThingBase[]) = [];
        const list = next[collection] as FMThingBase[];
        const idx = list.findIndex((item) => item.id === nextEntity.id);
        if (idx >= 0) list[idx] = nextEntity;
        else list.push(nextEntity);
        writeLocalDatabase(next);
        return next;
      });

      if (config.mode !== 'local') {
        setSyncStatus({ state: 'syncing', message: `Saving ${nextEntity.name}...` });
        try {
          await adapter.upsertEntity(collection, nextEntity);
          setSyncStatus({
            state: 'ok',
            message: `Saved ${nextEntity.name} to ${config.mode}`,
            lastSyncedAt: new Date().toLocaleTimeString(),
          });
        } catch (err) {
          setSyncStatus({
            state: 'error',
            message: err instanceof Error ? err.message : 'Remote save failed (saved locally)',
          });
        }
      }
    },
    [adapter, config.mode]
  );

  const deleteEntity = useCallback(
    async (collection: EntityCollection, id: string) => {
      setDb((prev) => {
        const next = structuredClone(prev);
        (next[collection] as FMThingBase[]) = (next[collection] as FMThingBase[]).filter(
          (item) => item.id !== id
        );
        writeLocalDatabase(next);
        return next;
      });

      if (config.mode !== 'local') {
        try {
          await adapter.deleteEntity(collection, id);
        } catch (err) {
          setSyncStatus({
            state: 'error',
            message: err instanceof Error ? err.message : 'Remote delete failed',
          });
        }
      }
    },
    [adapter, config.mode]
  );

  const testRemoteConnection = useCallback(
    async (cfg?: DbConfig) => {
      const target = makeAdapter(cfg ?? config);
      return target.testConnection();
    },
    [config]
  );

  const setupGristTables = useCallback(async (cfg: DbConfig) => {
    setSyncStatus({ state: 'syncing', message: 'Creating Grist tables...' });
    try {
      await initializeGristSchema(cfg.grist);
      setSyncStatus({
        state: 'ok',
        message: 'All 9 FMA tables ready in Grist!',
        lastSyncedAt: new Date().toLocaleTimeString(),
      });
    } catch (err) {
      setSyncStatus({
        state: 'error',
        message: err instanceof Error ? err.message : 'Failed to create Grist tables',
      });
      throw err;
    }
  }, []);

  const importJsonData = useCallback(
    async (data: HeroBundle | GameDatabase) => {
      const merged = mergeBundleIntoDatabase(data, db);
      setDb(merged);
      writeLocalDatabase(merged);
      if (config.mode !== 'local') {
        await adapter.pushAll(merged);
      }
    },
    [adapter, config.mode, db]
  );

  const resetToSeed = useCallback(async () => {
    const seed = createSeedDatabase();
    setDb(seed);
    writeLocalDatabase(seed);
    if (config.mode !== 'local') {
      await adapter.pushAll(seed);
    }
  }, [adapter, config.mode]);

  const updateBalanceConfig = useCallback(
    async (nextCfg: BalanceConfig) => {
      const normalized = normalizeBalanceConfig(nextCfg);
      setDb((prev) => {
        const next = { ...structuredClone(prev), balanceConfig: normalized };
        writeLocalDatabase(next);
        return next;
      });
      if (config.mode !== 'local' && adapter.saveBalanceConfig) {
        setSyncStatus({ state: 'syncing', message: `Saving balance config to ${config.mode}...` });
        try {
          await adapter.saveBalanceConfig(normalized);
          setSyncStatus({
            state: 'ok',
            message: `Saved balance config to ${config.mode}`,
            lastSyncedAt: new Date().toLocaleTimeString(),
          });
        } catch (err) {
          setSyncStatus({
            state: 'error',
            message: err instanceof Error ? err.message : 'Balance config remote save failed (saved locally)',
          });
        }
      }
    },
    [adapter, config.mode]
  );

  const resetBalanceConfig = useCallback(async () => {
    await updateBalanceConfig(createDefaultBalanceConfig());
  }, [updateBalanceConfig]);

  const updateAssetFolders = useCallback(
    async (nextFolders: Record<string, string>) => {
      const copy = { ...nextFolders };
      setDb((prev) => {
        const next = { ...structuredClone(prev), assetFolders: copy };
        writeLocalDatabase(next);
        return next;
      });
      if (config.mode !== 'local' && adapter.saveAssetFolders) {
        setSyncStatus({ state: 'syncing', message: `Saving asset folders to ${config.mode}...` });
        try {
          await adapter.saveAssetFolders(copy);
          setSyncStatus({
            state: 'ok',
            message: `Saved asset folders to ${config.mode}`,
            lastSyncedAt: new Date().toLocaleTimeString(),
          });
        } catch (err) {
          setSyncStatus({
            state: 'error',
            message: err instanceof Error ? err.message : 'Asset folders remote save failed (saved locally)',
          });
        }
      }
    },
    [adapter, config.mode]
  );

  const value: DatabaseContextValue = {
    db,
    config,
    syncStatus,
    updateConfig,
    upsertEntity,
    deleteEntity,
    updateBalanceConfig,
    resetBalanceConfig,
    updateAssetFolders,
    pullFromRemote,
    pushToRemote,
    replaceDatabaseAndPush,
    testRemoteConnection,
    setupGristTables,
    importJsonData,
    resetToSeed,
  };

  return <DatabaseContext.Provider value={value}>{children}</DatabaseContext.Provider>;
}

export function useDatabase(): DatabaseContextValue {
  const ctx = useContext(DatabaseContext);
  if (!ctx) throw new Error('useDatabase must be used inside DatabaseProvider');
  return ctx;
}
