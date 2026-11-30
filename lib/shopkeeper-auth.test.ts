import test from 'node:test';
import assert from 'node:assert/strict';
import {
  claimInitialPasscode,
  getAuthMode,
  issueSessionToken,
  updateClaimedPasscode,
  verifyPasscode,
  verifySessionToken,
} from './shopkeeper-auth';

test('shopkeeper auth accepts alphanumeric, mixed-case, hyphens, spaces, and symbols with strict case-sensitivity', () => {
  const prevEnv = process.env.SHOPKEEPER_PASSCODE;
  delete process.env.SHOPKEEPER_PASSCODE;

  try {
    // Reset in-memory auth state cleanly for test isolation
    const g = globalThis as unknown as { __vpShopkeeperAuth?: unknown };
    delete g.__vpShopkeeperAuth;

    assert.equal(getAuthMode(), 'setup');

    const complexPasscode = 'True-Colors_2026!@#$%/+* GWL';
    assert.equal(claimInitialPasscode(complexPasscode), true);
    assert.equal(getAuthMode(), 'claimed');

    // Exact match succeeds
    assert.equal(verifyPasscode(complexPasscode), true);
    // Mixed-case mismatch fails
    assert.equal(verifyPasscode(complexPasscode.toLowerCase()), false);
    // Missing/altered symbol fails
    assert.equal(verifyPasscode('True-Colors_2026!@#$%/+ GWL'), false);

    // Updating claimed passcode to another mixed-case + symbol word works
    const updatedPasscode = 'MyShop-Key#99~Az';
    assert.equal(updateClaimedPasscode(updatedPasscode), true);
    assert.equal(verifyPasscode(complexPasscode), false);
    assert.equal(verifyPasscode(updatedPasscode), true);

    // Environment variable override also preserves exact mixed-case & symbols
    process.env.SHOPKEEPER_PASSCODE = 'Env-BarCode$42/XyZ';
    assert.equal(getAuthMode(), 'env');
    assert.equal(verifyPasscode('Env-BarCode$42/XyZ'), true);
    assert.equal(verifyPasscode('env-barcode$42/xyz'), false);
    assert.equal(updateClaimedPasscode('ignored'), false);
  } finally {
    if (prevEnv === undefined) {
      delete process.env.SHOPKEEPER_PASSCODE;
    } else {
      process.env.SHOPKEEPER_PASSCODE = prevEnv;
    }
  }
});

test('shopkeeper session tokens verify when valid and reject tampering', () => {
  const token = issueSessionToken();
  assert.equal(verifySessionToken(token), true);
  assert.equal(verifySessionToken(`${token}x`), false);
  assert.equal(verifySessionToken('invalid.token'), false);
  assert.equal(verifySessionToken(null), false);
});
