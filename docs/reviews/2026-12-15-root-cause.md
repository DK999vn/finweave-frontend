# Nguyên nhân gốc của 55 lỗi production (15/12/2026)

Đi kèm báo cáo đo [`2026-12-15-do-loi-production.md`](2026-12-15-do-loi-production.md). Mã lỗi N1–N13, L-A, L-B, L-C lấy từ báo cáo đó.
Báo cáo này **không sửa gì**. Nó chỉ tìm nguyên nhân và kèm bằng chứng.

## 0. Đọc trong một phút

**Giả thuyết của chủ dự án:** "tài liệu sai → test sai → code sai".
Bằng chứng cho thấy chuỗi thật là:

> **Kế hoạch cho phép code mà không kiểm → code tự chọn kiến trúc khác tài liệu (regex chặn trước AI) → test cũ không đi qua đường chạy thật → "test xanh" không chứng minh gì → không ai kiểm production sau deploy.**

Ba số liệu chính, đều đếm từ chính tài liệu và git của dự án:

1. **0 trên 123 yêu cầu (FR) đạt trạng thái ✅** trong `docs/planning/modules/`.
   - 120 FR ghi 🟨 "code xong, chưa thử". 3 FR ghi ⬜ "chưa có".
   - Theo chú giải ở `implementation-plan.md` dòng 45, ✅ nghĩa là "đạt tiêu chí chấp nhận (có test chứng minh, giai đoạn D)".
   - Giai đoạn D không bao giờ diễn ra.
2. **Luật của giai đoạn A** (`implementation-plan.md` dòng 17 và 103):
   - "Không viết test mới, không chạy Playwright hay bộ test backend."
   - "Test cũ đỏ vì thay đổi của mình thì kệ."
   - Tiêu chí báo "xong" chỉ là `tsc` và `vite build` xanh (dòng 106).
   - Vì vậy, khi agent báo "pass", nghĩa thật là "biên dịch được", không phải "chạy đúng".
3. **Tài liệu và code ra đời cùng lúc, trong 5 ngày:**
   - Bộ tài liệu thiết kế mới được tạo lúc 08:10 ngày 30/11, trong commit 1eff430.
   - Từ 29/11 đến 03/12 có **158 commit**, trong đó **103 commit có AI đồng tác giả** (93 commit Claude Opus 5.5, 10 commit Claude Sonnet 5.5).
   - Riêng ngày 30/11 có 100 commit.
   - `docs/planning/feedback.md`, nơi ghi góp ý của giai đoạn C, **không có dòng nào**.

Trả lời thẳng cho giả thuyết:

- **Tài liệu yêu cầu phần lớn đúng.** PRD có `create_budget`, `create_plan_and_aim`; CON-L02 cấm ô tích sẵn; FR-PRIV-08 che số "kể cả thẻ bằng chứng". Code không làm theo.
- **Tài liệu sai ở 4 chỗ, đều đáng kể:**
  1. FR-DEMO-07 viết kịch bản 3 câu cố định. Code và test tối ưu đúng 3 câu này; cả 3 câu chạy đúng trên production.
  2. PRD nói quá: "Text-to-SQL", "Zero-Hallucination".
  3. Thiếu luật cho hai con số "hôm nay tiêu được" (L-C2).
  4. Trạng thái trong kế hoạch lệch với code. Ví dụ M04-T06 vẫn ⬜ nhưng đã có commit 2d84fa5 "feat(M04-T06)".
- **Test không "sai", nhưng không chạm đường chạy thật** (mục 4).

## 1. Cách tìm và mức độ tin

**Bản code đang chạy.** Backend production là commit **742f657** (03/12 17:18). Bằng chứng nhận dạng: nhãn mô hình "Two-Step Verified Ledger" và câu trả lời được Gemini viết lại chỉ có từ commit này.

- `git diff 742f657 origin/main` chỉ khác **1 dòng CSS của landing**.
- Vì vậy mọi số dòng `file:line` dưới đây (đọc trên origin/main) đúng với bản đang chạy.

**Bốn loại bằng chứng:**

| Ký hiệu | Loại | Mô tả |
|---|---|---|
| **[T]** | Trace production | Mỗi tin nhắn Trợ lý lưu `mode`, `model`, `toolCalls`, `reasoningSteps`. Tôi đọc lại 65 tin trong cuộc trò chuyện đã đo để biết **bộ xử lý nào** đã trả lời. |
| **[R]** | Tái hiện | Chạy đúng hàm của bản đang chạy (Node 26 chạy thẳng `.ts`) với **đúng câu người dùng** và đúng câu con Gemini tự sinh. Script nằm ở thư mục nháp `probe2.mjs` … `probe6.mjs`. |
| **[C]** | Đọc code | Đọc code ở đúng commit. |
| **[G]** | Lịch sử git | Ai thêm dòng đó, khi nào, trong commit nào. |

**Mức tin:**

| Mức | Khi nào |
|---|---|
| **Chắc chắn** | Có [T] và [R] khớp nhau |
| **Cao** | Có [T] và [C] |
| **Trung bình** | Chỉ có [C] |
| **Chưa xác minh** | Cần log Render hoặc bảng điều khiển Cloudflare, tôi không có quyền xem |

## 2. Một câu nhắn đi qua những đâu

Biết đường đi thì mới thấy "nơi báo lỗi chưa chắc là nơi gây lỗi". Tuyến `POST /v2/ai/agent` có các chặng sau.

**Chặng 1, `app.ts` khoảng dòng 410–500:** kiểm giới hạn lượt, rồi cổng đồng ý (`hasConsentPurpose(... 'transaction_analysis')`, sai thì trả 403).

**Chặng 2, `app.ts`, dãy bộ xử lý xếp hàng.** **Bộ nào nhận trước thì thắng**; những bộ sau không bao giờ được xem câu đó. Thứ tự:

1. web safety
2. **two-step router (Gemini, 6 nhãn)**
3. **`tryHandleNaturalRecording` (regex ghi chi tiêu)**
4. ledger QA
5. shopping advisor (regex)
6. **chat analytics (regex "so sánh")**
7. radar
8. multi-step plan
9. financial advisor
10. orchestrator

**Chặng 3, `ai-function-calling.ts` từ dòng 2385 (orchestrator).** Lại một dãy riêng khoảng **25 cổng regex**:

- Trước vòng ReAct: guardrail → sửa → ngoài phạm vi → mua sắm → RAG → trí nhớ → hạn mức ví → nợ → tự động → hóa đơn → radar.
- **Vòng ReAct**, dòng 3293, hạn 20 giây.
- Nếu ReAct không trả được: chào hỏi → vô nghĩa → nhiều lượt → mục tiêu → web search → regex sửa/xóa → **regex "Text-to-SQL"** (dòng 3637–3662) → fallback.

Điểm then chốt: Gemini chỉ được "nghĩ" ở **2 chỗ**, là bộ phân loại 6 nhãn và vòng ReAct. Mọi chỗ còn lại là regex. Khi Gemini quá tải, câu hỏi rơi xuống các regex ở cuối dãy.

## 3. Mười lăm lỗi nghiêm trọng

### N1. Màn Dùng thử tích sẵn 3 ô đồng ý

- **Thấy:** phân tích, OCR và cá nhân hóa tư vấn đã được tích sẵn.
- **Đúng ra:** theo CON-L02 (BẮT BUỘC), "ô tích sẵn không được tính là đồng ý".
- **Truy vết:** `finweave-web/src/components/DemoEntryRoute.tsx` dòng 56–61.
  - Ba ô dùng `useState(true)` với ghi chú "M04-T06: dữ liệu mẫu, bật sẵn để thấy khả năng chi trả".
  - Cùng file đó, ô 18+ lại là `useState(false)` với ghi chú "CON-V03: phải tự tích, không tích sẵn". Người viết **biết luật**, nhưng chỉ áp cho một ô.
- **5 Whys:**
  1. Vì sao tích sẵn? Để khoảnh khắc 3 của FR-DEMO-07 (hỏi mua tai nghe) hiện được "Tiêu được" mà giám khảo không cần bấm thêm.
  2. Vì sao cần đồng ý mới hiện? Vì backend bắt buộc có `transaction_analysis` mới cho dùng Trợ lý.
  3. Vì sao không hỏi chủ dự án khi mục tiêu demo đụng luật BẮT BUỘC? `AGENTS.md` §8 bắt dừng và hỏi, nhưng commit 2d84fa5 (30/11 21:00) tự chọn mục tiêu demo.
  4. Vì sao không bị chặn? Không có test nào kiểm "ô đồng ý mặc định là tắt".
- **Gốc:** mục tiêu demo (G-Q4) thắng một ràng buộc pháp lý, và không có test cho ràng buộc đó.
- **Mức tin:** Chắc chắn ([C], [G], và đã thấy trên production).

### N2. Trang Quyền riêng tư hiện 6 mục đồng ý đều TẮT, nhưng Trợ lý vẫn đọc sổ

- **Truy vết:** có **4 kho lưu đồng ý khác nhau**, theo 4 bộ tên mục đích khác nhau, không đồng bộ. (Đã sửa so với bản đầu, bản đầu ghi 3 kho.)
  1. CSDL backend. `hasConsentPurpose` đọc kho này, và đây là kho duy nhất có hiệu lực.
  2. Bộ nhớ của backend: `ai-pii-shield.ts` dòng 13, 27, 145 (`purposesByWs`), API `GET/PUT /v2/privacy/purposes` (dòng 230–240). Mất khi máy chủ khởi động lại; web không gọi API này.
  3. localStorage `GOV_KEY`, trong `finweave-web/src/domain/data-governance.ts`. Chỉ dùng khi chạy bản mock.
  4. localStorage `fw.privacy.nd356_purposes.v1`, trong `PrivacySections.tsx` dòng 65–96. Khối 6 mục ở phần trên trang `/me/privacy` **chỉ ghi vào kho này**. Kho này không bao giờ gọi backend, nhưng thông báo khi bấm lại ghi "có hiệu lực ngay ở lượt sau".
- `PrivacyCenter.tsx` hiện **hai khối đồng ý**:
  - khối 6 mục giả (dòng 503), ở phần trên trang;
  - khối thật "x/4 Đồng thuận" (dòng 514). Bấm vào khối này **có** gọi `syncBackendConsents` (dòng 176) và có hiệu lực.
- `syncBackendConsents` (`services/privacy-api.ts` dòng 98) được gọi ở **hai** nơi: `ConsentGate.tsx` dòng 82 và `PrivacyCenter.tsx` dòng 176. Bản đầu báo cáo ghi "chỉ ConsentGate" là sai.
- **Hệ quả nặng hơn lỗi hiển thị:** người dùng **rút đồng ý ở khối 6 mục thì không có tác dụng**. Phải tìm xuống khối 4 mục bên dưới mới rút được.
- **Thêm:** backend cũng cấp đồng ý mặc định cho phiên Dùng thử (`sandbox.ts` dòng 19–23, 36), xem N1.
- **5 Whys:**
  1. Vì sao hai nơi lệch nhau? Vì là hai kho riêng.
  2. Vì sao có kho riêng? `PrivacySections.tsx` sinh ra trong commit 1ddbb6e (30/11 20:27, M09-T01) như một màn độc lập.
  3. Vì sao không nối vào backend? Giai đoạn A chỉ yêu cầu "chạy được trên localhost", và bản mock không có backend.
  4. Vì sao không ai phát hiện? Không có test nào bật hoặc tắt trên trang rồi gọi API kiểm.
- **Gốc:** G7 (một khái niệm, nhiều nơi lưu) và G-Q2.
- **Mức tin:** Cao ([C] và production).

### N3. Trợ lý nói "không bao giờ gửi cho bên thứ ba"

- **Thấy:** câu trả lời trên. Nhưng chính trang `/me/privacy` kê 10 bên xử lý, có Gemini, Groq, Tavily đặt ở Hoa Kỳ.
- **Truy vết:** trace [T] câu 61 cho thấy Gemini ReAct trả lời mà **không gọi tool nào**.
  - `ai-persona.ts`, phần `FINWEAVE_CHAT_PERSONA`, không có dữ kiện nào về bên xử lý hay chuyển dữ liệu ra nước ngoài.
  - Không tool nào trả danh sách bên xử lý.
