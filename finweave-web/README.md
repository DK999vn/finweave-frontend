# FinWeave: giao diện

React 19, Vite và TypeScript. Gồm trang giới thiệu, ứng dụng người dùng, cổng quản trị và Pages Functions chuyển tiếp API.

Tổng quan dự án và các khai báo của bài dự thi nằm ở [README gốc](../README.md).

## Thư mục

| Thư mục | Nội dung |
|---|---|
| `src/` | Ứng dụng người dùng |
| `landing/` | Trang giới thiệu |
| `admin/` | Cổng quản trị |
| `functions/` | Cloudflare Pages Functions |
| `tests/` | Test đơn vị và test trên trình duyệt |
| `public/` | Tài nguyên tĩnh |

## Lệnh thường dùng

Cần Node.js 24.19 trở lên (dòng 24.x) và pnpm 11.25.0.

```bash
pnpm install --frozen-lockfile --ignore-scripts
pnpm dev          # http://127.0.0.1:5173, dữ liệu minh họa nếu không đặt VITE_DATA_MODE
pnpm dev:admin    # cổng quản trị
pnpm test         # test đơn vị
pnpm typecheck
pnpm build        # ứng dụng và trang giới thiệu
```

Biến cấu hình giao diện được liệt kê trong `.env.example`.
