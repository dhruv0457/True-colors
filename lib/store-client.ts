import {
  DEFAULT_DESIGN_CONFIG,
  DEFAULT_LEGAL_CONFIG,
  DEFAULT_PROMO_CONFIG,
  PRODUCTS,
  deserializeProducts,
  isProductAvailable,
  serializeProducts,
  type CartItem,
  type CustomizationConfig,
  type Department,
  type OrderPaymentStatus,
  type OrderRecord,
  type Product,
  type PromoConfig,
  type SerializedProduct,
  type StoreLegalConfig,
  type StorefrontDesignConfig,
} from './catalog';
import type { OrderNotification } from '@/components/OrderAlertToast';
import {
  decryptSensitiveJson,
  encryptSensitiveJson,
  isEncryptedEnvelope,
} from './pii-crypto';

export interface UnifiedCustomerProfile {
  isSignedIn: boolean;
  fullName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pinCode: string;
}

export const DEFAULT_CUSTOMER_PROFILE: UnifiedCustomerProfile = {
  isSignedIn: false,
  fullName: '',
  email: '',
  phone: '',
  address: '',
  city: 'Gwalior',
  state: 'Madhya Pradesh',
  pinCode: '474011',
};

export const SHARED_STORAGE_KEYS = {
  catalog: 'vp_store_catalog_v1',
  legal: 'vp_store_legal_v1',
  promo: 'tc_promo_config_v1',
  design: 'tc_storefront_design_v1',
  profile: 'tc_customer_profile_v1',
  legacyProfile: 'vp_store_profile_v1',
  notifications: 'vp_store_notifications_v1',
  browserAlerts: 'vp_store_browser_alerts_v1',
  recentSearches: 'tc_recent_searches_v1',
};

// In-memory decrypted mirror so synchronous UI reads stay instant while localStorage holds AES-256-GCM ciphertext
let decryptedProfileCache: UnifiedCustomerProfile | null = null;
const decryptedOrdersCache: Partial<Record<Department, OrderRecord[]>> = {};

export function getStoreCartKey(store: Department): string {
  return `tc_cart_${store}_v1`;
}

export function getStoreOrdersKey(store: Department): string {
  return `tc_orders_${store}_v1`;
}

export function getStoreWishlistKey(store: Department): string {
  return `tc_wishlist_${store}_v1`;
}

export function readStoredCatalog(): Product[] {
  if (typeof window === 'undefined') return PRODUCTS;
  try {
    const raw = window.localStorage.getItem(SHARED_STORAGE_KEYS.catalog);
    if (!raw) return PRODUCTS;
    const parsed = JSON.parse(raw) as SerializedProduct[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return deserializeProducts(parsed);
    }
  } catch {
    // Ignore read errors
  }
  return PRODUCTS;
}

export function saveStoredCatalog(products: Product[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      SHARED_STORAGE_KEYS.catalog,
      JSON.stringify(serializeProducts(products))
    );
  } catch {
    // Ignore quota errors
  }
}

export function readStoredLegal(): StoreLegalConfig {
  if (typeof window === 'undefined') return DEFAULT_LEGAL_CONFIG;
  try {
    const raw = window.localStorage.getItem(SHARED_STORAGE_KEYS.legal);
    if (raw) return { ...DEFAULT_LEGAL_CONFIG, ...JSON.parse(raw) };
  } catch {
    // Ignore
  }
  return DEFAULT_LEGAL_CONFIG;
}

export function readStoredPromo(): PromoConfig {
  if (typeof window === 'undefined') return DEFAULT_PROMO_CONFIG;
  try {
    const raw = window.localStorage.getItem(SHARED_STORAGE_KEYS.promo);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PromoConfig>;
      return {
        tickerItems:
          Array.isArray(parsed.tickerItems) && parsed.tickerItems.length > 0
            ? parsed.tickerItems
            : DEFAULT_PROMO_CONFIG.tickerItems,
        banners:
          Array.isArray(parsed.banners) && parsed.banners.length > 0
            ? parsed.banners
            : DEFAULT_PROMO_CONFIG.banners,
        storeHoardings: Array.isArray(parsed.storeHoardings)
          ? parsed.storeHoardings
          : DEFAULT_PROMO_CONFIG.storeHoardings,
      };
    }
  } catch {
    // Ignore
  }
  return DEFAULT_PROMO_CONFIG;
}

