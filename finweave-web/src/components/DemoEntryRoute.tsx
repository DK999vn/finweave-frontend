import { loadGovernanceState, saveGovernanceState } from '../domain/data-governance';
import { useState, type FormEvent } from 'react';
import { Button } from './ui';
import { BrandLogo } from './BrandLogo';
import { dataMode } from '../services/api';

const isMockMode = dataMode === 'synthetic_mock';

export interface DemoSessionIdentity {
  sessionId?: string;
  email: string;
  name: string;
  expiresAt: number;
  deviceId: string | null;
  role: 'owner';
  synthetic: boolean;
  isSandbox: boolean;
}

export async function requestDemoSession(consents: string[]): Promise<any> {
  if (isMockMode) {
    const res = await fetch('/__mock/v1/demo/sandbox', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-FinWeave-Synthetic': 'true' },
      body: JSON.stringify({ scenario: 'F-MOMO-DEMO', consents }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.profile) {
      throw new Error(json?.message || 'Không thể khởi tạo dữ liệu mẫu.');
    }
    return json;
  }
  const base = ((typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_API_URL : '') || '').replace(/\/$/, '');
  const res = await fetch(`${base}/v2/demo/sandbox`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-FW-Client': 'web' },
    body: JSON.stringify({ scenario: 'F-MOMO-DEMO', consents }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.profile) {
    throw new Error(json?.message || 'Dữ liệu mẫu chưa được bật trên máy chủ (FW_ENABLE_DEMO_SANDBOX=1).');
  }
  return json;
}

export function DemoEntryRoute({
  onSessionReady,
}: {
  onSessionReady: (identity: DemoSessionIdentity, workspaceId: string | null) => void;
}) {
  const [analysisConsent, setAnalysisConsent] = useState(true);
  const [ocrConsent, setOcrConsent] = useState(true);
  const [voiceConsent, setVoiceConsent] = useState(false);
  const [adviceConsent, setAdviceConsent] = useState(true); // M04-T06: dữ liệu mẫu, bật sẵn để thấy khả năng chi trả
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const consents: string[] = [];
      if (analysisConsent) consents.push('transaction_analysis');
      if (ocrConsent) consents.push('ocr_receipts');
      if (voiceConsent) consents.push('voice_recording');
      if (adviceConsent) consents.push('personalized_advice');
      const gov = loadGovernanceState();
      saveGovernanceState({ ...gov, consents: adviceConsent ? [...new Set([...gov.consents, 'personalized_advice' as const])] : gov.consents.filter((c) => c !== 'personalized_advice') });
      const json = await requestDemoSession(consents);
      onSessionReady(
        {
          ...json.profile,
          sessionId: json.session?.sessionId,
          expiresAt: Date.parse(json.session?.expiresAt || new Date(Date.now() + 14400_000).toISOString()),
          deviceId: json.session?.deviceId ?? null,
          role: 'owner',
          synthetic: Boolean(json.synthetic),
          isSandbox: true,
        },
        json.workspaceId ? String(json.workspaceId) : null,
      );
    } catch (ex: any) {
      setError(ex?.message || 'Không thể mở không gian dữ liệu mẫu lúc này.');
      setBusy(false);
    }
  };

  return (
    <main className="auth-shell" data-testid="sandbox-entry-page">
      <div className="auth-card">
        <div className="auth-header">
          <BrandLogo />
          <h1>Dùng thử với dữ liệu mẫu</h1>
          <p className="meta">
            <strong>Dữ liệu ở đây là dữ liệu mẫu</strong> (không dùng OTP, phiên tối đa 24 giờ, mức AI mặc định: Cùng làm).
          </p>
        </div>
        <form className="stack" data-testid="sandbox-consent-form" onSubmit={(e) => void handleSubmit(e)}>
          <label className="check">
            <input
              type="checkbox"
              data-testid="consent-transaction-analysis"
              checked={analysisConsent}
              onChange={(e) => setAnalysisConsent(e.target.checked)}
            />
            <span>Phân tích chi tiêu và gợi ý lập kế hoạch trên dữ liệu mẫu</span>
          </label>
          <label className="check">
            <input
              type="checkbox"
              data-testid="consent-ocr-receipts"
              checked={ocrConsent}
              onChange={(e) => setOcrConsent(e.target.checked)}
            />
            <span>Đọc ảnh hóa đơn / ảnh giao dịch (OCR) khi bạn tải lên</span>
          </label>
          <label className="check">
            <input
              type="checkbox"
              data-testid="consent-voice-recording"
              checked={voiceConsent}
              onChange={(e) => setVoiceConsent(e.target.checked)}
            />
            <span>
              Ghi âm giọng nói để chuyển thành chữ (đoạn thu âm của bạn là dữ liệu thật nên chỉ bật khi bạn muốn dùng micro)
            </span>
          </label>
          <label className="check">
            <input
              type="checkbox"
              data-testid="consent-personalized-advice"
              checked={adviceConsent}
              onChange={(e) => setAdviceConsent(e.target.checked)}
            />
            <span>Cá nhân hóa tư vấn và mua sắm: dùng số liệu mẫu để chấm khả năng chi trả khi bạn hỏi mua món gì</span>
          </label>
          {error && (
            <div className="notice error" role="alert">
              {error}
            </div>
          )}
          <Button type="submit" variant="primary" data-testid="sandbox-start-btn" disabled={busy}>
            {busy ? 'Đang khởi tạo không gian mẫu…' : 'Bắt đầu dùng thử'}
          </Button>
        </form>
      </div>
    </main>
  );
}
