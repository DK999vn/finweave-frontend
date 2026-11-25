# Masterplan Nâng Cấp FinWeave Dự Thi MoMo TechDay Contest

> **Định vị sản phẩm:** **FinWeave AI Copilot — Trợ lý AI Mua sắm & Quản lý Tài chính Cá nhân (AI-First, Human Centered, Zero-Hallucination)**.
> **Mục tiêu cuộc thi:** Chuyển đổi FinWeave từ một Web App tài chính có tích hợp chatbot sang một ứng dụng **AI là thành phần cốt lõi tạo ra giá trị**, bao phủ đủ 9 trụ cột *(Tự động hóa — Trợ lý ảo — AI Agent — Đồng bộ & Làm sạch — Quản trị dữ liệu — Dự báo — Ra quyết định — Semantic Search & RAG — Thống nhất dữ liệu)* và **deploy hoàn toàn trực tuyến dùng thử được ngay**.
> **Nguyên tắc nền tảng:** Bảo toàn toàn bộ lõi đã PASS **GATE 0 → GATE 5** ([logic-module.md](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/logic-module.md>)) và tuyệt đối không phá vỡ các contract pin đóng băng (`openapi.json`, `target-model.json`, `native-bridge-003.json`). Mọi mở rộng đặt ở nhánh `/v2/ai/*`, `/v2/commerce/*` và migration cộng thêm từ `017_momo_ai_core.sql`.
> **Tài liệu đối chiếu thị trường:** [Danh-muc-nen-tang-AI-tai-chinh-mua-sam.md](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/Danh-muc-nen-tang-AI-tai-chinh-mua-sam.md>) *(46 nền tảng tại Việt Nam & quốc tế)*.

---

## Phần 0: Bài Học Kiến Trúc Chắt Lọc Từ Các Nền Tảng Đầu Ngành (Việt Nam & Quốc Tế)

Qua đối chiếu 46 nền tảng trong [Danh-muc-nen-tang-AI-tai-chinh-mua-sam.md](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/Danh-muc-nen-tang-AI-tai-chinh-mua-sam.md>), FinWeave **không tự phát minh lại bánh xe** mà kế thừa có chọn lọc 8 cơ chế đã chứng minh hiệu quả trên thị trường, đồng thời đánh thẳng vào khoảng trống chưa nền tảng nào hợp nhất:

| Nguồn tham chiếu | Điểm đáng học hỏi cốt lõi | Cách FinWeave áp dụng & nâng cấp |
| :--- | :--- | :--- |
| **Monarch Money & Copilot Money (Mỹ)** | Bố cục cân bằng **Dashboard + AI Assistant**; **AI Weekly Recaps** cảnh báo tăng giá gói đăng ký; **Smart Receipt Splitting** tách nhiều danh mục trên 1 hóa đơn; tự học quy tắc phân loại từ lần sửa tay của người dùng | AI-First Workspace gắn **Live Financial HUD**; tách `category_id` riêng cho từng dòng `receipt_line_items`; tự lưu quy tắc sửa tay vào `merchant_aliases` để tự học cho mọi giao dịch sau |
| **Cleo (Mỹ) & Sổ Thu Chi MISA (VN)** | Trải nghiệm **Chat-first + giọng nói** thân thiện (Cleo); ghi chép giọng nói tiếng Việt, đọc hóa đơn và tri thức **thuế TNCN / lãi vay Việt Nam** (MISA) | **Dual-Path Voice (`vi-VN`)** + chuẩn hóa tiền tệ tiếng Việt + bộ tài liệu thuế TNCN/APR chuẩn Việt Nam trong Knowledge RAG |
| **Rocket Money (Mỹ), Timo (VN) & Plum (Anh)** | Chỉ số **Safe-to-Spend** (tiền thực sự an toàn để chi), phát hiện gói định kỳ tăng phí (*Subscription Price Creep*), tự tách tiền theo hũ mục tiêu | Hiển thị trực diện chỉ số **`Safe-to-Spend`** trên Live HUD (`Số dư khả dụng − Hóa đơn định kỳ sắp đến hạn − Trích hũ Plan & Aim`) + cảnh báo tăng phí `> 10%` |
| **BeeCost, Shopee AI (VN), Hopper & Keepa (Mỹ)** | Phát hiện **Sale Ảo / Sale Xịn** từ lịch sử giá (BeeCost, Keepa); tóm tắt **ưu/nhược điểm từ đánh giá** (Shopee AI); khuyến nghị **"Mua ngay / Nên đợi"** (Hopper) | Gắn badge **`Sale xịn — Mua ngay`** / **`Giá cao — Nên đợi`** + 2 ưu điểm / 1 lưu ý có trích dẫn URL ngay trong **`AiShoppingDecisionCard`** |
| **ChatGPT Shopping / ACP, Klarna AI & Amazon Auto Buy** | Thực tế rào cản checkout phổ quát trên mọi sàn (ACP); giữ chốt kiểm soát của con người (Klarna); kích hoạt mua theo ngưỡng giá (Auto Buy) | Phân tầng **3 Purchase Tiers** thay vì scrape/checkout mù; luật **Price-Drop Trigger** chỉ kích hoạt đề xuất mua khi giá chạm mục tiêu **VÀ** `Affordability Score ≥ 70` + chờ Passkey |
| **Google AP2 (FIDO), Stripe Link Agent Wallet & Visa** | Ủy quyền thanh toán Agent bằng **Passkey** (AP2/FIDO); cấp thông tin thanh toán **dùng một lần** theo từng lệnh (Stripe Link); chống lạm dụng Agent (Visa) | Mỗi lệnh thanh toán tạo **One-Time Payment Intent Token** (`intent_id`, `expires_at`, khóa đúng `amount` & `merchant`) + bắt buộc **WebAuthn Passkey** khi vượt ngưỡng/bất thường |
| **SePay, Casso & VietQR NAPAS (VN)** | Đường ray thực chiến nhất tại Việt Nam: đồng bộ biến động số dư qua **Webhook** + tạo **VietQR động** gắn mã đơn để đối soát tự động | Sinh **VietQR động** kèm mã nội dung `FW-BILL-xxxx` + mở endpoint `POST /v2/commerce/bank-webhook` tương thích cấu trúc SePay/Casso tự khớp `PAID` → ghi Double-Entry |
| **Plaid Enrich, Knot API (Mỹ) & Tink (Châu Âu)** | Tách 2 tầng làm sạch: chuẩn hóa tên thương hiệu từ sao kê (Plaid Enrich) + trích **chi tiết món hàng/SKU** (Knot TransactionLink); cấp quyền tối thiểu có thu hồi (Tink Open Banking) | Pipeline làm sạch 2 tầng (`merchant_aliases` + `receipt_line_items`) nuôi Personal Memory RAG + cơ chế **3 mức quyền AI có thời hạn & thu hồi 1 chạm** tại Privacy Center |

> **Đột phá định vị của FinWeave:** Thị trường hiện chia đôi — các app tài chính (*MoMo Moni, MISA, Monarch, Copilot, Cleo*) không đi so sánh/mua sắm đa sàn, còn các trợ lý mua sắm (*Shopee AI, LazzieChat, BeeCost, Perplexity, Amazon Rufus*) không nhìn thấy sổ cái thực, `Safe-to-Spend` hay mục tiêu 5 năm. **FinWeave hợp nhất cả hai trên cùng một Sổ cái kép (Double-Entry) có dữ liệu cấp món hàng (Line-Item) và Ví Ủy Quyền Passkey.**

---

## Phần 1: Thẩm Định Kỹ Thuật & Tính Khả Thi Sâu Cho 5 Câu Hỏi Lớn

Trước khi viết code, cần phân tích thẳng thắn **cái gì khả thi 100%, cái gì có giới hạn thực tế/pháp lý**, và thiết kế cơ chế kỹ thuật đủ vững để demo live không bị vỡ.

### 1.1. Nhập giọng nói tiếng Việt (`Web Speech API`) — Có khả thi không?
- **Thực tế trình duyệt:**
  - `window.SpeechRecognition` / `webkitSpeechRecognition` (`lang = 'vi-VN'`, `interimResults = true`) chạy **rất tốt, miễn phí, độ trễ < 300ms** trên **Chrome & Edge (Windows/macOS/Android)** khi chạy qua **HTTPS** (`finweave.pages.dev`).
  - **Điểm yếu:** Không hỗ trợ trên **Firefox**; trên **iOS Safari** nhận diện tiếng Việt lẫn thuật ngữ tiền tệ (`"hai triệu rưỡi"`, `"150k"`, `"FujiMart"`) dễ sai và dễ ngắt khi môi trường ồn.
