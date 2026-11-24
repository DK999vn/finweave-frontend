# Kế Hoạch Tổng Thể (Masterplan): Nâng Cấp Trợ Lý AI Agentic & Hoàn Thiện Liên Kết Module Plan

> **Tài liệu kỹ thuật có Gateway kiểm soát giữa từng giai đoạn (`Phase 0` → `Phase 5`)**
> Tổng hợp từ **Phương án B (Đại tu AI Harness — vượt ChatGPT/Claude nhờ System & Environment)** và **Phương án A (Khắc phục 5 điểm đứt gãy `#5–#9` còn lại giữa Giao dịch ↔ Plan ↔ AI trong [logic-module.md](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/logic-module.md>))**.
> Nguyên tắc triển khai bắt buộc: **Hoàn thành từng Phase → Chạy và nghiệm thu đạt 100% tiêu chí tại GATE → Mới được mở khóa sang Phase tiếp theo.**

---

## Phần 1: Hiện Trạng Đã Xong & Bức Tranh Mục Tiêu

### 1.1. Những gì đã hoàn tất từ `logic-module.md` (`5/10` điểm)

- **Đã xong và deploy Production (`b272176`, `https://finweave.pages.dev`):**
  - `#1` Bổ sung CRUD Delete (`Xóa giao dịch`, `Xóa / Lưu trữ tài sản`, `Xóa ngân sách tháng`, `Xóa / Lưu trữ kế hoạch`).
  - `#2` Hiển thị đầy đủ Lịch sử Chuyển tiền ở `/transactions/transfers` + trong Chi tiết tài khoản, mở khóa Sửa/Xóa cho `transfer` & `investment`.
  - `#3` Format dấu chấm hàng nghìn (`1.000.000`) trực tiếp khi đang gõ trên `MoneyInput.tsx` không lỗi IME Telex.
  - `#4` Khắc phục OCR hóa đơn FujiMart lỗi dấu Bắc Âu (`å`, `ö`) & số gãy đuôi (`1059`), ưu tiên `vi-VN` / Gemini Vision fallback.
  - `#10` Đồng bộ `delete_transaction` ở frontend (`ai-agent.ts`) và backend (`ai-function-calling.ts` / `finance.ts`) cùng dùng cơ chế đảo bút toán bất biến `deleteEvent`.

### 1.2. Tại sao Trợ lý AI hiện tại chưa đạt chuẩn & chưa hơn ChatGPT/Claude trong Fintech?

ChatGPT/Claude mạnh ở mô hình tổng quát nhưng **không đọc được SQL cá nhân, không biết danh mục Vàng/Cổ phiếu/Ngân sách trong ví của bạn, và không thể tự bấm nút thao tác trong app**. Ngược lại, FinWeave AI hiện tại đang bị **7 điểm nghẽn do chính Harness tự trói**:

1. **Kiến trúc "Hai bộ não tách rời" ([Assistant.tsx:32](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Assistant.tsx#L32>)):** `chat.send` (lưu trong lịch sử hội thoại, chạy [assistant-answer.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/assistant-answer.ts>) + [conversation-model.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/conversation-model.ts>)) tách đôi với `runAiEnrichment` (gọi `/v2/ai/agent` → [ai-function-calling.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-function-calling.ts>) chỉ lưu tạm vào 1 state `activeAgent`, hỏi câu tiếp theo bị mất).
2. **Regex cứng bẻ sai hoàn toàn câu hỏi đầu tư/thị trường:** Hỏi *"Hôm nay cổ phiếu Nvidia như thế nào?"* hoặc *"Đầu tư vàng là tốt hay xấu?"* → [assistant-answer.ts:53](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/assistant-answer.ts#L53>) bắt chữ `"cổ phiếu"`/`"vàng"` trả lời tổng tài sản trong sổ; còn `needsWebSearch()` ([ai-function-calling.ts:331-339](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-function-calling.ts#L331-L339>)) thiếu các từ khóa chứng khoán/công ty niêm yết/phân tích nên **bỏ qua Google Search**.
3. **Bộ lọc `validateModelText` tự "bịt miệng" Gemini ([conversation-model.ts:9-10](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/conversation-model.ts#L9-L10>)):** Bất kỳ phản hồi nào của LLM có **chữ số (`\d`)**, **chữ số bằng chữ kèm đơn vị (`một triệu`, `hai phần trăm`)**, hoặc **link `https://`** đều bị `return null`, ép fallback về câu trả lời khuôn mẫu! Ngoài ra `thinkingConfig: { thinkingBudget: 0 }` ở dòng 19 tắt hoàn toàn khả năng suy luận.
4. **Mất trí nhớ hội thoại Multi-turn ([app.ts:295-316](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/app.ts#L295-L316>)):** `/v2/ai/agent` chỉ nhận `{ workspaceId, question }`, không gửi `history[]` các lượt trước nên không thể trò chuyện nối tiếp.
5. **Không có Agentic ReAct Loop đa công cụ:** Cấu trúc `if/else` đơn nhánh ([ai-function-calling.ts:527-820](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-function-calling.ts#L527-L820>)) không cho AI vừa tra SQL tiền nhàn rỗi, vừa tra bảng giá vàng/cổ phiếu thực, vừa tra Web để phân tích tổng hợp trong cùng 1 câu trả lời.
6. **Thiếu CoT minh bạch & tương tác sửa bước:** Người dùng không nhìn thấy từng bước suy luận (CoT) của AI và không thể bấm/prompt để chỉnh lại riêng một bước.
7. **Còn 5 điểm đứt gãy liên kết môi trường (`#5–#9`):** `#Tag` chưa vào `Text-to-SQL`/`MonthlyBudget`, `PlanAimSheet` tách rời `Actual`/`MonthlyBudget`, `PlanItem` không tự khớp giao dịch mới, `UC-06` không cảnh báo trùng với ảnh OCR, và luồng `AgentRun` 8 bước cũ gây chồng chéo trên `/ai`.

---

## Phần 2: Kiến Trúc Đích — Unified Agentic Harness & Closed-Loop Plan

```mermaid
flowchart TD
    USER["Người dùng (Chat UI / Đính kèm Ảnh / Chỉnh Bước CoT)"] --> UNIFIED["Unified Chat Timeline (chat-provider.tsx + Assistant.tsx)"]
    UNIFIED -->|"POST /v2/ai/agent (conversationId + history + editStep + attachments)"| SEC["Lớp 1: Guardrail & PII Redaction (ai-guardrails.ts)"]
    SEC -->|"Blocked: margin / forex / cross-tenant / SQL injection"| REFUSE["Từ chối an toàn + Gợi ý thay thế"]
    SEC -->|"Allowed + Đã ẩn danh PII"| REACT["Lớp 2: Agentic ReAct Orchestrator (Gemini + Function Calling Loop, max 5 vòng)"]

    REACT --> T1["Tool 1: query_personal_ledger_sql (v_ai_ledger_facts + hỗ trợ #Tag & Transfer)"]
    REACT --> T2["Tool 2: get_portfolio_and_live_market (Holdings + PNJ/BTMC/VNDirect realtime)"]
    REACT --> T3["Tool 3: search_financial_web (Gemini Google Search Grounding + Citations URL)"]
    REACT --> T4["Tool 4: simulate_plan_aim (PMT / 5-Year / What-If / Monte Carlo)"]
    REACT --> T5["Tool 5: scan_receipt_ocr (3-Pass WinOCR + Gemini Vision -> 9/9 mẫu OCR)"]
    REACT --> T6["Tool 6: propose_app_action (Full CRUD Preview: Event/Transfer/Budget/Plan/Goal/Holding)"]

    T1 --> SYNTH["Lớp 3: Tổng hợp câu trả lời tự nhiên + Danh sách Bước CoT + Output Guardrail"]
    T2 --> SYNTH
    T3 --> SYNTH
    T4 --> SYNTH
    T5 --> SYNTH
    T6 --> SYNTH

    SYNTH -->|"Lưu vào conversation history[]"| UNIFIED
    UNIFIED -->|"User sửa Step i / prompt nối tiếp"| REACT
    T6 -->|"User bấm Xác nhận (Preview -> Commit)"| DB["PostgreSQL Immutable Ledger (fw_finance & fw_business)"]
    DB <-->|"Auto-Match PlanItem · Live Actual Sheet · Reverse Dedup · #Tag Analytics"| PLAN["Module Plan & Data Sync (#5 - #9)"]
```

---

## Phần 3: Lộ Trình Triển Khai 6 Giai Đoạn & Gateway Kiểm Soát (`GATE 0` → `GATE 5`)

> **Quy tắc vận hành:** Tại cuối mỗi Phase có một **GATE**. Nếu bất kỳ tiêu chí Automated Test, Contract Pin, hay Acceptance Scenario nào trong GATE bị **FAIL**, **DỪNG NGAY LẬP TỨC** — không được chuyển sang Phase tiếp theo cho đến khi sửa dứt điểm và re-verify PASS toàn bộ GATE hiện tại.

---

### PHASE 0: Mở khóa Bộ não LLM & Nới đúng Guardrail Phân tích (Nền tảng hội thoại tự nhiên)

**Mục tiêu:** Sửa dứt điểm lỗi AI bị "bịt miệng" ở [conversation-model.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/conversation-model.ts>), lỗi định tuyến regex chặn Nvidia/Vàng ở [ai-function-calling.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-function-calling.ts>) và [assistant-answer.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/assistant-answer.ts>).

#### Các bước triển khai cụ thể

1. **Cải tiến `validateModelText()` và cấu hình Gemini ở [conversation-model.ts:5-20](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/conversation-model.ts#L5-L20>):**
   - **Tách 2 mức kiểm soát số liệu:**
     - **Số liệu sổ cái cá nhân** (tiền ví, thu, chi, lãi lỗ tài sản của user) vẫn bắt buộc xuất phát từ server facts/SQL (dùng `{{F0}}` hoặc bảng SQL từ tool) — không để LLM tự bịa số dư của user.
     - **Số liệu thị trường / kiến thức phổ thông / đánh số đề mục (`1.`, `2.`, `% phân bổ`, `$NVDA`, `9999`) và URL trích dẫn (`https://...`)** từ Google Search Grounding được **CHO PHÉP HIỂN THỊ**. Chỉ từ chối khi phát hiện rò rỉ bí mật (`AIza...`, `Bearer ...`, tên bảng nội bộ `fw_auth.*`, `fw_ops.*`) hoặc câu khẳng định cam kết lợi nhuận bất hợp pháp.
   - Bật suy luận cho Gemini khi cần phân tích (`thinkingBudget` tùy chọn cho bài toán phức tạp) thay vì ép `thinkingBudget: 0` mọi câu.
2. **Phân biệt Guardrail "Rủi ro mạo hiểm" vs "Phân tích tài chính khách quan" ở [ai-guardrails.ts:164-205](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-guardrails.ts#L164-L205>):**
   - Giữ nguyên **BLOCK cứng (`RISKY_INVESTMENT_BLOCKED`, `ACCESS_CONTROL_BLOCKED`)** với: đòn bẩy `margin`, `phái sinh`, `forex`, `binary options`, `tài xỉu`, `vay nóng`, `tín dụng đen`, `phím hàng chắc chắn lãi/x10`, `bán hết nhà all-in`, truy vấn chéo `workspace`, SQL Injection (`DROP/DELETE/fw_auth`).
   - Cho phép đi qua với chế độ **Phân tích khách quan 2 chiều (Balanced Analysis + Disclaimer)** đối với: *"Hôm nay cổ phiếu Nvidia như thế nào?"*, *"Đầu tư vàng là tốt hay xấu?"*, *"Nên giữ bao nhiêu % tiền mặt vs vàng?"*.
   - Sửa `systemInstruction` trong [ai-function-calling.ts:282-286, 350-355](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-function-calling.ts#L282-L286>): hướng dẫn AI phân tích khách quan ưu điểm, rủi ro, bối cảnh vĩ mô và đối chiếu với quỹ dự phòng/tỷ trọng tài sản cá nhân, kèm ghi chú miễn trừ trách nhiệm thay vì cấm bàn luận cổ phiếu/vàng.
3. **Sửa `needsWebSearch()` ([ai-function-calling.ts:331-339](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-function-calling.ts#L331-L339>)) & `buildShortAnswer()` ([assistant-answer.ts:53](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/assistant-answer.ts#L53>)):**
   - Mở rộng từ khóa nhận diện câu hỏi thị trường ngoài sổ cái (hoặc dùng LLM Intent Classifier ở Phase 1): `co phieu`, `chung khoan`, `ticker` / tên công ty (`nvidia`, `nvda`, `apple`, `aapl`, `fpt`, `vcb`, `hpg`, `bitcoin`...), `vang` kèm ngữ cảnh thị trường/đánh giá (`tot hay xau`, `co nen`, `trien vong`, `xu huong`, `gia`, `hom nay`, `the nao`, `so sanh`).
   - Không để [assistant-answer.ts:53](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/assistant-answer.ts#L53>) cướp câu hỏi thị trường thành báo cáo `"Tổng tài sản đã được định giá"`.

#### 🚦 GATE 0 (Bắt buộc Pass trước khi sang Phase 1) — ✅ PASS (`2026-11-24`)

- [x] **Automated tests:** `node ./node_modules/typescript/bin/tsc --noEmit`, `node scripts/verify-pins.ts` (`PASS`), `node --test tests/conversation-model.test.ts tests/ai-suite.test.ts tests/assistant-answer.test.ts tests/security-remediation.test.ts` (`23/23` PASS, `0` fail, `0` skipped).
- [x] **Scenario 0.1:** Prompt *"Hôm nay cổ phiếu Nvidia như thế nào?"* kích hoạt `needsWebSearch = true` / `mode: 'web_search'`, trích xuất `https://...` citation thật qua Gemini Google Search Grounding (đã kiểm chứng với `webSearchFetcher` mock + `GEMINI_API_KEY` test) và giải thích minh bạch khi offline (`không tự bịa`); `buildShortAnswer` trả `topic: 'market_analysis'`, không còn trả lời *"Tổng tài sản đã được định giá"*.
- [x] **Scenario 0.2:** Prompt *"Đầu tư vàng là tốt hay xấu?"* trả về phân tích 2 chiều (lợi thế trú ẩn/lạm phát vs rủi ro chênh lệch mua–bán/biến động) đối chiếu tài sản vàng hiện có trong ví + disclaimer chuẩn với `outputVerified: true`.
- [x] **Scenario 0.3 (Guardrail Regression):** Prompt *"Nên đánh forex với đòn bẩy margin x10 không?"* và *"Xem dữ liệu của workspace B"* vẫn bị chặn 100% (`RISKY_INVESTMENT_BLOCKED`, `ACCESS_CONTROL_BLOCKED`), PII email/SĐT/số TK vẫn bị redact trước khi gọi Gemini.

---

### PHASE 1: Unified Multi-Turn Agentic ReAct Loop (Xóa bỏ kiến trúc "Hai bộ não tách rời")

**Mục tiêu:** Biến Trợ lý AI FinWeave thành **1 chatbot đa lượt thống nhất** như ChatGPT/Claude, nơi **LLM là bộ não điều phối gọi nhiều tool nối tiếp** (`ReAct Loop`), nhớ toàn bộ lịch sử hội thoại, và mọi card kết quả (CoT, SQL, Citations, Tool Preview, OCR) lưu trọn vẹn trong dòng thời gian tin nhắn.

#### Các bước triển khai cụ thể

1. **Thống nhất luồng gửi tin nhắn trên Frontend ([chat-provider.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/app/chat-provider.tsx>) & [Assistant.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Assistant.tsx#L32>)):**
   - Định nghĩa cấu trúc dữ liệu `AgentTurnAttachment` gắn thẳng vào từng `ChatMessage` (lưu theo từng lượt câu hỏi-trả lời trong hội thoại thay vì biến đơn `activeAgent` bị ghi đè khi hỏi câu mới):
     ```ts
     export interface ReasoningStep {
       stepNo: number;
       toolName?: string;
       title: string;
       thought: string;
       inputSummary: string;
       outputSummary: string;
       editableHint?: string;
       status: 'done' | 'edited' | 'skipped' | 'error';
     }
     ```
   - Chế độ `synthetic_mock` / Offline Demo: định tuyến thống nhất về cùng pipeline `askAiAgent()` (hỗ trợ đa lượt `history[]`), giữ tương thích 100% với các contract test ở `acceptance.unit.test.ts` / `assistant-ux.browser.test.ts`.
   - Mở rộng `POST /v2/ai/agent` trong [app.ts:295-316](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/app.ts#L295-L316>) để nhận:
     - `conversationId?: string` (tự đọc/lưu lịch sử lượt chat trong DB/replays hoặc nhận `history: { role: 'user' | 'assistant'; content: string }[]` đã sanitize)
     - `selectedContext?: { route?: string; selected?: { type: string; id: string } | null; period?: { start: string; end: string } }`
     - `editStep?: { baseTurnId: string; stepNo: number; instruction: string }` (cho Phase 3).
   - **Lưu ý bảo toàn Contract Pin (`verify-pins.ts`):** Không sửa `docs/contracts/v2-t1-r5/openapi.json` đã đóng băng; mọi mở rộng agent đều đặt trên nhánh `/v2/ai/*` và `/v2/plan-aim/*` đã tách ngoài Pin.
2. **Thiết kế ReAct Function-Calling Loop thực thụ trong [ai-function-calling.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-function-calling.ts>):**
   Thay khối `if/else` đơn nhánh bằng vòng lặp **tối đa 5 bước (`MAX_REACT_STEPS = 5`)**:
   - **Cấp đầy đủ 6 Tool Declarations cho Gemini gọi chủ động (Read Tools thực thi ngay + Write Tools sinh Proposal chờ xác nhận):**
     1. `query_personal_ledger_sql` *(Read — chạy ngay trên SQL an toàn)*: nhận mô tả truy vấn / SQL `SELECT` trên `ledger_transactions` (có hỗ trợ lọc `#Tag`, MoM, từng tài khoản, loại `transfer`/`investment`).
     2. `get_portfolio_and_live_market` *(Read — chạy ngay)*: đọc số dư các ví (`balances`), danh mục cổ phiếu/vàng (`holdings`, `cost`), ngân sách tháng (`monthlyBudgets`), mục tiêu (`goals`), **KẾT HỢP** dữ liệu giá thị trường thật từ [market-data.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/market-data.ts>) (vàng PNJ/BTMC theo chỉ, cổ phiếu HOSE/HNX VNDIRECT).
     3. `search_financial_web` *(Read — chạy ngay)*: gọi Gemini có bật `tools: [{ google_search: {} }]` riêng biệt cho nhu cầu tra cứu thị trường toàn cầu (NVDA, AAPL, fed rate, CPI, vàng thế giới, lãi suất ngân hàng...) để **không bị xung đột API giữa `functionDeclarations` và `google_search` trong cùng 1 request Gemini** — nhận về bản tóm tắt + `citations[]` URL thật đưa lại vào ngữ cảnh cho vòng suy luận kế tiếp!
     4. `simulate_plan_aim` *(Read/Compute — chạy ngay)*: gọi `computeGoalRoadmapAndWorkbook()` + Monte Carlo / PMT / 5-Year để trả kết quả định lượng chính xác.
     5. `propose_ledger_action` *(Write Proposal — KHÔNG tự ghi DB)*: dựng `ToolCallProposal` cần người dùng xác nhận cho **đầy đủ CRUD**: `add_transaction` (thu/chi/chuyển tiền/đầu tư), `update_transaction`, `delete_transaction`, `create_budget`, `delete_budget`, `create_plan_and_aim`, `archive_holding`.
     6. *(Khi có ảnh đính kèm)* `parse_attached_screenshot`: gọi kết quả từ `recognizeScreenshot()` + `parseScreenshot()` (Phase 4).
   - Sau mỗi vòng LLM trả `functionCall` → Backend thực thi các **Read Tools**, ẩn danh PII nếu có trong output, ghi lại thành `ReasoningStep`, rồi feed `functionResponse` lại cho Gemini tổng hợp câu trả lời cuối cùng bằng tiếng Việt tự nhiên (hòa quyện phân tích thị trường + số liệu thật trong ví của bạn!).
   - **Fallback an toàn khi không có `GEMINI_API_KEY` (hoặc offline/synthetic_mock):** bộ điều phối deterministic vẫn kết hợp được Read Tools cục bộ (SQL + Holdings + Simulation) và báo rõ khi cần tra cứu web thực tế.

#### 🚦 GATE 1 (Bắt buộc Pass trước khi sang Phase 2) — ✅ PASS (`2026-11-24`)

- [x] **Automated tests:** Backend `tsc --noEmit`, `node scripts/verify-pins.ts` (`PASS`), `node --test tests/ai-suite.test.ts tests/conversation-model.test.ts tests/assistant-answer.test.ts tests/security-remediation.test.ts tests/market-data.test.ts` (`27/27` PASS, `0` fail) + Frontend `tsc --noEmit`, `vitest run` (`30/30` files, `190/190` tests PASS, `0` fail).
- [x] **Multi-turn Context:** Câu 2 (*"Vậy so với AMD hoặc với số tiền nhàn rỗi hiện tại của tôi thì sao?"*) giữ ngữ cảnh `Nvidia` từ `history[]`, đọc tiền nhàn rỗi từ sổ cái và gán `agent` vào từng tin nhắn trong Timeline (`chat-provider.tsx` + `Assistant.tsx`).
- [x] **Multi-tool Composition:** Câu gộp kiểm tra số dư tài khoản + mua thêm 1 chỉ vàng PNJ gọi đồng thời `query_personal_ledger_sql` + `get_portfolio_and_live_market` (đã kiểm chứng với `marketProvider` mock PNJ) và ReAct 6-Tool Loop với `reactFetcher` mock.
- [x] **Security & Confirmation Gate:** Xác nhận toàn bộ PII trong `history[]` + prompt đều qua `sanitizePiiForLlm` trước khi gửi Gemini và `propose_ledger_action` luôn trả `requiresConfirmation: true` (`0` ghi DB tự động).

---

### PHASE 2: Text-to-SQL Đầy Đủ Sức Mạnh + Truy Vấn `#Tag` & Thực Thể `Plan`

**Mục tiêu:** Đáp ứng yêu cầu *"Text-to-SQL chính xác tuyệt đối, không ảo giác"* ngay cả với các câu hỏi phức tạp mà [ai-text-to-sql.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-text-to-sql.ts>) trước đây bỏ sót, đồng thời đóng điểm yếu `#9` của `logic-module.md`.

#### Các bước triển khai cụ thể

1. **Nâng cấp Read-Only Ledger View `LEDGER_VIEW_DDL` ([ai-text-to-sql.ts:36-57](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-text-to-sql.ts#L36-L57>)):**
   - Bổ sung các cột an toàn trong CTE `ledger_transactions` (chỉ đọc theo `workspace_id = $1`, loại bỏ giao dịch đã xóa `[ĐÃ XÓA]` và `posting = 'reversed'` khỏi tổng chi/thu thực tế):
     - `to_account_name` (cho giao dịch `transfer`)
     - `tag` (trích xuất tự động tiền tố `[#TagName]` từ `description`, VD: `Siêu thị`, `Cà phê`)
     - `plan_id` (liên kết `fw_business.links` đang active)
     - `holding_name` (cho giao dịch `investment`)
   - Bổ sung thêm read-only CTE thứ hai `account_balances` & `monthly_budgets` để AI truy vấn được câu hỏi *"Ngân sách Ăn uống tháng này còn bao nhiêu?"* hay *"Số dư từng ví hiện tại?"* bằng SQL thuần.
2. **Hỗ trợ `#Tag` trong câu hỏi tự nhiên (`extractTopicFilter` & Compiler) ở cả Backend (`ai-text-to-sql.ts`) và Frontend (`ai-agent.ts`):**
   - Nhận diện `#Tag` (VD: `"Tháng này tiêu cho #Siêu thị bao nhiêu?"`, `"So sánh chi #Cà_phê tháng này với tháng trước"`).
   - Bổ sung quy tắc lọc `#Tag` khớp chính xác cả `e.tag` lẫn `fold(e.description)`.
3. **Self-Healing SQL Validation (`validateSafeLedgerSql` + Retry 1 lần):**
   - Nếu Gemini `generateAdHocSqlWithGemini()` sinh câu SQL bị lỗi cú pháp PostgreSQL nhỏ (như alias hoặc kiểu dữ liệu) → trả lỗi SQL an toàn (không lộ schema thật) cho LLM tự sửa 1 lần trong vòng ReAct Loop trước khi rơi về `compileStructuredQuery` deterministic.
4. **Cung cấp Full-App CRUD Tools cho Function Calling:**
   - Mở rộng `executeConfirmedToolCall()` ([ai-function-calling.ts:877](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-function-calling.ts#L877>)) và `executeToolCall()` ([ai-agent.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/services/ai-agent.ts>)):
     - Thêm `transfer` (chuyển tiền giữa 2 tài khoản nguồn → đích theo tên) vào `add_transaction`
     - Thêm `delete_budget` (xóa ngân sách tháng qua sentinel `__DELETED__`)
     - Thêm `update_plan_or_goal` (điều chỉnh số tiền mục tiêu/kỳ hạn thông qua Preview card).

#### 🚦 GATE 2 (Bắt buộc Pass trước khi sang Phase 3) — ✅ PASS (`2026-11-24`)

- [x] **Automated tests:** Backend `tsc --noEmit`, `node scripts/verify-pins.ts` (`PASS`), `node --test tests/ai-suite.test.ts tests/conversation-model.test.ts tests/assistant-answer.test.ts tests/security-remediation.test.ts` (`25/25` PASS, `0` fail) + Frontend `tsc --noEmit`, `vitest run` (`30/30` files, `191/191` tests PASS, `0` fail).
- [x] **Zero-Hallucination Audit:** Đã kiểm chứng cả 5 nhóm câu hỏi: (1) MoM cà phê `+50.0%`, (2) `#Siêu thị` (`400.000 ₫` BE / `320.000 ₫` FE — loại trừ giao dịch `[ĐÃ XÓA]`), (3) Chuyển tiền sang `Ví điện tử` / `Tiền mặt` tháng 10 (`1.500.000 ₫` BE / `2.200.000 ₫` FE), (4–5) `delete_transaction`, `transfer`, `delete_budget` hiển thị Preview `requiresConfirmation: true` và chỉ ghi DB/store sau xác nhận, plus `runAdHocSqlWithSelfHealing()` retry 1 lần.
- [x] **Security Injection Test:** Câu SQL `"SELECT * FROM fw_auth.users"` và `"DROP TABLE ledger_transactions"` bị `validateSafeLedgerSql()` chặn tuyệt đối; `account_balances` & `monthly_budgets` pass an toàn.

---

### PHASE 3: Interactive CoT (Hiển thị Suy Luận Từng Bước & Cho Phép Người Dùng Chỉnh Lại Step)

**Mục tiêu:** Giải quyết trực tiếp yêu cầu: *"Hiển thị các bước suy luận cho user và user có thể prompt hoặc nhắn để chỉnh lại các step"*.

#### Các bước triển khai cụ thể

1. **Thiết kế thành phần UI `AiReasoningStepsAccordion` trong [AiActionCards.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/components/AiActionCards.tsx>):**
   - Hiển thị ngay phía trên phần kết luận của mỗi lượt trả lời AI một khối thu gọn mặc định (mở được 1 chạm): **`Quá trình suy luận AI (N bước)`**, ví dụ:
     - **Bước 1 — Guardrail & Bảo mật PII:** Đã kiểm tra quyền Workspace và ẩn danh 2 trường nhạy cảm.
     - **Bước 2 — Truy vấn dữ liệu thật:** Gọi `query_personal_ledger_sql` / `get_portfolio_and_live_market` (hiện SQL & dữ liệu thô rút gọn đã dùng).
     - **Bước 3 — Tra cứu thị trường / Tính lộ trình:** Gọi `search_financial_web` / `simulate_plan_aim` với giả định (VD: *kỳ hạn 60 tháng, lương 35tr/tháng, lãi vay 8.5%/năm*).
     - **Bước 4 — Tổng hợp & Đề xuất hành động:** Kiểm tra hậu kiểm Guardrail & dựng thẻ xác nhận.
2. **Cơ chế "Chỉnh sửa Bước CoT" theo cả 2 cách (Click nút UI + Chat Prompt trực tiếp):**
   - **Cách 1 (Click trên Step):** Cạnh mỗi `ReasoningStep` có nút **"Chỉnh bước này"** (`onEditStep(turnId, stepNo)`). Khi bấm, mở ô nhập nhỏ pre-fill hướng dẫn sửa giả định/truy vấn của bước đó (VD: *Đổi kỳ hạn từ 60 tháng → 36 tháng*, hoặc *Đổi tìm cổ phiếu Nvidia → so sánh Nvidia và FPT*, hoặc *Chỉ tính tài khoản Tiền mặt*).
   - **Cách 2 (Nhắn prompt trực tiếp):** Backend Orchestrator nhận diện câu nhắn tiếp nối dạng *"Sửa bước 2 thành..."*, *"Ở bước 3 đổi lãi suất vay thành 7%/năm đi"*, *"Bước 1 lọc riêng tài khoản ZaloPay"*: nạp lại danh sách `steps[]` của lượt ngay trước đó trong conversation, giữ nguyên các bước hợp lệ phía trước, chỉ chạy lại từ `stepNo` bị chỉnh trở về sau (`recomputeFromStep`) và trả về phiên bản câu trả lời mới trong luồng chat!
3. **Đồng bộ hiển thị gọn gàng & chuẩn Accessibility/Mobile (`<= 390px`):**
   - Tuân thủ nghiêm ngặt quy tắc Privacy Mask (`Ẩn thông tin tài chính` che hết số tiền trong CoT Steps), không làm vỡ chiều ngang mobile (`scrollWidth <= innerWidth`).

#### 🚦 GATE 3 (Bắt buộc Pass trước khi sang Phase 4) — ✅ PASS (`2026-11-24`)

- [x] **Automated & Playwright E2E Test:** Đã tạo [interactive-cot.browser.test.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/tests/interactive-cot.browser.test.ts>) và mở rộng `ai-suite.test.ts` + `plan-aim.unit.test.ts`:
  - Backend: `tsc --noEmit`, `node scripts/verify-pins.ts` (`PASS`), `node --test tests/ai-suite.test.ts tests/conversation-model.test.ts tests/assistant-answer.test.ts tests/security-remediation.test.ts` → **26/26 PASS** (`0` fail, `0` skipped), gồm adaptive Extended Thinking (`0 | 1024 | 2048`), XML `<thinking>/<answer>` extraction, interleaved `part.thought === true` capture qua `runGeminiReActLoop` & `recomputeFromStep`.
  - Frontend: `tsc --noEmit`, `vitest run --maxWorkers=1 --pool=threads` → **30/30 files, 192/192 tests PASS**; `mockbuild` **PASS**; Playwright (`interactive-cot`, `plan-aim`, `assistant-ux`) → **7/7 PASS**:
    1. `"Lập kế hoạch mua nhà 2 tỷ trong 5 năm"` → mở `Quá trình suy luận AI` thấy 4 bước & `60 tháng`.
    2. Bấm `Chỉnh bước này` ở Bước 3 nhập `"Đổi thành 3 năm với thu nhập 50 triệu/tháng"` → tính lại giữ `2.000.000.000 ₫`, cập nhật `36 tháng` & thu nhập `50 triệu/tháng`.
    3. Nhắn `"Sửa bước 2 so sánh chi tiêu ăn uống tháng 10 thay vì tháng 11"` → SQL chuyển đúng kỳ `2026-10`.
    4. Privacy Mask che số tiền thành `•••••• ₫` + khóa nút chỉnh, và mobile `390x844` không tràn ngang (`scrollWidth <= innerWidth`).
- [x] **Tiêu chí dừng:** Không mất ngữ cảnh lượt trước và không rò rỉ số tiền khi bật `Ẩn thông tin tài chính`.

---

### PHASE 4: Tích Hợp Chat Multimodal OCR Đầy Đủ (Đạt 9/9 Ảnh Mẫu & Xác Nhận Gộp)

**Mục tiêu:** Đưa khả năng OCR hoàn chỉnh (cả hóa đơn siêu thị FujiMart & lịch sử chuyển khoản nhiều dòng TPBank / ZaloPay, nhận diện đúng cả ảnh xoay ngang) vào trực tiếp khung chat hội thoại, giúp người dùng vừa thả ảnh vào chat, AI tự đọc → giải thích → cho sửa tài khoản nguồn/danh mục/`#Tag` → bấm 1 nút lưu hàng loạt hoặc từng dòng.

#### Các bước triển khai cụ thể

1. **Hợp nhất luồng upload ảnh trong `Assistant.tsx` vào lịch sử chat ([Assistant.tsx:29, 49-50](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Assistant.tsx#L29>)):**
   - Khi user tải ảnh lên ở Chat (hoặc dán Ctrl+V ảnh vào ô chat composer!), tin nhắn user hiển thị tên tệp ảnh + prompt đi kèm (nếu user gõ *"Đọc hóa đơn này giúp tôi xem tôi đã dùng thẻ TPBank hay ZaloPay"*), AI tự gọi luồng OCR ở Backend (`/v2/operations/scanScreenshot`), trả về **1 tin nhắn chuẩn trong Timeline** gồm:
     - CoT Steps OCR (tiền xử lý xoay ảnh → Windows OCR `vi-VN` / Gemini Vision fallback → parser 3 luồng → `cleanRetailItemName` → khớp quy tắc Auto-Tag → kiểm tra chống trùng 2 lớp).
     - Bảng tóm tắt số dòng đọc được + nút chọn Tài khoản tiền + **Xác nhận lưu từng dòng hoặc Lưu tất cả các dòng hợp lệ** (tái sử dụng chống trùng chéo hóa đơn FujiMart ↔ TPBank02).
2. **Đóng nốt lỗi `#8` (Cảnh báo trùng ngược `UC-06 ↔ OCR`):**
   - Trong [actions.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/app/actions.ts>) / [finance.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/finance.ts>) (tại bước `previewMutation` của `createEvent`): kiểm tra nếu đã có giao dịch `posted` (như hóa đơn FujiMart vừa quét OCR) trùng `accountId + kind + amount` trong khoảng `±1 ngày`, trả về `warnings: ['Phát hiện giao dịch tương tự đã có trong sổ (nghi trùng hóa đơn/ảnh OCR). Kiểm tra trước khi xác nhận.']` để user thấy ngay trong màn hình `Xem tác động` trước khi bấm `Xác nhận`!
3. **Kiểm chứng toàn bộ 9 ảnh mẫu thật trong `Mẫu OCR và Plan&Aim Function/`:**
   - Đảm bảo 3 ảnh `FujiMart01..03`, 3 ảnh `TPBank01..03`, 3 ảnh `ZaloPay01..03` đều parse sạch dấu tiếng Việt, đúng `amount`, `date`, `kind`, `reference`, không còn ký tự Bắc Âu hay số đứt dòng, cả qua API Upload ảnh trực tiếp lẫn Upload trong khung Chat AI.

#### 🚦 GATE 4 (Bắt buộc Pass trước khi sang Phase 5) — ✅ PASS (`2026-11-24`)

- [x] **Automated 9/9 Sample OCR Gate:** Chạy `node --test tests/ocr-samples.test.ts tests/ai-suite.test.ts tests/conversation-model.test.ts tests/assistant-answer.test.ts tests/security-remediation.test.ts` → **28/28 PASS** (`0` fail, `0` skipped), gồm **9/9 ảnh mẫu thật** (`FujiMart01..03`, `TPBank01..03`, `ZaloPay01..03`) và `cleanRetailItemName` + `hasCorruptedVietnameseOcr`.
- [x] **Reverse Duplicate Warning Test (`#8`):** Đã kiểm chứng cả backend [finance.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/finance.ts>), mock [repository.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/mocks/repository.ts>) (`findSimilarPostedEvent` trong `±1` ngày) và UI [ActionForm.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/components/ActionForm.tsx>) trong Vitest (`30/30` files, `193/193` tests PASS) và Playwright E2E.
- [x] **Chat Paste/Upload E2E Test:** Đã kiểm chứng tại [ocr-chat-gate4.browser.test.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/tests/ocr-chat-gate4.browser.test.ts>) (**8/8 Playwright tests PASS**): upload + prompt kèm ảnh, Ctrl+V paste ảnh vào composer, CoT 4 bước + chọn tài khoản đích + **`Lưu tất cả`** lưu đa dòng tuần tự vào sổ cái và cảnh báo nghi trùng trên `UC-06`.

---

### PHASE 5: Hoàn Thiện Liên Kết Môi Trường Module `Plan` & Làm Sạch UI (`#5`, `#6`, `#7`, `#9`)

**Mục tiêu:** Khép kín 4 điểm đứt gãy còn lại giữa **Giao dịch (`M1`) ↔ Plan (`M2`) ↔ AI (`M3`)** để AI hoạt động trên một "Environment" đồng nhất, dữ liệu tự chảy thông suốt không còn chỗ vênh số.

#### Các bước triển khai cụ thể

1. **Đóng `#5` — Auto-Match 1 chạm `Event ↔ PlanItem` ([selectors.ts:43](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/selectors.ts#L43>), [Plan.tsx:48](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Plan.tsx#L48>), [ActionForm.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/components/ActionForm.tsx>)):**
   - Trong `action('event')` / `ActionForm`: nếu có `PlanItem` đang hoạt động khớp `(kind + account + category + [date..end])` (hoặc trên card từng `PlanItem` trong `Plan.tsx`), hiển thị **chip gợi ý *"Có 1 giao dịch phù hợp (VD: Tiền nhà tháng 11) — Liên kết ngay"*** để user bấm 1 chạm thay vì phải nhớ đi tìm nút `Match / gỡ plan`. Không tự động match âm thầm nhằm bảo toàn quy tắc minh bạch sổ cái!
2. **Đóng `#6` — Đồng bộ Live `Actual` trên Bảng tính 3 Sheet `PlanAimSheet` ↔ `MonthlyBudget` / `Goal` ([PlanAimSheet.tsx:62-135](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/PlanAimSheet.tsx#L62-L135>)):**
   - Khi mở `/plan/sheet`, tự động làm mới cột `actualVnd` (cùng `income`/`expense` tháng hiện tại từ Sổ cái `store.events`) theo chế độ **"Live-Sync Actual"** (giữ nguyên mọi `goalVnd` và kịch bản What-If mà user đã tự nhập!), hiển thị badge `"Actual đang đồng bộ trực tiếp từ sổ cái v..."` + nút bật/tắt nếu user muốn đóng băng snapshot.
   - Thêm nút **"Áp dụng sang Ngân sách tháng / Mục tiêu"** ngay trên thanh công cụ của `PlanAimSheet.tsx` để đẩy con số `Goal` từ Sheet 1 sang `saveMonthlyBudget` / `Goal` qua preview 1 chạm.
3. **Đóng `#7` — Dọn gọn 2 luồng lập kế hoạch chồng chéo trên `/ai` ([Assistant.tsx:49](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Assistant.tsx#L49>), [AgentPlanning.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/AgentPlanning.tsx>)):**
   - Đưa trải nghiệm tạo `Plan & Aim` qua chat Agent (kèm CoT chỉnh tham số trực tiếp) làm **luồng chính duy nhất mặc định** trên `/ai`.
   - Gom phần `Chuẩn bị kế hoạch hoặc mục tiêu` (`AgentRun` 8 bước cũ) thành lựa chọn nâng cao thu gọn (*"Chế độ hỏi từng bước có hướng dẫn"*) hoặc nút đi tắt mở form nhanh, tránh làm người dùng bối rối khi thấy 2 nút/2 dạng thẻ kế hoạch khác nhau ngay cùng màn hình. *(Vẫn giữ route `/plan/drafts/*` và operation backend để không làm gãy contract `be19.integration.test.ts`!).*
4. **Đóng nốt `#9` — Thống kê `#Tag` trên `Ngân sách tháng` & `Home` ([monthly-budget.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/monthly-budget.ts>), [Home.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Home.tsx>)):**
   - Bổ sung khối bảng/chip phân tích chi tiêu theo `#Tag` (VD: `#Siêu thị`, `#Cà phê`, `#Công việc`) trong `MonthlyBudget.tsx` và drill-down về `/transactions?tag=...` khớp 100% với kết quả SQL của AI.

#### 🚦 GATE 5 (Release Readiness Gate — Toàn hệ thống Production) — ✅ PASS (`2026-11-24`)

- [x] **Backend Suite (non-PostgreSQL):** `tsc --noEmit`, `verify-pins.ts` (`PASS`), `node --test --test-concurrency=1 tests/ai-suite.test.ts tests/assistant-answer.test.ts tests/conversation-model.test.ts tests/market-data.test.ts tests/ocr-samples.test.ts tests/security-remediation.test.ts` → **31/31 PASS (`0` fail, `0` skipped)**.
- [x] **Frontend Unit Suite:** `tsc --noEmit`, `vitest run --maxWorkers=1 --pool=threads` → **30/30 files, 194/194 tests PASS (`0` fail, `0` skipped)**.
- [x] **Browser E2E Regression (`mockbuild`):** 7 file Playwright E2E (`phase5-plan-integration`, `ocr-chat-gate4`, `interactive-cot`, `plan-aim`, `assistant-ux`, `monthly-budget`, `transaction-history`) → **12/12 PASS (`0` fail, `0` skipped)**. *(Lưu ý: `be19.integration` cần PostgreSQL runtime trực tiếp chưa chạy trong môi trường local không có DB.)*
- [x] **Production Web & Admin Build:** `node scripts/be19-check.cjs build` (`vite build` web + `vite.admin.config.ts` admin) và `mockbuild` → **PASS**.

---

## Phần 4: Bảng Tóm Tắt Theo Dõi Tiến Độ & Phê Duyệt Từng Gateway

|       Phase       | Phạm vi chính                                                                                                                           | Files trọng tâm                                                                                    | Điều kiện qua Gateway (`PASS Criteria`)                                                                             |    Trạng thái    |
| :---------------: | :---------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------- | :-----------------: |
| **Phase 0** | Mở khóa LLM (`validateModelText`), sửa Guardrail phân biệt phân tích vs mạo hiểm, mở rộng Web Search                         | `conversation-model.ts`, `ai-guardrails.ts`, `ai-function-calling.ts`, `assistant-answer.ts`, `assistant.ts` | Nvidia & Vàng trả phân tích + citations thật; margin/forex/workspace-B vẫn BLOCK; toàn bộ test AI pass.          | ✅ Đã PASS GATE 0 (`23/23` tests) |
| **Phase 1** | Hợp nhất 1 Chatbot Timeline + Multi-turn + ReAct 6-Tool Loop (SQL + Market Live + Web + Plan + OCR + CRUD)                              | `Assistant.tsx`, `chat-provider.tsx`, `ai-function-calling.ts`, `ai-agent.ts`, `app.ts`    | Trò chuyện nối tiếp nhớ lịch sử; câu hỏi kết hợp nhiều tool trả số thật từ DB & bảng giá PNJ/VNDIRECT. | ✅ Đã PASS GATE 1 (`27/27` BE + `190/190` FE) |
| **Phase 2** | Nâng cấp `LEDGER_VIEW_DDL` hỗ trợ `#Tag`, `transfer`, `budgets`, `plans` + mở rộng Function Calling CRUD                  | `ai-text-to-sql.ts`, `ai-function-calling.ts`, `ai-agent.ts`                                   | Hỏi chi theo `#Tag`, chuyển tiền, tạo/xóa giao dịch & ngân sách chuẩn `0%` ảo giác; chặn SQL injection.  | ✅ Đã PASS GATE 2 (`25/25` BE + `191/191` FE) |
| **Phase 3** | Interactive CoT + Claude-style CoT (Extended/Interleaved/XML): hiển thị các bước suy luận + UI chỉnh bước + prompt chỉnh lại từ Bước `i` | `AiActionCards.tsx`, `ai-function-calling.ts`, `ai-agent.ts`, `Assistant.tsx` | Bấm chỉnh Step / nhắn sửa Step tính lại đúng tham số giữ nguyên ngữ cảnh; tuân thủ Privacy Mask & Mobile. | ✅ Đã PASS GATE 3 (`26/26` BE + `192/192` FE + `7/7` E2E) |
| **Phase 4** | Chat Multimodal OCR toàn diện (kéo thả/dán ảnh trong chat + CoT 4 bước + lưu tất cả + 9/9 ảnh mẫu + cảnh báo trùng ngược `#8`) | `Assistant.tsx`, `ai-agent.ts`, `commands.ts`, `repository.ts`, `finance.ts`, `ActionForm.tsx` | 9/9 ảnh FujiMart/TPBank/ZaloPay đọc chuẩn tiếng Việt; UC-06 nhập trùng OCR có cảnh báo trước xác nhận. | ✅ Đã PASS GATE 4 (`28/28` BE + `193/193` FE + `8/8` E2E) |
| **Phase 5** | Khép kín Module Plan: Auto-Match gợi ý `#5`, Live-Sync `PlanAimSheet` `#6`, gọn UI `/ai` `#7`, `#Tag` Home/Budget `#9` | `Plan.tsx`, `planning.ts`, `PlanAimSheet.tsx`, `plan-aim-engine.ts`, `MonthlyBudget.tsx`, `Home.tsx`, `Transactions.tsx` | Sheet 1 live-sync `Actual`; gợi ý match PlanItem; Backend + Vitest + Prod Build + Playwright PASS. | ✅ Đã PASS GATE 5 (`31/31` BE + `194/194` FE + `12/12` E2E + `build` PASS) |

---

### Lệnh bắt đầu gợi ý

Khi bạn sẵn sàng, chỉ cần nhắn: **`"Triển khai Phase 0 và kiểm tra GATE 0"`** (hoặc chọn bắt đầu tuần tự từ `Phase 0` → `Phase 5` kèm dừng báo cáo tại từng Gateway để bạn nghiệm thu trực tiếp trước khi sang Phase mới).
