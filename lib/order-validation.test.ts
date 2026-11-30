import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mergeOrdersIdempotently,
  toPublicTrackingSnapshot,
  upsertOrderInList,
  validateAndSanitizeIncomingOrder,
} from './order-validation';

test('validateAndSanitizeIncomingOrder forces initial customer lifecycle state and recalculates totals', () => {
  const res = validateAndSanitizeIncomingOrder({
    orderId: 'TC-STN-7741',
    storeKey: 'stationery',
    statusStep: 4, // malicious attempt to skip straight to delivered
    cancelled: true,
    paymentMethod: 'upi',
    paymentStatus: 'verified', // malicious attempt to self-verify payment
    upiUtr: '433219847120',
    giftWrap: true,
    discount: 50,
    shipping: 0,
    customer: {
      fullName: 'Aarav Verma',
      phone: '9826012345',
      address: '21 City Centre, Lashkar',
      city: 'Gwalior',
      pinCode: '474011',
    },
    items: [
      {
        productId: 'stn-a4-ream',
        name: 'A4 75gsm Copier Paper Ream',
        variant: '500 Sheets',
        quantity: 2,
        unitPrice: 320,
      },
    ],
  });

  assert.equal(res.valid, true);
  assert.ok(res.order);
  assert.equal(res.order.orderId, 'TC-STN-7741');
  assert.equal(res.order.statusStep, 1);
  assert.equal(res.order.cancelled, false);
  assert.equal(res.order.paymentStatus, 'pending_verification');
  assert.equal(res.order.subtotal, 640);
  assert.equal(res.order.total, 640 - 50 + 99);
});

test('validateAndSanitizeIncomingOrder rejects empty items and incomplete customer info', () => {
  const emptyItems = validateAndSanitizeIncomingOrder({
    customer: {
      fullName: 'Riya',
      phone: '9826011111',
      address: 'MG Road',
      city: 'Gwalior',
      pinCode: '474011',
    },
    items: [],
  });
  assert.equal(emptyItems.valid, false);

  const badCustomer = validateAndSanitizeIncomingOrder({
    customer: { fullName: '', phone: '12', address: '', city: '', pinCode: '' },
    items: [{ name: 'Notebook', variant: 'A5', quantity: 1, unitPrice: 120 }],
  });
  assert.equal(badCustomer.valid, false);
});

test('toPublicTrackingSnapshot masks phone, full street address, and strips payment proofs', () => {
  const valid = validateAndSanitizeIncomingOrder({
    orderId: 'TC-PRT-4411',
    storeKey: 'printing',
    paymentMethod: 'upi',
    upiUtr: '123456789012',
    upiProofImage: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk',
    customer: {
      fullName: 'Meera Joshi',
      phone: '+91 98260 55412',
      address: 'House 19, Patel Nagar, Gwalior',
      city: 'Gwalior',
      pinCode: '474011',
    },
    items: [{ name: 'Custom Mug', variant: 'White', quantity: 1, unitPrice: 299 }],
  });
  assert.ok(valid.order);

  const snapshot = toPublicTrackingSnapshot(valid.order);
  assert.equal(snapshot.customer.fullName, 'Meera J.');
  assert.equal(snapshot.customer.phone, '••••••5412');
  assert.equal(snapshot.customer.address, 'Gwalior (474011)');
  assert.equal(snapshot.upiProofImage, undefined);
});

test('mergeOrdersIdempotently and upsertOrderInList prevent duplicate cards across live SSE + REST sync', () => {
  const o1 = validateAndSanitizeIncomingOrder({
    orderId: 'TC-STN-1001',
    customer: { fullName: 'A', phone: '9999999999', address: 'Street 1', city: 'Gwalior', pinCode: '474011' },
    items: [{ name: 'Pen', variant: 'Blue', quantity: 1, unitPrice: 100 }],
  }).order!;

  const o1Confirmed = { ...o1, statusStep: 3 as const, statusLabel: 'Confirmed' };
  const o2 = validateAndSanitizeIncomingOrder({
    orderId: 'TC-STN-1002',
    customer: { fullName: 'B', phone: '8888888888', address: 'Street 2', city: 'Gwalior', pinCode: '474011' },
    items: [{ name: 'Book', variant: 'A5', quantity: 1, unitPrice: 200 }],
  }).order!;

  const merged = mergeOrdersIdempotently([o1], [o1Confirmed, o2]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].orderId, 'TC-STN-1001');
  assert.equal(merged[0].statusStep, 3);

  const { orders: afterNew, isNew } = upsertOrderInList([o1], o2);
  assert.equal(isNew, true);
  assert.equal(afterNew[0].orderId, 'TC-STN-1002');

  const { orders: afterDup, isNew: isNewDup } = upsertOrderInList(afterNew, o1Confirmed);
  assert.equal(isNewDup, false);
  assert.equal(afterDup.length, 2);
  assert.equal(afterDup.find((x) => x.orderId === 'TC-STN-1001')?.statusStep, 3);
});
