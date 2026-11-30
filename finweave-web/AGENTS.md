# finweave-web — luật riêng cho AI agent

Đọc [`../AGENTS.md`](../AGENTS.md) trước. File này chỉ bổ sung luật riêng của web.

## Cấu trúc
- React 19, Vite, TypeScript. Thư viện chính: React Router, TanStack Query, React Hook Form + Zod, Ajv, Radix Dialog, lucide-react, ECharts, GSAP, decimal.js, MSW; test bằng Vitest và Playwright (+ axe).
- Hai ứng dụng: **User Web** (`index.html`, `vite.config.ts`) và **Admin** (`admin/`, `vite.admin.config.ts`). Bản deploy Cloudflare Pages dùng `vite.pages.config.ts`, `vite.admin-pages.config.ts`; `functions/` là Pages Functions chạy ở edge.
- `src/`: `app/` (khung, điều hướng), `features/` (màn hình), `components/`, `services/` (gọi API), `contracts/` (schema và file sinh tự động), `domain/`, `mocks/` (MSW), `design/`.
- Chế độ dữ liệu: `VITE_DATA_MODE` và `VITE_ADMIN_DATA_MODE` (mock hoặc backend); địa chỉ API: `VITE_API_URL`, `VITE_OPS_API_URL`. Xem `.env.example`.
- `android/`, `android-shell/`, `capacitor.config.json`: Android đã bỏ. Không sửa, không thêm tính năng native.

## Luật
1. Không gọi Gemini hay dịch vụ cần khóa từ trình duyệt; mọi AI đi qua backend. Không lưu token trong `localStorage` hay URL.
2. Không sửa tay `src/contracts/api005.generated.json`; dữ liệu từ API phải được kiểm bằng schema trong `src/contracts/`.
3. Tiền: không dùng số thực cho phép tính tiền; tìm và dùng tiện ích định dạng tiền có sẵn trước khi viết mới.
4. Mọi số tiền mới hiển thị phải tuân theo chế độ ẩn số liệu (`masked`).
5. Responsive ở 360, 390, 768 và 1280 px; vùng bấm tối thiểu 44×44 px; animation tôn trọng `prefers-reduced-motion`.
6. Không thêm thư viện UI hay biểu đồ mới; dùng ECharts, lucide-react, Radix có sẵn.
7. Thư mục có cả `package-lock.json` và `pnpm-lock.yaml`; chỉ dùng `pnpm`.

## Kiểm tra trước khi mở PR
- Luôn chạy: `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm build:admin`.
- `pnpm test:browser` cần trình duyệt Playwright; chạy khi đổi luồng giao diện chính.
