import type { CSSProperties } from 'react';
import { stripAssetFragment } from './assets';

export interface IconTransform {
  zoom: number;
  x: number;
  y: number;
  rotate: number;
  flipH: boolean;
  flipV: boolean;
  invert: boolean;
  hue: number;
  grayscale: number;
  brightness: number;
  contrast: number;
  saturate: number;
}

export const DEFAULT_ICON_TRANSFORM: Readonly<IconTransform> = {
  zoom: 1,
  x: 0,
  y: 0,
  rotate: 0,
  flipH: false,
  flipV: false,
  invert: false,
  hue: 0,
  grayscale: 0,
  brightness: 100,
  contrast: 100,
  saturate: 100,
};

function clamp(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function roundTo(value: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function normalizeIconTransform(input: Partial<IconTransform>): IconTransform {
  const rawHue = Number(input.hue ?? DEFAULT_ICON_TRANSFORM.hue);
  const hue = Number.isFinite(rawHue) ? ((Math.round(rawHue) % 360) + 360) % 360 : 0;
  return {
    zoom: roundTo(clamp(Number(input.zoom ?? DEFAULT_ICON_TRANSFORM.zoom), 0.5, 4, 1), 2),
    x: roundTo(clamp(Number(input.x ?? DEFAULT_ICON_TRANSFORM.x), -200, 200, 0), 1),
    y: roundTo(clamp(Number(input.y ?? DEFAULT_ICON_TRANSFORM.y), -200, 200, 0), 1),
    rotate: Math.round(clamp(Number(input.rotate ?? DEFAULT_ICON_TRANSFORM.rotate), -180, 180, 0)),
    flipH: Boolean(input.flipH),
    flipV: Boolean(input.flipV),
    invert: Boolean(input.invert),
    hue,
    grayscale: Math.round(clamp(Number(input.grayscale ?? DEFAULT_ICON_TRANSFORM.grayscale), 0, 100, 0)),
    brightness: Math.round(clamp(Number(input.brightness ?? DEFAULT_ICON_TRANSFORM.brightness), 50, 200, 100)),
    contrast: Math.round(clamp(Number(input.contrast ?? DEFAULT_ICON_TRANSFORM.contrast), 50, 200, 100)),
    saturate: Math.round(clamp(Number(input.saturate ?? DEFAULT_ICON_TRANSFORM.saturate), 0, 250, 100)),
  };
}

export function hasIconTransform(t: IconTransform): boolean {
  const EPS = 0.001;
  return (
    Math.abs(t.zoom - DEFAULT_ICON_TRANSFORM.zoom) > EPS ||
    Math.abs(t.x - DEFAULT_ICON_TRANSFORM.x) > EPS ||
    Math.abs(t.y - DEFAULT_ICON_TRANSFORM.y) > EPS ||
    Math.abs(t.rotate - DEFAULT_ICON_TRANSFORM.rotate) > EPS ||
    t.flipH !== DEFAULT_ICON_TRANSFORM.flipH ||
    t.flipV !== DEFAULT_ICON_TRANSFORM.flipV ||
    t.invert !== DEFAULT_ICON_TRANSFORM.invert ||
    Math.abs(t.hue - DEFAULT_ICON_TRANSFORM.hue) > EPS ||
    Math.abs(t.grayscale - DEFAULT_ICON_TRANSFORM.grayscale) > EPS ||
    Math.abs(t.brightness - DEFAULT_ICON_TRANSFORM.brightness) > EPS ||
    Math.abs(t.contrast - DEFAULT_ICON_TRANSFORM.contrast) > EPS ||
    Math.abs(t.saturate - DEFAULT_ICON_TRANSFORM.saturate) > EPS
  );
}

/**
 * Parses a `#fx=z:1.4,x:10,y:-5,r:45,fh:1,inv:1,hue:180` URL hash fragment into an `IconTransform`.
 * Safely ignores unrelated or malformed fragments.
 */
export function parseIconTransform(rawUrl?: string): IconTransform {
  const base: IconTransform = { ...DEFAULT_ICON_TRANSFORM };
  if (!rawUrl) return base;
  const hashIdx = rawUrl.indexOf('#');
  if (hashIdx < 0) return base;
  const fragment = rawUrl.slice(hashIdx + 1).trim();
  if (!fragment.startsWith('fx=')) return base;

  const spec = fragment.slice(3);
  if (!spec) return base;

  const partial: Partial<IconTransform> = {};
  for (const part of spec.split(',')) {
    const colonIdx = part.indexOf(':');
    if (colonIdx <= 0) continue;
    const key = part.slice(0, colonIdx).trim();
    const rawVal = part.slice(colonIdx + 1).trim();
    if (!rawVal) continue;
    const num = Number(rawVal);

    switch (key) {
      case 'z':
        if (Number.isFinite(num)) partial.zoom = num;
        break;
      case 'x':
        if (Number.isFinite(num)) partial.x = num;
        break;
      case 'y':
        if (Number.isFinite(num)) partial.y = num;
        break;
      case 'r':
        if (Number.isFinite(num)) partial.rotate = num;
        break;
      case 'fh':
        partial.flipH = rawVal === '1' || rawVal === 'true';
        break;
      case 'fv':
        partial.flipV = rawVal === '1' || rawVal === 'true';
        break;
      case 'inv':
        partial.invert = rawVal === '1' || rawVal === 'true';
        break;
      case 'hue':
        if (Number.isFinite(num)) partial.hue = num;
        break;
      case 'gray':
        if (Number.isFinite(num)) partial.grayscale = num;
        break;
      case 'br':
        if (Number.isFinite(num)) partial.brightness = num;
        break;
      case 'ct':
        if (Number.isFinite(num)) partial.contrast = num;
        break;
      case 'sat':
        if (Number.isFinite(num)) partial.saturate = num;
        break;
      default:
        break;
    }
  }

  return normalizeIconTransform(partial);
}

/**
 * Serializes non-default transform parameters into a compact `#fx=...` hash fragment.
 * Returns the clean base URL (without any `#...`) when transform is default.
 */
export function applyIconTransformToUrl(rawUrl: string, transform: IconTransform): string {
  const cleanBase = stripAssetFragment(rawUrl);
  if (!cleanBase) return '';

  const t = normalizeIconTransform(transform);
  if (!hasIconTransform(t)) return cleanBase;

  const parts: string[] = [];
  if (Math.abs(t.zoom - 1) > 0.001) parts.push(`z:${t.zoom}`);
  if (Math.abs(t.x) > 0.001) parts.push(`x:${t.x}`);
  if (Math.abs(t.y) > 0.001) parts.push(`y:${t.y}`);
  if (Math.abs(t.rotate) > 0.001) parts.push(`r:${t.rotate}`);
  if (t.flipH) parts.push('fh:1');
  if (t.flipV) parts.push('fv:1');
  if (t.invert) parts.push('inv:1');
  if (Math.abs(t.hue) > 0.001) parts.push(`hue:${t.hue}`);
  if (Math.abs(t.grayscale) > 0.001) parts.push(`gray:${t.grayscale}`);
  if (Math.abs(t.brightness - 100) > 0.001) parts.push(`br:${t.brightness}`);
  if (Math.abs(t.contrast - 100) > 0.001) parts.push(`ct:${t.contrast}`);
  if (Math.abs(t.saturate - 100) > 0.001) parts.push(`sat:${t.saturate}`);

  return parts.length > 0 ? `${cleanBase}#fx=${parts.join(',')}` : cleanBase;
}

/**
 * Converts an `IconTransform` into inline CSS properties.
 * Geometry transforms (zoom/pan/rotate/flip) use native layout sizing (`position: absolute` +
 * percentage `width`/`height` + `maxWidth: none`) instead of GPU `scale(zoom)` so browsers
 * rasterize directly from the full source image resolution rather than upscaling a thumbnail.
 * Filter-only edits omit `position: absolute`. Returns `{}` for identity transforms.
 */
export function getIconTransformStyle(transform: IconTransform): CSSProperties {
  const t = normalizeIconTransform(transform);
  if (!hasIconTransform(t)) return {};

  const hasGeometry =
    Math.abs(t.zoom - 1) > 0.001 ||
    Math.abs(t.x) > 0.001 ||
    Math.abs(t.y) > 0.001 ||
    Math.abs(t.rotate) > 0.001 ||
    t.flipH ||
    t.flipV;

  const filters: string[] = [];
  if (t.invert) filters.push('invert(1)');
  if (Math.abs(t.hue) > 0.001) filters.push(`hue-rotate(${t.hue}deg)`);
  if (Math.abs(t.grayscale) > 0.001) filters.push(`grayscale(${t.grayscale}%)`);
  if (Math.abs(t.brightness - 100) > 0.001) filters.push(`brightness(${t.brightness}%)`);
  if (Math.abs(t.contrast - 100) > 0.001) filters.push(`contrast(${t.contrast}%)`);
  if (Math.abs(t.saturate - 100) > 0.001) filters.push(`saturate(${t.saturate}%)`);

  const out: CSSProperties = {};
  if (hasGeometry) {
    const transforms: string[] = ['translate(-50%, -50%)'];
    if (Math.abs(t.rotate) > 0.001) {
      transforms.push(`rotate(${t.rotate}deg)`);
    }
    if (t.flipH || t.flipV) {
      transforms.push(`scale(${t.flipH ? -1 : 1}, ${t.flipV ? -1 : 1})`);
    }
    const sizePct = `${roundTo(t.zoom * 100, 2)}%`;
    out.position = 'absolute';
    out.left = Math.abs(t.x) > 0.001 ? `calc(50% + ${t.x}%)` : '50%';
    out.top = Math.abs(t.y) > 0.001 ? `calc(50% + ${t.y}%)` : '50%';
    out.width = sizePct;
    out.height = sizePct;
    out.maxWidth = 'none';
    out.maxHeight = 'none';
    out.transform = transforms.join(' ');
    out.transformOrigin = 'center center';
  }
  if (filters.length > 0) {
    out.filter = filters.join(' ');
  }
  return out;
}

export function describeIconTransform(transform: IconTransform): string {
  const t = normalizeIconTransform(transform);
  if (!hasIconTransform(t)) return 'Original (no transform)';

  const tokens: string[] = [];
  if (Math.abs(t.zoom - 1) > 0.001) tokens.push(`${Math.round(t.zoom * 100)}% zoom`);
  if (Math.abs(t.x) > 0.001 || Math.abs(t.y) > 0.001) tokens.push(`pan ${t.x}%, ${t.y}%`);
  if (Math.abs(t.rotate) > 0.001) tokens.push(`${t.rotate}°`);
  if (t.flipH && t.flipV) tokens.push('flip H+V');
  else if (t.flipH) tokens.push('flip H');
  else if (t.flipV) tokens.push('flip V');
  if (t.invert) tokens.push('inverted');
  if (Math.abs(t.hue) > 0.001) tokens.push(`hue ${t.hue}°`);
  if (Math.abs(t.grayscale) > 0.001) tokens.push(`gray ${t.grayscale}%`);
  if (Math.abs(t.brightness - 100) > 0.001) tokens.push(`br ${t.brightness}%`);
  if (Math.abs(t.contrast - 100) > 0.001) tokens.push(`ct ${t.contrast}%`);
  if (Math.abs(t.saturate - 100) > 0.001) tokens.push(`sat ${t.saturate}%`);

  return tokens.join(' · ');
}
