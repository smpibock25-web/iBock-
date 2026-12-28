import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

interface UseDictationMicOptions {
  /** Called whenever live or finalized dictation text should update the editable input box. NEVER auto-sends! */
  onTranscriptUpdate: (newFullText: string) => void;
  /** Returns current text inside the editable message box when recording starts */
  getCurrentText: () => string;
  useCloudTts: boolean;
}

/**
 * Reliable Iraqi Arabic voice-to-text dictation hook.
 * Exact user workflow: Press Mic → Speak → Text appears live inside the editable box →
 * Press Stop Mic → Edit text if desired → Press Send manually.
 * Uses dual engine: Web Speech API for live preview + MediaRecorder -> /api/transcribe
 * (real Gemini gemini-3.5-transcribe) fallback if browser SpeechRecognition fails or returns empty.
 */
export function useDictationMic({
  onTranscriptUpdate,
  getCurrentText,
  useCloudTts,
}: UseDictationMicOptions) {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [micError, setMicError] = useState('');
  const [liveHint, setLiveHint] = useState('');

  const recordingRef = useRef(false);
  const baseTextRef = useRef('');
  const finalizedRef = useRef('');
  const interimRef = useRef('');
  const gotAnySpeechTextRef = useRef(false);
  const speechFailedRef = useRef(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaChunksRef = useRef<Blob[]>([]);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterRafRef = useRef<number | null>(null);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const synthTimerRef = useRef<number | null>(null);
  const onUpdateRef = useRef(onTranscriptUpdate);
  const getCurrentTextRef = useRef(getCurrentText);
  const useCloudTtsRef = useRef(useCloudTts);

  useEffect(() => {
    onUpdateRef.current = onTranscriptUpdate;
  }, [onTranscriptUpdate]);

  useEffect(() => {
    getCurrentTextRef.current = getCurrentText;
  }, [getCurrentText]);

  useEffect(() => {
    useCloudTtsRef.current = useCloudTts;
  }, [useCloudTts]);

  const composeText = useCallback(() => {
    const pieces = [baseTextRef.current.trim(), finalizedRef.current.trim(), interimRef.current.trim()].filter(Boolean);
    return pieces.join(' ');
  }, []);

  const stopMeterAndStream = useCallback(() => {
    if (meterRafRef.current !== null) {
      cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const transcribeBlobViaServer = useCallback(async (blob: Blob) => {
    if (blob.size < 800) return;
    setIsTranscribing(true);
    setLiveHint('جاري تحويل الصوت إلى نص بدقة...');
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = String(reader.result || '');
          const comma = dataUrl.indexOf(',');
          resolve(comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl);
        };
        reader.onerror = () => reject(new Error('تعذر قراءة التسجيل الصوتي.'));
        reader.readAsDataURL(blob);
      });

      const resp = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType: blob.type || 'audio/webm',
        }),
      });
      const data = (await resp.json()) as { text?: string; error?: string };
      if (!resp.ok) throw new Error(data.error || 'تعذر تحويل الصوت إلى نص.');

      const transcribed = (data.text || '').trim();
      if (transcribed) {
        finalizedRef.current = transcribed;
        interimRef.current = '';
        onUpdateRef.current(
          [baseTextRef.current.trim(), transcribed].filter(Boolean).join(' ')
        );
        setLiveHint('تم تحويل كلامك إلى نص — تكدر تعدله وبعدها تضغط إرسال.');
      } else {
        setMicError('ما سمعنا كلام واضح بالتسجيل، جرّب تقترب من المايك وتحچي بصوت أوضح.');
      }
    } catch (err) {
      setMicError(err instanceof Error ? err.message : 'صار خطأ أثناء تحويل الصوت إلى نص.');
    } finally {
      setIsTranscribing(false);
    }
  }, []);

  const startRecording = useCallback(async () => {
    if (recordingRef.current || isTranscribing) return;
    setMicError('');
    setLiveHint('');

    // Save whatever text the user already typed so dictation appends cleanly
    baseTextRef.current = getCurrentTextRef.current().trim();
    finalizedRef.current = '';
    interimRef.current = '';
    gotAnySpeechTextRef.current = false;
    speechFailedRef.current = false;
    mediaChunksRef.current = [];

    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError('متصفحك ما يدعم الوصول للميكروفون.');
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setMicError('ما قدرنا نوصل للميكروفون. تأكد من السماح بالمايك من إعدادات المتصفح.');
      return;
    }

    micStreamRef.current = stream;
    recordingRef.current = true;
    setIsRecording(true);
    setLiveHint('المايك شغّال — احچي باللهجة العراقية والكلام ينكتب بالمربع...');

    // Live audio level visualizer for 3D Mouse Lava
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      const meter = () => {
        if (!recordingRef.current) return;
        analyser.getByteFrequencyData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i];
        setAudioLevel(Math.min(1, sum / buf.length / 95));
        meterRafRef.current = requestAnimationFrame(meter);
      };
      meterRafRef.current = requestAnimationFrame(meter);
    } catch {
      // ignore meter failure
    }

    // Always record audio with MediaRecorder as rock-solid Gemini STT fallback
    if (typeof MediaRecorder !== 'undefined') {
      try {
        const mimeOptions = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
        const chosenMime = mimeOptions.find((m) => MediaRecorder.isTypeSupported?.(m));
        const recorder = chosenMime
          ? new MediaRecorder(stream, { mimeType: chosenMime })
          : new MediaRecorder(stream);

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) mediaChunksRef.current.push(ev.data);
        };

        recorder.onstop = () => {
          const chunks = mediaChunksRef.current;
          mediaChunksRef.current = [];
          const finalType = recorder.mimeType || 'audio/webm';
          stopMeterAndStream();

          // If browser SpeechRecognition gave live text cleanly, keep it instantly!
          // Otherwise, transcribe the real recorded audio via Gemini /api/transcribe!
          if (!gotAnySpeechTextRef.current || speechFailedRef.current) {
            if (chunks.length > 0) {
              const blob = new Blob(chunks, { type: finalType });
              void transcribeBlobViaServer(blob);
            }
          } else {
            // Finalize text cleanly in the box so user can edit and press Send
            interimRef.current = '';
            onUpdateRef.current(composeText());
            setLiveHint('تمت الكتابة — تكدر تعدل النص وبعدها تضغط إرسال.');
          }
        };

        mediaRecorderRef.current = recorder;
        recorder.start(250);
      } catch {
        // continue with SpeechRecognition only
      }
    }

    // Start live Web Speech API for real-time text inside the message box
    const Ctor = getSpeechRecognitionCtor();
    if (Ctor) {
      try {
        const rec = new Ctor();
        rec.lang = 'ar-IQ';
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 1;

        rec.onresult = (event) => {
          let newFinal = '';
          let newInterim = '';
          for (let i = 0; i < event.results.length; i++) {
            const t = event.results[i][0]?.transcript || '';
            if (event.results[i].isFinal) newFinal += `${t} `;
            else newInterim += t;
          }
          finalizedRef.current = newFinal.trim();
          interimRef.current = newInterim.trim();
          if (finalizedRef.current || interimRef.current) {
            gotAnySpeechTextRef.current = true;
            onUpdateRef.current(composeText());
          }
        };

        rec.onerror = (ev) => {
          if (ev.error === 'language-not-supported') {
            rec.lang = 'ar-SA';
            try {
              rec.start();
            } catch {
              speechFailedRef.current = true;
            }
          } else if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
            speechFailedRef.current = true;
          }
        };

        rec.onend = () => {
          // Keep recognition alive if user hasn't pressed Stop Mic yet
          if (recordingRef.current && !speechFailedRef.current) {
            try {
              rec.start();
            } catch {
              // fallback MediaRecorder will cover it on stop
            }
          }
        };

        recognitionRef.current = rec;
        rec.start();
      } catch {
        speechFailedRef.current = true;
      }
    } else {
      speechFailedRef.current = true;
    }
  }, [composeText, isTranscribing, stopMeterAndStream, transcribeBlobViaServer]);

  const stopRecording = useCallback(() => {
    if (!recordingRef.current) return;
    recordingRef.current = false;
    setIsRecording(false);

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        stopMeterAndStream();
      }
      mediaRecorderRef.current = null;
    } else {
      stopMeterAndStream();
      if (gotAnySpeechTextRef.current) {
        interimRef.current = '';
        onUpdateRef.current(composeText());
        setLiveHint('تمت الكتابة — تكدر تعدل النص وبعدها تضغط إرسال.');
      }
    }
  }, [composeText, stopMeterAndStream]);

  const toggleRecording = useCallback(() => {
    if (recordingRef.current) {
      stopRecording();
    } else {
      void startRecording();
    }
  }, [startRecording, stopRecording]);

  // Optional speech synthesis / Gemini TTS playback (never auto-records or steals mic!)
  const stopSpeaking = useCallback(() => {
    if (audioElRef.current) {
      try {
        audioElRef.current.pause();
        audioElRef.current.src = '';
      } catch {
        // ignore
      }
      audioElRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    if (synthTimerRef.current !== null) {
      window.clearInterval(synthTimerRef.current);
      synthTimerRef.current = null;
    }
    setIsSpeaking(false);
    if (!recordingRef.current) setAudioLevel(0);
  }, []);

  const speakBrowser = useCallback(
    (cleanText: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(cleanText);
        const voices = window.speechSynthesis.getVoices();
        const arVoice =
          voices.find((v) => v.lang.toLowerCase().includes('ar-iq')) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('ar'));
        if (arVoice) {
          utter.voice = arVoice;
          utter.lang = arVoice.lang;
        } else {
          utter.lang = 'ar-SA';
        }
        utter.rate = 1.02;
        setIsSpeaking(true);
        if (synthTimerRef.current !== null) window.clearInterval(synthTimerRef.current);
        synthTimerRef.current = window.setInterval(() => {
          setAudioLevel(0.32 + Math.random() * 0.5);
        }, 90);
        utter.onend = () => stopSpeaking();
        utter.onerror = () => stopSpeaking();
        window.speechSynthesis.speak(utter);
      } catch {
        stopSpeaking();
      }
    },
    [stopSpeaking]
  );

  const speak = useCallback(
    async (text: string) => {
      const cleanText = text
        .replace(/```[\s\S]*?```/g, ' كتبتلك الكود على الشاشة. ')
        .replace(/[#*_`>~]/g, '')
        .trim();
      if (!cleanText) return;
      stopSpeaking();

      if (useCloudTtsRef.current) {
        try {
          setIsSpeaking(true);
          const resp = await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: cleanText.slice(0, 500) }),
          });
          if (!resp.ok) throw new Error('TTS failed');
          const data = (await resp.json()) as { audioBase64?: string; mimeType?: string };
          if (!data.audioBase64) throw new Error('Empty audio');
          const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
          audioElRef.current = audio;
          if (synthTimerRef.current !== null) window.clearInterval(synthTimerRef.current);
          synthTimerRef.current = window.setInterval(() => {
            setAudioLevel(0.38 + Math.random() * 0.52);
          }, 80);
          audio.onended = () => stopSpeaking();
          audio.onerror = () => speakBrowser(cleanText);
          await audio.play();
          return;
        } catch {
          // graceful fallback
        }
      }
      speakBrowser(cleanText);
    },
    [speakBrowser, stopSpeaking]
  );

  useEffect(() => {
    return () => {
      stopRecording();
      stopSpeaking();
    };
  }, [stopRecording, stopSpeaking]);

  return {
    isRecording,
    isTranscribing,
    isSpeaking,
    audioLevel,
    micError,
    liveHint,
    clearHint: () => {
      setLiveHint('');
      setMicError('');
    },
    startRecording,
    stopRecording,
    toggleRecording,
    speak,
    stopSpeaking,
  };
}
