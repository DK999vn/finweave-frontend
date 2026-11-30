# Dùng FinWeave trên máy cá nhân & Môi trường Production

> **Trạng thái (27/11/2026):** Các file `.cmd` đã chuyển vào `scripts/windows/` (27/11/2026). Chi tiết: [đánh giá từ code](../reviews/2026-11-26-danh-gia-thiet-ke-10-hang-muc.md).

FinWeave hỗ trợ 2 môi trường vận hành:
1. **Bản Production Thật ($0 Cloud Stack)**:
   - Web Production: **`https://finweave.pages.dev`** (Cloudflare Pages CDN toàn cầu).
   - Core User Backend: Cổng `4310` kết nối qua Cloudflare Tunnel Zero-Trust.
   - Operations Admin Backend: Cổng `4311` (`FW_PROFILE=ops`, `FW_MODE=production`).
   - Cổng Quản trị Admin: **`http://127.0.0.1:4183`** (`VITE_ADMIN_DATA_MODE=backend`).
   - Cơ sở dữ liệu: **Neon Cloud PostgreSQL 16** (`ep-small-flower-az0xpj4v.c-3.ap-southeast-1.aws.neon.tech`).
2. **Bản Local Thử nghiệm**: Chạy trên máy Windows cục bộ với Fastify + PostgreSQL.

## Mở ứng dụng Production & Quản trị Thật

1. Khởi động các tiến trình dịch vụ:
   - User Backend (4310): Chạy với secret `docker-user-secret.json`.
   - Ops Backend (4311): Chạy với secret `docker-ops-secret.json` (kết nối Neon DB với vai trò phân quyền `fw_neon_ops` & `fw_neon_ops_business`).
   - Admin Vite (4183): Khởi chạy tại `finweave-web` bằng lệnh `node node_modules/vite/bin/vite.js --config vite.admin.config.ts`.
2. Mở trình duyệt:
   - **Giao diện người dùng**: Truy cập `https://finweave.pages.dev` (hoặc `http://127.0.0.1:5173` khi test local). Đăng nhập bằng `real.owner@example.com` / `StrongPass!2026`. Mã OTP kiểm tra trong `.local/mail/latest-otp.json`.
   - **Cổng Quản trị Vận hành**: Truy cập `http://127.0.0.1:4183`. Đăng nhập bằng tài khoản quản trị:
     - **Email**: `admin@finweave.test`
     - **Mật khẩu**: `AdminPass!2026RealOps`
     - **Mã MFA**: Chạy `node tools/get-mfa.mjs` trong terminal để sinh mã 6 số TOTP RFC 6238 thời gian thực (đổi sau mỗi 30s). Huy hiệu góc sidebar hiển thị màu xanh: **`Máy chủ Production`**.

## Nhập giao dịch bằng ảnh

1. Mở bản local trên Windows, vào **Giao dịch** và chọn đúng tài khoản ngân hàng. Nếu chưa có, thêm tài khoản tiền trước.
2. Chọn **Chọn ảnh giao dịch** hoặc **Chụp ảnh**. Bộ đọc dùng chung cho nhiều bố cục ngân hàng, có thể chứa nhiều giao dịch; tên ngân hàng không phải điều kiện để nhận diện.
3. Tùy chọn tự lưu được bật sẵn. Khi đủ trường, hệ thống tự ghi từng giao dịch và bỏ qua mã trùng; ảnh thiếu thông tin sẽ chờ sửa và xác nhận. Muốn xem trước mọi ảnh, tắt tùy chọn này trước khi tải.
4. Mở chi tiết để xem nguồn ảnh, giờ giao dịch, dữ liệu đọc và mã ảnh. Số dư cuối trong ảnh không tự thay số dư/tiền đầu kỳ.

Ảnh PNG/JPG/WebP tối đa 10 MB; xử lý cục bộ bằng Windows OCR. Máy hiện dùng ngôn ngữ en-US nên chữ tiếng Việt có thể mất dấu hoặc đọc sai. Không cần mở model chat để OCR hoạt động. Bản minh họa không chạy OCR; dùng `Start-FinWeave.cmd`. Ảnh đã nén và bản đọc tạm hết hạn sau 24 giờ; dữ liệu tài chính và bằng chứng text/hash đã lưu giữ trong hệ thống. Chi tiết và giới hạn.

## Trợ lý và lập kế hoạch

- Trên máy đã có model được kiểm hash, chạy [scripts/windows/start-local-ai.cmd](../../scripts/windows/start-local-ai.cmd) trước, sau đó mở FinWeave. Giữ cửa sổ model mở trong lúc sử dụng. Không tự tải model khác hoặc chuyển sang dịch vụ AI trả phí.
- Nếu model chưa kết nối, các thao tác ghi nhận tài chính và lập kế hoạch bằng biểu mẫu vẫn hoạt động. Chế độ quyết định của Agent được ghi trong bằng chứng của từng lượt chạy.
- Có thể sửa một bản nháp bằng các câu lệnh rõ ràng: `góp 2.000.000 VND mỗi tháng`, `thu nhập 20.000.000 VND`, `chi tiêu 8.000.000 VND`, `dự phòng 30.000.000 VND`, `hạn đến 2028-12-31`, `ngày góp thành 28`, `tháng 12/2026 không góp`.
- Các lệnh sửa mục tiêu áp dụng khi bản nháp có đúng một mục tiêu. Với nhiều mục tiêu hoặc yêu cầu phức tạp, dùng biểu mẫu. Câu không rõ nghĩa bị từ chối, không âm thầm đoán thay đổi.
- Sửa bản nháp hủy preview cũ. Bạn vẫn phải xem thay đổi và xác nhận riêng; Agent không tự chuyển tiền hoặc tạo giao dịch thực tế.

## Android

Hai bản APK có mục đích khác nhau:

- **APK pilot ký:** dùng xem và thao tác với dữ liệu minh họa trên điện thoại; xem trang APK. Giữ nguyên chứng thư pilot để có thể nâng cấp bản cũ.
- **APK debug tích hợp local:** dành cho kiểm thử với backend trên máy tính, tại `artifacts/android/be19/finweave-be19-local-debug.apk`. Bản này dùng địa chỉ loopback qua ADB reverse, không phải một URL máy chủ công khai. Trên thiết bị thử nghiệm kết nối ADB, cần ánh xạ `tcp:4310` sang `tcp:4310` của máy tính.

Ứng dụng cần Android System WebView có Chromium 120 trở lên cho giao diện hiện tại. Một image Android 11 cũ có WebView 83 sẽ hiện yêu cầu cập nhật. Luồng giao diện native được kiểm trên image Android 15; kiểm Keystore/Room và parser cũng có lượt chạy trên Android 11.

Kết nối thiết bị yêu cầu đồng ý xử lý dữ liệu, mật khẩu và mã xác nhận trong hộp thoại native. Token và khóa ký nằm trong vùng native, không trả vào JavaScript. Nguồn ngân hàng/ví thật chỉ được mở sau khi xác minh hồ sơ ứng dụng và notification; bản thử nghiệm không tự giả có dữ liệu đã thu được.

## Quản trị, Giám sát & Khôi phục Thảm họa (Production Stack)

- **Cổng Quản trị Vận hành**: Truy cập `http://127.0.0.1:4183/`. Hệ thống kết nối trực tiếp với backend Ops (cổng 4311) và Neon PostgreSQL. Sử dụng email `admin@finweave.test` / `AdminPass!2026RealOps`, mã TOTP MFA lấy qua `node tools/get-mfa.mjs`.
- **Kiểm tra Dữ liệu Cơ sở dữ liệu Thực tế**: Chạy `node tools/demo-query-db.mjs` để truy vấn trực tiếp từ cụm Neon Cloud PostgreSQL 16 các bảng `fw_auth.identities`, `fw_finance.workspaces`, `fw_finance.accounts`, và `fw_assistant.messages`.
- **Giám sát Viễn trắc Đám mây (Grafana Cloud)**: Truy cập `https://honestmeadow1524.grafana.net/explore`, chọn nguồn dữ liệu Loki và nhập `{service_name="finweave"}` để xem luồng log đẩy trực tiếp từ server lên region Singapore (`prod-ap-southeast-1`).
- **Sao lưu & Diễn tập Khôi phục Tự động (Disaster Recovery)**: Chạy `node tools/setup-step6-backup.mjs`. Kịch bản thực hiện xuất 90 bảng từ Neon DB, nén GZIP, mã hóa AES-256-GCM, sinh tệp SHA-256 Manifest, chạy Restore Verification Drill và replicate ra ngoài máy chủ lên **Cloudflare D1 (`finweave-d1`)**.
