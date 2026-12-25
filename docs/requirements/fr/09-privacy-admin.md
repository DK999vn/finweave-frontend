# SRS FinWeave v5.0 — Quyền riêng tư của người dùng và Cổng quản trị (FR-PRIV, FR-ADMIN)

> Thuộc [SRS v5.0](../srs.md) · Cập nhật 29/11/2026 · Từ ngữ theo [Từ điển thuật ngữ](../../domain/glossary.md).
> **Mẫu mỗi FR:** Mô tả · Yêu cầu chi tiết · Tiêu chí chấp nhận · Ưu tiên · Nguồn.
> Phần "AI được thấy gì, được làm gì" (mức quyền AI, che dữ liệu, đồng ý cho AI, nhật ký AI) nằm ở FR-AI-GOV trong `03-assistant.md`. File này là phần quyền riêng tư chung và Cổng quản trị.

---

## Quyền riêng tư (FR-PRIV)

### FR-PRIV-01. Trang "Quyền riêng tư và AI"

**Mô tả:** Người dùng thấy và điều khiển mọi thứ về dữ liệu của mình ở một chỗ.

**Yêu cầu chi tiết:** ở trang Tôi (`/me/privacy`; `/privacy-center` chuyển hướng); gồm: dữ liệu của tôi đi đâu (FR-AI-GOV-01) · đồng ý theo mục đích · mức quyền AI · lịch sử việc Trợ lý đã làm · cài đặt Trợ lý · nguồn gốc và chất lượng dữ liệu · nhật ký truy cập hỗ trợ · xuất dữ liệu · xóa dữ liệu.

**Ưu tiên:** Must · **Nguồn:** UC-32.

### FR-PRIV-02. Đồng ý theo mục đích

**Mô tả:** Người dùng đồng ý riêng cho từng việc dùng dữ liệu, và rút lại bất cứ lúc nào.

**Yêu cầu chi tiết:**
1. Mục đích: phân tích bằng AI, OCR, giọng nói, bộ nhớ AI, cá nhân hóa tư vấn, đo lường sản phẩm theo từng người.
2. Mặc định **chưa đồng ý**; mỗi mục đích một ô tích, không gộp; có câu giải thích lợi ích và rủi ro.
3. Lưu bản ghi đồng ý kèm phiên bản chính sách và thời điểm; rút lại có hiệu lực ngay cho lượt sau.
4. Chính sách đổi thì hỏi lại những mục đích bị ảnh hưởng.

**Tiêu chí chấp nhận:** Given rút đồng ý "phân tích bằng AI", Then lượt chat sau không gửi dữ liệu sổ cho model; Trợ lý chỉ trả lời câu chung.

**Ưu tiên:** Must · **Nguồn:** UC-32; CON-L02; NFR-30.

### FR-PRIV-03. Nguồn gốc và chất lượng dữ liệu

**Yêu cầu chi tiết:** mỗi giao dịch có nguồn và độ tin cậy (FR-REC-06); danh sách quy tắc cửa hàng đã học, sửa hoặc xóa được; quét chất lượng sổ (trùng, thiếu danh mục, bất thường) dẫn tới Đối soát. **Dọn sổ theo gợi ý** luôn mở bản xem trước từng thay đổi, bỏ chọn được, chỉ ghi khi bấm Xác nhận và hoàn tác được. Mỗi lần tối đa 5 khoản thiếu danh mục và 3 tên cửa hàng, còn nữa thì báo số mục còn lại. Đoán danh mục theo chữ có dấu ("trả" khác "trà"); khoản thu chỉ được gợi ý danh mục thu. Mọi con số ở trang này và file CSV chỉ tính giao dịch đang có hiệu lực, cùng một bộ đếm.

**Ưu tiên:** Should · **Nguồn:** UC-32.

### FR-PRIV-04. Mức quyền AI

Xem FR-AI-GOV-03. (Giữ mã để không gãy truy vết.)

### FR-PRIV-05. Xuất dữ liệu

**Mô tả:** Người dùng lấy toàn bộ dữ liệu của mình ra để giữ hoặc chuyển đi.

**Yêu cầu chi tiết:** JSON (đầy đủ) hoặc CSV (giao dịch); cần xác thực lại; bị chặn trong khóa 24 giờ (FR-AUTH-10); mỗi module tự cung cấp phần của mình qua `PersonalDataPort.export` nên không sót bảng (Lớp và đối tượng R6); link tải hạn 24 giờ, dùng một lần. Chỉ báo "đã tải" khi tệp thật sự về máy.

**Tiêu chí chấp nhận:** test CI: mọi module có bảng chứa dữ liệu người dùng đều có `export`.

**Ưu tiên:** Must · **Nguồn:** UC-32; CON-L03.

### FR-PRIV-06. Xóa dữ liệu và tài khoản

**Mô tả:** Người dùng xóa bộ nhớ AI, hoặc xóa hẳn tài khoản, và việc xóa là thật, kể cả trong bản sao lưu.

**Yêu cầu chi tiết:**
1. **Xóa bộ nhớ AI:** xác nhận một lần; xóa vector và bản đã che trong nhật ký AI.
2. **Xóa tài khoản:** xác thực lại; gõ cụm xác nhận; gợi ý xuất dữ liệu trước.
   - Ngừng mọi xử lý ngay lúc gửi yêu cầu (không AI, không job, không thống kê); phiên bị khóa, chỉ còn nút "Hủy yêu cầu xóa". Trạng thái đọc từ máy chủ; hủy không thành công thì phải báo là tài khoản vẫn đang chờ xóa.
   - Chờ 7 ngày rồi xóa, hoặc "Xóa ngay"; email lúc gửi yêu cầu và 24 giờ trước khi xóa.
   - Xóa bằng `PersonalDataPort.erase` ở mọi module và **xóa khóa mã hóa của workspace** (crypto-shredding), nên bản sao lưu cũ cũng không đọc được.
   - Tổng thời gian tới khi xóa xong ≤ 8 ngày, trong hạn 15 ngày của NĐ 356 (CON-L03) (Hành vi §4.7).
