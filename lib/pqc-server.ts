import crypto from 'crypto';
import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';
import {
  PQC_CIPHER_SUITE,
  PQC_MAX_CLOCK_SKEW_MS,
  PQC_PROTOCOL_VERSION,
  base64UrlToBytes,
  buildPqcAad,
  buildPqcHkdfInfo,
  bytesToBase64Url,
  isPqcEnvelope,
  type PqcEnvelope,
  type PqcEnvelopePurpose,
  type PqcPublicKeyBundle,
} from './pqc-protocol';
import { consumeReplayNonce, stripDangerousKeys } from './security';

interface StoredPqcKeyPair {
  keyId: string;
  publicKey: Uint8Array;
  secretKey: Uint8Array;
  fingerprint: string;
  issuedAt: number;
  expiresAt: number;
}

interface GlobalPqcState {
  current: StoredPqcKeyPair;
  previous: StoredPqcKeyPair | null;
}

const KEY_TTL_MS = 24 * 60 * 60 * 1000; // Rotate ML-KEM-768 keypair every 24h
const PREVIOUS_KEY_GRACE_MS = 60 * 60 * 1000; // Accept previous key for 1h during rotation

const globalForPqc = globalThis as unknown as {
  __tcPqcState?: GlobalPqcState;
};

function generateServerKeyPair(): StoredPqcKeyPair {
  const { publicKey, secretKey } = ml_kem768.keygen();
  const now = Date.now();
  const digest = crypto.createHash('sha256').update(publicKey).digest();
  const keyId = `mlkem768-${digest.subarray(0, 8).toString('hex')}`;
  const fingerprint = digest
    .subarray(0, 16)
    .toString('hex')
    .match(/.{1,4}/g)!
    .join(':')
    .toUpperCase();

  return {
    keyId,
    publicKey,
    secretKey,
    fingerprint,
    issuedAt: now,
    expiresAt: now + KEY_TTL_MS,
  };
}

function getPqcState(): GlobalPqcState {
  const now = Date.now();
  if (!globalForPqc.__tcPqcState) {
    globalForPqc.__tcPqcState = {
      current: generateServerKeyPair(),
      previous: null,
    };
    return globalForPqc.__tcPqcState;
  }

  const state = globalForPqc.__tcPqcState;
  if (now >= state.current.expiresAt) {
    state.previous = {
      ...state.current,
      expiresAt: now + PREVIOUS_KEY_GRACE_MS,
    };
    state.current = generateServerKeyPair();
  }
  if (state.previous && now >= state.previous.expiresAt) {
    state.previous = null;
  }
  return state;
}

/**
 * Returns the server's active NIST FIPS 203 ML-KEM-768 public key bundle for browser encapsulation.
 * Secret key material never leaves server memory.
 */
export function getServerPqcPublicBundle(): PqcPublicKeyBundle {
  const { current } = getPqcState();
  return {
    v: PQC_PROTOCOL_VERSION,
    alg: PQC_CIPHER_SUITE,
    keyId: current.keyId,
    publicKeyB64: bytesToBase64Url(current.publicKey),
    fingerprint: current.fingerprint,
    issuedAt: current.issuedAt,
    expiresAt: current.expiresAt,
  };
}

function deriveAes256KeyNode(
  sharedSecret: Uint8Array,
  nonceBytes: Uint8Array,
  purpose: PqcEnvelopePurpose,
  keyId: string
): Buffer {
  const info = buildPqcHkdfInfo(purpose, keyId);
  const derived = crypto.hkdfSync('sha512', sharedSecret, nonceBytes, info, 32);
  return Buffer.from(derived);
}

/**
 * Node-side helper to seal a JSON payload for a given ML-KEM-768 public key bundle.
 * Used by automated tests and server-to-server verification.
 */