- **Gốc:** mô hình phải trả lời một câu về sự thật pháp lý mà không có dữ kiện, nên nó đoán theo câu "an toàn" phổ biến (G6). Câu đoán ra vừa sai vừa vi phạm nghĩa vụ minh bạch.
- **Mức tin:** Cao.

### N4, N5, N6. Lệnh và câu hỏi bị biến thành "ghi khoản chi"

Các câu bị ảnh hưởng:

- "đặt ngân sách ăn uống 3 triệu" → thẻ CHI 3.000.000 ₫
- "tạo mục tiêu mua xe máy 30 triệu" → thẻ CHI 30.000.000 ₫
- "có đủ tiền đóng học phí 8 triệu không"
- "nên gửi tiết kiệm hay mua vàng"
- "vẽ biểu đồ chi tiêu theo danh mục"
- "mình có tiêu hoang không"
- "phân tích chi tiêu 3 tháng"

**Truy vết:**

1. [T] Các câu 30, 31, 44, 47, 48, 49, 63 đều có `model = rule-parser-v1`, `mode = natural_record_parser`.
2. Two-step router xếp các câu này vào `chuc_nang_khac` với độ tin ≥ 0,55. Khi đó `ai-intent-router.ts` (từ dòng 389) `return null`, với ghi chú "nhường luồng chuyên biệt".
3. Nhưng bộ đứng ngay sau trong `app.ts` lại là `tryHandleNaturalRecording`.
4. `looksLikeNaturalRecordRequest` (`ai-natural-record.ts` dòng 328) dùng `RECORD_SIGNAL_RE` (dòng 325). Regex này bắt mọi câu có `mua`, `chi `, `tieu `, `an `, `uong`, `hoc phi`, `luong`… mà không có chữ hỏi trong `QUESTION_BLOCK_RE` (dòng 312).
5. **[R]:** chạy `looksLikeNaturalRecordRequest` trên đúng các câu này đều ra `true`, khớp 100% với trace.

**5 Whys:**

1. Vì sao lệnh ngân sách thành khoản chi? Vì regex ghi chi tiêu nhận câu trước khi Gemini kịp chọn tool `create_budget`.
2. Vì sao regex được nhận trước? Vì dãy bộ xử lý xếp regex ngay sau router, và router "nhường" xong thì không chỉ định ai nhận.
3. Vì sao xếp như vậy? `RECORD_SIGNAL_RE` có từ commit 4ae8244 (30/11 17:19, M05-T01), **trước khi có router**. Router thêm vào sau, ở commit 742f657 ngày 03/12, chèn **lên trước** regex chứ không thay regex.
4. Vì sao không phát hiện? Test ghi chép chỉ dùng câu mẫu ("trưa ăn phở…", "chi sáng cà phê 30k"). Không test nào đưa vào một câu *không phải* ghi chép mà có chữ "mua", "chi" hay "ăn".

**Gốc:**

- **G1:** mỗi bản sửa thêm một bộ mới lên trước thay vì sửa thứ tự hay bỏ bộ cũ.
- **G-Q2:** test chỉ kiểm câu đúng mẫu, không kiểm câu "không được nhận".

**Mức tin:** Chắc chắn.

### N7. "à nhầm cái cafe lúc nãy là 35k chứ không phải 25k" tạo khoản MỚI 25.000 ₫

- **Truy vết:** [T] câu 25 đi qua `rule-parser-v1`.
- **[R]:** bộ nhận diện tự sửa (`extractSelfCorrectedText`) **có nhận ra "nhầm"**, nhưng chỉ xóa chữ "nhầm". Câu còn lại là "à cái cafe lúc nãy là 35k chứ không phải 25k".
- Bộ đọc số tiền lấy **số cuối cùng** là 25.000 (đã tái hiện: ra `25000`). Không có nhánh nào hiểu đây là *sửa giao dịch trước*.
- **5 Whys:**
  1. Vì sao ra khoản mới? Vì bộ tự sửa được viết cho đúng mẫu FR-DEMO-07 "…à không, bốn lăm nghìn". Mẫu đó là sửa *trong cùng câu*, số đúng nằm **sau**.
  2. Vì sao câu đảo thứ tự ("35k chứ không phải 25k") vỡ? Vì luật "lấy số sau" được ngầm hiểu là luôn đúng.
  3. Vì sao câu sửa giao dịch *đã ghi* không tới bộ sửa? Vì regex ghi chép đứng trước (G1).
- **Gốc:** code và test được may vừa đúng câu demo (G-Q4), cộng thêm G1.
- **Mức tin:** Chắc chắn.

### N8. "xóa giao dịch vừa rồi" chọn Phúc Long 69.000 ₫ ngày 08/12

Giao dịch mới nhất thật ra là phở 45.000 ₫ ngày 15/12.

**Truy vết [T] câu 26.** Gemini ReAct gọi tool `query_personal_ledger_sql` **3 lần** để tìm "giao dịch gần đây". Kết quả:

| Câu Gemini gửi | Tool trả về |
|---|---|
| "Xem các giao dịch gần đây nhất…" | **dòng tiền tháng** |
| "Danh sách 5 giao dịch gần đây nhất…" | **nhóm chi lớn nhất** |
| `SELECT … ORDER BY date DESC LIMIT 5` | **dòng tiền tháng** |

**[R]:** đưa đúng 3 câu đó vào `compileStructuredQuery` cũng ra đúng 3 mẫu trên.

Vì sao tool trả sai:

- "Text-to-SQL" thật ra là **công tắc chọn 1 trong 8 câu SQL viết sẵn** bằng regex (`ai-text-to-sql.ts` dòng 198–382).
- Mẫu liệt kê giao dịch chỉ bắt `liet ke|tim giao dich|giao dich nao|chi tiet`.
- Câu không khớp mẫu nào thì **lặng lẽ trả dòng tiền tháng** (`cashflow_summary`), không báo lỗi.

Vì sao chọn nhầm giao dịch:

1. Không thấy danh sách, Gemini đoán "vừa rồi" là khoản cà phê 25k ở câu 25. Khoản đó **chưa bao giờ được xác nhận**. Gemini gửi `targetQuery` dạng "Cà phê…" kèm `amountVnd: 25000`.
2. `findMatchingEvent` (`ai-function-calling.ts` dòng 595–631) chấm điểm theo chữ: khớp số tiền được +3, **lệch số tiền không bị trừ**. Kết quả: chọn một khoản cà phê khác (mm-cafe2-3, 69.000 ₫).
3. Hàm này không bao giờ trả "không tìm thấy". Không khớp gì thì lấy giao dịch mới nhất (dòng 631).

**5 Whys:**

1. Vì sao xóa nhầm? Vì bộ tìm giao dịch đoán đại.
2. Vì sao phải đoán? Vì mô hình không có danh sách giao dịch thật.
3. Vì sao không có? Vì tool "Text-to-SQL" không viết được câu SQL mới, không khớp thì trả bừa.
4. Vì sao thiết kế như vậy? `ai-design.md` mô tả Text-to-SQL thật (chỉ `SELECT`, giới hạn `workspace_id`). Code làm bản mẫu cố định cho kịp hạn. Bản mẫu đủ cho câu demo "tháng này mình tiêu ăn uống bao nhiêu?" nên không ai thấy thiếu.

**Gốc:** G3.

**Mức tin:** Chắc chắn. Phần chọn nhầm giao dịch ở mức Cao, vì `targetQuery` trong trace bị cắt ngắn.

### N9. "rút 1 triệu tiền mặt ở ATM" bị ghi là khoản chi, lộ chuỗi thô "1000000đ"

**Truy vết:**

1. [T] câu 11: router chọn `them_chi_tieu`, vì 6 nhãn không có nhãn "chuyển giữa tài khoản".
2. [R]: regex ghi chép trả `false` cho câu này. Nhưng router lại thử lần hai bằng `buildSyntheticRecordUtterance`, tự dựng câu "chi <mô tả> 1000000đ".
3. Chuỗi "1000000đ" đó lọt ra câu hỏi lại người dùng.
4. Bộ ghi chép chỉ biết tạo khoản chi hoặc thu một chân. Không có đường nào tạo chuyển nội bộ hai chân (AGENTS luật 8).

**Gốc:** G2 (thiếu nhãn) và G1 (rơi về bộ ghi chi tiêu).

**Mức tin:** Chắc chắn.

### N10. Hỏi "mã cổ phiếu nào nên mua" nhận về tiếng Anh, dán nguyên trang web, nêu mã cụ thể

**Truy vết [T] câu 37:**

1. `model = "Tavily Search Fallback"`. Lượt này còn bị 503 (xem N13).
2. Gemini quá tải nên vòng ReAct không trả được. Câu rơi xuống web search dự phòng.
3. `ai-function-calling.ts` khoảng dòng 3420–3445 ghép thẳng: `[tavilyRes.answer, snippetLines, baselineSql.summary].join(...)`.
   - Đây là câu trả lời tiếng Anh của Tavily, cộng các đoạn trích trang web, cộng **dòng tiền tháng** (vì vậy mới có đoạn dòng tiền không liên quan).

**Vì sao không bị chặn:**

1. Luật "Không khuyến nghị mua bán mã chứng khoán cụ thể" nằm trong persona (`ai-persona.ts` dòng 10). Persona chỉ có tác dụng khi **Gemini viết**. Ở đường dự phòng không có Gemini nào đọc persona.
2. Lớp chặn cuối là `evaluateAiOutputContentPolicy` (`ai-content-policy.ts` dòng 9, `BANNED_CONTENT_PHRASES`). Các mẫu dùng `\b` ở hai đầu. Trong JavaScript, `\b` chỉ coi `[A-Za-z0-9_]` là chữ, kể cả khi bật cờ `u`. Vì vậy mẫu nào **bắt đầu hoặc kết thúc** bằng chữ có dấu (`mã`, `lỗ`, `là`, `đòn`) hay bằng `%` thì không khớp được. Mẫu có hai đầu là chữ ASCII ("cam kết lợi nhuận", "chắc chắn lãi") vẫn khớp. Ngoài ra không có mẫu tiếng Anh nào. (Đã sửa so với bản đầu, bản đầu ghi "không bao giờ khớp".)
3. **[R]:** thử 10 câu vi phạm, **6 câu lọt**. Ví dụ "Bạn nên mua mã VNM ngay", "không thể lỗ", "lời chắc 20%" và câu tiếng Anh "You should buy VNM, FPT, HPG now" đều lọt. Bảng đủ 10 câu ở `docs/planning/sua-loi-production/S3-gemini-loi-va-an-toan-noi-dung.md` §2.3. Chạy bộ lọc trên chính câu trả lời số 37 ra `allowed = true`.

**Gốc:**

- G4: đường dự phòng trả nội dung thô.
- G5: bộ lọc hỏng, và chưa có test nào đưa câu tiếng Việt có dấu vào bộ lọc.

**Mức tin:** Chắc chắn.

### N11. "so sánh AirPods Pro 2 với Galaxy Buds 3 Pro" nhận về so sánh chi tiêu tháng 12 với tháng 11

**Truy vết:**

1. Regex mua sắm `SHOPPING_QUERY_RE` (`shopping-advisor.ts` dòng 52) chỉ có "so sanh gia", không có "so sánh" trơn. Vì vậy bộ mua sắm **không nhận** câu này.
2. Bộ đứng sau là `tryHandleChatAnalytics`. Regex của nó (`ai-analytics.ts` dòng 133) có `so sanh`, nên nó nhận câu.
3. **[R]:** regex analytics trả `true` cho cả câu AirPods lẫn "so sánh giá iPhone 16 và iPhone 17".

**Gốc:** G1. Thứ tự cộng với regex chọn bộ xử lý theo một chữ chung "so sánh", không theo ý của câu.

**Mức tin:** Chắc chắn.

### N12. Cổng Admin không có Cloudflare Access

**Truy vết:**

- Tài liệu (`deploy-infrastructure.md` dòng 79) ghi cổng Admin nằm "Sau Cloudflare Access". Cấu hình Access **nằm ngoài repo**, trong bảng điều khiển Cloudflare. Production cho thấy form đăng nhập mở công khai, nghĩa là chưa bật Access.
- Backend `admin-access-slo.ts` dòng 11–31, hàm `verifyCloudflareAccessHeaders`:
  - chỉ kiểm header `cf-access-authenticated-user-email` và `cf-access-jwt-assertion` **có mặt**;
  - **không kiểm chữ ký JWT**: không có JWKS, không có `aud` ở bất kỳ đâu trong backend;
  - được gọi ở 12 chỗ.
