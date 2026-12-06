import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyOrderShopkeeperAction,
  buildSanitizedProduct,
  computeShopkeeperAnalytics,
  filterOrdersByDashboardState,
  getAllowedOrderActions,
  getOrderDashboardState,
  recalculateProductRating,
  validateOrderActionTransition,
  validatePasscodeInput,
  validatePriceAdjustment,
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

test('validatePriceAdjustment strictly allows lowering price (Y <= X) and blocks raising above originalTotal (Y > X)', () => {
  const ord = makeOrder({ total: 1000, originalTotal: 1000 });

  const lowered = validatePriceAdjustment(ord, 850);
  assert.equal(lowered.valid, true);
  assert.equal(lowered.originalTotal, 1000);
  assert.equal(lowered.adjustedTotal, 850);
  assert.equal(lowered.discountAmount, 150);
  assert.equal(lowered.discountPercent, 15);

  const raised = validatePriceAdjustment(ord, 1050);
  assert.equal(raised.valid, false);
  assert.match(raised.error ?? '', /cannot exceed/i);

  const negative = validatePriceAdjustment(ord, -50);
  assert.equal(negative.valid, false);

  const invalidNum = validatePriceAdjustment(ord, Number.NaN);
  assert.equal(invalidNum.valid, false);

  // Already discounted from 1000 to 800: cannot raise above original 1000
  const discountedOrd = makeOrder({ total: 800, originalTotal: 1000 });
  assert.equal(validatePriceAdjustment(discountedOrd, 1001).valid, false);
  const reDiscounted = validatePriceAdjustment(discountedOrd, 750);
  assert.equal(reDiscounted.valid, true);
  assert.equal(reDiscounted.discountAmount, 250);
  assert.equal(reDiscounted.discountPercent, 25);
});

test('applyOrderShopkeeperAction adjust-price locks originalTotal, calculates % OFF & GST, and refuses higher price', () => {
  const baseOrder = makeOrder({ orderId: 'ORD-DISC', total: 2000 });
  const fixedNow = new Date('2026-12-01T10:00:00Z');

  // Attempt to raise price above 2000 -> unchanged
  const rejected = applyOrderShopkeeperAction(
    baseOrder,
    { type: 'adjust-price', newTotal: 2500, note: 'Should not apply' },
    fixedNow
  );
  assert.equal(rejected.total, 2000);
  assert.equal(rejected.shopkeeperDiscountPercent, undefined);

  // Lower price to 1700 (15% OFF)
  const discounted = applyOrderShopkeeperAction(
    baseOrder,
    { type: 'adjust-price', newTotal: 1700, note: 'Phone call loyalty discount' },
    fixedNow
  );
  assert.equal(discounted.originalTotal, 2000);
  assert.equal(discounted.total, 1700);
  assert.equal(discounted.shopkeeperDiscountAmount, 300);
  assert.equal(discounted.shopkeeperDiscountPercent, 15);
  assert.equal(discounted.shopkeeperDiscountNote, 'Phone call loyalty discount');
  assert.ok(discounted.priceAdjustedAt);
  assert.ok(discounted.gstBreakdown);
  assert.equal(
    (discounted.gstBreakdown?.taxableValue ?? 0) + (discounted.gstBreakdown?.gstAmount ?? 0),
    1700
  );

  // Second attempt trying to raise above original 2000 -> refused
  const secondRejected = applyOrderShopkeeperAction(
    discounted,
    { type: 'adjust-price', newTotal: 2100 },
    fixedNow
  );
  assert.equal(secondRejected.total, 1700);
  assert.equal(secondRejected.originalTotal, 2000);
});

test('computeShopkeeperAnalytics starts strictly at 0 with no orders and computes real net profit from costPrice', () => {
  const zeroProd = makeProduct({ id: 'p-1', price: 500, costPrice: 300, reviews: [] });
  const emptyMetrics = computeShopkeeperAnalytics([], [zeroProd]);
  assert.equal(emptyMetrics.grossRevenue, 0);
  assert.equal(emptyMetrics.netProfit, 0);
  assert.equal(emptyMetrics.totalDiscountsGiven, 0);
  assert.equal(emptyMetrics.averageOrderValue, 0);
  assert.equal(emptyMetrics.averageStoreRating, 0);
  assert.equal(emptyMetrics.topProducts.length, 0);

  const realOrders: OrderRecord[] = [
    makeOrder({
      orderId: 'REAL-1',
      storeKey: 'stationery',
      paymentMethod: 'upi',
      originalTotal: 1000,
      total: 900,
      shopkeeperDiscountAmount: 100,
      shopkeeperDiscountPercent: 10,
      items: [{ productId: 'p-1', name: 'Test Notebook', variant: 'Std', quantity: 2, unitPrice: 500 }],
    }),
    makeOrder({
      orderId: 'REAL-2-CANC',
      storeKey: 'gifts',
      paymentMethod: 'cod',
      total: 1200,
      cancelled: true,
      items: [{ productId: 'p-1', name: 'Test Notebook', variant: 'Std', quantity: 2, unitPrice: 600 }],
    }),
  ];

  const metrics = computeShopkeeperAnalytics(realOrders, [zeroProd]);
  assert.equal(metrics.activeOrdersCount, 1);
  assert.equal(metrics.grossRevenue, 900);
  assert.equal(metrics.grossOriginalRevenue, 1000);
  assert.equal(metrics.totalDiscountsGiven, 100);
  assert.equal(metrics.totalProductCost, 600); // 2 * 300
  assert.equal(metrics.netProfit, 300); // 900 - 600
  assert.equal(metrics.averageOrderValue, 900);
  assert.equal(metrics.topProducts.length, 1);
  assert.equal(metrics.topProducts[0].unitsSold, 2);
});

