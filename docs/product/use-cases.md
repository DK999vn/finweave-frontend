# FinWeave — Đặc tả Use Cases Hệ thống (v4.0)

> **Mã tài liệu:** `REQ-UC-001` · **Phiên bản:** `v4.0` · **Ngày cập nhật:** `21/11/2026`
> **Phạm vi & Kiến trúc Hiện hành:**
> - **Bỏ hoàn toàn Android Native Collector / APK / `NotificationListenerService`:** FinWeave là **Responsive Web Application** phục vụ đồng thời trên trình duyệt máy tính và điện thoại.
> - **User Web Portal (`https://finweave.pages.dev/` → Core User Backend `:4310`):** Phục vụ **Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C)** với 5 trụ cột: (1) Tiền hiện có đa nguồn & sổ cái kép, (2) Danh mục Tài sản Cổ phiếu/Vàng & thị giá realtime, (3) Nhập liệu tự động OCR 3-Pass (Hóa đơn FujiMart, Lịch sử TPBank, Ví ZaloPay) + `#Tag`, (4) Plan & Aim kết hợp Excel/Google Sheet 3 Sheet + 8 Biểu đồ ECharts, (5) Trợ lý AI Gemini (Phỏng vấn CoT, Text-to-SQL, Tìm kiếm Web mới nhất trích nguồn, Function Calling & Guardrails/PII).
> - **Admin Ops Portal (`https://finweave-admin.pages.dev/` → Ops Backend `:4311`):** Phục vụ **Quản trị viên Vận hành (`FW_PROFILE=ops`)** qua TOTP MFA với 6 phân hệ giám sát/điều hành Zero-Trust Anti-Snooping.

## Danh mục Tổng hợp 27 Use Cases (7 Phân hệ)

| Phân hệ | Danh sách Use Case |
|---|---|
| **1. Xác thực, Bảo mật & Tài khoản Web** | `UC-01` (Đăng ký & OTP 2 lớp) · `UC-02` (Đăng nhập Email/Mật khẩu/OTP & Passkey WebAuthn) · `UC-03` (Khôi phục mật khẩu) · `UC-04` (Quản lý phiên, Hồ sơ & Chế độ ẩn thông tin tài chính) |
| **2. Quản lý Tiền hiện có & Sổ cái Kép** | `UC-05` (`UC-SET-01`/`BANK-01`/`CASH-01` Thiết lập mốc & Khởi tạo nguồn tiền) · `UC-06` (`UC-MONEY-01` Ghi thu/chi, chuyển khoản 2 chân & mua đầu tư liên kết) · `UC-07` (`UC-CASH-QUICK`/`CASH-02` Ghi nhanh tiền mặt & Kiểm đếm két sắt) · `UC-08` (`UC-TXN-01`/`02` Tra cứu, đổi danh mục & Đảo/thay thế bút toán bất biến) · `UC-09` (`UC-OVERVIEW-01`/`REPORT-01`/`DRILL-01` Tổng quan Home 4 KPI, Báo cáo đa kỳ, Scope & Drill-down) |
| **3. Tài sản Cổ phiếu/Vàng & Thị giá Realtime** | `UC-10` (`UC-STOCK-01` Cổ phiếu VN30/HOSE/HNX & VNDirect fInfo) · `UC-11` (`UC-GOLD-01` Vàng SJC/Nhẫn 9999 & Chỉ ↔ Lượng) · `UC-12` (`UC-HOLD-01` Cập nhật lượng, đồng bộ thị giá & Mua đầu tư liên kết) |
| **4. Nhập liệu Tự động OCR, CSV & Review Queue** | `UC-13` (`UC-OCR-01` OCR 3-Pass Hóa đơn FujiMart, Lịch sử TPBank, Ví ZaloPay & `#Tag`) · `UC-14` (`UC-IMPORT-01` Nhập sao kê CSV) · `UC-15` (`UC-REVIEW-01`/`02` Hàng đợi đối soát dữ liệu & chất lượng giá) |
| **5. Plan, Aim & Bảng tính Excel + Dashboard ECharts** | `UC-16` (`UC-PLAN-01`/`02` Ngân sách tháng, Kế hoạch định kỳ & Plan vs Actual) · `UC-17` (`UC-GOAL-01`/`02`/`SIM-01` Mục tiêu Aim, Phân bổ nguồn tiền, Shortfall & Mô phỏng) · `UC-18` (`UC-PLAN-SHEET` Bảng tính Excel 3 Sheet + 8 Biểu đồ ECharts đồng bộ với AI) |
| **6. Trợ lý Tài chính AI (Gemini Co-Pilot)** | `UC-19` (`UC-AI-01`/`02`/`08` Hỏi đáp Text-to-SQL MoM `%` & Linh vật đa ngữ cảnh) · `UC-20` (`UC-AI-SEARCH` Tìm kiếm thông tin mới nhất trên mạng có trích nguồn) · `UC-21` (`UC-AI-03..07` Phỏng vấn CoT & Tạo trực tiếp Bảng tính Plan & Aim) · `UC-22` (`UC-AI-09`/`10` Function Calling CSDL & Quét OCR ngay trong Chat) · `UC-23` (`UC-AI-11` Bảo mật Guardrails & Ẩn danh PII) |
| **7. Quản trị Vận hành Hệ thống (Admin Ops)** | `UC-24` (`OPS-01` Đăng nhập Quản trị TOTP MFA & Re-auth) · `UC-25` (`OPS-02` Golden Signals HUD & Kiểm toán toàn vẹn SHA-256) · `UC-26` (`OPS-03` Điều hành AI Engine Kill-Switch & Quota Cooldown) · `UC-27` (`OPS-04`/`05` Quản trị Nguồn, Tác vụ nền, Tài khoản Zero-Trust & Audit Log 2 bước) |

---

## Phân hệ 1: Xác thực, Bảo mật & Tài khoản Web

### UC-01 — Đăng ký tài khoản & Xác thực OTP 2 lớp

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-01 |
| **Use Case Name** | Đăng ký tài khoản & Xác thực OTP 2 lớp |
| **Description** | Cho phép người dùng mới tạo tài khoản trên nền tảng Web (`https://finweave.pages.dev/`) bằng Email, tên hiển thị, mật khẩu (tối thiểu 15 ký tự ở chế độ backend) và xác thực mã OTP 6 số gửi qua Email để kích hoạt danh tính và truy cập Workspace tài chính cá nhân. |
| **Primary Actor** | Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C) |
| **Secondary Actor** | Hệ thống Mail / OTP Gateway (External Provider — Resend / Dev OTP) |
| **Pre-conditions** | 1. Người dùng truy cập `https://finweave.pages.dev/` từ trình duyệt máy tính hoặc điện thoại di động.<br>2. Email đăng ký chưa tồn tại trong bảng danh tính `fw_auth` của hệ thống. |
| **Trigger** | Người dùng chọn chức năng "Đăng ký tài khoản" trên màn hình xác thực. |
| **Basic Flow (Luồng chính)** | 1. Hệ thống hiển thị biểu mẫu đăng ký gồm: Tên hiển thị, Email cá nhân, Mật khẩu (tối thiểu 15 ký tự Unicode NFC ở chế độ backend), Xác nhận mật khẩu và ô xác nhận điều kiện sử dụng (`syntheticAcknowledgement`).<br>2. Người dùng nhập đầy đủ thông tin hợp lệ, tích chọn ô xác nhận và gửi yêu cầu (`registerIdentity`).<br>3. Hệ thống kiểm tra định dạng Email, độ dài mật khẩu, băm mật khẩu an toàn và sinh mã thử thách OTP 6 số có thời hạn **1 phút (`60.000 ms`)**, đồng thời gửi qua Mail Gateway.<br>4. Hệ thống điều hướng sang màn hình `/auth/verify` để nhập mã xác thực OTP.<br>5. Người dùng kiểm tra email, nhập mã OTP 6 số và bấm xác nhận (`verifyIdentityChallenge`).<br>6. Hệ thống đối chiếu mã OTP hợp lệ, kích hoạt trạng thái `active` trong `fw_auth`, phát hành phiên/cookie đăng nhập và đưa người dùng vào ứng dụng để thiết lập Workspace ban đầu (như đơn vị `VND` và khai báo nguồn tiền ở UC-05). |
| **Alternative Flows (Luồng thay thế)** | **A1 - Mã OTP hết hạn hoặc không nhận được email (tại bước 5):**<br>• Màn hình `/auth/verify` hiện chưa có nút gửi lại OTP tại chỗ; người dùng bấm liên kết `"Đăng nhập lại để nhận mã mới"` để quay về `/auth/login` và đăng nhập lại nhằm phát hành thử thách OTP mới. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Email đã tồn tại, mật khẩu dưới 15 ký tự hoặc chưa tích ô xác nhận (tại bước 3):**<br>• Hệ thống từ chối tạo tài khoản, trả về thông báo lỗi cụ thể bằng tiếng Việt và giữ lại các trường hợp lệ để người dùng sửa.<br><br>**E2 - Mã OTP sai, hết hạn sau 1 phút hoặc vượt số lần thử (tại bước 6):**<br>• Hệ thống từ chối kích hoạt và yêu cầu nhập lại đúng mã hoặc quay lại `/auth/login` nhận mã mới.<br><br>**E3 - Lỗi gửi email từ Mail Gateway (tại bước 3):**<br>• Hệ thống ghi nhận lỗi dịch vụ và thông báo người dùng thử lại sau, không kích hoạt tài khoản nửa vời. |
| **Post-conditions** | **Thành công:** Tài khoản được kích hoạt (`state = 'active'`) trong `fw_auth`, phiên làm việc hợp lệ được cấp và người dùng vào giao diện Workspace riêng biệt có RLS.<br>**Thất bại:** Không có tài khoản nào được kích hoạt. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-01: Mọi dữ liệu tài chính sau khi kích hoạt phải gắn chặt `workspace_id` của chủ sở hữu.<br>• BR-59: Hoàn tất hoàn toàn trên trình duyệt Web, không yêu cầu cài đặt APK. |
| **Non-Functional Requirements** | • Mật khẩu tối thiểu 15 ký tự ở backend và không bao giờ lưu dạng rõ.<br>• API đăng ký và xác thực OTP áp dụng rate-limit chống dò mã tự động.<br>• Giao diện hiển thị tương thích cả Desktop (`1440px`) và Mobile Browser (`360px–390px`). |

### UC-02 — Đăng nhập hệ thống bằng Email, Mật khẩu, OTP & Passkey WebAuthn

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-02 |
| **Use Case Name** | Đăng nhập hệ thống bằng Email, Mật khẩu, OTP & Passkey WebAuthn |
| **Description** | Cho phép chủ sở hữu tài khoản xác thực danh tính trên User Web (`https://finweave.pages.dev/`) thông qua Email + Mật khẩu + OTP 2 lớp bắt buộc hoặc qua Passkey/Sinh trắc học WebAuthn gắn với Email đã nhập. |
| **Primary Actor** | Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C) |
| **Secondary Actor** | Mail Gateway / Trình quản lý WebAuthn của trình duyệt & thiết bị |
| **Pre-conditions** | 1. Người dùng đã có tài khoản được kích hoạt từ UC-01.<br>2. Trình duyệt hỗ trợ cookie phiên an toàn (và WebAuthn nếu đăng nhập bằng Passkey). |
| **Trigger** | Người dùng mở `https://finweave.pages.dev/` khi chưa có phiên hợp lệ hoặc bị hết phiên. |
| **Basic Flow (Luồng chính)** | 1. Hệ thống hiển thị biểu mẫu đăng nhập gồm Email, Mật khẩu và tùy chọn `"Đăng nhập bằng Passkey"`.<br>2. Người dùng nhập Email và Mật khẩu rồi gửi yêu cầu (`signIn`).<br>3. Hệ thống xác thực thông tin đăng nhập, kiểm tra trạng thái khóa phiên và **luôn yêu cầu thử thách OTP 2 lớp** gửi qua email ở chế độ backend, đồng thời điều hướng sang `/auth/verify`.<br>4. Người dùng nhập mã OTP 6 số còn hiệu lực (1 phút) (`verifyIdentityChallenge`).<br>5. Hệ thống phát hành phiên làm việc có giới hạn thời gian và điều hướng người dùng về trang `Home` (hoặc trang đích nằm trong `redirect allowlist` đã yêu cầu trước đó). |
| **Alternative Flows (Luồng thay thế)** | **A1 - Đăng nhập nhanh bằng Passkey / Sinh trắc học WebAuthn (tại bước 1–2):**<br>• Người dùng nhập sẵn **Email** vào ô Email trên biểu mẫu đăng nhập, sau đó chọn `"Đăng nhập bằng Passkey"` (hiện chưa hỗ trợ Passkey không cần nhập Email).<br>• Hệ thống gọi `/v2/webauthn/authenticate/options` kèm Email, trình duyệt yêu cầu xác thực vân tay/FaceID/PIN thiết bị, sau đó gửi chữ ký mật mã về `/v2/webauthn/authenticate/verify` để mở phiên ngay mà không cần gõ mật khẩu hay OTP. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Sai Email, Mật khẩu hoặc bị khóa tạm thời (tại bước 3):**<br>• Hệ thống từ chối truy cập với thông báo trung lập, tăng bộ đếm giới hạn tốc độ và không phát hành phiên.<br><br>**E2 - Chưa nhập Email, hủy xác thực Passkey hoặc không khớp khóa công khai (tại A1):**<br>• Hệ thống giữ nguyên màn hình đăng nhập, báo nhắc nhập Email / lỗi WebAuthn và cho phép đăng nhập lại bằng Email/Mật khẩu.<br><br>**E3 - Mất kết nối tới Core Backend (tại bước 3):**<br>• Hệ thống thông báo lỗi kết nối mạng và cho phép thử lại khi Tunnel/Backend sẵn sàng. |
| **Post-conditions** | **Thành công:** Phiên làm việc gắn đúng `actor.identity.id` và `workspace_id` được thiết lập; bộ lọc `redirect allowlist` (gồm các route hợp lệ như `/home`, `/transactions`, `/plan/sheet`, `/data`, `/ai`... và loại bỏ `/transactions/refunds`) đảm bảo không chuyển hướng ra domain ngoài.<br>**Thất bại:** Quyền truy cập mọi API tài chính tiếp tục bị từ chối (`UNAUTHENTICATED`). |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-01: Phiên đăng nhập xác định ranh giới dữ liệu theo đúng `workspace_id` sở hữu.<br>• BR-59: Không phụ thuộc ứng dụng di động native; sinh trắc học thực thi chuẩn mở WebAuthn trên trình duyệt điện thoại và máy tính. |
| **Non-Functional Requirements** | • Giao tiếp qua HTTPS / Cloudflare Zero-Trust Tunnel.<br>• Redirect sau đăng nhập kiểm tra qua allowlist nội bộ chống Open Redirect. |

### UC-03 — Khôi phục & Đặt lại mật khẩu

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-03 |
| **Use Case Name** | Khôi phục & Đặt lại mật khẩu |
| **Description** | Cho phép người dùng thiết lập lại mật khẩu mới khi quên mật khẩu thông qua **liên kết chứa `resetToken`** (hiệu lực 15 phút) gửi tới Email đã đăng ký, mở trang `/auth/reset?token=...`. |
| **Primary Actor** | Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C) |
| **Secondary Actor** | Hệ thống Mail / OTP Gateway |
| **Pre-conditions** | 1. Người dùng đã đăng ký tài khoản hợp lệ với Email truy cập được.<br>2. Người dùng đang ở màn hình đăng nhập (`/auth/login`) và chưa đăng nhập được. |
| **Trigger** | Người dùng chọn liên kết `"Quên mật khẩu"` chuyển sang `/auth/forgot`. |
| **Basic Flow (Luồng chính)** | 1. Hệ thống hiển thị biểu mẫu nhập Email tài khoản cần khôi phục tại `/auth/forgot`.<br>2. Người dùng nhập Email và bấm gửi yêu cầu (`requestPasswordReset`).<br>3. Hệ thống phát hành **`resetToken` có hiệu lực 15 phút** (lưu trong `fw_auth.resets`) và gửi liên kết khôi phục `/auth/reset?token=...` tới Email đăng ký.<br>4. Người dùng mở liên kết khôi phục (hoặc truy cập `/auth/reset?token=...`), nhập mật khẩu mới đạt chuẩn và gửi xác nhận (`resetIdentityPassword`).<br>5. Hệ thống xác thực `resetToken`, cập nhật mật khẩu băm mới, thu hồi các phiên đăng nhập cũ còn tồn đọng để đảm bảo an toàn và thông báo hoàn tất (trong chế độ `production` tài khoản giữ trạng thái `active`; trong chế độ kiểm thử `synthetic-local`, tài khoản chuyển `blocked` cho tới khi neo deny checkpoint). |
| **Alternative Flows (Luồng thay thế)** | **A1 - Hủy quy trình khôi phục (tại bước 2 hoặc 4):**<br>• Người dùng chọn quay lại màn hình đăng nhập; không có thay đổi mật khẩu hoặc phiên nào xảy ra. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - `resetToken` sai, hết hạn sau 15 phút hoặc mật khẩu mới không hợp lệ (tại bước 5):**<br>• Hệ thống từ chối cập nhật, giữ nguyên mật khẩu hiện tại và báo lỗi rõ ràng.<br><br>**E2 - Quá số lần gửi yêu cầu khôi phục (tại bước 3):**<br>• Hệ thống kích hoạt giới hạn tốc độ (`rate limit`) để chống spam Mail Gateway. |
| **Post-conditions** | **Thành công:** Mật khẩu mới có hiệu lực ngay; toàn bộ phiên cũ bị thu hồi bắt buộc đăng nhập lại.<br>**Thất bại:** Mật khẩu và các phiên hiện hành giữ nguyên trạng thái trước đó. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-01: Việc đặt lại mật khẩu không làm mất hoặc thay đổi dữ liệu sổ cái tài chính trong Workspace. |
| **Non-Functional Requirements** | • Phản hồi yêu cầu khôi phục không làm lộ thông tin tài khoản tồn tại hay chưa cho tác nhân dò quét. |

