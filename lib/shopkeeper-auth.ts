import crypto from 'crypto';

interface GlobalAuthState {
  claimedSalt: string | null;
  claimedHashHex: string | null;
  signingSecret: Buffer;
}

const globalForAuth = globalThis as unknown as {
  __vpShopkeeperAuth?: GlobalAuthState;
};

function getAuthState(): GlobalAuthState {
  if (!globalForAuth.__vpShopkeeperAuth) {
    const envSecret = process.env.SESSION_SECRET?.trim();
    globalForAuth.__vpShopkeeperAuth = {
      claimedSalt: null,
      claimedHashHex: null,
      signingSecret: envSecret
        ? crypto.createHash('sha256').update(envSecret).digest()
        : crypto.randomBytes(32),
    };
  }
  return globalForAuth.__vpShopkeeperAuth;
}

export const SHOPKEEPER_COOKIE_NAME = 'tc_shopkeeper_session';
export const SHOPKEEPER_SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 hours

export function getAuthMode(): 'env' | 'claimed' | 'setup' {
  const envPass = process.env.SHOPKEEPER_PASSCODE;
  if (typeof envPass === 'string' && envPass.trim().length > 0) return 'env';
  const state = getAuthState();
  if (state.claimedHashHex && state.claimedSalt) return 'claimed';
  return 'setup';
}

export function claimInitialPasscode(passcode: string): boolean {
  if (getAuthMode() !== 'setup') return false;
  const normalized = passcode.normalize('NFC');
  const state = getAuthState();
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(normalized, salt, 64).toString('hex');
  state.claimedSalt = salt;
  state.claimedHashHex = hash;
  return true;
}

export function updateClaimedPasscode(nextPasscode: string): boolean {
  // Never override a configured SHOPKEEPER_PASSCODE environment secret
  if (getAuthMode() === 'env') return false;
  const normalized = nextPasscode.normalize('NFC');
  const state = getAuthState();
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(normalized, salt, 64).toString('hex');
  state.claimedSalt = salt;
  state.claimedHashHex = hash;
  return true;
}

export function verifyPasscode(candidate: string): boolean {
  const mode = getAuthMode();
  if (mode === 'setup') return false;

  const normalizedCandidate = candidate.normalize('NFC');

  if (mode === 'env') {
    const envPass = (process.env.SHOPKEEPER_PASSCODE ?? '').normalize('NFC');
    const a = crypto.createHash('sha256').update(normalizedCandidate).digest();
    const b = crypto.createHash('sha256').update(envPass).digest();
    if (crypto.timingSafeEqual(a, b)) return true;
    // Also match trimmed envPass if user pasted without trailing newline from .env
    const envTrimmed = envPass.trim();
    if (envTrimmed !== envPass) {
      const c = crypto.createHash('sha256').update(envTrimmed).digest();
      return crypto.timingSafeEqual(a, c);
    }
    return false;
  }

  const state = getAuthState();
  if (!state.claimedSalt || !state.claimedHashHex) return false;
  const candidateHash = crypto.scryptSync(normalizedCandidate, state.claimedSalt, 64);
  const storedHash = Buffer.from(state.claimedHashHex, 'hex');
  if (candidateHash.length !== storedHash.length) return false;
  return crypto.timingSafeEqual(candidateHash, storedHash);
}

const SESSION_TTL_MS = SHOPKEEPER_SESSION_TTL_SECONDS * 1000;

export function issueSessionToken(): string {
  const state = getAuthState();
  const exp = Date.now() + SESSION_TTL_MS;
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = Buffer.from(JSON.stringify({ role: 'shopkeeper', exp, nonce })).toString(
    'base64url'
  );
  const sig = crypto
    .createHmac('sha256', state.signingSecret)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | null | undefined): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  const state = getAuthState();
  const expectedSig = crypto
    .createHmac('sha256', state.signingSecret)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return decoded.role === 'shopkeeper' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}
