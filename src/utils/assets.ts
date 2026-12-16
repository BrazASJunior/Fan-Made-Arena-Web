const FALLBACK_ASSET = 'assets/images/Empty.png';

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
