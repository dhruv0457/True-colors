import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyOrderShopkeeperAction,
  buildSanitizedProduct,
  computeShopkeeperAnalytics,
  filterOrdersByDashboardState,
  getOrderDashboardState,
  recalculateProductRating,
  validatePasscodeInput,
} from './shopkeeper-commerce';
import type { OrderRecord, Product } from './catalog';

function makeOrder(overrides: Partial<OrderRecord> = {}): OrderRecord {
  return {
    orderId: 'TC-TEST-001',
    storeKey: 'stationery',
    placedAt: 'Today, 10:00 AM',
    estimatedDelivery: '2–3 Business Days',
    statusStep: 1,
    statusLabel: 'Order Placed',
    paymentMethod: 'upi',
    paymentStatus: 'pending_verification',
    giftWrap: false,
    subtotal: 500,
    discount: 0,
    shipping: 0,
    total: 500,
    customer: {
      fullName: 'Rohan Kulkarni',
      phone: '+91 98261 11111',
      address: '12 City Centre',
      city: 'Gwalior',
      pinCode: '474011',
    },
    items: [
      {
        productId: 'stn-a4',
        name: 'Bright White A4 Copier Paper',
        variant: '500 Sheets',
        quantity: 1,
        unitPrice: 500,
      },
    ],
    ...overrides,
  };
}

function makeProduct(overrides: Partial<Product> = {}): Product {
  return buildSanitizedProduct({
    name: 'Test Notebook',
    department: 'stationery',
    price: 299,
    stockCount: 15,
    ...overrides,
  });
}

test('validatePasscodeInput allows uppercase, lowercase, hyphens, spaces, and barcode symbols', () => {
  assert.equal(validatePasscodeInput('TC-Shop_2026!@#$%/+*', 'setup').valid, true);
  assert.equal(validatePasscodeInput('True-Colors', 'setup').valid, true);
  assert.equal(validatePasscodeInput('aB-9', 'setup').valid, true);
  assert.equal(validatePasscodeInput('   ', 'setup').valid, false);
  assert.equal(validatePasscodeInput('ab', 'setup').valid, false);
  assert.equal(validatePasscodeInput('abc\n123', 'setup').valid, false);
});

test('computeShopkeeperAnalytics counts unique persons ordered and excludes cancelled revenue', () => {
  const sampleOrders: OrderRecord[] = [
    makeOrder({
      orderId: 'ORD-1',
      total: 1000,
      statusStep: 1,
      paymentStatus: 'pending_verification',
      customer: { fullName: 'Rohan', phone: '+91 98261 11111', address: 'A', city: 'Gwalior', pinCode: '474011' },
    }),
    makeOrder({
      orderId: 'ORD-2',
      total: 1500,
      statusStep: 3,
      confirmedAt: '30 Nov, 10:00 am',
      paymentStatus: 'verified',
      // Same person with different phone formatting -> still 1 unique customer
      customer: { fullName: 'Rohan', phone: '9826111111', address: 'A', city: 'Gwalior', pinCode: '474011' },
    }),
    makeOrder({
      orderId: 'ORD-3',
      total: 800,
      statusStep: 1,
      cancelled: true,
      customer: { fullName: 'Meera', phone: '9826222222', address: 'B', city: 'Gwalior', pinCode: '474011' },
    }),
  ];

  const metrics = computeShopkeeperAnalytics(sampleOrders, [makeProduct()]);
  assert.equal(metrics.totalOrders, 3);
  assert.equal(metrics.uniqueCustomersCount, 2);
  assert.equal(metrics.pendingVerificationCount, 1);
  assert.equal(metrics.confirmedOrdersCount, 1);
  assert.equal(metrics.cancelledOrdersCount, 1);
  assert.equal(metrics.grossRevenue, 2500);
});

test('applyOrderShopkeeperAction handles verify, confirm with custom delivery time, cancel, and restore', () => {
  const baseOrder = makeOrder({
    orderId: 'ORD-TEST',
    statusStep: 1,
    paymentStatus: 'pending_verification',
  });
  const fixedNow = new Date('2026-11-30T11:30:00Z');

  const verified = applyOrderShopkeeperAction(baseOrder, { type: 'verify-payment' }, fixedNow);
  assert.equal(verified.paymentStatus, 'verified');
  assert.equal(verified.statusStep, 2);
  assert.ok(verified.paymentVerifiedAt);

  const confirmed = applyOrderShopkeeperAction(
    verified,
    {
      type: 'confirm-order',
      estimatedDelivery: 'Tomorrow by 5:00 PM',
      deliveryPromiseNote: 'Dispatching via Gwalior express rider.',
    },
    fixedNow
  );
  assert.equal(confirmed.statusStep, 3);
  assert.equal(confirmed.estimatedDelivery, 'Tomorrow by 5:00 PM');
  assert.equal(confirmed.deliveryPromiseNote, 'Dispatching via Gwalior express rider.');
  assert.ok(confirmed.confirmedAt);

  const cancelled = applyOrderShopkeeperAction(
    confirmed,
    { type: 'cancel-order', reason: 'Customer requested cancellation' },
    fixedNow
  );
  assert.equal(cancelled.cancelled, true);
  assert.equal(cancelled.cancellationReason, 'Customer requested cancellation');
  assert.match(cancelled.statusLabel, /Order Cancelled/);

  const restored = applyOrderShopkeeperAction(cancelled, { type: 'restore-order' }, fixedNow);
  assert.equal(restored.cancelled, false);
  assert.equal(restored.cancellationReason, undefined);
});

test('recalculateProductRating excludes hidden reviews and computes 1-decimal average', () => {
  const res = recalculateProductRating([
    { id: '1', author: 'A', role: 'Buyer', rating: 5, date: 'Today', comment: 'Great', status: 'approved' },
    { id: '2', author: 'B', role: 'Buyer', rating: 4, date: 'Today', comment: 'Good', status: 'approved' },
    { id: '3', author: 'C', role: 'Buyer', rating: 1, date: 'Today', comment: 'Spam', status: 'hidden' },
  ]);
  assert.equal(res.reviewCount, 2);
  assert.equal(res.rating, 4.5);
});

test('buildSanitizedProduct validates prices, stock, and rejects unsafe image data URLs', () => {
  const prod = buildSanitizedProduct(
    {
      name: 'Premium Exam Bundle',
      department: 'stationery',
      price: 450,
      originalPrice: 599,
      stockCount: 25,
      customImageDataUrl: 'javascript:alert(1)',
    },
    undefined,
    (key) => `/preset/${key}.jpg`
  );
  assert.equal(prod.price, 450);
  assert.equal(prod.originalPrice, 599);
  assert.equal(prod.stockCount, 25);
  assert.equal(prod.inStock, true);
  assert.equal(prod.image, '/preset/notebooks.jpg');
});

test('filterOrdersByDashboardState classifies Pending, Processing, Confirmed, Delivered, and Cancelled cleanly', () => {
  const list: OrderRecord[] = [
    makeOrder({ orderId: 'O-PEND', statusStep: 1, cancelled: false }),
    makeOrder({ orderId: 'O-PROC', statusStep: 2, cancelled: false }),
    makeOrder({ orderId: 'O-CONF', statusStep: 3, cancelled: false }),
    makeOrder({ orderId: 'O-DELV', statusStep: 4, cancelled: false }),
    makeOrder({ orderId: 'O-CANC', statusStep: 3, cancelled: true }),
  ];

  assert.equal(getOrderDashboardState(list[0]), 'pending');
  assert.equal(getOrderDashboardState(list[1]), 'processing');
  assert.equal(getOrderDashboardState(list[2]), 'confirmed');
  assert.equal(getOrderDashboardState(list[3]), 'delivered');
  assert.equal(getOrderDashboardState(list[4]), 'cancelled');

  assert.equal(filterOrdersByDashboardState(list, 'all').length, 5);
  assert.deepEqual(filterOrdersByDashboardState(list, 'pending').map((o) => o.orderId), ['O-PEND']);
  assert.deepEqual(filterOrdersByDashboardState(list, 'processing').map((o) => o.orderId), ['O-PROC']);
  assert.deepEqual(filterOrdersByDashboardState(list, 'confirmed').map((o) => o.orderId), ['O-CONF']);
  assert.deepEqual(filterOrdersByDashboardState(list, 'delivered').map((o) => o.orderId), ['O-DELV']);
  assert.deepEqual(filterOrdersByDashboardState(list, 'cancelled').map((o) => o.orderId), ['O-CANC']);
});
