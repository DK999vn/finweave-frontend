import { Button, Modal } from './ui';

export function AuthPolicyModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <Modal
      open
      onClose={onClose}
      title="Chính sách dữ liệu cá nhân (Nghị định 13/2023/NĐ-CP)"
      description="Minh bạch về dữ liệu xử lý, nơi lưu trữ và quyền kiểm soát của bạn tại FinWeave."
    >
      <div className="stack" style={{ gap: 10 }}>
        <p className="small">
          <strong>1. Dữ liệu tài chính &amp; định danh:</strong> FinWeave chỉ thu thập họ tên hiển thị, email xác thực 2
          lớp và sổ cái bạn chủ động ghi nhận hoặc nhập từ sao kê/hóa đơn.
        </p>
        <p className="small">
          <strong>2. Xử lý AI an toàn:</strong> Trước khi gửi câu hỏi cho mô hình AI, hệ thống tự động che thông tin cá nhân
          nhạy cảm (SĐT, email, số tài khoản). Bạn có thể thu hồi quyền AI hoặc yêu cầu xóa bộ nhớ bất kỳ lúc nào tại
          mục Quyền riêng tư.
        </p>
        <p className="small">
          <strong>3. Mục đích &amp; đối tượng 18+:</strong> Dịch vụ dành cho người từ đủ 18 tuổi tự quản lý tài chính cá
          nhân. FinWeave không bán dữ liệu và không tự động chuyển tiền ngoài xác nhận của bạn.
        </p>
        <div className="dialog-footer">
          <Button variant="primary" onClick={onClose}>
            Đã hiểu
          </Button>
        </div>
      </div>
    </Modal>
  );
}
