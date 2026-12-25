# UX/UI: người dùng thấy gì, làm gì, và FinWeave dựng giao diện ra sao

> **Trạng thái:** đã chốt v1.1, ngày 29/11/2026; có ghi chú v1.2 từ thư mục B (mục "Ghi chú v1.2"). Đội giao cho Claude cân nhắc thêm đánh đổi rồi quyết; kết quả và lý do ở §15.
> **Đầu vào:**
> - Các file đã chốt v1.1: `constraints.md` (18+, đồng ý mặc định chưa tích, nhãn AI), `behavior.md` (§5 Safe-to-Spend 3 tầng, §8 offline, §11 trạng thái giao diện), `api-design.md` (SSE, revision, hàng đợi offline), `security-design.md` (§5 phiên, §9 CSP và dữ liệu trình duyệt), `ai-design.md` (§8 thẻ bằng chứng, §9 giọng nói).
> - Sản phẩm: `docs/product/prd.md` §2 (người dùng, chỉ số), `docs/design/interface-catalogue.md` (50 mã màn hình), `docs/design/admin-ui-specification.md`, `docs/frontend/mascot-interactions.md`.
> - Đo đạc: `docs/reviews/security-performance-review-report.md` §5.2–5.3 (Core Web Vitals, bundle, `PERF-*`).
> - Code đọc ngày 29/11/2026: `finweave-web/` (React 19.3, React Router 8.4, TanStack Query 5, react-hook-form + zod, Radix Dialog, Lucide, ECharts 6, GSAP, Capacitor 8; 57 file `.tsx`, khoảng 22.500 dòng), `src/design/tokens.css`, `public/`.
> - Thư mục B: `fr-rationale.md` (Landing, giao diện chat giọng nói). Phần mô phỏng landing của MoMo làm ở bước hoàn thiện thư mục B.
>
> **Tiêu chí chọn:** miễn phí, rồi tốt nhất trong tầm giá, rồi đánh đổi.
> **Ký hiệu:** ✅ đã kiểm chứng; 🟡 cần kiểm lại; ⚠️ khoảng trống trong code; **Chốt** là lựa chọn đề xuất.

---

## 0. Tóm tắt quyết định

1. **Thiết kế cho điện thoại tầm trung, một tay, mạng 4G chập chờn trước tiên.** Người dùng chính là sinh viên và người mới đi làm, chủ yếu dùng điện thoại (PRD §2). Màn 360 px là chuẩn để kiểm. 320 px vẫn phải dùng được.
2. **Điều hướng:** thanh tab dưới cùng gồm Tổng quan · Giao dịch · nút **(+) Ghi nhanh** ở giữa · Kế hoạch · Trợ lý. "Dữ liệu và nguồn" chuyển vào trang **Tôi**. Nhãn toàn tiếng Việt: thay "Home", "Plan" hiện tại (đã chốt Q1).
3. **Ghi một giao dịch tối đa 3 lần chạm**, bằng chữ, giọng nói hay ảnh. Đây là thao tác người dùng làm nhiều nhất.
4. **Mỗi màn có đủ 8 trạng thái** (Hành vi §11). Ghi tiền thì "bi quan" (chờ server xác nhận) nhưng hiện ngay dòng "Đang lưu". Hoàn tác được thì dùng nút Hoàn tác, không hỏi "Bạn có chắc không?". Hỏi xác nhận chỉ dành cho việc không quay lại được.
5. **Hiệu năng là yêu cầu UX:** trang Tổng quan đang tải 19,73 MB, trong đó 14,84 MB là ảnh. Ngân sách mới: JS khởi động ≤ 200 KB (gzip), ảnh ≤ 300 KB mỗi màn, LCP ≤ 2,5 giây trên Android tầm trung qua 4G (§10).
6. **Design system:** giữ CSS tự viết với token (không chuyển sang Tailwind), tách thành hai lớp primitive → semantic, làm đủ giao diện tối. Primitive tương tác (dialog, menu, select, tooltip, toast) dùng **Base UI** thay cho Radix (đã chốt Q2). Tên 3 tầng tiền trên giao diện: **Còn sau hóa đơn · Tiêu được hôm nay · Tiền rảnh** (đã chốt Q3).
7. **Định dạng tiền theo SRS NFR-33:** `45.000 ₫` (đúng kết quả của `Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' })`), âm là `−45.000 ₫` kèm màu **và** dấu hay biểu tượng (không truyền nghĩa chỉ bằng màu), chữ số cùng độ rộng (`tabular-nums`).
8. **Khả năng tiếp cận: WCAG 2.2 mức AA.** Có cảnh báo trước khi phiên 30 phút hết hạn; vùng chạm tối thiểu 44 px cho nút chính; câu trả lời AI đang chạy được đọc cho trình đọc màn hình theo từng câu; **vẫn tôn trọng cài đặt "Giảm chuyển động" của hệ điều hành** bằng hiệu ứng thay thế, không tắt hết (đã chốt Q4).
9. **Kiến trúc frontend:** SPA cho app; **Landing là bản build tĩnh riêng, cùng origin, không dùng chung JS với app, không có script của bên thứ ba** (đã chốt Q5). Bỏ polling 3 giây, thay bằng sự kiện SSE. Bỏ file hợp đồng 2,38 MB khỏi bundle. Gỡ Mock Service Worker khỏi bản production.
10. **PWA thật** (hiện chưa có manifest hay service worker): service worker tự viết, chỉ cache vỏ ứng dụng, không cache dữ liệu tài chính. Hàng đợi offline đẩy lên khi mở app hoặc có mạng lại, vì iOS không có Background Sync (§9.3).
11. **Nội dung:** xưng "mình – bạn", câu ngắn, không phán xét chuyện tiêu tiền; mọi lỗi nói rõ chuyện gì xảy ra và phải làm gì; không dùng dark pattern.
12. **Kiểm chứng:** Playwright + axe (đã có) cho từng màn, chụp ảnh so sánh bằng Playwright (thay cho Chromatic), usability test 5 người mỗi vòng, đo hành vi theo ba lớp: số liệu tổng hợp từ server, sự kiện ẩn danh không có định danh, và phễu theo từng người chỉ khi người dùng đồng ý (đã chốt Q6).

---

## 1. D-UX-01. Người dùng, bối cảnh, chỉ số

### 1.1. Bối cảnh dùng

| Tình huống | Hệ quả thiết kế |
|---|---|
| Vừa trả tiền ở quầy, một tay cầm đồ | Nút Ghi nhanh trong vùng ngón cái; nhận "45k" hay "1tr2"; ghi bằng giọng nói |
| Chụp hóa đơn dưới đèn siêu thị | Khung chụp có hướng dẫn; ảnh mờ thì nói rõ và cho nhập tay, điền sẵn phần đã đọc được |
| Mạng 4G yếu trong thang máy, trên xe buýt | Lệnh ghi vào hàng đợi offline, hiện "Sẽ gửi khi có mạng" |
| Mở app trước khi quyết định mua gì đó | Tổng quan trả lời ngay "Hôm nay tiêu được bao nhiêu" ở trên cùng |
| Dùng trên máy của người khác hoặc máy chung | Chế độ ẩn số; đăng xuất xóa dữ liệu trên máy (Security §5.1) |
| Giám khảo vào Sandbox, có khoảng 3 phút | Sandbox mở thẳng vào Tổng quan có dữ liệu mẫu, kèm đường đi gợi ý qua 6 năng lực AI (PRD §2) |

### 1.2. Thiết bị và trình duyệt phải hỗ trợ

| Nhóm | Phiên bản | Ghi chú |
|---|---|---|
| Chrome, Edge, Samsung Internet trên Android | 2 bản mới nhất | Máy tham chiếu để đo: Android tầm trung khoảng 4 GB RAM 🟡 chọn một máy cụ thể của đội |
| Safari trên iOS và iPadOS | 17 trở lên | Từ iOS 26, trang nào được thêm vào Màn hình chính cũng mở như web app ✅ |
| Chrome, Edge, Safari, Firefox trên máy tính | 2 bản mới nhất | Firefox không có Web Speech và chưa hỗ trợ Related Origin Requests của passkey |
| Bề rộng màn hình | 320 px trở lên | Kiểm chính ở 360 px và 390 px (PRD §2: 0 màn bị tràn ngang) |

### 1.3. Chỉ số UX

| Chỉ số | Mục tiêu | Đo bằng |
|---|---|---|
| Thời gian tới giá trị đầu tiên: từ lúc đăng ký đến khi thấy con số Safe-to-Spend đầu tiên | ≤ 3 phút | Sự kiện (§12.3) |
| Ghi một giao dịch bằng chữ | ≤ 3 lần chạm, ≤ 10 giây | Usability test |
| Tỷ lệ hoàn thành 5 tác vụ chính trong usability test | ≥ 90% | Usability test |
| SUS | ≥ 75 | Bảng hỏi sau test |
| Giám khảo xem đủ 6 năng lực AI | ≤ 3 phút (PRD) | Chạy thử theo kịch bản |
| Tỷ lệ người dùng phải sửa kết quả AI | Theo dõi xu hướng | ai-design.md §12 |

---

## 2. Hiện trạng (kiểm ngày 29/11/2026)

### 2.1. Đã tốt, giữ nguyên

| Điểm | Bằng chứng |
|---|---|
| Token màu, chữ, khoảng cách có tên theo ý nghĩa (`--color-income`, `--color-expense`, `--color-planned`, `--color-simulated`…) | `src/design/tokens.css` ✅ |
| Font tự host, có bảng mã tiếng Việt, `font-display: swap` | `src/design/fonts/fonts.css` ✅ |
| Tách route bằng `React.lazy`, tải trước route khi rê chuột | `src/app/workspace-routes.ts` ✅ |
| Có link "Đến nội dung chính" (skip link) | `src/app/App.tsx` dòng 22 ✅ |
| Linh vật có bàn phím, thu gọn, tạm dừng chuyển động, ẩn khi có dialog; có test axe | `docs/frontend/mascot-interactions.md` ✅ |
| Đã có `@axe-core/playwright` và Playwright | `package.json` ✅ |
| Header bảo mật và `Cache-Control: immutable` cho `/assets/*` | `public/_headers` ✅ |

### 2.2. Khoảng trống

