'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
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

const VOICE_OVER_PREF_KEY = 'tc_voice_over_enabled_v1';

export type VoiceStatus = 'idle' | 'listening' | 'speaking' | 'error';

export interface VoiceExecutionResult {
  actionSummary: string;
  spokenFeedback?: string;
}

export interface UseVoiceSearchOptions {
  currentStore: VoiceStoreContext;
  onExecuteAction: (
    action: VoiceCommandAction,
    rawTranscript: string
  ) => VoiceExecutionResult | void;
}

export function useVoiceSearch({
  currentStore,
  onExecuteAction,
}: UseVoiceSearchOptions) {
  const [panelOpen, setPanelOpen] = useState(false);
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [speechSupported, setSpeechSupported] = useState<boolean>(true);
  const [ttsSupported, setTtsSupported] = useState<boolean>(true);
  const [voiceOverEnabled, setVoiceOverEnabled] = useState<boolean>(true);
  const [lang, setLang] = useState<'en-IN' | 'en-US'>('en-IN');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [lastTranscript, setLastTranscript] = useState('');
  const [lastActionSummary, setLastActionSummary] = useState('');
  const [lastSpokenText, setLastSpokenText] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const onExecuteRef = useRef(onExecuteAction);
  const voiceOverEnabledRef = useRef(voiceOverEnabled);
  const langRef = useRef(lang);
  const currentStoreRef = useRef(currentStore);

  useEffect(() => {
    onExecuteRef.current = onExecuteAction;
  }, [onExecuteAction]);

  useEffect(() => {
    voiceOverEnabledRef.current = voiceOverEnabled;
  }, [voiceOverEnabled]);

  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  useEffect(() => {
    currentStoreRef.current = currentStore;
  }, [currentStore]);

  // Hydrate browser capabilities and voice-over preference on client mount
  useEffect(() => {
    queueMicrotask(() => {
      setSpeechSupported(isSpeechRecognitionSupported());
      setTtsSupported(isSpeechSynthesisSupported());
      try {
        const saved = window.localStorage.getItem(VOICE_OVER_PREF_KEY);
        if (saved === 'false') {
          setVoiceOverEnabled(false);
        }
      } catch {
        // Ignore storage read errors
      }
    });

    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore abort errors
        }
        recognitionRef.current = null;
      }
      stopVoiceOver();
    };
  }, []);

  const announce = useCallback((text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setLastSpokenText(clean);

    if (!voiceOverEnabledRef.current || !isSpeechSynthesisSupported()) {
      setStatus('idle');
      return;
    }

    speakVoiceOver(clean, {
      enabled: true,
      lang: langRef.current,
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
        // Ignore stop errors
      }
      recognitionRef.current = null;
    }
    setInterimTranscript('');
    setStatus((prev) => (prev === 'listening' ? 'idle' : prev));
  }, []);

  const runTranscript = useCallback(
    (transcript: string) => {
      const clean = transcript.trim();
      if (!clean) return;

      stopListening();
      setErrorMessage(null);
      setInterimTranscript('');
      setLastTranscript(clean);

      const action = parseVoiceCommand(clean, {
        currentStore: currentStoreRef.current,
      });

      const execResult = onExecuteRef.current(action, clean);
      const summary = execResult?.actionSummary || action.spokenReply;
      const reply = execResult?.spokenFeedback || action.spokenReply;

      setLastActionSummary(summary);
      announce(reply);
    },
    [announce, stopListening]
  );

  const startListening = useCallback(() => {
    setPanelOpen(true);
    setErrorMessage(null);
    stopVoiceOver();

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSpeechSupported(false);
      setStatus('error');
      setErrorMessage(
        'Live microphone voice recognition is not supported in this browser. Tap a command below or type what you want to say.'
      );
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore abort errors
      }
      recognitionRef.current = null;
    }

    try {
      const recognition = new Ctor();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.lang = langRef.current;

      let finalCaptured = '';

      recognition.onstart = () => {
        setStatus('listening');
        setInterimTranscript('');
        setErrorMessage(null);
      };

      recognition.onresult = (event) => {
        let interim = '';
        let finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript ?? '';
          if (result.isFinal) {
            finalText += text;
          } else {
            interim += text;
          }
        }
        if (interim) {
          setInterimTranscript(interim.trim());
        }
        if (finalText.trim()) {
          finalCaptured = finalText.trim();
          setInterimTranscript(finalCaptured);
        }
      };

      recognition.onerror = (event) => {
        recognitionRef.current = null;
        if (event.error === 'aborted') {
          setStatus('idle');
          return;
        }
        setStatus('error');
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setErrorMessage(
            'Microphone access was blocked. Allow mic permission in your browser, or tap a voice command below.'
          );
        } else if (event.error === 'no-speech') {
          setErrorMessage('No speech detected. Tap the microphone and speak clearly.');
        } else if (event.error === 'network') {
          setErrorMessage(
            'Voice recognition service is currently unavailable. Tap a command below or type it in.'
          );
        } else {
          setErrorMessage(
            'Could not capture voice audio right now. Tap a quick command or type what you would like to do.'
          );
        }
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        if (finalCaptured) {
          runTranscript(finalCaptured);
        } else {
          setStatus((prev) => (prev === 'listening' ? 'idle' : prev));
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setStatus('error');
      setErrorMessage(
        'Could not start microphone listening. Tap a command below or type your request.'
      );
    }
  }, [runTranscript]);

  const toggleListening = useCallback(() => {
    if (status === 'listening') {
      stopListening();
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
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const replayLastSpoken = useCallback(() => {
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

  const closePanel = useCallback(() => {
    stopListening();
    stopVoiceOver();
    setPanelOpen(false);
    setStatus('idle');
  }, [stopListening]);

  // Global keyboard shortcut: Alt+V opens voice search, Escape closes voice panel
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        toggleListening();
      } else if (e.key === 'Escape' && panelOpen) {
        closePanel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closePanel, panelOpen, toggleListening]);

  return {
    panelOpen,
    setPanelOpen,
    status,
    isListening: status === 'listening',
    isSpeaking: status === 'speaking',
    speechSupported,
    ttsSupported,
    voiceOverEnabled,
    lang,
    setLang,
    interimTranscript,
    lastTranscript,
    lastActionSummary,
    lastSpokenText,
    errorMessage,
    startListening,
    stopListening,
    toggleListening,
    toggleVoiceOver,
    runTranscript,
    replayLastSpoken,
    closePanel,
  };
}
