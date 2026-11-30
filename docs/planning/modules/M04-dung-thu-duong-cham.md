# M04 · Dùng thử với dữ liệu mẫu & đường chấm

> SRS: [fr/04-demo.md](../../requirements/fr/04-demo.md) · Làm **đầu tiên** sau M00: giám khảo và người mới vào app qua Sandbox, và FR-DEMO-07 là kịch bản chấm.
> Đọc chung: `AGENTS.md`; [fr/04](../../requirements/fr/04-demo.md); [security-design.md](../../security/security-design.md) (Sandbox, giới hạn tần suất); [data-design.md](../../data/data-design.md) (cờ `is_sandbox`); [test-strategy.md](../../testing/test-strategy.md) (E2E sau deploy).

## Đường chấm: thứ tự thẻ (xuyên module)

M04-T01 → M04-T02 → M04-T03 → **M07-T01** (Tiêu được hôm nay) → **M05-T01** (ghi chép tự nhiên) → M04-T04 → **M05-T03**, **M05-T05** (hỏi đáp, tổng hợp) → M04-T05 → **M06-T03** (khả năng chi trả, ba phương án) → M04-T06 → M04-T07.

Các thẻ in đậm thuộc module khác, làm đầy đủ theo thẻ đó (không làm phiên bản rút gọn riêng cho buổi chấm).

## Bảng FR

| FR | Ưu tiên | Hiện trạng (30/11) | Thẻ |
|---|---|---|---|
| FR-DEMO-01 | Must | 🟨 đã nối nút `/auth/login` -> `/sandbox` -> `POST /v2/demo/sandbox` -> `/ai` với 3 gợi ý không tự gửi; Turnstile đang chờ quyết định ADR | M04-T01 |
| FR-DEMO-02 | Must | 🟨 đã thêm cột `is_sandbox` (migration 022), seed riêng từng workspace `F-MOMO-DEMO` và test cô lập trên PostgreSQL thật | M04-T01 |
| FR-DEMO-03 | Must | 🟨 đã nâng giới hạn lên 30 lần/5 phút mỗi IP + 300 lần/giờ toàn hệ thống, trả 429 kèm `Retry-After` và không tạo workspace; test Postgres thật xanh | M04-T02 |
| FR-DEMO-04 | Must | 🟨 đã đặt phiên Sandbox không OTP (4 giờ không hoạt động, tối đa 24 giờ, giữ 4 giờ khi ghi), AI mặc định Cùng làm (`co_pilot`), màn đồng ý tách ô tích `nd-356-2025-v1` (voice mặc định tắt) | M04-T02 |
| FR-DEMO-05 | Must | 🟨 đã thêm `DemoBanner` ("Dữ liệu mẫu · Đăng ký để lưu sổ thật" + nút Đăng ký `data-testid="sandbox-register-btn"`) trên mọi màn trong app, thoát sạch về `/auth/register` không mang dữ liệu mẫu sang sổ thật | M04-T03 |
| FR-DEMO-06 | Must | 🟨 đã thêm menu Demo (`F-MOMO-DEMO` Dữ liệu cuộc thi, `F-BASE` Sổ mới, `F-EMPTY` Trống) và endpoint `POST /v2/demo/sandbox/reset` ("Làm lại dữ liệu mẫu") trả số dư về đúng bản mẫu | M04-T03 |
| FR-DEMO-07 | Must | ⬜ chưa có E2E ba khoảnh khắc | M04-T04…T07 |

---

### M04-T01 · Vào Sandbox, mỗi lần một workspace riêng (FR-DEMO-01, 02)
- Trạng thái: 🔵
- Phụ thuộc: M00-T01
- Đọc: fr/04 §FR-DEMO-01, 02; api-design.md (endpoint `demo/sandbox`); data-design.md (`is_sandbox`)
- Dự kiến sửa: `finweave-backend/src/runtime/app.ts` (route Sandbox), `finweave-web/src/features/Auth.tsx`, landing
- Xong khi:
  - [x] Tiêu chí chấp nhận FR-DEMO-01, 02 có test (hai lần bấm → hai workspace, không thấy dữ liệu của nhau; test Postgres thật)
  - [x] Test M04-T01 (backend PostgreSQL thật, vitest, Playwright mock) xanh; 6 lỗi nền có sẵn ở repo trên Windows (`CRLF` + `encryption-fail-closed`) không thuộc M04
