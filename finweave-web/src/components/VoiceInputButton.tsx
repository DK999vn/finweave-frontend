import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { detectVoiceCapability, getSpeechRecognitionCtor, normalizeVietnameseMoneySpeech, transcribeAudioClip } from '../services/voice';
import { grantVoicePrivacyConsent, hasVoicePrivacyConsent, stopTtsImmediately } from '../services/voice-tts';
import { clearBufferedRetryAudio, startVadRecorderSession, type VadSessionControls } from '../services/voice-recorder';

/**
 * Nút micro: bấm một lần để bắt đầu nói, bấm lần nữa để dừng (phản hồi 01/12/2026: kiểu "bấm giữ" cũ
 * khiến lần bấm đầu chỉ xin quyền rồi không ghi gì, và mọi đoạn thu âm đều phải qua backend nên chế độ
 * dữ liệu mẫu luôn báo "chưa nghe được").
 *
 * Ưu tiên nhận dạng giọng nói tiếng Việt có sẵn của trình duyệt (Chrome, Edge). Không có thì thu âm và
 * gửi lên /v2/ai/transcribe như trước.
 */
export function VoiceInputButton({
  disabled = false,
  onTranscript,
  onError,
  onRms,
  onCountdownSec,
  onNoisyEnvironment,
  onPhaseChange,
}: {
  disabled?: boolean;
  handsFree?: boolean;
  onTranscript: (text: string, isFinal: boolean) => void;
  onError?: (message: string) => void;
  onRms?: (rms: number) => void;
  onCountdownSec?: (sec: number | null) => void;
  onNoisyEnvironment?: () => void;
  onPhaseChange?: (phase: 'idle' | 'listening' | 'transcribing') => void;
}) {
  const capability = detectVoiceCapability();
  const useBrowserEngine = capability === 'speech_recognition';
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const recognitionRef = useRef<any>(null);
  const sessionRef = useRef<VadSessionControls | null>(null);
  const finalTextRef = useRef('');

  useEffect(() => () => {
    recognitionRef.current?.abort?.();
    sessionRef.current?.stop(true);
  }, []);

  if (capability === 'none') {
    return <span className="meta muted small">Trình duyệt này không hỗ trợ micro.</span>;
  }

  const finish = () => {
    setRecording(false);
    onPhaseChange?.('idle');
  };

  // ---- Nhận dạng trong trình duyệt ----
  const startBrowserRecognition = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return false;
    const rec = new Ctor();
    rec.lang = 'vi-VN';
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    finalTextRef.current = '';
    rec.onresult = (event: any) => {
      let interim = '';
      const from = typeof event.resultIndex === 'number' ? event.resultIndex : 0;
      for (let i = from; i < event.results.length; i++) {
        const piece = String(event.results[i][0]?.transcript ?? '');
        if (event.results[i].isFinal) finalTextRef.current += piece;
        else interim += piece;
      }
      const shown = (finalTextRef.current + interim).trim();
      if (shown) onTranscript(normalizeVietnameseMoneySpeech(shown), false);
    };
    rec.onerror = (event: any) => {
      const code = String(event?.error ?? '');
      if (code === 'aborted') return;
      onError?.(
        code === 'not-allowed' || code === 'service-not-allowed'
          ? 'Trình duyệt chưa cho phép dùng micro. Bấm biểu tượng ổ khóa trên thanh địa chỉ để cho phép.'
          : code === 'no-speech'
            ? 'Mình chưa nghe thấy gì, bạn thử nói lại nhé.'
            : code === 'network'
              ? 'Không kết nối được dịch vụ nhận dạng giọng nói của trình duyệt.'
              : 'Mình chưa nghe được, bạn gõ giúp mình nhé.',
      );
    };
    rec.onend = () => {
      recognitionRef.current = null;
      finish();
      // Như ChatGPT: nói xong thì chữ nằm sẵn trong ô nhập để người dùng xem lại rồi tự bấm gửi.
      const text = finalTextRef.current.trim();
      if (text) onTranscript(normalizeVietnameseMoneySpeech(text), false);
    };
    try {
      rec.start();
    } catch {
      return false;
    }
    recognitionRef.current = rec;
    return true;
  };

  // ---- Thu âm rồi gửi backend chép thành chữ ----
  const handleSegment = async (wavBlob: Blob) => {
    setTranscribing(true);
    onPhaseChange?.('transcribing');
    try {
      const res = await transcribeAudioClip(wavBlob);
      if (res.available && res.transcript) {
        clearBufferedRetryAudio();
        onTranscript(normalizeVietnameseMoneySpeech(res.transcript), false);
      } else {
        onError?.('Mình chưa nghe được, bạn gõ giúp mình nhé.');
      }
    } catch {
      onError?.('Mình chưa nghe được, bạn gõ giúp mình nhé.');
    } finally {
      setTranscribing(false);
      onPhaseChange?.('idle');
    }
  };

  const startRecorder = async () => {
    const ctrl = await startVadRecorderSession({
      handsFree: true,
      onRms: (r) => onRms?.(r),
      onCountdownSec: (s) => onCountdownSec?.(s),
      onNoisyEnvironment: () => onNoisyEnvironment?.(),
      onSegmentReady: (blob) => void handleSegment(blob),
      onAutoOff: (reason) => {
        sessionRef.current = null;
        finish();
        onError?.(reason);
      },
      onError: (msg) => {
        sessionRef.current = null;
        finish();
        onError?.(msg);
      },
    });
    if (!ctrl) return false;
    sessionRef.current = ctrl;
    return true;
  };

  const handleClick = async () => {
    if (disabled || transcribing) return;
    if (recording) {
      // Bấm lần hai: dừng. Trình duyệt trả câu cuối qua onend; bản thu âm được gửi đi chép.
      recognitionRef.current?.stop?.();
      if (sessionRef.current) {
        sessionRef.current.stop(false);
        sessionRef.current = null;
        finish();
      }
      return;
    }
    stopTtsImmediately();
    // FR-VOICE-07: chỉ mở micro sau khi người dùng đồng ý mục đích "Giọng nói".
    if (!hasVoicePrivacyConsent()) {
      const where = useBrowserEngine
        ? 'Giọng nói được trình duyệt của bạn (Chrome hoặc Edge) chuyển thành chữ qua dịch vụ của Google hoặc Microsoft.'
        : 'Đoạn thu âm được gửi tới máy chủ nhận dạng giọng nói để chép thành chữ và không lưu lại.';
      const agreed =
        typeof window !== 'undefined' && typeof window.confirm === 'function'
          ? window.confirm(`Trước khi bật micro:\n• ${where}\n• FinWeave không lưu đoạn thu âm.\n\nBạn đồng ý mục đích "Giọng nói" để tiếp tục?`)
          : false;
      if (!agreed) {
        onError?.('Chưa đồng ý mục đích Giọng nói nên chưa mở micro.');
        return;
      }
      grantVoicePrivacyConsent();
    }
    let started = useBrowserEngine ? startBrowserRecognition() : await startRecorder();
    if (!started && useBrowserEngine) started = await startRecorder();
    if (!started) {
      onError?.('Không mở được micro.');
      return;
    }
    setRecording(true);
    onPhaseChange?.('listening');
  };

  return (
    <button
      type="button"
      className={`btn icon-btn voice-btn${recording ? ' recording' : ''}`}
      aria-label={recording ? 'Đang nghe, bấm để dừng' : 'Bấm để nói tiếng Việt'}
      aria-pressed={recording}
      title={recording ? 'Bấm để dừng' : 'Bấm để nói'}
      disabled={disabled || transcribing}
      onClick={() => void handleClick()}
    >
      {recording ? <Square size={16} /> : <Mic size={18} />}
    </button>
  );
}
