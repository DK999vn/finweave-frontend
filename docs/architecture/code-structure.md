# Lớp và đối tượng: cách tổ chức code, module, lớp và kiểu của FinWeave

> **Trạng thái:** đã chốt v1.1, ngày 29/11/2026; có ghi chú v1.2 từ thư mục B (mục "Ghi chú v1.2"). Đội đã trả lời các câu ở §17.
> **Đầu vào:**
> - `constraints.md` (mã `CON-…`) và `data-design.md` (mã `D-DATA-…`).
> - Code thật: `finweave-backend/src` (84 file, khoảng 19.000 dòng) và `finweave-web/src` (131 file, khoảng 22.500 dòng).
> - Thư mục B: `architecture-overview.md` §1–2. B đề xuất modular monolith, vertical slice + hexagonal "bỏ bớt boilerplate", và nhờ quyết định cách chia module và ranh giới giữa các module.
>
> **Tiêu chí chọn:** miễn phí, rồi tốt nhất trong tầm giá, rồi đánh đổi. Không xét thời gian làm (Constraints D6).
> **Ký hiệu:** ✅ đã kiểm chứng; 🟡 cần kiểm lại; **Chốt** là lựa chọn đề xuất.

---

## 0. Tóm tắt quyết định

1. **Nối repo thành một pnpm workspace và giữ nguyên tên thư mục** `finweave-backend`, `finweave-web`; thêm `packages/` (domain, contracts, ui, config). **Logic nghiệp vụ thuần chỉ viết một lần** trong `packages/domain`. Hiện frontend đang chép lại logic của backend (§1, §3).
2. **Chia 11 module nghiệp vụ** cộng một shared kernel `platform`. Ví Ủy Quyền AI nằm trong module riêng `automation`, không nằm trong `assistant`. Mỗi module sở hữu bảng của mình và chỉ lộ ra đúng một file `index.ts`. Hướng phụ thuộc là một đồ thị không vòng (DAG), được CI kiểm bằng **dependency-cruiser** (§4).
3. **Trong mỗi module:** `domain` (thuần), `application` (use case), `infra`, `http`, `jobs`. Lệnh ghi đi qua domain; truy vấn đọc thẳng từ view ngữ nghĩa (CQRS nhẹ). Chỉ tạo port ở chỗ có I/O bên ngoài hoặc có thể thay thế. **Không bọc DB sau `Repository<T>` chung chung** (§5).
4. **Phong cách TypeScript:** dữ liệu bất biến + hàm thuần, không dùng class trong domain. **Bật `erasableSyntaxOnly`**, vì Node chạy TypeScript trực tiếp nên không hỗ trợ `enum`, namespace có code hay parameter property (§6).
5. **Value object có kiểu:** `Money` (bigint + tiền tệ), ID có brand, `BusinessDate` theo giờ Việt Nam. Trạng thái dùng discriminated union, để trạng thái sai không viết ra được (§7).
6. **Aggregate nhỏ, mỗi aggregate kiểm bất biến của chính nó:** `EntryGroup` luôn cân; `ActionProposal` phải được người dùng xác nhận; **đầu vào của hàm xếp hạng sản phẩm không có trường hoa hồng** nên tư vấn trung lập được bảo đảm bằng kiểu (§8).
7. **Lỗi nghiệp vụ trả về `Result<T, E>`**, không ném exception. Ở biên HTTP, lỗi được đổi thành Problem Details (RFC 9457) và giữ trường `outcome` (đã ghi / chưa ghi / không rõ) như code hiện tại (§11).
8. **Tự lắp phụ thuộc ở composition root** cho từng profile (`user`, `ops`, `worker`), không dùng DI container. `Clock`, `IdGen` và `Random` được tiêm vào để test chạy cố định (§9, §12).
9. **Frontend không gọi nhà cung cấp AI** và không tự tính số liệu làm "sự thật". Frontend chỉ dùng `packages/domain` cho phần xem trước tức thì (§13).
10. **Công cụ:** Biome (lint và format), `tsc --strict` thêm một số cờ, dependency-cruiser. Không dùng SonarQube và không đo bộ chỉ số CK (§14).

---

## 1. Hiện trạng code (kiểm ngày 29/11/2026)

| Hạng mục | Thực tế | Đánh giá |
|---|---|---|
| Bố cục backend | Gần như mọi thứ nằm phẳng trong `src/runtime/*.ts`. `src/engine/` có 6 file logic thuần (`exact.ts`, `posting.ts`, `planning.ts`, `forecast.ts`…) | 🟡 Đã có "lõi thuần" nhưng chưa có ranh giới module |
| File quá lớn | `ai-function-calling.ts` 4.110 dòng; `app.ts` 1.482 dòng (toàn bộ route); `ai-planning-engine.ts` 1.154; `ai-rag.ts` 1.093; `agent-wallet.ts` 1.054; `shopping-decision.ts` 1.042 | ❌ God file |
| Phong cách | 175 `export function`, 15 `export class`, 102 `interface`, 21 `type` | ✅ Hướng hàm, nên giữ |
| Chạy TypeScript | `node src/runtime/main.ts`: Node 24 chạy TS trực tiếp bằng cách bỏ kiểu (type stripping); tsconfig `strict`, `verbatimModuleSyntax` | ✅ Cần thêm `erasableSyntaxOnly` |
| Lỗi | `ApiError(code, status, outcome, resultRef)` và `fail()` | ✅ Có `outcome` (đã ghi / chưa ghi / không rõ), rất hợp với lệnh liên quan tới tiền |
| Unit of Work | Lớp `Tx`: `lock()` (advisory lock), `context()` (`set_config` cho RLS), `now()` lấy giờ từ DB | ✅ Đúng như data-design.md D-DATA-14 và D-DATA-16 |
| Port có sẵn | `DecisionProvider` + `OllamaProvider` (`agent-provider.ts`) | ✅ Mẫu tốt để mở rộng |
| Thư viện runtime của backend | Chỉ 7 gói: fastify, pg, ajv, ajv-formats, argon2, canonicalize, nodemailer | ✅ Gọn |
| **Logic bị chép đôi** | `finweave-web/src/domain/` chép lại logic backend: `shopping-decision.ts` (910 dòng so với 1.042), `ai-briefing`, `plan-aim-engine`, `agent-wallet`, `ai-rag`, `data-governance`, `data-hygiene`… Phần đầu hai file `shopping-decision.ts` giống hệt nhau | ❌ Hai bản sẽ trôi lệch, và số liệu trên UI khác số của server |
| **AI gọi từ trình duyệt** | `finweave-web/src/services/ai-advisor.ts` gọi thẳng `generativelanguage.googleapis.com` (đường BYOK) | ❌ Vi phạm CON-V01 và CON-V02 |
| Tiền ở frontend | `currentPriceVnd: number` | 🟡 Số nguyên VND dưới 2⁵³ vẫn đúng, nhưng khi nhân phần trăm sẽ ra số lẻ mà không có chỗ làm tròn chung |
| Lint, format, kiểm ranh giới | Chưa có | ❌ |

---

## 2. Nguyên tắc

| # | Nguyên tắc | Hệ quả |
|---|---|---|
| C1 | **Server là nguồn sự thật cho mọi con số** | Frontend chỉ hiển thị và xem trước; AI chỉ diễn giải số do SQL tính (CON-K03) |
| C2 | **Một quy tắc nghiệp vụ chỉ có một chỗ viết** | `packages/domain`; không chép giữa frontend và backend |
| C3 | **Lõi thuần, vỏ lo I/O** (functional core, imperative shell) | Domain không import `pg`, `fetch` hay framework. Test domain không cần DB |
| C4 | **Chỉ tạo trừu tượng khi có lý do** | Port cho I/O bên ngoài và thứ thay thế được; không làm interface cho mọi thứ |
| C5 | **Trạng thái sai thì không viết ra được** | Brand, union, smart constructor |
| C6 | **Ranh giới phải do máy kiểm** | dependency-cruiser và tsc chạy trong CI, không dựa vào quy ước miệng |
| C7 | **Không phụ thuộc framework ở lõi** | Đổi Fastify sang Hono (nếu B chốt) chỉ chạm tới tầng `http/` |

---

## 3. Tổ chức repo và gói

### D-CODE-01. Workspace (đã chốt 29/11)

**Hiện trạng:** FinWeave đã là **một repo git** có hai package độc lập, `finweave-backend` và `finweave-web`. Mỗi package có `package.json`, lockfile và `node_modules` riêng (`finweave-web` còn có cả `pnpm-lock.yaml` lẫn `package-lock.json`). Ở gốc chưa có `pnpm-workspace.yaml`.

Thật ra đây là hai việc riêng: (1) **nối thành workspace và dùng chung code**, phần này mang lại gần hết lợi ích; (2) **đổi tên thư mục**, phần này chủ yếu cho đẹp mà tốn công nhất.

| Phương án | Ưu | Nhược |
|---|---|---|
| A. Giữ nguyên | Không phải làm gì | Logic tiếp tục bị chép đôi và trôi lệch; hai lockfile |
| **B. Thêm `pnpm-workspace.yaml` và `packages/`; giữ tên `finweave-backend`, `finweave-web`** | Dùng chung `domain` và `contracts`; một lockfile; sửa ít | Tên thư mục không theo quy ước `apps/` |
| C. Đổi hẳn sang `apps/` + `packages/` | Tên gọn, theo quy ước | Phải sửa 41 dòng trong workflow CI, khoảng 22 script trong `tools/`, 19 dòng ở Dockerfile và compose, 11 dòng ở `AGENTS.md`, 28 tài liệu. **61 chỗ trong code và script backend đọc `docs/` bằng đường dẫn tương đối** (`agent-provider.ts`, các script dựng hợp đồng được ghim), và chuyển thư mục sâu thêm một cấp là các chỗ này gãy lúc chạy. Nhánh đang mở bị conflict |

