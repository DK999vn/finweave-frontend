# M00 · Điểm xuất phát

> Mục tiêu: một nhánh tích hợp duy nhất chứa mọi việc đã làm (P0, P1, P2 của kế hoạch cũ), **toàn bộ test xanh**, làm gốc cho mọi thẻ module. Không có FR riêng.

## Tình trạng nhánh (30/11/2026)

**Đã gộp trong `integration/p0-p2` (`c92af69`):** P0-01…P0-13, P1-01…P1-04, P1-12, P2-01, P2-03, P2-09…P2-11, tài liệu thiết kế (`docs/bo-tai-lieu-thiet-ke`). Kiểm ngày 30/11: backend 257/257, web `tsc` + 232/232 Vitest, build production/admin/mock, image Docker build và chạy `healthy`.

**Chưa gộp (đã code, chờ M00-T01):**

| Nhánh | Commit | Nội dung | Ghi chú |
|---|---|---|---|
| `feat/P0-08-tool-schema-optional` | `dfb8b50` | `category`, `date` không còn bắt buộc trong khai báo tool | |
| `feat/P4-03-password-hardening` | `ff9ab3d` | Từ điển 100.000 mật khẩu, Pwned Passwords, pepper có phiên bản | Thêm migration `021` |
| `feat/P9-05-migration-lint-upgrade` | `63c2615` | Lint migration, test nâng cấp trên Postgres thật | Workflow mới `migration-check.yml` |
| `feat/P1-06-gcp-bootstrap` | `38f7263` | `infra/gcp/bootstrap.sh` | Chưa chạy thật (cần GCP) |
| `feat/P1-08-cloud-run-manifests` | `beff9a6` | `fw-user.yaml`, `fw-ops.yaml`, custom audience `fw-user`/`fw-ops` | |
| `feat/P1-13-backup-job` | `40b7bb1` | Job sao lưu `pg_dump` → `age` → R2, `restore-drill` | |
| `feat/P1-15-budget-guard` | `90c77f9` | Chạm 5 USD thì đổi ingress sang `internal` | |
| `feat/P1-16-grafana-slo` | `ce506cb` | Dashboard SLO, luật cảnh báo, 5 runbook | |
| `feat/P1-09-secret-mount` | `8ad1c28` | Khởi động được khi secret gắn chỉ đọc hoặc là symlink | Đã thử container thật |
| `feat/P1-10-edge-auth` | `6395633` | Gateway gửi ID token + `X-FW-Edge-Auth`; backend production bắt buộc header | Production thiếu `FW_EDGE_SHARED_SECRET` thì không khởi động |
| `feat/P1-14-worker-cron` | `df616b5` | Worker cron gọi `/internal/tick` mỗi giờ, kiểm uptime 5 phút | Nằm trên P1-10 |
| `feat/P1-11-deploy-pipeline` | `694e954` | Pipeline Cloud Run, smoke, tự quay lại | Nằm trên P1-14; chỉ chạy khi `ENABLE_CLOUD_RUN_DEPLOY=true` |
| `fix/e2e-playwright` | `36d1168` | Sửa 27 bài Playwright đỏ từ 15/11, sửa tương phản Plan & Aim | Đang làm dở (M00-T02) |

---

### M00-T01 · Gộp mọi nhánh vào `integration/m00`
- Trạng thái: 🟡 (chờ M00-T02 xong thì gộp `fix/e2e-playwright`)
- Phụ thuộc: —
- Đọc: bảng trên; [kế hoạch cũ](../implementation-plan-cu-p0-p10.md) cho mã việc
- Làm: tạo `integration/m00` từ `integration/p0-p2`, gộp theo thứ tự: P0-08 (schema), P4-03, P9-05, P1-06, P1-08, P1-13, P1-15, P1-16, P1-09, P1-11 (kéo theo P1-10, P1-14), `fix/e2e-playwright`. Gỡ xung đột từng bước, chạy test của nhánh vừa gộp.
- Lưu ý: số migration phải liên tục và không trùng (019 consent, 020 cờ tính năng, 021 pepper mật khẩu); `.github/workflows/verify.yml` giữ đủ các bước của mọi nhánh.
- Xong khi:
  - [ ] Mọi nhánh trong bảng là tổ tiên của `integration/m00`
  - [ ] Backend toàn bộ xanh (gồm OCR với thư mục `Mẫu OCR và Plan&Aim Function` cạnh repo), web `tsc` + Vitest xanh, Playwright mock 89/89 (hoặc chỉ còn các bài đã đánh `fixme` có lý do)
  - [ ] Image Docker build được và container production chạy `healthy` với Postgres 18
- Kết quả:

### M00-T02 · Hoàn tất sửa Playwright (`fix/e2e-playwright`)
- Trạng thái: 🟡
- Phụ thuộc: —
- Đọc: commit `36d1168` (ghi rõ đã sửa gì, còn gì)
- Đã qua: N05, B01–B06, B09, B13-390, B13-360. Đã sửa, chưa chạy lại: B07, B08, OP01, OP03–OP05, B14, N04, N06, B10, B12 (phải build lại bản mock vì đổi CSS).
- Còn làm:
  - B20: "Lịch góp & điều kiện hoàn thành" nay nằm trong khung "Giả định đầu tư và mô phỏng nâng cao".
  - PET-01 (phần trong chat), PET-02: **đánh `test.fixme` kèm ghi chú "chờ M10"** — chủ repo đã quyết linh vật để giai đoạn tô.
- Xong khi:
  - [ ] Playwright mock 89 bài: qua hết trừ PET-01/02 (fixme)
  - [ ] So với `momo-contest` không có bài nào từ qua thành lỗi
- Kết quả:

### M00-T03 · P1-11 dùng custom audience
- Trạng thái: ⬜
- Phụ thuộc: M00-T01
- Làm: trong `.github/workflows/deploy-production.yml`, đổi `id_token_audience` của bước smoke sang `fw-user` / `fw-ops` (đã khai báo ở `fw-user.yaml`, `fw-ops.yaml`); cập nhật `tests/deploy-pipeline.test.ts`.
- Xong khi:
  - [ ] Test pipeline và `workflow-pinning` xanh
- Kết quả:

### M00-T04 · ⛔ Chờ quyết Q1: việc định kỳ sau khi bỏ vòng lặp (P1-03)
- Trạng thái: ⛔ chờ chủ repo
- Vấn đề: `fw_control.purge_runtime_payloads()` chỉ cấp cho `fw_runtime_retention`, nên `/internal/tick` của `fw-user` trả `retentionPurged: false`. `startAgentRun` chờ agent chạy xong mới trả 202.
- Xong khi:
  - [ ] Có quyết định; tick dọn được dữ liệu hết hạn trên Cloud Run (test Postgres thật)
- Kết quả:

### M00-T05 · 👤 Việc của chủ repo trên GCP, Cloudflare, GitHub
- Trạng thái: ⬜ (chủ repo làm)
- Làm theo thứ tự:
  1. P1-05: tạo project `finweave-run`, gắn billing.
  2. Chạy `infra/gcp/bootstrap.sh` hai lần (P1-06).
  3. P1-07: nạp secret vào Secret Manager (`fw-user-config`, `fw-ops-config`, `fw-edge-secret`, …).
  4. Cloudflare: `wrangler secret put` cho `EDGE_SHARED_SECRET`, `EDGE_INVOKER_KEY`, `CRON_SECRET`, `RESEND_API_KEY`, `ALERT_EMAIL_TO`; biến `UPSTREAM_BACKEND_URL`, `UPSTREAM_OPS_BACKEND_URL`.
  5. GitHub: biến `GCP_*`, `FW_USER_URL`, `FW_OPS_URL`, `NEON_*`; secret `GEMINI_API_KEY` (cho kiểm `models.list`), `NEON_API_KEY`, `NEON_DIRECT_DATABASE_URL`, `EDGE_SHARED_SECRET`, `CLOUDFLARE_*`.
  6. P3-01: nâng Neon lên Postgres 18, diễn tập trên branch.
  7. P1-17: bật `ENABLE_CLOUD_RUN_DEPLOY=true`, chuyển upstream sang Cloud Run, giữ máy cá nhân chạy song song vài ngày.
- Thứ tự bật P1-10: gateway trước, đặt `FW_EDGE_SHARED_SECRET` cho backend, rồi mới chạy backend bản mới ở production.
- Xong khi:
  - [ ] Một lần merge vào `main` đi hết pipeline P1-11 và kịch bản chấm (M04-T07) xanh trên production
- Kết quả:

### M00-T06 · 👤 Phần chưa commit trong thư mục làm việc
- Trạng thái: ⬜ (chủ repo quyết, Claude hỗ trợ)
- Vấn đề: thư mục `finweave` còn 668 file xóa (đợt dọn 27/11) và 54 file giao diện (màu mới, heo đất, linh vật) chưa commit.
- Lưu ý khi gộp: `finweave-web/src/features/plan-aim-sheet.css` sẽ xung đột với M00-T02 ở các dòng màu teal → giữ màu đỏ của bản giao diện mới (đạt tương phản). Các file tài liệu đã commit ở nhánh `docs/bo-tai-lieu-thiet-ke` sẽ chặn checkout nếu bản chưa commit vẫn nằm trong thư mục.
- Xong khi:
  - [ ] Phần dọn dẹp và giao diện nằm trên một nhánh, đã gộp vào nhánh tích hợp
- Kết quả:

---

## Để sau (không thuộc đường chính)

| Việc cũ | Nội dung | Khi nào làm |
|---|---|---|
| P1-18 | Viết lại hướng dẫn deploy thành runbook R1–R7 | Sau M00-T05 |
| P2-04, P2-06, P2-07, P2-08 | Tách `app.ts`, `ai-function-calling.ts`; Spectral/oasdiff; client sinh từ OpenAPI; chuyển `runtime/*` vào `modules/*` | Khi một thẻ module cần, hoặc sau M10 |
| P3-07 | Chuỗi HMAC niêm phong sổ cái | Sau khi xong các module Must |
| P4-08 | CSP chế độ chặn | Cùng M10 (đụng style inline) |
| P9-02, P9-04, P9-06, P9-07 | Mutation test, Schemathesis, k6 + ZAP, đổi tên test | Sau khi xong các module Must |
| P10 | Tài liệu theo sau code | Cuối |
| — | Image backend 371 MB, mục tiêu 300 MB | Khi tối ưu chi phí |
| — | Passkey, tag rules, workbook Plan & Aim còn lưu file cạnh secret → mất khi Cloud Run khởi động lại | Trong M02-T04, M07-T09, M08-T05 |
