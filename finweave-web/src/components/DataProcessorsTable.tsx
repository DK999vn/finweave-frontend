import { useEffect, useState } from 'react';
import { Globe, ExternalLink } from 'lucide-react';
import { dataMode } from '../services/api';

export interface ProcessorRow {
  id: string;
  name: string;
  dataSent: string;
  location: string;
  retention: string;
  policyUrl: string;
}

const FALLBACK_PROCESSORS: ProcessorRow[] = [
  { id: 'google_cloud_gemini', name: 'Google Cloud & Gemini API', dataSent: 'Câu hỏi đã che PII/tài khoản, ảnh hóa đơn và ảnh giao dịch khi bạn đồng ý', location: 'Hoa Kỳ / Singapore', retention: 'Không huấn luyện công khai', policyUrl: 'https://ai.google.dev/gemini-api/terms' },
  { id: 'openrouter_gateway', name: 'OpenRouter (cổng chuyển yêu cầu tới Gemini)', dataSent: 'Cùng nội dung gửi tới Gemini: câu hỏi đã che định danh, ảnh khi bạn đồng ý', location: 'Hoa Kỳ', retention: 'Theo chính sách của OpenRouter', policyUrl: 'https://openrouter.ai/privacy' },
  { id: 'browser_speech', name: 'Nhận dạng giọng nói của trình duyệt (Chrome/Edge)', dataSent: 'Giọng nói khi bạn bấm micro', location: 'Theo Google/Microsoft', retention: 'FinWeave không lưu đoạn thu âm', policyUrl: 'https://policies.google.com/privacy' },
  { id: 'neon_postgres', name: 'Neon PostgreSQL', dataSent: 'Sổ cái giao dịch, kế hoạch, mục tiêu, nhật ký mã hóa', location: 'Singapore', retention: 'Tới khi xóa tài khoản / 12 tháng cho hash', policyUrl: 'https://neon.tech/privacy-policy' },
  { id: 'cloudflare_edge', name: 'Cloudflare (Pages, R2, Turnstile)', dataSent: 'Lưu lượng web TLS, export R2 24h, tín hiệu chống bot', location: 'Toàn cầu / Singapore', retention: 'Export R2 tự xóa sau 24h', policyUrl: 'https://www.cloudflare.com/privacypolicy/' },
  { id: 'gmail_otp', name: 'Gmail (Mã xác nhận & Cảnh báo)', dataSent: 'Email nhận mã xác nhận & cảnh báo bảo mật', location: 'Toàn cầu', retention: 'Theo hộp thư người dùng', policyUrl: 'https://policies.google.com/privacy' },
  { id: 'hibp_pwned', name: 'Have I Been Pwned (k-anonymity)', dataSent: '5 ký tự đầu SHA-1 mật khẩu (không gửi mật khẩu thật)', location: 'Úc / CDN', retention: 'Không lưu truy vấn cá nhân', policyUrl: 'https://haveibeenpwned.com/Privacy' },
  { id: 'google_search', name: 'Google Search Grounding', dataSent: 'Từ khóa tra cứu công khai (đã xóa mọi số liệu cá nhân)', location: 'Toàn cầu', retention: 'Theo truy vấn công khai', policyUrl: 'https://policies.google.com/privacy' },
  { id: 'tiki_product_search', name: 'Tiki (tìm sản phẩm khi tư vấn mua sắm)', dataSent: 'Chỉ từ khóa tên hàng và khoảng giá (không gửi dữ liệu cá nhân)', location: 'Việt Nam', retention: 'Theo chính sách của Tiki', policyUrl: 'https://tiki.vn/bao-mat-thong-tin-ca-nhan' },
  { id: 'groq_chat_fallback', name: 'Groq (trả lời dự phòng khi Gemini lỗi)', dataSent: 'Câu hỏi đã che định danh và tóm tắt số liệu sổ cái liên quan', location: 'Hoa Kỳ', retention: 'Theo chính sách của Groq', policyUrl: 'https://groq.com/privacy-policy/' },
  { id: 'tavily_web_search', name: 'Tavily (tìm web dự phòng khi Google Search lỗi)', dataSent: 'Câu hỏi tra cứu công khai đã che định danh, không gửi số liệu sổ', location: 'Hoa Kỳ', retention: 'Theo chính sách của Tavily', policyUrl: 'https://www.tavily.com/privacy' },
];

export function DataProcessorsTable() {
  const [rows, setRows] = useState<ProcessorRow[]>(FALLBACK_PROCESSORS);

  useEffect(() => {
    if (dataMode !== 'backend') return;
    const base = (import.meta as { env?: Record<string, string> }).env?.VITE_API_URL ?? '';
    void fetch(`${base}/v2/privacy/processors`, { credentials: 'include', signal: AbortSignal.timeout(4000) })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.processors) && d.processors.length > 0) setRows(d.processors);
      })
      .catch(() => {});
  }, []);

  return (
    <section id="processors" className="card stack" style={{ padding: 12, gap: 8 }} data-testid="data-processors-table">
      <div className="row" style={{ gap: 6 }}>
        <Globe size={16} />
        <h2>Dữ liệu của tôi đi đâu? ({rows.length} bên xử lý dữ liệu)</h2>
      </div>
      <p className="small muted">Bảng tổng hợp sinh từ cấu hình adapter thực tế của FinWeave: dữ liệu gửi đi, nơi đặt máy chủ, thời hạn giữ và chính sách.</p>
      <div style={{ overflowX: 'auto' }}>
        <table className="table" style={{ width: '100%', fontSize: 13 }}>
          <thead>
            <tr>
              <th>Bên xử lý</th>
              <th>Gửi gì</th>
              <th>Ở đâu</th>
              <th>Giữ bao lâu</th>
              <th>Chính sách</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td><strong>{p.name}</strong></td>
                <td>{p.dataSent}</td>
                <td>{p.location}</td>
                <td>{p.retention}</td>
                <td>
                  <a href={p.policyUrl} target="_blank" rel="noopener noreferrer" className="row small" style={{ gap: 4 }}>
                    Xem <ExternalLink size={12} />
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
