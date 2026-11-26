# Giải phẫu Logic Hệ thống & Kiến trúc Liên kết FinWeave (Cập nhật sau Phase 0–5 & MoMo TechDay Sprint M0 → M6)

> **Tài liệu kỹ thuật đối chiếu trực tiếp mã nguồn hiện tại** (`finweave-web`, `finweave-backend`, `infra/cloudflare`) trên nhánh **`momo-contest`** sau khi hoàn tất **Phase 0 → Phase 5 (`GATE 0 → GATE 5 PASS`)** và **Sprint M0 → Sprint M6 (`Final Hardening & Production Readiness`)**.
> Tài liệu duy nhất tại `finweave/logic-module.md` mô tả chính xác kiến trúc nội bộ của **5 lớp/module liên thông (`M1: Sổ cái, Đa nguồn & Data Hygiene` — `M2: Plan & Aim` — `M3: AI-First Copilot, Shopping, Hybrid RAG & Dự báo` — `M4: Ví Ủy Quyền AI, Passkey AP2 & VietQR/Bank Webhook` — `M5: Trung tâm Quản trị Dữ liệu 4 Trụ cột`)**, lược đồ hợp nhất 5 nhóm dữ liệu (`017_momo_ai_core.sql`), bảng CRUD/API hiện hành, trạng thái **10 điểm đứt gãy logic đã xử lý**, **PostgreSQL JSONB/SAVEPOINT hardening (M6)** và phạm vi kiểm chứng thực tế.

---

## 1. Sơ đồ Kiến trúc Tổng thể & Liên kết 5 Lớp Hệ thống

```mermaid
flowchart LR
    U["Người dùng (Web / Mobile PWA / Voice vi-VN / Ctrl+V OCR)"]

    subgraph M1["Module 1: Sổ cái Bất biến, Đa kênh & Data Hygiene"]
        TX["Transactions.tsx & Details.tsx"]
        CMD["commands.ts / finance.ts (Double-Entry + Cảnh báo trùng #8)"]
        OCR["screenshot-ocr.ts & screenshot-fields.ts (WinOCR / Vision + Đa danh mục SKU)"]
        HYG["data-hygiene.ts (Chuẩn hóa Merchant 2 tầng + Tự học + Outlier Guard)"]
        TAG["tag-rules.ts ([#Tag] Auto-Tag)"]
    end

    subgraph M2["Module 2: Plan & Aim & Ngân sách"]
        MB["MonthlyBudget.tsx & monthly-budget.ts (Ngân sách + #Tag #9)"]
        PL["Plan.tsx & planning.ts (Auto-Match 1 chạm #5)"]
        PAS["PlanAimSheet.tsx & plan-aim-engine.ts (Excel 3 Sheet + Live-Sync #6)"]
    end

    subgraph M3["Module 3: AI-First Copilot, Shopping, Hybrid RAG & Radar Dự báo"]
        HUD["AiWorkspaceHud.tsx & Assistant.tsx (Route mặc định /ai + Safe-to-Spend + Weekly Recap)"]
        VOICE["VoiceInputButton.tsx & ai-voice.ts (Web Speech vi-VN + /v2/ai/transcribe)"]
        ORCH["ai-function-calling.ts & ai-agent.ts (ReAct 15 Tools + Adaptive CoT + Sửa bước 2 chiều)"]
        SQL["ai-text-to-sql.ts (LEDGER_VIEW_DDL + Self-Healing SQL)"]
        SHOP["shopping-decision.ts (3 Tiers + Sale Ảo + Ma trận 0-100 + Wishlist)"]
        RAG["ai-rag.ts (Gemini Embedding 768d + Lexical RRF + Vector -> SQL + 5 Docs VN)"]
        FCR["ai-forecasting.ts & forecast.ts (7 Mô hình Dự báo + Monte Carlo ECharts)"]
        GRD["ai-guardrails.ts (PII Redaction + Zero-Trust + Balanced Market Analysis)"]
    end

    subgraph M4["Module 4: Tự động hóa Thanh toán Có Kiểm soát"]
        WAL["agent-wallet.ts (5-Layer Spend Envelope + One-Time Intent Token)"]
        PAY["AiPaymentIntentCard & passkey.ts (AP2 WebAuthn Passkey + VietQR EMVCo)"]
        WHK["/v2/commerce/bank-webhook (SePay / Casso Auto-Reconcile FW-BILL-xxxx)"]
    end

    subgraph M5["Module 5: Quản trị Dữ liệu 4 Trụ cột (/privacy-center)"]
        PRV["PrivacyCenter.tsx & data-governance.ts (Nghị định 13 + Audit Undo + AI Tier + Export/Forget)"]
    end

    U --> HUD
    U --> TX
    U --> VOICE --> HUD
    OCR -->|"Line-items đa danh mục"| CMD
    CMD <-->|"2-Layer Hygiene + Merchant Learn"| HYG
    CMD -->|"posted events & balances"| M2
    TAG -->|"#Tag breakdown"| MB
    CMD -->|"Auto-Match & Live-Sync Actual"| PL
    CMD -->|"syncWorkbookActualsFromLedger"| PAS
    PAS -->|"Áp dụng sang Ngân sách tháng"| MB

    HUD <-->|"/v2/ai/briefing & agent"| GRD --> ORCH
    ORCH <--> SQL
    ORCH <--> SHOP
    ORCH <--> RAG
    ORCH <--> FCR
    CMD -->|"PII-safe indexing"| RAG
    FCR -->|"Hóa đơn sắp hạn / Tăng phí ẩn"| WAL
    ORCH -->|"prepare_bill_or_checkout"| WAL --> PAY
    PAY -->|"VietQR FW-BILL-xxxx"| WHK -->|"Đối soát & ghi Double-Entry"| CMD
    PAY -->|"Sandbox Settlement có Passkey"| CMD
    PRV <-->|"Consent / AI Permission / Audit Undo / Forget"| ORCH
    PRV <-->|"Hygiene Apply / Undo"| HYG
    PRV <-->|"Kill-Switch / Revoke"| WAL
```

