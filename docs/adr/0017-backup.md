# ADR-0017. Backup hằng đêm bằng Cloud Run Job ở Singapore: pg_dump + age → R2 có bucket lock

- **Trạng thái:** Đã chấp nhận
- **Ngày:** 29/11/2026
- **Nguồn chi tiết:** NF & Operation §9; Deploy §10.3; data-design.md

## Bối cảnh

Bản B coi Cloudflare D1 là backup, nhưng D1 là SQLite, không chứa được RLS, trigger, kiểu của Postgres. Backup từ GitHub Actions đưa bản dump chưa mã hóa qua máy ở nước ngoài.

## Quyết định

Cloud Run Job `fw-backup` lúc 02:00 +07: `pg_dump` (client Postgres 18) → `age` → R2, không ghi file chưa mã hóa xuống đĩa; bucket lock 30 ngày; kiểm ngân sách băng thông Neon trước khi chạy; heartbeat, quá 26 giờ không có thì báo P2. Diễn tập khôi phục hằng tháng vào branch tạm. RPO ≤ 24 giờ (6 giờ nhờ PITR), RTO ≤ 1 ngày.

## Phương án đã cân nhắc

D1 (loại: không phải Postgres) · GitHub Actions theo lịch (loại: dữ liệu rõ ra nước ngoài, credential đọc toàn DB nằm trong GitHub).

## Hệ quả

Cần image riêng có Postgres 18 client; role backup có `BYPASSRLS`, chỉ job này giữ.