### UC-04 — Quản lý phiên đăng nhập, Thiết lập hồ sơ, Passkey & Chế độ ẩn thông tin tài chính

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-04 |
| **Use Case Name** | Quản lý phiên đăng nhập, Thiết lập hồ sơ, Passkey & Chế độ ẩn thông tin tài chính |
| **Description** | Cho phép người dùng chỉnh sửa tên hiển thị/email trên trình duyệt cục bộ, liên kết Passkey WebAuthn trong luồng xác thực, chuyển giao diện Sáng/Tối, bật/tắt chế độ ẩn số liệu tài chính (`masked`) khi ở nơi công cộng và đăng xuất an toàn. |
| **Primary Actor** | Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C) |
| **Secondary Actor** | Trình quản lý WebAuthn của trình duyệt & thiết bị |
| **Pre-conditions** | 1. Người dùng đã đăng nhập hợp lệ vào User Web Portal (`https://finweave.pages.dev/`). |
| **Trigger** | Người dùng bấm vào nút hồ sơ / `"Thiết lập tài khoản"`, nút chuyển Sáng/Tối hoặc nút `"Ẩn thông tin tài chính"` trên thanh tiêu đề (hoặc thao tác liên kết Passkey tại màn hình `/auth/*`). |
| **Basic Flow (Luồng chính)** | 1. Người dùng mở hộp thoại Thiết lập Tài khoản trong `App.tsx` hoặc kích hoạt biểu tượng Ẩn số liệu / Sáng-Tối trên thanh công cụ.<br>2. Đối với cập nhật hồ sơ hiển thị: người dùng chỉnh sửa tên hiển thị / email và lưu lại (hiện ghi đè cục bộ trong `localStorage` qua `saveUserProfileOverride` trên trình duyệt, chưa đồng bộ lên bảng `fw_auth.identities` của server và ẩn trong môi trường trình duyệt tự động).<br>3. Đối với bảo mật Passkey: người dùng thực hiện nút `"Liên kết Passkey thiết bị này"` ngay trên giao diện `AuthScreen` (`/auth/*`) qua `/v2/webauthn/register/options` → `verify`. *(Ghi chú phạm vi hiện hành: UI quản lý/thu hồi từng phiên trình duyệt Web từ User Portal chưa triển khai; module `Devices.tsx` cũ chỉ bật trong môi trường test tự động).*<br>4. Đối với chế độ riêng tư: người dùng bật công tắc `masked`; hệ thống lập tức che toàn bộ số tiền, khối lượng tài sản, tooltip biểu đồ, tên đối tác nhạy cảm và nội dung chat tự do trên mọi màn hình.<br>5. Khi hoàn tất công việc, người dùng bấm `"Đăng xuất"`; hệ thống gọi `signOut`, xóa cache Query Client nhạy cảm trên trình duyệt và chuyển về trang đăng nhập. |
| **Alternative Flows (Luồng thay thế)** | **A1 - Tắt chế độ ẩn thông tin tài chính (tại bước 4):**<br>• Người dùng bấm lại nút công tắc; hệ thống khôi phục hiển thị toàn bộ con số tài chính từ state đang hoạt động mà không phát sinh ghi sổ.<br><br>**A2 - Chuyển đổi giao diện Sáng / Tối (tại bước 1):**<br>• Người dùng bật chế độ Dark/Light; hệ thống lưu tùy chọn vào bộ nhớ trình duyệt và đồng bộ lại bảng màu cho toàn bộ biểu đồ ECharts. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Phiên đăng nhập hết hạn khi đang thao tác (tại bước 2–5):**<br>• Hệ thống bắt lỗi `UNAUTHENTICATED`, xóa dữ liệu bộ nhớ tạm trên trình duyệt và yêu cầu đăng nhập lại. |
| **Post-conditions** | **Thành công:** Thiết lập hiển thị/`masked`/Passkey được áp dụng; sau khi đăng xuất, mọi dữ liệu tài chính nhạy cảm trong bộ nhớ tạm trình duyệt được làm sạch.<br>**Thất bại:** Thiết lập giữ nguyên như trước khi thao tác. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-23: Chế độ `masked` phải che cả số liệu lẫn văn bản truy cập trợ năng (`aria-label`) và nội dung tự do của AI.<br>• BR-59: Không yêu cầu người dùng cuối liên kết Android Collector. |
| **Non-Functional Requirements** | • Xóa sạch bộ nhớ Query Client khi đăng xuất để tránh lộ số dư cho người dùng chung máy tính. |

---

## Phân hệ 2: Quản lý Tiền hiện có & Sổ cái Kép

### UC-05 — Thiết lập mốc theo dõi & Khởi tạo nguồn tiền (Tiền mặt, Đa Ngân hàng, Đa Ví)

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-05 (UC-SET-01 / UC-BANK-01 / UC-CASH-01) |
| **Use Case Name** | Thiết lập mốc theo dõi & Khởi tạo nguồn tiền (Tiền mặt, Đa Ngân hàng, Đa Ví) |
| **Description** | Cho phép người dùng xác lập ngày bắt đầu theo dõi (`trackingStart`), đơn vị tiền tệ (`VND`), múi giờ (`+07:00`) và khai báo toàn bộ các nơi giữ tiền đang có tại một điểm chung: Tiền mặt, Tài khoản ngân hàng 1, Ngân hàng 2..., Ví điện tử 1, 2... cùng số dư đầu kỳ (`opening`). |
| **Primary Actor** | Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C) |
| **Secondary Actor** | Không có |
| **Pre-conditions** | 1. Người dùng đã đăng nhập và sở hữu Workspace hợp lệ (UC-02). |
| **Trigger** | Người dùng thiết lập Workspace lần đầu hoặc bấm "Thêm tài khoản tiền" / cập nhật mốc theo dõi trên trang `Home` hoặc phần `Thiết lập`. |
| **Basic Flow (Luồng chính)** | 1. Người dùng kiểm tra hoặc chọn ngày bắt đầu theo dõi (`trackingStart`), xác nhận đơn vị chuẩn `VND` và múi giờ `Asia/Ho_Chi_Minh`.<br>2. Người dùng chọn "Thêm tài khoản", chọn loại nguồn tiền (`Tiền mặt`, `Ngân hàng` hoặc `Ví điện tử`), nhập tên gọi gợi nhớ (VD: `TPBank Chính`, `VCB Tiết kiệm`, `Ví ZaloPay`, `Tiền mặt trong ví`).<br>3. Người dùng nhập số dư mở đầu kỳ (`openingAmount >= 0`, mặc định `0` để không làm khuyết tổng tiền toàn Workspace).<br>4. Hệ thống kiểm tra hợp lệ và hiển thị màn hình xem trước (Preview), ghi chú rõ vốn đầu kỳ **không phải thu nhập (`income`)** và gắn nhãn chung `Opening tự ghi nhận`.<br>5. Người dùng xác nhận; hệ thống ghi nguyên tử tài khoản mới và bút toán `opening` vào sổ cái kép `fw_finance` kèm dấu niêm phong SHA-256. |
| **Alternative Flows (Luồng thay thế)** | **A1 - Thêm đồng thời nhiều tài khoản ngân hàng và ví điện tử (tại bước 2–5):**<br>• Người dùng lặp lại quy trình cho từng tài khoản (Ngân hàng 1, Ngân hàng 2, Ví 1...); mỗi tài khoản được cấp ID độc lập để phục vụ hạch toán riêng và lọc theo `Scope`. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Tên tài khoản trống, ngày mở đầu vượt quá thời gian hiện tại hoặc số dư âm (tại bước 4):**<br>• Hệ thống chặn lưu, báo lỗi chi tiết theo từng trường và giữ nguyên dữ liệu đã nhập.<br><br>**E2 - Bấm xác nhận nhiều lần hoặc mất phản hồi mạng khi lưu (tại bước 5):**<br>• Hệ thống dùng `idempotencyKey` để bảo đảm chỉ tạo đúng 1 tài khoản và ghi bút toán `opening` tối đa 1 lần, không nhân đôi số dư. |
| **Post-conditions** | **Thành công:** Tài khoản mới xuất hiện trong danh sách nguồn tiền trên `Home`; tổng tiền hiện có cập nhật chính xác theo công thức $\text{Opening} + \text{Movements}$ mà không làm phình thu nhập.<br>**Thất bại:** Không tạo tài khoản hoặc bút toán `opening` nào. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-01, BR-02: Tiền tệ `VND`, `opening >= 0`.<br>• BR-04, BR-45: Bút toán `opening` chỉ ghi 1 lần và tuyệt đối không tính vào `income`. |
| **Non-Functional Requirements** | • Giao dịch ghi CSDL qua `unitOfWork` ACID và khóa `004_ledger_seals`. |

### UC-06 — Ghi nhận giao dịch Thu nhập, Chi tiêu, Chuyển khoản 2 chân & Mua đầu tư liên kết

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-06 (UC-MONEY-01) |
| **Use Case Name** | Ghi nhận giao dịch Thu nhập, Chi tiêu, Chuyển khoản 2 chân & Mua đầu tư liên kết |
| **Description** | Cho phép người dùng ghi chép chuẩn xác mọi biến động tiền tệ vào sổ cái kép theo đúng bản chất kế toán: Thu nhập (`income`), Chi tiêu (`expense`), Chuyển khoản nội bộ giữa các tài khoản/ví (`transfer`) và Mua đầu tư liên kết tài sản (`investment`). Không phát sinh thao tác nhập "Phí riêng" hay "Hoàn tiền" trên giao diện. |
| **Primary Actor** | Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C) |
| **Secondary Actor** | Không có |
| **Pre-conditions** | 1. Có ít nhất 1 tài khoản tiền ở trạng thái hoạt động (`active`, chưa `archived`) trong Workspace (hoặc 2 tài khoản khác nhau đối với chuyển khoản nội bộ; hoặc ít nhất 1 `Holding` khi ghi mua đầu tư). |
| **Trigger** | Người dùng bấm nút "Ghi giao dịch" tại trang `Giao dịch` hoặc `Home`. |
| **Basic Flow (Luồng chính)** | 1. Người dùng chọn loại giao dịch (`Chi tiêu`, `Thu nhập`, `Chuyển nội bộ`, hoặc `Mua đầu tư liên kết`).<br>2. Người dùng nhập số tiền (`> 0` VND), ngày phát sinh (`occurredAt`), tài khoản nguồn, danh mục đầy đủ theo `CATEGORY_OPTIONS` và mô tả (có thể gắn `#Tag` nhanh). Giao diện cá nhân tự động ghi sổ trực tiếp (`posted`), không hiện các trường kế toán nội bộ dư thừa như `Ghi sổ nháp/chờ` hay `Reference nguồn`.<br>3. Với loại **Chuyển nội bộ**: chọn thêm tài khoản nhận khác tài khoản nguồn và trạng thái bằng chứng (`Đủ hai chân` / `Chỉ có chân đi → Review`); với loại **Mua đầu tư liên kết**: chọn tài sản Cổ phiếu/Vàng nhận và số lượng mua.<br>4. Hệ thống kiểm tra hợp lệ và hiển thị bản xem trước (Preview) tác động trước/sau lên `Tiền hiện có`, `Tổng tài sản`, `Thu nhập` và `Chi tiêu`: chuyển khoản tạo 2 chân cân bằng không làm đổi tổng tiền toàn workspace; mua đầu tư giảm tiền, tăng số lượng tài sản và **cộng dồn vào Giá vốn** mà không tính vào Chi tiêu.<br>5. Người dùng xác nhận; hệ thống ghi nhóm bút toán cân bằng `Debit = Credit` và niêm phong `SHA-256`, đồng thời làm mới snapshot báo cáo. |
| **Alternative Flows (Luồng thay thế)** | **A1 - Chuyển khoản nội bộ mới có 1 phía bằng chứng (`oneLeg = true`) (tại bước 3–4):**<br>• Hệ thống hạch toán chân đi qua tài khoản trung gian `clearing` và tạo `ReviewCase` để người dùng đối chiếu nốt phía nhận sau, không tự tăng số dư tài khoản đích.<br><br>**A2 - Nhập liệu giao dịch chờ xử lý từ luồng OCR/CSV/Review (tại hệ thống):**<br>• Chỉ các giao dịch nhập hàng loạt từ nguồn chưa đủ trường hoặc nghi ngờ (`pending`) mới tách riêng chờ đối soát trong `UC-15`, không làm rối thao tác nhập tay của người dùng cá nhân. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Số tiền $\le 0$, thiếu tài khoản, hoặc chọn trùng tài khoản nguồn và đích khi chuyển khoản (tại bước 4):**<br>• Hệ thống từ chối ghi sổ và hiển thị lỗi tại trường sai.<br><br>**E2 - Ghi nhận mua đầu tư nhưng chưa chọn tài sản nắm giữ hoặc số lượng $\le 0$ (tại bước 4):**<br>• Hệ thống chặn lưu và yêu cầu bổ sung tài sản hợp lệ.<br><br>**E3 - Xung đột phiên bản (`expectedVersion`) hoặc mất mạng khi xác nhận (tại bước 5):**<br>• Giữ `idempotencyKey` cho phép kiểm tra/thử lại an toàn mà không ghi 2 lần; báo tải lại nếu version tài khoản vừa bị phiên khác cập nhật. |
| **Post-conditions** | **Thành công:** Bút toán kép cân bằng được ghi nhận vào `fw_finance.event_heads` và `committed_entry_groups`; số dư tài khoản và báo cáo kỳ cập nhật chính xác.<br>**Thất bại:** Không có bút toán nào được ghi sổ. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-05, BR-06: Chuyển khoản nội bộ 2 chân giữ nguyên tổng tiền, không tính thu/chi.<br>• BR-17: Mua đầu tư liên kết chuyển hóa tiền sang tài sản, không tính vào Chi tiêu.<br>• BR-09: Đảm bảo idempotency theo operation key. |
| **Non-Functional Requirements** | • Bảo toàn số nguyên VND bằng `exact.ts`, loại trừ 100% sai số dấu phẩy động. |

### UC-07 — Ghi nhanh thu/chi tiền mặt & Kiểm đếm két sắt theo mệnh giá tờ tiền

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-07 (UC-CASH-QUICK / UC-CASH-02) |
| **Use Case Name** | Ghi nhanh thu/chi tiền mặt & Kiểm đếm két sắt theo mệnh giá tờ tiền |
| **Description** | Cung cấp hộp thoại thao tác tốc độ cao (`QuickCashModal`) giúp ghi chi tiêu/thu tiền mặt hàng ngày trong 5 giây bằng nút mệnh giá sẵn (`20k`–`1tr`) và kiểm kê số tờ tiền mặt thực tế từ `500.000₫` xuống `10.000₫` để đối soát với số dư sổ sách. |
| **Primary Actor** | Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C) |
| **Secondary Actor** | Không có |
| **Pre-conditions** | 1. Workspace có ít nhất 1 tài khoản loại Tiền mặt (`cash`) đang hoạt động. |
| **Trigger** | Người dùng bấm nút `"Tiền mặt nhanh"` (`QuickCashModal`) từ `Home`/`Giao dịch`, hoặc nút `"Kiểm đếm cash"` trên `/home/assets`. |
| **Basic Flow (Luồng chính)** | 1. **Nhánh Ghi nhanh (`Ghi thu / chi nhanh`):** Người dùng mở hộp thoại `QuickCashModal`, chọn Thu/Chi, bấm chọn trực tiếp 1 trong 6 mức tiền gợi ý (`20k`, `50k`, `100k`, `200k`, `500k`, `1tr`) hoặc gõ số tiền, chọn danh mục / gắn `#Tag` tùy chọn và bấm Lưu; hệ thống ghi ngay bút toán `posted` cập nhật ví tiền mặt.<br>2. **Nhánh Kiểm đếm két sắt (`Kiểm đếm tiền trong ví`):** Người dùng mở tab kiểm đếm, nhập số lượng tờ tiền thực tế theo từng mệnh giá (`500k`, `200k`, `100k`, `50k`, `20k`, `10k`) hoặc gõ thẳng tổng tiền thực tế.<br>3. Hệ thống tự động nhân tổng tiền đếm được (`countedAmount`), khóa so sánh với số dư sổ sách (`bookAmount`) cùng mốc thời gian `asOf` và hiển thị chênh lệch $\text{Variance} = \text{Counted} - \text{Book}$.<br>4. Người dùng xác nhận lưu bản quan sát kiểm kê (`recordCashCount`).<br>5. Nếu khớp (`variance = 0`): hệ thống xác nhận kiểm đếm khớp 100%. Nếu có chênh lệch (`variance ≠ 0`): hệ thống tạo `ReviewCase` minh bạch để người dùng chọn bổ sung khoản chi quên (có căn cứ) hoặc ghi bút toán `adjustment_unknown` kèm lý do. |
| **Alternative Flows (Luồng thay thế)** | **A1 - Xử lý chênh lệch bằng giao dịch chi quên (tại bước 5):**<br>• Người dùng nhớ ra khoản chi tiền mặt chưa ghi (VD mua đồ ăn vặt `50.000 ₫`) → chọn bổ sung giao dịch chi thay vì dùng `adjustment_unknown`; báo cáo chi tiêu sinh hoạt phản ánh đúng khoản chi thật.<br><br>**A2 - Xử lý chênh lệch chưa rõ nguyên nhân (`adjustment_unknown`) (tại bước 5):**<br>• Người dùng nhập lý do chênh lệch, xem trước tác động (tiền mặt đổi về số đếm được, tổng chi tiêu sinh hoạt không bị bịa thêm) và bấm xác nhận. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Nhập số lượng tờ tiền âm hoặc hủy hộp thoại (tại bước 1–2):**<br>• Từ chối số lượng âm; nếu hủy trước khi xác nhận thì không lưu quan sát và không thay đổi số dư. |
| **Post-conditions** | **Thành công:** Giao dịch tiền mặt nhanh hoặc bản quan sát kiểm đếm + điều chỉnh minh bạch được lưu vết kiểm toán đầy đủ.<br>**Thất bại:** Số dư ví tiền mặt giữ nguyên. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-14: Kiểm đếm chỉ là quan sát (`BalanceObservation`), tuyệt đối không tự động biến chênh lệch thành "chi tiêu sinh hoạt".<br>• BR-02: Chỉ chấp nhận số lượng nguyên $\ge 0$. |
| **Non-Functional Requirements** | • Giao diện nút bấm mệnh giá dễ chạm bằng một tay trên trình duyệt điện thoại di động. |

