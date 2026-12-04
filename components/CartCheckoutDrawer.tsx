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
  AlertTriangle,
  ChevronDown,
  Tag,
  Phone,
  MessageCircle,
  Copy,
  Check,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import SafeProductImage from './SafeProductImage';
import UpiQrPaymentBox from './UpiQrPaymentBox';
import {
  DEFAULT_DESIGN_CONFIG,
  DEFAULT_LEGAL_CONFIG,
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
import { isSafeRasterDataUrl, validateUtrNumber } from '@/lib/upi-validation';

interface CartCheckoutDrawerProps {
  isOpen: boolean;
  initialStep?: 'cart' | 'checkout';
  storeKey?: Department;
  storeName?: string;
  items: CartItem[];
  savedProfile?: Partial<UnifiedCustomerProfile> | null;
  designConfig?: StorefrontDesignConfig;
  existingUtrs?: string[];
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

function CartModalContent({
  initialStep,
  storeKey,
  storeName,
  items,
  savedProfile,
  designConfig = DEFAULT_DESIGN_CONFIG,
  existingUtrs = [],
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
  const [extrasOpen, setExtrasOpen] = useState(false);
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
  const [upiConfirmed, setUpiConfirmed] = useState(false);
  const [upiProofImage, setUpiProofImage] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [priceInquiryOpen, setPriceInquiryOpen] = useState(false);
  const [phoneCopied, setPhoneCopied] = useState(false);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (priceInquiryOpen) {
          setPriceInquiryOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, priceInquiryOpen]);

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
  const totalItemCount = items.reduce((sum, i) => sum + i.quantity, 0);

  // Inclusive 12% GST breakdown for Indian tax invoice
  const taxableValue = Math.round(total / 1.12);
  const gstAmount = Math.max(0, total - taxableValue);

  const shopkeeperPhoneDisplay =
    designConfig.shopkeeperPhone?.trim() || DEFAULT_LEGAL_CONFIG.supportPhone;
  const shopkeeperTelHref = `tel:${shopkeeperPhoneDisplay.replace(/[^\d+]/g, '')}`;
  const shopkeeperWaDigits = (
    designConfig.shopkeeperWhatsApp?.trim() || shopkeeperPhoneDisplay
  ).replace(/\D/g, '');
  const activeSummaryTotal = confirmedOrder ? confirmedOrder.total : total;
  const activeSummaryItems = confirmedOrder
    ? confirmedOrder.items.map((it) => `${it.quantity}x ${it.name}`).join(', ')
    : items.map((it) => `${it.quantity}x ${it.product.name}`).join(', ');
  const activeOrderRefText = confirmedOrder ? ` (Order #${confirmedOrder.orderId})` : '';
  const whatsappInquiryText = encodeURIComponent(
    `Hello True Colors, I am looking at ${activeSummaryItems || 'an order'}${activeOrderRefText} priced at ${formatINR(activeSummaryTotal)}. Could we discuss the price?`
  );
  const shopkeeperWhatsAppHref = `https://wa.me/${shopkeeperWaDigits || '917514028840'}?text=${whatsappInquiryText}`;

  const handleCopyShopkeeperPhone = async () => {
    try {
      await navigator.clipboard.writeText(shopkeeperPhoneDisplay);
    } catch {
      // Ignore clipboard failure
    }
    setPhoneCopied(true);
    window.setTimeout(() => setPhoneCopied(false), 1800);
  };

  const handleApplyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    const code = promoInput.trim().toUpperCase();
    if (code === 'WELCOME10') {
      setAppliedPromo('WELCOME10');
      setPromoError('');
    } else {
      setPromoError('Try code WELCOME10 for 10% off.');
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
      setFormError('Please fill in all delivery fields to place your order.');
      return;
    }
    if (pinCode.trim().length < 5) {
      setFormError('Please enter a valid 6-digit Indian PIN code.');
      return;
    }

    const isUpi = paymentMethod === 'upi';
    const utrCheck = validateUtrNumber(upiUtr, existingUtrs);
    if (isUpi) {
      if (!utrCheck.valid) {
        setFormError(
          utrCheck.error ||
            'Please complete the UPI payment and enter a valid 12-digit UTR number.'
        );
        return;
      }
      if (!upiConfirmed) {
        setFormError(
          'Please tick the Step 3 payment confirmation box after completing your UPI transfer.'
        );
        return;
      }
      if (upiProofImage && !isSafeRasterDataUrl(upiProofImage)) {
        setFormError(
          'Attached payment screenshot is invalid. Please upload a JPG, PNG, or WebP image.'
        );
        return;
      }
    }

    const cleanUtr = utrCheck.cleaned;
    const orderId = draftOrderId;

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
      upiProofImage:
        isUpi && upiProofImage && isSafeRasterDataUrl(upiProofImage)
          ? upiProofImage
          : undefined,
      giftWrap,
      giftNote: addGiftNote && giftNoteText.trim() ? giftNoteText.trim() : undefined,
      subtotal,
      discount,
      shipping,
      total,
      originalTotal: total,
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

  // Centered modal width tailored cleanly to each step (no awkward side drawer)
  const modalWidthClass =
    step === 'confirmed'
      ? 'max-w-[540px]'
      : step === 'cart' && items.length === 0
        ? 'max-w-[460px]'
        : step === 'checkout'
          ? 'max-w-[960px]'
          : 'max-w-[880px]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/70 p-0 sm:p-4 lg:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`${cartLabel} and checkout`}
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full ${modalWidthClass} h-[100dvh] sm:h-auto sm:max-h-[90vh] bg-[#F7F5EE] sm:rounded-2xl border-0 sm:border-2 border-[#111827] sm:shadow-[8px_8px_0px_#111827] flex flex-col overflow-hidden`}
      >
        {/* Clean Centered Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-white border-b-2 border-[#111827] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {step === 'checkout' && (
              <button
                type="button"
                onClick={() => setStep('cart')}
                aria-label="Back to cart"
                className="w-9 h-9 rounded-full border-2 border-[#111827] bg-[#F7F5EE] flex items-center justify-center text-[#111827] hover:bg-[#D9F238] cursor-pointer shrink-0 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#111827] truncate">
                {step === 'cart' && `${cartLabel}${totalItemCount > 0 ? ` (${totalItemCount})` : ''}`}
                {step === 'checkout' && 'Checkout'}
                {step === 'confirmed' && 'Order Confirmed'}
              </h2>
            </div>
          </div>

          {/* Quiet 3-step text indicator on tablet/desktop */}
          {items.length > 0 || step === 'confirmed' ? (
            <div className="hidden md:flex items-center gap-2 text-xs text-[#64748B]">
              <span className={step === 'cart' ? 'font-bold text-[#111827]' : ''}>
                1. Cart
              </span>
              <span aria-hidden="true">/</span>
              <span className={step === 'checkout' ? 'font-bold text-[#111827]' : ''}>
                2. Checkout
              </span>
              <span aria-hidden="true">/</span>
              <span className={step === 'confirmed' ? 'font-bold text-[#0F766E]' : ''}>
                3. Confirmed
              </span>
            </div>
          ) : null}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close ordering window"
            className="w-9 h-9 rounded-full border-2 border-[#111827] bg-[#F7F5EE] flex items-center justify-center text-[#111827] hover:bg-[#D9F238] cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ============================================================
            STEP 1: CLEAN CENTERED CART (2-COLUMN ON DESKTOP)
           ============================================================ */}
        {step === 'cart' && (
          <>
            {items.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 sm:p-10 text-center">
                <ShoppingBag className="w-10 h-10 text-[#94A3B8] stroke-[1.5] mb-3" />
                <h3 className="font-display text-xl font-extrabold text-[#111827]">
                  Your {storeName ? `${storeName} ` : ''}cart is empty
                </h3>
                <p className="mt-2 text-sm text-[#475569] max-w-[34ch]">
                  Add any item from this store to start an order.
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="tactile-btn mt-6 px-6 py-2.5 text-xs font-bold text-[#F7F5EE] bg-[#172554] hover:bg-[#0F766E] border-2 border-[#111827] rounded-full cursor-pointer"
                >
                  Continue Browsing
                </button>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
                {/* Left Column: Clean Itemized Cart List */}
                <div className="lg:col-span-7 p-4 sm:p-6 divide-y divide-[#111827]/10">
                  {items.map((item) => {
                    const pricing = getEffectiveItemPricing(item);
                    return (
                      <div key={item.cartItemId} className="py-4 first:pt-0 last:pb-0 flex gap-4">
                        <div className="relative w-20 h-20 rounded-xl overflow-hidden bg-white border border-[#CBD5E1] shrink-0">
                          <SafeProductImage
                            src={item.product.image}
                            alt={item.product.name}
                            className="object-cover"
                            sizes="80px"
                          />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-sm font-bold text-[#111827] leading-snug line-clamp-2">
                              {item.product.name}
                            </h3>
                            <button
                              type="button"
                              onClick={() => onRemoveItem(item.cartItemId)}
                              aria-label={`Remove ${item.product.name}`}
                              className="text-[#64748B] hover:text-[#B91C1C] p-1 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <p className="mt-0.5 text-xs text-[#475569]">
                            {item.variant}
                            {pricing.discountPct > 0 && (
                              <span className="text-[#0F766E] font-semibold">
                                {' '}
                                · Multi-Pack {pricing.discountPct}% off
                              </span>
                            )}
                          </p>

                          {item.customization && (
                            <p className="mt-1 text-xs text-[#1E40AF] truncate">
                              Print: &ldquo;{item.customization.customText}&rdquo; ({item.customization.placement})
                            </p>
                          )}

                          <div className="mt-3 flex items-center justify-between gap-2">
                            <div className="inline-flex items-center border border-[#CBD5E1] rounded-lg bg-white overflow-hidden">
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.cartItemId, -1)}
                                aria-label="Decrease quantity"
                                className="w-8 h-8 flex items-center justify-center text-[#334155] hover:bg-[#F7F5EE] cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-8 text-center font-mono text-xs font-bold text-[#111827] tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.cartItemId, 1)}
                                aria-label="Increase quantity"
                                className="w-8 h-8 flex items-center justify-center text-[#334155] hover:bg-[#F7F5EE] cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <div className="text-right">
                              <span className="font-mono text-sm font-bold text-[#111827] tabular-nums">
                                {formatINR(pricing.lineTotal)}
                              </span>
                              {pricing.savings > 0 && (
                                <span className="block font-mono text-[11px] text-[#64748B] line-through tabular-nums">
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

                {/* Right Column: Calm Order Summary */}
                <div className="lg:col-span-5 p-4 sm:p-6 bg-white border-t-2 lg:border-t-0 lg:border-l-2 border-[#111827] flex flex-col justify-between gap-5">
                  <div className="space-y-4">
                    <h3 className="font-display text-base font-extrabold text-[#111827]">
                      Order Summary
                    </h3>

                    {/* Compact Free-Shipping Note */}
                    <p className="text-xs text-[#475569]">
                      {amountToFreeShipping === 0 ? (
                        <span className="font-semibold text-[#0F766E]">
                          Free shipping unlocked on this order.
                        </span>
                      ) : (
                        <>
                          Add{' '}
                          <strong className="font-mono text-[#111827] tabular-nums">
                            {formatINR(amountToFreeShipping)}
                          </strong>{' '}
                          more for free shipping.
                        </>
                      )}
                    </p>

                    <dl className="space-y-2 text-sm pt-2 border-t border-[#E2E8F0]">
                      <div className="flex justify-between text-[#475569]">
                        <dt>Subtotal ({totalItemCount} items)</dt>
                        <dd className="font-mono tabular-nums text-[#111827]">
                          {formatINR(subtotal)}
                        </dd>
                      </div>
                      {totalBulkSavings > 0 && (
                        <div className="flex justify-between text-[#0F766E] text-xs font-medium">
                          <dt>Multi-Pack Savings</dt>
                          <dd className="font-mono tabular-nums">-{formatINR(totalBulkSavings)}</dd>
                        </div>
                      )}
                      {discount > 0 && (
                        <div className="flex justify-between text-[#1E40AF] text-xs font-medium">
                          <dt>Promo ({appliedPromo})</dt>
                          <dd className="font-mono tabular-nums">-{formatINR(discount)}</dd>
                        </div>
                      )}
                      {wrapCost > 0 && (
                        <div className="flex justify-between text-[#475569] text-xs">
                          <dt>Gift Wrap</dt>
                          <dd className="font-mono tabular-nums">{formatINR(wrapCost)}</dd>
                        </div>
                      )}
                      <div className="flex justify-between text-[#475569]">
                        <dt>Shipping</dt>
                        <dd className="font-mono tabular-nums text-[#111827]">
                          {shipping === 0 ? 'Free' : formatINR(shipping)}
                        </dd>
                      </div>
                      <div className="flex justify-between text-base font-extrabold text-[#111827] pt-3 border-t border-[#E2E8F0]">
                        <dt>Total (Incl. GST)</dt>
                        <dd className="font-mono tabular-nums">{formatINR(total)}</dd>
                      </div>
                    </dl>

                    {/* Optional Extras Accordion — Hidden by default to keep Cart clean */}
                    <div className="pt-2 border-t border-[#E2E8F0]">
                      <button
                        type="button"
                        onClick={() => setExtrasOpen((prev) => !prev)}
                        className="w-full flex items-center justify-between gap-2 py-1.5 text-xs font-semibold text-[#334155] hover:text-[#111827] cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Tag className="w-3.5 h-3.5 text-[#0F766E]" />
                          <span>
                            Gift wrap, note or promo code
                            {appliedPromo || giftWrap || addGiftNote ? ' (Added)' : ''}
                          </span>
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 transition-transform ${extrasOpen ? 'rotate-180' : ''}`}
                        />
                      </button>

                      {extrasOpen && (
                        <div className="mt-3 space-y-3 pt-2">
                          <label className="flex items-center justify-between gap-2 cursor-pointer text-xs">
                            <span className="flex items-center gap-2 text-[#111827] font-medium">
                              <input
                                type="checkbox"
                                checked={giftWrap}
                                onChange={(e) => setGiftWrap(e.target.checked)}
                                className="w-4 h-4 accent-[#172554] rounded"
                              />
                              <Gift className="w-3.5 h-3.5 text-[#0F766E]" />
                              <span>Linen gift wrap</span>
                            </span>
                            <span className="font-mono font-semibold text-[#111827]">
                              +{formatINR(GIFT_WRAP_FEE)}
                            </span>
                          </label>

                          <div className="space-y-1.5">
                            <label className="flex items-center justify-between gap-2 cursor-pointer text-xs">
                              <span className="flex items-center gap-2 text-[#111827] font-medium">
                                <input
                                  type="checkbox"
                                  checked={addGiftNote}
                                  onChange={(e) => setAddGiftNote(e.target.checked)}
                                  className="w-4 h-4 accent-[#172554] rounded"
                                />
                                <span>Printed gift note card</span>
                              </span>
                              <span className="font-mono text-[11px] font-semibold text-[#0F766E]">
                                Free
                              </span>
                            </label>
                            {addGiftNote && (
                              <textarea
                                rows={2}
                                maxLength={220}
                                value={giftNoteText}
                                onChange={(e) => setGiftNoteText(e.target.value)}
                                placeholder="Write your gift message..."
                                aria-label="Personalized gift note message"
                                className="w-full px-3 py-2 text-xs bg-[#F7F5EE] border border-[#CBD5E1] rounded-lg text-[#111827] focus:outline-none focus:border-[#172554] resize-none"
                              />
                            )}
                          </div>

                          <form onSubmit={handleApplyPromo} className="flex gap-2">
                            <input
                              type="text"
                              value={promoInput}
                              onChange={(e) => setPromoInput(e.target.value)}
                              placeholder="Promo code (WELCOME10)"
                              className="flex-1 px-3 py-1.5 text-xs bg-[#F7F5EE] border border-[#CBD5E1] rounded-lg text-[#111827] focus:outline-none focus:border-[#172554]"
                            />
                            <button
                              type="submit"
                              className="px-3 py-1.5 text-xs font-bold text-[#111827] bg-white border border-[#111827] hover:bg-[#D9F238] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Apply
                            </button>
                          </form>
                          {promoError && <p className="text-[11px] text-[#B91C1C]">{promoError}</p>}
                          {appliedPromo && (
                            <p className="text-[11px] text-[#0F766E] font-semibold">
                              {appliedPromo} applied — 10% saved.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => setStep('checkout')}
                      className="tactile-btn w-full min-h-[46px] py-3 px-5 text-xs font-bold text-[#F7F5EE] bg-[#172554] hover:bg-[#0F766E] rounded-full cursor-pointer"
                    >
                      Continue to Checkout · {formatINR(total)}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPriceInquiryOpen(true)}
                      className="w-full py-2 px-4 text-xs font-bold text-[#172554] bg-[#F7F5EE] hover:bg-[#D9F238] border border-[#111827] rounded-full transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Not satisfied with the price?</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* ============================================================
            STEP 2: CLEAN CENTERED 2-COLUMN CHECKOUT
           ============================================================ */}
        {step === 'checkout' && (
          <form
            onSubmit={handleCheckoutSubmit}
            className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12"
          >
            {/* Left Column: Shipping Details + Payment Method */}
            <div className="lg:col-span-7 p-4 sm:p-6 space-y-6">
              <div>
                <h3 className="font-display text-base font-extrabold text-[#111827] mb-3">
                  Delivery Address
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="co-name"
                      className="block text-xs font-semibold text-[#334155] mb-1"
                    >
                      Full Name *
                    </label>
                    <input
                      id="co-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Aarav Sharma"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#111827] focus:outline-none focus:border-[#172554]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="co-phone"
                      className="block text-xs font-semibold text-[#334155] mb-1"
                    >
                      Mobile Number *
                    </label>
                    <input
                      id="co-phone"
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#111827] focus:outline-none focus:border-[#172554]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="co-address"
                      className="block text-xs font-semibold text-[#334155] mb-1"
                    >
                      Street Address / Colony *
                    </label>
                    <input
                      id="co-address"
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Flat 14, City Centre, Lashkar"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#111827] focus:outline-none focus:border-[#172554]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="co-city"
                      className="block text-xs font-semibold text-[#334155] mb-1"
                    >
                      City *
                    </label>
                    <input
                      id="co-city"
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Gwalior"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg text-[#111827] focus:outline-none focus:border-[#172554]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="co-pin"
                      className="block text-xs font-semibold text-[#334155] mb-1"
                    >
                      PIN Code *
                    </label>
                    <input
                      id="co-pin"
                      type="text"
                      required
                      maxLength={6}
                      value={pinCode}
                      onChange={(e) => setPinCode(e.target.value)}
                      placeholder="474011"
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#CBD5E1] rounded-lg text-[#111827] focus:outline-none focus:border-[#172554]"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-5 border-t border-[#111827]/12">
                <h3 className="font-display text-base font-extrabold text-[#111827] mb-3">
                  Payment Method
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMethod('upi');
                      setFormError('');
                    }}
                    className={`flex items-start gap-2.5 p-3.5 rounded-xl border-2 text-left transition-colors cursor-pointer ${
                      paymentMethod === 'upi'
                        ? 'border-[#0F766E] bg-white'
                        : 'border-[#CBD5E1] bg-white/60 hover:border-[#111827]'
                    }`}
                  >
                    <QrCode className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#111827]">Direct UPI QR</p>
                      <p className="text-xs text-[#475569] mt-0.5">
                        0% fee · Scan &amp; enter UTR
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMethod('cod');
                      setFormError('');
                    }}
                    className={`flex items-start gap-2.5 p-3.5 rounded-xl border-2 text-left transition-colors cursor-pointer ${
                      paymentMethod === 'cod'
                        ? 'border-[#172554] bg-white'
                        : 'border-[#CBD5E1] bg-white/60 hover:border-[#111827]'
                    }`}
                  >
                    <Banknote className="w-4 h-4 text-[#111827] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#111827]">Cash on Delivery</p>
                      <p className="text-xs text-[#475569] mt-0.5">
                        Pay at your doorstep
                      </p>
                    </div>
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
                    existingUtrs={existingUtrs}
                    paymentConfirmed={upiConfirmed}
                    onChangePaymentConfirmed={(next) => {
                      setUpiConfirmed(next);
                      if (formError) setFormError('');
                    }}
                  />
                )}
              </div>
            </div>

            {/* Right Column: Clean Order Summary & Primary Submit CTA */}
            <div className="lg:col-span-5 p-4 sm:p-6 bg-white border-t-2 lg:border-t-0 lg:border-l-2 border-[#111827] flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <h3 className="font-display text-base font-extrabold text-[#111827]">
                  Your Order ({totalItemCount})
                </h3>

                <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-1">
                  {items.map((item) => {
                    const pricing = getEffectiveItemPricing(item);
                    return (
                      <div
                        key={item.cartItemId}
                        className="flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#111827] line-clamp-1">
                            {item.quantity} × {item.product.name}
                          </p>
                          <p className="text-[#64748B] truncate">{item.variant}</p>
                        </div>
                        <span className="font-mono font-semibold text-[#111827] tabular-nums shrink-0">
                          {formatINR(pricing.lineTotal)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <dl className="space-y-1.5 text-xs pt-3 border-t border-[#E2E8F0]">
                  <div className="flex justify-between text-[#475569]">
                    <dt>Subtotal</dt>
                    <dd className="font-mono tabular-nums">{formatINR(subtotal)}</dd>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-[#1E40AF]">
                      <dt>Promo ({appliedPromo})</dt>
                      <dd className="font-mono tabular-nums">-{formatINR(discount)}</dd>
                    </div>
                  )}
                  {wrapCost > 0 && (
                    <div className="flex justify-between text-[#475569]">
                      <dt>Gift Wrap</dt>
                      <dd className="font-mono tabular-nums">{formatINR(wrapCost)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between text-[#475569]">
                    <dt>Shipping</dt>
                    <dd className="font-mono tabular-nums">
                      {shipping === 0 ? 'Free' : formatINR(shipping)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-[#64748B]">
                    <dt>Includes 12% GST</dt>
                    <dd className="font-mono tabular-nums">
                      {formatINR(taxableValue)} + {formatINR(gstAmount)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-base font-extrabold text-[#111827] pt-3 border-t border-[#E2E8F0]">
                    <dt>Total Payable</dt>
                    <dd className="font-mono tabular-nums">{formatINR(total)}</dd>
                  </div>
                </dl>

                {checkoutPaused && (
                  <div className="p-3 rounded-xl bg-[#FEF3C7] border border-[#B45309] text-xs text-[#78350F] flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" />
                    <p>{designConfig.closedNotice}</p>
                  </div>
                )}

                {formError && (
                  <p
                    role="alert"
                    className="text-xs font-semibold text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2"
                  >
                    {formError}
                  </p>
                )}
              </div>

              <div className="space-y-2.5">
                <button
                  type="submit"
                  disabled={checkoutPaused}
                  className="tactile-btn w-full min-h-[48px] py-3.5 px-5 text-xs font-bold text-[#F7F5EE] bg-[#172554] hover:bg-[#0F766E] rounded-full cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {checkoutPaused
                    ? 'Shop Currently Closed'
                    : paymentMethod === 'upi'
                      ? `Submit UTR & Place Order · ${formatINR(total)}`
                      : `Place COD Order · ${formatINR(total)}`}
                </button>
                <button
                  type="button"
                  data-testid="not-satisfied-price-btn"
                  onClick={() => setPriceInquiryOpen(true)}
                  className="w-full py-2.5 px-4 text-xs font-extrabold text-[#111827] bg-[#F7F5EE] hover:bg-[#D9F238] border-2 border-[#111827] rounded-full transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <Phone className="w-3.5 h-3.5 text-[#0F766E]" />
                  <span>Not satisfied with the price?</span>
                </button>
              </div>
            </div>
          </form>
        )}

        {/* ============================================================
            STEP 3: DEDICATED CENTERED ORDER CONFIRMATION POPUP
           ============================================================ */}
        {step === 'confirmed' && confirmedOrder && (
          <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-5">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-[#DCFCE7] border-2 border-[#0F766E] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6 text-[#0F766E]" />
              </div>
              <p className="font-mono text-xs font-bold text-[#0F766E]">
                Order #{confirmedOrder.orderId}
              </p>
              <h3 className="font-display text-2xl font-extrabold text-[#111827]">
                Thank you, {confirmedOrder.customer.fullName}
              </h3>
              <p className="text-sm text-[#475569] max-w-[44ch] mx-auto leading-relaxed">
                {confirmedOrder.paymentMethod === 'cod'
                  ? 'Your Cash on Delivery order is confirmed and in our Gwalior shop queue.'
                  : `Your UPI UTR (${confirmedOrder.upiUtr}) is logged. Status updates to Payment Approved as soon as we confirm credit in our bank app.`}
              </p>
            </div>

            <div className="bg-white border border-[#CBD5E1] rounded-xl p-4 space-y-3 text-sm">
              <div className="flex justify-between gap-2 text-xs text-[#475569] pb-2 border-b border-[#E2E8F0]">
                <span>Payment</span>
                <span className="font-semibold text-[#111827] text-right">
                  {confirmedOrder.paymentMethod === 'cod'
                    ? 'Cash on Delivery'
                    : `Direct UPI · Pending Verification`}
                </span>
              </div>

              <div className="space-y-2">
                {confirmedOrder.items.map((it, idx) => (
                  <div key={idx} className="flex justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#111827]">
                        {it.quantity} × {it.name}
                      </p>
                      <p className="text-[#64748B]">{it.variant}</p>
                    </div>
                    <span className="font-mono tabular-nums font-semibold text-[#111827] shrink-0">
                      {formatINR(it.unitPrice * it.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-2.5 border-t border-[#E2E8F0] flex justify-between font-bold text-[#111827]">
                <span>Total (Incl. GST)</span>
                <span className="font-mono tabular-nums">{formatINR(confirmedOrder.total)}</span>
              </div>

              <div className="pt-2 border-t border-[#E2E8F0] text-xs text-[#475569]">
                <span className="font-semibold text-[#111827]">Deliver to: </span>
                {confirmedOrder.customer.address}, {confirmedOrder.customer.city} —{' '}
                {confirmedOrder.customer.pinCode}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onOpenTracker(confirmedOrder.orderId)}
                className="tactile-btn min-h-[44px] py-2.5 px-4 text-xs font-bold text-[#F7F5EE] bg-[#172554] hover:bg-[#0F766E] rounded-full cursor-pointer"
              >
                Track Order
              </button>
              <button
                type="button"
                onClick={onOpenMyOrders}
                className="tactile-btn min-h-[44px] py-2.5 px-4 text-xs font-bold text-[#111827] bg-[#D9F238] hover:bg-white rounded-full cursor-pointer"
              >
                My Orders
              </button>
            </div>

            <div className="flex flex-col items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPriceInquiryOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F766E] hover:underline cursor-pointer"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Want to discuss a discount with the shopkeeper?</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 text-xs font-semibold text-[#475569] hover:text-[#111827] cursor-pointer"
              >
                Continue Shopping
              </button>
            </div>
          </div>
        )}

        {/* Inline Popup: Contact the Shopkeeper ("Not satisfied with the price?") */}
        {priceInquiryOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="contact-shopkeeper-title"
            data-testid="contact-shopkeeper-popup"
            onClick={() => setPriceInquiryOpen(false)}
            className="absolute inset-0 z-30 bg-[#0F172A]/75 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-[#F7F5EE] border-2 border-[#111827] rounded-2xl shadow-[6px_6px_0px_#D9F238] overflow-hidden"
            >
              <div className="px-5 py-3.5 bg-[#172554] text-[#F7F5EE] border-b-2 border-[#111827] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-[#D9F238]" />
                  <h3
                    id="contact-shopkeeper-title"
                    className="font-display text-base font-extrabold"
                  >
                    Contact the Shopkeeper
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPriceInquiryOpen(false)}
                  aria-label="Close contact shopkeeper popup"
                  className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">
                  Not satisfied with the listed price of{' '}
                  <strong className="font-mono text-[#111827]">
                    {formatINR(activeSummaryTotal)}
                  </strong>
                  ? Call or message our shopkeeper directly to discuss a custom deal.
                </p>

                <div className="p-3.5 rounded-xl bg-white border-2 border-[#111827] flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-mono uppercase tracking-wider text-[#64748B]">
                      Shopkeeper Direct Number
                    </p>
                    <p className="font-mono text-base font-extrabold text-[#111827]">
                      {shopkeeperPhoneDisplay}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyShopkeeperPhone()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F7F5EE] hover:bg-[#D9F238] border border-[#111827] text-xs font-bold text-[#111827] cursor-pointer"
                  >
                    {phoneCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#0F766E]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <a
                    href={shopkeeperTelHref}
                    className="tactile-btn inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-[#172554] hover:bg-[#0F766E] text-[#F7F5EE] text-xs font-extrabold"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Call Shopkeeper</span>
                  </a>
                  <a
                    href={shopkeeperWhatsAppHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tactile-btn inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-[#D9F238] hover:bg-[#E5FA60] text-[#111827] text-xs font-extrabold"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Message Shopkeeper</span>
                  </a>
                </div>

                <p className="text-[11px] text-[#475569] bg-white border border-[#CBD5E1] rounded-xl p-3 leading-relaxed">
                  <strong>How discounts work:</strong> You can place your order at the current price (Cash on Delivery works great while discussing). Once agreed, the shopkeeper can lower your order price right from their panel and your exact <strong>% OFF</strong> discount will appear live in <em>My Orders</em> and <em>Track Order</em>.
                </p>
              </div>
            </div>
          </div>
        )}
      </motion.div>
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
  existingUtrs,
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
        <CartModalContent
          key={`modal-${storeKey ?? 'all'}-${initialStep}`}
          initialStep={initialStep}
          storeKey={storeKey}
          storeName={storeName}
          items={items}
          savedProfile={savedProfile}
          designConfig={designConfig}
          existingUtrs={existingUtrs}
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
