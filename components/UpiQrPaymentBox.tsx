'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import {
  QrCode,
  Copy,
  Check,
  Smartphone,
  Upload,
  X,
  ShieldCheck,
  Info,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { formatINR, type UpiPaymentConfig } from '@/lib/catalog';
import { compressImageFile } from '@/lib/store-client';
import {
  buildSafeUpiUri,
  isSafeRasterDataUrl,
  isValidUpiVpa,
  validateUtrNumber,
} from '@/lib/upi-validation';

interface UpiQrPaymentBoxProps {
  upiConfig: UpiPaymentConfig;
  amount: number;
  orderRef: string;
  utrValue: string;
  onChangeUtr: (next: string) => void;
  proofImage: string | null;
  onChangeProofImage: (next: string | null) => void;
  existingUtrs?: string[];
  paymentConfirmed: boolean;
  onChangePaymentConfirmed: (next: boolean) => void;
}

export default function UpiQrPaymentBox({
  upiConfig,
  amount,
  orderRef,
  utrValue,
  onChangeUtr,
  proofImage,
  onChangeProofImage,
  existingUtrs = [],
  paymentConfirmed,
  onChangePaymentConfirmed,
}: UpiQrPaymentBoxProps) {
  const [dynamicQrDataUrl, setDynamicQrDataUrl] = useState<string>('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const safeUpiId = isValidUpiVpa(upiConfig.upiId)
    ? upiConfig.upiId.trim()
    : 'truecolorsgwalior@okaxis';
  const safePayee = upiConfig.payeeName.trim() || 'True Colors Gwalior';
  const hasSafeStaticQr = isSafeRasterDataUrl(upiConfig.staticQrDataUrl);
  const useStaticQr = upiConfig.mode === 'static' && hasSafeStaticQr;

  const upiUri = useMemo(
    () =>
      buildSafeUpiUri({
        upiId: safeUpiId,
        payeeName: safePayee,
        amount,
        orderRef,
      }),
    [safeUpiId, safePayee, amount, orderRef]
  );

  useEffect(() => {
    if (useStaticQr) return;
    let active = true;
    void import('qrcode')
      .then((mod) =>
        mod.default.toDataURL(upiUri, {
          width: 220,
          margin: 2,
          errorCorrectionLevel: 'M',
          color: {
            dark: '#111827',
            light: '#FFFFFF',
          },
        })
      )
      .then((url) => {
        if (active && isSafeRasterDataUrl(url)) setDynamicQrDataUrl(url);
      })
      .catch(() => {
        if (active) setDynamicQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [upiUri, useStaticQr]);

  const handleCopyUpi = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(safeUpiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 1800);
    }
  };

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    try {
      const compressed = await compressImageFile(file, 720, 0.78);
      if (!isSafeRasterDataUrl(compressed)) {
        throw new Error('Only JPG, PNG, or WebP screenshots are accepted.');
      }
      onChangeProofImage(compressed);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Please upload a JPG, PNG, or WebP screenshot.'
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const utrCheck = useMemo(
    () => validateUtrNumber(utrValue, existingUtrs),
    [utrValue, existingUtrs]
  );
  const utrDigits = utrCheck.cleaned;
  const utrValid = utrCheck.valid;
  const showUtrError = utrDigits.length === 12 && !utrValid;

  return (
    <div className="mt-3 rounded-xl border-2 border-[#111827] bg-[#F7F5EE] p-4 space-y-4">
      {/* Header Row */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-extrabold text-[#111827] flex items-center gap-1.5">
              <QrCode className="w-4 h-4 text-[#0F766E] shrink-0" aria-hidden="true" />
              <span>
                {useStaticQr
                  ? 'Scan Shop UPI QR & Enter Amount'
                  : 'Scan Direct UPI QR (Amount Pre-Filled)'}
              </span>
            </p>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                useStaticQr
                  ? 'bg-[#172554] text-[#D9F238]'
                  : 'bg-[#0F766E] text-white'
              }`}
            >
              {useStaticQr ? 'Static Counter QR' : 'Dynamic QR · 0% Fee'}
            </span>
          </div>
          <p className="text-[11px] text-[#475569] mt-1 leading-relaxed">
            {upiConfig.instructions}
          </p>
        </div>
        <span className="font-mono text-sm font-extrabold text-[#172554] tabular-nums shrink-0">
          {formatINR(amount)}
        </span>
      </div>

      {/* QR Code Card + Payee Details */}
      <div className="bg-white border border-[#CBD5E1] rounded-xl p-4 flex flex-col sm:flex-row items-center gap-4">
        <div className="w-[168px] h-[168px] rounded-xl border-2 border-[#111827] bg-white p-2 flex items-center justify-center shrink-0 overflow-hidden">
          {useStaticQr && upiConfig.staticQrDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={upiConfig.staticQrDataUrl}
              alt={`UPI QR code for ${safePayee}`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          ) : dynamicQrDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={dynamicQrDataUrl}
              alt={`Dynamic UPI QR code for ${formatINR(amount)} to ${safePayee}`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          ) : (
            <span className="text-xs text-[#64748B] font-mono">Generating QR...</span>
          )}
        </div>

        <div className="flex-1 min-w-0 w-full space-y-2.5 text-xs">
          <div>
            <p className="text-[11px] text-[#64748B]">Payee Name</p>
            <p className="font-bold text-[#111827] truncate">{safePayee}</p>
          </div>

          <div>
            <p className="text-[11px] text-[#64748B]">Merchant UPI ID</p>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span className="font-mono font-bold text-[#111827] truncate">
                {safeUpiId}
              </span>
              <button
                type="button"
                onClick={handleCopyUpi}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#CBD5E1] bg-[#F7F5EE] hover:bg-[#D9F238] text-[11px] font-bold text-[#111827] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedUpi ? (
                  <>
                    <Check className="w-3 h-3 text-[#0F766E]" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {useStaticQr ? (
            <p className="text-[11px] font-semibold text-[#172554] bg-[#EFF6FF] border border-[#BFDBFE] rounded-lg px-2.5 py-1.5">
              Enter exact amount <strong className="font-mono">{formatINR(amount)}</strong> in your UPI app before confirming.
            </p>
          ) : (
            <p className="text-[11px] font-semibold text-[#0F766E] bg-[#F0FDFA] border border-[#99F6E4] rounded-lg px-2.5 py-1.5">
              Order Ref <strong className="font-mono">{orderRef}</strong> &amp; amount{' '}
              <strong className="font-mono">{formatINR(amount)}</strong> are pre-filled.
            </p>
          )}

          <a
            href={upiUri}
            className="inline-flex items-center justify-center gap-1.5 w-full min-h-[44px] py-2.5 px-3 rounded-lg border-2 border-[#111827] bg-[#D9F238] hover:bg-[#172554] hover:text-[#F7F5EE] text-xs font-extrabold text-[#111827] transition-colors text-center"
          >
            <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Open UPI App (GPay / PhonePe / Paytm)</span>
          </a>
        </div>
      </div>

      {/* Step 2: Enter 12-Digit UTR Number with Real-Time Validation */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="co-upi-utr" className="text-xs font-bold text-[#111827]">
            Step 2: Enter 12-Digit UTR / UPI Ref Number *
          </label>
          <span
            className={`font-mono text-[11px] tabular-nums font-bold ${
              utrValid
                ? 'text-[#0F766E]'
                : showUtrError
                  ? 'text-[#B91C1C]'
                  : 'text-[#64748B]'
            }`}
          >
            {utrDigits.length}/12 digits
          </span>
        </div>
        <input
          id="co-upi-utr"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={12}
          value={utrDigits}
          onChange={(e) => {
            const next = e.target.value.replace(/\D/g, '').slice(0, 12);
            onChangeUtr(next);
            if (next.length < 12 && paymentConfirmed) {
              onChangePaymentConfirmed(false);
            }
          }}
          aria-invalid={showUtrError}
          placeholder="e.g. 432819045612"
          className={`w-full px-3.5 py-2.5 text-sm font-mono tracking-wider bg-white border-2 rounded-lg text-[#111827] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 ${
            utrValid
              ? 'border-[#0F766E] focus:ring-[#0F766E]'
              : showUtrError
                ? 'border-[#B91C1C] focus:ring-[#B91C1C]'
                : 'border-[#111827] focus:ring-[#0F766E]'
          }`}
        />

        {utrValid && (
          <p className="text-[11px] font-bold text-[#0F766E] flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Valid 12-digit UTR format ready for shopkeeper bank verification.</span>
          </p>
        )}

        {showUtrError && utrCheck.error && (
          <p
            role="alert"
            className="text-[11px] font-bold text-[#B91C1C] flex items-start gap-1.5"
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{utrCheck.error}</span>
          </p>
        )}

        {!utrValid && !showUtrError && (
          <p className="text-[11px] text-[#475569] flex items-start gap-1.5">
            <Info className="w-3.5 h-3.5 text-[#0F766E] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Find the 12-digit UTR / Ref ID in your UPI payment receipt. We match it in our
              bank app and confirm your order right away.
            </span>
          </p>
        )}
      </div>

      {/* Step 3: Explicit Payment Confirmation Checkbox */}
      <label
        className={`flex items-start gap-2.5 p-3 rounded-lg border-2 cursor-pointer transition-colors ${
          paymentConfirmed && utrValid
            ? 'bg-[#F0FDFA] border-[#0F766E]'
            : 'bg-white border-[#CBD5E1] hover:border-[#111827]'
        }`}
      >
        <input
          type="checkbox"
          checked={paymentConfirmed}
          disabled={!utrValid}
          onChange={(e) => onChangePaymentConfirmed(e.target.checked)}
          className="mt-0.5 w-4 h-4 accent-[#0F766E] rounded shrink-0 disabled:opacity-40"
        />
        <span className="text-xs leading-relaxed text-[#111827]">
          <strong>Step 3: Confirm Transfer</strong> — I have paid{' '}
          <strong className="font-mono">{formatINR(amount)}</strong> to{' '}
          <strong>{safePayee}</strong> and verified the 12-digit UTR number above.
        </span>
      </label>

      {/* Optional Payment Screenshot Upload */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#334155]">
            Payment Screenshot (Optional)
          </span>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleProofUpload}
            className="hidden"
          />
          {!proofImage && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#111827] bg-white hover:bg-[#D9F238] text-xs font-bold text-[#111827] whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Attach Screenshot</span>
            </button>
          )}
        </div>

        {proofImage && isSafeRasterDataUrl(proofImage) && (
          <div className="flex items-center justify-between gap-3 p-2.5 bg-white border border-[#CBD5E1] rounded-lg">
            <div className="flex items-center gap-2.5 min-w-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={proofImage}
                alt="Uploaded UPI payment receipt"
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded object-cover border border-[#CBD5E1] shrink-0"
              />
              <span className="text-xs font-semibold text-[#0F766E] truncate">
                Payment receipt attached
              </span>
            </div>
            <button
              type="button"
              onClick={() => onChangeProofImage(null)}
              aria-label="Remove payment screenshot"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {uploadError && (
          <p className="text-[11px] font-semibold text-[#B91C1C]">{uploadError}</p>
        )}
      </div>

      {/* Zero-Fee Verification Note */}
      <div className="pt-2 border-t border-[#111827]/15 flex items-center gap-2 text-[11px] text-[#334155]">
        <ShieldCheck className="w-4 h-4 text-[#0F766E] shrink-0" aria-hidden="true" />
        <span>
          <strong>0% gateway fee:</strong> Your order logs as{' '}
          <strong>Pending Verification</strong> until True Colors matches your UTR in their
          bank app.
        </span>
      </div>
    </div>
  );
}
