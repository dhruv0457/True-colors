import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseVoiceCommand,
  matchBestProductForVoice,
  buildSearchResultAnnouncement,
} from './voice-commands';
import type { Product } from './catalog';

const SAMPLE_PRODUCTS: Product[] = [
  {
    id: 'archival-linen-notebook-set',
    sku: 'TC-STN-001',
    name: 'Archival Linen Hardcover Notebook Set',
    department: 'stationery',
    departmentLabel: 'Stationery',
    subcategory: 'Notebooks & Journals',
    price: 1299,
    rating: 4.9,
    reviewCount: 120,
    image: '',
    shortDescription: '120gsm fountain-pen friendly linen notebooks',
    description: 'Set of 2 linen notebooks.',
    variants: { label: 'Color', options: ['Indigo'] },
    customizable: false,
    dispatchTime: '24 hrs',
    inStock: true,
    stockCount: 25,
    specs: [],
    reviews: [],
  },
  {
    id: 'custom-architectural-ceramic-mug',
    sku: 'TC-PRT-003',
    name: 'Architectural Ceramic Mug — Custom Print',
    department: 'printing',
    departmentLabel: 'Print Studio',
    subcategory: 'Drinkware Printing',
    price: 649,
    rating: 4.8,
    reviewCount: 84,
    image: '',
    shortDescription: 'Matte custom printed ceramic coffee mug',
    description: 'Dishwasher-safe custom mug.',
    variants: { label: 'Finish', options: ['Matte White'] },
    customizable: true,
    dispatchTime: '48 hrs',
    inStock: true,
    stockCount: 40,
    specs: [],
    reviews: [],
  },
  {
    id: 'executive-ready-gift-box',
    sku: 'TC-GFT-001',
    name: 'The Executive Desk Ready-to-Gift Box',
    department: 'gifts',
    departmentLabel: 'Gifts',
    subcategory: 'Ready-to-Gift Box',
    giftType: 'ready',
    price: 2999,
    rating: 4.9,
    reviewCount: 62,
    image: '',
    shortDescription: 'Curated executive desk gift hamper',
    description: 'Ready to gift corporate hamper.',
    variants: { label: 'Ribbon', options: ['Navy'] },
    customizable: false,
    dispatchTime: '24 hrs',
    inStock: true,
    stockCount: 14,
    specs: [],
    reviews: [],
  },
];

test('strips conversational filler and normalizes product search terms', () => {
  const result = parseVoiceCommand('Hey True Colors, please show me ceramic mugs', {
    currentStore: 'landing',
  });
  assert.equal(result.type, 'search-and-filter');
  if (result.type === 'search-and-filter') {
    assert.equal(result.query, 'Mug');
  }
});

test('parses compound query with price bracket and sort order', () => {
  const result = parseVoiceCommand('Find notebooks under 500 rupees sorted lowest price first', {
    currentStore: 'stationery',
  });
  assert.equal(result.type, 'search-and-filter');
  if (result.type === 'search-and-filter') {
    assert.equal(result.query, 'Notebook');
    assert.equal(result.priceBracket, 'under-500');
    assert.equal(result.sortBy, 'price-asc');
  }
});

test('parses merch filters like best sellers, bulk paper, and in-stock toggle', () => {
  const best = parseVoiceCommand('Show best sellers in stock only', {
    currentStore: 'stationery',
  });
  assert.equal(best.type, 'search-and-filter');
  if (best.type === 'search-and-filter') {
    assert.equal(best.merchFilter, 'best-seller');
    assert.equal(best.inStockOnly, true);
  }

  const bulk = parseVoiceCommand('Show me bulk paper packs', {
    currentStore: 'stationery',
  });
  assert.equal(bulk.type, 'search-and-filter');
  if (bulk.type === 'search-and-filter') {
    assert.equal(bulk.merchFilter, 'bulk');
  }
});

