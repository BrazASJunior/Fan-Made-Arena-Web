import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createSeedDatabase } from '../data/seedDatabase';
import { getBalanceConfig, normalizeBalanceConfig } from '../engine/balanceConfig';
import type {
  BalanceConfig,
  ElementCategory,
  EntityCollection,
  FMThingBase,
  GameDatabase,
} from '../types/game';
import type { AssetGalleryGroups, GalleryAssetItem } from '../utils/assets';
import { ALL_COLLECTIONS, type DatabaseAdapter, type SupabaseConfig } from './types';

const BALANCE_CONFIG_ROW_ID = '__balance_config__';
const SETTINGS_COLLECTION = 'settings';

export const SUPABASE_ASSETS_BUCKET = 'fma-assets';
export type StorageAssetFolder = 'characters' | 'skills' | 'elements' | 'universes';
export const STORAGE_ASSET_FOLDERS: StorageAssetFolder[] = [
  'characters',
  'skills',
  'elements',
  'universes',
];

const COLLECTION_EXPECTED_CATEGORY: Partial<Record<EntityCollection, ElementCategory>> = {
  buffs: 'Buff',
  barriers: 'Barrier',
  items: 'Item',
  fields: 'Field',
};

const clientCache = new Map<string, SupabaseClient>();

export function normalizeSupabaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  const dashboardMatch = trimmed.match(/^https?:\/\/supabase\.com\/dashboard\/project\/([a-z0-9]+)/i);
  if (dashboardMatch) {
    return `https://${dashboardMatch[1]}.supabase.co`;
  }
  return trimmed;
}

export function sanitizeStorageFileName(raw: string): string {
  const base = raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `asset-${Date.now()}`;
}

export function isSupabaseStorageUrl(url: string): boolean {
  return url.trim().includes(`/storage/v1/object/public/${SUPABASE_ASSETS_BUCKET}/`);
}

function prettifyStorageLabel(fileName: string): string {
  const noExt = fileName.replace(/\.[^.]+$/, '');
  return noExt
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim() || noExt;
}

function inferFolderForIcon(rawPath: string, fallbackFolder: StorageAssetFolder): StorageAssetFolder {
  const lower = rawPath.toLowerCase().replace(/\\/g, '/');
  if (lower.includes('/characters/')) return 'characters';
  if (lower.includes('/skills/')) return 'skills';
  if (lower.includes('/elements/')) return 'elements';
  if (lower.includes('/universes/')) return 'universes';
  return fallbackFolder;
}

function inferBaseNameForIcon(rawPath: string, fallbackLabel: string): string {
  if (rawPath.startsWith('data:')) {
    return sanitizeStorageFileName(fallbackLabel);
  }
  const parts = rawPath.replace(/\\/g, '/').split('/');
  const last = parts[parts.length - 1] ?? fallbackLabel;
  return sanitizeStorageFileName(last);
}

