import { useEffect, useState } from 'react';
import { ShieldCheck, CheckCircle2 } from 'lucide-react';
import type { ConsentPurpose } from '../domain/data-governance';
import { dataMode } from '../services/api';
import { fetchBackendPrivacyOverview, syncBackendConsents } from '../services/privacy-api';
import { Badge } from './ui';

export const ND_CONSENT_VERSION = 'nd-356-2025-v1';

export interface PurposeConsentSpec {
  key: 'transaction_analysis' | 'ocr_receipts' | 'voice_recording' | 'ai_memory' | 'personalized_advice' | 'analytics_per_user';
  title: string;
  benefit: string;
  risk: string;
}

export const ND356_PURPOSE_SPECS: readonly PurposeConsentSpec[] = [
  {
    key: 'transaction_analysis',
    title: 'Phân tích bằng AI',
    benefit: 'Trợ lý đọc số liệu đã chọn để trả lời câu hỏi về thu chi và ngân sách.',
    risk: 'Nội dung câu hỏi đã che định danh được gửi tới model AI xử lý.',
  },
  {
    key: 'ocr_receipts',
    title: 'Đọc ảnh hóa đơn',
    benefit: 'Trích xuất nhanh số tiền, cửa hàng và ngày giao dịch từ ảnh chụp.',
    risk: 'Ảnh gốc, gồm cả tên và số tài khoản in trên ảnh, được gửi qua OpenRouter tới Google Gemini để đọc. FinWeave không lưu ảnh, chỉ giữ nội dung đã chép.',
  },
  {
    key: 'voice_recording',
    title: 'Giọng nói (nói thay vì gõ)',
    benefit: 'Nói chuyện với Trợ lý bằng tiếng Việt ba miền.',
    risk: 'Giọng nói được trình duyệt (Chrome/Edge) chuyển thành chữ; FinWeave không lưu đoạn thu âm.',
  },
  {
    key: 'ai_memory',
    title: 'Bộ nhớ AI & Ngữ cảnh dài hạn',
    benefit: 'Nhớ danh mục quen dùng và ngữ cảnh xuyên suốt các phiên hỏi.',
    risk: 'Lưu bản tóm tắt mã hóa cho tới khi bạn xóa bộ nhớ AI.',
  },
  {
    key: 'personalized_advice',
    title: 'Cá nhân hóa tư vấn & mua sắm',
    benefit: 'Chấm điểm chi trả theo Tiêu được và mục tiêu tài chính của bạn.',
    risk: 'Đọc chỉ số tổng hợp của sổ trong phiên tính toán.',
  },
  {
    key: 'analytics_per_user',
    title: 'Đo lường sản phẩm theo người dùng',
    benefit: 'Giúp cải thiện độ ổn định và phát hiện lỗi giao diện.',
    risk: 'Ghi nhận thao tác ẩn danh gắn theo mã nội bộ phiên làm việc.',
  },
];

export const PRIVACY_SECTION_LINKS = [
  { id: 'processors', label: 'Dữ liệu đi đâu' },
  { id: 'consents', label: 'Đồng ý theo mục đích' },
  { id: 'ai-tier', label: 'Mức quyền AI' },
  { id: 'assistant-history', label: 'Việc Trợ lý đã làm' },
  { id: 'assistant-settings', label: 'Cài đặt Trợ lý' },
  { id: 'lineage-quality', label: 'Nguồn gốc & chất lượng' },
  { id: 'support-access', label: 'Hỗ trợ có hạn' },
  { id: 'export-data', label: 'Xuất dữ liệu' },
  { id: 'delete-account', label: 'Xóa tài khoản' },
] as const;

const PURPOSE_STORAGE_KEY = 'fw.privacy.nd356_purposes.v1';
const SETTINGS_STORAGE_KEY = 'fw.privacy.assistant_settings.v1';

function loadPurposes(): Record<string, boolean> {
  try {
    const raw = JSON.parse(localStorage.getItem(PURPOSE_STORAGE_KEY) ?? '{}');
    return typeof raw === 'object' && raw !== null ? raw : {};
  } catch {
    return {};
  }
}

function consentsListToMap(list: readonly ConsentPurpose[]): Record<string, boolean> {
  const hasMemory = list.includes('ai_memory') || list.includes('semantic_memory_rag');
  return {
    transaction_analysis: list.includes('transaction_analysis'),
    ocr_receipts: list.includes('ocr_receipts'),
    voice_recording: list.includes('voice_recording'),
    ai_memory: hasMemory,
    personalized_advice: list.includes('personalized_advice'),
    analytics_per_user: list.includes('analytics_per_user'),
  };
}