**Đã chốt: B.** Chỉ đổi tên thư mục nếu sau này đổi backend sang Hono/Workers, vì khi đó cũng phải đụng tới cấu trúc.

```
pnpm-workspace.yaml   finweave-backend, finweave-web, packages/*
finweave-backend/     backend: một mã nguồn, ba profile chạy  user | ops | worker
finweave-web/         PWA người dùng + admin (+ landing: cấu hình Vite riêng, build và deploy riêng)
packages/
  domain/     logic thuần dùng chung: money, ledger rules, plan math, budget, ngày VN
  contracts/  hợp đồng API, kiểu và schema sinh tự động, danh mục mã lỗi
  ui/         design token và component dùng chung cho web, admin, landing
  config/     tsconfig gốc, cấu hình Biome và dependency-cruiser
```

**Quy tắc:**
- `packages/domain` không phụ thuộc gói nào khác ngoài TypeScript chuẩn. Code này chạy được ở Node, trình duyệt và Workers.
- `finweave-web` không import `finweave-backend`, và ngược lại.
- Bỏ `finweave-web/package-lock.json`; toàn repo chỉ còn một `pnpm-lock.yaml` ở gốc. Sau khi gộp lockfile phải chạy lại toàn bộ test, vì phiên bản gói có thể bị phân giải khác đi.
- Tài liệu và file được ghim (`docs/contracts`, `docs/agent`…) giữ nguyên chỗ, nên `src/pins.ts` không đổi.

**Rủi ro khi đóng gói Docker:** backend để Node chạy TypeScript trực tiếp. Ở máy dev, pnpm chỉ tạo symlink tới `packages/domain` nên vẫn chạy được. Khi build image, pnpm chép package nội bộ vào `node_modules`, và Node báo lỗi `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING` với file `.ts` nằm trong `node_modules`. **Chốt:** `packages/domain` và `packages/contracts` có bước `tsc` xuất ra `.js` + `.d.ts` (thư mục `dist/`), và Dockerfile cài từ bản `dist`. Dev vẫn dùng mã nguồn qua symlink. Nếu backend chuyển sang Workers, bộ đóng gói của Workers tự xử lý.

---

## 4. Module nghiệp vụ và ranh giới

### D-CODE-02. Mười một module cộng `platform` (đã chốt 29/11)

| Module | Trách nhiệm | Sở hữu (schema và bảng) |
|---|---|---|
| `identity` | Đăng ký, OTP, passkey, phiên, thiết bị, xác nhận đủ 18 tuổi (CON-V03) | `fw_auth.*` |
| `ledger` | Workspace, tài khoản, sổ cái, nợ và quỹ chung, tài sản (khối lượng, giá vốn) | `fw_finance.*` (trừ `quotes`), `fw_commerce.debts_and_shared_funds` |
| `market` | Danh mục tài sản (instrument), giá vàng, cổ phiếu và tỷ giá, nguồn giá | Schema mới `fw_market` (gồm `quotes`, `fx_rates`, `instruments`), `fw_async.quote_basis`, `market_gate` |
| `ingestion` | OCR hóa đơn, ảnh chụp ví điện tử, CSV/Excel sao kê, khử trùng, quy tắc nhận diện cửa hàng, nguồn dữ liệu | `fw_async.*` (trừ phần giá), `fw_business.imports`, `import_previews`, `import_dedupe`, `fw_commerce.receipt_line_items`, `merchant_aliases` |
| `planning` | Ngân sách, mục tiêu, Plan & Aim, dự báo (Radar), mô phỏng, hồ sơ tài chính, Safe-to-Spend | `fw_business.*` (trừ import), `fw_commerce.user_finance_profile` |
| `commerce` | Trợ lý mua sắm: wishlist, canh giá, xếp hạng sản phẩm, Affordability, ưu đãi thanh toán, lớp affiliate | `fw_commerce.shopping_watchlist`, `wishlist_price_history`, `payment_perks` |
| `automation` | **Ví Ủy Quyền AI** (hạn mức theo kỳ và theo giao dịch, cấp phép chi), quy tắc tự động (hóa đơn định kỳ, tự tiết kiệm, giá giảm), payment intents | `fw_commerce.agent_wallets`, `automation_rules`, `payment_intents` |
| `assistant` | Hội thoại, ReAct, tool gateway, guardrail, Text-to-SQL, RAG, bộ nhớ AI, lời chào, Weekly Recap, cảnh báo, giọng nói; đề xuất hành động thay người dùng (Tool Card) | `fw_assistant.*`, `fw_ai.*` (trừ consent) |
| `privacy` | Đồng ý, xuất dữ liệu, xóa, thời hạn lưu, nhật ký truy cập dữ liệu | `fw_control.*`, `fw_ai.user_data_consents` |
| `notification` | Email (và push sau này); gom và phân phối cảnh báo | Không có bảng riêng; nhận việc qua outbox |
| `ops` | Cổng Admin, sự cố, phát hành, giám sát job | `fw_ops.*`, `fw_ops_private.*`, `fw_dispatch.*` |
| `platform` (shared kernel, không phải module nghiệp vụ) | Money, ID, Clock, lỗi, Result, Tx, logger, config, mã hóa (DEK), HTTP helper, outbox | Không sở hữu bảng nghiệp vụ |

Việc **chuyển bảng sang schema mới** (`ALTER TABLE … SET SCHEMA`) làm cùng đợt migration lớn trong data-design.md. Trước đợt đó, bảng trên là ánh xạ quyền sở hữu, còn tên schema giữ nguyên.

### Hướng phụ thuộc (DAG)

```mermaid
flowchart LR
  platform((platform))
  identity --> platform
  ledger --> platform
  market --> platform
  ingestion --> ledger
  planning --> ledger
  planning --> market
  commerce --> planning
  commerce --> ledger
  commerce --> market
  automation --> ledger
  automation --> planning
  automation --> commerce
  assistant --> automation
  assistant --> ledger
  assistant --> planning
  assistant --> commerce
  assistant --> ingestion
  assistant --> market
  privacy --> platform
  notification --> platform
  ops --> platform
```

**Luật phụ thuộc** (dependency-cruiser kiểm, sai thì lỗi):

| # | Luật |
|---|---|
| R1 | Không có vòng phụ thuộc, ở cả mức module lẫn mức file |
| R2 | Module A chỉ được import `modules/B/index.ts`, không được import file bên trong B |
| R3 | **Không module nào được import `assistant`.** AI đứng ngoài cùng và dùng các module khác qua API công khai, để các module lõi không biết AI tồn tại |
| R4 | `domain/` của mọi module chỉ được import `packages/domain` và `platform/core` (kiểu, Result). Không import `pg`, `fetch`, framework hay `infra/` |
| R5 | `ops` không import module người dùng. Ops chỉ đọc qua view thống kê đã ẩn danh. Đây là lý do Admin không thấy được số dư (CON-L11) |
| R6 | `privacy` không import module khác. Mỗi module tự hiện thực `PersonalDataPort { export(ws), erase(ws) }` (định nghĩa trong `platform`), và composition root đưa danh sách vào `privacy`. Nhờ vậy thêm module mới không cần sửa `privacy`, còn test CI (data-design.md §11) kiểm không module nào thiếu port |
| R7 | `finweave-web` (gồm admin và landing) chỉ được import `packages/*`, không được import `finweave-backend` |
| R8 | **`automation` không import `assistant`.** `assistant` chỉ được gọi `automation.authorize()` hoặc `automation.propose…()`; quyết định cho chi hay không nằm ở `automation` |

### Vì sao tách `automation` khỏi `assistant`

- **Thứ giới hạn AI không nên do chính module AI sở hữu.** Ví Ủy Quyền là hàng rào chặn AI chi quá hạn mức. Nếu ví nằm trong `assistant`, một lỗi code hoặc một lần prompt injection ở `assistant` xảy ra ngay trong module giữ hàng rào. Khi tách ra, `assistant` chỉ đề xuất; `automation` mới cấp phép.
- **Quy tắc tự động không cần AI.** Hóa đơn định kỳ, tự tiết kiệm và báo giá giảm đều chạy bằng job.
- **Luật R3 cấm import `assistant`.** Nếu ví nằm trong `assistant` thì `ledger` và `planning` không đọc được hạn mức của ví.
- **Cái giá:** thêm một module và một lần gọi qua ranh giới. Phụ thuộc vẫn một chiều.

### Vì sao Safe-to-Spend và hồ sơ tài chính ở `planning`

- Safe-to-Spend lấy số dư từ `ledger`, nhưng các phần bị trừ đi (hóa đơn sắp tới, tiền dành cho mục tiêu, ngân sách, quỹ dự phòng) đều thuộc `planning`.
- Hồ sơ tài chính thay đổi theo kế hoạch và mục tiêu, không theo việc mua sắm. Khi tính Affordability, `commerce` gọi query của `planning`.
- Không tách thêm module `insights` chỉ để tính chỉ số: module đó không có bảng riêng, còn định nghĩa chỉ số đã nằm ở view `fw_semantic` (data-design.md D-DATA-21).
- Lỗi đã biết của công thức Safe-to-Spend (trừ cả quỹ dự phòng 3 tháng nên kết quả thường ra 0) nằm ở công thức, không phải ở vị trí module. Xử lý ở `behavior.md`.

### Cách các module nói chuyện với nhau

