'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  Tag,
  Zap,
  Sparkles,
  Clock,
} from 'lucide-react';
import {
  STORE_THEMES,
  type Department,
  type PromoBanner,
  type StoreHoarding,
} from '@/lib/catalog';

function formatCountdownSeconds(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Lightweight ticking countdown badge anchored to the configured duration window.
 */
function LiveCountdownClock({
  hours,
  inverted = false,
}: {
  hours: number;
  inverted?: boolean;
}) {
  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    Math.max(60, Math.round(hours * 3600) - 43)
  );

  useEffect(() => {
    if (hours <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 1 ? prev - 1 : Math.max(60, Math.round(hours * 3600))));
    }, 1000);
    return () => clearInterval(timer);
  }, [hours]);

  if (hours <= 0) return null;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border-2 border-[#111827] font-mono text-[11px] font-extrabold tabular-nums whitespace-nowrap shrink-0 ${
        inverted ? 'bg-[#111827] text-[#D9F238]' : 'bg-[#D9F238] text-[#111827]'
      }`}
    >
      <Clock className="w-3.5 h-3.5 shrink-0" />
      <span>Ends in {formatCountdownSeconds(secondsLeft)}</span>
    </span>
  );
}

/**
 * Flipkart/Amazon-style live horizontal scrolling announcement & sale ticker.
 * Pauses smoothly on hover and respects prefers-reduced-motion.
 */
export function LiveSaleTicker({
  items,
  variant = 'dark',
}: {
  items: string[];
  variant?: 'dark' | 'lime' | 'teal';
}) {
  const safeItems =
    items.length > 0
      ? items
      : ['TRUE COLORS GWALIOR · BULK DEALS & EXPRESS DISPATCH LIVE'];
  const doubled = [...safeItems, ...safeItems];

  const barStyle =
    variant === 'lime'
      ? 'bg-[#D9F238] text-[#111827] border-y-2 border-[#111827]'
      : variant === 'teal'
        ? 'bg-[#0F766E] text-[#F7F5EE] border-y-2 border-[#111827]'
        : 'bg-[#0F172A] text-[#D9F238] border-b-2 border-[#111827]';

  return (
    <div
      className={`w-full overflow-hidden py-2.5 select-none ${barStyle}`}
      aria-label="Live True Colors offers ticker"
    >
      <div className="tc-marquee-track items-center">
        {doubled.map((item, idx) => (
          <div
            key={`${idx}-${item.slice(0, 18)}`}
            className="inline-flex items-center gap-3 px-6 text-[11px] sm:text-xs font-mono font-bold uppercase tracking-[0.12em] whitespace-nowrap"
          >
            <Zap className="w-3.5 h-3.5 shrink-0 fill-current" />
            <span>{item}</span>
            <span className="opacity-45 ml-3" aria-hidden="true">
              {'///'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Auto-rotating Amazon/Flipkart-inspired live offer banner carousel on the Landing Page.
 */
export function SaleBannerCarousel({ banners }: { banners: PromoBanner[] }) {
  const activeBanners = banners.filter((b) => b.active);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const safeLength = activeBanners.length;
  const activeIdx = safeLength > 0 ? index % safeLength : 0;

  useEffect(() => {
    if (safeLength <= 1 || paused) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % safeLength);
    }, 3500);
    return () => clearInterval(timer);
  }, [safeLength, paused]);

  if (safeLength === 0) return null;
  const current = activeBanners[activeIdx];
  const targetRoute = STORE_THEMES[current.targetStore]?.route ?? '/stationery';

  return (
    <section
      aria-label="Featured live sale offers"
      className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-4"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div
        className="relative rounded-2xl border-2 border-[#111827] shadow-[6px_6px_0px_#111827] overflow-hidden text-[#F7F5EE] transition-colors duration-200"
        style={{ backgroundColor: current.accentBg || '#172554' }}
      >
        <div
          key={current.id}
          className="tc-banner-blink px-4 sm:px-8 lg:px-10 py-6 sm:py-8 lg:py-9 flex flex-col lg:flex-row lg:items-center justify-between gap-5 sm:gap-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5 max-w-3xl min-w-0">
            {current.imageDataUrl && (
              <div className="w-full sm:w-44 h-36 sm:h-32 rounded-xl border-2 border-[#111827] overflow-hidden bg-white shrink-0 shadow-[4px_4px_0px_#111827]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={current.imageDataUrl}
                  alt={current.headline}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#D9F238] text-[#111827] border-2 border-[#111827] rounded-md text-[11px] font-mono font-extrabold uppercase tracking-wider">
                <Tag className="w-3 h-3 shrink-0" />
                <span>{current.badgeText}</span>
              </div>
              <h2 className="mt-3 font-display text-xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight leading-[1.1] [text-wrap:balance]">
                {current.headline}
              </h2>
              <p className="mt-2 text-sm sm:text-base text-[#E2E8F0] leading-relaxed max-w-[54ch]">
                {current.subtext}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between sm:justify-start gap-3 shrink-0">
            <Link
              href={targetRoute}
              className="tactile-btn-lime inline-flex items-center justify-center gap-2 min-h-[44px] px-5 sm:px-6 py-2.5 sm:py-3 text-xs sm:text-sm font-extrabold uppercase tracking-wider bg-[#D9F238] text-[#111827] hover:bg-white rounded-full whitespace-nowrap"
            >
              <span>{current.ctaLabel}</span>
              <ArrowUpRight className="w-4 h-4 stroke-[2.5] shrink-0" />
            </Link>

            {safeLength > 1 && (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIndex((prev) => (prev - 1 + safeLength) % safeLength)}
                  aria-label="Previous offer banner"
                  className="w-10 h-10 rounded-full bg-white/15 hover:bg-[#D9F238] hover:text-[#111827] border-2 border-white/30 hover:border-[#111827] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIndex((prev) => (prev + 1) % safeLength)}
                  aria-label="Next offer banner"
                  className="w-10 h-10 rounded-full bg-white/15 hover:bg-[#D9F238] hover:text-[#111827] border-2 border-white/30 hover:border-[#111827] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Slide Indicator Dots with 3.5s Active Progress */}
        {safeLength > 1 && (
          <div className="px-4 sm:px-8 lg:px-10 pb-4 flex items-center gap-2">
            {activeBanners.map((b, i) => {
              const isActive = i === activeIdx;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setIndex(i)}
                  aria-label={`View offer ${i + 1}: ${b.headline}`}
                  className={`relative h-2 rounded-full overflow-hidden transition-all cursor-pointer ${
                    isActive ? 'w-10 bg-white/30' : 'w-2.5 bg-white/35 hover:bg-white/60'
                  }`}
                >
                  {isActive && (
                    <span
                      key={`${b.id}-${paused ? 'paused' : 'live'}`}
                      className={`absolute inset-0 rounded-full bg-[#D9F238] ${
                        paused ? '' : 'tc-banner-progress'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * Big rotating marketing hoarding displayed inside Stationery, Print Studio, and Gifts stores.
 * Controlled live from the private /shopkeeper portal.
 */
export function StoreBigHoardingCarousel({
  hoardings,
  onAction,
}: {
  hoardings: StoreHoarding[];
  onAction: (hoarding: StoreHoarding) => void;
}) {
  const activeList = hoardings.filter((h) => h.active && h.placement === 'big-banner');
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const count = activeList.length;
  const activeIdx = count > 0 ? index % count : 0;

  useEffect(() => {
    if (count <= 1 || paused) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % count);
    }, 5500);
    return () => clearInterval(timer);
  }, [count, paused]);

  if (count === 0) return null;
  const current = activeList[activeIdx];

  return (
    <section
      aria-label="Store live promotional hoarding"
      className="max-w-[1360px] mx-auto w-full px-4 sm:px-6 lg:px-8 pt-6"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div
        className="rounded-2xl border-2 border-[#111827] shadow-[5px_5px_0px_#111827] text-[#F7F5EE] overflow-hidden transition-colors duration-300"
        style={{ backgroundColor: current.accentBg || '#172554' }}
      >
        <div className="px-4 sm:px-8 py-5 sm:py-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-5">
          <div key={current.id} className="max-w-2xl min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#D9F238]">
                {current.eyebrow}
              </span>
              {current.countdownHours > 0 && (
                <LiveCountdownClock key={current.id} hours={current.countdownHours} />
              )}
            </div>
            <h2 className="mt-2 font-display text-xl sm:text-3xl font-extrabold tracking-tight leading-tight [text-wrap:balance]">
              {current.headline}
            </h2>
            <p className="mt-1.5 text-sm text-[#E2E8F0] leading-relaxed max-w-[58ch]">
              {current.subtext}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onAction(current)}
              className="tactile-btn-lime inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider bg-[#D9F238] text-[#111827] hover:bg-white rounded-full whitespace-nowrap cursor-pointer"
            >
              <span>{current.ctaLabel}</span>
              <ArrowUpRight className="w-4 h-4 stroke-[2.5]" />
            </button>

            {count > 1 && (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIndex((prev) => (prev - 1 + count) % count)}
                  aria-label="Previous store hoarding"
                  className="w-10 h-10 rounded-full bg-white/15 hover:bg-[#D9F238] hover:text-[#111827] border-2 border-white/30 hover:border-[#111827] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIndex((prev) => (prev + 1) % count)}
                  aria-label="Next store hoarding"
                  className="w-10 h-10 rounded-full bg-white/15 hover:bg-[#D9F238] hover:text-[#111827] border-2 border-white/30 hover:border-[#111827] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {count > 1 && (
          <div className="px-5 sm:px-8 pb-3.5 flex items-center gap-2">
            {activeList.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setIndex(idx)}
                aria-label={`Show hoarding ${idx + 1}: ${item.headline}`}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === activeIdx ? 'w-7 bg-[#D9F238]' : 'w-2 bg-white/35 hover:bg-white/60'
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * Small full-width promotional hoarding placed inside the 3-column product catalog
 * right after every 3 products. Controlled live from /shopkeeper.
 */
export function StoreInlineHoardingBanner({
  hoarding,
  onAction,
}: {
  hoarding: StoreHoarding;
  onAction: (hoarding: StoreHoarding) => void;
}) {
  return (
    <div
      className="col-span-full rounded-2xl border-2 border-[#111827] shadow-[4px_4px_0px_#111827] overflow-hidden text-[#F7F5EE]"
      style={{ backgroundColor: hoarding.accentBg || '#172554' }}
    >
      <div className="px-5 sm:px-6 py-4 sm:py-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold uppercase tracking-wider text-[#D9F238]">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{hoarding.eyebrow}</span>
            </span>
            {hoarding.countdownHours > 0 && (
              <LiveCountdownClock hours={hoarding.countdownHours} />
            )}
          </div>
          <h3 className="mt-1.5 font-display text-lg sm:text-xl font-extrabold tracking-tight leading-snug">
            {hoarding.headline}
          </h3>
          <p className="mt-0.5 text-xs sm:text-sm text-[#E2E8F0] leading-relaxed">
            {hoarding.subtext}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onAction(hoarding)}
          className="tactile-btn-lime self-start md:self-center inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider bg-[#D9F238] text-[#111827] hover:bg-white rounded-full whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>{hoarding.ctaLabel}</span>
          <ArrowUpRight className="w-3.5 h-3.5 stroke-[2.5]" />
        </button>
      </div>
    </div>
  );
}

