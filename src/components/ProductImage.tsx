import React, { useState, useEffect } from 'react';
import { Coffee } from 'lucide-react';

interface ProductImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackIconSize?: number;
}

// In-memory cache of loaded image URLs to prevent re-flickering and layout shift across renders
const loadedImagesCache = new Set<string>();

export const ProductImage: React.FC<ProductImageProps> = ({
  src,
  alt,
  className = 'w-16 h-16 rounded-lg',
  fallbackIconSize = 24,
}) => {
  const isAlreadyCached = src ? loadedImagesCache.has(src) : false;
  const [loaded, setLoaded] = useState<boolean>(isAlreadyCached);
  const [hasError, setHasError] = useState<boolean>(false);

  useEffect(() => {
    if (!src) return;
    if (loadedImagesCache.has(src)) {
      setLoaded(true);
      return;
    }

    // Preload image in background
    const img = new Image();
    img.src = src;
    img.onload = () => {
      loadedImagesCache.add(src);
      setLoaded(true);
    };
    img.onerror = () => {
      setHasError(true);
    };
  }, [src]);

  if (!src || hasError) {
    return (
      <div
        className={`${className} flex items-center justify-center bg-gradient-to-br from-[#7d6254] to-[#4a382d] text-amber-100 shrink-0 shadow-inner`}
        title={alt}
      >
        <Coffee size={fallbackIconSize} className="opacity-90" />
      </div>
    );
  }

  return (
    <div className={`${className} relative overflow-hidden bg-stone-200 dark:bg-stone-700 shrink-0`}>
      {!loaded && (
        <div className="absolute inset-0 bg-gradient-to-r from-stone-200 via-stone-100 to-stone-200 dark:from-stone-700 dark:via-stone-600 dark:to-stone-700 animate-pulse" />
      )}
      <img
        src={src}
        alt={alt}
        decoding="async"
        loading="lazy"
        onLoad={() => {
          if (src) loadedImagesCache.add(src);
          setLoaded(true);
        }}
        onError={() => setHasError(true)}
        className={`w-full h-full object-cover transition-opacity duration-200 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
};