- **Giải pháp kiến trúc Dual-Path Voice (100% khả thi đa trình duyệt, học từ trải nghiệm Chat-first của Cleo & ghi chép giọng nói tiếng Việt của Sổ Thu Chi MISA):**
  1. **Lớp 1 (Fast Path — Chrome/Edge):** Dùng `Web Speech API` (`vi-VN`) gõ chữ trực tiếp vào ô chat theo thời gian thực để phản hồi mượt tức thì.
  2. **Lớp 2 (Universal Fallback — Safari/Firefox/Môi trường ồn):** Nút ghi âm dùng `MediaRecorder` (`audio/webm` / `audio/mp4`, giới hạn `≤ 20 giây`) gửi về endpoint mới `POST /v2/ai/transcribe` gọi **Gemini Multimodal Audio** để chép lời + chuẩn hóa số tiền tiếng Việt (`"hai triệu rưỡi"` → `2.500.000 đ`).
  3. **Graceful Degradation:** Nếu thiết bị không có microphone hoặc từ chối quyền, tự động ẩn nút mic và giữ nhập text + dán ảnh `Ctrl+V` bình thường — không bao giờ crash UI.

### 1.2. Trợ lý AI Mua sắm đa ngành (Quần áo → Vé máy bay / Du lịch → Điện tử → Ô tô) & Ma trận Quyết định — Có khả thi không?
- **Câu trả lời ngắn gọn:** **HOÀN TOÀN KHẢ THI** — với điều kiện tách rõ **3 tầng giá trị mua sắm (3 Purchase Tiers)** và không cố làm những thứ trái quy định (như tự scrape lách anti-bot từng giây hay tự động ký hợp đồng mua xe/đặt vé thật). Thực tế triển khai của **OpenAI ChatGPT Shopping (ACP)** và **Klarna AI** cũng khẳng định mô hình lai (*AI tìm kiếm + phân tích có trích dẫn + điều hướng checkout có người duyệt*) là mô hình bền vững nhất khi làm việc đa nhà bán.
- **Cơ chế phân tầng theo giá trị & rủi ro:**

| Tầng mua sắm | Ví dụ mặt hàng | Nguồn dữ liệu sản phẩm | Công cụ tài chính gắn Sổ cái | Giới hạn minh bạch |
| :--- | :--- | :--- | :--- | :--- |
| **Tier 1 — Tiêu dùng nhanh & TMĐT** (`< 5 triệu`) | Quần áo, giày dép, gia dụng nhỏ, mỹ phẩm, thực phẩm | `search_shopping_products` (Gemini Search Grounding trả 3 lựa chọn kèm khoảng giá, **tóm tắt 2 ưu / 1 nhược kiểu Shopee AI**, URL thật) + đánh giá **Sale Ảo / Sale Xịn** từ `wishlist_price_history` (kiểu BeeCost/Keepa) + bảng `payment_perks` gợi ý thẻ/ví hoàn tiền lợi nhất | Đối chiếu hạn mức danh mục trong `monthlyBudget()` + `Safe-to-Spend` + lịch sử giá `shopping_watchlist` | Không tự scrape giỏ hàng sàn có CAPTCHA; dẫn link sản phẩm/nhà bán uy tín + cho phép lưu Wishlist, đặt **Price-Drop Trigger** hoặc Sandbox Checkout |
| **Tier 2 — Thiết bị, Du lịch & Vé máy bay** (`5 – 50 triệu`) | Điện thoại, laptop, tai nghe, vé máy bay khứ hồi, combo du lịch | `search_shopping_products` so sánh 3 mức giá/hãng/thời điểm bay + khuyến nghị **"Mua ngay / Nên đợi"** theo mùa cao điểm & mốc 21–45 ngày (kiểu **Hopper / Google Flights**) | Chạy `evaluate_purchase_affordability` + `simulatePurchaseDecision()`: sinh **Ma trận 3 phương án** *(Trả thẳng / Trả góp 0% có kiểm tra phí chuyển đổi / Tiết kiệm đợi)* + điểm an toàn `0–100` + số ngày trễ `Goal` | Giá vé máy bay là giá tham chiếu thời điểm tra cứu kèm link đặt vé chính hãng (Vietnam Airlines, Vietjet, Traveloka…), không tự xuất vé |
| **Tier 3 — Tài sản lớn** (`> 50 triệu`) | Xe máy, Ô tô, Thiết bị cao cấp, Nhà ở | `search_shopping_products` lấy giá niêm yết + ước tính **giá lăn bánh** và **chi phí nuôi xe/tháng (TCO: xăng, bảo hiểm, gửi xe, bảo dưỡng)** | Nối thẳng vào `computeGoalRoadmapAndWorkbook` ([plan-aim-engine.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/plan-aim-engine.ts>)): tính `PMT` trả góp vay ngân hàng vs tích lũy 3–5 năm (kiểu **Origin Financial / Plum Plan**) + kiểm tra **tỷ lệ trả nợ/thu nhập (DTI ≤ 35%)** | Đưa ra phân tích khả năng chi trả & TCO khách quan, không ký hợp đồng tín dụng hay mua bán hộ |

- **Công thức điểm an toàn tài chính (`Affordability Score 0–100`) tất định (Zero-Hallucination):**
  - Không để LLM tự bịa điểm! Backend/Frontend tính thuần toán học từ sổ cái thật:
    1. **Thanh khoản & Safe-to-Spend sau mua (35 điểm):** `postPurchaseSafeCash = safeToSpend - upfrontAmount`; nếu `< 0` → `0đ`, nếu vẫn giữ đủ quỹ dự phòng `≥ 3 tháng` chi tiêu → `35đ`.
    2. **Áp lực ngân sách tháng (25 điểm):** tỷ lệ vượt hạn mức danh mục trong `monthlyBudget()`.
    3. **Gánh nặng trả góp hàng tháng / DTI (20 điểm):** `(existingMonthlyObligations + installmentMonthly) / monthlyIncomeActual`; an toàn nếu `≤ 30%`, rủi ro cao nếu `> 45%`.
    4. **Độ trễ mục tiêu `Plan & Aim` (20 điểm):** tính số ngày bị lùi `goalDelayDays = Math.ceil(upfrontAmount / Math.max(1, dailySurplus))`.
  - **Interactive Shopping & Decision Card:** Render ngay trong timeline chat: người dùng bấm chọn 1 trong 3 sản phẩm (mỗi thẻ có **badge `Sale xịn / Mua ngay` hoặc `Nên đợi`** + **tóm tắt ưu/nhược điểm có nguồn URL** + **thẻ/ví hoàn tiền lợi nhất**), **kéo thanh trượt số tháng trả góp (`3 / 6 / 9 / 12 tháng`) hoặc % trả trước**, toàn bộ bảng 3 phương án & điểm an toàn tính lại **tức thì ở client (< 5ms)** mà không cần gọi lại LLM, kèm nút **`Lưu Wishlist & Canh giá`**, **`Đưa vào Plan & Aim`**, hoặc **`Thanh toán Sandbox / Tạo VietQR`**.

### 1.3. Tự động hóa: Phát hiện hóa đơn từ đâu, Bank Webhook VN & Logic "Ví Ủy Quyền AI" (`Agent Spend Envelope`)
Đây là bài toán kỹ thuật quan trọng nhất về mặt FinTech & pháp lý:

1. **Hóa đơn sắp đến hạn & Tăng phí ẩn được phát hiện từ 3 nguồn (KHÔNG chỉ nhờ người dùng khai tay):**
   - **Nguồn 1 — Khai báo chu kỳ (`PlanItem` & `user_finance_profile`):** Tiền nhà, ngày chốt sao kê thẻ tín dụng, gói cước cố định do user tạo sẵn.
   - **Nguồn 2 — Tự học từ sổ cái (`Recurring Bill & Price-Creep Detector`, học từ Rocket Money & Emma):** Thuật toán quét lịch sử `events` nhóm theo `merchant_canonical` (VD: `EVN`, `VNPT`, `FPT Telecom`, `Netflix`, `Apple iCloud`). Nếu một merchant xuất hiện `≥ 2` lần cách nhau `25–35 ngày` (hoặc `85–95 ngày` theo quý) → tự sinh bản ghi **`Hóa đơn định kỳ phát hiện bởi AI`** dự đoán ngày đến hạn kế tiếp (`lastDate + medianIntervalDays`) và số tiền ước tính (`median` 3 kỳ gần nhất), đồng thời gắn cờ **`Cảnh báo tăng phí định kỳ`** nếu kỳ gần nhất tăng `> 10%` so với trung bình các kỳ trước.
   - **Nguồn 3 — Trích xuất từ OCR hóa đơn/thông báo & Webhook Bank Feed:** Khi user dán ảnh thông báo tiền điện/nước/sao kê thẻ tín dụng (parser trích `due_date`, `bill_code`, `provider`) hoặc khi có giao dịch định kỳ đổ về qua bank webhook.
