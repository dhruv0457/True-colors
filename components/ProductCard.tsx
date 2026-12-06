'use client';

import { memo } from 'react';
import {
  Heart,
  Star,
  SlidersHorizontal,
  Plus,
  ArrowUpRight,
  Layers,
  Sparkles,
  Gift,
} from 'lucide-react';
import SafeProductImage from './SafeProductImage';
import {
  formatINR,
  getDiscountPercent,
  getProductBadges,
  isProductAvailable,
  type Department,
  type Product,
} from '@/lib/catalog';

interface ProductCardProps {
  product: Product;
  storeTheme?: Department;
  isWishlisted: boolean;
  onToggleWishlist: (productId: string) => void;
  onOpenDetail: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
}

const THEME_ACCENTS: Record<
  Department,
  {
    topBar: string;
    hoverTitle: string;
    ctaPrimary: string;
    ctaAdd: string;
    specBg: string;
    specText: string;
  }
> = {
  stationery: {
    topBar: 'bg-[#1E40AF]',
    hoverTitle: 'hover:text-[#1E40AF]',
    ctaPrimary: 'bg-[#172554] hover:bg-[#1E40AF] text-[#F7F5EE]',
    ctaAdd: 'bg-[#D9F238] hover:bg-[#1E40AF] text-[#111827] hover:text-white',
    specBg: 'bg-[#EFF6FF] border-[#BFDBFE]',
    specText: 'text-[#1E40AF]',
  },
  printing: {
    topBar: 'bg-[#0F766E]',
    hoverTitle: 'hover:text-[#0F766E]',
    ctaPrimary: 'bg-[#0F766E] hover:bg-[#115E59] text-[#F7F5EE]',
    ctaAdd: 'bg-[#D9F238] hover:bg-[#0F766E] text-[#111827] hover:text-white',
    specBg: 'bg-[#F0FDFA] border-[#99F6E4]',
    specText: 'text-[#0F766E]',
  },
  gifts: {
    topBar: 'bg-[#701A75]',
    hoverTitle: 'hover:text-[#701A75]',
    ctaPrimary: 'bg-[#701A75] hover:bg-[#581C87] text-[#F7F5EE]',
    ctaAdd: 'bg-[#F5C6D6] hover:bg-[#701A75] text-[#111827] hover:text-white',
    specBg: 'bg-[#FDF2F8] border-[#FBCFE8]',
    specText: 'text-[#701A75]',
  },
};