| Khi nào | Cách | Ví dụ |
|---|---|---|
| Cần cùng một transaction | **Gọi đồng bộ qua API công khai, truyền chung `Tx`** | `ingestion.confirmReceipt` gọi `ledger.recordExpense(tx, …)`: hóa đơn được xác nhận và bút toán được ghi cùng commit |
| Hiệu ứng phụ, cho phép chậm hoặc làm lại | **Domain event ghi vào outbox** (data-design.md D-DATA-15) | `TransactionRecorded` → `planning` cập nhật cảnh báo ngân sách → `notification` gửi email |
| Đọc dữ liệu của module khác để tính toán | Query công khai trả về kiểu dữ liệu thuần, hoặc đọc view `fw_semantic` | `commerce` đọc Safe-to-Spend từ `planning` |

**Không dùng `EventEmitter` trong bộ nhớ** cho hiệu ứng cần bền vững: mất khi tiến trình khởi động lại, và không chạy cùng transaction.

### Bản đồ context (DDD chiến lược)

| Quan hệ | Kiểu | Ghi chú |
|---|---|---|
| `ledger` → các module khác | **Open Host Service** | Lệnh (`recordExpense`, `reverse`…) và sự kiện đã công bố, ổn định |
| `assistant` → các module | **Customer–Supplier**, qua tool gateway | Mỗi tool là một use case công khai của module chủ, có schema đầu vào và đầu ra |
| Nhà cung cấp bên ngoài (Gemini, Groq, VNDIRECT, PNJ, BTMC, Resend, R2) | **Anti-corruption layer** | Adapter đổi dữ liệu bên ngoài thành kiểu nội bộ (`Quote`, `OcrDraft`, `LlmReply`). Dữ liệu bên ngoài không lọt vào domain |
| `packages/domain` | **Shared kernel** | Chỉ chứa kiểu và hàm ổn định, được cả frontend và backend dùng |

---

## 5. Cấu trúc bên trong một module

### D-CODE-03. Vertical slice + hexagonal gọn nhẹ

```
finweave-backend/src/modules/ledger/
  index.ts              ← API công khai duy nhất: commands, queries, types, events
  domain/
    entry-group.ts      ← kiểu + smart constructor + bất biến (thuần)
    account.ts
    errors.ts           ← union mã lỗi của module
  application/
    record-expense.ts   ← mỗi use case một file: (tx, ports, input) → Result
    reverse-entry.ts
    queries.ts          ← đọc từ fw_semantic, trả kiểu thuần
  infra/
    store.ts            ← SQL/Drizzle cho bảng của module
  http/
    routes.ts           ← adapter cho framework: parse DTO → gọi use case → map kết quả
  jobs/
    snapshot-balances.ts
  *.test.ts             ← test đặt cạnh file được test
```

| Quyết định | Chốt | Lý do |
|---|---|---|
| Lệnh ghi | Đi qua domain (smart constructor, bất biến) → `store` → outbox, trong một `Tx` | Toàn vẹn |
| Truy vấn đọc | Đọc thẳng view `fw_semantic` hoặc SQL, trả DTO; **không dựng domain object** | CQRS nhẹ: nhanh, đơn giản, cùng định nghĩa chỉ số với AI (data-design.md D-DATA-21) |
| Truy cập DB | Một `store.ts` cho mỗi module, với các hàm có tên nghiệp vụ (`insertEntryGroup`, `findAccount`); **không có `Repository<T>` chung** | data-design.md chọn SQL-first; bất biến của sổ nằm ở DB. Store được test trên Postgres thật (devDependencies đã có embedded-postgres), không mock |
| Port | Chỉ cho I/O ra ngoài và thứ thay được: LLM, OCR, nguồn giá, email, object storage, đồng hồ, ID, ngẫu nhiên, mã hóa | C4 |
| Framework | `http/` là chỗ duy nhất biết Fastify (hoặc Hono) | C7. Chọn framework ở api-design.md và B |

---

## 6. Phong cách TypeScript

### D-CODE-04. Dữ liệu + hàm, không dùng class trong domain

| Phương án | Đánh giá |
|---|---|
| Class có phương thức (OOP cổ điển) | Mất prototype khi chuyển qua JSON hoặc `structuredClone`; tree-shake kém ở web; ngược với phong cách code hiện tại |
| **Kiểu `readonly` + hàm thuần + smart constructor** | ✅ **Chốt.** Serialize thẳng, dùng chung frontend và backend, test dễ, khớp với 175 hàm đang có |
| Thư viện hàm (Effect, fp-ts) | Mạnh nhưng nặng và khó học; không cần ở quy mô này |

**Đã chốt (29/11).** Để IDE gợi ý gần giống gọi phương thức, mỗi value object là một module và được import theo kiểu namespace:

```ts
import * as Money from '@finweave/domain/money';
const total = Money.add(a, b);     // đọc gần như a.add(b)
```

Class chỉ dùng cho **lỗi** (kế thừa `Error` để có stack trace), **adapter có trạng thái** (kết nối, circuit breaker) và `Tx`.

**Đánh đổi đã chấp nhận:**
- Đóng gói chỉ có lúc biên dịch (`readonly`, brand, smart constructor), không có `#private` lúc chạy. Bù lại bằng cách **parse ở cổng vào**: dữ liệu từ API, DB hay tool của AI đều phải qua hàm parse rồi mới thành kiểu domain.
- Người quen Java/C# cần làm quen một chút.
- **Lý do chọn:** dữ liệu FinWeave đi qua nhiều ranh giới (DB, JSON API, cache của TanStack Query, state React, worker thread, đầu vào tool AI). Object thường đi thẳng qua; với class, ranh giới nào cũng phải dựng lại object, và quên một chỗ là lỗi (`instanceof Money` ra `false`).

**Ràng buộc từ runtime:** Node chạy TypeScript trực tiếp bằng cách bỏ kiểu, nên chỉ chấp nhận cú pháp xóa được. Theo TypeScript, chế độ này **không hỗ trợ `enum`, namespace có code chạy, parameter property trong class và `import =` / `export =`**. Vì vậy:

```jsonc
// packages/config/tsconfig.base.json (thêm vào cấu hình hiện tại)
{
  "compilerOptions": {
    "strict": true,
    "erasableSyntaxOnly": true,          // chặn enum, namespace có code, parameter property
    "verbatimModuleSyntax": true,        // đã có
    "noUncheckedIndexedAccess": true,    // arr[i] có kiểu T | undefined
    "exactOptionalPropertyTypes": true,
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true
  }
}
```

Thay cho `enum`:

```ts
export const ACCOUNT_KINDS = ['cash', 'bank', 'ewallet', 'credit_card', 'savings', 'loan'] as const;
export type AccountKind = (typeof ACCOUNT_KINDS)[number];
```

**Công cụ (D-CODE-12):**
- **Biome** lo lint và format (miễn phí, một công cụ, như B đề xuất).
- `tsc --noEmit` kiểm kiểu.
- **dependency-cruiser** kiểm ranh giới.

---

## 7. Value object và kiểu nền (`packages/domain`)

### D-CODE-05

| Kiểu | Định nghĩa | Quy tắc |
|---|---|---|
| `Money` | `{ readonly amount: bigint; readonly currency: CurrencyCode }` | Cộng hoặc trừ khác loại tiền thì trả lỗi `CURRENCY_MISMATCH`. Nhân với `Percent` thì làm tròn nửa lên về đơn vị nhỏ nhất bằng **một hàm duy nhất** (data-design.md D-DATA-11). `allocate(money, weights)` chia theo phần dư lớn nhất. JSON dạng chuỗi |
| `CurrencyCode` | Union từ bảng tham chiếu (`'VND' \| 'USD' \| …`) kèm `minorUnit` | VND có `minorUnit = 0` |
| `Quantity` | `{ value: Decimal; unit: Unit }` với `Decimal` là chuỗi chuẩn hóa cùng các hàm cộng, trừ, so sánh | Số chữ số thập phân theo từng loại tài sản; vàng tính theo chỉ |
| `Price` | `Money` cho mỗi `Unit` | |
| `Percent` | Số nguyên theo phần triệu (`0.125` lưu là `125_000`) | Tránh số thực |
| `BusinessDate` | Chuỗi `YYYY-MM-DD` có brand | Tạo từ thời điểm cộng múi giờ `Asia/Ho_Chi_Minh`. Không dùng `Date` của JavaScript cho ngày nghiệp vụ |
| `Month`, `DateRange` | `{ start: BusinessDate; end: BusinessDate }` (nửa mở) | Khớp `daterange` của data-design.md |
| ID | `type AccountId = string & { readonly __brand: 'AccountId' }` | Không truyền nhầm `UserId` vào chỗ cần `AccountId`. Chuỗi là UUIDv7 |
| `RefCode` | 8 ký tự Crockford base32 | Mã cho người đọc (data-design.md D-DATA-05) |
| `Email` | Smart constructor: chuẩn hóa chữ thường và kiểm định dạng | |
| `Result<T, E>` | `{ ok: true; value: T } \| { ok: false; error: E }` | Tự viết khoảng 20 dòng, không thêm thư viện (AGENTS.md: thêm gói phải được duyệt) |

Ví dụ:

```ts
export type Money = { readonly amount: bigint; readonly currency: CurrencyCode };

export function add(a: Money, b: Money): Result<Money, 'CURRENCY_MISMATCH'> {
  if (a.currency !== b.currency) return err('CURRENCY_MISMATCH');
  return ok({ amount: a.amount + b.amount, currency: a.currency });
}
```

**Frontend dùng chung `Money`.** `bigint` chạy được trên mọi trình duyệt hiện đại. Định dạng hiển thị `vi-VN` và chế độ ẩn số (`masked`) cũng nằm trong `packages/domain/format.ts`.

---

## 8. Aggregate, bất biến và sự kiện

### D-CODE-06

