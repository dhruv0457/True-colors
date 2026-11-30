import { NextRequest, NextResponse } from 'next/server';
import { SHOPKEEPER_COOKIE_NAME, verifySessionToken } from '@/lib/shopkeeper-auth';
import {
  checkRateLimit,
  getClientIdentifier,
  verifyCsrfToken,
  verifySameOrigin,
} from '@/lib/security';
import {
  getCachedStoreState,
  updateSharedStoreState,
  type SharedStoreStatePayload,
} from '@/lib/server-order-hub';
import { sanitizeVisualEditsDocument } from '@/lib/visual-editor-model';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAX_STORE_BODY_BYTES = 1_500_000;

function extractSessionToken(req: NextRequest): string | null {
  const auth = req.headers.get('authorization');
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return req.cookies.get(SHOPKEEPER_COOKIE_NAME)?.value?.trim() || null;
}

/**
 * GET /api/store-state — Ultra-fast public storefront catalog/design/visual-edits endpoint.
 * Serves pre-serialized JSON from memory with ETag 304 + CDN stale-while-revalidate headers
 * so 10,000–100,000+ concurrent shoppers load instantly without taxing the server.
 */
export async function GET(req: NextRequest) {
  const { json, etag } = getCachedStoreState();
  const ifNoneMatch = req.headers.get('if-none-match');
  const cacheHeaders = {
    'Content-Type': 'application/json; charset=utf-8',
    ETag: etag,
    'Cache-Control': 'public, max-age=5, stale-while-revalidate=120',
  };

  if (ifNoneMatch && ifNoneMatch === etag) {
    return new Response(null, { status: 304, headers: cacheHeaders });
  }

  return new Response(json, { status: 200, headers: cacheHeaders });
}

/**
 * PUT /api/store-state — Authenticated shopkeeper endpoint to publish catalog, prices,
 * reviews, store settings, and visual design edits across all browsers.
 */
export async function PUT(req: NextRequest) {
  const noStore = { 'Cache-Control': 'no-store, max-age=0' };

  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403, headers: noStore });
  }

  const token = extractSessionToken(req);
  if (!verifySessionToken(token)) {
    return NextResponse.json({ error: 'Shopkeeper authentication required.' }, { status: 401, headers: noStore });
  }

  const csrfHeader = req.headers.get('x-csrf-token');
  if (!verifyCsrfToken(csrfHeader)) {
    return NextResponse.json({ error: 'Security verification expired.' }, { status: 403, headers: noStore });
  }

  const ip = getClientIdentifier(req);
  const limit = checkRateLimit(`store-state-put:${ip}`, 60, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many save requests.' },
      { status: 429, headers: { ...noStore, 'Retry-After': String(limit.retryAfterSeconds) } }
    );
  }

  const contentLength = Number(req.headers.get('content-length') ?? '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_STORE_BODY_BYTES) {
    return NextResponse.json({ error: 'Store payload exceeds size limit.' }, { status: 413, headers: noStore });
  }

  try {
    const body = (await req.json()) as Partial<SharedStoreStatePayload>;
    const patch: Partial<Pick<SharedStoreStatePayload, 'catalog' | 'design' | 'visualEdits'>> = {};

    if (Array.isArray(body.catalog) && body.catalog.length > 0 && body.catalog.length <= 500) {
      patch.catalog = body.catalog;
    }
    if (body.design && typeof body.design === 'object' && !Array.isArray(body.design)) {
      patch.design = body.design;
    }
    if (body.visualEdits !== undefined) {
      patch.visualEdits = sanitizeVisualEditsDocument(body.visualEdits);
    }

    const updated = updateSharedStoreState(patch);
    return NextResponse.json(
      { ok: true, version: updated.state.version, updatedAt: updated.state.updatedAt },
      { headers: noStore }
    );
  } catch {
    return NextResponse.json({ error: 'Invalid store state payload.' }, { status: 400, headers: noStore });
  }
}
