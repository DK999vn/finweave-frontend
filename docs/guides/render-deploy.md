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

## Rủi ro cần kiểm ngay sau khi lên
- **Gửi OTP qua Gmail:** có thể bị chặn nếu Render chặn cổng SMTP ở gói Free. Thử đăng ký bằng email thật; nếu không nhận được mã thì đặt `MAIL_PROVIDER` sang Resend (gửi qua HTTPS) với `RESEND_API_KEY`.
- **RAM 512 MB:** nếu log báo hết bộ nhớ (out of memory) thì báo lại để giảm tải (ví dụ tắt OCR Tesseract, dùng Gemini đọc ảnh).
- **Bật lại sau khi ngủ mất tới 1 phút:** job ping ở bước 5 là để giám khảo không gặp cảnh này.
- **Sau 23:59:59 ngày 03/12 không deploy lại** (`autoDeploy` đã tắt), trừ khi khởi động lại vì sự cố.