| Module | Aggregate (gốc) | Bất biến chính | Cách tạo | Sự kiện |
|---|---|---|---|---|
| `ledger` | **`EntryGroup`** ◆ `PostingLine[2..*]` | Cân theo từng loại tiền; mỗi dòng khác 0; mọi ledger account cùng workspace; đã niêm phong thì không đổi | `forExpense`, `forIncome`, `forTransfer`, `forDebtSettlement`, `forReversal(original)`: chỉ có những đường này tạo ra nhóm bút toán | `TransactionRecorded`, `TransactionReversed` |
| `ledger` | `Account` (union theo `kind`) | `credit_card` phải có `terms`; lưu trữ (archive) thì vẫn giữ lịch sử | `openAccount(kind, …)` | `AccountOpened`, `AccountArchived` |
| `ingestion` | `ReceiptDraft` / `ImportBatch` | Chỉ được đi theo bảng chuyển trạng thái (`behavior.md`); mỗi trường có độ tin cậy riêng; xác nhận đúng một lần | `fromOcr(draft)`, `fromCsv(rows)` | `ReceiptConfirmed`, `ImportCommitted` |
| `planning` | `Budget` | Hai ngân sách cùng danh mục không được chồng khoảng thời gian (`WITHOUT OVERLAPS`); hạn mức > 0 | `setBudget` | `BudgetThresholdCrossed` |
| `planning` | `Goal` | Mục tiêu > 0; khoản góp không vượt quá số còn thiếu | `createGoal` | `GoalReached` |
| `commerce` | `ShoppingDecision` | Lưu ảnh chụp dữ liệu đầu vào (giá, tình hình tài chính) để tái lập kết quả; thứ hạng không phụ thuộc affiliate | `decide(needs, offers, finance)` | `DecisionMade` |
| `commerce` | `WatchItem` | Giá mục tiêu > 0 | `watch(product, target)` | `PriceDropDetected` |
| `assistant` | **`ActionProposal`** (Tool Card) | Tool ghi dữ liệu **phải** đi qua trạng thái `proposed → confirmed` do người dùng bấm; có hạn; hoàn tác được nếu tool hỗ trợ | `propose(tool, input)` | `ActionExecuted`, `ActionUndone` |
| `automation` | `AgentWallet` | Đã chi ≤ hạn mức trong kỳ; mỗi lệnh ≤ hạn mức mỗi giao dịch; khóa theo workspace khi chi (data-design.md D-DATA-14) | `configureWallet` | `WalletLimitHit` |
| `privacy` | `Consent` | Mỗi mục đích có phiên bản văn bản; rút đồng ý thì dừng xử lý mục đích đó | `grant`, `revoke` | `ConsentRevoked` (bộ nhớ AI xóa embedding) |
| `privacy` | `ErasureRequest` | Chạy đủ các `PersonalDataPort`; có hạn (data-design.md §11) | `requestErasure` | `WorkspaceErased` |
| `identity` | `OtpChallenge`, `Session` | Số lần thử ≤ N; hết hạn; dùng một lần | | `SessionRevoked` |

**Tham chiếu giữa các aggregate chỉ bằng ID.** Không aggregate nào giữ cả đối tượng của aggregate khác.

### Tư vấn trung lập được kiểm bằng kiểu

```ts
// commerce/domain/ranking.ts: đầu vào KHÔNG có trường hoa hồng hay affiliate
export type RankInput = {
  readonly needs: NeedProfile;
  readonly offers: readonly Offer[];        // Offer không có commission, affiliateUrl
  readonly finance: AffordabilityContext;
};
export function rank(input: RankInput): readonly RankedOffer[] { /* thuần */ }

// commerce/application/decorate-links.ts: chạy SAU rank, chỉ thay URL
export function decorateLinks(ranked: readonly RankedOffer[], linker: AffiliateLinker): readonly LinkedOffer[];
```

Có hai test đi kèm:
- Test thuộc tính (property test): bật hay tắt `linker` thì thứ hạng và điểm giữ nguyên (QĐ-3).
- Test kiến trúc: `ranking.ts` không được import `affiliate`.

### Sơ đồ lớp: lõi sổ cái và hành động của AI

```mermaid
classDiagram
  class EntryGroup {
    <<aggregate root>>
    +id: EntryGroupId
    +workspaceId: WorkspaceId
    +occurredOn: BusinessDate
    +source: EventSource
    +sealed: boolean
    +reversalOf?: EntryGroupId
    +forExpense(cmd) Result~EntryGroup~
    +forTransfer(cmd) Result~EntryGroup~
    +forReversal(original) Result~EntryGroup~
  }
  class PostingLine {
    +ledgerId: LedgerAccountId
    +amount: Money
  }
  class LedgerAccount {
    +id: LedgerAccountId
    +type: asset|liability|income|expense|equity
    +accountId?: AccountId
  }
  class Account {
    <<aggregate root>>
    +kind: AccountKind
    +name: string
    +currency: CurrencyCode
  }
  EntryGroup "1" *-- "2..*" PostingLine
  PostingLine --> LedgerAccount
  LedgerAccount --> Account : 0..1

  class ActionProposal {
    <<aggregate root>>
    +tool: ToolName
    +input: ToolInput
    +status: proposed|confirmed|executed|rejected|expired|undone
    +confirm(by) Result
    +execute(tx, gateway) Result
  }
  class AgentWallet {
    <<aggregate root>>
    +periodLimit: Money
    +perTxLimit: Money
    +spentInPeriod: Money
    +authorize(amount) Result
  }
  ActionProposal ..> AgentWallet : dùng khi tool là chi tiêu
  ActionProposal ..> EntryGroup : tool ghi sổ qua ledger API
```

---

## 9. Port và adapter

### D-CODE-07

| Port (`platform` hoặc module) | Adapter | Lớp bọc ngoài (decorator) |
|---|---|---|
| `LlmProvider` | `GeminiAdapter` (paid tier, CON-V02), `GroqAdapter`, `OllamaAdapter` (dev hoặc offline; có `OllamaProvider`) | Timeout bằng `AbortSignal`; thử lại có jitter khi gặp lỗi 429 hoặc 5xx; circuit breaker; **chuỗi dự phòng** (Strategy); **chặn khi chạm trần chi tiêu**. Chọn model cụ thể ở `ai-design.md` |
| `EmbeddingProvider` | Gemini Embedding 2, 768 chiều (data-design.md D-DATA-22) | Gom lô |
| `OcrProvider` | Gemini multimodal | Pipeline: tiền xử lý → trích xuất → kiểm (Chain) |
| `SpeechToText`, `TextToSpeech` | Groq Whisper; TTS chốt ở `ai-design.md` (edge-tts có rủi ro điều khoản, Constraints §6) | Timeout |
| `MarketFeed` | `PnjFeed`, `BtmcFeed`, `VndirectFeed` → kiểu `Quote` chung | Cache theo TTL; đánh dấu `stale` |
| `ProductSource` | `GroundingSearch` (chỉ để tìm hiểu, CON-V04), `MarketplaceApi` (link mua) | |
| `AffiliateLinker` | `NoopLinker` (bản dự thi), `AccesstradeLinker`… | Chạy sau xếp hạng |
| `Mailer` | Resend, Gmail SMTP (dự phòng) | Thử lại qua outbox |
| `ObjectStore` | R2 (chỉ khi người dùng bật lưu chứng từ) | Link ký có hạn |
| `KeyVault` | Bọc và mở DEK bằng KEK (data-design.md D-DATA-18) | Cache DEK trong một request |
| `Clock`, `IdGen`, `Random` | Thật / cố định cho test | `Random` có seed cho mô phỏng Monte Carlo |
| `Outbox` | Bảng `fw_dispatch.jobs` | |
| `PersonalDataPort` | Mỗi module tự hiện thực | |

**Thứ tự xử lý quanh LLM:** `ContextBuilder` (tối thiểu hóa, thay PII bằng token, CON-L06) → `Guardrail` (vào) → `LlmProvider` → `Guardrail` (ra) → `EvidenceBinder` (gắn thẻ bằng chứng vào ID dữ liệu thật). **Che PII là một bước riêng trước adapter**, không giấu trong adapter, để đổi nhà cung cấp không làm mất bước che.

---

## 10. Mẫu thiết kế được dùng và không dùng

### D-CODE-08

| Mẫu | Dùng ở đâu | Lý do |
|---|---|---|
| **Smart constructor / Factory** | `EntryGroup.forExpense`…, `openAccount` | Đối tượng hợp lệ ngay từ lúc sinh ra |
| **Command** | Mọi lệnh ghi có `idempotencyKey`, trùng với `fw_finance.commands` | Chống ghi trùng; nhật ký; hoàn tác |
| **Unit of Work** | `Tx` + `withTx()` | Một use case là một transaction |
| **State** (bảng chuyển trạng thái + union) | `ReceiptDraft`, `ImportBatch`, `ActionProposal`, `ErasureRequest`, `Plan` | Chặn chuyển trạng thái sai |
| **Strategy** | Gợi ý danh mục (theo luật hoặc AI), chuỗi LLM dự phòng, cách tính giá vốn (bình quân trước, FIFO sau), mô hình dự báo của Radar | Đổi thuật toán không chạm domain |
| **Adapter + Anti-corruption** | Mọi nhà cung cấp bên ngoài | §9 |
| **Decorator** | Timeout, thử lại, circuit breaker, cache, đo đạc quanh adapter | Không sửa adapter gốc |
| **Chain / Pipeline** | Middleware HTTP (xác thực → giới hạn tần suất → validate); OCR 3 lượt; guardrail của AI | Mỗi bước một trách nhiệm |
| **Specification / Policy** | `BudgetAlertPolicy`, `AffordabilityPolicy`, `WalletSpendPolicy`, `AiConsentPolicy` | Quy tắc tách riêng, test riêng |
| **Template Method (dạng hàm)** | Quy trình import chung (đọc → chuẩn hóa → khử trùng → xem trước); mỗi nguồn chỉ cung cấp các bước riêng | Tránh chép code giữa CSV, OCR và ảnh chụp |
| **Composite** | Cây danh mục chi tiêu; cây hệ thống tài khoản | |
| **Outbox / Observer bền vững** | Domain event | data-design.md D-DATA-15 |
| **Special Case** | `MissingValue` kèm lý do (`null ≠ 0`, giữ như tài liệu C) | Không biến dữ liệu thiếu thành 0 |

