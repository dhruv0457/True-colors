import type { StaticImageData } from 'next/image';
import type {
  Department,
  GiftSubType,
  ImagePresetKey,
  OrderPaymentStatus,
  OrderRecord,
  Product,
  ProductReview,
} from './catalog';

export type OrderDashboardState =
  | 'pending'
  | 'processing'
  | 'confirmed'
  | 'delivered'
  | 'cancelled';

export type OrderFilterState = 'all' | OrderDashboardState;

export interface StoreAnalyticsBreakdown {
  storeKey: Department;
  label: string;
  ordersCount: number;
  revenue: number;
  netProfit: number;
  colorHex: string;
}

export interface PaymentAnalyticsBreakdown {
  method: 'upi' | 'cod';
  label: string;
  ordersCount: number;
  revenue: number;
  colorHex: string;
}

export interface TopProductAnalyticsItem {
  productId: string;
  name: string;
  department: Department;
  unitsSold: number;
  revenue: number;
}

export interface PriceAdjustmentValidation {
  valid: boolean;
  error?: string;
  originalTotal: number;
  adjustedTotal: number;
  discountAmount: number;
  discountPercent: number;
}

export interface ShopkeeperAnalytics {
  totalOrders: number;
  activeOrdersCount: number;
  uniqueCustomersCount: number;
  pendingVerificationCount: number;
  processingOrdersCount: number;
  confirmedOrdersCount: number;
  deliveredOrdersCount: number;
  outForDeliveryCount: number;
  cancelledOrdersCount: number;
  grossRevenue: number;
  grossOriginalRevenue: number;
  totalDiscountsGiven: number;
  totalProductCost: number;
  netProfit: number;
  hasProductCosts: boolean;
  averageOrderValue: number;
  activeProductsCount: number;
  outOfStockCount: number;
  totalReviewsCount: number;
  averageStoreRating: number;
  storeBreakdown: StoreAnalyticsBreakdown[];
  paymentBreakdown: PaymentAnalyticsBreakdown[];
  topProducts: TopProductAnalyticsItem[];
}

export interface AllowedOrderActions {
  state: OrderDashboardState;
  canVerifyPayment: boolean;
  canRejectPayment: boolean;
  canStartProcessing: boolean;
  canConfirmOrder: boolean;
  canMarkDelivered: boolean;
  canUpdateDeliveryTime: boolean;
  canAdjustPrice: boolean;
  canCancelOrder: boolean;
  canRestoreOrder: boolean;
  isLocked: boolean;
}

/**
 * Classifies an order into its canonical Shopkeeper Dashboard state:
 * - pending (step 1): New order awaiting shopkeeper review
 * - processing (step 2): In confirmation processing (checking payment/details/customer approval)
 * - confirmed (step 3): Confirmed by shopkeeper for delivery
 * - delivered (step 4): Delivered to customer (terminal/locked)
 * - cancelled: Cancelled before delivery
 */
export function getOrderDashboardState(order: OrderRecord): OrderDashboardState {
  if (order.cancelled) return 'cancelled';
  if (order.statusStep >= 4) return 'delivered';
  if (order.statusStep === 3) return 'confirmed';
  if (order.statusStep === 2) return 'processing';
  return 'pending';
}

/**
 * Single source of truth for which shopkeeper actions are valid for an order's current state.
 * Prevents double-confirming confirmed orders, moving confirmed orders back to processing,
 * delivering unconfirmed orders, or mutating delivered/cancelled orders.
 */
export function getAllowedOrderActions(order: OrderRecord): AllowedOrderActions {
  const state = getOrderDashboardState(order);
  const isLocked = !order.cancelled && state === 'delivered';
  const isUpi = order.paymentMethod !== 'cod';

  return {
    state,
    canVerifyPayment: !order.cancelled && !isLocked && isUpi && order.paymentStatus !== 'verified',
    canRejectPayment:
      !order.cancelled &&
      !isLocked &&
      state !== 'confirmed' &&
      isUpi &&
      order.paymentStatus === 'pending_verification',
    canStartProcessing: !order.cancelled && state === 'pending',
    canConfirmOrder: !order.cancelled && (state === 'pending' || state === 'processing'),
    canMarkDelivered: !order.cancelled && state === 'confirmed',
    canUpdateDeliveryTime: !order.cancelled && !isLocked,
    canAdjustPrice: !order.cancelled && !isLocked,
    canCancelOrder: !order.cancelled && !isLocked,
    canRestoreOrder: Boolean(order.cancelled),
    isLocked,
  };
}

