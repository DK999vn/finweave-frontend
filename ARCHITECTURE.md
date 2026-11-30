# Kiến trúc FinWeave

> Cập nhật 29/11/2026. Đọc file này trước khi sửa code ở nhiều module, rồi đọc ADR liên quan trong [`docs/adr/`](docs/adr/README.md). Lý do đầy đủ của từng quyết định nằm ở các tài liệu thiết kế liệt kê ở §6 và trong `docs/README.md`; từ ngữ theo [từ điển thuật ngữ](docs/domain/glossary.md).

## 1. Một đoạn

FinWeave là PWA quản lý tài chính cá nhân có trợ lý AI. Web tĩnh và gateway chạy trên Cloudflare Pages; backend là **một modular monolith** TypeScript (Fastify 5, Node 24) chạy trên **Google Cloud Run Singapore** thành hai service theo mức đặc quyền; dữ liệu ở **Postgres 18 trên Neon Singapore**. Mọi con số do SQL và engine tất định tính; AI (Gemini) chỉ hiểu câu hỏi, chọn tool và nói lại. Thứ tự ưu tiên khi hai mục tiêu xung đột: **bảo mật > đúng số liệu > hiệu năng > chi phí**.

## 2. Ngữ cảnh và các khối chạy

```mermaid
flowchart TB
  U[Người dùng / Giám khảo<br/>trình duyệt, PWA]
  A[Đội vận hành]
  subgraph CF[Cloudflare]
    P[Pages: finweave.pages.dev<br/>landing + app]
    PA[Pages: finweave-admin.pages.dev<br/>sau Cloudflare Access]
    G[Pages Functions: gateway<br/>ID token + X-FW-Edge-Auth]
    W[Worker cron<br/>nhịp mỗi giờ, uptime 5 phút]
    R2[(R2: backup, mốc niêm phong,<br/>chứng từ khi người dùng bật)]
  end
  subgraph GCP[Google Cloud, Singapore]
    FU[Cloud Run fw-user<br/>API + job + Trợ lý]
    FO[Cloud Run fw-ops<br/>Cổng quản trị]
    FB[Cloud Run Job fw-backup]
    LOG[(Cloud Logging)]
  end
  DB[(Neon Postgres 18<br/>Singapore, RLS)]
  AI[Gemini · Groq · Azure Speech]
  MAIL[Gmail: mã xác nhận]
  MKT[PNJ · BTMC · VNDIRECT]
  GR[Grafana Cloud<br/>dashboard, cảnh báo email]

  U --> P --> G --> FU
  A --> PA --> G --> FO
  W --> FU
  FU --> DB
  FO --> DB
  FB --> DB
  FB --> R2
  FU --> AI
  FU --> MAIL
  FU --> MKT
  FU --> LOG --> GR
```

| Khối | Chạy ở | Quyền DB | Ghi chú |
|---|---|---|---|
| Landing | Pages, bản build HTML/TS riêng | — | Không script bên thứ ba; 4 lối sang app (ADR-0015) |
| App người dùng | Pages, React 19 + Vite | — | Không gọi AI trực tiếp, không tự tính số liệu làm sự thật |
| Gateway | Pages Functions | — | Gắn ID token và `X-FW-Edge-Auth`; chuyển hướng `/` ở edge (ADR-0008) |
| `fw-user` | Cloud Run, 0 → 3 instance | `finweave_app` (RLS), role chỉ đọc cho AI trên `fw_semantic` | Mọi module trừ `ops` |
| `fw-ops` | Cloud Run, 0 → 1 | `finweave_ops`, không đọc bảng tài chính | ADR-0002 |
| `fw-backup` | Cloud Run Job 02:00 +07 | Chỉ đọc, `BYPASSRLS` | ADR-0017 |
| Migration | GitHub Actions | Owner schema | Diễn tập trên branch Neon trước (ADR-0004) |

## 3. Module

Mười một module nghiệp vụ + `platform` (ADR-0001). Mỗi module sở hữu bảng của mình và chỉ lộ `index.ts`.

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

| Module | Làm gì | Schema |
|---|---|---|
| `identity` | Đăng ký, mã xác nhận, passkey, phiên, đủ 18 tuổi | `fw_auth` |
| `ledger` | Workspace, tài khoản, sổ cái kép, tài sản | `fw_finance` |
| `market` | Giá vàng, cổ phiếu, tỷ giá | `fw_market` |
| `ingestion` | OCR, CSV, khử trùng, quy tắc cửa hàng | `fw_async` (phần nhập) |
| `planning` | Ngân sách, định kỳ, mục tiêu, Plan & Aim, dự báo, **Tiêu được** | `fw_business` |
| `commerce` | Tư vấn mua sắm, wishlist, xếp hạng trung lập | `fw_commerce` (phần mua sắm) |
| `automation` | Hạn mức mức AI Tự động, quy tắc tự động | `fw_commerce` (phần ủy quyền) |
| `assistant` | Hội thoại, vòng agent, tool gateway, guardrail, giọng nói, lời chào | `fw_assistant`, `fw_ai` |
| `privacy` | Đồng ý, xuất, xóa, thời hạn lưu | `fw_control` |
| `notification` | Email, gom cảnh báo | — (nhận qua outbox) |
| `ops` | Cổng quản trị, job, sự cố, cờ tính năng | `fw_ops`, `fw_dispatch` |

**Luật phụ thuộc** (dependency-cruiser chặn trong CI): không vòng; chỉ import `index.ts` của module khác; **không ai import `assistant`**; `domain/` chỉ import `packages/domain` và `platform/core`; `ops` không import module người dùng; `privacy` chỉ biết `PersonalDataPort`; web chỉ import `packages/*`; `automation` không import `assistant`.

**Bên trong một module:** `domain/` (dữ liệu + hàm thuần) · `application/` (use case) · `infra/` · `http/` · `jobs/`. Ghi đi qua domain; đọc thẳng từ view `fw_semantic`. Lỗi nghiệp vụ trả `Result<T, E>`, ra HTTP thành Problem Details có `outcome`.

## 4. Các luồng chính

**Ghi một giao dịch** (nhập tay, chat, ảnh, giọng nói):
`đề xuất (proposed)` → người dùng xác nhận → kiểm lại điều kiện (phiên bản workspace, số dư) → module chủ ghi nhóm bút toán + outbox **trong một transaction**, idempotency key chặn ghi trùng → sự kiện `TransactionRecorded` → `planning` tính lại Tiêu được và cảnh báo → SSE `workspace.changed` làm mới các tab.

**Một lượt của Trợ lý:**
`POST` lượt (SSE) → dựng ngữ cảnh tối thiểu, che dữ liệu, kiểm đồng ý và mức quyền → tối đa 5 bước gọi tool (đọc: tool cố định, rồi Text-to-SQL; ghi: tạo `ActionProposal`; thiếu dữ liệu: `NEED_INPUT` → hỏi lại) → **kiểm số** từng câu so với kết quả tool → chọn mức thẻ bằng chứng → stream (ADR-0011, ADR-0012). Hủy lượt có endpoint riêng; lượt đã hủy không tạo đề xuất.

**Việc định kỳ:** không vòng lặp nào hỏi DB khi không có người dùng; Worker cron gọi `/internal/tick` mỗi giờ; việc nặng chạy trong request sinh ra nó (ADR-0003, ADR-0006).

**Deploy:** merge vào `main` → build image một lần → diễn tập migration trên branch Neon → migration thật (chỉ expand) → revision ứng viên 0% traffic + smoke → 100% traffic → deploy Pages → smoke đường đi giám khảo. Hỏng sau khi chuyển traffic thì tự quay về revision cũ (ADR-0008).

## 5. Những điều luôn đúng

| # | Bất biến | Ai giữ |
|---|---|---|
| 1 | Mọi nhóm bút toán cân theo từng loại tiền; tiền là `bigint` | `ledger`, property test |
| 2 | Bút toán đã ghi sổ không bị sửa hay xóa; sửa bằng bút toán đảo; chuỗi HMAC neo ra R2 | Trigger DB, `ledger` |
| 3 | Mọi lệnh ghi có idempotency key | `platform`, hợp đồng API |
| 4 | Dữ liệu tài chính chỉ đọc được trong workspace của mình | RLS + kiểm ở service |
| 5 | Admin không đọc bảng tài chính nếu người dùng không cấp quyền | Role DB `finweave_ops` |
| 6 | AI không ghi gì khi người dùng chưa xác nhận, trừ mức Tự động trong hạn mức do `automation` cấp phép | `assistant` + `automation` |
| 7 | Mọi con số AI nói ra trùng kết quả tool | Bước kiểm số |
| 8 | Hàm xếp hạng sản phẩm không nhận dữ liệu hoa hồng | Kiểu dữ liệu `RankingInput` |
| 9 | Không gửi dữ liệu sổ cho AI khi chưa có đồng ý mục đích; dữ liệu định danh được che | `assistant` gateway |
| 10 | Mã hóa fail closed; thiếu khóa thì dừng, không trả bản rõ | `platform/crypto` |

## 6. Tìm chi tiết ở đâu

| Cần biết | Đọc |
|---|---|
| Hệ thống phải làm gì | [`docs/requirements/srs.md`](docs/requirements/srs.md) và `docs/requirements/fr/` |
| Vì sao chọn X | [`docs/adr/`](docs/adr/README.md) |
| API | `docs/contracts/v2-t1-r5/openapi.json` |
| Dữ liệu | [`docs/data/data-design.md`](docs/data/data-design.md); `docs/data/schema.sql` khi đã sinh |
| Hành vi, máy trạng thái, thuật toán | [`docs/domain/behavior.md`](docs/domain/behavior.md) |
| Bảo mật | [`docs/security/security-design.md`](docs/security/security-design.md) |
| AI | [`docs/agent/ai-design.md`](docs/agent/ai-design.md) |
| Deploy, hạ tầng | [`docs/operations/deploy-infrastructure.md`](docs/operations/deploy-infrastructure.md) |
| Vận hành, SLO, backup | [`docs/operations/nfr-operations.md`](docs/operations/nfr-operations.md) |
| Thuật ngữ | [`docs/domain/glossary.md`](docs/domain/glossary.md) |

## 7. Hiện trạng so với đích

Code hiện tại chưa khớp hết kiến trúc trên. Các điểm lệch lớn đã ghi là khoảng trống ở từng file A (ví dụ G-NF-01 vòng lặp hỏi DB, G-D-01 thiếu `.dockerignore`, 41 route ngoài hợp đồng ở api-design.md, hai bộ agent ở ai-design.md). Chuyển dần theo kiểu thay từng phần, mỗi lần một module, test hành trình giữ xanh suốt quá trình (Lớp và đối tượng §16).