2. **Logic "Ví Ủy Quyền AI" (`Agent Spend Envelope / Allowance Vault`) — Đối chứng chuẩn quốc tế (Google AP2, Stripe Link Agent Wallet, Visa Trusted Agent, Toss):**
   - **Nguyên tắc an toàn tuyệt đối:** Tại Việt Nam, ngân hàng/ví không mở API cho app bên thứ 3 tự ý rút tiền từ tài khoản chính, và việc trao quyền rút toàn bộ tài khoản chính cho AI là rủi ro nghiêm trọng.
   - **Giải pháp kiến trúc 5 lớp Policy (`fw_commerce.agent_wallets` & `automation_rules`):**
     - Người dùng chủ động **nạp/khoanh riêng một Hạn mức Ví Ủy Quyền AI** (VD: `2.000.000 ₫/tháng`, giống *Allowance Vault* / *Pre-funded Spend Envelope*):
       1. **`perTxLimit` (Trần mỗi giao dịch):** VD `≤ 500.000 ₫` mới đủ điều kiện chạy tự động hóa.
       2. **`monthlyCap` (Trần tháng & Kill-Switch):** Hết hạn mức hoặc user bấm công tắc **Tạm dừng AI Pay** là khóa ngay lập tức.
       3. **`merchantWhitelist` (Danh sách nhà cung cấp được phép):** Chỉ cho phép thanh toán tới các nhà cung cấp hóa đơn đã duyệt (`EVN`, `Sawaco`, `VNPT`, `FPT`, `Tiền nhà`) — **cấm tuyệt đối** chuyển P2P tới số tài khoản lạ.
       4. **`oneTimeIntentToken` (Lệnh thanh toán dùng 1 lần — học từ Stripe Link Agent Wallet):** Mọi lệnh chi đều tạo bản ghi `payment_intent` riêng có `intent_token` hết hạn sau `10 phút`, khóa cứng đúng `amount_vnd`, `merchant_canonical` và `idempotency_key` để ngăn tuyệt đối lỗi trừ tiền 2 lần hoặc tái sử dụng lệnh.
       5. **`stepUpAuth` (Xác thực WebAuthn Passkey — đối chứng chuẩn Google AP2 / FIDO Alliance & Toss):** Bất kỳ lệnh nào vượt `perTxLimit`, sai lệch số tiền `> 20%` so với kỳ trước (VD: tiền điện tự nhiên vọt gấp đôi!), hoặc mua sắm theo luật **Price-Drop Trigger** (giá Wishlist giảm chạm mục tiêu + `Affordability Score ≥ 70`, nâng cấp an toàn từ *Amazon Auto Buy*) đều **bắt buộc xác thực sinh trắc học / Passkey** qua [webauthn.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/webauthn.ts>) + [passkey.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/services/passkey.ts>).
   - **Hai chế độ thực thi (Dùng thật tại VN + Demo tự động trọn vòng):**
     - **Chế độ A — VietQR EMVCo động + Bank Webhook đối soát tự động (học từ SePay / Casso / VietQR NAPAS):** Sinh mã QR chuẩn Napas chứa sẵn ngân hàng, số tài khoản, số tiền và mã định danh đơn `FW-BILL-xxxx` để người dùng quét bằng app **MoMo / Ngân hàng**. Đồng thời cung cấp endpoint **`POST /v2/commerce/bank-webhook`** (xác thực `HMAC / Webhook Secret`, tương thích định dạng biến động số dư của **SePay / Casso**) để khi tiền về hoặc khi kích hoạt webhook đối soát trong demo, hệ thống tự động khớp mã `FW-BILL-xxxx`, chuyển trạng thái `PAID` và ghi bút toán Double-Entry mà không cần chụp lại biên lai!
     - **Chế độ B — Autonomous Sandbox Settlement (Chứng minh luồng tự động hóa tức thì):** Trên Ví Ủy Quyền Sandbox, AI thực thi lệnh thanh toán hóa đơn thỏa mãn đủ 5 lớp policy (hoặc sau khi user chạm Passkey), tiêu hủy `oneTimeIntentToken`, tạo biên lai điện tử `PAID`, tự trừ Ví Ủy Quyền và ghi bút toán **Double-Entry bất biến** vào sổ cái + tự link `PlanItem`.

### 1.4. Kiến trúc Hybrid RAG chuyên sâu (Personal Memory RAG + Financial & Shopping Knowledge RAG)
Đây là điểm nâng tầm kỹ thuật AI cốt lõi so với việc chỉ nhét vài dòng prompt vào LLM (kết hợp mô hình *Money Forward ME* kết nối dữ liệu cá nhân vào LLM, *Knot API* ở cấp từng món hàng và *Perplexity* về trích dẫn nguồn minh bạch):

```mermaid
flowchart TD
    Q["Câu hỏi người dùng (đã ẩn PII)"] --> R["Query Router & Intent Classifier"]
    R -->|"1. Định lượng / Tổng hợp chính xác"| SQL["Structured Text-to-SQL (LEDGER_VIEW_DDL)"]
    R -->|"2. Ngữ nghĩa cá nhân (món hàng SKU, thói quen)"| PM["Personal Memory RAG (pgvector + BM25)"]
    R -->|"3. Kiến thức tài chính / mua sắm chuẩn VN"| KM["Knowledge RAG (Curated Markdown Chunks)"]
    R -->|"4. Giá thị trường / Sản phẩm live"| WEB["Google Search Grounding + Market API"]

    PM -->|"Trả về tập event_id / line_item_id liên quan"| AGG["SQL Deterministic Aggregator (SUM / COUNT / AVG)"]
    SQL --> FUSE["Reciprocal Rank Fusion (RRF) + Grounded Context Builder"]
    AGG --> FUSE
    KM --> FUSE
    WEB --> FUSE
    FUSE --> LLM["Gemini ReAct + Adaptive CoT -> Câu trả lời có Citations 2 nguồn"]
```

1. **Nguyên tắc vàng chống ảo giác số học: *"Vector tìm ID — SQL tính tổng"***:
   - Vector RAG rất giỏi hiểu ngữ nghĩa (VD hỏi *"Dạo gần đây mình hay mua đồ uống giải khát gì nhất và tốn bao nhiêu?"* mà không chứa từ khóa cứng `"cà phê"` hay `"trà"`), nhưng LLM đọc text chunk rất hay cộng nhầm tiền.
   - **Thiết kế chuẩn của FinWeave:**
     - Bước 1: `semantic_search_memory` tìm bằng Hybrid Retrieval (`0.65 * cosine_similarity(pgvector)` + `0.35 * pg_trgm / BM25 lexical` kết hợp qua **RRF**) trên bảng `fw_ai.memory_chunks` để lấy chính xác danh sách `source_ref_id` (`event_id`, `line_item_id`).
     - Bước 2: Dùng ngay tập ID đó chạy truy vấn SQL tất định `SELECT item_name, COUNT(*), SUM(line_total_vnd) FROM fw_commerce.receipt_line_items WHERE id = ANY($1)` (hoặc `ledger_transactions`) → **con số 100% chuẩn xác đến từng đồng**, trích xuất được đúng `FJM Trà thái`, `Vietcoco Nước dừa`, `Highlands Coffee`!
