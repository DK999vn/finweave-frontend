# ADR-0019. Cờ tính năng tự làm bằng một bảng Postgres

- **Trạng thái:** Đã chấp nhận
- **Ngày:** 29/11/2026
- **Nguồn chi tiết:** Các hạng mục Architecture §2; B Q2

## Bối cảnh

Cần công tắc tắt nhanh AI, OCR, giọng nói, Sandbox, tư vấn mua sắm khi có sự cố, và cần bật dần tính năng.

## Quyết định

Bảng `fw_ops.feature_flags` (tên, bật/tắt, phần trăm, danh sách thử, chủ sở hữu, ngày hết hạn). Hàm `isEnabled(flag, user)` ở `platform`, cache 60 giây. Cờ quá hạn làm CI báo đỏ cho tới khi xóa khỏi code. Giao diện kiểu OpenFeature để sau này đổi được.

## Phương án đã cân nhắc

LaunchDarkly (loại: trả phí) · Unleash (loại: thêm một dịch vụ phải chạy).

## Hệ quả

Đổi cờ có hiệu lực trong ≤ 60 giây, không tức thì.