---

## 2. Hợp nhất 5 Nhóm Dữ liệu Cốt lõi (`017_momo_ai_core.sql`)

Migration cộng thêm [017_momo_ai_core.sql](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/database/runtime/017_momo_ai_core.sql>) tạo **14 bảng mới** trên 2 schema `fw_commerce` (10 bảng) và `fw_ai` (4 bảng), bảo toàn tuyệt đối các contract pin đóng băng (`openapi.json`, `target-model.json`, `native-bridge-003.json`), bật `FORCE ROW LEVEL SECURITY` trên toàn bộ **13 bảng theo workspace** và tự động bổ sung cột `embedding vector(768)` khi PostgreSQL host có extension `vector` (Neon Cloud PostgreSQL 16):

| Nhóm dữ liệu thống nhất | Bảng lõi & Bảng mở rộng (`017_momo_ai_core.sql`) | Vai trò kỹ thuật & Điểm nối |
| :--- | :--- | :--- |
| **1. Giao dịch, Nguồn tiền & Quỹ chung** | `fw_finance.events`, `accounts`, `fw_commerce.debts_and_shared_funds` | Khử trùng lặp chuyển khoản nội bộ (`transfer` 2 chân) và trùng chéo nguồn ±1 ngày; quản lý công nợ phải thu/phải trả (`receivable`, `payable`) & quỹ chung (`shared_fund`). |
| **2. Mua sắm & Chi tiết món hàng (Line-Item)** | `fw_commerce.receipt_line_items` | Tách chi tiết từng món từ hóa đơn OCR/đơn hàng (`item_name`, `normalized_item`, `category` riêng từng dòng, `need_tier`, `quantity`, `unit_price_vnd`, `line_total_vnd`, `shipping_fee_vnd`, `discount_vnd`, `order_status`: `shipping`/`completed`/`cancelled`/`returned`, `confidence_score`). |
| **3. Taxonomy 2 chiều & Chuẩn hóa Merchant** | `fw_commerce.merchant_aliases` + `tag-rules.ts` | Gom biến thể tên cửa hàng (`raw_pattern` → `canonical_name`, VD `GRAB*A-123` → `Grab`), gắn `default_category` + `need_tier` (`needs`/`wants`/`unexpected`) và lưu quy tắc tự học (`learned_from_user`, `hit_count`). |
| **4. Ưu đãi Thẻ/Ví & Wishlist Canh giá** | `fw_commerce.payment_perks`, `fw_commerce.shopping_watchlist`, `fw_commerce.wishlist_price_history` | Lưu tỷ lệ hoàn tiền/giảm tối đa (`cashback_rate`, `max_discount_vnd`, `min_spend_vnd`) theo thẻ/ví; theo dõi sản phẩm 3 Tier kèm `target_price_vnd`, `auto_alert_enabled` và chuỗi lịch sử giá để phân tích Sale Ảo / Sale Xịn. |
| **5. Chu kỳ tài chính, Agent Wallet & Quản trị AI** | `fw_commerce.user_finance_profile`, `agent_wallets`, `payment_intents`, `automation_rules` + `fw_ai.ai_audit_trail`, `user_data_consents`, `memory_chunks`, `knowledge_chunks` | Lưu ngày lương (`payday_of_month`), ngày sao kê/đến hạn thẻ, mức quyền AI (`ai_permission_tier` + `ai_permission_expires_at`); Ví Ủy Quyền AI, One-Time Token, VietQR; nhật ký Audit hỗ trợ Undo; Consent Nghị định 13; và 2 kho Vector/Hybrid RAG (`768d`). |

---

## 3. Giải phẫu Chi tiết Từng Module (`M1` → `M5`)

### 3.1. Module 1 — Sổ cái Kép, Đa phương thức OCR & Làm sạch 2 Tầng (`M1`)

1. **Nguyên lý Sổ cái Bất biến & CRUD đầy đủ:**
   - Mọi biến động tiền thực tế đi qua hai bước **Preview (`previewMutation` / `previewAction`) → Confirm (`applyCommand` trong [commands.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/commands.ts>) và [finance.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/finance.ts>))**.
   - **Xóa không mất dấu vết:** Trong [Details.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Details.tsx>), giao dịch hỗ trợ `correct` (`Sửa có lịch sử`) và `deleteEvent` (`Xóa giao dịch` bằng bút toán đảo `reversal`, giữ nguyên lịch sử kiểm toán); tài sản (`Holding`) hỗ trợ `holdingArchive`; ngân sách tháng trong [MonthlyBudget.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/MonthlyBudget.tsx>) có nút `Xóa ngân sách tháng` (`__DELETED__`).
   - **Lịch sử, Chuyển tiền & Bộ lọc `#Tag` ([Transactions.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Transactions.tsx>)):** Tab `/transactions/transfers` dùng `fullTransferRange` (`store.tracking .. day(store.clock)`); đồng bộ lọc qua nhãn `#Tag` (chip UI + URL `?tag=...`) và xóa sạch về `undefined` khi bấm `Xóa bộ lọc`.
   - **Nhập tiền mượt không lỗi Telex ([MoneyInput.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/components/MoneyInput.tsx>)):** Giữ `draft` khi `composing.current === true` để bộ gõ tiếng Việt không làm nhảy số, sau đó format qua `groupedMoney(value)`.
2. **Đa phương thức OCR Đa danh mục & Cảnh báo trùng ngược (`#8`):**
   - Pipeline backend ([screenshot-ocr.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/screenshot-ocr.ts>) & [screenshot-fields.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/screenshot-fields.ts>)): dùng Windows OCR 3-Pass / tự động fallback `recognizeWithGeminiVision()` khi `hasCorruptedVietnameseOcr()` phát hiện lỗi dấu Bắc Âu (`FujiMart`, `TPBank`, `ZaloPay` đạt **9/9 ảnh mẫu** trong [ocr-samples.test.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/tests/ocr-samples.test.ts>)).
   - **Tách đa danh mục cấp món hàng (Sprint M0):** Hóa đơn siêu thị (VD FujiMart 6 món) tách từng dòng món vào `receipt_line_items` với **danh mục riêng từng món** (Thực phẩm, Đồ uống, Gia dụng...) và `need_tier` (`needs`/`wants`/`unexpected`).
   - **Cảnh báo trùng ngược `UC-06 ↔ OCR` (`#8`):** Kiểm tra đồng thời trong `finance.ts`, `repository.ts` (`findSimilarPostedEvent()` ±1 ngày) và [ActionForm.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/components/ActionForm.tsx>) ngay tại bước `Xem tác động`.
3. **Đồng bộ & Làm sạch Dữ liệu 2 Tầng + Tự học Sửa tay ([data-hygiene.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/data-hygiene.ts>) & [data-hygiene.ts (web)](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/data-hygiene.ts>)):**
   - **Tầng 1 (Deterministic Rules):** `normalizeMerchantName()` gom chuỗi bẩn (`GRAB*A-123` → `Grab`, `FJM` → `FujiMart`, `HL COFFEE` → `Highlands Coffee`); `classifyNeedTier()` ánh xạ `needs | wants | unexpected`; `detectOutlierAndQualityIssues()` phát hiện 4 nhóm lỗi (chưa phân loại, tên merchant thô, nghi trùng ±1 ngày, **OCR Outlier Guard** chặn lỗi đọc dư số `0` kiểu `50.000.000 ₫` khi vượt `> 5x` median hoặc `> 50%` thu nhập).
   - **Tầng 2 (AI Hygiene Batch & Self-Learning):** Quét & áp dụng dọn sạch 1 chạm qua `POST /v2/ai/hygiene-scan` → `POST /v2/ai/hygiene-apply` (ghi `ai_audit_trail` để hoàn tác qua `POST /v2/ai/hygiene-undo`); lưu quy tắc sửa tay của người dùng qua `POST /v2/ai/merchant-learn` (`learnMerchantCorrection()`).

| Thực thể (`M1` → `M5`) | Create | Read | Update | Delete / Hủy / Undo | Nguồn code chính |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Giao dịch (`income`/`expense`/`transfer`/`investment`/`refund`)** | Có | Có | `correct` / `category` | `deleteEvent` (bút toán đảo) | [Details.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Details.tsx>), [commands.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/commands.ts>) |
| **Chi tiết món (`receipt_line_items`) & Quy tắc Merchant (`merchant_aliases`)** | Có | Có | `merchant-learn` / `hygiene-apply` | `hygiene-undo` (Audit Trail) | [data-hygiene.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/data-hygiene.ts>) |
| **Tài sản (`Holding`) & Ngân sách tháng (`MonthlyBudget`)** | Có | Có | Sửa lượng / giá / phân bổ | `holdingArchive` / `__DELETED__` | [Details.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Details.tsx>), [MonthlyBudget.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/MonthlyBudget.tsx>) |
| **Kế hoạch (`PlanItem`), Mục tiêu (`Goal`) & Bảng tính (`PlanAimWorkbook`)** | Có | Có | Sửa / Liên kết / Live-Sync | `planArchive` / `goalAction` / Reset | [Plan.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Plan.tsx>), [PlanAimSheet.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/PlanAimSheet.tsx>) |
| **Wishlist Canh giá (`shopping_watchlist`)** | Có | Có | Cập nhật giá / target trigger | `dismissed` / `purchased` | [shopping-decision.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/shopping-decision.ts>) |
| **Ví Ủy Quyền (`agent_wallets`) & Lệnh trả (`payment_intents`)** | Có | Có | Cấu hình hạn mức / `paused` | `expired` / `cancelled` / Anti-replay | [agent-wallet.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/agent-wallet.ts>) |
| **Quyền & Consent (`user_data_consents`, `ai_audit_trail`)** | Có | Có | Cấp/đổi AI tier có hạn | Thu hồi 1 chạm / `Right to be Forgotten` | [data-governance.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/data-governance.ts>) |

---

### 3.2. Module 2 — Plan & Aim (`M2`)

