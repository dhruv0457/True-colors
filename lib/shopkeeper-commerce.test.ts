import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyOrderShopkeeperAction,
  buildSanitizedProduct,
  computeShopkeeperAnalytics,
  recalculateProductRating,
  validatePasscodeInput,
} from './shopkeeper-commerce';
import { PRODUCTS, SAMPLE_TRACKER_ORDERS, type OrderRecord } from './catalog';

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
    {
      ...SAMPLE_TRACKER_ORDERS[0],
      orderId: 'ORD-1',
      total: 1000,
      statusStep: 1,
      paymentStatus: 'pending_verification',
      customer: { ...SAMPLE_TRACKER_ORDERS[0].customer, phone: '+91 98261 11111' },
    },
    {
      ...SAMPLE_TRACKER_ORDERS[0],
      orderId: 'ORD-2',
      total: 1500,
      statusStep: 3,
      confirmedAt: '30 Nov, 10:00 am',
      paymentStatus: 'verified',
      // Same person with different phone formatting -> still 1 unique customer
      customer: { ...SAMPLE_TRACKER_ORDERS[0].customer, phone: '9826111111' },
    },
    {
      ...SAMPLE_TRACKER_ORDERS[1],
      orderId: 'ORD-3',
      total: 800,
      statusStep: 1,
      cancelled: true,
      customer: { ...SAMPLE_TRACKER_ORDERS[1].customer, phone: '9826222222' },
    },
  ];

  const metrics = computeShopkeeperAnalytics(sampleOrders, PRODUCTS);
  assert.equal(metrics.totalOrders, 3);
  assert.equal(metrics.uniqueCustomersCount, 2);
  assert.equal(metrics.pendingVerificationCount, 1);
  assert.equal(metrics.confirmedOrdersCount, 1);
  assert.equal(metrics.cancelledOrdersCount, 1);
  assert.equal(metrics.grossRevenue, 2500);
});

test('applyOrderShopkeeperAction handles verify, confirm with custom delivery time, cancel, and restore', () => {
  const baseOrder: OrderRecord = {
    ...SAMPLE_TRACKER_ORDERS[0],
    orderId: 'ORD-TEST',
    statusStep: 1,
    paymentStatus: 'pending_verification',
  };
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
  const prod = buildSanitizedProduct({
    name: 'Premium Exam Bundle',
    department: 'stationery',
    price: 450,
    originalPrice: 599,
    stockCount: 25,
    customImageDataUrl: 'javascript:alert(1)',
  });
  assert.equal(prod.price, 450);
  assert.equal(prod.originalPrice, 599);
  assert.equal(prod.stockCount, 25);
  assert.equal(prod.inStock, true);
  // Unsafe data URL is ignored in favor of safe bundled preset
  assert.notEqual(prod.image, 'javascript:alert(1)');
});