| Mã | Khoảng trống | Ở đâu | Ưu tiên |
|---|---|---|---|
| G-UX-01 | Tổng quan tải **19,73 MB** (ảnh 14,84 MB), 27 request; thư mục `public/` nặng 44 MB (video MP4 của linh vật 10,77 MB, ảnh PNG lớn) | Báo cáo 19/11 `PERF-HIGH-03` | P0 |
| G-UX-02 | Bundle JS chính 4,38 MB; riêng `api005.generated.json` là 2,38 MB (54% bundle) | `PERF-HIGH-02`, `src/contracts/` | P0 |
| G-UX-03 | Linh vật chạy thuật toán xử lý điểm ảnh 15 lần/giây trên luồng chính; TBT 283–402 ms | `PERF-MED-06`, `Mascot.tsx` | P1 |
| G-UX-04 | Gọi `getPresentationSnapshot` mỗi 3 giây (polling cả workspace) | `PERF-MED-05`, `src/app/context.tsx` | P1 |
| G-UX-05 | Chưa có PWA: không có manifest, không có service worker | `public/`, `index.html` | P1 |
| G-UX-06 | `mockServiceWorker.js` (MSW) nằm trong bản production | `public/`, báo cáo `SEC-LOW-16` | P1 |
| G-UX-07 | Nhãn điều hướng lẫn tiếng Anh ("Home", "Plan") | `src/app/App.tsx` dòng 16 | P2 |
| G-UX-08 | Trang `/design` (bảng mẫu giao diện) có trong bản production | `workspace-routes.ts` | P2 |
| G-UX-09 | Giao diện tối mới làm rải rác (`data-theme='dark'` ở vài file CSS) | `src/components/ai-cards.css` | P2 |
| G-UX-10 | Chưa có quy tắc `prefers-reduced-motion` nào trong CSS | `src/**/*.css` | P2 |
| G-UX-11 | CLS 0,10 ở trang đăng nhập (desktop) và Tổng quan (mobile), sát ngưỡng | Báo cáo §5.2 | P2 |
| G-UX-12 | Font có tải cả bảng mã Cyrillic, không cần cho tiếng Việt | `fonts.css` | P3 |

---

## 3. D-UX-02. Kiến trúc thông tin

### 3.1. Đối tượng người dùng thao tác

Tài khoản và ví · Giao dịch · Hàng chờ duyệt (từ OCR, CSV, chat) · Ngân sách · Mục tiêu · Kế hoạch (Plan & Aim) · Đề xuất của AI (`ActionProposal`) · Hội thoại · Nguồn dữ liệu và thiết bị · Cài đặt quyền riêng tư.

Mỗi đối tượng có ba dạng hiển thị thống nhất: danh sách, chi tiết, và bảng (sheet) hành động. Cùng một đối tượng thì trông giống nhau ở mọi màn.

### 3.2. Điều hướng

| Phương án | Ưu | Nhược |
|---|---|---|
| A. Giữ 5 mục hiện tại: Trợ lý AI · Home · Giao dịch · Plan · Dữ liệu | Không phải sửa | "Dữ liệu" là việc làm vài lần lúc thiết lập nhưng chiếm một tab; nút ghi nhanh không có chỗ cố định; nhãn lẫn tiếng Anh |
| **B. Tổng quan · Giao dịch · (+) Ghi nhanh · Kế hoạch · Trợ lý; "Dữ liệu và nguồn" vào trang Tôi** | Thao tác làm nhiều nhất nằm giữa vùng ngón cái; mỗi tab là một việc người dùng làm hằng ngày | Người đang quen chỗ "Dữ liệu" phải tìm lại; hàng chờ duyệt cần badge trên Tổng quan để không bị quên |
| C. 4 tab + menu "thêm" | Gọn | Thêm một lần chạm cho mọi thứ trong menu |

**Chốt: B** (đã chốt Q1).
- Máy tính: sidebar bên trái cùng các mục đó, cộng "Dữ liệu và nguồn" hiện thẳng.
- Trang **Tôi** (bấm ảnh đại diện): hồ sơ, Dữ liệu và nguồn, Thiết bị, Quyền riêng tư và AI (gom FR-AI-08, GOV-5 ở ai-design.md §10), Bảo mật (passkey, phiên, mã khôi phục), Giọng nói, Giao diện (sáng/tối, ẩn số), Trợ giúp.
- Hàng chờ duyệt có số đếm trên tab Tổng quan và một thẻ "Cần bạn xem" ở đầu Tổng quan khi có mục chờ.
- Độ sâu tối đa 3 cấp. Mọi màn có URL riêng để dán link và để nút Back hoạt động đúng.

### 3.3. Nhãn theo ngôn ngữ người dùng

| Hệ thống gọi | Giao diện ghi |
|---|---|
| Bút toán, `entry_group`, `posting_lines` | Giao dịch |
| Đảo bút toán (`forReversal`) | Hoàn tác giao dịch |
| `ActionProposal` | Đề xuất của Trợ lý |
| Review case | Cần bạn xem |
| Workspace | Không hiện (mỗi người một sổ) |
| Tầng 1 (`B − O`) | **Còn sau hóa đơn** |
| Tầng 2, Safe-to-Spend (`B − O − S − G`) | **Tiêu được** đến ngày nhận tiền; con số lớn trên Tổng quan là **Tiêu được hôm nay** (= Tầng 2 ÷ số ngày còn lại) |
| Tầng 3 (`Safe-to-Spend − E`) | **Tiền rảnh** (dòng phụ: "sau khi trừ ăn uống, đi lại") |

---

## 4. D-UX-03. Luồng chính

| Luồng | Các bước | Ghi chú |
|---|---|---|
| Đăng ký | Email → mật khẩu → ô "Tôi đủ 18 tuổi" → các mục đích xử lý dữ liệu (mặc định chưa tích) → OTP 6 số → vào app | `autocomplete="one-time-code"`; mã dán được; đếm ngược nút "Gửi lại" 60 giây (Security §4.4) |
| Lần đầu vào app | Chọn "Xem với dữ liệu mẫu" (Sandbox) hoặc "Bắt đầu với sổ của tôi" → danh sách 3 việc: thêm tài khoản và số dư, ghi giao dịch đầu tiên, nhập thu nhập dự kiến → Safe-to-Spend xuất hiện | Hướng dẫn hiện dần theo từng màn, không có chuỗi màn giới thiệu |
| Ghi nhanh | (+) → gõ "ăn phở 45k" / giữ micro để nói / chụp ảnh → bảng điền sẵn → Lưu | Bộ phân tích luật chạy trước, không đợi AI (ai-design.md §1) |
| Duyệt hàng chờ | Thẻ "Cần bạn xem" → vuốt hoặc bấm Đồng ý / Sửa / Bỏ | Làm được hàng loạt |
| Đề xuất của Trợ lý | Thẻ đề xuất có phần khác biệt (trước → sau) → Xác nhận → biên nhận có nút Hoàn tác | Mức rủi ro cao thì xác thực lại (Hành vi §4.3); thẻ bằng chứng mức 3 (ai-design.md §8) |
| Xuất dữ liệu | Tôi → Quyền riêng tư → Xuất → xác thực lại → job chạy nền → thông báo kèm link tải có hạn | Khóa 24 giờ sau khi đặt lại mật khẩu (Security §4.5) |
| Xóa tài khoản | Tôi → Quyền riêng tư → Xóa → nói rõ hậu quả → xác thực lại → 7 ngày chờ, khôi phục được | Dễ như lúc đăng ký (Hành vi §4.7) |

**Xin quyền đúng lúc cần:** micro khi bấm nút micro lần đầu, camera khi bấm chụp, thông báo sau lần đầu người dùng đặt ngân sách. Trước hộp thoại của hệ điều hành, hiện một câu giải thích vì sao cần.

---

## 5. D-UX-04. Trạng thái và tương tác

### 5.1. Tám trạng thái (Hành vi §11)

| Trạng thái | Hiển thị |
|---|---|
| Đang tải | Khung xương đúng hình dạng nội dung, không spinner toàn màn |
| Rỗng | Một câu nói vì sao rỗng + một nút làm việc tiếp theo ("Chưa có giao dịch tháng này · Ghi giao dịch đầu tiên") |
| Lỗi | Chuyện gì xảy ra + làm gì tiếp; giữ nguyên dữ liệu người dùng đã nhập |
| Thành công | Toast ngắn; nếu hoàn tác được thì có nút Hoàn tác |
| Thành công một phần | Nói rõ phần nào xong, phần nào chưa, cho làm lại phần chưa xong |
| Dữ liệu cũ (`stale`) | Dòng "Cập nhật lúc 10:32" cạnh con số; quá ngưỡng thì có nút làm mới |
| Offline | Thanh mỏng ở đầu màn "Đang offline · 2 thao tác chờ gửi" |
| Ẩn số | Mọi số tiền thành `•••` cho tới khi chạm để hiện |

### 5.2. Quy tắc tương tác

| Câu hỏi | Chốt |
|---|---|
| Lạc quan hay bi quan | Ghi tiền: chờ server xác nhận (version, idempotency), nhưng dòng mới hiện ngay với nhãn "Đang lưu". Lỗi thì dòng đó chuyển sang trạng thái lỗi kèm nút Thử lại. Thao tác không đụng tới tiền (đổi tên, sắp xếp) thì cập nhật lạc quan |
| Hoàn tác hay hỏi xác nhận | Hoàn tác được thì làm luôn rồi cho Hoàn tác (toast 10 giây, và 24 giờ trong lịch sử). Hỏi xác nhận chỉ cho việc không quay lại được: xóa tài khoản ngay, xóa passkey cuối cùng, cấp quyền `Auto-Envelope` |
| Phản hồi theo thời gian | Dưới 100 ms: phản hồi ngay tại chỗ. 100 ms – 1 giây: chỉ báo nhỏ trong nút. Trên 1 giây: khung xương hoặc tiến độ. Trên 10 giây: chuyển thành job nền, báo khi xong |
| Toast, inline hay banner | Inline cho lỗi của trường nhập; toast cho kết quả một hành động; banner cho trạng thái toàn app (offline, có bản mới, phiên sắp hết) |
| Danh sách dài | Cuộn vô hạn có ảo hóa khi trên 200 dòng; nhóm theo ngày; giữ vị trí cuộn khi quay lại |
| Modal, trang riêng hay bottom sheet | Bottom sheet cho thao tác ngắn trên điện thoại (ghi nhanh, chi tiết giao dịch); trang riêng cho việc dài (Plan & Aim, nhập CSV); dialog giữa màn chỉ dùng cho xác nhận |

### 5.3. Form

- Kiểm khi rời ô (`blur`) và khi bấm gửi, không kiểm từng phím.
- **Ô nhập tiền:** `inputmode="decimal"`, tự thêm dấu chấm phân cách hàng nghìn khi gõ, hiểu "45k", "1tr2", "1,2tr"; hiện giá trị đã hiểu ngay dưới ô ("= 1.200.000 ₫").
- Thuộc tính `autocomplete` đúng: `email`, `current-password`, `new-password`, `one-time-code`.
- Nút gửi không bao giờ bị vô hiệu hóa mà không có lý do. Thiếu trường nào thì bấm gửi sẽ nhảy tới trường đó.

---

## 6. D-UX-05. Hiển thị dữ liệu

### 6.1. Số, tiền, ngày

| Loại | Định dạng | Ví dụ |
|---|---|---|
| Tiền | Theo SRS NFR-33: dấu chấm phân cách hàng nghìn, ký hiệu `₫` sau một khoảng trắng không ngắt dòng; dùng thẳng `Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' })`, không tự viết | `45.000 ₫` |
| Tiền âm | Dấu trừ thật (`−`, U+2212), màu chi tiêu, **và** biểu tượng mũi tên ra | `−45.000 ₫` |
| Tiền gọn trong biểu đồ | `2,4 tr`, `350 k` | |
| Ngày | `29/11/2026`; trong 7 ngày gần thì "Hôm nay", "Hôm qua", "Thứ Hai" | |
| Phần trăm | `18%`, tăng giảm kèm mũi tên | `▲ 18%` |
| Chữ số | `font-variant-numeric: tabular-nums` cho mọi cột tiền | |

### 6.2. Biểu đồ

- Giữ ECharts 6, nhưng **chỉ import phần cần** (`echarts/core` + đường, cột, tròn, renderer SVG) và chỉ tải trên màn có biểu đồ. ECharts có đủ biểu đồ cho Plan & Aim; viết lại bằng thư viện khác tốn hơn lợi.
- Mỗi biểu đồ có một câu tóm tắt bằng chữ ở trên ("Chi tiêu tháng này thấp hơn tháng trước 12%") và có bảng số liệu thay thế cho trình đọc màn hình.
- Không truyền nghĩa chỉ bằng màu: thu và chi khác cả màu lẫn biểu tượng; đường kế hoạch và đường thực tế khác cả màu lẫn kiểu nét.
- Giá thị trường: hiện "Cập nhật lúc…" và nguồn; **không bao giờ hiện số giả** (Security §9.7). Nếu có bảng giá cổ phiếu thì theo quy ước Việt Nam: tím cho giá trần, xanh lam cho giá sàn, vàng cho giá tham chiếu. Đây là ngoại lệ duy nhất của quy tắc "không dùng màu tím" trong bảng màu hiện tại.

### 6.3. Ngoài màn hình

- Thông báo đẩy và email **mặc định không ghi số tiền** ("Bạn có 1 giao dịch mới cần xem"). Bật hiện số tiền trong cài đặt.
- Email dùng mẫu chữ thuần + HTML đơn giản, không ảnh theo dõi.

---

## 7. D-UX-06. Design system

### 7.1. Token

| Phương án | Ưu | Nhược |
|---|---|---|
| **A. Giữ CSS tự viết với custom properties, tách thành 2 lớp** | Không thêm công cụ; khớp code đang có; dễ làm giao diện tối bằng cách đổi lớp semantic | Tự viết tiện ích bố cục |
| B. Chuyển sang Tailwind | Nhanh khi viết mới, hệ sinh thái lớn | Phải viết lại khoảng 12 file CSS và mọi `className`; không có lợi ích nào FinWeave đang thiếu |
| C. Style Dictionary sinh token cho nhiều nền tảng | Một nguồn cho web và native | App Android chỉ là vỏ Capacitor dùng chung CSS, nên chưa cần |

**Chốt: A.**
- Lớp primitive (`--green-700`, `--slate-500`…) không dùng trực tiếp trong component.
- Lớp semantic (`--color-income`, `--color-surface`…) trỏ tới primitive. Giao diện tối chỉ khai báo lại lớp semantic.
- Giao diện tối theo `prefers-color-scheme`, có nút đổi trong trang Tôi (sửa G-UX-09).
- Tương phản kiểm bằng script trong CI cho mọi cặp chữ/nền ở cả hai giao diện.

### 7.2. Font và biểu tượng

- Giữ Inter (chữ thân) và Plus Jakarta Sans (tiêu đề), đều có dấu tiếng Việt. Bỏ file Cyrillic (G-UX-12). Tải trước font tiêu đề.
- Giữ Lucide.

### 7.3. D-UX-07. Primitive tương tác

| Phương án | Ưu | Nhược |
|---|---|---|
| A. Giữ Radix (đang dùng `@radix-ui/react-dialog`) | Không phải sửa | Phần primitive cập nhật chậm; nhóm tác giả gốc đã chuyển sang Base UI |
| **B. Base UI** | Miễn phí (MIT), cùng nhóm tác giả Radix và Floating UI, bản ổn định 1.x; từ 07/2026 là lớp mặc định của shadcn/ui ✅ | Phải đổi Dialog (chỉ có một component đang dùng Radix) |
| C. React Aria | Khả năng tiếp cận và đa ngôn ngữ chặt nhất | API dài dòng hơn; nặng hơn cho nhu cầu của FinWeave |

**Chốt: B** (đã chốt Q2), cho dialog, bottom sheet, menu, select, tabs, tooltip, toast, popover. Component tự viết (ô nhập tiền, thẻ giao dịch, thẻ bằng chứng) dựng trên các primitive này.

### 7.4. Bảng mẫu giao diện

Giữ trang `/design` (đang có) làm bảng mẫu sống thay cho Storybook (miễn phí, không thêm công cụ), nhưng **chỉ có trong bản dev và staging** (sửa G-UX-08). Mỗi component có mục "nên / không nên" và các trạng thái.

### 7.5. Linh vật Thần tài

Giữ, vì đó là nét riêng của sản phẩm. Sửa hiệu năng (G-UX-03):
- Xuất lại thành WebM có kênh trong suốt (VP9) cho Chrome và Android, HEVC có kênh trong suốt hoặc WebP động cho Safari 🟡 kiểm hỗ trợ trên iOS. Mỗi tệp ≤ 150 KB.
- Bỏ vòng xử lý điểm ảnh trên canvas.
- Chỉ tải khi màn có linh vật đang hiện. Dừng khi tab bị ẩn. Ảnh tĩnh khi người dùng bật Giảm chuyển động.
- Mặc định thu gọn thành tab hẹp sát mép phải (vùng bấm 44 px, phần nhìn thấy 26 px) để không che số liệu; chỉ mở to khi người dùng bấm, và app nhớ lựa chọn đó (25/12/2026).

---

## 8. D-UX-08. Nội dung và ngôn từ

- **Giọng văn:** xưng "mình – bạn"; câu ngắn; nói về tiền một cách trung tính, không phán xét ("Tháng này chi ăn uống cao hơn mọi khi", không nói "Bạn tiêu hoang"); không dùng từ chuyên môn kế toán.
- **Thông báo lỗi** theo mẫu: chuyện gì xảy ra → vì sao (nếu người dùng cần biết) → làm gì tiếp. Ví dụ: "Chưa lưu được vì mất mạng. Mình sẽ tự gửi lại khi có mạng."
- **Nội dung pháp lý ngay trong luồng:** ô 18+; các mục đích xử lý dữ liệu tách riêng, mặc định chưa tích; dòng "Trợ lý AI có thể sai" và nhãn "AI" (CON-L13); "Đây không phải lời khuyên đầu tư" ở màn có nội dung đầu tư.
- **Không dark pattern:** không tích sẵn đồng ý; nút từ chối nhìn rõ như nút đồng ý; không ép đăng ký mới cho xem; xóa tài khoản dễ như đăng ký; không có câu kiểu "Không, tôi không muốn tiết kiệm".
- **Đa ngôn ngữ:** hiện chỉ có tiếng Việt. Chuỗi hiển thị gom vào một file thông điệp (`messages.vi.ts`), không viết cứng trong component. Định dạng số và ngày dùng `Intl`. Chưa cần thư viện i18n.
- **Trợ giúp:** mỗi khái niệm khó (Safe-to-Spend, quỹ khẩn cấp, phong bì AI) có nút "?" mở giải thích ngắn lấy từ kho kiến thức (ai-design.md §7).

---

## 9. Kiến trúc frontend

### 9.1. D-UX-09. Tổ chức code và dữ liệu

| Việc | Chốt |
|---|---|
| Cách render | App là SPA chạy ở trình duyệt (dữ liệu riêng tư, không cần SEO). Landing là trang tĩnh riêng (§9.2) |
| Trạng thái từ server | TanStack Query; khóa theo `operationId` + input; làm mới khi nhận sự kiện SSE `workspace.changed` (api-design.md §6) và khi quay lại tab. **Bỏ polling 3 giây** (G-UX-04) |
| Trạng thái form | react-hook-form + zod cho quy tắc trải nghiệm (định dạng, bắt buộc). Server vẫn là nơi quyết định |
| Kiểm hợp đồng ở client | Chỉ các validator ajv đã biên dịch sẵn cho operation cần dùng (api-design.md D-API-02). **Bỏ `api005.generated.json` khỏi bundle** (G-UX-02) |
| Cấu trúc thư mục | Theo tính năng (`features/transactions`, `features/assistant`…) như hiện tại; component dùng chung ở `packages/ui` (code-structure.md) |
| Lỗi | Error boundary cho từng route; lỗi một thẻ không làm sập cả màn |
| Có bản mới | Server trả `X-FW-Contract-Revision` khác thì hiện banner "Có bản mới · Tải lại" (api-design.md D-API-06) |
| Mock | MSW chỉ có ở dev và test, không có trong `dist` (G-UX-06) |
| Dữ liệu ở trình duyệt | Theo Security §9.3: không token, không key; cache offline ở IndexedDB, xóa khi đăng xuất |
| Ẩn khi rời app | Sự kiện `visibilitychange`: nếu bật "Ẩn số khi rời app" thì làm mờ số tiền khi app xuống nền |

### 9.2. D-UX-10. Landing tách khỏi app (yêu cầu của thư mục B)

| Phương án | Ưu | Nhược |
|---|---|---|
| A. Landing là một route trong SPA | Đơn giản | Người lạ tải cả mã của app; trái với yêu cầu "tách biệt hoàn toàn" |
| **B. Cùng origin `finweave.pages.dev`, bản build tĩnh riêng, không dùng chung JS với app** | Landing nhẹ và nhanh; nút "Cài lên màn hình chính" chạy được vì cùng origin với PWA; không có mã workspace hay lệnh gọi API cần đăng nhập | Phải cấu hình rewrite trên Pages: `/` là landing, các route của app là `app.html` 🟡 kiểm `_redirects` |
| C. Một dự án Pages riêng (ví dụ `finweave-landing.pages.dev`) | Tách hẳn | Khác origin: không cài PWA từ landing được; hai tên miền gần giống nhau dễ bị nhầm với trang giả (Security §6 dòng 30) |

**Chốt: B** (đã chốt Q5). **Vì cùng origin với app**, landing phải giữ cùng mức an toàn như app: không có script, iframe hay pixel của bên thứ ba; cùng CSP chặt (Security §9.1); code landing được review như code app. Lý do: một lỗ XSS trên landing cùng origin sẽ gọi được API bằng phiên của người dùng. Liên kết duy nhất từ landing sang app: Đăng ký, Đăng nhập, Dùng thử Sandbox, Cài lên màn hình chính. Người đã đăng nhập vào `/` thì chuyển thẳng tới Tổng quan. Nội dung, các phần và hiệu ứng của landing (mô phỏng landing của MoMo) làm ở bước hoàn thiện thư mục B. Thư viện hiệu ứng: GSAP (đang có, miễn phí kể cả các plugin 🟡 kiểm giấy phép hiện hành) cộng CSS scroll-driven animation khi trình duyệt hỗ trợ 🟡.

### 9.3. D-UX-11. PWA