### UC-08 — Tra cứu, lọc giao dịch, đổi danh mục & Điều chỉnh bút toán bất biến

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-08 (UC-TXN-01 / UC-TXN-02) |
| **Use Case Name** | Tra cứu, lọc giao dịch, đổi danh mục & Điều chỉnh bút toán bất biến |
| **Description** | Cho phép người dùng tìm kiếm, lọc đa điều kiện trong sổ giao dịch, xem đầy đủ bằng chứng/lịch sử, cập nhật danh mục/#Tag (giữ nguyên qua các lần nhập liệu sau) và sửa số tiền/ngày của giao dịch đã ghi sổ bằng cơ chế **đảo ngược + thay thế bất biến**. |
| **Primary Actor** | Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C) |
| **Secondary Actor** | Không có |
| **Pre-conditions** | 1. Người dùng đang truy cập phân hệ `Giao dịch` (`/transactions`) hoặc mở chi tiết từ drill-down. |
| **Trigger** | Người dùng nhập từ khóa tìm kiếm, chọn bộ lọc, hoặc mở chi tiết 1 giao dịch để chỉnh sửa. |
| **Basic Flow (Luồng chính)** | 1. Người dùng chọn điều kiện lọc theo kỳ, tài khoản, loại sự kiện, danh mục, trạng thái ghi sổ (`posted`/`pending`/`draft`), đối soát hoặc tìm theo từ khóa mô tả/`#Tag`.<br>2. Hệ thống hiển thị danh sách khớp bộ lọc (tách riêng giao dịch `pending`/`draft` khỏi tổng `posted`).<br>3. Người dùng mở chi tiết một giao dịch để xem toàn bộ thông tin: số tiền, ngày nghiệp vụ, tài khoản, bằng chứng OCR/CSV, lịch sử các phiên bản sửa và dấu trạng thái.<br>4. Nếu chỉ **đổi danh mục (`Category`)**: người dùng chọn danh mục mới từ `CATEGORY_OPTIONS` và lưu; hệ thống ghi nhận `manual_override` mà không thay đổi tổng số dư.<br>5. Nếu **sửa số tiền/mô tả của bút toán thu/chi đã `posted`** (`"Sửa có lịch sử"`): người dùng nhập **Số tiền mới**, **Mô tả** và **lý do bắt buộc**; hệ thống hiển thị Preview cặp **bút toán đảo ngược (`reversal` triệt tiêu gốc)** + **bút toán thay thế (`replacement`)**; khi người dùng xác nhận (`correctPostedEvent`), hệ thống ghi nguyên tử cả cặp và niêm phong SHA-256 mới (chuyển khoản/mua đầu tư chỉnh qua Review/Điều chỉnh lượng). |
| **Alternative Flows (Luồng thay thế)** | **A1 - Chỉnh sửa giao dịch còn ở trạng thái `draft` hoặc `pending` (tại bước 4–5):**<br>• Vì chưa ghi sổ chính thức, hệ thống cho phép cập nhật trực tiếp thông tin bản nháp/chờ có kiểm tra `version` trước khi quyết định ghi sổ (`postDraft`).<br><br>**A2 - Quay lại từ chi tiết (tại bước 3):**<br>• Đóng hộp thoại chi tiết hoặc bấm Back; giữ nguyên mọi bộ lọc tìm kiếm và vị trí trang trước đó. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Sửa giao dịch `posted` nhưng để trống lý do, nhập số tiền $\le 0$ hoặc chọn giao dịch đã bị đảo trước đó (tại bước 5):**<br>• Hệ thống chặn thực thi, báo rõ không được đảo ngược hai lần trên cùng một gốc đã đảo.<br><br>**E2 - Xung đột phiên bản (`VERSION_CONFLICT`) (tại bước 5):**<br>• Giao dịch vừa được chỉnh ở phiên khác → hệ thống yêu cầu tải lại chi tiết và xem Preview mới trước khi xác nhận. |
| **Post-conditions** | **Thành công:** Dữ liệu mới hiển thị nhất quán; bản gốc vẫn lưu vĩnh viễn kèm liên kết tới bút toán đảo và thay thế; `manual_override` danh mục được bảo vệ không bị ghi đè khi import lại.<br>**Thất bại:** Lịch sử và số dư sổ cái giữ nguyên. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-12: Đổi danh mục không đổi tổng tiền, và `manual_override` thắng đề xuất tự động sau này.<br>• BR-13, BR-46: Tuyệt đối không xóa/sửa đè thô bút toán đã niêm phong (`SHA-256`). |
| **Non-Functional Requirements** | • Thao tác lọc và tải chi tiết trên danh sách thông thường phản hồi tức thì, đồng bộ query URL. |

### UC-09 — Xem Tổng quan tiền hiện có, Báo cáo đa kỳ, Lọc Scope & Drill-down căn cứ

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-09 (UC-OVERVIEW-01 / UC-REPORT-01 / UC-DRILL-01) |
| **Use Case Name** | Xem Tổng quan tiền hiện có, Báo cáo đa kỳ, Lọc Scope & Drill-down căn cứ |
| **Description** | Cho phép người dùng nhìn thấy tức thì tổng số tiền hiện có qua tất cả tài khoản/ví/tiền mặt tại một nơi trên `Home`, đọc báo cáo thu–chi–dòng tiền theo Tháng/Quý/Năm/Khoảng tùy chọn, bật/tắt tài khoản trong phạm vi (`Scope`), lưu trữ (`Archive`) tài khoản cũ và drill-down xuống giao dịch gốc mà vẫn giữ nguyên ngữ cảnh. |
| **Primary Actor** | Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C) |
| **Secondary Actor** | Không có |
| **Pre-conditions** | 1. Người dùng đã đăng nhập và có dữ liệu thiết lập mốc theo dõi (UC-05). |
| **Trigger** | Người dùng mở tab `Home`, đổi kỳ báo cáo, mở bộ chọn `Scope`, hoặc bấm vào một nhóm chi/thẻ tài khoản trên biểu đồ. |
| **Basic Flow (Luồng chính)** | 1. Hệ thống tải `ReportSnapshot` thống nhất theo kỳ (nhãn Quý/Năm đồng bộ động theo `clock`), phạm vi `Scope` hiện tại và đồng bộ dữ liệu thị giá từ `/v2/market/live` (tự động **5 phút/lần** hoặc làm mới thủ công).<br>2. Hiển thị hai thẻ chính (**Tiền hiện có** và **Tổng tài sản**) cùng 4 ô KPI tổng hợp trên `Home`: **Thu nhập** (Tổng thu trong kỳ), **Chi tiêu** (Tổng chi tiêu trong kỳ), **Hiệu suất đầu tư** (Lãi/Lỗ và `%` biến động danh mục Cổ phiếu & Vàng so với giá vốn lấy từ thị giá `/v2/market/live`), và **Dòng tiền ròng** ($\text{Tổng thu nhập} - \text{Tổng chi tiêu}$ trong kỳ).<br>3. Hiển thị các khối biểu đồ Dòng tiền, Thu nhập / Chi tiêu, Cơ cấu tài sản, Số dư từng tài khoản và Top Insights giải thích biến động.<br>4. Người dùng thay đổi kỳ báo cáo (Tháng / Quý / Năm / Khoảng ngày tùy chọn `[start, end)` `+07:00`) hoặc bật/tắt danh sách tài khoản trong `Scope`; toàn bộ thẻ, 4 ô KPI, bảng và biểu đồ tính lại đồng bộ theo đúng snapshot mới.<br>5. Người dùng bấm vào ô KPI/danh mục chi tiêu để drill-down sang `Giao dịch` (hoặc bấm **Hiệu suất đầu tư** sang `Tài khoản & Tài sản`), khi bấm Back thì quay về đúng ngữ cảnh cũ. |
| **Alternative Flows (Luồng thay thế)** | **A1 - Lưu trữ (`Archive`) một tài khoản không còn dùng (tại bước 4):**<br>• Người dùng chọn lưu trữ tài khoản; hệ thống **chặn archive nếu tài khoản còn giao dịch `pending` dang dở**, khi hợp lệ sẽ bỏ tài khoản khỏi `Scope` mặc định và chặn ghi mới, nhưng giữ toàn bộ lịch sử để xem lại khi chọn lại tài khoản trong `Scope`.<br><br>**A2 - Xuất hiện thành phần thiếu báo giá tài sản (tại bước 2–3):**<br>• Hệ thống hiển thị tổng thành phần đã biết (`knownSubtotal`) kèm danh sách phần `unknown` rõ ràng, không bao giờ tự cộng phần thiếu thành `0`. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Chọn khoảng ngày tùy chọn không hợp lệ (`ngày cuối < ngày đầu`) hoặc trước ngày bắt đầu theo dõi (tại bước 4):**<br>• Hệ thống chặn truy vấn, hiển thị lỗi ngày hoặc gắn nhãn `unknown`/`partial coverage` cho phần chưa theo dõi.<br><br>**E2 - Mất kết nối khi tải snapshot mới (tại bước 1 hoặc 4):**<br>• Giữ dữ liệu lần tải gần nhất kèm thông báo trạng thái và nút "Tải lại dữ liệu", không giả lập kết quả mới. |
| **Post-conditions** | **Thành công:** Người dùng nắm rõ tiền hiện có ở từng nơi, hiểu nguyên nhân biến động qua drill-down và kiểm soát phạm vi báo cáo chính xác.<br>**Thất bại:** Giữ nguyên ngữ cảnh xem gần nhất hợp lệ. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-19, BR-20: Mọi card, bảng và chart trong cùng khung nhìn đọc cùng 1 snapshot version; thay đổi `Scope` hoặc `Archive` không làm biến đổi bút toán lịch sử.<br>• BR-26: Kỳ báo cáo theo nửa khoảng `[start, end) +07:00`; báo cáo quý/năm chưa trọn vẹn phải gắn nhãn `partial`. |
| **Non-Functional Requirements** | • Snapshot nhất quán giữa mọi thành phần UI, hỗ trợ bảng dữ liệu thay thế cho biểu đồ (Accessibility). |

---

## Phân hệ 3: Quản lý Danh mục Tài sản & Định giá Thị trường Realtime

### UC-10 — Khai báo danh mục Cổ phiếu & Định giá thị trường Realtime (VNDirect fInfo)

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-10 (UC-STOCK-01) |
| **Use Case Name** | Khai báo danh mục Cổ phiếu & Định giá thị trường Realtime (VNDirect fInfo) |
| **Description** | Cho phép người dùng khai báo cổ phiếu đang nắm giữ trên các sàn Việt Nam (VN30, HOSE, HNX, UPCOM) và tự động định giá thị trường theo giá sống từ nguồn VNDirect fInfo (`/v2/market/live`, `/v2/market/stock`). |
| **Primary Actor** | Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C) |
| **Secondary Actor** | Nguồn giá thị trường VNDirect fInfo (External Provider — Actor N) |
| **Pre-conditions** | 1. Workspace đang hoạt động (UC-02). |
| **Trigger** | Người dùng mở tab `Tài khoản & Tài sản` dưới `Home` và chọn `"Thêm tài sản"` (tab `Cổ phiếu`) hoặc bấm `"Làm mới bảng giá"`. |
| **Basic Flow (Luồng chính)** | 1. Người dùng tìm/chọn đúng mã cổ phiếu (`ticker`, VD `FPT`, `VCB`, `HPG`, `SSI`... trong 42 mã mặc định hoặc danh mục mở rộng tối đa 60 mã/lượt) và sàn (`HOSE`/`HNX`/`UPCOM`), nhập số lượng (`quantity >= 0`), ngày khai báo và **Tổng giá vốn (VND, tùy chọn)**.<br>2. Người dùng xem lại thông tin mã, số lượng, ngày khai báo (`previewHolding`) và xác nhận lưu `Holding` (`confirmHolding`).<br>3. Hệ thống tự động đồng bộ giá khớp gần nhất từ **VNDIRECT fInfo** (`/v2/market/live`, cache server 30s, client auto-sync mỗi **5 phút**) hoặc khi bấm `"Đồng bộ vào tài sản"`, tính giá trị thị trường và Lãi/Lỗ so với Tổng giá vốn (cùng ô **Hiệu suất đầu tư** trên `Home`). |
| **Alternative Flows (Luồng thay thế)** | **A1 - Không nhập giá vốn ban đầu (tại bước 1):**<br>• Người dùng bỏ trống giá vốn (`costBasis = null`); hệ thống vẫn định giá tổng giá trị thị trường hiện tại bình thường và đánh dấu phần lãi/lỗ chưa thực hiện là `unknown` (không tự giả giá vốn `0`).<br><br>**A2 - Truy cập ngoài giờ giao dịch chứng khoán (tại bước 3):**<br>• Hệ thống sử dụng giá đóng cửa phiên gần nhất do VNDirect fInfo cung cấp kèm nhãn thời điểm phiên rõ ràng. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Mã cổ phiếu không hợp lệ, thiếu sàn hoặc số lượng âm (tại bước 2):**<br>• Hệ thống từ chối lưu và thông báo lỗi hợp lệ trường dữ liệu.<br><br>**E2 - Mất kết nối tới nguồn VNDirect fInfo hoặc quá hạn `> 24h` (tại bước 3):**<br>• Hệ thống giữ nguyên giá trị gần nhất kèm cảnh báo `stale` / `unavailable`, tuyệt đối không đặt giá cổ phiếu về `0`. |
| **Post-conditions** | **Thành công:** Tài sản cổ phiếu được lưu với số lượng và nguồn giá độc lập; tổng tài sản theo dõi cập nhật theo thị giá sống.<br>**Thất bại:** Không tạo holding mới hoặc giữ trạng thái trước đó. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-15, BR-40: Mã + Sàn định danh cổ phiếu; thiếu giá vốn không giả lãi/lỗ.<br>• BR-17: Thay đổi giá cổ phiếu không tạo bút toán thu nhập hay dòng tiền mặt. |
| **Non-Functional Requirements** | • Edge cache 30 giây trên `/v2/market/live` và chu kỳ polling client 5 phút giúp tiết kiệm tài nguyên mà vẫn kịp thời cập nhật danh mục. |

### UC-11 — Khai báo danh mục Vàng (PNJ, BTMC, SJC/DOJI/khác), Quy đổi Chỉ ↔ Lượng & Định giá

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-11 (UC-GOLD-01) |
| **Use Case Name** | Khai báo danh mục Vàng (PNJ, BTMC, SJC/DOJI/khác), Quy đổi Chỉ ↔ Lượng & Định giá |
| **Description** | Cho phép người dùng khai báo tài sản vàng theo thương hiệu (`PNJ`, `BTMC`, `SJC`, `DOJI`, `OTHER`) và loại vàng (`Nhẫn trơn 9999`, `Vàng miếng 9999`), quy đổi chuẩn `1 Lượng = 10 Chỉ`, và định giá theo **giá mua vào** từ nguồn chính thức trong nước **PNJ** (6 khu vực) & **Bảo Tín Minh Châu (BTMC)** qua `/v2/market/live` · `/v2/market/gold`, hoặc nhập tay giá mua vào niêm yết (`manual-owner`) cho các thương hiệu chưa có feed tự động. |
| **Primary Actor** | Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C) |
| **Secondary Actor** | Bảng giá chính thức PNJ & Bảo Tín Minh Châu BTMC (Actor N) |
| **Pre-conditions** | 1. Workspace đang hoạt động (UC-02). |
| **Trigger** | Người dùng chọn `"Thêm tài sản"` → tab `Vàng` (nhập theo `Chỉ`), mở chi tiết vàng (`GoldValuation`) để lấy giá/cập nhật thương hiệu, hoặc chuyển đổi hiển thị `Chỉ ↔ Lượng`. |
| **Basic Flow (Luồng chính)** | 1. Khi thêm mới vàng (`AssetSetup`): người dùng chọn Thương hiệu (`PNJ`, `SJC`, `DOJI`, `BTMC`, `OTHER`), chọn Loại vàng & bảng giá, bấm `"Xác nhận loại vàng này"`, nhập **Số chỉ vàng**, ngày khai báo và Tổng giá vốn (tùy chọn).<br>2. Hệ thống quy đổi chuẩn về đơn vị gốc (`Chỉ`), làm tròn giá trị từng holding tới `1 VND` (`round-half-up`) và lưu `Holding`.<br>3. Để định giá (`GoldValuation` / `LiveMarketTicker`): đối với **PNJ Nhẫn trơn 9999** (chọn theo 6 khu vực: HCM, Cần Thơ, Hà Nội, Đà Nẵng, Tây Nguyên, Đông Nam Bộ) và **BTMC** (`Nhẫn tròn trơn` & `Vàng miếng VRTL`), hệ thống tự động lấy **giá mua vào VND/chỉ** qua `/v2/market/gold` · `/v2/market/live`; đối với **SJC / DOJI / Thương hiệu khác**, người dùng tự nhập **giá mua vào niêm yết** kèm thời điểm bảng giá (`manual-owner`).<br>4. Khi mở chi tiết holding vàng, người dùng có thể bấm đổi hiển thị **`Hiện theo lượng` ↔ `Hiện theo chỉ`** (`1 Lượng = 10 Chỉ`) hoặc nhập `Chỉ`/`Lượng` khi `"Điều chỉnh số lượng"`. |
| **Alternative Flows (Luồng thay thế)** | **A1 - Chuyển đổi đơn vị hiển thị giữa Chỉ và Lượng (tại bước 4):**<br>• Người dùng bấm đổi hiển thị từ `5 chỉ` sang `0,5 lượng` (hoặc ngược lại); hệ thống tính toán theo hệ số `1 Lượng = 10 Chỉ`, giá trị quy đổi VND vẫn giữ nguyên tuyệt đối và không phát sinh giao dịch mới.<br><br>**A2 - Tự nhập giá mua vào cho thương hiệu chưa có kết nối tự động (tại bước 3):**<br>• Với SJC/DOJI/tiệm vàng địa phương, hệ thống ghi nhãn nguồn `Giá mua vào do bạn xác nhận` (`manual-owner`) kèm cảnh báo nếu báo giá quá 36h, tuyệt đối không tự quy đổi từ nguồn quốc tế hay dùng giá giả. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Nguồn PNJ/BTMC tạm gián đoạn hoặc chưa có báo giá vàng (tại bước 3):**<br>• Hệ thống báo lỗi đúng tên thương hiệu (`Chưa lấy được bảng giá <brand>`) và giữ nguyên báo giá cũ hoặc hiển thị `unknown` nếu chưa từng có giá (không gán `0`).<br><br>**E2 - Nhập sai loại vàng hoặc số lượng âm (tại bước 1):**<br>• Hệ thống từ chối lưu và thông báo trường không hợp lệ. |
| **Post-conditions** | **Thành công:** Tài sản vàng được lưu với thương hiệu, đơn vị gốc (`Chỉ`) và giá mua vào minh bạch.<br>**Thất bại:** Không lưu thay đổi holding. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-16: `1 Lượng = 10 Chỉ`; giá đã niêm yết cho vàng 9999 không nhân chiết khấu độ tinh khiết lần thứ hai.<br>• BR-02: Định giá làm tròn `round-half-up` tại từng tài sản trước khi cộng tổng. |
| **Non-Functional Requirements** | • Cập nhật bảng giá tự động mỗi 5 phút qua `MarketAutoSync` mà không làm gián đoạn thao tác nhập liệu. |

### UC-12 — Cập nhật số lượng, đồng bộ thị giá vào Tài sản & Ghi nhận mua đầu tư liên kết

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-12 (UC-HOLD-01) |
| **Use Case Name** | Cập nhật số lượng, đồng bộ thị giá vào Tài sản & Ghi nhận mua đầu tư liên kết |
| **Description** | Cho phép người dùng cập nhật biến động số lượng nắm giữ (khai báo bổ sung/điều chỉnh có lý do), đồng bộ thị giá sống từ `LiveMarketTicker` vào danh mục sở hữu và ghi nhận giao dịch mua thêm cổ phiếu/vàng có trích tiền thật từ tài khoản ngân hàng/ví (tự động cộng dồn vào `Giá vốn`). |
| **Primary Actor** | Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C) |
| **Secondary Actor** | Nguồn giá Thị trường (Actor N) |
| **Pre-conditions** | 1. Đã có `Holding` tồn tại hoặc tài khoản tiền đủ thông tin cho giao dịch mua đầu tư. |
| **Trigger** | Người dùng bấm `"Đồng bộ vào Tài sản"` trên `LiveMarketTicker`, bấm `"Điều chỉnh lượng"` trên chi tiết holding, hoặc chọn `"Ghi giao dịch"` → `"Mua đầu tư liên kết"`. |
| **Basic Flow (Luồng chính)** | 1. **Đồng bộ giá thị trường:** Khi thị giá biến động, hệ thống tự động (5 phút/lần) hoặc khi người dùng bấm `"Đồng bộ vào Tài sản"` cập nhật báo giá mới nhất vào từng holding; tổng giá trị tài sản và `Hiệu suất đầu tư` thay đổi tương ứng nhưng số lượng, tiền mặt và báo cáo thu–chi giữ nguyên.<br>2. **Điều chỉnh số lượng khai báo:** Người dùng nhập số lượng mới, đơn vị (`share`/`chi`/`luong`), ngày hiệu lực và lý do; hệ thống ghi `HoldingMovement` lịch sử trước/sau mà không tự tạo chi tiêu giả.<br>3. **Mua đầu tư liên kết dòng tiền:** Người dùng chọn tài sản nhận, nhập **Tổng số tiền mua (VND)**, **Số lượng mua** và tài khoản tiền thanh toán; hệ thống xem trước tác động kép (Tiền giảm, Tài sản tăng tương ứng, không tính vào Chi tiêu sinh hoạt) và khi xác nhận sẽ ghi nguyên tử `FinancialEvent` + `HoldingMovement` đồng thời **cộng dồn tiền mua vào `Giá vốn` (`cost`)** nếu tài sản mới mua lần đầu hoặc đang có giá vốn khớp lượng trước đó. |
| **Alternative Flows (Luồng thay thế)** | **A1 - Hủy trước khi xác nhận (tại bước 2–3):**<br>• Đóng form; không phát sinh biến động tiền tệ hay lịch sử `HoldingMovement`. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Ghi nhận mua đầu tư nhưng thiếu tài khoản tiền hoặc thiếu chứng từ liên kết (tại bước 3):**<br>• Hệ thống từ chối tạo giao dịch mua liên kết, hướng dẫn người dùng chỉ ghi điều chỉnh khai báo số lượng hoặc bổ sung thông tin tài khoản.<br><br>**E2 - Lỗi ghi nguyên tử khi mua đầu tư (tại bước 3):**<br>• Rollback toàn bộ `unitOfWork`, tuyệt đối không để tiền đã trừ mà số lượng tài sản chưa tăng. |
| **Post-conditions** | **Thành công:** Lịch sử biến động tài sản (`HoldingMovement`) và bút toán đầu tư liên kết được bảo toàn; không cộng trùng tiền đầu tư thành chi tiêu sinh hoạt.<br>**Thất bại:** Dữ liệu giữ nguyên snapshot cũ. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-15, BR-17: Mua đầu tư chuyển hóa tài sản từ tiền sang cổ phiếu/vàng, không phải chi tiêu tiêu dùng và không đếm trùng. |
| **Non-Functional Requirements** | • Giao dịch mua đầu tư và cập nhật holding thực thi trong một PostgreSQL `unitOfWork` duy nhất. |

---

## Phân hệ 4: Nhập liệu Tự động OCR, CSV & Đối soát Dữ liệu

### UC-13 — Tự động nhập giao dịch bằng OCR Đa phương thức 3-Pass (FujiMart, TPBank, ZaloPay) & Gắn nhãn `#Tag`

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-13 (UC-OCR-01) |
| **Use Case Name** | Tự động nhập giao dịch bằng OCR Đa phương thức 3-Pass (FujiMart, TPBank, ZaloPay) & Gắn nhãn `#Tag` |
| **Description** | Cho phép người dùng tải lên hoặc chụp trực tiếp từ trình duyệt (PC hoặc điện thoại) ảnh hóa đơn siêu thị (như **FujiMart**), ảnh lịch sử giao dịch ngân hàng (như **TPBank, VCB, MB**) hoặc ảnh ví điện tử (như **ZaloPay, MoMo**) để hệ thống bóc tách 3 lượt theo bố cục `(Y_bucket, X)`, tự phân loại & gắn `#Tag` đối tác (`tag-rules.ts`) và tự động ghi sổ (hoặc đẩy Review Queue nếu thiếu thông tin). |
| **Primary Actor** | Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C) |
| **Secondary Actor** | Bộ đọc OCR 3-Pass Engine (Windows WinRT OCR / Tesseract / Multimodal Gemini Vision) |
| **Pre-conditions** | 1. Đã có ít nhất 1 tài khoản Ngân hàng/Ví/Tiền mặt tương ứng trong Workspace.<br>2. Ảnh tải lên thuộc định dạng JPEG, PNG hoặc WebP với dung lượng `<= 10 MB` và độ phân giải `<= 24 MP`. |
| **Trigger** | Người dùng mở mục "Quét ảnh hóa đơn / Sao kê" trong trang `Dữ liệu` / `Giao dịch` (hoặc bấm biểu tượng Camera ngay trên thanh chat `Trợ lý AI`) và chọn/chụp ảnh. |
| **Basic Flow (Luồng chính)** | 1. Người dùng chọn tài khoản đã thanh toán và tải lên/chụp ảnh chứng từ (hóa đơn **FujiMart**, màn hình biến động số dư **TPBank**, hoặc lịch sử **ZaloPay**).<br>2. Hệ thống nén tối ưu ảnh trên trình duyệt, xác thực magic bytes và chuyển tới đường ống **OCR 3-Pass Layout-Aware** (`screenshot-ocr.ts` + `screenshot-parser.ts`) để tái dựng dòng chữ theo tọa độ `(Y_bucket, X)` kết hợp chuẩn hóa tiếng Việt.<br>3. Bộ phân tích tách từng giao dịch gồm: ngày phát sinh, số tiền VND nguyên dương, hướng thu/chi, tên đối tác (`extractCounterparty`) và mô tả.<br>4. Hệ thống đối chiếu bộ quy tắc đối tác **`#Tag` (`tag-rules.ts` / `/v2/tag-rules`)** của người dùng (VD `FujiMart → Mua sắm #sieu_thi`) để tự điền danh mục và nhãn.<br>5. Mặc định hệ thống hiển thị bảng xem trước cho người dùng rà soát, chọn dòng và bấm `"Xác nhận và lưu"` (chỉ tự động lưu ngay nếu người dùng chủ động bật tùy chọn tự động và không có cảnh báo); khi quét từ trang Chat thì tạo thẻ đề xuất `AiToolCallCard`.<br>6. Người dùng có thể lưu quy tắc `#Tag` mới ngay trên dòng vừa quét để ghi nhớ cho các lần quét sau. |
| **Alternative Flows (Luồng thay thế)** | **A1 - Giao dịch bóc tách có cảnh báo hoặc thiếu trường thông tin (tại bước 5):**<br>• Nếu ảnh bị mất góc ngày hoặc mờ chữ số, hệ thống gắn cờ `SCREENSHOT_REVIEW_REQUIRED` / cảnh báo ngay tại bảng xem trước để người dùng sửa trực tiếp hoặc bỏ chọn trước khi lưu.<br><br>**A2 - Chạy thử 1 chạm với mẫu hóa đơn/sao kê chuẩn (tại bước 1):**<br>• Khi người dùng muốn kiểm tra độ chính xác, hệ thống hỗ trợ nút quét thử mẫu TPBank / ZaloPay / FujiMart có sẵn. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Ảnh vượt `10 MB` / `24 MP`, sai định dạng hoặc mờ hoàn toàn không đọc được chữ số (tại bước 2–3):**<br>• Hệ thống từ chối ghi nhận, hiển thị thông báo lỗi rõ ràng bằng tiếng Việt và giữ form nhập tay dự phòng.<br><br>**E2 - Trùng mã tham chiếu hoặc trùng chéo giữa Hóa đơn giấy (FujiMart) và Ảnh chuyển khoản (TPBank/ZaloPay) (tại bước 5):**<br>• Cơ chế chống trùng kiểm tra đồng thời `scanFingerprint` / `imageFingerprint` / `reference` VÀ đối chiếu chéo theo `(accountId, kind, amount, date ±1 ngày)` cho hóa đơn không có mã tham chiếu ngân hàng: nếu đã có giao dịch khớp trước đó, hệ thống chặn ghi tiền lần 2 với mã `SCREENSHOT_POSSIBLE_DUPLICATE` (chỉ cho phép lưu khi người dùng xác nhận chủ động đây là 2 giao dịch riêng biệt). |
| **Post-conditions** | **Thành công:** Các giao dịch hợp lệ từ hóa đơn FujiMart / lịch sử TPBank / ZaloPay được số hóa vào sổ cái kép kèm bằng chứng `fw_business.evidence` và quy tắc `#Tag`; bản preview tạm tự dọn sau 24h.<br>**Thất bại:** Không ghi nhận bút toán trùng hoặc sai vào sổ cái. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-53: Tách dòng 3-Pass và tự gắn `#Tag`.<br>• BR-09: Trùng mã tham chiếu hoặc trùng chéo nguồn trên cùng tài khoản thanh toán không được tự hạch toán 2 lần.<br>• BR-59: Thực thi trực tiếp từ trình duyệt điện thoại và máy tính, không cần APK Android. |
| **Non-Functional Requirements** | • Giới hạn kích thước payload (`<= 10 MB`, `<= 24 MP`, nén base64 <= 218.452 ký tự) và kiểm tra magic bytes chống giả mạo tệp ảnh.<br>• Trên Windows chạy WinRT 0đ; trên môi trường Linux/Container hỗ trợ chuyển đổi mượt sang `tesseract-ocr` / Gemini Vision. |

### UC-14 — Nhập sao kê CSV có ánh xạ cột & Xem trước (Preview)

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-14 (UC-IMPORT-01) |
| **Use Case Name** | Nhập sao kê CSV có ánh xạ cột & Xem trước (Preview) |
| **Description** | Cho phép người dùng nhập hàng loạt giao dịch từ tệp sao kê `.csv` (UTF-8, tối đa `64 KB` / `20 dòng`) vào một tài khoản Ngân hàng (`bank`) tại mục mở rộng trên trang `Dữ liệu`, ánh xạ cột linh hoạt, xem trước kết quả phân loại (`valid`, `invalid`, `duplicate`) và xác nhận ghi nhận nguyên tử chỉ các dòng đã chọn. |
| **Primary Actor** | Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C) |
| **Secondary Actor** | Tệp sao kê CSV (External Input) |
| **Pre-conditions** | 1. Có ít nhất 1 tài khoản Ngân hàng (`bank`) đang hoạt động (`active`).<br>2. Tệp định dạng UTF-8 `.csv` dung lượng `<= 64 KB`, tối đa `20 dòng`. |
| **Trigger** | Người dùng mở mục `"Nhập sao kê CSV (tùy chọn)"` trên trang `Dữ liệu` (`/data`). |
| **Basic Flow (Luồng chính)** | 1. Người dùng chọn tài khoản ngân hàng đích, `Batch id` và tải/dán nội dung tệp `.csv`.<br>2. Hệ thống phân tích tiêu đề cột và cho phép người dùng ánh xạ tới các trường chuẩn: `date`, `reference`, `debit`, `credit`, `amount`, `description`, `currency`, kèm định dạng ngày (`yyyy-MM-dd` hoặc `dd/MM/yyyy`).<br>3. Hệ thống chạy kiểm tra hợp lệ từng dòng và hiển thị bảng Preview tách rõ 3 nhóm: dòng hợp lệ (`valid`), dòng bị chặn (`invalid`), và dòng nghi trùng (`duplicate`).<br>4. Người dùng tích chọn tập các dòng hợp lệ cần ghi và bấm `"Xem tác động subset đã chọn"` → xác nhận nhập.<br>5. Hệ thống commit nguyên tử toàn bộ tập dòng được chọn vào sổ cái, đồng thời đẩy các dòng lỗi/nghi trùng vào Review Queue và lưu lịch sử `ImportJob`. |
| **Alternative Flows (Luồng thay thế)** | **A1 - Hủy bỏ ở màn hình Preview (tại bước 3–4):**<br>• Người dùng bấm `"Hủy preview"`; không có bất kỳ giao dịch hay `ReviewCase` nào được tạo ra.<br><br>**A2 - Dòng thiếu danh mục (`category`) nhưng đủ ngày và số tiền (tại bước 3):**<br>• Dòng vẫn được coi là hợp lệ (`valid`) với danh mục mặc định `Chưa phân loại` để không bỏ sót dòng tiền. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Dòng có cả 2 cột ghi nợ/ghi có cùng dương, thiếu ngày, sai định dạng ngày (VD `31/02`) hoặc sai đơn vị tiền (tại bước 3):**<br>• Hệ thống đánh dấu `invalid` (chặn) ngay tại Preview với thông báo lỗi từng dòng, không cho tích chọn ghi sổ.<br><br>**E2 - Lỗi CSDL hoặc timeout giữa chừng khi commit batch (tại bước 5):**<br>• Rollback toàn bộ lô nhập (không bao giờ ghi nửa vời một vài dòng), giữ nguyên `idempotencyKey` để thử lại batch an toàn. |
| **Post-conditions** | **Thành công:** Toàn bộ tập dòng hợp lệ được chọn chỉ ghi nhận đúng 1 lần; các dòng lỗi/nghi trùng được truy vết rõ trong `ImportJob`.<br>**Thất bại:** Số dư tài khoản không thay đổi. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-09, BR-10, BR-11: Đúng 1 hướng dương mỗi dòng, commit atomic tập dòng được chọn, bảo toàn `manual_override` danh mục khi tái nhập cùng mã tham chiếu. |
| **Non-Functional Requirements** | • Thao tác kiểm tra và xem trước chạy nhanh, ổn định trạng thái `jobState`. |

### UC-15 — Kiểm tra & Xử lý hàng đợi đối soát dữ liệu (Review Queue)

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-15 (UC-REVIEW-01 / UC-REVIEW-02) |
| **Use Case Name** | Kiểm tra & Xử lý hàng đợi đối soát dữ liệu (Review Queue) |
| **Description** | Cho phép người dùng rà soát và ra quyết định cho các trường hợp dữ liệu chưa hoàn chỉnh hoặc có xung đột: giao dịch nghi trùng từ CSV/thông báo, chuyển khoản thiếu 1 phía, chênh lệch kiểm đếm tiền mặt, thiếu trường bắt buộc và cảnh báo chất lượng giá/tài sản cũ (`stale`). |
| **Primary Actor** | Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C) |
| **Secondary Actor** | Không có |
| **Pre-conditions** | 1. Có ít nhất một `ReviewCase` đang ở trạng thái `open` hoặc cảnh báo chất lượng tài sản trong `Dữ liệu / Kiểm tra` (`/data/review`). |
| **Trigger** | Người dùng mở mục "Kiểm tra & đối soát" từ badge đếm số trên thanh điều hướng `Dữ liệu` hoặc từ thông báo kiểm đếm tiền mặt. |
| **Basic Flow (Luồng chính)** | 1. Hệ thống liệt kê các `ReviewCase` theo trạng thái (`open` / `resolved` / `all`) kèm phân loại nội bộ (`cash`, `transfer`, `duplicate`, `refund` lịch sử, `category`, `pending`, `quality`, `invalid`) và danh sách cảnh báo độ tươi tài sản/nguồn.<br>2. Người dùng mở chi tiết một case; hệ thống hiển thị đầy đủ bằng chứng liên quan, thông tin còn thiếu và các phương án xử lý hợp lệ theo loại case.<br>3. Người dùng chọn phương án xử lý (VD: xác nhận trùng `delta = 0`, xác nhận chân chuyển khoản còn thiếu `received`, bổ sung ngày/số tiền thiếu cho dòng `invalid` qua `supplement`, chọn `adjust`/`expense` cho chênh lệch kiểm đếm tiền mặt, hoặc cập nhật giá/lượng tài sản).<br>4. Hệ thống hiển thị bản **Preview Trước / Sau (`Before/After`)** tác động lên tiền mặt, thu–chi và tài sản.<br>5. Người dùng nhập lý do và xác nhận; hệ thống cập nhật trạng thái case sang `resolved` (nếu chọn hoãn `ignore` thì giữ nguyên `status = 'open'`), ghi lịch sử quyết định và làm mới snapshot. |
| **Alternative Flows (Luồng thay thế)** | **A1 - Hoãn xử lý (`ignore`) (tại bước 3–5):**<br>• Người dùng chọn bỏ qua/để sau; hệ thống giữ nguyên số tiền hiện tại và giữ case ở trạng thái `open` để xử lý sau.<br><br>**A2 - Xác nhận lại số lượng tài sản cũ (`staleQuantity > 30 ngày`) (tại bước 3):**<br>• Hệ thống dẫn tới cập nhật mốc `quantityAsOf` tự khai báo mới mà không tự bịa thay đổi số lượng. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Case đã được xử lý ở một tab/phiên khác (`VERSION_CONFLICT`) (tại bước 5):**<br>• Hệ thống chặn áp dụng lần hai (tránh cộng tiền 2 lần), thông báo case đã được `resolved` và tải lại trạng thái mới nhất.<br><br>**E2 - Bấm Xác nhận khi chưa bổ sung đủ trường bắt buộc của case `missing` (tại bước 3–4):**<br>• Hệ thống chặn chuyển thành giao dịch `posted` cho tới khi đủ ngày/số tiền/tài khoản. |
| **Post-conditions** | **Thành công:** Case chuyển sang `resolved` kèm bằng chứng quyết định; tiền và tài sản thay đổi đúng theo Preview (hoặc delta `0` khi gộp bằng chứng trùng).<br>**Thất bại:** Số dư và trạng thái case giữ nguyên. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-21: Mọi xử lý Review phải có Preview và dấu vết quyết định; không bao giờ cộng tiền lần hai khi re-apply case đã giải quyết.<br>• BR-18: Độ tươi lượng (`>30d`), giá/FX (`>24h`) và nguồn (`>48h`) theo dõi độc lập. |
| **Non-Functional Requirements** | • Có Review Queue chưa xử lý vẫn không được khóa hay chặn người dùng xem `Home` và `Giao dịch`. |


---

## Phân hệ 5: Lập Kế hoạch (Plan), Đặt Mục tiêu (Aim) & Bảng tính Excel + Dashboard ECharts

### UC-16 — Lập Ngân sách tháng, Kế hoạch thu–chi–đầu tư định kỳ & Đối chiếu Thực tế (Plan vs Actual)

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-16 (UC-PLAN-01 / UC-PLAN-02) |
| **Use Case Name** | Lập Ngân sách tháng, Kế hoạch thu–chi–đầu tư định kỳ & Đối chiếu Thực tế (Plan vs Actual) |
| **Description** | Cho phép người dùng thiết lập hạn mức Ngân sách tháng theo từng danh mục (`MonthlyBudget`), lập Kế hoạch thu nhập – chi tiêu – đầu tư định kỳ trên lịch (`/plan/items`, `/plan/investments`) và ánh xạ các giao dịch thực tế đã ghi sổ vào mục kế hoạch để theo dõi chênh lệch (`Variance`, `Remaining`, `Overspend`) và dòng tiền khả dụng. |
| **Primary Actor** | Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C) |
| **Secondary Actor** | Không có |
| **Pre-conditions** | 1. Người dùng đã đăng nhập; có ít nhất 1 tài khoản tiền hoạt động (với kế hoạch đầu tư cần có tài sản cổ phiếu/vàng theo dõi trước). |
| **Trigger** | Người dùng mở phân hệ `Plan` (`/plan`), chọn tab Ngân sách tháng, Lịch thu & thanh toán hoặc Kế hoạch đầu tư. |
| **Basic Flow (Luồng chính)** | 1. **Ngân sách tháng:** Người dùng chọn tháng và đặt hạn mức chi tối đa cho từng nhóm (tới 40 danh mục) hoặc gợi ý từ tháng trước; hệ thống đối chiếu ngay tỷ lệ đã tiêu từ các bút toán `posted` trong tháng.<br>2. **Kế hoạch định kỳ:** Người dùng tạo mục kế hoạch (`income`, `expense`, hoặc `investment`), nhập số tiền, tài khoản nguồn, ngày bắt đầu (sau ngày hiện tại của hệ thống, thời hạn tối đa 30 năm) và chu kỳ lặp theo tháng.<br>3. Hệ thống tính dự báo dòng tiền cuối kỳ (`Baseline Cash + Planned Income - Planned Expense - Planned Investment`) và bảng "Hôm nay có thể dành bao nhiêu?" sau khi trừ tiền đã giữ cho mục tiêu và các khoản hẹn chi.<br>4. **Đối chiếu Thực tế (`Plan vs Actual`):** Khi phát sinh giao dịch thật khớp tài khoản, loại và khoảng thời gian, người dùng chọn liên kết giao dịch với mục kế hoạch (`planLink`).<br>5. Hệ thống xem trước mức `Remaining` còn lại và lưu liên kết duy nhất (`unique(planVersion, eventId)`), đảm bảo không đếm hai lần vào dự báo cuối kỳ (gỡ liên kết thực hiện từ `DetailDialog` giao dịch → `"Match / gỡ plan"`). |
| **Alternative Flows (Luồng thay thế)** | **A1 - Chỉnh sửa hoặc lưu trữ (`Archive`) một kế hoạch cũ (tại bước 2–3):**<br>• Tạo phiên bản kế hoạch mới (`planVersion`) hoặc `archive` mà không làm thay đổi hay xóa bất kỳ giao dịch thực tế nào trong sổ cái.<br><br>**A2 - Bỏ liên kết giao dịch (`Unlink`) (tại bước 4–5):**<br>• Người dùng mở chi tiết giao dịch đã gắn và chọn `"Match / gỡ plan"` để gỡ liên kết có preview/history trước khi ánh xạ lại đúng mục kế hoạch. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Nhập số tiền kế hoạch $\le 0$, thiếu tài khoản/ngày hoặc chọn trùng giao dịch đang gắn mục khác trong cùng `planVersion` (tại bước 2 hoặc 4):**<br>• Hệ thống từ chối lưu và hiển thị thông báo quy tắc `unique(planVersion, eventId)`.<br><br>**E2 - Ánh xạ nhầm giao dịch còn ở trạng thái `pending` hoặc khác loại/khác tài khoản (tại bước 4):**<br>• Hệ thống chặn liên kết vì giao dịch `pending` chưa tính là `actual`. |
| **Post-conditions** | **Thành công:** Ngân sách, kế hoạch định kỳ và chênh lệch `Plan vs Actual` được cập nhật rõ ràng; sổ cái tiền tệ thực tế giữ nguyên không đổi.<br>**Thất bại:** Không tạo thay đổi dữ liệu kế hoạch. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-28: Kế hoạch tách biệt tuyệt đối với actual ledger; chu kỳ lặp giữ anchor day trong horizon.<br>• BR-29: Ràng buộc `unique(planVersion, eventId)`, `Remaining = max(Planned - EligibleActual, 0)`. |
| **Non-Functional Requirements** | • Giao diện hiển thị rõ nhãn phân biệt `Đã ghi nhận (Actual)` và `Dự tính / Kế hoạch (Planned)`. |

### UC-17 — Đặt Mục tiêu tài chính (Aim), Phân bổ nguồn tiền hiện có, Theo dõi Shortfall & Mô phỏng

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-17 (UC-GOAL-01 / UC-GOAL-02 / UC-SIM-01) |
| **Use Case Name** | Đặt Mục tiêu tài chính (Aim), Phân bổ nguồn tiền hiện có, Theo dõi Shortfall & Mô phỏng |
| **Description** | Cho phép người dùng tạo các Mục tiêu tài chính (`Goal`: mua nhà, mua xe, quỹ dự phòng, trả nợ...), phân bổ (`earmark`) một phần tiền hiện có từ các tài khoản tiền tệ vào từng mục tiêu, theo dõi hụt nguồn (`Shortfall`) theo tỷ lệ pro-rata và mô phỏng các phương án tích lũy hoặc chi tiêu trước khi hành động. |
| **Primary Actor** | Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C) |
| **Secondary Actor** | Không có |
| **Pre-conditions** | 1. Có ít nhất 1 tài khoản tiền mặt/ngân hàng/ví có số dư đã biết (`known balance`). |
| **Trigger** | Người dùng mở tab `Mục tiêu` (`/plan/goals`), chọn "Đặt mục tiêu mới", bấm "Phân bổ tiền", hoặc mở "Mô phỏng". |
| **Basic Flow (Luồng chính)** | 1. Người dùng nhập tên Mục tiêu (hoặc chọn từ `GoalTemplates`), số tiền đích (`target > 0`), ngày đến hạn (`dueDate`), ưu tiên và tùy chọn thiết lập **lịch góp hàng tháng (`contributionSchedule`)** hoặc chế độ **Nâng cao** (`Tích lũy riêng` / `Đạt mốc tổng tài sản` / `Độc lập tài chính 25x chi tiêu`, hồ sơ `cash`/`balanced`/`growth`, điều kiện dự phòng thanh khoản 3/6/12 tháng chi tiêu).<br>2. Hệ thống tính mức góp cần thiết hàng tháng (`goalMonthlyNeed`) dựa trên thời hạn và lưu mục tiêu.<br>3. Người dùng chọn phân bổ (`Allocate`) một khoản tiền hiện có từ tài khoản ngân hàng/tiền mặt cụ thể cho mục tiêu (xác minh tổng phân bổ $\le$ số dư khả dụng của tài khoản).<br>4. Khi số dư tài khoản thực tế biến động (do người dùng chi tiêu), hệ thống tự động tính `Funded`, tỷ lệ hoàn thành (`Progress %`, các mốc `25/50/75/100%`) và mức thiếu hụt (`Shortfall = Allocated - Funded`). Nếu nhiều mục tiêu dùng chung một tài khoản đang thiếu tiền, hệ thống chia phần tiền hiện có theo tỷ lệ **pro-rata**.<br>5. Người dùng có thể chạy mô phỏng (`save` / `consume` / `invest`, **1–24 lần thực hiện** trong horizon) dựa trên bản đóng băng snapshot tại thời điểm thử để xem tác động lên tiền mặt và tổng tài sản trước khi ra quyết định. |
| **Alternative Flows (Luồng thay thế)** | **A1 - Đánh dấu Mục tiêu Đã hoàn thành (`Achieved`) (tại bước 4):**<br>• Khi $\text{Funded} \ge \text{Target}$, người dùng bấm xác nhận hoàn thành; trạng thái chuyển `achieved` kèm lịch sử.<br><br>**A2 - Giải phóng phân bổ (`Release`) hoặc Lưu trữ (`Archive`) mục tiêu (tại bước 3–4):**<br>• Người dùng xem trước và xác nhận gỡ khoản `earmark`; tiền quay lại trạng thái khả dụng cho mục tiêu khác mà không phát sinh giao dịch chuyển tiền thực tế. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Cố phân bổ vượt quá số dư khả dụng của tài khoản, hoặc cố dùng giá trị cổ phiếu/vàng/thu nhập tương lai để phân bổ (tại bước 3):**<br>• Hệ thống chặn thao tác, thông báo chỉ được phân bổ từ tiền mặt/tiền gửi hiện có.<br><br>**E2 - Bấm đánh dấu `Achieved` khi `Funded < Target` (tại A1):**<br>• Hệ thống từ chối và hiển thị phần tiền còn thiếu cần bù đắp. |
| **Post-conditions** | **Thành công:** Tiến độ mục tiêu, mức thiếu hụt `Shortfall` và kết quả mô phỏng phản ánh đúng thực tế thanh khoản hiện có.<br>**Thất bại:** Earmark và sổ cái giữ nguyên. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-30, BR-31, BR-49: Không dùng tài sản chưa thanh khoản hay thu tương lai làm tiền phân bổ; pro-rata và `Shortfall` tính xác định.<br>• BR-32: Mô phỏng không tự commit giao dịch thật. |
| **Non-Functional Requirements** | • Chi tiêu thực tế không bao giờ bị chặn chỉ vì đã phân bổ cho mục tiêu (chỉ cảnh báo `Shortfall` minh bạch). |

### UC-18 — Quản lý Bảng tính Plan & Aim kết hợp Excel/Google Sheet (3 Sheet) & Dashboard 8 Biểu đồ ECharts

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-18 (UC-PLAN-SHEET) |
| **Use Case Name** | Quản lý Bảng tính Plan & Aim kết hợp Excel/Google Sheet (3 Sheet) & Dashboard 8 Biểu đồ ECharts |
| **Description** | Cung cấp không gian lập **Plan & Aim** có giao diện và năng lực tính toán giống **Excel / Google Sheet** kết hợp **Dashboard 8 biểu đồ ECharts** (`/plan/sheet`). Cho phép Trợ lý AI khởi tạo sẵn toàn bộ số liệu và cho phép người dùng tự do chỉnh sửa trực tiếp (**editable**) từng ô trên 3 Sheet (`Financial Goals`, `5-Year Financial Plan + PMT`, `What-If Analysis 4 Scenarios`), kiểm tra công thức thanh `fx`, xuất `.csv` và lưu bền vững lên máy chủ (`/v2/plan-aim/workbook`). |
| **Primary Actor** | Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C) |
| **Secondary Actor** | Trợ lý AI (khởi tạo dữ liệu ban đầu qua UC-21) |
| **Pre-conditions** | 1. Người dùng đã đăng nhập (`https://finweave.pages.dev/`).<br>2. Sổ cái workspace sẵn sàng (hệ thống tự động khởi tạo workbook từ sổ cái thực tế nếu chưa có bản lưu, hoặc nạp bản đã lưu từ PostgreSQL qua `GET /v2/plan-aim/workbook`). |
| **Trigger** | Người dùng bấm tab "Bảng tính Plan & Aim" dưới phân hệ `Plan` (`/plan/sheet`), hoặc được điều hướng tự động sang sau khi xác nhận AI tạo Plan & Aim (UC-21). |
| **Basic Flow (Luồng chính)** | 1. Hệ thống tải `PlanAimWorkbook` và đánh giá công thức bằng `evaluateWorkbookFormulas`, hiển thị thanh công thức `fx` (VD `Goals!C5 =SUM(...)`) và nút chuyển giữa **3 Sheet**:<br>2. **Tại Sheet 1 (`Financial Goals — Goal vs Actual`):** Người dùng xem/chỉnh sửa trực tiếp tên hạng mục, giá trị Mục tiêu (`Goal`) và Thực tế (`Actual`) cho các nhóm Thu nhập, Tiết kiệm/Mục tiêu, Chi tiêu và Số dư đầu kỳ; bảng tự tính `Chênh lệch`, `% Hoàn thành` và 2 biểu đồ ECharts (`Financial Outlook: Goal vs Actual` & `Lộ trình tích lũy / Chi tiết Hạn mức vs Thực chi`).<br>3. **Tại Sheet 2 (`5-Year Financial Plan — P&L · Balance · PMT`):** Người dùng sửa trực tiếp doanh thu/chi phí/tài sản dự kiến 5 năm (`Y1..Y5`), tỷ lệ lạm phát/tăng trưởng và thêm/sửa danh sách khoản vay (`Principal`, `Annual Rate`, `Months`); động cơ tự tính `=ABS(PMT(...))`, EBITDA, Lãi vay, Thặng dư ròng, Tổng Tài sản, Nợ, `Net Worth` và cập nhật 2 biểu đồ ECharts (P&L 5 năm & Balance Sheet 5 năm).<br>4. **Tại Sheet 3 (`What-If Analysis — 4 Scenarios`):** Người dùng đổi tên 4 kịch bản, tích bật/tắt checkbox `X` cho các khoản chi cố định & thu nhập, và điều chỉnh hệ số `%` cho chi tiêu sinh hoạt biến đổi; hệ thống tính toán ngay Biên thặng dư của cả 4 kịch bản và cập nhật 4 biểu đồ ECharts (Chi cố định, Chi biến đổi, Doughnut tỷ trọng thặng dư, Tổng Thu vs Tổng Chi).<br>5. Người dùng bấm "Lưu Bảng tính" (`PUT /v2/plan-aim/workbook`); hệ thống tăng `version`, mã hóa `seal` và lưu bền vững vào CSDL để giữ nguyên sau khi tải lại trang. |
| **Alternative Flows (Luồng thay thế)** | **A1 - Đồng bộ số liệu ban đầu do Trợ lý AI tạo sẵn (tại bước 1):**<br>• Nếu người dùng vừa tạo Plan & Aim từ AI (UC-21), toàn bộ `activeGoalPlan` (mục tiêu, PMT, mốc thời gian) và các ô trên cả 3 Sheet đã được AI điền sẵn thông minh; người dùng chỉ việc rà soát và tinh chỉnh lại từng ô theo ý muốn.<br><br>**A2 - Xuất bảng tính ra tệp `.csv` (tại bước 2–4):**<br>• Người dùng bấm "Xuất CSV" (`downloadWorkbookCsv`) để tải toàn bộ dữ liệu sheet đang xem về máy tính mở bằng Excel hoặc Google Sheets.<br><br>**A3 - Khởi tạo lại từ sổ cái thực tế (tại bước 2):**<br>• Người dùng chọn làm mới từ số liệu sổ cái hiện tại (`buildWorkbookFromLedger`) để lấy dòng thu/chi thực tế mới nhất làm gốc cho Sheet 1. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Nhập ký tự không phải số vào ô định lượng hoặc lãi suất/số tháng khoản vay $\le 0$ (tại bước 2–4):**<br>• Bộ chuẩn hóa `safeNum` chặn giá trị sai, bảo vệ công thức `PMT` không chia cho 0 hoặc sinh `NaN`/`Infinity`.<br><br>**E2 - Lỗi mạng khi bấm "Lưu Bảng tính" (tại bước 5):**<br>• Giữ trạng thái `dirty` trên trình duyệt kèm thông báo lỗi rõ ràng, cho phép người dùng bấm lưu lại mà không mất các ô vừa sửa. |
| **Post-conditions** | **Thành công:** Workbook 3 Sheet được lưu bền vững với phiên bản mới; 8 biểu đồ ECharts đồng bộ chính xác 100% với số liệu các ô; sổ cái tiền tệ thực tế không bị ảnh hưởng.<br>**Thất bại:** Dữ liệu sửa trên trình duyệt vẫn được giữ để thử lưu lại. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-54: Mọi ô số liệu do AI tạo hoặc mặc định đều phải **editable** bởi người dùng như Excel/Google Sheet và tự động cập nhật công thức + 8 biểu đồ theo thời gian thực.<br>• BR-23: Khi bật chế độ `masked`, các giá trị tiền trên bảng tính và tooltip ECharts phải được che kín.<br>• BR-10 (CON-10): Sửa bảng tính không làm thay đổi giao dịch thật trong sổ cái. |
| **Non-Functional Requirements** | • Giao diện bảng tính cuộn mượt trên cả Desktop và Mobile Responsive (`plan-aim-sheet.css`).<br>• Phản hồi tính lại công thức và re-render biểu đồ ECharts tức thì tại client (`$0` chi phí LLM khi chỉnh sửa tay). |

