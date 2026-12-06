export const CHUNK_RELOAD_STORAGE_KEY = 'tc_chunk_reload_at';
export const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

const CHUNK_ERROR_PATTERN =
  /loading chunk \d+ failed|loading css chunk|chunkloaderror|failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module/i;

export function isChunkLoadError(err: unknown): boolean {
  if (!err) return false;
  if (typeof err === 'string') {
    return CHUNK_ERROR_PATTERN.test(err);
  }
  if (typeof err === 'object') {
    const candidate = err as { name?: unknown; message?: unknown; cause?: unknown };
    if (
      typeof candidate.name === 'string' &&
      candidate.name.toLowerCase().includes('chunkloaderror')
    ) {
      return true;
    }
    if (typeof candidate.message === 'string' && CHUNK_ERROR_PATTERN.test(candidate.message)) {
      return true;
    }
    if (candidate.cause && isChunkLoadError(candidate.cause)) {
      return true;
    }
  }
  return false;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export function recoverFromChunkErrorOnce(
  storage?: StorageLike | null,
  reloadFn?: () => void,
  nowMs: number = Date.now(),
  cooldownMs: number = CHUNK_RELOAD_COOLDOWN_MS,
): boolean {
  const targetStorage =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? (() => {
            try {
              return window.sessionStorage;
            } catch {
              return null;
            }
          })()
        : null;

  const triggerReload =
    reloadFn ??
    (typeof window !== 'undefined'
      ? () => {
          window.location.reload();
        }
      : undefined);

  if (!triggerReload) return false;

  try {
    if (targetStorage) {
      const lastRaw = targetStorage.getItem(CHUNK_RELOAD_STORAGE_KEY);
      const lastReloadAt = lastRaw ? Number.parseInt(lastRaw, 10) : NaN;
      if (Number.isFinite(lastReloadAt) && nowMs - lastReloadAt < cooldownMs) {
        return false;
      }
      targetStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(nowMs));
    }
  } catch {
    // Ignore storage quota / private mode restrictions and still avoid blocking reload.
  }

  triggerReload();
  return true;
}

export interface RetryDynamicImportOptions {
  retries?: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  onExhaustedChunkError?: () => void;
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

export async function retryDynamicImport<T>(
  loader: () => Promise<T>,
  options: RetryDynamicImportOptions = {},
): Promise<T> {
  const retries = Math.max(0, options.retries ?? 2);
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? 350);
  const sleep = options.sleep ?? defaultSleep;

  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await loader();
    } catch (error) {
      lastError = error;
      if (!isChunkLoadError(error)) {
        throw error;
      }
      if (attempt < retries) {
        await sleep(baseDelayMs * (attempt + 1));
      }
    }
  }

  if (options.onExhaustedChunkError) {
    options.onExhaustedChunkError();
  } else {
    recoverFromChunkErrorOnce();
  }

  throw lastError;
}