/**
 * Validates whether a ShopkeeperOrderAction is a permitted transition from the order's current state.
 */
export function validateOrderActionTransition(
  order: OrderRecord,
  action: ShopkeeperOrderAction
): { valid: boolean; error?: string } {
  const allowed = getAllowedOrderActions(order);

  switch (action.type) {
    case 'verify-payment':
      return allowed.canVerifyPayment
        ? { valid: true }
        : { valid: false, error: 'Payment is already verified or cannot be changed in this state.' };

    case 'reject-payment':
      return allowed.canRejectPayment
        ? { valid: true }
        : { valid: false, error: 'Payment can only be rejected while pending verification.' };

    case 'confirm-order':
      return allowed.canConfirmOrder
        ? { valid: true }
        : {
            valid: false,
            error:
              allowed.state === 'confirmed'
                ? 'This order is already confirmed for delivery.'
                : allowed.state === 'delivered'
                  ? 'Delivered orders are already completed.'
                  : 'Restore this cancelled order before confirming it.',
          };

    case 'set-delivery-time': {
      if (!allowed.canUpdateDeliveryTime) {
        return {
          valid: false,
          error: 'Delivery time cannot be edited on delivered or cancelled orders.',
        };
      }
      if (!action.estimatedDelivery?.trim()) {
        return { valid: false, error: 'Please enter a delivery timeframe.' };
      }
      if (action.confirmOrder && !allowed.canConfirmOrder) {
        return { valid: false, error: 'This order is already confirmed.' };
      }
      return { valid: true };
    }

    case 'set-stage': {
      if (order.cancelled) {
        return { valid: false, error: 'Restore this cancelled order before changing its stage.' };
      }
      if (allowed.isLocked) {
        return { valid: false, error: 'Delivered orders are completed and locked.' };
      }
      if (action.step === 2) {
        return allowed.canStartProcessing
          ? { valid: true }
          : { valid: false, error: 'Only pending orders can move to Confirmation Processing.' };
      }
      if (action.step === 3) {
        return allowed.canConfirmOrder
          ? { valid: true }
          : { valid: false, error: 'This order is already confirmed.' };
      }
      if (action.step === 4) {
        return allowed.canMarkDelivered
          ? { valid: true }
          : { valid: false, error: 'Confirm the order first before marking it as Delivered.' };
      }
      return { valid: false, error: 'Orders cannot be moved backward to Pending.' };
    }

    case 'cancel-order':
      return allowed.canCancelOrder
        ? { valid: true }
        : { valid: false, error: 'Delivered or already cancelled orders cannot be cancelled.' };

    case 'restore-order':
      return allowed.canRestoreOrder
        ? { valid: true }
        : { valid: false, error: 'Only cancelled orders can be restored.' };

    case 'adjust-price': {
      if (!allowed.canAdjustPrice) {
        return {
          valid: false,
          error: 'Price cannot be adjusted on delivered or cancelled orders.',
        };
      }
      const check = validatePriceAdjustment(order, Number(action.newTotal));
      return check.valid ? { valid: true } : { valid: false, error: check.error };
    }
  }
}

/**
 * Filters orders by dashboard state ('all' | 'pending' | 'processing' | 'confirmed' | 'delivered' | 'cancelled').
 */
export function filterOrdersByDashboardState(
  orders: OrderRecord[],
  filter: OrderFilterState
): OrderRecord[] {
  if (filter === 'all') return orders;
  return orders.filter((ord) => getOrderDashboardState(ord) === filter);
}

export type ShopkeeperOrderAction =
  | { type: 'verify-payment'; note?: string }
  | { type: 'reject-payment'; note?: string }
  | {
      type: 'confirm-order';
      estimatedDelivery?: string;
      deliveryPromiseNote?: string;
      nextStep?: 1 | 2 | 3 | 4;
    }
  | {
      type: 'set-delivery-time';
      estimatedDelivery: string;
      deliveryPromiseNote?: string;
      confirmOrder?: boolean;
    }
  | {
      type: 'set-stage';
      step: 1 | 2 | 3 | 4;
      statusLabel?: string;
    }
  | {
      type: 'cancel-order';
      reason?: string;
    }
  | {
      type: 'restore-order';
    }
  | {
      type: 'adjust-price';
      newTotal: number;
      note?: string;
    };

