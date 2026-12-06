import type { Department, OrderPaymentStatus, OrderRecord } from './catalog';

const VALID_DEPARTMENTS = new Set<Department>(['stationery', 'printing', 'gifts']);
const ORDER_ID_REGEX = /^[a-zA-Z0-9_-]{4,64}$/;
const SAFE_DATA_IMAGE_REGEX = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]{16,180000}$/i;

function cleanText(raw: unknown, maxLen: number, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  return raw.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim().slice(0, maxLen);
}

function clampMoney(raw: unknown, max = 5_000_000): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(max, Math.round(num));
}

export interface ValidatedOrderResult {
  valid: boolean;
  error?: string;
  order?: OrderRecord;
}

/**
 * Strictly validates and sanitizes an incoming customer order payload on the server.
 * Forces initial customer lifecycle fields (statusStep = 1, cancelled = false, safe paymentStatus).
 */
export function validateAndSanitizeIncomingOrder(raw: unknown): ValidatedOrderResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Order payload must be a JSON object.' };
  }

  const input = raw as Record<string, unknown>;
  const rawStoreKey = typeof input.storeKey === 'string' ? (input.storeKey as Department) : 'stationery';
  const storeKey: Department = VALID_DEPARTMENTS.has(rawStoreKey) ? rawStoreKey : 'stationery';

  const rawOrderId = cleanText(input.orderId, 64);
  const generatedSuffix = `${Date.now().toString(36).toUpperCase().slice(-5)}${Math.floor(10 + Math.random() * 89)}`;
  const orderId = ORDER_ID_REGEX.test(rawOrderId)
    ? rawOrderId
    : `TC-${storeKey.slice(0, 3).toUpperCase()}-${generatedSuffix}`;

  const rawCustomer =
    input.customer && typeof input.customer === 'object' && !Array.isArray(input.customer)
      ? (input.customer as Record<string, unknown>)
      : null;

  if (!rawCustomer) {
    return { valid: false, error: 'Customer delivery details are required.' };
  }

  const fullName = cleanText(rawCustomer.fullName, 100);
  const phone = cleanText(rawCustomer.phone, 24);
  const address = cleanText(rawCustomer.address, 280);
  const city = cleanText(rawCustomer.city, 80);
  const pinCode = cleanText(rawCustomer.pinCode, 12);

  if (fullName.length < 1 || phone.length < 6 || address.length < 3 || city.length < 2 || pinCode.length < 4) {
    return { valid: false, error: 'Please provide complete delivery name, phone, address, city, and PIN code.' };
  }

  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 50) {
    return { valid: false, error: 'Order must contain between 1 and 50 items.' };
  }

  const sanitizedItems: OrderRecord['items'] = [];
  let computedSubtotal = 0;

  for (const rawItem of input.items) {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
      return { valid: false, error: 'Order contains an invalid line item.' };
    }
    const item = rawItem as Record<string, unknown>;
    const name = cleanText(item.name, 140);
    const variant = cleanText(item.variant, 80, 'Standard');
    const quantity = Math.min(1000, Math.max(1, Math.round(Number(item.quantity) || 1)));
    const unitPrice = clampMoney(item.unitPrice, 500_000);
    const productId = cleanText(item.productId, 80) || undefined;
    const customSummary = cleanText(item.customSummary, 240) || undefined;

    if (!name || unitPrice <= 0) {
      return { valid: false, error: 'Each order item must have a valid name and price.' };
    }

    computedSubtotal += unitPrice * quantity;
    sanitizedItems.push({
      productId,
      name,
      variant,
      quantity,
      unitPrice,
      customSummary,
    });
  }

  const paymentMethod: 'upi' | 'cod' = input.paymentMethod === 'upi' ? 'upi' : 'cod';
  const paymentStatus: OrderPaymentStatus =
    paymentMethod === 'upi' ? 'pending_verification' : 'cod_due';

  const upiUtr = paymentMethod === 'upi' ? cleanText(input.upiUtr, 32) || undefined : undefined;
  const rawProof = typeof input.upiProofImage === 'string' ? input.upiProofImage.trim() : '';
  const upiProofImage =
    paymentMethod === 'upi' && SAFE_DATA_IMAGE_REGEX.test(rawProof) ? rawProof : undefined;

  const giftWrap = Boolean(input.giftWrap);
  const giftNote = cleanText(input.giftNote, 240) || undefined;

  const discount = Math.min(computedSubtotal, clampMoney(input.discount, 5_000_000));
  const shipping = clampMoney(input.shipping, 50_000);
  const wrapCost = giftWrap ? 99 : 0;
  const total = Math.max(0, computedSubtotal - discount + shipping + wrapCost);
  const taxableValue = Math.round(total / 1.12);
  const gstAmount = Math.max(0, total - taxableValue);

  const placedAt =
    cleanText(input.placedAt, 64) ||
    new Date().toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  const estimatedDelivery = cleanText(input.estimatedDelivery, 80) || '2–3 Business Days';

  const order: OrderRecord = {
    orderId,
    storeKey,
    placedAt,
    estimatedDelivery,
    statusStep: 1,
    statusLabel:
      paymentMethod === 'upi'
        ? 'Order Placed — Waiting for UPI Verification & Review'
        : 'Order Placed — Waiting for Shopkeeper Review',
    paymentMethod,
    paymentStatus,
    upiUtr,
    upiProofImage,
    cancelled: false,
    giftWrap,
    giftNote,
    subtotal: computedSubtotal,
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
      fullName,
      phone,
      address,
      city,
      pinCode,
    },
    items: sanitizedItems,
  };

  return { valid: true, order };
}