2. **Chi tiết 2 kho RAG:**
   - **Kho A — Personal Memory RAG (`fw_ai.memory_chunks`):**
     - **Nguồn nạp tự động (Event-driven Indexing):** Mỗi khi tạo/sửa `Event`, lưu `receipt_line_items` từ OCR (dữ liệu cấp món hàng kiểu **Knot TransactionLink**), lưu `Goal` hoặc `shopping_watchlist` → chạy qua `sanitizePiiForLlm()` (tuyệt đối không nhúng số tài khoản/SĐT vào vector!) → tạo text chunk có cấu trúc (`"[2026-11-21] Mua sắm tại Siêu thị FujiMart · Món: Vietcoco Nước dừa tươi hộp 330ml · Danh mục: Ăn uống · Nhãn: #Siêu thị · Số tiền: 18.000 ₫"`) → gọi **Gemini Embedding (`gemini-embedding-001`, 768 chiều)** → lưu vào Neon PostgreSQL 16 (`CREATE EXTENSION IF NOT EXISTS vector`).
     - **Fallback 0% sập khi offline / không có key:** Khi không có `GEMINI_API_KEY`, tự động dùng **Lexical TF-IDF + Vietnamese Syllable N-gram + Synonym Expansion** trong bộ nhớ để bộ test và chế độ offline vẫn chạy chính xác.
   - **Kho B — Financial & Shopping Knowledge RAG (`fw_ai.knowledge_chunks`):**
     - Nạp từ thư mục `finweave-backend/knowledge-base/*.md` đã biên tập chuẩn cho bối cảnh Việt Nam (kế thừa chiều sâu tri thức thuế/tài chính bản địa của **Sổ Thu Chi MISA**, có metadata `doc_id`, `title`, `category`, `effective_date`, `source_reference`):
       1. `vn-personal-income-tax.md`: Biểu thuế TNCN lũy tiến, mức giảm trừ gia cảnh bản thân & người phụ thuộc.
       2. `budgeting-and-emergency-fund.md`: Quy tắc `50/30/20` (Needs/Wants/Savings), chỉ số `Safe-to-Spend`, quỹ dự phòng `3–6 tháng`, tỷ lệ nợ DTI an toàn.
       3. `installment-apr-trap.md`: Cách tính lãi suất thực (APR) của chương trình *"trả góp 0% có phí chuyển đổi 3–6%"*, so sánh trả thẳng vs trả góp.
       4. `smart-shopping-playbooks.md`: Checklist mua đồ điện tử/bảo hành chính hãng, cách nhận diện Sale Ảo (kiểu BeeCost), quy tắc săn vé máy bay (trước 21–45 ngày kiểu Hopper), chi phí nuôi xe/ô tô (TCO) tại Việt Nam.
       5. `data-privacy-decree-13.md`: Quyền của chủ thể dữ liệu theo Nghị định 13/2023/NĐ-CP và nguyên tắc cấp quyền tối thiểu Open Banking.
     - Mọi câu trả lời có sử dụng Knowledge RAG đều gắn badge nguồn rõ ràng: **`[Tri thức FinWeave: ...]`** song song với **`[Web: https://...]`** (kiểu trích dẫn minh bạch của Perplexity).

### 1.5. Thống nhất 5 Nhóm Dữ Liệu, 7 Mô Hình Dự Báo & 4 Trụ Cột Quản Trị Dữ Liệu
Toàn bộ yêu cầu của bạn được ánh xạ vào kiến trúc dữ liệu thực tế (tách rõ 2 tầng làm sạch kiểu **Plaid Enrich + Knot API**, mọi mô hình dự báo đều dùng toán học thống kê tin cậy trên quy mô dữ liệu cá nhân):

#### A. Thống nhất 5 nhóm dữ liệu cốt lõi (Canonical Schema `017_momo_ai_core.sql`)
1. **Nguồn tiền & Khử trùng lặp:** Mở rộng metadata cho `Account` gồm thẻ tín dụng (`credit_limit`, `statement_day`, `due_day`), ví điện tử (hỗ trợ ghi nhận `cashback`), và bảng `fw_commerce.debts_and_shared_funds` (nợ cần thu/cần trả, quỹ nhóm gia đình). Khử trùng lặp chuyển khoản nội bộ (`transfer` 2 chân) và chéo nguồn OCR ↔ Bank Webhook (`findSimilarPostedEvent` ±1 ngày).
2. **Đơn hàng & Chi tiết món hàng (Tầng 2 kiểu Knot API + Monarch Multi-Category Split):** Bảng `fw_commerce.receipt_line_items` tách từng dòng món từ hóa đơn OCR FujiMart / đơn TMĐT (`item_name`, `normalized_item`, **`category_id` riêng cho từng dòng món** khi 1 hóa đơn siêu thị có cả Thực phẩm lẫn Gia dụng, `quantity`, `unit_price_vnd`, `shipping_fee_vnd`, `discount_vnd`, `order_status`: `shipping | completed | cancelled | returned`) nối `event_id` về sổ cái (khi `cancelled`/`returned` tự gợi ý liên kết `refund`).
3. **Taxonomy 2 chiều, Chuẩn hóa Merchant (Tầng 1 kiểu Plaid Enrich) & Tự học sửa tay (kiểu Copilot Money):**
   - Cây danh mục chuẩn + ánh xạ tầng nhu cầu **`need_tier`**: `needs` (Thiết yếu) / `wants` (Mong muốn) / `unexpected` (Phát sinh bất ngờ) để AI đánh giá tỷ lệ 50/30/20 chính xác.
   - Bảng & từ điển `merchant_aliases` + hàm `normalizeMerchantName()`: gom `GRAB*A-123`, `GRABFOOD`, `CONG TY TNHH GRAB` → **`Grab`**; `FJM`, `FUJIMART`, `SIEU THI FUJIMART` → **`FujiMart`**; `HIGHLANDS`, `HL COFFEE` → **`Highlands Coffee`**.
   - **Self-Learning Correction Loop:** Khi người dùng chỉnh sửa tên merchant hoặc danh mục của một giao dịch, hệ thống hỏi 1 chạm *"Áp dụng cho tất cả giao dịch tương tự sau này?"* → lưu vào `merchant_aliases` (`default_category_id`, `learned_from_user = true`) để lần nhập/OCR/webhook sau tự phân loại đúng ngay.
4. **Ưu đãi, Thẻ thành viên & Lịch sử giá:**
   - `fw_commerce.payment_perks`: lưu quy tắc hoàn tiền/ưu đãi của thẻ & ví người dùng đang có (VD: *Thẻ tín dụng Cashback 5% Siêu thị, Ví MoMo giảm 20k đơn ≥ 100k*) để AI gợi ý **"Trả bằng ví/thẻ nào lợi nhất?"**.
   - `fw_commerce.shopping_watchlist` + `fw_commerce.wishlist_price_history`: lưu món muốn mua, giá mục tiêu (`target_price_vnd`), cờ kích hoạt **Price-Drop Trigger**, và lịch sử biến động giá theo thời gian để phân tích **Sale Ảo / Sale Xịn**.
5. **Hồ sơ người dùng, Chu kỳ & Ngữ cảnh:** `fw_commerce.user_finance_profile` lưu `payday_of_month` (ngày nhận lương — hỗ trợ tính ngân sách theo chu kỳ nhận lương kiểu **Emma**), `default_statement_day`, chi cố định định kỳ, và `purchase_context` (`personal | family | work | gift`) gắn trên từng giao dịch/Wishlist.

