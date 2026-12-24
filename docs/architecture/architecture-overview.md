# Kiến trúc tổng thể FinWeave (bản vĩ mô)

> **Trạng thái:** đã chốt v1.1, ngày 29/11/2026. Đội đồng ý toàn bộ đề xuất; câu trả lời ghi ở cuối file, ngay trước Phụ lục B.
> **Đầu vào:** bản brainstorm gốc (Phụ lục B); 11 file A đã chốt v1.1; code đọc ngày 29/11/2026 (`finweave-backend/src`: khoảng 19.000 dòng TypeScript, 70 file trong `runtime/`, 6 file `engine/`; `finweave-web`: React 19.3, React Router 8.4, TanStack Query 5).
> **Vai trò:** gom các quyết định đã chốt rải ở 11 file A thành một bức tranh, và sửa những chỗ bản B đã lệch so với quyết định sau đó hoặc so với code. Bản này là nguồn cho `ARCHITECTURE.md` và các ADR (bước 6, 7 của lộ trình tài liệu).
> **Ký hiệu:** ✅ đã kiểm chứng; 🟡 cần kiểm lại; **Chốt**; ❌ điểm của bản B bị thay.

---

## 0. Tóm tắt

1. **Kiểu kiến trúc:** modular monolith, 11 module nghiệp vụ + `platform`; bên trong mỗi module là vertical slice + hexagonal gọn; CQRS nhẹ; đồng bộ cho lệnh của người dùng, bất đồng bộ qua outbox trong Postgres cho hiệu ứng phụ. Client là PWA.
2. **Bản B viết trước khi các file A chốt, nên lệch ở 14 điểm** (bảng §12). Các điểm lớn:
   - Hono trên Cloudflare Workers → **Fastify trên Node 24, chạy ở Cloud Run**.
   - Redis cho idempotency → **Postgres**.
   - Inngest → **outbox trong Postgres + nhịp mỗi giờ**.
   - D1 làm backup → **`pg_dump` mã hóa lên R2**.
   - SLO 99,9% và RPO < 1 giờ → **99,5% và RPO ≤ 24 giờ**.
   - Telegram → **email**.
   - Lucia → **giữ module `identity` đang có + `@simplewebauthn/server`**.
   - Vitest cho tất cả → **`node:test` cho backend, Vitest cho web**.
3. **Chỉ tiêu đo được** (bản B ghi "I don't know"): bảng §1.2. Mỗi thuộc tính chất lượng có con số và cách đo.
4. **Thứ tự ưu tiên chất lượng giữ như đội viết:** bảo mật > đúng số liệu > hiệu năng > chi phí. Khi hai thứ xung đột, thứ đứng trước thắng. Ví dụ: không cache số dư ở edge cho nhanh, vì vậy là đánh đổi tính đúng.

---

## 1. Tầng 0. Động lực kiến trúc

### 1.1. Thuộc tính chất lượng, theo thứ tự

1. **Bảo mật và quyền riêng tư**
2. **Đúng số liệu**
3. **Hiệu năng:** thao tác thường 100 ms – 1 giây. AI tách làm hai thước đo: chữ đầu tiên nhanh, tổng thời gian có thể dài nhưng phải hiện tiến trình.
4. **Chi phí:** $0, trừ ba ngoại lệ ở CON-B01

### 1.2. Chỉ tiêu đo được

| Thuộc tính | Chỉ tiêu | Cách đo | Nguồn |
|---|---|---|---|
| Bảo mật | OWASP ASVS 5.0 L2 toàn hệ thống, L3 cho xác thực, phiên, khóa, Admin; 30/30 kiểu tấn công vượt đăng nhập có test | Checklist ASVS gắn test; bộ test bảo mật | Security §1.4, §6 |
| Quyền riêng tư | 100% PII bị che trong bộ test 200 câu; mọi bảng có cột nhãn nhạy cảm | Test; CI kiểm `COMMENT ON` | FR-AI-GOV-02; data-design.md §13 |
| Đúng số liệu | 0 ₫ chênh lệch giữa AI và engine; 0 bút toán không cân | Golden set; kiểm bất biến | NFR-27; NF §4.2 |
| Khả dụng | ≥ 99,5% mỗi 30 ngày | Kiểm uptime 5 phút | NF §4.2 |
| Độ trễ đọc / ghi (server) | p95 ≤ 500 ms / ≤ 800 ms | Metric theo operation | NF §4.2 |
| AI | Chữ đầu tiên p95 ≤ 2 giây; giọng nói: từ lúc ngừng nói tới tiếng đầu tiên p95 < 2,5 giây; tác vụ dài hiện tiến trình theo bước | SSE timing | NF §4.2; ai-design.md §9.4 |
| OCR | p95 ≤ 10 giây từ lúc tải ảnh tới bảng điền sẵn | Metric | NF §4.2 |
| Giao diện | LCP ≤ 2,5 giây, INP ≤ 200 ms, CLS ≤ 0,1 (p75, 4G) | web-vitals | NFR-25 |
| Khôi phục | RPO ≤ 24 giờ (6 giờ nhờ PITR), RTO ≤ 1 ngày | Diễn tập hằng tháng | NFR-21; NF §9 |
| Chi phí | Hạ tầng 0–0,5 USD/tháng, trần cứng 5 USD; AI trong credit 10 USD/tháng | Billing, cảnh báo | Deploy §14; ai-design.md §4.3 |
| Bảo trì | Không vòng phụ thuộc giữa module; tiền tính sai bị mutation test bắt ≥ 70% | dependency-cruiser; Stryker | Lớp và đối tượng; test-strategy.md |

### 1.3. Ràng buộc pháp lý (tóm tắt, chi tiết ở `constraints.md`)

- Dữ liệu tài chính cá nhân là **dữ liệu nhạy cảm** theo Luật BVDLCN 91/2025 và NĐ 356/2025 (hiệu lực 01/01/2026, thay NĐ 13/2023).
- Đồng ý theo mục đích, mặc định là chưa đồng ý. Xử lý tự động phải được thông báo và cho phép phản đối. Admin không đọc được dữ liệu tài chính.
- **Hai chỗ bản B viết sai, đã sửa ở Constraints:**
  - ❌ "Xóa trong 72 giờ": đó là mốc của NĐ 13 cũ. NĐ 356 yêu cầu phản hồi yêu cầu ngừng xử lý trong 2 ngày làm việc, thực hiện trong 15 ngày. 72 giờ hiện là hạn thông báo khi lộ dữ liệu.
  - ❌ "Mã hóa AES-256 PII trước khi gửi AI thì không còn là dữ liệu cá nhân": AI không đọc được dữ liệu đã mã hóa. Che PII (thay bằng placeholder) giảm rủi ro, nhưng dữ liệu đã che **vẫn là dữ liệu cá nhân**.
- Luật AI 2025 (hiệu lực 01/03/2026): người dùng phải biết mình đang nói chuyện với AI; nội dung và giọng đọc do AI tạo phải có nhãn.

---

## 2. Tầng 1. Kiểu kiến trúc

