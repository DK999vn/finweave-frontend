# M01 · Landing

> SRS: [fr/01-landing.md](../../requirements/fr/01-landing.md) (FR-LAND)
> Đọc chung: `AGENTS.md`; [fr/01](../../requirements/fr/01-landing.md); [design/ux-ui.md](../../design/ux-ui.md) §9 (landing); [adr/0015-frontend.md](../../adr/0015-frontend.md).
> Làm sau các module tính năng. Hiệu ứng (FR-LAND-03) thuộc [M10](M10-to-giao-dien.md).

## Bảng FR

| FR | Ưu tiên | Hiện trạng (30/11) | Thẻ |
|---|---|---|---|
| FR-LAND-01 | Must | 🟨 có phần landing trong app | M01-T01 |
| FR-LAND-02 | Must | 🔍 | M01-T01 |
| FR-LAND-03 | — | → M10 (hiệu ứng) | M10-T02 |
| FR-LAND-04 | Must | ⬜ landing chưa tách bản build riêng (kế hoạch cũ P8-05) | M01-T01 |
| FR-LAND-05 | Must | 🔍 | M01-T01 |
| FR-LAND-06 | Should | ⬜ chưa có PWA (kế hoạch cũ P8-04) | M01-T02 |
| FR-LAND-07 | Should | ⬜ | M01-T02 |
| FR-LAND-08 | Should | 🔍 | M01-T02 |

---

### M01-T01 · Landing cho khách, nội dung, tách khỏi app, nhanh (FR-LAND-01, 02, 04, 05)
- Trạng thái: ⬜
- Phụ thuộc: M04-T01 (nút "Dùng thử với dữ liệu mẫu")
- Đọc: fr/01 §FR-LAND-01, 02, 04, 05; ux-ui.md §9
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-LAND-01, 02, 04, 05 có test (LCP, kích thước bundle theo SRS)
  - [ ] Toàn bộ test xanh
- Kết quả:

### M01-T02 · Cài lên màn hình chính, đo hiệu quả không theo dõi, không tưởng app lỗi (FR-LAND-06, 07, 08)
- Trạng thái: ⬜
- Phụ thuộc: M01-T01
- Đọc: fr/01 §FR-LAND-06…08; kế hoạch cũ P8-04, P8-06
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-LAND-06…08 (Should) có test hoặc ghi rõ để sau
  - [ ] Toàn bộ test xanh
- Kết quả:
