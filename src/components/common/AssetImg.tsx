import React, { useEffect, useState } from 'react';
import { resolveAssetUrl } from '../../utils/assets';
import {
  getIconTransformStyle,
  parseIconTransform,
  type IconTransform,
} from '../../utils/iconTransform';

export interface AssetImgProps
  extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string;
  transformOverride?: IconTransform;
  imgClassName?: string;
  fallbackSrc?: string;
}

/**
 * Drop-in clipped image component that transparently applies non-destructive `#fx=...`
 * URL fragment transforms (zoom, pan, rotate, flip, invert, hue, etc.) with zero extra
 * network requests or cloud storage usage.
 */
export function AssetImg({
  src,
  transformOverride,
  imgClassName,
  fallbackSrc = 'assets/images/Empty.png',
  className = '',
  style,
  alt = '',
  onError,
  ...rest
}: AssetImgProps) {
  const resolvedSrc = resolveAssetUrl(src);
  const resolvedFallback = resolveAssetUrl(fallbackSrc);
  const [imgSrc, setImgSrc] = useState(resolvedSrc);
  const [usedFallback, setUsedFallback] = useState(false);

  useEffect(() => {
    setImgSrc(resolvedSrc);
    setUsedFallback(false);
  }, [resolvedSrc]);

  const fx = transformOverride ?? parseIconTransform(src);
  const fxStyle = getIconTransformStyle(fx);

  const hasPosition = /\b(absolute|fixed|sticky)\b/.test(className);
  const hasDisplay = /\b(block|inline-block|flex|inline-flex|grid|hidden)\b/.test(className);
  const defaultDisplay = /\bh-full\b/.test(className) ? 'block' : 'inline-block align-middle';

  const wrapperClass = [
    'overflow-hidden',
    hasPosition ? '' : 'relative',
    hasDisplay ? '' : defaultDisplay,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const fitClass = /\bobject-contain\b/.test(className) ? 'object-contain' : 'object-cover';
  const posClass = /\bobject-top\b/.test(className)
    ? 'object-top'
    : /\bobject-bottom\b/.test(className)
    ? 'object-bottom'
    : '';

  const innerClass = ['block h-full w-full', fitClass, posClass, imgClassName]
    .filter(Boolean)
    .join(' ');

  const handleError: React.ReactEventHandler<HTMLImageElement> = (e) => {
    if (!usedFallback && imgSrc !== resolvedFallback) {
      setUsedFallback(true);
      setImgSrc(resolvedFallback);
    }
    onError?.(e);
  };

  return (
    <span className={wrapperClass}>
      <img
        src={imgSrc}
        alt={alt}
        className={innerClass}
        style={{ ...fxStyle, ...style }}
        onError={handleError}
        {...rest}
      />
    </span>
  );
}