| Khía cạnh | Chốt | Vì sao |
|---|---|---|
| Cách đóng khối | **Modular monolith**: một codebase backend, chạy thành hai service theo mức đặc quyền (`fw-user`, `fw-ops`) | Một đội nhỏ; giao dịch tiền cần transaction chung; tách microservice chỉ thêm mạng và lỗi |
| Bên trong module | **Vertical slice + hexagonal gọn**: `domain` (thuần) / `application` / `infra` / `http` / `jobs`; port chỉ ở chỗ có I/O bên ngoài | Lớp và đối tượng D-CODE-03 |
| Đọc và ghi | **CQRS nhẹ**: ghi qua domain (kiểm bất biến); đọc thẳng từ view ngữ nghĩa `fw_semantic` | Lớp và đối tượng; data-design.md §12 |
| Mô hình xử lý | **Lai**: lệnh của người dùng chạy đồng bộ trong request; hiệu ứng phụ qua outbox trong cùng transaction; việc định kỳ dồn vào nhịp mỗi giờ; stream bằng SSE | Hành vi §6; NF D-NF-02 |
| Client | **PWA** (React 19 + Vite), cài lên màn hình chính; không có app Android riêng | UXUI §9.3; SRS v4 |

## 3. Tầng 2. Phân rã hệ thống

### 3.1. Module theo nghiệp vụ

Đã chốt 11 module + `platform` (Lớp và đối tượng D-CODE-02). Ánh xạ với các phân hệ người dùng thấy (product-overview.md §6):

| Phân hệ người dùng thấy | Module chính | Module phụ |
|---|---|---|
| Đăng nhập, tài khoản | `identity` | `privacy` |
| Trợ lý AI, giọng nói | `assistant` | mọi module, qua tool gateway |
| Tổng quan | `planning` (Tiêu được hôm nay), `ledger` | `market` |
| Giao dịch và dữ liệu | `ledger`, `ingestion` | — |
| Kế hoạch, đầu tư | `planning`, `market` | `ledger` |
| Tư vấn mua sắm | `commerce` | `planning` |
| AI tự làm trong hạn mức | `automation` | `ledger`, `planning` |
| Quyền riêng tư, xuất/xóa | `privacy` | mọi module qua `PersonalDataPort` |
| Thông báo, email | `notification` | — |
| Cổng Admin | `ops` | chỉ view ẩn danh |

**Ranh giới:** mỗi module sở hữu bảng của mình, chỉ lộ một file `index.ts`; gọi đồng bộ khi cần cùng transaction, qua outbox khi là hiệu ứng phụ; không vòng phụ thuộc; **không module nào import `assistant`** (luật R1–R8, dependency-cruiser kiểm trong CI).

### 3.2. Tách theo mức đặc quyền và độ nhạy của dữ liệu

| Mặt phẳng | Chạy ở | Role DB | Thấy gì |
|---|---|---|---|
| Người dùng | `fw-user` | `finweave_app`, RLS theo workspace | Dữ liệu của chính người dùng |
| Vận hành | `fw-ops` | `finweave_ops`, không có quyền `SELECT` trên bảng tài chính | Metadata hệ thống, view thống kê đã ẩn danh |
| AI đọc dữ liệu | trong `fw-user` | Role chỉ-đọc trên view `fw_semantic`, có timeout và giới hạn dòng | Chỉ view đã định nghĩa, chỉ workspace hiện tại |
| Migration | GitHub Actions | Owner của schema | Không chạy trong app |
| Backup | Cloud Run Job | Chỉ đọc, `BYPASSRLS` | Toàn bộ, chỉ trong job |

**Độ nhạy dữ liệu, 4 mức** (data-design.md §13): công khai (giá thị trường) · nội bộ (metadata job) · cá nhân (email, tên) · **cá nhân nhạy cảm** (giao dịch, số dư, ghi chú, nội dung chat). Mức nhạy cảm có mã hóa tầng ứng dụng cho văn bản tự do và không bao giờ ra khỏi Postgres ở dạng rõ, trừ phần đã che gửi cho AI.

**Giới hạn của AI:** AI không giữ quyền ghi. Mọi lệnh ghi đi qua `ActionProposal` → người dùng xác nhận → module chủ thực hiện. Riêng mức "tự động trong hạn mức" do `automation` cấp phép, không do `assistant` (Lớp và đối tượng R8).

### 3.3. Tự làm hay dùng dịch vụ

Nguyên tắc của đội: chỉ tự làm thứ tạo ra khác biệt.

| Thành phần | Chốt | Vì sao |
|---|---|---|
| Sổ cái, Safe-to-Spend, dự báo, Affordability | **Tự làm** | Là lõi khác biệt; phải tất định và kiểm được |
| AI gateway, tool, guardrail | **Tự làm** (~300 dòng gateway) | Cần che dữ liệu, chọn mức thẻ, quota theo cách riêng; dịch vụ ngoài thêm một bên xử lý dữ liệu |
| Xác thực | **Giữ code đang có** (epoch, replay, OTP đã tốt) + `@simplewebauthn/server` cho passkey | Đổi sang Clerk/Auth0 phải viết lại phần đang tốt, thêm bên xử lý dữ liệu, tốn phí khi lớn. Lucia đã ngừng làm thư viện 🟡 |
| Email | **Dùng** Gmail (gia cố); Resend khi có tên miền | Security D-SEC-04 |
| OCR | **Dùng** Gemini Flash-Lite, dự phòng Gemini Flash; bỏ Tesseract từ 25/12/2026 vì đọc sai tiếng Việt | ai-design.md §4 |
| Chép lời, đọc to | **Dùng** Groq, Azure Speech F0 | ai-design.md §9 |
| Thanh toán | **Không có**: FinWeave không chuyển tiền | Security §1.3 |
| Cờ tính năng | **Tự làm** bằng một bảng | Các hạng mục còn lại §2 |
| Hàng đợi, lịch | **Tự làm** bằng outbox Postgres + Worker cron | Không thêm Inngest hay Redis |
| Chống bot | **Dùng** Cloudflare Turnstile | Security D-SEC-06 |

## 4. Tầng 3. Công nghệ

| Lớp | Bản B ghi | Chốt | Vì sao đổi |
|---|---|---|---|
| Ngôn ngữ | TypeScript | **TypeScript** (Node chạy trực tiếp, `erasableSyntaxOnly`) | Giữ |
| Backend | ❌ Hono trên Cloudflare Workers | **Fastify 5 trên Node 24**, chạy ở Cloud Run | Code hiện có khoảng 19.000 dòng trên Fastify; OCR bằng Tesseract và các job nặng không chạy được trong giới hạn CPU của Workers; driver `pg` cần TCP; Deploy §3 |
| Hợp đồng API | ❌ `@hono/zod-openapi` sinh OpenAPI từ code | **Viết hợp đồng trước** (OpenAPI 3.1, operation-RPC), validator biên dịch sẵn bằng ajv | api-design.md D-API-01, D-API-03 |
| Frontend | React + Vite + TanStack Router hoặc Next.js; Tailwind + shadcn/ui | **React 19 + Vite + React Router 8 + TanStack Query**; **CSS tự viết theo token** (không Tailwind); **Base UI** cho primitive | Code đang dùng; UXUI §7, Q2 |
| Mobile | PWA bằng `vite-plugin-pwa` | **PWA, service worker tự viết** (~150 dòng) | UXUI §9.3 |
| Tính tiền | ❌ Decimal.js cho mọi phép tính | **`Money` = `bigint` theo đơn vị nhỏ nhất** + mã tiền tệ; số thập phân (lãi suất, khối lượng vàng) dùng `numeric` ở DB và một thư viện decimal chỉ trong engine 🟡 | data-design.md §6; Lớp và đối tượng D-CODE-05 |

