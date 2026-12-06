import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHUNK_RELOAD_COOLDOWN_MS,
  CHUNK_RELOAD_STORAGE_KEY,
  isChunkLoadError,
  recoverFromChunkErrorOnce,
  retryDynamicImport,
  type StorageLike,
} from './chunk-retry';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key) {
      return store.get(key) ?? null;
    },
    setItem(key, value) {
      store.set(key, value);
    },
  };
}

test('isChunkLoadError detects webpack and ESM dynamic chunk failures', () => {
  const chunkErr = new Error('Loading chunk 412 failed.');
  chunkErr.name = 'ChunkLoadError';
  assert.equal(isChunkLoadError(chunkErr), true);

  assert.equal(
    isChunkLoadError(new Error('Failed to fetch dynamically imported module: /_next/static/chunks/abc.js')),
    true,
  );
  assert.equal(isChunkLoadError(new Error('Loading CSS chunk 19 failed')), true);
  assert.equal(isChunkLoadError('ChunkLoadError: timeout'), true);
  assert.equal(
    isChunkLoadError({ message: 'wrapper', cause: new Error('Importing a module script failed.') }),
    true,
  );

  assert.equal(isChunkLoadError(new TypeError('Cannot read properties of undefined')), false);
  assert.equal(isChunkLoadError(null), false);
  assert.equal(isChunkLoadError(undefined), false);
});

test('retryDynamicImport retries transient ChunkLoadError and resolves', async () => {
  let attempts = 0;
  const delays: number[] = [];
  const moduleResult = await retryDynamicImport(
    async () => {
      attempts += 1;
      if (attempts < 3) {
        const err = new Error('Loading chunk 99 failed.');
        err.name = 'ChunkLoadError';
        throw err;
      }
      return { default: 'loaded-module' };
    },
    {
      retries: 2,
      baseDelayMs: 100,
      sleep: async (ms) => {
        delays.push(ms);
      },
      onExhaustedChunkError: () => {
        assert.fail('Should not trigger recovery when retry succeeds');
      },
    },
  );

  assert.equal(attempts, 3);
  assert.deepEqual(delays, [100, 200]);
  assert.deepEqual(moduleResult, { default: 'loaded-module' });
});

test('retryDynamicImport does not retry non-chunk errors', async () => {
  let attempts = 0;
  let recovered = false;

  await assert.rejects(
    () =>
      retryDynamicImport(
        async () => {
          attempts += 1;
          throw new Error('Regular application error');
        },
        {
          retries: 3,
          sleep: async () => {},
          onExhaustedChunkError: () => {
            recovered = true;
          },
        },
      ),
    /Regular application error/,
  );

  assert.equal(attempts, 1);
  assert.equal(recovered, false);
});

test('retryDynamicImport triggers exhausted recovery callback after max retries', async () => {
  let attempts = 0;
  let recoveredCount = 0;

  await assert.rejects(
    () =>
      retryDynamicImport(
        async () => {
          attempts += 1;
          const err = new Error('ChunkLoadError: Loading chunk 12 failed');
          err.name = 'ChunkLoadError';
          throw err;
        },
        {
          retries: 2,
          sleep: async () => {},
          onExhaustedChunkError: () => {
            recoveredCount += 1;
          },
        },
      ),
    /ChunkLoadError/,
  );

  assert.equal(attempts, 3);
  assert.equal(recoveredCount, 1);
});

test('recoverFromChunkErrorOnce reloads once and suppresses rapid loops within cooldown', () => {
  const storage = createMemoryStorage();
  let reloads = 0;
  const reload = () => {
    reloads += 1;
  };

  assert.equal(recoverFromChunkErrorOnce(storage, reload, 100_000), true);
  assert.equal(reloads, 1);
  assert.equal(storage.getItem(CHUNK_RELOAD_STORAGE_KEY), '100000');

  // Immediate repeat within cooldown must not reload
  assert.equal(recoverFromChunkErrorOnce(storage, reload, 105_000), false);
  assert.equal(reloads, 1);

  // After cooldown window passes, another recovery reload is permitted
  assert.equal(
    recoverFromChunkErrorOnce(storage, reload, 100_000 + CHUNK_RELOAD_COOLDOWN_MS + 1),
    true,
  );
  assert.equal(reloads, 2);
});
