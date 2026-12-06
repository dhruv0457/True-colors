import { NextRequest, NextResponse } from 'next/server';
import { getServerPqcPublicBundle } from '@/lib/pqc-server';
import { checkRateLimit, getClientIdentifier, issueCsrfToken } from '@/lib/security';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, max-age=0',
  'X-PQC-Suite': 'ML-KEM-768+HKDF-SHA-512+AES-256-GCM',
};

/**
 * GET /api/security/pqc-handshake
 * Publishes the server's active NIST FIPS 203 ML-KEM-768 public key bundle
 * and issues a fresh signed CSRF token for post-quantum encrypted client requests.
 */
export async function GET(req: NextRequest) {
  const ip = getClientIdentifier(req);
  const limit = checkRateLimit(`pqc-handshake:${ip}`, 120, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many handshake requests. Please wait a moment.' },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          'Retry-After': String(limit.retryAfterSeconds),
        },
      }
    );
  }

  const bundle = getServerPqcPublicBundle();
  const csrfToken = issueCsrfToken();

  return NextResponse.json(
    {
      bundle,
      csrfToken,
      serverTime: Date.now(),
    },
    {
      headers: {
        ...NO_STORE_HEADERS,
        'X-CSRF-Token': csrfToken,
      },
    }
  );
}