export async function convertBlobToWebp(blob: Blob, maxSize: number | null): Promise<Blob> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return blob;
  }
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = objectUrl;
    });
    const natW = Math.max(1, img.naturalWidth || img.width);
    const natH = Math.max(1, img.naturalHeight || img.height);
    const scale = maxSize ? Math.min(1, maxSize / Math.max(natW, natH)) : 1;
    const w = Math.max(1, Math.round(natW * scale));
    const h = Math.max(1, Math.round(natH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return blob;
    ctx.drawImage(img, 0, 0, w, h);
    const webpBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((res) => resolve(res), 'image/webp', 0.9)
    );
    return webpBlob ?? blob;
  } catch {
    return blob;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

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

-- Storage bucket for high-resolution portraits, skill icons & element art
insert into storage.buckets (id, name, public)
values ('fma-assets', 'fma-assets', true)
on conflict (id) do update set public = true;

drop policy if exists "Public read fma-assets" on storage.objects;
create policy "Public read fma-assets"
  on storage.objects
  for select
  using (bucket_id = 'fma-assets');

drop policy if exists "Allow upload fma-assets" on storage.objects;
create policy "Allow upload fma-assets"
  on storage.objects
  for insert
  with check (bucket_id = 'fma-assets');

drop policy if exists "Allow update fma-assets" on storage.objects;
create policy "Allow update fma-assets"
  on storage.objects
  for update
  using (bucket_id = 'fma-assets')
  with check (bucket_id = 'fma-assets');

drop policy if exists "Allow delete fma-assets" on storage.objects;
create policy "Allow delete fma-assets"
  on storage.objects
  for delete
  using (bucket_id = 'fma-assets');
`;

function makeClient(config: SupabaseConfig): SupabaseClient {
  const url = normalizeSupabaseUrl(config.url);
  const anonKey = config.anonKey.trim();
  if (!url || !anonKey) {
    throw new Error('Supabase URL and Anon Key are required.');
  }
  const cacheKey = `${url}::${anonKey}`;
  const cached = clientCache.get(cacheKey);
  if (cached) return cached;
  const created = createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  clientCache.set(cacheKey, created);
  return created;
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
      const rowMap = new Map<
        string,
        {
          id: string;
          collection: string;
          name: string;
          payload: FMThingBase | BalanceConfig;
          updated_at: string;
        }
      >();

      for (const col of ALL_COLLECTIONS) {
        const expectedCat = COLLECTION_EXPECTED_CATEGORY[col];
        for (const item of db[col] as FMThingBase[]) {
          if (expectedCat && 'category' in item) {
            const cat = (item as { category?: ElementCategory }).category;
            if (cat && cat !== expectedCat) continue;
          }
          rowMap.set(item.id, {
            id: item.id,
            collection: col,
            name: item.name,
            payload: item,
            updated_at: item.updatedAt ?? now,
          });
        }
      }

      rowMap.set(BALANCE_CONFIG_ROW_ID, {
        id: BALANCE_CONFIG_ROW_ID,
        collection: SETTINGS_COLLECTION,
        name: 'Balance Config',
        payload: getBalanceConfig(db),
        updated_at: now,
      });

      const rows = Array.from(rowMap.values());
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

export async function uploadImageToSupabaseStorage(
  config: SupabaseConfig,
  blob: Blob,
  folder: StorageAssetFolder,
  fileNameBase: string,
  ext = 'webp'
): Promise<{ publicUrl: string; storagePath: string }> {
  const client = makeClient(config);
  const cleanName = sanitizeStorageFileName(fileNameBase);
  const cleanExt = ext.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'webp';
  const storagePath = `${folder}/${cleanName}.${cleanExt}`;
  const contentType = blob.type || (cleanExt === 'png' ? 'image/png' : cleanExt === 'jpg' || cleanExt === 'jpeg' ? 'image/jpeg' : 'image/webp');

  const { error } = await client.storage.from(SUPABASE_ASSETS_BUCKET).upload(storagePath, blob, {
    contentType,
    upsert: true,
    cacheControl: '31536000',
  });
  if (error) throw new Error(error.message);

  const { data } = client.storage.from(SUPABASE_ASSETS_BUCKET).getPublicUrl(storagePath);
  return { publicUrl: data.publicUrl, storagePath };
}

export async function listSupabaseStorageAssets(
  config: SupabaseConfig
): Promise<AssetGalleryGroups> {
  const client = makeClient(config);
  const groups: AssetGalleryGroups = {
    characters: [],
    skills: [],
    elements: [],
    universes: [],
  };

  await Promise.all(
    STORAGE_ASSET_FOLDERS.map(async (folder) => {
      const { data, error } = await client.storage.from(SUPABASE_ASSETS_BUCKET).list(folder, {
        limit: 1000,
        sortBy: { column: 'name', order: 'asc' },
      });
      if (error) throw new Error(error.message);

      const items: GalleryAssetItem[] = [];
      for (const entry of data ?? []) {
        if (!entry.name || entry.name === '.emptyFolderPlaceholder' || entry.id === null) {
          continue;
        }
        const storagePath = `${folder}/${entry.name}`;
        const { data: urlData } = client.storage.from(SUPABASE_ASSETS_BUCKET).getPublicUrl(storagePath);
        items.push({
          label: prettifyStorageLabel(entry.name),
          path: urlData.publicUrl,
        });
      }
      groups[folder] = items;
    })
  );

  return groups;
}

export async function migrateDatabaseImagesToSupabase(
  config: SupabaseConfig,
  db: GameDatabase,
  resolveLocalUrl: (rawPath: string) => string,
  onProgress?: (info: { done: number; total: number; label: string }) => void
): Promise<{
  nextDb: GameDatabase;
  uploadedCount: number;
  skippedCount: number;
  failed: string[];
}> {
  const candidates = new Map<string, { folder: StorageAssetFolder; nameHint: string }>();

  const registerIcon = (raw: string | undefined, fallbackFolder: StorageAssetFolder, label: string) => {
    const trimmed = (raw ?? '').trim();
    if (!trimmed) return;
    if (isSupabaseStorageUrl(trimmed)) return;
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('blob:')) {
      return;
    }
    if (!candidates.has(trimmed)) {
      candidates.set(trimmed, {
        folder: inferFolderForIcon(trimmed, fallbackFolder),
        nameHint: inferBaseNameForIcon(trimmed, label),
      });
    }
  };

  for (const h of db.heroes ?? []) registerIcon(h.icon, 'characters', h.name);
  for (const u of db.universes ?? []) registerIcon(u.icon, 'universes', u.name);
  for (const s of db.skills ?? []) {
    registerIcon(s.icon, 'skills', s.name);
    for (const act of s.actions ?? []) registerIcon(act.icon, 'skills', act.name || s.name);
    for (const opt of s.decisionConfig?.options ?? []) {
      registerIcon(opt.icon, 'skills', opt.label || s.name);
    }
  }
  for (const t of db.traits ?? []) {
    registerIcon(t.icon, 'skills', t.name);
    for (const act of t.actions ?? []) registerIcon(act.icon, 'skills', act.name || t.name);
  }
  for (const el of [...(db.buffs ?? []), ...(db.barriers ?? []), ...(db.items ?? []), ...(db.fields ?? [])]) {
    registerIcon(el.icon, 'elements', el.name);
  }
  for (const m of db.minions ?? []) {
    registerIcon(m.icon, 'elements', m.name);
    if (m.action?.icon) registerIcon(m.action.icon, 'skills', m.action.name || m.name);
  }
  for (const tal of db.talents ?? []) registerIcon(tal.icon, 'skills', tal.name);

  const entries = Array.from(candidates.entries());
  const urlMap = new Map<string, string>();
  const failed: string[] = [];
  let uploadedCount = 0;

  for (let i = 0; i < entries.length; i++) {
    const [rawIcon, meta] = entries[i];
    onProgress?.({ done: i, total: entries.length, label: meta.nameHint });
    try {
      const fetchUrl = rawIcon.startsWith('data:') ? rawIcon : resolveLocalUrl(rawIcon);
      const res = await fetch(fetchUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const originalBlob = await res.blob();
      const webpBlob = await convertBlobToWebp(originalBlob, 512);
      const { publicUrl } = await uploadImageToSupabaseStorage(
        config,
        webpBlob,
        meta.folder,
        meta.nameHint,
        webpBlob.type === 'image/png' ? 'png' : webpBlob.type === 'image/jpeg' ? 'jpg' : 'webp'
      );
      urlMap.set(rawIcon, publicUrl);
      uploadedCount += 1;
    } catch (err) {
      failed.push(`${meta.nameHint}: ${err instanceof Error ? err.message : 'Upload failed'}`);
    }
  }
  onProgress?.({ done: entries.length, total: entries.length, label: 'Done' });

  const remap = (raw?: string): string => {
    if (!raw) return raw ?? '';
    return urlMap.get(raw.trim()) ?? raw;
  };

  const nextDb = structuredClone(db);
  for (const h of nextDb.heroes ?? []) h.icon = remap(h.icon);
  for (const u of nextDb.universes ?? []) u.icon = remap(u.icon);
  for (const s of nextDb.skills ?? []) {
    s.icon = remap(s.icon);
    for (const act of s.actions ?? []) act.icon = remap(act.icon);
    for (const opt of s.decisionConfig?.options ?? []) {
      if (opt.icon) opt.icon = remap(opt.icon);
    }
  }
  for (const t of nextDb.traits ?? []) {
    t.icon = remap(t.icon);
    for (const act of t.actions ?? []) act.icon = remap(act.icon);
  }
  for (const el of [
    ...(nextDb.buffs ?? []),
    ...(nextDb.barriers ?? []),
    ...(nextDb.items ?? []),
    ...(nextDb.fields ?? []),
  ]) {
    el.icon = remap(el.icon);
  }
  for (const m of nextDb.minions ?? []) {
    m.icon = remap(m.icon);
    if (m.action?.icon) m.action.icon = remap(m.action.icon);
  }
  for (const tal of nextDb.talents ?? []) tal.icon = remap(tal.icon);

  return {
    nextDb,
    uploadedCount,
    skippedCount: Math.max(0, entries.length - uploadedCount - failed.length),
    failed,
  };
}
