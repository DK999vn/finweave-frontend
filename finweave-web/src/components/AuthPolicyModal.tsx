import { Button, Modal } from './ui';
import { DataProcessorsTable } from './DataProcessorsTable';

export function AuthPolicyModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <Modal
      open
      onClose={onClose}
      title="Chính sách bảo vệ dữ liệu cá nhân (Nghị định 356/2025/NĐ-CP)"
      description="Minh bạch về dữ liệu xử lý, chuyển dữ liệu ra nước ngoài, các bên tiếp nhận và quyền kiểm soát của bạn tại FinWeave."
    >
      <div className="stack" style={{ gap: 10 }}>
        <p className="small">
          <strong>1. Dữ liệu tài chính &amp; định danh:</strong> FinWeave chỉ thu thập tên hiển thị, email xác thực 2
          lớp và sổ cái bạn chủ động ghi nhận hoặc nhập từ sao kê/hóa đơn. Mọi mục đích xử lý AI đều mặc định chưa
          đồng ý cho tới khi bạn chủ động chọn từng mục.
        </p>
        <p className="small">
          <strong>2. Xử lý AI &amp; chuyển dữ liệu ra nước ngoài:</strong> Trước khi gửi câu hỏi cho mô hình AI, hệ
          thống che thông tin định danh nhạy cảm (SĐT, email, số tài khoản, tên riêng). Dữ liệu đã che và dữ liệu vận
          hành được lưu trữ/xử lý qua các đối tác hạ tầng ngoài Việt Nam như Google Cloud &amp; Gemini API (Hoa Kỳ /
          Singapore), Neon PostgreSQL (Singapore), Cloudflare (biên mạng toàn cầu / Singapore), Groq và Tavily (Hoa Kỳ).
          Bạn có thể rút đồng ý hoặc yêu cầu xóa dữ liệu bất kỳ lúc nào tại mục Quyền riêng tư (/me/privacy).
        </p>
        <p className="small">
          <strong>3. Đối tượng 18+ &amp; giới hạn trách nhiệm:</strong> Dịch vụ dành cho người từ đủ 18 tuổi tự quản lý
          tài chính cá nhân. FinWeave không bán dữ liệu và không tự động chuyển tiền ngoài xác nhận của bạn.
        </p>
        <DataProcessorsTable />
        <div className="dialog-footer">
          <Button variant="primary" onClick={onClose}>
            Đã hiểu
          </Button>
        </div>
      </div>
    </Modal>
  );
}