**Không dùng:**
- Active Record, `Repository<T>` chung, DI container.
- Singleton (trừ pool kết nối và config).
- Kế thừa sâu.
- `EventEmitter` cho hiệu ứng cần bền vững.
- Visitor, Mediator, Memento: chưa có chỗ cần.

**Anti-pattern cần dọn:**
- God file (§1).
- Primitive obsession: `number` cho tiền, `string` trần cho ID.
- Logic bị chép đôi giữa frontend và backend.

---

## 11. Mô hình lỗi

### D-CODE-09

| Tầng | Cách | Ví dụ |
|---|---|---|
| Domain | `Result<T, E>`. `E` là union mã lỗi của module | `'LEDGER_UNBALANCED' \| 'ACCOUNT_ARCHIVED' \| 'CURRENCY_MISMATCH'` |
| Application | Trả `Result`; lỗi hạ tầng (DB, mạng) thì ném exception | |
| HTTP | Map sang **Problem Details (RFC 9457)**: `type`, `title`, `status`, `detail`, kèm phần mở rộng `code`, `outcome` (`committed` / `not_committed` / `unknown`), `resultRef`, `fields[]` | Giữ ý nghĩa `outcome` của `ApiError` hiện tại. Client biết khi nào được thử lại an toàn |
| Danh mục | `packages/contracts/errors.ts`: mã lỗi → HTTP status → khóa thông điệp tiếng Việt. Tài liệu sinh từ file này | Mã lỗi không đổi; thông điệp sửa được |
| Bug | Exception không lường trước → 500. Nếu đã vào transaction ghi tiền thì `outcome: unknown` | Client kiểm lại bằng idempotency key |

Lời nhắn hiện cho người dùng không chứa dữ liệu L3 hay L4 (data-design.md D-DATA-17). Log ghi `code`, không ghi payload.

---

## 12. Mối quan tâm xuyên suốt

### D-CODE-10

| Chủ đề | Chốt |
|---|---|
| **Validation 3 lớp** | (1) DTO ở `http/`, theo schema của hợp đồng API; (2) smart constructor ở domain; (3) ràng buộc DB. Không lớp nào thay được lớp khác |
| **Transaction** | `withTx(ctx, fn)` ở tầng `http` hoặc `jobs`: `BEGIN` → `set_config` cho RLS → advisory lock nếu ghi sổ → kiểm và ghi idempotency → `fn(tx)` → outbox → `COMMIT` |
| **Phân quyền** | `http/` xác thực. `application/` kiểm policy (`can(actor, action, resource)`) cho tính năng nhiều người (quỹ chung). RLS là lớp cuối (data-design.md §9) |
| **Composition root** | `finweave-backend/src/compose.ts`: hàm `compose(profile, config)` lắp adapter và module cho `user`, `ops` hoặc `worker`. Không dùng container |
| **Config** | Có kiểu, kiểm lúc khởi động, sai thì dừng ngay (giữ `config.ts` và `allowedEnv`). Secret đọc từ `FW_SECRET_FILE` |
| **Feature flag** | Một file `flags.ts`: mỗi flag có chủ, giá trị mặc định và điều kiện gỡ. Chỉ đánh giá ở composition root hoặc application. Không lồng flag trong flag. Ví dụ: `affiliate.enabled = false` (QĐ-3), `voice.enabled` |
| **Log và trace** | Logger được tiêm vào. `AsyncLocalStorage` mang `request_id`, `profile`, `module` và workspace đã hash. Danh sách trường bị che: mọi dữ liệu L3 và L4. Chi tiết ở `nfr-operations.md` |
| **Đồng thời trong Node** | Việc nặng CPU (Monte Carlo, xử lý ảnh) chạy ở `worker_threads` hoặc job. Mọi lời gọi ra ngoài có `AbortSignal` timeout. Upload dùng stream có giới hạn kích thước (`boundedJSON` đã có) |
| **Lập trình an toàn** | **Chống SSRF:** server chỉ tải URL thuộc danh sách sàn cho phép, chặn IP nội bộ, không tự đi theo redirect (ví dụ khi kiểm link sản phẩm còn mở được). Regex trên dữ liệu người dùng không được backtrack nặng. Giới hạn kích thước JSON. Chi tiết ở `security-design.md` |
| **Sinh code** | Hợp đồng API → kiểu và schema (`packages/contracts`); DB → schema Drizzle (`drizzle-kit pull`, data-design.md D-DATA-04); `docs/agent/tool-registry.json` → kiểu tool; danh mục lỗi → tài liệu |
| **Tiêu chí chọn thư viện** | Giấy phép MIT, Apache hoặc BSD; có bản phát hành trong 12 tháng gần nhất; không có phần native nếu phải chạy ở edge; gói cho web phải nhỏ; thay được thì đặt sau port. **Thêm gói phải được duyệt** (AGENTS.md) |
| **Code review** | Dùng PR template đã có. Thêm `CODEOWNERS` theo module |

---

## 13. Frontend

### D-CODE-11

```
finweave-web/src/
  app/            router, provider, layout
  features/<tính năng>/
    components/   UI của tính năng
    hooks/        hook gọi API (sinh từ hợp đồng) + view model
    *.test.tsx
  ui/             (từ packages/ui) design token, component chung
```

| Quyết định | Chốt |
|---|---|
| Logic nghiệp vụ | **Chỉ dùng `packages/domain` để xem trước tức thì** (máy tính Plan & Aim, tiến độ ngân sách khi gõ). Con số chính thức luôn lấy từ API. Xóa `src/domain/` chép đôi sau khi chuyển xong |
| AI | **Không gọi nhà cung cấp AI từ trình duyệt.** Bỏ `services/ai-advisor.ts` và đường BYOK (CON-V01, CON-V02). Mọi lời gọi AI đi qua `finweave-backend` |
| Dữ liệu từ server | TanStack Query, hook sinh từ hợp đồng. Công cụ sinh chốt ở `api-design.md` |
| Form | React Hook Form + Zod; schema lấy từ `packages/contracts`, không viết tay lại |
| State | Dữ liệu server nằm trong Query; state giao diện để cục bộ. Không thêm store toàn cục khi chưa cần |
| Tiền | `Money` và hàm định dạng từ `packages/domain`; chế độ ẩn số dùng một hàm chung |
| Kích thước file | Component quá 300 dòng thì tách. Hiện `AiActionCards.tsx` 1.311 dòng, `Auth.tsx` 1.036 dòng |

---

## 14. Đo chất lượng và cưỡng chế

### D-CODE-12

| Kiểm | Công cụ (miễn phí) | Ngưỡng |
|---|---|---|
| Kiểu | `tsc --noEmit` với cấu hình ở §6 | 0 lỗi |
| Lint và format | Biome | 0 lỗi; độ phức tạp nhận thức ≤ 15 mỗi hàm 🟡 (kiểm tên rule của Biome khi cài) |
| Ranh giới | dependency-cruiser: R1–R7 ở §4; `domain/` không import I/O | 0 vi phạm. Bắt đầu ở mức `warn`, sau khi dọn xong thì nâng lên `error` |
| Kích thước | Script CI: file quá 500 dòng thì cảnh báo, quá 800 dòng thì lỗi (có danh sách ngoại lệ, mỗi ngoại lệ có hạn gỡ) | |
| Bất biến | Unit test cho mọi smart constructor và policy; property test cho `Money.allocate`, `rank` (bật hoặc tắt affiliate), cân bút toán | Bắt buộc với `ledger`, `commerce/ranking`, `assistant/wallet` |
| Đồ thị module | `depcruise --output-type mermaid` → `docs/architecture/modules.generated.md` | Sinh lại trong CI |

### Biome (đã chốt 29/11)

| Phương án | Ưu | Nhược |
|---|---|---|
| **Biome** | Một công cụ cho cả lint và format; một file cấu hình; từ v2 có lint dựa trên kiểu mà không cần `tsc`, có plugin GritQL, có nhóm luật React | Phần suy luận kiểu tự viết nên không phủ hết như TypeScript chính thức; ít luật và plugin hơn ESLint |
| Oxlint (+ oxfmt hoặc Prettier) | Nhanh hơn, nhiều luật hơn | Formatter tách riêng; lint dựa trên kiểu còn ở bản alpha |
| ESLint + typescript-eslint + Prettier | Nhiều plugin nhất; lint dựa trên kiểu đầy đủ | Chậm; ghép nhiều công cụ. Repo chưa có cấu hình ESLint nào để giữ lại |

**Cách triển khai an toàn:**
1. **Loại file được ghim và file sinh tự động khỏi formatter:** hợp đồng OpenAPI, `target-model.json`, `native-bridge-003.json`, `api005.generated.json`, `docs/agent/*.json`, `*.generated.*`. Nếu bị format thì hash đổi và `verify:pins` báo lỗi.
2. **Lần format đầu làm trong một commit riêng**, và ghi commit đó vào `.git-blame-ignore-revs`. Báo trước cho các nhánh đang mở.
3. Luật lint bật ở mức cảnh báo, rồi nâng lên lỗi theo từng module khi đã dọn xong.
4. `tsc --strict` vẫn là nơi kiểm kiểu thật; Biome không thay được nó. Nếu cần luật Biome chưa có, thêm Oxlint riêng cho luật đó.

**Không dùng:** SonarQube và bộ chỉ số CK (WMC, DIT, LCOM…). Code chủ yếu là hàm và không kế thừa, nên các chỉ số này ít ý nghĩa. Ba kiểm bên trên đã bắt đúng vấn đề thật: vòng phụ thuộc, God file và độ phức tạp.