test('strict linear order lifecycle: prevents double confirm, blocks delivering unconfirmed orders, and locks delivered orders', () => {
  const fixedNow = new Date('2026-12-05T10:00:00Z');
  const pending = makeOrder({
    orderId: 'ORD-FLOW-1',
    statusStep: 1,
    paymentMethod: 'cod',
    paymentStatus: 'cod_due',
  });

  // Step 1 (Pending): can start processing OR confirm, CANNOT mark delivered
  const pendingAllowed = getAllowedOrderActions(pending);
  assert.equal(pendingAllowed.canStartProcessing, true);
  assert.equal(pendingAllowed.canConfirmOrder, true);
  assert.equal(pendingAllowed.canMarkDelivered, false);
  assert.equal(validateOrderActionTransition(pending, { type: 'set-stage', step: 4 }).valid, false);

  // Move to Step 2 (Confirmation Processing)
  const processing = applyOrderShopkeeperAction(pending, { type: 'set-stage', step: 2 }, fixedNow);
  assert.equal(processing.statusStep, 2);
  const procAllowed = getAllowedOrderActions(processing);
  assert.equal(procAllowed.canStartProcessing, false);
  assert.equal(procAllowed.canConfirmOrder, true);
  assert.equal(procAllowed.canMarkDelivered, false);

  // Move to Step 3 (Confirmed for Delivery) — single confirmation
  const confirmed = applyOrderShopkeeperAction(
    processing,
    { type: 'confirm-order', estimatedDelivery: 'Tomorrow by 6 PM' },
    fixedNow
  );
  assert.equal(confirmed.statusStep, 3);
  assert.match(confirmed.statusLabel, /Confirmed for Delivery/);

  // Once Confirmed: Confirm button & Processing button MUST be disallowed; Mark Delivered MUST be allowed
  const confAllowed = getAllowedOrderActions(confirmed);
  assert.equal(confAllowed.canConfirmOrder, false);
  assert.equal(confAllowed.canStartProcessing, false);
  assert.equal(confAllowed.canMarkDelivered, true);
  assert.equal(validateOrderActionTransition(confirmed, { type: 'confirm-order' }).valid, false);
  assert.equal(validateOrderActionTransition(confirmed, { type: 'set-stage', step: 2 }).valid, false);

  // Double-confirming is strictly a no-op
  const doubleConfirmed = applyOrderShopkeeperAction(
    confirmed,
    { type: 'confirm-order', estimatedDelivery: 'Next Week' },
    fixedNow
  );
  assert.equal(doubleConfirmed.estimatedDelivery, 'Tomorrow by 6 PM');
  assert.equal(doubleConfirmed.statusStep, 3);

  // Move to Step 4 (Delivered) — terminal/locked
  const delivered = applyOrderShopkeeperAction(confirmed, { type: 'set-stage', step: 4 }, fixedNow);
  assert.equal(delivered.statusStep, 4);
  assert.match(delivered.statusLabel, /Delivered/);

  const delivAllowed = getAllowedOrderActions(delivered);
  assert.equal(delivAllowed.isLocked, true);
  assert.equal(delivAllowed.canConfirmOrder, false);
  assert.equal(delivAllowed.canStartProcessing, false);
  assert.equal(delivAllowed.canMarkDelivered, false);
  assert.equal(delivAllowed.canUpdateDeliveryTime, false);
  assert.equal(delivAllowed.canAdjustPrice, false);
  assert.equal(delivAllowed.canCancelOrder, false);
  assert.equal(delivAllowed.canRestoreOrder, false);

  // Attempting to cancel or discount a delivered order is strictly refused
  assert.equal(validateOrderActionTransition(delivered, { type: 'cancel-order' }).valid, false);
  assert.equal(
    validateOrderActionTransition(delivered, { type: 'adjust-price', newTotal: 100 }).valid,
    false
  );
  assert.equal(applyOrderShopkeeperAction(delivered, { type: 'cancel-order' }, fixedNow).cancelled, false);
});

test('computeShopkeeperAnalytics keeps order state counts mutually exclusive without double-counting delivered as confirmed', () => {
  const orders: OrderRecord[] = [
    makeOrder({ orderId: 'S1', statusStep: 1 }),
    makeOrder({ orderId: 'S2', statusStep: 2 }),
    makeOrder({ orderId: 'S3', statusStep: 3, confirmedAt: '5 Dec' }),
    makeOrder({ orderId: 'S4', statusStep: 4, confirmedAt: '5 Dec' }),
    makeOrder({ orderId: 'S5', statusStep: 3, cancelled: true }),
  ];

  const metrics = computeShopkeeperAnalytics(orders, [makeProduct()]);
  assert.equal(metrics.pendingVerificationCount, 1);
  assert.equal(metrics.processingOrdersCount, 1);
  assert.equal(metrics.confirmedOrdersCount, 1);
  assert.equal(metrics.deliveredOrdersCount, 1);
  assert.equal(metrics.cancelledOrdersCount, 1);
  assert.equal(
    metrics.pendingVerificationCount +
      metrics.processingOrdersCount +
      metrics.confirmedOrdersCount +
      metrics.deliveredOrdersCount +
      metrics.cancelledOrdersCount,
    orders.length
  );
});


