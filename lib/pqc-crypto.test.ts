import test from 'node:test';
import assert from 'node:assert/strict';
import { getServerPqcPublicBundle, openPqcEnvelope, sealPqcEnvelopeNode } from './pqc-server';
import { PQC_CIPHER_SUITE, isPqcEnvelope } from './pqc-protocol';
import {
  clearAuthFailures,
  consumeReplayNonce,
  getAuthLockoutSeconds,
  recordAuthFailure,
  sanitizePlainText,
  stripDangerousKeys,
} from './security';

test('ML-KEM-768 + HKDF-SHA-512 + AES-256-GCM round-trips payload and blocks tampering', () => {
  const bundle = getServerPqcPublicBundle();
  assert.equal(bundle.alg, PQC_CIPHER_SUITE);
  assert.ok(bundle.keyId.startsWith('mlkem768-'));
  assert.ok(bundle.publicKeyB64.length > 1000);

  const secretOrder = {
    orderId: 'TC-PQC-101',
    customer: { fullName: 'Dhruv Gupta', phone: '8349007737' },
    total: 1299,
  };

  const envelope = sealPqcEnvelopeNode(secretOrder, bundle, 'order-submit');
  assert.equal(isPqcEnvelope(envelope), true);

  // Tamper with ciphertext (flip 1 character) -> must fail AEAD authentication
  const tampered = {
    ...envelope,
    ciphertext:
      (envelope.ciphertext[0] === 'A' ? 'B' : 'A') + envelope.ciphertext.slice(1),
  };
  const tamperedRes = openPqcEnvelope(tampered, 'order-submit');
  assert.equal(tamperedRes.ok, false);

  // Purpose mismatch -> must fail
  const wrongPurpose = openPqcEnvelope(envelope, 'shopkeeper-auth');
  assert.equal(wrongPurpose.ok, false);

  // Valid envelope opens cleanly
  const validEnvelope = sealPqcEnvelopeNode(secretOrder, bundle, 'order-submit');
  const opened = openPqcEnvelope<typeof secretOrder>(validEnvelope, 'order-submit');
  assert.equal(opened.ok, true);
  assert.deepEqual(opened.data, secretOrder);

  // Replay attack (re-submitting identical envelope) -> must be rejected
  const replayed = openPqcEnvelope(validEnvelope, 'order-submit');
  assert.equal(replayed.ok, false);
  assert.match(replayed.error || '', /replayed|duplicate/i);
});

test('openPqcEnvelope rejects expired timestamps outside clock skew window', () => {
  const bundle = getServerPqcPublicBundle();
  const envelope = sealPqcEnvelopeNode({ hello: 'world' }, bundle, 'order-submit');
  const stale = {
    ...envelope,
    timestamp: Date.now() - 10 * 60_000,
  };
  const res = openPqcEnvelope(stale, 'order-submit');
  assert.equal(res.ok, false);
  assert.match(res.error || '', /expired/i);
});

test('stripDangerousKeys removes prototype pollution keys recursively', () => {
  const dirty = JSON.parse(
    '{"name":"Notebook","__proto__":{"polluted":true},"nested":{"constructor":{"bad":1},"ok":42}}'
  ) as Record<string, unknown>;
  const cleaned = stripDangerousKeys(dirty);
  assert.equal(cleaned.name, 'Notebook');
  assert.equal(Object.prototype.hasOwnProperty.call(cleaned, '__proto__'), false);
  assert.equal(
    Object.prototype.hasOwnProperty.call(cleaned.nested as object, 'constructor'),
    false
  );
  assert.equal((cleaned.nested as Record<string, unknown>).ok, 42);
});

test('progressive brute-force lockout engages after 5 failed attempts and clears on success', () => {
  const bucket = `test-lockout-${Date.now()}`;
  for (let i = 1; i <= 4; i += 1) {
    const res = recordAuthFailure(bucket);
    assert.equal(res.attempts, i);
    assert.equal(res.lockoutSeconds, 0);
  }
  const fifth = recordAuthFailure(bucket);
  assert.equal(fifth.attempts, 5);
  assert.ok(fifth.lockoutSeconds >= 25);
  assert.ok(getAuthLockoutSeconds(bucket) >= 25);

  clearAuthFailures(bucket);
  assert.equal(getAuthLockoutSeconds(bucket), 0);
});

test('consumeReplayNonce and sanitizePlainText enforce single-use and clean strings', () => {
  const key = `nonce-unit-${Date.now()}`;
  assert.equal(consumeReplayNonce(key, 60_000), true);
  assert.equal(consumeReplayNonce(key, 60_000), false);
  assert.equal(sanitizePlainText('  Hello\u0000\u0007World  ', 20), 'HelloWorld');
});