3. Không hoàn tác được sau khi xóa xong; nói rõ trước khi xác nhận.

**Tiêu chí chấp nhận:** sau khi xóa xong, khôi phục bản sao lưu cũ vào branch tạm: dữ liệu văn bản tự do của workspace không giải mã được.

**Ưu tiên:** Must · **Nguồn:** UC-32; CON-L03.

### FR-PRIV-07. Quyền hỗ trợ có hạn

**Mô tả:** Khi cần hỗ trợ, người dùng tự cho phép đội hỗ trợ xem tài khoản trong thời gian ngắn, và thấy được ai đã xem gì.

**Yêu cầu chi tiết:** nút "Cho phép hỗ trợ xem tài khoản" (24 giờ, chỉ đọc); mỗi lần đọc ghi nhật ký người dùng xem được; người dùng thu hồi bất cứ lúc nào (Security §7.2). Trạng thái đọc từ máy chủ mỗi lần mở trang; cấp hoặc thu hồi lỗi thì báo lỗi, không được báo thành công.

**Tiêu chí chấp nhận:** không có quyền thì Admin đọc bảng tài chính bị từ chối ở mức DB.

**Ưu tiên:** Must · **Nguồn:** Security §7.2; product-overview.md §6.9.

### FR-PRIV-08. Ẩn số tiền

**Yêu cầu chi tiết:** công tắc một chạm ở đầu trang (trạng thái lưu bền trong `localStorage`, giữ nguyên khi tải lại trang); che mọi số tiền ở mọi màn, kể cả thẻ đề xuất, thẻ mua sắm, radar, biểu đồ, thông báo; Trợ lý không đọc to số tiền; tùy chọn bật sẵn mỗi lần mở app.

**Tiêu chí chấp nhận:** bật thì không còn chữ số tiền nào trong DOM nhìn thấy được (test quét).

**Ưu tiên:** Must · **Nguồn:** NFR-12.

---

## Cổng quản trị (FR-ADMIN)

**Mô tả chung:** Đội vận hành giữ hệ thống chạy tốt mà không đọc được số dư, giao dịch hay nội dung chat của người dùng. Cổng ở origin riêng `finweave-admin.pages.dev`, chạy service `fw-ops` với role DB không có quyền đọc bảng tài chính.

| Mã | Yêu cầu chi tiết | Tiêu chí chấp nhận | Ưu tiên |
|---|---|---|---|
| FR-ADMIN-01 | **Đăng nhập:** Cloudflare Access (GitHub có 2FA của thành viên trong danh sách) + mật khẩu + TOTP; phiên 15 phút không hoạt động, tối đa 8 giờ; xác thực lại trước thao tác nhạy cảm; lộ trình chuyển sang passkey | Phiên Admin không dùng được ở app người dùng và ngược lại | Must |
| FR-ADMIN-02 | **Giám sát:** sức khỏe backend và DB, khả dụng so với SLO 99,5%, độ trễ p95 đọc/ghi, tỷ lệ lỗi, CU-giờ của Neon so với hạn mức, chi phí Cloud Run và AI so với trần (NF §4, §10) | Số trên Cổng khớp dashboard Grafana | Must |
| FR-ADMIN-03 | **AI:** theo dõi lượt, chi phí, lỗi theo nhà cung cấp; công tắc tắt nhanh AI, OCR, giọng nói, Sandbox, tư vấn mua sắm (có hiệu lực ≤ 60 giây); đặt quota và thời gian nghỉ | Tắt AI → lượt mới trả thông báo bảo trì trong ≤ 60 giây | Should |
| FR-ADMIN-04 | **Nguồn và bộ đọc:** trạng thái nguồn giá và bộ đọc OCR, phiên bản, lỗi gần nhất; tắt nguồn có xác nhận | Tắt bộ đọc không xóa kết quả cũ | Should |
| FR-ADMIN-05 | **Tác vụ nền:** lọc theo trạng thái, loại; xem lease, số lần thử; chạy lại job lỗi; chạy lại không ghi hai lần | Kế thừa AC-37 | Should |
| FR-ADMIN-06 | **Tài khoản:** tra theo mã nội bộ; chỉ thấy trạng thái tài khoản và phiên, **không thấy email, số tài khoản, số dư, giao dịch, nội dung chat**; đọc thêm chỉ khi người dùng cấp quyền hỗ trợ (FR-PRIV-07) | Test DB: role `ops` `SELECT` bảng tài chính → lỗi quyền | Must |
| FR-ADMIN-07 | **Kiểm toán:** mọi thao tác qua Xem trước → Xác nhận kèm lý do; nhật ký không sửa được (chuỗi HMAC neo ra R2); kiểm toàn vẹn sổ cái (mọi giao dịch cân, chuỗi niêm phong đúng) | Sửa trực tiếp một dòng nhật ký → bước kiểm báo đứt chuỗi | Must |
| FR-ADMIN-08 | **Hai người duyệt** cho thao tác phá hủy: khôi phục backup, xóa thay người dùng, đổi cấu hình bảo mật; một người tạo, người khác duyệt | Người tạo không tự duyệt được | Must |
| FR-ADMIN-09 | **Cờ tính năng:** bật/tắt, phần trăm, danh sách thử, ngày hết hạn; cờ quá hạn làm CI báo đỏ | Kiểm cờ quá hạn trong CI | Should |

**Nguồn:** UC-24…UC-27; Security §7; Các hạng mục Architecture §2.
