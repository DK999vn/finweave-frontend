# FinWeave — Đánh giá thiết kế từ code thực tế theo 10 hạng mục

> **Phạm vi:** tài liệu được tổng hợp từ **code thực tế** trong repo `finweave/` (commit `e5be912`, 26/11/2026), **không dựa vào thư mục `docs/`**. Các con số đều đếm trực tiếp từ code và SQL. Những chỗ README nói khác code được ghi lại ở mục 0.3.
>
> **Đã đọc:**
> - Backend `finweave-backend/src`: khoảng 19.050 dòng.
> - Toàn bộ migration SQL.
> - Lớp `services` / `domain` / `contracts` của frontend.
> - `infra/cloudflare`, `docker-compose.yml`, các Dockerfile, `.github/workflows`.
> - Danh sách test.
>
> **Chưa đọc từng dòng:** các component React và phần `sites/finweave-demo`.

## Cách đọc phần đề xuất

| Nhãn | Ý nghĩa |
|---|---|
| **GIỮ** | Đang làm đúng. Giữ nguyên và ghi lại lý do để người sau không vô tình phá. |
| **CẢI THIỆN** | Hướng đi đúng nhưng cần làm kỹ hơn. |
| **SỬA** | Nên đổi cách làm vì có rủi ro thật hoặc trái với mục tiêu của chính dự án. |
| **BỔ SUNG** | Hiện chưa có trong code. |

| Ưu tiên | Ý nghĩa |
|---|---|
| **P0** | Nên làm trước khi demo hoặc chạy với dữ liệu thật. |
| **P1** | Nên làm trước khi mở cho người dùng thật. |
| **P2** | Làm khi mở rộng, hoặc khi có thời gian. |

---

## 0. Tóm tắt

### 0.1 FinWeave thực chất là gì (theo code)

FinWeave là một **modular monolith** (một khối ứng dụng duy nhất, chia module bên trong):
- Viết bằng **TypeScript chạy trực tiếp trên Node 24**, không có bước build.
- Backend dùng **Fastify 5** và **PostgreSQL 16**.
- Chạy thành **7 profile process** từ cùng một codebase.

Ba lớp phía trước backend:
- Frontend **React 19 + Vite 8**, đặt trên **Cloudflare Pages**.
- Một **Cloudflare Worker** làm gateway và reverse-proxy về backend.
- App **Android** dùng Capacitor, kèm plugin Kotlin đọc thông báo ngân hàng.

Phần lõi tài chính được bảo vệ rất chặt:
- Sổ cái kép, không sửa được.
- Bảo vệ ở cả tầng ứng dụng và tầng DB: trigger, RLS, role DB riêng cho từng process.
- Có idempotency.
- Hợp đồng API được ghim bằng hash.

Phần **AI và commerce** (khoảng 10.000 dòng):
- Phát triển nhanh sau này, xoay quanh Gemini.
- **Không theo cùng kỷ luật** với phần lõi: route nằm ngoài hợp đồng, có nhánh dự phòng lưu trong bộ nhớ, một phần logic và trạng thái bị nhân đôi ở phía trình duyệt.

### 0.2 Số liệu chính

| Chỉ số | Giá trị | Nguồn |
|---|---|---|
| Dòng code backend (`src`) | ~19.050 | `wc -l` |
| File lớn nhất | `ai-function-calling.ts` 4.110 dòng; `app.ts` 1.482 dòng | `src/runtime` |
| Dependency runtime của backend | 7, phiên bản ghim cứng | `package.json` |
| Process profile | 7: `user`, `ops`, `ingestion`, `market`, `forecast`, `agent`, `retention` | `config.ts` |
| Schema runtime | 11: `fw_auth`, `fw_finance`, `fw_business`, `fw_async`, `fw_assistant`, `fw_ai`, `fw_commerce`, `fw_control`, `fw_dispatch`, `fw_ops`, `fw_ops_private` | SQL |
| Lệnh `CREATE TABLE` | ~138, tính cả nhánh `db005` / `fw` | SQL |
| Migration | `runtime/001–018`, `db005/005–014`, `migrations/004_ledger_seals.sql` | `database/` |
| Role PostgreSQL | 22 | SQL |
| RLS | ≥ 46 câu `ENABLE ROW LEVEL SECURITY`, cộng vòng lặp động trong `017` | SQL |
| Trigger / Index / Partition | 46 / 31 / 2 | SQL |
| Test backend | 39 file, khoảng 150 test case (`node:test`) và 2 oracle Python | `tests/` |
| Test frontend | 68 file, khoảng 290 test case (Vitest + Playwright), 14 cấu hình Playwright | `finweave-web/` |
| Commit | 77 | `git log` |

### 0.3 Những chỗ README nói khác code

| README | Code thực tế | Hệ quả |
|---|---|---|
| Ledger có "SHA-256 Invariant Seals" | "Seal" là trạng thái `building → sealed` kèm trigger chặn UPDATE/DELETE (`004_ledger_seals.sql`, `005_financial_engine.sql`). **Không có chuỗi hash** | Chặn được lỗi từ ứng dụng, nhưng **không phát hiện được** việc người có quyền owner của DB sửa dữ liệu |
| 90 bảng, 10 schema | ~138 bảng, 11 schema runtime, cộng `fw`/`fw_infra` của nhánh db005 | Tài liệu dữ liệu lệch với thực tế |
| Gemini 1.5 Pro | `gemini-2.5-flash`, `gemini-3.1-flash-lite-preview`, `gemini-embedding-001`; frontend còn liệt kê `gemini-3-flash-preview`, `gemini-3.8-flash` | Tên model nằm rải rác ở nhiều file |
| Thư mục `modules/` (Banking, Cash…) | `src/runtime/` phẳng với hơn 60 file, cộng `src/engine/` | Ranh giới module chỉ tồn tại trong đầu người viết |
| Hai process (user / ops) | 7 profile. Ở production, `user` còn tự chạy agent, forecast và ingestion bên trong | Tải AI dùng chung event loop và pool kết nối với API |
| "3-pass OCR" | Đọc nhiều lần rồi chấm điểm để chọn: **Windows OCR (PowerShell)** → Tesseract → Gemini Vision | Backend phụ thuộc Windows cho đường OCR chính |
| Giá vàng / crypto từ CoinGecko | Service `user` lấy giá từ **PNJ, BTMC, VNDIRECT**. CoinGecko chỉ dùng ở edge worker. **Khi upstream lỗi, edge trả giá tổng hợp sinh từ hàm sin** (có gắn nhãn `Synthetic fallback`) | UI có thể hiển thị giá giả nếu không đọc nhãn |
| Admin Portal ở `http://127.0.0.1:4183` | Có thêm `infra/cloudflare/admin-pages.ts` cho `finweave-admin.pages.dev`, proxy `/v2/admin/*`, `/health`, `/metrics` về backend ops | Cổng admin **có thể công khai trên Internet** |

### 0.4 Mười việc nên làm trước

