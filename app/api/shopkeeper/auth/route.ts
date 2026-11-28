import { NextRequest, NextResponse } from 'next/server';
import {
  claimInitialPasscode,
  getAuthMode,
  issueSessionToken,
  verifyPasscode,
  verifySessionToken,
} from '@/lib/shopkeeper-auth';
import {
  checkRateLimit,
  getClientIdentifier,
  issueCsrfToken,
  verifyCsrfToken,
  verifySameOrigin,
} from '@/lib/security';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, max-age=0',
};

const MAX_AUTH_BODY_BYTES = 4096;

function extractBearerToken(req: NextRequest): string | null {
  const auth = req.headers.get('authorization');
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim();
}

export async function GET(req: NextRequest) {
  const ip = getClientIdentifier(req);
  const limit = checkRateLimit(`shopkeeper-get:${ip}`, 60, 60_000);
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
  const token = extractBearerToken(req);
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
      { error: 'Security verification expired. Please refresh the portal and try again.' },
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

  // 4. Sliding-window rate limit against brute-force attempts (10 attempts / 5 min per client)
  const ip = getClientIdentifier(req);
  const limit = checkRateLimit(`shopkeeper-post:${ip}`, 10, 5 * 60_000);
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
    const body = (await req.json()) as {
      action?: string;
      passcode?: string;
    };
    const action = typeof body.action === 'string' ? body.action : '';
    const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';

    if (action === 'setup') {
      if (getAuthMode() !== 'setup') {
        return NextResponse.json(
          { error: 'Shopkeeper passcode is already configured.' },
          { status: 409, headers: NO_STORE_HEADERS }
        );
      }
      if (passcode.length < 6 || passcode.length > 64) {
        return NextResponse.json(
          { error: 'Please choose a passcode between 6 and 64 characters.' },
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
      const token = issueSessionToken();
      const nextCsrf = issueCsrfToken();
      return NextResponse.json(
        { authenticated: true, mode: 'claimed', token, csrfToken: nextCsrf },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (action === 'login') {
      if (getAuthMode() === 'setup') {
        return NextResponse.json(
          { error: 'Please complete first-time shopkeeper passcode setup first.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      if (!passcode || !verifyPasscode(passcode)) {
        return NextResponse.json(
          { error: 'Incorrect passcode. Please try again.' },
          {
            status: 401,
            headers: {
              ...NO_STORE_HEADERS,
              'X-RateLimit-Remaining': String(limit.remaining),
            },
          }
        );
      }
      const token = issueSessionToken();
      const nextCsrf = issueCsrfToken();
      return NextResponse.json(
        { authenticated: true, mode: getAuthMode(), token, csrfToken: nextCsrf },
        { headers: NO_STORE_HEADERS }
      );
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
