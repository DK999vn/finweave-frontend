# Nhật ký quyết định kiến trúc (ADR)

> Mỗi quyết định lớn một file ngắn: bối cảnh, quyết định, phương án đã loại, hệ quả, nguồn. Lập ngày 29/11/2026 từ các file A và B đã chốt. **AI agent: đọc ADR liên quan trước khi đổi kiến trúc; muốn đổi thì viết ADR mới thay thế, không sửa ADR cũ.**

| ADR | Quyết định | Trạng thái |
|---|---|---|
| [ADR-0001](0001-modular-monolith.md) | Modular monolith với 11 module nghiệp vụ | Đã chấp nhận |
| [ADR-0002](0002-trust-model.md) | Mô hình tin cậy: tin hạ tầng, không tin người vận hành ứng dụng | Đã chấp nhận |
| [ADR-0003](0003-postgres-neon.md) | Postgres 18 trên Neon Singapore, gói Free, thiết kế để DB được ngủ | Đã chấp nhận |
| [ADR-0004](0004-sql-migrations.md) | Migration viết bằng SQL là nguồn gốc của schema | Đã chấp nhận |
| [ADR-0005](0005-money-ledger.md) | Tiền là bigint; sổ cái kép, không ghi đè, niêm phong bằng chuỗi HMAC | Đã chấp nhận |
| [ADR-0006](0006-postgres-outbox.md) | Idempotency, outbox, hàng đợi đều trong Postgres | Đã chấp nhận |
| [ADR-0007](0007-contract-first-api.md) | Hợp đồng API viết trước, kiểu operation-RPC; tool của AI là operation | Đã chấp nhận |
| [ADR-0008](0008-cloud-run.md) | Backend chạy trên Google Cloud Run Singapore, gateway là Pages Functions | Đã chấp nhận |
| [ADR-0009](0009-authentication.md) | Mật khẩu + mã xác nhận qua Gmail, passkey tùy chọn, phiên trong Postgres | Đã chấp nhận |
| [ADR-0010](0010-encryption-keys.md) | Cây khóa theo mục đích, khóa riêng mỗi workspace, xóa bằng cách xóa khóa | Đã chấp nhận |
| [ADR-0011](0011-ai-architecture.md) | Code tính, AI diễn giải; một đường AI qua gateway tự viết | Đã chấp nhận |
| [ADR-0012](0012-evidence-numeric-check.md) | Thẻ bằng chứng 4 mức và kiểm số trước khi hiện | Đã chấp nhận |
| [ADR-0013](0013-ai-permissions.md) | Ba mức quyền AI; hạn mức do module automation cấp phép | Đã chấp nhận |
| [ADR-0014](0014-voice.md) | Giọng nói: VAD trên trình duyệt, Groq Whisper, Azure Speech F0 | Đã chấp nhận |
| [ADR-0015](0015-frontend.md) | React + Vite, CSS theo token, Base UI, service worker tự viết, landing riêng | Đã chấp nhận |
| [ADR-0016](0016-observability.md) | Log ra stdout vào Cloud Logging; Grafana Cloud vẽ và cảnh báo qua email; SLO 99,5% | Đã chấp nhận |
| [ADR-0017](0017-backup.md) | Backup hằng đêm bằng Cloud Run Job ở Singapore: pg_dump + age → R2 có bucket lock | Đã chấp nhận |
| [ADR-0018](0018-testing.md) | Kiểm theo rủi ro, chạy trên Postgres 18 thật | Đã chấp nhận |
| [ADR-0019](0019-feature-flags.md) | Cờ tính năng tự làm bằng một bảng Postgres | Đã chấp nhận |
| [ADR-0020](0020-data-minimization.md) | Mặc định không lưu ảnh hóa đơn, không lưu audio | Đã chấp nhận |
| [ADR-0021](0021-safe-to-spend.md) | "Tiêu được" tính theo thác tiền 3 tầng, chỉ dùng tiền đang có | Đã chấp nhận |
| [ADR-0022](0022-data-residency.md) | Dữ liệu ở Singapore, backup mã hóa trên R2; chấp nhận rủi ro CON-L12 | Đã chấp nhận |

**Thêm ADR mới:** chép mẫu của một file bất kỳ, đánh số tiếp theo. Khi thay một ADR cũ, ghi "Thay cho ADR-xxxx" ở ADR mới và đổi trạng thái ADR cũ thành "Bị thay bởi ADR-yyyy" (chỉ sửa dòng trạng thái).
