# Hướng dẫn Triển khai & Vận hành Production FinWeave với Chi phí $0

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
> **Lưu ý về cơ chế khóa an toàn hiện tại trong Backend (`finweave-backend/src/runtime/config.ts` & `main.ts`)**:
> Hiện tại mã nguồn backend chủ động bật hàng rào **fail-closed**:
> 1. `src/runtime/config.ts` bắt buộc `FW_MODE === 'synthetic-local'`, file secret có `"local": true`, và `databaseUrl` + `origin` phải có hostname là `127.0.0.1` hoặc `localhost` (nếu khác sẽ ném lỗi `REAL_PROFILE_NOT_ENABLED` hoặc `LOCAL_LOOPBACK_REQUIRED`).
> 2. `src/runtime/main.ts` gọi `app.listen({ host: '127.0.0.1', port: ... })`.
>
> Nhờ thiết kế **Cloudflare Tunnel (`cloudflared`)** hoặc **Docker network / SSH tunnel**, bạn có thể đưa ứng dụng lên mạng an toàn mà vẫn giữ backend nghe trên `127.0.0.1` trong giai đoạn thử nghiệm; chỉ khi chuyển sang **Neon PostgreSQL (cloud DB có hostname ngoài localhost)** bạn mới mở khóa có kiểm soát trong `config.ts` theo Mục 2.3 bên dưới.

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

1. Vào [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → kết nối GitHub repo (hoặc deploy bằng CLI từ máy/Actions).
2. Cấu hình Build:
   - **Root directory**: `finweave/finweave-web`
   - **Build command**: `pnpm install --frozen-lockfile --ignore-scripts && pnpm build`
   - **Build output directory**: `dist`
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

### Bước 2.3: Checklist mở khóa `config.ts` khi đưa Backend lên Public Cloud + Neon

> [!WARNING]
> Chỉ thực hiện bước này sau khi đã cấu hình HTTPS (Cloudflare Origin CA / Tunnel), mật khẩu DB riêng không phải superuser/BYPASSRLS, và đã chạy xong bước Audit bảo mật!

Khi chuyển `finweave-backend` từ `synthetic-local` sang dùng **Neon Cloud PostgreSQL** hoặc **HTTPS Origin thật**:
1. Trong `finweave-backend/src/runtime/config.ts`:
   - Mở thêm nhánh `FW_MODE === 'production-selfhost'` (giữ nguyên kiểm tra chặt độ dài 256-bit của `pepper`, `replayKey`, phân tách `ops` vs `user`).
   - Cho phép `url.protocol === 'postgresql:'` với `url.searchParams.get('sslmode') === 'require'` khi ở mode `production-selfhost`.
   - Cho phép `origin.protocol === 'https:'` khớp domain Cloudflare Pages / custom domain của bạn (tuyệt đối KHÔNG cho phép wildcard `*`).
2. Trong `finweave-backend/src/runtime/main.ts`:
   - Bind `host: process.env.FW_BIND_HOST || '127.0.0.1'` (trên Oracle VM/Docker sau Nginx/Cloudflared có thể giữ `127.0.0.1` hoặc đặt `0.0.0.0` bên trong mạng Docker nội bộ).
3. Chạy lại `node scripts/verify-pins.ts` để bảo đảm hợp đồng API/DB (`openapi.json`, `target-model.json`) vẫn giữ nguyên chữ ký SHA-256.

---

## 3. GitHub Actions CI/CD, Grafana Cloud Free & Backblaze B2 Backup ($0)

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

### Bước 3.2: Giám sát miễn phí với Grafana Cloud Free

1. Đăng ký tài khoản miễn phí tại [Grafana Cloud](https://grafana.com/products/cloud/) (10k metrics, 50 GB logs/tháng miễn phí).
2. Trong Grafana Cloud Portal → **Connections → Add new connection → Linux / Docker (Grafana Alloy)** để lấy:
   - `GRAFANA_CLOUD_PROM_URL`
   - `GRAFANA_CLOUD_USER`
   - `GRAFANA_CLOUD_API_KEY` (scope MetricsPublisher + LogsPublisher)
   - `GRAFANA_CLOUD_LOKI_URL`
3. Điền các biến trên vào `.env` (KHÔNG đưa lên Git), tạo file `/etc/alloy/config.alloy` trỏ tới container log & endpoint `http://127.0.0.1:4310/health`, rồi khởi động profile observability:

```bash
docker compose --profile observability up -d grafana-alloy
```

4. Cài đặt 3 cảnh báo tối thiểu trên Grafana Cloud (gửi về Telegram/Email):
   - `/health` HTTP != `200` liên tiếp 2 phút.
   - Tỷ lệ lỗi `5xx` API > `1%`.
   - Dung lượng đĩa server hoặc quota DB Neon vượt `80%`.

### Bước 3.3: Sao lưu & Diễn tập Phục hồi lên Backblaze B2 Free (10 GB)

1. Tạo tài khoản Backblaze B2 Free (miễn phí 10 GB lưu trữ + egress qua Cloudflare Bandwidth Alliance), tạo **Private Bucket** `finweave-backups` và App Key chỉ có quyền đọc/ghi lên bucket đó.
2. Cài đặt `rclone`, `postgresql-client` và `gnupg` trên máy Ubuntu/WSL2/Oracle VM, chạy `rclone config` tạo remote tên `b2finweave` (type `b2`).
3. Tạo file biến môi trường bảo mật `~/.finweave-backup.env`:

```bash
chmod 700 ~/.finweave-backup.env
cat << 'EOF' > ~/.finweave-backup.env
export DATABASE_URL="postgresql://finweave_app:PASSWORD@127.0.0.1:5432/finweave"
export BACKUP_PASSPHRASE="CHANGE_ME_LONG_GPG_PASSPHRASE_STORED_IN_PASSWORD_MANAGER"
export B2_REMOTE_BUCKET="b2finweave:finweave-backups"
export RETENTION_DAYS="7"
EOF
chmod 600 ~/.finweave-backup.env
```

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
