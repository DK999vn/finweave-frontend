# M07 · Tổng quan & Giao dịch

> SRS: [fr/07-dashboard-transactions.md](../../requirements/fr/07-dashboard-transactions.md) (FR-DASH, FR-TXN)
> Đọc chung: `AGENTS.md`; [fr/07](../../requirements/fr/07-dashboard-transactions.md); [domain/glossary.md](../../domain/glossary.md) (§3 Tiêu được, định nghĩa chỉ số); [domain/behavior.md](../../domain/behavior.md); [data-design.md](../../data/data-design.md) (sổ cái, bút toán đảo).
> Code đang có: `finweave-web/src/features/Home.tsx`, `Transactions.tsx`, `Details.tsx`, `Data.tsx`, `ImportWizard.tsx`, `ScreenshotImport.tsx`; backend `finweave-backend/src/runtime/` (sổ cái, OCR `screenshot-*.ts`, import).

## Bảng FR

| FR | Ưu tiên | Hiện trạng (30/11) | Thẻ |
|---|---|---|---|
| FR-DASH-01 | Must | 🟨 M07-T01 chờ duyệt: hàm thuần `packages/domain/src/safe-to-spend.ts`, `/dashboard` hiện ba số, có test cho tiêu chí chấp nhận. Còn thiếu dữ liệu S và thẻ tín dụng; tab khác chưa kiểm với backend thật | M07-T01 |
| FR-DASH-02 | Must | 🟨 code xong, chưa thử: "N việc cần bạn xem" trên thanh điều hướng (điện thoại: đầu trang) dẫn thẳng tới `/data/review` (`domain/review-queue.ts`); thẻ đầu Tổng quan đã bỏ 01/12 | M07-T02 |
| FR-DASH-03 | Must | 🟨 có 4 chỉ số và biểu đồ dòng tiền; chưa kiểm "số Tổng quan bằng số Trợ lý" | M07-T03 |
| FR-DASH-04 | Must | 🟨 có trang Tài khoản & Tài sản, giá có nguồn và thời điểm | M07-T04 |
| FR-DASH-05 | Must | 🟨 code xong, chưa thử: lọc danh mục, #Tag trên Tổng quan lưu trong URL (`domain/dashboard-filter.ts`); kỳ, phạm vi, đi sâu đã có | M07-T05 |
| FR-DASH-06 | Must | 🟨 có nút ẩn thông tin tài chính | M07-T05 |
| FR-DASH-07 | Must | 🟨 code xong, chưa thử: nhãn "Không phải giá thật" (`domain/price-label.ts`); nhãn giá cũ, thiếu giá không gán 0 đã có | M07-T04 |
| FR-DASH-08 | Should | 🔍 có "Mở trợ lý contextual"; chưa kiểm hỏi về biểu đồ | M07-T05 |
| FR-TXN-01 | Must | 🟨 code xong, chưa thử: nút (+) Ghi nhanh giữa thanh dưới; chưa gom Nhập, Đối soát, Nguồn thành tab con của `/transactions` | M07-T06 |
| FR-TXN-02 | Must | 🟨 code xong, chưa thử: tìm không dấu (`domain/vi-text.ts`), lọc theo nguồn | M07-T06 |
| FR-TXN-03 | Must | 🟨 có màn chi tiết giao dịch | M07-T06 |
| FR-TXN-04 | Must | 🟨 có "Sửa có lịch sử" (Playwright B03) | M07-T07 |
| FR-TXN-05 | Must | 🟨 Gemini chép ảnh vào bảng, FinWeave kiểm bằng phép tính; test theo bố cục 14 ảnh mẫu bằng AI giả; chưa đo trên AI thật | M07-T08 |
| FR-TXN-06 | Should | 🟨 có nhập CSV (preview, chọn tập con, idempotency) | M07-T09 |
| FR-TXN-07 | Must | 🟨 có hàng chờ đối soát | M07-T09 |
| FR-TXN-08 | Must | 🟨 có quản lý nguồn | M07-T09 |
| FR-TXN-09 | Should | 🟨 có merchant-learn, tag rules lưu Postgres (`fw_auth.replays`); file phụ hỏng không còn làm lỗi request | M07-T09 |

