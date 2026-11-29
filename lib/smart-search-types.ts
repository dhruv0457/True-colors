import type { Department, Product } from './catalog';
import type {
  VoiceMerchFilter,
  VoicePriceBracket,
  VoiceSortMode,
  VoiceStoreContext,
} from './voice-commands';

export type SmartSearchActionType =
  | 'search'
  | 'navigate'
  | 'open-cart'
  | 'open-tracker'
  | 'open-orders'
  | 'open-login'
  | 'clear-filters'
  | 'add-to-cart'
  | 'open-product';

export interface SmartSearchCatalogItem {
  id: string;
  name: string;
  department: Department;
  subcategory: string;
  price: number;
  shortDescription: string;
  inStock: boolean;
  customizable: boolean;
  giftType?: 'ready' | 'custom';
  hasBulkSlabs?: boolean;
}

export interface SmartSearchRequest {
  query: string;
  currentStore: VoiceStoreContext;
  catalog: SmartSearchCatalogItem[];
}

export interface SmartSearchResponse {
  action: SmartSearchActionType;
  identifiedConcept: string;
  understandingNote: string;
  spokenReply: string;
  exactMatchAvailable: boolean;
  matchedProductIds: string[];
  suggestedKeyword: string;
  targetDepartment: 'all' | Department;
  priceBracket: VoicePriceBracket;
  merchFilter: VoiceMerchFilter;
  sortBy: VoiceSortMode;
  inStockOnly: boolean;
  customizableOnly: boolean;
  quantity: number;
}

const VALID_ACTIONS = new Set<SmartSearchActionType>([
  'search',
  'navigate',
  'open-cart',
  'open-tracker',
  'open-orders',
  'open-login',
  'clear-filters',
  'add-to-cart',
  'open-product',
]);

const VALID_DEPARTMENTS = new Set<'all' | Department>([
  'all',
  'stationery',
  'printing',
  'gifts',
]);

const VALID_PRICE_BRACKETS = new Set<VoicePriceBracket>([
  'all',
  'under-500',
  '500-1500',
  '1500-3000',
  'above-3000',
]);

const VALID_MERCH_FILTERS = new Set<VoiceMerchFilter>([
  'all',
  'best-seller',
  'recommended',
  'new-arrival',
  'bulk',
  'gifts-ready',
  'gifts-custom',
]);

const VALID_SORT_MODES = new Set<VoiceSortMode>([
  'featured',
  'price-asc',
  'price-desc',
  'rating',
]);

export function serializeCatalogForSmartSearch(
  products: Product[]
): SmartSearchCatalogItem[] {
  return products.slice(0, 60).map((p) => ({
    id: p.id,
    name: p.name.slice(0, 120),
    department: p.department,
    subcategory: p.subcategory.slice(0, 80),
    price: p.price,
    shortDescription: p.shortDescription.slice(0, 180),
    inStock: p.inStock && p.stockCount > 0,
    customizable: p.customizable,
    giftType: p.giftType,
    hasBulkSlabs: (p.bulkSlabs?.length ?? 0) > 0,
  }));
}

export function sanitizeSmartSearchResponse(
  raw: Record<string, unknown>,
  validProductIds: Set<string>,
  fallbackQuery: string
): SmartSearchResponse {
  const action =
    typeof raw.action === 'string' && VALID_ACTIONS.has(raw.action as SmartSearchActionType)
      ? (raw.action as SmartSearchActionType)
      : 'search';

  const targetDepartment =
    typeof raw.targetDepartment === 'string' &&
    VALID_DEPARTMENTS.has(raw.targetDepartment as 'all' | Department)
      ? (raw.targetDepartment as 'all' | Department)
      : 'all';

  const priceBracket =
    typeof raw.priceBracket === 'string' &&
    VALID_PRICE_BRACKETS.has(raw.priceBracket as VoicePriceBracket)
      ? (raw.priceBracket as VoicePriceBracket)
      : 'all';

  const merchFilter =
    typeof raw.merchFilter === 'string' &&
    VALID_MERCH_FILTERS.has(raw.merchFilter as VoiceMerchFilter)
      ? (raw.merchFilter as VoiceMerchFilter)
      : 'all';

  const sortBy =
    typeof raw.sortBy === 'string' && VALID_SORT_MODES.has(raw.sortBy as VoiceSortMode)
      ? (raw.sortBy as VoiceSortMode)
      : 'featured';

  const rawIds = Array.isArray(raw.matchedProductIds) ? raw.matchedProductIds : [];
  const matchedProductIds: string[] = [];
  const seen = new Set<string>();
  for (const id of rawIds) {
    if (typeof id === 'string' && validProductIds.has(id) && !seen.has(id)) {
      seen.add(id);
      matchedProductIds.push(id);
    }
  }

  const identifiedConcept =
    typeof raw.identifiedConcept === 'string' && raw.identifiedConcept.trim()
      ? raw.identifiedConcept.trim().slice(0, 90)
      : fallbackQuery.slice(0, 90);

  const understandingNote =
    typeof raw.understandingNote === 'string' && raw.understandingNote.trim()
      ? raw.understandingNote.trim().slice(0, 240)
      : `Showing results for ${identifiedConcept}.`;

  const spokenReply =
    typeof raw.spokenReply === 'string' && raw.spokenReply.trim()
      ? raw.spokenReply.trim().slice(0, 240)
      : understandingNote;

  const suggestedKeyword =
    typeof raw.suggestedKeyword === 'string' ? raw.suggestedKeyword.trim().slice(0, 80) : '';

  const exactMatchAvailable =
    typeof raw.exactMatchAvailable === 'boolean'
      ? raw.exactMatchAvailable
      : matchedProductIds.length > 0;

  const quantity =
    typeof raw.quantity === 'number' && Number.isFinite(raw.quantity)
      ? Math.max(1, Math.min(20, Math.round(raw.quantity)))
      : 1;

  return {
    action,
    identifiedConcept,
    understandingNote,
    spokenReply,
    exactMatchAvailable,
    matchedProductIds,
    suggestedKeyword,
    targetDepartment,
    priceBracket,
    merchFilter,
    sortBy,
    inStockOnly: Boolean(raw.inStockOnly),
    customizableOnly: Boolean(raw.customizableOnly),
    quantity,
  };
}

export function resolveSmartMatchedProducts(
  matchedIds: string[],
  products: Product[]
): Product[] {
  if (matchedIds.length === 0) return [];
  const byId = new Map<string, Product>();
  for (const p of products) {
    byId.set(p.id, p);
  }
  const ordered: Product[] = [];
  for (const id of matchedIds) {
    const prod = byId.get(id);
    if (prod) ordered.push(prod);
  }
  return ordered;
}

export function isSimpleDirectActionQuery(query: string): boolean {
  const clean = query.trim().toLowerCase();
  if (!clean) return false;
  return (
    /^(?:open|go\s*to|visit|take\s*me\s*to|enter)\s+(?:the\s+)?(?:stationery|print(?:\s*studio|\s*store)?|gifts?(?:\s*store)?|home(?:\s*page)?)\s*(?:store)?$/.test(
      clean
    ) ||
    /^(?:open\s+)?(?:my\s+)?(?:cart|checkout|track(?:\s*my)?\s*order|my\s*orders|sign\s*in|clear\s+(?:all\s+)?filters?|reset\s+filters?)$/.test(
      clean
    )
  );
}
