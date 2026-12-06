import { NextRequest, NextResponse } from 'next/server';
import {
  SHOPKEEPER_COOKIE_NAME,
  SHOPKEEPER_SESSION_TTL_SECONDS,
  claimInitialPasscode,
  getAuthMode,
  issueSessionToken,
  updateClaimedPasscode,
  verifyPasscode,
  verifySessionToken,
} from '@/lib/shopkeeper-auth';
import {
  checkRateLimit,
  clearAuthFailures,
  getAuthLockoutSeconds,
  getClientIdentifier,
  issueCsrfToken,
  recordAuthFailure,
  stripDangerousKeys,
  verifyCsrfToken,
  verifySameOrigin,
} from '@/lib/security';
import { openPqcEnvelope } from '@/lib/pqc-server';
import { isPqcEnvelope } from '@/lib/pqc-protocol';
import { validatePasscodeInput } from '@/lib/shopkeeper-commerce';
import { isSecureProxyRequest } from '@/lib/site-url';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, max-age=0',
};

const MAX_AUTH_BODY_BYTES = 16_384;

function extractBearerToken(req: NextRequest): string | null {
  const auth = req.headers.get('authorization');
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim();
}

function extractSessionToken(req: NextRequest): string | null {
  const bearer = extractBearerToken(req);
  if (bearer) return bearer;
  const cookieVal = req.cookies.get(SHOPKEEPER_COOKIE_NAME)?.value?.trim();
  return cookieVal || null;
}

function isSecureRequest(req: NextRequest): boolean {
  return isSecureProxyRequest(req.headers, req.url);
}

/**
 * Sets an HttpOnly session cookie compatible with both HTTPS embedded iframes
 * (SameSite=None; Secure; Partitioned) and local HTTP dev (SameSite=Lax).
 */