## 5. Tầng 4. Dữ liệu và lưu trữ

| Loại | Bản B ghi | Chốt |
|---|---|---|
| DB chính | Neon Postgres, Singapore | **Giữ**, nâng lên Postgres 18 (data-design.md) |
| Truy cập dữ liệu | Drizzle + `drizzle-kit` quản lý migration | **Migration viết bằng SQL là nguồn gốc**; Drizzle chỉ làm query builder, kiểu sinh bằng `drizzle-kit pull` (data-design.md §4) |
| Idempotency, chống bấm đúp | ❌ Upstash Redis, 60 giây | **Bảng trong Postgres, cùng transaction với bút toán** (data-design.md §8). Redis 60 giây không bảo vệ được lần thử lại sau 61 giây và không cùng transaction |
| Cache | ❌ Cloudflare KV cho giá và Live HUD | Giá: bảng Postgres + singleflight. **Không cache số dư** ở bất kỳ đâu (đúng số liệu đứng trước hiệu năng) |
| Phiên | ❌ Cloudflare KV | **Postgres** (`fw_auth.sessions`): KV đồng bộ chậm nên thu hồi phiên bị trễ (Security §5.1) |
| Ảnh chứng từ | R2 | **R2, chỉ khi người dùng bật "lưu chứng từ"**, tự xóa sau 90 ngày; mặc định không lưu ảnh (data-design.md §10) |
| Tìm kiếm | `pg_trgm` / full-text | **Giữ** |
| Vector | pgvector | **`halfvec(768)`**; bộ nhớ của từng người tìm chính xác, không index ANN (data-design.md §12) |
| Giá thị trường | Bảng thường + `updated_at`, stale sau 30 phút | **Giữ**, ở schema `fw_market` |
| Tổ chức | 1 DB nhiều schema hoặc tiền tố | **Nhiều schema theo module** (`fw_auth`, `fw_finance`…) |
| Mã hóa cột | AES-256-GCM bằng Web Crypto ở Workers | **AES-256-GCM ở tầng ứng dụng cho văn bản tự do**, mỗi workspace một khóa (crypto-shredding); số tiền để dạng thường để SQL tính được |

## 6. Tầng 5. Giao tiếp và tích hợp

| Chủ đề | Chốt |
|---|---|
| Kiểu API | **Operation-RPC**: `POST /v2/operations/{operationId}` với envelope chung; client sinh kiểu bằng `openapi-typescript` + hàm `call()` khoảng 50 dòng (không dùng orval) (api-design.md) |
| Realtime | **SSE** cho Trợ lý và tiến độ job (gửi bằng `POST` + `fetch` đọc stream, có `Last-Event-ID`); TanStack Query làm mới khi nhận sự kiện `workspace.changed`. Polling chỉ là dự phòng |
| Việc định kỳ | ❌ Cron 15 phút → **Worker cron mỗi giờ** gọi `/internal/tick`; kiểm uptime mỗi 5 phút không chạm DB (NF D-NF-02, §6.3) |
| Việc nặng | ❌ Inngest → **chạy trong request sinh ra nó** (OCR, có tiến trình), việc dở được nhịp mỗi giờ nhặt lại; outbox trong Postgres cho hiệu ứng phụ |
| Bên thứ ba | Adapter cho mỗi nhà cung cấp (anti-corruption layer); timeout, retry có ngân sách, dự phòng, ngắt mạch (Hành vi §7) |
| AI | ❌ Gemini 2.5 Flash + Groq cho chat → **`gemini-3.8-flash`** (suy luận) và **`gemini-3.5-flash-lite`** (việc nhẹ, OCR); Groq chỉ dùng cho chép lời. Hỏng hết thì mở form nhập tay đã điền sẵn bằng bộ phân tích luật (ai-design.md §4) |
| Giọng nói | VAD trên trình duyệt → Groq Whisper → LLM stream → cắt câu → ❌ `edge-tts` → **Azure Speech F0** (dự phòng: giọng của trình duyệt) (ai-design.md §9) |
| BFF | Pages Functions làm gateway mỏng: kiểm origin, gắn ID token và `X-FW-Edge-Auth`, chuyển tiếp (Deploy §4) |

## 7. Tầng 6. Mạng và kết nối

| Chủ đề | Bản B ghi | Chốt |
|---|---|---|
| Đưa ra internet | Pages + Workers, không cần tunnel | **Pages + Pages Functions → Cloud Run qua HTTPS với IAM**; không tên miền riêng, không tunnel (Deploy §4) |
| Cổng Admin | Route `/admin` hoặc `admin.finweave.app` sau Cloudflare Access + TOTP | **Origin riêng `finweave-admin.pages.dev`** sau Cloudflare Access + mật khẩu + TOTP. Origin riêng để một lỗi XSS ở app người dùng không chạm được Admin (Security D-SEC-08) |
| Backend gọi DB | `@neondatabase/serverless` qua HTTP/WebSocket | **`pg` qua TCP + endpoint pooler** của Neon, TLS kiểm chứng chỉ |
| CORS | Chặt | Không cần CORS: web gọi API cùng origin qua Pages Functions |
| Giới hạn tần suất | 60 lần/phút theo IP | **Theo nhóm operation và theo người dùng** (api-design.md §4.4; Các hạng mục còn lại §1.3); đếm ở Postgres (Security D-SEC-12) |
| Chống DDoS, TLS | Cloudflare | Giữ; thêm IAM để request lạ không tới được Cloud Run |

## 8. Tầng 7. Hạ tầng, bảo mật vận hành

Chi tiết ở `deploy-infrastructure.md` và `security-design.md`. Tóm tắt các điểm đổi:

| Chủ đề | Bản B ghi | Chốt |
|---|---|---|
| Đóng gói | Không cần Docker | **Docker image** cho backend (Cloud Run); `wrangler.toml` cho Worker |
| CI/CD | GitHub Actions, chạy Drizzle migration rồi deploy | GitHub Actions: build một lần → diễn tập migration SQL trên branch Neon → revision ứng viên → chuyển traffic → deploy Pages (Deploy §7) |
| Môi trường | local + prod | local · CI · preview giao diện · ứng viên · production (Deploy §5) |
| Rollback | Một cú click trên Cloudflare | Backend: chuyển traffic về revision cũ (< 1 phút); web: rollback trên Pages; DB: sửa tiến + PITR |
| Xác thực | ❌ Lucia/Arctic + phiên trong KV | Module `identity` hiện có + `@simplewebauthn/server`, phiên trong Postgres (§3.3) |
| Phân quyền | RBAC (user, sandbox_guest, admin_ops) + `WHERE user_id` + RLS | **Giữ**, thêm ma trận chủ thể × tài nguyên tự sinh test (Security §7; test-strategy.md) |
| Secret | `.dev.vars` + Workers Secrets; xoay khóa từ Cổng Admin | Secret Manager (backend) + secret của Pages; **không xoay khóa từ Cổng Admin** (Admin không giữ khóa) (Deploy §8) |
| Mã hóa | TLS 1.3; AES-256 ở đĩa; cột bằng Web Crypto | Giữ; thêm cây khóa, KEK trong Secret Manager, fail closed (Security §8) |
| Audit | Bảng append-only, thu quyền UPDATE/DELETE | Giữ + **chuỗi HMAC neo ra R2 có bucket lock** (Security D-SEC-10) |

