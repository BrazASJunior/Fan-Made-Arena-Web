import type { GameDatabase } from '../types/game';

const FALLBACK_ASSET = 'assets/images/Empty.png';

export interface GalleryAssetItem {
  label: string;
  path: string;
}

export interface AssetGalleryGroups {
  characters: GalleryAssetItem[];
  skills: GalleryAssetItem[];
  elements: GalleryAssetItem[];
  universes: GalleryAssetItem[];
}

function normalizeAssetKey(raw: string): string {
  const trimmed = raw.trim();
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

function isCustomOrUploadedIcon(raw: string): boolean {
  const t = raw.trim();
  return t.startsWith('data:') || t.startsWith('http://') || t.startsWith('https://');
}

function inferLabelFromPath(path: string, fallbackLabel: string): string {
  if (isCustomOrUploadedIcon(path)) return fallbackLabel;
  const parts = path.replace(/\\/g, '/').split('/');
  const last = parts[parts.length - 1] ?? fallbackLabel;
  return last.replace(/\.[^.]+$/, '') || fallbackLabel;
}

/**
 * Merges auto-scanned local folder images with every icon referenced in the live database
 * (including uploaded data-URLs and external URLs synced via Grist/Supabase).
 */
export function buildDynamicAssetGallery(
  db: GameDatabase,
  localAssets: AssetGalleryGroups,
  cloudAssets?: AssetGalleryGroups
): Array<{ title: string; items: GalleryAssetItem[] }> {
  const customMap = new Map<string, GalleryAssetItem>();
  const cloudUrls = new Set<string>();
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
    const trimmed = (rawPath ?? '').trim();
    if (!trimmed) return;
    const key = normalizeAssetKey(trimmed);
    if (cloudUrls.has(key)) return;
    if (isCustomOrUploadedIcon(trimmed)) {
      if (!customMap.has(key)) {
        customMap.set(key, { label: fallbackLabel, path: trimmed });
      }
      return;
    }
    if (groups[groupKey].has(key)) return;
    groups[groupKey].set(key, {
      label: inferLabelFromPath(trimmed, fallbackLabel),
      path: trimmed,
    });
  };

  // 1. Seed with live Supabase Storage cloud assets (so they live under their proper folder)
  if (cloudAssets) {
    for (const k of ['characters', 'skills', 'elements', 'universes'] as const) {
      for (const item of cloudAssets[k] ?? []) {
        const key = normalizeAssetKey(item.path);
        cloudUrls.add(key);
        if (!groups[k].has(key)) groups[k].set(key, item);
      }
    }
  }

  // 2. Seed with auto-scanned local folder images
  for (const k of ['characters', 'skills', 'elements', 'universes'] as const) {
    for (const item of localAssets[k] ?? []) {
      const key = normalizeAssetKey(item.path);
      if (!groups[k].has(key)) groups[k].set(key, item);
    }
  }

  // 3. Merge all icons actively used anywhere in the database
  for (const h of db.heroes ?? []) {
    addItem('characters', h.icon, h.name);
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
 * Resolves stored relative asset paths (e.g. "./assets/images/characters/Abathur.jpg")
 * against Vite's configured BASE_URL and safely URI-encodes spaces, apostrophes, and parentheses.
 */
export function resolveAssetUrl(path?: string, baseOverride?: string): string {
  const raw = (path ?? '').trim();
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
