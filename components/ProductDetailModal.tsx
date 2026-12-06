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
  ShoppingBag,
  Camera,
  Heart,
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
  isWishlisted?: boolean;
  onToggleWishlist?: (productId: string) => void;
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

type DetailTab = 'specs' | 'bulk' | 'reviews';

function ProductDetailModalContent({
  product,
  returnWindowDays = 7,
  customerProfile,
  isWishlisted = false,
  onToggleWishlist,
  onClose,
  onAddToCart,
  onBuyNow,
  onAddReview,
}: {
  product: Product;
  returnWindowDays?: number;
  customerProfile?: UnifiedCustomerProfile | null;
  isWishlisted?: boolean;
  onToggleWishlist?: (productId: string) => void;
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
  const [activeTab, setActiveTab] = useState<DetailTab>('specs');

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/70 p-0 sm:p-4 lg:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-modal-title"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[960px] h-[100dvh] sm:h-auto sm:max-h-[90vh] bg-[#F7F5EE] sm:rounded-2xl border-0 sm:border-2 border-[#111827] sm:shadow-[8px_8px_0px_#111827] overflow-hidden flex flex-col"
      >
        {/* Minimal Modal Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b-2 border-[#111827] bg-white shrink-0">
          <p className="text-xs font-semibold text-[#475569] truncate">
            {product.departmentLabel} / {product.subcategory}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            {onToggleWishlist && (
              <button
                type="button"
                onClick={() => onToggleWishlist(product.id)}
                aria-pressed={isWishlisted}
                aria-label={
                  isWishlisted
                    ? `Remove ${product.name} from wishlist`
                    : `Add ${product.name} to wishlist`
                }
                className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-full border-2 border-[#111827] text-xs font-bold transition-colors cursor-pointer ${
                  isWishlisted
                    ? 'bg-[#F5C6D6] text-[#B91C1C]'
                    : 'bg-[#F7F5EE] hover:bg-[#F5C6D6] text-[#111827]'
                }`}
              >
                <Heart
                  className={`w-4 h-4 ${
                    isWishlisted ? 'fill-[#B91C1C] text-[#B91C1C]' : 'text-[#111827]'
                  }`}
                />
                <span className="hidden sm:inline">
                  {isWishlisted ? 'Saved' : 'Save'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close product details"
              className="w-9 h-9 rounded-full border-2 border-[#111827] bg-[#F7F5EE] flex items-center justify-center text-[#111827] hover:bg-[#D9F238] transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-7 space-y-7">
          {/* Primary Contiguous Purchase Module */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Left Media (5 cols) */}
            <div className="lg:col-span-5 space-y-3">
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
                <div className="relative w-full aspect-[4/3] bg-white rounded-xl overflow-hidden border border-[#CBD5E1]">
                  <SafeProductImage
                    src={product.image}
                    alt={product.name}
                    className="object-cover"
                    sizes="(max-width: 1024px) 100vw, 42vw"
                  />
                </div>
              )}

              {product.customizable && (
                <div className="flex items-center gap-1 p-1 bg-white border border-[#CBD5E1] rounded-lg w-fit">
                  <button
                    type="button"
                    onClick={() => {
                      setEnableCustomization(true);
                      setViewMode('preview');
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      viewMode === 'preview' && enableCustomization
                        ? 'bg-[#172554] text-[#F7F5EE]'
                        : 'text-[#475569] hover:text-[#111827]'
                    }`}
                  >
                    Live Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('studio')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      viewMode === 'studio' || !enableCustomization
                        ? 'bg-[#172554] text-[#F7F5EE]'
                        : 'text-[#475569] hover:text-[#111827]'
                    }`}
                  >
                    Product Photo
                  </button>
                </div>
              )}
            </div>

            {/* Right Clean Purchase Controls (7 cols) */}
            <div className="lg:col-span-7 space-y-5">
              <div>
                <h2
                  id="pdp-modal-title"
                  className="font-display text-2xl sm:text-3xl font-extrabold text-[#111827] tracking-tight leading-tight [text-wrap:balance]"
                >
                  {product.name}
                </h2>

                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#475569]">
                  {visibleReviews.length > 0 ? (
                    <>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#111827] tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-[#0F766E] text-[#0F766E]" />
                        {product.rating.toFixed(1)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {visibleReviews.length} {visibleReviews.length === 1 ? 'review' : 'reviews'}
                      </span>
                    </>
                  ) : (
                    <span className="font-medium text-[#64748B]">No reviews yet</span>
                  )}
                  <span aria-hidden="true">·</span>
                  {!available ? (
                    <span className="text-[#B91C1C] font-semibold">Out of stock</span>
                  ) : lowStock ? (
                    <span className="text-[#B45309] font-semibold tabular-nums">
                      Only {product.stockCount} left
                    </span>
                  ) : (
                    <span className="text-[#0F766E] font-semibold">In stock</span>
                  )}
                </div>

                {/* Clean Single-Row Price */}
                <div className="mt-4 flex flex-wrap items-baseline gap-2.5">
                  <span className="font-mono text-2xl sm:text-3xl font-bold text-[#111827] tabular-nums">
                    {formatINR(bulk.effectiveUnitPrice)}
                  </span>
                  {product.unitLabel && (
                    <span className="text-xs font-mono text-[#64748B]">
                      / {product.unitLabel}
                    </span>
                  )}
                  {bulk.discountPercent > 0 ? (
                    <span className="text-xs font-semibold text-[#0F766E]">
                      Bulk {bulk.discountPercent}% off
                    </span>
                  ) : (
                    <>
                      {product.originalPrice && (
                        <span className="font-mono text-sm text-[#64748B] line-through tabular-nums">
                          {formatINR(product.originalPrice)}
                        </span>
                      )}
                      {discountPct !== null && discountPct > 0 && (
                        <span className="text-xs font-semibold text-[#0F766E]">
                          {discountPct}% off
                        </span>
                      )}
                    </>
                  )}
                  <span className="text-xs text-[#64748B]">Incl. GST</span>
                </div>

                <p className="mt-2.5 text-sm leading-relaxed text-[#475569]">
                  {product.shortDescription}
                </p>
              </div>

              {/* Variant Selector */}
              <div className="pt-4 border-t border-[#111827]/12">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-[#334155]">
                    {product.variants.label}
                  </span>
                  <span className="text-xs font-medium text-[#64748B]">{selectedVariant}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {product.variants.options.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setSelectedVariant(opt)}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-lg border-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        selectedVariant === opt
                          ? 'bg-[#172554] text-[#F7F5EE] border-[#111827]'
                          : 'bg-white text-[#111827] border-[#CBD5E1] hover:border-[#111827]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Personalization (Shown cleanly only when customizable) */}
              {product.customizable && (
                <div className="pt-4 border-t border-[#111827]/12 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-bold text-[#111827]">
                      Personalize Item
                      {product.customizationFee ? (
                        <span className="font-normal text-[#475569]">
                          {' '}
                          (+{formatINR(product.customizationFee)})
                        </span>
                      ) : null}
                    </span>
                    {product.department === 'stationery' && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = !enableCustomization;
                          setEnableCustomization(next);
                          setViewMode(next ? 'preview' : 'studio');
                        }}
                        className="text-xs font-semibold text-[#1E40AF] hover:underline cursor-pointer"
                      >
                        {enableCustomization ? 'Remove custom text' : '+ Add custom text'}
                      </button>
                    )}
                  </div>

                  {enableCustomization && (
                    <div className="bg-white border border-[#CBD5E1] rounded-xl p-4 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="pdp-custom-text"
                            className="block text-xs font-medium text-[#334155] mb-1"
                          >
                            Name / Headline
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
                            placeholder="e.g. Priya Sharma"
                            className="w-full px-3 py-2 text-xs bg-[#F7F5EE] border border-[#CBD5E1] rounded-lg text-[#111827] focus:outline-none focus:border-[#172554] focus:bg-white"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="pdp-custom-subtext"
                            className="block text-xs font-medium text-[#334155] mb-1"
                          >
                            Second Line (Optional)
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
                            placeholder="Optional dedication"
                            className="w-full px-3 py-2 text-xs bg-[#F7F5EE] border border-[#CBD5E1] rounded-lg text-[#111827] focus:outline-none focus:border-[#172554] focus:bg-white"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-1.5">
                          {FONT_STYLE_OPTIONS.map((font) => (
                            <button
                              key={font.id}
                              type="button"
                              onClick={() => {
                                setFontStyle(font.id);
                                setViewMode('preview');
                              }}
                              className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-md border cursor-pointer ${
                                fontStyle === font.id
                                  ? 'bg-[#172554] text-white border-[#172554]'
                                  : 'bg-[#F7F5EE] text-[#111827] border-[#CBD5E1]'
                              }`}
                            >
                              {font.label}
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center gap-2">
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
                              className={`w-6 h-6 rounded-full border-2 flex items-center justify-center cursor-pointer ${
                                inkColor === color.id
                                  ? 'ring-2 ring-offset-1 ring-[#172554] border-[#111827]'
                                  : 'border-[#CBD5E1]'
                              }`}
                              style={{ backgroundColor: color.hex }}
                            >
                              {inkColor === color.id && (
                                <Check
                                  className={`w-3 h-3 ${
                                    color.id === 'chalk' ? 'text-[#111827]' : 'text-white'
                                  }`}
                                />
                              )}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                        {product.placements && product.placements.length > 0 && (
                          <div>
                            <label
                              htmlFor="pdp-placement"
                              className="block text-xs font-medium text-[#334155] mb-1"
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
                              className="w-full px-3 py-2 text-xs bg-[#F7F5EE] border border-[#CBD5E1] rounded-lg text-[#111827] focus:outline-none focus:border-[#172554]"
                            >
                              {product.placements.map((pl) => (
                                <option key={pl} value={pl}>
                                  {pl}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div>
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={handleFileUpload}
                            className="hidden"
                          />
                          {uploadedArtwork ? (
                            <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#F7F5EE] border border-[#CBD5E1] rounded-lg text-xs">
                              <span className="truncate text-[#111827]">
                                {uploadedFileName || 'Artwork attached'}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setUploadedArtwork(null);
                                  setUploadedFileName(null);
                                  if (fileInputRef.current) fileInputRef.current.value = '';
                                }}
                                aria-label="Remove artwork"
                                className="text-[#B91C1C] cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#111827] bg-[#F7F5EE] border border-dashed border-[#94A3B8] hover:border-[#172554] rounded-lg cursor-pointer"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>Upload Logo / Photo</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Quantity & Focused Action Buttons */}
              <div className="pt-4 border-t border-[#111827]/12 space-y-4">
                {available ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3">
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
                          className="w-14 text-center font-mono text-sm font-bold text-[#111827] tabular-nums focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setQuantity((q) => Math.min(safeMaxStock, q + 1))}
                          aria-label="Increase quantity"
                          className="w-9 h-10 flex items-center justify-center text-[#111827] hover:bg-[#F7F5EE] cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>

                      {bulk.nextSlab && bulk.nextSlab.minQty <= safeMaxStock ? (
                        <button
                          type="button"
                          onClick={() => setQuantity(bulk.nextSlab!.minQty)}
                          className="text-xs font-semibold text-[#0F766E] hover:underline cursor-pointer"
                        >
                          Buy {bulk.nextSlab.minQty}+ to save {bulk.nextSlab.discountPercent}% →
                        </button>
                      ) : bulk.totalSavings > 0 ? (
                        <span className="text-xs font-semibold text-[#0F766E] font-mono tabular-nums">
                          Saving {formatINR(bulk.totalSavings)}
                        </span>
                      ) : null}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={handleDirectBuy}
                        className="tactile-btn min-h-[46px] px-5 text-xs font-bold text-[#F7F5EE] bg-[#172554] hover:bg-[#0F766E] rounded-full cursor-pointer"
                      >
                        Order Now · {formatINR(bulk.totalPrice)}
                      </button>

                      <button
                        type="button"
                        onClick={handleAdd}
                        className="tactile-btn-lime min-h-[46px] px-5 inline-flex items-center justify-center gap-2 text-xs font-bold text-[#111827] bg-[#D9F238] hover:bg-white rounded-full cursor-pointer"
                      >
                        {addedFeedback ? (
                          <>
                            <Check className="w-4 h-4 shrink-0" />
                            <span>Added to Cart</span>
                          </>
                        ) : (
                          <>
                            <ShoppingBag className="w-4 h-4 shrink-0" />
                            <span>Add to Cart</span>
                          </>
                        )}
                      </button>
                    </div>
                  </>
                ) : (
                  <div
                    role="alert"
                    className="p-3.5 rounded-xl bg-[#FEF2F2] border-2 border-[#DC2626] text-xs sm:text-sm text-[#991B1B]"
                  >
                    <p className="font-extrabold">Currently Out of Stock</p>
                    <p className="mt-0.5 text-xs text-[#7F1D1D]">
                      This item is temporarily unavailable and cannot be ordered right now. Check back soon or explore similar products in our store.
                    </p>
                  </div>
                )}

                <p className="text-xs text-[#64748B]">
                  GST invoice included · Direct UPI (0% fee) &amp; COD · {returnWindowDays}-day replacement
                </p>
              </div>
            </div>
          </div>

          {/* Clean Tabbed Secondary Details (Specs, Bulk Rates, Reviews) */}
          <div className="pt-5 border-t border-[#111827]/15">
            <div
              role="tablist"
              aria-label="Product details tabs"
              className="inline-flex items-center gap-1 p-1 bg-white border border-[#CBD5E1] rounded-lg mb-4"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'specs'}
                onClick={() => setActiveTab('specs')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'specs'
                    ? 'bg-[#172554] text-white'
                    : 'text-[#475569] hover:text-[#111827]'
                }`}
              >
                Details &amp; Specs
              </button>
              {slabs.length > 0 && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'bulk'}
                  onClick={() => setActiveTab('bulk')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    activeTab === 'bulk'
                      ? 'bg-[#172554] text-white'
                      : 'text-[#475569] hover:text-[#111827]'
                  }`}
                >
                  Bulk Rates
                </button>
              )}
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'reviews'}
                onClick={() => setActiveTab('reviews')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'reviews'
                    ? 'bg-[#172554] text-white'
                    : 'text-[#475569] hover:text-[#111827]'
                }`}
              >
                Reviews ({visibleReviews.length})
              </button>
            </div>

            {activeTab === 'specs' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-sm">
                <p className="lg:col-span-6 text-[#475569] leading-relaxed">
                  {product.description}
                </p>
                <dl className="lg:col-span-6 divide-y divide-[#111827]/10">
                  {product.specs.map((spec) => (
                    <div key={spec.label} className="py-2 first:pt-0 flex justify-between gap-4">
                      <dt className="text-[#64748B] shrink-0">{spec.label}</dt>
                      <dd className="text-[#111827] font-semibold text-right">{spec.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            {activeTab === 'bulk' && slabs.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                      className={`p-3.5 rounded-xl border-2 text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                        isCurrentSlab
                          ? 'bg-[#D9F238] border-[#111827] text-[#111827]'
                          : 'bg-white border-[#CBD5E1] hover:border-[#111827] text-[#111827]'
                      }`}
                    >
                      <p className="font-mono text-sm font-bold">
                        {slab.minQty}+ {product.unitLabel ? `${product.unitLabel}s` : 'units'}
                      </p>
                      <p className="font-mono text-xs font-bold text-[#0F766E] mt-1">
                        {formatINR(slabUnit)} each · {slab.discountPercent}% off
                      </p>
                      {slab.label && (
                        <p className="text-xs text-[#475569] mt-0.5 truncate">{slab.label}</p>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {activeTab === 'reviews' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-[#475569]">
                    Verified buyer feedback for {product.name}
                  </p>
                  {onAddReview && (
                    <button
                      type="button"
                      onClick={() => setReviewFormOpen((prev) => !prev)}
                      className="px-3.5 py-1.5 text-xs font-semibold text-[#111827] bg-white hover:bg-[#D9F238] border border-[#111827] rounded-full cursor-pointer"
                    >
                      {reviewFormOpen ? 'Cancel' : 'Write a Review'}
                    </button>
                  )}
                </div>

                {reviewSubmitted && (
                  <p className="text-xs font-semibold text-[#0F766E]">
                    Thank you! Your review is now live.
                  </p>
                )}

                {reviewFormOpen && onAddReview && (
                  <form
                    onSubmit={handleSubmitReview}
                    className="bg-white border border-[#CBD5E1] rounded-xl p-4 space-y-3"
                  >
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((starVal) => (
                        <button
                          key={starVal}
                          type="button"
                          onClick={() => setReviewRating(starVal)}
                          aria-label={`Rate ${starVal} out of 5`}
                          className="p-0.5 cursor-pointer"
                        >
                          <Star
                            className={`w-5 h-5 ${
                              starVal <= reviewRating
                                ? 'fill-[#0F766E] text-[#0F766E]'
                                : 'text-[#CBD5E1]'
                            }`}
                          />
                        </button>
                      ))}
                      <span className="ml-1 font-mono text-xs font-semibold text-[#111827]">
                        {reviewRating}.0 / 5
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        value={reviewAuthor}
                        onChange={(e) => setReviewAuthor(e.target.value)}
                        placeholder="Your name *"
                        aria-label="Your name"
                        className="w-full px-3 py-2 text-xs bg-[#F7F5EE] border border-[#CBD5E1] rounded-lg text-[#111827]"
                      />
                      <input
                        type="text"
                        value={reviewCity}
                        onChange={(e) => setReviewCity(e.target.value)}
                        placeholder="City (e.g. Gwalior)"
                        aria-label="City"
                        className="w-full px-3 py-2 text-xs bg-[#F7F5EE] border border-[#CBD5E1] rounded-lg text-[#111827]"
                      />
                    </div>

                    <textarea
                      rows={3}
                      required
                      maxLength={320}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Share your feedback..."
                      aria-label="Your review"
                      className="w-full px-3 py-2 text-xs bg-[#F7F5EE] border border-[#CBD5E1] rounded-lg text-[#111827]"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <input
                          ref={reviewPhotoInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          multiple
                          onChange={handleReviewPhotosUpload}
                          className="hidden"
                        />
                        {reviewPhotos.map((src, idx) => (
                          <div
                            key={idx}
                            className="relative w-11 h-11 rounded-lg overflow-hidden border border-[#111827]"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={src}
                              alt={`Review attachment ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setReviewPhotos((prev) => prev.filter((_, i) => i !== idx))
                              }
                              aria-label="Remove review photo"
                              className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-[#111827] text-white flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        ))}
                        {reviewPhotos.length < 2 && (
                          <button
                            type="button"
                            onClick={() => reviewPhotoInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#F7F5EE] border border-dashed border-[#94A3B8] rounded-lg cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>Add Photo</span>
                          </button>
                        )}
                      </div>

                      <button
                        type="submit"
                        className="tactile-btn px-4 py-2 text-xs font-bold text-[#F7F5EE] bg-[#172554] hover:bg-[#0F766E] rounded-full cursor-pointer"
                      >
                        Publish Review
                      </button>
                    </div>

                    {reviewPhotoError && (
                      <p className="text-xs text-[#B91C1C]">{reviewPhotoError}</p>
                    )}
                  </form>
                )}

                {visibleReviews.length > 0 ? (
                  <div className="divide-y divide-[#111827]/10">
                    {visibleReviews.map((rev) => (
                      <div key={rev.id} className="py-3 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#111827]">
                            {rev.author} · <span className="font-normal text-[#64748B]">{rev.role}</span>
                          </span>
                          <span className="font-mono text-[#0F766E] font-semibold shrink-0">
                            {rev.rating.toFixed(1)} ★ ·{' '}
                            <span className="text-[#64748B] font-sans font-normal">{rev.date}</span>
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-[#475569] leading-relaxed">{rev.comment}</p>
                        {rev.photos && rev.photos.length > 0 && (
                          <div className="mt-2 flex items-center gap-2">
                            {rev.photos.map((photoSrc, pIdx) => (
                              <button
                                key={pIdx}
                                type="button"
                                onClick={() => setLightboxPhoto(photoSrc)}
                                className="w-14 h-14 rounded-lg overflow-hidden border border-[#111827] cursor-pointer"
                                aria-label={`View customer photo ${pIdx + 1}`}
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={photoSrc}
                                  alt={`Customer review by ${rev.author}`}
                                  referrerPolicy="no-referrer"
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
                  <p className="text-xs text-[#64748B]">No reviews yet for this item.</p>
                )}
              </div>
            )}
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
              referrerPolicy="no-referrer"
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
