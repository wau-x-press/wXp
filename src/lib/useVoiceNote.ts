import { useCallback, useEffect, useRef, useState } from 'react';

function getSR(): (new () => any) | null {
  const w = window as any;
  if (w.wxpDesktop) return null; // Windows app: no Chrome speech service; use Win+H (Windows dictation)
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export interface VoiceNoteResult { transcript: string; durationSec: number; }

/** One-tap voice note: text-only speech-to-text (Web Speech). No audio is recorded or stored. */
export function useVoiceNote(onDone: (r: VoiceNoteResult) => void) {
  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const recRef = useRef<any>(null);
  const finalRef = useRef('');
  const liveRef = useRef('');
  const activeRef = useRef(false);
  const startedAtRef = useRef(0);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => setElapsed(Math.round((Date.now() - startedAtRef.current) / 1000)), 500);
    return () => clearInterval(t);
  }, [recording]);

  const start = useCallback(() => {
    const SR = getSR();
    if (!SR || activeRef.current) return;
    finalRef.current = ''; liveRef.current = '';
    setTranscript(''); setElapsed(0);
    activeRef.current = true;
    startedAtRef.current = Date.now();
    setRecording(true);
    const rec = new SR();
    rec.lang = 'en-US'; rec.continuous = true; rec.interimResults = true;
    rec.onresult = (e: any) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalRef.current += (finalRef.current ? ' ' : '') + t.trim();
        else interim += t;
      }
      liveRef.current = (finalRef.current + ' ' + interim).trim();
      setTranscript(liveRef.current);
    };
    rec.onend = () => { if (activeRef.current) setTimeout(() => { if (activeRef.current) try { rec.start(); } catch { /* */ } }, 250); };
    rec.onerror = (e: any) => {
      if (['not-allowed', 'service-not-allowed'].includes(e?.error)) { activeRef.current = false; setRecording(false); }
    };
    recRef.current = rec;
    try { rec.start(); } catch { /* */ }
  }, []);

  const stop = useCallback(() => {
    if (!activeRef.current) return;
    activeRef.current = false;
    setRecording(false);
    try { recRef.current?.stop(); } catch { /* */ }
    recRef.current = null;
    const durationSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
    // give speech recognition a moment to deliver its final words
    setTimeout(() => onDoneRef.current({ transcript: (finalRef.current || liveRef.current).trim(), durationSec }), 500);
  }, []);

  const toggle = useCallback(() => { activeRef.current ? stop() : start(); }, [start, stop]);
  useEffect(() => () => { activeRef.current = false; try { recRef.current?.abort(); } catch { /* */ } }, []);

  const supported = typeof window !== 'undefined' && !!getSR();
  return { recording, transcript, elapsed, toggle, supported };
}

export const fmtDuration = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
