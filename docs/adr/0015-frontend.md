# ADR-0015. React + Vite, CSS theo token, Base UI, service worker tự viết, landing riêng

- **Trạng thái:** Đã chấp nhận
- **Ngày:** 29/11/2026
- **Nguồn chi tiết:** ux-ui.md §7, §9, §15

## Bối cảnh

Bản B đề xuất Next.js hoặc TanStack Router, Tailwind + shadcn/ui, `vite-plugin-pwa`.

## Quyết định

Giữ React 19 + Vite + React Router + TanStack Query đang có. CSS tự viết theo token hai lớp (primitive → semantic), có giao diện tối. Primitive tương tác dùng Base UI. Service worker tự viết khoảng 150 dòng. Landing là bản build HTML/TypeScript riêng, cùng origin, không script bên thứ ba. Frontend không gọi nhà cung cấp AI và không tự tính số liệu làm sự thật.

## Phương án đã cân nhắc

Tailwind (loại: viết lại 12 file CSS không lợi ích) · `vite-plugin-pwa`/Workbox (loại: đang chuyển giai đoạn) · Landing là route trong SPA (loại: người lạ tải cả mã app).

## Hệ quả

Phải làm bản nhẹ cho mỗi hiệu ứng lớn (Giảm chuyển động).
