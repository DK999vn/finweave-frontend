# Hướng dẫn Triển khai & Vận hành Production FinWeave với Chi phí $0

> **Đã cũ (29/11/2026):** hướng dẫn này ghi Postgres 16, tên miền riêng, Cloudflare Tunnel, backup GPG lên B2. Cách deploy hiện hành ở `deploy-infrastructure.md` (thư mục A) và [ADR-0008](../adr/0008-cloud-run.md). Sẽ viết lại khi làm CI/CD.


> **Trạng thái (27/11/2026):** Hướng dẫn hiện hành. Lưu ý: quick tunnel (`cloudflared tunnel --url`) chỉ dùng thử nghiệm — môi trường thật nên dùng named tunnel; kiểm tra lại domain admin (`finweave-admin.pages.dev` trong `infra/cloudflare/admin-pages.ts`). Chi tiết: [đánh giá từ code](../reviews/2026-11-26-danh-gia-thiet-ke-10-hang-muc.md).

> Kiến trúc kết nối xuyên suốt: **Frontend (Vite/React) ↔ API Edge Proxy (Cloudflare / Nginx) ↔ Backend (Fastify Node 24) ↔ PostgreSQL 16 (RLS Ledger)** + **GitHub Actions CI/CD** + **Grafana Cloud Free** + **Backblaze B2 Free** + **Ubuntu/WSL2 Docker Compose** (+ **Oracle Always Free Lab**).

---

## 0. Kiến trúc tổng thể & Lưu ý quan trọng trước khi Deploy

```text
[Trình duyệt / Mobile PWA]
         │ HTTPS (Cloudflare Edge SSL / Access)
         ▼
[Cloudflare Pages] ──── Static UI (finweave-web/dist)
         │
         ├── /__local/* (Dev/Prototype Local Bridge)
         └── /v2/*  ──► [Cloudflare Worker Proxy hoặc Nginx Reverse Proxy]
                                │ (Qua Cloudflare Tunnel hoặc HTTPS Origin CA)
                                ▼
                        [finweave-backend (Fastify + Node 24)]
                                │
                                ▼
                        [PostgreSQL 16 + RLS] ◄──► (pg_dump + GPG AES256 → Backblaze B2)
                                │
                        [Grafana Alloy Agent] ────► [Grafana Cloud Free Alerts]
```

> [!IMPORTANT]
> **Cơ chế Runtime Production đã hỗ trợ đầy đủ (`finweave-backend/src/runtime/config.ts` & `main.ts`)**:
> Backend hỗ trợ 2 chế độ vận hành linh hoạt qua biến môi trường `FW_MODE`:
> 1. `FW_MODE=synthetic-local`: Dành cho kiểm thử loopback nội bộ trên `127.0.0.1`.
> 2. `FW_MODE=production`: Kết nối trực tiếp cơ sở dữ liệu **Neon Cloud PostgreSQL 16** (`sslmode=require`) và origin Cloudflare Pages qua Cloudflare Tunnel Zero-Trust. Cả 2 profile `FW_PROFILE=user` (cổng 4310) và `FW_PROFILE=ops` (cổng 4311) đều vận hành ổn định trên production.

---

## 1. Môi trường 1: Ubuntu / WSL2 + Docker Compose trên máy cá nhân ($0)

Phù hợp để học container security, reverse proxy, database persistence và chạy toàn bộ stack `Web ↔ API ↔ Backend ↔ PostgreSQL` ngay trên máy Windows (WSL2 Ubuntu) hoặc máy Linux cá nhân.

### Bước 1.1: Chuẩn bị `.env` và Secret JSON cục bộ

Trong thư mục `finweave/`, tạo thư mục `.local` (đã có trong `.gitignore`) và file `.env` (KHÔNG commit `.env` lên Git):

```bash
cd finweave
mkdir -p .local

# Tạo mật khẩu ngẫu nhiên cho PostgreSQL Docker
cat << 'EOF' > .env
POSTGRES_DB=finweave
POSTGRES_USER=finweave_app
POSTGRES_PASSWORD=CHANGE_ME_STRONG_LOCAL_PG_PASSWORD
FW_PROFILE=user
FW_MODE=synthetic-local
FW_HOST_SECRET_FILE=./.local/docker-user-secret.json
WEB_PORT=8080
EOF
```

Tạo hai khóa 256-bit ngẫu nhiên (`base64url`) cho file secret mà `finweave-backend/src/runtime/config.ts` yêu cầu:

```bash
PEPPER=$(openssl rand -base64 32 | tr '+/' '-_' | tr -d '=')
REPLAY=$(openssl rand -base64 32 | tr '+/' '-_' | tr -d '=')

cat << EOF > .local/docker-user-secret.json
{
  "profile": "user",
  "databaseUrl": "postgresql://finweave_app:CHANGE_ME_STRONG_LOCAL_PG_PASSWORD@127.0.0.1:5432/finweave",
  "origin": "http://127.0.0.1:4310",
  "pepper": "${PEPPER}",
  "replayKey": "${REPLAY}",
  "recoveryEpoch": 0,
  "local": true
}
EOF
chmod 600 .local/docker-user-secret.json
```

> **Mẹo Networking Docker Compose vs Loopback Gate**:
> Nếu `finweave-backend` chạy bên trong container bridge riêng, hostname `postgres` không phải `127.0.0.1`. Để giữ nguyên hàng rào an toàn của `config.ts` trong giai đoạn local Docker test, bạn có thể:
> - Chạy Postgres bằng Docker (`docker compose up -d postgres`) mở cổng `127.0.0.1:5432:5432` rồi chạy backend trực tiếp trên WSL2 Node 24 (`node src/runtime/main.ts`), HOẶC
> - Bổ sung allowlist hostname nội bộ (`'postgres'`) & `'0.0.0.0'` bind chỉ khi `FW_CONTAINER_NETWORK=1` trong `config.ts` / `main.ts` cho môi trường Docker Compose riêng.

### Bước 1.2: Build & Khởi chạy với Docker Compose

```bash
# Kiểm tra cú pháp compose
docker compose config

# Build & chạy nền PostgreSQL + Backend + Web Nginx
docker compose up -d --build postgres finweave-backend finweave-web

# Kiểm tra sức khỏe container
docker compose ps
curl -fsS http://127.0.0.1:8080/health
```

Truy cập giao diện qua Nginx container tại: `http://127.0.0.1:8080`.
Kiểm tra lại định kỳ với Playwright hoặc các security flags đã bật trong `docker-compose.yml` (`no-new-privileges:true`, `cap_drop: [ALL]`, non-root user `node` & `nginx`).

---

## 2. Môi trường 2: Cloudflare Free + Neon PostgreSQL Free (hoặc D1)

### Bước 2.1: Deploy Frontend lên Cloudflare Pages ($0 Unlimited Bandwidth)

> [!CAUTION]
> **Quy tắc Same-Origin cho Cookie `HttpOnly` & CSRF**: Khi build User Portal (`finweave-web`) để deploy lên Cloudflare Pages, **BẮT BUỘC giữ `VITE_API_URL=""` (rỗng)**. Thư mục `finweave-web/functions/v2/[[catchall]].ts` tự động trở thành Cloudflare Pages Function reverse proxy ngay trên cùng origin `https://finweave.pages.dev/v2/*`! Nếu đặt `VITE_API_URL` sang domain khác (`*.trycloudflare.com`), trình duyệt sẽ không đọc được cookie `fw_test_csrf` khác origin và lỗi `403 FORBIDDEN`.

1. Vào [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → kết nối GitHub repo (hoặc deploy bằng CLI từ máy/Actions).
2. Cấu hình Build:
   - **Root directory**: `finweave/finweave-web`
   - **Build command**: `pnpm install --frozen-lockfile --ignore-scripts && VITE_DATA_MODE=backend VITE_API_URL="" pnpm build`
   - **Build output directory**: `dist`
   - Trên Cloudflare Pages Dashboard → **Settings → Environment Variables**: khai báo `UPSTREAM_BACKEND_URL` (URL Tunnel trỏ về cổng 4310) và `ALLOWED_ORIGIN=https://finweave.pages.dev`.
3. Hoặc deploy thủ công từ máy:

```bash
cd finweave/finweave-web
npx wrangler pages deploy dist --project-name=finweave
```

### Bước 2.2: Cloudflare D1 vs Neon PostgreSQL Free — Chọn sao cho đúng?

- **Neon Free (`0.5 GB` storage, PostgreSQL 16 thật)**: **Bắt buộc cho Core Ledger của FinWeave**, vì `finweave-backend/database/runtime/001..012.sql` sử dụng PostgreSQL Schemas (`fw_control`, `fw_ops`), Row-Level Security (RLS) và kiểu dữ liệu ACID mà SQLite/D1 không tương thích 1:1.
- **Cloudflare D1 Free (`5 GB` storage, 5M reads/day)**: Dùng làm **Edge Cache / Edge State** cho `finweave/infra/cloudflare/wrangler.toml` (lưu cache giá Vàng/VN30 theo chu kỳ 30 giây, quy tắc `#Tag` đồng bộ nhanh hoặc log Edge Worker).

Tạo database Neon Free và chạy migration:

```bash
# 1. Lấy Neon connection string dạng:
#    postgresql://<user>:<pass>@ep-xxx.ap-southeast-1.aws.neon.tech/finweave?sslmode=require
export DATABASE_URL="postgresql://USER:PASS@HOST.neon.tech/finweave?sslmode=require"

# 2. Nạp tuần tự 12 file schema runtime (001 đến 012)
for f in finweave/finweave-backend/database/runtime/*.sql; do
  echo "Applying $f..."
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$f"
done
```

Tạo Cloudflare D1 database cho Worker gateway:

```bash
cd finweave/infra/cloudflare
npx wrangler d1 create finweave-d1
# Copy database_id trả về điền vào wrangler.toml dòng database_id = "..."
```

### Bước 2.3: Cấu hình Khởi động Backend Production thật

Backend đã hỗ trợ sẵn chế độ `FW_MODE=production`:
1. **Core User API (Cổng 4310)**:
   - Cấu hình file bí mật: `.local/docker-user-secret.json` trỏ tới connection string Neon DB (`sslmode=require`) và origin `http://127.0.0.1:4310` (hoặc đặt biến `FW_CORS_ORIGIN=https://finweave.pages.dev` để override trực tiếp origin khi đi qua Cloudflare).
   - Nếu muốn bật nút **1-tap Sandbox Giám khảo** (`POST /v2/demo/sandbox`) trên bản backend demo, thêm `$env:FW_ENABLE_DEMO_SANDBOX = '1'`.
   - Chạy lệnh khởi động:
     ```powershell
     $env:FW_PROFILE = 'user'; $env:FW_MODE = 'production'; $env:FW_SECRET_FILE = '.local/docker-user-secret.json'; $env:FW_CORS_ORIGIN = 'https://finweave.pages.dev'; $env:FW_ENABLE_DEMO_SANDBOX = '1'; node finweave-backend/src/runtime/main.ts
     ```
   - Chạy Cloudflare Tunnel: `cloudflared tunnel --url http://127.0.0.1:4310`.
2. **Operations Ops API (Cổng 4311)**:
   - Cấu hình file bí mật: `.local/docker-ops-secret.json` phân tách 2 user riêng biệt: `databaseUrl` dùng role `fw_neon_ops` (Auth pool) và `opsBusinessDatabaseUrl` dùng role `fw_neon_ops_business` (Business pool).
   - Chạy lệnh khởi động:
     ```powershell
     $env:FW_PROFILE = 'ops'; $env:FW_MODE = 'production'; $env:FW_SECRET_FILE = '.local/docker-ops-secret.json'; node finweave-backend/src/runtime/main.ts
     ```
3. **Admin Operations Portal (`https://finweave-admin.pages.dev/`)**:
   - Build bản Production (`VITE_ADMIN_DATA_MODE=backend` với `VITE_OPS_API_URL=""`, cấu hình sẵn trong `finweave-web/admin/.env.production`) kèm Edge Worker (`_worker.js` từ `infra/cloudflare/admin-pages.ts`):
     ```bash
     cd finweave/finweave-web
     VITE_ADMIN_DATA_MODE=backend VITE_OPS_API_URL="" pnpm build:admin
     pnpm build:admin:pages
     npx wrangler pages deploy dist-admin --project-name=finweave-admin
     ```
   - Khi nối với Ops Backend thật (`FW_PROFILE=ops`, cổng `4311`), đặt `origin: "https://finweave-admin.pages.dev"` trong file secret JSON của Ops Backend, cấu hình secret `UPSTREAM_OPS_BACKEND_URL` cho project `finweave-admin` trên Cloudflare Pages (`npx wrangler pages secret put UPSTREAM_OPS_BACKEND_URL --project-name=finweave-admin`) rồi trỏ Cloudflare Tunnel về `http://127.0.0.1:4311`.
   - Khi phát triển cục bộ (cổng `4183`): đặt `VITE_ADMIN_DATA_MODE=backend` trong `finweave-web/admin/.env.local` và chạy `node node_modules/vite/bin/vite.js --config vite.admin.config.ts`.

---

## 3. GitHub Actions CI/CD, Grafana Cloud Free & Sao lưu Khôi phục Thảm họa ($0)

### Bước 3.1: Kích hoạt GitHub Actions CI/CD

File pipeline đã được tạo sẵn tại `finweave/.github/workflows/ci-cd-production.yml`.
- Mỗi lần `push` hoặc `pull_request` vào `main`, pipeline tự động chạy:
  1. `tsc --noEmit` + `verify-pins.ts` + `45/45` screenshot tests + `17/17` agent tests (`finweave-backend`).
  2. `tsc --noEmit` + `140/140` Vitest tests + `vite build` (`finweave-web`).
  3. **Security Audit Hygiene Gate**: quét rò rỉ API key/DB URI, cấm CORS `*`, cấm regression màu tím cũ.
- Để tự động deploy Cloudflare Pages sau khi CI xanh:
  - Trong GitHub Repo → **Settings → Secrets and variables → Actions**:
    - Thêm **Secrets**: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
    - Thêm **Variable**: `ENABLE_CLOUDFLARE_DEPLOY` = `true`.

### Bước 3.2: Giám sát viễn trắc với Grafana Cloud Free

1. Đăng ký tài khoản miễn phí tại [Grafana Cloud](https://grafana.com/products/cloud/) (10k metrics, 50 GB logs/tháng miễn phí).
2. Tạo Access Policy với quyền `logs:write` và `metrics:write`, trỏ về region Singapore (`prod-ap-southeast-1`):
   - `GRAFANA_CLOUD_LOKI_URL`: `https://insight-logs-prod-ap-southeast-1.grafana.net`
   - `GRAFANA_CLOUD_USER`: ID người dùng (ví dụ: `1924462`)
   - `GRAFANA_CLOUD_API_KEY`: Mã token `glc_...`
3. Backend tự động đẩy các log bảo mật và viễn trắc lên Loki. Xem log trực tiếp tại:
   `https://honestmeadow1524.grafana.net/explore` với truy vấn LogQL: `{service_name="finweave"}`.

### Bước 3.3: Sao lưu & Diễn tập Phục hồi Thảm họa Đa nền tảng (AES-256 + Cloudflare D1)

Hệ thống cung cấp sẵn công cụ sao lưu và kiểm thử khôi phục tự động độc lập nền tảng tại `finweave/tools/setup-step6-backup.mjs`:

1. **Chạy sao lưu và diễn tập khôi phục ngay**:
   ```powershell
   node finweave/tools/setup-step6-backup.mjs
   ```
2. **Quy trình 5 bước tự động**:
   - Xuất dữ liệu 90 bảng từ **Neon PostgreSQL 16**.
   - Nén GZIP level 9 + mã hóa mật mã học chuẩn **AES-256-GCM**.
   - Tạo file đối soát toàn vẹn SHA-256 Manifest trong `.local/backups/`.
   - **Restore Verification Drill**: Tự động giải mã vào bộ nhớ tạm, giải nén và đếm đối soát 100% số dòng của từng bảng.
   - **Off-Host Replication**: Tự động nhân bản các khối dữ liệu mã hóa lên **Cloudflare D1 (`finweave-d1`)**, đảm bảo dữ liệu không phụ thuộc vào một nhà cung cấp duy nhất.

4. Cấp quyền thực thi và chạy thử backup ngay:

```bash
chmod +x finweave/tools/backup-b2.sh
set -a && source ~/.finweave-backup.env && set +a
./finweave/tools/backup-b2.sh
```

5. Đặt Cron tự động lúc `02:30` sáng hằng ngày (`crontab -e`):

```cron
30 2 * * * . $HOME/.finweave-backup.env && /path/to/finweave/tools/backup-b2.sh >> /var/log/finweave-backup.log 2>&1
```

6. **Diễn tập phục hồi (Restore Drill bắt buộc hàng tháng — SOP-PROD-01 Step 12)**:

```bash
# Tải bản mới nhất từ B2, kiểm SHA-256, giải mã và thử khôi phục vào DB tạm:
rclone copy b2finweave:finweave-backups/daily/ /tmp/dr-test/ --max-age 24h
cd /tmp/dr-test && sha256sum -c *.sha256
gpg --decrypt finweave-*.dump.gpg > restored.dump
pg_restore --clean --if-exists -d postgresql://finweave_app:PASS@127.0.0.1:5432/finweave_dr restored.dump
rm -rf /tmp/dr-test
```

---

## 4. Oracle Cloud Always Free (Production Infrastructure Lab)

Nếu được cấp máy ảo **Oracle Cloud Always Free (VM.Standard.A1.Flex — tối đa 4 OCPU ARM64 + 24 GB RAM + 200 GB Block Volume, $0/tháng)**:

1. **Hệ điều hành**: Chọn **Ubuntu 24.04 Minimal ARM64**.
2. **Hardening Linux cơ bản (trước khi mở dịch vụ)**:
   - Tắt đăng nhập SSH bằng mật khẩu (`PasswordAuthentication no`, chỉ dùng SSH key).
   - Bật tường lửa UFW chỉ cho phép SSH (port `22` từ IP của bạn) — **KHÔNG cần mở port 80/443 nếu dùng Cloudflare Tunnel (`cloudflared`)**! Đây là cách ẩn hoàn toàn IP thật của Oracle VM khỏi internet công cộng.
   - Cài đặt Docker Engine chính thức cho `arm64`.
3. **Kết nối Backend Oracle VM ↔ Cloudflare Pages bằng Cloudflare Tunnel ($0)**:

```bash
# Trên Oracle VM (Ubuntu ARM64)
curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg | sudo tee /usr/share/keyrings/cloudflare-main.gpg >/dev/null
# Cài cloudflared rồi chạy tunnel trỏ https://api.your-domain.com -> http://127.0.0.1:4310
cloudflared tunnel route dns finweave-api api.your-domain.com
```

Với mô hình này:
- **Cloudflare Pages** phục vụ static SPA React (`finweave-web/dist`) miễn phí băng thông toàn cầu.
- **Cloudflare Tunnel + Zero Trust / Access** bảo vệ đường về Fastify API trên Oracle VM (hoặc Docker Compose) mà thậm chí không phải mở port Public Inbound trên VCN Oracle!
- **Grafana Cloud + Backblaze B2** giám sát và bảo vệ dữ liệu PostgreSQL liên tục với chi phí **0 đồng/tháng**.

---

## 5. Checklist Go / No-Go trước khi dùng dữ liệu tiền thật

- [ ] `node scripts/verify-pins.ts` trả về `"status":"PASS"`.
- [ ] Backend unit tests (`screenshot*.test.ts`, `agent-runtime.test.ts`) và Frontend (`vitest run`, `vite build`) PASS 100%.
- [ ] File `.env`, `docker-user-secret.json`, `~/.finweave-backup.env` đều `chmod 600` và KHÔNG nằm trong `git status`.
- [ ] Đã chạy thử `backup-b2.sh` VÀ đã thử `pg_restore` thành công sang một database tạm.
- [ ] Đã bật HTTPS + Security Headers (`X-Content-Type-Options`, `X-Frame-Options`, CORS strict origin) và cảnh báo Grafana Cloud.

---

## 6. MoMo TechDay Contest Deploy & Demo 3-Phút Checklist

1. **PostgreSQL + Vector Migration (Neon Cloud PostgreSQL 16):**
   - Chạy lần lượt `finweave-backend/database/runtime/001..017_momo_ai_core.sql` và bật `CREATE EXTENSION IF NOT EXISTS vector;` để kích hoạt cột `vector(768)` trên `fw_ai.memory_chunks` & `fw_ai.knowledge_chunks`.
2. **Backend Environment (`FW_MODE=production`, `FW_PROFILE=user`):**
   - Bắt buộc cấu hình trong `FW_SECRET_FILE` + environment: `GEMINI_API_KEY`, `GEMINI_EMBEDDING_MODEL=gemini-embedding-001`, `FW_DATA_ENCRYPTION_KEY`, `FW_BANK_WEBHOOK_SECRET`, `RP_ID` khớp domain HTTPS thực tế và `origin` khớp Cloudflare Pages.
3. **Frontend Production Build (`VITE_DATA_MODE=backend`):**
   - Build `finweave-web` (`node scripts/be19-check.cjs build`) kiểm tra zero error cả `dist` lẫn `dist-admin`.
4. **Kịch bản Smoke Test 3 phút sau khi Deploy Live:**
   - Mở URL ẩn danh → bấm **Nạp Demo MoMo (3 tháng)** → kiểm tra Safe-to-Spend & Weekly Recap.
   - Quét / dán hóa đơn 6 món FujiMart hoặc hỏi Shopping Copilot (3 Tier + Sale-Ảo + slider).
   - Hỏi Hybrid RAG (*"đồ uống giải khát"* / *"thuế TNCN"* / *"trả góp 0% phí chuyển đổi 5%"*).
   - Bấm **Chuẩn bị thanh toán VietQR** → **Xác thực Passkey** → **Thanh toán Sandbox & Ghi sổ kép**.
   - Vào `/privacy-center` → chạy **AI Dọn sạch sổ cái**, **Hoàn tác Undo**, **Export JSON/CSV** và kiểm tra Privacy Mask `•••••• ₫`.