export function sealPqcEnvelopeNode<T>(
  payload: T,
  bundle: PqcPublicKeyBundle,
  purpose: PqcEnvelopePurpose
): PqcEnvelope {
  const publicKey = base64UrlToBytes(bundle.publicKeyB64);
  const { cipherText: kemCiphertext, sharedSecret } = ml_kem768.encapsulate(publicKey);

  const iv = crypto.randomBytes(12);
  const nonceBytes = crypto.randomBytes(16);
  const nonce = bytesToBase64Url(nonceBytes);
  const timestamp = Date.now();

  const aesKey = deriveAes256KeyNode(sharedSecret, nonceBytes, purpose, bundle.keyId);
  const aad = buildPqcAad({ purpose, keyId: bundle.keyId, nonce, timestamp });

  const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv);
  cipher.setAAD(aad);
  const plainBuf = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plainBuf), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    v: PQC_PROTOCOL_VERSION,
    alg: PQC_CIPHER_SUITE,
    purpose,
    keyId: bundle.keyId,
    kemCiphertext: bytesToBase64Url(kemCiphertext),
    iv: bytesToBase64Url(iv),
    ciphertext: bytesToBase64Url(encrypted),
    authTag: bytesToBase64Url(authTag),
    nonce,
    timestamp,
  };
}

export interface PqcOpenResult<T> {
  ok: boolean;
  data?: T;
  keyId?: string;
  error?: string;
}

/**
 * Decapsulates and decrypts a client-submitted ML-KEM-768 + AES-256-GCM envelope.
 * Enforces purpose binding, timestamp freshness, single-use anti-replay nonce,
 * AEAD tag authentication, and prototype-pollution stripping.
 */
export function openPqcEnvelope<T>(
  candidate: unknown,
  expectedPurpose: PqcEnvelopePurpose
): PqcOpenResult<T> {
  if (!isPqcEnvelope(candidate)) {
    return { ok: false, error: 'Malformed post-quantum encrypted envelope.' };
  }

  if (candidate.purpose !== expectedPurpose) {
    return { ok: false, error: 'Encrypted envelope purpose mismatch.' };
  }

  const now = Date.now();
  if (Math.abs(now - candidate.timestamp) > PQC_MAX_CLOCK_SKEW_MS) {
    return { ok: false, error: 'Encrypted request expired. Please retry.' };
  }

  const replayKey = `pqc:${candidate.purpose}:${candidate.keyId}:${candidate.nonce}`;
  if (!consumeReplayNonce(replayKey, PQC_MAX_CLOCK_SKEW_MS * 2)) {
    return { ok: false, error: 'Duplicate or replayed encrypted request rejected.' };
  }

  const state = getPqcState();
  const keyPair =
    state.current.keyId === candidate.keyId
      ? state.current
      : state.previous && state.previous.keyId === candidate.keyId
        ? state.previous
        : null;

  if (!keyPair) {
    return { ok: false, error: 'Post-quantum session key rotated. Please retry.' };
  }

  try {
    const kemCt = base64UrlToBytes(candidate.kemCiphertext);
    const iv = base64UrlToBytes(candidate.iv);
    const ct = base64UrlToBytes(candidate.ciphertext);
    const authTag = base64UrlToBytes(candidate.authTag);
    const nonceBytes = base64UrlToBytes(candidate.nonce);

    if (kemCt.byteLength !== 1088 || iv.byteLength !== 12 || authTag.byteLength !== 16) {
      return { ok: false, error: 'Invalid post-quantum cryptographic parameter lengths.' };
    }

    const sharedSecret = ml_kem768.decapsulate(kemCt, keyPair.secretKey);
    const aesKey = deriveAes256KeyNode(sharedSecret, nonceBytes, expectedPurpose, candidate.keyId);
    const aad = buildPqcAad({
      purpose: expectedPurpose,
      keyId: candidate.keyId,
      nonce: candidate.nonce,
      timestamp: candidate.timestamp,
    });

    const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, iv);
    decipher.setAAD(aad);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(decrypted) as T;
    return {
      ok: true,
      data: stripDangerousKeys(parsed),
      keyId: candidate.keyId,
    };
  } catch {
    return { ok: false, error: 'Post-quantum decryption or integrity verification failed.' };
  }
}
