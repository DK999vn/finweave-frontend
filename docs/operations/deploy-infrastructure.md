# Triển khai và hạ tầng: merge là lên production, hỏng thì quay lại trong một phút

> **Trạng thái:** đã chốt v1.1, ngày 29/11/2026; có ghi chú v1.2 từ thư mục B (mục "Ghi chú v1.2"). Đội đã trả lời các câu ở §18, ghi ở §19.
> **Đầu vào:**
> - SRS: NFR-18 (không âm thầm trả phí), NFR-21 (RPO/RTO), NFR-29 (bảo mật web), NFR-31 (host cố định), NFR-34 (gửi log/metric theo lô), NFR-36 (bản nộp không chứa bí mật).
> - Các file đã chốt v1.1: `constraints.md` (CON-B01 chi phí $0, CON-B02 thẻ phải có trần, CON-B03 dịch vụ ngủ, CON-T01 không ai trực 24/7, CON-T02 chỉ người được merge mới merge), `data-design.md` (Neon Singapore, Postgres 18, backup age → R2), `security-design.md` (không mua tên miền, khóa và secret, bucket lock, G-17), `nfr-operations.md` (D-NF-02 "để DB được ngủ", SLO, cảnh báo email, ngân sách băng thông backup), `test-strategy.md` (smoke đường đi giám khảo sau deploy), `ux-ui.md` (landing cùng origin, service worker), `api-design.md` (operation-RPC v2-t1-r5).
> - Code đọc ngày 29/11/2026: `.github/workflows/ci-cd-production.yml`, `Dockerfile.backend`, `Dockerfile.web`, `docker-compose.yml`, `infra/cloudflare/` (`wrangler.toml`, `worker-gateway.ts`, `pages.ts`, `admin-pages.ts`), `finweave-web/functions/v2/[[catchall]].ts`, `finweave-backend/src/runtime/` (`config.ts`, `main.ts`, `client-ip.ts`), `finweave-backend/RUNTIME.md`, `docs/guides/huong-dan-deploy-0-dong.md`.
>
> **Tiêu chí chọn:** miễn phí, rồi tốt nhất trong tầm giá, rồi đánh đổi.
> **Ký hiệu:** ✅ đã kiểm chứng; 🟡 cần kiểm lại; ⚠️ khoảng trống; **Chốt** là lựa chọn đề xuất.
> File này chọn host và con đường đưa code lên production. Mục tiêu vận hành (SLO, cảnh báo, backup) đã chốt ở `nfr-operations.md`; ở đây chỉ nói cách chạy chúng trên host đã chọn.

---

## 0. Tóm tắt quyết định

1. **Backend chạy trên Google Cloud Run ở Singapore** (`asia-southeast1`), hai service `fw-user` và `fw-ops`, tự tắt khi không ai dùng và tự bật khi có request. Cùng thành phố với Neon. Không có máy nào phải vá, service hỏng thì tự khởi động lại (CON-T01). Chi phí dự kiến 0–0,5 USD/tháng; **đội đã đồng ý thêm ngoại lệ tối đa 5 USD/tháng vào CON-B01** (Q1).
2. **Không cần tên miền, không cần tunnel.** Pages Functions gọi thẳng URL `*.run.app` qua HTTPS, kèm ID token do Google cấp. Request không có token bị Google chặn trước khi tới container, nên không tốn tiền.
3. **Merge vào `main` là tự deploy:** build image một lần → diễn tập migration trên branch Neon tạm rồi chạy thật → bản backend mới lên dạng "ứng viên", chưa nhận traffic → smoke → chuyển 100% traffic → deploy Pages → smoke đường đi của giám khảo. Hỏng ở bước nào thì dừng ở bước đó. Hỏng sau khi đã chuyển traffic thì tự quay về revision cũ, mất dưới một phút.
4. **Sửa ngay hai lỗi đóng gói:** repo không có `.dockerignore`, nên build từ thư mục làm việc sẽ chép cả `.local/` và `node_modules` của máy vào image (G-D-01); image chỉ có client Postgres 16 nên không dump được server Postgres 18 (G-D-03).
5. **Có trần chi tiêu cứng** (CON-B02): IAM chặn request lạ, giới hạn số instance, và ngân sách tự cắt traffic vào backend khi vượt 5 USD (đảo lại được bằng một lệnh).
6. **Backup hằng đêm chạy ngay tại Singapore** bằng Cloud Run Job: dữ liệu chưa mã hóa không ra khỏi region. Bản dump mã hóa bằng age rồi lên R2 có bucket lock.
7. **Log đi thẳng từ stdout vào Cloud Logging** (miễn phí 50 GiB/tháng, giữ 30 ngày). Grafana Cloud đọc metric có sẵn của Cloud Run để vẽ dashboard và gửi cảnh báo email. Không cần chạy Alloy ở production.
8. **Phương án B, nếu đội muốn đúng $0:** Oracle Always Free cộng Workers VPC. Đổi lại là nhiều việc vận hành hơn và phụ thuộc một tính năng beta (§3).

### 0.1. Thứ tự làm

1. Thêm `.dockerignore`, sửa `Dockerfile.backend` (G-D-01, G-D-03, G-D-04). Không cần chờ chọn host.
2. Dựng project `finweave-run` bằng script bootstrap: Artifact Registry, service account, Workload Identity Federation cho GitHub, Secret Manager, ngân sách (§13).
3. Gateway gắn ID token và luôn gửi `X-FW-Edge-Auth`; backend từ chối request thiếu header (G-D-05).
4. Đổi các vòng lặp worker sang "chạy trong request + nhịp mỗi giờ" (D-NF-02, G-D-07). Cloud Run chỉ cấp CPU khi đang xử lý request, nên bước này phải xong trước khi chuyển production.
5. Viết job migration và pipeline ứng viên → chuyển traffic (§7, §10).
6. Job backup và diễn tập khôi phục (§10.3).
7. Dashboard, cảnh báo, ngắt chi tiêu (§11, §14).
8. Runbook và viết lại hướng dẫn deploy cũ (G-D-10).

---

## 1. Hiện trạng (kiểm ngày 29/11/2026)

### 1.1. Đã tốt, giữ nguyên

- **CI đã có lớp vệ sinh tốt:** quét secret, Semgrep, `node tools/export-submission.mjs --check`, `pnpm audit --audit-level high`, test, build. Node 24.22.1 và pnpm 11.25.0 được ghim.
- **Deploy Pages tự động** khi push vào `main`, có cờ `vars.ENABLE_CLOUDFLARE_DEPLOY` và `environment: production`.
- **Backend kiểm cấu hình rất chặt lúc khởi động:** biến `FW_*` lạ thì dừng; secret file phải là file thường, không phải symlink, ≤ 16 KB; khóa 256 bit phải tách nhau; profile `ops` bắt buộc dùng pool DB riêng. Cấu hình sai thì process không lên, nên revision mới không bao giờ nhận traffic với cấu hình hỏng.
- **Tắt êm:** nhận `SIGTERM` thì đóng Fastify (chờ request đang chạy) rồi đóng pool DB.
- **Nghe cổng từ biến `PORT`** khi origin không có cổng, đúng cách Cloud Run truyền cổng.
- **Dockerfile nhiều stage, chạy bằng user `node`**, có stage chạy `tsc --noEmit`.
- **Gateway xóa `X-FW-Edge-Auth` mà trình duyệt gửi lên** trước khi gắn giá trị thật.
- **Migration có kiểm checksum**, chỉ áp bản còn thiếu, dùng credential riêng; process API không có quyền DDL (`RUNTIME.md`).

### 1.2. Khoảng trống

| Mã | Khoảng trống | Chỗ | Mức |
|---|---|---|---|
| G-D-01 | Repo không có `.dockerignore`. Stage `runner` chép `node_modules` của stage `deps` rồi mới chép cả `finweave-backend/`. Build từ thư mục làm việc thì: (1) `finweave-backend/.local/` lọt vào image, mà thư mục này có thể chứa secret; (2) `node_modules` cài trên Windows đè lên bản cài cho Linux. Build trong CI từ bản checkout thì an toàn, vì `.local/` bị gitignore và không được track ✅ | `Dockerfile.backend` dòng 29–31 | P0 |
| G-D-02 | Chưa có deploy tự động cho backend. Workflow chỉ deploy hai project Pages | `ci-cd-production.yml` | P1 |
| G-D-03 | Image runtime cài `postgresql16-client` (không dump được server Postgres 18) và `curl`; base `node:24-alpine` chưa ghim digest; chép toàn bộ `docs/` vào image (khoảng 195 MB, riêng `docs/execution` là 160 MB) | `Dockerfile.backend` dòng 4, 22, 27, 31 | P1 |
| G-D-04 | `HEALTHCHECK` luôn gọi cổng 4310, nên container profile `ops` (cổng 4311) luôn bị báo unhealthy | `Dockerfile.backend` dòng 39 | P2 |
| G-D-05 | Backend chỉ dùng `X-FW-Edge-Auth` để quyết định có tin `X-FW-Client-IP` hay không, chứ không từ chối request đi thẳng tới origin. Gateway chỉ gửi header khi đọc được IP người dùng | `client-ip.ts`; `worker-gateway.ts` dòng 237–241 | P1 |
| G-D-06 | Lệnh migration hiện là `node scripts/local-runtime.ts migrate`. Chưa có lệnh chạy với Neon production từ CI, chưa diễn tập trên branch, chưa đặt `lock_timeout` 🟡 | `RUNTIME.md` dòng 65–68 | P1 |
| G-D-07 | Các worker chạy trong process theo nhịp 2,5 giây (đã ghi ở G-NF-01). Trên host tự tắt khi rảnh, việc chạy sau khi đã trả response không được cấp CPU | `main.ts` khoảng dòng 150–168 | P1 |
| G-D-08 | `config.ts` từ chối secret file là symlink. Chưa biết file secret do Cloud Run mount vào có phải symlink, và có đọc được bằng user `node` không 🟡 | `config.ts` dòng 15–16 | P2, kiểm trên bản ứng viên |
| G-D-09 | **Đã xác nhận (Q4):** backend production đang chạy trên máy cá nhân. `fw-user` ở cổng 4310, `fw-ops` ở 4311, một proxy cục bộ ở cổng 44311 chia traffic user/admin, nối ra ngoài bằng quick tunnel `*.trycloudflare.com`. `UPSTREAM_BACKEND_URL` và `UPSTREAM_OPS_BACKEND_URL` là secret của Pages. Trái NFR-31: máy ngủ hoặc mất mạng thì cả hai cổng web trả 502/503; tunnel khởi động lại là đổi hostname, phải sửa secret và deploy lại; quick tunnel không stream SSE và không cam kết uptime | Máy cá nhân + Cloudflare Pages | **P0**, chuyển trước tiên |
| G-D-10 | Hướng dẫn deploy cũ ghi Postgres 16, tên miền `api.your-domain.com`, backup GPG lên Backblaze B2, và coi D1 là chỗ "đồng bộ" | `docs/guides/huong-dan-deploy-0-dong.md` | P2 |
| G-D-11 | `docker-compose.yml` dùng `postgres:16-alpine` và `grafana/alloy:latest` (đã ghi ở G-NF-07) | `docker-compose.yml` | P2 |
| G-D-12 | Không tìm thấy endpoint `/version` trong `finweave-backend/src` 🟡 | — | P2 |
| G-D-13 | Worker cron `finweave-edge-gateway` có `wrangler.toml` nhưng CI không deploy nó | `infra/cloudflare/wrangler.toml` | P2 |

---

## 2. D-DEP-01. Thành phần, topology, region

### 2.1. Các thành phần

| Thành phần | Chạy ở | Ghi chú |
|---|---|---|
| Web app và landing | Cloudflare Pages, project `finweave` | Landing và app cùng origin, hai bản build gộp vào một thư mục output trước khi deploy (UXUI) |
| Cổng admin | Pages, project `finweave-admin` | Sau Cloudflare Access (NFR-29, Security) |
| Gateway | Pages Functions (`/v2/*`, `/health`) | Proxy tới backend, gắn ID token và `X-FW-Edge-Auth` |
| Nhịp mỗi giờ | Worker `finweave-edge-gateway`, cron | Pages Functions không chạy cron được |
| API người dùng và job | Cloud Run `fw-user`, `asia-southeast1` | Các profile ingestion, market, forecast, agent, retention chạy trong cùng process |
| API vận hành | Cloud Run `fw-ops` | Chỉ nhận request từ gateway của admin |
| Backup, diễn tập khôi phục | Cloud Run Job `fw-backup` + Cloud Scheduler | §10.3 |
| DB | Neon, Singapore, Postgres 18 | data-design.md |
| Object storage | Cloudflare R2 | Backup (bucket lock 30 ngày), mốc niêm phong sổ cái, ảnh chứng từ |
| AI, giọng nói, email | Gemini, Groq, Azure Speech, Gmail | Gọi từ `fw-user` |
| Kho image | Artifact Registry, Singapore | Giữ 3 bản gần nhất |
| Log, metric, cảnh báo | Cloud Logging + Grafana Cloud Free | §11 |
| CI/CD | GitHub Actions | §7 |

### 2.2. Sơ đồ triển khai

```text
Trình duyệt (PWA, điện thoại và máy tính)
   │ HTTPS
   ▼
Cloudflare Pages: finweave.pages.dev, finweave-admin.pages.dev   (file tĩnh, phát từ edge gần người dùng)
   │ Pages Functions /v2/*, /health                   Worker cron, mỗi giờ ──┐
   │ gắn ID token Google + X-FW-Edge-Auth                                    │
   ▼                                                                          ▼
Google Cloud Run, Singapore:   fw-user (0 → 3 instance)        fw-ops (0 → 1 instance)
   │ TLS, endpoint pooler                    │
   ▼                                         ▼
Neon Postgres 18, Singapore  ◄─── fw-backup (Cloud Run Job, 02:00 +07) ───► R2 (mã hóa age, bucket lock 30 ngày)

fw-user ───► Gemini, Groq / Azure Speech, Gmail
stdout ───► Cloud Logging;   metric Cloud Run ───► Grafana Cloud (dashboard, cảnh báo email)
GitHub Actions ──(OIDC, không có khóa lâu dài)──► Artifact Registry, Cloud Run
GitHub Actions ──(API token chỉ sửa Pages và Workers)──► Cloudflare
```

### 2.3. Region và cách tách process

- **Mọi thứ có trạng thái và mọi compute đặt ở Singapore**, cạnh Neon. Mỗi lệnh ghi có vài lượt gọi SQL (NF §5.1); đặt backend xa thêm 30 ms là mất một phần lớn ngân sách 800 ms. Từ Cloud Run Singapore tới Neon Singapore chỉ khoảng 1–2 ms 🟡 (khác nhà cung cấp, cùng thành phố). Edge của Cloudflare vẫn phục vụ file tĩnh từ chỗ gần người dùng.
- **Tách hai service theo ranh giới tin cậy, không tách theo profile.** `ops` giữ `factorKey` và pool DB nghiệp vụ riêng (`config.ts` bắt buộc), nên phải là service riêng, service account riêng. Các profile còn lại chạy chung trong `fw-user` cho tới khi số liệu cho thấy cần tách. Ví dụ: OCR kéo p95 của API vượt SLO thì tách thành `fw-ingest`.
- **Nhiều zone:** Cloud Run là dịch vụ theo region, Google tự phân bố qua các zone 🟡. **Nhiều region:** không làm. Mất cả region Singapore thì dựng lại ở region khác từ image và bản dump, nằm trong RTO 1 ngày (NFR-21).

---

## 3. D-DEP-02. Nơi chạy backend

### 3.1. Yêu cầu

1. Gần Neon Singapore (§2.3).
2. Stream được (SSE) để chữ đầu tiên của Trợ lý hiện trong ≤ 2 giây (NF §4.2).
3. Chạy được Tesseract tiếng Việt, RAM ≥ 1 GiB.
4. Không cần tên miền (Security Q1).
5. Tự khởi động lại, không ai phải vá máy (CON-T01).
6. $0 (CON-B01). Nếu phải gắn thẻ thì phải có trần cứng (CON-B02).
7. Không phải máy cá nhân, không quick tunnel (NFR-31).
8. Không làm Neon thức vô ích (D-NF-02).

### 3.2. Các phương án

| Phương án | Chi phí | Ưu | Nhược |
|---|---|---|---|
| **A. Google Cloud Run, Singapore** | Mỗi tháng miễn phí 180.000 vCPU-giây, 360.000 GiB-giây và 2 triệu request ✅. Phần miễn phí được trừ theo giá Tier 1, còn Singapore là Tier 2 ✅, nên quy ra ít hơn con số trên một chút. Băng thông ra internet từ châu Á không có phần miễn phí ✅, khoảng 0,1–0,2 USD/GB 🟡. Ước 0–0,5 USD/tháng (§14) | Không có máy để vá; tự về 0 instance khi rảnh, tự bật khi có request; có sẵn URL HTTPS `*.run.app` nên không cần tên miền hay tunnel; hỗ trợ SSE ✅; timeout tối đa 60 phút ✅; mỗi lần deploy là một revision, chuyển traffic qua lại bằng một lệnh; GitHub deploy bằng OIDC, không giữ khóa; dùng chung billing account với Gemini (credit AI Pro có thể trừ vào 🟡) | Cần billing account có thẻ (đã có cho Gemini); lần đầu sau lúc rảnh chậm thêm vài giây 🟡; việc chạy sau khi trả response không có CPU; URL `*.run.app` là public nên phải bật IAM; log chuyển sang Cloud Logging |
| B. Oracle Always Free (ARM A1, 4 OCPU, 24 GB, Singapore) | $0, kể cả sau khi chuyển sang Pay As You Go (tài nguyên Always Free vẫn miễn phí) | Chạy liên tục, không có cold start; dư sức cho OCR; giữ nguyên Docker Compose và Alloy như hướng dẫn cũ | Máy rảnh bị thu hồi (CPU p95 dưới 20% trong 7 ngày, cùng các ngưỡng mạng và RAM) ✅, mà FinWeave phần lớn thời gian là rảnh; muốn tránh thì phải chuyển Pay As You Go, tức gắn thẻ mà không có trần cứng; A1 ở Singapore hay hết capacity 🟡; tự vá hệ điều hành, Docker, cloudflared (data-design.md đã loại cách tự vận hành vì CON-T01); không có tên miền thì phải đi qua Workers VPC (beta) và một Worker riêng; phải tự viết agent kéo image để deploy |
| C. Render Free, Singapore | $0 | Dễ dùng | Ngủ sau 15 phút không có request, bật lại mất tới khoảng một phút ✅; có thể bị restart bất cứ lúc nào ✅; dịch vụ free ở Singapore từng bị tắt tạm trong sự cố ngày 08/04/2026 ✅; RAM 512 MB 🟡, không đủ cho OCR |
| D. VPS trả phí ở Singapore (Hetzner, DigitalOcean, Vultr) | Khoảng 6–15 USD/tháng 🟡 | Đơn giản, chạy liên tục | Trái CON-B01; vẫn tự vá; vẫn vướng chuyện tên miền như B |
| E. Cloudflare Containers | Cần gói Workers Paid 5 USD/tháng ✅, trong đó có 25 GiB-giờ RAM và 375 vCPU-phút ✅ | Mọi thứ nằm trong Cloudflare, gọi qua binding | Phần có sẵn quá ít cho một container 1 GiB chạy nhiều giờ; container được đặt theo kiểu "Region: Earth" ✅ nên không ghim cạnh Neon được 🟡 |
| F. Máy cá nhân + quick tunnel | $0 | Không phải làm gì thêm | Trái NFR-31. Quick tunnel không hỗ trợ SSE, giới hạn 200 request đang xử lý cùng lúc, không cam kết uptime ✅ |

### 3.3. Chốt

**Chốt: A (đội đã chọn ở Q1).** Đây là phương án duy nhất đáp ứng cùng lúc cả tám yêu cầu ở §3.1, với chi phí gần bằng 0. Nó còn khớp sẵn với thiết kế "để DB được ngủ": backend và DB cùng ngủ khi không có ai, cùng thức khi có người.

**Đánh đổi chấp nhận:**

- **Cold start.** Lần mở đầu tiên sau khoảng 15 phút không có request chậm thêm vài giây 🟡. Che bằng hai cách: kiểm uptime từ bên ngoài mỗi 5 phút vào `/health` (không chạm DB), vừa đo NFR-31 vừa giữ instance ấm, tốn khoảng 860 vCPU-giây/tháng; và app gọi `/health` ngay lúc mở, nên container ấm lên trong lúc người dùng còn đang nhập OTP. Google không hứa giữ instance rảnh, nên vẫn có lúc lạnh 🟡. Trong khung giờ chấm có thể bật `min-instances=1` (Q3).
- **Vài cent băng thông mỗi tháng**, nên phải thêm ngoại lệ vào CON-B01 (Q1).
- **Phụ thuộc Google.** Giảm bằng image OCI chuẩn và file cấu hình service để trong repo. Chuyển sang host khác chỉ là đổi bước deploy.

**Đổi sang B khi:** đội không chấp nhận ngoại lệ chi phí; cold start đo được p95 > 5 giây mà bật `min-instances` thì vượt trần; hoặc xuất hiện việc phải chạy nền liên tục.

### 3.4. Cấu hình hai service

| Thuộc tính | `fw-user` | `fw-ops` |
|---|---|---|
| CPU, RAM | 1 vCPU, 1 GiB | 1 vCPU, 512 MiB |
| Số instance | tối thiểu 0, tối đa 3 | tối thiểu 0, tối đa 1 |
| Request đồng thời mỗi instance | 40 | 10 |
| Timeout request | 300 giây (stream Trợ lý, OCR) | 60 giây |
| Tính tiền | theo request (CPU chỉ được cấp khi đang xử lý request) | như `fw-user` |
| Khởi động | bật startup CPU boost; startup probe gọi `/health` | như `fw-user` |
| Ai gọi được | chỉ service account `edge-invoker` (IAM) | như `fw-user` |
| Service account khi chạy | `fw-user-rt`, chỉ đọc được secret của chính nó | `fw-ops-rt` |

**Kết nối Neon:** app dùng endpoint pooler, mỗi instance tối đa 5 kết nối (3 instance thì ≤ 15, cộng `fw-ops` ≤ 3). Migration và backup dùng endpoint trực tiếp. Pooler chạy chế độ transaction, nên phải rà xem app có dựa vào trạng thái phiên không: prepared statement có tên, advisory lock mức phiên, `SET` không kèm `LOCAL` 🟡. Lượt `/v2/ai/agent` tách 3 pha (`unitOfWork` đọc snapshot ngắn → gọi Gemini ngoài transaction với `0` kết nối giữ → `unitOfWork` ghi kết quả ngắn) để tránh cạn pool khi Gemini chậm; mọi lỗi 5xx ghi log JSON không PII kèm thống kê pool và trả `Retry-After: 5` khi `503`.

---

## 4. D-DEP-03. Đường từ edge tới backend, không cần tên miền

### 4.1. Cách chạy

1. Tạo service account `edge-invoker` chỉ có quyền `run.invoker` trên `fw-user` và `fw-ops`. Khóa JSON của nó cất trong secret của Pages và của Worker cron.
2. Gateway ký một JWT bằng WebCrypto, đổi lấy ID token với audience là URL của service, giữ token trong bộ nhớ của isolate khoảng 50 phút. Isolate mới thì tốn thêm khoảng 100–300 ms cho lần lấy token đầu 🟡.
3. Gateway gửi token trong header `X-Serverless-Authorization` 🟡 để không đụng `Authorization` của app. App dùng cookie cho phiên người dùng, nên thật ra header nào cũng được.
4. Google kiểm token trước khi request tới container. Request không có token bị trả 401/403 và không tính tiền, vì Cloud Run chỉ tính request tới được container ✅.
5. **Lớp thứ hai:** gateway luôn gửi `X-FW-Edge-Auth`, không chỉ khi có IP người dùng. Ở `FW_MODE=production`, backend từ chối mọi request thiếu header này, trừ `/health`. Lúc đổi secret, backend chấp nhận cả giá trị cũ lẫn mới (sửa G-D-05).

Phần code phải sửa nằm ở `worker-gateway.ts`, `pages.ts`, `admin-pages.ts` (một module nhỏ lấy và giữ token, khoảng 60 dòng) và `client-ip.ts`.

**Thứ tự bật, để không làm gãy bản N-1:** gateway luôn gửi header trước; backend chỉ bắt buộc header ở bản phát hành kế tiếp. Lần chuyển đầu tiên sang Cloud Run: deploy hai service có IAM, deploy gateway biết lấy token, rồi mới đổi `UPSTREAM_BACKEND_URL` sang URL `*.run.app`. Giữ host cũ chạy thêm vài ngày để quay lại được.

### 4.2. Vì sao không chọn các cách khác

| Cách | Lý do loại |
|---|---|
| Cho gọi không cần xác thực, chỉ kiểm shared secret trong app | Đơn giản hơn, nhưng request lạ vẫn tới container và vẫn bị tính tiền. Ai biết URL `*.run.app` là đốt được tiền |
| Quick tunnel (`trycloudflare.com`) | Không có SSE, giới hạn 200 request đang xử lý, không cam kết uptime, trái NFR-31 ✅ |
| Named tunnel có public hostname | Bắt buộc có tên miền trên Cloudflare ✅, mà đội đã quyết không mua |
| Load balancer + Cloud Armor | Khoảng 18 USD/tháng 🟡, trái CON-B01 |

### 4.3. Đổi khóa

- Khóa của `edge-invoker`: 90 ngày một lần. Tạo khóa mới, cập nhật secret, deploy, rồi xóa khóa cũ.
- `X-FW-Edge-Auth`: 90 ngày một lần, theo cách hai giá trị ở §4.1.
- Lộ khóa: xóa khóa trong IAM ngay. Gateway lỗi 401 cho tới khi có khóa mới; đó là hành vi đúng.

### 4.4. Nếu chọn phương án B (Oracle)

Dùng Workers VPC Service: chạy `cloudflared` trên VM, đăng ký `host:port` của backend làm một VPC Service, rồi Worker gọi qua binding ✅. VM không mở cổng nào ra internet. Workers VPC đang beta và miễn phí trên mọi gói Workers ✅. Chưa kiểm được Pages Functions có gắn thẳng binding VPC được không 🟡; nếu không, Pages Functions gọi một Worker gateway riêng qua service binding.

---

## 5. D-DEP-04. Môi trường

| Môi trường | Ở đâu | Dữ liệu | Dùng để |
|---|---|---|---|
| Local | `docker compose up -d --wait` (`postgres:18` ghim digest) + `pnpm dev` + `wrangler pages dev`, `FW_MODE=synthetic-local` | Seed tổng hợp | Phát triển |
| CI | GitHub Actions, service container `postgres:18` | Fixture | Test (test-strategy.md) |
| Preview của PR | URL preview của Pages | Không có backend: bộ biến Preview của Pages để trống `UPSTREAM_BACKEND_URL`, UI chạy mock | Xem giao diện. Code chưa merge không bao giờ chạm dữ liệu thật |
| Ứng viên | Revision mới của `fw-user` và `fw-ops`, có URL tag riêng, 0% traffic | DB production (migration đã chạy), chỉ dùng tài khoản Sandbox | Smoke trước khi chuyển traffic |
| Diễn tập migration | Branch Neon tạo từ production, xóa ngay trong cùng job | Bản sao production | Chỉ chạy migration và kiểm schema. Không ai đọc dữ liệu, log không in dữ liệu |
| Production | `fw-user`, `fw-ops`, branch `production` của Neon, hai project Pages | Thật + Sandbox | Người dùng và giám khảo |

**Không dựng staging chạy thường trực.** Branch của Neon dùng chung 100 CU-giờ/tháng với production, nên một staging thức thường xuyên sẽ ăn vào hạn mức của production. Với đội nhỏ, bản ứng viên cộng branch diễn tập bắt được gần hết các lỗi mà staging bắt. Xem lại khi có nhiều nhóm cùng làm hoặc khi phải test với đối tác bên ngoài.

**Build một lần, dùng cho mọi môi trường:** bản ứng viên và production chạy cùng một digest image; mỗi commit chỉ build Pages một lần.

**Tách tài khoản:** project GCP `finweave-run` riêng, tách khỏi project chứa khóa Gemini, nhưng chung billing account để hưởng phần miễn phí và credit. Neon một project; Cloudflare một account.

---

## 6. D-DEP-05. Build và đóng gói

### 6.1. Luật

1. **Ghim công cụ:** Node 24.22.1, pnpm 11.25.0 (đã có), base image ghim theo digest.
2. **Có `.dockerignore`** (sửa G-D-01), tối thiểu loại: `**/.env`, `**/.env.*` (trừ `.env.example`), `**/.local`, `**/node_modules`, `.git`, `_archive`, `finweave-web`, `tools`, `skills`, `sites`, `**/*.pem`, `**/*.key`, và `docs` (trừ đúng phần runtime cần đọc 🟡).
3. **Chỉ cài dependency production** vào image chạy (`pnpm deploy --prod` hoặc `pnpm install --prod --frozen-lockfile` ở stage riêng).
4. **Chỉ chép file runtime cần:** `package.json`, `src/`, cùng `knowledge-base/` và phần `docs/contracts` nếu runtime đọc 🟡. Không chép `database/migrations` (migration chạy từ CI), không chép `tests/`, `scripts/`.
5. **Bỏ `curl` và client Postgres khỏi image chạy.** Cloud Run tự probe `/health`; backup chạy bằng image riêng có client Postgres 18. Compose ở local dùng healthcheck bằng `node -e` theo cổng của từng profile (sửa G-D-03, G-D-04).
6. **Không thêm biến môi trường `FW_*` mới cho thông tin build**, vì `config.ts` sẽ dừng với `UNKNOWN_RUNTIME_ENVIRONMENT`. Ghi SHA, giờ build và bản contract (`v2-t1-r5`) vào file `version.json` lúc build; endpoint `/version` đọc file đó, không chạm DB (sửa G-D-12).
7. **Tag image bằng SHA của git, deploy bằng digest.** Không bao giờ dùng `latest`. Image có nhãn OCI (`org.opencontainers.image.source`, `.revision`).
8. **SBOM và provenance** sinh bằng `docker buildx --sbom=true --provenance=mode=max`. Trivy quét image; lỗ hổng HIGH hoặc CRITICAL đã có bản vá thì chặn deploy.
9. **Chỉ build `linux/amd64`** cho Cloud Run; chỉ cần thêm `arm64` nếu chọn phương án B.
10. **Mục tiêu cỡ image ≤ 300 MB** 🟡; image nhỏ thì cold start ngắn hơn.

### 6.2. Khung stage chạy (để định hướng, sửa code ở bước làm)

```dockerfile
FROM node:24.22.1-alpine@sha256:<digest> AS runner
RUN apk add --no-cache tesseract-ocr tesseract-ocr-vie   # giữ tên gói đang dùng
WORKDIR /app/finweave-backend
COPY --from=prod-deps /out/node_modules ./node_modules
COPY finweave-backend/package.json ./
COPY finweave-backend/src ./src
COPY --from=meta /out/version.json ./version.json
USER node
CMD ["node", "src/runtime/main.ts"]
```

### 6.3. Frontend

- Vite đã đặt tên file theo hash nội dung.
- Landing và app build riêng rồi gộp vào một thư mục output trước `wrangler pages deploy` (UXUI).
- Chỉ dùng biến `VITE_*` không bí mật lúc build (NFR-36). Không có cấu hình bí mật nào ở frontend.

---

## 7. D-DEP-06. Pipeline CI/CD

### 7.1. Các bước

```text
PR       ──► verify (giữ nguyên các bước đang có) + build image, không push + Trivy

merge    ──► verify
vào main ──► image: build một lần, push theo SHA, SBOM, Trivy
         ──► migrate: diễn tập trên branch Neon tạm → chạy thật (chỉ loại expand)
         ──► backend-candidate: deploy fw-user, fw-ops với --no-traffic --tag c-<sha7>;
             smoke trên URL tag (/health, /ready, /version, đường đi Sandbox)
         ──► backend-promote: chuyển 100% traffic; smoke qua finweave.pages.dev;
             hỏng thì tự chuyển traffic về revision cũ
         ──► web: wrangler pages deploy cho finweave và finweave-admin;
             wrangler deploy cho Worker cron (sửa G-D-13); smoke đường đi giám khảo (test-strategy.md)
         ──► ghi mốc deploy: GitHub deployment + annotation trên Grafana
```

### 7.2. Khi một bước hỏng

| Hỏng ở | Trạng thái để lại | Pipeline tự làm |
|---|---|---|
| verify, image | Không có gì thay đổi | Báo trên PR hoặc commit |
| Diễn tập migration | Không có gì thay đổi | Dừng |
| Migration thật | Schema đã có phần expand, code cũ vẫn chạy được | Dừng, báo P2, sửa tiến |
| Ứng viên | Revision mới nhận 0% traffic, revision cũ vẫn 100% | Dừng, báo P2 |
| Sau khi chuyển traffic | Traffic đang ở revision mới | Tự chuyển về revision cũ, báo P1 |
| Web | Backend mới chạy với web cũ (tương thích N-1, §9) | Dừng, báo P2; Pages vẫn giữ bản cũ |

### 7.3. Luật nhánh và quyền deploy

- **Trunk-based:** PR ngắn, merge vào `main` là deploy. Đây là continuous deployment, không có nút duyệt bằng tay.
- **Bảo vệ `main`:** bắt buộc qua PR, một người duyệt khác người viết, các check bắt buộc phải xanh, lịch sử thẳng, cấm force push. Chỉ người được merge mới merge (CON-T02).
- **CODEOWNERS** bắt buộc người chịu trách nhiệm duyệt khi PR đụng `.github/workflows/**`, `infra/**`, `Dockerfile*`, `finweave-backend/database/migrations/**`.
- **Environment `production`:** chỉ cho nhánh `main`, không có người duyệt thủ công, secret của production chỉ job chạy trong environment này đọc được.
- **Mỗi lúc chỉ một lần deploy:** `concurrency: { group: production, cancel-in-progress: false }`.
- **Khóa deploy:** biến repo `DEPLOY_FREEZE=true` làm các job deploy dừng ngay từ đầu. Dùng khi cần giữ nguyên hệ thống, ví dụ trong đợt chấm theo NFR-31.

### 7.4. Xác thực của pipeline

- **GCP:** Workload Identity Federation. GitHub cấp token OIDC, Google chỉ nhận token của đúng repo, đúng `refs/heads/main`, đúng environment `production`. Không có khóa GCP nào lưu trong GitHub.
- **Service account deploy** chỉ có: `run.developer` trên hai service, `iam.serviceAccountUser` trên hai service account chạy, `artifactregistry.writer` trên một repo image.
- **Smoke trên URL tag** dùng ID token lấy qua chính OIDC đó, với audience là URL của service.
- **Cloudflare:** API token chỉ có quyền sửa Pages và Workers Scripts của account.

### 7.5. Tốc độ và hạn mức

- Cache store của pnpm và cache layer của buildx trên GitHub Actions. Mục tiêu từ lúc merge tới lúc lên production ≤ 15 phút 🟡.
- **Phút chạy GitHub Actions:** repo public thì không giới hạn; repo private thì có 2.000 phút/tháng 🟡, và job Windows chạy hằng đêm (test-strategy.md) tính gấp đôi 🟡. Cần kiểm repo đang public hay private để đếm lại.
- **Bốn chỉ số DORA** lấy từ các bản ghi deployment của GitHub: số lần deploy, thời gian từ commit tới production, tỷ lệ deploy phải quay lại, thời gian khôi phục.

---

## 8. D-DEP-07. Cấu hình và secret lúc triển khai

| Ở đâu | Chứa gì | Ai đọc |
|---|---|---|
| File cấu hình service trong repo (`infra/gcp/fw-user.yaml`, `fw-ops.yaml`) | Biến không bí mật: `FW_PROFILE`, `FW_MODE=production`, `FW_CORS_ORIGIN`, `FW_SECRET_FILE=/secrets/fw/config.json`, `FW_ENABLE_DEMO_SANDBOX`; CPU, RAM, số instance; tên và version của secret được mount | Ai cũng xem được, sửa phải qua PR có CODEOWNERS |
| Secret Manager: `fw-user-config`, `fw-ops-config` | Secret file JSON (`databaseUrl`, `pepper`, `replayKey`, `factorKey` cho `ops`, `recoveryEpoch`…), mount thành file | Service account chạy của đúng service đó |
| Secret Manager: `fw-edge-secret` | `FW_EDGE_SHARED_SECRET` (đưa vào biến môi trường) | `fw-user-rt`, `fw-ops-rt` |
| Secret Manager: `fw-user-providers` | Khóa Gemini, Groq, Azure Speech, Gmail, Turnstile. Cách nạp các khóa này hiện chưa đọc kỹ trong code 🟡 | `fw-user-rt` |
| Secret Manager: `fw-backup-config` | Chuỗi kết nối của role backup, khóa R2, khóa API Neon, khóa công khai age | Service account của `fw-backup` |
| Pages, môi trường Production | `UPSTREAM_BACKEND_URL`, `UPSTREAM_OPS_BACKEND_URL` (hiện đang là secret; URL `*.run.app` không bí mật nên có thể để dạng biến), `EDGE_SHARED_SECRET`, khóa `edge-invoker` (secret) | Pages Functions |
| Pages, môi trường Preview | Để trống | — |
| Worker cron | Như Pages, thêm `CRON_SECRET` | Worker |
| GitHub environment `production` | ID của WIF provider (biến); chuỗi kết nối role migrator, khóa API Neon (có giới hạn theo project nếu Neon hỗ trợ 🟡), API token Cloudflare (secret) | Job trong environment `production` |

**Luật:**

1. Giá trị secret do owner nhập tay vào Secret Manager hoặc Cloudflare, không bao giờ nằm trong repo, image hay bản nộp (NFR-36).
2. **Mỗi revision ghim version cụ thể của secret, không dùng `latest`.** Quay về revision cũ là quay về đúng cấu hình cũ.
3. Giữ tổng số version secret đang bật ≤ 6 để nằm trong phần miễn phí của Secret Manager 🟡. Đổi secret xong thì tắt version cũ.
4. Cấu hình được kiểm lúc khởi động (đã có ở `config.ts`). Sai thì revision không qua startup probe và không bao giờ nhận traffic.
5. **Kiểm G-D-08 ngay ở bản ứng viên đầu tiên:** file secret mount vào có phải symlink không, user `node` có đọc được không. Nếu không đạt, entrypoint chép secret sang `/tmp` (bộ nhớ, quyền 0400) trước khi chạy app. Không nới lỏng phép kiểm trong `config.ts`.
6. **Cờ tính năng:** cờ tắt nhanh cho AI, OCR, Sandbox lưu trong DB, đổi qua admin 🟡 (CON-L07 đã yêu cầu công tắc tắt phân tích AI). Deploy là đưa code lên; bật tính năng cho người dùng là một việc riêng.

---

## 9. D-DEP-08. Phát hành và rollback

| Thành phần | Cách phát hành | Cách quay lại | Thời gian |
|---|---|---|---|
| Backend | Kiểu blue-green bằng revision: ứng viên 0% traffic, smoke, rồi chuyển 100% | `gcloud run services update-traffic fw-user --region=asia-southeast1 --to-revisions=<revision cũ>=100`, làm tương tự cho `fw-ops` | Dưới 1 phút 🟡 |
| Frontend | Mỗi lần deploy Pages là một bản trọn vẹn, đổi một lần | Nút Rollback trong danh sách deployment của Pages 🟡 | Dưới 1 phút |
| Schema DB | Expand rồi contract (§10.1) | Không chạy ngược migration; sửa tiến. Dữ liệu hỏng trong 6 giờ gần nhất thì dùng PITR (NF §9.3) | Theo NF §9.3 |
| Cấu hình, secret | Một revision mới | Quay về revision cũ (§8 luật 2) | Dưới 1 phút |
| Tính năng | Bật cờ | Tắt cờ | Tức thì 🟡 |

**Luật:**

1. **Bản N và N-1 phải chạy chung được.** Backend lên trước, frontend lên sau. Thay đổi API chỉ được thêm, không được đổi nghĩa hay bỏ; bỏ thì phải qua ít nhất một bản phát hành có đánh dấu "sắp bỏ". Kiểm contract trong CI đã có (`export-submission --check`, contract v2-t1-r5).
2. **Tab đang mở sau khi deploy web:** chunk cũ không còn trên Pages. App bắt sự kiện `vite:preloadError` và tải lại trang một lần; service worker đặt tên cache theo hash của bản build (UXUI).
3. **Tắt êm:** Cloud Run gửi `SIGTERM` rồi chờ khoảng 10 giây 🟡; backend đã đóng Fastify và pool DB đúng cách. Job đang chạy dở thì lease hết hạn, nhịp kế tiếp nhặt lại (§10.2).
4. **Probe:** startup probe gọi `/health` (không chạm DB). `/ready` có kiểm DB, chỉ chạy trong smoke lúc deploy (luật 4 của D-NF-02).
5. **Kiểm sau deploy:** smoke đường đi giám khảo qua Sandbox trên production (test-strategy.md), kiểm uptime mỗi 5 phút (NF §6.3).
6. **Chưa làm canary theo phần trăm.** Lưu lượng còn ít, chia 10% traffic không cho ra tín hiệu có nghĩa. Xem lại khi có hơn khoảng 1.000 người dùng hoạt động mỗi ngày.

---

## 10. D-DEP-09. Migration, job, backup

### 10.1. Migration

1. **Chạy thành job riêng trước khi deploy backend**, từ GitHub Actions trong environment `production`, bằng role migrator (owner của schema), qua endpoint trực tiếp của Neon (không qua pooler).
2. **Diễn tập trước:** tạo branch Neon từ đầu production (tạo tức thì, chép kiểu copy-on-write), chạy migration, kiểm schema và kiểm niêm phong sổ cái, rồi xóa branch ngay trong cùng job. Tốn vài phút compute ở 0,25 CU, không đáng kể so với 100 CU-giờ.
3. **Chỉ một runner tại một lúc:** nhóm `concurrency` của workflow, cộng advisory lock mức phiên trong runner (endpoint trực tiếp giữ được phiên). Mỗi phiên migration đặt `lock_timeout = '5s'` và `statement_timeout`; chờ khóa quá lâu thì lỗi và thử lại sau, không treo cả bảng.
4. **Expand rồi contract:**
   - Bản phát hành 1: thêm bảng hoặc cột cho phép trống; code ghi cả hai chỗ và đọc được cả hai.
   - Bù dữ liệu theo lô nhỏ, chạy trong nhịp mỗi giờ.
   - Bản phát hành 2 trở đi: code chỉ dùng chỗ mới.
   - Bỏ cột hoặc bảng cũ (contract) trong PR riêng, gắn nhãn `db-contract`, cách bản 1 ít nhất một lần phát hành, CODEOWNERS duyệt.
5. **Không sửa migration cũ** (CON-T02); runner đã kiểm checksum.
6. Cần thêm lệnh migration chạy được với Neon production từ CI (sửa G-D-06).

### 10.2. Job và nhịp định kỳ

- **Việc nặng chạy ngay trong request sinh ra nó**, có giới hạn thời gian. Ví dụ: OCR chạy trong request tải ảnh lên, UI hiện tiến trình (NFR-26). Việc dở hoặc lỗi được nhịp mỗi giờ quét lại. Đây đúng là "chạy theo sự kiện + quét định kỳ" đã chốt ở Hành vi §6 và D-NF-02.
- **Nhịp mỗi giờ:** Worker cron gọi `POST /internal/tick` (ID token + `CRON_SECRET`). Backend chạy các việc đến hạn trong tối đa 120 giây rồi trả kết quả tóm tắt. Job theo giờ cố định (Daily 18:00 +07, NFR-18) do cron đánh thức đúng giờ.
- **Chỉ một lần chạy tại một lúc:** dùng hàng lease trong bảng, hoặc `pg_try_advisory_xact_lock`. Không dùng advisory lock mức phiên ở đây, vì pooler chế độ transaction không giữ khóa qua các transaction.
- **Job idempotent và có lease hết hạn**, nên deploy giữa chừng cũng không mất việc. Payload của job có trường version 🟡 để bản mới đọc được job do bản cũ tạo.

### 10.3. Backup và diễn tập khôi phục

| Phương án | Ưu | Nhược |
|---|---|---|
| **A. Cloud Run Job `fw-backup` ở Singapore, Cloud Scheduler gọi lúc 02:00 +07** | Dữ liệu chưa mã hóa không ra khỏi Singapore; nằm trong phần miễn phí (Cloud Scheduler miễn phí 3 job mỗi billing account 🟡); credential backup ở Secret Manager | Thêm một image nhỏ (Postgres 18 + age + công cụ S3) |
| B. GitHub Actions chạy theo lịch | Đơn giản | Bản dump chưa mã hóa đi qua runner ở nước ngoài; credential có quyền đọc toàn bộ DB nằm trong GitHub; workflow theo lịch tự bị tắt sau 60 ngày repo không có hoạt động 🟡 |

**Chốt: A.**

- Role backup chỉ đọc và có `BYPASSRLS`. Không có quyền này thì `pg_dump` bị RLS chặn hoặc dump thiếu dữ liệu. Vì đây là role đọc được mọi thứ, chỉ `fw-backup` giữ nó.
- Dữ liệu chạy theo luồng `pg_dump --format=custom | age -r <khóa công khai> | tải lên R2`, không ghi file chưa mã hóa xuống đĩa.
- Bucket lock giữ 30 ngày (Security §11.4).
- Job kiểm cỡ DB và băng thông Neon đã dùng trong tháng trước khi chạy (NF §9.2).
- Xong việc thì ping heartbeat; quá 26 giờ không có heartbeat thì báo P2 (NF §7).
- **Diễn tập khôi phục hằng tháng** (NF §9.3) dùng cùng image ở chế độ `restore-drill`: tạo branch Neon, khôi phục bản mới nhất, kiểm niêm phong sổ cái, ghi thời gian thật, xóa branch.

---

## 11. D-DEP-10. Quan sát trên Cloud Run (đổi đường đi trong D-NF-05)

Mục tiêu và luật ở NF §6 giữ nguyên. Chỉ đổi đường vận chuyển:

| Loại | Trên Cloud Run | Chi phí |
|---|---|---|
| Log ứng dụng | JSON ra stdout, Cloud Run tự đưa vào Cloud Logging (bucket `_Default`, giữ 30 ngày) | Miễn phí 50 GiB/project/tháng ✅; giữ trong hạn mặc định thì không tốn phí lưu ✅ |
| Log thao tác quản trị trên GCP (ai đổi gì) | Bucket `_Required`, giữ 400 ngày, không tắt được | Miễn phí ✅ |
| Metric hạ tầng | Metric có sẵn của Cloud Run: số request theo mã trạng thái, độ trễ, số instance, thời gian tính tiền | Miễn phí 🟡 |
| Dashboard, cảnh báo | Grafana Cloud Free đọc qua data source Google Cloud Monitoring (có sẵn trong Grafana ✅); luật cảnh báo trong Grafana gửi email `[P1]`/`[P2]` (NF §7) | Miễn phí |
| Xem log từ Grafana (tùy chọn) | Plugin Google Cloud Logging. Plugin này không cảnh báo được; cần cảnh báo theo log thì tạo log-based metric rồi đọc qua Cloud Monitoring ✅ | Log-based metric tự tạo có thể tốn phí khi vượt phần miễn phí 🟡 |
| SLI theo loại lệnh | Mỗi dòng log có `op_class` (`read`/`write`) và độ trễ; một log-based metric dạng phân bố cho mỗi loại 🟡 | Nhỏ |
| Uptime | Worker cron mỗi 5 phút gọi `https://finweave.pages.dev/health` và `/health` của backend, không chạm DB (NF §6.3); lỗi hai lần liên tiếp thì cảnh báo | Miễn phí |
| Log bảo mật và audit 12 tháng | Không đổi: Postgres + R2 (NF §6.4) | — |

- Cách này tự sửa G-NF-02: app không còn gọi Grafana sau mỗi dòng log.
- Alloy chỉ còn dùng ở local, hoặc ở phương án B.
- Grafana cần một service account chỉ đọc (`monitoring.viewer`, `logging.viewer`) có khóa JSON, đổi 90 ngày một lần.

---

## 12. D-DEP-11. Mạng, edge, cache

- **Không có tên miền riêng** (Security Q1). Hai URL công khai là `finweave.pages.dev` và `finweave-admin.pages.dev`. URL `*.run.app` không đưa ra ngoài, và dù có ai biết thì IAM vẫn chặn.
- **TLS tự động ở mọi chặng:** trình duyệt → Pages, gateway → Cloud Run, Cloud Run → Neon (`sslmode=verify-full`, thêm `channel_binding=require` nếu driver hỗ trợ 🟡).
- **Cache** khai trong file `_headers` của Pages:
  - File có hash: `public, max-age=31536000, immutable`.
  - `index.html`, `sw.js`, manifest: `no-cache`.
  - API: `no-store` (api-design.md).
  - Không cần xóa cache khi deploy, vì mỗi deployment của Pages là một bản trọn vẹn.
- **Không cần IP tĩnh cho đường ra:** gói Free của Neon không có danh sách IP cho phép, nên chỉ dựa vào TLS và mật khẩu mạnh.
- **Không có kết nối riêng tới DB** (Private Link) ở gói Free; chấp nhận, vì đã có TLS kiểm chứng chỉ.
- **Giới hạn tần suất và Turnstile** ở edge đã chốt ở api-design.md §4.4 và Security.

---

## 13. D-DEP-12. Hạ tầng dưới dạng code

| Thứ | Nằm ở | Cách áp dụng |
|---|---|---|
| Worker cron, biến, binding | `infra/cloudflare/wrangler.toml` | `wrangler deploy` trong pipeline |
| Header và route của Pages | `_headers`, `_routes.json` trong thư mục output | Đi cùng mỗi lần deploy Pages |
| Service Cloud Run | `infra/gcp/fw-user.yaml`, `fw-ops.yaml` (định dạng service của Knative) | Pipeline thay digest image vào rồi `gcloud run services replace` |
| Phần dựng một lần | `infra/gcp/bootstrap.sh`, chạy lại nhiều lần không sao: bật API, Artifact Registry kèm luật dọn (giữ 3 image), các service account và quyền, WIF giới hạn theo repo/nhánh/environment, ngân sách, Scheduler, job backup | Owner chạy một lần, sau đó chạy lại khi đổi |
| Giá trị secret | Không nằm trong repo | Owner nhập tay |

- **OpenTofu để sau**, khi có hơn một môi trường hoặc hơn hai người cùng quản lý hạ tầng. Khi đó state để từ xa trên R2 (backend kiểu S3) 🟡.
- **Phát hiện lệch cấu hình (P2):** job hằng tuần so `gcloud run services describe` với file YAML.
- **Quét cấu hình (P2):** Trivy quét Dockerfile và YAML.
- **Nhãn tài nguyên:** `app=finweave`, `env=prod`, `component=<tên>` để đọc chi phí theo thành phần.

---

## 14. D-DEP-13. Chi phí, hạn mức, trần cứng

### 14.1. Chi phí hằng tháng dự kiến

| Dịch vụ | Phần miễn phí | Dự kiến dùng | Tiền |
|---|---|---|---|
| Cloud Run service (`fw-user`, `fw-ops`) | 180.000 vCPU-giây, 360.000 GiB-giây, 2 triệu request (quy theo giá Tier 1) ✅ | Khoảng 10.000 vCPU-giây: 50 người dùng × 30 request/ngày × 0,15 giây, cộng kiểm uptime, nhịp mỗi giờ, OCR | 0 |
| Cloud Run Job (`fw-backup`) | 240.000 vCPU-giây, 450.000 GiB-giây ✅ | Vài phút mỗi đêm | 0 |
| Băng thông ra từ Cloud Run | Không có cho châu Á ✅ | 0,5–2 GB | Khoảng 0,05–0,3 USD 🟡 |
| Artifact Registry | 0,5 GB 🟡 | 3 image × khoảng 0,2 GB 🟡 | Khoảng 0–0,02 USD |
| Secret Manager | 6 version đang bật, 10.000 lần đọc 🟡 | 5 secret | 0 |
| Cloud Scheduler | 3 job mỗi billing account 🟡 | 2 (backup, diễn tập) | 0 |
| Cloud Logging | 50 GiB/project ✅ | < 1 GiB | 0 |
| Pages, Pages Functions, Worker | 100.000 request/ngày; Pages Functions tính như Workers ✅ | < 10.000/ngày | 0 |
| R2 | 10 GB 🟡 | < 1 GB | 0 |
| Neon Free | NF §2.2 | NF §2.2 | 0 |
| GitHub Actions | Repo public: không giới hạn; private: 2.000 phút 🟡 | §7.5 | 0 |
| Grafana Cloud Free | NF §6 | NF §6 | 0 |
| **Cộng** | | | **Khoảng 0–0,5 USD/tháng**, trừ vào credit AI Pro nếu credit áp được cho Cloud Run 🟡 |

**Giữ một instance luôn chạy** (Q3): 1 vCPU và 1 GiB tính theo giá lúc rảnh 0,0000025 USD mỗi vCPU-giây và mỗi GiB-giây ✅, ra khoảng 0,43 USD/ngày. Có thể một phần nằm trong phần miễn phí 🟡.

### 14.2. Trần cứng (CON-B02)

Ngân sách của Google chỉ gửi thông báo, không tự chặn chi tiêu, và số liệu chi phí về chậm ✅. Vì vậy cần bốn lớp:

1. **IAM:** request không có ID token không tới container, nên không tính tiền ✅ (§4.1).
2. **Giới hạn instance** (§3.4). Trần lý thuyết nếu cả ba instance của `fw-user` bận suốt một tháng là khoảng 200 USD, nên lớp này chưa đủ.
3. **Ngân sách của project `finweave-run`:** email ở 1 và 3 USD. Ở 5 USD, Pub/Sub gọi một Cloud Run function nhỏ đổi ingress của `fw-user` và `fw-ops` sang `internal`: backend ngừng nhận request, báo P1, mở lại bằng một lệnh (runbook R5). Đây là cách Google hướng dẫn để kiểm soát tài nguyên theo thông báo ngân sách ✅.
   - Không dùng cách tắt billing của project: cách đó dừng mọi dịch vụ, kể cả phần miễn phí, và tài nguyên có thể bị xóa dần ✅.
   - Google đã có "spend cap" tự dừng dịch vụ, nhưng chưa rõ áp được cho Cloud Run không 🟡. Nếu áp được thì dùng thay cho function.
4. **Giới hạn tần suất ở edge** (api-design.md §4.4, Sandbox theo CON-B02) giữ lưu lượng bình thường ở mức nhỏ.

Trần chi phí AI nằm ở project AI, theo ai-design.md và Security §10.3.

### 14.3. Ngưỡng xem lại

- Băng thông ra > 5 GB/tháng.
- Compute > 50% phần miễn phí trong hai tháng liền.
- Cold start p95 > 5 giây.

Chạm một ngưỡng thì báo P2 và xem lại cấu hình (RAM, số request đồng thời, `min-instances`). Ngưỡng nâng gói Neon vẫn theo NF §10.2.

---

## 15. D-DEP-14. Quyền truy cập, runbook, kiểm soát

### 15.1. Quyền

| Ai | Có quyền |
|---|---|
| Hai owner (một người chính, một người dự phòng) | Owner của project GCP, account Cloudflare, Neon, admin của repo GitHub. Đăng nhập bằng khóa bảo mật phần cứng hoặc passkey |
| Người được merge (CON-T02) | Merge vào `main`, việc deploy chạy tự động. Không có quyền trực tiếp vào Cloud Run |
| GitHub Actions (qua WIF) | Deploy hai service, đẩy image, chạy migration (dùng secret của environment `production`) |
| `fw-user-rt`, `fw-ops-rt` | Đọc secret của chính service đó |
| `edge-invoker` | `run.invoker` trên hai service |
| `fw-backup-rt` | Đọc `fw-backup-config` |
| `grafana-reader` | `monitoring.viewer`, `logging.viewer` |
| `budget-guard` | Chỉ đổi ingress của hai service 🟡 (vai trò tự tạo) |

### 15.2. Runbook (mỗi cái tối đa khoảng 5 lệnh, theo CON-T01)

- **R1. Deploy:** merge PR, theo dõi workflow.
- **R2. Quay backend về bản trước:** `gcloud run revisions list --service=fw-user --region=asia-southeast1`, rồi `update-traffic` như ở §9; làm tương tự cho `fw-ops`.
- **R3. Quay web về bản trước:** Cloudflare → Pages → Deployments → Rollback.
- **R4. Khôi phục dữ liệu:** NF §9.3; `gcloud run jobs execute fw-backup --args=restore-drill` để dựng branch từ bản dump.
- **R5. Mở lại sau khi bị ngắt chi tiêu:** xem nguyên nhân trong Billing, rồi `gcloud run services update fw-user --ingress=all` (cùng lệnh cho `fw-ops`).
- **R6. Đổi secret:** §4.3 và §8.
- **R7. Dựng lại từ đầu:** chạy `bootstrap.sh` trong project mới, nhập secret từ bản ngoại tuyến, khôi phục bản dump, chạy pipeline.

### 15.3. Kiểm soát

- **Phá kính (break-glass):** owner đăng nhập trực tiếp khi pipeline không dùng được. Mọi thay đổi trên GCP được ghi trong log quản trị 400 ngày ✅. Sau đó ghi biên bản sự cố và đổi các khóa đã chạm vào.
- **Nhật ký deploy:** các bản ghi deployment của GitHub (SHA, giờ, người merge) và annotation trên dashboard Grafana.
- **Tách người viết và người duyệt:** luật bảo vệ nhánh và CODEOWNERS (§7.3).
- **Thử dựng lại từ đầu mỗi học kỳ một lần** (R7), đo thời gian thật so với RTO 1 ngày.

---

## 16. Ví dụ: một thay đổi ở OCR đi tới production

1. PR thêm cột `ocr_confidence` cho phép trống (expand). Code mới ghi cột này, và vẫn chạy đúng khi cột trống.
2. CI: test, build image, Trivy. Người duyệt khác người viết; CODEOWNERS duyệt vì PR có migration.
3. Merge: diễn tập migration trên branch Neon, rồi chạy thật với `lock_timeout` 5 giây.
4. Bản ứng viên: smoke bằng Sandbox, tải ảnh hóa đơn mẫu lên, kiểm kết quả vào hàng chờ duyệt có độ tin cậy.
5. Chuyển 100% traffic. Web mới hiện cột "độ tin cậy".
6. OCR p95 vượt SLO sau deploy: tắt cờ của luồng OCR mới, hoặc quay revision (R2). Cột mới vẫn nằm đó, vô hại.
7. Ít nhất một bản phát hành sau, nếu bỏ cột cũ thì làm trong PR riêng có nhãn `db-contract`.

---

## 17. Đối chiếu với SRS và các file đã chốt (để sửa ở bước thư mục B)

| Mục | Đang ghi | Theo file này | Cần sửa |
|---|---|---|---|
| SRS NFR-31 | "Host cố định chạy liên tục (VPS hoặc cloud)" | Cloud Run: cloud managed, tự bật khi có request; kiểm uptime từ ngoài; `min-instances=1` trong đợt chấm nếu đội chọn (Q3) | Viết rõ "luôn truy cập được" thay cho "chạy liên tục" |
| SRS NFR-34 | Metric gửi theo lô qua collector | Cloud Run tự thu log và metric; app không gọi Grafana sau mỗi request | Ghi thêm cách làm trên Cloud Run |
| SRS NFR-36 | Bản nộp không chứa `.local/`, `.env` | Thêm `.dockerignore` cùng danh sách loại trừ | Thêm image Docker vào phạm vi của NFR-36 |
| `constraints.md` CON-B01 | Chỉ hai ngoại lệ | Thêm ngoại lệ thứ ba (Q1 = A) | **Đã sửa 29/11** |
| `nfr-operations.md` §6.1 | Log → Alloy → Grafana Cloud | §11 | **Đã sửa 29/11** (ghi chú đường đi trên Cloud Run) |
| `data-design.md` (backup) | `pg_dump` + age → R2 | Không đổi; chỉ chốt chỗ chạy (Cloud Run Job ở Singapore) | Thêm một dòng |
| `docs/guides/huong-dan-deploy-0-dong.md` | Postgres 16, tên miền, B2/GPG, D1 | Toàn bộ file này | Viết lại (G-D-10) |

---

## 18. Cần bạn quyết định

1. **Q1. Chạy backend ở đâu?**
   - **A. Google Cloud Run Singapore** (đề xuất): gần như miễn phí, không phải vá máy, deploy và rollback tốt nhất. Phải thêm vào CON-B01 ngoại lệ "dùng Google Cloud ngoài phần miễn phí, tối đa 5 USD/tháng, có trần cứng" (§14.2), dự kiến chỉ tốn 0–0,5 USD.
   - B. Oracle Always Free: đúng $0, nhưng phải tự vận hành máy, phụ thuộc Workers VPC (beta), và dễ không xin được máy ở Singapore.
   - C. VPS trả phí 6–15 USD/tháng.
2. **Q2. Billing và trần cứng:** dùng chung billing account đang trả cho Gemini, nhưng đặt Cloud Run trong project riêng `finweave-run`, vượt 5 USD trong tháng thì tự ngắt traffic vào backend (đảo lại được)? (Đề xuất: có.) Nếu không muốn backend bị ngắt, chọn "chỉ gửi email", nhưng khi đó không còn trần cứng theo CON-B02.
3. **Q3. Trong khung giờ chấm, có giữ một instance luôn chạy không?** Khoảng 0,43 USD/ngày, tránh hẳn cold start. Không giữ thì dựa vào kiểm uptime 5 phút và ping lúc mở app ($0), thỉnh thoảng vẫn có lần chậm vài giây. (Đề xuất: không giữ; bật chỉ khi số đo cold start trên bản ứng viên xấu.)
4. **Q4. Thông tin cần bạn xác nhận:** backend production hiện chạy trên máy nào (giá trị `UPSTREAM_BACKEND_URL` trong Cloudflare Pages)? Mình không xem được vì trang đó cần đăng nhập. Nếu đang là máy cá nhân hoặc quick tunnel thì nên chuyển trước tiên.

---

## 19. Câu trả lời của đội (29/11/2026)

1. **Q1. Host backend: Cloud Run Singapore** (§3). CON-B01 có thêm ngoại lệ: Google Cloud ngoài phần miễn phí, tối đa 5 USD/tháng, có trần cứng.
2. **Q2. Có trần cứng:** dùng chung billing account với Gemini, Cloud Run nằm trong project riêng `finweave-run`; vượt 5 USD trong tháng thì tự đổi ingress của `fw-user`, `fw-ops` sang `internal`, báo P1, mở lại bằng runbook R5 (§14.2).
3. **Q3. Không giữ instance luôn chạy.** Dựa vào kiểm uptime 5 phút và ping lúc mở app. Chỉ bật `min-instances=1` trong khung giờ chấm nếu cold start đo trên bản ứng viên có p95 > 5 giây.
4. **Q4. Hiện trạng:** backend đang chạy trên máy cá nhân qua quick tunnel (G-D-09, nâng lên P0). Thứ tự làm ở §0.1 giữ nguyên; bước chuyển sang Cloud Run (§4.1, "Thứ tự bật") là việc đầu tiên sau khi sửa Dockerfile. Giữ máy cá nhân chạy song song vài ngày sau khi chuyển để quay lại được.