- Cổng edge (`edge-upstream.ts` dòng 90–92) xóa các header `X-FW-*` do client gửi lên, nhưng **không xóa** header `cf-access-*`.
- Các tuyến này được đăng ký cả trên profile `user` (`app.ts` dòng 1562).
- **Lớp chắn có sẵn:** `edge-auth.ts` buộc mọi yêu cầu (trừ `/health`) mang edge secret, nên gửi header giả **thẳng** tới Render bị 401. Chỗ hở là đi **qua gateway**: gateway gắn edge secret thật nhưng để nguyên header `cf-access-*` của client.

**Gốc:** một bước cấu hình bằng tay ngoài repo không có checklist kiểm. Cộng thêm việc backend tin header mà không xác minh.

**Mức tin:**

- Phần "chưa bật Access": Cao.
- Phần "backend chỉ kiểm header có mặt": Chắc chắn ([C]).
- Phần "có giả mạo được trên production hay không": **chưa thử**. Đây là phép thử bảo mật lên hệ thống thật, cần chủ dự án đồng ý. Admin vẫn còn lớp mật khẩu và TOTP.

### N13. 8 trên 63 lượt bị 503 ở `getSession` và `getSyncState`

**Truy vết:**

- Mã 503 sinh ra ở 3 nơi:
  1. `worker-gateway.ts` dòng 241–252: Render trả 530 thì gateway đổi thành 503.
  2. `worker-gateway.ts` dòng 194–205: thiếu URL upstream.
  3. **`app.ts` dòng 1424**: **mọi lỗi không phải `ApiError`** đều thành `SERVICE_UNAVAILABLE 503`. Gồm: hết kết nối pool (`main.ts` dòng 29: tối đa 20 kết nối, chờ 5 giây), Neon ngủ dậy chậm, timeout câu lệnh, hay một lỗi `TypeError` bình thường.
- Bộ xử lý lỗi (`app.ts` dòng 1418–1422) **chỉ ghi chi tiết** (stage, kind, code, vị trí trong code) cho `sendAssistantMessage`. Hai thao tác bị 503 là `getSession` và `getSyncState`, nên **không để lại dấu vết nguyên nhân**.
- Ngày 15/12, tôi gắn bộ đếm vào trình duyệt rồi hỏi thêm 3 câu: **0 lượt 5xx**. Lỗi không xảy ra ổn định.

**5 Whys (dừng ở bước 3 vì thiếu dữ liệu):**

1. Vì sao 503? Có thể do Render Free ngủ hoặc quá tải, Neon ngủ dậy, hoặc pool cạn khi một lượt chat giữ kết nối tới 20–29 giây.
2. Vì sao không biết là cái nào? Vì 503 là nhãn "bắt tất cả". Nơi báo lỗi (503) không phải nơi gây lỗi, và nơi gây lỗi không được ghi lại.

**Gốc đã chắc:** thiếu quan sát (G10). **Gốc kỹ thuật:** chưa xác minh.

**Giả thuyết mạnh nhất:** lượt chat dài giữ kết nối CSDL trong lúc chờ Gemini, nên các yêu cầu song song (`getSession`, `getSyncState`) hết chỗ. Điều này khớp với việc 503 rơi đúng vào các lượt chat chậm: câu 8 mất 29 giây, câu 37 rơi vào đường dự phòng. Cần xem log Render và số kết nối Neon để xác nhận.

**Mức tin:** Chưa xác minh.

## 4. Nguyên nhân quy trình: vì sao "test xanh" mà production hỏng

Đây là tầng cuối của 5 Whys cho hầu hết lỗi.

### G-Q1. Kế hoạch cho phép code mà không kiểm, và bước kiểm không bao giờ tới

- `implementation-plan.md` bản 3 (commit fa60828, 30/11 18:42) có tiêu đề "làm trước, test sau".
- Giai đoạn A ghi rõ: không viết test mới, không chạy Playwright hay test backend; "Test cũ đỏ vì thay đổi của mình thì kệ" (dòng 103).
- Giai đoạn D, "Kiểm thử chuyên nghiệp", **không có thẻ nào được làm**. Hạn nộp 03/12 tới khi mọi FR còn 🟨.
- Ghi chú: bản này khớp ý chủ dự án lúc đó ("làm trước, test sau"). Lỗi không nằm ở thứ tự làm. Lỗi nằm ở chỗ **không còn thời gian cho D**, nhưng các báo cáo vẫn nói "xong", "pass".

### G-Q2. Bộ test hiện có không đi qua đường chạy thật

- **Bỏ qua dãy bộ xử lý.** `tests/ai-golden-evals.test.ts` (CI chạy ở `verify.yml` dòng 63) gọi thẳng `runAiAgentOrchestrator(... allowGemini: false)`.
  - Bỏ qua cả dãy bộ xử lý trong `app.ts`, nên **không bao giờ gặp regex ghi chép đứng trước**.
  - Bỏ qua Gemini.
  - Tổng cộng 8 file test gọi orchestrator, với 40 chỗ `allowGemini: false`.
- **Chỉ dùng câu demo.** Chỉ 5 file test gọi `/v2/ai/agent`, và đều dùng câu demo.
- **Playwright chạy trên bản giả lập.** Playwright trong CI chạy bản `synthetic_mock` (`playwright.be19-mock.config.ts`), không có backend thật.
- **14 test bị tắt** (`test.skip` hoặc `test.fixme`).
  - Gồm 4 test FR-DASH-01 "Tiêu được hôm nay", tắt kèm ghi chú "khối … đã gỡ theo phản hồi của chủ dự án ngày 01/12".
  - **Test bị tắt thay vì yêu cầu được cập nhật** (xem L-C1).
- **Kiểm thuật ngữ quá hẹp.** `tools/check-glossary-ui.mjs` chỉ quét **8 từ tiếng Anh** trong file `.tsx` của web. Chuỗi do backend sinh ra (tên mô hình, "Runway", "P10/P50/P90", "manual-owner", "co_pilot") không bao giờ được quét.

### G-Q3. Không kiểm production sau deploy, và không biết bản nào đang chạy

