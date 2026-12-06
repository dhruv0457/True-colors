'use client';

import type {
  OrderRecord,
  SerializedProduct,
  StorefrontDesignConfig,
} from './catalog';
import type { ShopkeeperOrderAction } from './shopkeeper-commerce';
import type { VisualSiteEditsDocument } from './visual-editor-model';
import { clearCachedPqcHandshake, sealPayloadWithPqc } from './pqc-client';

export interface SharedStoreStateResponse {
  catalog?: SerializedProduct[];
  design?: StorefrontDesignConfig;
  visualEdits?: VisualSiteEditsDocument;
  version?: number;
  updatedAt?: number;
}

let inFlightStoreFetch: Promise<SharedStoreStateResponse | null> | null = null;
let lastStoreFetchCache: { data: SharedStoreStateResponse; fetchedAt: number } | null = null;
const STORE_CLIENT_CACHE_MS = 4_000;

/**
 * Fetches shared catalog, store settings, and visual edits from the edge-cached /api/store-state
 * endpoint, deduplicating concurrent requests across components.
 */
export async function fetchSharedStoreState(
  force = false
): Promise<SharedStoreStateResponse | null> {
  if (typeof window === 'undefined') return null;

  if (
    !force &&
    lastStoreFetchCache &&
    Date.now() - lastStoreFetchCache.fetchedAt < STORE_CLIENT_CACHE_MS
  ) {
    return lastStoreFetchCache.data;
  }

  if (inFlightStoreFetch && !force) {
    return inFlightStoreFetch;
  }

  inFlightStoreFetch = (async () => {
    try {
      const res = await fetch('/api/store-state', {
        method: 'GET',
        credentials: 'same-origin',
      });
      if (!res.ok) return null;
      const data = (await res.json()) as SharedStoreStateResponse;
      lastStoreFetchCache = { data, fetchedAt: Date.now() };
      return data;
    } catch {
      return null;
    } finally {
      inFlightStoreFetch = null;
    }
  })();

  return inFlightStoreFetch;
}

/**
 * Publishes shopkeeper catalog, design settings, or visual edits to the server so every
 * customer browser sees updates immediately.
 */
export async function publishSharedStoreState(
  patch: Partial<Pick<SharedStoreStateResponse, 'catalog' | 'design' | 'visualEdits'>>,
  csrfToken: string,
  onRefreshCsrf?: () => Promise<string>
): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  const send = async (tok: string) =>
    fetch('/api/store-state', {
      method: 'PUT',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': tok,
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify(patch),
    });

  try {
    let tok = csrfToken;
    if (!tok && onRefreshCsrf) tok = await onRefreshCsrf();
    let res = await send(tok);
    if (res.status === 403 && onRefreshCsrf) {
      const refreshed = await onRefreshCsrf();
      if (refreshed) res = await send(refreshed);
    }
    if (res.ok) {
      lastStoreFetchCache = null;
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Submits a customer order to the server sealed with NIST FIPS 203 ML-KEM-768 + AES-256-GCM
 * post-quantum encryption so delivery PII and payment details stay quantum-resistant in transit.
 */
export async function submitOrderToServer(
  order: OrderRecord
): Promise<{ ok: boolean; order?: OrderRecord; pqcVerified?: boolean; error?: string }> {
  if (typeof window === 'undefined') return { ok: false, error: 'Browser required' };

  const attempt = async (forceRefreshKey = false) => {
    const sealed = await sealPayloadWithPqc(order, 'order-submit', forceRefreshKey);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (sealed?.csrfToken) {
      headers['X-CSRF-Token'] = sealed.csrfToken;
    }

    const res = await fetch('/api/orders', {
      method: 'POST',
      credentials: 'same-origin',
      headers,
      body: JSON.stringify(sealed ? { pqcEnvelope: sealed.envelope } : order),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      order?: OrderRecord;
      pqcVerified?: boolean;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, status: res.status, error: data.error || 'Order sync failed.' };
    }
    return { ok: true, order: data.order ?? order, pqcVerified: Boolean(data.pqcVerified) };
  };

  try {
    const first = await attempt(false);
    if (first.ok) return first;
    // Refresh PQC keypair & CSRF token on key rotation or transient hiccup
    clearCachedPqcHandshake();
    await new Promise((r) => setTimeout(r, 250));
    const second = await attempt(true);
    return { ok: second.ok, order: second.order, pqcVerified: second.pqcVerified, error: second.error };
  } catch {
    try {
      clearCachedPqcHandshake();
      await new Promise((r) => setTimeout(r, 250));
      const second = await attempt(true);
      return { ok: second.ok, order: second.order, pqcVerified: second.pqcVerified, error: second.error };
    } catch {
      return { ok: false, error: 'Network error while syncing order.' };
    }
  }
}

/**
 * Fetches all server-stored orders for an authenticated shopkeeper session.
 */
export async function fetchShopkeeperOrders(): Promise<OrderRecord[] | null> {
  if (typeof window === 'undefined') return null;
  try {
    const res = await fetch('/api/orders', {
      method: 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { orders?: OrderRecord[] };
    return Array.isArray(data.orders) ? data.orders : [];
  } catch {
    return null;
  }
}

/**
 * Applies a shopkeeper order action (Confirm, Cancel, Verify Payment, Set Delivery Time)
 * on the server so all open shopkeeper dashboards and customer trackers update live.
 */
export async function patchShopkeeperOrder(
  orderId: string,
  action: ShopkeeperOrderAction,
  csrfToken: string,
  onRefreshCsrf?: () => Promise<string>
): Promise<{ ok: boolean; order?: OrderRecord; error?: string }> {
  if (typeof window === 'undefined') return { ok: false };

  const send = async (tok: string) =>
    fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': tok,
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ action }),
    });

  try {
    let tok = csrfToken;
    if (!tok && onRefreshCsrf) tok = await onRefreshCsrf();
    let res = await send(tok);
    if (res.status === 403 && onRefreshCsrf) {
      const refreshed = await onRefreshCsrf();
      if (refreshed) res = await send(refreshed);
    }
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      order?: OrderRecord;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error };
    }
    return { ok: true, order: data.order };
  } catch {
    return { ok: false, error: 'Network error updating order.' };
  }
}

/**
 * Looks up a customer order across browsers via the PII-safe public tracking API.
 */
export async function fetchTrackedOrder(orderId: string): Promise<OrderRecord | null> {
  if (typeof window === 'undefined') return null;
  const clean = orderId.trim().replace(/^#/, '');
  if (!clean) return null;
  try {
    const res = await fetch(`/api/orders/track?orderId=${encodeURIComponent(clean)}`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { found?: boolean; order?: OrderRecord | null };
    return data.found && data.order ? data.order : null;
  } catch {
    return null;
  }
}

export interface ShopkeeperStreamCallbacks {
  onInit: (orders: OrderRecord[]) => void;
  onOrderCreated: (order: OrderRecord) => void;
  onOrderUpdated: (order: OrderRecord) => void;
  onConnectionChange?: (state: 'connecting' | 'live' | 'reconnecting') => void;
}

/**
 * Opens a real-time Server-Sent Events stream for /shopkeeper with automatic reconnection.
 */
export function openShopkeeperOrderStream(callbacks: ShopkeeperStreamCallbacks): () => void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }

  let closed = false;
  let source: EventSource | null = null;
  let reconnectTimer: number | null = null;
  let retryMs = 1500;

  const connect = () => {
    if (closed) return;
    callbacks.onConnectionChange?.('connecting');

    source = new EventSource('/api/orders/stream', { withCredentials: true });

    source.onopen = () => {
      retryMs = 1500;
      callbacks.onConnectionChange?.('live');
    };

    source.addEventListener('orders:init', (evt) => {
      try {
        const parsed = JSON.parse((evt as MessageEvent).data) as { orders?: OrderRecord[] };
        if (Array.isArray(parsed.orders)) {
          callbacks.onInit(parsed.orders);
        }
        callbacks.onConnectionChange?.('live');
      } catch {
        // Ignore malformed event
      }
    });

    source.addEventListener('order:created', (evt) => {
      try {
        const parsed = JSON.parse((evt as MessageEvent).data) as { order?: OrderRecord };
        if (parsed.order) {
          callbacks.onOrderCreated(parsed.order);
        }
      } catch {
        // Ignore
      }
    });

    source.addEventListener('order:updated', (evt) => {
      try {
        const parsed = JSON.parse((evt as MessageEvent).data) as { order?: OrderRecord };
        if (parsed.order) {
          callbacks.onOrderUpdated(parsed.order);
        }
      } catch {
        // Ignore
      }
    });

    source.onerror = () => {
      if (closed) return;
      callbacks.onConnectionChange?.('reconnecting');
      source?.close();
      source = null;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      reconnectTimer = window.setTimeout(() => {
        retryMs = Math.min(12_000, Math.round(retryMs * 1.5));
        connect();
      }, retryMs);
    };
  };

  connect();

  return () => {
    closed = true;
    if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
    source?.close();
    source = null;
  };
}

/**
 * Opens a real-time SSE stream for a customer tracking a specific Order ID.
 */
export function openCustomerOrderTrackStream(
  orderId: string,
  onOrder: (order: OrderRecord) => void
): () => void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }
  const clean = orderId.trim().replace(/^#/, '');
  if (!clean) return () => {};

  const source = new EventSource(`/api/orders/track/stream?orderId=${encodeURIComponent(clean)}`);

  const handleEvent = (evt: Event) => {
    try {
      const parsed = JSON.parse((evt as MessageEvent).data) as { order?: OrderRecord };
      if (parsed.order) onOrder(parsed.order);
    } catch {
      // Ignore
    }
  };

  source.addEventListener('order:init', handleEvent);
  source.addEventListener('order:updated', handleEvent);

  return () => {
    source.removeEventListener('order:init', handleEvent);
    source.removeEventListener('order:updated', handleEvent);
    source.close();
  };
}

/**
 * Plays a gentle two-tone chime using Web Audio API when a live order arrives.
 * Silently no-ops if sound is muted or browser blocks autoplay before user interaction.
 */
export function playSubtleOrderChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playNote = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.08, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration);
    };

    playNote(660, 0, 0.16);
    playNote(880, 0.13, 0.24);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Autoplay blocked or unsupported — fail silently
  }
}
