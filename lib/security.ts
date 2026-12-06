import crypto from 'crypto';
import type { NextRequest } from 'next/server';
import { isAllowedRequestOrigin, resolveTrustedClientIp } from './site-url';

interface RateLimitBucket {
  timestamps: number[];
}

interface AuthFailureRecord {
  count: number;
  lockedUntil: number;
  lastAttemptAt: number;
}

interface SecurityGlobalState {
  csrfSecret: Buffer;
  rateBuckets: Map<string, RateLimitBucket>;
  replayNonces: Map<string, number>;
  authFailures: Map<string, AuthFailureRecord>;
}

const globalForSecurity = globalThis as unknown as {
  __tcSecurityState?: SecurityGlobalState;
};

function getSecurityState(): SecurityGlobalState {
  if (!globalForSecurity.__tcSecurityState) {
    const envSecret = process.env.SESSION_SECRET?.trim();
    globalForSecurity.__tcSecurityState = {
      csrfSecret: envSecret
        ? crypto.createHash('sha256').update(`csrf:${envSecret}`).digest()
        : crypto.randomBytes(32),
      rateBuckets: new Map<string, RateLimitBucket>(),
      replayNonces: new Map<string, number>(),
      authFailures: new Map<string, AuthFailureRecord>(),
    };
  }
  return globalForSecurity.__tcSecurityState;
}

/**
 * Extracts a normalized client identifier for per-IP rate limiting across
 * Cloudflare, Vercel, Netlify, Fly.io, and standard reverse proxies.
 */
export function getClientIdentifier(req: NextRequest): string {
  return resolveTrustedClientIp(req.headers);
}

/**
 * Sliding-window in-memory rate limiter with automatic stale bucket cleanup.
 */
export function checkRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const state = getSecurityState();
  const now = Date.now();
  const cutoff = now - windowMs;

  // Periodic lightweight cleanup to keep memory bounded
  if (state.rateBuckets.size > 500) {
    for (const [key, bucket] of state.rateBuckets.entries()) {
      const fresh = bucket.timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) {
        state.rateBuckets.delete(key);
      } else {
        bucket.timestamps = fresh;
      }
    }
  }

  const existing = state.rateBuckets.get(bucketKey) ?? { timestamps: [] };
  const recent = existing.timestamps.filter((t) => t > cutoff);

  if (recent.length >= maxRequests) {
    const oldestInWindow = recent[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldestInWindow + windowMs - now) / 1000));
    existing.timestamps = recent;
    state.rateBuckets.set(bucketKey, existing);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  recent.push(now);
  existing.timestamps = recent;
  state.rateBuckets.set(bucketKey, existing);
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - recent.length),
    retryAfterSeconds: 0,
  };
}

const CSRF_TTL_MS = 1000 * 60 * 60 * 2; // 2 hours

/**
 * Issues an HMAC-SHA256 signed stateless CSRF token bound to a short expiration window.
 */
export function issueCsrfToken(): string {
  const state = getSecurityState();
  const exp = Date.now() + CSRF_TTL_MS;
  const nonce = crypto.randomBytes(16).toString('hex');
  const payload = Buffer.from(JSON.stringify({ exp, nonce })).toString('base64url');
  const sig = crypto
    .createHmac('sha256', state.csrfSecret)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

/**
 * Verifies an HMAC-SHA256 signed CSRF token using timing-safe comparison.
 */
export function verifyCsrfToken(token: string | null | undefined): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  const state = getSecurityState();
  const expectedSig = crypto
    .createHmac('sha256', state.csrfSecret)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      exp?: number;
    };
    return typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

/**
 * Verifies same-origin request headers (Origin / Referer vs Host / X-Forwarded-Host)
 * and optional ALLOWED_ORIGINS allowlist to defend mutating API routes against CSRF.
 */
export function verifySameOrigin(req: NextRequest): boolean {
  return isAllowedRequestOrigin(req.headers);
}

/**
 * Neutralizes spreadsheet formula injection prefixes and escapes CSV quotes.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = String(value ?? '');
  const sanitized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${sanitized.replace(/"/g, '""')}"`;
}

/**
 * Single-use anti-replay nonce registry with automatic TTL expiration cleanup.
 * Returns true if the nonce is fresh and recorded; false if already consumed (replay attempt).
 */
export function consumeReplayNonce(nonceKey: string, ttlMs = 10 * 60_000): boolean {
  if (!nonceKey || nonceKey.length > 256) return false;
  const state = getSecurityState();
  const now = Date.now();

  if (state.replayNonces.size > 1000) {
    for (const [k, exp] of state.replayNonces.entries()) {
      if (exp <= now) state.replayNonces.delete(k);
    }
  }

  const existingExp = state.replayNonces.get(nonceKey);
  if (existingExp && existingExp > now) {
    return false;
  }

  state.replayNonces.set(nonceKey, now + ttlMs);
  return true;
}

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Recursively clones plain JSON objects while stripping prototype-pollution keys.
 */
export function stripDangerousKeys<T>(input: T, depth = 0): T {
  if (depth > 16 || input === null || typeof input !== 'object') {
    return input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => stripDangerousKeys(item, depth + 1)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (DANGEROUS_KEYS.has(k)) continue;
    out[k] = stripDangerousKeys(v, depth + 1);
  }
  return out as T;
}

/**
 * Strips null bytes and non-printable control characters from untrusted user text.
 */
export function sanitizePlainText(input: unknown, maxLength = 500): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Progressive brute-force lockout protection:
 * Locks client key for 30s after 5 failed attempts, doubling up to 15 minutes.
 */
export function getAuthLockoutSeconds(bucketKey: string): number {
  const state = getSecurityState();
  const record = state.authFailures.get(bucketKey);
  if (!record) return 0;
  const remainingMs = record.lockedUntil - Date.now();
  if (remainingMs <= 0) {
    if (Date.now() - record.lastAttemptAt > 30 * 60_000) {
      state.authFailures.delete(bucketKey);
    }
    return 0;
  }
  return Math.max(1, Math.ceil(remainingMs / 1000));
}

export function recordAuthFailure(bucketKey: string): {
  attempts: number;
  lockoutSeconds: number;
} {
  const state = getSecurityState();
  const now = Date.now();
  if (state.authFailures.size > 500) {
    for (const [k, rec] of state.authFailures.entries()) {
      if (now - rec.lastAttemptAt > 30 * 60_000) state.authFailures.delete(k);
    }
  }
  const prev = state.authFailures.get(bucketKey);
  const count = prev && now - prev.lastAttemptAt < 15 * 60_000 ? prev.count + 1 : 1;
  let lockedUntil = 0;
  if (count >= 5) {
    const exponent = Math.min(5, count - 5);
    const lockMs = Math.min(15 * 60_000, 30_000 * Math.pow(2, exponent));
    lockedUntil = now + lockMs;
  }
  state.authFailures.set(bucketKey, { count, lockedUntil, lastAttemptAt: now });
  return {
    attempts: count,
    lockoutSeconds: lockedUntil > now ? Math.ceil((lockedUntil - now) / 1000) : 0,
  };
}

export function clearAuthFailures(bucketKey: string): void {
  const state = getSecurityState();
  state.authFailures.delete(bucketKey);
}

