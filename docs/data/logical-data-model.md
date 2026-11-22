# FinWeave — Logical Data Model v4.0

> **Phiên bản:** `v4.0` · **Ngày cập nhật:** `21/11/2026` · Mô hình dữ liệu logic cho hệ thống **Dual Web Portal Production** (`PostgreSQL 16 + RLS + 004_ledger_seals`), loại bỏ hoàn toàn các bảng/thực thể Android Collector cũ (`CollectorBinding`, `LocalOutbox`, SQLite Room 8 bảng).

---

## 1. Kiến trúc Phân tách Miền Dữ liệu (Data Domains & Isolation)

Cơ sở dữ liệu **PostgreSQL 16** tổ chức theo các schema tách quyền nghiêm ngặt để bảo đảm **an ninh kế toán kép** và **Zero-Trust Anti-Snooping**:

| Schema / Boundary | Quyền Truy cập | Nội dung Chính |
|---|---|---|
| **`fw_finance`** *(Core User Profile `:4310`)* | Chỉ User đã xác thực đúng `workspace_id` (PostgreSQL RLS) | `accounts`, `event_heads`, `committed_entry_groups`, `ledger_seals` (`004_ledger_seals`), `holdings`, `holding_movements`, `review_cases`, `balance_observations`, `evidences`. |
| **`fw_business`** *(User Planning Profile `:4310`)* | Chỉ Owner cùng `workspace_id` | `monthly_budgets`, `financial_plans`, `planned_items`, `plan_actual_links`, `goals`, `goal_allocations`, `simulations`, `tag_rules`. |
| **`fw_auth`** *(Identity & Encrypted Blobs)* | Auth Service & User Session | Tài khoản đăng nhập, WebAuthn credentials (`Passkey`), OTP challenges, sessions, và bản lưu mã hóa `plan_aim_workbook`. |
| **`fw_ops` & `fw_control`** *(Ops Profile `:4311`)* | Admin Ops Portal (`TOTP MFA` + `fw_neon_ops`) | Trạng thái hệ thống (`read_state()`), `ops_sources`, `ops_jobs`, `ops_quotas`, `ops_incidents`, `ops_audit`, `saas_account_metadata`. **Không có FK hay quyền `SELECT` đọc số dư/giao dịch tại `fw_finance` hay hội thoại AI.** |

---

## 2. Sơ đồ Thực thể Quan hệ Logic (Mermaid ER Diagram)

```mermaid
erDiagram
  WORKSPACE ||--o{ FINANCIAL_ACCOUNT : owns
  WORKSPACE ||--o{ HOLDING : tracks
  WORKSPACE ||--o{ FINANCIAL_EVENT : records
  WORKSPACE ||--o{ SCREENSHOT_SCAN : ingests
  WORKSPACE ||--o{ TAG_RULE : configures
  WORKSPACE ||--o{ REVIEW_CASE : resolves
  WORKSPACE ||--|| PLAN_AIM_WORKBOOK : maintains
  WORKSPACE ||--o{ FINANCIAL_PLAN : creates
  WORKSPACE ||--o{ GOAL : sets
  WORKSPACE ||--o{ CONVERSATION : chats

  FINANCIAL_ACCOUNT ||--o{ BALANCE_OBSERVATION : counts
  FINANCIAL_ACCOUNT ||--o{ GOAL_ALLOCATION : funds
  ASSET_IDENTITY ||--o{ HOLDING : identifies
  ASSET_IDENTITY ||--o{ QUOTE_OBSERVATION : prices
  HOLDING ||--o{ HOLDING_MOVEMENT : changes

  FINANCIAL_EVENT ||--|| COMMITTED_ENTRY_GROUP : balances
  COMMITTED_ENTRY_GROUP ||--|| LEDGER_SEAL : chains_sha256
  SCREENSHOT_SCAN ||--o{ FINANCIAL_EVENT : extracts
  FINANCIAL_EVENT }o--o{ EVIDENCE : backed_by
  FINANCIAL_EVENT ||--o{ PLAN_ACTUAL_LINK : maps_to
  FINANCIAL_PLAN ||--o{ PLANNED_ITEM : contains
  PLANNED_ITEM ||--o{ PLAN_ACTUAL_LINK : tracks
  GOAL ||--o{ GOAL_ALLOCATION : receives

  CONVERSATION ||--o{ CHAT_MESSAGE : holds
  CHAT_MESSAGE ||--o{ AI_TOOL_PROPOSAL : proposes

  OPS_SOURCE ||--o{ OPS_JOB : dispatches
  OPS_SOURCE ||--o{ OPS_INCIDENT : reports
  ADMIN_SESSION ||--o{ OPS_AUDIT : logs
```

---

## 3. Danh mục Thực thể Chi tiết & Ràng buộc Bất biến (Invariants)

