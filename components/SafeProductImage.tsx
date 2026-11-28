'use client';

import { useState } from 'react';
import Image, { type StaticImageData } from 'next/image';
import { Package } from 'lucide-react';

interface SafeProductImageProps {
  src: StaticImageData | string;
  alt: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
}

export default function SafeProductImage({
  src,
  alt,
  className = 'object-cover',
  sizes = '(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw',
  priority = false,
}: SafeProductImageProps) {
  const [hasError, setHasError] = useState(false);

  if (hasError) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#EEF0F3] text-[#475467] p-6 text-center">
        <Package className="w-8 h-8 mb-2 stroke-[1.5] text-[#667085]" />
        <span className="text-xs font-medium text-[#344054] max-w-[180px] truncate">{alt}</span>
      </div>
    );
  }

  if (typeof src === 'string' && src.startsWith('data:')) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={src}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        className={`absolute inset-0 w-full h-full ${className}`}
      />
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      fill
      quality={75}
      sizes={sizes}
      priority={priority}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
}
