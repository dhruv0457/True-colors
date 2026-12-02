import test from 'node:test';
import assert from 'node:assert/strict';
import type { Product } from './catalog';
import {
  buildStoreWishlistMap,
  getStoreWishlistKey,
  getWishlistCountsByStore,
  isWishlistStorageKey,
  normalizeWishlistIds,
  removeIdFromWishlist,
  resolveWishlistEntries,
  toggleIdInWishlist,
} from './wishlist';

function makeProduct(overrides: Partial<Product> & Pick<Product, 'id' | 'department' | 'name'>): Product {
  return {
    subtitle: 'Test subtitle',
    category: 'Test Category',
    price: 499,
    mrp: 699,
    rating: 4.8,
    reviewsCount: 12,
    stockCount: 25,
    inStock: true,
    leadTime: 'Same-day dispatch',
    image: '/placeholder.jpg',
    description: 'Test product description',
    highlights: ['Highlight 1'],
    specs: { Material: 'Premium' },
    reviews: [],
    ...overrides,
  };
}

const SAMPLE_CATALOG: Product[] = [
  makeProduct({
    id: 'archival-linen-notebook-set',
    department: 'stationery',
    name: 'Archival Linen Notebook Set',
  }),
  makeProduct({
    id: 'custom-heavyweight-cotton-tee',
    department: 'printing',
    name: 'Custom Heavyweight Cotton Tee',
    isCustomizable: true,
  }),
  makeProduct({
    id: 'signature-desk-gift-hamper',
    department: 'gifts',
    name: 'Signature Desk Gift Hamper',
  }),
];

test('normalizeWishlistIds deduplicates, trims, and ignores invalid entries', () => {
  const cleaned = normalizeWishlistIds([
    ' archival-linen-notebook-set ',
    '',
    42,
    null,
    'archival-linen-notebook-set',
    'custom-heavyweight-cotton-tee',
  ]);
  assert.deepEqual(cleaned, [
    'archival-linen-notebook-set',
    'custom-heavyweight-cotton-tee',
  ]);
});

test('toggleIdInWishlist adds new item to front and removes existing item', () => {
  const first = toggleIdInWishlist(['item-1'], 'item-2');
  assert.equal(first.added, true);
  assert.deepEqual(first.nextIds, ['item-2', 'item-1']);

  const second = toggleIdInWishlist(first.nextIds, 'item-2');
  assert.equal(second.added, false);
  assert.deepEqual(second.nextIds, ['item-1']);
});

test('removeIdFromWishlist deletes matching product ID only', () => {
  assert.deepEqual(removeIdFromWishlist(['a', 'b', 'c'], 'b'), ['a', 'c']);
});

test('getStoreWishlistKey and isWishlistStorageKey identify all 3 store keys', () => {
  assert.equal(getStoreWishlistKey('stationery'), 'tc_wishlist_stationery_v1');
  assert.equal(getStoreWishlistKey('printing'), 'tc_wishlist_printing_v1');
  assert.equal(getStoreWishlistKey('gifts'), 'tc_wishlist_gifts_v1');
  assert.equal(isWishlistStorageKey('tc_wishlist_stationery_v1'), true);
  assert.equal(isWishlistStorageKey('tc_wishlist_printing_v1'), true);
  assert.equal(isWishlistStorageKey('tc_wishlist_gifts_v1'), true);
  assert.equal(isWishlistStorageKey('tc_cart_gifts_v1'), false);
  assert.equal(isWishlistStorageKey(null), false);
});

test('resolveWishlistEntries resolves saved items across Stationery, Print Studio, and Gifts', () => {
  const [stationeryItem, printItem, giftsItem] = SAMPLE_CATALOG;

  const map = buildStoreWishlistMap({
    stationery: [stationeryItem.id, 'missing-id'],
    printing: [printItem.id],
    gifts: [giftsItem.id],
  });

  const counts = getWishlistCountsByStore(map);
  assert.deepEqual(counts, {
    stationery: 2,
    printing: 1,
    gifts: 1,
    total: 4,
  });

  const allEntries = resolveWishlistEntries(map, SAMPLE_CATALOG, 'all');
  assert.equal(allEntries.length, 3);
  assert.deepEqual(
    allEntries.map((e) => e.store),
    ['stationery', 'printing', 'gifts']
  );

  const onlyPrint = resolveWishlistEntries(map, SAMPLE_CATALOG, 'printing');
  assert.equal(onlyPrint.length, 1);
  assert.equal(onlyPrint[0].product.id, printItem.id);
});