export interface ProductDraftInput {
  id?: string;
  sku?: string;
  name: string;
  department: Department;
  subcategory?: string;
  giftType?: GiftSubType;
  price: number;
  originalPrice?: number;
  costPrice?: number;
  stockCount: number;
  inStock?: boolean;
  dispatchTime?: string;
  unitLabel?: string;
  shortDescription?: string;
  description?: string;
  imagePresetKey?: ImagePresetKey;
  customImageDataUrl?: string;
  variantLabel?: string;
  variantOptions?: string[];
  customizable?: boolean;
  tag?: string;
  bestSeller?: boolean;
  recommended?: boolean;
  newArrival?: boolean;
}

const DEFAULT_STAGE_LABELS: Record<1 | 2 | 3 | 4, string> = {
  1: 'Order Placed — Waiting for Shopkeeper Review',
  2: 'Confirmation Processing — Reviewing Details & Payment with Customer',
  3: 'Confirmed for Delivery — Approved by True Colors Shopkeeper',
  4: 'Delivered — Order Received by Customer',
};

const VALID_DEPARTMENTS = new Set<Department>(['stationery', 'printing', 'gifts']);
const VALID_PRESETS = new Set<ImagePresetKey>([
  'notebooks',
  'apparel',
  'gifts',
  'pen',
  'mug',
  'desk',
  'cards',
  'hero',
]);
const DEPARTMENT_LABELS: Record<Department, string> = {
  stationery: 'Stationery Store',
  printing: 'Print Studio',
  gifts: 'Gifts Store',
};