Module `Plan` giữ nguyên nguyên tắc **tách biệt số dự kiến (`planned`/`simulated`) khỏi số dư thực tế (`actual`)** với 3 điểm liên thông hoàn chỉnh:
1. **Ngân sách tháng & Phân tích `#Tag` ([monthly-budget.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/monthly-budget.ts>), [Home.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Home.tsx>)):** `monthlyBudget()` tổng hợp từng hạng mục thực tế và `cashAfter`; `tagExpenseBreakdown()` gom tổng tiền và số giao dịch theo `[#Tag]` hiển thị chip trên `Home` và `MonthlyBudget` để drill-down thẳng tới `/transactions?...&tag=...#transaction-history`.
2. **Lịch thu/chi & Auto-Match 1 chạm (`#5`) ([planning.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/planning.ts>), [Plan.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Plan.tsx>)):** `matchingPlanCandidates()` gợi ý `Có N giao dịch phù hợp` ngay trên thẻ `PlanItem` kèm nút `Liên kết ngay` mở preview `planLink` trước khi lưu.
3. **Bảng tính 3 Sheet & Live-Sync (`#6`) ([plan-aim-engine.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/plan-aim-engine.ts>), [PlanAimSheet.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/PlanAimSheet.tsx>)):** `syncWorkbookActualsFromLedger()` tự đồng bộ cột `Actual` của Sheet 1 mà bảo toàn cột `Goal`, Sheet 2 (`FiveYear`) và Sheet 3 (`WhatIf`); nút `Áp dụng sang Ngân sách tháng` đẩy mục tiêu sang `monthlyBudget` qua `previewAction()`.

---

### 3.3. Module 3 — AI-First Copilot, Shopping, Hybrid RAG & Radar Dự báo (`M3`)

Toàn bộ trải nghiệm AI hội tụ tại `/ai` (mặt tiền chính cho người dùng thật; điều hướng tự động giữ `/home` khi chạy kiểm thử trình duyệt tự động `navigator.webdriver`) và hộp thoại contextual drawer, dùng chung timeline [chat-provider.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/app/chat-provider.tsx>):

1. **AI-First Live HUD, Proactive Weekly Recap, Sandbox 1 chạm & Dual-Path Voice (Sprint M1):**
   - **[AiWorkspaceHud.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/components/AiWorkspaceHud.tsx>) & [ai-briefing.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-briefing.ts>):** Nạp từ `GET /v2/ai/briefing` hiển thị **Số dư khả dụng**, chỉ số **`Safe-to-Spend`** (`availableCash - upcomingBills30d - goalMonthlyAllocation`), **Runway (ngày dự kiến)**, danh sách **Hóa đơn 7 ngày tới**, **Weekly Recap** (tuần này vs trung bình 4 tuần), cảnh báo **Tăng phí định kỳ (`> 10%`)**, điều hướng 1 chạm sang `/privacy-center` và kích hoạt nhanh preset Sandbox **`F-MOMO-DEMO`** (3 tháng lịch sử đa kênh + hóa đơn FujiMart 6 món + Wishlist 90 ngày + gói tăng phí ẩn).
   - **Dual-Path Voice (`vi-VN`) ([VoiceInputButton.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/components/VoiceInputButton.tsx>), [voice.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/services/voice.ts>), [ai-voice.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-voice.ts>)):** Lớp 1 dùng `Web Speech API` (`vi-VN`, độ trễ thấp trên Chrome/Edge); Lớp 2 fallback bằng `MediaRecorder` (`≤ 20s`) gửi `POST /v2/ai/transcribe` (Gemini Multimodal Audio + chuẩn hóa cách đọc tiền tiếng Việt `"hai triệu rưỡi"` → `2.500.000 đ`).
2. **Guardrails, ReAct 13 Tools & Adaptive Claude-style CoT ([ai-guardrails.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-guardrails.ts>), [ai-function-calling.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-function-calling.ts>)):**
   - `sanitizePiiForLlm()` ẩn danh SĐT, Email, CCCD, STK, khóa bí mật; `checkInputGuardrails()` chặn vượt quyền workspace (`ACCESS_CONTROL_BLOCKED`) và tư vấn đòn bẩy/cam kết lãi (`RISKY_INVESTMENT_BLOCKED`), đồng thời cho phép phân tích 2 chiều (`advisoryMode: 'balanced_market_analysis'`).
   - **15 Tools trong `REACT_FUNCTION_DECLARATIONS` / `REACT_TOOL_DECLARATIONS` (M6 đồng bộ 100% ở cả live `runGeminiReActLoop` & fallback):**
     1. `query_personal_ledger_sql` (SQL tham số hóa + `runAdHocSqlWithSelfHealing()` trên `LEDGER_VIEW_DDL`)
     2. `get_portfolio_and_live_market` (danh mục + thị giá PNJ/BTMC/VNDirect)
     3. `search_financial_web` (Gemini Search Grounding có URL trích dẫn thật)
     4. `simulate_plan_aim` (`PMT` & bảng tính 3 Sheet)
     5. `propose_ledger_action` (`add_transaction`, `update_transaction`, `delete_transaction`, `create_budget`, `delete_budget`, `update_plan_or_goal`, `create_plan_and_aim` — luôn `requiresConfirmation: true`, hỗ trợ `affectedIds` đa giao dịch & ghi `receipt_line_items`)
     6. `parse_attached_screenshot` (OCR 3-Pass & hiển thị bảng tách món `receipt_line_items` ngay trong `AiToolCallCard`)
     7. `search_shopping_products` (Tìm & tóm tắt sản phẩm 3 Tier theo danh mục động — điện thoại, laptop, gia dụng, nội thất, tai nghe, xe/bất động sản — kèm `pros`/`cons` + URL)
     8. `evaluate_purchase_affordability` (Chấm điểm 0–100 & Ma trận 3 phương án + trả về `shoppingDecision`)
     9. `manage_wishlist` (Thêm/theo dõi giá & Price-Drop Trigger + Wishlist tray kèm xóa `DELETE /v2/commerce/wishlist/:id`)
     10. `semantic_search_memory` (Hybrid RAG tìm ý nghĩa tự nhiên + `Vector → SQL` + `ragEvidence`)
     11. `search_knowledge_base` (Tra cứu 5 tài liệu tri thức VN chuẩn xác)
     12. `forecast_financial_radar` (Radar 7 mô hình dự báo + Monte Carlo + `forecastRadar`, dùng lịch sử giá thực >= 2 điểm thay vì bịa lịch sử giả)
     13. `prepare_bill_or_checkout` (Phát hành One-Time Payment Intent + VietQR + Passkey Policy + parse hạn mức tự nhiên & `paymentIntent`)
     14. `manage_debts_shared_funds` (Ghi nhận / liệt kê / tất toán công nợ phải thu, phải trả & quỹ chung `fw_commerce.debts_and_shared_funds`)
     15. `manage_automation_rules` (Thiết lập & kiểm tra quy tắc tự động hóa `fw_commerce.automation_rules` gắn Ví Ủy Quyền AI)
   - **12 chế độ phản hồi (`AiAgentResponse['mode']`):** `guardrail_blocked`, `text_to_sql`, `goal_planning`, `shopping_decision`, `rag_memory`, `rag_knowledge`, `forecast_radar`, `payment_intent`, `tool_proposal`, `web_search`, `react_agent`, `qa_general`.
   - **Unified Chat Path & Interactive CoT 2 chiều (`AiReasoningStepsAccordion`):** Hợp nhất luồng gửi `/ai` và Mascot qua 1 lượt gọi `/v2/ai/agent` duy nhất (chỉ giữ hook `chat.send` ở chế độ kiểm thử tự động `synthetic_mock`), cho phép bấm `Chỉnh bước này` hoặc nhắn follow-up (bao gồm sửa tiêu chí tìm kiếm ở **bước 3 mua sắm**) để giữ các bước trước và tính lại từ `recomputedFromStep`.