| Phần | Chốt | Vì sao |
|---|---|---|
| Manifest | Tên, biểu tượng (có bản maskable), `display: standalone`, màu chủ đạo theo token | Điều kiện để cài |
| Service worker | **Tự viết** (khoảng 150 dòng): precache vỏ ứng dụng theo manifest build của Vite; `/v2/*` luôn đi mạng, không cache; có trang offline | Nhu cầu đơn giản. `vite-plugin-pwa` đang chuyển sang bộ gói mới và Workbox của Google sắp ngừng phát triển 🟡, nên không phụ thuộc vào giai đoạn chuyển đổi đó |
| Hàng đợi offline | Lưu ý định nghiệp vụ trong IndexedDB (api-design.md D-API-06); đẩy lên khi có sự kiện `online` hoặc khi mở app | iOS không có Background Sync ✅ |
| Cài đặt | Android, máy tính: nút "Cài FinWeave" dùng `beforeinstallprompt`. iOS: bảng hướng dẫn Chia sẻ → Thêm vào Màn hình chính | iOS không có lời nhắc cài tự động |
| Thông báo đẩy | Làm sau. Trên iOS chỉ chạy khi đã cài lên Màn hình chính ✅ | Cần khóa VAPID và module notification |
| Cập nhật | Có service worker mới thì hiện banner "Có bản mới · Tải lại", không tự tải lại giữa chừng | Tránh mất dữ liệu đang nhập |

Android (APK, collector đọc thông báo ngân hàng) đã bỏ khỏi phạm vi từ SRS v4. Người dùng Android dùng PWA. Code Capacitor còn trong repo nhưng không phát hành.

---

## 10. D-UX-12. Hiệu năng cảm nhận

| Ngân sách | Mục tiêu | Hiện tại |
|---|---|---|
| JS khởi động của app (gzip) | ≤ 200 KB | Khoảng 732 KB sau nén (báo cáo §5.2) |
| Mỗi chunk của route (gzip) | ≤ 150 KB | — |
| Ảnh trên một màn | ≤ 300 KB | 14,84 MB ở Tổng quan |
| Landing: tổng tải lần đầu | ≤ 500 KB | Chưa có |
| LCP (p75, Android tầm trung, 4G) | ≤ 2,5 giây | 0,95–1,05 giây trên máy bàn không giới hạn CPU, chưa đo trên điện thoại thật |
| INP | ≤ 200 ms | Chưa đo; TBT 283–402 ms ở Tổng quan và Kế hoạch |
| CLS | ≤ 0,1 | 0,10 ở một số màn (G-UX-11) |

Cách đạt:
- Ảnh: AVIF hoặc WebP đúng kích thước hiển thị, có `srcset`, `loading="lazy"` cho ảnh dưới màn đầu, khai báo kích thước để không xô bố cục.
- Linh vật và video: §7.5.
- Tách `echarts` và `gsap` thành chunk riêng, chỉ tải ở màn cần.
- Ảo hóa danh sách giao dịch dài.
- **Đo trên người dùng thật** bằng thư viện `web-vitals` (miễn phí, rất nhẹ), gửi về endpoint của chính FinWeave ở dạng ẩn danh (lớp 2 của §12.3). Không dùng dịch vụ đo bên thứ ba.
- CI chặn khi bundle vượt ngân sách.

---

## 11. D-UX-13. Khả năng tiếp cận

| Yêu cầu | Chốt |
|---|---|
| Mục tiêu | WCAG 2.2 mức AA |
| Tương phản | Chữ thường 4,5:1; chữ lớn và thành phần giao diện 3:1; kiểm bằng script cho cả hai giao diện |
| Vùng chạm | Tối thiểu 24 × 24 px (WCAG 2.2, tiêu chí 2.5.8); nút chính và tab 44 × 44 px |
| Bàn phím | Thứ tự focus theo thứ tự đọc; viền focus luôn nhìn thấy (`--color-focus`); dialog giữ focus bên trong và trả focus khi đóng |
| Trình đọc màn hình | HTML có ngữ nghĩa trước, ARIA sau. Câu trả lời AI đang chạy: vùng `aria-live="polite"` chỉ đọc khi xong một câu, không đọc từng mẩu chữ. Số tiền có nhãn đọc rõ ("âm bốn mươi lăm nghìn đồng") |
| Phóng to và hẹp | Phóng 200% không mất nội dung; ở 320 px không cuộn ngang |
| Phiên sắp hết | Ở phút thứ 28 của 30 phút không hoạt động, hiện hộp "Phiên sắp hết · Tiếp tục" (WCAG 2.2.1) |
| Chuyển động | Tôn trọng `prefers-reduced-motion`: người bật cài đặt này trong hệ điều hành thì thấy chuyển cảnh mờ dần thay cho trượt và phóng, linh vật đứng yên. Người khác vẫn thấy đủ hiệu ứng. Chuyển động tự chạy quá 5 giây phải có nút dừng (WCAG 2.2.2, mức A); linh vật đã có (đã chốt Q4) |
| Giọng nói | Mọi thao tác bằng giọng nói đều làm được bằng tay; có chữ chép lại cho mọi câu đọc to |
| Kiểm | axe trong Playwright cho mọi màn ở mọi trạng thái (đã có công cụ); thử tay bằng VoiceOver (iOS) và TalkBack (Android) mỗi bản phát hành lớn |

---

## 12. D-UX-14. Kiểm chứng và cải tiến

### 12.1. Trước khi code

- Wireframe độ chi tiết thấp cho luồng mới, dùng nội dung thật (tên người bán tiếng Việt dài nhất, số tiền 9 chữ số).
- Rà theo 10 nguyên tắc của Nielsen cho mỗi luồng lớn.

### 12.2. Sau khi code

| Loại | Công cụ | Khi nào |
|---|---|---|
| E2E và khả năng tiếp cận | Playwright + axe (đã có) | Mỗi PR |
| So sánh ảnh chụp giao diện | Ảnh chụp của Playwright ở 360 px, 390 px, 1440 px, giao diện sáng và tối | Mỗi PR đụng tới giao diện |
| Ngân sách hiệu năng | Script đo kích thước bundle; Lighthouse CI trên bản preview | Mỗi PR |
| Usability test | 5 người mỗi vòng (sinh viên, người mới đi làm), 5 tác vụ chính, có người dẫn | Trước mỗi mốc lớn |
| Kiểm khi bàn giao thiết kế | Đối chiếu bản build với thiết kế trên 3 cỡ màn | Mỗi tính năng mới |

### 12.3. Analytics sản phẩm

| Phương án | Ưu | Nhược |
|---|---|---|
| A. Không đo gì | Riêng tư tuyệt đối | Không biết người dùng kẹt ở đâu |
| B. Bảng sự kiện theo từng người, chỉ chạy khi người dùng đồng ý mục đích "cải thiện sản phẩm" | Không thêm bên xử lý dữ liệu | Nhiều người sẽ không đồng ý, nên số liệu thiếu và lệch về phía người dễ tính |
| C. Dịch vụ ngoài (PostHog, Mixpanel…) | Có sẵn phễu, dashboard | Thêm một bên xử lý dữ liệu và một đường dữ liệu ra nước ngoài; dễ lỡ gửi nội dung màn hình |
| **D. Ba lớp: (1) số liệu tổng hợp tính từ dữ liệu nghiệp vụ server đã có; (2) sự kiện ẩn danh từ trình duyệt, không có định danh; (3) phễu theo từng người chỉ khi đồng ý** | Đủ số liệu cho câu hỏi chính mà không thu thêm dữ liệu cá nhân; người đồng ý thì có thêm phễu chi tiết | Lớp 2 không nối được hành trình của một người; phải giữ kỷ luật để lớp 2 thật sự ẩn danh |

**Chốt: D** (đã chốt Q6).
- **Lớp 1, không thu thêm gì:** đếm từ bảng nghiệp vụ, ví dụ số người đăng ký mỗi ngày, thời gian từ lúc đăng ký tới giao dịch đầu tiên, tỷ lệ chấp nhận `ActionProposal`. Chỉ xuất số tổng hợp, nhóm nhỏ hơn 10 người thì không hiện.
- **Lớp 2, ẩn danh:** trình duyệt gửi sự kiện không có ID người dùng, ID phiên, cookie hay địa chỉ IP được lưu; chỉ có tên sự kiện, màn hình, loại thiết bị, ngày. Ví dụ: `quick_add_used` (kênh: chữ, giọng, ảnh), `pwa_installed`, `voice_interrupted`, chỉ số `web-vitals`. Dữ liệu không nhận diện được người thì không phải dữ liệu cá nhân, nên không cần xin đồng ý 🟡 kiểm lại với NĐ 356/2025 trước khi bật.
- **Lớp 3, cần đồng ý:** phễu theo từng người (`signup_completed` → `first_transaction_added` → `safe_to_spend_first_seen`…), giữ 12 tháng, xóa theo người dùng.
- Không sự kiện nào chứa số tiền, tên người bán hay nội dung chat. **Không ghi lại phiên (session replay), không heatmap, không A/B test** ở giai đoạn này.

---

## 13. Portal Admin

Giữ đặc tả ở `docs/design/admin-ui-specification.md`. Bổ sung ba nguyên tắc:
- Mật độ thông tin cao: bảng có sắp xếp, lọc, cột dính, thao tác hàng loạt.
- **Không có màn nào hiện nội dung tài chính của người dùng**, trừ khi người dùng đã cấp quyền hỗ trợ (Security §7.2). Khi đó có dải màu cảnh báo "Đang xem với quyền hỗ trợ · còn 23 giờ".
- Thao tác phá hủy có bước "người thứ hai duyệt" ngay trong giao diện.

---

## 14. Lộ trình theo ưu tiên

| Ưu tiên | Việc |
|---|---|
| **P0** | G-UX-01 nén ảnh và video; G-UX-02 bỏ file hợp đồng khỏi bundle, tách chunk |
| **P1** | G-UX-03 linh vật nhẹ; G-UX-04 bỏ polling; G-UX-05 PWA (manifest, service worker, hàng đợi offline, cài đặt); G-UX-06 gỡ MSW khỏi production; điều hướng mới + trang Tôi; ô nhập tiền; 8 trạng thái cho 5 màn chính; cảnh báo phiên sắp hết |
| **P2** | G-UX-07 nhãn tiếng Việt; G-UX-08 ẩn `/design`; G-UX-09 giao diện tối; G-UX-10 giảm chuyển động; G-UX-11 CLS; Base UI; Landing tách riêng; đo `web-vitals` |
| **P3** | G-UX-12 font; thông báo đẩy; file thông điệp cho đa ngôn ngữ |

---

## 15. Quyết định cuối (29/11/2026)

Đội giao cho Claude cân nhắc thêm đánh đổi rồi quyết. Kết quả:

| # | Quyết định | Đánh đổi đã cân nhắc thêm |
|---|---|---|
| Q1 | **Giữ đề xuất:** Tổng quan · Giao dịch · (+) Ghi nhanh · Kế hoạch · Trợ lý; "Dữ liệu và nguồn" vào trang Tôi; máy tính vẫn có mục này ở sidebar | Rủi ro là hàng chờ duyệt (vốn ở trong "Dữ liệu") bị quên. Xử lý bằng badge trên tab Tổng quan và thẻ "Cần bạn xem" ở đầu Tổng quan. Trợ lý chuyển từ vị trí đầu sang cuối, nhưng vẫn là một tab, nên giám khảo vẫn thấy ngay |
| Q2 | **Giữ đề xuất:** Base UI | Base UI trẻ hơn Radix. Nhưng FinWeave chỉ có một component dùng Radix, nên chi phí chuyển gần như bằng 0, còn các primitive sắp phải thêm (menu, select, toast, tooltip) thì làm thẳng trên thư viện đang được phát triển tích cực. Chưa có bottom sheet sẵn: dựng trên Dialog |
| Q3 | **Sửa đề xuất:** **Còn sau hóa đơn · Tiêu được hôm nay · Tiền rảnh** | Khi đối chiếu lại công thức ở Hành vi §5.1: "Tiền chắc chắn có" dễ bị hiểu là khoản thu chắc chắn sẽ về, trong khi Tầng 1 thật ra là "số dư trừ hóa đơn phải trả", nên đổi thành **Còn sau hóa đơn**. "Tiêu được mỗi ngày" là số trung bình. **Tiêu được hôm nay** trả lời đúng câu người dùng hỏi khi mở app, và sẽ tự tăng hoặc giảm theo những gì đã chi. "Safe-to-Spend" chỉ còn là tên tính năng trong tài liệu và phần giới thiệu |
| Q4 | **Giữ đề xuất:** tôn trọng "Giảm chuyển động", bằng **hiệu ứng thay thế** (mờ dần, đổi màu) chứ không tắt hết | Chi phí là phải thiết kế thêm một phiên bản nhẹ cho mỗi hiệu ứng lớn. Đổi lại là không làm chóng mặt người nhạy cảm với chuyển động, và đạt WCAG 2.2.2 (mức A) |
| Q5 | **Giữ đề xuất, thêm một điều kiện:** cùng origin, bản build riêng, **không script của bên thứ ba** | Cùng origin là bắt buộc để cài PWA từ landing và giữ một tên miền dễ nhận ra. Cái giá là landing có cùng quyền với app trong trình duyệt, nên trang marketing không được gắn mã theo dõi, video hay widget của bên ngoài như các landing thường làm |
| Q6 | **Sửa đề xuất:** đo theo ba lớp (§12.3, phương án D) | Nếu chỉ đo khi người dùng đồng ý thì nhiều người sẽ từ chối, và số liệu lệch về phía người dễ tính. Lớp tổng hợp từ server và lớp sự kiện ẩn danh trả lời được phần lớn câu hỏi mà không thu thêm dữ liệu cá nhân. Phễu theo từng người vẫn chỉ chạy khi có đồng ý |

---

## Ghi chú v1.2 (29/11/2026): điều chỉnh sau khi hoàn thiện thư mục B

Những dòng dưới đây thay cho nội dung tương ứng ở trên. Nguồn: thư mục B, file `fr-rationale.md` (đã có 3 vai đọc lại), `reliability-release-compliance.md`, `architecture-overview.md`.

- **Landing** (§9.2):
  - Viết bằng HTML/TypeScript thuần, không React. Không cuộn mượt kiểu Lenis.
  - 12 hiệu ứng có thông số cụ thể ở FR-LAND-03. Dùng bản nhẹ khi máy yếu (`deviceMemory ≤ 3`), khi bật Save-Data, hoặc mạng 2G/3G.
  - Có thêm phần Câu hỏi thường gặp.
  - Mở từ trình duyệt trong app Zalo hoặc Messenger thì hướng dẫn mở bằng Chrome hoặc Safari.
- **Từ ngữ giao diện:** không để chữ kỹ thuật (Sandbox, OTP, passkey, SQL, Privacy Mask…) lọt ra giao diện. Danh sách từ cấm và từ thay thế nằm trong từ điển thuật ngữ, CI quét chuỗi giao diện.
- **Màn mở đầu Trợ lý:** lời chào một dòng; Recap và cảnh báo thu gọn thành "3 điều cần biết"; ô nhập được focus ngay, gõ được trong ≤ 1 giây.
- **Dễ đọc:** dùng được khi phóng chữ 200%; nút micro ≥ 56 px; có cỡ chữ Trợ lý "Lớn".
- **Bảng màu trong app (18/12/2026, chủ dự án chọn phương án C "xanh ngọc"):** thay quy tắc "đỏ để nhấn" ngày 01/12.
  - Màu hành động (nút chính, mục đang chọn, liên kết, ô đang nhập): xanh ngọc `--color-primary` #0f766e (bản tối #2dd4bf, chữ trên nút màu đậm). Chữ nhấn trên nền nhạt dùng `--color-primary-ink`.
  - Đỏ thương hiệu `--color-brand` chỉ còn ở logo và chữ "FinWeave". Đỏ `--color-expense` vẫn là số giảm, lỗ; nút xóa giữ viền đỏ.
  - Nền trắng và xám trung tính, không dùng nền kem hay hồng. Mỗi màn chỉ một nút đặc màu chính; nút phụ là viền xám.
  - Landing giữ phong cách riêng (đỏ, vàng), không theo bảng màu này.

---

## Phụ lục A. Các tầng trong bản brainstorm gốc: đã chốt ở đâu

| Tầng gốc | Chốt ở |
|---|---|
| 0. Người dùng, mục tiêu, chỉ số, thiết bị | §1 |
| 1. Kiến trúc thông tin, OOUX, điều hướng, nhãn | §3. Card sorting và tree testing: làm gọn trong usability test vòng đầu |
| 2. Luồng, onboarding, UX bảo mật, luồng tiền | §4; chi tiết bảo mật ở Security §4–§5 |
| 3. Wireframe, mobile-first, nội dung thật, modal hay sheet | §5.2, §12.1 |
| 4. Trạng thái, form, lạc quan hay bi quan, hoàn tác, chuyển động | §5, §11 |
| 5. Hiển thị dữ liệu, biểu đồ, màu bảng giá, kênh ngoài màn hình | §6 |
| 6. Design system, token, font, thư viện component, giao diện tối | §7 |
| 7. Nội dung, pháp lý, dark pattern, đa ngôn ngữ | §8 |
| 8. Khả năng tiếp cận | §11 |
| 9. Kiến trúc frontend, PWA, tự khóa app | §9 |
| 10. Hiệu năng | §10 |
| 11. Kiểm chứng, analytics | §12 |
| Interface structure diagram, window navigation diagram, storyboard | Sơ đồ điều hướng có thể sinh từ `surface-catalogue.ts` khi cần cho báo cáo môn học |
| Micro-frontends, Figma Code Connect, quản trị design system nhiều đội | Không cần: một đội, một sản phẩm |
| Ví dụ quét hóa đơn OCR | §4 (Ghi nhanh), §5.1, ai-design.md §1 |

## Nguồn

