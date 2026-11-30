# M10 · Tô giao diện

> Làm **sau** khi các module tính năng chạy được ("nặn tượng trước, tô sau"). Không có FR mới; theo [design/ux-ui.md](../../design/ux-ui.md) và ý của chủ repo.
> Chủ repo dẫn dắt giai đoạn này; agent chỉ làm theo thẻ được giao.
> Điều kiện giữ nguyên: test hành vi của các module phải còn xanh sau khi tô (test không kiểm câu chữ nên đổi content không làm vỡ test).

---

### M10-T01 · Gộp giao diện mới đang làm dở của chủ repo
- Trạng thái: ⬜ (chủ repo)
- Phụ thuộc: M00-T06
- Nội dung: bộ màu mới (đỏ thay teal), heo đất (`PiggyBankArt`), ảnh và video linh vật mới, CSS các trang.
- Lưu ý xung đột khi gộp: `plan-aim-sheet.css` (màu teal) và `tokens.css` (`--color-simulated`) đã được M00-T02 đổi sang màu đậm hơn để đạt tương phản → giữ màu của bản mới, nhưng `--color-simulated: #9a5b00` của bản mới chỉ đạt 4,48 trên nền `#f5e7dd` (chuẩn 4,5): đậm thêm một chút hoặc đổi nền.
- Xong khi:
  - [ ] Đã gộp; axe không có lỗi critical/serious (Playwright B12)
  - [ ] Toàn bộ test xanh
- Kết quả:

### M10-T02 · Hiệu ứng landing (FR-LAND-03)
- Trạng thái: ⬜
- Phụ thuộc: M01-T01
- Đọc: fr/01 §FR-LAND-03; ux-ui.md §9.2; kế hoạch cũ P8-05 (GSAP + ScrollTrigger theo ADR-0015)
- Xong khi:
  - [ ] Đạt các mục trong FR-LAND-03 (LCP: tiêu đề chính `opacity: 1` ngay trong HTML, "Giảm chuyển động" được tôn trọng)
- Kết quả:

### M10-T03 · Điều hướng mới, primitive, token hai lớp, giao diện tối
- Trạng thái: ⬜
- Đọc: ux-ui.md; kế hoạch cũ P8-02 (Tổng quan · Giao dịch · (+) Ghi nhanh · Kế hoạch · Trợ lý, trang "Tôi"), P8-03
- Lưu ý: đổi điều hướng sẽ đổi đường dẫn; cập nhật test E2E theo `data-testid` và vai trò, không theo câu chữ.
- Xong khi:
  - [ ] Điều hướng mới chạy trên máy tính và điện thoại; route cũ chuyển hướng đúng
  - [ ] Toàn bộ test xanh
- Kết quả:

### M10-T04 · Linh vật
- Trạng thái: ⬜
- Đọc: kế hoạch cũ P8-01 (nén ảnh, video linh vật); `finweave-web/src/components/FloatingPet.tsx` (`ChatMascot` còn định nghĩa nhưng không còn gắn vào khung chat từ commit `23b9dc3`)
- Làm: quyết gắn lại linh vật vào khung chat hay không; bỏ `test.fixme` của PET-01, PET-02 (đặt ở M00-T02) theo quyết định đó.
- Xong khi:
  - [ ] PET-01…PET-04 chạy (hoặc PET-01/02 xóa có lý do được chủ repo duyệt)
- Kết quả:

### M10-T05 · Câu chữ, chế độ CSP chặn, đo hiệu năng
- Trạng thái: ⬜
- Đọc: glossary §8 (từ ngữ giao diện); kế hoạch cũ P4-08 (CSP chặn, bỏ `unsafe-inline` ở `style-src`), P8-06 (`web-vitals`, lỗi frontend qua `/v2/client-errors`)
- Xong khi:
  - [ ] Kiểm từ cấm glossary (P2-11) xanh; CSP chế độ chặn không làm vỡ trang nào (Playwright toàn bộ)
- Kết quả:
