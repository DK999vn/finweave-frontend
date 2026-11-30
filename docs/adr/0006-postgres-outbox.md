# ADR-0006. Idempotency, outbox, hàng đợi đều trong Postgres

- **Trạng thái:** Đã chấp nhận
- **Ngày:** 29/11/2026
- **Nguồn chi tiết:** data-design.md §8; Hành vi §6; architecture-overview.md §12

## Bối cảnh

Bản B đề xuất Upstash Redis cho idempotency 60 giây và Inngest cho việc nền. Cả hai thêm nhà cung cấp và không cùng transaction với bút toán.

## Quyết định

Bảng idempotency và outbox nằm trong Postgres, ghi cùng transaction với bút toán. Bên nhận có bảng inbox `(consumer, event_id)` UNIQUE. Việc nặng chạy trong request sinh ra nó; việc dở được nhịp mỗi giờ nhặt lại. Không dùng `EventEmitter` trong bộ nhớ cho hiệu ứng cần bền.

## Phương án đã cân nhắc

Redis (loại: không cùng transaction, lần thử lại sau 61 giây vẫn ghi trùng) · Inngest (loại: thêm bên xử lý dữ liệu).

## Hệ quả

Cần nhịp mỗi giờ để xả việc dở; độ trễ hiệu ứng phụ tối đa khoảng 1 giờ khi không có request.
