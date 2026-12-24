// CON-L02, CON-V03, FR-AUTH-01, FR-PRIV-02, FR-AI-GOV-04: lần đầu vào app (hoặc khi chưa xác nhận đủ 18 tuổi),
// người dùng xác nhận đủ 18 tuổi và tự chọn từng mục đích dùng dữ liệu. Mọi ô mặc định chưa tích.
// Chỉ chạy với dữ liệu thật (VITE_DATA_MODE=backend); dữ liệu mẫu đã hỏi ở màn vào dữ liệu mẫu.
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { dataMode } from '../services/api';
import { fetchBackendPrivacyOverview, syncBackendConsents } from '../services/privacy-api';
import type { ConsentPurpose } from '../domain/data-governance';
import { useAuth } from '../features/Auth';
import { Button, Modal } from './ui';

const AGE: ConsentPurpose = 'age_18_plus';

const PURPOSES: Array<{ id: ConsentPurpose; label: string; detail: string }> = [
  {
    id: 'transaction_analysis',
    label: 'Cho Trợ lý AI dùng số liệu trong sổ của bạn',
    detail: 'Để trả lời câu hỏi về tiền của bạn và cảnh báo sớm. Thông tin định danh được che trước khi gửi tới Google Gemini (bản trả phí, không dùng để huấn luyện).',
  },
  {
    id: 'personalized_advice',
    label: 'Tư vấn theo túi tiền của bạn',
    detail: 'Tư vấn mua sắm và kế hoạch dùng số dư, hóa đơn và mục tiêu của bạn.',
  },
  {
    id: 'ocr_receipts',
    label: 'Đọc ảnh hóa đơn',
    detail: 'Ảnh bạn chọn được gửi qua OpenRouter tới Google Gemini để chép thành giao dịch, bạn xem lại trước khi ghi. FinWeave không lưu ảnh.',
  },
  {
    id: 'voice_recording',
    label: 'Ghi bằng giọng nói',
    detail: 'Đoạn ghi âm được chép thành chữ để điền sẵn giao dịch.',
  },
  {
    id: 'ai_memory',
    label: 'Bộ nhớ AI & Ngữ cảnh dài hạn',
    detail: 'Trợ lý ghi nhớ mô tả giao dịch đã che thông tin định danh, để tìm theo nghĩa như “mấy lần đi chơi Đà Lạt”.',
  },
  {
    id: 'analytics_per_user',
    label: 'Đo lường sản phẩm theo người dùng',
    detail: 'Ghi nhận thao tác ẩn danh theo phiên để cải thiện độ ổn định và phát hiện lỗi giao diện.',
  },
];

/** `children` chỉ hiện sau khi đã xử lý xong màn đồng ý, để hai hộp thoại không chồng lên nhau. */
export function ConsentGate({ children }: { children?: ReactNode }) {
  const { user, endSession } = useAuth();
  const [open, setOpen] = useState(false);
  const [checked, setChecked] = useState(dataMode !== 'backend');
  const [adult, setAdult] = useState(false);
  const [chosen, setChosen] = useState<ConsentPurpose[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (dataMode !== 'backend' || !user) return;
    let alive = true;
    fetchBackendPrivacyOverview()
      .then((ov) => {
        const sp = ov.securityAndPrivacy;
        if (alive && (!sp.consentUpdatedAt || !sp.consents.includes(AGE))) setOpen(true);
        if (alive) setChecked(true);
      })
      .catch(() => {
        /* Không đọc được trạng thái: backend vẫn coi như chưa đồng ý, nên không chặn giao diện. */
        if (alive) setChecked(true);
      });
    return () => {
      alive = false;
    };
  }, [user]);

  if (!open) return checked ? children : null;

  const toggle = (id: ConsentPurpose) =>
    setChosen((cur) => (cur.includes(id) ? cur.filter((p) => p !== id) : [...cur, id]));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!adult || busy) return;
    setBusy(true);
    setError('');
    try {
      const payload = chosen.includes('ai_memory') ? [...chosen, 'semantic_memory_rag' as ConsentPurpose, AGE] : [...chosen, AGE];
      await syncBackendConsents(payload);
      setOpen(false);
    } catch {
      setError('Chưa lưu được lựa chọn. Kiểm tra kết nối rồi bấm lưu lại.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      lockClose
      onClose={() => {}}
      title="Trước khi bắt đầu"
      description="FinWeave chỉ dùng dữ liệu của bạn cho những việc bạn đồng ý. Bạn đổi lựa chọn bất cứ lúc nào ở mục Quyền riêng tư."
      className="consent-gate"
    >
      <form className="stack" style={{ gap: 14 }} onSubmit={(e) => void submit(e)}>
        <label className="check consent-gate-age">
          <input type="checkbox" required checked={adult} onChange={(e) => setAdult(e.target.checked)} />
          <span>
            <strong>Tôi đủ 18 tuổi.</strong> FinWeave chỉ dành cho người từ 18 tuổi.
          </span>
        </label>

        <fieldset className="stack" style={{ gap: 10, border: 0, padding: 0, margin: 0 }}>
          <legend className="small muted" style={{ marginBottom: 6 }}>
            Chọn những việc bạn cho phép (không bắt buộc):
          </legend>
          {PURPOSES.map((p) => (
            <label key={p.id} className="check">
              <input type="checkbox" checked={chosen.includes(p.id)} onChange={() => toggle(p.id)} />
              <span>
                <strong>{p.label}</strong>
                <span className="small muted" style={{ display: 'block' }}>{p.detail}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <p className="small muted" style={{ margin: 0 }}>
          Không chọn mục nào, bạn vẫn dùng sổ và nhập tay bình thường; Trợ lý chỉ trả lời câu hỏi chung.{' '}
          <Link to="/me/privacy">Xem chính sách quyền riêng tư</Link>
        </p>

        {error && (
          <p className="notice error" role="alert" style={{ margin: 0 }}>
            {error}
          </p>
        )}

        <div className="row" style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <Button type="button" variant="ghost" onClick={() => void endSession()}>
            Tôi chưa đủ 18 tuổi, đăng xuất
          </Button>
          <Button type="submit" variant="primary" disabled={!adult || busy}>
            {busy ? 'Đang lưu…' : 'Lưu lựa chọn và bắt đầu'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