- Kết quả:
  - Nhánh `feat/M04-T01-sandbox-workspace`: thêm `022_sandbox_workspaces.sql`, `finweave-backend/src/runtime/sandbox.ts`, `POST /v2/demo/sandbox` (`app.ts`), `/sandbox` + nút `[data-testid="enter-sandbox-btn"]` (`Auth.tsx`), 3 chip gợi ý không tự gửi (`Assistant.tsx`), mock `/__mock/v1/demo/sandbox`.
  - Test M04-T01: backend `m04-sandbox-workspace.test.ts` `2/2` qua (PostgreSQL thật); web `m04-sandbox-entry.unit.test.ts` `3/3` qua; Playwright `m04-sandbox.browser.test.ts` `1/1` qua.
  - Toàn bộ bộ test tại thời điểm `M04-T01`: backend `node --test --test-concurrency=1 tests/*.test.ts` -> `288 qua / 6 lỗi sẵn có ở integration/m00 / 2 bỏ qua` (296 test); web `vitest run` -> `45/45 file (250/250 test) qua`; `check-glossary-ui.mjs`, `check-file-sizes.mjs`, `tsc --noEmit`, `verify-pins.ts` xanh.
  - Chờ bạn quyết: **Turnstile ở `/sandbox` (FR-DEMO-01)** hiện chưa có trong bất kỳ ADR nào (`docs/adr/`), nên tạm bỏ qua Turnstile ở `/sandbox` theo luật 8 để chờ bạn chốt ADR/provider trước khi tích hợp thật.
  - Chưa kiểm được tại máy: Turnstile thật, độ trễ p95 <= 3s trên Cloud Run + Neon production, và nút landing M01 (`M01` thực hiện riêng).

### M04-T02 · Giới hạn tần suất và phiên Sandbox (FR-DEMO-03, 04)
- Trạng thái: 🔵
- Phụ thuộc: M04-T01
- Đọc: fr/04 §FR-DEMO-03, 04; security-design.md (giới hạn tần suất, phiên)
- Xong khi:
  - [x] 31 lần/5 phút từ một IP bị chặn với mã lỗi đúng SRS; giới hạn toàn hệ thống có test
  - [x] Phiên Sandbox hết hạn theo SRS (4 giờ không hoạt động, tối đa 24 giờ), không cần OTP; test dùng đồng hồ giả
  - [x] Test M04-T02 (Postgres thật, đồng hồ giả, vitest, Playwright mock) xanh; 6 lỗi nền có sẵn ở repo trên Windows (`CRLF` + `encryption-fail-closed`) không thuộc M04
- Kết quả:
  - Nhánh `feat/M04-T02-sandbox-limits-session`: nâng giới hạn IP 30/300s + toàn cục 300/3600s và trả header `Retry-After` ở `429` (`app.ts`, `sandbox.ts`); thêm tùy chọn TTL 4h/24h và cờ `is_sandbox` trong `identity.issue` (`identity.ts`), sửa gia hạn idle 4h khi mutation; lưu đồng thuận `nd-356-2025-v1` (có `voice_recording` opt-in ở `data-governance.ts`) và mức AI `co_pilot` vào `fw_commerce.user_finance_profile`; tách màn đồng ý gọn sang `DemoEntryRoute.tsx` có câu "Dữ liệu ở đây là dữ liệu mẫu" và ô voice mặc định chưa tích.
  - Test M04-T02: backend `m04-sandbox-limits-session.test.ts` `3/3` qua (bao gồm đồng hồ giả 4h/24h và Postgres thật 30/31 IP + toàn cục); Playwright `m04-sandbox.browser.test.ts` `1/1` qua.
  - Toàn bộ bộ test tại thời điểm `M04-T02`: backend `node --test --test-concurrency=1 tests/*.test.ts` -> `291 qua / 6 lỗi sẵn có ở integration/m00 / 2 bỏ qua` (299 test); web `vitest run` -> `45/45 file (250/250 test) qua`; `check-glossary-ui.mjs`, `check-file-sizes.mjs`, `tsc --noEmit`, `verify-pins.ts` xanh.
  - Chưa kiểm được tại máy: hiệu năng thực tế p95 <= 3s cho 30 giám khảo bấm đồng thời qua Cloudflare + Cloud Run + Neon thật.