## 9. Tầng 9. Mở rộng, sẵn sàng, chịu lỗi

| Chủ đề | Bản B ghi | Chốt |
|---|---|---|
| Mở rộng | Workers tự nhân bản | Cloud Run 0 → 3 instance; giới hạn kết nối DB (Deploy §3.4) |
| SLO | ❌ 99,9% cho sổ cái, 99% cho AI | **99,5%** (NF §4.2; lý do ở Các hạng mục còn lại §1.2) |
| Chịu lỗi | Circuit breaker + Gemini → Groq → regex | Chuỗi dự phòng model của Gemini → bộ phân tích luật + form nhập tay; sổ cái không phụ thuộc AI (ai-design.md §4.2) |
| Backup, DR | ❌ Backup sang D1; PITR 24 giờ; RPO < 1 giờ, RTO < 15 phút | `pg_dump` + age → R2 có bucket lock; **PITR 6 giờ ở gói Free**; RPO ≤ 24 giờ, RTO ≤ 1 ngày (NFR-21). D1 là SQLite, không chứa được RLS, trigger và kiểu của Postgres nên không phải backup (data-design.md) |

## 10. Tầng 10. Quan sát và vận hành

| Chủ đề | Bản B ghi | Chốt |
|---|---|---|
| Log | JSON, Workers Logs hoặc Axiom; `sanitizeLog()` | JSON ra stdout → Cloud Logging (miễn phí 50 GiB/tháng); che dữ liệu theo Security §12.2 (Deploy §11) |
| Lỗi | ❌ Sentry | **Endpoint riêng `/v2/client-errors`**, ẩn danh. Không thêm Sentry để khỏi thêm một bên xử lý dữ liệu (NF §6.3) |
| Uptime | Better Stack hoặc UptimeRobot, 3 phút, `/api/health` chạm DB | **Worker cron mỗi 5 phút** gọi `/health` **không chạm DB** (NF §6.3, D-NF-02) |
| Trace | OpenTelemetry cơ bản | Để sau; khi làm thì lấy mẫu 10%, gửi Grafana Tempo (NF §6.3) |
| Cảnh báo | ❌ Telegram | **Email** với `[P1]`/`[P2]` (NF Q3) |

## 11. Tầng 11. Mã nguồn và quy trình

| Chủ đề | Bản B ghi | Chốt |
|---|---|---|
| Repo | Monorepo pnpm + Turborepo | **pnpm workspace + `packages/`**, giữ tên `finweave-backend`, `finweave-web`; chưa cần Turborepo (Lớp và đối tượng D-CODE-01) |
| Cấu trúc | Theo feature/module | Giữ (§3) |
| Đồng bộ kiểu FE–BE | `@hono/zod-openapi` + orval | Hợp đồng viết trước → `openapi-typescript`; logic dùng chung ở `packages/domain` |
| Nhánh | Trunk-based | Giữ |
| Lint | Biome | Giữ (Lớp và đối tượng Q4) |
| Test | ❌ Vitest cho tất cả, 100% hàm tiền; Playwright 4 kịch bản | `node:test` cho backend, Vitest cho web; property-based (fast-check) + oracle Python + mutation (Stryker ≥ 70%) cho phần tính tiền; **Playwright 10 hành trình** trên backend thật (test-strategy.md) |
| Tài liệu | `ADR.md`, `C4-Architecture.md`, `Runbook.md` | Mỗi ADR một file trong `docs/adr/`; `ARCHITECTURE.md` có sơ đồ C4 bằng Mermaid; runbook theo Deploy §15.2 (bước 6, 7, 12 của lộ trình) |

## 12. Bảng các điểm của bản B được thay

| # | Bản B | Thay bằng | Lý do chính | Chốt ở |
|---|---|---|---|---|
| 1 | Hono + Cloudflare Workers | Fastify + Node 24 + Cloud Run | Code đã có; OCR, job nặng; TCP tới Postgres | Deploy §3 |
| 2 | `@hono/zod-openapi` sinh hợp đồng | Hợp đồng viết trước | Hợp đồng là luật cho cả FE, BE và AI tool | api-design.md |
| 3 | Upstash Redis cho idempotency | Postgres, cùng transaction | Đúng số liệu | data-design.md §8 |
| 4 | Cloudflare KV cho phiên, cache | Postgres; không cache số dư | Thu hồi phiên tức thì; đúng số liệu | Security §5; data-design.md |
| 5 | Inngest | Outbox + chạy trong request + nhịp mỗi giờ | Không thêm bên thứ ba; để DB ngủ | Hành vi §6; NF D-NF-02 |
| 6 | Cron 15 phút | Mỗi giờ | Hạn mức CU-giờ của Neon | NF D-NF-02 |
| 7 | Gemini 2.5 Flash, Groq cho chat | Gemini 3.8 Flash / 3.5 Flash-Lite; Groq chỉ chép lời | Model 2.5 sắp ngừng; một đường AI | ai-design.md §4 |
| 8 | `edge-tts` | Azure Speech F0 | Không chính thức, đã bị chặn một phần | ai-design.md §9.3 |
| 9 | Lucia/Arctic | Module `identity` + `@simplewebauthn/server` | Giữ phần đang tốt | Security §4 |
| 10 | SLO 99,9% | 99,5% | Gói miễn phí không SLA | NF §4.2 |
| 11 | D1 backup, RPO < 1 giờ, RTO < 15 phút | `pg_dump` → R2; RPO 24 giờ, RTO 1 ngày | D1 không phải Postgres | data-design.md; NF §9 |
| 12 | Sentry, Better Stack, Telegram | Endpoint lỗi riêng, Worker cron, email | Ít bên xử lý dữ liệu; đội chọn email | NF §6–§7 |
| 13 | Vitest tất cả, 4 kịch bản E2E | `node:test` + Vitest; 10 hành trình | Giữ bộ chạy đang có | test-strategy.md |
| 14 | Decimal.js cho mọi phép tiền | `bigint` cho tiền | Đơn giản, không sai làm tròn | data-design.md §6 |

## 13. Cần bạn quyết định

Không có câu hỏi mới. Cả 14 điểm thay ở §12 đều dựa trên quyết định đội đã chốt ở các file A. Bạn chỉ cần xác nhận đã đọc bảng §12; điểm nào muốn giữ theo bản B cũ thì nói lại, mình sẽ mở lại file A tương ứng.


---

## 14. Câu trả lời của đội (29/11/2026)

Đội xác nhận bảng §12: cả 14 điểm của bản B cũ được thay theo các file A đã chốt.

---

## Phụ lục B. Bản brainstorm gốc (giữ nguyên để đối chiếu)

<details>
<summary>Mở để xem bản gốc trước ngày 29/11/2026</summary>

#### **Tầng 0 — Động lực kiến trúc (xác định trước khi chọn công nghệ)**