---

## 15. Tài liệu và sơ đồ

### D-CODE-13

| Giữ | Ở đâu |
|---|---|
| Bản đồ context và DAG module | §4 (Mermaid) |
| Đồ thị phụ thuộc thật | Sinh tự động (§14) |
| Sơ đồ lớp cho lõi | §8 (sổ cái, hành động AI). Thêm sơ đồ cho `ingestion` và `commerce` khi tách xong module |
| Bảng ánh xạ lớp ↔ bảng ↔ DTO | Sinh từ `packages/contracts` và `drizzle-kit pull`. Không viết tay |
| Máy trạng thái, sequence | `behavior.md` |

**Bỏ:** CRC card, OCL, robustness diagram (BCE), object diagram. Đây là sản phẩm của môn học; FinWeave không đi theo yêu cầu môn học (mục tiêu dự án). Nếu cần trình bày thì có thể sinh từ code sau.

---

## 16. Chuyển từ hiện trạng sang đích

Thứ tự làm. Mỗi bước giữ CI xanh và không đổi hành vi.

1. **Thêm công cụ** (không làm hỏng gì): Biome, dependency-cruiser ở mức `warn`, các cờ tsconfig ở §6, script đo kích thước file.
2. **Tạo `pnpm-workspace.yaml` và `packages/domain`** (gộp lockfile, có bước build ra JS cho Docker), rồi chuyển `src/engine/*` (exact, posting, planning, forecast) và phần thuần của `shopping-decision`, `ai-briefing`, `plan-aim-engine` sang. Frontend và backend cùng import. Xóa bản chép trong `finweave-web/src/domain`.
3. **Bỏ đường BYOK** ở frontend (`ai-advisor.ts`).
4. **Tách `app.ts`** thành `modules/*/http/routes.ts`. **Tách `ai-function-calling.ts`** theo tool: mỗi tool thành một use case của module chủ, `assistant` chỉ giữ phần điều phối.
5. **Chuyển `src/runtime/*` vào `modules/*`** theo bảng ở §4. Nâng dependency-cruiser lên `error`.
6. **Làm cùng đợt migration lớn của data-design.md:** đổi kiểu, chuyển schema, chạy `drizzle-kit pull`, viết lại `store.ts`.
7. (Đã làm ở bước 2) Workspace giữ tên thư mục cũ; chỉ sửa CI ở chỗ lệnh cài đặt và bước build `packages/*` cho Docker.

---

## 17. Câu trả lời của đội (29/11/2026)

1. **Workspace:** chọn phương án B: thêm `pnpm-workspace.yaml` và `packages/`, giữ tên `finweave-backend` và `finweave-web` (D-CODE-01).
2. **Module:** 11 module. Ví Ủy Quyền AI, quy tắc tự động và payment intents tách thành `automation`; Safe-to-Spend và hồ sơ tài chính ở `planning` (D-CODE-02).
3. **Phong cách:** dữ liệu thuần + hàm, import theo namespace; class chỉ cho lỗi, adapter có trạng thái và `Tx` (D-CODE-04).
4. **Lint và format:** Biome, triển khai theo 4 bước ở §14 (D-CODE-12).

---

## Ghi chú v1.2 (29/11/2026): điều chỉnh sau khi hoàn thiện thư mục B

Những dòng dưới đây thay cho nội dung tương ứng ở trên. Nguồn: thư mục B, file `fr-rationale.md` (đã có 3 vai đọc lại), `reliability-release-compliance.md`, `architecture-overview.md`.

- **Landing** (R7) viết bằng HTML/TypeScript thuần, build riêng, không import code của app.
- **Cờ tính năng:** một bảng trong `ops` + hàm `isEnabled(flag, user)` ở `platform`. Cờ quá hạn làm CI báo đỏ.

---

## Phụ lục A. Các chủ đề trong bản brainstorm: đã chốt ở đâu

| Chủ đề | Chốt ở |
|---|---|
| Tổ chức gói, quy tắc phụ thuộc, public API của module | §3, §4 |
| Phân loại lớp theo tầng | §5 |
| Entity, value object, aggregate, domain service, event, policy, factory | §7, §8, §10 |
| Rich hay anemic | **Hàm thuần có hành vi** cho lõi (`ledger`, `commerce/ranking`, `wallet`); CRUD đơn giản đi thẳng từ application xuống store |
| GRASP, SOLID, DIP | Thể hiện qua port (§9), composition root (§12) và luật R1–R7 |
| Kế thừa hay composition | Không kế thừa trong domain; dùng union và composition |
| Mẫu thiết kế | §10 |
| Ánh xạ sang TypeScript, tiền trong JavaScript, serialize | §6, §7 |
| Validation, transaction, phân quyền, lỗi, log, đồng thời, config | §11, §12 |
| Đo chất lượng | §14 |
| Sơ đồ và tài liệu | §15 |
| Event Storming | Làm khi thêm tính năng lớn. Danh sách sự kiện ở §8 là điểm xuất phát |
| Functional core / imperative shell | C3, §5 |
| Lập trình an toàn | §12, chi tiết ở `security-design.md` |
| Danh mục mã lỗi (RFC 9457) | §11 |
| Feature flag, sinh code, chọn thư viện, code review | §12 |
| Branch by abstraction | §16. Đổi framework (Fastify sang Hono) chỉ chạm `http/` |
| Thư viện dùng chung giữa team, semver | Chưa cần: `packages/*` dùng `workspace:*`, không phát hành ra ngoài |

## Nguồn (kiểm ngày 29/11/2026)

