import { collectEntityReferences, getMinionInnateBuffIds } from '../engine/entityLinks';
import { isTalentBoundToHero, isTalentUniversal } from '../engine/talents';
import type { EntityCollection, EntityRef, FMThingBase, GameDatabase, TalentDef } from '../types/game';

const FALLBACK_ASSET = 'assets/images/Empty.png';

export const EMPTY_ICON_PATH = './assets/images/Empty.png';

export function isEmptyAssetPath(raw?: string): boolean {
  const normalized = normalizeAssetKey(raw ?? '');
  return !normalized || normalized === 'assets/images/empty.png';
}

export const SUPABASE_ASSETS_BUCKET = 'fma-assets';
export const SUPABASE_FREE_STORAGE_LIMIT_BYTES = 1024 * 1024 * 1024; // 1 GB Free plan

export interface GalleryAssetItem {
  label: string;
  path: string;
  source?: 'cloud' | 'local' | 'custom';
  storagePath?: string;
  sizeBytes?: number;
  updatedAt?: string;
}

export interface CloudStorageUsageSummary {
  fileCount: number;
  usedBytes: number;
  remainingBytes: number;
  quotaBytes: number;
  percentUsed: number;
}

export function formatStorageBytes(bytes: number): string {
  const safe = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (safe >= 1024 * 1024 * 1024) return `${(safe / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (safe >= 1024 * 1024) return `${(safe / (1024 * 1024)).toFixed(2)} MB`;
  if (safe >= 1024) return `${Math.round(safe / 1024)} KB`;
  return `${Math.round(safe)} B`;
}

export function summarizeCloudStorageUsage(
  groups?: AssetGalleryGroups,
  quotaBytes = SUPABASE_FREE_STORAGE_LIMIT_BYTES
): CloudStorageUsageSummary {
  const safeQuota = Math.max(1, quotaBytes);
  const seen = new Set<string>();
  let fileCount = 0;
  let usedBytes = 0;
  if (groups) {
    for (const k of ['characters', 'skills', 'elements', 'universes'] as const) {
      for (const item of groups[k] ?? []) {
        const key = item.storagePath ?? normalizeAssetKey(item.path);
        if (seen.has(key)) continue;
        seen.add(key);
        fileCount += 1;
        if (typeof item.sizeBytes === 'number' && Number.isFinite(item.sizeBytes) && item.sizeBytes > 0) {
          usedBytes += item.sizeBytes;
        }
      }
    }
  }
  const remainingBytes = Math.max(0, safeQuota - usedBytes);
  const percentUsed = Math.min(100, (usedBytes / safeQuota) * 100);
  return { fileCount, usedBytes, remainingBytes, quotaBytes: safeQuota, percentUsed };
}

export interface AssetGalleryGroups {
  characters: GalleryAssetItem[];
  skills: GalleryAssetItem[];
  elements: GalleryAssetItem[];
  universes: GalleryAssetItem[];
}

export interface GalleryFolderSection {
  key: string;
  kind: 'hero' | 'shared' | 'universes' | 'unassigned';
  title: string;
  heroId?: string;
  icon?: string;
  items: GalleryAssetItem[];
}

export interface IconReferenceEntry {
  collection: EntityCollection;
  id: string;
  name: string;
  field: string;
}

/**
 * Strips any `#...` URL fragment (reserved for non-destructive icon transforms) while leaving
 * the underlying asset URL intact.
 */
export function stripAssetFragment(raw: string): string {
  const trimmed = raw.trim();
  const hashIdx = trimmed.indexOf('#');
  return hashIdx >= 0 ? trimmed.slice(0, hashIdx) : trimmed;
}

export function isSupabaseStorageUrl(url: string, bucket = SUPABASE_ASSETS_BUCKET): boolean {
  return stripAssetFragment(url).includes(`/storage/v1/object/public/${bucket}/`);
}

/**
 * Extracts the bucket-relative storage path (e.g. "skills/flamethrower.webp") from a
 * Supabase public storage URL, stripping any query string or `#...` fragment.
 */
export function extractSupabaseStoragePath(
  url: string,
  bucket = SUPABASE_ASSETS_BUCKET
): string | null {
  const clean = stripAssetFragment(url).split('?')[0];
  const marker = `/storage/v1/object/public/${bucket}/`;
  const idx = clean.indexOf(marker);
  if (idx < 0) return null;
  const rel = clean.slice(idx + marker.length);
  if (!rel) return null;
  return rel
    .split('/')
    .filter(Boolean)
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    })
    .join('/');
}

