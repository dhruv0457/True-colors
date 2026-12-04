'use client';

import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import type { Department, OrderPaymentStatus, OrderRecord, StorefrontDesignConfig } from './catalog';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'developerdhruv0457@gmail.com';

export function isVerifiedShopkeeperFirebaseUser(user: User | null): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );
}

export async function signInWithGooglePopup(): Promise<User | null> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebaseUser(): Promise<void> {
  await signOut(auth);
}

function clampString(val: string | undefined, max: number, fallback = ''): string {
  const cleaned = (val ?? fallback).trim();
  return cleaned.slice(0, max);
}

function toFirestoreOrderPayload(order: OrderRecord, customerUid: string) {
  const payload: Record<string, unknown> = {
    orderId: clampString(order.orderId, 64),
    customerUid: clampString(customerUid, 128),
    storeKey: order.storeKey ?? 'stationery',
    placedAt: clampString(order.placedAt, 64, new Date().toISOString()),
    estimatedDelivery: clampString(order.estimatedDelivery, 80, '2–3 Business Days'),
    statusStep: Math.min(4, Math.max(1, Math.round(order.statusStep || 1))),
    statusLabel: clampString(order.statusLabel, 180, 'Order Placed'),
    paymentMethod: order.paymentMethod === 'upi' ? 'upi' : 'cod',
    paymentStatus: order.paymentStatus ?? (order.paymentMethod === 'upi' ? 'pending_verification' : 'cod_due'),
    cancelled: Boolean(order.cancelled),
    giftWrap: Boolean(order.giftWrap),
    subtotal: Math.max(0, Math.min(5_000_000, Number(order.subtotal) || 0)),
    discount: Math.max(0, Math.min(5_000_000, Number(order.discount) || 0)),
    shipping: Math.max(0, Math.min(50_000, Number(order.shipping) || 0)),
    total: Math.max(0, Math.min(5_000_000, Number(order.total) || 0)),
    customerName: clampString(order.customer.fullName, 100, 'Customer'),
    customerPhone: clampString(order.customer.phone, 24, '000000'),
    customerAddress: clampString(order.customer.address, 280, 'Gwalior'),
    customerCity: clampString(order.customer.city, 80, 'Gwalior'),
    customerPinCode: clampString(order.customer.pinCode, 12, '474011'),
    items: order.items.slice(0, 50).map((it) => ({
      productId: it.productId ? clampString(it.productId, 80) : '',
      name: clampString(it.name, 140, 'Item'),
      variant: clampString(it.variant, 80, 'Standard'),
      quantity: Math.max(1, Math.min(1000, Math.round(it.quantity || 1))),
      unitPrice: Math.max(0, Math.min(500_000, Math.round(it.unitPrice || 0))),
      customSummary: it.customSummary ? clampString(it.customSummary, 240) : '',
    })),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (order.deliveryPromiseNote) payload.deliveryPromiseNote = clampString(order.deliveryPromiseNote, 180);
  if (order.upiUtr) payload.upiUtr = clampString(order.upiUtr, 32);
  if (order.paymentVerifiedAt) payload.paymentVerifiedAt = clampString(order.paymentVerifiedAt, 64);
  if (order.paymentNote) payload.paymentNote = clampString(order.paymentNote, 180);
  if (order.confirmedAt) payload.confirmedAt = clampString(order.confirmedAt, 64);
  if (order.cancelledAt) payload.cancelledAt = clampString(order.cancelledAt, 64);
  if (order.cancellationReason) payload.cancellationReason = clampString(order.cancellationReason, 180);
  if (order.giftNote) payload.giftNote = clampString(order.giftNote, 240);
  if (typeof order.originalTotal === 'number' && Number.isFinite(order.originalTotal)) {
    payload.originalTotal = Math.max(0, Math.min(5_000_000, Math.round(order.originalTotal)));
  } else {
    payload.originalTotal = payload.total;
  }
  if (typeof order.shopkeeperDiscountAmount === 'number' && Number.isFinite(order.shopkeeperDiscountAmount)) {
    payload.shopkeeperDiscountAmount = Math.max(0, Math.min(5_000_000, Math.round(order.shopkeeperDiscountAmount)));
  }
  if (typeof order.shopkeeperDiscountPercent === 'number' && Number.isFinite(order.shopkeeperDiscountPercent)) {
    payload.shopkeeperDiscountPercent = Math.max(0, Math.min(100, Math.round(order.shopkeeperDiscountPercent * 10) / 10));
  }
  if (order.shopkeeperDiscountNote) {
    payload.shopkeeperDiscountNote = clampString(order.shopkeeperDiscountNote, 180);
  }
  if (order.priceAdjustedAt) {
    payload.priceAdjustedAt = clampString(order.priceAdjustedAt, 64);
  }

  return payload;
}

function fromFirestoreOrderDoc(data: DocumentData): OrderRecord | null {
  if (!data || typeof data.orderId !== 'string') return null;
  const rawItems = Array.isArray(data.items) ? data.items : [];
  return {
    orderId: data.orderId,
    storeKey: (['stationery', 'printing', 'gifts'].includes(data.storeKey)
      ? data.storeKey
      : 'stationery') as Department,
    placedAt: typeof data.placedAt === 'string' ? data.placedAt : '',
    estimatedDelivery: typeof data.estimatedDelivery === 'string' ? data.estimatedDelivery : '2–3 Business Days',
    deliveryPromiseNote: typeof data.deliveryPromiseNote === 'string' ? data.deliveryPromiseNote : undefined,
    statusStep: ([1, 2, 3, 4].includes(data.statusStep) ? data.statusStep : 1) as 1 | 2 | 3 | 4,
    statusLabel: typeof data.statusLabel === 'string' ? data.statusLabel : 'Order Placed',
    paymentMethod: data.paymentMethod === 'upi' ? 'upi' : 'cod',
    paymentStatus: (data.paymentStatus ?? 'cod_due') as OrderPaymentStatus,
    upiUtr: typeof data.upiUtr === 'string' ? data.upiUtr : undefined,
    paymentVerifiedAt: typeof data.paymentVerifiedAt === 'string' ? data.paymentVerifiedAt : undefined,
    paymentNote: typeof data.paymentNote === 'string' ? data.paymentNote : undefined,
    confirmedAt: typeof data.confirmedAt === 'string' ? data.confirmedAt : undefined,
    cancelled: Boolean(data.cancelled),
    cancelledAt: typeof data.cancelledAt === 'string' ? data.cancelledAt : undefined,
    cancellationReason: typeof data.cancellationReason === 'string' ? data.cancellationReason : undefined,
    giftWrap: Boolean(data.giftWrap),
    giftNote: typeof data.giftNote === 'string' ? data.giftNote : undefined,
    subtotal: Number(data.subtotal) || 0,
    discount: Number(data.discount) || 0,
    shipping: Number(data.shipping) || 0,
    total: Number(data.total) || 0,
    originalTotal: typeof data.originalTotal === 'number' ? data.originalTotal : undefined,
    shopkeeperDiscountAmount:
      typeof data.shopkeeperDiscountAmount === 'number' ? data.shopkeeperDiscountAmount : undefined,
    shopkeeperDiscountPercent:
      typeof data.shopkeeperDiscountPercent === 'number' ? data.shopkeeperDiscountPercent : undefined,
    shopkeeperDiscountNote:
      typeof data.shopkeeperDiscountNote === 'string' ? data.shopkeeperDiscountNote : undefined,
    priceAdjustedAt:
      typeof data.priceAdjustedAt === 'string' ? data.priceAdjustedAt : undefined,
    customer: {
      fullName: typeof data.customerName === 'string' ? data.customerName : 'Customer',
      phone: typeof data.customerPhone === 'string' ? data.customerPhone : '',
      address: typeof data.customerAddress === 'string' ? data.customerAddress : '',
      city: typeof data.customerCity === 'string' ? data.customerCity : 'Gwalior',
      pinCode: typeof data.customerPinCode === 'string' ? data.customerPinCode : '474011',
    },
    items: rawItems.map((it: Record<string, unknown>) => ({
      productId: typeof it.productId === 'string' && it.productId ? it.productId : undefined,
      name: typeof it.name === 'string' ? it.name : 'Item',
      variant: typeof it.variant === 'string' ? it.variant : 'Standard',
      quantity: Number(it.quantity) || 1,
      unitPrice: Number(it.unitPrice) || 0,
      customSummary: typeof it.customSummary === 'string' && it.customSummary ? it.customSummary : undefined,
    })),
  };
}

/**
 * Persists a newly placed order to Cloud Firestore when the caller is signed in with Google.
 */
export async function syncOrderCreateToFirestore(order: OrderRecord): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  const docPath = `orders/${order.orderId}`;
  try {
    const payload = toFirestoreOrderPayload(order, user.uid);
    await setDoc(doc(db, 'orders', order.orderId), payload);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

/**
 * Persists shopkeeper order updates (confirm, cancel, delivery ETA, payment verify) to Firestore.
 */
export async function syncOrderUpdateToFirestore(order: OrderRecord): Promise<boolean> {
  const user = auth.currentUser;
  if (!isVerifiedShopkeeperFirebaseUser(user)) return false;
  const docPath = `orders/${order.orderId}`;
  const patch: Record<string, unknown> = {
    statusStep: order.statusStep,
    statusLabel: clampString(order.statusLabel, 180, 'Updated'),
    estimatedDelivery: clampString(order.estimatedDelivery, 80, '2–3 Business Days'),
    paymentStatus: order.paymentStatus ?? 'cod_due',
    cancelled: Boolean(order.cancelled),
    updatedAt: serverTimestamp(),
  };
  if (order.deliveryPromiseNote !== undefined) {
    patch.deliveryPromiseNote = clampString(order.deliveryPromiseNote, 180);
  }
  if (order.paymentVerifiedAt !== undefined) {
    patch.paymentVerifiedAt = clampString(order.paymentVerifiedAt, 64);
  }
  if (order.paymentNote !== undefined) {
    patch.paymentNote = clampString(order.paymentNote, 180);
  }
  if (order.confirmedAt !== undefined) {
    patch.confirmedAt = clampString(order.confirmedAt, 64);
  }
  if (order.cancelledAt !== undefined) {
    patch.cancelledAt = clampString(order.cancelledAt, 64);
  }
  if (order.cancellationReason !== undefined) {
    patch.cancellationReason = clampString(order.cancellationReason, 180);
  }
  if (typeof order.total === 'number' && Number.isFinite(order.total)) {
    patch.total = Math.max(0, Math.min(5_000_000, Math.round(order.total)));
  }
  if (typeof order.originalTotal === 'number' && Number.isFinite(order.originalTotal)) {
    patch.originalTotal = Math.max(0, Math.min(5_000_000, Math.round(order.originalTotal)));
  }
  if (typeof order.shopkeeperDiscountAmount === 'number' && Number.isFinite(order.shopkeeperDiscountAmount)) {
    patch.shopkeeperDiscountAmount = Math.max(0, Math.min(5_000_000, Math.round(order.shopkeeperDiscountAmount)));
  }
  if (typeof order.shopkeeperDiscountPercent === 'number' && Number.isFinite(order.shopkeeperDiscountPercent)) {
    patch.shopkeeperDiscountPercent = Math.max(0, Math.min(100, Math.round(order.shopkeeperDiscountPercent * 10) / 10));
  }
  if (order.shopkeeperDiscountNote !== undefined) {
    patch.shopkeeperDiscountNote = clampString(order.shopkeeperDiscountNote, 180);
  }
  if (order.priceAdjustedAt !== undefined) {
    patch.priceAdjustedAt = clampString(order.priceAdjustedAt, 64);
  }

  try {
    await updateDoc(doc(db, 'orders', order.orderId), patch);
    return true;
  } catch {
    // If order originated from a guest browser before cloud mirror, create it as admin
    try {
      await setDoc(doc(db, 'orders', order.orderId), toFirestoreOrderPayload(order, user!.uid));
      return true;
    } catch (createErr) {
      handleFirestoreError(createErr, OperationType.WRITE, docPath);
    }
  }
}

/**
 * Real-time Cloud Firestore listener for verified shopkeeper admin across all cloud instances.
 */
export function subscribeShopkeeperOrdersFirestore(
  onOrders: (orders: OrderRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const user = auth.currentUser;
  if (!isVerifiedShopkeeperFirebaseUser(user)) {
    return () => {};
  }

  const ordersQuery = query(
    collection(db, 'orders'),
    orderBy('createdAt', 'desc'),
    limit(200)
  );

  return onSnapshot(
    ordersQuery,
    (snapshot) => {
      const list: OrderRecord[] = [];
      snapshot.forEach((docSnap) => {
        const parsed = fromFirestoreOrderDoc(docSnap.data());
        if (parsed) list.push(parsed);
      });
      onOrders(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

/**
 * Real-time Cloud Firestore listener for a signed-in customer's own orders.
 */
export function subscribeCustomerOrdersFirestore(
  uid: string,
  onOrders: (orders: OrderRecord[]) => void
): () => void {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return () => {};
  const q = query(
    collection(db, 'orders'),
    where('customerUid', '==', uid),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: OrderRecord[] = [];
      snapshot.forEach((docSnap) => {
        const parsed = fromFirestoreOrderDoc(docSnap.data());
        if (parsed) list.push(parsed);
      });
      onOrders(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      } catch {
        // Handled cleanly in caller
      }
    }
  );
}

/**
 * Syncs public storefront availability/shipping config to Firestore for 100k+ concurrent visitors.
 */
export async function syncStoreConfigToFirestore(design: StorefrontDesignConfig): Promise<void> {
  if (!isVerifiedShopkeeperFirebaseUser(auth.currentUser)) return;
  const docPath = 'publicStoreConfig/default';
  try {
    await setDoc(doc(db, 'publicStoreConfig', 'default'), {
      shopOpen: Boolean(design.shopOpen),
      pauseCheckoutWhenClosed: Boolean(design.pauseCheckoutWhenClosed),
      closedNotice: clampString(design.closedNotice, 240),
      freeShippingAbove: Math.max(0, Math.min(100_000, Number(design.freeShippingAbove) || 999)),
      defaultDeliveryLabel: clampString(design.deliveryDaysLabel, 120, '2–3 Business Days'),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}