3. **Universal 3-Tier Shopping Copilot, Sale Ảo & Decision Card (Sprint M2 + M6 Dynamic Catalog — [shopping-decision.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/shopping-decision.ts>), [shopping-decision.ts (web)](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/shopping-decision.ts>)):**
   - **3 Purchase Tiers:** `tier1_retail` (`< 5tr`: quần áo, gia dụng, TMĐT), `tier2_lifestyle_travel` (`5–50tr`: thiết bị điện tử, vé máy bay, du lịch), `tier3_major_asset` (`> 50tr`: xe máy, ô tô — tính kèm giá lăn bánh, chi phí nuôi xe TCO/tháng và tỷ lệ nợ DTI); danh mục tham chiếu mở rộng nhận diện chính xác truy vấn (iPhone/Samsung, laptop/MacBook, tủ lạnh/máy giặt/nồi chiên, ghế/bàn ergonomic, tai nghe, xe/căn hộ).
   - **Phân tích giá & ưu đãi:** `analyzePriceSignal()` so sánh giá hiện tại với `min90d`/`median90d` (chỉ gắn `great_deal_buy_now` / `overpriced_wait` khi có đủ dữ liệu 90 ngày, hoặc `fair_price` trung tính khi mới thu thập `< 2` điểm); `pickBestPaymentPerk()` chọn thẻ/ví hoàn tiền tốt nhất.
   - **Điểm an toàn tất định (`simulatePurchaseDecision()`):** Tổng **0–100 điểm** từ 4 thành phần *(Safe-to-Spend & Quỹ dự phòng 35đ + Ngân sách danh mục 25đ + Gánh nặng trả góp/DTI 20đ + Độ trễ Goal 20đ)* và ma trận 3 phương án *(Trả thẳng / Trả góp 0% / Tiết kiệm đợi)* cùng `AiShoppingDecisionCard` cho phép kéo slider số tháng trả góp, bấm **Tạo lệnh thanh toán VietQR** trực tiếp và quản lý **Wishlist tray** (`GET/POST/DELETE /v2/commerce/wishlist`) tức thì ở client (`< 5ms`).
4. **3-Way Hybrid RAG (`Vector → SQL`) & 5 Tài liệu Tri thức Chuẩn VN (Sprint M3 — [ai-rag.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-rag.ts>), [ai-rag.ts (web)](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/ai-rag.ts>)):**
   - **Dual-Mode Embedding:** Gọi Gemini `gemini-embedding-001` (768d) khi online và tự chuyển sang Vietnamese Concept Bank + Syllable N-gram + TF-IDF (cùng bộ `LEXICAL_STOP_WORDS` lọc boilerplate tránh khớp nhầm nhãn) khi offline.
   - **Nguyên tắc `Vector tìm ID — SQL tính tổng`:** `indexWorkspaceMemory()` ẩn danh 100% PII trước khi tạo chunk từ `events`, `receipt_line_items`, `shopping_watchlist`, `goals`; `hybridRetrieveMemory()` kết hợp Vector Cosine + Lexical qua **RRF** rồi khử trùng parent-child để SQL tổng hợp tổng chi từng món đạt **sai số = 0 ₫**.
   - **Kho Tri thức Chuẩn VN (`finweave-backend/knowledge-base/`):** 5 tài liệu markdown (`vn-personal-income-tax.md`, `budgeting-and-emergency-fund.md`, `installment-apr-trap.md`, `smart-shopping-playbooks.md`, `data-privacy-decree-13.md`) kết hợp bộ tính toán tất định `computeEffectiveInstallmentApr()` & `computeVnPersonalIncomeTax()`, hiển thị qua `AiRagEvidenceCard` kèm trích dẫn kép `[Tri thức FinWeave]` + `[Web URL]` (`POST /v2/ai/rag/sync`, `POST /v2/ai/rag/search`).