function normalizeAssetKey(raw: string): string {
  const trimmed = stripAssetFragment(raw);
  if (isSupabaseStorageUrl(trimmed)) {
    return trimmed.split('?')[0];
  }
  if (
    trimmed.startsWith('data:') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  return trimmed.replace(/\\/g, '/').replace(/^\.?\//, '').toLowerCase();
}

/**
 * Returns the canonical folder-override key for an asset URL (strips `#fx=...` and Supabase `?v=...`).
 */
export function getAssetFolderKey(rawUrl: string): string {
  return normalizeAssetKey(rawUrl);
}

/**
 * Returns true if two icon strings refer to the same underlying image asset
 * (ignoring `#fx=...` transform fragments and Supabase `?v=...` cache-busters).
 */
export function areSameBaseAsset(a?: string, b?: string): boolean {
  const ka = normalizeAssetKey(a ?? '');
  const kb = normalizeAssetKey(b ?? '');
  return Boolean(ka && kb && ka === kb);
}

/**
 * Normalized filename slug (ignoring extension, spaces, hyphens, underscores, casing) so
 * local "Flamethrower Fire.jpeg" matches cloud "flamethrower-fire.webp".
 */
export function canonicalAssetSlug(rawPath: string): string {
  const clean = stripAssetFragment(rawPath).split('?')[0].replace(/\\/g, '/');
  if (clean.startsWith('data:')) return '';
  const parts = clean.split('/');
  const last = parts[parts.length - 1] ?? '';
  let decoded = last;
  try {
    decoded = decodeURIComponent(last);
  } catch {
    decoded = last;
  }
  const noExt = decoded.replace(/\.[^.]+$/, '');
  return noExt.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function isCustomOrUploadedIcon(raw: string): boolean {
  const t = stripAssetFragment(raw);
  return t.startsWith('data:') || t.startsWith('http://') || t.startsWith('https://');
}

function inferLabelFromPath(path: string, fallbackLabel: string): string {
  if (isCustomOrUploadedIcon(path)) return fallbackLabel;
  const clean = stripAssetFragment(path).split('?')[0];
  const parts = clean.replace(/\\/g, '/').split('/');
  const last = parts[parts.length - 1] ?? fallbackLabel;
  return last.replace(/\.[^.]+$/, '') || fallbackLabel;
}

function inferFolderFromStoragePath(
  storagePath: string | null,
  fallback: keyof AssetGalleryGroups
): keyof AssetGalleryGroups {
  if (!storagePath) return fallback;
  const first = storagePath.split('/')[0]?.toLowerCase();
  if (first === 'characters' || first === 'skills' || first === 'elements' || first === 'universes') {
    return first;
  }
  return fallback;
}

function prettifyFileLabel(fileName: string): string {
  const noExt = fileName.replace(/\.[^.]+$/, '');
  return noExt.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).trim() || noExt;
}

/**
 * Merges live Supabase Storage cloud assets, auto-scanned local folder images, and icons
 * referenced in the database. When `cloudAssets` is provided, local files whose canonical
 * folder+slug matches an existing cloud image are skipped to prevent duplication. Distinct
 * cloud files (e.g. `.jpeg` vs `.webp`) are both kept visible so duplicates can be managed.
 */
export function buildDynamicAssetGallery(
  db: GameDatabase,
  localAssets: AssetGalleryGroups,
  cloudAssets?: AssetGalleryGroups
): Array<{ title: string; items: GalleryAssetItem[] }> {
  const customMap = new Map<string, GalleryAssetItem>();
  const cloudUrls = new Set<string>();
  const cloudFolderSlugs = new Set<string>();
  const hasCloudList = Boolean(cloudAssets);
  const groups: Record<keyof AssetGalleryGroups, Map<string, GalleryAssetItem>> = {
    characters: new Map(),
    skills: new Map(),
    elements: new Map(),
    universes: new Map(),
  };

  const addItem = (
    groupKey: keyof AssetGalleryGroups,
    rawPath: string | undefined,
    fallbackLabel: string
  ) => {
    const trimmed = stripAssetFragment(rawPath ?? '');
    if (!trimmed || isEmptyAssetPath(trimmed)) return;
    const key = normalizeAssetKey(trimmed);
    if (cloudUrls.has(key)) return;

    if (isSupabaseStorageUrl(trimmed)) {
      // Never resurrect a deleted cloud storage URL from stale DB references
      if (hasCloudList) return;
      const storagePath = extractSupabaseStoragePath(trimmed) ?? undefined;
      const folder = inferFolderFromStoragePath(storagePath ?? null, groupKey);
      if (!groups[folder].has(key)) {
        const label = storagePath
          ? prettifyFileLabel(storagePath.split('/').pop() ?? fallbackLabel)
          : fallbackLabel;
        groups[folder].set(key, {
          label,
          path: trimmed,
          source: 'cloud',
          storagePath,
        });
      }
      cloudUrls.add(key);
      const slug = canonicalAssetSlug(trimmed);
      if (slug) cloudFolderSlugs.add(`${folder}:${slug}`);
      return;
    }

    if (isCustomOrUploadedIcon(trimmed)) {
      if (!customMap.has(key)) {
        customMap.set(key, { label: fallbackLabel, path: trimmed, source: 'custom' });
      }
      return;
    }

    if (hasCloudList) {
      const slug = canonicalAssetSlug(trimmed);
      if (slug && cloudFolderSlugs.has(`${groupKey}:${slug}`)) return;
    }

    if (groups[groupKey].has(key)) return;
    groups[groupKey].set(key, {
      label: inferLabelFromPath(trimmed, fallbackLabel),
      path: trimmed,
      source: 'local',
    });
  };

  // 1. Seed with live Supabase Storage cloud assets (so they live under their proper folder)
  if (cloudAssets) {
    for (const k of ['characters', 'skills', 'elements', 'universes'] as const) {
      for (const item of cloudAssets[k] ?? []) {
        const cleanPath = stripAssetFragment(item.path);
        const key = normalizeAssetKey(cleanPath);
        const storagePath = item.storagePath ?? extractSupabaseStoragePath(cleanPath) ?? undefined;
        cloudUrls.add(key);
        const slug = canonicalAssetSlug(cleanPath);
        if (slug) cloudFolderSlugs.add(`${k}:${slug}`);
        if (!groups[k].has(key)) {
          groups[k].set(key, {
            ...item,
            path: cleanPath,
            source: 'cloud',
            storagePath,
          });
        }
      }
    }
  }

  // 2. Seed with auto-scanned local folder images (skipping ones superseded by cloud assets)
  for (const k of ['characters', 'skills', 'elements', 'universes'] as const) {
    for (const item of localAssets[k] ?? []) {
      const cleanPath = stripAssetFragment(item.path);
      if (isEmptyAssetPath(cleanPath)) continue;
      const key = normalizeAssetKey(cleanPath);
      if (cloudUrls.has(key)) continue;
      if (hasCloudList) {
        const slug = canonicalAssetSlug(cleanPath);
        if (slug && cloudFolderSlugs.has(`${k}:${slug}`)) continue;
      }
      if (!groups[k].has(key)) {
        groups[k].set(key, {
          ...item,
          path: cleanPath,
          source: 'local',
        });
      }
    }
  }

  // 3. Merge all icons actively used anywhere in the database
  for (const h of db.heroes ?? []) {
    addItem('characters', h.icon, h.name);
    for (const node of h.progression ?? []) {
      if (node.icon) addItem('characters', node.icon, node.name || h.name);
    }
  }
  for (const u of db.universes ?? []) {
    addItem('universes', u.icon, u.name);
  }
  for (const s of db.skills ?? []) {
    addItem('skills', s.icon, s.name);
    for (const act of s.actions ?? []) {
      addItem('skills', act.icon, act.name || s.name);
    }
    for (const opt of s.decisionConfig?.options ?? []) {
      addItem('skills', opt.icon, opt.label || s.name);
    }
  }
  for (const t of db.traits ?? []) {
    addItem('skills', t.icon, t.name);
    for (const act of t.actions ?? []) {
      addItem('skills', act.icon, act.name || t.name);
    }
  }
  for (const el of [...(db.buffs ?? []), ...(db.barriers ?? []), ...(db.items ?? []), ...(db.fields ?? [])]) {
    addItem('elements', el.icon, el.name);
  }
  for (const m of db.minions ?? []) {
    addItem('elements', m.icon, m.name);
    if (m.action?.icon) {
      addItem('skills', m.action.icon, m.action.name || m.name);
    }
  }
  for (const tal of db.talents ?? []) {
    addItem('skills', tal.icon, tal.name);
    for (const p of tal.patches ?? []) {
      if (p.kind === 'addAction' && p.action?.icon) {
        addItem('skills', p.action.icon, p.action.name || tal.name);
      }
    }
  }

  const out: Array<{ title: string; items: GalleryAssetItem[] }> = [];
  if (customMap.size > 0) {
    out.push({ title: 'Uploaded & Custom (In Database)', items: Array.from(customMap.values()) });
  }
  out.push(
    { title: 'Characters', items: Array.from(groups.characters.values()) },
    { title: 'Skills & Actions', items: Array.from(groups.skills.values()) },
    { title: 'Elements & Minions', items: Array.from(groups.elements.values()) },
    { title: 'Universes & Misc', items: Array.from(groups.universes.values()) }
  );
  return out.filter((g) => g.items.length > 0);
}

/**
 * Finds all database entries currently referencing `targetUrl` (ignoring `#...` fragments).
 */
export function findIconReferencesInDatabase(
  db: GameDatabase,
  targetUrl: string
): IconReferenceEntry[] {
  const targetKey = normalizeAssetKey(targetUrl);
  if (!targetKey) return [];
  const refs: IconReferenceEntry[] = [];
  const seen = new Set<string>();

  const check = (
    raw: string | undefined,
    collection: EntityCollection,
    id: string,
    name: string,
    field: string
  ) => {
    if (!raw) return;
    if (normalizeAssetKey(raw) !== targetKey) return;
    const dedupeKey = `${collection}:${id}:${field}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    refs.push({ collection, id, name, field });
  };

  for (const h of db.heroes ?? []) {
    check(h.icon, 'heroes', h.id, h.name, 'Portrait');
    for (const node of h.progression ?? []) {
      check(node.icon, 'heroes', h.id, h.name, `Progression (${node.star}★ ${node.name || ''})`.trim());
    }
  }
  for (const u of db.universes ?? []) {
    check(u.icon, 'universes', u.id, u.name, 'Icon');
  }
  for (const s of db.skills ?? []) {
    check(s.icon, 'skills', s.id, s.name, 'Icon');
    for (const act of s.actions ?? []) {
      check(act.icon, 'skills', s.id, s.name, `Action: ${act.name || 'Unnamed'}`);
    }
    for (const opt of s.decisionConfig?.options ?? []) {
      check(opt.icon, 'skills', s.id, s.name, `Decision: ${opt.label || opt.value}`);
    }
  }
  for (const t of db.traits ?? []) {
    check(t.icon, 'traits', t.id, t.name, 'Icon');
    for (const act of t.actions ?? []) {
      check(act.icon, 'traits', t.id, t.name, `Action: ${act.name || 'Unnamed'}`);
    }
  }
  for (const el of db.buffs ?? []) check(el.icon, 'buffs', el.id, el.name, 'Icon');
  for (const el of db.barriers ?? []) check(el.icon, 'barriers', el.id, el.name, 'Icon');
  for (const el of db.items ?? []) check(el.icon, 'items', el.id, el.name, 'Icon');
  for (const el of db.fields ?? []) check(el.icon, 'fields', el.id, el.name, 'Icon');
  for (const m of db.minions ?? []) {
    check(m.icon, 'minions', m.id, m.name, 'Portrait');
    if (m.action?.icon) {
      check(m.action.icon, 'minions', m.id, m.name, `Action: ${m.action.name || 'Unnamed'}`);
    }
  }
  for (const tal of db.talents ?? []) {
    check(tal.icon, 'talents', tal.id, tal.name, 'Icon');
    for (const p of tal.patches ?? []) {
      if (p.kind === 'addAction' && p.action?.icon) {
        check(p.action.icon, 'talents', tal.id, tal.name, `Patch Action: ${p.action.name || 'Unnamed'}`);
      }
    }
  }

  return refs;
}

function remapIconUrlsOnSingleEntity(
  collection: EntityCollection,
  entity: FMThingBase,
  oldUrl: string,
  newUrl: string,
  preserveFragment: boolean
): { nextEntity: FMThingBase; replacedCount: number } {
  const next = structuredClone(entity);
  const cleanNew = stripAssetFragment(newUrl);
  let replacedCount = 0;

  const remap = (raw: string | undefined): string | undefined => {
    if (!raw || !areSameBaseAsset(raw, oldUrl)) return raw;
    const trimmed = raw.trim();
    const hashIdx = trimmed.indexOf('#');
    const suffix = preserveFragment && hashIdx >= 0 ? trimmed.slice(hashIdx) : '';
    replacedCount += 1;
    return `${cleanNew}${suffix}`;
  };

  if (collection === 'heroes') {
    const h = next as GameDatabase['heroes'][number];
    h.icon = remap(h.icon) ?? h.icon;
    for (const node of h.progression ?? []) {
      if (node.icon) node.icon = remap(node.icon);
    }
  } else if (collection === 'universes') {
    next.icon = remap(next.icon) ?? next.icon;
  } else if (collection === 'skills') {
    const s = next as GameDatabase['skills'][number];
    s.icon = remap(s.icon) ?? s.icon;
    for (const act of s.actions ?? []) {
      if (act.icon) act.icon = remap(act.icon) ?? act.icon;
    }
    for (const opt of s.decisionConfig?.options ?? []) {
      if (opt.icon) opt.icon = remap(opt.icon);
    }
  } else if (collection === 'traits') {
    const t = next as GameDatabase['traits'][number];
    t.icon = remap(t.icon) ?? t.icon;
    for (const act of t.actions ?? []) {
      if (act.icon) act.icon = remap(act.icon) ?? act.icon;
    }
  } else if (
    collection === 'buffs' ||
    collection === 'barriers' ||
    collection === 'items' ||
    collection === 'fields'
  ) {
    next.icon = remap(next.icon) ?? next.icon;
  } else if (collection === 'minions') {
    const m = next as GameDatabase['minions'][number];
    m.icon = remap(m.icon) ?? m.icon;
    if (m.action?.icon) m.action.icon = remap(m.action.icon) ?? m.action.icon;
  } else if (collection === 'talents') {
    const tal = next as TalentDef;
    tal.icon = remap(tal.icon) ?? tal.icon;
    for (const p of tal.patches ?? []) {
      if (p.kind === 'addAction' && p.action?.icon) {
        p.action.icon = remap(p.action.icon) ?? p.action.icon;
      }
    }
  }

  return { nextEntity: next, replacedCount };
}

/**
 * Remaps every icon reference matching `oldUrl` inside a single entity (e.g. an unsaved Forge draft).
 */
export function remapIconUrlInEntity<T extends FMThingBase>(
  collection: EntityCollection,
  entity: T,
  oldUrl: string,
  newUrl: string,
  options?: { preserveFragment?: boolean }
): { nextEntity: T; replacedCount: number } {
  const preserveFragment = options?.preserveFragment ?? true;
  const res = remapIconUrlsOnSingleEntity(collection, entity, oldUrl, newUrl, preserveFragment);
  return { nextEntity: res.nextEntity as T, replacedCount: res.replacedCount };
}

/**
 * Clones `db` and replaces every icon reference matching `oldUrl` with `newUrl`.
 * By default preserves any `#fx=...` transform fragments and migrates `assetFolders` keys.
 * Pass `{ preserveFragment: false, deleteFolderOverride: true }` when retargeting deleted icons to Empty.
 */
export function remapIconUrlInDatabase(
  db: GameDatabase,
  oldUrl: string,
  newUrl: string,
  options?: { preserveFragment?: boolean; deleteFolderOverride?: boolean }
): { nextDb: GameDatabase; replacedCount: number } {
  const preserveFragment = options?.preserveFragment ?? true;
  const deleteFolderOverride = options?.deleteFolderOverride ?? false;
  const nextDb = structuredClone(db);
  const cleanNew = stripAssetFragment(newUrl);
  let replacedCount = 0;

  const collections: EntityCollection[] = [
    'heroes',
    'universes',
    'skills',
    'traits',
    'buffs',
    'barriers',
    'items',
    'fields',
    'minions',
    'talents',
  ];

  for (const col of collections) {
    const list = nextDb[col] as FMThingBase[] | undefined;
    if (!list) continue;
    for (let i = 0; i < list.length; i++) {
      const res = remapIconUrlsOnSingleEntity(col, list[i], oldUrl, cleanNew, preserveFragment);
      if (res.replacedCount > 0) {
        list[i] = res.nextEntity;
        replacedCount += res.replacedCount;
      }
    }
  }

  const oldKey = normalizeAssetKey(oldUrl);
  const newKey = normalizeAssetKey(cleanNew);
  if (oldKey && nextDb.assetFolders?.[oldKey]) {
    const nextFolders = { ...nextDb.assetFolders };
    if (deleteFolderOverride) {
      delete nextFolders[oldKey];
    } else if (newKey && oldKey !== newKey) {
      nextFolders[newKey] = nextFolders[oldKey];
      delete nextFolders[oldKey];
    }
    nextDb.assetFolders = nextFolders;
  }

  return { nextDb, replacedCount };
}

function resolveEntityForTraversal(db: GameDatabase, ref: EntityRef): FMThingBase | undefined {
  const list = db[ref.collection] as FMThingBase[] | undefined;
  return list?.find((entry) => entry.id === ref.id);
}

function recordHeroAssetRole(
  ownersByKey: Map<string, Map<string, number>>,
  ownersBySlug: Map<string, Map<string, number>>,
  rawIcon: string | undefined,
  heroId: string,
  roleRank: number
) {
  const trimmed = stripAssetFragment(rawIcon ?? '');
  if (!trimmed) return;

  const upsert = (map: Map<string, Map<string, number>>, k: string) => {
    let heroRanks = map.get(k);
    if (!heroRanks) {
      heroRanks = new Map();
      map.set(k, heroRanks);
    }
    const prev = heroRanks.get(heroId);
    if (prev === undefined || roleRank < prev) {
      heroRanks.set(heroId, roleRank);
    }
  };

  upsert(ownersByKey, normalizeAssetKey(trimmed));
  const slug = canonicalAssetSlug(trimmed);
  if (slug) upsert(ownersBySlug, slug);
}

/**
 * Builds single-level character-focused folders merging each hero's portraits, skills,
 * actions, talents, elements, and minions into one collapsible folder.
 * Order: Hero folders (A–Z, portraits first) → Shared → Universes → General / Unassigned.
 */
export function buildHeroFolderAssetGallery(
  db: GameDatabase,
  localAssets: AssetGalleryGroups,
  cloudAssets?: AssetGalleryGroups
): GalleryFolderSection[] {
  const ownersByKey = new Map<string, Map<string, number>>();
  const ownersBySlug = new Map<string, Map<string, number>>();
  const heroMetaById = new Map<string, { name: string; icon?: string }>();

  for (const h of db.heroes ?? []) {
    heroMetaById.set(h.id, { name: h.name, icon: h.icon });
    // Role rank 0: Character portraits & progression skins
    recordHeroAssetRole(ownersByKey, ownersBySlug, h.icon, h.id, 0);
    for (const node of h.progression ?? []) {
      if (node.icon) recordHeroAssetRole(ownersByKey, ownersBySlug, node.icon, h.id, 0);
    }

    const visited = new Set<string>();
    const queue: EntityRef[] = [];
    const enqueue = (collection: EntityCollection, id: string | undefined) => {
      if (!id || collection === 'heroes' || collection === 'universes') return;
      const k = `${collection}:${id}`;
      if (visited.has(k)) return;
      visited.add(k);
      queue.push({ collection, id });
    };

    enqueue('traits', h.traitId);
    enqueue('skills', h.qSkillId);
    enqueue('skills', h.wSkillId);
    enqueue('skills', h.eSkillId);
    enqueue('skills', h.rSkillId);
    for (const itemId of h.defaultItemIds ?? []) enqueue('items', itemId);
    for (const talId of h.talentIds ?? []) enqueue('talents', talId);
    for (const node of h.progression ?? []) {
      for (const talId of node.talentIds ?? []) enqueue('talents', talId);
    }
    for (const tal of db.talents ?? []) {
      if (!isTalentUniversal(tal) && isTalentBoundToHero(tal, h)) {
        enqueue('talents', tal.id);
      }
    }

    while (queue.length > 0) {
      const ref = queue.shift()!;
      const entity = resolveEntityForTraversal(db, ref);
      if (!entity) continue;

      if (ref.collection === 'skills') {
        const s = entity as GameDatabase['skills'][number];
        recordHeroAssetRole(ownersByKey, ownersBySlug, s.icon, h.id, 1);
        for (const act of s.actions ?? []) {
          recordHeroAssetRole(ownersByKey, ownersBySlug, act.icon, h.id, 1);
        }
        for (const opt of s.decisionConfig?.options ?? []) {
          recordHeroAssetRole(ownersByKey, ownersBySlug, opt.icon, h.id, 1);
        }
      } else if (ref.collection === 'traits') {
        const t = entity as GameDatabase['traits'][number];
        recordHeroAssetRole(ownersByKey, ownersBySlug, t.icon, h.id, 1);
        for (const act of t.actions ?? []) {
          recordHeroAssetRole(ownersByKey, ownersBySlug, act.icon, h.id, 1);
        }
      } else if (ref.collection === 'talents') {
        const tal = entity as TalentDef;
        recordHeroAssetRole(ownersByKey, ownersBySlug, tal.icon, h.id, 1);
        for (const p of tal.patches ?? []) {
          if (p.kind === 'addAction' && p.action?.icon) {
            recordHeroAssetRole(ownersByKey, ownersBySlug, p.action.icon, h.id, 1);
          }
        }
      } else if (
        ref.collection === 'buffs' ||
        ref.collection === 'barriers' ||
        ref.collection === 'items' ||
        ref.collection === 'fields'
      ) {
        recordHeroAssetRole(ownersByKey, ownersBySlug, entity.icon, h.id, 2);
      } else if (ref.collection === 'minions') {
        const m = entity as GameDatabase['minions'][number];
        recordHeroAssetRole(ownersByKey, ownersBySlug, m.icon, h.id, 2);
        if (m.action?.icon) {
          recordHeroAssetRole(ownersByKey, ownersBySlug, m.action.icon, h.id, 1);
        }
        for (const buffId of getMinionInnateBuffIds(m)) {
          enqueue('buffs', buffId);
        }
      }

      const outbound = collectEntityReferences(entity, ref.collection, db);
      for (const nextRef of outbound) {
        enqueue(nextRef.collection, nextRef.id);
      }
    }
  }

  const baseSections = buildDynamicAssetGallery(db, localAssets, cloudAssets);
  const folderOverrides = db.assetFolders ?? {};
  const universeItems: GalleryAssetItem[] = [];
  const pooledByKey = new Map<string, { item: GalleryAssetItem; originTitle: string }>();

  for (const section of baseSections) {
    for (const item of section.items) {
      const k = normalizeAssetKey(item.path);
      if (!pooledByKey.has(k)) {
        pooledByKey.set(k, { item, originTitle: section.title });
      }
    }
  }

  const perHero = new Map<string, Array<{ item: GalleryAssetItem; rank: number }>>();
  const shared: GalleryAssetItem[] = [];
  const unassigned: GalleryAssetItem[] = [];

  for (const { item, originTitle } of pooledByKey.values()) {
    const itemKey = normalizeAssetKey(item.path);
    const override = folderOverrides[itemKey];

    // Manual folder override takes highest priority
    if (override) {
      if (override.startsWith('hero:')) {
        const targetHeroId = override.slice('hero:'.length);
        if (heroMetaById.has(targetHeroId)) {
          let bucket = perHero.get(targetHeroId);
          if (!bucket) {
            bucket = [];
            perHero.set(targetHeroId, bucket);
          }
          bucket.push({ item, rank: originTitle === 'Characters' ? 0 : 1 });
          continue;
        }
      } else if (override === 'shared') {
        shared.push(item);
        continue;
      } else if (override === 'universes') {
        universeItems.push(item);
        continue;
      } else if (override === 'unassigned') {
        unassigned.push(item);
        continue;
      }
    }

    if (originTitle === 'Universes & Misc') {
      universeItems.push(item);
      continue;
    }

    let heroRanks = ownersByKey.get(itemKey);
    if (!heroRanks || heroRanks.size === 0) {
      const slug = canonicalAssetSlug(item.path);
      heroRanks = slug ? ownersBySlug.get(slug) : undefined;
    }

    if (!heroRanks || heroRanks.size === 0) {
      unassigned.push(item);
    } else if (heroRanks.size === 1) {
      const [heroId, rank] = Array.from(heroRanks.entries())[0];
      let bucket = perHero.get(heroId);
      if (!bucket) {
        bucket = [];
        perHero.set(heroId, bucket);
      }
      bucket.push({ item, rank });
    } else {
      shared.push(item);
    }
  }

  const folders: GalleryFolderSection[] = Array.from(perHero.entries())
    .map(([heroId, entries]) => {
      const meta = heroMetaById.get(heroId);
      entries.sort((a, b) => a.rank - b.rank || a.item.label.localeCompare(b.item.label));
      return {
        key: `hero:${heroId}`,
        kind: 'hero' as const,
        title: meta?.name ?? heroId,
        heroId,
        icon: meta?.icon,
        items: entries.map((e) => e.item),
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));

  if (shared.length > 0) {
    folders.push({
      key: 'shared',
      kind: 'shared',
      title: 'Shared (Multiple Heroes)',
      items: shared.sort((a, b) => a.label.localeCompare(b.label)),
    });
  }
  if (universeItems.length > 0) {
    folders.push({
      key: 'universes',
      kind: 'universes',
      title: 'Universes',
      items: universeItems,
    });
  }
  if (unassigned.length > 0) {
    folders.push({
      key: 'unassigned',
      kind: 'unassigned',
      title: 'General / Unassigned',
      items: unassigned.sort((a, b) => a.label.localeCompare(b.label)),
    });
  }

  return folders;
}

/**
 * Resolves stored relative asset paths (e.g. "./assets/images/characters/Abathur.jpg")
 * against Vite's configured BASE_URL and safely URI-encodes spaces, apostrophes, and parentheses.
 * Strips any `#...` URL fragment used for non-destructive icon transforms.
 */
export function resolveAssetUrl(path?: string, baseOverride?: string): string {
  const raw = stripAssetFragment(path ?? '');
  if (!raw) {
    return resolveAssetUrl(FALLBACK_ASSET, baseOverride);
  }

  if (
    raw.startsWith('data:') ||
    raw.startsWith('http://') ||
    raw.startsWith('https://') ||
    raw.startsWith('blob:')
  ) {
    return raw;
  }

  let normalized = raw.replace(/\\/g, '/');
  normalized = normalized.replace(/^\.?\//, '');
  if (normalized.startsWith('public/')) {
    normalized = normalized.slice('public/'.length);
  }

  const encodedPath = normalized
    .split('/')
    .filter(Boolean)
    .map((segment) => {
      try {
        return encodeURIComponent(decodeURIComponent(segment));
      } catch {
        return encodeURIComponent(segment);
      }
    })
    .join('/');

  const rawBase = baseOverride ?? (import.meta.env?.BASE_URL || './');
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  return `${base}${encodedPath}`;
}