### A. Nhóm Tiền hiện có & Sổ cái Kế toán (`fw_finance`)

| Thực thể | Các trường & Ràng buộc Bất biến |
|---|---|
| **`Workspace`** | `id`, `ownerIdentityId`, `currency = 'VND'`, `timezone = 'Asia/Ho_Chi_Minh'`, `trackingStart`, `version`. Mọi truy vấn tài chính đều phải lọc `workspace_id = $1`. |
| **`FinancialAccount`** | `id`, `workspaceId`, `name`, `kind` (`bank` \| `wallet` \| `cash`), `openingAmount` (`>=0` hoặc `null`), `openingState`, `inScope`, `archived`, `version`. Một user được tạo không giới hạn số lượng Bank 1, 2... và Wallet 1, 2.... |
| **`FinancialEvent`** | `id`, `workspaceId`, `accountRefs`, `kind`, `amount` (integer VND `>0`), `occurredAt`, `postingStatus` (`draft` \| `pending` \| `posted` \| `reversed`), `category`, `tags[]`, `originalEventId`, `reversalOf`, `replacementOf`, `version`. Bút toán `posted` không sửa thô — chỉ đảo và thay thế. |
| **`CommittedEntryGroup` & `LedgerSeal`** | `groupId`, `eventId`, `entries[]` (cân bằng $\sum \text{Debit} = \sum \text{Credit}$), `sealHash = SHA256(prevSealHash \|\| canonicalGroupPayload)`. Mọi can thiệp trực tiếp CSDL ngoài API làm đứt gãy chuỗi băm sẽ bị tầng kiểm toán phát hiện. |
| **`BalanceObservation` (`CashCount`)** | `id`, `accountId`, `denominationsJson` (`500k..10k`), `countedAmount`, `bookAmount`, `variance`, `asOf`. Chỉ là quan sát đối soát, không tự sửa số dư tiền mặt. |

### B. Nhóm Tài sản & Định giá Thị trường (`Holdings & Live Quotes`)

| Thực thể | Các trường & Ràng buộc Bất biến |
|---|---|
| **`AssetIdentity`** | `id`, `assetType` (`stock` \| `gold`), `ticker`, `exchange` (`HOSE`/`HNX`/`UPCOM`), `goldProduct` (`SJC`/`Nhẫn 9999`), `canonicalUnit` (`share` \| `chỉ`). |
| **`Holding` & `HoldingMovement`** | `id`, `workspaceId`, `assetId`, `quantity >= 0`, `quantityUnit`, `costBasisAmount` (nullable), `quantityAsOf`. Biến động số lượng ghi vào `HoldingMovement`; mua mới phải trỏ tới `linkedEventId`. |
| **`QuoteObservation`** | `id`, `assetId`, `provider` (`VNDirect fInfo`, `CoinGecko XAU`, `PNJ/SJC`), `priceVnd`, `unit`, `quoteAsOf`, `fetchedAt`, `quality` (`fresh`/`stale`). Không tạo dòng thu nhập hay thay đổi số lượng cổ/vàng khi giá tăng/giảm. |

### C. Nhóm Tự động nhập liệu OCR, Tag Rules, CSV & Review

| Thực thể | Các trường & Ràng buộc Bất biến |
|---|---|
| **`ScreenshotScan`** | `id`, `workspaceId`, `accountId`, `sourceChannel` (`web_data` \| `ai_chat`), `detectedSource` (`FujiMart` \| `TPBank` \| `ZaloPay` \| `VCB` \| `MB` \| `MoMo`), `ocrEngine`, `parsedItems[]`, `autoSavedCount`, `queuedReviewCount`, `expiresAt` (`<= 24h` cho ảnh gốc). |
| **`TagRule`** | `id`, `workspaceId`, `counterpartyPattern`, `normalizedPattern`, `category`, `tags[]`, `kind`, `updatedAt`. Dùng để tự phân loại các lần quét hóa đơn/chuyển khoản tiếp theo. |
| **`ReviewCase` & `ImportJob`** | `caseId`, `type` (`duplicate` \| `missing_field` \| `one_leg_transfer` \| `over_refund` \| `cash_variance` \| `stale_quote`), `evidenceIds[]`, `proposedAction`, `caseState` (`open` \| `resolved` \| `deferred`), `version`. `ImportJob` giữ `idempotencyKey` và tập `selectedRowIds` cho CSV atomic commit. |

### D. Nhóm Lập Plan & Aim (Bảng tính 3 Sheet Excel + ECharts + Mục tiêu)