#### B. 7 Mô hình Dự đoán thực tế (khả thi 100% trên dữ liệu cá nhân)
| Nhóm | Mô hình dự đoán | Thuật toán thực thi chuẩn (Deterministic + Statistical) | Output hiển thị cho người dùng |
| :--- | :--- | :--- | :--- |
| **1. Dòng tiền** | **Cashflow Forecasting & Safe-to-Spend** *(Số dư cuối tháng)* | `cash_now + remaining_planned_income - remaining_planned_bills - EMA_daily_burn * days_left` + `safeToSpend = availableCash - upcomingBills30d - goalMonthlyAllocation` ([forecast.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/forecast.ts>)) | Biểu đồ ECharts dải tin cậy + chỉ số **`Safe-to-Spend`** (kiểu Rocket Money/Timo) ngay trên Live HUD |
| **2. Dòng tiền** | **Runway Prediction** *(Ngày "cháy túi")* | `runwayDays = Math.floor(availableCash / weightedBurnRate)` với `weightedBurnRate = 0.6 * burn7d + 0.4 * burn30d` (loại trừ chi ngoại lệ 1 lần) | Badge *"Còn ~18 ngày ngân sách theo tốc độ 380k/ngày"* + ngày cạn dự kiến |
| **3. Dòng tiền** | **Recurring Bill & Price-Creep Prediction** *(Hóa đơn định kỳ & tăng phí ẩn)* | Phát hiện merchant lặp `≥ 2` kỳ cách nhau `25–35 ngày`, ước tính `expectedAmount = median(last3) ± MAD`; gắn cờ **Tăng phí ẩn** khi kỳ gần nhất `> 1.10 * median` (kiểu Rocket Money/Monarch) | Danh sách *"Hóa đơn sắp tới trong 7 ngày"* + cảnh báo gói cước tăng giá kèm nút thanh toán |
| **4. Mua sắm** | **Repurchase / Replenishment** *(Chu kỳ mua lại)* | Tính `medianIntervalDays` giữa các lần mua cùng `normalized_item` trong `receipt_line_items` (sữa, nước khoáng, cà phê…) | Thẻ nhắc *"Nước khoáng Lavie 5L thường hết sau 12 ngày — dự kiến cần mua lại trong 2 ngày tới"* |
| **5. Mua sắm** | **Seasonal Spending** *(Chi tiêu theo mùa/dịp)* | So sánh lịch sử tháng lễ (Tết, `11/11`, `12/12`, sinh nhật) năm trước hoặc áp hệ số mùa vụ chuẩn VN (`1.25x–1.6x`) khi chưa đủ 12 tháng dữ liệu | Cảnh báo sớm trước 30 ngày + nút trích quỹ dự phòng theo mùa |
| **6. Giá & Wishlist** | **Price Drop & Sale-Ảo Prediction** *(Biến động giá kiểu BeeCost/Hopper/Keepa)* | So sánh `currentPrice` với `min90d`, `median90d`, `percentile25` trong `wishlist_price_history` + lịch sự kiện sale ngày đôi (`11/11`, `12/12`, Black Friday) | Nhãn **Sale xịn — Mua ngay** (`≤ P25`) hay **Giá cao / Sale ảo — Nên đợi** (`> 1.12 * median90d`) + kích hoạt **Price-Drop Trigger** khi chạm `target_price_vnd` |
| **7. Mục tiêu** | **Goal Completion Prediction** *(Đạt mục tiêu kiểu Origin/Plum Plan)* | Kết hợp `projectGoal()` + `computeGoalRoadmapAndWorkbook()` với tốc độ tiết kiệm thực tế `actualMonthlySurplusVnd` | Ngày hoàn thành dự kiến & số ngày bị chậm nếu mua món trong Wishlist |

#### C. 4 Trụ cột Quản trị Dữ liệu (Data Governance Center)
1. **Bảo mật & Quyền riêng tư:**
   - TLS trên đường truyền (`Cloudflare Edge SSL` + Neon `sslmode=require`).
   - **AES-256-GCM Application-Level Envelope Encryption** cho các trường nhạy cảm lưu thêm (`account_ref`, `bill_customer_code`, `delivery_address`) bằng khóa server `FW_DATA_ENCRYPTION_KEY`.
   - Ẩn danh PII trước khi gửi LLM/Embedding (`sanitizePiiForLlm`), bảng lưu **Consent Log theo Nghị định 13/2023/NĐ-CP** (thời điểm đồng ý mục đích xử lý dữ liệu & bật/tắt AI).
2. **Quản lý Nguồn gốc & Lịch sử (`Data Lineage`):**
   - Mọi giao dịch gắn rõ `source_type` (`bank_webhook`, `ocr_receipt`, `csv_import`, `manual`, `agent_sandbox`) và `confidence_score` (`1.0` cho ngân hàng/nhập tay, `0.7–0.95` cho OCR).
   - Bảng `fw_ai.ai_audit_trail` ghi nhận mọi hành động AI (prompt đã che PII, tool/SQL đã gọi, đề xuất gộp/đổi danh mục, lệnh thanh toán Agent) kèm **nút Hoàn tác (`Undo`)** cho các thay đổi danh mục/gộp trùng.
3. **Kiểm soát Chất lượng Dữ liệu (`Data Quality & Hygiene Agent`):**
   - Quy tắc chống trùng đa nguồn (`±1 ngày`, chéo OCR ↔ Bank Webhook ↔ Manual).
   - **Outlier & Sanity Validator:** Tự phát hiện lỗi đọc nhầm đơn vị (VD OCR đọc `50.000 ₫` thành `50.000.000 ₫` khi lớn hơn `> 5x` median danh mục hoặc `> 50%` thu nhập tháng), kiểm tra ngày tương lai, tiền tệ `VND/USD` → gắn cờ vàng bắt buộc người dùng xác nhận.
   - Nút **`AI Dọn sạch sổ cái`** (`/v2/ai/hygiene-scan`) gộp tất cả vấn đề (chưa phân loại, tên merchant bẩn, trùng nghi ngờ, giao dịch bất thường) xử lý 1 chạm.
4. **Quyền kiểm soát của Người dùng (`User Data Control` — theo tinh thần Open Banking Tink PSD2/PSD3):**
   - Công tắc bật/tắt từng nguồn dữ liệu & chọn **3 mức quyền AI có thời hạn hiệu lực & thu hồi 1 chạm**: `Chỉ đọc (Read-Only)` / `Đồng hành đề xuất (Co-Pilot)` / `Ví Ủy Quyền có hạn mức (Auto-Envelope)`.
   - Nút **Xuất toàn bộ dữ liệu (JSON + CSV/Excel)** và nút **Xóa vĩnh viễn bộ nhớ AI / Dữ liệu cá nhân (`Right to be Forgotten`)**.

---

## Phần 2: Kiến Trúc Deploy Full-Stack Live (`$0` Dựa Trên Hạ Tầng Sẵn Có)

Tận dụng trực tiếp kiến trúc production đã có trong [HUONG-DAN-DEPLOY-0-DONG.md](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/docs/HUONG-DAN-DEPLOY-0-DONG.md>):

```mermaid
flowchart LR
    B["Trình duyệt / Mobile PWA (Giám khảo & Người dùng)"] -->|"HTTPS + WebAuthn Passkey"| CF["Cloudflare Pages (finweave-web: VITE_DATA_MODE=backend)"]
    CF -->|"/v2/* Reverse Proxy"| WK["Cloudflare Worker / HTTPS Origin"]
    WK --> BE["finweave-backend (Fastify Node 24 · FW_MODE=production)"]
    BE -->|"SSL + RLS + pgvector"| PG["Neon Cloud PostgreSQL 16 (Ledger + 017_momo_ai_core.sql)"]
    BE -->|"HTTPS (PII Masked)"| GEM["Gemini API (Flash/Thinking + Search Grounding + Vision + Embedding + Audio)"]
    BE -->|"Live Quotes"| MKT["PNJ / BTMC / VNDIRECT Market Collector"]
    WH["SePay / Casso / Sandbox Bank Webhook"] -->|"HMAC + FW-BILL-xxxx"| BE
```

- **Trải nghiệm dùng thử 1 chạm cho Ban Giám khảo:**
  - Tại màn hình đăng nhập production, bên cạnh **Đăng ký / Đăng nhập Passkey thật**, cung cấp nút **"Trải nghiệm ngay với Sandbox Giám khảo (1 chạm)"**: tạo nhanh một phiên workspace cô lập đã nạp sẵn **3 tháng lịch sử giao dịch đa kênh (TPBank, MoMo/ZaloPay, Tiền mặt), hóa đơn FujiMart 6 món chi tiết đa danh mục, 2 hóa đơn định kỳ sắp đến hạn (gồm 1 gói bị tăng phí ẩn), 2 món Wishlist có lịch sử giá 90 ngày, 1 Ví Ủy Quyền AI 2.000.000 ₫ và 1 mục tiêu Mua nhà** → Giám khảo test được toàn bộ 9 trụ cột trong 3 phút mà không tốn công nhập liệu từ đầu!

---

## Phần 3: Lộ Trình Triển Khai 6 Sprint & Gateway Nghiệm Thu Cứng (`GATE M0` → `GATE M5`)

> **Quy tắc vận hành:** Kết thúc mỗi Sprint phải chạy toàn bộ kiểm thử tự động + kịch bản nghiệm thu của **GATE** tương ứng. Nếu bất kỳ tiêu chí nào **FAIL**, **DỪNG** để sửa triệt để trước khi sang Sprint tiếp theo.

