# finweave-backend — luật riêng cho AI agent

Đọc [`../AGENTS.md`](../AGENTS.md) trước. File này chỉ bổ sung luật riêng của backend.

## Cấu trúc
- Modular monolith: Fastify 5, Node 24, TypeScript. Node chạy trực tiếp file `.ts` (`node src/runtime/main.ts`), không có bước build.
- Hai hồ sơ chạy: `FW_PROFILE=user` (cổng 4310) và `FW_PROFILE=ops` (cổng 4311). Hồ sơ `ops` không được đọc số dư, giao dịch hay hội thoại của người dùng.
- `src/engine/`: lõi tính toán tất định (`exact.ts`, `posting.ts`, `forecast.ts`, `planning.ts`, …), không phụ thuộc HTTP hay CSDL.
- `src/runtime/`: route HTTP (`app.ts`), nghiệp vụ, AI (`ai-*.ts`, `agent-*.ts`, `tool-gateway.ts`), worker, vận hành.
- `src/database/`: migrate và backfill. `src/pins.ts`: hash của các file được ghim trong `docs/`.
- `database/runtime/NNN_*.sql`: migration hiện hành. `database/db005/`, `database/migrations/`: lịch sử, không sửa.
- `knowledge-base/`: kho tri thức tài chính Việt Nam cho RAG. `evaluation/`: dữ liệu đánh giá.
- Các file `ASSISTANT.md`, `ASYNC.md`, `BUSINESS.md`, `OPS.md`, `RUNTIME.md` mô tả giai đoạn tháng 10/2026; đối chiếu với code trước khi tin.

## Luật
1. **Migration:** không sửa file đã có (sai checksum thì backend báo `RUNTIME_MIGRATION_CHECKSUM_MISMATCH`). Thêm `database/runtime/<số kế tiếp>_<tên>.sql`, đăng ký tên file trong danh sách ở `src/runtime/migrate.ts`, viết để chạy lại được (`IF NOT EXISTS`…) và giữ RLS.
2. **Cô lập dữ liệu:** mọi truy vấn dữ liệu người dùng đi qua unit of work (`uow.ts`) với `workspace_id`; không tắt RLS, không truy vấn chéo workspace.
3. **Lệnh ghi:** route ghi phải có idempotency key và có trong OpenAPI.
4. **Tiền:** dùng `money()` và các hàm trong `src/engine/exact.ts` (`bigint`); API truyền tiền dạng chuỗi số nguyên.
5. **Lỗi:** dùng mã lỗi ổn định trong `errors.ts`; thông báo cho người dùng bằng tiếng Việt; không trả stack trace hay giá trị bí mật.
6. **AI:**
   - Khóa Gemini chỉ nằm ở server.
   - `ai-guardrails.ts` chạy trước mọi lần gọi mô hình (che PII, chặn vượt quyền).
   - Text-to-SQL chỉ qua `ai-text-to-sql.ts`: chỉ `SELECT`, chỉ trên view của workspace hiện tại.
   - Công cụ ghi mới phải đi qua `tool-gateway.ts` (chặn khi lỗi) và có Impact Preview.
7. **Cấu hình và secret:** secret production đọc từ file mà `FW_SECRET_FILE` trỏ tới; biến môi trường được phép nằm trong `allowedEnv` ở `src/runtime/config.ts`. Không thêm cách đọc secret khác.
8. **File được ghim:** chỉ đổi khi được yêu cầu. Sửa file nguồn, cập nhật revision và sha256 trong `src/pins.ts`, chạy `pnpm verify:pins`, và ghi lý do trong PR.

## Kiểm tra trước khi mở PR
- Luôn chạy: `pnpm typecheck`, `pnpm test`, `pnpm verify:pins`.
- Nếu đụng CSDL và máy có PostgreSQL: `pnpm test:postgres`.
- CI chạy thêm các test được liệt kê trong `.github/workflows/ci-cd-production.yml`.
