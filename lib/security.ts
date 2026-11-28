import crypto from 'crypto';
import type { NextRequest } from 'next/server';

interface RateLimitBucket {
  timestamps: number[];
}

interface SecurityGlobalState {
  csrfSecret: Buffer;
  rateBuckets: Map<string, RateLimitBucket>;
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
    };
  }
  return globalForSecurity.__tcSecurityState;
}

/**
 * Extracts a normalized client identifier for per-IP rate limiting.
 */
export function getClientIdentifier(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const firstIp = forwarded.split(',')[0]?.trim();
    if (firstIp) return firstIp;
  }
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'local-client';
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
 * to defend mutating API routes against cross-site request forgery.
 */
export function verifySameOrigin(req: NextRequest): boolean {
  const hostHeader = (
    req.headers.get('x-forwarded-host') ||
    req.headers.get('host') ||
    ''
  )
    .split(',')[0]
    ?.trim()
    .toLowerCase();

  const origin = req.headers.get('origin')?.trim();
  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      return Boolean(hostHeader && originHost === hostHeader);
    } catch {
      return false;
    }
  }

  const referer = req.headers.get('referer')?.trim();
  if (referer) {
    try {
      const refererHost = new URL(referer).host.toLowerCase();
      return Boolean(hostHeader && refererHost === hostHeader);
    } catch {
      return false;
    }
  }

  // Require explicit X-Requested-With fallback if neither Origin nor Referer is sent
  return req.headers.get('x-requested-with') === 'XMLHttpRequest';
}

/**
 * Neutralizes spreadsheet formula injection prefixes and escapes CSV quotes.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = String(value ?? '');
  const sanitized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${sanitized.replace(/"/g, '""')}"`;
}
