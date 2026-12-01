// Phạm vi sản phẩm bản dự thi.
// CON-L17 (NĐ 52/2024): FinWeave không giữ và không chuyển tiền hộ người dùng. SRS v4.1 §5 đưa Ví ủy quyền AI,
// VietQR và webhook ngân hàng ra khỏi bản dự thi. Code giữ lại (có test riêng) nhưng Trợ lý và các route HTTP
// không phát hành, chốt hay nhận lệnh thanh toán khi cờ này tắt. Chỉ bật lại khi đã rà pháp lý.
export const AGENT_PAYMENTS_ENABLED = false;
