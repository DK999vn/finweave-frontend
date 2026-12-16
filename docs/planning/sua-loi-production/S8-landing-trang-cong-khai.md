# S8 · Landing và trang công khai

- **Ưu tiên:** P2. Riêng L-B3 nên làm cùng S4: chính sách phải đọc được **trước khi** đăng ký.
- **Nhánh đề xuất:** `fix/s8-landing`.
- **Phụ thuộc:** nội dung chính sách lấy từ S4 (NĐ 356/2025, danh sách bên xử lý dùng chung).
- **Lỗi trong nhóm:** L-B1, L-B2, L-B3, L-B4, L-B5.
- **Đọc thêm:**
  - `docs/requirements/fr/01-landing.md`: bảng 8 phần, phần 8 "Chân trang" ở dòng 57; dòng 32; dòng 190 (trang offline);
  - `docs/planning/modules/M01-landing.md` dòng 11–18 (trạng thái FR-LAND);
  - `docs/security/security-design.md` §6;
  - luật màu và giao diện trong bộ nhớ dự án (nền trắng, đỏ chỉ để nhấn).

## 1. Lỗi trong nhóm

| Mã | Thấy | Yêu cầu |
|---|---|---|
| L-B1 | Chân trang "Điều khoản sử dụng" trỏ `/auth/login`. Không có trang điều khoản | FR-LAND, phần 8 (dòng 57): chân trang có **điều khoản** |
| L-B2 | `mailto:security@finweave.pages.dev`. Tên miền không có bản ghi MX nên thư không tới | Phần 8: **liên hệ bảo mật** phải dùng được |
| L-B3 | "Chính sách quyền riêng tư" đẩy khách sang trang đăng nhập. Chưa đăng ký thì không đọc được chính sách | CON-L02: thông báo xử lý dữ liệu phải có **trước** khi đồng ý |
| L-B4 | Không có service worker và trang offline | FR-LAND-08, `01-landing.md` dòng 190: "Mất mạng: service worker trả trang offline có nút "Thử lại"" |
| L-B5 | Ở 360 px và 390 px, landing **không có nút Đăng nhập** nào | Người đã có tài khoản phải vào được từ landing trên điện thoại |

## 2. Nguyên nhân gốc chi tiết

### 2.1. Chân trang trỏ tạm tới trang có sẵn, vì trang công khai chưa được làm (L-B1, L-B3)

`finweave-web/landing/index.html`:

```html
468  <a href="/me/privacy">Chính sách quyền riêng tư</a>
469  <a href="/auth/login">Điều khoản sử dụng</a>
470  <a href="mailto:security@finweave.pages.dev">Liên hệ bảo mật</a>
```

- `/me/privacy` là trang **trong app**, cần phiên đăng nhập. Khách chưa đăng nhập bị chuyển sang Đăng nhập (đúng luật ở `01-landing.md` dòng 32 cho trang trong app).
- Repo **không có** trang điều khoản nào: tìm "Điều khoản sử dụng" chỉ thấy đúng dòng 469.
- Chính sách đầy đủ cũng chỉ có trong app. Hộp chính sách ở trang đăng ký (`AuthPolicyModal.tsx`) chỉ có 3 gạch đầu dòng và dẫn NĐ 13/2023 (xem S4, L-B8).

**Trạng thái trong kế hoạch:** FR-LAND-01 và FR-LAND-02 ghi 🟨 "code xong, **chưa thử**" (`M01-landing.md` dòng 11–12). Liên kết trỏ tạm chưa bao giờ được bấm thử.

**Mức tin:** Chắc chắn.

### 2.2. Địa chỉ thư bảo mật đặt trên tên miền không nhận thư (L-B2)

- `finweave.pages.dev` là tên miền con do Cloudflare Pages cấp. Chủ dự án không đặt được bản ghi MX cho tên miền này, nên `security@finweave.pages.dev` **không bao giờ nhận được thư**.
- Địa chỉ được viết theo mẫu chung "security@<tên miền>", không ai gửi thử.

**Mức tin:** Cao. Lúc đo đã tra MX và không có bản ghi. Ý "không đặt MX được cho `pages.dev`" là kiến thức chung về Cloudflare Pages.

### 2.3. Không có service worker (L-B4)

- Landing có `manifest` (`index.html` dòng 15), nhưng không có service worker và không có trang offline.
- Chính kế hoạch đã ghi rõ thiếu: `M01-landing.md` dòng 18, FR-LAND-08: "chưa có trang offline của service worker". Lỗi này **đã biết** từ trước hạn nộp.

