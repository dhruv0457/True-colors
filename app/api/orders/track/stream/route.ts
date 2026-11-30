import { NextRequest } from 'next/server';
import { getServerOrderById, subscribeOrderTracker } from '@/lib/server-order-hub';
import { toPublicTrackingSnapshot } from '@/lib/order-validation';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const VALID_ORDER_ID = /^[a-zA-Z0-9_-]{4,64}$/;

/**
 * GET /api/orders/track/stream?orderId=TC-STN-1234
 * Real-time SSE stream pushing PII-safe status/ETA/cancellation updates for a single Order ID.
 */
export async function GET(req: NextRequest) {
  const rawId = req.nextUrl.searchParams.get('orderId')?.trim().replace(/^#/, '') ?? '';
  if (!VALID_ORDER_ID.test(rawId)) {
    return new Response(JSON.stringify({ error: 'Invalid orderId' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;

      const sendEvent = (eventName: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          teardown();
        }
      };

      const unsubscribe = subscribeOrderTracker(rawId, (event) => {
        sendEvent('order:updated', {
          order: toPublicTrackingSnapshot(event.order),
          serverTime: event.serverTime,
        });
      });

      const heartbeat = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`: ping ${Date.now()}\n\n`));
        } catch {
          teardown();
        }
      }, 25_000);

      const teardown = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Ignore
        }
      };

      cleanup = teardown;
      req.signal.addEventListener('abort', teardown);

      controller.enqueue(encoder.encode('retry: 3000\n\n'));
      const existing = getServerOrderById(rawId);
      if (existing) {
        sendEvent('order:init', {
          order: toPublicTrackingSnapshot(existing),
          serverTime: Date.now(),
        });
      }
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
