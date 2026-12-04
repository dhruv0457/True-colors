import { NextRequest, NextResponse } from 'next/server';
import { SHOPKEEPER_COOKIE_NAME, verifySessionToken } from '@/lib/shopkeeper-auth';
import {
  checkRateLimit,
  getClientIdentifier,
  verifyCsrfToken,
  verifySameOrigin,
} from '@/lib/security';
import {
  applyOrderShopkeeperAction,
  validatePriceAdjustment,
  type ShopkeeperOrderAction,
} from '@/lib/shopkeeper-commerce';
import { getServerOrderById, updateServerOrder } from '@/lib/server-order-hub';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, max-age=0',
};

const VALID_ORDER_ID = /^[a-zA-Z0-9_-]{4,64}$/;
const VALID_ACTION_TYPES = new Set<ShopkeeperOrderAction['type']>([
  'verify-payment',
  'reject-payment',
  'confirm-order',
  'set-delivery-time',
  'set-stage',
  'cancel-order',
  'restore-order',
  'adjust-price',
]);

function extractSessionToken(req: NextRequest): string | null {
  const auth = req.headers.get('authorization');
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return req.cookies.get(SHOPKEEPER_COOKIE_NAME)?.value?.trim() || null;
}

/**
 * PATCH /api/orders/[orderId] — Authenticated shopkeeper order state mutation.
 * Confirms, cancels, verifies payment, or updates delivery time and broadcasts live via SSE.
 */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json(
      { error: 'Cross-origin request rejected.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const token = extractSessionToken(req);
  if (!verifySessionToken(token)) {
    return NextResponse.json(
      { error: 'Shopkeeper authentication required.' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const csrfHeader = req.headers.get('x-csrf-token');
  if (!verifyCsrfToken(csrfHeader)) {
    return NextResponse.json(
      { error: 'Security token expired. Please refresh and try again.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const ip = getClientIdentifier(req);
  const limit = checkRateLimit(`orders-patch:${ip}`, 120, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many updates. Please wait a moment.' },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          'Retry-After': String(limit.retryAfterSeconds),
        },
      }
    );
  }

  const { orderId } = await context.params;
  if (!orderId || !VALID_ORDER_ID.test(orderId)) {
    return NextResponse.json(
      { error: 'Invalid order ID.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const body = (await req.json()) as { action?: ShopkeeperOrderAction };
    const action = body?.action;
    if (!action || typeof action !== 'object' || !VALID_ACTION_TYPES.has(action.type)) {
      return NextResponse.json(
        { error: 'Invalid order action.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (action.type === 'adjust-price') {
      const existing = getServerOrderById(orderId);
      if (!existing) {
        return NextResponse.json(
          { error: 'Order not found on server.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }
      const check = validatePriceAdjustment(existing, Number(action.newTotal));
      if (!check.valid) {
        return NextResponse.json(
          { error: check.error || 'New price cannot exceed original order total.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
    }

    const updated = updateServerOrder(orderId, (prev) =>
      applyOrderShopkeeperAction(prev, action)
    );
    if (!updated) {
      return NextResponse.json(
        { error: 'Order not found on server.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        order: updated,
        serverTime: Date.now(),
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: 'Invalid update payload.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
}