**Mức tin:** Chắc chắn.

### 2.4. CSS ẩn nút Đăng nhập trên màn hẹp (L-B5)

`finweave-web/landing/landing.css`:

```css
426 @media (max-width: 1023px) { .fw-nav-links { display: none; } … }
435 @media (max-width: 899px)  { … .fw-hero-copy .cta-row .ghost { display: none; } … }   /* dòng 440 */
461 @media (max-width: 479px)  { … .fw-nav-actions .ghost { display: none; } … }          /* dòng 463 */
```

Nút Đăng nhập có ở hai chỗ, cả hai đều dùng lớp `.ghost`:
- thanh trên (`index.html` dòng 56);
- phần đầu trang (dòng 83).

| Độ rộng | Nút ở phần đầu trang | Nút ở thanh trên |
|---|---|---|
| < 900 px | **Ẩn** (dòng 440) | còn |
| < 480 px | **Ẩn** | **Ẩn** (dòng 463) |

Vậy ở 360 px và 390 px **không còn nút nào**. Không có menu thay thế: `.fw-nav-links` đã ẩn từ 1023 px.

**5 Whys:**
1. Vì sao mất nút? Vì CSS ẩn nút phụ (`.ghost`) để màn hẹp gọn hơn.
2. Vì sao ẩn cả hai? Mỗi quy tắc được viết cho một chỗ, không ai xét chung.
3. Vì sao không thấy? Không kiểm ở 360 px và 390 px như `AGENTS.md` §7 yêu cầu (FR-LAND-05 ghi "360 px không tràn", chỉ kiểm tràn ngang, không kiểm đủ nút).

**Mức tin:** Chắc chắn ([C], thấy trên production).

## 3. Phạm vi sửa

**Web:**
- `finweave-web/landing/index.html` dòng 56, 83, 468–470;
- `finweave-web/landing/landing.css` dòng 426–470;
- trang công khai mới cho **chính sách quyền riêng tư** và **điều khoản**, nằm ngoài app, không cần đăng nhập. Có thể dựng như landing (`dist/landing`, FR-LAND-04: không import app);
- service worker và trang offline (FR-LAND-08).

**Cấu hình:** một địa chỉ thư bảo mật nhận được thư thật. Chủ dự án cần chọn địa chỉ; không tự tạo tài khoản thư.

**Tài liệu:** `01-landing.md` nếu đổi đường dẫn; `security-design.md` §6 nếu đổi địa chỉ liên hệ.

## 4. Hướng sửa (chưa làm)

1. **Trang chính sách và điều khoản công khai.**
   - Đường dẫn ví dụ `/chinh-sach` và `/dieu-khoan`.
   - Nội dung chính sách lấy từ **cùng nguồn** với S4: NĐ 356/2025, danh sách bên xử lý, chuyển dữ liệu ra nước ngoài.
   - Điều khoản cần chủ dự án viết hoặc duyệt, vì là văn bản pháp lý.
2. **Liên hệ bảo mật:** dùng địa chỉ thư chủ dự án chọn, hoặc một trang/biểu mẫu liên hệ. Ghi vào `security-design.md`.
3. **Nút Đăng nhập trên màn hẹp:** giữ ít nhất một nút Đăng nhập ở mọi độ rộng. Ví dụ ở thanh trên, dạng chữ nhỏ cạnh nút "Dùng thử".
4. **Service worker:** chỉ lưu trang offline và tài nguyên của landing. Không lưu dữ liệu người dùng, không lưu API.

## 5. Xong khi

- [ ] Ở cửa sổ ẩn danh chưa đăng nhập: bấm "Chính sách quyền riêng tư" và "Điều khoản sử dụng" đều mở được trang, **không** bị chuyển sang Đăng nhập.
- [ ] Gửi thử một thư tới địa chỉ liên hệ bảo mật mới và nhận được.
- [ ] 360 px, 390 px, 768 px, máy tính: luôn thấy nút Đăng nhập. Có ảnh chụp trong PR.
- [ ] Tắt mạng sau khi đã mở landing một lần: tải lại thấy trang offline có nút "Thử lại".
- [ ] `M01-landing.md` ghi trạng thái đúng sau khi đã thử.

## 6. Rủi ro và câu hỏi

- Nội dung điều khoản và chính sách là **văn bản pháp lý**. Agent chỉ dựng trang, chủ dự án duyệt chữ.
- Service worker lưu sai có thể làm người dùng kẹt ở bản cũ sau deploy. Cần cơ chế đổi phiên bản bộ nhớ đệm (cache).
