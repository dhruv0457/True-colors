import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeSmartSearchResponse,
  resolveSmartMatchedProducts,
  isSimpleDirectActionQuery,
} from './smart-search-types';
import type { Product } from './catalog';

const MOCK_PRODUCTS: Product[] = [
  {
    id: 'bulk-a4-copier-exam-paper',
    sku: 'TC-STN-005',
    name: 'True Colors Bright White A4 75gsm Copier & Exam Paper (Ream / Bulk)',
    department: 'stationery',
    departmentLabel: 'Stationery',
    subcategory: 'Bulk Copier & Exam Paper',
    price: 295,
    rating: 4.9,
    reviewCount: 412,
    image: '',
    shortDescription: '500-sheet A4 bright white copier paper ream',
    description: 'High brightness copier sheets.',
    variants: { label: 'Pack', options: ['1 Ream (500 Sheets)'] },
    customizable: false,
    dispatchTime: '24 hrs',
    inStock: true,
    stockCount: 200,
    specs: [],
    reviews: [],
  },
  {
    id: 'slate-oak-desk-organizer',
    sku: 'TC-STN-003',
    name: 'Slate & Oak Modular Desk Organizer',
    department: 'stationery',
    departmentLabel: 'Stationery',
    subcategory: 'Desk Organization',
    price: 1890,
    rating: 4.8,
    reviewCount: 95,
    image: '',
    shortDescription: 'Powder-coated tray with solid white oak caddy and brass ruler',
    description: 'Modular desk tray.',
    variants: { label: 'Finish', options: ['Slate'] },
    customizable: false,
    dispatchTime: '24 hrs',
    inStock: true,
    stockCount: 18,
    specs: [],
    reviews: [],
  },
];

test('sanitizeSmartSearchResponse strips invalid product IDs and normalizes enums', () => {
  const validIds = new Set(MOCK_PRODUCTS.map((p) => p.id));
  const sanitized = sanitizeSmartSearchResponse(
    {
      action: 'search',
      identifiedConcept: 'A4 Copier Paper (₹500 budget)',
      understandingNote: 'Showing A4 paper reams within ₹500.',
      spokenReply: 'Found A4 copier paper at 295 rupees.',
      exactMatchAvailable: true,
      matchedProductIds: [
        'bulk-a4-copier-exam-paper',
        'hallucinated-product-id',
        'bulk-a4-copier-exam-paper',
      ],
      suggestedKeyword: 'A4 Paper',
      targetDepartment: 'stationery',
      priceBracket: 'under-500',
      merchFilter: 'bulk',
      sortBy: 'price-asc',
      inStockOnly: true,
      customizableOnly: false,
      quantity: 2,
    },
    validIds,
    'mujhe 500 ke pages chahiye'
  );

  assert.deepEqual(sanitized.matchedProductIds, ['bulk-a4-copier-exam-paper']);
  assert.equal(sanitized.priceBracket, 'under-500');
  assert.equal(sanitized.targetDepartment, 'stationery');
  assert.equal(sanitized.exactMatchAvailable, true);
});

test('sanitizeSmartSearchResponse falls back safely on malformed fields', () => {
  const validIds = new Set(MOCK_PRODUCTS.map((p) => p.id));
  const sanitized = sanitizeSmartSearchResponse(
    {
      action: 'unknown-action',
      priceBracket: 'bogus',
      targetDepartment: 'mars',
      quantity: 999,
      matchedProductIds: ['slate-oak-desk-organizer'],
      exactMatchAvailable: false,
      identifiedConcept: 'Stapler',
    },
    validIds,
    'thing to pinch pages together'
  );

  assert.equal(sanitized.action, 'search');
  assert.equal(sanitized.priceBracket, 'all');
  assert.equal(sanitized.targetDepartment, 'all');
  assert.equal(sanitized.quantity, 20);
  assert.equal(sanitized.exactMatchAvailable, false);
  assert.equal(sanitized.identifiedConcept, 'Stapler');
});

test('resolveSmartMatchedProducts preserves AI ranking order', () => {
  const ordered = resolveSmartMatchedProducts(
    ['slate-oak-desk-organizer', 'bulk-a4-copier-exam-paper'],
    MOCK_PRODUCTS
  );
  assert.deepEqual(
    ordered.map((p) => p.id),
    ['slate-oak-desk-organizer', 'bulk-a4-copier-exam-paper']
  );
});

test('isSimpleDirectActionQuery distinguishes instant commands from semantic/Hinglish queries', () => {
  assert.equal(isSimpleDirectActionQuery('Open Print Studio'), true);
  assert.equal(isSimpleDirectActionQuery('track my order'), true);
  assert.equal(isSimpleDirectActionQuery('clear filters'), true);

  assert.equal(isSimpleDirectActionQuery('mujhe ₹500 ke pages chahiye'), false);
  assert.equal(
    isSimpleDirectActionQuery('a thing that can compile all my pages into one stack just by pinching once'),
    false
  );
  assert.equal(isSimpleDirectActionQuery('ceramic mugs'), false);
});
