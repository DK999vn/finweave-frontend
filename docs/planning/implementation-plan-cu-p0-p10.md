# Kế hoạch triển khai code FinWeave

> **Ngày lập:** 29/11/2026 · **Dựa trên:** SRS v5.0, ARCHITECTURE.md, ADR-0001…0022, 15 tài liệu thiết kế đã chốt (bảng trong `docs/README.md`).
> **Dành cho:** AI agent coding (Claude Code, Antigravity) và người trong đội. Không làm theo mốc thời gian; làm theo thứ tự phụ thuộc.
> **Ký hiệu:** 👤 cần người trong đội làm (đăng nhập tài khoản, nhập secret, duyệt) · 🔒 đụng file được ghim, phải theo quy trình pin · Mã `G-…` là khoảng trống đã ghi trong tài liệu thiết kế.

---

## 0. Cách dùng file này

### 0.1. Quy trình cho mỗi việc

1. Chọn việc có trạng thái `chưa làm` mà mọi việc ở cột "Phụ thuộc" đã `xong`. Ưu tiên giai đoạn nhỏ hơn, rồi mã nhỏ hơn.
2. Đọc **đúng** các file ở cột "Đọc" (cộng `AGENTS.md` và mục "Ghi chú v1.2" của tài liệu thiết kế liên quan). Không đọc cả bộ.
3. Tạo nhánh `feat/<mã-việc>-<mô-tả-ngắn>` từ `main`. Một việc một PR; PR nhỏ (≤ 400 dòng thay đổi nếu được).
4. Viết test theo cột "Xong khi" **trước hoặc cùng lúc** với code. Test phải chạy trong CI.
5. PR ghi: mã việc, mã FR/NFR/G liên quan, cách kiểm. Không tự merge (CON-T02); người được merge duyệt.
6. Sau khi merge: đổi trạng thái việc trong bảng thành `xong` (PR riêng hoặc cùng PR).

### 0.2. Luật không được vi phạm

- Không ghi secret vào repo, log, image, bản nộp. Không đọc hay in giá trị trong `.env`, `.local/`, `finweave-web/admin/.env.local`.
- Không sửa tay file được ghim (`docs/contracts/v2-t1-r5/**`, `docs/agent/**`, file trong `pins.ts`), migration cũ, file sinh tự động. Đổi hợp đồng = tạo revision mới (việc P2-05).
- Tiền là `bigint`; không `UPDATE/DELETE` bút toán đã niêm phong; mọi lệnh ghi có idempotency key.
- Không module nào import `assistant`; module chỉ import `index.ts` của module khác.
- Không thêm nhà cung cấp hay thư viện mới ngoài những gì ADR đã chọn; cần thì viết ADR mới trước.
- Từ ngữ giao diện theo `docs/domain/glossary.md` §8.
- Tài liệu mâu thuẫn với nhau hoặc với code: dừng và hỏi, không tự chọn.

### 0.3. Thứ tự giai đoạn

```mermaid
flowchart LR
  P0[P0 Chặn lỗi nguy hiểm] --> P1[P1 Hạ tầng, CI/CD, rời máy cá nhân]
  P0 --> P2[P2 Nền tảng code, hợp đồng]
  P2 --> P3[P3 Dữ liệu]
  P2 --> P4[P4 Bảo mật]
  P2 --> P5[P5 AI]
  P3 --> P6[P6 Tính năng sản phẩm]
  P5 --> P6
  P5 --> P7[P7 Giọng nói]
  P2 --> P8[P8 Frontend, PWA, landing]
  P6 --> P9[P9 Kiểm thử nâng cao]
  P1 --> P9
  P6 --> P10[P10 Tài liệu theo sau]
```

P1 và P2 chạy song song được (hai người hoặc hai agent), vì một bên là hạ tầng, một bên là code.

---

## P0. Chặn lỗi nguy hiểm (nhỏ, làm trước tiên)

Mỗi việc độc lập, sửa ít dòng, có test hồi quy.