export function PrivacySections({
  activeSection,
  activeConsents,
  onConsentsChange,
  disabled,
}: {
  activeSection?: string | null;
  activeConsents?: ConsentPurpose[];
  onConsentsChange?: (next: ConsentPurpose[]) => Promise<void> | void;
  disabled?: boolean;
}) {
  const isBackend = dataMode === 'backend';
  const [purposes, setPurposes] = useState<Record<string, boolean>>(() =>
    activeConsents ? consentsListToMap(activeConsents) : isBackend ? {} : loadPurposes(),
  );
  const [policyAckVersion] = useState(ND_CONSENT_VERSION);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (activeConsents) {
      setPurposes(consentsListToMap(activeConsents));
      return;
    }
    if (!isBackend) return;
    let alive = true;
    fetchBackendPrivacyOverview()
      .then((ov) => {
        if (alive) setPurposes(consentsListToMap(ov.securityAndPrivacy.consents));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [activeConsents, isBackend]);

  const togglePurpose = async (key: PurposeConsentSpec['key'], granted: boolean) => {
    if (disabled || saving) return;
    const prev = purposes;
    const nextMap = { ...purposes, [key]: granted };
    const nextList: ConsentPurpose[] = (Object.entries(nextMap) as Array<[string, boolean]>)
      .filter(([, on]) => on)
      .flatMap(([k]) => (k === 'ai_memory' ? (['ai_memory', 'semantic_memory_rag'] as ConsentPurpose[]) : ([k] as ConsentPurpose[])));
    if (isBackend) {
      setSaving(true);
      setNotice('');
      try {
        await syncBackendConsents(nextList);
        setPurposes(nextMap);
        await onConsentsChange?.(nextList);
        setNotice(
          granted
            ? `Đã ghi nhận đồng ý "${key}" (${ND_CONSENT_VERSION}) trên máy chủ.`
            : `Đã rút đồng ý "${key}" — có hiệu lực ngay ở lượt sau.`,
        );
      } catch (err: any) {
        setPurposes(prev);
        setNotice(err?.message || 'Không thể lưu thay đổi đồng ý lên máy chủ.');
      } finally {
        setSaving(false);
      }
      return;
    }
    setPurposes(nextMap);
    try {
      localStorage.setItem(PURPOSE_STORAGE_KEY, JSON.stringify(nextMap));
    } catch {}
    await onConsentsChange?.(nextList);
    setNotice(granted ? `Đã ghi nhận đồng ý "${key}" (phiên bản ${ND_CONSENT_VERSION}).` : `Đã rút đồng ý "${key}" — có hiệu lực ngay ở lượt sau.`);
  };

  return (
    <div className="stack" style={{ gap: 12 }} data-testid="privacy-sections-hub">
      <nav className="row card" style={{ padding: 10, gap: 6, flexWrap: 'wrap' }} aria-label="Điều hướng Quyền riêng tư và AI">
        {PRIVACY_SECTION_LINKS.map((s) => (
          <a key={s.id} href={`#${s.id}`} className={`btn small ${activeSection === s.id ? 'primary' : ''}`}>
            {s.label}
          </a>
        ))}
      </nav>

      <section id="consents" className="card stack" style={{ padding: 12, gap: 8 }}>
        <div className="row between" style={{ flexWrap: 'wrap', gap: 6 }}>
          <span className="row" style={{ gap: 6 }}>
            <ShieldCheck size={16} />
            <h2>Đồng ý theo mục đích (Nghị định 356/2025)</h2>
          </span>
          <Badge>{policyAckVersion}</Badge>
        </div>
        <p className="small muted">Mỗi mục đích là một ô chọn độc lập, mặc định chưa đồng ý; bạn có thể rút lại bất cứ lúc nào.</p>
        {notice && (
          <p className="small notice" role="status" style={{ margin: 0 }}>
            {notice}
          </p>
        )}
        <div className="stack" style={{ gap: 8 }}>
          {ND356_PURPOSE_SPECS.map((spec) => {
            const checked = purposes[spec.key] === true;
            return (
              <label key={spec.key} className="card stack" style={{ padding: '8px 10px', gap: 3, cursor: 'pointer' }}>
                <span className="row" style={{ gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled || saving}
                    onChange={(e) => void togglePurpose(spec.key, e.target.checked)}
                  />
                  <strong>{spec.title}</strong>
                  {checked && <CheckCircle2 size={14} />}
                </span>
                <span className="small">Lợi ích: {spec.benefit}</span>
                <span className="meta muted small">Rủi ro: {spec.risk}</span>
              </label>
            );
          })}
        </div>
      </section>

    </div>
  );
}
