import { useState } from 'react';
import { ShieldCheck, Sliders, CheckCircle2, RotateCcw } from 'lucide-react';
import { Badge, Button } from './ui';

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
    title: 'Đọc ảnh hóa đơn (OCR)',
    benefit: 'Trích xuất nhanh số tiền, cửa hàng và ngày giao dịch từ ảnh chụp.',
    risk: 'Ảnh hóa đơn gốc được gửi tới dịch vụ OCR (cần kiểm tra trước khi xác nhận).',
  },
  {
    key: 'voice_recording',
    title: 'Giọng nói (Chép lời & Đọc to)',
    benefit: 'Nói chuyện với Trợ lý bằng tiếng Việt ba miền.',
    risk: 'Đoạn âm thanh ngắn gửi tới Groq / câu chữ tới Azure, không lưu trữ lâu dài.',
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

export function PrivacySections({ activeSection }: { activeSection?: string | null }) {
  const [purposes, setPurposes] = useState<Record<string, boolean>>(() => loadPurposes());
  const [policyAckVersion, setPolicyAckVersion] = useState(ND_CONSENT_VERSION);
  const [greetingOn, setGreetingOn] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) ?? '{}').greetingOn !== false;
    } catch {
      return true;
    }
  });
  const [readMode, setReadMode] = useState<'always' | 'when_spoken' | 'never'>('when_spoken');
  const [notice, setNotice] = useState('');

  const togglePurpose = (key: string, granted: boolean) => {
    const next = { ...purposes, [key]: granted };
    setPurposes(next);
    try {
      localStorage.setItem(PURPOSE_STORAGE_KEY, JSON.stringify(next));
    } catch {}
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
        <div className="stack" style={{ gap: 8 }}>
          {ND356_PURPOSE_SPECS.map((spec) => {
            const checked = purposes[spec.key] === true;
            return (
              <label key={spec.key} className="card stack" style={{ padding: '8px 10px', gap: 3, cursor: 'pointer' }}>
                <span className="row" style={{ gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => togglePurpose(spec.key, e.target.checked)}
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

      <section id="assistant-settings" className="card stack" style={{ padding: 12, gap: 8 }}>
        <div className="row between" style={{ gap: 6 }}>
          <span className="row" style={{ gap: 6 }}>
            <Sliders size={16} />
            <h2>Cài đặt Trợ lý (đồng bộ theo tài khoản)</h2>
          </span>
          <Button
            variant="ghost"
            onClick={() => {
              setGreetingOn(true);
              setReadMode('when_spoken');
              setPolicyAckVersion(ND_CONSENT_VERSION);
              try {
                localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ greetingOn: true, readMode: 'when_spoken' }));
              } catch {}
              setNotice('Đã khôi phục cài đặt Trợ lý mặc định.');
            }}
          >
            <RotateCcw size={14} /> Khôi phục mặc định
          </Button>
        </div>
        <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
          <label className="row small" style={{ gap: 6 }}>
            <input
              type="checkbox"
              checked={greetingOn}
              onChange={(e) => {
                setGreetingOn(e.target.checked);
                try {
                  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ greetingOn: e.target.checked, readMode }));
                } catch {}
              }}
            />
            Hiện lời chào &amp; lời chúc khi mở Trợ lý
          </label>
          <label className="row small" style={{ gap: 6 }}>
            Đọc to:
            <select value={readMode} onChange={(e) => setReadMode(e.target.value as 'always' | 'when_spoken' | 'never')}>
              <option value="when_spoken">Chỉ khi tôi nói</option>
              <option value="always">Luôn đọc</option>
              <option value="never">Không đọc</option>
            </select>
          </label>
        </div>
        {notice && <p className="notice info small" role="status">{notice}</p>}
      </section>
    </div>
  );
}