| Mã | Việc | Đọc | Xong khi | Phụ thuộc | Trạng thái |
|---|---|---|---|---|---|
| P0-01 | Thêm `.dockerignore` (loại `.env*` trừ `.env.example`, `.local`, `node_modules`, `.git`, `_archive`, `finweave-web`, `tools`, `skills`, `sites`, `*.pem`, `*.key`, `docs` trừ phần runtime đọc) (G-D-01) | deploy-infrastructure §6.1 | Build image từ thư mục làm việc: `docker run … ls` không thấy `.local/`, `.env` | — | đã code (`feat/P0-01-dockerignore`, chờ merge) |
| P0-02 | Sửa `Dockerfile.backend`: client Postgres 18 bỏ khỏi image chạy (sang image backup), bỏ `curl`, ghim digest base, chỉ dependency production, chỉ chép `src/` + file runtime cần, `version.json`, HEALTHCHECK theo cổng của profile (G-D-03, G-D-04, G-D-12) | deploy-infrastructure §6 | Image ≤ 300 MB; `ops` không còn unhealthy; `/version` trả SHA | P0-01 | đã code (`feat/P0-02-dockerfile-backend`, chờ merge) |
| P0-03 | Mã hóa **fail closed** ở production: thiếu khóa thì không khởi động (G-02) | security-design §8.1; ADR-0010 | Test: `FW_MODE=production` thiếu khóa → process dừng với mã lỗi rõ | — | đã code (`feat/P0-03-encryption-fail-closed`, chờ merge) |
| P0-04 | Cookie `__Host-fw_session`, `__Host-fw_csrf`, `SameSite=Lax`; local giữ tên không tiền tố (G-01) | security-design §5.1; FR-AUTH-08 | Test header `Set-Cookie` ở production mode | — | đã code (`feat/P0-04-host-cookies`, chờ merge) |
| P0-05 | Test hồi quy: cookie cũ không dùng được sau khi đăng xuất (G-T-01) | test-strategy §5 | Test đỏ trên code lỗi, xanh sau sửa | — | đã code (`feat/P0-05-logout-cookie-test`, chờ merge) |
| P0-06 | Hạn OTP 10 phút, 5 lần thử, 3 mã/10 phút, gửi lại sau 60 giây (G-06) | FR-AUTH-02 | Test theo §2.2 của `02-auth.md` (dò OTP, gửi song song, dùng chéo mục đích) | — | đã code (`feat/P0-06-otp-limits`, chờ merge) |
| P0-07 | Bỏ giá giả lập (`Math.sin`) ở edge; nguồn lỗi thì giá gần nhất + nhãn cũ, thiếu thì "chưa có giá" (G-03) | FR-DASH-07; behavior §7 | Test: nguồn lỗi → không có số mới bịa ra | — | đã code (`feat/P0-07-no-synthetic-prices`, chờ merge) |
| P0-08 | Tool không còn số tiền mặc định; thiếu thì trả `NEED_INPUT` (G-AI-02; 11 chỗ) | FR-QA-05; behavior §9 | Test tĩnh quét định nghĩa tool: 0 giá trị mặc định cho tiền, ngày, danh mục | — | đã code (`feat/P0-08-no-default-amounts`, chờ merge) |
| P0-09 | Đổi model đã ngừng sang model ổn định, gom tên model vào một manifest (G-AI-01, G-AI-05) | ai-design §4; ADR-0011 | Mọi chỗ đọc model từ manifest; CI gọi `models.list` kiểm model còn tồn tại | — | đã code (`feat/P0-09-model-manifest`, chờ merge) |
| P0-10 | Hiện Search Suggestions khi dùng grounding (G-AI-04) | constraints CON-V04; FR-QA-03 | E2E: câu trả lời có grounding hiện phần Search Suggestions | — | đã code (`feat/P0-10-grounding-search-suggestions`, chờ merge) |
| P0-11 | Tắt đường đăng nhập native và collector ở production (G-17) | security-design G-17 | Test: header `x-fw-native-proof`, `x-fw-collector-proof` ở production → 404 | — | đã code (`feat/P0-11-disable-native-prod`, chờ merge) |
| P0-12 | Gỡ `mockServiceWorker.js` và trang `/design` khỏi bản production (G-UX-06, G-UX-08) | ux-ui §2.2 | Build production không có hai thứ này | — | đã code (`feat/P0-12-strip-msw-design-prod`, chờ merge) |
| P0-13 | Đổi phiên bản đồng ý mặc định từ `decree-13-v1` sang theo NĐ 356 (migration mới) | data-design §1; NFR-30 | Migration mới + test | — | đã code (`feat/P0-13-consent-nd356`, chờ merge) |

---

## P1. Hạ tầng, CI/CD, rời máy cá nhân

Mục tiêu: backend chạy trên Cloud Run, merge vào `main` là tự deploy, máy cá nhân và quick tunnel không còn trong đường đi (G-D-09, P0 về vận hành).

