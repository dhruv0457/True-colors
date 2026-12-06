'use client';

import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';

/**
 * Post-Quantum Hybrid Client PII Vault (v2)
 * Cipher Suite: NIST FIPS 203 ML-KEM-768 + HKDF-SHA-512 + AES-256-GCM
 *
 * Every sensitive customer profile / order record persisted in browser localStorage
 * is sealed with a fresh ML-KEM-768 encapsulation against a local device keypair stored
 * in IndexedDB, plus a fresh 96-bit random IV and AEAD integrity tag.
 * Maintains seamless read compatibility for existing v1 AES-256-GCM envelopes.
 */

export interface EncryptedEnvelopeV1 {
  v: 1;
  alg: 'AES-256-GCM';
  iv: string;
  ct: string;
}

export interface EncryptedEnvelopeV2 {
  v: 2;
  alg: 'ML-KEM-768+AES-256-GCM';
  kemCt: string;
  salt: string;
  iv: string;
  ct: string;
}

export type EncryptedEnvelope = EncryptedEnvelopeV1 | EncryptedEnvelopeV2;

interface StoredPqcKeyPair {
  publicKey: Uint8Array;
  secretKey: Uint8Array;
}

const IDB_NAME = 'tc_pii_vault_v1';
const IDB_STORE = 'keys';
const LEGACY_KEY_ID = 'customer-pii-aes256';
const PQC_KEY_ID = 'customer-pii-mlkem768-v2';
const HKDF_INFO = new TextEncoder().encode('truecolors-local-pii-vault-v2');

let cachedLegacyKeyPromise: Promise<CryptoKey | null> | null = null;
let cachedPqcKeyPromise: Promise<StoredPqcKeyPair | null> | null = null;

export function isEncryptedEnvelope(value: unknown): value is EncryptedEnvelope {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  if (
    candidate.v === 2 &&
    candidate.alg === 'ML-KEM-768+AES-256-GCM' &&
    typeof candidate.kemCt === 'string' &&
    typeof candidate.salt === 'string' &&
    typeof candidate.iv === 'string' &&
    typeof candidate.ct === 'string' &&
    candidate.kemCt.length > 0 &&
    candidate.iv.length > 0 &&
    candidate.ct.length > 0
  ) {
    return true;
  }
  return (
    candidate.v === 1 &&
    candidate.alg === 'AES-256-GCM' &&
    typeof candidate.iv === 'string' &&
    typeof candidate.ct === 'string' &&
    candidate.iv.length > 0 &&
    candidate.ct.length > 0
  );
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = window.atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function readDbEntry<T>(db: IDBDatabase, key: string): Promise<T | null> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(key);
    req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

function writeDbEntry(db: IDBDatabase, key: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getOrCreateLegacyVaultKey(): Promise<CryptoKey | null> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) return null;

  if (!cachedLegacyKeyPromise) {
    cachedLegacyKeyPromise = (async () => {
      try {
        if ('indexedDB' in window) {
          const db = await openVaultDb();
          const existing = await readDbEntry<CryptoKey>(db, LEGACY_KEY_ID);
          if (existing) return existing;

          const generated = await window.crypto.subtle.generateKey(
            { name: 'AES-GCM', length: 256 },
            false,
            ['encrypt', 'decrypt']
          );
          await writeDbEntry(db, LEGACY_KEY_ID, generated);
          return generated;
        }
      } catch {
        // Fall through to ephemeral in-memory key if IndexedDB is blocked
      }

      try {
        return await window.crypto.subtle.generateKey(
          { name: 'AES-GCM', length: 256 },
          false,
          ['encrypt', 'decrypt']
        );
      } catch {
        return null;
      }
    })();
  }

  return cachedLegacyKeyPromise;
}

async function getOrCreatePqcVaultKeyPair(): Promise<StoredPqcKeyPair | null> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) return null;

  if (!cachedPqcKeyPromise) {
    cachedPqcKeyPromise = (async () => {
      try {
        if ('indexedDB' in window) {
          const db = await openVaultDb();
          const existing = await readDbEntry<StoredPqcKeyPair>(db, PQC_KEY_ID);
          if (
            existing &&
            existing.publicKey instanceof Uint8Array &&
            existing.secretKey instanceof Uint8Array &&
            existing.publicKey.byteLength === 1184
          ) {
            return existing;
          }

          const generated = ml_kem768.keygen();
          const record: StoredPqcKeyPair = {
            publicKey: new Uint8Array(generated.publicKey),
            secretKey: new Uint8Array(generated.secretKey),
          };
          await writeDbEntry(db, PQC_KEY_ID, record);
          return record;
        }
      } catch {
        // Fall through to ephemeral in-memory PQC keypair if IndexedDB is blocked
      }

      try {
        const generated = ml_kem768.keygen();
        return {
          publicKey: new Uint8Array(generated.publicKey),
          secretKey: new Uint8Array(generated.secretKey),
        };
      } catch {
        return null;
      }
    })();
  }

  return cachedPqcKeyPromise;
}

