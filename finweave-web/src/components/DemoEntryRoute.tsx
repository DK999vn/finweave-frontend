import { loadGovernanceState, saveGovernanceState } from '../domain/data-governance';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from './ui';
import { BrandLogo } from './BrandLogo';
import { dataMode } from '../services/api';
import { takeTurnstileHeader } from '../services/turnstile';
import { ensureServerAwake, serverLikelyAwake, warmUpServer, SERVER_WAKING_MESSAGE } from '../services/server-wakeup';
import { TurnstileWidget } from './TurnstileWidget';
import thanTaiArt from '../assets/optimized/uxui/than-tai.webp';
import '../features/auth.css';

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
    headers: { 'Content-Type': 'application/json', 'X-FW-Client': 'web', ...takeTurnstileHeader() },
    body: JSON.stringify({ scenario: 'F-MOMO-DEMO', consents }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.profile) {
    // Không đọc được JSON là phản hồi của tầng hosting (máy chủ đang dậy), không phải của FinWeave.
    throw new Error(json?.message || 'Chưa mở được dữ liệu mẫu vì máy chủ chưa sẵn sàng. Hãy bấm lại sau ít giây.');
  }
  return json;
}

export function DemoEntryRoute({
  onSessionReady,
}: {
  onSessionReady: (identity: DemoSessionIdentity, workspaceId: string | null) => void;
}) {
  const [analysisConsent, setAnalysisConsent] = useState(false); // CON-L02: mặc định chưa đồng ý
  const [ocrConsent, setOcrConsent] = useState(false);
  const [voiceConsent, setVoiceConsent] = useState(false);
  const [adviceConsent, setAdviceConsent] = useState(false);
  const [adult, setAdult] = useState(false); // CON-V03: phải tự tích, không tích sẵn
  const [humanOk, setHumanOk] = useState(true); // FR-AUTH-14: Turnstile ở /sandbox
  const [turnstileRound, setTurnstileRound] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [waking, setWaking] = useState(false);

  // Đánh thức máy chủ ngay khi mở màn, trong lúc người dùng còn đang chọn.
  useEffect(() => {
    if (!isMockMode) warmUpServer();
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!adult) {
      setError('FinWeave chỉ dành cho người từ 18 tuổi. Hãy tích ô xác nhận đủ 18 tuổi để tiếp tục.');
      return;
    }
    if (!humanOk) {
      setError('Đang kiểm tra kết nối an toàn. Chờ ô kiểm tra hiện dấu tích rồi bấm lại.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const consents: string[] = ['age_18_plus'];
      if (analysisConsent) consents.push('transaction_analysis');
      if (ocrConsent) consents.push('ocr_receipts');
      if (voiceConsent) consents.push('voice_recording');
      if (adviceConsent) consents.push('personalized_advice');
      const gov = loadGovernanceState();
      saveGovernanceState({ ...gov, consents: adviceConsent ? [...new Set([...gov.consents, 'personalized_advice' as const])] : gov.consents.filter((c) => c !== 'personalized_advice') });
      if (!isMockMode && !serverLikelyAwake()) {
        setWaking(true);
        try {
          await ensureServerAwake();
        } finally {
          setWaking(false);
        }
      }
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
      setTurnstileRound((n) => n + 1); // mã Turnstile dùng một lần: lấy mã mới cho lần bấm sau
      setBusy(false);
    }
  };

  return (
    <main className="auth-shell" data-testid="sandbox-entry-page">
      <div className="auth-card demo-entry-card stack">
        <div className="auth-header">
          <BrandLogo />
        </div>
        <div className="demo-entry-hero">
          <img className="demo-entry-art" src={thanTaiArt} alt="" aria-hidden="true" width={68} height={68} />
          <div>
            <h1>Dùng thử với dữ liệu mẫu</h1>
            <p className="meta">
              <strong>Dữ liệu ở đây là dữ liệu mẫu</strong> (không dùng mã xác nhận, phiên tối đa 24 giờ, mức AI mặc định: Cùng làm).
            </p>
          </div>
        </div>
        <form className="stack" data-testid="sandbox-consent-form" onSubmit={(e) => void handleSubmit(e)}>
          <div className="demo-consent-list">
            <label className="demo-consent-item">
              <input
                type="checkbox"
                required
                data-testid="consent-age-18"
                checked={adult}
                onChange={(e) => setAdult(e.target.checked)}
              />
              <span>
                <strong>Tôi đủ 18 tuổi.</strong> FinWeave chỉ dành cho người từ 18 tuổi.
              </span>
            </label>
            <label className="demo-consent-item">
              <input
                type="checkbox"
                data-testid="consent-transaction-analysis"
                checked={analysisConsent}
                onChange={(e) => setAnalysisConsent(e.target.checked)}
              />
              <span>Phân tích chi tiêu và gợi ý lập kế hoạch trên dữ liệu mẫu</span>
            </label>
            <label className="demo-consent-item">
              <input
                type="checkbox"
                data-testid="consent-ocr-receipts"
                checked={ocrConsent}
                onChange={(e) => setOcrConsent(e.target.checked)}
              />
              <span>Đọc ảnh hóa đơn / ảnh giao dịch (OCR) khi bạn tải lên</span>
            </label>
            <label className="demo-consent-item">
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
            <label className="demo-consent-item">
              <input
                type="checkbox"
                data-testid="consent-personalized-advice"
                checked={adviceConsent}
                onChange={(e) => setAdviceConsent(e.target.checked)}
              />
              <span>Cá nhân hóa tư vấn và mua sắm: dùng số liệu mẫu để chấm khả năng chi trả khi bạn hỏi mua món gì</span>
            </label>
          </div>
          {!isMockMode && <TurnstileWidget key={turnstileRound} onReady={setHumanOk} />}
          {waking && (
            <div className="notice info" role="status" data-testid="server-waking">
              {SERVER_WAKING_MESSAGE}
            </div>
          )}
          {error && (
            <div className="notice error" role="alert">
              {error}
            </div>
          )}
          <div className="demo-entry-actions">
            <Button type="submit" variant="primary" className="auth-submit" data-testid="sandbox-start-btn" disabled={busy}>
              {busy ? 'Đang khởi tạo không gian mẫu…' : 'Bắt đầu dùng thử'}
            </Button>
            <a className="btn ghost" href="/landing/">
              Về trang giới thiệu
            </a>
          </div>
        </form>
      </div>
    </main>
  );
}