### SPRINT M0: Thống Nhất 5 Nhóm Dữ Liệu, Làm Sạch 2 Tầng & Tự Học Sửa Tay (`017_momo_ai_core.sql`)
**Mục tiêu:** Đặt móng dữ liệu hợp nhất (cấp dòng món hàng đa danh mục kiểu Knot + Monarch, chuẩn hóa merchant kiểu Plaid Enrich, tự học từ sửa tay kiểu Copilot Money, nhu cầu Needs/Wants, ưu đãi thẻ/ví, Wishlist) và động cơ làm sạch dữ liệu.
- **Triển khai:**
  1. Tạo migration cộng thêm `finweave-backend/database/runtime/017_momo_ai_core.sql` (schema `fw_commerce` + `fw_ai`): `receipt_line_items` (có `category_id` riêng từng dòng), `merchant_aliases` (có `default_category_id`, `learned_from_user`), `payment_perks`, `shopping_watchlist` (có `target_price_vnd`, `auto_alert_enabled`), `wishlist_price_history`, `user_finance_profile`, `agent_wallets`, `payment_intents` (One-Time Token), `automation_rules`, `ai_audit_trail`, `user_data_consents`, `memory_chunks` (`vector(768)`), `knowledge_chunks` (`vector(768)`).
  2. Viết module chuẩn hóa `finweave-backend/src/runtime/data-hygiene.ts` & mirror domain `finweave-web/src/domain/data-hygiene.ts`:
     - `normalizeMerchantName()` + `learnMerchantCorrection()` (gom biến thể Grab/FujiMart/Highlands/Shopee/VNPT/EVN… và tự học quy tắc mới khi user sửa tay).
     - `classifyNeedTier()` (`needs | wants | unexpected`).
     - `detectOutlierAndQualityIssues()` (chặn số tiền bất thường OCR `> 5x` median hoặc `> 50%` thu nhập, phát hiện thiếu danh mục, trùng lặp `±1` ngày, tên merchant bẩn).
  3. Mở rộng parser OCR (`screenshot-fields.ts` & `ai-agent.ts`) tách mảng `lineItems[]` từ hóa đơn siêu thị FujiMart (6 món với đơn giá/số lượng và **danh mục riêng theo từng dòng**) lưu kèm `Event` và đưa vào `LEDGER_VIEW_DDL`.
  4. Tạo endpoint `POST /v2/ai/hygiene-scan` & `POST /v2/ai/hygiene-apply` (có preview + lưu `ai_audit_trail` để Undo).
- **🚦 GATE M0:**
  - [x] `tsc --noEmit` + `verify-pins.ts` **PASS** (0 sửa đổi contract pin).
  - [x] Unit test kiểm chứng: `normalizeMerchantName("GRAB*A-123")` → `"Grab"`, `learnMerchantCorrection()` áp dụng thành công cho giao dịch mới, tách 6 `receipt_line_items` (gồm tách danh mục đa nhóm) từ mẫu FujiMart, outlier guard chặn hóa đơn OCR đọc nhầm `50.000.000 đ` thay vì `50.000 đ`, và `hygiene-scan` phát hiện đủ 4 loại vấn đề dữ liệu.

---

### SPRINT M1: AI-First Copilot Workspace, Live HUD (`Safe-to-Spend`), Weekly Recap & Dual-Path Voice (`vi-VN`)
**Mục tiêu:** Biến AI từ tab phụ `/ai` thành **mặt tiền trung tâm tạo ra giá trị** nhưng vẫn cân bằng số liệu rõ ràng kiểu Monarch Money & Rocket Money.
- **Triển khai:**
  1. Nâng cấp trải nghiệm trang chủ **AI-First Copilot** (`/ai` làm trung tâm + thanh **Live Financial HUD** bên phải/trên gồm: Số dư khả dụng, **`Safe-to-Spend`** sau khi trừ hóa đơn định kỳ & phần trích hũ mục tiêu, Runway ngày dự kiến, Hóa đơn sắp tới trong 7 ngày, chuyển 1 chạm sang Dashboard chi tiết `/home`, `/transactions`, `/plan`).
  2. Xây dựng **Proactive Daily Briefing & AI Weekly Recap Card** (`GET /v2/ai/briefing`): mỗi phiên mới, AI tự tổng hợp tình hình dòng tiền, **so sánh chi tiêu tuần này vs trung bình 4 tuần**, cảnh báo gói định kỳ tăng phí (*Subscription Price Creep*), hóa đơn sắp tới và 3 câu hỏi hành động gợi ý theo đúng ngữ cảnh sổ cái.
  3. Triển khai **Dual-Path Voice Input (`vi-VN`)**:
     - Component `VoiceInputButton.tsx`: ưu tiên `SpeechRecognition` (`vi-VN`), tự fallback sang `MediaRecorder` → `POST /v2/ai/transcribe` (Gemini Multimodal Audio) trên Safari/Firefox, ẩn sạch khi trình duyệt không hỗ trợ.
  4. Tạo **Demo Contest Seed Preset (`F-MOMO-DEMO`)** chứa 3 tháng giao dịch đa kênh, hóa đơn 6 món đa danh mục, gói định kỳ có dấu hiệu tăng phí, Wishlist có lịch sử giá 90 ngày, thẻ ưu đãi cashback và hóa đơn sắp đến hạn.
- **🚦 GATE M1:**
  - [x] Playwright E2E xác nhận mở app thấy ngay AI Copilot + Live Financial HUD (có `Safe-to-Spend`) + Proactive Briefing & Weekly Recap hiển thị số liệu khớp 100% với sổ cái, responsive mobile `390x844` không tràn ngang (`scrollWidth <= innerWidth`), Privacy Mask che sạch HUD & Briefing.
  - [x] Unit & mock test cho Dual-Path Voice (`SpeechRecognition` mock + `/v2/ai/transcribe` audio endpoint).

---

### SPRINT M2: Universal Shopping Copilot (3 Purchase Tiers), Sale-Ảo Verdict & Interactive Decision Matrix
**Mục tiêu:** Hoàn thiện mảnh ghép đột phá nhất của cuộc thi — **Trợ lý Mua sắm gắn trực tiếp Sổ cái, Lịch sử giá, Đánh giá sản phẩm & Mục tiêu**.
- **Triển khai:**
  1. Xây dựng engine quyết định thuần `finweave-backend/src/runtime/shopping-decision.ts` & `finweave-web/src/domain/shopping-decision.ts`:
     - `classifyPurchaseTier(priceVnd, query)` (`tier1_retail | tier2_lifestyle_travel | tier3_major_asset`).
     - `analyzePriceSignal(currentPrice, priceHistory)` (học từ BeeCost/Hopper/Keepa): trả nhãn `great_deal_buy_now | fair_price | overpriced_wait` kèm `%` chênh lệch so với `median90d`/`min90d`.
     - `simulatePurchaseDecision(storeOrFacts, item, options)`: tính **Affordability Score (`0–100`)** dựa trên `Safe-to-Spend`, 3 phương án *(Trả thẳng / Trả góp 0% có phí chuyển đổi / Tiết kiệm đợi)*, số ngày trễ `Goal`, ước tính TCO/tháng cho Tier 3 (xe/ô tô), và chọn phương thức thanh toán tối ưu từ `payment_perks` (hoàn tiền/voucher cao nhất).
  2. Mở rộng `REACT_FUNCTION_DECLARATIONS` trong [ai-function-calling.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-function-calling.ts>):
     - Tool 7: `search_shopping_products` (Gemini Search Grounding trả 3 sản phẩm/vé/mẫu xe kèm **`pros[]`, `cons[]` tóm tắt kiểu Shopee AI** và URL citations thật).
     - Tool 8: `evaluate_purchase_affordability` (chạy `simulatePurchaseDecision` + `analyzePriceSignal` trên dữ liệu sổ cái thực).
     - Tool 9: `manage_wishlist` (thêm/theo dõi giá + đặt **Price-Drop Trigger** có ngưỡng `target_price_vnd`).
  3. Xây dựng UI **`AiShoppingDecisionCard`** trong `AiActionCards.tsx`:
     - Hiện 3 thẻ sản phẩm kèm badge **`Sale xịn — Mua ngay`** / **`Nên đợi`**, 2 ưu điểm / 1 lưu ý, link nguồn và gợi ý thẻ/ví hoàn tiền lợi nhất.
     - Kéo thanh trượt số tháng trả góp (`3–24 tháng`) hoặc chọn sản phẩm khác → điểm an toàn (`0–100`), `Safe-to-Spend`, `goalDelayDays` tự tính lại tức thì.
     - Tích hợp trọn vẹn với **Interactive CoT**: user bấm `Chỉnh bước` đổi ngân sách (VD *"Chỉ tìm dưới 3 triệu"*) để AI lọc & tính lại.
