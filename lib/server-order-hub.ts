import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  OrderRecord,
  SerializedProduct,
  StorefrontDesignConfig,
} from './catalog';
import type { VisualSiteEditsDocument } from './visual-editor-model';

export type OrderBusEvent =
  | { type: 'order:created'; order: OrderRecord; serverTime: number }
  | { type: 'order:updated'; order: OrderRecord; serverTime: number };

export interface SharedStoreStatePayload {
  catalog?: SerializedProduct[];
  design?: StorefrontDesignConfig;
  visualEdits?: VisualSiteEditsDocument;
  version: number;
  updatedAt: number;
}

interface PersistedOrdersFile {
  version: 1;
  orders: OrderRecord[];
}

interface ServerOrderHubState {
  initialized: boolean;
  ordersMap: Map<string, OrderRecord>;
  orderRecency: string[];
  shopkeeperSubscribers: Set<(event: OrderBusEvent) => void>;
  trackerSubscribers: Map<string, Set<(event: OrderBusEvent) => void>>;
  storeState: SharedStoreStatePayload;
  storeStateJsonCache: string;
  storeStateEtag: string;
  ordersFlushTimer: ReturnType<typeof setTimeout> | null;
  storeFlushTimer: ReturnType<typeof setTimeout> | null;
}

const DATA_DIR = path.join(process.cwd(), '.data');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const STORE_STATE_FILE = path.join(DATA_DIR, 'store-state.json');
const MAX_ORDERS_IN_MEMORY = 10_000;
const MAX_SSE_SUBSCRIBERS = 500;

function computeEtag(serialized: string): string {
  return `"${crypto.createHash('sha1').update(serialized).digest('hex').slice(0, 20)}"`;
}

function createInitialState(): ServerOrderHubState {
  const initialStore: SharedStoreStatePayload = {
    version: 1,
    updatedAt: Date.now(),
  };
  const json = JSON.stringify(initialStore);
  return {
    initialized: false,
    ordersMap: new Map(),
    orderRecency: [],
    shopkeeperSubscribers: new Set(),
    trackerSubscribers: new Map(),
    storeState: initialStore,
    storeStateJsonCache: json,
    storeStateEtag: computeEtag(json),
    ordersFlushTimer: null,
    storeFlushTimer: null,
  };
}

declare global {
  var __tcServerOrderHub: ServerOrderHubState | undefined;
}

function getHub(): ServerOrderHubState {
  if (!globalThis.__tcServerOrderHub) {
    globalThis.__tcServerOrderHub = createInitialState();
  }
  const hub = globalThis.__tcServerOrderHub;
  if (!hub.initialized) {
    hub.initialized = true;
    hydrateFromDisk(hub);
  }
  return hub;
}

function hydrateFromDisk(hub: ServerOrderHubState): void {
  try {
    if (fs.existsSync(ORDERS_FILE)) {
      const raw = fs.readFileSync(ORDERS_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedOrdersFile>;
      if (Array.isArray(parsed.orders)) {
        for (const ord of parsed.orders) {
          if (ord?.orderId && !hub.ordersMap.has(ord.orderId)) {
            hub.ordersMap.set(ord.orderId, ord);
            hub.orderRecency.push(ord.orderId);
          }
        }
      }
    }
  } catch {
    // Start cleanly if file is absent or corrupt
  }

  try {
    if (fs.existsSync(STORE_STATE_FILE)) {
      const raw = fs.readFileSync(STORE_STATE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<SharedStoreStatePayload>;
      if (parsed && typeof parsed === 'object') {
        hub.storeState = {
          catalog: Array.isArray(parsed.catalog) ? parsed.catalog : undefined,
          design: parsed.design,
          visualEdits: parsed.visualEdits,
          version: typeof parsed.version === 'number' ? parsed.version : 1,
          updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
        };
        hub.storeStateJsonCache = JSON.stringify(hub.storeState);
        hub.storeStateEtag = computeEtag(hub.storeStateJsonCache);
      }
    }
  } catch {
    // Ignore read errors
  }
}

function atomicWriteJson(targetPath: string, content: string): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, content, { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, targetPath);
  } catch {
    // Non-fatal in read-only or ephemeral environments; memory hub remains live
  }
}

function scheduleOrdersFlush(hub: ServerOrderHubState): void {
  if (hub.ordersFlushTimer) return;
  hub.ordersFlushTimer = setTimeout(() => {
    hub.ordersFlushTimer = null;
    const payload: PersistedOrdersFile = {
      version: 1,
      orders: listServerOrders(),
    };
    atomicWriteJson(ORDERS_FILE, JSON.stringify(payload));
  }, 150);
  if (typeof hub.ordersFlushTimer.unref === 'function') {
    hub.ordersFlushTimer.unref();
  }
}

