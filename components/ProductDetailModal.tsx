'use client';

import { useState, useEffect, useRef } from 'react';
import {
  X,
  Star,
  Minus,
  Plus,
  Check,
  Upload,
  Trash2,
  Truck,
  ShieldCheck,
  ShoppingBag,
  Calculator,
  Camera,
  Sparkles,
} from 'lucide-react';
import { motion } from 'motion/react';
import SafeProductImage from './SafeProductImage';
import LivePrintPreview from './LivePrintPreview';
import {
  FONT_STYLE_OPTIONS,
  PRINT_COLOR_OPTIONS,
  calculateBulkPricing,
  formatINR,
  getApprovedReviews,
  getDiscountPercent,
  getEstimatedDeliveryDate,
  getProductBulkSlabs,
  isProductAvailable,
  type CustomizationConfig,
  type FontStyleId,
  type Product,
} from '@/lib/catalog';
import { compressImageFile, type UnifiedCustomerProfile } from '@/lib/store-client';

interface ProductDetailModalProps {
  product: Product | null;
  returnWindowDays?: number;
  customerProfile?: UnifiedCustomerProfile | null;
  onClose: () => void;
  onAddToCart: (
    product: Product,
    variant: string,
    quantity: number,
    customization?: CustomizationConfig,
    overrideUnitPrice?: number
  ) => void;
  onBuyNow: (
    product: Product,
    variant: string,
    quantity: number,
    customization?: CustomizationConfig,
    overrideUnitPrice?: number
  ) => void;
  onAddReview?: (
    productId: string,
    payload: {
      author: string;
      city: string;
      rating: number;
      comment: string;
      photos?: string[];
    }
  ) => void;
}

