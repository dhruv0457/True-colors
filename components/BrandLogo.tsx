'use client';

export const TRUE_COLORS_LOGO_SRC = '/assets/aistudio/image_5a10787e.png';

interface BrandLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'hero';
  ring?: boolean;
  priority?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'w-8 h-8',
  sm: 'w-10 h-10',
  md: 'w-12 h-12',
  lg: 'w-16 h-16',
  hero: 'w-24 h-24 sm:w-28 sm:h-28',
};

const SIZE_PX: Record<NonNullable<BrandLogoProps['size']>, number> = {
  xs: 32,
  sm: 40,
  md: 48,
  lg: 64,
  hero: 112,
};

/**
 * Official True Colors Shop circular emblem with chromatic prism ring accent.
 */
export default function BrandLogo({
  size = 'sm',
  ring = true,
  priority = false,
  className = '',
}: BrandLogoProps) {
  const dim = SIZE_CLASSES[size];
  const px = SIZE_PX[size];

  if (!ring) {
    return (
      <span
        className={`relative inline-flex shrink-0 items-center justify-center rounded-full bg-white overflow-hidden border-2 border-[#111827] ${dim} ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={TRUE_COLORS_LOGO_SRC}
          alt="True Colors Shop — Stationery, Gifts & More, Gwalior"
          width={px}
          height={px}
          referrerPolicy="no-referrer"
          decoding={priority ? 'sync' : 'async'}
          fetchPriority={priority ? 'high' : 'auto'}
          className="w-full h-full object-cover rounded-full"
        />
      </span>
    );
  }

  return (
    <span
      className={`tc-logo-halo group/logo relative inline-flex shrink-0 items-center justify-center rounded-full p-[2.5px] ${dim} ${className}`}
    >
      <span className="relative w-full h-full rounded-full bg-white overflow-hidden ring-1 ring-[#111827]/15 flex items-center justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={TRUE_COLORS_LOGO_SRC}
          alt="True Colors Shop — Stationery, Gifts & More, Gwalior"
          width={px}
          height={px}
          referrerPolicy="no-referrer"
          decoding={priority ? 'sync' : 'async'}
          fetchPriority={priority ? 'high' : 'auto'}
          className="w-full h-full object-cover rounded-full transition-transform duration-200 group-hover/logo:scale-105"
        />
      </span>
    </span>
  );
}