function formatTimestamp(now: Date): string {
  return now.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function normalizeCustomerKey(order: OrderRecord): string {
  const digits = (order.customer?.phone ?? '').replace(/\D+/g, '');
  if (digits.length >= 6) {
    return `phone:${digits.slice(-10)}`;
  }
  const name = (order.customer?.fullName ?? '').trim().toLowerCase();
  if (name) {
    return `name:${name}`;
  }
  return `order:${order.orderId}`;
}

/**
 * Strictly validates a shopkeeper order price adjustment:
 * The shopkeeper may ONLY lower (or keep equal) the price relative to the order's originalTotal (X).
 * Raising the price above X (Y > X) is always rejected.
 */
export function validatePriceAdjustment(
  order: Pick<OrderRecord, 'total' | 'originalTotal'>,
  rawNewTotal: number
): PriceAdjustmentValidation {
  const baseTotal = Math.max(
    0,
    Math.round(
      Number.isFinite(order.originalTotal) && (order.originalTotal as number) > 0
        ? (order.originalTotal as number)
        : Number.isFinite(order.total)
          ? order.total
          : 0
    )
  );

  if (typeof rawNewTotal !== 'number' || !Number.isFinite(rawNewTotal)) {
    return {
      valid: false,
      error: 'Please enter a valid rupee amount.',
      originalTotal: baseTotal,
      adjustedTotal: baseTotal,
      discountAmount: 0,
      discountPercent: 0,
    };
  }

  const adjustedTotal = Math.round(rawNewTotal);
  if (adjustedTotal < 0) {
    return {
      valid: false,
      error: 'Discounted price cannot be negative.',
      originalTotal: baseTotal,
      adjustedTotal: baseTotal,
      discountAmount: 0,
      discountPercent: 0,
    };
  }

  if (adjustedTotal > baseTotal) {
    return {
      valid: false,
      error: `New price (₹${adjustedTotal.toLocaleString('en-IN')}) cannot exceed the original order price of ₹${baseTotal.toLocaleString('en-IN')}. You can only lower the price to give a discount.`,
      originalTotal: baseTotal,
      adjustedTotal: baseTotal,
      discountAmount: 0,
      discountPercent: 0,
    };
  }

  const discountAmount = Math.max(0, baseTotal - adjustedTotal);
  const discountPercent =
    baseTotal > 0 && discountAmount > 0
      ? Math.round((discountAmount / baseTotal) * 1000) / 10
      : 0;

  return {
    valid: true,
    originalTotal: baseTotal,
    adjustedTotal,
    discountAmount,
    discountPercent,
  };
}

/**
 * Computes strictly real-time e-commerce KPIs and chart breakdowns from actual orders & catalog.
 * Never invents artificial figures: 0 orders produces ₹0 revenue, ₹0 net profit, and 0% slices.
 */
export function computeShopkeeperAnalytics(
  orders: OrderRecord[],
  products: Product[]
): ShopkeeperAnalytics {
  const uniquePeople = new Set<string>();
  let activeOrdersCount = 0;
  let pendingVerificationCount = 0;
  let processingOrdersCount = 0;
  let confirmedOrdersCount = 0;
  let outForDeliveryCount = 0;
  let cancelledOrdersCount = 0;
  let grossRevenue = 0;
  let grossOriginalRevenue = 0;
  let totalDiscountsGiven = 0;
  let totalProductCost = 0;

  const productById = new Map<string, Product>();
  const productByName = new Map<string, Product>();
  let hasProductCosts = false;
  for (const prod of products) {
    productById.set(prod.id, prod);
    productByName.set(prod.name.toLowerCase(), prod);
    if (typeof prod.costPrice === 'number' && Number.isFinite(prod.costPrice) && prod.costPrice > 0) {
      hasProductCosts = true;
    }
  }

  const storeMap: Record<Department, StoreAnalyticsBreakdown> = {
    stationery: {
      storeKey: 'stationery',
      label: 'Stationery Store',
      ordersCount: 0,
      revenue: 0,
      netProfit: 0,
      colorHex: '#1E40AF',
    },
    printing: {
      storeKey: 'printing',
      label: 'Print Studio',
      ordersCount: 0,
      revenue: 0,
      netProfit: 0,
      colorHex: '#0F766E',
    },
    gifts: {
      storeKey: 'gifts',
      label: 'Gifts Store',
      ordersCount: 0,
      revenue: 0,
      netProfit: 0,
      colorHex: '#701A75',
    },
  };

  const paymentMap: Record<'upi' | 'cod', PaymentAnalyticsBreakdown> = {
    upi: {
      method: 'upi',
      label: 'UPI / Online',
      ordersCount: 0,
      revenue: 0,
      colorHex: '#0F766E',
    },
    cod: {
      method: 'cod',
      label: 'Cash on Delivery',
      ordersCount: 0,
      revenue: 0,
      colorHex: '#D97706',
    },
  };

  const topProductsMap = new Map<string, TopProductAnalyticsItem>();

  for (const ord of orders) {
    uniquePeople.add(normalizeCustomerKey(ord));

    if (ord.cancelled) {
      cancelledOrdersCount += 1;
      continue;
    }

    activeOrdersCount += 1;
    const realizedTotal = Number.isFinite(ord.total) ? Math.max(0, ord.total) : 0;
    const baseTotal =
      typeof ord.originalTotal === 'number' && Number.isFinite(ord.originalTotal) && ord.originalTotal >= realizedTotal
        ? ord.originalTotal
        : realizedTotal;
    const shopDiscount =
      typeof ord.shopkeeperDiscountAmount === 'number' && Number.isFinite(ord.shopkeeperDiscountAmount)
        ? Math.max(0, ord.shopkeeperDiscountAmount)
        : Math.max(0, baseTotal - realizedTotal);
    const catalogDiscount = Number.isFinite(ord.discount) ? Math.max(0, ord.discount) : 0;

    grossRevenue += realizedTotal;
    grossOriginalRevenue += baseTotal;
    totalDiscountsGiven += shopDiscount + catalogDiscount;

    let orderCost = 0;
    const storeKey: Department =
      ord.storeKey && storeMap[ord.storeKey] ? ord.storeKey : 'stationery';

    for (const item of ord.items ?? []) {
      const qty = Math.max(1, Number(item.quantity) || 1);
      const unitPrice = Math.max(0, Number(item.unitPrice) || 0);
      const matchedProduct =
        (item.productId ? productById.get(item.productId) : undefined) ??
        productByName.get((item.name ?? '').toLowerCase());

      if (
        matchedProduct &&
        typeof matchedProduct.costPrice === 'number' &&
        Number.isFinite(matchedProduct.costPrice) &&
        matchedProduct.costPrice > 0
      ) {
        orderCost += matchedProduct.costPrice * qty;
      }

      const prodKey = item.productId || item.name;
      const existingTop = topProductsMap.get(prodKey);
      if (existingTop) {
        existingTop.unitsSold += qty;
        existingTop.revenue += unitPrice * qty;
      } else {
        topProductsMap.set(prodKey, {
          productId: prodKey,
          name: item.name,
          department: matchedProduct?.department ?? storeKey,
          unitsSold: qty,
          revenue: unitPrice * qty,
        });
      }
    }

    totalProductCost += orderCost;
    const orderNetProfit = Math.max(0, realizedTotal - orderCost);

    storeMap[storeKey].ordersCount += 1;
    storeMap[storeKey].revenue += realizedTotal;
    storeMap[storeKey].netProfit += orderNetProfit;

    const payKey: 'upi' | 'cod' = ord.paymentMethod === 'cod' ? 'cod' : 'upi';
    paymentMap[payKey].ordersCount += 1;
    paymentMap[payKey].revenue += realizedTotal;

    const state = getOrderDashboardState(ord);
    if (state === 'pending') {
      pendingVerificationCount += 1;
    } else if (state === 'processing') {
      processingOrdersCount += 1;
    } else if (state === 'confirmed') {
      confirmedOrdersCount += 1;
    } else if (state === 'delivered') {
      outForDeliveryCount += 1;
    }
  }

  let activeProductsCount = 0;
  let outOfStockCount = 0;
  let totalReviewsCount = 0;
  let ratingSum = 0;

  for (const prod of products) {
    if (prod.inStock && prod.stockCount > 0) {
      activeProductsCount += 1;
    } else {
      outOfStockCount += 1;
    }

    const visibleReviews = (prod.reviews ?? []).filter((r) => r.status !== 'hidden');
    for (const rev of visibleReviews) {
      totalReviewsCount += 1;
      ratingSum += Math.min(5, Math.max(1, Number(rev.rating) || 5));
    }
  }

  const averageStoreRating =
    totalReviewsCount > 0
      ? Math.round((ratingSum / totalReviewsCount) * 10) / 10
      : 0;

  const netProfit = Math.max(0, grossRevenue - totalProductCost);
  const averageOrderValue =
    activeOrdersCount > 0 ? Math.round(grossRevenue / activeOrdersCount) : 0;

  const topProducts = Array.from(topProductsMap.values())
    .sort((a, b) => b.revenue - a.revenue || b.unitsSold - a.unitsSold)
    .slice(0, 6);

  return {
    totalOrders: orders.length,
    activeOrdersCount,
    uniqueCustomersCount: uniquePeople.size,
    pendingVerificationCount,
    processingOrdersCount,
    confirmedOrdersCount,
    deliveredOrdersCount: outForDeliveryCount,
    outForDeliveryCount,
    cancelledOrdersCount,
    grossRevenue,
    grossOriginalRevenue,
    totalDiscountsGiven,
    totalProductCost,
    netProfit,
    hasProductCosts,
    averageOrderValue,
    activeProductsCount,
    outOfStockCount,
    totalReviewsCount,
    averageStoreRating,
    storeBreakdown: [storeMap.stationery, storeMap.printing, storeMap.gifts],
    paymentBreakdown: [paymentMap.upi, paymentMap.cod],
    topProducts,
  };
}

/**
 * Pure state reducer for shopkeeper order actions: payment verification,
 * order confirmation, custom delivery time promise, stage progression, and cancellation.
 */
export function applyOrderShopkeeperAction(
  order: OrderRecord,
  action: ShopkeeperOrderAction,
  now: Date = new Date()
): OrderRecord {
  const transition = validateOrderActionTransition(order, action);
  if (!transition.valid) {
    return order;
  }

  const stamp = formatTimestamp(now);

  switch (action.type) {
    case 'verify-payment': {
      const nextStep: 1 | 2 | 3 | 4 = order.statusStep < 2 ? 2 : order.statusStep;
      const nextStatusLabel =
        order.statusStep < 2
          ? 'Confirmation Processing — Payment Verified, Awaiting Final Delivery Confirmation'
          : order.statusLabel;
      return {
        ...order,
        cancelled: false,
        cancellationReason: undefined,
        cancelledAt: undefined,
        paymentStatus: 'verified' as OrderPaymentStatus,
        paymentVerifiedAt: stamp,
        paymentNote: action.note?.trim() || 'Payment verified by shopkeeper.',
        statusStep: nextStep,
        statusLabel: nextStatusLabel,
      };
    }

    case 'reject-payment': {
      return {
        ...order,
        paymentStatus: 'rejected' as OrderPaymentStatus,
        paymentNote:
          action.note?.trim() || 'Payment could not be matched. Please contact True Colors Gwalior.',
        statusStep: 1,
        statusLabel: 'Payment Verification Issue — Contact Shop',
      };
    }

    case 'confirm-order': {
      const cleanEta = action.estimatedDelivery?.trim().slice(0, 80);
      const cleanNote = action.deliveryPromiseNote?.trim().slice(0, 180);
      const resolvedEta = cleanEta || order.estimatedDelivery;
      return {
        ...order,
        cancelled: false,
        cancellationReason: undefined,
        cancelledAt: undefined,
        confirmedAt: stamp,
        estimatedDelivery: resolvedEta,
        deliveryPromiseNote: cleanNote !== undefined ? cleanNote || undefined : order.deliveryPromiseNote,
        paymentStatus:
          order.paymentStatus === 'pending_verification' ? 'verified' : order.paymentStatus,
        paymentVerifiedAt:
          order.paymentStatus === 'pending_verification' ? stamp : order.paymentVerifiedAt,
        statusStep: 3,
        statusLabel: cleanEta
          ? `Confirmed for Delivery — Scheduled for ${cleanEta}`
          : DEFAULT_STAGE_LABELS[3],
      };
    }

    case 'set-delivery-time': {
      const cleanEta = action.estimatedDelivery.trim().slice(0, 80);
      const cleanNote = action.deliveryPromiseNote?.trim().slice(0, 180);
      if (!cleanEta) return order;
      const shouldConfirm = Boolean(action.confirmOrder) && order.statusStep < 3;
      const nextStep: 1 | 2 | 3 | 4 = shouldConfirm ? 3 : order.statusStep;
      return {
        ...order,
        estimatedDelivery: cleanEta,
        deliveryPromiseNote: cleanNote || order.deliveryPromiseNote,
        confirmedAt: shouldConfirm ? order.confirmedAt ?? stamp : order.confirmedAt,
        statusStep: nextStep,
        statusLabel:
          shouldConfirm || order.statusStep === 3
            ? `Confirmed for Delivery — Scheduled for ${cleanEta}`
            : order.statusLabel,
      };
    }

    case 'set-stage': {
      const safeStep = action.step;
      const defaultLabel =
        safeStep === 3 && order.estimatedDelivery
          ? `Confirmed for Delivery — Scheduled for ${order.estimatedDelivery}`
          : DEFAULT_STAGE_LABELS[safeStep];
      return {
        ...order,
        cancelled: false,
        cancellationReason: undefined,
        cancelledAt: undefined,
        statusStep: safeStep,
        statusLabel: action.statusLabel?.trim() || defaultLabel,
        confirmedAt: safeStep >= 3 ? order.confirmedAt ?? stamp : order.confirmedAt,
        paymentStatus:
          safeStep >= 3 && order.paymentStatus === 'pending_verification'
            ? 'verified'
            : order.paymentStatus,
        paymentVerifiedAt:
          safeStep >= 3 && order.paymentStatus === 'pending_verification'
            ? stamp
            : order.paymentVerifiedAt,
      };
    }

    case 'cancel-order': {
      const reason = action.reason?.trim().slice(0, 180) || 'Cancelled by shopkeeper.';
      return {
        ...order,
        cancelled: true,
        cancelledAt: stamp,
        cancellationReason: reason,
        statusLabel: `Order Cancelled — ${reason}`,
      };
    }

    case 'restore-order': {
      const safeStep: 1 | 2 | 3 = order.statusStep >= 3 ? 3 : order.statusStep === 2 ? 2 : 1;
      return {
        ...order,
        cancelled: false,
        cancelledAt: undefined,
        cancellationReason: undefined,
        statusStep: safeStep,
        statusLabel: DEFAULT_STAGE_LABELS[safeStep],
      };
    }

    case 'adjust-price': {
      const check = validatePriceAdjustment(order, action.newTotal);
      if (!check.valid) {
        return order;
      }
      const nextTaxable = Math.round(check.adjustedTotal / 1.12);
      const nextGst = Math.max(0, check.adjustedTotal - nextTaxable);
      const cleanNote = action.note?.trim().slice(0, 160) || undefined;
      return {
        ...order,
        originalTotal: check.originalTotal,
        total: check.adjustedTotal,
        shopkeeperDiscountAmount: check.discountAmount,
        shopkeeperDiscountPercent: check.discountPercent,
        shopkeeperDiscountNote:
          check.discountAmount > 0 ? cleanNote ?? order.shopkeeperDiscountNote : undefined,
        priceAdjustedAt: stamp,
        gstBreakdown: {
          taxableValue: nextTaxable,
          gstRate: order.gstBreakdown?.gstRate ?? 12,
          gstAmount: nextGst,
        },
      };
    }
  }
}

/**
 * Recalculates a product's rating and visible review count from its reviews array.
 */
export function recalculateProductRating(
  reviews: ProductReview[],
  fallbackRating = 0
): { rating: number; reviewCount: number } {
  const visible = reviews.filter((r) => r.status !== 'hidden');
  if (visible.length === 0) {
    return { rating: fallbackRating, reviewCount: 0 };
  }
  const sum = visible.reduce(
    (acc, r) => acc + Math.min(5, Math.max(1, Number(r.rating) || 5)),
    0
  );
  return {
    rating: Math.round((sum / visible.length) * 10) / 10,
    reviewCount: visible.length,
  };
}

/**
 * Sanitizes a custom image URL / data URL so unsafe javascript: or svg payloads are never stored.
 */
export function isSafeProductImageDataUrl(url: string | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed);
}