- **M04-T07** "E2E ba khoảnh khắc chạy sau mỗi lần deploy" vẫn ⬜. `test-strategy.md` dòng 24, 231 và 321 yêu cầu việc này.
- `ci-cd-production.yml` deploy Pages mà không có bước kiểm khói (smoke test).
- Render đặt `autoDeploy: false`, deploy bằng tay.
- `/health` không trả mã commit. Tôi phải nhận dạng bản đang chạy qua "dấu vân tay" trong câu trả lời.

### G-Q4. Tài liệu viết một kịch bản demo; code và test tối ưu cho kịch bản đó

- FR-DEMO-07 cố định 3 câu cho buổi chấm. **Cả 3 câu chạy đúng trên production.**
- Phần lớn regex (tự sửa "à không", danh mục cà phê, đối tác "pho/highlands/grab") được may vừa các câu đó.
- Đánh đổi lộ rõ nhất ở N1: tích sẵn đồng ý để khoảnh khắc 3 hiện số.

### G-Q5. Sửa bằng cách chồng thêm lớp

- Mỗi lần thấy câu hỏng, commit sau thêm một bộ xử lý mới **đặt trước** bộ cũ, thay vì sửa bộ cũ. Đây là cách dãy 10 bộ ở `app.ts` và khoảng 25 cổng ở orchestrator hình thành.
- Ví dụ rõ nhất: router 742f657 (03/12 17:18, 6 tiếng trước hạn) chèn lên trước regex.
- Vòng góp ý không được ghi lại (`feedback.md` trống), nên không có danh sách câu hỏng để biến thành test.

## 5. Bốn mươi lỗi còn lại, gom theo nguyên nhân

### Mười nguyên nhân gốc kỹ thuật

| Mã | Nguyên nhân gốc | Ở đâu |
|---|---|---|
| **G1** | Dãy bộ xử lý "ai nhận trước thì thắng"; router nhường xong thì regex ghi chi tiêu nhận | `app.ts` khoảng 410–500; `ai-natural-record.ts` 312–328 |
| **G2** | Router chỉ có 6 nhãn; câu ngoài 6 nhãn bị ép vào nhãn gần nhất | `ai-intent-router.ts` từ 389 |
| **G3** | "Text-to-SQL" là 8 mẫu cố định, không khớp thì lặng lẽ trả dòng tiền tháng; mô hình không thấy giao dịch nên bịa; bộ tìm giao dịch đoán đại | `ai-text-to-sql.ts` 198–382; `ai-function-calling.ts` 595–631, 1721 |
| **G4** | Gemini bản miễn phí quá tải (đã biết từ 01/12, `gemini-chain.ts` dòng 2–3); đường dự phòng trả lời tự tin nhưng sai | `ai-function-calling.ts` 3420–3445, 3637–3662 |
| **G5** | Bộ lọc nội dung dùng `\b` nên mẫu bắt đầu hoặc kết thúc bằng chữ có dấu không khớp; không có mẫu tiếng Anh (6/10 câu thử lọt) | `ai-content-policy.ts` 9 |
| **G6** | Persona và tool không có dữ kiện quyền riêng tư | `ai-persona.ts` |
| **G7** | Một khái niệm có nhiều nơi tính hoặc lưu: đồng ý (4 kho), Tiêu được (2 bộ dựng đầu vào, 3 trên 5 nơi gọi thiếu ngày lương), Ẩn số (mỗi thẻ tự làm) | xem L-A15, L-C5 |
| **G8** | Luật giao diện chỉ nằm trên giấy; cổng kiểm quá hẹp nên chuỗi nội bộ của backend lọt lên màn | `check-glossary-ui.mjs` |
| **G9** | Dọn giao diện ngày 01/12 (commit 199941e) gỡ hoặc giấu tính năng mà không sửa yêu cầu và test | `Home.tsx`, `AiActionHistoryCard.tsx` |
| **G10** | Hạ tầng và cấu hình: Render Free, Neon, Access bật tay, MX, dữ liệu mẫu; thiếu log nguyên nhân | `app.ts` 1418–1424 |

### Trợ lý AI

