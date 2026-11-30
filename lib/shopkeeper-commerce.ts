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

export interface ShopkeeperAnalytics {
  totalOrders: number;
  uniqueCustomersCount: number;
  pendingVerificationCount: number;
  processingOrdersCount: number;
  confirmedOrdersCount: number;
  deliveredOrdersCount: number;
  outForDeliveryCount: number;
  cancelledOrdersCount: number;
  grossRevenue: number;
  activeProductsCount: number;
  outOfStockCount: number;
  totalReviewsCount: number;
  averageStoreRating: number;
}

/**
 * Classifies an order into its canonical Shopkeeper Dashboard state.
 */
export function getOrderDashboardState(order: OrderRecord): OrderDashboardState {
  if (order.cancelled) return 'cancelled';
  if (order.statusStep >= 4) return 'delivered';
  if (order.statusStep === 3) return 'confirmed';
  if (order.statusStep === 2) return 'processing';
  return 'pending';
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
  1: 'Order Placed — Awaiting Shop Confirmation',
  2: 'Processing — Preparing at True Colors Studio, Gwalior',
  3: 'Confirmed & Packed — Ready for Dispatch',
  4: 'Out for Delivery — Express Courier',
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
 * Computes real-time e-commerce KPIs including how many unique people placed orders.
 */
export function computeShopkeeperAnalytics(
  orders: OrderRecord[],
  products: Product[]
): ShopkeeperAnalytics {
  const uniquePeople = new Set<string>();
  let pendingVerificationCount = 0;
  let processingOrdersCount = 0;
  let confirmedOrdersCount = 0;
  let outForDeliveryCount = 0;
  let cancelledOrdersCount = 0;
  let grossRevenue = 0;

  for (const ord of orders) {
    uniquePeople.add(normalizeCustomerKey(ord));

    if (ord.cancelled) {
      cancelledOrdersCount += 1;
      continue;
    }

    grossRevenue += Number.isFinite(ord.total) ? Math.max(0, ord.total) : 0;

    const state = getOrderDashboardState(ord);
    if (state === 'pending' || ord.paymentStatus === 'pending_verification') {
      pendingVerificationCount += 1;
    }
    if (state === 'processing') {
      processingOrdersCount += 1;
    }
    if (state === 'confirmed' || ord.confirmedAt) {
      confirmedOrdersCount += 1;
    }
    if (state === 'delivered') {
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
      : 4.9;

  return {
    totalOrders: orders.length,
    uniqueCustomersCount: uniquePeople.size,
    pendingVerificationCount,
    processingOrdersCount,
    confirmedOrdersCount,
    deliveredOrdersCount: outForDeliveryCount,
    outForDeliveryCount,
    cancelledOrdersCount,
    grossRevenue,
    activeProductsCount,
    outOfStockCount,
    totalReviewsCount,
    averageStoreRating,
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
  const stamp = formatTimestamp(now);

  switch (action.type) {
    case 'verify-payment': {
      const nextStep: 1 | 2 | 3 | 4 = order.statusStep < 2 ? 2 : order.statusStep;
      const nextStatusLabel =
        order.statusStep < 2
          ? 'Payment Verified — Preparing Order at True Colors Studio'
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
      const nextStep: 1 | 2 | 3 | 4 = action.nextStep ?? (order.statusStep < 3 ? 3 : order.statusStep);
      const resolvedEta = cleanEta || order.estimatedDelivery;
      return {
        ...order,
        cancelled: false,
        cancellationReason: undefined,
        cancelledAt: undefined,
        confirmedAt: stamp,
        estimatedDelivery: resolvedEta,
        deliveryPromiseNote: cleanNote ?? order.deliveryPromiseNote,
        paymentStatus:
          order.paymentStatus === 'pending_verification' ? 'verified' : order.paymentStatus,
        paymentVerifiedAt:
          order.paymentStatus === 'pending_verification' ? stamp : order.paymentVerifiedAt,
        statusStep: nextStep,
        statusLabel: cleanEta
          ? `Order Confirmed — Delivery scheduled for ${cleanEta}`
          : 'Order Confirmed by True Colors Shopkeeper',
      };
    }

    case 'set-delivery-time': {
      const cleanEta = action.estimatedDelivery.trim().slice(0, 80);
      const cleanNote = action.deliveryPromiseNote?.trim().slice(0, 180);
      if (!cleanEta) return order;
      const shouldConfirm = Boolean(action.confirmOrder);
      const nextStep: 1 | 2 | 3 | 4 =
        shouldConfirm && order.statusStep < 3 ? 3 : order.statusStep;
      return {
        ...order,
        cancelled: shouldConfirm ? false : order.cancelled,
        cancellationReason: shouldConfirm ? undefined : order.cancellationReason,
        cancelledAt: shouldConfirm ? undefined : order.cancelledAt,
        estimatedDelivery: cleanEta,
        deliveryPromiseNote: cleanNote || order.deliveryPromiseNote,
        confirmedAt: shouldConfirm ? order.confirmedAt ?? stamp : order.confirmedAt,
        statusStep: nextStep,
        statusLabel: shouldConfirm
          ? `Order Confirmed — Delivery scheduled for ${cleanEta}`
          : order.statusLabel,
      };
    }

    case 'set-stage': {
      const safeStep = ([1, 2, 3, 4].includes(action.step) ? action.step : order.statusStep) as
        | 1
        | 2
        | 3
        | 4;
      return {
        ...order,
        cancelled: false,
        cancellationReason: undefined,
        cancelledAt: undefined,
        statusStep: safeStep,
        statusLabel: action.statusLabel?.trim() || DEFAULT_STAGE_LABELS[safeStep],
        confirmedAt: safeStep >= 3 ? order.confirmedAt ?? stamp : order.confirmedAt,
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
      return {
        ...order,
        cancelled: false,
        cancelledAt: undefined,
        cancellationReason: undefined,
        statusLabel: DEFAULT_STAGE_LABELS[order.statusStep],
      };
    }
  }
}

/**
 * Recalculates a product's rating and visible review count from its reviews array.
 */
export function recalculateProductRating(
  reviews: ProductReview[],
  fallbackRating = 4.8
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
      rating: 4.9,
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
