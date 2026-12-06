'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  BookOpen,
  Gift,
  Heart,
  Printer,
  ShoppingBag,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import SafeProductImage from './SafeProductImage';
import {
  STORE_THEMES,
  formatINR,
  getDiscountPercent,
  isProductAvailable,
  type Department,
  type Product,
} from '@/lib/catalog';
import {
  resolveWishlistEntries,
  type StoreWishlistMap,
} from '@/lib/wishlist';

interface WishlistModalProps {
  isOpen: boolean;
  currentStore?: Department;
  catalog: Product[];
  wishlists: StoreWishlistMap;
  onClose: () => void;
  onRemoveItem: (store: Department, productId: string) => void;
  onClearWishlists: (target: 'all' | Department) => void;
  onAddToCurrentCart?: (product: Product) => void;
  onOpenProduct?: (product: Product) => void;
}

const STORE_TAB_ORDER: readonly { id: 'all' | Department; label: string }[] = [
  { id: 'all', label: 'All Saved' },
  { id: 'stationery', label: 'Stationery' },
  { id: 'printing', label: 'Print Studio' },
  { id: 'gifts', label: 'Gifts' },
];

function WishlistModalContent({
  currentStore,
  catalog,
  wishlists,
  onClose,
  onRemoveItem,
  onClearWishlists,
  onAddToCurrentCart,
  onOpenProduct,
}: Omit<WishlistModalProps, 'isOpen'>) {
  const [activeStoreFilter, setActiveStoreFilter] = useState<'all' | Department>('all');
  const [confirmClearPending, setConfirmClearPending] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const counts = useMemo(() => {
    const stationery = resolveWishlistEntries(wishlists, catalog, 'stationery').length;
    const printing = resolveWishlistEntries(wishlists, catalog, 'printing').length;
    const gifts = resolveWishlistEntries(wishlists, catalog, 'gifts').length;
    return {
      stationery,
      printing,
      gifts,
      all: stationery + printing + gifts,
    };
  }, [wishlists, catalog]);

  const visibleEntries = useMemo(
    () => resolveWishlistEntries(wishlists, catalog, activeStoreFilter),
    [wishlists, catalog, activeStoreFilter]
  );

  const tabCountFor = (tabId: 'all' | Department) => {
    if (tabId === 'all') return counts.all;
    return counts[tabId];
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/75 p-0 sm:p-4 lg:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wishlist-modal-title"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.98 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[920px] h-[100dvh] sm:h-auto sm:max-h-[88vh] bg-[#F7F5EE] sm:rounded-2xl border-0 sm:border-2 border-[#111827] sm:shadow-[8px_8px_0px_#111827] overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-4 sm:px-7 py-4 sm:py-5 bg-[#172554] text-[#F7F5EE] border-b-2 border-[#111827] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[#F5C6D6] border-2 border-[#111827] flex items-center justify-center text-[#B91C1C] shrink-0 shadow-[2px_2px_0px_#111827]">
              <Heart className="w-5 h-5 fill-[#B91C1C]" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#D9F238] truncate">
                Saved Across Stationery, Print Studio &amp; Gifts
              </p>
              <h2
                id="wishlist-modal-title"
                className="font-display text-lg sm:text-2xl font-extrabold text-[#F7F5EE] truncate"
              >
                My Saved Wishlist ({counts.all})
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close wishlist"
            className="w-10 h-10 sm:w-9 sm:h-9 rounded-full border-2 border-[#111827] bg-[#F7F5EE] flex items-center justify-center text-[#111827] hover:bg-[#D9F238] transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Store Filter Bar + Bulk Clear Action */}
        <div className="px-4 sm:px-7 py-3 bg-white border-b-2 border-[#111827] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div
            role="tablist"
            aria-label="Filter saved wishlist items by store"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar max-w-full"
          >
            {STORE_TAB_ORDER.map((tab) => {
              const isSelected = activeStoreFilter === tab.id;
              const count = tabCountFor(tab.id);
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => {
                    setActiveStoreFilter(tab.id);
                    setConfirmClearPending(false);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider rounded-full border-2 border-[#111827] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-[#111827] text-[#D9F238]'
                      : 'bg-white text-[#111827] hover:bg-[#F5C6D6]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono text-[11px] tabular-nums opacity-90">
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>

          {visibleEntries.length > 0 && (
            <div className="flex items-center gap-2 shrink-0">
              {!confirmClearPending ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearPending(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#111827]/25 bg-[#F7F5EE] hover:bg-[#FEE2E2] hover:border-[#B91C1C] text-[11px] font-bold text-[#B91C1C] transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>
                    {activeStoreFilter === 'all'
                      ? 'Clear All'
                      : `Clear ${STORE_THEMES[activeStoreFilter].shortName}`}
                  </span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClearWishlists(activeStoreFilter);
                      setConfirmClearPending(false);
                    }}
                    className="px-3 py-1.5 rounded-full border-2 border-[#111827] bg-[#B91C1C] text-white text-[11px] font-extrabold cursor-pointer"
                  >
                    Confirm Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearPending(false)}
                    className="px-2.5 py-1.5 rounded-full border border-[#111827]/30 bg-white text-[#111827] text-[11px] font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Scrollable Wishlist Grid */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-7">
          {visibleEntries.length === 0 ? (
            <div className="bg-white border-2 border-[#111827] rounded-2xl shadow-[4px_4px_0px_#111827] p-8 text-center max-w-lg mx-auto my-4 space-y-4">
              <div className="w-12 h-12 mx-auto rounded-full bg-[#F5C6D6] border-2 border-[#111827] flex items-center justify-center text-[#B91C1C]">
                <Heart className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-display text-xl font-extrabold text-[#111827]">
                  {activeStoreFilter === 'all'
                    ? 'Your wishlist is empty'
                    : `No saved items in ${STORE_THEMES[activeStoreFilter].shortName}`}
                </h3>
                <p className="mt-1.5 text-sm text-[#4B5563]">
                  Tap the heart icon on any product across Stationery, Print Studio, or Gifts to save it locally and compare or order later.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <Link
                  href="/stationery"
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border-2 border-[#111827] bg-[#1E40AF] text-white text-xs font-extrabold hover:bg-[#172554]"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Stationery</span>
                </Link>
                <Link
                  href="/print"
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border-2 border-[#111827] bg-[#0F766E] text-white text-xs font-extrabold hover:bg-[#115E59]"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Studio</span>
                </Link>
                <Link
                  href="/gifts"
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border-2 border-[#111827] bg-[#701A75] text-white text-xs font-extrabold hover:bg-[#581C87]"
                >
                  <Gift className="w-3.5 h-3.5" />
                  <span>Gifts</span>
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {visibleEntries.map(({ store, product }) => {
                const storeTheme = STORE_THEMES[store];
                const available = isProductAvailable(product);
                const discountPct = getDiscountPercent(
                  product.price,
                  product.originalPrice
                );
                const isInCurrentStore = currentStore === store;
                const isCustomizableFlow =
                  product.customizable &&
                  (store === 'printing' || product.giftType === 'custom');

                return (
                  <article
                    key={`${store}:${product.id}`}
                    data-testid={`wishlist-item-${product.id}`}
                    className="bg-white border-2 border-[#111827] rounded-2xl shadow-[4px_4px_0px_#111827] overflow-hidden flex flex-col justify-between"
                  >
                    <div
                      className="h-1.5 w-full"
                      style={{ backgroundColor: storeTheme.accentHex }}
                      aria-hidden="true"
                    />

                    <div className="p-4 flex gap-4">
                      <div className="relative w-24 h-24 rounded-xl overflow-hidden border-2 border-[#111827] bg-[#F7F5EE] shrink-0">
                        <SafeProductImage
                          src={product.image}
                          alt={product.name}
                          className="object-cover"
                          sizes="96px"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider text-white"
                            style={{ backgroundColor: storeTheme.accentHex }}
                          >
                            {storeTheme.shortName}
                          </span>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(store, product.id)}
                            aria-label={`Remove ${product.name} from wishlist`}
                            title="Remove from wishlist"
                            className="w-8 h-8 -mt-1 -mr-1 rounded-full border border-[#111827]/25 bg-[#F7F5EE] hover:bg-[#FEE2E2] hover:border-[#B91C1C] text-[#B91C1C] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <h3 className="mt-1.5 font-display text-base font-extrabold text-[#111827] leading-snug line-clamp-2">
                          {product.name}
                        </h3>

                        <div className="mt-1 flex items-center gap-2 text-[11px] text-[#4B5563]">
                          {product.reviewCount > 0 && (
                            <>
                              <span className="inline-flex items-center gap-0.5 font-bold text-[#111827] tabular-nums">
                                <Star className="w-3 h-3 fill-[#CA8A04] text-[#CA8A04]" />
                                {product.rating.toFixed(1)}
                              </span>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
                          <span
                            className={
                              available
                                ? 'font-bold text-[#0F766E]'
                                : 'font-bold text-[#B91C1C]'
                            }
                          >
                            {available ? 'In Stock' : 'Out of Stock'}
                          </span>
                        </div>

                        <div className="mt-2 flex items-baseline gap-2 flex-wrap">
                          <span className="font-mono text-base font-extrabold text-[#111827] tabular-nums">
                            {formatINR(product.price)}
                          </span>
                          {product.originalPrice && (
                            <span className="font-mono text-xs text-[#6B7280] line-through tabular-nums">
                              {formatINR(product.originalPrice)}
                            </span>
                          )}
                          {discountPct && discountPct > 0 ? (
                            <span className="text-[11px] font-bold text-[#0F766E] tabular-nums">
                              {discountPct}% off
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="px-4 pb-4 pt-2 border-t border-[#111827]/10 flex items-center justify-between gap-2">
                      {isInCurrentStore && onOpenProduct ? (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenProduct(product);
                          }}
                          className="text-xs font-bold text-[#172554] hover:underline cursor-pointer"
                        >
                          View Details
                        </button>
                      ) : (
                        <span className="text-[11px] font-medium text-[#4B5563] truncate">
                          {product.dispatchTime}
                        </span>
                      )}

                      {isInCurrentStore &&
                      available &&
                      isCustomizableFlow &&
                      onOpenProduct ? (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenProduct(product);
                          }}
                          className="tactile-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold uppercase tracking-wider text-white cursor-pointer"
                          style={{ backgroundColor: storeTheme.accentHex }}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>Customize</span>
                        </button>
                      ) : isInCurrentStore && available && onAddToCurrentCart ? (
                        <button
                          type="button"
                          onClick={() => onAddToCurrentCart(product)}
                          className="tactile-btn-lime inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold uppercase tracking-wider bg-[#D9F238] hover:bg-white text-[#111827] cursor-pointer"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          <span>Add to Cart</span>
                        </button>
                      ) : (
                        <Link
                          href={`${storeTheme.route}?product=${encodeURIComponent(product.id)}`}
                          onClick={onClose}
                          className="tactile-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold uppercase tracking-wider text-white whitespace-nowrap"
                          style={{ backgroundColor: storeTheme.accentHex }}
                        >
                          <span>Open in {storeTheme.shortName}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </Link>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}

export default function WishlistModal(props: WishlistModalProps) {
  return (
    <AnimatePresence>
      {props.isOpen && <WishlistModalContent key="wishlist-modal" {...props} />}
    </AnimatePresence>
  );
}