---

## Phân hệ 6: Trợ lý Tài chính AI (Gemini LLM, CoT Phỏng vấn, Text-to-SQL, Web Search, Tool Calling & Guardrails)

### UC-19 — Hỏi đáp & Phân tích dòng tiền cá nhân bằng Text-to-SQL (Zero-Hallucination) & Linh vật ngữ cảnh

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-19 (UC-AI-01 / UC-AI-02 / UC-AI-08) |
| **Use Case Name** | Hỏi đáp & Phân tích dòng tiền cá nhân bằng Text-to-SQL (Zero-Hallucination) & Linh vật ngữ cảnh |
| **Description** | Cho phép người dùng hỏi đáp trực tiếp bằng tiếng Việt tự nhiên về số dư, tổng thu–chi, nhóm chi lớn nhất, tìm giao dịch cụ thể hoặc biến động phần trăm (`MoM %`) so với tháng trước từ cả trang `Trợ lý AI` (`/ai`) lẫn hộp thoại Linh vật (`Mascot` / `FloatingPet`) tại bất kỳ trang nào. Backend truy vấn dữ liệu cá nhân thông qua **Text-to-SQL chỉ đọc** cô lập theo `workspace_id`, đảm bảo 100% không ảo giác con số. |
| **Primary Actor** | Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C) |
| **Secondary Actor** | Google Gemini LLM (sinh truy vấn ad-hoc / diễn giải ngữ cảnh đã ẩn danh — Actor N) |
| **Pre-conditions** | 1. Người dùng đã đăng nhập với Workspace hợp lệ.<br>2. Chế độ ẩn số liệu (`masked`) đang tắt để bảo đảm quyền xem nội dung số trong phiên chat. |
| **Trigger** | Người dùng nhập câu hỏi (VD: *"Tháng này mình tiêu bao nhiêu cho cà phê và tăng bao nhiêu phần trăm so với tháng trước?"*) tại `/ai` hoặc trong bảng chat Linh vật ở Header. |
| **Basic Flow (Luồng chính)** | 1. Hệ thống chụp ngữ cảnh hiện tại (kỳ báo cáo, phạm vi tài khoản `Scope`, đối tượng đang xem, phiên bản sổ cái) và làm sạch PII đầu vào (UC-23).<br>2. Bộ điều phối AI (`POST /v2/ai/agent` -> `ai-text-to-sql.ts`) phân tích ý định câu hỏi dòng tiền cá nhân, đồng thời đọc dữ liệu trong app và ngữ cảnh các câu trước trong cùng phiên trò chuyện.<br>3. Hệ thống sinh câu lệnh SQL phân tích (hoặc kiểm duyệt ad-hoc SQL từ Gemini) qua hàm **`validateSafeLedgerSql`**: bắt buộc là lệnh `SELECT` chạy trên CTE **`ledger_transactions`** đã gắn cứng `WHERE e.workspace_id = $1`.<br>4. Backend thực thi truy vấn trong PostgreSQL `unitOfWork`, tính tổng tháng này, tháng trước, chênh lệch `MoM %` và danh sách giao dịch khớp (VD các hóa đơn cà phê/Highlands/Phúc Long...).<br>5. Hệ thống kiểm tra đầu ra và trả về thẻ **`AiSqlResultCard`** hiển thị cho lượt hỏi đáp hiện hành (`activeAgent`): kết luận rõ ràng khớp 100% với DB, các chỉ số nổi bật, bảng dòng giao dịch chi tiết và phần mở xem câu lệnh PostgreSQL an toàn đã kiểm duyệt. |
| **Alternative Flows (Luồng thay thế)** | **A1 - Chuyển qua lại giữa Linh vật nổi (Mascot Panel) và Trang hội thoại đầy đủ `/ai` (tại bước 1–5):**<br>• Cả hai sử dụng chung một kho lịch sử hội thoại (`ChatProvider`); câu hỏi ở trang `Home`/`Giao dịch` vẫn giữ nguyên mạch suy nghĩ khi người dùng mở toàn màn hình `/ai`.<br><br>**A2 - Chuyển kỳ hoặc chỉnh sửa sổ cái sau khi AI đã trả lời (tại bước 5):**<br>• Hệ thống gắn nhãn cảnh báo "Dữ liệu đã thay đổi từ lúc trả lời" trên tin nhắn cũ và cung cấp nút xem lại giao dịch căn cứ hoặc hỏi lại theo dữ liệu mới. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Câu lệnh SQL do mô hình đề xuất chứa từ khóa bị cấm (`INSERT`, `DELETE`, `DROP`, `FW_AUTH`, `PG_*`, dấu `;`, comment `--`) (tại bước 3):**<br>• `validateSafeLedgerSql` chặn lập tức không cho chạm tới PostgreSQL và chuyển về truy vấn định lượng tham số hóa an toàn.<br><br>**E2 - Bật chế độ Ẩn số liệu (`masked = true`) khi mở chat (tại bước 1):**<br>• Hệ thống ẩn toàn bộ số tiền trong thẻ `AiSqlResultCard` (`•••••• ₫`), che nội dung tự do và tạm khóa khung gửi mới để tránh lộ số qua lịch sử chat. |
| **Post-conditions** | **Thành công:** Người dùng nhận câu trả lời chính xác từng đồng từ sổ cái cá nhân kèm bằng chứng giao dịch và SQL minh bạch; không có bất kỳ thay đổi ghi sổ nào xảy ra.<br>**Thất bại:** Thông báo lỗi rõ ràng, không bao giờ tự bịa số liệu `0` hoặc con số ước đoán vô căn cứ. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-55: Text-to-SQL chỉ đọc qua view `ledger_transactions` cô lập `workspace_id`, cấm mọi lệnh ghi và chống ảo giác con số.<br>• BR-35: Mascot và Full Chat dùng chung một phiên hội thoại và tuân thủ quy chuẩn `masked`. |
| **Non-Functional Requirements** | • Thời gian phản hồi truy vấn SQL nội bộ nhanh, hiển thị `executionMs` minh bạch trên thẻ kết quả. |

### UC-20 — Tra cứu thông tin tài chính/thị trường mới nhất trên mạng có trích nguồn & Suy luận tư vấn

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-20 (UC-AI-SEARCH) |
| **Use Case Name** | Tra cứu thông tin tài chính/thị trường mới nhất trên mạng có trích nguồn & Suy luận tư vấn |
| **Description** | Cho phép Trợ lý AI kết hợp "não" **Google Gemini LLM** với **tìm kiếm thông tin trên internet (ưu tiên nguồn thời gian mới nhất trước)** để giải đáp các câu hỏi cần kiến thức thị trường cập nhật (lãi suất tiết kiệm/vay mua nhà, biến động giá vàng/chứng khoán, chính sách thuế/lạm phát...), đồng thời đối chiếu với dữ liệu cá nhân trong app của người dùng và **hiển thị nguồn trích dẫn rõ ràng**. |
| **Primary Actor** | Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C) |
| **Secondary Actor** | Google Gemini LLM + Bộ Tìm kiếm Web / Grounding (External Provider — Actor N) |
| **Pre-conditions** | 1. Người dùng đã đăng nhập (`https://finweave.pages.dev/`) và đặt câu hỏi có nhu cầu dữ liệu bên ngoài sổ cái hoặc thị trường mới nhất.<br>2. Máy chủ backend có kết nối mạng và `GEMINI_API_KEY` hợp lệ. |
| **Trigger** | Người dùng gửi câu hỏi cần thông tin thị trường/vĩ mô cập nhật hoặc lời khuyên tổng hợp giữa thị trường thực tế và túi tiền cá nhân (VD: *"Lãi suất vay mua nhà các ngân hàng lớn hiện nay mới nhất là bao nhiêu? Thu nhập và chi tiêu hiện tại của tôi có kham nổi khoản vay 1,2 tỷ không?"*). |
| **Basic Flow (Luồng chính)** | 1. Bộ điều phối AI (`runAiAgentOrchestrator`) nhận diện câu hỏi cần thông tin thị trường/vĩ mô bên ngoài (`needsWebSearch`) và gọi bộ lọc ẩn danh PII (`sanitizePiiForLlm`) làm sạch hoàn toàn SĐT, Email, CCCD, STK, tên riêng trước khi tạo truy vấn ra ngoài.<br>2. Song song đó, hệ thống đọc baseline tóm tắt thu–chi thực tế cá nhân từ sổ cái (`runTextToSqlQuery` / `executeQueryOnFacts`).<br>3. Backend gọi **Google Gemini LLM kèm công cụ Tìm kiếm Web (`tools: [{ google_search: {} }]`)** với chỉ thị ưu tiên kết quả có thời gian mới nhất trước tại Việt Nam/quốc tế và đối chiếu với baseline cá nhân đã ẩn danh.<br>4. Hệ thống trích xuất danh sách nguồn tham chiếu từ `groundingMetadata.groundingChunks[].web` (`{ title, url }`), kiểm duyệt câu trả lời qua `validateOutputGuardrails` (bảo đảm không khuyến nghị margin/phím mã cổ phiếu/cam kết sinh lời).<br>5. Giao diện hiển thị kết luận cùng thẻ **`AiWebCitationsCard`** chứa **danh sách Nguồn tham chiếu (Tiêu đề, URL gốc)** tách biệt rạch ròi với số liệu sổ cái cá nhân. |
| **Alternative Flows (Luồng thay thế)** | **A1 - Tìm kiếm không có đủ dữ liệu mới hoặc câu hỏi quá chung chung (tại bước 3–4):**<br>• AI nêu rõ giới hạn thông tin tìm được và gợi ý làm rõ thêm bối cảnh (loại tài sản, kỳ hạn mong muốn, ngân hàng ưu tiên) trước khi đưa ra khuyến nghị chi tiết. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Mất kết nối internet, hết hạn mức Gemini API hoặc chạy ở chế độ Offline/Mock (tại bước 3):**<br>• Hệ thống trả về `mode = 'web_search'` với `citations = []`, thông báo trung thực chưa kết nối được Internet/Gemini Search lúc này, tuyệt đối không tự bịa lãi suất hay URL giả, đồng thời vẫn phân tích phần dữ liệu cá nhân nội bộ bằng Tầng Định lượng `$0` (và gợi ý xem giá Vàng/VNDIRECT trên `/home/assets`).<br><br>**E2 - Kết quả tìm kiếm chạm vào nội dung tư vấn đầu tư mạo hiểm/đòn bẩy (tại bước 4):**<br>• Output Guardrail tự động chặn/cắt bỏ nội dung vi phạm và thay thế bằng nguyên tắc quản trị rủi ro an toàn. |
| **Post-conditions** | **Thành công:** Người dùng nhận được phân tích kết hợp giữa dữ liệu cá nhân thật và thông tin thị trường mới nhất có nguồn trích dẫn kiểm chứng được.<br>**Thất bại:** Hệ thống giữ an toàn PII, không bịa nguồn trích dẫn giả. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-56: Ưu tiên tin tức/số liệu thời gian mới nhất và bắt buộc hiển thị trích dẫn nguồn khi lấy thông tin từ internet.<br>• BR-58: Mọi câu hỏi gửi ra Gemini/Search phải qua `sanitizePiiForLlm` và `validateOutputGuardrails`. |
| **Non-Functional Requirements** | • Thời gian gọi Gemini Web Grounding có timeout bảo vệ (tránh treo giao diện chat); `GEMINI_API_KEY` giữ bí mật 100% ở phía backend. |

### UC-21 — Trợ lý AI Phỏng vấn người dùng (Chain-of-Thought) & Tạo trực tiếp Bảng tính Plan & Aim (`/plan/sheet`)

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-21 (UC-AI-03..07 / `create_plan_and_aim`) |
| **Use Case Name** | Trợ lý AI Phỏng vấn người dùng (Chain-of-Thought) & Tạo trực tiếp Bảng tính Plan & Aim (`/plan/sheet`) |
| **Description** | Giải quyết bài toán người dùng ngại tự lập bảng tính Plan & Aim phức tạp từ con số 0: Trợ lý AI đóng vai cố vấn thực hiện **kỹ thuật phỏng vấn từng bước & suy luận Chain-of-Thought** để nắm đủ ràng buộc (mục tiêu, số tiền đích, kỳ hạn, thu nhập, chi tiêu, quỹ dự phòng), chạy tính toán `PMT` / lộ trình khả thi, đề xuất danh mục cắt giảm chi tiêu nếu thiếu và phát hành **Tool Call `create_plan_and_aim`** để khởi tạo đồng bộ Mục tiêu, Kế hoạch góp và toàn bộ **Bảng tính Excel 3 Sheet (`/plan/sheet`)** cho người dùng chỉnh sửa tiếp. |
| **Primary Actor** | Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C) |
| **Secondary Actor** | Google Gemini LLM + Bộ tính toán Kế hoạch (`ai-planning-engine.ts`) |
| **Pre-conditions** | 1. Người dùng đang ở phiên trò chuyện với Trợ lý AI (`/ai` hoặc Mascot Panel).<br>2. Workspace hợp lệ để đọc thông số thu nhập/chi tiêu thực tế làm baseline. |
| **Trigger** | Người dùng bày tỏ nhu cầu lập kế hoạch hoặc đặt mục tiêu (VD: *"Tôi muốn lập kế hoạch mua nhà"*, *"Lập kế hoạch mua nhà 2 tỷ trong 5 năm"*, hoặc *"Giúp tôi xây dựng lộ trình quỹ dự phòng 6 tháng"*). |
| **Basic Flow (Luồng chính)** | 1. AI đọc baseline tài chính thực tế từ sổ cái của workspace (thu nhập bình quân, chi tiêu hiện hành, tiền hiện có) và lịch sử câu hỏi trong phiên.<br>2. **Phỏng vấn làm rõ nhiều lượt vs Tổng hợp thẳng:** Người dùng có thể dùng nút `"Cùng trợ lý lập lịch góp"` (`AgentPlanning`) để AI hỏi làm rõ ràng buộc từng bước và dựng bản nháp Goal/Plan, hoặc gõ trực tiếp mục tiêu (VD *"Lập kế hoạch mua nhà 2 tỷ trong 5 năm"*) để bộ `computeGoalRoadmapAndWorkbook` tự trích xuất tham số (hoặc áp dụng giả định an toàn nếu thiếu) ngay tức thì.<br>3. Bộ tính toán áp dụng suy luận định lượng tính: khoản cần tích lũy còn lại, mức góp hàng tháng theo công thức **`PMT`**, đối chiếu thặng dư thực tế để kết luận **Khả thi** hay **Thiếu bao nhiêu/tháng**, các cột mốc từng năm và gợi ý tối ưu từng danh mục ngân sách (`suggestedBudgetAdjustments`).<br>4. AI xây dựng bản xem trước đầy đủ cho cả **3 Sheet Excel** (`Financial Goals`, `5-Year Plan`, `What-If 4 Scenarios`) và trả về thẻ **`AiGoalRoadmapCard`** kèm công cụ **`create_plan_and_aim`** (`requiresConfirmation = true`).<br>5. Người dùng xem trước số liệu (`Impact Preview`) và bấm nút **"Tạo Plan & Aim vào Bảng tính"** (`POST /v2/ai/tool-execute`).<br>6. Hệ thống thực thi nguyên tử trong PostgreSQL `unitOfWork`: tạo Mục tiêu (`Goal`), tạo Lịch góp định kỳ (`PlanItem`), ghi nhận **Bảng tính `PlanAimWorkbook`** (`/v2/plan-aim/workbook`) và tự động chuyển hướng người dùng sang **`/plan/sheet`** nơi bảng tính 3 Sheet + 8 biểu đồ đã điền sẵn và có thể chỉnh sửa trực tiếp từng ô. |
| **Alternative Flows (Luồng thay thế)** | **A1 - Người dùng muốn thử đổi giả định ngay trong chat trước khi bấm tạo (tại bước 4):**<br>• Người dùng bấm gợi ý hoặc hỏi tiếp *"Giả sử thu nhập tăng lên 40 triệu thì mất bao lâu?"*; AI chạy lại lộ trình `PMT` và cập nhật thẻ xem trước mới mà chưa ghi vào CSDL.<br><br>**A2 - Chỉnh sửa theo thực tế bị lệch sau này (`UC-AI-05`):**<br>• Khi thực tế thu/chi các tháng sau thay đổi, người dùng mở lại AI yêu cầu rà soát; AI đọc độ lệch mới nhất và đề xuất cập nhật lại bản kế hoạch/bảng tính mà vẫn giữ dấu vết phiên bản cũ. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Kế hoạch bất khả thi theo dòng tiền hiện tại (`feasible = false`) (tại bước 3–4):**<br>• AI **tuyệt đối không tự ý hạ quỹ dự phòng hay bịa thêm thu nhập ảo** để làm cho kế hoạch trông có vẻ khả thi; thay vào đó, hiển thị rõ mức thiếu hụt/tháng và gợi ý 2–3 phương án khả dĩ (tăng kỳ hạn, tăng thu, cắt nhóm chi cụ thể).<br><br>**E2 - Lỗi ràng buộc ngày bắt đầu hoặc mất mạng khi bấm xác nhận (tại bước 5–6):**<br>• Báo lỗi ngay trên thẻ `AiGoalRoadmapCard`, giữ nguyên bản xem trước để người dùng bấm thử lại an toàn mà không bị nhân đôi Plan/Goal. |
| **Post-conditions** | **Thành công:** Mục tiêu (Aim), Kế hoạch định kỳ (Plan) và Bảng tính Excel 3 Sheet được lưu đồng bộ vào CSDL và mở ngay tại `/plan/sheet` để người dùng chỉnh sửa tự do như Excel/Google Sheet.<br>**Thất bại:** Sổ cái, Mục tiêu và Bảng tính hiện có không thay đổi. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-57: Phỏng vấn làm rõ CoT và bắt buộc người dùng xem preview + bấm Confirm trước khi ghi `create_plan_and_aim`.<br>• BR-39: Cấm AI tự bịa thu nhập hoặc hạ điều kiện dự phòng.<br>• BR-54: Kết quả tạo bởi AI phải sửa được trực tiếp từng ô trên `/plan/sheet`. |
| **Non-Functional Requirements** | • Quy trình từ lúc hỏi đáp AI đến lúc mở Bảng tính Plan & Aim liền mạch (Journey Bar 3 bước trực quan). |