---

### M07-T01 · Ba con số chính: Tiêu được hôm nay (FR-DASH-01)
- Trạng thái: 🔵 chờ chủ repo duyệt
- Phụ thuộc: M00-T01
- Đọc: fr/07 §FR-DASH-01; glossary §3; behavior.md §5.1; code-structure.md §3 (`packages/domain`, việc cũ P2-02, P6-01); test-strategy.md (oracle)
- Làm: công thức Tiêu được hôm nay / Còn sau hóa đơn / Tiền rảnh viết thành **hàm thuần** đặt ở vị trí `packages/domain` theo code-structure.md (chỉ chuyển phần cần, không chuyển cả `src/engine/*`); `/dashboard` hiện ba số; `/home` chuyển hướng sang `/dashboard`.
- Không được đụng: các trang khác ngoài Tổng quan; câu chữ, màu (M10)
- Xong khi:
  - [x] So với oracle trên 100 bộ dữ liệu tổng hợp: trùng tới đồng (property test, việc cũ P9-01)
  - [x] Ghi một khoản 45.000 ₫ → số cập nhật ≤ 1 giây ở tab hiện tại, ≤ 30 giây ở tab khác (test). Tab khác mới kiểm bằng unit test cơ chế báo tin, chưa có E2E với backend thật (xem dưới).
  - [x] Toàn bộ test xanh
- Kết quả (30/11, Claude):
  - **Nhánh:** `feat/M07-T01-tieu-duoc-hom-nay` @ `29af272`, tách từ `integration/m00` (`700acfc`), chưa gộp.
  - **Hàm thuần:** `packages/domain/src/safe-to-spend.ts`, tính bằng `bigint`, không phụ thuộc gói nào.
    - Web import bằng đường dẫn tương đối, theo lựa chọn của chủ repo ngày 30/11.
    - Vite dev chỉ mở thêm thư mục này; `Dockerfile.web` và `.dockerignore` chép thư mục này vào image.
  - **Dựng đầu vào từ sổ** (`finweave-web/src/domain/safe-to-spend.ts`):
    - **B:** số dư tới hết hôm nay, trừ phần đã để dành cho mục tiêu.
    - **O:** phần còn phải trả của khoản chi trong Kế hoạch, đến hạn trong kỳ H.
    - **G:** phần chưa góp theo lịch góp. Khoản góp trước hạn được trừ.
    - **E:** trung bình chi ăn uống, đi lại mỗi ngày trong 8 tuần (tổng ÷ số ngày), theo quyết định Q5. behavior.md §5.1 đã sửa theo.
    - **Ngày nhận tiền:** từ khoản thu trong Kế hoạch, hoặc ngày lương người dùng trả lời. Không có thì dùng 30 ngày cuốn chiếu.
  - **Giao diện:** `SafeToSpendHero` trên cùng `/dashboard`.
    - Số âm hiện màu đỏ khi thiếu tiền trả hóa đơn, màu vàng khi chỉ thiếu phần góp, kèm một câu giải thích.
    - Bấm vào số mở "Cách tính".
    - Hỏi ngày lương một lần.
    - `/home` và `/home/assets` chuyển hướng sang `/dashboard`, giữ tham số.
  - **Tab khác:** ghi sổ xong thì báo qua `BroadcastChannel` (`services/ledger-sync.ts`). Backend vẫn còn vòng kiểm 5 giây.
  - **Test:**
    - Vitest 266/266, gồm 19 bài mới:
      - Oracle 100 bộ dữ liệu tổng hợp.
      - 4 tính chất của behavior.md, ở cả mức hàm thuần và mức sổ.
      - Cơ chế báo tin giữa các tab.
      - Đã thử gài 2 lỗi vào công thức: test bắt được cả hai.
    - Playwright mock 85 qua, 10 `fixme`, 0 lỗi. Gồm 4 bài mới `dashboard-safe-to-spend` và B12 (axe ở 3 khổ màn hình).
    - Backend 294 bài, 291 qua, 1 bỏ qua. 2 bài Postgres chập chờn khi máy tải nặng (P1-12, OTP), chạy lại thì 7/7 xanh.
    - `tsc`, 4 bản build, `check-glossary-ui`, `check-file-sizes` đều xanh.
  - **Chưa làm hoặc chưa kiểm được:**
    - S (khoản chi không theo tháng) và dư nợ thẻ tín dụng đang bằng 0, vì sổ chưa có hai loại dữ liệu này (behavior.md §5.1 "Dữ liệu cần thêm").
    - Ngày lương lưu trên thiết bị, chưa lưu trên máy chủ, vì hợp đồng API đang ghim.
    - Trợ lý và Mua sắm vẫn dùng công thức cũ (`ai-briefing.ts`); chuyển sang hàm này ở M04-T04, M06.
    - Chưa có E2E hai tab với backend thật.
    - `Dockerfile.web` đã hỏng từ trước M07-T01: test web import `infra/cloudflare/*` mà `.dockerignore` loại thư mục này. File này không được workflow nào dùng.
    - Q5 đã quyết ngày 30/11: E dùng trung bình mỗi ngày. Đã sửa code, test và behavior.md.

