# M07 · Tổng quan & Giao dịch

> SRS: [fr/07-dashboard-transactions.md](../../requirements/fr/07-dashboard-transactions.md) (FR-DASH, FR-TXN)
> Đọc chung: `AGENTS.md`; [fr/07](../../requirements/fr/07-dashboard-transactions.md); [domain/glossary.md](../../domain/glossary.md) (§3 Tiêu được, định nghĩa chỉ số); [domain/behavior.md](../../domain/behavior.md); [data-design.md](../../data/data-design.md) (sổ cái, bút toán đảo).
> Code đang có: `finweave-web/src/features/Home.tsx`, `Transactions.tsx`, `Details.tsx`, `Data.tsx`, `ImportWizard.tsx`, `ScreenshotImport.tsx`; backend `finweave-backend/src/runtime/` (sổ cái, OCR `screenshot-*.ts`, import).

## Bảng FR

| FR | Ưu tiên | Hiện trạng (30/11) | Thẻ |
|---|---|---|---|
| FR-DASH-01 | Must | 🟨 M07-T01 chờ duyệt: hàm thuần `packages/domain/src/safe-to-spend.ts`, `/dashboard` hiện ba số, có test cho tiêu chí chấp nhận. Còn thiếu dữ liệu S và thẻ tín dụng; tab khác chưa kiểm với backend thật | M07-T01 |
| FR-DASH-02 | Must | 🟨 có hàng chờ kiểm tra (`reviews`); chưa kiểm thẻ đầu trang và badge | M07-T02 |
| FR-DASH-03 | Must | 🟨 có 4 chỉ số và biểu đồ dòng tiền; chưa kiểm "số Tổng quan bằng số Trợ lý" | M07-T03 |
| FR-DASH-04 | Must | 🟨 có trang Tài khoản & Tài sản | M07-T04 |
| FR-DASH-05 | Must | 🟨 có bộ lọc kỳ, phạm vi, đi sâu danh mục | M07-T05 |
| FR-DASH-06 | Must | 🟨 có nút ẩn thông tin tài chính | M07-T05 |
| FR-DASH-07 | Must | 🟨 P0-07 đã bỏ giá giả ở edge, có nhãn giá cũ | M07-T04 |
| FR-DASH-08 | Should | 🔍 có "Mở trợ lý contextual"; chưa kiểm hỏi về biểu đồ | M07-T05 |
| FR-TXN-01 | Must | 🔍 | M07-T06 |
| FR-TXN-02 | Must | 🟨 có danh sách, lọc | M07-T06 |
| FR-TXN-03 | Must | 🟨 có màn chi tiết giao dịch | M07-T06 |
| FR-TXN-04 | Must | 🟨 có "Sửa có lịch sử" (Playwright B03) | M07-T07 |
| FR-TXN-05 | Must | 🟨 có OCR (Tesseract, Windows OCR, Gemini); test 9 ảnh mẫu TPBank/ZaloPay/FujiMart; chưa có test cho ảnh BIDV, OCB, MoMo | M07-T08 |
| FR-TXN-06 | Should | 🟨 có nhập CSV (preview, chọn tập con, idempotency) | M07-T09 |
| FR-TXN-07 | Must | 🟨 có hàng chờ đối soát | M07-T09 |
| FR-TXN-08 | Must | 🟨 có quản lý nguồn | M07-T09 |
| FR-TXN-09 | Should | 🟨 có `POST /v2/ai/merchant-learn`, tag rules | M07-T09 |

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
- Trạng thái: ⬜
- Phụ thuộc: M07-T01
- Đọc: fr/07 §FR-DASH-02; ux-ui.md §3.2
- Xong khi:
  - [ ] Given 3 mục chờ (ảnh, file, chat/giọng nói, nghi trùng) → badge hiện 3 (test)
  - [ ] Toàn bộ test xanh
- Kết quả:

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
- Trạng thái: ⬜
- Phụ thuộc: M07-T01
- Đọc: fr/07 §FR-DASH-04, 07; data-design.md (giá, nguồn)
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-DASH-04, 07 có test; nguồn giá lỗi thì hiện giá thật gần nhất kèm nhãn cũ, thiếu thì "chưa có giá" (đã có từ P0-07, bổ sung test theo SRS v5)
  - [ ] Viết lại hai bài Playwright đã tạm tắt ở M00-T02: B14b (thêm vàng theo thương hiệu, bảng giá từ `/v2/market/gold`) và OP01 (job cập nhật giá cũ đã bỏ khỏi giao diện); bản mock cần dữ liệu thị trường giả cho các bài này
  - [ ] Toàn bộ test xanh
- Kết quả:

### M07-T05 · Bộ lọc, đi sâu, ẩn số tiền, dễ tiếp cận, hỏi về biểu đồ (FR-DASH-05, 06, 08)
- Trạng thái: ⬜
- Phụ thuộc: M07-T03
- Đọc: fr/07 §FR-DASH-05, 06, 08; ux-ui.md (dễ tiếp cận)
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-DASH-05, 06 có test; axe không có lỗi critical/serious ở Tổng quan
  - [ ] FR-DASH-08 (Should) có test hoặc ghi rõ để sau
  - [ ] Toàn bộ test xanh
- Kết quả:

### M07-T06 · Sổ giao dịch: bố cục, danh sách, tìm kiếm, chi tiết (FR-TXN-01, 02, 03)
- Trạng thái: ⬜
- Phụ thuộc: M00-T01
- Đọc: fr/07 §FR-TXN-01…03; api-design.md (phân trang)
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-TXN-01…03 có test
  - [ ] Toàn bộ test xanh
- Kết quả:

### M07-T07 · Thêm, sửa, xóa không mất lịch sử (FR-TXN-04)
- Trạng thái: ⬜
- Phụ thuộc: M07-T06
- Đọc: fr/07 §FR-TXN-04; data-design.md (bút toán đảo, không UPDATE/DELETE bút toán đã niêm phong); transactions-and-concurrency.md (409 khi xung đột)
- Xong khi:
  - [ ] Sửa và xóa tạo bút toán đảo, lịch sử giữ đủ; sửa đồng thời trả 409 (test Postgres thật)
  - [ ] Toàn bộ test xanh
- Kết quả:

### M07-T08 · Đọc ảnh hóa đơn và ảnh chụp màn hình (FR-TXN-05)
- Trạng thái: ⬜
- Phụ thuộc: M07-T06
- Đọc: fr/07 §FR-TXN-05; ai-design.md (OCR, model `ocr` trong manifest); thư mục mẫu `Mẫu OCR và Plan&Aim Function` cạnh repo (14 ảnh)
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-TXN-05 có test; thêm test cho ảnh BIDV, OCB, MoMo (hiện chỉ 9/14 ảnh có test)
  - [ ] Toàn bộ test xanh, gồm `ocr-samples.test.ts` chạy với thư mục mẫu thật
- Kết quả:

### M07-T09 · CSV, đối soát, nguồn tiền, học từ lần sửa tay (FR-TXN-06…09)
- Trạng thái: ⬜
- Phụ thuộc: M07-T07
- Đọc: fr/07 §FR-TXN-06…09; data-design.md (khử trùng)
- Lưu ý: tag rules đang lưu file cạnh secret (mất khi Cloud Run khởi động lại) → chuyển vào DB trong thẻ này.
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-TXN-07, 08 (Must) có test; FR-TXN-06, 09 (Should) có test hoặc ghi rõ để sau
  - [ ] Tag rules lưu trong Postgres (migration mới)
  - [ ] Toàn bộ test xanh
- Kết quả:
