# Đưa backend production lên Render (miễn phí, không cần laptop)

Mục tiêu: backend `user` và `ops` chạy trên Render vùng Singapore, có địa chỉ HTTPS cố định `*.onrender.com`, để `finweave.pages.dev` và `finweave-admin.pages.dev` không còn phụ thuộc laptop và quick tunnel. Cấu hình nằm ở `render.yaml` ở gốc repo.

Gói Free của Render: không cần thẻ, không trả trước; 750 giờ chạy mỗi tháng cho cả workspace; **không có request trong 15 phút thì service tự tắt**, bật lại mất tới khoảng 1 phút; Render có thể khởi động lại service bất cứ lúc nào. Backend không lưu dữ liệu trên đĩa (dữ liệu ở Neon), nên khởi động lại không mất gì.

## Bước 1 — Tạo tài khoản và nối GitHub (chủ dự án, 3 phút)
1. Vào https://render.com, chọn đăng nhập bằng GitHub.
2. Cho phép Render đọc repo `DK999vn/finweave-frontend` (repo private: chọn "Only select repositories" rồi chọn đúng repo này).

## Bước 2 — Tạo hai service từ Blueprint (chủ dự án, 10 phút)
1. Dashboard → **New** → **Blueprint** → chọn repo `finweave-frontend`, nhánh `feat/M10-ux-ui`.
2. Render đọc `render.yaml` và hiện hai service `finweave-user`, `finweave-ops` (Free, Singapore). Nếu vùng Singapore không cho chọn ở gói Free, chọn vùng gần nhất và báo lại.
3. Render hỏi giá trị các biến. **Chép đúng giá trị trong file `.env` đang chạy được trên laptop** (thư mục `finweave`). Biến nào `.env` không có thì để trống. Không gửi giá trị bí mật cho ai, kể cả agent.
4. Bấm **Apply**. Lần build đầu sẽ **lỗi `FW_SECRET_FILE`**, vì chưa có file bí mật. Đó là bình thường, làm tiếp bước 3.

## Bước 3 — Gắn file bí mật cho từng service (chủ dự án, 5 phút)
Với **finweave-user**: Settings/Environment → **Secret Files** → Add:
- Filename: `user.json`
- Nội dung: dán toàn bộ nội dung file `finweave\.local\phase-c-production\user.json`

Với **finweave-ops**: tương tự, filename `ops.json`, nội dung file `ops.json` cùng thư mục.

Sau đó ở mỗi service: **Manual Deploy → Deploy latest commit**. Build lần đầu mất khoảng 5–10 phút. Log đúng sẽ có dòng `user API (production) at http://0.0.0.0:10000` (hoặc `ops API …`).

## Bước 4 — Kiểm tra (chủ dự án, 1 phút)
Mở `https://finweave-user.onrender.com/health` và `https://finweave-ops.onrender.com/health` (tên có thể có thêm hậu tố; xem trên dashboard). Phải thấy `{"healthy":true,"profile":"user"}` / `"ops"`.

Gửi hai địa chỉ này cho agent. Agent sẽ đổi `UPSTREAM_BACKEND_URL` (dự án Pages `finweave`) và `UPSTREAM_OPS_BACKEND_URL` (dự án `finweave-admin`), deploy lại Pages rồi chạy bộ câu hỏi nghiệm thu.

## Bước 5 — Giữ cho service không ngủ (chủ dự án, 5 phút)
1. Tạo tài khoản miễn phí ở https://cron-job.org.
2. Tạo 2 job, mỗi **10 phút** gọi:
   - `https://finweave.pages.dev/health`
   - `https://finweave-admin.pages.dev/health`

   Gọi qua Pages để kiểm luôn cả đường đi.
3. Giữ ấm cả 2 service từ 03/12 tới 11/12 tốn khoảng 430 giờ, dưới mức 750 giờ của tháng 12.

## Bước 6 — Tắt laptop khỏi vai trò máy chủ
Sau khi link thật chạy qua Render:
- Gỡ tác vụ tự chạy: `Unregister-ScheduledTask -TaskName FinWeaveProductionBackend -Confirm:$false`
- Tắt hai cửa sổ backend và đường hầm.

## Gửi mã xác nhận qua HTTPS (bắt buộc trên gói Free)

Render Free chặn cổng SMTP, nên backend gửi thư qua một web app Google Apps Script chạy trên Gmail của dự án (`infra/mail-relay/Code.gs`). Mỗi thư được ký HMAC; relay từ chối chữ ký sai, thư quá 5 phút và thư trùng. Hạn mức Gmail thường: khoảng 100 người nhận mỗi ngày.

1. Tạo một chuỗi bí mật 64 ký tự hex (PowerShell, chép thẳng vào clipboard):
   `$b=New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); -join ($b | ForEach-Object { $_.ToString('x2') }) | Set-Clipboard`
2. Mở https://script.google.com → **New project** → dán toàn bộ `Code.gs` → Lưu.
3. **Project Settings** → **Script Properties** → thêm `RELAY_SECRET` = chuỗi ở bước 1.
4. Chọn hàm `authorize` → **Run** → cấp quyền gửi thư.
5. **Deploy → New deployment → Web app**: *Execute as* **Me**, *Who has access* **Anyone** → chép địa chỉ kết thúc bằng `/exec`.
6. Render `finweave-user` → Environment: `MAIL_PROVIDER=webhook`, `MAIL_WEBHOOK_URL=<địa chỉ /exec>`, `MAIL_WEBHOOK_SECRET=<chuỗi ở bước 1>` → **Save, rebuild, and deploy**.

## Chống bot (Turnstile)
Web đã gắn ô Turnstile, nhưng backend chỉ kiểm mã khi có `FW_TURNSTILE_SECRET`. Lấy **Secret Key** của đúng widget đang dùng (Cloudflare → Turnstile), đặt vào `finweave-user`, rồi thử lại Sandbox và đăng ký: nếu khóa không khớp widget thì cả hai bị chặn, khi đó xóa biến và deploy lại.

## Rủi ro cần kiểm ngay sau khi lên
- **RAM 512 MB:** nếu log báo hết bộ nhớ (out of memory) thì báo lại để giảm tải (ví dụ tắt OCR Tesseract, dùng Gemini đọc ảnh).
- **Bật lại sau khi ngủ mất tới 1 phút:** job ping ở bước 5 là để giám khảo không gặp cảnh này.
- **Sau 23:59:59 ngày 03/12 không deploy lại** (`autoDeploy` đã tắt), trừ khi khởi động lại vì sự cố.

## Ghi chú v1.3 (23/12/2026): giữ ấm sau cuộc thi
Thay cho Bước 5. Worker `finweave-keepwarm` trên Cloudflare tự ngừng ping từ 12/12/2026, nên backend ngủ sau 15 phút và lần gọi đầu mất khoảng 33 giây (đo 23/12), lâu hơn 20 giây web chờ. Đây là lý do đăng ký, đăng nhập báo "Chưa kết nối được máy chủ".
1. Cloudflare → Workers & Pages → `finweave-keepwarm` → Edit code → dán toàn bộ `infra/cloudflare/keepwarm.js` → Deploy. Giữ cron `*/10 * * * *`.
2. Chỉ giữ ấm service user, 06:00–24:00 giờ Việt Nam. Render Free cho 750 giờ/tháng cho cả tài khoản; giữ cả hai service suốt ngày đêm (khoảng 1.490 giờ) sẽ hết hạn mức giữa tháng và mọi service bị dừng.
3. Khi máy chủ vẫn ngủ, màn đăng ký, đăng nhập và Dùng thử gọi `/health` ngay lúc mở, chờ máy chủ dậy tối đa 90 giây rồi mới gửi (`finweave-web/src/services/server-wakeup.ts`).

## Ghi chú v1.2 (18/12/2026): tự deploy sau cuộc thi
Thay cho dòng "Sau 23:59:59 ngày 03/12 không deploy lại" ở trên. Merge vào `main` là backend tự lên, theo thứ tự:
1. `Verify FinWeave` xanh trên lần push vào `main`.
2. Workflow `deploy-render.yml` chạy migration Neon (`pnpm migrate:neon`) bằng role được tạo bảng. Backend không tự tạo bảng khi khởi động: role runtime không có quyền `CREATE`.
3. Migration xanh thì gọi Deploy Hook của `finweave-user` và `finweave-ops`, ghim đúng commit đó (`&ref=<sha>`). Migration đỏ thì không deploy, Render giữ bản đang chạy.

Cài một lần (chủ dự án): GitHub → Settings → Environments → `production` → thêm 3 secret:
- `NEON_DIRECT_DATABASE_URL`: Neon → Connect → bỏ chọn "Connection pooling" (chuỗi không có `-pooler`), role chủ database.
- `RENDER_DEPLOY_HOOK_USER`, `RENDER_DEPLOY_HOOK_OPS`: Render → từng service → Settings → Deploy Hook.

Trên Render, đồng bộ lại Blueprint (Blueprints → FinWeave → Manual Sync) để hai service theo nhánh `main`. Khóa deploy: đặt biến repo `DEPLOY_FREEZE=true`.

Lần chạy thật đầu tiên (18/12/2026, `bcd0b8c`): migration áp dụng `025`, hai service lên qua Deploy Hook, `/health` đều 200. Rút ra:
- Secret `NEON_DIRECT_DATABASE_URL` dùng role `neondb_owner` (project không có role migrator riêng).
- Blueprint đã đọc nhánh `main` và tự đồng bộ: không cần Manual Sync. Nhưng khi PR sửa `render.yaml`, Render deploy ngay lúc merge, trước migration. Với PR có migration mới, tách phần sửa `render.yaml` ra PR riêng.
- `DEPLOY_FREEZE` là biến của repo (Settings → Secrets and variables → Actions → Variables), không phải của environment: job gate không gắn environment.