| Thực thể | Các trường & Ràng buộc Bất biến |
|---|---|
| **`PlanAimWorkbook`** | `workspaceId`, `version`, `updatedAt`, `goalsSheet` (`items`: Income/Savings/Expense Goal vs Actual), `fiveYearSheet` (`items` Y1..Y5 + `loans[]` tính `PMT`), `whatIfSheet` (`scenarioNames[4]`, `fixedItems` với cờ `X` `s1..s4`, `variableItems` với `%` `s1Pct..s4Pct`, `incomeItems`), `activeGoalPlan` (`GoalRoadmapResult`). Lưu mã hóa AES-GCM trong `fw_auth.replays` (`operation = 'plan_aim_workbook'`). Tách biệt tuyệt đối khỏi `FinancialEvent`. |
| **`FinancialPlan` & `PlannedItem`** | `planId`, `horizon`, `planVersion`, `lifecycle` (`draft`/`active`/`archived`), `items[]`, `PlanActualLink` với ràng buộc `UNIQUE(planVersion, eventId)`. |
| **`Goal` & `GoalAllocation`** | `goalId`, `targetAmount > 0`, `dueDate`, `lifecycle` (`active`/`achieved`/`archived`), `allocations[]` trích từ `FinancialAccount` hiện có, `fundedAmount` tính pro-rata + `shortfall`. |

### E. Nhóm Trợ lý Tài chính AI (`Gemini + SQL + Web Search + Tools + Guardrails`)

| Thực thể | Các trường & Ràng buộc Bất biến |
|---|---|
| **`Conversation` & `ChatMessage`** | `conversationId`, `workspaceId`, `capturedContext` (period, scope, ledger version), `role`, `redactedPiiCount`, `mode`, `sqlMetadata` (câu lệnh `SELECT` trên view `ledger_transactions` cô lập `workspace_id`), `webCitations[]` (`title`, `url`, `publishedAt`). Dùng chung giữa `/ai` và Mascot (`FloatingPet`). |
| **`AiToolProposal`** | `proposalId`, `toolName` ∈ `{add_transaction, update_transaction, delete_transaction, create_budget, create_plan_and_aim}`, `args`, `requiresConfirmation = true`, `impactPreview[]`, `executionStatus` (`proposed`/`confirmed`/`failed`). Không bao giờ tự commit khi chưa có thao tác Confirm của Owner. |

### F. Nhóm Quản trị Vận hành Zero-Trust (`Admin Ops :4311` — `fw_ops`)

| Thực thể | Các trường & Ràng buộc Bất biến |
|---|---|
| **`AdminSession` & `SaasAccountView`** | `sessionId`, `subjectId`, `role = 'ops'`, `mfaVerified = true`, `expiresAt`; `SaasAccountView` chỉ có `saasAccountId`, `workspaceId`, `status`, `devices[]` (`deviceId`, `browserVersion`, `lastSeen`, `health`). **Không chứa tên, email, STK, số dư hay giao dịch.** |
| **`OpsSource`, `OpsJob`, `OpsQuota`** | Theo dõi parser (`WINRT_OCR_V2`, `PRICE_STREAM_V1`...), hàng đợi tác vụ (`ingestion`, `price_refresh`, `sync`, `import`, `agent`, `forecast`), lease lock, quota & thời điểm cooldown (`cooldownUntil`), công tắcKill-Switch `AI_ENGINE`. |
| **`OpsIncident` & `OpsAudit`** | `auditId`, `actorId`, `action` (`pause_ai` \| `resume_ai` \| `set_quota_cooldown` \| `disable_source` \| `retry_job` \| `cancel_job`), `objectId`, `reason` (bắt buộc nhập khi Confirm), `fromVersion`, `toVersion`, `previewDigest`, `requestId`, `at`. |

---

## 4. Ánh xạ Kiểu Vật lý & Lưu giữ (PostgreSQL Physical Mapping & Retention)

- **Kiểu dữ liệu PostgreSQL:** `UUID` cho mọi định danh; `NUMERIC(18,0)` / `BIGINT` cho tiền tệ VND; `NUMERIC(28,8)` cho khối lượng vàng/cổ phiếu & tỷ giá; `TIMESTAMPTZ` cho instants và `DATE` cho business dates; `JSONB` có kiểm tra Zod schema cho cấu trúc `PlanAimWorkbook` và evidence.
- **Chính sách Lưu giữ & Sao lưu (Retention & Backup):**
  - Ảnh chụp hóa đơn/sao kê OCR chỉ lưu tạm phục vụ đối chiếu và tự dọn sau `24 giờ` (chỉ giữ lại `Evidence` đã chuẩn hóa gắn giao dịch).
  - Bút toán sổ cái kép và nhật ký `OpsAudit` giữ nguyên vẹn phục vụ kiểm toán liên tục (`SHA-256 chain`).
  - Dữ liệu PostgreSQL được sao lưu tự động mã hóa `AES-256-GCM` đồng bộ lên Cloudflare D1 và kiểm thử phục hồi định kỳ.
