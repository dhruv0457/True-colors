'use client';

/**
 * Authenticated AES-256-GCM client-side encryption for customer personal data (PII)
 * stored in browser localStorage.
 *
 * Uses a non-extractable 256-bit CryptoKey persisted in IndexedDB so raw key material
 * cannot be exported by scripts, with a fresh random 96-bit IV per encrypted record.
 */

export interface EncryptedEnvelope {
  v: 1;
  alg: 'AES-256-GCM';
  iv: string;
  ct: string;
}

const IDB_NAME = 'tc_pii_vault_v1';
const IDB_STORE = 'keys';
const KEY_ID = 'customer-pii-aes256';

let cachedKeyPromise: Promise<CryptoKey | null> | null = null;

export function isEncryptedEnvelope(value: unknown): value is EncryptedEnvelope {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<EncryptedEnvelope>;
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

function readKeyFromDb(db: IDBDatabase): Promise<CryptoKey | null> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(KEY_ID);
    req.onsuccess = () => resolve((req.result as CryptoKey | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

function writeKeyToDb(db: IDBDatabase, key: CryptoKey): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(key, KEY_ID);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getOrCreateVaultKey(): Promise<CryptoKey | null> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) return null;

  if (!cachedKeyPromise) {
    cachedKeyPromise = (async () => {
      try {
        if ('indexedDB' in window) {
          const db = await openVaultDb();
          const existing = await readKeyFromDb(db);
          if (existing) return existing;

          const generated = await window.crypto.subtle.generateKey(
            { name: 'AES-GCM', length: 256 },
            false, // non-extractable
            ['encrypt', 'decrypt']
          );
          await writeKeyToDb(db, generated);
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

  return cachedKeyPromise;
}

export async function encryptSensitiveJson<T>(data: T): Promise<EncryptedEnvelope | null> {
  const key = await getOrCreateVaultKey();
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

export async function decryptSensitiveJson<T>(
  envelope: EncryptedEnvelope
): Promise<T | null> {
  const key = await getOrCreateVaultKey();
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