| # | Việc | Hạng mục | Loại | Ưu tiên | Lý do ngắn |
|---|---|---|---|---|---|
| 1 | Bỏ tính năng tự nhập Gemini key (lưu ở `localStorage`) và gọi Gemini thẳng từ trình duyệt trong bản production | 5, 7 | SỬA | P0 | Key lộ trước mọi lỗ XSS; dữ liệu tài chính đi ra ngoài mà không qua guardrail, audit hay consent phía server |
| 2 | Đưa khoảng 40 route REST ngoài hợp đồng (`/v2/ai/*`, `/v2/commerce/*`, `/v2/privacy/*`, `/v2/webauthn/*`…) vào OpenAPI, có idempotency và validate schema | 6, 4 | SỬA | P0 | Đây là các thao tác rủi ro nhất (AI ghi giao dịch, thanh toán, xóa dữ liệu) nhưng lại ít kiểm soát nhất; retry có thể **ghi trùng** |
| 3 | Bỏ nhánh dự phòng lưu trong bộ nhớ (`MEM_CONSENTS`, `MEM_PERMISSIONS`, `MEMORY_WALLETS`, `MEMORY_INTENTS`…) ở chế độ production | 2, 4 | SỬA | P0 | Trạng thái mất khi restart, lệch giữa các instance, lỗi DB bị che đi |
| 4 | Đặt cổng admin sau Cloudflare Access (Zero Trust); bật CSP thật (đang chỉ Report-Only) | 7 | SỬA | P0 | Giảm bề mặt tấn công vào mặt phẳng quản trị; CSP mới thật sự chặn được XSS |
| 5 | Chuyển backend khỏi máy cá nhân và quick tunnel sang named tunnel hoặc host thật (Dockerfile đã có sẵn) | 8 | SỬA | P0 | URL của quick tunnel đổi mỗi lần chạy; máy cá nhân tắt là hệ thống sập |
| 6 | Tách các worker (agent, forecast, ingestion, market, retention) ra process riêng | 1, 9 | SỬA | P1 | Vòng lặp AI chạy mỗi 250 ms đang dùng chung event loop và pool 20 kết nối với API |
| 7 | Gom telemetry thành lô hoặc gửi qua collector (Alloy đã có cấu hình), thay vì `fetch` lên Grafana sau **mỗi response** | 9 | SỬA | P1 | Mỗi request sinh thêm một request ra ngoài; tốn tài nguyên và dễ bị throttle |
| 8 | Lưu passkey vào bảng riêng `fw_auth.passkeys`; dùng thư viện WebAuthn đã được kiểm chứng | 7, 2 | CẢI THIỆN | P1 | Hiện passkey nằm trong `fw_auth.replays` và có nhánh dự phòng ghi ra file JSON trên đĩa; phần parse CBOR / attestation tự viết |
| 9 | Chia nhỏ `app.ts` và `ai-function-calling.ts` theo module, mỗi module có một bảng đăng ký handler | 3 | SỬA | P1 | Hai file gánh hơn 5.500 dòng, rất khó review và test |
| 10 | Hợp nhất hai dòng migration; sửa README cho khớp code | 2 | SỬA | P1 | Hiện không rõ dòng nào là nguồn sự thật; tài liệu đang mô tả sai |

---

## Sơ đồ hệ thống (dựng lại từ code)

```mermaid
flowchart LR
  subgraph Client
    W[Web React 19 / Vite]
    A[Android Capacitor + Kotlin collector]
    AD[Admin SPA]
  end
  subgraph Cloudflare
    P[Pages + Function /v2/*]
    G[worker-gateway.ts<br/>headers, CORS, D1 cache giá, proxy]
    AP[admin-pages.ts<br/>proxy /v2/admin/*, /health, /metrics]
    D1[(D1: edge_kv)]
  end
  subgraph Backend [Node 24 + Fastify 5]
    U[profile user :4310<br/>+ inline agent/forecast/ingestion]
    O[profile ops :4311<br/>2 pool: auth + business]
    WK[ingestion / market / forecast / agent / retention]
  end
  PG[(PostgreSQL 16<br/>11 schema, RLS, 22 role)]
  EXT[Gemini · PNJ · BTMC · VNDIRECT · Resend/Gmail · SePay/Casso · Grafana]
  W --> P --> G --> U
  A --> U
  AD --> AP --> O
  G --> D1
  U --> PG
  O --> PG
  WK --> PG
  U --> EXT
  W -. BYOK key .-> EXT
```

---

## 1. Kiến trúc

### 1.1 Hiện trạng

**Kiểu kiến trúc:**
- Modular monolith; một codebase chạy thành 7 profile (`src/runtime/config.ts`).
- Chỉ `user` và `ops` mở HTTP. Nếu worker cố dựng HTTP thì `buildApp` ném lỗi `WORKER_HAS_NO_PUBLIC_HTTP`.
- Ở production, profile `market` bị tắt; bộ thu giá chạy bên trong `user` và refresh mỗi 30 giây.

**Worker chạy chung trong process `user` khi ở production** (`main.ts`):
- `AgentWorker`: vòng lặp `setInterval` mỗi **250 ms**.
- `ForecastWorker` và `AsyncPipeline('ingestion')`: mỗi **2,5 giây**.
- `expireAuthArtifacts`: mỗi 60 giây.

**Cấu hình chạy khi khởi động:**
- Chỉ chấp nhận biến môi trường `FW_*` nằm trong danh sách cho phép.
- Secret đọc từ một file JSON, file đó phải thỏa:
  - Dung lượng ≤ 16 KB, không phải symlink.
  - Chỉ chứa các trường được phép.
  - Các khóa đều 256-bit và **không được trùng nhau**.
- Chế độ `synthetic-local` bắt buộc mọi địa chỉ là loopback.

**Hàng rào khởi động** (`readiness.ts`):
- Role DB phải đúng là `fw_runtime_<profile>`.
- Role không được là superuser, không có `BYPASSRLS`, không kiêm role khác.
- Recovery epoch phải khớp; các bảng bắt buộc phải tồn tại; phải có quyền `EXECUTE` trên các hàm cổng.

**Edge:**
- `worker-gateway.ts`:
  - Thêm security header (HSTS, `X-Frame-Options: DENY`, `nosniff`).
  - CORS chỉ cho một origin.
  - Cache giá 30 giây trong D1.
  - Proxy `/v2/*` về `UPSTREAM_BACKEND_URL`.
  - Truyền IP thật qua `X-FW-Client-IP`, xác thực bằng `X-FW-Edge-Auth` (secret dùng chung).
- `admin-pages.ts`: tương tự, cho cổng admin.

**Native:**
- Capacitor 8.
- Plugin Kotlin `FinWeaveCollectorPlugin`, `CollectorListener` (đọc thông báo), `CollectorWorker`, lưu bằng Room (`CollectorDatabase`).
- Broker `FinWeaveOwner` ký từng request bằng ECDSA P-256.

**Tech stack:**

| Lớp | Công nghệ |
|---|---|
| Runtime | Node ≥ 24.19 (<25), pnpm 11.25, TypeScript 5.9 (chạy trực tiếp `.ts`) |
| Backend | Fastify 5.12, `pg` 8, Ajv 8 + ajv-formats, `@node-rs/argon2`, `canonicalize` (JCS), nodemailer |
| DB | PostgreSQL 16; embedded-postgres khi chạy local trên Windows; pgvector là tùy chọn |
| Frontend | React 19.3, React Router 8, TanStack Query 5, React Hook Form + Zod 4, ECharts 6, Radix Dialog, GSAP, `decimal.js`, lucide-react, MSW 3 |
| Mobile | Capacitor 8 (Android), Kotlin |
| Edge | Cloudflare Pages, Workers, D1 |
| AI | Gemini REST (chat, function calling, vision OCR, embedding, `google_search`); Ollama (có kiểm tra digest manifest); Tesseract; Windows OCR |
| Dữ liệu thị trường | PNJ, BTMC (parse HTML), VNDIRECT fInfo; CoinGecko ở edge |
| Hạ tầng phụ | Resend / Gmail, Grafana Cloud (Loki / OTLP), SePay / Casso webhook, VietQR |

### 1.2 Đề xuất

