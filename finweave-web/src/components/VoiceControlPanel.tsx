import { AlertTriangle, Radio, Volume2, Square, ShieldCheck } from 'lucide-react';
import { Badge, Button } from './ui';
import { detectInAppBrowser } from '../services/voice-recorder';
import {
  clearHandsFreePendingConfirmations,
  getReadAloudPreference,
  grantVoicePrivacyConsent,
  hasVoicePrivacyConsent,
  listHandsFreePendingConfirmations,
  setReadAloudPreference,
  VOICE_PRIVACY_LINES,
  type ReadAloudPreference,
} from '../services/voice-tts';
import { useState } from 'react';

export type VoicePhase = 'idle' | 'listening' | 'transcribing' | 'thinking' | 'speaking';

export function VoiceControlPanel({
  phase,
  handsFree,
  rmsLevel,
  countdownSec,
  noisyHint,
  errorNotice,
  lastSpokenSentText,
  onToggleHandsFree,
  onStopSpeaking,
  onCancelAndEditLast,
  onReplayLast,
}: {
  phase: VoicePhase;
  handsFree: boolean;
  rmsLevel: number;
  countdownSec: number | null;
  noisyHint: string;
  errorNotice: string;
  lastSpokenSentText: string;
  onToggleHandsFree: () => void;
  onStopSpeaking: () => void;
  onCancelAndEditLast: (text: string) => void;
  onReplayLast?: () => void;
}) {
  const [readPref, setReadPref] = useState<ReadAloudPreference | null>(() => getReadAloudPreference());
  const [voiceConsented, setVoiceConsented] = useState(() => hasVoicePrivacyConsent());
  const [pendingQueue, setPendingQueue] = useState(() => listHandsFreePendingConfirmations());
  const inApp = detectInAppBrowser();
  const phaseLabel =
    phase === 'listening'
      ? 'Đang nghe giọng nói…'
      : phase === 'transcribing'
        ? 'Đang chép lời (WAV 16 kHz)…'
        : phase === 'thinking'
          ? 'Trợ lý đang trả lời…'
          : phase === 'speaking'
            ? 'Đang đọc câu trả lời'
            : 'Sẵn sàng (Bấm giữ để nói)';

  const barWidthPct = Math.min(100, Math.round(rmsLevel * 600));

  return (
    <div className="card stack" style={{ padding: '8px 10px', gap: 6 }} data-testid="voice-control-panel">
      <div className="row between" style={{ gap: 8, flexWrap: 'wrap' }}>
        <span className="row small" style={{ gap: 6 }} aria-live="polite">
          {phase === 'speaking' ? <Volume2 size={15} /> : <Radio size={15} />}
          <strong>{phaseLabel}</strong>
          {countdownSec !== null && <Badge tone="warning">Tự cắt sau {countdownSec}s</Badge>}
        </span>
        <div className="row" style={{ gap: 6 }}>
          <span className="meta muted small">Giọng đọc do AI tạo</span>
          <Button
            type="button"
            variant={handsFree ? 'primary' : 'default'}
            onClick={onToggleHandsFree}
          >
            {handsFree ? 'Tắt rảnh tay' : 'Chế độ rảnh tay'}
          </Button>
          {phase === 'speaking' && (
            <Button type="button" variant="default" onClick={onStopSpeaking}>
              <Square size={13} /> Dừng nói
            </Button>
          )}
          {onReplayLast && phase === 'idle' && (
            <Button type="button" variant="ghost" onClick={onReplayLast}>
              Nghe lại
            </Button>
          )}
        </div>
      </div>

      {phase === 'listening' && (
        <div style={{ height: 6, background: 'var(--bg-muted, #e5e7eb)', borderRadius: 99, overflow: 'hidden' }} aria-label="Sóng âm micro">
          <div style={{ width: `${barWidthPct}%`, height: '100%', background: 'var(--color-primary, #15803d)', transition: 'width 80ms linear' }} />
        </div>
      )}

      {handsFree && (
        <p className="meta muted small" style={{ margin: 0 }}>
          Đừng dùng điện thoại khi đang lái xe. Hệ thống tự cắt câu sau 450 ms im lặng và tự tắt sau 60 giây không nói.
        </p>
      )}
      {noisyHint && (
        <p className="small" role="status" style={{ margin: 0, color: 'var(--color-warning)' }}>
          <AlertTriangle size={13} /> {noisyHint}
        </p>
      )}
      {inApp && (
        <p className="small" role="note" style={{ margin: 0, color: 'var(--color-warning)' }}>
          Bạn đang dùng trình duyệt trong app ({inApp === 'zalo' ? 'Zalo' : 'Messenger'}). Hãy mở bằng Chrome/Safari để thu âm ổn định nhất.
        </p>
      )}
      {errorNotice && <p className="notice error small" role="alert" style={{ margin: 0 }}>{errorNotice}</p>}
      {!voiceConsented && (
        <div className="notice info stack" style={{ padding: '6px 8px', gap: 4, margin: 0 }}>
          <span className="row small" style={{ gap: 6 }}>
            <ShieldCheck size={14} /> <strong>Quyền riêng tư giọng nói</strong>
          </span>
          {VOICE_PRIVACY_LINES.map((line) => (
            <span key={line} className="meta muted small">{line}</span>
          ))}
          <div className="row">
            <Button
              type="button"
              onClick={() => {
                grantVoicePrivacyConsent();
                setVoiceConsented(true);
              }}
            >
              Đồng ý mục đích giọng nói
            </Button>
          </div>
        </div>
      )}
      {readPref === null && (
        <div className="row between small" style={{ gap: 6, flexWrap: 'wrap' }}>
          <span>Đọc to câu trả lời?</span>
          <div className="row" style={{ gap: 4 }}>
            {(['always', 'when_spoken', 'never'] as const).map((m) => (
              <Button
                key={m}
                type="button"
                onClick={() => {
                  setReadAloudPreference(m);
                  setReadPref(m);
                }}
              >
                {m === 'always' ? 'Luôn đọc' : m === 'when_spoken' ? 'Chỉ khi tôi nói' : 'Không đọc'}
              </Button>
            ))}
          </div>
        </div>
      )}
      {pendingQueue.length > 0 && (
        <div className="row between notice small" style={{ margin: 0, padding: '6px 8px' }}>
          <span>Bạn có {pendingQueue.length} khoản chờ xác nhận (giọng nói không tự ghi).</span>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              clearHandsFreePendingConfirmations();
              setPendingQueue([]);
            }}
          >
            Đã duyệt
          </Button>
        </div>
      )}
      {lastSpokenSentText && (
        <div className="row between small" style={{ gap: 6 }}>
          <span className="meta muted">Đã gửi ngay câu nói: &ldquo;{lastSpokenSentText}&rdquo;</span>
          <Button type="button" variant="ghost" onClick={() => onCancelAndEditLast(lastSpokenSentText)}>
            Sửa
          </Button>
        </div>
      )}
    </div>
  );
}