- **🚦 GATE M2:**
  - [x] Backend + Frontend Unit Test cho cả 3 Tier: (1) Quần áo/gia dụng `800k` + phân loại `Sale xịn / Nên đợi`, (2) Tai nghe/vé máy bay `4,5 triệu` (3 phương án + điểm `0–100` + `goalDelayDays`), (3) Ô tô `700 triệu` (giá lăn bánh + TCO + DTI + nối `Plan & Aim`).
  - [x] Playwright E2E xác nhận kéo thanh trượt trả góp trên `AiShoppingDecisionCard`, lưu Wishlist & đặt ngưỡng canh giá thành công, và tuân thủ Privacy Mask (`•••••• ₫`).

---

### SPRINT M3: 3-Way Hybrid RAG (Personal Memory `pgvector` + Knowledge RAG + Vector→SQL)
**Mục tiêu:** Đưa tìm kiếm ngữ nghĩa và tri thức chuyên sâu đạt chuẩn kỹ thuật cao nhất với **0% ảo giác số học**.
- **Triển khai:**
  1. Tạo module `finweave-backend/src/runtime/ai-rag.ts`:
     - `embedText()` gọi Gemini Embedding API (`GEMINI_EMBEDDING_MODEL`, mặc định `gemini-embedding-001`, 768 chiều) kèm fallback lexical Vietnamese N-gram + TF-IDF khi offline.
     - `indexWorkspaceMemory()` tự động đồng bộ `events`, `receipt_line_items`, `shopping_watchlist`, `goals` (đã qua `sanitizePiiForLlm()`) vào `fw_ai.memory_chunks`.
     - `hybridRetrieveMemory()` chạy song song Vector Cosine (`pgvector`) + Lexical BM25/Trigram → gộp bằng **Reciprocal Rank Fusion (RRF)** → trả về `source_ref_id[]` để SQL chạy `SUM`/`COUNT`/`AVG` chính xác tuyệt đối.
  2. Biên tập và nạp 5 tài liệu tri thức chuẩn Việt Nam vào `finweave-backend/knowledge-base/` (`vn-personal-income-tax.md`, `budgeting-and-emergency-fund.md`, `installment-apr-trap.md`, `smart-shopping-playbooks.md`, `data-privacy-decree-13.md`) vào `fw_ai.knowledge_chunks`.
  3. Thêm Tool 10 (`semantic_search_memory`) & Tool 11 (`search_knowledge_base`) vào ReAct Loop và hiển thị nguồn trích dẫn kép (`[Tri thức FinWeave]` + `[Web URL]`) trên UI.
- **🚦 GATE M3:**
  - [x] Automated RAG Eval Suite (`tests/ai-rag.test.ts`):
    1. Câu hỏi ngữ nghĩa không chứa từ khóa cứng (*"Dạo này mình hay mua đồ uống giải khát gì nhất và tốn bao nhiêu?"*) tìm đúng `Trà thái`, `Nước dừa`, `Highlands Coffee` từ `receipt_line_items` + `events` và cộng tổng **sai số = 0 ₫**.
    2. Câu hỏi tri thức (*"Trả góp 0% nhưng thu phí chuyển đổi 5% trong 6 tháng thì lãi thực là bao nhiêu?"* & *"Thuế TNCN khi lương 30 triệu với 1 người phụ thuộc?"*) trích đúng nguồn `knowledge-base` nội bộ.
    3. Kiểm tra không có PII (`SĐT`, `email`, `số tài khoản`) xuất hiện trong `fw_ai.memory_chunks`.

---

### SPRINT M4: 7 Mô Hình Dự Báo Chủ Động, Bank Webhook VN & Ví Ủy Quyền AI (One-Time Token + Passkey + VietQR)
**Mục tiêu:** Hoàn thiện năng lực dự đoán trước rủi ro và tự động hóa thanh toán an toàn đạt chuẩn quốc tế (AP2/Stripe Link) lẫn thực chiến Việt Nam (SePay/Casso/VietQR).
- **Triển khai:**
  1. Xây dựng `finweave-backend/src/runtime/ai-forecasting.ts` & `finweave-web/src/domain/ai-forecasting.ts` triển khai đủ **7 mô hình dự báo** *(Cashflow & Safe-to-Spend, Runway Days, Recurring Bill & Price-Creep Detector, Repurchase Cycle từ `receipt_line_items`, Seasonal Spending Alert, Wishlist Price Drop & Sale-Ảo, Goal Completion)* kết hợp [forecast.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/forecast.ts>).
  2. Thêm Tool 12 (`forecast_financial_radar`) trả về biểu đồ dự báo ECharts vùng tin cậy ngay trong chat AI.
  3. Xây dựng **Agent Spend Envelope, One-Time Intent & Bank Webhook (`finweave-backend/src/runtime/agent-wallet.ts`)**:
     - Quản lý Ví Ủy Quyền AI (`monthlyCap`, `perTxLimit`, `merchantWhitelist`, `paused` kill-switch) + **Price-Drop Trigger Guard** (chỉ đề xuất mua tự động khi giá `≤ target_price_vnd` và `Affordability Score ≥ 70`).
     - Tool 13 (`prepare_bill_or_checkout`): phát hành **One-Time Payment Intent Token** (`expires_at = +10m`, khóa cứng `amount` + `merchant` + `FW-BILL-xxxx`), tạo **mã VietQR EMVCo động** và luồng **Sandbox Settlement** yêu cầu **WebAuthn Passkey** khi vượt `perTxLimit`, lệch số tiền `> 20%`, hoặc mua sắm mới.
     - Tạo endpoint **`POST /v2/commerce/bank-webhook`** (xác thực chữ ký/secret kiểu **SePay / Casso**) tự khớp mã chuyển khoản `FW-BILL-xxxx` với Payment Intent đang chờ → tự chuyển trạng thái `PAID`, ghi bút toán Double-Entry vào sổ cái và tự link `PlanItem`.
- **🚦 GATE M4:**
  - [x] Unit test kiểm chứng cả 7 mô hình dự báo (đúng ngày cháy túi Runway, phát hiện đúng hóa đơn lặp 30 ngày + cảnh báo tăng phí `> 10%`, nhắc mua lại nước khoáng từ `receipt_line_items`, phân loại đúng `Sale xịn / Nên đợi`).
  - [x] Security & Automation Test: chặn tuyệt đối thanh toán P2P ngoài whitelist, chặn vượt `monthlyCap`, chặn replay `oneTimeIntentToken` đã dùng/hết hạn, bắt buộc step-up Passkey khi vượt `perTxLimit` hoặc hóa đơn tăng bất thường `> 20%`, test webhook `POST /v2/commerce/bank-webhook` khớp `FW-BILL-xxxx` tự hạch toán sổ cái, và Playwright E2E trọn luồng *Phát hiện hóa đơn → Preview/Passkey → Thanh toán Sandbox/VietQR → Tự hạch toán Double-Entry*.

---

### SPRINT M5: Trung Tâm Quản Trị Dữ Liệu (4 Trụ Cột), Deploy Live Toàn Phần & Diễn Tập Demo
**Mục tiêu:** Hoàn thiện Data Governance chuẩn FinTech/Open Banking và đưa toàn bộ hệ thống lên môi trường Production HTTPS dùng thử được ngay.
- **Triển khai:**
  1. **Màn hình Trung tâm Quản trị Dữ liệu & Quyền AI (`/privacy-center`):**
     - **Security & Privacy:** Hiển thị trạng thái mã hóa TLS/AES-256-GCM, xem danh sách PII đã bị ẩn trước khi gửi LLM, bảng đồng ý xử lý dữ liệu theo Nghị định 13/2023/NĐ-CP.
     - **Data Lineage & Audit:** Xem nguồn gốc từng giao dịch (`bank_webhook` / `ocr_receipt` / `manual` / `agent_sandbox`) + nhật ký `ai_audit_trail` có nút **Hoàn tác (`Undo`)** các thao tác gộp/đổi danh mục do AI đề xuất.
     - **Data Quality:** Nút chạy **`AI Dọn sạch sổ cái`** xử lý ngoại lệ OCR, trùng lặp, merchant bẩn 1 chạm và quản lý các quy tắc tự học `merchant_aliases`.
     - **User Control (tinh thần Open Banking Tink PSD2/PSD3):** Công tắc nguồn kết nối, chọn mức quyền AI có thời hạn & thu hồi 1 chạm (`Read-Only` / `Co-Pilot` / `Auto-Envelope`), **Export toàn bộ dữ liệu (JSON + CSV/Excel)** và **Xóa vĩnh viễn bộ nhớ AI / Dữ liệu (`Right to be Forgotten`)**.
  2. **Deploy Full-Stack Production Live (`$0` Stack):**
     - Chạy migration `001..017` + `CREATE EXTENSION IF NOT EXISTS vector` trên **Neon Cloud PostgreSQL 16**.
     - Deploy **Backend Fastify (`FW_MODE=production`)** có `GEMINI_API_KEY`, `FW_DATA_ENCRYPTION_KEY`, `FW_BANK_WEBHOOK_SECRET`, `RP_ID` khớp domain live và CORS cho Cloudflare Pages.
     - Deploy **Frontend (`VITE_DATA_MODE=backend`)** lên Cloudflare Pages kèm nút **"Trải nghiệm Sandbox Giám khảo 1 chạm"**.