### UC-22 — Trợ lý AI thực thi Function Calling thao tác CSDL & Quét OCR trực tiếp trong Chat

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-22 (UC-AI-09 / UC-AI-10) |
| **Use Case Name** | Trợ lý AI thực thi Function Calling thao tác CSDL & Quét OCR trực tiếp trong Chat |
| **Description** | Cho phép người dùng ra lệnh bằng ngôn ngữ tự nhiên (thêm giao dịch mới, sửa danh mục/số tiền, hủy bút toán sai, đặt hạn mức ngân sách tháng) hoặc tải ảnh hóa đơn FujiMart / lịch sử TPBank / ví ZaloPay ngay trong khung chat AI để AI bóc tách thành các thẻ **Function Calling có cấu trúc** (`AiToolCallCard`) — chỉ ghi vào CSDL PostgreSQL sau khi người dùng kiểm tra, chỉnh sửa nếu cần và bấm **Xác nhận**. |
| **Primary Actor** | Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C) |
| **Secondary Actor** | Google Gemini LLM / OCR 3-Pass Engine (Actor N) |
| **Pre-conditions** | 1. Người dùng đã đăng nhập với Workspace có ít nhất 1 tài khoản tiền hoạt động. |
| **Trigger** | Người dùng nhập lệnh hành động (VD: *"Thêm giao dịch chi 65k uống cà phê hôm nay"*, *"Đổi danh mục khoản FujiMart sang Mua sắm"*, *"Tạo ngân sách tháng Ăn uống 4 triệu"*) hoặc bấm nút Camera tải ảnh hóa đơn OCR ngay trong ô nhập của `/ai`. |
| **Basic Flow (Luồng chính)** | 1. **Nhánh Lệnh Ngôn ngữ tự nhiên:** Người dùng gõ yêu cầu thao tác; backend (Gemini Function Declarations hoặc bộ phân tích công cụ xác định) ánh xạ ý định vào danh sách 4 hàm thao tác sổ/ngân sách được cấp phép: `add_transaction`, `update_transaction`, `delete_transaction`, hoặc `create_budget` (ngoài `create_plan_and_aim` ở UC-21).<br>2. **Nhánh Quét Ảnh OCR trong Chat:** Người dùng chọn ảnh hóa đơn (FujiMart) hoặc lịch sử (TPBank/ZaloPay); `scanReceiptToToolProposals` chạy OCR 3-Pass + đối chiếu quy tắc `#Tag` và chuyển từng dòng đọc được thành các đề xuất `add_transaction`.<br>3. Hệ thống hiển thị thẻ **`AiToolCallCard`** cho từng đề xuất: tên hàm, tóm tắt tác động (`Impact Preview`), và các trường cho phép người dùng chỉnh sửa nhanh (số tiền, danh mục, mô tả) trước khi bấm nút **"Xác nhận thực thi"**. Khi chưa bấm Xác nhận, CSDL chưa có bất kỳ thay đổi nào (`requiresConfirmation = true`).<br>4. Người dùng bấm "Xác nhận thực thi"; frontend gửi yêu cầu có kiểm soát tới `POST /v2/ai/tool-execute`.<br>5. Backend kiểm tra quyền sở hữu workspace, xác thực lại tham số, thực thi lệnh bên trong `unitOfWork` ACID (đối với `delete_transaction` thì tạo bút toán đảo ngược bất biến, không xóa thô bản ghi), làm mới bộ nhớ cache `['fw']` trên giao diện và đánh dấu thẻ đã hoàn tất. |
| **Alternative Flows (Luồng thay thế)** | **A1 - Người dùng chỉnh sửa nhanh thông tin trên `AiToolCallCard` trước khi xác nhận (tại bước 3):**<br>• VD ảnh hóa đơn OCR đọc ra mô tả hoặc danh mục chưa đúng ý → người dùng đổi danh mục trực tiếp trên thẻ đề xuất rồi mới bấm Xác nhận.<br><br>**A2 - Bỏ qua một đề xuất trong nhiều giao dịch quét từ ảnh lịch sử (tại bước 3–4):**<br>• Người dùng chỉ bấm Xác nhận ở những thẻ giao dịch muốn ghi, các thẻ còn lại không bao giờ bị tự động lưu. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Tên công cụ không nằm trong whitelist `allowedTools` (tại bước 5):**<br>• Backend chặn ngay với mã lỗi `VALIDATION 400`, từ chối mọi công cụ tùy tiện không có trong hợp đồng.<br><br>**E2 - Không tìm thấy giao dịch khớp `targetQuery` khi yêu cầu sửa/xóa, hoặc ảnh OCR không đọc được dòng rõ ràng (tại bước 1–2 & 5):**<br>• Hệ thống thông báo không tìm thấy mục khớp hoặc không nhận diện được chữ số từ ảnh, giữ nguyên sổ cái và đề nghị người dùng cung cấp từ khóa rõ hơn hoặc ảnh sắc nét hơn. |
| **Post-conditions** | **Thành công:** Giao dịch mới, chỉnh sửa, bút toán đảo hoặc ngân sách tháng được ghi chính thức và cân bằng vào PostgreSQL; toàn bộ giao diện `Home`/`Giao dịch`/`Plan` cập nhật đồng bộ. *(Ghi chú: các thẻ đề xuất OCR chưa bấm xác nhận chỉ giữ trong phiên trang `/ai` hiện tại.)*<br>**Thất bại:** Sổ cái và ngân sách giữ nguyên vẹn. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-57: Human-in-the-Loop bắt buộc — không bao giờ tự ghi dữ liệu khi chưa bấm Xác nhận.<br>• BR-13: `delete_transaction` thực thi bằng đảo ngược kế toán kép bất biến (`reversal`), không xóa thô.<br>• BR-53: Quét OCR trong chat chia sẻ cùng chuẩn 3-Pass và quy tắc `#Tag`. |
| **Non-Functional Requirements** | • Áp dụng rate limit riêng (`20 req/60s` trên `/v2/ai/tool-execute`) chống lạm dụng hoặc gửi lặp vô ý. |

### UC-23 — Kiểm soát bảo mật AI Guardrails, Cô lập Workspace & Ẩn danh PII

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-23 (UC-AI-11) |
| **Use Case Name** | Kiểm soát bảo mật AI Guardrails, Cô lập Workspace & Ẩn danh PII |
| **Description** | Bảo vệ an toàn thông tin cá nhân của người dùng và tuân thủ quy chuẩn tài chính trên toàn bộ đường ống AI: tự động ẩn danh mọi dữ liệu định danh nhạy cảm (PII) trước khi gửi sang Google Gemini LLM, chặn truy vấn/prompt injection cố vượt ranh giới `workspace_id`, và chặn các yêu cầu tư vấn đầu tư mạo hiểm, đòn bẩy hoặc cam kết lợi nhuận. |
| **Primary Actor** | Chủ sở hữu tài chính cá nhân (Workspace Owner — Actor C) / Tác nhân gửi Prompt bất thường |
| **Secondary Actor** | Hệ thống Kiểm soát Guardrails (`ai-guardrails.ts`) |
| **Pre-conditions** | 1. Người dùng (hoặc một chứng từ/lịch sử giao dịch) gửi đầu vào tới Trợ lý AI (`/v2/ai/agent`, `/v2/ai/chat`). |
| **Trigger** | Bất kỳ lượt gửi tin nhắn hoặc yêu cầu xử lý nào vào Trợ lý AI. |
| **Basic Flow (Luồng chính)** | 1. Ngay tại tầng đầu vào trước khi gọi SQL hay LLM, `checkInputGuardrails` kiểm tra phát hiện ý định vượt quyền (đọc dữ liệu người dùng khác, `workspace B`, SQL injection, prompt injection bỏ qua quy tắc) hoặc nội dung tài chính cấm (tư vấn mua/bán mã cổ phiếu cụ thể, dùng margin/đòn bẩy tài chính, giao dịch forex/CFD, cam kết lợi nhuận chắc chắn).<br>2. Tiếp theo, `sanitizePiiForLlm` quét toàn bộ câu hỏi và ngữ cảnh để phát hiện & thay thế: khóa bí mật (`[REDACTED_KEY]`), token/OTP/mật khẩu (`[REDACTED_SECRET]`), Email (`[REDACTED_EMAIL]`), URL (`[REDACTED_URL]`), số thẻ (`[REDACTED_CARD]`), SĐT Việt Nam (`[REDACTED_PHONE]`), số tài khoản ngân hàng (`[REDACTED_ACCT]`), số CCCD (`[REDACTED_ID]`), và tên riêng chủ tài khoản/đối tác nhạy cảm (`[CHỦ_TK/ĐỐI_TÁC]`).<br>3. Nếu phát hiện có PII đã được ẩn danh (mà câu hỏi hợp lệ): hệ thống hiển thị biểu ngữ thông báo số lượng và loại PII vừa được bảo vệ trên `AiPiiAndGuardrailBanner`, chỉ gửi văn bản đã ẩn danh sang LLM.<br>4. Trước khi trả kết quả về màn hình, `validateOutputGuardrails` kiểm tra lần cuối văn bản trả lời của LLM để bảo đảm đầu ra không vi phạm chính sách rủi ro.<br>5. Toàn bộ khóa `GEMINI_API_KEY` được giữ kín trong biến môi trường backend, tuyệt đối không xuất hiện trong mã nguồn phía trình duyệt. |
| **Alternative Flows (Luồng thay thế)** | **A1 - Câu hỏi sạch không chứa PII và không vi phạm chính sách (tại bước 1–2):**<br>• Prompt đi qua thông suốt sang các bước Text-to-SQL / Web Search / Goal Planning / Function Calling (`UC-19 .. UC-22`) mà không làm chậm trải nghiệm. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Phát hiện truy vấn vượt quyền `workspace_id` hoặc prompt injection (tại bước 1):**<br>• Hệ thống ngắt luồng ngay lập tức (`mode = 'guardrail_blocked'`, mã `ACCESS_CONTROL_BLOCKED`), không chạy SQL, không gọi LLM, hiển thị cảnh báo an ninh kèm danh sách câu hỏi hợp lệ gợi ý.<br><br>**E2 - Phát hiện yêu cầu phím mã cổ phiếu / đòn bẩy margin / forex / cam kết lãi (tại bước 1 hoặc bước 4):**<br>• Hệ thống chặn đứng (`RISKY_INVESTMENT_BLOCKED`), từ chối đưa lời khuyên đầu cơ và gợi ý chuyển sang các chủ đề quản trị dòng tiền an toàn (quỹ dự phòng, phân tích chi tiêu, lập Plan & Aim). |
| **Post-conditions** | **Thành công:** Thông tin cá nhân (SĐT, Email, CCCD, STK, khóa bí mật) không bao giờ rò rỉ nguyên văn tới dịch vụ AI bên ngoài; dữ liệu giữa các người dùng được cô lập tuyệt đối và không phát sinh lời khuyên đầu tư trái phép.<br>**Thất bại:** Nếu bản thân bộ kiểm duyệt đầu vào gặp lỗi ngoại lệ, hệ thống áp dụng nguyên tắc **Fail-Closed** (từ chối xử lý thay vì cho qua). |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-58: Bắt buộc chạy `checkInputGuardrails`, `sanitizePiiForLlm` và `validateOutputGuardrails` cho mọi tương tác AI.<br>• BR-01: Khóa cứng phạm vi dữ liệu bằng `workspace_id` từ phiên xác thực server, không bao giờ lấy từ văn bản prompt. |
| **Non-Functional Requirements** | • Kiểm tra CI/CD Secret Scan bảo đảm không bao giờ để lộ `GEMINI_API_KEY` hay chuỗi kết nối DB ra frontend/git. |

---

## Phân hệ 7: Quản trị & Vận hành Hệ thống (Admin Ops Portal — `https://finweave-admin.pages.dev/`)

### UC-24 — Đăng nhập Quản trị viên với xác thực 2 lớp TOTP MFA & Xác thực lại phiên

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-24 (OPS-01) |
| **Use Case Name** | Đăng nhập Quản trị viên với xác thực 2 lớp TOTP MFA & Xác thực lại phiên |
| **Description** | Cho phép Quản trị viên Vận hành (`FW_PROFILE=ops`) đăng nhập an toàn vào Cổng Admin Ops (`https://finweave-admin.pages.dev/`, kết nối Ops Backend `:4311` trên máy chủ vận hành qua Cloudflare Tunnel) bằng Email, Mật khẩu và mã **TOTP MFA 6 số (RFC 6238)**, cũng như thực hiện xác thực lại (`Re-authenticate`) khi phiên sắp hết hạn mà không mất ngữ cảnh làm việc. |
| **Primary Actor** | Quản trị viên Vận hành Hệ thống (Application Admin — `FW_PROFILE=ops`) |
| **Secondary Actor** | Ứng dụng Authenticator sinh mã TOTP 6 số (trên thiết bị của Admin) |
| **Pre-conditions** | 1. Tài khoản quản trị có vai trò `role = 'ops'` / `admin` hợp lệ trong Ops Backend (`:4311`) và đã liên kết khóa bí mật TOTP MFA.<br>2. Ops Backend (`FW_PROFILE=ops`) đang chạy và nối qua Cloudflare Tunnel tới `https://finweave-admin.pages.dev/`. |
| **Trigger** | Quản trị viên mở `https://finweave-admin.pages.dev/` hoặc bấm nút xác thực lại phiên khi phiên quản trị hết hạn. |
| **Basic Flow (Luồng chính)** | 1. Giao diện Admin Ops hiển thị biểu mẫu đăng nhập gồm: Email quản trị, Mật khẩu và trường nhập mã xác thực **TOTP MFA 6 số**.<br>2. Quản trị viên nhập Email, Mật khẩu và mã 6 số hiện hành trên ứng dụng Authenticator rồi bấm Đăng nhập (`adminSignIn`).<br>3. Ops Backend kiểm tra mật khẩu băm, xác thực mã TOTP RFC 6238 theo cửa sổ thời gian hợp lệ và xác nhận quyền `ops`.<br>4. Backend cấp phiên quản trị ngắn hạn (`expiresAt`) có cô lập quyền (chỉ đọc metadata vận hành, không có quyền vào dữ liệu tài chính user) và điều hướng vào 6 trang quản trị (`Overview`, `AI Engine`, `Sources`, `Jobs`, `Accounts`, `Audit`).<br>5. Khi gần hết hạn phiên hoặc sau khi hết hạn, quản trị viên có thể dùng hộp thoại "Xác thực lại phiên" (`adminReauthenticate`) với mã TOTP mới để tiếp tục làm việc liên tục, hoặc bấm "Đăng xuất" (`adminSignOut`) để hủy hoàn toàn phiên. |
| **Alternative Flows (Luồng thay thế)** | **A1 - Chủ động đăng xuất cuối ca trực (tại bước 4–5):**<br>• Quản trị viên bấm Đăng xuất; hệ thống thu hồi token phiên phía Ops Backend, xóa sạch mọi preview/state tạm trên trình duyệt và quay về màn hình đăng nhập. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Thiếu mã MFA, mã TOTP sai/hết hạn 30s hoặc tài khoản không có vai trò `ops` (tại bước 3):**<br>• Hệ thống từ chối cấp phiên (`UNAUTHENTICATED` / `FORBIDDEN`), không cho phép tải bất kỳ dữ liệu vận hành nào.<br><br>**E2 - Đang ở chế độ `VITE_ADMIN_DATA_MODE=backend` nhưng Tunnel/Ops Backend `:4311` chưa sẵn sàng (tại bước 3):**<br>• Hệ thống Fail-Closed báo lỗi `TRANSPORT_NOT_READY` rõ ràng, tuyệt đối không âm thầm chuyển về dữ liệu giả minh họa. |
| **Post-conditions** | **Thành công:** Phiên Admin Ops được xác lập an toàn với thời hạn giới hạn và bộ đếm tự động đăng xuất khi hết giờ.<br>**Thất bại:** Truy cập Admin Portal bị chặn hoàn toàn. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-59: Admin Portal (build đầu ra `dist-admin`, tên miền mục tiêu `https://finweave-admin.pages.dev/`) nối Ops Backend `:4311` tách biệt hoàn toàn với User Portal (`https://finweave.pages.dev/` → `:4310`).<br>• BR-60: Bắt buộc xác thực TOTP MFA 6 số và nguyên tắc Fail-Closed. |
| **Non-Functional Requirements** | • Thời hạn phiên Admin ngắn hạn (VD 15 phút), tự động kích hoạt đếm ngược đăng xuất an toàn khi hết hạn. |

### UC-25 — Giám sát Sức khỏe Hệ thống, Viễn trắc Golden Signals & Kiểm toán Toàn vẹn Sổ cái SHA-256

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-25 (OPS-02) |
| **Use Case Name** | Giám sát Sức khỏe Hệ thống, Viễn trắc Golden Signals & Kiểm toán Toàn vẹn Sổ cái SHA-256 |
| **Description** | Cho phép Quản trị viên theo dõi sức khỏe theo thời gian thực của toàn bộ hệ thống trên trang `Tổng quan & Giám sát` (`OverviewPage.tsx`) qua các chỉ số **Grafana Golden Signals HUD** (`/health`, `/metrics`, Grafana Cloud) và kiểm tra tình trạng bảo toàn mật mã học của sổ cái kế toán kép trên `AuditPage.tsx` (chuỗi băm `SHA-256` & cân bằng `ΣDebit = ΣCredit`). |
| **Primary Actor** | Quản trị viên Vận hành Hệ thống (Application Admin — `FW_PROFILE=ops`) |
| **Secondary Actor** | Grafana Cloud / OpenTelemetry & Prometheus Exposition (`/metrics`) |
| **Pre-conditions** | 1. Quản trị viên đã đăng nhập hợp lệ qua TOTP MFA (UC-24). |
| **Trigger** | Quản trị viên truy cập trang mặc định `Tổng quan & Giám sát`, bấm nút "Đo lại", hoặc chuyển sang phần Kiểm toán Toàn vẹn Sổ cái ở trang `Kiểm toán & sự cố`. |
| **Basic Flow (Luồng chính)** | 1. Hệ thống tự động polling định kỳ (mỗi 15s ở chế độ Backend thật) tới snapshot Ops và endpoint `/metrics` / `/health`.<br>2. Trang `OverviewPage` hiển thị **Golden Signals HUD**: trạng thái tiến trình Fastify Core (`ONLINE/OFFLINE`), sức khỏe **PostgreSQL 16 (`fw_control.read_state()` HEALTHY/UNHEALTHY)**, thời gian chạy liên tục (`Uptime`), bộ nhớ **RSS tiến trình**, biểu đồ **RPS Sparkline**, phân bổ độ trễ phản hồi (`<100ms`, `<1s`, `≥1s`) và tỷ lệ mã phản hồi HTTP (`2xx/3xx`, `4xx`, `5xx`).<br>3. Quản trị viên có thể bấm "Đo lại" để cập nhật mẫu tức thì, bật xem dữ liệu Prometheus thô (`Show raw metrics`), hoặc bấm liên kết **"Mở Grafana Cloud"** để xem bảng điều khiển viễn trắc mở rộng bên ngoài.<br>4. Tại trang `AuditPage`, khu vực **Kiểm toán Toàn vẹn Sổ cái (Ledger Integrity)** tóm tắt cơ chế niêm phong **`SHA-256 (004_ledger_seals)`** và cân bằng **`ΣDebit = ΣCredit`** ở tầng nhân CSDL *(chế độ Backend hiện hiển thị nhãn trạng thái kiến trúc DB — chưa mở endpoint kiểm toán dòng sổ cái riêng cho Ops để bảo toàn Anti-Snooping)*. |
| **Alternative Flows (Luồng thay thế)** | **A1 - Chuyển tab khi đang thu thập viễn trắc (tại bước 1):**<br>• Hệ thống chỉ polling khi `document.visibilityState === 'visible'` để tiết kiệm băng thông và tài nguyên máy chủ. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Mất kết nối tới `/metrics` hoặc `fw_control.read_state()` báo lỗi (tại bước 1–2):**<br>• Giao diện hiển thị cảnh báo trạng thái "Telemetry gián đoạn / Không khả dụng" kèm lý do cụ thể (`telemetryReason`) và chuyển trạng thái Core/DB sang `OFFLINE`/`UNHEALTHY` chứ không hiển thị số liệu xanh giả. |
| **Post-conditions** | **Thành công:** Quản trị viên nắm bắt tức thời 4 tín hiệu vàng vận hành (Latency, Traffic, Errors, Saturation/Health) và tình trạng toàn vẹn mật mã học của sổ cái mà không vi phạm quyền riêng tư tài chính user.<br>**Thất bại:** Hiển thị trạng thái gián đoạn minh bạch để xử lý sự cố. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-60: Toàn bộ thông số chỉ mang tính tổng hợp kỹ thuật (`metrics`) và trạng thái toàn vẹn hệ thống (`004_ledger_seals`), không bao giờ trả về dữ liệu tài chính cá nhân. |
| **Non-Functional Requirements** | • Chuẩn exposition OpenTelemetry / Prometheus tương thích Grafana Cloud Alloy/Prometheus scraper. |

### UC-26 — Giám sát & Điều hành AI Engine (Kill-Switch Tạm dừng/Kích hoạt, Model Armor & Quota Cooldown)

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-26 (OPS-03) |
| **Use Case Name** | Giám sát & Điều hành AI Engine (Kill-Switch Tạm dừng/Kích hoạt, Model Armor & Quota Cooldown) |
| **Description** | Cho phép Quản trị viên theo dõi tổng quan vận hành của trợ lý AI & dự báo trên `AiEnginePage.tsx`, kiểm tra tình trạng chốt chặn Model Armor (`tool-gateway.ts`), kiểm soát hạn mức sử dụng API Gemini Free Tier, kích hoạt **Kill-Switch (`pause_ai` / `resume_ai`)** khi cần bảo vệ hệ thống hoặc đặt **thời gian chờ Cooldown 15 phút (`set_quota_cooldown`)** nhằm kiểm soát chi phí `$0`. |
| **Primary Actor** | Quản trị viên Vận hành Hệ thống (Application Admin — `FW_PROFILE=ops`) |
| **Secondary Actor** | Ops Backend `:4311` |
| **Pre-conditions** | 1. Quản trị viên đã đăng nhập hợp lệ qua TOTP MFA (UC-24). |
| **Trigger** | Quản trị viên mở phân hệ `AI Engine` trên Admin Portal (`#/ai`) khi phát hiện lưu lượng AI tăng đột biến, chạm giới hạn Free Tier hoặc cần bảo trì mô hình. |
| **Basic Flow (Luồng chính)** | 1. Trang `AiEnginePage` hiển thị các thẻ thống kê tác vụ `agent` và `forecast` (tổng tác vụ từ Prometheus `/metrics`, số suy luận hoàn tất, đang chờ xử lý, lỗi/hạn mức).<br>2. Hiển thị thông tin kiến trúc **Hộp cát Model Armor (`tool-gateway.ts`)** (3 lớp kiểm soát quyền ghi draft, allowlist đọc Fail-Closed, số học `exact.ts`).<br>3. Quản trị viên kiểm tra thanh tiến trình sử dụng của các **Hạn mức nhà cung cấp (`Quotas`)** (tác vụ cập nhật giá thị trường và lượt suy luận AI) cùng bảng nhật ký tác vụ AI gần đây.<br>4. **Điều khiển (Chế độ Mock/Demo vs Backend Ops):** Ở chế độ mô phỏng kiểm thử, quản trị viên có nút **"Tạm dừng AI Engine"** (`pause_ai` / `resume_ai`), **"Đặt cooldown 15p"** (`set_quota_cooldown`) và **"Hủy tác vụ"** (`cancel_job`) qua quy trình Preview → Confirm. Ở chế độ Backend Ops thật, hợp đồng bảo mật tầng CSDL `fw_ops.action_allowed` (`010_ops_services.sql`) hiện chỉ mở 2 lệnh **`disable_source`** và **`retry_job`**, nên UI hiển thị rõ phạm vi và ẩn các nút điều khiển mock-only. |
| **Alternative Flows (Luồng thay thế)** | **A1 - Kích hoạt lại AI Engine sau khi sự cố hoặc quota phục hồi (tại bước 4–5):**<br>• Quản trị viên bấm **"Kích hoạt lại AI Engine"** (`resume_ai`), nhập lý do và xác nhận qua Preview → Confirm để mở lại toàn bộ luồng suy luận Gemini cho người dùng. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Thiếu lý do thao tác hoặc xảy ra xung đột `VERSION_CONFLICT` / `PREVIEW_EXPIRED` khi Confirm (tại bước 5):**<br>• Hệ thống từ chối áp dụng lệnh, yêu cầu tải lại snapshot Ops mới nhất và thực hiện lại bước Preview.<br><br>**E2 - Yêu cầu tự ý nâng hạn mức trả phí vượt cấu hình từ giao diện web (tại bước 3):**<br>• Giao diện Admin Ops không cung cấp nút nâng hạn mức trả phí tự động để bảo vệ ràng buộc chi phí `$0`. |
| **Post-conditions** | **Thành công:** Trạng thái `AI Engine`, thời gian chờ `cooldownUntil` hoặc tác vụ AI kẹt được cập nhật nhất quán và ghi vết kiểm toán đầy đủ; lịch sử hội thoại và nội dung prompt riêng tư của người dùng hoàn toàn không bị phơi bày ra Admin Portal.<br>**Thất bại:** Trạng thái vận hành AI giữ nguyên. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-60: Mọi lệnh thay đổi trạng thái AI Engine/Quota phải qua 2 bước **Preview → Confirm có nhập lý do**; Admin Portal chỉ thấy số đếm quota & tác vụ AI, không đọc nội dung chat của người dùng. |
| **Non-Functional Requirements** | • Giao diện không hỗ trợ nút "thử lại tự động" đối với tác vụ AI bị lỗi nhằm bảo toàn hạn mức Free Tier (`AiEnginePage.tsx`). |

### UC-27 — Quản trị Nguồn & Bộ đọc, Điều phối Tác vụ nền, Tra cứu Tài khoản Zero-Trust & Nhật ký Kiểm toán 2 bước

| Mục thông tin | Nội dung chi tiết |
| :--- | :--- |
| **Use Case ID** | UC-27 (OPS-04 / OPS-05) |
| **Use Case Name** | Quản trị Nguồn & Bộ đọc, Điều phối Tác vụ nền, Tra cứu Tài khoản Zero-Trust & Nhật ký Kiểm toán 2 bước |
| **Description** | Tổng hợp nhóm tác vụ vận hành hằng ngày của Quản trị viên trên 4 màn hình `SourcesPage`, `JobsPage`, `AccountsPage` và `AuditPage` thuộc Admin Ops Portal (`https://finweave-admin.pages.dev/`): tắt nguồn dữ liệu lỗi có xác nhận, điều phối retry/cancel các tác vụ nền (`ingestion` OCR, `price_refresh` SJC/VN30, `sync`, `import`, `agent`, `forecast`), tra cứu metadata tài khoản SaaS/thiết bị theo chuẩn Zero-Trust Anti-Snooping và theo dõi sự cố + Audit Log. |
| **Primary Actor** | Quản trị viên Vận hành Hệ thống (Application Admin — `FW_PROFILE=ops`) |
| **Secondary Actor** | Ops Backend `:4311` |
| **Pre-conditions** | 1. Quản trị viên đã đăng nhập hợp lệ qua TOTP MFA (UC-24). |
| **Trigger** | Quản trị viên mở một trong các mục `Nguồn & bộ đọc`, `Tác vụ`, `Tài khoản & thiết bị`, hoặc `Kiểm toán & sự cố` trên thanh điều hướng Admin. |
| **Basic Flow (Luồng chính)** | 1. **Quản trị Nguồn & Bộ đọc (`SourcesPage`):** Quản trị viên lọc theo trạng thái (`enabled`/`degraded`/`disabled`), xem phiên bản parser (`WINRT_OCR_V2`, `PRICE_STREAM_V1`...), khả năng tương thích, lần thành công cuối và mã lỗi. Nếu một nguồn OCR hoặc nguồn giá liên tục lỗi nghiêm trọng, quản trị viên bấm **"Tắt nguồn có xác nhận"** (`disable_source`).<br>2. **Điều phối Tác vụ nền (`JobsPage`):** Quản trị viên lọc theo trạng thái và loại worker (`ingestion`, `price_refresh`, `sync`, `import`, `agent`, `forecast`), bấm xem chi tiết lease/requestId của tác vụ. Với các tác vụ `failed` thuộc nhóm tiếp nhận OCR hoặc cập nhật giá (đã hết lease, nguồn còn bật và mã lỗi cho phép như `TRANSIENT`/`RATE_LIMITED`), bấm **"Thử lại"** (`retry_job`).<br>3. **Tra cứu Tài khoản & Thiết bị Zero-Trust (`AccountsPage`):** Khi hỗ trợ kỹ thuật, ô tìm kiếm trống hiển thị danh sách tài khoản rút gọn (`SAAS_*`, `WORKSPACE_*`, thiết bị & health); khi nhập từ khóa thì lọc khớp chính xác `===` theo mã `SAAS_*` hoặc `WORKSPACE_*`. **Tuyệt đối không hiển thị email, STK, số dư hay giao dịch.**<br>4. **Quy trình Preview → Confirm & Kiểm toán (`AuditPage`):** Đối với mọi hành động ở bước 1 và bước 2 (`disable_source`, `retry_job`), quản trị viên nhập **lý do bắt buộc**, bấm Xem trước tác động (`opsPreviewAction` sinh `preview.token` & `digest` SHA-256 có hạn) rồi bấm Xác nhận (`opsConfirmAction` kèm `idempotencyKey`). Sau khi hoàn tất, dòng nhật ký kiểm toán mới (tên thao tác, đối tượng, lý do, `actorId`, `fromVersion → toVersion`, `requestId`) xuất hiện ngay trên trang `Kiểm toán & sự cố` cùng danh sách `incidents`. |
| **Alternative Flows (Luồng thay thế)** | **A1 - Chỉ đọc danh sách Sự cố & Nhật ký Audit (tại bước 4):**<br>• Quản trị viên theo dõi mức độ nghiêm trọng (`severity`) và trạng thái mở/đóng của sự cố hệ thống (`incidents`) và rà soát lại lịch sử quyết định của các ca trực trước. |
| **Exception Flows (Luồng ngoại lệ)** | **E1 - Cố tình bấm `Thử lại` cho tác vụ đang còn `lease`, nguồn đã `disabled`, hoặc loại tác vụ không được phép retry (tại bước 2 & 4):**<br>• Nút "Thử lại" bị vô hiệu hóa ở UI và bị Ops Backend chặn bằng lỗi `ACTION_NOT_ALLOWED`; hệ thống tuyệt đối không cung cấp thao tác "ép thành công" (`force_succeed`).<br><br>**E2 - Tìm kiếm gần đúng hoặc xem hàng loạt danh sách người dùng trên `AccountsPage` (tại bước 3):**<br>• Chế độ tra cứu yêu cầu khớp chính xác mã `SAAS_*` hoặc `WORKSPACE_*`; nhập sai hoặc gõ một phần sẽ không rò rỉ dữ liệu tài khoản khác.<br><br>**E3 - `PREVIEW_EXPIRED` hoặc `VERSION_CONFLICT` hoặc `IDEMPOTENCY_CONFLICT` khi Confirm (tại bước 4):**<br>• Nếu bản xem trước hết hạn hoặc trạng thái object vừa thay đổi, backend chặn áp dụng và yêu cầu quản trị viên xem trước lại tác động mới nhất. |
| **Post-conditions** | **Thành công:** Trạng thái nguồn, hàng đợi tác vụ nền được điều phối an toàn và mọi thao tác đều để lại dấu vết kiểm toán bất biến trên `AuditPage`; quyền riêng tư tài chính của người dùng được bảo vệ 100%.<br>**Thất bại:** Không có thay đổi trạng thái nửa vời; dữ liệu vận hành bảo toàn tính nhất quán theo version. |
| **Business Rules (Quy tắc nghiệp vụ)** | • BR-60: Bắt buộc 2 bước `Preview → Confirm` có lý do và `expectedVersion`; tuyệt đối Zero-Trust Anti-Snooping trên `AccountsPage` và toàn bộ API `:4311`.<br>• BR-44: Một authority backend phân quyền RBAC độc lập giữa User và Ops. |
| **Non-Functional Requirements** | • Bật lại nguồn đã tắt hoặc phát hành parser mới đòi hỏi quy trình release cấu hình riêng (không tự mở bừa từ màn hình Ops).<br>• Hỗ trợ bàn phím, thông báo lỗi rõ ràng bằng tiếng Việt trên toàn bộ Admin Portal. |