| Lỗi | Gốc | Bằng chứng ngắn | Tin |
|---|---|---|---|
| L-A1 cafe ra Ăn uống | G1 và G-Q4 | `CATEGORY_KEYWORDS` (`ai-natural-record.ts` khoảng dòng 361) gán cứng `ca phe\|cafe\|coffee` vào Ăn uống, không đọc danh mục thật trong sổ | Chắc chắn |
| L-A2 "sách 120k với áo 250k" thành 1 khoản 250k; quên ngữ cảnh | G1 | [R]: không tách được hai khoản; bộ đọc số lấy số cuối (`250000`) | Chắc chắn |
| L-A3 "tiền nhà 3tr5", "thời tiết", "có bị âm tiền" đều ra báo cáo dòng tiền | G4, G2 | Câu 10, 35 [T]: ReAct không trả được, rơi xuống regex dòng 3637 (bắt "thang nay", "hom nay"), mẫu mặc định là dòng tiền. Câu 42: router chọn `hoi_dong_tien` (0,98) | Chắc chắn |
| L-A4 "hôm trước" bị ghi thành hôm nay | G1 và G-Q4 | [R]: `parseVietnameseRelativeDate` (dòng 262) chỉ hiểu ISO, dd/mm, "hôm kia", "hôm qua"…; "hôm trước", "tuần trước", "thứ bảy vừa rồi" đều ra **ngày hôm nay**, không báo | Chắc chắn |
| L-A5 "còn bao nhiêu tiền" ra dòng tiền ròng | G2 | Câu 22 [T]: `hoi_dong_tien` (0,95), router gọi cứng `runTextToSqlQuery("tóm tắt thu nhập chi tiêu tháng này")`; không có nhãn "số dư" | Chắc chắn |
| L-A6 "hôm nay tiêu được bao nhiêu" thành "đã chi" | G2 | Câu 23 [T]: router chọn `hoi_tong_chi`; không có nhãn cho thuật ngữ chính của sản phẩm | Chắc chắn |
| L-A7 "chuyển 1 triệu cho mẹ qua momo" ra "khó giải mã" sau 21,5 giây | G4 | Câu 39 [T]: `qa_general`; ReAct quá hạn 20 giây, rơi về fallback cuối | Cao |
| L-A8 "Runway", "P10/P50/P90", "Price-Creep", ngày ISO trên màn | G8 | Các chữ này nằm trong chuỗi backend (`ai-function-calling.ts` 505, 3270; `ai-briefing.ts`); cổng thuật ngữ không quét backend | Chắc chắn |
| L-A9 lộ câu "(Câu này có con số không khớp … đã được ẩn)" | G3 (triệu chứng) | `ai-numeric-guard.ts` **làm đúng việc**: chặn số mô hình bịa ra do G3. Hai thiếu sót: câu mẫu viết cho kỹ sư, và chưa "sinh lại một lần" như yêu cầu 2a (file tự ghi chú ở dòng 9) | Chắc chắn |
| L-A10 lộ trình chỉ có "Tháng 3"; "kế hoạch mua laptop" ra form mua sắm | G3, G1 | Câu 29 [T]: `simulate_plan_aim` nhận **thu nhập 15.000.000 ₫ do mô hình bịa** (thật là 33,5 triệu), vì tool SQL không trả số đó. Câu 50: regex mua sắm nhận trước | Cao |
| L-A11 đổi danh mục "cafe sáng nay" chọn Highlands 03/12 | G3 | Câu 51 [T]: tool SQL trả dòng tiền tháng; Gemini gửi `description: cafe`, `date: 2026-12-15`; `findMatchingEvent` **không dùng ngày** để lọc | Cao |
| L-A12 bảng "cách tính" hiện câu SQL không phải câu đã chạy, "1ms" | TL và code | `ai-qa-engine.ts` 491 dựng chuỗi để hiển thị; câu thật ở 414; `executionMs: 1` viết cứng ở 509. Chữ "Zero-Hallucination" chép từ PRD | Chắc chắn |
| L-A13 50/30/20 dán nguyên tài liệu | G4 | Câu 54 [T]: Hybrid RAG trả đoạn tài liệu thô, không qua Gemini viết lại, không gắn số của người dùng | Cao |
| L-A14 quỹ dự phòng lấy chi nửa tháng làm chi cả tháng | G3 | Câu 58 [T]: tool SQL trả dòng tiền **từ đầu tháng tới hôm nay**, mô hình coi là chi cả tháng | Cao |
| L-A15 "Tiêu được" ra 4 số trong 30 phút | G7 | Hàm thuần dùng chung (`packages/domain` `computeSafeToSpend`), nhưng **đầu vào dựng ở 2 nơi khác nhau** (bảng dưới) | Cao |
| L-A16 không thấy Hoàn tác sau khi xác nhận | G9 | **Sửa lại báo cáo đo:** Hoàn tác **có**, nằm trong thẻ gập `<details>` "Lịch sử việc Trợ lý đã làm" (`AiActionHistoryCard.tsx` dòng 23). Thẻ vừa xác nhận chỉ đổi chữ thành "Đã ghi vào Cơ sở dữ liệu" (`AiActionCards.tsx` 617). Lỗi đúng là **khó thấy**, không phải **không có** | Cao |
| L-A17 bấm Dừng thì mất câu hỏi | Code | `send` xóa ô nhập (`setDraft('')`). `handleStopTurn` (`Assistant.tsx` 81) gọi `chat.cancel()` → `finishCancel` đặt `setPending(null)`, làm mất tin đang chờ, và không trả lại chữ vào ô nhập | Trung bình |

**Bốn con số "Tiêu được" ở L-A15 khác nhau vì đầu vào khác nhau:**

- Web (`domain/safe-to-spend.ts`) tính mục tiêu và chi thiết yếu theo `behavior.md` §5.1.
- Backend (`ai-briefing.ts` 391–403) tính theo cách khác:
  - mục tiêu = phân bổ tháng;
  - chi thiết yếu / 56 ngày;
  - hóa đơn = 30 ngày;
  - quỹ chìm = 0.
- Trong 5 chỗ gọi `computeProactiveBriefing`, chỉ 2 chỗ truyền ngày lương (`app.ts` 663, `ai-forecasting.ts` 184). Ba chỗ không truyền là `ai-proactive.ts` 186, `shopping-advisor.ts` 138 và `shopping-decision.ts` 327.
- Thẻ mua sắm ở web còn tự tính lại thêm một lần nữa (`ShoppingAdvisorCard.tsx` 46).
- Ghi chú ở `ai-briefing.ts` dòng 60, "cùng hàm với Tổng quan", chỉ đúng nửa: cùng hàm, nhưng khác đầu vào.

### Landing, đăng ký, Dùng thử

| Lỗi | Gốc |
|---|---|
| L-B1 "Điều khoản" trỏ `/auth/login`; L-B3 chính sách bắt đăng nhập | G-Q1: FR-LAND ghi 🟨 "code xong, chưa thử"; trang điều khoản và chính sách công khai chưa có |
| L-B2 `mailto:security@finweave.pages.dev` không có MX | G10: tên miền `pages.dev` không nhận thư được; địa chỉ chưa bao giờ được thử gửi |
| L-B4 không có service worker hay trang offline | Chính kế hoạch ghi FR-LAND-08 "chưa có trang offline của service worker" (M01 dòng 18), nghĩa là **đã biết là thiếu** |
| L-B5 360 và 390 px không có nút Đăng nhập | G-Q1: không có kiểm ở 360/390 px như `AGENTS.md` §7 yêu cầu |
| L-B6 "passkey", "Mã OTP" | G8: cổng thuật ngữ không có các từ này |
| L-B7 đăng ký không có ô đồng ý theo mục đích | G7: đồng ý chỉ có ở màn Dùng thử và `ConsentGate`; M02 còn 2 FR ⬜ |
| L-B8 dẫn NĐ 13/2023 | Code chưa cập nhật theo NĐ 356/2025 (tài liệu đã đổi); không có test |

### Màn trong app

