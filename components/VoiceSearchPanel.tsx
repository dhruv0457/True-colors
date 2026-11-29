'use client';

import {
  Mic,
  Loader2,
  Volume2,
  VolumeX,
  Sparkles,
  X,
} from 'lucide-react';
import type { InlineVoiceStatus } from '@/hooks/use-voice-search';
import type { SmartSearchResponse } from '@/lib/smart-search-types';

/**
 * Inline vibrating microphone button placed directly inside search bars.
 * No hovering popups or floating overlays — vibrates, pulses, and animates waves right in place.
 */
export function VoiceMicButton({
  status,
  onClick,
  size = 'sm',
  accentHex = '#172554',
}: {
  status: InlineVoiceStatus;
  onClick: () => void;
  size?: 'sm' | 'md';
  accentHex?: string;
}) {
  const isListening = status === 'listening';
  const isAnalyzing = status === 'analyzing';
  const isSpeaking = status === 'speaking';

  const dimClass = size === 'md' ? 'w-8 h-8' : 'w-7 h-7';
  const iconClass = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';

  const label = isListening
    ? 'Stop voice listening'
    : isAnalyzing
      ? 'Understanding your voice search'
      : isSpeaking
        ? 'Stop voice-over playback'
        : 'Start voice search';

  return (
    <div className="inline-flex items-center gap-1.5 shrink-0">
      {/* Live inline equalizer wave bars right inside the search bar while listening */}
      {isListening && (
        <span
          aria-hidden="true"
          className="inline-flex items-end gap-[2px] h-3.5 px-1"
        >
          <span
            className="w-[2.5px] h-3.5 rounded-full bg-[#0F766E] tc-wave-bar"
            style={{ animationDelay: '0ms' }}
          />
          <span
            className="w-[2.5px] h-3.5 rounded-full bg-[#172554] tc-wave-bar"
            style={{ animationDelay: '140ms' }}
          />
          <span
            className="w-[2.5px] h-3.5 rounded-full bg-[#0F766E] tc-wave-bar"
            style={{ animationDelay: '280ms' }}
          />
          <span
            className="w-[2.5px] h-3.5 rounded-full bg-[#172554] tc-wave-bar"
            style={{ animationDelay: '90ms' }}
          />
        </span>
      )}

      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        aria-pressed={isListening}
        title={
          isListening
            ? 'Listening — tap to finish'
            : isAnalyzing
              ? 'Understanding what you meant...'
              : 'Tap and speak in English or Hinglish'
        }
        className={`relative ${dimClass} rounded-full border border-[#111827] flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
          isListening
            ? 'bg-[#D9F238] text-[#111827] border-2 tc-mic-vibrate shadow-[0_0_0_2px_rgba(217,242,56,0.55)]'
            : isAnalyzing
              ? 'bg-[#172554] text-[#D9F238]'
              : isSpeaking
                ? 'text-[#D9F238]'
                : 'bg-[#F7F5EE] text-[#111827] hover:bg-[#D9F238]'
        }`}
        style={isSpeaking ? { backgroundColor: accentHex } : undefined}
      >
        {isListening && (
          <>
            <span
              aria-hidden="true"
              className="absolute -inset-1 rounded-full bg-[#D9F238] opacity-60 animate-ping pointer-events-none"
            />
            <span
              aria-hidden="true"
              className="absolute -inset-0.5 rounded-full border border-[#111827]/40 animate-pulse pointer-events-none"
            />
          </>
        )}
        <span className="relative z-10 flex items-center justify-center">
          {isAnalyzing ? (
            <Loader2 className={`${iconClass} animate-spin`} />
          ) : isSpeaking ? (
            <Volume2 className={`${iconClass} animate-pulse`} />
          ) : (
            <Mic className={iconClass} />
          )}
        </span>
      </button>
    </div>
  );
}

/**
 * Compact inline banner rendered INSIDE the search dropdown or ABOVE the catalog grid.
 * Never floats or hovers over the page.
 */