5. **Radar 7 Mô hình Dự báo Chủ động (Sprint M4 — [ai-forecasting.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-forecasting.ts>), [ai-forecasting.ts (web)](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/ai-forecasting.ts>)):**
   - Tích hợp mô phỏng Monte Carlo từ [forecast.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/forecast.ts>) tính đủ **7 mô hình**: (1) *Cashflow Forecasting P10/P50/P90 & Safe-to-Spend*, (2) *Runway Prediction* (`0.6*burn7d + 0.4*burn30d`), (3) *Recurring Bill & Price-Creep (`> 10%` cảnh báo, `> 20%` khóa Passkey)*, (4) *Repurchase Cycle* từ `receipt_line_items`, (5) *Seasonal Spending* (`11/11`, `12/12`, Tết), (6) *Wishlist Price Drop & Sale-Ảo*, (7) *Goal Completion ETA* — render biểu đồ ECharts SVG trong `AiForecastRadarCard` (đổi sang `privacy-placeholder` khi bật Privacy Mask).

---

### 3.4. Module 4 — Ví Ủy Quyền AI, Passkey AP2, VietQR & SePay/Casso Bank Webhook (`M4`)

Triển khai trong [agent-wallet.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/agent-wallet.ts>) & [agent-wallet.ts (web)](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/agent-wallet.ts>):
1. **5 Lớp Policy An toàn (`Agent Spend Envelope`):**
   - (1) **`merchantWhitelist`:** chỉ cho phép thanh toán nhà cung cấp hóa đơn/dịch vụ đã duyệt — chặn P2P ngoài danh sách;
   - (2) **`monthlyCap` & `perTxLimit`:** giới hạn trần chi tháng và từng giao dịch;
   - (3) **Price-Spike Guard:** phát hiện hóa đơn vọt `> 20%` so với trung bình 3 kỳ trước;
   - (4) **`oneTimeIntentToken`:** mỗi lệnh phát hành `intent_token` riêng (TTL 10 phút, `idempotency_key` chống replay & trừ đúp);
   - (5) **Kill-Switch (`paused`):** công tắc dừng khẩn cấp toàn bộ thanh toán tự động.
2. **Passkey Step-Up (AP2) & Hai Đường ray Thực thi (`VietQR + Webhook` & `Sandbox Pay`):**
   - `requiresPasskey = true` tự động bật khi vượt `perTxLimit`, hóa đơn tăng bất thường `> 20%`, hoặc chi tiêu mua sắm mới; kiểm chứng sinh trắc học WebAuthn qua [webauthn.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/webauthn.ts>) + [passkey.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/services/passkey.ts>).
   - **VietQR EMVCo CRC-16 động (`FW-BILL-xxxx`) + SePay/Casso Bank Webhook:** `POST /v2/commerce/payment-intents` tạo mã QR Napas chuẩn nội dung `FW-BILL-xxxx`; khi ngân hàng đẩy biến động số dư về `POST /v2/commerce/bank-webhook` (xác thực `FW_BANK_WEBHOOK_SECRET`), hệ thống khớp `FW-BILL-xxxx`, chuyển `status = 'settled'` và tự động ghi bút toán Double-Entry bất biến vào sổ cái. `POST /v2/commerce/payment-intents/settle` hỗ trợ chốt Sandbox tức thì trên `AiPaymentIntentCard`.

---

### 3.5. Module 5 — Trung tâm Quản trị Dữ liệu 4 Trụ cột (`/privacy-center` — `M5`)

Triển khai trong [data-governance.ts](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/data-governance.ts>), [data-governance.ts (web)](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/data-governance.ts>) & [PrivacyCenter.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/PrivacyCenter.tsx>):
1. **Trụ cột 1 — Bảo mật & Quyền riêng tư (Nghị định 13/2023/NĐ-CP):** Trạng thái mã hóa trung thực qua `securityAndPrivacy.encryption` (`algorithm: 'AES-256-GCM'`, `fieldLevelActive` chỉ bật khi cấu hình `FW_DATA_ENCRYPTION_KEY`, `rlsActive`, `piiMaskingActive`; mã hóa/giải mã trường `ai_audit_trail.summary` bằng `encryptSensitiveField`/`decryptSensitiveField`), thống kê PII đã ẩn danh, quản lý 4 phạm vi đồng ý (`transaction_analysis`, `ocr_receipts`, `semantic_memory_rag`, `price_watch_alerts`) + 4 công tắc nguồn (`source_sms`, `source_email`, `source_ocr`, `source_webhook`), **Xuất dữ liệu (`GET /v2/privacy/export`)** định dạng JSON/CSV và **Quyền được lãng quên (`POST /v2/privacy/forget`)**.
2. **Trụ cột 2 — Nguồn gốc Dữ liệu (`Data Lineage`) & Lịch sử Hoàn tác (`Audit Undo`):** Thống kê độ tin cậy nguồn (`bank_sync`, `ocr_receipt`, `manual_entry`, `ai_assisted`), xem `ai_audit_trail` (che bằng `PrivateText` khi Privacy Mask bật) và bấm **Hoàn tác 1 chạm (`POST /v2/ai/hygiene-undo`)**.
3. **Trụ cột 3 — Chất lượng Dữ liệu (`Data Quality Score 0–100`):** 5 chỉ số sức khỏe sổ cái + nút chạy **AI Dọn sạch 1 chạm** + quản lý `merchant_aliases` kèm móc nối **Tự học 1 chạm (`Nhớ quy tắc AI`)** ngay trên [Details.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Details.tsx>) và [ActionForm.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/components/ActionForm.tsx>).
4. **Trụ cột 4 — Quyền Kiểm soát của Người dùng (`Open Banking Control`):** Chọn **3 mức quyền AI có thời hạn (`POST /v2/privacy/ai-permission`)**, công tắc nguồn đồng bộ trực tiếp `source_*` consents với backend (kiểm tra `hasConsentPurpose('source_webhook')` ngay tại `processBankWebhook`) & Ví Ủy Quyền Kill-Switch.

