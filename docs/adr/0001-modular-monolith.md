# ADR-0001. Modular monolith với 11 module nghiệp vụ

- **Trạng thái:** Đã chấp nhận
- **Ngày:** 29/11/2026
- **Nguồn chi tiết:** Lớp và đối tượng D-CODE-01…03; architecture-overview.md §2–§3

## Bối cảnh

Đội nhỏ, giao dịch tiền cần transaction chung, code hiện tại là một backend Fastify khoảng 19.000 dòng. Tách microservice thêm mạng, lỗi một phần và chi phí vận hành mà không có lợi ích tương xứng.

## Quyết định

Một codebase backend, chạy thành hai service theo mức đặc quyền (`fw-user`, `fw-ops`). Bên trong chia 11 module (`identity`, `ledger`, `market`, `ingestion`, `planning`, `commerce`, `automation`, `assistant`, `privacy`, `notification`, `ops`) + `platform`. Mỗi module sở hữu bảng của mình, chỉ lộ `index.ts`; phụ thuộc là đồ thị không vòng; **không module nào import `assistant`**; `automation` không import `assistant`. dependency-cruiser kiểm trong CI.

## Phương án đã cân nhắc

Microservice (loại: chi phí vận hành, mất transaction chung) · Monolith không ranh giới (loại: AI agent dễ sửa lan, khó kiểm quyền).

## Hệ quả

Thêm module mới phải khai báo bảng sở hữu và `PersonalDataPort`. Gọi chéo module cùng transaction thì truyền `Tx`; hiệu ứng phụ đi qua outbox.
