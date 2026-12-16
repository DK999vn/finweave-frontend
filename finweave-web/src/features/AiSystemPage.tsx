import { ShieldCheck, Eye, BotOff, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '../components/ui';

export function AiSystemPage() {
  return (
    <section className="stack card" style={{ maxWidth: 820, margin: '16px auto', padding: 20, gap: 14 }} data-testid="ai-system-page">
      <div className="row between" style={{ gap: 8, flexWrap: 'wrap' }}>
        <div className="row" style={{ gap: 8 }}>
          <ShieldCheck size={22} />
          <h1>Minh bạch Hệ thống AI FinWeave</h1>
        </div>
        <Badge tone="positive">Luật AI 2025 · CON-L13</Badge>
      </div>

      <p className="small">
        Trang công khai này giải thích FinWeave sử dụng AI vào việc gì, cách tự đánh giá mức độ rủi ro và cơ chế giám sát của con người.
      </p>

      <div className="card stack" style={{ padding: 12, gap: 6 }}>
        <h2>1. FinWeave dùng AI vào việc gì?</h2>
        <ul className="small" style={{ margin: '0 0 0 18px' }}>
          <li>Hiểu câu hỏi tiếng Việt tự nhiên (chữ, giọng nói, ảnh hóa đơn khi bạn bật đồng ý).</li>
          <li>Lập bản xem trước giao dịch, ngân sách hoặc bản nháp kế hoạch (không tự ghi vào sổ).</li>
          <li>Mọi phép tính số dư, Tiêu được, thuế TNCN và lãi thực đều do hàm tất định của server thực hiện — không để model tự bịa số.</li>
        </ul>
      </div>

      <div className="card stack" style={{ padding: 12, gap: 6 }}>
        <h2>2. Phân loại rủi ro &amp; Giới hạn tư vấn</h2>
        <p className="small">
          Tự đánh giá rủi ro ở mức <strong>Trung bình / Có kiểm soát</strong> (đối chiếu nghị định hướng dẫn Luật Công nghiệp công nghệ số / AI 2025).
          FinWeave <strong>không</strong> khuyến nghị mã chứng khoán, ngoại hối, margin, sản phẩm vay cụ thể hay cam kết lợi nhuận.
          Mọi thông tin tài chính chỉ mang tính tham khảo, không phải tư vấn đầu tư.
        </p>
      </div>

      <div className="card stack" style={{ padding: 12, gap: 6 }}>
        <div className="row" style={{ gap: 6 }}>
          <Eye size={16} /> <h2>3. Cách con người giám sát &amp; kiểm soát</h2>
        </div>
        <ul className="small" style={{ margin: '0 0 0 18px' }}>
          <li><strong>3 mức quyền:</strong> Chỉ đọc / Cùng làm (mặc định: mọi thao tác cần bạn bấm Xác nhận) / Tự động trong hạn mức (trần 500k/lần, 2M/ngày, có ngày hết hạn &amp; nút thu hồi 1 chạm).</li>
          <li><strong>Hoàn tác trong 24 giờ:</strong> Mọi thao tác qua Trợ lý đều ghi vào Lịch sử việc Trợ lý đã làm với nút Hoàn tác bằng giao dịch đảo.</li>
          <li><strong>Nhãn nhận diện AI:</strong> Mọi nội dung do AI tạo đều gắn nhãn <code>AI</code> và thuộc tính <code>data-ai-generated</code>.</li>
          <li><strong><BotOff size={14} style={{ verticalAlign: 'middle' }} /> Tắt hẳn AI:</strong> Bật tại Trang Quyền riêng tư bất cứ lúc nào — sổ cái và nhập tay vẫn hoạt động bình thường.</li>
        </ul>
      </div>

      <div className="row" style={{ gap: 10 }}>
        <Link className="btn" to="/privacy-center">
          <ArrowLeft size={14} /> Quyền riêng tư &amp; Công tắc AI
        </Link>
        <Link className="btn" to="/ai">
          Mở Trợ lý AI
        </Link>
      </div>
    </section>
  );
}
