/**
 * Shared NIST FIPS 203 Post-Quantum Hybrid Encryption Protocol
 * Cipher Suite: ML-KEM-768 (Key Encapsulation) + HKDF-SHA-512 + AES-256-GCM (AEAD)
 *
 * Works identically in Node.js (server) and Web Crypto (browser) with zero platform-specific imports.
 */

export const PQC_CIPHER_SUITE = 'ML-KEM-768+HKDF-SHA-512+AES-256-GCM' as const;
export const PQC_PROTOCOL_VERSION = 1 as const;
export const PQC_MAX_CLOCK_SKEW_MS = 5 * 60 * 1000; // ±5 minutes anti-replay freshness window
export const PQC_HKDF_INFO_PREFIX = 'truecolors-pqc-v1:';

export type PqcEnvelopePurpose = 'order-submit' | 'shopkeeper-auth' | 'store-mutation';

export interface PqcPublicKeyBundle {
  v: typeof PQC_PROTOCOL_VERSION;
  alg: typeof PQC_CIPHER_SUITE;
  keyId: string;
  publicKeyB64: string;
  fingerprint: string;
  issuedAt: number;
  expiresAt: number;
}

export interface PqcEnvelope {
  v: typeof PQC_PROTOCOL_VERSION;
  alg: typeof PQC_CIPHER_SUITE;
  purpose: PqcEnvelopePurpose;
  keyId: string;
  kemCiphertext: string; // base64url (1088 bytes for ML-KEM-768)
  iv: string; // base64url (12 bytes for AES-256-GCM)
  ciphertext: string; // base64url (encrypted payload)
  authTag: string; // base64url (16 bytes GCM tag)
  nonce: string; // base64url (16 bytes single-use anti-replay nonce)
  timestamp: number; // Unix epoch ms
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  if (typeof window === 'undefined' && typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64url');
  }
  const chunks: string[] = [];
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.byteLength; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    chunks.push(String.fromCharCode(...slice));
  }
  return btoa(chunks.join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(input: string): Uint8Array {
  if (typeof window === 'undefined' && typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(input, 'base64url'));
  }
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function buildPqcHkdfInfo(purpose: PqcEnvelopePurpose, keyId: string): Uint8Array {
  return new TextEncoder().encode(`${PQC_HKDF_INFO_PREFIX}${purpose}:${keyId}`);
}

export function buildPqcAad(params: {
  purpose: PqcEnvelopePurpose;
  keyId: string;
  nonce: string;
  timestamp: number;
}): Uint8Array {
  return new TextEncoder().encode(
    `${PQC_CIPHER_SUITE}|v${PQC_PROTOCOL_VERSION}|${params.purpose}|${params.keyId}|${params.nonce}|${params.timestamp}`
  );
}

const VALID_PURPOSES = new Set<string>(['order-submit', 'shopkeeper-auth', 'store-mutation']);

export function isPqcEnvelope(value: unknown): value is PqcEnvelope {
  if (!value || typeof value !== 'object') return false;
  const e = value as Partial<PqcEnvelope>;
  return (
    e.v === PQC_PROTOCOL_VERSION &&
    e.alg === PQC_CIPHER_SUITE &&
    typeof e.purpose === 'string' &&
    VALID_PURPOSES.has(e.purpose) &&
    typeof e.keyId === 'string' &&
    e.keyId.length >= 8 &&
    e.keyId.length <= 64 &&
    typeof e.kemCiphertext === 'string' &&
    e.kemCiphertext.length >= 1000 &&
    e.kemCiphertext.length <= 2500 &&
    typeof e.iv === 'string' &&
    e.iv.length >= 12 &&
    e.iv.length <= 32 &&
    typeof e.ciphertext === 'string' &&
    e.ciphertext.length >= 4 &&
    e.ciphertext.length <= 400_000 &&
    typeof e.authTag === 'string' &&
    e.authTag.length >= 16 &&
    e.authTag.length <= 32 &&
    typeof e.nonce === 'string' &&
    e.nonce.length >= 16 &&
    e.nonce.length <= 64 &&
    typeof e.timestamp === 'number' &&
    Number.isFinite(e.timestamp)
  );
}
