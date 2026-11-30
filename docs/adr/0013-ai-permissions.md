# ADR-0013. Ba mức quyền AI; hạn mức do module automation cấp phép

- **Trạng thái:** Đã chấp nhận
- **Ngày:** 29/11/2026
- **Nguồn chi tiết:** Lớp và đối tượng R8; SRS FR-AI-GOV-03; Idea bổ sung cho SRS Q3, Q4

## Bối cảnh

AI thao tác thay người dùng cần giới hạn. Nếu hàng rào nằm trong module AI thì một lần prompt injection xảy ra ngay trong module giữ hàng rào.

## Quyết định

Chỉ đọc · **Cùng làm (mặc định)** · Tự động trong hạn mức (500.000 ₫/lần, 2.000.000 ₫/ngày, 7 ngày; chỉ giao dịch định kỳ đã xác nhận, phân loại, gắn tag). Mọi lệnh ghi khác đi qua `ActionProposal` chờ xác nhận, hoàn tác 24 giờ. `assistant` chỉ đề xuất; `automation` cấp phép.

## Phương án đã cân nhắc

Một mức "Cùng làm" duy nhất (loại: không có chỗ cho tự động hóa an toàn) · Hạn mức trong `assistant` (loại: hàng rào chung module với thứ nó chặn).

## Hệ quả

Thêm một module và một lần gọi qua ranh giới.
