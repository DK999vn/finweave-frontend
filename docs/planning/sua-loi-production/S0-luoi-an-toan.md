# S0 · Lưới an toàn: test đi qua đường thật, kiểm sau deploy

- **Ưu tiên:** làm trước mọi nhóm khác.
- **Nhánh đề xuất:** `test/s0-luoi-an-toan`.
- **Lỗi trong nhóm:** không có lỗi riêng. Nhóm này sửa **lý do** khiến 48 mục lỗi lọt ra production mà vẫn báo "pass".
- **Đọc thêm:** `docs/testing/test-strategy.md` (dòng 24, 39, 231, 321), `docs/planning/modules/M04-dung-thu-duong-cham.md` (M04-T07), `.github/workflows/verify.yml`, `.github/workflows/ci-cd-production.yml`.

## 1. Triệu chứng

- Trong lúc code, agent báo "test xanh". Production đo ngày 15/12 có **55 lần lỗi trên 112 mục đo (49%)**.
- Trợ lý **đúng khi đọc sổ** (9/9 con số khớp), nhưng **hỏng khi người dùng nói khác câu mẫu**.

## 2. Nguyên nhân gốc chi tiết

### 2.1. "Xong" được định nghĩa là biên dịch được, và bước kiểm không bao giờ tới

**Vị trí:** `docs/planning/implementation-plan.md`.

- Dòng 17, giai đoạn A: "Không viết test mới, không chạy Playwright hay bộ test backend. Mỗi thẻ chỉ kiểm `tsc` và build".
- Dòng 103: "Test cũ đỏ vì thay đổi của mình thì kệ, ghi vào "Kết quả"; giai đoạn D sửa".
- Dòng 106–107: báo xong khi `tsc`, `vite build`, `check-file-sizes`, `plan-status` xanh, rồi đổi FR thành 🟨 "code xong, chưa thử".
- Dòng 20: giai đoạn D, "Kiểm thử chuyên nghiệp", không có thẻ nào được làm trước hạn 03/12.

**Kết quả đếm trong `docs/planning/modules/`:**
- **0/123 FR** ở trạng thái ✅ (theo dòng 45 nghĩa là "có test chứng minh").
- 120 FR ở trạng thái 🟨, 3 FR ở trạng thái ⬜.
- Trạng thái còn lệch với code. Ví dụ M04-T06 vẫn ⬜, nhưng commit 2d84fa5 "feat(M04-T06)" đã có.

**Vì sao thành lỗi:** "test xanh" lúc đó nghĩa là test **cũ** còn chạy, cộng `tsc` và build xanh. Nó không chứng minh tính năng mới chạy đúng. Chủ dự án hiểu "pass" là "chạy được", agent dùng "pass" với nghĩa "biên dịch được".

**Mức tin:** Chắc chắn (đếm từ tài liệu và git).

### 2.2. Test AI gọi thẳng vào giữa hệ thống, bỏ qua đoạn gây lỗi

Đường chạy thật của `POST /v2/ai/agent` (`finweave-backend/src/runtime/app.ts`):

```
456  cổng đồng ý (hasConsentPurpose 'transaction_analysis')
458  resolveFollowUpUtterance
461  tryHandleWebSafetyFastpath
465  tryHandleTwoStepIntentRouting      <- Gemini phân loại 6 nhãn
479  tryHandleNaturalRecording          <- regex ghi chi tiêu (nguồn của N4, N5, N6…)
481  tryHandleLedgerQa
483  tryHandleShoppingAdvisor
485  tryHandleChatAnalytics             <- regex "so sánh" (nguồn của N11)
487  tryHandleProactiveRadarFastpath
489  tryHandleMultiStepPlanFastpath
491  tryHandleFinancialAdvisorFastpath
493  runAiAgentOrchestrator             <- ReAct + khoảng 25 cổng regex
```

Các test hiện có đi qua đường này rất ít:

- **`tests/ai-golden-evals.test.ts`** (CI chạy ở `verify.yml` dòng 63) gọi thẳng `runAiAgentOrchestrator(... allowGemini: false)`.
  - Bỏ qua dòng 461–491, tức là **không bao giờ gặp regex ghi chép ở dòng 479**.
  - Bỏ qua cả Gemini.