### M07-T02 · Thẻ "Cần bạn xem" và badge (FR-DASH-02)
- Trạng thái: 🔵 code xong, chờ chạy localhost và chủ repo thử
- Phụ thuộc: M07-T01
- Đọc: fr/07 §FR-DASH-02; ux-ui.md §3.2
- Xong khi:
  - [ ] Given 3 mục chờ (ảnh, file, chat/giọng nói, nghi trùng) → badge hiện 3 (test)
  - [ ] Toàn bộ test xanh
- Kết quả (30/11, Claude): `feat/M07-tong-quan-giao-dich` @ `c2f0112`. Thẻ "Cần bạn xem: N mục" ở đầu Tổng quan (mở `/data/review`) và badge số mục trên mục Home ở thanh bên và thanh dưới. Hàng chờ = mục kiểm tra đang mở + giao dịch nháp chưa có mục kiểm tra.
  - **Cách thử:** đăng nhập demo → Home: thấy thẻ "Cần bạn xem" và số trên mục Home bằng nhau; bấm "Mở hàng chờ" ra trang Kiểm tra dữ liệu. Đã thử tay trên bản mock: 1 mục, badge 1.

### M07-T03 · Tổng hợp, định nghĩa chỉ số dùng chung với Trợ lý (FR-DASH-03)
- Trạng thái: ⛔ chờ Q2 (chi gộp hay chi thuần)
- Phụ thuộc: M07-T01, quyết định Q2
- Đọc: fr/07 §FR-DASH-03; fr/05 §FR-ANA-01; glossary (định nghĩa thu nhập, chi gộp, hoàn tiền, chi thuần)
- Làm: một hàm tính chỉ số duy nhất cho cả Tổng quan và Trợ lý.
- Xong khi:
  - [ ] Cùng kỳ và bộ lọc, số trên Tổng quan bằng số Trợ lý trả (test so sánh hai đường)
  - [ ] Toàn bộ test xanh
- Kết quả:

### M07-T04 · Tài khoản, tài sản, giá không thật có nhãn (FR-DASH-04, 07)
- Trạng thái: 🔵 code xong, chờ chạy localhost và chủ repo thử
- Phụ thuộc: M07-T01
- Đọc: fr/07 §FR-DASH-04, 07; data-design.md (giá, nguồn)
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-DASH-04, 07 có test; nguồn giá lỗi thì hiện giá thật gần nhất kèm nhãn cũ, thiếu thì "chưa có giá" (đã có từ P0-07, bổ sung test theo SRS v5)
  - [ ] Viết lại hai bài Playwright đã tạm tắt ở M00-T02: B14b (thêm vàng theo thương hiệu, bảng giá từ `/v2/market/gold`) và OP01 (job cập nhật giá cũ đã bỏ khỏi giao diện); bản mock cần dữ liệu thị trường giả cho các bài này
  - [ ] Toàn bộ test xanh
