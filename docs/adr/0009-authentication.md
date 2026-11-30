# ADR-0009. Mật khẩu + mã xác nhận qua Gmail, passkey tùy chọn, phiên trong Postgres

- **Trạng thái:** Đã chấp nhận
- **Ngày:** 29/11/2026
- **Nguồn chi tiết:** Security §4–§6; Idea bổ sung cho SRS Q1, Q2

## Bối cảnh

Không có tên miền riêng nên không dùng được Resend, SES. Passkey là cách duy nhất chống phishing kiểu proxy. Bản B đề xuất Lucia và phiên trong KV.

## Quyết định

Giữ module `identity` đang có (epoch, replay, OTP tốt). Mật khẩu tối thiểu 15 ký tự, chặn mật khẩu đã lộ. Mã xác nhận 6 số, 10 phút, gửi bằng Gmail có gia cố. Passkey bằng `@simplewebauthn/server`, RP ID `finweave.pages.dev`, mời bật ngay sau lần đăng nhập đầu; "Ghi nhớ 30 ngày" chỉ khi đăng nhập bằng passkey. Phiên cookie `__Host-` trong Postgres. Khóa thao tác nhạy cảm 24 giờ sau khi đặt lại mật khẩu. Không khôi phục thủ công.

## Phương án đã cân nhắc

Clerk/Auth0 (loại: viết lại phần đang tốt, thêm bên xử lý dữ liệu, tốn phí) · Phiên trong KV (loại: thu hồi bị trễ) · SMS OTP (loại: SIM swap).

## Hệ quả

Người không bật passkey phải đăng nhập lại sau 30 phút không hoạt động.