### M04-T03 · Banner Sandbox và menu Demo (FR-DEMO-05, 06)
- Trạng thái: 🔵
- Phụ thuộc: M04-T01
- Đọc: fr/04 §FR-DEMO-05, 06
- Xong khi:
  - [x] Mọi màn trong Sandbox có banner và nút Đăng ký (`data-testid`); dữ liệu Sandbox không chuyển sang tài khoản thật (test)
  - [x] "Làm lại dữ liệu mẫu" đưa số dư về đúng bản mẫu (test)
  - [x] Test sau gộp `integration/m00` (`7cc10df`): web `46/46` file (`252/252` test), Playwright `3/3`, backend `294 qua / 2 bỏ qua` (lỗi `neon-migrate` do tranh CPU khi chạy song song đã chạy lại và qua `3/3`)
- Kết quả:
  - Nhánh `feat/M04-T03-sandbox-banner-menu` (tách từ `M04-T01`, đã gộp `integration/m00` `7cc10df`): thêm `DemoBanner.tsx` gắn vào `App.tsx`, `endSession(..., '/auth/register')` xóa sạch cache/vault khi đăng ký thật (`Auth.tsx`), `POST /v2/demo/sandbox/reset` (`app.ts`) có kiểm phiên sandbox + CSRF, và mock `/__mock/v1/demo/sandbox/reset` (`handlers.ts`, `repository.ts`, `browser.ts`).
  - Test M04-T03: backend `m04-sandbox-banner-reset.test.ts` `1/1` qua (PostgreSQL thật); web `m04-sandbox-banner-menu.unit.test.ts` `2/2` qua; Playwright `m04-sandbox.browser.test.ts` `3/3` qua.
  - Tổng sau gộp `integration/m00`: backend `294/297` qua (`1` lỗi `neon-migrate` lock timeout lúc tranh CPU với `vitest`, chạy lại `neon-migrate` + 2 file M04 đạt `6/6`, `2` bỏ qua); web `vitest --maxWorkers=1` đạt `46/46` file (`252/252` test); `tsc --noEmit`, `verify-pins.ts`, `check-glossary-ui.mjs`, `check-file-sizes.mjs`, `plan-status.mjs` xanh.
  - Chưa kiểm được tại máy: E2E giao diện thật chạy thẳng vào backend (Playwright mới kiểm bản `dist-mock`), các bài Playwright khác thuộc M00 đã giữ nguyên theo chỉ dẫn.

### M04-T04 · Khoảnh khắc 1: nói một câu ghi chép → "Tiêu được hôm nay" giảm (FR-DEMO-07 bước 1)
- Trạng thái: 🔵 code xong, chờ chạy localhost và chủ repo thử
- Phụ thuộc: M07-T01, M05-T01
- Đọc: fr/04 §FR-DEMO-07; fr/05 §FR-REC-01…03; fr/03 §FR-VOICE-01…03 (chỉ phần nhập giọng nói đang có: `POST /v2/ai/transcribe`)
- Làm: nối các thẻ phụ thuộc thành một luồng chạy được trong Sandbox. Câu thử: "trưa ăn phở hai củ rưỡi… à không, bốn lăm nghìn" → xem trước `45.000 ₫` → xác nhận → số "Tiêu được hôm nay" giảm đúng 45.000.
- Xong khi:
  - [x] Luồng chạy được trong Sandbox: câu thử → xem trước 45.000 ₫ kèm "Tiêu được hôm nay: A → B" → Xác nhận → giảm đúng 45.000
  - [x] `tsc` và build xanh
  - [ ] (giai đoạn D) Test E2E bước 1 (nhập chữ; nhập giọng nói bằng file âm thanh mẫu nếu có)