* **Thuộc tính chất lượng ưu tiên:**   
1. bảo mật  
2. độ đúng của dữ liệu  
3. hiệu năng (Web và các tính năng cũng như AI không nên quá chậm trừ khi bắt buộc) (100ms – 1 giây hoặc 1 giây – 3 giây  
   Ngoại lệ đặc thù cho tính năng AI  
   Các mô hình AI (như LLM tạo văn bản, tạo ảnh, phân tích dữ liệu lớn) tốn nhiều tài nguyên tính toán nên khó đạt mức dưới 1 giây. Do đó, thước đo của AI được chia làm 2 phần:  
   \- TTFT (Time To First Token \- Thời gian ra chữ đầu tiên): Bắt buộc phải dưới 1 – 1.5 giây. Chỉ cần thấy AI bắt đầu gõ chữ, người dùng sẽ sẵn sàng chờ thêm.  
   \- Tổng thời gian hoàn thành: Có thể kéo dài 5 – 30 giây (với tác vụ phức tạp như tạo báo cáo, xuất ảnh/video) nhưng bắt buộc phải chạy ngầm (Background job) hoặc hiển thị tiến trình rõ ràng.  
4.  chi phí (Free)

* **Ràng buộc:** Ngân sách free

việc nắm rõ các ràng buộc pháp lý về dữ liệu tại Việt Nam (đặc biệt là **Luật Bảo vệ dữ liệu cá nhân 2025 số 91/2025/QH15** và **Nghị định 356/2025/NĐ-CP** có hiệu lực từ **01/01/2026**, thay thế cho Nghị định 13/2023/NĐ-CP) không chỉ giúp bạn tránh rủi ro pháp lý mà còn là **vũ khí ghi điểm tuyệt đối** trước ban giám khảo 

Theo pháp luật Việt Nam, thông tin về tài khoản ngân hàng, lịch sử giao dịch, thu nhập, tài sản của cá nhân được xếp vào nhóm **Dữ liệu cá nhân nhạy cảm** (mức độ bảo vệ cao nhất, ngang với dữ liệu sức khỏe hay sinh trắc học). 

Không được mặc định đồng ý (Opt-in bắt buộc)

Quyền "được lãng quên" & Xóa dữ liệu trong 72 giờ

Xử lý dữ liệu tự động (AI / Profiling) phải được thông báo và có quyền từ chối

Phân quyền & Chống xem trộm nội bộ: Quản trị viên hệ thống (Admin) không được phép truy cập trái phép vào nội dung giao dịch chi tiết của người dùng. 

Trường hợp B: Kiến trúc "Lai" (Hybrid) tối ưu cho FinWeave

Để cân bằng giữa chi phí, tốc độ và pháp lý, nhóm có thể áp dụng mô hình sau:

1\. Lớp che giấu định danh (PII Masking): Mã hóa thông tin cá nhân (tên, SĐT, tài khoản) bằng AES-256 tại Backend trước khi gửi sang các API AI ngoại (Gemini/Groq). Khi dữ liệu đã được phi định danh, nó không còn bị xem là dữ liệu cá nhân nhạy cảm trong quá trình phân tích.

2\. Vị trí lưu trữ Database (Neon / Supabase):

	• Giai đoạn Demo/MVP: Đặt tại Singapore (ap-southeast-1) để đạt độ trễ thấp (\~30ms) và tận dụng gói miễn phí.

	• Giai đoạn thương mại hóa: Dùng chuẩn PostgreSQL nên dễ dàng di chuyển toàn bộ Database về các nhà cung cấp Cloud trong nước (Viettel, FPT, VNPT, VNG Cloud) với chi phí thấp, hoàn toàn loại bỏ thủ tục chuyển dữ liệu xuyên biên giới 

Tuân thủ pháp luật: Thiết kế dựa trên Luật Bảo vệ dữ liệu cá nhân 2025 (số 91/2025/QH15) và Nghị định 356/2025/NĐ-CP, áp dụng cơ chế Opt-in, phân tách quyền AI và quyền xóa dữ liệu.

* **Chỉ tiêu đo được:??? i don’t know**

#### **Tầng 1 — Kiểu kiến trúc tổng thể**

* **Cách đóng khối:** modular monolith.  
* **Cấu trúc bên trong:** Layered \+ CQRS nhẹ, Vertical Slice \+ Clean/Hexagonal, Hexagonal nhưng bỏ bớt boilerplate. (Linh hoạt)  
* **Mô hình xử lý:** đồng bộ (request–response), bất đồng bộ (event-driven). hybird  
* **Loại client:** PWA (Progressive Web App) 

#### **Tầng 2 — Phân rã hệ thống**

* **Chia module theo nghiệp vụ**: Bạn chi giúp tooi bạn chia theo **tính năng nghiệp vụ thực tế** của ứng dụng. Với app .  
* **Ranh giới giữa các module:** module nào sở hữu bảng nào; các module gọi nhau qua interface hay qua event; tránh phụ thuộc vòng. (Bạn giúp tôi quyết định nha)  
* **Tách theo mức đặc quyền:** user plane và admin plane (FinWeave tách thành hai profile `user`/`ops`).  
  Dữ liệu nhạy cảm vs Dữ liệu công khai  
* Hạn chế quyền của AI  
* **Tự làm hay dùng dịch vụ (build vs buy):** auth, email, OCR, thanh toán. (Bạn giúp tôi Ở giai đoạn đầu, nguồn lực có hạn, bạn chỉ nên **tự code (Build)** những gì tạo ra giá trị cốt lõi khác biệt của sản phẩm, còn lại hãy **dùng dịch vụ có sẵn (Buy / Open-source)** )

#### **Tầng 3 — Công nghệ (tech stack)**

* **Ngôn ngữ Backend & Frontend:** **TypeScript** (100% đồng nhất từ đầu đến cuối).  
  * *Lý do:* AI sinh code chính xác nhất, chia sẻ chung định nghĩa kiểu dữ liệu (Types/Zod Schemas) giữa FE và BE mà không cần viết lại.  
* **Framework Backend:** **Hono** (@hono/zod-openapi).  
  * *Lý do:* Sinh ra dành riêng cho Cloudflare Workers, siêu nhẹ (\~14KB), tích hợp sẵn tính năng tự xuất tài liệu Swagger/OpenAPI cho AI bên Frontend đọc.  
* **Runtime JS:** **Cloudflare Workers Runtime (workerd)** ở môi trường chạy thật (Prod) và **Node.js / Bun** ở máy cá nhân khi dev.  
* **Frontend:** **React \+ Next.js** (hoặc **React \+ Vite 8 \+ TanStack Router** nếu muốn tối ưu 100% cho Cloudflare Pages tĩnh) kèm **Tailwind CSS \+ shadcn/ui**.  
  * *Mẹo chọn giữa Next.js và Vite:* Nếu tách riêng Backend là **Hono** rồi, thì Frontend dùng **React \+ Vite \+ TanStack Router** sẽ nhẹ hơn, build nhanh gấp 5 lần và chạy mượt hơn trên Cloudflare Pages so với Next.js.  
* **Mobile:** **PWA (Progressive Web App)** với vite-plugin-pwa. Cài thẳng ra màn hình chính điện thoại, có thanh điều hướng dưới 5 mục như thiết kế.  
* **Thư viện tính toán tài chính:** **Decimal.js** (bắt buộc dùng cho mọi phép cộng/trừ/nhân/chia tiền tệ, lãi kép, hàm PMT).

**Tầng 4 — Dữ liệu và lưu trữ**

* **Loại DB chính & Managed Host:** **PostgreSQL (trên Neon Free Tier)** — chọn Region **Singapore (ap-southeast-1)**.  
  * *Lý do:* Đảm bảo chuẩn **ACID** cho Sổ cái kép và có tính năng **Database Branching** (nhân bản dữ liệu trong 1 giây) để phục vụ **Menu Demo / Sandbox một chạm** cho giám khảo.  
    Cold Start của Neon Free Tier & Quản lý Connection. Neon Free Tier có cơ chế **tự động ngủ đông (Scale to Zero)** sau 5 phút không có truy vấn để tiết kiệm giờ compute (giới hạn 100 CU-hours/tháng trên gói Free): **Hệ quả:** Request đầu tiên sau khi DB ngủ đông sẽ bị chậm khoảng **0.5 – 1.5 giây** (Cold Start). Cách khắc phục: Bật **Connection Pooling** của Neon (thêm \-pooler vào chuỗi kết nối) để tránh tràn giới hạn kết nối khi nhiều request ập tới cùng lúc. Trên giao diện PWA, nhớ làm hiệu ứng **Loading Skeleton** mượt mà và set timeout gọi API tối thiểu 10–15 giây để không bị báo lỗi mạng giả khi DB đang thức dậy.  
* **Các loại dữ liệu đặc thù:**  
  * *Giá thị trường (Vàng PNJ/BTMC, Cổ phiếu VNDirect):* Lưu vào bảng quan hệ bình thường trong Postgres (kèm cột updated\_at để đánh dấu trạng thái "stale" nếu quá 30 phút chưa cập nhật). Không cần TimescaleDB.  
  * *Ảnh hóa đơn OCR & Chứng từ:* **Cloudflare R2** (Free 10GB, miễn phí băng thông tải ảnh).  
  * *Cache & Chống bấm đúp (Idempotency):* **Upstash Redis** (Free 10.000 lệnh/ngày).  
  * *Tìm kiếm giao dịch:* Dùng trực tiếp **pg\_trgm / Full-Text Search** có sẵn trong PostgreSQL (không cần Meilisearch).  
  * *Vector cho AI (Semantic Cache):* Bật extension **pgvector** có sẵn trong Neon.  
  * Vân vân bạn suy nghĩ và liệt kê thêm rồi báo tôi nếu có, rồi cái gì cần tôi làm rõ thì hỏi  
* **Cách truy cập dữ liệu:** **Drizzle ORM** \+ **drizzle-kit** (để quản lý Migration).  
  * *Lý do:* Nhẹ nhất, chạy được trên Cloudflare Workers (Prisma hay bị lỗi hoặc nặng trên Edge), cú pháp gần như SQL thuần giúp AI viết truy vấn tính toán số liệu lệch 0₫.

* **Tính nhất quán (Consistency): Cực kỳ quan trọng nếu các tính năng nhập tay, nhập OCR rồi nhập qua chat với AI, rồi người dùng tự nhập nhầm các thứ thì cũng rách việc**  
  Dùng **Idempotency Key** (lưu trong Redis 60 giây) để chống việc user bấm đúp làm ghi trùng giao dịch.  
* **Tổ chức & Vòng đời dữ liệu:**  
  * **1 Database nhiều Schema** (hoặc phân tách rõ tiền tố bảng theo 9 phân hệ: auth\_, ledger\_, plan\_, ai\_, admin\_).  
  * **Mã hóa cột nhạy cảm:** Dùng thuật toán **AES-256-GCM** (qua Web Crypto API chuẩn của Cloudflare Workers) mã hóa số tài khoản ngân hàng, ghi chú nhạy cảm trước khi lưu DB; che PII trước khi gửi sang AI; hỗ trợ xóa cứng (Hard Delete) toàn bộ dữ liệu user theo yêu cầu Nghị định 356/2025.

#### **Tầng 5 — Giao tiếp và tích hợp**

* **Kiểu API:** **REST \+ OpenAPI 3.1** (dùng @hono/zod-openapi để tự sinh file openapi.json, kết hợp orval ở Frontend để tự gen code gọi API chuẩn kiểu dữ liệu).  
* **Realtime:**  
  * **SSE (Server-Sent Events / Streaming):** Dùng cho khung chat trợ lý AI /ai.  
  * **Smart Polling có điều kiện (TanStack Query):** Tự động hỏi lại trạng thái mỗi 2 giây *chỉ khi* có hóa đơn OCR hoặc Plan 5 năm đang chạy ngầm.  
  * **Giá vàng/cổ phiếu:** Không cần đẩy Realtime từng giây; lấy từ Cache khi user tải trang Dashboard.  
* **Xử lý bất đồng bộ (Chạy ngầm & Cron):**  
  * **Cron Job (Kéo giá vàng/cổ phiếu & Bản tin tuần):** Dùng **Cloudflare Cron Triggers** tích hợp sẵn trong Hono Worker (chạy mỗi 15 phút).  
  * **Background Jobs nặng (OCR hóa đơn dài, Import CSV, AI Agent dựng Plan 5 năm, Radar 7 mô hình):** Dùng **Inngest** (gói Free 50.000 lượt chạy/tháng) để né hoàn toàn giới hạn 10ms CPU của Cloudflare Workers Free Tier.  
* **Tích hợp bên thứ ba & AI/LLM:**  
  * **Adapter Pattern:** Viết lớp bọc riêng (IAiProvider, IMarketDataProvider) để dễ thay đổi nhà cung cấp.  
  * **AI Routing & Fallback:** Dùng **Google Gemini 2.5 Flash** (OCR, Agent JSON Schema, Search Grounding) \+ **Groq** (Chat siêu tốc, Voice Whisper, Fallback tự động khi Gemini lỗi/chạm Rate Limit).  
  * **Chống lỗi:** Thiết lập timeout 8 giây cho các API phụ (giá vàng/chứng khoán), nếu lỗi thì giữ giá cũ và bật cờ "stale".  
* **Lớp trung gian nếu cần:** API gateway hoặc BFF (backend-for-frontend).  
* **Thu âm & Phát hiện giọng nói (Client-side):** Web Audio API (MediaRecorder) \+ @ricky0123/vad-web (Voice Activity Detection chạy trên trình duyệt).  
* **Speech-to-Text (STT):** Groq API sử dụng model whisper-large-v3-turbo (Free Tier, tốc độ \~0.3s, nhận diện tốt thanh điệu & phương ngữ tiếng Việt).  
* **LLM (Bộ não xử lý):**  
* **Text-to-Speech (TTS):** Thư viện edge-tts (qua API route Node.js/Python) sử dụng giọng đọc Microsoft Neural tiếng Việt (vi-VN-HoaiMyNeural hoặc vi-VN-NamMinhNeural), hoàn toàn miễn phí.

#### **Tầng 6 — Mạng và kết nối**

* **Ingress (Đưa dịch vụ ra Internet):**  
  * **Cloudflare Pages** (cho Frontend) \+ **Cloudflare Workers** (cho Backend) gắn vào tên miền riêng (hoặc subdomain miễn phí .pages.dev / .workers.dev). **Không cần Cloudflare Tunnel** nữa vì toàn bộ đã chạy 24/24 trên mây Cloudflare (tắt máy tính cá nhân web vẫn sống).  
* **Truy cập quản trị (Cổng Admin):**  
  * Thay vì chạy cục bộ ở 127.0.0.1:4183, triển khai Cổng Admin thành một route riêng (ví dụ admin.finweave.app hoặc /admin) và bọc bên ngoài bằng **Cloudflare Access (Zero Trust — Free cho 50 user)**. Chỉ những email trong danh sách cho phép mới nhận được mã OTP từ Cloudflare để mở trang Admin, kết hợp thêm lớp đăng nhập **TOTP** bên trong ứng dụng.  
* **Kết nối giữa các service & Egress:**  
  * Workers gọi tới Neon (qua @neondatabase/serverless sử dụng giao thức HTTP/WebSocket, không cần mở cổng TCP truyền thống) và gọi trực tiếp ra các API của Gemini, Groq, VNDirect, PNJ qua HTTPS.  
* **Bảo mật tầng mạng (Tích hợp sẵn trên Cloudflare Free):**  
  * Tự động có **DNS**, chứng chỉ **TLS/HTTPS**, **CDN toàn cầu**, **chống DDoS cơ bản**, cấu hình **CORS** chặt chẽ (chỉ cho phép domain của FinWeave gọi API Backend) và **Rate Limiting** (chặn IP spam API quá 60 lần/phút).

#### **Tầng 7 — Hạ tầng và triển khai**

* **Chạy ở đâu & Region:**  
  * **Frontend & Backend:** Chạy trên mạng lưới Edge toàn cầu của **Cloudflare** (tự động định tuyến về nút mạng tại Hà Nội / TP.HCM).  
  * **Database:** Đặt tại **Singapore (ap-southeast-1)** trên Neon (độ trễ về Việt Nam \~30ms; sẵn sàng xuất SQL chuyển về Cloud Việt Nam khi thương mại hóa).  
* **Đóng gói & IaC:**  
  * **Không cần Docker hay Kubernetes.** Toàn bộ cấu hình hạ tầng của Cloudflare (Workers, R2, KV, Cron Triggers) được quản lý bằng code qua file **wrangler.toml** duy nhất.  
* **CI/CD (Tự động hóa triển khai):**  
  * Dùng **GitHub Actions** (miễn phí 2.000 phút/tháng): Mỗi khi push code lên GitHub \-\> Tự động chạy kiểm tra kiểu TypeScript (tsc) \-\> Chạy test logic Sổ cái kép \-\> Chạy Drizzle Migration lên Neon \-\> Tự động deploy lên Cloudflare Pages & Workers bằng lệnh wrangler deploy.  
* **Môi trường & Phát hành:**  
  * Chia 2 môi trường chính: **local** (chạy trên máy dev với wrangler dev \+ nhánh DB dev trên Neon) và **prod** (chạy thật cho người dùng và giám khảo).  
  * **Rollback:** Cloudflare Pages và Workers lưu lại lịch sử mọi bản deploy; nếu bản mới bị lỗi, chỉ cần **1 cú click** trên giao diện Cloudflare là quay ngược về bản chạy ổn định trước đó trong 2 giây.  
* **Xác thực (Authentication): Tự xây với thư viện Lucia / Arctic \+ @simplewebauthn/server (Lưu Session Cookie HttpOnly).**  
  * *Tại sao tự xây nhẹ thay vì dùng Clerk/Auth0?* Clerk/Auth0 tính phí cao khi mở rộng và khó tùy biến sâu luồng **OTP 6 số \+ Passkey \+ Chế độ Sandbox một chạm** cho giám khảo. Tự quản lý Session ID lưu trong **Cloudflare KV** (kèm cookie HttpOnly, Secure, SameSite=Lax) giúp kiểm tra đăng nhập chỉ mất **5ms** ngay tại Edge và hỗ trợ tính năng **Quản lý phiên (đăng xuất từ xa)** ở Mục 2 cực dễ.  
  * *MFA:* Dùng thư viện otpauth cho TOTP của Admin và @simplewebauthn/server cho Passkey của người dùng.  
* **Phân quyền (Authorization): RBAC kết hợp Application-level Tenant Isolation (và Postgres RLS lớp 2).**  
  * *RBAC:* Phân rõ 3 vai trò (user, sandbox\_guest, admin\_ops).  
  * *Bảo vệ dữ liệu user:* Mọi câu truy vấn Drizzle ORM bắt buộc phải kèm điều kiện WHERE user\_id \= currentUserId ở tầng Service, kết hợp thêm **Row-Level Security (RLS)** của PostgreSQL làm lớp khóa dự phòng để đảm bảo người dùng A không bao giờ đọc nhầm sổ cái của người dùng B.  
* **Quản lý Secret: File .dev.vars (Local) \+ Cloudflare Workers Secrets (Prod).**  
  * *Lý do:* Không cần cài thêm Vault hay Doppler. Cloudflare mã hóa toàn bộ biến môi trường (API Key Gemini, Groq, DB URL, Khóa mã hóa AES) ngay trong hạ tầng Workers. Hỗ trợ xoay vòng key (Key Rotation) trực tiếp từ Cổng Admin hoặc CLI.  
* **Mã hóa (Encryption):**  
  * *Khi truyền (In-transit):* Bắt buộc **TLS 1.3** (Cloudflare cấp miễn phí).  
  * *Khi lưu (At-rest):* Neon và Cloudflare R2 mặc định mã hóa ổ đĩa chuẩn AES-256.  
  * *Mã hóa cấp cột (Column-level):* Dùng **Web Crypto API (AES-256-GCM)** tích hợp sẵn trong Workers để mã hóa số tài khoản ngân hàng, nội dung nhạy cảm trước khi ghi vào Postgres (Master Key lưu ở Cloudflare Secret).  
* **Phòng thủ & Truy vết (Defense & Audit):**  
  * *Phòng thủ:* Cloudflare WAF (Free) \+ Rate Limiter (dùng Cloudflare KV/Upstash chặn spam) \+ Anti-CSRF Token \+ **Idempotency Key** (chống replay/bấm đúp giao dịch tiền). Giữ nguyên thiết kế xuất sắc của nhóm: **tách 2 DB User trên Neon** (finweave\_app chỉ có quyền CRUD dữ liệu user; finweave\_ops chỉ đọc được metadata hệ thống, tuyệt đối không có quyền SELECT trên bảng giao dịch hay số dư).  
  * *Truy vết:* Bảng audit\_logs thiết kế theo nguyên tắc **Append-only** (thu hồi quyền UPDATE và DELETE của finweave\_app trên bảng này ở mức Database) để không ai có thể sửa xóa nhật ký hoạt động của AI và Admin.

Tầng 9 — Mở rộng, Sẵn sàng và Chịu lỗi (Scalability, HA & Resilience)

* **Mở rộng (Scaling) & Connection Pooling:**  
  * *Scale ngang vô hạn:* Cloudflare Workers tự động nhân bản (Stateless) theo lượng truy cập, Session lưu tập trung ở **Cloudflare KV**.  
  * *Connection Pooling:* Dùng driver **@neondatabase/serverless** (giao tiếp qua HTTP/WebSocket) kết hợp **PgBouncer** tích hợp sẵn trên Neon để tránh lỗi cạn kiệt kết nối Database khi có nhiều request đồng thời.  
* **Chiến lược Cache:**  
  * *CDN Cache:* Cache tài nguyên tĩnh của Frontend trên Cloudflare Pages.  
  * *Edge Cache (Cloudflare KV):* Cache **giá vàng PNJ/BTMC, cổ phiếu VNDirect** (TTL 15 phút) và các chỉ số **Live HUD** của user.  
  * *Cache Invalidation:* Khi user vừa thêm/sửa/xóa một giao dịch trong Sổ cái \-\> Backend xóa ngay khóa cache Live HUD của user đó để số dư cập nhật tức thì.  
* **Sẵn sàng & Chịu lỗi (HA & Fault Tolerance):**  
  * *Mục tiêu SLO:* **99.9% Uptime** cho lõi Sổ cái & Dashboard; **99% Uptime** cho tính năng AI.  
  * *Chịu lỗi (Graceful Degradation):* Áp dụng mẫu **Circuit Breaker \+ Fallback**. Nếu API Gemini lỗi hoặc timeout quá 8 giây \-\> tự động chuyển sang Groq \-\> nếu cả 2 lỗi, chuyển về **Rule-based Regex** mở sẵn form nhập tay (đảm bảo phần Sổ cái kép và nhập tay hoạt động 100% độc lập, không bao giờ chết theo AI). Nếu API giá vàng lỗi \-\> giữ nguyên giá cũ trong KV và gắn nhãn "stale".  
* **Backup & Khôi phục thảm họa (DR):**  
  * *Chiến lược:* Giữ nguyên cơ chế **diễn tập backup định kỳ sang Cloudflare D1** (SQLite tại Edge) kết hợp **Point-in-Time Recovery (PITR)** của Neon (gói Free hỗ trợ quay ngược thời gian dữ liệu 24 giờ qua) và xuất bản sao lưu mã hóa định kỳ sang **Cloudflare R2** (Off-site). Đạt mức **RPO \< 1 giờ, RTO \< 15 phút**.

Tầng 10 — Quan sát và Vận hành (Observability & Ops)

Không nên tự dựng Prometheus, Grafana hay ELK vì cực kỳ nặng và tốn tiền thuê VPS. Hãy dùng bộ công cụ **Serverless Observability miễn phí**:

* **Log có cấu trúc & Che PII:** Xuất log định dạng **JSON** qua console.log trong Workers, tích hợp **Cloudflare Workers Logs (Free)** hoặc đẩy về **Axiom / Better Stack (Gói Free 3GB/tháng)**. Bắt buộc chạy qua hàm sanitizeLog() trước khi ghi log để tự động thay thế số tiền, email, số tài khoản thành \[REDACTED\].  
* **Lỗi & Uptime Monitoring:**  
  * **Sentry (Gói Developer Free):** Bắt toàn bộ lỗi Exception ở cả Frontend React lẫn Backend Hono (kèm dấu vết dòng code bị lỗi để gửi thẳng cho AI Coding sửa).  
  * **Better Stack hoặc UptimeRobot (Free):** Ping endpoint /api/health (kiểm tra kết nối Neon \+ KV \+ R2) mỗi 3 phút.  
* **Tracing & Cảnh báo:**  
  * Dùng **OpenTelemetry (@microlabs/otel-cf-workers)** ở mức cơ bản để đo độ trễ từng bước (SQL mất bao nhiêu ms, Gemini mất bao nhiêu ms) và hiển thị trực tiếp lên biểu đồ sức khỏe hệ thống ở **Cổng Admin (Mục 9\)**.  
  * **Kênh cảnh báo:** Bắn cảnh báo tức thì qua **Telegram Bot API** (miễn phí 100%, dễ code nhất) khi tỷ lệ lỗi 5xx vượt 5% hoặc khi nguồn giá vàng/cổ phiếu bị "stale" quá 1 tiếng.

Tầng 11 — Tổ chức mã nguồn và Quy trình (Codebase & DevOps)

* **Tổ chức Repo: Monorepo dùng pnpm workspaces \+ Turborepo.**  
  * *Lý do:* Cực kỳ thân thiện với AI Coding (AI nhìn thấy toàn bộ cả Backend, Frontend và Shared Types trong cùng một cửa sổ làm việc nên không bao giờ viết lệch dữ liệu giữa 2 đầu).  
* **Cấu trúc thư mục: Chia theo Feature / Module (Modular Monolith).**

* **Đồng bộ kiểu dữ liệu FE–BE:** Dùng **@hono/zod-openapi** ở Backend để xuất file openapi.json \-\> dùng **orval** (hoặc openapi-typescript) tự động sinh ra toàn bộ React Query hooks cho Frontend. Hai bên khớp nhau 100%, không bao giờ sai tên trường.  
* **Quy trình phát triển & Tài liệu:**  
  * *Branching:* **Trunk-based Development** (nhánh main luôn ổn định để deploy Prod, tạo các nhánh ngắn feat/ten-tinh-nang để AI code xong rồi merge ngay).  
  * *Lint & Test:* Dùng **Biome** (thay thế cả ESLint \+ Prettier, chạy nhanh gấp 30 lần) và **Vitest** (bắt buộc viết Unit Test 100% cho các hàm tính Sổ cái kép, lãi kép, hàm PMT và che PII).

Test   
**Vitest (Unit Test):** Phủ kín 100% các hàm **tính toán tiền tệ (Decimal.js, PMT), logic Sổ cái kép (Nợ \= Có), và hàm che dữ liệu nhạy cảm (PII Masking)**.

* **Vitest (Integration Test):** Test các quy tắc bảo mật phân quyền (đảm bảo User A không đọc được dữ liệu User B, Admin không đọc được giao dịch User).  
* **Playwright (E2E Test):** Viết đúng **4 kịch bản vàng (Happy Paths)** mà giám khảo chắc chắn sẽ bấm thử:  
  * *Kịch bản 1:* Vào Landing Page \-\> Bấm **Sandbox 1 chạm** \-\> Vào thẳng Dashboard thấy dữ liệu demo.  
  * *Kịch bản 2:* Nhập tay 1 giao dịch thu/chi \-\> Số dư và biểu đồ Dashboard tự động cập nhật.  
  * *Kịch bản 3:* Chat với AI ghi chép \-\> Hiện bản xem trước \-\> Bấm Xác nhận \-\> Bấm Hoàn tác (Undo).  
  * *Kịch bản 4:* Bật chế độ **Ẩn số liệu** \-\> Toàn bộ số tiền biến thành ••••

  * *Tài liệu đi thi:* Lưu sẵn 3 file Markdown trong thư mục docs/: **ADR.md** (chính là bản quyết định kiến trúc từ Tầng 3–11 này), **C4-Architecture.md** (vẽ bằng cú pháp Mermaid), và **Runbook.md** (quy trình xử lý khi AI sập hoặc khôi phục dữ liệu từ D1).



</details>
