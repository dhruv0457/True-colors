import { NextRequest } from 'next/server';
import { SHOPKEEPER_COOKIE_NAME, verifySessionToken } from '@/lib/shopkeeper-auth';
import { listServerOrders, subscribeShopkeeperOrders } from '@/lib/server-order-hub';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function extractSessionToken(req: NextRequest): string | null {
  const auth = req.headers.get('authorization');
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return req.cookies.get(SHOPKEEPER_COOKIE_NAME)?.value?.trim() || null;
}

/**
 * GET /api/orders/stream — Authenticated real-time Server-Sent Events stream for /shopkeeper.
 * Pushes incoming orders from ANY browser/device immediately with zero page reload.
 */
export async function GET(req: NextRequest) {
  const token = extractSessionToken(req);
  if (!verifySessionToken(token)) {
    return new Response(JSON.stringify({ error: 'Shopkeeper authentication required.' }), {
      status: 401,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, max-age=0',
      },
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
          const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
          controller.enqueue(encoder.encode(payload));
        } catch {
          teardown();
        }
      };

      const sendHeartbeat = () => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`: ping ${Date.now()}\n\n`));
        } catch {
          teardown();
        }
      };

      const unsubscribe = subscribeShopkeeperOrders((event) => {
        sendEvent(event.type, event);
      });

      const heartbeatTimer = setInterval(sendHeartbeat, 20_000);

      const teardown = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeatTimer);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Already closed
        }
      };

      cleanup = teardown;
      req.signal.addEventListener('abort', teardown);

      // Flush initial snapshot immediately on connect so reconnecting clients never miss an order
      controller.enqueue(encoder.encode('retry: 2000\n\n'));
      sendEvent('orders:init', {
        orders: listServerOrders(),
        serverTime: Date.now(),
      });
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
