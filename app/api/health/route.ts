import { NextResponse } from 'next/server';
import { PQC_CIPHER_SUITE } from '@/lib/pqc-protocol';

export const dynamic = 'force-dynamic';

const BOOT_TIME_MS = Date.now();

function getSafeUptimeSeconds(): number {
  try {
    if (typeof process !== 'undefined' && typeof process.uptime === 'function') {
      return Math.floor(process.uptime());
    }
  } catch {
    // Fallback for edge/worker runtimes without process.uptime()
  }
  return Math.max(0, Math.floor((Date.now() - BOOT_TIME_MS) / 1000));
}

export async function GET() {
  return NextResponse.json(
    {
      status: 'ok',
      service: 'true-colors-shop',
      pqcSuite: PQC_CIPHER_SUITE,
      timestamp: new Date().toISOString(),
      uptimeSeconds: getSafeUptimeSeconds(),
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    }
  );
}