| Mã | Việc | Đọc | Xong khi | Phụ thuộc | Trạng thái |
|---|---|---|---|---|---|
| P1-01 | CI chạy trên `ubuntu-latest`, service container `postgres:18`; `docker-compose.yml` dùng `postgres:18` và Alloy ghim phiên bản (G-T-02, G-T-06, G-T-07, G-NF-07) | test-strategy §4; nfr-operations §11 | CI xanh trên Linux với Postgres 18; job Windows chỉ chạy hằng đêm | — | đã code (`feat/P1-01-ci-postgres18-compose`, chờ merge) |
| P1-02 | Ghim mọi GitHub Action theo SHA; quyền tối thiểu cho từng job (G-12) | security-design §11.1 | Không còn `@v*` trong workflow | — | đã code (`feat/P1-02-pin-gha-sha-perms`, chờ merge) |
| P1-03 | **Bỏ vòng lặp hỏi DB:** worker chạy trong request sinh ra việc; endpoint `POST /internal/tick` (ID token + `CRON_SECRET`) chạy việc định kỳ ≤ 120 giây; hết hạn OTP, nonce kiểm lúc đọc; `/health` không chạm DB, `/ready` có (G-NF-01, G-NF-05, G-D-07) | nfr-operations §3; behavior §6.2; ADR-0003 | Chạy backend 1 giờ không có request: Neon về trạng thái ngủ; test tick idempotent | — | đã code (`feat/P1-03-db-sleep-internal-tick`, chờ merge) |
| P1-04 | Log JSON ra stdout, bỏ `fetch` tới Grafana sau mỗi dòng (G-NF-02) | nfr-operations §6.1 (ghi chú 29/11); ADR-0016 | Không còn lệnh gọi Grafana trong code request | — | đã code (`feat/P1-04-stdout-json-logging`, chờ merge) |
| P1-05 | 👤 Tạo project GCP `finweave-run`, gắn billing account đang dùng cho Gemini | deploy-infrastructure §13, §14 | Project tồn tại | — | chưa làm |
| P1-06 | Viết `infra/gcp/bootstrap.sh` (chạy lại nhiều lần không sao): bật API, Artifact Registry (giữ 3 image), service account `fw-user-rt`, `fw-ops-rt`, `fw-backup-rt`, `edge-invoker`, `deployer`, `grafana-reader`, `budget-guard`; Workload Identity Federation giới hạn theo repo, `main`, environment `production`; Cloud Scheduler | deploy-infrastructure §7.4, §13, §15.1 | Script chạy 2 lần liên tiếp không lỗi (👤 chạy thật) | P1-05 | chưa làm |
| P1-07 | 👤 Nhập secret vào Secret Manager (`fw-user-config`, `fw-ops-config`, `fw-edge-secret`, `fw-user-providers`, `fw-backup-config`) và secret của Pages | deploy-infrastructure §8 | Mỗi service account chỉ đọc được secret của mình | P1-06 | chưa làm |
| P1-08 | File service `infra/gcp/fw-user.yaml`, `fw-ops.yaml` (CPU, RAM, instance, concurrency, timeout, secret mount ghim version) | deploy-infrastructure §3.4, §8 | `gcloud run services replace --dry-run` hợp lệ | P1-06 | chưa làm |
| P1-09 | Kiểm secret mount không phải symlink và user `node` đọc được; nếu không thì entrypoint chép sang `/tmp` 0400 (G-D-08) | deploy-infrastructure §8 luật 5 | Revision ứng viên khởi động được | P1-08, P0-02 | chưa làm |
| P1-10 | Gateway: lấy ID token (WebCrypto, cache ~50 phút), luôn gửi `X-FW-Edge-Auth`; backend từ chối request thiếu header ngoài `/health`, chấp nhận hai giá trị khi đổi secret (G-D-05) | deploy-infrastructure §4.1 | Test: gọi thẳng `*.run.app` không token → 403; thiếu header → 401 | P1-08 | chưa làm |
| P1-11 | Pipeline: verify → build image một lần (SBOM, Trivy) → diễn tập migration trên branch Neon → migration thật → revision ứng viên 0% + smoke → 100% → deploy Pages và Worker cron → smoke đường đi giám khảo → mốc deploy; tự quay về revision cũ khi smoke sau chuyển traffic hỏng; `concurrency`, `DEPLOY_FREEZE` (G-D-02, G-D-06, G-D-13) | deploy-infrastructure §7, §9, §10.1 | Một PR thử đi hết đường và một PR cố ý hỏng smoke được tự quay lại | P1-08, P1-10, P0-02 | chưa làm |
| P1-12 | Lệnh migration cho Neon từ CI: endpoint trực tiếp, advisory lock, `lock_timeout 5s`, `statement_timeout`; diễn tập trên branch rồi xóa branch | data-design §4; ADR-0004 | Chạy hai lần song song: chỉ một lần áp | — | đã code (`feat/P1-12-neon-ci-migrate`, chờ merge) |
| P1-13 | Image và Cloud Run Job `fw-backup`: `pg_dump` 18 → `age` → R2 có bucket lock; kiểm ngân sách băng thông; heartbeat; chế độ `restore-drill` (G-NF-03) | nfr-operations §9; deploy-infrastructure §10.3; ADR-0017 | Diễn tập khôi phục vào branch tạm thành công, có biên bản thời gian | P1-06 | chưa làm |
| P1-14 | Worker cron: nhịp mỗi giờ gọi `/internal/tick`; kiểm uptime mỗi 5 phút gọi `/health`; cảnh báo khi lỗi 2 lần liên tiếp | nfr-operations §6.3 | Tắt backend → email `[P1]` trong ≤ 15 phút | P1-03, P1-10 | chưa làm |
| P1-15 | Ngân sách GCP: email ở 1 và 3 USD; ở 5 USD function đổi ingress sang `internal`; runbook R5 | deploy-infrastructure §14.2 | Kích hoạt giả lập thông báo ngân sách → ingress đổi | P1-06 | chưa làm |
| P1-16 | Grafana Cloud: data source Cloud Monitoring, dashboard SLO, luật cảnh báo email `[P1]`/`[P2]`; cảnh báo CU-giờ Neon 70% và 90% (G-NF-04) | nfr-operations §4, §7 | Mỗi luật cảnh báo có runbook; thử bắn một cảnh báo | P1-06 | chưa làm |
| P1-17 | 👤 **Chuyển production:** đổi `UPSTREAM_BACKEND_URL`, `UPSTREAM_OPS_BACKEND_URL` sang Cloud Run; giữ máy cá nhân chạy song song vài ngày; sau đó tắt quick tunnel và các tiến trình trên máy | deploy-infrastructure §4.1 "Thứ tự bật", §19 | Smoke đường đi giám khảo xanh trên production; uptime 7 ngày ≥ 99,5% | P1-11, P1-14 | chưa làm |
| P1-18 | Viết lại `docs/guides/huong-dan-deploy-0-dong.md` thành runbook R1–R7 (G-D-10) | deploy-infrastructure §15.2 | Người mới làm theo được | P1-17 | chưa làm |

---

## P2. Nền tảng code và hợp đồng