| Loại | Đề xuất | Lý do | Ưu tiên |
|---|---|---|---|
| **GIỮ** | Modular monolith với process tách theo profile | Team nhỏ, cần ACID trên một DB. Tách đặc quyền theo process (mỗi profile một role DB) mang lại phần lớn lợi ích của microservices mà không phải chịu chi phí vận hành phân tán | — |
| **GIỮ** | Hàng rào khởi động (`readiness`, allowlist env, kiểm tra secret file) | Cấu hình sai thì process từ chối chạy. Đây là thực hành của hệ thống tài chính thật | — |
| **SỬA** | Không chạy agent / forecast / ingestion bên trong `user` ở production; chạy các profile worker đã có sẵn như process hoặc container riêng | Vòng 250 ms của agent cùng các lời gọi Gemini dùng chung event loop và pool 20 kết nối với API; một lỗi ở worker làm chậm hoặc sập API; không scale riêng được | P1 |
| **SỬA** | Đưa ranh giới module ra cấu trúc thư mục: `src/modules/<identity|ledger|business|async|assistant|ai|commerce|governance|ops>/`, mỗi module có `index.ts` công khai; kiểm tra bằng dependency-cruiser | Hiện hơn 60 file nằm phẳng trong `runtime/`, ai cũng import được ai; ranh giới chỉ là quy ước | P1 |
| **SỬA** | Logic nghiệp vụ bị nhân đôi ở frontend (`src/domain/agent-wallet.ts`, `ai-rag.ts`, `shopping-decision.ts`, `plan-aim-engine.ts`, `data-governance.ts`… khoảng 6.000 dòng) → chỉ giữ cho chế độ mock; bản thật thì gọi backend | Hai nguồn sự thật dễ lệch nhau; trạng thái phía client (ví, hạn mức) có thể bị sửa để **lách giới hạn của server** | P1 |
| **CẢI THIỆN** | Đưa OCR thành adapter chạy được trên Linux (Tesseract / Gemini là đường chính); giữ Windows OCR làm tùy chọn | Image Docker `node:24-alpine` không có PowerShell. Đường OCR chính hiện chỉ chạy trên máy Windows | P1 |
| **CẢI THIỆN** | Viết ADR về phụ thuộc nhà cung cấp (Cloudflare, Gemini, Neon) và phương án thoát | Toàn hệ thống dựa vào gói miễn phí của ba bên; port và adapter đã có sẵn nên việc thoát khả thi | P2 |
| **BỔ SUNG** | Gom tên model AI về một chỗ cấu hình (đã có `FW_MODEL_MANIFEST`) | Tên model đang nằm rải rác ở nhiều file, cả ở frontend | P2 |

---

## 2. Dữ liệu

### 2.1 Hiện trạng

**Sổ cái kép** (`005_financial_engine.sql`):
- `fw_finance.entry_groups` (bút toán) → `posting_lines` (dòng bút toán), liên kết với `ledger_accounts`.
- Trigger:
  - `balanced()`: bút toán phải cân.
  - `guard_group` / `guard_line`: chặn sửa.
  - `immutable()`: lỗi `IMMUTABLE_FINANCIAL_HISTORY`.
- Bút toán đảo: cột `reversal_of`, có UNIQUE để mỗi bút toán chỉ bị đảo một lần.

**Tiền:**
- Kiểu `numeric` không giới hạn, kèm CHECK: khác 0, là số nguyên, `abs ≤ 10^18`.
- Comment trong code giải thích: tránh việc Postgres tự làm tròn khi dùng `numeric(18,0)`.
- `currency` có CHECK `='VND'`.

**Số lượng tài sản:**
- `numeric` có scale 8, giá trị ≥ 0.
- Quy đổi `chi` / `luong` trong `engine/posting.ts`.

**Mô hình lưu:**
- Phần lớn bảng nghiệp vụ dùng `payload jsonb` + `version`.
- Khóa chính kép `(workspace_id, id)`, ID dạng `text`.

**Hạ tầng dữ liệu:**
- `fw_dispatch.jobs`: hàng đợi có lease, deadline, giới hạn số lần thử; có 6 chỗ dùng `SKIP LOCKED`.
- `fw_auth.replays`: response được **mã hóa AES-GCM** để phục vụ idempotency.
- `fw_control.state`: trạng thái khóa / bảo trì / epoch.
- `fw_control.erasures`: theo dõi việc xóa dữ liệu.
- `purge_runtime_payloads()`: dọn dữ liệu theo TTL.

**AI** (`017_momo_ai_core.sql`):
- `fw_ai.memory_chunks` / `knowledge_chunks` lưu embedding song song ở hai nơi: `embedding_json jsonb` và cột `vector(768)` (chỉ khi có pgvector).
- Tìm bằng `<=>` nếu có pgvector; nếu không thì tính cosine bằng JavaScript.

**Commerce** (`fw_commerce.*`):
- Ví agent, payment intent, quy tắc tự động hóa, nợ / quỹ chung, wishlist, alias cửa hàng.

**Migration:**
- Tool tự viết `src/database/migrate.ts`, có manifest SHA-256 và file toolchain.
- **Có hai dòng song song:**
  - `database/runtime/001–018`: schema `fw_*`, là dòng runtime đang dùng.
  - `database/db005` + `migrations/004_ledger_seals.sql`: thao tác trên schema `fw` / `fw_infra`.

**Nhánh dự phòng trong bộ nhớ:**
- `data-governance.ts` (`MEM_CONSENTS`, `MEM_PERMISSIONS`, `MEM_AUDIT`) và `agent-wallet.ts` (`MEMORY_WALLETS`, `MEMORY_INTENTS`, `MEMORY_BILL_TO_TOKEN`) đọc DB qua `safeSubquery`.
- **Hàm này nuốt mọi lỗi và trả về giá trị mặc định.**

**Passkey:** lưu thành blob mã hóa trong `fw_auth.replays` (`operation='webauthn_passkeys'`), có nhánh dự phòng ghi ra file `passkeys-<profile>-<subject>.json` trên đĩa.

### 2.2 Đề xuất

| Loại | Đề xuất | Lý do | Ưu tiên |
|---|---|---|---|
| **GIỮ** | Sổ cái kép không sửa được, cân bằng ở **cả** engine (`bigint`, `assertBalanced`) **và** trigger DB | Hai lớp phòng thủ độc lập; đúng nguyên tắc kế toán; sửa sai bằng bút toán đảo | — |
| **GIỮ** | `numeric` không typmod + CHECK để chặn làm tròn ngầm | Đây là lỗi tinh vi mà nhiều hệ thống mắc phải | — |
| **GIỮ** | Khóa chính `(workspace_id, id)` kết hợp RLS | Cô lập theo tenant ngay ở mức khóa; FK không thể trỏ sang workspace khác | — |
| **GIỮ** | Lưu response idempotency đã mã hóa; hàng đợi job trong Postgres | Đơn giản, có tính giao dịch, không cần thêm hạ tầng | — |
| **SỬA** | Production phải **chỉ dùng DB**: bỏ các Map dự phòng trong bộ nhớ (chỉ cho phép khi `synthetic-local`); `safeSubquery` phải ghi log và báo lỗi thay vì im lặng | Restart là mất consent, quyền AI, ví, intent; hai instance thấy hai trạng thái khác nhau; lỗi schema hay quyền bị che đi | P0 |
| **SỬA** | Khi chưa có bản ghi consent, mặc định là **chưa đồng ý** cho các mục đích nhạy cảm (OCR, RAG, webhook). Hiện `hasConsentPurpose` trả `true` khi không có dòng nào | Rà lại với yêu cầu về sự đồng ý của Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 (hiệu lực 01/01/2026). Lưu ý: khi lỗi truy vấn thì hàm đã fail-closed, điều đó cần giữ | P0 |
| **SỬA** | Hợp nhất hai dòng migration: chọn `runtime/` làm nguồn sự thật, lưu trữ riêng `db005` / `migrations` kèm ghi chú | Người mới không biết nên chạy dòng nào; `004_ledger_seals.sql` thao tác trên schema `fw`, không phải `fw_finance` | P1 |
| **SỬA** | Nếu muốn có "seal" đúng nghĩa: thêm chuỗi hash có khóa (HMAC, khóa nằm ngoài DB), hoặc định kỳ neo hash ra ngoài (ví dụ ghi vào D1 hoặc một bucket không sửa được). Nếu không làm thì sửa README | Trigger không chống được người có quyền owner hoặc superuser; hash thuần lưu cùng DB thì bị tính lại được | P1 |
| **CẢI THIỆN** | Tạo bảng `fw_auth.passkeys` (`credential_id` UNIQUE, `public_key`, `sign_count`, `transports`, `created_at`, `last_used_at`, `revoked_at`); bỏ nhánh ghi file | Đúng mục đích sử dụng; backup cùng DB; chạy được nhiều instance; kiểm tra `signCount` để phát hiện khóa bị nhân bản | P1 |
| **CẢI THIỆN** | Tách các trường hay lọc trong `payload jsonb` (ngày, loại, số tiền, danh mục của `events`) thành cột thật hoặc generated column, kèm index | Text-to-SQL và báo cáo đang ép kiểu `(payload->>'date')::date`, `::bigint` trên mọi dòng: chậm, không có ràng buộc kiểu, lỗi chỉ lộ lúc chạy | P2 |
| **CẢI THIỆN** | Rà index theo mẫu truy cập (`EXPLAIN ANALYZE`): hiện có 31 index cho khoảng 138 bảng. Ưu tiên `events (workspace_id, date)` và điều kiện `EXISTS … workspaces … NOT blocked` trong policy RLS | RLS thêm điều kiện vào mọi truy vấn; thiếu index thì chậm dần theo lượng dữ liệu | P2 |
| **CẢI THIỆN** | Chọn **một** cách lưu embedding: pgvector + index HNSW (Neon có hỗ trợ), bỏ `embedding_json` | Hai cách lưu song song thì tốn gấp đôi dung lượng và rẽ hai nhánh code | P2 |
| **CẢI THIỆN** | Chuẩn hóa ID: tiền tố + UUIDv7/ULID, kèm CHECK định dạng | ID `text` tự do thì dễ lẫn loại; UUIDv7 có thứ tự nên index tốt hơn | P2 |
| **BỔ SUNG** | Quyết định về đa tiền tệ: nếu cần (crypto, USD) thì thêm cột `currency` và cân theo từng loại tiền; nếu không cần thì ghi rõ là non-goal | Frontend và edge đã hiển thị giá vàng/crypto, nhưng sổ cái chỉ nhận VND | P2 |
| **BỔ SUNG** | Retention / partition cho các bảng tăng nhanh: `fw_ai.ai_audit_trail`, `fw_async.attempts`, audit | Hiện chỉ có 2 câu `PARTITION BY`; với gói 0,5 GB của Neon sẽ nhanh đầy | P2 |

---

## 3. Lớp và đối tượng

### 3.1 Hiện trạng

**Phong cách:** hàm và module là chính; lớp chỉ dùng ở vài chỗ:
- `Identity`.
- `Tx` (lớp bọc transaction).
- Worker: `Worker`, `AsyncPipeline`, `ForecastWorker`, `AgentWorker`.
- Lỗi: `ApiError`, `EngineInputError`.

**Lõi thuần:** `src/engine/` gồm `posting.ts`, `exact.ts` (decimal / money dùng `bigint`), `forecast.ts`, `business.ts`, `draft-edit.ts`. Không có I/O.

**Port để thay thế khi test:** `buildApp(config, pool, mail, telemetry, { recognizeScreenshot, converse })`.

**Điều phối:**
- `app.ts` duyệt danh sách `operationId`, rồi dùng chuỗi `if / else if` để gọi `financeOperation`, `businessOperation`…
- Thêm khoảng 40 route REST viết trực tiếp trong cùng file.

**File lớn:**

| File | Số dòng |
|---|---|
| `ai-function-calling.ts` | 4.110 |
| `app.ts` | 1.482 |
| `ai-planning-engine.ts` | 1.154 |
| `ai-rag.ts` | 1.093 |
| `agent-wallet.ts` | 1.054 |
| `shopping-decision.ts` | 1.042 |
| `ai-text-to-sql.ts` | 951 |

- Phía frontend: `ai-agent.ts` 2.572 dòng, `plan-aim-engine.ts` 1.188, `ai-advisor.ts` 937.

**Không nhất quán kiểu tiền:**
- Engine dùng `bigint` và chuỗi.
- Commerce dùng `Number`, ví dụ `Number(row.per_tx_limit_vnd ?? 500_000)`.

**Định dạng code:** nhiều dòng rất dài, nhét nhiều câu lệnh trên một dòng (trong `app.ts`, `main.ts`, `uow.ts`). Backend không có ESLint hay Prettier, chỉ có `tsc`.

### 3.2 Đề xuất

| Loại | Đề xuất | Lý do | Ưu tiên |
|---|---|---|---|
| **GIỮ** | Lõi `engine/` thuần, tách khỏi `runtime/` | Dễ test và đối chiếu bằng oracle Python; không phụ thuộc DB | — |
| **GIỮ** | Lớp bọc `Tx` / `unitOfWork` và port tiêm vào `buildApp` | Đúng hướng hexagonal: thay được OCR và model khi test | — |
| **SỬA** | Thay chuỗi `if/else` bằng một **registry** `Record<OperationId, Handler>` do từng module đăng ký; route REST chuyển về module tương ứng | Thêm một operation hiện phải sửa file trung tâm; rất dễ quên kiểm tra quyền hay idempotency | P1 |
| **SỬA** | Chia `ai-function-calling.ts` thành: `tools/<tên-tool>.ts` (mỗi file gồm schema + policy + handler), `orchestrator.ts`, `providers/gemini.ts`, `guardrails.ts` | 4.110 dòng thì không ai review hết được; mỗi tool có hồ sơ rủi ro khác nhau nên cần policy riêng | P1 |
| **CẢI THIỆN** | Một kiểu `Money` dùng chung cho toàn backend (theo engine: `bigint` + chuỗi); bỏ `Number` cho VND ở commerce và AI | Tránh lệch giữa hai cách tính; `Number` chỉ an toàn tới khoảng 9×10^15 và dễ bị trộn với số thực | P1 |
| **CẢI THIỆN** | Thêm branded type cho ID (`WorkspaceId`, `AccountId`, `SubjectId`) | TypeScript coi mọi `string` là như nhau, nên truyền nhầm ID không bị bắt | P2 |
| **BỔ SUNG** | ESLint (typescript-eslint) + Prettier + dependency-cruiser cho backend | Code dày đặc trên một dòng làm diff và review khó; dependency-cruiser canh ranh giới module | P1 |

---

## 4. Hành vi

### 4.1 Hiện trạng

**Unit of Work** (`uow.ts`):
- Mỗi request một transaction; `lock_timeout = 5s`, `statement_timeout = 15s`.
- Tự retry tối đa 5 lần **có jitter** khi gặp `40001` / `40P01`.
- Lỗi **trong lúc COMMIT** thì trả `OUTCOME_UNKNOWN` (503).
- `pg_advisory_xact_lock` cho các vùng cần tuần tự; `SAVEPOINT` cho truy vấn con được phép thất bại.

**Idempotency** (`replay.ts`):
- Khóa + digest ngữ nghĩa của request.
- Cùng khóa khác nội dung thì trả `409 IDEMPOTENCY_CONFLICT`.
- Response được mã hóa và trả lại khi request bị gửi lại.

**Kiểm soát xung đột ghi:** request mang `expectedWorkspaceVersion` và `expectedObjectVersions` (optimistic locking).

**Xem trước rồi xác nhận (preview → confirm):** `previewImport` / `confirmImport`, `opsPreviewAction` / `opsConfirmAction`. Preview có digest và thời hạn.

**OCR hai pha:**
1. Transaction 1: xác thực, phân quyền, rate limit 30 lần / 15 phút.
2. Gọi OCR bên ngoài transaction.
3. Transaction 2: phân quyền lại rồi mới ghi.

**Chat AI:** tương tự OCR, gồm ba bước `admission` → `model` → `persist`; rate limit 20 lần / phút.

**Email:** chỉ gửi **sau khi COMMIT**.