- Kết quả (30/11, Claude):
  - **Nhánh:** `feat/M04-duong-cham` @ `c243292`, tách từ `integration/m01`.
  - **Đã làm:**
    - Tool Card ghi giao dịch hiện thêm "Tiêu được hôm nay: A → B", tính ở web bằng đúng hàm của Tổng quan. Sau khi xác nhận, thẻ hiện "Hiện tại: …".
    - Sửa công thức để khoản chi hôm nay trừ thẳng vào "Tiêu được hôm nay": glossary §3, behavior.md §5.1, `packages/domain`.
  - **Cách thử trên localhost:**
    1. `/auth/login` → "Dùng thử với dữ liệu mẫu" → "Bắt đầu dùng thử".
    2. Ở Trợ lý gõ "trưa ăn phở hai củ rưỡi… à không, bốn lăm nghìn".
    3. Thẻ xem trước hiện 45.000 ₫ và "Tiêu được hôm nay: X → X − 45.000".
    4. Bấm "Xác nhận thực thi hàm hệ thống" → thẻ hiện "Hiện tại: X − 45.000".
    5. Mở Home → số lớn "Tiêu được hôm nay" cũng là X − 45.000.
    - Đã chạy thử tay trên bản mock ngày 30/11: 2.859.116 → 2.814.116 ₫.
  - **Chưa làm:**
    - Chưa thử với backend thật.
    - Nhập giọng nói đi qua micro sẵn có của khung chat (M03), chưa thử.


### M04-T05 · Khoảnh khắc 2: hỏi chi ăn uống → chip → đúng danh sách (FR-DEMO-07 bước 2)
- Trạng thái: ⬜
- Phụ thuộc: M05-T03, M05-T05, M04-T04
- Đọc: fr/04 §FR-DEMO-07; fr/05 §FR-QA-02, §FR-ANA-01; fr/07 §FR-DASH-05
- Xong khi:
  - [ ] Test E2E: tổng trong câu trả lời bằng tổng các giao dịch hiện ra sau khi bấm chip
  - [ ] Toàn bộ test xanh
- Kết quả:

### M04-T06 · Khoảnh khắc 3: hỏi mua tai nghe 2,9 triệu (FR-DEMO-07 bước 3)
- Trạng thái: ⬜
- Phụ thuộc: M06-T03, M04-T05
- Đọc: fr/04 §FR-DEMO-07; fr/06 §FR-SHOP-06, 07
- Xong khi:
  - [ ] Test E2E: thấy điểm khả năng chi trả, ba phương án, và "Tiêu được hôm nay" nếu mua
  - [ ] Toàn bộ test xanh
- Kết quả:

### M04-T07 · E2E ba khoảnh khắc chạy sau mỗi lần deploy (FR-DEMO-07)
- Trạng thái: ⬜
- Phụ thuộc: M04-T06, M00-T01
- Đọc: test-strategy.md (E2E sau deploy); `.github/workflows/deploy-production.yml` (job `web`)
- Làm: gom ba test trên thành một bộ chạy được với Sandbox thật (không MSW); thêm vào bước smoke sau deploy của P1-11 (được phép sửa `deploy-production.yml`).
- Xong khi:
  - [ ] Bộ E2E chạy được trên backend local thật; bước trong pipeline có test tĩnh
  - [ ] (Sau M00-T05) chạy xanh trên production
- Kết quả:
