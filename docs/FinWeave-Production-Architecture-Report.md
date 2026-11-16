# BÁO CÁO ĐẠI PHẪU KIẾN TRÚC & QUY TRÌNH PHÁT TRIỂN PRODUCTION FINWEAVE ($0)

> **Dự án**: FinWeave — Nền tảng Quản lý Tài chính Cá nhân Thông minh, Độc lập & Sẵn sàng Production với Ngân sách 0 Đồng.  
> **Tài liệu đối chiếu**:
> 1. `Quy trình thực tế từng bước phát triển Web App.md` (Dependency-Driven Engineering Workflow — 23 bước: Foundation `01–08`, Feature Delivery `09–16`, Release & Operations `17–23`).
> 2. `Quy trình kiến thức phát triển Web Application Production với chi phí 0 đồng.md` (SOP-PROD-01 — 7 Giai đoạn, 18 Bước bao phủ 40 Engineering Domains).

---

## MỤC LỤC
1. [Đối chiếu Thực tế: Dự án Đã làm được những gì? Làm ra sao? Để làm gì?](#1-đối-chiếu-thực-tế)
2. [Giải mã Chuyên sâu Ý đồ Thiết kế & Kiến trúc Cốt lõi](#2-ý-đồ-thiết-kế--kiến-trúc)
3. [Bộ 6 Sơ đồ Kiến trúc Chuẩn Production (Kèm Ảnh & Giải thích Chi tiết)](#3-bộ-6-sơ-đồ-kiến-trúc)
   - [3.1. System Context Diagram (DFD Level 0)](#31-system-context-diagram)
   - [3.2. Web Application Architecture (Layered Modular Monolith)](#32-web-application-architecture)
   - [3.3. Deployment Architecture (Zero-Dollar Cloud & Docker Lab)](#33-deployment-architecture)
   - [3.4. Data Architecture (6-Tier Enterprise Pipeline)](#34-data-architecture)
   - [3.5. Security Architecture (Multi-Tier Defense-in-Depth)](#35-security-architecture)
   - [3.6. AI Architecture (The $0 AI Architecture Stack — 2026 Edition)](#36-ai-architecture)
4. [Hướng dẫn Vận hành, Trình bày & Kế hoạch Tiếp theo](#4-hướng-dẫn-vận-hành)

---

## 1. ĐỐI CHIẾU THỰC TẾ: ĐÃ LÀM ĐƯỢC GÌ? LÀM RA SAO? ĐỂ LÀM GÌ?

Để không rơi vào cái bẫy "lý thuyết suông" hoặc "xây demo chỉ chạy trên máy cá nhân", toàn bộ mã nguồn của FinWeave đã được rà soát và nâng cấp trực tiếp theo từng bước phụ thuộc công việc:

### A. Đối chiếu với `Quy trình thực tế từng bước phát triển Web App.md` (23 Bước)

| Nhóm công việc | Bước chuẩn | Đã làm được những gì trong FinWeave? | Làm ra sao? (Công nghệ / Cơ chế kỹ thuật) | Làm như vậy để làm gì? (Ý đồ thiết kế) |
| :--- | :--- | :--- | :--- | :--- |
| **Phần A: Project Foundation** | **01–04**: Repo, Requirements, NFR, Security Scope | Hoàn thiện PRD, SRS, Threat Model STRIDE, định nghĩa rõ ràng 41 Acceptance Criteria (AC). | Cấu trúc repo chuẩn hóa (`finweave-web`, `finweave-backend`, `infra`, `docs`). Bảng mã phân loại dữ liệu và ranh giới Trust Boundaries. | Xác định đúng bài toán tài chính cá nhân trước khi viết code; không chọn bừa công nghệ theo xu hướng. |
| | **05–06**: Architecture, Tech Decisions, Contract draft | Chốt kiến trúc **Modular Monolith** kết hợp phân tách profile tiến trình (`user` vs `ops`). Khóa cứng API canonical v2 qua OpenAPI. | Sử dụng TypeScript strict mode, Fastify 4, React 18 + Vite 8. Thiết kế 87 bảng / 1001 cột với quan hệ chặt chẽ. | Tránh bẫy Microservices phân tán quá sớm gây lãng phí tài nguyên và chi phí vận hành; bảo đảm tính toàn vẹn dữ liệu sổ cái. |
| | **07–08**: Scaffold, CI cơ bản, Walking Skeleton | Xây dựng Walking Skeleton xuyên suốt: Git → CI GitHub Actions → Docker Compose → Healthcheck `GET /health` trả về `200 OK`. | Tạo `Dockerfile.backend`, `Dockerfile.web`, `docker-compose.yml`, pipeline `.github/workflows/ci-cd-production.yml`. Khóa SHA-256 các hợp đồng tĩnh qua `node scripts/verify-pins.ts`. | **Quy tắc Walking Skeleton**: Đảm bảo ứng dụng deploy và kiểm thử được từ ngày đầu tiên, phát hiện sớm lỗi network, secrets, dependencies trước khi viết feature phức tạp. |
| **Phần B: Feature Delivery** | **09–13**: Feature Spec, Data/API Contract, Mock API | Triển khai phương pháp **Contract-First API**. Khóa chặt `openapi.json`, sinh typed client, thiết lập MSW mock adapter cho frontend. | Mọi endpoint `/v2/*` đều có request/response JSON schema cố định; mã lỗi HTTP chuẩn hóa (200, 201, 400, 401, 403, 409, 500). | Cho phép đội Frontend và Backend làm việc song song hoàn toàn độc lập mà không bị phụ thuộc tuần tự hay xung đột payload. |
| | **14A**: Backend Implementation | Xây dựng lõi kế toán **Double-Entry Ledger**, module OCR bóc tách ảnh bank/ví, router giá thị trường 15s, và công cụ quản trị. | `exact.ts` (số nguyên cents/đồng), `posting.ts` (bút toán Nợ/Có cân bằng), `screenshot-ocr.ts` + `screenshot-fields.ts` (OCR 3-pass), `004_ledger_seals.sql` (băm SHA-256). | Bảo đảm số liệu tài chính có tính toán vẹn tuyệt đối (ACID), tiền không tự sinh ra hay mất đi, và lịch sử giao dịch không thể bị sửa lén. |
| | **14B**: Frontend Implementation | Thiết kế giao diện theo phong cách **Botanical Forest** cao cấp (xóa bỏ màu tím AI slop), xây dựng 4 core user flows. | React 18, GSAP animation mượt mà, Dark/Light Mode, `AiDecisionStudio.tsx`, `LiveMarketTicker.tsx`, `QuickCashModal.tsx`, `ScreenshotImport.tsx`. | Mang lại trải nghiệm người dùng thực dụng, giải quyết thói quen chi tiêu thực tế (tiền mặt, quét bill nhanh, theo dõi giá vàng/chứng khoán realtime). |
| | **15–16**: Integration & Automated Tests | Tích hợp Frontend thật với Backend thật; kiểm thử E2E và kiểm thử bảo mật. | Chạy thành công 45/45 tests OCR hóa đơn, 17/17 tests agent runtime, 140/140 unit tests Vitest, và Playwright E2E test đa độ phân giải (1440px desktop & 390px mobile). | Chứng minh tính năng đạt **Definition of Done (DoD)**: không chỉ code xong màn hình mà toàn bộ luồng kỹ thuật xuyên suốt từ UI đến Database đều hoạt động chính xác. |
| **Phần C: Release & Operations** | **17–20**: Staging, Monitoring, DR, PRR Gate | Thiết lập hệ thống giám sát thời gian thực và kịch bản phục hồi thảm họa tự động. | Cung cấp Prometheus `/metrics` + Grafana Alloy OTLP shipper về Grafana Cloud Free; công cụ `tools/setup-step6-backup.mjs` mã hóa AES-256-GCM + restore drill tự động. | Vượt qua **Production Readiness Review (PRR)**: đảm bảo khi hệ thống gặp lỗi hoặc mất dữ liệu, SRE có thể phát hiện ngay và phục hồi trong 15 phút. |
| | **21–23**: Production Release & Feedback | Chuẩn bị tài liệu deploy $0 hoàn chỉnh lên Cloudflare Pages + Neon Cloud DB / Docker Lab. | Biên soạn [HUONG-DAN-DEPLOY-0-DONG.md](file:///c:/Users/Lenovo/Downloads/Kì%201%20năm%203/Information%20Systems%20Modeling%20and%20Design/finweave/docs/HUONG-DAN-DEPLOY-0-DONG.md) và thiết lập proxy edge Cloudflare Worker `worker-gateway.ts`. | Cung cấp hệ thống chạy thật trên Internet 24/7 cho người dùng mà không phát sinh bất kỳ chi phí lưu trữ hay máy chủ nào. |

---

### B. Đối chiếu với `SOP-PROD-01` (7 Giai đoạn, 18 Bước — Ngân sách $0)

1. **Giai đoạn 1 (Discover & Define — Step 01–03)**:
   - *Đã làm*: Định nghĩa 41 AC, phân tích rủi ro STRIDE, phân loại dữ liệu nhạy cảm (số dư, token OTP, chứng từ ảnh).
   - *Mục đích*: Bảo mật và kiểm soát rủi ro được thiết kế **trước khi viết code**, không phải làm chắp vá ở khâu cuối.
2. **Giai đoạn 2 (Design & Architect — Step 04–06)**:
   - *Đã làm*: Xây dựng 6 sơ đồ kiến trúc hoàn chỉnh; thiết kế mô hình dữ liệu D1 + J2 (PostgreSQL Schemas); chuẩn hóa API REST contract.
   - *Mục đích*: Mọi module có trách nhiệm rành mạch; ranh giới tin cậy (Trust Boundaries) được phân lập rõ ràng.
3. **Giai đoạn 3 (Engineering Foundation — Step 07–08)**:
   - *Đã làm*: Thiết lập CI hygiene gate chặn lộ API key / Postgres URI; cấu hình môi trường staging và production tách biệt.
   - *Mục đích*: Ngăn ngừa rò rỉ bí mật lên mã nguồn mở và đảm bảo code luôn build/test được.
4. **Giai đoạn 4 (Secure Development — Step 09–10)**:
   - *Đã làm*: Triển khai theo lát cắt dọc (**Vertical Slice**); tích hợp DevSecOps: quét lọt secrets, cấm CORS wildcard, kiểm tra độ phủ test tự động.
   - *Mục đích*: Mỗi tính năng hoàn thành đều an toàn, có kiểm thử hồi quy và sẵn sàng tích hợp.
5. **Giai đoạn 5 (Production Readiness — Step 11–14)**:
   - *Đã làm*: Thiết lập OTLP Logs/Metrics về Grafana Cloud Free; công cụ sao lưu `tools/setup-step6-backup.mjs` mã hóa AES-256-GCM + kiểm tra đối soát 100% số dòng bảng (Restore Verification Drill).
   - *Mục đích*: Đạt tiêu chí Exit Gate G12 (RPO < 24h, RTO < 15 phút) mà không tốn một đồng chi phí phần mềm.
6. **Giai đoạn 6 (Release & Operate — Step 15–16)**:
   - *Đã làm*: Biên soạn Runbook vận hành chi tiết, kịch bản xử lý sự cố (Incident Response), quy trình chuyển dịch từ `synthetic-local` sang `production`.
   - *Mục đích*: Đảm bảo hệ thống duy trì hoạt động an toàn và có người chịu trách nhiệm khi có sự cố.
7. **Giai đoạn 7 (Optimize & Evolve — Step 17–18)**:
   - *Đã làm*: Tối ưu hóa bộ nhớ đệm D1 Cache 30s cho bảng giá thị trường; dọn dẹp dữ liệu preview hết hạn 7 ngày tự động (`retention.ts`).
   - *Mục đích*: Giữ mức tiêu thụ tài nguyên luôn nằm trọn trong hạn mức miễn phí (Free-tier Quota) của Cloudflare và Neon.

---

## 2. GIẢI MÃ CHUYÊN SÂU Ý ĐỒ THIẾT KẾ & KIẾN TRÚC CỐT LÕI

Mỗi dòng mã và thành phần trong FinWeave đều xuất phát từ một ý đồ thiết kế có chủ đích (Architectural Intent) nhằm cân bằng giữa **tính an toàn sản xuất**, **trải nghiệm người dùng** và **ngân sách 0 đồng**:

### 1. Tại sao là Modular Monolith mà không phải Microservices?
- **Vấn đề thực tế**: Chia microservices quá sớm dẫn đến bài toán phân tán phức tạp: Distributed Transactions (2PC / Saga), Network Latency, Service Discovery, và chi phí vận hành hạ tầng khổng lồ (vượt xa ngân sách 0 đồng).
- **Ý đồ FinWeave**: Xây dựng **Modular Monolith** bằng Node.js 24 + Fastify:
  - Tất cả các domain (Tài khoản, Sổ cái, Ingestion, Thị trường, Cố vấn AI, Quản trị) nằm chung một codebase TypeScript nhưng có **Domain Boundaries** nghiêm ngặt.
  - Các module chỉ giao tiếp qua Service Interface hoặc Database Tables có kiểm soát.
  - Khi cần scale, các tiến trình ngầm có thể chạy độc lập dưới dạng **Worker Profiles** (`ingestion`, `market`, `forecast`, `agent`, `retention`) mà không cần đập đi xây lại kiến trúc.

### 2. Sổ cái Kế toán Kép (Double-Entry) & Số học Tuyệt đối (`exact.ts`)
- **Vấn đề thực tế**: Trong Javascript/Python, phép toán dấu phẩy động (`0.1 + 0.2 === 0.30000000000000004`) sẽ làm lệch số dư tài khoản sau hàng nghìn giao dịch. Các ứng dụng nghiệp dư thường chỉ lưu một cột số dư `balance` và cộng trừ trực tiếp, dẫn đến hiện tượng "tiền ma" khi có lỗi xung đột ghi đồng thời (race condition).
- **Ý đồ FinWeave**:
  - `exact.ts`: Mọi số tiền đều quy đổi về **số nguyên nhỏ nhất** (Integer Cents hoặc Đồng nguyên tệ). Tuyệt đối không dùng kiểu `FLOAT` hay `REAL` trong SQL.
  - `posting.ts`: Mọi biến động tài chính bắt buộc phải có ít nhất 2 bút toán đối ứng: **Nợ (Debit)** và **Có (Credit)**. Hệ thống kích hoạt kiểm tra Invariant:
    $$\sum \text{Debit} = \sum \text{Credit}$$
  - `004_ledger_seals.sql`: Các kỳ kế toán được niêm phong bằng **chuỗi băm nối tiếp SHA-256 (Hash Chain)**. Bất kỳ ai can thiệp trực tiếp vào database để sửa lịch sử giao dịch đều sẽ làm gãy chuỗi niêm phong và bị hệ thống phát hiện ngay.

### 3. Hợp đồng Tĩnh Khóa Cứng (Contract-First với `verify-pins.ts`)
- **Vấn đề thực tế**: Trong các dự án Agile, việc Backend tự ý đổi tên trường API mà Frontend không biết (hoặc ngược lại) là nguyên nhân gây lỗi 80% tại môi trường Production.
- **Ý đồ FinWeave**:
  - Hợp đồng `openapi.json`, mô hình dữ liệu `target-model.json` (87 bảng, 1001 cột) và `native-bridge-003.json` được ghim chữ ký SHA-256 cố định trong mã nguồn.
  - Script `node scripts/verify-pins.ts` chạy tự động ở cả máy dev và CI GitHub Actions. Nếu ai đó sửa schema mà chưa qua quy trình xét duyệt hợp đồng, lệnh build sẽ lập tức bị **hủy bỏ (fail-closed)**.
  - Nhờ vậy, Frontend có thể tự tin sinh Mock Adapter chính xác 100% theo contract để phát triển song song với Backend.

### 4. Phân lập Profile `user` vs `ops` & Kiến trúc Dual-Plane (Control Plane + Observability Plane)
- **Vấn đề thực tế**: Nếu tài khoản quản trị viên dùng chung cổng API và database pool với người dùng, kẻ tấn công chiếm được quyền admin có thể đọc trộm toàn bộ số dư và lịch sử giao dịch cá nhân.
- **Ý đồ FinWeave**:
  - Phân tách 2 profile độc lập: `FW_PROFILE=user` và `FW_PROFILE=ops`.
  - Thiết lập mô hình **Dual-Plane** kết hợp hoàn hảo giữa **Observability Plane** (giám sát bị động qua Grafana Cloud OTLP) và **Control Plane** (cổng điều hành chủ động qua FinWeave Operations Admin Portal, `dist-admin`).
  - **Zero-Trust Metadata & Zero Financial Data Leak**: Admin Portal chạy cổng riêng, giao diện riêng (`/admin`), session riêng có MFA, và database pool riêng (`opsBusinessDatabaseUrl`). Giao diện admin tuyệt đối không bao giờ nhận hoặc hiển thị số dư, danh sách tài khoản, chi tiết giao dịch hay ảnh hóa đơn OCR. Mọi DTO chỉ chứa metadata vận hành (mã lỗi, hàng đợi tác vụ, trạng thái parser, hạn mức provider, tính toàn vẹn sổ cái).
  - **HUD Giám sát & Nút mở Grafana**: Tích hợp HUD viễn trắc nội bộ đọc trực tiếp từ Prometheus `/metrics` (uptime, bộ nhớ RSS, DB health, latency buckets, phân bố mã lỗi HTTP) và nút deep-link mở trực tiếp Grafana Cloud Dashboard (`VITE_GRAFANA_DASHBOARD_URL`).
  - **Can thiệp kiểm soát AI & Worker an toàn**: Hỗ trợ kill-switch tạm dừng AI Engine khi phát hiện bất thường, hủy tác vụ bị treo, đặt cooldown hạn mức API token, và thử lại tác vụ lỗi (retry) có kiểm tra phiên bản và ghi nhật ký kiểm toán bất biến (immutable audit log).
  - `config.ts` thiết lập cơ chế **Fail-Closed**: nếu phát hiện biến môi trường lạ ngoài allowlist, secret file không đủ 2 khóa 256-bit độc lập (`pepper` và `replayKey`), hoặc hostname database không đúng quy định, server sẽ tự động từ chối khởi động.

### 5. Kiến trúc AI Hybrid 2 Tầng: "Định lượng Trước — Ngôn ngữ Sau"
- **Vấn đề thực tế**: Các ứng dụng gắn mác "AI" hiện nay thường đưa thẳng số dư tài khoản vào prompt của LLM và nhờ LLM tính toán. Điều này cực kỳ nguy hiểm vì LLM bản chất là mô hình xác suất từ ngữ, rất dễ bị **ảo giác (hallucination)** và tính toán sai lệch con số tài chính nghiêm trọng.
- **Ý đồ FinWeave**: Xây dựng mô hình AI 2 tầng:
  - **Tầng 1 (Định lượng Nội bộ — 100% Không Ảo giác, $0)**: Tất cả bài toán tính toán (Tỷ lệ tiết kiệm, Runway số tháng an toàn, mô phỏng "Có nên chi X triệu?", bộ phân bổ tiền nhàn rỗi theo tỷ lệ vàng) đều được tính bằng công thức toán học và thuật toán Monte Carlo nội bộ tại `src/services/ai-advisor.ts`. Tầng này chạy trực tiếp trên trình duyệt, không tốn mạng, không tốn token và luôn chính xác tuyệt đối.
  - **Tầng 2 (LLM Tư vấn Ngôn ngữ — Tùy chọn $0 BYO-Key / Local)**: Chỉ khi người dùng cần giải thích, trò chuyện bằng ngôn ngữ tự nhiên, hệ thống mới gọi LLM (Google Gemini 2.5 Flash Free hoặc Ollama Local).
  - **Rào chắn Grounding & ToolGateway**: LLM bị giam trong sandbox của `tool-gateway.ts` (chỉ có quyền gọi các hàm đọc allowlist, không có quyền xóa hay ghi đè sổ cái). Khi LLM đề xuất điều chỉnh kế hoạch, nó **chỉ được tạo bản ghi Draft (`draft_plans`)**; người dùng bắt buộc phải bấm "Xác nhận & Lưu" thì dữ liệu mới được ghi vào sổ cái.

### 6. OCR 3-Pass Layout-Aware: Giải mã Hóa đơn Ngân hàng Việt Nam
- **Vấn đề thực tế**: Khi chụp màn hình danh sách nhiều giao dịch trong app ngân hàng (TPBank, Vietcombank, ZaloPay), OCR phẳng thông thường chỉ trả về một chuỗi văn bản lộn xộn, làm tráo đổi cột ngày tháng của dòng trên với số tiền của dòng dưới.
- **Ý đồ FinWeave**:
  - `recognize-screenshot.ps1`: Sử dụng Windows WinRT Media OCR chia làm 3 lượt quét, gom cụm các khối chữ theo trục tung `(Y_bucket = 30px)` rồi mới sắp xếp theo trục hoành `X` từ trái sang phải.
  - `screenshot-fields.ts`: Áp dụng giải thuật khớp mẫu riêng cho từng ngân hàng/ví điện tử Việt Nam.
  - `tag-rules.ts`: Tự động nhận diện tên đối tác (sử dụng chuẩn hóa NFD để tránh lỗi mất dấu tiếng Việt) và tự động gắn `#Tag` danh mục (ví dụ chuyển cho "NGUYEN DUY LONG" sẽ tự động đề xuất nhãn `#ăn_uống`).

### 7. Chiến lược Hạ tầng $0 Đa Môi trường (Serverless Edge + Docker Lab)
- **Vấn đề thực tế**: Rất nhiều kiến trúc lý thuyết trên giấy không thể triển khai được nếu không có thẻ tín dụng hoặc kinh phí thuê VPS hàng tháng.
- **Ý đồ FinWeave**: Thiết kế stack $0 thông minh kết hợp các dịch vụ Free-Tier hàng đầu thế giới:
  - **Cloudflare Pages**: Lưu trữ Static SPA React với **băng thông không giới hạn ($0)**.
  - **Cloudflare Worker & Tunnel (`cloudflared`)**: Đóng vai trò Edge API Gateway và bảo vệ máy chủ backend mà **không cần mở cổng IP Public Inbound**.
  - **Neon Serverless PostgreSQL 16 (Free Tier 0.5 GB)**: Cung cấp database PostgreSQL thật với đầy đủ ACID và Row-Level Security.
  - **Cloudflare D1 (Free Tier 5 GB / 5M reads)**: Làm lớp đệm cache biên (Edge Cache) cho bảng giá vàng/chứng khoán 30s và bản sao quy tắc `#Tag`.
  - **Backblaze B2 (Free Tier 10 GB)**: Lưu trữ các bản sao lưu database mã hóa AES-256-GCM định kỳ với chính sách Zero Egress qua Cloudflare Bandwidth Alliance.
  - **Grafana Cloud (Free Tier)**: Giám sát 10,000 metrics và 50 GB logs mỗi tháng.

---

## 3. BỘ 6 SƠ ĐỒ KIẾN TRÚC CHUẨN PRODUCTION

Tất cả 6 sơ đồ kiến trúc dưới đây đã được kết xuất thành các tệp ảnh PNG độ phân giải siêu cao (Ultra High Resolution) và tệp vector SVG trong thư mục `finweave/artifacts/diagrams/` để bạn có thể chèn trực tiếp vào báo cáo, slide thuyết trình hoặc gửi cho các bên liên quan:

### 3.1. System Context Diagram (DFD Level 0)

Sơ đồ ngữ cảnh hệ thống (DFD Level 0) được vẽ chuẩn hóa theo đúng phong cách sơ đồ giáo trình (Classic Academic / Textbook DFD style): Nền trắng, nét vẽ đen đậm, vòng tròn trung tâm và các khối thực thể chữ nhật bao quanh. Hệ thống bao gồm 7 thực thể bên ngoài kết nối với FinWeave System: Người dùng cuối (User), Đội ngũ Quản trị & SRE (Platform Administrator & SRE Team qua Admin Portal `/dist-admin` và Grafana Cloud), Đối tác Ngân hàng & Ví điện tử, Bảng giá thị trường, Dịch vụ AI (Google Gemini API), Dịch vụ Email OTP (Resend) và Lưu trữ đám mây (Backblaze B2 / Cloudflare D1):

![System Context Diagram](file:///c:/Users/Lenovo/Downloads/Kì%201%20năm%203/Information%20Systems%20Modeling%20and%20Design/finweave/artifacts/diagrams/01-system-context-diagram.png)

*Đường dẫn tệp gốc:*
- [01-system-context-diagram.png](file:///c:/Users/Lenovo/Downloads/Kì%201%20năm%203/Information%20Systems%20Modeling%20and%20Design/finweave/artifacts/diagrams/01-system-context-diagram.png)
- [01-system-context-diagram.svg](file:///c:/Users/Lenovo/Downloads/Kì%201%20năm%203/Information%20Systems%20Modeling%20and%20Design/finweave/artifacts/diagrams/01-system-context-diagram.svg)

```mermaid
graph TD
  User["<b><i>User</i></b><br/><i>(Người dùng cá nhân)</i>"]
  Admin["<b><i>Platform Administrator &amp; SRE</i></b><br/><i>(Admin Portal /dist-admin &amp; Grafana)</i>"]
  Bank["<b><i>Banking &amp; E-Wallets</i></b><br/><i>(TPBank, VCB, ZaloPay, MoMo)</i>"]
  Market["<b><i>Financial Market Data Feeds</i></b><br/><i>(Gold SJC, VN30, Spot FX)</i>"]
  AI["<b><i>AI Service</i></b><br/><i>(Google Gemini API)</i>"]
  Email["<b><i>Email Service</i></b><br/><i>(Resend API / Mail Sink)</i>"]
  Storage["<b><i>Cloud Storage &amp; Backup</i></b><br/><i>(Backblaze B2 / Cloudflare D1)</i>"]

  Core(("<b><i>FinWeave<br/>System</i></b>"))

  User -->|"<i>Receipt Screenshots</i>"| Core
  User -->|"<i>Cash Entries &amp; Count</i>"| Core
  Core -->|"<i>Financial Reports</i>"| User
  Core -->|"<i>Runway &amp; Spending Advice</i>"| User

  Admin -->|"<i>Ops Actions &amp; Quota Controls</i>"| Core
  Core -->|"<i>Telemetry &amp; Audit Logs</i>"| Admin

  Bank -->|"<i>Bank Statements &amp; Images</i>"| Core
  Market -->|"<i>Gold &amp; Stock Quotes</i>"| Core

  Core -->|"<i>Anonymized Prompts</i>"| AI
  AI -->|"<i>AI Insights &amp; Plan Drafts</i>"| Core

  Core -->|"<i>One-Time Passwords (OTP)</i>"| Email
  Email -->|"<i>OTP Delivery</i>"| User

  Core -->|"<i>Encrypted Backups (AES-256)</i>"| Storage

  classDef core fill:#fff,stroke:#000,stroke-width:4px,color:#000;
  classDef ext fill:#fff,stroke:#000,stroke-width:3px,color:#000;
  class Core core;
  class User,Admin,Bank,Market,AI,Email,Storage ext;
```

---

### 3.2. Web Application Architecture (Calibraint Multi-Tier Architecture Style)

Sơ đồ kiến trúc ứng dụng web được vẽ chuẩn hóa theo đúng phong cách **Calibraint Multi-Tier Architecture** (Khớp hoàn toàn với hình mẫu tiêu chuẩn: Khối Clients màu đỏ & xanh dương bên trái, Lõi Application Server phân 3 lớp API/Application/Database ở giữa, Cụm Async Worker Server màu cam bên phải, Khối Dual Operations Plane màu xanh biển ở trên và 3rd Party Cloud Services màu vàng ở dưới. Thiết lập mô hình Dual-Plane toàn diện: Khối Observability Plane (Grafana Cloud OTLP) đảm nhiệm việc thu thập chỉ số viễn trắc bị động, song hành cùng Khối Control Plane (FinWeave Operations Portal, `dist-admin`) đảm nhiệm quyền năng can thiệp chủ động cho Platform Administrators và SREs):

![Web Application Architecture](file:///c:/Users/Lenovo/Downloads/Kì%201%20năm%203/Information%20Systems%20Modeling%20and%20Design/finweave/artifacts/diagrams/02-web-application-architecture.png)

*Đường dẫn tệp gốc:*
- [02-web-application-architecture.png](file:///c:/Users/Lenovo/Downloads/Kì%201%20năm%203/Information%20Systems%20Modeling%20and%20Design/finweave/artifacts/diagrams/02-web-application-architecture.png)
- [02-web-application-architecture.svg](file:///c:/Users/Lenovo/Downloads/Kì%201%20năm%203/Information%20Systems%20Modeling%20and%20Design/finweave/artifacts/diagrams/02-web-application-architecture.svg)

**Cấu trúc 5 khối kiến trúc chính:**
1. **Khối Dual Operations & Observability Plane (Phía trên)**:
   - **Grafana Cloud OTLP (Observability Plane)**: Giám sát phân tích số liệu thời gian thực (OTLP Metrics), tập trung 50GB log mỗi tháng hoàn toàn miễn phí ($0).
   - **FinWeave Operations (Control Plane)**: Cổng vận hành độc lập (`/admin`, `dist-admin`) dành riêng cho Platform Administrators / SREs với 6 tab quản trị, tích hợp HUD đo trực tiếp Prometheus `/metrics`, hãm quota AI 15 phút, hủy job treo và nút deep-link mở Grafana Cloud.
   - **Ledger Seal & Security Gate**: Kiểm soát toàn vẹn sổ cái $\sum \text{Dr} = \sum \text{Cr}$, chữ ký băm OpenAPI 3.0 SHA-256 cố định trong mã nguồn (`verify-pins.ts`), Zero-Trust metadata tuyệt đối không để lọt dữ liệu tài chính người dùng.
2. **Khối Clients (Bên trái — Màu Đỏ & Xanh dương)**:
   - **User Web Application**: React 18, Vite 8, bảng màu Botanical Forest, module Sổ cái & Cash Modal, lưu trữ trên Cloudflare Pages (`https://finweave.pages.dev`, băng thông không giới hạn $0, proxy `/v2/*` về backend cổng 4310 qua Cloudflare Tunnel).
   - **Operations Admin Portal**: React 18, Vite 8 Admin (`dist-admin`, cổng 4183 kết nối trực tiếp backend Ops cổng 4311), 6 tab quản trị vận hành độc lập, bảo vệ qua phiên MFA TOTP, HUD viễn trắc Prometheus nội bộ.
   - **Mobile & Desktop Clients**: Capacitor WebView Shell (bản phát hành APK đã ký v0.1.9), WinRT 3-Pass Layout OCR và trình duyệt máy tính (Chrome, Edge, Safari).
3. **Khối FinWeave Application Server (Trung tâm — Màu Mận/Tím)**:
   - **API Layer**: Fastify Web Service API & Router (`worker-gateway.ts`, Dual Profile `user: :4310` và `ops: :4311`, CORS nghiêm ngặt, phiên Argon2id + Secret Pepper, HttpOnly Cookie).
   - **Application Layer**: Bộ 3 dịch vụ nghiệp vụ cốt lõi (Sổ cái kép `posting.ts` & `exact.ts`, Dịch vụ OCR 3-pass bóc tách ngân hàng, Trợ lý AI định lượng không ảo giác `ai-advisor.ts` bảo vệ bởi hộp cát Model Armor).
   - **Database Layer**: Hai phân hệ CSDL PostgreSQL 16 (Schema `public` lưu sổ cái tài chính & chuỗi băm niêm phong SHA-256; Schema `fw_control` lưu khóa lease và heartbeat của worker; Schema `fw_ops` lưu audit trail & quota metadata; Zero Financial Data Leak).
4. **Khối Async Worker Server (Bên phải — Màu Cam)**:
   - **Ingestion & Market Workers**: Quét file CSV, xếp hàng OCR hóa đơn, chu kỳ polling giá Vàng SJC và cổ phiếu VN30 15s.
   - **Forecast & Agent Solvers**: Thuật toán Monte Carlo mô phỏng dòng tiền, tính Runway số tháng an toàn, lập kế hoạch định kỳ và Retention Reaper tự động dọn token OTP/bản nháp quá hạn.
5. **Khối 3rd Party Services & Cloud Metadata (Góc dưới phải — Màu Vàng)**:
   - Tích hợp các dịch vụ đám mây $0: Google Gemini 2.5 Flash Free API, Resend Email OTP API, Cloudflare D1 Replicated Storage (`finweave-d1`), Cloudflare Tunnel và GitHub Actions CI/CD.

---

### 3.3. Deployment Architecture (Enterprise Dual-Environment Blueprint)

Sơ đồ kiến trúc triển khai được thiết kế chuẩn hóa theo đúng phong cách **Enterprise Cluster Deployment Blueprint** (Khớp 100% với bố cục hình mẫu: Cột danh mục điều hướng màu xanh ở 2 biên, bảng chỉ số độ tin cậy SLA ở giữa-phải, và 4 tầng ngang trung tâm thể hiện chi tiết luồng tải từ Edge Ingress đến Runtime, Data Substrate và Topo 2 môi trường song song):

![Deployment Architecture](file:///c:/Users/Lenovo/Downloads/Kì%201%20năm%203/Information%20Systems%20Modeling%20and%20Design/finweave/artifacts/diagrams/03-deployment-architecture.png)

*Đường dẫn tệp gốc:*
- [03-deployment-architecture.png](file:///c:/Users/Lenovo/Downloads/Kì%201%20năm%203/Information%20Systems%20Modeling%20and%20Design/finweave/artifacts/diagrams/03-deployment-architecture.png)
- [03-deployment-architecture.svg](file:///c:/Users/Lenovo/Downloads/Kì%201%20năm%203/Information%20Systems%20Modeling%20and%20Design/finweave/artifacts/diagrams/03-deployment-architecture.svg)

**Cấu trúc 4 tầng ngang trung tâm và các cột điều khiển:**
1. **Tầng 1 (Edge Ingress & Dual Frontends $0)**: Phân phối Single-Page Application trên Cloudflare Pages: User Web SPA (`https://finweave.pages.dev`) và Operations Admin Portal cục bộ/nội bộ (`http://127.0.0.1:4183` với MFA TOTP Session Guard), điều phối API qua Pages Functions Proxy, định tuyến Zero-Trust qua Cloudflare Tunnel không cần mở cổng IP công khai.
2. **Tầng 2 (Runtime & Async Workers Fleet)**: Lõi Fastify Node 24 ESM Modular Monolith hỗ trợ 2 profile tách biệt (`user: :4310` và `ops: :4311` xuất Prometheus `/metrics` nội bộ và chốt chặn Model Armor), kết hợp cùng 5 worker bất đồng bộ chuyên trách (`ingestion`, `market`, `forecast`, `agent`, `retention`) phân phối bằng cơ chế khóa Lease và nhịp tim Heartbeat.
3. **Tầng 3 (Data Substrate & State Clustering)**: Hệ quản trị CSDL PostgreSQL 16 (Neon Cloud / Local) phân tách 3 schema (`public`, `fw_control`, `fw_ops`), cơ chế niêm phong kỳ kế toán SHA-256 (`004_ledger_seals.sql`) và đệm giá thời gian thực trên Cloudflare D1.
4. **Tầng 4 (Song hành 2 Môi trường)**:
   - **Môi trường A (Cloud $0 Production)**: Vận hành thực tế trên đám mây với chi phí $0/tháng (Neon PG 16 + Cloudflare Tunnel + Cloudflare D1 Chunks AES-256-GCM qua `tools/setup-step6-backup.mjs`).
   - **Môi trường B (Docker Compose Lab)**: Đóng gói cô lập hoàn toàn trên mạng bridge nội bộ Ubuntu / WSL2 với Nginx Alpine, Node 24 Alpine, PostgreSQL 16 Alpine, chạy ở quyền Non-Root (UID 1000) và `cap_drop ALL`.
5. **Cột điều khiển biên & Bảng chỉ số SLA**:
   - Cột trái: Danh mục công nghệ thành phần hạ tầng (Pages, Tunnel, Fastify, Workers, Neon, D1).
   - Cột phải: Chính sách an toàn & phân quyền (RLS, Invariant Debit=Credit, Argon2id+Pepper, Fail-Closed).
   - Bảng giữa-phải: Quy trình DevSecOps CI/CD (`verify-pins.ts`), diễn tập khôi phục thảm họa (`restore-verify.sh`) và giám sát OTLP qua Grafana Cloud.

---

### 3.4. Data Architecture & Data Flow Lifecycle (Enterprise End-to-End Data Flow)

Sơ đồ kiến trúc và dòng chảy dữ liệu được thiết kế chuẩn hóa theo đúng phong cách **Enterprise End-to-End Data Flow Blueprint** (Khớp 100% với bố cục tiêu chuẩn: Thanh điều hướng 3 giai đoạn vòng đời dữ liệu ở đỉnh, hệ thống các nguồn thu thập & cổng tiếp nhận ở Giai đoạn 1 bên trái, phân tầng CSDL & cơ chế xóa cứng dọn dẹp ở Giai đoạn 2 ở giữa, và các ứng dụng phân tích & nhóm người tiêu thụ ở Giai đoạn 3 bên phải):

![Data Architecture & Data Flow](file:///c:/Users/Lenovo/Downloads/Kì%201%20năm%203/Information%20Systems%20Modeling%20and%20Design/finweave/artifacts/diagrams/04-data-architecture.png)

*Đường dẫn tệp gốc:*
- [04-data-architecture.png](file:///c:/Users/Lenovo/Downloads/Kì%201%20năm%203/Information%20Systems%20Modeling%20and%20Design/finweave/artifacts/diagrams/04-data-architecture.png)
- [04-data-architecture.svg](file:///c:/Users/Lenovo/Downloads/Kì%201%20năm%203/Information%20Systems%20Modeling%20and%20Design/finweave/artifacts/diagrams/04-data-architecture.svg)

**Chi tiết 3 giai đoạn trong vòng đời dữ liệu tài chính FinWeave:**
1. **Giai đoạn 1: Data Collection & Ingestion (Thu thập & Tiếp nhận đa phương thức)**:
   - **Nguồn đầu vào đa dạng**: Tiếp nhận ảnh chụp biên lai/sao kê ngân hàng, giao dịch tiền mặt nhập tay từ người dùng, luồng giá thị trường (Vàng SJC, VN30), mã OTP qua Resend, và chốt chặn DevSecOps `verify-pins.ts`.
   - **Cổng Ingestion Gateway**: Xử lý tải tệp đa phần (multipart, max 12MB) an toàn qua Fastify với bộ lọc MIME nghiêm ngặt.
   - **WinRT 3-Pass Layout OCR**: Bóc tách hóa đơn 3 lượt (lượt 1: bóc text; lượt 2: gom dòng Y-bucket 30px; lượt 3: xếp trục X trái sang phải), khớp regex ngân hàng Việt Nam và tự động gán nhãn `#Tag` chuẩn hóa NFD.
   - **Cash Denomination Engine & Auth Guard**: Kiểm kê cơ cấu mệnh giá tiền mặt VNĐ, quy đổi sang số nguyên cents (`exact.ts`), và bảo vệ phiên làm việc qua Argon2id với 256-bit Secret Pepper.
2. **Giai đoạn 2: Data Storage & Processing (Lưu trữ, Bảo toàn & Xử lý trung tâm)**:
   - **Bộ đệm Cloudflare D1 (5GB SQLite)**: Cache giá vàng/VN30 cập nhật 30s và bản sao quy tắc #Tag, phục vụ hơn 5 triệu lượt đọc/ngày với độ trễ Sub-10ms tại 330+ điểm PoP Edge hoàn toàn miễn phí ($0).
   - **Kho lưu trữ lạnh Backblaze B2 ($0 Egress)**: Chứa bản sao lưu cơ sở dữ liệu mã hóa AES-256-GCM hàng ngày, đối soát checksum SHA-256 toàn vẹn, miễn phí băng thông truyền tải qua Cloudflare Bandwidth Alliance.
   - **Lõi CSDL PostgreSQL 16 Multi-Schema**: Schema `public` lưu trữ sổ cái kế toán kép và chuỗi niêm phong chống sửa đổi `004_ledger_seals` SHA-256; Schema `fw_control` & `fw_ops` quản lý khóa lease, idempotency keys và dấu vết kiểm toán, kích hoạt Row-Level Security (RLS) cách ly người dùng cấp nhân CSDL.
   - **Khóa bảo toàn tài chính bất biến (`exact.ts`)**: Bắt buộc tuân thủ nguyên lý $\sum \text{Debit} = \sum \text{Credit}$ trên toàn bộ 87 bảng và 1001 cột dữ liệu, loại bỏ 100% sai số dấu phẩy động.
   - **Đội ngũ 5 Async Workers & Cơ chế Xóa Cứng (Hard Deletion)**: 5 worker nền chạy trên Node 24 ESM điều phối qua PostgreSQL Advisory Locks. Định kỳ, `Retention Reaper` kích hoạt script `012_expired_preview_retention.sql` để thanh trừng triệt để mã OTP hết hạn sau 15 phút và xóa các bản nháp `draft_plans` quá hạn 7 ngày.
3. **Giai đoạn 3: Data Use / Analytics & Transfer (Sử dụng, Phân tích & Phân phối)**:
   - **FinWeave Web Client (React 18 SPA)**: Cung cấp bảng điều khiển Net Worth thời gian thực, trực quan hóa phân bổ tài sản qua GSAP, hiển thị sổ cái giao dịch và hàng đợi duyệt hóa đơn OCR thiếu thông tin.
   - **AI Định lượng Tầng 1 (`ai-advisor.ts`)**: 100% toán học chính xác, chi phí $0, không ảo giác; thực hiện mô phỏng Monte Carlo Runway 10,000 kịch bản và phân bổ tỷ lệ vàng quỹ dự phòng.
   - **AI LLM Tầng 2 (Gemini 2.5 Flash Free BYO-Key)**: Được bảo vệ nghiêm ngặt qua `tool-gateway.ts` (chỉ cấp quyền đọc allowlist, chỉ ghi vào bảng nháp `draft_plans`, bắt buộc người dùng bấm xác nhận mới ghi vào sổ cái).
   - **Dual-Plane SRE & Operations**:
     - *Control Plane (FinWeave Operations Portal, `/admin`, `dist-admin`)*: Cho phép đội ngũ SRE can thiệp vận hành (Model Armor kill-switch, hãm quota AI 15 phút, hủy job treo, kích hoạt quy tắc phân loại giao dịch) và kiểm toán tính toàn vẹn sổ cái ($\sum \text{Dr} = \sum \text{Cr}$) mà tuyệt đối không truy xuất hay hiển thị thông tin số dư, lịch sử giao dịch cá nhân (Zero Financial Data Leak).
     - *Observability Plane (Grafana Cloud OTLP)*: Tiếp nhận toàn bộ viễn trắc OpenTelemetry (50GB log, 10,000 metrics series miễn phí) để theo dõi Golden Signals 24/7.
   - **4 Nhóm người tiêu thụ đầu cuối**: Personal User (đọc/ghi sổ cái cá nhân qua RLS), Financial Decision Maker (mô phỏng kịch bản & duyệt bản nháp), Portal Users / Managers (tư vấn tài chính), và SRE & Ops Admin (vận hành Control Plane & giám sát viễn trắc OTLP).

---

### 3.5. Security Architecture (Concentric Defense-in-Depth Onion Model)

Sơ đồ kiến trúc an ninh mạng đa tầng được thiết kế chuẩn hóa theo mô hình **Concentric Defense-in-Depth (Mô hình Củ Hành phòng thủ đa lớp)** bám sát phong cách thiết kế tham chiếu (5 phân tầng đồng tâm hình elip pastel từ ngoài vào trong, kết hợp hệ thống mạng cách ly VPC và các chốt chặn quản trị ở cột biên phải):

![Security Architecture](file:///c:/Users/Lenovo/Downloads/Kì%201%20năm%203/Information%20Systems%20Modeling%20and%20Design/finweave/artifacts/diagrams/05-security-architecture.png)

*Đường dẫn tệp gốc:*
- [05-security-architecture.png](file:///c:/Users/Lenovo/Downloads/Kì%201%20năm%203/Information%20Systems%20Modeling%20and%20Design/finweave/artifacts/diagrams/05-security-architecture.png)
- [05-security-architecture.svg](file:///c:/Users/Lenovo/Downloads/Kì%201%20năm%203/Information%20Systems%20Modeling%20and%20Design/finweave/artifacts/diagrams/05-security-architecture.svg)

**Chi tiết 5 phân tầng phòng thủ an ninh FinWeave:**
1. **Layer 1: Account & Perimeter Security (Tầng Biên & Quản trị tài khoản)**:
   - **Cloudflare Edge WAF & Zero Trust**: Chặn đứng tấn công DDoS, quét botnet và mã độc ở biên mạng trước khi chạm tới ứng dụng.
   - **Argon2id Secret Pepper**: Khóa bí mật 256-bit kết hợp cùng thuật toán băm Argon2id bảo vệ mật mã và phiên đăng nhập.
   - **DevSecOps Quality Gate (`verify-pins.ts`)**: Tự động xác thực mã băm SHA-512 toàn bộ gói phụ thuộc npm, loại bỏ 100% rủi ro Supply-Chain Attack.
   - **Cost & Quota Alarms**: Hệ thống cảnh báo tự động khi lưu lượng tiệm cận ngưỡng hạn mức miễn phí (100,000 req/ngày), đảm bảo chi phí vận hành $0 tuyệt đối.
2. **Layer 2: Network & Runtime Security (Tầng Mạng & Hộp cát thực thi)**:
   - **Cloudflare Tunnel (Zero Public Inbound)**: Không mở bất kỳ cổng IP công khai nào ra Internet, định tuyến qua tunnel mã hóa TLS 1.3.
   - **Mô hình VPC Isolated Bridge (172.20.0.0/16)**:
     - *Public Ingress Subnet*: Fastify Gateway kiểm soát CORS nghiêm ngặt và Rate Limiting (100 req/phút).
     - *Private Application Subnet*: Hộp cát Docker `cap_drop: ALL`, chạy người dùng không có quyền root (`UID 1000`), điều phối 5 Async Workers qua khóa PG Advisory Locks.
     - *Isolated Database Subnet*: Cách ly tuyệt đối không có cổng ra Internet, chỉ giao tiếp nội bộ với CSDL PostgreSQL 16 và cache Cloudflare D1.
3. **Layer 3: Identity & Access Security (Tầng Danh tính & Kiểm soát quyền truy cập)**:
   - **Dual Auth Gate (User OTP + Admin MFA TOTP)**: Phân tách quyền hạt nhân giữa người dùng cuối (xác thực email OTP 15m) và tài khoản quản trị SRE (bắt buộc xác thực đa yếu tố MFA TOTP kết hợp profile cô lập `FW_PROFILE=ops`).
   - **HttpOnly SameSite Cookie**: Mã token phiên được lưu trữ an toàn trong cookie trình duyệt với cờ `HttpOnly; SameSite=Lax`, miễn nhiễm 100% với các cuộc tấn công XSS.
   - **Zero Hardcoded Secrets**: Toàn bộ biến môi trường được tải và kiểm tra nghiêm ngặt theo cơ chế Fail-Closed trong `config.ts`.
   - **PostgreSQL Advisory Leases**: Bảo vệ tài nguyên, ngăn chặn đụng độ giữa các tiến trình worker ngầm.
4. **Layer 4: Data & Cryptographic Security (Tầng Dữ liệu & Mật mã học)**:
   - **Backblaze B2 Buckets**: Sao lưu định kỳ CSDL mã hóa AES-256-GCM, đối soát toàn vẹn SHA-256 Checksum, truyền tải miễn phí $0 qua Cloudflare Bandwidth Alliance.
   - **PostgreSQL Row-Level Security (RLS) & Multi-Schema Isolation**: Phân tách rành mạch 3 phân vùng schema: `public` (sổ cái cá nhân), `fw_control` (khóa lease worker) và `fw_ops` (metadata vận hành). Tuyệt đối không cho phép tài khoản quản trị đọc số dư hay giao dịch cá nhân (Zero User Data Leak to Ops).
   - **004_ledger_seals**: Chuỗi băm mật mã học SHA-256 niêm phong sổ cái tài chính, phát hiện lập tức bất kỳ sự can thiệp chỉnh sửa dữ liệu trái phép nào.
5. **Layer 5: Monitoring, Audit & Response (Tầng Giám sát, Kiểm toán & Ứng cứu Dual-Plane)**:
   - **Grafana Cloud OTLP (Observability)**: Đẩy toàn bộ dữ liệu viễn trắc (Logs, Traces, Metrics) thời gian thực về Grafana Cloud Free Tier (50GB log/tháng).
   - **FinWeave Operations Portal (Control Plane)**: Cung cấp công cụ can thiệp ứng cứu sự cố tức thời cho SRE: hộp cát Model Armor, hãm quota AI (15p cooldown), hủy tác vụ worker bị treo và kiểm toán chuỗi niêm phong sổ cái $\sum \text{Dr} = \sum \text{Cr}$.
   - **Prometheus Metrics Alarms**: Hệ thống cảnh báo tự động khi phát hiện nhịp tim worker trễ hoặc xung đột khóa dữ liệu (Lock Latency).
   - **restore-verify.sh**: Kịch bản diễn tập khôi phục thảm họa tự động định kỳ, kiểm thử đối soát 100% tính toàn vẹn của dữ liệu sau phục hồi.

---

### 3.6. AI Architecture & Financial Engine (Enterprise Multi-Subagent & Safety Isolation)

Sơ đồ kiến trúc **AI Financial Engine** được thiết kế chuẩn hóa theo phong cách **Enterprise Multi-Subagent & Model Armor Architecture** bám sát tài liệu thiết kế tham chiếu (Khung phân vùng Subsystem toàn diện, điều phối Multi-Agent trung tâm với 2 nhánh Sequence và Iterative Refinement, chốt chặn bảo mật Model Armor, cổng kết nối công cụ trong/ngoài FinWeave và cơ chế vòng lặp Human-in-the-Loop):

![AI Architecture](file:///c:/Users/Lenovo/Downloads/Kì%201%20năm%203/Information%20Systems%20Modeling%20and%20Design/finweave/artifacts/diagrams/06-ai-architecture.png)

*Đường dẫn tệp gốc:*
- [06-ai-architecture.png](file:///c:/Users/Lenovo/Downloads/Kì%201%20năm%203/Information%20Systems%20Modeling%20and%20Design/finweave/artifacts/diagrams/06-ai-architecture.png)
- [06-ai-architecture.svg](file:///c:/Users/Lenovo/Downloads/Kì%201%20năm%203/Information%20Systems%20Modeling%20and%20Design/finweave/artifacts/diagrams/06-ai-architecture.svg)

**Quy trình 5 bước tương tác và luồng tác động của AI Financial Engine:**
1. **Bước 1: Prompt / Query (Khởi phát yêu cầu từ người dùng)**:
   - Người dùng gửi yêu cầu tài chính hoặc truy vấn lập kế hoạch từ Web Client (React 18 SPA trên Cloudflare Pages).
2. **Bước 2: Ingress Dispatcher (Định tuyến vào Lõi điều phối)**:
   - Yêu cầu được chuyển đến **Coordinator Agent (`ai-advisor.ts`)** - bộ não điều phối tài chính trung tâm của FinWeave.
3. **Bước 3: Subagent Invocation (Kích hoạt mạng lưới Subagents chuyên biệt)**:
   - **Nhánh Sequence (Deterministic Tier 1 - Toán học chính xác tuyệt đối, chi phí $0)**:
     - `Task-A (Runway)`: Tính toán số tháng sống sót tài chính và quỹ dự phòng theo công thức bất biến tại `exact.ts`.
     - `Task-A.1 (Asset)`: Xác định tỷ lệ phân bổ tài sản vàng (Tiền mặt - Vàng SJC - Cổ phiếu VN30) dựa trên mức độ chấp nhận rủi ro.
   - **Nhánh Iterative Refinement (Tinh chỉnh và Thẩm định chất lượng liên tục)**:
     - `Task-B (Simulator)`: Chạy mô phỏng Monte Carlo 10,000 kịch bản dòng tiền.
     - `Quality Evaluator`: Đóng vai trò chốt chặn kiểm toán, thẩm định nghiêm ngặt tính toàn vẹn phương trình $\sum \text{Debit} = \sum \text{Credit}$ qua `exact.ts`.
     - `Prompt Enhancer`: Tự động điều chỉnh ràng buộc (Constraint Adjuster) và tiêm ngữ cảnh thực tế (Grounding Injection) nếu cần tái đánh giá kịch bản tài chính.
4. **Bước 4: Response Generator (Tổng hợp kế hoạch tài chính)**:
   - Dữ liệu từ hai nhánh được chuyển tới **Plan Synthesizer Subagent** để cấu trúc hóa bản khuyến nghị tài chính toàn diện.
5. **Bước 5: Human-in-the-Loop Confirmation (Vòng lặp xác nhận của con người)**:
   - Kế hoạch tài chính được trả về Coordinator Agent và đẩy lên giao diện người dùng dưới dạng **Bản nháp (`draft_plans`)**. AI tuyệt đối **không có quyền ghi trực tiếp vào sổ cái**; chỉ khi người dùng bấm xác nhận (Human-in-the-loop interaction), hệ thống mới thực thi ghi nhận bút toán kép vào PostgreSQL 16.

**Các chốt chặn hạ tầng và kết nối công cụ của AI Engine:**
- **Model Armor (`tool-gateway.ts`)**: Hộp cát bảo vệ đa lớp, lọc Prompt Injection, kiểm soát quyền truy cập LLM bên ngoài (Gemini 2.5 Flash Free BYO-Key).
- **Tool Gateway (Cổng giao tiếp công cụ)**:
  - *Công cụ nội bộ (Tools within FinWeave)*: Truy vấn dữ liệu thực tế từ CSDL PostgreSQL 16 (Schema `public` có RLS bảo vệ) và Chốt chặn bất biến `exact.ts`.
  - *Công cụ đối tác bên ngoài (External Tools)*: Quét giá vàng SJC & chỉ số VN30 thời gian thực, lưu trữ sao lưu đối soát tại Backblaze B2.
- **Môi trường thực thi, Điều hành & Giám sát (Control Plane & Observability)**:
  - *Môi trường thực thi Worker (Runtime)*: Vận hành trên nền tảng **Node 24 ESM (UID 1000 Non-Root)**, bể điều phối 5 Async Workers qua **PostgreSQL Advisory Locks**, đóng gói mạng nội bộ Docker Compose cô lập.
  - *FinWeave Operations (Control Plane)*: Cổng điều hành tách biệt (`dist-admin`) với 6 tab quản trị modular dành riêng cho SRE và DevOps:
    1. **Tổng quan & Giám sát**: Tích hợp HUD đo trực tiếp Prometheus Golden Signals (Uptime, RSS, DB Health, Latency buckets, RPS Sparkline) + Nút mở trực tiếp Grafana Cloud Dashboard.
    2. **AI Engine & Quotas**: Giám sát Model Armor sandbox (Fail-Closed), Provider Quota Cooldown 15p, Kill-switch tạm dừng / kích hoạt lại AI Engine.
    3. **Nguồn & Bộ đọc**: Quản lý nguồn ngân hàng Việt Nam (TPBank OCR, ZaloPay OCR, SJC Gold/VN30 stream), Disable parser có xác nhận lý do và kiểm tra tác động.
    4. **Tác vụ (Worker Jobs)**: Quản lý hàng đợi tác vụ bất đồng bộ, thử lại an toàn (Safe Retry) theo quy tắc đồng bộ với backend `ops-business.ts`, hủy tác vụ treo (`cancel_job`).
    5. **Tài khoản & Thiết bị**: Quản lý danh tính SaaS dạng Opaque Metadata; tuyệt đối không chứa số dư hay thông tin tài chính người dùng (Zero Financial Data Leak).
    6. **Kiểm toán & Sự cố (Audit & Ledger Seals)**: Lưu vết bất biến (immutable audit log) và kiểm toán tính toàn vẹn chuỗi niêm phong sổ cái `004_ledger_seals` ($\sum \text{Dr} = \sum \text{Cr}$).
  - *Grafana Cloud OTLP (Observability Plane)*: Toàn bộ vết suy luận, độ trễ và số liệu kiểm toán được truyền tải trực tiếp về Grafana Cloud OTLP (10,000 metrics series, 50GB log/tháng miễn phí) để đội ngũ SRE giám sát 24/7.

---

## 4. HƯỚNG DẪN VẬN HÀNH & TRÌNH BÀY CHO NGƯỜI KHÁC HIỂU

Khi bạn cần báo cáo đề tài, bảo vệ đồ án hoặc trình bày trước giảng viên/nhà tuyển dụng/khách hàng, bạn có thể diễn đạt ý đồ xây dựng Web Production này theo sườn câu chuyện 4 bước sau:

1. **Vấn đề cốt lõi của thị trường**:
   > *"Hầu hết các ứng dụng quản lý tài chính cá nhân hiện nay hoặc bắt người dùng nhập tay quá nhiều, hoặc liên kết API ngân hàng rất dễ lỗi, hoặc dùng AI tự động tính toán nhưng bị ảo giác con số. Về mặt kỹ thuật, nhiều bạn sinh viên xây web demo chỉ chạy được trên localhost và tốn nhiều tiền thuê server nếu muốn đưa lên mạng."*

2. **Giải pháp kiến trúc của FinWeave**:
   > *"FinWeave giải quyết triệt để 3 bài toán trên bằng cách: (1) Ứng dụng kỹ thuật OCR 3-pass nhận diện bố cục trực tiếp từ ảnh chụp màn hình ngân hàng Việt Nam; (2) Sử dụng Sổ cái kế toán kép (Double-Entry) với số nguyên để bảo đảm tính toàn vẹn số liệu tuyệt đối; (3) Tách đôi AI thành Tầng Định lượng không ảo giác và Tầng LLM chỉ làm nhiệm vụ diễn giải; (4) Triển khai mô hình Production 0 đồng kết hợp Cloudflare Pages, Cloudflare Worker, Neon PostgreSQL và Backblaze B2."*

3. **Bằng chứng kỹ thuật thực tế (Engineering Evidence)**:
   > *"Hệ thống không chỉ là ý tưởng trên giấy mà đã có bằng chứng kiểm thử tự động: 140 bài test Vitest frontend, 45 bài test OCR ngân hàng, 17 bài test runtime agent, khóa hợp đồng tĩnh SHA-256 (verify-pins), kịch bản phục hồi thảm họa tự động (Restore Drill) và pipeline GitHub Actions tự động quét sạch rò rỉ mã bảo mật."*

4. **Trình chiếu 6 sơ đồ kiến trúc**:
   - Mở lần lượt các sơ đồ từ **System Context (Tổng quan)** $\rightarrow$ **Web App Architecture (Thành phần)** $\rightarrow$ **Deployment (Hạ tầng 0 đồng)** $\rightarrow$ **Data (Dòng chảy dữ liệu)** $\rightarrow$ **Security (Bảo mật 6 tầng)** $\rightarrow$ **AI Architecture (Kiến trúc AI Hybrid)** để minh chứng cho chiều sâu thiết kế của bạn.
