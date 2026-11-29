'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Product } from '@/lib/catalog';
import {
  getSpeechRecognitionCtor,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  speakVoiceOver,
  stopVoiceOver,
  type BrowserSpeechRecognition,
} from '@/lib/voice-speech';
import {
  parseVoiceCommand,
  type VoiceCommandAction,
  type VoiceStoreContext,
} from '@/lib/voice-commands';
import {
  isSimpleDirectActionQuery,
  serializeCatalogForSmartSearch,
  type SmartSearchResponse,
} from '@/lib/smart-search-types';

const VOICE_OVER_PREF_KEY = 'tc_voice_over_enabled_v1';

export type InlineVoiceStatus = 'idle' | 'listening' | 'analyzing' | 'speaking';

export interface UseVoiceSearchOptions {
  currentStore: VoiceStoreContext;
  catalog: Product[];
  onTranscriptLive: (text: string) => void;
  onDirectAction: (action: VoiceCommandAction) => { spokenFeedback?: string } | void;
  onSmartResult: (result: SmartSearchResponse, rawQuery: string) => void;
  onNotice?: (message: string) => void;
}

export function useVoiceSearch({
  currentStore,
  catalog,
  onTranscriptLive,
  onDirectAction,
  onSmartResult,
  onNotice,
}: UseVoiceSearchOptions) {
  const [status, setStatus] = useState<InlineVoiceStatus>('idle');
  const [voiceOverEnabled, setVoiceOverEnabled] = useState<boolean>(true);
  const [ttsSupported, setTtsSupported] = useState<boolean>(true);
  const [smartResult, setSmartResult] = useState<SmartSearchResponse | null>(null);
  const [smartQuery, setSmartQuery] = useState<string>('');
  const [smartError, setSmartError] = useState<string | null>(null);
  const [lastSpokenText, setLastSpokenText] = useState<string>('');

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const voiceOverEnabledRef = useRef(voiceOverEnabled);
  const catalogRef = useRef(catalog);
  const currentStoreRef = useRef(currentStore);
  const onTranscriptLiveRef = useRef(onTranscriptLive);
  const onDirectActionRef = useRef(onDirectAction);
  const onSmartResultRef = useRef(onSmartResult);
  const onNoticeRef = useRef(onNotice);

  useEffect(() => {
    voiceOverEnabledRef.current = voiceOverEnabled;
  }, [voiceOverEnabled]);

  useEffect(() => {
    catalogRef.current = catalog;
  }, [catalog]);

  useEffect(() => {
    currentStoreRef.current = currentStore;
  }, [currentStore]);

  useEffect(() => {
    onTranscriptLiveRef.current = onTranscriptLive;
  }, [onTranscriptLive]);

  useEffect(() => {
    onDirectActionRef.current = onDirectAction;
  }, [onDirectAction]);

  useEffect(() => {
    onSmartResultRef.current = onSmartResult;
  }, [onSmartResult]);

  useEffect(() => {
    onNoticeRef.current = onNotice;
  }, [onNotice]);

  useEffect(() => {
    queueMicrotask(() => {
      setTtsSupported(isSpeechSynthesisSupported());
      try {
        const saved = window.localStorage.getItem(VOICE_OVER_PREF_KEY);
        if (saved === 'false') {
          setVoiceOverEnabled(false);
        }
      } catch {
        // Ignore storage errors
      }
    });

    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore
        }
        recognitionRef.current = null;
      }
      abortControllerRef.current?.abort();
      stopVoiceOver();
    };
  }, []);

  const announce = useCallback((text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setLastSpokenText(clean);

    if (!voiceOverEnabledRef.current || !isSpeechSynthesisSupported()) {
      setStatus((prev) => (prev === 'speaking' ? 'idle' : prev));
      return;
    }

    speakVoiceOver(clean, {
      enabled: true,
      lang: 'en-IN',
      onStart: () => setStatus('speaking'),
      onEnd: () => {
        setStatus((prev) => (prev === 'speaking' ? 'idle' : prev));
      },
    });
  }, []);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    setStatus((prev) => (prev === 'listening' ? 'idle' : prev));
  }, []);

  const clearSmartResult = useCallback(() => {
    abortControllerRef.current?.abort();
    setSmartResult(null);
    setSmartQuery('');
    setSmartError(null);
  }, []);

  const runSmartSearch = useCallback(
    async (rawText: string, options?: { speak?: boolean }) => {
      const clean = rawText.trim();
      if (!clean) {
        clearSmartResult();
        return;
      }

      const shouldSpeak = options?.speak ?? false;
      setSmartError(null);

      // Ultra-fast 0ms path for simple direct English navigation/cart/tracker commands
      if (isSimpleDirectActionQuery(clean)) {
        const action = parseVoiceCommand(clean, {
          currentStore: currentStoreRef.current,
        });
        const directRes = onDirectActionRef.current(action);
        const reply = directRes?.spokenFeedback || action.spokenReply;
        setSmartResult(null);
        setSmartQuery('');
        if (shouldSpeak) {
          announce(reply);
        }
        return;
      }

      // Cancel any in-flight smart search request
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setStatus('analyzing');
      setSmartQuery(clean);

      try {
        const serializedCatalog = serializeCatalogForSmartSearch(catalogRef.current);
        const res = await fetch('/api/smart-search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            query: clean,
            currentStore: currentStoreRef.current,
            catalog: serializedCatalog,
          }),
        });

        const payload = (await res.json()) as SmartSearchResponse & { error?: string };

        if (controller.signal.aborted) return;

        if (!res.ok) {
          const errMsg =
            payload?.error || 'Smart search is temporarily unavailable. Showing standard text matches.';
          setSmartError(errMsg);
          setSmartResult(null);
          setStatus('idle');
          return;
        }

        setSmartResult(payload);
        setSmartError(null);
        setStatus('idle');
        onSmartResultRef.current(payload, clean);

        if (shouldSpeak && payload.spokenReply) {
          announce(payload.spokenReply);
        } else if (payload.spokenReply) {
          setLastSpokenText(payload.spokenReply);
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        const msg = 'Could not reach Smart Search right now. Showing standard text matches.';
        setSmartError(msg);
        setSmartResult(null);
        setStatus('idle');
      }
    },
    [announce, clearSmartResult]
  );

  const startListening = useCallback(() => {
    stopVoiceOver();
    setSmartError(null);

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || !isSpeechRecognitionSupported()) {
      onNoticeRef.current?.(
        'Voice mic is not supported in this browser — type in English or Hinglish and press Enter for Smart Search.'
      );
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }

    // Subtle real device vibration on supported phones when pressing the mic
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([25, 30, 25]);
      } catch {
        // Ignore vibration permission restrictions
      }
    }

    try {
      const recognition = new Ctor();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.lang = 'en-IN';

      let latestTranscript = '';

      recognition.onstart = () => {
        setStatus('listening');
      };

      recognition.onresult = (event) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i++) {
          combined += event.results[i][0]?.transcript ?? '';
        }
        const live = combined.trim();
        if (live) {
          latestTranscript = live;
          // Print live spoken words straight into the search bar!
          onTranscriptLiveRef.current(live);
        }
      };

      recognition.onerror = (event) => {
        recognitionRef.current = null;
        if (event.error === 'aborted') {
          setStatus('idle');
          return;
        }
        setStatus('idle');
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          onNoticeRef.current?.(
            'Allow microphone access to speak, or type in English / Hinglish and press Enter for Smart Search.'
          );
        } else if (event.error === 'no-speech') {
          onNoticeRef.current?.('No voice detected. Tap the mic and speak clearly.');
        } else {
          onNoticeRef.current?.(
            'Could not capture mic audio. Type your request and press Enter for Smart Search.'
          );
        }
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        if (latestTranscript) {
          void runSmartSearch(latestTranscript, { speak: true });
        } else {
          setStatus((prev) => (prev === 'listening' ? 'idle' : prev));
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setStatus('idle');
      onNoticeRef.current?.(
        'Could not start microphone. Type in English or Hinglish and press Enter for Smart Search.'
      );
    }
  }, [runSmartSearch]);

  const toggleMic = useCallback(() => {
    if (status === 'listening') {
      stopListening();
    } else if (status === 'speaking') {
      stopVoiceOver();
      setStatus('idle');
    } else if (status === 'analyzing') {
      abortControllerRef.current?.abort();
      setStatus('idle');
    } else {
      startListening();
    }
  }, [startListening, status, stopListening]);

  const toggleVoiceOver = useCallback(() => {
    setVoiceOverEnabled((prev) => {
      const next = !prev;
      if (!next) {
        stopVoiceOver();
        setStatus((curr) => (curr === 'speaking' ? 'idle' : curr));
      }
      try {
        window.localStorage.setItem(VOICE_OVER_PREF_KEY, String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const replayVoiceOver = useCallback(() => {
    if (!lastSpokenText) return;
    if (!voiceOverEnabledRef.current) {
      setVoiceOverEnabled(true);
      voiceOverEnabledRef.current = true;
      try {
        window.localStorage.setItem(VOICE_OVER_PREF_KEY, 'true');
      } catch {
        // Ignore
      }
    }
    announce(lastSpokenText);
  }, [announce, lastSpokenText]);

  return {
    status,
    isListening: status === 'listening',
    isAnalyzing: status === 'analyzing',
    isSpeaking: status === 'speaking',
    voiceOverEnabled,
    ttsSupported,
    smartResult,
    smartQuery,
    smartError,
    lastSpokenText,
    toggleMic,
    stopListening,
    runSmartSearch,
    clearSmartResult,
    toggleVoiceOver,
    replayVoiceOver,
  };
}
