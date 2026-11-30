# ADR-0010. Cây khóa theo mục đích, khóa riêng mỗi workspace, xóa bằng cách xóa khóa

- **Trạng thái:** Đã chấp nhận
- **Ngày:** 29/11/2026
- **Nguồn chi tiết:** Security D-SEC-09; data-design.md §8

## Bối cảnh

Một khóa đang dùng cho 5 việc; mã hóa trả bản rõ khi thiếu khóa. Cần xóa thật kể cả trong bản sao lưu.

## Quyết định

KEK trong Secret Manager; khóa con dẫn xuất theo mục đích; mỗi workspace một DEK (AES-256-GCM) cho văn bản tự do (ghi chú, nội dung chat, OCR thô). **Mã hóa fail closed** ở production. Xóa tài khoản = xóa DEK, nên bản sao lưu cũ không giải mã được.

## Phương án đã cân nhắc

Mã hóa cả số tiền (loại: SQL không tính được) · Không mã hóa tầng ứng dụng (loại: không xóa được trong bản sao lưu).

## Hệ quả

Không tìm toàn văn được trong nội dung đã mã hóa; tìm hội thoại chỉ theo tiêu đề ở trình duyệt.
