# Runbook: `[P2] /internal/tick của backend <user|ops> lỗi`

Cảnh báo do Worker cron `finweave-edge-gateway` gửi (P1-14): `POST /internal/tick` mỗi giờ lỗi 2 lần liên tiếp. Tick chạy các việc định kỳ (hết hạn OTP và nonce, job ingestion, forecast, agent còn tồn) trong tối đa 120 giây (P1-03). Tick lỗi không làm sập app ngay, nhưng job tồn đọng và dữ liệu hết hạn không được dọn.

## Dấu hiệu

- Email `[P2] /internal/tick của backend user lỗi`, nội dung ghi HTTP status.

## Kiểm gì trước

1. `HTTP 503` với `CRON_SECRET_NOT_CONFIGURED`: backend chưa có biến `CRON_SECRET`.
2. `HTTP 401`: `CRON_SECRET` của Worker lệch với backend, hoặc thiếu `X-FW-Edge-Auth` (xem runbook `uptime-health-down.md` mục 3).
3. `HTTP 5xx` khác hoặc quá 130 giây: xem log Cloud Run quanh giờ tròn, tìm dòng của `/internal/tick` (trường `budgetReached`, `tasks`).
4. Uptime `/health` cũng đang báo lỗi: xử lý cảnh báo P1 trước.

## Cầm máu

- Gọi tay một lần sau khi sửa cấu hình: `POST /internal/tick` với header `x-fw-cron-secret` qua gateway, kiểm kết quả `ok: true`.

## Sửa

- Đặt lại `CRON_SECRET` giống nhau ở Worker (`wrangler secret put CRON_SECRET`) và ở backend (Secret Manager), deploy revision mới.

## Khi nào gọi người khác

- Lỗi kéo dài quá 6 giờ (job tồn và OTP hết hạn không được dọn): báo owner.
