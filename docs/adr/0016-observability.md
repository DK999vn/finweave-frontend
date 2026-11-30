# ADR-0016. Log ra stdout vào Cloud Logging; Grafana Cloud vẽ và cảnh báo qua email; SLO 99,5%

- **Trạng thái:** Đã chấp nhận
- **Ngày:** 29/11/2026
- **Nguồn chi tiết:** NF & Operation §4, §6, §7; Deploy §11

## Bối cảnh

Code cũ gọi Grafana sau mỗi dòng log (trái NFR-34). Gói miễn phí không có SLA nên 99,9% là hứa suông.

## Quyết định

Log JSON ra stdout, Cloud Run đưa vào Cloud Logging (50 GiB/tháng miễn phí, giữ 30 ngày). Grafana Cloud Free đọc metric qua data source Google Cloud Monitoring, cảnh báo bằng email `[P1]`/`[P2]`. Kiểm uptime bằng Worker cron mỗi 5 phút, không chạm DB. SLO khả dụng 99,5%/30 ngày; đọc p95 ≤ 500 ms, ghi p95 ≤ 800 ms; chữ đầu tiên của Trợ lý ≤ 2 giây. Log bảo mật và audit giữ 12 tháng ở Postgres + R2. Không dùng Sentry.

## Phương án đã cân nhắc

Alloy ở production (không cần trên Cloud Run) · Telegram (đội chọn email) · Sentry (thêm bên xử lý dữ liệu).

## Hệ quả

Alloy chỉ còn dùng ở local.