test('routes explicit store navigation commands cleanly', () => {
  const navStationery = parseVoiceCommand('Open Stationery Store', { currentStore: 'landing' });
  assert.equal(navStationery.type, 'navigate');
  if (navStationery.type === 'navigate') {
    assert.equal(navStationery.route, '/stationery');
    assert.equal(navStationery.query, undefined);
  }

  const navPrint = parseVoiceCommand('Open Print Studio', { currentStore: 'landing' });
  assert.equal(navPrint.type, 'navigate');
  if (navPrint.type === 'navigate') {
    assert.equal(navPrint.route, '/print');
    assert.equal(navPrint.query, undefined);
  }

  const navGifts = parseVoiceCommand('Go to Gifts Store', { currentStore: 'landing' });
  assert.equal(navGifts.type, 'navigate');
  if (navGifts.type === 'navigate') {
    assert.equal(navGifts.route, '/gifts');
    assert.equal(navGifts.query, undefined);
  }

  const navPrintMugs = parseVoiceCommand('Open Print Studio for ceramic mugs', {
    currentStore: 'landing',
  });
  assert.equal(navPrintMugs.type, 'navigate');
  if (navPrintMugs.type === 'navigate') {
    assert.equal(navPrintMugs.route, '/print');
    assert.equal(navPrintMugs.query, 'Mug');
  }

  const crossStore = parseVoiceCommand('Show t-shirts in print studio', {
    currentStore: 'stationery',
  });
  assert.equal(crossStore.type, 'navigate');
  if (crossStore.type === 'navigate') {
    assert.equal(crossStore.route, '/print');
    assert.equal(crossStore.query, 'T-Shirt');
  }

  const home = parseVoiceCommand('Go back to home', { currentStore: 'gifts' });
  assert.equal(home.type, 'navigate');
  if (home.type === 'navigate') {
    assert.equal(home.route, '/');
  }
});

test('handles utility commands: cart, checkout, tracker, orders, login, clear', () => {
  assert.equal(parseVoiceCommand('Open my cart', { currentStore: 'stationery' }).type, 'open-cart');

  const checkout = parseVoiceCommand('Checkout now', { currentStore: 'stationery' });
  assert.equal(checkout.type, 'open-cart');
  if (checkout.type === 'open-cart') {
    assert.equal(checkout.checkout, true);
  }

  assert.equal(parseVoiceCommand('Track my order', { currentStore: 'landing' }).type, 'open-tracker');
  assert.equal(parseVoiceCommand('Show my orders', { currentStore: 'stationery' }).type, 'open-orders');
  assert.equal(parseVoiceCommand('Sign in', { currentStore: 'landing' }).type, 'open-login');
  assert.equal(parseVoiceCommand('Clear all filters', { currentStore: 'stationery' }).type, 'clear-filters');
});

test('parses add-to-cart commands with quantities and matches best product', () => {
  const action = parseVoiceCommand('Add 3 ceramic mugs to cart', {
    currentStore: 'printing',
  });
  assert.equal(action.type, 'add-to-cart');
  if (action.type === 'add-to-cart') {
    assert.equal(action.quantity, 3);
    assert.equal(action.query, 'Mug');
    const matched = matchBestProductForVoice(action.query, SAMPLE_PRODUCTS);
    assert.equal(matched?.id, 'custom-architectural-ceramic-mug');
  }

  const matchedGift = matchBestProductForVoice('executive gift box', SAMPLE_PRODUCTS);
  assert.equal(matchedGift?.id, 'executive-ready-gift-box');
});

test('builds natural spoken search result announcements', () => {
  assert.match(buildSearchResultAnnouncement('Notebook', 2), /Found 2 products for Notebook/i);
  assert.match(buildSearchResultAnnouncement('Mug', 1), /Found 1 product for Mug/i);
  assert.match(buildSearchResultAnnouncement('Unicorn', 0), /No products found/i);
});