- **🚦 GATE M5 (Release & Contest Submission Gate):**
  - [x] **Backend Full Suite:** `tsc --noEmit`, `verify-pins.ts` PASS, toàn bộ `node --test` (gồm AI, RAG, Shopping Decision, 7 Forecasting Models, Agent Wallet Policy, One-Time Token, Bank Webhook, OCR 9/9 mẫu, Security/Passkey) → **100% PASS** (`137/137` tests across 18 suites).
  - [x] **Frontend & E2E Full Suite:** `tsc --noEmit`, Vitest **100% PASS** (`36/36` files, `211/211` tests), `be19-check.cjs build` (web + admin) & `mockbuild` **PASS**, toàn bộ Playwright E2E M1–M5 (desktop + mobile `390x844` + Privacy Mask) **100% PASS** (`8/8`).
  - [ ] **Live Smoke Test trên URL Deploy thật:** Giám khảo mở link live từ trình duyệt ẩn danh → bấm Demo 1 chạm → chạy mượt cả 4 phân cảnh trong kịch bản 3 phút (Voice/Chat + OCR 6 món đa danh mục + Shopping Decision có Sale-Ảo & Pros/Cons + Hybrid RAG + Sandbox/VietQR Bill Pay + Privacy Audit Center) với **0 lỗi console / 0 lỗi 5xx**.

---

## Phần 4: Kịch Bản Demo 3 Phút Trình Diễn Trước Ban Giám Khảo MoMo

1. **0:00 – 0:40 | AI-First Workspace, `Safe-to-Spend`, Weekly Recap & OCR tách đa danh mục:**
   - Mở URL live → bấm **"Dùng thử Demo Giám khảo"** → AI tự chào bằng **Proactive Briefing & Weekly Recap** (hiển thị **`Safe-to-Spend`**, cảnh báo gói cước tăng phí ẩn + hóa đơn Internet VNPT 3 ngày nữa + Runway 19 ngày).
   - Dán (`Ctrl+V`) ảnh hóa đơn siêu thị FujiMart ngay vào chat → OCR tách sạch 6 món tiếng Việt có dấu (tự tách danh mục riêng cho từng dòng món kiểu Monarch + Knot) + cảnh báo trùng `±1` ngày + bấm **Lưu tất cả** → số dư, `#Tag`, `PlanAimSheet` Live-Sync và chỉ mục Vector RAG tự cập nhật ngay.
2. **0:40 – 1:40 | Trợ lý Mua sắm gắn Sổ cái + Sale Ảo / Pros-Cons + Ma trận Quyết định + Interactive CoT:**
   - Nhấn nút **Voice (`vi-VN`)** hoặc gõ: *"Tìm giúp mình tai nghe chống ồn khoảng 4 triệu đáng mua nhất, xem tháng này ví mình mua nổi không?"*
   - AI gọi song song Web Grounding + SQL sổ cái + `simulatePurchaseDecision()` → hiện **Shopping & Decision Card** (3 mẫu tai nghe kèm **2 ưu/1 nhược có nguồn**, nhãn **`Sale xịn — Mua ngay` / `Nên đợi`**, gợi ý thẻ cashback lợi nhất, điểm an toàn `62/100` + kéo thanh trượt trả góp 6 tháng ngay trên card).
   - Mở **`Quá trình suy luận AI`** → bấm **`Chỉnh bước 3`** đổi sang *"Chỉ mua tối đa 2,5 triệu để không chậm mục tiêu mua nhà"* → AI giữ nguyên ngữ cảnh, tính lại phương án tối ưu điểm `88/100` và cho phép đặt **Price-Drop Trigger** canh giá tự động.
3. **1:40 – 2:25 | Hybrid RAG sâu từng món + Dự báo chủ động + Ví Ủy Quyền AI (AP2 Passkey + VietQR/Webhook):**
   - Hỏi ngữ nghĩa: *"Dạo gần đây mình hay mua đồ uống giải khát gì nhất và tốn bao nhiêu?"* → Vector tìm đúng `Trà thái`, `Nước dừa`, `Highlands Coffee` → SQL cộng chuẩn xác **0% ảo giác** + nhắc chu kỳ mua lại (`Repurchase Prediction`).
   - Bấm xử lý hóa đơn Internet VNPT sắp đến hạn trên **Ví Ủy Quyền AI** → phát hành **One-Time Payment Intent**, hiện **VietQR động (`FW-BILL-xxxx`)** hỗ trợ đối soát Bank Webhook (kiểu SePay/Casso) & **Sandbox Pay có xác thực Passkey** → thanh toán thành công và tự hạch toán sổ cái Double-Entry.
4. **2:25 – 3:00 | Quản trị Dữ liệu chuẩn FinTech & Open Banking:**
   - Bật **Privacy Mask** (`•••••• ₫`) → mở **Trung tâm Quản trị Dữ liệu & Quyền AI** cho giám khảo thấy log PII đã che trước khi gửi Gemini, `Data Lineage` nguồn gốc dữ liệu, quy tắc merchant tự học, nút **Hoàn tác AI (`Undo`)**, 3 mức phân quyền AI thu hồi 1 chạm và nút **Export / Xóa vĩnh viễn dữ liệu** theo Nghị định 13/2023/NĐ-CP.

---

## Phần 5: Bảng Theo Dõi Tiến Độ Sprint & Gateway

| Sprint | Phạm vi chính | Tiêu chí qua Gateway (`PASS Criteria`) | Trạng thái |
| :---: | :--- | :--- | :---: |
| **Sprint M0** | Schema `017_momo_ai_core.sql`, 5 nhóm dữ liệu thống nhất, `receipt_line_items` tách đa danh mục, chuẩn hóa Merchant 2 tầng & tự học sửa tay | `verify-pins` PASS; tách 6 món FujiMart đa danh mục; tự học `merchant_aliases`; chặn outlier OCR; `hygiene-scan` PASS | ✅ PASS (GATE M0) |
| **Sprint M1** | AI-First Workspace + Live HUD (`Safe-to-Spend`) + Proactive Briefing & Weekly Recap + Dual-Path Voice (`vi-VN`) + Demo Preset | E2E desktop/mobile `390px` PASS; Privacy Mask sạch; `Safe-to-Spend` khớp sổ cái; Voice 2 lớp hoạt động | ✅ PASS (GATE M1) |
| **Sprint M2** | Universal Shopping Copilot (3 Tiers) + `Sale Ảo / Pros-Cons` + `simulatePurchaseDecision()` + Interactive Shopping Card + Price-Drop Trigger | Unit test đủ 3 Tier (`800k`, `4.5M`, `700M`) & nhãn giá; slider & Wishlist canh giá E2E PASS | ✅ PASS (GATE M2) |
| **Sprint M3** | 3-Way Hybrid RAG (`pgvector` Personal Memory + 5 Knowledge Docs chuẩn VN + Vector→SQL) | Câu hỏi ngữ nghĩa cộng tổng sai số `0 ₫`; trích dẫn 2 nguồn; 0 rò rỉ PII | ✅ PASS (GATE M3) |
| **Sprint M4** | 7 Mô hình Dự báo (+ Price-Creep) + Ví Ủy Quyền AI (5 lớp Policy, One-Time Token, AP2 Passkey, VietQR & SePay/Casso Bank Webhook) | Chặn ngoài whitelist/quá hạn mức/replay token; Passkey step-up, Webhook đối soát & Sandbox Pay E2E PASS | ✅ PASS (GATE M4) |
| **Sprint M5** | 4 Trụ cột Data Governance Center (Open Banking scope/revoke) + Deploy Full-Stack Live HTTPS + Demo 3 phút | Full Backend + Vitest + Build + Playwright PASS; URL Live smoke test 0 lỗi | ✅ PASS (Code/Tests/Build) · Chờ Deploy Live |
