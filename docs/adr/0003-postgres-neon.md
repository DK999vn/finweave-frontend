# ADR-0003. Postgres 18 trên Neon Singapore, gói Free, thiết kế để DB được ngủ

- **Trạng thái:** Đã chấp nhận
- **Ngày:** 29/11/2026
- **Nguồn chi tiết:** data-design.md §3; NF & Operation D-NF-02

## Bối cảnh

Cần ACID cho sổ cái kép, RLS, branching cho Sandbox và diễn tập migration. Gói Free cho 100 CU-giờ/tháng và tự tắt compute sau 5 phút không có truy vấn; code cũ hỏi DB liên tục nên ước khoảng 180 CU-giờ/tháng.

## Quyết định

Postgres 18 trên Neon Singapore. **Không có vòng lặp hỏi DB khi không có người dùng**; việc định kỳ dồn vào nhịp mỗi giờ từ Worker cron; `/health` không chạm DB; trần 0,5 CU; cảnh báo ở 70% và 90% CU-giờ. Lên gói Launch khi chạm ngưỡng ở NF §10.2.

## Phương án đã cân nhắc

Tự chạy Postgres trên VM (loại: tự vá, tự backup, trái CON-T01) · Supabase (không hơn đáng kể, đổi chi phí chuyển).

## Hệ quả

Lần đầu sau lúc ngủ chậm vài trăm ms. Dùng Postgres chuẩn để chuyển nhà cung cấp được.