function attachSessionCookie(res: NextResponse, req: NextRequest, token: string): void {
  const secure = isSecureRequest(req);
  const parts = [
    `${SHOPKEEPER_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${SHOPKEEPER_SESSION_TTL_SECONDS}`,
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.headers.append('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res: NextResponse, req: NextRequest): void {
  const secure = isSecureRequest(req);
  const parts = [
    `${SHOPKEEPER_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.headers.append('Set-Cookie', parts.join('; '));
}

export async function GET(req: NextRequest) {
  const ip = getClientIdentifier(req);
  const limit = checkRateLimit(`shopkeeper-get:${ip}`, 90, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait a moment and try again.' },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          'Retry-After': String(limit.retryAfterSeconds),
        },
      }
    );
  }

  const mode = getAuthMode();
  const token = extractSessionToken(req);
  const authenticated = verifySessionToken(token);
  const csrfToken = issueCsrfToken();

  return NextResponse.json(
    {
      mode,
      authenticated,
      csrfToken,
    },
    {
      headers: {
        ...NO_STORE_HEADERS,
        'X-CSRF-Token': csrfToken,
      },
    }
  );
}

export async function POST(req: NextRequest) {
  // 1. Same-origin verification
  if (!verifySameOrigin(req)) {
    return NextResponse.json(
      { error: 'Cross-origin request rejected.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  // 2. Signed CSRF token validation
  const csrfHeader = req.headers.get('x-csrf-token');
  if (!verifyCsrfToken(csrfHeader)) {
    return NextResponse.json(
      { error: 'Security verification expired. Please refresh and try again.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  // 3. Content-Type & payload size guard
  const contentType = req.headers.get('content-type')?.toLowerCase() ?? '';
  if (!contentType.includes('application/json')) {
    return NextResponse.json(
      { error: 'Expected application/json request body.' },
      { status: 415, headers: NO_STORE_HEADERS }
    );
  }
  const contentLength = Number(req.headers.get('content-length') ?? '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_AUTH_BODY_BYTES) {
    return NextResponse.json(
      { error: 'Request payload is too large.' },
      { status: 413, headers: NO_STORE_HEADERS }
    );
  }

  // 4. Sliding-window rate limit + progressive lockout against brute-force attempts
  const ip = getClientIdentifier(req);
  const lockoutKey = `shopkeeper-lock:${ip}`;
  const lockoutSeconds = getAuthLockoutSeconds(lockoutKey);
  if (lockoutSeconds > 0) {
    return NextResponse.json(
      {
        error: `Account sign-in temporarily locked for ${lockoutSeconds}s due to repeated failed attempts.`,
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          'Retry-After': String(lockoutSeconds),
        },
      }
    );
  }

  const limit = checkRateLimit(`shopkeeper-post:${ip}`, 12, 5 * 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many sign-in attempts. Please wait ${limit.retryAfterSeconds} seconds before trying again.`,
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          'Retry-After': String(limit.retryAfterSeconds),
        },
      }
    );
  }

  try {
    const rawBody = stripDangerousKeys((await req.json()) as Record<string, unknown>);
    let body = rawBody as {
      action?: string;
      passcode?: string;
      newPasscode?: string;
    };
    let pqcVerified = false;

    if (rawBody && 'pqcEnvelope' in rawBody && isPqcEnvelope(rawBody.pqcEnvelope)) {
      const opened = openPqcEnvelope<{
        action?: string;
        passcode?: string;
        newPasscode?: string;
      }>(rawBody.pqcEnvelope, 'shopkeeper-auth');
      if (!opened.ok || !opened.data) {
        return NextResponse.json(
          { error: opened.error || 'Post-quantum verification failed. Please retry.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      body = opened.data;
      pqcVerified = true;
    }

    const action = typeof body.action === 'string' ? body.action : '';
    // Preserve exact characters: uppercase, lowercase, hyphens, spaces, and symbols
    const passcode = typeof body.passcode === 'string' ? body.passcode : '';

    if (action === 'setup') {
      if (getAuthMode() !== 'setup') {
        return NextResponse.json(
          { error: 'Shopkeeper passcode is already configured.' },
          { status: 409, headers: NO_STORE_HEADERS }
        );
      }
      const check = validatePasscodeInput(passcode, 'setup');
      if (!check.valid) {
        return NextResponse.json(
          { error: check.error || 'Invalid passcode.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const claimed = claimInitialPasscode(passcode);
      if (!claimed) {
        return NextResponse.json(
          { error: 'Setup is already locked.' },
          { status: 409, headers: NO_STORE_HEADERS }
        );
      }
      clearAuthFailures(lockoutKey);
      const token = issueSessionToken();
      const nextCsrf = issueCsrfToken();
      const res = NextResponse.json(
        { authenticated: true, mode: 'claimed', token, csrfToken: nextCsrf, pqcVerified },
        {
          headers: {
            ...NO_STORE_HEADERS,
            ...(pqcVerified ? { 'X-PQC-Verified': 'ML-KEM-768+AES-256-GCM' } : {}),
          },
        }
      );
      attachSessionCookie(res, req, token);
      return res;
    }

    if (action === 'login') {
      if (getAuthMode() === 'setup') {
        return NextResponse.json(
          { error: 'Please complete first-time shopkeeper passcode setup first.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const check = validatePasscodeInput(passcode, 'login');
      if (!check.valid || !verifyPasscode(passcode)) {
        const failInfo = recordAuthFailure(lockoutKey);
        return NextResponse.json(
          {
            error:
              failInfo.lockoutSeconds > 0
                ? `Too many incorrect attempts. Sign-in locked for ${failInfo.lockoutSeconds} seconds.`
                : 'Incorrect passcode. Check uppercase/lowercase letters or symbols and try again.',
          },
          {
            status: failInfo.lockoutSeconds > 0 ? 429 : 401,
            headers: {
              ...NO_STORE_HEADERS,
              'X-RateLimit-Remaining': String(limit.remaining),
              ...(failInfo.lockoutSeconds > 0
                ? { 'Retry-After': String(failInfo.lockoutSeconds) }
                : {}),
            },
          }
        );
      }
      clearAuthFailures(lockoutKey);
      const token = issueSessionToken();
      const nextCsrf = issueCsrfToken();
      const res = NextResponse.json(
        { authenticated: true, mode: getAuthMode(), token, csrfToken: nextCsrf, pqcVerified },
        {
          headers: {
            ...NO_STORE_HEADERS,
            ...(pqcVerified ? { 'X-PQC-Verified': 'ML-KEM-768+AES-256-GCM' } : {}),
          },
        }
      );
      attachSessionCookie(res, req, token);
      return res;
    }

    if (action === 'change-passcode') {
      const existingToken = extractSessionToken(req);
      if (!verifySessionToken(existingToken)) {
        return NextResponse.json(
          { error: 'Please sign in first to update the shopkeeper passcode.' },
          { status: 401, headers: NO_STORE_HEADERS }
        );
      }
      if (getAuthMode() === 'env') {
        return NextResponse.json(
          {
            error:
              'Passcode is managed via SHOPKEEPER_PASSCODE in Settings > Secrets and cannot be overwritten here.',
          },
          { status: 409, headers: NO_STORE_HEADERS }
        );
      }
      const nextPasscode = typeof body.newPasscode === 'string' ? body.newPasscode : '';
      const check = validatePasscodeInput(nextPasscode, 'setup');
      if (!check.valid) {
        return NextResponse.json(
          { error: check.error || 'Invalid new passcode.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const updated = updateClaimedPasscode(nextPasscode);
      if (!updated) {
        return NextResponse.json(
          { error: 'Could not update passcode.' },
          { status: 409, headers: NO_STORE_HEADERS }
        );
      }
      const token = issueSessionToken();
      const nextCsrf = issueCsrfToken();
      const res = NextResponse.json(
        { updated: true, authenticated: true, mode: 'claimed', token, csrfToken: nextCsrf },
        { headers: NO_STORE_HEADERS }
      );
      attachSessionCookie(res, req, token);
      return res;
    }

    return NextResponse.json(
      { error: 'Invalid auth action.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: 'Invalid request payload.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json(
      { error: 'Cross-origin request rejected.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }
  const csrfHeader = req.headers.get('x-csrf-token');
  if (!verifyCsrfToken(csrfHeader)) {
    return NextResponse.json(
      { error: 'Security verification expired. Please refresh and try again.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const nextCsrf = issueCsrfToken();
  const res = NextResponse.json(
    { authenticated: false, csrfToken: nextCsrf },
    { headers: NO_STORE_HEADERS }
  );
  clearSessionCookie(res, req);
  return res;
}