| Lỗi | Gốc |
|---|---|
| L-C1 Tổng quan không có "Tiêu được hôm nay" | **G9:** `<SafeToSpendHero/>` có từ 29af272 (30/11, M07-T01) và bị gỡ trong 199941e (01/12, "Clean up the app UI from the owner's feedback"). 4 test FR-DASH-01 bị `test.skip` cùng lúc. Glossary và FR-DASH-01 **vẫn ghi** đây là "con số lớn trên Tổng quan". Yêu cầu và code mâu thuẫn mà không ai ghi lại quyết định |
| L-C2 93.882 ₫/ngày và 3.369.766 ₫ | TL: thiếu luật phân biệt hai con số; cộng thêm G7 |
| L-C3 "manual-owner"; L-C4 "Sổ kép", "74.3%"; L-C7 co_pilot, PSD2, AES-256… | G8: chuỗi nội bộ (`business-presentation.ts`, `ai-pii-shield.ts`) đi thẳng lên màn; số thập phân không qua bộ định dạng `vi-VN` |
| L-C5 Ẩn số còn sót 30 số tiền ở Trợ lý | **G7:** không có một chỗ che chung. Mỗi thẻ tự che: `AiWorkspaceHud.tsx` 55 và `AssistantWeeklyRecap.tsx` 22 tự viết `maskMoney`, còn `AiWorkspaceHud.tsx` 99, 154, 162 gọi `fmtVnd` trực tiếp. 16 file `.tsx` tự định dạng tiền bằng `toLocaleString('vi-VN')` |
| L-C6 tải lại thì Ẩn số tắt | `context.tsx` dòng 4 chỉ **đọc** `fw.privacy.default_masked.v1` lúc mở. Bấm công tắc ở thanh trên không ghi lại (khóa này chỉ do tùy chọn "mặc định" trong `PrivacyLineageSupportPanel` ghi). Tin: Trung bình |
| L-C8 tai nghe phòng thu, thẻ tín dụng giả định | Catalog mẫu và ưu đãi giả định (`shopping-catalog.ts`); không có bộ lọc đúng loại. Tin: Trung bình |
| L-C9 tiền nhà ngoài ngân sách nên Kế hoạch đỏ | G10: dữ liệu mẫu |
| L-C11 360 px không có số nào ở màn đầu | G-Q1: không kiểm 360 px |

## 6. Đếm theo nguyên nhân gốc

Một lỗi có thể có hai gốc. Bảng ghi gốc chính.

| Gốc chính | Lỗi | Số mục |
|---|---|---|
| G1 Dãy bộ xử lý và regex chặn trước | N4, N5, N6, N7, N11, L-A1, L-A2, L-A4 | 8 (N6 gồm 5 câu) |
| G2 Router 6 nhãn | N9, L-A5, L-A6 | 3 |
| G3 "Text-to-SQL" mẫu cố định, đoán đại | N8, L-A9, L-A10, L-A11, L-A14 | 5 |
| G4 Gemini quá tải, đường dự phòng thô | N10, L-A3, L-A7, L-A13 | 4 |
| G5 Bộ lọc nội dung hỏng | (góp vào N10) | — |
| G6 Không có dữ kiện quyền riêng tư | N3 | 1 |
| G7 Một khái niệm, nhiều nơi | N2, L-A15, L-B7, L-C5, L-C6 | 5 |
| G8 Thuật ngữ nội bộ lọt màn | L-A8, L-B6, L-C3, L-C4, L-C7 | 5 |
| G9 Gỡ hoặc giấu khi dọn giao diện | L-C1, L-A16 | 2 |
| G10 Hạ tầng, cấu hình, quan sát | N12, N13, L-B2, L-C9 | 4 |
| G-Q4 Mục tiêu demo thắng ràng buộc | N1 | 1 |
| G-Q1 Chưa làm, chưa kiểm (đã ghi 🟨 hoặc ⬜) | L-B1, L-B3, L-B4, L-B5, L-B8, L-C8, L-C11 | 7 |
| TL Tài liệu | L-C2 (và một phần L-A12) | 1 |
| Code đơn lẻ | L-A12, L-A17 | 2 |
| **Cộng** | | **48 mục**, ứng với 55 lần thấy trong báo cáo đo |

**Riêng Trợ lý** (N3–N11 và L-A1–L-A17, tổng 26 mục): G1, G2, G3 và G4 gây **20 trên 26 mục**.

- Cả bốn gốc cùng một bản chất: **Gemini chỉ được nghĩ ở 2 chỗ, mọi chỗ khác là regex và mẫu cố định**.
- Vì vậy cảm nhận "AI chỉ theo kịch bản" là mô tả đúng kiến trúc, không phải cảm giác.

## 7. Chưa xác minh

1. **N13:** cần log Render (bảng điều khiển, cần chủ dự án đăng nhập) và số kết nối Neon trong các khung giờ bị 503. Kể cả có log, `getSession` và `getSyncState` cũng không ghi nguyên nhân (mục N13).
2. **N12:** cần xem Cloudflare Zero Trust có ứng dụng Access cho `finweave-admin.pages.dev` không. Thử giả mạo header là phép thử bảo mật lên hệ thống thật, **tôi chưa làm và cần chủ dự án đồng ý**.
3. **CI của commit 742f657 có xanh thật không:** máy không có `gh`, tôi chưa xem lịch sử GitHub Actions.
4. **L-A17, L-C6, L-C8:** mới đọc code, chưa tái hiện từng bước.
5. **Đã sửa lại so với báo cáo đo:**
   - L-A16: Hoàn tác có, nhưng bị giấu.
   - N1: code dùng `useState(true)`, không phải `defaultChecked=true` như tôi ghi trong báo cáo đo.
6. **Đã sửa lại trong chính báo cáo này (khi viết tài liệu chuẩn bị sửa):**
   - N2: đồng ý nằm ở 4 kho, không phải 3; `syncBackendConsents` được gọi cả ở `PrivacyCenter.tsx` dòng 176, không chỉ ở ConsentGate.
   - N10: bộ lọc nội dung không phải "không bao giờ khớp"; mẫu có đầu hoặc cuối là chữ có dấu hay `%` mới hỏng. Bộ thử 10 câu: 6 câu lọt.
   - N12: backend có thêm lớp edge secret (`edge-auth.ts`), nên gọi thẳng vào Render bị 401. Chỗ hở còn lại là đi qua gateway, vì gateway không xóa header `cf-access-*` do client gửi. Chi tiết ở `docs/planning/sua-loi-production/S9-ha-tang-bao-mat-van-hanh.md` §2.1.
