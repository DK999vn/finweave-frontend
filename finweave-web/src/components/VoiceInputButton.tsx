import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { detectVoiceCapability, normalizeVietnameseMoneySpeech, transcribeAudioClip } from '../services/voice';
import { grantVoicePrivacyConsent, hasVoicePrivacyConsent, stopTtsImmediately } from '../services/voice-tts';
import {
  clearBufferedRetryAudio,
  requestMicPermissionOnly,
  startVadRecorderSession,
  type VadSessionControls,
} from '../services/voice-recorder';

export function VoiceInputButton({
  disabled = false,
  handsFree = false,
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
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [permissionPrimed, setPermissionPrimed] = useState(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const sessionRef = useRef<VadSessionControls | null>(null);
  const cancelledHoldRef = useRef(false);

  useEffect(() => {
    return () => {
      sessionRef.current?.stop(true);
    };
  }, []);

  if (capability === 'none') {
    return <span className="meta muted small">Thiết bị không hỗ trợ micro.</span>;
  }

  const handleSegment = async (wavBlob: Blob) => {
    if (cancelledHoldRef.current) return;
    setTranscribing(true);
    onPhaseChange?.('transcribing');
    try {
      const res = await transcribeAudioClip(wavBlob);
      if (res.available && res.transcript) {
        clearBufferedRetryAudio();
        onTranscript(normalizeVietnameseMoneySpeech(res.transcript), true);
      } else {
        onError?.('Mình chưa nghe được, bạn gõ giúp mình nhé (audio được giữ tạm để thử lại).');
      }
    } catch {
      onError?.('Mình chưa nghe được, bạn gõ giúp mình nhé.');
    } finally {
      setTranscribing(false);
      onPhaseChange?.(recording ? 'listening' : 'idle');
    }
  };

  const startSession = async () => {
    cancelledHoldRef.current = false;
    const ctrl = await startVadRecorderSession({
      handsFree,
      onRms: (r) => onRms?.(r),
      onCountdownSec: (s) => onCountdownSec?.(s),
      onNoisyEnvironment: () => onNoisyEnvironment?.(),
      onSegmentReady: (blob) => void handleSegment(blob),
      onAutoOff: (reason) => {
        setRecording(false);
        onPhaseChange?.('idle');
        onError?.(reason);
      },
      onError: (msg) => {
        setRecording(false);
        onPhaseChange?.('idle');
        onError?.(msg);
      },
    });
    if (ctrl) {
      sessionRef.current = ctrl;
      setRecording(true);
      onPhaseChange?.('listening');
    }
  };

  const handlePointerDown = async () => {
    if (disabled || transcribing) return;
    stopTtsImmediately();
    // FR-VOICE-07: Never call getUserMedia before user grants explicit voice_recording consent
    if (!hasVoicePrivacyConsent()) {
      const agreed =
        typeof window !== 'undefined' && typeof window.confirm === 'function'
          ? window.confirm(
              'Trước khi bật micro:\n• Đoạn thu âm tới Groq (Mỹ) để chép thành chữ, không lưu.\n• Câu trả lời tới Microsoft Azure để đọc to, không lưu.\n\nBạn đồng ý mục đích "Giọng nói" để tiếp tục?',
            )
          : false;
      if (!agreed) {
        onError?.('Chưa đồng ý mục đích Giọng nói nên chưa mở micro.');
        return;
      }
      grantVoicePrivacyConsent();
    }
    if (handsFree) {
      if (recording) {
        sessionRef.current?.stop(true);
        sessionRef.current = null;
        setRecording(false);
        onPhaseChange?.('idle');
      } else {
        await startSession();
      }
      return;
    }
    // FR-VOICE-01: First press asks permission ONLY without recording while dialog is open
    if (!permissionPrimed) {
      const perm = await requestMicPermissionOnly();
      if (!perm.ok) {
        onError?.(perm.error ?? 'Không thể mở micro.');
        return;
      }
      setPermissionPrimed(true);
      onError?.('Đã cấp quyền micro. Bấm giữ nút để nói, kéo ngón tay ra ngoài để hủy.');
      return;
    }
    await startSession();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (handsFree || !recording || !btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const out =
      e.clientX < rect.left - 32 ||
      e.clientX > rect.right + 32 ||
      e.clientY < rect.top - 32 ||
      e.clientY > rect.bottom + 32;
    if (out) {
      cancelledHoldRef.current = true;
      sessionRef.current?.stop(true);
      sessionRef.current = null;
      setRecording(false);
      onPhaseChange?.('idle');
      onError?.('Đã hủy thu âm (kéo ngón tay ra khỏi nút).');
    }
  };

  const handlePointerUp = () => {
    if (handsFree || !recording) return;
    sessionRef.current?.stop(cancelledHoldRef.current);
    sessionRef.current = null;
    setRecording(false);
    onPhaseChange?.('idle');
  };

  return (
    <button
      ref={btnRef}
      type="button"
      className={`btn icon-btn voice-btn${recording ? ' recording' : ''}`}
      style={{ touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', minWidth: 56, minHeight: 56 }}
      aria-label={recording ? 'Đang nghe — thả hoặc kéo ra để hủy' : 'Bấm giữ để nói tiếng Việt'}
      aria-pressed={recording}
      title={handsFree ? 'Nhấn để bật/tắt rảnh tay' : 'Bấm giữ để nói (lần đầu cấp quyền micro)'}
      disabled={disabled || transcribing}
      onPointerDown={() => void handlePointerDown()}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {recording ? <Square size={16} /> : <Mic size={18} />}
    </button>
  );
}
