'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Check,
  Gift,
  Sparkles,
  Tag,
  Zap,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import SafeProductImage from './SafeProductImage';
import {
  formatINR,
  getProductBadges,
  isProductAvailable,
  type HoardingCampaignType,
  type Product,
  type StoreHoarding,
} from '@/lib/catalog';

function formatCountdownSeconds(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function HoardingCountdown({ hours }: { hours: number }) {
  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    Math.max(60, Math.round(hours * 3600) - 37)
  );

  useEffect(() => {
    if (hours <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) =>
        prev > 1 ? prev - 1 : Math.max(60, Math.round(hours * 3600))
      );
    }, 1000);
    return () => clearInterval(timer);
  }, [hours]);

  if (hours <= 0) return null;

  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border-2 border-[#111827] bg-[#D9F238] text-[#111827] font-mono text-[11px] font-extrabold tabular-nums whitespace-nowrap shrink-0">
      <Clock className="w-3.5 h-3.5 shrink-0" />
      <span>Ends in {formatCountdownSeconds(secondsLeft)}</span>
    </span>
  );
}

function resolveCampaignMeta(hoarding: StoreHoarding): {
  type: HoardingCampaignType;
  label: string;
  Icon: typeof Zap;
  accentText: string;
} {
  const inferred: HoardingCampaignType =
    hoarding.campaignType ??
    (hoarding.filterTarget === 'new-arrival'
      ? 'new-arrival'
      : hoarding.filterTarget === 'bulk'
        ? 'bulk-offer'
        : hoarding.countdownHours > 0
          ? 'flash-sale'
          : 'festive-drop');

  switch (inferred) {
    case 'new-arrival':
      return {
        type: 'new-arrival',
        label: 'New Arrival Alert',
        Icon: Sparkles,
        accentText: '#F5C6D6',
      };
    case 'bulk-offer':
      return {
        type: 'bulk-offer',
        label: 'Bulk Gifting Offer',
        Icon: Tag,
        accentText: '#D9F238',
      };
    case 'festive-drop':
      return {
        type: 'festive-drop',
        label: 'Festive Spotlight',
        Icon: Gift,
        accentText: '#F5C6D6',
      };
    case 'flash-sale':
    default:
      return {
        type: 'flash-sale',
        label: 'Flash Sale Live',
        Icon: Zap,
        accentText: '#D9F238',
      };
  }
}

interface GiftStoreHoardingProps {
  hoardings: StoreHoarding[];
  products: Product[];
  onAction: (hoarding: StoreHoarding) => void;
  onOpenProduct: (product: Product) => void;
}

/**
 * Dynamic high-impact Gift Store Hoarding configured live from the Shopkeeper Portal.
 * Displays flash sales, new arrival alerts, countdown clocks, copyable promo codes,
 * and interactive matching gift previews.
 */