- Kết quả (30/11, Claude): `feat/M07-tong-quan-giao-dich` @ `9ebd828`. Thêm nhãn "Không phải giá thật" cho giá không từ BTMC, PNJ, VNDIRECT và không phải giá bạn khai báo. Nguồn, thời điểm, nhãn "Giá cũ", "thiếu giá" đã có sẵn.
  - **Cách thử:** Home → Tài khoản & Tài sản → thẻ vàng hoặc cổ phiếu: dòng "Nguồn giá" có nhãn khi giá không chính thức.
  - **Chưa làm:** viết lại Playwright B14b, OP01 (giai đoạn D).

### M07-T05 · Bộ lọc, đi sâu, ẩn số tiền, dễ tiếp cận, hỏi về biểu đồ (FR-DASH-05, 06, 08)
- Trạng thái: 🔵 code xong, chờ chạy localhost và chủ repo thử (không cần chờ Q2)
- Phụ thuộc: M07-T03
- Đọc: fr/07 §FR-DASH-05, 06, 08; ux-ui.md (dễ tiếp cận)
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-DASH-05, 06 có test; axe không có lỗi critical/serious ở Tổng quan
  - [ ] FR-DASH-08 (Should) có test hoặc ghi rõ để sau
  - [ ] Toàn bộ test xanh
- Kết quả (30/11, Claude): `feat/M07-tong-quan-giao-dich` @ `bcca362`. Bộ chọn danh mục và #Tag trên Tổng quan, lưu vào URL (`category`, `tag`), áp cho phần thu chi và biểu đồ; số dư, tài sản không đổi.
  - **Cách thử:** Home → chọn danh mục "Ăn uống": URL có `category=`, thẻ Chi tiêu chỉ còn ăn uống; dán URL sang tab mới ra cùng kết quả. Đã thử tay trên bản mock.
  - **Chưa làm:** nút "Giải thích" trên mọi biểu đồ (FR-DASH-08, Should; đã có ở 4 chỗ).

### M07-T06 · Sổ giao dịch: bố cục, danh sách, tìm kiếm, chi tiết (FR-TXN-01, 02, 03)
- Trạng thái: 🔵 code xong, chờ chạy localhost và chủ repo thử
- Phụ thuộc: M00-T01
- Đọc: fr/07 §FR-TXN-01…03; api-design.md (phân trang)
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-TXN-01…03 có test
  - [ ] Toàn bộ test xanh
- Kết quả (30/11, Claude): `feat/M07-tong-quan-giao-dich` @ `4de4371`. Tìm không dấu ("pho" ra "Phở…"), tìm cả trong danh mục; bộ lọc "Nguồn"; nút (+) Ghi nhanh ở giữa thanh dưới (Ghi giao dịch, Tiền mặt nhanh, Chụp hóa đơn, Nói).
  - **Cách thử:** `/transactions?search=pho`; khổ điện thoại bấm "Ghi nhanh". Đã thử tay trên bản mock ở 375 px, không tràn ngang.
  - **Chưa làm:** gom Nhập, Đối soát, Nguồn tiền thành tab con của `/transactions` (đang ở `/data`); chi tiết giao dịch giữ như cũ.

### M07-T07 · Thêm, sửa, xóa không mất lịch sử (FR-TXN-04)
- Trạng thái: 🔵 code xong, chờ chạy localhost và chủ repo thử
- Phụ thuộc: M07-T06
- Đọc: fr/07 §FR-TXN-04; data-design.md (bút toán đảo, không UPDATE/DELETE bút toán đã niêm phong); transactions-and-concurrency.md (409 khi xung đột)
- Xong khi:
  - [ ] Sửa và xóa tạo bút toán đảo, lịch sử giữ đủ; sửa đồng thời trả 409 (test Postgres thật)
  - [ ] Toàn bộ test xanh