- Tổng cộng **8 file test** gọi orchestrator trực tiếp, với **40 chỗ `allowGemini: false`**.
- **`tests/ai-two-step-routing.test.ts`** chỉ kiểm riêng bộ phân loại. Bộ phân loại trả `null` (nhường) là test dừng, nên không thấy câu sau đó bị regex nhận nhầm.
- Chỉ **5 file** gọi `/v2/ai/agent`: `m04-sandbox-workspace`, `m05-ledger-qa`, `m05-natural-recording`, `m7-security`, `native-disabled`.
  - Đều dùng câu demo: "trưa ăn phở hai củ rưỡi… à không", "chi sáng cà phê 30k", "Tháng … ăn uống".
  - Không file nào có câu như "đặt ngân sách", "có đủ tiền không", "so sánh AirPods" hay "rút ATM".

**Vì sao thành lỗi:** lỗi nằm ở **thứ tự** các bộ xử lý (xem S1). Test gọi thẳng một bộ thì không bao giờ thấy thứ tự sai.

**Mức tin:** Chắc chắn.

### 2.3. Test giao diện chạy trên bản giả lập; nhiều test bị tắt

- **Playwright chạy trên bản giả lập.** Playwright trong CI chạy bản `synthetic_mock` (`finweave-web/playwright.be19-mock.config.ts`), không có backend thật, không có Gemini.
- **14 test bị tắt** (`test.skip` hoặc `test.fixme`):
  - `dashboard-safe-to-spend.browser.test.ts` dòng 27, 40, 57, 73: 4 test FR-DASH-01, tắt kèm ghi chú "khối … đã gỡ theo phản hồi của chủ dự án ngày 01/12/2026". **Test bị tắt thay vì yêu cầu được cập nhật** (xem S5, L-C1).
  - `additional`, `assistant-ux`, `mascot` (2), `operational` (3), `walkthrough` (3): `fixme` từ trước.
- **Test có PostgreSQL thật chỉ chạy khi có biến môi trường.** Các test này đặt `{ skip: !canRunCluster }`, với `canRunCluster` là Windows hoặc `FINWEAVE_PG_INTEGRATION=1`.
  - CI có job `postgres-integration` (`verify.yml` dòng 119) bật biến này.
  - Trên Linux không đặt biến thì các test này **lặng lẽ bị bỏ qua**, kết quả vẫn "xanh".

**Mức tin:** Chắc chắn.

### 2.4. Không kiểm production sau deploy, và không biết bản nào đang chạy

- **M04-T07** "E2E ba khoảnh khắc chạy sau mỗi lần deploy" vẫn ⬜. `test-strategy.md` dòng 24, 231, 321 yêu cầu việc này.
- `ci-cd-production.yml` build rồi deploy Pages (`Deploy Frontend to Cloudflare Pages`), **không có bước gọi thử** bản vừa deploy.
- Backend trên Render đặt `autoDeploy: false` (`render.yaml`), deploy bằng tay, không có bước nào kiểm sau đó.
- Không biết được bản nào đang chạy (chi tiết ở S9 §2.3):
  - `/version` có trả mã commit, nhưng bị `EDGE_AUTH_REQUIRED` (401) khi gọi thẳng, và không nằm dưới `/v2/*` nên Pages không chuyển tiếp.
  - Render không truyền `GIT_SHA` lúc build (`Dockerfile.backend` dòng 23 mặc định `unknown`). Mức tin của ý này: Trung bình.

**Mức tin:** Cao.

### 2.5. Vòng góp ý không thành test

- `docs/planning/feedback.md`, nơi ghi góp ý của giai đoạn C, **chỉ có tiêu đề bảng, không có dòng nào**.
- Góp ý đi qua chat (ví dụ commit 199941e "Clean up the app UI from the owner's feedback") nên không có danh sách câu hỏng để biến thành test hồi quy.

## 3. Phạm vi sửa

- **Backend:** thêm `finweave-backend/tests/ai-real-utterances.test.ts` (tên gợi ý) và một file dữ liệu câu, ví dụ `tests/fixtures/real-utterances.json`.
- **Web:** thêm cấu hình Playwright cho production hoặc staging, dùng cho kiểm sau deploy.
- **CI:** thêm bước kiểm sau deploy vào `ci-cd-production.yml`. Thêm lịch chạy hằng đêm có Gemini thật (`test-strategy.md` dòng 39 đã mô tả).
- **Tài liệu:** sửa `implementation-plan.md` để ✅ chỉ được đặt khi có test đi qua đường thật; ghi lại trạng thái thật của từng FR.
- **Không chạm:** `docs/contracts/v2-t1-r5/openapi.json` và các file ghim khác (luật 3).