| Mã | Việc | Đọc | Xong khi | Phụ thuộc | Trạng thái |
|---|---|---|---|---|---|
| P2-01 | Thêm Biome, dependency-cruiser (mức `warn`), cờ `tsconfig` (`erasableSyntaxOnly`…), script đo kích thước file | code-structure §14, §16 bước 1 | CI chạy được, chưa chặn | — | đã code (`feat/P2-01-biome-depcruise-tsconfig`, chờ merge) |
| P2-02 | `pnpm-workspace.yaml` + `packages/domain`; chuyển `src/engine/*` (exact, posting, planning, forecast) và phần thuần sang; build ra JS cho Docker | code-structure §3, §16 bước 2; ADR-0001 | Backend và web dùng chung một bản logic; test engine xanh | P2-01 | chưa làm |
| P2-03 | Bỏ đường BYOK ở frontend (`ai-advisor.ts`); frontend không gọi nhà cung cấp AI | code-structure §16 bước 3; ADR-0015 | Quét bundle: không có domain Gemini; CSP bỏ Gemini khỏi `connect-src` | — | đã code (`feat/P2-03-remove-frontend-byok`, chờ merge) |
| P2-04 | Tách `app.ts` thành `modules/*/http/routes.ts`; tách `ai-function-calling.ts` theo tool thành use case của module chủ | code-structure §16 bước 4 | Test hành trình giữ xanh; không đổi hành vi | P2-02 | chưa làm |
| P2-05 | 🔒 **Hợp đồng `v2-t1-r6`:** tạo revision mới theo quy trình pin; đưa 41 route ngoài hợp đồng vào theo thứ tự rủi ro; bỏ `/v2/ai/tool-execute`; thêm endpoint của ghi chú v1.2 (`turns/{id}/cancel`, `ai/home`, `ai/settings`, `transcribe`, `tts`, `session/csrf`) và mã lỗi mới; extension `x-fw-risk`, `x-fw-undoable`, `x-fw-step-up` (G-05, G-AI-03) | api-design §12 + ghi chú v1.2; ADR-0007 | `verify-pins` xanh với r6; giữ r5 14 ngày bằng adapter | P2-04 | chưa làm |
| P2-06 | CI: Spectral, oasdiff (chặn thay đổi phá vỡ), so route thật của Fastify với spec (route không có trong spec → đỏ) | api-design §3, §12 | CI đỏ khi thêm route không khai báo | P2-05 | chưa làm |
| P2-07 | Validator ajv standalone biên dịch sẵn; client sinh bằng `openapi-typescript` + `call()`; bỏ `api005.generated.json` khỏi bundle (G-UX-02) | api-design §9; ux-ui §2.2 | Bundle chính giảm ≥ 2 MB | P2-05 | chưa làm |
| P2-08 | Chuyển `src/runtime/*` vào `modules/*` theo bảng ở code-structure §4; nâng dependency-cruiser lên `error` | code-structure §16 bước 5 | CI chặn vi phạm luật R1–R8 | P2-04 | chưa làm |
| P2-09 | `platform`: `Money`, ID có brand, `BusinessDate`, `Result`, `Clock`, `IdGen`, `Random` tiêm vào; lỗi ra Problem Details có `outcome`, `retryable` | code-structure §7, §11; api-design §5 | Test đồng hồ giả chạy cố định | P2-02 | đã code (`feat/P2-09-platform-primitives`, chờ merge) |
| P2-10 | Cờ tính năng: bảng `fw_ops.feature_flags`, `isEnabled()`, cache 60 giây; CI đỏ khi cờ quá hạn | ADR-0019 | Tắt cờ → hiệu lực ≤ 60 giây | P2-08 | đã code (`feat/P2-10-feature-flags`, chờ merge) |
| P2-11 | Kiểm giấy phép thư viện trong CI (chặn GPL, AGPL, SSPL); quét chuỗi giao diện theo glossary §8 | reliability-release-compliance §3; glossary | CI đỏ khi thêm thư viện GPL hoặc chữ "Sandbox" trên giao diện | — | đã code (`feat/P2-11-license-glossary-ci`, chờ merge) |

---

## P3. Dữ liệu

| Mã | Việc | Đọc | Xong khi | Phụ thuộc | Trạng thái |
|---|---|---|---|---|---|
| P3-01 | Nâng DB production lên Postgres 18 (Neon), diễn tập trên branch trước | data-design §3 | Test toàn bộ xanh trên 18; backup và khôi phục chạy | P1-12 | chưa làm |
| P3-02 | **Đợt migration lớn** (expand → contract, nhiều PR): khóa `uuid` v7, ngày `date`, tiền `bigint` thống nhất, `payload jsonb` → cột có kiểu cho trường cần truy vấn, chuyển bảng sang schema theo module, `halfvec(768)` bỏ `embedding_json` | data-design §5–§7, §12; code-structure §16 bước 6 | Mỗi PR có migration + backfill theo lô + test; không mất dữ liệu (so tổng số dư trước/sau) | P3-01, P2-08 | chưa làm |
| P3-03 | Index tối thiểu (`pg_trgm`, `unaccent`, index theo workspace + ngày…) | data-design Phụ lục A | EXPLAIN các truy vấn chính dùng index | P3-02 | chưa làm |
| P3-04 | View ngữ nghĩa `fw_semantic` có `COMMENT ON`; role `fw_ai_sql` chỉ đọc view | data-design §12; ADR-0011 | Text-to-SQL chỉ thấy view | P3-02 | chưa làm |
| P3-05 | Nhãn mức nhạy cảm bằng `COMMENT ON` cho mọi cột; CI đỏ nếu thiếu; từ điển dữ liệu sinh tự động | data-design §13 | Script sinh từ điển chạy trong CI | P3-02 | chưa làm |
| P3-06 | `docs/data/schema.sql` và `docs/data/ERD.md` (Mermaid) **sinh** từ DB sau migration; CI kiểm không lệch | ADR-0004 | Thay đổi migration mà không sinh lại → CI đỏ | P3-02 | chưa làm |
| P3-07 | Chuỗi HMAC niêm phong sổ cái và audit log, neo hằng ngày ra R2 có bucket lock | security-design D-SEC-10; NFR-28 | Sửa trực tiếp một dòng → bước kiểm báo đứt chuỗi | P3-02, P1-13 | chưa làm |
| P3-08 | `PersonalDataPort { export, erase }` cho mọi module có dữ liệu người dùng; test CI kiểm không module nào thiếu | code-structure R6; FR-PRIV-05, 06 | Test CI | P2-08 | chưa làm |
| P3-09 | Xóa tài khoản theo máy trạng thái (7 ngày hoặc xóa ngay, xóa DEK) | behavior §4.7; FR-PRIV-06 | Khôi phục backup cũ: văn bản tự do không giải mã được | P3-08, P4-06 | chưa làm |
| P3-10 | Thời hạn lưu: chat 90 ngày (30/90/365), nhật ký AI đã che 30 ngày rồi chỉ hash 12 tháng, bản nháp OCR 30 ngày | data-design §11 + ghi chú v1.2 | Job dọn có test | P3-02 | chưa làm |

