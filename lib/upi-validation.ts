/**
 * Shared validation & URI construction helpers for zero-fee Direct UPI checkout
 * and Shopkeeper QR configuration.
 */

const UPI_VPA_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;
const SAFE_RASTER_DATA_URL_REGEX =
  /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;
const MAX_QR_DATA_URL_CHARS = 2_500_000;

const TRIVIAL_UTR_SEQUENCES = new Set([
  '012345678901',
  '123456789012',
  '987654321098',
  '098765432109',
  '111122223333',
  '123123123123',
]);

export function isValidUpiVpa(vpa: string): boolean {
  const trimmed = vpa.trim();
  if (!trimmed || trimmed.length > 320) return false;
  return UPI_VPA_REGEX.test(trimmed);
}

export function isSafeRasterDataUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  if (url.length > MAX_QR_DATA_URL_CHARS) return false;
  return SAFE_RASTER_DATA_URL_REGEX.test(url.trim());
}

export interface UtrValidationResult {
  valid: boolean;
  cleaned: string;
  error?: string;
}

export function validateUtrNumber(
  raw: string,
  existingUtrs: readonly string[] = []
): UtrValidationResult {
  const cleaned = raw.replace(/\D/g, '').slice(0, 12);

  if (cleaned.length === 0) {
    return {
      valid: false,
      cleaned,
      error: 'Enter the 12-digit UTR / UPI Reference number from your payment receipt.',
    };
  }

  if (cleaned.length < 12) {
    return {
      valid: false,
      cleaned,
      error: `UTR must be exactly 12 digits (${12 - cleaned.length} more digit${
        12 - cleaned.length === 1 ? '' : 's'
      } needed).`,
    };
  }

  // Reject obviously fake placeholder numbers (all identical, 2-digit repeat, sequential)
  if (/^(\d)\1{11}$/.test(cleaned) || /^(\d{2})\1{5}$/.test(cleaned) || TRIVIAL_UTR_SEQUENCES.has(cleaned)) {
    return {
      valid: false,
      cleaned,
      error: 'Please enter the real 12-digit UTR shown in your UPI app receipt.',
    };
  }

  if (existingUtrs.some((prev) => prev.replace(/\D/g, '') === cleaned)) {
    return {
      valid: false,
      cleaned,
      error: 'This UTR number was already used on an earlier order. Please check your latest receipt.',
    };
  }

  return { valid: true, cleaned };
}

export function buildSafeUpiUri(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  orderRef: string;
}): string {
  const vpa = isValidUpiVpa(params.upiId)
    ? params.upiId.trim()
    : 'truecolorsgwalior@okaxis';
  const payee =
    params.payeeName.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 60) ||
    'True Colors Gwalior';
  const safeOrderRef =
    params.orderRef.replace(/[^a-zA-Z0-9\-_ ]/g, '').trim().slice(0, 32) || 'TC-ORDER';
  const boundedAmount =
    Number.isFinite(params.amount) && params.amount > 0
      ? Math.min(params.amount, 1_000_000)
      : 0;

  return `upi://pay?pa=${encodeURIComponent(vpa)}&pn=${encodeURIComponent(
    payee
  )}&am=${boundedAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(
    `Order ${safeOrderRef}`
  )}`;
}