async function deriveVaultAesKey(
  sharedSecret: Uint8Array,
  salt: Uint8Array,
  usage: 'encrypt' | 'decrypt'
): Promise<CryptoKey> {
  const ikm = await window.crypto.subtle.importKey(
    'raw',
    sharedSecret as BufferSource,
    'HKDF',
    false,
    ['deriveKey']
  );
  return window.crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-512',
      salt: salt as BufferSource,
      info: HKDF_INFO as BufferSource,
    },
    ikm,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage]
  );
}

/**
 * Encrypts sensitive customer PII using hybrid NIST FIPS 203 ML-KEM-768 + HKDF-SHA-512 + AES-256-GCM.
 */
export async function encryptSensitiveJson<T>(data: T): Promise<EncryptedEnvelope | null> {
  const pqcKeyPair = await getOrCreatePqcVaultKeyPair();
  if (pqcKeyPair) {
    try {
      const { cipherText: kemCt, sharedSecret } = ml_kem768.encapsulate(pqcKeyPair.publicKey);
      const salt = window.crypto.getRandomValues(new Uint8Array(16));
      const iv = window.crypto.getRandomValues(new Uint8Array(12));
      const aesKey = await deriveVaultAesKey(sharedSecret, salt, 'encrypt');

      const encoded = new TextEncoder().encode(JSON.stringify(data));
      const cipherBuffer = await window.crypto.subtle.encrypt(
        { name: 'AES-GCM', iv: iv as BufferSource, additionalData: HKDF_INFO as BufferSource },
        aesKey,
        encoded
      );

      return {
        v: 2,
        alg: 'ML-KEM-768+AES-256-GCM',
        kemCt: bytesToBase64(kemCt),
        salt: bytesToBase64(salt),
        iv: bytesToBase64(iv),
        ct: bytesToBase64(new Uint8Array(cipherBuffer)),
      };
    } catch {
      // Fall back to v1 AES-256-GCM if PQC encapsulation fails
    }
  }

  const key = await getOrCreateLegacyVaultKey();
  if (!key) return null;

  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(data));
  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoded
  );

  return {
    v: 1,
    alg: 'AES-256-GCM',
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(cipherBuffer)),
  };
}

/**
 * Decrypts either v2 (ML-KEM-768 + AES-256-GCM) or legacy v1 (AES-256-GCM) envelopes.
 */
export async function decryptSensitiveJson<T>(
  envelope: EncryptedEnvelope
): Promise<T | null> {
  if (envelope.v === 2) {
    const pqcKeyPair = await getOrCreatePqcVaultKeyPair();
    if (!pqcKeyPair) return null;
    try {
      const kemCt = base64ToBytes(envelope.kemCt);
      const salt = base64ToBytes(envelope.salt);
      const iv = base64ToBytes(envelope.iv);
      const ct = base64ToBytes(envelope.ct);
      const sharedSecret = ml_kem768.decapsulate(kemCt, pqcKeyPair.secretKey);
      const aesKey = await deriveVaultAesKey(sharedSecret, salt, 'decrypt');
      const plainBuffer = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: iv as BufferSource, additionalData: HKDF_INFO as BufferSource },
        aesKey,
        ct as BufferSource
      );
      const json = new TextDecoder().decode(plainBuffer);
      return JSON.parse(json) as T;
    } catch {
      return null;
    }
  }

  const key = await getOrCreateLegacyVaultKey();
  if (!key) return null;

  try {
    const iv = base64ToBytes(envelope.iv);
    const ct = base64ToBytes(envelope.ct);
    const plainBuffer = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ct as BufferSource
    );
    const json = new TextDecoder().decode(plainBuffer);
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

export function isWebCryptoAvailable(): boolean {
  return typeof window !== 'undefined' && Boolean(window.crypto?.subtle);
}