/**
 * Validates and constructs a safe Product object from shopkeeper form input.
 */
export function buildSanitizedProduct(
  input: ProductDraftInput,
  existingProduct?: Product,
  resolvePresetImage?: (presetKey: ImagePresetKey) => StaticImageData | string
): Product {
  const department: Department = VALID_DEPARTMENTS.has(input.department)
    ? input.department
    : existingProduct?.department ?? 'stationery';

  const cleanName = input.name.trim().slice(0, 110) || existingProduct?.name || 'New Store Product';
  const safePrice = Math.max(1, Math.min(500_000, Math.round(Number(input.price) || 1)));
  const rawOriginal =
    input.originalPrice !== undefined && Number.isFinite(Number(input.originalPrice))
      ? Math.round(Number(input.originalPrice))
      : undefined;
  const safeOriginalPrice =
    rawOriginal && rawOriginal > safePrice ? Math.min(900_000, rawOriginal) : undefined;

  const rawCost =
    input.costPrice !== undefined && Number.isFinite(Number(input.costPrice))
      ? Math.round(Number(input.costPrice))
      : existingProduct?.costPrice;
  const safeCostPrice =
    rawCost !== undefined && rawCost > 0 ? Math.min(500_000, rawCost) : undefined;

  const safeStock = Math.max(0, Math.min(100_000, Math.round(Number(input.stockCount) || 0)));
  const inStock = input.inStock !== undefined ? Boolean(input.inStock) && safeStock > 0 : safeStock > 0;

  const presetKey: ImagePresetKey =
    input.imagePresetKey && VALID_PRESETS.has(input.imagePresetKey)
      ? input.imagePresetKey
      : existingProduct?.imagePresetKey ??
        (department === 'printing' ? 'apparel' : department === 'gifts' ? 'gifts' : 'notebooks');

  const safeCustomImage = isSafeProductImageDataUrl(input.customImageDataUrl)
    ? input.customImageDataUrl!.trim()
    : undefined;

  const resolvedImage: StaticImageData | string =
    safeCustomImage ??
    (existingProduct && !input.imagePresetKey
      ? existingProduct.image
      : resolvePresetImage
        ? resolvePresetImage(presetKey)
        : '');

  const slug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);

  const id =
    input.id?.trim() ||
    existingProduct?.id ||
    `${department.slice(0, 3)}-${slug || 'item'}-${Date.now().toString(36).slice(-5)}`;

  const sku =
    input.sku?.trim().toUpperCase().slice(0, 24) ||
    existingProduct?.sku ||
    `TC-${department.slice(0, 3).toUpperCase()}-${Math.floor(100 + (Date.now() % 900))}`;

  const cleanOptions = (input.variantOptions ?? existingProduct?.variants.options ?? ['Standard'])
    .map((opt) => opt.trim().slice(0, 48))
    .filter(Boolean);

  const shortDesc =
    input.shortDescription?.trim().slice(0, 180) ||
    existingProduct?.shortDescription ||
    `Quality ${DEPARTMENT_LABELS[department].toLowerCase()} from True Colors, Gwalior.`;

  const fullDesc =
    input.description?.trim().slice(0, 1000) ||
    existingProduct?.description ||
    shortDesc;

  return {
    ...(existingProduct ?? {
      rating: 0,
      reviewCount: 0,
      specs: [
        { label: 'Store', value: DEPARTMENT_LABELS[department] },
        { label: 'Fulfilled By', value: 'True Colors, Gwalior' },
      ],
      reviews: [],
    }),
    id,
    sku,
    name: cleanName,
    department,
    departmentLabel: DEPARTMENT_LABELS[department],
    subcategory:
      input.subcategory?.trim().slice(0, 60) ||
      existingProduct?.subcategory ||
      (department === 'gifts'
        ? 'Gift Hampers'
        : department === 'printing'
          ? 'Custom Print'
          : 'Everyday Stationery'),
    giftType:
      department === 'gifts'
        ? input.giftType ?? existingProduct?.giftType ?? 'ready'
        : undefined,
    price: safePrice,
    originalPrice: safeOriginalPrice,
    costPrice: safeCostPrice,
    image: resolvedImage,
    imagePresetKey: presetKey,
    shortDescription: shortDesc,
    description: fullDesc,
    variants: {
      label: input.variantLabel?.trim().slice(0, 40) || existingProduct?.variants.label || 'Option',
      options: cleanOptions.length > 0 ? cleanOptions : ['Standard'],
    },
    customizable: input.customizable ?? existingProduct?.customizable ?? department === 'printing',
    dispatchTime:
      input.dispatchTime?.trim().slice(0, 60) ||
      existingProduct?.dispatchTime ||
      (department === 'printing' ? '48 hours' : 'Same-day in Gwalior'),
    inStock,
    stockCount: safeStock,
    tag: input.tag?.trim().slice(0, 40) || existingProduct?.tag || undefined,
    unitLabel: input.unitLabel?.trim().slice(0, 40) || existingProduct?.unitLabel || undefined,
    badges: {
      bestSeller: input.bestSeller ?? existingProduct?.badges?.bestSeller ?? false,
      recommended: input.recommended ?? existingProduct?.badges?.recommended ?? false,
      newArrival: input.newArrival ?? existingProduct?.badges?.newArrival ?? !existingProduct,
    },
  };
}

/**
 * Validates shopkeeper passcodes while explicitly allowing ANY word, uppercase/lowercase
 * letters, numbers, hyphens, spaces, and barcode/keyboard symbols (4–128 chars).
 */
export function validatePasscodeInput(
  raw: string,
  mode: 'setup' | 'login'
): { valid: boolean; error?: string } {
  if (typeof raw !== 'string') {
    return { valid: false, error: 'Please enter a passcode.' };
  }
  // Reject only completely empty / whitespace-only inputs or ASCII control characters
  if (raw.trim().length === 0) {
    return { valid: false, error: 'Passcode cannot be blank.' };
  }
  if (/[\x00-\x1F\x7F]/.test(raw)) {
    return { valid: false, error: 'Passcode contains unsupported control characters.' };
  }
  const minLen = mode === 'setup' ? 4 : 1;
  if (raw.length < minLen) {
    return {
      valid: false,
      error: `Please enter at least ${minLen} characters (letters, numbers, hyphens, or symbols).`,
    };
  }
  if (raw.length > 128) {
    return { valid: false, error: 'Passcode must be 128 characters or fewer.' };
  }
  return { valid: true };
}
