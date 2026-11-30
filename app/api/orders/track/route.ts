import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientIdentifier } from '@/lib/security';
import { getServerOrderById } from '@/lib/server-order-hub';
import { toPublicTrackingSnapshot } from '@/lib/order-validation';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const VALID_ORDER_ID = /^[a-zA-Z0-9_-]{4,64}$/;

/**
 * GET /api/orders/track?orderId=TC-STN-1234
 * Public order tracking lookup returning PII-masked live order status, ETA, and items.
 */
export async function GET(req: NextRequest) {
  const ip = getClientIdentifier(req);
  const limit = checkRateLimit(`orders-track:${ip}`, 120, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many tracking requests. Please wait a moment.' },
      {
        status: 429,
        headers: {
          'Cache-Control': 'no-store, max-age=0',
          'Retry-After': String(limit.retryAfterSeconds),
        },
      }
    );
  }

  const rawId = req.nextUrl.searchParams.get('orderId')?.trim().replace(/^#/, '') ?? '';
  if (!VALID_ORDER_ID.test(rawId)) {
    return NextResponse.json(
      { error: 'Please provide a valid Order ID.' },
      { status: 400, headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  }

  const found = getServerOrderById(rawId);
  if (!found) {
    return NextResponse.json(
      { found: false, order: null },
      { status: 404, headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  }

  return NextResponse.json(
    {
      found: true,
      order: toPublicTrackingSnapshot(found),
      serverTime: Date.now(),
    },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } }
  );
}
