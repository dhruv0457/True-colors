/**
 * Cross-platform hosting & reverse-proxy helpers for Cloudflare Workers/Pages,
 * Vercel, Netlify, Render, Railway, Fly.io, Google Cloud Run, and Docker/Node.js.
 */

export interface HeaderLookup {
  get(name: string): string | null;
}

const IP_CHAR_RE = /^[a-fA-F0-9:.]{3,64}$/;

function normalizeUrlCandidate(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed || trimmed === 'MY_APP_URL') return null;

  const withScheme =
    /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Resolves the canonical public origin of the app across major hosting platforms.
 */
export function resolveSiteUrl(
  env: Record<string, string | undefined> = process.env
): string | null {
  const candidates: Array<string | undefined> = [
    env.NEXT_PUBLIC_SITE_URL,
    env.SITE_URL,
    env.APP_URL,
    env.CF_PAGES_URL,
    env.VERCEL_PROJECT_PRODUCTION_URL,
    env.VERCEL_URL,
    env.URL, // Netlify production URL
    env.DEPLOY_PRIME_URL, // Netlify preview URL
    env.RENDER_EXTERNAL_URL,
    env.RAILWAY_PUBLIC_DOMAIN,
  ];

  for (const candidate of candidates) {
    const resolved = normalizeUrlCandidate(candidate);
    if (resolved) return resolved;
  }

  return null;
}

function sanitizeIpCandidate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const first = raw.split(',')[0]?.trim().replace(/^\[|\]$/g, '') ?? '';
  if (!first || !IP_CHAR_RE.test(first)) return null;
  return first;
}

/**
 * Extracts the authoritative visitor IP across Cloudflare, Netlify, Fly.io,
 * Vercel, and standard reverse proxies (Cloud Run, Render, Railway, Nginx).
 */
export function resolveTrustedClientIp(headers: HeaderLookup): string {
  const orderedHeaders = [
    'cf-connecting-ip', // Cloudflare Workers / Pages / Proxied CDN
    'true-client-ip', // Cloudflare Enterprise / Akamai
    'x-nf-client-connection-ip', // Netlify
    'fly-client-ip', // Fly.io
    'x-vercel-forwarded-for', // Vercel
    'x-forwarded-for', // Cloud Run / Render / Railway / Standard proxies
    'x-real-ip', // Nginx / Reverse proxy
  ];

  for (const name of orderedHeaders) {
    const ip = sanitizeIpCandidate(headers.get(name));
    if (ip) return ip;
  }

  return 'local-client';
}

/**
 * Determines whether the incoming request arrived over HTTPS, honoring Cloudflare
 * `cf-visitor`, standard `x-forwarded-proto`, and direct request URLs.
 */
export function isSecureProxyRequest(
  headers: HeaderLookup,
  requestUrl: string,
  nodeEnv: string | undefined = process.env.NODE_ENV
): boolean {
  const cfVisitor = headers.get('cf-visitor')?.trim();
  if (cfVisitor) {
    try {
      const parsed = JSON.parse(cfVisitor) as { scheme?: unknown };
      if (parsed.scheme === 'https') return true;
      if (parsed.scheme === 'http') return false;
    } catch {
      // Fall through to standard headers
    }
  }

  const forwardedProto = headers
    .get('x-forwarded-proto')
    ?.split(',')[0]
    ?.trim()
    .toLowerCase();
  if (forwardedProto === 'https') return true;
  if (forwardedProto === 'http') return false;

  try {
    return new URL(requestUrl).protocol === 'https:';
  } catch {
    return nodeEnv === 'production';
  }
}

/**
 * Parses an explicit comma-separated allowlist of origins (e.g. multi-domain setups).
 * Rejects wildcards and non-http(s) schemes.
 */
export function parseAllowedOrigins(raw: string | undefined): Set<string> {
  const allowed = new Set<string>();
  if (!raw) return allowed;
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed || trimmed === '*') continue;
    const normalized = normalizeUrlCandidate(trimmed);
    if (normalized) {
      allowed.add(normalized.toLowerCase());
    }
  }
  return allowed;
}

/**
 * Verifies same-origin requests across Cloudflare, Vercel, Netlify, and reverse proxies,
 * while optionally honoring an explicit `ALLOWED_ORIGINS` allowlist for custom multi-domain setups.
 */
export function isAllowedRequestOrigin(
  headers: HeaderLookup,
  allowedOriginsEnv: string | undefined = process.env.ALLOWED_ORIGINS
): boolean {
  const hostHeader = (
    headers.get('x-forwarded-host') ||
    headers.get('host') ||
    ''
  )
    .split(',')[0]
    ?.trim()
    .toLowerCase();

  const allowlist = parseAllowedOrigins(allowedOriginsEnv);

  const checkUrlHeader = (raw: string): boolean => {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return false;
      }
      if (hostHeader && parsed.host.toLowerCase() === hostHeader) {
        return true;
      }
      if (allowlist.size > 0 && allowlist.has(parsed.origin.toLowerCase())) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const origin = headers.get('origin')?.trim();
  if (origin) {
    return checkUrlHeader(origin);
  }

  const referer = headers.get('referer')?.trim();
  if (referer) {
    return checkUrlHeader(referer);
  }

  // Require explicit X-Requested-With fallback if neither Origin nor Referer is sent
  return headers.get('x-requested-with') === 'XMLHttpRequest';
}