export function saveStoredPromo(promo: PromoConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SHARED_STORAGE_KEYS.promo, JSON.stringify(promo));
  } catch {
    // Ignore
  }
}

export function readStoredDesign(): StorefrontDesignConfig {
  if (typeof window === 'undefined') return DEFAULT_DESIGN_CONFIG;
  try {
    const raw = window.localStorage.getItem(SHARED_STORAGE_KEYS.design);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StorefrontDesignConfig>;
      return {
        ...DEFAULT_DESIGN_CONFIG,
        ...parsed,
        upi: {
          ...DEFAULT_DESIGN_CONFIG.upi,
          ...(parsed.upi ?? {}),
        },
      };
    }
  } catch {
    // Ignore
  }
  return DEFAULT_DESIGN_CONFIG;
}

export function saveStoredDesign(design: StorefrontDesignConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SHARED_STORAGE_KEYS.design, JSON.stringify(design));
  } catch {
    // Ignore
  }
}

export function readCustomerProfile(): UnifiedCustomerProfile {
  if (typeof window === 'undefined') return DEFAULT_CUSTOMER_PROFILE;
  if (decryptedProfileCache) return decryptedProfileCache;
  try {
    const raw =
      window.localStorage.getItem(SHARED_STORAGE_KEYS.profile) ||
      window.localStorage.getItem(SHARED_STORAGE_KEYS.legacyProfile);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (isEncryptedEnvelope(parsed)) {
        return DEFAULT_CUSTOMER_PROFILE;
      }
      const plain = parsed as Partial<UnifiedCustomerProfile>;
      const normalized: UnifiedCustomerProfile = {
        ...DEFAULT_CUSTOMER_PROFILE,
        ...plain,
        isSignedIn: Boolean(plain.isSignedIn || plain.fullName?.trim()),
      };
      decryptedProfileCache = normalized;
      return normalized;
    }
  } catch {
    // Ignore
  }
  return DEFAULT_CUSTOMER_PROFILE;
}

export async function readCustomerProfileAsync(): Promise<UnifiedCustomerProfile> {
  if (typeof window === 'undefined') return DEFAULT_CUSTOMER_PROFILE;
  try {
    const raw =
      window.localStorage.getItem(SHARED_STORAGE_KEYS.profile) ||
      window.localStorage.getItem(SHARED_STORAGE_KEYS.legacyProfile);
    if (!raw) {
      decryptedProfileCache = DEFAULT_CUSTOMER_PROFILE;
      return DEFAULT_CUSTOMER_PROFILE;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (isEncryptedEnvelope(parsed)) {
      const decrypted = await decryptSensitiveJson<Partial<UnifiedCustomerProfile>>(parsed);
      if (decrypted) {
        const normalized: UnifiedCustomerProfile = {
          ...DEFAULT_CUSTOMER_PROFILE,
          ...decrypted,
          isSignedIn: Boolean(decrypted.isSignedIn || decrypted.fullName?.trim()),
        };
        decryptedProfileCache = normalized;
        return normalized;
      }
      return DEFAULT_CUSTOMER_PROFILE;
    }

    // Auto-migrate legacy plaintext profile into AES-256-GCM ciphertext
    const plain = parsed as Partial<UnifiedCustomerProfile>;
    const normalized: UnifiedCustomerProfile = {
      ...DEFAULT_CUSTOMER_PROFILE,
      ...plain,
      isSignedIn: Boolean(plain.isSignedIn || plain.fullName?.trim()),
    };
    decryptedProfileCache = normalized;
    saveCustomerProfile(normalized);
    return normalized;
  } catch {
    return DEFAULT_CUSTOMER_PROFILE;
  }
}

export function saveCustomerProfile(profile: UnifiedCustomerProfile): void {
  if (typeof window === 'undefined') return;
  decryptedProfileCache = profile;
  void encryptSensitiveJson(profile).then((envelope) => {
    try {
      if (envelope) {
        window.localStorage.setItem(SHARED_STORAGE_KEYS.profile, JSON.stringify(envelope));
      } else {
        window.localStorage.setItem(SHARED_STORAGE_KEYS.profile, JSON.stringify(profile));
      }
      window.localStorage.removeItem(SHARED_STORAGE_KEYS.legacyProfile);
    } catch {
      // Ignore quota errors
    }
  });
}

export function readStoreCart(store: Department, catalog: Product[]): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getStoreCartKey(store));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as {
      cartItemId: string;
      productId: string;
      variant: string;
      quantity: number;
      customization?: CustomizationConfig;
    }[];
    const restored: CartItem[] = [];
    for (const entry of parsed) {
      const prod = catalog.find((p) => p.id === entry.productId && p.department === store);
      if (prod && isProductAvailable(prod)) {
        restored.push({
          cartItemId: entry.cartItemId,
          product: prod,
          variant: entry.variant,
          quantity: Math.min(entry.quantity, prod.stockCount),
          customization: entry.customization,
        });
      }
    }
    return restored;
  } catch {
    return [];
  }
}