export function SmartSearchInlineBanner({
  isListening,
  isAnalyzing,
  smartResult,
  smartError,
  voiceOverEnabled,
  ttsSupported,
  onToggleVoiceOver,
  onClear,
  compact = false,
}: {
  isListening: boolean;
  isAnalyzing: boolean;
  smartResult: SmartSearchResponse | null;
  smartError: string | null;
  voiceOverEnabled: boolean;
  ttsSupported: boolean;
  onToggleVoiceOver: () => void;
  onClear?: () => void;
  compact?: boolean;
}) {
  if (!isListening && !isAnalyzing && !smartResult && !smartError) {
    return null;
  }

  if (isListening) {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`${
          compact
            ? 'px-3.5 py-2.5 border-b border-[#111827]/15'
            : 'mb-4 px-4 py-3 rounded-xl border-2 border-[#111827] shadow-[3px_3px_0px_#111827]'
        } bg-[#F5FBD1] text-[#111827] flex items-center justify-between gap-3 text-xs`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-[#0F766E] animate-ping shrink-0" />
          <p className="font-bold truncate">
            Listening — speak naturally in English or Hinglish (e.g. &ldquo;mujhe ₹500 ke pages chahiye&rdquo;)
          </p>
        </div>
      </div>
    );
  }

  if (isAnalyzing) {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`${
          compact
            ? 'px-3.5 py-2.5 border-b border-[#111827]/15'
            : 'mb-4 px-4 py-3 rounded-xl border-2 border-[#111827] shadow-[3px_3px_0px_#111827]'
        } bg-[#EEF2FF] text-[#172554] flex items-center gap-2.5 text-xs font-bold`}
      >
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        <span>Understanding what you meant and matching catalog...</span>
      </div>
    );
  }

  if (smartError) {
    return (
      <div
        role="status"
        className={`${
          compact
            ? 'px-3.5 py-2 border-b border-[#111827]/15'
            : 'mb-4 px-4 py-2.5 rounded-xl border-2 border-[#B45309]/40'
        } bg-[#FEF3C7] text-[#78350F] flex items-center justify-between gap-2 text-xs font-semibold`}
      >
        <span>{smartError}</span>
        {onClear && (
          <button
            type="button"
            onClick={onClear}
            aria-label="Dismiss smart search message"
            className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/5 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  }

  if (!smartResult) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`${
        compact
          ? 'px-3.5 py-2.5 border-b-2 border-[#111827]'
          : 'mb-5 px-4 py-3 rounded-xl border-2 border-[#111827] shadow-[3px_3px_0px_#111827]'
      } ${
        smartResult.exactMatchAvailable
          ? 'bg-[#ECFDF5] text-[#111827]'
          : 'bg-[#FFFBEB] text-[#111827]'
      } flex items-start justify-between gap-3`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#172554] text-[#D9F238] font-mono text-[10px] font-bold uppercase tracking-wider">
            <Sparkles className="w-3 h-3" />
            <span>Smart Search</span>
          </span>
          <span className="text-xs font-extrabold text-[#111827]">
            {smartResult.identifiedConcept}
          </span>
          {!smartResult.exactMatchAvailable && (
            <span className="px-1.5 py-0.5 rounded bg-[#FEF3C7] border border-[#B45309]/40 text-[10px] font-bold text-[#92400E]">
              Closest alternatives
            </span>
          )}
        </div>
        <p className="mt-1 text-xs text-[#374151] leading-snug">
          {smartResult.understandingNote}
        </p>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {ttsSupported && (
          <button
            type="button"
            onClick={onToggleVoiceOver}
            aria-label={voiceOverEnabled ? 'Mute voice-over reply' : 'Unmute voice-over reply'}
            title={voiceOverEnabled ? 'Voice-over ON (click to mute)' : 'Voice-over muted (click to enable)'}
            className="w-7 h-7 rounded-full bg-white border border-[#111827]/25 hover:border-[#111827] flex items-center justify-center text-[#172554] cursor-pointer"
          >
            {voiceOverEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-[#6B7280]" />
            )}
          </button>
        )}
        {onClear && (
          <button
            type="button"
            onClick={onClear}
            aria-label="Clear smart search match"
            className="w-7 h-7 rounded-full bg-white border border-[#111827]/25 hover:border-[#111827] flex items-center justify-center text-[#4B5563] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