**Chế độ bảo trì:** chặn mọi thao tác ghi, trừ các thao tác phòng thủ (đăng xuất, thu hồi, reset mật khẩu).

**Phiên web:** mỗi lần ghi thì gia hạn idle thêm 30 phút, không vượt quá absolute.

**Thanh toán (agent wallet):**
- Payment intent dùng token một lần (`TOKEN_ALREADY_USED`).
- Hạn mức theo tháng và theo giao dịch; có cờ yêu cầu passkey.
- Webhook ngân hàng đối soát theo mã `FW-BILL-xxxx` (`ALREADY_SETTLED`).

**AI tool:**
- `/v2/ai/tool-execute` chỉ cho các tool trong allowlist.
- Có các cấp quyền AI: `read_only`, `co_pilot`, `auto_envelope`.
- Kiểm tra CSRF và rate limit 20 lần / phút.
- **Không có idempotency key.**

**Job:** dùng lease, deadline, giới hạn số lần thử, `SKIP LOCKED`.

### 4.2 Đề xuất

| Loại | Đề xuất | Lý do | Ưu tiên |
|---|---|---|---|
| **GIỮ** | Unit of Work có retry, `OUTCOME_UNKNOWN`, idempotency có mã hóa, preview → confirm | Đây là các mẫu hành vi của hệ thống thanh toán thật; hiếm thấy ở đồ án | — |
| **GIỮ** | OCR và chat tách hai pha (tính phí trước, phân quyền lại sau); gửi email sau COMMIT | Không giữ transaction trong lúc gọi dịch vụ ngoài; không gửi mail cho thay đổi đã bị rollback | — |
| **SỬA** | Thêm idempotency cho **mọi** route ghi ngoài hợp đồng: `/v2/ai/tool-execute`, `/v2/commerce/*`, `/v2/privacy/forget`, `/v2/plan-aim/workbook`, `/v2/tag-rules` | Mạng chập chờn hoặc người dùng bấm hai lần sẽ khiến AI **ghi giao dịch hai lần** | P0 |
| **CẢI THIỆN** | Webhook ngân hàng: ưu tiên HMAC kèm timestamp và khoảng dung sai; lưu mã giao dịch của nhà cung cấp với UNIQUE; bỏ cách so sánh secret gửi thẳng trong header | Secret gửi thẳng thì lộ qua log và proxy; HMAC không có timestamp thì bị phát lại được. Hiện chỉ đang dựa vào `ALREADY_SETTLED` | P1 |
| **CẢI THIỆN** | Các việc định kỳ (`expireAuthArtifacts` 60 giây, thu giá 30 giây, vòng worker) chuyển sang profile `retention` / `market` và dùng advisory lock để chỉ một instance chạy | Khi API chạy nhiều instance, mỗi instance đều chạy các việc này → trùng lặp và tốn quota nguồn giá | P1 |
| **CẢI THIỆN** | Vòng lặp agent 250 ms → dùng `LISTEN/NOTIFY` hoặc polling có backoff | Poll 4 lần mỗi giây khi không có việc là tải thừa lên DB (đặc biệt Neon tính tiền theo thời gian compute) | P1 |
| **BỔ SUNG** | State machine tường minh cho payment intent, receipt / screenshot import, KYC: bảng chuyển trạng thái được phép và CHECK ở DB | Trạng thái đang nằm rải rác trong code; một chỗ khai báo tập trung giúp kiểm thử và vẽ sơ đồ trạng thái cho môn học | P2 |

---

## 5. Giao diện người dùng

### 5.1 Hiện trạng

**Các ứng dụng:**
- App người dùng; admin (một SPA riêng); Android (Capacitor).
- Route chính: `/home`, `/transactions`, `/plan`, `/data`, `/ai`, `/ai/evidence/:id`, `/privacy-center`, `/design` (styleguide sống).
- Màn hình (`src/features`): `Home`, `Transactions`, `ScreenshotImport`, `ImportWizard`, `MonthlyBudget`, `PlanAimSheet`, `GoalPlanner`, `GoldValuation`, `Devices`, `PrivacyCenter`, `Assistant`…
- Trang admin: Overview, Accounts, Jobs, Sources, Audit, AiEngine.

**Design system:**
- `tokens.css` có màu ngữ nghĩa: income, expense, refund, warning, planned, simulated.
- Bảng màu cho biểu đồ; font Plus Jakarta Sans / Inter; dark mode.
- Animation GSAP tôn trọng `prefers-reduced-motion`.

**Truyền dữ liệu:**
- **Mặc định chạy chế độ mock** (`VITE_DATA_MODE='synthetic_mock'`) qua MSW. Transport mock **từ chối** gửi request ra ngoài.
- Transport thật (`real-transport.ts`):
  - Validate request và response bằng Ajv sinh từ OpenAPI.
  - Đổi workspace thì hủy mọi request đang bay (dùng `epoch`).
  - Timeout 20 giây (65 giây cho OCR).
  - Gửi header CSRF đọc từ cookie.
  - Kiểm tra `requestId` và revision của response.

**`localStorage` đang chứa:**
- Theme, email đăng nhập gần nhất.
- **Cấu hình AI, gồm cả Gemini key do người dùng tự nhập.**
- Cache và thống kê AI.
- Wishlist.
- **Ví agent và payment intent** (bản phía client).
- Workbook Plan-Aim.

**`ai-advisor.ts`:**
- Mặc định gọi qua proxy của server.
- Có lựa chọn `callDirectGemini(apiKey)`: trình duyệt gọi thẳng `generativelanguage.googleapis.com` và thử lần lượt 4 model.

**Kiểm thử giao diện:** có `@axe-core/playwright` trong test.

### 5.2 Đề xuất

| Loại | Đề xuất | Lý do | Ưu tiên |
|---|---|---|---|
| **GIỮ** | Validate hợp đồng ngay ở client; hủy request theo `epoch` khi đổi workspace; timeout riêng cho OCR | Chặn được dữ liệu sai schema và phản hồi của workspace cũ đè lên workspace mới | — |
| **GIỮ** | Chế độ mock bằng MSW làm mặc định cho dev và demo | Frontend làm song song được; demo không cần backend | — |
| **GIỮ** | Token màu ngữ nghĩa, dark mode, tôn trọng reduced-motion, test bằng axe | Nền tảng accessibility tốt | — |
| **SỬA** | Gỡ tính năng tự nhập Gemini key và gọi thẳng Gemini khỏi bản production (chỉ giữ sau cờ dev); luôn đi qua `/v2/ai/chat` | Key trong `localStorage` bị mọi lỗ XSS hay extension đọc được; dữ liệu tài chính đi thẳng tới Google, bỏ qua guardrail, consent, audit, quota phía server | P0 |
| **SỬA** | Ví agent, intent, wishlist, workbook: backend là nguồn sự thật; `localStorage` chỉ làm cache hoặc bản nháp offline có gắn nhãn | Tránh lệch dữ liệu giữa thiết bị; tránh lách hạn mức ví bằng cách sửa dữ liệu ở client | P1 |
| **BỔ SUNG** | Hiển thị rõ khi giá đến từ `edge-fallback` hoặc `synthetic` (badge, màu riêng, chữ "Không phải giá thật") | Edge có thể trả giá sinh từ hàm sin; trong một app tài chính, giá giả trông như thật là rủi ro uy tín | P0 |
| **CẢI THIỆN** | Ẩn `/design` và các panel test (`NotificationTestPanel`, `ZaloPayPreviewPanel`) trong bản production | Giảm bề mặt tấn công và tránh gây nhầm lẫn cho người dùng | P1 |
| **CẢI THIỆN** | Ngân sách hiệu năng: tách code theo route (đã có `LazyForecastChart`); GSAP và ECharts chỉ tải khi cần | Bundle nặng làm chậm lần tải đầu trên máy Android tầm thấp | P2 |
| **CẢI THIỆN** | Chuỗi tiếng Việt đang viết cứng trong component: nếu có kế hoạch đa ngôn ngữ thì tách ra; nếu không thì ghi là non-goal | Quyết định sớm thì rẻ hơn | P2 |

