# FinWeave: backend

Node.js 24, Fastify 5 và PostgreSQL. Một khối mã chạy theo profile (`FW_PROFILE`), ví dụ `user` cho API người dùng và Trợ lý AI, `ops` cho API vận hành.

Tổng quan dự án và các khai báo của bài dự thi nằm ở [README gốc](../README.md).

## Thư mục

| Thư mục | Nội dung |
|---|---|
| `src/runtime/` | API, xác thực, Trợ lý AI, tư vấn mua sắm, tác vụ nền |
| `src/engine/` | Phép tính tài chính và ghi sổ |
| `database/` | Migration SQL |
| `knowledge-base/` | Tài liệu cho Hybrid RAG |
| `tests/` | Test tự động |

## Lệnh thường dùng

Cần Node.js 24.19 trở lên (dòng 24.x) và pnpm 11.25.0.

```bash
pnpm install --frozen-lockfile --ignore-scripts
pnpm test           # test tự động
pnpm test:postgres  # test với PostgreSQL nhúng
pnpm typecheck
```

Để chạy toàn bộ hệ thống trên Windows, dùng `Setup-FinWeave.ps1` rồi `Start-FinWeave.cmd` ở thư mục gốc.

## Tài liệu theo phần

[RUNTIME.md](RUNTIME.md), [ASSISTANT.md](ASSISTANT.md), [BUSINESS.md](BUSINESS.md), [ASYNC.md](ASYNC.md) và [OPS.md](OPS.md) là ghi chép kỹ thuật theo từng giai đoạn phát triển; một số trạng thái trong đó đã cũ.