---

## Ghi chú v1.2 (29/11/2026): điều chỉnh sau khi hoàn thiện thư mục B

Những dòng dưới đây thay cho nội dung tương ứng ở trên. Nguồn: thư mục B, file `fr-rationale.md` (đã có 3 vai đọc lại), `reliability-release-compliance.md`, `architecture-overview.md`.

- **Kiểm uptime** (§11, §3.3): dùng Worker cron mỗi 5 phút như NF §6.3, không dùng Grafana Synthetic Monitoring (đã sửa bảng §11).
- **Gửi thư mà giữ thời gian phản hồi như nhau** (FR-AUTH-04): Cloud Run chỉ cấp CPU trong lúc xử lý request, nên thư đi qua outbox, và gateway gọi thêm một request phụ để xả outbox bằng `ctx.waitUntil` 🟡. Cách khác là Cloud Tasks; kiểm khi làm.
- **Pages Function trên `/`:** chuyển hướng người đã có cookie phiên sang `/dashboard` ngay ở edge (FR-LAND-01).
- **Turnstile** chỉ chạy ở trang xác thực và `/sandbox`; CSP mở `challenges.cloudflare.com` chỉ cho các trang này.

---

## Phụ lục A. Các tầng trong bản brainstorm gốc: đã chốt ở đâu

| Tầng gốc | Chốt ở |
|---|---|
| 0. Đầu vào, ràng buộc, TCO | §1, §3.1, §14 |
| 1. Topology, region, tách process | §2 |
| 2. Nền tảng chạy | §3 |
| 3. Môi trường | §5 |
| 4. Build, đóng gói | §6 |
| 5. Pipeline CI/CD | §7 |
| 6. Cấu hình, secret | §8 |
| 7. IaC | §13 |
| 8. Phát hành, rollback | §9 |
| 9. Dữ liệu, thành phần có trạng thái | §10 |
| 10. Domain, mạng, edge | §4, §12 |
| 11. Chi phí, dung lượng | §14 |
| 12. Tài liệu, quyền truy cập | §15 |
| Ví dụ OCR | §16 |
| Thứ tự làm | §0.1 |
| Các dòng "Mobile" ở Phần 2 | Không áp dụng: SRS v4 đã bỏ Android |
| Kubernetes, GitOps, nhiều vùng, canary tự phân tích | Chưa cần; xem lại khi có số liệu (§2.3, §9 luật 6) |

## Nguồn