export function saveStoreCart(store: Department, cart: CartItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    const serializable = cart.map((item) => ({
      cartItemId: item.cartItemId,
      productId: item.product.id,
      variant: item.variant,
      quantity: item.quantity,
      customization: item.customization
        ? { ...item.customization, uploadedArtwork: null }
        : undefined,
    }));
    window.localStorage.setItem(getStoreCartKey(store), JSON.stringify(serializable));
  } catch {
    // Ignore
  }
}

export function readStoreOrders(store: Department): OrderRecord[] {
  if (typeof window === 'undefined') return [];
  const cached = decryptedOrdersCache[store];
  if (cached) return cached;
  try {
    const raw = window.localStorage.getItem(getStoreOrdersKey(store));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (isEncryptedEnvelope(parsed)) {
      return [];
    }
    if (Array.isArray(parsed)) {
      decryptedOrdersCache[store] = parsed as OrderRecord[];
      return parsed as OrderRecord[];
    }
    return [];
  } catch {
    return [];
  }
}

export async function readStoreOrdersAsync(store: Department): Promise<OrderRecord[]> {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getStoreOrdersKey(store));
    if (!raw) {
      decryptedOrdersCache[store] = [];
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    if (isEncryptedEnvelope(parsed)) {
      const decrypted = await decryptSensitiveJson<OrderRecord[]>(parsed);
      const list = Array.isArray(decrypted) ? decrypted : [];
      decryptedOrdersCache[store] = list;
      return list;
    }
    if (Array.isArray(parsed)) {
      const list = parsed as OrderRecord[];
      decryptedOrdersCache[store] = list;
      // Auto-migrate plaintext orders into AES-256-GCM ciphertext
      saveStoreOrders(store, list);
      return list;
    }
    return [];
  } catch {
    return [];
  }
}

export async function saveStoreOrdersAsync(
  store: Department,
  orders: OrderRecord[]
): Promise<void> {
  if (typeof window === 'undefined') return;
  decryptedOrdersCache[store] = orders;
  try {
    const envelope = await encryptSensitiveJson(orders);
    if (envelope) {
      window.localStorage.setItem(getStoreOrdersKey(store), JSON.stringify(envelope));
    } else {
      window.localStorage.setItem(getStoreOrdersKey(store), JSON.stringify(orders));
    }
  } catch {
    // Ignore quota errors
  }
}

export function saveStoreOrders(store: Department, orders: OrderRecord[]): void {
  void saveStoreOrdersAsync(store, orders);
}

export async function readAllStoresOrdersAsync(): Promise<OrderRecord[]> {
  if (typeof window === 'undefined') return [];
  const stores: Department[] = ['stationery', 'printing', 'gifts'];
  const lists = await Promise.all(stores.map((s) => readStoreOrdersAsync(s)));
  const combined: OrderRecord[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < stores.length; i += 1) {
    const store = stores[i];
    for (const ord of lists[i]) {
      if (!seen.has(ord.orderId)) {
        seen.add(ord.orderId);
        combined.push({ ...ord, storeKey: ord.storeKey ?? store });
      }
    }
  }

  // Include any legacy orders created before per-store partitioning
  try {
    const legacyRaw = window.localStorage.getItem('vp_store_orders_v1');
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as OrderRecord[];
      if (Array.isArray(legacy)) {
        for (const ord of legacy) {
          if (ord?.orderId && !seen.has(ord.orderId)) {
            seen.add(ord.orderId);
            combined.push({ ...ord, storeKey: ord.storeKey ?? 'stationery' });
          }
        }
      }
    }
  } catch {
    // Ignore
  }

  return combined;
}