- [TypeScript: `erasableSyntaxOnly`](https://www.typescriptlang.org/tsconfig/erasableSyntaxOnly.html) · [Node.js: chạy TypeScript (type stripping)](https://nodejs.org/download/release/v24.5.0/docs/api/typescript.html)
- [dependency-cruiser](https://github.com/sverweij/dependency-cruiser) · [Node issue: type stripping trong `node_modules` khi dùng pnpm workspace](https://github.com/nodejs/node/issues/57215)
- [Biome v2](https://biomejs.dev/blog/biome-v2/) · [Oxc: Oxlint](https://oxc.rs/docs/guide/usage/linter)
- [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457)
- Code: `finweave-backend/src/runtime/{errors,uow,agent-provider,app,ai-function-calling}.ts`, `src/engine/*`; `finweave-web/src/{domain,services}/*`; `docs/architecture/architecture-overview.md` §1–2

## Phụ lục B. Bản brainstorm gốc (giữ nguyên để đối chiếu)

<details>
<summary>Mở để xem bản gốc trước ngày 29/11/2026</summary>

#### **Tầng 0 — Đầu vào và ràng buộc**

* **Domain model từ phân tích:** các khái niệm nghiệp vụ, chưa có phương thức hay kiểu dữ liệu.  
* **Use case và glossary:** xác định lớp nào cần tồn tại và tên gọi của chúng.  
* **Kiểu kiến trúc đã chọn** (layered, hexagonal, clean): quyết định các lớp được phân tầng ra sao.  
* **Ngôn ngữ và mô hình lập trình** ảnh hưởng trực tiếp tới cách viết lớp:  
  * Java/C\#: OOP đầy đủ (class, interface, abstract).  
  * TypeScript: kết hợp class, type và function. Structural typing nên hai kiểu cùng hình dạng bị coi là một.  
  * Rust: không có kế thừa, chỉ có struct \+ trait \+ enum.  
  * Hướng hàm (functional): dữ liệu bất biến cộng các hàm thuần.

#### **Tầng 1 — Tổ chức gói (package)**

* **Chia gói theo tầng** (`controllers/`, `services/`) **hay theo tính năng** (`banking/`, `ledger/`, `ocr/`). Chia theo tính năng thường dễ bảo trì hơn. FinWeave đang chia `modules/` theo nghiệp vụ.  
* **Quy tắc phụ thuộc:** domain không được phụ thuộc infrastructure; phụ thuộc chỉ đi từ ngoài vào trong.  
* **Nguyên lý gói của Robert Martin:**  
  * Độ kết dính: REP, CCP, CRP (những gì thay đổi cùng nhau thì đặt chung một gói).  
  * Độ ghép nối: ADP (không có vòng phụ thuộc), SDP (phụ thuộc về phía gói ổn định hơn), SAP (gói càng ổn định càng nên trừu tượng).  
* **Public API của module:** mỗi module chỉ lộ ra một file `index`. Module khác không được import vào bên trong. Có thể kiểm tra tự động bằng dependency-cruiser hoặc eslint-plugin-boundaries.  
* **Sản phẩm:** package diagram.

#### **Tầng 2 — Phân loại lớp theo vai trò**

* **Ở mức phân tích (BCE / robustness analysis):** ba stereotype «boundary» (giao tiếp với bên ngoài), «control» (điều phối use case), «entity» (dữ liệu nghiệp vụ). Môn ISMD hay dùng cách phân loại này.  
* **Ở mức thiết kế, chia theo tầng:**

| Tầng | Loại lớp |
| ----- | ----- |
| **Giao tiếp** (interface / presentation) | Controller / route handler, DTO request và response, validator (schema Zod), mapper / presenter |
| **Ứng dụng** (application) | Application service / use case (interactor), command và query (CQRS), unit of work |
| **Miền** (domain) | Entity, value object, aggregate, domain service, domain event, policy / specification, factory, repository *interface* (port) |
| **Hạ tầng** (infrastructure) | Repository *implementation*, adapter cho dịch vụ bên ngoài (`GeminiClient`, `VnDirectFeed`, `ResendMailer`), ORM mapper, config, logger |

#### **Tầng 3 — Mô hình miền (DDD tactical)**

* **Entity:** có định danh và vòng đời riêng. Ví dụ: `Account`, `Transaction`, `Receipt`, `User`.  
* **Value object:** bất biến, hai đối tượng bằng nhau khi giá trị bằng nhau. Ví dụ: `Money`, `Currency`, `DateRange`, `Email`, `AccountNumber`, `Quantity`, `Percentage`.  
  * `Money` \= số tiền \+ loại tiền.  
  * Cộng hai khoản khác loại tiền thì báo lỗi.  
  * Quy tắc làm tròn nằm ngay trong lớp.  
* **Aggregate:** một cụm đối tượng phải luôn nhất quán với nhau.  
  * Ví dụ: `JournalEntry` là gốc (root) chứa các `JournalLine`. Bất biến "tổng nợ \= tổng có" được kiểm tra ngay tại gốc.  
  * Bên ngoài chỉ được truy cập qua gốc.  
  * Tham chiếu sang aggregate khác bằng ID, không giữ cả đối tượng.  
  * Aggregate nên giữ nhỏ.  
* **Domain service:** chứa logic không thuộc riêng entity nào. Ví dụ: `TransferService` (chuyển tiền chạm vào hai tài khoản), `FxConverter`.  
* **Domain event:** `TransactionPosted`, `ReceiptConfirmed`, `BudgetExceeded`.  
* **Policy / specification:** quy tắc tách riêng để dễ thay đổi. Ví dụ: `BudgetAlertPolicy`, `KycEligibilitySpec`.  
* **Factory:** tạo aggregate phức tạp sao cho đối tượng hợp lệ ngay từ lúc sinh ra.  
* **Rich hay anemic domain model:**  
  * Rich: logic nằm trong entity.  
  * Anemic: entity chỉ chứa dữ liệu, logic nằm ở service.  
  * Với tài chính nên dùng rich cho phần lõi (ledger), anemic chấp nhận được cho phần CRUD đơn giản.  
* **Làm cho trạng thái sai không thể biểu diễn:**  
  * Không có setter tự do.  
  * Bất biến được kiểm tra trong constructor và trong từng phương thức.  
  * Dùng discriminated union (TS) hoặc enum (Rust) để biểu diễn trạng thái.

#### **Tầng 4 — Thiết kế chi tiết từng lớp**

* **Gán trách nhiệm:**  
  * CRC card (Class – Responsibility – Collaborator).  
  * **GRASP** (Larman): Information Expert, Creator, Controller, Low Coupling, High Cohesion, Polymorphism, Pure Fabrication, Indirection, Protected Variations.  
* **Thuộc tính:**  
  * Tên, kiểu, visibility (`+` public, `-` private, `#` protected, `~` package).  
  * static, readonly, giá trị mặc định, multiplicity.  
  * Thuộc tính dẫn xuất được đánh dấu `/`. Ví dụ: `/balance` tính từ các dòng bút toán.  
* **Phương thức:** chữ ký, kiểu trả về, visibility, abstract, static.  
* **Hợp đồng của phương thức:** tiền điều kiện, hậu điều kiện, bất biến của lớp. Có thể viết bằng OCL, ngôn ngữ ràng buộc đi kèm UML.  
* **Khởi tạo:** constructor bảo đảm đối tượng hợp lệ; đối tượng bất biến khi có thể.  
* **Xử lý lỗi:**  
  * Ném exception hay trả về kiểu `Result<T, E>`.  
  * Có cây lỗi nghiệp vụ riêng: `InsufficientFundsError`, `UnbalancedEntryError`, `InvalidTransitionError`.  
* **NULL:** dùng Optional hoặc kiểu có thể null một cách tường minh, không trả `null` ngầm.  
* **Generics:** dùng cho kiểu dùng chung, ví dụ `Repository<T, Id>`, `Page<T>`.

#### **Tầng 5 — Quan hệ giữa các lớp (UML)**

| Quan hệ | Ký hiệu | Ví dụ |
| ----- | ----- | ----- |
| Association | đường thẳng, kèm multiplicity, tên vai trò, chiều điều hướng | `User 1 — * Account` |
| Aggregation | ◇ rỗng: bộ phận sống độc lập với tổng thể | `Portfolio ◇— Holding` |
| Composition | ◆ đặc: bộ phận chết theo tổng thể | `JournalEntry ◆— JournalLine` |
| Generalization | tam giác rỗng, nét liền | `Account ◁— CreditCard` |
| Realization | tam giác rỗng, nét đứt | `PgLedgerRepository ⇢ LedgerRepository` |
| Dependency | mũi tên nét đứt: chỉ dùng tạm | `ReportService ⇢ Clock` |
| Association class / qualified association | lớp gắn lên đường quan hệ / khóa tra cứu | `Holding` gắn giữa `Portfolio` và `Asset` |

* **Kế thừa hay composition:** ưu tiên composition. Chỉ dùng kế thừa khi thật sự là quan hệ "là một" và thỏa nguyên lý thay thế Liskov.  
* **Abstract class hay interface:** interface cho hợp đồng; abstract class khi có code chung cần dùng lại.  
* **Một chiều hay hai chiều:** quan hệ hai chiều làm tăng ghép nối, nên tránh nếu không thật cần.

#### **Tầng 6 — Interface, SOLID, đảo ngược phụ thuộc**

* **SOLID:** Single responsibility, Open/closed, Liskov, Interface segregation, Dependency inversion.  
* **Port (interface) do domain định nghĩa, infrastructure hiện thực:** `LedgerRepository`, `OcrProvider`, `MarketPriceFeed`, `Mailer`, `Clock`, `IdGenerator`.  
* **Dependency injection:**  
  * Tiêm qua constructor.  
  * Dùng container (NestJS, Spring, tsyringe, Awilix) hoặc tự lắp tay ở một *composition root*.  
  * FinWeave có hai profile nên có thể có hai composition root: `user` lắp module ngân hàng và OCR, `ops` lắp module KYC và audit.  
* **Dễ test:** tiêm `Clock` và `IdGenerator` để test được logic phụ thuộc thời gian mà không phụ thuộc giờ thật.

#### **Tầng 7 — Mẫu thiết kế (design patterns)**

Chỉ áp dụng pattern khi có lý do, thường là một chỗ dễ thay đổi cần được che chắn.

* **Nhóm khởi tạo (creational):**  
  * Factory / Abstract Factory: tạo `Account` theo loại.  
  * **Builder:** dựng `JournalEntry` nhiều dòng; test data builder.  
  * Singleton: chỉ cho config hoặc connection pool, và dùng dè dặt.  
* **Nhóm cấu trúc (structural):**  
  * **Adapter:** bọc Gemini, VNDirect, CoinGecko vào cùng một interface.  
  * **Facade:** public API của mỗi module.  
  * **Decorator:** gắn thêm cache, retry, logging quanh repository hoặc client mà không sửa lớp gốc.  
  * Proxy: lazy load, kiểm soát truy cập.  
  * **Composite:** cây danh mục chi tiêu cha–con; cây hệ thống tài khoản kế toán.  
* **Nhóm hành vi (behavioral):**  
  * **Strategy:** thuật toán phân loại chi tiêu (theo luật hay theo AI), cách tính giá vốn (FIFO hay bình quân), đổi nhà cung cấp OCR.  
  * **State:** vòng đời của `Receipt` và hồ sơ KYC.  
  * **Observer / pub-sub:** domain event kích hoạt cảnh báo vượt ngân sách.  
  * **Command:** mỗi lệnh nghiệp vụ là một đối tượng, có thể đưa vào queue hoặc hoàn tác.  
  * **Chain of Responsibility / pipeline:** chuỗi middleware (xác thực → rate limit → validate); OCR ba lượt của FinWeave.  
  * **Template Method:** quy trình import chung cho mọi nguồn, chỉ các bước riêng khác nhau theo nguồn.  
  * Specification, Visitor (duyệt cây tài khoản để lập báo cáo), Mediator, Memento.  
* **Mẫu doanh nghiệp (Fowler, PoEAA):**  
  * Repository, Unit of Work, Service Layer, DTO, Gateway, Identity Map, Lazy Load.  
  * **Data Mapper hay Active Record.**  
  * **Money pattern**, Special Case / Null Object.  
* **Anti-pattern cần tránh:**  
  * God class.  
  * **Primitive obsession** (dùng `number` cho tiền thay vì `Money`).  
  * Feature envy, vòng phụ thuộc, lạm dụng Singleton, kế thừa sâu.

#### **Tầng 8 — Ánh xạ sang ngôn ngữ cụ thể**

* **TypeScript:**  
  * Chọn class, `type`/`interface` hay module hàm cho từng loại lớp.  
  * **Branded type** cho ID để `AccountId` không lẫn với `UserId`.  
  * `readonly` cho đối tượng bất biến.  
  * Discriminated union cho trạng thái.  
  * Zod cho DTO kèm validation lúc chạy.  
* **Tiền trong JavaScript:** `number` là số thực 64-bit, nên **bắt buộc** dùng `bigint` theo đơn vị nhỏ nhất hoặc thư viện decimal (decimal.js, big.js) bên trong `Money`.  
* **Java / C\#:** record cho value object, sealed class cho trạng thái.  
* **Rust:** struct \+ trait thay cho kế thừa, enum cho trạng thái, ownership thay cho immutability thủ công.  
* **Serialize:** quy tắc chuyển object ↔ JSON (tiền và bigint thành chuỗi; ngày theo ISO 8601).  
* **ORM mapping:** ánh xạ kế thừa, lazy loading, kiểu Data Mapper (Drizzle, Kysely) hay Active Record.

#### **Tầng 9 — Mối quan tâm xuyên suốt ở mức lớp**

* **Validation ba lớp:** DTO kiểm tra định dạng, domain kiểm tra bất biến, DB kiểm tra ràng buộc.  
* **Giao dịch:** Unit of Work hoặc decorator bọc transaction quanh use case.  
* **Phân quyền đặt ở đâu:** controller, application service hay policy object trong domain.  
* **Lỗi:** ánh xạ lỗi nghiệp vụ sang HTTP status.  
* **Log, metrics, trace:** tiêm logger; truyền request ID qua `AsyncLocalStorage`.  
* **Đồng thời:** trường `version` trong entity cho optimistic locking.  
* **Khác:** cache, config, i18n, thời gian (`Clock`), sinh ID.

#### **Tầng 10 — Đo chất lượng thiết kế**

* **Bộ chỉ số CK:**  
  * WMC: độ phức tạp của lớp.  
  * DIT: độ sâu kế thừa.  
  * NOC: số lớp con.  
  * CBO: mức ghép nối.  
  * RFC: số phương thức có thể được gọi khi lớp nhận một thông điệp.  
  * LCOM: thiếu độ kết dính.  
* **Chỉ số cho gói:** afferent coupling (Ca), efferent coupling (Ce), instability I \= Ce / (Ca \+ Ce).  
* **Nguyên tắc:** Law of Demeter, Tell-don't-ask, DRY, KISS, YAGNI.  
* **Công cụ:** madge hoặc dependency-cruiser (tìm vòng phụ thuộc), SonarQube, eslint.

#### **Tầng 11 — Mô hình hóa và tài liệu**

* **Class diagram mức phân tích:** chỉ có khái niệm và quan hệ.  
* **Class diagram mức thiết kế:** đầy đủ kiểu, visibility, phương thức, interface.  
* **Object diagram:** ảnh chụp một tình huống cụ thể, ví dụ một bút toán với 2 dòng. Dùng để kiểm tra multiplicity có đúng không.  
* **Package diagram, component diagram:** cầu nối giữa hạng mục 1 và hạng mục 3\.  
* **Công cụ:** PlantUML, Mermaid, StarUML, Visual Paradigm, Enterprise Architect, draw.io.  
* **Truy vết (traceability):** use case → lớp → test.

**Sản phẩm đầu ra của hạng mục 3:**

* CRC card.  
* Domain model.  
* Robustness diagram (BCE).  
* Design class diagram cho từng module.  
* Package diagram.  
* Object diagram.  
* Đặc tả interface (các port).  
* Danh sách pattern đã áp dụng kèm lý do.  
* Ràng buộc OCL.  
* Bảng ánh xạ lớp ↔ bảng DB ↔ DTO.

---

### **Liên kết với các hạng mục khác**

| Hạng mục | Đưa gì vào thiết kế lớp | Thiết kế lớp ràng buộc ngược lại |
| ----- | ----- | ----- |
| **Phân tích yêu cầu** | Glossary → tên lớp; use case → lớp control; quy tắc nghiệp vụ → bất biến và policy | Phát hiện khái niệm còn mơ hồ hoặc bị thiếu |
| **1\. Kiến trúc** | Kiểu kiến trúc → cách phân tầng lớp; ranh giới module → package; ngôn ngữ → cách hiện thực | Vòng phụ thuộc giữa lớp làm lộ ranh giới module bị đặt sai |
| **2\. Dữ liệu** | Bảng và ràng buộc đã có | Lớp không trùng bảng: value object thành nhiều cột; composition ↔ thực thể yếu và FK `CASCADE`; aggregation ↔ FK nullable; kế thừa ↔ 1 trong 3 cách ánh xạ; aggregate ↔ ranh giới transaction |
| **4\. Hành vi** | **Mỗi thông điệp trong sequence diagram phải là một phương thức trong class diagram**; state machine → State pattern hoặc enum \+ bảng chuyển trạng thái | Lớp nào có trách nhiệm gì quyết định ai gọi ai trong sequence |
| **5\. UI** | Màn hình cần dữ liệu gì → view model / presenter | Bất biến của domain quyết định UI được phép cho người dùng làm gì |
| **6\. API** | Hợp đồng OpenAPI → lớp DTO | DTO tách khỏi entity; mapper; lỗi domain → mã lỗi API |
| **7\. Bảo mật** | RBAC, các quy tắc truy cập | Policy object; nơi đặt bước kiểm tra quyền; không để lộ secret qua `toString` hay log |
| **8\. Triển khai** | Profile `user` / `ops` | Composition root riêng cho mỗi profile; config được tiêm vào |
| **9\. Phi chức năng** | Yêu cầu hiệu năng và chịu lỗi | Decorator cho cache, retry, circuit breaker; tránh tải lười gây N+1 query |
| **10\. Kiểm thử** | Acceptance criteria | Interface giúp mock dễ; tiêm `Clock` / `IdGenerator`; test data builder; unit test cho từng bất biến |

Giảng viên môn này thường kiểm tra tính **nhất quán chéo**:

* Class diagram ↔ sequence diagram: phương thức nào được gọi trong sequence thì phải có trong lớp.  
* Class diagram ↔ ERD: thuộc tính và quan hệ phải khớp.  
* Dùng đúng ký hiệu ◇ và ◆, multiplicity, visibility.

#### **Ví dụ xuyên suốt: tính năng quét hóa đơn OCR ở mức lớp**

```
interface/      ReceiptController
                ConfirmReceiptRequest «DTO, Zod»   ReceiptMapper
application/    UploadReceiptUseCase   ProcessReceiptJob   ConfirmReceiptUseCase
domain/         Receipt «aggregate root»  ── status: ReceiptStatus
                    + markParsed(r: OcrResult)  + confirm(by: UserId)  + reject(reason)
                OcrResult «VO»   Money «VO»   ReceiptStatus «enum / State»
                JournalEntry «aggregate root» ◆── 2..* JournalLine
                    + static forExpense(...)  → ném UnbalancedEntryError nếu lệch
                ReceiptConfirmed «domain event»
                OcrProvider «port»  ReceiptRepository «port»  CategorySuggester «port»
infrastructure/ GeminiOcrAdapter ⇢ OcrProvider        PgReceiptRepository ⇢ ReceiptRepository
                RuleBasedSuggester / AiSuggester ⇢ CategorySuggester   R2ImageStore
```

Các pattern xuất hiện trong ví dụ này:

* **Adapter \+ Strategy:** đổi nhà cung cấp OCR hoặc cách gợi ý danh mục mà không đụng tới domain.  
* **Chain of Responsibility:** OCR ba lượt (tiền xử lý → trích xuất → kiểm tra).  
* **State:** `Receipt` chỉ cho phép đi `parsed → confirmed`; gọi `confirm()` khi đang `processing` sẽ bị chặn.  
* **Factory:** `JournalEntry.forExpense()` bảo đảm bút toán sinh ra luôn cân.  
* **Unit of Work:** `ConfirmReceiptUseCase` ghi `Receipt` và `JournalEntry` trong cùng một transaction.  
* **Observer:** `ReceiptConfirmed` kích hoạt kiểm tra ngân sách.

#### **Thứ tự làm trong thực tế**

1. Domain model (mức phân tích) từ glossary và use case.  
2. Robustness diagram (BCE) cho từng use case.  
3. Vẽ sequence diagram → tìm ra các phương thức → gán trách nhiệm theo GRASP.  
4. Design class diagram và các interface (port) theo kiến trúc đã chọn.  
5. Áp dụng pattern ở những chỗ hay thay đổi.  
6. Ánh xạ sang bảng DB (hạng mục 2\) và DTO (hạng mục 6).  
7. Kiểm tra vòng phụ thuộc và các chỉ số chất lượng, rồi viết unit test cho bất biến.

### **Hạng mục 3 — Lớp / đối tượng**

| Chủ đề | Cần quyết định / tìm hiểu | Mức |
| ----- | ----- | ----- |
| Khám phá domain | Workshop cùng người nghiệp vụ để tìm ra các sự kiện và khái niệm (Event Storming) | Cơ bản |
| Tách logic thuần khỏi I/O | Lõi chỉ chứa hàm thuần, phần I/O nằm ở lớp vỏ (functional core, imperative shell) | Cơ bản |
| Mô hình đồng thời trong code | Tránh chặn event loop của Node; worker thread cho việc nặng CPU; hủy tác vụ (AbortController, structured concurrency) | Cơ bản |
| Cấu hình có kiểu | Validate cấu hình lúc khởi động, sai thì dừng ngay (fail fast) | Cơ bản |
| Độ nghiêm của type checker | TS `strict`, `noUncheckedIndexedAccess`, các luật linter | Cơ bản |
| Lập trình an toàn | OWASP ASVS; chống SSRF khi fetch URL; deserialize an toàn; ReDoS; output encoding | Cơ bản |
| Tiêu chí chọn thư viện | Còn được bảo trì không, license, kích thước; bọc thư viện bên thứ ba sau interface | Cơ bản |
| Code review | Checklist, quy ước, CODEOWNERS | Cơ bản |
| Ranh giới giữa các context (DDD chiến lược) | Context mapping: anti-corruption layer, shared kernel, customer–supplier, open host service | Production |
| Quản lý tài nguyên | Stream và backpressure khi upload file; rò rỉ kết nối và bộ nhớ | Production |
| Danh mục mã lỗi | Problem Details (RFC 9457\) | Production |
| Quy ước log | Các trường bắt buộc, che dữ liệu nhạy cảm (redaction) | Production |
| Feature flag trong code | Đánh giá flag ở đâu, tránh flag lồng nhau | Production |
| Sinh code tự động | Từ OpenAPI, Protobuf hoặc schema DB | Production |
| Hiệu năng ở mức code | Profiling, ngân sách hiệu năng | Production |
| Thay thế một thành phần | Đặt thành phần cũ sau một interface rồi thay dần (branch by abstraction) | Quy mô |
| Thư viện dùng chung giữa team | Semver, changelog | Quy mô |

### 

</details>