export default function GiftStoreHoarding({
  hoardings,
  products,
  onAction,
  onOpenProduct,
}: GiftStoreHoardingProps) {
  const activeHoardings = useMemo(
    () =>
      hoardings.filter(
        (h) => h.store === 'gifts' && h.active && h.placement === 'big-banner'
      ),
    [hoardings]
  );

  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const count = activeHoardings.length;
  const safeIdx = count > 0 ? activeIndex % count : 0;
  const current = count > 0 ? activeHoardings[safeIdx] : null;

  useEffect(() => {
    if (count <= 1 || paused) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % count);
    }, 6000);
    return () => clearInterval(timer);
  }, [count, paused]);

  // Select up to 2 matching Gift Store items to spotlight alongside the active hoarding
  const featuredMatches = useMemo(() => {
    if (!current || products.length === 0) return [];
    const available = products.filter((p) => isProductAvailable(p));
    const pool = available.length > 0 ? available : products;

    const targeted = pool.filter((p) => {
      const b = getProductBadges(p);
      if (current.filterTarget === 'gifts-ready') return p.giftType === 'ready';
      if (current.filterTarget === 'gifts-custom') return p.giftType === 'custom';
      if (current.filterTarget === 'new-arrival') return Boolean(b.newArrival);
      if (current.filterTarget === 'best-seller') return Boolean(b.bestSeller);
      if (current.filterTarget === 'recommended') return Boolean(b.recommended);
      return true;
    });

    const source = targeted.length >= 2 ? targeted : [...targeted, ...pool];
    const unique: Product[] = [];
    const seen = new Set<string>();
    for (const item of source) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        unique.push(item);
      }
      if (unique.length >= 2) break;
    }
    return unique;
  }, [current, products]);

  if (!current) return null;

  const campaign = resolveCampaignMeta(current);
  const CampaignIcon = campaign.Icon;

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // Clipboard API fallback ignored cleanly
    }
    setCopiedCode(code);
    setTimeout(() => {
      setCopiedCode((prev) => (prev === code ? null : prev));
    }, 2000);
  };

  return (
    <section
      aria-label="Gift Store featured promotional hoarding"
      className="max-w-[1360px] mx-auto w-full px-4 sm:px-6 lg:px-8 pt-6"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div
        className="rounded-2xl border-2 border-[#111827] shadow-[6px_6px_0px_#111827] overflow-hidden text-[#F7F5EE] transition-colors duration-300"
        style={{ backgroundColor: current.accentBg || '#701A75' }}
      >
        <div className="p-5 sm:p-7 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
          {/* Left Campaign Story & Primary Action */}
          <div className="lg:col-span-7">
            <AnimatePresence mode="wait">
              <motion.div
                key={current.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              >
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <span
                    className="inline-flex items-center gap-1.5 font-mono font-extrabold uppercase tracking-wider"
                    style={{ color: campaign.accentText }}
                  >
                    <CampaignIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{campaign.label}</span>
                  </span>
                  <span className="text-white/40" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono text-xs text-white/90 font-semibold">
                    {current.eyebrow}
                  </span>
                  {current.countdownHours > 0 && (
                    <HoardingCountdown
                      key={`${current.id}-${current.countdownHours}`}
                      hours={current.countdownHours}
                    />
                  )}
                </div>

                <h2 className="mt-3 font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight leading-[1.08] [text-wrap:balance]">
                  {current.headline}
                </h2>

                <p className="mt-2.5 text-sm sm:text-base text-[#F5D0FE] leading-relaxed max-w-[56ch]">
                  {current.subtext}
                </p>

                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onAction(current)}
                    className="tactile-btn-lime inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-extrabold uppercase tracking-wider bg-[#D9F238] text-[#111827] hover:bg-white rounded-full whitespace-nowrap cursor-pointer"
                  >
                    <span>{current.ctaLabel}</span>
                    <ArrowUpRight className="w-4 h-4 stroke-[2.5]" />
                  </button>

                  {current.promoCode && current.promoCode.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleCopyCode(current.promoCode!.trim())}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/12 hover:bg-white/20 border-2 border-white/35 text-xs font-mono font-bold text-white transition-colors whitespace-nowrap cursor-pointer"
                      title="Click to copy offer code"
                    >
                      <span>Code: {current.promoCode.trim()}</span>
                      {copiedCode === current.promoCode.trim() ? (
                        <Check className="w-3.5 h-3.5 text-[#D9F238]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 opacity-80" />
                      )}
                    </button>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Right Live Matching Gift Picks Strip */}
          {featuredMatches.length > 0 && (
            <div className="lg:col-span-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3">
                {featuredMatches.map((item) => (
                  <button
                    key={`${current.id}-${item.id}`}
                    type="button"
                    onClick={() => onOpenProduct(item)}
                    className="group text-left bg-white text-[#111827] border-2 border-[#111827] rounded-xl p-3 shadow-[3px_3px_0px_#111827] hover:-translate-y-0.5 transition-transform flex items-center gap-3 cursor-pointer"
                  >
                    <div className="relative w-16 h-16 rounded-lg overflow-hidden border border-[#111827]/20 bg-[#F7F5EE] shrink-0">
                      <SafeProductImage
                        src={item.image}
                        alt={item.name}
                        className="object-cover group-hover:scale-105 transition-transform duration-200"
                        sizes="64px"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold text-[#701A75] truncate">
                        {item.giftType === 'custom' ? 'Custom Engraved' : 'Ready-to-Gift'}
                      </p>
                      <p className="font-display text-sm font-extrabold text-[#111827] line-clamp-1 mt-0.5">
                        {item.name}
                      </p>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-extrabold text-[#111827] tabular-nums">
                          {formatINR(item.price)}
                        </span>
                        <span className="text-[11px] font-bold text-[#701A75] inline-flex items-center gap-0.5">
                          View <ArrowUpRight className="w-3 h-3" />
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Campaign Switcher Footer Bar when Multiple Gift Hoardings are Configured */}
        {count > 1 && (
          <div className="px-5 sm:px-7 lg:px-8 py-3 bg-black/20 border-t border-white/15 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto">
              {activeHoardings.map((item, idx) => {
                const itemMeta = resolveCampaignMeta(item);
                const isSelected = idx === safeIdx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-[#D9F238] text-[#111827] border-2 border-[#111827]'
                        : 'bg-white/10 text-white/85 hover:bg-white/20 border border-white/20'
                    }`}
                  >
                    {itemMeta.label}
                  </button>
                );
              })}
            </div>

            <div className="inline-flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setActiveIndex((prev) => (prev - 1 + count) % count)}
                aria-label="Previous gift hoarding"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-[#D9F238] hover:text-[#111827] border border-white/30 hover:border-[#111827] flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setActiveIndex((prev) => (prev + 1) % count)}
                aria-label="Next gift hoarding"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-[#D9F238] hover:text-[#111827] border border-white/30 hover:border-[#111827] flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
