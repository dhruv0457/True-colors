import type { Department, Product } from './catalog';

export const WISHLIST_DEPARTMENTS: readonly Department[] = [
  'stationery',
  'printing',
  'gifts',
] as const;

export function getStoreWishlistKey(store: Department): string {
  return `tc_wishlist_${store}_v1`;
}

export const WISHLIST_UPDATED_EVENT = 'tc:wishlist-updated';
const MAX_WISHLIST_ITEMS_PER_STORE = 200;

export type StoreWishlistMap = Record<Department, string[]>;

export interface ResolvedWishlistEntry {
  store: Department;
  product: Product;
}

export function createEmptyWishlistMap(): StoreWishlistMap {
  return {
    stationery: [],
    printing: [],
    gifts: [],
  };
}

/**
 * Normalizes a raw array of product IDs into a deduplicated, bounded string list.
 */
export function normalizeWishlistIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const trimmed = entry.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    cleaned.push(trimmed);
    if (cleaned.length >= MAX_WISHLIST_ITEMS_PER_STORE) break;
  }
  return cleaned;
}

export function buildStoreWishlistMap(
  rawMap: Partial<Record<Department, unknown>> | null | undefined
): StoreWishlistMap {
  return {
    stationery: normalizeWishlistIds(rawMap?.stationery),
    printing: normalizeWishlistIds(rawMap?.printing),
    gifts: normalizeWishlistIds(rawMap?.gifts),
  };
}

export function toggleIdInWishlist(
  ids: readonly string[],
  productId: string
): { nextIds: string[]; added: boolean } {
  const trimmed = productId.trim();
  if (!trimmed) {
    return { nextIds: normalizeWishlistIds(ids), added: false };
  }
  const current = normalizeWishlistIds(ids);
  if (current.includes(trimmed)) {
    return {
      nextIds: current.filter((id) => id !== trimmed),
      added: false,
    };
  }
  return {
    nextIds: [trimmed, ...current].slice(0, MAX_WISHLIST_ITEMS_PER_STORE),
    added: true,
  };
}

export function removeIdFromWishlist(ids: readonly string[], productId: string): string[] {
  const trimmed = productId.trim();
  return normalizeWishlistIds(ids).filter((id) => id !== trimmed);
}

export function getWishlistCountsByStore(map: StoreWishlistMap): {
  stationery: number;
  printing: number;
  gifts: number;
  total: number;
} {
  const stationery = map.stationery.length;
  const printing = map.printing.length;
  const gifts = map.gifts.length;
  return {
    stationery,
    printing,
    gifts,
    total: stationery + printing + gifts,
  };
}

/**
 * Resolves saved product IDs across Stationery, Print Studio, and Gifts into catalog products,
 * preserving saved recency order and optionally filtering to a single store.
 */
export function resolveWishlistEntries(
  map: StoreWishlistMap,
  catalog: readonly Product[],
  filterStore: 'all' | Department = 'all'
): ResolvedWishlistEntry[] {
  const catalogById = new Map<string, Product>();
  for (const product of catalog) {
    catalogById.set(product.id, product);
  }

  const storesToRead: readonly Department[] =
    filterStore === 'all' ? WISHLIST_DEPARTMENTS : [filterStore];

  const entries: ResolvedWishlistEntry[] = [];
  const emittedCompositeKeys = new Set<string>();

  for (const store of storesToRead) {
    const ids = map[store] ?? [];
    for (const id of ids) {
      const product = catalogById.get(id);
      if (!product) continue;
      const resolvedStore = product.department;
      const compositeKey = `${resolvedStore}:${product.id}`;
      if (emittedCompositeKeys.has(compositeKey)) continue;
      emittedCompositeKeys.add(compositeKey);
      entries.push({ store: resolvedStore, product });
    }
  }

  return entries;
}

export function isWishlistStorageKey(key: string | null): boolean {
  if (!key) return false;
  return WISHLIST_DEPARTMENTS.some((dept) => getStoreWishlistKey(dept) === key);
}

function dispatchWishlistUpdated(store: Department | 'all'): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent(WISHLIST_UPDATED_EVENT, { detail: { store } })
    );
  } catch {
    // Ignore in restricted environments
  }
}

export function readAllWishlists(): StoreWishlistMap {
  if (typeof window === 'undefined') return createEmptyWishlistMap();
  const rawMap: Partial<Record<Department, unknown>> = {};
  for (const dept of WISHLIST_DEPARTMENTS) {
    try {
      const raw = window.localStorage.getItem(getStoreWishlistKey(dept));
      rawMap[dept] = raw ? JSON.parse(raw) : [];
    } catch {
      rawMap[dept] = [];
    }
  }
  return buildStoreWishlistMap(rawMap);
}

export function writeStoreWishlistIds(store: Department, ids: readonly string[]): string[] {
  const cleaned = normalizeWishlistIds(ids);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(getStoreWishlistKey(store), JSON.stringify(cleaned));
      dispatchWishlistUpdated(store);
    } catch {
      // Ignore quota errors
    }
  }
  return cleaned;
}

export function toggleProductInStoreWishlist(
  store: Department,
  productId: string
): { map: StoreWishlistMap; added: boolean } {
  const current = readAllWishlists();
  const { nextIds, added } = toggleIdInWishlist(current[store], productId);
  writeStoreWishlistIds(store, nextIds);
  return {
    map: {
      ...current,
      [store]: nextIds,
    },
    added,
  };
}

export function removeProductFromStoreWishlist(
  store: Department,
  productId: string
): StoreWishlistMap {
  const current = readAllWishlists();
  const nextIds = removeIdFromWishlist(current[store], productId);
  writeStoreWishlistIds(store, nextIds);
  return {
    ...current,
    [store]: nextIds,
  };
}

export function clearStoreOrAllWishlists(target: 'all' | Department): StoreWishlistMap {
  const current = readAllWishlists();
  if (target === 'all') {
    for (const dept of WISHLIST_DEPARTMENTS) {
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(getStoreWishlistKey(dept), JSON.stringify([]));
        } catch {
          // Ignore
        }
      }
    }
    dispatchWishlistUpdated('all');
    return createEmptyWishlistMap();
  }

  writeStoreWishlistIds(target, []);
  return {
    ...current,
    [target]: [],
  };
}