/**
 * Masks sensitive customer fields for public Order ID tracking so non-shopkeepers
 * looking up an Order ID see live status/ETA/items without leaking raw phone/address/UPI proofs.
 */
export function toPublicTrackingSnapshot(order: OrderRecord): OrderRecord {
  const digits = order.customer.phone.replace(/\D/g, '');
  const maskedPhone =
    digits.length >= 4 ? `••••••${digits.slice(-4)}` : '••••••';

  const nameParts = order.customer.fullName.trim().split(/\s+/);
  const safeName =
    nameParts.length > 1
      ? `${nameParts[0]} ${nameParts[nameParts.length - 1][0]}.`
      : nameParts[0] || 'Customer';

  return {
    ...order,
    upiProofImage: undefined,
    customer: {
      fullName: safeName,
      phone: maskedPhone,
      address: `${order.customer.city} (${order.customer.pinCode})`,
      city: order.customer.city,
      pinCode: order.customer.pinCode,
    },
  };
}

/**
 * Idempotently merges incoming orders (from SSE, REST, Firestore, or local cache)
 * without creating duplicate order cards, keeping newest server-authoritative updates.
 */
export function mergeOrdersIdempotently(
  existing: OrderRecord[],
  incoming: OrderRecord[],
  preferIncoming = true
): OrderRecord[] {
  const map = new Map<string, OrderRecord>();
  const orderIds: string[] = [];

  if (preferIncoming) {
    for (const ord of incoming) {
      if (!ord?.orderId) continue;
      if (!map.has(ord.orderId)) orderIds.push(ord.orderId);
      map.set(ord.orderId, ord);
    }
    for (const ord of existing) {
      if (!ord?.orderId) continue;
      if (!map.has(ord.orderId)) {
        orderIds.push(ord.orderId);
        map.set(ord.orderId, ord);
      }
    }
  } else {
    for (const ord of existing) {
      if (!ord?.orderId) continue;
      if (!map.has(ord.orderId)) orderIds.push(ord.orderId);
      map.set(ord.orderId, ord);
    }
    for (const ord of incoming) {
      if (!ord?.orderId) continue;
      if (!map.has(ord.orderId)) {
        orderIds.push(ord.orderId);
        map.set(ord.orderId, ord);
      }
    }
  }

  return orderIds.map((id) => map.get(id)!).filter(Boolean);
}

/**
 * Upserts a single order at the top (if new) or in place (if updated) idempotently.
 */
export function upsertOrderInList(
  existing: OrderRecord[],
  nextOrder: OrderRecord
): { orders: OrderRecord[]; isNew: boolean } {
  const idx = existing.findIndex((o) => o.orderId === nextOrder.orderId);
  if (idx === -1) {
    return { orders: [nextOrder, ...existing], isNew: true };
  }
  const cloned = [...existing];
  cloned[idx] = { ...cloned[idx], ...nextOrder };
  return { orders: cloned, isNew: false };
}