- Nội bộ: tài liệu và code liệt kê ở đầu file, đọc ngày 29/11/2026; báo cáo `docs/reviews/security-performance-review-report.md` v2.1.
- [WebKit: News from WWDC25 (web app trên Màn hình chính)](https://webkit.org/?p=16993) · [firt.dev: iOS PWA Compatibility](https://firt.dev/notes/pwa-ios/)
- [Base UI](https://base-ui.com) · [So sánh Base UI và React Aria (Untitled UI, 2026)](https://www.untitledui.com/blog/base-ui-vs-react-aria)
- [vite-plugin-pwa](https://github.com/vite-pwa/vite-plugin-pwa)
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/) · [web.dev: Core Web Vitals](https://web.dev/articles/vitals) · [web-vitals](https://github.com/GoogleChrome/web-vitals)

## Phụ lục B. Bản brainstorm gốc (giữ nguyên để đối chiếu)

<details>
<summary>Mở để xem bản gốc trước ngày 29/11/2026</summary>

## **Phần 1 — Hạng mục 5: Thiết kế giao diện người dùng (UI/UX)**

Hạng mục 5 trả lời bốn câu hỏi: người dùng thấy gì, làm gì, đi qua những đâu, và họ cảm thấy thế nào khi dùng.

Hạng mục này gồm ba lớp, cần tách bạch:

* **UX:** cấu trúc, luồng đi, nội dung.  
* **UI:** hình thức — bố cục, màu, chữ, các thành phần giao diện.  
* **Kiến trúc frontend:** cách hiện thực bằng code. Hạng mục 1 đã chọn framework, còn việc tổ chức code bên trong framework thuộc về đây.

Đây là phần **rẻ nhất để sửa sớm và đắt nhất để sửa muộn**. Sửa một wireframe mất vài phút. Sửa một luồng đã code xong, đã có người dùng quen tay, thì tốn cả sprint và còn phải đào tạo lại người dùng.

#### **Tầng 0 — Hiểu người dùng và mục tiêu**

* **Người dùng là ai:**  
  * Persona, phân khúc người dùng.  
  * Jobs To Be Done: người dùng "thuê" sản phẩm để làm việc gì.  
* **Bối cảnh sử dụng:** ví dụ chụp hóa đơn ngay tại quầy, cầm máy một tay, đang vội, mạng yếu, máy Android đời cũ.  
* **Phương pháp nghiên cứu:** phỏng vấn, khảo sát, quan sát người dùng, phân tích app đối thủ, đọc dữ liệu analytics nếu đã có.  
* **Chỉ số UX:**  
  * Tỷ lệ hoàn thành tác vụ, thời gian hoàn thành, tỷ lệ lỗi.  
  * Thang SUS; khung HEART của Google (Happiness, Engagement, Adoption, Retention, Task success).  
  * Thời gian tới giá trị đầu tiên (time to first value): người mới mất bao lâu để thấy app có ích.  
* **Ràng buộc:** thương hiệu; pháp lý (tuyên bố miễn trừ khi tư vấn đầu tư, consent); nền tảng (web, PWA hay app native); danh sách thiết bị và trình duyệt phải hỗ trợ.

#### **Tầng 1 — Kiến trúc thông tin (Information Architecture)**

* **Xác định đối tượng trước, vẽ màn hình sau (OOUX):** người dùng thao tác trên những "vật" nào — Tài khoản, Giao dịch, Ngân sách, Hóa đơn. Mỗi đối tượng có danh sách, chi tiết và các hành động.  
* **Phân nhóm nội dung:**  
  * Card sorting (mở hoặc đóng) để xem người dùng tự nhóm nội dung ra sao.  
  * Tree testing để kiểm tra người dùng có tìm đúng chỗ trong cấu trúc menu không.  
* **Sitemap:** danh sách màn hình và cách chúng lồng nhau.  
* **Thuật ngữ giáo trình:** interface structure diagram, window navigation diagram.  
* **Mô hình điều hướng:**  
  * Mobile: tab bar ở đáy màn hình.  
  * Desktop: sidebar.  
  * Kiểu hub-and-spoke: một màn hình trung tâm tỏa ra các màn hình con.  
  * Độ sâu tối đa của menu, breadcrumb, deep link.  
* **Nhãn theo ngôn ngữ người dùng, không theo ngôn ngữ hệ thống:** người dùng không biết "bút toán". Họ biết "chi tiêu", "thu nhập", "chuyển khoản". Glossary nghiệp vụ (hạng mục 2\) khác với từ ngữ hiển thị trên giao diện.  
* **Tìm kiếm và lọc:** có tìm kiếm toàn cục không; lọc theo nhiều tiêu chí (facet).  
* **Hai kiến trúc thông tin riêng:**  
  * App người dùng: thoáng, ít chức năng trên mỗi màn hình.  
  * Portal admin: dày đặc thông tin, nhiều bảng, nhiều thao tác hàng loạt.

#### **Tầng 2 — Luồng người dùng**

* **Journey map:** hành trình trước, trong và sau khi dùng; cảm xúc ở từng chặng; các điểm gây khó chịu.  
* **User flow cho từng tác vụ chính:**  
  * Số bước, điểm rẽ nhánh, điểm người dùng có thể bỏ ngang.  
  * Mỗi luồng có ba nhánh: suôn sẻ, gặp lỗi, không có dữ liệu.  
* **Wireflow:** wireframe ghép với mũi tên luồng đi.  
* **Onboarding:**  
  * Lần mở app đầu tiên: dùng dữ liệu mẫu hay bắt đầu trống.  
  * Hướng dẫn dần dần (progressive onboarding) thay vì một tràng màn hình giới thiệu.  
  * Ngoại lệ (chủ dự án chốt 24/12/2026, FR-AUTH-16): sổ chưa có tài khoản tiền thì có hướng dẫn bắt buộc hai bước ngắn; phần giới thiệu chức năng phía sau bỏ qua được.  
* **UX của bảo mật:** đăng ký, đăng nhập, MFA, quên mật khẩu, xác thực lại trước thao tác nhạy cảm.  
* **Luồng liên quan đến tiền:** xem lại → xác nhận → biên nhận; nói rõ cái gì hoàn tác được, cái gì không.  
* **Bỏ ngang giữa chừng:** lưu nháp và cho phép tiếp tục sau.

#### **Tầng 3 — Bố cục và wireframe**

* **Mức độ chi tiết:**  
  * Phác tay hoặc paper prototype.  
  * Wireframe đơn giản (low-fi) → chi tiết vừa (mid-fi).  
  * Thuật ngữ giáo trình: storyboard, windows layout diagram.  
* **Thứ bậc thông tin:** trên mỗi màn hình, thứ gì quan trọng nhất phải nổi bật nhất.  
* **Mẫu bố cục:**  
  * Dashboard.  
  * Danh sách → chi tiết (list-detail, master-detail).  
  * Form, wizard nhiều bước.  
  * Modal, trang riêng hay bottom sheet — dùng loại nào cho việc nào.  
* **Lưới và breakpoint:**  
  * Thiết kế mobile trước (mobile-first).  
  * Responsive (co giãn) hay adaptive (bố cục riêng cho từng cỡ màn hình).  
  * Safe area (tránh tai thỏ, thanh điều hướng của máy).  
  * Vùng ngón cái chạm tới dễ dàng (thumb zone).  
* **Thiết kế bằng nội dung thật, không dùng lorem ipsum:**  
  * Số tiền dài nhất có thể, ví dụ "1.234.567.890 ₫".  
  * Tên cửa hàng dài.  
  * Chữ tiếng Việt có dấu chồng chiếm thêm chiều cao dòng.

#### **Tầng 4 — Trạng thái và tương tác chi tiết**

* **Mỗi màn hình có đủ các trạng thái:**  
  * Đang tải: skeleton hay spinner.  
  * Rỗng: lần đầu dùng khác với lọc ra không có kết quả.  
  * Lỗi: lỗi toàn trang hay lỗi cục bộ một phần.  
  * Thành công một phần.  
  * Mất mạng (offline).  
  * Không đủ quyền.  
  * Dữ liệu đã cũ (stale).  
* **Mỗi thành phần có đủ các trạng thái:** default, hover, focus, active, disabled, selected, error, read-only.  
* **Phản hồi cho người dùng:**  
  * Hình thức: toast, thông báo ngay cạnh ô nhập (inline), banner.  
  * Thời điểm: phản hồi dưới 100 ms thì người dùng thấy là tức thì; việc mất trên 1 giây cần chỉ báo tiến trình.  
* **Optimistic hay pessimistic UI:**  
  * Optimistic: hiển thị kết quả ngay, chờ server xác nhận sau.  
  * Pessimistic: chờ server xác nhận rồi mới hiển thị.  
  * Với tiền nên dùng pessimistic.  
* **Xác nhận và hoàn tác:**  
  * Hành động đảo ngược được: ưu tiên cho phép **hoàn tác** sau khi làm, thay vì hỏi xác nhận trước.  
  * Hành động không đảo ngược được: bắt buộc có hộp xác nhận.  
* **Thiết kế form:**  
  * Một cột; nhãn đặt phía trên ô nhập.  
  * Validate lúc rời ô (on blur) hay lúc bấm gửi (on submit).  
  * Thông báo lỗi nói cụ thể sai ở đâu.  
  * Gắn `autocomplete` cho ô nhập; dùng `inputmode="decimal"` để hiện bàn phím số khi nhập tiền.  
  * Tự chèn dấu chấm phân cách hàng nghìn khi gõ số tiền.  
  * Giá trị mặc định hợp lý; không xóa dữ liệu người dùng đã nhập khi có lỗi.  
* **Bảng dữ liệu (chủ yếu ở admin):**  
  * Sắp xếp, lọc.  
  * Phân trang hay cuộn vô hạn.  
  * Cột cố định khi cuộn ngang.  
  * Chọn nhiều dòng, thao tác hàng loạt, xuất file.  
* **Cách tương tác khác:**  
  * Cử chỉ: vuốt, kéo xuống để làm mới, nhấn giữ.  
  * Phím tắt cho admin.  
  * Kéo thả.  
* **Chuyển động:** micro-interaction, thời lượng, easing; tôn trọng tùy chọn giảm chuyển động của hệ điều hành (`prefers-reduced-motion`).

#### **Tầng 5 — Hiển thị dữ liệu và các kênh ngoài màn hình**

* **Chọn biểu đồ theo mục đích:**  
  * Xu hướng theo thời gian: biểu đồ đường.  
  * So sánh: biểu đồ cột.  
  * Cơ cấu: stacked bar thường dễ đọc hơn biểu đồ tròn.  
  * KPI card, sparkline, so sánh với kỳ trước.  
* **Định dạng số kiểu Việt Nam:**  
  * Hàng nghìn ngăn bằng dấu chấm, phần thập phân bằng dấu phẩy: 1.234.567,89.  
  * Đơn vị rút gọn: "tr", "tỷ".  
  * Làm tròn khi hiển thị nhưng không làm thay đổi giá trị thật.  
* **Quy ước màu theo văn hóa địa phương:** bảng giá chứng khoán VN dùng xanh lá \= tăng, đỏ \= giảm, vàng \= tham chiếu, tím \= trần, xanh lam \= sàn. Luôn kèm mũi tên hoặc dấu \+/−, không truyền nghĩa chỉ bằng màu.  
* **Dữ liệu thời gian thực:** cách hiển thị giá vừa đổi (nháy màu); ghi "cập nhật lúc 14:32" để người dùng biết dữ liệu cũ hay mới.  
* **Đầu ra ngoài màn hình (thuật ngữ giáo trình: output design):**  
  * Báo cáo, sao kê PDF, file CSV.  
  * Mẫu email.  
  * Push notification.  
  * Nội dung hiển thị trên màn hình khóa phải che thông tin nhạy cảm.

#### **Tầng 6 — Thiết kế hình ảnh và design system**

* **Design token:** chia hai lớp.  
  * Lớp gốc (primitive): mã màu cụ thể, ví dụ `blue-500`.  
  * Lớp ngữ nghĩa (semantic): tên theo công dụng, ví dụ `color.text.danger`.  
  * Các nhóm token: thang chữ, thang khoảng cách (bội số 4 hoặc 8), bo góc, đổ bóng, chuyển động, z-index, breakpoint.  
* **Giao diện sáng, tối và tương phản cao.**  
* **Chữ:**  
  * Font hỗ trợ đầy đủ dấu tiếng Việt, ví dụ Inter, Be Vietnam Pro.  
  * **Chữ số cùng độ rộng** (`font-variant-numeric: tabular-nums`) cho cột tiền, để các con số thẳng hàng.  
* **Icon:** dùng một bộ thống nhất; icon không quen thuộc phải có nhãn chữ đi kèm.  
* **Thư viện component:**  
  * Tự xây hay dùng có sẵn: shadcn/ui, Radix, MUI, Ant Design.  
  * Mỗi component có các biến thể và trạng thái; có hướng dẫn nên dùng / không nên dùng.  
  * Atomic design: xây từ thành phần nhỏ nhất lên thành phần lớn.  
* **Tài liệu sống:** Storybook.  
* **Đồng bộ thiết kế với code:** Figma Variables ↔ token trong code, qua Style Dictionary hoặc Tokens Studio.  
* **Quy chuẩn giao diện (thuật ngữ giáo trình: interface standards):** ẩn dụ giao diện, tập đối tượng, hành động, icon và mẫu trang dùng thống nhất trong toàn hệ thống.

#### **Tầng 7 — Nội dung, ngôn từ và đa ngôn ngữ**

* **Giọng văn:** thân thiện nhưng nghiêm túc khi nói về tiền; chọn cách xưng hô (bạn hay quý khách) và dùng nhất quán.  
* **Microcopy:**  
  * Nút ghi rõ hành động bằng động từ cụ thể: "Xác nhận chi tiêu 250.000 ₫" thay vì "OK".  
  * Thông báo lỗi nói rõ chuyện gì đã xảy ra và người dùng nên làm gì tiếp.  
  * Màn hình rỗng có hướng dẫn bước tiếp theo.  
* **Đa ngôn ngữ (i18n):**  
  * Tách hết chuỗi chữ khỏi code.  
  * Dùng ICU message format để xử lý số ít / số nhiều.  
  * Độ dài chữ thay đổi theo ngôn ngữ, bố cục phải chịu được.  
  * Định dạng ngày, số, tiền qua API `Intl`.  
  * Có quy trình dịch.  
* **Nội dung pháp lý:**  
  * Điều khoản sử dụng, chính sách quyền riêng tư, tuyên bố miễn trừ cho AI và đầu tư.  
  * Đặt ở đâu và ghi nhận sự đồng ý ra sao.  
* **Tránh dark pattern:** không thiết kế lừa người dùng, đặc biệt ở màn hình xin đồng ý và màn hình hủy dịch vụ.

#### **Tầng 8 — Khả năng tiếp cận (accessibility) và thiết kế bao trùm**

* **Mục tiêu:** đạt WCAG 2.2 mức AA.  
* **Tương phản màu:**  
  * Chữ thường: tối thiểu 4.5:1.  
  * Chữ lớn và các thành phần giao diện: tối thiểu 3:1.  
* **Bàn phím:**  
  * Thứ tự focus hợp lý; luôn thấy rõ đang focus ở đâu.  
  * Không bị kẹt focus trong một vùng.  
  * Có link để nhảy thẳng tới nội dung chính (skip link).  
* **Trình đọc màn hình:**  
  * HTML đúng ngữ nghĩa; chỉ dùng ARIA khi thật cần.  
  * Nút chỉ có icon phải có nhãn.  
  * Nội dung tự thay đổi (giá, toast) được đọc lên qua `aria-live`.  
* **Kích thước vùng chạm:**  
  * WCAG yêu cầu tối thiểu 24×24 px.  
  * Apple khuyến nghị 44 pt, Android khuyến nghị 48 dp.  
* **Phóng to và co giãn:**  
  * Phóng chữ lên 200% vẫn dùng được.  
  * Màn hình rộng 320 px vẫn hiển thị đủ nội dung mà không phải cuộn ngang.  
* **Thời gian:** cảnh báo trước khi phiên hết hạn và cho phép gia hạn.  
* **Người dùng đa dạng:** người lớn tuổi, thị lực kém, mạng yếu, máy cũ.  
* **Kiểm tra:**  
  * Công cụ tự động: axe, Lighthouse.  
  * Thử bằng trình đọc màn hình thật: VoiceOver, TalkBack, NVDA.

#### **Tầng 9 — Kiến trúc frontend**

* **Cách render, chọn theo từng trang:**  
  * CSR (render ở trình duyệt), SSR (render ở server), SSG (dựng sẵn lúc build), ISR, streaming.  
  * Ví dụ: trang giới thiệu dùng SSG, phần app dùng CSR.  
* **Routing:**  
  * Định nghĩa route theo file hay theo cấu hình.  
  * Tách code theo route (code splitting).  
  * Chặn route theo quyền; hỗ trợ deep link.  
* **Phân loại state — quyết định quan trọng nhất:**  
  * Dữ liệu từ server: TanStack Query, SWR.  
  * State giao diện: Zustand, Context.  
  * State của form: React Hook Form.  
  * State trên URL: bộ lọc nằm trong query string, nhờ vậy chia sẻ link và bấm back vẫn đúng.  
  * Luồng phức tạp: state machine (XState).  
  * Quy tắc: không nhét dữ liệu server vào store toàn cục.  
* **Lấy dữ liệu:**  
  * Cache, làm mới (revalidate), tải trước (prefetch).  
  * Đổ dữ liệu realtime (SSE, WebSocket) vào cache.  
* **Validation dùng chung với backend:** cùng một schema Zod cho cả hai phía.  
* **Cấu trúc thư mục theo tính năng:** ví dụ Feature-Sliced Design.  
* **Styling:** Tailwind, CSS Modules hoặc CSS-in-JS.  
* **PWA:**  
  * Service worker và chiến lược cache.  
  * Chạy offline, cài lên màn hình chính, push notification.  
* **Bảo mật phía frontend:**  
  * Chống XSS; đặt CSP.  
  * Lưu token trong cookie HttpOnly, không trong localStorage.  
  * Chống nhúng trang vào iframe lạ (`frame-ancestors`).  
  * Tự khóa app sau thời gian không hoạt động.  
  * Không đưa dữ liệu cá nhân vào console hay analytics.  
* **Xử lý lỗi:** error boundary để một phần giao diện lỗi không làm trắng cả trang.  
* **Thông báo có bản mới:** khi deploy phiên bản mới, báo người dùng tải lại trang.

#### **Tầng 10 — Hiệu năng cảm nhận**

* **Core Web Vitals:**  
  * LCP (thời gian hiện nội dung chính) ≤ 2.5 s.  
  * INP (độ trễ phản hồi khi tương tác) ≤ 200 ms.  
  * CLS (độ xô lệch bố cục) ≤ 0.1.  
* **Ngân sách hiệu năng:** giới hạn dung lượng JS, số request, dung lượng ảnh.  
* **Cách tối ưu:**  
  * Lazy load.  
  * Ảnh nhiều kích cỡ (`srcset`), định dạng AVIF / WebP.  
  * Font chỉ chứa tập ký tự cần dùng (subset tiếng Việt).  
  * Preload tài nguyên quan trọng.  
  * Danh sách dài thì chỉ render phần đang thấy (virtualization).  
* **Cảm giác nhanh:** skeleton, tải trước khi người dùng rê chuột tới.  
* **Đo lường:**  
  * Đo trong phòng thí nghiệm: Lighthouse.  
  * Đo trên người dùng thật (RUM).  
  * Thử trên máy Android tầm thấp và mạng 3G giả lập.

#### **Tầng 11 — Kiểm chứng và cải tiến liên tục**

* **Đánh giá bởi chuyên gia:** heuristic evaluation theo 10 nguyên tắc của Nielsen; walkthrough.  
* **Thử nghiệm với người dùng thật (usability testing):**  
  * Khoảng 5 người mỗi vòng là đủ phát hiện phần lớn vấn đề.  
  * Có người hướng dẫn (moderated) hoặc tự làm (unmoderated).  
* **Bàn giao cho lập trình viên:** thông số kích thước, token, ghi chú tương tác, các trường hợp biên; Figma Dev Mode.  
* **Design QA:** so bản build với bản thiết kế — khoảng cách, trạng thái, nội dung.  
* **Test giao diện tự động:**  
  * Component test: Testing Library.  
  * So sánh ảnh chụp giữa các lần build (visual regression): Chromatic, Percy, Playwright.  
  * Kiểm thử đầu-cuối (E2E): Playwright.  
  * Test accessibility tự động: axe-core.  
* **Sau khi phát hành:**  
  * Analytics theo tracking plan; phễu chuyển đổi (funnel).  
  * Session replay (bắt buộc che dữ liệu cá nhân); heatmap.  
  * A/B test.  
  * Kênh phản hồi ngay trong app.  
* **Quản trị design system:** quy trình đóng góp component mới, đánh version, ngừng hỗ trợ component cũ.

**Sản phẩm đầu ra của hạng mục 5:**

* Persona / JTBD; journey map.  
* Sitemap và sơ đồ điều hướng.  
* User flow / wireflow.  
* Wireframe; mockup chi tiết (hi-fi); prototype bấm thử được.  
* Ma trận trạng thái của từng màn hình.  
* Design system: token, component, Storybook, hướng dẫn sử dụng.  
* Hướng dẫn viết UX.  
* Checklist accessibility.  
* Ngân sách hiệu năng.  
* Tài liệu bàn giao.  
* Báo cáo usability test.

---

### **Liên kết với các hạng mục khác**

| Hạng mục | Đưa gì vào thiết kế UI | Thiết kế UI ràng buộc ngược lại |
| ----- | ----- | ----- |
| **Phân tích yêu cầu** | Use case, persona, mục tiêu kinh doanh → các màn hình cần có | Prototype và usability test phát hiện yêu cầu sai hoặc thiếu sớm nhất và rẻ nhất |
| **1\. Kiến trúc** | Framework, web hay native, CDN | Cần SEO → phải có SSR; cần chạy offline → service worker; giá realtime → SSE/WebSocket; app native → cần BFF |
| **2\. Dữ liệu** | Có những trường nào, định dạng ra sao | Lọc và sắp xếp → cần index; phân trang keyset; muốn hiện "cập nhật lúc" → phải lưu timestamp; mã tham chiếu dễ đọc cho người dùng; OCR phải lưu độ tin cậy và vùng ảnh của từng trường |
| **3\. Lớp / đối tượng** | View model, presenter | Bất biến của domain quyết định nút nào bị khóa, khi nào |
| **4\. Hành vi** | State machine → các trạng thái màn hình phải hiển thị; luồng bất đồng bộ → cần chỉ báo tiến trình | UX muốn có "Hoàn tác" → domain phải hỗ trợ thời gian ân hạn hoặc bút toán đảo; optimistic UI → API phải idempotent |
| **6\. API** | Hình dạng dữ liệu trả về | Cần endpoint gom dữ liệu theo màn hình (BFF) để tránh gọi nhiều lần; mã lỗi phải chi tiết tới từng trường; server trả mã lỗi, client tự dịch ra câu chữ |
| **7\. Bảo mật** | Luồng xác thực, quyền | UX cho MFA và xác thực lại; che số thẻ; tự khóa app; CSP; cookie HttpOnly; che màn hình khi app chuyển xuống nền |
| **8\. Triển khai** | CDN, môi trường preview | Frontend và backend deploy lệch nhau → cần thông báo "có bản mới"; mỗi pull request có môi trường preview để review thiết kế |
| **9\. Phi chức năng** | Core Web Vitals, SLO | Theo dõi lỗi phía frontend (Sentry); RUM; session replay phải che dữ liệu cá nhân |
| **10\. Kiểm thử** | Acceptance criteria | Visual regression, E2E, test accessibility, usability test |

### **Ví dụ xuyên suốt: quét hóa đơn OCR ở mức UI**

* **Bối cảnh:** người dùng chụp hóa đơn tại quầy, một tay, đang vội. Vì vậy luồng phải xong trong tối đa 3 chạm và **không bắt người dùng ngồi chờ OCR**.  
* **Kiến trúc thông tin:**  
  * Nút "Quét" nằm giữa tab bar.  
  * Hóa đơn chờ xác nhận gom vào một "Hộp chờ", có badge hiện số lượng.  
* **Luồng đi:**  
  * Mở camera, có khung căn chỉnh, tự chụp khi ảnh rõ nét.  
  * Xem lại ảnh, cho phép chụp lại.  
  * Gửi đi và quay lại việc khác ngay.  
  * Nhận thông báo khi OCR xong.  
  * Mở màn hình xác nhận.  
* **Các trạng thái:**  
  * Đang đọc: skeleton kèm dòng "Đang đọc hóa đơn…".  
  * Đọc xong: form đã điền sẵn.  
  * Thất bại: chuyển sang nhập tay, ảnh vẫn được giữ.  
  * Nghi trùng: hiện banner cảnh báo.  
  * Mất mạng: xếp ảnh vào hàng đợi, gửi khi có mạng lại.  
* **Màn hình xác nhận:**  
  * Trường có độ tin cậy thấp: viền vàng, icon và chữ "Kiểm tra lại" (không dựa vào màu đơn thuần).  
  * Chạm vào một trường thì vùng tương ứng trên ảnh được tô sáng. Muốn vậy, dữ liệu OCR phải lưu tọa độ vùng của từng trường.  
  * Ô số tiền dùng bàn phím số, hiển thị dạng 250.000 ₫.  
  * Danh mục được gợi ý kèm lý do.  
  * Nút ghi rõ "Xác nhận chi tiêu 250.000 ₫".  
  * Sau khi xác nhận, toast có nút "Hoàn tác" trong khoảng 10 giây.  
* **Microcopy khi lỗi:** "Không đọc được số tiền. Bạn nhập giúp nhé — ảnh vẫn được lưu."  
* **Accessibility:**  
  * Nút chụp có nhãn cho trình đọc màn hình.  
  * Có lựa chọn "Chọn ảnh từ thư viện" thay cho camera.  
  * Trạng thái xử lý được đọc lên qua `aria-live`.  
* **Frontend:**  
  * Nén ảnh phía client trước khi upload.  
  * **Xóa dữ liệu vị trí GPS trong EXIF của ảnh** để bảo vệ quyền riêng tư.  
  * Upload có thanh tiến trình.  
  * Theo dõi trạng thái hóa đơn qua SSE hoặc polling bằng TanStack Query.  
* **Kiểm chứng:**  
  * Cho 5 người chụp hóa đơn thật và quan sát.  
  * Đo tỷ lệ phải sửa tay theo từng trường, dùng số liệu đó để cải thiện OCR.  
  * Theo dõi phễu từ lúc chụp tới lúc xác nhận.

### **Thứ tự làm trong thực tế**

Đây cũng là vòng lặp, không phải đường thẳng:

1. Nghiên cứu người dùng, mục tiêu và chỉ số.  
2. Xác định đối tượng (OOUX), kiến trúc thông tin, sitemap.  
3. User flow và journey map cho các tác vụ chính.  
4. Wireframe đơn giản, thử nhanh với người dùng.  
5. Song song đó: dựng token và các component cơ bản.  
6. Mockup chi tiết, ma trận trạng thái, microcopy.  
7. Prototype → usability test → sửa và thử lại.  
8. Bàn giao thiết kế; chốt kiến trúc frontend.  
9. Build, design QA, kiểm tra accessibility và hiệu năng.  
10. Sau khi phát hành: đọc analytics, RUM, phản hồi người dùng, rồi bắt đầu vòng tiếp theo.

---

## **Phần 2 — Danh sách quyết định theo mức**

**Mức:**

* **Cơ bản:** dự án nghiêm túc nào cũng nên quyết định.  
* **Production:** cần có trước khi mở cho người dùng thật.  
* **Quy mô:** khi có nhiều team, nhiều sản phẩm, nhiều người dùng.  
* **Đặc thù:** chỉ khi dự án có yếu tố đó.  
* **Môn học:** giảng viên thường yêu cầu, ngoài công ty ít khi dùng đúng dạng này.

| Tầng | Quyết định / cần tìm hiểu | Lựa chọn, từ khóa tra cứu | Mức |
| ----- | ----- | ----- | ----- |
| 0 | Người dùng là ai, dùng trong bối cảnh nào | Persona, Jobs To Be Done, context of use | Cơ bản |
| 0 | Chỉ số đo UX | Task success, time on task, SUS, HEART, time to first value | Cơ bản |
| 0 | Thiết bị và trình duyệt phải hỗ trợ | Browser support matrix, device lab | Cơ bản |
| 0 | Phương pháp nghiên cứu người dùng | Phỏng vấn, khảo sát, competitive analysis | Production |
| 1 | Đối tượng người dùng thao tác | OOUX | Cơ bản |
| 1 | Sitemap, mô hình điều hướng | Tab bar, sidebar, hub-and-spoke, độ sâu menu | Cơ bản |
| 1 | Nhãn theo ngôn ngữ người dùng | Labeling, content strategy | Cơ bản |
| 1 | Kiến trúc thông tin riêng cho admin | Back-office UX, mật độ thông tin | Cơ bản |
| 1 | Kiểm chứng kiến trúc thông tin | Card sorting, tree testing | Production |
| 1 | Sơ đồ cấu trúc giao diện | Interface structure diagram, window navigation diagram | Môn học |
| 1 | Deep link | Universal links, App Links | Đặc thù (mobile) |
| 2 | Luồng cho từng tác vụ chính | User flow, wireflow, happy / error / empty path | Cơ bản |
| 2 | UX của đăng nhập, MFA, xác thực lại | Auth UX, step-up auth | Cơ bản |
| 2 | Luồng xử lý tiền | Review → confirm → receipt | Đặc thù (tài chính) |
| 2 | Onboarding | Progressive onboarding, dữ liệu mẫu, first-run | Production |
| 2 | Journey map | Customer journey mapping | Production |
| 2 | Lưu nháp, tiếp tục sau | Draft, resume | Production |
| 2 | Thời điểm xin quyền thông báo, camera | Permission priming | Đặc thù (mobile) |
| 3 | Wireframe trước khi làm hi-fi | Low-fi, mid-fi, paper prototype | Cơ bản |
| 3 | Mobile-first, breakpoint | Responsive / adaptive, safe area, thumb zone | Cơ bản |
| 3 | Thiết kế bằng nội dung thật | Content-first, chuỗi dài nhất, dấu tiếng Việt | Cơ bản |
| 3 | Modal, trang riêng hay bottom sheet | Pattern library | Cơ bản |
| 3 | Storyboard, windows layout diagram | — | Môn học |
| 4 | Ma trận trạng thái màn hình | Loading, empty, error, partial, offline, no-permission, stale | Cơ bản |
| 4 | Trạng thái của từng component | Hover, focus, active, disabled, error, read-only | Cơ bản |
| 4 | Quy tắc thiết kế form | Validate on blur hay on submit, `autocomplete`, `inputmode` | Cơ bản |
| 4 | Optimistic hay pessimistic UI | Optimistic update | Cơ bản |
| 4 | Hoàn tác hay hỏi xác nhận | Undo pattern, confirmation dialog | Cơ bản |
| 4 | Toast, inline hay banner | Feedback pattern, ngưỡng 100 ms / 1 s | Cơ bản |
| 4 | Bảng dữ liệu admin | Sort, filter, bulk action, sticky column, export | Production |
| 4 | Phân trang hay cuộn vô hạn | Pagination, infinite scroll | Production |
| 4 | Chuyển động | Duration, easing, `prefers-reduced-motion` | Production |
| 4 | Phím tắt, kéo thả | Keyboard shortcuts | Quy mô |
| 5 | Định dạng số, tiền, ngày theo locale | API `Intl`, quy ước vi-VN | Cơ bản |
| 5 | Chọn loại biểu đồ | Line, bar, stacked bar, sparkline, KPI card | Cơ bản |
| 5 | Không truyền nghĩa chỉ bằng màu | Mũi tên, dấu \+/−, icon | Cơ bản |
| 5 | Hiển thị dữ liệu realtime và độ mới | "Cập nhật lúc…", flash on change | Đặc thù |
| 5 | Quy ước màu bảng giá chứng khoán VN | Trần / sàn / tham chiếu | Đặc thù (tài chính) |
| 5 | Mẫu email, push, sao kê PDF | Email template, output design | Production |
| 5 | Che nội dung trên màn hình khóa | Notification privacy | Đặc thù (tài chính) |
| 6 | Design token hai lớp | Primitive → semantic, Style Dictionary | Cơ bản |
| 6 | Font tiếng Việt, chữ số cùng độ rộng | Be Vietnam Pro, Inter, `tabular-nums` | Cơ bản |
| 6 | Tự xây hay dùng thư viện component | shadcn/ui, Radix, MUI, Ant Design | Cơ bản |
| 6 | Bộ icon thống nhất | Lucide, Material Symbols | Cơ bản |
| 6 | Giao diện tối, tương phản cao | Theming | Production |
| 6 | Tài liệu component | Storybook, do / don't guidelines | Production |
| 6 | Đồng bộ Figma với code | Figma Variables, Tokens Studio, Code Connect | Quy mô |
| 6 | Quản trị design system | Contribution model, versioning, deprecation | Quy mô |
| 6 | Quy chuẩn giao diện | Interface metaphor, templates | Môn học |
| 6 | Tuân thủ quy ước nền tảng | Apple HIG, Material Design | Đặc thù (mobile) |
| 7 | Giọng văn, cách xưng hô | Voice & tone guide | Cơ bản |
| 7 | Microcopy cho nút, lỗi, màn hình rỗng | UX writing | Cơ bản |
| 7 | Nội dung pháp lý, consent, miễn trừ | Terms, privacy, disclaimer UX | Production |
| 7 | Tránh dark pattern | Deceptive design, hủy dịch vụ dễ dàng | Production |
| 7 | Đa ngôn ngữ | i18n, ICU MessageFormat, quy trình dịch | Đặc thù |
| 7 | Trợ giúp ngay trong app | In-app help, FAQ, kênh hỗ trợ | Production |
| 8 | Mục tiêu WCAG | WCAG 2.2 AA | Cơ bản |
| 8 | Tương phản, vùng chạm | 4.5:1 / 3:1; 24 px / 44 pt / 48 dp | Cơ bản |
| 8 | Bàn phím, focus | Focus order, focus visible, skip link | Cơ bản |
| 8 | Trình đọc màn hình | Semantic HTML, ARIA, `aria-live` | Production |
| 8 | Phóng to 200%, bố cục ở 320 px | Reflow, text resize | Production |
| 8 | Cảnh báo trước khi phiên hết hạn | Timeout warning | Production |
| 8 | Kiểm tra accessibility | axe, Lighthouse, VoiceOver, TalkBack, NVDA | Production |
| 9 | Chiến lược render theo trang | CSR, SSR, SSG, ISR, streaming | Cơ bản |
| 9 | Phân loại state | Server state (TanStack Query), UI state, form state, URL state | Cơ bản |
| 9 | Validation dùng chung với backend | Zod, schema chung | Cơ bản |
| 9 | Cấu trúc thư mục | Theo tính năng, Feature-Sliced Design | Cơ bản |
| 9 | Nơi lưu token đăng nhập | Cookie HttpOnly thay vì localStorage | Cơ bản |
| 9 | Error boundary | Fallback UI | Cơ bản |
| 9 | CSP, chống XSS, chống nhúng iframe | Content-Security-Policy, `frame-ancestors` | Production |
| 9 | Đổ dữ liệu realtime vào cache | SSE / WebSocket \+ query cache | Đặc thù |
| 9 | Thông báo có bản mới | Version check, reload prompt | Production |
| 9 | Tự khóa app, che màn hình khi app xuống nền | Auto-lock, app switcher privacy | Đặc thù (tài chính) |
| 9 | PWA | Service worker, offline, install, push | Đặc thù |
| 9 | State machine cho UI phức tạp | XState | Đặc thù |
| 9 | Micro-frontends | Module federation | Quy mô |
| 10 | Ngân sách hiệu năng | Kích thước bundle, số request, ảnh | Production |
| 10 | Core Web Vitals | LCP, INP, CLS | Production |
| 10 | Tối ưu ảnh và font | `srcset`, AVIF / WebP, font subset | Production |
| 10 | Danh sách dài | Virtualization | Đặc thù |
| 10 | Đo trên người dùng thật | RUM, đo trên máy yếu và mạng 3G | Production |
| 11 | Đánh giá bởi chuyên gia | 10 heuristics của Nielsen, walkthrough | Cơ bản |
| 11 | Usability test | Moderated / unmoderated, 5 người mỗi vòng | Production |
| 11 | Bàn giao và design QA | Figma Dev Mode, redline, kiểm tra bản build | Production |
| 11 | Test E2E và component | Playwright, Testing Library | Production |
| 11 | Visual regression | Chromatic, Percy, ảnh chụp Playwright | Quy mô |
| 11 | Analytics sản phẩm | Tracking plan, funnel | Production |
| 11 | Session replay, heatmap | Che dữ liệu cá nhân bắt buộc | Quy mô |
| 11 | A/B test | Experimentation platform | Quy mô |



</details>