/**
 * Safely mutates an order across encrypted per-store buckets and returns the updated order.
 */
export async function updateOrderRecordAcrossStoresAsync(
  orderId: string,
  storeKey: Department | undefined,
  updater: (order: OrderRecord) => OrderRecord
): Promise<OrderRecord | null> {
  if (typeof window === 'undefined') return null;
  const targets: Department[] = storeKey
    ? [storeKey]
    : ['stationery', 'printing', 'gifts'];

  let updatedOrder: OrderRecord | null = null;
  for (const store of targets) {
    const list = await readStoreOrdersAsync(store);
    if (list.some((o) => o.orderId === orderId)) {
      const next = list.map((o) => {
        if (o.orderId !== orderId) return o;
        updatedOrder = updater(o);
        return updatedOrder;
      });
      await saveStoreOrdersAsync(store, next);
    }
  }

  // Keep legacy bucket synced if order lived there
  try {
    const legacyRaw = window.localStorage.getItem('vp_store_orders_v1');
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as OrderRecord[];
      if (Array.isArray(legacy) && legacy.some((o) => o.orderId === orderId)) {
        const next = legacy.map((o) => {
          if (o.orderId !== orderId) return o;
          updatedOrder = updater(o);
          return updatedOrder;
        });
        window.localStorage.setItem('vp_store_orders_v1', JSON.stringify(next));
      }
    }
  } catch {
    // Ignore
  }

  return updatedOrder;
}

export function updateOrderPaymentStatusAcrossStores(
  orderId: string,
  storeKey: Department | undefined,
  paymentStatus: OrderPaymentStatus,
  options?: { nextStep?: 1 | 2 | 3 | 4; nextStatusLabel?: string; note?: string }
): void {
  if (typeof window === 'undefined') return;
  const verifiedAt =
    paymentStatus === 'verified'
      ? new Date().toLocaleString('en-IN', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })
      : undefined;

  void updateOrderRecordAcrossStoresAsync(orderId, storeKey, (o) => ({
    ...o,
    paymentStatus,
    paymentVerifiedAt: verifiedAt ?? o.paymentVerifiedAt,
    paymentNote: options?.note ?? o.paymentNote,
    statusStep: options?.nextStep ?? o.statusStep,
    statusLabel: options?.nextStatusLabel ?? o.statusLabel,
  }));
}

/**
 * Reads orders across all three independent stores (used exclusively by the private Shopkeeper Portal).
 */
export function readAllStoresOrders(): OrderRecord[] {
  if (typeof window === 'undefined') return [];
  const stores: Department[] = ['stationery', 'printing', 'gifts'];
  const combined: OrderRecord[] = [];
  const seen = new Set<string>();

  for (const store of stores) {
    const list = readStoreOrders(store);
    for (const ord of list) {
      if (!seen.has(ord.orderId)) {
        seen.add(ord.orderId);
        combined.push({ ...ord, storeKey: ord.storeKey ?? store });
      }
    }
  }

  // Also read any legacy orders created before per-store partitioning
  try {
    const legacyRaw = window.localStorage.getItem('vp_store_orders_v1');
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as OrderRecord[];
      if (Array.isArray(legacy)) {
        for (const ord of legacy) {
          if (!seen.has(ord.orderId)) {
            seen.add(ord.orderId);
            combined.push({ ...ord, storeKey: ord.storeKey ?? 'stationery' });
          }
        }
      }
    }
  } catch {
    // Ignore
  }

  return combined;
}

/**
 * Updates an order status inside its owning isolated store bucket so cross-tab listeners fire cleanly.
 */
export function updateOrderStatusAcrossStores(
  orderId: string,
  storeKey: Department | undefined,
  step: 1 | 2 | 3 | 4,
  statusLabel: string
): void {
  if (typeof window === 'undefined') return;
  const targets: Department[] = storeKey
    ? [storeKey]
    : ['stationery', 'printing', 'gifts'];

  for (const store of targets) {
    const list = readStoreOrders(store);
    if (list.some((o) => o.orderId === orderId)) {
      const next = list.map((o) =>
        o.orderId === orderId ? { ...o, statusStep: step, statusLabel } : o
      );
      saveStoreOrders(store, next);
    }
  }

  // Also keep legacy bucket synced if order lived there
  try {
    const legacyRaw = window.localStorage.getItem('vp_store_orders_v1');
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as OrderRecord[];
      if (Array.isArray(legacy) && legacy.some((o) => o.orderId === orderId)) {
        const next = legacy.map((o) =>
          o.orderId === orderId ? { ...o, statusStep: step, statusLabel } : o
        );
        window.localStorage.setItem('vp_store_orders_v1', JSON.stringify(next));
      }
    }
  } catch {
    // Ignore
  }
}

export function readStoreWishlist(store: Department): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getStoreWishlistKey(store));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

export function saveStoreWishlist(store: Department, ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getStoreWishlistKey(store), JSON.stringify(ids));
  } catch {
    // Ignore
  }
}

export function readStoredNotifications(): OrderNotification[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SHARED_STORAGE_KEYS.notifications);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OrderNotification[]) : [];
  } catch {
    return [];
  }
}

export function saveStoredNotifications(notes: OrderNotification[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SHARED_STORAGE_KEYS.notifications, JSON.stringify(notes));
  } catch {
    // Ignore
  }
}

/**
 * Compares freshly read orders against a previous orderId -> statusStep snapshot.
 * If any order's statusStep changed and no matching notification already sits at the head
 * for that order + step, synthesizes and persists an unread OrderNotification automatically.
 */
export function syncOrderStatusChangeNotifications(
  orders: OrderRecord[],
  prevStatusMap: Record<string, 1 | 2 | 3 | 4>
): {
  notifications: OrderNotification[];
  nextStatusMap: Record<string, 1 | 2 | 3 | 4>;
  newlyCreated: OrderNotification[];
} {
  const nextStatusMap: Record<string, 1 | 2 | 3 | 4> = {};
  for (const ord of orders) {
    nextStatusMap[ord.orderId] = ord.statusStep;
  }

  const existing = readStoredNotifications();
  const newlyCreated: OrderNotification[] = [];
  const nowTime = new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });

  for (const ord of orders) {
    const prevStep = prevStatusMap[ord.orderId];
    if (prevStep !== undefined && prevStep !== ord.statusStep) {
      const latestForOrder = existing.find((n) => n.orderId === ord.orderId);
      const alreadyRecorded =
        latestForOrder && latestForOrder.statusStep === ord.statusStep;
      if (!alreadyRecorded) {
        newlyCreated.push({
          id: `notif-auto-${ord.orderId}-${ord.statusStep}-${Date.now()}`,
          orderId: ord.orderId,
          customerName: ord.customer.fullName,
          previousStatusStep: prevStep,
          statusStep: ord.statusStep,
          statusLabel: ord.statusLabel,
          storeKey: ord.storeKey,
          updatedAt: nowTime,
          read: false,
        });
      }
    }
  }

  if (newlyCreated.length > 0) {
    const merged = [...newlyCreated, ...existing].slice(0, 40);
    saveStoredNotifications(merged);
    return { notifications: merged, nextStatusMap, newlyCreated };
  }

  return { notifications: existing, nextStatusMap, newlyCreated };
}

export function readRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SHARED_STORAGE_KEYS.recentSearches);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, 6);
  } catch {
    return [];
  }
}

export function saveRecentSearches(terms: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      SHARED_STORAGE_KEYS.recentSearches,
      JSON.stringify(terms.slice(0, 6))
    );
  } catch {
    // Ignore
  }
}

export function addRecentSearch(term: string, current?: string[]): string[] {
  const clean = term.trim();
  const base = current ?? readRecentSearches();
  if (clean.length < 2) return base;
  const deduped = [
    clean,
    ...base.filter((item) => item.toLowerCase() !== clean.toLowerCase()),
  ].slice(0, 6);
  saveRecentSearches(deduped);
  return deduped;
}

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB

/**
 * Validates and compresses a user-selected image into a lightweight JPEG/WebP data URL
 * so photo reviews and shopkeeper uploads render instantly without bloating browser storage.
 */
export function compressImageFile(
  file: File,
  maxDimension = 840,
  quality = 0.78
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      reject(new Error('Please upload a JPG, PNG, or WebP image.'));
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      reject(new Error('Image size must be under 5 MB.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        reject(new Error('Invalid image content.'));
        return;
      }
      const img = new window.Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        try {
          const compressed = canvas.toDataURL('image/jpeg', quality);
          resolve(compressed);
        } catch {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