function ProductCard({
  product,
  storeTheme,
  isWishlisted,
  onToggleWishlist,
  onOpenDetail,
  onQuickAdd,
}: ProductCardProps) {
  const themeKey: Department = storeTheme ?? product.department;
  const accent = THEME_ACCENTS[themeKey];
  const available = isProductAvailable(product);
  const lowStock = available && product.stockCount <= 5;
  const discountPct = getDiscountPercent(product.price, product.originalPrice);
  const badges = getProductBadges(product);

  // Single primary merchandising ribbon so card photography stays crisp
  const primaryRibbon = badges.bestSeller
    ? { label: 'Best Seller', style: 'bg-[#172554] text-[#D9F238]' }
    : badges.recommended
      ? { label: 'Recommended', style: 'bg-[#D9F238] text-[#111827]' }
      : badges.newArrival
        ? { label: 'New Arrival', style: 'bg-[#0F766E] text-white' }
        : null;

  return (
    <article
      className={`tc-card-perf group flex flex-col bg-white rounded-2xl overflow-hidden ${
        available
          ? 'tactile-card'
          : 'border-2 border-[#111827]/50 shadow-[3px_3px_0px_#111827]/35 opacity-85'
      }`}
    >
      {/* Store-Specific Top Color Accent Bar */}
      <div className={`h-1.5 w-full ${accent.topBar}`} aria-hidden="true" />

      {/* Product Photography (uniform 4:3 ratio) */}
      <div className="relative w-full aspect-[4/3] bg-[#F7F5EE] border-b-2 border-[#111827] overflow-hidden">
        <button
          type="button"
          onClick={() => onOpenDetail(product)}
          className="absolute inset-0 w-full h-full cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#1E40AF]"
          aria-label={`View details for ${product.name}`}
        >
          <SafeProductImage
            src={product.image}
            alt={product.name}
            className={`object-cover transition-transform duration-300 ${
              available ? 'group-hover:scale-[1.04]' : 'grayscale-[40%]'
            }`}
            sizes="(max-width: 640px) 92vw, (max-width: 1280px) 46vw, 28vw"
          />
        </button>

        {/* Primary Merchandising Ribbon (top-left) */}
        {primaryRibbon && available && (
          <span
            className={`absolute top-2.5 left-2.5 sm:top-3 sm:left-3 px-2.5 py-1 rounded-md border-2 border-[#111827] text-[10px] font-extrabold uppercase tracking-wider shadow-[2px_2px_0px_#111827] pointer-events-none ${primaryRibbon.style}`}
          >
            {primaryRibbon.label}
          </span>
        )}

        {/* Prominent Out of Stock Banner Overlay */}
        {!available && (
          <div className="absolute inset-0 bg-[#111827]/45 flex items-center justify-center pointer-events-none p-3">
            <span className="px-3.5 py-1.5 rounded-lg bg-[#FEE2E2] text-[#991B1B] border-2 border-[#991B1B] text-xs font-mono font-extrabold uppercase tracking-wider shadow-[3px_3px_0px_#111827]">
              Out of Stock
            </span>
          </div>
        )}

        {/* Add to Wishlist Heart Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleWishlist(product.id);
          }}
          aria-pressed={isWishlisted}
          title={isWishlisted ? 'Saved in Wishlist' : 'Add to Wishlist'}
          aria-label={
            isWishlisted
              ? `Remove ${product.name} from wishlist`
              : `Add ${product.name} to wishlist`
          }
          className={`absolute top-2.5 right-2.5 sm:top-3 sm:right-3 w-10 h-10 rounded-full border-2 border-[#111827] flex items-center justify-center transition-transform active:scale-90 cursor-pointer shadow-[2px_2px_0px_#111827] ${
            isWishlisted
              ? 'bg-[#F5C6D6] text-[#B91C1C]'
              : 'bg-[#F7F5EE] hover:bg-[#F5C6D6] text-[#111827]'
          }`}
        >
          <Heart
            className={`w-4 h-4 transition-colors ${
              isWishlisted ? 'fill-[#B91C1C] text-[#B91C1C]' : 'text-[#111827]'
            }`}
          />
        </button>
      </div>

      {/* Product Metadata & Actions */}
      <div className="flex flex-col flex-1 justify-between p-4 sm:p-5">
        <div>
          {/* Availability + Subcategory Metadata */}
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold uppercase tracking-wider text-[#4B5563] truncate">
              {product.subcategory}
            </span>
            {!available ? (
              <span className="font-bold text-[#B91C1C] whitespace-nowrap shrink-0">
                Out of Stock
              </span>
            ) : lowStock ? (
              <span className="font-bold text-[#B45309] whitespace-nowrap shrink-0 tabular-nums">
                Only {product.stockCount} left
              </span>
            ) : (
              <span className="font-bold text-[#0F766E] whitespace-nowrap shrink-0">
                In Stock
              </span>
            )}
          </div>

          {/* Product Name */}
          <button
            type="button"
            onClick={() => onOpenDetail(product)}
            className={`mt-2 text-left font-display text-lg font-extrabold text-[#111827] ${accent.hoverTitle} transition-colors leading-snug line-clamp-2 cursor-pointer`}
          >
            {product.name}
          </button>

          {/* Concise description */}
          <p className="mt-1.5 text-sm text-[#4B5563] leading-relaxed line-clamp-2">
            {product.shortDescription}
          </p>

          {/* Store-Tailored Highlight Strip */}
          <div
            className={`mt-3 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center justify-between gap-2 ${accent.specBg} ${accent.specText}`}
          >
            {themeKey === 'stationery' && (
              <>
                <span className="inline-flex items-center gap-1 truncate">
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {product.unitLabel
                      ? `Sold per ${product.unitLabel}`
                      : product.variants.options[0] ?? 'Archival Paper'}
                  </span>
                </span>
                <span className="whitespace-nowrap shrink-0 text-[#0F766E]">
                  GST Invoice
                </span>
              </>
            )}

            {themeKey === 'printing' && (
              <>
                <span className="inline-flex items-center gap-1 truncate">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Live Print Mockup &amp; Proof</span>
                </span>
                <span className="whitespace-nowrap shrink-0">
                  Quality Checked
                </span>
              </>
            )}

            {themeKey === 'gifts' && (
              <>
                <span className="inline-flex items-center gap-1 truncate">
                  <Gift className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {product.giftType === 'custom'
                      ? 'Custom Engraved Gift'
                      : 'Ready-to-Gift Box'}
                  </span>
                </span>
                <span className="whitespace-nowrap shrink-0">Free Note Card</span>
              </>
            )}
          </div>

          {/* Rating & Dispatch */}
          <div className="mt-3 flex items-center gap-2 text-xs text-[#4B5563]">
            {product.reviewCount > 0 ? (
              <>
                <span className="inline-flex items-center gap-1 font-bold text-[#111827] tabular-nums">
                  <Star className="w-3.5 h-3.5 fill-[#CA8A04] text-[#CA8A04]" />
                  {product.rating.toFixed(1)}
                </span>
                <span className="tabular-nums">({product.reviewCount})</span>
              </>
            ) : (
              <span className="font-semibold text-[#64748B]">No reviews yet</span>
            )}
            <span aria-hidden="true">·</span>
            <span className="truncate font-medium">
              {available ? product.dispatchTime : 'Restocking soon'}
            </span>
          </div>
        </div>

        {/* Baseline-aligned INR Price Tag, Discount & Action */}
        <div className="mt-4 pt-3.5 border-t-2 border-[#111827]/10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="font-mono text-base font-bold text-[#111827] tabular-nums">
                {formatINR(product.price)}
              </span>
              {product.originalPrice && (
                <span className="font-mono text-xs text-[#6B7280] line-through tabular-nums">
                  {formatINR(product.originalPrice)}
                </span>
              )}
            </div>
            {discountPct && discountPct > 0 ? (
              <p className="text-[11px] font-bold text-[#0F766E] tabular-nums mt-0.5">
                {discountPct}% off · Incl. GST
              </p>
            ) : (
              <p className="text-[11px] font-medium text-[#6B7280] mt-0.5">
                Incl. GST
              </p>
            )}
          </div>

          {!available ? (
            <button
              type="button"
              disabled
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-[#6B7280] bg-[#F7F5EE] border-2 border-[#111827]/25 rounded-full cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <span>Sold Out</span>
            </button>
          ) : product.customizable && (themeKey === 'printing' || product.giftType === 'custom') ? (
            <button
              type="button"
              onClick={() => onOpenDetail(product)}
              className={`tactile-btn tc-sheen inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-bold uppercase tracking-wider rounded-full whitespace-nowrap shrink-0 cursor-pointer ${accent.ctaPrimary}`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Customize</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onQuickAdd(product)}
                className={`tactile-btn tc-sheen inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-bold uppercase tracking-wider rounded-full whitespace-nowrap shrink-0 cursor-pointer ${accent.ctaAdd}`}
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Add</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenDetail(product)}
                aria-label={`View ${product.name}`}
                className="tactile-btn w-10 h-10 rounded-full bg-white hover:bg-[#E5D4FF] text-[#111827] flex items-center justify-center cursor-pointer"
              >
                <ArrowUpRight className="w-4 h-4 stroke-[2.25]" />
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

export default memo(ProductCard);