### 3.6. Hardening Toàn vẹn PostgreSQL JSONB, Savepoint & Deploy Gateway (`M6`)

- **`safeSubquery()` (`uow.ts`):** Mọi truy vấn phụ tùy chọn trong `agent-wallet.ts`, `ai-briefing.ts`, `ai-forecasting.ts`, `ai-rag.ts`, `data-governance.ts` và `ai-function-calling.ts` chạy qua `SAVEPOINT` / `RELEASE SAVEPOINT` / `ROLLBACK TO SAVEPOINT` để lỗi bảng phụ không đầu độc PostgreSQL transaction (`25P02`).
- **JSONB Money & Facts Closure:** `unwrapMoneyVnd()` đọc chuẩn cấu trúc JSONB `{ value, currency }` của PostgreSQL trên `Goal.target`, `contributionSchedule.amount`, `Budget.reserve`, `Budget.categories[].amount`, `adjustment.signed` và `factsPayload.allocations`; `writeDoubleEntryBillLedgerEvent()` đồng bộ tăng `fw_finance.accounts.version` + `fw_finance.history` + `fw_finance.workspaces.version` để kích hoạt trigger `capture_business_version()` vào `fw_business.facts`.
- **`LEDGER_VIEW_DDL` (`ai-text-to-sql.ts`):** `account_balances` dùng `LEFT JOIN fw_finance.entry_groups` + `FILTER (WHERE g.sealed = true)`, `monthly_budgets` tách an toàn `(payload->'reserve'->>'value')`, và bổ sung `plan_items` CTE (cho phép trong `validateSafeLedgerSql`).
- **Cloudflare Gateway CORS & Backend Sandbox 1 chạm:** `worker-gateway.ts` và `app.ts` mở rộng `Access-Control-Allow-Methods` (`DELETE`) + `Access-Control-Allow-Headers` (`Authorization, X-FW-Workspace, X-Webhook-Signature, X-SePay-Signature, X-Casso-Signature`); `config.ts` nối `FW_CORS_ORIGIN` trong production; `POST /v2/demo/sandbox` (khi `FW_ENABLE_DEMO_SANDBOX=1` hoặc local) cho phép Ban Giám khảo trải nghiệm Backend Sandbox 1 chạm ngay tại [Auth.tsx](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Auth.tsx>).

---

## 4. Liên kết Dữ liệu Khép kín & Bảng API Mở rộng (`/v2/ai/*`, `/v2/commerce/*`, `/v2/privacy/*`)

### 4.1. Luồng Liên kết Dữ liệu Khép kín giữa 5 Module

| Luồng liên kết | Cơ chế hiện hành sau Phase 0–5 & Sprint M0–M5 |
| :--- | :--- |
| **Chat Timeline ↔ Live HUD ↔ Local Demo** | Hợp nhất 1 timeline qua `chat-provider.tsx` (`history[]`, `turnId`) + `AiWorkspaceHud` (`/v2/ai/briefing`) + 1-tap `F-MOMO-DEMO` 3 tháng |
| **`M1` (Sổ cái + `#Tag` + Line-Item) → `M3` (SQL & RAG)** | `LEDGER_VIEW_DDL` có đủ `tag`, `transfer`, `monthly_budgets`, `plan_items` + Self-Healing SQL; `receipt_line_items` nạp vào `memory_chunks` đã ẩn PII để chạy `Vector → SQL` sai số `0 ₫` |
| **`M1` (OCR / `UC-06` / Bank Webhook) → Chống trùng** | Cảnh báo trùng ngược (`#8`) `±1` ngày ở cả `finance.ts`, `repository.ts`, `ActionForm.tsx`, OCR chat và `data-hygiene.ts` |
| **`M1` (`Event`) ↔ `M2` (`PlanItem` & `PlanAimSheet`)** | Auto-Match 1 chạm (`#5`), `tagExpenseBreakdown()` (`#9`), và `syncWorkbookActualsFromLedger()` Live-Sync (`#6`) + `Áp dụng sang Ngân sách tháng` |
| **`M3` (Shopping & Wishlist) ↔ `M2` (Plan & Budget)** | `simulatePurchaseDecision()` đọc `Safe-to-Spend`, `monthlyBudget()`, `PlanAim` để tính điểm `0–100`, `goalDelayDays` và DTI Tier 3; `manage_wishlist` lưu `shopping_watchlist` |
| **`M3` (Forecasting Radar) → `M4` (Wallet & Webhook) → `M1`** | Hóa đơn lặp & tăng phí ẩn từ `ai-forecasting.ts` kích hoạt `prepare_bill_or_checkout` → VietQR `FW-BILL-xxxx` + Passkey → `bank-webhook` đối soát ghi bút toán `M1` & link `PlanItem` |
| **`M5` (`/privacy-center`) → Toàn hệ thống `M1`–`M4`** | AI Permission Tier giới hạn quyền Agent `M3`/`M4`; `hygiene-apply`/`undo` cập nhật `M1`; Kill-Switch khóa `M4`; `forget` xóa chỉ mục `M3` |

### 4.2. Danh mục 21 Endpoint Mở rộng trên `finweave-backend` (Nhánh M0–M6)