/**
 * Compact high-conversion offer strip placed between landing page sections.
 */
export function MidSectionPromoBar({
  eyebrow,
  title,
  ctaLabel,
  targetStore,
  tone = 'lilac',
}: {
  eyebrow: string;
  title: string;
  ctaLabel: string;
  targetStore: Department;
  tone?: 'lilac' | 'rose' | 'lime';
}) {
  const bg =
    tone === 'rose'
      ? 'bg-[#F5C6D6]'
      : tone === 'lime'
        ? 'bg-[#D9F238]'
        : 'bg-[#E5D4FF]';

  return (
    <div className={`${bg} border-y-2 border-[#111827]`}>
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-[#111827]">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-[#111827] text-[#D9F238] rounded text-[11px] font-mono font-bold uppercase tracking-wider">
            <Sparkles className="w-3 h-3" />
            {eyebrow}
          </span>
          <p className="text-sm sm:text-base font-extrabold tracking-tight">{title}</p>
        </div>

        <Link
          href={STORE_THEMES[targetStore].route}
          className="tactile-btn self-start sm:self-auto inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold uppercase tracking-wider bg-white text-[#111827] hover:bg-[#172554] hover:text-[#F7F5EE] rounded-full whitespace-nowrap shrink-0"
        >
          <span>{ctaLabel}</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}