---

## 6. API

### 6.1 Hiện trạng

**Hợp đồng viết trước:**
- `docs/contracts/v2-t1-r5/openapi.json` (OpenAPI 3.1.1).
- Backend **ghim SHA-256** của file này; lệch là không khởi động (`API005_PIN_MISMATCH`).
- Hợp đồng được mở rộng bằng các hàm `extend*Contract` (business, ops, screenshot, assistant UX, budget).

**Kiểu RPC qua POST:**
- Mỗi `operationId` là một path; envelope gồm `contractVersion`, `requestId`, `operationId`, `workspaceId`, `input`, `mutation{…}`.
- Bắt buộc header `X-FW-Contract-Revision: FW-API-T1-D1J2-005`.
- Bắt buộc `Content-Type: application/json`.

**Validate hai chiều:** request **và** response. Response sai schema thì **ném lỗi trước COMMIT**, để không có thay đổi nào bị "ẩn" sau một response hỏng.

**Định dạng lỗi:** `code`, `message`, `retryable`, `retryAfterSeconds`, `fieldErrors`, `outcome`, `itemErrors`, và chính envelope lỗi cũng được validate. Trả `202` cho các thao tác bất đồng bộ.

**Giới hạn body:** 256 KB (6 MB cho `/v2/ai/transcribe`).

**Ngoài hợp đồng — khoảng 40 route REST** (GET / POST / PUT / DELETE):
- `/v2/market/*`, `/v2/tag-rules`.
- `/v2/ai/{chat,agent,tool-execute,hygiene-*,merchant-learn,briefing,transcribe,rag/*}`.
- `/v2/commerce/{wishlist,agent-wallet,payment-intents,bank-webhook}`.
- `/v2/privacy/{overview,consents,ai-permission,export,forget}`.
- `/v2/plan-aim/workbook`, `/v2/webauthn/*`.
- `/v2/demo/sandbox`, `/v2/dev/latest-otp` (đã chặn ở production).
- Các route này **có** xác thực, CSRF, rate limit và phân quyền workspace, nhưng **không** validate schema, không idempotency, và dùng định dạng lỗi khác nhau.

**Phía frontend:** dùng `api005.generated.json` và validator ảo `virtual:finweave-wire-validators` sinh từ hợp đồng.

### 6.2 Đề xuất

| Loại | Đề xuất | Lý do | Ưu tiên |
|---|---|---|---|
| **GIỮ** | Hợp đồng viết trước, ghim hash, validate response **trước COMMIT** | Rất hiếm và rất đúng: không bao giờ có chuyện thay đổi đã ghi xong mà client không nhận được response hợp lệ | — |
| **GIỮ** | Envelope và định dạng lỗi có `retryable` / `outcome` | Client biết khi nào được retry và khi nào "chưa biết kết quả" | — |
| **SỬA** | Đưa khoảng 40 route REST vào hợp đồng (cùng file, hoặc một spec thứ hai có cùng quy ước): schema đầu vào, idempotency, định dạng lỗi chung | Phần rủi ro cao nhất (AI ghi sổ, thanh toán, quyền được lãng quên) đang đứng ngoài lớp kiểm soát mạnh nhất của dự án | P0 |
| **CẢI THIỆN** | Tự động hóa việc cập nhật hash ghim (script `contract:*` đã có) và kiểm tra trong CI | Ghim tay dễ khiến người sửa hợp đồng đi tắt bằng cách tắt kiểm tra | P1 |
| **CẢI THIỆN** | Revision header hiện phải khớp tuyệt đối → cân nhắc hỗ trợ N và N-1 trong lúc deploy; trả thông báo "có bản mới, hãy tải lại" | Frontend (Pages) và backend deploy lệch nhau vài phút là toàn bộ request bị từ chối | P1 |
| **BỔ SUNG** | Kiểm tra thay đổi phá vỡ (oasdiff) và test sinh từ hợp đồng (Schemathesis) trong CI | Hợp đồng đã có sẵn nên chi phí thêm thấp mà bắt được lỗi 500 và lỗ hổng validate | P2 |
| **BỔ SUNG** | Trả header `Retry-After` / `RateLimit-*` khi bị giới hạn (hiện chỉ có trong body) | Client và proxy hiểu được theo chuẩn | P2 |

---

## 7. Bảo mật

### 7.1 Hiện trạng (điểm mạnh nhất của dự án)

**Phân quyền ở tầng DB:**
- 22 role; mỗi profile chỉ có đúng role của nó.
- Khi khởi động, process tự kiểm tra mình **không** phải superuser, không có `BYPASSRLS`, không kiêm role khác.
- Process `ops` dùng **hai pool với hai role khác nhau**: auth và business.
- RLS dựa trên `set_config('fw.subject'/'fw.workspace')` đặt cho từng transaction; policy kiểm tra cả workspace có bị `blocked` hay không.

**Xác thực:**
- Mật khẩu: Argon2id (64 MiB, t=3, p=4), dài 15–128 ký tự, chuẩn hóa NFC; chỉ chạy tối đa 2 phép băm cùng lúc, hàng đợi 16, vượt thì trả 429.
- OTP qua email sống 60 giây.
- TOTP cho ops.
- Mã khôi phục.
- **WebAuthn / passkey**, có step-up.

**Phiên:**
- Web: phiên 12 giờ tuyệt đối, idle 30 phút, cookie + CSRF.
- Native: 30 ngày, access token 15 phút, refresh xoay vòng; **mỗi request ký bằng ECDSA P-256**, gồm nonce, `bodyDigest`, `audience`, chênh lệch thời gian tối đa 60 giây.

**Mật mã:**
- AES-256-GCM có AAD.
- HMAC tách theo mục đích; ba khóa riêng (pepper / replay / factor) và được kiểm tra không trùng nhau.
- So sánh hằng thời gian.

**Request:**
- Kiểm tra `Origin` chặt cho trình duyệt; client native **không được** gửi `Origin`.
- Rate limit lưu trong DB; IP được edge truyền vào kèm secret.

**AI:**
- Text-to-SQL chỉ cho `SELECT`, chạy dưới role **`fw_ai_sql`** (không đăng nhập được, không có quyền nào), chỉ đọc bảng tạm theo workspace, `statement_timeout = 3s`, `search_path = pg_temp`.
- Guardrail che dữ liệu cá nhân; ba cấp quyền AI.

**Upload:** OCR kiểm tra magic bytes PNG/JPEG, tối đa 160 KB.

**An toàn khi crash:** handler crash chỉ in mã lỗi an toàn, không in chuỗi kết nối DB.

**CI:** gitleaks (kiểm tra SHA-256 của file tải về), Semgrep (image ghim theo digest), `pnpm audit`, `--ignore-scripts`.

