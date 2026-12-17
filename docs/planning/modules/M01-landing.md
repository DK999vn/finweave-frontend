# M01 · Landing

> SRS: [fr/01-landing.md](../../requirements/fr/01-landing.md) (FR-LAND)
> Đọc chung: `AGENTS.md`; [fr/01](../../requirements/fr/01-landing.md); [design/ux-ui.md](../../design/ux-ui.md) §9 (landing); [adr/0015-frontend.md](../../adr/0015-frontend.md).
> Làm sau các module tính năng. Hiệu ứng (FR-LAND-03) thuộc [M10](M10-to-giao-dien.md).

## Bảng FR

| FR | Ưu tiên | Hiện trạng (30/11) | Thẻ |
|---|---|---|---|
| FR-LAND-01 | Must | 🟨 code xong, chưa thử: landing ở `/`, có phiên thì 302 `/dashboard` ở edge, dòng đã đăng xuất, thanh hướng dẫn cho trình duyệt trong app | M01-T01 |
| FR-LAND-02 | Must | 🟨 code xong, chưa thử: đủ 8 phần (`finweave-web/landing/index.html`) | M01-T01 |
| FR-LAND-03 | — | → M10 (hiệu ứng) | M10-T02 |
| FR-LAND-04 | Must | 🟨 code xong, chưa thử: build riêng `dist/landing`, không import app, không tài nguyên bên thứ ba | M01-T01 |
| FR-LAND-05 | Must | 🟨 code xong, chưa thử: JS 1,2 KB, CSS 1,1 KB sau nén, 360 px không tràn, vùng bấm ≥ 44 px, meta Open Graph; chưa đo Lighthouse | M01-T01 |
| FR-LAND-06 | Should | 🟨 code xong, chưa thử: manifest, nút cài theo trình duyệt, ẩn khi đã cài; chưa có icon 192/512 riêng | M01-T02 |
| FR-LAND-07 | Should | 🟨 code xong, chưa thử: `POST /e` không cookie, ghi log ẩn danh | M01-T02 |
| FR-LAND-08 | Should | 🟨 tắt JavaScript vẫn đủ nội dung và lối sang app; đã có `/sw.js` và `/offline.html` có nút "Thử lại" | M01-T02 |

---

### M01-T01 · Landing cho khách, nội dung, tách khỏi app, nhanh (FR-LAND-01, 02, 04, 05)
- Trạng thái: 🔵 code xong, chờ chạy localhost và chủ repo thử
- Phụ thuộc: M04-T01 (nút "Dùng thử với dữ liệu mẫu")
- Đọc: fr/01 §FR-LAND-01, 02, 04, 05; ux-ui.md §9
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-LAND-01, 02, 04, 05 có test (LCP, kích thước bundle theo SRS)
  - [ ] Toàn bộ test xanh
- Kết quả (30/11, Claude): `feat/M01-landing` @ `578e936`. Landing HTML + TypeScript thuần ở `finweave-web/landing/`, build riêng ra `dist/landing`; worker của Pages trả landing ở `/`, có cookie phiên thì 302 sang `/dashboard`.
  - **Cách thử:** `pnpm build` trong `finweave-web`, rồi mở `/landing/` trên bản build (ở máy dev worker Pages không chạy, nên `/` vẫn là app). Thêm `?signed_out=1` để thấy dòng "Bạn đã đăng xuất an toàn". Đã thử tay ở 360 px và màn rộng.
  - **Chưa làm:** đăng xuất chưa chuyển về `/?signed_out=1` (đụng bài AUTH-UI-05, để vòng sau); số trong phần "Dùng thế nào?" lấy từ lần chạy dữ liệu mẫu ngày 30/11, cần đối chiếu lại; Lighthouse (giai đoạn D).

### M01-T02 · Cài lên màn hình chính, đo hiệu quả không theo dõi, không tưởng app lỗi (FR-LAND-06, 07, 08)
- Trạng thái: 🔵 code xong, chờ chạy localhost và chủ repo thử
- Phụ thuộc: M01-T01
- Đọc: fr/01 §FR-LAND-06…08; kế hoạch cũ P8-04, P8-06
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-LAND-06…08 (Should) có test hoặc ghi rõ để sau
  - [ ] Toàn bộ test xanh
- Kết quả (30/11, Claude): `feat/M01-landing` @ `578e936`. Manifest (`start_url: /dashboard`, `scope: /`), nút "Cài FinWeave" chỉ hiện khi có sự kiện cài (bắt sớm bằng `early.js`), hướng dẫn 3 bước cho iPhone, ẩn khi đã cài; `POST /e` đếm lượt xem, lượt bấm không cookie.
  - **Chưa làm:** icon PWA 192/512 riêng (đang dùng ảnh 1254 px); trang offline của service worker (FR-LAND-08 mục 1); hướng dẫn riêng cho Chrome trên iPhone.
