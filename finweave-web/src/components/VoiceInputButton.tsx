import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { Button } from './ui';
import {
  detectVoiceCapability,
  getSpeechRecognitionCtor,
  normalizeVietnameseMoneySpeech,
  transcribeAudioClip,
} from '../services/voice';

export function VoiceInputButton({
  disabled = false,
  onTranscript,
  onError,
}: {
  disabled?: boolean;
  onTranscript: (text: string, isFinal: boolean) => void;
  onError?: (message: string) => void;
}) {
  const capability = detectVoiceCapability();
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const recognitionRef = useRef<any>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      try {
        recognitionRef.current?.stop?.();
      } catch {}
      try {
        recorderRef.current?.stop?.();
      } catch {}
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  if (capability === 'none') return null;

  const stopAll = () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    try {
      recognitionRef.current?.stop?.();
    } catch {}
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {}
    }
    setRecording(false);
  };

  const handleToggle = async () => {
    if (disabled || transcribing) return;
    if (recording) {
      stopAll();
      return;
    }

    const SpeechCtor = getSpeechRecognitionCtor();
    if (SpeechCtor) {
      try {
        const rec = new SpeechCtor();
        recognitionRef.current = rec;
        rec.lang = 'vi-VN';
        rec.interimResults = true;
        rec.continuous = false;
        rec.onresult = (event: any) => {
          let combined = '';
          let isFinal = false;
          const results = event?.results ?? [];
          for (let i = 0; i < results.length; i++) {
            const item = results[i];
            if (item?.[0]?.transcript) {
              combined += (combined ? ' ' : '') + String(item[0].transcript);
            }
            if (item?.isFinal) isFinal = true;
          }
          const clean = combined.trim();
          if (clean) {
            onTranscript(isFinal ? normalizeVietnameseMoneySpeech(clean) : clean, isFinal);
          }
          if (isFinal) setRecording(false);
        };
        rec.onerror = (ev: any) => {
          setRecording(false);
          if (ev?.error && ev.error !== 'aborted') {
            onError?.('Chưa nhận diện được giọng nói tiếng Việt. Thử nói gần micro hơn hoặc nhập văn bản.');
          }
        };
        rec.onend = () => setRecording(false);
        setRecording(true);
        rec.start();
        return;
      } catch {
        setRecording(false);
      }
    }

    // Fallback Path: MediaRecorder -> /v2/ai/transcribe (Safari / Firefox / noisy fallback)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        setRecording(false);
        if (!chunks.length) return;
        setTranscribing(true);
        try {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          const res = await transcribeAudioClip(blob);
          if (res.available && res.transcript) {
            onTranscript(res.transcript, true);
          } else {
            onError?.('Chưa bật chép lời giọng nói phía server hoặc không nghe rõ.');
          }
        } catch {
          onError?.('Không thể chuyển đổi giọng nói lúc này.');
        } finally {
          setTranscribing(false);
        }
      };
      setRecording(true);
      recorder.start();
      timerRef.current = window.setTimeout(() => stopAll(), 20000);
    } catch {
      setRecording(false);
      onError?.('Không có quyền truy cập microphone.');
    }
  };

  return (
    <Button
      type="button"
      className={`icon-btn voice-btn${recording ? ' recording' : ''}`}
      aria-label={recording ? 'Dừng ghi âm giọng nói' : 'Nhập giọng nói tiếng Việt'}
      aria-pressed={recording}
      title={
        transcribing
          ? 'Đang chuyển đổi giọng nói tiếng Việt…'
          : recording
            ? 'Đang nghe tiếng Việt — bấm để dừng'
            : 'Nhập bằng giọng nói tiếng Việt (vi-VN)'
      }
      disabled={disabled || transcribing}
      onClick={() => void handleToggle()}
    >
      {recording ? <Square size={16} /> : <Mic size={17} />}
    </Button>
  );
}
