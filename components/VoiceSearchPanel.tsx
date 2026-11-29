'use client';

import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Mic,
  MicOff,
  Square,
  Volume2,
  VolumeX,
  X,
  CornerDownLeft,
  RotateCcw,
  Keyboard,
} from 'lucide-react';
import type { VoiceStoreContext } from '@/lib/voice-commands';
import type { VoiceStatus } from '@/hooks/use-voice-search';

const SUGGESTED_COMMANDS: Record<VoiceStoreContext, string[]> = {
  landing: [
    'Ceramic mugs',
    'Archival notebooks',
    'Open Stationery Store',
    'Open Print Studio',
    'Track my order',
  ],
  stationery: [
    'Bulk paper packs',
    'Notebooks under 1500',
    'Show best sellers',
    'Add notebook to cart',
    'Open my cart',
  ],
  printing: [
    'Ceramic mugs',
    'T-Shirt',
    'Sort lowest price first',
    'Add mug to cart',
    'Open my cart',
  ],
  gifts: [
    'Ready to gift',
    'Custom engraved gifts',
    'Sort top rated',
    'Open my cart',
    'Clear filters',
  ],
};

const WAVE_HEIGHTS = [10, 22, 14, 28, 16, 24, 12];

export function VoiceMicButton({
  isListening,
  isSpeaking,
  onClick,
  size = 'sm',
  accentHex = '#172554',
}: {
  isListening: boolean;
  isSpeaking?: boolean;
  onClick: () => void;
  size?: 'sm' | 'md';
  accentHex?: string;
}) {
  const dimClass = size === 'md' ? 'w-8 h-8' : 'w-7 h-7';
  const iconClass = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={isListening ? 'Stop voice search' : 'Start voice search'}
      aria-pressed={isListening}
      title={isListening ? 'Stop voice search (Alt+V)' : 'Voice search & commands (Alt+V)'}
      className={`relative ${dimClass} rounded-full border border-[#111827] flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
        isListening
          ? 'bg-[#D9F238] text-[#111827]'
          : isSpeaking
            ? 'text-[#D9F238]'
            : 'bg-[#F7F5EE] text-[#111827] hover:bg-[#D9F238]'
      }`}
      style={isSpeaking && !isListening ? { backgroundColor: accentHex } : undefined}
    >
      {isListening && (
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full bg-[#D9F238] opacity-60 animate-ping pointer-events-none"
        />
      )}
      <span className="relative z-10 flex items-center justify-center">
        {isListening ? (
          <Square className="w-3 h-3 fill-current" />
        ) : isSpeaking ? (
          <Volume2 className={iconClass} />
        ) : (
          <Mic className={iconClass} />
        )}
      </span>
    </button>
  );
}

export function VoiceFloatingTrigger({
  isListening,
  isSpeaking,
  panelOpen,
  onClick,
  accentHex = '#172554',
}: {
  isListening: boolean;
  isSpeaking: boolean;
  panelOpen: boolean;
  onClick: () => void;
  accentHex?: string;
}) {
  if (panelOpen) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Open voice search and voice-over commands"
      title="Speak to search, filter, or navigate (Alt+V)"
      className={`fixed bottom-5 right-4 sm:right-5 z-40 tactile-btn h-12 px-4 rounded-full inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
        isListening
          ? 'bg-[#D9F238] text-[#111827]'
          : 'text-[#F7F5EE]'
      }`}
      style={!isListening ? { backgroundColor: accentHex } : undefined}
    >
      <span className="relative flex items-center justify-center">
        {isListening && (
          <span
            aria-hidden="true"
            className="absolute -inset-1.5 rounded-full bg-[#111827]/20 animate-ping"
          />
        )}
        {isSpeaking ? (
          <Volume2 className="w-4 h-4 text-[#D9F238]" />
        ) : (
          <Mic className={`w-4 h-4 ${isListening ? 'text-[#111827]' : 'text-[#D9F238]'}`} />
        )}
      </span>
      <span className="hidden sm:inline">
        {isListening ? 'Listening...' : isSpeaking ? 'Speaking...' : 'Voice Search'}
      </span>
    </button>
  );
}

export interface VoiceCommandDockProps {
  open: boolean;
  storeContext: VoiceStoreContext;
  accentHex?: string;
  status: VoiceStatus;
  speechSupported: boolean;
  ttsSupported: boolean;
  voiceOverEnabled: boolean;
  lang: 'en-IN' | 'en-US';
  interimTranscript: string;
  lastTranscript: string;
  lastActionSummary: string;
  lastSpokenText: string;
  errorMessage: string | null;
  onToggleListening: () => void;
  onToggleVoiceOver: () => void;
  onChangeLang: (next: 'en-IN' | 'en-US') => void;
  onRunTranscript: (text: string) => void;
  onReplaySpoken: () => void;
  onClose: () => void;
}

