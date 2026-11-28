'use client';

import { useState, useEffect } from 'react';
import {
  X,
  Minus,
  Plus,
  Trash2,
  Gift,
  ArrowLeft,
  CheckCircle2,
  QrCode,
  Banknote,
  ShoppingBag,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import SafeProductImage from './SafeProductImage';
import UpiQrPaymentBox from './UpiQrPaymentBox';
import {
  DEFAULT_DESIGN_CONFIG,
  FONT_STYLE_OPTIONS,
  ORDER_STAGES,
  PRINT_COLOR_OPTIONS,
  calculateBulkPricing,
  formatINR,
  getEstimatedDeliveryDate,
  getProductBulkSlabs,
  type CartItem,
  type Department,
  type OrderRecord,
  type StorefrontDesignConfig,
} from '@/lib/catalog';
import type { UnifiedCustomerProfile } from '@/lib/store-client';

interface CartCheckoutDrawerProps {
  isOpen: boolean;
  initialStep?: 'cart' | 'checkout';
  storeKey?: Department;
  storeName?: string;
  items: CartItem[];
  savedProfile?: Partial<UnifiedCustomerProfile> | null;
  designConfig?: StorefrontDesignConfig;
  onClose: () => void;
  onUpdateQty: (cartItemId: string, delta: number) => void;
  onRemoveItem: (cartItemId: string) => void;
  onPlaceOrder: (order: OrderRecord) => void;
  onOpenTracker: (orderId: string) => void;
  onOpenMyOrders: () => void;
}

const SHIPPING_FEE = 99;
const GIFT_WRAP_FEE = 99;

function generateOrderId(storeKey?: Department): string {
  const prefix =
    storeKey === 'stationery'
      ? 'TC-STN'
      : storeKey === 'printing'
        ? 'TC-PRT'
        : storeKey === 'gifts'
          ? 'TC-GFT'
          : 'TC-2026';
  const suffix = String(Date.now()).slice(-4);
  return `${prefix}-${suffix}`;
}

function getEffectiveItemPricing(item: CartItem) {
  const customFee =
    item.customization && item.product.customizationFee
      ? item.product.customizationFee
      : 0;
  const baseUnit = item.product.price + customFee;
  const slabs = getProductBulkSlabs(item.product);
  const bulk = calculateBulkPricing(baseUnit, item.quantity, slabs);
  return {
    baseUnit,
    unitPrice: bulk.effectiveUnitPrice,
    lineTotal: bulk.totalPrice,
    savings: bulk.totalSavings,
    discountPct: bulk.discountPercent,
  };
}

function CartDrawerContent({
  initialStep,
  storeKey,
  storeName,
  items,
  savedProfile,
  designConfig = DEFAULT_DESIGN_CONFIG,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onPlaceOrder,
  onOpenTracker,
  onOpenMyOrders,
}: Omit<CartCheckoutDrawerProps, 'isOpen'>) {
  const [step, setStep] = useState<'cart' | 'checkout' | 'confirmed'>(
    items.length === 0 ? 'cart' : initialStep ?? 'cart'
  );
  const [giftWrap, setGiftWrap] = useState(false);
  const [addGiftNote, setAddGiftNote] = useState(false);
  const [giftNoteText, setGiftNoteText] = useState('');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null);
  const [promoError, setPromoError] = useState('');

  // Checkout customer form (pre-filled from unified single customer login)
  const [fullName, setFullName] = useState(savedProfile?.fullName ?? '');
  const [phone, setPhone] = useState(savedProfile?.phone ?? '');
  const [address, setAddress] = useState(savedProfile?.address ?? '');
  const [city, setCity] = useState(savedProfile?.city ?? '');
  const [pinCode, setPinCode] = useState(savedProfile?.pinCode ?? '');
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'cod'>('upi');
  const [draftOrderId] = useState<string>(() => generateOrderId(storeKey));
  const [upiUtr, setUpiUtr] = useState('');
  const [upiProofImage, setUpiProofImage] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const freeShippingThreshold = designConfig.freeShippingAbove || 999;
  const checkoutPaused = !designConfig.shopOpen && designConfig.pauseCheckoutWhenClosed;

  const subtotal = items.reduce((sum, item) => {
    return sum + getEffectiveItemPricing(item).lineTotal;
  }, 0);

  const totalBulkSavings = items.reduce((sum, item) => {
    return sum + getEffectiveItemPricing(item).savings;
  }, 0);

  const discount = appliedPromo === 'WELCOME10' ? Math.round(subtotal * 0.1) : 0;
  const shipping = subtotal === 0 || subtotal >= freeShippingThreshold ? 0 : SHIPPING_FEE;
  const wrapCost = giftWrap && items.length > 0 ? GIFT_WRAP_FEE : 0;
  const total = Math.max(0, subtotal - discount + shipping + wrapCost);
  const amountToFreeShipping = Math.max(0, freeShippingThreshold - subtotal);

  // Inclusive 12% GST breakdown for Indian tax invoice
  const taxableValue = Math.round(total / 1.12);
  const gstAmount = Math.max(0, total - taxableValue);

  const headerAccent =
    storeKey === 'printing'
      ? 'bg-[#0F766E] text-[#F7F5EE]'
      : storeKey === 'gifts'
        ? 'bg-[#701A75] text-[#F7F5EE]'
        : 'bg-[#D9F238] text-[#111827]';

  const handleApplyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    const code = promoInput.trim().toUpperCase();
    if (code === 'WELCOME10') {
      setAppliedPromo('WELCOME10');
      setPromoError('');
    } else {
      setPromoError('Try code WELCOME10 for 10% off your order.');
    }
  };

  const handleCheckoutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (checkoutPaused) {
      setFormError(
        designConfig.closedNotice ||
          'True Colors is currently closed for new orders. Please check back soon.'
      );
      return;
    }
    if (!fullName.trim() || !phone.trim() || !address.trim() || !city.trim() || !pinCode.trim()) {
      setFormError('Please fill in all delivery fields to complete your order.');
      return;
    }
    if (pinCode.trim().length < 5) {
      setFormError('Please enter a valid 6-digit Indian PIN code.');
      return;
    }

    const cleanUtr = upiUtr.replace(/\D/g, '');
    if (paymentMethod === 'upi' && cleanUtr.length !== 12) {
      setFormError(
        'Please complete the UPI payment and enter your 12-digit UTR / UPI reference number.'
      );
      return;
    }

    const orderId = draftOrderId;
    const isUpi = paymentMethod === 'upi';

    const newOrder: OrderRecord = {
      orderId,
      storeKey,
      placedAt: new Date().toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
      estimatedDelivery: getEstimatedDeliveryDate(3),
      statusStep: 1,
      statusLabel: isUpi
        ? 'Order Placed — Waiting for Shopkeeper UPI Approval'
        : ORDER_STAGES[0].statusLabel,
      paymentMethod,
      paymentStatus: isUpi ? 'pending_verification' : 'cod_due',
      upiUtr: isUpi ? cleanUtr : undefined,
      upiProofImage: isUpi && upiProofImage ? upiProofImage : undefined,
      giftWrap,
      giftNote: addGiftNote && giftNoteText.trim() ? giftNoteText.trim() : undefined,
      subtotal,
      discount,
      shipping,
      total,
      gstBreakdown: {
        taxableValue,
        gstRate: 12,
        gstAmount,
      },
      customer: {
        fullName: fullName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        city: city.trim(),
        pinCode: pinCode.trim(),
      },
      items: items.map((item) => {
        const pricing = getEffectiveItemPricing(item);
        let customSummary: string | undefined;
        if (item.customization) {
          const fontLabel =
            FONT_STYLE_OPTIONS.find((f) => f.id === item.customization?.fontStyle)?.label ??
            'Serif';
          const inkLabel =
            PRINT_COLOR_OPTIONS.find((c) => c.id === item.customization?.inkColor)?.label ??
            'Ink';
          customSummary = `Text: "${item.customization.customText}"${
            item.customization.subText ? ` / "${item.customization.subText}"` : ''
          } · ${fontLabel} · ${inkLabel} · ${item.customization.placement}${
            item.customization.uploadedFileName
              ? ` · Artwork: ${item.customization.uploadedFileName}`
              : ''
          }`;
        }
        return {
          productId: item.product.id,
          name: item.product.name,
          variant: item.variant,
          quantity: item.quantity,
          unitPrice: pricing.unitPrice,
          customSummary,
        };
      }),
    };

    setConfirmedOrder(newOrder);
    onPlaceOrder(newOrder);
    setStep('confirmed');
    setFormError('');
  };

  const cartLabel = storeName ? `${storeName} Cart` : 'Shopping Cart';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#111827]/65"
      role="dialog"
      aria-modal="true"
      aria-label={`${cartLabel} and checkout`}
      onClick={onClose}
    >
      <motion.aside
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[480px] h-[100dvh] bg-[#F7F5EE] border-l-0 sm:border-l-2 border-[#111827] flex flex-col"
      >
        {/* Drawer Header */}
        <div
          className={`px-4 sm:px-6 py-3.5 sm:py-4 border-b-2 border-[#111827] flex items-center justify-between gap-2 ${headerAccent}`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {step === 'checkout' && (
              <button
                type="button"
                onClick={() => setStep('cart')}
                aria-label="Back to cart"
                className="w-8 h-8 rounded-full border-2 border-[#111827] bg-[#F7F5EE] flex items-center justify-center text-[#111827] hover:bg-white cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <h2 className="font-display text-xl font-extrabold truncate">
                {step === 'cart' &&
                  `${cartLabel} (${items.reduce((a, b) => a + b.quantity, 0)})`}
                {step === 'checkout' && 'Delivery & Payment'}
                {step === 'confirmed' && 'Order Confirmed'}
              </h2>
              {storeName && step === 'cart' && (
                <p className="text-[11px] font-semibold opacity-85 truncate">
                  Dedicated cart for True Colors {storeName}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart drawer"
            className="w-9 h-9 rounded-full border-2 border-[#111827] bg-[#F7F5EE] flex items-center justify-center text-[#111827] hover:bg-[#D9F238] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* STEP 1: CART */}
        {step === 'cart' && (
          <>
            {items.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <ShoppingBag className="w-10 h-10 text-[#98A2B3] stroke-[1.5] mb-3" />
                <h3 className="font-display text-xl font-extrabold text-[#111827]">
                  Your {storeName ? `${storeName} ` : ''}cart is empty
                </h3>
                <p className="mt-2 text-sm text-[#475569] max-w-[32ch]">
                  {storeKey === 'stationery'
                    ? 'Add notebooks, fountain pens, or institutional paper reams to unlock bulk slab savings.'
                    : storeKey === 'printing'
                      ? 'Pick any custom print product and personalize it with your name, artwork, or brand logo.'
                      : storeKey === 'gifts'
                        ? 'Choose a ready-to-gift hamper or custom engraved keepsake with complimentary gift note.'
                        : 'Add items from this True Colors store to start your order.'}
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="tactile-btn mt-6 px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-[#F7F5EE] bg-[#172554] hover:bg-[#0F766E] border-2 border-[#111827] rounded-full cursor-pointer"
                >
                  Continue Browsing
                </button>
              </div>
            ) : (
              <>
                <div className="px-4 sm:px-6 py-3 bg-white border-b-2 border-[#111827] text-xs text-[#475569]">
                  {amountToFreeShipping === 0 ? (
                    <span className="font-bold text-[#0F766E]">
                      Complimentary express shipping unlocked from Gwalior Studio!
                    </span>
                  ) : (
                    <span>
                      Add{' '}
                      <strong className="font-mono text-[#111827] tabular-nums">
                        {formatINR(amountToFreeShipping)}
                      </strong>{' '}
                      more for free pan-India shipping.
                    </span>
                  )}
                  <div className="mt-2 h-2 w-full bg-[#F7F5EE] border border-[#111827] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0F766E] transition-all duration-300"
                      style={{
                        width: `${Math.min(100, (subtotal / freeShippingThreshold) * 100)}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 divide-y divide-[#E2E6EC]">
                  {items.map((item) => {
                    const pricing = getEffectiveItemPricing(item);
                    return (
                      <div key={item.cartItemId} className="py-4 first:pt-0 flex gap-4">
                        <div className="relative w-20 h-20 rounded-lg overflow-hidden bg-[#EEF0F3] border border-[#E2E6EC] shrink-0">
                          <SafeProductImage
                            src={item.product.image}
                            alt={item.product.name}
                            className="object-cover"
                            sizes="80px"
                          />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-sm font-semibold text-[#101828] leading-snug line-clamp-2">
                              {item.product.name}
                            </h3>
                            <button
                              type="button"
                              onClick={() => onRemoveItem(item.cartItemId)}
                              aria-label={`Remove ${item.product.name}`}
                              className="text-[#667085] hover:text-[#991B1B] p-1 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <p className="mt-0.5 text-xs text-[#475467]">
                            {item.product.variants.label}: {item.variant}
                          </p>

                          {pricing.discountPct > 0 && (
                            <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-[#0F766E]">
                              <Sparkles className="w-3 h-3" />
                              Bulk slab {pricing.discountPct}% off · Saved{' '}
                              {formatINR(pricing.savings)}
                            </p>
                          )}

                          {item.customization && (
                            <div className="mt-1.5 text-xs text-[#344054] bg-[#F8F9FA] border border-[#E2E6EC] rounded-md px-2.5 py-1.5 space-y-0.5">
                              <p className="font-medium text-[#1D4ED8]">
                                Custom Print: &ldquo;{item.customization.customText}&rdquo;
                              </p>
                              {item.customization.subText && (
                                <p className="text-[#475467] truncate">
                                  Note: &ldquo;{item.customization.subText}&rdquo;
                                </p>
                              )}
                              <p className="text-[11px] text-[#667085]">
                                {item.customization.placement}
                                {item.customization.uploadedFileName
                                  ? ` · Artwork: ${item.customization.uploadedFileName}`
                                  : ''}
                              </p>
                            </div>
                          )}

                          <div className="mt-3 flex items-center justify-between gap-2">
                            <div className="inline-flex items-center border-2 border-[#111827]/25 rounded-lg bg-white overflow-hidden">
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.cartItemId, -1)}
                                aria-label="Decrease quantity"
                                className="w-9 h-9 flex items-center justify-center text-[#344054] hover:bg-[#F8F9FA] cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-9 text-center font-mono text-xs font-bold text-[#101828] tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.cartItemId, 1)}
                                aria-label="Increase quantity"
                                className="w-9 h-9 flex items-center justify-center text-[#344054] hover:bg-[#F8F9FA] cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <div className="text-right">
                              <span className="font-mono text-sm font-semibold text-[#101828] tabular-nums">
                                {formatINR(pricing.lineTotal)}
                              </span>
                              {pricing.savings > 0 && (
                                <span className="block font-mono text-[10px] text-[#6B7280] line-through tabular-nums">
                                  {formatINR(pricing.baseUnit * item.quantity)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="px-4 sm:px-6 py-4 sm:py-5 border-t-2 border-[#111827] bg-white space-y-4">
                  <label className="flex items-center justify-between gap-3 cursor-pointer text-xs">
                    <span className="flex items-center gap-2 text-[#111827] font-bold">
                      <input
                        type="checkbox"
                        checked={giftWrap}
                        onChange={(e) => setGiftWrap(e.target.checked)}
                        className="w-4 h-4 accent-[#172554] rounded"
                      />
                      <Gift className="w-4 h-4 text-[#0F766E]" />
                      <span>Add signature linen gift wrap</span>
                    </span>
                    <span className="font-mono font-bold text-[#111827] tabular-nums">
                      +{formatINR(GIFT_WRAP_FEE)}
                    </span>
                  </label>

                  <div className="space-y-2">
                    <label className="flex items-center justify-between gap-3 cursor-pointer text-xs">
                      <span className="flex items-center gap-2 text-[#111827] font-bold">
                        <input
                          type="checkbox"
                          checked={addGiftNote}
                          onChange={(e) => setAddGiftNote(e.target.checked)}
                          className="w-4 h-4 accent-[#172554] rounded"
                        />
                        <span>Add Gift Note (printed on 300gsm cotton card)</span>
                      </span>
                      <span className="font-mono text-[11px] font-bold text-[#0F766E]">
                        Free
                      </span>
                    </label>

                    {addGiftNote && (
                      <div className="pt-1">
                        <textarea
                          rows={3}
                          maxLength={220}
                          value={giftNoteText}
                          onChange={(e) => setGiftNoteText(e.target.value)}
                          placeholder="Write your personalized gift message for the shipment..."
                          aria-label="Personalized gift note message"
                          className="w-full px-3 py-2 text-xs bg-[#F7F5EE] border-2 border-[#111827] rounded-xl text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1E40AF] resize-none"
                        />
                        <p className="mt-1 text-[11px] text-[#6B7280] text-right font-mono tabular-nums">
                          {giftNoteText.length}/220
                        </p>
                      </div>
                    )}
                  </div>

                  <form onSubmit={handleApplyPromo} className="flex gap-2">
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value)}
                      placeholder="Promo code (try WELCOME10)"
                      className="flex-1 px-3 py-2 text-xs bg-white border border-[#E2E6EC] rounded-lg text-[#101828] placeholder:text-[#98A2B3] focus:outline-none focus:border-[#1D4ED8]"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-2 text-xs font-semibold text-[#101828] bg-white border border-[#E2E6EC] hover:border-[#101828] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Apply
                    </button>
                  </form>
                  {promoError && <p className="text-xs text-[#991B1B]">{promoError}</p>}
                  {appliedPromo && (
                    <p className="text-xs text-[#1D4ED8] font-medium">
                      Code {appliedPromo} applied — 10% saved.
                    </p>
                  )}

                  <dl className="space-y-1.5 text-sm pt-1 border-t border-[#E2E6EC]">
                    <div className="flex justify-between text-[#475467]">
                      <dt>Subtotal</dt>
                      <dd className="font-mono tabular-nums">{formatINR(subtotal)}</dd>
                    </div>
                    {totalBulkSavings > 0 && (
                      <div className="flex justify-between text-[#0F766E] font-medium text-xs">
                        <dt>Bulk Slab Savings Included</dt>
                        <dd className="font-mono tabular-nums">
                          -{formatINR(totalBulkSavings)}
                        </dd>
                      </div>
                    )}
                    {discount > 0 && (
                      <div className="flex justify-between text-[#1D4ED8]">
                        <dt>Promo Discount ({appliedPromo})</dt>
                        <dd className="font-mono tabular-nums">-{formatINR(discount)}</dd>
                      </div>
                    )}
                    {wrapCost > 0 && (
                      <div className="flex justify-between text-[#475467]">
                        <dt>Signature Gift Wrap</dt>
                        <dd className="font-mono tabular-nums">{formatINR(wrapCost)}</dd>
                      </div>
                    )}
                    <div className="flex justify-between text-[#475467]">
                      <dt>Express Shipping</dt>
                      <dd className="font-mono tabular-nums">
                        {shipping === 0 ? 'Free' : formatINR(shipping)}
                      </dd>
                    </div>
                    <div className="flex justify-between text-base font-semibold text-[#101828] pt-2 border-t border-[#E2E6EC]">
                      <dt>Total (Incl. 12% GST)</dt>
                      <dd className="font-mono tabular-nums">{formatINR(total)}</dd>
                    </div>
                  </dl>

                  <button
                    type="button"
                    onClick={() => setStep('checkout')}
                    className="tactile-btn w-full py-3.5 px-4 text-xs font-bold uppercase tracking-wider text-[#F7F5EE] bg-[#172554] hover:bg-[#1E40AF] rounded-full cursor-pointer"
                  >
                    Proceed to Checkout · {formatINR(total)}
                  </button>
                </div>
              </>
            )}
          </>
        )}

        {/* STEP 2: CHECKOUT FORM */}
        {step === 'checkout' && (
          <form
            onSubmit={handleCheckoutSubmit}
            className="flex-1 flex flex-col overflow-y-auto"
          >
            <div className="flex-1 px-4 sm:px-6 py-4 sm:py-5 space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-[#101828] mb-3">
                  Shipping Address
                </h3>
                <div className="space-y-3">
                  <div>
                    <label
                      htmlFor="co-name"
                      className="block text-xs font-medium text-[#344054] mb-1"
                    >
                      Full Name
                    </label>
                    <input
                      id="co-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Aarav Sharma"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E6EC] rounded-lg text-[#101828] focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="co-phone"
                      className="block text-xs font-medium text-[#344054] mb-1"
                    >
                      Mobile Number
                    </label>
                    <input
                      id="co-phone"
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E6EC] rounded-lg text-[#101828] focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="co-address"
                      className="block text-xs font-medium text-[#344054] mb-1"
                    >
                      Street Address / Colony
                    </label>
                    <input
                      id="co-address"
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Flat 14, City Centre, Lashkar"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E6EC] rounded-lg text-[#101828] focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="co-city"
                        className="block text-xs font-medium text-[#344054] mb-1"
                      >
                        City
                      </label>
                      <input
                        id="co-city"
                        type="text"
                        required
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Gwalior"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E6EC] rounded-lg text-[#101828] focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="co-pin"
                        className="block text-xs font-medium text-[#344054] mb-1"
                      >
                        PIN Code
                      </label>
                      <input
                        id="co-pin"
                        type="text"
                        required
                        maxLength={6}
                        value={pinCode}
                        onChange={(e) => setPinCode(e.target.value)}
                        placeholder="474011"
                        className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#E2E6EC] rounded-lg text-[#101828] focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-[#E2E6EC]">
                <h3 className="text-sm font-semibold text-[#101828] mb-3">
                  Payment Method (Zero Gateway Fees)
                </h3>
                <div className="grid grid-cols-1 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMethod('upi');
                      setFormError('');
                    }}
                    className={`flex items-center justify-between p-3.5 rounded-xl border-2 text-left transition-colors cursor-pointer ${
                      paymentMethod === 'upi'
                        ? 'border-[#0F766E] bg-[#0F766E]/5'
                        : 'border-[#E2E6EC] bg-white hover:border-[#101828]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <QrCode className="w-5 h-5 text-[#0F766E] shrink-0" />
                      <div>
                        <p className="text-sm font-semibold text-[#101828]">
                          Direct UPI QR (0% Fee — Scan &amp; Pay)
                        </p>
                        <p className="text-xs text-[#475467]">
                          Pay straight to shop UPI &amp; submit 12-digit UTR for approval
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#101828] tabular-nums shrink-0">
                      {formatINR(total)}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMethod('cod');
                      setFormError('');
                    }}
                    className={`flex items-center justify-between p-3.5 rounded-xl border-2 text-left transition-colors cursor-pointer ${
                      paymentMethod === 'cod'
                        ? 'border-[#172554] bg-[#172554]/5'
                        : 'border-[#E2E6EC] bg-white hover:border-[#101828]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Banknote className="w-5 h-5 text-[#101828] shrink-0" />
                      <div>
                        <p className="text-sm font-semibold text-[#101828]">
                          Cash on Delivery (COD)
                        </p>
                        <p className="text-xs text-[#475467]">
                          Pay cash or UPI at your doorstep on delivery
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#101828] tabular-nums shrink-0">
                      {formatINR(total)}
                    </span>
                  </button>
                </div>

                {paymentMethod === 'upi' && (
                  <UpiQrPaymentBox
                    upiConfig={designConfig.upi}
                    amount={total}
                    orderRef={draftOrderId}
                    utrValue={upiUtr}
                    onChangeUtr={(next) => {
                      setUpiUtr(next);
                      if (formError) setFormError('');
                    }}
                    proofImage={upiProofImage}
                    onChangeProofImage={setUpiProofImage}
                  />
                )}
              </div>

              {checkoutPaused && (
                <div className="p-3.5 rounded-xl bg-[#FEF3C7] border-2 border-[#B45309] text-xs text-[#78350F] flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" />
                  <div>
                    <p className="font-bold">Shop Currently Closed</p>
                    <p className="mt-0.5 leading-relaxed">{designConfig.closedNotice}</p>
                  </div>
                </div>
              )}

              {formError && (
                <p className="text-xs font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                  {formError}
                </p>
              )}
            </div>

            <div className="px-4 sm:px-6 py-4 sm:py-5 border-t border-[#E2E6EC] bg-[#F8F9FA] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475467]">
                <span>Taxable Value: {formatINR(taxableValue)}</span>
                <span>GST (12% incl.): {formatINR(gstAmount)}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#475467]">
                  Order Total ({items.reduce((a, b) => a + b.quantity, 0)} items)
                </span>
                <span className="font-mono text-base font-semibold text-[#101828] tabular-nums">
                  {formatINR(total)}
                </span>
              </div>
              <button
                type="submit"
                disabled={checkoutPaused}
                className="tactile-btn w-full min-h-[46px] py-3.5 px-4 text-xs font-bold uppercase tracking-wider text-[#F7F5EE] bg-[#172554] hover:bg-[#0F766E] rounded-full cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {checkoutPaused
                  ? 'Orders Paused While Shop Is Closed'
                  : paymentMethod === 'upi'
                    ? `Submit UTR & Place Order · ${formatINR(total)}`
                    : `Place COD Order · ${formatINR(total)}`}
              </button>
            </div>
          </form>
        )}

        {/* STEP 3: ORDER CONFIRMED RECEIPT */}
        {step === 'confirmed' && confirmedOrder && (
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col justify-between">
            <div className="space-y-6">
              <div>
                <CheckCircle2 className="w-10 h-10 text-[#0F766E] mb-3" />
                <p className="font-mono text-xs text-[#475467]">
                  Order #{confirmedOrder.orderId} Confirmed
                </p>
                <h3 className="font-display text-2xl font-semibold text-[#101828] mt-1">
                  Thank you, {confirmedOrder.customer.fullName}.
                </h3>
                <p className="mt-2 text-sm text-[#475467] leading-relaxed">
                  {confirmedOrder.paymentMethod === 'cod' ? (
                    <>
                      Your {storeName ? `${storeName} ` : ''}order is in our Gwalior shop queue.
                      Estimated delivery by{' '}
                      <strong className="text-[#101828]">
                        {confirmedOrder.estimatedDelivery}
                      </strong>
                      .
                    </>
                  ) : (
                    <>
                      Your order and UTR <strong className="font-mono text-[#101828]">{confirmedOrder.upiUtr}</strong> have been logged. As soon as we confirm the credit in our bank app, your status updates to <strong>Payment Approved</strong> and moves straight to packing.
                    </>
                  )}
                </p>
              </div>

              <div className="bg-white border-2 border-[#111827] rounded-xl p-4 space-y-3 text-sm">
                <div className="flex justify-between gap-2 text-xs text-[#475467] pb-2 border-b border-[#E2E6EC]">
                  <span>Payment</span>
                  <span className="font-semibold text-[#101828] text-right">
                    {confirmedOrder.paymentMethod === 'cod'
                      ? 'Cash on Delivery'
                      : `Direct UPI · Pending Verification${
                          confirmedOrder.upiUtr ? ` (UTR ${confirmedOrder.upiUtr})` : ''
                        }`}
                  </span>
                </div>
                {confirmedOrder.items.map((it, idx) => (
                  <div key={idx} className="space-y-0.5">
                    <div className="flex justify-between gap-2">
                      <span className="font-medium text-[#101828]">
                        {it.quantity} × {it.name}
                      </span>
                      <span className="font-mono tabular-nums text-[#101828] shrink-0">
                        {formatINR(it.unitPrice * it.quantity)}
                      </span>
                    </div>
                    <p className="text-xs text-[#475467]">{it.variant}</p>
                    {it.customSummary && (
                      <p className="text-xs text-[#1D4ED8]">{it.customSummary}</p>
                    )}
                  </div>
                ))}
                <div className="pt-2 border-t border-[#E2E6EC] flex justify-between font-semibold text-[#101828]">
                  <span>
                    {confirmedOrder.paymentMethod === 'cod'
                      ? 'Total Due on Delivery (Incl. GST)'
                      : 'Total Sent via UPI (Incl. GST)'}
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatINR(confirmedOrder.total)}
                  </span>
                </div>
                {confirmedOrder.giftNote && (
                  <div className="pt-2 border-t border-[#E2E6EC] text-xs">
                    <p className="font-bold text-[#0F766E]">Included Gift Note:</p>
                    <p className="mt-0.5 italic text-[#111827]">
                      &ldquo;{confirmedOrder.giftNote}&rdquo;
                    </p>
                  </div>
                )}
              </div>

              <div className="text-xs text-[#475467] space-y-1">
                <p className="font-semibold text-[#101828]">Delivering To</p>
                <p>{confirmedOrder.customer.address}</p>
                <p>
                  {confirmedOrder.customer.city} — {confirmedOrder.customer.pinCode} ·{' '}
                  {confirmedOrder.customer.phone}
                </p>
              </div>
            </div>

            <div className="pt-6 space-y-2.5">
              <button
                type="button"
                onClick={() => onOpenTracker(confirmedOrder.orderId)}
                className="tactile-btn w-full py-3 px-4 text-xs font-bold uppercase tracking-wider text-[#F7F5EE] bg-[#172554] hover:bg-[#1E40AF] rounded-full cursor-pointer"
              >
                Track This Order
              </button>
              <button
                type="button"
                onClick={onOpenMyOrders}
                className="tactile-btn w-full py-2.5 px-4 text-xs font-bold uppercase tracking-wider text-[#111827] bg-[#D9F238] hover:bg-[#F5C6D6] rounded-full cursor-pointer"
              >
                View in My {storeName ? `${storeName} ` : ''}Orders
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 px-4 text-xs font-medium text-[#475467] hover:text-[#101828] transition-colors cursor-pointer"
              >
                Continue Shopping
              </button>
            </div>
          </div>
        )}
      </motion.aside>
    </div>
  );
}

export default function CartCheckoutDrawer({
  isOpen,
  initialStep = 'cart',
  storeKey,
  storeName,
  items,
  savedProfile,
  designConfig,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onPlaceOrder,
  onOpenTracker,
  onOpenMyOrders,
}: CartCheckoutDrawerProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <CartDrawerContent
          key={`drawer-${storeKey ?? 'all'}-${initialStep}`}
          initialStep={initialStep}
          storeKey={storeKey}
          storeName={storeName}
          items={items}
          savedProfile={savedProfile}
          designConfig={designConfig}
          onClose={onClose}
          onUpdateQty={onUpdateQty}
          onRemoveItem={onRemoveItem}
          onPlaceOrder={onPlaceOrder}
          onOpenTracker={onOpenTracker}
          onOpenMyOrders={onOpenMyOrders}
        />
      )}
    </AnimatePresence>
  );
}
