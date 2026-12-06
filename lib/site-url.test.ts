import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isAllowedRequestOrigin,
  isSecureProxyRequest,
  parseAllowedOrigins,
  resolveSiteUrl,
  resolveTrustedClientIp,
} from './site-url';

function makeHeaders(map: Record<string, string>): { get(name: string): string | null } {
  const lower = new Map<string, string>();
  for (const [k, v] of Object.entries(map)) {
    lower.set(k.toLowerCase(), v);
  }
  return {
    get(name: string) {
      return lower.get(name.toLowerCase()) ?? null;
    },
  };
}

test('resolveSiteUrl resolves Cloudflare, Vercel, Netlify, Render, Railway, and custom domains', () => {
  assert.equal(
    resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: 'https://truecolors.in/' }),
    'https://truecolors.in'
  );
  assert.equal(
    resolveSiteUrl({ CF_PAGES_URL: 'https://true-colors.pages.dev' }),
    'https://true-colors.pages.dev'
  );
  assert.equal(
    resolveSiteUrl({ VERCEL_PROJECT_PRODUCTION_URL: 'truecolors.vercel.app' }),
    'https://truecolors.vercel.app'
  );
  assert.equal(
    resolveSiteUrl({ URL: 'https://truecolors.netlify.app' }),
    'https://truecolors.netlify.app'
  );
  assert.equal(
    resolveSiteUrl({ RENDER_EXTERNAL_URL: 'https://truecolors.onrender.com' }),
    'https://truecolors.onrender.com'
  );
  assert.equal(
    resolveSiteUrl({ RAILWAY_PUBLIC_DOMAIN: 'truecolors.up.railway.app' }),
    'https://truecolors.up.railway.app'
  );
  assert.equal(resolveSiteUrl({ APP_URL: 'MY_APP_URL' }), null);
});

test('resolveTrustedClientIp prioritizes Cloudflare cf-connecting-ip and rejects malformed values', () => {
  assert.equal(
    resolveTrustedClientIp(
      makeHeaders({
        'cf-connecting-ip': '203.0.113.42',
        'x-forwarded-for': '198.51.100.1, 10.0.0.1',
      })
    ),
    '203.0.113.42'
  );

  assert.equal(
    resolveTrustedClientIp(
      makeHeaders({
        'cf-connecting-ip': 'not-an-ip; drop table',
        'x-nf-client-connection-ip': '2001:db8::1',
      })
    ),
    '2001:db8::1'
  );

  assert.equal(resolveTrustedClientIp(makeHeaders({})), 'local-client');
});

test('isSecureProxyRequest honors Cloudflare cf-visitor and x-forwarded-proto', () => {
  assert.equal(
    isSecureProxyRequest(
      makeHeaders({ 'cf-visitor': '{"scheme":"https"}' }),
      'http://internal.worker/api/shopkeeper/auth'
    ),
    true
  );
  assert.equal(
    isSecureProxyRequest(
      makeHeaders({ 'cf-visitor': '{malformed', 'x-forwarded-proto': 'https' }),
      'http://localhost:3000/api/shopkeeper/auth'
    ),
    true
  );
  assert.equal(
    isSecureProxyRequest(
      makeHeaders({ 'x-forwarded-proto': 'http' }),
      'http://localhost:3000/api/shopkeeper/auth'
    ),
    false
  );
});

test('isAllowedRequestOrigin allows same host or explicit allowlist and rejects wildcards/foreign hosts', () => {
  assert.equal(
    isAllowedRequestOrigin(
      makeHeaders({
        origin: 'https://truecolors.in',
        'x-forwarded-host': 'truecolors.in',
      })
    ),
    true
  );

  assert.equal(
    isAllowedRequestOrigin(
      makeHeaders({
        origin: 'https://www.truecolors.in',
        host: 'true-colors-shop.workers.dev',
      }),
      'https://www.truecolors.in, *'
    ),
    true
  );

  assert.equal(
    isAllowedRequestOrigin(
      makeHeaders({
        origin: 'https://evil.example',
        host: 'true-colors-shop.workers.dev',
      }),
      '*, https://www.truecolors.in'
    ),
    false
  );

  assert.equal(parseAllowedOrigins('*, javascript:alert(1), https://shop.truecolors.in').size, 1);
});