export function VoiceCommandDock({
  open,
  storeContext,
  accentHex = '#172554',
  status,
  speechSupported,
  ttsSupported,
  voiceOverEnabled,
  lang,
  interimTranscript,
  lastTranscript,
  lastActionSummary,
  lastSpokenText,
  errorMessage,
  onToggleListening,
  onToggleVoiceOver,
  onChangeLang,
  onRunTranscript,
  onReplaySpoken,
  onClose,
}: VoiceCommandDockProps) {
  const [typedCommand, setTypedCommand] = useState('');
  const [showTypeBox, setShowTypeBox] = useState(false);

  const isListening = status === 'listening';
  const isSpeaking = status === 'speaking';
  const suggestions = SUGGESTED_COMMANDS[storeContext];
  const shouldShowTextFallback = showTypeBox || !speechSupported || status === 'error';

  const handleSubmitTyped = (e: FormEvent) => {
    e.preventDefault();
    const clean = typedCommand.trim();
    if (!clean) return;
    onRunTranscript(clean);
    setTypedCommand('');
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ opacity: 0, y: 20, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.96 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          role="dialog"
          data-voice-dock="true"
          aria-label="Voice Search and Voice-Over Assistant"
          className="fixed bottom-3 left-3 right-3 sm:left-auto sm:bottom-5 sm:right-5 sm:w-[400px] z-50 bg-[#F7F5EE] border-2 border-[#111827] rounded-2xl shadow-[6px_6px_0px_#111827] overflow-hidden"
        >
          {/* Header Bar */}
          <div
            className="px-4 py-3 text-[#F7F5EE] border-b-2 border-[#111827] flex items-center justify-between gap-2"
            style={{ backgroundColor: accentHex }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-[#D9F238] text-[#111827] border border-[#111827] flex items-center justify-center shrink-0">
                {isSpeaking ? (
                  <Volume2 className="w-4 h-4" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
              </span>
              <div className="min-w-0">
                <p className="font-display text-sm font-extrabold leading-tight truncate">
                  Voice Search
                </p>
                <p className="text-[10px] font-mono uppercase tracking-wider text-[#D9F238] truncate">
                  {isListening
                    ? 'Listening now...'
                    : isSpeaking
                      ? 'Speaking voice-over...'
                      : status === 'error'
                        ? 'Mic standby · Tap or type'
                        : 'Speak a product or command'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {ttsSupported && (
                <button
                  type="button"
                  onClick={onToggleVoiceOver}
                  aria-label={
                    voiceOverEnabled
                      ? 'Mute spoken voice-over feedback'
                      : 'Enable spoken voice-over feedback'
                  }
                  aria-pressed={voiceOverEnabled}
                  className={`h-7 px-2 rounded-full border border-[#111827] text-[10px] font-mono font-bold uppercase inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    voiceOverEnabled
                      ? 'bg-[#D9F238] text-[#111827]'
                      : 'bg-white/15 text-[#F7F5EE] hover:bg-white/25'
                  }`}
                >
                  {voiceOverEnabled ? (
                    <>
                      <Volume2 className="w-3 h-3" />
                      <span>Voice On</span>
                    </>
                  ) : (
                    <>
                      <VolumeX className="w-3 h-3" />
                      <span>Muted</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close voice search panel"
                className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 text-[#F7F5EE] flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Interactive Mic + Live Transcript Area */}
          <div className="p-4 space-y-3.5">
            <div className="flex items-center gap-3.5 bg-white border-2 border-[#111827] rounded-xl p-3">
              <button
                type="button"
                onClick={onToggleListening}
                aria-label={isListening ? 'Stop listening' : 'Tap to speak'}
                className={`relative w-12 h-12 rounded-full border-2 border-[#111827] flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95 ${
                  isListening
                    ? 'bg-[#D9F238] text-[#111827] shadow-[2px_2px_0px_#111827]'
                    : 'bg-[#172554] text-[#D9F238] shadow-[3px_3px_0px_#111827] hover:bg-[#0F766E]'
                }`}
              >
                {isListening && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full bg-[#D9F238] opacity-50 animate-ping pointer-events-none"
                  />
                )}
                <span className="relative z-10">
                  {isListening ? (
                    <Square className="w-4 h-4 fill-current" />
                  ) : !speechSupported ? (
                    <MicOff className="w-5 h-5" />
                  ) : (
                    <Mic className="w-5 h-5" />
                  )}
                </span>
              </button>

              <div className="min-w-0 flex-1">
                {/* Animated Audio Equalizer Bars */}
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div
                    aria-hidden="true"
                    className="flex items-center gap-1 h-5"
                  >
                    {WAVE_HEIGHTS.map((maxH, idx) => (
                      <motion.span
                        key={idx}
                        animate={
                          isListening || isSpeaking
                            ? {
                                height: [4, maxH, 6, Math.max(8, maxH - 6), 4],
                              }
                            : { height: 4 }
                        }
                        transition={
                          isListening || isSpeaking
                            ? {
                                duration: 0.75 + idx * 0.08,
                                repeat: Infinity,
                                ease: 'easeInOut',
                              }
                            : { duration: 0.2 }
                        }
                        className={`w-1 rounded-full ${
                          isListening
                            ? 'bg-[#0F766E]'
                            : isSpeaking
                              ? 'bg-[#1E40AF]'
                              : 'bg-[#111827]/25'
                        }`}
                      />
                    ))}
                  </div>

                  {/* Accent / Recognition Language Toggle */}
                  <div className="flex items-center gap-1">
                    {(['en-IN', 'en-US'] as const).map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => onChangeLang(code)}
                        aria-label={`Set voice language to ${code}`}
                        className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded border cursor-pointer transition-colors ${
                          lang === code
                            ? 'bg-[#111827] text-[#D9F238] border-[#111827]'
                            : 'bg-[#F7F5EE] text-[#4B5563] border-[#CBD5E1] hover:border-[#111827]'
                        }`}
                      >
                        {code === 'en-IN' ? 'IN' : 'US'}
                      </button>
                    ))}
                  </div>
                </div>

                <p className="text-xs font-bold text-[#111827] leading-snug break-words">
                  {interimTranscript ? (
                    <span className="italic text-[#0F766E]">
                      &ldquo;{interimTranscript}&rdquo;
                    </span>
                  ) : lastTranscript ? (
                    <span>Heard: &ldquo;{lastTranscript}&rdquo;</span>
                  ) : isListening ? (
                    'Speak now — e.g. "Notebooks under 1500" or "Open Print Studio"'
                  ) : (
                    'Tap the mic and say what you want to find or open.'
                  )}
                </p>
              </div>
            </div>

            {/* Spoken Voice-Over / Action Confirmation */}
            {lastActionSummary && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-start justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#ECFDF5] border border-[#0F766E]/40 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0F766E]">
                    Voice-Over Action
                  </p>
                  <p className="mt-0.5 font-bold text-[#111827] leading-snug">
                    {lastActionSummary}
                  </p>
                </div>
                {ttsSupported && lastSpokenText && (
                  <button
                    type="button"
                    onClick={onReplaySpoken}
                    aria-label="Replay spoken voice-over"
                    title="Replay voice-over"
                    className="w-7 h-7 rounded-lg bg-white border border-[#111827]/20 hover:border-[#111827] text-[#0F766E] flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Honest Mic Error / Fallback Notice */}
            {errorMessage && (
              <p
                role="alert"
                className="px-3 py-2 rounded-xl bg-[#FEF3C7] border border-[#B45309]/40 text-[11px] font-semibold text-[#78350F] leading-snug"
              >
                {errorMessage}
              </p>
            )}

            {/* Quick Voice Command Chips */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#4B5563]">
                  Say or tap a command
                </p>
                {speechSupported && status !== 'error' && (
                  <button
                    type="button"
                    onClick={() => setShowTypeBox((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-[#1E40AF] hover:underline cursor-pointer"
                  >
                    <Keyboard className="w-3 h-3" />
                    <span>{showTypeBox ? 'Hide keyboard' : 'Type command'}</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {suggestions.map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => onRunTranscript(phrase)}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-[#111827]/25 hover:border-[#111827] hover:bg-[#D9F238] text-[11px] font-bold text-[#111827] transition-colors cursor-pointer"
                  >
                    &ldquo;{phrase}&rdquo;
                  </button>
                ))}
              </div>
            </div>

            {/* Type-to-Run Fallback Input */}
            {shouldShowTextFallback && (
              <form onSubmit={handleSubmitTyped} className="flex items-center gap-1.5 pt-1">
                <input
                  type="text"
                  value={typedCommand}
                  onChange={(e) => setTypedCommand(e.target.value)}
                  placeholder='Type a spoken command (e.g. "Mugs under 1500")'
                  aria-label="Type a voice command"
                  className="flex-1 min-w-0 h-9 px-3 text-xs bg-white border-2 border-[#111827] rounded-full text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
                />
                <button
                  type="submit"
                  aria-label="Run voice command"
                  className="h-9 px-3 rounded-full bg-[#172554] text-[#D9F238] border-2 border-[#111827] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer hover:bg-[#0F766E] transition-colors shrink-0"
                >
                  <span>Go</span>
                  <CornerDownLeft className="w-3.5 h-3.5" />
                </button>
              </form>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
