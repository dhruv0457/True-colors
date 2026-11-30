import { NextRequest, NextResponse } from 'next/server';
import { SHOPKEEPER_COOKIE_NAME, verifySessionToken } from '@/lib/shopkeeper-auth';
import { checkRateLimit, getClientIdentifier, verifySameOrigin } from '@/lib/security';
import { validateAndSanitizeIncomingOrder } from '@/lib/order-validation';
import { createServerOrder, listServerOrders } from '@/lib/server-order-hub';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, max-age=0',
};

const MAX_ORDER_BODY_BYTES = 260_000;

function extractSessionToken(req: NextRequest): string | null {
  const auth = req.headers.get('authorization');
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return req.cookies.get(SHOPKEEPER_COOKIE_NAME)?.value?.trim() || null;
}

/**
 * GET /api/orders — Shopkeeper-only full order list (contains customer delivery PII).
 */
export async function GET(req: NextRequest) {
  const token = extractSessionToken(req);
  if (!verifySessionToken(token)) {
    return NextResponse.json(
      { error: 'Shopkeeper authentication required.' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const ip = getClientIdentifier(req);
  const limit = checkRateLimit(`orders-get:${ip}`, 180, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many requests.' },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          'Retry-After': String(limit.retryAfterSeconds),
        },
      }
    );
  }

  return NextResponse.json(
    {
      orders: listServerOrders(),
      serverTime: Date.now(),
    },
    { headers: NO_STORE_HEADERS }
  );
}

/**
 * POST /api/orders — Customer checkout endpoint (works across all browsers & devices).
 * Validates payload server-side, stores it, and immediately pushes a live SSE event to /shopkeeper.
 */
export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json(
      { error: 'Cross-origin request rejected.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const contentType = req.headers.get('content-type')?.toLowerCase() ?? '';
  if (!contentType.includes('application/json')) {
    return NextResponse.json(
      { error: 'Expected application/json payload.' },
      { status: 415, headers: NO_STORE_HEADERS }
    );
  }

  const contentLength = Number(req.headers.get('content-length') ?? '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_ORDER_BODY_BYTES) {
    return NextResponse.json(
      { error: 'Order payload is too large.' },
      { status: 413, headers: NO_STORE_HEADERS }
    );
  }

  const ip = getClientIdentifier(req);
  const limit = checkRateLimit(`orders-post:${ip}`, 30, 5 * 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many orders submitted from this connection. Please wait a moment.' },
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
    const raw = (await req.json()) as unknown;
    const validated = validateAndSanitizeIncomingOrder(raw);
    if (!validated.valid || !validated.order) {
      return NextResponse.json(
        { error: validated.error || 'Invalid order details.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { order, isNew } = createServerOrder(validated.order);
    return NextResponse.json(
      {
        ok: true,
        isNew,
        order,
        serverTime: Date.now(),
      },
      { status: isNew ? 201 : 200, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: 'Could not process order payload.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
}