function ProductDetailModalContent({
  product,
  returnWindowDays = 7,
  customerProfile,
  onClose,
  onAddToCart,
  onBuyNow,
  onAddReview,
}: {
  product: Product;
  returnWindowDays?: number;
  customerProfile?: UnifiedCustomerProfile | null;
  onClose: () => void;
  onAddToCart: ProductDetailModalProps['onAddToCart'];
  onBuyNow: ProductDetailModalProps['onBuyNow'];
  onAddReview?: ProductDetailModalProps['onAddReview'];
}) {
  const shouldDefaultCustom =
    product.customizable &&
    (product.department === 'printing' || product.giftType === 'custom');

  const [selectedVariant, setSelectedVariant] = useState(
    product.variants.options[0] ?? ''
  );
  const [quantity, setQuantity] = useState(1);
  const [enableCustomization, setEnableCustomization] = useState(shouldDefaultCustom);
  const [customText, setCustomText] = useState(product.defaultCustomText ?? '');
  const [subText, setSubText] = useState('');
  const [fontStyle, setFontStyle] = useState<FontStyleId>('serif');
  const [inkColor, setInkColor] = useState('prussian');
  const [placement, setPlacement] = useState(product.placements?.[0] ?? 'Center Front');
  const [uploadedArtwork, setUploadedArtwork] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'preview' | 'studio'>(
    shouldDefaultCustom ? 'preview' : 'studio'
  );
  const [addedFeedback, setAddedFeedback] = useState(false);

  // Interactive customer review + photo upload form state
  const [reviewFormOpen, setReviewFormOpen] = useState(false);
  const [reviewAuthor, setReviewAuthor] = useState(customerProfile?.fullName ?? '');
  const [reviewCity, setReviewCity] = useState(customerProfile?.city ?? 'Gwalior');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewPhotos, setReviewPhotos] = useState<string[]>([]);
  const [reviewPhotoError, setReviewPhotoError] = useState('');
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const reviewPhotoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxPhoto) {
          setLightboxPhoto(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, lightboxPhoto]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    compressImageFile(file, 720, 0.8)
      .then((dataUrl) => {
        setUploadedArtwork(dataUrl);
        setUploadedFileName(file.name);
        setEnableCustomization(true);
        setViewMode('preview');
      })
      .catch(() => {
        // Ignore invalid image
      });
  };

  const handleReviewPhotosUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setReviewPhotoError('');

    const remainingSlots = Math.max(0, 2 - reviewPhotos.length);
    const chosen = files.slice(0, remainingSlots);
    const nextPhotos: string[] = [];

    for (const file of chosen) {
      try {
        const compressed = await compressImageFile(file, 640, 0.72);
        nextPhotos.push(compressed);
      } catch (err) {
        setReviewPhotoError(
          err instanceof Error ? err.message : 'Please select a valid JPG/PNG/WebP image.'
        );
      }
    }

    if (nextPhotos.length > 0) {
      setReviewPhotos((prev) => [...prev, ...nextPhotos].slice(0, 2));
    }
    if (reviewPhotoInputRef.current) reviewPhotoInputRef.current.value = '';
  };

  const slabs = getProductBulkSlabs(product);
  const extraFee =
    enableCustomization && product.customizationFee ? product.customizationFee : 0;
  const baseUnitPrice = product.price + extraFee;
  const safeMaxStock = Math.max(1, product.stockCount);
  const effectiveQty = Math.min(Math.max(1, quantity), safeMaxStock);
  const bulk = calculateBulkPricing(baseUnitPrice, effectiveQty, slabs);

  const quickQtyPresets = Array.from(
    new Set([1, ...slabs.map((s) => s.minQty)].filter((q) => q <= safeMaxStock))
  ).slice(0, 4);

  const currentCustomization: CustomizationConfig | undefined = enableCustomization
    ? {
        customText: customText.trim() || product.defaultCustomText || 'CUSTOM PRINT',
        subText: subText.trim() || undefined,
        fontStyle,
        inkColor,
        placement: placement || product.placements?.[0] || 'Center Print',
        uploadedArtwork,
        uploadedFileName,
      }
    : undefined;

  const handleAdd = () => {
    onAddToCart(
      product,
      selectedVariant,
      effectiveQty,
      currentCustomization,
      bulk.discountPercent > 0 ? bulk.effectiveUnitPrice : undefined
    );
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 1400);
  };

  const handleDirectBuy = () => {
    onBuyNow(
      product,
      selectedVariant,
      effectiveQty,
      currentCustomization,
      bulk.discountPercent > 0 ? bulk.effectiveUnitPrice : undefined
    );
  };

  const handleSubmitReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddReview || !reviewAuthor.trim() || !reviewComment.trim()) return;
    onAddReview(product.id, {
      author: reviewAuthor.trim(),
      city: reviewCity.trim() || 'Gwalior',
      rating: reviewRating,
      comment: reviewComment.trim(),
      photos: reviewPhotos.length > 0 ? reviewPhotos : undefined,
    });
    setReviewComment('');
    setReviewPhotos([]);
    setReviewRating(5);
    setReviewFormOpen(false);
    setReviewSubmitted(true);
    setTimeout(() => setReviewSubmitted(false), 3200);
  };

  const discountPct = getDiscountPercent(product.price, product.originalPrice);
  const available = isProductAvailable(product);
  const lowStock = available && product.stockCount <= 5;
  const visibleReviews = getApprovedReviews(product);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/75 p-0 sm:p-4 lg:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-modal-title"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.98 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[1140px] h-[100dvh] sm:h-auto sm:max-h-[92vh] bg-[#F7F5EE] sm:rounded-2xl border-0 sm:border-2 border-[#111827] sm:shadow-[8px_8px_0px_#111827] overflow-hidden flex flex-col"
      >
        {/* Top Modal Bar */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-7 py-3.5 sm:py-4 border-b-2 border-[#111827] bg-white shrink-0">
          <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#475569] truncate min-w-0">
            <span className="truncate">{product.departmentLabel}</span>
            <span aria-hidden="true">/</span>
            <span className="truncate">{product.subcategory}</span>
            <span className="hidden sm:inline" aria-hidden="true">/</span>
            <span className="hidden sm:inline font-mono text-[#111827] shrink-0">{product.sku}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="w-10 h-10 sm:w-9 sm:h-9 rounded-full border-2 border-[#111827] bg-[#F7F5EE] flex items-center justify-center text-[#111827] hover:bg-[#D9F238] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 p-4 sm:p-7 lg:p-8">
            {/* Left Gallery & Live Customizer Preview */}
            <div className="lg:col-span-6 lg:sticky lg:top-6 self-start space-y-4">
              {product.customizable && enableCustomization && viewMode === 'preview' ? (
                <LivePrintPreview
                  image={product.image}
                  productName={product.name}
                  surface={product.printSurface}
                  config={{
                    customText: customText || product.defaultCustomText || '',
                    subText,
                    fontStyle,
                    inkColor,
                    placement: placement || product.placements?.[0] || 'Center Print',
                    uploadedArtwork,
                    uploadedFileName,
                  }}
                />
              ) : (
                <div className="relative w-full aspect-[4/3] bg-[#EEF0F3] rounded-xl overflow-hidden border-2 border-[#111827]">
                  <SafeProductImage
                    src={product.image}
                    alt={product.name}
                    className="object-cover"
                    sizes="(max-width: 1024px) 100vw, 50vw"
                  />
                </div>
              )}

              {product.customizable && (
                <div className="flex items-center gap-1 p-1 bg-white border-2 border-[#111827] rounded-full w-fit">
                  <button
                    type="button"
                    onClick={() => {
                      setEnableCustomization(true);
                      setViewMode('preview');
                    }}
                    className={`px-3.5 py-1.5 text-xs font-bold rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      viewMode === 'preview' && enableCustomization
                        ? 'bg-[#172554] text-[#F7F5EE]'
                        : 'text-[#475569] hover:text-[#111827]'
                    }`}
                  >
                    Live Print Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('studio')}
                    className={`px-3.5 py-1.5 text-xs font-bold rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      viewMode === 'studio' || !enableCustomization
                        ? 'bg-[#172554] text-[#F7F5EE]'
                        : 'text-[#475569] hover:text-[#111827]'
                    }`}
                  >
                    Studio Photo
                  </button>
                </div>
              )}

              {/* Product Specifications Table */}
              <div className="pt-4 border-t-2 border-[#111827]/15">
                <h3 className="text-sm font-bold text-[#111827] mb-3">
                  Specifications &amp; Materials
                </h3>
                <dl className="divide-y divide-[#111827]/10 text-sm">
                  {product.specs.map((spec) => (
                    <div key={spec.label} className="py-2.5 flex justify-between gap-4">
                      <dt className="text-[#475569] shrink-0">{spec.label}</dt>
                      <dd className="text-[#111827] font-semibold text-right">{spec.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>

            {/* Right Purchase, Smart Bulk Recommender, Customizer & Photo Reviews */}
            <div className="lg:col-span-6 space-y-6">
              <div>
                <h2
                  id="pdp-modal-title"
                  className="font-display text-2xl sm:text-3xl font-extrabold text-[#111827] tracking-tight leading-tight [text-wrap:balance]"
                >
                  {product.name}
                </h2>

                <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-[#475569]">
                  <span className="inline-flex items-center gap-1 font-bold text-[#111827] tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-[#0F766E] text-[#0F766E]" />
                    {product.rating.toFixed(1)}
                  </span>
                  <span className="tabular-nums">{product.reviewCount} verified reviews</span>
                  <span aria-hidden="true">·</span>
                  {!available ? (
                    <span className="text-[#B91C1C] font-bold">Out of Stock</span>
                  ) : lowStock ? (
                    <span className="text-[#B45309] font-bold tabular-nums">
                      Low Stock · Only {product.stockCount} left
                    </span>
                  ) : (
                    <span className="text-[#0F766E] font-bold tabular-nums">
                      In Stock · {product.stockCount} ready to dispatch
                    </span>
                  )}
                </div>

                {/* Price Block */}
                <div className="mt-4 flex flex-wrap items-baseline gap-2.5">
                  <span className="font-mono text-2xl sm:text-3xl font-bold text-[#111827] tabular-nums">
                    {formatINR(bulk.effectiveUnitPrice)}
                  </span>
                  {product.unitLabel && (
                    <span className="text-xs font-mono text-[#475569]">
                      / {product.unitLabel}
                    </span>
                  )}
                  {bulk.discountPercent > 0 ? (
                    <span className="font-mono text-xs font-extrabold text-[#0F766E] bg-[#CCFBF1] border border-[#0F766E] px-2 py-0.5 rounded">
                      BULK -{bulk.discountPercent}% APPLIED
                    </span>
                  ) : (
                    <>
                      {product.originalPrice && (
                        <span className="font-mono text-sm text-[#64748B] line-through tabular-nums">
                          MRP {formatINR(product.originalPrice)}
                        </span>
                      )}
                      {discountPct !== null && discountPct > 0 && (
                        <span className="font-mono text-xs font-extrabold text-[#0F766E] uppercase">
                          ({discountPct}% OFF)
                        </span>
                      )}
                    </>
                  )}
                  <span className="text-xs text-[#64748B]">Incl. GST</span>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-[#475569]">
                  {product.description}
                </p>
              </div>

              {/* Variant Selector */}
              <div className="pt-4 border-t-2 border-[#111827]/12">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#111827]">
                    {product.variants.label}
                  </span>
                  <span className="text-xs font-semibold text-[#475569]">{selectedVariant}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {product.variants.options.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setSelectedVariant(opt)}
                      className={`px-3.5 py-2 text-xs font-bold rounded-xl border-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        selectedVariant === opt
                          ? 'bg-[#172554] text-[#F7F5EE] border-[#111827]'
                          : 'bg-white text-[#111827] border-[#111827]/25 hover:border-[#111827]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Smart Bulk Pricing & Quantity Recommender */}
              {available && (
                <div className="bg-white border-2 border-[#111827] rounded-2xl shadow-[4px_4px_0px_#111827] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Calculator className="w-4 h-4 text-[#0F766E]" />
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#111827]">
                        Smart Bulk Quantity Calculator
                      </h3>
                    </div>
                    {bulk.totalSavings > 0 && (
                      <span className="font-mono text-xs font-extrabold text-[#0F766E]">
                        You save {formatINR(bulk.totalSavings)}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {slabs.map((slab) => {
                      const slabUnit = Math.round(
                        baseUnitPrice * (1 - slab.discountPercent / 100)
                      );
                      const isCurrentSlab = bulk.activeSlab?.minQty === slab.minQty;
                      const withinStock = slab.minQty <= safeMaxStock;
                      return (
                        <button
                          key={slab.minQty}
                          type="button"
                          disabled={!withinStock}
                          onClick={() => setQuantity(slab.minQty)}
                          className={`p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                            isCurrentSlab
                              ? 'bg-[#D9F238] border-[#111827] text-[#111827]'
                              : 'bg-[#F7F5EE] border-[#111827]/25 hover:border-[#111827] text-[#111827]'
                          }`}
                        >
                          <p className="font-mono text-xs font-extrabold">
                            {slab.minQty}+ {product.unitLabel ? `${product.unitLabel}s` : 'units'}
                          </p>
                          <p className="font-mono text-[11px] font-bold text-[#0F766E] mt-0.5">
                            {formatINR(slabUnit)} · {slab.discountPercent}% off
                          </p>
                          {slab.label && (
                            <p className="text-[10px] text-[#475569] truncate mt-0.5">
                              {slab.label}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {bulk.nextSlabHint && bulk.nextSlab && bulk.nextSlab.minQty <= safeMaxStock && (
                    <div className="flex items-start justify-between gap-2 p-2.5 bg-[#E5D4FF]/60 border border-[#111827]/25 rounded-xl text-xs text-[#111827]">
                      <div className="flex items-start gap-2">
                        <Sparkles className="w-3.5 h-3.5 text-[#172554] shrink-0 mt-0.5" />
                        <span className="leading-snug font-medium">{bulk.nextSlabHint}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setQuantity(bulk.nextSlab!.minQty)}
                        className="px-2.5 py-1 bg-[#172554] text-[#D9F238] text-[11px] font-bold rounded-full whitespace-nowrap shrink-0 cursor-pointer hover:bg-[#0F766E]"
                      >
                        Apply {bulk.nextSlab.minQty}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Interactive Personalization & Print Studio Controls */}
              {product.customizable && (
                <div className="pt-4 border-t-2 border-[#111827]/12 space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-bold text-[#111827]">
                        Personalize Your Item
                      </h3>
                      <p className="text-xs text-[#475569] mt-0.5">
                        {product.customizationFee
                          ? `Optional monogram or dedication (+${formatINR(product.customizationFee)})`
                          : 'Custom text, dedication, or logo upload included'}
                      </p>
                    </div>

                    {product.department === 'stationery' && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = !enableCustomization;
                          setEnableCustomization(next);
                          setViewMode(next ? 'preview' : 'studio');
                        }}
                        className={`px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider rounded-full border-2 border-[#111827] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          enableCustomization
                            ? 'bg-[#172554] text-[#F7F5EE]'
                            : 'bg-white text-[#111827] hover:bg-[#D9F238]'
                        }`}
                      >
                        {enableCustomization ? 'Customizing' : 'Add Custom Text'}
                      </button>
                    )}
                  </div>

                  {enableCustomization && (
                    <div className="bg-white border-2 border-[#111827] rounded-xl p-4 space-y-4">
                      <div>
                        <label
                          htmlFor="pdp-custom-text"
                          className="block text-xs font-bold text-[#111827] mb-1.5"
                        >
                          Custom Headline, Name, or Quote
                        </label>
                        <input
                          id="pdp-custom-text"
                          type="text"
                          maxLength={48}
                          value={customText}
                          onChange={(e) => {
                            setCustomText(e.target.value);
                            setViewMode('preview');
                          }}
                          placeholder="e.g. DESIGNED TO LAST or Happy Birthday Priya"
                          className="w-full px-3.5 py-2.5 text-sm bg-[#F7F5EE] border-2 border-[#111827]/30 rounded-lg text-[#111827] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1E40AF] focus:bg-white"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="pdp-custom-subtext"
                          className="block text-xs font-bold text-[#111827] mb-1.5"
                        >
                          Optional Second Line / Page-1 Dedication
                        </label>
                        <input
                          id="pdp-custom-subtext"
                          type="text"
                          maxLength={80}
                          value={subText}
                          onChange={(e) => {
                            setSubText(e.target.value);
                            setViewMode('preview');
                          }}
                          placeholder="e.g. For all the ideas ahead — Love, Dhruv"
                          className="w-full px-3.5 py-2.5 text-sm bg-[#F7F5EE] border-2 border-[#111827]/30 rounded-lg text-[#111827] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1E40AF] focus:bg-white"
                        />
                      </div>

                      <div>
                        <span className="block text-xs font-bold text-[#111827] mb-1.5">
                          Typography Style
                        </span>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {FONT_STYLE_OPTIONS.map((font) => (
                            <button
                              key={font.id}
                              type="button"
                              onClick={() => {
                                setFontStyle(font.id);
                                setViewMode('preview');
                              }}
                              className={`px-2.5 py-2 text-xs font-bold rounded-lg border-2 transition-colors whitespace-nowrap truncate cursor-pointer ${
                                fontStyle === font.id
                                  ? 'bg-[#172554] text-[#F7F5EE] border-[#111827]'
                                  : 'bg-[#F7F5EE] text-[#111827] border-[#111827]/20 hover:border-[#111827]'
                              }`}
                            >
                              {font.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <span className="block text-xs font-bold text-[#111827] mb-2">
                            Ink / Foil Color
                          </span>
                          <div className="flex items-center gap-2.5">
                            {PRINT_COLOR_OPTIONS.map((color) => (
                              <button
                                key={color.id}
                                type="button"
                                onClick={() => {
                                  setInkColor(color.id);
                                  setViewMode('preview');
                                }}
                                title={color.label}
                                aria-label={`Select ${color.label} ink`}
                                className={`w-7 h-7 rounded-full border-2 flex items-center justify-center transition-transform cursor-pointer ${
                                  inkColor === color.id
                                    ? 'ring-2 ring-offset-2 ring-[#1E40AF] scale-105 border-[#111827]'
                                    : 'border-[#CBD5E1]'
                                }`}
                                style={{ backgroundColor: color.hex }}
                              >
                                {inkColor === color.id && (
                                  <Check
                                    className={`w-3.5 h-3.5 ${
                                      color.id === 'chalk' ? 'text-[#111827]' : 'text-white'
                                    }`}
                                  />
                                )}
                              </button>
                            ))}
                          </div>
                        </div>

                        {product.placements && product.placements.length > 0 && (
                          <div>
                            <label
                              htmlFor="pdp-placement"
                              className="block text-xs font-bold text-[#111827] mb-1.5"
                            >
                              Print Placement
                            </label>
                            <select
                              id="pdp-placement"
                              value={placement}
                              onChange={(e) => {
                                setPlacement(e.target.value);
                                setViewMode('preview');
                              }}
                              className="w-full px-3 py-2 text-xs font-semibold bg-[#F7F5EE] border-2 border-[#111827]/30 rounded-lg text-[#111827] focus:outline-none focus:border-[#1E40AF]"
                            >
                              {product.placements.map((pl) => (
                                <option key={pl} value={pl}>
                                  {pl}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>

                      <div>
                        <span className="block text-xs font-bold text-[#111827] mb-1.5">
                          Upload Logo or Artwork (Optional PNG / JPG)
                        </span>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleFileUpload}
                          className="hidden"
                        />
                        {uploadedArtwork ? (
                          <div className="flex items-center justify-between gap-3 px-3 py-2 bg-[#F7F5EE] border-2 border-[#111827]/25 rounded-lg">
                            <span className="text-xs font-medium text-[#111827] truncate">
                              {uploadedFileName || 'Custom artwork attached'}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setUploadedArtwork(null);
                                setUploadedFileName(null);
                                if (fileInputRef.current) fileInputRef.current.value = '';
                              }}
                              className="inline-flex items-center gap-1 text-xs font-bold text-[#991B1B] hover:underline shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-[#111827] bg-[#F7F5EE] border-2 border-dashed border-[#111827]/40 hover:border-[#1E40AF] hover:bg-[#DBEAFE]/40 rounded-lg transition-colors cursor-pointer"
                          >
                            <Upload className="w-4 h-4" />
                            <span>Choose Image to Preview on Product</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Quantity Controls & Primary Purchase CTAs */}
              <div className="pt-4 border-t-2 border-[#111827]/12 space-y-4">
                {available ? (
                  <>
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="inline-flex items-center border-2 border-[#111827] rounded-xl bg-white overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                          aria-label="Decrease quantity"
                          className="w-9 h-10 flex items-center justify-center text-[#111827] hover:bg-[#F7F5EE] cursor-pointer"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={safeMaxStock}
                          value={effectiveQty}
                          onChange={(e) => {
                            const val = Math.max(
                              1,
                              Math.min(safeMaxStock, Math.floor(Number(e.target.value) || 1))
                            );
                            setQuantity(val);
                          }}
                          aria-label="Quantity"
                          className="w-16 text-center font-mono text-sm font-bold text-[#111827] tabular-nums focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setQuantity((q) => Math.min(safeMaxStock, q + 1))
                          }
                          aria-label="Increase quantity"
                          className="w-9 h-10 flex items-center justify-center text-[#111827] hover:bg-[#F7F5EE] cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>

                      {quickQtyPresets.length > 1 && (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {quickQtyPresets.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setQuantity(preset)}
                              className={`px-2.5 py-1 text-[11px] font-mono font-bold rounded-full border-2 cursor-pointer transition-colors ${
                                effectiveQty === preset
                                  ? 'bg-[#172554] text-[#D9F238] border-[#111827]'
                                  : 'bg-white text-[#111827] border-[#111827]/25 hover:border-[#111827]'
                              }`}
                            >
                              ×{preset}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3">
                      <button
                        type="button"
                        onClick={handleAdd}
                        className="tactile-btn sm:flex-1 sm:min-w-[180px] min-h-[46px] px-5 inline-flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-wider text-[#F7F5EE] bg-[#172554] hover:bg-[#0F766E] rounded-full cursor-pointer"
                      >
                        {addedFeedback ? (
                          <>
                            <Check className="w-4 h-4 shrink-0" />
                            <span>Added to Store Cart</span>
                          </>
                        ) : (
                          <>
                            <ShoppingBag className="w-4 h-4 shrink-0" />
                            <span>Add to Cart · {formatINR(bulk.totalPrice)}</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleDirectBuy}
                        className="tactile-btn-lime min-h-[46px] px-6 text-xs font-bold uppercase tracking-wider text-[#111827] bg-[#D9F238] hover:bg-[#E5D4FF] rounded-full whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Buy Now
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="p-4 bg-[#FEF2F2] border-2 border-[#B91C1C] rounded-xl text-sm text-[#991B1B] font-semibold">
                    This item is currently out of stock. Check back soon or explore similar items in this store.
                  </div>
                )}

                {/* Delivery & Assurance Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#475569] pt-1">
                  <div className="flex items-start gap-2.5">
                    <Truck className="w-4 h-4 text-[#172554] shrink-0 mt-0.5" />
                    <span>
                      Same-day Gwalior / Est. pan-India by{' '}
                      <strong className="text-[#111827]">
                        {getEstimatedDeliveryDate(product.customizable ? 4 : 3)}
                      </strong>
                      .
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
                    <span>
                      GST invoice, UPI &amp; COD available. {returnWindowDays}-day replacement.
                    </span>
                  </div>
                </div>
              </div>

              {/* Verified Customer Photo Reviews */}
              <div className="pt-5 border-t-2 border-[#111827]/12 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-[#111827]">
                    Verified Customer Reviews ({visibleReviews.length})
                  </h3>
                  {onAddReview && (
                    <button
                      type="button"
                      onClick={() => setReviewFormOpen((prev) => !prev)}
                      className="px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-[#111827] bg-white hover:bg-[#D9F238] border-2 border-[#111827] rounded-full transition-colors cursor-pointer"
                    >
                      {reviewFormOpen ? 'Cancel' : 'Write a Photo Review'}
                    </button>
                  )}
                </div>

                {reviewSubmitted && (
                  <p className="text-xs font-bold text-[#0F766E] bg-[#F0FDFA] border-2 border-[#0F766E] rounded-xl px-3 py-2">
                    Thank you! Your review has been published to True Colors.
                  </p>
                )}

                {reviewFormOpen && onAddReview && (
                  <form
                    onSubmit={handleSubmitReview}
                    className="bg-white border-2 border-[#111827] rounded-xl p-4 space-y-3 shadow-[3px_3px_0px_#111827]"
                  >
                    <div>
                      <span className="block text-xs font-bold text-[#111827] mb-1.5">
                        Your Rating
                      </span>
                      <div className="flex items-center gap-1.5">
                        {[1, 2, 3, 4, 5].map((starVal) => (
                          <button
                            key={starVal}
                            type="button"
                            onClick={() => setReviewRating(starVal)}
                            aria-label={`Rate ${starVal} out of 5`}
                            className="p-1 cursor-pointer"
                          >
                            <Star
                              className={`w-5 h-5 transition-colors ${
                                starVal <= reviewRating
                                  ? 'fill-[#0F766E] text-[#0F766E]'
                                  : 'text-[#CBD5E1]'
                              }`}
                            />
                          </button>
                        ))}
                        <span className="ml-1 font-mono text-xs font-bold text-[#111827]">
                          {reviewRating}.0 / 5
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="rev-author"
                          className="block text-xs font-bold text-[#111827] mb-1"
                        >
                          Your Name *
                        </label>
                        <input
                          id="rev-author"
                          type="text"
                          required
                          value={reviewAuthor}
                          onChange={(e) => setReviewAuthor(e.target.value)}
                          placeholder="e.g. Rohan Deshmukh"
                          className="w-full px-3 py-2 text-xs bg-[#F7F5EE] border-2 border-[#111827] rounded-lg text-[#111827] focus:outline-none focus:bg-white"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="rev-city"
                          className="block text-xs font-bold text-[#111827] mb-1"
                        >
                          City
                        </label>
                        <input
                          id="rev-city"
                          type="text"
                          value={reviewCity}
                          onChange={(e) => setReviewCity(e.target.value)}
                          placeholder="e.g. Gwalior, Bhopal"
                          className="w-full px-3 py-2 text-xs bg-[#F7F5EE] border-2 border-[#111827] rounded-lg text-[#111827] focus:outline-none focus:bg-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="rev-comment"
                        className="block text-xs font-bold text-[#111827] mb-1"
                      >
                        Your Review *
                      </label>
                      <textarea
                        id="rev-comment"
                        rows={3}
                        required
                        maxLength={320}
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        placeholder="Share how the paper quality, print finish, or gift hamper turned out..."
                        className="w-full px-3 py-2 text-xs bg-[#F7F5EE] border-2 border-[#111827] rounded-lg text-[#111827] focus:outline-none focus:bg-white"
                      />
                    </div>

                    {/* Photo Attachment for Customer Reviews */}
                    <div>
                      <span className="block text-xs font-bold text-[#111827] mb-1.5">
                        Attach Product Photos (Optional · up to 2 photos)
                      </span>
                      <input
                        ref={reviewPhotoInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        onChange={handleReviewPhotosUpload}
                        className="hidden"
                      />
                      <div className="flex flex-wrap items-center gap-2.5">
                        {reviewPhotos.map((src, idx) => (
                          <div
                            key={idx}
                            className="relative w-16 h-16 rounded-lg overflow-hidden border-2 border-[#111827]"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={src}
                              alt={`Review attachment ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setReviewPhotos((prev) => prev.filter((_, i) => i !== idx))
                              }
                              aria-label="Remove review photo"
                              className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-[#111827] text-white flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}

                        {reviewPhotos.length < 2 && (
                          <button
                            type="button"
                            onClick={() => reviewPhotoInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-[#F7F5EE] border-2 border-dashed border-[#111827]/50 hover:border-[#1E40AF] rounded-lg cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>Add Photo</span>
                          </button>
                        )}
                      </div>
                      {reviewPhotoError && (
                        <p className="text-[11px] font-bold text-[#B91C1C] mt-1">
                          {reviewPhotoError}
                        </p>
                      )}
                    </div>

                    <button
                      type="submit"
                      className="tactile-btn px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#F7F5EE] bg-[#172554] hover:bg-[#0F766E] rounded-full cursor-pointer"
                    >
                      Publish Review
                    </button>
                  </form>
                )}

                {visibleReviews.length > 0 ? (
                  <div className="space-y-4">
                    {visibleReviews.map((rev) => (
                      <div
                        key={rev.id}
                        className="pb-4 border-b border-[#111827]/12 last:border-b-0 last:pb-0"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-[#111827]">
                            {rev.author} ·{' '}
                            <span className="font-normal text-[#475569]">{rev.role}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 text-[#0F766E] font-mono font-bold shrink-0">
                            <Star className="w-3 h-3 fill-[#0F766E] text-[#0F766E]" />
                            {rev.rating.toFixed(1)}
                            <span className="text-[#64748B] font-sans font-normal ml-1">
                              · {rev.date}
                            </span>
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">
                          {rev.comment}
                        </p>
                        {rev.photos && rev.photos.length > 0 && (
                          <div className="mt-2.5 flex items-center gap-2">
                            {rev.photos.map((photoSrc, pIdx) => (
                              <button
                                key={pIdx}
                                type="button"
                                onClick={() => setLightboxPhoto(photoSrc)}
                                className="w-16 h-16 rounded-lg overflow-hidden border-2 border-[#111827] hover:scale-105 transition-transform cursor-pointer"
                                aria-label={`View customer photo ${pIdx + 1}`}
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={photoSrc}
                                  alt={`Customer review by ${rev.author}`}
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#64748B]">
                    No reviews yet for this item. Be the first buyer to upload a photo &amp; review!
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Lightbox for Customer Review Photos */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-[60] bg-[#111827]/85 flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div className="relative max-w-2xl max-h-[85vh]">
            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              aria-label="Close photo preview"
              className="absolute -top-3 -right-3 w-9 h-9 rounded-full bg-[#D9F238] text-[#111827] border-2 border-[#111827] flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxPhoto}
              alt="Customer review photo enlarged"
              className="max-w-full max-h-[82vh] rounded-2xl border-2 border-[#F7F5EE] object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProductDetailModal(props: ProductDetailModalProps) {
  if (!props.product) return null;
  return (
    <ProductDetailModalContent
      key={props.product.id}
      product={props.product}
      returnWindowDays={props.returnWindowDays}
      customerProfile={props.customerProfile}
      onClose={props.onClose}
      onAddToCart={props.onAddToCart}
      onBuyNow={props.onBuyNow}
      onAddReview={props.onAddReview}
    />
  );
}