## 4. Hướng sửa

### 4.1. Bộ câu thật (hồi quy), hai lớp

**Lớp 1, chạy trong CI, không cần Gemini thật:**
- Gọi `buildApp(...)` rồi `app.inject({ method: 'POST', url: '/v2/ai/agent', ... })`, để câu đi đúng đường ở §2.2.
- Giả lập Gemini bằng cách thay `globalThis.fetch` theo URL `generativelanguage.googleapis.com`. Mỗi câu có sẵn câu trả lời giả lập của bộ phân loại và của ReAct. Cách làm này đã có trong `tests/gemini-chain-circuit.test.ts` và `tests/ai-two-step-routing.test.ts`.
- Kiểm **đầu ra có cấu trúc**, không kiểm câu chữ:
  - `mode`, `model`;
  - tên tool trong `toolCalls`;
  - có hay không có thẻ `add_transaction`;
  - số tiền trong `sqlResult` so với dữ liệu mẫu cố định và đồng hồ cố định (15/12/2026 +07:00).
- Cần PostgreSQL thật, nên chạy trong job `postgres-integration`.

**Lớp 2, chạy hằng đêm và sau deploy, với Gemini thật:**
- Gọi production hoặc staging bằng một phiên Dùng thử.
- Chấm theo cùng bộ câu, ghi tỉ lệ đạt.
- Không chặn deploy khi Gemini quá tải, nhưng **báo động** khi tỉ lệ đạt giảm.

**Bộ câu tối thiểu:** 63 câu ở phụ lục §6 của báo cáo đo. Kết quả mong đợi của các câu đang lỗi ghi ở mục "Xong khi" của từng nhóm S1–S3. Các câu đang ĐẠT giữ nguyên làm câu "không được hỏng lại".

### 4.2. Kiểm 3 khoảnh khắc sau mỗi deploy (M04-T07)

- Chạy 3 câu của FR-DEMO-07 và 5 câu khó (#11, #26, #48, #60, #61) trên production sau deploy.
- Kèm bước gọi `/health`. Khi S9 xong, kiểm thêm mã commit đang chạy.
- **Điểm cần thiết kế:** màn Dùng thử có Cloudflare Turnstile. Turnstile chặn trình duyệt tự động (đã gặp khi đo). Có hai cách:
  - Gọi API backend trực tiếp từ CI qua cổng edge, với khóa edge lưu trong GitHub Secrets.
  - Hoặc dùng một khóa bỏ qua Turnstile chỉ cho CI.
  
  Cả hai đều là quyết định bảo mật, **cần chủ dự án chốt**.

### 4.3. Luật trạng thái

- Trong `implementation-plan.md`, chỉ đặt ✅ khi có test **đi qua đường thật** (API qua `buildApp`, hoặc giao diện trên backend thật).
- Test bị tắt phải ghi kèm mã FR và lý do. Nếu tính năng bị gỡ, phải sửa FR trong cùng PR (xem S5, D5).

## 5. Xong khi

- [ ] Có bộ câu thật chạy qua `POST /v2/ai/agent` bằng `buildApp`, trong job `postgres-integration` của CI.
- [ ] Đổi thứ tự hai bộ xử lý ở `app.ts` dòng 479 và 485 làm ít nhất một test hỏng. Đây là cách chứng minh test thật sự đi qua dãy bộ xử lý.
- [ ] Trên mã hiện tại (chưa sửa S1–S3), bộ câu báo **đúng các câu đang lỗi** như báo cáo đo. Test phải đỏ trước khi sửa, xanh sau khi sửa.
- [ ] `ci-cd-production.yml` có bước kiểm sau deploy. Bước này hỏng thì báo động; deploy hỏng thì có cách quay lại.
- [ ] `implementation-plan.md` ghi luật ✅ mới.

## 6. Rủi ro và câu hỏi

- Chạy lớp 2 tốn hạn mức Gemini miễn phí. Chạy 63 câu mỗi đêm có thể đụng giới hạn (D8).
- Cách vượt Turnstile cho CI (mục 4.2) là quyết định bảo mật.
- Lớp 1 dùng câu trả lời Gemini giả lập. Nó **không** đo được Gemini thật hiểu đúng hay không; việc đó là của lớp 2.