function scheduleStoreFlush(hub: ServerOrderHubState): void {
  if (hub.storeFlushTimer) return;
  hub.storeFlushTimer = setTimeout(() => {
    hub.storeFlushTimer = null;
    atomicWriteJson(STORE_STATE_FILE, hub.storeStateJsonCache);
  }, 150);
  if (typeof hub.storeFlushTimer.unref === 'function') {
    hub.storeFlushTimer.unref();
  }
}

function emitEvent(hub: ServerOrderHubState, event: OrderBusEvent): void {
  for (const listener of Array.from(hub.shopkeeperSubscribers)) {
    try {
      listener(event);
    } catch {
      hub.shopkeeperSubscribers.delete(listener);
    }
  }

  const key = event.order.orderId.toUpperCase();
  const trackSet = hub.trackerSubscribers.get(key);
  if (trackSet) {
    for (const listener of Array.from(trackSet)) {
      try {
        listener(event);
      } catch {
        trackSet.delete(listener);
      }
    }
    if (trackSet.size === 0) {
      hub.trackerSubscribers.delete(key);
    }
  }
}

export function listServerOrders(): OrderRecord[] {
  const hub = getHub();
  const result: OrderRecord[] = [];
  for (const id of hub.orderRecency) {
    const ord = hub.ordersMap.get(id);
    if (ord) result.push(ord);
  }
  return result;
}

export function getServerOrderById(orderId: string): OrderRecord | null {
  const hub = getHub();
  const direct = hub.ordersMap.get(orderId);
  if (direct) return direct;
  const upper = orderId.trim().toUpperCase();
  for (const [id, ord] of hub.ordersMap.entries()) {
    if (id.toUpperCase() === upper) return ord;
  }
  return null;
}

export function createServerOrder(order: OrderRecord): { order: OrderRecord; isNew: boolean } {
  const hub = getHub();
  const existed = hub.ordersMap.has(order.orderId);
  hub.ordersMap.set(order.orderId, order);

  if (!existed) {
    hub.orderRecency.unshift(order.orderId);
    if (hub.orderRecency.length > MAX_ORDERS_IN_MEMORY) {
      const evicted = hub.orderRecency.pop();
      if (evicted) hub.ordersMap.delete(evicted);
    }
  }

  scheduleOrdersFlush(hub);
  emitEvent(hub, {
    type: existed ? 'order:updated' : 'order:created',
    order,
    serverTime: Date.now(),
  });
  return { order, isNew: !existed };
}

export function updateServerOrder(
  orderId: string,
  updater: (prev: OrderRecord) => OrderRecord
): OrderRecord | null {
  const hub = getHub();
  const existing = getServerOrderById(orderId);
  if (!existing) return null;
  const updated = updater(existing);
  hub.ordersMap.set(existing.orderId, updated);
  scheduleOrdersFlush(hub);
  emitEvent(hub, {
    type: 'order:updated',
    order: updated,
    serverTime: Date.now(),
  });
  return updated;
}

export function subscribeShopkeeperOrders(
  listener: (event: OrderBusEvent) => void
): () => void {
  const hub = getHub();
  if (hub.shopkeeperSubscribers.size >= MAX_SSE_SUBSCRIBERS) {
    const oldest = hub.shopkeeperSubscribers.values().next().value;
    if (oldest) hub.shopkeeperSubscribers.delete(oldest);
  }
  hub.shopkeeperSubscribers.add(listener);
  return () => {
    hub.shopkeeperSubscribers.delete(listener);
  };
}

export function subscribeOrderTracker(
  orderId: string,
  listener: (event: OrderBusEvent) => void
): () => void {
  const hub = getHub();
  const key = orderId.trim().toUpperCase();
  let set = hub.trackerSubscribers.get(key);
  if (!set) {
    set = new Set();
    hub.trackerSubscribers.set(key, set);
  }
  set.add(listener);
  return () => {
    const current = hub.trackerSubscribers.get(key);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) {
      hub.trackerSubscribers.delete(key);
    }
  };
}

export function getCachedStoreState(): {
  json: string;
  etag: string;
  state: SharedStoreStatePayload;
} {
  const hub = getHub();
  return {
    json: hub.storeStateJsonCache,
    etag: hub.storeStateEtag,
    state: hub.storeState,
  };
}

export function updateSharedStoreState(
  patch: Partial<Pick<SharedStoreStatePayload, 'catalog' | 'design' | 'visualEdits'>>
): { json: string; etag: string; state: SharedStoreStatePayload } {
  const hub = getHub();
  const next: SharedStoreStatePayload = {
    catalog: patch.catalog !== undefined ? patch.catalog : hub.storeState.catalog,
    design: patch.design !== undefined ? patch.design : hub.storeState.design,
    visualEdits: patch.visualEdits !== undefined ? patch.visualEdits : hub.storeState.visualEdits,
    version: hub.storeState.version + 1,
    updatedAt: Date.now(),
  };
  const json = JSON.stringify(next);
  hub.storeState = next;
  hub.storeStateJsonCache = json;
  hub.storeStateEtag = computeEtag(json);
  scheduleStoreFlush(hub);
  return { json, etag: hub.storeStateEtag, state: next };
}