| Nhóm API | Method & Đường dẫn | Chức năng chính |
| :--- | :--- | :--- |
| **Hygiene & Merchant (M0)** | `POST /v2/ai/hygiene-scan` · `/v2/ai/hygiene-apply` · `/v2/ai/hygiene-undo` · `/v2/ai/merchant-learn` | Quét chất lượng sổ cái, áp dụng dọn sạch kèm Audit Log, hoàn tác 1 chạm và lưu quy tắc sửa merchant |
| **Briefing, Voice & Sandbox (M1/M6)** | `GET /v2/ai/briefing` · `POST /v2/ai/transcribe` · `POST /v2/demo/sandbox` | Tổng hợp HUD `Safe-to-Spend`/Weekly Recap/Price-Creep; chép lời âm thanh `vi-VN`; cấp Workspace Sandbox 1 chạm (`FW_ENABLE_DEMO_SANDBOX=1`) |
| **Shopping & Wishlist (M2/M6)** | `GET /v2/commerce/wishlist` · `POST /v2/commerce/wishlist` · `DELETE /v2/commerce/wishlist/:id` | Quản lý danh sách canh giá 3 Tier, lịch sử giá thực, xóa wishlist & ngưỡng Price-Drop Trigger |
| **Hybrid RAG (M3)** | `POST /v2/ai/rag/sync` · `POST /v2/ai/rag/search` | Đồng bộ `memory_chunks` ẩn PII + tra cứu ngữ nghĩa `Vector → SQL` & tri thức VN |
| **Agent Wallet & Webhook (M4)** | `GET/POST /v2/commerce/agent-wallet` · `POST /v2/commerce/payment-intents` · `/payment-intents/settle` · `/bank-webhook` | Cấu hình 5 lớp Ví Ủy Quyền, phát hành One-Time Intent + VietQR, chốt Sandbox Passkey & nhận SePay/Casso webhook |
| **Data Governance (M5)** | `GET /v2/privacy/overview` · `POST /v2/privacy/consents` · `POST /v2/privacy/ai-permission` · `GET /v2/privacy/export` · `POST /v2/privacy/forget` | Tổng quan 4 trụ cột, Consent Nghị định 13, phân quyền AI 3 mức có hạn, xuất JSON/CSV & xóa dữ liệu cá nhân |

---

## 5. Đối chiếu 10 Điểm Đứt Gãy Baseline & Kết quả Kiểm chứng Thực tế (`GATE 0–5` & `GATE M0–M6`)

### 5.1. 10 Điểm Đứt Gãy Baseline (Phase 0–5) Đều Đã Được Khép Kín
1. Hợp nhất Timeline AI (`#1`) · 2. Balanced Market Analysis & Search Grounding (`#2`) · 3. Hội thoại nối tiếp + ReAct đa tool (`#3`, nay nâng cấp lên **15 tools**) · 4. CoT hiển thị & chỉnh bước 2 chiều (`#4`, nay hỗ trợ lọc bước 3 Shopping) · 5. Auto-Match `Event ↔ PlanItem` (`#5`) · 6. Live-Sync `PlanAimSheet` + đẩy sang Budget (`#6`) · 7. Dọn gọn UX trên `/ai` (`#7`, nay thêm Live HUD & Voice) · 8. Cảnh báo trùng ngược `UC-06 ↔ OCR` (`#8`) · 9. `#Tag` Breakdown trên `Home`/`MonthlyBudget` (`#9`) · 10. OCR đa dòng trong Timeline chat (`#10`, nay tách `receipt_line_items` đa danh mục).

### 5.2. Kết quả Kiểm chứng Tự động Sau Sprint M6 (Verified Post-M6)
- **Backend (`finweave-backend`):**
  - `tsc --noEmit` → **PASS**
  - `node --experimental-strip-types scripts/verify-pins.ts` → **PASS** (`STATIC_ARTIFACT_PINS_ONLY` — bảo toàn nguyên vẹn mọi contract pin đóng băng)
  - `node --experimental-strip-types --test tests/*.test.ts` (gồm cả bộ hardening M6 `m6-hardening.test.ts` và toàn bộ các suite hiện có) → **190/190 tests PASS**.
- **Frontend & E2E (`finweave-web`):**
  - `tsc --noEmit` → **PASS**
  - Vitest (`vitest run --maxWorkers=1 --pool=threads`, gồm `m6-hardening.unit.test.ts`) → **37/37 files, 215/215 tests PASS**
  - Production build (`be19-check.cjs build` cho web + admin và `be19-check.cjs mockbuild`) → **PASS**
  - Playwright E2E (`playwright.be19-mock.config.ts` cho 10 specs trọng tâm: `assistant-ux`, `auth`, `interactive-cot`, `m1-ai-workspace`, `m2-shopping-copilot`, `m3-hybrid-rag`, `m4-automation-radar`, `m5-privacy-center`, `ocr-chat-gate4`, `plan-aim`) → **21/21 tests PASS** (gồm mobile `390x844` và Privacy Mask `•••• ₫` / `•••••• ₫`).
- **Giới hạn vận hành & bước nghiệm thu còn lại:**
  1. Các tính năng gọi mạng trực tiếp (`Search Grounding`, `Gemini Vision` fallback, `gemini-embedding-001`, `/v2/ai/transcribe`) yêu cầu `GEMINI_API_KEY`; khi offline/thiếu key hệ thống chuyển mượt sang fallback tất định (`N-gram`/`TF-IDF`/Sổ cái nội bộ), tuyệt đối không bịa số hay URL.
  2. Bộ test tích hợp PostgreSQL trực tiếp (`test:integration`) và `pgvector` cần máy chủ PostgreSQL 16 đang chạy; **Live Cloud URL Smoke Test** trên Cloudflare Pages + Neon Cloud đang chờ triển khai môi trường thật theo hướng dẫn [HUONG-DAN-DEPLOY-0-DONG.md](<file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/docs/HUONG-DAN-DEPLOY-0-DONG.md>).
