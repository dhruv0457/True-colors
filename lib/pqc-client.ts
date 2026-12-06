'use client';

import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';
import {
  PQC_CIPHER_SUITE,
  PQC_PROTOCOL_VERSION,
  base64UrlToBytes,
  buildPqcAad,
  buildPqcHkdfInfo,
  bytesToBase64Url,
  type PqcEnvelope,
  type PqcEnvelopePurpose,
  type PqcPublicKeyBundle,
} from './pqc-protocol';

interface CachedHandshake {
  bundle: PqcPublicKeyBundle;
  csrfToken: string;
  fetchedAt: number;
}

let cachedHandshake: CachedHandshake | null = null;
let inFlightHandshake: Promise<CachedHandshake | null> | null = null;

/**
 * Fetches and caches the server's active ML-KEM-768 public key bundle and CSRF token.
 */
export async function fetchPqcHandshake(force = false): Promise<CachedHandshake | null> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) return null;

  const now = Date.now();
  if (
    !force &&
    cachedHandshake &&
    now < cachedHandshake.bundle.expiresAt - 60_000 &&
    now - cachedHandshake.fetchedAt < 15 * 60_000
  ) {
    return cachedHandshake;
  }

  if (inFlightHandshake && !force) {
    return inFlightHandshake;
  }

  inFlightHandshake = (async () => {
    try {
      const res = await fetch('/api/security/pqc-handshake', {
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin',
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        bundle?: PqcPublicKeyBundle;
        csrfToken?: string;
      };
      if (!data.bundle?.publicKeyB64 || !data.bundle?.keyId) return null;
      cachedHandshake = {
        bundle: data.bundle,
        csrfToken: typeof data.csrfToken === 'string' ? data.csrfToken : '',
        fetchedAt: Date.now(),
      };
      return cachedHandshake;
    } catch {
      return null;
    } finally {
      inFlightHandshake = null;
    }
  })();

  return inFlightHandshake;
}

export function clearCachedPqcHandshake(): void {
  cachedHandshake = null;
}

/**
 * Encapsulates a fresh post-quantum shared secret using NIST FIPS 203 ML-KEM-768,
 * derives a 256-bit AES-GCM key via Web Crypto HKDF-SHA-512, and seals the payload
 * with authenticated encryption (AEAD) + single-use anti-replay nonce.
 */
export async function sealPayloadWithPqc<T>(
  payload: T,
  purpose: PqcEnvelopePurpose,
  forceRefreshKey = false
): Promise<{ envelope: PqcEnvelope; csrfToken: string } | null> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) return null;

  const handshake = await fetchPqcHandshake(forceRefreshKey);
  if (!handshake) return null;

  try {
    const publicKey = base64UrlToBytes(handshake.bundle.publicKeyB64);
    const { cipherText: kemCiphertext, sharedSecret } = ml_kem768.encapsulate(publicKey);

    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const nonceBytes = window.crypto.getRandomValues(new Uint8Array(16));
    const nonce = bytesToBase64Url(nonceBytes);
    const timestamp = Date.now();

    const ikm = await window.crypto.subtle.importKey(
      'raw',
      new Uint8Array(sharedSecret),
      'HKDF',
      false,
      ['deriveKey']
    );

    const info = buildPqcHkdfInfo(purpose, handshake.bundle.keyId);
    const aesKey = await window.crypto.subtle.deriveKey(
      {
        name: 'HKDF',
        hash: 'SHA-512',
        salt: new Uint8Array(nonceBytes),
        info: new Uint8Array(info),
      },
      ikm,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt']
    );

    const aad = buildPqcAad({
      purpose,
      keyId: handshake.bundle.keyId,
      nonce,
      timestamp,
    });
    const encoded = new TextEncoder().encode(JSON.stringify(payload));
    const sealedBuf = await window.crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: new Uint8Array(iv),
        additionalData: new Uint8Array(aad),
        tagLength: 128,
      },
      aesKey,
      encoded
    );

    const sealedBytes = new Uint8Array(sealedBuf);
    // Web Crypto appends the 16-byte GCM authentication tag at the end of ciphertext
    const ciphertextBytes = sealedBytes.subarray(0, sealedBytes.byteLength - 16);
    const authTagBytes = sealedBytes.subarray(sealedBytes.byteLength - 16);

    const envelope: PqcEnvelope = {
      v: PQC_PROTOCOL_VERSION,
      alg: PQC_CIPHER_SUITE,
      purpose,
      keyId: handshake.bundle.keyId,
      kemCiphertext: bytesToBase64Url(kemCiphertext),
      iv: bytesToBase64Url(iv),
      ciphertext: bytesToBase64Url(ciphertextBytes),
      authTag: bytesToBase64Url(authTagBytes),
      nonce,
      timestamp,
    };

    return { envelope, csrfToken: handshake.csrfToken };
  } catch (err) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('[PQC] Envelope sealing error:', err instanceof Error ? err.message : err);
    }
    return null;
  }
}