- Nội bộ: code và tài liệu liệt kê ở đầu file, đọc ngày 29/11/2026.
- Google Cloud: [Cloud Run pricing](https://cloud.google.com/run/pricing) · [HTTP streaming và SSE trên Cloud Run](https://cloud.google.com/blog/products/serverless/cloud-run-now-supports-http-grpc-server-streaming) · [Timeout của request](https://docs.cloud.google.com/functions/docs/configuring/timeout) · [Secret cho service](https://docs.cloud.google.com/run/docs/configuring/secrets) · [Giá Google Cloud Observability](https://cloud.google.com/products/observability/pricing) · [Kiểm soát tài nguyên theo thông báo ngân sách](https://docs.cloud.google.com/billing/docs/how-to/control-usage) · [Tắt billing theo thông báo](https://docs.cloud.google.com/billing/docs/how-to/disable-billing-with-notifications) · [Spend cap](https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps)
- Grafana: [Data source Google Cloud Monitoring](https://grafana.com/docs/grafana/latest/features/datasources/stackdriver/) · [Plugin Google Cloud Logging](https://grafana.com/grafana/plugins/googlecloud-logging-datasource/)
- Cloudflare: [Workers VPC](https://developers.cloudflare.com/workers-vpc/) · [Workers VPC open beta](https://blog.cloudflare.com/workers-vpc-open-beta/) · [Giá Containers](https://developers.cloudflare.com/containers/pricing/) · [Giá Workers, gồm Pages Functions](https://developers.cloudflare.com/workers/platform/pricing/) · [Quick Tunnels](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/)
- Render: [Deploy for Free](https://render.com/docs/free) · [Sự cố Singapore ngày 08/04/2026](https://status.render.com/incidents/1sjd0k0fstjs)
- Oracle: [Always Free Resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)

## Phụ lục B. Bản brainstorm gốc (giữ nguyên để đối chiếu)

<details>
<summary>Mở để xem bản gốc trước ngày 29/11/2026</summary>

# **Phần 1 — Hạng mục 8: Triển khai và hạ tầng**

Hạng mục 8 trả lời các câu hỏi:

* Phần mềm **chạy ở đâu** và **được đóng gói ra sao**.  
* Code đi từ máy dev lên production **bằng con đường nào**.  
* Một thay đổi được **phát hành và rút lại** như thế nào.

Phân biệt với hai hạng mục lân cận:

* **Hạng mục 1** chọn kiểu kiến trúc và nơi chạy ở mức tổng thể.  
* **Hạng mục 9** lo phần vận hành khi hệ thống đã chạy: hiệu năng, giám sát, backup.  
* **Hạng mục 8** là con đường nối giữa hai hạng mục đó.

Mục tiêu của dự án thật là làm cho việc **deploy trở nên nhàm chán**: tự động, lặp lại được, rút lại được trong vài phút. Các team lớn đo điều này bằng bốn chỉ số DORA:

* Tần suất deploy.  
* Thời gian từ lúc commit tới lúc lên production.  
* Tỷ lệ deploy gây lỗi.  
* Thời gian khôi phục sau khi deploy lỗi.

### **Tầng 0 — Đầu vào và ràng buộc**

* **Các thành phần cần chạy:** frontend, API phía user, API phía ops, worker, scheduler, DB, cache, queue, object storage.  
* **Yêu cầu từ các hạng mục khác:**  
  * Mục tiêu uptime, RPO/RTO (hạng mục 9).  
  * Nơi đặt dữ liệu theo luật (hạng mục 7).  
  * Ngân sách.  
* **Năng lực vận hành của team:** ai vá máy chủ, ai trực khi có sự cố. Đây thường là yếu tố quyết định giữa dịch vụ managed và tự vận hành.  
* **Dạng tải:**  
  * Đều đặn trong ngày.  
  * Dồn theo giờ cao điểm (ví dụ 9h sáng khi thị trường mở cửa).  
  * Dồn theo sự kiện.  
* **Tổng chi phí sở hữu (TCO):** không chỉ tiền hóa đơn cloud mà gồm cả **giờ công** của người vận hành.

### **Tầng 1 — Topology triển khai**

* **Deployment diagram:** UML deployment diagram (môn học) hoặc C4 deployment diagram (ngoài công ty). Sơ đồ gồm:  
  * Node.  
  * Môi trường thực thi.  
  * Artifact.  
  * Đường kết nối giữa các node.  
* **Mỗi thành phần chạy ở đâu:**  
  * Edge: CDN, Pages, Workers.  
  * Compute: VM, container hoặc serverless.  
  * Dịch vụ dữ liệu managed.  
* **Tách process theo vai trò:** API user, API ops, worker, scheduler. Mỗi loại được deploy và scale độc lập. Hai profile `user`/`ops` của FinWeave là một ví dụ.  
* **Số instance và độ phủ:**  
  * Một vùng hay nhiều vùng (region).  
  * Nhiều zone (AZ) trong cùng một vùng.  
  * Active-passive hay active-active.  
* **Chọn region:** độ trễ tới người dùng (Singapore cho người dùng VN), luật đặt dữ liệu, dịch vụ có sẵn ở vùng đó không, giá.  
* **Mạng:**  
  * Mạng con công khai và mạng con riêng.  
  * Đường vào (ingress) và đường ra (egress).

### **Tầng 2 — Nền tảng chạy**

| Loại | Ví dụ | Ưu | Nhược |
| ----- | ----- | ----- | ----- |
| VPS / VM | Hetzner, DigitalOcean, nhà cung cấp VN | Rẻ, toàn quyền kiểm soát | Tự vá, tự trực, tự scale |
| PaaS | Render, Railway, Fly.io | Nhanh, gần như không phải vận hành | Đắt dần khi lớn, bị giới hạn bởi nền tảng |
| Nền tảng container | Cloud Run, ECS Fargate, Azure Container Apps | Cân bằng giữa linh hoạt và công vận hành | Gắn với một nhà cung cấp |
| Kubernetes | EKS, GKE, k3s | Rất mạnh, chuẩn hóa | Phức tạp, cần người chuyên trách |
| Serverless function | Lambda, Cloudflare Workers | Không dùng thì không tốn tiền (scale to zero) | Khởi động lạnh, giới hạn thời gian chạy, runtime riêng |
| Máy nhà \+ tunnel | cloudflared | Miễn phí | Chỉ hợp cho demo |

* **Việc chạy lâu phải đặt ở nơi cho phép chạy lâu.** Ví dụ worker OCR không đặt được trong edge function vì bị giới hạn thời gian.  
* **Dịch vụ có trạng thái nên dùng bản managed:**  
  * DB: Neon, RDS, Cloud SQL, Supabase.  
  * Cache: Upstash.  
  * Queue: SQS, Cloudflare Queues.  
  * Object storage: S3, R2.

### **Tầng 3 — Môi trường**

* **Danh sách môi trường:**  
  * Local.  
  * Dev / integration.  
  * Staging (pre-prod).  
  * Production.  
  * Preview riêng cho từng pull request.  
  * Sandbox cho đối tác.  
* **Các môi trường càng giống nhau càng tốt (dev/prod parity, theo 12-factor):** cùng image, chỉ khác cấu hình.  
* **Build một lần, đẩy dần qua các môi trường:** artifact đã test ở staging chính là artifact lên production. Không build lại cho từng môi trường.  
* **Tách tài khoản / project cloud riêng cho từng môi trường:**  
  * Hỏng một môi trường không lan sang môi trường khác.  
  * Phân quyền rõ ràng hơn.  
* **Dữ liệu theo môi trường:**  
  * Dùng dữ liệu seed hoặc dữ liệu đã ẩn danh.  
  * **Không bao giờ** copy dữ liệu production xuống môi trường thấp hơn.  
* **Môi trường dùng xong là hủy (ephemeral):** tự tắt khi không dùng, tự xóa khi PR đã merge.  
* **Môi trường local:**  
  * Một lệnh là dựng xong.  
  * Docker Compose cho các dịch vụ phụ thuộc; devcontainer.  
  * Giả lập dịch vụ cloud trên máy: LocalStack, `wrangler dev`.  
  * Có script seed dữ liệu.

### **Tầng 4 — Build và đóng gói**

* **Build tái lập được:**  
  * Lockfile.  
  * Ghim phiên bản Node, base image và các công cụ build (`.nvmrc`, trường `engines`).  
* **Loại artifact:**  
  * Container image.  
  * Bundle tĩnh cho frontend.  
  * File cài đặt mobile (AAB, IPA).  
  * Bundle cho serverless.  
* **Viết Dockerfile chuẩn:**  
  * Build nhiều giai đoạn (multi-stage).  
  * Base image nhỏ.  
  * Chạy bằng user không phải root.  
  * Tận dụng cache của từng layer; có `.dockerignore`.  
* **Kho artifact:** GHCR, ECR, Artifact Registry.  
* **Gắn tag cho image:**  
  * Tag theo git SHA và semver, không bao giờ ghi đè.  
  * **Không dùng `latest` trên production.**  
* **Monorepo:** Turborepo hoặc Nx; chỉ build những phần bị thay đổi; dùng cache từ xa.  
* **Đánh phiên bản và ghi chú phát hành:**  
  * Semver.  
  * Conventional commits.  
  * Tự sinh changelog bằng release-please hoặc semantic-release.  
* **Thông tin build:** nhúng git SHA, phiên bản, thời điểm build vào artifact và trả ra qua endpoint `/version`.

### **Tầng 5 — Pipeline CI/CD**

* **Các bước điển hình:**  
  * Lint, kiểm tra kiểu.  
  * Unit test.  
  * Build.  
  * Integration test.  
  * Quét bảo mật: SAST, dependency, secret, image.  
  * Đẩy artifact lên kho.  
  * Deploy staging.  
  * Smoke test / E2E.  
  * Duyệt.  
  * Deploy production.  
  * Kiểm tra sau deploy.  
* **Mô hình nhánh:** trunk-based với nhánh sống ngắn, hay GitFlow.  
* **Continuous delivery hay continuous deployment:** có người bấm duyệt mới lên production, hay tự động lên luôn.  
* **Cổng chất lượng:** các check bắt buộc phải qua; bảo vệ nhánh chính.  
* **Tốc độ:**  
  * Cache, chạy song song, chia nhỏ bộ test (sharding).  
  * Mục tiêu cả pipeline dưới 10–15 phút.  
* **Công cụ:** GitHub Actions, GitLab CI, Buildkite.  
* **Push-based hay GitOps:**  
  * Push-based: pipeline chủ động đẩy bản mới lên máy chủ.  
  * GitOps (Argo CD, Flux): Git là nguồn sự thật, hệ thống tự kéo trạng thái mong muốn về.  
* **Quyền deploy production:**  
  * Ai được deploy, có cần duyệt không.  
  * **Giai đoạn đóng băng (deploy freeze).** Ví dụ không deploy chiều thứ Sáu; với tài chính thì không deploy trong lúc chốt sổ cuối tháng.  
* **Rollback cũng phải nằm trong pipeline**, không phải làm tay.

### **Tầng 6 — Cấu hình và secret lúc triển khai**

* **Cấu hình nằm ngoài code** (theo 12-factor), có schema và được validate ngay lúc khởi động.  
* **Phân biệt cấu hình lúc build và lúc chạy:**  
  * Frontend thường nhúng biến môi trường vào bundle lúc build, khiến không thể "build một lần".  
  * Cần cơ chế nạp cấu hình lúc chạy cho frontend.  
* **Nguồn cấu hình:**  
  * Biến môi trường.  
  * File cấu hình theo môi trường.  
  * Dịch vụ cấu hình từ xa.  
  * Feature flag.  
* **Đổi cấu hình cũng phải có review và audit**, giống như đổi code (config as code).  
* **Secret:**  
  * Lấy từ kho secret và nạp vào lúc chạy.  
  * Mỗi môi trường một bộ.  
  * Xoay vòng được mà không cần deploy lại.  
* **Tách "deploy" khỏi "release" bằng feature flag:** code đã lên production nhưng tính năng chưa bật.

### **Tầng 7 — Hạ tầng dưới dạng code (IaC)**

* **Công cụ:**  
  * Terraform / OpenTofu, Pulumi, AWS CDK.  
  * Ansible cho cấu hình máy chủ.  
  * Công cụ riêng của nhà cung cấp, ví dụ `wrangler.toml` cho Cloudflare.  
* **Quản lý state:**  
  * State lưu từ xa, có khóa để hai người không sửa cùng lúc.  
  * **Xem kết quả `plan` ngay trong PR** trước khi `apply`.  
  * Phát hiện lệch giữa code và thực tế (drift).  
* **Kiểm tra cấu hình sai bằng code (policy as code):** Checkov, Trivy, Conftest.  
* **Quản lý bằng code cả những thứ hay bị bỏ quên:** DNS, chứng chỉ TLS, quy tắc CDN, quy tắc WAF.  
* **Tránh sửa tay trên console (ClickOps).** Nếu buộc phải sửa khẩn cấp thì sau đó phải đưa thay đổi vào code.  
* **Gắn tag cho tài nguyên** theo môi trường, chủ sở hữu, mục đích, để theo dõi chi phí.  
* **Quy ước đặt tên tài nguyên.**

### **Tầng 8 — Chiến lược phát hành và rollback**

* **Các kiểu deploy:**  
  * Recreate: tắt bản cũ rồi bật bản mới, có downtime.  
  * Rolling: thay dần từng instance.  
  * Blue-green: dựng song song bản mới rồi chuyển toàn bộ traffic sang.  
  * **Canary:** cho một phần nhỏ traffic dùng bản mới, phân tích tự động rồi mới mở rộng.  
  * Shadow / dark launch: bản mới nhận traffic thật nhưng kết quả không trả về người dùng.  
* **Không downtime (zero-downtime) cần:**  
  * Tắt êm (graceful shutdown).  
  * Rút hết kết nối đang mở trước khi tắt (connection draining).  
  * Readiness probe.  
  * **Bản N và bản N-1 phải chạy chung được với nhau.**  
* **Rollback hay sửa tiến (roll-forward):**  
  * Rollback phải xong trong vài phút; giữ lại artifact cũ.  
  * Migration DB là thứ làm rollback khó nhất, vì vậy phải dùng kiểu expand–contract.  
* **Kiểm tra sau deploy:**  
  * Smoke test, synthetic check.  
  * So sánh tỷ lệ lỗi và độ trễ giữa bản mới và bản cũ.  
  * Tự động rollback nếu SLO bị đốt quá nhanh.  
* **Frontend:**  
  * Tên file có hash để trình duyệt không dùng nhầm bản cũ trong cache.  
  * **Giữ lại chunk JS cũ một thời gian.** Nếu không, người dùng đang mở tab cũ sẽ gặp `ChunkLoadError` khi tải lazy chunk.  
  * Luồng cập nhật service worker.  
* **App mobile:**  
  * Store mất thời gian duyệt, nên không thể hotfix ngay.  
  * Phát hành dần theo % người dùng (staged rollout / phased release).  
  * Cơ chế bắt buộc cập nhật.  
  * Cập nhật OTA (Expo EAS Update) bị giới hạn bởi chính sách của store.  
* **Thông báo thay đổi:** nhật ký thay đổi, status page, cửa sổ bảo trì nếu có.

### **Tầng 9 — Triển khai dữ liệu và các thành phần có trạng thái**

* **Migration DB:**  
  * Chạy như một **job riêng trước khi deploy**. Không chạy lúc app khởi động, vì nhiều instance sẽ tranh nhau chạy.  
  * Chỉ một runner được chạy migration tại một thời điểm.  
  * Đặt `lock_timeout` để migration không khóa bảng quá lâu.  
  * Luôn tương thích ngược.  
  * Backfill dài tách thành job riêng.  
* **Rollback migration:** viết migration "down", hay chỉ sửa tiến bằng migration mới.  
* **Worker và queue:**  
  * Khi deploy, worker làm nốt hoặc trả lại job đang chạy dở.  
  * Payload của job phải tương thích giữa worker bản cũ và bản mới.  
* **Cron:** bảo đảm mỗi lịch chỉ chạy **một instance**, không bị chạy đôi khi có hai instance scheduler.  
* **Cache:** làm mới cache khi cấu trúc đối tượng được cache thay đổi.  
* **Search index:** dựng lại theo kiểu blue-green, rồi đổi alias.  
* **Nâng cấp dịch vụ có trạng thái:**  
  * Kế hoạch nâng phiên bản chính của Postgres.  
  * Cửa sổ bảo trì của dịch vụ managed.

### **Tầng 10 — Domain, mạng và edge lúc triển khai**

* **Domain và DNS:**  
  * Khóa domain tại nhà đăng ký; DNSSEC.  
  * Chiến lược TTL khi cần chuyển đổi hệ thống.  
  * Subdomain theo môi trường và chức năng: `app.`, `api.`, `admin.` (nội bộ).  
* **TLS:**  
  * Tự động cấp và gia hạn chứng chỉ (ACME, Let's Encrypt, hoặc chứng chỉ do nhà cung cấp quản lý).  
  * mTLS cho kết nối nội bộ nếu cần.  
* **CDN:**  
  * Quy tắc cache, header.  
  * Xóa cache khi deploy.  
  * Định tuyến ở edge, ví dụ Pages Functions proxy các request `/v2/*`.  
* **Load balancer và health check.**  
* **Ingress:** dùng named tunnel gắn domain cố định cho môi trường thật, không dùng quick tunnel.  
* **IP tĩnh cho đường ra** khi DB hoặc đối tác yêu cầu danh sách IP được phép.  
* **Kết nối riêng giữa compute và DB:** Private Link, VPC peering.

### **Tầng 11 — Chi phí, dung lượng và tài nguyên**

* **Ước tính chi phí theo từng môi trường.**  
* **Biết rõ giới hạn của gói miễn phí:** số giờ compute của Neon, giới hạn của Cloudflare, quota của Gemini. Đây là rủi ro thật với đồ án sinh viên.  
* **Autoscaling:**  
  * Số instance tối thiểu và tối đa.  
  * Scale theo chỉ số nào: CPU, số request mỗi giây, độ dài hàng đợi.  
  * Scale về 0 thì tiết kiệm nhưng phải chịu độ trễ khởi động lạnh.  
* **Kích thước tài nguyên:** đặt request và limit cho CPU/RAM; điều chỉnh lại dựa trên số liệu thật.  
* **Ngân sách và cảnh báo:** gắn tag để phân bổ chi phí theo team hoặc tính năng.  
* **Dọn dẹp:** xóa preview environment không dùng; chính sách giữ image cũ bao lâu.  
* **Khi hệ thống lớn:** mua cam kết dài hạn (reserved / committed use); dùng spot instance cho worker.

### **Tầng 12 — Tài liệu, quyền truy cập và tuân thủ**

* **Runbook:** deploy, rollback, xoay vòng secret, scale, khôi phục.  
* **Quyền vào production:**  
  * Ai được vào console hoặc SSH.  
  * Truy cập bằng quyền khẩn cấp có ghi log (break-glass).  
* **Nhật ký deploy:** ai deploy cái gì, lúc nào. Gắn mốc deploy lên dashboard giám sát.  
* **Tách nhiệm vụ trong ngành tài chính:** người viết code không đồng thời là người tự duyệt deploy.  
* **Thử dựng lại toàn bộ từ đầu chỉ bằng IaC và pipeline:** đây là phép thử hạ tầng có thật sự nằm trong code hay không.  
* **Thuật ngữ giáo trình:** UML deployment diagram; ánh xạ từ component diagram sang node.

**Sản phẩm đầu ra của hạng mục 8:**

* Deployment diagram (UML hoặc C4).  
* Ma trận môi trường: môi trường × mục đích × dữ liệu × quyền truy cập × URL.  
* ADR chọn nền tảng cho từng thành phần.  
* Dockerfile và đặc tả build.  
* Định nghĩa pipeline CI/CD kèm sơ đồ.  
* Repo IaC.  
* Ma trận cấu hình và secret theo môi trường.  
* Tài liệu chiến lược phát hành: rollback, feature flag, phát hành mobile.  
* Runbook migration.  
* Danh mục DNS và chứng chỉ TLS.  
* Mô hình chi phí và cảnh báo ngân sách.  
* Ma trận quyền vào production.

---

## **Liên kết với các hạng mục khác**

| Hạng mục | Đưa gì vào thiết kế triển khai | Thiết kế triển khai ràng buộc ngược lại |
| ----- | ----- | ----- |
| **Phân tích yêu cầu** | Uptime, nơi đặt dữ liệu, ngân sách | Chi phí và năng lực vận hành giới hạn tham vọng, ví dụ chạy nhiều vùng có thể vượt khả năng chi trả |
| **1\. Kiến trúc** | Danh sách thành phần, kiểu kiến trúc | Giới hạn của nền tảng: serverless có giới hạn thời gian → cần nơi chạy worker; edge runtime thiếu API; DB serverless giới hạn kết nối → cần pooling |
| **2\. Dữ liệu** | Migration, dữ liệu theo môi trường | Rolling deploy buộc migration phải theo kiểu expand–contract; thứ tự chạy migration so với deploy; chọn vùng đặt DB |
| **3\. Lớp / đối tượng** | Mỗi loại process một composition root | Cấu hình có kiểu; endpoint health và `/version`; hook tắt êm trong code |
| **4\. Hành vi** | Job, cron, queue | Worker làm nốt job khi deploy; cron chỉ chạy một instance; version cho payload của job; đóng băng deploy lúc chốt sổ |
| **5\. UI** | Bundle frontend | Tên file có hash; giữ chunk cũ; cấu hình lúc chạy; thông báo "có bản mới"; mobile phát hành dần và chờ store duyệt |
| **6\. API** | Phiên bản API | Bản N và N-1 chạy chung khi rolling deploy; deploy backend trước frontend; cấu hình gateway nằm trong code |
| **7\. Bảo mật** | Gia cố pipeline, secret | Mỗi môi trường một tài khoản cloud; kiểm soát quyền vào production; kiểm tra chữ ký artifact trước khi deploy |
| **9\. Phi chức năng & vận hành** | SLO, chỉ số giám sát | Kiểm tra sau deploy cần có chỉ số; mốc deploy trên dashboard; autoscaling dựa trên chỉ số |
| **10\. Kiểm thử** | Các bộ test | Các bước trong pipeline; môi trường staging; smoke test; môi trường test dùng xong là hủy; contract test làm cổng chặn |

## **Ví dụ xuyên suốt: quét hóa đơn OCR ở mức triển khai**

* **Các thành phần:**  
  * Frontend tĩnh trên Pages.  
  * API user chạy trong container.  
  * **Worker OCR là một deployment riêng.** Nó chạy lâu và tốn CPU để mã hóa lại ảnh, nên được scale theo độ dài hàng đợi.  
  * Scheduler chỉ chạy **một instance**: xóa ảnh hết hạn, cảnh báo hóa đơn bị kẹt ở `processing`.  
  * R2 bucket, queue, DB riêng cho từng môi trường.  
* **Môi trường:**  
  * Staging dùng bucket R2 riêng và Gemini key riêng, quota thấp.  
  * **Preview environment dùng OCR giả lập** để không tốn tiền gọi Gemini.  
* **Build:** một image với hai entrypoint (`api`, `worker`), gắn tag theo git SHA.  
* **Pipeline:**  
  * Test với bộ ảnh hóa đơn mẫu và response đã ghi sẵn.  
  * Build.  
  * Deploy staging, smoke test bằng cách upload thử một hóa đơn mẫu.  
  * Canary 10% production, theo dõi tỷ lệ OCR thất bại và lỗi khi xác nhận hóa đơn.  
  * Mở rộng lên 100%.  
* **Phát hành thay đổi OCR:**  
  * Đổi prompt hoặc model OCR thì đặt sau feature flag.  
  * Chạy shadow trên 5% traffic để so sánh với bản cũ trước khi bật thật.  
* **Migration khi thêm cột `bbox`:**  
  * Thêm cột cho phép NULL.  
  * Deploy worker bắt đầu ghi giá trị.  
  * Deploy frontend bắt đầu đọc giá trị.  
* **Deploy worker:**  
  * Tắt êm: làm xong job đang chạy, hoặc job tự quay lại hàng đợi khi hết thời gian ẩn (visibility timeout).  
  * Payload v2 vẫn tương thích với worker bản cũ.  
* **Cấu hình:**  
  * `GEMINI_MODEL`, `OCR_PASSES=3`, quota riêng theo môi trường.  
  * Secret nằm trong kho secret.  
* **Chi phí:**  
  * Cảnh báo ngân sách Gemini riêng cho từng môi trường.  
  * Preview environment tự xóa khi PR được merge.

## **Thứ tự làm trong thực tế**

1. Liệt kê các thành phần cần chạy cùng các yêu cầu: SLO, region, ngân sách, năng lực vận hành.  
2. Chọn nền tảng cho từng thành phần (mỗi lựa chọn một ADR); vẽ deployment diagram.  
3. Định nghĩa các môi trường và cách tách chúng (tài khoản / project riêng).  
4. Dockerfile, quy trình build, kho artifact, cách đánh phiên bản.  
5. Viết IaC cho tài nguyên, DNS, TLS.  
6. CI (test, quét, build) → CD (staging tự động, production có người duyệt).  
7. Cấu hình và secret cho từng môi trường.  
8. Chiến lược phát hành, rollback, runbook migration.  
9. Chi phí, autoscaling, cảnh báo ngân sách.  
10. Runbook, quyền vào production, thử dựng lại toàn bộ từ đầu.

---

# **Phần 2 — Danh sách quyết định theo mức**

**Mức:**

* **Cơ bản:** dự án nghiêm túc nào cũng nên quyết định.  
* **Production:** cần trước khi mở cho người dùng thật.  
* **Quy mô:** khi có nhiều team, lưu lượng lớn, nhiều vùng.  
* **Đặc thù:** chỉ khi dự án có yếu tố đó.  
* **Môn học:** giảng viên thường yêu cầu.

| Tầng | Quyết định / cần tìm hiểu | Lựa chọn, từ khóa tra cứu | Mức |
| ----- | ----- | ----- | ----- |
| 0 | Danh sách thành phần cần chạy | API, worker, scheduler, DB, cache, queue, storage | Cơ bản |
| 0 | Managed hay tự vận hành | TCO, năng lực vận hành | Cơ bản |
| 0 | Dạng tải và đỉnh tải | Traffic pattern | Production |
| 1 | Deployment diagram | UML deployment, C4 deployment | Môn học |
| 1 | Chọn region | Độ trễ, luật dữ liệu, giá | Cơ bản |
| 1 | Tách process theo vai trò | API / worker / scheduler | Cơ bản |
| 1 | Nhiều zone | Multi-AZ | Production |
| 1 | Nhiều vùng | Active-passive, active-active | Quy mô |
| 2 | Nền tảng cho từng thành phần | VPS, PaaS, Cloud Run, Kubernetes, serverless | Cơ bản |
| 2 | Nơi chạy việc lâu | Worker platform, giới hạn thời gian của serverless | Cơ bản |
| 2 | Dịch vụ dữ liệu managed | Neon, RDS, Supabase, Upstash, R2 | Cơ bản |
| 2 | Kubernetes | EKS, GKE, k3s | Quy mô |
| 3 | Danh sách môi trường | Local, dev, staging, prod | Cơ bản |
| 3 | Build một lần, đẩy qua các môi trường | Artifact promotion | Cơ bản |
| 3 | Dữ liệu của từng môi trường | Seed, ẩn danh, không dùng dữ liệu prod | Cơ bản |
| 3 | Dựng môi trường local bằng một lệnh | Docker Compose, devcontainer, LocalStack, `wrangler dev` | Cơ bản |
| 3 | Tách tài khoản / project theo môi trường | Account isolation | Production |
| 3 | Preview environment cho từng PR | Ephemeral environments | Quy mô |
| 3 | Sandbox cho đối tác | Partner sandbox | Đặc thù |
| 4 | Ghim phiên bản công cụ build | `.nvmrc`, `engines`, lockfile | Cơ bản |
| 4 | Dockerfile chuẩn | Multi-stage, distroless, non-root | Cơ bản |
| 4 | Gắn tag image | Git SHA, semver, không dùng `latest` | Cơ bản |
| 4 | Endpoint `/version` | Build metadata | Cơ bản |
| 4 | Kho artifact | GHCR, ECR, Artifact Registry | Production |
| 4 | Changelog tự động | Conventional commits, release-please, semantic-release | Production |
| 4 | Build monorepo | Turborepo, Nx, remote cache | Quy mô |
| 5 | Các bước pipeline | Lint → test → build → scan → deploy | Cơ bản |
| 5 | Mô hình nhánh | Trunk-based, GitFlow | Cơ bản |
| 5 | Bảo vệ nhánh, check bắt buộc | Branch protection | Cơ bản |
| 5 | Delivery hay deployment | Có duyệt hay tự động lên prod | Production |
| 5 | Ai được deploy prod, cổng duyệt | Environment protection | Production |
| 5 | Rollback tự động trong pipeline | One-click rollback | Production |
| 5 | Đóng băng deploy | Freeze window, chốt sổ | Đặc thù (tài chính) |
| 5 | GitOps | Argo CD, Flux | Quy mô |
| 5 | Tối ưu tốc độ pipeline | Cache, song song, sharding | Quy mô |
| 6 | Cấu hình ngoài code, validate lúc khởi động | 12-factor, schema cấu hình | Cơ bản |
| 6 | Cấu hình lúc build và lúc chạy cho frontend | Runtime config injection | Production |
| 6 | Nạp secret từ kho, mỗi môi trường một bộ | Secret store | Cơ bản |
| 6 | Tách deploy khỏi release | Feature flags | Production |
| 6 | Dịch vụ cấu hình từ xa | Dynamic config | Quy mô |
| 7 | Công cụ IaC | Terraform / OpenTofu, Pulumi, `wrangler.toml` | Production |
| 7 | Remote state, `plan` trong PR | State locking | Production |
| 7 | DNS, TLS, CDN, WAF quản lý bằng code | — | Production |
| 7 | Tag tài nguyên | Cost allocation tags | Production |
| 7 | Policy as code | Checkov, Trivy, Conftest | Quy mô |
| 7 | Phát hiện drift | Drift detection | Quy mô |
| 8 | Kiểu deploy | Rolling, blue-green, canary | Cơ bản |
| 8 | Tắt êm, readiness probe | Graceful shutdown, connection draining | Cơ bản |
| 8 | Bản N và N-1 chạy chung được | Backward compatibility | Cơ bản |
| 8 | Rollback hay sửa tiến | Rollback policy | Production |
| 8 | Kiểm tra sau deploy | Smoke test, synthetic check | Production |
| 8 | Frontend: hash tên file, giữ chunk cũ | Cache busting, `ChunkLoadError` | Production |
| 8 | Canary có phân tích tự động | Automated canary analysis | Quy mô |
| 8 | Tự rollback khi đốt SLO | SLO-based rollback | Quy mô |
| 8 | Mobile: phát hành dần, bắt buộc cập nhật | Staged rollout, phased release | Đặc thù (mobile) |
| 8 | Mobile: cập nhật OTA | Expo EAS Update | Đặc thù (mobile) |
| 9 | Migration chạy như job riêng trước deploy | Pre-deploy migration job | Cơ bản |
| 9 | Chỉ một runner migration, đặt `lock_timeout` | Migration locking | Production |
| 9 | Worker làm nốt job khi deploy | Job draining, visibility timeout | Production |
| 9 | Cron chỉ chạy một instance | Singleton scheduler, leader election | Production |
| 9 | Version cho payload của job | Job schema compatibility | Production |
| 9 | Làm mới cache khi deploy | Cache versioning | Production |
| 9 | Nâng phiên bản chính của DB | Major version upgrade plan | Quy mô |
| 9 | Dựng lại search index | Blue-green index, alias | Đặc thù |
| 10 | Domain, DNS, subdomain | Registrar lock, DNSSEC, TTL | Cơ bản |
| 10 | TLS tự động | ACME, Let's Encrypt | Cơ bản |
| 10 | Ingress cho môi trường thật | Named tunnel, load balancer | Cơ bản |
| 10 | Quy tắc CDN, xóa cache khi deploy | Cache rules, purge | Production |
| 10 | IP tĩnh cho đường ra | Static egress IP, NAT | Đặc thù |
| 10 | Kết nối riêng tới DB | Private Link, VPC peering | Quy mô |
| 11 | Biết giới hạn gói miễn phí | Neon, Cloudflare, quota Gemini | Cơ bản |
| 11 | Ước tính chi phí theo môi trường | Cost model | Production |
| 11 | Cảnh báo ngân sách | Budget alerts | Production |
| 11 | Autoscaling: min, max, chỉ số | CPU, RPS, độ dài hàng đợi | Production |
| 11 | Request / limit tài nguyên | Right-sizing | Production |
| 11 | Dọn preview env và image cũ | Retention policy | Quy mô |
| 11 | Cam kết dài hạn, spot instance | Reserved, committed use, spot | Quy mô |
| 12 | Runbook deploy, rollback, khôi phục | Runbooks | Production |
| 12 | Quyền vào production | Break-glass, audit | Production |
| 12 | Nhật ký deploy, mốc trên dashboard | Deploy markers | Production |
| 12 | Tách người viết code và người duyệt deploy | Separation of duties | Đặc thù (tài chính) |
| 12 | Thử dựng lại toàn bộ từ đầu | Rebuild-from-zero test | Quy mô |

Với một đồ án đang chuẩn bị chạy thật, nên làm trước bốn việc rẻ nhưng tránh được phần lớn sự cố: **build một lần rồi đẩy qua các môi trường**, **migration chạy như job riêng theo kiểu expand–contract**, **tắt êm kèm readiness probe**, và **rollback bấm một lần là xong**. Các kỹ thuật như canary, GitOps, nhiều vùng chỉ đáng làm khi đã có số liệu cho thấy cần.



</details>

## Ghi chú v1.3 (16/12/2026): biến môi trường cho OpenRouter và hạn mức AI

Đặt trong phần Environment của dịch vụ backend trên Render (giá trị bí mật chỉ đặt ở đó, không ghi vào repo):

| Biến | Bắt buộc | Ý nghĩa |
|---|---|---|
| `OPENROUTER_API_KEY` | Có (để bật AI) | Khóa OpenRouter. Có biến này thì backend không dùng `GEMINI_API_KEY` |
| `FW_AI_DAILY_LIMIT` | Không (mặc định 15) | Số lượt hỏi AI mỗi tài khoản mỗi ngày |
| `FW_AI_WEEKLY_LIMIT` | Không (mặc định 60) | Số lượt mỗi tuần (thứ Hai đến Chủ nhật, giờ Việt Nam) |
| `FW_AI_UNLIMITED_EMAILS` | Không | Email tài khoản admin dùng để thử, cách nhau bằng dấu phẩy; không giới hạn nhưng vẫn ghi nhật ký |
| `OPENROUTER_MODEL` | Không; để trống trên production | Ép một model cho mọi lời gọi chat; chỉ dùng khi đo so sánh model |

Migration `025_ai_usage.sql` tạo bảng nhật ký `fw_auth.ai_usage`. Xem chi phí theo ngày: `SELECT date_trunc('day', created_at AT TIME ZONE 'Asia/Ho_Chi_Minh') AS ngay, count(*), sum(cost_usd) FROM fw_auth.ai_usage GROUP BY 1 ORDER BY 1 DESC;`