**Edge:** HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Cache-Control: no-store`. **CSP chỉ ở dạng `Report-Only`**; chỉ bật thật ở staging khi `STAGING_CSP_ENFORCE=true`.

**Cổng admin:** có cấu hình cho `finweave-admin.pages.dev`, proxy tới backend ops, gồm cả `/metrics`.

### 7.2 Đề xuất

| Loại | Đề xuất | Lý do | Ưu tiên |
|---|---|---|---|
| **GIỮ** | Role DB riêng cho từng process kèm tự kiểm tra lúc khởi động; RLS; process ops dùng hai pool | Đặc quyền tối thiểu được **kiểm chứng tự động**, không chỉ là quy ước | — |
| **GIỮ** | Argon2id + độ dài tối thiểu 15; chữ ký từng request cho native; CSRF | Phù hợp NIST SP 800-63B và OWASP | — |
| **GIỮ** | Text-to-SQL chạy dưới role không có quyền, trên bảng tạm | Nhiều lớp phòng thủ cho một tính năng vốn rất nguy hiểm | — |
| **SỬA** | Đặt cổng admin sau **Cloudflare Access** (Zero Trust, chỉ cho email hoặc thiết bị đã duyệt), ngoài mật khẩu + TOTP; không công khai `/metrics` | Cổng quản trị công khai là mục tiêu ưu tiên của kẻ tấn công; Access miễn phí với nhóm nhỏ | P0 |
| **SỬA** | Bật CSP thật (không chỉ Report-Only) cho production sau một thời gian thu báo cáo | Report-Only không chặn được gì; đặc biệt cần khi vẫn còn dữ liệu nhạy cảm trong `localStorage` | P0 |
| **SỬA** | Gỡ tính năng tự nhập Gemini key (xem 5.2) | Lộ key và dữ liệu ngoài tầm kiểm soát của server | P0 |
| **CẢI THIỆN** | WebAuthn: dùng thư viện đã kiểm chứng (ví dụ `@simplewebauthn/server`) hoặc thêm test vector chuẩn cho phần CBOR / attestation tự viết; kiểm tra `signCount`; lưu bảng riêng | Tự viết parse CBOR là chỗ dễ sai tinh vi; hiện chỉ xử lý attestation `none` | P1 |
| **CẢI THIỆN** | Text-to-SQL: thay kiểm tra bằng regex bằng parser AST (`libpg-query`) và allowlist bảng / hàm | Regex dễ bị lách; role `fw_ai_sql` vẫn là lớp phòng thủ cuối, nên lớp đầu càng chặt càng tốt | P2 |
| **CẢI THIỆN** | Kết nối edge → backend: dùng Cloudflare Tunnel kèm service token của Access hoặc mTLS, thay cho một secret dùng chung trong header | Secret trong header lộ một lần là giả mạo được IP người dùng và vượt rate limit | P1 |
| **CẢI THIỆN** | Webhook ngân hàng: HMAC + timestamp (xem 4.2) | Chống phát lại và chống lộ secret | P1 |
| **BỔ SUNG** | Xử lý nội dung từ `google_search` và OCR như dữ liệu không tin cậy trong prompt (gắn ranh giới rõ, không cho kích hoạt tool) | Prompt injection gián tiếp qua hóa đơn hoặc trang web | P1 |
| **BỔ SUNG** | Threat model (STRIDE) cho 3 luồng: OCR → ghi sổ, AI tool-execute, thanh toán / webhook | Dự án đã có nhiều biện pháp kiểm soát; threat model cho biết đã đủ chưa và còn hở ở đâu | P1 |

---

## 8. Triển khai và hạ tầng

### 8.1 Hiện trạng

**Cloudflare** (`wrangler.toml`, nhắm gói miễn phí):
- Pages cho frontend.
- Worker `finweave-edge-gateway`.
- D1 `finweave-d1`.
- `observability.enabled`.

**Docker** (`docker-compose.yml`):
- `postgres:16-alpine` (cổng bind 127.0.0.1, healthcheck).
- Backend, web, và `grafana/alloy:latest` (profile `observability`).
- Container chạy `cap_drop: ALL`, `no-new-privileges`; secret mount dạng file chỉ đọc.

**Dockerfile:**
- `Dockerfile.backend`: `node:24-alpine`, build nhiều giai đoạn, `--frozen-lockfile --ignore-scripts`, chạy `tsc --noEmit` ngay lúc build.

**CI:**
- `ci-cd-production.yml` (push / PR vào `main`): gitleaks, Semgrep, audit, test backend, Vitest, build frontend, upload artifact. **Không có bước deploy.**
- `verify.yml`: Windows + Linux; backend chạy trên **Postgres thật**; Playwright trên bản build mock.
- Action ghim theo **tag** (`@v4`), riêng gitleaks và Semgrep ghim theo hash / digest.

**Chạy thực tế:**
- Các script `.cmd` / `.ps1` trên Windows (`Start-Real-Demo.cmd`): embedded Postgres, hai API, Vite dev server, DB Explorer cổng 4312.
- README hướng dẫn dùng `cloudflared tunnel --url` (quick tunnel).

**Thư mục `.local/`** (đã được ignore) chứa: dữ liệu Postgres của nhiều lần chạy, pnpm store, ffmpeg, k6, bản build staging / production, evidence.

### 8.2 Đề xuất

| Loại | Đề xuất | Lý do | Ưu tiên |
|---|---|---|---|
| **GIỮ** | Gia cố Docker (`cap_drop`, `no-new-privileges`, chỉ bind loopback); `--frozen-lockfile --ignore-scripts`; ghim gitleaks / Semgrep theo hash | Phòng thủ chuỗi cung ứng và container đúng chuẩn | — |
| **GIỮ** | CI chạy backend trên Postgres thật | Bắt được lỗi RLS, trigger, quyền mà mock không bao giờ bắt được | — |
| **SỬA** | Bỏ quick tunnel; dùng **named tunnel** gắn domain cố định, hoặc host container backend trên Cloud Run / Fly.io / VPS | URL quick tunnel đổi mỗi lần chạy và không có cam kết sẵn sàng; máy cá nhân ngủ là hệ thống sập | P0 |
| **BỔ SUNG** | CD: `main` tự deploy staging (Pages + Worker + backend + chạy migration như một job riêng), production có cổng duyệt | Deploy tay bằng script dễ sai bước, không có nhật ký, không rollback được | P1 |
| **CẢI THIỆN** | Ghim mọi GitHub Action theo commit SHA; ghim `grafana/alloy` theo phiên bản (đang dùng `latest`) | Đồng bộ với chính sách ghim mà dự án đã áp dụng cho gitleaks / Semgrep | P1 |
| **CẢI THIỆN** | Chuyển dữ liệu nặng trong `.local/` ra ngoài thư mục dự án | Thư mục dự án phình to, backup và đồng bộ chậm; nguy cơ commit nhầm nếu `.gitignore` đổi | P2 |
| **CẢI THIỆN** | Thay script `.cmd` / `.ps1` bằng script chạy được trên mọi nền tảng (npm scripts hoặc `docker compose`) | Người không dùng Windows không chạy được dự án; CI đã chạy Linux rồi | P2 |
| **BỔ SUNG** | Ma trận môi trường (local / staging / prod: URL, DB, secret, ai được truy cập) | Hiện các "phase" chỉ nằm trong tên thư mục `.local` | P2 |

---

## 9. Yêu cầu phi chức năng và vận hành

### 9.1 Hiện trạng

**Health và metric:**
- `/health`: kiểm tra trạng thái khóa / bảo trì.
- `/metrics`: định dạng Prometheus, gồm `up`, `db_healthy`, `uptime`, `rss`.

**Telemetry** (`telemetry.ts`):
- Chỉ ghi profile, nhóm mã trạng thái, nhóm độ trễ (`lt100ms` / `lt1s` / `ge1s`); không chép request hay message.
- Mỗi response gọi `shipToGrafanaLoki`, tức **một `fetch` riêng lên Loki (và OTLP metric)**, timeout 5 giây, lỗi thì bỏ qua.

**Giới hạn và timeout:**
- Pool DB: `user` 20, profile khác 4; timeout kết nối 5 giây.
- Request timeout 30 giây; body 256 KB.
- `statement_timeout` 15 giây.
- Timeout gọi ra ngoài: 8 giây cho nguồn giá, 12 giây cho Gemini OCR, 35 giây cho Windows OCR.

**Cache giá:** 30 giây, gộp các request trùng đang chờ (single-flight); edge cũng cache 30 giây trong D1.

**Backup** (`operations-backup.ts`): `pg_dump --format=custom` trên snapshot, mã hóa AES-256-GCM; có restore gate và recovery epoch; có chế độ bảo trì.

**Dọn dữ liệu:** `purge_runtime_payloads()` xóa replay, nonce, challenge, preview theo TTL.

**Kiểm thử tải:** có binary k6 trong `.local`, nhưng **không thấy kịch bản load test trong repo**.

### 9.2 Đề xuất

| Loại | Đề xuất | Lý do | Ưu tiên |
|---|---|---|---|
| **GIỮ** | Telemetry chỉ ghi dữ liệu đã làm sạch; hàng rào epoch và bảo trì; timeout ở mọi lời gọi ra ngoài | Quan sát được mà không rò dữ liệu cá nhân; hệ thống không treo vì phụ thuộc chậm | — |
| **SỬA** | Gom telemetry thành lô (bộ đệm trong bộ nhớ, gửi mỗi N giây) hoặc ghi ra stdout để Alloy / OTel Collector đẩy đi | Một request ra ngoài cho mỗi request vào: tăng độ trễ đuôi, tốn CPU, dễ bị Grafana throttle | P1 |
| **BỔ SUNG** | Dùng `requestId` có sẵn trong envelope làm khóa liên kết trong log; thêm tracing OpenTelemetry (API → worker → Gemini) | Có `requestId` nhưng chưa xuyên suốt; không truy được một request chậm hay lỗi đã đi qua những đâu | P1 |
| **BỔ SUNG** | SLO cho 2–3 hành trình: đăng nhập, ghi giao dịch, OCR → xác nhận; cảnh báo theo tốc độ đốt SLO; heartbeat cho các vòng worker | Hiện có số liệu nhưng không có mục tiêu và không có cảnh báo | P1 |
| **BỔ SUNG** | Đưa kịch bản k6 vào repo: đăng nhập, `scanScreenshot`, `sendAssistantMessage` | Không đo được thì không biết pool 20 kết nối hay 2 luồng Argon2 có đủ không | P2 |
| **CẢI THIỆN** | Metric theo `operationId` (đếm và histogram độ trễ) thay vì chỉ có 3 nhóm độ trễ chung | Khi chậm, cần biết operation nào chậm | P2 |
| **CẢI THIỆN** | Diễn tập khôi phục backup tự động theo lịch; ghi RPO/RTO cụ thể (kết hợp PITR của Neon nếu dùng) | Backup chưa từng được khôi phục thử thì coi như chưa có | P1 |
| **BỔ SUNG** | Quota AI theo ngày cho từng user (token / chi phí) phía server; cảnh báo chi phí Gemini | Hiện chỉ có rate limit theo phút; một user có thể tiêu hết quota miễn phí của cả hệ thống | P1 |

---

## 10. Kiểm thử

### 10.1 Hiện trạng

**Backend:**
- 39 file `node:test`, khoảng 150 test case.
- **Oracle Python độc lập** (`finance-oracle.py`, `business-oracle.py`) để đối chiếu kết quả tính toán.
- Có bộ test riêng chạy trên **Postgres thật** (`test:postgres`, job Linux trong CI).
- Test bảo mật: `m7-security`, `security-remediation`, `m6-hardening`.
- Test mẫu OCR: `ocr-samples`, `screenshot-banks`.
- Đánh giá AI: `eval:agent`; các thư mục `.local/ai-redteam-*` cho thấy đã từng chạy red-team.

**Frontend:**
- 68 file, khoảng 290 test case.
- Vitest cho unit; Playwright cho trình duyệt (**14 file cấu hình** theo từng giai đoạn step4 / 5 / 6, be19, native…).
- `@axe-core/playwright` cho accessibility.

**CI:**
- Unit test, build, Playwright trên **bản build mock**.
- Có cấu hình integration (`playwright.integration.config.ts`, `be19`) nhưng CI chưa chạy E2E trên backend thật.

### 10.2 Đề xuất

| Loại | Đề xuất | Lý do | Ưu tiên |
|---|---|---|---|
| **GIỮ** | Oracle Python, test trên Postgres thật, kiểm tra accessibility bằng axe | Oracle độc lập là cách mạnh nhất để kiểm tra tính toán tiền | — |
| **BỔ SUNG** | Test ma trận phân quyền cho **mọi** endpoint, kể cả khoảng 40 route REST: chưa đăng nhập / user khác / user đúng / ops → cho phép hay từ chối | Lỗi BOLA đứng đầu OWASP API Top 10; route ngoài hợp đồng là nơi dễ hở nhất | P0 |
| **BỔ SUNG** | Test đồng thời: hai lần `tool-execute` / settle payment / confirm import chạy song song → chỉ một tác động | Kiểm chứng idempotency và khóa dưới tải thật | P1 |
| **BỔ SUNG** | Property-based test (fast-check) cho `engine/posting.ts`, `exact.ts`: với mọi đầu vào hợp lệ, bút toán luôn cân | Bổ sung cho oracle bằng hàng nghìn ca ngẫu nhiên | P2 |
| **CẢI THIỆN** | Gộp 14 cấu hình Playwright thành 2–3 project (mock, integration, native) | Bảo trì dễ hơn; rõ test nào chạy ở đâu | P2 |
| **BỔ SUNG** | Chạy một bộ E2E nhỏ trên backend thật (Postgres container) trong CI | Hiện E2E trong CI chỉ chạy trên mock, nên không bắt được lệch giữa client và server | P1 |
| **BỔ SUNG** | Bộ đánh giá OCR / AI làm cổng chặn trong CI (đo độ chính xác theo trường; có ca prompt injection) | Đổi prompt hoặc model mà không có cổng chặn thì chất lượng có thể tụt âm thầm | P2 |

---

## 11. Lộ trình đề xuất

**Giai đoạn 1 — trước demo hoặc nộp bài:**
1. Gỡ tính năng tự nhập Gemini key và gọi Gemini thẳng từ trình duyệt.
2. Hiển thị rõ khi giá là giá tổng hợp.
3. Bỏ nhánh dự phòng trong bộ nhớ ở chế độ production.
4. Đổi mặc định consent sang "chưa đồng ý".
5. Thêm idempotency cho các route ghi ngoài hợp đồng.
6. Sửa README cho khớp code: seal, số bảng, model, OCR, giá.
7. Named tunnel; đặt cổng admin sau Cloudflare Access; bật CSP thật.

**Giai đoạn 2 — trước khi có người dùng thật:**
1. Tách worker ra process riêng.
2. Gom telemetry thành lô; thêm tracing.
3. Đưa khoảng 40 route vào hợp đồng.
4. Viết test ma trận phân quyền và test đồng thời.
5. Lưu passkey vào bảng riêng; dùng thư viện WebAuthn.
6. Webhook dùng HMAC + timestamp.
7. CD lên staging; diễn tập khôi phục backup; viết SLO.

**Giai đoạn 3 — khi mở rộng:**
1. Chia module theo thư mục; dùng registry handler; chia nhỏ các file AI.
2. Tách `jsonb` thành cột thật; rà index.
3. Dùng pgvector + HNSW.
4. Đa tiền tệ (nếu cần).
5. Seal có hash và khóa.
6. Kịch bản k6; property-based test; đưa đánh giá AI vào CI.

## Phụ lục — lệnh để tự kiểm chứng lại các con số

```bash
cd finweave/finweave-backend
find src -name '*.ts' | xargs wc -l | sort -n | tail        # kích thước file
cat database/runtime/*.sql database/db005/*.sql database/migrations/*.sql > /tmp/all.sql
grep -ciE "CREATE TABLE" /tmp/all.sql                        # số bảng
grep -oiE "CREATE ROLE [a-z_]+" /tmp/all.sql | sort -u | wc -l  # số role
grep -ciE "ENABLE ROW LEVEL SECURITY" /tmp/all.sql           # RLS
grep -nE "app\.(get|post|put|delete)\(" src/runtime/app.ts   # route ngoài hợp đồng
grep -nE "MEM_|MEMORY_" src/runtime/*.ts                     # nhánh dự phòng trong bộ nhớ
grep -n "callDirectGemini" ../finweave-web/src/services/ai-advisor.ts  # gọi Gemini thẳng từ trình duyệt
```