- Kết quả (30/11, Claude): Đối chiếu, không cần code thêm. Sửa giao dịch đã ghi sổ = đảo + giao dịch thay thế, xóa = đảo, lịch sử giữ đủ (`domain/commands.ts`, backend sổ cái), xung đột phiên bản trả 409.
  - **Cách thử:** mở một giao dịch → "Sửa có lịch sử" hoặc xóa → danh sách còn đúng một dòng nhãn "Đã sửa" (hoặc không còn, nếu xóa), chi tiết có lịch sử (từ UAT 24/12/2026).
  - **Chưa làm:** test Postgres thật (giai đoạn D).

### M07-T08 · Đọc ảnh hóa đơn và ảnh chụp màn hình (FR-TXN-05)
- Trạng thái: 🔵 code xong, chờ chạy localhost và chủ repo thử
- Phụ thuộc: M07-T06
- Đọc: fr/07 §FR-TXN-05; ai-design.md (OCR, model `ocr` trong manifest); thư mục mẫu `Mẫu OCR và Plan&Aim Function` cạnh repo (14 ảnh)
- Xong khi:
  - [x] Test theo bố cục ảnh BIDV, OCB, MoMo, TPBank, FujiMart (dữ liệu giả, không gọi AI)
  - [ ] 9/9 ảnh mẫu đọc đúng số tiền trên bản thật (chủ repo thử, mỗi ảnh tốn một lượt gọi AI)
- Kết quả (30/11, Claude): Đối chiếu, không cần code thêm: đọc ảnh chạy với 9 ảnh mẫu TPBank, ZaloPay, FujiMart.
  - **Cách thử:** Dữ liệu → Quét ảnh, chọn ảnh mẫu trong thư mục `Mẫu OCR và Plan&Aim Function`.
  - **Chưa làm:** chưa thử ảnh BIDV, OCB, MoMo; test cho các ảnh này (giai đoạn D).
- Kết quả (25/12, Claude, sau UAT giai đoạn 4): bỏ Tesseract và bộ tách chữ cũ (đọc sai tiếng Việt, mất khoản thu 2.000.000 ₫, tự đoán ngày). AI chép vào bảng cố định, máy chủ kiểm tổng tiền, số dư, ngày. Mỗi ảnh gọi AI một lần, 20 ảnh mỗi ngày, không lưu ảnh. Bỏ chế độ tự lưu; tách món ghi một lần. Màn xem lại gọn hơn, sửa được giá từng món.
  - **Chưa làm:** đo tỷ lệ đọc đúng trên AI thật; "lưu chứng từ" (mục 5) chưa có.

### M07-T09 · CSV, đối soát, nguồn tiền, học từ lần sửa tay (FR-TXN-06…09)
- Trạng thái: 🔵 code xong, chờ chạy localhost và chủ repo thử
- Phụ thuộc: M07-T07
- Đọc: fr/07 §FR-TXN-06…09; data-design.md (khử trùng)
- Lưu ý: tag rules đang lưu file cạnh secret (mất khi Cloud Run khởi động lại) → chuyển vào DB trong thẻ này.
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-TXN-07, 08 (Must) có test; FR-TXN-06, 09 (Should) có test hoặc ghi rõ để sau
  - [ ] Tag rules lưu trong Postgres (migration mới)
  - [ ] Toàn bộ test xanh
- Kết quả (30/11, Claude): `feat/M07-tong-quan-giao-dich` @ `375f44f`. Tag rules **đã** lưu trong Postgres (`fw_auth.replays`, niêm phong), ghi chú cũ về "lưu file" đã lỗi thời. Nay ghi file phụ hỏng thì bỏ qua, không làm lỗi request. CSV, đối soát, kiểm đếm tiền mặt lệch tạo mục cần xem, merchant-learn đã có.
  - **Cách thử:** Giao dịch → Quản lý Quy tắc Tự động Gắn nhãn → lưu quy tắc, tải lại trang vẫn còn.
  - **Chưa làm (FR-TXN-08):** loại tài khoản thẻ tín dụng, cờ "chi tiêu được" cho tài khoản. Cần migration và sửa form; công thức Tiêu được hiện coi nợ thẻ = 0, mọi tài khoản chưa lưu trữ đều chi tiêu được.