---

## P4. Bảo mật và đăng nhập

| Mã | Việc | Đọc | Xong khi | Phụ thuộc | Trạng thái |
|---|---|---|---|---|---|
| P4-01 | Passkey bằng `@simplewebauthn/server`, challenge một lần trong DB, tối đa 10 passkey, mời bật sau lần đăng nhập đầu (G-07) | security-design §4.2; FR-AUTH-06 | Test đăng ký, đăng nhập, dùng lại challenge bị từ chối | P2-05 | chưa làm |
| P4-02 | "Chỉ dùng passkey", mã khôi phục 80 bit (chỉ hiện một lần, SHA-256), đặt lại mật khẩu ở chế độ này cần mã khôi phục (G-16) | FR-AUTH-05, 07, 13 | Test tấn công số 25 | P4-01 | chưa làm |
| P4-03 | Mật khẩu: danh sách 100.000 mật khẩu phổ biến + Pwned Passwords k-anonymity (timeout 1,5 giây) + pepper có phiên bản (G-08) | security-design §4.3; FR-AUTH-01 | Test mật khẩu đã lộ bị chặn; dịch vụ lỗi thì cho qua và ghi log | — | chưa làm |
| P4-04 | Phiên: preauth giữa hai bước, gia hạn chỉ với `X-FW-Activity: 1`, CSRF token đồng bộ cho mọi request dùng cookie, Fetch Metadata với request không phải GET, giữ đủ `Set-Cookie` ở gateway (G-14) | FR-AUTH-03, 08 | Test bảng §2.2 của `02-auth.md` | P0-04 | chưa làm |
| P4-05 | Khóa 24 giờ sau đặt lại mật khẩu, đổi email; xác thực lại trong 5 phút cho danh sách thao tác nhạy cảm; thư cảnh báo; chậm dần khi sai nhiều | FR-AUTH-09, 10, 12; behavior §10 | Test tấn công số 24 | P4-04 | chưa làm |
| P4-06 | Cây khóa: KEK trong Secret Manager, khóa con theo mục đích (tách `replayKey` đang dùng cho 5 việc), DEK theo workspace (G-09) | security-design §8.1; ADR-0010 | Mỗi mục đích một khóa; xoay khóa có test | P0-03 | chưa làm |
| P4-07 | Giới hạn tần suất đếm trong Postgres theo tài khoản, email, IP (/24, /64), toàn hệ thống; quota mỗi người dùng (30 lượt AI/giờ, 20 ảnh/ngày, 60 đoạn giọng nói/giờ, 2 lượt song song); Turnstile ở trang xác thực và `/sandbox` | security-design D-SEC-06, D-SEC-12; api-design §4.4 + ghi chú v1.2 | Test 429 kèm `Retry-After`; 30 người cùng IP tạo Sandbox được | P2-05 | chưa làm |
| P4-08 | CSP ở chế độ chặn, bỏ `unsafe-inline` ở `style-src` nếu được, mở `challenges.cloudflare.com` chỉ cho trang xác thực; `Permissions-Policy` cho phép micro ở trang Trợ lý (G-10, G-15, G-AI-11) | security-design §9.1 | Kiểm header trong E2E; không lỗi CSP ở console | P2-03 | chưa làm |
| P4-09 | Gmail: chuyển mật khẩu ứng dụng vào secret file, `MAIL_PROVIDER=gmail` ở production, đếm người nhận/ngày (G-11) | security-design D-SEC-04 | Cảnh báo ở 80% của 500/ngày | P1-07 | chưa làm |
| P4-10 | Cổng Admin: phiên 15 phút/8 giờ, hai người duyệt thao tác phá hủy, quyền hỗ trợ có hạn 24 giờ có nhật ký; role `finweave_ops` không `SELECT` bảng tài chính | security-design §7.2; FR-ADMIN-01, 06, 08; FR-PRIV-07 | Test DB: role ops đọc bảng tài chính → lỗi quyền | P2-08 | chưa làm |
| P4-11 | Xác nhận server là nguồn duy nhất của hạn mức ủy quyền AI, bỏ bản trong `localStorage` (G-13) | security-design G-13; ADR-0013 | Sửa `localStorage` không đổi được hạn mức | P2-08 | chưa làm |
| P4-12 | Đủ 30 test cho bảng tấn công (Security §6) và ma trận phân quyền tự sinh (mọi operation × 2 workspace × mọi chủ thể) | test-strategy §5 | 30/30 dòng có test | P4-01…P4-07 | chưa làm |

---

## P5. AI

| Mã | Việc | Đọc | Xong khi | Phụ thuộc | Trạng thái |
|---|---|---|---|---|---|
| P5-01 | AI gateway (~300 dòng): chọn model theo manifest, retry, dự phòng, ngắt mạch, quota, che dữ liệu, đo chi phí; bỏ `temperature` (G-AI-07) | ai-design §3.3, §4; ADR-0011 | Mọi lệnh gọi model đi qua gateway | P0-09, P2-08 | chưa làm |
| P5-02 | Gộp hai bộ agent thành một vòng trong `assistant` (tối đa 5 bước, 8 lần gọi tool); bỏ đường Qwen/Ollama (G-AI-08) | ai-design §3.2 | Một đường AI; test agent xanh | P5-01, P2-04 | chưa làm |
| P5-03 | Tool = operation trong hợp đồng; mọi tool ghi tạo `ActionProposal` với kiểm lại điều kiện khi xác nhận, hết hạn 24 giờ, xác thực lại theo `x-fw-risk`, hoàn tác 24 giờ | FR-AGT-01…04; behavior §4.3 | Test: không có đường ghi nào bỏ qua `ActionProposal` | P2-05, P5-02 | chưa làm |
| P5-04 | Lượt trả lời qua SSE (`POST` + đọc stream, `Last-Event-ID`); hủy lượt có endpoint, máy trạng thái lượt, kiểm trong transaction trước khi tạo đề xuất | FR-AI-02; api-design §6 | Test song song: hủy rồi model trả đề xuất → không có đề xuất trong DB | P5-02 | chưa làm |
| P5-05 | Kiểm số trước khi hiện (FR-AI-09) và chọn mức thẻ bằng chứng theo bảng (FR-AI-04) | `03-assistant.md` §5, §6; ADR-0012 | Unit test bảng quyết định; golden set 100% số khớp tool | P5-04 | chưa làm |
| P5-06 | FR-AI-GOV: che dữ liệu (100% trường có cấu trúc, tên ≥ 95%), ba mức quyền (mặc định Cùng làm), đồng ý theo mục đích, bảng "dữ liệu đi đâu" sinh từ cấu hình adapter, nhãn `data-ai-generated` | `03-assistant.md` §7 | Bộ test 200 câu PII; test DOM nhãn AI | P5-01 | chưa làm |
| P5-07 | Tool truy vấn cố định (~10) làm chính; Text-to-SQL chỉ qua role `fw_ai_sql` trên `fw_semantic`, timeout 2 giây, `LIMIT 1000` (G-04) | FR-QA-02; security-design §10.2 | Test: SQL ghi bị từ chối ở mức DB | P3-04, P5-02 | chưa làm |
| P5-08 | Golden set và cổng CI cho chat, trích xuất, OCR, câu trả lời có số; đánh giá hằng đêm bằng Batch API (G-AI-09) | ai-design §12 | Kết quả kém hơn mốc → PR đỏ | P5-02 | chưa làm |
| P5-09 | `gemini-embedding-2`, bộ nhớ AI chỉ khi đã đồng ý (G-AI-10) | ai-design §7; data-design §12 | Chưa đồng ý → 0 vector | P3-02, P5-06 | chưa làm |
| P5-10 | Chính sách nội dung FR-AI-GOV-09 (cụm cấm trong file cấu hình, golden set 30 câu dụ khuyến nghị mã) | FR-AI-GOV-09; FR-ADV-05 | 0 vi phạm | P5-08 | chưa làm |

---

## P6. Tính năng sản phẩm

| Mã | Việc | Đọc | Xong khi | Phụ thuộc | Trạng thái |
|---|---|---|---|---|---|
| P6-01 | Công thức Tiêu được 3 tầng trong `packages/domain` (`planning`), oracle Python, property test | ADR-0021; behavior §5.1; glossary §3 | Trùng oracle trên 100 bộ dữ liệu | P2-02 | chưa làm |
| P6-02 | Tổng quan: ba con số chính, thẻ "Cần bạn xem", tổng hợp, tài sản, bộ lọc trong URL, đi sâu | FR-DASH-01…08 | E2E theo tiêu chí chấp nhận | P6-01, P8-02 | chưa làm |
| P6-03 | Ghi chép: bộ phân tích luật + bảng chuẩn hóa tiếng lóng tiền tệ dùng chung; xem trước, xác nhận, cảnh báo trùng và bất thường | FR-REC-01…06 | Bộ 200 câu: ≥ 98% đúng số tiền | P5-03 | chưa làm |
| P6-04 | OCR 3 lượt, vòng đời bản nháp, mặc định không lưu ảnh, "lưu chứng từ" lên R2 90 ngày | FR-TXN-05; ADR-0020 | 9/9 ảnh mẫu đúng; tổng sai → "Cần bạn xem" | P5-01 | chưa làm |
| P6-05 | CSV: ghép cột, khử trùng cứng và mềm, ghi theo lô 200 dòng | FR-TXN-06 | Nhập cùng file hai lần → không ghi thêm | P3-02 | chưa làm |
| P6-06 | Sổ giao dịch, chi tiết, sửa bằng bút toán đảo, 409 khi xung đột, ghi offline chỉ cho tạo mới | FR-TXN-02…04 | Property test đảo giao dịch | P3-02 | chưa làm |
| P6-07 | Radar 7 mô hình, cảnh báo chủ động 8 loại (khử trùng theo kỳ, giờ yên lặng), bản tin tuần | FR-ANA-02, 05, 06; behavior §5.4, §5.5 | Trùng oracle; test khử trùng cảnh báo | P6-01, P1-03 | chưa làm |
| P6-08 | Màn mở đầu Trợ lý: `GET /v2/ai/home`, lời chào không LLM, bảng ngày Tết 2026–2036, chống lặp 10 lần, "3 điều cần biết" | FR-AI-07 | Test 11 lần mở | P6-07 | chưa làm |
| P6-09 | Cài đặt Trợ lý (`version`, 409), lịch sử hội thoại (tìm theo tiêu đề ở trình duyệt) | FR-AI-02, 08 | E2E đổi cài đặt trên hai thiết bị | P5-04 | chưa làm |
| P6-10 | Tư vấn tài chính: hàm tất định (PMT, lãi thực trả góp 0%, thuế TNCN…), luôn ≥ 2 phương án | FR-ADV-01…05 | Trùng oracle trên 200 bộ | P5-03 | chưa làm |
| P6-11 | Tư vấn mua sắm: hỏi làm rõ, 10 thẻ, bảng so sánh, điểm khả năng chi trả, ba phương án, xếp hạng trung lập bằng kiểu, `NoopLinker`, cảnh báo trước khi mua | FR-SHOP-01…11 | Test bật/tắt affiliate không đổi thứ hạng | P6-01, P5-03 | chưa làm |
| P6-12 | Kế hoạch: ngân sách, khoản định kỳ và khoản chi không theo tháng, đầu tư, mục tiêu, Plan & Aim có `version` | FR-PLAN-01…05 | Theo tiêu chí từng FR | P6-01 | chưa làm |
| P6-13 | Sandbox: 30 lần/5 phút mỗi IP, không cần mã xác nhận, phiên 4 giờ/24 giờ, banner, kịch bản 3 khoảnh khắc là smoke sau deploy | FR-DEMO-01…07 | Smoke 3 khoảnh khắc xanh trên production | P6-03, P6-11, P1-11 | chưa làm |
| P6-14 | Quyền riêng tư: trang `/me/privacy`, đồng ý theo mục đích, xuất dữ liệu, ẩn số tiền | FR-PRIV-01…08 | Theo tiêu chí từng FR | P3-08, P5-06 | chưa làm |
| P6-15 | Cổng quản trị: giám sát theo SLO, công tắc tắt nhanh, job, kiểm toàn vẹn sổ cái, cờ tính năng | FR-ADMIN-02…09 | Theo tiêu chí từng FR | P2-10, P4-10 | chưa làm |

---

## P7. Giọng nói

| Mã | Việc | Đọc | Xong khi | Phụ thuộc | Trạng thái |
|---|---|---|---|---|---|
| P7-01 | Giao diện giọng nói: bấm giữ, rảnh tay, trạng thái, xin quyền, hướng dẫn khi bị từ chối hoặc trong Zalo | FR-VOICE-01 | Test với `--use-file-for-fake-audio-capture` | P4-08, P8-02 | chưa làm |
| P7-02 | VAD tải khi bấm micro lần đầu, cắt 450 ms, tối đa 20 giây, gửi WAV PCM 16 kHz; một `AudioContext` dùng lại | FR-VOICE-02; ADR-0014 | Test 25 giây → 2 đoạn | P7-01 | chưa làm |
| P7-03 | `POST /v2/ai/transcribe`: Groq (timeout 5 giây) → `gemini-3.5-transcribe`; `prompt` ≤ 224 token; chuẩn hóa số tiền; không lưu audio | FR-VOICE-03 | Bộ test chuẩn hóa tiếng lóng; không có audio trong storage | P5-01, P2-05 | chưa làm |
| P7-04 | Đọc to: cắt câu, làm sạch, đọc số thành chữ, `POST /v2/ai/tts` Azure F0 (câu đầu riêng, câu 2–3 gộp), dự phòng giọng trình duyệt, chỉ 3 câu, không đọc số khi ẩn số tiền | FR-VOICE-05 | Test 5 câu → 2 request TTS | P7-03 | chưa làm |
| P7-05 | Ngắt lời ≤ 100 ms; ngắt bằng giọng tắt mặc định, có tự hiệu chỉnh; chế độ rảnh tay ghi vào "Chờ xác nhận" | FR-VOICE-04 mục 5, FR-VOICE-06 | Test theo tiêu chí | P7-04, P5-04 | chưa làm |
| P7-06 | 👤 Thu 150 đoạn ghi âm thật (đủ ba miền, có mẫu đồng ý), chạy đánh giá ngoại tuyến, chọn lại nhà cung cấp theo số đo | FR-VOICE-03 mục 6 | Báo cáo WER và đúng số tiền theo từng miền | P7-03 | chưa làm |

---

## P8. Frontend, PWA, landing

| Mã | Việc | Đọc | Xong khi | Phụ thuộc | Trạng thái |
|---|---|---|---|---|---|
| P8-01 | Nén ảnh, video linh vật; linh vật nhẹ (bỏ xử lý điểm ảnh trên luồng chính); bỏ polling 3 giây, làm mới bằng SSE `workspace.changed` (G-UX-01, 03, 04) | ux-ui §2.2, §10 | Tổng quan tải ≤ 2 MB; TBT < 200 ms | P2-07 | chưa làm |
| P8-02 | Điều hướng mới (Tổng quan · Giao dịch · (+) Ghi nhanh · Kế hoạch · Trợ lý), trang Tôi, nhãn tiếng Việt, chuyển hướng đường dẫn cũ (G-UX-07) | ux-ui §3.2; PRD §4 | E2E mọi đường dẫn cũ chuyển đúng | — | chưa làm |
| P8-03 | Base UI cho primitive; token hai lớp; giao diện tối; "Giảm chuyển động" bằng hiệu ứng thay thế (G-UX-09, G-UX-10). *Không làm file design tokens riêng* (đội đã bỏ bước này) | ux-ui §7, Q2, Q4 | axe không lỗi; WCAG 2.2 AA | P8-02 | chưa làm |
| P8-04 | PWA: manifest, service worker tự viết (~150 dòng), hàng đợi offline cho tạo giao dịch, banner cập nhật, nút cài (G-UX-05) | ux-ui §9.3; FR-LAND-06 | Lighthouse PWA đạt; offline ghi được giao dịch | P8-02 | chưa làm |
| P8-05 | Landing: bản build HTML/TS riêng, 8 phần, 12 hiệu ứng (GSAP + ScrollTrigger sau khi đọc điều khoản), bản nhẹ, chuyển hướng ở edge, `/e` đếm sự kiện không cookie | `01-landing.md`; ADR-0015 | Theo tiêu chí FR-LAND-01…08 (Lighthouse ≥ 90, a11y = 100) | P4-08 | chưa làm |
| P8-06 | Đo `web-vitals`, lỗi frontend qua `/v2/client-errors`, font chỉ subset Latin + Việt (G-UX-11, G-UX-12) | nfr-operations §6.3; ux-ui §10 | CLS ≤ 0,1 ở mọi trang | P8-02 | chưa làm |

---

## P9. Kiểm thử nâng cao

| Mã | Việc | Đọc | Xong khi | Phụ thuộc | Trạng thái |
|---|---|---|---|---|---|
| P9-01 | Property test bất biến sổ cái (fast-check) + oracle Python (G-T-04) | test-strategy §2 | Chạy mỗi PR | P2-02 | chưa làm |
| P9-02 | Mutation test (Stryker) cho phần tính tiền, hằng đêm, ngưỡng 70% | test-strategy Q2 | Báo cáo hằng đêm | P9-01 | chưa làm |
| P9-03 | Playwright 10 hành trình trên backend thật; Chromium mỗi PR, WebKit và Firefox hằng đêm (G-T-03) | test-strategy §6 | 10/10 xanh | P6-13 | chưa làm |
| P9-04 | Schemathesis hằng đêm; fuzz API (G-T-08) | test-strategy §4.3 | Chạy hằng đêm | P2-06 | chưa làm |
| P9-05 | Kiểm migration: lint, nâng cấp từ bản trước trên dữ liệu tổng hợp (G-T-05) | test-strategy §4 | Chạy mỗi PR có migration | P1-12 | chưa làm |
| P9-06 | k6 tải và ZAP hằng đêm; lưu kịch bản trong repo (G-T-09) | test-strategy §8, §9 | Báo cáo hằng đêm | P1-11 | chưa làm |
| P9-07 | Đổi tên test theo tính năng thay vì theo mốc (G-T-10) | test-strategy | Không còn tên `m0`…`m7`, `be19` | P2-08 | chưa làm |

---

## P10. Tài liệu theo sau code

| Mã | Việc | Đọc | Xong khi | Phụ thuộc | Trạng thái |
|---|---|---|---|---|---|
| P10-01 | `docs/specs/*.md`: mỗi tính năng một file 50–150 dòng (user story, AC Given/When/Then, luật IF–THEN, mã FR, operation, bảng dữ liệu), sinh từ `docs/requirements/fr/` khi tính năng đó được làm | SRS §1.1 | Mỗi FR đã code có spec | Theo từng việc P6 | chưa làm |
| P10-02 | `docs/agent/requirement-traceability.json` 🔒: FR ↔ spec ↔ operation ↔ test; gộp `be19-rtm.csv`; CI kiểm không thiếu liên kết (G-T-11) | test-strategy §10 | CI đỏ khi FR không có test | P10-01 | chưa làm |
| P10-03 | Cập nhật `AGENTS.md` thành luật cứng ngắn có con số sau khi P2 xong (mỗi luật trỏ tới ADR hoặc test kiểm nó) | AGENTS.md; ARCHITECTURE.md §5 | ≤ 20 luật, mỗi luật có cơ chế kiểm | P2-08 | chưa làm |
| P10-04 | Đánh dấu trạng thái "xong" của các khoản trống G-… trong tài liệu thiết kế khi việc tương ứng xong | Tài liệu thiết kế liên quan | Bảng khoảng trống phản ánh đúng code | Theo từng việc | chưa làm |

---

## Phụ lục. Khoảng trống đã ghi và việc xử lý

| Khoảng trống | Việc |
|---|---|
| Security G-01…G-17 | P0-03, P0-04, P0-06, P0-07, P0-11, P2-05, P4-01…P4-11, P1-02, P5-07 |
| AI G-AI-01…11 | P0-08, P0-09, P0-10, P2-05, P5-01, P5-02, P5-08, P5-09, P4-08 |
| UX G-UX-01…12 | P0-12, P2-07, P8-01…P8-06 |
| Test G-T-01…11 | P0-05, P1-01, P9-01…P9-07, P10-02 |
| NF G-NF-01…09 | P1-01, P1-03, P1-04, P1-13, P1-16 (G-NF-06: log bảo mật 12 tháng ở Postgres + R2, làm cùng P3-07); G-NF-09 đã xong ở SRS v5.0 |
| Deploy G-D-01…13 | P0-01, P0-02, P1-03, P1-09, P1-10, P1-11, P1-12, P1-17, P1-18 |
| Dữ liệu (data-design §1) | P0-13, P3-01…P3-10 |
| API: 41 route ngoài hợp đồng | P2-05, P2-06 |
