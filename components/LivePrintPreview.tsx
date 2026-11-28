'use client';

import type { StaticImageData } from 'next/image';
import SafeProductImage from './SafeProductImage';
import type { CustomizationConfig, PrintSurface } from '@/lib/catalog';
import { FONT_STYLE_OPTIONS, PRINT_COLOR_OPTIONS } from '@/lib/catalog';

interface LivePrintPreviewProps {
  image: StaticImageData | string;
  productName: string;
  surface?: PrintSurface;
  config: CustomizationConfig;
  compact?: boolean;
}

const SURFACE_OVERLAY_POSITION: Record<PrintSurface, string> = {
  shirt: 'top-[36%] left-[21%] w-[32%] h-[32%]',
  tote: 'top-[48%] left-[63%] w-[26%] h-[28%]',
  notebook: 'top-[30%] left-[33%] w-[36%] h-[26%] -rotate-6',
  mug: 'top-[47%] left-[37%] w-[24%] h-[24%]',
  pen: 'top-[42%] left-[24%] w-[40%] h-[16%] -rotate-2',
  cards: 'top-[28%] left-[44%] w-[36%] h-[28%] -rotate-6',
  giftbox: 'top-[38%] left-[30%] w-[36%] h-[26%]',
};

export default function LivePrintPreview({
  image,
  productName,
  surface = 'shirt',
  config,
  compact = false,
}: LivePrintPreviewProps) {
  const fontObj = FONT_STYLE_OPTIONS.find((f) => f.id === config.fontStyle) ?? FONT_STYLE_OPTIONS[0];
  const colorObj = PRINT_COLOR_OPTIONS.find((c) => c.id === config.inkColor) ?? PRINT_COLOR_OPTIONS[0];
  const isChalk = colorObj.id === 'chalk';
  const positionClass = SURFACE_OVERLAY_POSITION[surface] || SURFACE_OVERLAY_POSITION.shirt;

  const hasContent = Boolean(config.customText.trim() || config.subText?.trim() || config.uploadedArtwork);

  return (
    <div className="relative w-full aspect-[4/3] bg-[#EEF0F3] overflow-hidden rounded-xl border border-[#E2E6EC]">
      <SafeProductImage
        src={image}
        alt={`${productName} custom print preview`}
        className="object-cover"
        sizes="(max-width: 1024px) 100vw, 50vw"
      />

      {/* Subtle framing scrim when previewing customization */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#101828]/45 via-transparent to-transparent pointer-events-none" />

      {/* Live Print Area */}
      {hasContent && (
        <div
          className={`absolute ${positionClass} flex flex-col items-center justify-center text-center px-2.5 py-2 rounded-md transition-all duration-200 pointer-events-none ${
            isChalk
              ? 'bg-[#101828]/72 backdrop-blur-[2px] border border-white/25'
              : 'bg-white/82 backdrop-blur-[2px] border border-[#101828]/15 shadow-sm'
          }`}
        >
          {config.uploadedArtwork && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={config.uploadedArtwork}
              alt="Uploaded custom artwork"
              referrerPolicy="no-referrer"
              className={`${compact ? 'max-h-9' : 'max-h-14'} max-w-full object-contain mb-1 rounded-xs`}
            />
          )}
          {config.customText.trim() && (
            <p
              style={{ color: colorObj.hex }}
              className={`${fontObj.previewClass} ${
                compact ? 'text-[11px] leading-tight' : 'text-xs sm:text-sm leading-snug'
              } break-words max-w-full`}
            >
              {config.customText}
            </p>
          )}
          {config.subText?.trim() && (
            <p
              style={{ color: colorObj.hex }}
              className="mt-0.5 text-[10px] opacity-85 font-sans leading-tight line-clamp-2 max-w-full"
            >
              {config.subText}
            </p>
          )}
        </div>
      )}

      {/* Clean unboxed bottom caption */}
      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-[11px] text-white/95 pointer-events-none">
        <span className="font-medium truncate">
          Live Print Preview · {config.placement}
        </span>
        <span className="font-mono text-[10px] opacity-90 shrink-0 ml-2">
          {colorObj.label}
        </span>
      </div>
    </div>
  );
}
